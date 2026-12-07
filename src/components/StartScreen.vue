<script setup lang="ts">
import { ref } from 'vue'

const emit = defineEmits<{
  'start-draw': []
  'start-motion': [settings: { width: number; height: number; fps: number }]
}>()

const workspace = ref<'draw' | 'motion'>('draw')
const motionW = ref(1920)
const motionH = ref(1080)
const motionFps = ref(24)

function start() {
  if (workspace.value === 'draw') {
    emit('start-draw')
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
        <h1>VersePaint</h1>
        <p class="subtitle">作業環境を選んで開始</p>
      </div>

      <div class="workspace-grid">
        <button
          class="ws-card"
          :class="{ active: workspace === 'draw' }"
          @click="workspace = 'draw'"
        >
          <div class="ws-title">イラスト</div>
          <div class="ws-desc">新UI · フル機能 · 無限キャンバス</div>
        </button>

        <button
          class="ws-card"
          :class="{ active: workspace === 'motion' }"
          @click="workspace = 'motion'"
        >
          <div class="ws-title">モーション</div>
          <div class="ws-desc">キーフレーム・セル・オニオン</div>
        </button>
      </div>

      <div v-if="workspace === 'draw'" class="actions">
        <button class="primary-btn" @click="start">イラストを開始</button>
      </div>

      <div v-else class="actions">
        <div class="size-inputs">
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
  background: #0a0a0a;
  padding: 16px;
}
.card {
  width: min(480px, 96vw);
  background: #111;
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 16px;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.header { text-align: center; }
.header h1 {
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.subtitle {
  font-size: 12px;
  color: #a3a3a3;
  margin-top: 4px;
}
.workspace-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.ws-card {
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 12px;
  padding: 16px;
  text-align: left;
  color: inherit;
  transition: border-color 0.15s, background 0.15s;
}
.ws-card:hover { border-color: rgba(255, 255, 255, 0.4); }
.ws-card.active {
  border-color: #fff;
  background: rgba(255, 255, 255, 0.07);
}
.ws-title {
  font-size: 13px;
  font-weight: 500;
  margin-bottom: 4px;
}
.ws-desc {
  font-size: 11px;
  color: #737373;
}
.actions {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.primary-btn {
  width: 100%;
  padding: 14px;
  border: none;
  border-radius: 12px;
  background: #fff;
  color: #000;
  font-size: 14px;
  font-weight: 500;
}
.primary-btn:hover { opacity: 0.9; }
.size-inputs {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 8px;
}
.input-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.input-group label {
  font-size: 11px;
  color: #a3a3a3;
}
.input-group input {
  width: 100%;
  background: rgba(0, 0, 0, 0.5);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  color: #fff;
  font-size: 13px;
  padding: 6px 8px;
  outline: none;
}
.input-group input:focus {
  border-color: rgba(255, 255, 255, 0.3);
}
</style>
