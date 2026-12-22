export const exportFormats = {
  jpeg: { mime: 'image/jpeg', extension: 'jpg' },
  png: { mime: 'image/png', extension: 'png' },
  webp: { mime: 'image/webp', extension: 'webp' },
}

export const exportSizes = {
  high: { maxSide: 9000, maxArea: 36_000_000 },
  share: { maxSide: 2048, maxArea: 2048 ** 2 },
}
