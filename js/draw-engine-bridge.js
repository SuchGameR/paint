/**
 * Engine bridge: tools, pressure, gestures, zoom uncapped, API for parent panels
 */
(function () {
  'use strict';

  function $(id) { return document.getElementById(id); }
  function click(el) { if (el) { el.click(); return true; } return false; }

  var TOOL_MAP = {
    cursor: 'select', select: 'select',
    brush: 'brush', pen: 'pen', eraser: 'eraser',
    hand: 'hand', eyedropper: 'eyedropper',
    bucket: 'fill', fill: 'fill',
    text: 'text', shapes: 'shapes', lasso: 'lasso'
  };

  var SHAPE_MAP = {
    line: 'line',
    rectangle: 'rect',
    rect: 'rect',
    roundrect: 'roundrect',
    ellipse: 'circle',
    circle: 'circle',
    triangle: 'triangle',
    polygon: 'polygon',
    hexagon: 'hexagon',
    star: 'star',
    arrow: 'arrow'
  };

  function getState() { return window.__VP_STATE || null; }

  function redraw() {
    if (typeof window.__VP_RENDER === 'function') {
      try { window.__VP_RENDER(); } catch (e) {}
    }
  }

  function invalidateSceneCaches() {
    try {
      if (typeof window.VersePaintInvalidateScene === 'function') window.VersePaintInvalidateScene();
      if (typeof window.VersePaintInvalidateObjectIndex === 'function') window.VersePaintInvalidateObjectIndex();
    } catch (e) {}
  }

  function hideChrome() {
    document.body.classList.add('engine-embedded');
    [
      'start-screen', 'app-menubar', 'top-bar', 'left-toolbar', 'left-paint-panel',
      'compact-tools', 'anim-bar', 'status-bar', 'mode-anim-btn', 'hud-coords',
      'mobile-dock', 'props-panel', 'minimap-wrap'
    ].forEach(function (id) {
      var el = $(id);
      if (el) { el.style.display = 'none'; el.style.pointerEvents = 'none'; el.style.visibility = 'hidden'; }
    });
    var cc = $('canvas-container');
    if (cc) {
      cc.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;margin:0;border:none;touch-action:none;z-index:1;';
    }
    document.documentElement.style.touchAction = 'none';
    document.body.style.touchAction = 'none';
    document.body.style.overscrollBehavior = 'none';
    ['effect-more-sheet', 'export-region-modal', 'settings-modal', 'shapes-menu', 'ctx-menu'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.style.zIndex = '300';
      if (el.classList.contains('hidden')) {
        el.style.display = 'none';
      }
    });
  }

  function enablePressure() {
    var st = getState();
    if (st) {
      st.pressureEnabled = true;
      if (st.pressureMin == null) st.pressureMin = 0.2;
    }
    ['pressure-toggle', 'pressure-toggle-left'].forEach(function (id) {
      var el = $(id);
      if (el) { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); }
    });
  }

  function centerBoard() {
    var st = getState();
    if (!st) return;
    st.infiniteCanvas = false;
    if (!st.canvasBg || st.canvasBg === 'transparent') st.canvasBg = '#ffffff';
    st.canvasWidth = st.canvasWidth || 1920;
    st.canvasHeight = st.canvasHeight || 1080;
    var w = Math.max(window.innerWidth || 0, 320);
    var h = Math.max(window.innerHeight || 0, 240);
    var z = Math.min(w / st.canvasWidth, h / st.canvasHeight) * 0.82;
    st.zoom = Math.max(0.05, Math.min(4, z));
    st.panX = (w - st.canvasWidth * st.zoom) / 2;
    st.panY = (h - st.canvasHeight * st.zoom) / 2;
    if (!st.color || st.color === '#171717') st.color = '#ff6600';
    redraw();
  }

  function ensureBoardAndStart() {
    var inf = $('start-infinite');
    if (inf) {
      inf.checked = false;
      inf.dispatchEvent(new Event('change', { bubbles: true }));
    }
    var fields = $('start-size-fields');
    if (fields) {
      fields.style.opacity = '1';
      fields.style.pointerEvents = 'auto';
    }
    var btn = $('btn-start-create');
    if (btn) btn.click();
    var ss = $('start-screen');
    if (ss) { ss.style.display = 'none'; ss.classList.add('hidden'); }
    var mm = $('minimap-wrap');
    if (mm) mm.style.display = 'none';
    hideChrome();
    enablePressure();
    centerBoard();
  }

  var active = new Map();
  var gesture = null;
  var ZOOM_MAX = 256;
  var ZOOM_MIN = 0.02;

  function containerEl() {
    return $('canvas-container') || document.body;
  }

  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  function pts() {
    var a = [];
    active.forEach(function (p) { a.push(p); });
    return a;
  }

  function cancelActiveStroke(st) {
    if (!st) return;
    var hadStroke = !!(st.isDrawing || st._paintStroke || st.currentObj);
    st.isDrawing = false;
    st.isPanning = false;
    st.currentObj = null;
    st.activeStrokeCanvas = null;
    st._paintStroke = false;
    st._rasterErase = false;
    st._penDragging = false;
    st._dragMove = false;
    st._lastPaint = null;
    st._lastErase = null;
    if (hadStroke && st.undoStack && st.undoStack.length) {
      var u = $('btn-undo');
      if (u && !u.disabled) u.click();
    }
    redraw();
  }

  function beginGesture() {
    var st = getState();
    if (!st || active.size < 2) return;
    var p = pts();
    gesture = {
      startDist: Math.max(1, dist(p[0], p[1])),
      startZoom: st.zoom,
      startPanX: st.panX,
      startPanY: st.panY,
      startMid: mid(p[0], p[1])
    };
    cancelActiveStroke(st);
  }

  function updateGesture() {
    var st = getState();
    if (!st || !gesture || active.size < 2) return;
    var p = pts();
    var d = Math.max(1, dist(p[0], p[1]));
    var m = mid(p[0], p[1]);
    var newZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, gesture.startZoom * (d / gesture.startDist)));
    var dx = m.x - gesture.startMid.x;
    var dy = m.y - gesture.startMid.y;
    var zoomRatio = newZoom / gesture.startZoom;
    st.zoom = newZoom;
    st.panX = m.x - (m.x - (gesture.startPanX + dx)) * zoomRatio;
    st.panY = m.y - (m.y - (gesture.startPanY + dy)) * zoomRatio;
    redraw();
  }

  function onPointerDownCapture(e) {
    if (e.pointerType === 'mouse') active.clear();
    active.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (active.size >= 2) {
      e.preventDefault();
      e.stopPropagation();
      beginGesture();
    }
  }
  function onPointerMoveCapture(e) {
    if (!active.has(e.pointerId)) return;
    active.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (active.size >= 2 && gesture) {
      e.preventDefault();
      e.stopPropagation();
      updateGesture();
    }
  }
  function onPointerUpCapture(e) {
    active.delete(e.pointerId);
    if (active.size < 2) gesture = null;
  }
  window.addEventListener('blur', function () { active.clear(); gesture = null; });

  function installGestures() {
    var el = containerEl();
    if (!el || el.__vpGestures) return;
    el.__vpGestures = true;
    el.style.touchAction = 'none';
    var o = { capture: true, passive: false };
    el.addEventListener('pointerdown', onPointerDownCapture, o);
    el.addEventListener('pointermove', onPointerMoveCapture, o);
    el.addEventListener('pointerup', onPointerUpCapture, o);
    el.addEventListener('pointercancel', onPointerUpCapture, o);
  }

  function installWheel() {
    if (window.__vpWheel) return;
    window.__vpWheel = true;
    window.addEventListener('wheel', function (e) {
      if (!(e.ctrlKey || e.metaKey)) return;
      var st = getState();
      if (!st) return;
      e.preventDefault();
      e.stopPropagation();
      var step = e.deltaY < 0 ? 2 : -2;
      var n = Math.round(Math.max(1, Math.min(500, (Number(st.strokeWidth) || 1) + step)));
      st.strokeWidth = n;
      ['size-slider', 'size-slider-left'].forEach(function (id) {
        var el = $(id); if (el) el.value = String(n);
      });
      ['size-val', 'size-val-left'].forEach(function (id) {
        var el = $(id); if (el) el.textContent = String(n);
      });
      redraw();
      if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ source: 'verse-engine', type: 'brushSize', size: n }, '*'); } catch (_) {}
      }
    }, { capture: true, passive: false });
  }

  function setTool(name) {
    var st = getState();
    var engineName = TOOL_MAP[name] || SHAPE_MAP[name] || name || 'brush';
    if (engineName === 'shapes') {
      engineName = (st && st.currentShape) || 'rect';
    }
    if (SHAPE_MAP[engineName]) {
      engineName = SHAPE_MAP[engineName];
      if (st) st.currentShape = engineName;
    }
    var vectorTools = { select: 1, pen: 1, text: 1, lasso: 1, rect: 1, roundrect: 1, circle: 1, triangle: 1, polygon: 1, hexagon: 1, star: 1, line: 1, arrow: 1 };
    if (vectorTools[engineName] && st && st.mode !== 'vector') {
      click($('mode-vector-btn'));
    }
    var isShape = !!SHAPE_MAP[engineName];
    var btnId = 'tool-' + (isShape ? 'shapes' : engineName);
    var btn = $(btnId);
    if (btn) btn.click();
    if (st) {
      st.tool = engineName;
      if (engineName === 'eraser' && st._eraserSize) setBrushSize(st._eraserSize);
      else if (engineName === 'brush' && st._brushSize) setBrushSize(st._brushSize);
    }
    redraw();
  }

  function setColor(hex) {
    if (!hex) return;
    if (String(hex).indexOf('rgb') === 0) {
      var m = String(hex).match(/\d+/g);
      if (m) hex = '#' + m.slice(0, 3).map(function (n) {
        return Number(n).toString(16).padStart(2, '0');
      }).join('');
    }
    var st = getState();
    if (st) st.color = hex;
    var inp = $('color-input');
    if (inp) {
      try {
        inp.value = hex;
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      } catch (e) {}
    }
    redraw();
  }

  function setBrushSize(n) {
    n = Number(n);
    if (!n) return;
    var st = getState();
    if (st) {
      st.strokeWidth = n;
      if (st.tool === 'eraser') st._eraserSize = n;
      else st._brushSize = n;
    }
    document.querySelectorAll('#size-slider-left, #size-slider, #brush-size').forEach(function (s) {
      s.value = String(n);
      s.dispatchEvent(new Event('input', { bubbles: true }));
      s.dispatchEvent(new Event('change', { bubbles: true }));
    });
    if (typeof window.__VP_UPDATE_CURSOR === 'function') window.__VP_UPDATE_CURSOR();
  }

  var layerThumbCache = { sig: '', map: {} };
  var THUMB_SIZE = 40;

  function objBounds(obj) {
    if (!obj) return null;
    if (obj.type === 'path' && obj.points && obj.points.length) {
      var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (var i = 0; i < obj.points.length; i++) {
        var p = obj.points[i];
        if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y;
      }
      if (!isFinite(minX)) return null;
      return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
    }
    if (obj.type === 'bezier' && obj.anchors && obj.anchors.length) {
      var bminX = Infinity, bminY = Infinity, bmaxX = -Infinity, bmaxY = -Infinity;
      obj.anchors.forEach(function (a) {
        [[a.x, a.y], [a.x + (a.inX || 0), a.y + (a.inY || 0)], [a.x + (a.outX || 0), a.y + (a.outY || 0)]].forEach(function (pt) {
          if (pt[0] < bminX) bminX = pt[0]; if (pt[1] < bminY) bminY = pt[1];
          if (pt[0] > bmaxX) bmaxX = pt[0]; if (pt[1] > bmaxY) bmaxY = pt[1];
        });
      });
      if (!isFinite(bminX)) return null;
      return { x: bminX, y: bminY, w: Math.max(1, bmaxX - bminX), h: Math.max(1, bmaxY - bminY) };
    }
    if (obj.type === 'line' || obj.type === 'arrow') {
      return {
        x: Math.min(obj.x1, obj.x2), y: Math.min(obj.y1, obj.y2),
        w: Math.max(1, Math.abs(obj.x2 - obj.x1)), h: Math.max(1, Math.abs(obj.y2 - obj.y1))
      };
    }
    if (obj.w != null || obj.h != null || obj.x != null) {
      var w = Math.abs(obj.w || 0) || 1;
      var h = Math.abs(obj.h || obj.w || 0) || 1;
      return { x: Math.min(obj.x || 0, (obj.x || 0) + (obj.w || 0)), y: Math.min(obj.y || 0, (obj.y || 0) + (obj.h || 0)), w: w, h: h };
    }
    return null;
  }

  function drawThumbObject(ctx, obj, scale, ox, oy) {
    if (!obj) return;
    ctx.save();
    ctx.globalAlpha = obj.opacity != null ? obj.opacity : 1;
    ctx.strokeStyle = obj.color || '#222';
    ctx.fillStyle = obj.fill || obj.color || '#222';
    ctx.lineWidth = Math.max(0.75, (obj.strokeWidth || 2) * scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    function tx(v) { return (v - ox) * scale; }
    function ty(v) { return (v - oy) * scale; }
    if (obj.type === 'path' && obj.points && obj.points.length) {
      ctx.beginPath();
      obj.points.forEach(function (pt, idx) {
        if (idx) ctx.lineTo(tx(pt.x), ty(pt.y)); else ctx.moveTo(tx(pt.x), ty(pt.y));
      });
      if (obj.closed) ctx.closePath();
      if (obj.fill) ctx.fill();
      ctx.stroke();
    } else if (obj.type === 'bezier' && obj.anchors && obj.anchors.length) {
      var anchors = obj.anchors;
      ctx.beginPath();
      ctx.moveTo(tx(anchors[0].x), ty(anchors[0].y));
      for (var i = 1; i < anchors.length; i++) {
        var a = anchors[i - 1], b = anchors[i];
        ctx.bezierCurveTo(
          tx(a.x + (a.outX || 0)), ty(a.y + (a.outY || 0)),
          tx(b.x + (b.inX || 0)), ty(b.y + (b.inY || 0)),
          tx(b.x), ty(b.y)
        );
      }
      if (obj.closed) ctx.closePath();
      if (obj.fill) ctx.fill();
      ctx.stroke();
    } else if (obj.type === 'circle') {
      var cx = tx((obj.x || 0) + (obj.w || 0) / 2);
      var cy = ty((obj.y || 0) + (obj.h || obj.w || 0) / 2);
      var rx = Math.max(0.5, Math.abs(obj.w || 0) / 2 * scale);
      var ry = Math.max(0.5, Math.abs(obj.h || obj.w || 0) / 2 * scale);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      if (obj.fill) ctx.fill();
      ctx.stroke();
    } else if (obj.type === 'rect' || obj.type === 'roundrect' || obj.type === 'image' || obj.type === 'triangle' || obj.type === 'star' || obj.type === 'hexagon' || obj.type === 'polygon') {
      var x = tx(Math.min(obj.x || 0, (obj.x || 0) + (obj.w || 0)));
      var y = ty(Math.min(obj.y || 0, (obj.y || 0) + (obj.h || 0)));
      var ww = Math.abs(obj.w || 0) * scale;
      var hh = Math.abs(obj.h || 0) * scale;
      ctx.beginPath();
      ctx.rect(x, y, Math.max(1, ww), Math.max(1, hh));
      if (obj.fill || obj.type === 'image') ctx.fill();
      ctx.stroke();
    } else if (obj.type === 'line' || obj.type === 'arrow') {
      ctx.beginPath();
      ctx.moveTo(tx(obj.x1), ty(obj.y1));
      ctx.lineTo(tx(obj.x2), ty(obj.y2));
      ctx.stroke();
    } else if (obj.type === 'text') {
      ctx.fillStyle = obj.color || '#222';
      ctx.font = Math.max(6, (obj.fontSize || 16) * scale * 0.6) + 'px sans-serif';
      ctx.fillText(String(obj.text || 'T').slice(0, 8), tx(obj.x || 0), ty(obj.y || 0));
    } else if (obj.type === 'group' && Array.isArray(obj.children)) {
      obj.children.forEach(function (child) { drawThumbObject(ctx, child, scale, ox, oy); });
    }
    ctx.restore();
  }

  function makeLayerThumb(st, layerId) {
    var objs = (st.objects || []).filter(function (o) { return o && o.layerId === layerId; });
    var canvas = document.createElement('canvas');
    canvas.width = THUMB_SIZE;
    canvas.height = THUMB_SIZE;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#d4d4d4';
    ctx.fillRect(0, 0, THUMB_SIZE, THUMB_SIZE);
    ctx.fillStyle = '#ececec';
    for (var y = 0; y < THUMB_SIZE; y += 6) {
      for (var x = 0; x < THUMB_SIZE; x += 6) {
        if (((x + y) / 6) % 2 === 0) ctx.fillRect(x, y, 6, 6);
      }
    }
    if (!objs.length) {
      // raster paint is shared; show a hint on the active layer when paint exists
      if (layerId === st.activeLayerId && st.paintChunks instanceof Map && st.paintChunks.size) {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(8, 8, THUMB_SIZE - 16, THUMB_SIZE - 16);
        ctx.fillStyle = '#64748b';
        ctx.font = '9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('paint', THUMB_SIZE / 2, THUMB_SIZE / 2 + 3);
      }
      return canvas.toDataURL('image/png');
    }
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    objs.forEach(function (obj) {
      var b = objBounds(obj);
      if (!b) return;
      if (b.x < minX) minX = b.x; if (b.y < minY) minY = b.y;
      if (b.x + b.w > maxX) maxX = b.x + b.w; if (b.y + b.h > maxY) maxY = b.y + b.h;
    });
    if (!isFinite(minX)) return canvas.toDataURL('image/png');
    var pad = 4;
    var bw = Math.max(1, maxX - minX);
    var bh = Math.max(1, maxY - minY);
    var scale = Math.min((THUMB_SIZE - pad * 2) / bw, (THUMB_SIZE - pad * 2) / bh);
    var ox = minX - ((THUMB_SIZE / scale) - bw) / 2;
    var oy = minY - ((THUMB_SIZE / scale) - bh) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, THUMB_SIZE, THUMB_SIZE);
    ctx.clip();
    objs.forEach(function (obj) { drawThumbObject(ctx, obj, scale, ox, oy); });
    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  function layerThumbSignature(st, layerCounts) {
    var parts = [(st.paintRevision || 0), st.activeLayerId || ''];
    (st.layers || []).forEach(function (L) {
      parts.push(L.id, layerCounts[L.id] || 0);
    });
    (st.objects || []).forEach(function (o) {
      if (!o) return;
      parts.push(o.id, o.layerId || '', o.type || '', Math.round(o.x || 0), Math.round(o.y || 0), Math.round(o.w || 0), Math.round(o.h || 0));
    });
    return parts.join('|');
  }

  function postState() {
    if (!window.parent || window.parent === window) return;
    var st = getState();
    if (!st) return;
    try {
      var layerCounts = {};
      (st.objects || []).forEach(function (obj) {
        if (!obj || !obj.layerId) return;
        layerCounts[obj.layerId] = (layerCounts[obj.layerId] || 0) + 1;
      });
      var sig = layerThumbSignature(st, layerCounts);
      if (sig !== layerThumbCache.sig) {
        layerThumbCache.sig = sig;
        layerThumbCache.map = {};
        (st.layers || []).forEach(function (L) {
          try { layerThumbCache.map[L.id] = makeLayerThumb(st, L.id); } catch (err) { layerThumbCache.map[L.id] = ''; }
        });
      }
      var OBJ_TYPE_LABELS = {
        path: 'パス', bezier: 'ベジェパス', rect: '四角形', roundrect: '角丸四角',
        circle: '楕円', triangle: '三角形', star: '星', hexagon: '六角形', polygon: '多角形',
        line: '直線', arrow: '矢印', text: 'テキスト', image: '画像', group: 'グループ'
      };
      function summarizeObject(o) {
        if (!o) return null;
        var item = {
          id: o.id,
          type: o.type || 'object',
          label: o.name || OBJ_TYPE_LABELS[o.type] || o.type || 'オブジェクト',
          kind: (o.type === 'image') ? 'raster' : (o.type === 'group' ? 'group' : 'vector'),
          visible: o.visible !== false,
          selected: !!(st.selectedIds && st.selectedIds.has(o.id))
        };
        if (o.type === 'group' && Array.isArray(o.children)) {
          item.children = o.children.map(summarizeObject).filter(Boolean);
        }
        return item;
      }
      var layerObjects = {};
      (st.objects || []).forEach(function (obj) {
        if (!obj || !obj.layerId) return;
        if (!layerObjects[obj.layerId]) layerObjects[obj.layerId] = [];
        layerObjects[obj.layerId].push(summarizeObject(obj));
      });
      var hasAnyPaint = (st.paintChunks instanceof Map && st.paintChunks.size > 0);
      var layers = (st.layers || []).map(function (L) {
        return {
          id: L.id,
          name: L.name,
          visible: L.visible !== false,
          locked: !!L.locked,
          type: L.type || 'layer',
          is3D: !!L.is3D,
          depthZ: L.depthZ || 0,
          rotateX: L.rotateX || 0,
          rotateY: L.rotateY || 0,
          perspective: L.perspective || 900,
          hasPaint: hasAnyPaint && L.id === st.activeLayerId,
          count: layerCounts[L.id] || 0,
          items: layerObjects[L.id] || [],
          thumb: layerThumbCache.map[L.id] || ''
        };
      });
      var regions = (st.regions || []).map(function (r) {
        return { id: r.id, name: r.name || r.id };
      });
      var firstSel = null;
      if (st.selectedIds && st.selectedIds.size) {
        for (var oi = 0; oi < (st.objects || []).length; oi++) {
          if (st.selectedIds.has(st.objects[oi].id)) { firstSel = st.objects[oi]; break; }
        }
      }
      var selectedProps = firstSel ? {
        id: firstSel.id,
        type: firstSel.type,
        color: firstSel.color || '#171717',
        strokeEnabled: firstSel.strokeEnabled !== false,
        strokeWidth: firstSel.strokeWidth != null ? firstSel.strokeWidth : 2,
        strokeDash: firstSel.strokeDash || 'solid',
        fill: firstSel.fill || '',
        fillEnabled: !!firstSel.fill,
        opacity: firstSel.opacity != null ? firstSel.opacity : 1,
        shadowEnabled: !!firstSel.shadowEnabled,
        shadowColor: firstSel.shadowColor || '#000000',
        shadowBlur: firstSel.shadowBlur != null ? firstSel.shadowBlur : 14,
        shadowOffsetX: firstSel.shadowOffsetX != null ? firstSel.shadowOffsetX : 6,
        shadowOffsetY: firstSel.shadowOffsetY != null ? firstSel.shadowOffsetY : 8,
        cornerRadius: firstSel.cornerRadius || 0,
        closed: !!firstSel.closed,
        rotation: firstSel.rotation || 0,
        blur: firstSel.blur || 0,
        depthZ: firstSel.depthZ || 0,
        tiltX: firstSel.tiltX || 0,
        tiltY: firstSel.tiltY || 0,
        extrudeDepth: firstSel.extrudeDepth || 0,
        extrudeColor: firstSel.extrudeColor || '#1e293b',
        strokeText: !!firstSel.strokeText
      } : null;
      window.parent.postMessage({
        source: 'verse-engine', type: 'state',
        tool: st.tool, mode: st.mode, color: st.color, strokeWidth: st.strokeWidth,
        zoom: st.zoom, infiniteCanvas: st.infiniteCanvas, activeLayerId: st.activeLayerId,
        layers: layers, regions: regions,
        selectedCount: st.selectedIds ? st.selectedIds.size : 0,
        selectedProps: selectedProps
      }, '*');
    } catch (e) {}
  }

  window.VerseEngineAPI = {
    setTool: setTool, setColor: setColor, setBrushSize: setBrushSize,
    getState: getState, redraw: redraw,
    click: function (id) { return click($(id)); },
    postState: postState
  };

  window.addEventListener('message', function (ev) {
    var data = ev.data;
    if (!data || data.source !== 'verse-new-ui') return;
    switch (data.type) {
      case 'tool': setTool(data.tool); postState(); break;
      case 'color': setColor(data.color); postState(); break;
      case 'brushSize': setBrushSize(data.size); break;
      case 'eraserSize':
        var es = Number(data.size);
        if (es > 0) {
          var stEs = getState();
          if (stEs) {
            stEs._eraserSize = es;
            if (stEs.tool === 'eraser') setBrushSize(es);
          }
        }
        break;
      case 'hardness':
      case 'eraserHardness':
        var hVal = Math.max(0, Math.min(100, Number(data.hardness))) / 100;
        var stH = getState();
        if (stH && isFinite(hVal)) {
          stH.hardness = hVal;
          var hsl = $('hardness-slider');
          if (hsl) {
            hsl.value = String(Math.round(hVal * 100));
            hsl.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }
        break;
      case 'brushType':
        var stBt = getState();
        if (stBt) {
          var prevTool = stBt.tool || 'brush';
          if (data.brushType === 'vector') {
            click($('mode-vector-btn'));
            setTool(prevTool);
          } else {
            click($('mode-paint-btn'));
            setTool(prevTool);
          }
          postState();
        }
        break;
      case 'shape':
        var mappedShape = SHAPE_MAP[data.shape] || data.shape || 'rect';
        var stSh = getState();
        if (stSh) stSh.currentShape = mappedShape;
        setTool(mappedShape);
        postState();
        break;
      case 'polygonSides':
        var stPs = getState();
        if (stPs) stPs.polygonSides = Math.max(3, Math.min(24, Number(data.sides) || 5));
        break;
      case 'textSize':
        var ts = Math.max(1, Number(data.size) || 24);
        var stTs = getState();
        if (stTs) {
          stTs.fontSize = ts;
          var fss = $('font-size-slider');
          if (fss) { fss.value = String(ts); fss.dispatchEvent(new Event('input', { bubbles: true })); }
          (stTs.objects || []).forEach(function (o) {
            if (o && o.type === 'text' && stTs.selectedIds && stTs.selectedIds.has(o.id)) o.fontSize = ts;
          });
          invalidateSceneCaches();
          redraw();
        }
        break;
      case 'fontFamily':
        var stFf = getState();
        if (stFf && data.font) {
          stFf.fontFamily = String(data.font);
          var ffs = $('font-family-select');
          if (ffs) { ffs.value = stFf.fontFamily; ffs.dispatchEvent(new Event('change', { bubbles: true })); }
          (stFf.objects || []).forEach(function (o) {
            if (o && o.type === 'text' && stFf.selectedIds && stFf.selectedIds.has(o.id)) o.fontFamily = stFf.fontFamily;
          });
          invalidateSceneCaches();
          redraw();
        }
        break;
      case 'fillTolerance':
        var tol = Math.max(0, Math.min(100, Number(data.tolerance)));
        var stFt = getState();
        if (stFt && isFinite(tol)) {
          stFt.fillTolerance = tol;
          var fts = $('fill-tol-slider');
          if (fts) { fts.value = String(tol); fts.dispatchEvent(new Event('input', { bubbles: true })); }
        }
        break;
      case 'selectionMode':
        var stSm = getState();
        if (stSm && data.mode) stSm.selectionMode = String(data.mode);
        break;
      case 'cursorMode':
        var stCm = getState();
        if (stCm && data.mode) stCm.cursorMode = String(data.mode);
        break;
      case 'eyedropperConfig':
        var stEd = getState();
        if (stEd) {
          if (data.mode) stEd.eyedropperMode = String(data.mode);
          if (data.zoom != null) stEd.eyedropperZoom = Math.max(2, Math.min(24, Number(data.zoom) || 8));
        }
        break;
      case 'zoom':
        if (data.dir === 'in') click($('zoom-in'));
        else if (data.dir === 'out') click($('zoom-out'));
        else click($('zoom-reset'));
        postState();
        break;
      case 'resetViewRotation':
        var stRot = getState();
        if (stRot) {
          stRot.viewRotation = 0;
          redraw();
          if (ev.source) ev.source.postMessage({ source: 'verse-engine', type: 'view-rotation', angle: 0, reset: true }, '*');
        }
        break;
      case 'api':
        if (data.method === 'click' && data.id) click($(data.id));
        var state = getState();
        if (data.method === 'addLayer') {
          click($('btn-add-layer'));
          invalidateSceneCaches();
          postState();
        } else if (data.method === 'setActiveLayer' && state) {
          if ((state.layers || []).some(function (layer) { return layer.id === data.id; })) {
            state.activeLayerId = data.id;
            postState();
            redraw();
          }
        } else if (data.method === 'toggleLayerVis' && state) {
          var visibleLayer = (state.layers || []).find(function (layer) { return layer.id === data.id; });
          if (visibleLayer) {
            visibleLayer.visible = visibleLayer.visible === false;
            invalidateSceneCaches();
            postState();
            redraw();
          }
        } else if (data.method === 'toggleLayerLock' && state) {
          var lockedLayer = (state.layers || []).find(function (layer) { return layer.id === data.id; });
          if (lockedLayer) {
            lockedLayer.locked = !lockedLayer.locked;
            postState();
            redraw();
          }
        } else if (data.method === 'moveLayer' && state) {
          var layerIndex = (state.layers || []).findIndex(function (layer) { return layer.id === data.id; });
          var nextIndex = layerIndex + Number(data.direction);
          if (layerIndex >= 0 && nextIndex >= 0 && nextIndex < state.layers.length) {
            var movedLayer = state.layers[layerIndex];
            state.layers[layerIndex] = state.layers[nextIndex];
            state.layers[nextIndex] = movedLayer;
            invalidateSceneCaches();
            postState();
            redraw();
          }
        } else if (data.method === 'setLayerOrder' && state) {
          var requestedOrder = Array.isArray(data.order) ? data.order : null;
          if (requestedOrder && requestedOrder.length) {
            var byId = {};
            (state.layers || []).forEach(function (layer) { byId[layer.id] = layer; });
            var nextLayers = [];
            requestedOrder.forEach(function (id) {
              if (byId[id]) { nextLayers.push(byId[id]); delete byId[id]; }
            });
            (state.layers || []).forEach(function (layer) {
              if (byId[layer.id]) { nextLayers.push(layer); delete byId[layer.id]; }
            });
            state.layers = nextLayers;
            (state.animFrames || []).forEach(function (frame) {
              if (!frame || !Array.isArray(frame.layers)) return;
              var frameById = {};
              frame.layers.forEach(function (layer) { frameById[layer.id] = layer; });
              var nextFrameLayers = [];
              requestedOrder.forEach(function (id) {
                if (frameById[id]) { nextFrameLayers.push(frameById[id]); delete frameById[id]; }
              });
              frame.layers.forEach(function (layer) {
                if (frameById[layer.id]) { nextFrameLayers.push(layer); delete frameById[layer.id]; }
              });
              frame.layers = nextFrameLayers;
            });
            layerThumbCache.sig = '';
            invalidateSceneCaches();
            postState();
            redraw();
          }
        } else if (data.method === 'moveLayer' && state) {
          // keep existing handler below; no-op duplicate guard
        } else if (data.method === 'renameLayer' && state) {
          var renamedLayer = (state.layers || []).find(function (layer) { return layer.id === data.id; });
          var nextName = typeof data.name === 'string' ? data.name.trim() : '';
          if (renamedLayer && nextName) {
            renamedLayer.name = nextName;
            (state.animFrames || []).forEach(function (frame) {
              (frame.layers || []).forEach(function (layer) {
                if (layer.id === data.id) layer.name = nextName;
              });
            });
            postState();
            redraw();
          }
        } else if (data.method === 'deleteLayer' && state) {
          if ((state.layers || []).length > 1) {
            var delIdx = state.layers.findIndex(function (layer) { return layer.id === data.id; });
            if (delIdx >= 0) {
              state.layers.splice(delIdx, 1);
              state.objects = (state.objects || []).filter(function (o) { return o && o.layerId !== data.id; });
              if (state.activeLayerId === data.id) {
                var fallback = state.layers[Math.max(0, delIdx - 1)] || state.layers[0];
                state.activeLayerId = fallback ? fallback.id : null;
              }
              layerThumbCache.sig = '';
              invalidateSceneCaches();
              postState();
              redraw();
            }
          }
        } else if (data.method === 'selectObject' && state) {
          var targetId = data.id;
          if (targetId) {
            if (!data.additive) state.selectedIds = new Set([targetId]);
            else {
              if (state.selectedIds.has(targetId)) state.selectedIds.delete(targetId);
              else state.selectedIds.add(targetId);
            }
            if (state.mode !== 'vector') click($('mode-vector-btn'));
            setTool('select');
            postState();
            redraw();
          }
        } else if (data.method === 'toggleObjectVis' && state) {
          (state.objects || []).forEach(function (o) {
            if (o && o.id === data.id) o.visible = (o.visible === false);
          });
          invalidateSceneCaches();
          postState();
          redraw();
        } else if (data.method === 'toggleLayer3D' && state) {
          var l3d = (state.layers || []).find(function (L) { return L.id === data.id; });
          if (l3d) {
            l3d.is3D = !l3d.is3D;
            if (l3d.is3D) {
              if (l3d.depthZ == null) l3d.depthZ = 0;
              if (l3d.rotateX == null) l3d.rotateX = 0;
              if (l3d.rotateY == null) l3d.rotateY = 0;
              if (l3d.perspective == null) l3d.perspective = 900;
            }
            invalidateSceneCaches();
            postState();
            redraw();
          }
        } else if (data.method === 'updateLayer3D' && state) {
          var ul3d = (state.layers || []).find(function (L) { return L.id === data.id; });
          if (ul3d && data.props) {
            ul3d.is3D = true;
            if (data.props.depthZ != null) ul3d.depthZ = Number(data.props.depthZ) || 0;
            if (data.props.rotateX != null) ul3d.rotateX = Number(data.props.rotateX) || 0;
            if (data.props.rotateY != null) ul3d.rotateY = Number(data.props.rotateY) || 0;
            if (data.props.perspective != null) ul3d.perspective = Math.max(200, Number(data.props.perspective) || 900);
            invalidateSceneCaches();
            postState();
            redraw();
          }
        }
        break;
      case 'updateSelectedProps':
        var stUpd = getState();
        if (stUpd && data.props && stUpd.selectedIds && stUpd.selectedIds.size) {
          (stUpd.objects || []).forEach(function (o) {
            if (!o || !stUpd.selectedIds.has(o.id)) return;
            Object.keys(data.props).forEach(function (k) {
              if (data.props[k] === undefined) return;
              if (k === 'fill' && !data.props[k]) delete o.fill;
              else o[k] = data.props[k];
            });
          });
          invalidateSceneCaches();
          redraw();
          postState();
        }
        break;
      case 'pathAction':
        if (typeof window.__VP_PATH_ACTION === 'function' && data.action) {
          window.__VP_PATH_ACTION(data.action);
          postState();
        }
        break;
      case 'project':
        if (data.action === 'save' && typeof window.__VP_SAVE_PROJECT === 'function') {
          window.__VP_SAVE_PROJECT();
        } else if (data.action === 'open-file' && data.buffer && typeof window.__VP_LOAD_PROJECT_BUFFER === 'function') {
          window.__VP_LOAD_PROJECT_BUFFER(data.buffer, data.name || 'project.vpc').then(function () {
            invalidateSceneCaches();
            postState();
            redraw();
          }).catch(function () {});
        } else if (data.action === 'restore-autosave' && typeof window.__VP_RESTORE_AUTOSAVE === 'function') {
          window.__VP_RESTORE_AUTOSAVE().then(function (ok) {
            if (ev.source) ev.source.postMessage({ source: 'verse-engine', type: 'autosave-restored', ok: !!ok }, '*');
            invalidateSceneCaches();
            postState();
            redraw();
          });
        } else if (data.action === 'autosave-now' && typeof window.__VP_AUTOSAVE_NOW === 'function') {
          window.__VP_AUTOSAVE_NOW();
        }
        break;
      case 'brushPreset':
        var presetMap = {
          'soft-round': 'airbrush',
          'hard-round': 'pen',
          'ink': 'ink',
          'pencil': 'pencil',
          'watercolor': 'watercolor',
          'charcoal': 'charcoal',
          'marker': 'marker',
          'spray': 'spray',
          'calligraphy': 'calligraphy',
          'crayon': 'crayon',
          'flat-wash': 'marker',
          'grain': 'spray'
        };
        var preset = presetMap[data.preset] || data.preset;
        if (window.__VP_BRUSH_STORE && data.preset) {
          try { window.__VP_BRUSH_STORE.applyToState(preset); } catch (e) {}
        } else if (getState() && data.preset) {
          var stPreset = getState();
          stPreset.paintPreset = preset;
          stPreset.brushId = preset;
        }
        redraw();
        postState();
        break;
      case 'brushConfig':
        var stBc = getState();
        if (stBc && data.config && typeof data.config === 'object') {
          stBc.brushConfig = Object.assign({}, stBc.brushConfig || {}, data.config);
          if (data.config.opacity != null) stBc.opacity = Math.max(0.01, Math.min(1, Number(data.config.opacity)));
          if (data.config.hardness != null) stBc.hardness = Math.max(0, Math.min(1, Number(data.config.hardness)));
          if (data.config.stabilize != null) stBc.stabilize = Math.max(0, Math.min(100, Number(data.config.stabilize)));
          if (data.config.size != null) setBrushSize(data.config.size);
          if (data.config.preset) stBc.paintPreset = data.config.preset;
          redraw();
          postState();
        }
        break;
      case 'brush':
        if (!window.__VP_BRUSH_STORE) break;
        if (data.action === 'import' && data.brush) {
          try {
            var imported = window.__VP_BRUSH_STORE.importVPBData(data.brush, true);
            if (ev.source) ev.source.postMessage({ source: 'verse-engine', type: 'brush-imported', name: imported && imported.name }, '*');
          } catch (err) {
            if (ev.source) ev.source.postMessage({ source: 'verse-engine', type: 'brush-error', message: err.message }, '*');
          }
        } else if (data.action === 'export') {
          try {
            var payload = window.__VP_BRUSH_STORE.exportPayload(data.id);
            if (ev.source) ev.source.postMessage({ source: 'verse-engine', type: 'brush-export', payload: payload }, '*');
          } catch (err) {}
        } else if (data.action === 'apply' && data.id) {
          window.__VP_BRUSH_STORE.applyToState(data.id);
        }
        break;
      case 'settings':
        if (data.autosave != null && typeof window.__VP_SET_AUTOSAVE === 'function') {
          window.__VP_SET_AUTOSAVE(!!data.autosave);
        }
        var stSet = getState();
        if (stSet) {
          if (data.resetDefaults) {
            var rBtn = $('btn-reset-defaults');
            if (rBtn) rBtn.click();
          }
          if (data.canvasBg != null) {
            stSet.canvasBg = data.canvasBg;
            document.querySelectorAll('.bg-btn').forEach(function (b) {
              b.classList.toggle('active', b.dataset.bg === data.canvasBg);
            });
          }
          if (data.gridMode != null) stSet.gridMode = data.gridMode;
          if (data.gridSnap != null) {
            stSet.gridSnap = !!data.gridSnap;
            var gsEl = $('grid-snap-toggle');
            if (gsEl) gsEl.checked = stSet.gridSnap;
          }
          if (data.gridSize != null) {
            stSet.gridSize = Math.max(4, Math.min(200, Number(data.gridSize) || 40));
            var gslEl = $('grid-size-slider');
            if (gslEl) gslEl.value = String(stSet.gridSize);
          }
          if (data.pixelGrid != null) {
            stSet.pixelGrid = !!data.pixelGrid;
            var pgEl = $('pixel-grid-toggle');
            if (pgEl) pgEl.checked = stSet.pixelGrid;
          }
          if (data.pixelSnap != null) {
            stSet.pixelSnap = !!data.pixelSnap;
            var psEl = $('pixel-snap-toggle');
            if (psEl) psEl.checked = stSet.pixelSnap;
          }
          if (data.pressureEnabled != null) {
            stSet.pressureEnabled = !!data.pressureEnabled;
            ['pressure-toggle', 'pressure-toggle-left'].forEach(function (id) {
              var el = $(id);
              if (el) el.checked = stSet.pressureEnabled;
            });
          }
          if (data.pressureMin != null) {
            stSet.pressureMin = Math.max(0.02, Math.min(1, Number(data.pressureMin)));
            var pmEl = $('pressure-min-slider');
            if (pmEl) pmEl.value = String(Math.round(stSet.pressureMin * 100));
          }
          if (data.pressureCurve != null) {
            stSet.pressureCurve = Math.max(0.3, Math.min(3, Number(data.pressureCurve) || 1));
          }
          if (data.stabilize != null) {
            stSet.stabilize = Math.max(0, Math.min(100, Number(data.stabilize) || 0));
          }
          if (data.quickSwapEnabled != null) {
            stSet.quickSwapEnabled = !!data.quickSwapEnabled;
            var qsEl = $('quickswap-toggle');
            if (qsEl) qsEl.checked = stSet.quickSwapEnabled;
          }
          if (data.quickSwapTool != null) {
            stSet.quickSwapTool = String(data.quickSwapTool);
            var qstEl = $('quickswap-tool');
            if (qstEl) qstEl.value = stSet.quickSwapTool;
          }
          if (data.maxHistory != null) {
            stSet.maxHistory = Math.max(10, Math.min(200, Number(data.maxHistory) || 80));
          }
          if (data.wheelSensitivity != null) {
            stSet.wheelSensitivity = Math.max(0.2, Math.min(3, Number(data.wheelSensitivity) || 1));
          }
          if (data.viewRotateEnabled != null) {
            stSet.viewRotateEnabled = !!data.viewRotateEnabled;
          }
          if (data.viewRotateInvert != null) {
            stSet.viewRotateInvert = !!data.viewRotateInvert;
          }
          if (data.viewRotateStep != null) {
            stSet.viewRotateStep = Math.max(1, Math.min(45, Number(data.viewRotateStep) || 5));
          }
          if (data.viewRotatePivot != null) {
            stSet.viewRotatePivot = data.viewRotatePivot === 'center' ? 'center' : 'cursor';
          }
          invalidateSceneCaches();
          redraw();
          postState();
        }
        break;
      case 'ping':
        postState();
        if (ev.source) ev.source.postMessage({ source: 'verse-engine', type: 'pong', ready: true }, '*');
        break;
    }
  });

  function boot() {
    hideChrome();
    ensureBoardAndStart();
    enablePressure();
    installGestures();
    installWheel();
    setTimeout(hideChrome, 600);
    setTimeout(function () {
      hideChrome();
      enablePressure();
      installGestures();
      installWheel();
      setTool('brush');
      centerBoard();
      postState();
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ source: 'verse-engine', type: 'ready' }, '*');
      }
    }, 1200);
    setInterval(postState, 2000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 400); });
  } else {
    setTimeout(boot, 400);
  }
})();
