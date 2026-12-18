<script setup lang="ts">
<<<<<<< HEAD
import { computed } from 'vue'
import type {
  BlendMode,
  LayerInfo,
  SelectionMode,
  ShapeKind,
  ToolId,
} from '../art/types'
import {
  BLEND_MODES,
  SELECTION_MODES,
  SHAPE_KINDS,
} from '../art/types'

const props = defineProps<{
  layers: LayerInfo[]
  activeId: string
  color: string
  brushSize: number
  hardness: number
  opacity: number
  flow: number
  spacing: number
  stabilizer: number
  tool: ToolId
  selectionMode: SelectionMode
  shapeKind: ShapeKind
  fillTolerance: number
}>()

const emit = defineEmits<{
  'update:color': [value: string]
  'update:brushSize': [value: number]
  'update:hardness': [value: number]
  'update:opacity': [value: number]
  'update:flow': [value: number]
  'update:spacing': [value: number]
  'update:stabilizer': [value: number]
  'update:selectionMode': [value: SelectionMode]
  'update:shapeKind': [value: ShapeKind]
  'update:fillTolerance': [value: number]
  select: [id: string]
  add: []
  duplicate: []
  remove: []
  merge: []
  reorder: [id: string, direction: 'up' | 'down']
  'toggle-visible': [id: string, visible: boolean]
  rename: [id: string, name: string]
  'layer-opacity': [id: string, value: number]
  'layer-blend': [id: string, value: BlendMode]
}>()
=======
import { useAppStore } from '../stores/app'
import { useLayerStore } from '../stores/layers'

const app = useAppStore()
const layers = useLayerStore()
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87

const swatches = [
  '#1e1e1e', '#ffffff', '#ef4444', '#f97316',
  '#f59e0b', '#84cc16', '#10b981', '#14b8a6',
  '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6',
  '#ec4899', '#f43f5e', '#a16207', '#64748b',
]

const activeLayer = computed(() =>
  props.layers.find((layer) => layer.id === props.activeId)
)
const activeIndex = computed(() =>
  props.layers.findIndex((layer) => layer.id === props.activeId)
)
const canMerge = computed(
  () => activeIndex.value >= 0 && activeIndex.value < props.layers.length - 1
)
const canDelete = computed(() => props.layers.length > 1)

function num(e: Event) {
  return Number((e.target as HTMLInputElement).value)
}

function startRename(layer: LayerInfo) {
  const name = window.prompt('レイヤー名', layer.name)
  if (name !== null && name.trim()) {
    emit('rename', layer.id, name.trim())
  }
}

function onBlend(e: Event) {
  const value = (e.target as HTMLSelectElement).value as BlendMode
  if (activeLayer.value) emit('layer-blend', activeLayer.value.id, value)
}
</script>

<template>
  <aside class="left-panel">
