import { jpegSize } from './jpeg-size'

const offsets = { subIfds: 0x014a, orientation: 0x0112, jpegStart: 0x0201, jpegLength: 0x0202 }

async function read(file, start, length) {
  if (start < 0 || length < 1 || start + length > file.size) return null
  return new DataView(await file.slice(start, start + length).arrayBuffer())
}

export async function readNefPreview(file, signal) {
  const header = await read(file, 0, 8)
  if (!header) return null
  const order = header.getUint16(0)
  if (order !== 0x4949 && order !== 0x4d4d) return null
  const little = order === 0x4949
  if (header.getUint16(2, little) !== 42) return null
  let orientation = 1
  const pending = [header.getUint32(4, little)]
  const visited = new Set()
  const ranges = []
  while (pending.length && visited.size < 12) {
    if (signal?.aborted) return null
    const address = pending.shift()
    if (address < 8 || visited.has(address)) continue
    visited.add(address)
    const prefix = await read(file, address, 2)
    const count = prefix?.getUint16(0, little) || 0
    if (!count || count > 512) continue
    const entries = await read(file, address + 2, count * 12 + 4)
    if (!entries) continue
    const next = entries.getUint32(count * 12, little)
    if (next) pending.push(next)
    let start
    let length
    for (let entry = 0; entry < count; entry++) {
      const pos = entry * 12
      const tag = entries.getUint16(pos, little)
      const type = entries.getUint16(pos + 2, little)
      const items = entries.getUint32(pos + 4, little)
      if (tag === offsets.subIfds && (type === 4 || type === 13) && items >= 1 && items <= 12) {
        const pointer = entries.getUint32(pos + 8, little)
        if (items === 1) pending.push(pointer)
        else {
          const table = await read(file, pointer, items * 4)
          if (table) for (let i = 0; i < items; i++) pending.push(table.getUint32(i * 4, little))
        }
      }
      if (items !== 1 || (type !== 3 && type !== 4)) continue
      const value = type === 3 ? entries.getUint16(pos + 8, little) : entries.getUint32(pos + 8, little)
      if (tag === offsets.orientation && visited.size === 1 && value >= 1 && value <= 8) orientation = value
      if (tag === offsets.jpegStart) start = value
      if (tag === offsets.jpegLength) length = value
    }
    if (start > 0 && length >= 4 && length <= 20 * 1024 * 1024 && start + length <= file.size) {
      ranges.push({ start, length })
    }
  }
  if (signal?.aborted) return null
  const candidates = (await Promise.all(ranges.map(async ({ start, length }) => {
    const size = jpegSize(await read(file, start, Math.min(length, 64 * 1024)))
    if (!size || !size.width || !size.height || size.width * size.height > 80_000_000) return null
    return { ...size, start, length, edge: Math.max(size.width, size.height) }
  }))).filter(Boolean).sort((a, b) => a.edge - b.edge)
  const best = candidates.find(candidate => candidate.edge >= 1100) ?? candidates[candidates.length - 1]
  if (!best || best.edge < 480) return null
  return { ...best, orientation, jpeg: file.slice(best.start, best.start + best.length, 'image/jpeg') }
}
