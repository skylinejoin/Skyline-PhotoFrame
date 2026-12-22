import { normalizeCaptionPreset, readCaptionPresetAssets, restoreCaptionPresetAssets } from './caption-settings'
import { base64File, downloadFile, streamFile } from './file-output'

const storageKey = 'skyline-photoframe.frame-presets.v1'
const format = 'skyline-photoframe-frame-preset'
const defaultId = 'built-in-default'
const maxFileSize = 40 * 1024 * 1024
const maxAssetSize = 28 * 1024 * 1024
const get = id => document.getElementById(id)

function readLibrary() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey))
    return Array.isArray(data) ? data.filter(preset => typeof preset?.id === 'string' && !preset.id.startsWith('built-in-')
      && typeof preset.name === 'string' && preset.data?.settings && preset.data?.captions) : []
  } catch {
    return []
  }
}

function settingsObject(settings, ids) {
  if (!settings || typeof settings !== 'object') throw new Error('预设缺少印框配置')
  return Object.fromEntries(ids.flatMap(id => {
    const value = settings[id]
    return typeof value === 'boolean' || (typeof value === 'string' && value.length <= 100) ? [[id, value]] : []
  }))
}

function uniqueId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function packagePreset(preset) {
  const records = await readCaptionPresetAssets(preset.data.captions)
  if (records.reduce((size, asset) => size + asset.file.size, 0) > maxAssetSize) {
    throw new Error('预设附带的字体和图标合计请小于 28 MB')
  }
  const assets = []
  for (const asset of records) {
    assets.push({ id: asset.id, type: asset.type, name: asset.name || asset.file.name,
      mime: asset.file.type, content: await base64File(asset.file) })
  }
  return new Blob([JSON.stringify({ format, version: 1, name: preset.name, ...preset.data, assets })],
    { type: 'application/json' })
}

async function unpackPreset(file, ids) {
  if (file.size > maxFileSize) throw new Error('预设文件超过 40 MB')
  const box = JSON.parse(await file.text())
  if (box?.format !== format || box.version !== 1 || typeof box.name !== 'string' || !box.name.trim()
    || !Array.isArray(box.assets) || box.assets.length > 100) throw new Error('请选择Skyline PhotoFrame导出的预设文件')
  const captions = normalizeCaptionPreset(box.captions)
  const settings = settingsObject(box.settings, ids)
  const assets = []
  for (const asset of box.assets) {
    if (typeof asset?.id !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/.test(asset.id) || !['font', 'image'].includes(asset.type)
      || typeof asset.content !== 'string' || !asset.content.length) throw new Error('预设包含无效的素材')
    const limit = asset.type === 'font' ? 24 * 1024 * 1024 : 8 * 1024 * 1024
    if (asset.content.length > Math.ceil(limit / 3) * 4) throw new Error('预设内的单个素材超过大小限制')
    const bytes = Uint8Array.from(atob(asset.content), character => character.charCodeAt(0))
    if (bytes.length > limit) throw new Error('预设内的单个素材超过大小限制')
    const name = typeof asset.name === 'string' && asset.name ? asset.name.slice(0, 100) : '预设素材'
    const mime = typeof asset.mime === 'string' && asset.mime.length < 100 ? asset.mime : ''
    assets.push({ id: asset.id, type: asset.type, name, file: new File([bytes], name, { type: mime }) })
  }
  await restoreCaptionPresetAssets(captions, assets)
  return { name: box.name.trim().slice(0, 32), data: { captions, settings } }
}

