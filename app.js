import {
  createPrivacyVault,
  formatBytes,
  validateImageFile
} from './privacy.js?v=3';
import {
  CodeBuffer,
  CodeCMDRenderer
} from './codecmd-engine.js?v=3';

/* ── DOM References ── */
const homeView = document.getElementById('homeView');
const studioView = document.getElementById('studioView');
const btnUploadPhoto = document.getElementById('btnUploadPhoto');
const errorMessage = document.getElementById('errorMessage');
const statusMemory = document.getElementById('statusMemory');

const compareFrame = document.getElementById('compareFrame');
const compareBeforeWrap = document.getElementById('compareBeforeWrap');
const compareHandle = document.getElementById('compareHandle');

const fileTitle = document.getElementById('fileTitle');
const statusText = document.getElementById('statusText');
const btnToggleControls = document.getElementById('btnToggleControls');
const btnFullscreen = document.getElementById('btnFullscreen');
const btnClear = document.getElementById('btnClear');
const canvasStage = document.getElementById('canvasStage');
const outputCanvas = document.getElementById('outputCanvas');
const controlsPanel = document.getElementById('controlsPanel');
const footerMemory = document.getElementById('footerMemory');

const btnNewPhoto = document.getElementById('btnNewPhoto');
const selStyle = document.getElementById('selStyle');
const selTint = document.getElementById('selTint');
const selFlow = document.getElementById('selFlow');
const btnPlayPause = document.getElementById('btnPlayPause');
const btnSavePng = document.getElementById('btnSavePng');
const btnSaveTxt = document.getElementById('btnSaveTxt');
const btnExportVideo = document.getElementById('btnExportVideo');

const rngSize = document.getElementById('rngSize');
const rngThreshold = document.getElementById('rngThreshold');
const rngContrast = document.getElementById('rngContrast');
const rngSharp = document.getElementById('rngSharp');
const rngBgCode = document.getElementById('rngBgCode');
const rngZoom = document.getElementById('rngZoom');
const rngSpeed = document.getElementById('rngSpeed');
const chkInvert = document.getElementById('chkInvert');
const chkFillScreen = document.getElementById('chkFillScreen');

const valSize = document.getElementById('valSize');
const valThreshold = document.getElementById('valThreshold');
const valContrast = document.getElementById('valContrast');
const valSharp = document.getElementById('valSharp');
const valBgCode = document.getElementById('valBgCode');
const valZoom = document.getElementById('valZoom');
const valSpeed = document.getElementById('valSpeed');

const imageInput = document.getElementById('imageInput');

const outCtx = outputCanvas.getContext('2d', { alpha: false });

/* ── Zero-Retention Memory Vault ── */
const vault = createPrivacyVault((audit) => {
  const txt = `${formatBytes(audit.trackedRAM)} Retained`;
  statusMemory.textContent = txt;
  footerMemory.textContent = txt;
});
vault.registerCanvas(outputCanvas);

/* ── Engines & State ── */
let compareSplitPct = 50;
let isDraggingSplit = false;

const studioCodeBuf = new CodeBuffer(2048);
const studioRenderer = new CodeCMDRenderer();
let studioSourceCanvas = null;
let studioSourceId = '';
let activeObjectUrl = null;
let activeFileBase = 'beautiful-code';
let playing = true;
let cursorOn = true;
let cursorTimer = 0;
let lastTime = performance.now();
let rafId = null;
let estimatedRamArr = null;

// Exact CodeCMD defaults requested by user:
// Block 1: "HD Shaded Code" (shaded) default, "CMD Portrait Lines (DoG)" (portrait) option
// Tint: "Photo Color" (color) default
// Flow: "Live Vars Only" (mutate) default
const params = {
  styleMode: 'shaded',
  tintMode: 'color',
  flowMode: 'mutate',
  fontSize: 7,
  threshold: 132,
  contrast: 1.32,
  sharpness: 1.6,
  bgCodeFloor: 28,
  zoom: 1.0,
  speed: 1.0,
  fitMode: 'contain',
  invert: false,
  showHeader: false
};

// Video export state (5s animated live code clip, client-side only)
let isExporting = false;
let exportRecorder = null;
let exportStream = null;
let exportChunks = [];
let exportTimer = null;
let exportExt = 'webm';
let exportMime = 'video/webm';

function showError(msg) {
  errorMessage.textContent = msg;
  errorMessage.hidden = false;
}

function clearError() {
  errorMessage.textContent = '';
  errorMessage.hidden = true;
}

function stripExt(name) {
  const safe = (name || 'beautiful-code').replace(/[^\w.-]+/g, '_');
  const i = safe.lastIndexOf('.');
  return i > 0 ? safe.slice(0, i) : safe;
}

