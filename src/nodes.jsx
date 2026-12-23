import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Handle, Position } from '@xyflow/react';
import { useApp, LETTERS, fmt } from './ctx.js';
import { CRITERIA } from './db.js';

function Player({ id, url, poster }) {
  const { tr, solo, volume } = useApp(); const ref = useRef(null);
  useEffect(() => { tr.reg(id, ref.current); return () => tr.reg(id, null); }, [id, tr]);
  useEffect(() => { const v = ref.current; if (!v) return; v.muted = solo !== id; v.volume = volume; }, [solo, volume, id, url]);
  return <video ref={ref} src={url} poster={poster} playsInline preload="auto" muted onLoadedData={() => tr.ready()} />;
}

// Wheel zooms and drag pans; the same crop applies to every pane.
export function Loupe({ children, className = '' }) {
  const { view, setView } = useApp(); const box = useRef(null); const drag = useRef(null);
  useEffect(() => {
    const el = box.current; const f = (e) => {
      e.preventDefault(); const r = el.getBoundingClientRect(); const px = (e.clientX - r.left) / r.width; const py = (e.clientY - r.top) / r.height;
      setView((v) => { const z = Math.min(8, Math.max(1, v.z * Math.exp(-e.deltaY * 0.0016))); if (z === 1) return { z: 1, x: 0, y: 0 }; const k = z / v.z; const c = (n) => Math.min(0, Math.max(1 - z, n)); return { z, x: c(px - (px - v.x) * k), y: c(py - (py - v.y) * k) }; });
    };
    el.addEventListener('wheel', f, { passive: false }); return () => el.removeEventListener('wheel', f);
  }, [setView]);
  const down = (e) => { if (view.z > 1 && e.button === 0) { drag.current = { x: e.clientX, y: e.clientY, v: view }; e.currentTarget.setPointerCapture(e.pointerId); } };
  const move = (e) => { const d = drag.current; if (!d) return; const r = box.current.getBoundingClientRect(); const c = (n) => Math.min(0, Math.max(1 - d.v.z, n)); setView({ z: d.v.z, x: c(d.v.x + (e.clientX - d.x) / r.width), y: c(d.v.y + (e.clientY - d.y) / r.height) }); };
  return (
    <div ref={box} className={`loupe ${className}`} style={{ cursor: view.z > 1 ? 'grab' : 'default' }} onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onDoubleClick={() => setView({ z: 1, x: 0, y: 0 })}>
      <div className="zoomed" style={{ transform: `translate(${view.x * 100}%, ${view.y * 100}%) scale(${view.z})` }}>{children}</div>
    </div>
  );
}

function Wave({ data, id }) {
  const { trUi, tr } = useApp(); const v = tr.els.get(id); const d = v?.duration || 1; const n = data.length;
  return (
    <svg className="wave" viewBox={`0 0 ${n} 20`} preserveAspectRatio="none" aria-hidden="true">
      {data.map((p, i) => <rect key={i} x={i} width=".7" y={10 - p * 9.5} height={Math.max(0.6, p * 19)} className={i / n <= trUi.t / d ? 'on' : ''} />)}
    </svg>
  );
}

function Stars({ value, onChange, label }) {
  return <div className="stars" role="radiogroup" aria-label={label}>{[1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={value === n} aria-label={`${label} ${n} of 5`} className={n <= (value || 0) ? 'on' : ''} onClick={() => onChange(value === n ? 0 : n)} />)}</div>;
}

