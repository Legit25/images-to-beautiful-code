# Images to Beautiful Code

A minimal, pure-black, **photo-only** client-side web studio (strictly **8 MB** max image limit) powered by a faithful browser port of the `CodeCMD` live-code engine.

Created by [@Arunn047](https://www.instagram.com/Arunn047/).

## Live Website

https://legit25.github.io/images-to-beautiful-code/

## Features

- **Minimal Pure-Black Homepage** with an interactive **Before / After** live sample preview and a formal zero-retention privacy notice.
- **2 Core Code Style Modes:**
  - **HD Shaded Code** *(default)* — Smooth luminance-shaded live running code with adjustable `BG Code` floor.
  - **CMD Portrait Lines (DoG)** — Difference-of-Gaussians portrait contour extractor carving clean black empty spaces into dense live running code.
- **Full Filter & Combination Support:**
  - **Color / Tint:** `Photo Color` *(default)*, `CMD White`, `CRT Green`, `Retro Amber`
  - **Code Flow:** `Live Vars Only` *(default)*, `Scroll + Live Vars`, `Scroll Only`
  - **Sliders & Toggles:** `Size`, `Threshold`, `Contrast`, `Sharp`, `BG Code`, `Zoom`, `Speed`, `Invert`, `Fill Screen`
- **Controls & Shortcuts:** Collapsible bottom panel (`H`), Play/Pause (`Space`), **Fullscreen** (`F11`).
- **Client-Side Exports:** `Save PNG`, `TXT`, and `Export Video` (5-second live animated MP4/WebM clip).
- **Zero Retention & Privacy:**
  - 100% client-side processing — zero server uploads, zero backend load.
  - No cache, no cookies, no `localStorage`, no `sessionStorage`, no `IndexedDB`.
  - Original image ObjectURLs are revoked immediately after loading; all buffers and canvases are zeroed and cleared on **Clear & Delete** or automatically on page exit.

## Sample Preview

Includes `sample-before.jpg` and `sample-after.jpg` for the homepage Before/After comparison slider.

## License

MIT License
