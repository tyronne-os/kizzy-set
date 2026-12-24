import { Client, handle_file } from '@gradio/client';
import { STILL, STILLS, NATURAL } from './models.js';

// Gradio returns files as {url}, {video:{url}} or nested arrays; find the first one of a kind.
export function findFile(x, re) {
  if (!x) return null;
  if (Array.isArray(x)) { for (const y of x) { const r = findFile(y, re); if (r) return r; } return null; }
  if (typeof x === 'object') {
    if (typeof x.url === 'string' && re.test((x.path || x.url) + ' ' + (x.mime_type || ''))) return x.url;
    return findFile(Object.values(x).filter((v) => typeof v === 'object'), re);
  }
  return null;
}

export function explain(err) {
  const m = String(err?.message || err?.title || err || 'Unknown error');
  if (/quota/i.test(m)) return { text: 'Out of free GPU time for this request.', hint: 'Shorten the clip, pick Draft, or wait for the daily reset. ' + m };
  if (/abort|cancel/i.test(m)) return { text: 'Cancelled.', hint: '' };
  if (/fetch|network|connect|metadata/i.test(m)) return { text: "Couldn't reach the model.", hint: 'Its Space may be asleep or rebuilding. Retry in a minute.' };
  if (/queue.*full|too many/i.test(m)) return { text: "The model's queue is full.", hint: 'Retry in a minute.' };
  return { text: 'The model returned an error.', hint: m.slice(0, 260) };
}

// Runs one call and reports queue position, progress and the final file.
export async function call({ space, api, data, token, fileRe, onStage = () => {}, register, pick }) {
  if (window.__dailiesMock) return window.__dailiesMock({ space, api, data, onStage, register });
  onStage({ stage: 'Connecting' });
  const client = await Client.connect(space, { ...(token ? { token } : {}), events: ['data', 'status'] });
  const wrap = (v) => (v instanceof Blob ? handle_file(v) : Array.isArray(v) ? v.map(wrap) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, wrap(x)])) : v);
  const args = data.map(wrap);
  const names = Object.keys((Array.isArray(api) && (await client.view_api())?.named_endpoints) || {}); const job = client.submit(Array.isArray(api) ? api.find((x) => names.includes(x)) || api[0] : api, args);
  register?.(() => { try { job.cancel(); } catch { /* already over */ } });
  let url = null; let last = null;
  for await (const msg of job) {
    if (msg.type === 'data') { last = msg.data; url = findFile(pick ? pick(msg.data) : msg.data, fileRe) || url; }
    if (msg.type === 'status') {
      if (msg.stage === 'error') throw new Error(msg.message || 'The model failed.');
      const p = msg.progress_data?.at?.(-1);
      const frac = p ? (p.progress ?? (p.length ? p.index / p.length : null)) : null;
      if (msg.stage === 'pending' && msg.position > 0) onStage({ stage: `In line, ${msg.position} ahead`, frac: null });
      else if (msg.stage === 'pending') onStage({ stage: 'Working on a shared GPU', frac: null });
      else if (msg.stage === 'generating' || p) onStage({ stage: p?.desc || 'Rendering', frac });
      if (msg.stage === 'complete') break;
    }
  }
  if (!url) throw new Error('The model finished without returning a file.');
  onStage({ stage: 'Downloading' });
  return { blob: await download(url), raw: last };
}

// Some Spaces refuse a file request that names the page it came from, or are slow to release a new file.
export async function download(url) {
  const tried = [];
  for (const [wait, init] of [[0, { referrerPolicy: 'no-referrer' }], [0, {}], [1500, { referrerPolicy: 'no-referrer', credentials: 'include' }], [3000, { referrerPolicy: 'no-referrer', cache: 'reload' }]]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try { const res = await fetch(url, init); if (res.ok) return await res.blob(); tried.push(`${res.status} ${(await res.text()).replace(/<[^>]+>|\s+/g, ' ').trim().slice(0, 90)}`); } catch (e) { tried.push(String(e.message || e)); }
  }
  const u = new URL(url); console.warn('Download refused', u.host + u.pathname, tried);
  throw new Error(`Couldn't download the result from ${u.host}: ${[...new Set(tried)].join(' / ')}`);
}

export async function makeStill({ prompt, seed, aspect, token, onStage, register, painter }) {
  const S = STILLS[painter] || STILL;
  const { blob } = await call({ space: S.space, api: S.api, data: S.data(prompt, seed, aspect), token, fileRe: /png|webp|jpe?g|image/i, onStage, register });
  return toJpeg(blob);
}

