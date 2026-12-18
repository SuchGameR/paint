<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import logoUrl from '../assets/verse-paint-logo.svg'

const props = defineProps<{
  canUndo: boolean
  canRedo: boolean
  undoLabel: string
  redoLabel: string
  collabActive: boolean
  layersVisible: boolean
}>()

const emit = defineEmits<{
  command: [id: string]
}>()

const root = ref<HTMLElement | null>(null)

function closeAll() {
  const el = root.value
  if (!el) return
  el.querySelectorAll('details[open]').forEach((d) => {
    (d as HTMLDetailsElement).open = false
  })
}

function run(id: string) {
  emit('command', id)
  closeAll()
}

function onDocumentClick(e: MouseEvent) {
  const el = root.value
  if (!el) return
  if (!el.contains(e.target as Node)) closeAll()
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key === 'Escape') closeAll()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocumentClick)
  document.addEventListener('keydown', onKeyDown)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', onDocumentClick)
  document.removeEventListener('keydown', onKeyDown)
})

void props
</script>

<template>
  <nav class="app-nav" aria-label="メインナビゲーション" ref="root">
    <details class="main-navigation">
      <summary class="navigation-toggle">
        <img :src="logoUrl" alt="" />
        <span>VersePaint</span>
        <span class="navigation-chevron" aria-hidden="true"></span>
      </summary>
      <ul class="navigation-menu">
        <li>
          <details class="navigation-submenu">
            <summary class="submenu-toggle">
              ファイル
              <span class="submenu-chevron" aria-hidden="true"></span>
            </summary>
            <ul class="submenu-menu">
              <li><button class="menu-command" type="button" @click="run('new')">新規作成</button></li>
              <li><button class="menu-command" type="button" @click="run('open')">開く…</button></li>
              <li><button class="menu-command" type="button" @click="run('save')">保存</button></li>
              <li><button class="menu-command" type="button" @click="run('export')">PNG 書き出し</button></li>
            </ul>
          </details>
        </li>
        <li>
          <details class="navigation-submenu">
            <summary class="submenu-toggle">
              編集
              <span class="submenu-chevron" aria-hidden="true"></span>
            </summary>
            <ul class="submenu-menu">
              <li>
                <button class="menu-command" type="button" :disabled="!canUndo" @click="run('undo')">
                  元に戻す<span v-if="canUndo" class="menu-hint">{{ undoLabel }}</span>
                </button>
              </li>
              <li>
                <button class="menu-command" type="button" :disabled="!canRedo" @click="run('redo')">
                  やり直す<span v-if="canRedo" class="menu-hint">{{ redoLabel }}</span>
                </button>
              </li>
              <li class="menu-divider" role="separator"></li>
              <li><button class="menu-command" type="button" @click="run('cut-selection')">切り取り<span class="menu-key">Ctrl+X</span></button></li>
              <li><button class="menu-command" type="button" @click="run('copy-selection')">コピー<span class="menu-key">Ctrl+C</span></button></li>
              <li><button class="menu-command" type="button" @click="run('paste-selection')">貼り付け<span class="menu-key">Ctrl+V</span></button></li>
              <li><button class="menu-command" type="button" @click="run('delete-selection')">選択範囲を削除<span class="menu-key">Del</span></button></li>
              <li class="menu-divider" role="separator"></li>
              <li><button class="menu-command" type="button" @click="run('select-all')">すべて選択<span class="menu-key">Ctrl+A</span></button></li>
              <li><button class="menu-command" type="button" @click="run('deselect')">選択を解除<span class="menu-key">Ctrl+D</span></button></li>
              <li class="menu-divider" role="separator"></li>
              <li><button class="menu-command" type="button" @click="run('duplicate-layer')">レイヤーを複製</button></li>
            </ul>
          </details>
        </li>
        <li>
          <details class="navigation-submenu">
            <summary class="submenu-toggle">
              選択
              <span class="submenu-chevron" aria-hidden="true"></span>
            </summary>
            <ul class="submenu-menu">
              <li><button class="menu-command" type="button" @click="run('rotate-selection-cw')">右に 90° 回転</button></li>
              <li><button class="menu-command" type="button" @click="run('rotate-selection-ccw')">左に 90° 回転</button></li>
              <li><button class="menu-command" type="button" @click="run('rotate-selection-180')">180° 回転</button></li>
              <li class="menu-divider" role="separator"></li>
              <li><button class="menu-command" type="button" @click="run('flip-selection-h')">左右反転</button></li>
              <li><button class="menu-command" type="button" @click="run('flip-selection-v')">上下反転</button></li>
            </ul>
          </details>
        </li>
        <li>
          <details class="navigation-submenu">
            <summary class="submenu-toggle">
              表示
              <span class="submenu-chevron" aria-hidden="true"></span>
            </summary>
            <ul class="submenu-menu">
              <li><button class="menu-command" type="button" @click="run('zoom-in')">ズームイン</button></li>
              <li><button class="menu-command" type="button" @click="run('zoom-out')">ズームアウト</button></li>
              <li><button class="menu-command" type="button" @click="run('zoom-fit')">全体表示</button></li>
              <li><button class="menu-command" type="button" @click="run('zoom-100')">100% 表示</button></li>
              <li class="menu-divider" role="separator"></li>
              <li><button class="menu-command" type="button" @click="run('rotate-view-cw')">表示を右に回転<span class="menu-key">Alt+Wheel</span></button></li>
              <li><button class="menu-command" type="button" @click="run('rotate-view-ccw')">表示を左に回転</button></li>
              <li><button class="menu-command" type="button" @click="run('rotate-view-reset')">回転をリセット<span class="menu-key">Alt+0</span></button></li>
              <li class="menu-divider" role="separator"></li>
              <li>
                <button class="menu-command" type="button" @click="run('toggle-layers')">
                  {{ layersVisible ? '左パネルを隠す' : '左パネルを表示' }}
                </button>
              </li>
            </ul>
          </details>
        </li>
        <li>
          <details class="navigation-submenu">
            <summary class="submenu-toggle">
              拡張機能
              <span class="submenu-chevron" aria-hidden="true"></span>
            </summary>
            <ul class="submenu-menu">
              <li>
                <button class="menu-command" type="button" @click="run('collab')">
                  絵チャ
                  <span v-if="collabActive" class="status-dot" title="接続中"></span>
                </button>
              </li>
              <li><button class="menu-command" type="button" @click="run('help')">ショートカット一覧</button></li>
            </ul>
          </details>
        </li>
        <li class="menu-divider" role="separator"></li>
        <li><button class="exit-command" type="button" @click="run('exit')">終了</button></li>
      </ul>
    </details>
  </nav>
