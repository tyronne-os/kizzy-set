import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from './ctx.js';
import { GRAPH, MODES, makeImpls } from './vanity/nodes.js';
import { runGraph, validate } from './vanity/graph.js';
import { allRuns, saveRun, dropRun, thumbOf } from './vanity/history.js';
import canvas from './vanity/canvas.jpg'; import cutout from './vanity/cutout.png';

const N = 260, G = 50, BX = 50, BY = 290, RX = 1060, RS = 3 * N + 2 * G;
const GOLD = 'linear-gradient(100deg,#7a5a12 0%,#f6d77a 18%,#fffbe6 32%,#d4a017 48%,#8a6410 62%,#f9e08f 78%,#fff6cf 88%,#b8860b 100%)';
const CHROME = 'linear-gradient(100deg,#9a9aa3 0%,#f4f4f7 18%,#c3c3ca 38%,#fafafc 55%,#a8a8b0 78%,#e6e6ea 100%)';
const COLS = ['#c9a5ff', '#a78bfa', '#e879f9', '#7dd3fc'];
const EDGE = { idle: ['#8d79b0', 0.35], active: ['#f6d77a', 1], done: ['#34d399', 0.9], skipped: ['#6b5a80', 0.25], blocked: ['#ef4444', 0.9], retry: ['#f6d77a', 1] };
const MONO = 'Geist Mono,ui-monospace,monospace';
const GOLDTXT = { background: 'linear-gradient(115deg,#7a5a12 0%,#f6d77a 18%,#fffbe6 30%,#d4a017 46%,#8a6410 60%,#f9e08f 76%,#fff6cf 86%,#b8860b 100%)', backgroundSize: '220% 100%', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', animation: 'kgold 4s linear infinite' };
const ids = Object.keys(GRAPH.nodes);
const small = ids.filter((i) => i !== 'render');
const nodeGeo = () => { const g = {}; small.forEach((i) => { const [c, r] = GRAPH.nodes[i].at; g[i] = { x: BX + c * (N + G), y: BY + r * (N + G), w: N }; }); g.render = { x: RX, y: BY, w: RS }; return g; };

export default function Vanity() {
  const a = useApp(); const wrap = useRef(null); const stage = useRef(null); const [s, setS] = useState(0.5);
  const [open, setOpen] = useState(false); const [form, setForm] = useState({ prompt: '', mode: 'standard', aspect: '2:3', project: 'Untitled', seed: 42 });
  const [img, setImg] = useState(null); const [imgUrl, setImgUrl] = useState('');
  const [nodes, setNodes] = useState({}); const [edges, setEdges] = useState({}); const [running, setRunning] = useState(false); const [outcome, setOutcome] = useState(null);
  const [final, setFinal] = useState(null); const [finalUrl, setFinalUrl] = useState(''); const [pick, setPick] = useState(null); const [trace, setTrace] = useState([]);
  const [runs, setRuns] = useState([]); const [thumbs, setThumbs] = useState({}); const [proj, setProj] = useState('All');
  const geo = useMemo(nodeGeo, []); const problems = useMemo(() => validate(GRAPH), []);
  const ctr = (k) => [geo[k].x + geo[k].w / 2, geo[k].y + geo[k].w / 2];

  useEffect(() => { const fit = () => { const el = wrap.current; const w = el?.clientWidth, h = el?.clientHeight; if (!w || !h) { requestAnimationFrame(fit); return; } setS(Math.max(0.1, Math.min(w / 2000, h / 1250))); }; fit(); const ro = new ResizeObserver(fit); wrap.current && ro.observe(wrap.current); return () => ro.disconnect(); }, []);
  const reload = useCallback(async () => { const r = await allRuns(); setRuns(r); const t = {}; r.forEach((x) => { if (x.thumb) t[x.id] = URL.createObjectURL(x.thumb); }); setThumbs((o) => { Object.values(o).forEach((u) => URL.revokeObjectURL(u)); return t; }); }, []);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => () => { imgUrl && URL.revokeObjectURL(imgUrl); }, [imgUrl]);
  useEffect(() => () => { finalUrl && URL.revokeObjectURL(finalUrl); }, [finalUrl]);
  const pickFile = (f) => { if (!f || !/^image\//.test(f.type)) return; if (imgUrl) URL.revokeObjectURL(imgUrl); setImg(f); setImgUrl(URL.createObjectURL(f)); };

  const start = async () => {
    setOpen(false); setRunning(true); setOutcome(null); setFinal(null); setPick(null); setTrace([]); if (finalUrl) { URL.revokeObjectURL(finalUrl); setFinalUrl(''); }
    setNodes({}); setEdges({});
    const job = { prompt: form.prompt, image: img, mode: form.mode, aspect: form.aspect, project: form.project || 'Untitled', seed: +form.seed || 42 };
    const hooks = { onNode: (id, v) => setNodes((o) => ({ ...o, [id]: { ...o[id], ...v } })), onEdge: (id, v) => setEdges((o) => ({ ...o, [id]: v })) };
    let r;
    try { r = await runGraph(GRAPH, makeImpls(), job, { token: a.auth?.token }, hooks, 1); } catch (e) { r = { ok: false, halted: { kind: 'error', node: 'graph', error: String(e.message || e) }, trace: [], ms: 0, loops: 0 }; }
    setTrace(r.trace); setOutcome(r); setRunning(false);
    if (r.result?.image) { setFinal(r.result); setFinalUrl(URL.createObjectURL(r.result.image)); }
    const thumb = r.result?.image ? await thumbOf(r.result.image) : null;
    await saveRun({ id: Date.now(), project: job.project, prompt: job.prompt, mode: job.mode, aspect: job.aspect, ok: r.ok, halted: r.halted, ms: r.ms, loops: r.loops, trace: JSON.parse(JSON.stringify(r.trace)), thumb, image: r.result?.image || null, verdict: r.result?.verdict || null, tier: r.result?.tier || null });
    reload();
  };
  const openRun = (x) => { setNodes({}); setEdges({}); setTrace(x.trace || []); setOutcome({ ok: x.ok, halted: x.halted, ms: x.ms, loops: x.loops }); if (finalUrl) URL.revokeObjectURL(finalUrl); setFinalUrl(x.image ? URL.createObjectURL(x.image) : ''); setFinal(x.image ? { image: x.image, verdict: x.verdict, tier: x.tier } : null); setPick(null); };

  const status = running ? 'LOOM · RUNNING' : outcome ? (outcome.ok ? 'LOOM · RENDER COMPLETE' : outcome.halted?.kind === 'blocked' ? 'LOOM · STOPPED AT A GATE' : 'LOOM · RUN FAILED') : 'LOOM · AWAITING INPUT';
  const edgePath = (e) => { const [x1, y1] = ctr(e.from), [x2, y2] = ctr(e.to); const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1; const k = e.retry ? 0.5 : 0.08; return { d: `M${x1} ${y1} Q${mx - dy * k} ${my + dx * k} ${x2} ${y2}`, lx: (x1 + x2) / 2 - dy * k / 2, ly: (y1 + y2) / 2 + dx * k / 2 }; };
  const [ix, iy] = ctr('ingest');
  const nodeBox = (id) => {
    const n = GRAPH.nodes[id]; const g = geo[id]; const big = !!n.big; const isIn = id === 'ingest'; const st = nodes[id]?.state || 'idle'; const info = nodes[id] || {};
    const frame = id === 'render' ? finalUrl : '';
    const ring = st === 'running' ? '#f6d77a' : st === 'error' || st === 'blocked' ? '#ef4444' : st === 'done' ? '#34d399' : st === 'skipped' ? '#6b5a80' : '#fff';
    const shadow = isIn ? 'inset 0 0 0 1px #fff3b0,0 0 50px rgba(255,200,70,.55),0 12px 28px rgba(0,0,0,.55)' : `inset 0 0 0 2px ${ring},0 0 ${big ? 70 : 26}px rgba(150,100,255,.35),0 12px 28px rgba(0,0,0,.55)`;
    return (
      <div key={id} style={{ position: 'absolute', left: g.x, top: g.y, width: g.w, height: g.w, opacity: st === 'skipped' ? 0.5 : 1, cursor: 'pointer' }} role="button" tabIndex={0} aria-label={`${n.label}. ${isIn ? 'Open to add a prompt or image.' : 'Show details.'}`}
        onClick={() => (isIn && !running ? setOpen(true) : setPick({ kind: 'node', id }))} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (isIn && !running ? setOpen(true) : setPick({ kind: 'node', id }))}>
        <div style={{ boxSizing: 'border-box', width: '100%', height: '100%', padding: big ? 14 : 10, borderRadius: big ? 26 : 14, display: 'flex', flexDirection: 'column', background: isIn ? GOLD : CHROME, backgroundSize: isIn ? '220% 100%' : 'auto', animation: isIn ? 'kgold 4s linear infinite' : 'none', boxShadow: shadow }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px 6px', color: '#2a2a30' }}><div style={{ fontSize: big ? 26 : 16, fontWeight: 700, whiteSpace: 'nowrap' }}>{n.label}</div><div style={{ fontFamily: MONO, fontSize: 11, whiteSpace: 'nowrap' }}>{isIn ? (running ? 'LIVE' : 'OPEN') : info.ms != null ? (info.ms >= 1000 ? `${(info.ms / 1000).toFixed(1)} s` : `${info.ms} ms`) : st === 'running' ? 'running' : st === 'skipped' ? 'skipped' : '—'}</div></div>
          <div style={{ position: 'relative', flex: 1, borderRadius: big ? 16 : 8, overflow: 'hidden', background: '#12061f', boxShadow: 'inset 0 0 0 1px rgba(0,0,0,.6)' }}>
            {isIn ? (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, background: 'radial-gradient(circle at 50% 40%,#3a2208,#0d0618 75%)' }}>
                {imgUrl && <img alt="Your image" src={imgUrl} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.35 }} />}
                <div style={{ position: 'relative', width: 74, height: 74, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><div style={{ position: 'absolute', inset: 0, borderRadius: 99, border: '2px solid #f6d77a', animation: running ? 'none' : 'kring 2s ease-out infinite' }} /><div style={{ fontSize: 54, fontWeight: 300, color: '#f6d77a', lineHeight: 1 }}>+</div></div>
                <div style={{ fontFamily: MONO, fontSize: 12, letterSpacing: '.16em', color: '#f6d77a', textAlign: 'center', position: 'relative' }}>{running ? 'RUNNING' : 'PROMPT / IMAGE'}</div>
              </div>
            ) : frame ? <img alt="The finished image" src={frame} style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#07030f' }} />
              : (<div style={{ position: 'absolute', inset: 0, padding: 12, fontFamily: MONO, fontSize: big ? 18 : 11.5, color: '#d9c8ff', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 6, background: st === 'running' ? 'linear-gradient(transparent,rgba(246,215,122,.12))' : 'none' }}>
                {st === 'running' && <div style={{ position: 'absolute', left: 0, right: 0, height: '40%', background: 'linear-gradient(transparent,rgba(255,255,255,.14),transparent)', animation: 'kscan 3s linear infinite' }} />}
                <div style={{ color: st === 'error' || st === 'blocked' ? '#f19a9a' : st === 'done' ? '#7be3b0' : '#bba9cc', position: 'relative' }}>{st === 'idle' ? 'waiting' : st}</div>
                {(info.note || info.error) && <div style={{ position: 'relative', color: '#fff', overflowWrap: 'anywhere' }}>{info.error || info.note}</div>}
              </div>)}
          </div>
          <div style={{ fontSize: 12, color: '#3b3b44', padding: '6px 4px 0' }}>{n.desc}</div>
        </div>
      </div>
    );
  };
  const projects = ['All', ...new Set(runs.map((r) => r.project))]; const shown = runs.filter((r) => proj === 'All' || r.project === proj);
  const tr = pick?.kind === 'node' ? trace.filter((t) => t.node === pick.id) : pick?.kind === 'edge' ? trace.filter((t) => t.node === GRAPH.edges.find((e) => e.id === pick.id)?.from) : [];
  const pe = pick?.kind === 'edge' ? GRAPH.edges.find((e) => e.id === pick.id) : null;
  const label = (id) => GRAPH.nodes[id]?.label || id;

  return (
    <div className="vanity" style={{ display: 'flex', flexDirection: 'column' }}>
      <style>{'@keyframes kgold{0%{background-position:0 0}100%{background-position:220% 0}}@keyframes kpulse{0%,100%{opacity:.55}50%{opacity:1}}@keyframes kring{0%{transform:scale(.9);opacity:.8}100%{transform:scale(1.35);opacity:0}}@keyframes kscan{0%{transform:translateY(-100%)}100%{transform:translateY(250%)}}@media(prefers-reduced-motion:reduce){.vanity *{animation:none!important}}'}</style>
      <div ref={wrap} style={{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden', background: `#07030f url(${canvas}) center/cover` }}>
        <div ref={stage} style={{ position: 'relative', width: 2000, height: 1250, transformOrigin: '0 0', transform: `scale(${s})` }}>
          <div style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(rgba(190,150,255,.18) 1px,transparent 1px)', backgroundSize: '32px 32px' }} />
          <div style={{ position: 'absolute', left: 32, top: 14, display: 'flex', alignItems: 'center', gap: 12, zIndex: 5 }}>
            <div style={{ fontWeight: 900, fontSize: 150, lineHeight: 1, letterSpacing: '-.04em', WebkitTextStroke: '1px rgba(255,236,170,.5)', filter: 'drop-shadow(0 0 18px rgba(255,200,70,.55)) drop-shadow(0 6px 10px rgba(0,0,0,.7))', ...GOLDTXT }}>K</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ whiteSpace: 'nowrap', fontSize: 52, fontWeight: 800, letterSpacing: '.14em', lineHeight: 1, background: 'linear-gradient(100deg,#8d8d96,#fff 25%,#b4b4bc 50%,#fff 75%,#9a9aa3)', backgroundSize: '200% 100%', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', animation: 'kgold 5s linear infinite' }}>HIGHCLERE LOOM</div>
              <div style={{ height: 2, width: '100%', background: 'linear-gradient(90deg,#f6d77a,rgba(246,215,122,0))' }} />
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontFamily: MONO, fontSize: 13, color: '#d9c8ff', whiteSpace: 'nowrap' }} aria-live="polite">{status}<div style={{ width: 9, height: 9, borderRadius: 99, background: running ? '#f6d77a' : '#34d399', animation: 'kpulse 1.6s infinite' }} /></div>
            </div>
            <img alt="" src={cutout} style={{ height: 150, width: 'auto', flexShrink: 0, marginLeft: -6, filter: 'drop-shadow(0 0 14px rgba(255,200,70,.35)) drop-shadow(0 8px 12px rgba(0,0,0,.6))' }} />
          </div>
          <svg width="2000" height="1250" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
            {GRAPH.edges.map((e, i) => { const es = edges[e.id]?.state || 'idle'; const [c, o] = EDGE[es]; const { d, lx, ly } = edgePath(e); const flow = es === 'active' || es === 'retry'; const on = pick?.kind === 'edge' && pick.id === e.id;
              return (<g key={e.id} opacity={o}>
                <path d={d} fill="none" stroke={c} strokeOpacity=".25" strokeWidth={on ? 11 : 7} style={{ filter: 'blur(4px)' }} />
                <path d={d} fill="none" stroke={c} strokeWidth={on ? 3 : 1.8} strokeDasharray={es === 'skipped' || e.retry ? '7 7' : undefined} />
                <path d={d} fill="none" stroke="transparent" strokeWidth="26" style={{ pointerEvents: 'stroke', cursor: 'pointer' }} onClick={() => setPick({ kind: 'edge', id: e.id })}><title>{`${label(e.from)} to ${label(e.to)}: ${e.label}`}</title></path>
                {flow && <><circle r="4" fill="#fff"><animateMotion dur="1.4s" repeatCount="indefinite" path={d} /></circle><circle r="3" fill={c}><animateMotion dur="1.4s" begin="-.7s" repeatCount="indefinite" path={d} /></circle></>}
                {(es === 'done' || es === 'retry') && <circle r="3" fill={COLS[i % 4]}><animateMotion dur={`${2.4 + (i % 4) * 0.5}s`} repeatCount="indefinite" path={d} /></circle>}
                <g transform={`translate(${lx} ${ly})`}><rect x="-52" y="-11" width="104" height="22" rx="11" fill="rgba(7,3,15,.82)" stroke={c} strokeOpacity=".6" /><text textAnchor="middle" y="4" fontFamily={MONO} fontSize="11.5" fill="#e9dcff">{e.label.length > 16 ? `${e.label.slice(0, 15)}…` : e.label}</text></g>
              </g>); })}
          </svg>
          {ids.map(nodeBox)}
          <div style={{ position: 'absolute', inset: 0, zIndex: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(5,2,12,.78)', backdropFilter: 'blur(6px)', transition: 'clip-path .7s cubic-bezier(.2,.8,.2,1)', clipPath: `circle(${open ? 2200 : 0}px at ${ix}px ${iy}px)`, pointerEvents: open ? 'auto' : 'none' }} role="dialog" aria-label="Ingestion" aria-hidden={!open}>
            <div style={{ width: 760, borderRadius: 26, padding: 14, background: 'linear-gradient(100deg,#8a6410,#f6d77a 20%,#fff6cf 38%,#d4a017 56%,#8a6410 74%,#f9e08f)', boxShadow: '0 0 90px rgba(255,200,70,.4),0 30px 80px rgba(0,0,0,.7)' }}>
              <div style={{ borderRadius: 16, background: '#0d0618', padding: 28, display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div style={{ fontSize: 22, fontWeight: 700, color: '#f6d77a', letterSpacing: '.06em' }}>INGESTION · PROMPT OR IMAGE</div><button onClick={() => setOpen(false)} aria-label="Close" style={{ background: 'none', border: 0, fontSize: 26, color: '#d9c8ff' }}>×</button></div>
                <textarea aria-label="Prompt" placeholder="Describe the image to make, or what to change in your photo…" value={form.prompt} onChange={(e) => setForm({ ...form, prompt: e.target.value })} style={{ height: 120, resize: 'none', borderRadius: 12, border: '1px solid rgba(246,215,122,.4)', background: '#160b2a', color: '#fff', padding: 14, font: "16px 'Geist',system-ui,sans-serif" }} />
                <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pickFile(e.dataTransfer.files[0]); }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, height: 96, borderRadius: 12, border: '1px dashed rgba(246,215,122,.6)', color: '#d9c8ff', cursor: 'pointer', fontSize: 15 }}>
                  {imgUrl ? <img alt="Your upload" src={imgUrl} style={{ height: 70, borderRadius: 6 }} /> : null}{img ? `Image: ${img.name}` : 'Drop or choose one image (optional). Staff names need their reference photo.'}<input type="file" accept="image/*" onChange={(e) => pickFile(e.target.files[0])} style={{ display: 'none' }} />
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 10, fontFamily: MONO, fontSize: 12, color: '#bba9cc' }}>
                  {[['Quality', 'mode', Object.entries(MODES)], ['Shape', 'aspect', [['2:3', 'Portrait 2:3'], ['1:1', 'Square'], ['3:2', 'Wide 3:2']]]].map(([t, k, opts]) => (<label key={k} style={{ display: 'grid', gap: 4 }}>{t}<select value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} style={{ background: '#160b2a', border: '1px solid #3a2652', borderRadius: 8, color: '#fff', padding: 6 }}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>))}
                  <label style={{ display: 'grid', gap: 4 }}>Project<input value={form.project} onChange={(e) => setForm({ ...form, project: e.target.value })} style={{ background: '#160b2a', border: '1px solid #3a2652', borderRadius: 8, color: '#fff', padding: 6 }} /></label>
                  <label style={{ display: 'grid', gap: 4 }}>Seed<input type="number" value={form.seed} onChange={(e) => setForm({ ...form, seed: e.target.value })} style={{ background: '#160b2a', border: '1px solid #3a2652', borderRadius: 8, color: '#fff', padding: 6 }} /></label>
                </div>
                <button onClick={start} disabled={running || (!form.prompt.trim() && !img)} style={{ padding: 16, borderRadius: 12, border: 0, fontWeight: 700, fontSize: 17, letterSpacing: '.14em', color: '#2a1a02', background: 'linear-gradient(100deg,#b8860b,#f6d77a 30%,#fff6cf 50%,#d4a017 75%,#b8860b)' }}>START LOOM</button>
                <div style={{ fontFamily: MONO, fontSize: 11.5, color: '#bba9cc' }}>{a.auth ? 'Signed in: runs use your Hugging Face quota.' : 'Not signed in: free shared GPU time, which can queue or run out. Sign in from the Picture page for your own quota.'}{problems.length ? ` Graph problems: ${problems.join('; ')}` : ''}</div>
              </div>
            </div>
          </div>
        </div>
        {pick && (
          <aside className="vside" aria-label="Details">
            <button className="text" onClick={() => setPick(null)} aria-label="Close details" style={{ float: 'right' }}>×</button>
            <h3>{pe ? `${label(pe.from)} → ${label(pe.to)}` : label(pick.id)}</h3>
            <p className="note">{pe ? `${pe.retry ? 'Feedback loop' : `Carries: ${pe.type}`}. State: ${edges[pe.id]?.state || 'idle'}.` : `${GRAPH.nodes[pick.id].desc}. State: ${nodes[pick.id]?.state || 'idle'}.`}</p>
            {pe && edges[pe.id]?.packet && <pre>{JSON.stringify(edges[pe.id].packet, (k, v) => (k === 'image' && v instanceof Blob ? `[image ${v.size} bytes]` : v), 1).slice(0, 1500)}</pre>}
            {tr.map((t, i) => (<div key={i} className="tr"><b>{label(t.node)}</b> · try {t.loop + 1} · {t.ms} ms{t.error ? <p style={{ color: '#f19a9a' }}>{t.error}</p> : null}{t.note ? <p>{t.note}</p> : null}<details><summary>What came in and out</summary><pre>{JSON.stringify({ in: t.in, out: t.out }, null, 1).slice(0, 1800)}</pre></details></div>))}
            {!tr.length && !pe && <p className="note">No run yet for this node.</p>}
          </aside>
        )}
        {outcome && !outcome.ok && (<div className="vbanner" role="alert">{outcome.halted?.kind === 'blocked' ? <><b>Stopped at {label(outcome.halted.node)}.</b> {outcome.halted.reasons?.join(' ')}</> : <><b>Failed at {label(outcome.halted?.node || 'graph')}.</b> {outcome.halted?.error}</>}</div>)}
        {outcome?.ok && final?.verdict && (<div className="vbanner ok">Inspector score {final.verdict.score}/100{outcome.loops ? ` after ${outcome.loops} retry` : ''}. Took {(outcome.ms / 1000).toFixed(1)} s.<a href={finalUrl} download={`loom-${Date.now()}.jpg`}>Save image</a></div>)}
      </div>
      <section className="vhist" aria-label="Project history">
        <div className="vhead"><b>Project history</b><div className="seg">{projects.map((p) => <button key={p} aria-pressed={proj === p} onClick={() => setProj(p)}>{p}</button>)}</div><span className="note">{runs.length} runs, saved in this browser only</span></div>
        <div className="vstrip">{shown.length ? shown.map((x) => (
          <div key={x.id} className={`vcard ${x.ok ? '' : 'bad'}`}><button onClick={() => openRun(x)} aria-label={`Open run: ${x.prompt.slice(0, 40)}`}>{thumbs[x.id] ? <img alt="" src={thumbs[x.id]} /> : <span className="vnone">{x.ok ? 'no image' : x.halted?.kind === 'blocked' ? 'blocked' : 'failed'}</span>}</button>
            <small>{new Date(x.id).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} · {MODES[x.mode]}{x.loops ? ' · retried' : ''}</small><small className="vp">{x.project}: {x.prompt || '(image only)'}</small>
            <button className="text" onClick={async () => { await dropRun(x.id); reload(); }} aria-label="Delete this run">Delete</button></div>)) : <p className="note">Nothing yet. Click the gold + above, write a prompt, and press Start Loom.</p>}</div>
      </section>
    </div>
  );
}
