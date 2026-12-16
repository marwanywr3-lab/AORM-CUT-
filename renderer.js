/* renderer.js — composites the active clips at time t onto a 2D canvas */
(function () {
  'use strict';
  const VE = window.VE;
  const FONTS = {
    sans: 'Inter, "Segoe UI", system-ui, Roboto, Helvetica, Arial, sans-serif',
    serif: 'Georgia, "Times New Roman", serif',
    mono: '"SF Mono", Menlo, Consolas, "Courier New", monospace',
    display: 'Impact, "Arial Black", Haettenschweiler, sans-serif',
    rounded: '"Trebuchet MS", "Segoe UI", sans-serif',
  };
  const boxes = {};

  function filterCss(f, k) {
    if (!f) return 'none';
    const parts = [];
    if (f.brightness !== 100) parts.push('brightness(' + f.brightness + '%)');
    if (f.contrast !== 100) parts.push('contrast(' + f.contrast + '%)');
    if (f.saturate !== 100) parts.push('saturate(' + f.saturate + '%)');
    if (f.hue) parts.push('hue-rotate(' + f.hue + 'deg)');
    if (f.blur) parts.push('blur(' + (f.blur * (k || 1)).toFixed(2) + 'px)');
    if (f.grayscale) parts.push('grayscale(' + f.grayscale + '%)');
    if (f.sepia) parts.push('sepia(' + f.sepia + '%)');
    return parts.length ? parts.join(' ') : 'none';
  }
  function fadeFactor(c, lt) {
    let a = 1;
    if (c.fadeIn > 0) a = Math.min(a, lt / c.fadeIn);
    if (c.fadeOut > 0) a = Math.min(a, (c.dur - lt) / c.fadeOut);
    return VE.clamp(a, 0, 1);
  }
  const active = (track, t) => VE.store.state.project.clips
    .filter((c) => c.track === track && t >= c.start - 1e-9 && t < c.start + c.dur - 1e-9)
    .sort((a, b) => a.start - b.start);

  function hexA(hex, a) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return 'rgba(0,0,0,' + a + ')';
    const n = parseInt(m[1], 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function rrect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  function drawText(g, c) {
    const T = c.text;
    g.font = T.weight + ' ' + T.size + 'px ' + (FONTS[T.font] || FONTS.sans);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = String(T.content || '').split('\n'), lh = T.size * 1.2;
    const w = Math.max(10, ...lines.map((l) => g.measureText(l).width)), h = lh * lines.length;
    if (T.bg) { const p = T.size * 0.35; g.fillStyle = hexA(T.bgColor, 0.62); rrect(g, -w / 2 - p, -h / 2 - p * 0.6, w + p * 2, h + p * 1.2, T.size * 0.2); g.fill(); }
    if (T.shadow) { g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = T.size * 0.12; g.shadowOffsetY = T.size * 0.04; }
    g.fillStyle = T.color;
    lines.forEach((l, i) => g.fillText(l, 0, -h / 2 + lh * (i + 0.5)));
    g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
    return { w, h };
  }

  function drawClip(g, c, t, pw, ph, k, opts) {
    const lt = t - c.start, srcT = c.in + lt * c.speed;
    g.save();
    g.globalAlpha = VE.clamp(c.opacity / 100, 0, 1) * fadeFactor(c, lt);
    g.translate(pw / 2 + c.x, ph / 2 + c.y); g.rotate(c.rotation * Math.PI / 180);
    const s = c.scale / 100; g.scale(s, s);
    g.filter = filterCss(c.filter, k);
    let box;
    if (c.track === 'text') box = drawText(g, c);
    else {
      const m = VE.store.getMedia(c.mediaId), rt = m && VE.media.runtime[m.id];
      let src = null, sw = 0, sh = 0;
      if (rt && !rt.error) {
        if (m.kind === 'image' && rt.el) { src = rt.el; sw = rt.el.naturalWidth || rt.el.width; sh = rt.el.naturalHeight || rt.el.height; }
        else if (m.kind === 'video') {
          if (rt.gen) { src = rt.draw(Math.min(srcT, m.duration)); sw = 1280; sh = 720; }
          else if (rt.el && rt.el.readyState >= 2) { src = rt.el; sw = rt.el.videoWidth; sh = rt.el.videoHeight; }
        }
      }
      if (src && sw && sh) {
        const kf = c.fit === 'fill' ? Math.max(pw / sw, ph / sh) : Math.min(pw / sw, ph / sh);
        const dw = sw * kf, dh = sh * kf;
        g.drawImage(src, -dw / 2, -dh / 2, dw, dh); box = { w: dw, h: dh };
      } else {
        g.filter = 'none'; g.fillStyle = '#161a24'; g.fillRect(-pw / 4, -ph / 4, pw / 2, ph / 2);
        g.fillStyle = '#8e97ac'; g.font = '600 28px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(rt && rt.error ? 'Media unavailable' : 'Loading…', 0, 0); box = { w: pw / 2, h: ph / 2 };
      }
    }
    boxes[c.id] = box;
    if (opts.selectedId === c.id && !opts.export) {
      g.filter = 'none'; g.globalAlpha = 1;
      const u = 1 / (k * s);
      g.strokeStyle = '#ffffff'; g.lineWidth = 2 * u; g.setLineDash([8 * u, 5 * u]);
      g.strokeRect(-box.w / 2, -box.h / 2, box.w, box.h); g.setLineDash([]);
      g.fillStyle = '#fff';
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => g.fillRect(a * box.w / 2 - 4 * u, b * box.h / 2 - 4 * u, 8 * u, 8 * u));
    }
    g.restore();
  }

  function renderFrame(g, w, h, t, opts) {
    opts = opts || {};
    const d = VE.store.dims(), k = w / d.w;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none';
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.setTransform(k, 0, 0, k, 0, 0);
    VE.store.VISUAL.concat(['text']).forEach((tr) => active(tr, t).forEach((c) => drawClip(g, c, t, d.w, d.h, k, opts)));
    g.restore();
  }

  function hitTest(px, py, t) {
    const d = VE.store.dims();
    const list = [].concat(active('text', t).reverse(), ...VE.store.VISUAL.slice().reverse().map((tr) => active(tr, t).reverse()));
    for (const c of list) {
      const b = boxes[c.id]; if (!b) continue;
      let dx = px - (d.w / 2 + c.x), dy = py - (d.h / 2 + c.y);
      const a = -c.rotation * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a), s = c.scale / 100 || 1;
      const lx = (dx * cs - dy * sn) / s, ly = (dx * sn + dy * cs) / s;
      if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return c;
    }
    return null;
  }

  VE.renderer = { renderFrame, hitTest, filterCss, FONTS, active };
})();
