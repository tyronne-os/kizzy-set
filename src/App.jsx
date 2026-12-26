import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Background, Controls, useNodesState, useReactFlow } from '@xyflow/react';
import { oauthLoginUrl, oauthHandleRedirectIfPresent } from '@huggingface/hub';
import { Ctx, LETTERS, tc } from './ctx.js';
import { MODELS, STILL, ASPECTS, NATURAL, AVOID, LAB, customModel, loadCustom, saveCustom } from './models.js';
import { call, loadEngine, saveEngine, editStill, explain, makeStill, chatQwen, qwenRewrite, readQuota, toJpeg } from './engine.js';
import { measure, waveform } from './metrics.js';
import { allTakes, putTake, delTake, loadVotes, saveVotes, CRITERIA } from './db.js';
import { DEFAULT_SHOT } from './shot.js';
import { LULU, SHEET, direct, readImages, viewOf, framing } from './director.js';
import { useTransport } from './transport.js';
import { PaneNode, BriefNode, WipeNode } from './nodes.jsx';
import { hubModel, loadLib, saveLib } from './finder.js';
import { DELL, REALISM, RIGS, predict, mins, perHour } from './perf.js';
import { stitch } from './stitch.js';
import Panel from './Panel.jsx';
import GpuAdmin from './GpuAdmin.jsx';
import { loadRig, saveRig } from './gpu.js';
import { useHolla, HollaStudio } from './Holla.jsx';
import { useKept, kept } from './session.js';

const nodeTypes = { pane: PaneNode, brief: BriefNode, wipe: WipeNode };
const LAYOUTS = [['one', 'Solo'], ['ab', 'A / B'], ['abc', 'A / B / C'], ['grid', 'Grid of 4'], ['wipe', 'Wipe'], ['board', 'Board']];
const COUNT = { one: 1, ab: 2, abc: 3, grid: 4, wipe: 4, board: 4 };
const blankPane = (model) => ({ model, status: 'idle', scores: {} });
const KEEP_PANES = { sig: (a) => JSON.stringify(a.map((p) => [p.model, p.status, p.url, p.win, p.scores, p.imported, !!p.m, !!p.wave, p.seconds, p.error?.text])), pack: (a) => a.map(({ url, t0, stage, frac, ...p }) => p), unpack: (a) => a.map((p) => (p.status === 'busy' ? { ...p, status: 'error', error: { text: 'This run was cut off by a refresh.', hint: 'Nothing else was lost. Try it again when you are ready.' } } : p.blob ? { ...p, url: URL.createObjectURL(p.blob) } : p)) };
const FORM = { prompt: DEFAULT_SHOT, shot: {}, aspect: '3:2', duration: 5, quality: 'draft', seed: 42, negative: AVOID, natural: true, painter: 'qwen', still: 'need', mode: 'together' };
const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
const slug = (s) => s.replace(/[^\w.-]+/g, '-');

function compile(f) {
  const s = f.shot; const p = f.prompt.trim(); if (!p) return '';
  const bits = [p.replace(/\s+$/, '')];
  if (s.Dialogue) bits.push(`The person says, "${s.Dialogue}"`);
  const cam = [s.Camera, s.Lens && `${s.Lens} lens`, s.Light].filter(Boolean).join(', '); if (cam) bits.push(`Shot: ${cam}. Photorealistic.`);
  if (s.Sound) bits.push(`Sound: ${s.Sound}.`);
  if (f.natural) bits.push(NATURAL);
  return bits.join(' ');
}

// Without a built sheet, the pictures are placed side by side as one reference.
async function contact(blobs) { const bs = await Promise.all(blobs.map((b) => createImageBitmap(b))); const h = 1024; const w = 640; const c = document.createElement('canvas'); c.width = w * bs.length; c.height = h; const g = c.getContext('2d'); bs.forEach((b, i) => { const cw = Math.min(b.width, (b.height * w) / h); g.drawImage(b, (b.width - cw) / 2, 0, cw, b.height, i * w, 0, w, h); }); return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.95)); }

function place(layout, W, H, order) {
  const g = 10; const box = (x, y, w, h) => ({ position: { x, y }, style: { width: w, height: h } });
  const at = [];
  if (layout === 'one') at.push(box(g, g, W - 2 * g, H - 2 * g));
  if (layout === 'ab' || layout === 'abc') { const n = COUNT[layout]; if (W < 620) { const h = (H - g * (n + 1)) / n; for (let i = 0; i < n; i++) at.push(box(g, g + i * (h + g), W - 2 * g, h)); } else { const w = (W - g * (n + 1)) / n; for (let i = 0; i < n; i++) at.push(box(g + i * (w + g), g, w, H - 2 * g)); } }
  if (layout === 'grid') { const w = (W - 3 * g) / 2; const h = (H - 3 * g) / 2; for (let i = 0; i < 4; i++) at.push(box(g + (i % 2) * (w + g), g + Math.floor(i / 2) * (h + g), w, h)); }
  if (layout === 'board') for (let i = 0; i < 4; i++) at.push(box(460 + (i % 2) * 620, Math.floor(i / 2) * 470, 580, 430));
  const nodes = at.map((b, i) => ({ id: `n${order[i]}`, type: 'pane', data: { pane: order[i], slot: i }, ...b, draggable: layout === 'board', selectable: layout === 'board' }));
  if (layout === 'wipe') nodes.push({ id: 'wipe', type: 'wipe', data: {}, ...box(g, g, W - 2 * g, H - 2 * g), draggable: false });
  if (layout === 'board') nodes.push({ id: 'brief', type: 'brief', data: {}, position: { x: 0, y: 250 }, style: { width: 320 }, draggable: true });
  return nodes;
}

