<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useAppStore } from '../stores/app'
import { useLayerStore } from '../stores/layers'
import { useHistoryStore } from '../stores/history'
import CanvasView from './CanvasView.vue'
import LeftPanel from './LeftPanel.vue'
import RightTools from './RightTools.vue'

const app = useAppStore()
const layers = useLayerStore()
const history = useHistoryStore()
const canvasRef = ref<InstanceType<typeof CanvasView> | null>(null)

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
})
</script>

<template>
  <div class="workspace">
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
        </div>
      </div>

      <div class="right">
        <button class="ghost-btn" @click="canvasRef?.undo()" title="元に戻す (Ctrl+Z)">↩</button>
        <button class="ghost-btn" @click="canvasRef?.redo()" title="やり直し (Ctrl+Y)">↪</button>
        <button class="ghost-btn" @click="canvasRef?.resetView()" title="表示リセット">
          {{ Math.round(app.zoom * 100) }}%
        </button>
        <span class="hint">{{ app.tool }} · {{ app.brushSize }}px</span>
      </div>
    </header>

    <div class="main">
      <LeftPanel />
      <div class="canvas-area">
        <CanvasView ref="canvasRef" />
      </div>
      <RightTools />
    </div>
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
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  border-bottom: 1px solid #1f1f1f;
  background: #111;
  flex-shrink: 0;
}
.logo-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  background: none;
  border: none;
  color: inherit;
  padding: 4px 8px;
  border-radius: 6px;
}
.logo-btn:hover { background: #1a1a1a; }
.logo-mark {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: #34d399;
  color: #0a0a0a;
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
.mode-switch {
  display: flex;
  background: #1a1a1a;
  border-radius: 8px;
  padding: 2px;
  gap: 2px;
}
.mode-switch button {
  border: none;
  background: transparent;
  color: #888;
  font-size: 12px;
  padding: 5px 12px;
  border-radius: 6px;
}
.mode-switch button.active {
  background: #262626;
  color: #fff;
}
.right {
  display: flex;
  align-items: center;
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
}
.ghost-btn:hover {
  background: #222;
  border-color: #444;
}
.hint {
  font-size: 11px;
  color: #666;
  margin-left: 4px;
}
.main {
  flex: 1;
  display: flex;
  min-height: 0;
}
.canvas-area {
  flex: 1;
  position: relative;
  overflow: hidden;
}
</style>
