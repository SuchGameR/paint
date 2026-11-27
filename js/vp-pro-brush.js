/**
 * VersePaint Pro Brush Engine Studio
 * プロレベルのブラシカスタマイズ・リアルタイムプレビュー・プリセット管理
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'verse.proBrushes.v1';

  var DEFAULT_CFG = {
    id: 'pen',
    name: 'ペン',
    preset: 'pen',
    size: 18,
    opacity: 1,
    flow: 1,
    hardness: 1,
    spacing: 0.14,
    tipShape: 'round',
    roundness: 1,
    angle: 0,
    followDirection: false,
    scatter: 0,
    sizeJitter: 0,
    opacityJitter: 0,
    angleJitter: 0,
    hueJitter: 0,
    pressureSize: 1,
    pressureOpacity: 0,
    stabilize: 0,
    blend: 'source-over'
  };

  var BUILTIN_PRESETS = [
    { id: 'pen', name: 'ペン', preset: 'pen', hardness: 1, spacing: 0.12, flow: 1, tipShape: 'round', roundness: 1 },
    { id: 'soft-round', name: 'やわらか丸筆', preset: 'airbrush', hardness: 0.25, spacing: 0.15, flow: 0.45, tipShape: 'round', roundness: 1 },
    { id: 'ink', name: 'Gペン / インク', preset: 'ink', hardness: 1, spacing: 0.08, flow: 1, pressureSize: 1.25, tipShape: 'round', roundness: 1 },
    { id: 'pencil', name: '鉛筆', preset: 'pencil', hardness: 0.55, spacing: 0.2, flow: 0.65, sizeJitter: 0.12, opacityJitter: 0.2, scatter: 0.05, tipShape: 'round' },
    { id: 'charcoal', name: '木炭', preset: 'charcoal', hardness: 0.25, spacing: 0.26, flow: 0.45, scatter: 0.35, sizeJitter: 0.25, opacityJitter: 0.3, tipShape: 'bristle' },
    { id: 'watercolor', name: '水彩', preset: 'watercolor', hardness: 0.12, spacing: 0.25, flow: 0.22, opacity: 0.8, scatter: 0.12, pressureOpacity: 0.6, tipShape: 'round' },
    { id: 'marker', name: 'マーカー', preset: 'marker', hardness: 0.85, spacing: 0.08, flow: 0.85, opacity: 0.85, tipShape: 'square', roundness: 0.45, angle: 35, followDirection: false },
    { id: 'calligraphy', name: 'カリグラフィ', preset: 'calligraphy', hardness: 1, spacing: 0.06, flow: 1, tipShape: 'round', roundness: 0.28, angle: 35, pressureSize: 1.3 },
    { id: 'spray', name: 'エアスプレー', preset: 'spray', hardness: 0.2, spacing: 0.22, flow: 0.3, scatter: 0.75, sizeJitter: 0.4, opacityJitter: 0.4, tipShape: 'bristle' },
    { id: 'oil', name: '厚塗り油彩', preset: 'oil', hardness: 0.6, spacing: 0.16, flow: 0.8, roundness: 0.65, followDirection: true, tipShape: 'bristle', opacityJitter: 0.15 },
    { id: 'pixel', name: 'ドット / ピクセル', preset: 'pixel', hardness: 1, spacing: 0.85, flow: 1, tipShape: 'square', roundness: 1, pressureSize: 0 }
  ];

  var customPresets = [];
  try {
    customPresets = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(customPresets)) customPresets = [];
  } catch (e) { customPresets = []; }

  var currentCfg = Object.assign({}, DEFAULT_CFG);
  var studioModal = null;

  function saveCustomPresets() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(customPresets)); } catch (e) {}
  }

  function allPresets() {
    return BUILTIN_PRESETS.map(function (b) { return Object.assign({}, DEFAULT_CFG, b, { builtin: true }); })
      .concat(customPresets.map(function (c) { return Object.assign({}, DEFAULT_CFG, c, { builtin: false }); }));
  }

  function send(msg) {
    var f = document.getElementById('engine-frame');
    if (f && f.contentWindow) {
      f.contentWindow.postMessage(Object.assign({ source: 'verse-new-ui' }, msg), '*');
    }
  }

  function pushBrushToEngine() {
    send({
      type: 'brushConfig',
      config: Object.assign({}, currentCfg)
    });
    // クイック設定スライダーとも同期
    var sRange = document.getElementById('quick-brush-size-range');
    var sNum = document.getElementById('quick-brush-size-number');
    if (sRange && Number(sRange.value) !== Math.round(currentCfg.size)) sRange.value = String(Math.round(currentCfg.size));
    if (sNum && Number(sNum.value) !== Math.round(currentCfg.size)) sNum.value = String(Math.round(currentCfg.size));
    var hRange = document.getElementById('quick-brush-hardness-range');
    var hNum = document.getElementById('quick-brush-hardness-number');
    var hPct = Math.round((currentCfg.hardness != null ? currentCfg.hardness : 1) * 100);
    if (hRange && Number(hRange.value) !== hPct) hRange.value = String(hPct);
    if (hNum && Number(hNum.value) !== hPct) hNum.value = String(hPct);
  }

  function injectStyles() {
    if (document.getElementById('vp-pro-brush-style')) return;
    var s = document.createElement('style');
    s.id = 'vp-pro-brush-style';
    s.textContent = [
      '.vp-brush-studio-btn{width:100%;margin-top:8px;padding:7px 10px;border:1px solid #383838;border-radius:7px;background:#1e1e1e;color:#e8e8e8;font-size:11px;font-weight:600;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;transition:background .14s,border-color .14s,color .14s;}',
      '.vp-brush-studio-btn:hover{background:#292929;border-color:var(--accent-color,#34d399);color:var(--accent-color,#34d399);}',
      '#vp-brush-studio{position:fixed;inset:0;z-index:260;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,0.68);backdrop-filter:blur(4px);}',
      '#vp-brush-studio.is-open{display:flex;}',
      '.vp-bs-dialog{width:min(760px,95vw);max-height:min(88vh,740px);background:#171717;border:1px solid #2e2e2e;border-radius:14px;box-shadow:0 24px 64px rgba(0,0,0,0.65);display:flex;flex-direction:column;overflow:hidden;color:#e8e8e8;font-family:var(--system-font,system-ui,sans-serif);}',
      '.vp-bs-head{display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid #292929;background:#141414;}',
      '.vp-bs-title{font-size:14px;font-weight:600;display:flex;align-items:center;gap:8px;}',
      '.vp-bs-close{border:0;background:transparent;color:#999;font-size:20px;line-height:1;padding:4px 8px;border-radius:6px;cursor:pointer;}',
      '.vp-bs-close:hover{background:#292929;color:#fff;}',
      '.vp-bs-body{display:grid;grid-template-columns:200px minmax(0,1fr);min-height:0;flex:1;overflow:hidden;}',
      '@media(max-width:640px){.vp-bs-body{grid-template-columns:1fr;grid-template-rows:150px 1fr;}}',
      '.vp-bs-sidebar{border-right:1px solid #292929;padding:10px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;background:#131313;}',
      '.vp-bs-preset{display:flex;align-items:center;justify-content:space-between;padding:7px 9px;border:1px solid transparent;border-radius:7px;background:transparent;color:#d4d4d4;font-size:12px;text-align:left;cursor:pointer;}',
      '.vp-bs-preset:hover{background:#222;}',
      '.vp-bs-preset.is-active{background:#292929;border-color:var(--accent-color,#34d399);color:var(--accent-color,#34d399);font-weight:600;}',
      '.vp-bs-preset-del{border:0;background:transparent;color:#888;font-size:12px;padding:0 4px;cursor:pointer;border-radius:4px;}',
      '.vp-bs-preset-del:hover{color:#ef4444;background:rgba(239,68,68,0.14);}',
      '.vp-bs-main{display:flex;flex-direction:column;min-height:0;overflow-y:auto;padding:14px 16px;gap:14px;}',
      '.vp-bs-preview-wrap{position:relative;border:1px solid #2e2e2e;border-radius:10px;background:#0e0e0e;overflow:hidden;flex-shrink:0;}',
      '.vp-bs-preview{display:block;width:100%;height:96px;cursor:crosshair;touch-action:none;}',
      '.vp-bs-preview-hint{position:absolute;right:8px;bottom:5px;font-size:10px;color:#666;pointer-events:none;}',
      '.vp-bs-tabs{display:flex;gap:4px;border-bottom:1px solid #292929;padding-bottom:8px;flex-wrap:wrap;}',
      '.vp-bs-tab{padding:5px 11px;border-radius:6px;border:1px solid transparent;background:#1e1e1e;color:#aaa;font-size:11px;cursor:pointer;}',
      '.vp-bs-tab.is-active{background:#292929;border-color:var(--accent-color,#34d399);color:var(--accent-color,#34d399);font-weight:600;}',
      '.vp-bs-pane{display:none;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;}',
      '.vp-bs-pane.is-active{display:grid;}',
      '.vp-bs-ctrl{background:#121212;border:1px solid #262626;border-radius:8px;padding:9px 10px;display:flex;flex-direction:column;gap:6px;}',
      '.vp-bs-ctrl-hd{display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#ccc;}',
      '.vp-bs-ctrl-val{font-family:monospace;font-size:11px;color:var(--accent-color,#34d399);}',
      '.vp-bs-ctrl input[type="range"]{width:100%;accent-color:var(--accent-color,#34d399);cursor:pointer;}',
      '.vp-bs-ctrl select{background:#1d1d1d;color:#eee;border:1px solid #353535;border-radius:6px;padding:5px 7px;font-size:11px;}',
      '.vp-bs-ctrl label.vp-bs-chk{display:flex;align-items:center;justify-content:space-between;font-size:11px;color:#ccc;cursor:pointer;}',
      '.vp-bs-ctrl label.vp-bs-chk input{accent-color:var(--accent-color,#34d399);width:16px;height:16px;}',
      '.vp-bs-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 16px;border-top:1px solid #292929;background:#141414;flex-wrap:wrap;}',
      '.vp-bs-foot-actions{display:flex;gap:8px;flex-wrap:wrap;}',
      '.vp-bs-btn{padding:7px 12px;border-radius:7px;border:1px solid #383838;background:#1e1e1e;color:#e8e8e8;font-size:11px;cursor:pointer;}',
      '.vp-bs-btn:hover{background:#292929;border-color:#555;}',
      '.vp-bs-btn--primary{background:var(--accent-color,#34d399);color:#0b0b0b;border-color:transparent;font-weight:600;}',
      '.vp-bs-btn--primary:hover{filter:brightness(1.08);}'
    ].join('');
    document.head.appendChild(s);
  }

  function renderPreviewCanvas(canvas, customPoints) {
    if (!canvas) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = canvas.clientWidth || 480;
    var h = canvas.clientHeight || 96;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 薄い方眼背景
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (var gx = 0; gx < w; gx += 16) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (var gy = 0; gy < h; gy += 16) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }

    var pts = customPoints;
    if (!pts || !pts.length) {
      pts = [];
      for (var i = 0; i <= 48; i++) {
        var t = i / 48;
        var px = 28 + t * (w - 56);
        var py = h / 2 + Math.sin(t * Math.PI * 2.2) * (h * 0.25);
        var press = Math.sin(t * Math.PI) * 0.85 + 0.15;
        pts.push({ x: px, y: py, p: press });
      }
    }

    var palColor = (document.getElementById('palette-color') && document.getElementById('palette-color').value) || '#34d399';
    var cfg = currentCfg;
    var baseSize = Math.max(2, Math.min(42, cfg.size || 18));
    var spacing = Math.max(0.05, cfg.spacing || 0.15);
    var hard = cfg.hardness != null ? cfg.hardness : 1;
    var flow = cfg.flow != null ? cfg.flow : 1;
    var roundness = Math.max(0.08, Math.min(1, cfg.roundness != null ? cfg.roundness : 1));
    var baseAngle = ((cfg.angle || 0) * Math.PI) / 180;
    var scatter = cfg.scatter || 0;
    var seed = 1;
    function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }

    ctx.save();
    ctx.globalCompositeOperation = cfg.blend || 'source-over';
    for (var j = 1; j < pts.length; j++) {
      var a = pts[j - 1], b = pts[j];
      var dx = b.x - a.x, dy = b.y - a.y;
      var dist = Math.hypot(dx, dy);
      var dirAng = Math.atan2(dy, dx);
      var stepLen = Math.max(baseSize * spacing, 1.2);
      var steps = Math.max(1, Math.ceil(dist / stepLen));
      for (var s = 0; s <= steps; s++) {
        var st = s / steps;
        var x = a.x + dx * st;
        var y = a.y + dy * st;
        var p = a.p + (b.p - a.p) * st;
        var pSize = 1 - (cfg.pressureSize || 0) + (cfg.pressureSize || 0) * p;
        var pOpac = 1 - (cfg.pressureOpacity || 0) + (cfg.pressureOpacity || 0) * p;
        var sz = Math.max(1, baseSize * pSize * (1 - rand() * (cfg.sizeJitter || 0)));
        var r = sz / 2;
        var scAng = rand() * Math.PI * 2;
        var scDist = scatter * sz * rand();
        var sx = x + Math.cos(scAng) * scDist;
        var sy = y + Math.sin(scAng) * scDist;
        var ang = baseAngle + (cfg.followDirection ? dirAng : 0) + (rand() - 0.5) * (cfg.angleJitter || 0) * Math.PI * 2;
        var alpha = Math.max(0.02, Math.min(1, (cfg.opacity || 1) * flow * pOpac * (1 - rand() * (cfg.opacityJitter || 0))));

        ctx.globalAlpha = alpha;
        if (cfg.tipShape === 'square') {
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(ang);
          ctx.fillStyle = palColor;
          ctx.fillRect(-r, -r * roundness, r * 2, r * 2 * roundness);
          ctx.restore();
        } else if (hard < 0.95 && roundness >= 0.98) {
          var g = ctx.createRadialGradient(sx, sy, r * hard * 0.4, sx, sy, r);
          g.addColorStop(0, palColor);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = palColor;
          ctx.beginPath();
          ctx.ellipse(sx, sy, r, Math.max(0.5, r * roundness), ang, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  function buildStudioModal() {
    if (studioModal) return studioModal;
    var wrap = document.createElement('div');
    wrap.id = 'vp-brush-studio';
    wrap.innerHTML = [
      '<div class="vp-bs-dialog" role="dialog" aria-modal="true" aria-label="プロブラシスタジオ">',
      '  <div class="vp-bs-head">',
      '    <div class="vp-bs-title"><span>ブラシ詳細設定 (Pro Engine)</span></div>',
      '    <button type="button" class="vp-bs-close" id="vp-bs-close" aria-label="閉じる">×</button>',
      '  </div>',
      '  <div class="vp-bs-body">',
      '    <div class="vp-bs-sidebar" id="vp-bs-preset-list"></div>',
      '    <div class="vp-bs-main">',
      '      <div class="vp-bs-preview-wrap">',
      '        <canvas class="vp-bs-preview" id="vp-bs-preview"></canvas>',
      '        <span class="vp-bs-preview-hint">ドラッグで試し描きできます</span>',
      '      </div>',
      '      <div class="vp-bs-tabs">',
      '        <button type="button" class="vp-bs-tab is-active" data-bs-tab="basic">基本</button>',
      '        <button type="button" class="vp-bs-tab" data-bs-tab="shape">先端・形状</button>',
      '        <button type="button" class="vp-bs-tab" data-bs-tab="dynamics">ジッター・散布</button>',
      '        <button type="button" class="vp-bs-tab" data-bs-tab="pressure">筆圧・補正・合成</button>',
      '      </div>',
      '      <div class="vp-bs-pane is-active" data-bs-pane="basic">',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>サイズ</span><span class="vp-bs-ctrl-val" data-val="size">18px</span></div><input type="range" min="1" max="300" step="1" data-cfg="size"></div>',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>不透明度</span><span class="vp-bs-ctrl-val" data-val="opacity">100%</span></div><input type="range" min="1" max="100" step="1" data-cfg="opacity" data-scale="100"></div>',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>流量 (Flow)</span><span class="vp-bs-ctrl-val" data-val="flow">100%</span></div><input type="range" min="1" max="100" step="1" data-cfg="flow" data-scale="100"></div>',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>硬さ (Hardness)</span><span class="vp-bs-ctrl-val" data-val="hardness">100%</span></div><input type="range" min="0" max="100" step="1" data-cfg="hardness" data-scale="100"></div>',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>間隔 (Spacing)</span><span class="vp-bs-ctrl-val" data-val="spacing">14%</span></div><input type="range" min="5" max="200" step="1" data-cfg="spacing" data-scale="100"></div>',
      '      </div>',
      '      <div class="vp-bs-pane" data-bs-pane="shape">',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>先端形状</span></div><select data-cfg="tipShape"><option value="round">丸筆 (Round)</option><option value="square">平筆 / 角 (Square)</option><option value="bristle">剛毛 / スプレー (Bristle)</option></select></div>',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>扁平率 (Roundness)</span><span class="vp-bs-ctrl-val" data-val="roundness">100%</span></div><input type="range" min="10" max="100" step="1" data-cfg="roundness" data-scale="100"></div>',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>角度 (Angle)</span><span class="vp-bs-ctrl-val" data-val="angle">0°</span></div><input type="range" min="0" max="360" step="1" data-cfg="angle"></div>',
      '        <div class="vp-bs-ctrl"><label class="vp-bs-chk"><span>進行方向に回転追従</span><input type="checkbox" data-cfg="followDirection"></label></div>',
      '      </div>',
      '      <div class="vp-bs-pane" data-bs-pane="dynamics">',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>散布 (Scatter)</span><span class="vp-bs-ctrl-val" data-val="scatter">0%</span></div><input type="range" min="0" max="150" step="1" data-cfg="scatter" data-scale="100"></div>',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>サイズジッター</span><span class="vp-bs-ctrl-val" data-val="sizeJitter">0%</span></div><input type="range" min="0" max="100" step="1" data-cfg="sizeJitter" data-scale="100"></div>',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>不透明度ジッター</span><span class="vp-bs-ctrl-val" data-val="opacityJitter">0%</span></div><input type="range" min="0" max="100" step="1" data-cfg="opacityJitter" data-scale="100"></div>',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>角度ジッター</span><span class="vp-bs-ctrl-val" data-val="angleJitter">0%</span></div><input type="range" min="0" max="100" step="1" data-cfg="angleJitter" data-scale="100"></div>',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>色相ジッター</span><span class="vp-bs-ctrl-val" data-val="hueJitter">0%</span></div><input type="range" min="0" max="100" step="1" data-cfg="hueJitter" data-scale="100"></div>',
      '      </div>',
      '      <div class="vp-bs-pane" data-bs-pane="pressure">',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>筆圧 → サイズ影響度</span><span class="vp-bs-ctrl-val" data-val="pressureSize">100%</span></div><input type="range" min="0" max="150" step="1" data-cfg="pressureSize" data-scale="100"></div>',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>筆圧 → 不透明度影響度</span><span class="vp-bs-ctrl-val" data-val="pressureOpacity">0%</span></div><input type="range" min="0" max="100" step="1" data-cfg="pressureOpacity" data-scale="100"></div>',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>手ブレ補正</span><span class="vp-bs-ctrl-val" data-val="stabilize">0</span></div><input type="range" min="0" max="100" step="1" data-cfg="stabilize"></div>',
      '        <div class="vp-bs-ctrl"><div class="vp-bs-ctrl-hd"><span>合成モード (Blend)</span></div><select data-cfg="blend"><option value="source-over">通常 (Normal)</option><option value="multiply">乗算 (Multiply)</option><option value="screen">スクリーン (Screen)</option><option value="overlay">オーバーレイ (Overlay)</option><option value="lighter">加算 / 発光 (Add)</option></select></div>',
      '      </div>',
      '    </div>',
      '  </div>',
      '  <div class="vp-bs-foot">',
      '    <div class="vp-bs-foot-actions">',
      '      <button type="button" class="vp-bs-btn" id="vp-bs-save-new">新規カスタムブラシとして保存</button>',
      '      <button type="button" class="vp-bs-btn" id="vp-bs-reset">プリセット初期値に戻す</button>',
      '    </div>',
      '    <button type="button" class="vp-bs-btn vp-bs-btn--primary" id="vp-bs-done">適用して閉じる</button>',
      '  </div>',
      '</div>'
    ].join('');
    document.body.appendChild(wrap);
    studioModal = wrap;

    var preview = wrap.querySelector('#vp-bs-preview');
    var testStroke = null;

    function syncControlsUI() {
      wrap.querySelectorAll('[data-cfg]').forEach(function (el) {
        var key = el.getAttribute('data-cfg');
        var scale = Number(el.getAttribute('data-scale') || 1);
        if (el.type === 'checkbox') {
          el.checked = !!currentCfg[key];
        } else if (el.tagName === 'SELECT') {
          el.value = currentCfg[key] || el.options[0].value;
        } else {
          var v = Math.round((currentCfg[key] != null ? currentCfg[key] : 0) * scale);
          el.value = String(v);
          var disp = wrap.querySelector('[data-val="' + key + '"]');
          if (disp) {
            if (key === 'size') disp.textContent = v + 'px';
            else if (key === 'angle') disp.textContent = v + '°';
            else if (key === 'stabilize') disp.textContent = String(v);
            else disp.textContent = v + '%';
          }
        }
      });
      renderPreviewCanvas(preview, testStroke);
    }

    function renderSidebar() {
      var list = wrap.querySelector('#vp-bs-preset-list');
      list.innerHTML = '';
      allPresets().forEach(function (p) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vp-bs-preset' + (currentCfg.id === p.id ? ' is-active' : '');
        var nameSpan = document.createElement('span');
        nameSpan.textContent = p.name;
        btn.appendChild(nameSpan);
        if (!p.builtin) {
          var del = document.createElement('span');
          del.className = 'vp-bs-preset-del';
          del.textContent = '×';
          del.title = '削除';
          del.addEventListener('click', function (e) {
            e.stopPropagation();
            customPresets = customPresets.filter(function (c) { return c.id !== p.id; });
            saveCustomPresets();
            if (currentCfg.id === p.id) currentCfg = Object.assign({}, DEFAULT_CFG);
            renderSidebar();
            syncControlsUI();
            pushBrushToEngine();
          });
          btn.appendChild(del);
        }
        btn.addEventListener('click', function () {
          currentCfg = Object.assign({}, DEFAULT_CFG, p, { size: currentCfg.size || p.size });
          renderSidebar();
          syncControlsUI();
          pushBrushToEngine();
        });
        list.appendChild(btn);
      });
    }

    wrap.querySelectorAll('.vp-bs-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        var target = tab.getAttribute('data-bs-tab');
        wrap.querySelectorAll('.vp-bs-tab').forEach(function (t) { t.classList.toggle('is-active', t === tab); });
        wrap.querySelectorAll('.vp-bs-pane').forEach(function (p) { p.classList.toggle('is-active', p.getAttribute('data-bs-pane') === target); });
      });
    });

    wrap.querySelectorAll('[data-cfg]').forEach(function (el) {
      var evName = el.type === 'range' ? 'input' : 'change';
      el.addEventListener(evName, function () {
        var key = el.getAttribute('data-cfg');
        var scale = Number(el.getAttribute('data-scale') || 1);
        if (el.type === 'checkbox') currentCfg[key] = el.checked;
        else if (el.tagName === 'SELECT') currentCfg[key] = el.value;
        else currentCfg[key] = Number(el.value) / scale;
        syncControlsUI();
        pushBrushToEngine();
      });
    });

    // 試し描き
    var drawingPreview = false;
    preview.addEventListener('pointerdown', function (e) {
      drawingPreview = true;
      var r = preview.getBoundingClientRect();
      testStroke = [{ x: e.clientX - r.left, y: e.clientY - r.top, p: e.pressure > 0 ? e.pressure : 0.8 }];
      renderPreviewCanvas(preview, testStroke);
      preview.setPointerCapture(e.pointerId);
    });
    preview.addEventListener('pointermove', function (e) {
      if (!drawingPreview || !testStroke) return;
      var r = preview.getBoundingClientRect();
      testStroke.push({ x: e.clientX - r.left, y: e.clientY - r.top, p: e.pressure > 0 ? e.pressure : 0.8 });
      renderPreviewCanvas(preview, testStroke);
    });
    preview.addEventListener('pointerup', function () { drawingPreview = false; });
    preview.addEventListener('dblclick', function () { testStroke = null; renderPreviewCanvas(preview, null); });

    wrap.querySelector('#vp-bs-save-new').addEventListener('click', function () {
      var name = prompt('カスタムブラシの名前を入力', (currentCfg.name || 'カスタムブラシ') + ' コピー');
      if (!name || !name.trim()) return;
      var copy = Object.assign({}, currentCfg, { id: 'custom-' + Date.now().toString(36), name: name.trim(), builtin: false });
      customPresets.push(copy);
      saveCustomPresets();
      currentCfg = Object.assign({}, copy);
      renderSidebar();
      syncControlsUI();
    });

    wrap.querySelector('#vp-bs-reset').addEventListener('click', function () {
      var base = BUILTIN_PRESETS.find(function (b) { return b.id === currentCfg.preset; }) || BUILTIN_PRESETS[0];
      currentCfg = Object.assign({}, DEFAULT_CFG, base);
      renderSidebar();
      syncControlsUI();
      pushBrushToEngine();
    });

    function close() { wrap.classList.remove('is-open'); }
    wrap.querySelector('#vp-bs-close').addEventListener('click', close);
    wrap.querySelector('#vp-bs-done').addEventListener('click', function () { pushBrushToEngine(); close(); });
    wrap.addEventListener('click', function (e) { if (e.target === wrap) close(); });

    wrap.__vpRefresh = function () {
      renderSidebar();
      syncControlsUI();
    };
    return wrap;
  }

  function openBrushStudio() {
    var modal = buildStudioModal();
    modal.classList.add('is-open');
    if (typeof modal.__vpRefresh === 'function') modal.__vpRefresh();
  }

  function attachStudioButtons() {
    injectStyles();
    ['[data-quick-settings="brush"]', '[data-settings-for="brush"]'].forEach(function (sel) {
      var host = document.querySelector(sel);
      if (!host || host.querySelector('.vp-brush-studio-btn')) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vp-brush-studio-btn';
      btn.innerHTML = '<span>詳細ブラシ設定 (Pro)…</span>';
      btn.addEventListener('click', openBrushStudio);
      host.appendChild(btn);
    });
  }

  window.VerseProBrush = { open: openBrushStudio, getConfig: function () { return Object.assign({}, currentCfg); } };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(attachStudioButtons, 150); });
  else setTimeout(attachStudioButtons, 150);
  setTimeout(attachStudioButtons, 700);
})();
