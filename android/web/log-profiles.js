export const logGroups = [
  ['大疆 DJI', [['dlog', 'D-Log'], ['dlogm', 'D-Log M'], ['dlog2', 'D-Log 2']]],
  ['索尼 Sony', [['slog', 'S-Log'], ['slog2', 'S-Log2'], ['slog3', 'S-Log3']]],
  ['佳能 Canon', [['clog', 'Canon Log', 'C-Log', 'Canon Log 1'],
    ['clog2', 'Canon Log 2', 'C-Log2'], ['clog3', 'Canon Log 3', 'C-Log3']]],
  ['尼康 Nikon', [['nlog', 'N-Log'], ['log3g10', 'Log3G10', 'RED Log3G10']]],
  ['富士 FUJIFILM', [['flog', 'F-Log'], ['flog2', 'F-Log2'], ['flog2c', 'F-Log2C']]],
  ['松下 LUMIX', [['vlog', 'V-Log'], ['vlogl', 'V-Log L']]],
  ['GoPro', [['gplog', 'GP-Log']]],
  ['Apple', [['applelog', 'Apple Log'], ['applelog2', 'Apple Log 2']]],
]

const captions = new Map()
const aliases = new Map()

function profileKey(text) {
  return text.normalize('NFKC').trim().toUpperCase().replace(/[\s_\-‐‑–—]/g, '')
}

for (const [group, entries] of logGroups) {
  const maker = group.split(' ').pop()
  for (const [id, name, ...spellings] of entries) {
    captions.set(id, name)
    for (const form of [name, ...spellings]) {
      aliases.set(profileKey(form), name)
      aliases.set(profileKey(maker + ' ' + form), name)
    }
  }
}
aliases.set('PANASONICVLOG', 'V-Log')
aliases.set('PANASONICVLOGL', 'V-Log L')

const metadataField = /^(?:[\w-]+:)?(?:ColorMode|ColorProfile|ColorProfileName|CameraProfile|VideoColorMode|DJIColorMode|Gamma|LogGamma|GammaCurve|VideoGamma|CaptureGamma|PictureProfile|ToneMode|TransferFunction|TransferCharacteristics)$/i

function profileValues(value) {
  if (Array.isArray(value)) return value.flatMap(profileValues)
  if (typeof value !== 'string') return []
  const direct = aliases.get(profileKey(value))
  if (direct) return [direct]
  return value.split(/[\/|;]/).map(part => aliases.get(profileKey(part))).filter(Boolean)
}

export function recordedLog(...groups) {
  const found = new Set()
  for (const group of groups) {
    for (const [key, tag] of Object.entries(group ?? {})) {
      if (!metadataField.test(key)) continue
      for (const name of profileValues(tag?.value ?? tag)) found.add(name)
      for (const name of profileValues(tag?.description)) found.add(name)
    }
  }
  return found.size === 1 ? found.values().next().value : ''
}

export function photoColorProfile(tags, mode = 'auto') {
  if (mode === 'auto') return tags.RecordedColorProfile?.value || ''
  return captions.get(mode) || ''
}
