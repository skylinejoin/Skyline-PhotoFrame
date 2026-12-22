import ExifReader from 'exifreader'
import { ExifFormat } from '@common/modules/exif-format'
import { cameraBrandIds } from './camera-brands'
import { readTelemetry } from './telemetry'
import { recordedLog } from './log-profiles'

export { photoColorProfile } from './log-profiles'

const cache = new WeakMap()
const MAX_METADATA_BYTES = 12 * 1024 * 1024

function nikonMakerIso(value) {
  if (!Array.isArray(value) || value.length < 20
    || value.slice(0, 7).join(',') !== '78,105,107,111,110,0,2') return 0
  const base = 10
  const view = new DataView(Uint8Array.from(value).buffer)
  const order = view.getUint16(base)
  if (order !== 0x4949 && order !== 0x4d4d) return 0
  const little = order === 0x4949
  if (view.getUint16(base + 2, little) !== 42) return 0
  const start = base + view.getUint32(base + 4, little)
  if (start + 2 > view.byteLength) return 0
  const count = view.getUint16(start, little)
  if (count > 512 || start + 2 + 12 * count > view.byteLength) return 0
  for (let i = 0; i < count; i++) {
    const entry = start + 2 + i * 12
    if (view.getUint16(entry, little) !== 0x25 || view.getUint16(entry + 2, little) !== 7) continue
    const length = view.getUint32(entry + 4, little)
    const address = base + view.getUint32(entry + 8, little)
    if (length < 14 || address + length > view.byteLength) return 0
    const code = view.getUint8(address)
    // Nikon ISOInfo encodes sensitivity in twelfths of an exposure step.
    return code ? Math.round(100 * 2 ** (code / 12 - 5)) : 0
  }
  return 0
}

async function readTags(file) {
  for (const length of [2 * 1024 * 1024, MAX_METADATA_BYTES]) {
    try {
      const bytes = await file.slice(0, length).arrayBuffer()
      const { exif, xmp, gps, makerNotes } = ExifReader.load(bytes, { expanded: true })
      const profile = recordedLog(exif, xmp, makerNotes)
      if (profile || (exif && (Object.keys(exif).length > 0 || length >= file.size))) {
        const { MakerNote, ...tags } = exif || {}
        if (profile) tags.RecordedColorProfile = { value: profile, description: profile }
        if (!cameraIso(tags) && /nikon/i.test(textValue(tags.Make))) {
          const iso = nikonMakerIso(MakerNote?.value)
          if (iso) {
            tags.ISOSpeedRatings = { value: Math.min(65535, iso), description: String(iso) }
            if (iso > 65535) {
              tags.SensitivityType = { value: 2, description: 'Recommended Exposure Index' }
              tags.RecommendedExposureIndex = { value: iso, description: String(iso) }
            }
          }
        }
        return { ...tags, ...readTelemetry(tags, xmp, gps) }
      }
    } catch {
      // Some larger files put their EXIF directory outside the first read.
    }
    if (length >= file.size) break
  }
  return {}
}

export function readCameraTags(file) {
  if (!cache.has(file)) cache.set(file, readTags(file))
  return cache.get(file)
}

function numberValue(tag) {
  let value = tag?.value
  if (Array.isArray(value) && value.length === 1) [value] = value
  if (Array.isArray(value) && value.length === 2) value = value[0] / value[1]
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : ''
}

function textValue(tag) {
  return String(tag?.description ?? '').trim()
}

export function captureTimestamp(tags, format) {
  const timestamp = textValue(tags.DateTimeOriginal)
  const parts = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T]([01]\d|2[0-3]):([0-5]\d):([0-5]\d)(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/.exec(timestamp)
  if (!parts) return ''
  const [, year, month, day, hour, minute, second] = parts
  const date = new Date(0)
  date.setUTCFullYear(Number(year), Number(month) - 1, Number(day))
  if (year === '0000' || date.getUTCFullYear() !== Number(year)
    || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) return ''
  const calendar = [year, month, day]
  if (format === 'film') return calendar.join('.')
  if (format === 'date') return calendar.join('-')
  return calendar.join('-') + ' ' + [hour, minute, second].join(':')
}

function cameraIso(tags) {
  const short = numberValue(tags.PhotographicSensitivity || tags.ISOSpeedRatings || tags.ISO)
  const long = numberValue(tags.RecommendedExposureIndex || tags.ISOSpeed || tags.StandardOutputSensitivity)
  return (short && short < 65535 ? short : long || short) || ''
}

export function cameraSourceValues(tags) {
  return {
    Make: textValue(tags.Make).toUpperCase(),
    Model: textValue(tags.Model),
    FNumber: numberValue(tags.FNumber),
    ExposureTime: numberValue(tags.ExposureTime),
    FocalLength: numberValue(tags.FocalLength),
    FocalLengthIn35mmFormat: numberValue(tags.FocalLengthIn35mmFilm),
    ISO: cameraIso(tags),
    LensMake: textValue(tags.LensMake),
    LensModel: textValue(tags.LensModel),
    DateTimeOriginal: textValue(tags.DateTimeOriginal),
    ExposureProgram: textValue(tags.ExposureProgram),
    ExposureCompensation: textValue(tags.ExposureBiasValue),
    MeteringMode: textValue(tags.MeteringMode),
    WhiteBalance: textValue(tags.WhiteBalance),
  }
}

