---
title: PersonaPlex for HOLLA
emoji: 🎙️
colorFrom: purple
colorTo: red
sdk: gradio
sdk_version: 6.31.0
python_version: "3.12"
app_file: app.py
pinned: false
short_description: The talking brain behind HOLLA in Kizzy Set
---
# PersonaPlex for HOLLA

Runs [nvidia/personaplex-7b-v1](https://huggingface.co/nvidia/personaplex-7b-v1) one turn at a time on ZeroGPU.

Setup, once:
1. Open the model page above and accept NVIDIA's terms.
2. In this Space, open Settings, then Variables and secrets, and add a secret named `HF_TOKEN` with a read token.

The model is under the NVIDIA Open Model License. The code it uses is [NVIDIA/personaplex](https://github.com/NVIDIA/personaplex), MIT.
