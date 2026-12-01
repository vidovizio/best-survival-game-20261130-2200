// EMBERFALL — Core game logic.
// World, player, resources, buildings, enemies, day/night, inventory, gathering, building, combat.
// No drawing, no browser APIs — pure simulation.

console.log('world.js loaded');

import {
  STEP, WORLD, VIEWPORT, PLAYER, DAY_NIGHT, RESOURCE, BUILDING, ITEMS, WRAITH, PARTICLE, ACTION, SCREEN,
} from './config.js';
import { createRandom, randomInt, randomFloat, randomChoice, randomInCircle, randomInRing } from './random.js';

/** Entity kinds. */
export const KIND = {
  TREE: 0,
  ROCK: 1,
  BUSH: 2,
  CAMFIRE: 3,
  WALL: 4,
  WRATH: 5,
};

/** Event flags returned by step(). */
export const EVENT = {
  GATHER: 1,
  BUILD: 2,
  COOK: 4,
  DAMAGE: 8,
  EAT: 16,
  DAY_START: 32,
  NIGHT_START: 64,
  GAME_OVER: 128,
};

/** Distance squared helper. */
function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** Clamp value. */
function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/** Create a resource node. */
function createResource(kind, x, y, random) {
  const def = kind === KIND.TREE ? RESOURCE.tree :
              kind === KIND.ROCK ? RESOURCE.rock : RESOURCE.bush;
  return {
    kind,
    x, y,
    radius: def.radius + randomFloat(random, -2, 2),
    health: def.health,
    maxHealth: def.health,
    drops: { ...def.drops },
    respawnTimer: 0,
    respawnTime: def.respawnTime,
    color: def.color,
    canopyColor: def.canopyColor || def.color,
    berryColor: def.berryColor || null,
    active: true,
  };
}

/** Create a building. */
function createBuilding(kind, x, y) {
  if (kind === KIND.CAMFIRE) {
    const def = BUILDING.campfire;
    return {
      kind,
      x, y,
      radius: def.radius,
      lightRadius: def.lightRadius,
      cookRadius: def.cookRadius,
      fuel: 0,
      maxFuel: 120, // seconds of burn time
      burning: false,
      emberTimer: 0,
      color: def.color,
      emberColor: def.emberColor,
      active: true,
    };
  }
  const def = BUILDING.wall;
  return {
    kind,
    x, y,
    width: def.width,
    height: def.height,
    health: def.health,
    maxHealth: def.health,
    color: def.color,
    active: true,
  };
}

/** Create a wraith. */
function createWraith(x, y, random) {
  return {
    kind: KIND.WRATH,
    x, y,
    radius: WRAITH.radius,
    speed: WRAITH.speed + randomFloat(random, -15, 15),
    damage: WRAITH.damage,
    damageTimer: 0,
    damageInterval: WRAITH.damageInterval,
    targetAngle: 0,
    color: WRAITH.color,
    glowColor: WRAITH.glowColor,
    eyeColor: WRAITH.eyeColor,
    burnTimer: 0,
    active: true,
  };
}

/** Create a particle. */
function createParticle(x, y, vx, vy, color, life, size) {
  return { x, y, vx, vy, color, life, maxLife: life, size, active: true };
}

/** Create floating text. */
function createFloatText(x, y, text, color, life) {
  return { x, y, text, color, life, maxLife: life, vy: -30, active: true };
}

/** Check if point is in water (pond). */
function isInWater(x, y) {
  // Pond in the lower-right area
  const pondX = WORLD.width * 0.7;
  const pondY = WORLD.height * 0.7;
  const pondRadius = 280;
  return dist2(x, y, pondX, pondY) < pondRadius * pondRadius;
}

/** Check if point is near spawn (safe zone). */
function isNearSpawn(x, y) {
  const spawnX = WORLD.width * 0.5;
  const spawnY = WORLD.height * 0.5;
  return dist2(x, y, spawnX, spawnY) < 200 * 200;
}

