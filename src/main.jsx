import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import '@xyflow/react/dist/style.css';
import './styles.css';
import { loadSession, kept } from './session.js';
import { decode } from './holla.js';
import App from './App.jsx';

// One-time clean-out (2026-12-27): every saved NVIDIA / Kaggle / ngrok / Vultr key and any pasted
// Hugging Face token from before is dead. Remove them so nothing stale is re-checked or sent.
// Hugging Face now works by sign-in only; a saved login without an expiry was a pasted token.
const RESET = 'kizzy.keyreset.20261227';
try {
  if (!localStorage.getItem(RESET)) {
    for (const k of ['holla.nvidia', 'kizzy.tokens']) { localStorage.removeItem(k); sessionStorage.removeItem(k); }
    for (const st of [localStorage, sessionStorage]) { try { const a = JSON.parse(st.getItem('dailies.auth')); if (a && !a.exp) st.removeItem('dailies.auth'); } catch { st.removeItem('dailies.auth'); } }
    localStorage.setItem(RESET, '1');
  }
} catch { /* storage off */ }

await loadSession();
if (kept['holla.items']) kept['holla.items'] = (await Promise.all(kept['holla.items'].map(async (x) => { try { return { ...x, buf: await decode(x.blob) }; } catch { return null; } }))).filter(Boolean);
createRoot(document.getElementById('root')).render(<App />);
