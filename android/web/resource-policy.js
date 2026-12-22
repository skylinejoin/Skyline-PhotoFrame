// SPDX-License-Identifier: GPL-3.0-only
import { jpegSize } from './jpeg-size.js'
export const MiB = 1024 * 1024
export const maxRawBytes = 192 * MiB
export const maxRasterBytes = 120 * MiB
export const maxQueueBytes = 768 * MiB
export const maxQueueItems = 80
export const rasterHeaderBytes = 4 * MiB
export const maxRawSourcePixels = 80_000_000

// deviceMemory is approximate and can be absent; no guess is a guarantee.
// Keep a generous default for common 24/45 MP cameras, limit lower-memory
// devices, and prevent simultaneous huge decoded JS/bitmap allocations.
export function decodedPixelLimit(deviceMemory) {
  if (Number.isFinite(deviceMemory) && deviceMemory > 0 && deviceMemory <= 2) return 24_000_000
  if (Number.isFinite(deviceMemory) && deviceMemory >= 8) return 64_000_000
  return 48_000_000
}

export function checkedPixels(width, height, limit) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1
      || width > Math.floor(limit / height)) throw new Error('照片像素过大，超出本机安全解码预算')
  return width * height
}

function ascii(view, at, value) {
  return at + value.length <= view.byteLength &&
    [...value].every((char, i) => view.getUint8(at + i) === char.charCodeAt(0))
}
function uint24(view, at) {
  return view.getUint8(at) | view.getUint8(at + 1) << 8 | view.getUint8(at + 2) << 16
}
function positive(width, height) { return width > 0 && height > 0 ? { width, height } : null }

// Only known, bounded header codecs are admitted; never ask a full-size
// bitmap decoder merely to discover the dimensions of untrusted input.
export function rasterSize(view) {
  const n = view.byteLength
  if (n >= 2 && view.getUint16(0) === 0xffd8) return jpegSize(view)
  if (n >= 24 && view.getUint32(0) === 0x89504e47
      && view.getUint32(4) === 0x0d0a1a0a
      && view.getUint32(8) === 13 && ascii(view, 12, 'IHDR')) {
    return positive(view.getUint32(16), view.getUint32(20))
  }
  if (n >= 10 && (ascii(view, 0, 'GIF87a') || ascii(view, 0, 'GIF89a'))) {
    return positive(view.getUint16(6, true), view.getUint16(8, true))
  }
  if (n >= 26 && ascii(view, 0, 'BM')) {
    const dib = view.getUint32(14, true)
    if (dib === 12) return positive(view.getUint16(18, true), view.getUint16(20, true))
    if (dib >= 40) return positive(view.getInt32(18, true), Math.abs(view.getInt32(22, true)))
    return null
  }
  if (n >= 20 && ascii(view, 0, 'RIFF') && ascii(view, 8, 'WEBP')) {
    const chunkLength = view.getUint32(16, true)
    if (n >= 30 && ascii(view, 12, 'VP8X') && chunkLength === 10) return positive(uint24(view, 24) + 1, uint24(view, 27) + 1)
    if (n >= 25 && ascii(view, 12, 'VP8L') && chunkLength >= 5 && view.getUint8(20) === 0x2f) {
      const bits = view.getUint32(21, true)
      return positive((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1)
    }
    if (n >= 30 && ascii(view, 12, 'VP8 ') && chunkLength >= 10 && view.getUint8(23) === 0x9d
        && view.getUint8(24) === 1 && view.getUint8(25) === 0x2a) {
      return positive(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff)
    }
  }
  return null
}

export async function preflightRaster(file, deviceMemory, signal) {
  if (file.size > maxRasterBytes) throw new Error('单张照片请小于 120 MB')
  let size
  let previous = 0
  for (const limit of [192 * 1024, rasterHeaderBytes]) {
    const length = Math.min(limit, file.size)
    if (length <= previous) break
    previous = length
    if (signal?.aborted) throw new DOMException('预览已取消', 'AbortError')
    const view = new DataView(await file.slice(0, length).arrayBuffer())
    if (signal?.aborted) throw new DOMException('预览已取消', 'AbortError')
    size = rasterSize(view)
    if (size) break
  }
  if (!size) throw new Error('无法在安全读取范围内确认图片像素，请转换为 JPG、PNG 或 WebP')
  checkedPixels(size.width, size.height, decodedPixelLimit(deviceMemory))
  return size
}

export function acceptQueue(existing, choices, isRaw) {
  const seen = new Set(existing.map(fileKey))
  let bytes = existing.reduce((sum, file) => sum + file.size, 0)
  const accepted = []
  let rejected = 0
  let duplicates = 0
  for (const file of choices) {
    const key = fileKey(file)
    if (seen.has(key)) { duplicates++; continue }
    if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > (isRaw(file) ? maxRawBytes : maxRasterBytes)
        || existing.length + accepted.length >= maxQueueItems || file.size > maxQueueBytes - bytes) {
      rejected++
      continue
    }
    seen.add(key)
    bytes += file.size
    accepted.push(file)
  }
  return { accepted, rejected, duplicates }
}

function fileKey(file) { return JSON.stringify([file.name, file.size, file.lastModified]) }
