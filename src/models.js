// One adapter per model. Each calls the model's own ZeroGPU Space, so nothing heavy runs here.
// `gpu` returns an ESTIMATE of free-GPU seconds charged (full-card Spaces count double).
export const ASPECTS = { '3:2': 1.5, '16:9': 16 / 9, '4:3': 4 / 3, '1:1': 1, '3:4': 0.75, '9:16': 9 / 16 };

const snap = (v, m) => Math.max(m, Math.round(v / m) * m);

export function ltxSize(ratio, quality) {
  const short = quality === 'high' ? 832 : 576;
  const [w, h] = ratio >= 1 ? [short * ratio, short] : [short, short / ratio];
  return { width: Math.min(1536, Math.max(512, snap(w, 64))), height: Math.min(1536, Math.max(512, snap(h, 64))) };
}

const clampLen = (d, lo, hi) => Math.min(hi, Math.max(lo, d));

export const MODELS = {
  ltxref: {
    name: 'LTX-2.5 References', maker: 'Licon, on LTX-2.5', params: '22B', sound: true, image: 'optional', refs: true,
    space: 'hugging-apps/ltx25-multi-subject-reference', api: '/generate', license: 'Free under $10M revenue',
    data: (i) => [`Image 1: Character sheet of one woman seen from the front, side and back. ${i.identity} Photorealistic natural texture.\n\nImage 1 only shows what she looks like; it is not a picture of the scene. She is completely alone: the background is empty, with no other person, no double, no reflection and no mannequin. ${i.prompt}`, i.sheet, null, null, null, null, i.ratio < 0.9 ? '704 × 1280 · 9:16 portrait' : i.ratio < 1.2 ? '960 × 960 · 1:1' : '1280 × 704 · 16:9', clampLen(i.duration, 1, 8), 33, i.seed, false],
    gpu: (i) => { const f = Math.floor((clampLen(i.duration, 1, 8) * 24) / 8) + 1 + 5; return 2.3 * (9.5 + 0.0206 * 0.9 * i.duration * 24 + (1.697 * f * 880) / 1000); },
  },
  ltx: {
    name: 'LTX-2.5', maker: 'Lightricks', params: '22B', sound: true, image: 'optional',
    space: 'Lightricks/LTX-2.5', api: '/run', license: 'Free under $10M revenue',
    data: (i) => {
      const { width, height } = ltxSize(i.ratio, i.quality);
      return [i.prompt, i.image, height, width, clampLen(i.duration, 1, 5), i.seed, 'conv', false, false, false];
    },
    gpu: (i) => { const s = ltxSize(i.ratio, i.quality); return 2 * (15 + (s.width * s.height * clampLen(i.duration, 1, 5) * 24) / 3e6); },
  },
  sana: {
    name: 'SANA-Video 2.5', maker: 'NVIDIA', params: '16B', sound: true, image: 'never',
    space: 'Efficient-Large-Model/SANA-Video-2.5', api: '/generate', license: 'Apache 2.0 weights',
    data: (i) => [i.prompt, i.duration > 10 ? 15 : i.duration > 5 ? 10 : 5, i.quality === 'high' ? 8 : 4, i.seed, true, i.ratio >= 1 ? 'landscape' : 'portrait', i.quality === 'high' ? 'vae' : 'tae'],
    gpu: (i) => (i.duration > 10 ? 220 : i.duration > 5 ? 160 : 90),
  },
  klite: {
    name: 'Kandinsky 6 Lite', maker: 'Kandinsky Lab', params: '3B', sound: true, image: 'optional',
    space: 'kandinskylab/kandinsky-6-lite-distill-5s', api: '/generate', license: 'MIT',
    data: (i) => [i.prompt, i.image, false, i.seed],
    gpu: () => 75,
  },
  wan: {
    name: 'Wan 2.2 14B', maker: 'Alibaba', params: '14B active', sound: false, image: 'required',
    space: 'zerogpu-aoti/wan2-2-fp8da-aoti-faster', api: '/generate_video', license: 'Apache 2.0',
    data: (i) => [i.image, i.prompt, i.quality === 'high' ? 8 : 4, i.negative || AVOID, clampLen(i.duration, 0.5, 5), 1, 1, i.seed, false],
    gpu: (i) => {
      const f = (clampLen(i.duration, 0.5, 5) * 16 * 832 * 560) / (81 * 832 * 624);
      return 10 + (i.quality === 'high' ? 8 : 4) * 15 * f ** 1.5;
    },
  },
  kpro: {
    name: 'Kandinsky 6 Pro', maker: 'Kandinsky Lab', params: '29B', sound: true, image: 'optional',
    space: 'kandinskylab/Kandinsky-6.0-Pro-distill-5s', api: '/generate', license: 'MIT',
    data: (i) => [i.prompt, false, i.seed, i.image],
    gpu: () => 285,
  },
};

export const STILL = {
  name: 'Qwen-Image 2.1 Turbo', space: 'hugging-apps/qwen-qwen-image-2-1-turbo', api: '/generate',
  data: (prompt, seed, aspect) => [prompt, null, seed, 1024, aspect], gpu: 5,
  edit: (prompt, blobs, seed, aspect) => [prompt, blobs.map((image) => ({ image, caption: null })), seed, blobs.length > 1 ? 1024 : 2048, aspect],
};

// These fast models ignore or barely use negative prompts, so the look is asked for in positive words.
export const NATURAL = 'Shot on 35mm film with a fast prime lens and soft practical light. Natural matte skin with visible pores, fine facial hair, slight asymmetry and uneven tone, minimal makeup shine. Real fabric weight, true-to-life color, light film grain, unretouched documentary realism.';
export const AVOID = 'glossy, glossy skin, filter, beauty filter, plastic, waxy skin, airbrushed, uncanny valley, fake, CGI, 3D render, doll-like, AI slop, unattractive, deformed hands, distorted face, oversaturated, static, blurry, low quality, subtitles';
export const LAB = {
  stairs: 'Photograph of the same woman from the reference images, same face, same finger-wave bob hairstyle, same orange beaded halter gown and drop earrings. She stands midway down the grand staircase, one hand lightly on the carved wooden banister, facing the camera, full body visible from head to heels with several red-carpeted steps below her and above her. Same dark wood interior. Camera at the foot of the stairs at chest height.',
  skin: 'Re-photograph this exact image with a real film camera. Keep the same woman, face, expression, pose, hair, gown, framing and room. Change only the surface quality: remove the glossy, airbrushed finish and the plastic look.',
};

const CUSTOM_KEY = 'dailies.custom';
export const loadCustom = () => { try { return JSON.parse(localStorage.getItem(CUSTOM_KEY)) || null; } catch { return null; } };
export const saveCustom = (c) => { try { c ? localStorage.setItem(CUSTOM_KEY, JSON.stringify(c)) : localStorage.removeItem(CUSTOM_KEY); } catch { /* storage off */ } };

export function customModel(c) {
  return {
    name: c.name || 'My GPU', maker: 'Your server', params: 'custom', sound: true, image: c.image, own: true,
    space: c.url, api: c.api, license: 'Yours',
    data: (i) => JSON.parse(c.args, (_, v) => {
      if (typeof v !== 'string') return v;
      const map = { '{prompt}': i.prompt, '{image}': i.image, '{seed}': i.seed, '{duration}': i.duration, '{ratio}': i.ratio };
      return v in map ? map[v] : v;
    }),
    gpu: () => 0,
  };
}
