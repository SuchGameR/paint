<script setup lang="ts">
<<<<<<< HEAD
import { computed, ref } from 'vue'
import type { CanvasBackground, CanvasSettings, DocumentMode } from '../art/types'
import logoUrl from '../assets/verse-paint-logo.svg'

const emit = defineEmits<{
  'start-draw': [settings: CanvasSettings]
  'start-motion': [settings: { width: number; height: number; fps: number }]
}>()

=======
import { ref } from 'vue'
import { useAppStore } from '../stores/app'

const app = useAppStore()
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
const workspace = ref<'draw' | 'motion'>('draw')
const mode = ref<DocumentMode>('finite')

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
<<<<<<< HEAD
    emit('start-draw', {
      mode: mode.value,
      width: mode.value === 'infinite' ? 4096 : drawW.value || 1920,
      height: mode.value === 'infinite' ? 4096 : drawH.value || 1080,
      background: mode.value === 'infinite' ? 'transparent' : drawBg.value,
    })
=======
    app.goDraw()
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
  } else {
    app.goMotion({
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
<<<<<<< HEAD
        <img :src="logoUrl" alt="" class="logo" />
        <div>
          <h1>VersePaint</h1>
          <p class="subtitle">描く環境を選んで開始</p>
        </div>
=======
        <h1>VersePaint</h1>
        <p class="subtitle">Vue 3 · TypeScript · WebGPU準備</p>
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
      </div>

      <div class="workspace-grid">
        <button
          class="ws-card"
          :class="{ active: workspace === 'draw' }"
          @click="workspace = 'draw'"
        >
<<<<<<< HEAD
          <span class="ws-title">イラスト</span>
          <span class="ws-desc">レイヤー · ブラシ · 書き出し</span>
=======
          <div class="ws-title">イラスト</div>
          <div class="ws-desc">レイヤー · ブラシ · 無限キャンバス</div>
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
        </button>
        <button
          class="ws-card"
          :class="{ active: workspace === 'motion' }"
          @click="workspace = 'motion'"
        >
<<<<<<< HEAD
          <span class="ws-title">モーション</span>
          <span class="ws-desc">キーフレーム · セル · オニオン</span>
=======
          <div class="ws-title">モーション</div>
          <div class="ws-desc">キーフレーム · セル · オニオン</div>
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
        </button>
      </div>

      <div v-if="workspace === 'draw'" class="actions">
        <div class="field-label">キャンバス</div>
        <div class="mode-row">
          <button
            class="mode-btn"
            :class="{ active: mode === 'finite' }"
            @click="mode = 'finite'"
          >
            <span class="mode-name">通常キャンバス</span>
            <span class="mode-desc">サイズを指定して作成</span>
          </button>
          <button
            class="mode-btn"
            :class="{ active: mode === 'infinite' }"
            @click="mode = 'infinite'"
          >
            <span class="mode-name">無限キャンバス</span>
            <span class="mode-desc">広い面に自由に描く</span>
          </button>
        </div>

        <template v-if="mode === 'finite'">
          <div class="field-label">サイズ</div>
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
                <button :class="{ active: drawBg === 'white' }" @click="drawBg = 'white'">白</button>
                <button :class="{ active: drawBg === 'transparent' }" @click="drawBg = 'transparent'">透明</button>
              </div>
            </div>
          </div>
        </template>

        <p v-else class="infinite-note">
          用紙のない広いキャンバスです。ホイールでズーム、Space ドラッグ / 中ボタン / 手のひらツールで自由に移動できます。
        </p>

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
  background: #0e0e0e;
  padding: 16px;
  overflow-y: auto;
}
.card {
  width: min(520px, 96vw);
  background: #151515;
  border: 1px solid #2a2a2a;
  border-radius: 8px;
  padding: 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.45);
}
.header {
  display: flex;
  align-items: center;
  gap: 12px;
}
.logo {
  width: 40px;
  height: 40px;
}
.header h1 {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.subtitle {
  font-size: 11.5px;
  color: #8b8b8b;
  margin-top: 2px;
}
.workspace-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.ws-card {
  background: #181818;
  border: 1px solid #2c2c2c;
  border-radius: 6px;
  padding: 12px;
  text-align: left;
  color: inherit;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.ws-card:hover {
  border-color: #454545;
}
.ws-card.active {
  border-color: #c9c9c9;
  background: #1d1d1d;
}
.ws-title {
  font-size: 13px;
  font-weight: 600;
}
.ws-desc {
  font-size: 10.5px;
  color: #7a7a7a;
}
.actions {
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.field-label {
  font-size: 11px;
  color: #8a8a8a;
}
.mode-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.mode-btn {
  display: flex;
  flex-direction: column;
  gap: 2px;
  text-align: left;
  padding: 10px 11px;
  border-radius: 6px;
  border: 1px solid #2c2c2c;
  background: #181818;
  color: #d6d6d6;
}
.mode-btn:hover {
  border-color: #454545;
}
.mode-btn.active {
  border-color: #34d399;
  background: #18211d;
}
.mode-name {
  font-size: 12.5px;
  font-weight: 600;
}
.mode-desc {
  font-size: 10px;
  color: #7d7d7d;
}
.infinite-note {
  font-size: 11px;
  color: #8a8a8a;
  line-height: 1.6;
  background: #111;
  border: 1px solid #242424;
  border-radius: 5px;
  padding: 9px 10px;
}
.preset-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
}
.preset-btn {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 6px 8px;
  border-radius: 4px;
  border: 1px solid #2a2a2a;
  background: #181818;
  color: #c9c9c9;
  text-align: left;
}
.preset-btn:hover {
  border-color: #444;
}
.preset-btn.active {
  border-color: #c9c9c9;
  background: #222;
  color: #fff;
}
.preset-name {
  font-size: 11px;
}
.preset-size {
  font-size: 9.5px;
  color: #707070;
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
  background: #0e0e0e;
  border: 1px solid #2a2a2a;
  border-radius: 4px;
  color: #fff;
  font-size: 12px;
  padding: 5px 7px;
  outline: none;
}
.input-group input:focus {
  border-color: #666;
}
.times {
  color: #555;
  padding-bottom: 7px;
  font-size: 12px;
}
.segmented {
  display: flex;
  background: #0e0e0e;
  border: 1px solid #2a2a2a;
  border-radius: 4px;
  padding: 2px;
  gap: 1px;
}
.segmented button {
  flex: 1;
  border: none;
  background: transparent;
  color: #888;
  font-size: 11px;
  border-radius: 3px;
  padding: 3px 6px;
}
.segmented button.active {
  background: #2a2a2a;
  color: #fff;
}
.primary-btn {
  width: 100%;
  padding: 11px;
  border: none;
  border-radius: 5px;
  background: #e8e8e8;
  color: #111;
  font-size: 13px;
  font-weight: 600;
  margin-top: 2px;
}
.primary-btn:hover {
  background: #fff;
}
</style>