/** Generate initial world resources. */
function generateWorld(random) {
  const resources = [];
  const buildings = [];
  const wraiths = [];
  const particles = [];
  const floatTexts = [];

  // Trees
  for (let i = 0; i < 45; i++) {
    let x, y, attempts = 0;
    do {
      x = randomFloat(random, 100, WORLD.width - 100);
      y = randomFloat(random, 100, WORLD.height - 100);
      attempts++;
    } while (attempts < 20 && (isInWater(x, y) || isNearSpawn(x, y)));
    if (attempts < 20) resources.push(createResource(KIND.TREE, x, y, random));
  }

  // Rocks
  for (let i = 0; i < 30; i++) {
    let x, y, attempts = 0;
    do {
      x = randomFloat(random, 100, WORLD.width - 100);
      y = randomFloat(random, 100, WORLD.height - 100);
      attempts++;
    } while (attempts < 20 && (isInWater(x, y) || isNearSpawn(x, y)));
    if (attempts < 20) resources.push(createResource(KIND.ROCK, x, y, random));
  }

  // Bushes
  for (let i = 0; i < 35; i++) {
    let x, y, attempts = 0;
    do {
      x = randomFloat(random, 100, WORLD.width - 100);
      y = randomFloat(random, 100, WORLD.height - 100);
      attempts++;
    } while (attempts < 20 && (isInWater(x, y) || isNearSpawn(x, y)));
    if (attempts < 20) resources.push(createResource(KIND.BUSH, x, y, random));
  }

  // Starting lean-to (visual only, at spawn)
  buildings.push(createBuilding(KIND.CAMFIRE, WORLD.width * 0.5 - 60, WORLD.height * 0.5 - 60));
  buildings[0].kind = 'lean-to'; // special marker
  buildings[0].burning = false;

  return { resources, buildings, wraiths, particles, floatTexts };
}

/** Create player state. */
function createPlayer() {
  return {
    x: WORLD.width * 0.5,
    y: WORLD.height * 0.5,
    radius: PLAYER.radius,
    speed: PLAYER.speed,
    health: PLAYER.maxHealth,
    maxHealth: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    maxHunger: PLAYER.maxHunger,
    invulnerableTimer: 0,
    swingTimer: 0,
    swingCooldownTimer: 0,
    swingAngle: 0,
    facingAngle: 0,
    gatherTarget: null,
    lastGatherTime: 0,
  };
}

/** Create inventory. */
function createInventory() {
  return {
    wood: 0,
    stone: 0,
    berries: 0,
    cooked: 0,
    selectedSlot: 0, // 0=wood, 1=stone, 2=berries, 3=cooked
  };
}

/** Create day/night state. */
function createDayNight() {
  return {
    time: 0.5 * DAY_NIGHT.dayDuration, // start at midday (noon)
    cycleDuration: DAY_NIGHT.dayDuration,
    isNight: false,
    darkness: 0, // 0 to 1
    justTurnedDay: false,
    justTurnedNight: false,
  };
}

/** Create build menu state. */
function createBuildMenu() {
  return {
    open: false,
    selected: 0, // 0=campfire, 1=wall
    items: [
      { kind: KIND.CAMFIRE, name: 'Campfire', cost: { ...BUILDING.campfire.cost }, desc: 'Light, safety, cooking' },
      { kind: KIND.WALL, name: 'Wood Wall', cost: { ...BUILDING.wall.cost }, desc: 'Block enemies' },
    ],
  };
}

