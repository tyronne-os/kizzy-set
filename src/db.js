// Takes live only in this browser (IndexedDB). Nothing is uploaded.
let mem = null;
const open = () => new Promise((r, j) => { const q = indexedDB.open('dailies', 1); q.onupgradeneeded = () => q.result.createObjectStore('takes', { keyPath: 'id' }); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
async function tx(mode, fn) {
  const db = await open();
  return new Promise((r, j) => { const t = db.transaction('takes', mode); const q = fn(t.objectStore('takes')); t.oncomplete = () => { r(q.result); db.close(); }; t.onerror = () => j(t.error); });
}
export async function allTakes() { try { if (!mem) return (await tx('readonly', (s) => s.getAll())).sort((a, b) => b.id - a.id); } catch { mem = new Map(); } return [...mem.values()].sort((a, b) => b.id - a.id); }
export async function putTake(t) { try { if (!mem) return await tx('readwrite', (s) => s.put(t)); } catch { mem = mem || new Map(); } mem.set(t.id, t); return null; }
export async function delTake(id) { try { if (!mem) return await tx('readwrite', (s) => s.delete(id)); } catch { mem = mem || new Map(); } mem.delete(id); return null; }

const V = 'dailies.votes';
export const loadVotes = () => { try { return JSON.parse(localStorage.getItem(V)) || []; } catch { return []; } };
export const saveVotes = (v) => { try { localStorage.setItem(V, JSON.stringify(v)); } catch { /* storage off */ } };

export const CRITERIA = ['Realism', 'Motion', 'Face and hands', 'Prompt match', 'Sound'];
// Elo from every "winner beat the others" vote, plus average stars.
export function standings(votes) {
  const t = {}; const get = (m) => (t[m] ||= { model: m, elo: 1000, wins: 0, shown: 0, stars: [], secs: [] });
  for (const v of votes) {
    for (const p of v.panes) { const r = get(p.name); r.shown++; if (p.seconds) r.secs.push(p.seconds); for (const s of Object.values(p.scores || {})) if (s) r.stars.push(s); }
    const win = v.panes.find((p) => p.win); if (!win) continue; get(win.name).wins++;
    const base = Object.fromEntries(v.panes.map((p) => [p.name, get(p.name).elo]));
    for (const p of v.panes) if (p.name !== win.name) { const e = 1 / (1 + 10 ** ((base[p.name] - base[win.name]) / 400)); const d = 24 * (1 - e); get(win.name).elo += d; get(p.name).elo -= d; }
  }
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  return Object.values(t).map((r) => ({ ...r, stars: avg(r.stars), secs: avg(r.secs) })).sort((a, b) => b.elo - a.elo);
}