export function PaneNode({ data }) {
  const a = useApp(); const p = a.panes[data.pane]; const slot = LETTERS[data.slot]; const m = a.modelOf(p.model); const id = `p${data.pane}`;
  const file = useRef(null); const [over, setOver] = useState(false); const [, beat] = useState(0); const [tools, setTools] = useState(false); const menu = useRef(null);
  useEffect(() => { if (!tools) return undefined; const off = (e) => { if (e.key ? e.key === 'Escape' : !menu.current?.contains(e.target)) setTools(false); }; const t = setTimeout(() => { document.addEventListener('pointerdown', off, true); document.addEventListener('keydown', off); }); return () => { clearTimeout(t); document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', off); }; }, [tools]);
  const busy = p.status === 'busy';
  useEffect(() => { if (!busy) return undefined; const i = setInterval(() => beat((n) => n + 1), 500); return () => clearInterval(i); }, [busy]);
  const drop = useCallback((e) => { e.preventDefault(); setOver(false); const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('video/')); if (f) a.importClip(data.pane, f); }, [a, data.pane]);
  const hidden = a.blind; const title = p.imported ? p.imported : m.name; const wait = busy ? (Date.now() - p.t0) / 1000 : p.seconds;
  return (
    <section className={`pane ${p.status} ${over ? 'over' : ''} ${p.win ? 'win' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} aria-label={`Take ${slot}`}>
      <Handle type="target" position={Position.Left} />
      <header>
        <b className="slot">{slot}</b>
        {hidden ? <span className="name">Hidden until you pick a winner</span> : p.imported ? <span className="name">{title}</span> : (
          <select className="nodrag name" value={p.model} disabled={busy} onChange={(e) => a.setModel(data.pane, e.target.value)} aria-label={`Model for take ${slot}`}>
            {(a.modelKeys.includes(p.model) ? a.modelKeys : [p.model, ...a.modelKeys]).map((k) => <option key={k} value={k}>{a.modelOf(k).name}</option>)}
          </select>
        )}
        {!hidden && !p.imported && <span className="meta">{m.params}{m.sound ? '' : ', silent'}{m.refs ? ', knows her front, side and back' : a.hasImage && m.image === 'never' ? ', ignores the image' : ''}</span>}
        <span className="grow" />
        {wait > 0 && !hidden && <span className="meta num">{fmt(wait)}</span>}
        <button className="ico nodrag" onPointerDown={(e) => tools && e.stopPropagation()} onClick={(e) => { const c = e.currentTarget.closest('.canvas')?.getBoundingClientRect(); const b = e.currentTarget.getBoundingClientRect(); setTools(tools ? false : c && b.bottom + 270 > c.bottom ? 'up' : 'down'); }} aria-expanded={tools} aria-label={`Tools for take ${slot}`}>Tools</button>
        {tools && (
          <div ref={menu} className={`menu nodrag ${tools}`} onClick={() => setTools(false)}>
            <button disabled={busy} onClick={() => a.runOne(data.pane)}>{p.url || p.error ? 'Run this model again' : 'Run this model'}</button>
            <button disabled={!p.url} onClick={() => a.useFrame(data.pane)}>Use current frame as start image</button>
            <button disabled={!p.url} onClick={() => a.addReel(data.pane)}>Add to stitch</button>
            <button disabled={!p.url} onClick={() => a.download(data.pane)}>Download clip</button>
            <button disabled={!p.url} onClick={() => a.fullscreen(id)}>Full screen</button>
            <button onClick={() => file.current.click()}>Load a clip from this computer</button>
            <button disabled={!p.url && !p.error} onClick={() => a.clear(data.pane)}>Clear</button>
          </div>
        )}
        <input ref={file} type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files[0]; if (f) a.importClip(data.pane, f); e.target.value = ''; }} />
      </header>
      <div className="stage nodrag nopan nowheel">
        {p.url ? <Loupe><Player id={id} url={p.url} /></Loupe> : a.still && !p.error ? <img className="ghost" src={a.still.url} alt="" /> : null}
        {busy && (
          <div className="busy">
            <div className="bar"><i style={p.frac != null ? { transform: `scaleX(${p.frac})` } : undefined} className={p.frac == null ? 'idle' : ''} /></div>
            <span>{p.stage || 'Starting'}{p.frac != null ? ` ${Math.round(p.frac * 100)}%` : ''}</span>
            <button className="ghostbtn" onClick={() => a.cancel(data.pane)}>Cancel</button>
          </div>
        )}
        {p.error && !busy && <div className="err"><strong>{p.error.text}</strong><p>{p.error.hint}</p><button className="ghostbtn" onClick={() => a.runOne(data.pane)}>Try again</button></div>}
        {!p.url && !busy && !p.error && <div className="empty">{hidden ? 'Nothing here yet' : `${title} will play here`}<small>Or drop in a clip of your own to compare</small></div>}
      </div>
      {p.url && (
        <footer className="nodrag">
          <button className={`ico ${a.solo === id ? 'on' : ''}`} disabled={!p.wave} aria-pressed={a.solo === id} onClick={() => a.setSolo(a.solo === id ? null : id)}>{p.wave ? (a.solo === id ? 'Listening' : 'Listen') : 'No sound'}</button>
          {p.wave ? <Wave data={p.wave} id={id} /> : <span className="grow" />}
          {p.m && <span className="meta num chips" title="Measured in your browser. Compare takes with each other, not against a standard.">{p.m.w}x{p.m.h} <em>detail {Math.round(p.m.sharp)}</em> <em>motion {p.m.motion.toFixed(1)}</em> <em>flicker {p.m.flicker.toFixed(1)}</em>{p.m.start != null ? <em> start match {Math.round(p.m.start)}%</em> : null}</span>}
        </footer>
      )}
      {a.judging && p.url && (
        <div className="judge nodrag">
          {CRITERIA.map((c) => <label key={c}><span>{c}</span><Stars label={`${c}, take ${slot}`} value={p.scores?.[c]} onChange={(n) => a.score(data.pane, c, n)} /></label>)}
          <button className="pick" onClick={() => a.pick(data.pane)}>{p.win ? 'Winner' : `${slot} wins`}</button>
        </div>
      )}
      <Handle type="source" position={Position.Right} style={{ opacity: 0 }} />
    </section>
  );
}

export function BriefNode() {
  const a = useApp();
  return (
    <section className="brief">
      <header><b>One prompt</b></header>
      {a.still && <img src={a.still.url} alt="Start image" />}
      <p>{a.finalPrompt || 'Write a prompt in the left panel.'}</p>
      <Handle type="source" position={Position.Right} />
    </section>
  );
}

export function WipeNode() {
  const a = useApp(); const [x, setX] = useState(0.5); const box = useRef(null); const [L, setL] = useState(0); const [R, setR] = useState(1);
  const n = a.panes.length; const pane = (s) => a.panes[a.order[s]]; const l = pane(L); const r = pane(R);
  const name = (s) => (a.blind ? `Take ${LETTERS[s]}` : `${LETTERS[s]}: ${pane(s).imported || a.modelOf(pane(s).model).name}`);
  const move = (e) => { if (e.buttons !== 1) return; const b = box.current.getBoundingClientRect(); setX(Math.min(1, Math.max(0, (e.clientX - b.left) / b.width))); };
  const sel = (v, set, lab) => <select className="nodrag" aria-label={lab} value={v} onChange={(e) => set(+e.target.value)}>{Array.from({ length: n }, (_, i) => <option key={i} value={i}>{name(i)}</option>)}</select>;
  return (
    <section className="pane wipe">
      <header>{sel(L, setL, 'Left clip')}<span className="grow" /><span className="meta">Drag the line. Wheel to zoom.</span><span className="grow" />{sel(R, setR, 'Right clip')}</header>
      <div className="stage nodrag nopan nowheel" ref={box}>
        {l.url && r.url ? (<>
          <Loupe><Player id="w1" url={r.url} /></Loupe>
          <div className="cut" style={{ clipPath: `inset(0 ${100 - x * 100}% 0 0)` }}><Loupe><Player id="w0" url={l.url} /></Loupe></div>
          <div className="divider" style={{ left: `${x * 100}%` }} role="slider" tabIndex={0} aria-label="Wipe position" aria-valuenow={Math.round(x * 100)} aria-valuemin={0} aria-valuemax={100}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={move}
            onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.stopPropagation(); setX((v) => Math.min(1, Math.max(0, v + (e.key === 'ArrowLeft' ? -0.02 : 0.02)))); } }} />
        </>) : <div className="empty">Wipe needs two finished clips<small>Run the models, or load clips in the grid</small></div>}
      </div>
    </section>
  );
}
