export function createRangeControls() {
  const pairs = Array.from(document.querySelectorAll('input[data-range]'), entry => {
    const slider = document.getElementById(entry.dataset.range)
    const track = slider.parentElement.querySelector('.range-hit')
    const min = Number(slider.min)
    const max = Number(slider.max)
    let gesture

    function changeValue(value, type) {
      const previous = slider.value
      slider.value = String(value)
      if (type === 'change' || slider.value !== previous) slider.dispatchEvent(new Event(type, { bubbles: true }))
    }

    function readEntry() {
      const normalized = entry.value.trim().replace(/[，,。．]/g, '.')
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized)) return NaN
      return Number(normalized)
    }

    entry.addEventListener('input', () => {
      const number = readEntry()
      if (Number.isFinite(number) && number >= min && number <= max) changeValue(number, 'input')
    })
    const commitEntry = () => {
      const number = readEntry()
      if (Number.isFinite(number)) changeValue(Math.max(min, Math.min(max, number)), 'change')
      else slider.dispatchEvent(new Event('change', { bubbles: true }))
      entry.value = slider.value
    }
    entry.addEventListener('change', commitEntry)
    entry.addEventListener('blur', commitEntry)
    entry.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault()
        entry.blur()
      }
    })

    track.addEventListener('pointerdown', event => {
      if (slider.disabled || gesture || !event.isPrimary || event.button !== 0) return
      const rect = track.getBoundingClientRect()
      const mouse = event.pointerType === 'mouse'
      gesture = {
        id: event.pointerId, x: event.clientX, y: event.clientY, value: slider.valueAsNumber,
        width: Math.max(1, rect.width - 16), dragging: mouse,
      }
      track.setPointerCapture(event.pointerId)
      if (mouse) {
        slider.focus({ preventScroll: true })
        const value = min + (event.clientX - rect.left - 8) / gesture.width * (max - min)
        changeValue(value, 'input')
        gesture.value = slider.valueAsNumber
        event.preventDefault()
      }
    })
    track.addEventListener('pointermove', event => {
      if (!gesture || gesture.id !== event.pointerId || slider.disabled) return
      const dx = event.clientX - gesture.x
      const dy = event.clientY - gesture.y
      if (!gesture.dragging) {
        if (Math.abs(dy) >= 8 && Math.abs(dy) >= Math.abs(dx)) {
          gesture = undefined
          return
        }
        if (Math.abs(dx) < 7 || Math.abs(dx) <= Math.abs(dy) * 1.25) return
        if (document.activeElement === entry) entry.blur()
        gesture.dragging = true
      }
      changeValue(gesture.value + dx / gesture.width * (max - min), 'input')
    })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      track.addEventListener(type, event => {
        if (!gesture || gesture.id !== event.pointerId) return
        if (gesture.dragging && !slider.disabled) slider.dispatchEvent(new Event('change', { bubbles: true }))
        gesture = undefined
      })
    }
    return { entry, slider }
  })

  return {
    sync() {
      for (const { entry, slider } of pairs) {
        if (document.activeElement !== entry) entry.value = slider.value
      }
    },
    syncDisabled() {
      for (const { entry, slider } of pairs) entry.disabled = slider.disabled
    },
  }
}