/** Main world creation. */
export function createWorld(random) {
  const { resources, buildings, wraiths, particles, floatTexts } = generateWorld(random);
  const player = createPlayer();
  const inventory = createInventory();
  const dayNight = createDayNight();
  const buildMenu = createBuildMenu();

  const state = {
    player,
    inventory,
    dayNight,
    buildMenu,
    resources,
    buildings,
    wraiths,
    particles,
    floatTexts,
    random,
    score: 0, // days survived
    itemsCrafted: 0,
    gameTime: 0,
    wraithSpawnTimer: 0,
    screen: SCREEN.TITLE,
    paused: false,
    gameOver: false,
  };

  function reset() {
    // Regenerate world
    const { resources: newResources, buildings: newBuildings, wraiths: newWraiths, particles: newParticles, floatTexts: newFloatTexts } = generateWorld(random);
    state.resources = newResources;
    state.buildings = newBuildings;
    state.wraiths = newWraiths;
    state.particles = newParticles;
    state.floatTexts = newFloatTexts;

    // Reset player
    const p = state.player;
    p.x = WORLD.width * 0.5;
    p.y = WORLD.height * 0.5;
    p.health = PLAYER.maxHealth;
    p.hunger = PLAYER.maxHunger;
    p.invulnerableTimer = 0;
    p.swingTimer = 0;
    p.swingCooldownTimer = 0;
    p.facingAngle = 0;
    p.gatherTarget = null;

    // Reset inventory
    const inv = state.inventory;
    inv.wood = 0;
    inv.stone = 0;
    inv.berries = 0;
    inv.cooked = 0;
    inv.selectedSlot = 0;

    // Reset day/night
    const dn = state.dayNight;
    dn.time = DAY_NIGHT.dayStart * DAY_NIGHT.dayDuration;
    dn.isNight = false;
    dn.darkness = 0;
    dn.justTurnedDay = false;
    dn.justTurnedNight = false;

    // Reset build menu
    const bm = state.buildMenu;
    bm.open = false;
    bm.selected = 0;

    state.score = 0;
    state.itemsCrafted = 0;
    state.gameTime = 0;
    state.wraithSpawnTimer = 0;
    state.screen = SCREEN.PLAY;
    state.paused = false;
    state.gameOver = false;
  }

  /** Find nearest resource within range. */
  function findNearestResource(px, py, range, kindFilter = null) {
    let nearest = null;
    let nearestDist2 = range * range;
    for (const res of state.resources) {
      if (!res.active) continue;
      if (kindFilter !== null && res.kind !== kindFilter) continue;
      const d2 = dist2(px, py, res.x, res.y);
      if (d2 < nearestDist2) {
        nearestDist2 = d2;
        nearest = res;
      }
    }
    return nearest;
  }

  /** Find nearest building within range. */
  function findNearestBuilding(px, py, range, kindFilter = null) {
    let nearest = null;
    let nearestDist2 = range * range;
    for (const bld of state.buildings) {
      if (!bld.active) continue;
      if (bld.kind === 'lean-to') continue;
      if (kindFilter !== null && bld.kind !== kindFilter) continue;
      const d2 = dist2(px, py, bld.x, bld.y);
      if (d2 < nearestDist2) {
        nearestDist2 = d2;
        nearest = bld;
      }
    }
    return nearest;
  }

  /** Try to gather from a resource. */
  function tryGather() {
    const p = state.player;
    const res = findNearestResource(p.x, p.y, PLAYER.gatherRange);
    if (!res) return false;

    // Deal damage to resource
    res.health -= 1;
    p.lastGatherTime = state.gameTime;

    // Spawn particles
    const drop = res.kind === KIND.TREE ? 'wood' : res.kind === KIND.ROCK ? 'stone' : 'berries';
    const pcolor = drop === 'wood' ? PARTICLE.particleWood : drop === 'stone' ? PARTICLE.particleStone : PARTICLE.particleBerry;
    for (let i = 0; i < 6; i++) {
      const angle = randomFloat(random, 0, Math.PI * 2);
      const speed = randomFloat(random, 40, 80);
      state.particles.push(createParticle(
        res.x, res.y,
        Math.cos(angle) * speed, Math.sin(angle) * speed,
        pcolor, randomFloat(random, 0.3, 0.6), randomFloat(random, 3, 6)
      ));
    }

    // Floating text
    state.floatTexts.push(createFloatText(
      res.x, res.y - 20,
      `+1 ${ITEMS[drop].name}`, ITEMS[drop].color, PARTICLE.floatTextDuration
    ));

    if (res.health <= 0) {
      res.active = false;
      res.respawnTimer = res.respawnTime;
      // Give drops
      for (const [item, amount] of Object.entries(res.drops)) {
        state.inventory[item] = Math.min(ITEMS[item].stack, (state.inventory[item] || 0) + amount);
      }
    }
    return true;
  }

  /** Try to build. */
  function tryBuild(kind) {
    const p = state.player;
    const menuItem = state.buildMenu.items.find(m => m.kind === kind);
    if (!menuItem) return false;

    const cost = menuItem.cost;
    const inv = state.inventory;
    for (const [item, amount] of Object.entries(cost)) {
      if ((inv[item] || 0) < amount) return false;
    }

    // Pay cost
    for (const [item, amount] of Object.entries(cost)) {
      inv[item] -= amount;
    }

    // Place building in front of player
    const angle = p.facingAngle;
    const placeDist = 50;
    const bx = p.x + Math.cos(angle) * placeDist;
    const by = p.y + Math.sin(angle) * placeDist;

    // Clamp to world bounds
    const clampedX = clamp(bx, 50, WORLD.width - 50);
    const clampedY = clamp(by, 50, WORLD.height - 50);

    const building = createBuilding(kind, clampedX, clampedY);
    state.buildings.push(building);
    state.itemsCrafted += 1;

    // Particles
    for (let i = 0; i < 10; i++) {
      const a = randomFloat(random, 0, Math.PI * 2);
      const s = randomFloat(random, 50, 120);
      state.particles.push(createParticle(
        clampedX, clampedY,
        Math.cos(a) * s, Math.sin(a) * s,
        PARTICLE.particleWood, randomFloat(random, 0.4, 0.8), randomFloat(random, 4, 8)
      ));
    }

    state.floatTexts.push(createFloatText(
      clampedX, clampedY - 30,
      `Built ${menuItem.name}`, PALETTE.text, PARTICLE.floatTextDuration
    ));

    return true;
  }

  /** Try to cook at campfire. */
  function tryCook() {
    const p = state.player;
    const fire = findNearestBuilding(p.x, p.y, BUILDING.campfire.cookRadius, KIND.CAMFIRE);
    if (!fire || !fire.burning) return false;
    if (state.inventory.berries <= 0) return false;

    state.inventory.berries -= 1;
    state.inventory.cooked = Math.min(ITEMS.cooked.stack, state.inventory.cooked + 1);

    state.floatTexts.push(createFloatText(
      fire.x, fire.y - 40,
      '+1 Cooked', ITEMS.cooked.color, PARTICLE.floatTextDuration
    ));

    return true;
  }

  /** Try to eat food (cooked preferred, then berries). */
  function tryEat() {
    const p = state.player;
    if (p.hunger >= p.maxHunger - 1) return false;
    if (state.inventory.cooked > 0) {
      state.inventory.cooked -= 1;
      p.hunger = Math.min(p.maxHunger, p.hunger + ITEMS.cooked.hungerRestore);
      state.floatTexts.push(createFloatText(p.x, p.y - 30, `+${ITEMS.cooked.hungerRestore} Hunger`, ITEMS.cooked.color, PARTICLE.floatTextDuration));
      return true;
    }
    if (state.inventory.berries > 0) {
      state.inventory.berries -= 1;
      p.hunger = Math.min(p.maxHunger, p.hunger + ITEMS.berries.hungerRestore);
      state.floatTexts.push(createFloatText(p.x, p.y - 30, `+${ITEMS.berries.hungerRestore} Hunger`, ITEMS.berries.color, PARTICLE.floatTextDuration));
      return true;
    }
    return false;
  }

  /** Player swing attack. */
  function trySwing() {
    const p = state.player;
    if (p.swingCooldownTimer > 0) return false;

    p.swingTimer = PLAYER.swingDuration;
    p.swingCooldownTimer = PLAYER.swingCooldown;
    p.swingAngle = p.facingAngle - PLAYER.swingAngle * 0.5;

    const range2 = PLAYER.swingRange * PLAYER.swingRange;
    let hitAny = false;

    for (const w of state.wraiths) {
      if (!w.active) continue;
      const d2 = dist2(p.x, p.y, w.x, w.y);
      if (d2 > range2) continue;
      // Check angle
      const angleToWraith = Math.atan2(w.y - p.y, w.x - p.x);
      const diff = ((angleToWraith - p.facingAngle) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      if (Math.abs(diff) > PLAYER.swingAngle * 0.5) continue;

      w.active = false;
      hitAny = true;

      // Particles
      for (let i = 0; i < 8; i++) {
        const a = randomFloat(random, 0, Math.PI * 2);
        const s = randomFloat(random, 60, 140);
        state.particles.push(createParticle(
          w.x, w.y, Math.cos(a) * s, Math.sin(a) * s,
          WRAITH.glowColor, randomFloat(random, 0.3, 0.5), randomFloat(random, 3, 7)
        ));
      }
      state.floatTexts.push(createFloatText(
        w.x, w.y - 20, 'Hit!', PALETTE.text, PARTICLE.floatTextDuration
      ));
    }

    return hitAny;
  }

  /** Spawn wraiths at night. */
  function spawnWraiths() {
    if (state.wraiths.filter(w => w.active).length >= WRAITH.maxCount) return;
    const p = state.player;
    // Spawn outside screen but within spawn radius
    const angle = randomFloat(random, 0, Math.PI * 2);
    const dist = WRAITH.spawnRadius + randomFloat(random, 0, 100);
    const sx = p.x + Math.cos(angle) * dist;
    const sy = p.y + Math.sin(angle) * dist;
    // Clamp to world
    const cx = clamp(sx, 100, WORLD.width - 100);
    const cy = clamp(sy, 100, WORLD.height - 100);
    state.wraiths.push(createWraith(cx, cy, random));
  }

  /** Update day/night cycle. */
  function updateDayNight(dt) {
    const dn = state.dayNight;
    dn.time += dt;
    if (dn.time >= dn.cycleDuration) {
      dn.time -= dn.cycleDuration;
      dn.justTurnedDay = true;
      state.score += 1; // day survived
    } else {
      dn.justTurnedDay = false;
    }
    dn.justTurnedNight = false;

    const phase = dn.time / dn.cycleDuration;
    const wasNight = dn.isNight;
    dn.isNight = phase >= DAY_NIGHT.nightStart || phase < DAY_NIGHT.dayStart;

    if (dn.isNight && !wasNight) {
      dn.justTurnedNight = true;
    }

    // Calculate darkness (0 = full day, 1 = full night)
    if (dn.isNight) {
      // Night: darkness ramps up after nightStart, peaks at midnight (0.5), ramps down before dayStart
      let nightPhase;
      if (phase >= DAY_NIGHT.nightStart) {
        nightPhase = (phase - DAY_NIGHT.nightStart) / (1 - DAY_NIGHT.nightStart + DAY_NIGHT.dayStart);
      } else {
        nightPhase = (phase + (1 - DAY_NIGHT.nightStart)) / (1 - DAY_NIGHT.nightStart + DAY_NIGHT.dayStart);
      }
      // Midnight is at nightPhase = 0.5
      dn.darkness = Math.sin(nightPhase * Math.PI) * DAY_NIGHT.nightDarkness;
    } else {
      // Day: darkness ramps down after dawn, up before dusk
      let dayPhase;
      if (phase >= DAY_NIGHT.dayStart && phase < DAY_NIGHT.nightStart) {
        dayPhase = (phase - DAY_NIGHT.dayStart) / (DAY_NIGHT.nightStart - DAY_NIGHT.dayStart);
      } else if (phase < DAY_NIGHT.dayStart) {
        dayPhase = (phase + (1 - DAY_NIGHT.nightStart)) / (DAY_NIGHT.nightStart - DAY_NIGHT.dayStart);
      } else {
        dayPhase = 1;
      }
      dn.darkness = (1 - Math.sin(dayPhase * Math.PI)) * 0.15; // slight dim at dawn/dusk
    }
    dn.darkness = clamp(dn.darkness, 0, 1);
  }

  /** Update player. */
  function updatePlayer(dt, inputDir, actions) {
    const p = state.player;
    const inv = state.inventory;
    const dn = state.dayNight;

    // Movement
    if (inputDir.x !== 0 || inputDir.y !== 0) {
      const moveAngle = Math.atan2(inputDir.y, inputDir.x);
      p.facingAngle = moveAngle;
      const nextX = p.x + Math.cos(moveAngle) * p.speed * dt;
      const nextY = p.y + Math.sin(moveAngle) * p.speed * dt;

      // Collision with walls
      let blocked = false;
      for (const bld of state.buildings) {
        if (!bld.active || bld.kind !== KIND.WALL) continue;
        const hw = bld.width * 0.5 + p.radius;
        const hh = bld.height * 0.5 + p.radius;
        if (Math.abs(nextX - bld.x) < hw && Math.abs(nextY - bld.y) < hh) {
          blocked = true;
          break;
        }
      }
      // Collision with campfire
      for (const bld of state.buildings) {
        if (!bld.active || bld.kind !== KIND.CAMFIRE) continue;
        if (dist2(nextX, nextY, bld.x, bld.y) < (bld.radius + p.radius) ** 2) {
          blocked = true;
          break;
        }
      }
      // World bounds
      if (nextX < p.radius || nextX > WORLD.width - p.radius ||
          nextY < p.radius || nextY > WORLD.height - p.radius) {
        blocked = true;
      }

      if (!blocked) {
        p.x = nextX;
        p.y = nextY;
      }
    }

    // Timers
    if (p.invulnerableTimer > 0) p.invulnerableTimer = Math.max(0, p.invulnerableTimer - dt);
    if (p.swingTimer > 0) p.swingTimer = Math.max(0, p.swingTimer - dt);
    if (p.swingCooldownTimer > 0) p.swingCooldownTimer = Math.max(0, p.swingCooldownTimer - dt);

    // Gather
    if (actions & ACTION.GATHER) {
      if (tryGather()) {
        // Sound handled by renderer via event
      }
    }

    // Build menu toggle
    if (actions & ACTION.BUILD) {
      state.buildMenu.open = !state.buildMenu.open;
    }

    // Build
    if (state.buildMenu.open && (actions & ACTION.CONFIRM)) {
      const item = state.buildMenu.items[state.buildMenu.selected];
      if (tryBuild(item.kind)) {
        state.buildMenu.open = false;
      }
    }

    // Cook
    if (actions & ACTION.COOK) {
      tryCook();
    }

    // Eat
    if (actions & ACTION.EAT) {
      if (tryEat()) return EVENT.EAT;
    }

    // Swing
    if (actions & ACTION.SWING) {
      trySwing();
    }

    // Hunger drain
    p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrainPerSecond * dt);

    // Health drain when starving
    if (p.hunger <= 0) {
      p.health = Math.max(0, p.health - PLAYER.healthDrainWhenStarving * dt);
    }

    // Eat berries (auto-eat when hungry and have berries? No, require action. But we can add auto-eat at very low hunger)
    // For now, no auto-eat. Player must have a way to eat... Let's add eating via a key or auto when interacting with bush?
    // Actually, let's make E on bush gather, and a separate eat action. But we don't have an eat key.
    // Let's make cooked food auto-eat when hunger < 30? Or add a key. Let's use the same gather key on self? No.
    // Let's add: hold E near campfire with berries to cook, press E with berries in inventory to eat raw.
    // Actually, simpler: pressing E when not near resource but having berries/cooked eats them.
    // We'll handle this in the renderer/UI layer. For now, just hunger/health mechanics.

    // Death check
    if (p.health <= 0) {
      state.gameOver = true;
      state.screen = SCREEN.OVER;
      return EVENT.GAME_OVER;
    }
  }

  /** Update wraiths. */
  function updateWraiths(dt) {
    const p = state.player;
    const dn = state.dayNight;

    // Despawn wraiths far from player
    for (const w of state.wraiths) {
      if (!w.active) continue;
      const d2 = dist2(p.x, p.y, w.x, w.y);
      if (d2 > WRAITH.despawnRadius * WRAITH.despawnRadius) {
        w.active = false;
        continue;
      }
      // Burn in daylight
      if (!dn.isNight) {
        w.burnTimer += dt;
        if (w.burnTimer > 0.5) {
          w.active = false;
          // Particles
          for (let i = 0; i < 6; i++) {
            const a = randomFloat(random, 0, Math.PI * 2);
            const s = randomFloat(random, 40, 100);
            state.particles.push(createParticle(
              w.x, w.y, Math.cos(a) * s, Math.sin(a) * s,
              WRAITH.glowColor, randomFloat(random, 0.3, 0.5), randomFloat(random, 3, 6)
            ));
          }
          continue;
        }
      } else {
        w.burnTimer = 0;
      }

      // Avoid campfire light
      let avoidX = 0, avoidY = 0;
      for (const bld of state.buildings) {
        if (!bld.active || bld.kind !== KIND.CAMFIRE) continue;
        if (!bld.burning) continue;
        const d2fire = dist2(w.x, w.y, bld.x, bld.y);
        const avoidRadius = bld.lightRadius + WRAITH.avoidLightRadius;
        if (d2fire < avoidRadius * avoidRadius) {
          const angle = Math.atan2(w.y - bld.y, w.x - bld.x);
          const force = (avoidRadius - Math.sqrt(d2fire)) / avoidRadius * 200;
          avoidX += Math.cos(angle) * force;
          avoidY += Math.sin(angle) * force;
        }
      }

      // Chase player
      const angleToPlayer = Math.atan2(p.y - w.y, p.x - w.x);
      w.targetAngle = angleToPlayer;
      const moveX = Math.cos(w.targetAngle) * w.speed + avoidX;
      const moveY = Math.sin(w.targetAngle) * w.speed + avoidY;

      w.x += moveX * dt;
      w.y += moveY * dt;

      // Damage player on contact
      if (dist2(p.x, p.y, w.x, w.y) < (p.radius + w.radius) ** 2) {
        w.damageTimer += dt;
        if (w.damageTimer >= w.damageInterval) {
          w.damageTimer = 0;
          if (p.invulnerableTimer === 0) {
            p.health = Math.max(0, p.health - w.damage);
            p.invulnerableTimer = 0.5;
            // Hit flash particles
            for (let i = 0; i < 8; i++) {
              const a = randomFloat(random, 0, Math.PI * 2);
              const s = randomFloat(random, 80, 160);
              state.particles.push(createParticle(
                p.x, p.y, Math.cos(a) * s, Math.sin(a) * s,
                PALETTE.healthFg, randomFloat(random, 0.2, 0.4), randomFloat(random, 4, 8)
              ));
            }
            state.floatTexts.push(createFloatText(
              p.x, p.y - 30, `-${w.damage}`, PALETTE.healthFg, PARTICLE.floatTextDuration
            ));
            return EVENT.DAMAGE;
          }
        }
      } else {
        w.damageTimer = 0;
      }
    }

    // Clean up dead wraiths
    for (let i = state.wraiths.length - 1; i >= 0; i--) {
      if (!state.wraiths[i].active) state.wraiths.splice(i, 1);
    }
  }

  /** Update buildings (campfire). */
  function updateBuildings(dt) {
    const p = state.player;
    for (const bld of state.buildings) {
      if (!bld.active) continue;
      if (bld.kind === KIND.CAMFIRE) {
        // Consume fuel
        if (bld.burning) {
          bld.fuel = Math.max(0, bld.fuel - dt);
          if (bld.fuel <= 0) {
            bld.burning = false;
          }
        }
        // Add fuel from inventory (wood) when near and press... let's auto-add if standing near with wood
        // Actually, let's make it so player can add fuel by pressing something. For simplicity, auto-feed when near.
        const d2 = dist2(p.x, p.y, bld.x, bld.y);
        if (d2 < (bld.radius + p.radius + 20) ** 2 && state.inventory.wood > 0 && bld.fuel < bld.maxFuel * 0.9) {
          state.inventory.wood -= 1;
          bld.fuel = Math.min(bld.maxFuel, bld.fuel + 30);
          if (!bld.burning) bld.burning = true;
        }
        // Ember particles
        if (bld.burning) {
          bld.emberTimer += dt;
          if (bld.emberTimer > 0.08) {
            bld.emberTimer = 0;
            const a = randomFloat(random, -Math.PI * 0.5, Math.PI * 0.5); // upward bias
            const s = randomFloat(random, 20, 60);
            state.particles.push(createParticle(
              bld.x + randomFloat(random, -10, 10), bld.y - bld.radius * 0.5,
              Math.cos(a) * s, Math.sin(a) * s - randomFloat(random, 10, 30),
              bld.emberColor, randomFloat(random, 0.4, 0.8), randomFloat(random, 3, 8)
            ));
          }
          // Flame particles
          if (randomFloat(random, 0, 1) < 0.3) {
            state.particles.push(createParticle(
              bld.x + randomFloat(random, -8, 8), bld.y - bld.radius * 0.3,
              randomFloat(random, -15, 15), -randomFloat(random, 40, 80),
              randomFloat(random, 0, 1) < 0.5 ? PALETTE.flame : PALETTE.flameInner,
              randomFloat(random, 0.15, 0.3), randomFloat(random, 6, 14)
            ));
          }
        }
      }
    }
  }

  /** Update resources (respawn). */
  function updateResources(dt) {
    for (const res of state.resources) {
      if (!res.active) {
        res.respawnTimer = Math.max(0, res.respawnTimer - dt);
        if (res.respawnTimer <= 0) {
          res.active = true;
          res.health = res.maxHealth;
        }
      }
    }
  }

  /** Update particles. */
  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      if (!pt.active) { state.particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 200 * dt; // gravity
      pt.vx *= 0.98; // drag
      pt.vy *= 0.98;
      pt.life -= dt;
      if (pt.life <= 0) pt.active = false;
    }
    // Limit particles
    if (state.particles.length > PARTICLE.maxParticles) {
      state.particles.splice(0, state.particles.length - PARTICLE.maxParticles);
    }
  }

  /** Update floating texts. */
  function updateFloatTexts(dt) {
    for (let i = state.floatTexts.length - 1; i >= 0; i--) {
      const ft = state.floatTexts[i];
      if (!ft.active) { state.floatTexts.splice(i, 1); continue; }
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) ft.active = false;
    }
  }

  /** Main step function. */
  function step(dt, inputDir, actions) {
    let events = 0;
    state.gameTime += dt;

    // Update day/night
    updateDayNight(dt);
    if (state.dayNight.justTurnedDay) events |= EVENT.DAY_START;
    if (state.dayNight.justTurnedNight) events |= EVENT.NIGHT_START;

    // Spawn wraiths at night
    if (state.dayNight.isNight) {
      state.wraithSpawnTimer += dt;
      if (state.wraithSpawnTimer >= WRAITH.spawnInterval) {
        state.wraithSpawnTimer = 0;
        spawnWraiths();
      }
    } else {
      state.wraithSpawnTimer = 0;
    }

    // Update systems
    const playerEvents = updatePlayer(dt, inputDir, actions);
    if (playerEvents) events |= playerEvents;

    updateWraiths(dt);
    updateBuildings(dt);
    updateResources(dt);
    updateParticles(dt);
    updateFloatTexts(dt);

    return events;
  }

  reset();
  return { state, reset, step };
}