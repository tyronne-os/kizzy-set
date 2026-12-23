// Prompt director: reads the reference images, then writes one physically plausible, consistent shot.
import { visionQwen } from './engine.js';

// Camera and lens packages reported for Best Cinematography winners.
export const LENSES = {
  brutalist: { name: 'Cooke S4/i on VistaVision', film: 'The Brutalist, 97th Oscars', text: 'Shot on large-format VistaVision film with Cooke S4/i primes: gentle warm contrast, rounded faces, soft focus fall-off', best: 'Portraits and gowns' },
  sinners: { name: 'Ultra Panatar 1.3x on 65mm', film: 'Sinners, 98th Oscars', text: 'Shot on 65mm film with Ultra Panatar 1.3x anamorphic lenses: deep rich skin tones, wide frame, oval highlights, fine grain', best: 'Deep skin tones, wide rooms' },
  oppenheimer: { name: 'Panavision System 65 and IMAX', film: 'Oppenheimer, 96th Oscars', text: 'Shot on 65mm large-format film with spherical lenses close to the face: immense detail, very shallow focus, natural perspective', best: 'Extreme facial detail' },
  bladerunner: { name: 'Zeiss Master Primes on Alexa', film: 'Blade Runner 2049, 90th Oscars', text: 'Shot on an ARRI Alexa with Zeiss Master Primes: clean, crisp, precise edges, controlled practical light', best: 'Clean and modern' },
};
export const SCALE = { full: 'full-length framing, 40mm, camera at chest height', medium: 'medium framing, 50mm, camera at eye level', close: 'close-up, 85mm, camera at eye level' };
export const VOICE = 'a grown woman of 35 with a warm, low, resonant alto voice, African American, relaxed and self-assured, unhurried pacing with a slight smile in the tone';

// Written from Lulu's three pictures; replaced when the vision read runs.
export const LULU = {
  facts: '35 year old African American woman named Lulu, elegant, poised',
  face: 'oval face, warm medium-brown skin, dark brown almond eyes, softly arched brows, full lips in muted rose, calm direct gaze',
  hair: 'chin-length dark brown vintage bob in sculpted finger waves, side-parted, curled under at the jaw',
  body: 'full hourglass figure with natural proportions, defined waist, full hips, toned shoulders and arms, average height',
  front: 'fitted burnt-orange halter gown with a sweetheart neckline, curved lines of silver and amber beading, and a crystal starburst brooch at the center of the bust',
  side: 'halter tied at the nape with hanging ribbon ends, open back, beading sweeping over the hip, long beaded fringe from the hip down',
  back: 'bare back to the waist, a vertical crystal motif below the waist, skirt falling to the floor, gold strappy high heels',
  extras: 'crystal chandelier drop earrings, no necklace, bare arms',
  light: 'warm tungsten practicals and a soft overhead chandelier, low-key, dark mahogany falling into shadow, gentle key from the front',
  place: 'grand double staircase of carved mahogany with a deep red carpet runner',
  lens: 'brutalist', conflicts: 'The front and side pictures show a halter tied at the neck with a fringe skirt. The back picture shows thin straps and a sheer tulle skirt. Build the reference sheet so every model sees one dress.', source: 'built in',
};
export const FIELDS = [['facts', 'Who she is'], ['face', 'Face'], ['hair', 'Hair'], ['body', 'Body'], ['front', 'Dress, front'], ['side', 'Dress, side'], ['back', 'Dress, back'], ['extras', 'Jewelry'], ['light', 'Lighting'], ['place', 'Place']];

export const SHEET = (b) => `Character reference sheet of one woman, the same person in every view: ${b.facts}. Three full-length standing views side by side on a plain light grey studio background: front view, three-quarter side view, back view. Head to toe, feet visible, same height, relaxed natural posture, natural proportions. Face: ${b.face}. Hair: ${b.hair}. Body: ${b.body}. One identical gown in all three views. Front: ${b.front}. Side: ${b.side}. Back: ${b.back}. ${b.extras}. Even soft light, matte natural skin.`;

export const viewOf = (im) => (/back|behind|rear/i.test(im.name) ? 'back' : /side|profile/i.test(im.name) ? 'side' : 'front');
const parse = (t) => { const m = t.match(/\{[\s\S]*\}/); if (!m) throw new Error("The model didn't answer in the expected form. Try again."); return JSON.parse(m[0]); };

export async function readImages(images, facts, token) {
  const keys = 'face, hair, body, front, side, back, extras, light, place, lens, conflicts, views';
  const sys = `You are a film continuity supervisor and cinematographer. You get reference pictures of ONE fictional character. Known facts from the filmmaker (trust them, never contradict or guess beyond them): ${facts}. Study every picture head to toe. Return only JSON with string values for: ${keys}. "front", "side" and "back" describe the wardrobe as seen from that angle, including fastenings, beading, hem and shoes. "body" describes build and proportions neutrally. "light" gives key direction, quality, color temperature and contrast. "lens" is one of: ${Object.entries(LENSES).map(([k, l]) => `${k} (${l.best})`).join(', ')}. "conflicts" lists wardrobe or hair details that disagree between pictures, or an empty string. "views" is an array naming each picture front, side or back in order. Keep every value under 45 words.`;
  const r = parse(await visionQwen(sys, 'Read these pictures.', images, token)); const out = { facts, source: 'read from your pictures' };
  for (const [k] of FIELDS.slice(1)) out[k] = String(r[k] || LULU[k]); out.lens = LENSES[r.lens] ? r.lens : 'brutalist'; out.conflicts = String(r.conflicts || ''); out.views = Array.isArray(r.views) ? r.views : null; return out;
}