export function cameraCaptionValues(tags) {
  const data = cameraSourceValues(tags)
  const make = data.Make
  const model = data.Model
  const format = new ExifFormat(data)._
  const manufacturer = make.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
  const brand = cameraBrandIds.find(name => manufacturer.includes(name))
    || (/\b(?:DJI|OSMO)\b/i.test(model) ? 'dji' : undefined)
  return {
    ...data,
    Make: format.Make(),
    Model: model && format.Model().trim(),
    Brand: brand,
    ExposureTime: format.ExposureTime(),
    FocalLength: format.FocalLength(),
    FocalLengthIn35mmFormat: format.FocalLengthIn35mmFormat(),
  }
}

export function tagsFromRaw(metadata) {
  if (!metadata) return {}
  const string = value => typeof value === 'string' && value ? { value, description: value } : undefined
  const integer = value => value > 0 && Number.isFinite(value) ? { value: Math.round(value) } : undefined
  const fraction = value => value > 0 && Number.isFinite(value)
    ? { value: [Math.round(value * 100_000), 100_000] } : undefined
  const timestamp = metadata.timestamp?.match(/^(\d{4})[-:](\d\d)[-:](\d\d)[T ](\d\d:\d\d:\d\d)/)
  return Object.fromEntries(Object.entries({
    Make: string(metadata.cameraMake), Model: string(metadata.cameraModel),
    LensModel: string(metadata.lens), FocalLength: fraction(metadata.focalLength),
    FNumber: fraction(metadata.aperture), ExposureTime: fraction(metadata.shutter),
    ISOSpeedRatings: integer(metadata.isoSpeed),
    DateTimeOriginal: timestamp && string(timestamp.slice(1, 4).join(':') + ' ' + timestamp[4]),
  }).filter(([, value]) => value))
}

// TIFF types and standard EXIF tags for portable camera information.
const ASCII = 2
const SHORT = 3
const LONG = 4
const RATIONAL = 5
const UNDEFINED = 7
const SIGNED_RATIONAL = 10
const ifd0Fields = [
  ['Make', 0x010f, ASCII], ['Model', 0x0110, ASCII],
  ['XResolution', 0x011a, RATIONAL], ['YResolution', 0x011b, RATIONAL], ['ResolutionUnit', 0x0128, SHORT],
]
const exifFields = [
  ['ExposureTime', 0x829a, RATIONAL], ['FNumber', 0x829d, RATIONAL],
  ['ExposureProgram', 0x8822, SHORT], ['ISOSpeedRatings', 0x8827, SHORT],
  ['SensitivityType', 0x8830, SHORT], ['StandardOutputSensitivity', 0x8831, LONG],
  ['RecommendedExposureIndex', 0x8832, LONG], ['ISOSpeed', 0x8833, LONG],
  ['DateTimeOriginal', 0x9003, ASCII], ['OffsetTimeOriginal', 0x9011, ASCII],
  ['ExposureBiasValue', 0x9204, SIGNED_RATIONAL], ['MeteringMode', 0x9207, SHORT],
  ['FocalLength', 0x920a, RATIONAL], ['SubSecTimeOriginal', 0x9291, ASCII],
  ['WhiteBalance', 0xa403, SHORT], ['FocalLengthIn35mmFilm', 0xa405, SHORT],
  ['LensMake', 0xa433, ASCII], ['LensModel', 0xa434, ASCII],
]

function encodeField([key, id, type], tags) {
  const tag = tags[key] ?? (key === 'ISOSpeedRatings' ? tags.PhotographicSensitivity ?? tags.ISO : undefined)
  if (!tag) return null
  let bytes
  let count = 1
  if (type === ASCII) {
    const value = textValue(tag).replace(/[^\x20-\x7e]/g, '').slice(0, 256)
    if (!value) return null
    bytes = new TextEncoder().encode(value + '\0')
    count = bytes.length
  } else if (type === RATIONAL || type === SIGNED_RATIONAL) {
    const value = tag.value
    if (!Array.isArray(value) || value.length !== 2 || !value.every(Number.isInteger) || !value[1]) return null
    bytes = new Uint8Array(8)
    const view = new DataView(bytes.buffer)
    if (type === RATIONAL) {
      if (value.some(number => number < 0 || number > 0xffffffff)) return null
      view.setUint32(0, value[0], true)
      view.setUint32(4, value[1], true)
    } else {
      if (value.some(number => number < -0x80000000 || number > 0x7fffffff)) return null
      view.setInt32(0, value[0], true)
      view.setInt32(4, value[1], true)
    }
  } else {
    const value = Array.isArray(tag.value) && tag.value.length === 1 ? tag.value[0] : tag.value
    const max = type === SHORT ? 0xffff : 0xffffffff
    if (!Number.isInteger(value) || value < 0 || value > max) return null
    bytes = new Uint8Array(type === SHORT ? 2 : 4)
    const view = new DataView(bytes.buffer)
    if (type === SHORT) view.setUint16(0, value, true)
    else view.setUint32(0, value, true)
  }
  return { id, type, count, bytes }
}

