<script setup lang="ts">
import { computed } from 'vue'
import { useAppStore } from './stores/app'
import StartScreen from './components/StartScreen.vue'
import DrawWorkspace from './components/DrawWorkspace.vue'

const app = useAppStore()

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
