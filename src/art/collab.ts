import { joinRoom, selfId as libSelfId } from 'trystero'
import type {
  LayerPatch,
  Point,
  RemoteCursor,
  RemoteStroke,
  ToolId,
} from './types'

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
  onView: (peerId: string, view: Point[] | null) => void
  onTyping: (peerId: string, typing: boolean) => void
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

const APP_ID = 'versepaint-collab-v1'
const ACTION_NAME = 'vp'

function colorFor(id: string) {
  let hash = 0
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0
  }
  return PEER_COLORS[Math.abs(hash) % PEER_COLORS.length]
}

interface WireMessage {
  type: 'hello' | 'snapshot' | 'stroke' | 'patch' | 'offset' | 'chat' | 'cursor' | 'view' | 'typing'
  name?: string
  color?: string
  text?: string
  time?: number
  json?: string
  stroke?: RemoteStroke
  patch?: LayerPatch
  x?: number
  y?: number
  index?: number
  tool?: ToolId
  toolLabel?: string
  size?: number
  view?: Point[] | null
  typing?: boolean
}

interface PeerState {
  name: string
  color: string
}

type Room = ReturnType<typeof joinRoom>
type Sender = (data: string, targetPeers?: string | null) => Promise<unknown>

function isWireMessage(value: unknown): value is WireMessage {
  return Boolean(value && typeof value === 'object' && typeof (value as WireMessage).type === 'string')
}

export class CollabSession {
  readonly selfId = libSelfId
  selfName = 'ゲスト'
  selfColor = colorFor(this.selfId)

  private room: Room | null = null
  private sendMsg: Sender | null = null
  private handlers: CollabHandlers | null = null
  private peers = new Map<string, PeerState>()
  private lastCursorSent = 0
  private lastCursorKey = ''
  private roomNameValue = ''
  private roomIdValue = ''
  private typingValue = false
  private connecting = false

  get active() {
    return this.room !== null
  }

  get roomName() {
    return this.roomNameValue
  }

  get roomId() {
    return this.roomIdValue
  }

  connect(room: string, name: string, handlers: CollabHandlers, roomLabel?: string) {
    this.leave()
    const trimmedRoom = room.trim()
    if (!trimmedRoom) {
      throw new Error('ルームIDを入力してください')
    }
    const label = (roomLabel || '').trim() || trimmedRoom
    this.roomIdValue = trimmedRoom
    this.roomNameValue = label
    this.selfName = name.trim() || 'ゲスト'
    this.selfColor = colorFor(this.selfId)
    this.handlers = handlers
    this.connecting = true

    try {
      const joined = joinRoom({ appId: APP_ID }, `room-${trimmedRoom}`)
      this.room = joined
      const [send, receive] = joined.makeAction<string>(ACTION_NAME)
      this.sendMsg = (data, targetPeers) => send(data, targetPeers ?? null)
      receive((raw, peerId) => {
        if (typeof raw !== 'string') return
        try {
          const data: unknown = JSON.parse(raw)
          if (isWireMessage(data)) this.handle(peerId, data)
        } catch {
          // ignore malformed payloads
        }
      })

      joined.onPeerJoin((peerId) => {
        if (!this.room) return
        const known = this.peers.has(peerId)
        if (!known) {
          this.peers.set(peerId, { name: 'ゲスト', color: colorFor(peerId) })
          this.emitPeers()
        }
        this.send(this.helloPayload(), peerId)
        if (this.isLeaderBefore(peerId)) {
          this.sendSnapshotTo(peerId)
        }
      })

      joined.onPeerLeave((peerId) => {
        this.peers.delete(peerId)
        this.handlers?.onPeerLeft(peerId)
        this.handlers?.onView(peerId, null)
        this.handlers?.onTyping(peerId, false)
        this.emitPeers()
      })
    } catch (err) {
      this.room = null
      this.sendMsg = null
      this.handlers = null
      this.roomNameValue = ''
      this.roomIdValue = ''
      this.connecting = false
      throw err
    }

    this.connecting = false
    this.handlers.onStatus(true)
    this.emitPeers()
  }

