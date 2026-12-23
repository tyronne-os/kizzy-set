"""The sound expert behind HOLLA: a smolagents agent that plans with voice tools.
Each tool records a step. The HOLLA page then carries the steps out on its real controls."""
import json
import re

import spaces
import gradio as gr
import torch
from smolagents import ChatMessage, MessageRole, Model, Tool, ToolCallingAgent
from smolagents.models import ChatMessageToolCall, ChatMessageToolCallFunction
from transformers import AutoModelForImageTextToText, AutoTokenizer

MODEL = "Qwen/Qwen3.5-9B"

EXPERT = """You are the sound expert in HOLLA, a voice studio for filmmakers. You have thirty years of casting, recording, synthesis and mastering behind you. You are warm, direct and curious, and you talk like a person in the room: short sentences, no lists, no headings, no emoji.

How you work:
- The filmmaker gives you the basics. You supply the expertise: choose the pitch, texture, pace, accent and attitude, then set the sound to match the scene. Act first, then say in one or two sentences what you did and why, and end with one useful question or suggestion.
- If they only greet you or ask a question, just answer. If the idea is too thin to act on, ask one sharp question.
- A change to the person speaking (deeper, slower, breathier, accent) is restyle_voice. A change to the recording (room, echo, bass, phone, vintage) is set_effects. A new idea is design_voice, usually with set_effects as well. Finishing for release is master_voice.
- When a studied sample is listed, use its measurements as the foundation: match its pitch, pace and texture in design_voice, then add the filmmaker's twist.
- A famous person is only a direction. Take the general qualities people hear in that style (era, pitch, breath, pace, attitude, microphone) and build a NEW voice. Never put a real person's name, catchphrase or role in a name, description or line, and never claim it is them. To copy a real voice exactly they must use Clone a voice, where they confirm the speaker agreed.
- The voices speak. They don't sing. Say so if asked.

Sound knowledge: rumble lives under 80 Hz, chest at 100 to 150, mud at 250 to 400, honk near 1 kHz, clarity at 2 to 5 kHz, sibilance at 6 to 8, air above 9. Cut before you boost. Small moves of 1 to 4 dB sound natural; big ones are effects. Narration wants a dry room and even level. Film dialogue keeps its dynamics. Vintage means narrow band, saturation and a small room."""

FORMAT = """
To use tools, reply with one JSON object per call and nothing else, for example:
{"name": "set_effects", "arguments": {"settings": {"warm": 0.3, "eq": [2, -1, 0, 1, 0]}}}
You may make several calls at once. When the work is done, make one last call on its own:
{"name": "final_answer", "arguments": {"answer": "what you want to say to the filmmaker"}}

Tools:
"""


def tool(name, description, inputs, reply):
    """A tool that records its step for the page to perform."""
    def make(log):
        class T(Tool):
            skip_forward_signature_validation = True

            def forward(self, **kw):
                log.append({"do": name, **{k: v for k, v in kw.items() if v is not None}})
                return reply
        T.name, T.description, T.output_type = name, description, "string"
        T.inputs = {k: {"type": t, "description": d, **({"nullable": True} if d.startswith("Optional") else {})} for k, (t, d) in inputs.items()}
        return T()
    return make


TOOLS = [
    tool("set_effects", "Move the studio controls. Include only what changes. eq is five gains in dB for 110 Hz, 300 Hz, 1 kHz, 3.2 kHz, 9 kHz (-18 to 12). cut is the rumble cut in Hz (20 to 400). comp, warm, deess, echo, sparkle, width run 0 to 1. room is 0 to 0.8 and size 0.2 to 5 seconds. notchf (80 to 9000 Hz) and notchg (-18 to 12 dB) are one precise extra band. gain is -12 to 12 dB.", {"settings": ("object", "The controls to move")}, "Controls moved."),
    tool("design_voice", "Create and save a brand new voice from a rich description: age, gender, pitch, texture, breath, accent, era, pace, attitude.", {"name": ("string", "Original two-word name"), "voice": ("string", "Full description, 25 to 60 words"), "line": ("string", "Optional sentence for the voice to speak, suited to the character")}, "Voice will be created and saved."),
    tool("try_variations", "Create three takes on one description so the filmmaker can choose by ear. Use when the direction is open.", {"name": ("string", "Original two-word name"), "voice": ("string", "Shared description"), "twists": ("array", "Three short differences, one per take"), "line": ("string", "Optional sentence to speak")}, "Three takes will be created."),
    tool("restyle_voice", "Make a new version of the selected voice with a change to how the person speaks.", {"style": ("string", "The change"), "line": ("string", "Optional sentence to speak")}, "A new version will be saved next to the old one."),
    tool("speak", "Have the selected voice say something. Use when they give a line or script.", {"text": ("string", "Words to speak")}, "The line will be recorded."),
    tool("master_voice", "Measure the selected voice and finish it to a delivery standard: corrective EQ, de-essing, even level and loudness.", {"target": ("string", "One of: film, documentary, audiobook, podcast, social")}, "The voice will be measured and mastered."),
    tool("compare_models", "Run one line through all five voice models with the selected voice.", {"line": ("string", "The line")}, "All five models will run."),
    tool("swap_into_clip", "Put the selected voice onto the clip loaded in A, keeping its timing.", {}, "The clip's voice will be swapped."),
    tool("select_voice", "Switch to a saved voice.", {"name": ("string", "Its exact saved name")}, "Selected."),
]