</template>

<style scoped>
.app-nav {
  position: relative;
  z-index: 60;
}
.main-navigation {
  position: relative;
}
.navigation-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px 4px 4px;
  border-radius: 8px;
  color: inherit;
  cursor: pointer;
  list-style: none;
  transition: background-color 140ms ease;
  user-select: none;
}
.navigation-toggle::-webkit-details-marker {
  display: none;
}
.navigation-toggle:hover,
.main-navigation[open] .navigation-toggle {
  background-color: #1b1b1b;
}
.main-navigation[open] .navigation-toggle {
  border-radius: 8px 8px 0 0;
}
.navigation-toggle img {
  display: block;
  height: 30px;
  width: 30px;
  object-fit: contain;
}
.navigation-toggle span:not(.navigation-chevron) {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.navigation-chevron {
  width: 6px;
  height: 6px;
  margin: -3px 0 0 1px;
  border-right: 1.5px solid #a6a6a6;
  border-bottom: 1.5px solid #a6a6a6;
  transform: rotate(45deg);
  transition: transform 140ms ease;
}
.main-navigation[open] .navigation-chevron {
  margin-top: 3px;
  transform: rotate(225deg);
}
.navigation-menu {
  position: absolute;
  top: 100%;
  left: 0;
  width: 224px;
  padding: 4px 6px 8px;
  background: #171717;
  border: 1px solid #292929;
  border-radius: 0 10px 10px 10px;
  box-shadow: 0 12px 32px rgb(0 0 0 / 45%);
  list-style: none;
  animation: menu-appear 120ms ease-out;
}
.navigation-menu li {
  list-style: none;
}
.submenu-toggle,
.menu-command,
.exit-command {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 34px;
  padding: 0 10px;
  border: 0;
  border-radius: 4px;
  color: #e4e4e4;
  background: transparent;
  font: inherit;
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
  list-style: none;
}
.submenu-toggle::-webkit-details-marker,
.submenu-toggle::marker {
  display: none;
  content: '';
}
.submenu-toggle:hover,
.navigation-submenu[open] > .submenu-toggle,
.menu-command:not(:disabled):hover,
.exit-command:hover {
  background-color: #272727;
  color: #34d399;
}
.menu-command:disabled {
  color: #666;
  cursor: default;
}
.menu-hint {
  font-size: 10px;
  color: #777;
  margin-left: 8px;
}
.menu-key {
  font-size: 10px;
  color: #6f6f6f;
  margin-left: 12px;
  white-space: nowrap;
}
.exit-command {
  color: #ef4444;
}
.exit-command:hover {
  background: #b91c1c;
  color: #fff;
}
.menu-divider {
  height: 1px;
  margin: 5px 6px;
  background: #333;
}
.navigation-submenu {
  position: relative;
}
.submenu-chevron {
  width: 6px;
  height: 6px;
  margin-right: 2px;
  border-top: 1.5px solid #8f8f8f;
  border-right: 1.5px solid #8f8f8f;
  transform: rotate(45deg);
}
.submenu-menu {
  position: absolute;
  top: -7px;
  left: calc(100% - 2px);
  width: 210px;
  padding: 5px 6px;
  background: #171717;
  border: 1px solid #292929;
  border-radius: 0 8px 8px 8px;
  box-shadow: 0 12px 32px rgb(0 0 0 / 45%);
  list-style: none;
  animation: menu-appear 120ms ease-out;
}
.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #34d399;
  box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.18);
}
@keyframes menu-appear {
  from {
    opacity: 0;
    transform: translateY(-3px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@media (prefers-reduced-motion: reduce) {
  .navigation-menu,
  .submenu-menu {
    animation: none;
  }
}
</style>
