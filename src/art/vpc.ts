import { PaintDocument, normalizeVector, type SerializedDocument } from './document'
import {
  CHUNK_SIZE,
  type Point,
  type Rect,
  type VectorObject,
} from './types'
import { readZip, writeZip, type ZipEntries } from './zip'

const LEGACY_PAINT_CHUNK = 1024

export interface LegacyBrush {
  name?: string
  author?: string
  config?: Record<string, unknown>
}

export interface VpcImport {
  doc: PaintDocument
  brushes: LegacyBrush[]
}

interface LegacyObject {
  id?: string
  type?: string
  layerId?: string
  x?: number
  y?: number
  w?: number
  h?: number
  x1?: number
  y1?: number
  x2?: number
  y2?: number
  points?: Point[]
  anchors?: Point[]
  children?: LegacyObject[]
  fill?: string | null
  color?: string
  strokeWidth?: number
  strokeEnabled?: boolean
  opacity?: number
  rotation?: number
  closed?: boolean
  sides?: number
  text?: string
  fontSize?: number
  scaleX?: number
  src?: string
}

interface LegacyProject {
  app?: string
  version?: number
  canvasBg?: string
  gridMode?: string
  objects?: LegacyObject[]
  layers?: { id?: string; name?: string; visible?: boolean; locked?: boolean; kind?: string }[]
  activeLayerId?: string
  infiniteCanvas?: boolean
  canvasWidth?: number
  canvasHeight?: number
  paintData?: unknown
  paintOrigin?: Point | null
  customBrushes?: LegacyBrush[]
  vp2?: unknown
}

function num(value: unknown, fallback = 0) {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : fallback
}

function legacyBounds(obj: LegacyObject): Rect {
  const type = obj.type || 'rect'
  if (type === 'path' && obj.points && obj.points.length) {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const p of obj.points) {
      minX = Math.min(minX, p.x)
      minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x)
      maxY = Math.max(maxY, p.y)
    }
    return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) }
  }
  if (type === 'bezier' && obj.anchors && obj.anchors.length) {
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const a of obj.anchors) {
      minX = Math.min(minX, a.x)
      minY = Math.min(minY, a.y)
      maxX = Math.max(maxX, a.x)
      maxY = Math.max(maxY, a.y)
    }
    return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) }
  }
  if (type === 'line' || type === 'arrow') {
    const x = Math.min(num(obj.x1), num(obj.x2))
    const y = Math.min(num(obj.y1), num(obj.y2))
    return {
      x,
      y,
      w: Math.max(1, Math.abs(num(obj.x2) - num(obj.x1))),
      h: Math.max(1, Math.abs(num(obj.y2) - num(obj.y1))),
    }
  }
  if (type === 'text') {
    const fs = num(obj.fontSize, 22)
    const w = Math.max(40, (obj.text || '').length * fs * 0.55) * num(obj.scaleX, 1)
    return { x: num(obj.x), y: num(obj.y) - fs, w, h: fs }
  }
  const x = Math.min(num(obj.x), num(obj.x) + num(obj.w))
  const y = Math.min(num(obj.y), num(obj.y) + num(obj.h, num(obj.w)))
  return {
    x,
    y,
    w: Math.max(1, Math.abs(num(obj.w))),
    h: Math.max(1, Math.abs(num(obj.h, num(obj.w)))),
  }
}

function convertLegacyObject(obj: LegacyObject): VectorObject[] {
  if (!obj || typeof obj !== 'object') return []
  if (obj.type === 'image') return []
  if (obj.type === 'group') {
    return (obj.children || []).flatMap(convertLegacyObject)
  }
  const type = obj.type || 'rect'
  const b = legacyBounds(obj)
  const stroke = obj.color || '#171717'
  const fill = obj.fill || null
  const strokeWidth =
    obj.strokeEnabled === false ? 0 : Math.max(0, num(obj.strokeWidth, type === 'text' ? 0 : 1))
  const rotation = (num(obj.rotation, 0) * Math.PI) / 180
  const base = {
    x: b.x,
    y: b.y,
    w: b.w,
    h: b.h,
    rotation,
    flipX: false,
    flipY: false,
    stroke,
    fill: type === 'text' ? fill || stroke : fill,
    strokeWidth,
    opacity: Math.max(0, Math.min(1, num(obj.opacity, 1))),
  }

  if (type === 'path' && obj.points?.length) {
    return [
      normalizeVector({
        ...base,
        kind: 'path',
        closed: Boolean(obj.closed || fill),
        points: obj.points.map((p) => ({ x: (p.x - b.x) / b.w, y: (p.y - b.y) / b.h })),
      }),
    ]
  }
  if (type === 'bezier' && obj.anchors?.length) {
    return [
      normalizeVector({
        ...base,
        kind: 'path',
        closed: Boolean(obj.closed || fill),
        points: obj.anchors.map((p) => ({ x: (p.x - b.x) / b.w, y: (p.y - b.y) / b.h })),
      }),
    ]
  }
  if (type === 'line' || type === 'arrow') {
    const x1 = num(obj.x1)
    const y1 = num(obj.y1)
    const x2 = num(obj.x2)
    const y2 = num(obj.y2)
    return [
      normalizeVector({
        ...base,
        kind: type,
        points: [
          { x: (x1 - b.x) / b.w, y: (y1 - b.y) / b.h },
          { x: (x2 - b.x) / b.w, y: (y2 - b.y) / b.h },
        ],
      }),
    ]
  }
  if (type === 'text') {
    const fs = num(obj.fontSize, 22)
    return [
      normalizeVector({
        ...base,
        kind: 'text',
        text: obj.text || '',
        fontSize: fs,
        strokeWidth: 0,
      }),
    ]
  }
  const map: Record<string, VectorObject['kind']> = {
    rect: 'rect',
    roundrect: 'roundrect',
    circle: 'ellipse',
    ellipse: 'ellipse',
    triangle: 'triangle',
    star: 'star',
    hexagon: 'pentagon',
    polygon: 'pentagon',
    diamond: 'diamond',
  }
  return [normalizeVector({ ...base, kind: map[type] || 'rect' })]
}

