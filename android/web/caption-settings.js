import { defTemps, getDefTemp } from '@common/const/def-temps'
import { exifFields } from '@common/const/def-fields'
import { cameraLogoBrandIds } from './camera-brands'

const storageKey = 'skyline-photoframe.captions.v2'
const captionFields = [...exifFields, { key: 'ColorProfile', name: '色彩模式' },
  { key: 'WatermarkDetails', name: '水印补充文字' }, { key: 'FilmMark', name: '胶卷标识' }]
const builtinBrands = cameraLogoBrandIds
const defaultFont = () => ({ use: false, font: '', size: 0, bold: false, italic: false, color: '', caseType: 'default' })
const defaultField = (key, name) => ({
  key, name, show: true, use: false, forceUse: false, type: 'text', value: '',
  wImg: '', bImg: '', font: defaultFont(),
})
export const defaultCaptionPreset = () => ({
  font: '',
  temps: defTemps.map(template => getDefTemp(template)),
  fields: captionFields.map(({ key, name }) => defaultField(key, name)),
})
const assetUrls = new Map()
const importedFonts = new Map()
// Built-in fonts are not distributed; use system default or user-imported fonts.
const builtinFonts = new Map()
const fontLoads = new Map()
const get = id => document.getElementById(id)
const newAssetKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
  byte => byte.toString(16).padStart(2, '0')).join('')

function initialState() {
  const config = defaultCaptionPreset()
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    if (saved && Array.isArray(saved.temps) && Array.isArray(saved.fields)) {
      for (const field of captionFields) {
        if (!saved.fields.some(item => item.key === field.key)) saved.fields.push(defaultField(field.key, field.name))
      }
      return saved
    }
    const old = JSON.parse(localStorage.getItem('skyline-photoframe.settings.v1'))
    if (old) {
      const [camera, equivalent, focal] = config.temps
      camera.use = old.camera ?? true
      if (old['camera-template']) camera.temp = old['camera-template']
      equivalent.use = old.exposure === undefined || old.exposure === 'equivalent'
      focal.use = old.exposure === 'original'
      if (old['exposure-template']) (focal.use ? focal : equivalent).temp = old['exposure-template']
    }
  } catch {
    // The built-in defaults are always available.
  }
  return config
}

let state = initialState()
let database
let change = () => {}
let busy = false
let selectedTemplate = state.temps[0]?.key
let selectedField = state.fields[0]?.key

function storeCurrent() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)) }
  catch { /* Keep the editor usable if storage is unavailable. */ }
}

function persist(config = state, assetsChanged = false) {
  if (config === state) storeCurrent()
  change(config, assetsChanged)
}

function store(mode, action) {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const open = indexedDB.open('skyline-photoframe-assets', 1)
      open.onupgradeneeded = () => open.result.createObjectStore('files', { keyPath: 'id' })
      open.onsuccess = () => resolve(open.result)
      open.onerror = () => reject(new Error('无法打开本地素材库'))
    })
  }
  return database.then(db => new Promise((resolve, reject) => {
    const transaction = db.transaction('files', mode)
    const request = action(transaction.objectStore('files'))
    transaction.oncomplete = () => resolve(request.result)
    transaction.onabort = transaction.onerror = () => reject(new Error('无法读写本地素材库'))
  }))
}

function tag(type, text, className) {
  const element = document.createElement(type)
  if (text !== undefined) element.textContent = text
  if (className) element.className = className
  return element
}

function button(text, handler, disabled = false) {
  const element = tag('button', text, 'plain-button')
  element.type = 'button'
  element.disabled = disabled
  element.addEventListener('click', handler)
  return element
}

function select(options, value, update) {
  const input = document.createElement('select')
  for (const [key, text] of options) input.add(new Option(text, key))
  input.value = value
  input.addEventListener('change', () => update(input.value))
  return input
}

function input(type, value, update) {
  const element = document.createElement('input')
  element.type = type
  if (type === 'checkbox') element.checked = value
  else element.value = value
  const read = () => update(type === 'checkbox' ? element.checked : element.value)
  element.addEventListener('input', read)
  element.addEventListener('change', read)
  return element
}

function label(text, control) {
  const element = tag('label', text, control.type === 'checkbox' ? 'check' : '')
  element.append(control)
  return element
}