function writeIfd(tiff, start, fields, dataOffset) {
  const view = new DataView(tiff.buffer)
  view.setUint16(start, fields.length, true)
  for (const [index, field] of fields.sort((a, b) => a.id - b.id).entries()) {
    const at = start + 2 + index * 12
    view.setUint16(at, field.id, true)
    view.setUint16(at + 2, field.type, true)
    view.setUint32(at + 4, field.count, true)
    if (field.bytes.length <= 4) tiff.set(field.bytes, at + 8)
    else {
      view.setUint32(at + 8, dataOffset, true)
      tiff.set(field.bytes, dataOffset)
      dataOffset += (field.bytes.length + 1) & ~1
    }
  }
  return dataOffset
}

function pngWithExif(image, tiff) {
  const chunk = new Uint8Array(tiff.length + 12)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, tiff.length)
  chunk.set([0x65, 0x58, 0x49, 0x66], 4) // eXIf
  chunk.set(tiff, 8)
  let crc = 0xffffffff
  for (const byte of chunk.subarray(4, 8 + tiff.length)) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  view.setUint32(8 + tiff.length, (crc ^ 0xffffffff) >>> 0)
  // Canvas creates a regular PNG whose IHDR ends at byte 33.
  return new Blob([image.slice(0, 33), chunk, image.slice(33)], { type: image.type })
}

async function webpWithExif(image, tiff, width, height) {
  const original = new Uint8Array(await image.slice(0, 30).arrayBuffer())
  const extended = new DataView(original.buffer).getUint32(12) === 0x56503858 // VP8X
  const header = new Uint8Array(30)
  header.set(original.subarray(0, extended ? 30 : 12))
  const view = new DataView(header.buffer)
  if (!extended) {
    header.set([0x56, 0x50, 0x38, 0x58], 12)
    view.setUint32(16, 10, true)
    for (let byte = 0; byte < 3; byte++) {
      header[24 + byte] = ((width - 1) >>> (8 * byte)) & 0xff
      header[27 + byte] = ((height - 1) >>> (8 * byte)) & 0xff
    }
  }
  header[20] |= 0x08
  const exif = new Uint8Array(8 + tiff.length + (tiff.length % 2))
  exif.set([0x45, 0x58, 0x49, 0x46])
  new DataView(exif.buffer).setUint32(4, tiff.length, true)
  exif.set(tiff, 8)
  view.setUint32(4, image.size - 8 + (extended ? 0 : 18) + exif.length, true)
  return new Blob([header, image.slice(extended ? 30 : 12), exif], { type: image.type })
}

export function attachCameraExif(image, tags, width, height) {
  const iso = cameraIso(tags)
  if (iso > 65535 && !tags.RecommendedExposureIndex && !tags.ISOSpeed && !tags.StandardOutputSensitivity) {
    tags = {
      ...tags,
      ISOSpeedRatings: { value: 65535 },
      SensitivityType: { value: 2 },
      RecommendedExposureIndex: { value: iso },
    }
  }
  const root = ifd0Fields.map(field => encodeField(field, tags)).filter(Boolean)
  const exif = exifFields.map(field => encodeField(field, tags)).filter(Boolean)
  if (!root.length && !exif.length) return image
  const rootStart = 8
  const ifdSize = list => 6 + list.length * 12
  const externalSize = list => list.reduce((size, field) =>
    size + (field.bytes.length > 4 ? ((field.bytes.length + 1) & ~1) : 0), 0)
  if (exif.length) {
    exif.push({ id: 0x9000, type: UNDEFINED, count: 4, bytes: new TextEncoder().encode('0232') })
    const pointer = new Uint8Array(4)
    new DataView(pointer.buffer).setUint32(0, rootStart + ifdSize(root) + 12, true)
    root.push({ id: 0x8769, type: LONG, count: 1, bytes: pointer })
  }
  const exifStart = rootStart + ifdSize(root)
  const dataStart = exifStart + (exif.length ? ifdSize(exif) : 0)
  const tiff = new Uint8Array(dataStart + externalSize(root) + externalSize(exif))
  tiff.set([0x49, 0x49, 0x2a, 0, rootStart, 0, 0, 0])
  const nextOffset = writeIfd(tiff, rootStart, root, dataStart)
  if (exif.length) writeIfd(tiff, exifStart, exif, nextOffset)
  if (image.type === 'image/png') return pngWithExif(image, tiff)
  if (image.type === 'image/webp') return webpWithExif(image, tiff, width, height)
  const length = 2 + 6 + tiff.length
  const header = new Uint8Array([0xff, 0xe1, length >> 8, length & 0xff, 0x45, 0x78, 0x69, 0x66, 0, 0])
  return new Blob([image.slice(0, 2), header, tiff, image.slice(2)], { type: image.type })
}
