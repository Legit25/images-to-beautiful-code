/**
 * Faithful JavaScript port of CodeCMD's pure live-code optical engine.
 * Supports:
 *   - Block 1 styles: "shaded" (HD Shaded Code — DEFAULT) & "portrait" (CMD Portrait Lines DoG)
 *   - Tint modes: "color" (Photo Color — DEFAULT), "white", "green", "amber"
 *   - Flow modes: "mutate" (Live Vars Only — DEFAULT), "both", "scroll"
 *   - Sliders/toggles: size, threshold, contrast, sharpness, bgCodeFloor, zoom, speed, invert, fitMode
 */

const VAR_NAMES = [
  'px', 'vx', 'vy', 'dx', 'dy', 'ax', 'idx', 'row', 'col', 'buf',
  'ptr', 'lum', 'val', 'mem', 'reg', 'sum', 'acc', 'cnt', 'len', 'pos',
  'err', 'sig', 'raw', 'out', 'tmp', 'cur', 'nxt', 'ref', 'cfg', 'ctx',
  'node', 'mask', 'grid', 'cell', 'seed', 'hash', 'rate', 'step', 'sync',
  'frame', 'alpha', 'delta', 'depth', 'norm', 'bias', 'edge', 'kern'
];

const FUNC_NAMES = [
  'scan', 'eval', 'map', 'mix', 'load', 'calc', 'push', 'emit', 'read',
  'sync', 'step', 'mask', 'fold', 'wrap', 'hash', 'pack', 'draw', 'bind',
  'exec', 'init', 'seek', 'clip', 'fade', 'swap', 'tick', 'loop', 'proc'
];

const OPS = ['+', '-', '*', '^', '|', '&', '<<', '>>', '%'];
const HEX_CHARS = '0123456789abcdef';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, lo, hiInclusive) {
  return lo + Math.floor(rng() * (hiInclusive - lo + 1));
}

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

function randNum(rng) {
  const kind = randInt(rng, 0, 5);
  if (kind === 0) return `0x${randInt(rng, 0x10, 0xfff).toString(16)}`;
  if (kind === 1) return (0.01 + rng() * 9.98).toFixed(2);
  if (kind === 2) return String(randInt(rng, 0, 999));
  if (kind === 3) return String(randInt(rng, 2, 64));
  if (kind === 4) return `0b${randInt(rng, 0, 15).toString(2).padStart(4, '0')}`;
  return String(randInt(rng, 100, 9999));
}

function makeCodeStatement(rng) {
  const v1 = pick(rng, VAR_NAMES);
  const v2 = pick(rng, VAR_NAMES);
  const fn = pick(rng, FUNC_NAMES);
  const op = pick(rng, OPS);
  const n1 = randNum(rng);
  const n2 = randNum(rng);
  const pat = randInt(rng, 0, 7);

  if (pat === 0) return `${v1}=${fn}(${v2},${n1});`;
  if (pat === 1) return `${v1}[${randInt(rng, 0, 99)}]${op}=${n1};`;
  if (pat === 2) return `if(${v1}>${n2}){${v2}=${n1};}`;
  if (pat === 3) return `for(i=0;i<${randInt(rng, 4, 64)};i++)${v1}+=${v2}[i];`;
  if (pat === 4) return `ret=(${v1}${op}${v2})+${n1};`;
  if (pat === 5) return `${v1}=${v2}.${fn}(${n1},${n2});`;
  if (pat === 6) return `${v1}_${randInt(rng, 1, 99)}=${n1};`;
  return `${fn}(${v1}+${n1},${v2}*${randInt(rng, 2, 9)});`;
}

function generateCodeLine(minLen, rng) {
  let s = '';
  while (s.length < minLen) s += makeCodeStatement(rng);
  return s;
}

