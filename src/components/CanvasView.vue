<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useAppStore } from '../stores/app'
import { useLayerStore } from '../stores/layers'
import { useHistoryStore } from '../stores/history'
import { drawBrushStroke } from '../engine/brush'

const app = useAppStore()
const layers = useLayerStore()
const history = useHistoryStore()

const containerRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

const SURFACE = 4096
const origin = { x: -SURFACE / 2, y: -SURFACE / 2 }

let ctx: CanvasRenderingContext2D | null = null
let dpr = 1
let panX = 0
let panY = 0
let isDrawing = false
let isPanning = false
let spacePressed = false
let lastPtr = { x: 0, y: 0 }
let strokeStartSnapshot: ImageData | null = null

const minZoom = 0.08
const maxZoom = 16

function screenToWorld(sx: number, sy: number) {
  return {
    x: (sx - panX) / app.zoom,
    y: (sy - panY) / app.zoom,
  }
}

function worldToSurface(wx: number, wy: number) {
  return { x: wx - origin.x, y: wy - origin.y }
}

function resize() {
  const canvas = canvasRef.value
  const container = containerRef.value
  if (!canvas || !container) return
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  const rect = container.getBoundingClientRect()
  canvas.width = Math.floor(rect.width * dpr)
  canvas.height = Math.floor(rect.height * dpr)
  canvas.style.width = `${rect.width}px`
  canvas.style.height = `${rect.height}px`
  ctx = canvas.getContext('2d')
  render()
}

function render() {
  if (!ctx || !canvasRef.value) return
  const canvas = canvasRef.value
  const w = canvas.width / dpr
  const h = canvas.height / dpr

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)

  // bg
  ctx.fillStyle = '#f4f4f5'
  ctx.fillRect(0, 0, w, h)

  ctx.save()
  ctx.translate(panX, panY)
  ctx.scale(app.zoom, app.zoom)

  // grid
  const step = 40
  const startX = Math.floor((-panX / app.zoom) / step) * step
  const startY = Math.floor((-panY / app.zoom) / step) * step
  const endX = startX + w / app.zoom + step * 2
  const endY = startY + h / app.zoom + step * 2
  ctx.strokeStyle = 'rgba(0,0,0,0.05)'
  ctx.lineWidth = 1 / app.zoom
  for (let x = startX; x < endX; x += step) {
    ctx.beginPath(); ctx.moveTo(x, startY); ctx.lineTo(x, endY); ctx.stroke()
  }
  for (let y = startY; y < endY; y += step) {
    ctx.beginPath(); ctx.moveTo(startX, y); ctx.lineTo(endX, y); ctx.stroke()
  }

  // origin
  ctx.strokeStyle = 'rgba(52,211,153,0.3)'
  ctx.beginPath()
  ctx.moveTo(-16, 0); ctx.lineTo(16, 0)
  ctx.moveTo(0, -16); ctx.lineTo(0, 16)
  ctx.stroke()

  // composite layers bottom → top
  for (const layer of layers.layers) {
    if (!layer.visible) continue
    ctx.globalAlpha = layer.opacity
    ctx.globalCompositeOperation = layer.blendMode as GlobalCompositeOperation
    ctx.drawImage(layer.canvas, origin.x, origin.y)
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'

  ctx.restore()
}