function updateStatusLabel() {
  if (isExporting) return;
  const styleLbl = params.styleMode === 'portrait' ? 'CMD Portrait Lines (DoG)' : 'HD Shaded Code';
  const tintMap = { color: 'Photo Color', white: 'CMD White', green: 'CRT Green', amber: 'Retro Amber' };
  const flowMap = { mutate: 'Live Vars Only', both: 'Scroll + Live Vars', scroll: 'Scroll Only' };
  statusText.textContent = `${styleLbl} · ${tintMap[params.tintMode]} · ${flowMap[params.flowMode]}`;
}

function stopExport(save = false) {
  if (exportTimer) { clearInterval(exportTimer); exportTimer = null; }
  const rec = exportRecorder;
  isExporting = false;
  if (rec && rec.state !== 'inactive') {
    if (!save) { rec.ondataavailable = null; rec.onstop = null; }
    try { rec.stop(); } catch (_) {}
  } else if (!save) {
    cleanupExport();
  }
}

function cleanupExport() {
  if (exportTimer) { clearInterval(exportTimer); exportTimer = null; }
  exportRecorder = null;
  exportChunks = [];
  if (exportStream) {
    try { exportStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
    exportStream = null;
  }
  isExporting = false;
  btnExportVideo.textContent = 'Export Video';
  btnExportVideo.classList.remove('active');
}

function wipeSession(returnHome = false) {
  stopExport(false);
  cleanupExport();
  if (activeObjectUrl) {
    vault.revokeObjectUrl(activeObjectUrl);
    activeObjectUrl = null;
  }
  if (estimatedRamArr) {
    vault.zeroBuffer(estimatedRamArr);
    estimatedRamArr = null;
  }
  if (studioSourceCanvas) {
    try {
      const ctx = studioSourceCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, studioSourceCanvas.width, studioSourceCanvas.height);
      studioSourceCanvas.width = 0;
      studioSourceCanvas.height = 0;
    } catch (_) {}
    studioSourceCanvas = null;
  }
  studioSourceId = '';
  studioRenderer.clearCache();
  imageInput.value = '';
  vault.purgeAll();

  if (returnHome) {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    studioView.hidden = true;
    homeView.hidden = false;
  }
}

vault.registerCleanup(() => {
  stopExport(false);
  cleanupExport();
  if (estimatedRamArr) { try { estimatedRamArr.fill(0); } catch (_) {} estimatedRamArr = null; }
  if (studioSourceCanvas) {
    try { studioSourceCanvas.width = 0; studioSourceCanvas.height = 0; } catch (_) {}
    studioSourceCanvas = null;
  }
  studioRenderer.clearCache();
  imageInput.value = '';
});

/* ── Homepage Before / After Slider ── */
function setCompareSplit(pct) {
  compareSplitPct = Math.max(4, Math.min(96, pct));
  compareBeforeWrap.style.clipPath = `inset(0 ${100 - compareSplitPct}% 0 0)`;
  compareHandle.style.left = `${compareSplitPct}%`;
  compareHandle.setAttribute('aria-valuenow', String(Math.round(compareSplitPct)));
}

function pointerToSplit(clientX) {
  const rect = compareFrame.getBoundingClientRect();
  if (rect.width <= 0) return;
  setCompareSplit(((clientX - rect.left) / rect.width) * 100);
}

compareFrame.addEventListener('pointerdown', (e) => {
  isDraggingSplit = true;
  compareFrame.setPointerCapture?.(e.pointerId);
  pointerToSplit(e.clientX);
});
compareFrame.addEventListener('pointermove', (e) => {
  if (isDraggingSplit) pointerToSplit(e.clientX);
});
window.addEventListener('pointerup', () => { isDraggingSplit = false; });
compareHandle.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') setCompareSplit(compareSplitPct - 4);
  if (e.key === 'ArrowRight') setCompareSplit(compareSplitPct + 4);
});