export class CodeBuffer {
  constructor(seed = 1337) {
    this.rng = mulberry32(seed);
    this.poolWidth = 420;
    this.poolCount = 180;
    this.poolLines = new Array(this.poolCount);
    this.rowOffsets = new Float64Array(this.poolCount);
    this.rowSpeeds = new Float64Array(this.poolCount);
    for (let i = 0; i < this.poolCount; i++) {
      this.poolLines[i] = generateCodeLine(this.poolWidth, this.rng);
      this.rowOffsets[i] = this.rng() * this.poolWidth;
      this.rowSpeeds[i] = 0.35 + this.rng() * 1.0;
    }
    this.vScroll = 0;
  }

  tick(dt, speed, flowMode) {
    if (speed <= 0.001) return;
    if (flowMode === 'scroll' || flowMode === 'both') {
      this.vScroll = (this.vScroll + dt * speed * 3.6) % this.poolCount;
    }
    if (flowMode === 'mutate' || flowMode === 'both') {
      for (let i = 0; i < this.poolCount; i++) {
        this.rowOffsets[i] = (this.rowOffsets[i] + dt * speed * 7.5 * this.rowSpeeds[i]) % this.poolWidth;
      }
      const mutations = Math.max(1, Math.floor(speed * 10));
      for (let m = 0; m < mutations; m++) {
        const li = Math.floor(this.rng() * this.poolCount);
        const s = this.poolLines[li];
        const pos = Math.floor(this.rng() * s.length);
        const ch = s[pos];
        if (ch >= '0' && ch <= '9') {
          this.poolLines[li] = s.slice(0, pos) + String(Math.floor(this.rng() * 10)) + s.slice(pos + 1);
        } else if (
          ch >= 'a' && ch <= 'f' &&
          pos > 0 &&
          'x0123456789abcdef'.includes(s[pos - 1])
        ) {
          this.poolLines[li] = s.slice(0, pos) + HEX_CHARS[Math.floor(this.rng() * 16)] + s.slice(pos + 1);
        }
      }
    }
  }

  getRow(y, cols) {
    const idx = (y + Math.floor(this.vScroll)) % this.poolCount;
    const line = this.poolLines[idx];
    const off = Math.floor(this.rowOffsets[idx]) % line.length;
    let doubled = line + line;
    while (doubled.length < off + cols) doubled += line;
    return doubled.slice(off, off + cols);
  }
}

/* ── Fast separable Gaussian blur for grayscale buffers (matches PIL GaussianBlur) ── */
function makeGaussianKernel(radius) {
  const sigma = Math.max(0.4, radius);
  const half = Math.max(1, Math.ceil(sigma * 2.5));
  const size = half * 2 + 1;
  const k = new Float32Array(size);
  let sum = 0;
  for (let i = -half; i <= half; i++) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    k[i + half] = v;
    sum += v;
  }
  for (let i = 0; i < size; i++) k[i] /= sum;
  return { k, half };
}

function gaussianBlurGray(src, w, h, radius) {
  const { k, half } = makeGaussianKernel(radius);
  const tmp = new Float32Array(w * h);
  const out = new Uint8Array(w * h);

  // Horizontal pass
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let i = -half; i <= half; i++) {
        const sx = Math.max(0, Math.min(w - 1, x + i));
        acc += src[row + sx] * k[i + half];
      }
      tmp[row + x] = acc;
    }
  }

  // Vertical pass
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let acc = 0;
      for (let i = -half; i <= half; i++) {
        const sy = Math.max(0, Math.min(h - 1, y + i));
        acc += tmp[sy * w + x] * k[i + half];
      }
      out[row + x] = Math.max(0, Math.min(255, Math.round(acc)));
    }
  }
  return out;
}

function autoContrastGray(gray, cutoffPct = 1) {
  const len = gray.length;
  const hist = new Uint32Array(256);
  for (let i = 0; i < len; i++) hist[gray[i]]++;
  const cut = Math.floor(len * (cutoffPct / 100));

  let lo = 0;
  let hi = 255;
  let acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc > cut) { lo = i; break; }
  }
  acc = 0;
  for (let i = 255; i >= 0; i--) {
    acc += hist[i];
    if (acc > cut) { hi = i; break; }
  }
  if (hi <= lo) return new Uint8Array(gray);

  const out = new Uint8Array(len);
  const scale = 255 / (hi - lo);
  for (let i = 0; i < len; i++) {
    const v = Math.round((gray[i] - lo) * scale);
    out[i] = v < 0 ? 0 : v > 255 ? 255 : v;
  }
  return out;
}

