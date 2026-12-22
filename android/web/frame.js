import { getDefTemp } from '@common/const/def-temps'
import { TextTool } from '@web/modules/text-tool'
import { loadImage } from '@web/util/util'
import { attachCameraExif, cameraSourceValues, captureTimestamp, mergeCameraTags, photoColorProfile, readCameraTags, tagsFromRaw } from './camera-metadata'
import { checkPreviewAbort, openPhoto } from './raw'
import { ensureCaptionFonts } from './caption-settings'
import { cameraIdentity, cameraMark, drawCameraMark } from './camera-mark'
import { cameraLogoFile } from './camera-brands'
import { exportFormats, exportSizes } from './export-formats'
import { telemetryWatermarkRows } from './telemetry'

const ratios = { landscape: 3 / 2, square: 1, portrait: 4 / 5, wide: 16 / 9 }
const captionImages = new Map()
const layoutGutterRate = 0.06

function cachedCaptionImage(url) {
  if (!captionImages.has(url)) {
    if (captionImages.size >= 20) captionImages.delete(captionImages.keys().next().value)
    captionImages.set(url, loadImage(url).catch(error => {
      captionImages.delete(url)
      throw error
    }))
  }
  return captionImages.get(url)
}

function textConfiguration(tags, options, height, dark) {
  const values = cameraSourceValues(tags)
  const mark = cameraIdentity(tags, options)
  if (mark.selected || (mark.logo && !values.Make)) values.Make = mark.make
  const profile = photoColorProfile(tags, options.colorProfile)
  const timestamp = options.captureTime ? captureTimestamp(tags, options.captureFormat) : ''
  const signatureStyle = options.signatureStyle || 'default'
  const replaceText = (field, value) => ({ ...field, show: true, use: true, forceUse: true, type: 'text', value })
  const fields = options.captions.fields.map(field => {
    if (field.key === 'DateTimeOriginal' && timestamp) return replaceText(field, timestamp)
    if (field.key === 'PersonalSign' && options.signature) {
      const sign = field.use ? field : { ...field, use: true, value: options.signature }
      if (signatureStyle === 'default') return sign
      return { ...sign, font: { ...sign.font, use: true, bold: false, italic: signatureStyle === 'italic',
        size: signatureStyle === 'small' ? 1.6 : sign.font.size || 2.2 } }
    }
    if (field.key === 'Model' && mark.overrideModel) return replaceText(field, mark.model)
    if (field.key === 'Make' && mark.customLogo) {
      return { ...field, show: true, use: true, forceUse: true, type: 'img', wImg: mark.customLogo, bImg: mark.customLogo }
    }
    if (field.key === 'Make' && (mark.selected || options.photoMark?.brand === 'text')) return { ...field, show: true, use: false }
    if (field.key === 'ColorProfile') {
      if (options.colorProfile === 'hidden') return { ...field, show: false }
      if (profile) return replaceText(field, profile)
    }
    if (field.key === 'WatermarkDetails' && mark.details) return replaceText(field, mark.details)
    if (field.key === 'FilmMark' && mark.film) return replaceText(field, mark.film)
    return field
  })
  const temps = options.captions.temps.map(template => {
    if (template.type !== 'system' || !template.key.startsWith('exif-params')) return template
    if (mark.details) return { ...template, use: false }
    let text = template.temp
    if (!values.FocalLengthIn35mmFormat && values.FocalLength) text = text.replaceAll('{FocalLengthIn35mmFormat}', '{FocalLength}')
    text = text.replace(/\S+/g, word => {
      const fieldsInWord = [...word.matchAll(/\{([a-z0-9]+)\}/gi)]
      return fieldsInWord.some(([, key]) => !values[key] && !fields.find(field => field.key === key)?.use) ? '' : word
    }).trim()
    return { ...template, temp: text }
  })
  if (options.signature && !temps.some(template => template.use && template.temp.includes('{PersonalSign}'))) {
    temps.push(getDefTemp({ use: true, temp: '{PersonalSign}', font: { ...getDefTemp().font, bold: true } }))
  }
  if (profile && !temps.some(template => template.use && template.temp.includes('{ColorProfile}'))) {
    temps.push(getDefTemp({ use: true, temp: '{ColorProfile}' }))
  }
  if (timestamp && !temps.some(template => template.use && template.temp.includes('{DateTimeOriginal}'))) {
    temps.push(getDefTemp({ use: true, temp: '{DateTimeOriginal}' }))
  }
  if ((mark.overrideModel || mark.selected || mark.customLogo)
    && !temps.some(template => template.use && /\{(?:Make|Model)\}/.test(template.temp))) {
    temps.unshift(getDefTemp({ use: true, temp: '{Make} {Model}', font: { ...getDefTemp().font, bold: true, size: 3 } }))
  }
  for (const [key, value] of [['WatermarkDetails', mark.details], ['FilmMark', mark.film]]) {
    if (value && !temps.some(template => template.use && template.temp.includes(`{${key}}`))) {
      temps.push(getDefTemp({ use: true, temp: `{${key}}` }))
    }
  }
  for (const [index, value] of telemetryWatermarkRows(tags, options.telemetry, options.telemetryOverrides).entries()) {
    const key = 'TelemetryRow' + index
    fields.push({ key, show: true, use: true, forceUse: true, type: 'text', value, font: { use: false } })
    temps.push(getDefTemp({ use: true, temp: `{${key}}`, font: { ...getDefTemp().font, size: 1.9 } }))
  }
  return {
    exif: values,
    options: {
      bgHeight: height,
      options: { font: options.captions.font, solid_bg: dark, text_margin: options.textMargin },
      fields,
      temps,
      logoPath: '',
      logoImages: mark.logo ? {
        wImg: new URL(cameraLogoFile(mark.logo, false), document.baseURI).href,
        bImg: new URL(cameraLogoFile(mark.logo, true), document.baseURI).href,
      } : undefined,
      returnCanvas: true,
      imageLoader: cachedCaptionImage,
    },
  }
}

