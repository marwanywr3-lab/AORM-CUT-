/* timeline.js — multi-track timeline UI: drag, trim, split, snap, zoom, drop */
(function () {
  'use strict';
  const VE = window.VE, S = VE.store.state, ST = VE.store, h = VE.h;
  const LANE_H = 52, SNAP_PX = 8;
  let headsEl, btnLayer, builtLayers = 0, root, scroll, content, ruler, lanesEl, playheadEl, snapLine, ghost, zoomLabel, btnSnap, rulerKey = '';
  const laneEls = {}, clipEls = new Map();

  const xToTime = (clientX) => (clientX - content.getBoundingClientRect().left) / S.zoom;

  /* ---------- build ---------- */
  function build() {
    root = document.getElementById('timeline'); root.innerHTML = '';
    const btn = (icon, label, cmd, onclick) => h('button', { class: 'tl-btn', 'data-cmd': cmd, onclick: onclick || (() => VE.keys.run(cmd)) },
      h('span', { html: VE.icon(icon, 15) }), label ? h('span', { class: 'lbl' }, label) : null);
    btnSnap = btn('magnet', 'Snap', 'snap', toggleSnap);
    btnLayer = btn('layers', 'Add layer', 'addLayer');
    zoomLabel = h('span', { class: 'tl-zoom' });
    const toolbar = h('div', { class: 'tl-toolbar' },
      h('div', { class: 'tl-group' },
        btn('scissors', 'Split', 'split', doSplit), btn('trimstart', '', 'trimStart'), btn('trimend', '', 'trimEnd'),
        h('span', { class: 'tl-sep' }), btn('copy', '', 'copy'), btn('paste', '', 'paste'), btn('duplicate', '', 'duplicate'),
        btn('trash', 'Delete', 'delete', doDelete),
        h('span', { class: 'tl-sep' }), btnLayer, btnSnap),
      h('div', { class: 'tl-group' },
        btn('zoomout', '', 'zoomOut'), zoomLabel, btn('zoomin', '', 'zoomIn'), btn('fit', 'Fit', 'fit', fit),
        h('span', { class: 'tl-sep' }), btn('keyboard', '', 'keys')));

    headsEl = h('div', { class: 'tl-heads' });
    lanesEl = h('div', { class: 'tl-lanes' });
    ruler = h('div', { class: 'tl-ruler' });
    const grip = h('div', { class: 'tl-ph-grip' });
    playheadEl = h('div', { class: 'tl-playhead' }, grip);
    snapLine = h('div', { class: 'tl-snapline', hidden: true });
    ghost = h('div', { class: 'tl-ghost', hidden: true });
    content = h('div', { class: 'tl-content' }, ruler, lanesEl, snapLine, ghost, playheadEl);
    scroll = h('div', { class: 'tl-scroll' }, content);
    root.append(toolbar, h('div', { class: 'tl-body' }, headsEl, scroll));
    buildTracks();

    ruler.addEventListener('pointerdown', (e) => { if (e.button === 0) scrubStart(e); });
    grip.addEventListener('pointerdown', (e) => { if (e.button === 0) { e.stopPropagation(); scrubStart(e); } });
    scroll.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(S.zoom * Math.exp(-e.deltaY * 0.0025), e.clientX - scroll.getBoundingClientRect().left); }
      else if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { scroll.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
    new ResizeObserver(() => { updateWidth(); renderRuler(); }).observe(scroll);

    VE.bus.on('project', () => { if (builtLayers !== S.project.layers) buildTracks(); updateWidth(); renderRuler(); renderClips(); updateHeads(); });
    VE.bus.on('media', renderClips);
    VE.bus.on('selection', () => clipEls.forEach((el, id) => el.classList.toggle('sel', id === S.selection)));
    VE.bus.on('playhead', updatePlayhead);
    renderAll();
  }

  function buildTracks() {
    headsEl.innerHTML = ''; lanesEl.innerHTML = '';
    Object.keys(laneEls).forEach((k) => delete laneEls[k]);
    headsEl.appendChild(h('div', { class: 'tl-head-ruler' }, 'Tracks'));
    ST.trackList().forEach((t) => {
      const head = h('div', { class: 'tl-head ' + t.id, 'data-track': t.id }, h('span', { html: VE.icon(t.icon, 15) }),
        h('div', { class: 'tl-head-txt' }, h('b', {}, t.short), h('span', {}, t.label)));
      if (ST.isVisual(t.id) && t.id !== 'video') head.appendChild(h('button', { class: 'tl-x', hidden: true, title: 'Remove this empty layer', 'aria-label': 'Remove layer', html: VE.icon('x', 12), onclick: () => ST.removeTopLayer() }));
      headsEl.appendChild(head);
      const l = h('div', { class: 'tl-lane ' + t.id, 'data-track': t.id });
      laneEls[t.id] = l; lanesEl.appendChild(l); bindLane(l, t.id);
    });
    builtLayers = S.project.layers;
    clipEls.forEach((el) => { el.remove(); });
  }
  function updateHeads() {
    const top = ST.VISUAL[S.project.layers - 1], empty = !S.project.clips.some((c) => c.track === top);
    headsEl.querySelectorAll('.tl-x').forEach((b) => { b.hidden = !(b.parentNode.dataset.track === top && empty); });
    btnLayer.disabled = S.project.layers >= ST.MAX_LAYERS;
  }

  /* ---------- rendering ---------- */
  function updateWidth() {
    const w = Math.max(scroll.clientWidth, (Math.max(ST.duration(), 20) + 8) * S.zoom);
    content.style.width = w + 'px';
  }
  function tickLabel(t, major) {
    t = Math.round(t * 100) / 100;
    const m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (major < 1 ? (s < 10 ? '0' : '') + s.toFixed(1) : String(Math.round(s)).padStart(2, '0'));
  }
  function renderRuler() {
    const width = parseFloat(content.style.width) || 0;
    const key = width + ':' + S.zoom;
    if (key === rulerKey) return; rulerKey = key;
    const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
    const major = steps.find((s) => s * S.zoom >= 80) || 600, minor = major / 5;
    const n = Math.min(4000, Math.ceil(width / S.zoom / minor));
    let html = '';
    for (let i = 0; i <= n; i++) {
      const isMajor = i % 5 === 0;
      if (!isMajor && minor * S.zoom < 9) continue;
      html += '<i class="tick' + (isMajor ? ' major' : '') + '" style="left:' + (i * minor * S.zoom).toFixed(1) + 'px">' + (isMajor ? '<span>' + tickLabel(i * minor, major) + '</span>' : '') + '</i>';
    }
    ruler.innerHTML = html;
  }
  function createClipEl(c) {
    const el = h('div', { class: 'clip ' + c.track, 'data-id': c.id },
      h('div', { class: 'clip-handle l' }), h('div', { class: 'clip-handle r' }));
    el._thumb = h('div', { class: 'clip-thumb' });
    el._wave = h('canvas', { class: 'clip-wave', height: 44 });
    el._label = h('span', { class: 'clip-label' }); el._meta = h('span', { class: 'clip-meta' });
    const body = h('div', { class: 'clip-body' }, el._label, el._meta);
    el.insertBefore(el._wave, el.firstChild); el.insertBefore(el._thumb, el.firstChild); el.insertBefore(body, el.lastChild);
    if (c.track !== 'audio') el._wave.hidden = true;
    el.addEventListener('pointerdown', onClipDown);
    return el;
  }
  function drawWave(el, c, m, w) {
    const rt = m && VE.media.runtime[m.id];
    if (!rt || !rt.peaks) return;
    const cw = Math.min(Math.floor(w), 3000), key = [cw, c.in, c.dur, c.speed, c.volume, rt.peaks.length].join(':');
    if (el._waveKey === key) return; el._waveKey = key;
    const cv = el._wave; cv.width = cw; cv.height = 44;
    const g = cv.getContext('2d'); g.clearRect(0, 0, cw, 44); g.fillStyle = 'rgba(255,255,255,.72)';
    for (let x = 0; x < cw; x += 2) {
      const i = Math.floor((c.in + (x / cw) * c.dur * c.speed) * 50);
      const v = Math.min(1, (rt.peaks[i] || 0) * (c.volume / 100) * 1.2), hh = Math.max(1, v * 20);
      g.fillRect(x, 22 - hh, 1.4, hh * 2);
    }
  }
  function updateClipEl(el, c) {
    const m = ST.getMedia(c.mediaId), w = Math.max(6, c.dur * S.zoom), rt = m && VE.media.runtime[m.id];
    el.style.left = c.start * S.zoom + 'px'; el.style.width = w + 'px';
    el.classList.toggle('text', c.track === 'text'); el.classList.toggle('audio', c.track === 'audio');
    el.classList.toggle('video', c.track === 'video'); el.classList.toggle('layer', c.track !== 'video' && ST.isVisual(c.track));
    el.classList.toggle('sel', c.id === S.selection);
    el.classList.toggle('image', !!m && m.kind === 'image');
    el.classList.toggle('muted', !!c.mute);
    el._label.textContent = c.track === 'text' ? String(c.text.content || '').replace(/\n/g, ' ') || 'Empty text' : m ? m.name : 'Missing media';
    el._meta.textContent = (c.speed !== 1 ? c.speed + '×  ' : '') + VE.round(c.dur, 2) + 's';
    const th = (rt && rt.thumb) || '';
    if (el._thumbSrc !== th) { el._thumbSrc = th; el._thumb.style.backgroundImage = th ? 'url(' + th + ')' : 'none'; }
    if (c.track === 'audio') drawWave(el, c, m, w);
  }
  function renderClips() {
    const seen = new Set();
    S.project.clips.forEach((c) => {
      seen.add(c.id);
      let el = clipEls.get(c.id);
      if (!el) { el = createClipEl(c); clipEls.set(c.id, el); }
      if (el.parentNode !== laneEls[c.track]) laneEls[c.track].appendChild(el);
      updateClipEl(el, c);
    });
    clipEls.forEach((el, id) => { if (!seen.has(id)) { el.remove(); clipEls.delete(id); } });
  }
  function updatePlayhead() {
    const x = S.playhead * S.zoom;
    playheadEl.style.transform = 'translateX(' + x + 'px)';
    if (S.playing) {
      const sl = scroll.scrollLeft, vw = scroll.clientWidth;
      if (x > sl + vw - 30) scroll.scrollLeft = x - vw * 0.15;
      else if (x < sl) scroll.scrollLeft = Math.max(0, x - 40);
    }
  }
  function renderAll() {
    updateWidth(); rulerKey = ''; renderRuler(); renderClips(); updatePlayhead();
    zoomLabel.textContent = Math.round(S.zoom / 80 * 100) + '%';
    btnSnap.classList.toggle('on', S.snap);
  }

  /* ---------- zoom / snap / actions ---------- */
  function setZoom(z, anchor) {
    const old = S.zoom; z = VE.clamp(z, 10, 500);
    if (Math.abs(z - old) < 0.01) return;
    if (anchor == null) { const px = S.playhead * old - scroll.scrollLeft; anchor = px >= 0 && px <= scroll.clientWidth ? px : scroll.clientWidth / 2; }
    const tA = (scroll.scrollLeft + anchor) / old;
    S.zoom = z; renderAll(); scroll.scrollLeft = Math.max(0, tA * z - anchor); ST.saveSoon();
  }
  const zoomBy = (f) => setZoom(S.zoom * f);
  function fit() { setZoom((scroll.clientWidth - 40) / Math.max(ST.duration(), 1), 0); scroll.scrollLeft = 0; }
  function toggleSnap() { S.snap = !S.snap; btnSnap.classList.toggle('on', S.snap); ST.saveSoon(); }
  function doSplit() { if (!ST.splitAtPlayhead()) VE.toast('Place the playhead over a clip to split it', 'warn'); }
  function doDelete() { if (!S.selection) { VE.toast('Select a clip to delete', 'warn'); return; } ST.removeClip(S.selection); }

  function snapTargets(excludeId) {
    const pts = [0, S.playhead];
    S.project.clips.forEach((c) => { if (c.id !== excludeId) pts.push(c.start, c.start + c.dur); });
    return pts;
  }
  /* returns {shift, at}: shift to apply so the nearest edge lands on a target */
  function snapEdges(edges, excludeId) {
    if (!S.snap) return { shift: 0, at: null };
    const pts = snapTargets(excludeId), thr = SNAP_PX / S.zoom;
    let best = null;
    edges.forEach((e) => pts.forEach((p) => { const d = p - e; if (Math.abs(d) <= thr && (best === null || Math.abs(d) < Math.abs(best.shift))) best = { shift: d, at: p }; }));
    return best || { shift: 0, at: null };
  }
  function showSnap(at) {
    if (at == null) { snapLine.hidden = true; return; }
    snapLine.hidden = false; snapLine.style.left = at * S.zoom + 'px';
  }

  /* ---------- clip interactions ---------- */
  const VIS = { has: (t) => ST.isVisual(t) };
  function laneAt(y) {
    for (const id in laneEls) { const r = laneEls[id].getBoundingClientRect(); if (y >= r.top && y < r.bottom) return id; }
    return null;
  }
  function onClipDown(e) {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const el = e.currentTarget, id = el.dataset.id, c = ST.getClip(id); if (!c) return;
    ST.select(id);
    const mode = e.target.classList.contains('clip-handle') ? (e.target.classList.contains('l') ? 'l' : 'r') : 'move';
    let curTrack = c.track;
    const x0 = e.clientX, o = { track: c.track, start: c.start, dur: c.dur, in: c.in, speed: c.speed };
    const finite = isFinite(ST.srcLen(c)), len = ST.srcLen(c);
    const others = ST.clipsOf(c.track).filter((x) => x.id !== id);
    const prev = others.filter((x) => x.start + x.dur <= o.start + 1e-6).pop();
    const next = others.find((x) => x.start >= o.start + o.dur - 1e-6);
    const key = 'g:' + mode + ':' + id + ':' + Date.now();
    let moved = false;
    const move = (ev) => {
      const dx = ev.clientX - x0;
      if (!moved && Math.abs(dx) < 3) return;
      moved = true;
      const dt = dx / S.zoom; let snapAt = null;
      if (mode === 'move') {
        let s = Math.max(0, o.start + dt);
        const sn = snapEdges([s, s + o.dur], id); s += sn.shift; snapAt = sn.at;
        let tr = curTrack; const ln = laneAt(ev.clientY);
        if (ln && VIS.has(ln) && VIS.has(o.track)) tr = ln;
        s = VE.round(tr === o.track ? ST.resolveOverlap(tr, s, o.dur, id, o.start) : ST.findFreeStart(tr, s, o.dur, id), 4);
        curTrack = tr;
        ST.mutate((p) => { const cc = p.clips.find((x) => x.id === id); if (cc) { cc.start = s; cc.track = tr; } }, key);
      } else if (mode === 'l') {
        let s = o.start + dt; const sn = snapEdges([s], id); s += sn.shift; snapAt = sn.at;
        const minS = Math.max(0, prev ? prev.start + prev.dur : 0, finite ? o.start - o.in / o.speed : -Infinity);
        s = VE.round(VE.clamp(s, minS, o.start + o.dur - ST.MIN_DUR), 4);
        const d = s - o.start;
        ST.mutate((p) => { const cc = p.clips.find((x) => x.id === id); if (!cc) return; cc.start = s; cc.dur = VE.round(o.dur - d, 4); if (finite) cc.in = VE.round(Math.max(0, o.in + d * o.speed), 4); }, key);
      } else {
        let en = o.start + o.dur + dt; const sn = snapEdges([en], id); en += sn.shift; snapAt = sn.at;
        const maxE = Math.min(next ? next.start : Infinity, finite ? o.start + (len - o.in) / o.speed : Infinity);
        en = VE.clamp(en, o.start + ST.MIN_DUR, maxE);
        ST.mutate((p) => { const cc = p.clips.find((x) => x.id === id); if (cc) cc.dur = VE.round(en - o.start, 4); }, key);
      }
      showSnap(snapAt);
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); ST.endGesture(); showSnap(null); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  }

  function scrubStart(e) {
    const move = (ev) => VE.playback.seek(Math.max(0, xToTime(ev.clientX)));
    move(e);
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  }

  /* ---------- lanes: empty click, drag & drop ---------- */
  function dropInfo(e, laneTrack) {
    const m = VE.dragMediaId ? ST.getMedia(VE.dragMediaId) : null;
    const vis = ST.isVisual(laneTrack);
    const track = m ? (m.kind === 'audio' ? 'audio' : vis ? laneTrack : 'video') : laneTrack;
    const dur = m ? (m.kind === 'image' ? 4 : m.gen && m.kind === 'video' ? 6 : Math.max(0.5, m.duration || 4)) : 4;
    return { m, track, dur, t: Math.max(0, xToTime(e.clientX)) };
  }
  function bindLane(l, track) {
    l.addEventListener('pointerdown', (e) => { if (e.target !== l || e.button !== 0) return; ST.select(null); scrubStart(e); });
    l.addEventListener('dragover', (e) => {
      const types = Array.from(e.dataTransfer.types || []);
      if (types.indexOf('application/x-ves-media') < 0 && types.indexOf('Files') < 0) return;
      e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
      const d = dropInfo(e, track), tl = laneEls[d.track];
      ghost.hidden = false; ghost.style.left = d.t * S.zoom + 'px'; ghost.style.width = d.dur * S.zoom + 'px';
      ghost.style.top = tl.offsetTop + 4 + 'px';
    });
    l.addEventListener('dragleave', (e) => { if (!l.contains(e.relatedTarget)) ghost.hidden = true; });
    l.addEventListener('drop', async (e) => {
      e.preventDefault(); ghost.hidden = true;
      const d = dropInfo(e, track), lay = ST.isVisual(d.track) && d.track !== 'video' ? d.track : undefined;
      const id = e.dataTransfer.getData('application/x-ves-media') || VE.dragMediaId;
      VE.dragMediaId = null;
      if (id) { VE.media.addToTimeline(id, d.t, lay); return; }
      if (e.dataTransfer.files && e.dataTransfer.files.length) {
        const ids = await VE.media.importFiles(e.dataTransfer.files);
        let cur = d.t; ids.forEach((mid) => { const c = VE.media.addToTimeline(mid, cur, lay); if (c) cur = c.start + c.dur; });
      }
    });
  }

  VE.timeline = { build, doSplit, doDelete, zoomBy, fit, toggleSnap, renderAll };
})();
