<script setup lang="ts">
defineProps<{
  tool: string
}>()

const emit = defineEmits<{
  'set-tool': [tool: 'brush' | 'eraser' | 'hand' | 'select' | 'eyedropper']
}>()

const tools = [
  { id: 'select', label: '選択', icon: '↖' },
  { id: 'brush', label: 'ブラシ', icon: '✎' },
  { id: 'eraser', label: '消しゴム', icon: '⌫' },
  { id: 'eyedropper', label: 'スポイト', icon: '💉' },
  { id: 'hand', label: '手のひら', icon: '✋' },
] as const
</script>

<template>
  <aside class="right-tools">
    <button
      v-for="t in tools"
      :key="t.id"
      class="tool-btn"
      :class="{ active: tool === t.id }"
      :title="t.label"
      @click="emit('set-tool', t.id)"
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
