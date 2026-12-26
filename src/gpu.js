// GPU admin: three engines, one hand-off.
//   "zero"            — Hugging Face free ZeroGPU time (Pro gives about 40 minutes a day).
//   "vultr"           — a rented GPU, billed by the hour, that you stop when you are done.
//   "vultr-inference" — Vultr Serverless Inference API (pay-per-use, no monthly fee).
// Everything is kept in this browser. Nothing is uploaded.
const K = 'kizzy.rig';
const day = () => new Date().toISOString().slice(0, 10);

export const RATE = 0.94;        // default $ per hour (the A16 in the plan)
export const FREE_BASE = 2400;   // 40 minutes, the Pro daily allowance

export const blankRig = () => ({
  tier: 'zero',                  // which engine is paying right now
  label: 'Vultr A16',            // what you call the rented box
  rate: RATE,                    // $ per hour
  url: '',                       // the rented box's Gradio address, if any
  days: {},                      // { 'YYYY-MM-DD': seconds spent on free GPU }
  start: null,                   // ms when the current rented session began
  sessions: [],                  // [{ at, seconds, cost }] finished sessions
  spend: 0,                      // lifetime dollars on the rented box
  log: [],                       // [{ at, text }] what happened, newest first
});

export const loadRig = () => { try { return { ...blankRig(), ...(JSON.parse(localStorage.getItem(K)) || {}) }; } catch { return blankRig(); } };
export const saveRig = (r) => { try { localStorage.setItem(K, JSON.stringify(r)); } catch { /* storage off */ } };

export const usedToday = (r) => r.days[day()] || 0;

// Add seconds to today's free-GPU ledger, keeping about two months of history.
export function addUsed(r, seconds) {
  if (!(seconds > 0)) return r;
  const days = { ...r.days, [day()]: Math.max(0, (r.days[day()] || 0) + seconds) };
  const keep = Object.keys(days).sort().slice(-60);
  return { ...r, days: Object.fromEntries(keep.map((d) => [d, days[d]])) };
}

export const elapsed = (r, now = Date.now()) => (r.start ? Math.max(0, (now - r.start) / 1000) : 0);
export const cost = (r, now = Date.now()) => (elapsed(r, now) / 3600) * (r.rate || RATE);

const stamp = (r, text) => ({ ...r, log: [{ at: Date.now(), text }, ...r.log].slice(0, 60) });

export function switchTier(r, tier) {
  if (r.tier === tier) return r;
  const msgs = {
    'vultr': `Handed off to the rented GPU (${r.label})`,
    'vultr-inference': 'Switched to Vultr Inference API',
    'zero': 'Handed back to free ZeroGPU',
  };
  return stamp({ ...r, tier }, msgs[tier] || `Switched to ${tier}`);
}
export function startSession(r) {
  return r.start ? r : stamp({ ...r, start: Date.now() }, `Rented GPU running — ${r.label} at $${(r.rate || RATE).toFixed(2)}/hr`);
}
export function stopSession(r, now = Date.now()) {
  if (!r.start) return r;
  const s = (now - r.start) / 1000; const c = (s / 3600) * (r.rate || RATE);
  return stamp({ ...r, start: null, sessions: [{ at: now, seconds: s, cost: c }, ...r.sessions].slice(0, 60), spend: r.spend + c }, `Rented GPU stopped after ${Math.round(s)}s — ${'$' + c.toFixed(2)}`);
}

export const money = (v) => `$${(v || 0).toFixed(2)}`;
export const clock = (s) => {
  s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const x = s % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(x).padStart(2, '0')}s`;
};
export const hhmm = (v) => { if (!v) return ''; const d = new Date(v); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
