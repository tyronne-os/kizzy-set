// The work in progress, kept in this browser so a refresh brings everything back. Only the person's own delete buttons remove things.
import React, { useEffect, useRef, useState } from 'react';

export const kept = {}; const waiting = new Map(); let failed = false;
const open = () => new Promise((r, j) => { const q = indexedDB.open('kizzy-session', 1); q.onupgradeneeded = () => q.result.createObjectStore('now'); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
let db; const store = async (mode, f) => { db ||= open(); const d = await db; return new Promise((r, j) => { const t = d.transaction('now', mode); const q = f(t.objectStore('now')); t.oncomplete = () => r(q?.result); t.onerror = () => j(t.error); t.onabort = () => j(t.error); }); };
export async function loadSession() { try { navigator.storage?.persist?.().catch(() => {}); const [k, v] = [await store('readonly', (s) => s.getAllKeys()), await store('readonly', (s) => s.getAll())]; k.forEach((x, i) => { kept[x] = v[i]; }); } catch { /* storage off: the page still works */ } }
const write = async (key, pack) => { try { await store('readwrite', (s) => s.put(pack(), key)); failed = false; } catch (e) { console.warn('Not saved', key, e); if (!failed) { failed = true; window.dispatchEvent(new CustomEvent('kizzy-unsaved')); } } };
export const saveSoon = (key, pack, ms = 250) => { clearTimeout(waiting.get(key)?.t); waiting.set(key, { pack, t: setTimeout(() => { waiting.delete(key); write(key, pack); }, ms) }); };
const flush = () => { for (const [k, w] of waiting) { clearTimeout(w.t); write(k, w.pack); } waiting.clear(); };
window.addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

// useState that survives a refresh. `sig` skips saves when nothing worth keeping changed.
export function useKept(key, initial, { pack = (v) => v, unpack = (v) => v, sig } = {}) {
  const [v, set] = useState(() => { if (key in kept) { try { return unpack(kept[key]); } catch { /* old shape */ } } return typeof initial === 'function' ? initial() : initial; });
  const first = useRef(true); const now = useRef(v); now.current = v;
  useEffect(() => { if (first.current) { first.current = false; return; } kept[key] = undefined; delete kept[key]; saveSoon(key, () => pack(now.current)); }, [sig ? sig(v) : v]); // eslint-disable-line
  // Parts of the page that close and reopen must find their latest value.
  useEffect(() => () => { kept[key] = pack(now.current); }, []); // eslint-disable-line
  return [v, set];
}

// Deleting always takes a second, deliberate click.
export function Sure({ onYes, children, ask = 'Delete for good?', className = 'text', ...rest }) {
  const [on, setOn] = useState(false); useEffect(() => { if (!on) return undefined; const t = setTimeout(() => setOn(false), 4000); return () => clearTimeout(t); }, [on]);
  return React.createElement('button', { type: 'button', ...rest, className: `${className}${on ? ' sure' : ''}`, onClick: () => { if (on) { setOn(false); onYes(); } else setOn(true); } }, on ? ask : children);
}
