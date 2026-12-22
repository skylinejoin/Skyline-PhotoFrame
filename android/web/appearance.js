const storageKey = 'skyline-photoframe.appearance.v1'
const modes = ['system', 'light', 'dark']
const themes = ['warm', 'blue', 'forest', 'mono']
const orientations = ['system', 'portrait', 'landscape']

function loadAppearance() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey)) || {}
    return {
      mode: modes.includes(saved.mode) ? saved.mode : 'system',
      theme: themes.includes(saved.theme) ? saved.theme : 'warm',
      orientation: orientations.includes(saved.orientation) ? saved.orientation : 'system',
    }
  } catch {
    return { mode: 'system', theme: 'warm', orientation: 'system' }
  }
}

export function startAppearance() {
  const mode = document.getElementById('appearance-mode')
  const theme = document.getElementById('appearance-theme')
  const orientation = document.getElementById('appearance-orientation')
  const root = document.documentElement
  const media = matchMedia('(prefers-color-scheme: dark)')
  const nativeView = window.SkylinePhotoFrameView
  const saved = loadAppearance()
  let systemDark = typeof nativeView?.isSystemDark === 'function' ? nativeView.isSystemDark() : media.matches
  mode.value = saved.mode
  theme.value = saved.theme
  orientation.value = saved.orientation

  function apply() {
    const dark = mode.value === 'system' ? systemDark : mode.value === 'dark'
    root.dataset.appearance = dark ? 'dark' : 'light'
    root.dataset.theme = theme.value
    if (typeof nativeView?.applyAppearance === 'function') {
      const background = getComputedStyle(root).getPropertyValue('--page-bg').trim()
      nativeView.applyAppearance(background, dark)
    }
  }

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ mode: mode.value, theme: theme.value, orientation: orientation.value }))
    } catch {
      // Theme changes still apply for this session.
    }
    apply()
  }

  window.onSkylinePhotoFrameSystemModeChanged = dark => {
    systemDark = Boolean(dark)
    if (mode.value === 'system') apply()
  }
  if (typeof nativeView?.isSystemDark !== 'function') {
    media.addEventListener('change', event => window.onSkylinePhotoFrameSystemModeChanged(event.matches))
  }
  for (const control of [mode, theme]) control.addEventListener('change', save)
  orientation.addEventListener('change', () => {
    save()
    nativeView?.setEditorOrientation?.(orientation.value)
  })
  apply()
  nativeView?.setEditorOrientation?.(orientation.value)
}
