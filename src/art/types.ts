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
  | 'pen'
  | 'gradient'
  | 'move'
  | 'hand'

export const TOOL_LABELS: Record<ToolId, string> = {
  select: '選択',
  brush: 'ブラシ',
  eraser: '消しゴム',
  bucket: '塗りつぶし',
  eyedropper: 'スポイト',
  shape: '図形',
  text: 'テキスト',
  pen: 'ベジェ',
  gradient: 'グラデーション',
  move: '移動',
  hand: '手のひら',
}

export type GradientType = 'linear' | 'radial'
export type SymmetryMode = 'none' | 'horizontal' | 'vertical' | 'both'

export type SelectionMode = 'free' | 'rectangle' | 'polygon'

export const SELECTION_MODES: { id: SelectionMode; label: string }[] = [
  { id: 'free', label: 'フリーハンド' },
  { id: 'rectangle', label: '矩形' },
  { id: 'polygon', label: '多角形' },
]

export type ShapeKind =
  | 'line'
  | 'arrow'
  | 'rect'
  | 'roundrect'
  | 'ellipse'
  | 'triangle'
  | 'star'
  | 'diamond'
  | 'pentagon'

export const SHAPE_KINDS: { id: ShapeKind; label: string }[] = [
  { id: 'line', label: '直線' },
  { id: 'arrow', label: '矢印' },
  { id: 'rect', label: '矩形' },
  { id: 'roundrect', label: '角丸矩形' },
  { id: 'ellipse', label: '楕円' },
  { id: 'triangle', label: '三角形' },
  { id: 'star', label: '星形' },
  { id: 'diamond', label: 'ひし形' },
  { id: 'pentagon', label: '五角形' },
]

export type VectorKind = ShapeKind | 'path' | 'text'

export interface VectorObject {
  id: string
  kind: VectorKind
  x: number
  y: number
  w: number
  h: number
  rotation: number
  flipX: boolean
  flipY: boolean
  stroke: string
  fill: string | null
  strokeWidth: number
  opacity: number
  closed?: boolean
  points?: Point[]
  text?: string
  fontSize?: number
}

export type LayerKind = 'raster' | 'vector'

export interface Chunk {
  cx: number
  cy: number
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
}

export interface Layer {
  id: string
  name: string
  kind: LayerKind
  visible: boolean
  locked: boolean
  opacity: number
  blend: BlendMode
  chunks: Map<string, Chunk>
  vectors: VectorObject[]
  offsetX: number
  offsetY: number
}

export interface LayerInfo {
  id: string
  name: string
  kind: LayerKind
  visible: boolean
  locked: boolean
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
  tool: ToolId
  size: number
}

export interface RemoteView {
  id: string
  name: string
  color: string
  points: Point[]
}

export interface AppPreferences {
  showRemoteViews: boolean
  showRemoteCursorInfo: boolean
  gridVisible: boolean
  gridSize: number
  gridSnap: boolean
  quickSwap: boolean
}

export const DEFAULT_PREFERENCES: AppPreferences = {
  showRemoteViews: true,
  showRemoteCursorInfo: true,
  gridVisible: false,
  gridSize: 64,
  gridSnap: false,
  quickSwap: true,
}

export interface LayerPatch {
  layerIndex: number
  x: number
  y: number
  w: number
  h: number
  data: string
}
