export type CanvasBackground = 'white' | 'transparent'

export type DocumentMode = 'finite' | 'infinite'

export interface CanvasSettings {
  width: number
  height: number
  background: CanvasBackground
  mode: DocumentMode
}

export const INFINITE_SURFACE_SIZE = 4096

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
  | 'brush'
  | 'eraser'
  | 'bucket'
  | 'eyedropper'
  | 'move'
  | 'hand'

export interface Layer {
  id: string
  name: string
  visible: boolean
  opacity: number
  blend: BlendMode
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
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
  data: string
}
