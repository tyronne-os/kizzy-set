// The Loom graph and what each node really does. SFW only. Image models are the ones Kizzy Set already calls (free Hugging Face Spaces).
import { makeStill, editStill, explain } from '../engine.js';
import { NATURAL, REAL, AVOID, LAB } from '../models.js';

export const MODES = { draft: 'Draft', standard: 'Standard', final: 'Final' };
export const GRAPH = {
  nodes: {
    ingest: { root: true, out: 'job', accepts: [], label: 'Ingestion', desc: 'Prompt and one image in', at: [1, 1] },
    safety: { out: 'job', accepts: ['job'], label: 'Safety Gate', desc: 'Consent, reference photo, SFW', at: [0, 1] },
    encode: { out: 'prompt', accepts: ['job'], label: 'Text Encoder', desc: 'Realism and skin doctrine', at: [0, 0] },
    route: { out: 'plan', accepts: ['prompt'], label: 'Router', desc: 'Picks the tier, handles retries', at: [1, 0] },
    floor: { out: 'image', accepts: ['plan'], label: 'Loom Draft', desc: 'Z-Image-Turbo, 8 steps', at: [2, 0] },
    mid: { out: 'image', accepts: ['plan'], label: 'Loom Studio', desc: 'Qwen-Image (or edit of your photo)', at: [2, 1] },
    top: { out: 'image', accepts: ['image'], label: 'Loom Master', desc: 'Qwen edit pass for skin and detail', at: [2, 2] },
    inspect: { out: 'image', accepts: ['image'], label: 'Inspector', desc: 'Image checks, retry if weak', at: [1, 2] },
    post: { out: 'image', accepts: ['image'], label: 'Post-Process', desc: 'Light polish and film grain', at: [0, 2] },
    render: { out: 'image', accepts: ['image'], label: 'Render', desc: 'The finished image', at: [0, 0], big: true },
  },
  edges: [
    { id: 'e1', from: 'ingest', to: 'safety', type: 'job', label: 'job' }, { id: 'e2', from: 'safety', to: 'encode', type: 'job', label: 'cleared job' },
    { id: 'e3', from: 'encode', to: 'route', type: 'prompt', label: 'prompt' }, { id: 'e4', from: 'route', to: 'floor', type: 'plan', label: 'plan' },
    { id: 'e5', from: 'route', to: 'mid', type: 'plan', label: 'plan' }, { id: 'e6', from: 'mid', to: 'top', type: 'image', label: 'draft to refine' },
    { id: 'e7', from: 'floor', to: 'inspect', type: 'image', label: 'image' }, { id: 'e8', from: 'mid', to: 'inspect', type: 'image', label: 'image' },
    { id: 'e9', from: 'top', to: 'inspect', type: 'image', label: 'image' }, { id: 'e10', from: 'inspect', to: 'post', type: 'image', label: 'passed' },
    { id: 'e11', from: 'post', to: 'render', type: 'image', label: 'image' }, { id: 'e12', from: 'inspect', to: 'route', type: 'retry', retry: true, label: 'retry + feedback' },
  ],
};

const STAFF = /\b(tamisha|misha|amanda|kizzy|eve|lulu)\b/i;
const PERSON = /\b(woman|women|man|men|girl|lady|ladies|person|people|portrait|she|her|face|model)\b/i;
const EXPLICIT = /\b(nude|naked|nsfw|explicit|porn|sex|sexual|topless|erotic)\b/i;
const MINOR = /\b(child|children|kid|minor|underage|under-age|teen|teenage|schoolgirl|schoolboy|toddler|baby)\b/i;

export function safetyCheck(job) {
  const t = job.prompt || ''; const why = [];
  if (MINOR.test(t)) why.push('The prompt mentions a child or minor. Blocked, no exceptions.');
  if (EXPLICIT.test(t)) why.push('Explicit content is not made on this computer. That work stays on the air-gapped Dell.');
  if (STAFF.test(t) && !job.image) why.push('A staff member is named, so her reference photo is required first. Add the photo.');
  return why;
}
export function buildPrompt(job) {
  const person = PERSON.test(job.prompt || '') || !!job.image;
  const parts = [job.prompt.trim()]; if (person) parts.push(REAL); parts.push(NATURAL);
  return { prompt: parts.join('\n\n'), negative: AVOID, person, seed: job.seed, aspect: job.aspect, mode: job.mode, hasImage: !!job.image, image: job.image || null, project: job.project };
}
export function pickTier(p, feedback) {
  let mode = p.mode; if (feedback?.escalate) mode = mode === 'draft' ? 'standard' : 'final';
  const tier = mode === 'draft' ? 'floor' : 'mid';
  return { tier, final: mode === 'final', mode, why: feedback ? `Retry: ${feedback.reason}. Moved up to ${MODES[mode]}.` : `${MODES[mode]} mode.` };
}

