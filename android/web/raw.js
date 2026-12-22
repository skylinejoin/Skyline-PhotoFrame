import workerUrl from './raw-decoder/dist/worker.js?url'
import coreUrl from './raw-decoder/dist/raw-core.js?url'
import wasmUrl from './raw-decoder/dist/raw-core.wasm?url'
import { readNefPreview } from './nef-preview'
import { readCameraTags } from './camera-metadata'
import { maxRawBytes, maxRawSourcePixels, checkedPixels, decodedPixelLimit, preflightRaster } from './resource-policy'

const previewCache = new Map()
const previewCacheLimit = 7
const previewCacheBytes = 28 * 1024 * 1024
const previewEdge = 1400
const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1

export function isRaw(file) {
  return /\.(nef|nrw|dng|cr2|cr3|arw|raf|orf|rw2|pef|srw|3fr|iiq|mos|rwl|x3f)$/i.test(file.name)
}

function absolute(url) {
  return new URL(url, document.baseURI).href
}

export function checkPreviewAbort(signal) {
  if (signal?.aborted) throw new DOMException('预览已取消', 'AbortError')
}

function decoder(signal) {
  const worker = new Worker(absolute(workerUrl))
  return {
    request(message, transfer = []) {
      checkPreviewAbort(signal)
      return new Promise((resolve, reject) => {
        const finish = (callback, value) => {
          clearTimeout(timer)
          signal?.removeEventListener('abort', abort)
          callback(value)
        }
        const abort = () => finish(reject, new DOMException('预览已取消', 'AbortError'))
        const timer = setTimeout(() => finish(reject, new Error('RAW 解码超时')), 120_000)
        signal?.addEventListener('abort', abort, { once: true })
        worker.onmessage = ({ data }) => {
          if (data.type === 'error') finish(reject, new Error(data.error || 'RAW 解码失败'))
          else finish(resolve, data.result)
        }
        worker.onerror = () => {
          finish(reject, new Error('RAW 解码器启动失败'))
        }
        worker.postMessage({ ...message, id: 1 }, transfer)
      })
    },
    dispose() { worker.terminate() },
  }
}

function readRawBytes(file, signal) {
  if (!signal) return file.arrayBuffer()
  checkPreviewAbort(signal)
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    const abort = () => reader.abort()
    const done = () => signal.removeEventListener('abort', abort)
    reader.onload = () => { done(); resolve(reader.result) }
    reader.onerror = () => { done(); reject(reader.error) }
    reader.onabort = () => { done(); reject(new DOMException('预览已取消', 'AbortError')) }
    signal.addEventListener('abort', abort, { once: true })
    reader.readAsArrayBuffer(file)
  })
}

async function initializedDecoder(signal) {
  const raw = decoder(signal)
  try {
    await raw.request({ type: 'init', coreUrl: absolute(coreUrl), wasmUrl: absolute(wasmUrl) })
    return raw
  } catch (error) {
    raw.dispose()
    throw error
  }
}

export function createRawExportSession(signal) {
  let raw
  return {
    hasNextRaw: false,
    async getDecoder() {
      raw ??= await initializedDecoder(signal)
      return raw
    },
    dispose() {
      raw?.dispose()
      raw = undefined
    },
  }
}

async function develop(file, halfSize, signal, session) {
  if (file.size > maxRawBytes) throw new Error('单张 RAW 请小于 192 MB')
  const raw = await (session ? session.getDecoder() : initializedDecoder(signal))
  let image
  let metadata
  try {
    const data = await readRawBytes(file, signal)
    metadata = await raw.request({ type: 'load', data, filename: file.name }, [data])
    checkedPixels(metadata.width, metadata.height, maxRawSourcePixels)
    // Half-resolution is only an estimate; check actual returned pixels again.
    const budget = decodedPixelLimit(navigator.deviceMemory)
    const factor = halfSize ? 2 : 1
    checkedPixels(Math.ceil(metadata.width / factor), Math.ceil(metadata.height / factor), budget)
    image = await raw.request({ type: 'process', options: { halfSize, colorSpace: 'srgb',
      cameraWhiteBalance: true, highlightMode: 2,
    } })
    if (session) {
      const reusable = session.hasNextRaw && metadata.width * metadata.height <= 28_000_000
        && (navigator.deviceMemory ?? 4) > 2
      if (reusable) await raw.request({ type: 'reset' }).catch(() => session.dispose())
      else session.dispose()
    }
  } catch (error) {
    session?.dispose()
    throw error
  } finally {
    if (!session) raw.dispose()
  }
  checkPreviewAbort(signal)
  const { width, height, colors, data } = image
  checkedPixels(width, height, decodedPixelLimit(navigator.deviceMemory))
  if (!Number.isInteger(colors) || colors < 3 || colors > 4 || data.length !== width * height * colors) {
    throw new Error('RAW 解码返回了无效的图像')
  }
  const rgba = new ImageData(width, height)
  if (littleEndian && data instanceof Uint8Array) {
    const pixels = new Uint32Array(rgba.data.buffer)
    for (let src = 0, dst = 0; src < data.length; src += colors, dst++) {
      pixels[dst] = data[src] | (data[src + 1] << 8) | (data[src + 2] << 16) | 0xff000000
    }
  } else {
    for (let src = 0, dst = 0; src < data.length; src += colors, dst += 4) {
      rgba.data[dst] = data[src]
      rgba.data[dst + 1] = data[src + 1]
      rgba.data[dst + 2] = data[src + 2]
      rgba.data[dst + 3] = 255
    }
  }
  return { image: await createImageBitmap(rgba), metadata }
}

