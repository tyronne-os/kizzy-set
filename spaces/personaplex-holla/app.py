"""PersonaPlex turn-by-turn, for the HOLLA page in Kizzy Set. NVIDIA's model runs on ZeroGPU."""
import os
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

os.environ.setdefault("NO_TORCH_COMPILE", "1")
SHA = "5eaf65760b25b076478166b62a7b84c44bb81124"
try:
    import moshi.offline  # noqa: F401
except ImportError:  # the package pins old library versions, so it goes in without them
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "--no-deps", f"git+https://github.com/NVIDIA/personaplex.git@{SHA}#subdirectory=moshi"], check=True)

import spaces  # noqa: E402
import gradio as gr  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402
import sentencepiece  # noqa: E402
import sphn  # noqa: E402
from huggingface_hub import hf_hub_download  # noqa: E402
from moshi import offline as pp  # noqa: E402
from moshi.models import LMGen, loaders  # noqa: E402

REPO = "nvidia/personaplex-7b-v1"
DEVICE = "cuda"
VOICES = [f"NATF{i}" for i in range(4)] + [f"NATM{i}" for i in range(4)] + [f"VARF{i}" for i in range(5)] + [f"VARM{i}" for i in range(5)]
SETUP = f"PersonaPlex isn't set up yet. 1) Accept NVIDIA's terms at huggingface.co/{REPO}. 2) In this Space's Settings, add a secret named HF_TOKEN holding a read token."
S = {"error": None}


def load():
    get = lambda f: hf_hub_download(REPO, f, token=os.environ.get("HF_TOKEN"))  # noqa: E731
    voices = Path(get("voices.tgz"))
    out = Path(tempfile.gettempdir()) / "pp"
    with tarfile.open(voices) as t:
        t.extractall(out, filter="data")
    S["voices"] = out / "voices"
    S["tok"] = sentencepiece.SentencePieceProcessor(get(loaders.TEXT_TOKENIZER_NAME))
    weights = get(loaders.MIMI_NAME)
    S["mimi"], S["mimi2"] = (loaders.get_mimi(weights, "cpu").to(DEVICE) for _ in range(2))
    S["lm"] = loaders.get_moshi_lm(get(loaders.MOSHI_NAME), device="cpu").eval().to(DEVICE)


try:
    load()
except Exception as e:  # keep the page up so it can say what's missing
    print("load failed:", repr(e))
    S["error"] = SETUP if any(x in repr(e) for x in ("401", "403", "Gated", "gated", "Unauthorized")) else f"PersonaPlex didn't load: {type(e).__name__}. See this Space's logs."


def status():
    return S["error"] or "ready"


def gpu_time(audio, persona="", voice="NATF2", voice_audio=None, reply_seconds=14, seed=-1):
    try:
        heard = sphn.durations([audio])[0] or 10
    except Exception:
        heard = 10
    return int(min(120, 30 + 1.2 * (min(heard, 45) + reply_seconds)))


