/**
 * VerseCore.BrushEngine — Pure 2D canvas brush engine shared across draw & motion
 */
(function (global) {
  'use strict';

  var PRESETS = {
    pen: { name: 'ペン', sizeScale: 1, hardness: 1, spacing: 0.12, flow: 1, opacity: 1, jitter: 0, scatter: 0, pressureSize: 1 },
    'hard-round': { name: 'くっきり丸筆', sizeScale: 1, hardness: 1, spacing: 0.12, flow: 1, opacity: 1, jitter: 0, scatter: 0, pressureSize: 1 },
    'soft-round': { name: 'やわらか丸筆', sizeScale: 1.4, hardness: 0.25, spacing: 0.15, flow: 0.65, opacity: 1, jitter: 0, scatter: 0, pressureSize: 1 },
    ink: { name: 'インクペン', sizeScale: 1, hardness: 1, spacing: 0.1, flow: 1, opacity: 1, jitter: 0, scatter: 0, pressureSize: 1.25 },
    pencil: { name: '鉛筆', sizeScale: 0.75, hardness: 0.55, spacing: 0.22, flow: 0.55, opacity: 0.9, jitter: 0.08, scatter: 0.05, pressureSize: 0.85 },
    charcoal: { name: '木炭', sizeScale: 1.2, hardness: 0.25, spacing: 0.28, flow: 0.42, opacity: 0.85, jitter: 0.2, scatter: 0.35, pressureSize: 1 },
    crayon: { name: 'クレヨン', sizeScale: 1.1, hardness: 0.45, spacing: 0.26, flow: 0.55, opacity: 0.9, jitter: 0.16, scatter: 0.2, pressureSize: 0.9 },
    marker: { name: 'マーカー', sizeScale: 1.5, hardness: 0.85, spacing: 0.1, flow: 0.85, opacity: 0.9, jitter: 0, scatter: 0, pressureSize: 0.4 },
    highlighter: { name: '蛍光ペン', sizeScale: 2, hardness: 0.9, spacing: 0.1, flow: 0.5, opacity: 0.38, jitter: 0, scatter: 0, pressureSize: 0.2 },
    watercolor: { name: '水彩', sizeScale: 1.6, hardness: 0.15, spacing: 0.26, flow: 0.2, opacity: 0.75, jitter: 0.05, scatter: 0.15, pressureSize: 1 },
    airbrush: { name: 'エアブラシ', sizeScale: 2.1, hardness: 0.08, spacing: 0.18, flow: 0.16, opacity: 0.8, jitter: 0, scatter: 0, pressureSize: 1 },
    spray: { name: 'スプレー', sizeScale: 2.3, hardness: 0.2, spacing: 0.24, flow: 0.25, opacity: 0.85, jitter: 0.1, scatter: 0.75, pressureSize: 0.8 },
    calligraphy: { name: 'カリグラフィ', sizeScale: 1.2, hardness: 1, spacing: 0.08, flow: 1, opacity: 1, jitter: 0, scatter: 0, pressureSize: 1.4 },
    pixel: { name: 'ピクセル', sizeScale: 1, hardness: 1, spacing: 0.8, flow: 1, opacity: 1, jitter: 0, scatter: 0, pressureSize: 0, pixel: true },
    'flat-wash': { name: '平筆', sizeScale: 1.5, hardness: 0.8, spacing: 0.12, flow: 0.8, opacity: 0.9, jitter: 0, scatter: 0, pressureSize: 0.5 },
    grain: { name: '粒子ブラシ', sizeScale: 1.6, hardness: 0.35, spacing: 0.24, flow: 0.35, opacity: 0.85, jitter: 0.15, scatter: 0.45, pressureSize: 0.9 }
  };

  function getPreset(id) {
    return PRESETS[id] || PRESETS.pen;
  }

  function hexToRgba(hex, alpha) {
    if (!hex || hex[0] !== '#') return 'rgba(23,23,23,' + alpha + ')';
    var h = hex.length === 4
      ? ('#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3])
      : hex;
    var r = parseInt(h.slice(1, 3), 16) || 0;
    var g = parseInt(h.slice(3, 5), 16) || 0;
    var b = parseInt(h.slice(5, 7), 16) || 0;
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function stamp(ctx, x, y, opts) {
    var preset = getPreset(opts.preset);
    var size = Math.max(1, (opts.size || 8) * (preset.sizeScale || 1));
    var pressure = opts.pressure != null ? Math.max(0.15, Math.min(1.5, opts.pressure)) : 1;
    var pScale = 1 + (pressure - 1) * (preset.pressureSize != null ? preset.pressureSize : 1);
    var d = Math.max(1, size * pScale);
    var r = d / 2;
    var hardness = opts.hardness != null ? Math.max(0, Math.min(1, opts.hardness)) : (preset.hardness != null ? preset.hardness : 1);
    var opacity = (opts.opacity != null ? opts.opacity : 1) * (preset.opacity != null ? preset.opacity : 1) * (preset.flow != null ? preset.flow : 1);
    var color = opts.color || '#171717';

    var jx = preset.jitter ? (Math.random() - 0.5) * d * preset.jitter : 0;
    var jy = preset.jitter ? (Math.random() - 0.5) * d * preset.jitter : 0;
    var sx = preset.scatter ? (Math.random() - 0.5) * d * 1.8 * preset.scatter : 0;
    var sy = preset.scatter ? (Math.random() - 0.5) * d * 1.8 * preset.scatter : 0;
    var px = x + jx + sx;
    var py = y + jy + sy;

    ctx.save();
    ctx.globalCompositeOperation = opts.erase ? 'destination-out' : 'source-over';
    ctx.globalAlpha = Math.max(0.01, Math.min(1, opacity));

    if (preset.pixel) {
      var ps = Math.max(1, Math.round(d));
      ctx.fillStyle = opts.erase ? '#000' : color;
      ctx.fillRect(Math.round(px - ps / 2), Math.round(py - ps / 2), ps, ps);
      ctx.restore();
      return;
    }

    if (hardness >= 0.92 || r < 1.5) {
      ctx.fillStyle = opts.erase ? '#000' : color;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      var grad = ctx.createRadialGradient(px, py, r * hardness * 0.85, px, py, r);
      var cSolid = opts.erase ? 'rgba(0,0,0,1)' : hexToRgba(color, 1);
      var cFade = opts.erase ? 'rgba(0,0,0,0)' : hexToRgba(color, 0);
      grad.addColorStop(0, cSolid);
      grad.addColorStop(1, cFade);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function strokeSegment(ctx, p0, p1, opts) {
    var preset = getPreset(opts.preset);
    var size = Math.max(1, (opts.size || 8) * (preset.sizeScale || 1));
    var spacingPx = Math.max(0.75, size * (preset.spacing != null ? preset.spacing : 0.15));
    var dx = p1.x - p0.x;
    var dy = p1.y - p0.y;
    var dist = Math.hypot(dx, dy);
    var steps = Math.max(1, Math.ceil(dist / spacingPx));
    var pStart = p0.p != null ? p0.p : 1;
    var pEnd = p1.p != null ? p1.p : pStart;

    for (var i = 0; i <= steps; i++) {
      var t = steps === 0 ? 1 : i / steps;
      stamp(ctx, p0.x + dx * t, p0.y + dy * t, Object.assign({}, opts, {
        pressure: pStart + (pEnd - pStart) * t
      }));
    }
  }

  function strokePath(ctx, points, opts) {
    if (!points || !points.length) return;
    if (points.length === 1) {
      stamp(ctx, points[0].x, points[0].y, Object.assign({}, opts, { pressure: points[0].p != null ? points[0].p : 1 }));
      return;
    }
    for (var i = 1; i < points.length; i++) {
      strokeSegment(ctx, points[i - 1], points[i], opts);
    }
  }

  global.VerseCore = global.VerseCore || {};
  global.VerseCore.BrushEngine = {
    PRESETS: PRESETS,
    getPreset: getPreset,
    stamp: stamp,
    strokeSegment: strokeSegment,
    strokePath: strokePath
  };
})(window);
