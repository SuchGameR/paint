<script setup lang="ts">
<<<<<<< HEAD
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
=======
import { onMounted, ref } from 'vue'
import { useAppStore } from '../stores/app'
import { useLayerStore } from '../stores/layers'
import { useHistoryStore } from '../stores/history'
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
import CanvasView from './CanvasView.vue'
import LeftPanel from './LeftPanel.vue'
import RightTools from './RightTools.vue'
import AppMenu from './AppMenu.vue'
import CollabPanel from './CollabPanel.vue'
import { PaintDocument } from '../art/document'
import { CollabSession, type ChatMessage, type CollabPeer } from '../art/collab'
import type {
  BlendMode,
  CanvasSettings,
  LayerPatch,
  Point,
  RemoteCursor,
  RemoteStroke,
  SelectionMode,
  ShapeKind,
  ToolId,
} from '../art/types'

const props = defineProps<{
  settings: CanvasSettings
}>()

const app = useAppStore()
const layers = useLayerStore()
const history = useHistoryStore()
const canvasRef = ref<InstanceType<typeof CanvasView> | null>(null)
const doc = shallowRef<PaintDocument>(new PaintDocument(props.settings))
const version = ref(0)

<<<<<<< HEAD
const tool = ref<ToolId>('brush')
const color = ref('#f97316')
const brushSize = ref(14)
const hardness = ref(0.72)
const opacity = ref(1)
const flow = ref(0.85)
const spacing = ref(0.08)
const stabilizer = ref(0.4)
const selectionMode = ref<SelectionMode>('free')
const shapeKind = ref<ShapeKind>('line')
const fillTolerance = ref(32)
const zoom = ref(1)
const rotation = ref(0)
const pointer = ref<Point | null>(null)

const layersVisible = ref(true)
const helpOpen = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

const collab = new CollabSession()
const collabOpen = ref(false)
const collabConnected = ref(false)
const collabPeers = ref<CollabPeer[]>([])
const collabMessages = ref<ChatMessage[]>([])
const remoteCursors = ref<RemoteCursor[]>([])
const cursorTimers = new Map<string, number>()
let snapshotTimer = 0

const toolLabel = computed(() => {
  const labels: Record<ToolId, string> = {
    select: '選択',
    shape: '図形',
    text: 'テキスト',
    brush: 'ブラシ',
    eraser: '消しゴム',
    bucket: '塗りつぶし',
    eyedropper: 'スポイト',
    move: '移動',
    hand: '手のひら',
  }
  return labels[tool.value]
})

const layers = computed(() => {
  void version.value
  return doc.value.layerInfos()
})

const activeId = computed(() => {
  void version.value
  return doc.value.activeId
})

const canUndo = computed(() => {
  void version.value
  return doc.value.history.canUndo
})

const canRedo = computed(() => {
  void version.value
  return doc.value.history.canRedo
})

const undoLabel = computed(() => {
  void version.value
  return doc.value.history.undoLabel
})

const redoLabel = computed(() => {
  void version.value
  return doc.value.history.redoLabel
})

const docLabel = computed(() => {
  void version.value
  return doc.value.mode === 'infinite'
    ? '無限キャンバス'
    : `${doc.value.width} × ${doc.value.height}`
})

const pointerLabel = computed(() =>
  pointer.value
    ? `${Math.round(pointer.value.x)}, ${Math.round(pointer.value.y)}`
    : '—'
)

const collabCount = computed(() => collabPeers.value.length + (collabConnected.value ? 1 : 0))

function refresh() {
  version.value += 1
  canvasRef.value?.requestRender()
}

function onCanvasChanged() {
  version.value += 1
}

function onSnapshotNeeded() {
  broadcastSnapshotNow()
}

function broadcastSnapshotNow() {
  if (!collab.active) return
  if (snapshotTimer) {
    window.clearTimeout(snapshotTimer)
    snapshotTimer = 0
  }
  collab.broadcastSnapshot()
}

function broadcastSnapshotSoon(delay = 350) {
  if (!collab.active) return
  if (snapshotTimer) window.clearTimeout(snapshotTimer)
  snapshotTimer = window.setTimeout(() => {
    snapshotTimer = 0
    collab.broadcastSnapshot()
  }, delay)
}

function setTool(next: ToolId) {
  tool.value = next
}

