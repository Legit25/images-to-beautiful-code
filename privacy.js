/**
 * Zero-Retention Memory Vault (Images <= 8 MB)
 * No localStorage, sessionStorage, cookies, IndexedDB, Cache API, or uploads.
 */

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateImageFile(file) {
  if (!file) return { ok: false, error: 'No image selected.' };
  const type = (file.type || '').toLowerCase();
  const name = file.name || '';
  const isImage = type.startsWith('image/') || (!type && IMAGE_EXT_RE.test(name));
  if (!isImage) {
    return {
      ok: false,
      error: `Unsupported file type ("${file.type || name}"). Please upload JPG, PNG, WebP, GIF, BMP, or AVIF.`
    };
  }
  if (file.size === 0) return { ok: false, error: 'Selected image file is empty (0 B).' };
  if (file.size > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: `Image is ${formatBytes(file.size)}, which exceeds the strict 8 MB limit.`
    };
  }
  return { ok: true };
}

export function createPrivacyVault(onUpdate) {
  const objectUrls = new Set();
  const buffers = new Set();
  const canvases = new Set();
  const cleanups = new Set();

  function trackedRAM() {
    let total = 0;
    for (const buf of buffers) total += buf?.byteLength || 0;
    return total;
  }

  function notify() {
    if (typeof onUpdate === 'function') {
      onUpdate({ trackedRAM: trackedRAM(), objectUrlCount: objectUrls.size });
    }
  }

  function trackObjectUrl(blob) {
    const url = URL.createObjectURL(blob);
    objectUrls.add(url);
    notify();
    return url;
  }

  function revokeObjectUrl(url) {
    if (!url) return;
    try { URL.revokeObjectURL(url); } catch (_) {}
    objectUrls.delete(url);
    notify();
  }

  function trackBuffer(arr) {
    if (arr && arr.buffer) {
      buffers.add(arr);
      notify();
    }
    return arr;
  }

  function zeroBuffer(arr) {
    if (!arr) return;
    try { if (typeof arr.fill === 'function') arr.fill(0); } catch (_) {}
    buffers.delete(arr);
    notify();
  }

  function registerCanvas(c) {
    if (c) canvases.add(c);
  }

  function registerCleanup(fn) {
    if (typeof fn === 'function') cleanups.add(fn);
  }

  function purgeAll() {
    for (const fn of cleanups) {
      try { fn(); } catch (_) {}
    }
    for (const buf of Array.from(buffers)) {
      try { if (typeof buf.fill === 'function') buf.fill(0); } catch (_) {}
      buffers.delete(buf);
    }
    for (const url of Array.from(objectUrls)) {
      try { URL.revokeObjectURL(url); } catch (_) {}
      objectUrls.delete(url);
    }
    for (const c of canvases) {
      try {
        const ctx = c.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, c.width, c.height);
        c.width = 0;
        c.height = 0;
      } catch (_) {}
    }
    notify();
  }

  window.addEventListener('pagehide', purgeAll);
  window.addEventListener('beforeunload', purgeAll);
  window.addEventListener('unload', purgeAll);

  return {
    trackObjectUrl,
    revokeObjectUrl,
    trackBuffer,
    zeroBuffer,
    registerCanvas,
    registerCleanup,
    purgeAll,
    notify
  };
}
