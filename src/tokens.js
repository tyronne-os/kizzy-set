// Keys for the rented/free compute: a Kaggle account (to run a notebook) and an
// ngrok token (to tunnel it back here). Kept in this browser only; nothing is uploaded.
const K = 'kizzy.tokens';

export const loadTokens = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
export const saveTokens = (t) => { try { localStorage.setItem(K, JSON.stringify(t)); } catch { /* storage off */ } };
export const clearTokens = () => { try { localStorage.removeItem(K); } catch { /* storage off */ } };

// Ready when both Kaggle fields are filled, so the UI can say so plainly.
export const kaggleReady = (t) => !!(t && t.kaggleUser && t.kaggleKey);
export const ngrokReady = (t) => !!(t && t.ngrok);
