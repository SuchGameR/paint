<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { ChunkSnapshot, PaintDocument } from '../art/document'
import {
  CHUNK_SIZE,
  type AppPreferences,
  type GradientType,
  type Layer,
  type LayerPatch,
  type Point,
  type Rect,
  type RemoteCursor,
  type RemoteStroke,
  type RemoteView,
  type SelectionMode,
  type ShapeKind,
  type SymmetryMode,
  type ToolId,
  type VectorObject,
} from '../art/types'
import { pressureRadius } from '../art/brush'
import { TOOL_LABELS } from '../art/types'
import {
  cloneVector,
  cloneVectors,
  drawVectorLayer,
  hitVectorObject,
  newVectorId,
} from '../art/vector'
import {
  clamp,
  hexToRgb,
  normalizeRect,
  pointInPolygon,
  polygonBounds,
  rgbaToHex,
  unionRect,
} from '../art/util'

const props = defineProps<{
  doc: PaintDocument
  tool: ToolId
  color: string
  brushSize: number
  hardness: number
  opacity: number
  flow: number
  spacing: number
  stabilizer: number
  selectionMode: SelectionMode
  shapeKind: ShapeKind
  fillTolerance: number
  remoteCursors: RemoteCursor[]
  remoteViews: RemoteView[]
  preferences: AppPreferences
  symmetry: SymmetryMode
  gradientType: GradientType
}>()

const emit = defineEmits<{
  'update:zoom': [value: number]
  'update:rotation': [value: number]
  'cursor-pos': [pos: Point | null]
  'picked-color': [color: string]
  'stroke-segment': [segment: RemoteStroke]
  'layer-patch': [patch: LayerPatch]
  'layer-offset': [index: number, x: number, y: number]
  'selection-change': [hasSelection: boolean]
  'snapshot-needed': []
  'view-state': [points: Point[]]
  'request-tool': [tool: ToolId]
  changed: []
}>()

const containerRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const textAreaRef = ref<HTMLTextAreaElement | null>(null)

const zoom = ref(1)
const panX = ref(0)
const panY = ref(0)
const rotationDeg = ref(0)
const panning = ref(false)
const textEditing = ref(false)
const textValue = ref('')
const textAnchor = ref<Point | null>(null)

let lastWidth = 0
let lastHeight = 0
let dpr = 1
let ctx: CanvasRenderingContext2D | null = null
let checkerPattern: CanvasPattern | null = null
let checkerTile: HTMLCanvasElement | null = null
let frame = 0
let spaceDown = false
let cursorPos: Point | null = null
let fitted = false

const MIN_ZOOM = 0.03
const MAX_ZOOM = 32

interface StrokeSession {
  layer: Layer
  snapshot: ChunkSnapshot
  last: { x: number; y: number; p: number } | null
  smooth: Point | null
}

interface MoveSession {
  layer: Layer
  start: Point
  startOffsetX: number
  startOffsetY: number
  moved: boolean
}

interface ShapeSession {
  layer: Layer
  start: Point
  current: Point
  shift: boolean
}

interface Floating {
  layer: Layer
  canvas: HTMLCanvasElement
  w: number
  h: number
  cx: number
  cy: number
  rotation: number
  scaleX: number
  scaleY: number
  path: Point[]
  originalCenter: Point
  originRect: Rect | null
  liftSnapshot: ChunkSnapshot | null
}

type TransformKind = 'move' | 'rotate' | 'resize'

interface TransformSession {
  kind: TransformKind
  handle: string
  startWorld: Point
  startCenter: Point
  startRotation: number
  startScaleX: number
  startScaleY: number
  startPointerAngle: number
}

interface CreateSession {
  mode: 'free' | 'rectangle'
  start: Point
  points: Point[]
  current: Point
}

let stroke: StrokeSession | null = null
let move: MoveSession | null = null
let shape: ShapeSession | null = null
let panLast: Point = { x: 0, y: 0 }
let pendingStamps: { x: number; y: number; r: number }[] = []

interface VectorTransformSession {
  layer: Layer
  obj: VectorObject
  before: VectorObject[]
  kind: TransformKind
  handle: string
  startLocal: Point
  startObj: VectorObject
  startPointerAngle: number
  moved: boolean
}

interface PenPathSession {
  layer: Layer
  points: Point[]
  current: Point
}

interface GradientSession {
  layer: Layer
  start: Point
  current: Point
}

let selectionPath: Point[] | null = null
let floating: Floating | null = null
let transformSession: TransformSession | null = null
let createSession: CreateSession | null = null
let polygonPoints: Point[] = []
let polygonCursor: Point | null = null
let clipboard: { canvas: HTMLCanvasElement } | null = null
let vectorClipboard: VectorObject | null = null
let vectorSelection: { layer: Layer; id: string } | null = null
let vectorTransform: VectorTransformSession | null = null
let penPath: PenPathSession | null = null
let gradient: GradientSession | null = null
let viewTimer = 0
let viewLastSent = 0

const HANDLES: { id: string; x: number; y: number }[] = [
  { id: 'nw', x: -1, y: -1 },
  { id: 'n', x: 0, y: -1 },
  { id: 'ne', x: 1, y: -1 },
  { id: 'e', x: 1, y: 0 },
  { id: 'se', x: 1, y: 1 },
  { id: 's', x: 0, y: 1 },
  { id: 'sw', x: -1, y: 1 },
  { id: 'w', x: -1, y: 0 },
]

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

function requireCtx(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D context is not available')
  return context
}

function getChecker(target: CanvasRenderingContext2D) {
  if (checkerPattern) return checkerPattern
  if (!checkerTile) {
    checkerTile = createCanvas(24, 24)
    const tctx = requireCtx(checkerTile)
    tctx.fillStyle = '#d7d7d7'
    tctx.fillRect(0, 0, 24, 24)
    tctx.fillStyle = '#bfbfbf'
    tctx.fillRect(0, 0, 12, 12)
    tctx.fillRect(12, 12, 12, 12)
  }
  checkerPattern = target.createPattern(checkerTile, 'repeat')
  return checkerPattern
}

function rad() {
  return (rotationDeg.value * Math.PI) / 180
}

function screenToDoc(sx: number, sy: number): Point {
  const dx = sx - panX.value
  const dy = sy - panY.value
  const a = -rad()
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const rx = dx * cos - dy * sin
  const ry = dx * sin + dy * cos
  return { x: rx / zoom.value, y: ry / zoom.value }
}

function worldToScreen(wx: number, wy: number): Point {
  const x = wx * zoom.value
  const y = wy * zoom.value
  const a = rad()
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  return {
    x: panX.value + x * cos - y * sin,
    y: panY.value + x * sin + y * cos,
  }
}

function localPoint(e: { clientX: number; clientY: number }): Point {
  const canvas = canvasRef.value
  if (!canvas) return { x: 0, y: 0 }
  const rect = canvas.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

function docPoint(e: { clientX: number; clientY: number }): Point {
  const p = localPoint(e)
  return screenToDoc(p.x, p.y)
}

function pressureOf(e: PointerEvent) {
  if (e.pointerType === 'pen') return e.pressure > 0 ? e.pressure : 0.5
  return 0.5
}

function requestRender() {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    render()
  })
}

function visibleWorldRect(): Rect {
  const canvas = canvasRef.value
  const w = canvas ? canvas.width / dpr : 0
  const h = canvas ? canvas.height / dpr : 0
  const corners = [
    screenToDoc(0, 0),
    screenToDoc(w, 0),
    screenToDoc(w, h),
    screenToDoc(0, h),
  ]
  return polygonBounds(corners) ?? { x: -w, y: -h, w: w * 2, h: h * 2 }
}

function emitViewState() {
  if (!canvasRef.value) return
  const w = lastWidth || (canvasRef.value.width / dpr)
  const h = lastHeight || (canvasRef.value.height / dpr)
  const corners = [screenToDoc(0, 0), screenToDoc(w, 0), screenToDoc(w, h), screenToDoc(0, h)]
  emit('view-state', corners)
}

function scheduleViewState() {
  if (viewTimer) return
  const wait = Math.max(0, 90 - (performance.now() - viewLastSent))
  viewTimer = window.setTimeout(() => {
    viewTimer = 0
    viewLastSent = performance.now()
    emitViewState()
  }, wait)
}

function centerOn(worldX: number, worldY: number, nextZoom: number) {
  const canvas = canvasRef.value
  const w = canvas ? canvas.width / dpr : lastWidth
  const h = canvas ? canvas.height / dpr : lastHeight
  const x = worldX * nextZoom
  const y = worldY * nextZoom
  const cos = Math.cos(rad())
  const sin = Math.sin(rad())
  panX.value = w / 2 - (x * cos - y * sin)
  panY.value = h / 2 - (x * sin + y * cos)
  scheduleViewState()
}

function setZoomAt(nextZoom: number, anchor: Point) {
  const before = screenToDoc(anchor.x, anchor.y)
  zoom.value = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM)
  const x = before.x * zoom.value
  const y = before.y * zoom.value
  const cos = Math.cos(rad())
  const sin = Math.sin(rad())
  panX.value = anchor.x - (x * cos - y * sin)
  panY.value = anchor.y - (x * sin + y * cos)
  emit('update:zoom', zoom.value)
  scheduleViewState()
  requestRender()
}

function setRotationAt(nextDeg: number, anchor: Point) {
  const before = screenToDoc(anchor.x, anchor.y)
  rotationDeg.value = normalizeAngle(nextDeg)
  const x = before.x * zoom.value
  const y = before.y * zoom.value
  const cos = Math.cos(rad())
  const sin = Math.sin(rad())
  panX.value = anchor.x - (x * cos - y * sin)
  panY.value = anchor.y - (x * sin + y * cos)
  emit('update:rotation', rotationDeg.value)
  scheduleViewState()
  requestRender()
}

function normalizeAngle(deg: number) {
  let v = deg % 360
  if (v > 180) v -= 360
  if (v <= -180) v += 360
  return Math.round(v * 100) / 100
}

function updateZoom(next: number, anchor: Point) {
  setZoomAt(next, anchor)
}

function zoomBy(factor: number) {
  const canvas = canvasRef.value
  if (!canvas) return
  const w = canvas.width / dpr
  const h = canvas.height / dpr
  updateZoom(zoom.value * factor, { x: w / 2, y: h / 2 })
}

function rotateBy(deg: number) {
  const canvas = canvasRef.value
  if (!canvas) return
  const w = canvas.width / dpr
  const h = canvas.height / dpr
  setRotationAt(rotationDeg.value + deg, { x: w / 2, y: h / 2 })
}

function resetRotation() {
  const canvas = canvasRef.value
  if (!canvas) return
  const w = canvas.width / dpr
  const h = canvas.height / dpr
  setRotationAt(0, { x: w / 2, y: h / 2 })
}

function fitView() {
  const container = containerRef.value
  const doc = props.doc
  if (!container) return
  const rect = container.getBoundingClientRect()
  if (doc.mode === 'infinite') {
    const bounds = doc.contentWorldBounds()
    zoom.value = 1
    emit('update:zoom', zoom.value)
    if (bounds && bounds.w > 0 && bounds.h > 0) {
      centerOn(bounds.x + bounds.w / 2, bounds.y + bounds.h / 2, zoom.value)
    } else {
      centerOn(0, 0, zoom.value)
    }
  } else {
    const pad = 64
    const scale = Math.min(
      (rect.width - pad) / doc.width,
      (rect.height - pad) / doc.height
    )
    zoom.value = clamp(scale, MIN_ZOOM, 8)
    centerOn(doc.width / 2, doc.height / 2, zoom.value)
    emit('update:zoom', zoom.value)
  }
  fitted = true
  requestRender()
}