function onPickedColor(value: string) {
  color.value = value
}

function onCursorPos(pos: Point | null) {
  pointer.value = pos
  if (pos && collab.active) {
    collab.sendCursor(pos.x, pos.y)
  }
}

function onStrokeSegment(segment: RemoteStroke) {
  if (collab.active) collab.sendStroke(segment)
}

function onLayerPatch(patch: LayerPatch) {
  if (collab.active) collab.sendPatch(patch)
}

function onLayerOffset(index: number, x: number, y: number) {
  if (collab.active) collab.sendLayerOffset(index, x, y)
}

function cancelCanvasSelection() {
  canvasRef.value?.cancelSelection()
}

function undo() {
  cancelCanvasSelection()
  if (doc.value.history.undo()) {
    refresh()
    broadcastSnapshotNow()
  }
}

function redo() {
  cancelCanvasSelection()
  if (doc.value.history.redo()) {
    refresh()
    broadcastSnapshotNow()
  }
}

function addLayer() {
  cancelCanvasSelection()
  doc.value.addLayer()
  refresh()
  broadcastSnapshotNow()
}

function duplicateLayer() {
  cancelCanvasSelection()
  doc.value.duplicateLayer()
  refresh()
  broadcastSnapshotNow()
}

function removeLayer() {
  cancelCanvasSelection()
  if (doc.value.deleteLayer()) {
    refresh()
    broadcastSnapshotNow()
  }
}

function mergeLayer() {
  cancelCanvasSelection()
  if (doc.value.mergeDown()) {
    refresh()
    broadcastSnapshotNow()
  }
}

function reorderLayer(id: string, direction: 'up' | 'down') {
  cancelCanvasSelection()
  if (doc.value.reorderLayer(id, direction === 'up' ? 1 : -1)) {
    refresh()
    broadcastSnapshotNow()
  }
}

function selectLayer(id: string) {
  cancelCanvasSelection()
  doc.value.selectLayer(id)
  refresh()
}

function toggleVisible(id: string, visible: boolean) {
  doc.value.setLayerVisible(id, visible)
  refresh()
  broadcastSnapshotSoon(150)
}

function renameLayer(id: string, name: string) {
  doc.value.renameLayer(id, name)
  refresh()
  broadcastSnapshotSoon(150)
}

function setLayerOpacity(id: string, value: number) {
  doc.value.setLayerOpacity(id, value)
  refresh()
  broadcastSnapshotSoon(450)
}

function setLayerBlend(id: string, value: BlendMode) {
  doc.value.setLayerBlend(id, value)
  refresh()
  broadcastSnapshotSoon(150)
}

function clearActiveLayer() {
  cancelCanvasSelection()
  doc.value.clearLayer()
  refresh()
  broadcastSnapshotNow()
}

function selectAll() {
  canvasRef.value?.selectAll()
}

function deselect() {
  canvasRef.value?.deselect()
}

function deleteSelection() {
  canvasRef.value?.deleteSelection()
}

function copySelection() {
  canvasRef.value?.copySelection()
}

function cutSelection() {
  canvasRef.value?.cutSelection()
}

function pasteSelection() {
  canvasRef.value?.pasteClipboard()
}

function rotateSelection(deg: number) {
  canvasRef.value?.rotateSelection(deg)
}

function flipSelection(axis: 'horizontal' | 'vertical') {
  canvasRef.value?.flipSelection(axis)
}

function rotateView(deg: number) {
  canvasRef.value?.rotateBy(deg)
}

function resetViewRotation() {
  canvasRef.value?.resetRotation()
}

function setZoom(value: number) {
  zoom.value = value
}

function fitView() {
  canvasRef.value?.fitView()
}

function zoomIn() {
  canvasRef.value?.zoomBy(1.25)
}

function zoomOut() {
  canvasRef.value?.zoomBy(0.8)
}

function zoomReset() {
  if (zoom.value > 0) canvasRef.value?.zoomBy(1 / zoom.value)
}

