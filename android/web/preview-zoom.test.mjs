import assert from 'node:assert/strict'
import { clampView, pinchView, createPreviewZoom } from './preview-zoom.js'
// Deterministic event harness; physical multi-touch is verified separately.
globalThis.ResizeObserver = class { observe() {} }
const handlers = {}
const canvas = { width: 1200, height: 800, clientWidth: 300, clientHeight: 200, style: {},
  parentElement: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 200 }) },
  addEventListener: (type, fn) => { handlers[type] = fn }, setPointerCapture() {} }
const button = { hidden: true, addEventListener: (_type, fn) => { button.click = fn } }
createPreviewZoom(canvas, button)
const ev = (pointerId, clientX, clientY) => ({ pointerId, clientX, clientY, pointerType: 'touch' })
handlers.pointerdown(ev(1, 100, 100)); handlers.pointerdown(ev(2, 200, 100))
handlers.pointermove(ev(1, 50, 100)); handlers.pointermove(ev(2, 250, 100))
assert.match(canvas.style.transform, /scale\(2\)/)
assert.equal(button.hidden, false)
handlers.pointerup(ev(2, 250, 100)); handlers.pointermove(ev(1, 90, 100))
assert.match(canvas.style.transform, /translate\(40px/)
handlers.pointerup(ev(1, 90, 100))
let blocked = false
handlers.click({ preventDefault() { blocked = true }, stopImmediatePropagation() {} })
assert.equal(blocked, true)
button.click()
assert.equal(button.hidden, true)
assert.equal(canvas.style.transform, 'translate(0px, 0px) scale(1)')
assert.deepEqual(clampView({ scale: 8, x: 1000, y: 1000 }, { width: 300, height: 200 }, canvas), { scale: 5, x: 600, y: 400 })
assert.deepEqual(pinchView({ scale: 1, x: 0, y: 0 }, { x: 30, y: 10, distance: 100 }, { x: 40, y: 10, distance: 200 }), { scale: 2, x: -20, y: -10 })
console.log('Pinch/drag/focal anchor/click suppression/reset/clamp PASS')