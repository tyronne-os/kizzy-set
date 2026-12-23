// Listening tools: open a source at a minute mark, measure a voice, describe it in words, and master to a target.
import * as H from './holla.js';

export const youtubeId = (u) => u.match(/(?:youtu\.be\/|v=|shorts\/|embed\/|live\/)([\w-]{11})/)?.[1] || null;
export function findSource(text) {
  const url = text.match(/https?:\/\/[^\s"'<>]+/)?.[0]?.replace(/[).,]+$/, ''); if (!url) return null;
  const rest = text.replace(url, ' '); const q = url.match(/[?&#](?:t|start)=(\d+h)?(\d+m)?(\d+)?s?/); const mark = rest.match(/\b(\d{1,2}(?::\d{2}){1,2})\b/)?.[1]; const min = rest.match(/\b(?:minute|min)\s*(?:mark\s*)?(\d{1,3})\b/i)?.[1] || rest.match(/\b(\d{1,3})\s*(?:minute|min)\b/i)?.[1];
  const at = mark ? H.seconds(mark) : min ? +min * 60 : q ? (parseInt(q[1]) || 0) * 3600 + (parseInt(q[2]) || 0) * 60 + (parseInt(q[3]) || 0) : 0; return { url, at, yt: youtubeId(url) };
}

// Records what the person plays in a tab they choose. Nothing is kept beyond the few seconds being studied.
export async function listenToTab(secs, tick) {
  if (!navigator.mediaDevices?.getDisplayMedia) throw new Error("This browser can't share a tab's sound. Open Kizzy Set in Chrome or Edge, or upload a clip.");
  let s; try { s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false }, preferCurrentTab: true, selfBrowserSurface: 'include', systemAudio: 'include' }); } catch { throw new Error('Nothing was shared. Try again, choose the tab that is playing, and turn on "Share tab audio".'); }
  const a = s.getAudioTracks(); if (!a.length) { s.getTracks().forEach((t) => t.stop()); throw new Error('That share had no sound. Try again and turn on "Share tab audio".'); }
  const r = new MediaRecorder(new MediaStream(a)); const parts = []; r.ondataavailable = (e) => parts.push(e.data); const end = new Promise((ok) => { r.onstop = ok; }); r.start(250); const t0 = Date.now(); while (Date.now() - t0 < secs * 1000 && r.state === 'recording' && a[0].readyState === 'live') { tick(Math.ceil(secs - (Date.now() - t0) / 1000)); await new Promise((x) => setTimeout(x, 250)); } if (r.state === 'recording') r.stop(); await end; s.getTracks().forEach((t) => t.stop()); return new Blob(parts, { type: r.mimeType });
}

/* ---------- measuring ---------- */
const db = (x) => 20 * Math.log10(Math.max(x, 1e-6)); const pct = (a, p) => a[Math.min(a.length - 1, Math.max(0, Math.floor(p * a.length)))];
async function bandLevel(buf, lo, hi) { const c = new OfflineAudioContext(1, buf.length, buf.sampleRate); const s = c.createBufferSource(); s.buffer = buf; let n = s; for (const [t, f] of [['highpass', lo], ['highpass', lo], ['lowpass', hi], ['lowpass', hi]]) { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; n.connect(b); n = b; } n.connect(c.destination); s.start(); const d = (await c.startRendering()).getChannelData(0); let e = 0; for (let i = 0; i < d.length; i++) e += d[i] * d[i]; return db(Math.sqrt(e / d.length)); }
export async function measure(buf) {
  const len = Math.min(buf.duration, 25); const c = new OfflineAudioContext(1, Math.floor(len * 16000), 16000); const s = c.createBufferSource(); s.buffer = buf; s.connect(c.destination); s.start(); const d = (await c.startRendering()).getChannelData(0); const sr = 16000; const W = 640; const hop = 320;
  const lev = []; for (let i = 0; i + W < d.length; i += hop) { let e = 0; for (let j = i; j < i + W; j++) e += d[j] * d[j]; lev.push(Math.sqrt(e / W)); } const sorted = [...lev].sort((a, b) => a - b); const top = pct(sorted, 0.95) || 1e-6; const gate = Math.max(top * 0.12, 1e-4);
  const f0 = []; const clear = []; let voiced = 0; let active = 0;
  for (let k = 0; k < lev.length; k += 2) { if (lev[k] < gate) continue; active++; const i = k * hop; if (i + 1200 > d.length) break; let best = 0; let bl = 0; let e0 = 0; for (let j = 0; j < W; j++) e0 += d[i + j] ** 2; const ac = new Float32Array(260); for (let L = 40; L < 258; L++) { let x = 0; let e1 = 0; for (let j = 0; j < W; j += 2) { x += d[i + j] * d[i + j + L]; e1 += d[i + j + L] ** 2; } ac[L] = (2 * x) / Math.sqrt(e0 * 2 * e1 + 1e-12); if (ac[L] > best) { best = ac[L]; bl = L; } } for (let L = 41; L < bl * 0.8; L++) if (ac[L] > best * 0.92 && ac[L] >= ac[L - 1] && ac[L] >= ac[L + 1]) { bl = L; break; } if (best > 0.55) { voiced++; f0.push(sr / bl); clear.push(Math.min(1, best)); } }
  f0.sort((a, b) => a - b); const pitch = f0.length > 5 ? pct(f0, 0.5) : 0; const span = pitch ? 12 * Math.log2(pct(f0, 0.9) / pct(f0, 0.1)) : 0;
  let syl = 0; let up = false; const sm = lev.map((_, i) => (lev[i - 2] || 0) + (lev[i - 1] || 0) + lev[i] + (lev[i + 1] || 0) + (lev[i + 2] || 0)); let low = 1e9; let hi = 0; for (const x of sm) { if (!up) { low = Math.min(low, x); if (x > low * 1.35 && x > gate * 5) { up = true; hi = x; } } else { hi = Math.max(hi, x); if (x < hi * 0.74) { syl++; up = false; low = x; } } }
  const talk = lev.filter((x) => x >= gate).length / lev.length; const [body, mud, mid, pres, sib, air] = await Promise.all([[90, 250], [250, 450], [450, 2000], [2000, 5000], [5500, 8500], [9000, 15000]].map(([a, b]) => bandLevel(buf, a, b)));
  return { seconds: +buf.duration.toFixed(1), pitch: Math.round(pitch), span: +span.toFixed(1), rate: +(syl / Math.max(1, len * talk)).toFixed(1), pauses: Math.round((1 - talk) * 100), clear: +(clear.reduce((a, b) => a + b, 0) / Math.max(1, clear.length)).toFixed(2), voiced: Math.round((voiced / Math.max(1, active)) * 100), level: +db(H.rms(buf)).toFixed(1), swing: +(db(top) - db(pct(sorted.filter((x) => x >= gate), 0.2) || 1e-6)).toFixed(1), noise: +(db(pct(sorted, 0.05)) - db(top)).toFixed(1), body: +(body - mid).toFixed(1), mud: +(mud - mid).toFixed(1), presence: +(pres - mid).toFixed(1), sibilance: +(sib - pres).toFixed(1), air: +(air - pres).toFixed(1) };
}
export function describe(m) {
  if (!m.pitch) return 'no clear speaking voice found';
  return [m.pitch < 95 ? 'very deep' : m.pitch < 130 ? 'deep' : m.pitch < 165 ? 'mid-low' : m.pitch < 200 ? 'low-to-mid' : m.pitch < 240 ? 'mid-high' : 'high', m.clear < 0.78 ? 'breathy or husky' : m.clear < 0.88 ? 'slightly textured' : 'clear', m.span > 9 ? 'very expressive' : m.span > 5 ? 'naturally expressive' : 'even and restrained', m.rate > 5 ? 'quick' : m.rate > 3.5 ? 'conversational pace' : 'slow and deliberate', m.pauses > 35 ? 'long pauses' : '', m.presence < -14 ? 'dark tone' : m.presence > -7 ? 'bright tone' : 'balanced tone'].filter(Boolean).join(', ');
}
export const report = (m) => `${describe(m)}. Pitch ${m.pitch} Hz, moves ${m.span} semitones, about ${m.rate} syllables a second, ${m.pauses}% pauses, clarity ${m.clear} of 1, level ${m.level} dB, swing ${m.swing} dB, noise floor ${m.noise} dB below speech, tone vs mids: body ${m.body}, mud ${m.mud}, presence ${m.presence}, sibilance vs presence ${m.sibilance}, air vs presence ${m.air} dB.`;

/* ---------- mastering ---------- */
export const TARGETS = { film: { loud: -26, comp: 0.25, pres: -11, room: 0, say: 'film dialogue' }, documentary: { loud: -21, comp: 0.5, pres: -9.5, room: 0.03, say: 'documentary narration' }, audiobook: { loud: -20, comp: 0.5, pres: -10, room: 0, say: 'audiobook' }, podcast: { loud: -18, comp: 0.65, pres: -9, room: 0, say: 'podcast' }, social: { loud: -15, comp: 0.8, pres: -8, room: 0, say: 'social video' } };
const lim = (x, a, b) => Math.round(Math.max(a, Math.min(b, x)) * 10) / 10;
export function master(m, target) { const t = TARGETS[target] || TARGETS.documentary; return { cut: Math.round(lim((m.pitch || 120) * 0.65, 50, 140) / 5) * 5, eq: [lim((-3 - m.body) * 0.35, -4, 4), lim((-3 - m.mud) * 0.4, -5, 1), 0, lim((t.pres - m.presence) * 0.5, -4, 4.5), lim((-9 - m.air) * 0.25, -3, 3)], comp: lim(t.comp + (m.swing > 14 ? 0.15 : 0), 0, 0.9), deess: m.sibilance > 2 ? 0.7 : m.sibilance > -2 ? 0.45 : 0.2, warm: 0.12, room: t.room, size: 0.4, echo: 0, loud: t.loud, gain: 0 }; }