// Qwen edits a still from one or more reference images.
export async function editStill({ prompt, blobs, seed, aspect, token, onStage }) {
  const { blob } = await call({ space: STILL.space, api: STILL.api, data: STILL.edit(`${prompt} ${NATURAL}`, blobs, seed, aspect), token, fileRe: /png|webp|jpe?g|image/i, onStage });
  return toJpeg(blob, null, 2048);
}

// Crop to the chosen shape and flatten transparency, so every model starts from identical pixels.
export async function toJpeg(blob, ratio, maxSide = 1536) {
  const bmp = await createImageBitmap(blob);
  let { width: w, height: h } = bmp; let sx = 0; let sy = 0;
  if (ratio) {
    if (w / h > ratio) { const nw = h * ratio; sx = (w - nw) / 2; w = nw; } else { const nh = w / ratio; sy = (h - nh) / 2; h = nh; }
  }
  const k = Math.min(1, maxSide / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, sx, sy, w, h, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95));
}

const ROUTER = 'https://router.huggingface.co/v1';
const QWEN_PREF = [/Qwen3\.8-27B/i, /Qwen4-35B/i, /Qwen3\.6-27B/i, /Qwen3\.\d.*(27B|35B)/i, /^Qwen\/Qwen3/i, /^Qwen\//i];
const SYSTEM = 'You write prompts for text/image-to-video models. Rewrite the idea as ONE paragraph of 70 to 120 words describing a single continuous 5 second shot: subject and wardrobe, one clear action, camera move, lens, lighting, and the sound heard. Photorealistic and physically plausible. Keep every fact and any quoted dialogue the user gave. If an image is attached, it is the first frame: describe what happens next and do not contradict it. Output only the paragraph.';

const EK = 'dailies.engine';
export const ENGINES = {
  hf: { name: 'Built in', hint: 'Gemma 4 on your free GPU time, no sign-in needed. If you sign in, Qwen on your account is used instead.' },
  llama: { name: 'llama.cpp', url: 'http://localhost:8080/v1', hint: 'Runs a GGUF model on this computer: llama-server -m model.gguf --port 8080. Allow local network access if the browser asks.' },
  vllm: { name: 'vLLM', url: '', hint: 'Fastest on a rented GPU such as Vultr: vllm serve Qwen/Qwen3.8-27B-FP8 --api-key YOUR_KEY. Needs an https address and CORS allowed.' },
};
export const loadEngine = () => { try { return JSON.parse(localStorage.getItem(EK)) || { kind: 'hf' }; } catch { return { kind: 'hf' }; } };
export const saveEngine = (e) => { try { localStorage.setItem(EK, JSON.stringify({ kind: e.kind, url: e.url })); if (e.key) sessionStorage.setItem(EK, e.key); } catch { /* storage off */ } };
const base = (e) => (e.kind === 'hf' ? ROUTER : (e.url || ENGINES[e.kind].url || '').replace(/\/+$/, ''));

async function pickQwen(token) {
  const e = loadEngine();
  if (e.kind !== 'hf') {
    const root = base(e); if (!root) throw new Error(`Add your ${ENGINES[e.kind].name} address in Setup.`);
    let key = ''; try { key = sessionStorage.getItem(EK) || ''; } catch { /* none */ } const h = key && e.kind === 'vllm' ? { Authorization: `Bearer ${key}` } : {};
    let list; try { list = await fetch(`${root}/models`, { headers: h }).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }); } catch { throw new Error(`Couldn't reach ${ENGINES[e.kind].name} at ${root}. Check that it's running.`); }
    return { model: list.data?.[0]?.id || 'default', h, root };
  }
  const h = { Authorization: `Bearer ${token}` };
  const list = await fetch(`${ROUTER}/models`, { headers: h }).then((r) => r.json());
  const ids = (list.data || []).map((m) => m.id);
  const model = QWEN_PREF.map((re) => ids.find((id) => re.test(id) && !/coder|embed|guard/i.test(id))).find(Boolean);
  if (!model) throw new Error('No Qwen model is being served right now.');
  return { model, h, root: ROUTER };
}

