<script setup lang="ts">
import { ref } from 'vue'
import StartScreen from './components/StartScreen.vue'
import DrawWorkspace from './components/DrawWorkspace.vue'

type Workspace = 'start' | 'draw' | 'motion'

const workspace = ref<Workspace>('start')
const motionSettings = ref({ width: 1920, height: 1080, fps: 24 })

function goDraw() {
  workspace.value = 'draw'
}

function goMotion(settings: { width: number; height: number; fps: number }) {
  motionSettings.value = settings
  workspace.value = 'motion'
  // TODO: Motion mode
  console.log('Motion mode not yet implemented', settings)
  // For now fall back or show message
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
    @back="backToStart"
  />
</template>