function nudgeLayer(dx: number, dy: number) {
  const layer = doc.value.activeLayer
  if (!layer) return
  const fromX = layer.offsetX
  const fromY = layer.offsetY
  doc.value.setLayerOffset(layer.id, fromX + dx, fromY + dy)
  doc.value.commitOffset(layer, fromX, fromY, layer.offsetX, layer.offsetY)
  const index = doc.value.layers.indexOf(layer)
  if (collab.active) collab.sendLayerOffset(index, layer.offsetX, layer.offsetY)
  refresh()
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

async function exportPNG() {
  try {
    const blob = await doc.value.exportPNG()
    download(blob, `versepaint-${doc.value.fileStamp}.png`)
  } catch {
    window.alert('PNG の書き出しに失敗しました')
  }
}

function saveProject() {
  const blob = new Blob([doc.value.serialize()], { type: 'application/json' })
  download(blob, `versepaint-${doc.value.fileStamp}.json`)
}

function openProject() {
  fileInput.value?.click()
}

async function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const text = await file.text()
    const next = await PaintDocument.fromJSON(text)
    doc.value = next
    version.value += 1
    canvasRef.value?.fitView()
    broadcastSnapshotNow()
  } catch {
    window.alert('プロジェクトを読み込めませんでした')
  }
}

function connectCollab(room: string, name: string) {
  collabMessages.value = []
  remoteCursors.value = []
  try {
    collab.connect(room, name, {
      getSnapshot: () => doc.value.serialize(),
      onPeers: (peers) => {
        collabPeers.value = peers
      },
      onChat: (message) => {
        collabMessages.value = [...collabMessages.value.slice(-199), message]
      },
      onStroke: (stroke) => {
        canvasRef.value?.applyRemoteStroke(stroke)
      },
      onPatch: (patch) => {
        void doc.value.applyPatch(patch).then(() => {
          version.value += 1
          canvasRef.value?.requestRender()
        })
      },
      onLayerOffset: (index, x, y) => {
        canvasRef.value?.applyRemoteOffset(index, x, y)
      },
      onSnapshot: (json) => {
        void applyRemoteSnapshot(json)
      },
      onCursor: (cursor) => {
        updateRemoteCursor(cursor)
      },
      onPeerLeft: (id) => {
        removeRemoteCursor(id)
      },
      onStatus: (connected) => {
        collabConnected.value = connected
        if (!connected) {
          collabPeers.value = []
          remoteCursors.value = []
          for (const timer of cursorTimers.values()) window.clearTimeout(timer)
          cursorTimers.clear()
        }
      },
    })
  } catch (err) {
    window.alert(err instanceof Error ? err.message : '接続に失敗しました')
  }
}

async function applyRemoteSnapshot(json: string) {
  try {
    const next = await PaintDocument.fromJSON(json)
    doc.value = next
    version.value += 1
    canvasRef.value?.requestRender()
  } catch {
    // ignore malformed snapshot
  }
}

function updateRemoteCursor(cursor: RemoteCursor) {
  const list = remoteCursors.value.slice()
  const index = list.findIndex((item) => item.id === cursor.id)
  if (index >= 0) list[index] = cursor
  else list.push(cursor)
  remoteCursors.value = list
  const existing = cursorTimers.get(cursor.id)
  if (existing) window.clearTimeout(existing)
  cursorTimers.set(
    cursor.id,
    window.setTimeout(() => removeRemoteCursor(cursor.id), 5000)
  )
}

function removeRemoteCursor(id: string) {
  remoteCursors.value = remoteCursors.value.filter((item) => item.id !== id)
  const timer = cursorTimers.get(id)
  if (timer) {
    window.clearTimeout(timer)
    cursorTimers.delete(id)
  }
}

function disconnectCollab() {
  collab.leave()
}

function sendChat(text: string) {
  const message = collab.sendChat(text)
  if (message) {
    collabMessages.value = [...collabMessages.value.slice(-199), message]
  }
}

