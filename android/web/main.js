import { renderFrame } from './frame'
import { cameraCaptionValues, photoColorProfile, readCameraTags } from './camera-metadata'
import { createRawExportSession, discardPreviewSource, isRaw, checkPreviewAbort } from './raw'
import { acceptQueue, MiB } from './resource-policy'
import { applyCaptionPreset, captionConfig, captionEditorState, defaultCaptionPreset, resetCaptionSettings,
  selectCaptionEditorState, setCaptionBusy, snapshotCaptionPreset, startCaptionEditors } from './caption-settings'
import { createCropEditor } from './crop-editor'
import { createPreviewZoom } from './preview-zoom'
import { cameraBrands, cameraLogoFile } from './camera-brands'
import { filmGroups, filmLabels } from './film-stocks'
import { createRangeControls } from './range-controls'
import { createPresets } from './presets'
import { downloadFile, writeNativePhoto } from './file-output'
import { exportFormats, exportSizes } from './export-formats'
import { telemetryFields } from './telemetry'
import { logGroups } from './log-profiles'
import { startAppearance } from './appearance'
import { segmentSelects } from './segmented'
import { enhanceSelects } from './custom-select'
import { createWorkIndicator } from './work-progress'
import './style.css'

startAppearance()
segmentSelects(['appearance-mode', 'appearance-theme', 'appearance-orientation'])
enhanceSelects()

const get = id => document.getElementById(id)
get('about-version').textContent = __SKYLINEPHOTOFRAME_ANDROID_VERSION__
const input = get('photos')
const strip = get('photo-strip')
const photoList = get('photo-list')
const chooseExport = get('choose-export')
const selectionActions = get('selection-actions')
const selectionCount = get('selection-count')
const selectExportAll = get('select-for-export-all')
const workspace = get('workspace')
const editorScroll = get('settings-scroll')
const editorSections = get('editor-sections')
const editorTabs = [...editorSections.querySelectorAll('button')]
const photoTab = get('photo-section-button')
const sectionOffsets = new Map()
const landscapeLayout = matchMedia('(orientation: landscape) and (min-width: 540px)')
const viewer = get('viewer')
const heightEditor = get('preview-height-editor')
const widthEditor = get('preview-width-editor')
const preview = get('preview')
const previewTools = get('preview-tools')
const previewSize = get('preview-size')
const resizeLandscapePreview = get('resize-landscape-preview')
const fullscreen = get('fullscreen-dialog')
const fullscreenCanvas = get('fullscreen-preview')
const previewZoom = createPreviewZoom(preview, get('reset-preview-zoom'))
const fullscreenZoom = createPreviewZoom(fullscreenCanvas, get('reset-fullscreen-zoom'))
const cropDialog = get('crop-dialog')
const settingsDialog = get('settings-dialog')
const settingsTitle = get('settings-title')
const settingsBack = get('back-settings')
const settingsMenu = get('settings-menu')
const settingsPanels = [...settingsDialog.querySelectorAll('[data-settings-panel]')]
const empty = get('empty')
const emptyText = empty.querySelector('p')
const save = get('save')
const saveAll = get('save-all')
const saveSelected = get('save-selected')
const status = get('status')
const copyPhotoStyle = get('copy-photo-style')
const copyStyleDialog = get('copy-style-dialog')
const showWork = createWorkIndicator(get('work-activity'))
const shareFeedback = get('share-feedback')
const shareMessage = get('share-message')
const shareRetry = get('share-retry')
const rawInput = get('raw-file')
const selectReference = get('select-reference')
const clearReference = get('clear-reference')
const referenceStatus = get('reference-status')
const references = new WeakMap()
const profiles = new WeakMap()
const photoMarks = new WeakMap()
const telemetryOverrides = new WeakMap()
const telemetryEditor = get('telemetry-manual')
const telemetryGrid = get('telemetry-manual-fields')
const telemetryError = get('telemetry-manual-error')
const telemetryInputs = telemetryFields.map(({ setting, label, unit, limit }) => {
  const row = document.createElement('label')
  row.textContent = label + '（' + unit.trim() + '）'
  const field = document.createElement('input')
  field.type = 'number'
  field.name = setting
  field.min = -limit
  field.max = limit
  field.step = 'any'
  field.inputMode = 'decimal'
  field.placeholder = '自动'
  row.append(field)
  telemetryGrid.append(row)
  return field
})
const logProfile = get('log-profile')
for (const [manufacturer, profiles] of logGroups) {
  const group = document.createElement('optgroup')
  group.label = manufacturer
  for (const [id, label] of profiles) group.append(new Option(label, id))
  logProfile.append(group)
}
const markBrand = get('watermark-brand')
const markTitle = get('watermark-title')
const markDetails = get('watermark-details')
const markFilm = get('watermark-film')
const markFilmText = get('watermark-film-text')
const customLogoInput = get('watermark-custom-logo')
const pendingLogos = new WeakMap()
for (const [id, [, label]] of Object.entries(cameraBrands)) markBrand.add(new Option(label, id))
for (const [name, stocks] of filmGroups) {
  const section = document.createElement('optgroup')
  section.label = name
  section.append(...stocks.map(([id, label]) => new Option(label, id)))
  markFilm.append(section)
}
const fields = ['background', 'ratio', 'blur', 'color', 'fill', 'rounding', 'shadow', 'quality',
  'logo', 'capture-time', 'capture-format', 'signature', 'signature-style', 'mark-style',
  'ratio-w', 'ratio-h', 'rounding-on', 'shadow-on', 'text-margin', 'vertical-margin',
  'preview-enabled', 'preview-height', 'preview-width', 'auto-export', 'keep-exif', 'output-format', 'output-size',
  'dji-telemetry', ...telemetryFields.map(field => field.setting)].map(get)
const presetFields = fields.filter(field => !['preview-enabled', 'preview-height', 'preview-width', 'auto-export', 'keep-exif'].includes(field.id))
const photoStyleFields = presetFields.filter(field => !['quality', 'output-format', 'output-size'].includes(field.id))
const queueButtons = ['inspect-metadata', 'remove-photo', 'clear-queue'].map(get)
const directoryButtons = ['choose-directory', 'open-directory', 'default-directory'].map(get)
const results = new WeakMap()
const photoStyles = new WeakMap()
const captionOwners = new WeakMap()
const frameVersions = new WeakMap()
const frames = new Map()
const frameCacheLimit = 5
const frameCacheBytes = 20 * 1024 * 1024
const previewDragInterval = 48
const storageKey = 'skyline-photoframe.settings.v1'
let files = []
let selected = 0
let revision = 0
let previewTask
let paintNumber = 0
let previewTimer
let hasLiveTimer = false
let livePreview = false
let settleTimer
let settingsTimer
let displayedFile
let saving = false
let ready = false
let readingReference = false
let returnToFullscreen = false
let exportSelection
let exportProgress
let exportController
let lastQueueAdmission
let recentExport
let pendingImportPreview
let workResult
let workResultTimer
let shareImport
const sharedUpdates = []
let importingShare = false
const cropEditor = createCropEditor(file => {
  invalidateFrame(file)
  if (files[selected] === file) queuePreview()
})
const changedValues = new WeakMap()
const rangeControls = createRangeControls()
function defaultSettingValue(field) {
  if (field.type === 'checkbox') return field.defaultChecked
  if (field.tagName === 'SELECT') {
    return (Array.from(field.options).find(option => option.defaultSelected) || field.options[0])?.value || ''
  }
  return field.defaultValue
}
function readSettings(controls) {
  return Object.fromEntries(controls.map(field => [field.id, field.type === 'checkbox' ? field.checked : field.value]))
}

