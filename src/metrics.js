// Quick browser-side measurements. They are hints for where to look, not a quality score.
const seek = (v, t) => new Promise((r) => { const done = () => { v.removeEventListener('seeked', done); r(); }; v.addEventListener('seeked', done); v.currentTime = t; setTimeout(done, 1500); });

function grey(src, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data; const o = new Float32Array(w * h);
  for (let i = 0; i < o.length; i++) o[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  return o;
}
const mad = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
const mean = (a) => { let s = 0; for (const x of a) s += x; return s / a.length; };

export async function measure(url, refBlob) {
  const v = document.createElement('video'); v.muted = true; v.src = url; v.preload = 'auto';
  await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error('unreadable video')); });
  const W = 320; const H = Math.round((W * v.videoHeight) / v.videoWidth); const N = 8;
  const pairs = []; const sharp = []; const lum = []; let first = null;
  for (let k = 0; k < N; k++) {
    const t = Math.min(v.duration - 0.1, 0.02 + (k * (v.duration - 0.2)) / (N - 1));
    await seek(v, t); const a = grey(v, W, H); if (!first) first = a;
    let s = 0; let s2 = 0; let n = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; const l = 4 * a[i] - a[i - 1] - a[i + 1] - a[i - W] - a[i + W]; s += l; s2 += l * l; n++; }
    sharp.push(s2 / n - (s / n) ** 2); lum.push(mean(a));
    await seek(v, Math.min(v.duration - 0.02, t + 1 / 12)); pairs.push(mad(a, grey(v, W, H)));
  }
  let start = null;
  if (refBlob) {
    const bmp = await createImageBitmap(refBlob); const r = v.videoWidth / v.videoHeight;
    let w = bmp.width; let h = bmp.height; let sx = 0; let sy = 0;
    if (w / h > r) { sx = (w - h * r) / 2; w = h * r; } else { sy = (h - w / r) / 2; h = w / r; }
    const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d').drawImage(bmp, sx, sy, w, h, 0, 0, W, H);
    start = Math.max(0, 100 - mad(first, grey(c, W, H)) * 2);
  }
  const m = mean(lum); const flick = Math.sqrt(mean(lum.map((x) => (x - m) ** 2)));
  return { sharp: mean(sharp), motion: mean(pairs), flicker: flick, start, w: v.videoWidth, h: v.videoHeight, dur: v.duration };
}

export async function waveform(blob, n = 160) {
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  try {
    const buf = await new Ctx(1, 1, 44100).decodeAudioData(await blob.arrayBuffer());
    const d = buf.getChannelData(0); const step = Math.max(1, Math.floor(d.length / n)); const out = [];
    for (let i = 0; i < n; i++) { let p = 0; for (let k = i * step; k < Math.min(d.length, (i + 1) * step); k += 4) p = Math.max(p, Math.abs(d[k])); out.push(p); }
    return Math.max(...out) > 0.002 ? out : null;
  } catch { return null; }
}
