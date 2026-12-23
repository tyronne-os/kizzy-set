// One clock drives every visible player, so all clips stay on the same frame.
import { useEffect, useRef, useState, useMemo } from 'react';
export function useTransport() {
  const vids = useRef(new Map()); const st = useRef({ t: 0, playing: false, rate: 1, loop: true, dur: 0 });
  const [ui, setUi] = useState({ t: 0, playing: false, rate: 1, loop: true, dur: 0 });
  const api = useMemo(() => {
    const s = st.current; const each = (f) => vids.current.forEach((v) => v && v.readyState > 0 && f(v));
    const push = () => setUi({ ...s });
    const dur = () => { let d = 0; each((v) => { if (Number.isFinite(v.duration)) d = Math.max(d, v.duration); }); s.dur = d; return d; };
    const place = (hard) => each((v) => { const x = Math.min(s.t, Math.max(0, v.duration - 0.001)); if (hard || Math.abs(v.currentTime - x) > 0.12) v.currentTime = x; });
    return {
      reg: (id, el) => { if (el) vids.current.set(id, el); else vids.current.delete(id); },
      els: vids.current, state: s,
      play() { if (!dur()) { s.want = true; return; } s.want = false; if (s.t >= s.dur - 0.03) s.t = 0; s.playing = true; place(true); each((v) => { v.playbackRate = s.rate; if (v.duration > s.t) v.play().catch(() => {}); }); push(); },
      pause() { s.playing = false; s.want = false; each((v) => v.pause()); place(true); push(); },
      toggle() { s.playing ? this.pause() : this.play(); },
      seek(t) { dur(); s.t = Math.min(Math.max(0, t), s.dur || 0); place(true); push(); },
      step(n) { this.pause(); this.seek(Math.round(s.t * 24) / 24 + n / 24 + 0.0001); },
      rate(r) { s.rate = r; each((v) => { v.playbackRate = r; }); push(); },
      loop() { s.loop = !s.loop; push(); },
      ready() { dur(); if (s.playing || s.want) this.play(); else { place(true); push(); } },
      tick(dt) {
        if (!s.playing) return; s.t += dt * s.rate; dur();
        if (s.t >= s.dur) { if (s.loop) { s.t = 0; this.play(); } else { s.t = s.dur; this.pause(); } return; }
        each((v) => { if (s.t < v.duration - 0.05 && v.paused) v.play().catch(() => {}); }); place(false); push();
      },
    };
  }, []);
  useEffect(() => { let id; let last = performance.now(); const f = (n) => { api.tick(Math.min(0.25, (n - last) / 1000)); last = n; id = requestAnimationFrame(f); }; id = requestAnimationFrame(f); return () => cancelAnimationFrame(id); }, [api]);
  return [ui, api];
}
