<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { PaintDocument, TileSnapshot } from '../art/document'
import type {
  Layer,
  LayerPatch,
  Point,
  Rect,
  RemoteCursor,
  RemoteStroke,
  ToolId,
} from '../art/types'
import { pressureRadius, stamp } from '../art/brush'
import {
  clamp,
  expandRect,
  floodFill,
  hexToRgb,
  rgbaToHex,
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
  remoteCursors: RemoteCursor[]
}>()

const emit = defineEmits<{
  'update:zoom': [value: number]
  'cursor-pos': [pos: Point | null]
  'picked-color': [color: string]
  'stroke-segment': [segment: RemoteStroke]
  'layer-patch': [patch: LayerPatch]
  'layer-offset': [index: number, x: number, y: number]
  changed: []
}>()

const containerRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

const zoom = ref(1)
let panX = 0
let panY = 0
let lastWidth = 0
let lastHeight = 0
let dpr = 1
let ctx: CanvasRenderingContext2D | null = null
let checker: CanvasPattern | null = null
let frame = 0
let spaceDown = false
let cursorPos: Point | null = null
let fitted = false

const MIN_ZOOM = 0.03
const MAX_ZOOM = 32

interface StrokeSession {
  layer: Layer
  snapshot: TileSnapshot
  dirty: Rect | null
  liveDirty: Rect | null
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

let stroke: StrokeSession | null = null
let move: MoveSession | null = null
const panning = ref(false)
let panLast: Point = { x: 0, y: 0 }
let pendingStamps: { x: number; y: number; r: number }[] = []

function getChecker(target: CanvasRenderingContext2D) {
  if (checker) return checker
  const tile = document.createElement('canvas')
  tile.width = 24
  tile.height = 24
  const tctx = tile.getContext('2d')
  if (!tctx) return null
  tctx.fillStyle = '#d7d7d7'
  tctx.fillRect(0, 0, 24, 24)
  tctx.fillStyle = '#bfbfbf'
  tctx.fillRect(0, 0, 12, 12)
  tctx.fillRect(12, 12, 12, 12)
  checker = target.createPattern(tile, 'repeat')
  return checker
}

function union(a: Rect | null, b: Rect): Rect {
  if (!a) return b
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  const right = Math.max(a.x + a.w, b.x + b.w)
  const bottom = Math.max(a.y + a.h, b.y + b.h)
  return { x, y, w: right - x, h: bottom - y }
}

function screenToDoc(sx: number, sy: number): Point {
  return {
    x: (sx - panX) / zoom.value,
    y: (sy - panY) / zoom.value,
  }
}

function localPoint(e: PointerEvent | WheelEvent): Point {
  const canvas = canvasRef.value
  if (!canvas) return { x: 0, y: 0 }
  const rect = canvas.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

function docPoint(e: PointerEvent): Point {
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

function drawRemoteCursors(w: number, h: number) {
  if (!ctx || props.remoteCursors.length === 0) return
  for (const remote of props.remoteCursors) {
    const sx = panX + remote.x * zoom.value
    const sy = panY + remote.y * zoom.value
    if (sx < -40 || sy < -40 || sx > w + 40 || sy > h + 40) continue
    ctx.save()
    ctx.beginPath()
    ctx.arc(sx, sy, 4.5, 0, Math.PI * 2)
    ctx.fillStyle = remote.color
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.stroke()
    ctx.font = '11px system-ui, sans-serif'
    const label = remote.name
    const tw = ctx.measureText(label).width + 10
    ctx.fillStyle = remote.color
    ctx.beginPath()
    ctx.roundRect(sx + 8, sy - 10, tw, 18, 4)
    ctx.fill()
    ctx.fillStyle = '#0a0a0a'
    ctx.fillText(label, sx + 13, sy + 3)
    ctx.restore()
  }
}

function render() {
  const canvas = canvasRef.value
  const doc = props.doc
  if (!ctx || !canvas) return
  if (doc.dirty) doc.recompose()

  const w = canvas.width / dpr
  const h = canvas.height / dpr

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  const dx = panX
  const dy = panY
  const dw = doc.width * zoom.value
  const dh = doc.height * zoom.value

  if (doc.mode === 'infinite') {
    ctx.fillStyle = '#f1f1f1'
    ctx.fillRect(0, 0, w, h)

    const spacing = 80 * zoom.value
    if (spacing >= 9) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.055)'
      ctx.lineWidth = 1
      ctx.beginPath()
      const offsetX = ((dx % spacing) + spacing) % spacing
      for (let x = offsetX; x < w; x += spacing) {
        const px = Math.round(x) + 0.5
        ctx.moveTo(px, 0)
        ctx.lineTo(px, h)
      }
      const offsetY = ((dy % spacing) + spacing) % spacing
      for (let y = offsetY; y < h; y += spacing) {
        const py = Math.round(y) + 0.5
        ctx.moveTo(0, py)
        ctx.lineTo(w, py)
      }
      ctx.stroke()
    }

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'low'
    ctx.drawImage(doc.composite, dx, dy, dw, dh)
  } else {
    ctx.fillStyle = '#151515'
    ctx.fillRect(0, 0, w, h)

    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)'
    ctx.shadowBlur = 24
    ctx.shadowOffsetY = 8
    ctx.fillStyle = '#151515'
    ctx.fillRect(dx, dy, dw, dh)
    ctx.restore()

    ctx.save()
    ctx.beginPath()
    ctx.rect(dx, dy, dw, dh)
    ctx.clip()
    const pattern = getChecker(ctx)
    if (pattern) {
      ctx.fillStyle = pattern
      ctx.fillRect(dx, dy, dw, dh)
    }
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'low'
    ctx.drawImage(doc.composite, dx, dy, dw, dh)
    ctx.restore()

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)'
    ctx.lineWidth = 1
    ctx.strokeRect(dx + 0.5, dy + 0.5, dw - 1, dh - 1)
  }

  drawRemoteCursors(w, h)

  if (
    cursorPos &&
    !panning.value &&
    !move &&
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
    panX += (rect.width - lastWidth) / 2
    panY += (rect.height - lastHeight) / 2
  }

  dpr = nextDpr
  lastWidth = rect.width
  lastHeight = rect.height
  canvas.width = Math.max(1, Math.floor(rect.width * dpr))
  canvas.height = Math.max(1, Math.floor(rect.height * dpr))
  canvas.style.width = `${rect.width}px`
  canvas.style.height = `${rect.height}px`
  ctx = canvas.getContext('2d')
  requestRender()
}