function writeSettings(controls, settings) {
  for (const field of controls) {
    const value = settings[field.id]
    if (field.type === 'checkbox') {
      if (typeof value === 'boolean') field.checked = value
    } else if (typeof value === 'string'
      && (field.tagName !== 'SELECT' || Array.from(field.options).some(option => option.value === value))) {
      field.value = value
    }
  }
}

function currentPhotoStyle() {
  return { settings: readSettings(photoStyleFields), captions: captionEditorState() }
}

function storePhotoStyle(file, { settings, captions }) {
  const style = { settings: { ...settings }, captions: snapshotCaptionPreset(captions) }
  photoStyles.set(file, style)
  captionOwners.set(style.captions, file)
}

function restorePhotoStyle(file) {
  const style = photoStyles.get(file)
  if (!style) return
  writeSettings(photoStyleFields, style.settings)
  for (const field of photoStyleFields) changedValues.set(field, style.settings[field.id])
  selectCaptionEditorState(style.captions)
  updateSettings()
  persistSettings()
}

function builtInStyle(settings, showTemplates = true) {
  const captions = defaultCaptionPreset()
  if (!showTemplates) for (const template of captions.temps) template.use = false
  return {
    settings: { ...Object.fromEntries(photoStyleFields.map(field => [field.id, defaultSettingValue(field)])), ...settings },
    captions,
  }
}

const presets = createPresets({
  ids: presetFields.map(field => field.id),
  defaultData: {
    settings: Object.fromEntries(presetFields.map(field => [field.id, defaultSettingValue(field)])),
    captions: defaultCaptionPreset(),
  },
  builtInStyles: [
    { id: 'built-in-white', name: '极简白边', data: builtInStyle({
      background: 'solid', color: '#ffffff', fill: '88', logo: false, 'rounding-on': false, 'shadow-on': false,
    }, false) },
    { id: 'built-in-film', name: '胶片日期', data: builtInStyle({
      background: 'solid', color: '#f4ead9', fill: '84', logo: false, 'rounding-on': false, 'shadow-on': false,
      'capture-time': true, 'capture-format': 'film',
    }, false) },
    { id: 'built-in-camera', name: '相机铭牌', data: builtInStyle({ 'mark-style': 'camera-strip' }) },
  ],
  snapshot: () => ({
    settings: readSettings(presetFields),
    captions: snapshotCaptionPreset(),
  }),
  apply({ settings, captions }) {
    writeSettings(presetFields, settings)
    applyCaptionPreset(captions)
    saveSettings()
  },
  saveCurrent: () => { if (files[selected]) savePhotos([files[selected]]) },
})

function numeric(id, inputValue) {
  const field = get(id)
  const parsed = inputValue === '' ? NaN : Number(inputValue)
  const value = Number.isFinite(parsed) ? parsed : Number(field.defaultValue)
  return Math.max(Number(field.min), Math.min(Number(field.max), value))
}

function getOptions(file = files[selected]) {
  const style = photoStyles.get(file) || currentPhotoStyle()
  const values = style.settings
  return {
    background: values.background,
    ratio: values.ratio,
    customRatio: Math.max(0.05, Math.min(20, numeric('ratio-w', values['ratio-w']) / numeric('ratio-h', values['ratio-h']))),
    blur: Number(values.blur),
    color: values.color,
    fill: Number(values.fill),
    rounding: values['rounding-on'] ? Number(values.rounding) : 0,
    shadow: values['shadow-on'] ? Number(values.shadow) : 0,
    quality: get('quality').valueAsNumber,
    keepExif: get('keep-exif').checked,
    format: exportFormats[get('output-format').value] || exportFormats.jpeg,
    exportSize: exportSizes[get('output-size').value] || exportSizes.high,
    logo: values.logo,
    captureTime: values['capture-time'],
    captureFormat: values['capture-format'],
    signature: values.signature.trim(),
    signatureStyle: values['signature-style'],
    markStyle: values['mark-style'],
    colorProfile: profiles.get(file) || 'auto',
    photoMark: photoMarks.get(file),
    telemetry: values['dji-telemetry']
      ? Object.fromEntries(telemetryFields.map(({ setting }) => [setting, values[setting]])) : undefined,
    telemetryOverrides: telemetryOverrides.get(file),
    captions: captionConfig(style.captions),
    textMargin: numeric('text-margin', values['text-margin']),
    verticalMargin: numeric('vertical-margin', values['vertical-margin']),
    crop: cropEditor.forPhoto(file),
  }
}

function updateControls() {
  input.disabled = saving
  shareRetry.disabled = saving
  save.disabled = saving || readingReference || files.length === 0
  updateSelectionControls()
  selectReference.disabled = saving || readingReference
  clearReference.disabled = saving || readingReference
  logProfile.disabled = saving || files.length === 0
  for (const field of [markBrand, markTitle, markDetails, markFilm, markFilmText, customLogoInput]) field.disabled = logProfile.disabled
  for (const field of telemetryInputs) field.disabled = saving || files.length === 0
  get('open-crop').disabled = saving || files.length === 0
  get('fullscreen-crop').disabled = saving || files.length === 0
  copyPhotoStyle.hidden = files.length < 2
  copyPhotoStyle.disabled = saving
  for (const field of fields) field.disabled = saving
  rangeControls.syncDisabled()
  presets.update(saving, files.length > 0)
  for (const button of strip.children) button.disabled = saving
  for (const button of [...queueButtons, ...directoryButtons, get('swap-ratio'), get('reset-settings')]) button.disabled = saving
  setCaptionBusy(saving)
}

function updateSelectionControls() {
  const choosing = Boolean(exportSelection)
  const count = exportSelection?.size || 0
  chooseExport.hidden = files.length < 2
  chooseExport.disabled = saving || readingReference
  chooseExport.setAttribute('aria-pressed', String(choosing))
  selectionActions.hidden = !choosing
  selectionCount.textContent = '已选 ' + count + ' 张'
  selectExportAll.textContent = count === files.length ? '取消全选' : '全选'
  save.hidden = choosing
  saveAll.hidden = choosing || files.length < 2
  saveAll.disabled = saving || readingReference
  saveSelected.hidden = !choosing
  saveSelected.disabled = saving || readingReference || !count
  photoList.classList.toggle('is-selecting', choosing)
}

