# Demo video (how docs/demo/glowleaf-demo.mp4 was made)

A 54-second walkthrough of the graded app, recorded on the deployed Vercel link with a plain-English voiceover and subtitles.

1. `node rosters.mjs` writes the demo rosters (one incomplete, one correct; `@example.com` addresses).
2. Voice: each line of `scenes.json` is spoken with macOS `say -v Rishi -r 190` into `q_<id>.wav`; its length is stored as `dur`.
3. `SCENES=scenes.json BASE=https://glowleaf-creator-outreach-ten.vercel.app TICK=<TICK_SECRET> node record.mjs` drives the real app with Playwright in sync with each line (cursor drawn on screen) and writes `timeline.json`.
4. `node captions.mjs` renders one subtitle image per line, timed to the voice.
5. ffmpeg trims each scene to its voice line, overlays the subtitles, mixes the voice and encodes H.264 + AAC (about 2 MB). `glowleaf-demo.srt` has the same subtitles as text.

Needs: Node, `npm i playwright xlsx`, ffmpeg, macOS (for `say`). The tick secret is passed at run time, never stored.
