<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'

const props = defineProps<{
  tool: string
  color: string
  brushSize: number
  hardness: number
  opacity: number
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const containerRef = ref<HTMLDivElement | null>(null)

let ctx: CanvasRenderingContext2D | null = null
let isDrawing = false
let lastX = 0
let lastY = 0

function resize() {
  const canvas = canvasRef.value
  const container = containerRef.value
  if (!canvas || !container) return

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const rect = container.getBoundingClientRect()

  canvas.width = Math.floor(rect.width * dpr)
  canvas.height = Math.floor(rect.height * dpr)
  canvas.style.width = `${rect.width}px`
  canvas.style.height = `${rect.height}px`

  ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    // white-ish background like original grid feel
    ctx.fillStyle = '#fafafa'
    ctx.fillRect(0, 0, rect.width, rect.height)

    // subtle grid
    ctx.strokeStyle = 'rgba(0,0,0,0.04)'
    ctx.lineWidth = 1
    const step = 40
    for (let x = 0; x < rect.width; x += step) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, rect.height)
      ctx.stroke()
    }
    for (let y = 0; y < rect.height; y += step) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(rect.width, y)
      ctx.stroke()
    }
  }
}

function getPos(e: PointerEvent) {
  const canvas = canvasRef.value
  if (!canvas) return { x: 0, y: 0 }
  const rect = canvas.getBoundingClientRect()
  return {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
  }
}

function startDraw(e: PointerEvent) {
  if (props.tool !== 'brush' && props.tool !== 'eraser') return
  isDrawing = true
  const pos = getPos(e)
  lastX = pos.x
  lastY = pos.y
  canvasRef.value?.setPointerCapture(e.pointerId)
}

function draw(e: PointerEvent) {
  if (!isDrawing || !ctx) return
  const pos = getPos(e)

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = props.brushSize
  ctx.globalAlpha = props.opacity

  if (props.tool === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out'
    ctx.strokeStyle = 'rgba(0,0,0,1)'
  } else {
    ctx.globalCompositeOperation = 'source-over'
    ctx.strokeStyle = props.color
  }

  // simple hardness approximation via shadowBlur when soft
  if (props.hardness < 0.9 && props.tool === 'brush') {
    ctx.shadowColor = props.color
    ctx.shadowBlur = props.brushSize * (1 - props.hardness) * 0.6
  } else {
    ctx.shadowBlur = 0
  }

  ctx.beginPath()
  ctx.moveTo(lastX, lastY)
  ctx.lineTo(pos.x, pos.y)
  ctx.stroke()

  lastX = pos.x
  lastY = pos.y
}

function endDraw(e: PointerEvent) {
  isDrawing = false
  if (ctx) {
    ctx.shadowBlur = 0
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }
  try {
    canvasRef.value?.releasePointerCapture(e.pointerId)
  } catch {}
}

onMounted(() => {
  resize()
  window.addEventListener('resize', resize)
})

onUnmounted(() => {
  window.removeEventListener('resize', resize)
})

// re-draw background if needed later
watch(() => props.color, () => {})
</script>

<template>
  <div ref="containerRef" class="canvas-container">
    <canvas
      ref="canvasRef"
      class="main-canvas"
      @pointerdown="startDraw"
      @pointermove="draw"
      @pointerup="endDraw"
      @pointercancel="endDraw"
      @pointerleave="endDraw"
    />
  </div>
</template>

<style scoped>
.canvas-container {
  width: 100%;
  height: 100%;
  position: relative;
}
.main-canvas {
  display: block;
  touch-action: none;
  cursor: crosshair;
}
</style>
