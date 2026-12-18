import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface HistoryEntry {
  layerId: string
  imageData: ImageData
  label: string
}

const MAX_HISTORY = 50

export const useHistoryStore = defineStore('history', () => {
  const undoStack = ref<HistoryEntry[]>([])
  const redoStack = ref<HistoryEntry[]>([])

  function push(layerId: string, imageData: ImageData, label = 'Stroke') {
    undoStack.value.push({ layerId, imageData, label })
    if (undoStack.value.length > MAX_HISTORY) {
      undoStack.value.shift()
    }
    redoStack.value = []
  }

  function undo(): HistoryEntry | null {
    const entry = undoStack.value.pop()
    if (!entry) return null
    return entry
  }

  function redo(): HistoryEntry | null {
    const entry = redoStack.value.pop()
    if (!entry) return null
    return entry
  }

  function pushRedo(entry: HistoryEntry) {
    redoStack.value.push(entry)
  }

  function clear() {
    undoStack.value = []
    redoStack.value = []
  }

  return {
    undoStack,
    redoStack,
    push,
    undo,
    redo,
    pushRedo,
    clear,
  }
})
