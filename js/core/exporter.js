/**
 * VerseCore.Exporter — Sequence PNG (ZIP), WebM video & .vpaint project exporter
 */
(function (global) {
  'use strict';

  function downloadBlob(filename, blob) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1500);
  }

  function canvasToPngBytes(canvas) {
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (!blob) return reject(new Error('PNG生成に失敗しました'));
        blob.arrayBuffer().then(function (buf) { resolve(new Uint8Array(buf)); }, reject);
      }, 'image/png');
    });
  }

  function exportCurrentPng(project, frame, filename) {
    var c = document.createElement('canvas');
    global.VerseCore.Renderer.renderFrame(project, frame, c, { onion: false, showSelection: false });
    return new Promise(function (resolve) {
      c.toBlob(function (blob) {
        if (blob) downloadBlob(filename || ('frame-' + String(frame + 1).padStart(4, '0') + '.png'), blob);
        resolve();
      }, 'image/png');
    });
  }

  function exportPngSequenceZip(project, opts) {
    opts = opts || {};
    if (!global.VersePaintZip) return Promise.reject(new Error('VersePaintZip が読み込まれていません'));
    var start = Math.max(0, opts.start || 0);
    var end = Math.min(project.duration - 1, opts.end != null ? opts.end : project.duration - 1);
    var c = document.createElement('canvas');
    var entries = {};
    var chain = Promise.resolve();
    var total = Math.max(1, end - start + 1);

    for (var f = start; f <= end; f++) {
      (function (frameIdx) {
        chain = chain.then(function () {
          global.VerseCore.Renderer.renderFrame(project, frameIdx, c, { onion: false, showSelection: false });
          return canvasToPngBytes(c).then(function (bytes) {
            var name = 'frame_' + String(frameIdx + 1).padStart(4, '0') + '.png';
            entries[name] = bytes;
            if (opts.onProgress) opts.onProgress(frameIdx - start + 1, total);
          });
        });
      })(f);
    }

    return chain.then(function () {
      var zipBytes = global.VersePaintZip.write(entries);
      var blob = new Blob([zipBytes], { type: 'application/zip' });
      downloadBlob((project.name || 'versemotion') + '-png-seq.zip', blob);
      return zipBytes;
    });
  }

  function exportWebM(project, opts) {
    opts = opts || {};
    if (typeof MediaRecorder === 'undefined') {
      return Promise.reject(new Error('このブラウザは MediaRecorder による WebM 書き出しに対応していません'));
    }
    var fps = Math.max(1, project.fps || 24);
    var start = Math.max(0, opts.start || 0);
    var end = Math.min(project.duration - 1, opts.end != null ? opts.end : project.duration - 1);
    var c = document.createElement('canvas');
    c.width = project.width || 1920;
    c.height = project.height || 1080;

    var stream = c.captureStream(fps);
    var mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(function (m) {
      return MediaRecorder.isTypeSupported(m);
    }) || 'video/webm';
    var recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6000000 });
    var chunks = [];
    recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };

    return new Promise(function (resolve, reject) {
      recorder.onerror = function (e) { reject(e.error || new Error('録画エラー')); };
      recorder.onstop = function () {
        var blob = new Blob(chunks, { type: mime });
        downloadBlob((project.name || 'versemotion') + '.webm', blob);
        resolve(blob);
      };
      recorder.start();
      var f = start;
      var stepMs = 1000 / fps;
      function nextFrame() {
        if (f > end) {
          setTimeout(function () { recorder.stop(); }, stepMs);
          return;
        }
        global.VerseCore.Renderer.renderFrame(project, f, c, { onion: false, showSelection: false });
        if (opts.onProgress) opts.onProgress(f - start + 1, end - start + 1);
        f++;
        setTimeout(nextFrame, stepMs);
      }
      nextFrame();
    });
  }

  function exportProjectFile(project) {
    return global.VerseCore.Project.exportVpaint(project).then(function (bytes) {
      var blob = new Blob([bytes], { type: 'application/octet-stream' });
      downloadBlob((project.name || 'project') + '.vpaint', blob);
      return bytes;
    });
  }

  global.VerseCore = global.VerseCore || {};
  global.VerseCore.Exporter = {
    downloadBlob: downloadBlob,
    exportCurrentPng: exportCurrentPng,
    exportPngSequenceZip: exportPngSequenceZip,
    exportWebM: exportWebM,
    exportProjectFile: exportProjectFile
  };
})(window);
