/** Simple high-quality brush stroke renderer (CPU). WebGPU path can replace this later. */

export interface BrushParams {
  color: string
  size: number
  hardness: number
  opacity: number
  erase?: boolean
}

export function drawBrushStroke(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  params: BrushParams,
  pressure = 0.5
) {
  const size = Math.max(0.5, params.size * (0.25 + pressure * 0.75))
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = size
  ctx.globalAlpha = params.opacity

  if (params.erase) {
    ctx.globalCompositeOperation = 'destination-out'
    ctx.strokeStyle = 'rgba(0,0,0,1)'
    ctx.shadowBlur = 0
  } else {
    ctx.globalCompositeOperation = 'source-over'
    ctx.strokeStyle = params.color
    if (params.hardness < 0.95) {
      ctx.shadowColor = params.color
      ctx.shadowBlur = size * (1 - params.hardness) * 0.9
    } else {
      ctx.shadowBlur = 0
    }
  }

  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.lineTo(to.x, to.y)
  ctx.stroke()
  ctx.restore()
}