function drawShape(
  target: CanvasRenderingContext2D,
  kind: ShapeKind,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  alpha: number,
  lineWidth: number,
  constrain: boolean
) {
  let ex = x1
  let ey = y1
  if (kind === 'line' || kind === 'arrow') {
    if (constrain) {
      const dx = x1 - x0
      const dy = y1 - y0
      const len = Math.hypot(dx, dy)
      const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
      ex = x0 + Math.cos(ang) * len
      ey = y0 + Math.sin(ang) * len
    }
  } else if (constrain) {
    const side = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
    ex = x0 + Math.sign(x1 - x0 || 1) * side
    ey = y0 + Math.sign(y1 - y0 || 1) * side
  }

  target.save()
  target.globalAlpha = alpha
  target.globalCompositeOperation = 'source-over'
  target.strokeStyle = color
  target.fillStyle = color
  target.lineWidth = Math.max(0.5, lineWidth)
  target.lineCap = 'round'
  target.lineJoin = 'round'

  const minX = Math.min(x0, ex)
  const minY = Math.min(y0, ey)
  const maxX = Math.max(x0, ex)
  const maxY = Math.max(y0, ey)
  const w = maxX - minX
  const h = maxY - minY

  switch (kind) {
    case 'line': {
      target.beginPath()
      target.moveTo(x0, y0)
      target.lineTo(ex, ey)
      target.stroke()
      break
    }
    case 'arrow': {
      target.beginPath()
      target.moveTo(x0, y0)
      target.lineTo(ex, ey)
      target.stroke()
      const len = Math.hypot(ex - x0, ey - y0)
      if (len > 1) {
        const ang = Math.atan2(ey - y0, ex - x0)
        const head = Math.min(Math.max(lineWidth * 3.5, 10), len * 0.4)
        const spread = Math.PI / 7
        target.beginPath()
        target.moveTo(ex - Math.cos(ang - spread) * head, ey - Math.sin(ang - spread) * head)
        target.lineTo(ex, ey)
        target.lineTo(ex - Math.cos(ang + spread) * head, ey - Math.sin(ang + spread) * head)
        target.stroke()
      }
      break
    }
    case 'rect': {
      target.fillRect(minX, minY, w, h)
      break
    }
    case 'roundrect': {
      const r = Math.min(w, h) * 0.18
      target.beginPath()
      target.roundRect(minX, minY, w, h, r)
      target.fill()
      break
    }
    case 'ellipse': {
      target.beginPath()
      target.ellipse(minX + w / 2, minY + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
      target.fill()
      break
    }
    case 'triangle': {
      target.beginPath()
      target.moveTo(minX + w / 2, minY)
      target.lineTo(maxX, maxY)
      target.lineTo(minX, maxY)
      target.closePath()
      target.fill()
      break
    }
    case 'star': {
      const cx = minX + w / 2
      const cy = minY + h / 2
      const rx = w / 2
      const ry = h / 2
      target.beginPath()
      for (let i = 0; i < 10; i += 1) {
        const r = i % 2 === 0 ? 1 : 0.4
        const ang = -Math.PI / 2 + (i * Math.PI) / 5
        const px = cx + Math.cos(ang) * rx * r
        const py = cy + Math.sin(ang) * ry * r
        if (i === 0) target.moveTo(px, py)
        else target.lineTo(px, py)
      }
      target.closePath()
      target.fill()
      break
    }
    case 'diamond': {
      target.beginPath()
      target.moveTo(minX + w / 2, minY)
      target.lineTo(maxX, minY + h / 2)
      target.lineTo(minX + w / 2, maxY)
      target.lineTo(minX, minY + h / 2)
      target.closePath()
      target.fill()
      break
    }
    case 'pentagon': {
      target.beginPath()
      const cx = minX + w / 2
      const cy = minY + h / 2
      for (let i = 0; i < 5; i += 1) {
        const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5
        const px = cx + Math.cos(ang) * (w / 2)
        const py = cy + Math.sin(ang) * (h / 2)
        if (i === 0) target.moveTo(px, py)
        else target.lineTo(px, py)
      }
      target.closePath()
      target.fill()
      break
    }
    default:
      break
  }
  target.restore()
}

function drawPath(
  target: CanvasRenderingContext2D,
  points: Point[],
  closed: boolean
) {
  if (points.length === 0) return
  target.beginPath()
  const first = worldToScreen(points[0].x, points[0].y)
  target.moveTo(first.x, first.y)
  for (let i = 1; i < points.length; i += 1) {
    const p = worldToScreen(points[i].x, points[i].y)
    target.lineTo(p.x, p.y)
  }
  if (closed) target.closePath()
}

function strokeAnts(target: CanvasRenderingContext2D, points: Point[], closed: boolean) {
  if (points.length < 2) return
  target.save()
  target.lineJoin = 'round'
  target.setLineDash([])
  drawPath(target, points, closed)
  target.lineWidth = 2
  target.strokeStyle = 'rgba(0, 0, 0, 0.75)'
  target.stroke()
  target.setLineDash([5, 4])
  target.lineWidth = 1
  target.strokeStyle = 'rgba(255, 255, 255, 0.95)'
  target.stroke()
  target.restore()
}

function transformLocal(
  center: Point,
  rotation: number,
  scaleX: number,
  scaleY: number,
  lx: number,
  ly: number
): Point {
  const sx = lx * scaleX
  const sy = ly * scaleY
  const cos = Math.cos(rotation)
  const sin = Math.sin(rotation)
  return {
    x: center.x + sx * cos - sy * sin,
    y: center.y + sx * sin + sy * cos,
  }
}

function transformFloatingPoint(f: Floating, p: Point): Point {
  const relX = p.x - f.originalCenter.x
  const relY = p.y - f.originalCenter.y
  const sx = relX * f.scaleX
  const sy = relY * f.scaleY
  const cos = Math.cos(f.rotation)
  const sin = Math.sin(f.rotation)
  return {
    x: f.cx + sx * cos - sy * sin,
    y: f.cy + sx * sin + sy * cos,
  }
}

function floatingWorldPath(f: Floating): Point[] {
  return f.path.map((p) => transformFloatingPoint(f, p))
}

function floatingHandleWorld(f: Floating, hx: number, hy: number): Point {
  return transformLocal(
    { x: f.cx, y: f.cy },
    f.rotation,
    f.scaleX,
    f.scaleY,
    (hx * f.w) / 2,
    (hy * f.h) / 2
  )
}

function rotationHandleScreen(f: Floating): Point {
  const top = floatingHandleWorld(f, 0, -1)
  const screen = worldToScreen(top.x, top.y)
  const cos = Math.cos(f.rotation)
  const sin = Math.sin(f.rotation)
  return {
    x: screen.x + sin * 28,
    y: screen.y - cos * 28,
  }
}

function hitHandle(pos: Point): string | null {
  if (!floating) return null
  const rot = rotationHandleScreen(floating)
  if (Math.hypot(pos.x - rot.x, pos.y - rot.y) <= 10) return 'rotate'
  for (const handle of HANDLES) {
    const world = floatingHandleWorld(floating, handle.x, handle.y)
    const screen = worldToScreen(world.x, world.y)
    if (Math.abs(pos.x - screen.x) <= 7 && Math.abs(pos.y - screen.y) <= 7) {
      return handle.id
    }
  }
  return null
}

function hasSelection() {
  return Boolean(selectionPath || floating || polygonPoints.length > 0 || vectorSelection)
}

function selectedVector(): VectorObject | null {
  if (!vectorSelection) return null
  const sel = vectorSelection
  if (props.doc.layers.indexOf(sel.layer) < 0) {
    vectorSelection = null
    return null
  }
  return sel.layer.vectors.find((obj) => obj.id === sel.id) ?? null
}

function clearVectorSelection() {
  if (vectorSelection) {
    vectorSelection = null
    notifySelection()
  }
}

function vectorWorldBox(layer: Layer, obj: VectorObject) {
  return {
    cx: obj.x + obj.w / 2 + layer.offsetX,
    cy: obj.y + obj.h / 2 + layer.offsetY,
    w: obj.w,
    h: obj.h,
    rotation: obj.rotation,
  }
}

function vectorHandleWorld(layer: Layer, obj: VectorObject, hx: number, hy: number): Point {
  const box = vectorWorldBox(layer, obj)
  return transformLocal({ x: box.cx, y: box.cy }, box.rotation, 1, 1, (hx * box.w) / 2, (hy * box.h) / 2)
}

function vectorRotationHandleScreen(layer: Layer, obj: VectorObject): Point {
  const box = vectorWorldBox(layer, obj)
  const top = vectorHandleWorld(layer, obj, 0, -1)
  const screen = worldToScreen(top.x, top.y)
  const cos = Math.cos(box.rotation)
  const sin = Math.sin(box.rotation)
  return { x: screen.x + sin * 28, y: screen.y - cos * 28 }
}

function hitVectorHandle(pos: Point): string | null {
  const sel = vectorSelection
  const obj = selectedVector()
  if (!sel || !obj) return null
  const rot = vectorRotationHandleScreen(sel.layer, obj)
  if (Math.hypot(pos.x - rot.x, pos.y - rot.y) <= 10) return 'rotate'
  for (const handle of HANDLES) {
    const world = vectorHandleWorld(sel.layer, obj, handle.x, handle.y)
    const screen = worldToScreen(world.x, world.y)
    if (Math.abs(pos.x - screen.x) <= 7 && Math.abs(pos.y - screen.y) <= 7) {
      return handle.id
    }
  }
  return null
}

function beginVectorTransform(
  layer: Layer,
  obj: VectorObject,
  kind: TransformKind,
  handle: string,
  world: Point,
  e: PointerEvent
) {
  const center = { x: obj.x + obj.w / 2 + layer.offsetX, y: obj.y + obj.h / 2 + layer.offsetY }
  vectorTransform = {
    layer,
    obj,
    before: cloneVectors(layer.vectors),
    kind,
    handle,
    startLocal: { x: world.x - layer.offsetX, y: world.y - layer.offsetY },
    startObj: cloneVector(obj),
    startPointerAngle: Math.atan2(world.y - center.y, world.x - center.x),
    moved: false,
  }
  canvasRef.value?.setPointerCapture(e.pointerId)
}

function updateVectorTransform(world: Point, e: PointerEvent) {
  const session = vectorTransform
  if (!session) return
  const obj = session.obj
  const start = session.startObj
  const local = { x: world.x - session.layer.offsetX, y: world.y - session.layer.offsetY }
  const shift = e.shiftKey
  if (session.kind === 'move') {
    let dx = local.x - session.startLocal.x
    let dy = local.y - session.startLocal.y
    if (shift) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0
      else dx = 0
    }
    obj.x = start.x + dx
    obj.y = start.y + dy
    session.moved = true
    return
  }
  const cx = start.x + start.w / 2
  const cy = start.y + start.h / 2
  if (session.kind === 'rotate') {
    const angle = Math.atan2(local.y - cy, local.x - cx)
    let next = start.rotation + (angle - session.startPointerAngle)
    if (shift) {
      const step = Math.PI / 12
      next = Math.round(next / step) * step
    }
    obj.rotation = next
    session.moved = true
    return
  }
  const signX = session.handle.includes('e') ? 1 : session.handle.includes('w') ? -1 : 0
  const signY = session.handle.includes('s') ? 1 : session.handle.includes('n') ? -1 : 0
  const cos = Math.cos(start.rotation)
  const sin = Math.sin(start.rotation)
  const dx = local.x - cx
  const dy = local.y - cy
  const lx = dx * cos + dy * sin
  const ly = -dx * sin + dy * cos
  let newW = signX !== 0 ? Math.max(4, Math.abs(lx * 2)) : start.w
  let newH = signY !== 0 ? Math.max(4, Math.abs(ly * 2)) : start.h
  if (shift && signX !== 0 && signY !== 0) {
    const ratio = Math.max(newW / start.w, newH / start.h)
    newW = start.w * ratio
    newH = start.h * ratio
  }
  const a0x = signX !== 0 ? (-signX * start.w) / 2 : 0
  const a0y = signY !== 0 ? (-signY * start.h) / 2 : 0
  const anchorWorld = {
    x: cx + a0x * cos - a0y * sin,
    y: cy + a0x * sin + a0y * cos,
  }
  const nx = signX !== 0 ? (-signX * newW) / 2 : 0
  const ny = signY !== 0 ? (-signY * newH) / 2 : 0
  const newCx = anchorWorld.x - (nx * cos - ny * sin)
  const newCy = anchorWorld.y - (nx * sin + ny * cos)
  obj.w = newW
  obj.h = newH
  obj.x = newCx - newW / 2
  obj.y = newCy - newH / 2
  session.moved = true
}

function commitVectorTransform() {
  const session = vectorTransform
  vectorTransform = null
  if (!session) return
  if (session.moved) {
    const label = session.kind === 'move' ? '移動' : session.kind === 'rotate' ? '回転' : '変形'
    props.doc.commitVectors(session.layer, session.before, label)
    emit('snapshot-needed')
    emit('changed')
  }
  requestRender()
}

function handleVectorSelectPointerDown(pos: Point, world: Point, e: PointerEvent) {
  const doc = props.doc
  const layer = doc.activeLayer
  if (!layer || layer.kind !== 'vector') return
  const obj = selectedVector()
  if (obj) {
    const handle = hitVectorHandle(pos)
    if (handle) {
      beginVectorTransform(layer, obj, handle === 'rotate' ? 'rotate' : 'resize', handle, world, e)
      return
    }
  }
  if (layer.locked) return
  const local = { x: world.x - layer.offsetX, y: world.y - layer.offsetY }
  const hit = hitVectorObject(layer.vectors, local.x, local.y)
  if (hit) {
    vectorSelection = { layer, id: hit.id }
    notifySelection()
    beginVectorTransform(layer, hit, 'move', 'move', world, e)
    requestRender()
    return
  }
  clearVectorSelection()
  requestRender()
}