function Studio() {
  const [form, setFormState] = useKept('form', FORM, { unpack: (f) => ({ ...FORM, ...f }) }); const setForm = useCallback((p) => setFormState((f) => ({ ...f, ...p })), []);
  const [panes, setPanes] = useKept('panes', () => ['ltxref', 'ltx', 'klite', 'kpro'].map(blankPane), KEEP_PANES); const panesRef = useRef(panes); panesRef.current = panes;
  const patch = useCallback((i, p) => setPanes((a) => a.map((x, k) => (k === i ? { ...x, ...p } : x))), []);
  const [layout, setLayout] = useKept('layout', 'grid'); const [order, setOrder] = useKept('order', [0, 1, 2, 3]);
  const [images, setImages] = useState([]); const [pickId, setPickId] = useKept('pickId', null); const [still, setStill] = useState(null);
  const [blind, setBlind] = useKept('blind', false); const [judging, setJudging] = useKept('judging', false); const [solo, setSolo] = useState(null); const [volume, setVolume] = useKept('volume', 0.9);
  const [view, setView] = useState({ z: 1, x: 0, y: 0 }); const [trUi, tr] = useTransport();
  const [takes, setTakes] = useState([]); const [votes, setVotes] = useState(loadVotes); const [custom, setCustomState] = useState(loadCustom);
  const [auth, setAuth] = useState(null); const [quota, setQuota] = useState(null); const [notice, setNotice] = useState(''); const [rewriting, setRewriting] = useState(false); const [undo, setUndo] = useKept('undo', null); const [labStage, setLabStage] = useState(''); const [sheet, setSheet] = useState(null); const [tab, setTab] = useKept('tab', 'Brief'); const [page, setPage] = useKept('page', 'picture');
  const [rig, setRigState] = useState(loadRig); const setRig = useCallback((p) => setRigState((r) => { const n = typeof p === 'function' ? p(r) : { ...r, ...p }; saveRig(n); return n; }), []);
  const [dir, setDirState] = useState(() => { const d = { bible: LULU, lens: 'brutalist', scale: 'full', on: true, versions: [], at: 0, stage: '' }; try { return { ...d, ...JSON.parse(localStorage.getItem('kizzy.dir') || '{}'), stage: '' }; } catch { return d; } }); const setDir = useCallback((p) => setDirState((d) => ({ ...d, ...p })), []);
  useEffect(() => { try { localStorage.setItem('kizzy.dir', JSON.stringify({ ...dir, versions: dir.versions.slice(-12), at: Math.min(dir.at, 11) })); } catch { /* storage off */ } }, [dir]);
  const [lib, setLib] = useState(loadLib); const [silent, setSilent] = useKept('silent', false); const [engine, setEngineState] = useState(loadEngine); const [chat, setChat] = useKept('chat', []); const [thinking, setThinking] = useState(false); const [reel, setReel] = useKept('reel', []); const [reelStage, setReelStage] = useState('');
  const kills = useRef({}); const runId = useRef(0); const box = useRef(null); const [size, setSize] = useState({ w: 0, h: 0 }); const flow = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState([]);

  const registry = useMemo(() => ({ ...MODELS, ...Object.fromEntries(lib.map((h) => [h.key, hubModel(h)])), ...(custom ? { custom: customModel(custom) } : {}) }), [custom, lib]);
  const modelOf = useCallback((k) => registry[k] || MODELS.ltx, [registry]);
  const rawIdea = useMemo(() => compile({ ...form, natural: false }), [form]); const version = dir.versions[dir.at]; const stale = !!version && version.full !== rawIdea; const directed = dir.on && !stale ? version : null; const finalPrompt = useMemo(() => (directed && form.prompt.trim() ? directed.prompt : compile(form)), [form, directed]); const hasImage = !!pickId; const ratio = ASPECTS[form.aspect];
  const active = useMemo(() => order.slice(0, COUNT[layout]), [order, layout]);
  const input = { prompt: finalPrompt, image: null, ratio, quality: form.quality, duration: form.duration, seed: form.seed, negative: form.negative };
  const needStill = !hasImage && (form.still === 'all' || active.some((i) => modelOf(panes[i].model).image === 'required'));
  const estimate = active.reduce((s, i) => s + modelOf(panes[i].model).gpu(input), needStill ? STILL.gpu : 0);
  const anyBusy = panes.some((p) => p.status === 'busy');

  /* ---------- account ---------- */
  const refreshQuota = useCallback(async (t) => { try { setQuota(await readQuota(t)); } catch { setQuota(null); } }, []);
  const accept = useCallback((a) => { setAuth(a); try { localStorage.setItem('dailies.auth', JSON.stringify(a)); } catch { /* storage off */ } refreshQuota(a.token); }, [refreshQuota]);
  useEffect(() => { (async () => {
    try { const s = JSON.parse(localStorage.getItem('dailies.auth') || sessionStorage.getItem('dailies.auth')); if (s && (!s.exp || s.exp > Date.now())) { setAuth(s); refreshQuota(s.token); return; } } catch { /* none */ }
    try { const r = await oauthHandleRedirectIfPresent(); if (r) { accept({ token: r.accessToken, name: r.userInfo?.preferred_username || r.userInfo?.name, exp: +new Date(r.accessTokenExpiresAt) }); window.history.replaceState({}, '', window.location.pathname); } } catch (e) { setNotice(`Sign-in didn't finish: ${e.message}`); }
  })(); }, [accept, refreshQuota]);
  const signIn = async () => { const w = window.self !== window.top ? window.open('', '_blank') : null; try { const url = await oauthLoginUrl({ scopes: window.huggingface?.variables?.OAUTH_SCOPES }); if (w) w.location = url; else window.location.href = url; } catch (e) { w?.close(); setNotice(`Sign-in isn't available here: ${e.message}`); } };
  const signOut = () => { setAuth(null); setQuota(null); try { localStorage.removeItem('dailies.auth'); sessionStorage.removeItem('dailies.auth'); } catch { /* storage off */ } };

  /* ---------- images ---------- */
  const addImages = useCallback(async (files) => { const list = files.map((f) => ({ id: `${Date.now()}-${Math.random()}`, name: f.name || 'Image', blob: f, url: URL.createObjectURL(f) })); if (!list.length) return; setImages((a) => [...a, ...list]); setPickId(list[0].id); keep(list); }, []);
  // Added images are remembered in this browser, so they're there next time.
  useEffect(() => { (async () => { try { const c = await caches.open('dailies-images'); const got = await Promise.all((await c.keys()).map(async (k) => { const b = await (await c.match(k)).blob(); const [id, name] = decodeURIComponent(new URL(k.url).pathname.split('/').pop()).split('|'); return { id, name, blob: b, url: URL.createObjectURL(b) }; })); if (got.length) { setImages((a) => (a.length ? a : got)); const chose = 'pickId' in kept; setPickId((x) => (got.some((g) => g.id === x) || (chose && x === null) ? x : got[0].id)); } } catch { /* storage off */ } })(); }, []);
  const cacheKey = (im) => `./img/${encodeURIComponent(`${im.id}|${im.name}`)}`;
  useEffect(() => { const onPaste = (e) => { const fs = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/')); if (fs.length) { e.preventDefault(); addImages(fs); setNotice('Photo pasted and selected as the reference.'); } }; window.addEventListener('paste', onPaste); return () => window.removeEventListener('paste', onPaste); }, [addImages]);
  const keep = async (list) => { try { const c = await caches.open('dailies-images'); for (const im of list) await c.put(cacheKey(im), new Response(im.blob)); } catch { /* storage off */ } };
  useEffect(() => { let dead = false; const im = images.find((x) => x.id === pickId); if (!im) { setStill((s) => (s?.made ? s : null)); return undefined; } toJpeg(im.blob, ratio).then((b) => { if (!dead) setStill({ blob: b, url: URL.createObjectURL(b) }); }).catch(() => setNotice("That image couldn't be read. Try a JPG or PNG.")); return () => { dead = true; }; }, [images, pickId, ratio]);
  const lab = async (kind, text) => {
    const cur = images.find((x) => x.id === pickId) || images[0]; if (!cur) { setNotice('Add an image first.'); return; }
    const refs = kind === 'stairs' ? [cur, ...images.filter((x) => !/^lab-|^Frame/.test(x.id + x.name) && x.id !== cur.id)].slice(0, 3) : [cur]; setLabStage('Starting'); setNotice('');
    try {
      const blob = await editStill({ prompt: kind === 'custom' ? text : LAB[kind], blobs: await Promise.all(refs.map((r) => toJpeg(r.blob, null, 1536))), seed: form.seed, aspect: kind === 'stairs' ? form.aspect : 'Auto', token: auth?.token, onStage: (s) => setLabStage(s.stage) });
      const im = { id: `lab-${Date.now()}`, name: kind === 'stairs' ? 'Mid-staircase frame' : kind === 'skin' ? `${cur.name}, natural skin` : 'Edited still', blob, url: URL.createObjectURL(blob) };
      setImages((a) => [...a, im]); setPickId(im.id); keep([im]); setNotice(`${im.name} added and set as the start image.`); if (auth) refreshQuota(auth.token);
    } catch (e) { const x = explain(e); setNotice(`${x.text} ${x.hint}`); }
    setLabStage('');
  };
  /* ---------- director ---------- */
  const people = () => images.filter((x) => !/^lab-/.test(x.id)).slice(0, 4);
  const readLulu = async () => { setDir({ stage: 'Studying your pictures' }); let b = null; try { b = await readImages(people().map((x) => x.blob), dir.bible.facts, auth?.token); setDir({ bible: b, lens: b.lens }); setNotice('Lulu’s details were updated from your pictures.'); } catch (e) { setNotice(`Kept the current details. ${e.message}`); } setDir({ stage: '' }); return b; };
  const directShot = async (ch) => {
    const idea = compile({ ...form, natural: false }); if (!idea) return; setNotice(''); let bible = dir.bible; let lens = dir.lens; const canSee = true;
    if (bible.source === 'built in' && canSee && people().length) { const b = await readLulu(); if (b) { bible = b; lens = b.lens; } }
    const scale = framing(idea) || dir.scale; setDir({ scale, stage: ch ? 'Rethinking the shot' : 'Directing the shot' });
    try {
      const v = await direct({ idea, bible, images: people().map((x) => x.blob), opts: { lens, scale, seconds: form.duration }, token: auth?.token, prev: ch ? dir.versions[dir.at] : null, ch }); v.idea = form.prompt.trim(); v.full = idea;
      setDirState((d) => { const versions = [...d.versions, v].slice(-12); return { ...d, versions, at: versions.length - 1, on: true, stage: '' }; });
      const best = people().find((x, i) => (bible.views?.[i] || viewOf(x)) === v.plan.view); const cur = images.find((x) => x.id === pickId);
      if (v.plan.view === 'back' && best && cur && !/^lab-/.test(cur.id) && viewOf(cur) !== 'back') { setPickId(best.id); setNotice('Start image switched to her back view, because she walks away in this shot.'); }
    } catch (e) { setNotice(e.message); setDir({ stage: '' }); }
  };
  const buildSheet = async () => { setLabStage('Starting'); setNotice(''); try { const blob = await editStill({ prompt: SHEET(dir.bible), blobs: await Promise.all(people().slice(0, 3).map((x) => toJpeg(x.blob, null, 1536))), seed: form.seed, aspect: '3:2', token: auth?.token, onStage: (s) => setLabStage(s.stage) }); setSheet({ blob, url: URL.createObjectURL(blob) }); try { (await caches.open('kizzy-sheet')).put('./sheet', new Response(blob)); } catch { /* storage off */ } setNotice('Reference sheet built. Check that all three views show the same dress.'); } catch (e) { const x = explain(e); setNotice(`${x.text} ${x.hint}`); } setLabStage(''); };
  useEffect(() => { (async () => { try { const r = await (await caches.open('kizzy-sheet')).match('./sheet'); if (r) { const b = await r.blob(); setSheet({ blob: b, url: URL.createObjectURL(b) }); } } catch { /* storage off */ } })(); }, []);
  const dropImage = (id) => { const im = images.find((x) => x.id === id); caches.open('dailies-images').then((c) => c.delete(cacheKey(im))).catch(() => {}); setImages((a) => a.filter((x) => x.id !== id)); if (pickId === id) setPickId(null); };

  /* ---------- running ---------- */
  const finish = useCallback(async (i, blob, ref, extra) => {
    const url = URL.createObjectURL(blob); tr.state.want = true; patch(i, { status: 'done', url, blob, error: null, frac: null, m: null, wave: null, ...extra });
    waveform(blob).then((wave) => patch(i, { wave })); measure(url, ref).then((m) => patch(i, { m })).catch(() => {});
  }, [patch, tr]);

  const exec = useCallback(async (i, inp, id) => {
    const key = panesRef.current[i].model; const mod = modelOf(key); const t0 = Date.now();
    patch(i, { status: 'busy', t0, stage: 'Starting', frac: null, error: null, url: null, blob: null, win: false, scores: {}, imported: null, m: null, wave: null, seconds: null });
    let killed = false; const cut = new Promise((_, j) => { kills.current[i] = () => { killed = true; j(new Error('Cancelled')); }; });
    try {
      let kill = null; const own = kills.current[i]; kills.current[i] = () => { kill?.(); own(); };
      const work = (async () => {
        let image = mod.image === 'never' ? null : inp.image;
        if (!image && inp.getStill && (mod.image === 'required' || (inp.stillAll && mod.image === 'optional'))) { patch(i, { stage: 'Qwen is painting the first frame' }); image = await inp.getStill(); }
        let ref = null; if (mod.refs) { ref = inp.sheet; if (!ref) throw new Error('Add at least one picture of her first.'); }
        if (mod.image === 'required' && !image) throw new Error('This model needs a start image.');
        const token = mod.own ? null : auth?.token;
        const r = await call({ space: mod.space, api: mod.api, data: mod.data({ ...inp, image, sheet: ref }), token, fileRe: /mp4|webm|mov|video/i, onStage: (s) => !killed && patch(i, s), register: (k) => { kill = k; } });
        return { blob: r.blob, image };
      })();
      const { blob, image } = await Promise.race([work, cut]); const seconds = (Date.now() - t0) / 1000;
      await finish(i, blob, image, { seconds });
      return { model: key, name: mod.name, blob, seconds };
    } catch (e) { patch(i, { status: 'error', error: explain(e), frac: null }); return null; }
  }, [auth, finish, modelOf, patch]);

  const buildInput = useCallback(async () => {
    const base = { prompt: finalPrompt, image: null, ratio, quality: form.quality, duration: form.duration, seed: form.seed, negative: directed?.negative || form.negative, identity: `${dir.bible.facts}. ${dir.bible.face}. ${dir.bible.hair}. ${dir.bible.body}. Front: ${dir.bible.front}. Side: ${dir.bible.side}. Back: ${dir.bible.back}. ${dir.bible.extras}.`, stillAll: form.still === 'all' };
    base.sheet = sheet ? sheet.blob : images.length ? await contact(images.filter((x) => !/^lab-/.test(x.id)).slice(0, 3).map((x) => x.blob)) : null;
    if (hasImage) { const im = images.find((x) => x.id === pickId); const bm = await createImageBitmap(im.blob); base.ratio = bm.width / bm.height; base.image = await toJpeg(im.blob, null); return base; }
    let p; base.getStill = () => { p ||= makeStill({ prompt: `${finalPrompt} Photorealistic film still, the first frame of the shot.`, seed: form.seed, aspect: form.aspect, painter: form.painter, token: auth?.token, onStage: () => {} }).then((b) => { setStill({ blob: b, url: URL.createObjectURL(b), made: true }); return b; }); return p; };
    return base;
  }, [auth, finalPrompt, form, hasImage, images, pickId, ratio, sheet, directed, dir.bible]);

  const record = useCallback(async (done, id, prompt) => { const ok = done.filter(Boolean); if (!ok.length) return; await putTake({ id, prompt, seed: form.seed, aspect: form.aspect, panes: ok }); setTakes(await allTakes()); }, [form.aspect, form.seed]);
  const runAll = useCallback(async () => {
    if (!finalPrompt || panesRef.current.some((p) => p.status === 'busy')) return;
    if (!hasImage) { setNotice('Reference photo required: pick or add her photo under Add first. Nothing was rendered.'); return; }
    setNotice(''); tr.pause(); tr.seek(0); if (!hasImage) setStill(null);
    const id = Date.now(); runId.current = id; const list = blind ? [...active].sort(() => Math.random() - 0.5) : active; if (blind) setOrder([...list, ...order.filter((x) => !list.includes(x))]);
    const inp = await buildInput(); let done = [];
    if (form.mode === 'queue') { list.forEach((i) => patch(i, { status: 'busy', t0: Date.now(), stage: 'Waiting for its turn', frac: null, error: null, url: null, imported: null })); for (const i of list) { if (runId.current !== id) { patch(i, { status: 'idle' }); continue; } done.push(await exec(i, inp, id)); } }
    else done = await Promise.all(list.map((i) => exec(i, inp, id)));
    await record(done, id, finalPrompt); if (auth) refreshQuota(auth.token); 
  }, [active, auth, blind, buildInput, exec, finalPrompt, form.mode, hasImage, order, patch, record, refreshQuota, tr]);
  // Chain preset: one shared first frame (look) -> LTX-2.5 (motion + sound) + LTX-2.5 References (identity) + Wan 2.2 (control, takes the Avoid list).
  const [chainGo, setChainGo] = useState(0);
  const runChain = () => {
    if (anyBusy) return; if (!hasImage) { setNotice('Reference photo required: pick or add her photo under Add first. Nothing was rendered.'); return; } setBlind(false); setOrder([0, 1, 2, 3]); setLayout('abc');
    setPanes((a) => a.map((p, k) => (k < 3 ? blankPane(['ltx', 'ltxref', 'wan'][k]) : p)));
    setForm({ still: 'all', natural: true }); setChainGo(Date.now());
    setNotice(hasImage ? 'Chain: your start image is the look; LTX adds motion and sound, References holds her face, Wan retakes with the Avoid list.' : 'Chain: Qwen paints one first frame for all three, then LTX adds motion and sound, References holds her face, Wan retakes with the Avoid list.');
  };
  useEffect(() => { if (chainGo) { setChainGo(0); runAll(); } }, [chainGo, runAll]);
  const runOne = useCallback(async (i) => { if (!finalPrompt) { setNotice('Write a prompt first.'); return; } if (!hasImage) { setNotice('Reference photo required: pick or add her photo under Add first. Nothing was rendered.'); return; } const id = Date.now(); const r = await exec(i, await buildInput(), id); await record([r], id, finalPrompt); if (auth) refreshQuota(auth.token); }, [auth, buildInput, exec, finalPrompt, hasImage, record, refreshQuota]);
  const clearAll = () => { runId.current = 0; panesRef.current.forEach((p, i) => p.status === 'busy' && kills.current[i]?.()); tr.pause(); tr.seek(0); setPanes((a) => a.map((p) => blankPane(p.model))); setStill(null); setPickId(null); caches.open('dailies-images').then((c) => c.keys().then((ks) => ks.forEach((k) => c.delete(k)))).catch(() => {}); setImages([]); setNotice('Cleared. Add a new reference photo to start again.'); };
  const cancel = (i) => kills.current[i]?.(); const cancelAll = () => { runId.current = 0; panes.forEach((p, i) => p.status === 'busy' && cancel(i)); };

  const importClip = async (i, f) => { patch(i, { imported: f.name.replace(/\.\w+$/, ''), seconds: null, win: false, scores: {} }); await finish(i, f, null, {}); };
  const openTake = (t) => { t.panes.forEach((q, i) => i < 4 && finish(i, q.blob, null, {})); setPanes((a) => a.map((x, i) => (t.panes[i] ? { ...blankPane(registry[t.panes[i].model] ? t.panes[i].model : 'ltx'), status: 'done', blob: t.panes[i].blob, url: URL.createObjectURL(t.panes[i].blob), seconds: t.panes[i].seconds } : blankPane(x.model)))); setOrder([0, 1, 2, 3]); setBlind(false); setForm({ prompt: t.prompt, shot: {}, seed: t.seed, aspect: t.aspect }); };
  useEffect(() => { allTakes().then(setTakes); }, []);

  /* ---------- judging ---------- */
  const pick = (i) => {
    setPanes((a) => a.map((p, k) => ({ ...p, win: k === i })));
    const shown = active.filter((k) => panes[k].url); const v = { id: Date.now(), blind, prompt: finalPrompt, panes: shown.map((k) => ({ name: panes[k].imported || modelOf(panes[k].model).name, win: k === i, scores: panes[k].scores, seconds: panes[k].seconds })) };
    const next = [...votes, v]; setVotes(next); saveVotes(next); if (blind) { setBlind(false); setNotice(`Take ${LETTERS[order.indexOf(i)]} was ${panes[i].imported || modelOf(panes[i].model).name}.`); }
  };
  const toggleBlind = () => { if (!blind) { const n = COUNT[layout]; const head = order.slice(0, n).sort(() => Math.random() - 0.5); setOrder([...head, ...order.slice(n)]); setJudging(true); setSolo(null); setNotice(''); } setBlind(!blind); };
  const exportVotes = () => { const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`; const rows = [['time', 'prompt', 'blind', 'model', 'winner', 'wait_seconds', ...CRITERIA].map(q).join(',')]; votes.forEach((v) => v.panes.forEach((p) => rows.push([new Date(v.id).toISOString(), v.prompt, v.blind, p.name, p.win, p.seconds && Math.round(p.seconds), ...CRITERIA.map((c) => p.scores?.[c] || '')].map(q).join(',')))); save(new Blob([rows.join('\n')], { type: 'text/csv' }), 'kizzy-set-scores.csv'); };

  /* ---------- frames ---------- */
  const useFrame = (i) => { const v = tr.els.get(`p${i}`); if (!v) return; tr.pause(); const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0); c.toBlob((b) => { b.name = 'frame'; addImages([new File([b], `Frame ${tc(tr.state.t)}`, { type: 'image/png' })]); setNotice('Frame added as the start image. Write what happens next.'); }, 'image/png'); };
  const contactSheet = () => {
    const show = active.filter((i) => tr.els.get(`p${i}`)); if (!show.length) { setNotice('The contact sheet needs clips in the grid, A/B or board view.'); return; }
    const w = 960; const vs = show.map((i) => tr.els.get(`p${i}`)); const h = Math.max(...vs.map((v) => Math.round((w * v.videoHeight) / v.videoWidth))); const cols = show.length > 1 ? 2 : 1; const rows = Math.ceil(show.length / cols);
    const c = document.createElement('canvas'); c.width = cols * w; c.height = rows * (h + 56); const g = c.getContext('2d'); g.fillStyle = '#0d0617'; g.fillRect(0, 0, c.width, c.height); g.font = '600 26px "Archivo Variable", sans-serif'; g.textBaseline = 'middle';
    show.forEach((i, k) => { const x = (k % cols) * w; const y = Math.floor(k / cols) * (h + 56); const hh = (w * vs[k].videoHeight) / vs[k].videoWidth; g.drawImage(vs[k], x, y + (h - hh) / 2, w, hh); g.fillStyle = '#f2f2f2'; g.fillText(`${LETTERS[order.indexOf(i)]}  ${blind ? '' : panes[i].imported || modelOf(panes[i].model).name}  ${tc(tr.state.t)}`, x + 16, y + h + 28); });
    c.toBlob((b) => save(b, 'kizzy-set-contact-sheet.png'));
  };
  const rewrite = async () => { setRewriting(true); setNotice(''); try { const im = images.find((x) => x.id === pickId); const r = await qwenRewrite(compile({ ...form, natural: false }), im ? await toJpeg(im.blob, ratio, 768) : null, auth?.token); setUndo({ prompt: form.prompt, shot: form.shot }); setForm({ prompt: r.text, shot: {} }); setNotice(`Rewritten by ${r.model.split('/').pop()}.`); } catch (e) { setNotice(e.message); } setRewriting(false); };

  /* ---------- chat, library, stitch ---------- */
  const askChat = async (q, rig) => {
    const say = (m) => setChat((c) => [...c, m]); say({ role: 'user', text: q });
    if (/perform|predict|per hour|how (many|fast|long)|speed|dell/i.test(q)) { say({ role: 'bot', table: true }); if (/^Predict performance/.test(q)) return; }
    if (/realis/i.test(q)) { say({ role: 'bot', realism: true }); if (/^Settings for max/.test(q)) return; }
    const mods = [...new Set(panes.map((p) => p.model))].map(modelOf);
    const facts = mods.map((m) => { const r = predict(m.name, rig, m.size); return `${m.name} (${m.params}, ${m.sound ? 'sound' : 'silent'}, image ${m.image}): ${r.fit}. ${r.why}.${r.draft ? ` 5s draft ${mins(r.draft)}, ${perHour(r.draft)} per hour; max realism ${mins(r.real)}, ${perHour(r.real)} per hour. 10s doubles and 20s quadruples the time.` : ''}`; }).join('\n');
    const sys = `You advise one filmmaker inside a video model comparison app. They only want models that make video WITH sound, from text, an image, or stitched clips, and they want maximum realism with natural matte skin. Their machine: ${DELL}\nPredictions for ${RIGS[rig].name} (estimates, may be off by 2x or more):\n${facts}\nRealism settings: ${REALISM.join(' ')}\nIn this app models run on Hugging Face's shared GPUs (40 free minutes a day on Pro), not on the Dell. MiniMax H3 and its derivatives are not licensed in the US.\nCurrent settings: ${form.quality}, ${form.duration}s, ${form.aspect}. Prompt: ${form.prompt}\nAnswer in under 130 words of plain text without markdown. Say when something is an estimate. If you don't know a fact about a model, say so.`;
    setThinking(true); try { const hist = chat.filter((m) => m.text).slice(-6).map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text })); say({ role: 'bot', text: await chatQwen([{ role: 'system', content: sys }, ...hist, { role: 'user', content: q }], auth?.token) }); } catch (e) { say({ role: 'bot', text: e.message }); } setThinking(false);
  };
  const addToLib = (h) => { const l = [...lib.filter((x) => x.key !== h.key), h]; setLib(l); saveLib(l); };
  const dropFromLib = (k) => { const l = lib.filter((x) => x.key !== k); setLib(l); saveLib(l); setPanes((a) => a.map((p) => (p.model === k ? blankPane('ltx') : p))); };
  const makeReel = async () => { setReelStage('Starting'); try { const b = await stitch(reel.map((r) => r.blob), setReelStage); save(b, `kizzy-set-stitched.${/mp4/.test(b.type) ? 'mp4' : 'webm'}`); } catch (e) { setNotice(`Stitching failed: ${e.message}`); } setReelStage(''); };

  /* ---------- canvas ---------- */
  useEffect(() => { const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(box.current); return () => o.disconnect(); }, []);
  useEffect(() => {
    if (!size.w) return; setNodes(place(layout, size.w, size.h, order));
    if (layout === 'board') [80, 350].forEach((d) => setTimeout(() => flow.fitView({ padding: 0.06 }), d)); else flow.setViewport({ x: 0, y: 0, zoom: 1 });
  }, [layout, size, order, flow, setNodes]);
  useEffect(() => { const t = setTimeout(() => tr.ready(), 120); return () => clearTimeout(t); }, [layout, tr]);
  const edges = layout === 'board' ? order.map((i) => ({ id: `e${i}`, source: 'brief', target: `n${i}`, animated: panes[i].status === 'busy', className: panes[i].status })) : [];

  useEffect(() => {
    const f = (e) => {
      if (page !== 'picture' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return; const k = e.key;
      if (k === ' ') { if (e.target.tagName === 'BUTTON') return; e.preventDefault(); tr.toggle(); } else if (k === 'ArrowRight') tr.step(1); else if (k === 'ArrowLeft') tr.step(-1);
      else if (/^[1-4]$/.test(k)) { const id = `p${order[+k - 1]}`; setSolo((s) => (s === id ? null : id)); } else if (k === '0') setView({ z: 1, x: 0, y: 0 });
      else if (k === 'v') setLayout((l) => LAYOUTS[(LAYOUTS.findIndex((x) => x[0] === l) + 1) % LAYOUTS.length][0]); else if (k === 'b') toggleBlind(); else if (k === 'j') setJudging((j) => !j);
    };
    window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f);
  });

  const holla = useHolla({ auth, smart: !!auth || engine.kind !== 'hf', setNotice, panes, order, modelOf, importClip, images, pickId, signIn, addImages, takes, reloadTakes: async () => setTakes(await allTakes()) });
  const ready = panes.some((p) => p.url);
  // The browser asks before leaving only while something is still being made.
  const making = anyBusy || !!labStage || !!dir.stage || rewriting || !!reelStage || thinking || !!holla.stage || holla.thinking || holla.bench.some((r) => r.stage);
  useEffect(() => { if (!making) return undefined; const f = (e) => { e.preventDefault(); e.returnValue = ''; }; window.addEventListener('beforeunload', f); return () => window.removeEventListener('beforeunload', f); }, [making]);
  useEffect(() => { const f = () => setNotice("This browser is out of storage, so new work can't be kept through a refresh. Download your clips, or delete old takes."); window.addEventListener('kizzy-unsaved', f); return () => window.removeEventListener('kizzy-unsaved', f); }, []);
  const ctx = {
    form, setForm, panes, modelOf, modelKeys: Object.keys(registry).filter((k) => silent || registry[k].sound), silent, setSilent, engine, setEngine: (e) => { saveEngine(e); setEngineState({ kind: e.kind, url: e.url }); }, addToLib, dropFromLib, chat, clearChat: () => setChat([]), askChat, thinking, reel, reelStage, makeReel, addReel: (i) => { setReel((r) => [...r, { id: Date.now(), blob: panes[i].blob, name: panes[i].imported || `${modelOf(panes[i].model).name}, take ${LETTERS[order.indexOf(i)]}` }]); setNotice('Added to stitch. Open the Takes tab to join clips.'); }, dropReel: (id) => setReel((r) => r.filter((x) => x.id !== id)), moveReel: (i) => setReel((r) => { const c = [...r]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; return c; }), setModel: (i, model) => patch(i, { ...blankPane(model), url: null, blob: null, error: null, imported: null, m: null, wave: null, seconds: null, win: false }),
    order, active, layout, blind, judging, solo, setSolo, volume, view, setView, tr, trUi, still, hasImage, images, pickId, pickImage: setPickId, addImages, dropImage, finalPrompt, estimate, lab, labStage, tab, setTab, page, setPage: (p) => { if (p !== 'picture') tr.pause(); setPage(p); }, holla, dir, setDir, stale, directed, directShot, readLulu, sheet, buildSheet, editVersion: (t) => setDirState((d) => ({ ...d, versions: d.versions.map((v, i) => (i === d.at ? { ...v, prompt: t, words: t.split(/\s+/).filter(Boolean).length } : v)) })), anyBusy, notice, quota, auth, signIn, signOut, useToken: (t) => accept({ token: t }), rig, setRig,
    custom, setCustom: (c) => { saveCustom(c); setCustomState(c); if (!c) setPanes((a) => a.map((p) => (p.model === 'custom' ? blankPane('ltx') : p))); },
    runAll, runOne, runChain, cancel, cancelAll, importClip, takes, openTake, removeTake: async (id) => { await delTake(id); setTakes(await allTakes()); }, votes, exportVotes, resetVotes: () => { setVotes([]); saveVotes([]); }, pick, score: (i, c, n) => patch(i, { scores: { ...panes[i].scores, [c]: n } }),
    useFrame, download: (i) => save(panes[i].blob, `${slug(blind ? `take-${LETTERS[order.indexOf(i)]}` : panes[i].imported || modelOf(panes[i].model).name)}.mp4`), fullscreen: (id) => tr.els.get(id)?.requestFullscreen?.(), clear: (i) => patch(i, { ...blankPane(panes[i].model), url: null, blob: null, error: null, imported: null, m: null, wave: null, seconds: null, win: false }),
    rewrite, rewriting, undo, undoRewrite: () => { setForm(undo); setUndo(null); },
  };
  const fixed = layout !== 'board';
  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        <header className="topnav">
          <div className="seg pages" role="group" aria-label="Page">
            <button aria-pressed={page === 'picture'} onClick={() => setPage('picture')}>Picture</button>
            <button aria-pressed={page === 'holla'} onClick={() => { tr.pause(); setPage('holla'); }}>HOLLA voice studio</button>
            <button aria-pressed={page === 'gpu'} onClick={() => { tr.pause(); setPage('gpu'); }}>GPU admin</button>
            <a className="pnav" href="https://huggingface.co/spaces/cum4sucker/pornflux-i2v-6e9et" target="_blank" rel="noreferrer" title="Open the Parlor suite">Parlor</a>
          </div>
        </header>
        <Panel />
        {page === 'holla' && <HollaStudio />}
        {page === 'gpu' && <GpuAdmin />}
        <main hidden={page !== 'picture'}>
          <div className="bar top">
            <div className="seg" role="group" aria-label="Layout">{LAYOUTS.map(([k, t]) => <button key={k} aria-pressed={layout === k} onClick={() => setLayout(k)}>{t}</button>)}</div>
            <span className="grow" />
            <button className="toggle" onClick={clearAll} title="Wipe all previews and the reference photo">Clear</button>
            <button className="toggle" aria-pressed={blind} onClick={toggleBlind}>Blind test</button>
            <button className="toggle" aria-pressed={judging} onClick={() => { setJudging(!judging); if (!judging && !ready) setNotice('Judge is on. Stars and a winner button appear under each clip once there is one.'); }}>Judge</button>
            <button className="toggle" onClick={contactSheet}>Contact sheet</button>
          </div>
          <div className={`canvas ${layout}`} ref={box}>
            <ReactFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} nodeTypes={nodeTypes} colorMode="dark" minZoom={0.2} maxZoom={fixed ? 1 : 2}
              panOnDrag={!fixed} zoomOnScroll={!fixed} zoomOnPinch={!fixed} zoomOnDoubleClick={false} panOnScroll={false} preventScrolling={!fixed} nodesConnectable={false} nodesFocusable={!fixed} disableKeyboardA11y deleteKeyCode={null} proOptions={{ hideAttribution: false }}>
              {!fixed && <Background gap={28} size={1.4} color="#3a2652" />}{!fixed && <Controls showInteractive={false} />}
            </ReactFlow>
          </div>
          <div className="bar bottom">
            <button className="play" disabled={!ready} onClick={() => tr.toggle()} aria-label={trUi.playing ? 'Pause all' : 'Play all'}>{trUi.playing ? 'Pause' : 'Play'}</button>
            <button className="ico" disabled={!ready} onClick={() => tr.step(-1)} aria-label="Back one frame">−1f</button><button className="ico" disabled={!ready} onClick={() => tr.step(1)} aria-label="Forward one frame">+1f</button>
            <span className="tc num">{tc(trUi.t)}<small> / {tc(trUi.dur)}</small></span>
            <input className="scrub" type="range" aria-label="Scrub all clips" min="0" max={trUi.dur || 1} step={1 / 24} value={Math.min(trUi.t, trUi.dur || 1)} onChange={(e) => { tr.pause(); tr.seek(+e.target.value); }} />
            <select aria-label="Speed" value={trUi.rate} onChange={(e) => tr.rate(+e.target.value)}>{[0.25, 0.5, 1, 1.5, 2].map((r) => <option key={r} value={r}>{r}x</option>)}</select>
            <button className="toggle" aria-pressed={trUi.loop} onClick={() => tr.loop()}>Loop</button>
            <label className="vol">Volume<input type="range" min="0" max="1" step=".05" value={volume} onChange={(e) => setVolume(+e.target.value)} /></label>
            <button className="toggle num" disabled={view.z === 1} onClick={() => setView({ z: 1, x: 0, y: 0 })}>{view.z === 1 ? 'Zoom 1x' : `Reset ${view.z.toFixed(1)}x`}</button>
          </div>
        </main>
      </div>
    </Ctx.Provider>
  );
}
export default function App() { return <ReactFlowProvider><Studio /></ReactFlowProvider>; }