function update(record, key, value, config = state) {
  if (Object.is(record[key], value)) return
  record[key] = value
  persist(config)
}

function fontOptions(inherit) {
  return [[ '', inherit ], ...Array.from(builtinFonts, ([key, { name }]) => [key, name]),
    ...Array.from(importedFonts, ([key, { name }]) => [key, name])]
}

function fontAttributes(style, optional) {
  const form = tag('fieldset', undefined, 'font-attributes')
  form.append(tag('legend', '字体属性'))
  if (optional) form.append(label('覆盖模板字体', input('checkbox', style.use, value => update(style, 'use', value))))
  const columns = tag('div', undefined, 'grid')
  const size = input('number', style.size, value => update(style, 'size', Math.min(50, Math.max(0, Number(value) || 0))))
  size.min = '0'
  size.max = '50'
  size.step = '0.1'
  const color = input('color', style.color || '#ffffff', value => update(style, 'color', value))
  const resetColor = button('自动颜色', () => { color.value = '#ffffff'; update(style, 'color', '') })
  columns.append(label('字体', select(fontOptions('继承默认'), style.font, value => update(style, 'font', value))),
    label('字号（画幅高度 %）', size), label('颜色', color), resetColor,
    label('大小写', select([['default', '保持原样'], ['lowcase', '小写'], ['upcase', '大写']], style.caseType,
      value => update(style, 'caseType', value))),
    label('粗体', input('checkbox', style.bold, value => update(style, 'bold', value))),
    label('斜体', input('checkbox', style.italic, value => update(style, 'italic', value))))
  form.append(columns)
  return form
}

function rebuildTemplateEditor() {
  const editor = get('template-editor')
  const record = state.temps.find(item => item.key === selectedTemplate) || state.temps[0]
  if (!record) { editor.replaceChildren(); return }
  selectedTemplate = record.key
  const bar = tag('div', undefined, 'reference-buttons')
  const index = state.temps.indexOf(record)
  function moveTemplate(offset) {
    state.temps.splice(index, 1)
    state.temps.splice(index + offset, 0, record)
    persist()
    rebuildTemplateEditor()
  }
  bar.append(button('新增模板', () => {
    const key = 'template' + Date.now()
    state.temps.push(getDefTemp({ ...getDefTemp(), key, name: '新模板', temp: '{PersonalSign}', use: true }))
    selectedTemplate = key
    persist()
    rebuildTemplateEditor()
  }), button('删除模板', () => {
    state.temps = state.temps.filter(item => item !== record)
    persist()
    rebuildTemplateEditor()
  }, record.type === 'system'),
  button('上移', () => moveTemplate(-1), index === 0),
  button('下移', () => moveTemplate(1), index === state.temps.length - 1))
  const body = tag('textarea')
  body.rows = 2
  body.maxLength = 480
  body.value = record.temp
  body.addEventListener('input', () => update(record, 'temp', body.value))
  body.addEventListener('change', () => update(record, 'temp', body.value))
  const fieldPicker = select(state.fields.map(item => [item.key, item.name]), state.fields[0].key, () => {})
  const insert = button('插入字段', () => {
    body.setRangeText('{' + fieldPicker.value + '}', body.selectionStart, body.selectionEnd, 'end')
    update(record, 'temp', body.value)
    body.focus()
  })
  const fieldRow = tag('div', undefined, 'grid')
  fieldRow.append(fieldPicker, insert)
  editor.replaceChildren(
    label('编辑模板', select(state.temps.map(item => [item.key, item.name]), selectedTemplate, value => {
      selectedTemplate = value
      rebuildTemplateEditor()
    })), bar, label('在印框显示', input('checkbox', record.use, value => update(record, 'use', value))),
    label('模板名称', input('text', record.name, value => {
      update(record, 'name', value)
      editor.querySelector('select').selectedOptions[0].textContent = value || '未命名模板'
    })), label('模板内容', body), fieldRow,
    label('图文垂直对齐', select([['baseline', '基线对齐'], ['center', '居中对齐']], record.verticalAlign,
      value => update(record, 'verticalAlign', value))), fontAttributes(record.font, false),
  )
}

