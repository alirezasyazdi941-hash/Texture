# VOID TEXTURE STUDIO

Bilingual (EN / فارسی) web art lab for designing, previewing and exporting textured canvas artworks.
Static, web-only, **flat repo (no folders)**. All data (projects, autosave, language, custom palettes) is stored in the browser's **IndexedDB** — no server, no `localStorage`, no API keys.

## Deploy on GitHub Pages
1. Create a repo and upload **all files in this folder** (the prebuilt `app.js` and `xr.js` are included).
2. Settings → Pages → Deploy from branch → `main` / `(root)`.
3. Open `https://<user>.github.io/<repo>/`.

## Files
- `index.html`, `index.css` — page and styles
- `app.js` — main app bundle (built); `xr.js` — optional XR gallery, lazy-loaded from the Preview tab (built)
- `*.ts` — flat source (`engine-*`, `ui-*`, `state-*`, `data-*`, `xr-*`)
- `build.mjs` — esbuild script that produces `app.js` and `xr.js`

## Develop
```
npm install --legacy-peer-deps
npm run check    # typecheck
npm run build    # rebuild app.js + xr.js
npm run serve    # dev server on :3000
```