function onMenuCommand(id: string) {
  switch (id) {
    case 'new':
    case 'exit':
      emit('back')
      break
    case 'open':
      openProject()
      break
    case 'save':
      saveProject()
      break
    case 'export':
      void exportPNG()
      break
    case 'undo':
      undo()
      break
    case 'redo':
      redo()
      break
    case 'duplicate-layer':
      duplicateLayer()
      break
    case 'cut-selection':
      cutSelection()
      break
    case 'copy-selection':
      copySelection()
      break
    case 'paste-selection':
      pasteSelection()
      break
    case 'delete-selection':
      deleteSelection()
      break
    case 'select-all':
      selectAll()
      break
    case 'deselect':
      deselect()
      break
    case 'rotate-selection-cw':
      rotateSelection(90)
      break
    case 'rotate-selection-ccw':
      rotateSelection(-90)
      break
    case 'rotate-selection-180':
      rotateSelection(180)
      break
    case 'flip-selection-h':
      flipSelection('horizontal')
      break
    case 'flip-selection-v':
      flipSelection('vertical')
      break
    case 'rotate-view-cw':
      rotateView(15)
      break
    case 'rotate-view-ccw':
      rotateView(-15)
      break
    case 'rotate-view-reset':
      resetViewRotation()
      break
    case 'zoom-in':
      zoomIn()
      break
    case 'zoom-out':
      zoomOut()
      break
    case 'zoom-fit':
      fitView()
      break
    case 'zoom-100':
      zoomReset()
      break
    case 'toggle-layers':
      layersVisible.value = !layersVisible.value
      break
    case 'collab':
      collabOpen.value = !collabOpen.value
      if (!collabOpen.value && !collabConnected.value) {
        // panel stays ready for the next open
      }
      break
    case 'help':
      helpOpen.value = !helpOpen.value
      break
    default:
      break
  }
}

function isTypingTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    el.isContentEditable
  )
}

function changeBrushSize(factor: number) {
  brushSize.value = Math.max(1, Math.min(400, Math.round(brushSize.value * factor)))
}

function onKeyDown(e: KeyboardEvent) {
  if (isTypingTarget(e.target)) return

  if (e.key === 'Escape') {
    if (helpOpen.value) helpOpen.value = false
    return
  }

  if (!e.ctrlKey && !e.metaKey && (e.key === '?' || (e.shiftKey && e.key === '/'))) {
    e.preventDefault()
    helpOpen.value = !helpOpen.value
    return
  }

  if (e.altKey && (e.code === 'Digit0' || e.key === '0')) {
    e.preventDefault()
    resetViewRotation()
    return
  }

  const ctrl = e.ctrlKey || e.metaKey

  if (ctrl) {
    const key = e.key.toLowerCase()
    if (key === 'z') {
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
      return
    }
    if (key === 'y') {
      e.preventDefault()
      redo()
      return
    }
    if (key === 'a') {
      e.preventDefault()
      selectAll()
      return
    }
    if (key === 'd') {
      e.preventDefault()
      deselect()
      return
    }
    if (key === 'c') {
      e.preventDefault()
      copySelection()
      return
    }
    if (key === 'x') {
      e.preventDefault()
      cutSelection()
      return
    }
    if (key === 'v') {
      e.preventDefault()
      pasteSelection()
      return
    }
    if (key === 's') {
      e.preventDefault()
      saveProject()
      return
    }
    if (key === 'e' && e.shiftKey) {
      e.preventDefault()
      void exportPNG()
      return
    }
    if (key === 'o') {
      e.preventDefault()
      openProject()
      return
    }
    if (key === 'j') {
      e.preventDefault()
      duplicateLayer()
      return
    }
    if (key === 'n' && e.shiftKey) {
      e.preventDefault()
      addLayer()
      return
    }
    return
  }

  if (e.key.startsWith('Arrow')) {
    const step = e.shiftKey ? 10 : 1
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0
    const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0
    if (dx !== 0 || dy !== 0) {
      e.preventDefault()
      nudgeLayer(dx, dy)
      return
    }
  }

  switch (e.key.toLowerCase()) {
    case 'm':
    case 's':
      setTool('select')
      break
    case 'u':
      setTool('shape')
      break
    case 't':
      setTool('text')
      break
    case 'b':
    case 'p':
      setTool('brush')
      break
    case 'e':
      setTool('eraser')
      break
    case 'g':
    case 'f':
      setTool('bucket')
      break
    case 'i':
      setTool('eyedropper')
      break
    case 'v':
      setTool('move')
      break
    case 'h':
      setTool('hand')
      break
    case '[':
      changeBrushSize(0.88)
      break
    case ']':
      changeBrushSize(1.14)
      break
    case '0':
      fitView()
      break
    case '1':
      zoomReset()
      break
    case '+':
    case '=':
      zoomIn()
      break
    case '-':
    case '_':
      zoomOut()
      break
    case 'x':
      clearActiveLayer()
      break
    case 'delete':
    case 'backspace':
      if (tool.value === 'select') deleteSelection()
      break
    default:
      return
  }
  e.preventDefault()
}

onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown)
  collab.leave()
  if (snapshotTimer) window.clearTimeout(snapshotTimer)
  for (const timer of cursorTimers.values()) window.clearTimeout(timer)
  cursorTimers.clear()
=======
onMounted(() => {
  layers.initDefault()
})

function onKey(e: KeyboardEvent) {
  const mod = e.metaKey || e.ctrlKey
  if (mod && e.key === 'z' && !e.shiftKey) {
    e.preventDefault()
    canvasRef.value?.undo()
  } else if (mod && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
    e.preventDefault()
    canvasRef.value?.redo()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
})
</script>

<template>
  <div class="workspace">
<<<<<<< HEAD
    <header class="menubar">
      <div class="menubar-left">
        <AppMenu
          :can-undo="canUndo"
          :can-redo="canRedo"
          :undo-label="undoLabel"
          :redo-label="redoLabel"
          :collab-active="collabConnected"
          :layers-visible="layersVisible"
          @command="onMenuCommand"
        />

        <div class="history-group">
          <button
            class="tb-btn"
            :disabled="!canUndo"
            :title="canUndo ? `元に戻す: ${undoLabel} (Ctrl+Z)` : '元に戻す (Ctrl+Z)'"
            @click="undo"
          >
            <svg viewBox="0 0 20 20">
              <path d="M8 5 4 9l4 4" />
              <path d="M4.5 9H12a4 4 0 0 1 0 8h-2" />
            </svg>
          </button>
          <button
            class="tb-btn"
            :disabled="!canRedo"
            :title="canRedo ? `やり直す: ${redoLabel} (Ctrl+Shift+Z)` : 'やり直す (Ctrl+Shift+Z)'"
            @click="redo"
          >
            <svg viewBox="0 0 20 20">
              <path d="m12 5 4 4-4 4" />
              <path d="M15.5 9H8a4 4 0 0 0 0 8h2" />
            </svg>
          </button>
=======
    <header class="topbar">
      <div class="left">
        <button class="logo-btn" @click="app.goStart()" title="スタートに戻る">
          <span class="logo-mark">V</span>
          <span class="logo-text">VersePaint</span>
        </button>
      </div>

      <div class="center">
        <div class="mode-switch">
          <button :class="{ active: app.mode === 'vector' }" @click="app.mode = 'vector'">ベクター</button>
          <button :class="{ active: app.mode === 'raster' }" @click="app.mode = 'raster'">ラスター</button>
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
        </div>

        <span class="doc-info">{{ docLabel }}</span>
      </div>

<<<<<<< HEAD
      <div class="menubar-center">
        <span class="tool-pill">{{ toolLabel }}</span>
      </div>

      <div class="menubar-right">
        <span v-if="collabConnected" class="collab-indicator">
          <span class="live-dot"></span>絵チャ {{ collabCount }}
        </span>
        <button class="tb-text" title="プロジェクトを開く (Ctrl+O)" @click="openProject">開く</button>
        <button class="tb-text" title="プロジェクトを保存 (Ctrl+S)" @click="saveProject">保存</button>
        <button class="tb-text" title="PNG 書き出し (Ctrl+Shift+E)" @click="exportPNG">書き出し</button>
        <span class="tb-sep"></span>
        <div class="zoom-control" title="表示の回転">
          <button class="tb-btn small" title="左に 15° 回転" @click="rotateView(-15)">⟲</button>
          <button
            class="zoom-value rotate-value"
            :title="Math.abs(rotation) > 0.01 ? 'クリックで回転をリセット (Alt+0)' : 'Alt+ホイールで回転'"
            @click="resetViewRotation"
          >
            {{ Math.round(rotation) }}°
          </button>
          <button class="tb-btn small" title="右に 15° 回転" @click="rotateView(15)">⟳</button>
        </div>
        <div class="zoom-control">
          <button class="tb-btn small" title="縮小 (-)" @click="zoomOut">−</button>
          <button class="zoom-value" title="全体表示 (0)" @click="fitView">
            {{ Math.round(zoom * 100) }}%
          </button>
          <button class="tb-btn small" title="拡大 (+)" @click="zoomIn">＋</button>
        </div>
