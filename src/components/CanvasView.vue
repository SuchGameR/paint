<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, computed } from 'vue'

const props = defineProps<{
  tool: string
  color: string
  brushSize: number
  hardness: number
  opacity: number
}>()

const emit = defineEmits<{
  'update:zoom': [value: number]
  'cursor-pos': [pos: { x: number; y: number } | null]
}>()

const containerRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)

// Camera
const zoom = ref(1)
const panX = ref(0)
const panY = ref(0)

// Drawing surface (offscreen, large enough for practical infinite feel)
const SURFACE_SIZE = 4096
const surfaceOrigin = { x: -SURFACE_SIZE / 2, y: -SURFACE_SIZE / 2 }

let surface: HTMLCanvasElement | null = null
let surfaceCtx: CanvasRenderingContext2D | null = null
let ctx: CanvasRenderingContext2D | null = null
let dpr = 1

let isDrawing = false
let isPanning = false
let lastPointer = { x: 0, y: 0 }
let spacePressed = false

const minZoom = 0.1
const maxZoom = 16

function createSurface() {
  surface = document.createElement('canvas')
  surface.width = SURFACE_SIZE
  surface.height = SURFACE_SIZE
  surfaceCtx = surface.getContext('2d')
  if (surfaceCtx) {
    // transparent initially, we'll composite on white-ish bg in view
    surfaceCtx.clearRect(0, 0, SURFACE_SIZE, SURFACE_SIZE)
  }
}

function screenToWorld(sx: number, sy: number) {
  return {
    x: (sx - panX.value) / zoom.value,
    y: (sy - panY.value) / zoom.value,
  }
}

function worldToSurface(wx: number, wy: number) {
  return {
    x: wx - surfaceOrigin.x,
    y: wy - surfaceOrigin.y,
  }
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
  if (!ctx || !canvasRef.value || !surface) return

  const canvas = canvasRef.value
  const w = canvas.width / dpr
  const h = canvas.height / dpr

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)

  // Background
  ctx.fillStyle = '#f8f8f8'
  ctx.fillRect(0, 0, w, h)

  // Grid (world space)
  const gridSize = 40
  ctx.save()
  ctx.translate(panX.value, panY.value)
  ctx.scale(zoom.value, zoom.value)

  const startX = Math.floor((-panX.value / zoom.value) / gridSize) * gridSize
  const startY = Math.floor((-panY.value / zoom.value) / gridSize) * gridSize
  const endX = startX + w / zoom.value + gridSize * 2
  const endY = startY + h / zoom.value + gridSize * 2

  ctx.strokeStyle = 'rgba(0,0,0,0.06)'
  ctx.lineWidth = 1 / zoom.value

  for (let x = startX; x < endX; x += gridSize) {
    ctx.beginPath()
    ctx.moveTo(x, startY)
    ctx.lineTo(x, endY)
    ctx.stroke()
  }
  for (let y = startY; y < endY; y += gridSize) {
    ctx.beginPath()
    ctx.moveTo(startX, y)
    ctx.lineTo(endX, y)
    ctx.stroke()
  }

  // Origin crosshair (subtle)
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.25)'
  ctx.lineWidth = 1 / zoom.value
  ctx.beginPath()
  ctx.moveTo(-20, 0)
  ctx.lineTo(20, 0)
  ctx.moveTo(0, -20)
  ctx.lineTo(0, 20)
  ctx.stroke()

  // Draw surface
  ctx.drawImage(
    surface,
    surfaceOrigin.x,
    surfaceOrigin.y,
    SURFACE_SIZE,
    SURFACE_SIZE
  )

  ctx.restore()
}

function getLocalPos(e: PointerEvent) {
  const canvas = canvasRef.value
  if (!canvas) return { x: 0, y: 0 }
  const rect = canvas.getBoundingClientRect()
  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  }
}

function startPointer(e: PointerEvent) {
  const pos = getLocalPos(e)
  lastPointer = pos

  const isPanTool = props.tool === 'hand' || spacePressed || e.button === 1
  if (isPanTool) {
    isPanning = true
    canvasRef.value?.setPointerCapture(e.pointerId)
    return
  }

  if (props.tool === 'brush' || props.tool === 'eraser') {
    isDrawing = true
    canvasRef.value?.setPointerCapture(e.pointerId)
    drawStroke(pos, pos, e.pressure || 0.5)
  }
}

