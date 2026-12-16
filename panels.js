/* panels.js — left "Media & Tools" panel: media library, text overlays, presets */
(function () {
  'use strict';
  const VE = window.VE, S = VE.store.state, ST = VE.store, h = VE.h;
  let root, bodyEl, tab = 'media', filter = 'all';

  function build() {
    root = document.getElementById('leftPanel'); root.innerHTML = '';
    const tabs = h('div', { class: 'lp-tabs' }, [['media', 'film', 'Media'], ['text', 'type', 'Text'], ['filters', 'sliders', 'Filters']].map(([id, ic, label]) =>
      h('button', { class: 'lp-tab', 'data-tab': id, onclick: () => { tab = id; render(); } }, h('span', { html: VE.icon(ic, 15) }), label)));
    bodyEl = h('div', { class: 'lp-body' });
    root.append(tabs, bodyEl);
    bodyEl.addEventListener('dragover', (e) => { if (Array.from(e.dataTransfer.types || []).indexOf('Files') >= 0) { e.preventDefault(); bodyEl.classList.add('dragover'); } });
    bodyEl.addEventListener('dragleave', () => bodyEl.classList.remove('dragover'));
    bodyEl.addEventListener('drop', (e) => { e.preventDefault(); bodyEl.classList.remove('dragover'); if (e.dataTransfer.files.length) VE.media.importAndAdd(e.dataTransfer.files); });
    VE.bus.on('media', () => { if (tab === 'media') render(); });
    VE.bus.on('selection', () => { if (tab === 'filters') markPreset(); });
    VE.bus.on('project', () => { if (tab === 'filters') markPreset(); });
    render();
  }
  function render() {
    root.querySelectorAll('.lp-tab').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    bodyEl.innerHTML = '';
    if (tab === 'media') renderMedia(); else if (tab === 'text') renderText(); else renderFilters();
  }

  function renderMedia() {
    bodyEl.appendChild(h('button', { class: 'btn-primary', style: { width: '100%' }, onclick: () => document.getElementById('fileInput').click() }, h('span', { html: VE.icon('upload', 15) }), 'Add video, image or audio'));
    bodyEl.appendChild(h('div', { class: 'lp-hint' }, 'Click a clip to add it. Use the layers button on a card to put it on a layer above the video, or drag it onto any layer row.'));
    bodyEl.appendChild(h('div', { class: 'chips' }, [['all', 'All'], ['video', 'Video'], ['image', 'Image'], ['audio', 'Audio']].map(([id, label]) =>
      h('button', { class: 'chip' + (filter === id ? ' on' : ''), onclick: () => { filter = id; render(); } }, label))));
    const grid = h('div', { class: 'media-grid' });
    S.project.media.filter((m) => filter === 'all' || m.kind === filter).forEach((m) => {
      const rt = VE.media.runtime[m.id];
      const thumb = h('div', { class: 'm-thumb ' + m.kind });
      if (rt && rt.thumb) thumb.style.backgroundImage = 'url(' + rt.thumb + ')';
      else thumb.innerHTML = VE.icon(m.kind === 'audio' ? 'music' : m.kind === 'image' ? 'image' : 'film', 22);
      if (m.kind === 'audio') thumb.innerHTML = VE.icon('music', 24);
      thumb.appendChild(h('span', { class: 'm-kind', html: VE.icon(m.kind === 'audio' ? 'music' : m.kind === 'image' ? 'image' : 'film', 12) }));
      if (m.kind !== 'image') thumb.appendChild(h('span', { class: 'm-dur' }, VE.fmtDur(m.duration)));
      const card = h('div', { class: 'm-card', draggable: true, title: m.name + ' — click to add' },
        thumb, h('div', { class: 'm-name' }, m.name),
        h('button', { class: 'm-add', title: 'Add to timeline', 'aria-label': 'Add to timeline', html: VE.icon('plus', 14), onclick: (e) => { e.stopPropagation(); VE.media.addToTimeline(m.id); VE.bus.emit('closeDrawers'); } }),
        m.kind === 'audio' ? null : h('button', { class: 'm-lay', title: 'Add on a layer above the video', 'aria-label': 'Add as overlay layer', html: VE.icon('layers', 14), onclick: (e) => { e.stopPropagation(); VE.media.addToTimeline(m.id, undefined, true); VE.bus.emit('closeDrawers'); } }),
        m.gen ? null : h('button', { class: 'm-del', title: 'Remove from library', 'aria-label': 'Remove from library', html: VE.icon('x', 13), onclick: (e) => { e.stopPropagation(); VE.media.removeMedia(m.id); } }));
      card.addEventListener('click', () => { VE.media.addToTimeline(m.id); VE.bus.emit('closeDrawers'); });
      card.addEventListener('dragstart', (e) => { VE.dragMediaId = m.id; e.dataTransfer.setData('application/x-ves-media', m.id); e.dataTransfer.effectAllowed = 'copy'; });
      card.addEventListener('dragend', () => { VE.dragMediaId = null; });
      grid.appendChild(card);
    });
    bodyEl.appendChild(grid);
    if (!grid.children.length) bodyEl.appendChild(h('div', { class: 'drop-hint' }, 'Your clips will appear here.'));
  }

  function renderText() {
    bodyEl.appendChild(h('div', { class: 'lp-hint' }, 'Add a text overlay at the playhead, then edit its wording, font and style in the Inspector.'));
    const list = h('div', { class: 'text-presets' });
    Object.keys(VE.media.TEXT_STYLES).forEach((id) => {
      const s = VE.media.TEXT_STYLES[id];
      list.appendChild(h('button', { class: 't-preset', onclick: () => { VE.media.addText(id); VE.bus.emit('closeDrawers'); } }, h('b', {}, s.name), h('span', {}, s.sample)));
    });
    bodyEl.appendChild(list);
  }

  function renderFilters() {
    bodyEl.appendChild(h('div', { class: 'lp-hint' }, 'Select a video or image clip, then click a preset. Fine-tune it in the Inspector.'));
    const grid = h('div', { class: 'preset-grid' });
    VE.PRESETS.forEach((p) => {
      const sw = h('div', { class: 'p-sw' }); sw.style.filter = VE.renderer.filterCss(ST.presetFilter(p.id), 0.3);
      grid.appendChild(h('button', { class: 'p-tile', 'data-p': p.id, onclick: () => VE.inspector.applyPreset(p.id) }, sw, h('span', {}, p.name)));
    });
    bodyEl.appendChild(grid); markPreset();
  }
  function markPreset() {
    const c = ST.getClip(S.selection);
    bodyEl.querySelectorAll('.p-tile').forEach((b) => b.classList.toggle('on', !!c && c.track !== 'text' && c.track !== 'audio' && c.preset === b.dataset.p));
  }

  VE.panels = { build };
})();
