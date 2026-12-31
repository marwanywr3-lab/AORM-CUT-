# AORM Cut

A fast, dark-themed browser video editor. No build step, no dependencies to install, no uploads — media stays on the device.
Live: https://aorm-cut.marwanbarbood.com/ (GitHub Pages + `CNAME` custom domain)

## Run
- Quick: open `index.html` in Chrome, Edge or Safari.
- Recommended (enables all browser APIs + offline PWA): `npm start` or `python3 -m http.server 8000`, then open http://localhost:8000
- Check: `npm run check` syntax-checks every inline script in `index.html` plus `sw.js`.

## Structure — one source of truth
`index.html` is the whole app: inline CSS and inline JS modules (util, store, media, renderer, audio,
playback, timeline, inspector, panels, export, shortcuts, app, enhance) plus an inlined mp4-muxer.
Edit `index.html` only — the old separate module files were stale duplicates and were removed so edits
can never land in a copy the site does not load.
Other files: `privacy.html`, `sw.js` (offline shell, network-first for pages), `manifest.webmanifest`,
icons, `robots.txt`, `sitemap.xml`, `tools/check.mjs`, `CNAME`.

## Features
- Timeline: Text, Audio and 1–7 video/image layers; drag, edge-trim, split, delete, snapping, zoom
- **Image durations**: set one image's duration, or every image at once (Tools panel / Alt+I);
  the chosen value becomes the default for newly added images
- **Ripple close-gap** (on by default, toggle with R): after cut/delete/trim/speed change, following
  clips on the track move up and close the gap automatically
- **Projects library**: multiple projects auto-saved in the browser, in a hideable side panel with a
  smooth slide animation (☰ Projects / Ctrl+O); create, open, rename, delete
- Project backup: export/import a `.aorm.json` file including media (Projects panel)
- Arabic interface toggle (عربي / Alt+L) with RTL layout and an Arabic text font
- Captions: import/export SRT; timeline markers (G, Shift+G / Alt+G to jump)
- Templates + Reels/TikTok/Shorts safe-zone overlays, export presets, audio volume normalization
- Inspector: position, scale, rotation, opacity, speed 0.5x–2x, volume/mute/fade, color filters and presets
- Aspect ratios 16:9, 9:16, 1:1; full undo/redo; autosave (localStorage + IndexedDB for imported media)
- Export MP4 with progress and cancel: WebCodecs + inlined mp4-muxer; falls back to MediaRecorder (WebM)
- Installable PWA with offline shell (service worker, network-first so the editor is never stale)
- Phone: works in portrait (stacked layout) and landscape; Media/Edit buttons open side drawers

## Shortcuts
Press `?` in the editor for the full list. Every shortcut can be changed there, and changes are saved
in the browser (localStorage `ves.keys.v1`). Shortcuts follow the physical key, so they work with an
Arabic keyboard layout too. Commands live in `COMMANDS` in the shortcuts module inside `index.html`.
New: R ripple on/off, G marker, Alt+I image durations, Alt+N normalize, Shift+S safe zone,
Ctrl+O projects, Ctrl+Shift+P tools, Ctrl+Shift+S save project, Ctrl+Shift+E export backup, Alt+L language.