function liftWholeLayer(): boolean {
  if (floating) return true
  const doc = props.doc
  const layer = doc.activeLayer
  if (!layer || layer.kind === 'vector' || layer.locked) return false
  const localBounds = doc.layerLocalBounds(layer)
  if (!localBounds) return false
  const raw: Rect = {
    x: Math.floor(localBounds.x),
    y: Math.floor(localBounds.y),
    w: Math.ceil(localBounds.x + localBounds.w) - Math.floor(localBounds.x),
    h: Math.ceil(localBounds.y + localBounds.h) - Math.floor(localBounds.y),
  }
  const bbox = doc.clampLocalRect(raw)
  if (!bbox) return false
  const read = doc.readLocalRegion(layer, bbox)
  const liftSnapshot = new ChunkSnapshot(layer)
  liftSnapshot.captureAll()
  layer.chunks.clear()
  doc.invalidate(layer)
  const center = {
    x: bbox.x + bbox.w / 2 + layer.offsetX,
    y: bbox.y + bbox.h / 2 + layer.offsetY,
  }
  const path: Point[] = [
    { x: center.x - bbox.w / 2, y: center.y - bbox.h / 2 },
    { x: center.x + bbox.w / 2, y: center.y - bbox.h / 2 },
    { x: center.x + bbox.w / 2, y: center.y + bbox.h / 2 },
    { x: center.x - bbox.w / 2, y: center.y + bbox.h / 2 },
  ]
  floating = {
    layer,
    canvas: read.canvas,
    w: bbox.w,
    h: bbox.h,
    cx: center.x,
    cy: center.y,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    path,
    originalCenter: center,
    originRect: raw,
    liftSnapshot,
  }
  selectionPath = path.slice()
  notifySelection()
  return true
}

function handleMovePointerDown(e: PointerEvent, pos: Point, world: Point) {
  const doc = props.doc
  const layer = doc.activeLayer
  if (!layer) return
  if (layer.kind === 'vector') {
    handleVectorSelectPointerDown(pos, world, e)
    return
  }
  if (layer.locked) return
  if (floating) {
    const handle = hitHandle(pos)
    if (handle) {
      beginTransform(handle === 'rotate' ? 'rotate' : 'resize', handle, world, e)
      return
    }
    if (pointInSelection(world)) {
      beginTransform('move', 'move', world, e)
      return
    }
    commitFloating()
  }
  if (selectionPath && pointInSelection(world)) {
    if (liftSelection()) beginTransform('move', 'move', world, e)
    requestRender()
    return
  }
  if (liftWholeLayer()) {
    beginTransform('move', 'move', world, e)
  }
  requestRender()
}

function finishPenPath() {
  const session = penPath
  penPath = null
  if (!session) return
  const layer = session.layer
  if (layer.kind !== 'vector' || session.points.length < 2) {
    requestRender()
    return
  }
  const bounds = polygonBounds(session.points)
  if (!bounds) {
    requestRender()
    return
  }
  const w = Math.max(1, bounds.w)
  const h = Math.max(1, bounds.h)
  const obj: VectorObject = {
    id: newVectorId(),
    kind: 'path',
    x: bounds.x,
    y: bounds.y,
    w,
    h,
    rotation: 0,
    flipX: false,
    flipY: false,
    stroke: props.color,
    fill: null,
    strokeWidth: Math.max(1, props.brushSize * 0.35),
    opacity: props.opacity,
    closed: false,
    points: session.points.map((p) => ({ x: (p.x - bounds.x) / w, y: (p.y - bounds.y) / h })),
  }
  const before = cloneVectors(layer.vectors)
  layer.vectors.push(obj)
  props.doc.commitVectors(layer, before, 'ベジェパス')
  emit('snapshot-needed')
  emit('changed')
  requestRender()
}

function stampTargets(x: number, y: number): Point[] {
  const out: Point[] = [{ x, y }]
  if (props.symmetry === 'none') return out
  const doc = props.doc
  const cx = doc.mode === 'finite' ? doc.width / 2 : 0
  const cy = doc.mode === 'finite' ? doc.height / 2 : 0
  const add = (mx: number, my: number) => {
    if (!out.some((p) => Math.abs(p.x - mx) < 0.01 && Math.abs(p.y - my) < 0.01)) {
      out.push({ x: mx, y: my })
    }
  }
  if (props.symmetry === 'horizontal' || props.symmetry === 'both') add(2 * cx - x, y)
  if (props.symmetry === 'vertical' || props.symmetry === 'both') add(x, 2 * cy - y)
  if (props.symmetry === 'both') add(2 * cx - x, 2 * cy - y)
  return out
}

function applyGradient(start: Point, end: Point) {
  const doc = props.doc
  const layer = doc.activeLayer
  if (!layer || layer.kind !== 'raster' || layer.locked) return
  const sx = start.x - layer.offsetX
  const sy = start.y - layer.offsetY
  const ex = end.x - layer.offsetX
  const ey = end.y - layer.offsetY
  if (Math.hypot(ex - sx, ey - sy) < 2 / zoom.value) return
  let rect: Rect
  if (doc.mode === 'finite') {
    rect = { x: 0, y: 0, w: doc.width, h: doc.height }
  } else {
    const view = visibleWorldRect()
    const lb = doc.layerLocalBounds(layer)
    const base: Rect = {
      x: view.x - layer.offsetX,
      y: view.y - layer.offsetY,
      w: view.w,
      h: view.h,
    }
    rect = lb ? unionRect(base, lb) : base
    const radius = Math.hypot(ex - sx, ey - sy)
    rect = {
      x: Math.floor(rect.x - radius),
      y: Math.floor(rect.y - radius),
      w: Math.ceil(rect.w + radius * 2),
      h: Math.ceil(rect.h + radius * 2),
    }
  }
  const clamped = doc.clampLocalRect(rect)
  if (!clamped) return
  const rgb = hexToRgb(props.color)
  const snapshot = new ChunkSnapshot(layer)
  doc.drawOnLayer(layer, clamped, snapshot, (target) => {
    target.globalCompositeOperation = 'source-over'
    let style: CanvasGradient
    if (props.gradientType === 'radial') {
      const radius = Math.max(1, Math.hypot(ex - sx, ey - sy))
      style = target.createRadialGradient(sx, sy, 0, sx, sy, radius)
    } else {
      style = target.createLinearGradient(sx, sy, ex, ey)
    }
    style.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${props.opacity})`)
    style.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`)
    target.fillStyle = style
    target.fillRect(clamped.x, clamped.y, clamped.w, clamped.h)
  })
  doc.commitSnapshot(layer, snapshot, 'グラデーション')
  emitPatchOrSnapshot(layer, clamped)
  emit('changed')
  requestRender()
}

function notifySelection() {
  emit('selection-change', hasSelection())
}

function clearSelectionState() {
  selectionPath = null
  floating = null
  transformSession = null
  createSession = null
  vectorSelection = null
  vectorTransform = null
  penPath = null
  gradient = null
  polygonPoints = []
  polygonCursor = null
  notifySelection()
}

function editSelectedVector(fn: (layer: Layer, obj: VectorObject) => void, label: string): boolean {
  const sel = vectorSelection
  const obj = selectedVector()
  if (!sel || !obj || sel.layer.locked) return false
  const before = cloneVectors(sel.layer.vectors)
  fn(sel.layer, obj)
  props.doc.commitVectors(sel.layer, before, label)
  emit('snapshot-needed')
  emit('changed')
  requestRender()
  return true
}

function makeMask(pathLocal: Point[], bbox: Rect): HTMLCanvasElement {
  const mask = createCanvas(bbox.w, bbox.h)
  const mctx = requireCtx(mask)
  mctx.translate(-bbox.x, -bbox.y)
  mctx.fillStyle = '#ffffff'
  mctx.beginPath()
  if (pathLocal.length > 0) {
    mctx.moveTo(pathLocal[0].x, pathLocal[0].y)
    for (let i = 1; i < pathLocal.length; i += 1) {
      mctx.lineTo(pathLocal[i].x, pathLocal[i].y)
    }
    mctx.closePath()
  }
  mctx.fill()
  return mask
}

function localPathForSelection(layer: Layer): Point[] | null {
  if (!selectionPath) return null
  return selectionPath.map((p) => ({
    x: p.x - layer.offsetX,
    y: p.y - layer.offsetY,
  }))
}

function liftSelection(): boolean {
  if (!selectionPath || floating) return false
  const doc = props.doc
  const layer = doc.activeLayer
  if (!layer) return false
  const pathLocal = localPathForSelection(layer)
  if (!pathLocal) return false
  const bounds = polygonBounds(pathLocal)
  if (!bounds) return false
  const raw: Rect = {
    x: Math.floor(bounds.x),
    y: Math.floor(bounds.y),
    w: Math.ceil(bounds.x + bounds.w) - Math.floor(bounds.x),
    h: Math.ceil(bounds.y + bounds.h) - Math.floor(bounds.y),
  }
  const bbox = doc.clampLocalRect(raw)
  if (!bbox || bbox.w <= 0 || bbox.h <= 0) return false

  const mask = makeMask(pathLocal, bbox)
  const read = doc.readLocalRegion(layer, bbox)
  const fctx = requireCtx(read.canvas)
  fctx.globalCompositeOperation = 'destination-in'
  fctx.drawImage(mask, 0, 0)
  fctx.globalCompositeOperation = 'source-over'

  const liftSnapshot = new ChunkSnapshot(layer)
  const cx0 = Math.floor(bbox.x / CHUNK_SIZE)
  const cy0 = Math.floor(bbox.y / CHUNK_SIZE)
  const cx1 = Math.floor((bbox.x + bbox.w - 1) / CHUNK_SIZE)
  const cy1 = Math.floor((bbox.y + bbox.h - 1) / CHUNK_SIZE)
  for (let cy = cy0; cy <= cy1; cy += 1) {
    for (let cx = cx0; cx <= cx1; cx += 1) {
      const chunk = layer.chunks.get(`${cx},${cy}`)
      if (!chunk) continue
      liftSnapshot.capture(cx, cy)
      const originX = cx * CHUNK_SIZE
      const originY = cy * CHUNK_SIZE
      chunk.ctx.save()
      chunk.ctx.translate(-originX, -originY)
      chunk.ctx.globalCompositeOperation = 'destination-out'
      chunk.ctx.drawImage(mask, bbox.x, bbox.y)
      chunk.ctx.restore()
    }
  }
  doc.invalidate(layer)

  const center = {
    x: bbox.x + bbox.w / 2 + layer.offsetX,
    y: bbox.y + bbox.h / 2 + layer.offsetY,
  }
  floating = {
    layer,
    canvas: read.canvas,
    w: bbox.w,
    h: bbox.h,
    cx: center.x,
    cy: center.y,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    path: selectionPath.slice(),
    originalCenter: center,
    originRect: raw,
    liftSnapshot,
  }
  return true
}

function cancelFloating() {
  if (!floating) return
  const f = floating
  if (f.liftSnapshot) {
    props.doc.restoreSnapshot(f.layer, f.liftSnapshot)
  }
  floating = null
  transformSession = null
  selectionPath = null
  notifySelection()
  requestRender()
}

function emitPatchOrSnapshot(layer: Layer, localRect: Rect) {
  const patch = props.doc.createPatch(layer, localRect)
  if (patch) emit('layer-patch', patch)
  else emit('snapshot-needed')
}

