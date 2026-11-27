/**
 * VerseCore.Project — Unified Document Model, .vpaint (.zip) serialization & IndexedDB persistence
 */
(function (global) {
  'use strict';

  var VERSION = 1;
  var DB_NAME = 'versepaint-core-db';
  var DB_STORE = 'projects';
  var PROPS = ['x', 'y', 'rotation', 'scaleX', 'scaleY', 'opacity'];

  function uid(prefix) {
    return (prefix || 'id') + '-' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  }

  function normalizeKeys(rawKeys) {
    var out = {};
    PROPS.forEach(function (p) {
      var arr = rawKeys && Array.isArray(rawKeys[p]) ? rawKeys[p] : [];
      out[p] = arr.map(function (k) {
        return {
          f: Math.max(0, Math.round(Number(k.f) || 0)),
          v: Number(k.v) || 0,
          easing: k.easing || 'easeOut',
          inHandle: k.inHandle ? { x: Number(k.inHandle.x) || 0, y: Number(k.inHandle.y) || 0 } : undefined,
          outHandle: k.outHandle ? { x: Number(k.outHandle.x) || 0, y: Number(k.outHandle.y) || 0 } : undefined
        };
      }).sort(function (a, b) { return a.f - b.f; });
    });
    return out;
  }

  function createObject(opts) {
    opts = opts || {};
    var sx = opts.scaleX != null ? Number(opts.scaleX) : (opts.scale != null ? Number(opts.scale) : 1);
    var sy = opts.scaleY != null ? Number(opts.scaleY) : (opts.scale != null ? Number(opts.scale) : 1);
    return Object.assign({}, opts, {
      id: opts.id || uid('obj'),
      layerId: opts.layerId || 'layer-1',
      type: opts.type || 'rect',
      name: opts.name || opts.type || 'Object',
      x: Number(opts.x) || 0,
      y: Number(opts.y) || 0,
      rotation: Number(opts.rotation) || 0,
      scaleX: sx,
      scaleY: sy,
      opacity: opts.opacity != null ? Number(opts.opacity) : 1,
      keys: normalizeKeys(opts.keys)
    });
  }

  function createLayer(opts) {
    opts = opts || {};
    return {
      id: opts.id || uid('layer'),
      name: opts.name || 'Layer',
      type: opts.type || 'cel', // 'raster' | 'vector' | 'cel' | 'group'
      visible: opts.visible !== false,
      locked: !!opts.locked,
      opacity: opts.opacity != null ? Number(opts.opacity) : 1,
      blendMode: opts.blendMode || 'source-over',
      parentId: opts.parentId || null,
      order: opts.order != null ? opts.order : 0
    };
  }

  function createProject(opts) {
    opts = opts || {};
    var p = {
      id: opts.id || uid('proj'),
      name: opts.name || 'Untitled',
      version: VERSION,
      width: Math.max(64, Number(opts.width) || 1920),
      height: Math.max(64, Number(opts.height) || 1080),
      fps: Math.max(1, Math.min(120, Number(opts.fps) || 24)),
      duration: Math.max(1, Math.min(3600, Number(opts.duration) || 48)),
      canvasBg: opts.canvasBg || '#ffffff',
      infiniteCanvas: !!opts.infiniteCanvas,
      layers: Array.isArray(opts.layers) ? opts.layers.map(createLayer) : [],
      objects: Array.isArray(opts.objects) ? opts.objects.map(createObject) : [],
      cels: opts.cels instanceof Map ? opts.cels : new Map(),
      brushes: Array.isArray(opts.brushes) ? opts.brushes : [],
      palettes: Array.isArray(opts.palettes) ? opts.palettes : [],
      settings: opts.settings || {},
      history: []
    };
    if (!p.layers.length) {
      p.layers.push(createLayer({ id: 'layer-cel-1', name: 'セル 1', type: 'cel', order: 0 }));
    }
    return p;
  }

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, w);
    c.height = Math.max(1, h);
    return c;
  }

  function getCel(project, layerId, frame, create) {
    if (!project || !layerId) return null;
    if (!(project.cels instanceof Map)) project.cels = new Map();
    var layerMap = project.cels.get(layerId);
    if (!layerMap) {
      if (!create) return null;
      layerMap = new Map();
      project.cels.set(layerId, layerMap);
    }
    var f = Math.max(0, Math.round(Number(frame) || 0));
    var cel = layerMap.get(f);
    if (!cel && create) {
      cel = {
        canvas: makeCanvas(project.width, project.height),
        width: project.width,
        height: project.height,
        dirty: false
      };
      layerMap.set(f, cel);
    }
    return cel || null;
  }

  function listCelFrames(project, layerId) {
    if (!project || !(project.cels instanceof Map)) return [];
    var layerMap = project.cels.get(layerId);
    if (!layerMap) return [];
    return Array.from(layerMap.keys()).sort(function (a, b) { return a - b; });
  }

  function cloneCanvas(src, w, h) {
    var c = makeCanvas(w || src.width, h || src.height);
    if (src) c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }

  /**
   * Convert legacy draw state (from main.js) into a unified Project.
   */
  function syncFromDrawState(drawState, existingProject) {
    drawState = drawState || {};
    var w = Math.max(64, Number(drawState.canvasWidth) || (existingProject && existingProject.width) || 1920);
    var h = Math.max(64, Number(drawState.canvasHeight) || (existingProject && existingProject.height) || 1080);
    var proj = createProject({
      id: existingProject ? existingProject.id : undefined,
      name: (existingProject && existingProject.name) || 'VersePaint Project',
      width: w,
      height: h,
      fps: Number(drawState.animFps) || (existingProject && existingProject.fps) || 24,
      duration: (existingProject && existingProject.duration) || 48,
      canvasBg: drawState.canvasBg || '#ffffff',
      infiniteCanvas: !!drawState.infiniteCanvas,
      brushes: Array.isArray(drawState.customBrushes) ? drawState.customBrushes : [],
      palettes: Array.isArray(drawState.customPalettes) ? drawState.customPalettes : [],
      layers: (drawState.layers || []).map(function (L, idx) {
        return createLayer({
          id: L.id,
          name: L.name || ('Layer ' + (idx + 1)),
          type: L.type || 'vector',
          visible: L.visible !== false,
          locked: !!L.locked,
          opacity: L.opacity != null ? L.opacity : 1,
          blendMode: L.blendMode || 'source-over',
          order: idx
        });
      }),
      objects: (drawState.objects || []).map(function (o) {
        return createObject(o);
      })
    });

    // If raster paintChunks exist, flatten into a cel on the active layer (or dedicated raster layer)
    if (drawState.paintChunks instanceof Map && drawState.paintChunks.size > 0) {
      var targetLayerId = drawState.activeLayerId || (proj.layers[0] && proj.layers[0].id);
      if (targetLayerId) {
        var cel = getCel(proj, targetLayerId, 0, true);
        var cctx = cel.canvas.getContext('2d');
        var chunkSize = drawState.paintSize || 1024;
        drawState.paintChunks.forEach(function (chunk, key) {
          if (!chunk || !chunk.canvas) return;
          var parts = String(key).split(',');
          var cx = Number(parts[0]) || 0;
          var cy = Number(parts[1]) || 0;
          cctx.drawImage(chunk.canvas, cx * chunkSize, cy * chunkSize);
        });
        cel.dirty = true;
      }
    }
    return proj;
  }

  function canvasToPngBytes(canvas) {
    return new Promise(function (resolve, reject) {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (!blob) return reject(new Error('PNGエンコードに失敗しました'));
          blob.arrayBuffer().then(function (buf) { resolve(new Uint8Array(buf)); }, reject);
        }, 'image/png');
      } else {
        try {
          var dataUrl = canvas.toDataURL('image/png');
          var bin = atob(dataUrl.split(',')[1]);
          var arr = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          resolve(arr);
        } catch (e) {
          reject(e);
        }
      }
    });
  }

  function bytesToCanvas(bytes, w, h) {
    return new Promise(function (resolve, reject) {
      var blob = new Blob([bytes], { type: 'image/png' });
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var c = makeCanvas(w || img.naturalWidth || 1, h || img.naturalHeight || 1);
        c.getContext('2d').drawImage(img, 0, 0);
        resolve(c);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('画像デコードに失敗しました'));
      };
      img.src = url;
    });
  }

  function dataUrlToBytes(dataUrl) {
    var bin = atob(String(dataUrl).split(',')[1] || '');
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  }

  /**
   * Serialize Project to .vpaint (ZIP containing project.json + cels/{layerId}/{frame}.png + assets/*)
   */
  function exportVpaint(project) {
    if (!global.VersePaintZip) return Promise.reject(new Error('VersePaintZip が読み込まれていません'));
    var entries = {};
    var tasks = [];
    var celIndex = {};
    var assetIndex = {};

    var cleanObjects = (project.objects || []).map(function (o) {
      var copy = Object.assign({}, o);
      if (copy.image && (copy.image instanceof HTMLImageElement || copy.image instanceof HTMLCanvasElement)) {
        var assetPath = 'assets/' + copy.id + '.png';
        var tmp = makeCanvas(copy.image.naturalWidth || copy.image.width || copy.w || 128, copy.image.naturalHeight || copy.image.height || copy.h || 128);
        tmp.getContext('2d').drawImage(copy.image, 0, 0, tmp.width, tmp.height);
        tasks.push(canvasToPngBytes(tmp).then(function (bytes) {
          entries[assetPath] = bytes;
        }));
        assetIndex[copy.id] = assetPath;
        delete copy.image;
      } else if (typeof copy.src === 'string' && copy.src.indexOf('data:image/') === 0) {
        var assetPath2 = 'assets/' + copy.id + '.png';
        entries[assetPath2] = dataUrlToBytes(copy.src);
        assetIndex[copy.id] = assetPath2;
        delete copy.src;
      }
      return copy;
    });

    if (project.cels instanceof Map) {
      project.cels.forEach(function (layerMap, layerId) {
        if (!(layerMap instanceof Map)) return;
        layerMap.forEach(function (cel, frame) {
          if (!cel || !cel.canvas) return;
          var path = 'cels/' + layerId + '/' + frame + '.png';
          if (!celIndex[layerId]) celIndex[layerId] = [];
          celIndex[layerId].push(frame);
          tasks.push(canvasToPngBytes(cel.canvas).then(function (bytes) {
            entries[path] = bytes;
          }));
        });
      });
    }

    return Promise.all(tasks).then(function () {
      var meta = {
        format: 'vpaint',
        version: VERSION,
        id: project.id,
        name: project.name,
        width: project.width,
        height: project.height,
        fps: project.fps,
        duration: project.duration,
        canvasBg: project.canvasBg,
        infiniteCanvas: project.infiniteCanvas,
        layers: project.layers,
        objects: cleanObjects,
        celIndex: celIndex,
        assetIndex: assetIndex,
        brushes: project.brushes || [],
        palettes: project.palettes || [],
        settings: project.settings || {}
      };
      entries['project.json'] = JSON.stringify(meta, null, 2);
      return global.VersePaintZip.write(entries);
    });
  }

  function migrateMeta(meta) {
    if (!meta || typeof meta !== 'object') throw new Error('プロジェクトデータが不正です');
    var v = Number(meta.version) || 0;
    if (v === 0) {
      // Legacy migration from older VersePaint / VerseMotion JSON
      meta.version = VERSION;
      meta.width = meta.width || meta.canvasWidth || 1920;
      meta.height = meta.height || meta.canvasHeight || 1080;
      meta.fps = meta.fps || meta.animFps || 24;
      meta.duration = meta.duration || 48;
      meta.layers = Array.isArray(meta.layers) ? meta.layers : [];
      meta.objects = Array.isArray(meta.objects) ? meta.objects : [];
    }
    return meta;
  }

  /**
   * Deserialize .vpaint (ZIP) or JSON buffer into a unified Project.
   */
  function importVpaint(buffer) {
    // Check if plain JSON
    var bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (bytes.length && bytes[0] === 0x7b) {
      var jsonMeta = migrateMeta(JSON.parse(new TextDecoder().decode(bytes)));
      return Promise.resolve(createProject(jsonMeta));
    }
    if (!global.VersePaintZip) return Promise.reject(new Error('VersePaintZip が読み込まれていません'));
    return global.VersePaintZip.read(bytes).then(function (files) {
      var rawJson = files.text('project.json') || files.text('manifest.json');
      if (!rawJson) throw new Error('project.json が見つかりません');
      var meta = migrateMeta(JSON.parse(rawJson));
      var proj = createProject(meta);
      var tasks = [];

      // Restore cels
      Object.keys(files).forEach(function (name) {
        var m = name.match(/^cels\/([^/]+)\/(\d+)\.png$/);
        if (m && files[name] && files[name].bytes) {
          var lid = m[1];
          var frame = Number(m[2]);
          tasks.push(bytesToCanvas(files[name].bytes, proj.width, proj.height).then(function (canvas) {
            var cel = getCel(proj, lid, frame, true);
            cel.canvas = canvas;
            cel.dirty = false;
          }));
        }
      });

      // Restore assets onto objects
      var assetIndex = meta.assetIndex || {};
      proj.objects.forEach(function (obj) {
        var assetPath = assetIndex[obj.id];
        if (assetPath && files[assetPath] && files[assetPath].bytes) {
          tasks.push(bytesToCanvas(files[assetPath].bytes).then(function (canvas) {
            obj.image = canvas;
          }));
        }
      });

      return Promise.all(tasks).then(function () { return proj; });
    });
  }

  // ---------- IndexedDB persistence ----------
  function openDB() {
    return new Promise(function (resolve, reject) {
      if (!global.indexedDB) return reject(new Error('IndexedDB unavailable'));
      var req = global.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  function saveProjectIDB(project, key) {
    key = key || 'latest';
    return exportVpaint(project).then(function (bytes) {
      return openDB().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(DB_STORE, 'readwrite');
          tx.objectStore(DB_STORE).put({ key: key, updatedAt: Date.now(), bytes: bytes });
          tx.oncomplete = function () { db.close(); resolve(true); };
          tx.onerror = function () { db.close(); reject(tx.error); };
        });
      });
    });
  }

  function loadProjectIDB(key) {
    key = key || 'latest';
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readonly');
        var req = tx.objectStore(DB_STORE).get(key);
        req.onsuccess = function () {
          db.close();
          if (!req.result || !req.result.bytes) return resolve(null);
          importVpaint(req.result.bytes).then(resolve, reject);
        };
        req.onerror = function () { db.close(); reject(req.error); };
      });
    });
  }

  global.VerseCore = global.VerseCore || {};
  global.VerseCore.Project = {
    VERSION: VERSION,
    PROPS: PROPS,
    uid: uid,
    createProject: createProject,
    createLayer: createLayer,
    createObject: createObject,
    getCel: getCel,
    listCelFrames: listCelFrames,
    cloneCanvas: cloneCanvas,
    syncFromDrawState: syncFromDrawState,
    exportVpaint: exportVpaint,
    importVpaint: importVpaint,
    saveProjectIDB: saveProjectIDB,
    loadProjectIDB: loadProjectIDB
  };
})(window);
