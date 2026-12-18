import type { LayerPatch, RemoteCursor, RemoteStroke } from './types'

export interface CollabPeer {
  id: string
  name: string
  color: string
}

export interface ChatMessage {
  id: string
  peerId: string
  name: string
  color: string
  text: string
  time: number
}

export interface CollabHandlers {
  getSnapshot: () => string
  onPeers: (peers: CollabPeer[]) => void
  onChat: (message: ChatMessage) => void
  onStroke: (stroke: RemoteStroke) => void
  onPatch: (patch: LayerPatch) => void
  onLayerOffset: (index: number, x: number, y: number) => void
  onSnapshot: (json: string) => void
  onCursor: (cursor: RemoteCursor) => void
  onPeerLeft: (id: string) => void
  onStatus: (connected: boolean) => void
}

const PEER_COLORS = [
  '#34d399',
  '#60a5fa',
  '#f472b6',
  '#fbbf24',
  '#a78bfa',
  '#fb7185',
  '#22d3ee',
  '#a3e635',
]

function colorFor(id: string) {
  let hash = 0
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0
  }
  return PEER_COLORS[Math.abs(hash) % PEER_COLORS.length]
}

function makeId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `peer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

interface WireMessage {
  type: string
  from: string
  name?: string
  color?: string
  room?: string
  text?: string
  time?: number
  data?: string
  json?: string
  stroke?: RemoteStroke
  patch?: LayerPatch
  x?: number
  y?: number
  index?: number
}

interface PeerState {
  name: string
  color: string
  lastSeen: number
}

export class CollabSession {
  readonly selfId = makeId()
  selfName = 'ゲスト'
  selfColor = colorFor(this.selfId)

  private channel: BroadcastChannel | null = null
  private handlers: CollabHandlers | null = null
  private peers = new Map<string, PeerState>()
  private heartbeat: number | null = null
  private lastCursorSent = 0
  private room = ''

  get active() {
    return this.channel !== null
  }

  get roomName() {
    return this.room
  }

  connect(room: string, name: string, handlers: CollabHandlers) {
    this.leave()
    if (typeof BroadcastChannel === 'undefined') {
      throw new Error('BroadcastChannel に対応していないブラウザです')
    }
    this.room = room.trim()
    this.selfName = name.trim() || 'ゲスト'
    this.handlers = handlers
    this.channel = new BroadcastChannel(`versepaint-collab-${this.room}`)
    this.channel.onmessage = (event) => this.handle(event.data as WireMessage)
    this.send({ type: 'hello' })
    this.heartbeat = window.setInterval(() => {
      this.send({ type: 'ping' })
      this.prune()
    }, 4000)
    this.handlers.onStatus(true)
    this.emitPeers()
  }

  leave() {
    if (!this.channel) return
    this.send({ type: 'bye' })
    this.channel.close()
    this.channel = null
    if (this.heartbeat !== null) {
      window.clearInterval(this.heartbeat)
      this.heartbeat = null
    }
    this.peers.clear()
    const handlers = this.handlers
    this.handlers = null
    this.room = ''
    handlers?.onStatus(false)
    handlers?.onPeers([])
  }

  private send(message: Omit<WireMessage, 'from'>) {
    if (!this.channel) return
    const payload: WireMessage = { ...message, from: this.selfId }
    try {
      this.channel.postMessage(payload)
    } catch {
      // ignore oversized or closed channel errors
    }
  }

  private isLeaderBefore(extraId?: string) {
    let min = this.selfId
    for (const id of this.peers.keys()) {
      if (id < min) min = id
    }
    if (extraId && extraId < min) min = extraId
    return min === this.selfId
  }

  private emitPeers() {
    if (!this.handlers) return
    const list: CollabPeer[] = []
    for (const [id, state] of this.peers) {
      list.push({ id, name: state.name, color: state.color })
    }
    this.handlers.onPeers(list)
  }

  private prune() {
    const now = Date.now()
    let changed = false
    for (const [id, state] of this.peers) {
      if (now - state.lastSeen > 12000) {
        this.peers.delete(id)
        this.handlers?.onPeerLeft(id)
        changed = true
      }
    }
    if (changed) this.emitPeers()
  }

  private handle(message: WireMessage) {
    if (!message || message.from === this.selfId) return
    const handlers = this.handlers
    if (!handlers) return

    switch (message.type) {
      case 'hello': {
        const wasLeader = this.isLeaderBefore()
        const known = this.peers.has(message.from)
        this.peers.set(message.from, {
          name: message.name || 'ゲスト',
          color: message.color || colorFor(message.from),
          lastSeen: Date.now(),
        })
        this.send({ type: 'peer' })
        this.emitPeers()
        if (wasLeader && !known) {
          this.sendSnapshot()
        }
        break
      }
      case 'ping':
      case 'peer': {
        const existing = this.peers.get(message.from)
        if (!existing || message.name) {
          this.peers.set(message.from, {
            name: message.name || existing?.name || 'ゲスト',
            color: message.color || existing?.color || colorFor(message.from),
            lastSeen: Date.now(),
          })
          this.emitPeers()
        } else {
          existing.lastSeen = Date.now()
        }
        if (message.type === 'ping' && !existing) {
          this.send({ type: 'peer' })
          this.emitPeers()
        }
        break
      }
      case 'bye': {
        if (this.peers.delete(message.from)) {
          handlers.onPeerLeft(message.from)
          this.emitPeers()
        }
        break
      }
      case 'snapshot': {
        if (message.json) handlers.onSnapshot(message.json)
        break
      }
      case 'stroke': {
        if (message.stroke) handlers.onStroke(message.stroke)
        break
      }
      case 'patch': {
        if (message.patch) handlers.onPatch(message.patch)
        break
      }
      case 'offset': {
        if (typeof message.index === 'number' && typeof message.x === 'number' && typeof message.y === 'number') {
          handlers.onLayerOffset(message.index, message.x, message.y)
        }
        break
      }
      case 'chat': {
        if (message.text) {
          handlers.onChat({
            id: `${message.from}-${message.time ?? Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            peerId: message.from,
            name: message.name || 'ゲスト',
            color: message.color || colorFor(message.from),
            text: message.text,
            time: message.time ?? Date.now(),
          })
        }
        break
      }
      case 'cursor': {
        if (typeof message.x === 'number' && typeof message.y === 'number') {
          handlers.onCursor({
            id: message.from,
            name: message.name || 'ゲスト',
            color: message.color || colorFor(message.from),
            x: message.x,
            y: message.y,
          })
        }
        break
      }
      default:
        break
    }
  }

  private sendSnapshot() {
    if (!this.channel || !this.handlers) return
    try {
      const json = this.handlers.getSnapshot()
      this.send({ type: 'snapshot', json })
    } catch {
      // ignore serialization failures
    }
  }

  broadcastSnapshot() {
    this.sendSnapshot()
  }

  sendStroke(stroke: RemoteStroke) {
    if (!this.active) return
    this.send({ type: 'stroke', stroke })
  }

  sendPatch(patch: LayerPatch) {
    if (!this.active) return
    this.send({ type: 'patch', patch })
  }

  sendLayerOffset(index: number, x: number, y: number) {
    if (!this.active) return
    this.send({ type: 'offset', index, x, y })
  }

  sendChat(text: string): ChatMessage | null {
    const trimmed = text.trim()
    if (!trimmed || !this.active) return null
    const time = Date.now()
    this.send({ type: 'chat', text: trimmed, time })
    return {
      id: `${this.selfId}-${time}`,
      peerId: this.selfId,
      name: this.selfName,
      color: this.selfColor,
      text: trimmed,
      time,
    }
  }

  sendCursor(x: number, y: number) {
    if (!this.active) return
    const now = performance.now()
    if (now - this.lastCursorSent < 70) return
    this.lastCursorSent = now
    this.send({ type: 'cursor', x, y })
  }
}