=======
      <div class="right">
        <button class="ghost-btn" @click="canvasRef?.undo()" title="元に戻す (Ctrl+Z)">↩</button>
        <button class="ghost-btn" @click="canvasRef?.redo()" title="やり直し (Ctrl+Y)">↪</button>
        <button class="ghost-btn" @click="canvasRef?.resetView()" title="表示リセット">
          {{ Math.round(app.zoom * 100) }}%
        </button>
        <span class="hint">{{ app.tool }} · {{ app.brushSize }}px</span>
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
      </div>
    </header>

    <div class="main">
<<<<<<< HEAD
      <LeftPanel
        v-if="layersVisible"
        v-model:color="color"
        v-model:brush-size="brushSize"
        v-model:hardness="hardness"
        v-model:opacity="opacity"
        v-model:flow="flow"
        v-model:spacing="spacing"
        v-model:stabilizer="stabilizer"
        :tool="tool"
        :selection-mode="selectionMode"
        :shape-kind="shapeKind"
        :fill-tolerance="fillTolerance"
        :layers="layers"
        :active-id="activeId"
        @update:selection-mode="selectionMode = $event"
        @update:shape-kind="shapeKind = $event"
        @update:fill-tolerance="fillTolerance = $event"
        @select="selectLayer"
        @add="addLayer"
        @duplicate="duplicateLayer"
        @remove="removeLayer"
        @merge="mergeLayer"
        @reorder="reorderLayer"
        @toggle-visible="toggleVisible"
        @rename="renameLayer"
        @layer-opacity="setLayerOpacity"
        @layer-blend="setLayerBlend"
      />

      <div class="canvas-area">
        <CanvasView
          ref="canvasRef"
          :doc="doc"
          :tool="tool"
          :color="color"
          :brush-size="brushSize"
          :hardness="hardness"
          :opacity="opacity"
          :flow="flow"
          :spacing="spacing"
          :stabilizer="stabilizer"
          :selection-mode="selectionMode"
          :shape-kind="shapeKind"
          :fill-tolerance="fillTolerance"
          :remote-cursors="remoteCursors"
          @update:zoom="setZoom"
          @update:rotation="rotation = $event"
          @cursor-pos="onCursorPos"
          @picked-color="onPickedColor"
          @stroke-segment="onStrokeSegment"
          @layer-patch="onLayerPatch"
          @layer-offset="onLayerOffset"
          @snapshot-needed="onSnapshotNeeded"
          @changed="onCanvasChanged"
        />
      </div>

      <RightTools :tool="tool" @set-tool="setTool" />