function commitFloating(label?: string) {
  if (!floating) return
  const f = floating
  const doc = props.doc
  const layer = f.layer
  if (doc.layers.indexOf(layer) < 0) {
    floating = null
    transformSession = null
    selectionPath = null
    notifySelection()
    requestRender()
    return
  }

  const unchanged =
    f.liftSnapshot !== null &&
    f.cx === f.originalCenter.x &&
    f.cy === f.originalCenter.y &&
    f.rotation === 0 &&
    f.scaleX === 1 &&
    f.scaleY === 1
  if (unchanged) {
    cancelFloating()
    return
  }

  const localCx = f.cx - layer.offsetX
  const localCy = f.cy - layer.offsetY
  const cos = Math.abs(Math.cos(f.rotation))
  const sin = Math.abs(Math.sin(f.rotation))
  const halfW = (f.w * Math.abs(f.scaleX)) / 2
  const halfH = (f.h * Math.abs(f.scaleY)) / 2
  const ex = cos * halfW + sin * halfH
  const ey = sin * halfW + cos * halfH
  const destRect: Rect = {
    x: localCx - ex,
    y: localCy - ey,
    w: ex * 2,
    h: ey * 2,
  }

  const combined = new ChunkSnapshot(layer)
  const destClamped = doc.clampLocalRect(destRect)
  if (destClamped) {
    const cx0 = Math.floor(destClamped.x / CHUNK_SIZE)
    const cy0 = Math.floor(destClamped.y / CHUNK_SIZE)
    const cx1 = Math.floor((destClamped.x + destClamped.w - 1) / CHUNK_SIZE)
    const cy1 = Math.floor((destClamped.y + destClamped.h - 1) / CHUNK_SIZE)
    combined.captureRange(cx0, cy0, cx1, cy1)
  }
  if (f.liftSnapshot) {
    for (const record of f.liftSnapshot.entries()) {
      combined.setBefore(
        record.cx,
        record.cy,
        record.before ? cloneCanvas(record.before) : null
      )
    }
  }

  const fin = f
  doc.drawOnLayer(layer, destRect, null, (target) => {
    target.save()
    target.translate(localCx, localCy)
    target.rotate(fin.rotation)
    target.scale(fin.scaleX, fin.scaleY)
    target.drawImage(fin.canvas, -fin.w / 2, -fin.h / 2)
    target.restore()
  })

  if (!combined.empty) {
    doc.commitSnapshot(layer, combined, label ?? (f.liftSnapshot ? '選択範囲を移動' : '貼り付け'))
  }

  let patchRect: Rect = destRect
  if (f.originRect) patchRect = unionRect(patchRect, f.originRect)
  emitPatchOrSnapshot(layer, patchRect)

  floating = null
  transformSession = null
  selectionPath = null
  notifySelection()
  emit('changed')
  requestRender()
}

function cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const copy = createCanvas(source.width, source.height)
  requireCtx(copy).drawImage(source, 0, 0)
  return copy
}

function clearSelectionOnly() {
  selectionPath = null
  notifySelection()
  requestRender()
}

function deleteSelection() {
  if (vectorSelection) {
    editSelectedVector((layer, obj) => {
      const index = layer.vectors.findIndex((item) => item.id === obj.id)
      if (index >= 0) layer.vectors.splice(index, 1)
    }, 'ベクターを削除')
    vectorSelection = null
    notifySelection()
    requestRender()
    return
  }
  if (floating) {
    const f = floating
    if (f.liftSnapshot && !f.liftSnapshot.empty) {
      props.doc.commitSnapshot(f.layer, f.liftSnapshot, '選択範囲を削除')
      emitPatchOrSnapshot(f.layer, f.originRect ?? { x: 0, y: 0, w: 1, h: 1 })
      emit('changed')
    }
    floating = null
    transformSession = null
    selectionPath = null
    notifySelection()
    requestRender()
    return
  }
  if (!selectionPath) return
  const doc = props.doc
  const layer = doc.activeLayer
  if (!layer) return
  const pathLocal = localPathForSelection(layer)
  if (!pathLocal) return
  const bounds = polygonBounds(pathLocal)
  if (!bounds) return
  const raw: Rect = {
    x: Math.floor(bounds.x),
    y: Math.floor(bounds.y),
    w: Math.ceil(bounds.x + bounds.w) - Math.floor(bounds.x),
    h: Math.ceil(bounds.y + bounds.h) - Math.floor(bounds.y),
  }
  const bbox = doc.clampLocalRect(raw)
  if (!bbox) return
  const mask = makeMask(pathLocal, bbox)
  const snapshot = new ChunkSnapshot(layer)
  doc.drawOnLayer(layer, bbox, snapshot, (target) => {
    target.globalCompositeOperation = 'destination-out'
    target.drawImage(mask, bbox.x, bbox.y)
  })
  doc.commitSnapshot(layer, snapshot, '選択範囲を削除')
  emitPatchOrSnapshot(layer, raw)
  selectionPath = null
  transformSession = null
  notifySelection()
  emit('changed')
  requestRender()
}

function copySelection() {
  const doc = props.doc
  if (vectorSelection) {
    const obj = selectedVector()
    if (obj) vectorClipboard = cloneVector(obj)
    return
  }
  if (floating) {
    const f = floating
    const cos = Math.abs(Math.cos(f.rotation))
    const sin = Math.abs(Math.sin(f.rotation))
    const halfW = (f.w * Math.abs(f.scaleX)) / 2
    const halfH = (f.h * Math.abs(f.scaleY)) / 2
    const ex = cos * halfW + sin * halfH
    const ey = sin * halfW + cos * halfH
    const canvas = createCanvas(Math.ceil(ex * 2) + 2, Math.ceil(ey * 2) + 2)
    const target = requireCtx(canvas)
    target.translate(canvas.width / 2, canvas.height / 2)
    target.rotate(f.rotation)
    target.scale(f.scaleX, f.scaleY)
    target.drawImage(f.canvas, -f.w / 2, -f.h / 2)
    clipboard = { canvas }
    return
  }
  if (!selectionPath) return
  const layer = doc.activeLayer
  if (!layer) return
  const pathLocal = localPathForSelection(layer)
  if (!pathLocal) return
  const bounds = polygonBounds(pathLocal)
  if (!bounds) return
  const raw: Rect = {
    x: Math.floor(bounds.x),
    y: Math.floor(bounds.y),
    w: Math.ceil(bounds.x + bounds.w) - Math.floor(bounds.x),
    h: Math.ceil(bounds.y + bounds.h) - Math.floor(bounds.y),
  }
  const bbox = doc.clampLocalRect(raw)
  if (!bbox) return
  const mask = makeMask(pathLocal, bbox)
  const read = doc.readLocalRegion(layer, bbox)
  const rctx = requireCtx(read.canvas)
  rctx.globalCompositeOperation = 'destination-in'
  rctx.drawImage(mask, 0, 0)
  rctx.globalCompositeOperation = 'source-over'
  clipboard = { canvas: read.canvas }
}

function cutSelection() {
  copySelection()
  deleteSelection()
}

function pasteClipboard() {
  const doc = props.doc
  const activeLayer = doc.activeLayer
  if (vectorClipboard && activeLayer && activeLayer.kind === 'vector') {
    if (activeLayer.locked) return
    const copy = cloneVector(vectorClipboard)
    copy.id = newVectorId()
    copy.x += 24
    copy.y += 24
    vectorClipboard.x += 24
    vectorClipboard.y += 24
    const before = cloneVectors(activeLayer.vectors)
    activeLayer.vectors.push(copy)
    doc.commitVectors(activeLayer, before, '貼り付け')
    vectorSelection = { layer: activeLayer, id: copy.id }
    notifySelection()
    emit('snapshot-needed')
    emit('changed')
    requestRender()
    return
  }
  if (!clipboard) return
  if (floating) {
    commitFloating()
  } else if (selectionPath) {
    clearSelectionOnly()
  }
  const layer = doc.activeLayer
  if (!layer) return
  const canvas = clipboard.canvas
  const w = canvas.width
  const h = canvas.height
  const canvasEl = canvasRef.value
  const sw = canvasEl ? canvasEl.width / dpr : lastWidth
  const sh = canvasEl ? canvasEl.height / dpr : lastHeight
  const center = screenToDoc(sw / 2, sh / 2)
  const halfW = w / 2
  const halfH = h / 2
  const path: Point[] = [
    { x: center.x - halfW, y: center.y - halfH },
    { x: center.x + halfW, y: center.y - halfH },
    { x: center.x + halfW, y: center.y + halfH },
    { x: center.x - halfW, y: center.y + halfH },
  ]
  floating = {
    layer,
    canvas: cloneCanvas(canvas),
    w,
    h,
    cx: center.x,
    cy: center.y,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    path,
    originalCenter: center,
    originRect: null,
    liftSnapshot: null,
  }
  selectionPath = null
  notifySelection()
  requestRender()
}

function selectAll() {
  if (floating) {
    commitFloating()
  } else if (selectionPath) {
    clearSelectionOnly()
  }
  const doc = props.doc
  const layer = doc.activeLayer
  if (!layer) return
  if (layer.kind === 'vector') return
  let rect: Rect
  if (doc.mode === 'finite') {
    rect = { x: 0, y: 0, w: doc.width, h: doc.height }
  } else {
    rect =
      doc.layerWorldBounds(layer) ??
      visibleWorldRect()
  }
  selectionPath = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.w, y: rect.y },
    { x: rect.x + rect.w, y: rect.y + rect.h },
    { x: rect.x, y: rect.y + rect.h },
  ]
  notifySelection()
  requestRender()
}

function deselect() {
  if (vectorSelection) {
    clearVectorSelection()
    requestRender()
  } else if (floating) {
    commitFloating()
  } else if (selectionPath) {
    clearSelectionOnly()
  } else if (polygonPoints.length > 0) {
    polygonPoints = []
    polygonCursor = null
    notifySelection()
    requestRender()
  }
}

function rotateSelection(deg: number) {
  if (vectorSelection) {
    editSelectedVector((_layer, obj) => {
      obj.rotation += (deg * Math.PI) / 180
    }, '回転')
    return
  }
  if (!floating) {
    if (!selectionPath) return
    if (!liftSelection()) return
  }
  if (!floating) return
  floating.rotation += (deg * Math.PI) / 180
  notifySelection()
  requestRender()
}

function flipSelection(axis: 'horizontal' | 'vertical') {
  if (vectorSelection) {
    editSelectedVector((_layer, obj) => {
      if (axis === 'horizontal') obj.flipX = !obj.flipX
      else obj.flipY = !obj.flipY
    }, '反転')
    return
  }
  if (!floating) {
    if (!selectionPath) return
    if (!liftSelection()) return
  }
  if (!floating) return
  if (axis === 'horizontal') floating.scaleX *= -1
  else floating.scaleY *= -1
  notifySelection()
  requestRender()
}

function closePolygon() {
  if (polygonPoints.length >= 3) {
    selectionPath = polygonPoints.slice()
    polygonPoints = []
    polygonCursor = null
    notifySelection()
    requestRender()
  } else {
    polygonPoints = []
    polygonCursor = null
    notifySelection()
    requestRender()
  }
}

function beginTransform(kind: TransformKind, handle: string, world: Point, e: PointerEvent) {
  if (!floating) return
  const f = floating
  transformSession = {
    kind,
    handle,
    startWorld: world,
    startCenter: { x: f.cx, y: f.cy },
    startRotation: f.rotation,
    startScaleX: f.scaleX,
    startScaleY: f.scaleY,
    startPointerAngle: Math.atan2(world.y - f.cy, world.x - f.cx),
  }
  canvasRef.value?.setPointerCapture(e.pointerId)
  void kind
}

function updateTransform(world: Point, e: PointerEvent) {
  const session = transformSession
  const f = floating
  if (!session || !f) return
  const shift = e.shiftKey
  if (session.kind === 'move') {
    let dx = world.x - session.startWorld.x
    let dy = world.y - session.startWorld.y
    if (shift) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0
      else dx = 0
    }
    f.cx = session.startCenter.x + dx
    f.cy = session.startCenter.y + dy
    return
  }
  if (session.kind === 'rotate') {
    const angle = Math.atan2(world.y - f.cy, world.x - f.cx)
    let next = session.startRotation + (angle - session.startPointerAngle)
    if (shift) {
      const step = Math.PI / 12
      next = Math.round(next / step) * step
    }
    f.rotation = next
    return
  }

  const signX = session.handle.includes('e') ? 1 : session.handle.includes('w') ? -1 : 0
  const signY = session.handle.includes('s') ? 1 : session.handle.includes('n') ? -1 : 0
  const cos = Math.cos(f.rotation)
  const sin = Math.sin(f.rotation)
  const dx = world.x - f.cx
  const dy = world.y - f.cy
  const localX = dx * cos + dy * sin
  const localY = -dx * sin + dy * cos
  let newSx = f.scaleX
  let newSy = f.scaleY
  if (signX !== 0) newSx = localX / ((signX * f.w) / 2)
  if (signY !== 0) newSy = localY / ((signY * f.h) / 2)
  const minScale = 0.02
  if (signX !== 0 && Math.abs(newSx) < minScale) {
    newSx = Math.sign(newSx || 1) * minScale
  }
  if (signY !== 0 && Math.abs(newSy) < minScale) {
    newSy = Math.sign(newSy || 1) * minScale
  }
  if (shift && signX !== 0 && signY !== 0) {
    const m = Math.max(Math.abs(newSx), Math.abs(newSy))
    newSx = Math.sign(newSx || 1) * m
    newSy = Math.sign(newSy || 1) * m
  }
  const a0x = signX !== 0 ? (-signX * f.w) / 2 : 0
  const a0y = signY !== 0 ? (-signY * f.h) / 2 : 0
  const anchorWorld = {
    x: f.cx + (a0x * f.scaleX) * cos - (a0y * f.scaleY) * sin,
    y: f.cy + (a0x * f.scaleX) * sin + (a0y * f.scaleY) * cos,
  }
  f.cx = anchorWorld.x - ((a0x * newSx) * cos - (a0y * newSy) * sin)
  f.cy = anchorWorld.y - ((a0x * newSx) * sin + (a0y * newSy) * cos)
  f.scaleX = newSx
  f.scaleY = newSy
}

