import { stamp } from './brush'
import { HistoryStack } from './history'
import {
  CHUNK_SIZE,
  type BlendMode,
  type CanvasBackground,
  type CanvasSettings,
  type Chunk,
  type DocumentMode,
  type Layer,
  type LayerInfo,
  type LayerKind,
  type LayerPatch,
  type Rect,
  type VectorKind,
  type VectorObject,
} from './types'
import {
  clamp,
  cloneCanvas,
  floodFill,
  unionRect,
} from './util'
import {
  cloneVectors,
  drawVectorLayer,
  vectorsBounds,
} from './vector'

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

export function chunkKey(cx: number, cy: number) {
  return `${cx},${cy}`
}

function makeChunk(cx: number, cy: number, source?: HTMLCanvasElement): Chunk {
  const canvas = createCanvas(CHUNK_SIZE, CHUNK_SIZE)
  const ctx = requireContext(canvas)
  if (source) ctx.drawImage(source, 0, 0)
  return { cx, cy, canvas, ctx }
}

function makeLayer(name: string, kind: LayerKind = 'raster'): Layer {
  return {
    id: `layer-${++layerSequence}`,
    name,
    kind,
    visible: true,
    locked: false,
    opacity: 1,
    blend: 'source-over',
    chunks: new Map(),
    vectors: [],
    offsetX: 0,
    offsetY: 0,
  }
}

function unionNullable(a: Rect | null, b: Rect): Rect {
  return a ? unionRect(a, b) : b
}

interface ChunkRecord {
  cx: number
  cy: number
  before: HTMLCanvasElement | null
}

export class ChunkSnapshot {
  private records = new Map<string, ChunkRecord>()

  constructor(readonly layer: Layer) {}

  get empty() {
    return this.records.size === 0
  }

  has(cx: number, cy: number) {
    return this.records.has(chunkKey(cx, cy))
  }

  capture(cx: number, cy: number) {
    const key = chunkKey(cx, cy)
    if (this.records.has(key)) return
    const chunk = this.layer.chunks.get(key)
    this.records.set(key, {
      cx,
      cy,
      before: chunk ? cloneCanvas(chunk.canvas) : null,
    })
  }

  captureRange(cx0: number, cy0: number, cx1: number, cy1: number) {
    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cx = cx0; cx <= cx1; cx += 1) {
        this.capture(cx, cy)
      }
    }
  }

  setBefore(cx: number, cy: number, before: HTMLCanvasElement | null) {
    this.records.set(chunkKey(cx, cy), { cx, cy, before })
  }

  captureAll() {
    for (const chunk of this.layer.chunks.values()) {
      this.capture(chunk.cx, chunk.cy)
    }
  }

  entries(): ChunkRecord[] {
    return Array.from(this.records.values())
  }
}

interface SerializedLayer {
  id?: string
  name: string
  kind?: LayerKind
  visible: boolean
  locked?: boolean
  opacity: number
  blend: BlendMode
  offsetX: number
  offsetY: number
  vectors?: VectorObject[]
  x?: number
  y?: number
  w?: number
  h?: number
  data: string
}

export interface SerializedDocument {
  app: 'VersePaint'
  version: 2 | 3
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

const VECTOR_KINDS: VectorKind[] = [
  'line',
  'arrow',
  'rect',
  'roundrect',
  'ellipse',
  'triangle',
  'star',
  'diamond',
  'pentagon',
  'path',
  'text',
]

export function normalizeVector(raw: Partial<VectorObject>): VectorObject {
  const kind = VECTOR_KINDS.includes(raw.kind as VectorKind) ? (raw.kind as VectorKind) : 'rect'
  const num = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `vec-${Math.random().toString(36).slice(2, 9)}`,
    kind,
    x: num(raw.x, 0),
    y: num(raw.y, 0),
    w: Math.max(1, num(raw.w, 1)),
    h: Math.max(1, num(raw.h, 1)),
    rotation: num(raw.rotation, 0),
    flipX: Boolean(raw.flipX),
    flipY: Boolean(raw.flipY),
    stroke: typeof raw.stroke === 'string' ? raw.stroke : '#171717',
    fill: typeof raw.fill === 'string' && raw.fill ? raw.fill : null,
    strokeWidth: Math.max(0, num(raw.strokeWidth, 2)),
    opacity: Math.max(0, Math.min(1, num(raw.opacity, 1))),
    closed: Boolean(raw.closed),
    points: Array.isArray(raw.points)
      ? raw.points.map((p) => ({ x: num(p?.x, 0), y: num(p?.y, 0) }))
      : undefined,
    text: typeof raw.text === 'string' ? raw.text : undefined,
    fontSize: typeof raw.fontSize === 'number' ? raw.fontSize : undefined,
  }
}

