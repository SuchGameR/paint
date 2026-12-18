<script setup lang="ts">
import { ref } from 'vue'
import StartScreen from './components/StartScreen.vue'
import DrawWorkspace from './components/DrawWorkspace.vue'
import type { CanvasSettings } from './art/types'

type Workspace = 'start' | 'draw' | 'motion'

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
</template>
