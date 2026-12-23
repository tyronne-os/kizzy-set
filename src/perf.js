// Dell Precision 5530 predictions. ESTIMATES, built from two published measurements:
//  1) LTX-2.5 Q3 on a Radeon 780M: 26.3 s/step at 512x288, 97 frames, 8 steps (shino.dev, Aug 2026)
//  2) seconds per clip each demo Space reports on ZeroGPU
// The Quadro has no fast half-precision mode, so it is assumed 1.5x to 3x slower than the 780M.
export const RIGS = {
  p2000: { name: 'Dell today, Quadro P2000 4GB', slow: [1.5, 3], zero: [25, 60], vram: 4 },
  p1000: { name: 'Dell today, Quadro P1000 4GB', slow: [2.5, 5], zero: [42, 100], vram: 4 },
  r3090: { name: 'Dell + external RTX 3090 24GB', vram: 24 },
};
const REF = { step: 26.3, tokens: 16 * 9 * 13, params: 22 };
const ltxTokens = (w, h, s) => (w / 32) * (h / 32) * (Math.round((s * 24) / 8) + 1);

function ltxOnDell(rig, w, h, s, steps, params = 22) {
  const step = REF.step * (params / REF.params) * (ltxTokens(w, h, s) / REF.tokens);
  return rig.slow.map((k, i) => (step * steps * k + (i ? 420 : 120)) / 60); // decode plus text encoding
}
const FACTS = {
  'LTX-2.5': { params: 22, p: (r) => ({ draft: ltxOnDell(r, 512, 288, 5, 8), real: ltxOnDell(r, 960, 544, 5, 8), fit: 'Tight', why: '9.5GB Q2 file streams from RAM; 4GB may still run out at 960x544' }), e: { draft: [0.7, 1.2], real: [1.5, 4] } },
  'LTX-2.5 References': { params: 22, p: () => ({ fit: 'No', why: 'Reads extra reference frames on top of LTX-2.5, too much for 4GB' }), e: { draft: [2, 4.5], real: [4, 9] } },
  'Kandinsky 6 Lite': { params: 3, p: (r) => ({ draft: r.zero.map((k) => (75 * k) / 60), real: r.zero.map((k) => (75 * k * 3) / 60), fit: 'Unproven', why: 'Model is 7.5GB, but its text encoder needs about 17GB of RAM' }), e: { draft: [1.2, 2.5], real: [5, 11] } },
  'SANA-Video 2.5': { params: 16, p: () => ({ fit: 'No', why: 'Smallest published version is made for 12GB cards' }), e: { draft: [1, 1.8], real: [1.8, 3.5] } },
  'Kandinsky 6 Pro': { params: 29, p: () => ({ fit: 'No', why: '56GB model; your laptop has 32GB of RAM' }), e: { draft: [4, 9], real: [12, 25] } },
};

export function predict(name, rigKey, params) {
  const rig = RIGS[rigKey]; const f = FACTS[name];
  if (f) { if (rigKey === 'r3090') return { name, fit: 'Yes', why: name === 'Kandinsky 6 Pro' ? 'Needs a compressed version and slow offloading' : 'Compressed version fits', ...f.e }; return { name, ...f.p(rig) }; }
  if (!params) return { name, fit: 'Unknown', why: "Its page doesn't state a size" };
  const q3 = params * 0.52; // GB at about 4 bits
  if (rigKey === 'r3090') return q3 <= 22 ? { name, fit: 'Likely', why: `About ${q3.toFixed(0)}GB compressed`, draft: [0.05 * params, 0.12 * params], real: [0.12 * params, 0.4 * params] } : { name, fit: 'No', why: `About ${q3.toFixed(0)}GB compressed, over 24GB` };
  if (q3 > 16) return { name, fit: 'No', why: `About ${q3.toFixed(0)}GB compressed, too big to stream beside its text encoder in 32GB of RAM` };
  return { name, fit: 'Unproven', why: `About ${q3.toFixed(0)}GB compressed. Needs a low-memory version that may not exist`, draft: ltxOnDell(rig, 512, 288, 5, 8, params), real: ltxOnDell(rig, 960, 544, 5, 8, params) };
}
const n = (x) => (x >= 10 ? Math.round(x) : x >= 1 ? x.toFixed(1) : x.toFixed(2));
export const mins = (r, k = 1) => (r ? (r[1] * k < 90 ? `${n(r[0] * k)}–${n(r[1] * k)} min` : `${n((r[0] * k) / 60)}–${n((r[1] * k) / 60)} h`) : '–');
export const perHour = (r, k = 1) => (r ? `${n(60 / (r[1] * k))}–${n(60 / (r[0] * k))}` : '0');

export const DELL = 'Dell Precision 5530: Intel i7-8850H (6 cores), 32GB DDR4-2667, 256GB NVMe SSD, NVIDIA Quadro P1000 or P2000 with 4GB (Pascal, no tensor cores, no fast bf16), one Thunderbolt 3 port with four PCIe lanes that can take an external GPU. PyTorch dropped Pascal from its CUDA 12.8+ builds, so stable-diffusion.cpp (from the llama.cpp family, runs GGUF video models) is the practical local engine. llama.cpp itself only runs the chat and prompt writer. vLLM needs a much bigger GPU, so it belongs on a rented server, not this laptop. USB sticks do not help.';
export const REALISM = [
  'Start from a sharp still: Put her mid-staircase, then Natural skin at 2K.',
  'Quality High (LTX uses its diffusion decoder at 832p, SANA uses 8 steps and its full decoder).',
  'Natural film look on. Negative words barely work on these fast models.',
  'One continuous action per 5 second clip, then stitch clips.',
  'On the Dell: LTX-2.5 distilled, 8 steps, CFG 1, the largest file that fits (UD-Q3_K_XL, 12GB), 960x544, then upscale.',
];
