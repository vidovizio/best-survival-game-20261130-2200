# EMBERFALL

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/vidovizio/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/vidovizio/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

## What is EMBERFALL?

EMBERFALL is a top-down 2D survival game built on HTML5 Canvas with vanilla JavaScript ES modules. You awaken in a wild clearing with nothing but your hands and a will to survive. Gather resources, build shelter, keep your hunger at bay, and endure the nights when Hollow Wraiths emerge from the dark.

The world is larger than the screen — the camera follows you through grasslands, forests, rocky outcrops, berry bushes, and a quiet pond. A full day/night cycle shifts the mood: daylight is for gathering and building, while night brings danger and the warm safety of campfire light.

## How to Play

**Objective:** Survive as many days as possible. Your score is days survived plus items crafted.

**Controls:**
- **WASD / Arrow Keys** — Move
- **Mouse** — Aim swing direction
- **Space / Left Click** — Swing tool (gather resources / repel wraiths)
- **E** — Gather nearby resource (tree, rock, berry bush)
- **B** — Open/close build menu
- **F** — Eat food (cooked preferred, then berries)
- **C** — Cook berries into cooked food (while near a lit campfire)
- **P / Esc** — Pause

**Survival tips:**
- Hunger drains over time. Eat berries raw for a small boost, or cook them at a campfire for more hunger restored.
- At zero hunger, your health drains. Keep food stocked.
- At night, Hollow Wraiths spawn and chase you. They avoid campfire light and burn away at dawn. Swing your tool to drive them back.
- Build campfires (5 wood + 3 stone) for light and cooking. Build walls (3 wood) for simple barriers.
- Resources respawn slowly, so plan your routes.

## How It Was Built

- **Engine:** Vanilla JavaScript ES modules, no build step, no external libraries.
- **Rendering:** All art is drawn procedurally on a single HTML5 Canvas (flat-colour style with simple shading, particles, float text, vignette lighting).
- **Audio:** All sound effects are synthesized in real time with the WebAudio API (no audio files).
- **Simulation:** Fixed-step update loop (60 Hz) decoupled from rendering via `requestAnimationFrame` and delta-time accumulation.
- **World:** Seeded PRNG (mulberry32) for deterministic world generation and screenshot staging.
- **Structure:** `game/index.html` entry point; modules under `game/src/` (`config`, `random`, `input`, `audio`, `world`, `render`, `shots`, `main`).
- **Screenshot staging:** `?shot=start|day|night|build&seed=N` URL params drive an autopilot that plays real gameplay to deterministic capture points.

## Run Locally

From the repository root:

```bash
node serve.ts
```

Then open `http://localhost:8080` in a browser.

## Verification

```bash
cd /tmp && mkdir -p /tmp/emberfall-out && MAKEFUN_OUTPUT_DIR=/tmp/emberfall-out node <repo>/main.ts
```

The verification script must exit 0 and produce `dossier.json` with copied `game/` and `screenshots/`.