function canvas(width, height) {
  const surface = document.createElement('canvas')
  surface.width = width
  surface.height = height
  return surface
}

function drawCover(context, source, width, height, overscan = 0) {
  const scale = Math.max((width + overscan * 2) / source.width, (height + overscan * 2) / source.height)
  const w = source.width * scale
  const h = source.height * scale
  context.drawImage(source, (width - w) / 2, (height - h) / 2, w, h)
}

function isLightColor(color) {
  const channels = color.slice(1).match(/../g).map(value => parseInt(value, 16))
  return channels[0] * 0.299 + channels[1] * 0.587 + channels[2] * 0.114 > 150
}

function drawBackground(context, source, width, height, options, preview) {
  if (options.background === 'solid') {
    context.fillStyle = options.color
    context.fillRect(0, 0, width, height)
    return
  }

  const reduction = Math.min(1, (preview ? 256 : 480) / Math.max(width, height))
  const background = canvas(Math.ceil(width * reduction), Math.ceil(height * reduction))
  const brush = background.getContext('2d', { alpha: false })
  const blur = options.blur * Math.min(background.width, background.height) / 1000
  brush.filter = `blur(${blur}px)`
  drawCover(brush, source, background.width, background.height, blur * 3)
  context.drawImage(background, 0, 0, width, height)
  background.width = 1
  context.fillStyle = 'rgb(0 0 0 / 47%)'
  context.fillRect(0, 0, width, height)
}

function roundedRect(context, x, y, width, height, radius) {
  context.beginPath()
  context.moveTo(x + radius, y)
  context.arcTo(x + width, y, x + width, y + height, radius)
  context.arcTo(x + width, y + height, x, y + height, radius)
  context.arcTo(x, y + height, x, y, radius)
  context.arcTo(x, y, x + width, y, radius)
  context.closePath()
}

function drawCaptions(context, captions, width, height, scale, bottom) {
  let y = height - bottom
  for (const line of [...captions].reverse()) {
    const w = Math.min(line.w * scale, width)
    const h = line.h * scale
    y -= h
    if (line.w && line.h) context.drawImage(line.canvas, (width - w) / 2, y, w, h)
  }
}

function drawShadow(context, surface, left, top, width, height, radius, spread) {
  // Use the same normalized mask for previews and output. Canvas shadowBlur
  // depends on absolute device pixels and saturates for large exported photos.
  const scale = Math.min(1, 480 / Math.max(surface.width, surface.height))
  const mask = canvas(Math.ceil(surface.width * scale), Math.ceil(surface.height * scale))
  const brush = mask.getContext('2d')
  try {
    const x = left * scale
    const y = top * scale
    const w = width * scale
    const h = height * scale
    const r = radius * scale
    const softness = spread * scale
    brush.filter = `blur(${softness / 2}px)`
    brush.fillStyle = 'rgb(0 0 0 / 74%)'
    roundedRect(brush, x, y + softness * 0.14, w, h, r)
    brush.fill()

    // Keep the original background visible through transparent photo pixels.
    brush.filter = 'none'
    brush.globalCompositeOperation = 'destination-out'
    brush.fillStyle = '#000'
    roundedRect(brush, x, y, w, h, r)
    brush.fill()
    context.drawImage(mask, 0, 0, mask.width / scale, mask.height / scale)
  } finally {
    mask.width = 1
  }
}