function updateSettings() {
  get('blur-row').hidden = get('background').value === 'solid'
  get('color-row').hidden = get('background').value !== 'solid'
  get('shadow-row').hidden = !get('shadow-on').checked
  get('capture-format-row').hidden = !get('capture-time').checked
  get('quality-row').hidden = get('output-format').value === 'png'
  get('custom-ratio').hidden = get('ratio').value !== 'custom'
  get('dji-telemetry-fields').hidden = !get('dji-telemetry').checked
  viewer.hidden = !showPreview()
  const height = get('preview-height').value
  viewer.style.setProperty('--preview-height', height + 'vh')
  get('preview-height-summary').textContent = height + '%'
  const width = get('preview-width').value + '%'
  workspace.style.setProperty('--preview-width', width)
  get('preview-width-summary').textContent = width
  previewSize.hidden = !heightEditor.hidden
  rangeControls.sync()
}

function showPreview() {
  return get('preview-enabled').checked || !heightEditor.hidden || !widthEditor.hidden
}

function setEditorSection(section) {
  const previous = workspace.dataset.editorSection
  if (section === previous) return
  if (landscapeLayout.matches) sectionOffsets.set(previous, editorScroll.scrollTop)
  workspace.dataset.editorSection = section
  for (const tab of editorTabs) tab.setAttribute('aria-pressed', String(tab.dataset.editorTarget === section))
  if (landscapeLayout.matches) editorScroll.scrollTop = sectionOffsets.get(section) || 0
}
editorSections.addEventListener('click', event => {
  const tab = event.target.closest('button[data-editor-target]')
  if (tab && !tab.disabled) setEditorSection(tab.dataset.editorTarget)
})

function showReference() {
  const file = files[selected]
  updatePhotoMetadataSummary(file)
  telemetryEditor.hidden = !file
  const manual = telemetryOverrides.get(file)
  for (const field of telemetryInputs) {
    field.value = manual?.[field.name] ?? ''
    field.removeAttribute('aria-invalid')
  }
  telemetryError.hidden = true
  const mark = photoMarks.get(file)
  get('individual-watermark').hidden = !file
  logProfile.value = profiles.get(file) || 'auto'
  markBrand.value = mark?.brand || 'auto'
  markTitle.value = mark?.title || ''
  markDetails.value = mark?.details || ''
  markFilm.value = mark?.film || ''
  markFilmText.value = mark?.filmText || ''
  showSelectedBrand()
  get('watermark-film-text-row').hidden = markFilm.value !== 'custom'
  get('watermark-custom-logo-status').hidden = true
  get('reference').hidden = !file || isRaw(file)
  const reference = references.get(file)
  clearReference.hidden = !reference
  selectReference.textContent = reference ? '更换 NEF' : '选择配对 NEF'
  referenceStatus.textContent = reference
    ? `${reference.name} · ${reference.details}`
    : 'JPG 缺少拍摄参数时，可以选择对应的 Nikon NEF 原片。'
}

async function updatePhotoMetadataSummary(file) {
  const summary = get('dji-telemetry-summary')
  const profileSummary = get('log-profile-summary')
  profileSummary.hidden = true
  summary.textContent = file ? '正在识别高度和姿态…' : '选入照片后自动识别高度和姿态。'
  if (!file) return
  const tags = await readCameraTags(file)
  if (files[selected] !== file) return
  const combined = { ...tags, ...references.get(file)?.tags }
  const readings = telemetryFields.map(({ key }) => combined[key]?.description).filter(Boolean)
  summary.textContent = readings.length ? '自动识别 · ' + readings.join(' · ') : '这张照片没有可自动识别的高度或姿态，可手动填写。'
  const mode = profiles.get(file) || 'auto'
  if (mode === 'auto') {
    const profile = photoColorProfile(combined)
    profileSummary.textContent = profile ? '从照片读取到 ' + profile : '照片没有明确的 Log 记录，可手动选择。'
    profileSummary.hidden = false
  }
}

function showSelectedBrand() {
  const logo = get('watermark-logo')
  const brand = markBrand.value
  const useCustom = brand === 'custom'
  get('watermark-custom-logo-row').hidden = !useCustom
  if (!useCustom) get('watermark-custom-logo-status').hidden = true
  const path = useCustom ? photoMarks.get(files[selected])?.customLogo : cameraLogoFile(brand, true)
  get('watermark-logo-preview').hidden = !path
  if (!path) { logo.removeAttribute('src'); return }
  logo.src = new URL(path, document.baseURI).href
  logo.alt = useCustom ? '自定义 Logo' : cameraBrands[brand][1] + ' Logo'
}

function drawStrip() {
  photoList.hidden = files.length === 0
  if (files.length < 2) exportSelection = undefined
  get('queue-controls').hidden = files.length === 0
  photoTab.disabled = files.length === 0
  if (photoTab.disabled && workspace.dataset.editorSection === 'photos') setEditorSection('frame')
  const completed = files.filter(file => results.get(file)?.ok).length
  get('queue-count').textContent = `已选 ${files.length} 张 · 完成 ${completed}`
  strip.replaceChildren(...files.map((file, index) => {
    const button = document.createElement('button')
    button.type = 'button'
    const result = results.get(file)
    button.textContent = file.name + (result ? result.ok ? ' ✓' : ' · 失败' : '')
    button.title = result?.error || file.name
    button.setAttribute('aria-pressed', String(exportSelection ? exportSelection.has(file) : index === selected))
    button.addEventListener('click', () => {
      if (exportSelection) {
        if (!exportSelection.delete(file)) exportSelection.add(file)
        button.setAttribute('aria-pressed', String(exportSelection.has(file)))
        updateSelectionControls()
        return
      }
      if (index === selected && ready) return
      strip.children[selected]?.setAttribute('aria-pressed', 'false')
      selected = index
      button.setAttribute('aria-pressed', 'true')
      restorePhotoStyle(file)
      showReference()
      queuePreview()
    })
    return button
  }))
  updateSelectionControls()
}

function closeExportSelection() {
  if (!exportSelection) return false
  exportSelection = undefined
  drawStrip()
  return true
}
chooseExport.addEventListener('click', () => {
  if (closeExportSelection()) return
  exportSelection = new Set()
  drawStrip()
})
get('cancel-export-selection').addEventListener('click', closeExportSelection)
selectExportAll.addEventListener('click', () => {
  if (!exportSelection) return
  exportSelection = new Set(exportSelection.size === files.length ? [] : files)
  drawStrip()
})

function clearPreview() {
  preview.hidden = true
  preview.width = 1
  preview.height = 1
  displayedFile = undefined
}

function paintFrame(target, source) {
  if (target.width !== source.width) target.width = source.width
  if (target.height !== source.height) target.height = source.height
  target.getContext('2d', { alpha: false }).drawImage(source, 0, 0)
}