function applyContrastGray(gray, contrast) {
  if (Math.abs(contrast - 1.0) <= 0.02) return gray;
  let sum = 0;
  for (let i = 0; i < gray.length; i++) sum += gray[i];
  const mean = sum / gray.length;
  const out = new Uint8Array(gray.length);
  for (let i = 0; i < gray.length; i++) {
    const v = Math.round(mean + (gray[i] - mean) * contrast);
    out[i] = v < 0 ? 0 : v > 255 ? 255 : v;
  }
  return out;
}

/**
 * Exact JS port of CodeCMD's Difference-of-Gaussians portrait contour extractor.
 * Returns Uint8Array(cols * rows): 1 = draw code char, 0 = leave empty black space.
 */
export function dogPortraitMask(gray, cols, rows, threshold, invert) {
  // 2x upscale for sub-character Gaussian contour precision
  const upW = cols * 2;
  const upH = rows * 2;
  const hi = new Uint8Array(upW * upH);

  // Bilinear upscale of grayscale cell grid
  for (let y = 0; y < upH; y++) {
    const gy = (y / (upH - 1 || 1)) * (rows - 1);
    const y0 = Math.floor(gy);
    const y1 = Math.min(rows - 1, y0 + 1);
    const fy = gy - y0;
    for (let x = 0; x < upW; x++) {
      const gx = (x / (upW - 1 || 1)) * (cols - 1);
      const x0 = Math.floor(gx);
      const x1 = Math.min(cols - 1, x0 + 1);
      const fx = gx - x0;
      const top = gray[y0 * cols + x0] * (1 - fx) + gray[y0 * cols + x1] * fx;
      const bot = gray[y1 * cols + x0] * (1 - fx) + gray[y1 * cols + x1] * fx;
      hi[y * upW + x] = Math.round(top * (1 - fy) + bot * fy);
    }
  }

  const hiAc = autoContrastGray(hi, 1);
  const g1 = gaussianBlurGray(hiAc, upW, upH, 1.0);
  const g2 = gaussianBlurGray(hiAc, upW, upH, 3.2);

  const th = Math.max(20, Math.min(235, threshold));
  const lineSens = 4.5 + (1.0 - th / 255.0) * 6.0;
  const dog = new Uint8Array(upW * upH);

  for (let i = 0; i < upW * upH; i++) {
    const diff = g1[i] - g2[i];
    const edgeDrop = -diff * lineSens;
    let val = 255.0 - Math.max(0.0, edgeDrop) * 1.45;
    if (hiAc[i] > th + 68) val -= 145.0;
    dog[i] = val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
  }

  // Downsample 2x2 cleanly to terminal cell grid & threshold at 148
  const out = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i00 = (r * 2) * upW + (c * 2);
      const avg = (dog[i00] + dog[i00 + 1] + dog[i00 + upW] + dog[i00 + upW + 1]) * 0.25;
      let drawCode = avg >= 148;
      if (invert) drawCode = !drawCode;
      out[r * cols + c] = drawCode ? 1 : 0;
    }
  }
  return out;
}

/**
 * Prepares aspect-corrected grayscale + RGB cell grids matching CodeCMD's prepare_media_grid.
 */
