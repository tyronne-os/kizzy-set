import { Client } from '@gradio/client';
const HUB = 'https://huggingface.co/api';
const j = async (u, token) => { const r = await fetch(u, token ? { headers: { Authorization: `Bearer ${token}` } } : {}); if (!r.ok) throw new Error(`Hugging Face answered ${r.status}.`); return r.json(); };
const SOUND = ['text-to-audio-video', 'image-to-audio-video', 'image-text-to-audio-video'];
// This app takes photos of people, so image and video models with their nudity safeguards removed stay out.
const OPEN = /uncensored|heretic|abliterat|nsfw|unfiltered/i;
const isPart = (m) => OPEN.test(`${m.id} ${(m.tags || []).join(' ')}`) || /gguf|lora|fp8|int8|int4|nvfp4|quant|convrot|comfy|mlx|tiny-random|aoti|vae|encoder|upscal|rewriter/i.test(m.id) || (m.tags || []).some((t) => /^(gguf|lora)$/.test(t));
const noUS = (m) => /minimax|(^|[^a-z])h3([^a-z]|$)/i.test(`${m.id} ${(m.tags || []).filter((t) => /license|base_model/.test(t)).join(' ')}`);

// Models tagged as making picture and sound together, trending first.
export async function trending(token) {
  const lists = await Promise.all(SOUND.map((t) => j(`${HUB}/models?filter=${t}&sort=trendingScore&direction=-1&limit=40&full=true`, token).catch(() => [])));
  const seen = new Map(); lists.flat().forEach((m) => { if (!isPart(m) && !seen.has(m.id)) seen.set(m.id, m); });
  if (!seen.size) throw new Error("Couldn't reach the model list. Try again in a minute.");
  return [...seen.values()].sort((a, b) => (b.trendingScore || 0) - (a.trendingScore || 0)).map((m) => ({ id: m.id, likes: m.likes, updated: m.lastModified, noUS: noUS(m) }));
}
export async function search(q, token) { return (await j(`${HUB}/models?search=${encodeURIComponent(q)}&sort=trendingScore&direction=-1&limit=30&full=true`, token)).filter((m) => !isPart(m) && /video/.test(`${m.pipeline_tag} ${(m.tags || []).join(' ')}`)).map((m) => ({ id: m.id, likes: m.likes, updated: m.lastModified, noUS: noUS(m), sound: (m.tags || []).some((t) => SOUND.includes(t)) })); }
// Other sizes and versions from the same maker.
export async function siblings(id, token) { const [author, name] = id.split('/'); const stem = name.split(/[-_ ]/)[0]; return (await j(`${HUB}/models?author=${author}&search=${encodeURIComponent(stem)}&sort=lastModified&direction=-1&limit=30&full=true`, token)).filter((m) => m.id !== id && !isPart(m)).map((m) => ({ id: m.id, likes: m.likes, noUS: noUS(m) })); }
export async function sizeOf(id, token) { try { const m = await j(`${HUB}/models/${id}`, token); const t = m.safetensors?.total; if (t) return t / 1e9; } catch { /* fall through */ } const g = id.match(/(\d+(?:\.\d+)?)b\b/i); return g ? +g[1] : null; }
export async function demos(id, token) { return (await j(`${HUB}/spaces?models=${id}&sort=likes&direction=-1&limit=30&expand[]=runtime&expand[]=likes&expand[]=sdk`, token)).filter((s) => s.sdk === 'gradio' && s.runtime?.stage === 'RUNNING' && !/nsfw|uncensored/i.test(s.id)).sort((a, b) => /zero/.test(b.runtime?.hardware?.current || '') - /zero/.test(a.runtime?.hardware?.current || '')); }

// Compressed GGUF builds of a model, for llama.cpp's image and video sibling, stable-diffusion.cpp.
export async function ggufs(id, token) { return (await j(`${HUB}/models?filter=gguf&filter=base_model:quantized:${id}&sort=downloads&direction=-1&limit=12`, token)).map((m) => ({ id: m.id, likes: m.likes, file: true })); }

