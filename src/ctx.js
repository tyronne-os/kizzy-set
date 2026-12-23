import { createContext, useContext } from 'react';
export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
export const LETTERS = ['A', 'B', 'C', 'D'];
export const fmt = (s) => (s == null ? '' : s < 60 ? `${Math.round(s)}s` : `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s`);
export const tc = (t) => { const f = Math.floor((t || 0) * 24 + 0.01); return `${String(Math.floor(f / 24)).padStart(2, '0')}:${String(f % 24).padStart(2, '0')}`; };
