// Keep the setting keys used by saved preferences and presets.
export const telemetryFields = [
  { setting: 'dji-altitude', key: 'RecordedAltitude', xmp: 'AbsoluteAltitude', label: '海拔', unit: ' m', limit: 100_000 },
  { setting: 'dji-relative-height', key: 'RecordedRelativeHeight', xmp: 'RelativeAltitude', label: '相对高度', unit: ' m', limit: 100_000 },
  { setting: 'dji-horizon-roll', key: 'RecordedHorizonRoll', xmp: 'GimbalRollDegree', label: '云台横滚', unit: '°', limit: 360 },
  { setting: 'dji-gimbal-pitch', key: 'RecordedGimbalPitch', xmp: 'GimbalPitchDegree', label: '云台俯仰', unit: '°', limit: 360 },
  { setting: 'dji-aircraft-roll', key: 'RecordedAircraftRoll', xmp: 'FlightRollDegree', label: '机身横滚', unit: '°', limit: 360 },
]

function numeric(value, bound) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined
  const number = Number(value)
  return Number.isFinite(number) && Math.abs(number) <= bound ? number : undefined
}

function xmpNumber(xmp, key, bound) {
  const tag = xmp?.[key] ?? xmp?.['drone-dji:' + key]
  return numeric(tag?.value, bound) ?? numeric(tag?.description, bound)
}

function reading(value, label, unit) {
  const rounded = Math.round(value * 10) / 10
  return { value: rounded, description: label + ' ' + rounded.toFixed(1) + unit }
}

export function readTelemetry(tags, xmp, gps) {
  const make = tags.Make?.description ?? ''
  const model = tags.Model?.description ?? ''
  const gpsHeight = numeric(gps?.Altitude, 100_000)
  if (!/\b(?:DJI|OSMO)\b/i.test(make + ' ' + model)) {
    return gpsHeight === undefined ? {} : { RecordedAltitude: reading(gpsHeight, 'GPS 海拔', ' m') }
  }

  const measurements = telemetryFields.map(field => ({ ...field, value: xmpNumber(xmp, field.xmp, field.limit) }))
  const lat = numeric(gps?.Latitude, 90)
  const lon = numeric(gps?.Longitude, 180)
  const validPosition = lat !== undefined && lon !== undefined && (lat !== 0 || lon !== 0)

  // Some Osmo stills contain a complete block of zero-height and zero-attitude
  // placeholders. A valid position or a nonzero measurement distinguishes
  // those from a real level horizon or a relative height of zero.
  const recorded = [...measurements.map(({ value }) => value),
    xmpNumber(xmp, 'GimbalYawDegree', 360), xmpNumber(xmp, 'FlightPitchDegree', 360),
    xmpNumber(xmp, 'FlightYawDegree', 360)]
  if (!validPosition && !recorded.some(value => value !== undefined && value !== 0)) return {}

  return Object.fromEntries(measurements.flatMap(({ key, label, unit, value }) => {
    if (key === 'RecordedAltitude') {
      label = value === undefined ? 'GPS 海拔' : '绝对高度'
      value ??= validPosition ? gpsHeight : undefined
    }
    return value === undefined ? [] : [[key, reading(value, label, unit)]]
  }))
}

export function telemetryWatermarkRows(tags, settings, overrides) {
  if (!settings) return []
  const lines = telemetryFields.filter(({ setting }) => settings[setting]).map(({ setting, key, label, unit }) => {
    const manual = overrides?.[setting]
    return manual === undefined ? tags[key]?.description : reading(manual, label, unit).description
  }).filter(Boolean)
  return [lines.slice(0, 3).join('  ·  '), lines.slice(3).join('  ·  ')].filter(Boolean)
}
