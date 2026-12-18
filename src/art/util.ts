import type { Point, Rect } from './types'

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const ctx = canvas.getContext('2d')
  if (ctx) ctx.drawImage(source, 0, 0)
  return canvas
}

export function expandRect(
  rect: Rect | null,
  x: number,
  y: number,
  radius: number
): Rect {
  const left = x - radius
  const top = y - radius
  const right = x + radius
  const bottom = y + radius
  if (!rect) {
    return {
      x: Math.floor(left),
      y: Math.floor(top),
      w: Math.ceil(right - left) + 2,
      h: Math.ceil(bottom - top) + 2,
    }
  }
  const nx = Math.min(rect.x, Math.floor(left))
  const ny = Math.min(rect.y, Math.floor(top))
  const nr = Math.max(rect.x + rect.w, Math.ceil(right) + 1)
  const nb = Math.max(rect.y + rect.h, Math.ceil(bottom) + 1)
  return { x: nx, y: ny, w: nr - nx, h: nb - ny }
}

export function clampRect(rect: Rect, width: number, height: number): Rect | null {
  const x = Math.max(0, Math.floor(rect.x))
  const y = Math.max(0, Math.floor(rect.y))
  const right = Math.min(width, Math.ceil(rect.x + rect.w))
  const bottom = Math.min(height, Math.ceil(rect.y + rect.h))
  if (right <= x || bottom <= y) return null
  return { x, y, w: right - x, h: bottom - y }
}

export function unionRect(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  const right = Math.max(a.x + a.w, b.x + b.w)
  const bottom = Math.max(a.y + a.h, b.y + b.h)
  return { x, y, w: right - x, h: bottom - y }
}

export function normalizeRect(x0: number, y0: number, x1: number, y1: number): Rect {
  const x = Math.min(x0, x1)
  const y = Math.min(y0, y1)
  return { x, y, w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }
}

export function polygonBounds(points: Point[]): Rect | null {
  if (points.length === 0) return null
  let minX = points[0].x
  let minY = points[0].y
  let maxX = points[0].x
  let maxY = points[0].y
  for (let i = 1; i < points.length; i += 1) {
    const p = points[i]
    if (p.x < minX) minX = p.x
    if (p.y < minY) minY = p.y
    if (p.x > maxX) maxX = p.x
    if (p.y > maxY) maxY = p.y
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

export function pointInPolygon(x: number, y: number, points: Point[]): boolean {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const xi = points[i].x
    const yi = points[i].y
    const xj = points[j].x
    const yj = points[j].y
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi
    if (intersect) inside = !inside
  }
  return inside
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  let value = hex.trim().replace('#', '')
  if (value.length === 3) {
    value = value
      .split('')
      .map((c) => c + c)
      .join('')
  }
  const int = Number.parseInt(value, 16)
  if (Number.isNaN(int)) return { r: 0, g: 0, b: 0 }
  return {
    r: (int >> 16) & 255,
    g: (int >> 8) & 255,
    b: int & 255,
  }
}

export function rgbaToHex(r: number, g: number, b: number): string {
  const clampChannel = (v: number) => Math.max(0, Math.min(255, Math.round(v)))
  return (
    '#' +
    [r, g, b]
      .map((c) => clampChannel(c).toString(16).padStart(2, '0'))
      .join('')
  )
}

export function floodFill(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  startX: number,
  startY: number,
  color: { r: number; g: number; b: number; a: number },
  tolerance: number
): Rect | null {
  const sx = Math.floor(startX)
  const sy = Math.floor(startY)
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return null

  const image = ctx.getImageData(0, 0, width, height)
  const data = image.data
  const startIndex = (sy * width + sx) * 4
  const target = {
    r: data[startIndex],
    g: data[startIndex + 1],
    b: data[startIndex + 2],
    a: data[startIndex + 3],
  }

  if (
    Math.abs(target.r - color.r) <= 1 &&
    Math.abs(target.g - color.g) <= 1 &&
    Math.abs(target.b - color.b) <= 1 &&
    Math.abs(target.a - color.a) <= 1
  ) {
    return null
  }

  const tol = Math.max(0, tolerance)
  const matches = (index: number) => {
    const dr = data[index] - target.r
    const dg = data[index + 1] - target.g
    const db = data[index + 2] - target.b
    const da = data[index + 3] - target.a
    return (
      Math.abs(dr) <= tol &&
      Math.abs(dg) <= tol &&
      Math.abs(db) <= tol &&
      Math.abs(da) <= tol
    )
  }

  const visited = new Uint8Array(width * height)
  const stack: number[] = [sy * width + sx]
  const writeColor = {
    r: color.r,
    g: color.g,
    b: color.b,
    a: color.a,
  }

  let minX = sx
  let minY = sy
  let maxX = sx
  let maxY = sy

  while (stack.length > 0) {
    const pixel = stack.pop()
    if (pixel === undefined) break
    if (visited[pixel]) continue
    visited[pixel] = 1
    const index = pixel * 4
    if (!matches(index)) continue

    const px = pixel % width
    const py = (pixel - px) / width
    if (px < minX) minX = px
    if (py < minY) minY = py
    if (px > maxX) maxX = px
    if (py > maxY) maxY = py

    const srcAlpha = data[index + 3] / 255
    const dstAlpha = writeColor.a / 255
    const outAlpha = dstAlpha + srcAlpha * (1 - dstAlpha)
    if (outAlpha <= 0) {
      data[index] = 0
      data[index + 1] = 0
      data[index + 2] = 0
      data[index + 3] = 0
    } else {
      data[index] = Math.round(
        (writeColor.r * dstAlpha + data[index] * srcAlpha * (1 - dstAlpha)) /
          outAlpha
      )
      data[index + 1] = Math.round(
        (writeColor.g * dstAlpha + data[index + 1] * srcAlpha * (1 - dstAlpha)) /
          outAlpha
      )
      data[index + 2] = Math.round(
        (writeColor.b * dstAlpha + data[index + 2] * srcAlpha * (1 - dstAlpha)) /
          outAlpha
      )
      data[index + 3] = Math.round(outAlpha * 255)
    }

    if (px > 0) {
      const left = pixel - 1
      if (!visited[left]) stack.push(left)
    }
    if (px < width - 1) {
      const right = pixel + 1
      if (!visited[right]) stack.push(right)
    }
    if (py > 0) {
      const up = pixel - width
      if (!visited[up]) stack.push(up)
    }
    if (py < height - 1) {
      const down = pixel + width
      if (!visited[down]) stack.push(down)
    }
  }

  if (maxX < minX || maxY < minY) return null
  ctx.putImageData(image, 0, 0)
  return {
    x: minX,
    y: minY,
    w: maxX - minX + 1,
    h: maxY - minY + 1,
  }
}
