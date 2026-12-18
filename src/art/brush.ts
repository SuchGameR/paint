import { hexToRgb } from './util'

const tipCache = new Map<string, HTMLCanvasElement>()

function createTip(
  color: string,
  hardness: number,
  radius: number,
  eraser: boolean
): HTMLCanvasElement {
  const size = Math.max(3, Math.ceil(radius * 2) + 2)
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas

  const { r, g, b } = hexToRgb(color)
  const inner = Math.max(0, Math.min(0.98, hardness))
  const center = size / 2
  const gradient = ctx.createRadialGradient(center, center, 0, center, center, center)
  const tint = eraser ? '0,0,0' : `${r},${g},${b}`

  gradient.addColorStop(0, `rgba(${tint},1)`)
  gradient.addColorStop(inner, `rgba(${tint},1)`)
  gradient.addColorStop(1, `rgba(${tint},0)`)

  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)
  return canvas
}

export function stamp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  hardness: number,
  alpha: number,
  eraser: boolean
) {
  const r = Math.max(0.5, radius)
  const quantized = Math.max(0.5, Math.round(r * 2) / 2)
  const key = `${eraser ? 'e' : 'b'}|${color}|${hardness.toFixed(2)}|${quantized}`
  let tip = tipCache.get(key)
  if (!tip) {
    if (tipCache.size > 256) tipCache.clear()
    tip = createTip(color, hardness, quantized, eraser)
    tipCache.set(key, tip)
  }

  ctx.globalCompositeOperation = eraser ? 'destination-out' : 'source-over'
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha))
  const size = quantized * 2 + 2
  ctx.drawImage(tip, x - size / 2, y - size / 2, size, size)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

export function pressureRadius(size: number, pressure: number) {
  return Math.max(0.4, (size * (0.18 + 0.82 * pressure)) / 2)
}
