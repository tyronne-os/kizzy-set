import React, { useEffect, useRef, useState } from 'react';
import { useApp, LETTERS, fmt } from './ctx.js';
import { ASPECTS, STILL } from './models.js';
import { Models, Ask, StitchBox } from './Extra.jsx';
import Director from './Director.jsx';
import { VoiceGallery, Provider } from './Holla.jsx';
import { PROVIDERS } from './brain.js';
import { DEFAULT_SHOT } from './shot.js';
import { standings } from './db.js';
import { ENGINES } from './engine.js';
import { clock, cost, elapsed, money, startSession, stopSession, switchTier, usedToday } from './gpu.js';
import { loadTokens, saveTokens, clearTokens, testKaggle, testNgrok } from './tokens.js';
import { Sure } from './session.js';

const SHOT = {
  Camera: ['locked-off tripod', 'slow push-in', 'handheld follow', 'orbit left to right', 'crane down'],
  Lens: ['35mm', '50mm', '85mm close-up', 'anamorphic', 'macro'],
  Light: ['warm practical lamps', 'window light', 'golden hour', 'overcast', 'hard key, deep shadow'],
};
const SAMPLES = [
  ['Staircase walk (full shot)', DEFAULT_SHOT],
  ['Part 1: the descent', 'Starting midway down the grand staircase, the woman in the orange beaded gown walks steadily down toward the camera, one hand trailing along the banister, eyes on the lens. The fringe swings with each step. She is still walking as the shot ends.'],
  ['Part 2: pose and exit', 'She stops in front of the camera, settles into a poised three-quarter pose, holds eye contact for a beat, then walks past the lens and out of frame.'],
  ['Staircase turn', 'She turns her head slowly toward the camera, gives a small knowing smile, and starts up the staircase. The beaded fringe sways with each step.'],
  ['Spoken line', 'She looks straight into the lens and says, "You\'re late." Then she raises one eyebrow and waits.'],
  ['Hands test', 'She lifts her hand, adjusts one earring with her fingertips, then lets her hand rest on the polished wooden banister.'],
];