export async function renderFrame(file, options, preview = false, referenceTags, signal, transient = false, rawSession) {
  const [photo, originalTags] = await Promise.all([openPhoto(file, preview, signal, rawSession), readCameraTags(file)])
  let { image } = photo
  const { metadata } = photo

  let surface
  let captions = []
  try {
    checkPreviewAbort(signal)
    if (options.crop) {
      const rect = options.crop
      const x = Math.min(image.width - 1, Math.round(rect.x * image.width))
      const y = Math.min(image.height - 1, Math.round(rect.y * image.height))
      const w = Math.max(1, Math.min(image.width - x, Math.round(rect.width * image.width)))
      const h = Math.max(1, Math.min(image.height - y, Math.round(rect.height * image.height)))
      const cropped = await createImageBitmap(image, x, y, w, h)
      image.close()
      image = cropped
      checkPreviewAbort(signal)
    }
    const tags = mergeCameraTags(originalTags, tagsFromRaw(metadata), referenceTags)
    const sourceRatio = image.width / image.height
    const ratio = options.ratio === 'custom' ? options.customRatio
      : options.ratio === 'auto-landscape' ? Math.max(sourceRatio, 1 / sourceRatio)
        : ratios[options.ratio] || sourceRatio
    const naturalWidth = Math.max(image.width, image.height * ratio) / (options.fill / 100)
    const naturalHeight = naturalWidth / ratio
    const outputSize = options.exportSize || exportSizes.high
    const maxSide = preview ? (transient ? 720 : 1100) : outputSize.maxSide
    const maxArea = preview ? maxSide ** 2 : outputSize.maxArea
    const textScale = Math.min(1, maxSide / Math.max(naturalWidth, naturalHeight), Math.sqrt(maxArea / (naturalWidth * naturalHeight)))
    const dark = options.background === 'solid' && isLightColor(options.color)
    const useCameraMark = options.markStyle === 'camera-strip'
    const mark = useCameraMark ? cameraMark(tags, options) : null
    if (mark) await ensureCaptionFonts({ font: mark.font, temps: [], fields: [] })
    if (!useCameraMark) {
      const model = textConfiguration(tags, options, naturalHeight * textScale, dark)
      await ensureCaptionFonts(options.captions)
      checkPreviewAbort(signal)
      captions = await new TextTool(model.exif, model.options).genTextImg()
    }
    checkPreviewAbort(signal)
    const mainGap = Math.max(naturalHeight * options.verticalMargin / 100, image.height * layoutGutterRate)
    const textHeight = captions.reduce((sum, line) => sum + line.h / textScale, 0)
    const bottom = captions.length ? naturalHeight * 0.027 : 0
    const markHeight = mark ? Math.max(naturalWidth * 0.081, naturalHeight * 0.12)
      * (1 + mark.rows.length * 0.32) : 0
    const lowerGap = captions.length ? mainGap * 0.5 + bottom + textHeight : mainGap + markHeight
    const height = Math.max(naturalHeight, image.height + mainGap + lowerGap)
    const width = height * ratio
    const scale = Math.min(1, maxSide / Math.max(width, height), Math.sqrt(maxArea / (width * height)))
    surface = canvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)))
    const context = surface.getContext('2d', { alpha: false })
    if (!context) throw new Error('当前手机无法创建所需的图片尺寸')
    drawBackground(context, image, surface.width, surface.height, options, preview)
    const top = (mainGap + (height - image.height - mainGap - lowerGap) / 2) * scale
    const w = image.width * scale
    const h = image.height * scale
    const left = (surface.width - w) / 2
    const radius = Math.min(w, h) * options.rounding / 100
    if (options.shadow > 0) {
      drawShadow(context, surface, left, top, w, h, radius, h * options.shadow / 100)
    }
    context.save()
    roundedRect(context, left, top, w, h, radius)
    context.clip()
    context.drawImage(image, left, top, w, h)
    context.restore()
    if (mark) await drawCameraMark(context, surface.width, surface.height, markHeight * scale, mark, cachedCaptionImage)
    else drawCaptions(context, captions, surface.width, surface.height, scale / textScale, bottom * scale)
    checkPreviewAbort(signal)
    if (preview) return await createImageBitmap(surface)
    const mime = (options.format || exportFormats.jpeg).mime
    const output = await new Promise((resolve, reject) => {
      surface.toBlob(blob => blob?.type === mime ? resolve(blob) : reject(new Error('当前设备无法生成所选格式')),
        mime, options.quality / 100)
    })
    return options.keepExif === false ? output : await attachCameraExif(output, tags, surface.width, surface.height)
  } finally {
    image.close()
    for (const line of captions) line.canvas.width = 1
    if (surface) surface.width = 1
  }
}