function movePointer(e: PointerEvent) {
  const pos = getLocalPos(e)

  // cursor world pos for status if needed
  const world = screenToWorld(pos.x, pos.y)
  emit('cursor-pos', world)

  if (isPanning) {
    const dx = pos.x - lastPointer.x
    const dy = pos.y - lastPointer.y
    panX.value += dx
    panY.value += dy
    lastPointer = pos
    render()
    return
  }

  if (isDrawing) {
    drawStroke(lastPointer, pos, e.pressure || 0.5)
    lastPointer = pos
  }
}

function endPointer(e: PointerEvent) {
  isDrawing = false
  isPanning = false
  try {
    canvasRef.value?.releasePointerCapture(e.pointerId)
  } catch {}
}

function drawStroke(from: { x: number; y: number }, to: { x: number; y: number }, pressure: number) {
  if (!surfaceCtx) return

  const wFrom = screenToWorld(from.x, from.y)
  const wTo = screenToWorld(to.x, to.y)
  const sFrom = worldToSurface(wFrom.x, wFrom.y)
  const sTo = worldToSurface(wTo.x, wTo.y)

  const size = Math.max(0.5, props.brushSize * (0.3 + pressure * 0.7))

  surfaceCtx.lineCap = 'round'
  surfaceCtx.lineJoin = 'round'
  surfaceCtx.lineWidth = size
  surfaceCtx.globalAlpha = props.opacity

  if (props.tool === 'eraser') {
    surfaceCtx.globalCompositeOperation = 'destination-out'
    surfaceCtx.strokeStyle = 'rgba(0,0,0,1)'
    surfaceCtx.shadowBlur = 0
  } else {
    surfaceCtx.globalCompositeOperation = 'source-over'
    surfaceCtx.strokeStyle = props.color

    if (props.hardness < 0.95) {
      surfaceCtx.shadowColor = props.color
      surfaceCtx.shadowBlur = size * (1 - props.hardness) * 0.8
    } else {
      surfaceCtx.shadowBlur = 0
    }
  }

  surfaceCtx.beginPath()
  surfaceCtx.moveTo(sFrom.x, sFrom.y)
  surfaceCtx.lineTo(sTo.x, sTo.y)
  surfaceCtx.stroke()

  surfaceCtx.shadowBlur = 0
  surfaceCtx.globalAlpha = 1
  surfaceCtx.globalCompositeOperation = 'source-over'

  render()
}

function onWheel(e: WheelEvent) {
  e.preventDefault()
  const pos = getLocalPos(e as unknown as PointerEvent)
  const worldBefore = screenToWorld(pos.x, pos.y)

  const delta = e.deltaY > 0 ? 0.9 : 1.1
  const next = Math.min(maxZoom, Math.max(minZoom, zoom.value * delta))
  zoom.value = next
  emit('update:zoom', zoom.value)

  // zoom around cursor
  panX.value = pos.x - worldBefore.x * zoom.value
  panY.value = pos.y - worldBefore.y * zoom.value

  render()
}

function onKeyDown(e: KeyboardEvent) {
  if (e.code === 'Space' && !e.repeat) {
    spacePressed = true
    e.preventDefault()
  }
}

function onKeyUp(e: KeyboardEvent) {
  if (e.code === 'Space') {
    spacePressed = false
  }
}

function resetView() {
  zoom.value = 1
  panX.value = 0
  panY.value = 0
  emit('update:zoom', 1)
  render()
}

defineExpose({ resetView, zoom, panX, panY })

onMounted(() => {
  createSurface()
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

watch(() => [props.color, props.brushSize, props.hardness], () => {
  // no full redraw needed
})
</script>

<template>
  <div ref="containerRef" class="canvas-container">
    <canvas
      ref="canvasRef"
      class="main-canvas"
      :class="{ panning: tool === 'hand' }"
      @pointerdown="startPointer"
      @pointermove="movePointer"
      @pointerup="endPointer"
      @pointercancel="endPointer"
      @wheel.prevent="onWheel"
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
  background: #171717;
}
.main-canvas {
  display: block;
  touch-action: none;
  cursor: crosshair;
}
.main-canvas.panning {
  cursor: grab;
}
.main-canvas.panning:active {
  cursor: grabbing;
}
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
