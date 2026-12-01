// Seeded random number generator (mulberry32).
// Same seed gives the same sequence, which makes screenshots repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random integer in [min, max] inclusive. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** Random float in [min, max). */
export function randomFloat(random, min, max) {
  return min + random() * (max - min);
}

/** Random element from array. */
export function randomChoice(random, arr) {
  return arr[Math.floor(random() * arr.length)];
}

/** Random point in a circle (uniform distribution). */
export function randomInCircle(random, cx, cy, radius) {
  const r = Math.sqrt(random()) * radius;
  const theta = random() * Math.PI * 2;
  return { x: cx + r * Math.cos(theta), y: cy + r * Math.sin(theta) };
}

/** Random point in a ring (uniform distribution). */
export function randomInRing(random, cx, cy, innerRadius, outerRadius) {
  const r = Math.sqrt(random() * (outerRadius * outerRadius - innerRadius * innerRadius) + innerRadius * innerRadius);
  const theta = random() * Math.PI * 2;
  return { x: cx + r * Math.cos(theta), y: cy + r * Math.sin(theta) };
}