import { Sure } from './session.js';
import React, { useEffect, useRef, useState } from 'react';
import { useApp, LETTERS } from './ctx.js';
import { CHAT_SORTS, chatModels, trending, search, siblings, ggufs, adopt, sizeOf } from './finder.js';
import { RIGS, predict, mins, perHour, REALISM } from './perf.js';

export function PerfTable({ rows, rig, setRig }) {
  return (
    <div className="perf">
      <select aria-label="Hardware" value={rig} onChange={(e) => setRig(e.target.value)}>{Object.entries(RIGS).map(([k, r]) => <option key={k} value={k}>{r.name}</option>)}</select>
      {rows.map((r) => (
        <table key={r.name}><caption>{r.name}<span>{r.fit === 'Yes' ? 'Runs' : r.fit === 'No' ? "Won't run" : r.fit}</span></caption>
          {r.draft ? <><thead><tr><th>Clip with sound</th><th>5s</th><th>10s</th><th>20s</th></tr></thead><tbody>
            {[['Draft, time each', r.draft, mins], ['Draft, per hour', r.draft, perHour], ['Max realism, time each', r.real, mins], ['Max realism, per hour', r.real, perHour]].map(([t, v, f]) => <tr key={t}><td>{t}</td>{[1, 2, 4].map((k) => <td key={k} className="num">{f(v, k)}</td>)}</tr>)}
          </tbody></> : null}
          <tfoot><tr><td colSpan="4">{r.why}.</td></tr></tfoot></table>
      ))}
      <p className="note">Estimates, not measurements: scaled from published timings on other hardware, so expect to be off by 2x or more. 10s and 20s are 5s clips stitched together.</p>
    </div>
  );
}

