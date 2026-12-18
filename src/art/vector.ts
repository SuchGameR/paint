import type { Layer, Point, Rect, VectorObject } from './types'

let vectorSequence = 0

export function newVectorId() {
  vectorSequence += 1
  return `vec-${Date.now().toString(36)}-${vectorSequence}`
}

export function cloneVector(obj: VectorObject): VectorObject {
  return {
    ...obj,
    points: obj.points ? obj.points.map((p) => ({ x: p.x, y: p.y })) : undefined,
  }
}

export function cloneVectors(objs: VectorObject[]): VectorObject[] {
  return objs.map(cloneVector)
}

function starPoints(w: number, h: number) {
  const cx = w / 2
  const cy = h / 2
  const rx = w / 2
  const ry = h / 2
  const outer = Math.max(rx, ry)
  const inner = outer * 0.42
  const pts: Point[] = []
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2
    const r = i % 2 === 0 ? outer : inner
    pts.push({ x: cx + Math.cos(angle) * r * (rx / outer || 1), y: cy + Math.sin(angle) * r * (ry / outer || 1) })
  }
  return pts
}

function polygonPoints(w: number, h: number, sides: number) {
  const cx = w / 2
  const cy = h / 2
  const pts: Point[] = []
  for (let i = 0; i < sides; i += 1) {
    const a = (i / sides) * Math.PI * 2 - Math.PI / 2
    pts.push({ x: cx + Math.cos(a) * (w / 2), y: cy + Math.sin(a) * (h / 2) })
  }
  return pts
}

function traceNormalized(ctx: CanvasRenderingContext2D, pts: Point[], w: number, h: number, closed: boolean) {
  if (pts.length === 0) return
  const scaled = pts.map((p) => ({ x: p.x * w, y: p.y * h }))
  ctx.beginPath()
  ctx.moveTo(scaled[0].x, scaled[0].y)
  if (scaled.length === 2) {
    ctx.lineTo(scaled[1].x, scaled[1].y)
  } else {
    for (let i = 1; i < scaled.length - 1; i += 1) {
      const midX = (scaled[i].x + scaled[i + 1].x) / 2
      const midY = (scaled[i].y + scaled[i + 1].y) / 2
      ctx.quadraticCurveTo(scaled[i].x, scaled[i].y, midX, midY)
    }
    const last = scaled[scaled.length - 1]
    const prev = scaled[scaled.length - 2]
    ctx.quadraticCurveTo(prev.x, prev.y, last.x, last.y)
  }
  if (closed) ctx.closePath()
}

function traceShape(ctx: CanvasRenderingContext2D, obj: VectorObject) {
  const w = obj.w
  const h = obj.h
  const kind = obj.kind
  if (kind === 'path' || kind === 'line' || kind === 'arrow') {
    const pts = obj.points && obj.points.length >= 2
      ? obj.points
      : [{ x: 0, y: 0 }, { x: 1, y: 1 }]
    traceNormalized(ctx, pts, w, h, Boolean(obj.closed))
    return
  }
  ctx.beginPath()
  if (kind === 'rect' || kind === 'roundrect') {
    const r = kind === 'roundrect' ? Math.min(Math.abs(w), Math.abs(h)) * 0.15 : 0
    ctx.moveTo(r, 0)
    ctx.lineTo(w - r, 0)
    ctx.quadraticCurveTo(w, 0, w, r)
    ctx.lineTo(w, h - r)
    ctx.quadraticCurveTo(w, h, w - r, h)
    ctx.lineTo(r, h)
    ctx.quadraticCurveTo(0, h, 0, h - r)
    ctx.lineTo(0, r)
    ctx.quadraticCurveTo(0, 0, r, 0)
    ctx.closePath()
    return
  }
  if (kind === 'ellipse') {
    ctx.ellipse(w / 2, h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2)
    return
  }
  if (kind === 'triangle') {
    ctx.moveTo(w / 2, 0)
    ctx.lineTo(w, h)
    ctx.lineTo(0, h)
    ctx.closePath()
    return
  }
  if (kind === 'diamond') {
    ctx.moveTo(w / 2, 0)
    ctx.lineTo(w, h / 2)
    ctx.lineTo(w / 2, h)
    ctx.lineTo(0, h / 2)
    ctx.closePath()
    return
  }
  if (kind === 'star') {
    const pts = starPoints(w, h)
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
    ctx.closePath()
    return
  }
  if (kind === 'pentagon') {
    const pts = polygonPoints(w, h, 5)
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)))
    ctx.closePath()
  }
}

