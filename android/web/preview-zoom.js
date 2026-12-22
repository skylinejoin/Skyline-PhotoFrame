// Zoom only the rendered preview; the original canvas bitmap and export are untouched.
export function clampView(view, viewport, bitmap) {
  const scale = Math.max(1, Math.min(5, view.scale))
  if (!viewport.width || !viewport.height || !bitmap.width || !bitmap.height) return { scale: 1, x: 0, y: 0 }
  const fit = Math.min(viewport.width / bitmap.width, viewport.height / bitmap.height)
  const maxX = Math.max(0, (bitmap.width * fit * scale - viewport.width) / 2)
  const maxY = Math.max(0, (bitmap.height * fit * scale - viewport.height) / 2)
  return { scale, x: Math.max(-maxX, Math.min(maxX, view.x)), y: Math.max(-maxY, Math.min(maxY, view.y)) }
}
export function pinchView(view, before, after) {
  const scale = Math.max(1, Math.min(5, view.scale * after.distance / Math.max(1, before.distance)))
  const ratio = scale / view.scale
  return { scale, x: after.x - (before.x - view.x) * ratio, y: after.y - (before.y - view.y) * ratio }
}
export function createPreviewZoom(canvas, resetButton) {
  const viewport = canvas.parentElement
  const pointers = new Map()
  let view = { scale: 1, x: 0, y: 0 }, previous, gesture = false, suppressUntil = 0
  const apply = next => {
    view = clampView(next, { width: canvas.clientWidth, height: canvas.clientHeight }, canvas)
    canvas.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.scale})`
    resetButton.hidden = view.scale <= 1
  }
  const reset = () => { pointers.clear(); previous = undefined; gesture = false; apply({ scale: 1, x: 0, y: 0 }) }
  const measure = () => {
    const [a, b] = [...pointers.values()]
    if (!a) return undefined
    const rect = viewport.getBoundingClientRect()
    return { x: (b ? (a.x + b.x) / 2 : a.x) - (rect.left + rect.width / 2),
      y: (b ? (a.y + b.y) / 2 : a.y) - (rect.top + rect.height / 2), distance: b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }
  }
  canvas.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (pointers.size >= 2) return
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    canvas.setPointerCapture(event.pointerId)
    previous = measure()
    if (pointers.size === 2) gesture = true
  })
  canvas.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    const current = measure()
    if (previous && current) {
      if (pointers.size === 2) { gesture = true; apply(pinchView(view, previous, current)) }
      else if (view.scale > 1) {
        const dx = current.x - previous.x, dy = current.y - previous.y
        if (Math.abs(dx) + Math.abs(dy) > 0) { gesture = true; apply({ ...view, x: view.x + dx, y: view.y + dy }) }
      }
    }
    previous = current
  })
  const end = event => {
    if (!pointers.delete(event.pointerId)) return
    if (gesture) suppressUntil = performance.now() + 450
    previous = measure()
    if (!pointers.size) gesture = false
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, end)
  canvas.addEventListener('click', event => {
    if (performance.now() < suppressUntil) { event.preventDefault(); event.stopImmediatePropagation() }
  }, true)
  resetButton.addEventListener('click', reset)
  new ResizeObserver(() => apply(view)).observe(viewport)
  return { reset, refresh: () => apply(view) }
}