/**
 * VerseCore.Renderer — Single unified frame evaluation & compositing pipeline
 */
(function (global) {
  'use strict';

  var _onionCanvas = null;

  function ensureOnionCanvas(w, h) {
    if (!_onionCanvas) _onionCanvas = document.createElement('canvas');
    if (_onionCanvas.width !== w || _onionCanvas.height !== h) {
      _onionCanvas.width = w;
      _onionCanvas.height = h;
    }
    return _onionCanvas;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    var rr = Math.min(Math.abs(w) / 2, Math.abs(h) / 2, r || 0);
    var rx = w >= 0 ? x : x + w;
    var ry = h >= 0 ? y : y + h;
    var rw = Math.abs(w), rh = Math.abs(h);
    ctx.beginPath();
    ctx.moveTo(rx + rr, ry);
    ctx.arcTo(rx + rw, ry, rx + rw, ry + rh, rr);
    ctx.arcTo(rx + rw, ry + rh, rx, ry + rh, rr);
    ctx.arcTo(rx, ry + rh, rx, ry, rr);
    ctx.arcTo(rx, ry, rx + rw, ry, rr);
    ctx.closePath();
  }

  function drawObject(ctx, obj, tr, opts) {
    ctx.save();
    ctx.globalAlpha *= Math.max(0, Math.min(1, tr.opacity != null ? tr.opacity : 1));
    ctx.translate(tr.x, tr.y);
    ctx.rotate((tr.rotation || 0) * Math.PI / 180);
    ctx.scale(tr.scaleX != null ? tr.scaleX : 1, tr.scaleY != null ? tr.scaleY : 1);

    if (obj.image) {
      var w = obj.w || obj.image.width || 120;
      var h = obj.h || obj.image.height || 80;
      ctx.drawImage(obj.image, -w / 2, -h / 2, w, h);
    } else if (obj.type === 'path' && Array.isArray(obj.points) && obj.points.length) {
      ctx.strokeStyle = obj.color || '#171717';
      ctx.lineWidth = obj.strokeWidth || 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      obj.points.forEach(function (pt, idx) {
        var px = pt.x - (obj.x || 0);
        var py = pt.y - (obj.y || 0);
        if (idx) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      });
      if (obj.closed) ctx.closePath();
      if (obj.fill) { ctx.fillStyle = obj.fill; ctx.fill(); }
      ctx.stroke();
    } else if (obj.type === 'circle') {
      var rx = Math.max(1, Math.abs(obj.w || 100) / 2);
      var ry = Math.max(1, Math.abs(obj.h || obj.w || 100) / 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = obj.fill || obj.color || '#3b82f6';
      ctx.fill();
      if (obj.strokeWidth) {
        ctx.strokeStyle = obj.color || '#171717';
        ctx.lineWidth = obj.strokeWidth;
        ctx.stroke();
      }
    } else if (obj.type === 'text') {
      ctx.fillStyle = obj.color || '#171717';
      ctx.font = (obj.fontWeight || '500') + ' ' + (obj.fontSize || 24) + 'px ' + (obj.fontFamily || 'Inter, sans-serif');
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(obj.text || 'Text', 0, 0);
    } else {
      var rw = obj.w || 120;
      var rh = obj.h || 80;
      ctx.fillStyle = obj.fill || obj.color || '#3b82f6';
      roundRectPath(ctx, -rw / 2, -rh / 2, rw, rh, obj.cornerRadius != null ? obj.cornerRadius : 12);
      ctx.fill();
      if (obj.strokeWidth && obj.fill !== obj.color) {
        ctx.strokeStyle = obj.color || '#171717';
        ctx.lineWidth = obj.strokeWidth;
        ctx.stroke();
      }
    }

    if (opts && opts.showSelection && opts.selectedObjectId && obj.id === opts.selectedObjectId) {
      var sw = obj.w || 120;
      var sh = obj.h || 80;
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 2 / Math.max(0.1, Math.abs(tr.scaleX || 1));
      ctx.strokeRect(-sw / 2 - 4, -sh / 2 - 4, sw + 8, sh + 8);
    }
    ctx.restore();
  }

  function resolveCelAt(project, layerId, frame, holdCel) {
    var Project = global.VerseCore.Project;
    var cel = Project.getCel(project, layerId, frame, false);
    if (cel || !holdCel) return cel;
    var frames = Project.listCelFrames(project, layerId);
    for (var i = frames.length - 1; i >= 0; i--) {
      if (frames[i] <= frame) return Project.getCel(project, layerId, frames[i], false);
    }
    return null;
  }

  function renderFrame(project, frame, targetCanvas, opts) {
    if (!project || !targetCanvas) return;
    opts = opts || {};
    var Timeline = global.VerseCore.Timeline;
    var Project = global.VerseCore.Project;
    var w = project.width || 1920;
    var h = project.height || 1080;
    if (targetCanvas.width !== w || targetCanvas.height !== h) {
      targetCanvas.width = w;
      targetCanvas.height = h;
    }
    var ctx = targetCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    if (opts.background !== false) {
      ctx.fillStyle = project.canvasBg || '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }

    // Onion skin pass using single reusable offscreen canvas
    if (opts.onion) {
      var oc = ensureOnionCanvas(w, h);
      var octx = oc.getContext('2d');
      var before = Math.max(0, opts.onionBefore || 0);
      var after = Math.max(0, opts.onionAfter || 0);

      var drawTinted = function (cel, tint, alpha) {
        if (!cel || !cel.canvas) return;
        octx.clearRect(0, 0, w, h);
        octx.globalCompositeOperation = 'source-over';
        octx.drawImage(cel.canvas, 0, 0);
        octx.globalCompositeOperation = 'source-atop';
        octx.fillStyle = tint;
        octx.fillRect(0, 0, w, h);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.drawImage(oc, 0, 0);
        ctx.restore();
      };

      (project.layers || []).forEach(function (layer) {
        if (!layer.visible || (layer.type !== 'cel' && layer.type !== 'raster')) return;
        for (var d = before; d >= 1; d--) {
          var bf = frame - d;
          if (bf < 0) continue;
          drawTinted(Project.getCel(project, layer.id, bf, false), 'rgba(239,68,68,0.45)', 0.24 * (1 - (d - 1) / Math.max(1, before)));
        }
        for (var d2 = 1; d2 <= after; d2++) {
          var af = frame + d2;
          if (af >= project.duration) continue;
          drawTinted(Project.getCel(project, layer.id, af, false), 'rgba(34,197,94,0.45)', 0.2 * (1 - (d2 - 1) / Math.max(1, after)));
        }
      });
    }

    // Layer compositing pass
    var holdCel = opts.holdCel !== false;
    (project.layers || []).forEach(function (layer) {
      if (!layer.visible) return;
      ctx.save();
      ctx.globalAlpha = layer.opacity != null ? layer.opacity : 1;
      ctx.globalCompositeOperation = layer.blendMode || 'source-over';

      var cel = resolveCelAt(project, layer.id, frame, holdCel);
      if (cel && cel.canvas) {
        ctx.drawImage(cel.canvas, 0, 0);
      }

      (project.objects || []).forEach(function (obj) {
        if (obj.layerId !== layer.id) return;
        var tr = Timeline.evalObject(obj, frame);
        drawObject(ctx, obj, tr, opts);
      });

      ctx.restore();
    });
  }

  global.VerseCore = global.VerseCore || {};
  global.VerseCore.Renderer = {
    renderFrame: renderFrame,
    drawObject: drawObject
  };
})(window);