function stampAt(x: number, y: number, pressure: number) {
  const s = stroke
  if (!s) return
  const radius = pressureRadius(props.brushSize, pressure)
  for (const point of stampTargets(x, y)) {
    props.doc.paintStamp(
      s.layer,
      point.x,
      point.y,
      radius,
      props.color,
      props.hardness,
      props.flow * props.opacity,
      props.tool === 'eraser',
      s.snapshot
    )
    pendingStamps.push({ x: point.x, y: point.y, r: radius })
  }
}

function flushStrokeSegment() {
  if (!stroke || pendingStamps.length === 0) return
  emit('stroke-segment', {
    layerIndex: props.doc.layers.indexOf(stroke.layer),
    tool: props.tool === 'eraser' ? 'eraser' : 'brush',
    color: props.color,
    hardness: props.hardness,
    alpha: props.flow * props.opacity,
    stamps: pendingStamps,
  })
  pendingStamps = []
}

function handleStrokeMove(x: number, y: number, pressure: number) {
  const s = stroke
  if (!s) return

  let targetX = x
  let targetY = y
  if (props.stabilizer > 0) {
    const k = 1 - Math.min(0.95, props.stabilizer) * 0.9
    if (!s.smooth) {
      s.smooth = { x, y }
    } else {
      s.smooth.x += (x - s.smooth.x) * k
      s.smooth.y += (y - s.smooth.y) * k
    }
    targetX = s.smooth.x
    targetY = s.smooth.y
  }

  if (!s.last) {
    stampAt(targetX, targetY, pressure)
    s.last = { x: targetX, y: targetY, p: pressure }
    flushStrokeSegment()
    requestRender()
    return
  }

  const dx = targetX - s.last.x
  const dy = targetY - s.last.y
  const distance = Math.hypot(dx, dy)
  const step = Math.max(0.6, props.brushSize * Math.max(0.02, props.spacing))
  const steps = Math.min(2000, Math.max(1, Math.ceil(distance / step)))

  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps
    stampAt(
      s.last.x + dx * t,
      s.last.y + dy * t,
      s.last.p + (pressure - s.last.p) * t
    )
  }

  s.last = { x: targetX, y: targetY, p: pressure }
  flushStrokeSegment()
  requestRender()
}

function commitStroke() {
  if (!stroke) return
  if (!stroke.snapshot.empty) {
    props.doc.commitSnapshot(
      stroke.layer,
      stroke.snapshot,
      props.tool === 'eraser' ? '消しゴム' : 'ブラシ'
    )
    emit('changed')
  }
  stroke = null
  pendingStamps = []
  requestRender()
}

function beginStroke(e: PointerEvent) {
  const layer = props.doc.activeLayer
  if (!layer) return
  stroke = {
    layer,
    snapshot: new ChunkSnapshot(layer),
    last: null,
    smooth: null,
  }
  pendingStamps = []
  const p = docPoint(e)
  const pressure = pressureOf(e)
  stampAt(p.x, p.y, pressure)
  stroke.last = { x: p.x, y: p.y, p: pressure }
  stroke.smooth = { x: p.x, y: p.y }
  flushStrokeSegment()
  requestRender()
}

function fillAt(world: Point) {
  const doc = props.doc
  const layer = doc.activeLayer
  if (!layer) return
  const localX = world.x - layer.offsetX
  const localY = world.y - layer.offsetY
  let boundsWorld: Rect
  if (doc.mode === 'finite') {
    boundsWorld = {
      x: layer.offsetX,
      y: layer.offsetY,
      w: doc.width,
      h: doc.height,
    }
  } else {
    const view = visibleWorldRect()
    const margin = Math.max(view.w, view.h) * 0.15
    boundsWorld = {
      x: view.x - margin - layer.offsetX,
      y: view.y - margin - layer.offsetY,
      w: view.w + margin * 2,
      h: view.h + margin * 2,
    }
  }
  const rgb = hexToRgb(props.color)
  const rect = doc.fillLayer(
    layer,
    localX,
    localY,
    { ...rgb, a: Math.round(255 * props.opacity) },
    props.fillTolerance,
    boundsWorld
  )
  if (rect) {
    emitPatchOrSnapshot(layer, rect)
    emit('changed')
  }
  requestRender()
}

function pickAt(world: Point) {
  const data = props.doc.sampleColor(world.x, world.y)
  emit('picked-color', rgbaToHex(data.r, data.g, data.b))
}

function pointInSelection(world: Point): boolean {
  if (floating) {
    return pointInPolygon(world.x, world.y, floatingWorldPath(floating))
  }
  if (selectionPath) {
    return pointInPolygon(world.x, world.y, selectionPath)
  }
  return false
}

function startPointer(e: PointerEvent) {
  const pos = localPoint(e)
  cursorPos = pos
  const world = screenToDoc(pos.x, pos.y)

  const panTool = props.tool === 'hand' || spaceDown || e.button === 1
  if (panTool) {
    e.preventDefault()
    panning.value = true
    panLast = pos
    canvasRef.value?.setPointerCapture(e.pointerId)
    return
  }

  if (e.button === 2) {
    if (props.preferences.quickSwap && (props.tool === 'brush' || props.tool === 'eraser')) {
      emit('request-tool', props.tool === 'eraser' ? 'brush' : 'eraser')
    }
    return
  }

  if (e.button !== 0) return

  const active = props.doc.activeLayer

  if (props.tool === 'text') {
    e.preventDefault()
    if (textEditing.value) {
      commitText()
      return
    }
    startText(world)
    return
  }

  canvasRef.value?.setPointerCapture(e.pointerId)

  if (props.tool === 'brush' || props.tool === 'eraser') {
    if (!active || active.kind !== 'raster' || active.locked) return
    beginStroke(e)
    return
  }

  if (props.tool === 'pen') {
    if (!active) return
    if (active.kind !== 'vector') {
      props.doc.addLayer('vector')
      emit('changed')
    }
    const layer = props.doc.activeLayer
    if (!layer || layer.locked) return
    const local = { x: world.x - layer.offsetX, y: world.y - layer.offsetY }
    penPath = { layer, points: [local], current: local }
    requestRender()
    return
  }

  if (props.tool === 'shape') {
    if (!active || active.locked) return
    const layer = active
    const local = { x: world.x - layer.offsetX, y: world.y - layer.offsetY }
    shape = { layer, start: local, current: local, shift: e.shiftKey }
    requestRender()
    return
  }

  if (props.tool === 'gradient') {
    if (!active || active.kind !== 'raster' || active.locked) return
    gradient = { layer: active, start: world, current: world }
    requestRender()
    return
  }

  if (props.tool === 'bucket') {
    if (!active || active.kind !== 'raster' || active.locked) return
    fillAt(world)
    return
  }

  if (props.tool === 'eyedropper') {
    pickAt(world)
    return
  }

  if (props.tool === 'move') {
    handleMovePointerDown(e, pos, world)
    return
  }

  if (props.tool === 'select') {
    if (active && active.kind === 'vector') {
      handleVectorSelectPointerDown(pos, world, e)
    } else {
      handleSelectPointerDown(e, pos, world)
    }
  }
}

function handleSelectPointerDown(e: PointerEvent, pos: Point, world: Point) {
  const doc = props.doc
  const layer = doc.activeLayer
  if (!layer) return

  if (polygonPoints.length > 0) {
    const first = worldToScreen(polygonPoints[0].x, polygonPoints[0].y)
    if (
      polygonPoints.length >= 3 &&
      Math.hypot(pos.x - first.x, pos.y - first.y) <= 10
    ) {
      closePolygon()
      return
    }
    const last = polygonPoints[polygonPoints.length - 1]
    if (Math.hypot(world.x - last.x, world.y - last.y) > 2 / zoom.value) {
      polygonPoints.push(world)
    }
    polygonCursor = world
    notifySelection()
    requestRender()
    return
  }

  if (floating) {
    const handle = hitHandle(pos)
    if (handle) {
      beginTransform(handle === 'rotate' ? 'rotate' : 'resize', handle, world, e)
      return
    }
    if (pointInSelection(world)) {
      beginTransform('move', 'move', world, e)
      return
    }
    commitFloating()
  }

  if (selectionPath) {
    if (pointInSelection(world)) {
      if (liftSelection()) {
        beginTransform('move', 'move', world, e)
      }
      requestRender()
      return
    }
    clearSelectionOnly()
  }

  if (props.selectionMode === 'rectangle') {
    createSession = {
      mode: 'rectangle',
      start: world,
      points: [world, world, world, world],
      current: world,
    }
  } else if (props.selectionMode === 'free') {
    createSession = {
      mode: 'free',
      start: world,
      points: [world],
      current: world,
    }
  } else {
    polygonPoints = [world]
    polygonCursor = world
    notifySelection()
  }
  requestRender()
}

function movePointer(e: PointerEvent) {
  const pos = localPoint(e)
  cursorPos = pos
  const world = screenToDoc(pos.x, pos.y)
  emit('cursor-pos', world)

  if (panning.value) {
    panX.value += pos.x - panLast.x
    panY.value += pos.y - panLast.y
    panLast = pos
    scheduleViewState()
    requestRender()
    return
  }

  if (stroke) {
    handleStrokeMove(world.x, world.y, pressureOf(e))
    return
  }

  if (vectorTransform) {
    updateVectorTransform(world, e)
    requestRender()
    return
  }

  if (penPath) {
    const local = { x: world.x - penPath.layer.offsetX, y: world.y - penPath.layer.offsetY }
    penPath.current = local
    const last = penPath.points[penPath.points.length - 1]
    if (Math.hypot(local.x - last.x, local.y - last.y) > 3 / zoom.value) {
      penPath.points.push(local)
    }
    requestRender()
    return
  }

  if (gradient) {
    gradient.current = world
    requestRender()
    return
  }

  if (move) {
    props.doc.setLayerOffset(
      move.layer.id,
      Math.round(move.startOffsetX + world.x - move.start.x),
      Math.round(move.startOffsetY + world.y - move.start.y)
    )
    move.moved = true
    requestRender()
    return
  }

  if (shape) {
    shape.current = {
      x: world.x - shape.layer.offsetX,
      y: world.y - shape.layer.offsetY,
    }
    shape.shift = e.shiftKey
    requestRender()
    return
  }

  if (props.tool === 'eyedropper' && (e.buttons & 1) === 1) {
    pickAt(world)
  }

  if (props.tool === 'select' || props.tool === 'move') {
    if (transformSession) {
      updateTransform(world, e)
      requestRender()
      return
    }
  }

  if (props.tool === 'select') {
    if (createSession) {
      if (createSession.mode === 'rectangle') {
        createSession.current = world
        createSession.points = [
          { x: createSession.start.x, y: createSession.start.y },
          { x: world.x, y: createSession.start.y },
          { x: world.x, y: world.y },
          { x: createSession.start.x, y: world.y },
        ]
      } else {
        const last = createSession.points[createSession.points.length - 1]
        if (Math.hypot(world.x - last.x, world.y - last.y) > 2 / zoom.value) {
          createSession.points.push(world)
        }
        createSession.current = world
      }
      requestRender()
      return
    }
    if (polygonPoints.length > 0) {
      polygonCursor = world
      requestRender()
      return
    }
  }

  requestRender()
}

