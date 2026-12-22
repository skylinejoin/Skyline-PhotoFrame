import { openPhoto } from './raw'

const whole = { x: 0, y: 0, width: 1, height: 1 }
const clamp = (value, min, max) => Math.max(min, Math.min(max, value))

function centeredCrop(width, height, ratio, area = whole) {
  if (!ratio) return { ...area }
  const fractionRatio = ratio * height / width
  const w = Math.min(area.width, area.height * fractionRatio)
  const h = w / fractionRatio
  return { x: area.x + (area.width - w) / 2, y: area.y + (area.height - h) / 2, width: w, height: h }
}

export function createCropEditor(onApply) {
  const dialog = document.getElementById('crop-dialog')
  const canvas = document.getElementById('crop-preview')
  const status = document.getElementById('crop-status')
  const ratio = document.getElementById('crop-ratio')
  const apply = document.getElementById('apply-crop')
  const context = canvas.getContext('2d', { alpha: false })
  const saved = new WeakMap()
  let photo
  let bitmap
  let controller
  let crop = { ...whole }
  let gesture

  function cropPoints() {
    const { x, y, width, height } = crop
    return [[x, y], [x + width, y], [x, y + height], [x + width, y + height]]
  }

  function displayRect() {
    const box = canvas.getBoundingClientRect()
    const factor = Math.min(box.width / canvas.width, box.height / canvas.height)
    const width = canvas.width * factor
    const height = canvas.height * factor
    return { x: box.left + (box.width - width) / 2, y: box.top + (box.height - height) / 2, width, height }
  }

  function paint() {
    if (!bitmap) return
    const w = canvas.width
    const h = canvas.height
    context.drawImage(bitmap, 0, 0)
    const x = crop.x * w
    const y = crop.y * h
    const cw = crop.width * w
    const ch = crop.height * h
    context.fillStyle = 'rgba(0, 0, 0, 0.55)'
    context.fillRect(0, 0, w, y)
    context.fillRect(0, y + ch, w, h - y - ch)
    context.fillRect(0, y, x, ch)
    context.fillRect(x + cw, y, w - x - cw, ch)
    const line = Math.max(1, w / Math.max(1, displayRect().width))
    context.strokeStyle = '#faf7ed'
    context.lineWidth = line * 2
    context.strokeRect(x, y, cw, ch)
    context.globalAlpha = 0.55
    context.lineWidth = line
    context.beginPath()
    for (const fraction of [1 / 3, 2 / 3]) {
      context.moveTo(x + cw * fraction, y)
      context.lineTo(x + cw * fraction, y + ch)
      context.moveTo(x, y + ch * fraction)
      context.lineTo(x + cw, y + ch * fraction)
    }
    context.stroke()
    context.globalAlpha = 1
    context.fillStyle = '#faf7ed'
    for (const [cx, cy] of cropPoints()) {
      const radius = line * 5
      context.fillRect(clamp(cx * w - radius, 0, w - 2 * radius),
        clamp(cy * h - radius, 0, h - 2 * radius), radius * 2, radius * 2)
    }
  }

  function point(event, rect) {
    return { x: (event.clientX - rect.x) / rect.width, y: (event.clientY - rect.y) / rect.height }
  }

  canvas.addEventListener('pointerdown', event => {
    if (!bitmap || gesture || event.button > 0) return
    const rect = displayRect()
    const cursor = point(event, rect)
    const corner = cropPoints().findIndex(([x, y]) =>
      Math.hypot((cursor.x - x) * rect.width, (cursor.y - y) * rect.height) <= 28)
    if (corner === -1 && (cursor.x < crop.x || cursor.y < crop.y
      || cursor.x > crop.x + crop.width || cursor.y > crop.y + crop.height)) return
    const anchor = corner < 0 ? null : cropPoints()[3 - corner]
    gesture = { id: event.pointerId, rect, cursor, corner, anchor, initial: { ...crop } }
    canvas.setPointerCapture(event.pointerId)
    event.preventDefault()
  })

  canvas.addEventListener('pointermove', event => {
    if (!gesture || gesture.id !== event.pointerId) return
    const cursor = point(event, gesture.rect)
    const { initial, corner, anchor } = gesture
    if (corner === -1) {
      crop.x = clamp(initial.x + cursor.x - gesture.cursor.x, 0, 1 - crop.width)
      crop.y = clamp(initial.y + cursor.y - gesture.cursor.y, 0, 1 - crop.height)
    } else {
      const [ax, ay] = anchor
      const dx = corner % 2 === 0 ? -1 : 1
      const dy = corner < 2 ? -1 : 1
      const maxWidth = dx < 0 ? ax : 1 - ax
      const maxHeight = dy < 0 ? ay : 1 - ay
      const minWidth = Math.min(0.05, maxWidth)
      const minHeight = Math.min(0.05, maxHeight)
      let width = clamp((cursor.x - ax) * dx, minWidth, maxWidth)
      let height = clamp((cursor.y - ay) * dy, minHeight, maxHeight)
      if (ratio.value) {
        const fraction = Number(ratio.value) * canvas.height / canvas.width
        const max = Math.min(maxWidth, maxHeight * fraction)
        width = clamp(Math.max(width, height * fraction), Math.min(max, Math.max(minWidth, minHeight * fraction)), max)
        height = width / fraction
      }
      crop = { x: dx < 0 ? ax - width : ax, y: dy < 0 ? ay - height : ay, width, height }
    }
    paint()
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, event => { if (gesture?.id === event.pointerId) gesture = undefined })
  }
  canvas.addEventListener('keydown', event => {
    if (!bitmap || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
    const axis = ['ArrowLeft', 'ArrowRight'].includes(event.key) ? 'x' : 'y'
    const amount = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -0.01 : 0.01
    crop[axis] = clamp(crop[axis] + amount, 0, 1 - (axis === 'x' ? crop.width : crop.height))
    paint()
    event.preventDefault()
  })
  ratio.addEventListener('change', () => {
    if (!bitmap) return
    crop = centeredCrop(canvas.width, canvas.height, Number(ratio.value), ratio.value ? whole : crop)
    paint()
  })
  document.getElementById('reset-crop').addEventListener('click', () => {
    ratio.value = ''
    crop = { ...whole }
    paint()
  })
  document.getElementById('cancel-crop').addEventListener('click', () => dialog.close())
  apply.addEventListener('click', () => {
    if (!bitmap || !photo) return
    if (crop.x === 0 && crop.y === 0 && crop.width === 1 && crop.height === 1) saved.delete(photo)
    else saved.set(photo, { rect: { ...crop }, ratio: ratio.value })
    const selected = photo
    dialog.close()
    onApply(selected)
  })
  dialog.addEventListener('close', () => {
    if (dialog.open) return
    controller?.abort()
    bitmap?.close()
    bitmap = undefined
    photo = undefined
    gesture = undefined
    canvas.width = 1
  })
  new ResizeObserver(() => { if (dialog.open) paint() }).observe(canvas)

  return {
    forPhoto(file) { return saved.get(file)?.rect },
    async open(file) {
      if (!file || dialog.open) return
      controller?.abort()
      bitmap?.close()
      bitmap = undefined
      gesture = undefined
      photo = file
      const previous = saved.get(file)
      crop = previous ? { ...previous.rect } : { ...whole }
      ratio.value = previous?.ratio || ''
      status.textContent = '正在读取照片…'
      apply.disabled = true
      canvas.hidden = true
      dialog.showModal()
      const job = new AbortController()
      controller = job
      try {
        const { image } = await openPhoto(file, true, job.signal)
        if (job.signal.aborted) { image.close(); return }
        bitmap = image
        canvas.width = image.width
        canvas.height = image.height
        canvas.hidden = false
        status.textContent = ''
        apply.disabled = false
        paint()
      } catch (error) {
        if (!job.signal.aborted) status.textContent = error.message
      }
    },
  }
}
