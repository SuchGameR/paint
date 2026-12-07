<script setup lang="ts">
import { useAppStore } from '../stores/app'
import { useLayerStore } from '../stores/layers'

const app = useAppStore()
const layers = useLayerStore()

const swatches = [
  '#171717', '#ffffff', '#ef4444', '#f59e0b',
  '#10b981', '#3b82f6', '#8b5cf6', '#ec4899',
  '#06b6d4', '#84cc16', '#f97316', '#64748b',
]
</script>

<template>
  <aside class="left-panel">
    <!-- Layers -->
    <section class="panel-section">
      <div class="section-header">
        <span>レイヤー</span>
        <div class="header-actions">
          <button class="icon-btn" title="追加" @click="layers.addLayer()">+</button>
          <button
            class="icon-btn"
            title="削除"
            :disabled="layers.layers.length <= 1"
            @click="layers.activeId && layers.removeLayer(layers.activeId)"
          >−</button>
        </div>
      </div>
      <div class="layer-list">
        <div
          v-for="l in [...layers.layers].reverse()"
          :key="l.id"
          class="layer-item"
          :class="{ active: l.id === layers.activeId }"
          @click="layers.setActive(l.id)"
        >
          <button
            class="vis-btn"
            :title="l.visible ? '非表示' : '表示'"
            @click.stop="layers.toggleVisible(l.id)"
          >{{ l.visible ? '◉' : '〇' }}</button>
          <span class="layer-name">{{ l.name }}</span>
        </div>
      </div>
    </section>

    <!-- Color -->
    <section class="panel-section">
      <div class="section-header">色</div>
      <div class="color-preview" :style="{ background: app.color }"></div>
      <input
        type="color"
        :value="app.color"
        class="color-input"
        @input="app.color = ($event.target as HTMLInputElement).value"
      />
      <div class="swatches">
        <button
          v-for="s in swatches"
          :key="s"
          class="swatch"
          :style="{ background: s }"
          @click="app.color = s"
        />
      </div>
    </section>

    <!-- Brush -->
    <section class="panel-section">
      <div class="section-header">ブラシ</div>
      <div class="slider-row">
        <label>サイズ</label>
        <input type="range" min="1" max="150" v-model.number="app.brushSize" />
        <span class="val">{{ app.brushSize }}</span>
      </div>
      <div class="slider-row">
        <label>硬さ</label>
        <input type="range" min="0" max="1" step="0.01" v-model.number="app.hardness" />
        <span class="val">{{ Math.round(app.hardness * 100) }}</span>
      </div>
      <div class="slider-row">
        <label>不透明</label>
        <input type="range" min="0.05" max="1" step="0.01" v-model.number="app.opacity" />
        <span class="val">{{ Math.round(app.opacity * 100) }}</span>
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
.header-actions {
  display: flex;
  gap: 4px;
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
.icon-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.layer-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 200px;
  overflow-y: auto;
}
.layer-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px;
  border-radius: 6px;
  background: #1a1a1a;
  font-size: 13px;
  cursor: pointer;
  border: 1px solid transparent;
}
.layer-item.active {
  background: #1f3d2f;
  border-color: #34d39944;
}
.vis-btn {
  background: none;
  border: none;
  color: #888;
  font-size: 11px;
  padding: 0;
  width: 18px;
}
.layer-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
  width: 40px;
  color: #999;
  flex-shrink: 0;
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