<<<<<<< HEAD
    <div class="panel-scroll">
      <section class="panel-section layers-section">
        <div class="section-header">
          <span>レイヤー</span>
          <div class="header-actions">
            <button class="icon-btn" title="レイヤーを追加" @click="emit('add')">
              <svg viewBox="0 0 16 16"><path d="M8 3v10M3 8h10" /></svg>
            </button>
            <button class="icon-btn" title="複製" @click="emit('duplicate')">
              <svg viewBox="0 0 16 16">
                <rect x="5.5" y="2.5" width="8" height="8" rx="1.2" />
                <path d="M2.5 5.5h1M2.5 8h1M2.5 10.5h1M5.5 13.5h8" />
              </svg>
            </button>
            <button
              class="icon-btn"
              title="下のレイヤーと結合"
              :disabled="!canMerge"
              @click="emit('merge')"
            >
              <svg viewBox="0 0 16 16">
                <path d="M8 2v8M5 7l3 3 3-3M2.5 13.5h11" />
              </svg>
            </button>
            <button
              class="icon-btn danger"
              title="レイヤーを削除"
              :disabled="!canDelete"
              @click="emit('remove')"
            >
              <svg viewBox="0 0 16 16">
                <path d="M3.5 4.5h9M6.5 4.5V3h3v1.5M5 4.5l.6 8.5h4.8l.6-8.5" />
              </svg>
            </button>
          </div>
        </div>

        <div v-if="activeLayer" class="layer-props">
          <div class="prop-row">
            <label>合成</label>
            <select :value="activeLayer.blend" @change="onBlend">
              <option v-for="mode in BLEND_MODES" :key="mode.id" :value="mode.id">
                {{ mode.label }}
              </option>
            </select>
          </div>
          <div class="prop-row">
            <label>不透明度</label>
            <input
              type="range"
              min="0"
              max="100"
              :value="Math.round(activeLayer.opacity * 100)"
              @input="emit('layer-opacity', activeLayer.id, num($event) / 100)"
            />
            <span class="val">{{ Math.round(activeLayer.opacity * 100) }}</span>
          </div>
        </div>

        <div class="layer-list">
          <div
            v-for="(layer, index) in layers"
            :key="layer.id"
            class="layer-item"
            :class="{ active: layer.id === activeId }"
            @click="emit('select', layer.id)"
          >
            <button
              class="eye-btn"
              :class="{ off: !layer.visible }"
              :title="layer.visible ? '非表示' : '表示'"
              @click.stop="emit('toggle-visible', layer.id, !layer.visible)"
            >
              <svg v-if="layer.visible" viewBox="0 0 16 16">
                <path d="M1.5 8s2.4-4 6.5-4 6.5 4 6.5 4-2.4 4-6.5 4-6.5-4-6.5-4Z" />
                <circle cx="8" cy="8" r="1.8" />
              </svg>
              <svg v-else viewBox="0 0 16 16">
                <path d="M2.5 3.5l11 9M1.5 8s2.4-4 6.5-4c1.3 0 2.4.4 3.4 1M14.5 8s-2.4 4-6.5 4c-1.3 0-2.4-.4-3.4-1" />
              </svg>
            </button>
            <img class="layer-thumb" :src="layer.thumb" alt="" />
            <div class="layer-main" @dblclick.stop="startRename(layer)">
              <span class="layer-name">{{ layer.name }}</span>
              <span class="layer-meta">{{ Math.round(layer.opacity * 100) }}%</span>
            </div>
            <div class="layer-order">
              <button
                class="mini-btn"
                title="上へ"
                :disabled="index === 0"
                @click.stop="emit('reorder', layer.id, 'up')"
              >▲</button>
              <button
                class="mini-btn"
                title="下へ"
                :disabled="index === layers.length - 1"
                @click.stop="emit('reorder', layer.id, 'down')"
              >▼</button>
            </div>
          </div>
        </div>
      </section>

      <section class="panel-section">
        <div class="section-header"><span>色</span></div>
        <div class="color-block">
          <div class="color-preview" :style="{ background: color }"></div>
          <input
            type="color"
            :value="color"
            class="color-input"
            @input="emit('update:color', ($event.target as HTMLInputElement).value)"
          />
        </div>
        <div class="swatches">
          <button
            v-for="s in swatches"
            :key="s"
            class="swatch"
            :class="{ selected: s.toLowerCase() === color.toLowerCase() }"
            :style="{ background: s }"
            @click="emit('update:color', s)"
          />
        </div>
      </section>

      <section v-if="tool === 'select'" class="panel-section">
        <div class="section-header"><span>選択</span></div>
        <div class="mode-grid">
          <button
            v-for="mode in SELECTION_MODES"
            :key="mode.id"
            class="segment-btn"
            :class="{ active: selectionMode === mode.id }"
            type="button"
            @click="emit('update:selectionMode', mode.id)"
          >
            {{ mode.label }}
          </button>
        </div>
        <p class="hint">
          ドラッグで範囲を作成。範囲内をドラッグで移動、ハンドルで拡大縮小・回転できます。
          多角形はクリックで頂点を追加し、最初の点または Enter で確定。
        </p>
      </section>

      <section v-if="tool === 'shape'" class="panel-section">
        <div class="section-header"><span>図形</span></div>
        <div class="mode-grid">
          <button
            v-for="kind in SHAPE_KINDS"
            :key="kind.id"
            class="segment-btn"
            :class="{ active: shapeKind === kind.id }"
            type="button"
            @click="emit('update:shapeKind', kind.id)"
          >
            {{ kind.label }}
          </button>
        </div>
        <p class="hint">Shift で角度や縦横比を固定できます。</p>
      </section>

      <section v-if="tool === 'bucket'" class="panel-section">
        <div class="section-header"><span>塗りつぶし</span></div>
        <div class="slider-row">
          <label>許容差</label>
          <input
            type="range" min="0" max="255" :value="fillTolerance"
            @input="emit('update:fillTolerance', num($event))"
          />
          <span class="val">{{ fillTolerance }}</span>
        </div>
      </section>

      <section class="panel-section">
        <div class="section-header">
          <span>{{ tool === 'text' ? 'テキスト' : tool === 'shape' ? 'ブラシ・線幅' : 'ブラシ' }}</span>
        </div>
        <div class="slider-row">
          <label>サイズ</label>
          <input
            type="range" min="1" max="400" :value="brushSize"
            @input="emit('update:brushSize', num($event))"
          />
          <span class="val">{{ brushSize }}</span>
        </div>
        <div class="slider-row">
          <label>硬さ</label>
          <input
            type="range" min="0" max="100" :value="Math.round(hardness * 100)"
            @input="emit('update:hardness', num($event) / 100)"
          />
          <span class="val">{{ Math.round(hardness * 100) }}</span>
        </div>
        <div class="slider-row">
          <label>不透明度</label>
          <input
            type="range" min="1" max="100" :value="Math.round(opacity * 100)"
            @input="emit('update:opacity', num($event) / 100)"
          />
          <span class="val">{{ Math.round(opacity * 100) }}</span>
        </div>
        <div class="slider-row">
          <label>流量</label>
          <input
            type="range" min="1" max="100" :value="Math.round(flow * 100)"
            @input="emit('update:flow', num($event) / 100)"
          />
          <span class="val">{{ Math.round(flow * 100) }}</span>
        </div>
        <div class="slider-row">
          <label>間隔</label>
          <input
            type="range" min="1" max="50" :value="Math.round(spacing * 100)"
            @input="emit('update:spacing', num($event) / 100)"
          />
          <span class="val">{{ Math.round(spacing * 100) }}</span>
        </div>
        <div class="slider-row">
          <label>手ブレ補正</label>
          <input
            type="range" min="0" max="95" :value="Math.round(stabilizer * 100)"
            @input="emit('update:stabilizer', num($event) / 100)"
          />
          <span class="val">{{ Math.round(stabilizer * 100) }}</span>
        </div>
      </section>
    </div>
