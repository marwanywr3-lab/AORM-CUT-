/* export.js — MP4 export dialog.
 * Backend 1: WebCodecs (VideoEncoder/AudioEncoder) + mp4-muxer  -> real MP4, faster than real time, frame-accurate.
 * Backend 2: MediaRecorder real-time capture (fallback for browsers without WebCodecs).
 * To use @ffmpeg/ffmpeg instead, add another backend with the same signature as run*() below. */
(function () {
  'use strict';
  const VE = window.VE, S = VE.store.state, ST = VE.store;
  const $ = (id) => document.getElementById(id);
  let controller = null, running = false, lastUrl = null, detected = null;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const abortErr = () => { const e = new Error('Export cancelled'); e.name = 'AbortError'; return e; };

  function dims(short) {
    const a = S.project.aspect, ev = (n) => Math.round(n / 2) * 2;
    if (a === '9:16') return { w: short, h: ev(short * 16 / 9) };
    if (a === '1:1') return { w: short, h: short };
    return { w: ev(short * 16 / 9), h: short };
  }
  const safeName = (s) => (String(s || 'video').replace(/[^\p{L}\p{N} ._-]/gu, '').trim() || 'video');

  /* ---------- capability probing ---------- */
  async function pickVideoConfig(w, h, fps, bitrate) {
    if (!window.VideoEncoder || !window.Mp4Muxer) return null;
    const cands = [['avc', 'avc1.640034'], ['avc', 'avc1.4d0034'], ['avc', 'avc1.42003e'], ['vp9', 'vp09.00.50.08'], ['av1', 'av01.0.12M.08']];
    for (const [mux, codec] of cands) {
      try {
        const cfg = { codec, width: w, height: h, bitrate, framerate: fps };
        if (mux === 'avc') cfg.avc = { format: 'avc' };
        const r = await VideoEncoder.isConfigSupported(cfg);
        if (r && r.supported) return { mux, cfg };
      } catch (e) { /* try next */ }
    }
    return null;
  }
  async function pickAudioConfig() {
    if (!window.AudioEncoder) return null;
    for (const [mux, codec] of [['aac', 'mp4a.40.2'], ['opus', 'opus']]) {
      try {
        const cfg = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 };
        const r = await AudioEncoder.isConfigSupported(cfg);
        if (r && r.supported) return { mux, cfg };
      } catch (e) { /* try next */ }
    }
    return null;
  }
  async function detect(o) {
    const v = await pickVideoConfig(o.w, o.h, o.fps, o.bitrate);
    if (v) {
      const a = VE.audio.hasAudio() ? await pickAudioConfig() : null;
      const vn = v.mux === 'avc' ? 'H.264' : v.mux.toUpperCase();
      return { mode: 'webcodecs', video: v, audio: a, label: 'WebCodecs encoder · MP4 · ' + vn + (VE.audio.hasAudio() ? (a ? ' + ' + (a.mux === 'aac' ? 'AAC' : 'Opus') + ' audio' : ' (audio encoder unavailable: video only)') : ' · no audio clips') };
    }
    if (window.MediaRecorder && HTMLCanvasElement.prototype.captureStream) return { mode: 'recorder', label: 'Compatibility mode: real-time capture (this browser has no WebCodecs H.264/VP9 encoder). Export takes as long as the project.' };
    return { mode: 'none', label: 'This browser cannot encode video. Try a recent Chrome, Edge or Safari.' };
  }

  /* ---------- frame preparation (uploaded videos need exact seeks) ---------- */
  function seekTo(v, t) {
    return new Promise((res) => {
      v.pause();
      if (Math.abs(v.currentTime - t) < 0.0005 && v.readyState >= 2) return res();
      let done = false;
      const fin = () => { if (done) return; done = true; v.removeEventListener('seeked', fin); res(); };
      v.addEventListener('seeked', fin); v.currentTime = t; setTimeout(fin, 2000);
    });
  }
  async function prepareFrame(t) {
    const ps = [];
    S.project.clips.forEach((c) => {
      if (c.track === 'text' || c.track === 'audio' || t < c.start || t >= c.start + c.dur) return;
      const m = ST.getMedia(c.mediaId); if (!m || m.kind !== 'video') return;
      const rt = VE.media.runtime[m.id]; if (!rt || rt.gen || !rt.el) return;
      ps.push(seekTo(rt.el, Math.min(c.in + (t - c.start) * c.speed, Math.max(0, rt.el.duration - 0.001))));
    });
    if (ps.length) await Promise.all(ps);
  }

  /* ---------- backend 1: WebCodecs + mp4-muxer ---------- */
  async function runWebCodecs(o, det) {
    const { w, h, fps, onProgress, onStatus, signal } = o;
    const duration = ST.duration(), total = Math.max(1, Math.round(duration * fps));
    const v = det.video, a = det.audio;
    let encErr = null, mix = null;
    if (a) { onStatus('Mixing audio…'); mix = await VE.audio.mixOffline(duration, 48000); }
    if (signal.aborted) throw abortErr();
    const muxer = new Mp4Muxer.Muxer({
      target: new Mp4Muxer.ArrayBufferTarget(),
      video: { codec: v.mux, width: w, height: h, frameRate: fps },
      audio: a ? { codec: a.mux, numberOfChannels: 2, sampleRate: 48000 } : undefined,
      fastStart: 'in-memory',
    });
    const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { encErr = e; } });
    venc.configure(v.cfg);
    let aenc = null;
    try {
      if (a) {
        onStatus('Encoding audio…');
        aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => { encErr = e; } });
        aenc.configure(a.cfg);
        const L = mix.getChannelData(0), R = mix.numberOfChannels > 1 ? mix.getChannelData(1) : L, N = 8192;
        for (let off = 0; off < mix.length; off += N) {
          if (signal.aborted) throw abortErr();
          const n = Math.min(N, mix.length - off), data = new Float32Array(n * 2);
          data.set(L.subarray(off, off + n), 0); data.set(R.subarray(off, off + n), n);
          const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(off / 48000 * 1e6), data });
          aenc.encode(ad); ad.close();
          while (aenc.encodeQueueSize > 16) await sleep(1);
        }
        await aenc.flush();
      }
      onProgress(6);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const g = cv.getContext('2d', { alpha: false }), t0 = performance.now();
      for (let i = 0; i < total; i++) {
        if (signal.aborted) throw abortErr();
        if (encErr) throw encErr;
        const t = i / fps;
        await prepareFrame(t);
        VE.renderer.renderFrame(g, w, h, t, { export: true });
        const frame = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
        venc.encode(frame, { keyFrame: i % (fps * 2) === 0 }); frame.close();
        while (venc.encodeQueueSize > 8) { await sleep(2); if (signal.aborted) throw abortErr(); }
        if (i % 3 === 0 || i === total - 1) {
          const done = (i + 1) / total, el = (performance.now() - t0) / 1000;
          onProgress(6 + done * 92); onStatus('Rendering frame ' + (i + 1) + ' / ' + total + (done > 0.03 ? ' · ~' + Math.ceil(el / done * (1 - done)) + 's left' : ''));
          await sleep(0);
        }
      }
      onStatus('Finalizing MP4…');
      await venc.flush();
      if (encErr) throw encErr;
      muxer.finalize();
      return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), ext: 'mp4', note: 'MP4 · ' + (v.mux === 'avc' ? 'H.264' : v.mux.toUpperCase()) + (a ? ' + ' + (a.mux === 'aac' ? 'AAC' : 'Opus') : '') };
    } finally {
      try { if (venc.state !== 'closed') venc.close(); } catch (e) { /* noop */ }
      try { if (aenc && aenc.state !== 'closed') aenc.close(); } catch (e) { /* noop */ }
    }
  }

  /* ---------- backend 2: MediaRecorder (real time) ---------- */
  async function runRecorder(o) {
    const { w, h, fps, bitrate, onProgress, onStatus, signal } = o;
    const duration = ST.duration();
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d', { alpha: false });
    VE.renderer.renderFrame(g, w, h, 0, { export: true });
    const stream = cv.captureStream(fps);
    let dest = null;
    if (VE.audio.hasAudio()) {
      const actx = VE.audio.ensure(); dest = actx.createMediaStreamDestination();
      VE.audio.setCapture(dest); dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    }
    const mimes = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mime = mimes.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: bitrate } : { videoBitsPerSecond: bitrate });
    const chunks = []; rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const stopped = new Promise((r) => { rec.onstop = r; });
    try {
      rec.start(250); VE.audio.play(0);
      const t0 = performance.now();
      onStatus('Recording in real time…');
      for (;;) {
        if (signal.aborted) throw abortErr();
        const t = (performance.now() - t0) / 1000;
        if (t >= duration) break;
        VE.playback.syncVideos(t, true);
        VE.renderer.renderFrame(g, w, h, t, { export: true });
        onProgress(Math.min(99, t / duration * 100)); onStatus('Recording ' + VE.fmtDur(t) + ' / ' + VE.fmtDur(duration));
        await sleep(1000 / fps);
      }
      rec.stop(); await stopped;
    } finally {
      VE.audio.stop(); if (dest) VE.audio.setCapture(null);
      try { if (rec.state !== 'inactive') rec.stop(); } catch (e) { /* noop */ }
      VE.playback.syncVideos(-1, false);
    }
    const type = (mime || 'video/webm').split(';')[0];
    return { blob: new Blob(chunks, { type }), ext: type.indexOf('mp4') >= 0 ? 'mp4' : 'webm', note: type.indexOf('mp4') >= 0 ? 'MP4 (recorded)' : 'WebM (this browser cannot record MP4)' };
  }

  /* ---------- dialog ---------- */
  function opts() {
    const short = +$('exRes').value, fps = +$('exFps').value, d = dims(short);
    return { w: d.w, h: d.h, fps, bitrate: Math.round(d.w * d.h * fps * +$('exQual').value) };
  }
  async function refreshInfo() {
    const box = $('exInfo'); box.textContent = 'Checking encoder support…'; $('exStart').disabled = true;
    const o = opts(); detected = await detect(o);
    box.textContent = detected.label + ' · ' + o.w + '×' + o.h + ' @ ' + o.fps + ' fps';
    $('exStart').disabled = detected.mode === 'none' || !ST.duration();
    if (!ST.duration()) box.textContent = 'The timeline is empty. Add a clip before exporting.';
  }
  function setState(st) {
    $('exSettings').hidden = st !== 'idle'; $('exProgress').hidden = st !== 'running';
    $('exDone').hidden = st !== 'done'; $('exStart').hidden = st === 'running' || st === 'done';
    $('exDownload').hidden = st !== 'done'; $('exClose').hidden = st === 'running';
    $('exCancel').textContent = st === 'running' ? 'Cancel export' : st === 'done' ? 'Close' : 'Cancel';
    running = st === 'running';
  }
  function open() {
    VE.playback.pause(); setState('idle'); $('exError').hidden = true;
    $('exName').value = safeName(S.project.title); $('exStart').textContent = 'Start Export';
    $('exModal').hidden = false; refreshInfo();
  }
  function close() { if (running) return; $('exModal').hidden = true; if (lastUrl) { URL.revokeObjectURL(lastUrl); lastUrl = null; } }

  async function start() {
    if (running || !detected) return;
    const o = opts(); o.fps = o.fps;
    controller = new AbortController(); o.signal = controller.signal;
    o.onProgress = (p) => { const v = Math.max(0, Math.min(100, p)); $('exBar').style.width = v + '%'; $('exPct').textContent = Math.floor(v) + '%'; };
    o.onStatus = (s) => { $('exStatus').textContent = s; };
    $('exError').hidden = true; setState('running'); o.onProgress(0); o.onStatus('Starting…');
    try {
      const res = detected.mode === 'webcodecs' ? await runWebCodecs(o, detected) : await runRecorder(o);
      o.onProgress(100);
      if (lastUrl) URL.revokeObjectURL(lastUrl);
      lastUrl = URL.createObjectURL(res.blob);
      const name = safeName($('exName').value) + '.' + res.ext, a = $('exDownload');
      a.href = lastUrl; a.download = name; a.textContent = 'Download ' + res.ext.toUpperCase();
      $('exDone').textContent = 'Export complete: ' + name + ' · ' + (res.blob.size / 1048576).toFixed(1) + ' MB · ' + res.note;
      setState('done');
      try { a.click(); } catch (e) { /* download may be blocked in sandboxed previews; the button remains */ }
    } catch (err) {
      if (err && err.name === 'AbortError') { setState('idle'); VE.toast('Export cancelled'); }
      else { console.error(err); setState('idle'); $('exError').hidden = false; $('exError').textContent = 'Export failed: ' + (err && err.message || err); $('exStart').textContent = 'Retry'; }
    } finally {
      VE.playback.requestRender(); controller = null;
    }
  }

  function init() {
    $('btnExport').addEventListener('click', open);
    $('exClose').addEventListener('click', close);
    $('exStart').addEventListener('click', start);
    $('exCancel').addEventListener('click', () => { if (running && controller) controller.abort(); else close(); });
    ['exRes', 'exFps', 'exQual'].forEach((id) => $(id).addEventListener('change', refreshInfo));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('exModal').hidden) close(); });
  }
  VE.exporter = { init, open, isOpen: () => !$('exModal').hidden };
})();
