import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export type ToolId = 'brush' | 'eraser' | 'hand' | 'select' | 'eyedropper' | 'fill' | 'pen'
export type ColorMode = 'raster' | 'vector'
export type Workspace = 'start' | 'draw' | 'motion'

export const useAppStore = defineStore('app', () => {
  const workspace = ref<Workspace>('start')
  const tool = ref<ToolId>('brush')
  const color = ref('#1a1a1a')
  const brushSize = ref(12)
  const hardness = ref(0.85)
  const opacity = ref(1)
  const mode = ref<ColorMode>('raster')
  const zoom = ref(1)
  const motionSettings = ref({ width: 1920, height: 1080, fps: 24 })

  function goStart() {
    workspace.value = 'start'
  }

  function goDraw() {
    workspace.value = 'draw'
  }

  function goMotion(settings: { width: number; height: number; fps: number }) {
    motionSettings.value = settings
    workspace.value = 'motion'
  }

  function setTool(t: ToolId) {
    tool.value = t
  }

  return {
    workspace,
    tool,
    color,
    brushSize,
    hardness,
    opacity,
    mode,
    zoom,
    motionSettings,
    goStart,
    goDraw,
    goMotion,
    setTool,
  }
})
