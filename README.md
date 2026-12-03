# Colorblind Safe Palette Generator

Generates colorblind-safe color palettes by simulating how colors appear under different types of color vision deficiency and recommending palettes that stay distinguishable for everyone.

**Live:** [colorblind-safe-palette-generator.itsjust.tools](https://colorblind-safe-palette-generator.itsjust.tools)

## Features

- Pick 1–12 colors with native color pickers and per-swatch hex copy — results update instantly
- Simulated previews for **protanopia**, **deuteranopia**, and **tritanopia** (Dalton-style matrices, computed in-browser)
- Automatic pairwise check: every color pair is compared in simulated RGB space; pairs below your minimum separation threshold are flagged on the swatch and in the sidebar
- **Generate safe palette** — deterministic heuristic that spreads colors around the wheel (seeded by your base hue) until all enabled simulations keep the required separation
- Sample presets: Okabe-Ito (the classic colorblind-safe set), Traffic Light, Red-Yellow-Green-Blue stress test, and basic chart colors
- Adjustable minimum separation (10–100) and per-type enable/disable
- Shareable URL state, `.itsjust.json` import/export, image/PDF export, undo/redo, copy-to-clipboard
- 100% client-side — your palette never leaves your browser

## Keyboard shortcuts

| Key                       | Action                                        |
| ------------------------- | --------------------------------------------- |
| `N`                       | Add a color                                   |
| `Backspace`               | Remove the last color                         |
| `1` / `2` / `3`           | Toggle protanopia / deuteranopia / tritanopia |
| `Ctrl+Shift+N`            | Generate a safe palette                       |
| `Ctrl+Shift+C`            | Copy the palette as hex values                |
| `Ctrl+Shift+U`            | Copy a share URL for the current palette      |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo                                   |
| `Ctrl+B`                  | Toggle sidebar                                |
| `Ctrl+?`                  | Show all shortcuts                            |

(`Ctrl` is `⌘` on macOS.)

## Development

```bash
npm install
npm run dev
```

```bash
npm test        # unit tests with coverage
npm run build   # production build
```

All color math runs locally in your browser; nothing is uploaded.

## License

MIT — see [LICENSE](./LICENSE).