// Uncensored text models (Heretic, abliterated and similar) for the chat and prompt writer.
export const CHAT_SORTS = { trendingScore: 'Trending', downloads: 'Most downloaded', lastModified: 'Newest' };
export async function chatModels(sort, q, token) {
  const words = q ? [q] : ['heretic', 'uncensored', 'abliterated'];
  const lists = await Promise.all(words.map((w) => j(`${HUB}/models?search=${encodeURIComponent(w)}&filter=gguf&sort=${sort}&direction=-1&limit=60&full=true`, token).catch(() => [])));
  const seen = new Map(); lists.flat().forEach((m) => seen.set(m.id, m)); if (!seen.size) throw new Error('No matches, or Hugging Face is busy. Try again.');
  const text = (m) => /^(text-generation|image-text-to-text|any-to-any)$/.test(m.pipeline_tag || '') || (!m.pipeline_tag && /qwen|gemma|llama|mistral|glm|gpt-oss|phi/i.test(m.id)); const day = (m) => (Date.now() - new Date(m.lastModified)) / 864e5;
  const val = (m) => (sort === 'lastModified' ? +new Date(m.lastModified) : m[sort] || 0);
  return [...seen.values()].filter((m) => text(m) && OPEN.test(`${m.id} ${(m.tags || []).join(' ')}`) && (sort === 'lastModified' ? m.downloads >= 500 : day(m) <= 180)).sort((a, b) => val(b) - val(a)).slice(0, 30).map((m) => ({ id: m.id, downloads: m.downloads || 0, days: Math.max(0, Math.round(day(m))), ...fitChat(m.id) }));
}
// Will it run on 32GB of RAM with a 4GB card? Mixture-of-experts models only read their active part.
export function fitChat(id) {
  const all = [...id.matchAll(/(\d+(?:\.\d+)?)b(?![a-z])/gi)].map((x) => +x[1]); const total = all.length ? Math.max(...all) : null; const active = +(id.match(/a(\d+(?:\.\d+)?)b/i)?.[1] || 0) || total;
  if (!total) return { size: null, fit: 'Size unknown' }; const gb = total * 0.6;
  return { size: total, fit: gb > 26 ? 'Too big for the Dell' : active <= 5 ? 'Good on the Dell' : active <= 14 ? 'Slow but usable' : 'Very slow on the Dell' };
}

// Read a demo's API and work out which input is the prompt, image, seed and length.
export function mapApi(info) {
  let best = null;
  for (const [api, ep] of Object.entries(info.named_endpoints || {})) {
    if (!(ep.returns || []).some((r) => /video/i.test(`${r.component} ${r.label}`))) continue;
    let prompt = false; let image = null; const map = ep.parameters.map((p) => {
      const s = `${p.parameter_name || ''} ${p.label || ''}`.toLowerCase(); const c = (p.component || '').toLowerCase(); const text = /text/.test(c);
      if (text && /negative/.test(s)) return { k: 'negative' };
      if (text && !prompt && /prompt|text|caption|idea|describe/.test(s)) { prompt = true; return { k: 'prompt' }; }
      if (/^image/.test(c)) { if (!image && !/last|end|mask|audio/.test(s)) { image = p.parameter_has_default ? 'optional' : 'try'; return { k: 'image' }; } return { v: null }; }
      if (/random/.test(s)) return { v: false }; if (/seed/.test(s)) return { k: 'seed' };
      if (/duration|seconds/.test(s) && /number|slider/.test(c)) return { k: 'duration' };
      return { v: p.parameter_has_default ? p.parameter_default : null };
    });
    if (!prompt) continue; const score = (image ? 2 : 0) + (/gen|infer|run|predict/.test(api) ? 1 : 0); if (!best || score > best.score) best = { api, map, score, image: image === null ? 'never' : 'optional' };
  }
  return best;
}
export async function adopt(id, token) {
  const list = await demos(id, token); if (!list.length) throw new Error('No running demo to borrow yet. Run it on your own GPU and add it in Setup.');
  for (const s of list.slice(0, 4)) { try { const c = await Client.connect(s.id, token ? { token } : {}); const m = mapApi(await c.view_api()); if (m) return { key: `hub:${id}`, id, name: id.split('/')[1].slice(0, 34), maker: id.split('/')[0], space: s.id, params: await sizeOf(id, token), ...m }; } catch { /* next demo */ } }
  throw new Error("Its demos use inputs this app can't match automatically.");
}
export const hubModel = (h) => ({ name: h.name, maker: h.maker, params: h.params ? `${Math.round(h.params * 10) / 10}B` : 'size unknown', size: h.params, sound: true, image: h.image, hub: h.id, space: h.space, api: h.api, license: 'See model page', data: (i) => h.map.map((m) => (m.k ? i[m.k] ?? null : m.v)), gpu: () => 120 });
const K = 'dailies.library';
export const loadLib = () => { try { return JSON.parse(localStorage.getItem(K)) || []; } catch { return []; } };
export const saveLib = (l) => { try { localStorage.setItem(K, JSON.stringify(l)); } catch { /* storage off */ } };