function chunkRect(cx: number, cy: number): Rect {
  return { x: cx * CHUNK_SIZE, y: cy * CHUNK_SIZE, w: CHUNK_SIZE, h: CHUNK_SIZE }
}

export class PaintDocument {
  readonly width: number
  readonly height: number
  readonly background: CanvasBackground
  readonly mode: DocumentMode
  readonly history = new HistoryStack(60)
  private readonly thumbs = new Map<string, string>()

  layers: Layer[] = []
  activeId = ''
  revision = 0

  constructor(settings: CanvasSettings) {
    this.mode = settings.mode === 'infinite' ? 'infinite' : 'finite'
    if (this.mode === 'infinite') {
      this.width = 0
      this.height = 0
      this.background = 'transparent'
    } else {
      this.width = Math.max(16, Math.min(8192, Math.round(settings.width)))
      this.height = Math.max(16, Math.min(8192, Math.round(settings.height)))
      this.background = settings.background
    }

    const layer = makeLayer('レイヤー 1')
    this.layers.push(layer)
    this.activeId = layer.id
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

  private touch(layer?: Layer) {
    if (layer) this.thumbs.delete(layer.id)
    this.revision += 1
  }

  invalidate(layer?: Layer) {
    this.touch(layer)
  }

  restoreSnapshot(layer: Layer, snapshot: ChunkSnapshot) {
    for (const record of snapshot.entries()) {
      this.setChunkCanvas(layer, record.cx, record.cy, record.before)
    }
    this.touch(layer)
  }

  private chunkOverlapsDoc(cx: number, cy: number) {
    if (this.mode === 'infinite') return true
    const x0 = cx * CHUNK_SIZE
    const y0 = cy * CHUNK_SIZE
    return (
      x0 < this.width &&
      x0 + CHUNK_SIZE > 0 &&
      y0 < this.height &&
      y0 + CHUNK_SIZE > 0
    )
  }

  private chunkRangeForRect(rect: Rect) {
    return {
      cx0: Math.floor(rect.x / CHUNK_SIZE),
      cy0: Math.floor(rect.y / CHUNK_SIZE),
      cx1: Math.floor((rect.x + rect.w - 1) / CHUNK_SIZE),
      cy1: Math.floor((rect.y + rect.h - 1) / CHUNK_SIZE),
    }
  }

  private ensureChunk(layer: Layer, cx: number, cy: number): Chunk {
    const key = chunkKey(cx, cy)
    let chunk = layer.chunks.get(key)
    if (!chunk) {
      chunk = makeChunk(cx, cy)
      layer.chunks.set(key, chunk)
    }
    return chunk
  }

  clampLocalRect(rect: Rect): Rect | null {
    let x0 = Math.floor(rect.x)
    let y0 = Math.floor(rect.y)
    let x1 = Math.ceil(rect.x + rect.w)
    let y1 = Math.ceil(rect.y + rect.h)
    if (this.mode === 'finite') {
      x0 = Math.max(0, x0)
      y0 = Math.max(0, y0)
      x1 = Math.min(this.width, x1)
      y1 = Math.min(this.height, y1)
    }
    if (x1 <= x0 || y1 <= y0) return null
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
  }

  layerLocalBounds(layer: Layer): Rect | null {
    let bounds: Rect | null = null
    for (const chunk of layer.chunks.values()) {
      bounds = unionNullable(bounds, chunkRect(chunk.cx, chunk.cy))
    }
    const vectorRect = vectorsBounds(layer.vectors)
    if (vectorRect) bounds = unionNullable(bounds, vectorRect)
    return bounds
  }

  layerWorldBounds(layer: Layer): Rect | null {
    const local = this.layerLocalBounds(layer)
    if (!local) return null
    if (this.mode === 'finite') {
      const clipped = this.clampLocalRect(local)
      if (!clipped) return null
      return {
        x: clipped.x + layer.offsetX,
        y: clipped.y + layer.offsetY,
        w: clipped.w,
        h: clipped.h,
      }
    }
    return {
      x: local.x + layer.offsetX,
      y: local.y + layer.offsetY,
      w: local.w,
      h: local.h,
    }
  }

  contentWorldBounds(): Rect | null {
    let bounds: Rect | null = null
    for (const layer of this.layers) {
      if (!layer.visible || layer.opacity <= 0) continue
      const layerBounds = this.layerWorldBounds(layer)
      if (layerBounds) bounds = unionNullable(bounds, layerBounds)
    }
    return bounds
  }

  layerThumb(layer: Layer): string {
    const cached = this.thumbs.get(layer.id)
    if (cached) return cached

    const size = 52
    const canvas = createCanvas(size, size)
    const ctx = requireContext(canvas)
    const cell = 4
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        ctx.fillStyle = (x / cell + y / cell) % 2 === 0 ? '#d4d4d4' : '#b0b0b0'
        ctx.fillRect(x, y, cell, cell)
      }
    }