function filePicker(accept, updateFile) {
  const picker = document.createElement('input')
  picker.type = 'file'
  picker.accept = accept
  picker.addEventListener('change', async () => {
    const [file] = picker.files
    picker.value = ''
    if (file) await updateFile(file)
  })
  return picker
}

function imageChoice(record, key, heading, suffix) {
  const config = state
  const box = tag('div', undefined, 'editor')
  const status = tag('p', record[key].startsWith('asset:') ? '已导入图片' : '', 'hint')
  const builtin = select([['', '不使用内置图标'], ...builtinBrands.map(brand => [brand + suffix, brand])],
    record[key].startsWith('asset:') ? '' : record[key], value => {
      status.textContent = ''
      update(record, key, value)
    })
  const picker = filePicker('image/*', async file => {
    const assetId = 'image-' + newAssetKey()
    const url = URL.createObjectURL(file)
    try {
      if (file.size > 8 * 1024 * 1024) throw new Error('图标请小于 8 MB')
      const image = new Image()
      image.src = url
      await image.decode()
      await store('readwrite', data => data.put({ id: assetId, type: 'image', file }))
      if (assetUrls.has(assetId)) URL.revokeObjectURL(assetUrls.get(assetId))
      assetUrls.set(assetId, URL.createObjectURL(file))
      builtin.value = ''
      update(record, key, 'asset:' + assetId, config)
      status.textContent = file.name
    } catch (error) {
      status.textContent = error.message || '图标导入失败'
    } finally {
      URL.revokeObjectURL(url)
    }
  })
  box.append(label(heading, builtin), label('上传图片', picker), status)
  return box
}

function rebuildFieldEditor() {
  const editor = get('field-editor')
  const record = state.fields.find(item => item.key === selectedField) || state.fields[0]
  selectedField = record.key
  const preset = captionFields.some(field => field.key === record.key)
  const bar = tag('div', undefined, 'reference-buttons')
  bar.append(button('新增参数', () => {
    selectedField = 'Custom' + Date.now()
    const item = defaultField(selectedField, '自定义参数')
    item.use = true
    state.fields.push(item)
    persist()
    rebuildFieldEditor()
    rebuildTemplateEditor()
  }), button('删除参数', () => {
    state.fields = state.fields.filter(item => item !== record)
    persist()
    rebuildFieldEditor()
    rebuildTemplateEditor()
  }, preset))
  const content = tag('div', undefined, 'editor')
  const renderContent = () => {
    content.replaceChildren(...(record.type === 'img'
      ? [imageChoice(record, 'wImg', '深色背景图标', '-w.svg'), imageChoice(record, 'bImg', '浅色背景图标', '-b.svg')]
      : [label('自定义文字', input('text', record.value, value => update(record, 'value', value)))]))
  }
  renderContent()
  editor.replaceChildren(
    label('编辑参数', select(state.fields.map(item => [item.key, item.name + ' · ' + item.key]), selectedField, value => {
      selectedField = value
      rebuildFieldEditor()
    })), bar,
    ...(preset ? [] : [label('参数名称', input('text', record.name, value => {
      update(record, 'name', value)
      editor.querySelector('select').selectedOptions[0].textContent = value + ' · ' + record.key
      rebuildTemplateEditor()
    }))]),
    label('在模板中显示', input('checkbox', record.show, value => update(record, 'show', value))),
    label('缺少原值时使用自定义内容', input('checkbox', record.use, value => update(record, 'use', value))),
    label('强制替换原值', input('checkbox', record.forceUse, value => update(record, 'forceUse', value))),
    label('自定义内容类型', select([['text', '文字'], ['img', '图片']], record.type, value => {
      update(record, 'type', value)
      renderContent()
    })), content, fontAttributes(record.font, true),
  )
}

async function loadFont(id, name, source) {
  const font = await new FontFace(id, source).load()
  document.fonts.add(font)
  importedFonts.set(id, { name, font })
}