function finishShape() {
  if (!shape) return
  const s = shape
  shape = null
  const doc = props.doc
  const layer = s.layer
  const x0 = s.start.x
  const y0 = s.start.y
  const x1 = s.current.x
  const y1 = s.current.y
  const lineWidth =
    props.shapeKind === 'line' || props.shapeKind === 'arrow'
      ? Math.max(1, props.brushSize)
      : Math.max(1, props.brushSize * 0.35)
  const pad = lineWidth + 4
  const raw: Rect = {
    x: Math.floor(Math.min(x0, x1) - pad),
    y: Math.floor(Math.min(y0, y1) - pad),
    w: Math.ceil(Math.abs(x1 - x0) + pad * 2),
    h: Math.ceil(Math.abs(y1 - y0) + pad * 2),
  }
  if (Math.hypot(x1 - x0, y1 - y0) < 1 / zoom.value) {
    requestRender()
    return
  }
  if (layer.kind === 'vector') {
    let ex = x1
    let ey = y1
    if (s.shift) {
      const dx = x1 - x0
      const dy = y1 - y0
      if (props.shapeKind === 'line' || props.shapeKind === 'arrow') {
        const len = Math.hypot(dx, dy)
        const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
        ex = x0 + Math.cos(a) * len
        ey = y0 + Math.sin(a) * len
      } else {
        const m = Math.max(Math.abs(dx), Math.abs(dy))
        ex = x0 + (dx < 0 ? -m : m)
        ey = y0 + (dy < 0 ? -m : m)
      }
    }
    const rx = Math.min(x0, ex)
    const ry = Math.min(y0, ey)
    const w = Math.max(1, Math.abs(ex - x0))
    const h = Math.max(1, Math.abs(ey - y0))
    const isLine = props.shapeKind === 'line' || props.shapeKind === 'arrow'
    const obj: VectorObject = {
      id: newVectorId(),
      kind: props.shapeKind,
      x: rx,
      y: ry,
      w,
      h,
      rotation: 0,
      flipX: false,
      flipY: false,
      stroke: props.color,
      fill: isLine ? null : props.color,
      strokeWidth: isLine ? Math.max(1, props.brushSize) : 0,
      opacity: props.opacity,
      points: isLine
        ? [
            { x: (x0 - rx) / w, y: (y0 - ry) / h },
            { x: (ex - rx) / w, y: (ey - ry) / h },
          ]
        : undefined,
    }
    const before = cloneVectors(layer.vectors)
    layer.vectors.push(obj)
    doc.commitVectors(layer, before, '図形')
    vectorSelection = { layer, id: obj.id }
    notifySelection()
    emit('snapshot-needed')
    emit('changed')
    requestRender()
    return
  }
  const bbox = doc.clampLocalRect(raw)
  if (!bbox) {
    requestRender()
    return
  }
  const snapshot = new ChunkSnapshot(layer)
  doc.drawOnLayer(layer, bbox, snapshot, (target) => {
    drawShape(
      target,
      props.shapeKind,
      x0,
      y0,
      x1,
      y1,
      props.color,
      props.opacity,
      lineWidth,
      s.shift
    )
  })
  doc.commitSnapshot(layer, snapshot, '図形')
  emitPatchOrSnapshot(layer, raw)
  emit('changed')
  requestRender()
}

function finalizeCreateSession() {
  const session = createSession
  if (!session) return
  createSession = null
  if (session.mode === 'rectangle') {
    const rect = normalizeRect(
      session.start.x,
      session.start.y,
      session.current.x,
      session.current.y
    )
    if (rect.w * zoom.value < 3 || rect.h * zoom.value < 3) {
      requestRender()
      return
    }
    selectionPath = [
      { x: rect.x, y: rect.y },
      { x: rect.x + rect.w, y: rect.y },
      { x: rect.x + rect.w, y: rect.y + rect.h },
      { x: rect.x, y: rect.y + rect.h },
    ]
  } else {
    if (session.points.length < 3) {
      requestRender()
      return
    }
    const bounds = polygonBounds(session.points)
    if (!bounds || bounds.w * zoom.value < 3 || bounds.h * zoom.value < 3) {
      requestRender()
      return
    }
    selectionPath = session.points.slice()
  }
  notifySelection()
  requestRender()
}

function endPointer(e: PointerEvent) {
  if (panning.value) {
    panning.value = false
  }
  if (stroke) {
    commitStroke()
  }
  if (shape) {
    finishShape()
  }
  if (penPath) {
    finishPenPath()
  }
  if (vectorTransform) {
    commitVectorTransform()
  }
  if (gradient) {
    const g = gradient
    gradient = null
    applyGradient(g.start, g.current)
  }
  if (move) {
    props.doc.commitOffset(
      move.layer,
      move.startOffsetX,
      move.startOffsetY,
      move.layer.offsetX,
      move.layer.offsetY
    )
    if (move.moved) {
      const index = props.doc.layers.indexOf(move.layer)
      emit('layer-offset', index, move.layer.offsetX, move.layer.offsetY)
      emit('changed')
    }
    move = null
  }
  if (props.tool === 'select') {
    if (createSession) {
      if (createSession.mode === 'free') {
        createSession.current = screenToDoc(localPoint(e).x, localPoint(e).y)
      }
      finalizeCreateSession()
    }
    if (transformSession) {
      transformSession = null
      commitFloating()
    }
  } else if (props.tool === 'move') {
    if (transformSession) {
      transformSession = null
      commitFloating()
    }
  }
  try {
    canvasRef.value?.releasePointerCapture(e.pointerId)
  } catch {
    // pointer may already be released
  }
  requestRender()
}

function leaveCanvas() {
  cursorPos = null
  emit('cursor-pos', null)
  requestRender()
}

function onDoubleClick(e: MouseEvent) {
  if (props.tool !== 'select') return
  if (polygonPoints.length > 0 && polygonPoints.length >= 3) {
    e.preventDefault()
    closePolygon()
  } else if (polygonPoints.length > 0) {
    const world = docPoint(e)
    polygonPoints.push(world)
    closePolygon()
  }
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
  const pos = localPoint(e)
  if (e.altKey) {
    const dir = e.deltaY > 0 ? 1 : -1
    const step = e.shiftKey ? 15 : 5
    setRotationAt(rotationDeg.value + dir * step, pos)
    return
  }
  const factor = Math.exp(-e.deltaY * 0.0015)
  updateZoom(zoom.value * factor, pos)
}

function startText(world: Point) {
  const layer = props.doc.activeLayer
  if (!layer || layer.locked) return
  textAnchor.value = world
  textValue.value = ''
  textEditing.value = true
  void nextTick(() => {
    const area = textAreaRef.value
    if (area) {
      area.focus()
      area.value = ''
      resizeTextArea()
    }
  })
}

function fontPx() {
  return Math.max(12, Math.round(props.brushSize * 2))
}

function commitText() {
  if (!textEditing.value) return
  const anchor = textAnchor.value
  const text = textValue.value
  textEditing.value = false
  textAnchor.value = null
  textValue.value = ''
  if (!anchor || !text.trim()) {
    requestRender()
    return
  }
  const doc = props.doc
  const layer = doc.activeLayer
  if (!layer) return
  const px = fontPx()
  const font = `${px}px system-ui, -apple-system, 'Segoe UI', sans-serif`
  const measureCanvas = createCanvas(8, 8)
  const mctx = requireCtx(measureCanvas)
  mctx.font = font
  const lines = text.split('\n')
  let maxW = 0
  for (const line of lines) {
    maxW = Math.max(maxW, mctx.measureText(line).width)
  }
  const lineH = px * 1.3
  const localX = anchor.x - layer.offsetX
  const localY = anchor.y - layer.offsetY
  if (layer.kind === 'vector') {
    const obj: VectorObject = {
      id: newVectorId(),
      kind: 'text',
      x: localX,
      y: localY,
      w: Math.max(1, maxW),
      h: Math.max(1, lines.length * lineH),
      rotation: 0,
      flipX: false,
      flipY: false,
      stroke: props.color,
      fill: props.color,
      strokeWidth: 0,
      opacity: props.opacity,
      text,
      fontSize: px,
    }
    const before = cloneVectors(layer.vectors)
    layer.vectors.push(obj)
    doc.commitVectors(layer, before, 'テキスト')
    vectorSelection = { layer, id: obj.id }
    notifySelection()
    emit('snapshot-needed')
    emit('changed')
    requestRender()
    return
  }
  const raw: Rect = {
    x: Math.floor(localX - 4),
    y: Math.floor(localY - 4),
    w: Math.ceil(maxW + 12),
    h: Math.ceil(lines.length * lineH + 10),
  }
  const bbox = doc.clampLocalRect(raw)
  if (!bbox) return
  const snapshot = new ChunkSnapshot(layer)
  doc.drawOnLayer(layer, bbox, snapshot, (target) => {
    target.font = font
    target.fillStyle = props.color
    target.globalAlpha = props.opacity
    target.textBaseline = 'top'
    lines.forEach((line, i) => {
      target.fillText(line, localX, localY + i * lineH)
    })
  })
  doc.commitSnapshot(layer, snapshot, 'テキスト')
  emitPatchOrSnapshot(layer, raw)
  emit('changed')
  requestRender()
}

function cancelText() {
  textEditing.value = false
  textAnchor.value = null
  textValue.value = ''
  requestRender()
}

function onTextKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    cancelText()
    return
  }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault()
    commitText()
  }
}

function resizeTextArea() {
  const area = textAreaRef.value
  if (!area) return
  area.style.width = '20px'
  area.style.height = '20px'
  area.style.width = `${Math.max(80, area.scrollWidth + 6)}px`
  area.style.height = `${Math.max(fontPx() * 1.3 * zoom.value + 6, area.scrollHeight + 4)}px`
}

const textBoxStyle = computed(() => {
  const anchor = textAnchor.value
  if (!anchor) return {}
  const screen = worldToScreen(anchor.x, anchor.y)
  const size = Math.max(8, fontPx() * zoom.value)
  return {
    left: `${screen.x}px`,
    top: `${screen.y}px`,
    fontSize: `${size}px`,
    lineHeight: `${size * 1.3}px`,
    color: props.color,
  }
})

