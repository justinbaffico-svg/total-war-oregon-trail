# Trailer pipeline

Everything on screen is the real game, stepped one frame at a time in headless Chrome (4K inside, 1080p60 out). Music and effects come from the game's own audio engine.

| File | What it does |
|---|---|
| `edl.mjs` | The cut: which take, where it starts, music arrangement, extra sound effects. 120 bpm, 1 bar = 2 s |
| `captions.mjs` | Every on-screen word |
| `siege.mjs`, `shots.mjs`, `factions.mjs`, `clash.mjs`, `online.mjs` | The takes. `node tools/trailer/siege.mjs hero` reshoots one |
| `shoot-all.sh` | Reshoots everything (roughly 10 min on an M4 Max) |

Rebuild after changing words: `node tools/trailer/overlay.mjs && node tools/trailer/cut.mjs`
Rebuild after changing the cut or music: `node tools/trailer/audio.mjs && node tools/trailer/overlay.mjs && node tools/trailer/cut.mjs`

Takes land in `.shots/trailer/` (git-ignored, several GB). Finished files go to `~/Movies/Total-War-Oregon-Trail/`.
`online.mjs` needs `npm run build` first; it runs a private local server with made-up players and never touches the live leaderboards.
