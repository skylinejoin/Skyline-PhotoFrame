export function jpegSize(bytes) {
  if (!bytes || bytes.byteLength < 2 || bytes.getUint16(0) !== 0xffd8) return null
  let pos = 2
  while (pos + 4 <= bytes.byteLength && bytes.getUint8(pos) === 0xff) {
    const marker = bytes.getUint8(pos + 1)
    if (marker === 0xff) { pos++; continue }
    if (marker === 0xda || marker === 0xd9) return null
    const length = bytes.getUint16(pos + 2)
    if (length < 2 || pos + 2 + length > bytes.byteLength) return null
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker) && length >= 8) {
      const width = bytes.getUint16(pos + 7)
      const height = bytes.getUint16(pos + 5)
      return width && height ? { width, height } : null
    }
    pos += 2 + length
  }
  return null
}