function displayPreview(file, bitmap, settled = true) {
  if (displayedFile !== file) { previewZoom.reset(); fullscreenZoom.reset() }
  paintFrame(preview, bitmap)
  preview.dataset.frame = String(++paintNumber)
  preview.hidden = false
  empty.hidden = true
  if (fullscreen.open) { paintFrame(fullscreenCanvas, bitmap); fullscreenZoom.refresh() }
  previewZoom.refresh()
  window.SkylinePhotoFrameView?.invalidate()
  displayedFile = file
  if (settled) {
    status.textContent = '预览就绪'
    ready = true
    finishImportPreview()
  }
}

function discardFrame(file) {
  const old = frames.get(file)
  frames.delete(file)
  old?.bitmap.close()
}

function frameVersion(file) { return frameVersions.get(file) || 0 }

function invalidateFrame(file) {
  if (!file) return
  frameVersions.set(file, frameVersion(file) + 1)
  discardFrame(file)
  if (recentExport?.file === file) recentExport = undefined
}

function rememberFrame(file, entry) {
  if (frames.get(file) === entry) frames.delete(file)
  else discardFrame(file)
  frames.set(file, entry)
  let bytes = 0
  for (const cached of frames.values()) bytes += cached.bitmap.width * cached.bitmap.height * 4
  while (frames.size > 1 && (frames.size > frameCacheLimit || bytes > frameCacheBytes)) {
    const [oldest, cached] = frames.entries().next().value
    bytes -= cached.bitmap.width * cached.bitmap.height * 4
    discardFrame(oldest)
  }
}

async function generatePreview(current = revision, transient = false) {
  const file = files[selected]
  if (saving || !file || current !== revision || !showPreview()) return
  const cached = frames.get(file)
  if (!transient && cached?.version === frameVersion(file) && cached.reference === references.get(file)?.tags) {
    displayPreview(file, cached.bitmap)
    return
  }
  if (previewTask?.file === file && !previewTask.controller.signal.aborted) {
    await previewTask.promise.catch(() => {})
    if (current === revision && !ready) await generatePreview(current, transient)
    return
  }
  const controller = new AbortController()
  const reference = references.get(file)?.tags
  const version = frameVersion(file)
  const promise = renderFrame(file, getOptions(file), true, reference, controller.signal, transient)
  const task = { file, controller, promise }
  previewTask = task
  try {
    const bitmap = await promise
    const kept = !controller.signal.aborted && !transient && version === frameVersion(file)
      && reference === references.get(file)?.tags
    try {
      if (controller.signal.aborted) return
      if (kept) rememberFrame(file, { bitmap, version, reference })
      if (!saving && current === revision && !transient) displayPreview(file, bitmap)
      else if (!saving && transient && livePreview && file === files[selected]) displayPreview(file, bitmap, false)
    } finally {
      if (!kept) bitmap.close()
    }
  } catch (error) {
    if (current !== revision || controller.signal.aborted || saving) return
    clearPreview()
    empty.hidden = false
    emptyText.textContent = '无法预览这张照片'
    status.textContent = error.message || '预览失败'
    finishImportPreview(true)
  } finally {
    if (previewTask === task) previewTask = null
  }
}

function stopPreviewTimer() {
  clearTimeout(previewTimer)
  previewTimer = undefined
  hasLiveTimer = false
}

function queuePreview(delay = 0, transient = false) {
  revision++
  livePreview = transient
  if (!transient) clearTimeout(settleTimer)
  if (!transient || !hasLiveTimer) stopPreviewTimer()
  ready = false
  const file = files[selected]
  previewTools.hidden = !file
  if (previewTask?.file !== file || !showPreview()) previewTask?.controller.abort()
  if (!file || !showPreview()) {
    stopPreviewTimer()
    clearPreview()
    empty.hidden = false
    emptyText.textContent = '选择照片或 RAW，可一次导入多张'
    finishImportPreview()
    status.textContent = files.length ? `已选 ${files.length} 张` : '照片在本机处理'
    updateControls()
    return
  }
  const cached = frames.get(file)
  if (cached?.version === frameVersion(file) && cached.reference === references.get(file)?.tags) {
    stopPreviewTimer()
    rememberFrame(file, cached)
    displayPreview(file, cached.bitmap)
    return
  }
  if (displayedFile !== file) {
    clearPreview()
    empty.hidden = false
    emptyText.textContent = '正在生成预览…'
  }
  status.textContent = '正在生成预览…'
  if (previewTimer === undefined) {
    hasLiveTimer = transient
    previewTimer = setTimeout(() => {
      stopPreviewTimer()
      generatePreview(revision, transient)
    }, delay)
  }
}

function refreshWorkProgress() {
  const shareProgress = shareImport && {
    task: shareImport,
    label: '分享导入进度',
    message: '已处理 ' + shareImport.processed + '/' + shareImport.expected + ' 张',
    value: Math.min(shareImport.processed, shareImport.expected * 0.99),
    max: shareImport.expected,
    waiting: true,
  }
  const previewProgress = pendingImportPreview && {
    task: pendingImportPreview.batch || pendingImportPreview,
    label: '照片导入进度',
    message: '正在生成预览…',
    value: pendingImportPreview.result ? 0.99 : undefined,
    waiting: true,
  }
  const cancel = get('cancel-active-export')
  cancel.hidden = !exportController
  cancel.disabled = !!exportController?.signal.aborted
  showWork(exportProgress || shareProgress || previewProgress || workResult)
}

function completeWork(label, message, failed = false) {
  clearTimeout(workResultTimer)
  workResult = { label, message, value: 1, outcome: failed ? 'error' : 'complete' }
  refreshWorkProgress()
  workResultTimer = setTimeout(() => {
    workResult = undefined
    refreshWorkProgress()
  }, 1800)
}

function finishImportPreview(failed = false) {
  const pending = pendingImportPreview
  if (!pending) return
  pendingImportPreview = undefined
  if (pending.batch && pending.batch === shareImport) {
    pending.batch.previewFailed = failed
    refreshWorkProgress()
    return
  }
  const result = pending.result || {
    message: '已导入 ' + pending.count + ' 张',
    failed: false,
  }
  completeWork(pending.batch ? '分享导入结果' : '照片导入结果',
    result.message + (failed ? ' · 首张预览失败' : ''), failed || result.failed)
}

async function writePhoto(name, blob, onProgress, signal) {
  checkPreviewAbort(signal)
  if (blob.size > 160 * MiB) throw new Error('成图超过 160 MB 保存上限，请选择较小尺寸')
  const bridge = window.SkylinePhotoFrameAndroid
  if (!bridge) {
    downloadFile(blob, name)
    return
  }
  await writeNativePhoto(name, blob, bridge, onProgress, signal)
}

