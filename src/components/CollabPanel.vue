<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import type { ChatMessage, CollabPeer } from '../art/collab'

const props = defineProps<{
  open: boolean
  connected: boolean
  room: string
  selfName: string
  selfColor: string
  peers: CollabPeer[]
  messages: ChatMessage[]
}>()

const emit = defineEmits<{
  close: []
  connect: [room: string, name: string]
  disconnect: []
  chat: [text: string]
}>()

const roomInput = ref(localStorage.getItem('vp-collab-room') || 'default')
const nameInput = ref(localStorage.getItem('vp-collab-name') || 'ゲスト')
const draft = ref('')
const logRef = ref<HTMLDivElement | null>(null)
const errorText = ref('')

function formatTime(time: number) {
  const d = new Date(time)
  const pad = (v: number) => String(v).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function connect() {
  const room = roomInput.value.trim()
  if (!room) {
    errorText.value = 'ルーム名を入力してください'
    return
  }
  errorText.value = ''
  localStorage.setItem('vp-collab-room', room)
  localStorage.setItem('vp-collab-name', nameInput.value.trim() || 'ゲスト')
  emit('connect', room, nameInput.value.trim() || 'ゲスト')
}

function send() {
  const text = draft.value.trim()
  if (!text) return
  emit('chat', text)
  draft.value = ''
}

watch(
  () => props.messages.length,
  async () => {
    await nextTick()
    if (logRef.value) logRef.value.scrollTop = logRef.value.scrollHeight
  }
)
</script>

<template>
  <div v-if="open" class="collab-panel">
    <div class="collab-header">
      <div class="collab-title">
        <span class="dot" :class="{ on: connected }"></span>
        絵チャ
        <span v-if="connected" class="room-tag">{{ room }}</span>
      </div>
      <button class="close-btn" title="閉じる" @click="emit('close')">×</button>
    </div>

    <template v-if="!connected">
      <div class="connect-form">
        <label>
          <span>ルーム名</span>
          <input v-model="roomInput" type="text" placeholder="default" @keydown.enter="connect" />
        </label>
        <label>
          <span>名前</span>
          <input v-model="nameInput" type="text" placeholder="ゲスト" maxlength="16" @keydown.enter="connect" />
        </label>
        <p v-if="errorText" class="error">{{ errorText }}</p>
        <button class="primary" @click="connect">接続</button>
        <p class="note">同じルーム名で接続したブラウザ同士が P2P（WebRTC）でつながります。別の PC やタブとも描画・チャットをリアルタイム同期できます（インターネット接続が必要）。</p>
      </div>
    </template>

    <template v-else>
      <div class="peers">
        <div class="peer">
          <span class="peer-dot" :style="{ background: selfColor }"></span>
          <span class="peer-name">{{ selfName }}</span>
          <span class="peer-self">自分</span>
        </div>
        <div v-for="peer in peers" :key="peer.id" class="peer">
          <span class="peer-dot" :style="{ background: peer.color }"></span>
          <span class="peer-name">{{ peer.name }}</span>
        </div>
        <button class="leave-btn" @click="emit('disconnect')">退出</button>
      </div>

      <div ref="logRef" class="chat-log">
        <p v-if="messages.length === 0" class="empty">メッセージはまだありません</p>
        <div v-for="message in messages" :key="message.id" class="chat-message">
          <div class="chat-meta">
            <span class="chat-name" :style="{ color: message.color }">{{ message.name }}</span>
            <span class="chat-time">{{ formatTime(message.time) }}</span>
          </div>
          <div class="chat-text">{{ message.text }}</div>
        </div>
      </div>

      <div class="chat-input">
        <input
          v-model="draft"
          type="text"
          placeholder="メッセージを入力"
          maxlength="300"
          @keydown.enter="send"
        />
        <button class="send-btn" @click="send">送信</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.collab-panel {
  position: absolute;
  top: 52px;
  right: 58px;
  width: 296px;
  background: #161616;
  border: 1px solid #2c2c2c;
  border-radius: 8px;
  box-shadow: 0 14px 40px rgb(0 0 0 / 55%);
  z-index: 70;
  color: #ddd;
  font-size: 12px;
  overflow: hidden;
}
.collab-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 36px;
  padding: 0 8px 0 12px;
  border-bottom: 1px solid #262626;
  background: #191919;
}
.collab-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-weight: 600;
  font-size: 12px;
}
.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #555;
}
.dot.on {
  background: #34d399;
}
.room-tag {
  font-weight: 400;
  font-size: 10.5px;
  color: #8a8a8a;
  background: #222;
  border-radius: 3px;
  padding: 1px 6px;
}
.close-btn {
  width: 24px;
  height: 24px;
  border: none;
  background: transparent;
  color: #999;
  font-size: 16px;
  border-radius: 4px;
  line-height: 1;
}
.close-btn:hover {
  background: #262626;
  color: #fff;
}
.connect-form {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.connect-form label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11px;
  color: #8f8f8f;
}
.connect-form input,
.chat-input input {
  width: 100%;
  background: #0e0e0e;
  border: 1px solid #2d2d2d;
  border-radius: 4px;
  color: #eee;
  font-size: 12px;
  padding: 6px 8px;
  outline: none;
}
.connect-form input:focus,
.chat-input input:focus {
  border-color: #4b8f72;
}
.primary {
  height: 32px;
  border: none;
  border-radius: 4px;
  background: #34d399;
  color: #06130d;
  font-weight: 600;
  font-size: 12px;
}
.primary:hover {
  background: #4ade80;
}
.note {
  font-size: 10.5px;
  color: #777;
  line-height: 1.55;
}
.error {
  font-size: 11px;
  color: #f87171;
}
.peers {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 10px;
  padding: 8px 12px;
  border-bottom: 1px solid #242424;
  font-size: 11px;
}
.peer {
  display: flex;
  align-items: center;
  gap: 5px;
}
.peer-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.peer-self {
  color: #666;
  font-size: 10px;
}
.leave-btn {
  margin-left: auto;
  background: #232323;
  border: 1px solid #343434;
  color: #ccc;
  border-radius: 4px;
  font-size: 10.5px;
  padding: 2px 8px;
}
.leave-btn:hover {
  border-color: #6b2c2c;
  color: #f87171;
}
.chat-log {
  height: 190px;
  overflow-y: auto;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.chat-log::-webkit-scrollbar {
  width: 6px;
}
.chat-log::-webkit-scrollbar-thumb {
  background: #333;
  border-radius: 3px;
}
.empty {
  color: #666;
  font-size: 11px;
  text-align: center;
  margin: auto 0;
}
.chat-message {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.chat-meta {
  display: flex;
  align-items: baseline;
  gap: 6px;
}
.chat-name {
  font-size: 11px;
  font-weight: 600;
}
.chat-time {
  font-size: 9.5px;
  color: #666;
}
.chat-text {
  font-size: 12px;
  color: #ddd;
  line-height: 1.45;
  word-break: break-word;
  white-space: pre-wrap;
}
.chat-input {
  display: flex;
  gap: 6px;
  padding: 8px;
  border-top: 1px solid #242424;
}
.chat-input input {
  flex: 1;
  min-width: 0;
}
.send-btn {
  height: 30px;
  padding: 0 12px;
  border: 1px solid #2f6b4f;
  background: #173a2a;
  color: #6ee7b7;
  border-radius: 4px;
  font-size: 11.5px;
}
.send-btn:hover {
  background: #1c4632;
}
</style>
