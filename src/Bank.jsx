import React, { useEffect, useState } from 'react';

// The performance bank: short clips of her being alive. Reads public/bank/manifest.json every 5 seconds, so you can watch it fill.
const label = { done: 'Ready', rendering: 'Rendering now', queued: 'Waiting', failed: 'Failed' };
export default function Bank() {
  const [m, setM] = useState(null); const [err, setErr] = useState('');
  useEffect(() => {
    let dead = false;
    const go = async () => { try { const r = await fetch(`./bank/manifest.json?t=${Date.now()}`, { cache: 'no-store' }); if (!r.ok) throw new Error(); const j = await r.json(); if (!dead) { setM(j); setErr(''); } } catch { if (!dead) setErr('No bank yet. It appears when the first clip starts.'); } };
    go(); const t = setInterval(go, 5000); return () => { dead = true; clearInterval(t); };
  }, []);
  const cmp = [['alive1.mp4', 'LongCat 1.6 (offline, pre-rendered bank)'], ['flash_lite.mp4', 'FlashHead Lite (live model)'], ['flash_pro.mp4', 'FlashHead Pro (live model)'], ['leaptalk.mp4', 'LeapTalk (live model, 1 step)'], ['leaptalk_long.mp4', 'LeapTalk, 16 seconds in one pass'], ['musetalk.mp4', 'MuseTalk 1.5 over the LongCat idle clip (lip-sync layer)']];
  const pct = m ? Math.round((100 * m.done) / m.total) : 0;
  return (
    <div className="bank">
      <h2>Performance bank</h2>
      <p className="note">Short clips of her being alive. They are made once, ahead of time, so customers never wait for them. {m ? `Updated ${m.updated}.` : ''}</p>
      {err && <p className="note">{err}</p>}
      {m && (<>
        <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100" aria-label="Bank progress"><div style={{ width: `${pct}%` }} /></div>
        <p className="num">{m.done} of {m.total} clips ready</p>
        <div className="bgrid">
          {m.clips.map((c) => (
            <figure key={c.id} className={`bcard ${c.state}`}>
              <div className="bvid">{c.file ? <video src={`./${c.file}`} muted loop autoPlay playsInline controls preload="auto" /> : <div className="bwait"><span className={`dot ${c.state === 'rendering' ? 'working' : c.state === 'failed' ? 'blocked' : ''}`} />{label[c.state]}</div>}</div>
              <figcaption><b>{c.label}</b><small>{c.kind === 'voice' ? `Says: "${c.note}"` : c.note}</small><small>{label[c.state]}{c.seconds ? ` · made in ${Math.round(c.seconds)} s` : ''}{c.error ? ` · ${c.error}` : ''}</small></figcaption>
            </figure>))}
        </div>
      </>)}
      <h2 style={{ marginTop: 28 }}>Same line, three models</h2>
      <p className="note">"You know, I was just thinking about you. How was your day?" Same portrait, same voice.</p>
      <div className="bgrid">{cmp.map(([f, n]) => <figure key={f} className="bcard done"><div className="bvid"><video src={`./bank/${f}`} muted loop playsInline controls preload="metadata" /></div><figcaption><b>{n}</b></figcaption></figure>)}</div>
    </div>
  );
}
