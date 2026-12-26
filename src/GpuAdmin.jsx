import React, { useEffect, useRef, useState } from 'react';
import { useApp } from './ctx.js';
import { readQuota } from './engine.js';
import { FREE_BASE, addUsed, clock, cost, elapsed, hhmm, money, startSession, stopSession, switchTier, usedToday } from './gpu.js';

// A dedicated page: which engine is paying for the work, how much time and money it
// has used so far, and the offer to hand off when the free time runs out.
export default function GpuAdmin() {
  const a = useApp(); const r = a.rig;
  const [now, setNow] = useState(Date.now());
  const [quota, setQuota] = useState(a.quota || null);
  const [msg, setMsg] = useState('');
  const lastLeft = useRef(null);

  // A live clock, one tick a second, so the rented timer moves in real time.
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  // Read the free-GPU quota, and log what each run spends as the number drops.
  useEffect(() => {
    let dead = false;
    const tick = async () => {
      if (!a.auth?.token) { setQuota(null); return; }
      try {
        const q = await readQuota(a.auth.token);
        if (dead) return;
        setQuota(q);
        if (q && typeof q.left === 'number') {
          const prev = lastLeft.current;
          if (prev != null && q.left < prev) a.setRig((x) => addUsed(x, prev - q.left));
          lastLeft.current = q.left;
        }
      } catch { /* keep the last reading */ }
    };
    tick(); const t = setInterval(tick, 20000); return () => { dead = true; clearInterval(t); };
  }, [a.auth?.token]); // eslint-disable-line

  const base = quota?.base || FREE_BASE;
  const left = quota ? Math.max(0, quota.left) : Math.max(0, base - usedToday(r));
  const pct = Math.max(0, Math.min(100, (100 * left) / base));
  const running = !!r.start;
  const live = elapsed(r, now);
  const liveCost = cost(r, now);
  const low = !!quota && left <= 120;
  const out = !!quota && left <= 0;

  const go = (tier) => {
    setMsg('');
    a.setRig((x) => {
      let n = switchTier(x, tier);
      n = tier === 'vultr' ? startSession(n) : stopSession(n);
      return n;
    });
    if (tier === 'vultr' && !r.url) setMsg('Rented GPU is the engine now. Add its address under Setup → Your own GPU so the models can use it.');
    else if (tier === 'vultr') setMsg('Rented GPU is the engine now.');
    else setMsg('Back on free ZeroGPU.');
  };

  const today = usedToday(r);
  const recent = Object.entries(r.days).sort().slice(-7);

  return (
    <div className="gpuadmin">
      <div className="gpuhead">
        <h2>GPU admin</h2>
        <p className="note">Two engines, one hand-off. Free ZeroGPU first; when the day's free time runs low it offers the rented box, and the rented box is stopped again the moment you switch back.</p>
      </div>

      <div className="gpugrid">
        <section className={`gpucard${r.tier === 'zero' ? ' on' : ''}`}>
          <div className="lab"><b>1 · ZeroGPU — free</b><span>{r.tier === 'zero' ? 'in use' : 'standby'}</span></div>
          <p className="big num">{clock(left)} <small>left today</small></p>
          <div className="meter" role="img" aria-label={`${Math.round(pct)}% of the free GPU time left`}><i style={{ width: `${pct}%` }} /></div>
          <dl className="gpukey">
            <div><dt>Daily allowance</dt><dd className="num">{clock(base)}</dd></div>
            <div><dt>Spent today</dt><dd className="num">{clock(today)}</dd></div>
            <div><dt>Resets</dt><dd className="num">{quota?.resets ? hhmm(quota.resets) : a.auth ? 'today' : '—'}</dd></div>
          </dl>
          {!a.auth && <p className="note">Sign in under Setup to see the live quota and let the meter track it.</p>}
          <button className="soft" aria-pressed={r.tier === 'zero'} disabled={r.tier === 'zero'} onClick={() => go('zero')}>Use free GPU</button>
        </section>

        <section className={`gpucard${r.tier === 'vultr' ? ' on' : ''}`}>
          <div className="lab"><b>2 · {r.label} — rented</b><span>{running ? 'running' : 'stopped'}</span></div>
          <p className="big num">{clock(live)} <small>{running ? 'this session' : 'last session'}</small></p>
          <div className="meter run-meter" role="img" aria-label="rented session meter"><i style={{ width: running ? `${Math.min(100, (live % 3600) / 36)}%` : '0%' }} /></div>
          <dl className="gpukey">
            <div><dt>Rate</dt><dd className="num">{money(r.rate)}/hr</dd></div>
            <div><dt>This session</dt><dd className="num">{money(liveCost)}</dd></div>
            <div><dt>Lifetime</dt><dd className="num">{money(r.spend + liveCost)}</dd></div>
          </dl>
          <button className="soft" aria-pressed={r.tier === 'vultr'} disabled={r.tier === 'vultr'} onClick={() => go('vultr')}>Hand off to rented</button>
        </section>

        <section className={`gpucard${r.tier === 'vultr-inference' ? ' on' : ''}`}>
          <div className="lab"><b>3 · Vultr Inference API</b><span>{r.tier === 'vultr-inference' ? 'active' : 'standby'}</span></div>
          <p className="big"><small>Pay per use — no monthly fee</small></p>
          <dl className="gpukey">
            <div><dt>Models</dt><dd className="num">48</dd></div>
            <div><dt>Image</dt><dd>MiniMax H3 · Z-Image Turbo · MOSS-Image</dd></div>
            <div><dt>Video</dt><dd>Wan 2.2 · MiniMax H3</dd></div>
          </dl>
          <button className="soft" aria-pressed={r.tier === 'vultr-inference'} disabled={r.tier === 'vultr-inference'} onClick={() => go('vultr-inference')}>Use Inference API</button>
        </section>
      </div>

      {(low || (running && r.tier === 'vultr') || r.tier === 'vultr-inference') && (
        <div className="warn handoff">
          <span>{out ? 'Free GPU time is out for today.' : low ? `Free GPU time is nearly out — ${clock(left)} left.` : r.tier === 'vultr-inference' ? 'Vultr Inference API is active (pay per use).' : 'The rented GPU is running.'}</span>
          {r.tier === 'zero'
            ? <button className="soft" onClick={() => go('vultr-inference')}>Use Inference API instead</button>
            : <button className="soft" onClick={() => go('zero')}>{r.tier === 'vultr-inference' ? 'Switch to free GPU' : 'Stop the rented box'}</button>}
        </div>
      )}
      {msg && <p className="note" role="status">{msg}</p>}

      <h3>Settings</h3>
      <label className="field"><span>Name</span><input value={r.label} onChange={(e) => a.setRig({ label: e.target.value })} /></label>
      <label className="field"><span>Rate</span><input className="num" type="number" step="0.01" min="0" value={r.rate} onChange={(e) => a.setRig({ rate: Math.max(0, +e.target.value || 0) })} /></label>
      <label className="field"><span>Address</span><input value={r.url} placeholder="http://127.0.0.1:7860" onChange={(e) => a.setRig({ url: e.target.value })} /></label>
      <p className="note">The address is the rented box's Gradio app — the same one you enter under Setup → Your own GPU. Reaching it through an SSH tunnel keeps it off the open internet.</p>

      <h3>Today, and the last week</h3>
      <ul className="lib">
        {recent.length === 0 && <li><div><b>Nothing spent yet</b><small>The meter starts when the free GPU is first used.</small></div></li>}
        {recent.map(([d, s]) => <li key={d}><div><b className="num">{d}</b><small>free GPU used</small></div><span className="num">{clock(s)}</span></li>)}
      </ul>

      <h3>Sessions on the rented box</h3>
      <ul className="lib">
        {r.sessions.length === 0 && <li><div><b>No rented sessions yet</b><small>Start one with “Hand off to rented”.</small></div></li>}
        {r.sessions.map((s) => <li key={s.at}><div><b className="num">{hhmm(s.at)}</b><small>ran {clock(s.seconds)}</small></div><span className="num">{money(s.cost)}</span></li>)}
      </ul>

      <h3>Log</h3>
      <ul className="lib">
        {r.log.length === 0 && <li><div><b>Quiet so far</b><small>Hand-offs and sessions show up here.</small></div></li>}
        {r.log.map((l, i) => <li key={`${l.at}-${i}`}><div><b>{l.text}</b><small className="num">{hhmm(l.at)}</small></div></li>)}
      </ul>
    </div>
  );
}