// The framing the filmmaker asked for in words wins over the menu.
export const framing = (t) => (/medium|waist.?up|mid.?shot/i.test(t) ? 'medium' : /close.?up|tight on/i.test(t) ? 'close' : /full.?length|head to toe|wide shot/i.test(t) ? 'full' : null);
/* ---------- rules that hold with or without an AI writer ---------- */
const has = (t, re) => re.test(t);
export function plan(text) {
  const up = has(text, /\b(climb|ascend)\w*\b.{0,30}(stair|step)|\b(walk|go|head|run|start|step|move|glide|stride|stroll|sweep)\w*\b.{0,20}\bup\b.{0,25}(stair|step)|walk\w* (away|off)|from behind|\bher back (to|is|view|as)\b/i); const turn = has(text, /turn|spin|twirl|look(s|ing)? (back|over)|pivot/i); const down = has(text, /(down|descend).{0,40}(stair|step|camera)/i);
  const speak = has(text, /["“][^"”]{2,}["”]|\bsays?\b|speaks|whisper|voice/i); const walk = up || down || has(text, /walk|stride|step/i); const hands = has(text, /hand|finger|earring|touch|hold|banister/i);
  return { view: up ? 'back' : 'front', up, down, turn, speak, walk, hands };
}
const words = (t) => t.split(/\s+/).filter(Boolean).length;

// Each check has a test and the sentence that is added when the prompt doesn't cover it.
function checks(p, b, o) {
  const s = o.seconds;
  return [
    ['Whole body turns together', p.turn ? /hips (follow|turn|rotate|lead|swing|pivot)|(turns?|pivots?).{0,40}(whole|entire|full) body|one connected movement/i : /./, () => 'She turns as one connected movement: weight shifts, the leading foot pivots, hips follow, then ribcage and shoulders, and the head arrives with them, never past the line of her shoulder.'],
    ['Feet carry weight', p.walk ? /heel to toe|heel first|(takes?|carr(y|ies)|shifts?|transfers?|bears?) (her |the )?(full )?weight/i : /./, () => 'Each foot lands heel to toe and takes her weight, hips and opposite arm swinging naturally, no sliding.'],
    ['Hands', p.hands ? /five fingers|fingers? (rest|glide|trail|relax)/i : /./, () => 'Her relaxed hand keeps five natural fingers in steady contact with what it touches.'],
    ['Same person', /same (woman|person|face)|identical/i, () => `She is the same woman throughout: ${b.facts}; ${b.face}; ${b.hair}.`],
    ['Same body', /proportion/i, () => `Her build stays constant: ${b.body}.`],
    ['Same dress, every angle', /halter|gown|dress/i, () => `She wears one ${b.front}.`],
    ['Unseen side defined', p.up || p.turn ? /from behind|back view|her back|open back|bare back/i : /./, () => `From behind: ${b.back}; ${b.side}.`],
    ['Fabric and hair move', /(fringe|fabric|hem|gown|dress|skirt|beads?|beading).{0,60}(sway|swing|settle|ripple|move|trail)/i, () => 'The beaded fringe sways a beat behind her hips and settles when she stops; her waves hold their shape.'],
    ['Real skin', /pores|matte/i, () => 'Matte, unretouched skin with visible pores, fine lines at the eyes, slight asymmetry and natural blinking and breathing.'],
    ['Lens', /cooke|panatar|panavision|65mm|master prime|vistavision|alexa/i, () => `${LENSES[o.lens].text}.`],
    ['Lighting matches', /tungsten|key light|low-key|window light|lighting|light (falls|rakes|glows|comes)/i, () => `Lighting: ${b.light}.`],
    ['One camera move', /push(es)?[- ]in|dolly|dollies|locked[- ]off|tracks?\b|tracking|\bpans?\b|cranes?\b|orbits?|camera (follows|moves|glides|holds|drifts)/i, () => 'The camera makes one slow, steady push-in at walking height.'],
    ['Fits the clip length', /seconds?|continuous|single take/i, () => `One continuous ${s} second take, no cuts.`],
    ['Voice matches her', p.speak ? /alto|low.{0,20}voice|resonant/i : /no (dialogue|speech|one speaks)|does not speak|silent/i, () => (p.speak ? `Her voice is that of ${VOICE}; lip movement matches every word.` : 'She does not speak and there is no voice-over.')],
    ['Sound', /\bsounds?:|audio|room tone|we hear|footsteps/i, () => 'Sound: heels on carpeted wood, a soft rattle of beads, quiet room tone.'],
  ];
}
export function audit(text, idea, b, o) { const p = plan(idea); let out = text.trim(); const list = checks(p, b, o).map(([name, re, add]) => { const ok = re.test(out); if (!ok) out += ` ${add()}`; return { name, by: ok ? 'written' : 'added' }; }); return { prompt: out, list, words: words(out), plan: p }; }

export function negatives(idea) {
  const p = plan(idea); const n = ['plastic skin', 'waxy skin', 'glossy skin', 'airbrushed', 'beauty filter', 'CGI', '3D render', 'doll-like', 'uncanny valley', 'AI look', 'face morphing', 'identity change', 'changing dress', 'body warping', 'stretched torso', 'rubber limbs', 'extra limbs', 'extra fingers', 'fused fingers', 'distorted face', 'frozen stare', 'flicker', 'oversaturated', 'subtitles', 'watermark'];
  if (p.turn) n.unshift('head turning without body', 'head rotating past shoulder', 'twisted neck', 'twisted spine'); if (p.walk) n.unshift('foot sliding', 'floating feet', 'gliding walk', 'crossed legs merging'); if (p.speak) n.push('teenage voice', 'childlike voice', 'high-pitched voice', 'robotic voice', 'lip sync drift');
  return n.join(', ');
}

const CHALLENGE = {
  real: ['More real', 'Make it more real: stronger skin texture, imperfect timing, involuntary human micro-movement, less posed, less perfect light.', 'Small human imperfections: an uneven breath, a blink mid-step, a strand of hair out of place, a slight shift of balance before she settles.'],
  deep: ['Dig deeper', 'Dig deeper: re-read every reference detail head to toe and break the action into precise physical beats with timing.', 'Beat by beat: she gathers her weight, commits to the movement, follows it through with her whole body, then lets the momentum settle before holding still.'],
  body: ['Fix the body', 'The body warped last time. Reduce the action to one simple movement, describe weight, spine, hips, shoulders and head in order, slow the motion and keep her whole body in frame.', 'Her movement is slow and simple. Spine long, head balanced over shoulders, shoulders over hips, hips over feet at every moment, anatomy unchanged from first frame to last.'],
  face: ['Hold her likeness', 'Her likeness drifted last time. Strengthen face, hair and dress details, avoid fast head movement and large changes in distance.', 'Her features, hairline, dress beading and earrings stay exactly the same in every frame; her face stays turned toward the light with no fast head movement.'],
};
export const CHALLENGES = Object.entries(CHALLENGE).map(([k, v]) => [k, v[0]]);

function offline(idea, b, o, prev, ch) {
  const lead = `${SCALE[o.scale][0].toUpperCase()}${SCALE[o.scale].slice(1)}, inside a ${b.place}. ${idea.trim()}`; const base = prev ? prev.prompt : lead; return ch ? `${base} ${(CHALLENGE[ch] || CHALLENGE.real)[2]}` : base;
}

// Writes the shot, then adds anything the writer missed. `ch` is a challenge key or free text.
export async function direct({ idea, bible, images, opts, token, prev, ch }) {
  const note = ch ? CHALLENGE[ch]?.[1] || ch : ''; let text = ''; let how = 'AI writer'; let warn = '';
  const sys = `You are an award-winning film director and cinematographer writing for text/image-to-video models. Write ONE paragraph, 130 to 200 words, present tense, describing one continuous ${opts.seconds} second shot. Order: framing and lens, place, the woman, action in physical beats that fit ${opts.seconds} seconds, camera move, light, sound.
Continuity (never change): ${FIELDS.map(([k, l]) => `${l}: ${bible[k]}`).join('. ')}.
Lens: ${LENSES[opts.lens].text}; ${SCALE[opts.scale]}.
Body rules: movement starts in the feet and hips and travels up through ribcage and shoulders to the head. The head never turns alone or past the shoulder line. Feet land heel to toe with weight. Hands have five fingers. If the action is too much for ${opts.seconds} seconds, keep only the most important part and say so in "cut". When her back or side is visible, describe that side of the dress.
Voice: if she speaks, keep the filmmaker's exact words in quotation marks and describe ${VOICE}. If no dialogue was given, she does not speak.
Say what IS seen; never list things to avoid in the paragraph. No film titles, no names of real people, nothing sexual.
Return only JSON: {"prompt": "...", "cut": "what was dropped or empty"}`;
  try {
    const user = `Filmmaker's idea: ${idea}${prev ? `\nPrevious version: ${prev.prompt}` : ''}${note ? `\nThe filmmaker challenges you: ${note}\nWrite a clearly better version, not a light edit.` : ''}`;
    const r = parse(await visionQwen(sys, user, images, token)); text = String(r.prompt || ''); warn = String(r.cut || ''); if (words(text) < 40) throw new Error('The answer was too short.');
  } catch (e) { if (ch && !CHALLENGE[ch]) throw e; text = offline(idea, bible, opts, prev, ch); how = 'built-in rules'; warn = e.message; }
  const a = audit(text, idea, bible, opts); return { ...a, id: Date.now(), idea, how, warn, label: ch ? CHALLENGE[ch]?.[0] || ch : 'First version', negative: negatives(idea) };
}
