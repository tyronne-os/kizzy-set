// HOLLA: voice cloning, design, conversion, effects and the voice gallery.
import { call } from './engine.js';

/* ---------- audio basics ---------- */
let ac; export const ctx = () => { ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume(); return ac; };
export async function decode(blob) { try { return await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await blob.arrayBuffer()); } catch { throw new Error('No readable sound in that file. Try a WAV, MP3, M4A or MP4.'); } }
export function wav(buf, start = 0, len = buf.duration, mono = true) {
  const sr = buf.sampleRate; const a = Math.floor(start * sr); const n = Math.min(buf.length - a, Math.floor(len * sr)); const ch = mono ? 1 : buf.numberOfChannels; const src = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
  const v = new DataView(new ArrayBuffer(44 + n * ch * 2)); const s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * ch * 2, true);
  let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const x = mono ? src.reduce((t, d) => t + d[a + i], 0) / src.length : src[c][a + i]; v.setInt16(o, Math.max(-1, Math.min(1, x)) * 32767, true); o += 2; }
  return new File([v.buffer], 'voice.wav', { type: 'audio/wav' });
}
export function peaks(buf, n = 220) { const d = buf.getChannelData(0); const k = Math.max(1, Math.floor(d.length / n)); return Array.from({ length: n }, (_, i) => { let p = 0; for (let j = i * k; j < Math.min(d.length, (i + 1) * k); j += 5) p = Math.max(p, Math.abs(d[j])); return p; }); }
export const rms = (buf) => { const d = buf.getChannelData(0); let s = 0; let c = 0; for (let i = 0; i < d.length; i += 9) if (Math.abs(d[i]) > 0.01) { s += d[i] * d[i]; c++; } return c ? Math.sqrt(s / c) : 0.1; };
export const seconds = (t) => String(t).trim().split(':').reduce((a, x) => a * 60 + (parseFloat(x) || 0), 0);

export async function fromUrl(url) {
  if (/youtu\.?be|youtube|tiktok|instagram|facebook|spotify/i.test(url)) throw new Error("That site doesn't let other apps read its audio. Download your own recording and upload the file, or paste a direct link to an audio or video file.");
  let r; try { r = await fetch(url); } catch { throw new Error("That site blocks direct access. Download the file and upload it here."); } if (!r.ok) throw new Error(`The link answered ${r.status}.`);
  const b = await r.blob(); if (/html/.test(b.type)) throw new Error('That link is a web page. Use a direct link to the audio or video file.'); return b;
}

