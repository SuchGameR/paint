export interface HistoryEntry {
  label: string
  undo: () => void
  redo: () => void
}

export class HistoryStack {
  private entries: HistoryEntry[] = []
  private index = 0

  constructor(private readonly limit = 40) {}

  push(entry: HistoryEntry) {
    this.entries.length = this.index
    this.entries.push(entry)
    if (this.entries.length > this.limit) {
      this.entries.shift()
    }
    this.index = this.entries.length
  }

  get canUndo() {
    return this.index > 0
  }

  get canRedo() {
    return this.index < this.entries.length
  }

  get undoLabel() {
    return this.canUndo ? this.entries[this.index - 1].label : ''
  }

  get redoLabel() {
    return this.canRedo ? this.entries[this.index].label : ''
  }

  undo() {
    if (!this.canUndo) return false
    this.index -= 1
    this.entries[this.index].undo()
    return true
  }

  redo() {
    if (!this.canRedo) return false
    this.entries[this.index].redo()
    this.index += 1
    return true
  }

  clear() {
    this.entries = []
    this.index = 0
  }
}