async function prepareExport({ file, options, reference, version }, rawSession, signal) {
  checkPreviewAbort(signal)
  const key = [options.format.mime, options.exportSize.maxSide, options.quality, options.keepExif].join('/')
  if (recentExport?.file === file && recentExport.version === version
    && recentExport.reference === reference && recentExport.key === key) return recentExport.blob
  const blob = await renderFrame(file, options, false, reference, signal, false, rawSession)
  checkPreviewAbort(signal)
  if (blob.size <= 8 * 1024 * 1024 && frameVersion(file) === version) {
    recentExport = { file, version, reference, key, blob }
  }
  return blob
}

async function savePhotos(list) {
  if (!list.length || saving || readingReference) return
  const jobs = list.map(file => ({ file, options: getOptions(file), reference: references.get(file)?.tags, version: frameVersion(file) }))
  saving = true
  const controller = new AbortController()
  exportController = controller
  exportProgress = { label: '导出进度', message: '准备导出 ' + list.length + ' 张…',
    value: list.length > 1 ? 0 : undefined, max: list.length, waiting: true }
  refreshWorkProgress()
  updateControls()
  stopPreviewTimer()
  clearTimeout(settleTimer)
  livePreview = false
  if (previewTask) {
    previewTask.controller.abort()
    await previewTask.promise.catch(() => {})
  }
  let successes = 0
  let lastError = ''
  const rawSession = createRawExportSession(controller.signal)
  try {
    for (const [index, job] of jobs.entries()) {
      if (controller.signal.aborted) break
      const { file, options } = job
      if (!isRaw(file)) rawSession.dispose()
      const next = jobs[index + 1]
      rawSession.hasNextRaw = Boolean(next && isRaw(next.file))
      status.textContent = `正在生成 ${index + 1}/${list.length}…`
      exportProgress.message = status.textContent
      exportProgress.waiting = true
      refreshWorkProgress()
      try {
        const blob = await prepareExport(job, rawSession, controller.signal)
        const basename = Array.from(file.name.replace(/\.[^.]+$/, '')).slice(0, 52).join('') || '照片'
        status.textContent = `正在写入 ${index + 1}/${list.length}…`
        exportProgress.message = status.textContent
        exportProgress.waiting = false
        exportProgress.value = index
        refreshWorkProgress()
        await writePhoto(`${basename}_Skyline PhotoFrame.${options.format.extension}`, blob, fraction => {
          const progress = Math.min(list.length - 0.01, index + Math.floor(fraction * 20) / 20)
          if (progress === exportProgress.value) return
          exportProgress.value = progress
          refreshWorkProgress()
        }, controller.signal)
        results.set(file, { ok: true })
        successes++
      } catch (error) {
        if (controller.signal.aborted || error.name === 'AbortError') { controller.abort(); break }
        lastError = error.message || '保存失败'
        results.set(file, { ok: false, error: lastError })
      }
      exportProgress.value = Math.min(list.length - 0.01, index + 1)
      refreshWorkProgress()
    }
  } finally {
    rawSession.dispose()
  }
  const location = window.SkylinePhotoFrameAndroid ? window.SkylinePhotoFrameDirectory.outputLabel() : '下载'
  status.textContent = controller.signal.aborted ? `导出已取消，已保存 ${successes}/${list.length} 张；已完成文件保留` : lastError
    ? `已保存 ${successes}/${list.length} 张。 ${lastError}`
    : `已保存 ${successes} 张 · ${location}`
  saving = false
  exportController = undefined
  exportProgress = undefined
  pendingImportPreview = undefined
  completeWork('导出结果', status.textContent, Boolean(lastError) || controller.signal.aborted)
  drawStrip()
  updateControls()
  if (!ready && showPreview()) {
    const message = status.textContent
    const current = revision
    generatePreview(current).then(() => {
      if (current === revision && !saving && status.textContent === '预览就绪') status.textContent = message
    })
  }
  importSharedPhotos()
}

try {
  const values = JSON.parse(localStorage.getItem(storageKey)) || {}
  for (const field of fields) {
    if (field.type === 'checkbox' && typeof values[field.id] === 'boolean') field.checked = values[field.id]
    if (field.type !== 'checkbox' && typeof values[field.id] === 'string') field.value = values[field.id]
  }
} catch {
  // The default controls still work with storage disabled.
}
updateSettings()
updateControls()
startCaptionEditors((config, assetsChanged) => {
  const owner = captionOwners.get(config)
  if (assetsChanged) for (const file of files) invalidateFrame(file)
  else if (photoStyles.get(owner)?.captions === config) invalidateFrame(owner)
  if (!saving && files.length && (assetsChanged || owner === files[selected])) queuePreview()
})

get('cancel-active-export').addEventListener('click', () => {
  if (!exportController || exportController.signal.aborted) return
  exportController.abort()
  if (exportProgress) {
    exportProgress.message = '正在取消导出…'
    refreshWorkProgress()
  }
})

function isPhotoFile(file) {
  return isRaw(file) || (file.type.startsWith('image/') && file.type !== 'image/svg+xml')
    || /\.(jpe?g|png|webp|avif|gif|bmp|tiff?|heic|heif)$/i.test(file.name)
}

function selectFiles(chosen, { focus = true, autoExport = get('auto-export').checked, style = currentPhotoStyle(), shared = false } = {}) {
  lastQueueAdmission = acceptQueue(files, chosen, isRaw)
  const unique = lastQueueAdmission.accepted
  if (!unique.length) return 0
  for (const file of unique) storePhotoStyle(file, style)
  if (focus && !autoExport && showPreview()) {
    pendingImportPreview = { count: unique.length, batch: shared ? shareImport : undefined }
    refreshWorkProgress()
  }
  if (focus || !files.length) selected = files.length
  files = files.concat(unique)
  if (focus) restorePhotoStyle(files[selected])
  previewTools.hidden = false
  drawStrip()
  updateControls()
  if (focus) showReference()
  if (autoExport) {
    stopPreviewTimer()
    revision++
    ready = false
    savePhotos(unique)
  } else if (focus) queuePreview()
  return unique.length
}

function showShareFeedback(message, canRetry = false) {
  shareFeedback.hidden = !message
  shareMessage.textContent = message
  shareRetry.hidden = !canRetry
}

function selectLocalPhotos(chosen) {
  if (saving || !chosen.length) return
  const photos = Array.from(chosen).filter(isPhotoFile)
  if (!photos.length) {
    status.textContent = '请选择照片或相机 RAW 文件'
    completeWork('照片导入结果', status.textContent, true)
    return
  }
  if (!shareImport && !importingShare) showShareFeedback('')
  const count = selectFiles(photos)
  if (lastQueueAdmission.rejected) showShareFeedback('有 ' + lastQueueAdmission.rejected + ' 张超出单文件或队列预算，未导入。已接收的照片仍保留。')
  if (!count) completeWork('照片导入结果', lastQueueAdmission.rejected ? '照片超出导入预算' : '这些照片已经在队列里', !!lastQueueAdmission.rejected)
  else if (!pendingImportPreview && !saving) completeWork('照片导入结果', '已导入 ' + count + ' 张')
}