/* ---------- effects ---------- */
export const BANDS = [['Low', 110, 'lowshelf'], ['Body', 300, 'peaking'], ['Mid', 1000, 'peaking'], ['Presence', 3200, 'peaking'], ['Air', 9000, 'highshelf']];
export const FLAT = { eq: [0, 0, 0, 0, 0], cut: 20, comp: 0, warm: 0, deess: 0, room: 0, size: 1.2, echo: 0, gain: 0, notchf: 1000, notchg: 0, sparkle: 0, width: 0, loud: 0 };
export const PRESETS = {
  Natural: FLAT,
  Documentary: { ...FLAT, eq: [3, -1.5, 0, 2, 1.5], cut: 70, comp: 0.55, warm: 0.2, deess: 0.3, room: 0.04, size: 0.4 },
  'Grand hall': { ...FLAT, eq: [0, -1, 0, 1, -1], cut: 90, comp: 0.3, room: 0.28, size: 2.6 },
  'Close and warm': { ...FLAT, eq: [4, 1, -1, 1, 0], cut: 60, comp: 0.6, warm: 0.35, deess: 0.4 },
  Radio: { ...FLAT, eq: [2, 0, 1, 4, 2], cut: 90, comp: 0.85, warm: 0.25, deess: 0.35 },
  Phone: { ...FLAT, eq: [-18, -2, 5, 3, -18], cut: 350, comp: 0.6, warm: 0.3 },
};
const impulse = (c, s) => { const n = Math.max(1, Math.floor(c.sampleRate * s)); const b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2.6; } return b; };
const drive = (a) => { const c = new Float32Array(1024); const k = 1 + a * 5; for (let i = 0; i < 1024; i++) { const x = (i / 511.5) - 1; c[i] = Math.tanh(x * k) / Math.tanh(k); } return c; };
export function eqNodes(c, fx) { const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = fx.cut; const de = c.createBiquadFilter(); de.type = 'peaking'; de.frequency.value = 6800; de.Q.value = 2; de.gain.value = -10 * fx.deess; return [hp, ...BANDS.map(([, f, type], i) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = 0.9; b.gain.value = fx.eq[i]; return b; }), ...(fx.notchg ? [(() => { const b = c.createBiquadFilter(); b.type = 'peaking'; b.frequency.value = fx.notchf; b.Q.value = 3.5; b.gain.value = fx.notchg; return b; })()] : []), de]; }
export function chain(c, input, fx0) {
  const fx = { ...FLAT, ...fx0 }; let n = input; const go = (x) => { n.connect(x); n = x; }; eqNodes(c, fx).forEach(go);
  if (fx.warm) { const w = c.createWaveShaper(); w.curve = drive(fx.warm); w.oversample = '2x'; go(w); }
  if (fx.comp) { const k = c.createDynamicsCompressor(); k.threshold.value = -12 - 24 * fx.comp; k.ratio.value = 2 + 6 * fx.comp; k.attack.value = 0.006; k.release.value = 0.16; go(k); }
  const out = c.createGain(); out.gain.value = 10 ** (fx.gain / 20); n.connect(out);
  if (fx.sparkle) { const h = c.createBiquadFilter(); h.type = 'highpass'; h.frequency.value = 5200; const w = c.createWaveShaper(); w.curve = drive(0.8); const g = c.createGain(); g.gain.value = fx.sparkle * 0.5; n.connect(h); h.connect(w); w.connect(g); g.connect(out); }
  if (fx.width) { const m = c.createChannelMerger(2); [0.011, 0.017].forEach((t, i) => { const d = c.createDelay(0.1); d.delayTime.value = t; const g = c.createGain(); g.gain.value = fx.width * 0.45 * (i ? -1 : 1); n.connect(d); d.connect(g); g.connect(m, 0, i); }); m.connect(out); }
  if (fx.room) { const v = c.createConvolver(); v.buffer = impulse(c, fx.size); const g = c.createGain(); g.gain.value = fx.room; n.connect(v); v.connect(g); g.connect(out); }
  if (fx.echo) { const d = c.createDelay(1); d.delayTime.value = 0.24; const f = c.createGain(); f.gain.value = 0.32; const g = c.createGain(); g.gain.value = fx.echo * 0.6; n.connect(d); d.connect(f); f.connect(d); d.connect(g); g.connect(out); }
  const lim = c.createDynamicsCompressor(); lim.threshold.value = -2; lim.ratio.value = 20; lim.attack.value = 0.002; out.connect(lim); return lim;
}
export function curve(fx1) { const fx = { ...FLAT, ...fx1 }; const c = new OfflineAudioContext(1, 1, 44100); const f = Float32Array.from({ length: 90 }, (_, i) => 30 * (18000 / 30) ** (i / 89)); const m = new Float32Array(90); const p = new Float32Array(90); const t = new Float32Array(90).fill(1); eqNodes(c, fx).forEach((n) => { n.getFrequencyResponse(f, m, p); m.forEach((x, i) => { t[i] *= x; }); }); return [...t].map((x) => 20 * Math.log10(Math.max(x, 1e-4))); }
export async function render(buf, fx) { const tail = fx.room ? Math.min(2, fx.size) : fx.echo ? 1 : 0; const c = new OfflineAudioContext(2, Math.ceil((buf.duration + tail) * 48000), 48000); const s = c.createBufferSource(); s.buffer = buf; chain(c, s, fx).connect(c.destination); s.start(); const out = await c.startRendering();
  if (fx.loud) { const want = 10 ** (fx.loud / 20) / Math.max(1e-4, rms(out)); for (let k = 0; k < out.numberOfChannels; k++) { const d = out.getChannelData(k); for (let i = 0; i < d.length; i++) { const x = d[i] * want; const a = Math.abs(x); d[i] = a < 0.6 ? x : Math.sign(x) * (0.6 + 0.29 * Math.tanh((a - 0.6) / 0.29)); } } } return out; }