/* ── Studio Photo Loader (strictly Photo Only, max 8 MB) ── */
function handlePhotoFile(file) {
  const check = validateImageFile(file);
  if (!check.ok) {
    showError(check.error);
    return;
  }

  clearError();
  wipeSession(false);
  activeFileBase = stripExt(file.name);

  const url = vault.trackObjectUrl(file);
  activeObjectUrl = url;

  homeView.hidden = true;
  studioView.hidden = false;
  fileTitle.textContent = `${file.name} (${formatBytes(file.size)})`;
  updateStatusLabel();

  const img = new Image();
  img.decoding = 'async';

  img.onload = () => {
    try {
      const nw = img.naturalWidth || img.width;
      const nh = img.naturalHeight || img.height;

      // Copy into bounded working canvas (max 1400px edge) so zooming/sharpening stays crisp & fast
      const maxEdge = 1400;
      const s = Math.min(1, maxEdge / Math.max(nw, nh));
      studioSourceCanvas = document.createElement('canvas');
      studioSourceCanvas.width = Math.max(1, Math.round(nw * s));
      studioSourceCanvas.height = Math.max(1, Math.round(nh * s));
      const ctx = studioSourceCanvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, studioSourceCanvas.width, studioSourceCanvas.height);

      // Track approximate working RAM for honest retention indicator
      estimatedRamArr = new Uint8Array(Math.min(200000, studioSourceCanvas.width * studioSourceCanvas.height));
      vault.trackBuffer(estimatedRamArr);
      studioSourceId = `img-${Date.now()}`;

      // Detach handlers BEFORE removing src so Chromium never fires a spurious error
      img.onload = null;
      img.onerror = null;
      img.removeAttribute('src');
      vault.revokeObjectUrl(url);
      activeObjectUrl = null;
      imageInput.value = '';
      playing = true;
      btnPlayPause.textContent = 'Pause';
    } catch (err) {
      img.onload = null;
      img.onerror = null;
      img.removeAttribute('src');
      wipeSession(true);
      showError(`Unable to process this image (${err?.message || 'error'}).`);
    }
  };

  img.onerror = () => {
    if (activeObjectUrl !== url) return;
    img.onload = null;
    img.onerror = null;
    img.removeAttribute('src');
    wipeSession(true);
    showError('Could not load the selected image file. Please try JPG, PNG, WebP, GIF, or BMP.');
  };

  img.src = url;
}

/* ── Main Animation Loop (~30 FPS) ── */
function sizeStudioCanvas() {
  const rect = canvasStage.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.floor(rect.width);
  const h = Math.floor(rect.height);
  if (outputCanvas.width !== Math.floor(w * dpr) || outputCanvas.height !== Math.floor(h * dpr)) {
    outputCanvas.width = Math.floor(w * dpr);
    outputCanvas.height = Math.floor(h * dpr);
    outCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  return { w, h };
}

function mainLoop(now) {
  const dt = Math.min(0.08, (now - lastTime) / 1000);
  if (dt >= 0.032) {
    lastTime = now;
    cursorTimer += dt;
    if (cursorTimer >= 0.45) {
      cursorTimer = 0;
      cursorOn = !cursorOn;
    }

    if (!studioView.hidden && studioSourceCanvas) {
      const sz = sizeStudioCanvas();
      if (sz) {
        if (playing) {
          studioCodeBuf.tick(dt, params.speed, params.flowMode);
        }
        studioRenderer.render(outCtx, sz.w, sz.h, studioSourceCanvas, studioSourceId, studioCodeBuf, params, cursorOn);
      }
    }
  }
  rafId = requestAnimationFrame(mainLoop);
}

/* ── Exports (Client-Side Only) ── */
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch (_) {} }, 2000);
}

function savePng() {
  if (!studioSourceCanvas || !outputCanvas.width) return;
  const a = document.createElement('a');
  a.href = outputCanvas.toDataURL('image/png');
  a.download = `${activeFileBase}-${params.styleMode}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  statusText.textContent = 'Saved PNG locally';
  setTimeout(updateStatusLabel, 1800);
}

function saveTxt() {
  if (!studioSourceCanvas || !studioRenderer.lastTextLines.length) return;
  const text = studioRenderer.lastTextLines.join('\n');
  downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${activeFileBase}-${params.styleMode}.txt`);
  statusText.textContent = 'Saved TXT locally';
  setTimeout(updateStatusLabel, 1800);
}

function pickVideoMime() {
  const opts = [
    { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' }
  ];
  if (typeof MediaRecorder === 'undefined') return null;
  for (const o of opts) {
    if (MediaRecorder.isTypeSupported(o.mime)) return o;
  }
  return null;
}

function exportAnimatedClip() {
  if (isExporting) {
    stopExport(true);
    return;
  }
  if (!studioSourceCanvas || !outputCanvas.captureStream) {
    statusText.textContent = 'Video export is not supported in this browser.';
    return;
  }
  const fmt = pickVideoMime();
  if (!fmt) {
    statusText.textContent = 'No supported recording format found in this browser.';
    return;
  }

  exportMime = fmt.mime;
  exportExt = fmt.ext;
  exportChunks = [];
  if (!playing) {
    playing = true;
    btnPlayPause.textContent = 'Pause';
  }

  try {
    exportStream = outputCanvas.captureStream(30);
    exportRecorder = new MediaRecorder(exportStream, {
      mimeType: exportMime,
      videoBitsPerSecond: 6_000_000
    });
  } catch (err) {
    cleanupExport();
    statusText.textContent = `Export failed (${err?.message || 'error'}).`;
    return;
  }

  exportRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) exportChunks.push(e.data);
  };
  exportRecorder.onstop = () => {
    const chunks = exportChunks;
    const ext = exportExt;
    const mime = exportMime.split(';')[0];
    cleanupExport();
    if (chunks.length > 0) {
      downloadBlob(new Blob(chunks, { type: mime }), `${activeFileBase}-${params.styleMode}.${ext}`);
      statusText.textContent = `Exported .${ext} (5s live clip)`;
      setTimeout(updateStatusLabel, 2400);
    } else {
      updateStatusLabel();
    }
  };

  isExporting = true;
  btnExportVideo.textContent = 'Stop Export';
  btnExportVideo.classList.add('active');
  const durationMs = 5000;
  const startedAt = performance.now();
  statusText.textContent = 'Exporting 5s live clip... 0%';
  exportRecorder.start(250);

  exportTimer = setInterval(() => {
    const elapsed = performance.now() - startedAt;
    const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
    statusText.textContent = `Exporting 5s live clip... ${pct}%`;
    if (elapsed >= durationMs) {
      stopExport(true);
    }
  }, 150);
}

