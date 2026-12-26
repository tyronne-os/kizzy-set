---
<!-- Kizzy Set Parlor Theme -->
title: Kizzy Set
emoji: 🎬
colorFrom: purple
colorTo: red
sdk: static
app_file: dist/index.html
pinned: false
hf_oauth: true
hf_oauth_expiration_minutes: 480
hf_oauth_scopes:
  - inference-api
  - read-repos
short_description: One prompt, up to four video models, plus voices
---
# Kizzy Set

A private film studio in the browser. Send one prompt to up to four AI video models, compare the takes side by side, and give the result a voice in **HOLLA**, the built-in voice studio.

- Live app (private): https://huggingface.co/spaces/AIBRUH/KizzySet
- Start here if you're picking up the project: [HANDOFF.md](HANDOFF.md)
- What's next: [TODO.md](TODO.md)

```bash
npm install
npm run dev      # local
npm run build    # writes dist/
```

The Space serves `dist/` as it stands — there is no build step on Hugging Face — so **run `npm run build` and commit `dist/` after any change** you want live.

No keys live in this repository, and none should be added.