=======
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
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
  </aside>
</template>

<style scoped>
.left-panel {
  width: 256px;
  background: #141414;
  border-right: 1px solid #262626;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  min-height: 0;
}
.panel-scroll {
  flex: 1;
  overflow-y: auto;
  min-height: 0;
}
.panel-scroll::-webkit-scrollbar { width: 8px; }
.panel-scroll::-webkit-scrollbar-thumb {
  background: #2a2a2a;
  border-radius: 4px;
}
.panel-section {
  padding: 12px;
  border-bottom: 1px solid #1f1f1f;
}
.layers-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: #8a8a8a;
}
.header-actions {
  display: flex;
  gap: 4px;
}
.header-actions {
  display: flex;
  gap: 4px;
}
.icon-btn {
  width: 24px;
  height: 24px;
  border: 1px solid #2e2e2e;
  background: #191919;
  color: #b5b5b5;
  border-radius: 5px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}
.icon-btn:hover:not(:disabled) {
  background: #232323;
  color: #fff;
  border-color: #3d3d3d;
}
.icon-btn:disabled {
  opacity: 0.32;
  cursor: default;
}
.icon-btn.danger:hover:not(:disabled) {
  color: #f87171;
  border-color: #5b2626;
  background: #251414;
}
.icon-btn svg {
  width: 13px;
  height: 13px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.layer-props {
  background: #161616;
  border: 1px solid #242424;
  border-radius: 7px;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.prop-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
}
.prop-row label {
  width: 52px;
  color: #8f8f8f;
  flex-shrink: 0;
}
.prop-row select {
  flex: 1;
  background: #1d1d1d;
  border: 1px solid #303030;
  color: #ddd;
  border-radius: 4px;
  padding: 3px 4px;
  font-size: 11px;
  outline: none;
}
.prop-row input[type='range'] {
  flex: 1;
  accent-color: #5b9a7e;
  min-width: 0;
}
.prop-row .val {
  width: 26px;
  text-align: right;
  color: #bdbdbd;
  font-variant-numeric: tabular-nums;
}
.layer-list {
  display: flex;
  flex-direction: column;
  gap: 3px;
  max-height: 248px;
  overflow-y: auto;
}
.layer-list::-webkit-scrollbar { width: 6px; }
.layer-list::-webkit-scrollbar-thumb {
  background: #2a2a2a;
  border-radius: 3px;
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
<<<<<<< HEAD
  gap: 6px;
  padding: 5px 6px;
=======
  gap: 8px;
  padding: 7px 8px;
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
  border-radius: 6px;
  border: 1px solid transparent;
  cursor: pointer;
  user-select: none;
}
.layer-item:hover {
  background: #1a1a1a;
<<<<<<< HEAD
}
.layer-item.active {
  background: #242424;
  border-color: #3d3d3d;
}
.eye-btn {
  width: 18px;
  height: 18px;
  border: none;
  background: none;
  color: #b4b4b4;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
=======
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
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
}
.eye-btn.off { color: #4b4b4b; }
.eye-btn svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.3;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.layer-thumb {
  width: 32px;
  height: 32px;
  border-radius: 4px;
  border: 1px solid #333;
  object-fit: cover;
  flex-shrink: 0;
  background: #222;
}
.layer-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.layer-name {
  font-size: 12px;
  color: #dcdcdc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.layer-meta {
  font-size: 10px;
  color: #6d6d6d;
  font-variant-numeric: tabular-nums;
}
.layer-order {
  display: flex;
  flex-direction: column;
  gap: 1px;
  opacity: 0;
  transition: opacity 0.12s;
}
.layer-item:hover .layer-order,
.layer-item.active .layer-order {
  opacity: 1;
}
.mini-btn {
  width: 16px;
  height: 12px;
  border: none;
  background: transparent;
  color: #7d7d7d;
  font-size: 7px;
  line-height: 1;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.mini-btn:hover:not(:disabled) { color: #fff; }
.mini-btn:disabled { opacity: 0.25; cursor: default; }
.color-block {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}
.color-preview {
  flex: 1;
  height: 42px;
  border-radius: 7px;
  border: 1px solid #333;
}
.color-input {
  width: 42px;
  height: 42px;
  border: 1px solid #333;
  border-radius: 7px;
  background: #191919;
  padding: 2px;
  cursor: pointer;
}
.swatches {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 5px;
}
.swatch {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 4px;
  border: 1px solid #333;
  padding: 0;
}
.swatch.selected {
  outline: 2px solid #5b9a7e;
  outline-offset: 1px;
}
.hint {
  font-size: 10.5px;
  color: #7d7d7d;
  line-height: 1.55;
  margin-top: 8px;
}
.mode-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 5px;
  margin-top: 9px;
}
.segment-btn {
  min-height: 28px;
  border: 1px solid #2e2e2e;
  background: #191919;
  color: #b5b5b5;
  border-radius: 5px;
  font-size: 11px;
  padding: 3px 6px;
}
.segment-btn:hover {
  background: #222;
  color: #fff;
  border-color: #3d3d3d;
}
.segment-btn.active {
  background: #24382f;
  border-color: #3d6b57;
  color: #9fe3c2;
}
.slider-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 11px;
}
.slider-row:last-child { margin-bottom: 0; }
.slider-row label {
<<<<<<< HEAD
  width: 62px;
  color: #8f8f8f;
=======
  width: 40px;
  color: #999;
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
  flex-shrink: 0;
}
.slider-row input[type='range'] {
  flex: 1;
  accent-color: #5b9a7e;
  min-width: 0;
}
.slider-row .val {
  width: 30px;
  text-align: right;
  color: #c9c9c9;
  font-variant-numeric: tabular-nums;
}
</style>