async function fetchSharedPhoto(entry) {
  if (!entry || !/^\/incoming\/[0-9a-f-]{36}$/i.test(entry.path)) return
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 60_000)
  try {
    const response = await fetch(entry.path, { signal: controller.signal, cache: 'no-store' })
    if (!response.ok) return
    const blob = await response.blob()
    if (!blob.size || blob.size > 192 * 1024 * 1024) return
    const photo = new File([blob], entry.name, { type: entry.type })
    if (isPhotoFile(photo)) return photo
  } catch {
    // Continue with the next file if the provider cannot supply this one.
  } finally {
    clearTimeout(timer)
  }
}

async function importSharedPhotos() {
  if (saving || importingShare || !sharedUpdates.length) return
  importingShare = true
  try {
    while (sharedUpdates.length && !saving) {
      const update = sharedUpdates[0]
      if (update.phase === 'start') {
        const style = currentPhotoStyle()
        style.captions = snapshotCaptionPreset(style.captions)
        shareImport = { expected: update.expected, processed: 0, received: 0, added: false,
          autoExport: get('auto-export').checked, photos: [], style }
        showShareFeedback('')
      }
      if (update.entry && !('photo' in update)) update.photo = await fetchSharedPhoto(update.entry)
      if (saving) break
      sharedUpdates.shift()
      if (!shareImport) continue
      shareImport.processed = update.processed
      if (update.photo) {
        if (shareImport.autoExport) {
          const { accepted } = acceptQueue([...files, ...shareImport.photos], [update.photo], isRaw)
          if (accepted.length) { shareImport.photos.push(update.photo); shareImport.received++ }
        } else if (selectFiles([update.photo], {
          focus: !shareImport.added || !files.length, autoExport: false, style: shareImport.style, shared: true,
        })) {
          shareImport.added = true
          shareImport.received++
        }
      }
      if (update.phase === 'finish') {
        const batch = shareImport
        const { expected, received, photos, style, previewFailed } = batch
        shareImport = undefined
        if (!received) showShareFeedback('未能读取分享的照片。请先保存成图，再重新选照片。', true)
        else if (received < expected) {
          showShareFeedback('已导入 ' + received + '/' + expected + ' 张。其余照片可重新选取。', true)
        } else showShareFeedback('')
        const partial = received < expected
        const message = !received ? '未能读取分享的照片'
          : partial ? '已导入 ' + received + '/' + expected + ' 张' : '已导入 ' + received + ' 张'
        if (pendingImportPreview?.batch === batch) {
          pendingImportPreview.result = { message, failed: partial }
        } else {
          completeWork('分享导入结果', message + (previewFailed ? ' · 首张预览失败' : ''), partial || previewFailed)
        }
        if (photos.length) selectFiles(photos, { autoExport: true, style })
      }
      refreshWorkProgress()
    }
  } finally {
    importingShare = false
  }
}

window.onSkylinePhotoFrameSharedPhotos = payload => {
  if (['start', 'file', 'finish'].includes(payload?.phase) && Number.isSafeInteger(payload.expected)
    && payload.expected > 0 && Number.isSafeInteger(payload.processed) && payload.processed >= 0
    && payload.processed <= payload.expected) sharedUpdates.push(payload)
  else {
    const entries = Array.isArray(payload) ? payload : payload?.entries
    if (!Array.isArray(entries)) return
    const count = payload.expected
    const expected = Number.isSafeInteger(count) && count >= entries.length && count > 0 ? count : entries.length || 1
    sharedUpdates.push({ phase: 'start', expected, processed: 0 })
    for (const [index, entry] of entries.entries()) sharedUpdates.push({ phase: 'file', processed: index + 1, entry })
    sharedUpdates.push({ phase: 'finish', processed: expected })
  }
  importSharedPhotos()
}
window.SkylinePhotoFrameShare?.ready()

shareRetry.addEventListener('click', () => input.click())
input.addEventListener('change', () => {
  const chosen = Array.from(input.files)
  input.value = ''
  selectLocalPhotos(chosen)
})
window.addEventListener('dragover', event => event.preventDefault())
window.addEventListener('drop', event => {
  event.preventDefault()
  selectLocalPhotos(event.dataTransfer.files)
})

selectReference.addEventListener('click', () => rawInput.click())
clearReference.addEventListener('click', () => {
  references.delete(files[selected])
  showReference()
  queuePreview()
})
rawInput.addEventListener('change', async () => {
  const [raw] = rawInput.files
  rawInput.value = ''
  const file = files[selected]
  if (!raw || !file || readingReference || saving) return
  if (!/\.nef$/i.test(raw.name)) {
    referenceStatus.textContent = '请选择扩展名为 .NEF 的 Nikon 原片。'
    return
  }
  readingReference = true
  referenceStatus.textContent = '正在读取 NEF 拍摄参数…'
  updateControls()
  try {
    const tags = await readCameraTags(raw)
    const values = cameraCaptionValues(tags)
    const details = [
      [values.Make, values.Model].filter(Boolean).join(' '),
      values.FocalLength && `${values.FocalLength} mm`,
      values.FNumber && `f/${values.FNumber}`,
      values.ExposureTime && `${values.ExposureTime} s`,
      values.ISO && `ISO ${values.ISO}`,
    ].filter(Boolean).join(' · ')
    if (!details) throw new Error('这张 NEF 没有可读取的拍摄参数。')
    references.set(file, { name: raw.name, details, tags })
    if (files[selected] === file) {
      showReference()
      queuePreview()
    }
  } catch (error) {
    if (files[selected] === file) referenceStatus.textContent = error.message || 'NEF 读取失败。'
  } finally {
    readingReference = false
    updateControls()
  }
})

function saveSettings(event) {
  const target = event?.target
  if (target) {
    const value = target.type === 'checkbox' ? target.checked : target.value
    if (changedValues.get(target) === value) {
      if (event.type === 'change' && livePreview && ['range', 'number', 'text', 'color'].includes(target.type)) queuePreview()
      return
    }
    changedValues.set(target, value)
  } else for (const field of fields) changedValues.set(field, field.type === 'checkbox' ? field.checked : field.value)
  updateSettings()
  clearTimeout(settingsTimer)
  settingsTimer = setTimeout(persistSettings, 160)
  const id = event?.target?.id
  if (['preview-height', 'preview-width', 'quality', 'auto-export', 'keep-exif', 'output-format', 'output-size'].includes(id)) return
  if (!target || photoStyleFields.includes(target)) {
    const file = files[selected]
    const style = photoStyles.get(file)
    if (style) style.settings = readSettings(photoStyleFields)
    invalidateFrame(file)
  }
  const continuous = event?.type === 'input' && ['range', 'number', 'text', 'color'].includes(target?.type)
  clearTimeout(settleTimer)
  if (continuous) {
    queuePreview(previewDragInterval, true)
    settleTimer = setTimeout(() => queuePreview(), 125)
  } else queuePreview()
}

