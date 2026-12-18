<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import CanvasView from './CanvasView.vue'
import LeftPanel from './LeftPanel.vue'
import RightTools from './RightTools.vue'
import { PaintDocument } from '../art/document'
import type { BlendMode, CanvasSettings, Point, ToolId } from '../art/types'

const props = defineProps<{
  settings: CanvasSettings
}>()

const emit = defineEmits<{ back: [] }>()

const canvasRef = ref<InstanceType<typeof CanvasView> | null>(null)
const doc = shallowRef<PaintDocument>(new PaintDocument(props.settings))
const version = ref(0)

const tool = ref<ToolId>('brush')
const color = ref('#f97316')
const brushSize = ref(14)
const hardness = ref(0.72)
const opacity = ref(1)
const flow = ref(0.85)
const spacing = ref(0.08)
const stabilizer = ref(0.4)
const zoom = ref(1)
const pointer = ref<Point | null>(null)

const fileInput = ref<HTMLInputElement | null>(null)

const toolLabel = computed(() => {
  const labels: Record<ToolId, string> = {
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

const docSize = computed(() => `${doc.value.width} × ${doc.value.height}`)

const pointerLabel = computed(() =>
  pointer.value
    ? `${Math.round(pointer.value.x)}, ${Math.round(pointer.value.y)}`
    : '—'
)

function refresh() {
  version.value += 1
  canvasRef.value?.requestRender()
}

function onCanvasChanged() {
  version.value += 1
}

function setTool(next: ToolId) {
  tool.value = next
}

function onPickedColor(value: string) {
  color.value = value
}

function undo() {
  if (doc.value.history.undo()) {
    doc.value.markDirty()
    refresh()
  }
}

function redo() {
  if (doc.value.history.redo()) {
    doc.value.markDirty()
    refresh()
  }
}

function addLayer() {
  doc.value.addLayer()
  refresh()
}

function duplicateLayer() {
  doc.value.duplicateLayer()
  refresh()
}

function removeLayer() {
  if (doc.value.deleteLayer()) refresh()
}

function mergeLayer() {
  if (doc.value.mergeDown()) refresh()
}

function reorderLayer(id: string, direction: 'up' | 'down') {
  if (doc.value.reorderLayer(id, direction === 'up' ? 1 : -1)) refresh()
}

function selectLayer(id: string) {
  doc.value.selectLayer(id)
  refresh()
}

function toggleVisible(id: string, visible: boolean) {
  doc.value.setLayerVisible(id, visible)
  refresh()
}

function renameLayer(id: string, name: string) {
  doc.value.renameLayer(id, name)
  refresh()
}

function setLayerOpacity(id: string, value: number) {
  doc.value.setLayerOpacity(id, value)
  refresh()
}

function setLayerBlend(id: string, value: BlendMode) {
  doc.value.setLayerBlend(id, value)
  refresh()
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
  } catch {
    window.alert('プロジェクトを読み込めませんでした')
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

  switch (e.key.toLowerCase()) {
    case 'b':
      setTool('brush')
      break
    case 'e':
      setTool('eraser')
      break
    case 'g':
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
      canvasRef.value?.zoomBy(1 / zoom.value)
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
})
</script>

<template>
  <div class="workspace">
    <header class="topbar">
      <div class="left">
        <button class="logo-btn" @click="emit('back')" title="スタートに戻る">
          <span class="logo-mark">V</span>
          <span class="logo-text">VersePaint</span>
        </button>

        <div class="divider"></div>

        <div class="history-group">
          <button
            class="icon-btn"
            :disabled="!canUndo"
            :title="canUndo ? `元に戻す: ${undoLabel} (Ctrl+Z)` : '元に戻す'"
            @click="undo"
          >
            <svg viewBox="0 0 20 20">
              <path d="M8 5 4 9l4 4" />
              <path d="M4.5 9H12a4 4 0 0 1 0 8h-2" />
            </svg>
          </button>
          <button
            class="icon-btn"
            :disabled="!canRedo"
            :title="canRedo ? `やり直す: ${redoLabel} (Ctrl+Shift+Z)` : 'やり直す'"
            @click="redo"
          >
            <svg viewBox="0 0 20 20">
              <path d="m12 5 4 4-4 4" />
              <path d="M15.5 9H8a4 4 0 0 0 0 8h2" />
            </svg>
          </button>
        </div>

        <span class="doc-info">{{ docSize }}</span>
      </div>

      <div class="center">
        <span class="mode-pill">ラスター</span>
        <span class="tool-pill">{{ toolLabel }}</span>
      </div>

      <div class="right">
        <button class="ghost-btn" title="プロジェクトを開く (Ctrl+O)" @click="openProject">
          開く
        </button>
        <button class="ghost-btn" title="プロジェクトを保存 (Ctrl+S)" @click="saveProject">
          保存
        </button>
        <button class="ghost-btn accent" title="PNG 書き出し (Ctrl+Shift+E)" @click="exportPNG">
          書き出し
        </button>
        <div class="divider"></div>
        <div class="zoom-control">
          <button class="icon-btn small" title="縮小" @click="zoomOut">−</button>
          <button class="zoom-value" title="表示をフィット (0)" @click="fitView">
            {{ Math.round(zoom * 100) }}%
          </button>
          <button class="icon-btn small" title="拡大" @click="zoomIn">＋</button>
        </div>
      </div>
    </header>

    <div class="main">
      <LeftPanel
        v-model:color="color"
        v-model:brush-size="brushSize"
        v-model:hardness="hardness"
        v-model:opacity="opacity"
        v-model:flow="flow"
        v-model:spacing="spacing"
        v-model:stabilizer="stabilizer"
        :layers="layers"
        :active-id="activeId"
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
          @update:zoom="setZoom"
          @cursor-pos="pointer = $event"
          @picked-color="onPickedColor"
          @changed="onCanvasChanged"
        />
      </div>

      <RightTools :tool="tool" @set-tool="setTool" />
    </div>

    <footer class="statusbar">
      <span>{{ toolLabel }} · {{ brushSize }}px</span>
      <span class="sep">|</span>
      <span>{{ color }}</span>
      <span class="sep">|</span>
      <span>カーソル {{ pointerLabel }}</span>
      <span class="grow"></span>
      <span class="shortcut">B ブラシ · E 消しゴム · G 塗り · Space 移動 · [ ] サイズ</span>
    </footer>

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
  background: #0a0a0a;
  color: #e5e5e5;
}
.topbar {
  height: 46px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 10px;
  border-bottom: 1px solid #232323;
  background: #101010;
  flex-shrink: 0;
  gap: 12px;
}
.left,
.right {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.center {
  display: flex;
  align-items: center;
  gap: 6px;
}
.divider {
  width: 1px;
  height: 20px;
  background: #2a2a2a;
}
.logo-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  background: none;
  border: none;
  color: inherit;
  padding: 4px 6px;
  border-radius: 6px;
  flex-shrink: 0;
}
.logo-btn:hover { background: #1a1a1a; }
.logo-mark {
  width: 23px;
  height: 23px;
  border-radius: 6px;
  background: #34d399;
  color: #06130d;
  font-weight: 700;
  font-size: 13px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.logo-text {
  font-size: 13px;
  font-weight: 600;
}
.history-group {
  display: flex;
  gap: 3px;
}
.icon-btn {
  width: 30px;
  height: 30px;
  border: 1px solid transparent;
  background: transparent;
  color: #b0b0b0;
  border-radius: 6px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}
.icon-btn:hover:not(:disabled) {
  background: #1d1d1d;
  color: #fff;
}
.icon-btn:disabled {
  opacity: 0.3;
  cursor: default;
}
.icon-btn svg {
  width: 17px;
  height: 17px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.icon-btn.small {
  width: 24px;
  height: 24px;
  font-size: 14px;
  color: #9a9a9a;
}
.doc-info {
  font-size: 11px;
  color: #6f6f6f;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.mode-pill {
  font-size: 10px;
  color: #7a7a7a;
  border: 1px solid #2b2b2b;
  border-radius: 999px;
  padding: 2px 8px;
  background: #161616;
}
.tool-pill {
  font-size: 11px;
  color: #c8c8c8;
  background: #1a1a1a;
  border-radius: 999px;
  padding: 3px 10px;
  white-space: nowrap;
}
.ghost-btn {
  background: #171717;
  border: 1px solid #2c2c2c;
  color: #c7c7c7;
  font-size: 11px;
  padding: 5px 10px;
  border-radius: 6px;
  white-space: nowrap;
}
.ghost-btn:hover {
  background: #202020;
  border-color: #3b3b3b;
  color: #fff;
}
.ghost-btn.accent {
  background: #173a2a;
  border-color: #2f6b4f;
  color: #6ee7b7;
}
.ghost-btn.accent:hover {
  background: #1c4632;
  border-color: #3f8a65;
}
.zoom-control {
  display: flex;
  align-items: center;
  gap: 1px;
  background: #171717;
  border: 1px solid #2c2c2c;
  border-radius: 6px;
  padding: 1px;
}
.zoom-value {
  width: 52px;
  height: 24px;
  border: none;
  background: transparent;
  color: #c7c7c7;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  border-radius: 4px;
}
.zoom-value:hover { background: #232323; }
.main {
  flex: 1;
  display: flex;
  min-height: 0;
}
.canvas-area {
  flex: 1;
  position: relative;
  overflow: hidden;
  min-width: 0;
}
.statusbar {
  height: 26px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px;
  background: #101010;
  border-top: 1px solid #1f1f1f;
  font-size: 10.5px;
  color: #7d7d7d;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}
.statusbar .sep { color: #333; }
.statusbar .grow { flex: 1; }
.shortcut {
  color: #5b5b5b;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.hidden-input {
  display: none;
}
</style>
