// The voice chat. A language model plans in plain steps, and the page carries each step out on the real controls.
import { FLAT, PRESETS } from './holla.js';

const LIMITS = { notchf: [80, 9000], notchg: [-18, 12], sparkle: [0, 1], width: [0, 1], loud: [-30, 0], cut: [20, 400], comp: [0, 1], warm: [0, 1], deess: [0, 1], room: [0, 0.8], size: [0.2, 5], echo: [0, 1], gain: [-12, 12] };
export const FX_NAMES = { cut: 'Rumble cut', comp: 'Even out', warm: 'Warmth', deess: 'Soften S', room: 'Room', size: 'Room size', echo: 'Echo', gain: 'Volume', eq: 'EQ', notchf: 'Fix frequency', notchg: 'Fix amount', sparkle: 'Sparkle', width: 'Width', loud: 'Loudness' };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function cleanFx(set = {}, now = FLAT) { const o = {}; for (const [k, [a, b]] of Object.entries(LIMITS)) if (Number.isFinite(set[k])) o[k] = clamp(set[k], a, b); if (Array.isArray(set.eq) && set.eq.length === 5) o.eq = set.eq.map((x, i) => clamp(Number.isFinite(x) ? x : now.eq[i], -18, 12)); return o; }

// Starting points anyone can build on. Each is a kind of voice, not a person.
export const TYPES = [
  { name: 'Velvet Starlet', chip: '1950s starlet', re: /marilyn|marylin|merylyn|monroe|starlet|sultry|breath(y|ier) (blonde|bombshell)|1950s/i, voice: 'a woman of about 30, very breathy and soft, high and light with an airy whisper on the ends of words, slow teasing pacing, coy and playful, 1950s Hollywood glamour', fx: { eq: [-3, 1, 1, 2, -5], cut: 120, comp: 0.55, warm: 0.3, deess: 0.3, room: 0.22, size: 2.2, echo: 0.08 } },
  { name: 'Trailer Thunder', chip: 'Movie trailer', re: /trailer|epic|thunder/i, voice: 'a man of about 50 with an extremely deep, gravelly bass voice, dramatic and ominous, slow with heavy pauses', fx: { eq: [6, 0, -1, 3, 1], cut: 45, comp: 0.8, warm: 0.4, deess: 0.3, room: 0.14, size: 1.8 } },
  { name: 'Field Notes', chip: 'Nature documentary', re: /nature|wildlife|documentar/i, voice: 'an elderly British man with a hushed, warm, slightly husky voice, full of quiet wonder, precise diction, gentle rises and long pauses', fx: { eq: [2, -1, 0, 2, 1], cut: 70, comp: 0.5, warm: 0.15, deess: 0.3, room: 0.03, size: 0.4 } },
  { name: 'Wise Porch', chip: 'Wise narrator', re: /wise|narrat|god|storytell/i, voice: 'an older African American man with a deep, calm, resonant voice, warm and wise, measured unhurried storytelling with a gentle Southern warmth', fx: { eq: [4, 0, -1, 2, 0], cut: 55, comp: 0.55, warm: 0.3, deess: 0.3, room: 0.05, size: 0.5 } },
  { name: 'Blue Room', chip: 'Jazz club singer', re: /jazz|lounge|club|blues/i, voice: 'an African American woman of 45 with a smoky, low contralto voice, relaxed behind-the-beat phrasing, rich and slightly raspy', fx: { eq: [3, 1, 0, 1, -3], cut: 70, comp: 0.5, warm: 0.45, deess: 0.4, room: 0.18, size: 1.3 } },
  { name: 'Rain Detective', chip: 'Noir detective', re: /noir|detective|gangster/i, voice: 'a man of 45 with a dry, tired, low voice, clipped 1940s American delivery, cynical and quiet', fx: { eq: [1, 1, 2, 1, -7], cut: 110, comp: 0.7, warm: 0.5, deess: 0.2, room: 0.08, size: 0.7 } },
  { name: 'Silver Screen', chip: 'Old Hollywood', re: /old hollywood|golden age|transatlantic|mid-?atlantic|1930s|1940s/i, voice: 'an elegant woman of 35 with a crisp 1930s mid-Atlantic accent, quick, witty and grand, bright and clear', fx: { eq: [-6, 1, 3, 2, -9], cut: 160, comp: 0.7, warm: 0.45, deess: 0.2, room: 0.1, size: 0.9 } },
  { name: 'Sunday Fire', chip: 'Preacher', re: /preach|gospel|pastor|sermon/i, voice: 'an African American man of 55 with a powerful, rolling baritone, rhythmic sermon delivery that builds from quiet to soaring', fx: { eq: [2, 0, 1, 2, 0], cut: 80, comp: 0.5, warm: 0.25, deess: 0.2, room: 0.3, size: 3 } },
];
const SOUND = [[/more echo|add echo/i, { echo: 0.35 }], [/no echo|less echo|dry/i, { echo: 0, room: 0 }], [/more room|bigger room|hall|church|cathedral/i, { room: 0.35, size: 3 }], [/more bass|bassier|fuller/i, { bass: 3 }], [/less bass|thin/i, { bass: -4 }], [/brighter|crisper|more treble|clearer/i, { treble: 3 }], [/darker|less treble|muffled/i, { treble: -4 }], [/louder/i, { gain: 4 }], [/quieter/i, { gain: -4 }], [/less harsh|hiss|soften/i, { deess: 0.6 }], [/vintage|old (radio|record|film)|vinyl/i, { eq: [-9, 1, 4, 1, -14], cut: 200, comp: 0.7, warm: 0.6, room: 0.06, size: 0.5, echo: 0 }]];
const TRAIT = /deeper|lower|higher|breath|smok|husky|rasp|young|old(er)?\b|slow|fast|accent|soft|whisper|calm|energetic|sweet|sexy|serious|playful|warm|bright|southern|british/i;

