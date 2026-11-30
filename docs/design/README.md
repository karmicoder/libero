# Design reference

The exported Libero Scoreboard canvas: sport selection, football and volleyball
boards, the football update states, the scorer console, and the semiotics
(app icons, logo kit, motion, favicon states). This replaces the Claude Design
canvas as the design reference.

## What lives here

- `canvas/` — the export: one `.dc.html` file per artboard, plus `canvas.json`
  (the index: page, artboard position and size, notes) and `_runtime/` (the
  scripts that let the artboards render in a browser).

Artboards are named `<Screen><Variant><Theme>.dc.html`, where the variant is
optional, and come in Dark/Light pairs, e.g. `FootballDark.dc.html` and
`SemioticsKitLight.dc.html`. `canvas.json` is the authoritative list — read it
rather than guessing from filenames.

## Conventions

- **Don't hand-edit the artboards.** Re-export from the design tool and replace
  the directory wholesale. Keep the filenames normalized to
  `<Screen><Variant><Theme>.dc.html`, and update `canvas.json` so the index stays
  in sync.
- **Reference material, not runtime assets.** Anything the app loads belongs in
  `public/`. Shipped values live in `src/styles/tokens.css`, and the rules live
  in [`docs/design-language.md`](../design-language.md).
- **Excluded from Prettier** (`.prettierignore`) because it is generated output.

## Viewing

Serve the directory over HTTP — browsers block the artboard scripts on
`file://`:

```sh
npx serve docs/design/canvas
```

Then open an artboard, for example `/VolleyballDark.dc.html`.

You usually don't need a browser: the artboards are plain HTML, and the marks
are inline `<svg>`, so read or grep them directly. Fonts load from Google Fonts,
so an offline viewer falls back to a system sans.