function drawArrowHead(ctx: CanvasRenderingContext2D, obj: VectorObject) {
  const pts = obj.points && obj.points.length >= 2 ? obj.points : [{ x: 0, y: 0 }, { x: 1, y: 1 }]
  const a = pts[pts.length - 2]
  const b = pts[pts.length - 1]
  const ax = a.x * obj.w
  const ay = a.y * obj.h
  const bx = b.x * obj.w
  const by = b.y * obj.h
  const angle = Math.atan2(by - ay, bx - ax)
  const head = Math.max(10, obj.strokeWidth * 2.4)
  ctx.beginPath()
  ctx.moveTo(bx, by)
  ctx.lineTo(bx - head * Math.cos(angle - 0.42), by - head * Math.sin(angle - 0.42))
  ctx.moveTo(bx, by)
  ctx.lineTo(bx - head * Math.cos(angle + 0.42), by - head * Math.sin(angle + 0.42))
  ctx.stroke()
}

export function drawVectorObject(ctx: CanvasRenderingContext2D, obj: VectorObject) {
  ctx.save()
  ctx.globalAlpha *= Math.max(0, Math.min(1, obj.opacity ?? 1))
  ctx.translate(obj.x + obj.w / 2, obj.y + obj.h / 2)
  if (obj.rotation) ctx.rotate(obj.rotation)
  if (obj.flipX || obj.flipY) ctx.scale(obj.flipX ? -1 : 1, obj.flipY ? -1 : 1)
  ctx.translate(-obj.w / 2, -obj.h / 2)

  if (obj.kind === 'text') {
    const size = obj.fontSize || 24
    ctx.font = `${size}px system-ui, -apple-system, "Segoe UI", sans-serif`
    ctx.textBaseline = 'top'
    ctx.fillStyle = obj.fill || obj.stroke || '#171717'
    const lines = (obj.text || '').split('\n')
    const lineH = size * 1.3
    lines.forEach((line, i) => {
      ctx.fillText(line, 0, i * lineH)
    })
    ctx.restore()
    return
  }

  ctx.strokeStyle = obj.stroke
  ctx.fillStyle = obj.fill || obj.stroke
  ctx.lineWidth = Math.max(0.01, obj.strokeWidth)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  traceShape(ctx, obj)
  if (obj.fill) ctx.fill()
  if (obj.strokeWidth > 0) {
    ctx.stroke()
    if (obj.kind === 'arrow') drawArrowHead(ctx, obj)
  }
  ctx.restore()
}

export function drawVectorLayer(ctx: CanvasRenderingContext2D, layer: Layer) {
  for (const obj of layer.vectors) {
    drawVectorObject(ctx, obj)
  }
}

function rotatedCorners(obj: VectorObject): Point[] {
  const cx = obj.x + obj.w / 2
  const cy = obj.y + obj.h / 2
  const cos = Math.cos(obj.rotation || 0)
  const sin = Math.sin(obj.rotation || 0)
  const corners = [
    { x: obj.x, y: obj.y },
    { x: obj.x + obj.w, y: obj.y },
    { x: obj.x + obj.w, y: obj.y + obj.h },
    { x: obj.x, y: obj.y + obj.h },
  ]
  return corners.map((p) => {
    const dx = p.x - cx
    const dy = p.y - cy
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos }
  })
}

