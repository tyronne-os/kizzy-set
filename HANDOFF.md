# Kizzy Set handoff

Written December 22, 2026, at the end of phase 1. Current version: **1.2.0** (see `CHANGELOG.md`).

- Code: https://github.com/tyronne-os/kizzy-set (private)
- Live app: https://huggingface.co/spaces/AIBRUH/KizzySet (private)

The two hold the same files, but a push to GitHub does not update the Space by itself; see Deploying.

## What this project is

Kizzy Set is a private AI film studio that runs in a web browser. It has two pages:

1. **Picture.** Write one shot, or start from a photo. The same prompt goes to up to four open video models at once. You watch the takes in sync, judge them blind, score them, and stitch the winners together.
2. **HOLLA.** A voice studio. Clone a voice you have permission to use, invent one by describing it, swap the voice in a finished clip, shape it with EQ and effects, and keep the ones you like in a gallery of faces that speak when you point at them.

The first production is built around **Lulu**, an original AI model: a 35-year-old African American woman in an orange beaded gown, coming down a grand staircase. She is the test case for everything here: a face, dress and voice that must stay the same from every angle and in every clip.

## Why we built it

- **Maximum realism, with sound.** The goal is footage and voices that hold up as film: natural matte skin instead of the glossy AI look, and speech that belongs to the person on screen. Nobody can tell from a leaderboard which model does that for *your* shot. You have to run the same shot through several and look.
- **Low cost.** Trying models one at a time on rented GPUs is slow and expensive. Hugging Face Pro includes 40 minutes of shared GPU time a day, and many model makers publish free demos. Kizzy Set drives those demos from one screen.
- **The hardware on hand is small.** The owner's Dell Precision 5530 has a 4 GB graphics card, far too small for the best video models. The app predicts what that laptop can do, and sends the heavy work elsewhere.
- **Private and owned.** The Space is private, takes and voices are stored in the user's own browser, and there is no server or database to pay for.
- **No code needed.** The user directs in plain words. Expert choices about lenses, lighting, motion and sound are made by the tools and stay visible and editable.

## Best features

### Picture
- **One prompt, up to four models**, laid out solo, A/B, A/B/C, grid of four, wipe or a node board (React Flow). All takes play, pause, step and loop together.
- **Director.** Turns a rough idea into a shot-by-shot prompt with named lenses, light, skin texture, fabric physics, voice and negatives. It keeps a "bible" of Lulu's fixed details, checks its own prompt against it, shows original against directed, and can be challenged to try again.
- **Reference sheet.** Builds one consistent sheet from Lulu's front, side and back photos.
- **Blind judging and scores**, so favorites aren't picked by brand name.
- **Model finder** for the latest and most popular video and chat models on Hugging Face, including GGUF versions, filtered to models that make video with sound.
- **Performance predictions** for the Dell: videos per hour at 5, 10 and 20 seconds. These are estimates.
- **Stitching** of finished takes into one clip with sound.

### HOLLA
- **A sound expert to talk to.** It greets you when HOLLA opens, with no sign-in. Give it the basics, such as "inspired by a 1950s starlet, but deeper and Southern", and it chooses the voice and the engineering, moves the real controls on screen, makes the voice, says why, and asks what's next. Undo is one click.
- **Build on something you heard.** Upload a clip, or paste a YouTube or audiobook link with a minute mark. The app listens to about 15 seconds, measures pitch, pace, texture and tone, and the expert designs a new voice on that foundation.
- **The expert's tools:** design, three takes at once, restyle, speak, 15 studio controls, measure and master to film, documentary, audiobook, podcast or social levels, compare five models, and swap onto a clip.
- **Choice of brain.** The sound expert (Gemma 4), basic rules, Qwen through Hugging Face, any chat model on an NVIDIA NIM or NVIDIA Enterprise key, or PersonaPlex for talking out loud.
- **Voice gallery of faces.** Point at a face to hear the voice. Faces come from a reference photo or an invented portrait.
- **A/B player** that switches while it plays, with matched loudness and a blind test.
- **Voice swap** on a finished clip that is designed to keep the original timing, so lips still match.
- **Five voice models on one line**, side by side: Qwen3-TTS, VoxCPM2, OmniVoice, Fish Audio Drama 3 and Chatterbox.
- **EQ and effects**: five bands plus one precise fix, rumble cut, evening out, warmth, de-essing, room, echo, sparkle, width, a loudness target, and presets such as Documentary and Grand hall.
- **Usage tracking.** Every finished use is logged by project, with a warning when a voice is overused.
- **One-click remix** into a new saved voice.

