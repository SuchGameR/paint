export type CanvasBackground = 'white' | 'transparent'

export type DocumentMode = 'finite' | 'infinite'

export interface CanvasSettings {
  width: number
  height: number
  background: CanvasBackground
  mode: DocumentMode
}

export const CHUNK_SIZE = 512

export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'lighter'

export const BLEND_MODES: { id: BlendMode; label: string }[] = [
  { id: 'source-over', label: '通常' },
  { id: 'multiply', label: '乗算' },
  { id: 'screen', label: 'スクリーン' },
  { id: 'overlay', label: 'オーバーレイ' },
  { id: 'darken', label: '比較（暗）' },
  { id: 'lighten', label: '比較（明）' },
  { id: 'lighter', label: '加算' },
]

export type ToolId =
  | 'select'
  | 'brush'
  | 'eraser'
  | 'bucket'
  | 'eyedropper'
  | 'shape'
  | 'text'
  | 'move'
  | 'hand'

export type SelectionMode = 'free' | 'rectangle' | 'polygon'

export const SELECTION_MODES: { id: SelectionMode; label: string }[] = [
  { id: 'free', label: 'フリーハンド' },
  { id: 'rectangle', label: '矩形' },
  { id: 'polygon', label: '多角形' },
]

export type ShapeKind = 'line' | 'arrow' | 'rect' | 'roundrect' | 'ellipse' | 'triangle' | 'star'

export const SHAPE_KINDS: { id: ShapeKind; label: string }[] = [
  { id: 'line', label: '直線' },
  { id: 'arrow', label: '矢印' },
  { id: 'rect', label: '矩形' },
  { id: 'roundrect', label: '角丸矩形' },
  { id: 'ellipse', label: '楕円' },
  { id: 'triangle', label: '三角形' },
  { id: 'star', label: '星形' },
]

export interface Chunk {
  cx: number
  cy: number
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
}

export interface Layer {
  id: string
  name: string
  visible: boolean
  opacity: number
  blend: BlendMode
  chunks: Map<string, Chunk>
  offsetX: number
  offsetY: number
}

export interface LayerInfo {
  id: string
  name: string
  visible: boolean
  opacity: number
  blend: BlendMode
  thumb: string
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Point {
  x: number
  y: number
}

export interface RemoteStamp {
  x: number
  y: number
  r: number
}

export interface RemoteStroke {
  layerIndex: number
  tool: 'brush' | 'eraser'
  color: string
  hardness: number
  alpha: number
  stamps: RemoteStamp[]
}

export interface RemoteCursor {
  id: string
  name: string
  color: string
  x: number
  y: number
}

export interface LayerPatch {
  layerIndex: number
  x: number
  y: number
  w: number
  h: number
  data: string
}
