<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from './stores/app'
import StartScreen from './components/StartScreen.vue'
import DrawWorkspace from './components/DrawWorkspace.vue'
import type { CanvasSettings } from './art/types'

const app = useAppStore()

<<<<<<< HEAD
const workspace = ref<Workspace>('start')
const canvasSettings = ref<CanvasSettings>({
  mode: 'finite',
  width: 1920,
  height: 1080,
  background: 'white',
})
const motionSettings = ref({ width: 1920, height: 1080, fps: 24 })

function goDraw(settings: CanvasSettings) {
  canvasSettings.value = settings
  workspace.value = 'draw'
}

function goMotion(settings: { width: number; height: number; fps: number }) {
  motionSettings.value = settings
  workspace.value = 'motion'
  console.log('Motion mode not yet implemented', settings)
  alert('モーションモードはこれから実装します。まずはイラストモードを使ってください。')
  workspace.value = 'start'
}

function backToStart() {
  workspace.value = 'start'
}
</script>

<template>
  <StartScreen
    v-if="workspace === 'start'"
    @start-draw="goDraw"
    @start-motion="goMotion"
  />
  <DrawWorkspace
    v-else-if="workspace === 'draw'"
    :settings="canvasSettings"
    @back="backToStart"
  />
=======
const isStart = computed(() => app.workspace === 'start')
const isDraw = computed(() => app.workspace === 'draw')
</script>

<template>
  <StartScreen v-if="isStart" />
  <DrawWorkspace v-else-if="isDraw" />
  <div v-else class="placeholder">
    <p>モーションモードは準備中です</p>
    <button @click="app.goStart()">戻る</button>
  </div>
>>>>>>> 06d0a8793dce00086a5d1bb6b30a986a7a4d7a87
</template>

<style scoped>
.placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  background: #0a0a0a;
  color: #aaa;
}
.placeholder button {
  padding: 10px 20px;
  border-radius: 8px;
  border: 1px solid #333;
  background: #1a1a1a;
  color: #eee;
}
</style>
