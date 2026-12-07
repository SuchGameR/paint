<script setup lang="ts">
import { ref, reactive } from 'vue'
import CanvasView from './CanvasView.vue'
import LeftPanel from './LeftPanel.vue'
import RightTools from './RightTools.vue'

const emit = defineEmits<{ back: [] }>()

const state = reactive({
  tool: 'brush' as 'brush' | 'eraser' | 'hand' | 'select' | 'eyedropper',
  color: '#ff6600',
  brushSize: 8,
  hardness: 0.72,
  opacity: 1,
  mode: 'raster' as 'vector' | 'raster',
  zoom: 1,
  panX: 0,
  panY: 0,
})

function setTool(t: typeof state.tool) {
  state.tool = t
}
</script>

<template>
  <div class="workspace">
    <!-- Top bar -->
    <header class="topbar">
      <div class="left">
        <button class="logo-btn" @click="emit('back')" title="スタートに戻る">
          <span class="logo-mark">V</span>
          <span class="logo-text">VersePaint</span>
        </button>
      </div>
      <div class="center">
        <div class="mode-switch">
          <button
            :class="{ active: state.mode === 'vector' }"
            @click="state.mode = 'vector'"
          >ベクター</button>
          <button
            :class="{ active: state.mode === 'raster' }"
            @click="state.mode = 'raster'"
          >ラスター</button>
        </div>
      </div>
      <div class="right">
        <span class="hint">{{ state.tool }} · size {{ state.brushSize }}</span>
      </div>
    </header>

    <div class="main">
      <LeftPanel
        :color="state.color"
        :brush-size="state.brushSize"
        :hardness="state.hardness"
        @update:color="state.color = $event"
        @update:brush-size="state.brushSize = $event"
        @update:hardness="state.hardness = $event"
      />

      <div class="canvas-area">
        <CanvasView
          :tool="state.tool"
          :color="state.color"
          :brush-size="state.brushSize"
          :hardness="state.hardness"
          :opacity="state.opacity"
        />
      </div>

      <RightTools
        :tool="state.tool"
        @set-tool="setTool"
      />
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
.hint {
  font-size: 11px;
  color: #666;
}
.main {
  flex: 1;
  display: flex;
  min-height: 0;
}
.canvas-area {
  flex: 1;
  position: relative;
  background: #171717;
  overflow: hidden;
}
</style>
