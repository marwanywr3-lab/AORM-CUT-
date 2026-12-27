/* inspector.js — property editor for the selected clip */
(function () {
  'use strict';
  const VE = window.VE, S = VE.store.state, ST = VE.store, h = VE.h;
  let body, builtFor = null, refreshers = [];

  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const setPath = (o, p, v) => { const ks = p.split('.'), last = ks.pop(); ks.reduce((a, k) => a[k], o)[last] = v; };

  function commit(path, val) {
    const id = S.selection; if (!id) return;
    ST.mutate((p) => {
      const c = p.clips.find((x) => x.id === id); if (!c) return;
      if (path === 'speed') {
        const old = c.speed; c.speed = val;
        if (isFinite(ST.srcLen(c))) {
          const span = c.dur * old, nxt = ST.clipsOf(c.track).find((x) => x.id !== id && x.start >= c.start + 1e-6);
          let nd = span / val; if (nxt) nd = Math.min(nd, nxt.start - c.start);
          c.dur = VE.round(Math.max(ST.MIN_DUR, nd), 4);
        }
        return;
      }
      setPath(c, path, val);
      if (path.indexOf('filter.') === 0) c.preset = 'custom';
    }, 'insp:' + id + ':' + path);
  }

  function slider(label, path, min, max, step, unit, def) {
    const range = h('input', { type: 'range', min, max, step }), num = h('input', { type: 'number', class: 'num', min, max, step });
    const lab = h('label', { title: 'Double-click to reset' }, label);
    const row = h('div', { class: 'field' }, lab, range, h('div', {}, num));
    range.addEventListener('input', () => { num.value = range.value; commit(path, parseFloat(range.value)); });
    num.addEventListener('input', () => {
      let v = parseFloat(num.value); if (isNaN(v)) return;
      v = VE.clamp(v, min, max); range.value = v; commit(path, v);
    });
    num.addEventListener('blur', () => { const c = ST.getClip(S.selection); if (c) num.value = VE.round(getPath(c, path), 2); });
    lab.addEventListener('dblclick', () => { if (def != null) commit(path, def); });
    refreshers.push((c) => { const v = getPath(c, path); range.value = v; if (document.activeElement !== num) num.value = VE.round(v, 2); });
    return row;
  }
  function section(title, resetFn, ...kids) {
    if (title === 'Fade' || title === 'Color & Filters') {
      const rb = resetFn ? h('button', { class: 'mini', onclick: (e) => { e.preventDefault(); e.stopPropagation(); resetFn(); } }, 'Reset') : null;
      return h('details', { class: 'sec' }, h('summary', { class: 'sec-h' }, h('span', {}, title + '  ▾'), rb), kids);
    }
    return h('div', { class: 'sec' }, h('div', { class: 'sec-h' }, h('span', {}, title), resetFn ? h('button', { class: 'mini', onclick: resetFn }, 'Reset') : null), kids);
  }
  function toggle(label, path) {
    const b = h('button', { class: 'toggle' }, label);
    b.addEventListener('click', () => { const c = ST.getClip(S.selection); if (c) commit(path, !getPath(c, path)); });
    refreshers.push((c) => b.classList.toggle('on', !!getPath(c, path)));
    return b;
  }
  function select(label, path, opts) {
    const sel = h('select', {}, opts.map(([v, t]) => h('option', { value: v }, t)));
    sel.addEventListener('change', () => commit(path, isNaN(+sel.value) || sel.value === '' ? sel.value : +sel.value));
    refreshers.push((c) => { sel.value = String(getPath(c, path)); });
    return h('div', { class: 'row' }, h('label', {}, label), sel);
  }
  function color(label, path) {
    const inp = h('input', { type: 'color' });
    inp.addEventListener('input', () => commit(path, inp.value));
    refreshers.push((c) => { inp.value = getPath(c, path); });
    return h('div', { class: 'row' }, h('label', {}, label), inp);
  }
  function resetPaths(map) {
    return () => { const id = S.selection; if (!id) return; ST.mutate((p) => { const c = p.clips.find((x) => x.id === id); if (c) Object.keys(map).forEach((k) => setPath(c, k, map[k])); }, 'reset:' + id + ':' + Date.now()); };
  }

  function emptyState() {
    const d = ST.dims(), p = S.project;
    return h('div', { class: 'empty' },
      h('h3', {}, 'No clip selected'),
      'Select a clip on the timeline or in the preview to edit its position, scale, rotation, opacity, speed, audio and filters.',
      h('div', { class: 'kv' },
        h('span', {}, 'Aspect'), h('span', {}, p.aspect), h('span', {}, 'Canvas'), h('span', {}, d.w + ' × ' + d.h),
        h('span', {}, 'Clips'), h('span', {}, String(p.clips.length)), h('span', {}, 'Length'), h('span', {}, VE.fmtDur(ST.duration()))),
      h('div', { class: 'sec-h', style: { marginTop: '16px' } }, h('span', {}, 'Shortcuts')),
      h('div', { class: 'keys' }, [['play', 'Play / pause'], ['split', 'Split at playhead'], ['trimStart', 'Trim start'], ['trimEnd', 'Trim end'], ['copy', 'Copy clip'], ['paste', 'Paste'], ['delete', 'Delete clip'], ['undo', 'Undo'], ['redo', 'Redo']].map(([id, t]) => { const k = VE.keys.hint(id); return k ? [h('kbd', {}, k), h('span', {}, t)] : null; })),
      h('button', { class: 'btn', style: { marginTop: '14px', width: '100%' }, onclick: () => VE.keys.open() }, h('span', { html: VE.icon('keyboard', 15) }), 'All shortcuts'));
  }

  function buildFor(c) {
    refreshers = [];
    const m = ST.getMedia(c.mediaId), kind = c.track === 'text' ? 'text' : m ? m.kind : 'video';
    const visual = kind !== 'audio', hasAudio = kind === 'audio' || (kind === 'video' && m && m.hasAudio);
    const frag = [];
    frag.push(h('div', { class: 'insp-head' }, h('span', { class: 'badge ' + kind, html: VE.icon(kind === 'text' ? 'type' : kind === 'audio' ? 'music' : kind === 'image' ? 'image' : 'film', 15) }),
      h('div', {}, h('b', { id: 'inspName' }, ''), h('small', { id: 'inspMeta' }, ''))));
    if (kind === 'text') {
      const ta = h('textarea', { rows: 3, spellcheck: 'false' });
      ta.addEventListener('input', () => commit('text.content', ta.value));
      refreshers.push((cc) => { if (document.activeElement !== ta) ta.value = cc.text.content; });
      frag.push(section('Text', null, ta,
        select('Font', 'text.font', [['sans', 'Sans'], ['serif', 'Serif'], ['mono', 'Monospace'], ['display', 'Display'], ['rounded', 'Rounded']]),
        slider('Size', 'text.size', 12, 300, 1, '', 80),
        select('Weight', 'text.weight', [['400', 'Regular'], ['600', 'Semibold'], ['700', 'Bold'], ['800', 'Extra bold']]),
        h('div', { class: 'row' }, h('label', {}, 'Color'), (() => { const i = color('', 'text.color'); return i.lastChild; })(), toggle('Background', 'text.bg'), toggle('Shadow', 'text.shadow')),
        color('Box color', 'text.bgColor')));
    }
    if (visual) {
      frag.push(section('Transform', resetPaths({ x: 0, y: 0, scale: 100, rotation: 0, opacity: 100 }),
        slider('Position X', 'x', -1500, 1500, 1, 'px', 0), slider('Position Y', 'y', -1500, 1500, 1, 'px', 0),
        slider('Scale', 'scale', 10, 400, 1, '%', 100), slider('Rotation', 'rotation', -180, 180, 1, '°', 0),
        slider('Opacity', 'opacity', 0, 100, 1, '%', 100),
        kind === 'video' || kind === 'image' ? select('Fit', 'fit', [['fit', 'Fit (letterbox)'], ['fill', 'Fill (crop)']]) : null));
    }
    if (kind === 'video' || kind === 'audio') frag.push(section('Speed', null, slider('Speed', 'speed', 0.5, 2, 0.05, '×', 1)));
    if (hasAudio) frag.push(section('Audio', null, slider('Volume', 'volume', 0, 200, 1, '%', 100), h('div', { class: 'row' }, toggle('Mute', 'mute'))));
    frag.push(section('Fade', null, slider('Fade in', 'fadeIn', 0, 5, 0.1, 's', 0), slider('Fade out', 'fadeOut', 0, 5, 0.1, 's', 0)));
    if (kind === 'video' || kind === 'image') {
      const chips = h('div', { class: 'preset-row' }, VE.PRESETS.map((p) => {
        const b = h('button', { class: 'chip', 'data-p': p.id, onclick: () => applyPreset(p.id) }, p.name); return b;
      }));
      refreshers.push((cc) => chips.querySelectorAll('.chip').forEach((b) => b.classList.toggle('on', b.dataset.p === cc.preset)));
      frag.push(section('Color & Filters', () => applyPreset('none'), chips,
        slider('Brightness', 'filter.brightness', 0, 200, 1, '%', 100), slider('Contrast', 'filter.contrast', 0, 200, 1, '%', 100),
        slider('Saturation', 'filter.saturate', 0, 250, 1, '%', 100), slider('Hue', 'filter.hue', -180, 180, 1, '°', 0),
        slider('Blur', 'filter.blur', 0, 20, 0.5, 'px', 0), slider('Grayscale', 'filter.grayscale', 0, 100, 1, '%', 0), slider('Sepia', 'filter.sepia', 0, 100, 1, '%', 0)));
    }
    body.innerHTML = ''; frag.forEach((n) => n && body.appendChild(n));
    builtFor = c.id + ':' + kind;
  }
  function applyPreset(id) {
    const sid = S.selection; if (!sid) { VE.toast('Select a video or image clip first', 'warn'); return; }
    ST.mutate((p) => { const c = p.clips.find((x) => x.id === sid); if (c && c.track !== 'text' && c.track !== 'audio') { c.filter = ST.presetFilter(id); c.preset = id; } }, 'preset:' + sid + ':' + Date.now());
  }

  function refresh() {
    const c = ST.getClip(S.selection);
    if (!c) { if (builtFor !== null) { builtFor = null; } body.innerHTML = ''; body.appendChild(emptyState()); return; }
    const m = ST.getMedia(c.mediaId), kind = c.track === 'text' ? 'text' : m ? m.kind : 'video';
    if (builtFor !== c.id + ':' + kind) buildFor(c);
    refreshers.forEach((f) => f(c));
    const n = document.getElementById('inspName'), meta = document.getElementById('inspMeta');
    if (n) n.textContent = c.track === 'text' ? 'Text overlay' : m ? m.name : 'Missing media';
    if (meta) meta.textContent = VE.fmtTimecode(c.start, 30) + '  ·  ' + VE.round(c.dur, 2) + 's';
  }
  const lastEmpty = { v: false };
  function init() {
    body = document.getElementById('inspectorBody');
    VE.bus.on('selection', () => { if (!S.selection) { lastEmpty.v = false; } refresh(); });
    VE.bus.on('project', refresh);
    VE.bus.on('keys', refresh);
    refresh();
  }
  VE.inspector = { init, applyPreset, commit };
})();