export function vectorBounds(obj: VectorObject): Rect {
  const pts = rotatedCorners(obj)
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const p of pts) {
    minX = Math.min(minX, p.x)
    minY = Math.min(minY, p.y)
    maxX = Math.max(maxX, p.x)
    maxY = Math.max(maxY, p.y)
  }
  return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) }
}

export function vectorsBounds(objs: VectorObject[]): Rect | null {
  let bounds: Rect | null = null
  for (const obj of objs) {
    const b = vectorBounds(obj)
    if (!bounds) bounds = b
    else {
      const x0 = Math.min(bounds.x, b.x)
      const y0 = Math.min(bounds.y, b.y)
      const x1 = Math.max(bounds.x + bounds.w, b.x + b.w)
      const y1 = Math.max(bounds.y + bounds.h, b.y + b.h)
      bounds = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
    }
  }
  return bounds
}

export function worldToVectorLocal(obj: VectorObject, x: number, y: number): Point {
  const cx = obj.x + obj.w / 2
  const cy = obj.y + obj.h / 2
  const dx = x - cx
  const dy = y - cy
  const cos = Math.cos(-(obj.rotation || 0))
  const sin = Math.sin(-(obj.rotation || 0))
  let lx = dx * cos - dy * sin
  let ly = dx * sin + dy * cos
  if (obj.flipX) lx = -lx
  if (obj.flipY) ly = -ly
  return { x: lx + obj.w / 2, y: ly + obj.h / 2 }
}

export function vectorLocalToWorld(obj: VectorObject, x: number, y: number): Point {
  const cx = obj.x + obj.w / 2
  const cy = obj.y + obj.h / 2
  let dx = x - obj.w / 2
  let dy = y - obj.h / 2
  if (obj.flipX) dx = -dx
  if (obj.flipY) dy = -dy
  const cos = Math.cos(obj.rotation || 0)
  const sin = Math.sin(obj.rotation || 0)
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos }
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax
  const dy = by - ay
  const lenSq = dx * dx + dy * dy
  if (lenSq <= 0.000001) return Math.hypot(px - ax, py - ay)
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t))
}

export function hitVectorObject(objs: VectorObject[], x: number, y: number): VectorObject | null {
  for (let i = objs.length - 1; i >= 0; i -= 1) {
    const obj = objs[i]
    const p = worldToVectorLocal(obj, x, y)
    const pad = Math.max(6, (obj.strokeWidth || 1) / 2 + 4)
    if (obj.kind === 'line' || obj.kind === 'arrow' || obj.kind === 'path') {
      const closed = Boolean(obj.closed)
      if (closed && p.x >= -pad && p.x <= obj.w + pad && p.y >= -pad && p.y <= obj.h + pad) {
        return obj
      }
      const pts = obj.points && obj.points.length >= 2 ? obj.points : [{ x: 0, y: 0 }, { x: 1, y: 1 }]
      let hit = false
      for (let j = 0; j < pts.length - 1; j += 1) {
        const a = pts[j]
        const b = pts[j + 1]
        if (distToSegment(p.x, p.y, a.x * obj.w, a.y * obj.h, b.x * obj.w, b.y * obj.h) <= pad) {
          hit = true
          break
        }
      }
      if (hit) return obj
      continue
    }
    if (obj.kind === 'ellipse') {
      const rx = Math.max(1, obj.w / 2 + pad)
      const ry = Math.max(1, obj.h / 2 + pad)
      const nx = (p.x - obj.w / 2) / rx
      const ny = (p.y - obj.h / 2) / ry
      if (nx * nx + ny * ny <= 1) return obj
      continue
    }
    if (p.x >= -pad && p.x <= obj.w + pad && p.y >= -pad && p.y <= obj.h + pad) {
      return obj
    }
  }
  return null
}
