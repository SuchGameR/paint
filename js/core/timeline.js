/**
 * VerseCore.Timeline — Keyframe interpolation, multi-key editing, clipboard & precision player
 */
(function (global) {
  'use strict';

  var EASING = {
    hold: function () { return 0; },
    linear: function (t) { return t; },
    easeIn: function (t) { return t * t; },
    easeOut: function (t) { return t * (2 - t); },
    easeInOut: function (t) { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; },
    cubicIn: function (t) { return t * t * t; },
    cubicOut: function (t) { return (--t) * t * t + 1; },
    cubicInOut: function (t) { return t < 0.5 ? 4 * t * t * t : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1; }
  };

  function cubicBezierY(t, x1, y1, x2, y2) {
    // Solve X(u) = t using Newton-Raphson then evaluate Y(u)
    var cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    var cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    var u = t;
    for (var i = 0; i < 6; i++) {
      var x = ((ax * u + bx) * u + cx) * u - t;
      if (Math.abs(x) < 1e-4) break;
      var dx = (3 * ax * u + 2 * bx) * u + cx;
      if (Math.abs(dx) < 1e-5) break;
      u -= x / dx;
    }
    u = Math.max(0, Math.min(1, u));
    return ((ay * u + by) * u + cy) * u;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function sortKeys(keys) {
    keys.sort(function (a, b) { return a.f - b.f; });
    return keys;
  }

  function sample(keys, frame, fallback) {
    if (!keys || !keys.length) return fallback;
    if (keys.length === 1) return keys[0].v;
    if (frame <= keys[0].f) return keys[0].v;
    if (frame >= keys[keys.length - 1].f) return keys[keys.length - 1].v;

    // Binary search for segment [lo, lo + 1]
    var lo = 0;
    var hi = keys.length - 1;
    while (lo + 1 < hi) {
      var mid = (lo + hi) >> 1;
      if (keys[mid].f <= frame) lo = mid;
      else hi = mid;
    }
    var a = keys[lo];
    var b = keys[lo + 1];
    if (frame === a.f) return a.v;
    if (frame === b.f) return b.v;
    var t = (frame - a.f) / Math.max(1, b.f - a.f);

    if (a.outHandle || b.inHandle) {
      var x1 = a.outHandle ? Math.max(0, Math.min(1, a.outHandle.x)) : 0.42;
      var y1 = a.outHandle ? a.outHandle.y : 0;
      var x2 = b.inHandle ? Math.max(0, Math.min(1, b.inHandle.x)) : 0.58;
      var y2 = b.inHandle ? b.inHandle.y : 1;
      return lerp(a.v, b.v, cubicBezierY(t, x1, y1, x2, y2));
    }

    var ease = EASING[a.easing || 'easeOut'] || EASING.linear;
    return lerp(a.v, b.v, ease(t));
  }

  function evalObject(obj, frame) {
    var keys = obj.keys || {};
    var baseScaleX = obj.scaleX != null ? obj.scaleX : (obj.scale != null ? obj.scale : 1);
    var baseScaleY = obj.scaleY != null ? obj.scaleY : (obj.scale != null ? obj.scale : 1);
    return {
      x: sample(keys.x, frame, obj.x || 0),
      y: sample(keys.y, frame, obj.y || 0),
      rotation: sample(keys.rotation, frame, obj.rotation || 0),
      scaleX: sample(keys.scaleX || keys.scale, frame, baseScaleX),
      scaleY: sample(keys.scaleY || keys.scale, frame, baseScaleY),
      opacity: sample(keys.opacity, frame, obj.opacity != null ? obj.opacity : 1)
    };
  }

  function upsertKey(obj, prop, frame, value, easing, handles) {
    if (!obj) return null;
    if (!obj.keys) obj.keys = {};
    if (!Array.isArray(obj.keys[prop])) obj.keys[prop] = [];
    var f = Math.max(0, Math.round(Number(frame) || 0));
    var arr = obj.keys[prop];
    var existing = arr.find(function (k) { return k.f === f; });
    if (existing) {
      existing.v = value;
      if (easing) existing.easing = easing;
      if (handles && handles.inHandle) existing.inHandle = handles.inHandle;
      if (handles && handles.outHandle) existing.outHandle = handles.outHandle;
      return existing;
    }
    var item = { f: f, v: value, easing: easing || 'easeOut' };
    if (handles && handles.inHandle) item.inHandle = handles.inHandle;
    if (handles && handles.outHandle) item.outHandle = handles.outHandle;
    arr.push(item);
    sortKeys(arr);
    return item;
  }

  function removeKeys(obj, frameSet, prop) {
    if (!obj || !obj.keys) return;
    var props = prop ? [prop] : Object.keys(obj.keys);
    props.forEach(function (p) {
      if (!Array.isArray(obj.keys[p])) return;
      obj.keys[p] = obj.keys[p].filter(function (k) { return !frameSet.has(k.f); });
    });
  }

  /**
   * Shift selected keys by deltaFrame.
   * selections: Array<{ obj, prop?, frames: Set<number> }>
   */
  function shiftKeys(selections, deltaFrame, policy) {
    policy = policy || 'overwrite'; // 'overwrite' | 'skip'
    var delta = Math.round(Number(deltaFrame) || 0);
    if (!delta) return;
    selections.forEach(function (sel) {
      var obj = sel.obj;
      if (!obj || !obj.keys) return;
      var props = sel.prop ? [sel.prop] : Object.keys(obj.keys);
      props.forEach(function (p) {
        var arr = obj.keys[p];
        if (!Array.isArray(arr) || !arr.length) return;
        var moving = [];
        var staying = [];
        arr.forEach(function (k) {
          if (sel.frames.has(k.f)) moving.push(Object.assign({}, k, { f: Math.max(0, k.f + delta) }));
          else staying.push(k);
        });
        moving.forEach(function (mk) {
          var idx = staying.findIndex(function (sk) { return sk.f === mk.f; });
          if (idx >= 0) {
            if (policy === 'overwrite') staying[idx] = mk;
          } else {
            staying.push(mk);
          }
        });
        obj.keys[p] = sortKeys(staying);
      });
    });
  }

  function copyKeys(selections) {
    var minF = Infinity;
    var items = [];
    selections.forEach(function (sel) {
      var obj = sel.obj;
      if (!obj || !obj.keys) return;
      var props = sel.prop ? [sel.prop] : Object.keys(obj.keys);
      props.forEach(function (p) {
        (obj.keys[p] || []).forEach(function (k) {
          if (sel.frames.has(k.f)) {
            if (k.f < minF) minF = k.f;
            items.push({ objId: obj.id, prop: p, relFrame: k.f, key: JSON.parse(JSON.stringify(k)) });
          }
        });
      });
    });
    if (!items.length) return null;
    items.forEach(function (it) { it.relFrame -= minF; });
    return { items: items };
  }

  function pasteKeys(objects, clipboard, targetFrame, fallbackObjId) {
    if (!clipboard || !Array.isArray(clipboard.items)) return 0;
    var base = Math.max(0, Math.round(Number(targetFrame) || 0));
    var count = 0;
    clipboard.items.forEach(function (it) {
      var obj = objects.find(function (o) { return o.id === it.objId; }) ||
                (fallbackObjId ? objects.find(function (o) { return o.id === fallbackObjId; }) : null);
      if (!obj) return;
      upsertKey(obj, it.prop, base + it.relFrame, it.key.v, it.key.easing, {
        inHandle: it.key.inHandle,
        outHandle: it.key.outHandle
      });
      count++;
    });
    return count;
  }

  function createPlayer(opts) {
    opts = opts || {};
    var playing = false;
    var rafId = null;
    var lastTime = 0;
    var accum = 0;
    var currentFrame = 0;

    function step(now) {
      if (!playing) return;
      var fps = Math.max(1, Number(opts.getFps ? opts.getFps() : 24));
      var dur = Math.max(1, Number(opts.getDuration ? opts.getDuration() : 48));
      var stepMs = 1000 / fps;
      accum += Math.min(250, Math.max(0, now - lastTime));
      lastTime = now;
      var changed = false;
      while (accum >= stepMs) {
        accum -= stepMs;
        currentFrame++;
        if (currentFrame >= dur) {
          if (opts.getLoop && !opts.getLoop()) {
            currentFrame = dur - 1;
            stop();
            if (opts.onFrame) opts.onFrame(currentFrame);
            return;
          }
          currentFrame = 0;
        }
        changed = true;
      }
      if (changed && opts.onFrame) opts.onFrame(currentFrame);
      rafId = requestAnimationFrame(step);
    }

    function play(startFrame) {
      if (playing) return;
      currentFrame = Math.max(0, Math.round(startFrame || 0));
      playing = true;
      lastTime = performance.now();
      accum = 0;
      if (opts.onStateChange) opts.onStateChange(true);
      rafId = requestAnimationFrame(step);
    }

    function stop() {
      if (!playing) return;
      playing = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (opts.onStateChange) opts.onStateChange(false);
    }

    return {
      play: play,
      stop: stop,
      isPlaying: function () { return playing; },
      setCurrentFrame: function (f) { currentFrame = Math.max(0, Math.round(f || 0)); }
    };
  }

  global.VerseCore = global.VerseCore || {};
  global.VerseCore.Timeline = {
    EASING: EASING,
    sample: sample,
    evalObject: evalObject,
    upsertKey: upsertKey,
    removeKeys: removeKeys,
    shiftKeys: shiftKeys,
    copyKeys: copyKeys,
    pasteKeys: pasteKeys,
    createPlayer: createPlayer
  };
})(window);