function legacyObjectFromVector(obj: VectorObject, layerId: string): LegacyObject {
  const base: LegacyObject = {
    id: obj.id,
    layerId,
    x: obj.x,
    y: obj.y,
    w: obj.w,
    h: obj.h,
    color: obj.stroke,
    fill: obj.fill,
    strokeWidth: obj.strokeWidth,
    strokeEnabled: obj.strokeWidth > 0,
    opacity: obj.opacity,
    rotation: (obj.rotation * 180) / Math.PI,
  }
  if (obj.kind === 'line' || obj.kind === 'arrow') {
    const pts = obj.points && obj.points.length >= 2 ? obj.points : [{ x: 0, y: 0 }, { x: 1, y: 1 }]
    const a = pts[0]
    const z = pts[pts.length - 1]
    return {
      ...base,
      type: obj.kind,
      x1: obj.x + a.x * obj.w,
      y1: obj.y + a.y * obj.h,
      x2: obj.x + z.x * obj.w,
      y2: obj.y + z.y * obj.h,
    }
  }
  if (obj.kind === 'path') {
    const pts = obj.points && obj.points.length >= 2 ? obj.points : [{ x: 0, y: 0 }, { x: 1, y: 1 }]
    return {
      ...base,
      type: 'path',
      closed: Boolean(obj.closed || obj.fill),
      points: pts.map((p) => ({ x: obj.x + p.x * obj.w, y: obj.y + p.y * obj.h })),
    }
  }
  if (obj.kind === 'text') {
    const fs = obj.fontSize || 24
    return {
      ...base,
      type: 'text',
      x: obj.x,
      y: obj.y + fs,
      fontSize: fs,
      text: obj.text || '',
    }
  }
  const type = obj.kind === 'ellipse' ? 'circle' : obj.kind === 'pentagon' ? 'polygon' : obj.kind
  return {
    ...base,
    type,
    sides: obj.kind === 'pentagon' ? 5 : undefined,
  }
}