function persistSettings() {
  try {
    const values = Object.fromEntries(fields.map(item => [item.id, item.type === 'checkbox' ? item.checked : item.value]))
    localStorage.setItem(storageKey, JSON.stringify(values))
  } catch {
    // Continue with the current settings if persistence is unavailable.
  }
}
window.addEventListener('pagehide', persistSettings)

logProfile.addEventListener('change', () => {
  const file = files[selected]
  if (!file || saving) return
  if (logProfile.value === 'auto') profiles.delete(file)
  else profiles.set(file, logProfile.value)
  updatePhotoMetadataSummary(file)
  invalidateFrame(file)
  queuePreview()
})

function updateManualTelemetry({ target: field }) {
  const file = files[selected]
  if (!file || saving) return
  field.setAttribute('aria-invalid', String(!field.validity.valid))
  const invalid = telemetryInputs.find(input => !input.validity.valid)
  telemetryError.hidden = !invalid
  if (invalid) telemetryError.textContent = '请输入 ' + invalid.min + ' 到 ' + invalid.max + ' 之间的数值。'
  if (!field.validity.valid) return

  const current = telemetryOverrides.get(file)
  const value = field.value === '' ? undefined : field.valueAsNumber
  if (current?.[field.name] === value) return
  const next = { ...current }
  if (value === undefined) delete next[field.name]
  else next[field.name] = value
  if (Object.keys(next).length) telemetryOverrides.set(file, next)
  else telemetryOverrides.delete(file)
  if (!get('dji-telemetry').checked) return
  invalidateFrame(file)
  queuePreview(45)
}
telemetryGrid.addEventListener('input', updateManualTelemetry)
telemetryGrid.addEventListener('change', updateManualTelemetry)

function updatePhotoMark(event) {
  const file = files[selected]
  if (!file || saving) return
  const before = photoMarks.get(file) || {}
  const film = markFilm.value
  const filmText = markFilmText.value.trim()
  const mark = { ...before, brand: markBrand.value, title: markTitle.value.trim(), details: markDetails.value.trim(),
    film, filmText, filmLabel: film === 'custom' ? filmText : filmLabels.get(film) || '' }
  if (before.brand === mark.brand && before.title === mark.title && before.details === mark.details
    && before.film === film && before.filmText === filmText) {
    if (event.type === 'change' && livePreview) queuePreview()
    return
  }
  photoMarks.set(file, mark)
  showSelectedBrand()
  get('watermark-film-text-row').hidden = film !== 'custom'
  invalidateFrame(file)
  const continuous = event.type === 'input' && event.target.type === 'text'
  clearTimeout(settleTimer)
  if (continuous) {
    queuePreview(previewDragInterval, true)
    settleTimer = setTimeout(() => queuePreview(), 125)
  } else queuePreview()
}
for (const field of [markBrand, markTitle, markDetails, markFilm, markFilmText]) {
  field.addEventListener('input', updatePhotoMark)
  field.addEventListener('change', updatePhotoMark)
}

customLogoInput.addEventListener('change', async () => {
  const [logo] = customLogoInput.files
  const file = files[selected]
  customLogoInput.value = ''
  if (!file || !logo || saving) return
  const notice = get('watermark-custom-logo-status')
  const version = {}
  pendingLogos.set(file, version)
  const url = URL.createObjectURL(logo)
  let kept = false
  try {
    if (logo.size > 8 * 1024 * 1024) throw new Error('Logo 请小于 8 MB')
    const image = new Image()
    image.src = url
    await image.decode()
    if (!files.includes(file) || pendingLogos.get(file) !== version) return
    if (image.naturalWidth * image.naturalHeight > 32_000_000) throw new Error('Logo 分辨率过大')
    const old = photoMarks.get(file)
    if (old?.customLogo) URL.revokeObjectURL(old.customLogo)
    photoMarks.set(file, { ...old, customLogo: url })
    kept = true
    invalidateFrame(file)
    if (files[selected] === file) {
      showSelectedBrand()
      notice.hidden = false
      notice.textContent = 'Logo 已导入'
      queuePreview()
    }
  } catch (error) {
    if (files[selected] === file && pendingLogos.get(file) === version) {
      notice.hidden = false
      notice.textContent = error.message || '无法打开 Logo'
    }
  } finally {
    if (!kept) URL.revokeObjectURL(url)
  }
})

function discardPhotoMark(file) {
  const url = photoMarks.get(file)?.customLogo
  if (url) URL.revokeObjectURL(url)
  photoMarks.delete(file)
  pendingLogos.delete(file)
}

for (const field of fields) {
  changedValues.set(field, field.type === 'checkbox' ? field.checked : field.value)
  field.addEventListener('input', saveSettings)
  field.addEventListener('change', saveSettings)
}
save.addEventListener('click', () => savePhotos([files[selected]]))
saveAll.addEventListener('click', () => savePhotos(files))
saveSelected.addEventListener('click', () => {
  const chosen = files.filter(file => exportSelection?.has(file))
  if (!chosen.length || saving || readingReference) return
  closeExportSelection()
  savePhotos(chosen)
})
get('swap-ratio').addEventListener('click', () => {
  const w = get('ratio-w')
  const h = get('ratio-h')
  ;[w.value, h.value] = [h.value, w.value]
  saveSettings()
})
copyPhotoStyle.addEventListener('click', () => {
  if (saving || files.length < 2 || copyStyleDialog.open) return
  get('copy-style-description').textContent = '将当前照片的印框和文字样式套用到队列中的其他照片。'
  copyStyleDialog.showModal()
})
get('cancel-copy-style').addEventListener('click', () => copyStyleDialog.close())
get('confirm-copy-style').addEventListener('click', () => {
  if (saving || !copyStyleDialog.open) return
  const style = currentPhotoStyle()
  for (const file of files) {
    if (file === files[selected]) continue
    storePhotoStyle(file, style)
    invalidateFrame(file)
  }
  copyStyleDialog.close()
  const notice = get('preset-status')
  notice.textContent = '已统一 ' + files.length + ' 张照片的印框'
  notice.hidden = false
})
get('remove-photo').addEventListener('click', () => {
  if (recentExport?.file === files[selected]) recentExport = undefined
  exportSelection?.delete(files[selected])
  discardPhotoMark(files[selected])
  discardFrame(files[selected])
  discardPreviewSource(files[selected])
  files.splice(selected, 1)
  selected = Math.max(0, Math.min(selected, files.length - 1))
  restorePhotoStyle(files[selected])
  drawStrip()
  showReference()
  updateControls()
  queuePreview()
})
get('clear-queue').addEventListener('click', () => {
  recentExport = undefined
  for (const file of files) {
    discardPhotoMark(file)
    discardPreviewSource(file)
  }
  for (const file of frames.keys()) discardFrame(file)
  files = []
  selected = 0
  drawStrip()
  showReference()
  updateControls()
  queuePreview()
})
function setPreviewCompact(compact) {
  viewer.classList.toggle('is-compact', compact)
  previewSize.textContent = compact ? '展开' : '缩小'
  previewSize.setAttribute('aria-pressed', String(compact))
}
previewSize.addEventListener('click', () => setPreviewCompact(!viewer.classList.contains('is-compact')))
get('reset-settings').addEventListener('click', () => {
  for (const field of fields) {
    if (field.type === 'checkbox') field.checked = defaultSettingValue(field)
    else field.value = defaultSettingValue(field)
  }
  for (const field of fields) changedValues.set(field, field.type === 'checkbox' ? field.checked : field.value)
  resetCaptionSettings()
  saveSettings()
  settingsDialog.close()
})

