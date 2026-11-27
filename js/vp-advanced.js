(function () {
  'use strict';

  var PREFS_KEY = 'verse.vpAdvanced';
  var prefs = {};
  try { prefs = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') || {}; } catch (e) { prefs = {}; }
  if (prefs.autosave == null) prefs.autosave = true;
  if (prefs.compactDock == null) prefs.compactDock = true;
  if (prefs.rightClickMenu == null) prefs.rightClickMenu = true;
  if (prefs.quickSwapEnabled == null) prefs.quickSwapEnabled = false;
  if (!prefs.quickSwapTool) prefs.quickSwapTool = 'eraser';
  if (!prefs.canvasBg) prefs.canvasBg = '#ffffff';
  if (prefs.gridMode == null) prefs.gridMode = 'grid';
  if (prefs.gridSnap == null) prefs.gridSnap = false;
  if (prefs.gridSize == null) prefs.gridSize = 40;
  if (prefs.pixelGrid == null) prefs.pixelGrid = false;
  if (prefs.pixelSnap == null) prefs.pixelSnap = false;
  if (prefs.pressureEnabled == null) prefs.pressureEnabled = true;
  if (prefs.pressureMin == null) prefs.pressureMin = 0.25;
  if (prefs.pressureCurve == null) prefs.pressureCurve = 1;
  if (prefs.stabilize == null) prefs.stabilize = 0;
  if (prefs.maxHistory == null) prefs.maxHistory = 80;
  if (prefs.viewRotateEnabled == null) prefs.viewRotateEnabled = true;
  if (prefs.viewRotateInvert == null) prefs.viewRotateInvert = false;
  if (prefs.viewRotateStep == null) prefs.viewRotateStep = 5;
  if (!prefs.viewRotatePivot) prefs.viewRotatePivot = 'cursor';
  if (!prefs.tooltipMode) prefs.tooltipMode = 'none';

  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) {}
    try { localStorage.setItem('verse.vp.autosave', prefs.autosave ? 'true' : 'false'); } catch (e) {}
  }

  function frame() {
    return document.getElementById('engine-frame');
  }

  function send(message) {
    var f = frame();
    if (f && f.contentWindow) f.contentWindow.postMessage(Object.assign({ source: 'verse-new-ui' }, message), '*');
  }

  function pushAllSettingsToEngine() {
    send({
      type: 'settings',
      autosave: prefs.autosave !== false,
      canvasBg: prefs.canvasBg,
      gridMode: prefs.gridMode,
      gridSnap: !!prefs.gridSnap,
      gridSize: Number(prefs.gridSize) || 40,
      pixelGrid: !!prefs.pixelGrid,
      pixelSnap: !!prefs.pixelSnap,
      pressureEnabled: prefs.pressureEnabled !== false,
      pressureMin: Number(prefs.pressureMin != null ? prefs.pressureMin : 0.25),
      pressureCurve: Number(prefs.pressureCurve || 1),
      stabilize: Number(prefs.stabilize || 0),
      quickSwapEnabled: !!prefs.quickSwapEnabled,
      quickSwapTool: prefs.quickSwapTool || 'eraser',
      maxHistory: Number(prefs.maxHistory || 80),
      viewRotateEnabled: prefs.viewRotateEnabled !== false,
      viewRotateInvert: !!prefs.viewRotateInvert,
      viewRotateStep: Number(prefs.viewRotateStep || 5),
      viewRotatePivot: prefs.viewRotatePivot || 'cursor'
    });
  }

  function showToast(text, kind) {
    var host = document.getElementById('vp-toast-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'vp-toast-host';
      document.body.appendChild(host);
    }
    var toast = document.createElement('div');
    toast.className = 'vp-toast' + (kind ? ' vp-toast--' + kind : '');
    toast.textContent = text;
    host.appendChild(toast);
    requestAnimationFrame(function () { toast.classList.add('is-visible'); });
    setTimeout(function () {
      toast.classList.remove('is-visible');
      setTimeout(function () { toast.remove(); }, 220);
    }, 2200);
  }

  function download(name, blob) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function injectStyles() {
    if (document.getElementById('vp-advanced-style')) return;
    var style = document.createElement('style');
    style.id = 'vp-advanced-style';
    style.textContent = [
      '.palette-stage[data-design="wheel"]{grid-template-rows:132px 16px;height:158px;place-items:center;background:transparent;}',
      '.palette-stage[data-design="wheel"] .palette-sv{width:132px;height:132px;max-width:100%;max-height:132px;border-radius:50%;background:radial-gradient(circle at 50% 50%,#fff 0%,rgba(255,255,255,0) 70%),conic-gradient(from 90deg,#f00 0deg,#ff0 60deg,#0f0 120deg,#0ff 180deg,#00f 240deg,#f0f 300deg,#f00 360deg);box-shadow:inset 0 0 0 1px #fff2,0 6px 18px #0006;}',
      '.palette-stage[data-design="wheel"] .palette-cursor{width:14px;height:14px;border-color:#fff;box-shadow:0 0 0 1px #000b,0 2px 6px #0009;}',
      '.vp-wheel-value{display:none;width:132px;align-items:center;gap:6px;color:#8f9a91;font-size:9px;}',
      '.palette-stage[data-design="wheel"] .vp-wheel-value{display:flex;}',
      '.vp-wheel-value input{flex:1;height:12px;accent-color:var(--accent-color,#34d399);cursor:pointer;}',
      '#vp-toast-host{position:fixed;left:50%;bottom:28px;z-index:200;display:flex;flex-direction:column;gap:6px;transform:translateX(-50%);pointer-events:none;}',
      '.vp-toast{padding:8px 14px;border:1px solid #383838;border-radius:999px;background:#171717f2;color:#e8e8e8;font:12px/1.35 var(--system-font,system-ui,sans-serif);box-shadow:0 12px 32px rgb(0 0 0 / 45%);opacity:0;transform:translateY(6px);transition:opacity .18s ease,transform .18s ease;}',
      '.vp-toast.is-visible{opacity:1;transform:translateY(0);}',
      '.vp-toast--error{border-color:#5a3232;color:#ffd7d7;}',

      /* 統一右クリックプルダウン — ヘッダーの .navigation-menu / .submenu-menu と完全一致 */
      '#vp-cursor-menu{position:fixed;z-index:220;width:228px;max-height:calc(100vh - 16px);overflow-y:auto;overflow-x:visible;padding:6px;background:#171717;border:1px solid #2b2b2b;border-radius:12px;box-shadow:0 12px 32px rgb(0 0 0 / 45%);list-style:none;font-family:var(--system-font,system-ui,sans-serif);animation:menu-appear 140ms ease-out;}',
      '#vp-cursor-menu::-webkit-scrollbar{width:4px;}',
      '#vp-cursor-menu::-webkit-scrollbar-thumb{background:#383838;border-radius:2px;}',
      '#vp-cursor-menu .vp-ctx-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:1px;}',
      '#vp-cursor-menu .vp-ctx-item{position:relative;}',
      '#vp-cursor-menu .vp-ctx-btn,#vp-cursor-menu .vp-ctx-subtoggle{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:36px;padding:0 11px;border-radius:5px;border:0;color:#e8e8e8;background:transparent;font:inherit;font-size:13px;text-align:left;cursor:pointer;transition:background-color 140ms ease,color 140ms ease;}',
      '#vp-cursor-menu .vp-ctx-btn:hover:not(:disabled),#vp-cursor-menu .vp-ctx-btn:focus-visible:not(:disabled),#vp-cursor-menu .vp-ctx-subtoggle:hover,#vp-cursor-menu .vp-ctx-item.is-open > .vp-ctx-subtoggle{outline:none;background-color:#292929;color:var(--accent-color,#34d399);}',
      '#vp-cursor-menu .vp-ctx-btn:disabled{color:#666;cursor:not-allowed;}',
      '#vp-cursor-menu .vp-ctx-btn[aria-checked="true"]{color:var(--accent-color,#34d399);font-weight:600;}',
      '#vp-cursor-menu .vp-ctx-btn.vp-ctx-danger{color:#ef4444;}',
      '#vp-cursor-menu .vp-ctx-btn.vp-ctx-danger:hover{background:#d32f2f;color:#fff;}',
      '#vp-cursor-menu .vp-ctx-key{margin-left:auto;color:#777;font-size:11px;font-family:ui-monospace,monospace;}',
      '#vp-cursor-menu .vp-ctx-chevron{width:7px;height:7px;margin-right:2px;border-top:1.5px solid #a6a6a6;border-right:1.5px solid #a6a6a6;transform:rotate(45deg);flex-shrink:0;}',
      '#vp-cursor-menu .vp-ctx-divider{height:1px;margin:5px 8px;background:#383838;}',
      '#vp-cursor-menu .vp-ctx-submenu{position:fixed;z-index:225;width:198px;max-height:calc(100vh - 16px);overflow-y:auto;padding:6px;background:#171717;border:1px solid #2b2b2b;border-radius:10px;box-shadow:0 12px 32px rgb(0 0 0 / 45%);list-style:none;display:none;animation:menu-appear 140ms ease-out;}',
      '#vp-cursor-menu .vp-ctx-item.is-open > .vp-ctx-submenu{display:block;}',

      /* 設定ダイアログ拡張 */
      '.vp-settings-grid{display:grid;gap:8px;margin-top:10px;}',
      '.vp-settings-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 10px;border:1px solid #2c2c2c;border-radius:9px;background:#141414;}',
      '.vp-settings-row span{min-width:0;}',
      '.vp-settings-row strong{display:block;font-size:12px;color:#e8e8e8;font-weight:600;}',
      '.vp-settings-row small{display:block;margin-top:2px;color:#888;font-size:10px;line-height:1.4;}',
      '.vp-settings-row input[type="checkbox"]{width:34px;height:18px;accent-color:var(--accent-color,#34d399);flex:0 0 auto;cursor:pointer;}',
      '.vp-settings-row select,.vp-settings-row input[type="range"]{accent-color:var(--accent-color,#34d399);}',
      '.vp-settings-select{background:#1e1e1e;color:#e8e8e8;border:1px solid #383838;border-radius:6px;padding:5px 8px;font-size:11px;outline:none;}',
      '.vp-settings-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;}',
      '.vp-settings-btn{padding:8px 12px;border:1px solid #383838;border-radius:8px;background:#1e1e1e;color:#e8e8e8;font:11px var(--system-font,system-ui,sans-serif);cursor:pointer;}',
      '.vp-settings-btn:hover,.vp-settings-btn:focus-visible{outline:none;border-color:var(--accent-color,#34d399);background:#292929;}',
      '.vp-settings-btn--accent{border-color:#2f7a4b;background:#16311f;color:#c8f7d8;}',
      '.vp-settings-btn.is-active{border-color:var(--accent-color,#34d399);background:#292929;color:var(--accent-color,#34d399);}',
      '.vp-settings-btn--danger{border-color:#5a2a2a;color:#fca5a5;}',
      '.vp-settings-range-wrap{display:flex;align-items:center;gap:8px;min-width:135px;}',
      '.vp-settings-range-val{font-size:11px;font-family:monospace;color:#ccc;min-width:36px;text-align:right;}'
    ].join('');
    document.head.appendChild(style);
  }

  // ===== Color wheel value control =====
  function hexToHsv(hex) {
    var r = parseInt(hex.slice(1, 3), 16) / 255;
    var g = parseInt(hex.slice(3, 5), 16) / 255;
    var b = parseInt(hex.slice(5, 7), 16) / 255;
    var max = Math.max(r, g, b);
    var min = Math.min(r, g, b);
    var d = max - min;
    var h = 0;
    if (d) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
    }
    return { h: h, s: max ? d / max : 0, v: max };
  }

  function hsvToHex(h, s, v) {
    var c = v * s;
    var x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    var m = v - c;
    var r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    function toHex(n) { return Math.round((n + m) * 255).toString(16).padStart(2, '0'); }
    return '#' + toHex(r) + toHex(g) + toHex(b);
  }

  function setupWheelValue() {
    var stage = document.querySelector('#palette-stage');
    var input = document.querySelector('#palette-color');
    if (!stage || !input) return;
    if (stage.querySelector('.vp-wheel-value')) return;
    var wrap = document.createElement('label');
    wrap.className = 'vp-wheel-value';
    wrap.title = '明るさ';
    var label = document.createElement('span');
    label.textContent = '明';
    var range = document.createElement('input');
    range.type = 'range';
    range.min = '5';
    range.max = '100';
    range.step = '1';
    range.value = String(Math.round((hexToHsv(input.value || '#ff6600').v || 1) * 100));
    range.setAttribute('aria-label', '色の明るさ');
    range.addEventListener('input', function () {
      var hsv = hexToHsv(input.value || '#ff6600');
      input.value = hsvToHex(hsv.h, hsv.s, Number(range.value) / 100);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    wrap.append(label, range);
    stage.appendChild(wrap);
    function sync() {
      var hsv = hexToHsv(input.value || '#ff6600');
      range.value = String(Math.max(5, Math.round(hsv.v * 100)));
    }
    input.addEventListener('input', sync);
    window.addEventListener('message', function (ev) {
      if (ev.data && ev.data.source === 'verse-engine' && ev.data.type === 'state' && ev.data.color) sync();
    });
    sync();
  }

  // ===== 統合右クリックプルダウンメニュー（メインナビゲーション完全統一） =====
  var engineState = { selectedCount: 0, hasGroup: false, hasMask: false, tool: 'cursor', mode: 'vector' };
  var cursorMenu = null;

  function closeCursorMenu() {
    if (cursorMenu) { cursorMenu.remove(); cursorMenu = null; }
  }

  var CURSOR_TOOLS = [
    ['cursor', 'カーソル / 選択', 'V'],
    ['brush', 'ペン / ブラシ', 'B'],
    ['eraser', '消しゴム', 'E'],
    ['lasso', '投げ縄選択', 'L'],
    ['eyedropper', 'スポイト', 'I'],
    ['hand', '手のひら・移動', 'H'],
    ['text', 'テキスト', 'T'],
    ['shapes', '図形', 'R'],
    ['bucket', 'バケツ塗り', 'G']
  ];

  function execMenuAction(act) {
    closeCursorMenu();
    if (!act) return;
    if (act === 'save') { send({ type: 'project', action: 'save' }); return; }
    if (act === 'settings') {
      var dlg = document.getElementById('settings-dialog');
      if (dlg && typeof dlg.showModal === 'function') {
        if (!dlg.open) dlg.showModal();
        return;
      }
    }
    if (act.indexOf('tool:') === 0) {
      var tool = act.slice(5);
      var target = document.querySelector('.tool-button[data-tool="' + tool + '"]');
      if (target) target.click();
      else send({ type: 'tool', tool: tool });
      return;
    }
    if (act === 'zoom-reset') { send({ type: 'zoom', dir: 'reset' }); return; }
    send({ type: 'menu', action: act });
  }

  function makeCmdBtn(label, keyHint, action, opts) {
    opts = opts || {};
    var li = document.createElement('li');
    li.className = 'vp-ctx-item';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'vp-ctx-btn' + (opts.danger ? ' vp-ctx-danger' : '');
    btn.setAttribute('role', opts.checked != null ? 'menuitemradio' : 'menuitem');
    if (opts.checked != null) btn.setAttribute('aria-checked', String(!!opts.checked));
    if (opts.disabled) btn.disabled = true;
    var span = document.createElement('span');
    span.textContent = label;
    btn.appendChild(span);
    if (keyHint) {
      var k = document.createElement('span');
      k.className = 'vp-ctx-key';
      k.textContent = keyHint;
      btn.appendChild(k);
    }
    btn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      execMenuAction(action);
    });
    li.appendChild(btn);
    return li;
  }

  function makeSubmenu(label, items) {
    var li = document.createElement('li');
    li.className = 'vp-ctx-item';
    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'vp-ctx-subtoggle';
    toggle.setAttribute('aria-haspopup', 'menu');
    toggle.innerHTML = '<span>' + label + '</span><span class="vp-ctx-chevron" aria-hidden="true"></span>';

    var sub = document.createElement('ul');
    sub.className = 'vp-ctx-submenu';
    sub.setAttribute('role', 'menu');
    items.forEach(function (item) {
      if (item === 'divider') {
        var d = document.createElement('li');
        d.className = 'vp-ctx-divider';
        sub.appendChild(d);
      } else {
        sub.appendChild(item);
      }
    });

    function openSub() {
      if (!cursorMenu) return;
      cursorMenu.querySelectorAll('.vp-ctx-item.is-open').forEach(function (other) {
        if (other !== li) other.classList.remove('is-open');
      });
      li.classList.add('is-open');
      var tRect = toggle.getBoundingClientRect();
      sub.style.left = (tRect.right - 2) + 'px';
      sub.style.top = (tRect.top - 6) + 'px';
      var sRect = sub.getBoundingClientRect();
      var left = tRect.right - 2;
      if (left + sRect.width > window.innerWidth - 8) {
        left = Math.max(8, tRect.left - sRect.width + 2);
      }
      var top = tRect.top - 6;
      if (top + sRect.height > window.innerHeight - 8) {
        top = Math.max(8, window.innerHeight - sRect.height - 8);
      }
      sub.style.left = left + 'px';
      sub.style.top = top + 'px';
    }

    li.addEventListener('pointerenter', openSub);
    toggle.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      if (li.classList.contains('is-open')) li.classList.remove('is-open');
      else openSub();
    });

    li.append(toggle, sub);
    return li;
  }

  function makeDivider() {
    var d = document.createElement('li');
    d.className = 'vp-ctx-divider';
    d.setAttribute('role', 'separator');
    return d;
  }

  function buildContextMenu(x, y, ctxInfo) {
    closeCursorMenu();
    var info = ctxInfo || engineState;
    var hasSel = (info.selectedCount || 0) > 0;
    var hasMulti = (info.selectedCount || 0) > 1;
    var hasGroup = !!info.hasGroup;
    var currentTool = info.tool || engineState.tool || 'cursor';
    var toolNorm = currentTool === 'select' ? 'cursor' : (currentTool === 'fill' ? 'bucket' : currentTool);

    var menu = document.createElement('div');
    menu.id = 'vp-cursor-menu';
    menu.setAttribute('role', 'menu');

    var list = document.createElement('ul');
    list.className = 'vp-ctx-list';

    // 1. 編集カテゴリー
    list.appendChild(makeSubmenu('編集', [
      makeCmdBtn('元に戻す', 'Ctrl+Z', 'undo'),
      makeCmdBtn('やり直し', 'Ctrl+Y', 'redo'),
      'divider',
      makeCmdBtn('切り取り', 'Ctrl+X', 'cut', { disabled: !hasSel }),
      makeCmdBtn('コピー', 'Ctrl+C', 'copy', { disabled: !hasSel }),
      makeCmdBtn('貼り付け', 'Ctrl+V', 'paste'),
      makeCmdBtn('複製', 'Ctrl+D', 'duplicate', { disabled: !hasSel }),
      'divider',
      makeCmdBtn('すべて選択', 'Ctrl+A', 'select-all'),
      makeCmdBtn('選択解除', '', 'deselect', { disabled: !hasSel })
    ]));

    // 2. グループ・配置カテゴリー
    list.appendChild(makeSubmenu('グループ・配置', [
      makeCmdBtn('グループ化', 'Ctrl+G', 'group', { disabled: !hasMulti }),
      makeCmdBtn('グループ解除', 'Ctrl+Shift+G', 'ungroup', { disabled: !hasGroup }),
      'divider',
      makeCmdBtn('最前面へ', '', 'bring-front', { disabled: !hasSel }),
      makeCmdBtn('前面へ', '', 'bring-forward', { disabled: !hasSel }),
      makeCmdBtn('背面へ', '', 'send-backward', { disabled: !hasSel }),
      makeCmdBtn('最背面へ', '', 'send-back', { disabled: !hasSel })
    ]));

    // 3. 変形カテゴリー
    list.appendChild(makeSubmenu('変形', [
      makeCmdBtn('左右反転', '', 'flip-h', { disabled: !hasSel }),
      makeCmdBtn('上下反転', '', 'flip-v', { disabled: !hasSel }),
      'divider',
      makeCmdBtn('右に 90° 回転', '', 'rotate-cw', { disabled: !hasSel }),
      makeCmdBtn('左に 90° 回転', '', 'rotate-ccw', { disabled: !hasSel }),
      makeCmdBtn('変形をリセット', '', 'reset-transform', { disabled: !hasSel })
    ]));

    // 4. マスク・変換・効果カテゴリー
    list.appendChild(makeSubmenu('マスク・変換・効果', [
      makeCmdBtn('クリッピングマスクに設定', '', 'clip-mask', { disabled: !hasSel }),
      makeCmdBtn('マスクを解除', '', 'release-mask', { disabled: !hasSel }),
      'divider',
      makeCmdBtn('ラスターに変換', '', 'to-raster', { disabled: !hasSel }),
      makeCmdBtn('ベクターに変換', '', 'to-vector', { disabled: !hasSel }),
      'divider',
      makeCmdBtn('Effect More…', '', 'effect-more', { disabled: !hasSel }),
      makeCmdBtn('エフェクトをクリア', '', 'clear-effects', { disabled: !hasSel })
    ]));

    // 5. カーソルモード / ツール切替カテゴリー
    var toolItems = CURSOR_TOOLS.map(function (t) {
      return makeCmdBtn(t[1], t[2], 'tool:' + t[0], { checked: toolNorm === t[0] });
    });
    list.appendChild(makeSubmenu('ツール / カーソルモード', toolItems));

    // 6. その他カテゴリー
    list.appendChild(makeSubmenu('その他', [
      makeCmdBtn('グリッド表示切替', 'G', 'grid'),
      makeCmdBtn('ピクセルグリッド切替', '', 'pixel-grid'),
      makeCmdBtn('表示倍率をリセット', '0', 'zoom-reset'),
      'divider',
      makeCmdBtn('範囲を書き出し…', '', 'export-region'),
      makeCmdBtn('プロジェクトを保存 (.vpc)', 'Ctrl+S', 'save'),
      'divider',
      makeCmdBtn('設定…', '', 'settings')
    ]));

    list.appendChild(makeDivider());

    // クイック直接操作（よく使う項目をすぐ押せる）
    if (hasSel) {
      if (hasMulti) list.appendChild(makeCmdBtn('グループ化', 'Ctrl+G', 'group'));
      if (hasGroup) list.appendChild(makeCmdBtn('グループ解除', 'Ctrl+Shift+G', 'ungroup'));
      list.appendChild(makeCmdBtn('コピー', 'Ctrl+C', 'copy'));
      list.appendChild(makeCmdBtn('複製', 'Ctrl+D', 'duplicate'));
      list.appendChild(makeCmdBtn('削除', 'Del', 'delete', { danger: true }));
    } else {
      list.appendChild(makeCmdBtn('元に戻す', 'Ctrl+Z', 'undo'));
      list.appendChild(makeCmdBtn('貼り付け', 'Ctrl+V', 'paste'));
      list.appendChild(makeCmdBtn('設定…', '', 'settings'));
    }

    menu.appendChild(list);
    document.body.appendChild(menu);

    // ウィンドウにはみ出さない位置へクランプ
    var rect = menu.getBoundingClientRect();
    var left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
    var top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    cursorMenu = menu;
  }

  function attachFrameHooks() {
    var f = frame();
    if (!f) return;
    f.addEventListener('load', function () { setTimeout(attachFrameDocument, 80); });
    attachFrameDocument();
    function attachFrameDocument() {
      var doc;
      try { doc = f.contentDocument; } catch (e) { return; }
      if (!doc || doc.__vpAdvancedAttached) return;
      doc.__vpAdvancedAttached = true;
      // クリック時に開いているメニューを閉じる
      doc.addEventListener('pointerdown', function () { closeCursorMenu(); }, true);
      try {
        f.contentWindow.addEventListener('versepaint:autosaved', function () { showToast('自動保存しました'); });
        f.contentWindow.addEventListener('versepaint:autorestore', function () { showToast('前回の自動保存を復元しました'); });
      } catch (e) {}
    }
  }

  window.addEventListener('message', function (ev) {
    var data = ev.data;
    if (!data || data.source !== 'verse-engine') return;
    if (data.type === 'ready' || data.type === 'pong') {
      pushAllSettingsToEngine();
    } else if (data.type === 'state') {
      engineState.selectedCount = data.selectedCount || 0;
      engineState.tool = data.tool || engineState.tool;
      engineState.mode = data.mode || engineState.mode;
    } else if (data.type === 'open-context-menu') {
      if (!prefs.rightClickMenu) return;
      var f = frame();
      var frect = f ? f.getBoundingClientRect() : { left: 0, top: 0 };
      buildContextMenu(frect.left + (data.x || 0), frect.top + (data.y || 0), data);
    } else if (data.type === 'brush-export' && data.payload) {
      var name = String(data.payload.name || 'brush').replace(/[^\w\u3040-\u30ff\u4e00-\u9faf-]+/g, '_') + '.vpb';
      download(name, new Blob([JSON.stringify(data.payload, null, 2)], { type: 'application/json' }));
      showToast('ブラシを書き出しました');
    } else if (data.type === 'brush-imported') {
      showToast('ブラシ「' + (data.name || '') + '」を読み込みました');
    } else if (data.type === 'brush-error') {
      showToast('ブラシの読み込みに失敗しました', 'error');
    } else if (data.type === 'autosave-restored') {
      showToast(data.ok ? '自動保存を復元しました' : '自動保存が見つかりません', data.ok ? '' : 'error');
    } else if (data.type === 'eyedropper-picked') {
      var parts = [];
      if (data.color) parts.push('色: ' + String(data.color).toUpperCase());
      if (data.size) parts.push('サイズ: ' + data.size + 'px');
      if (parts.length) showToast(parts.join(' · '));
    } else if (data.type === 'view-rotation') {
      var angle = Math.round(Number(data.angle) || 0);
      var pill = document.getElementById('vp-rot-pill');
      if (!pill && angle !== 0) {
        pill = document.createElement('button');
        pill.id = 'vp-rot-pill';
        pill.type = 'button';
        pill.title = 'クリックでカメラ回転をリセット (Alt×2)';
        pill.style.cssText = 'position:fixed;right:72px;bottom:14px;z-index:160;padding:5px 10px;border-radius:999px;border:1px solid #383838;background:#171717eb;color:#34d399;font:600 11px/1.2 system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,0.45);';
        pill.addEventListener('click', function () {
          send({ type: 'resetViewRotation' });
        });
        document.body.appendChild(pill);
      }
      if (pill) {
        if (angle === 0) {
          pill.hidden = true;
        } else {
          pill.hidden = false;
          pill.textContent = '↻ ' + angle + '° (リセット)';
        }
      }
      if (data.reset) showToast('カメラ回転をリセットしました (0°)');
    }
  });

  document.addEventListener('pointerdown', function (event) {
    if (cursorMenu && !cursorMenu.contains(event.target)) closeCursorMenu();
  }, true);
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeCursorMenu();
  }, true);
  window.addEventListener('resize', closeCursorMenu);
  window.addEventListener('blur', closeCursorMenu);

  // ===== Settings additions & persistence =====
  function wireTooltipModePersistence() {
    var radios = document.querySelectorAll('input[name="tooltip-mode"]');
    if (!radios.length) return;
    var savedMode = prefs.tooltipMode || 'none';
    radios.forEach(function (r) {
      r.checked = (r.value === savedMode);
      if (r.checked) {
        r.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (!r.__vpWired) {
        r.__vpWired = true;
        r.addEventListener('change', function () {
          if (r.checked) {
            prefs.tooltipMode = r.value;
            savePrefs();
          }
        });
      }
    });
  }

  function injectSettings() {
    wireTooltipModePersistence();
    var content = document.querySelector('#settings-dialog .settings-modal-content');
    if (!content || document.getElementById('vp-advanced-settings')) return;
    var section = document.createElement('section');
    section.className = 'settings-modal-section';
    section.id = 'vp-advanced-settings';
    section.innerHTML = [
      '<h3>キャンバス・グリッド設定</h3>',
      '<div class="vp-settings-grid">',
      '  <div class="vp-settings-row"><span><strong>キャンバス背景</strong><small>作業キャンバスの背景色を切り替えます</small></span>',
      '    <div style="display:flex;gap:4px;">',
      '      <button type="button" class="vp-settings-btn vp-bg-btn" data-bg="#ffffff">白</button>',
      '      <button type="button" class="vp-settings-btn vp-bg-btn" data-bg="#0A0A0A">黒</button>',
      '      <button type="button" class="vp-settings-btn vp-bg-btn" data-bg="#f5f5f4">紙</button>',
      '      <button type="button" class="vp-settings-btn vp-bg-btn" data-bg="transparent">透明</button>',
      '    </div>',
      '  </div>',
      '  <label class="vp-settings-row"><span><strong>グリッドを表示</strong><small>背景の補助グリッドを表示します</small></span><input type="checkbox" id="vp-grid-visible"></label>',
      '  <label class="vp-settings-row"><span><strong>グリッドにスナップ</strong><small>描画や移動をグリッド線に吸着します</small></span><input type="checkbox" id="vp-grid-snap"></label>',
      '  <div class="vp-settings-row"><span><strong>グリッド間隔</strong><small>グリッド線の間隔（px）</small></span><div class="vp-settings-range-wrap"><input type="range" id="vp-grid-size" min="8" max="200" step="2"><span class="vp-settings-range-val" id="vp-grid-size-val">40px</span></div></div>',
      '  <label class="vp-settings-row"><span><strong>ピクセルグリッド</strong><small>高倍率ズーム時に1px境界線を表示します</small></span><input type="checkbox" id="vp-pixel-grid"></label>',
      '  <label class="vp-settings-row"><span><strong>ピクセルスナップ</strong><small>座標を整数ピクセルに揃えます</small></span><input type="checkbox" id="vp-pixel-snap"></label>',
      '</div>',

      '<h3 style="margin-top:20px">描画・筆圧・操作</h3>',
      '<div class="vp-settings-grid">',
      '  <label class="vp-settings-row"><span><strong>筆圧でサイズを変える</strong><small>ペンタブレットの筆圧をブラシ太さに反映します</small></span><input type="checkbox" id="vp-pressure-enabled"></label>',
      '  <div class="vp-settings-row"><span><strong>筆圧の最小サイズ</strong><small>筆圧が弱いときの最小太さ割合</small></span><div class="vp-settings-range-wrap"><input type="range" id="vp-pressure-min" min="2" max="100"><span class="vp-settings-range-val" id="vp-pressure-min-val">25%</span></div></div>',
      '  <div class="vp-settings-row"><span><strong>筆圧カーブ</strong><small>筆圧の反応の柔らかさ</small></span><select class="vp-settings-select" id="vp-pressure-curve"><option value="0.65">ソフト（軽い筆圧で太く）</option><option value="1">標準（リニア）</option><option value="1.6">ハード（強く押して太く）</option></select></div>',
      '  <div class="vp-settings-row"><span><strong>手ブレ補正の基準値</strong><small>標準のスタビライザー強度</small></span><div class="vp-settings-range-wrap"><input type="range" id="vp-stabilize" min="0" max="100"><span class="vp-settings-range-val" id="vp-stabilize-val">0</span></div></div>',
      '  <label class="vp-settings-row"><span><strong>右クリックメニューを表示</strong><small>右クリックで統合プルダウンメニューを開きます</small></span><input type="checkbox" id="vp-right-click"></label>',
      '  <label class="vp-settings-row"><span><strong>右クリックで一時ツール切替</strong><small>右ドラッグ中に指定ツールへ切り替えます</small></span><input type="checkbox" id="vp-quickswap-toggle"></label>',
      '  <div class="vp-settings-row"><span><strong>一時切替先ツール</strong><small>右クリック一時切替で使うツール</small></span><select class="vp-settings-select" id="vp-quickswap-tool"><option value="eraser">消しゴム</option><option value="brush">ブラシ</option><option value="eyedropper">スポイト</option><option value="fill">バケツ</option><option value="hand">移動</option></select></div>',
      '  <div class="vp-settings-row"><span><strong>最大アンドゥ履歴数</strong><small>「元に戻す」で保持する回数</small></span><div class="vp-settings-range-wrap"><input type="range" id="vp-max-history" min="10" max="200" step="5"><span class="vp-settings-range-val" id="vp-max-history-val">80</span></div></div>',
      '</div>',

      '<h3 style="margin-top:20px">カメラ回転 (Alt + スクロール)</h3>',
      '<div class="vp-settings-grid">',
      '  <label class="vp-settings-row"><span><strong>Alt + スクロールでカメラ回転</strong><small>Altを押しながらホイールでキャンバスを回転します（Alt×2でリセット）</small></span><input type="checkbox" id="vp-view-rotate-enabled"></label>',
      '  <label class="vp-settings-row"><span><strong>回転方向を逆にする</strong><small>ホイールを回したときの回転方向を反転します</small></span><input type="checkbox" id="vp-view-rotate-invert"></label>',
      '  <div class="vp-settings-row"><span><strong>1スクロールの回転量</strong><small>ホイール1目盛りで回る角度（Shift併用で3倍）</small></span><div class="vp-settings-range-wrap"><input type="range" id="vp-view-rotate-step" min="1" max="45" step="1"><span class="vp-settings-range-val" id="vp-view-rotate-step-val">5°</span></div></div>',
      '  <div class="vp-settings-row"><span><strong>回転の基準位置</strong><small>回転時の中心軸を切り替えます</small></span><select class="vp-settings-select" id="vp-view-rotate-pivot"><option value="cursor">カーソル位置基準</option><option value="center">画面中央基準</option></select></div>',
      '</div>',

      '<h3 style="margin-top:20px">プロジェクトと自動保存</h3>',
      '<p class="settings-modal-description">.vpc はキャンバス・レイヤー・ブラシ・プレビューをまとめたVersePaintのプロジェクト形式です。</p>',
      '<div class="vp-settings-grid">',
      '  <label class="vp-settings-row"><span><strong>自動保存</strong><small>30秒ごとと画面を離れたときに保存します</small></span><input type="checkbox" id="vp-autosave-toggle"></label>',
      '</div>',
      '<div class="vp-settings-actions">',
      '  <button class="vp-settings-btn vp-settings-btn--accent" type="button" id="vp-save-project">プロジェクトを保存 (.vpc)</button>',
      '  <button class="vp-settings-btn" type="button" id="vp-open-project">プロジェクトを開く</button>',
      '  <button class="vp-settings-btn" type="button" id="vp-restore-autosave">自動保存を復元</button>',
      '</div>',
      '<input type="file" id="vp-project-file" accept=".vpc,.vpcz,.zip,.json" hidden>',

      '<h3 style="margin-top:20px">ブラシ (.vpb)</h3>',
      '<div class="vp-settings-actions">',
      '  <button class="vp-settings-btn" type="button" id="vp-import-brush">ブラシを読み込む (.vpb)</button>',
      '  <button class="vp-settings-btn" type="button" id="vp-export-brush">現在のブラシを書き出す</button>',
      '</div>',
      '<input type="file" id="vp-brush-file" accept=".vpb,.json,application/json" hidden>',

      '<h3 style="margin-top:20px">ワークスペース</h3>',
      '<div class="vp-settings-grid">',
      '  <label class="vp-settings-row"><span><strong>ドックをアイコン表示</strong><small>セクションを小さなアイコンに折りたたみ表示します</small></span><input type="checkbox" id="vp-compact-dock"></label>',
      '</div>',
      '<div class="vp-settings-actions">',
      '  <button class="vp-settings-btn vp-settings-btn--danger" type="button" id="vp-reset-all-settings">すべての設定を初期値に戻す</button>',
      '</div>'
    ].join('');

    var footer = content.querySelector('#panel-settings-title') && content.querySelector('#panel-settings-title').closest('.settings-modal-section');
    if (footer && footer.nextSibling) content.insertBefore(section, footer.nextSibling);
    else content.appendChild(section);

    function syncInputsFromPrefs() {
      section.querySelectorAll('.vp-bg-btn').forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-bg') === prefs.canvasBg);
      });
      section.querySelector('#vp-grid-visible').checked = prefs.gridMode !== 'none';
      section.querySelector('#vp-grid-snap').checked = !!prefs.gridSnap;
      section.querySelector('#vp-grid-size').value = String(prefs.gridSize || 40);
      section.querySelector('#vp-grid-size-val').textContent = (prefs.gridSize || 40) + 'px';
      section.querySelector('#vp-pixel-grid').checked = !!prefs.pixelGrid;
      section.querySelector('#vp-pixel-snap').checked = !!prefs.pixelSnap;
      section.querySelector('#vp-pressure-enabled').checked = prefs.pressureEnabled !== false;
      section.querySelector('#vp-pressure-min').value = String(Math.round((prefs.pressureMin != null ? prefs.pressureMin : 0.25) * 100));
      section.querySelector('#vp-pressure-min-val').textContent = Math.round((prefs.pressureMin != null ? prefs.pressureMin : 0.25) * 100) + '%';
      section.querySelector('#vp-pressure-curve').value = String(prefs.pressureCurve || 1);
      section.querySelector('#vp-stabilize').value = String(prefs.stabilize || 0);
      section.querySelector('#vp-stabilize-val').textContent = String(prefs.stabilize || 0);
      section.querySelector('#vp-right-click').checked = prefs.rightClickMenu !== false;
      section.querySelector('#vp-quickswap-toggle').checked = !!prefs.quickSwapEnabled;
      section.querySelector('#vp-quickswap-tool').value = prefs.quickSwapTool || 'eraser';
      section.querySelector('#vp-max-history').value = String(prefs.maxHistory || 80);
      section.querySelector('#vp-max-history-val').textContent = String(prefs.maxHistory || 80);
      section.querySelector('#vp-view-rotate-enabled').checked = prefs.viewRotateEnabled !== false;
      section.querySelector('#vp-view-rotate-invert').checked = !!prefs.viewRotateInvert;
      section.querySelector('#vp-view-rotate-step').value = String(prefs.viewRotateStep || 5);
      section.querySelector('#vp-view-rotate-step-val').textContent = String(prefs.viewRotateStep || 5) + '°';
      section.querySelector('#vp-view-rotate-pivot').value = prefs.viewRotatePivot || 'cursor';
      section.querySelector('#vp-autosave-toggle').checked = prefs.autosave !== false;
      section.querySelector('#vp-compact-dock').checked = prefs.compactDock !== false;
    }
    syncInputsFromPrefs();

    section.querySelectorAll('.vp-bg-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        prefs.canvasBg = b.getAttribute('data-bg');
        savePrefs();
        syncInputsFromPrefs();
        pushAllSettingsToEngine();
      });
    });

    function bindCheck(id, key, msgFn) {
      var el = section.querySelector('#' + id);
      el.addEventListener('change', function () {
        prefs[key] = el.checked;
        savePrefs();
        pushAllSettingsToEngine();
        if (msgFn) showToast(msgFn(el.checked));
      });
    }
    section.querySelector('#vp-grid-visible').addEventListener('change', function (e) {
      prefs.gridMode = e.target.checked ? 'grid' : 'none';
      savePrefs();
      pushAllSettingsToEngine();
    });
    bindCheck('vp-grid-snap', 'gridSnap');
    bindCheck('vp-pixel-grid', 'pixelGrid');
    bindCheck('vp-pixel-snap', 'pixelSnap');
    bindCheck('vp-pressure-enabled', 'pressureEnabled');
    bindCheck('vp-quickswap-toggle', 'quickSwapEnabled');
    bindCheck('vp-view-rotate-enabled', 'viewRotateEnabled');
    bindCheck('vp-view-rotate-invert', 'viewRotateInvert');
    bindCheck('vp-autosave-toggle', 'autosave', function (on) { return on ? '自動保存を有効にしました' : '自動保存を無効にしました'; });

    section.querySelector('#vp-grid-size').addEventListener('input', function (e) {
      prefs.gridSize = Number(e.target.value);
      section.querySelector('#vp-grid-size-val').textContent = prefs.gridSize + 'px';
      savePrefs();
      pushAllSettingsToEngine();
    });
    section.querySelector('#vp-pressure-min').addEventListener('input', function (e) {
      prefs.pressureMin = Number(e.target.value) / 100;
      section.querySelector('#vp-pressure-min-val').textContent = e.target.value + '%';
      savePrefs();
      pushAllSettingsToEngine();
    });
    section.querySelector('#vp-pressure-curve').addEventListener('change', function (e) {
      prefs.pressureCurve = Number(e.target.value);
      savePrefs();
      pushAllSettingsToEngine();
    });
    section.querySelector('#vp-stabilize').addEventListener('input', function (e) {
      prefs.stabilize = Number(e.target.value);
      section.querySelector('#vp-stabilize-val').textContent = e.target.value;
      savePrefs();
      pushAllSettingsToEngine();
    });
    section.querySelector('#vp-quickswap-tool').addEventListener('change', function (e) {
      prefs.quickSwapTool = e.target.value;
      savePrefs();
      pushAllSettingsToEngine();
    });
    section.querySelector('#vp-max-history').addEventListener('input', function (e) {
      prefs.maxHistory = Number(e.target.value);
      section.querySelector('#vp-max-history-val').textContent = e.target.value;
      savePrefs();
      pushAllSettingsToEngine();
    });
    section.querySelector('#vp-view-rotate-step').addEventListener('input', function (e) {
      prefs.viewRotateStep = Number(e.target.value);
      section.querySelector('#vp-view-rotate-step-val').textContent = e.target.value + '°';
      savePrefs();
      pushAllSettingsToEngine();
    });
    section.querySelector('#vp-view-rotate-pivot').addEventListener('change', function (e) {
      prefs.viewRotatePivot = e.target.value;
      savePrefs();
      pushAllSettingsToEngine();
    });
    section.querySelector('#vp-compact-dock').addEventListener('change', function (e) {
      prefs.compactDock = e.target.checked;
      savePrefs();
      window.dispatchEvent(new CustomEvent('verse:vp-advanced', { detail: { compactDock: prefs.compactDock } }));
    });
    section.querySelector('#vp-right-click').addEventListener('change', function (e) {
      prefs.rightClickMenu = e.target.checked;
      savePrefs();
      if (!prefs.rightClickMenu) closeCursorMenu();
    });

    section.querySelector('#vp-save-project').addEventListener('click', function () {
      send({ type: 'project', action: 'save' });
      showToast('プロジェクトを書き出しています');
    });
    var projectFile = section.querySelector('#vp-project-file');
    section.querySelector('#vp-open-project').addEventListener('click', function () { projectFile.click(); });
    projectFile.addEventListener('change', function () {
      var file = projectFile.files && projectFile.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        send({ type: 'project', action: 'open-file', name: file.name, buffer: reader.result });
        showToast('プロジェクトを読み込んでいます');
      };
      reader.readAsArrayBuffer(file);
      projectFile.value = '';
    });
    section.querySelector('#vp-restore-autosave').addEventListener('click', function () {
      send({ type: 'project', action: 'restore-autosave' });
    });

    var brushFile = section.querySelector('#vp-brush-file');
    section.querySelector('#vp-import-brush').addEventListener('click', function () { brushFile.click(); });
    brushFile.addEventListener('change', function () {
      var file = brushFile.files && brushFile.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result));
          send({ type: 'brush', action: 'import', brush: parsed });
        } catch (e) {
          showToast('VPBファイルを解析できません', 'error');
        }
      };
      reader.readAsText(file);
      brushFile.value = '';
    });
    section.querySelector('#vp-export-brush').addEventListener('click', function () {
      send({ type: 'brush', action: 'export' });
    });
    section.querySelector('#vp-reset-all-settings').addEventListener('click', function () {
      if (!confirm('すべての設定を初期値に戻しますか？')) return;
      prefs = {
        autosave: true, compactDock: true, rightClickMenu: true,
        quickSwapEnabled: false, quickSwapTool: 'eraser',
        canvasBg: '#ffffff', gridMode: 'grid', gridSnap: false, gridSize: 40,
        pixelGrid: false, pixelSnap: false,
        pressureEnabled: true, pressureMin: 0.25, pressureCurve: 1,
        stabilize: 0, maxHistory: 80, tooltipMode: 'none'
      };
      savePrefs();
      syncInputsFromPrefs();
      wireTooltipModePersistence();
      pushAllSettingsToEngine();
      send({ type: 'settings', resetDefaults: true });
      showToast('設定を初期値に戻しました');
    });
  }

  function boot() {
    injectStyles();
    setupWheelValue();
    injectSettings();
    attachFrameHooks();
    savePrefs();
    pushAllSettingsToEngine();
    setTimeout(setupWheelValue, 400);
    setTimeout(injectSettings, 800);
    setTimeout(attachFrameHooks, 1200);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 120); });
  else setTimeout(boot, 120);
})();