    const finite = this.mode === 'finite'
    const bounds: Rect | null = finite
      ? { x: 0, y: 0, w: this.width, h: this.height }
      : this.layerLocalBounds(layer)
    if (bounds) {
      const scale = Math.min(size / bounds.w, size / bounds.h)
      const dw = bounds.w * scale
      const dh = bounds.h * scale
      const dx = (size - dw) / 2
      const dy = (size - dh) / 2
      const baseX = finite ? 0 : bounds.x + layer.offsetX
      const baseY = finite ? 0 : bounds.y + layer.offsetY

      ctx.save()
      ctx.beginPath()
      ctx.rect(dx, dy, dw, dh)
      ctx.clip()
      if (this.background === 'white') {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(dx, dy, dw, dh)
      }
      ctx.imageSmoothingEnabled = true
      for (const chunk of layer.chunks.values()) {
        const wx = chunk.cx * CHUNK_SIZE + layer.offsetX
        const wy = chunk.cy * CHUNK_SIZE + layer.offsetY
        ctx.drawImage(
          chunk.canvas,
          dx + (wx - baseX) * scale,
          dy + (wy - baseY) * scale,
          CHUNK_SIZE * scale,
          CHUNK_SIZE * scale
        )
      }
      if (layer.vectors.length > 0) {
        ctx.save()
        ctx.globalAlpha = layer.opacity
        ctx.translate(dx + (layer.offsetX - baseX) * scale, dy + (layer.offsetY - baseY) * scale)
        ctx.scale(scale, scale)
        drawVectorLayer(ctx, layer)
        ctx.restore()
      }
      ctx.restore()
    }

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
        kind: layer.kind,
        visible: layer.visible,
        locked: layer.locked,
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
        this.touch()
      },
      redo: () => {
        this.layers = afterLayers.slice()
        this.activeId = afterActive
        this.touch()
      },
    })
    this.touch()
  }

  addLayer(kind: LayerKind = 'raster', name?: string): Layer {
    const layer = makeLayer(name || `${kind === 'vector' ? 'ベクター' : 'レイヤー'} ${this.layers.length + 1}`, kind)
    this.structural(kind === 'vector' ? 'ベクターレイヤーを追加' : 'レイヤーを追加', () => {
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
    const copy = makeLayer(`${source.name} のコピー`, source.kind)
    copy.visible = source.visible
    copy.locked = source.locked
    copy.opacity = source.opacity
    copy.blend = source.blend
    copy.offsetX = source.offsetX
    copy.offsetY = source.offsetY
    copy.vectors = cloneVectors(source.vectors)
    for (const chunk of source.chunks.values()) {
      const cloned = makeChunk(chunk.cx, chunk.cy, chunk.canvas)
      copy.chunks.set(chunkKey(chunk.cx, chunk.cy), cloned)
    }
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
    const merged = makeLayer(`${lower.name} + ${upper.name}`)
    merged.visible = lower.visible || upper.visible
    const paintLayer = (layer: Layer) => {
      for (const chunk of layer.chunks.values()) {
        const wx = chunk.cx * CHUNK_SIZE + layer.offsetX
        const wy = chunk.cy * CHUNK_SIZE + layer.offsetY
        this.drawOnLayer(
          merged,
          { x: wx, y: wy, w: CHUNK_SIZE, h: CHUNK_SIZE },
          null,
          (ctx) => {
            ctx.globalAlpha = layer.opacity
            ctx.globalCompositeOperation = layer.blend
            ctx.drawImage(chunk.canvas, wx, wy)
          }
        )
      }
      const vb = vectorsBounds(layer.vectors)
      if (vb) {
        const wx = vb.x + layer.offsetX
        const wy = vb.y + layer.offsetY
        const pad = Math.ceil((layer.vectors.reduce((m, v) => Math.max(m, v.strokeWidth), 0)) || 0) + 4
        this.drawOnLayer(
          merged,
          { x: wx - pad, y: wy - pad, w: vb.w + pad * 2, h: vb.h + pad * 2 },
          null,
          (ctx) => {
            ctx.globalAlpha = layer.opacity
            ctx.globalCompositeOperation = layer.blend
            ctx.translate(layer.offsetX, layer.offsetY)
            drawVectorLayer(ctx, layer)
          }
        )
      }
    }
    paintLayer(lower)
    paintLayer(upper)
    this.structural('下のレイヤーと結合', () => {
      this.layers.splice(index - 1, 2, merged)
      this.activeId = merged.id
    })
    return true
  }

  clearLayer(id = this.activeId) {
    const layer = this.layers.find((item) => item.id === id)
    if (!layer) return
    if (layer.chunks.size > 0) {
      const snapshot = new ChunkSnapshot(layer)
      snapshot.captureAll()
      layer.chunks.clear()
      this.commitSnapshot(layer, snapshot, 'レイヤーをクリア')
    }
    if (layer.vectors.length > 0) {
      const before = cloneVectors(layer.vectors)
      layer.vectors = []
      this.commitVectors(layer, before, 'レイヤーをクリア')
    }
  }

  commitVectors(layer: Layer, before: VectorObject[], label: string) {
    const after = cloneVectors(layer.vectors)
    this.history.push({
      label,
      undo: () => {
        layer.vectors = cloneVectors(before)
        this.touch(layer)
      },
      redo: () => {
        layer.vectors = cloneVectors(after)
        this.touch(layer)
      },
    })
    this.touch(layer)
  }

  setLayerLocked(id: string, locked: boolean) {
    const layer = this.layers.find((item) => item.id === id)
    if (!layer) return
    layer.locked = locked
    this.touch(layer)
  }

  setLayerVisible(id: string, visible: boolean) {
    const layer = this.layers.find((item) => item.id === id)
    if (!layer) return
    layer.visible = visible
    this.touch()
  }

  setLayerOpacity(id: string, opacity: number) {
    const layer = this.layers.find((item) => item.id === id)
    if (!layer) return
    layer.opacity = Math.max(0, Math.min(1, opacity))
    this.touch()
  }

  setLayerBlend(id: string, blend: BlendMode) {
    const layer = this.layers.find((item) => item.id === id)
    if (!layer) return
    layer.blend = blend
    this.touch()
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
    this.touch()
  }

  setLayerOffsetByIndex(index: number, x: number, y: number) {
    const layer = this.layers[index]
    if (!layer) return
    layer.offsetX = x
    layer.offsetY = y
    this.touch(layer)
  }

  commitOffset(layer: Layer, fromX: number, fromY: number, toX: number, toY: number) {
    if (fromX === toX && fromY === toY) return
    this.history.push({
      label: 'レイヤーを移動',
      undo: () => {
        layer.offsetX = fromX
        layer.offsetY = fromY
        this.touch(layer)
      },
      redo: () => {
        layer.offsetX = toX
        layer.offsetY = toY
        this.touch(layer)
      },
    })
    this.touch(layer)
  }

  private setChunkCanvas(layer: Layer, cx: number, cy: number, data: HTMLCanvasElement | null) {
    const key = chunkKey(cx, cy)
    if (!data) {
      layer.chunks.delete(key)
      return
    }
    layer.chunks.set(key, makeChunk(cx, cy, data))
  }

  commitSnapshot(layer: Layer, snapshot: ChunkSnapshot, label: string) {
    const items = snapshot.entries()
    if (items.length === 0) return
    const entries = items.map((item) => {
      const chunk = layer.chunks.get(chunkKey(item.cx, item.cy))
      return {
        cx: item.cx,
        cy: item.cy,
        before: item.before,
        after: chunk ? cloneCanvas(chunk.canvas) : null,
      }
    })
    const apply = (state: 'before' | 'after') => {
      for (const entry of entries) {
        this.setChunkCanvas(layer, entry.cx, entry.cy, entry[state])
      }
      this.touch(layer)
    }
    this.history.push({
      label,
      undo: () => apply('before'),
      redo: () => apply('after'),
    })
    this.touch(layer)
  }

  drawOnLayer(
    layer: Layer,
    localRect: Rect,
    snapshot: ChunkSnapshot | null,
    draw: (ctx: CanvasRenderingContext2D) => void
  ) {
    const clamped = this.clampLocalRect(localRect)
    if (!clamped) return
    const { cx0, cy0, cx1, cy1 } = this.chunkRangeForRect(clamped)
    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cx = cx0; cx <= cx1; cx += 1) {
        if (this.mode === 'finite' && !this.chunkOverlapsDoc(cx, cy)) continue
        snapshot?.capture(cx, cy)
        const chunk = this.ensureChunk(layer, cx, cy)
        const ctx = chunk.ctx
        ctx.save()
        ctx.translate(-cx * CHUNK_SIZE, -cy * CHUNK_SIZE)
        draw(ctx)
        ctx.restore()
      }
    }
    this.touch(layer)
  }

  paintStamp(
    layer: Layer,
    worldX: number,
    worldY: number,
    radius: number,
    color: string,
    hardness: number,
    alpha: number,
    eraser: boolean,
    snapshot: ChunkSnapshot | null = null
  ) {
    const lx = worldX - layer.offsetX
    const ly = worldY - layer.offsetY
    const pad = radius + 3
    const cx0 = Math.floor((lx - pad) / CHUNK_SIZE)
    const cy0 = Math.floor((ly - pad) / CHUNK_SIZE)
    const cx1 = Math.floor((lx + pad) / CHUNK_SIZE)
    const cy1 = Math.floor((ly + pad) / CHUNK_SIZE)
    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cx = cx0; cx <= cx1; cx += 1) {
        if (this.mode === 'finite' && !this.chunkOverlapsDoc(cx, cy)) continue
        snapshot?.capture(cx, cy)
        const chunk = this.ensureChunk(layer, cx, cy)
        const ctx = chunk.ctx
        ctx.save()
        ctx.translate(-cx * CHUNK_SIZE, -cy * CHUNK_SIZE)
        stamp(ctx, lx, ly, radius, color, hardness, alpha, eraser)
        ctx.restore()
      }
    }
    this.touch(layer)
  }

  readLocalRegion(layer: Layer, rect: Rect): { canvas: HTMLCanvasElement; x: number; y: number; w: number; h: number } {
    const x = Math.floor(rect.x)
    const y = Math.floor(rect.y)
    const w = Math.max(1, Math.ceil(rect.x + rect.w) - x)
    const h = Math.max(1, Math.ceil(rect.y + rect.h) - y)
    const canvas = createCanvas(w, h)
    const ctx = requireContext(canvas)
    const { cx0, cy0, cx1, cy1 } = this.chunkRangeForRect({ x, y, w, h })
    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cx = cx0; cx <= cx1; cx += 1) {
        const chunk = layer.chunks.get(chunkKey(cx, cy))
        if (!chunk) continue
        const originX = cx * CHUNK_SIZE
        const originY = cy * CHUNK_SIZE
        const ix0 = Math.max(x, originX)
        const iy0 = Math.max(y, originY)
        const ix1 = Math.min(x + w, originX + CHUNK_SIZE)
        const iy1 = Math.min(y + h, originY + CHUNK_SIZE)
        if (ix1 <= ix0 || iy1 <= iy0) continue
        ctx.drawImage(
          chunk.canvas,
          ix0 - originX,
          iy0 - originY,
          ix1 - ix0,
          iy1 - iy0,
          ix0 - x,
          iy0 - y,
          ix1 - ix0,
          iy1 - iy0
        )
      }
    }
    return { canvas, x, y, w, h }
  }

  fillLayer(
    layer: Layer,
    localX: number,
    localY: number,
    color: { r: number; g: number; b: number; a: number },
    tolerance: number,
    bounds: Rect
  ): Rect | null {
    let region: Rect | null = {
      x: Math.floor(bounds.x),
      y: Math.floor(bounds.y),
      w: Math.ceil(bounds.w),
      h: Math.ceil(bounds.h),
    }
    if (this.mode === 'finite') {
      region = this.clampLocalRect(region)
      if (!region) return null
    } else if (!region || region.w <= 0 || region.h <= 0) {
      return null
    }
    const MAX_DIM = 4096
    if (region.w > MAX_DIM) {
      region.x = clamp(Math.round(localX - MAX_DIM / 2), region.x, region.x + region.w - MAX_DIM)
      region.w = MAX_DIM
    }
    if (region.h > MAX_DIM) {
      region.y = clamp(Math.round(localY - MAX_DIM / 2), region.y, region.y + region.h - MAX_DIM)
      region.h = MAX_DIM
    }
    const rx = Math.floor(localX)
    const ry = Math.floor(localY)
    if (rx < region.x || ry < region.y || rx >= region.x + region.w || ry >= region.y + region.h) {
      return null
    }

    const read = this.readLocalRegion(layer, region)
    const rctx = requireContext(read.canvas)
    const rect = floodFill(rctx, read.w, read.h, rx - read.x, ry - read.y, color, tolerance)
    if (!rect) return null

    const fillRect: Rect = {
      x: read.x + rect.x,
      y: read.y + rect.y,
      w: rect.w,
      h: rect.h,
    }
    const snapshot = new ChunkSnapshot(layer)
    const { cx0, cy0, cx1, cy1 } = this.chunkRangeForRect(fillRect)
    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cx = cx0; cx <= cx1; cx += 1) {
        if (this.mode === 'finite' && !this.chunkOverlapsDoc(cx, cy)) continue
        snapshot.capture(cx, cy)
        const chunk = this.ensureChunk(layer, cx, cy)
        const originX = cx * CHUNK_SIZE
        const originY = cy * CHUNK_SIZE
        const ix0 = Math.max(fillRect.x, originX)
        const iy0 = Math.max(fillRect.y, originY)
        const ix1 = Math.min(fillRect.x + fillRect.w, originX + CHUNK_SIZE)
        const iy1 = Math.min(fillRect.y + fillRect.h, originY + CHUNK_SIZE)
        if (ix1 <= ix0 || iy1 <= iy0) continue
        const ctx = chunk.ctx
        ctx.save()
        ctx.translate(-originX, -originY)
        ctx.clearRect(ix0, iy0, ix1 - ix0, iy1 - iy0)
        ctx.drawImage(
          read.canvas,
          ix0 - read.x,
          iy0 - read.y,
          ix1 - ix0,
          iy1 - iy0,
          ix0,
          iy0,
          ix1 - ix0,
          iy1 - iy0
        )
        ctx.restore()
      }
    }
    this.commitSnapshot(layer, snapshot, '塗りつぶし')
    return fillRect
  }

  sampleColor(worldX: number, worldY: number): { r: number; g: number; b: number; a: number } {
    const canvas = createCanvas(1, 1)
    const ctx = requireContext(canvas)
    if (this.background === 'white') {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, 1, 1)
    }
    const px = Math.floor(worldX)
    const py = Math.floor(worldY)
    for (const layer of this.layers) {
      if (!layer.visible || layer.opacity <= 0) continue
      const lx = px - layer.offsetX
      const ly = py - layer.offsetY
      const cx = Math.floor(lx / CHUNK_SIZE)
      const cy = Math.floor(ly / CHUNK_SIZE)
      const chunk = layer.chunks.get(chunkKey(cx, cy))
      if (chunk) {
        ctx.save()
        ctx.globalAlpha = layer.opacity
        ctx.globalCompositeOperation = layer.blend
        ctx.drawImage(
          chunk.canvas,
          lx - cx * CHUNK_SIZE,
          ly - cy * CHUNK_SIZE,
          1,
          1,
          0,
          0,
          1,
          1
        )
        ctx.restore()
      }
      if (layer.vectors.length > 0) {
        ctx.save()
        ctx.globalAlpha = layer.opacity
        ctx.globalCompositeOperation = layer.blend
        ctx.translate(-lx, -ly)
        drawVectorLayer(ctx, layer)
        ctx.restore()
      }
    }
    const data = ctx.getImageData(0, 0, 1, 1).data
    return { r: data[0], g: data[1], b: data[2], a: data[3] }
  }

  createPatch(layer: Layer, rect: Rect): LayerPatch | null {
    const index = this.layers.indexOf(layer)
    if (index < 0) return null
    let clamped: Rect | null = this.clampLocalRect(rect)
    if (this.mode === 'infinite') {
      if (!clamped || clamped.w <= 0 || clamped.h <= 0) return null
      const MAX_DIM = 2048
      if (clamped.w > MAX_DIM || clamped.h > MAX_DIM) return null
    }
    if (!clamped) return null
    const read = this.readLocalRegion(layer, clamped)
    return {
      layerIndex: index,
      x: read.x,
      y: read.y,
      w: read.w,
      h: read.h,
      data: read.canvas.toDataURL('image/png'),
    }
  }

  async applyPatch(patch: LayerPatch) {
    const layer = this.layers[patch.layerIndex]
    if (!layer) return
    const image = await loadImage(patch.data)
    const w = patch.w || image.width
    const h = patch.h || image.height
    const rect: Rect = { x: patch.x, y: patch.y, w, h }
    const { cx0, cy0, cx1, cy1 } = this.chunkRangeForRect(rect)
    for (let cy = cy0; cy <= cy1; cy += 1) {
      for (let cx = cx0; cx <= cx1; cx += 1) {
        if (this.mode === 'finite' && !this.chunkOverlapsDoc(cx, cy)) continue
        const chunk = this.ensureChunk(layer, cx, cy)
        const ctx = chunk.ctx
        ctx.save()
        ctx.translate(-cx * CHUNK_SIZE, -cy * CHUNK_SIZE)
        ctx.clearRect(patch.x, patch.y, w, h)
        ctx.drawImage(image, 0, 0, image.width, image.height, patch.x, patch.y, w, h)
        ctx.restore()
      }
    }
    this.touch(layer)
  }

  serialize(): string {
    const layers: SerializedLayer[] = this.layers.map((layer) => {
      const localBounds = this.layerLocalBounds(layer)
      const base: Omit<SerializedLayer, 'data'> = {
        id: layer.id,
        name: layer.name,
        kind: layer.kind,
        visible: layer.visible,
        locked: layer.locked,
        opacity: layer.opacity,
        blend: layer.blend,
        offsetX: layer.offsetX,
        offsetY: layer.offsetY,
        vectors: layer.vectors.length ? cloneVectors(layer.vectors) : undefined,
      }
      if (this.mode === 'finite') {
        const canvas = createCanvas(this.width, this.height)
        const ctx = requireContext(canvas)
        for (const chunk of layer.chunks.values()) {
          ctx.drawImage(chunk.canvas, chunk.cx * CHUNK_SIZE, chunk.cy * CHUNK_SIZE)
        }
        if (layer.vectors.length > 0) {
          ctx.save()
          ctx.globalAlpha = layer.opacity
          ctx.globalCompositeOperation = layer.blend
          drawVectorLayer(ctx, layer)
          ctx.restore()
        }
        return {
          ...base,
          x: 0,
          y: 0,
          w: this.width,
          h: this.height,
          data: canvas.toDataURL('image/png'),
        }
      }
      if (!localBounds) {
        return { ...base, data: '' }
      }
      const canvas = createCanvas(Math.ceil(localBounds.w), Math.ceil(localBounds.h))
      const ctx = requireContext(canvas)
      for (const chunk of layer.chunks.values()) {
        ctx.drawImage(
          chunk.canvas,
          chunk.cx * CHUNK_SIZE - localBounds.x,
          chunk.cy * CHUNK_SIZE - localBounds.y
        )
      }
      if (layer.vectors.length > 0) {
        ctx.save()
        ctx.globalAlpha = layer.opacity
        ctx.globalCompositeOperation = layer.blend
        ctx.translate(-localBounds.x, -localBounds.y)
        drawVectorLayer(ctx, layer)
        ctx.restore()
      }
      return {
        ...base,
        x: localBounds.x,
        y: localBounds.y,
        w: localBounds.w,
        h: localBounds.h,
        data: canvas.toDataURL('image/png'),
      }
    })
    const payload: SerializedDocument = {
      app: 'VersePaint',
      version: 3,
      mode: this.mode,
      width: this.width,
      height: this.height,
      background: this.background,
      activeId: this.activeId,
      layers,
    }
    return JSON.stringify(payload)
  }

  async exportPNG(): Promise<Blob> {
    let outW: number
    let outH: number
    let bbox: Rect | null = null
    if (this.mode === 'finite') {
      outW = this.width
      outH = this.height
      bbox = { x: 0, y: 0, w: outW, h: outH }
    } else {
      bbox = this.contentWorldBounds()
      if (!bbox) {
        outW = 1
        outH = 1
      } else {
        const MAX_DIM = 8192
        const factor = Math.min(1, MAX_DIM / Math.max(bbox.w, bbox.h))
        outW = Math.max(1, Math.ceil(bbox.w * factor))
        outH = Math.max(1, Math.ceil(bbox.h * factor))
      }
    }
    const canvas = createCanvas(outW, outH)
    const ctx = requireContext(canvas)
    if (bbox) {
      const scale = outW / bbox.w
      ctx.save()
      ctx.scale(scale, scale)
      ctx.translate(-bbox.x, -bbox.y)
      if (this.background === 'white') {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(bbox.x, bbox.y, bbox.w, bbox.h)
      }
      for (const layer of this.layers) {
        if (!layer.visible || layer.opacity <= 0) continue
        ctx.globalAlpha = layer.opacity
        ctx.globalCompositeOperation = layer.blend
        for (const chunk of layer.chunks.values()) {
          ctx.drawImage(
            chunk.canvas,
            chunk.cx * CHUNK_SIZE + layer.offsetX,
            chunk.cy * CHUNK_SIZE + layer.offsetY
          )
        }
        if (layer.vectors.length > 0) {
          ctx.save()
          ctx.translate(layer.offsetX, layer.offsetY)
          drawVectorLayer(ctx, layer)
          ctx.restore()
        }
      }
      ctx.restore()
    }
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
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
      const kind: LayerKind = entry.kind === 'vector' ? 'vector' : 'raster'
      const layer = makeLayer(entry.name || 'レイヤー', kind)
      layer.visible = entry.visible !== false
      layer.locked = Boolean(entry.locked)
      layer.opacity =
        typeof entry.opacity === 'number' ? Math.max(0, Math.min(1, entry.opacity)) : 1
      layer.blend = entry.blend || 'source-over'
      layer.offsetX = Number(entry.offsetX) || 0
      layer.offsetY = Number(entry.offsetY) || 0
      if (Array.isArray(entry.vectors)) {
        layer.vectors = entry.vectors
          .filter((v): v is VectorObject => Boolean(v && typeof v === 'object'))
          .map((v) => normalizeVector(v))
      }
      if (entry.data) {
        try {
          const image = await loadImage(entry.data)
          const baseX = typeof entry.x === 'number' ? entry.x : 0
          const baseY = typeof entry.y === 'number' ? entry.y : 0
          const imageW = image.width
          const imageH = image.height
          const finite = doc.mode === 'finite'
          const cx0 = Math.floor(baseX / CHUNK_SIZE)
          const cy0 = Math.floor(baseY / CHUNK_SIZE)
          const cx1 = Math.floor((baseX + imageW - 1) / CHUNK_SIZE)
          const cy1 = Math.floor((baseY + imageH - 1) / CHUNK_SIZE)
          for (let cy = cy0; cy <= cy1; cy += 1) {
            for (let cx = cx0; cx <= cx1; cx += 1) {
              const originX = cx * CHUNK_SIZE
              const originY = cy * CHUNK_SIZE
              let ix0 = Math.max(originX, baseX)
              let iy0 = Math.max(originY, baseY)
              let ix1 = Math.min(originX + CHUNK_SIZE, baseX + imageW)
              let iy1 = Math.min(originY + CHUNK_SIZE, baseY + imageH)
              if (finite) {
                ix0 = Math.max(ix0, 0)
                iy0 = Math.max(iy0, 0)
                ix1 = Math.min(ix1, doc.width)
                iy1 = Math.min(iy1, doc.height)
              }
              if (ix1 <= ix0 || iy1 <= iy0) continue
              const chunk = makeChunk(cx, cy)
              const ctx = chunk.ctx
              ctx.drawImage(
                image,
                ix0 - baseX,
                iy0 - baseY,
                ix1 - ix0,
                iy1 - iy0,
                ix0 - originX,
                iy0 - originY,
                ix1 - ix0,
                iy1 - iy0
              )
              const pixels = ctx.getImageData(ix0 - originX, iy0 - originY, ix1 - ix0, iy1 - iy0).data
              let hasContent = false
              for (let i = 3; i < pixels.length; i += 4) {
                if (pixels[i] !== 0) {
                  hasContent = true
                  break
                }
              }
              if (hasContent) layer.chunks.set(chunkKey(cx, cy), chunk)
            }
          }
        } catch {
          // keep the layer empty when its image data is broken
        }
      }
      doc.layers.push(layer)
      if (entry.id && entry.id === data.activeId) activeLayer = layer
    }
    if (doc.layers.length === 0) {
      doc.layers.push(makeLayer('レイヤー 1'))
    }
    doc.activeId = activeLayer
      ? activeLayer.id
      : doc.layers[doc.layers.length - 1].id
    doc.history.clear()
    doc.touch()
    return doc
  }
}