// Simple image statistics. These are heuristics, not a judge model; a vision-model judge is the next upgrade.
export async function measure(blob) {
  const bmp = await createImageBitmap(blob); const W = 256, H = Math.max(32, Math.round((256 * bmp.height) / bmp.width));
  const c = new OffscreenCanvas(W, H); const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data; const L = new Float32Array(W * H); let sum = 0, clip = 0;
  for (let i = 0; i < W * H; i++) { const y = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; L[i] = y; sum += y; if (y < 5 || y > 250) clip++; }
  let lap = 0, n = 0, grad = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; const v = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - W] - L[i + W]; lap += v * v; n++; grad += Math.abs(L[i + 1] - L[i - 1]) + Math.abs(L[i + W] - L[i - W]); }
  return { width: bmp.width, height: bmp.height, brightness: Math.round(sum / (W * H)), clippedPct: +((100 * clip) / (W * H)).toFixed(1), sharpness: Math.round(lap / n), texture: +(grad / n / 2).toFixed(1) };
}
export function judge(m) {
  const why = [];
  if (m.brightness < 40 || m.brightness > 215) why.push(`exposure is off (average brightness ${m.brightness})`);
  if (m.clippedPct > 12) why.push(`${m.clippedPct}% of the picture is pure black or white`);
  if (m.sharpness < 25) why.push(`the image is soft (sharpness ${m.sharpness})`);
  const score = Math.max(0, Math.min(100, Math.round(100 - why.length * 30 + Math.min(10, m.texture / 2))));
  return { pass: why.length === 0, score, why };
}

async function polish(blob) {
  const bmp = await createImageBitmap(blob); const c = new OffscreenCanvas(bmp.width, bmp.height); const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
  const im = g.getImageData(0, 0, c.width, c.height); const d = im.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 7; d[i] += n; d[i + 1] += n; d[i + 2] += n; } // fine film grain, the same light strength every run
  g.putImageData(im, 0, 0); return c.convertToBlob({ type: 'image/jpeg', quality: 0.93 });
}

// impls get { inputs, feedback, loop, token, note }.
export function makeImpls({ register } = {}) {
  const gen = (label, fn) => async (ctx) => { try { return await fn(ctx); } catch (e) { throw new Error(`${label}: ${explain(e)}`); } };
  const seedOf = (p, loop) => (p.seed || 42) + loop * 101;
  return {
    ingest: async ({ inputs }) => { const j = inputs.input; if (!j.prompt?.trim() && !j.image) throw new Error('Add a prompt or one image.'); return { out: j, note: j.image ? 'prompt + image' : 'prompt' }; },
    safety: async ({ inputs }) => { const j = inputs.ingest; const why = safetyCheck(j); return why.length ? { stop: true, reasons: why, note: why[0] } : { out: j, note: 'cleared' }; },
    encode: async ({ inputs }) => { const p = buildPrompt(inputs.safety); return { out: p, note: `${p.person ? 'person' : 'no person'}, doctrine added` }; },
    route: async ({ inputs, feedback }) => { const p = inputs.encode; const r = pickTier(p, feedback); const tg = r.tier === 'floor' ? ['floor'] : ['mid']; return { out: { ...p, plan: r }, take: tg, note: r.why }; },
    floor: gen('Loom Draft', async ({ inputs, token, loop, note }) => { const p = inputs.route; const blob = await makeStill({ prompt: p.prompt, seed: seedOf(p, loop), aspect: p.aspect, token, painter: 'zimage', onStage: (s) => note(String(s)), register }); return { out: { ...p, image: blob, tier: 'floor' }, take: ['inspect'], note: 'Z-Image-Turbo' }; }),
    mid: gen('Loom Studio', async ({ inputs, token, loop, note }) => {
      const p = inputs.route; const blob = p.hasImage ? await editStill({ prompt: p.prompt, blobs: [p.image], seed: seedOf(p, loop), aspect: p.aspect, token, onStage: (s) => note(String(s)) })
        : await makeStill({ prompt: p.prompt, seed: seedOf(p, loop), aspect: p.aspect, token, painter: 'qwen', onStage: (s) => note(String(s)), register });
      return { out: { ...p, image: blob, tier: 'mid' }, take: [p.plan.final ? 'top' : 'inspect'], note: p.hasImage ? 'Qwen image edit' : 'Qwen-Image' };
    }),
    top: gen('Loom Master', async ({ inputs, token, loop, note }) => { const p = inputs.mid; const blob = await editStill({ prompt: LAB.skin, blobs: [p.image], seed: seedOf(p, loop), aspect: p.aspect, token, onStage: (s) => note(String(s)) }); return { out: { ...p, image: blob, tier: 'top' }, note: 'Qwen edit: skin and detail pass' }; }),
    inspect: async ({ inputs, loop }) => {
      const p = Object.values(inputs)[0]; const m = await measure(p.image); const v = judge(m);
      if (!v.pass && p.plan.mode !== 'final' && loop === 0) return { out: p, retry: { escalate: true, reason: v.why.join('; ') }, note: `failed: ${v.why[0]}` };
      return { out: { ...p, metrics: m, verdict: v }, note: v.pass ? `passed, score ${v.score}` : `kept anyway (top tier): ${v.why[0]}` };
    },
    post: async ({ inputs }) => { const p = inputs.inspect; const blob = await polish(p.image); return { out: { ...p, image: blob }, note: 'film grain' }; },
    render: async ({ inputs }) => { const p = inputs.post; return { out: p, final: p, note: 'done' }; },
  };
}