function drawRemoteViews(w: number, h: number) {
  if (!ctx || !props.preferences.showRemoteViews) return
  void w
  void h
  for (const view of props.remoteViews) {
    if (!view.points || view.points.length < 3) continue
    const pts = view.points.map((pt) => worldToScreen(pt.x, pt.y))
    const rgb = hexToRgb(view.color)
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(pts[0].x, pts[0].y)
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y)
    ctx.closePath()
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.06)`
    ctx.fill()
    ctx.setLineDash([7, 5])
    ctx.lineWidth = 1.5
    ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.8)`
    ctx.stroke()
    ctx.setLineDash([])
    ctx.font = '11px system-ui, sans-serif'
    const label = `${view.name} の表示範囲`
    const tw = ctx.measureText(label).width + 12
    const minX = Math.min(...pts.map((p) => p.x))
    const minY = Math.min(...pts.map((p) => p.y))
    const lx = clamp(minX + 4, 4, Math.max(4, lastWidth - tw - 4))
    const ly = clamp(minY + 4, 4, Math.max(4, lastHeight - 22))
    ctx.fillStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.85)`
    ctx.beginPath()
    ctx.roundRect(lx, ly, tw, 18, 4)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, lx + 6, ly + 13)
    ctx.restore()
  }
}

function drawRemoteCursorMarker(
  target: CanvasRenderingContext2D,
  p: Point,
  remote: RemoteCursor,
  r: number
) {
  const tool = remote.tool
  target.save()
  target.lineWidth = 1.8
  target.strokeStyle = remote.color
  target.fillStyle = remote.color
  target.globalAlpha = 0.9
  if (tool === 'brush') {
    target.beginPath()
    target.arc(p.x, p.y, r, 0, Math.PI * 2)
    target.globalAlpha = 0.18
    target.fill()
    target.globalAlpha = 0.9
    target.stroke()
    target.beginPath()
    target.arc(p.x, p.y, 1.8, 0, Math.PI * 2)
    target.fill()
  } else if (tool === 'pen') {
    target.beginPath()
    target.moveTo(p.x, p.y - r)
    target.lineTo(p.x + r * 0.8, p.y)
    target.lineTo(p.x, p.y + r)
    target.lineTo(p.x - r * 0.8, p.y)
    target.closePath()
    target.globalAlpha = 0.16
    target.fill()
    target.globalAlpha = 0.9
    target.stroke()
  } else if (tool === 'eraser') {
    target.setLineDash([4, 3])
    target.beginPath()
    target.arc(p.x, p.y, r, 0, Math.PI * 2)
    target.stroke()
    target.setLineDash([])
    const s = Math.min(4, r * 0.4)
    target.beginPath()
    target.moveTo(p.x - s, p.y - s)
    target.lineTo(p.x + s, p.y + s)
    target.moveTo(p.x + s, p.y - s)
    target.lineTo(p.x - s, p.y + s)
    target.stroke()
  } else if (tool === 'bucket') {
    const s = Math.max(6, Math.min(r, 20))
    target.beginPath()
    target.moveTo(p.x, p.y - s)
    target.lineTo(p.x + s * 0.8, p.y + s * 0.6)
    target.lineTo(p.x - s * 0.8, p.y + s * 0.6)
    target.closePath()
    target.globalAlpha = 0.16
    target.fill()
    target.globalAlpha = 0.9
    target.stroke()
  } else if (tool === 'gradient') {
    const s = Math.max(6, Math.min(r, 20))
    target.beginPath()
    target.rect(p.x - s * 0.7, p.y - s * 0.7, s * 1.4, s * 1.4)
    target.stroke()
    target.beginPath()
    target.moveTo(p.x - s * 0.7, p.y + s * 0.7)
    target.lineTo(p.x + s * 0.7, p.y - s * 0.7)
    target.stroke()
  } else if (tool === 'shape') {
    const s = Math.max(5, Math.min(r, 18))
    target.beginPath()
    target.rect(p.x - s, p.y - s, s * 2, s * 2)
    target.globalAlpha = 0.12
    target.fill()
    target.globalAlpha = 0.9
    target.stroke()
  } else if (tool === 'text') {
    const size = Math.max(14, Math.min(r * 1.4, 34))
    target.font = `bold ${size}px system-ui, sans-serif`
    target.textBaseline = 'middle'
    target.fillText('T', p.x - size * 0.3, p.y)
    target.strokeRect(p.x - size * 0.5, p.y - size * 0.6, size, size * 1.2)
  } else if (tool === 'select' || tool === 'move') {
    const s = Math.max(6, Math.min(r, 18))
    if (tool === 'select') {
      target.setLineDash([4, 3])
      target.strokeRect(p.x - s, p.y - s, s * 2, s * 2)
      target.setLineDash([])
    } else {
      target.beginPath()
      target.moveTo(p.x - s, p.y)
      target.lineTo(p.x + s, p.y)
      target.moveTo(p.x, p.y - s)
      target.lineTo(p.x, p.y + s)
      target.moveTo(p.x - s, p.y)
      target.lineTo(p.x - s + 4, p.y - 4)
      target.moveTo(p.x - s, p.y)
      target.lineTo(p.x - s + 4, p.y + 4)
      target.moveTo(p.x + s, p.y)
      target.lineTo(p.x + s - 4, p.y - 4)
      target.moveTo(p.x + s, p.y)
      target.lineTo(p.x + s - 4, p.y + 4)
      target.moveTo(p.x, p.y - s)
      target.lineTo(p.x - 4, p.y - s + 4)
      target.moveTo(p.x, p.y - s)
      target.lineTo(p.x + 4, p.y - s + 4)
      target.moveTo(p.x, p.y + s)
      target.lineTo(p.x - 4, p.y + s - 4)
      target.moveTo(p.x, p.y + s)
      target.lineTo(p.x + 4, p.y + s - 4)
      target.stroke()
    }
  } else if (tool === 'eyedropper') {
    const s = Math.max(6, Math.min(r, 16))
    target.beginPath()
    target.moveTo(p.x - s, p.y)
    target.lineTo(p.x + s, p.y)
    target.moveTo(p.x, p.y - s)
    target.lineTo(p.x, p.y + s)
    target.stroke()
  } else {
    target.beginPath()
    target.arc(p.x, p.y, 4.5, 0, Math.PI * 2)
    target.globalAlpha = 1
    target.fill()
    target.lineWidth = 1.5
    target.strokeStyle = 'rgba(255,255,255,0.9)'
    target.stroke()
  }
  target.restore()
}

function drawRemoteCursors(w: number, h: number) {
  if (!ctx || props.remoteCursors.length === 0) return
  for (const remote of props.remoteCursors) {
    const p = worldToScreen(remote.x, remote.y)
    if (p.x < -100 || p.y < -100 || p.x > w + 100 || p.y > h + 100) continue
    const size = remote.size > 0 ? remote.size : 16
    const maxR = Math.max(w, h) * 0.6
    const r = clamp((size * zoom.value) / 2, 3, maxR)
    drawRemoteCursorMarker(ctx, p, remote, r)
    ctx.save()
    ctx.font = '11px system-ui, sans-serif'
    let label = remote.name
    if (props.preferences.showRemoteCursorInfo && remote.tool) {
      const toolLabel = TOOL_LABELS[remote.tool] ?? remote.tool
      label = `${remote.name} · ${toolLabel} ${Math.round(size)}px`
    }
    const tw = ctx.measureText(label).width + 10
    let lx = p.x + 10
    if (lx + tw > w - 4) lx = Math.max(4, p.x - tw - 10)
    const ly = p.y + r + 6 + 18 > h - 4 ? Math.max(4, p.y - r - 24) : p.y + r + 6
    ctx.fillStyle = remote.color
    ctx.beginPath()
    ctx.roundRect(lx, ly, tw, 18, 4)
    ctx.fill()
    ctx.fillStyle = '#0a0a0a'
    ctx.fillText(label, lx + 5, ly + 13)
    ctx.restore()
  }
}

function drawVectorSelection() {
  if (!ctx) return
  const sel = vectorSelection
  const obj = selectedVector()
  if (!sel || !obj) return
  const layer = sel.layer
  const box = vectorWorldBox(layer, obj)
  const center = { x: box.cx, y: box.cy }
  const cornerScreen = (hx: number, hy: number) => {
    const w = transformLocal(center, box.rotation, 1, 1, (hx * box.w) / 2, (hy * box.h) / 2)
    return worldToScreen(w.x, w.y)
  }
  const corners = [
    cornerScreen(-1, -1),
    cornerScreen(1, -1),
    cornerScreen(1, 1),
    cornerScreen(-1, 1),
  ]
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(corners[0].x, corners[0].y)
  for (let i = 1; i < corners.length; i += 1) ctx.lineTo(corners[i].x, corners[i].y)
  ctx.closePath()
  ctx.fillStyle = 'rgba(76, 141, 255, 0.08)'
  ctx.fill()
  ctx.setLineDash([5, 4])
  ctx.lineWidth = 1
  ctx.strokeStyle = '#4c8dff'
  ctx.stroke()
  ctx.setLineDash([])
  const topWorld = vectorHandleWorld(layer, obj, 0, -1)
  const topScreen = worldToScreen(topWorld.x, topWorld.y)
  const rotScreen = vectorRotationHandleScreen(layer, obj)
  ctx.beginPath()
  ctx.moveTo(topScreen.x, topScreen.y)
  ctx.lineTo(rotScreen.x, rotScreen.y)
  ctx.strokeStyle = '#4c8dff'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(rotScreen.x, rotScreen.y, 5, 0, Math.PI * 2)
  ctx.fillStyle = '#f8f8f8'
  ctx.fill()
  ctx.strokeStyle = '#111'
  ctx.stroke()
  for (const handle of HANDLES) {
    const world = vectorHandleWorld(layer, obj, handle.x, handle.y)
    const p = worldToScreen(world.x, world.y)
    ctx.fillStyle = '#f8f8f8'
    ctx.fillRect(p.x - 4, p.y - 4, 8, 8)
    ctx.lineWidth = 1
    ctx.strokeStyle = '#111'
    ctx.strokeRect(p.x - 4, p.y - 4, 8, 8)
  }
  ctx.restore()
}

function drawSelectionOverlay(w: number, h: number) {
  if (!ctx) return
  void w
  void h
  if (polygonPoints.length > 0) {
    const preview = polygonCursor ? [...polygonPoints, polygonCursor] : polygonPoints
    strokeAnts(ctx, preview, false)
    for (const point of polygonPoints) {
      const p = worldToScreen(point.x, point.y)
      ctx.save()
      ctx.beginPath()
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2)
      ctx.fillStyle = '#fff'
      ctx.fill()
      ctx.lineWidth = 1
      ctx.strokeStyle = '#000'
      ctx.stroke()
      ctx.restore()
    }
  }
  if (createSession) {
    strokeAnts(
      ctx,
      createSession.points,
      createSession.mode === 'rectangle'
    )
  }
  const outline = floating ? floatingWorldPath(floating) : selectionPath
  if (outline) {
    if (outline.length >= 3) {
      ctx.save()
      drawPath(ctx, outline, true)
      ctx.fillStyle = 'rgba(91, 154, 126, 0.1)'
      ctx.fill()
      ctx.restore()
    }
    strokeAnts(ctx, outline, true)
  }
  if (floating) {
    const f = floating
    ctx.save()
    const topWorld = floatingHandleWorld(f, 0, -1)
    const topScreen = worldToScreen(topWorld.x, topWorld.y)
    const rotScreen = rotationHandleScreen(f)
    ctx.beginPath()
    ctx.moveTo(topScreen.x, topScreen.y)
    ctx.lineTo(rotScreen.x, rotScreen.y)
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(rotScreen.x, rotScreen.y, 5, 0, Math.PI * 2)
    ctx.fillStyle = '#f0f0f0'
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = '#111'
    ctx.stroke()
    for (const handle of HANDLES) {
      const world = floatingHandleWorld(f, handle.x, handle.y)
      const p = worldToScreen(world.x, world.y)
      ctx.fillStyle = '#f8f8f8'
      ctx.fillRect(p.x - 4, p.y - 4, 8, 8)
      ctx.lineWidth = 1
      ctx.strokeStyle = '#111'
      ctx.strokeRect(p.x - 4, p.y - 4, 8, 8)
    }
    ctx.restore()
  }
}

function render() {
  const canvas = canvasRef.value
  const doc = props.doc
  if (!ctx || !canvas) return

  const w = canvas.width / dpr
  const h = canvas.height / dpr

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  let clipBoard = false
  if (doc.mode === 'finite') {
    ctx.fillStyle = '#151515'
    ctx.fillRect(0, 0, w, h)
    const tl = worldToScreen(0, 0)
    const tr = worldToScreen(doc.width, 0)
    const br = worldToScreen(doc.width, doc.height)
    const bl = worldToScreen(0, doc.height)
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(tl.x, tl.y)
    ctx.lineTo(tr.x, tr.y)
    ctx.lineTo(br.x, br.y)
    ctx.lineTo(bl.x, bl.y)
    ctx.closePath()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)'
    ctx.shadowBlur = 24
    ctx.shadowOffsetY = 8
    ctx.fillStyle = '#151515'
    ctx.fill()
    ctx.restore()
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(tl.x, tl.y)
    ctx.lineTo(tr.x, tr.y)
    ctx.lineTo(br.x, br.y)
    ctx.lineTo(bl.x, bl.y)
    ctx.closePath()
    ctx.clip()
    clipBoard = true
    const pattern = getChecker(ctx)
    if (pattern) {
      ctx.fillStyle = pattern
      ctx.fillRect(0, 0, w, h)
    }
  } else {
    ctx.fillStyle = '#f1f1f1'
    ctx.fillRect(0, 0, w, h)
  }

  const view = visibleWorldRect()
  const margin = 4 / zoom.value

  ctx.save()
  ctx.translate(panX.value, panY.value)
  ctx.rotate(rad())
  ctx.scale(zoom.value, zoom.value)

  if (doc.mode === 'infinite') {
    const spacing = 80
    if (spacing * zoom.value >= 9) {
      const startX = Math.floor((view.x - margin) / spacing) * spacing
      const endX = view.x + view.w + margin
      const startY = Math.floor((view.y - margin) / spacing) * spacing
      const endY = view.y + view.h + margin
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.055)'
      ctx.lineWidth = 1 / zoom.value
      ctx.beginPath()
      for (let x = startX; x <= endX; x += spacing) {
        ctx.moveTo(x, startY)
        ctx.lineTo(x, endY)
      }
      for (let y = startY; y <= endY; y += spacing) {
        ctx.moveTo(startX, y)
        ctx.lineTo(endX, y)
      }
      ctx.stroke()
    }
  }

  if (doc.mode === 'finite' && doc.background === 'white') {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, doc.width, doc.height)
  }

  const pad = 0.6 / zoom.value
  const cull = {
    x: view.x - margin - pad,
    y: view.y - margin - pad,
    w: view.w + (margin + pad) * 2,
    h: view.h + (margin + pad) * 2,
  }

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'low'

  for (const layer of doc.layers) {
    if (!layer.visible || layer.opacity <= 0) continue
    ctx.globalAlpha = layer.opacity
    ctx.globalCompositeOperation = layer.blend
    for (const chunk of layer.chunks.values()) {
      const wx = chunk.cx * CHUNK_SIZE + layer.offsetX
      const wy = chunk.cy * CHUNK_SIZE + layer.offsetY
      if (
        wx + CHUNK_SIZE < cull.x ||
        wx > cull.x + cull.w ||
        wy + CHUNK_SIZE < cull.y ||
        wy > cull.y + cull.h
      ) {
        continue
      }
      ctx.drawImage(
        chunk.canvas,
        wx - pad,
        wy - pad,
        CHUNK_SIZE + pad * 2,
        CHUNK_SIZE + pad * 2
      )
    }
    if (layer.vectors.length > 0) {
      ctx.save()
      ctx.translate(layer.offsetX, layer.offsetY)
      drawVectorLayer(ctx, layer)
      ctx.restore()
    }
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  if (floating) {
    const f = floating
    ctx.save()
    ctx.translate(f.cx, f.cy)
    ctx.rotate(f.rotation)
    ctx.scale(f.scaleX, f.scaleY)
    ctx.drawImage(f.canvas, -f.w / 2, -f.h / 2)
    ctx.restore()
  }

  if (shape) {
    const ox = shape.layer.offsetX
    const oy = shape.layer.offsetY
    const lineWidth =
      props.shapeKind === 'line' || props.shapeKind === 'arrow'
        ? Math.max(1, props.brushSize)
        : Math.max(1, props.brushSize * 0.35)
    drawShape(
      ctx,
      props.shapeKind,
      shape.start.x + ox,
      shape.start.y + oy,
      shape.current.x + ox,
      shape.current.y + oy,
      props.color,
      props.opacity,
      lineWidth,
      shape.shift
    )
  }

  if (penPath) {
    const session = penPath
    ctx.save()
    ctx.translate(session.layer.offsetX, session.layer.offsetY)
    ctx.beginPath()
    ctx.moveTo(session.points[0].x, session.points[0].y)
    for (let i = 1; i < session.points.length; i += 1) {
      ctx.lineTo(session.points[i].x, session.points[i].y)
    }
    ctx.lineTo(session.current.x, session.current.y)
    ctx.lineWidth = Math.max(1, props.brushSize * 0.35)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = props.color
    ctx.globalAlpha = props.opacity
    ctx.stroke()
    ctx.restore()
  }

  if (gradient) {
    const g = gradient
    ctx.save()
    const dx = g.current.x - g.start.x
    const dy = g.current.y - g.start.y
    const radius = Math.hypot(dx, dy)
    ctx.setLineDash([6 / zoom.value, 4 / zoom.value])
    ctx.lineWidth = 1.5 / zoom.value
    ctx.strokeStyle = '#4c8dff'
    ctx.beginPath()
    ctx.moveTo(g.start.x, g.start.y)
    ctx.lineTo(g.current.x, g.current.y)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.arc(g.start.x, g.start.y, 4 / zoom.value, 0, Math.PI * 2)
    ctx.fillStyle = props.color
    ctx.fill()
    ctx.lineWidth = 1 / zoom.value
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
    if (props.gradientType === 'radial') {
      ctx.beginPath()
      ctx.arc(g.start.x, g.start.y, Math.max(1, radius), 0, Math.PI * 2)
      ctx.setLineDash([5 / zoom.value, 4 / zoom.value])
      ctx.strokeStyle = '#4c8dff'
      ctx.stroke()
    }
    ctx.restore()
  }

  if (props.symmetry !== 'none') {
    const doc = props.doc
    const cx = doc.mode === 'finite' ? doc.width / 2 : 0
    const cy = doc.mode === 'finite' ? doc.height / 2 : 0
    ctx.save()
    ctx.setLineDash([8 / zoom.value, 6 / zoom.value])
    ctx.lineWidth = 1.2 / zoom.value
    ctx.strokeStyle = 'rgba(76, 141, 255, 0.55)'
    ctx.beginPath()
    if (props.symmetry === 'horizontal' || props.symmetry === 'both') {
      ctx.moveTo(cx, view.y - margin)
      ctx.lineTo(cx, view.y + view.h + margin)
    }
    if (props.symmetry === 'vertical' || props.symmetry === 'both') {
      ctx.moveTo(view.x - margin, cy)
      ctx.lineTo(view.x + view.w + margin, cy)
    }
    ctx.stroke()
    ctx.restore()
  }

  ctx.restore()

  if (clipBoard) {
    ctx.restore()
    const tl = worldToScreen(0, 0)
    const tr = worldToScreen(doc.width, 0)
    const br = worldToScreen(doc.width, doc.height)
    const bl = worldToScreen(0, doc.height)
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(tl.x, tl.y)
    ctx.lineTo(tr.x, tr.y)
    ctx.lineTo(br.x, br.y)
    ctx.lineTo(bl.x, bl.y)
    ctx.closePath()
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
    ctx.stroke()
    ctx.restore()
  }

  drawRemoteViews(w, h)
  drawSelectionOverlay(w, h)
  drawVectorSelection()
  drawRemoteCursors(w, h)

  if (
    cursorPos &&
    !panning.value &&
    !move &&
    !shape &&
    (props.tool === 'brush' || props.tool === 'eraser')
  ) {
    const radius = Math.max(1.5, (props.brushSize * zoom.value) / 2)
    ctx.save()
    ctx.beginPath()
    ctx.arc(cursorPos.x, cursorPos.y, radius, 0, Math.PI * 2)
    ctx.lineWidth = 1.5
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(cursorPos.x, cursorPos.y, radius, 0, Math.PI * 2)
    ctx.lineWidth = 0.8
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
    ctx.stroke()
    ctx.restore()
  }
}

function resize() {
  const canvas = canvasRef.value
  const container = containerRef.value
  if (!canvas || !container) return

  const rect = container.getBoundingClientRect()
  const nextDpr = Math.min(window.devicePixelRatio || 1, 1.5)

  if (lastWidth > 0 && lastHeight > 0) {
    panX.value += (rect.width - lastWidth) / 2
    panY.value += (rect.height - lastHeight) / 2
  }

  dpr = nextDpr
  lastWidth = rect.width
  lastHeight = rect.height
  canvas.width = Math.max(1, Math.floor(rect.width * dpr))
  canvas.height = Math.max(1, Math.floor(rect.height * dpr))
  canvas.style.width = `${rect.width}px`
  canvas.style.height = `${rect.height}px`
  ctx = canvas.getContext('2d')
  checkerPattern = null
  scheduleViewState()
  requestRender()
}

function onKeyDown(e: KeyboardEvent) {
  if (e.code !== 'Space' || e.repeat) return
  const target = e.target as HTMLElement | null
  const tag = target?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  spaceDown = true
  e.preventDefault()
}

function onKeyUp(e: KeyboardEvent) {
  if (e.code === 'Space') spaceDown = false
}

function onSelectionKeyDown(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null
  if (target) {
    const tag = target.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
      return
    }
  }
  if (props.tool !== 'select' && props.tool !== 'move') return
  if (e.key === 'Escape') {
    if (vectorSelection) {
      clearVectorSelection()
      requestRender()
      e.preventDefault()
      return
    }
    if (polygonPoints.length > 0) {
      polygonPoints = []
      polygonCursor = null
      notifySelection()
      requestRender()
      e.preventDefault()
    } else if (floating) {
      cancelFloating()
      e.preventDefault()
    } else if (selectionPath) {
      clearSelectionOnly()
      e.preventDefault()
    }
    return
  }
  if (e.key === 'Enter') {
    if (polygonPoints.length > 0) {
      closePolygon()
      e.preventDefault()
      return
    }
    if (floating) {
      commitFloating()
      e.preventDefault()
      return
    }
    if (selectionPath) {
      clearSelectionOnly()
      e.preventDefault()
    }
    return
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (hasSelection()) {
      deleteSelection()
      e.preventDefault()
    }
  }
}

function onContextMenu(e: MouseEvent) {
  e.preventDefault()
}

function applyRemoteStroke(segment: RemoteStroke) {
  const doc = props.doc
  const layer = doc.layers[segment.layerIndex]
  if (!layer) return
  for (const item of segment.stamps) {
    doc.paintStamp(
      layer,
      item.x,
      item.y,
      item.r,
      segment.color,
      segment.hardness,
      segment.alpha,
      segment.tool === 'eraser'
    )
  }
  requestRender()
}

function applyRemoteOffset(index: number, x: number, y: number) {
  props.doc.setLayerOffsetByIndex(index, x, y)
  requestRender()
}

watch(
  () => props.doc,
  (next, prev) => {
    stroke = null
    move = null
    shape = null
    pendingStamps = []
    panning.value = false
    checkerPattern = null
    checkerTile = null
    textEditing.value = false
    textAnchor.value = null
    textValue.value = ''
    vectorSelection = null
    vectorTransform = null
    vectorClipboard = null
    clearSelectionState()
    if (
      !prev ||
      prev.width !== next.width ||
      prev.height !== next.height ||
      prev.mode !== next.mode
    ) {
      fitView()
    } else {
      requestRender()
    }
  }
)

watch(
  () => props.tool,
  (next) => {
    if (next !== 'select' && next !== 'move') {
      if (floating) commitFloating()
      else if (selectionPath || polygonPoints.length > 0) {
        selectionPath = null
        polygonPoints = []
        polygonCursor = null
        notifySelection()
      }
      createSession = null
      transformSession = null
      vectorSelection = null
      vectorTransform = null
      notifySelection()
    }
    if (next !== 'shape') shape = null
    if (next !== 'text' && textEditing.value) commitText()
    if (next !== 'pen') {
      penPath = null
    }
    if (next !== 'gradient') gradient = null
    requestRender()
  }
)

watch(
  () => props.doc.activeId,
  () => {
    if (floating && floating.layer.id !== props.doc.activeId) {
      commitFloating()
    }
    vectorSelection = null
    vectorTransform = null
    if (selectionPath || polygonPoints.length > 0) {
      selectionPath = null
      polygonPoints = []
      polygonCursor = null
      notifySelection()
    }
    requestRender()
  }
)

watch(
  () => [props.brushSize, props.selectionMode, props.shapeKind, props.color],
  () => {
    requestRender()
    if (textEditing.value) void nextTick(resizeTextArea)
  }
)

watch(
  () => props.remoteCursors,
  () => requestRender(),
  { deep: true }
)

watch(
  () => [props.remoteViews, props.preferences, props.symmetry, props.gradientType],
  () => requestRender(),
  { deep: true }
)

let observer: ResizeObserver | null = null

onMounted(() => {
  const container = containerRef.value
  resize()
  fitView()
  if (container) {
    observer = new ResizeObserver(() => {
      resize()
      if (!fitted) fitView()
    })
    observer.observe(container)
  }
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('keydown', onSelectionKeyDown)
})

onUnmounted(() => {
  observer?.disconnect()
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  window.removeEventListener('keydown', onSelectionKeyDown)
  if (frame) cancelAnimationFrame(frame)
  if (viewTimer) window.clearTimeout(viewTimer)
})

defineExpose({
  fitView,
  zoomBy,
  rotateBy,
  resetRotation,
  requestRender,
  applyRemoteStroke,
  applyRemoteOffset,
  selectAll,
  deselect,
  deleteSelection,
  copySelection,
  cutSelection,
  pasteClipboard,
  rotateSelection,
  flipSelection,
  commitSelection: () => commitFloating(),
  cancelSelection: () => {
    if (vectorSelection) {
      clearVectorSelection()
      requestRender()
    } else if (polygonPoints.length > 0) {
      polygonPoints = []
      polygonCursor = null
      notifySelection()
      requestRender()
    } else if (floating) cancelFloating()
    else if (selectionPath) clearSelectionOnly()
  },
  hasVectorSelection: () => Boolean(selectedVector()),
})
</script>

<template>
  <div ref="containerRef" class="canvas-container">
    <canvas
      ref="canvasRef"
      class="main-canvas"
      :class="{
        drawing: tool === 'brush' || tool === 'eraser',
        grab: tool === 'hand',
        grabactive: panning,
        move: tool === 'move',
        select: tool === 'select',
        text: tool === 'text',
      }"
      @pointerdown="startPointer"
      @pointermove="movePointer"
      @pointerup="endPointer"
      @pointercancel="endPointer"
      @pointerleave="leaveCanvas"
      @dblclick="onDoubleClick"
      @wheel.prevent="onWheel"
      @contextmenu="onContextMenu"
    />
    <textarea
      v-if="textEditing"
      ref="textAreaRef"
      v-model="textValue"
      class="text-overlay"
      :style="textBoxStyle"
      wrap="off"
      spellcheck="false"
      placeholder="テキスト入力"
      @input="resizeTextArea"
      @keydown="onTextKeyDown"
      @blur="commitText"
    ></textarea>
    <div class="zoom-badge">
      {{ Math.round(zoom * 100) }}%<template v-if="Math.abs(rotationDeg) > 0.01"> · {{ Math.round(rotationDeg) }}°</template>
    </div>
  </div>
</template>

<style scoped>
.canvas-container {
  width: 100%;
  height: 100%;
  position: relative;
  overflow: hidden;
  background: #151515;
}
.main-canvas {
  display: block;
  touch-action: none;
  cursor: crosshair;
}
.main-canvas.drawing {
  cursor: none;
}
.main-canvas.grab {
  cursor: grab;
}
.main-canvas.grabactive {
  cursor: grabbing;
}
.main-canvas.move {
  cursor: move;
}
.main-canvas.select {
  cursor: default;
}
.main-canvas.text {
  cursor: text;
}
.text-overlay {
  position: absolute;
  margin: 0;
  padding: 0;
  border: 1px dashed rgba(91, 154, 126, 0.9);
  background: rgba(0, 0, 0, 0.06);
  outline: none;
  resize: none;
  overflow: hidden;
  white-space: pre;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
  min-width: 60px;
  z-index: 5;
  transform: translateY(-2px);
}
.zoom-badge {
  position: absolute;
  bottom: 10px;
  left: 10px;
  background: rgba(0, 0, 0, 0.55);
  color: #ccc;
  font-size: 11px;
  padding: 3px 7px;
  border-radius: 4px;
  pointer-events: none;
  font-variant-numeric: tabular-nums;
}
</style>