const quoted = (q) => q.match(/["“]([^"”]{3,400})["”]/)?.[1];
export function planLocal(q, { fx, voice, source }) {
  const actions = []; const tg = Object.entries({ film: /film|dialogue/i, documentary: /documentary|narration/i, audiobook: /audiobook/i, podcast: /podcast/i, social: /social|reels|tiktok/i }).find(([, re]) => re.test(q))?.[0]; if (/\bmaster\b|finish (it|this)/i.test(q) && voice) return { reply: 'Measuring it and finishing it now.', actions: [{ do: 'master', target: tg || 'documentary' }] };
  if (source?.words && /sample|clip|video|that voice|this voice|build|like (that|this)/i.test(q)) return { reply: `Building a new voice on what I heard: ${source.words}.`, actions: [{ do: 'design', name: 'Found Voice', voice: `A voice that is ${source.words}, around ${source.m.pitch} hertz. ${q.replace(/https?:\S+/g, '')}`, line: quoted(q) }] }; const line = quoted(q); const t = TYPES.find((x) => x.re.test(q)); const cut = !t && /inspired|sounds? like|voice of|impression/i.test(q);
  if (t) { const extra = q.match(/\b(?:but|with|and)\b (.+)$/i)?.[1]?.replace(/["“].*$/, ''); actions.push({ do: 'fx', set: { ...FLAT, ...t.fx } }, { do: 'design', name: t.name, voice: t.voice + (extra && TRAIT.test(extra) ? `, but ${extra.trim()}` : ''), line }); return { reply: `Starting from a ${t.chip.toLowerCase()} feel. It's a new voice with those qualities, so you can push it anywhere from here.`, actions }; }
  if (cut) return { reply: "Tell me what you like about that voice: high or low, breathy or clear, fast or slow, what era. ", actions };
  const p = Object.keys(PRESETS).find((k) => new RegExp(`\\b${k}\\b`, 'i').test(q)); if (p) actions.push({ do: 'fx', set: PRESETS[p] });
  let set = {}; for (const [re, s] of SOUND) if (re.test(q)) { const { bass, treble, ...rest } = s; set = { ...set, ...rest }; if (bass || treble) { const e = [...(set.eq || fx.eq)]; if (bass) e[0] += bass; if (treble) { e[3] += treble / 2; e[4] += treble; } set.eq = e; } } if (Object.keys(set).length) actions.push({ do: 'fx', set });
  if (!actions.length && TRAIT.test(q)) actions.push(voice ? { do: 'restyle', style: q.replace(/^(make|can you make|give)\s+(it|her|him|me)\s*/i, '').replace(/["“].*$/, '').trim(), line } : { do: 'design', name: 'New voice', voice: q, line });
  if (!actions.length && line && voice) actions.push({ do: 'say', text: line });
  return { reply: actions.length ? 'On it.' : 'Describe a voice or a change, such as "breathy and slow", "more echo" or "deeper with a Southern accent".', actions };
}

const SYS = ({ fx, voice, voices, source }) => `You are the sound expert in HOLLA, a voice studio for filmmakers. You have thirty years of casting, recording, synthesis and mastering behind you. You are warm, direct and curious, and you talk like a person in the room: short sentences, no lists, no headings, no emoji.

How you work:
- The filmmaker gives you the basics and you supply the expertise: pitch, texture, pace, accent and attitude, then a sound that fits the scene. Act first, say in one or two sentences what you did and why, and end with one useful question or suggestion.
- If they greet you or ask something, just answer. If the idea is too thin to act on, ask one sharp question and return no actions.
- A change to the person speaking (deeper, slower, breathier, accent) is restyle. A change to the recording (room, echo, bass, phone, vintage) is fx. A new idea is design, usually after an fx action. Finishing for release is master.
- When a studied sample is listed below, use its measurements as the foundation: match its pitch, pace and texture in a design, then add their twist. A new voice is all a studied sample gives; it is never a copy.
- A famous person is only a direction. Take the general qualities people hear in that style (era, pitch, breath, pace, attitude, microphone) and build a NEW voice. Never put a real person's name, catchphrase or role in a name, description, style or line, and never claim it is them. To copy a real voice exactly they use Clone a voice, where they confirm the speaker agreed.
- The voices speak. They don't sing. Say so if asked.

Sound knowledge: rumble is under 80 Hz, chest 100 to 150, mud 250 to 400, honk near 1 kHz, clarity 2 to 5 kHz, sibilance 6 to 8, air above 9. Cut before you boost. Moves of 1 to 4 dB sound natural; big ones are effects. Narration wants a dry room and even level. Film dialogue keeps its dynamics. Vintage is a narrow band, saturation and a small room.

Reply with JSON only: {"reply":"what you say","people":["any real person named or meant"],"actions":[...]} with up to 5 actions, in order:
{"do":"fx","set":{"eq":[110Hz,300Hz,1k,3.2k,9k in dB -18..12],"cut":20-400,"comp":0-1,"warm":0-1,"deess":0-1,"room":0-0.8,"size":0.2-5,"echo":0-1,"sparkle":0-1,"width":0-1,"notchf":80-9000,"notchg":-18..12,"loud":-30..0 (0 is off),"gain":-12..12}} only what changes
{"do":"design","name":"original two-word name","voice":"25 to 60 words: age, gender, pitch, texture, breath, accent, era, pace, attitude","line":"a sentence that suits the character"} makes and saves a new voice
{"do":"variations","name":"original name","voice":"shared description","twists":["three","short","differences"],"line":"optional"} three takes to choose from, when the direction is open
{"do":"restyle","style":"the change","line":"optional"} new version of the selected voice
{"do":"say","text":"..."} the selected voice speaks
{"do":"master","target":"film|documentary|audiobook|podcast|social"} measures the selected voice and finishes it
{"do":"compare","line":"..."} the selected voice through all five voice models
{"do":"swap"} puts the selected voice on the clip in A, keeping its timing
{"do":"select","name":"a saved voice"}

The studio now. Selected voice: ${voice ? `"${voice.name}" (${voice.desc || 'cloned from a recording'})${voice.report ? ` measured: ${voice.report}` : ''}` : 'none'}. Saved: ${voices.map((v) => v.name).slice(0, 30).join(', ') || 'none'}. Effects: ${JSON.stringify(fx)}. Studied sample: ${source?.report ? `${source.report} (from ${source.label})` : 'none'}.`;

export function scrub(text, people = []) { let s = String(text || ''); for (const w of people.flatMap((p) => [p, ...String(p).split(/\s+/)]).filter((x) => x.length > 2)) s = s.replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(['’]s)?\\b`, 'gi'), ''); return s.replace(/\s{2,}/g, ' ').replace(/\s+([,.])/g, '$1').trim(); }
export async function plan(q, state, log, ask) {
  if (!ask) return planLocal(q, state);
  const hist = log.slice(-8).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.role === 'user' ? m.text : JSON.stringify({ reply: m.text, actions: m.actions || [] }) }));
  let out; try { const raw = await ask([{ role: 'system', content: SYS(state) }, ...hist, { role: 'user', content: q }]); if (!raw.includes('{') && raw.trim()) return { reply: raw.trim().slice(0, 900), actions: [] }; out = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)); } catch (e) { const l = planLocal(q, state); const why = e instanceof SyntaxError ? "The model's answer didn't make sense." : String(e.message || e); return { ...l, reply: `${why} ${l.actions.length ? 'I used basic mode instead.' : ''}`.trim() }; }
  const ppl = Array.isArray(out.people) ? out.people.map(String) : [];
  const reply = String(out.reply || 'Done.');
  const actions = (Array.isArray(out.actions) ? out.actions : []).slice(0, 5).filter((a) => ['fx', 'design', 'variations', 'restyle', 'say', 'master', 'compare', 'swap', 'select'].includes(a?.do)).map((a) => ({ ...a, ...(a.voice ? { voice: scrub(a.voice, ppl) } : {}), ...(a.style ? { style: scrub(a.style, ppl) } : {}), ...(a.do === 'design' || a.do === 'variations' ? { name: scrub(a.name, ppl) || 'New voice' } : {}) }));
  return { reply, actions };
}
