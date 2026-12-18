<script setup lang="ts">
<<<<<<< HEAD
import type { ToolId } from '../art/types'

defineProps<{
  tool: ToolId
}>()

const emit = defineEmits<{
  'set-tool': [tool: ToolId]
}>()

const groups: { id: ToolId; label: string; key: string }[][] = [
  [
    { id: 'select', label: '選択', key: 'M' },
    { id: 'shape', label: '図形', key: 'U' },
    { id: 'text', label: 'テキスト', key: 'T' },
  ],
  [
    { id: 'brush', label: 'ブラシ', key: 'B' },
    { id: 'eraser', label: '消しゴム', key: 'E' },
    { id: 'bucket', label: '塗りつぶし', key: 'G' },
  ],
  [
    { id: 'eyedropper', label: 'スポイト', key: 'I' },
    { id: 'move', label: '移動', key: 'V' },
    { id: 'hand', label: '手のひら', key: 'H' },
  ],
=======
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
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
]
</script>

<template>
  <aside class="right-tools">
<<<<<<< HEAD
    <template v-for="(group, gi) in groups" :key="gi">
      <div v-if="gi > 0" class="divider"></div>
      <button
        v-for="t in group"
        :key="t.id"
        class="tool-btn"
        :class="{ active: tool === t.id }"
        :title="`${t.label} (${t.key})`"
        @click="emit('set-tool', t.id)"
      >
        <svg v-if="t.id === 'select'" viewBox="0 0 24 24">
          <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" />
          <path d="M9 9h6v6H9z" stroke-dasharray="2 2" />
        </svg>
        <svg v-else-if="t.id === 'shape'" viewBox="0 0 24 24">
          <rect x="3.5" y="4" width="9" height="9" rx="1.2" />
          <circle cx="15.5" cy="15.5" r="5" />
        </svg>
        <svg v-else-if="t.id === 'text'" viewBox="0 0 24 24">
          <path d="M5 5.5h14M12 5.5V19M8.5 19h7" />
        </svg>
        <svg v-else-if="t.id === 'brush'" viewBox="0 0 24 24">
          <path d="M15.5 4.5 19.5 8.5 9.5 18.5 5 19l.5-4.5 10-10Z" />
          <path d="M13.5 6.5l4 4" />
        </svg>
        <svg v-else-if="t.id === 'eraser'" viewBox="0 0 24 24">
          <path d="M4.5 15.5 13 7a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8l-6.2 6.2a2 2 0 0 1-2.8 0l-5.5-5.5a2 2 0 0 1 0-2.8Z" />
          <path d="M9 19.5h10" />
        </svg>
        <svg v-else-if="t.id === 'bucket'" viewBox="0 0 24 24">
          <path d="M6 10 12.5 3.5l7 7L13 17a2 2 0 0 1-2.8 0L6 12.8a2 2 0 0 1 0-2.8Z" />
          <path d="M9 5.5 15.5 12" />
          <path d="M20 15c.9 1.2 1.5 2.2 1.5 3a1.5 1.5 0 0 1-3 0c0-.8.6-1.8 1.5-3Z" fill="currentColor" stroke="none" />
        </svg>
        <svg v-else-if="t.id === 'eyedropper'" viewBox="0 0 24 24">
          <path d="M14.5 5.5 18.5 9.5" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3l-2 2-3-3 2-2Z" />
          <path d="M14.5 6.5 8 13v3h3l6.5-6.5" />
          <path d="M5 19.5 8 16" />
        </svg>
        <svg v-else-if="t.id === 'move'" viewBox="0 0 24 24">
          <path d="M12 3v18M3 12h18" />
          <path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
        </svg>
        <svg v-else viewBox="0 0 24 24">
          <path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11" />
          <path d="M11 10V4.5a1.5 1.5 0 0 1 3 0V11" />
          <path d="M14 10V6a1.5 1.5 0 0 1 3 0v6" />
          <path d="M17 9a1.5 1.5 0 0 1 3 0v5.5a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.6-2.2L3.7 13.2a1.6 1.6 0 0 1 2.4-2.1L8 13" />
        </svg>
      </button>
    </template>
=======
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
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
  </aside>
</template>

<style scoped>
.right-tools {
  width: 52px;
  background: #141414;
  border-left: 1px solid #262626;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 8px 0;
  gap: 5px;
  flex-shrink: 0;
  overflow-y: auto;
}
.divider {
  width: 26px;
  height: 1px;
  background: #262626;
  margin: 2px 0;
  flex-shrink: 0;
}
.tool-btn {
  width: 38px;
  height: 38px;
  border: 1px solid transparent;
  background: transparent;
  color: #9a9a9a;
  border-radius: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  flex-shrink: 0;
  transition: background 0.12s, color 0.12s;
}
.tool-btn svg {
  width: 21px;
  height: 21px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tool-btn:hover {
  background: #1c1c1c;
  color: #e5e5e5;
}
.tool-btn.active {
  background: #272727;
  border-color: #444;
  color: #f0f0f0;
}
</style>
