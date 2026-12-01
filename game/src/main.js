// EMBERFALL — Boot and main loop.
// Handles screens: title, play, paused, game over.
// Screenshot staging via ?shot=start|day|night|build&seed=N

import { STEP, MAX_FRAME, SCREEN, ACTION, BEST_KEY, PLAYER } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT } from './world.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { SFX, initAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const debug = document.getElementById('debug');

let world = createWorld(createRandom(seed));
let renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows)
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Render synchronously for screenshots
  renderer.draw(world.state, scene.screen, scene.best);
  renderer.draw(world.state, scene.screen, scene.best);
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN.TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let audioInitialized = false;

  function announce(message) {
    statusEl.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN.PLAY;
    announce('Day 1 begins. Survive the night.');
    SFX.dayStart();
  }

  function endGame() {
    screen = SCREEN.OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Survived ${world.state.score} days. Crafted ${world.state.itemsCrafted} items.`);
    SFX.gameOver();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    // Read input once per frame
    const dir = input.direction();
    const actions = input.takeActions();

    // Initialize audio on first user interaction
    if (!audioInitialized && (actions & (ACTION.CONFIRM | ACTION.PAUSE | ACTION.GATHER | ACTION.BUILD | ACTION.COOK | ACTION.SWING))) {
      initAudio();
      audioInitialized = true;
    }

    // Handle screen transitions
    if (actions & ACTION.CONFIRM && (screen === SCREEN.TITLE || screen === SCREEN.OVER)) {
      startGame();
    } else if (actions & ACTION.PAUSE && screen === SCREEN.PLAY) {
      screen = SCREEN.PAUSED;
      announce('Paused.');
      SFX.menuOpen();
    } else if (actions & (ACTION.PAUSE | ACTION.CONFIRM) && screen === SCREEN.PAUSED) {
      screen = SCREEN.PLAY;
      announce('Playing.');
      SFX.menuClose();
    }

    // Build menu navigation
    if (screen === SCREEN.PLAY && world.state.buildMenu.open) {
      if (dir.y < 0) {
        world.state.buildMenu.selected = Math.max(0, world.state.buildMenu.selected - 1);
        SFX.buttonHover();
      } else if (dir.y > 0) {
        world.state.buildMenu.selected = Math.min(world.state.buildMenu.items.length - 1, world.state.buildMenu.selected + 1);
        SFX.buttonHover();
      }
      if (actions & ACTION.BUILD) {
        world.state.buildMenu.open = false;
        SFX.menuClose();
      }
      if (actions & ACTION.CONFIRM) {
        const item = world.state.buildMenu.items[world.state.buildMenu.selected];
        if ((world.state.inventory.wood || 0) >= (item.cost.wood || 0) &&
            (world.state.inventory.stone || 0) >= (item.cost.stone || 0)) {
          SFX.build();
        } else {
          SFX.buildFail();
        }
      }
    }

    // Step simulation
    if (screen === SCREEN.TITLE) {
      world.step(STEP, { x: 0, y: 0 }, 0);
    } else if (screen === SCREEN.PLAY) {
      const events = world.step(STEP, dir, actions);

      if (events & EVENT.GAME_OVER) {
        endGame();
      }
      if (events & EVENT.DAY_START) {
        SFX.dayStart();
        announce(`Day ${world.state.score + 1} begins.`);
      }
      if (events & EVENT.NIGHT_START) {
        SFX.nightStart();
        announce('Night falls. The hollow wake.');
      }
      if (events & EVENT.DAMAGE) {
        SFX.damage();
      }
      // Gather sound - check if player just gathered
      if (actions & ACTION.GATHER) {
        const p = world.state.player;
        // Check nearby resources that were just hit
        for (const res of world.state.resources) {
          if (res.active && Math.hypot(res.x - p.x, res.y - p.y) < PLAYER.gatherRange + 10) {
            if (res.health < res.maxHealth && Math.abs(p.lastGatherTime - world.state.gameTime) < STEP * 2) {
              if (res.kind === 0) SFX.gatherWood();
              else if (res.kind === 1) SFX.gatherStone();
              else SFX.gatherBerries();
              break;
            }
          }
        }
      }
      // Cook sound
      if (actions & ACTION.COOK) {
        SFX.cook();
      }
      // Eat sound
      if (actions & ACTION.EAT) {
        SFX.eat();
      }
      // Swing sound
      if (actions & ACTION.SWING && world.state.player.swingTimer > 0) {
        SFX.swing();
      }
    }

    renderer.draw(world.state, screen, best);

    // Debug: frame counter (every 2 seconds)
    if (debug) {
      const t = performance.now();
      if (!window.__lastDebug || t - window.__lastDebug > 2000) {
        window.__lastDebug = t;
        debug.textContent = `Time: ${world.state.gameTime.toFixed(1)} | Day: ${world.state.dayNight.time.toFixed(1)}/${world.state.dayNight.cycleDuration} | Night: ${world.state.dayNight.isNight} | Wraiths: ${world.state.wraiths.filter(w=>w.active).length}`;
      }
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN.PLAY) {
      screen = SCREEN.PAUSED;
      announce('Paused.');
    }
  });

  announce('EMBERFALL. Press Space or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();