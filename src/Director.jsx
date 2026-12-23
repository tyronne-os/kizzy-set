import React, { useState } from 'react';
import { useApp } from './ctx.js';
import { LENSES, SCALE, FIELDS, CHALLENGES } from './director.js';

export default function Director() {
  const a = useApp(); const d = a.dir; const [ask, setAsk] = useState(''); const v = d.versions[d.at]; const busy = !!d.stage; const { stale } = a;
  const L = LENSES[d.lens];
  return (
    <section className="dir" aria-label="Prompt director">
      <label className="lab" htmlFor="idea">Your prompt</label>
      <textarea id="idea" rows={5} value={a.form.prompt} placeholder="Say what happens in plain words" onChange={(e) => a.setForm({ prompt: e.target.value })} />
      <div className="refs">{a.images.slice(0, 4).map((im) => <img key={im.id} src={im.url} alt={im.name} />)}<span className="note">{a.images.length ? 'Studied for her likeness, dress, light and lens.' : 'Add pictures of her in the Brief tab first.'}</span></div>
      <div className="two">
        <label><span>Lens</span><select value={d.lens} onChange={(e) => a.setDir({ lens: e.target.value })}>{Object.entries(LENSES).map(([k, l]) => <option key={k} value={k}>{l.name}</option>)}</select></label>
        <label><span>Framing</span><select value={d.scale} onChange={(e) => a.setDir({ scale: e.target.value })}>{Object.keys(SCALE).map((k) => <option key={k} value={k}>{{ full: 'Full length', medium: 'Medium', close: 'Close-up' }[k]}</option>)}</select></label>
      </div>
      <p className="note">{L.film}. Best for: {L.best.toLowerCase()}.</p>
      <button className="run small" disabled={busy || !a.form.prompt.trim()} onClick={() => a.directShot()}>{busy ? d.stage : v ? 'Direct again from my prompt' : 'Direct this shot'}</button>
      {v && (<>
        <div className="seg vs" role="group" aria-label="Prompt sent to the models"><button aria-pressed={!d.on} onClick={() => a.setDir({ on: false })}>Use original</button><button aria-pressed={d.on} onClick={() => a.setDir({ on: true })}>Use directed</button></div>
        {stale && <p className="warn">Your prompt changed after this version, so the models will get the original. Direct it again to update.</p>}
        <div className="lab push">Original</div><p className="quote">{v.idea}</p>
        <div className="lab push"><b>Directed{d.versions.length > 1 ? `, version ${d.at + 1} of ${d.versions.length}` : ''}</b><span>{v.words} words, {v.how}</span></div>
          <textarea aria-label="Directed prompt" rows={11} value={v.prompt} onChange={(e) => a.editVersion(e.target.value)} />
          {d.versions.length > 1 && <div className="row"><button className="soft" disabled={!d.at} onClick={() => a.setDir({ at: d.at - 1 })}>Older</button><button className="soft" disabled={d.at === d.versions.length - 1} onClick={() => a.setDir({ at: d.at + 1 })}>Newer</button><span className="note">{v.label}</span></div>}
          {v.warn && <p className="note">{v.how === 'built-in rules' ? `Used built-in rules because the AI writer wasn't available: ${v.warn}` : `Left out to fit the time: ${v.warn}`}</p>}
        <div className="lab push">Challenge it</div>
        <div className="row wrap">{CHALLENGES.map(([k, t]) => <button key={k} className="soft" disabled={busy} onClick={() => a.directShot(k)}>{t}</button>)}</div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); if (ask.trim()) { a.directShot(ask.trim()); setAsk(''); } }}><input value={ask} aria-label="Tell the director what to change" placeholder="Tell it what's wrong" onChange={(e) => setAsk(e.target.value)} /><button className="soft" disabled={busy || !ask.trim()}>Try again</button></form>
        <details><summary>Realism checks, {v.list.length} covered</summary><ul className="checks">{v.list.map((c) => <li key={c.name}>{c.name}<span>{c.by}</span></li>)}</ul><p className="note">Avoid list: {v.negative}</p></details>
      </>)}
      <details><summary>Lulu, head to toe</summary>
        <p className="note">Every prompt is held to this. Source: {d.bible.source}.</p>
        <button className="soft" disabled={busy || !a.images.length} onClick={a.readLulu}>Read my pictures again</button>
        {d.bible.conflicts && <p className="warn">Your pictures disagree: {d.bible.conflicts}</p>}
        {FIELDS.map(([k, t]) => <label key={k} className="stack"><span>{t}</span><textarea rows={2} value={d.bible[k]} onChange={(e) => a.setDir({ bible: { ...d.bible, [k]: e.target.value } })} /></label>)}
      </details>
      <div className="sheet"><div className="lab">Reference sheet <span>{a.sheet ? 'in use' : 'not built yet'}</span></div>
        {a.sheet && <img src={a.sheet.url} alt="Lulu reference sheet: front, side and back" />}
        <p className="note">One picture of her front, side and back in the same dress. LTX-2.5 References studies it before filming, so it knows her from behind.</p>
        <button className="soft" disabled={!!a.labStage || !a.images.length} onClick={a.buildSheet}>{a.labStage || (a.sheet ? 'Rebuild sheet' : 'Build sheet with Qwen')}</button></div>
    </section>
  );
}