## Voice ethics built into the product

Keep these when changing the code.

- A sample brought to the expert is **studied, not copied**. Only its measurements reach the expert, and the result is a new voice. An exact clone goes through the permission step.
- Cloning a real person requires stating whose voice it is and confirming they agreed. That record is saved with the voice. The app offers a ready message to ask for permission.
- "Inspired by" a famous person makes a **new** voice from general qualities such as era, pitch and pace. The chat is told never to use the person's name, and `scrub()` in `src/agent.js` removes it if it does.
- Portraits for invented voices ask for an original face that resembles no real person.

## How it fits together

```
Browser (Kizzy Set, static React app)
  |-- public Hugging Face Spaces      video, image and voice models, on the user's own GPU quota
  |-- huggingface-projects/gemma-4-26b-a4b-it   the sound expert, with the 31B version as backup
  |-- router.huggingface.co           Qwen chat and Whisper transcription, when signed in
  |-- AIBRUH/nvidia-relay (private)   passes chat calls to NVIDIA, which blocks calls from web pages
  `-- AIBRUH/personaplex-holla (private, ZeroGPU)   NVIDIA PersonaPlex, one spoken turn at a time
```

There is no backend of our own beyond those two small helpers.

| File | What it does |
|---|---|
| `src/App.jsx` | All state for the Picture page, and the shared context |
| `src/Panel.jsx` | Left panel, logo and tabs |
| `src/Director.jsx`, `src/director.js` | Expert prompt builder and Lulu's bible |
| `src/engine.js` | Calls to Spaces, downloads, chat engines |
| `src/models.js` | Video models and the inputs each expects |
| `src/finder.js`, `src/perf.js`, `src/Extra.jsx` | Model finder, speed predictions, Models and Ask tabs |
| `src/stitch.js` | Joins clips in the browser |
| `src/Holla.jsx` | The HOLLA page: chat, gallery, A/B, model test, effects |
| `src/holla.js` | Audio work, effects, voice model calls, storage, backup |
| `src/agent.js` | The sound expert's briefing, its actions, starting voices, limits on what it may set |
| `src/session.js` | Keeps work through a refresh, and the two-click delete |
| `src/study.js` | Links and minute marks, listening to a tab, measuring a voice, mastering |
| `src/brain.js` | Brain choice, NVIDIA keys, PersonaPlex calls |
| `docs/logo-prompt.md` | Prompt that recreates the logo effect |
| `spaces/` | Source of the helper Spaces |
| `tests/` | Browser tests that use stand-in model replies |

### Where data lives
- **A refresh never loses work.** `src/session.js` keeps the prompt, settings, clips on screen, stitch list, chats, drafts, effects and test results in IndexedDB `kizzy-session`. Use `useKept` instead of `useState` for anything a person would miss. A model run in progress can't survive a refresh, so the browser asks first.
- **Deleting takes two clicks** (`Sure` in `src/session.js`). Nothing else removes saved work.
- **In the browser only:** voices (IndexedDB `holla`), takes (IndexedDB `dailies`), photos (Cache `dailies-images`), scores and settings (localStorage). The old name "dailies" remains in these keys on purpose: renaming them would lose people's saved work.
- Storage is tied to the web address. A new address starts empty, so use **Back up everything** and **Restore** in HOLLA. The backup holds voices, photos and takes, not scores.
- **NVIDIA keys** stay in the browser tab, or in the browser if "Remember on this computer" is ticked. They pass through the private relay and are not stored there.
- **Prompts, photos and voice samples are sent** to whichever public model Space is used. VoxCPM2's demo forwards to OpenBMB's own server.

## Versioning

1. Change `version` in `package.json`, and add an entry to `CHANGELOG.md`.
2. Update this handoff.
3. Commit and `git push origin main`, then record the commit in `CHANGELOG.md`.
   Tags are optional. They could not be pushed from the Claude session (403). From your own computer:
   `git pull && git tag v1.0.0 f3b4dad && git tag v1.1.0 53edfe4 && git tag v1.2.0 45e92d1 && git push origin --tags`
4. Upload the changed files to the Hugging Face Space as described under Deploying. The Space has no tags; its file history is the record. **GitHub and the Space must hold the same files.** Change one, change both.

## Deploying

The Hugging Face Space builds itself from source: `npm run build`, then serves `dist/`.

1. The root `README.md` carries the Space settings in its top block. It is the same file in both places.
2. Upload the changed files. Commits made seconds apart can collide and show "Build error". Either push one commit, or upload the last file a minute after the others.
3. There is no `package-lock.json`: the upload tool could not copy it to the Space. Direct dependencies are pinned to exact versions in `package.json`. Indirect ones are not: a build can pick up a new release. `overrides` pins `@huggingface/tasks` after a release on December 22 broke the Space build.
4. Fonts must stay inlined (`assetsInlineLimit` in `vite.config.js`), or they fail to load in a private Space.

### One-time setup still needed for PersonaPlex
1. Accept NVIDIA's terms at https://huggingface.co/nvidia/personaplex-7b-v1.
2. In the `AIBRUH/personaplex-holla` Space, open Settings, then Variables and secrets, and add a secret named `HF_TOKEN` holding a Hugging Face read token. Type it there, never in chat or in this repository.

## What has and hasn't been proven

| Area | State at handoff |
|---|---|
| Inventing a voice in the live app (Qwen3-TTS) | Worked with real audio |
| Voice chat in basic mode in the live app | Worked with real audio |
| Speaking a line with VoxCPM2 in the live app | Worked. The free queue had 28 people in it |
| OmniVoice cloning | Worked in a direct call to the model, not yet from the app |
| Chatterbox, Drama 3 | Requests accepted, then stopped by the anonymous daily limit. No audio yet |
| Cloning a person's recording, voice swap on a clip | Tested with stand-in audio only |
| Sound expert chat in the live app, no sign-in | Worked. It designed and engineered a Lulu voice from one sentence |
| Measuring a voice | Within 1 to 3 Hz of a reference on computer-made speech. Not checked on real recordings |
| Listening to a YouTube tab | Tested with a stand-in tab only. Needs a browser that can share tab sound, such as Chrome or Edge |
| Hugging Face sign-in | Not tested live |
| NVIDIA relay | Tested against a stand-in NVIDIA server. Not tried with a real key |
| PersonaPlex | Code path run with a tiny random model. Real model waits on the setup above |
| Kandinsky 6 Lite, with Lulu's photo and spoken line | Worked, about 1m 20s |
| LTX-2.5 at High, 1280x832, with Lulu's photo and spoken line | Worked in 33 seconds. Best take so far |
| Director, studying her photos without sign-in | Worked in the live app |
| LTX-2.5 References | Worked, but the first take showed a second Lulu in the background. The prompt was tightened; not rerun yet |
| Kandinsky 6 Pro, SANA, Wan | Inputs checked against each model's live API. Not run yet |
| Surviving a refresh | 32 checks pass in `tests/refresh.py`, using stand-in models |
| Main page controls | 65 checks pass in `tests/main_page.py`, using stand-in models |

## Lessons worth keeping

- **LTX-2.5's detailed decoder runs out of memory** on a 5-second High clip at its public Space. High now means larger frames with the standard decoder.
- **Everything on the main page works without sign-in.** The prompt writer, Director and Ask use Gemma 4 through its public Space, and use Qwen only when signed in.
- **Class names are shared across the whole app.** The stitch box once spun because it was also called `reel`, like the logo. Logo animations are now scoped to `.mark`.
- **Downloads from model Spaces** were refused with a 403 when the request named the page it came from. `download()` in `src/engine.js` hides the referrer and retries. Keep it.
- **NVIDIA's API blocks browsers.** That is why the relay exists. Don't try to call it from page code.
- **PersonaPlex can talk but can't move the controls.** It answers out loud while Whisper transcribes the user and Qwen carries out the request. It has no memory between turns, so the last few lines are passed back in each time.
- **PersonaPlex replies are turn by turn, not live.** ZeroGPU can't hold an open conversation. True live talk needs a dedicated GPU running NVIDIA's own server.
- **smolagents is Python**, and this app has no Python server, so the plan-then-act loop is written in `src/agent.js`. A real smolagents version is finished in `spaces/holla-expert`. It wasn't published because the account is at Hugging Face's limit of 10 Spaces on ZeroGPU.
- **Web pages can't read YouTube's sound.** The app plays the video and listens to the tab the user shares. It downloads nothing.
- **A new web address means empty storage.** The app moved from `AIBRUH/dailies` to `AIBRUH/KizzySet`, so voices had to be carried over by backup.
- **The voice models speak. They don't sing.**

## Licenses to check before selling anything made with this

- Qwen3-TTS and VoxCPM2: Apache 2.0. Chatterbox: MIT, with an inaudible watermark.
- Fish Audio Drama 3: commercial use allowed under its community license while annual revenue is under $500,000.
- PersonaPlex: NVIDIA Open Model License.
- LTX-2.5: listed in the app as free under $10M revenue.
- OmniVoice and Seed-VC (used for voice swap): **license not confirmed**. Check both first.
