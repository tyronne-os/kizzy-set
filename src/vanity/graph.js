// The Loom graph engine. An edge is not decoration: it carries a typed packet from one node to the next,
// it can be skipped (a branch not taken), blocked (a gate said no), or loop back (retry with feedback).
// A node only ever sees what arrives on its incoming edges. Every hop is recorded in the trace.
export const TYPES = { job: 'job', prompt: 'prompt', plan: 'plan', image: 'image' };

export function validate(G) {
  const errs = []; const ids = Object.keys(G.nodes);
  for (const e of G.edges) {
    if (!G.nodes[e.from] || !G.nodes[e.to]) { errs.push(`edge ${e.id}: unknown node`); continue; }
    if (!e.retry && G.nodes[e.from].out !== e.type) errs.push(`edge ${e.id}: ${e.from} outputs ${G.nodes[e.from].out}, edge says ${e.type}`);
    if (!e.retry && !G.nodes[e.to].accepts.includes(e.type)) errs.push(`edge ${e.id}: ${e.to} does not accept ${e.type}`);
  }
  try { topo(ids, G.edges.filter((e) => !e.retry)); } catch (x) { errs.push(x.message); }
  for (const id of ids) if (!G.nodes[id].root && !G.edges.some((e) => !e.retry && e.to === id)) errs.push(`node ${id} has no input`);
  return errs;
}

export function topo(ids, edges) {
  const indeg = Object.fromEntries(ids.map((i) => [i, 0])); edges.forEach((e) => { indeg[e.to]++; });
  const q = ids.filter((i) => !indeg[i]); const out = [];
  while (q.length) { const n = q.shift(); out.push(n); edges.filter((e) => e.from === n).forEach((e) => { if (--indeg[e.to] === 0) q.push(e.to); }); }
  if (out.length !== ids.length) throw new Error('the graph has a loop outside the retry edge');
  return out;
}

// Turn any packet into something safe to show and store. Blobs become a small description.
export function preview(v, depth = 0) {
  if (v == null) return v;
  if (typeof Blob !== 'undefined' && v instanceof Blob) return { image: true, type: v.type, bytes: v.size };
  if (typeof v === 'string') return v.length > 600 ? `${v.slice(0, 600)}…` : v;
  if (typeof v !== 'object') return v;
  if (depth > 3) return '…';
  if (Array.isArray(v)) return v.slice(0, 12).map((x) => preview(x, depth + 1));
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, preview(x, depth + 1)]));
}

export async function runGraph(G, impls, input, ctx = {}, hooks = {}, maxLoops = 1) {
  const errs = validate(G); if (errs.length) throw new Error(`Bad graph: ${errs.join('; ')}`);
  const ids = Object.keys(G.nodes); const fwd = G.edges.filter((e) => !e.retry); const back = G.edges.filter((e) => e.retry);
  const order = topo(ids, fwd); const root = ids.find((x) => G.nodes[x].root);
  const packet = {}; const eState = {}; const trace = []; const t0 = Date.now();
  const setE = (e, s, p) => { eState[e.id] = s; hooks.onEdge?.(e.id, { state: s, packet: p === undefined ? packet[e.id] : p }); };
  const setN = (id, s, info = {}) => hooks.onNode?.(id, { state: s, ...info });
  ids.forEach((i) => setN(i, 'idle')); G.edges.forEach((e) => setE(e, 'idle', null));
  let loops = 0; let feedback = null; let halted = null; let result = null; let k = 0;
  while (k < order.length && !halted) {
    const id = order[k]; const ins = fwd.filter((e) => e.to === id); const outs = fwd.filter((e) => e.from === id);
    const live = ins.filter((e) => eState[e.id] === 'done');
    if (ins.length && !live.length) { setN(id, 'skipped'); outs.forEach((e) => setE(e, 'skipped', null)); k++; continue; }
    const inputs = id === root ? { input } : Object.fromEntries(live.map((e) => [e.from, packet[e.id]]));
    live.forEach((e) => setE(e, 'active'));
    setN(id, 'running'); const t = Date.now(); let res;
    try { res = (await impls[id]({ inputs, feedback, loop: loops, ...ctx, note: (n) => hooks.onNode?.(id, { state: 'running', note: n }) })) || {}; }
    catch (err) {
      const msg = String(err.message || err); setN(id, 'error', { ms: Date.now() - t, error: msg });
      trace.push({ node: id, loop: loops, ms: Date.now() - t, error: msg, in: preview(inputs) });
      halted = { kind: 'error', node: id, error: msg }; outs.forEach((e) => setE(e, 'blocked', null)); break;
    }
    const ms = Date.now() - t; trace.push({ node: id, loop: loops, ms, note: res.note || '', in: preview(inputs), out: preview(res.out) });
    live.forEach((e) => setE(e, 'done'));
    if (res.stop) { setN(id, 'blocked', { ms, note: res.note }); halted = { kind: 'blocked', node: id, reasons: res.reasons || [] }; outs.forEach((e) => setE(e, 'blocked', null)); break; }
    setN(id, 'done', { ms, note: res.note });
    outs.forEach((e) => { if (res.take && !res.take.includes(e.to)) setE(e, 'skipped', null); else { packet[e.id] = res.out; setE(e, 'done', res.out); } });
    if (res.final) result = res.final;
    const rb = res.retry && loops < maxLoops ? back.find((e) => e.from === id) : null;
    if (rb) {
      loops++; feedback = res.retry; result = null; setE(rb, 'retry', res.retry);
      const start = order.indexOf(rb.to); const redo = new Set(order.slice(start));
      redo.forEach((n) => setN(n, 'idle'));
      fwd.forEach((e) => { if (redo.has(e.from)) { eState[e.id] = 'idle'; hooks.onEdge?.(e.id, { state: 'idle', packet: null }); } });
      k = start; continue;
    }
    k++;
  }
  return { ok: !halted && !!result, halted, result, trace, ms: Date.now() - t0, loops };
}