function fitView() {
  const container = containerRef.value
  const doc = props.doc
  if (!container) return
  const rect = container.getBoundingClientRect()
  if (doc.mode === 'infinite') {
    zoom.value = 1
    panX = rect.width / 2 - (doc.width / 2) * zoom.value
    panY = rect.height / 2 - (doc.height / 2) * zoom.value
  } else {
    const pad = 64
    const scale = Math.min(
      (rect.width - pad) / doc.width,
      (rect.height - pad) / doc.height
    )
    zoom.value = clamp(scale, MIN_ZOOM, 8)
    panX = (rect.width - doc.width * zoom.value) / 2
    panY = (rect.height - doc.height * zoom.value) / 2
  }
  fitted = true
  emit('update:zoom', zoom.value)
  requestRender()
}

function updateZoom(next: number, anchor: Point) {
  const before = screenToDoc(anchor.x, anchor.y)
  zoom.value = clamp(next, MIN_ZOOM, MAX_ZOOM)
  panX = anchor.x - before.x * zoom.value
  panY = anchor.y - before.y * zoom.value
  emit('update:zoom', zoom.value)
  requestRender()
}

function zoomBy(factor: number) {
  const container = containerRef.value
  if (!container) return
  const rect = container.getBoundingClientRect()
  updateZoom(zoom.value * factor, { x: rect.width / 2, y: rect.height / 2 })
}

function stampAt(x: number, y: number, pressure: number) {
  const s = stroke
  if (!s) return
  const radius = pressureRadius(props.brushSize, pressure)
  const rect = expandRect(null, x, y, radius + 2)
  s.snapshot.capture(s.layer, rect)
  stamp(
    s.layer.ctx,
    x,
    y,
    radius,
    props.color,
    props.hardness,
    props.flow * props.opacity,
    props.tool === 'eraser'
  )
  s.dirty = union(s.dirty, rect)
  s.liveDirty = union(s.liveDirty, rect)
  pendingStamps.push({ x, y, r: radius })
}

function flushLiveDirty() {
  if (stroke?.liveDirty) {
    props.doc.markDirty(stroke.liveDirty)
    stroke.liveDirty = null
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
    flushLiveDirty()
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
  flushLiveDirty()
  flushStrokeSegment()
  requestRender()
}

function commitStroke() {
  if (!stroke) return
  flushLiveDirty()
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
    snapshot: new TileSnapshot(512),
    dirty: null,
    liveDirty: null,
    last: null,
    smooth: null,
  }
  pendingStamps = []
  const p = docPoint(e)
  const pressure = pressureOf(e)
  stampAt(p.x, p.y, pressure)
  stroke.last = { x: p.x, y: p.y, p: pressure }
  stroke.smooth = { x: p.x, y: p.y }
  flushLiveDirty()
  flushStrokeSegment()
  requestRender()
}

