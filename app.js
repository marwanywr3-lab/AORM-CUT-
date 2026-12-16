/* app.js — boot, top bar, transport, keyboard shortcuts */
(function () {
  'use strict';
  const VE = window.VE, S = VE.store.state, ST = VE.store;
  const $ = (id) => document.getElementById(id);

  function updateTop() {
    const t = $('projTitle'); if (document.activeElement !== t) t.value = S.project.title;
    $('btnUndo').disabled = !ST.canUndo(); $('btnRedo').disabled = !ST.canRedo();
    document.querySelectorAll('#aspectSeg .seg-btn').forEach((b) => b.classList.toggle('on', b.dataset.aspect === S.project.aspect));
    $('tcTotal').textContent = VE.fmtTimecode(ST.duration(), ST.FPS);
    $('emptyState').hidden = S.project.clips.length > 0;
    updatePlayhead();
  }
  function updatePlayhead() {
    $('tcCurrent').textContent = VE.fmtTimecode(S.playhead, ST.FPS);
    const dur = ST.duration(), p = dur > 0 ? VE.clamp(S.playhead / dur, 0, 1) * 100 : 0;
    $('scrubFill').style.width = p + '%'; $('scrubThumb').style.left = p + '%';
  }
  function updateTransport() {
    $('btnPlay').innerHTML = VE.icon(S.playing ? 'pause' : 'play', 20);
  }
  function updateVolume() {
    $('btnVol').innerHTML = VE.icon(S.volume === 0 ? 'mute' : 'volume', 17);
    $('volRange').value = Math.round(S.volume * 100);
  }

  function isTextEntry(el) {
    const tag = (el.tagName || '').toLowerCase();
    return tag === 'textarea' || tag === 'select' || (tag === 'input' && ['text', 'number', 'search', 'email', 'url'].indexOf(el.type) >= 0) || el.isContentEditable;
  }

  function boot() {
    VE.hydrateIcons();
    ST.load(); VE.media.purgeSamples();
    VE.media.prepareAll();

    VE.playback.init(); VE.timeline.build(); VE.inspector.init(); VE.panels.build(); VE.exporter.init();

    $('projTitle').addEventListener('input', (e) => ST.setTitle(e.target.value));
    $('btnUndo').addEventListener('click', ST.undo);
    $('btnRedo').addEventListener('click', ST.redo);
    document.querySelectorAll('#aspectSeg .seg-btn').forEach((b) => b.addEventListener('click', () => ST.setAspect(b.dataset.aspect)));
    const drawers = { left: $('leftPanel'), insp: $('inspector') };
    const closeDrawers = () => Object.values(drawers).forEach((d) => d.classList.remove('open'));
    const openDrawer = (k) => { const was = drawers[k].classList.contains('open'); closeDrawers(); if (!was) drawers[k].classList.add('open'); };
    $('btnLeft').addEventListener('click', (e) => { e.stopPropagation(); openDrawer('left'); });
    $('btnInsp').addEventListener('click', (e) => { e.stopPropagation(); if (!S.selection) VE.toast('Tap a clip on the timeline first', 'warn'); else openDrawer('insp'); });
    $('stage').addEventListener('pointerdown', closeDrawers);
    VE.bus.on('closeDrawers', closeDrawers);
    document.addEventListener('pointerdown', function lockOnce() {
      document.removeEventListener('pointerdown', lockOnce);
      try { if (screen.orientation && screen.orientation.lock && matchMedia('(pointer:coarse)').matches) screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* not allowed here */ }
    });
    $('btnPlay').addEventListener('click', VE.playback.toggle);
    $('btnStart').addEventListener('click', () => { VE.playback.seek(0); });
    $('btnEnd').addEventListener('click', () => { VE.playback.pause(); VE.playback.seek(ST.duration()); });
    $('btnVol').addEventListener('click', () => { VE.audio.setVolume(S.volume > 0 ? 0 : 1); updateVolume(); ST.saveSoon(); });
    $('volRange').addEventListener('input', (e) => { VE.audio.setVolume(e.target.value / 100); updateVolume(); ST.saveSoon(); });

    const scrub = $('scrub');
    const seekFrom = (e) => { const r = scrub.getBoundingClientRect(); VE.playback.seek(VE.clamp((e.clientX - r.left) / r.width, 0, 1) * ST.duration()); };
    scrub.addEventListener('pointerdown', (e) => {
      seekFrom(e);
      const mv = (ev) => seekFrom(ev), up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
    });

    $('btnMenu').addEventListener('click', (e) => { e.stopPropagation(); $('projMenu').hidden = !$('projMenu').hidden; });
    document.addEventListener('click', () => { $('projMenu').hidden = true; });
    $('projMenu').addEventListener('click', (e) => {
      const act = e.target.dataset && e.target.dataset.act; if (!act) return;
      VE.playback.pause(); if (act === 'new') VE.media.newBlank();
    });
    $('fileInput').addEventListener('change', async (e) => { const files = e.target.files; if (files && files.length) await VE.media.importAndAdd(files); e.target.value = ''; });

    VE.bus.on('project', updateTop);
    VE.bus.on('playhead', updatePlayhead);
    VE.bus.on('transport', updateTransport);
    updateTop(); updateTransport(); updateVolume();
    VE.audio.setVolume(S.volume);

    document.addEventListener('keydown', (e) => {
      if (VE.exporter.isOpen() || isTextEntry(e.target)) return;
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? ST.redo() : ST.undo(); }
      else if (mod && k === 'y') { e.preventDefault(); ST.redo(); }
      else if (mod) return;
      else if (e.key === ' ') { e.preventDefault(); VE.playback.toggle(); }
      else if (k === 's') VE.timeline.doSplit();
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); VE.timeline.doDelete(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); VE.playback.step(e.shiftKey ? -ST.FPS : -1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); VE.playback.step(e.shiftKey ? ST.FPS : 1); }
      else if (e.key === 'Home') { VE.playback.seek(0); }
      else if (e.key === 'End') { VE.playback.seek(ST.duration()); }
      else if (e.key === '+' || e.key === '=') VE.timeline.zoomBy(1.4);
      else if (e.key === '-' || e.key === '_') VE.timeline.zoomBy(1 / 1.4);
    });
    document.addEventListener('keyup', (e) => { if (e.key === ' ' && !isTextEntry(e.target)) e.preventDefault(); });
    window.addEventListener('pagehide', ST.save);
    document.addEventListener('visibilitychange', () => { if (document.hidden) ST.save(); });
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => { const dt = e.dataTransfer; if (!e.defaultPrevented && dt && dt.files && dt.files.length) VE.media.importAndAdd(dt.files); e.preventDefault(); });
    $('btnBigAdd').addEventListener('click', () => $('fileInput').click());
    VE.playback.requestRender();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
