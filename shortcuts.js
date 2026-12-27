/* shortcuts.js — editing commands, editable keyboard shortcuts, shortcuts dialog */
(function () {
  'use strict';
  const VE = window.VE, S = VE.store.state, ST = VE.store, h = VE.h;
  const LS_KEY = 'ves.keys.v1', $ = (id) => document.getElementById(id);
  const MAC = /Mac|iPhone|iPad/.test(navigator.platform || '');
  const frame = () => 1 / ST.FPS, near = 0.04;

  /* ---------- editing helpers ---------- */
  let clipboard = null, shuttleRate = 0, shuttleRaf = 0, shuttleAt = 0, shuttleT = 0;
  const selected = (msg) => { const c = ST.getClip(S.selection); if (!c) VE.toast(msg || 'Select a clip first', 'warn'); return c; };
  const edit = (id, fn, key) => ST.mutate((p) => { const c = p.clips.find((x) => x.id === id); if (c) fn(c, p); }, key);
  const under = () => {
    const order = ['text'].concat(ST.VISUAL.slice().reverse(), ['audio']), t = S.playhead + 1e-6;
    return S.project.clips.filter((c) => t >= c.start && t < c.start + c.dur).sort((a, b) => order.indexOf(a.track) - order.indexOf(b.track));
  };
  /* the clip a trim applies to: the selected one if the playhead is on it, else the main video, else whatever is there */
  function trimTarget() {
    const inside = (c) => c && S.playhead > c.start + near && S.playhead < c.start + c.dur - near;
    const sel = ST.getClip(S.selection); if (inside(sel)) return sel;
    const list = under().filter(inside), c = list.find((x) => x.track === 'video') || list[0];
    if (!c) VE.toast('Place the playhead over a clip to trim it', 'warn');
    return c;
  }
  const closeGap = (p, track, from, by, skip) => p.clips.forEach((x) => { if (x.track === track && x.id !== skip && x.start >= from - 1e-4) x.start = VE.round(Math.max(0, x.start - by), 4); });

  function trimStart() {
    const c = trimTarget(); if (!c) return;
    const cut = S.playhead - c.start, end = c.start + c.dur, at = c.start;
    edit(c.id, (x, p) => { if (isFinite(ST.srcLen(x))) x.in = VE.round(x.in + cut * x.speed, 4); x.dur = VE.round(x.dur - cut, 4); closeGap(p, x.track, end, cut, x.id); });
    ST.select(c.id); VE.playback.seek(at);
  }
  function trimEnd() {
    const c = trimTarget(); if (!c) return;
    const keep = S.playhead - c.start, end = c.start + c.dur, cut = c.dur - keep;
    edit(c.id, (x, p) => { x.dur = VE.round(keep, 4); closeGap(p, x.track, end, cut, x.id); });
    ST.select(c.id);
  }
  function rippleDelete() {
    const c = selected('Select a clip to delete'); if (!c) return;
    ST.mutate((p) => { p.clips = p.clips.filter((x) => x.id !== c.id); closeGap(p, c.track, c.start + c.dur, c.dur); });
  }
  function splitAll() { const s = S.selection; S.selection = null; if (!ST.splitAtPlayhead()) { S.selection = s; VE.toast('Place the playhead over a clip to split it', 'warn'); } }
  function copy(quiet) { const c = selected('Select a clip to copy'); if (!c) return null; clipboard = JSON.stringify(c); if (quiet !== true) VE.toast('Clip copied'); return c; }
  function cut() { const c = copy(true); if (c) ST.removeClip(c.id); }
  function put(json, at) {
    const o = JSON.parse(json);
    if (o.mediaId && !ST.getMedia(o.mediaId)) { VE.toast('The media for this clip was removed', 'warn'); return; }
    o.id = VE.uid('clip'); o.start = ST.findFreeStart(o.track, at, o.dur); ST.addClip(ST.makeClip(o.track, o));
  }
  function paste() { if (!clipboard) { VE.toast('Copy a clip first', 'warn'); return; } put(clipboard, S.playhead); }
  function duplicate() { const c = selected('Select a clip to duplicate'); if (c) put(JSON.stringify(c), c.start + c.dur); }
  function pasteLook() {
    const c = clipboard && selected(); if (!clipboard) VE.toast('Copy a clip first', 'warn'); if (!c) return;
    const o = JSON.parse(clipboard), keys = ['opacity', 'volume', 'mute', 'fadeIn', 'fadeOut'];
    if (c.track !== 'audio' && o.track !== 'audio') keys.push('x', 'y', 'scale', 'rotation', 'fit', 'filter', 'preset');
    edit(c.id, (x) => { keys.forEach((k) => { x[k] = o[k]; }); if (x.text && o.text) x.text = Object.assign({}, o.text, { content: x.text.content }); });
  }
  function nudge(n) {
    const c = selected(); if (!c) return;
    const s = ST.resolveOverlap(c.track, VE.round(Math.max(0, c.start + n * frame()), 4), c.dur, c.id, c.start);
    if (Math.abs(s - c.start) <= Math.abs(n) * frame() + 1e-3) edit(c.id, (x) => { x.start = s; }, 'nudge:' + c.id);
  }
  function changeLayer(dir) {
    const c = selected(); if (!c) return;
    const i = ST.VISUAL.indexOf(c.track) + dir;
    if (!ST.isVisual(c.track)) { VE.toast('Only video and image clips can change layer', 'warn'); return; }
    if (i < 0 || i >= ST.MAX_LAYERS) return;
    const track = ST.VISUAL[i]; edit(c.id, (x) => { x.start = ST.findFreeStart(track, x.start, x.dur, x.id); x.track = track; });
  }
  function selectAtPlayhead() { const l = under(); if (!l.length) return ST.select(null); ST.select(l[(l.findIndex((c) => c.id === S.selection) + 1) % l.length].id); }
  function toEdit(dir) {
    const pts = [0]; S.project.clips.forEach((c) => pts.push(c.start, c.start + c.dur)); pts.sort((a, b) => a - b);
    const t = S.playhead, half = frame() / 2, p = dir > 0 ? pts.find((x) => x > t + half) : pts.filter((x) => x < t - half).pop();
    if (p != null) { VE.playback.pause(); VE.playback.seek(p); }
  }
  function volume(d) { const c = selected(); if (c && c.track !== 'text') edit(c.id, (x) => { x.volume = VE.clamp(x.volume + d, 0, 200); }, 'vol:' + c.id); }
  function speed(d) {
    const c = selected(); if (!c) return; const m = ST.getMedia(c.mediaId);
    if (!m || m.kind === 'image') { VE.toast('Speed works on video and audio clips', 'warn'); return; }
    const v = VE.clamp(VE.round(c.speed + d, 2), 0.5, 2); VE.inspector.commit('speed', v); VE.toast('Speed ' + v + '×');
  }
  function mute() { const c = selected(); if (c && c.track !== 'text') { edit(c.id, (x) => { x.mute = !x.mute; }); VE.toast(ST.getClip(c.id).mute ? 'Clip muted' : 'Clip unmuted'); } }
  function fade() { const c = selected(); if (c) edit(c.id, (x) => { const on = x.fadeIn || x.fadeOut; x.fadeIn = x.fadeOut = on ? 0 : VE.round(Math.min(0.5, x.dur / 2), 2); }); }

  /* J and L: each press goes faster. Normal speed forward is ordinary playback, with sound */
  function stopShuttle() { shuttleRate = 0; cancelAnimationFrame(shuttleRaf); }
  function shuttle(dir) {
    const now = S.playing ? 1 : shuttleRate, next = dir * now > 0 ? VE.clamp(now * 2, -8, 8) : dir;
    stopShuttle(); if (next === 1) return VE.playback.play();
    VE.playback.pause(); shuttleRate = next; shuttleAt = performance.now(); shuttleT = S.playhead;
    const run = () => {
      if (!shuttleRate) return;
      const n = performance.now(); shuttleT += (n - shuttleAt) / 1000 * shuttleRate; shuttleAt = n; VE.playback.seek(shuttleT);
      if (shuttleT <= 0 || shuttleT >= ST.duration()) return stopShuttle();
      shuttleRaf = requestAnimationFrame(run);
    };
    shuttleRaf = requestAnimationFrame(run);
  }
  function stop() { stopShuttle(); VE.playback.pause(); }
  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if ($('canvasWrap').requestFullscreen) $('canvasWrap').requestFullscreen().catch(() => {});
    else VE.toast('Full screen is not available in this browser', 'warn');
  }

  /* ---------- commands: id, group, name, default keys, action, repeats while held ---------- */
  const PB = VE.playback, TL = VE.timeline;
  const COMMANDS = [
    ['undo', 'Edit', 'Undo', ['Mod+KeyZ'], ST.undo, 1],
    ['redo', 'Edit', 'Redo', ['Mod+Shift+KeyZ', 'Mod+KeyY'], ST.redo, 1],
    ['cut', 'Edit', 'Cut', ['Mod+KeyX'], cut],
    ['copy', 'Edit', 'Copy', ['Mod+KeyC'], copy],
    ['paste', 'Edit', 'Paste at playhead', ['Mod+KeyV'], paste],
    ['pasteLook', 'Edit', 'Paste style only', ['Mod+Alt+KeyV'], pasteLook],
    ['duplicate', 'Edit', 'Duplicate', ['Mod+KeyD'], duplicate],
    ['delete', 'Edit', 'Delete', ['Delete', 'Backspace'], TL.doDelete],
    ['ripple', 'Edit', 'Delete and close the gap', ['Shift+Delete', 'Shift+Backspace'], rippleDelete],
    ['pick', 'Edit', 'Select clip at playhead', ['KeyD'], selectAtPlayhead],
    ['deselect', 'Edit', 'Deselect', ['Mod+Shift+KeyA'], () => ST.select(null)],

    ['play', 'Playback', 'Play / pause', ['Space'], () => { if (shuttleRate) stopShuttle(); else PB.toggle(); }],
    ['back', 'Playback', 'Play backward (press again to go faster)', ['KeyJ'], () => shuttle(-1)],
    ['stop', 'Playback', 'Stop', ['KeyK'], stop],
    ['forward', 'Playback', 'Play forward (press again to go faster)', ['KeyL'], () => shuttle(1)],
    ['prevFrame', 'Playback', 'Back 1 frame', ['ArrowLeft'], () => PB.step(-1), 1],
    ['nextFrame', 'Playback', 'Forward 1 frame', ['ArrowRight'], () => PB.step(1), 1],
    ['prev5', 'Playback', 'Back 5 frames', ['Shift+ArrowLeft'], () => PB.step(-5), 1],
    ['next5', 'Playback', 'Forward 5 frames', ['Shift+ArrowRight'], () => PB.step(5), 1],
    ['prevSec', 'Playback', 'Back 1 second', ['Mod+ArrowLeft'], () => PB.step(-ST.FPS), 1],
    ['nextSec', 'Playback', 'Forward 1 second', ['Mod+ArrowRight'], () => PB.step(ST.FPS), 1],
    ['prevEdit', 'Playback', 'Go to previous edit point', ['ArrowUp'], () => toEdit(-1), 1],
    ['nextEdit', 'Playback', 'Go to next edit point', ['ArrowDown'], () => toEdit(1), 1],
    ['start', 'Playback', 'Go to start', ['Home'], () => PB.seek(0)],
    ['end', 'Playback', 'Go to end', ['End'], () => { PB.pause(); PB.seek(ST.duration()); }],
    ['full', 'Playback', 'Full screen preview', ['Backquote'], fullscreen],
    ['monitor', 'Playback', 'Mute preview sound', ['Shift+KeyM'], () => $('btnVol').click()],

    ['split', 'Timeline', 'Split at playhead', ['KeyS', 'Mod+KeyK'], TL.doSplit],
    ['splitAll', 'Timeline', 'Split all tracks', ['Mod+Shift+KeyK'], splitAll],
    ['trimStart', 'Timeline', 'Trim start to playhead', ['KeyQ'], trimStart],
    ['trimEnd', 'Timeline', 'Trim end to playhead', ['KeyW'], trimEnd],
    ['nudgeL', 'Timeline', 'Move clip 1 frame left', ['Alt+ArrowLeft'], () => nudge(-1), 1],
    ['nudgeR', 'Timeline', 'Move clip 1 frame right', ['Alt+ArrowRight'], () => nudge(1), 1],
    ['layerUp', 'Timeline', 'Move clip up a layer', ['Alt+ArrowUp'], () => changeLayer(1)],
    ['layerDown', 'Timeline', 'Move clip down a layer', ['Alt+ArrowDown'], () => changeLayer(-1)],
    ['addLayer', 'Timeline', 'Add layer', ['Shift+KeyL'], () => { if (!ST.addLayer()) VE.toast('Maximum of ' + ST.MAX_LAYERS + ' layers', 'warn'); }],
    ['snap', 'Timeline', 'Snapping on / off', ['KeyN'], TL.toggleSnap],
    ['zoomIn', 'Timeline', 'Zoom in', ['Equal', 'Shift+Equal'], () => TL.zoomBy(1.4), 1],
    ['zoomOut', 'Timeline', 'Zoom out', ['Minus', 'Shift+Minus'], () => TL.zoomBy(1 / 1.4), 1],
    ['fit', 'Timeline', 'Fit project to window', ['Backslash', 'Shift+KeyZ'], TL.fit],

    ['volUp', 'Clip', 'Volume up', ['BracketRight'], () => volume(5), 1],
    ['volDown', 'Clip', 'Volume down', ['BracketLeft'], () => volume(-5), 1],
    ['mute', 'Clip', 'Mute clip', ['KeyM'], mute],
    ['faster', 'Clip', 'Faster', ['Shift+Period'], () => speed(0.25), 1],
    ['slower', 'Clip', 'Slower', ['Shift+Comma'], () => speed(-0.25), 1],
    ['fade', 'Clip', 'Fade in and out on / off', ['Mod+Shift+KeyD'], fade],

    ['import', 'Project', 'Add media', ['Mod+KeyI'], () => $('fileInput').click()],
    ['text', 'Project', 'Add text', ['KeyT'], () => VE.media.addText('title')],
    ['save', 'Project', 'Save in this browser', ['Mod+KeyS'], () => { ST.save(); VE.toast('Saved in this browser'); }],
    ['export', 'Project', 'Export MP4', ['Mod+KeyM', 'Mod+KeyE'], () => VE.exporter.open()],
    ['new', 'Project', 'Clear timeline (new project)', [], () => { PB.pause(); VE.media.newBlank(); }],
    ['keys', 'Project', 'Keyboard shortcuts', ['Shift+Slash', 'Mod+Alt+KeyK'], () => open()],
  ].map((c) => ({ id: c[0], group: c[1], name: c[2], def: c[3], run: c[4], rep: !!c[5] }));
  const byId = {}; COMMANDS.forEach((c) => { byId[c.id] = c; });

  /* ---------- key names ---------- */
  const NUM = { NumpadAdd: 'Equal', NumpadSubtract: 'Minus', NumpadEnter: 'Enter', NumpadDecimal: 'Period', NumpadDivide: 'Slash' };
  const NAMES = { Space: 'Space', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Delete: 'Del', Backspace: 'Backspace', Equal: '=', Minus: '-', Backslash: '\\', Backquote: '`', BracketLeft: '[', BracketRight: ']', Period: '.', Comma: ',', Slash: '/', Semicolon: ';', Quote: "'", PageUp: 'PgUp', PageDown: 'PgDn' };
  /* the physical key is used, so shortcuts work whatever language the keyboard is set to */
  function comboOf(e) {
    let code = NUM[e.code] || e.code || '';
    if (/^Numpad\d$/.test(code)) code = 'Digit' + code.slice(6);
    if (!code) { if (/^[a-z]$/i.test(e.key)) code = 'Key' + e.key.toUpperCase(); else if (/^\d$/.test(e.key)) code = 'Digit' + e.key; else code = e.key === ' ' ? 'Space' : e.key; }
    if (!code || /^(Control|Shift|Alt|Meta|OS|CapsLock|Fn|Lang|Unidentified|Dead)/.test(code)) return null;
    return (e.ctrlKey || e.metaKey ? 'Mod+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + code;
  }
  const part = (p) => (p === 'Mod' ? (MAC ? '⌘' : 'Ctrl') : p === 'Alt' && MAC ? '⌥' : NAMES[p] || p.replace(/^(Key|Digit)/, ''));
  const label = (combo) => combo.split('+').map(part).join(' ');
  /* the browser keeps these for itself, so a page never receives them */
  const TAKEN = ['Mod+KeyW', 'Mod+KeyT', 'Mod+KeyN', 'Mod+Shift+KeyW', 'Mod+Shift+KeyT', 'Mod+Shift+KeyN', 'F11', 'Alt+F4', 'Mod+Tab', 'Mod+Shift+Tab', 'Alt+Tab', 'Tab', 'Shift+Tab'];

  /* ---------- bindings: only changes are stored ---------- */
  let custom = {}, map = {};
  try {
    const o = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
    Object.keys(o || {}).forEach((id) => { if (byId[id] && Array.isArray(o[id])) custom[id] = o[id].filter((k) => typeof k === 'string' && k); });
  } catch (e) { /* use the defaults */ }
  const keysOf = (id) => custom[id] || byId[id].def;
  const hint = (id) => { const k = keysOf(id)[0]; return k ? label(k) : ''; };
  function index() { map = {}; COMMANDS.forEach((c) => keysOf(c.id).forEach((k) => { if (!map[k] || custom[c.id]) map[k] = c.id; })); }
  function apply() {
    index();
    try { if (Object.keys(custom).length) localStorage.setItem(LS_KEY, JSON.stringify(custom)); else localStorage.removeItem(LS_KEY); } catch (e) { VE.toast('Your shortcuts could not be saved in this browser', 'warn'); }
    titles(); VE.bus.emit('keys');
  }
  function setKeys(id, list) { if (JSON.stringify(list) === JSON.stringify(byId[id].def)) delete custom[id]; else custom[id] = list; }
  /* every button tagged with data-cmd shows its current key in the tooltip */
  function titles() { document.querySelectorAll('[data-cmd]').forEach((b) => { const c = byId[b.dataset.cmd], k = hint(c.id); b.title = c.name + (k ? ' (' + k + ')' : ''); b.setAttribute('aria-label', c.name); }); }

  /* ---------- dialog ---------- */
  let box = null, wait = null, query = '', lastFocus = null;
  const isOpen = () => !!box && !box.hidden;
  function open() { if (!box) buildBox(); if (isOpen()) return; lastFocus = document.activeElement; stop(); query = ''; wait = null; $('keysFind').value = ''; box.hidden = false; list(); $('keysFind').focus(); }
  function close() { wait = null; box.hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  function buildBox() {
    box = h('div', { class: 'modal', id: 'keysModal', hidden: true },
      h('div', { class: 'modal-card keys-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'keysTitle' },
        h('div', { class: 'modal-head' }, h('h2', { id: 'keysTitle' }, 'Keyboard shortcuts'), h('button', { class: 'icon-btn', 'aria-label': 'Close', html: VE.icon('x', 15), onclick: close })),
        h('div', { class: 'keys-bar' }, h('input', { id: 'keysFind', type: 'search', placeholder: 'Search by name or key', 'aria-label': 'Search shortcuts', autocomplete: 'off', oninput: (e) => { query = e.target.value.trim().toLowerCase(); wait = null; list(); } }),
          h('button', { class: 'btn', id: 'keysReset', onclick: () => { const old = custom; custom = {}; wait = null; apply(); list(); note('All shortcuts are back to the defaults.', () => { custom = old; apply(); list(); }); } }, 'Reset all')),
        h('div', { class: 'keys-note', id: 'keysNote', role: 'status' }), h('div', { class: 'keys-list', id: 'keysList' })));
    box.addEventListener('pointerdown', (e) => { if (e.target === box) close(); });
    document.body.appendChild(box);
  }
  const HELP = 'Click a key to change it, or + to add another one. Changes are saved in this browser.';
  function note(text, undo) { const n = $('keysNote'); n.textContent = ''; n.append(text || HELP); if (undo) n.append(' ', h('button', { class: 'mini', onclick: undo }, 'Undo')); }
  function list() {
    const at = $('keysList'), y = at.scrollTop; at.innerHTML = ''; note(); $('keysReset').disabled = !Object.keys(custom).length;
    let group = '';
    COMMANDS.filter((c) => !query || (c.name + ' ' + c.group + ' ' + keysOf(c.id).map((k) => label(k) + ' ' + label(k).replace(/ /g, '+')).join(' ')).toLowerCase().includes(query)).forEach((c) => {
      if (c.group !== group) { group = c.group; at.appendChild(h('h3', {}, group)); }
      const row = h('div', { class: 'keys-row' + (custom[c.id] ? ' changed' : '') }, h('span', { class: 'keys-name' }, c.name)), ks = h('span', { class: 'keys-set' });
      keysOf(c.id).forEach((k, i) => ks.appendChild(h('span', { class: 'key' }, keyButton(c, i, label(k)), h('button', { class: 'key-x', title: 'Remove this key', 'aria-label': 'Remove ' + label(k) + ' from ' + c.name, html: VE.icon('x', 11), onclick: () => { setKeys(c.id, keysOf(c.id).filter((x) => x !== k)); wait = null; apply(); list(); } }))));
      ks.appendChild(h('span', { class: 'key' }, keyButton(c, keysOf(c.id).length, '+')));
      row.append(ks, custom[c.id] ? h('button', { class: 'mini', onclick: () => resetOne(c) }, 'Reset') : h('span', {}));
      at.appendChild(row);
    });
    if (!at.children.length) at.appendChild(h('p', { class: 'lp-hint' }, 'No shortcut matches your search.'));
    at.scrollTop = y;
    const w = at.querySelector('.key-b.wait'); if (w) w.focus();
  }
  function keyButton(c, i, text) {
    const on = wait && wait.id === c.id && wait.i === i;
    return h('button', { class: 'key-b' + (on ? ' wait' : '') + (text === '+' ? ' add' : ''), 'aria-label': text === '+' ? 'Add a key for ' + c.name : 'Change ' + text + ' for ' + c.name, onclick: () => { wait = on ? null : { id: c.id, i }; list(); if (wait) note('Press the new keys for “' + c.name + '”. Esc cancels.'); } }, on ? 'Press keys…' : text);
  }
  function resetOne(c) { delete custom[c.id]; const taken = c.def.filter((k) => COMMANDS.some((o) => o !== c && keysOf(o.id).includes(k))); if (taken.length) setKeys(c.id, c.def.filter((k) => !taken.includes(k))); wait = null; apply(); list(); if (taken.length) note(taken.map(label).join(', ') + ' is used by another command, so it was left out.'); }
  function assign(combo) {
    const w = wait, c = byId[w.id], before = JSON.stringify(custom);
    if (TAKEN.includes(combo)) { note(label(combo) + ' belongs to the browser. Press other keys.'); return; }
    const other = COMMANDS.find((o) => o !== c && keysOf(o.id).includes(combo));
    if (other) setKeys(other.id, keysOf(other.id).filter((k) => k !== combo));
    const ks = keysOf(c.id).slice(); ks[w.i] = combo; setKeys(c.id, ks.filter((k, i) => ks.indexOf(k) === i));
    wait = null; apply(); list();
    note(label(combo) + ' is now “' + c.name + '”.' + (other ? ' It was taken from “' + other.name + '”.' : ''), () => { custom = JSON.parse(before); apply(); list(); });
  }

  /* ---------- keyboard ---------- */
  function onKey(e, typing) {
    if (isOpen()) {
      if (e.key === 'Escape') { e.preventDefault(); if (wait) { wait = null; list(); } else close(); return; }
      if (wait) { e.preventDefault(); e.stopPropagation(); if (e.repeat) return; const k = comboOf(e); if (k) assign(k); return; }
      if (e.key === 'Tab') { const f = [...box.querySelectorAll('button:not(:disabled),input')], a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
      return;
    }
    if (typing) return;
    const id = map[comboOf(e)]; if (!id) return;
    e.preventDefault(); if (e.repeat && !byId[id].rep) return;
    if (shuttleRate && !['play', 'back', 'forward', 'stop'].includes(id)) stopShuttle();
    byId[id].run();
  }

  function init() {
    index(); titles();
    document.querySelectorAll('[data-run]').forEach((b) => b.addEventListener('click', () => byId[b.dataset.run].run()));
    document.addEventListener('pointerdown', () => { if (shuttleRate) stopShuttle(); }, true);
  }
  VE.keys = { init, onKey, open, isOpen, hint, run: (id) => byId[id].run() };
})();
