export function base64File(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = () => reject(new Error('无法读取文件数据'))
    reader.readAsDataURL(blob)
  })
}

export async function streamFile(blob, writer, onProgress) {
  const chunkSize = 256 * 1024
  for (let offset = 0; offset < blob.size; offset += chunkSize) {
    const chunk = await base64File(blob.slice(offset, offset + chunkSize))
    if (!writer.appendSave(chunk)) throw new Error('无法写入输出文件')
    onProgress?.(Math.min(offset + chunkSize, blob.size) / blob.size)
  }
  if (!writer.finishSave()) throw new Error('无法完成保存')
}

export function downloadFile(blob, filename) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
