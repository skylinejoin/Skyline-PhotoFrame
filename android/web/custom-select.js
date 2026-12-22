const controls = new WeakMap()
let active
let sheet
let nextTriggerId = 0

function labelFor({ select, labels }) {
  return select.getAttribute('aria-label')
    || [...(labels[0]?.childNodes || [])]
      .filter(node => node.nodeType === Node.TEXT_NODE)
      .map(node => node.textContent.trim()).filter(Boolean).join(' ')
    || '选择选项'
}

function createSheet() {
  const dialog = document.createElement('dialog')
  dialog.id = 'select-sheet'
  dialog.className = 'cs-panel'
  dialog.setAttribute('aria-labelledby', 'select-sheet-title')
  dialog.innerHTML = '<div class="dialog-header"><h2 id="select-sheet-title" tabindex="-1" autofocus></h2>'
    + '<button class="plain-button" type="button">返回</button></div>'
    + '<input class="cs-search" type="search" placeholder="搜索选项" aria-label="搜索选项" hidden>'
    + '<div class="cs-list"></div>'
  const title = dialog.querySelector('h2')
  const search = dialog.querySelector('input')
  const list = dialog.querySelector('.cs-list')
  dialog.querySelector('button').addEventListener('click', () => dialog.close())
  dialog.addEventListener('close', () => {
    if (dialog.open || !active) return
    const { button } = active
    active = undefined
    button.setAttribute('aria-expanded', 'false')
    if (button.isConnected && !button.disabled) button.focus({ preventScroll: true })
  })
  search.addEventListener('input', renderOptions)
  dialog.addEventListener('keydown', event => {
    const rows = [...list.querySelectorAll('.cs-option:not(:disabled)')]
    if (!rows.length) return
    if (event.key === 'Enter' && document.activeElement === search && !event.isComposing) {
      event.preventDefault()
      rows[0].click()
    }
    const direction = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (!direction) return
    event.preventDefault()
    const index = rows.indexOf(document.activeElement)
    rows[index < 0 ? (direction > 0 ? 0 : rows.length - 1)
      : Math.min(rows.length - 1, Math.max(0, index + direction))].focus()
  })
  document.body.append(dialog)
  return { dialog, title, search, list }
}

function renderOptions() {
  if (!active || !sheet.dialog.open) return
  const { select } = active
  const query = sheet.search.value.trim().toLowerCase()
  const fragment = document.createDocumentFragment()
  let previousGroup
  let selected
  for (const option of select.options) {
    if (option.hidden) continue
    const group = option.closest('optgroup')
    if (query && ![option.label, option.value, group?.label].some(text => text?.toLowerCase().includes(query))) continue
    if (group && group !== previousGroup) {
      const heading = document.createElement('div')
      heading.className = 'cs-group'
      heading.textContent = group.label
      fragment.append(heading)
    }
    previousGroup = group
    const row = document.createElement('button')
    row.type = 'button'
    row.className = 'cs-option'
    row.textContent = option.label
    row.disabled = option.disabled || Boolean(group?.disabled)
    row.setAttribute('aria-pressed', String(option.selected))
    if (option.selected) selected = row
    row.addEventListener('click', () => {
      if (!select.isConnected || select.disabled || option.disabled || group?.disabled || !select.contains(option)) return
      const previous = select.selectedIndex
      const index = option.index
      sheet.dialog.close()
      if (index === previous) return
      select.selectedIndex = index
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    fragment.append(row)
  }
  if (!fragment.childNodes.length) {
    const empty = document.createElement('p')
    empty.className = 'cs-empty'
    empty.textContent = query ? '没有匹配的选项' : '暂无可选项'
    fragment.append(empty)
  }
  sheet.list.replaceChildren(fragment)
  return selected
}

function refresh(control) {
  const { select, button } = control
  const title = labelFor(control)
  const value = select.selectedOptions[0]?.label || '请选择'
  button.textContent = value
  button.setAttribute('aria-label', title + '，' + value)
  button.disabled = select.disabled
  if (active !== control || !sheet.dialog.open) return
  if (!select.isConnected || select.disabled) sheet.dialog.close()
  else renderOptions()
}

function enhance(select) {
  if (controls.has(select) || select.multiple || select.dataset.nativeSelect === 'true'
    || select.classList.contains('seg-native')) return
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'cs-button'
  button.setAttribute('aria-haspopup', 'dialog')
  button.setAttribute('aria-controls', 'select-sheet')
  button.setAttribute('aria-expanded', 'false')
  if (select.id) button.dataset.selectFor = select.id
  const labels = Array.from(select.labels || [])
  button.id = 'skyline-photoframe-select-trigger-' + ++nextTriggerId
  const control = { select, button, labels }
  controls.set(select, control)

  const wrapper = document.createElement('span')
  wrapper.className = 'cs'
  select.before(wrapper)
  wrapper.append(select, button)
  select.classList.add('cs-native')
  select.tabIndex = -1
  select.setAttribute('aria-hidden', 'true')
  for (const label of labels) label.htmlFor = button.id

  const sync = () => refresh(control)
  // Some editors set values without firing change. Keep that support local
  // to enhanced controls without replacing the browser's global setters.
  for (const key of ['value', 'selectedIndex']) {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, key)
    Object.defineProperty(select, key, {
      configurable: true,
      get() { return descriptor.get.call(this) },
      set(value) { descriptor.set.call(this, value); sync() },
    })
  }
  select.addEventListener('change', sync)
  new MutationObserver(sync).observe(select, { childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ['disabled', 'hidden', 'label', 'selected'] })
  button.addEventListener('click', event => {
    event.preventDefault()
    if (button.disabled) return
    if (!sheet) sheet = createSheet()
    if (sheet.dialog.open) return
    active = control
    sheet.title.textContent = labelFor(control)
    sheet.search.value = ''
    sheet.search.hidden = select.options.length < 8
    sheet.dialog.showModal()
    const selected = renderOptions()
    button.setAttribute('aria-expanded', 'true')
    sheet.title.focus({ preventScroll: true })
    sheet.list.scrollTop = selected ? Math.max(0, selected.offsetTop - sheet.list.offsetTop - sheet.list.clientHeight / 2) : 0
  })
  sync()
}

export function enhanceSelects(root = document) {
  for (const select of root.querySelectorAll('select')) enhance(select)
}

new MutationObserver(records => {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue
      if (node.tagName === 'SELECT') enhance(node)
      else enhanceSelects(node)
    }
  }
  if (active && !active.select.isConnected && sheet.dialog.open) sheet.dialog.close()
}).observe(document.body, { childList: true, subtree: true })