export function prepareMediaGrid(sourceEl, cols, rows, charW, lineH, zoom, fitMode, contrast, sharpness, scratchCanvas) {
  const sw = sourceEl.naturalWidth || sourceEl.width || 1;
  const sh = sourceEl.naturalHeight || sourceEl.height || 1;
  const pxW = Math.max(1, cols * Math.max(1, charW));
  const pxH = Math.max(1, rows * Math.max(1, lineH));

  const base = fitMode === 'cover'
    ? Math.max(pxW / sw, pxH / sh)
    : Math.min(pxW / sw, pxH / sh);
  const scale = base * Math.max(0.5, zoom);
  const nw = Math.max(1, Math.round(sw * scale));
  const nh = Math.max(1, Math.round(sh * scale));

  // Render straight to grid canvas using high-quality resampling with exact framing math
  scratchCanvas.width = cols;
  scratchCanvas.height = rows;
  const ctx = scratchCanvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, cols, rows);

  const dx = ((pxW - nw) / 2) * (cols / pxW);
  const dy = ((pxH - nh) / 2) * (rows / pxH);
  const dw = nw * (cols / pxW);
  const dh = nh * (rows / pxH);
  ctx.drawImage(sourceEl, dx, dy, dw, dh);

  const rgba = ctx.getImageData(0, 0, cols, rows).data;
  const total = cols * rows;
  const rgb = new Uint8ClampedArray(total * 3);
  const grayRaw = new Uint8Array(total);

  for (let i = 0; i < total; i++) {
    const o = i * 4;
    const a = rgba[o + 3] / 255;
    const r = Math.round(rgba[o] * a);
    const g = Math.round(rgba[o + 1] * a);
    const b = Math.round(rgba[o + 2] * a);
    rgb[i * 3] = r;
    rgb[i * 3 + 1] = g;
    rgb[i * 3 + 2] = b;
    grayRaw[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }

  // Pre-sharpening equivalent to CodeCMD's UnsharpMask
  let sharpenedGray = grayRaw;
  if (sharpness > 1.01) {
    const blurred = gaussianBlurGray(grayRaw, cols, rows, 0.9);
    const amt = (sharpness - 1.0) * 1.15;
    sharpenedGray = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      const diff = grayRaw[i] - blurred[i];
      const v = Math.abs(diff) > 2 ? Math.round(grayRaw[i] + diff * amt) : grayRaw[i];
      sharpenedGray[i] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
    // Also subtly sharpen RGB channels for vivid Photo Color fidelity
    const rgbOut = new Uint8ClampedArray(rgb);
    for (let y = 0; y < rows; y++) {
      const rUp = Math.max(0, y - 1) * cols;
      const rCur = y * cols;
      const rDn = Math.min(rows - 1, y + 1) * cols;
      for (let x = 0; x < cols; x++) {
        const idx = (rCur + x) * 3;
        const cLt = Math.max(0, x - 1);
        const cRt = Math.min(cols - 1, x + 1);
        for (let ch = 0; ch < 3; ch++) {
          const center = rgb[idx + ch];
          const avg = (rgb[(rUp + x) * 3 + ch] + rgb[(rDn + x) * 3 + ch] + rgb[(rCur + cLt) * 3 + ch] + rgb[(rCur + cRt) * 3 + ch]) * 0.25;
          const v = Math.round(center + (center - avg) * Math.min(0.65, amt * 0.35));
          rgbOut[idx + ch] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
      }
    }
    rgb.set(rgbOut);
  }

  let gray = autoContrastGray(sharpenedGray, 1);
  gray = applyContrastGray(gray, contrast);

  return { gray, rgb };
}

function tintStyle(tintMode, lum) {
  const v = Math.max(0, Math.min(255, lum));
  if (tintMode === 'green') return `rgb(${Math.round(v * 0.25)},${v},${Math.round(v * 0.42)})`;
  if (tintMode === 'amber') return `rgb(${v},${Math.round(v * 0.72)},${Math.round(v * 0.16)})`;
  return `rgb(${v},${v},${v})`;
}

/**
 * Pure CodeCMD Renderer onto an HTML5 Canvas.
 * Handles both "shaded" (HD Shaded Code) and "portrait" (CMD Portrait Lines DoG).
 */
export class CodeCMDRenderer {
  constructor() {
    this.fontFamily = 'Consolas, "Cascadia Mono", "Lucida Console", "Courier New", monospace';
    this.scratchCanvas = document.createElement('canvas');
    this.cacheKey = '';
    this.cachedGrid = null;
    this.maskKey = '';
    this.cachedMask = null;
    this.lastTextLines = [];
  }

  clearCache() {
    this.cacheKey = '';
    this.cachedGrid = null;
    this.maskKey = '';
    this.cachedMask = null;
    this.lastTextLines = [];
    this.scratchCanvas.width = 0;
    this.scratchCanvas.height = 0;
  }

  computeMetrics(ctx, width, height, fontSize, showHeader = false) {
    // Support full Size range 0..14 (0 = ultra-micro dense code, 2 = ultra-HD default, 14 = large console)
    const clampedSize = Math.max(0, Math.min(14, fontSize));
    let pxFontSize = 3.6 + clampedSize * 1.1; // 0->3.6px, 1->4.7px, 2->5.8px, 7->11.3px, 14->19px
    ctx.font = `600 ${pxFontSize.toFixed(2)}px ${this.fontFamily}`;
    let measured = ctx.measureText('M'.repeat(20)).width / 20;
    let charW = Math.max(2.1, measured);
    let lineH = Math.max(4.0, pxFontSize * 1.08);
    const padX = 8;
    const topY = showHeader ? 8 + lineH * 2 : 6;
    const padBottom = showHeader ? 8 + lineH : 6;
    let cols = Math.max(36, Math.floor((width - padX * 2) / charW));
    let rows = Math.max(16, Math.floor((height - topY - padBottom) / lineH));

    // Keep browser silky smooth at ultra-small sizes (0..2) on very large/4K screens
    const maxCols = 290;
    const maxRows = 168;
    if (cols > maxCols || rows > maxRows) {
      const scaleUp = Math.max(cols / maxCols, rows / maxRows);
      pxFontSize *= scaleUp;
      ctx.font = `600 ${pxFontSize.toFixed(2)}px ${this.fontFamily}`;
      measured = ctx.measureText('M'.repeat(20)).width / 20;
      charW = Math.max(2.1, measured);
      lineH = Math.max(4.0, pxFontSize * 1.08);
      cols = Math.max(36, Math.floor((width - padX * 2) / charW));
      rows = Math.max(16, Math.floor((height - topY - padBottom) / lineH));
    }

    return { pxFontSize, charW, lineH, padX, topY, cols, rows };
  }

  render(ctx, width, height, sourceEl, sourceId, codeBuf, params, cursorOn = false) {
    ctx.save();
    ctx.fillStyle = '#0c0c0c';
    ctx.fillRect(0, 0, width, height);

    if (!sourceEl || !codeBuf) {
      ctx.restore();
      return { cols: 0, rows: 0 };
    }

    const {
      styleMode = 'shaded',
      tintMode = 'color',
      fontSize = 7,
      threshold = 132,
      contrast = 1.32,
      sharpness = 1.6,
      bgCodeFloor = 28,
      zoom = 1.0,
      fitMode = 'contain',
      invert = false,
      showHeader = false
    } = params;

    const m = this.computeMetrics(ctx, width, height, fontSize, showHeader);
    const { pxFontSize, charW, lineH, padX, topY, cols, rows } = m;

    // Cache prepared grid so static photos render Live Vars at near-zero CPU
    const key = `${sourceId}|${cols}x${rows}|${zoom.toFixed(2)}|${fitMode}|${contrast.toFixed(2)}|${sharpness.toFixed(2)}`;
    if (key !== this.cacheKey || !this.cachedGrid) {
      this.cachedGrid = prepareMediaGrid(sourceEl, cols, rows, charW, lineH, zoom, fitMode, contrast, sharpness, this.scratchCanvas);
      this.cacheKey = key;
      this.maskKey = '';
      this.cachedMask = null;
    }

    const { gray, rgb } = this.cachedGrid;
    ctx.font = `600 ${pxFontSize}px ${this.fontFamily}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';

    if (showHeader) {
      ctx.fillStyle = 'rgb(224,224,224)';
      ctx.fillText('(c) Microsoft Corporation. All rights reserved.', padX, 8);
    }

    const linesTxt = new Array(rows);

    if (styleMode === 'portrait') {
      // CMD Portrait Lines (DoG)
      const mKey = `${key}|${threshold}|${invert}`;
      if (mKey !== this.maskKey || !this.cachedMask) {
        this.cachedMask = dogPortraitMask(gray, cols, rows, threshold, invert);
        this.maskKey = mKey;
      }
      const mask = this.cachedMask;

      if (tintMode !== 'color') {
        ctx.fillStyle = tintStyle(tintMode, 240);
      }

      for (let r = 0; r < rows; r++) {
        const src = codeBuf.getRow(r, cols);
        const base = r * cols;
        const y = topY + r * lineH;
        let line = '';
        for (let c = 0; c < cols; c++) {
          line += mask[base + c] === 0 ? ' ' : src[c];
        }
        linesTxt[r] = line;

        if (tintMode !== 'color') {
          ctx.fillText(line, padX, y);
        } else {
          for (let c = 0; c < cols; c++) {
            const ch = line[c];
            if (ch === ' ') continue;
            const o = (base + c) * 3;
            ctx.fillStyle = `rgb(${Math.min(255, rgb[o] + 25)},${Math.min(255, rgb[o + 1] + 25)},${Math.min(255, rgb[o + 2] + 25)})`;
            ctx.fillText(ch, padX + c * charW, y);
          }
        }
      }
    } else {
      // HD Shaded Code (DEFAULT)
      const floor = bgCodeFloor;
      const bias = (128 - threshold) * 0.65;

      for (let r = 0; r < rows; r++) {
        const src = codeBuf.getRow(r, cols);
        const base = r * cols;
        const y = topY + r * lineH;
        linesTxt[r] = src;

        if (tintMode === 'color') {
          for (let c = 0; c < cols; c++) {
            let lum = gray[base + c];
            if (invert) lum = 255 - lum;
            const eff = Math.max(0, Math.min(255, Math.round(lum + bias)));
            if (eff < 12) {
              if (floor <= 0) continue;
              ctx.fillStyle = `rgb(${floor},${floor},${floor})`;
            } else {
              const o = (base + c) * 3;
              const boost = 0.72 + (eff / 255.0) * 0.78;
              ctx.fillStyle = `rgb(${Math.min(255, Math.round(rgb[o] * boost + 10))},${Math.min(255, Math.round(rgb[o + 1] * boost + 10))},${Math.min(255, Math.round(rgb[o + 2] * boost + 12))})`;
            }
            ctx.fillText(src[c], padX + c * charW, y);
          }
        } else {
          let c = 0;
          while (c < cols) {
            let lum = gray[base + c];
            if (invert) lum = 255 - lum;
            const eff = Math.max(0, Math.min(255, Math.round(lum + bias)));
            const shade = eff < 10 ? floor : Math.max(floor, Math.min(255, eff));
            if (shade <= 0) { c++; continue; }
            const bucket = Math.floor(shade / 10);
            let end = c + 1;
            while (end < cols) {
              let nl = gray[base + end];
              if (invert) nl = 255 - nl;
              const ne = Math.max(0, Math.min(255, Math.round(nl + bias)));
              const ns = ne < 10 ? floor : Math.max(floor, Math.min(255, ne));
              if (ns <= 0 || Math.floor(ns / 10) !== bucket) break;
              end++;
            }
            const lvl = Math.min(255, bucket * 10 + 5);
            ctx.fillStyle = tintStyle(tintMode, lvl);
            ctx.fillText(src.slice(c, end), padX + c * charW, y);
            c = end;
          }
        }
      }
    }

    this.lastTextLines = linesTxt;

    if (showHeader && cursorOn) {
      const lastY = topY + rows * lineH + 2;
      ctx.fillStyle = tintMode === 'color' ? 'rgb(232,232,232)' : tintStyle(tintMode, 232);
      ctx.fillRect(padX, lastY, Math.max(5, charW), Math.max(7, lineH - 2));
    }

    ctx.restore();
    return { cols, rows };
  }
}