function ChatModels() {
  const a = useApp(); const [sort, setSort] = useState('trendingScore'); const [q, setQ] = useState(''); const [list, setList] = useState(null); const [msg, setMsg] = useState(''); const [sel, setSel] = useState(null); const [copied, setCopied] = useState(false);
  const load = async (s, w) => { setMsg(''); setList(null); try { setList(await chatModels(s, w, a.auth?.token)); } catch (e) { setMsg(e.message); setList([]); } };
  useEffect(() => { load(sort, q.trim()); }, [sort]); // eslint-disable-line
  const cmd = sel && `llama-server -hf ${sel.id}:Q4_K_M --port 8080 -c 8192`;
  const copy = async () => { try { await navigator.clipboard.writeText(cmd); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { setMsg('Select the command and copy it by hand.'); } };
  return (<>
    <p className="note">Uncensored text models (Heretic, abliterated and similar) for the chat and prompt writer. They run on your own machine through llama.cpp.</p>
    <div className="seg" role="group" aria-label="Sort">{Object.entries(CHAT_SORTS).map(([k, t]) => <button key={k} aria-pressed={sort === k} onClick={() => setSort(k)}>{t}</button>)}</div>
    <form className="row" onSubmit={(e) => { e.preventDefault(); load(sort, q.trim()); }}><input value={q} aria-label="Search text models" placeholder="Heretic, Qwen, Gemma" onChange={(e) => setQ(e.target.value)} /><button className="soft">Search</button></form>
    {sel && <div className="cmd"><b>{sel.id.split('/')[1]}</b><p className="note">1. Install llama.cpp and run this on your computer. It downloads the model once.</p><code>{cmd}</code><div className="row wrap"><button className="soft" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button><button className="soft" onClick={() => { a.setEngine({ kind: 'llama', url: 'http://localhost:8080/v1' }); setMsg('Chat and prompt writer now use llama.cpp.'); }}>2. Use it here</button></div></div>}
    {msg && <p className="note" role="status">{msg}</p>}{!list && <p className="blank">Loading models</p>}{list && !list.length && !msg && <p className="blank">No matches. Try another word.</p>}
    <ul className="lib hub">{(list || []).map((m) => <li key={m.id}><div><b><a href={`https://huggingface.co/${m.id}`} target="_blank" rel="noreferrer">{m.id.split('/')[1]}</a></b><small>{m.id.split('/')[0]}, {m.downloads.toLocaleString()} downloads, updated {m.days === 0 ? 'today' : `${m.days}d ago`}. {m.fit}</small></div><button className="soft" onClick={() => setSel(m)}>Set up</button></li>)}</ul>
  </>);
}

export function Models() { const [kind, setKind] = useState('video'); return <><div className="seg kinds" role="group" aria-label="Model type">{[['video', 'Video models'], ['chat', 'Chat models']].map(([k, t]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{t}</button>)}</div>{kind === 'video' ? <VideoModels /> : <ChatModels />}</>; }

function VideoModels() {
  const a = useApp(); const [list, setList] = useState(null); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(''); const [q, setQ] = useState(''); const [perf, setPerf] = useState(null); const [rig, setRig] = useState('p2000'); const [title, setTitle] = useState('Trending with sound');
  const load = async (f, t) => { setMsg(''); setList(null); setTitle(t); try { setList(await f()); } catch (e) { setMsg(e.message); setList([]); } };
  useEffect(() => { load(() => trending(a.auth?.token), 'Trending with sound'); }, []); // eslint-disable-line
  const add = async (m) => { setBusy(m.id); setMsg(''); try { const h = await adopt(m.id, a.auth?.token); a.addToLib(h); setMsg(`${h.name} added. Pick a slot for it above.`); } catch (e) { setMsg(e.message); } setBusy(''); };
  const HUB_IDS = { 'LTX-2.5': 'Lightricks/LTX-2.5', 'SANA-Video 2.5': 'Efficient-Large-Model/SANA-Video_2.5', 'Kandinsky 6 Lite': 'kandinskylab/Kandinsky-6.0-Lite-distill-5s-Diffusers', 'Kandinsky 6 Pro': 'kandinskylab/Kandinsky-6.0-Pro-distill-5s-Diffusers', 'Wan 2.2 14B': 'Wan-AI/Wan2.2-I2V-A14B' };
  const quant = (id, name) => load(async () => { const l = await ggufs(id, a.auth?.token); if (!l.length) setMsg('No GGUF versions listed for this model.'); return l; }, `GGUF builds of ${name}`);
  const report = async (id, name) => { setBusy(id); setPerf({ name, params: await sizeOf(id, a.auth?.token) }); setBusy(''); };
  return (<>
    <div className="lab">Ready to test <label className="mini"><input type="checkbox" checked={a.silent} onChange={(e) => a.setSilent(e.target.checked)} /> Show silent</label></div>
    <ul className="lib">{a.modelKeys.map((k) => { const m = a.modelOf(k); return (
      <li key={k}><div><b>{m.name}</b><small>{m.maker}, {m.params}{m.sound ? '' : ', silent'}{m.image === 'never' ? ', text only' : ''}</small></div>
        <div className="slots">{LETTERS.map((L, s) => { const i = a.order[s]; return <button key={L} aria-pressed={a.panes[i].model === k} disabled={a.blind || a.panes[i].status === 'busy'} aria-label={`Put ${m.name} in slot ${L}`} onClick={() => a.setModel(i, k)}>{L}</button>; })}</div>
        <button className="text" onClick={() => setPerf({ name: m.name, params: m.size })}>Dell</button>{(m.hub || HUB_IDS[m.name]) && <button className="text" onClick={() => quant(m.hub || HUB_IDS[m.name], m.name)}>GGUF</button>}{k.startsWith('hub:') && <button className="text" onClick={() => a.dropFromLib(k)}>Remove</button>}</li>); })}</ul>
    {perf && <PerfTable rig={rig} setRig={setRig} rows={[predict(perf.name, rig, perf.params)]} />}
    <div className="lab top">{title}{title !== 'Trending with sound' && <button className="text" onClick={() => load(() => trending(a.auth?.token), 'Trending with sound')}>Back to trending</button>}</div>
    <form className="row" onSubmit={(e) => { e.preventDefault(); if (q.trim()) load(() => search(q.trim(), a.auth?.token), `Results for ${q.trim()}`); }}><input value={q} aria-label="Search video models" placeholder="Search Hugging Face" onChange={(e) => setQ(e.target.value)} /><button className="soft">Search</button></form>
    {msg && <p className="note" role="status">{msg}</p>}
    {!list && !msg && <p className="blank">Loading models</p>}
    <ul className="lib hub">{(list || []).map((m) => <li key={m.id}><div><b><a href={`https://huggingface.co/${m.id}`} target="_blank" rel="noreferrer">{m.id.split('/')[1]}</a></b><small>{m.id.split('/')[0]}, {m.likes} likes{m.noUS ? ', check license: MiniMax H3 excludes the US' : ''}{m.sound === false ? ', no sound listed' : ''}</small></div>
      {!m.file && <div className="acts"><button className="soft" disabled={!!busy} onClick={() => add(m)}>{busy === m.id ? 'Checking' : 'Add'}</button><button className="text" onClick={() => load(() => siblings(m.id, a.auth?.token), `More from ${m.id.split('/')[0]}`)}>Sizes</button><button className="text" disabled={!!busy} onClick={() => report(m.id, m.id.split('/')[1])}>Dell</button></div>}</li>)}</ul>
  </>);
}

export function Ask() {
  const a = useApp(); const [rig, setRig] = useState('p2000'); const [t, setT] = useState(''); const end = useRef(null); const log = a.chat;
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [log]);
  const rows = [...new Set(a.order.map((i) => a.panes[i].model))].map((k) => a.modelOf(k)).filter((m) => m.sound).map((m) => predict(m.name, rig, m.size));
  const go = (s) => { if (s.trim()) { a.askChat(s.trim(), rig); setT(''); } };
  return (<div className="chat">
    {!log.length && <p className="blank">Ask about speed, settings or which model to test. It knows your Dell, that you only want video with sound, and what's loaded in the slots.</p>}
    {log.map((m, i) => <div key={i} className={`msg ${m.role}`}>{m.table ? <><p>Here's what I'd expect for the models in your slots.</p><PerfTable rig={rig} setRig={setRig} rows={rows} /></> : m.realism ? <><p>For the most realistic result:</p><ul>{REALISM.map((r) => <li key={r}>{r}</li>)}</ul><button className="soft" onClick={() => a.setForm({ quality: 'high', natural: true, duration: 5 })}>Use these settings</button></> : <p>{m.text}</p>}</div>)}
    {a.thinking && <p className="note">Thinking</p>}{log.length > 0 && !a.thinking && <Sure ask="Erase this conversation?" onYes={a.clearChat}>New conversation</Sure>}
    <div className="row wrap">{['Predict performance on my Dell', 'Settings for max realism', 'What should I test next?'].map((s) => <button key={s} className="soft" onClick={() => go(s)}>{s}</button>)}</div>
    <form className="row" onSubmit={(e) => { e.preventDefault(); go(t); }}><input value={t} aria-label="Ask a question" placeholder="Ask a question" onChange={(e) => setT(e.target.value)} /><button className="soft" disabled={a.thinking}>Ask</button></form><div ref={end} />
  </div>);
}

export function StitchBox() {
  const a = useApp(); if (!a.reel.length) return <p className="note">To make a longer video, choose Add to stitch in any clip's Tools menu.</p>;
  return (<div className="reel"><div className="lab">Stitch <span>{a.reelStage || `${a.reel.length} clips`}</span></div><ol>{a.reel.map((r, i) => <li key={r.id}>{r.name}<button className="text" disabled={!i} onClick={() => a.moveReel(i)}>Up</button><button className="text" onClick={() => a.dropReel(r.id)}>Remove</button></li>)}</ol><button className="soft" disabled={a.reel.length < 2 || !!a.reelStage} onClick={a.makeReel}>Join and download</button></div>);
}
