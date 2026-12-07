<script setup lang="ts">
defineProps<{
  color: string
  brushSize: number
  hardness: number
}>()

const emit = defineEmits<{
  'update:color': [value: string]
  'update:brushSize': [value: number]
  'update:hardness': [value: number]
}>()

const swatches = [
  '#171717', '#ffffff', '#ef4444', '#f59e0b',
  '#10b981', '#3b82f6', '#8b5cf6', '#ec4899',
  '#06b6d4', '#84cc16', '#f97316', '#64748b',
]
</script>

<template>
  <aside class="left-panel">
    <!-- Layers (placeholder) -->
    <section class="panel-section">
      <div class="section-header">
        <span>レイヤー</span>
        <button class="icon-btn" title="追加">+</button>
      </div>
      <div class="layer-item active">
        <span class="layer-name">Layer 1</span>
        <span class="layer-badge">0</span>
      </div>
    </section>

    <!-- Color -->
    <section class="panel-section">
      <div class="section-header">色</div>
      <div class="color-preview" :style="{ background: color }"></div>
      <input
        type="color"
        :value="color"
        class="color-input"
        @input="emit('update:color', ($event.target as HTMLInputElement).value)"
      />
      <div class="swatches">
        <button
          v-for="s in swatches"
          :key="s"
          class="swatch"
          :style="{ background: s }"
          @click="emit('update:color', s)"
        />
      </div>
    </section>

    <!-- Brush -->
    <section class="panel-section">
      <div class="section-header">ブラシ</div>
      <div class="slider-row">
        <label>サイズ</label>
        <input
          type="range"
          min="1"
          max="100"
          :value="brushSize"
          @input="emit('update:brushSize', Number(($event.target as HTMLInputElement).value))"
        />
        <span class="val">{{ brushSize }}</span>
      </div>
      <div class="slider-row">
        <label>硬さ</label>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          :value="hardness"
          @input="emit('update:hardness', Number(($event.target as HTMLInputElement).value))"
        />
        <span class="val">{{ Math.round(hardness * 100) }}</span>
      </div>
    </section>
  </aside>
</template>

<style scoped>
.left-panel {
  width: 240px;
  background: #111;
  border-right: 1px solid #1f1f1f;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  flex-shrink: 0;
}
.panel-section {
  padding: 12px;
  border-bottom: 1px solid #1f1f1f;
}
.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 600;
  color: #a3a3a3;
  margin-bottom: 10px;
}
.icon-btn {
  width: 22px;
  height: 22px;
  border: 1px solid #333;
  background: #1a1a1a;
  color: #ccc;
  border-radius: 4px;
  font-size: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.layer-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border-radius: 6px;
  background: #1a1a1a;
  font-size: 13px;
}
.layer-item.active {
  background: #1f3d2f;
  border: 1px solid #34d39944;
}
.layer-badge {
  font-size: 11px;
  color: #666;
}
.color-preview {
  width: 100%;
  height: 48px;
  border-radius: 8px;
  border: 1px solid #333;
  margin-bottom: 8px;
}
.color-input {
  width: 100%;
  height: 32px;
  border: none;
  background: transparent;
  cursor: pointer;
  margin-bottom: 10px;
}
.swatches {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 6px;
}
.swatch {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 4px;
  border: 1px solid #333;
  cursor: pointer;
}
.slider-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  font-size: 12px;
}
.slider-row label {
  width: 36px;
  color: #999;
}
.slider-row input[type="range"] {
  flex: 1;
  accent-color: #34d399;
}
.slider-row .val {
  width: 28px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  color: #ccc;
}
</style>