async function legacyToDoc(data: LegacyProject): Promise<PaintDocument> {
  if (data.vp2 && typeof data.vp2 === 'object') {
    return PaintDocument.fromJSON(JSON.stringify(data.vp2))
  }
  if (Array.isArray(data.layers) && data.layers.some((l) => l && l.kind)) {
    return PaintDocument.fromJSON(JSON.stringify(data))
  }
  const infinite = Boolean(data.infiniteCanvas)
  const width = Math.max(1, Math.round(num(data.canvasWidth, 1920)))
  const height = Math.max(1, Math.round(num(data.canvasHeight, 1080)))
  const bg = String(data.canvasBg || '#ffffff').toLowerCase()
  const background = bg === 'transparent' || bg === 'none' ? 'transparent' : 'white'
  const legacyLayers =
    data.layers && data.layers.length
      ? data.layers
      : [{ id: 'layer-1', name: 'Layer 1', visible: true }]
  const objects = Array.isArray(data.objects) ? data.objects : []
  const layers: SerializedDocument['layers'] = []

  const paintData = data.paintData as
    | { format?: string; tiles?: { x: number; y: number; data: string }[] }
    | string
    | null
    | undefined
  if (paintData) {
    if (
      typeof paintData === 'object' &&
      paintData.format === 'chunks-v1' &&
      Array.isArray(paintData.tiles)
    ) {
      const tiles = paintData.tiles.filter((t) => t && t.data)
      if (tiles.length) {
        let minX = Infinity
        let minY = Infinity
        let maxX = -Infinity
        let maxY = -Infinity
        for (const t of tiles) {
          minX = Math.min(minX, t.x)
          minY = Math.min(minY, t.y)
          maxX = Math.max(maxX, t.x)
          maxY = Math.max(maxY, t.y)
        }
        const w = (maxX - minX + 1) * LEGACY_PAINT_CHUNK
        const h = (maxY - minY + 1) * LEGACY_PAINT_CHUNK
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (ctx) {
          await Promise.all(
            tiles.map(
              (tile) =>
                new Promise<void>((resolve) => {
                  const image = new Image()
                  image.onload = () => {
                    try {
                      ctx.drawImage(
                        image,
                        (tile.x - minX) * LEGACY_PAINT_CHUNK,
                        (tile.y - minY) * LEGACY_PAINT_CHUNK,
                        LEGACY_PAINT_CHUNK,
                        LEGACY_PAINT_CHUNK
                      )
                    } catch {
                      // ignore broken tile
                    }
                    resolve()
                  }
                  image.onerror = () => resolve()
                  image.src = tile.data
                })
            )
          )
        }
        layers.push({
          name: 'ペイント',
          kind: 'raster',
          visible: true,
          opacity: 1,
          blend: 'source-over',
          offsetX: 0,
          offsetY: 0,
          x: minX * LEGACY_PAINT_CHUNK,
          y: minY * LEGACY_PAINT_CHUNK,
          w,
          h,
          data: canvas.toDataURL('image/png'),
        })
      }
    } else if (typeof paintData === 'string') {
      const origin = data.paintOrigin || { x: -width / 2, y: -height / 2 }
      layers.push({
        name: 'ペイント',
        kind: 'raster',
        visible: true,
        opacity: 1,
        blend: 'source-over',
        offsetX: 0,
        offsetY: 0,
        x: infinite ? origin.x : 0,
        y: infinite ? origin.y : 0,
        w: width,
        h: height,
        data: paintData,
      })
    }
  }

  let activeId = ''
  for (const legacyLayer of legacyLayers) {
    const legacyId = legacyLayer.id || `layer-${layers.length + 1}`
    const vectors = objects
      .filter((o) => (o.layerId || legacyLayers[0]?.id) === legacyId)
      .flatMap(convertLegacyObject)
    layers.push({
      id: legacyId,
      name: legacyLayer.name || 'レイヤー',
      kind: 'vector',
      visible: legacyLayer.visible !== false,
      locked: Boolean(legacyLayer.locked),
      opacity: 1,
      blend: 'source-over',
      offsetX: 0,
      offsetY: 0,
      vectors,
      data: '',
    })
    if (legacyId === data.activeLayerId) activeId = legacyId
  }
  if (!activeId && layers.length) activeId = layers[layers.length - 1].id || ''
  const serialized: SerializedDocument = {
    app: 'VersePaint',
    version: 3,
    mode: infinite ? 'infinite' : 'finite',
    width,
    height,
    background,
    activeId,
    layers,
  }
  return PaintDocument.fromJSON(JSON.stringify(serialized))
}

export async function legacyProjectToDocument(raw: unknown): Promise<PaintDocument> {
  return legacyToDoc(raw as LegacyProject)
}

function readBrushesFromFiles(files: Record<string, { text: () => string }>): LegacyBrush[] {
  return Object.keys(files)
    .filter((key) => /\.vpb$/i.test(key))
    .map((key) => {
      try {
        return JSON.parse(files[key].text()) as LegacyBrush
      } catch {
        return null
      }
    })
    .filter((b): b is LegacyBrush => Boolean(b))
}

export async function readVpc(buffer: ArrayBuffer | Uint8Array, name = ''): Promise<VpcImport> {
  const lower = name.toLowerCase()
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  const looksZip = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b
  if (looksZip) {
    const files = await readZip(bytes)
    const projectKey = Object.keys(files).find((key) => /(^|\/)project\.json$/i.test(key))
    if (!projectKey) throw new Error('project.json が見つかりません')
    const data = JSON.parse(files[projectKey].text()) as LegacyProject
    const doc = await legacyToDoc(data)
    const brushes =
      Array.isArray(data.customBrushes) && data.customBrushes.length
        ? data.customBrushes
        : readBrushesFromFiles(files)
    return { doc, brushes }
  }
  if (lower.endsWith('.svg')) {
    throw new Error('SVG の読み込みは未対応です')
  }
  const text = new TextDecoder().decode(bytes)
  const data = JSON.parse(text) as LegacyProject
  const doc = await legacyToDoc(data)
  return { doc, brushes: Array.isArray(data.customBrushes) ? data.customBrushes : [] }
}

