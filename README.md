# AORM Cut

A fast, dark-themed browser video editor. No build step, no dependencies to install.

## Run
- Quick: open `index.html` in Chrome, Edge or Safari.
- Recommended (enables all browser APIs): `npx serve .` or `python3 -m http.server 8000`, then open http://localhost:8000

## Features
- Timeline: Text, Audio and 1-7 video/image layers (add with the Add layer button); drag, edge-trim, split (S), delete, snapping, zoom
- Inspector: position, scale, rotation, opacity, speed 0.5x-2x, volume/mute/fade, color filters and presets
- Aspect ratios 16:9, 9:16, 1:1; full undo/redo; autosave (localStorage + IndexedDB for imported media)
- Export MP4 with progress and cancel: WebCodecs + mp4-muxer (vendor/mp4-muxer.js); falls back to MediaRecorder

## Structure
index.html, css/styles.css, js/{util,store,media,renderer,audio,playback,timeline,inspector,panels,export,shortcuts,app}.js, vendor/mp4-muxer.js

## Shortcuts
Press `?` in the editor for the full list. Every shortcut can be changed there, and changes are saved in the browser (localStorage `ves.keys.v1`). Shortcuts follow the physical key, so they work with an Arabic keyboard layout too. The commands and their default keys are in `COMMANDS` in shortcuts.js.

To use @ffmpeg/ffmpeg instead, add a backend next to runWebCodecs() in js/export.js.

## Phone
Landscape only: in portrait a 'Rotate your phone' screen is shown. Use the Media and Edit buttons (top left) for the side drawers. Add to Home Screen to run it as a landscape-locked app (manifest.webmanifest).