/* ---------- models ---------- */
const AUDIO = /wav|mp3|flac|ogg|opus|audio/i;
const QWEN = 'Qwen/Qwen3-TTS';
const status = (r) => { const s = r.raw?.[1]; if (typeof s === 'string' && /^Error/.test(s)) throw new Error(s.replace(/^Error:\s*/, '')); return r.blob; };
// The five voice models you can test. All clone from a sample and are called from the page.
export const ENGINES = { qwen: 'Qwen3-TTS', vox: 'VoxCPM2', omni: 'OmniVoice', drama: 'Fish Audio Drama 3', chatter: 'Chatterbox' };
export const ABOUT = { qwen: 'Steady all-rounder that can also invent voices', vox: 'Follows direction well. Its free line can be long', omni: 'The most downloaded of the newer models, 600+ languages', drama: 'Built for acting. Try [sighs] or [laughs] in the line', chatter: 'Expressive, and adds an inaudible AI watermark' };
export const DIRECTS = { vox: true, drama: true };
export const design = (text, desc, o) => call({ space: QWEN, api: '/generate_voice_design', data: [text, 'English', desc], fileRe: AUDIO, ...o }).then(status);
export async function speak({ engine, text, voice, style, ...o }) {
  if (engine === 'qwen') return status(await call({ space: QWEN, api: '/generate_voice_clone', data: [voice.blob, voice.transcript || '', text, 'English', !voice.transcript, '1.7B'], fileRe: AUDIO, ...o }));
  if (engine === 'omni') return status(await call({ space: 'k2-fsa/OmniVoice', api: '/_clone_fn', data: [text, 'Auto', voice.blob, voice.transcript || '', '', 32, 2, true, 1, null, true, true], fileRe: AUDIO, ...o }));
  if (engine === 'drama') return (await call({ space: 'hugging-apps/fish-audio-drama-3', api: '/synthesize', data: [text, voice.blob, null, null, null, voice.transcript || '', '', '', '', style || '', false, 1, 0.9, 0, 220, -1], fileRe: AUDIO, ...o })).blob;
  if (engine === 'chatter') return (await call({ space: 'ResembleAI/Chatterbox', api: '/generate_tts_audio', data: [text, voice.blob, 0.5, 0.8, 0, 0.5, false], fileRe: AUDIO, ...o })).blob;
  return (await call({ space: 'openbmb/VoxCPM-Demo', api: '/generate', data: [text, style || '', voice.blob, false, '', 2, true, true], fileRe: AUDIO, ...o })).blob;
}
// Long scripts are read in parts at sentence breaks, then joined with a short pause.
export function parts(text, max = 420) { const out = ['']; for (const s of text.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]*["”']?\s*|[.!?]+/g) || [text]) { if (out.at(-1) && (out.at(-1) + s).length > max) out.push(''); out[out.length - 1] += s; } return out.map((x) => x.trim()).filter(Boolean); }
export async function narrate({ text, onStage, ...o }) {
  const p = parts(text, { chatter: 280, drama: 180 }[o.engine] || 420); if (p.length === 1) return speak({ text: p[0], onStage, ...o }); const bufs = [];
  for (let i = 0; i < p.length; i++) bufs.push(await decode(await speak({ ...o, text: p[i], onStage: (s) => onStage({ ...s, stage: `Part ${i + 1} of ${p.length}: ${s.stage}` }) })));
  const gap = 0.35; const c = new OfflineAudioContext(1, Math.ceil((bufs.reduce((t, b) => t + b.duration + gap, 0)) * 48000), 48000); let at = 0; for (const b of bufs) { const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(at); at += b.duration + gap; } return wav(await c.startRendering());
}
// Keeps the words and timing of the source, so lips still match.
export const convert = (source, voice, { steps = 40, pitch = 0, ...o }) => call({ space: 'Plachta/Seed-VC', api: ['/predict', '/voice_conversion'], data: [source, voice.blob, steps, 1, 0.7, pitch !== 0, true, pitch], fileRe: AUDIO, pick: (d) => d?.[1], ...o }).then((r) => r.blob);
export async function transcribe(blob, token) { if (!token) return ''; try { const r = await fetch('https://router.huggingface.co/hf-inference/models/openai/whisper-large-v3-turbo', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'audio/wav' }, body: blob }); return r.ok ? ((await r.json()).text || '').trim() : ''; } catch { return ''; } }

export const REMIX = { Deeper: 'lower pitched and deeper, with more chest resonance', Smokier: 'husky and smoky, slightly breathy', Warmer: 'warmer, softer and more intimate', Brighter: 'brighter and more energetic, clear diction', Older: 'about fifteen years older, weathered and wise', Regal: 'slower, regal and commanding, with long pauses' };
export const TEST_LINE = 'Some stories find you. This one waited years, quietly, until I was ready to tell it.';