function rebuildFontEditor() {
  const editor = get('font-editor')
  const config = state
  const status = tag('p', '', 'hint')
  const picker = filePicker('.ttf,.otf,.woff,.woff2', async file => {
    try {
      if (file.size > 24 * 1024 * 1024) throw new Error('字体请小于 24 MB')
      const id = 'SkylinePhotoFrameFont' + Date.now()
      const name = file.name.replace(/\.[^.]+$/, '')
      await loadFont(id, name, await file.arrayBuffer())
      await store('readwrite', data => data.put({ id, type: 'font', name, file }))
      update(config, 'font', id, config)
      rebuildEditors()
    } catch (error) {
      status.textContent = error.message || '字体导入失败'
    }
  })
  const fonts = tag('div', undefined, 'reference-buttons')
  for (const [id, { name, font }] of importedFonts) {
    fonts.append(button('删除 ' + name, async () => {
      try {
        await store('readwrite', data => data.delete(id))
        importedFonts.delete(id)
        document.fonts.delete(font)
        if (state.font === id) state.font = ''
        for (const entry of [...state.fields, ...state.temps]) if (entry.font.font === id) entry.font.font = ''
        persist(state, true)
        rebuildEditors()
      } catch (error) { status.textContent = error.message }
    }))
  }
  editor.replaceChildren(label('默认字体', select(fontOptions('系统默认'), state.font, value => update(state, 'font', value))),
    label('导入字体文件', picker), fonts, status)
}

function rebuildEditors() {
  rebuildTemplateEditor()
  rebuildFieldEditor()
  rebuildFontEditor()
  setCaptionBusy(busy)
}

export function setCaptionBusy(value) {
  busy = value
  for (const editor of document.querySelectorAll('#template-editor, #field-editor, #font-editor')) {
    editor.inert = busy
  }
}

export function startCaptionEditors(onChange) {
  change = onChange
  rebuildEditors()
  store('readonly', data => data.getAll()).then(async entries => {
    for (const { id, type, name, file } of entries) {
      if (type === 'font') await loadFont(id, name, await file.arrayBuffer()).catch(() => {})
      else if (type === 'image') assetUrls.set(id, URL.createObjectURL(file))
    }
    rebuildEditors()
    change(state, true)
  }, () => {})
}

export function ensureCaptionFonts(captions) {
  const requested = new Set([captions.font,
    ...captions.temps.filter(template => template.use).map(template => template.font.font),
    ...captions.fields.filter(field => field.show && field.font.use).map(field => field.font.font)])
  return Promise.all(Array.from(requested, id => {
    const face = builtinFonts.get(id)
    if (!face) return undefined
    if (!fontLoads.has(id)) {
      const url = new URL(face.url, document.baseURI).href
      const font = new FontFace(id, 'url("' + url + '")', face.weight ? { weight: face.weight } : {})
      fontLoads.set(id, font.load().then(loaded => document.fonts.add(loaded), () => fontLoads.delete(id)))
    }
    return fontLoads.get(id)
  }))
}

export function resetCaptionSettings() {
  Object.assign(state, defaultCaptionPreset())
  persist()
  rebuildEditors()
}

export function captionEditorState() {
  return state
}

export function selectCaptionEditorState(config) {
  if (config === state) return
  state = config
  selectedTemplate = state.temps[0]?.key
  selectedField = state.fields[0]?.key
  storeCurrent()
  rebuildEditors()
}

export function snapshotCaptionPreset(config = state) {
  return JSON.parse(JSON.stringify(config))
}

export function normalizeCaptionPreset(config) {
  if (!Array.isArray(config?.temps) || !Array.isArray(config.fields)
    || config.temps.length > 100 || config.fields.length > 100) throw new Error('预设的模板或字段格式不正确')
  const name = (value, length) => typeof value === 'string' ? value.slice(0, length) : ''
  const fontId = value => typeof value === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(value) ? value : ''
  const asset = value => {
    if (typeof value === 'string' && /^asset:[A-Za-z0-9-]{1,100}$/.test(value)) return value
    return builtinBrands.some(brand => value === brand + '-w.svg' || value === brand + '-b.svg') ? value : ''
  }
  const style = value => ({
    use: value?.use === true,
    font: fontId(value?.font),
    size: Math.max(0, Math.min(50, Number(value?.size) || 0)),
    bold: value?.bold === true,
    italic: value?.italic === true,
    color: /^#[0-9a-f]{6}$/i.test(value?.color || '') ? value.color : '',
    caseType: ['lowcase', 'upcase'].includes(value?.caseType) ? value.caseType : 'default',
  })
  const temps = config.temps.filter(item => typeof item?.key === 'string' && /^[A-Za-z0-9-]{1,80}$/.test(item.key)).map(item => ({
    key: item.key, name: name(item.name, 60), temp: name(item.temp, 480), use: item.use === true,
    type: defTemps.some(template => template.key === item.key) ? 'system' : 'custom',
    verticalAlign: item.verticalAlign === 'center' ? 'center' : 'baseline',
    font: style(item.font),
  }))
  const fields = config.fields.filter(item => typeof item?.key === 'string' && /^[A-Za-z0-9]{1,80}$/.test(item.key)).map(item => ({
    key: item.key, name: name(item.name, 60), value: name(item.value, 500), show: item.show !== false,
    use: item.use === true, forceUse: item.forceUse === true,
    type: item.type === 'img' ? 'img' : 'text', font: style(item.font),
    wImg: asset(item.wImg), bImg: asset(item.bImg),
  }))
  for (const preset of captionFields) {
    if (!fields.some(field => field.key === preset.key)) fields.push(defaultField(preset.key, preset.name))
  }
  return { font: fontId(config.font), temps: temps.length ? temps : defaultCaptionPreset().temps, fields }
}

