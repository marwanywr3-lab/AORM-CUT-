/* media.js — media library, generated sample media, file import, IndexedDB blobs */
(function () {
  'use strict';
  const VE = window.VE;
  const runtime = {};
  const GW = 1280, GH = 720;
  const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  /* ---------- IndexedDB blob store ---------- */
  function idb() {
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('IndexedDB unavailable'));
      const r = indexedDB.open('ves-media', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('blobs');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function idbOp(mode, fn) {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction('blobs', mode);
      const req = fn(tx.objectStore('blobs'));
      tx.oncomplete = () => res(req && req.result);
      tx.onerror = tx.onabort = () => rej(tx.error);
    });
  }
  const idbPut = (k, b) => idbOp('readwrite', (s) => s.put(b, k));
  const idbGet = (k) => idbOp('readonly', (s) => s.get(k));
  const idbDel = (k) => idbOp('readwrite', (s) => s.delete(k));

  /* ---------- generated visuals (1280x720) ---------- */
  function drawAurora(g, w, h, t) {
    const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#0a1030'); bg.addColorStop(1, '#04202e');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    [['#35f0b0', 0], ['#6a7bff', 1.7], ['#c45bff', 3.1], ['#2fd0ff', 4.6]].forEach(([c, ph], i) => {
      const cx = w * (0.5 + 0.38 * Math.sin(t * 0.45 + ph)), cy = h * (0.45 + 0.25 * Math.cos(t * 0.35 + ph * 1.3));
      const r = h * (0.55 + 0.12 * Math.sin(t * 0.8 + i));
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, c + 'cc'); gr.addColorStop(1, c + '00');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 70; i++) {
      const x = (i * 197.3) % w, y = (i * 91.7) % (h * 0.8), a = 0.35 + 0.35 * Math.sin(t * 2 + i);
      g.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')'; g.fillRect(x, y, 2, 2);
    }
  }
  function drawNeon(g, w, h, t) {
    const hor = h * 0.52;
    const sky = g.createLinearGradient(0, 0, 0, hor); sky.addColorStop(0, '#12002b'); sky.addColorStop(1, '#58106a');
    g.fillStyle = sky; g.fillRect(0, 0, w, hor);
    const sun = g.createLinearGradient(0, hor - 170, 0, hor); sun.addColorStop(0, '#ffe45e'); sun.addColorStop(1, '#ff2fa0');
    g.save(); g.beginPath(); g.arc(w / 2, hor - 10, 170, Math.PI, 0); g.closePath(); g.clip();
    g.fillStyle = sun; g.fillRect(0, 0, w, hor);
    g.fillStyle = '#58106a';
    for (let i = 0; i < 6; i++) { const y = hor - 120 + i * 20 + ((t * 8) % 20); g.fillRect(0, y, w, 3 + i * 1.5); }
    g.restore();
    g.fillStyle = '#0b0016'; g.fillRect(0, hor, w, h - hor);
    g.strokeStyle = '#ff3df2'; g.lineWidth = 2; g.shadowColor = '#ff3df2'; g.shadowBlur = 10;
    for (let i = -24; i <= 24; i++) { g.beginPath(); g.moveTo(w / 2 + i * 14, hor); g.lineTo(w / 2 + i * 170, h); g.stroke(); }
    const off = (t * 0.6) % 1;
    for (let k = 0; k < 14; k++) { const p = (k + off) / 14, y = hor + (h - hor) * p * p; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.shadowBlur = 0;
  }
  function drawWaves(g, w, h, t) {
    const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#2b2468'); sky.addColorStop(0.45, '#ff6a7e'); sky.addColorStop(0.75, '#ffb066');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const sy = h * 0.5 + Math.sin(t * 0.3) * 6;
    g.fillStyle = '#fff1b8'; g.beginPath(); g.arc(w * 0.5, sy, 110, 0, 7); g.fill();
    ['#ff8f6b', '#d9507a', '#9a3d8a', '#5a2f84', '#2a1d57'].forEach((c, i) => {
      const base = h * (0.58 + 0.09 * i), amp = 16 + 7 * i;
      g.fillStyle = c; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, base + amp * Math.sin(x * 0.0055 * (1 + i * 0.3) + t * (0.8 + 0.3 * i) + i));
      g.lineTo(w, h); g.closePath(); g.fill();
    });
  }
  function drawBadge(g, w, h) {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#6d8dff'); gr.addColorStop(1, '#c45bff');
    g.fillStyle = gr; g.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i - Math.PI / 2; g.lineTo(w / 2 + Math.cos(a) * w * 0.46, h / 2 + Math.sin(a) * h * 0.46); }
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.moveTo(w * 0.42, h * 0.32); g.lineTo(w * 0.42, h * 0.62); g.lineTo(w * 0.68, h * 0.47); g.closePath(); g.fill();
    g.font = '700 ' + Math.round(w * 0.085) + 'px Inter, Arial, sans-serif'; g.textAlign = 'center'; g.fillText('STUDIO', w / 2, h * 0.8);
  }
  const GEN_VIDEO = { aurora: drawAurora, neon: drawNeon, waves: drawWaves };

  /* ---------- synthesized audio ---------- */
  async function synthBeat() {
    const sr = 44100, dur = 16, beat = 60 / 90;
    const ctx = new OfflineAudioContext(2, sr * dur, sr);
    const out = ctx.createGain(); out.gain.value = 0.85; out.connect(ctx.destination);
    const nb = ctx.createBuffer(1, sr, sr), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const noise = (t, len, freq, gain) => {
      const s = ctx.createBufferSource(); s.buffer = nb;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = freq;
      const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
      s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + len + 0.02);
    };
    const tone = (t, len, freq, type, gain, lp) => {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
      let n = o; if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); n = f; }
      n.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.02);
    };
    const kick = (t) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      g.gain.setValueAtTime(0.95, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
    };
    const roots = [110, 87.31, 130.81, 98];
    const chords = [[220, 261.63, 329.63], [174.61, 220, 261.63], [261.63, 329.63, 392], [196, 246.94, 293.66]];
    const n = Math.floor(dur / beat) - 1;
    for (let b = 0; b < n; b++) {
      const t = b * beat, bar = Math.floor(b / 4) % 4, q = b % 4;
      if (q === 0 || q === 2) kick(t);
      if (q === 2) kick(t + beat * 0.75);
      if (q === 1 || q === 3) noise(t, 0.18, 1500, 0.35);
      noise(t, 0.05, 7000, 0.12); noise(t + beat / 2, 0.05, 7000, 0.09);
      tone(t, beat * 0.9, roots[bar], 'triangle', 0.5, 420);
      if (q === 0) chords[bar].forEach((f) => tone(t, beat * 3.8, f, 'sine', 0.07));
    }
    return ctx.startRendering();
  }
  async function synthPad() {
    const sr = 44100, dur = 20;
    const ctx = new OfflineAudioContext(2, sr * dur, sr);
    const out = ctx.createGain(); out.gain.value = 0.8; out.connect(ctx.destination);
    const chords = [[130.81, 196, 261.63, 329.63], [110, 164.81, 220, 261.63], [87.31, 130.81, 174.61, 220], [98, 146.83, 196, 246.94]];
    chords.forEach((ch, i) => {
      const t = i * 5;
      ch.forEach((f, j) => [-6, 6].forEach((det) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det + j;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 800;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045, t + 1.6); g.gain.setValueAtTime(0.045, t + 3.4); g.gain.linearRampToValueAtTime(0.0001, t + 5.4);
        o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + 5.5);
      }));
    });
    return ctx.startRendering();
  }

  function computePeaks(buf, perSec) {
    const n = Math.max(1, Math.ceil(buf.duration * perSec)), out = new Float32Array(n);
    const ch = buf.getChannelData(0), step = Math.max(1, Math.floor(buf.sampleRate / perSec));
    for (let i = 0; i < n; i++) {
      let m = 0; const s = i * step, e = Math.min(ch.length, s + step);
      for (let j = s; j < e; j += 8) { const a = Math.abs(ch[j]); if (a > m) m = a; }
      out[i] = m;
    }
    return out;
  }
  function thumbFrom(src, sw, sh) {
    const c = mkCanvas(160, 90), g = c.getContext('2d');
    g.fillStyle = '#10131a'; g.fillRect(0, 0, 160, 90);
    const k = Math.max(160 / sw, 90 / sh), dw = sw * k, dh = sh * k;
    g.drawImage(src, (160 - dw) / 2, (90 - dh) / 2, dw, dh);
    return c.toDataURL('image/jpeg', 0.7);
  }
  async function decodeAudio(arrayBuffer) {
    const ctx = new OfflineAudioContext(1, 1, 44100);
    return ctx.decodeAudioData(arrayBuffer);
  }

  /* ---------- preparing runtime objects ---------- */
  async function prepareGen(m, rt) {
    if (m.kind === 'video') {
      const cv = mkCanvas(GW, GH), g = cv.getContext('2d'), fn = GEN_VIDEO[m.gen];
      let last = -1;
      rt.draw = (t) => { if (Math.abs(t - last) > 1e-4) { fn(g, GW, GH, t); last = t; } return cv; };
      rt.gen = true; rt.el = cv;
      fn(g, GW, GH, 2.5); last = 2.5; rt.thumb = thumbFrom(cv, GW, GH);
    } else if (m.kind === 'image') {
      const cv = mkCanvas(600, 600); drawBadge(cv.getContext('2d'), 600, 600);
      rt.el = cv; rt.gen = true; rt.thumb = thumbFrom(cv, 600, 600);
    } else if (m.kind === 'audio') {
      rt.buffer = m.gen === 'pad' ? await synthPad() : await synthBeat();
      rt.peaks = computePeaks(rt.buffer, 50); rt.gen = true;
    }
  }
  async function prepareFile(m, rt, blob) {
    blob = blob || (await idbGet(m.id));
    if (!blob) throw new Error('Media file is no longer stored in this browser');
    rt.url = URL.createObjectURL(blob);
    if (m.kind === 'image') {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Cannot read image')); img.src = rt.url; });
      m.width = img.naturalWidth; m.height = img.naturalHeight; rt.el = img; rt.thumb = thumbFrom(img, m.width, m.height);
    } else if (m.kind === 'video') {
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = rt.url;
      await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('Cannot decode video')); });
      v.addEventListener('seeked', () => VE.playback && VE.playback.requestRender());
      v.addEventListener('loadeddata', () => VE.playback && VE.playback.requestRender());
      m.duration = v.duration || 0; m.width = v.videoWidth; m.height = v.videoHeight; rt.el = v;
      await new Promise((res) => {
        const done = () => { v.removeEventListener('seeked', done); res(); };
        v.addEventListener('seeked', done); v.currentTime = Math.min(1, m.duration * 0.1); setTimeout(res, 2500);
      });
      try { rt.thumb = thumbFrom(v, m.width || 160, m.height || 90); } catch (e) { /* ignore */ }
      if (blob.size < 400 * 1024 * 1024) {
        try { rt.buffer = await decodeAudio(await blob.arrayBuffer()); rt.peaks = computePeaks(rt.buffer, 50); m.hasAudio = true; } catch (e) { m.hasAudio = false; }
      }
    } else if (m.kind === 'audio') {
      rt.buffer = await decodeAudio(await blob.arrayBuffer());
      m.duration = rt.buffer.duration; m.hasAudio = true; rt.peaks = computePeaks(rt.buffer, 50);
    }
  }

  function prepare(m) {
    if (runtime[m.id] && runtime[m.id].ready) return runtime[m.id].ready;
    const rt = (runtime[m.id] = {});
    rt.ready = (async () => {
      try { if (m.gen) await prepareGen(m, rt); else await prepareFile(m, rt); }
      catch (err) { console.warn('Media unavailable:', m.name, err); rt.error = String((err && err.message) || err); }
      VE.bus.emit('media');
      if (VE.playback) VE.playback.requestRender();
    })();
    return rt.ready;
  }

  let storageWarned = false;
  async function importFiles(files) {
    const added = [];
    for (const f of Array.from(files)) {
      const kind = f.type.indexOf('video/') === 0 ? 'video' : f.type.indexOf('image/') === 0 ? 'image' : f.type.indexOf('audio/') === 0 ? 'audio' : null;
      if (!kind) { VE.toast('Unsupported file: ' + f.name, 'warn'); continue; }
      const m = { id: VE.uid('media'), kind, name: f.name.replace(/\.[^.]+$/, ''), duration: kind === 'image' ? 5 : 0, width: 0, height: 0, hasAudio: kind === 'audio', gen: null, size: f.size };
      VE.toast('Importing ' + f.name + '…');
      const rt = (runtime[m.id] = {});
      try {
        rt.ready = prepareFile(m, rt, f); await rt.ready;
      } catch (err) { VE.toast('Could not import ' + f.name + ': ' + err.message, 'warn'); delete runtime[m.id]; continue; }
      try { await idbPut(m.id, f); } catch (e) {
        if (!storageWarned) { storageWarned = true; VE.toast('Browser storage unavailable: imported media will not persist after reload', 'warn'); }
      }
      VE.store.addMedia(m); added.push(m.id);
    }
    return added;
  }

  function removeMedia(id) {
    const used = VE.store.state.project.clips.some((c) => c.mediaId === id);
    if (used) { VE.toast('This media is used on the timeline', 'warn'); return; }
    const p = VE.store.state.project;
    p.media = p.media.filter((m) => m.id !== id);
    const rt = runtime[id]; if (rt && rt.url) URL.revokeObjectURL(rt.url);
    delete runtime[id]; idbDel(id).catch(() => {});
    VE.store.saveSoon(); VE.bus.emit('media');
  }

  /* ---------- timeline helpers ---------- */
  function clipForMedia(m, start, layer) {
    const track = m.kind === 'audio' ? 'audio' : layer === true ? VE.store.overlayTarget() : layer || 'video';
    let dur = m.kind === 'image' ? 4 : m.gen && m.kind === 'video' ? 6 : m.duration;
    dur = Math.max(0.5, dur || 4);
    const over = { mediaId: m.id, start, dur, in: 0 };
    if (m.kind === 'video' && m.gen) over.fit = 'fill';
    if (m.kind === 'image' && m.gen) over.scale = 80;
    if (track !== 'video' && track !== 'audio') { over.fit = 'fit'; over.scale = 45; }
    return VE.store.makeClip(track, over);
  }
  function addToTimeline(mediaId, time, layer) {
    const m = VE.store.getMedia(mediaId); if (!m) return null;
    const c = clipForMedia(m, 0, layer);
    c.start = VE.store.findFreeStart(c.track, time == null ? VE.store.state.playhead : time, c.dur);
    return VE.store.addClip(c);
  }
  const TEXT_STYLES = {
    title: { name: 'Title', sample: 'Big headline', over: { dur: 4, y: 0, fadeIn: 0.4, fadeOut: 0.4 }, text: { content: 'Your Title', size: 112, weight: 800 } },
    subtitle: { name: 'Subtitle', sample: 'Supporting line', over: { dur: 4, y: 0 }, text: { content: 'Your subtitle', size: 64, weight: 500 } },
    lower: { name: 'Lower Third', sample: 'Name · Role', over: { dur: 5, yK: 0.3 }, text: { content: 'Name · Role', size: 44, weight: 600, bg: true } },
    caption: { name: 'Caption', sample: 'Subtitle captions', over: { dur: 3, yK: 0.38 }, text: { content: 'Caption text', size: 38, weight: 500, bg: true } },
  };
  function addText(styleId) {
    const st = TEXT_STYLES[styleId] || TEXT_STYLES.title, d = VE.store.dims();
    const over = Object.assign({}, st.over); if (over.yK) { over.y = Math.round(d.h * over.yK); delete over.yK; }
    const c = VE.store.makeClip('text', Object.assign({ start: 0 }, over, { text: Object.assign({}, st.text) }));
    c.start = VE.store.findFreeStart('text', VE.store.state.playhead, c.dur);
    return VE.store.addClip(c);
  }

  /* ---------- sample project ---------- */
  function sampleMedia() {
    return [
      { id: 'm_aurora', kind: 'video', name: 'Aurora', gen: 'aurora', duration: 12, width: GW, height: GH, hasAudio: false },
      { id: 'm_neon', kind: 'video', name: 'Neon Grid', gen: 'neon', duration: 12, width: GW, height: GH, hasAudio: false },
      { id: 'm_waves', kind: 'video', name: 'Sunset Waves', gen: 'waves', duration: 12, width: GW, height: GH, hasAudio: false },
      { id: 'm_badge', kind: 'image', name: 'Studio Badge', gen: 'badge', duration: 5, width: 600, height: 600 },
      { id: 'm_beat', kind: 'audio', name: 'Lo-fi Beat', gen: 'beat', duration: 16, hasAudio: true },
      { id: 'm_pad', kind: 'audio', name: 'Ambient Pad', gen: 'pad', duration: 20, hasAudio: true },
    ];
  }
  function ensureSampleMedia() {
    const p = VE.store.state.project;
    sampleMedia().forEach((m) => { if (!p.media.some((x) => x.id === m.id)) p.media.push(m); });
  }
  function sampleClips() {
    const mk = VE.store.makeClip, pf = VE.store.presetFilter;
    return [
      mk('video', { mediaId: 'm_aurora', start: 0, dur: 6, fit: 'fill' }),
      mk('video', { mediaId: 'm_neon', start: 6, dur: 6, fit: 'fill' }),
      mk('video', { mediaId: 'm_waves', start: 12, dur: 5, fit: 'fill', preset: 'cinematic', filter: pf('cinematic') }),
      mk('video', { mediaId: 'm_badge', start: 17, dur: 3, scale: 70, fadeIn: 0.5, fadeOut: 0.8 }),
      mk('text', { start: 0.6, dur: 4.2, fadeIn: 0.6, fadeOut: 0.6, text: { content: 'VIDEO EDITOR\nSTUDIO', size: 112, weight: 800 } }),
      mk('text', { start: 6.4, dur: 3.8, fadeIn: 0.4, text: { content: 'Cut. Style. Export.', size: 76, weight: 700, color: '#ffe45e' } }),
      mk('text', { start: 12.4, dur: 4, y: 250, text: { content: 'Sunset Waves  ·  Lower Third', size: 40, weight: 600, bg: true } }),
      mk('audio', { mediaId: 'm_beat', start: 0, dur: 12, volume: 80, fadeOut: 1.5 }),
      mk('audio', { mediaId: 'm_pad', start: 12, dur: 8, volume: 90, fadeIn: 1, fadeOut: 2 }),
    ];
  }
  function newBlank() { VE.store.state.project.title = 'Untitled Project'; VE.store.replaceClips([]); }
  /* removes the built-in demo media/clips that earlier versions stored in the browser */
  function purgeSamples() {
    const p = VE.store.state.project, gen = new Set(p.media.filter((m) => m.gen).map((m) => m.id));
    if (!gen.size) return;
    p.media = p.media.filter((m) => !m.gen); p.clips = p.clips.filter((c) => !gen.has(c.mediaId));
    if (p.title === 'Demo Project') p.title = 'Untitled Project';
    VE.store.saveSoon();
  }
  async function importAndAdd(files) {
    const ids = await importFiles(files); const cur = {};
    ids.forEach((id) => { const m = VE.store.getMedia(id), tr = m.kind === 'audio' ? 'audio' : 'video'; const c = addToTimeline(id, cur[tr]); if (c) cur[tr] = c.start + c.dur; });
    if (ids.length) { VE.playback.seek(0); VE.toast('Added to timeline'); VE.bus.emit('closeDrawers'); }
  }
  function prepareAll() { VE.store.state.project.media.forEach(prepare); }

  VE.media = { runtime, prepare, prepareAll, importFiles, removeMedia, addToTimeline, addText, TEXT_STYLES, newBlank, purgeSamples, importAndAdd, thumbFrom };
})();
