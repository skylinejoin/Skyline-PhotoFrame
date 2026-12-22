import { cameraCaptionValues, cameraSourceValues, captureTimestamp, photoColorProfile } from './camera-metadata'
import { cameraBrands, cameraLogoFile } from './camera-brands'
import { telemetryWatermarkRows } from './telemetry'

export function cameraIdentity(tags, options) {
  const original = cameraSourceValues(tags)
  const camera = cameraCaptionValues(tags)
  const manual = options.photoMark || {}
  const selected = Object.prototype.hasOwnProperty.call(cameraBrands, manual.brand) ? manual.brand : ''
  let model = camera.Brand === 'sony' || camera.Brand === 'nikon' ? camera.Model : original.Model
  const actualMake = cameraBrands[camera.Brand]?.[0] || camera.Make
  const make = cameraBrands[selected]?.[0] || actualMake
  if (make && model?.toLowerCase().startsWith(make.toLowerCase() + ' ')) model = model.slice(make.length + 1)
  const overrideModel = Boolean(manual.title || (selected && selected !== camera.Brand))
  if (overrideModel) model = manual.title || ''
  const logo = selected || ((manual.brand === undefined || manual.brand === 'auto') && options.logo ? camera.Brand : '')
  return { camera, make, model, logo: cameraLogoFile(logo, true) ? logo : '', selected, overrideModel,
    customLogo: manual.brand === 'custom' ? manual.customLogo : '',
    details: manual.details || '', film: manual.filmLabel || '' }
}

export function cameraMark(tags, options) {
  const { camera, make, model, logo, customLogo, details, film } = cameraIdentity(tags, options)
  const equivalent = camera.FocalLengthIn35mmFormat
  const exposure = details || [
    (equivalent || camera.FocalLength) && `${equivalent || camera.FocalLength} mm`,
    camera.FNumber && `ƒ/${camera.FNumber}`,
    camera.ExposureTime && `${camera.ExposureTime} s`,
    camera.ISO && `ISO ${camera.ISO}`,
  ].filter(Boolean).join('  ·  ')
  const profile = photoColorProfile(tags, options.colorProfile)
  const signature = options.signature
  const rows = telemetryWatermarkRows(tags, options.telemetry, options.telemetryOverrides).map(text => ({ text }))
  const timestamp = options.captureTime ? captureTimestamp(tags, options.captureFormat) : ''
  if (timestamp) rows.unshift({ text: timestamp })
  const styledSignature = signature && ['small', 'italic'].includes(options.signatureStyle)
  if (styledSignature) rows.push({ text: signature, small: options.signatureStyle === 'small', italic: options.signatureStyle === 'italic' })
  return { make, model, logo, customLogo, exposure, profile, film, signature: styledSignature ? '' : signature, font: options.captions.font,
    rows }
}

export async function drawCameraMark(context, width, height, markHeight, mark, loadImage) {
  if (markHeight < 1) return
  const y = height - markHeight
  const inset = width * 0.045
  const baseHeight = markHeight / (1 + mark.rows.length * 0.32)
  const titleSize = Math.max(1, Math.min(width * 0.038, baseHeight * 0.30))
  const restSize = Math.max(1, Math.min(width * 0.026, baseHeight * 0.23))
  const top = y + baseHeight * 0.36
  const detail = y + baseHeight * 0.73
  let logo
  const logoSource = mark.customLogo || cameraLogoFile(mark.logo, true)
  if (logoSource) logo = await loadImage(new URL(logoSource, document.baseURI).href).catch(() => null)

  context.save()
  context.fillStyle = '#faf9f6'
  context.fillRect(0, y, width, markHeight)
  context.fillStyle = '#dedbd4'
  context.fillRect(0, y, width, Math.max(1, width * 0.0012))

  let textLeft = inset
  if (logo) {
    const logoHeight = titleSize * 0.98
    const logoWidth = Math.min(width * 0.15, logoHeight * logo.naturalWidth / logo.naturalHeight)
    context.drawImage(logo, inset, top - logoHeight / 2, logoWidth, logoHeight)
    textLeft += logoWidth + width * 0.023
  }
  const cameraName = [logo ? '' : mark.make, mark.model].filter(Boolean).join(' ') || (logo ? '' : 'Skyline PhotoFrame')
  const font = mark.font === 'sans-serif' ? mark.font : `${mark.font}, sans-serif`
  context.textBaseline = 'middle'
  context.fillStyle = '#1c1c1b'
  context.font = `bold ${titleSize}px ${font}`
  context.fillText(cameraName, textLeft, top, Math.max(1, width - inset - textLeft))

  const caption = [mark.exposure, mark.film, mark.signature].filter(Boolean).join('  ·  ')
  context.fillStyle = '#555350'
  context.font = `${restSize}px ${font}`
  const right = width - inset
  const available = right - inset
  let badgeWidth = 0
  if (mark.profile) {
    const pad = restSize * 0.42
    badgeWidth = Math.min(available, context.measureText(mark.profile).width + pad * 2)
    const badgeX = right - badgeWidth
    context.fillStyle = '#eae7df'
    context.fillRect(badgeX, detail - restSize * 0.78, badgeWidth, restSize * 1.56)
    context.fillStyle = '#34312d'
    context.fillText(mark.profile, badgeX + pad, detail, Math.max(1, badgeWidth - pad * 2))
  }
  context.fillStyle = '#555350'
  const captionWidth = available - (badgeWidth ? badgeWidth + restSize * 0.65 : 0)
  if (caption && captionWidth > 1) context.fillText(caption, inset, detail, captionWidth)
  for (const [line, { text, small, italic }] of mark.rows.entries()) {
    context.font = (italic ? 'italic ' : '') + (small ? restSize * 0.78 : restSize) + 'px ' + font
    context.fillText(text, inset, y + baseHeight * (1.06 + line * 0.32), available)
  }
  context.restore()
}
