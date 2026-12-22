export function base64File(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = () => reject(new Error('无法读取文件数据'))
    reader.readAsDataURL(blob)
  })
}

export function checkWriteAbort(signal) {
  if (signal?.aborted) throw new DOMException('导出已取消', 'AbortError')
}

export async function streamFile(blob, writer, onProgress, signal, readChunk = base64File) {
  checkWriteAbort(signal)
  const chunkSize = 256 * 1024
  for (let offset = 0; offset < blob.size; offset += chunkSize) {
    checkWriteAbort(signal)
    const chunk = await readChunk(blob.slice(offset, offset + chunkSize))
    checkWriteAbort(signal)
    if (!writer.appendSave(chunk)) throw new Error('无法写入输出文件')
    onProgress?.(Math.min(offset + chunkSize, blob.size) / blob.size)
  }
  checkWriteAbort(signal)
  if (!writer.finishSave()) throw new Error('无法完成保存')
}

// A successful finish is a commit boundary; never delete a completed file.
// On abort or failure after begin, Android's original cancelSave closes and
// removes the pending output (best effort on arbitrary SAF providers).
export async function writeNativePhoto(name, blob, writer, onProgress, signal, readChunk = base64File) {
  checkWriteAbort(signal)
  if (!writer.beginSave(name, blob.type)) throw new Error('无法在输出位置创建文件')
  try {
    await streamFile(blob, writer, onProgress, signal, readChunk)
  } catch (error) {
    try { writer.cancelSave() } catch { /* Preserve the original export error. */ }
    throw error
  }
}

export function downloadFile(blob, filename) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