/* ---------- picture ---------- */
export async function dub(video, buf, keep, onStage) {
  const v = document.createElement('video'); v.src = URL.createObjectURL(video); v.playsInline = true; await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error("The clip couldn't be read.")); });
  const c = document.createElement('canvas'); c.width = v.videoWidth & ~1; c.height = v.videoHeight & ~1; const g = c.getContext('2d'); const a = new AudioContext(); await a.resume(); const out = a.createMediaStreamDestination(); const og = a.createGain(); og.gain.value = keep; a.createMediaElementSource(v).connect(og); og.connect(out); const s = a.createBufferSource(); s.buffer = buf; s.connect(out);
  const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)); const rec = new MediaRecorder(new MediaStream([...c.captureStream(24).getVideoTracks(), ...out.stream.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 16e6 }); const parts = []; rec.ondataavailable = (e) => parts.push(e.data);
  g.drawImage(v, 0, 0, c.width, c.height); let on = true; const loop = () => { if (on) { g.drawImage(v, 0, 0, c.width, c.height); requestAnimationFrame(loop); } }; const end = new Promise((r) => { v.onended = r; }); onStage('Putting the voice on the clip'); rec.start(250); await v.play(); s.start(); loop(); await end; on = false; const done = new Promise((r) => { rec.onstop = r; }); rec.stop(); await done; a.close(); URL.revokeObjectURL(v.src); return new Blob(parts, { type: type.split(';')[0] });
}

/* ---------- gallery (this browser only) ---------- */
const open = () => new Promise((r, j) => { const q = indexedDB.open('holla', 1); q.onupgradeneeded = () => q.result.createObjectStore('voices', { keyPath: 'id' }); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
const tx = async (m, f) => { const d = await open(); return new Promise((r, j) => { const t = d.transaction('voices', m); const q = f(t.objectStore('voices')); t.oncomplete = () => { r(q.result); d.close(); }; t.onerror = () => j(t.error); }); };
export const allVoices = () => tx('readonly', (s) => s.getAll()).then((a) => a.sort((x, y) => y.id - x.id)).catch(() => []);
export const putVoice = (v) => tx('readwrite', (s) => s.put(v)); export const delVoice = (id) => tx('readwrite', (s) => s.delete(id));
export const recent = (v) => (v.uses || []).filter((u) => Date.now() - u.at < 30 * 864e5).length;
export const wear = (v) => { const n = recent(v); return n >= 5 ? 'Overused' : n >= 3 ? 'Getting familiar' : n ? 'Fresh' : 'Unused'; };

/* ---------- faces ---------- */
export const FACE = { x: 0.505, y: 0.25, s: 0.46 };
export async function cropFace(blob, { x, y, s } = FACE) { const b = await createImageBitmap(blob); const d = Math.min(b.width, b.height) * s; const c = document.createElement('canvas'); c.width = c.height = 384; c.getContext('2d').drawImage(b, Math.max(0, Math.min(b.width - d, x * b.width - d / 2)), Math.max(0, Math.min(b.height - d, y * b.height - d / 2)), d, d, 0, 0, 384, 384); return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.88)); }
export const facePrompt = (desc) => `Casting headshot of a fictional adult character whose face suits this voice: ${desc}. An original, invented person who does not resemble any real or famous person. Head and shoulders, facing the camera, plain dark plum backdrop, warm orange rim light. No text.`;

/* ---------- backup: move the gallery to another browser or address ---------- */
const b64 = (b) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
export async function backup(images, takes = []) { const pack = async (v) => { const o = { ...v }; for (const k of ['blob', 'thumb']) if (v[k]) o[k] = await b64(v[k]); return o; }; return new Blob([JSON.stringify({ kizzyset: 1, voices: await Promise.all((await allVoices()).map(pack)), images: await Promise.all(images.map(async (i) => ({ name: i.name, blob: await b64(i.blob) }))), takes: await Promise.all(takes.map(async (t) => ({ ...t, panes: await Promise.all(t.panes.map(pack)) }))) })], { type: 'application/json' }); }
const un = (d) => { const [h, b] = String(d).split(','); const t = h.match(/^data:((?:audio|image|video)\/[\w.+-]+)/)?.[1]; if (!t) throw new Error('bad'); return new Blob([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], { type: t }); };
export async function restore(file) { let d; try { d = JSON.parse(await file.text()); } catch { d = null; } if (!d?.kizzyset) throw new Error("That isn't a Kizzy Set backup file."); const have = new Set((await allVoices()).map((v) => v.id)); let n = 0; for (const v of d.voices) if (!have.has(v.id)) { const o = { ...v, blob: un(v.blob) }; if (v.thumb) o.thumb = un(v.thumb); await putVoice(o); n++; } return { voices: n, images: (d.images || []).map((i) => new File([un(i.blob)], i.name, { type: un(i.blob).type })), takes: (d.takes || []).map((t) => ({ ...t, panes: t.panes.map((p) => ({ ...p, blob: un(p.blob) })) })) }; }