// One question about several pictures. Falls back to text only if the model can't see.
// Without sign-in, Gemma answers through its public Space.
const builtIn = (token) => !token && loadEngine().kind === 'hf';
export async function visionQwen(system, user, blobs, token) {
  if (builtIn(token)) return askExpert([{ role: 'system', content: system }, { role: 'user', content: user }], null, undefined, blobs);
  const { model, h, root } = await pickQwen(token);
  const urls = await Promise.all((blobs || []).map(async (b) => { const j = await toJpeg(b, null, 896); return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(j); }); }));
  const ask = async (withImages) => {
    const content = [{ type: 'text', text: user }, ...(withImages ? urls.map((url) => ({ type: 'image_url', image_url: { url } })) : [])];
    const r = await fetch(`${root}/chat/completions`, { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, max_tokens: 5000, messages: [{ role: 'system', content: system }, { role: 'user', content }] }) });
    if (!r.ok) throw new Error(`The AI writer answered with an error (${r.status}).`); return ((await r.json()).choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  };
  try { return await ask(urls.length > 0); } catch (e) { if (!urls.length) throw e; return ask(false); }
}

export async function chatQwen(messages, token) {
  if (builtIn(token)) return askExpert(messages, null);
  const { model, h, root } = await pickQwen(token);
  const r = await fetch(`${root}/chat/completions`, { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, max_tokens: 3000, messages }) });
  if (!r.ok) throw new Error(`Qwen answered with an error (${r.status}).`);
  return ((await r.json()).choices?.[0]?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim() || 'No answer came back. Try again.';
}

export async function qwenRewrite(prompt, image, token) {
  if (builtIn(token)) return { text: (await askExpert([{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }], null, undefined, image ? [image] : [])).replace(/^["']|["']$/g, ''), model: 'Gemma 4' };
  const { model, h, root } = await pickQwen(token);
  const ask = async (withImage) => {
    const content = [{ type: 'text', text: prompt }];
    if (withImage) content.push({ type: 'image_url', image_url: { url: await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(image); }) } });
    const r = await fetch(`${root}/chat/completions`, {
      method: 'POST', headers: { ...h, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: 3000, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content }] }),
    });
    if (!r.ok) throw new Error(`Qwen answered with an error (${r.status}).`);
    return (await r.json()).choices?.[0]?.message?.content || '';
  };
  let out; try { out = await ask(!!image); } catch (e) { if (!image) throw e; out = await ask(false); }
  out = out.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
  if (!out) throw new Error('Qwen returned nothing. Try again.');
  return { text: out, model };
}

export async function readQuota(token) {
  if (!token) return null;
  const r = await fetch('https://huggingface.co/api/spaces/zero-gpu/quota', { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const q = await r.json();
  return { base: q.base, left: q.current, resets: q.resetsAt || null };
}

// Text answers from a chat Space, on the visitor's own free GPU time. No sign-in needed inside Hugging Face.
const EXPERTS = ['huggingface-projects/gemma-4-26b-a4b-it', 'huggingface-projects/gemma-4-31b-it']; const chats = {};
export async function askExpert(messages, token, onStage = () => {}, pictures = []) {
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n'); const talk = messages.filter((m) => m.role !== 'system'); const text = talk.pop().content; const history = talk.map((m) => ({ role: m.role, text: m.content, files: [] }));
  if (window.__expertMock) return window.__expertMock({ system, history, text, pictures: pictures.length }); const jpgs = await Promise.all((pictures || []).slice(0, 4).map(async (b, i) => new File([await toJpeg(b, null, 896)], `view${i + 1}.jpg`, { type: 'image/jpeg' }))); let err;
  for (const space of EXPERTS) { try { chats[space] ||= await Client.connect(space, { ...(token ? { token } : {}), events: ['data', 'status'] }); let files = null; if (jpgs.length) { const up = await chats[space].upload_files(chats[space].config.root, jpgs); if (up.error) throw new Error(up.error); files = up.files; } const job = chats[space].submit('/chat', [text, files, history, false, 1100, 280, system, 0.7, 0.95, 64, 1]); let out = ''; for await (const m of job) { if (m.type === 'data') out = m.data?.[0]?.content ?? out; if (m.type === 'status') { if (m.stage === 'error') throw new Error(m.message || 'The expert had a problem.'); onStage(m.stage === 'pending' ? 'Finding your sound expert' : 'Thinking it through'); if (m.stage === 'complete') break; } } if (out.trim()) return out.trim(); err = new Error('The expert came back empty.'); } catch (e) { err = e; delete chats[space]; if (/quota|runs limit/i.test(String(e?.message))) break; } }
  throw err;
}
