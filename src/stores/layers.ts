import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export interface Layer {
  id: string
  name: string
  visible: boolean
  locked: boolean
  opacity: number
  blendMode: string
  /** Offscreen canvas holding pixel data */
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
}

let layerIdCounter = 1

function createLayerCanvas(w = 4096, h = 4096): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: false })!
  return { canvas, ctx }
}

export const useLayerStore = defineStore('layers', () => {
  const layers = ref<Layer[]>([])
  const activeId = ref<string | null>(null)

  const activeLayer = computed(() => layers.value.find(l => l.id === activeId.value) ?? null)
  const visibleLayers = computed(() => layers.value.filter(l => l.visible))

  function initDefault() {
    if (layers.value.length > 0) return
    const { canvas, ctx } = createLayerCanvas()
    const id = `layer-${layerIdCounter++}`
    layers.value = [{
      id,
      name: 'Layer 1',
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      canvas,
      ctx,
    }]
    activeId.value = id
  }

  function addLayer(name?: string) {
    const { canvas, ctx } = createLayerCanvas()
    const id = `layer-${layerIdCounter++}`
    const layer: Layer = {
      id,
      name: name ?? `Layer ${layers.value.length + 1}`,
      visible: true,
      locked: false,
      opacity: 1,
      blendMode: 'source-over',
      canvas,
      ctx,
    }
    layers.value.push(layer)
    activeId.value = id
    return layer
  }

  function removeLayer(id: string) {
    if (layers.value.length <= 1) return
    const idx = layers.value.findIndex(l => l.id === id)
    if (idx === -1) return
    layers.value.splice(idx, 1)
    if (activeId.value === id) {
      activeId.value = layers.value[Math.max(0, idx - 1)]?.id ?? layers.value[0]?.id ?? null
    }
  }

  function setActive(id: string) {
    if (layers.value.some(l => l.id === id)) activeId.value = id
  }

  function toggleVisible(id: string) {
    const l = layers.value.find(x => x.id === id)
    if (l) l.visible = !l.visible
  }

  function rename(id: string, name: string) {
    const l = layers.value.find(x => x.id === id)
    if (l) l.name = name
  }

  function moveUp(id: string) {
    const idx = layers.value.findIndex(l => l.id === id)
    if (idx < layers.value.length - 1) {
      const tmp = layers.value[idx]
      layers.value[idx] = layers.value[idx + 1]
      layers.value[idx + 1] = tmp
    }
  }

  function moveDown(id: string) {
    const idx = layers.value.findIndex(l => l.id === id)
    if (idx > 0) {
      const tmp = layers.value[idx]
      layers.value[idx] = layers.value[idx - 1]
      layers.value[idx - 1] = tmp
    }
  }

  return {
    layers,
    activeId,
    activeLayer,
    visibleLayers,
    initDefault,
    addLayer,
    removeLayer,
    setActive,
    toggleVisible,
    rename,
    moveUp,
    moveDown,
  }
})
