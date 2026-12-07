<script setup lang="ts">
import { useAppStore, type ToolId } from '../stores/app'

const app = useAppStore()

const tools: { id: ToolId; label: string; icon: string }[] = [
  { id: 'select', label: '選択', icon: '↖' },
  { id: 'pen', label: 'ペン', icon: '🖊' },
  { id: 'brush', label: 'ブラシ', icon: '✎' },
  { id: 'eraser', label: '消しゴム', icon: '⌫' },
  { id: 'fill', label: '塗りつぶし', icon: '🪣' },
  { id: 'eyedropper', label: 'スポイト', icon: '💉' },
  { id: 'hand', label: '手のひら', icon: '✋' },
]
</script>

<template>
  <aside class="right-tools">
    <button
      v-for="t in tools"
      :key="t.id"
      class="tool-btn"
      :class="{ active: app.tool === t.id }"
      :title="t.label"
      @click="app.setTool(t.id)"
    >
      <span class="icon">{{ t.icon }}</span>
    </button>
  </aside>
</template>

<style scoped>
.right-tools {
  width: 48px;
  background: #111;
  border-left: 1px solid #1f1f1f;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 8px 0;
  gap: 4px;
  flex-shrink: 0;
}
.tool-btn {
  width: 36px;
  height: 36px;
  border: none;
  background: transparent;
  color: #888;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
}
.tool-btn:hover {
  background: #1a1a1a;
  color: #ccc;
}
.tool-btn.active {
  background: #1f3d2f;
  color: #34d399;
}
</style>
