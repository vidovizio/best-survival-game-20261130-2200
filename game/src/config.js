// EMBERFALL — all tuning numbers, colours, and fixed constants in one place.
// The logical playfield is 1280x720; the renderer scales it to the window.

console.log('config.js loaded');

/** Simulation fixed step: 60 updates per second regardless of display rate. */
export const STEP = 1 / 60;

/** Maximum frame time the loop catches up on; longer stalls (hidden tab) are dropped. */
export const MAX_FRAME = 0.25;

/** World size in logical pixels (larger than one screen). */
export const WORLD = { width: 3200, height: 2400 };

/** Viewport (screen) size in logical pixels. */
export const VIEWPORT = { width: 1280, height: 720 };

/** Player constants. */
export const PLAYER = {
  radius: 16,
  speed: 200,
  maxHealth: 100,
  maxHunger: 100,
  hungerDrainPerSecond: 0.55,   // ~3 min to empty from full
  healthDrainWhenStarving: 2.5, // damage per second at zero hunger
  swingRange: 52,
  swingAngle: Math.PI * 0.8,
  swingDuration: 0.22,
  swingCooldown: 0.32,
  gatherRange: 36,
  interactRange: 40,
  lightRadius: 180,
};

/** Day/night cycle. */
export const DAY_NIGHT = {
  dayDuration: 180,        // seconds per full cycle
  dayStart: 0.25,          // 0.25 = 6am (0=midnight, 0.5=noon)
  nightStart: 0.75,        // 0.75 = 6pm
  nightDarkness: 0.85,     // vignette alpha at midnight
  dawnTransition: 0.1,     // fraction of cycle for dawn/dusk transitions
};

/** Resource nodes. */
export const RESOURCE = {
  tree: { health: 3, drops: { wood: 2 }, respawnTime: 120, radius: 24, color: '#2d5a27', canopyColor: '#1b4d1a' },
  rock: { health: 4, drops: { stone: 2 }, respawnTime: 180, radius: 20, color: '#5a5a5a' },
  bush: { health: 1, drops: { berries: 3 }, respawnTime: 60, radius: 18, color: '#3a6b2e', berryColor: '#c0392b' },
};

/** Building recipes. */
export const BUILDING = {
  campfire: { cost: { wood: 5, stone: 3 }, radius: 32, lightRadius: 200, cookRadius: 40, color: '#8b4513', emberColor: '#ff6b1a' },
  wall: { cost: { wood: 3 }, width: 48, height: 48, health: 50, color: '#6b4423' },
};

/** Inventory items. */
export const ITEMS = {
  wood: { name: 'Wood', color: '#8b6914', stack: 99 },
  stone: { name: 'Stone', color: '#7a7a7a', stack: 99 },
  berries: { name: 'Berries', color: '#c0392b', stack: 99, hungerRestore: 15 },
  cooked: { name: 'Cooked', color: '#d47a2a', stack: 99, hungerRestore: 35 },
};

/** Hollow Wraith (night enemy). */
export const WRAITH = {
  radius: 14,
  speed: 68,
  damage: 7,
  damageInterval: 0.9,
  spawnRadius: 400,
  despawnRadius: 600,
  maxCount: 5,
  spawnInterval: 6,
  avoidLightRadius: 120,
  burnDamagePerSecond: 40,
  color: '#1a1a2e',
  glowColor: '#4a3aff',
  eyeColor: '#ff3366',
};

/** Star field for night atmosphere. */
export const STAR = {
  count: 120,
  minSize: 0.5,
  maxSize: 2.0,
  twinkleSpeed: 0.8,
  color: '#f0e8d8',
};

/** Particle system. */
export const PARTICLE = {
  maxParticles: 200,
  gatherDuration: 0.6,
  hitFlashDuration: 0.15,
  floatTextDuration: 1.2,
};

/** UI constants. */
export const UI = {
  hudHeight: 90,
  barHeight: 18,
  barWidth: 220,
  iconSize: 28,
  slotSize: 44,
  slotGap: 6,
  panelWidth: 320,
  font: 'system-ui, -apple-system, "Segoe UI", sans-serif',
};

/** Colour palette. */
export const PALETTE = {
  backdrop: '#0d0f14',
  grass: '#1a3a1a',
  grassLight: '#224a22',
  grassDark: '#142d14',
  water: '#1a3a5c',
  waterShallow: '#22507a',
  sand: '#c2b280',
  treeTrunk: '#3d2817',
  treeCanopy: '#1b4d1a',
  treeCanopyLight: '#2d6b2d',
  rock: '#5a5a5a',
  rockLight: '#6a6a6a',
  rockDark: '#4a4a4a',
  bush: '#3a6b2e',
  bushBerry: '#c0392b',
  player: '#f4d58a',
  playerOutline: '#c4a55a',
  campfire: '#8b4513',
  ember: '#ff6b1a',
  flame: '#ffaa1a',
  flameInner: '#fff2aa',
  wall: '#6b4423',
  wallDark: '#4a3018',
  wraith: '#1a1a2e',
  wraithGlow: '#4a3aff',
  wraithEye: '#ff3366',
  swingArc: '#ffd700',
  healthBg: '#3a0d0d',
  healthFg: '#e74c3c',
  hungerBg: '#3a2a0d',
  hungerFg: '#f39c12',
  text: '#f0e8d8',
  textMuted: '#9a8a7a',
  panelBg: '#1a1d24',
  panelBorder: '#3a3d4a',
  buttonBg: '#2a2d3a',
  buttonHover: '#3a3d4a',
  buttonText: '#f0e8d8',
  disabledText: '#6a6d7a',
  particleWood: '#a08040',
  particleStone: '#8a8a8a',
  particleBerry: '#c0392b',
  particleCooked: '#d47a2a',
};

/** Where best score (days survived) is stored. */
export const BEST_KEY = 'emberfall.best';

/** Screens. */
export const SCREEN = {
  TITLE: 'title',
  PLAY: 'play',
  PAUSED: 'paused',
  OVER: 'over',
};

/** Input action flags. */
export const ACTION = {
  CONFIRM: 1,   // Start/restart
  PAUSE: 2,     // Pause/unpause
  GATHER: 4,    // E key
  BUILD: 8,     // B key
  COOK: 16,     // C key
  SWING: 32,    // Space / mouse click
  EAT: 64,      // F key - eat food
};