function getLocal(e: PointerEvent) {
  const canvas = canvasRef.value!
  const rect = canvas.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

function snapshotActive(): ImageData | null {
  const layer = layers.activeLayer
  if (!layer) return null
  // snapshot a reasonable region would be better; for now full (memory heavy but ok for prototype)
  try {
    return layer.ctx.getImageData(0, 0, layer.canvas.width, layer.canvas.height)
  } catch {
    return null
  }
}

function startPtr(e: PointerEvent) {
  const pos = getLocal(e)
  lastPtr = pos
  const pan = app.tool === 'hand' || spacePressed || e.button === 1
  if (pan) {
    isPanning = true
    canvasRef.value?.setPointerCapture(e.pointerId)
    return
  }
  if (app.tool === 'brush' || app.tool === 'eraser' || app.tool === 'pen') {
    const layer = layers.activeLayer
    if (!layer || layer.locked) return
    isDrawing = true
    strokeStartSnapshot = snapshotActive()
    canvasRef.value?.setPointerCapture(e.pointerId)
    paint(pos, pos, e.pressure || 0.5)
  }
}

function movePtr(e: PointerEvent) {
  const pos = getLocal(e)
  if (isPanning) {
    panX += pos.x - lastPtr.x
    panY += pos.y - lastPtr.y
    lastPtr = pos
    render()
    return
  }
  if (isDrawing) {
    paint(lastPtr, pos, e.pressure || 0.5)
    lastPtr = pos
  }
}

function endPtr(e: PointerEvent) {
  if (isDrawing && strokeStartSnapshot && layers.activeId) {
    history.push(layers.activeId, strokeStartSnapshot, 'Stroke')
  }
  isDrawing = false
  isPanning = false
  strokeStartSnapshot = null
  try { canvasRef.value?.releasePointerCapture(e.pointerId) } catch {}
}

function paint(from: { x: number; y: number }, to: { x: number; y: number }, pressure: number) {
  const layer = layers.activeLayer
  if (!layer) return
  const wFrom = screenToWorld(from.x, from.y)
  const wTo = screenToWorld(to.x, to.y)
  const sFrom = worldToSurface(wFrom.x, wFrom.y)
  const sTo = worldToSurface(wTo.x, wTo.y)

  drawBrushStroke(layer.ctx, sFrom, sTo, {
    color: app.color,
    size: app.tool === 'pen' ? Math.max(1, app.brushSize * 0.6) : app.brushSize,
    hardness: app.tool === 'pen' ? 1 : app.hardness,
    opacity: app.opacity,
    erase: app.tool === 'eraser',
  }, pressure)

  render()
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
  const pos = getLocal(e as unknown as PointerEvent)
  const before = screenToWorld(pos.x, pos.y)
  const factor = e.deltaY > 0 ? 0.9 : 1.1
  app.zoom = Math.min(maxZoom, Math.max(minZoom, app.zoom * factor))
  panX = pos.x - before.x * app.zoom
  panY = pos.y - before.y * app.zoom
  render()
}

function onKeyDown(e: KeyboardEvent) {
  if (e.code === 'Space' && !e.repeat) { spacePressed = true; e.preventDefault() }
}
function onKeyUp(e: KeyboardEvent) {
  if (e.code === 'Space') spacePressed = false
}

function resetView() {
  app.zoom = 1
  panX = 0
  panY = 0
  render()
}

function undo() {
  const entry = history.undo()
  if (!entry) return
  const layer = layers.layers.find(l => l.id === entry.layerId)
  if (!layer) return
  // save current for redo
  const current = snapshotActive()
  if (current) history.pushRedo({ layerId: entry.layerId, imageData: current, label: 'Redo' })
  layer.ctx.putImageData(entry.imageData, 0, 0)
  render()
}

function redo() {
  const entry = history.redo()
  if (!entry) return
  const layer = layers.layers.find(l => l.id === entry.layerId)
  if (!layer) return
  const current = snapshotActive()
  if (current) history.push(entry.layerId, current, 'Undo point')
  // actually the redo stack entry is the state to restore
  layer.ctx.putImageData(entry.imageData, 0, 0)
  render()
}

defineExpose({ resetView, undo, redo })

watch(() => layers.layers.map(l => l.visible + l.opacity), () => render())
watch(() => layers.activeId, () => render())

onMounted(() => {
  layers.initDefault()
  resize()
  window.addEventListener('resize', resize)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
})

onUnmounted(() => {
  window.removeEventListener('resize', resize)
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
})
</script>

<template>
  <div ref="containerRef" class="canvas-container">
    <canvas
      ref="canvasRef"
      class="main-canvas"
      :class="{ panning: app.tool === 'hand' }"
      @pointerdown="startPtr"
      @pointermove="movePtr"
      @pointerup="endPtr"
      @pointercancel="endPtr"
      @wheel.prevent="onWheel"
    />
    <div class="zoom-badge">{{ Math.round(app.zoom * 100) }}%</div>
  </div>
</template>

<style scoped>
.canvas-container {
  width: 100%;
  height: 100%;
  position: relative;
  overflow: hidden;
  background: #171717;
}
.main-canvas {
  display: block;
  touch-action: none;
  cursor: crosshair;
}
.main-canvas.panning { cursor: grab; }
.main-canvas.panning:active { cursor: grabbing; }
.zoom-badge {
  position: absolute;
  bottom: 12px;
  right: 12px;
  background: rgba(0, 0, 0, 0.65);
  color: #ccc;
  font-size: 11px;
  padding: 4px 8px;
  border-radius: 6px;
  pointer-events: none;
  font-variant-numeric: tabular-nums;
}
</style>