function buildLegacyPaintData(doc: PaintDocument): unknown {
  interface TileBuild {
    x: number
    y: number
    canvas: HTMLCanvasElement
    ctx: CanvasRenderingContext2D
  }
  const tiles = new Map<string, TileBuild>()
  const ensureTile = (tx: number, ty: number) => {
    const key = `${tx},${ty}`
    let tile = tiles.get(key)
    if (!tile) {
      const canvas = document.createElement('canvas')
      canvas.width = LEGACY_PAINT_CHUNK
      canvas.height = LEGACY_PAINT_CHUNK
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      tile = { x: tx, y: ty, canvas, ctx }
      tiles.set(key, tile)
    }
    return tile
  }
  for (const layer of doc.layers) {
    if (layer.kind !== 'raster' || !layer.visible || layer.opacity <= 0) continue
    for (const chunk of layer.chunks.values()) {
      const wx = chunk.cx * CHUNK_SIZE + layer.offsetX
      const wy = chunk.cy * CHUNK_SIZE + layer.offsetY
      const tx0 = Math.floor(wx / LEGACY_PAINT_CHUNK)
      const ty0 = Math.floor(wy / LEGACY_PAINT_CHUNK)
      const tx1 = Math.floor((wx + CHUNK_SIZE - 1) / LEGACY_PAINT_CHUNK)
      const ty1 = Math.floor((wy + CHUNK_SIZE - 1) / LEGACY_PAINT_CHUNK)
      for (let ty = ty0; ty <= ty1; ty += 1) {
        for (let tx = tx0; tx <= tx1; tx += 1) {
          const tile = ensureTile(tx, ty)
          if (!tile) continue
          tile.ctx.save()
          tile.ctx.globalAlpha = layer.opacity
          tile.ctx.globalCompositeOperation = layer.blend
          tile.ctx.drawImage(
            chunk.canvas,
            tx * LEGACY_PAINT_CHUNK - wx,
            ty * LEGACY_PAINT_CHUNK - wy
          )
          tile.ctx.restore()
        }
      }
    }
  }
  if (tiles.size === 0) return null
  return {
    format: 'chunks-v1',
    tiles: Array.from(tiles.values()).map((tile) => ({
      x: tile.x,
      y: tile.y,
      data: tile.canvas.toDataURL('image/png'),
    })),
  }
}

export async function writeVpc(doc: PaintDocument, brushes: LegacyBrush[] = []): Promise<Uint8Array> {
  const vp2 = JSON.parse(doc.serialize()) as SerializedDocument
  const objects: LegacyObject[] = []
  for (const layer of doc.layers) {
    if (layer.kind !== 'vector') continue
    for (const obj of layer.vectors) {
      objects.push(legacyObjectFromVector(obj, layer.id))
    }
  }
  const project = {
    version: 3,
    app: 'VersePaint',
    savedAt: new Date().toISOString(),
    canvasBg: doc.background === 'transparent' ? 'transparent' : '#ffffff',
    gridMode: 'none',
    objects,
    layers: doc.layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      visible: layer.visible,
      locked: layer.locked,
    })),
    activeLayerId: doc.activeId,
    regions: [],
    activeRegionId: null,
    animFrames: [],
    animFps: 12,
    infiniteCanvas: doc.mode === 'infinite',
    canvasWidth: doc.width,
    canvasHeight: doc.height,
    paintData: buildLegacyPaintData(doc),
    paintOrigin: null,
    customBrushes: brushes,
    brushId: 'pen',
    brushConfig: null,
    vp2,
  }
  const files: ZipEntries = {
    'project.json': JSON.stringify(project, null, 2),
    'meta.json': JSON.stringify(
      {
        app: 'VersePaint',
        format: 'vpc',
        version: 1,
        savedAt: project.savedAt,
        canvas: { width: doc.width, height: doc.height },
      },
      null,
      2
    ),
    'README.txt':
      'VersePaintCanvas (.vpc)\nproject.json にキャンバスデータ、preview.png にプレビュー、brushes/ にカスタムブラシを収録しています。\n',
  }
  try {
    const previewBlob = await doc.exportPNG()
    files['preview.png'] = new Uint8Array(await previewBlob.arrayBuffer())
  } catch {
    // preview is optional
  }
  brushes.forEach((brush, index) => {
    const safe = String(brush.name || `brush-${index + 1}`).replace(/[^\w\u3040-\u30ff\u4e00-\u9faf-]+/g, '_')
    files[`brushes/${String(index + 1).padStart(2, '0')}-${safe}.vpb`] = JSON.stringify(
      {
        format: 'vpb',
        version: 1,
        engine: 'raster',
        name: brush.name,
        author: brush.author || 'VersePaint',
        config: brush.config || {},
      },
      null,
      2
    )
  })
  return writeZip(files)
}
