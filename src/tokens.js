// The two keys for the free/rented compute, and a real test for each.
//   Kaggle — a single API token (starts with KGAT_), used to run a notebook.
//   ngrok  — an API key (testable) or an authtoken (what the agent uses).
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
    if (r.ok) return { ok: true, msg: 'Kaggle connected — the token works.', kaggle: t };
    if (r.status === 401 || r.status === 403) return { ok: false, msg: 'Kaggle rejected that token. Make one at kaggle.com/settings/api.' };
    return { ok: false, msg: `Kaggle answered ${r.status}. Try again.` };
  } catch { return { ok: false, msg: "Couldn't reach Kaggle from the browser." }; }
}

// ngrok has two different secrets. An API key authenticates the API and can be
// checked here; an authtoken only authenticates the agent, so ngrok's API cannot
// confirm it. An API key is also better: it lets us read back your authtoken.
export async function testNgrok(key) {
  const t = String(key || '').trim();
  if (!t) return { ok: false, msg: 'Paste your ngrok key first.' };
  try {
    const r = await fetch('https://api.ngrok.com/credentials', { headers: { Authorization: `Bearer ${t}`, 'Ngrok-Version': '2' } });
    if (r.ok) {
      let token = null;
      try { const j = await r.json(); token = j?.credentials?.[0]?.token || null; } catch { /* no body */ }
      return { ok: true, msg: token ? 'ngrok connected — your authtoken was read back too.' : 'ngrok connected — the API key works.', ngrok: t, authtoken: token };
    }
    if (r.status === 401 || r.status === 403 || r.status === 404) {
      // Not an API key. If it is shaped like an authtoken, accept it as one.
      if (/^[A-Za-z0-9_]{30,}$/.test(t)) return { ok: true, soft: true, ngrok: '', authtoken: t, msg: 'Saved as your authtoken. ngrok\u2019s API cannot check an authtoken, so it is proven when the tunnel starts. For a live check, paste an API key from dashboard.ngrok.com/api-keys.' };
      return { ok: false, msg: 'ngrok did not accept that. Use an API key from dashboard.ngrok.com/api-keys.' };
    }
    return { ok: false, msg: `ngrok answered ${r.status}. Try again.` };
  } catch { return { ok: false, msg: "Couldn't reach ngrok from the browser." }; }
}
