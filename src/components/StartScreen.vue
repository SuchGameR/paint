<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CanvasBackground, CanvasSettings } from '../art/types'

const emit = defineEmits<{
  'start-draw': [settings: CanvasSettings]
  'start-motion': [settings: { width: number; height: number; fps: number }]
}>()

const workspace = ref<'draw' | 'motion'>('draw')

const drawW = ref(1920)
const drawH = ref(1080)
const drawBg = ref<CanvasBackground>('white')

const motionW = ref(1920)
const motionH = ref(1080)
const motionFps = ref(24)

const presets = [
  { label: 'フルHD', w: 1920, h: 1080 },
  { label: 'スクエア', w: 1080, h: 1080 },
  { label: 'A4 縦', w: 2480, h: 3508 },
  { label: 'A4 横', w: 3508, h: 2480 },
  { label: 'HD', w: 1280, h: 720 },
  { label: 'ポートレート', w: 1200, h: 1600 },
]

const activePreset = computed(() =>
  presets.find((p) => p.w === drawW.value && p.h === drawH.value)
)

function applyPreset(w: number, h: number) {
  drawW.value = w
  drawH.value = h
}

function start() {
  if (workspace.value === 'draw') {
    emit('start-draw', {
      width: drawW.value || 1920,
      height: drawH.value || 1080,
      background: drawBg.value,
    })
  } else {
    emit('start-motion', {
      width: motionW.value || 1920,
      height: motionH.value || 1080,
      fps: motionFps.value || 24,
    })
  }
}
</script>

