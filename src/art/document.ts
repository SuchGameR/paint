import { HistoryStack } from './history'
import {
  INFINITE_SURFACE_SIZE,
  type BlendMode,
  type CanvasBackground,
  type CanvasSettings,
  type DocumentMode,
  type Layer,
  type LayerInfo,
  type LayerPatch,
  type Rect,
} from './types'
import { clampRect } from './util'

let layerSequence = 0

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

function requireContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context is not available')
  return ctx
}

function makeLayer(name: string, width: number, height: number): Layer {
  const canvas = createCanvas(width, height)
  return {
    id: `layer-${++layerSequence}`,
    name,
    visible: true,
    opacity: 1,
    blend: 'source-over',
    canvas,
    ctx: requireContext(canvas),
    offsetX: 0,
    offsetY: 0,
  }
}

function unionRect(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  const right = Math.max(a.x + a.w, b.x + b.w)
  const bottom = Math.max(a.y + a.h, b.y + b.h)
  return { x, y, w: right - x, h: bottom - y }
}

interface TileEntry {
  x: number
  y: number
  w: number
  h: number
  before: ImageData
}

export class TileSnapshot {
  private tiles = new Map<string, TileEntry>()

  constructor(private readonly tileSize = 512) {}

  capture(layer: Layer, rect: Rect) {
    const size = this.tileSize
    const maxW = layer.canvas.width
    const maxH = layer.canvas.height
    const startX = Math.max(0, Math.floor(rect.x / size) * size)
    const startY = Math.max(0, Math.floor(rect.y / size) * size)
    const endX = Math.min(maxW, Math.ceil((rect.x + rect.w) / size) * size)
    const endY = Math.min(maxH, Math.ceil((rect.y + rect.h) / size) * size)

    for (let ty = startY; ty < endY; ty += size) {
      for (let tx = startX; tx < endX; tx += size) {
        const w = Math.min(size, maxW - tx)
        const h = Math.min(size, maxH - ty)
        if (w <= 0 || h <= 0) continue
        const key = `${tx},${ty}`
        if (this.tiles.has(key)) continue
        const before = layer.ctx.getImageData(tx, ty, w, h)
        this.tiles.set(key, { x: tx, y: ty, w, h, before })
      }
    }
  }

  get empty() {
    return this.tiles.size === 0
  }

  entries(): TileEntry[] {
    return Array.from(this.tiles.values())
  }
}

interface SerializedLayer {
  id?: string
  name: string
  visible: boolean
  opacity: number
  blend: BlendMode
  offsetX: number
  offsetY: number
  data: string
}

export interface SerializedDocument {
  app: 'VersePaint'
  version: 1
  mode?: DocumentMode
  width: number
  height: number
  background: CanvasBackground
  activeId: string
  layers: SerializedLayer[]
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('画像を読み込めませんでした'))
    image.src = src
  })
}

export class PaintDocument {
  readonly width: number
  readonly height: number
  readonly background: CanvasBackground
  readonly mode: DocumentMode
  readonly history = new HistoryStack(60)
  readonly composite: HTMLCanvasElement
  private readonly compositeCtx: CanvasRenderingContext2D
  private readonly thumbs = new Map<string, string>()

  layers: Layer[] = []
  activeId = ''
  private fullDirty = true
  private dirtyRect: Rect | null = null

  constructor(settings: CanvasSettings) {
    this.mode = settings.mode === 'infinite' ? 'infinite' : 'finite'
    if (this.mode === 'infinite') {
      this.width = INFINITE_SURFACE_SIZE
      this.height = INFINITE_SURFACE_SIZE
      this.background = 'transparent'
    } else {
      this.width = Math.max(16, Math.min(8192, Math.round(settings.width)))
      this.height = Math.max(16, Math.min(8192, Math.round(settings.height)))
      this.background = settings.background
    }
    this.composite = createCanvas(this.width, this.height)
    this.compositeCtx = requireContext(this.composite)

    const layer = makeLayer(this.mode === 'infinite' ? 'レイヤー 1' : 'レイヤー 1', this.width, this.height)
    this.layers.push(layer)
    this.activeId = layer.id
  }

  get dirty() {
    return this.fullDirty || this.dirtyRect !== null
  }

  get activeLayer(): Layer | undefined {
    return this.layers.find((layer) => layer.id === this.activeId)
  }

  get activeLayerIndex() {
    return this.layers.findIndex((layer) => layer.id === this.activeId)
  }