@spaces.GPU(duration=gpu_time)
def run(audio, persona, voice, voice_audio, reply_seconds, seed):
    mimi, mimi2, tok = S["mimi"], S["mimi2"], S["tok"]
    seed = int(seed)
    pp.seed_all(seed if seed >= 0 else int.from_bytes(os.urandom(3), "little"))
    sr = int(mimi.sample_rate)
    gen = LMGen(S["lm"], audio_silence_frame_cnt=int(0.5 * mimi.frame_rate), sample_rate=sr, device=DEVICE, frame_rate=mimi.frame_rate, use_sampling=True, temp=0.8, temp_text=0.7, top_k=250, top_k_text=25, prefill_system_prompt=True, pin_system_prompt=True, max_pinned_frames=512)
    frame = int(sr / mimi.frame_rate)
    for m in (mimi, mimi2, gen):
        m.streaming_forever(1)
    pp.warmup(mimi, mimi2, gen, DEVICE, frame)
    if voice_audio:  # any saved voice: up to 12 seconds of it
        pcm = pp.lm_load_audio(voice_audio, sr)[:1, : 12 * sr]
        clip = tempfile.NamedTemporaryFile(suffix=".wav", delete=False).name
        sphn.write_wav(clip, pcm[0].astype(np.float32), sr)
        gen.load_voice_prompt(clip)
    else:
        gen.load_voice_prompt_embeddings(str(S["voices"] / f"{voice if voice in VOICES else 'NATF2'}.pt"))
    gen.text_prompt_tokens = tok.encode(pp.wrap_with_system_tags(persona))[:280]
    for m in (mimi, mimi2, gen):
        m.reset_streaming()
    gen.step_system_prompts(mimi)
    mimi.reset_streaming()

    user = pp.lm_load_audio(audio, sr)[:1, -45 * sr:]
    heard = user.shape[-1]
    feed = np.concatenate([user, np.zeros((1, int(reply_seconds) * sr), dtype=user.dtype)], axis=1)
    start = max(0, heard - int(0.4 * sr))
    pcm_out, words, at, spoke, quiet = [], [], 0, False, 0
    for codes in pp.lm_encode_from_sphn(mimi, pp.lm_iterate_audio(feed, sample_interval_size=frame, pad=True), max_batch=1):
        for c in range(codes.shape[-1]):
            tokens = gen.step(codes[:, :, c: c + 1])
            at += frame
            if tokens is None:
                continue
            pcm = pp.decode_tokens_to_pcm(mimi, mimi2, gen, tokens)
            if at < start:
                continue
            pcm_out.append(pcm)
            t = tokens[0, 0, 0].item()
            if t > 3:
                words.append(tok.id_to_piece(t).replace("\u2581", " "))
            loud = float(np.sqrt(np.mean(pcm ** 2))) > 0.006
            spoke, quiet = spoke or loud, 0 if loud else quiet + 1
        if spoke and at > heard and quiet > 1.6 * mimi.frame_rate:
            break  # it has finished its reply
    return sr, np.concatenate(pcm_out) if pcm_out else np.zeros(sr, np.float32), "".join(words).strip()


def talk(audio, persona, voice="NATF2", voice_audio=None, reply_seconds=14, seed=-1):
    if S["error"]:
        raise gr.Error(S["error"])
    if not audio:
        raise gr.Error("Record or upload something for PersonaPlex to answer.")
    persona = (persona or "").strip()[:1200] or "You enjoy having a good conversation."
    sr, pcm, text = run(audio, persona, voice, voice_audio, max(4, min(25, int(reply_seconds))), seed)
    return (sr, (np.clip(pcm, -1, 1) * 32767).astype(np.int16)), text


with gr.Blocks(title="PersonaPlex for HOLLA") as demo:
    gr.Markdown("# PersonaPlex for HOLLA\nThe talking brain behind the HOLLA page in Kizzy Set. It hears you, then answers in the voice you give it.")
    state = gr.Textbox(label="Status", interactive=False)
    with gr.Row():
        with gr.Column():
            a = gr.Audio(type="filepath", label="You")
            p = gr.Textbox(label="Persona", value="You enjoy having a good conversation.", lines=3)
            v = gr.Dropdown(VOICES, value="NATF2", label="Built-in voice")
            va = gr.Audio(type="filepath", label="Or a voice sample to speak in")
            r = gr.Slider(4, 25, 14, step=1, label="Longest reply, seconds")
            s = gr.Number(-1, label="Seed", precision=0)
            go = gr.Button("Answer", variant="primary")
        with gr.Column():
            out = gr.Audio(label="Reply")
            txt = gr.Textbox(label="What it said")
    go.click(talk, [a, p, v, va, r, s], [out, txt], api_name="talk")
    demo.load(status, None, state, api_name="status")

if __name__ == "__main__":
    demo.launch()
