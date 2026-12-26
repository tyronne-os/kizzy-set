// The two keys for the free/rented compute, and a real test for each.
//   Kaggle — a single API token (starts with KGAT_), used to run a notebook.
//   ngrok  — an authtoken, used to tunnel the notebook back to this page.
// Kept in this browser only. Nothing is uploaded anywhere.
const K = 'kizzy.tokens';

export const loadTokens = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
export const saveTokens = (t) => { try { localStorage.setItem(K, JSON.stringify(t)); } catch { /* storage off */ } };
export const clearTokens = () => { try { localStorage.removeItem(K); } catch { /* storage off */ } };

// Ask Kaggle whether this token is good. Its API echoes our origin, so the browser can call it.
export async function testKaggle(token) {
  const t = String(token || '').trim();
  if (!t) return { ok: false, msg: 'Paste your Kaggle API token first.' };
  if (!/^KGAT_/.test(t)) return { ok: false, msg: 'That does not look like a Kaggle token — it starts with KGAT_.' };
  try {
    const r = await fetch('https://www.kaggle.com/api/v1/datasets/list?pageSize=1', { headers: { Authorization: `Bearer ${t}` } });
    if (r.ok) return { ok: true, msg: 'Kaggle connected — the token works.' };
    if (r.status === 401 || r.status === 403) return { ok: false, msg: 'Kaggle rejected that token. Make one at kaggle.com/settings/api.' };
    return { ok: false, msg: `Kaggle answered ${r.status}. Try again.` };
  } catch { return { ok: false, msg: "Couldn't reach Kaggle from the browser." }; }
}

// Ask ngrok whether this authtoken is good.
export async function testNgrok(token) {
  const t = String(token || '').trim();
  if (!t) return { ok: false, msg: 'Paste your ngrok authtoken first.' };
  try {
    const r = await fetch('https://api.ngrok.com/credentials', { headers: { Authorization: `Bearer ${t}`, 'Ngrok-Version': '2' } });
    if (r.ok) return { ok: true, msg: 'ngrok connected — the token works.' };
    if (r.status === 401 || r.status === 403) return { ok: false, msg: 'ngrok rejected that token. Copy it from dashboard.ngrok.com.' };
    return { ok: false, msg: `ngrok answered ${r.status}. Try again.` };
  } catch { return { ok: false, msg: "Couldn't reach ngrok from the browser." }; }
}
