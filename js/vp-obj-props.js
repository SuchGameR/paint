/**
 * VersePaint Object Inspector (縁・塗り・影・パス編集・3Dプロパティ)
 * 選択中のオブジェクトに合わせて #properties 内にリアルタイム編集セクションを表示
 */
(function () {
  'use strict';

  var lastKey = '';
  var currentProps = null;
  var sectionEl = null;

  function send(msg) {
    var f = document.getElementById('engine-frame');
    if (f && f.contentWindow) {
      f.contentWindow.postMessage(Object.assign({ source: 'verse-new-ui' }, msg), '*');
    }
  }

  function injectStyles() {
    if (document.getElementById('vp-obj-props-style')) return;
    var s = document.createElement('style');
    s.id = 'vp-obj-props-style';
    s.textContent = [
      '#vp-obj-props-section{margin-top:8px;padding-top:8px;border-top:1px solid #292929;}',
      '.vp-op-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;}',
      '.vp-op-title{font-size:11px;font-weight:600;color:#d6ded8;}',
      '.vp-op-type{font-size:9px;color:#34d399;background:#163322;padding:1px 6px;border-radius:999px;}',
      '.vp-op-group{border:1px solid #252b27;border-radius:7px;background:#111412;margin-bottom:5px;overflow:hidden;}',
      '.vp-op-group > summary{padding:6px 8px;font-size:10.5px;font-weight:600;color:#cbd5ce;cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;user-select:none;}',
      '.vp-op-group > summary::-webkit-details-marker{display:none;}',
      '.vp-op-group[open] > summary{border-bottom:1px solid #222824;color:#34d399;}',
      '.vp-op-body{padding:7px 8px;display:flex;flex-direction:column;gap:6px;}',
      '.vp-op-row{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:10px;color:#a5b2a9;}',
      '.vp-op-row input[type="range"]{flex:1;min-width:0;height:14px;accent-color:#34d399;}',
      '.vp-op-row input[type="color"]{width:28px;height:20px;border:1px solid #3a443d;border-radius:4px;background:transparent;padding:0;cursor:pointer;}',
      '.vp-op-row select{background:#181d1a;color:#e5ece7;border:1px solid #303a33;border-radius:5px;padding:2px 6px;font-size:10px;}',
      '.vp-op-row input[type="checkbox"]{accent-color:#34d399;cursor:pointer;}',
      '.vp-op-val{min-width:30px;text-align:right;font-family:monospace;font-size:10px;color:#dce6df;}',
      '.vp-op-btns{display:grid;grid-template-columns:1fr 1fr;gap:4px;}',
      '.vp-op-btn{padding:4px 6px;border:1px solid #2f3a33;border-radius:5px;background:#171d19;color:#d6e2d9;font-size:10px;cursor:pointer;}',
      '.vp-op-btn:hover{border-color:#34d399;color:#fff;background:#1d2821;}'
    ].join('');
    document.head.appendChild(s);
  }

  function ensureSection() {
    injectStyles();
    var props = document.getElementById('properties');
    if (!props) return null;
    if (!sectionEl) {
      sectionEl = document.getElementById('vp-obj-props-section');
    }
    if (!sectionEl) {
      sectionEl = document.createElement('section');
      sectionEl.id = 'vp-obj-props-section';
      sectionEl.hidden = true;
      sectionEl.innerHTML = [
        '<div class="vp-op-head">',
        '  <span class="vp-op-title">オブジェクト設定</span>',
        '  <span class="vp-op-type" id="vp-op-type-badge"></span>',
        '</div>',

        '<details class="vp-op-group" open>',
        '  <summary>縁（ストローク）</summary>',
        '  <div class="vp-op-body">',
        '    <label class="vp-op-row"><span>縁を表示</span><input type="checkbox" id="vp-op-stroke-on"></label>',
        '    <div class="vp-op-row"><span>縁の色</span><input type="color" id="vp-op-stroke-color"></div>',
        '    <div class="vp-op-row"><span>太さ</span><input type="range" id="vp-op-stroke-w" min="0" max="60" step="1"><span class="vp-op-val" id="vp-op-stroke-w-val"></span></div>',
        '    <div class="vp-op-row"><span>線種</span><select id="vp-op-stroke-dash"><option value="solid">実線</option><option value="dashed">破線</option><option value="dotted">点線</option></select></div>',
        '  </div>',
        '</details>',

        '<details class="vp-op-group" open>',
        '  <summary>塗り・不透明度</summary>',
        '  <div class="vp-op-body">',
        '    <label class="vp-op-row"><span>塗りつぶし</span><input type="checkbox" id="vp-op-fill-on"></label>',
        '    <div class="vp-op-row"><span>塗りの色</span><input type="color" id="vp-op-fill-color"></div>',
        '    <div class="vp-op-row"><span>不透明度</span><input type="range" id="vp-op-opacity" min="5" max="100" step="1"><span class="vp-op-val" id="vp-op-opacity-val"></span></div>',
        '  </div>',
        '</details>',

        '<details class="vp-op-group">',
        '  <summary>影・ぼかし</summary>',
        '  <div class="vp-op-body">',
        '    <label class="vp-op-row"><span>ドロップシャドウ</span><input type="checkbox" id="vp-op-shadow-on"></label>',
        '    <div class="vp-op-row"><span>影の色</span><input type="color" id="vp-op-shadow-color"></div>',
        '    <div class="vp-op-row"><span>影ぼかし</span><input type="range" id="vp-op-shadow-blur" min="0" max="60" step="1"><span class="vp-op-val" id="vp-op-shadow-blur-val"></span></div>',
        '    <div class="vp-op-row"><span>横ずれ X</span><input type="range" id="vp-op-shadow-x" min="-40" max="40" step="1"><span class="vp-op-val" id="vp-op-shadow-x-val"></span></div>',
        '    <div class="vp-op-row"><span>縦ずれ Y</span><input type="range" id="vp-op-shadow-y" min="-40" max="40" step="1"><span class="vp-op-val" id="vp-op-shadow-y-val"></span></div>',
        '    <div class="vp-op-row"><span>全体ぼかし</span><input type="range" id="vp-op-blur" min="0" max="30" step="1"><span class="vp-op-val" id="vp-op-blur-val"></span></div>',
        '  </div>',
        '</details>',

        '<details class="vp-op-group">',
        '  <summary>パス編集・形状</summary>',
        '  <div class="vp-op-body">',
        '    <div class="vp-op-row"><span>角丸半径</span><input type="range" id="vp-op-radius" min="0" max="120" step="1"><span class="vp-op-val" id="vp-op-radius-val"></span></div>',
        '    <div class="vp-op-row"><span>回転角度</span><input type="range" id="vp-op-rot" min="-180" max="180" step="1"><span class="vp-op-val" id="vp-op-rot-val"></span></div>',
        '    <div class="vp-op-btns">',
        '      <button type="button" class="vp-op-btn" data-path-act="toggleClose">閉じる / 開く</button>',
        '      <button type="button" class="vp-op-btn" data-path-act="smooth">滑らかにする</button>',
        '      <button type="button" class="vp-op-btn" data-path-act="simplify">頂点を間引く</button>',
        '      <button type="button" class="vp-op-btn" data-path-act="reverse">向きを反転</button>',
        '    </div>',
        '  </div>',
        '</details>',

        '<details class="vp-op-group">',
        '  <summary>3D・奥行き配置</summary>',
        '  <div class="vp-op-body">',
        '    <div class="vp-op-row"><span>奥行き Z</span><input type="range" id="vp-op-3d-z" min="-300" max="600" step="5"><span class="vp-op-val" id="vp-op-3d-z-val"></span></div>',
        '    <div class="vp-op-row"><span>X傾き</span><input type="range" id="vp-op-3d-tx" min="-60" max="60" step="1"><span class="vp-op-val" id="vp-op-3d-tx-val"></span></div>',
        '    <div class="vp-op-row"><span>Y傾き</span><input type="range" id="vp-op-3d-ty" min="-60" max="60" step="1"><span class="vp-op-val" id="vp-op-3d-ty-val"></span></div>',
        '    <div class="vp-op-row"><span>3D押し出し</span><input type="range" id="vp-op-3d-ext" min="0" max="48" step="1"><span class="vp-op-val" id="vp-op-3d-ext-val"></span></div>',
        '    <div class="vp-op-row"><span>押し出し色</span><input type="color" id="vp-op-3d-extcol"></div>',
        '  </div>',
        '</details>'
      ].join('');

      props.appendChild(sectionEl);
      wireInputs(sectionEl);
    }
    return sectionEl;
  }

  function updateProp(patch) {
    send({ type: 'updateSelectedProps', props: patch });
  }

  function wireInputs(root) {
    function bindRange(id, propName, unit, transform) {
      var el = root.querySelector('#' + id);
      var val = root.querySelector('#' + id + '-val');
      if (!el) return;
      el.addEventListener('input', function () {
        if (val) val.textContent = el.value + (unit || '');
        var p = {};
        p[propName] = transform ? transform(Number(el.value)) : Number(el.value);
        updateProp(p);
      });
    }
    function bindCheck(id, propName, onTrue) {
      var el = root.querySelector('#' + id);
      if (!el) return;
      el.addEventListener('change', function () {
        if (onTrue) onTrue(el.checked);
        else {
          var p = {};
          p[propName] = el.checked;
          updateProp(p);
        }
      });
    }

    bindCheck('vp-op-stroke-on', 'strokeEnabled');
    root.querySelector('#vp-op-stroke-color').addEventListener('input', function (e) { updateProp({ color: e.target.value }); });
    bindRange('vp-op-stroke-w', 'strokeWidth', 'px');
    root.querySelector('#vp-op-stroke-dash').addEventListener('change', function (e) { updateProp({ strokeDash: e.target.value }); });

    bindCheck('vp-op-fill-on', null, function (checked) {
      var fc = root.querySelector('#vp-op-fill-color').value || '#34d399';
      updateProp({ fill: checked ? fc : '' });
    });
    root.querySelector('#vp-op-fill-color').addEventListener('input', function (e) {
      root.querySelector('#vp-op-fill-on').checked = true;
      updateProp({ fill: e.target.value });
    });
    bindRange('vp-op-opacity', 'opacity', '%', function (v) { return v / 100; });

    bindCheck('vp-op-shadow-on', 'shadowEnabled');
    root.querySelector('#vp-op-shadow-color').addEventListener('input', function (e) {
      root.querySelector('#vp-op-shadow-on').checked = true;
      updateProp({ shadowEnabled: true, shadowColor: e.target.value });
    });
    bindRange('vp-op-shadow-blur', 'shadowBlur', 'px');
    bindRange('vp-op-shadow-x', 'shadowOffsetX', 'px');
    bindRange('vp-op-shadow-y', 'shadowOffsetY', 'px');
    bindRange('vp-op-blur', 'blur', 'px');

    bindRange('vp-op-radius', 'cornerRadius', 'px');
    bindRange('vp-op-rot', 'rotation', '°');

    root.querySelectorAll('[data-path-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        send({ type: 'pathAction', action: btn.getAttribute('data-path-act') });
      });
    });

    bindRange('vp-op-3d-z', 'depthZ', '');
    bindRange('vp-op-3d-tx', 'tiltX', '°');
    bindRange('vp-op-3d-ty', 'tiltY', '°');
    bindRange('vp-op-3d-ext', 'extrudeDepth', 'px');
    root.querySelector('#vp-op-3d-extcol').addEventListener('input', function (e) { updateProp({ extrudeColor: e.target.value }); });
  }

  function syncUI(p) {
    var sec = ensureSection();
    if (!sec) return;
    if (!p) {
      sec.hidden = true;
      lastKey = '';
      return;
    }
    var key = JSON.stringify(p);
    if (key === lastKey && !sec.hidden) return;
    lastKey = key;
    sec.hidden = false;

    sec.querySelector('#vp-op-type-badge').textContent = p.type || 'object';
    sec.querySelector('#vp-op-stroke-on').checked = p.strokeEnabled !== false;
    sec.querySelector('#vp-op-stroke-color').value = /^#[0-9a-fA-F]{6}$/.test(p.color) ? p.color : '#171717';
    sec.querySelector('#vp-op-stroke-w').value = String(p.strokeWidth != null ? p.strokeWidth : 2);
    sec.querySelector('#vp-op-stroke-w-val').textContent = (p.strokeWidth != null ? p.strokeWidth : 2) + 'px';
    sec.querySelector('#vp-op-stroke-dash').value = p.strokeDash || 'solid';

    sec.querySelector('#vp-op-fill-on').checked = !!p.fillEnabled;
    sec.querySelector('#vp-op-fill-color').value = /^#[0-9a-fA-F]{6}$/.test(p.fill) ? p.fill : '#34d399';
    var opPct = Math.round((p.opacity != null ? p.opacity : 1) * 100);
    sec.querySelector('#vp-op-opacity').value = String(opPct);
    sec.querySelector('#vp-op-opacity-val').textContent = opPct + '%';

    sec.querySelector('#vp-op-shadow-on').checked = !!p.shadowEnabled;
    sec.querySelector('#vp-op-shadow-color').value = /^#[0-9a-fA-F]{6}$/.test(p.shadowColor) ? p.shadowColor : '#000000';
    sec.querySelector('#vp-op-shadow-blur').value = String(p.shadowBlur != null ? p.shadowBlur : 14);
    sec.querySelector('#vp-op-shadow-blur-val').textContent = (p.shadowBlur != null ? p.shadowBlur : 14) + 'px';
    sec.querySelector('#vp-op-shadow-x').value = String(p.shadowOffsetX != null ? p.shadowOffsetX : 6);
    sec.querySelector('#vp-op-shadow-x-val').textContent = (p.shadowOffsetX != null ? p.shadowOffsetX : 6) + 'px';
    sec.querySelector('#vp-op-shadow-y').value = String(p.shadowOffsetY != null ? p.shadowOffsetY : 8);
    sec.querySelector('#vp-op-shadow-y-val').textContent = (p.shadowOffsetY != null ? p.shadowOffsetY : 8) + 'px';
    sec.querySelector('#vp-op-blur').value = String(p.blur || 0);
    sec.querySelector('#vp-op-blur-val').textContent = (p.blur || 0) + 'px';

    sec.querySelector('#vp-op-radius').value = String(p.cornerRadius || 0);
    sec.querySelector('#vp-op-radius-val').textContent = (p.cornerRadius || 0) + 'px';
    sec.querySelector('#vp-op-rot').value = String(Math.round(p.rotation || 0));
    sec.querySelector('#vp-op-rot-val').textContent = Math.round(p.rotation || 0) + '°';

    sec.querySelector('#vp-op-3d-z').value = String(p.depthZ || 0);
    sec.querySelector('#vp-op-3d-z-val').textContent = String(p.depthZ || 0);
    sec.querySelector('#vp-op-3d-tx').value = String(p.tiltX || 0);
    sec.querySelector('#vp-op-3d-tx-val').textContent = (p.tiltX || 0) + '°';
    sec.querySelector('#vp-op-3d-ty').value = String(p.tiltY || 0);
    sec.querySelector('#vp-op-3d-ty-val').textContent = (p.tiltY || 0) + '°';
    sec.querySelector('#vp-op-3d-ext').value = String(p.extrudeDepth || 0);
    sec.querySelector('#vp-op-3d-ext-val').textContent = (p.extrudeDepth || 0) + 'px';
    sec.querySelector('#vp-op-3d-extcol').value = /^#[0-9a-fA-F]{6}$/.test(p.extrudeColor) ? p.extrudeColor : '#1e293b';
  }

  window.addEventListener('message', function (ev) {
    if (!ev.data || ev.data.source !== 'verse-engine' || ev.data.type !== 'state') return;
    currentProps = ev.data.selectedProps || null;
    syncUI(currentProps);
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(ensureSection, 200); });
  else setTimeout(ensureSection, 200);
})();