=======
      <LeftPanel />
      <div class="canvas-area">
        <CanvasView ref="canvasRef" />
      </div>
      <RightTools />
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
    </div>

    <footer class="statusbar">
      <span>{{ toolLabel }} · {{ brushSize }}px</span>
      <span class="sep">|</span>
      <span>{{ color }}</span>
      <span class="sep">|</span>
      <span>カーソル {{ pointerLabel }}</span>
      <span class="sep">|</span>
      <span>{{ layers.length }} レイヤー</span>
      <span class="grow"></span>
      <span class="shortcut">
        M 選択 · U 図形 · T テキスト · B ブラシ · E 消しゴム · Alt+ホイール回転 · ? ヘルプ
      </span>
    </footer>

    <CollabPanel
      :open="collabOpen"
      :connected="collabConnected"
      :room="collab.roomName"
      :self-name="collab.selfName"
      :self-color="collab.selfColor"
      :peers="collabPeers"
      :messages="collabMessages"
      @close="collabOpen = false"
      @connect="connectCollab"
      @disconnect="disconnectCollab"
      @chat="sendChat"
    />

    <div v-if="helpOpen" class="modal-backdrop" @click.self="helpOpen = false">
      <div class="modal">
        <div class="modal-header">
          <span>ショートカット一覧</span>
          <button class="modal-close" @click="helpOpen = false">×</button>
        </div>
        <div class="shortcut-grid">
          <div>
            <h3>ツール</h3>
            <dl>
              <dt><kbd>M</kbd> / <kbd>S</kbd></dt><dd>選択・変形</dd>
              <dt><kbd>U</kbd></dt><dd>図形</dd>
              <dt><kbd>T</kbd></dt><dd>テキスト</dd>
              <dt><kbd>B</kbd> / <kbd>P</kbd></dt><dd>ブラシ</dd>
              <dt><kbd>E</kbd></dt><dd>消しゴム</dd>
              <dt><kbd>G</kbd> / <kbd>F</kbd></dt><dd>塗りつぶし</dd>
              <dt><kbd>I</kbd></dt><dd>スポイト</dd>
              <dt><kbd>V</kbd></dt><dd>移動</dd>
              <dt><kbd>H</kbd> / <kbd>Space</kbd>+ドラッグ</dt><dd>手のひら</dd>
            </dl>
          </div>
          <div>
            <h3>編集・選択</h3>
            <dl>
              <dt><kbd>Ctrl</kbd>+<kbd>Z</kbd></dt><dd>元に戻す</dd>
              <dt><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> / <kbd>Y</kbd></dt><dd>やり直す</dd>
              <dt><kbd>Ctrl</kbd>+<kbd>A</kbd> / <kbd>D</kbd></dt><dd>すべて選択 / 選択解除</dd>
              <dt><kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>X</kbd> / <kbd>V</kbd></dt><dd>コピー / 切り取り / 貼り付け</dd>
              <dt><kbd>Delete</kbd></dt><dd>選択範囲を削除</dd>
              <dt><kbd>Enter</kbd> / <kbd>Esc</kbd></dt><dd>変形を確定 / キャンセル</dd>
              <dt><kbd>Shift</kbd>+ドラッグ</dt><dd>移動・回転・拡縮の補正</dd>
              <dt><kbd>Ctrl</kbd>+<kbd>J</kbd> / <kbd>Shift</kbd>+<kbd>N</kbd></dt><dd>レイヤー複製 / 追加</dd>
              <dt><kbd>X</kbd> / 方向キー</dt><dd>レイヤークリア / 移動</dd>
              <dt><kbd>Ctrl</kbd>+<kbd>O</kbd> / <kbd>S</kbd> / <kbd>Shift</kbd>+<kbd>E</kbd></dt><dd>開く / 保存 / PNG 書き出し</dd>
            </dl>
          </div>
          <div>
            <h3>表示・ブラシ</h3>
            <dl>
              <dt><kbd>[</kbd> / <kbd>]</kbd></dt><dd>ブラシサイズ</dd>
              <dt>ホイール</dt><dd>ズーム</dd>
              <dt><kbd>Alt</kbd>+ホイール</dt><dd>表示を回転（Shift で 15°）</dd>
              <dt><kbd>Alt</kbd>+<kbd>0</kbd></dt><dd>表示の回転をリセット</dd>
              <dt><kbd>+</kbd> / <kbd>-</kbd> / <kbd>0</kbd> / <kbd>1</kbd></dt><dd>ズーム / 全体表示 / 100%</dd>
              <dt><kbd>?</kbd></dt><dd>このヘルプ</dd>
            </dl>
          </div>
        </div>
      </div>
    </div>

    <input
      ref="fileInput"
      type="file"
      accept=".json,.vpaint,application/json"
      class="hidden-input"
      @change="onFileChange"
    />
  </div>
</template>