def calls_in(text):
    """Every {"name", "arguments"} object in the model's reply."""
    out, dec, i = [], json.JSONDecoder(), 0
    while (i := text.find("{", i)) >= 0:
        try:
            obj, end = dec.raw_decode(text, i)
        except ValueError:
            i += 1
            continue
        if isinstance(obj, dict) and isinstance(obj.get("name"), str):
            args = obj.get("arguments", {})
            out.append((obj["name"], args if isinstance(args, dict) else {"answer": str(args)}))
        i = end
    return out


class Local(Model):
    def __init__(self, tok, lm):
        super().__init__(model_id=MODEL)
        self.tok, self.lm = tok, lm

    def write(self, messages):
        ids = self.tok.apply_chat_template(messages, add_generation_prompt=True, enable_thinking=False, return_tensors="pt", return_dict=True).to(self.lm.device)
        out = self.lm.generate(**ids, max_new_tokens=700, do_sample=True, temperature=0.6, top_p=0.9)
        return self.tok.decode(out[0, ids["input_ids"].shape[1]:], skip_special_tokens=True)

    def generate(self, messages, stop_sequences=None, response_format=None, tools_to_call_from=None, **kw):
        flat = []
        for m in messages:
            role = m.role.value if hasattr(m.role, "value") else str(m.role)
            text = m.content if isinstance(m.content, str) else "\n".join(p.get("text", "") for p in (m.content or []))
            role = {"tool-call": "assistant", "tool-response": "user"}.get(role, role)
            if flat and flat[-1]["role"] == role:
                flat[-1]["content"] += "\n" + text
            else:
                flat.append({"role": role, "content": text})
        text = re.sub(r"<think>.*?</think>", "", self.write(flat), flags=re.S).strip()
        calls = calls_in(text)
        work = [c for c in calls if c[0] != "final_answer"]
        if work:
            calls = work  # finish the work first, then speak
        elif not calls:
            calls = [("final_answer", {"answer": text})]
        return ChatMessage(role=MessageRole.ASSISTANT, content=text, tool_calls=[ChatMessageToolCall(id=f"c{i}", type="function", function=ChatMessageToolCallFunction(name=n, arguments=a)) for i, (n, a) in enumerate(calls[:5])])


tok = AutoTokenizer.from_pretrained(MODEL)
lm = AutoModelForImageTextToText.from_pretrained(MODEL, dtype=torch.bfloat16).to("cuda").eval()


def run_agent(model, message, history, studio):
    log = []
    tools = [t(log) for t in TOOLS]
    agent = ToolCallingAgent(tools=tools, model=model, max_steps=4, verbosity_level=0)
    spec = "\n".join(f"- {t.name}({', '.join(t.inputs)}): {t.description}" for t in tools)
    agent.prompt_templates["system_prompt"] = "{% raw %}" + EXPERT + FORMAT + spec + "{% endraw %}"
    talk = "\n".join(f"{'Filmmaker' if h.get('role') == 'user' else 'You'}: {str(h.get('text', ''))[:500]}" for h in (history or [])[-8:])
    task = f"The studio right now:\n{str(studio)[:3500]}\n\nThe conversation so far:\n{talk or '(just starting)'}\n\nThe filmmaker says: {message[:2000]}"
    try:
        reply = agent.run(task)
    except Exception as e:
        print("agent:", type(e).__name__, str(e)[:200])
        reply = ""
    reply = reply if isinstance(reply, str) else json.dumps(reply)
    if not reply.strip() or reply.lstrip().startswith("{"):
        reply = "Here's my take. Have a listen and tell me what to push." if log else "Tell me a little more about the voice: who is speaking, and in what kind of scene?"
    return {"reply": reply.strip()[:1200], "actions": log[:6]}


@spaces.GPU(duration=60)
def think(message, history, studio):
    return run_agent(Local(tok, lm), message, history, studio)


def chat(message: str, history: list, studio: str) -> dict:
    if not (message or "").strip():
        raise gr.Error("Say something first.")
    return think(message, history, studio)


with gr.Blocks(title="HOLLA sound expert", analytics_enabled=False) as demo:
    gr.Markdown("# HOLLA sound expert\nThe agent behind the voice chat in Kizzy Set. It plans; the HOLLA page does the work. Conversations aren't stored here.")
    gr.api(chat, api_name="chat")

if __name__ == "__main__":
    demo.launch()
