// Who thinks for the voice chat: basic rules, Qwen, NVIDIA's models, or PersonaPlex for talking out loud.
import { Client } from '@gradio/client';
import { chatQwen, askExpert, call } from './engine.js';

const OWNER = 'AIBRUH'; const RELAY = `${OWNER}/nvidia-relay`; export const PERSONA = `${OWNER}/personaplex-holla`;
export const PROVIDERS = { nim: { name: 'NVIDIA NIM', hint: 'The free key from build.nvidia.com' }, ent: { name: 'NVIDIA Enterprise', hint: 'Your NVIDIA AI Enterprise key', url: true } };
const K = 'holla.nvidia'; const read = (s) => { try { return JSON.parse(s.getItem(K)) || {}; } catch { return {}; } };
export const loadKeys = () => ({ ...read(localStorage), ...read(sessionStorage) });
// Kept until the tab closes, or in this browser if they tick Remember.
export function saveKeys(all) { const pick = (f) => Object.fromEntries(Object.entries(all).filter(([, v]) => f(v))); try { sessionStorage.setItem(K, JSON.stringify(pick((v) => !v.keep))); localStorage.setItem(K, JSON.stringify(pick((v) => v.keep))); } catch { /* private window */ } }
export const loadBrain = () => { try { return JSON.parse(localStorage.getItem('holla.brain')) || { kind: 'auto' }; } catch { return { kind: 'auto' }; } };
export const saveBrain = (b) => { try { localStorage.setItem('holla.brain', JSON.stringify(b)); } catch { /* fine */ } };

const clients = {};
async function relay(api, data, token) {
  if (window.__relayMock) return window.__relayMock(api, data);
  if (!token) throw new Error('Sign in with Hugging Face first. Your NVIDIA key travels through your own private relay.');
  try { clients[token] ||= await Client.connect(RELAY, { token }); const r = await clients[token].predict(api, data); return r.data[0]; } catch (e) { delete clients[token]; const m = String(e?.message || e); throw new Error(/metadata|not found|404|401|fetch/i.test(m) && !/NVIDIA|key|model/i.test(m) ? "Couldn't reach your private relay. Sign out and in again so it gets access, or wait a minute if it was asleep." : m); }
}
export const connect = (key, url, token) => relay('/models', [key.trim(), url || ''], token);
export async function askBrain(brain, keys, messages, token, onStage) {
  if (brain.kind === 'expert') return askExpert(messages, token, onStage);
  if (brain.kind === 'nim' || brain.kind === 'ent') { const p = keys[brain.kind]; if (!p) throw new Error(`Add your ${PROVIDERS[brain.kind].name} key under Providers.`); const r = await relay('/chat', [p.key, brain.model, messages, p.url || '', 3000], token); return String(r.text || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim(); }
  return chatQwen(messages, token);
}
export const bestOf = (ids) => ids.find((i) => /nemotron.*ultra/i.test(i)) || ids.find((i) => /nemotron.*super/i.test(i)) || ids.find((i) => /nemotron/i.test(i)) || ids[0];

export const CASTING = 'You are a warm, quick casting director helping a filmmaker find the right voice for a character. Ask about age, pitch, texture, accent, era and pace. Offer one clear suggestion at a time. Keep every reply to one or two short sentences.';
export const talk = async ({ audio, voice, persona, ...o }) => { const r = await call({ space: PERSONA, api: '/talk', data: [audio, persona || CASTING, 'NATF2', voice || null, 14, -1], fileRe: /wav|mp3|flac|audio/i, ...o }); return { blob: r.blob, text: String(r.raw?.[1] || '') }; };