<template>
  <div class="start-screen">
    <div class="card">
      <div class="header">
        <div class="wordmark">
          <span class="mark">V</span>
          <h1>VersePaint</h1>
        </div>
        <p class="subtitle">描く環境を選んで開始</p>
      </div>

      <div class="workspace-grid">
        <button
          class="ws-card"
          :class="{ active: workspace === 'draw' }"
          @click="workspace = 'draw'"
        >
          <span class="ws-icon">
            <svg viewBox="0 0 24 24">
              <path d="M15.5 4.5 19.5 8.5 9.5 18.5 5 19l.5-4.5 10-10Z" />
              <path d="M13.5 6.5l4 4" />
            </svg>
          </span>
          <span class="ws-title">イラスト</span>
          <span class="ws-desc">レイヤー · ブラシ · 書き出し</span>
        </button>

        <button
          class="ws-card"
          :class="{ active: workspace === 'motion' }"
          @click="workspace = 'motion'"
        >
          <span class="ws-icon">
            <svg viewBox="0 0 24 24">
              <path d="M4 5.5h16v13H4z" />
              <path d="m10 9 5 3-5 3V9Z" />
            </svg>
          </span>
          <span class="ws-title">モーション</span>
          <span class="ws-desc">キーフレーム · セル · オニオン</span>
        </button>
      </div>

      <div v-if="workspace === 'draw'" class="actions">
        <div class="field-label">キャンバスサイズ</div>
        <div class="preset-grid">
          <button
            v-for="preset in presets"
            :key="preset.label"
            class="preset-btn"
            :class="{ active: activePreset?.label === preset.label }"
            @click="applyPreset(preset.w, preset.h)"
          >
            <span class="preset-name">{{ preset.label }}</span>
            <span class="preset-size">{{ preset.w }}×{{ preset.h }}</span>
          </button>
        </div>

        <div class="size-row">
          <div class="input-group">
            <label>幅</label>
            <input v-model.number="drawW" type="number" min="16" max="8192" />
          </div>
          <span class="times">×</span>
          <div class="input-group">
            <label>高さ</label>
            <input v-model.number="drawH" type="number" min="16" max="8192" />
          </div>
          <div class="input-group">
            <label>背景</label>
            <div class="segmented">
              <button
                :class="{ active: drawBg === 'white' }"
                @click="drawBg = 'white'"
              >白</button>
              <button
                :class="{ active: drawBg === 'transparent' }"
                @click="drawBg = 'transparent'"
              >透明</button>
            </div>
          </div>
        </div>

        <button class="primary-btn" @click="start">イラストを開始</button>
      </div>

      <div v-else class="actions">
        <div class="size-row">
          <div class="input-group">
            <label>幅</label>
            <input v-model.number="motionW" type="number" />
          </div>
          <div class="input-group">
            <label>高さ</label>
            <input v-model.number="motionH" type="number" />
          </div>
          <div class="input-group">
            <label>FPS</label>
            <input v-model.number="motionFps" type="number" />
          </div>
        </div>
        <button class="primary-btn" @click="start">モーションを開始</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.start-screen {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(1200px 600px at 50% -10%, #14231c 0%, #0a0a0a 55%);
  padding: 16px;
  overflow-y: auto;
}
.card {
  width: min(520px, 96vw);
  background: #111;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 18px;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 18px;
  box-shadow: 0 30px 80px rgba(0, 0, 0, 0.6);
}
.header { text-align: center; }
.wordmark {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}
.mark {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: #34d399;
  color: #06130d;
  font-weight: 700;
  font-size: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.header h1 {
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.subtitle {
  font-size: 12px;
  color: #8b8b8b;
  margin-top: 6px;
}
.workspace-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.ws-card {
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  padding: 14px;
  text-align: left;
  color: inherit;
  display: flex;
  flex-direction: column;
  gap: 4px;
  transition: border-color 0.15s, background 0.15s;
}
.ws-card:hover { border-color: rgba(255, 255, 255, 0.32); }
.ws-card.active {
  border-color: #34d399;
  background: rgba(52, 211, 153, 0.07);
}
.ws-icon {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: #1a1a1a;
  border: 1px solid #2c2c2c;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 6px;
}
.ws-card.active .ws-icon {
  background: #16281f;
  border-color: #2f6b4f;
  color: #4ade80;
}
.ws-icon svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ws-title {
  font-size: 13px;
  font-weight: 600;
}
.ws-desc {
  font-size: 10.5px;
  color: #777;
}
.actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.field-label {
  font-size: 11px;
  color: #8a8a8a;
}
.preset-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.preset-btn {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 7px 8px;
  border-radius: 7px;
  border: 1px solid #2a2a2a;
  background: #161616;
  color: #ccc;
  text-align: left;
}
.preset-btn:hover { border-color: #3c3c3c; }
.preset-btn.active {
  border-color: #34d399;
  background: rgba(52, 211, 153, 0.08);
  color: #eafff6;
}
.preset-name { font-size: 11px; }
.preset-size {
  font-size: 9.5px;
  color: #6f6f6f;
  font-variant-numeric: tabular-nums;
}
.size-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
.input-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1;
  min-width: 0;
}
.input-group label {
  font-size: 10.5px;
  color: #8a8a8a;
}
.input-group input {
  width: 100%;
  background: #0c0c0c;
  border: 1px solid #2a2a2a;
  border-radius: 6px;
  color: #fff;
  font-size: 12px;
  padding: 6px 8px;
  outline: none;
}
.input-group input:focus {
  border-color: #34d399;
}
.times {
  color: #555;
  padding-bottom: 8px;
  font-size: 12px;
}
.segmented {
  display: flex;
  background: #0c0c0c;
  border: 1px solid #2a2a2a;
  border-radius: 6px;
  padding: 2px;
  gap: 2px;
}
.segmented button {
  flex: 1;
  border: none;
  background: transparent;
  color: #888;
  font-size: 11px;
  border-radius: 4px;
  padding: 4px 6px;
}
.segmented button.active {
  background: #232323;
  color: #fff;
}
.primary-btn {
  width: 100%;
  padding: 13px;
  border: none;
  border-radius: 10px;
  background: #34d399;
  color: #06130d;
  font-size: 13px;
  font-weight: 600;
  margin-top: 2px;
}
.primary-btn:hover {
  background: #4ade80;
}
</style>
