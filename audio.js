/* audio.js — WebAudio playback engine + offline mixdown for export */
(function () {
  'use strict';
  const VE = window.VE;
  let ctx = null, master = null, sources = [];

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = VE.store.state.volume;
      master.connect(ctx.destination);
    }
    return ctx;
  }
  function bufferOf(c) {
    if (c.track === 'text' || c.mute || c.volume <= 0) return null;
    const m = VE.store.getMedia(c.mediaId); if (!m || m.kind === 'image') return null;
    const rt = VE.media.runtime[m.id];
    return (rt && rt.buffer) || null;
  }
  const hasAudio = () => VE.store.state.project.clips.some((c) => bufferOf(c));

  function envelope(c) {
    const v = c.volume / 100, fi = Math.min(c.fadeIn, c.dur), fo = Math.min(c.fadeOut, c.dur);
    return [[0, fi > 0 ? 0 : v], [fi, v], [c.dur - fo, v], [c.dur, fo > 0 ? 0 : v]];
  }
  function gainAt(c, lt) {
    const p = envelope(c);
    for (let i = 0; i < p.length - 1; i++) {
      const [t0, v0] = p[i], [t1, v1] = p[i + 1];
      if (lt >= t0 && lt <= t1) return t1 === t0 ? v1 : v0 + (v1 - v0) * (lt - t0) / (t1 - t0);
    }
    return p[p.length - 1][1];
  }
  function scheduleClip(actx, dest, c, buf, fromT, base) {
    const offs = Math.max(0, fromT - c.start);
    if (c.start + c.dur <= fromT) return null;
    const srcOff = c.in + offs * c.speed;
    if (srcOff >= buf.duration) return null;
    const when = base + Math.max(0, c.start - fromT);
    const play = Math.min((c.dur - offs) * c.speed, buf.duration - srcOff);
    const src = actx.createBufferSource(); src.buffer = buf; src.playbackRate.value = c.speed;
    const g = actx.createGain(); src.connect(g); g.connect(dest);
    g.gain.setValueAtTime(gainAt(c, offs), when);
    envelope(c).forEach(([lt, v]) => { if (lt > offs + 1e-6) g.gain.linearRampToValueAtTime(v, when + (lt - offs)); });
    src.start(when, srcOff, play);
    return src;
  }

  function play(fromT) {
    stop();
    if (!hasAudio()) return;
    ensure(); ctx.resume && ctx.resume();
    const base = ctx.currentTime + 0.03;
    VE.store.state.project.clips.forEach((c) => {
      const b = bufferOf(c); if (!b) return;
      const s = scheduleClip(ctx, master, c, b, fromT, base); if (s) sources.push(s);
    });
  }
  function stop() {
    sources.forEach((s) => { try { s.stop(); } catch (e) { /* already stopped */ } try { s.disconnect(); } catch (e) { /* noop */ } });
    sources = [];
  }
  function setVolume(v) { VE.store.state.volume = v; if (master) master.gain.value = v; }
  function setCapture(node) {
    ensure();
    try { master.disconnect(); } catch (e) { /* noop */ }
    master.connect(ctx.destination);
    if (node) master.connect(node);
  }
  async function mixOffline(duration, sr) {
    const off = new OfflineAudioContext(2, Math.max(1, Math.ceil(duration * sr)), sr);
    VE.store.state.project.clips.forEach((c) => {
      const b = bufferOf(c); if (b) scheduleClip(off, off.destination, c, b, 0, 0);
    });
    return off.startRendering();
  }

  VE.audio = { ensure, play, stop, setVolume, setCapture, mixOffline, hasAudio };
})();