export function createPresets({ snapshot, apply, saveCurrent, ids, defaultData, builtInStyles }) {
  const select = get('preset-select')
  const manage = get('manage-preset-select')
  const dialog = get('preset-dialog')
  const form = get('preset-form')
  const input = get('preset-name')
  const error = get('preset-error')
  const detail = get('preset-detail')
  const photosButton = get('save-with-preset')
  const presetButtons = ['apply-preset', 'export-preset', 'save-with-preset'].map(get)
  const editButtons = ['rename-preset', 'delete-preset'].map(get)
  const builtIns = [{ id: defaultId, name: '默认印框', data: defaultData }, ...builtInStyles]
  let entries = readLibrary()
  let selected = ''
  let pending
  let exporting = false
  let waitingForFile
  let busy = false
  let photos = false

  function notice(message) {
    for (const id of ['preset-status', 'manage-preset-status']) {
      get(id).textContent = message
      get(id).hidden = !message
    }
  }

  function current() {
    return builtIns.find(item => item.id === selected) || entries.find(item => item.id === selected)
  }

  function updateButtons() {
    const unavailable = busy || exporting || !current()
    for (const button of presetButtons) button.disabled = unavailable
    for (const button of editButtons) button.disabled = unavailable || selected.startsWith('built-in-')
    for (const button of [get('save-preset'), get('import-preset'), select, manage]) button.disabled = busy || exporting
    photosButton.hidden = !photos || !current()
  }

  function syncSelectors() {
    for (const element of [select, manage]) {
      element.replaceChildren(new Option('选择预设', ''),
        ...builtIns.map(item => new Option(item.name + '（内置）', item.id)),
        ...entries.map(item => new Option(item.name, item.id)))
      element.value = selected
    }
    updateButtons()
  }

  function store(next) {
    localStorage.setItem(storageKey, JSON.stringify(next))
    entries = next
  }

  function availableName(name) {
    const names = new Set([...builtIns, ...entries].map(entry => entry.name))
    if (!names.has(name)) return name
    for (let index = 2; index <= names.size + 1; index++) {
      const suffix = ' ' + index
      const candidate = name.slice(0, 32 - suffix.length) + suffix
      if (!names.has(candidate)) return candidate
    }
    return name
  }

  for (const element of [select, manage]) {
    element.addEventListener('change', () => {
      selected = element.value
      select.value = selected
      manage.value = selected
      updateButtons()
    })
  }

  function edit(type) {
    const preset = current()
    if (busy || exporting || dialog.open || (type !== 'create' && (!preset || builtIns.includes(preset)))) return
    pending = { type, preset }
    const remove = type === 'delete'
    get('preset-dialog-title').textContent = { create: '存为预设', rename: '重命名预设', delete: '删除预设' }[type]
    get('preset-name-row').hidden = remove
    input.disabled = remove
    input.value = type === 'rename' ? preset.name : ''
    get('confirm-preset').textContent = remove ? '确认删除' : '保存'
    detail.hidden = !remove
    detail.textContent = remove ? '删除「' + preset.name + '」？' : ''
    error.hidden = true
    dialog.showModal()
    if (!remove) input.focus()
  }

  form.addEventListener('submit', event => {
    event.preventDefault()
    if (!pending) return
    const { type, preset } = pending
    const name = input.value.trim()
    try {
      if (type === 'delete') {
        store(entries.filter(item => item.id !== preset.id))
        selected = ''
        notice('已删除预设')
      } else {
        if (!name) throw new Error('请输入预设名称')
        if (builtIns.some(item => item.name === name) || entries.some(item => item.name === name && item.id !== preset?.id)) {
          throw new Error('这个名称已存在')
        }
        const item = type === 'create' ? { id: uniqueId(), name, data: snapshot() } : { ...preset, name }
        store(type === 'create' ? [...entries, item] : entries.map(previous => previous.id === item.id ? item : previous))
        selected = item.id
        notice('已保存「' + name + '」')
      }
      syncSelectors()
      dialog.close()
    } catch (failure) {
      error.hidden = false
      error.textContent = failure.message || '无法保存预设'
    }
  })
  dialog.addEventListener('close', () => { if (!dialog.open) pending = undefined })
  get('cancel-preset').addEventListener('click', () => dialog.close())
  get('save-preset').addEventListener('click', () => edit('create'))
  get('rename-preset').addEventListener('click', () => edit('rename'))
  get('delete-preset').addEventListener('click', () => edit('delete'))
  function applySelection(savePhoto) {
    const preset = current()
    if (!preset || busy || (savePhoto && !photos)) return
    try {
      apply(preset.data)
      notice('已套用「' + preset.name + '」')
      if (savePhoto) saveCurrent()
    } catch (error) {
      notice(error.message || '预设无法套用')
    }
  }
  get('apply-preset').addEventListener('click', () => applySelection(false))
  photosButton.addEventListener('click', () => applySelection(true))

  const writer = window.SkylinePhotoFramePresetFile
  function completeFile(message) {
    waitingForFile = undefined
    exporting = false
    notice(message)
    updateButtons()
  }
  window.onSkylinePhotoFramePresetDestination = async result => {
    if (!waitingForFile) return
    if (result !== 'ready') {
      completeFile(result === 'cancelled' ? '已取消导出' : '无法创建预设文件')
      return
    }
    try {
      if (!writer.beginSave()) throw new Error('无法打开预设文件')
      await streamFile(waitingForFile, writer)
      completeFile('预设文件已保存')
    } catch (error) {
      writer.cancelSave()
      completeFile(error.message || '导出预设失败')
    }
  }
  get('export-preset').addEventListener('click', async () => {
    const preset = current()
    if (!preset || busy || exporting) return
    exporting = true
    updateButtons()
    try {
      const file = await packagePreset(preset)
      if (file.size > maxFileSize) throw new Error('预设文件超过 40 MB')
      const filename = 'Skyline PhotoFrame-' + preset.name.replace(/[\\/:*?"<>|]/g, '_') + '.skyline-photoframe.json'
      if (writer) {
        waitingForFile = file
        writer.choose(filename)
      } else {
        downloadFile(file, filename)
        completeFile('预设文件已导出')
      }
    } catch (error) {
      completeFile(error.message || '导出预设失败')
    }
  })

  const importer = get('preset-import-file')
  get('import-preset').addEventListener('click', () => importer.click())
  importer.addEventListener('change', async () => {
    const [file] = importer.files
    importer.value = ''
    if (!file || busy || exporting) return
    exporting = true
    updateButtons()
    try {
      const loaded = await unpackPreset(file, ids)
      const item = { id: uniqueId(), ...loaded, name: availableName(loaded.name) }
      store([...entries, item])
      selected = item.id
      notice('已导入「' + item.name + '」')
      syncSelectors()
    } catch (error) {
      notice('无法导入预设。' + (error.message || '文件格式不正确'))
    } finally {
      exporting = false
      updateButtons()
    }
  })

  syncSelectors()
  return {
    update(isBusy, hasPhotos) {
      busy = isBusy
      photos = hasPhotos
      updateButtons()
    },
  }
}
