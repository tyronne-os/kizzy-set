"""Private relay between Kizzy Set and NVIDIA's model APIs, which don't accept calls from web pages.
Keys arrive with each request, are used once and are never written down or logged."""
import json
import re

import gradio as gr
import httpx

HOSTED = "https://integrate.api.nvidia.com/v1"
NOT_CHAT = re.compile(r"embed|rerank|guard|safety|reward|retriev|clip|parse|deplot|detector|pii|ocr|translate|riva|tts|asr|diffusion|flux|cosmos|vila|genmol|esm|fold|weather|bge|gliner|calibration", re.I)
SPEECH = re.compile(r"personaplex|voicechat|speech|magpie|tts|riva|audio|voice", re.I)


def base(url):
    url = (url or "").strip().rstrip("/")
    if not url:
        return HOSTED
    if not re.match(r"^https://[\w.-]+(:\d+)?(/[\w./-]*)?$", url):
        raise gr.Error("Use an https address for your own NIM server.")
    return url


def fail(r):
    try:
        d = r.json()
        msg = d.get("detail") or d.get("title") or (d.get("error") or {}).get("message") or ""
    except Exception:
        msg = ""
    why = {401: "NVIDIA didn't accept this key.", 403: "This key isn't allowed to use that model.", 404: "That model isn't available to this key.", 429: "NVIDIA's rate limit was reached. Wait a minute."}.get(r.status_code, f"NVIDIA answered with an error ({r.status_code}).")
    return gr.Error(f"{why} {str(msg)[:200]}".strip())


def send(method, url, key, **kw):
    key = (key or "").strip()
    if not re.match(r"^[\w.\-]{16,400}$", key):
        raise gr.Error("That doesn't look like an NVIDIA API key.")
    try:
        r = httpx.request(method, url, headers={"Authorization": f"Bearer {key}", "Accept": "application/json"}, timeout=120, **kw)
    except httpx.HTTPError as e:
        raise gr.Error(f"Couldn't reach NVIDIA: {type(e).__name__}.")
    if r.status_code != 200:
        raise fail(r)
    return r.json()


IMAGE = re.compile(r"flux|stable-diffusion|sdxl|sd3|qwen-image|sana|image|trellis|diffusion", re.I)
VIDEO = re.compile(r"cosmos3|cosmos-|wan2|animate|video|lipsync|eyecontact|relight|vsr|ltx", re.I)
SEE = re.compile(r"omni|vila|vl\b|-vl|vision|cosmos-reason|inkling|step-5|qwen4|glm-5|minimax-m3", re.I)


def prove(key, url, ids):
    """NVIDIA's model list is public, so listing proves nothing about the key.
    Ask for one token from a small chat model: only a real key gets an answer."""
    pool = [i for i in ids if not NOT_CHAT.search(i) and not SPEECH.search(i)]
    pick = next((i for i in pool if re.search(r"4b|8b|flash|mini|nano|bolt", i, re.I)), pool[0] if pool else None)
    if not pick:
        raise gr.Error("NVIDIA listed no chat models, so this key can't be checked.")
    r = httpx.post(f"{base(url)}/chat/completions", headers={"Authorization": f"Bearer {key.strip()}", "Accept": "application/json"}, json={"model": pick, "messages": [{"role": "user", "content": "hi"}], "max_tokens": 1}, timeout=60)
    if r.status_code in (401, 403):
        raise fail(r)


def models(key: str, url: str = "") -> dict:
    ids = sorted({m["id"] for m in send("GET", f"{base(url)}/models", key).get("data", []) if m.get("id")})
    prove(key, url, ids)
    return {
        "chat": [i for i in ids if not NOT_CHAT.search(i) and not SPEECH.search(i)],
        "speech": [i for i in ids if SPEECH.search(i)],
        "image": [i for i in ids if IMAGE.search(i) and not VIDEO.search(i)],
        "video": [i for i in ids if VIDEO.search(i)],
        "see": [i for i in ids if SEE.search(i)],
        "all": ids,
    }


def chat(key: str, model: str, messages: list, url: str = "", max_tokens: int = 3000) -> dict:
    msgs = json.loads(messages) if isinstance(messages, str) else messages
    d = send("POST", f"{base(url)}/chat/completions", key, json={"model": model, "messages": msgs, "max_tokens": int(max_tokens), "temperature": 0.6})
    m = (d.get("choices") or [{}])[0].get("message") or {}
    return {"text": m.get("content") or m.get("reasoning_content") or ""}


with gr.Blocks(title="NVIDIA relay for Kizzy Set", analytics_enabled=False) as demo:
    gr.Markdown("# NVIDIA relay for Kizzy Set\nPrivate helper. Kizzy Set uses it to reach NVIDIA's models with the key you enter there. Keys are not stored.")
    gr.api(models, api_name="models")
    gr.api(chat, api_name="chat")

if __name__ == "__main__":
    demo.launch(show_error=True)
