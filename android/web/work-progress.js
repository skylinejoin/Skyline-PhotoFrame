export function createWorkIndicator(panel) {
  const title = panel.querySelector('#work-title')
  const detail = panel.querySelector('#work-detail')
  const percent = panel.querySelector('#work-percent')
  const progress = panel.querySelector('#work-progress')
  let ratio = 0
  let frame
  let activeTask

  function paint() {
    frame = undefined
    panel.style.setProperty('--work-fill', String(ratio))
  }

  return model => {
    const opening = panel.hidden
    panel.hidden = !model
    progress.hidden = !model
    if (!model) {
      if (frame !== undefined) cancelAnimationFrame(frame)
      frame = undefined
      activeTask = undefined
      return
    }

    const { label, message, value, max = 1, waiting = false, outcome = 'active' } = model
    const task = model.task || model
    const restarting = outcome === 'active' && activeTask !== task
    activeTask = outcome === 'active' ? task : undefined
    const known = value !== undefined
    ratio = known ? Math.min(1, Math.max(0, value / max)) : 0
    panel.dataset.outcome = outcome
    panel.dataset.waiting = String(waiting || !known)
    if (title.textContent !== label) title.textContent = label
    if (detail.textContent !== message) detail.textContent = message
    percent.textContent = known ? Math.floor(ratio * 100) + '%' : '处理中'
    progress.setAttribute('aria-label', label)
    progress.max = max
    if (known) progress.value = value
    else progress.removeAttribute('value')

    if (opening || restarting) {
      if (frame !== undefined) cancelAnimationFrame(frame)
      panel.dataset.reset = 'true'
      panel.style.setProperty('--work-fill', '0')
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          delete panel.dataset.reset
          paint()
        })
      })
    } else if (frame === undefined) frame = requestAnimationFrame(paint)
  }
}
