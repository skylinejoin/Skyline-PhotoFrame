// SPDX-License-Identifier: GPL-3.0-only
export const metadataReadLimits = [2 * 1024 * 1024, 12 * 1024 * 1024]

function usable(tag) {
  if (tag == null) return false
  const present = value => value !== undefined && value !== null
    && (typeof value !== 'string' || (value.trim() !== '' && value.trim() !== '<faulty value>'))
    && (!Array.isArray(value) || value.some(present))
    && (typeof value !== 'number' || Number.isFinite(value))
  return typeof tag === 'object' ? present(tag.value) || present(tag.description) : present(tag)
}

function fillMissing(target, source, keys = Object.keys(source || {})) {
  for (const key of keys) {
    if (!usable(target[key]) && usable(source?.[key])) target[key] = source[key]
  }
  return target
}

const isoFields = ['PhotographicSensitivity', 'ISOSpeedRatings', 'ISO', 'SensitivityType',
  'RecommendedExposureIndex', 'ISOSpeed', 'StandardOutputSensitivity']
const isoValues = isoFields.filter(field => field !== 'SensitivityType')
const timeFields = ['DateTimeOriginal', 'OffsetTimeOriginal', 'SubSecTimeOriginal']
const referenceFields = ['Make', 'Model', 'FNumber', 'ExposureTime', 'FocalLength',
  'FocalLengthIn35mmFilm', 'LensMake', 'LensModel', 'ExposureProgram', 'ExposureBiasValue',
  'MeteringMode', 'WhiteBalance']

function fillGroups(target, source) {
  // Do not combine conflicting ISO aliases or append an unrelated exposure time zone.
  if (!isoValues.some(key => usable(target[key]))) fillMissing(target, source, isoFields)
  if (!usable(target.DateTimeOriginal)) fillMissing(target, source, timeFields)
}

// Original source fields are authoritative. LibRaw supplies missing same-source
// values; an explicitly chosen reference NEF supplies only permitted missing
// camera data. Never add location, telemetry, color profile or arbitrary tags
// from the unrelated/reference file.
export function mergeCameraTags(original = {}, raw = {}, reference = {}) {
  const result = fillMissing({}, original)
  const grouped = new Set([...isoFields, ...timeFields])
  fillMissing(result, raw, Object.keys(raw || {}).filter(key => !grouped.has(key)))
  fillGroups(result, raw)
  fillMissing(result, reference, referenceFields)
  fillGroups(result, reference)
  return result
}

// Read the bounded head of the source. If a larger parse fails, retain earlier
// useful values. A partial smaller parse is not treated as proof of completeness.
export async function readBoundedMetadata(file, parse) {
  let result = {}
  let previous = 0
  for (const limit of metadataReadLimits) {
    const length = Math.min(limit, file.size)
    if (length <= previous) break
    previous = length
    try {
      const tags = await parse(await file.slice(0, length).arrayBuffer())
      result = fillMissing(fillMissing({}, tags), result)
    } catch {
      // Partial, malformed or unsupported data: preserve earlier useful values.
    }
  }
  return result
}