  leave() {
    const room = this.room
    const handlers = this.handlers
    const hadSession = Boolean(room || handlers)
    this.room = null
    this.sendMsg = null
    this.handlers = null
    this.peers.clear()
    this.roomNameValue = ''
    this.roomIdValue = ''
    this.typingValue = false
    this.connecting = false
    if (room) {
      try {
        void room.leave()
      } catch {
        // ignore teardown failures
      }
    }
    if (hadSession) {
      handlers?.onStatus(false)
      handlers?.onPeers([])
    }
  }

  private send(message: WireMessage, target?: string) {
    if (!this.sendMsg) return
    try {
      const payload = JSON.stringify(message)
      void this.sendMsg(payload, target ?? null).catch(() => {})
    } catch {
      // ignore transport failures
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

  private handle(peerId: string, message: WireMessage) {
    if (peerId === this.selfId) return
    const handlers = this.handlers
    if (!handlers) return

    switch (message.type) {
      case 'hello': {
        const known = this.peers.get(peerId)
        this.peers.set(peerId, {
          name: message.name || known?.name || 'ゲスト',
          color: message.color || known?.color || colorFor(peerId),
        })
        this.emitPeers()
        if (!known) this.send(this.helloPayload(), peerId)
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
          const state = this.peers.get(peerId)
          handlers.onChat({
            id: `${peerId}-${message.time ?? Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            peerId,
            name: state?.name || message.name || 'ゲスト',
            color: state?.color || colorFor(peerId),
            text: message.text,
            time: message.time ?? Date.now(),
          })
        }
        break
      }
      case 'cursor': {
        if (typeof message.x === 'number' && typeof message.y === 'number') {
          const state = this.peers.get(peerId)
          handlers.onCursor({
            id: peerId,
            name: state?.name || message.name || 'ゲスト',
            color: state?.color || colorFor(peerId),
            x: message.x,
            y: message.y,
            tool: message.tool || 'brush',
            size: typeof message.size === 'number' ? message.size : 8,
          })
        }
        break
      }
      case 'view': {
        if (Array.isArray(message.view) && message.view.length === 4) {
          handlers.onView(peerId, message.view)
        } else {
          handlers.onView(peerId, null)
        }
        break
      }
      case 'typing': {
        handlers.onTyping(peerId, Boolean(message.typing))
        break
      }
      default:
        break
    }
  }

  private helloPayload(): WireMessage {
    return { type: 'hello', name: this.selfName, color: this.selfColor }
  }

  private sendSnapshotTo(peerId?: string) {
    if (!this.room || !this.handlers) return
    try {
      const json = this.handlers.getSnapshot()
      this.send({ type: 'snapshot', json }, peerId)
    } catch {
      // ignore serialization failures
    }
  }

  broadcastSnapshot() {
    if (!this.room) return
    this.sendSnapshotTo()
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
    this.send({ type: 'chat', text: trimmed, time, name: this.selfName, color: this.selfColor })
    return {
      id: `${this.selfId}-${time}`,
      peerId: this.selfId,
      name: this.selfName,
      color: this.selfColor,
      text: trimmed,
      time,
    }
  }

  sendCursor(x: number, y: number, tool: ToolId = 'brush', size = 8, toolLabel = '') {
    if (!this.active) return
    const now = performance.now()
    const key = `${tool}:${Math.round(size)}`
    const changed = key !== this.lastCursorKey
    if (!changed && now - this.lastCursorSent < 70) return
    this.lastCursorSent = now
    this.lastCursorKey = key
    this.send({
      type: 'cursor',
      x,
      y,
      tool,
      toolLabel,
      size,
      name: this.selfName,
      color: this.selfColor,
    })
  }

  sendView(points: Point[] | null) {
    if (!this.active) return
    if (!points || points.length !== 4) {
      this.send({ type: 'view', view: null })
      return
    }
    this.send({ type: 'view', view: points, name: this.selfName, color: this.selfColor })
  }

  sendTyping(typing: boolean) {
    if (!this.active) return
    if (typing === this.typingValue) return
    this.typingValue = typing
    this.send({ type: 'typing', typing })
  }

  get identityReady() {
    return this.connecting || Boolean(this.room)
  }
}

export function generateRoomId() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return out
}
