/**
 * VerseMotion — Powered by unified VerseCore (Project, Timeline, BrushEngine, Renderer, Exporter)
 */
(function () {
  'use strict';

  var Project = window.VerseCore.Project;
  var Timeline = window.VerseCore.Timeline;
  var BrushEngine = window.VerseCore.BrushEngine;
  var Renderer = window.VerseCore.Renderer;
  var Exporter = window.VerseCore.Exporter;

  var params = new URLSearchParams(location.search);
  var project = Project.createProject({
    width: Math.max(64, Number(params.get('w')) || 1920),
    height: Math.max(64, Number(params.get('h')) || 1080),
    fps: Math.max(1, Math.min(60, Number(params.get('fps')) || 24)),
    duration: 48
  });

  var ui = {
    frame: 0,
    tool: 'select',
    onion: true,
    onionBefore: 2,
    onionAfter: 1,
    selectedLayerId: null,
    selectedObjectId: null,
    selectedKeys: new Set(), // key strings: `${objId}|${prop}|${frame}`
    clipboardKeys: null,
    panX: 0,
    panY: 0,
    brushColor: '#171717',
    brushSize: 8,
    brushHardness: 0.9,
    brushPreset: 'pen',
    expandedLayerIds: new Set()
  };

  var layerSeq = 1;
  var objSeq = 1;
  var drawing = false;
  var lastPt = null;
  var tlRowMap = []; // [{ y, h, kind:'layer'|'prop', layerId, objId, prop }]

  var stage = document.getElementById('stage');
  var tlCanvas = document.getElementById('tl-canvas');
  var tlCtx = tlCanvas.getContext('2d');

  var player = Timeline.createPlayer({
    getFps: function () { return project.fps; },
    getDuration: function () { return project.duration; },
    getLoop: function () { return true; },
    onFrame: function (f) {
      ui.frame = f;
      renderAll();
    },
    onStateChange: function (isPlaying) {
      var btn = document.getElementById('tl-play');
      if (btn) btn.innerHTML = isPlaying ? '<i class="fa-solid fa-pause"></i>' : '<i class="fa-solid fa-play"></i>';
      document.body.classList.toggle('is-playing', isPlaying);
    }
  });

  function selectedLayer() {
    return project.layers.find(function (l) { return l.id === ui.selectedLayerId; }) || null;
  }

  function selectedObject() {
    return project.objects.find(function (o) { return o.id === ui.selectedObjectId; }) || null;
  }

  function addLayer(kind) {
    var layer = Project.createLayer({
      name: kind === 'cel' ? ('セル ' + layerSeq++) : ('モーション ' + layerSeq++),
      type: kind === 'cel' ? 'cel' : 'vector',
      order: project.layers.length
    });
    project.layers.push(layer);
    ui.selectedLayerId = layer.id;
    if (kind !== 'cel') {
      var o = Project.createObject({
        layerId: layer.id,
        type: 'rect',
        name: 'オブジェクト ' + objSeq++,
        x: project.width / 2,
        y: project.height / 2,
        w: 160,
        h: 110,
        color: '#3b82f6',
        fill: '#3b82f6'
      });
      project.objects.push(o);
      ui.selectedObjectId = o.id;
      ui.expandedLayerIds.add(layer.id);
    }
    renderAll();
    return layer;
  }

  function resizeStageDisplay() {
    var wrap = document.getElementById('stage-wrap');
    if (!wrap) return;
    var maxW = Math.max(64, wrap.clientWidth - 32);
    var maxH = Math.max(64, wrap.clientHeight - 32);
    var s = Math.min(maxW / project.width, maxH / project.height, 1);
    stage.style.width = (project.width * s) + 'px';
    stage.style.height = (project.height * s) + 'px';
    stage.style.transform = 'translate(' + ui.panX + 'px, ' + ui.panY + 'px)';
  }

  function renderStage() {
    Renderer.renderFrame(project, ui.frame, stage, {
      onion: ui.onion,
      onionBefore: ui.onionBefore,
      onionAfter: ui.onionAfter,
      selectedObjectId: ui.selectedObjectId,
      showSelection: !player.isPlaying(),
      holdCel: true
    });
    updateStatus();
  }

  function updateStatus() {
    var el = document.getElementById('motion-status');
    if (el) el.textContent = (ui.frame + 1) + ' / ' + project.duration + ' · ' + project.fps + 'fps';
  }

  function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function buildTimelineRows() {
    var rows = [];
    var propLabels = [
      ['x', '位置 X'], ['y', '位置 Y'], ['rotation', '回転'],
      ['scaleX', 'スケール'], ['opacity', '不透明度']
    ];
    project.layers.forEach(function (layer) {
      rows.push({ kind: 'layer', layer: layer, h: 28 });
      if (ui.expandedLayerIds.has(layer.id)) {
        var objs = project.objects.filter(function (o) { return o.layerId === layer.id; });
        objs.forEach(function (o) {
          propLabels.forEach(function (pair) {
            rows.push({ kind: 'prop', layer: layer, obj: o, prop: pair[0], label: pair[1], h: 20 });
          });
        });
      }
    });
    return rows;
  }

  function renderLayerList() {
    var host = document.getElementById('tl-layer-names');
    if (!host) return;
    host.innerHTML = '';
    var rows = buildTimelineRows();
    var pad = document.createElement('div');
    pad.style.height = '18px';
    host.appendChild(pad);

    rows.forEach(function (r) {
      var row = document.createElement('div');
      if (r.kind === 'layer') {
        var hasObjs = project.objects.some(function (o) { return o.layerId === r.layer.id; });
        var exp = ui.expandedLayerIds.has(r.layer.id);
        row.className = 'tl-layer-row' + (r.layer.id === ui.selectedLayerId ? ' active' : '');
        row.style.height = r.h + 'px';
        row.innerHTML =
          (hasObjs ? '<button type="button" class="mr-1 text-[10px] text-geist-400" data-exp="' + r.layer.id + '">' + (exp ? '▾' : '▸') + '</button>' : '<span class="w-3 inline-block"></span>') +
          '<span class="truncate">' + escapeHtml(r.layer.name) + '</span>' +
          '<span class="ml-auto text-[9px] text-geist-500">' + (r.layer.type === 'cel' ? 'CEL' : 'KF') + '</span>';
        row.onclick = function (e) {
          if (e.target && e.target.dataset && e.target.dataset.exp) {
            if (exp) ui.expandedLayerIds.delete(r.layer.id);
            else ui.expandedLayerIds.add(r.layer.id);
            renderAll();
            return;
          }
          ui.selectedLayerId = r.layer.id;
          var firstObj = project.objects.find(function (o) { return o.layerId === r.layer.id; });
          if (firstObj) ui.selectedObjectId = firstObj.id;
          renderAll();
        };
      } else {
        row.className = 'flex items-center px-4 text-[10px] text-geist-400 border-b border-white/5';
        row.style.height = r.h + 'px';
        row.textContent = r.label;
      }
      host.appendChild(row);
    });
  }

  function keyToken(objId, prop, frame) {
    return objId + '|' + prop + '|' + frame;
  }

  function drawDiamond(ctx, cx, cy, r, fill, stroke) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function renderTimeline() {
    var frameW = 12;
    var rows = buildTimelineRows();
    var totalH = 18 + rows.reduce(function (s, r) { return s + r.h; }, 0);
    var w = Math.max(project.duration * frameW + 40, document.getElementById('tl-scroll').clientWidth || 800);
    var h = Math.max(totalH, 160);
    tlCanvas.width = w;
    tlCanvas.height = h;
    tlCtx.clearRect(0, 0, w, h);
    tlCtx.fillStyle = '#0a0a0a';
    tlCtx.fillRect(0, 0, w, h);

    // Frame ruler
    tlCtx.fillStyle = '#525252';
    tlCtx.font = '10px ui-monospace, monospace';
    for (var f = 0; f < project.duration; f += 6) {
      tlCtx.fillText(String(f + 1), f * frameW + 2, 12);
    }

    tlRowMap = [];
    var y = 18;
    rows.forEach(function (r) {
      tlRowMap.push(Object.assign({ y: y }, r));
      if (r.kind === 'layer') {
        tlCtx.fillStyle = r.layer.id === ui.selectedLayerId ? 'rgba(59,130,246,0.12)' : 'transparent';
        tlCtx.fillRect(0, y, w, r.h);

        // Cel blocks
        Project.listCelFrames(project, r.layer.id).forEach(function (cf) {
          tlCtx.fillStyle = '#f97316';
          tlCtx.fillRect(cf * frameW + 1, y + 6, frameW - 2, r.h - 12);
        });

        // Summary keyframe diamonds on layer row
        var objs = project.objects.filter(function (o) { return o.layerId === r.layer.id; });
        objs.forEach(function (o) {
          var frames = new Set();
          Object.values(o.keys || {}).forEach(function (arr) {
            arr.forEach(function (k) { frames.add(k.f); });
          });
          frames.forEach(function (kf) {
            drawDiamond(tlCtx, kf * frameW + frameW / 2, y + r.h / 2, 4.5, '#60a5fa', '#0a0a0a');
          });
        });
      } else {
        tlCtx.fillStyle = 'rgba(255,255,255,0.02)';
        tlCtx.fillRect(0, y, w, r.h);
        var arr = (r.obj.keys && r.obj.keys[r.prop]) || [];
        arr.forEach(function (k) {
          var sel = ui.selectedKeys.has(keyToken(r.obj.id, r.prop, k.f));
          drawDiamond(tlCtx, k.f * frameW + frameW / 2, y + r.h / 2, 4, sel ? '#facc15' : '#38bdf8', '#0a0a0a');
        });
      }
      y += r.h;
    });

    // Playhead
    var px = ui.frame * frameW + frameW / 2;
    tlCtx.strokeStyle = '#ef4444';
    tlCtx.lineWidth = 2;
    tlCtx.beginPath();
    tlCtx.moveTo(px, 0);
    tlCtx.lineTo(px, h);
    tlCtx.stroke();
  }

  function syncProps() {
    var o = selectedObject();
    var target = document.getElementById('prop-target');
    if (!o) {
      if (target) target.textContent = '未選択';
      return;
    }
    if (target) target.textContent = o.name || o.id;
    var t = Timeline.evalObject(o, ui.frame);
    var set = function (id, v) {
      var el = document.getElementById(id);
      if (el) el.value = Math.round(v * 1000) / 1000;
    };
    set('prop-x', t.x);
    set('prop-y', t.y);
    set('prop-rot', t.rotation);
    set('prop-scale', t.scaleX);
    set('prop-opacity', t.opacity);
  }

  function renderAll() {
    renderLayerList();
    renderTimeline();
    renderStage();
    resizeStageDisplay();
    syncProps();
  }

  function setFrame(f) {
    ui.frame = Math.max(0, Math.min(project.duration - 1, Math.round(f)));
    player.setCurrentFrame(ui.frame);
    renderAll();
  }

  function togglePlay() {
    if (player.isPlaying()) player.stop();
    else player.play(ui.frame);
  }

  function addKeyAtCurrent() {
    if (player.isPlaying()) return;
    var o = selectedObject();
    if (!o) return;
    var easing = (document.getElementById('prop-easing') || {}).value || 'easeOut';
    var t = Timeline.evalObject(o, ui.frame);
    Timeline.upsertKey(o, 'x', ui.frame, t.x, easing);
    Timeline.upsertKey(o, 'y', ui.frame, t.y, easing);
    Timeline.upsertKey(o, 'rotation', ui.frame, t.rotation, easing);
    Timeline.upsertKey(o, 'scaleX', ui.frame, t.scaleX, easing);
    Timeline.upsertKey(o, 'scaleY', ui.frame, t.scaleY, easing);
    Timeline.upsertKey(o, 'opacity', ui.frame, t.opacity, easing);
    o.x = t.x; o.y = t.y; o.rotation = t.rotation; o.scaleX = t.scaleX; o.scaleY = t.scaleY; o.opacity = t.opacity;
    renderAll();
  }

  function getSelectedKeySelections() {
    var byObjProp = new Map();
    ui.selectedKeys.forEach(function (tok) {
      var parts = tok.split('|');
      var objId = parts[0], prop = parts[1], f = Number(parts[2]);
      var obj = project.objects.find(function (o) { return o.id === objId; });
      if (!obj) return;
      var mapKey = objId + '|' + prop;
      if (!byObjProp.has(mapKey)) byObjProp.set(mapKey, { obj: obj, prop: prop, frames: new Set() });
      byObjProp.get(mapKey).frames.add(f);
    });
    return Array.from(byObjProp.values());
  }

  // ---------- Stage Pointer (Unified Brush / Eraser / Select / Move / Pan) ----------
  function canvasPoint(e) {
    var rect = stage.getBoundingClientRect();
    var sx = project.width / Math.max(1, rect.width);
    var sy = project.height / Math.max(1, rect.height);
    return {
      x: (e.clientX - rect.left) * sx,
      y: (e.clientY - rect.top) * sy,
      p: (e.pointerType === 'pen' && e.pressure > 0) ? e.pressure : 1
    };
  }

  function ensureCelForDraw() {
    var layer = selectedLayer();
    if (!layer || (layer.type !== 'cel' && layer.type !== 'raster')) {
      layer = project.layers.find(function (l) { return l.type === 'cel' || l.type === 'raster'; }) || addLayer('cel');
      ui.selectedLayerId = layer.id;
    }
    return Project.getCel(project, layer.id, ui.frame, true);
  }

  function brushOpts(isErase) {
    return {
      preset: ui.brushPreset,
      size: ui.brushSize,
      hardness: ui.brushHardness,
      color: ui.brushColor,
      opacity: 1,
      erase: !!isErase
    };
  }

  stage.addEventListener('pointerdown', function (e) {
    if (ui.tool === 'hand' || e.button === 1) {
      stage._pan = { sx: e.clientX, sy: e.clientY, px: ui.panX, py: ui.panY };
      stage.setPointerCapture(e.pointerId);
      return;
    }
    if (player.isPlaying()) return;

    if (ui.tool === 'brush' || ui.tool === 'eraser') {
      drawing = true;
      lastPt = canvasPoint(e);
      var cel = ensureCelForDraw();
      cel.dirty = true;
      BrushEngine.stamp(cel.canvas.getContext('2d'), lastPt.x, lastPt.y, Object.assign(brushOpts(ui.tool === 'eraser'), { pressure: lastPt.p }));
      stage.setPointerCapture(e.pointerId);
      renderStage();
    } else if (ui.tool === 'select' || ui.tool === 'move') {
      var pt = canvasPoint(e);
      var hit = null;
      for (var i = project.objects.length - 1; i >= 0; i--) {
        var o = project.objects[i];
        var t = Timeline.evalObject(o, ui.frame);
        var w = o.w || 120, h = o.h || 80;
        if (Math.abs(pt.x - t.x) < w * Math.abs(t.scaleX) / 2 && Math.abs(pt.y - t.y) < h * Math.abs(t.scaleY) / 2) {
          hit = o; break;
        }
      }
      if (hit) {
        ui.selectedObjectId = hit.id;
        ui.selectedLayerId = hit.layerId;
        if (ui.tool === 'move') {
          var tr = Timeline.evalObject(hit, ui.frame);
          stage._drag = { o: hit, ox: pt.x - tr.x, oy: pt.y - tr.y };
          stage.setPointerCapture(e.pointerId);
        }
        renderAll();
      }
    }
  });

  stage.addEventListener('pointermove', function (e) {
    if (stage._pan) {
      ui.panX = stage._pan.px + (e.clientX - stage._pan.sx);
      ui.panY = stage._pan.py + (e.clientY - stage._pan.sy);
      resizeStageDisplay();
      return;
    }
    if (drawing && (ui.tool === 'brush' || ui.tool === 'eraser')) {
      var pt = canvasPoint(e);
      var layer = selectedLayer();
      var cel = layer && Project.getCel(project, layer.id, ui.frame, false);
      if (!cel) return;
      BrushEngine.strokeSegment(cel.canvas.getContext('2d'), lastPt, pt, brushOpts(ui.tool === 'eraser'));
      lastPt = pt;
      renderStage();
    } else if (stage._drag) {
      var mpt = canvasPoint(e);
      var o = stage._drag.o;
      o.x = mpt.x - stage._drag.ox;
      o.y = mpt.y - stage._drag.oy;
      var easing = (document.getElementById('prop-easing') || {}).value || 'easeOut';
      if ((o.keys.x && o.keys.x.length) || (o.keys.y && o.keys.y.length)) {
        Timeline.upsertKey(o, 'x', ui.frame, o.x, easing);
        Timeline.upsertKey(o, 'y', ui.frame, o.y, easing);
      }
      renderStage();
      renderTimeline();
      syncProps();
    }
  });

  stage.addEventListener('pointerup', function () {
    stage._pan = null;
    if (drawing) {
      drawing = false;
      renderTimeline();
    }
    stage._drag = null;
  });

  // ---------- Timeline scrub & keyframe selection/drag ----------
  var tlDrag = null;
  tlCanvas.addEventListener('pointerdown', function (e) {
    var rect = tlCanvas.getBoundingClientRect();
    var x = e.clientX - rect.left;
    var y = e.clientY - rect.top;
    var frameW = 12;
    var f = Math.max(0, Math.min(project.duration - 1, Math.floor(x / frameW)));

    if (y >= 18) {
      var hitRow = tlRowMap.find(function (r) { return y >= r.y && y < r.y + r.h; });
      if (hitRow && hitRow.kind === 'prop') {
        var arr = (hitRow.obj.keys && hitRow.obj.keys[hitRow.prop]) || [];
        var hitKey = arr.find(function (k) { return Math.abs((k.f * frameW + frameW / 2) - x) <= 7; });
        if (hitKey) {
          var tok = keyToken(hitRow.obj.id, hitRow.prop, hitKey.f);
          if (!e.shiftKey && !ui.selectedKeys.has(tok)) ui.selectedKeys.clear();
          ui.selectedKeys.add(tok);
          tlDrag = { mode: 'keys', startFrame: f, lastDelta: 0 };
          tlCanvas.setPointerCapture(e.pointerId);
          renderTimeline();
          return;
        }
      }
    }
    if (!e.shiftKey) ui.selectedKeys.clear();
    tlDrag = { mode: 'scrub' };
    tlCanvas.setPointerCapture(e.pointerId);
    setFrame(f);
  });

  tlCanvas.addEventListener('pointermove', function (e) {
    if (!tlDrag) return;
    var rect = tlCanvas.getBoundingClientRect();
    var f = Math.max(0, Math.min(project.duration - 1, Math.floor((e.clientX - rect.left) / 12)));
    if (tlDrag.mode === 'scrub') {
      setFrame(f);
    } else if (tlDrag.mode === 'keys' && !player.isPlaying()) {
      var delta = f - tlDrag.startFrame;
      var step = delta - tlDrag.lastDelta;
      if (step !== 0) {
        var sels = getSelectedKeySelections();
        Timeline.shiftKeys(sels, step, 'overwrite');
        var nextSelected = new Set();
        ui.selectedKeys.forEach(function (tok) {
          var p = tok.split('|');
          nextSelected.add(keyToken(p[0], p[1], Math.max(0, Number(p[2]) + step)));
        });
        ui.selectedKeys = nextSelected;
        tlDrag.lastDelta = delta;
        renderAll();
      }
    }
  });

  tlCanvas.addEventListener('pointerup', function () { tlDrag = null; });
  tlCanvas.addEventListener('pointercancel', function () { tlDrag = null; });

  // ---------- UI Bindings ----------
  function setToolUi(name) {
    ui.tool = name;
    document.querySelectorAll('.tool-btn[data-tool]').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tool === name);
    });
  }

  document.querySelectorAll('.tool-btn[data-tool]').forEach(function (btn) {
    btn.addEventListener('click', function () { setToolUi(btn.dataset.tool); });
  });

  function updateOnionBadge() {
    document.getElementById('onion-badge').textContent = ui.onion
      ? ('Onion ON · 前' + ui.onionBefore + ' / 後' + ui.onionAfter)
      : 'Onion OFF';
  }

  document.getElementById('btn-onion').onclick = function () {
    ui.onion = !ui.onion;
    document.getElementById('btn-onion').classList.toggle('active', ui.onion);
    updateOnionBadge();
    renderStage();
  };
  document.getElementById('onion-before').onchange = function (e) {
    ui.onionBefore = Math.max(0, Number(e.target.value) || 0);
    updateOnionBadge();
    renderStage();
  };
  document.getElementById('onion-after').onchange = function (e) {
    ui.onionAfter = Math.max(0, Number(e.target.value) || 0);
    updateOnionBadge();
    renderStage();
  };

  document.getElementById('brush-color').oninput = function (e) { ui.brushColor = e.target.value; };
  document.getElementById('brush-size').oninput = function (e) { ui.brushSize = Math.max(1, Number(e.target.value) || 8); };
  document.getElementById('brush-hardness').oninput = function (e) { ui.brushHardness = Math.max(0, Math.min(100, Number(e.target.value))) / 100; };
  document.getElementById('brush-preset').onchange = function (e) { ui.brushPreset = e.target.value; };

  document.getElementById('btn-add-key').onclick = addKeyAtCurrent;
  document.getElementById('prop-easing').onchange = function (e) {
    var o = selectedObject();
    if (!o) return;
    var easing = e.target.value;
    Object.values(o.keys || {}).forEach(function (arr) {
      var k = arr.find(function (item) { return item.f === ui.frame; });
      if (k) k.easing = easing;
    });
  };

  ['prop-x', 'prop-y', 'prop-rot', 'prop-scale', 'prop-opacity'].forEach(function (id) {
    document.getElementById(id).onchange = function (e) {
      if (player.isPlaying()) return;
      var o = selectedObject();
      if (!o) return;
      var v = Number(e.target.value);
      var easing = (document.getElementById('prop-easing') || {}).value || 'easeOut';
      if (id === 'prop-scale') {
        o.scaleX = v; o.scaleY = v;
        Timeline.upsertKey(o, 'scaleX', ui.frame, v, easing);
        Timeline.upsertKey(o, 'scaleY', ui.frame, v, easing);
      } else {
        var map = { 'prop-x': 'x', 'prop-y': 'y', 'prop-rot': 'rotation', 'prop-opacity': 'opacity' };
        var prop = map[id];
        o[prop] = v;
        Timeline.upsertKey(o, prop, ui.frame, v, easing);
      }
      renderAll();
    };
  });

  document.getElementById('tl-prev').onclick = function () { setFrame(ui.frame - 1); };
  document.getElementById('tl-next').onclick = function () { setFrame(ui.frame + 1); };
  document.getElementById('tl-play').onclick = togglePlay;
  document.getElementById('tl-fps').onchange = function (e) {
    project.fps = Math.max(1, Math.min(60, Number(e.target.value) || 24));
    updateStatus();
  };
  document.getElementById('tl-duration').onchange = function (e) {
    project.duration = Math.max(1, Math.min(3600, Number(e.target.value) || 48));
    if (ui.frame >= project.duration) ui.frame = project.duration - 1;
    renderAll();
  };

  document.getElementById('tl-add-layer').onclick = function () {
    var kind = confirm('OK = モーション(キーフレーム) / キャンセル = 手描きセル') ? 'motion' : 'cel';
    addLayer(kind);
  };
  document.getElementById('tl-add-cel').onclick = function () {
    var layer = selectedLayer() || project.layers.find(function (l) { return l.type === 'cel'; });
    if (!layer || layer.type !== 'cel') return addLayer('cel');
    Project.getCel(project, layer.id, ui.frame, true);
    renderAll();
  };

  // Import image / JSON
  document.getElementById('btn-import-draw').onclick = function () { document.getElementById('import-file').click(); };
  document.getElementById('import-file').onchange = function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.type.startsWith('image/')) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var layer = addLayer('motion');
        var o = project.objects.find(function (x) { return x.layerId === layer.id; });
        if (o) {
          o.image = img;
          o.w = Math.min(project.width * 0.6, img.width);
          o.h = o.w * (img.height / Math.max(1, img.width));
          o.name = file.name;
        }
        renderAll();
      };
      img.src = url;
      return;
    }
    file.arrayBuffer().then(function (buf) {
      return Project.importVpaint(buf);
    }).then(function (loaded) {
      project = loaded;
      ui.frame = 0;
      ui.selectedLayerId = project.layers[0] ? project.layers[0].id : null;
      ui.selectedObjectId = project.objects[0] ? project.objects[0].id : null;
      renderAll();
    }).catch(function (err) {
      alert('読み込みに失敗: ' + err.message);
    });
  };

  // .vpaint Save / Open
  document.getElementById('btn-save-vpaint').onclick = function () {
    Exporter.exportProjectFile(project).catch(function (err) { alert('保存失敗: ' + err.message); });
  };
  document.getElementById('btn-open-vpaint').onclick = function () {
    document.getElementById('open-vpaint-file').click();
  };
  document.getElementById('open-vpaint-file').onchange = function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    file.arrayBuffer().then(function (buf) {
      return Project.importVpaint(buf);
    }).then(function (loaded) {
      project = loaded;
      ui.frame = 0;
      ui.selectedLayerId = project.layers[0] ? project.layers[0].id : null;
      ui.selectedObjectId = project.objects[0] ? project.objects[0].id : null;
      document.getElementById('tl-fps').value = project.fps;
      document.getElementById('tl-duration').value = project.duration;
      renderAll();
    }).catch(function (err) {
      alert('.vpaint 読込失敗: ' + err.message);
    });
    e.target.value = '';
  };

  // Export menu (PNG seq ZIP, WebM, current PNG)
  var expBtn = document.getElementById('btn-export-anim');
  var expMenu = document.getElementById('export-menu');
  var expProg = document.getElementById('export-progress');
  expBtn.onclick = function (e) {
    e.stopPropagation();
    expMenu.classList.toggle('hidden');
  };
  document.addEventListener('click', function () { expMenu.classList.add('hidden'); });
  expMenu.querySelectorAll('[data-exp]').forEach(function (btn) {
    btn.onclick = function () {
      expMenu.classList.add('hidden');
      var kind = btn.getAttribute('data-exp');
      var onProgress = function (cur, total) {
        expProg.classList.remove('hidden');
        expProg.textContent = '書き出し ' + cur + '/' + total;
      };
      var done = function () { expProg.classList.add('hidden'); };
      if (kind === 'png') {
        Exporter.exportCurrentPng(project, ui.frame);
      } else if (kind === 'png-seq') {
        Exporter.exportPngSequenceZip(project, { onProgress: onProgress }).then(done, function (err) {
          done(); alert('連番PNG書き出し失敗: ' + err.message);
        });
      } else if (kind === 'webm') {
        Exporter.exportWebM(project, { onProgress: onProgress }).then(done, function (err) {
          done(); alert('WebM書き出し失敗: ' + err.message);
        });
      }
    };
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', function (e) {
    if (e.target.matches('input,textarea,select')) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); return; }
    if (e.key === 'ArrowLeft') { setFrame(ui.frame - 1); return; }
    if (e.key === 'ArrowRight') { setFrame(ui.frame + 1); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
      var copied = Timeline.copyKeys(getSelectedKeySelections());
      if (copied) ui.clipboardKeys = copied;
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
      if (ui.clipboardKeys && !player.isPlaying()) {
        Timeline.pasteKeys(project.objects, ui.clipboardKeys, ui.frame, ui.selectedObjectId);
        renderAll();
      }
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (ui.selectedKeys.size && !player.isPlaying()) {
        getSelectedKeySelections().forEach(function (sel) {
          Timeline.removeKeys(sel.obj, sel.frames, sel.prop);
        });
        ui.selectedKeys.clear();
        renderAll();
      }
      return;
    }
    var k = e.key.toLowerCase();
    if (k === 'b') setToolUi('brush');
    if (k === 'e') setToolUi('eraser');
    if (k === 'v') setToolUi('select');
    if (k === 'm') setToolUi('move');
    if (k === 'h') setToolUi('hand');
  });

  window.addEventListener('resize', resizeStageDisplay);

  // Boot: check IndexedDB handoff from draw.html, fallback to sessionStorage or fresh project
  function finishBoot() {
    if (!project.layers.length) addLayer('cel');
    ui.selectedLayerId = project.layers[0].id;
    if (project.objects.length) ui.selectedObjectId = project.objects[0].id;
    document.getElementById('tl-fps').value = project.fps;
    document.getElementById('tl-duration').value = project.duration;
    renderAll();
  }

  if (params.get('handoff') === '1') {
    Project.loadProjectIDB('handoff').then(function (loaded) {
      if (loaded) {
        project = loaded;
        finishBoot();
      } else {
        addLayer('cel');
        addLayer('motion');
        finishBoot();
      }
    }).catch(function () {
      addLayer('cel');
      addLayer('motion');
      finishBoot();
    });
  } else {
    addLayer('cel');
    addLayer('motion');
    try {
      var importedPng = sessionStorage.getItem('vp-import-png');
      if (importedPng) {
        sessionStorage.removeItem('vp-import-png');
        var img = new Image();
        img.onload = function () {
          var layer = addLayer('motion');
          var o = project.objects.find(function (x) { return x.layerId === layer.id; });
          if (o) {
            o.image = img;
            o.w = Math.min(project.width * 0.7, img.width || project.width * 0.5);
            o.h = o.w * ((img.height || 1) / Math.max(1, img.width || 1));
            o.name = 'イラスト取り込み';
            renderAll();
          }
        };
        img.src = importedPng;
      }
    } catch (e) {}
    finishBoot();
  }
})();