export function applyCaptionPreset(config) {
  Object.assign(state, normalizeCaptionPreset(config))
  selectedTemplate = state.temps[0]?.key
  selectedField = state.fields[0]?.key
  persist()
  rebuildEditors()
}

function presetAssetIds(config) {
  const ids = new Set([config.font, ...[...config.temps, ...config.fields].map(item => item.font.font)])
  for (const field of config.fields) {
    for (const url of [field.wImg, field.bImg]) {
      if (url.startsWith('asset:')) ids.add(url.slice(6))
    }
  }
  return [...ids].filter(id => id && !builtinFonts.has(id))
}

export async function readCaptionPresetAssets(config) {
  const items = await Promise.all(presetAssetIds(config).map(id => store('readonly', data => data.get(id))))
  return items.filter(Boolean)
}

export async function restoreCaptionPresetAssets(config, items) {
  const wanted = new Set(presetAssetIds(config))
  const remapped = new Map()
  const prepared = []
  try {
    for (const item of items) {
      if (!wanted.has(item.id) || remapped.has(item.id)) continue
      const id = (item.type === 'font' ? 'SkylinePhotoFrameFont' : 'image-') + newAssetKey()
      const asset = { id, type: item.type, name: item.name, file: item.file }
      if (item.type === 'font') asset.face = await new FontFace(id, await item.file.arrayBuffer()).load()
      else {
        asset.url = URL.createObjectURL(item.file)
        const image = new Image()
        image.src = asset.url
        try { await image.decode() } catch (error) { URL.revokeObjectURL(asset.url); throw error }
      }
      prepared.push(asset)
      remapped.set(item.id, id)
    }
    if (prepared.length) await store('readwrite', data => {
      let last
      for (const { id, type, name, file } of prepared) last = data.put({ id, type, name, file })
      return last
    })
  } catch (error) {
    for (const asset of prepared) if (asset.url) URL.revokeObjectURL(asset.url)
    throw error
  }
  for (const { id, name, face, url } of prepared) {
    if (face) {
      document.fonts.add(face)
      importedFonts.set(id, { name, font: face })
    } else assetUrls.set(id, url)
  }
  const font = id => remapped.get(id) || (builtinFonts.has(id) ? id : '')
  config.font = font(config.font)
  for (const entry of [...config.temps, ...config.fields]) entry.font.font = font(entry.font.font)
  for (const entry of config.fields) {
    for (const key of ['wImg', 'bImg']) {
      if (entry[key].startsWith('asset:')) {
        const id = remapped.get(entry[key].slice(6))
        entry[key] = id ? 'asset:' + id : ''
      }
    }
  }
  return config
}

export function captionConfig(config = state) {
  const url = value => value.startsWith('asset:') ? (assetUrls.get(value.slice(6)) || '')
    : value ? new URL(value, document.baseURI).href : ''
  return {
    font: config.font || 'sans-serif',
    temps: config.temps.map(template => ({ ...template, font: { ...template.font } })),
    fields: config.fields.map(field => ({ ...field, font: { ...field.font }, wImg: url(field.wImg), bImg: url(field.bImg) })),
  }
}
