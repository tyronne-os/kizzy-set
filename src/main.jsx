import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import '@xyflow/react/dist/style.css';
import './styles.css';
import { loadSession, kept } from './session.js';
import { decode } from './holla.js';
import App from './App.jsx';

await loadSession();
if (kept['holla.items']) kept['holla.items'] = (await Promise.all(kept['holla.items'].map(async (x) => { try { return { ...x, buf: await decode(x.blob) }; } catch { return null; } }))).filter(Boolean);
createRoot(document.getElementById('root')).render(<App />);
