// Turns a short <select> (2-4 options) into an inline segmented control so the
// choice is one tap instead of two. The <select> stays hidden and keeps owning
// the value, so appearance.js and friends need no changes.
const controls = new WeakMap()

function build(select) {
  if (controls.has(select)) return
  const group = document.createElement('div')
  group.className = 'seg'
  group.setAttribute('role', 'radiogroup')
  if (select.getAttribute('aria-label')) group.setAttribute('aria-label', select.getAttribute('aria-label'))

  const buttons = [...select.options].map(option => {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'seg-option'
    button.setAttribute('role', 'radio')
    button.dataset.value = option.value
    button.textContent = option.textContent.trim()
    button.addEventListener('click', () => {
      if (select.value === option.value) return
      select.value = option.value
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    group.append(button)
    return button
  })
  group.addEventListener('keydown', event => {
    const key = event.key
    const direction = key === 'ArrowRight' || key === 'ArrowDown' ? 1
      : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0
    if (!direction || select.disabled) return
    event.preventDefault()
    const current = buttons.indexOf(document.activeElement)
    const target = buttons[(Math.max(current, 0) + direction + buttons.length) % buttons.length]
    target.focus()
    target.click()
  })

  select.before(group)
  select.classList.add('seg-native')
  select.setAttribute('aria-hidden', 'true')
  select.setAttribute('tabindex', '-1')
  controls.set(select, { group, buttons })

  const sync = () => {
    for (const button of buttons) {
      const active = button.dataset.value === select.value
      button.setAttribute('aria-checked', String(active))
      button.tabIndex = active ? 0 : -1
    }
    group.style.setProperty('--seg-count', String(buttons.length))
    group.classList.toggle('seg-disabled', select.disabled)
    for (const button of buttons) button.disabled = select.disabled
  }
  select.addEventListener('change', sync)
  new MutationObserver(sync).observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] })
  sync()
}

export function segmentSelects(ids) {
  for (const id of ids) {
    const select = document.getElementById(id)
    if (select) build(select)
  }
}

