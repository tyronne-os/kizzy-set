// Project history for Loom. Lives in this browser only (IndexedDB). Nothing is uploaded.
let mem = new Map(); let broken = false;
const open = () => new Promise((r, j) => { const q = indexedDB.open('loom', 1); q.onupgradeneeded = () => q.result.createObjectStore('runs', { keyPath: 'id' }); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
const tx = async (mode, fn) => { const db = await open(); return new Promise((r, j) => { const t = db.transaction('runs', mode); const q = fn(t.objectStore('runs')); t.oncomplete = () => { r(q.result); db.close(); }; t.onerror = () => j(t.error); }); };
export async function allRuns() { try { if (!broken) return (await tx('readonly', (s) => s.getAll())).sort((a, b) => b.id - a.id); } catch { broken = true; } return [...mem.values()].sort((a, b) => b.id - a.id); }
export async function saveRun(run) { try { if (!broken) return await tx('readwrite', (s) => s.put(run)); } catch { broken = true; } mem.set(run.id, run); return null; }
export async function dropRun(id) { try { if (!broken) return await tx('readwrite', (s) => s.delete(id)); } catch { broken = true; } mem.delete(id); return null; }
export async function thumbOf(blob, side = 240) { try { const b = await createImageBitmap(blob); const k = side / Math.max(b.width, b.height); const c = new OffscreenCanvas(Math.round(b.width * k), Math.round(b.height * k)); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return await c.convertToBlob({ type: 'image/jpeg', quality: 0.7 }); } catch { return null; } }