  get fileStamp() {
    const now = new Date()
    const pad = (v: number) => String(v).padStart(2, '0')
    return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(
      now.getHours()
    )}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  }

  markDirty(rect?: Rect) {
    if (!rect) {
      this.fullDirty = true
      this.dirtyRect = null
      return
    }
    if (this.fullDirty) return
    const clamped = clampRect(rect, this.width, this.height)
    if (!clamped) return
    this.dirtyRect = this.dirtyRect ? unionRect(this.dirtyRect, clamped) : clamped
  }

  markLayerChanged(layer: Layer, rect?: Rect) {
    this.thumbs.delete(layer.id)
    this.markDirty(rect)
  }

  private structural(label: string, mutate: () => void) {
    const beforeLayers = this.layers.slice()
    const beforeActive = this.activeId
    mutate()
    const afterLayers = this.layers.slice()
    const afterActive = this.activeId
    this.history.push({
      label,
      undo: () => {
        this.layers = beforeLayers.slice()
        this.activeId = beforeActive
        this.markDirty()
      },
      redo: () => {
        this.layers = afterLayers.slice()
        this.activeId = afterActive
        this.markDirty()
      },
    })
    this.markDirty()
  }

  private redrawRegion(region: Rect) {
    const ctx = this.compositeCtx
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(region.x, region.y, region.w, region.h)
    if (this.background === 'white') {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(region.x, region.y, region.w, region.h)
    }
    for (const layer of this.layers) {
      if (!layer.visible || layer.opacity <= 0) continue
      ctx.globalAlpha = layer.opacity
      ctx.globalCompositeOperation = layer.blend
      ctx.drawImage(
        layer.canvas,
        region.x - layer.offsetX,
        region.y - layer.offsetY,
        region.w,
        region.h,
        region.x,
        region.y,
        region.w,
        region.h
      )
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  recompose() {
    if (this.fullDirty) {
      this.fullDirty = false
      this.dirtyRect = null
      this.redrawRegion({ x: 0, y: 0, w: this.width, h: this.height })
      return
    }
    if (this.dirtyRect) {
      const region = this.dirtyRect
      this.dirtyRect = null
      this.redrawRegion(region)
    }
  }

  layerThumb(layer: Layer): string {
    const cached = this.thumbs.get(layer.id)
    if (cached) return cached

    const size = 52
    const canvas = createCanvas(size, size)
    const ctx = requireContext(canvas)
    const scale = Math.min(size / this.width, size / this.height)
    const dw = this.width * scale
    const dh = this.height * scale
    const dx = (size - dw) / 2
    const dy = (size - dh) / 2

    const cell = 4
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        ctx.fillStyle = (x / cell + y / cell) % 2 === 0 ? '#d4d4d4' : '#b0b0b0'
        ctx.fillRect(x, y, cell, cell)
      }
    }

    ctx.save()
    ctx.beginPath()
    ctx.rect(dx, dy, dw, dh)
    ctx.clip()
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(dx, dy, dw, dh)
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(
      layer.canvas,
      dx + layer.offsetX * scale,
      dy + layer.offsetY * scale,
      layer.canvas.width * scale,
      layer.canvas.height * scale
    )
    ctx.restore()

    const url = canvas.toDataURL()
    this.thumbs.set(layer.id, url)
    return url
  }

  layerInfos(): LayerInfo[] {
    return this.layers
      .slice()
      .reverse()
      .map((layer) => ({
        id: layer.id,
        name: layer.name,
        visible: layer.visible,
        opacity: layer.opacity,
        blend: layer.blend,
        thumb: this.layerThumb(layer),
      }))
  }

  selectLayer(id: string) {
    if (this.layers.some((layer) => layer.id === id)) {
      this.activeId = id
    }
  }

  addLayer(): Layer {
    const layer = makeLayer(`レイヤー ${this.layers.length + 1}`, this.width, this.height)
    this.structural('レイヤーを追加', () => {
      const index = this.layers.findIndex((item) => item.id === this.activeId)
      const insertAt = index >= 0 ? index + 1 : this.layers.length
      this.layers.splice(insertAt, 0, layer)
      this.activeId = layer.id
    })
    return layer
  }

  duplicateLayer(id = this.activeId): Layer | null {
    const source = this.layers.find((layer) => layer.id === id)
    if (!source) return null
    const copy = makeLayer(`${source.name} のコピー`, this.width, this.height)
    copy.visible = source.visible
    copy.opacity = source.opacity
    copy.blend = source.blend
    copy.offsetX = source.offsetX
    copy.offsetY = source.offsetY
    copy.ctx.drawImage(source.canvas, 0, 0)
    this.structural('レイヤーを複製', () => {
      const index = this.layers.indexOf(source)
      this.layers.splice(index + 1, 0, copy)
      this.activeId = copy.id
    })
    return copy
  }

  deleteLayer(id = this.activeId): boolean {
    if (this.layers.length <= 1) return false
    const index = this.layers.findIndex((layer) => layer.id === id)
    if (index < 0) return false
    this.structural('レイヤーを削除', () => {
      this.layers.splice(index, 1)
      const next = this.layers[Math.min(index, this.layers.length - 1)]
      this.activeId = next ? next.id : ''
    })
    return true
  }

  reorderLayer(id: string, direction: 1 | -1): boolean {
    const index = this.layers.findIndex((layer) => layer.id === id)
    if (index < 0) return false
    const target = index + direction
    if (target < 0 || target >= this.layers.length) return false
    this.structural('レイヤー順序を変更', () => {
      const [layer] = this.layers.splice(index, 1)
      this.layers.splice(target, 0, layer)
      this.activeId = layer.id
    })
    return true
  }

  mergeDown(id = this.activeId): boolean {
    const index = this.layers.findIndex((layer) => layer.id === id)
    if (index <= 0) return false
    const upper = this.layers[index]
    const lower = this.layers[index - 1]
    const merged = makeLayer(`${lower.name} + ${upper.name}`, this.width, this.height)
    merged.visible = lower.visible || upper.visible
    merged.ctx.globalAlpha = lower.opacity
    merged.ctx.globalCompositeOperation = lower.blend
    merged.ctx.drawImage(lower.canvas, lower.offsetX, lower.offsetY)
    merged.ctx.globalAlpha = upper.opacity
    merged.ctx.globalCompositeOperation = upper.blend
    merged.ctx.drawImage(upper.canvas, upper.offsetX, upper.offsetY)
    merged.ctx.globalAlpha = 1
    merged.ctx.globalCompositeOperation = 'source-over'
    this.structural('下のレイヤーと結合', () => {
      this.layers.splice(index - 1, 2, merged)
      this.activeId = merged.id
    })
    return true
  }

  clearLayer(id = this.activeId) {
    const layer = this.layers.find((item) => item.id === id)
    if (!layer) return
    const snapshot = new TileSnapshot()
    snapshot.capture(layer, { x: 0, y: 0, w: this.width, h: this.height })
    layer.ctx.clearRect(0, 0, this.width, this.height)
    this.commitSnapshot(layer, snapshot, 'レイヤーをクリア')
  }

  setLayerVisible(id: string, visible: boolean) {
    const layer = this.layers.find((item) => item.id === id)
    if (!layer) return
    layer.visible = visible
    this.markDirty()
  }

  setLayerOpacity(id: string, opacity: number) {
    const layer = this.layers.find((item) => item.id === id)
    if (!layer) return
    layer.opacity = Math.max(0, Math.min(1, opacity))
    this.markDirty()
  }

  setLayerBlend(id: string, blend: BlendMode) {
    const layer = this.layers.find((item) => item.id === id)
    if (!layer) return
    layer.blend = blend
    this.markDirty()
  }

  renameLayer(id: string, name: string) {
    const layer = this.layers.find((item) => item.id === id)
    if (!layer) return
    const trimmed = name.trim()
    if (!trimmed) return
    layer.name = trimmed
  }

  setLayerOffset(id: string, x: number, y: number) {
    const layer = this.layers.find((item) => item.id === id)
    if (!layer) return
    layer.offsetX = x
    layer.offsetY = y
    this.markDirty()
  }

  setLayerOffsetByIndex(index: number, x: number, y: number) {
    const layer = this.layers[index]
    if (!layer) return
    layer.offsetX = x
    layer.offsetY = y
    this.markDirty()
  }

  commitOffset(layer: Layer, fromX: number, fromY: number, toX: number, toY: number) {
    if (fromX === toX && fromY === toY) return
    this.history.push({
      label: 'レイヤーを移動',
      undo: () => {
        layer.offsetX = fromX
        layer.offsetY = fromY
        this.markLayerChanged(layer)
      },
      redo: () => {
        layer.offsetX = toX
        layer.offsetY = toY
        this.markLayerChanged(layer)
      },
    })
    this.markLayerChanged(layer)
  }

  commitSnapshot(layer: Layer, snapshot: TileSnapshot, label: string) {
    const items = snapshot.entries()
    if (items.length === 0) return
    const afters = items.map((tile) => layer.ctx.getImageData(tile.x, tile.y, tile.w, tile.h))
    let union: Rect = { x: items[0].x, y: items[0].y, w: items[0].w, h: items[0].h }
    for (const tile of items) {
      union = unionRect(union, { x: tile.x, y: tile.y, w: tile.w, h: tile.h })
    }
    this.history.push({
      label,
      undo: () => {
        items.forEach((tile) => layer.ctx.putImageData(tile.before, tile.x, tile.y))
        this.markLayerChanged(layer, union)
      },
      redo: () => {
        items.forEach((tile, i) => layer.ctx.putImageData(afters[i], tile.x, tile.y))
        this.markLayerChanged(layer, union)
      },
    })
    this.markLayerChanged(layer, union)
  }

  createPatch(layer: Layer, rect: Rect): LayerPatch | null {
    const clamped = clampRect(rect, this.width, this.height)
    if (!clamped) return null
    const index = this.layers.indexOf(layer)
    if (index < 0) return null
    const temp = createCanvas(clamped.w, clamped.h)
    const tctx = requireContext(temp)
    tctx.drawImage(
      layer.canvas,
      clamped.x,
      clamped.y,
      clamped.w,
      clamped.h,
      0,
      0,
      clamped.w,
      clamped.h
    )
    return { layerIndex: index, x: clamped.x, y: clamped.y, data: temp.toDataURL('image/png') }
  }

  async applyPatch(patch: LayerPatch) {
    const layer = this.layers[patch.layerIndex]
    if (!layer) return
    const image = await loadImage(patch.data)
    layer.ctx.drawImage(image, patch.x, patch.y)
    this.markLayerChanged(layer, { x: patch.x, y: patch.y, w: image.width, h: image.height })
  }

  serialize(): string {
    const payload: SerializedDocument = {
      app: 'VersePaint',
      version: 1,
      mode: this.mode,
      width: this.width,
      height: this.height,
      background: this.background,
      activeId: this.activeId,
      layers: this.layers.map((layer) => ({
        id: layer.id,
        name: layer.name,
        visible: layer.visible,
        opacity: layer.opacity,
        blend: layer.blend,
        offsetX: layer.offsetX,
        offsetY: layer.offsetY,
        data: layer.canvas.toDataURL('image/png'),
      })),
    }
    return JSON.stringify(payload)
  }

  async exportPNG(): Promise<Blob> {
    this.recompose()
    return new Promise((resolve, reject) => {
      this.composite.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('PNG の生成に失敗しました'))
      }, 'image/png')
    })
  }

  static async fromJSON(json: string): Promise<PaintDocument> {
    const data = JSON.parse(json) as Partial<SerializedDocument>
    if (data.app !== 'VersePaint' || !Array.isArray(data.layers)) {
      throw new Error('VersePaint のプロジェクトファイルではありません')
    }
    const mode: DocumentMode = data.mode === 'infinite' ? 'infinite' : 'finite'
    const doc = new PaintDocument({
      mode,
      width: Number(data.width) || 1920,
      height: Number(data.height) || 1080,
      background: data.background === 'transparent' ? 'transparent' : 'white',
    })
    doc.layers = []
    let activeLayer: Layer | null = null
    for (const entry of data.layers as SerializedLayer[]) {
      const layer = makeLayer(entry.name || 'レイヤー', doc.width, doc.height)
      layer.visible = entry.visible !== false
      layer.opacity =
        typeof entry.opacity === 'number' ? Math.max(0, Math.min(1, entry.opacity)) : 1
      layer.blend = entry.blend || 'source-over'
      layer.offsetX = Number(entry.offsetX) || 0
      layer.offsetY = Number(entry.offsetY) || 0
      if (entry.data) {
        try {
          const image = await loadImage(entry.data)
          layer.ctx.drawImage(image, 0, 0)
        } catch {
          // keep the layer empty when its image data is broken
        }
      }
      doc.layers.push(layer)
      if (entry.id && entry.id === data.activeId) activeLayer = layer
    }
    if (doc.layers.length === 0) {
      const layer = makeLayer('レイヤー 1', doc.width, doc.height)
      doc.layers.push(layer)
    }
    doc.activeId = activeLayer
      ? activeLayer.id
      : doc.layers[doc.layers.length - 1].id
    doc.history.clear()
    doc.markDirty()
    return doc
  }
}