<style scoped>
.workspace {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: #101010;
  color: #e5e5e5;
  position: relative;
  font-family: Arial, 'Segoe UI', system-ui, sans-serif;
}
.menubar {
  height: 46px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 8px;
  border-bottom: 1px solid #262626;
  background: #141414;
  flex-shrink: 0;
  gap: 8px;
  position: relative;
  z-index: 40;
}
.menubar-left,
.menubar-right {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.menubar-left {
  flex: 1;
}
.menubar-right {
  flex: 1;
  justify-content: flex-end;
}
.menubar-center {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.history-group {
  display: flex;
  gap: 2px;
  margin-left: 6px;
  padding-left: 8px;
  border-left: 1px solid #2a2a2a;
}
.tb-btn {
  width: 28px;
  height: 28px;
  border: 1px solid transparent;
  background: transparent;
  color: #a9a9a9;
  border-radius: 4px;
  display: flex;
  align-items: center;
<<<<<<< HEAD
  justify-content: center;
  padding: 0;
}
.tb-btn:hover:not(:disabled) {
  background: #1f1f1f;
  color: #fff;
}
.tb-btn:disabled {
  opacity: 0.3;
  cursor: default;
}
.tb-btn svg {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tb-btn.small {
  width: 22px;
  height: 22px;
  font-size: 13px;
  color: #9a9a9a;
}
.doc-info {
  font-size: 11px;
  color: #6f6f6f;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  margin-left: 6px;
=======
  gap: 8px;
}
.ghost-btn {
  background: #1a1a1a;
  border: 1px solid #333;
  color: #ccc;
  font-size: 12px;
  padding: 4px 10px;
  border-radius: 6px;
  min-width: 32px;
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
}
.tool-pill {
  font-size: 11px;
<<<<<<< HEAD
  color: #bdbdbd;
  background: #1d1d1d;
  border: 1px solid #2a2a2a;
  border-radius: 3px;
  padding: 2px 10px;
  white-space: nowrap;
}
.tb-text {
  background: transparent;
  border: 1px solid transparent;
  color: #b9b9b9;
  font-size: 11.5px;
  padding: 4px 8px;
  border-radius: 4px;
  white-space: nowrap;
}
.tb-text:hover {
  background: #1f1f1f;
  border-color: #2e2e2e;
  color: #fff;
}
.tb-sep {
  width: 1px;
  height: 18px;
  background: #2a2a2a;
  margin: 0 2px;
}
.collab-indicator {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: #6ee7b7;
  background: #17261f;
  border: 1px solid #2a4a3b;
  border-radius: 3px;
  padding: 2px 7px 2px 6px;
  white-space: nowrap;
}
.live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #34d399;
}
.zoom-control {
  display: flex;
  align-items: center;
  gap: 1px;
  background: #1a1a1a;
  border: 1px solid #2c2c2c;
  border-radius: 4px;
  padding: 1px;
}
.zoom-value {
  width: 46px;
  height: 22px;
  border: none;
  background: transparent;
  color: #c7c7c7;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  border-radius: 3px;
}
.rotate-value {
  width: 42px;
}
.zoom-value:hover {
  background: #262626;
=======
  color: #666;
  margin-left: 4px;
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
}
.main {
  flex: 1;
  display: flex;
  min-height: 0;
  z-index: 1;
}
.canvas-area {
  flex: 1;
  position: relative;
  overflow: hidden;
  min-width: 0;
}
.statusbar {
  height: 24px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  background: #141414;
  border-top: 1px solid #232323;
  font-size: 10.5px;
  color: #7d7d7d;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}
.statusbar .sep {
  color: #333;
}
.statusbar .grow {
  flex: 1;
}
.shortcut {
  color: #5b5b5b;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.hidden-input {
  display: none;
}
.modal-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  z-index: 90;
  display: flex;
  align-items: center;
  justify-content: center;
}
.modal {
  width: min(760px, 94vw);
  max-height: 86vh;
  overflow-y: auto;
  background: #181818;
  border: 1px solid #303030;
  border-radius: 8px;
  box-shadow: 0 20px 60px rgb(0 0 0 / 60%);
}
.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 40px;
  padding: 0 8px 0 14px;
  border-bottom: 1px solid #282828;
  font-size: 12.5px;
  font-weight: 600;
}
.modal-close {
  width: 26px;
  height: 26px;
  border: none;
  background: transparent;
  color: #999;
  font-size: 17px;
  border-radius: 4px;
}
.modal-close:hover {
  background: #262626;
  color: #fff;
}
.shortcut-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 18px;
  padding: 14px 16px 18px;
}
.shortcut-grid h3 {
  font-size: 11px;
  color: #8a8a8a;
  font-weight: 600;
  margin-bottom: 8px;
}
.shortcut-grid dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 10px;
  align-items: baseline;
}
.shortcut-grid dt {
  font-size: 11px;
  color: #cfcfcf;
  white-space: nowrap;
}
.shortcut-grid dd {
  font-size: 11px;
  color: #8f8f8f;
}
kbd {
  display: inline-block;
  font-family: inherit;
  font-size: 10px;
  background: #232323;
  border: 1px solid #3a3a3a;
  border-radius: 3px;
  padding: 1px 5px;
  color: #ddd;
  line-height: 1.5;
}
@media (max-width: 900px) {
  .shortcut-grid {
    grid-template-columns: 1fr;
  }
}
</style>
