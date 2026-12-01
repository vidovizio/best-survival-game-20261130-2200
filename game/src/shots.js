// EMBERFALL — Screenshot staging for ?shot=start|day|night|build
// Each scene runs the real simulation for a fixed time with a simple autopilot,
// so screenshots show real gameplay moments. Same seed = same frame.

import { STEP, WORLD, PLAYER, SCREEN } from './config.js';
import { createWorld, EVENT, KIND } from './world.js';

const START_SECONDS = 4;
const DAY_SECONDS = 20;
const NIGHT_SECONDS = 15;
const BUILD_SECONDS = 10;

/** Simple autopilot: move toward nearest resource, avoid wraiths, build campfire at night. */
function autopilot(state, horizon) {
  const p = state.player;
  const dn = state.dayNight;

  // Find nearest resource
  let bestResource = null;
  let bestDist2 = Infinity;
  for (const res of state.resources) {
    if (!res.active) continue;
    const d2 = (res.x - p.x) ** 2 + (res.y - p.y) ** 2;
    if (d2 < bestDist2) {
      bestDist2 = d2;
      bestResource = res;
    }
  }

  // Find nearest wraith
  let nearestWraith = null;
  let wraithDist2 = Infinity;
  for (const w of state.wraiths) {
    if (!w.active) continue;
    const d2 = (w.x - p.x) ** 2 + (w.y - p.y) ** 2;
    if (d2 < wraithDist2) {
      wraithDist2 = d2;
      nearestWraith = w;
    }
  }

  // Find nearest campfire
  let nearestFire = null;
  for (const bld of state.buildings) {
    if (bld.active && bld.kind === KIND.CAMFIRE && bld.burning) {
      nearestFire = bld;
      break;
    }
  }

  // Default: wander near center
  let targetX = WORLD.width * 0.5;
  let targetY = WORLD.height * 0.5;

  // At night, stay near fire
  if (dn.isNight && nearestFire) {
    targetX = nearestFire.x;
    targetY = nearestFire.y;
  } else if (bestResource) {
    targetX = bestResource.x;
    targetY = bestResource.y;
  }

  // Avoid wraiths
  if (nearestWraith && wraithDist2 < 300 * 300) {
    const awayAngle = Math.atan2(p.y - nearestWraith.y, p.x - nearestWraith.x);
    targetX = p.x + Math.cos(awayAngle) * 200;
    targetY = p.y + Math.sin(awayAngle) * 200;
  }

  const angle = Math.atan2(targetY - p.y, targetX - p.x);
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

export function stageShot(name, world) {
  world.reset();
  const state = world.state;

  if (name === 'start') {
    // Title screen
    for (let i = 0; i < START_SECONDS / STEP; i++) {
      world.step(STEP, { x: 0, y: 0 }, 0);
    }
    return { screen: SCREEN.TITLE, best: 0 };
  }

  // For gameplay shots, run simulation with autopilot
  let limit = 0;
  let targetScreen = SCREEN.PLAY;

  switch (name) {
    case 'day':
      limit = DAY_SECONDS;
      break;
    case 'night':
      limit = NIGHT_SECONDS;
      // Advance to night first (dayDuration=180, nightStart=0.75 => 135s)
      for (let i = 0; i < 135 / STEP; i++) {
        const dir = autopilot(state, 1);
        world.step(STEP, dir, 0);
      }
      break;
    case 'build':
      limit = BUILD_SECONDS;
      // Gather resources first
      for (let i = 0; i < 60 / STEP; i++) {
        const dir = autopilot(state, 1);
        let actions = 0;
        for (const res of state.resources) {
          if (res.active && Math.hypot(res.x - state.player.x, res.y - state.player.y) < PLAYER.gatherRange) {
            actions |= 4; // ACTION.GATHER
            break;
          }
        }
        world.step(STEP, dir, actions);
      }
      break;
    default:
      limit = DAY_SECONDS;
  }

  let buildAttempted = false;
  for (let i = 0; i < limit / STEP; i++) {
    const dir = autopilot(state, 1);
    let actions = 0;

    // Gather when near resource
    for (const res of state.resources) {
      if (res.active && Math.hypot(res.x - state.player.x, res.y - state.player.y) < PLAYER.gatherRange) {
        actions |= 4; // ACTION.GATHER
        break;
      }
    }

    // Build campfire at night if we have resources
    if ((name === 'night' || name === 'build') && state.dayNight.isNight) {
      if (!buildAttempted && state.inventory.wood >= 5 && state.inventory.stone >= 3 && !state.buildMenu.open) {
        actions |= 8; // ACTION.BUILD (open menu)
        buildAttempted = true;
      } else if (buildAttempted && state.buildMenu.open) {
        actions |= 1; // ACTION.CONFIRM (build)
        buildAttempted = false;
      }
    }

    // Swing at wraiths
    for (const w of state.wraiths) {
      if (w.active && Math.hypot(w.x - state.player.x, w.y - state.player.y) < PLAYER.swingRange) {
        actions |= 32; // ACTION.SWING
        break;
      }
    }

    // Cook at campfire
    if (state.inventory.berries > 0) {
      for (const bld of state.buildings) {
        if (bld.active && bld.kind === KIND.CAMFIRE && bld.burning &&
            Math.hypot(bld.x - state.player.x, bld.y - state.player.y) < 50) {
          actions |= 16; // ACTION.COOK
          break;
        }
      }
    }

    world.step(STEP, dir, actions);
  }

  return { screen: targetScreen, best: state.score };
}