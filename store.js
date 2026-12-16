/* store.js — project state, undo/redo history, persistence */
(function () {
  'use strict';
  const VE = window.VE;

  const ASPECTS = { '16:9': { w: 1280, h: 720 }, '9:16': { w: 720, h: 1280 }, '1:1': { w: 1080, h: 1080 } };
  const VISUAL = ['video', 'overlay', 'v3', 'v4', 'v5', 'v6', 'v7'], MAX_LAYERS = 7;
  const isVisual = (t) => VISUAL.indexOf(t) >= 0;
  function trackList() {
    const vis = VISUAL.slice(0, state.project.layers).map((id, i) => ({ id, label: i === 0 ? 'Video / Image' : 'Layer ' + (i + 1), short: 'V' + (i + 1), icon: i === 0 ? 'film' : 'layers' })).reverse();
    return [{ id: 'text', label: 'Text', short: 'T1', icon: 'type' }].concat(vis, [{ id: 'audio', label: 'Audio', short: 'A1', icon: 'music' }]);
  }
  const MIN_DUR = 0.1, FPS = 30, LS_KEY = 'ves.project.v1';

  const PRESETS = [
    { id: 'none', name: 'Original', f: {} },
    { id: 'vivid', name: 'Vivid', f: { saturate: 145, contrast: 110 } },
    { id: 'noir', name: 'Noir', f: { grayscale: 100, contrast: 130, brightness: 95 } },
    { id: 'warm', name: 'Warm', f: { sepia: 28, saturate: 120, hue: -8, brightness: 105 } },
    { id: 'cool', name: 'Cool', f: { hue: 14, saturate: 110, brightness: 102, contrast: 105 } },
    { id: 'vintage', name: 'Vintage', f: { sepia: 60, contrast: 90, brightness: 105, saturate: 85 } },
    { id: 'faded', name: 'Faded', f: { contrast: 85, brightness: 112, saturate: 75 } },
    { id: 'cinematic', name: 'Cinematic', f: { contrast: 122, saturate: 90, brightness: 92, hue: -6 } },
    { id: 'dream', name: 'Dreamy', f: { blur: 2, brightness: 112, saturate: 125 } },
  ];

  const defaultFilter = () => ({ brightness: 100, contrast: 100, saturate: 100, hue: 0, blur: 0, grayscale: 0, sepia: 0 });
  const defaultText = () => ({ content: 'Your text', font: 'sans', size: 80, weight: 700, color: '#ffffff', bg: false, bgColor: '#000000', shadow: true });
  const presetFilter = (id) => { const p = PRESETS.find((x) => x.id === id); return Object.assign(defaultFilter(), p ? p.f : {}); };

  function makeClip(track, over) {
    const c = Object.assign({
      id: VE.uid('clip'), track, mediaId: null, start: 0, dur: 5, in: 0, speed: 1,
      x: 0, y: 0, scale: 100, rotation: 0, opacity: 100, fit: 'fit',
      volume: 100, mute: false, fadeIn: 0, fadeOut: 0,
      filter: defaultFilter(), preset: 'none', text: null,
    }, over || {});
    c.filter = Object.assign(defaultFilter(), c.filter || {});
    if (track === 'text') c.text = Object.assign(defaultText(), c.text || {});
    return c;
  }
  const normalizeClip = (c) => makeClip(c.track || 'video', c);

  const state = {
    project: { title: 'Untitled Project', aspect: '16:9', media: [], clips: [], layers: 1 },
    selection: null, playhead: 0, playing: false, zoom: 80, snap: true, volume: 1,
  };

  let past = [], future = [], lastKey = null, lastTime = 0;
  const snapshot = () => JSON.stringify({ aspect: state.project.aspect, clips: state.project.clips });
  const restore = (s) => { const o = JSON.parse(s); state.project.aspect = o.aspect; state.project.clips = o.clips; };

  const getClip = (id) => state.project.clips.find((c) => c.id === id) || null;
  const getMedia = (id) => state.project.media.find((m) => m.id === id) || null;
  const clipsOf = (track) => state.project.clips.filter((c) => c.track === track).sort((a, b) => a.start - b.start);
  const duration = () => state.project.clips.reduce((m, c) => Math.max(m, c.start + c.dur), 0);
  const dims = () => ASPECTS[state.project.aspect] || ASPECTS['16:9'];
  function srcLen(c) {
    const m = getMedia(c.mediaId);
    return m && (m.kind === 'video' || m.kind === 'audio') && m.duration > 0 ? m.duration : Infinity;
  }

  function save() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ v: 1, project: state.project, zoom: state.zoom, snap: state.snap, volume: state.volume }));
    } catch (e) { /* storage unavailable */ }
  }
  const saveSoon = VE.debounce(save, 250);

  function ensureLayers() {
    const need = state.project.clips.reduce((m, c) => Math.max(m, VISUAL.indexOf(c.track) + 1), 1);
    if (!(state.project.layers >= need)) state.project.layers = need;
    state.project.layers = Math.min(MAX_LAYERS, state.project.layers);
  }
  function addLayer() {
    if (state.project.layers >= MAX_LAYERS) return false;
    state.project.layers++; saveSoon(); VE.bus.emit('project'); return true;
  }
  function removeTopLayer() {
    const top = VISUAL[state.project.layers - 1];
    if (state.project.layers <= 1 || state.project.clips.some((c) => c.track === top)) return false;
    state.project.layers--; saveSoon(); VE.bus.emit('project'); return true;
  }
  function overlayTarget() { if (state.project.layers === 1) addLayer(); return VISUAL[state.project.layers - 1]; }
  function changed() {
    ensureLayers();
    if (state.selection && !getClip(state.selection)) state.selection = null;
    saveSoon();
    VE.bus.emit('project');
    VE.bus.emit('selection');
  }

  function mutate(fn, key) {
    const now = Date.now();
    const co = key && key === lastKey && (key.indexOf('g:') === 0 || now - lastTime < 900);
    if (!co) { past.push(snapshot()); if (past.length > 150) past.shift(); future = []; }
    lastKey = key || null; lastTime = now;
    fn(state.project);
    changed();
  }
  const endGesture = () => { lastKey = null; };
  function undo() { if (!past.length) return; future.push(snapshot()); restore(past.pop()); lastKey = null; changed(); }
  function redo() { if (!future.length) return; past.push(snapshot()); restore(future.pop()); lastKey = null; changed(); }
  const canUndo = () => past.length > 0;
  const canRedo = () => future.length > 0;

  function select(id) { if (state.selection === id) return; state.selection = id; VE.bus.emit('selection'); }
  function setPlayhead(t) { state.playhead = Math.max(0, t); VE.bus.emit('playhead'); }

  function findFreeStart(track, desired, dur, ignoreId) {
    const list = clipsOf(track).filter((c) => c.id !== ignoreId);
    let s = Math.max(0, desired);
    for (const c of list) {
      if (s + dur <= c.start + 1e-6) break;
      if (s < c.start + c.dur - 1e-6) s = c.start + c.dur;
    }
    return VE.round(s, 4);
  }
  function resolveOverlap(track, start, dur, ignoreId, fallback) {
    const others = clipsOf(track).filter((c) => c.id !== ignoreId);
    start = Math.max(0, start);
    const hits = (s) => others.some((c) => s < c.start + c.dur - 1e-6 && s + dur > c.start + 1e-6);
    if (!hits(start)) return start;
    let best = null;
    const cands = [];
    others.forEach((c) => { cands.push(c.start - dur, c.start + c.dur); });
    for (const s of cands) {
      if (s < 0 || hits(s)) continue;
      if (best === null || Math.abs(s - start) < Math.abs(best - start)) best = s;
    }
    return best === null ? fallback : best;
  }

  function addClip(clip) { mutate((p) => { p.clips.push(clip); }); select(clip.id); return clip; }
  function removeClip(id) { mutate((p) => { p.clips = p.clips.filter((c) => c.id !== id); }); }

  function splitAtPlayhead() {
    const t = state.playhead, EPS = 0.04;
    const inside = (c) => t > c.start + EPS && t < c.start + c.dur - EPS;
    let targets = [];
    const sel = getClip(state.selection);
    if (sel && inside(sel)) targets = [sel.id];
    else targets = state.project.clips.filter(inside).map((c) => c.id);
    if (!targets.length) return 0;
    let firstRight = null;
    mutate((p) => {
      targets.forEach((id) => {
        const c = p.clips.find((x) => x.id === id);
        const lt = t - c.start;
        const r = JSON.parse(JSON.stringify(c));
        r.id = VE.uid('clip'); r.start = VE.round(t, 4); r.dur = VE.round(c.dur - lt, 4);
        r.in = VE.round(c.in + lt * c.speed, 4); r.fadeIn = 0;
        c.dur = VE.round(lt, 4); c.fadeOut = 0;
        p.clips.push(r);
        if (!firstRight) firstRight = r.id;
      });
    });
    select(firstRight);
    return targets.length;
  }

  function setAspect(a) { if (!ASPECTS[a] || a === state.project.aspect) return; mutate((p) => { p.aspect = a; }, 'aspect'); }
  function setTitle(t) { state.project.title = t; saveSoon(); }
  function addMedia(m) { state.project.media.push(m); saveSoon(); VE.bus.emit('media'); }
  function replaceClips(clips) { mutate((p) => { p.clips = clips; }); state.selection = null; setPlayhead(0); }

  function load() {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (!raw) return false;
      const o = JSON.parse(raw);
      if (!o || !o.project || !Array.isArray(o.project.clips)) return false;
      const p = o.project;
      state.project = {
        title: p.title || 'Untitled Project', aspect: ASPECTS[p.aspect] ? p.aspect : '16:9',
        media: Array.isArray(p.media) ? p.media : [], clips: p.clips.map(normalizeClip), layers: VE.clamp(+p.layers || 1, 1, MAX_LAYERS),
      };
      ensureLayers();
      if (o.zoom) state.zoom = VE.clamp(o.zoom, 10, 500);
      if (typeof o.snap === 'boolean') state.snap = o.snap;
      if (typeof o.volume === 'number') state.volume = VE.clamp(o.volume, 0, 1);
      return true;
    } catch (e) { return false; }
  }

  VE.PRESETS = PRESETS;
  VE.store = {
    state, ASPECTS, trackList, VISUAL, MAX_LAYERS, isVisual, addLayer, removeTopLayer, overlayTarget, MIN_DUR, FPS, makeClip, defaultFilter, defaultText, presetFilter,
    getClip, getMedia, clipsOf, duration, dims, srcLen, mutate, endGesture, undo, redo, canUndo, canRedo,
    select, setPlayhead, findFreeStart, resolveOverlap, addClip, removeClip, splitAtPlayhead,
    setAspect, setTitle, addMedia, replaceClips, load, save, saveSoon,
  };
})();
