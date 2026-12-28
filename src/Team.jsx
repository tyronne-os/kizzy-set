import React, { useEffect, useMemo, useState } from 'react';
import { LEAD, TEAM, loadFeed } from './team.js';

// Split screen: left, the node cluster (Claude on top, the doctors under); right, the live build log.
export default function Team() {
  const [feed, setFeed] = useState(null); const [err, setErr] = useState(''); const [pick, setPick] = useState(null); const [at, setAt] = useState(null);
  useEffect(() => {
    let dead = false;
    const go = async () => { try { const f = await loadFeed(); if (!dead) { setFeed(f); setErr(''); setAt(new Date()); } } catch (e) { if (!dead) setErr('No build log yet.'); } };
    go(); const t = setInterval(go, 10000); return () => { dead = true; clearInterval(t); };
  }, []);
  const events = useMemo(() => (feed?.events || []).filter((e) => !pick || e.who === pick).slice().reverse(), [feed, pick]);
  const status = (id) => feed?.status?.[id] || { state: 'idle', now: 'Waiting for a task.' };
  const node = (m, lead) => { const s = lead ? { state: 'lead', now: feed?.lead || LEAD.does } : status(m.id); return (
    <button key={m.id} className={`tnode ${lead ? 'lead' : ''} ${pick === m.id ? 'on' : ''}`} onClick={() => setPick(pick === m.id ? null : m.id)} aria-pressed={pick === m.id}>
      <span className={`dot ${s.state}`} aria-hidden="true" /><b>{m.name}</b><small>{m.title}</small><em>{s.now}</em>
    </button>); };
  const sel = TEAM.find((t) => t.id === pick);
  return (
    <div className="team">
      <section className="tleft" aria-label="Team nodes">
        <h2>Highclere team</h2>
        <p className="note">Click a name to follow only her work. Updates every 10 seconds{at ? `; last read ${at.toLocaleTimeString()}` : ''}.</p>
        <div className="tcluster">
          {node(LEAD, true)}
          <div className="tlines" aria-hidden="true" />
          <div className="tgrid">{TEAM.map((m) => node(m, false))}</div>
        </div>
        {sel && <div className="tcard"><h3>{sel.name}</h3><p>{sel.does}</p><h4>Her reading list</h4><ul>{sel.papers.map(([id, t]) => <li key={id}><a href={`https://huggingface.co/papers/${id}`} target="_blank" rel="noreferrer noopener">{t}</a></li>)}</ul></div>}
      </section>
      <section className="tright" aria-label="Live development">
        <h2>Live development{pick ? ` · ${sel?.name || 'Claude'}` : ''}</h2>
        {err && <p className="note">{err}</p>}
        <ol className="tlog" aria-live="polite">
          {events.map((e, i) => (<li key={i}><time>{e.t}</time><span className="who">{e.who === 'claude' ? 'Claude' : TEAM.find((m) => m.id === e.who)?.name || e.who}</span><span className={`kind ${e.kind}`}>{e.kind}</span><p>{e.text}</p></li>))}
        </ol>
      </section>
    </div>
  );
}