function fillAt(e: PointerEvent) {
  const doc = props.doc
  const layer = doc.activeLayer
  if (!layer) return
  const p = docPoint(e)
  const x = Math.floor(p.x)
  const y = Math.floor(p.y)
  if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return

  const snapshot = new TileSnapshot(512)
  snapshot.capture(layer, { x: 0, y: 0, w: doc.width, h: doc.height })
  const color = hexToRgb(props.color)
  const rect = floodFill(
    layer.ctx,
    doc.width,
    doc.height,
    x,
    y,
    { ...color, a: Math.round(255 * props.opacity) },
    32
  )
  if (rect) {
    doc.commitSnapshot(layer, snapshot, '塗りつぶし')
    const patch = doc.createPatch(layer, rect)
    if (patch) emit('layer-patch', patch)
    emit('changed')
  }
  requestRender()
}

function pickAt(e: PointerEvent) {
  const doc = props.doc
  if (doc.dirty) doc.recompose()
  const p = docPoint(e)
  const x = Math.floor(p.x)
  const y = Math.floor(p.y)
  if (x < 0 || y < 0 || x >= doc.width || y >= doc.height) return
  const cctx = doc.composite.getContext('2d')
  if (!cctx) return
  const data = cctx.getImageData(x, y, 1, 1).data
  const hex = rgbaToHex(data[0], data[1], data[2])
  emit('picked-color', hex)
}

function startPointer(e: PointerEvent) {
  const pos = localPoint(e)
  cursorPos = pos

  const panTool = props.tool === 'hand' || spaceDown || e.button === 1

  if (panTool) {
    e.preventDefault()
    panning.value = true
    panLast = pos
    canvasRef.value?.setPointerCapture(e.pointerId)
    return
  }

  if (e.button !== 0) return
  canvasRef.value?.setPointerCapture(e.pointerId)

  if (props.tool === 'brush' || props.tool === 'eraser') {
    beginStroke(e)
    return
  }

  if (props.tool === 'bucket') {
    fillAt(e)
    return
  }

  if (props.tool === 'eyedropper') {
    pickAt(e)
    return
  }

  if (props.tool === 'move') {
    const layer = props.doc.activeLayer
    if (!layer) return
    move = {
      layer,
      start: docPoint(e),
      startOffsetX: layer.offsetX,
      startOffsetY: layer.offsetY,
      moved: false,
    }
  }
}

function movePointer(e: PointerEvent) {
  const pos = localPoint(e)
  cursorPos = pos
  const world = screenToDoc(pos.x, pos.y)
  emit('cursor-pos', world)

  if (panning.value) {
    panX += pos.x - panLast.x
    panY += pos.y - panLast.y
    panLast = pos
    requestRender()
    return
  }

  if (stroke) {
    handleStrokeMove(world.x, world.y, pressureOf(e))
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

  if (props.tool === 'eyedropper' && (e.buttons & 1) === 1) {
    pickAt(e)
  }

  requestRender()
}

function endPointer(e: PointerEvent) {
  if (panning.value) {
    panning.value = false
  }
  if (stroke) {
    commitStroke()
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

function onWheel(e: WheelEvent) {
  e.preventDefault()
  const pos = localPoint(e)
  const factor = Math.exp(-e.deltaY * 0.0015)
  updateZoom(zoom.value * factor, pos)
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

function onContextMenu(e: MouseEvent) {
  e.preventDefault()
}

function applyRemoteStroke(segment: RemoteStroke) {
  const doc = props.doc
  const layer = doc.layers[segment.layerIndex]
  if (!layer) return
  let rect: Rect | null = null
  for (const item of segment.stamps) {
    stamp(
      layer.ctx,
      item.x,
      item.y,
      item.r,
      segment.color,
      segment.hardness,
      segment.alpha,
      segment.tool === 'eraser'
    )
    rect = union(rect, expandRect(null, item.x, item.y, item.r + 2))
  }
  if (rect) {
    doc.markLayerChanged(layer, rect)
    requestRender()
  }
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
    pendingStamps = []
    panning.value = false
    checker = null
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
  () => [props.tool, props.brushSize],
  () => requestRender()
)

watch(
  () => props.remoteCursors,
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
})

onUnmounted(() => {
  observer?.disconnect()
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  if (frame) cancelAnimationFrame(frame)
})

defineExpose({
  fitView,
  zoomBy,
  requestRender,
  applyRemoteStroke,
  applyRemoteOffset,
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
      }"
      @pointerdown="startPointer"
      @pointermove="movePointer"
      @pointerup="endPointer"
      @pointercancel="endPointer"
      @pointerleave="leaveCanvas"
      @wheel.prevent="onWheel"
      @contextmenu="onContextMenu"
    />
    <div class="zoom-badge">{{ Math.round(zoom * 100) }}%</div>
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