// Studio mark: a gold cine camera. The reels turn, the camera pans, and light glints off the lens.
const GOLD = '<linearGradient id="kzg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a4b12"/><stop offset=".22" stop-color="#f6d27a"/><stop offset=".42" stop-color="#b8791f"/><stop offset=".58" stop-color="#fff2c2"/><stop offset=".78" stop-color="#c98a2b"/><stop offset="1" stop-color="#6b3f0e"/></linearGradient>';
const reel = (x, y, r, c) => `<g transform="translate(${x} ${y})"><g class="${c}"><circle r="${r}" fill="url(#kzg)"/>${[0, 72, 144, 216, 288].map((a) => `<circle cx="${(r * 0.56 * Math.cos((a * Math.PI) / 180)).toFixed(2)}" cy="${(r * 0.56 * Math.sin((a * Math.PI) / 180)).toFixed(2)}" r="${(r * 0.23).toFixed(2)}" fill="#0d0617"/>`).join('')}<circle r="${(r * 0.15).toFixed(2)}" fill="#0d0617"/></g></g>`;
const MARK = `<defs>${GOLD}</defs><g class="cam">${reel(18, 16, 13, 'reel')}${reel(43, 19, 10, 'reel fast')}<rect x="5" y="30" width="48" height="29" rx="4" fill="url(#kzg)"/><rect x="7.5" y="32.5" width="43" height="24" rx="2.5" fill="#0d0617"/><path d="M53 39 69 32v25L53 50z" fill="url(#kzg)"/><path d="M19 35.500h5.500v18H19z M25.500 44 34.500 35.500H41L31.500 44.500 41 53.500H34.500z" fill="url(#kzg)"/><circle class="glint" cx="66" cy="38" r="2.600" fill="#fff8dc"/></g>`;
const Logo = () => <svg className="mark" viewBox="0 0 74 64" role="img" aria-label="Kizzy Set film camera logo" dangerouslySetInnerHTML={{ __html: MARK }} />;
document.title = 'Kizzy Set';
document.head.append(Object.assign(document.createElement('link'), { rel: 'icon', href: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -5 74 74">${MARK}</svg>`)}` }));

function Seg({ value, onChange, options, label }) {
  return <div className="seg" role="group" aria-label={label}>{options.map(([v, t]) => <button key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{t}</button>)}</div>;
}

function Brief() {
  const a = useApp(); const file = useRef(null); const [over, setOver] = useState(false); const [ask, setAsk] = useState(''); const f = a.form; const set = a.setForm;
  const add = (files) => a.addImages([...files].filter((x) => x.type.startsWith('image/')));
  return (<>
    <label className="lab" htmlFor="prompt">What happens in the shot</label>
    <textarea id="prompt" rows={6} value={f.prompt} placeholder="One subject, one clear action, and the sound you want to hear" onChange={(e) => set({ prompt: e.target.value })}
      onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); add(e.clipboardData.files); } }}
      onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) a.runAll(); }} />
    <div className="row wrap">
      <button className="soft" disabled={!f.prompt.trim() || a.rewriting} onClick={a.rewrite}>{a.rewriting ? 'Improving' : 'Improve prompt'}</button>
      {a.undo && <button className="text" onClick={a.undoRewrite}>Undo</button>}
      <select aria-label="Sample prompts" value="" onChange={(e) => { const s = SAMPLES.find((x) => x[0] === e.target.value); if (s) set({ prompt: s[1] }); }}><option value="">Samples</option>{SAMPLES.map((s) => <option key={s[0]}>{s[0]}</option>)}</select>
    </div>

    <button className="soft" disabled={!f.prompt.trim() || !a.hasImage} onClick={a.runChain} title="Look, then motion, identity and control in one click">Run Chain: look → motion → control</button>
    <p className="note">One first frame for all three: LTX-2.5 (motion and sound), LTX-2.5 References (her face), Wan 2.2 (Avoid list for hands and anatomy).</p>
    <p className="note">{a.directed ? 'The directed version of this prompt will be sent.' : 'This prompt will be sent as written.'} <button className="text" onClick={() => a.setTab('Director')}>Open Director</button></p>
    <label className="check"><input type="checkbox" checked={f.natural} onChange={(e) => set({ natural: e.target.checked })} /><span>Natural film look<small>Used when the director is off. Adds matte skin and film grain</small></span></label>

    <div className={`tray ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
      <label className="field"><span>First-frame painter (when no start image)</span><select value={f.painter || 'qwen'} onChange={(e) => set({ painter: e.target.value })}><option value="qwen">Qwen-Image 2.1 Turbo</option><option value="zimage">Z-Image-Turbo (max photo realism)</option></select></label>
      <div className="lab">Start image <span>{a.hasImage ? 'becomes the first frame' : 'optional'}</span></div>
      <div className="thumbs">
        {a.images.map((im) => <div key={im.id} className={im.id === a.pickId ? 'th on' : 'th'}><button aria-pressed={im.id === a.pickId} aria-label={`Use ${im.name}`} onClick={() => a.pickImage(im.id === a.pickId ? null : im.id)}><img src={im.url} alt={im.name} /></button>{!im.preset && <Sure className="x" ask="Delete?" aria-label={`Remove ${im.name}`} onYes={() => a.dropImage(im.id)}>×</Sure>}</div>)}
        <button className="add" onClick={() => file.current.click()}>Add</button>
      </div>
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      <div className="lab2">
        <div className="lab">Fix the still first <span>{a.labStage || 'Qwen-Image 2.1'}</span></div>
        <div className="row wrap"><button className="soft" disabled={!!a.labStage} onClick={() => a.lab('stairs')}>Put her mid-staircase</button><button className="soft" disabled={!!a.labStage} onClick={() => a.lab('skin')}>Natural skin</button></div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (ask.trim()) a.lab('custom', ask.trim()); }}><input value={ask} aria-label="Describe an edit" placeholder="Or describe an edit" onChange={(e) => setAsk(e.target.value)} /><button className="soft" disabled={!!a.labStage || !ask.trim()}>Edit</button></form>
      </div>
      {!a.hasImage && <p className="note" role="alert" style={{ color: '#ff9b6a', fontWeight: 600 }}>Reference photo required. Add her photo and tap it to select it. Runs are blocked until you do.</p>}
    </div>

    <details open><summary>Shot</summary>
      {Object.entries(SHOT).map(([k, opts]) => <label key={k} className="field"><span>{k}</span><select value={f.shot[k] || ''} onChange={(e) => set({ shot: { ...f.shot, [k]: e.target.value } })}><option value="">Leave to the model</option>{opts.map((o) => <option key={o}>{o}</option>)}</select></label>)}
      <label className="field"><span>Dialogue</span><input value={f.shot.Dialogue || ''} placeholder="Spoken line" onChange={(e) => set({ shot: { ...f.shot, Dialogue: e.target.value } })} /></label>
      <label className="field"><span>Sound</span><input value={f.shot.Sound || ''} placeholder="Footsteps on carpet, room tone" onChange={(e) => set({ shot: { ...f.shot, Sound: e.target.value } })} /></label>
    </details>
    <details><summary>Output</summary>
      <label className="field"><span>Shape</span><select value={f.aspect} onChange={(e) => set({ aspect: e.target.value })}>{Object.keys(ASPECTS).map((k) => <option key={k}>{k}</option>)}</select></label>
      <label className="field"><span>Length</span><input type="range" min="5" max="15" step="1" value={f.duration} onChange={(e) => set({ duration: +e.target.value })} /><b className="num">{f.duration}s</b></label>
      {f.duration > 5 && <p className="note">Over 5 s only LTX-2.5 can run it (up to 15 s, the model picks the final length). Kandinsky and Wan stay at 5 s.</p>}
      <div className="field"><span>Quality</span><Seg label="Quality" value={f.quality} onChange={(v) => set({ quality: v })} options={[['draft', 'Draft'], ['high', 'High']]} /></div>
      <label className="field"><span>Seed</span><input type="number" min="0" value={f.seed} onChange={(e) => set({ seed: Math.max(0, +e.target.value || 0) })} /><button className="soft" onClick={() => set({ seed: Math.floor(Math.random() * 1e6) })}>New</button></label>
      <label className="field"><span>Avoid</span><input value={f.negative} title={f.negative} placeholder="Words to avoid" onChange={(e) => set({ negative: e.target.value })} /></label>
      <div className="field"><span>Order</span><Seg label="Run order" value={f.mode} onChange={(v) => set({ mode: v })} options={[['together', 'Together'], ['queue', 'One by one']]} /></div>
      <p className="note">Only Wan accepts the Avoid list, and at this speed setting it has little effect. Natural film look does that job for all of them.</p>
      <p className="note">SANA and both Kandinsky models always make at least 5 seconds.</p>
    </details>
  </>);
}

function Takes() {
  const a = useApp();
  if (!a.takes.length) return <><StitchBox /><p className="blank">Every run is kept here, in this browser only. Run the models to make your first take.</p></>;
  return <><StitchBox /><ul className="takes">{a.takes.map((t) => (
    <li key={t.id}><button className="open" onClick={() => a.openTake(t)}><b>{new Date(t.id).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</b><span>{t.prompt}</span><small>{t.panes.map((p) => p.name).join(', ')}</small></button><Sure onYes={() => a.removeTake(t.id)}>Delete</Sure></li>
  ))}</ul></>;
}

function Scores() {
  const a = useApp(); const rows = standings(a.votes);
  if (!rows.length) return <p className="blank">Turn on Judge, rate the clips, and pick a winner. Each pick updates the ranking here.</p>;
  return (<>
    <table><thead><tr><th>Model</th><th>Rating</th><th>Wins</th><th>Stars</th><th>Wait</th></tr></thead><tbody>
      {rows.map((r) => <tr key={r.model}><td>{r.model}</td><td className="num">{Math.round(r.elo)}</td><td className="num">{r.wins}/{r.shown}</td><td className="num">{r.stars ? r.stars.toFixed(1) : ''}</td><td className="num">{fmt(r.secs)}</td></tr>)}
    </tbody></table>
    <p className="note">Rating starts at 1000 and moves with each head-to-head pick. Treat it as a hint until you have ten or more picks.</p>
    <div className="row wrap"><button className="soft" onClick={a.exportVotes}>Export CSV</button><Sure ask="Erase all scores?" onYes={a.resetVotes}>Reset scores</Sure></div>
  </>);
}

function Setup() {
  const a = useApp(); const [en, setEn] = useState({ url: '', ...a.engine }); const [enMsg, setEnMsg] = useState(''); const [c, setC] = useState(a.custom || { name: 'My GPU', url: '', api: '/generate', image: 'optional', args: '["{prompt}", "{image}", "{seed}"]' }); const [msg, setMsg] = useState('');
  const save = () => { try { JSON.parse(c.args); if (!/^https:\/\//.test(c.url) && !/^[\w.-]+\/[\w.-]+$/.test(c.url)) throw new Error('Use an https:// address or an owner/space name.'); a.setCustom(c); setMsg('Added. Choose it in any model menu.'); } catch (e) { setMsg(e.message); } };
  return (<>
    <h3>Hugging Face account</h3>
    {a.auth ? <p>Signed in{a.auth.name ? ` as ${a.auth.name}` : ''}. <button className="text" onClick={a.signOut}>Sign out</button></p> : (<>
      <p className="note">Everything on this page works without this. Signing in with your Hugging Face account adds your own subscription quota, the quota meter, Qwen, and the private NVIDIA and PersonaPlex helpers.</p>
      <button className="soft" onClick={a.signIn}>Sign in with Hugging Face</button>
      <p className="note">Sign-in only, no pasted tokens. Your Hugging Face subscription (Pro quota and ZeroGPU time) is used through your login, and it expires on its own.</p>
    </>)}
    <h3>NVIDIA keys</h3>
    <p className="note">Two separate slots, so they never get crossed. NIM is the free developer key (build.nvidia.com). Enterprise is your NVIDIA AI Enterprise key, with your own server address if you have one. Keys go only through your private relay.</p>
    {!a.auth && <p className="note" role="status">Sign in with Hugging Face above first. The private relay needs it.</p>}
    {Object.entries(PROVIDERS).map(([k, pr]) => <Provider key={k} k={k} p={pr} />)}
    <Tokens />
    <h3>Chat and prompt writer</h3>
    <Seg label="Chat engine" value={en.kind} onChange={(k) => { const e = { kind: k, url: ENGINES[k].url || '' }; setEn(e); setEnMsg(''); if (k !== 'vllm') a.setEngine(e); }} options={Object.entries(ENGINES).map(([k, e]) => [k, e.name])} />
    <p className="note">{ENGINES[en.kind].hint}</p>
    {en.kind !== 'hf' && <><label className="field"><span>Address</span><input value={en.url} placeholder="https://…/v1" onChange={(e) => setEn({ ...en, url: e.target.value })} /></label>
      {en.kind === 'vllm' && <label className="field"><span>Key</span><input type="password" autoComplete="off" value={en.key || ''} placeholder="Kept until you close the tab" onChange={(e) => setEn({ ...en, key: e.target.value })} /></label>}
      <button className="soft" onClick={() => { a.setEngine(en); setEnMsg('Saved.'); }}>Save</button>{enMsg && <span className="note"> {enMsg}</span>}</>}
    <h3>Your own GPU</h3>
    <p className="note">Point this at a Gradio app on your Vultr server to test it beside the others. It needs an https address.</p>
    <label className="field"><span>Name</span><input value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></label>
    <label className="field"><span>Address</span><input value={c.url} placeholder="https://…" onChange={(e) => setC({ ...c, url: e.target.value })} /></label>
    <label className="field"><span>Endpoint</span><input value={c.api} onChange={(e) => setC({ ...c, api: e.target.value })} /></label>
    <label className="field"><span>Image</span><select value={c.image} onChange={(e) => setC({ ...c, image: e.target.value })}><option value="optional">Optional</option><option value="required">Required</option><option value="never">Not used</option></select></label>
    <label className="field"><span>Inputs</span><input value={c.args} onChange={(e) => setC({ ...c, args: e.target.value })} /></label>
    <div className="row"><button className="soft" onClick={save}>Save endpoint</button>{a.custom && <button className="text" onClick={() => { a.setCustom(null); setMsg('Removed.'); }}>Remove</button>}</div>
    {msg && <p className="note" role="status">{msg}</p>}
    <h3>Keys</h3>
    <dl className="keys">{[['Space', 'Play or pause'], ['← →', 'One frame'], ['1 to 4', 'Listen to a take'], ['V', 'Next layout'], ['B', 'Blind test'], ['J', 'Judge'], ['0', 'Reset zoom'], ['Ctrl Enter', 'Run']].map(([k, t]) => <React.Fragment key={k}><dt>{k}</dt><dd>{t}</dd></React.Fragment>)}</dl>
  </>);
}

function Tokens() {
  const saved = loadTokens();
  const [kaggle, setKaggle] = useState(saved.kaggle || '');
  const [ngrok, setNgrok] = useState(saved.ngrok || saved.ngrokAuthtoken || '');
  const [vultrKey, setVultrKey] = useState(saved.vultrInference || '');
  const [kSt, setKSt] = useState(null); const [nSt, setNSt] = useState(null); const [vSt, setVSt] = useState(null); const [busy, setBusy] = useState('');
  const saveK = async () => { setBusy('kaggle'); setKSt(null); const r = await testKaggle(kaggle); if (r.ok) saveTokens({ ...loadTokens(), kaggle: r.kaggle }); setKSt(r); setBusy(''); };
  const saveN = async () => { setBusy('ngrok'); setNSt(null); const r = await testNgrok(ngrok); if (r.ok) saveTokens({ ...loadTokens(), ngrok: r.ngrok || '', ngrokAuthtoken: r.authtoken || '' }); setNSt(r); setBusy(''); };
  const saveV = async () => { setBusy('vultr'); setVSt(null); const t = vultrKey.trim(); if (!t) { setVSt({ ok: false, msg: 'Paste your Vultr Inference API key first.' }); setBusy(''); return; } try { const r = await fetch('https://api.vultrinference.com/v1/models', { headers: { Authorization: `Bearer ${t}` } }); if (r.ok) { const j = await r.json(); const n = j.data?.length || 0; saveTokens({ ...loadTokens(), vultrInference: t }); setVSt({ ok: true, msg: `Vultr Inference connected — ${n} models available.` }); } else setVSt({ ok: false, msg: `Vultr rejected that key (${r.status}).` }); } catch { setVSt({ ok: false, msg: "Couldn't reach Vultr Inference API." }); } setBusy(''); };
  const line = (st) => st && <span className="note" role="status" style={st.ok && !st.soft ? undefined : { color: '#ffb27a' }}>{st.msg}</span>;
  return (<>
    <h3>Kaggle</h3>
    <p className="note">The API token from kaggle.com/settings/api. It starts with KGAT_. Saving checks it against Kaggle.</p>
    <label className="field"><span>Kaggle token</span><input type="password" autoComplete="off" value={kaggle} placeholder="KGAT_…" onChange={(e) => setKaggle(e.target.value)} /></label>
    <div className="row wrap"><button className="soft" disabled={busy === 'kaggle'} onClick={saveK}>{busy === 'kaggle' ? 'Checking…' : 'Save and test'}</button>{line(kSt)}</div>

    <h3>ngrok</h3>
    <p className="note">Your ngrok access token (dashboard.ngrok.com/api-keys). It is checked live, and it reads your authtoken back. Your agent authtoken also works here, but ngrok&rsquo;s API cannot verify one.</p>
    <label className="field"><span>ngrok token</span><input type="password" autoComplete="off" value={ngrok} placeholder="access token, or your authtoken" onChange={(e) => setNgrok(e.target.value)} /></label>
    <div className="row wrap"><button className="soft" disabled={busy === 'ngrok'} onClick={saveN}>{busy === 'ngrok' ? 'Checking…' : 'Save and test'}</button>{line(nSt)}</div>

    <h3>Vultr Inference</h3>
    <p className="note">Your Vultr Serverless Inference API key (dashboard.console.vultr.com/inference). Saving tests it against the API.</p>
    <label className="field"><span>Vultr key</span><input type="password" autoComplete="off" value={vultrKey} placeholder="Inference API key" onChange={(e) => setVultrKey(e.target.value)} /></label>
    <div className="row wrap"><button className="soft" disabled={busy === 'vultr'} onClick={saveV}>{busy === 'vultr' ? 'Checking…' : 'Save and test'}</button>{line(vSt)}</div>

    <div className="row wrap"><button className="text" onClick={() => { clearTokens(); setKaggle(''); setNgrok(''); setVultrKey(''); setKSt(null); setNSt(null); setVSt(null); }}>Clear all</button></div>
  </>);
}

function GpuPanel() {
  const a = useApp(); const r = a.rig; const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const q = a.quota; const base = q?.base || 2400; const left = q ? Math.max(0, q.left) : Math.max(0, base - usedToday(r));
  const running = !!r.start; const live = elapsed(r, now); const liveCost = cost(r, now);
  return (<>
    <div className="lab"><b>GPU admin</b><span>{r.tier === 'vultr' ? 'rented' : 'free'}</span></div>
    <p className="note">Free ZeroGPU first, then the rented box. The full page carries the meters, the hand-off and the log.</p>
    <dl className="gpukey">
      <div><dt>Free left</dt><dd className="num">{clock(left)}</dd></div>
      <div><dt>{running ? 'Rented now' : 'Rented last'}</dt><dd className="num">{clock(live)}</dd></div>
      <div><dt>Rented cost</dt><dd className="num">{money(r.spend + liveCost)}</dd></div>
    </dl>
    <div className="meter" role="img" aria-label={`${Math.round((100 * left) / base)}% of free GPU time left`}><i style={{ width: `${Math.min(100, (100 * left) / base)}%` }} /></div>
    <div className="row wrap">
      {r.tier === 'vultr'
        ? <button className="soft" onClick={() => a.setRig((x) => stopSession(switchTier(x, 'zero')))}>Back to free</button>
        : <button className="soft" onClick={() => a.setRig((x) => startSession(switchTier(x, 'vultr')))}>Hand off to rented</button>}
    </div>
  </>);
}

export default function Panel() {
  const a = useApp(); const { tab, setTab } = a; const T = { Brief, Director, Models, Ask, Takes, Scores, Setup }; const View = T[tab]; const active = a.active;
  const q = a.quota;
  return (
    <aside className="panel">
      <div className="brand"><Logo /><div><h1 className="gold" data-text="Kizzy Set">Kizzy Set</h1><p>One prompt, up to four models</p></div></div>
      <div className="seg pages" role="group" aria-label="Page"><button aria-pressed={a.page === 'picture'} onClick={() => a.setPage('picture')}>Picture</button><button aria-pressed={a.page === 'holla'} onClick={() => a.setPage('holla')}>HOLLA voice studio</button><button aria-pressed={a.page === 'team'} onClick={() => a.setPage('team')}>Team</button><button aria-pressed={a.page === 'vanity'} onClick={() => a.setPage('vanity')}>Vanity</button><button aria-pressed={a.page === 'bank'} onClick={() => a.setPage('bank')}>Bank</button></div>
      {a.page === 'bank' ? <p className="note">The performance bank: her pre-rendered life clips. Watch them appear as they finish.</p> : a.page === 'vanity' ? <p className="note">Kizzy Vanity: the backend pipeline. Click the gold + to add a prompt or one image. Demo mode until a backend is connected.</p> : a.page === 'team' ? <p className="note">The Highclere team: Claude on top, five doctors under. Watch the build on the right.</p> : a.page === 'holla' ? <VoiceGallery /> : a.page === 'gpu' ? <GpuPanel /> : <>
      <nav className="tabs" role="tablist">{Object.keys(T).map((k) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{k}</button>)}</nav>
      <div className="scroll"><View /></div>
      <div className="runbox">
        <div className="est"><span>About {fmt(a.estimate)} of free GPU</span><span className="num">{q ? `${fmt(q.left)} left today` : a.auth ? '' : 'Pro gets 40m a day'}</span></div>
        {q && <div className="meter" role="img" aria-label={`${Math.round((100 * q.left) / q.base)}% of today's GPU time left`}><i style={{ width: `${Math.min(100, (100 * q.left) / q.base)}%` }} /><em style={{ width: `${Math.min(100, (100 * Math.min(a.estimate, q.left)) / q.base)}%`, left: `${Math.max(0, (100 * (q.left - a.estimate)) / q.base)}%` }} /></div>}
        {a.anyBusy ? <button className="run stop" onClick={a.cancelAll}>Stop all</button> : <button className="run" disabled={!a.finalPrompt || !a.hasImage} title={a.hasImage ? '' : 'Pick her reference photo first'} onClick={a.runAll}>Run {active.length === 1 ? 'one model' : `${active.length} models`}</button>}
        {a.notice && <p className="notice" role="status">{a.notice}</p>}
      </div></>}
    </aside>
  );
}