/* ── Fullscreen & Controls Toggle ── */
function toggleControls() {
  const vis = controlsPanel.hidden;
  controlsPanel.hidden = !vis;
  btnToggleControls.textContent = vis ? 'Controls (H)' : 'Show (H)';
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    studioView.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

document.addEventListener('fullscreenchange', () => {
  btnFullscreen.textContent = document.fullscreenElement ? 'Exit Fullscreen' : 'Fullscreen';
});

/* ── Wire Up Events ── */
btnUploadPhoto.addEventListener('click', () => imageInput.click());
btnNewPhoto.addEventListener('click', () => imageInput.click());

imageInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (file) handlePhotoFile(file);
});

['dragenter', 'dragover'].forEach((ev) => {
  homeView.addEventListener(ev, (e) => {
    e.preventDefault();
    homeView.classList.add('drag-over');
  });
});
['dragleave', 'drop'].forEach((ev) => {
  homeView.addEventListener(ev, (e) => {
    e.preventDefault();
    homeView.classList.remove('drag-over');
  });
});
homeView.addEventListener('drop', (e) => {
  const file = e.dataTransfer?.files?.[0];
  if (file) handlePhotoFile(file);
});

selStyle.addEventListener('change', () => {
  params.styleMode = selStyle.value;
  updateStatusLabel();
});
selTint.addEventListener('change', () => {
  params.tintMode = selTint.value;
  updateStatusLabel();
});
selFlow.addEventListener('change', () => {
  params.flowMode = selFlow.value;
  updateStatusLabel();
});

rngSize.addEventListener('input', () => {
  params.fontSize = Number(rngSize.value);
  valSize.textContent = String(params.fontSize);
});
rngThreshold.addEventListener('input', () => {
  params.threshold = Number(rngThreshold.value);
  valThreshold.textContent = String(params.threshold);
});
rngContrast.addEventListener('input', () => {
  params.contrast = Number(rngContrast.value) / 100;
  valContrast.textContent = params.contrast.toFixed(2);
});
rngSharp.addEventListener('input', () => {
  params.sharpness = Number(rngSharp.value) / 100;
  valSharp.textContent = params.sharpness.toFixed(2);
});
rngBgCode.addEventListener('input', () => {
  params.bgCodeFloor = Number(rngBgCode.value);
  valBgCode.textContent = String(params.bgCodeFloor);
});
rngZoom.addEventListener('input', () => {
  params.zoom = Number(rngZoom.value) / 100;
  valZoom.textContent = params.zoom.toFixed(2);
});
rngSpeed.addEventListener('input', () => {
  params.speed = Number(rngSpeed.value) / 10;
  valSpeed.textContent = params.speed.toFixed(1);
});

chkInvert.addEventListener('change', () => { params.invert = chkInvert.checked; });
chkFillScreen.addEventListener('change', () => { params.fitMode = chkFillScreen.checked ? 'cover' : 'contain'; });

btnPlayPause.addEventListener('click', () => {
  playing = !playing;
  btnPlayPause.textContent = playing ? 'Pause' : 'Play';
});
btnSavePng.addEventListener('click', savePng);
btnSaveTxt.addEventListener('click', saveTxt);
btnExportVideo.addEventListener('click', exportAnimatedClip);
btnToggleControls.addEventListener('click', toggleControls);
btnFullscreen.addEventListener('click', toggleFullscreen);
btnClear.addEventListener('click', () => wipeSession(true));

document.addEventListener('keydown', (e) => {
  if (studioView.hidden) return;
  if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (e.key === 'h' || e.key === 'H') { e.preventDefault(); toggleControls(); }
  else if (e.key === ' ') { e.preventDefault(); btnPlayPause.click(); }
  else if (e.key === 'F11') { e.preventDefault(); toggleFullscreen(); }
});

// Initialize
vault.notify();
setCompareSplit(50);
rafId = requestAnimationFrame(mainLoop);
