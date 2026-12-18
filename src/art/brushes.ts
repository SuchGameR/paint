export interface BrushConfig {
  size: number
  hardness: number
  opacity: number
  flow: number
  stabilizer: number
}

export interface BrushPreset {
  id: string
  name: string
  custom?: boolean
  config: BrushConfig
}

export const BRUSH_PRESETS: BrushPreset[] = [
  { id: 'pen', name: 'ペン', config: { size: 8, hardness: 0.85, opacity: 1, flow: 1, stabilizer: 0.35 } },
  { id: 'pencil', name: '鉛筆', config: { size: 4, hardness: 0.55, opacity: 0.9, flow: 0.8, stabilizer: 0.2 } },
  { id: 'marker', name: 'マーカー', config: { size: 22, hardness: 0.95, opacity: 0.85, flow: 1, stabilizer: 0.3 } },
  { id: 'watercolor', name: '水彩', config: { size: 36, hardness: 0.15, opacity: 0.45, flow: 0.55, stabilizer: 0.5 } },
  { id: 'airbrush', name: 'エアブラシ', config: { size: 64, hardness: 0, opacity: 0.3, flow: 0.35, stabilizer: 0.4 } },
  { id: 'highlighter', name: 'ハイライター', config: { size: 30, hardness: 0.45, opacity: 0.35, flow: 0.9, stabilizer: 0.2 } },
  { id: 'charcoal', name: '木炭', config: { size: 18, hardness: 0.35, opacity: 0.8, flow: 0.7, stabilizer: 0.15 } },
  { id: 'crayon', name: 'クレヨン', config: { size: 16, hardness: 0.5, opacity: 0.85, flow: 0.75, stabilizer: 0.25 } },
  { id: 'oil', name: '油彩', config: { size: 28, hardness: 0.7, opacity: 0.95, flow: 0.9, stabilizer: 0.45 } },
  { id: 'spray', name: 'スプレー', config: { size: 48, hardness: 0.1, opacity: 0.5, flow: 0.4, stabilizer: 0.3 } },
  { id: 'dot', name: 'ドット', config: { size: 12, hardness: 1, opacity: 1, flow: 1, stabilizer: 0.6 } },
]

const STORAGE_KEY = 'vp-custom-brushes'

interface StoredBrush {
  name?: string
  author?: string
  config?: Partial<BrushConfig>
}

export function loadStoredBrushes(): StoredBrush[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    return Array.isArray(parsed) ? (parsed as StoredBrush[]) : []
  } catch {
    return []
  }
}

export function saveStoredBrushes(brushes: StoredBrush[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(brushes.slice(0, 40)))
  } catch {
    // storage unavailable
  }
}

export function addStoredBrush(brush: StoredBrush) {
  const list = loadStoredBrushes()
  list.unshift(brush)
  saveStoredBrushes(list)
}

export function importBrushes(brushes: StoredBrush[]) {
  const list = loadStoredBrushes()
  const names = new Set(list.map((b) => b.name))
  for (const brush of brushes) {
    if (!brush || !brush.name || names.has(brush.name)) continue
    list.push(brush)
    names.add(brush.name)
  }
  saveStoredBrushes(list)
}

const CONFIG_KEYS: (keyof BrushConfig)[] = ['size', 'hardness', 'opacity', 'flow', 'stabilizer']

export function customBrushPresets(): BrushPreset[] {
  return loadStoredBrushes().map((brush, index) => {
    const base = { ...BRUSH_PRESETS[0].config }
    for (const key of CONFIG_KEYS) {
      const value = brush.config?.[key]
      if (typeof value === 'number' && Number.isFinite(value)) base[key] = value
    }
    return {
      id: `custom-${index}`,
      name: brush.name || `カスタム ${index + 1}`,
      custom: true,
      config: base,
    }
  })
}

export function normalizeBrushConfig(config: Partial<BrushConfig> | undefined): BrushConfig {
  const base = { ...BRUSH_PRESETS[0].config }
  if (!config) return base
  for (const key of CONFIG_KEYS) {
    const value = config[key]
    if (typeof value === 'number' && Number.isFinite(value)) base[key] = value
  }
  return base
}