function syncFullscreen() {
  window.SkylinePhotoFrameView?.setFullscreen(fullscreen.open || cropDialog.open)
}

function openFullscreen() {
  if (preview.hidden || fullscreen.open) return
  fullscreen.showModal()
  paintFrame(fullscreenCanvas, preview)
  fullscreenZoom.reset()
  syncFullscreen()
}
function closeHeightEditor() {
  if (heightEditor.hidden) return false
  heightEditor.hidden = true
  viewer.classList.remove('is-height-editing')
  updateSettings()
  if (!showPreview()) queuePreview()
  return true
}
get('edit-preview-height').addEventListener('click', () => {
  settingsDialog.close()
  heightEditor.hidden = false
  setPreviewCompact(false)
  viewer.classList.add('is-height-editing')
  updateSettings()
  if (files[selected] && (preview.hidden || displayedFile !== files[selected])) queuePreview()
  get('preview-height').focus({ preventScroll: true })
})
get('finish-preview-height').addEventListener('click', closeHeightEditor)
function closeWidthEditor() {
  if (widthEditor.hidden) return false
  widthEditor.hidden = true
  resizeLandscapePreview.setAttribute('aria-expanded', 'false')
  updateSettings()
  if (!showPreview()) queuePreview()
  return true
}
function openWidthEditor() {
  if (!landscapeLayout.matches || !widthEditor.hidden) return
  if (settingsDialog.open) settingsDialog.close()
  widthEditor.hidden = false
  resizeLandscapePreview.setAttribute('aria-expanded', 'true')
  updateSettings()
  if (files[selected] && (preview.hidden || displayedFile !== files[selected])) queuePreview()
  editorScroll.scrollTop = 0
  get('preview-width').focus({ preventScroll: true })
}
resizeLandscapePreview.addEventListener('click', () => { if (!closeWidthEditor()) openWidthEditor() })
get('edit-preview-width').addEventListener('click', openWidthEditor)
get('finish-preview-width').addEventListener('click', closeWidthEditor)
landscapeLayout.addEventListener('change', event => {
  if (event.matches) closeHeightEditor()
  else closeWidthEditor()
  editorScroll.scrollTop = event.matches ? sectionOffsets.get(workspace.dataset.editorSection) || 0 : 0
})
let settingsSection
function showSettingsSection(button) {
  const previous = settingsSection
  settingsSection = button
  settingsMenu.hidden = Boolean(button)
  settingsBack.hidden = !button
  settingsTitle.textContent = button?.textContent || '设置'
  for (const panel of settingsPanels) panel.hidden = panel.dataset.settingsPanel !== button?.dataset.settingsNav
  get('settings-body').scrollTop = 0
  if (settingsDialog.open) (button ? settingsTitle : previous || settingsTitle).focus({ preventScroll: true })
}
settingsMenu.addEventListener('click', event => {
  const button = event.target.closest('button[data-settings-nav]')
  if (button) showSettingsSection(button)
})
settingsBack.addEventListener('click', () => showSettingsSection())
settingsDialog.addEventListener('cancel', event => {
  if (!settingsSection) return
  event.preventDefault()
  showSettingsSection()
})
get('open-settings').addEventListener('click', () => {
  closeHeightEditor()
  closeWidthEditor()
  if (settingsDialog.open) return
  for (const detail of settingsDialog.querySelectorAll('details[open]')) detail.open = false
  showSettingsSection()
  settingsDialog.showModal()
})
get('close-settings').addEventListener('click', () => settingsDialog.close())
get('open-fullscreen').addEventListener('click', openFullscreen)
preview.addEventListener('click', openFullscreen)
preview.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openFullscreen() }
})
get('close-fullscreen').addEventListener('click', () => fullscreen.close())
fullscreen.addEventListener('close', () => {
  if (fullscreen.open) return
  fullscreenZoom.reset()
  fullscreenCanvas.width = 1
  syncFullscreen()
})
get('open-crop').addEventListener('click', () => {
  cropEditor.open(files[selected])
  syncFullscreen()
})
get('fullscreen-crop').addEventListener('click', () => {
  if (!files[selected]) return
  returnToFullscreen = true
  fullscreen.close()
  cropEditor.open(files[selected])
  syncFullscreen()
})
cropDialog.addEventListener('close', () => {
  if (returnToFullscreen) {
    returnToFullscreen = false
    openFullscreen()
  }
  syncFullscreen()
})
window.onSkylinePhotoFrameBack = () => {
  const current = document.activeElement?.closest('dialog[open]')
    || Array.from(document.querySelectorAll('dialog[open]')).pop()
  if (!current) return closeHeightEditor() || closeWidthEditor() || closeExportSelection()
  if (current === settingsDialog && settingsSection) showSettingsSection()
  else current.close()
  return true
}
const dialog = get('metadata-dialog')
const metadataText = get('metadata-text')
get('inspect-metadata').addEventListener('click', async () => {
  if (!files[selected]) return
  const file = files[selected]
  const tags = { ...await readCameraTags(file), ...references.get(file)?.tags }
  const metadata = Object.fromEntries(Object.entries(tags)
    .filter(([, tag]) => typeof tag?.description === 'string' && tag.description.length <= 1000)
    .map(([key, tag]) => [key, tag.description]))
  metadataText.textContent = Object.keys(metadata).length ? JSON.stringify(metadata, null, 2) : '这张照片没有可读取的 EXIF。'
  if (!dialog.open) dialog.showModal()
})
get('copy-metadata').addEventListener('click', async () => {
  try {
    if (window.SkylinePhotoFrameDirectory) window.SkylinePhotoFrameDirectory.copyText(metadataText.textContent)
    else await navigator.clipboard.writeText(metadataText.textContent)
    status.textContent = '相机信息已复制'
  } catch {
    status.textContent = '无法复制到剪贴板'
  }
})
get('close-metadata').addEventListener('click', () => dialog.close())

const directory = window.SkylinePhotoFrameDirectory
function showOutputDirectory(label) {
  get('directory-label').textContent = '输出到 ' + label
}
if (directory) {
  get('output-directory').hidden = false
  window.onSkylinePhotoFrameDirectoryChanged = showOutputDirectory
  showOutputDirectory(directory.outputLabel())
  get('choose-directory').addEventListener('click', () => directory.choose())
  get('open-directory').addEventListener('click', () => directory.open())
  get('default-directory').addEventListener('click', () => directory.useGallery())
}
