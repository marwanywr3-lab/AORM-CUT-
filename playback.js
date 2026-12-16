/* playback.js — transport, preview canvas, direct manipulation in the monitor */
(function () {
  'use strict';
  const VE = window.VE, S = VE.store.state, ST = VE.store;
  let canvas, g, wrap, stage, pending = false, startPerf = 0, startT = 0, raf = 0, audioTimer = 0;

  function fitStage() {
    if (!stage) return;
    const d = ST.dims(), r = stage.getBoundingClientRect();
    const aw = Math.max(80, r.width - 24), ah = Math.max(60, r.height - 24), ratio = d.w / d.h;
    const w = Math.min(aw, ah * ratio);
    wrap.style.width = Math.floor(w) + 'px'; wrap.style.height = Math.floor(w / ratio) + 'px';
  }
  function resize() {
    const d = ST.dims();
    if (canvas.width !== d.w || canvas.height !== d.h) { canvas.width = d.w; canvas.height = d.h; }
    fitStage(); requestRender();
  }
  function requestRender() { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; renderNow(); }); }

  function syncVideos(t, playing) {
    const act = new Set();
    S.project.clips.forEach((c) => {
      if (c.track === 'text' || c.track === 'audio' || t < c.start || t >= c.start + c.dur) return;
      const m = ST.getMedia(c.mediaId); if (!m || m.kind !== 'video') return;
      const rt = VE.media.runtime[m.id]; if (!rt || rt.gen || !rt.el || rt.error) return;
      const v = rt.el; act.add(v);
      const want = Math.min(c.in + (t - c.start) * c.speed, Math.max(0, (v.duration || 1e9) - 0.01));
      if (playing) {
        if (Math.abs(v.currentTime - want) > 0.35) v.currentTime = want;
        if (v.playbackRate !== c.speed) v.playbackRate = c.speed;
        if (v.paused) v.play().catch(() => {});
      } else {
        if (!v.paused) v.pause();
        if (Math.abs(v.currentTime - want) > 0.03) v.currentTime = want;
      }
    });
    Object.keys(VE.media.runtime).forEach((id) => {
      const rt = VE.media.runtime[id];
      if (rt.el && rt.el.tagName === 'VIDEO' && !act.has(rt.el) && !rt.el.paused) rt.el.pause();
    });
  }
  function renderNow() {
    if (!g) return;
    syncVideos(S.playhead, S.playing);
    VE.renderer.renderFrame(g, canvas.width, canvas.height, S.playhead, { selectedId: S.selection });
  }

  function tick() {
    if (!S.playing) return;
    const t = startT + (performance.now() - startPerf) / 1000, end = ST.duration();
    if (t >= end) { ST.setPlayhead(end); renderNow(); pause(); return; }
    ST.setPlayhead(t); renderNow();
    raf = requestAnimationFrame(tick);
  }
  function play() {
    const end = ST.duration();
    if (end <= 0) { VE.toast('Add a clip to the timeline first', 'warn'); return; }
    if (S.playhead >= end - 0.02) ST.setPlayhead(0);
    S.playing = true; startT = S.playhead; startPerf = performance.now();
    VE.audio.play(startT);
    VE.bus.emit('transport'); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
  }
  function pause() {
    if (!S.playing) { VE.audio.stop(); return; }
    S.playing = false; cancelAnimationFrame(raf); VE.audio.stop();
    VE.bus.emit('transport'); requestRender();
  }
  const toggle = () => (S.playing ? pause() : play());
  function seek(t) {
    t = VE.clamp(Math.round(t * ST.FPS) / ST.FPS, 0, ST.duration());
    ST.setPlayhead(t);
    if (S.playing) { startT = t; startPerf = performance.now(); VE.audio.play(t); }
  }
  const step = (frames) => { pause(); seek(S.playhead + frames / ST.FPS); };

  function initCanvas() {
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const d = ST.dims(), r = canvas.getBoundingClientRect();
      const toP = (ev) => [(ev.clientX - r.left) / r.width * d.w, (ev.clientY - r.top) / r.height * d.h];
      const [px, py] = toP(e);
      const hit = VE.renderer.hitTest(px, py, S.playhead);
      ST.select(hit ? hit.id : null);
      if (!hit) return;
      const id = hit.id, ox = hit.x, oy = hit.y, key = 'g:canvas:' + id + ':' + Date.now();
      let moved = false;
      const move = (ev) => {
        const [qx, qy] = toP(ev);
        if (!moved && Math.hypot(qx - px, qy - py) < 3) return;
        moved = true;
        ST.mutate((p) => { const c = p.clips.find((x) => x.id === id); if (c) { c.x = Math.round(ox + qx - px); c.y = Math.round(oy + qy - py); } }, key);
      };
      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); ST.endGesture(); };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    });
  }

  function init() {
    canvas = document.getElementById('previewCanvas'); wrap = document.getElementById('canvasWrap'); stage = document.getElementById('stage');
    g = canvas.getContext('2d');
    new ResizeObserver(fitStage).observe(stage);
    initCanvas(); resize();
    VE.bus.on('playhead', () => { if (!S.playing) requestRender(); });
    VE.bus.on('selection', requestRender);
    VE.bus.on('project', () => {
      resize();
      if (S.playing) { clearTimeout(audioTimer); audioTimer = setTimeout(() => { if (S.playing) { startT = S.playhead; startPerf = performance.now(); VE.audio.play(S.playhead); } }, 150); }
    });
    VE.bus.on('media', requestRender);
  }

  VE.playback = { init, play, pause, toggle, seek, step, requestRender, renderNow, resize, syncVideos };
})();