function smaller(width, height) {
  const scale = Math.min(1, previewEdge / Math.max(width, height))
  return { resizeWidth: Math.max(1, Math.round(width * scale)), resizeHeight: Math.max(1, Math.round(height * scale)) }
}

async function orientedNefPreview(file, signal) {
  const preview = await readNefPreview(file, signal)
  checkPreviewAbort(signal)
  if (!preview) return null
  checkedPixels(preview.width, preview.height, decodedPixelLimit(navigator.deviceMemory))
  const image = await createImageBitmap(preview.jpeg, { imageOrientation: 'none', ...smaller(preview.width, preview.height) })
  const rotation = preview.orientation
  if (rotation === 1) return image
  const width = image.width
  const height = image.height
  const surface = document.createElement('canvas')
  surface.width = rotation >= 5 ? height : width
  surface.height = rotation >= 5 ? width : height
  const transform = {
    2: [-1, 0, 0, 1, width, 0], 3: [-1, 0, 0, -1, width, height], 4: [1, 0, 0, -1, 0, height],
    5: [0, 1, 1, 0, 0, 0], 6: [0, 1, -1, 0, height, 0], 7: [0, -1, -1, 0, height, width], 8: [0, -1, 1, 0, 0, width],
  }
  try {
    const context = surface.getContext('2d')
    context.setTransform(...transform[rotation])
    context.drawImage(image, 0, 0)
    return await createImageBitmap(surface)
  } finally {
    image.close()
    surface.width = 1
  }
}

async function openRaster(file, signal, size) {
  if (!size) await preflightRaster(file, navigator.deviceMemory, signal)
  checkPreviewAbort(signal)
  let image
  try {
    image = await createImageBitmap(file, { imageOrientation: 'from-image' })
    checkedPixels(image.width, image.height, decodedPixelLimit(navigator.deviceMemory))
    checkPreviewAbort(signal)
    return { image }
  } catch (error) {
    image?.close()
    if (error.name === 'AbortError') throw error
    throw new Error(image ? error.message : '无法读取这张图片，请选择可用的 JPG、PNG、WebP 或相机 RAW')
  }
}

async function scaledJpegPreview(file, signal, size) {
  if (!(file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name))
      || Math.max(size.width, size.height) <= previewEdge) return null
  const orientation = Number((await readCameraTags(file)).Orientation?.value)
  checkPreviewAbort(signal)
  const rotates = orientation >= 5 && orientation <= 8
  const dimensions = rotates ? smaller(size.height, size.width) : smaller(size.width, size.height)
  const image = await createImageBitmap(file, { imageOrientation: 'from-image', ...dimensions })
  if (!signal?.aborted && image.width === dimensions.resizeWidth && image.height === dimensions.resizeHeight) return image
  image.close()
  checkPreviewAbort(signal)
  return null
}

async function buildPreview(file, signal) {
  if (/\.(nef|nrw)$/i.test(file.name)) {
    const image = await orientedNefPreview(file, signal).catch(error => {
      checkPreviewAbort(signal)
      return null
    })
    if (image) return { image }
  }
  const raw = isRaw(file)
  const size = raw ? undefined : await preflightRaster(file, navigator.deviceMemory, signal)
  const jpeg = size ? await scaledJpegPreview(file, signal, size).catch(() => {
    checkPreviewAbort(signal)
    return null
  }) : null
  if (jpeg) return { image: jpeg }
  const source = raw ? await develop(file, true, signal) : await openRaster(file, signal, size)
  if (Math.max(source.image.width, source.image.height) <= previewEdge) return source
  try {
    checkPreviewAbort(signal)
    return { ...source, image: await createImageBitmap(source.image, smaller(source.image.width, source.image.height)) }
  } finally {
    source.image.close()
  }
}

export function discardPreviewSource(file) {
  const cached = previewCache.get(file)
  if (cached) {
    previewCache.delete(file)
    cached.image.close()
  }
}

export async function openPhoto(file, preview, signal, session) {
  try {
    if (!preview) return isRaw(file) ? await develop(file, false, signal, session) : await openRaster(file, signal)
    const existing = previewCache.get(file)
    const source = existing ?? await buildPreview(file, signal)
    if (signal?.aborted) {
      if (!existing) source.image.close()
      checkPreviewAbort(signal)
    }
    const previous = previewCache.get(file)
    if (previous && previous !== source) discardPreviewSource(file)
    previewCache.delete(file)
    previewCache.set(file, source)
    let bytes = 0
    for (const cached of previewCache.values()) bytes += cached.image.width * cached.image.height * 4
    while (previewCache.size > 1 && (previewCache.size > previewCacheLimit || bytes > previewCacheBytes)) {
      const [oldest, cached] = previewCache.entries().next().value
      bytes -= cached.image.width * cached.image.height * 4
      discardPreviewSource(oldest)
    }
    try {
      return { image: await createImageBitmap(source.image), metadata: source.metadata }
    } catch {
      return buildPreview(file, signal)
    }
  } catch (error) {
    if (error.name !== 'AbortError' && isRaw(file)) throw new Error('RAW 解码失败：' + error.message)
    throw error
  }
}
