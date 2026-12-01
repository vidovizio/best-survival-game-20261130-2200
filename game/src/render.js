// EMBERFALL — Rendering only.
// Draws the world, camera, vignette, particles, HUD, screens, build menu.

console.log('render.js loaded');

import {
  WORLD, VIEWPORT, PLAYER, DAY_NIGHT, RESOURCE, BUILDING, ITEMS, WRAITH, PARTICLE, PALETTE, UI, SCREEN, STAR,
} from './config.js';
import { KIND, EVENT } from './world.js';
import { createRandom } from './random.js';

/** Camera state. */
function createCamera() {
  return { x: 0, y: 0, scale: 1, viewX: 0, viewY: 0 };
}

/** Cached label for HUD numbers. */
function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const camera = createCamera();
  const fonts = new Map();

  // Cached labels
  const dayLabel = cachedLabel('Day ');
  const healthLabel = cachedLabel('HP: ');
  const hungerLabel = cachedLabel('Hunger: ');

  // Star field (initialized once with fixed seed for consistency)
  let stars = null;
  function initStars() {
    if (stars) return;
    const rand = createRandom(0xDEADBEEF);
    stars = [];
    for (let i = 0; i < STAR.count; i++) {
      stars.push({
        x: rand() * VIEWPORT.width,
        y: rand() * VIEWPORT.height * 0.6, // Upper 60% of screen (sky)
        size: STAR.minSize + rand() * (STAR.maxSize - STAR.minSize),
        phase: rand() * Math.PI * 2,
        brightness: 0.4 + rand() * 0.6,
      });
    }
  }

  function getFont(size) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${UI.font}`);
    return fonts.get(size);
  }

  function drawText(text, x, y, size, color, align = 'left', baseline = 'top') {
    ctx.font = getFont(size);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(text, x, y);
  }

  function drawTextStroke(text, x, y, size, color, strokeColor, align = 'left', baseline = 'top') {
    ctx.font = getFont(size);
    ctx.fillStyle = color;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    camera.scale = Math.min(width / VIEWPORT.width, height / VIEWPORT.height);
    camera.viewX = (width - VIEWPORT.width * camera.scale) * 0.5;
    camera.viewY = (height - VIEWPORT.height * camera.scale) * 0.5;
  }

  /** World to screen coordinates. */
  function worldToScreen(wx, wy) {
    return {
      x: (wx - camera.x) * camera.scale + camera.viewX,
      y: (wy - camera.y) * camera.scale + camera.viewY,
    };
  }

  /** Check if world rect is visible on screen. */
  function isVisible(wx, wy, radius) {
    const sx = (wx - camera.x) * camera.scale + camera.viewX;
    const sy = (wy - camera.y) * camera.scale + camera.viewY;
    const r = radius * camera.scale;
    return sx + r > 0 && sx - r < canvas.width && sy + r > 0 && sy - r < canvas.height;
  }

  /** Draw grass background with subtle pattern. */
  function drawGrass(state) {
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);

    // Subtle grass texture - draw small tufts
    ctx.fillStyle = PALETTE.grassLight;
    const startX = Math.floor(camera.x / 40) * 40;
    const startY = Math.floor(camera.y / 40) * 40;
    const endX = startX + VIEWPORT.width + 80;
    const endY = startY + VIEWPORT.height + 80;

    for (let gx = startX; gx < endX; gx += 40) {
      for (let gy = startY; gy < endY; gy += 40) {
        const screen = worldToScreen(gx + 20, gy + 20);
        if (screen.x > -10 && screen.x < VIEWPORT.width + 10 && screen.y > -10 && screen.y < VIEWPORT.height + 10) {
          // Deterministic pseudo-random tufts
          const hash = Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453;
          const offset = (hash - Math.floor(hash)) * 8 - 4;
          ctx.fillRect(screen.x + offset - 1, screen.y + offset - 1, 2, 2);
        }
      }
    }
  }

  /** Draw pond. */
  function drawPond() {
    const pondX = WORLD.width * 0.7;
    const pondY = WORLD.height * 0.7;
    const pondRadius = 280;

    if (!isVisible(pondX, pondY, pondRadius + 40)) return;

    const screen = worldToScreen(pondX, pondY);
    const r = pondRadius * camera.scale;

    // Water
    const grad = ctx.createRadialGradient(screen.x, screen.y, 0, screen.x, screen.y, r);
    grad.addColorStop(0, PALETTE.waterShallow);
    grad.addColorStop(0.6, PALETTE.water);
    grad.addColorStop(1, PALETTE.water);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Sand border
    ctx.strokeStyle = PALETTE.sand;
    ctx.lineWidth = 8 * camera.scale;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, r + 4 * camera.scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  /** Draw a tree. */
  function drawTree(res) {
    const screen = worldToScreen(res.x, res.y);
    const r = res.radius * camera.scale;
    if (screen.x + r < 0 || screen.x - r > VIEWPORT.width || screen.y + r < 0 || screen.y - r > VIEWPORT.height) return;

    // Trunk
    ctx.fillStyle = PALETTE.treeTrunk;
    ctx.fillRect(screen.x - 6 * camera.scale, screen.y, 12 * camera.scale, 18 * camera.scale);

    // Canopy (layered circles for depth)
    ctx.fillStyle = res.canopyColor;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y - 10 * camera.scale, 22 * camera.scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.treeCanopyLight;
    ctx.beginPath();
    ctx.arc(screen.x - 5 * camera.scale, screen.y - 18 * camera.scale, 14 * camera.scale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = res.canopyColor;
    ctx.beginPath();
    ctx.arc(screen.x + 8 * camera.scale, screen.y - 15 * camera.scale, 12 * camera.scale, 0, Math.PI * 2);
    ctx.fill();

    // Health indicator when damaged
    if (res.health < res.maxHealth) {
      const barW = 30 * camera.scale;
      const barH = 4 * camera.scale;
      const bx = screen.x - barW * 0.5;
      const by = screen.y - 35 * camera.scale;
      ctx.fillStyle = PALETTE.healthBg;
      ctx.fillRect(bx, by, barW, barH);
      ctx.fillStyle = PALETTE.healthFg;
      ctx.fillRect(bx, by, barW * (res.health / res.maxHealth), barH);
    }
  }

  /** Draw a rock. */
  function drawRock(res) {
    const screen = worldToScreen(res.x, res.y);
    const r = res.radius * camera.scale;
    if (screen.x + r < 0 || screen.x - r > VIEWPORT.width || screen.y + r < 0 || screen.y - r > VIEWPORT.height) return;

    // Rock shape - irregular polygon
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    const points = 7;
    for (let i = 0; i < points; i++) {
      const angle = (i / points) * Math.PI * 2;
      const radius = r * (0.7 + 0.3 * Math.sin(i * 2.3));
      const px = screen.x + Math.cos(angle) * radius;
      const py = screen.y + Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Highlight
    ctx.fillStyle = PALETTE.rockLight;
    ctx.beginPath();
    ctx.arc(screen.x - r * 0.3, screen.y - r * 0.3, r * 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Shadow
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath();
    ctx.arc(screen.x + r * 0.3, screen.y + r * 0.3, r * 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Health indicator
    if (res.health < res.maxHealth) {
      const barW = 30 * camera.scale;
      const barH = 4 * camera.scale;
      const bx = screen.x - barW * 0.5;
      const by = screen.y - 30 * camera.scale;
      ctx.fillStyle = PALETTE.healthBg;
      ctx.fillRect(bx, by, barW, barH);
      ctx.fillStyle = PALETTE.healthFg;
      ctx.fillRect(bx, by, barW * (res.health / res.maxHealth), barH);
    }
  }

  /** Draw a bush. */
  function drawBush(res, gameTime) {
    const screen = worldToScreen(res.x, res.y);
    const r = res.radius * camera.scale;
    if (screen.x + r < 0 || screen.x - r > VIEWPORT.width || screen.y + r < 0 || screen.y - r > VIEWPORT.height) return;

    // Bush base
    ctx.fillStyle = PALETTE.bush;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y + 4 * camera.scale, r * 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Berries
    if (res.active && res.health > 0) {
      ctx.fillStyle = res.berryColor || PALETTE.bushBerry;
      const berryCount = Math.max(1, Math.round(3 * (res.health / res.maxHealth)));
      for (let i = 0; i < berryCount; i++) {
        const angle = (i / Math.max(1, berryCount - 1)) * Math.PI * 2 + gameTime * 0.5;
        const bx = screen.x + Math.cos(angle) * r * 0.5;
        const by = screen.y + Math.sin(angle) * r * 0.5 - 4 * camera.scale;
        ctx.beginPath();
        ctx.arc(bx, by, 4 * camera.scale, 0, Math.PI * 2);
        ctx.fill();
        // Highlight
        ctx.fillStyle = '#e05040';
        ctx.beginPath();
        ctx.arc(bx - 1 * camera.scale, by - 1 * camera.scale, 1.5 * camera.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = res.berryColor || PALETTE.bushBerry;
      }
    }

    // Health indicator
    if (res.health < res.maxHealth) {
      const barW = 30 * camera.scale;
      const barH = 4 * camera.scale;
      const bx = screen.x - barW * 0.5;
      const by = screen.y - 28 * camera.scale;
      ctx.fillStyle = PALETTE.healthBg;
      ctx.fillRect(bx, by, barW, barH);
      ctx.fillStyle = PALETTE.healthFg;
      ctx.fillRect(bx, by, barW * (res.health / res.maxHealth), barH);
    }
  }

  /** Draw campfire. */
  function drawCampfire(bld) {
    const screen = worldToScreen(bld.x, bld.y);
    const r = bld.radius * camera.scale;
    if (screen.x + r < 0 || screen.x - r > VIEWPORT.width || screen.y + r < 0 || screen.y - r > VIEWPORT.height) return;

    // Base
    ctx.fillStyle = PALETTE.campfire;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y + 4 * camera.scale, r, 0, Math.PI * 2);
    ctx.fill();

    // Logs
    ctx.fillStyle = '#4a2c10';
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2 - Math.PI * 0.5;
      const logX = screen.x + Math.cos(angle) * r * 0.5;
      const logY = screen.y + Math.sin(angle) * r * 0.5;
      ctx.save();
      ctx.translate(logX, logY);
      ctx.rotate(angle + Math.PI * 0.5);
      ctx.fillRect(-12 * camera.scale, -4 * camera.scale, 24 * camera.scale, 8 * camera.scale);
      ctx.restore();
    }

    // Flames and embers when burning
    if (bld.burning) {
      // Glow
      const glow = ctx.createRadialGradient(screen.x, screen.y, 0, screen.x, screen.y, r * 2.5);
      glow.addColorStop(0, 'rgba(255, 107, 26, 0.3)');
      glow.addColorStop(1, 'rgba(255, 107, 26, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, r * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Draw wall. */
  function drawWall(bld) {
    const screen = worldToScreen(bld.x, bld.y);
    const hw = (bld.width * 0.5) * camera.scale;
    const hh = (bld.height * 0.5) * camera.scale;
    if (screen.x + hw < 0 || screen.x - hw > VIEWPORT.width || screen.y + hh < 0 || screen.y - hh > VIEWPORT.height) return;

    // Wall body
    ctx.fillStyle = PALETTE.wall;
    ctx.fillRect(screen.x - hw, screen.y - hh, hw * 2, hh * 2);

    // Planks texture
    ctx.strokeStyle = PALETTE.wallDark;
    ctx.lineWidth = 1 * camera.scale;
    for (let i = -1; i <= 1; i++) {
      const y = screen.y + i * hh * 0.66;
      ctx.beginPath();
      ctx.moveTo(screen.x - hw, y);
      ctx.lineTo(screen.x + hw, y);
      ctx.stroke();
    }
    // Vertical planks
    for (let i = -1; i <= 1; i++) {
      const x = screen.x + i * hw * 0.66;
      ctx.beginPath();
      ctx.moveTo(x, screen.y - hh);
      ctx.lineTo(x, screen.y + hh);
      ctx.stroke();
    }

    // Health indicator
    if (bld.health < bld.maxHealth) {
      const barW = 40 * camera.scale;
      const barH = 4 * camera.scale;
      const bx = screen.x - barW * 0.5;
      const by = screen.y - hh - 12 * camera.scale;
      ctx.fillStyle = PALETTE.healthBg;
      ctx.fillRect(bx, by, barW, barH);
      ctx.fillStyle = PALETTE.healthFg;
      ctx.fillRect(bx, by, barW * (bld.health / bld.maxHealth), barH);
    }
  }

  /** Draw lean-to (spawn shelter). */
  function drawLeanTo(bld) {
    const screen = worldToScreen(bld.x + 30, bld.y + 30);
    if (screen.x + 60 < 0 || screen.x - 60 > VIEWPORT.width || screen.y + 60 < 0 || screen.y - 60 > VIEWPORT.height) return;

    // Simple lean-to: three poles and a roof
    ctx.strokeStyle = PALETTE.treeTrunk;
    ctx.lineWidth = 4 * camera.scale;
    ctx.lineCap = 'round';

    // Poles
    ctx.beginPath();
    ctx.moveTo(screen.x - 30 * camera.scale, screen.y + 30 * camera.scale);
    ctx.lineTo(screen.x - 30 * camera.scale, screen.y - 20 * camera.scale);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(screen.x + 30 * camera.scale, screen.y + 30 * camera.scale);
    ctx.lineTo(screen.x + 30 * camera.scale, screen.y - 20 * camera.scale);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(screen.x, screen.y + 30 * camera.scale);
    ctx.lineTo(screen.x, screen.y - 35 * camera.scale);
    ctx.stroke();

    // Roof
    ctx.fillStyle = PALETTE.wall;
    ctx.beginPath();
    ctx.moveTo(screen.x - 40 * camera.scale, screen.y - 10 * camera.scale);
    ctx.lineTo(screen.x + 40 * camera.scale, screen.y - 10 * camera.scale);
    ctx.lineTo(screen.x, screen.y - 40 * camera.scale);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = PALETTE.wallDark;
    ctx.lineWidth = 2 * camera.scale;
    ctx.beginPath();
    ctx.moveTo(screen.x - 40 * camera.scale, screen.y - 10 * camera.scale);
    ctx.lineTo(screen.x, screen.y - 40 * camera.scale);
    ctx.lineTo(screen.x + 40 * camera.scale, screen.y - 10 * camera.scale);
    ctx.stroke();
  }

  /** Draw wraith. */
  function drawWraith(w, state) {
    const screen = worldToScreen(w.x, w.y);
    const r = w.radius * camera.scale;
    if (screen.x + r < 0 || screen.x - r > VIEWPORT.width || screen.y + r < 0 || screen.y - r > VIEWPORT.height) return;

    // Body - wispy shape
    ctx.fillStyle = w.color;
    ctx.beginPath();
    const spikes = 8;
    for (let i = 0; i < spikes; i++) {
      const angle = (i / spikes) * Math.PI * 2 + state.gameTime * 2;
      const radius = r * (0.6 + 0.4 * Math.sin(angle * 2 + state.gameTime * 3));
      const px = screen.x + Math.cos(angle) * radius;
      const py = screen.y + Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Glow
    const glow = ctx.createRadialGradient(screen.x, screen.y, 0, screen.x, screen.y, r * 1.5);
    glow.addColorStop(0, w.glowColor + '80');
    glow.addColorStop(1, w.glowColor + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, r * 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = w.eyeColor;
    const eyeOffset = r * 0.3;
    const eyeAngle = Math.atan2(state.player.y - w.y, state.player.x - w.x);
    ctx.beginPath();
    ctx.arc(screen.x + Math.cos(eyeAngle) * eyeOffset, screen.y + Math.sin(eyeAngle) * eyeOffset, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(screen.x + Math.cos(eyeAngle + 0.8) * eyeOffset, screen.y + Math.sin(eyeAngle + 0.8) * eyeOffset, r * 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Burning effect at dawn
    if (w.burnTimer > 0) {
      ctx.fillStyle = `rgba(255, 100, 50, ${Math.min(1, w.burnTimer * 2)})`;
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, r * (1 + w.burnTimer), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Draw player. */
  function drawPlayer(p, dayNight) {
    const screen = worldToScreen(p.x, p.y);
    const r = p.radius * camera.scale;

    // Swing arc
    if (p.swingTimer > 0) {
      const swingProgress = 1 - p.swingTimer / PLAYER.swingDuration;
      const startAngle = p.facingAngle - PLAYER.swingAngle * 0.5;
      const endAngle = startAngle + PLAYER.swingAngle * swingProgress;
      ctx.strokeStyle = PALETTE.swingArc;
      ctx.lineWidth = 6 * camera.scale;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.7 * (1 - swingProgress);
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, (PLAYER.swingRange + 8) * camera.scale, startAngle, endAngle);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Player body
    ctx.fillStyle = p.invulnerableTimer > 0 && Math.floor(p.invulnerableTimer * 10) % 2 === 0
      ? 'rgba(244, 213, 138, 0.5)' : PALETTE.player;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Outline
    ctx.strokeStyle = PALETTE.playerOutline;
    ctx.lineWidth = 2 * camera.scale;
    ctx.stroke();

    // Facing indicator
    ctx.fillStyle = PALETTE.playerOutline;
    ctx.beginPath();
    ctx.arc(screen.x + Math.cos(p.facingAngle) * r * 0.6, screen.y + Math.sin(p.facingAngle) * r * 0.6, r * 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Light radius indicator (subtle)
    if (dayNight.isNight) {
      ctx.strokeStyle = 'rgba(255, 220, 150, 0.15)';
      ctx.lineWidth = 1 * camera.scale;
      ctx.setLineDash([10 * camera.scale, 5 * camera.scale]);
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, PLAYER.lightRadius * camera.scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  /** Draw particles. */
  function drawParticles(particles) {
    for (const pt of particles) {
      if (!pt.active) continue;
      const screen = worldToScreen(pt.x, pt.y);
      const alpha = pt.life / pt.maxLife;
      const size = pt.size * camera.scale * alpha;
      if (size < 0.5) continue;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** Draw floating texts. */
  function drawFloatTexts(floatTexts) {
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'center';
    for (const ft of floatTexts) {
      if (!ft.active) continue;
      const screen = worldToScreen(ft.x, ft.y);
      const alpha = ft.life / ft.maxLife;
      ctx.globalAlpha = alpha;
      ctx.font = getFont(16 * alpha + 8);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, screen.x, screen.y);
    }
    ctx.globalAlpha = 1;
  }

  /** Draw vignette darkness for night. */
  function drawVignette(darkness, player, buildings) {
    if (darkness <= 0) return;

    // Player light
    const pScreen = worldToScreen(player.x, player.y);
    const playerLightRadius = PLAYER.lightRadius * camera.scale;

    // Campfire lights
    const lightSources = [{ x: pScreen.x, y: pScreen.y, radius: playerLightRadius, intensity: 1 }];
    for (const bld of buildings) {
      if (bld.active && bld.kind === KIND.CAMPFIRE && bld.burning) {
        const s = worldToScreen(bld.x, bld.y);
        lightSources.push({ x: s.x, y: s.y, radius: bld.lightRadius * camera.scale, intensity: 1.2 });
      }
    }

    // Draw darkness as full-screen overlay with light holes punched out
    // We'll use a canvas composite operation trick: draw darkness, then draw lights with destination-out
    ctx.save();
    ctx.globalAlpha = darkness;
    ctx.fillStyle = 'rgba(5, 5, 15, 1)';
    ctx.fillRect(0, 0, VIEWPORT.width, VIEWPORT.height);

    // Punch out light areas
    ctx.globalCompositeOperation = 'destination-out';
    for (const light of lightSources) {
      const grad = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, light.radius);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.7, 'rgba(0,0,0,0.3)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(light.x, light.y, light.radius * 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Draw star field at night. */
  function drawStars(darkness, gameTime) {
    if (darkness <= 0.05) return; // Only show when night is approaching
    initStars();
    const alpha = Math.min(darkness * 1.5, 1); // Fade in with darkness
    ctx.save();
    ctx.globalAlpha = alpha;
    for (const star of stars) {
      // Twinkle effect
      const twinkle = Math.sin(gameTime * STAR.twinkleSpeed + star.phase) * 0.3 + 0.7;
      const size = star.size * twinkle;
      const starAlpha = star.brightness * twinkle;
      ctx.globalAlpha = alpha * starAlpha;
      ctx.fillStyle = STAR.color;
      ctx.beginPath();
      ctx.arc(star.x, star.y, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Draw HUD. */
  function drawHUD(state) {
    const p = state.player;
    const inv = state.inventory;
    const dn = state.dayNight;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0); // Reset to screen pixels

    const scale = camera.scale;
    const pad = 16 * scale;
    const barW = UI.barWidth * scale;
    const barH = UI.barHeight * scale;
    const iconSize = UI.iconSize * scale;
    const slotSize = UI.slotSize * scale;
    const slotGap = UI.slotGap * scale;

    // Top-left: Day counter
    ctx.fillStyle = PALETTE.panelBg + 'cc';
    ctx.fillRect(pad - 8 * scale, pad - 8 * scale, 140 * scale, 40 * scale);
    drawText(dayLabel(state.score), pad, pad, 20 * scale, PALETTE.text);

    // Top-center: Time of day indicator
    const phase = dn.time / dn.cycleDuration;
    const timeX = canvas.width * 0.5 - 100 * scale;
    const timeY = pad;
    ctx.fillStyle = PALETTE.panelBg + 'cc';
    ctx.fillRect(timeX - 8 * scale, timeY - 8 * scale, 200 * scale, 40 * scale);

    // Sun/moon icon
    const iconR = 14 * scale;
    const iconX = timeX + iconR + 4 * scale;
    const iconY = timeY + 18 * scale;
    if (dn.isNight) {
      // Moon
      ctx.fillStyle = '#e8e8f0';
      ctx.beginPath();
      ctx.arc(iconX, iconY, iconR, 0, Math.PI * 2);
      ctx.fill();
      // Crescent shadow
      ctx.fillStyle = PALETTE.backdrop;
      ctx.beginPath();
      ctx.arc(iconX + 4 * scale, iconY - 2 * scale, iconR * 0.7, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Sun
      const sunGrad = ctx.createRadialGradient(iconX, iconY, 0, iconX, iconY, iconR * 1.5);
      sunGrad.addColorStop(0, '#fff8cc');
      sunGrad.addColorStop(1, '#ffcc00');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(iconX, iconY, iconR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Day progress bar
    const progW = 160 * scale;
    const progH = 6 * scale;
    const progX = iconX + iconR + 10 * scale;
    const progY = timeY + 18 * scale - progH * 0.5;
    ctx.fillStyle = PALETTE.hungerBg;
    ctx.fillRect(progX, progY, progW, progH);
    ctx.fillStyle = dn.isNight ? '#6a5acd' : '#ffd700';
    ctx.fillRect(progX, progY, progW * phase, progH);

    // Top-right: Health and Hunger bars
    const barsX = canvas.width - pad - barW;
    const barsY = pad;

    // Health
    ctx.fillStyle = PALETTE.panelBg + 'cc';
    ctx.fillRect(barsX - 8 * scale, barsY - 8 * scale, barW + 16 * scale, barH * 2 + 16 * scale + 8 * scale);

    drawText(healthLabel(Math.max(0, Math.ceil(p.health))), barsX, barsY, 14 * scale, PALETTE.text);
    ctx.fillStyle = PALETTE.healthBg;
    ctx.fillRect(barsX, barsY + 18 * scale, barW, barH);
    ctx.fillStyle = PALETTE.healthFg;
    ctx.fillRect(barsX, barsY + 18 * scale, barW * clamp(p.health / p.maxHealth, 0, 1), barH);

    // Hunger
    drawText(hungerLabel(Math.max(0, Math.ceil(p.hunger))), barsX, barsY + 18 * scale + barH + 4 * scale, 14 * scale, PALETTE.text);
    ctx.fillStyle = PALETTE.hungerBg;
    ctx.fillRect(barsX, barsY + 36 * scale + barH + 4 * scale, barW, barH);
    const hungerColor = p.hunger > 30 ? PALETTE.hungerFg : p.hunger > 10 ? '#e67e22' : '#e74c3c';
    ctx.fillStyle = hungerColor;
    ctx.fillRect(barsX, barsY + 36 * scale + barH + 4 * scale, barW * clamp(p.hunger / p.maxHunger, 0, 1), barH);

    // Bottom-center: Inventory
    const invY = canvas.height - pad - slotSize - 8 * scale;
    const invStartX = canvas.width * 0.5 - (4 * slotSize + 3 * slotGap) * 0.5;
    const items = ['wood', 'stone', 'berries', 'cooked'];

    ctx.fillStyle = PALETTE.panelBg + 'cc';
    ctx.fillRect(invStartX - 10 * scale, invY - 8 * scale, 4 * slotSize + 3 * slotGap + 20 * scale, slotSize + 16 * scale);

    for (let i = 0; i < 4; i++) {
      const item = items[i];
      const count = inv[item] || 0;
      const sx = invStartX + i * (slotSize + slotGap);
      const sy = invY;

      // Slot background
      ctx.fillStyle = i === inv.selectedSlot ? PALETTE.buttonHover : PALETTE.buttonBg;
      ctx.fillRect(sx, sy, slotSize, slotSize);

      // Selection highlight
      if (i === inv.selectedSlot) {
        ctx.strokeStyle = PALETTE.text;
        ctx.lineWidth = 2 * scale;
        ctx.strokeRect(sx + 2 * scale, sy + 2 * scale, slotSize - 4 * scale, slotSize - 4 * scale);
      }

      // Item icon (colored square with symbol)
      const itemDef = ITEMS[item];
      ctx.fillStyle = itemDef.color;
      ctx.fillRect(sx + 6 * scale, sy + 6 * scale, slotSize - 12 * scale, slotSize - 12 * scale);

      // Item initial
      ctx.font = getFont(16 * scale);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(itemDef.name[0].toUpperCase(), sx + slotSize * 0.5, sy + slotSize * 0.5 - 2 * scale);

      // Count
      if (count > 0) {
        ctx.font = getFont(12 * scale);
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(String(count), sx + slotSize - 4 * scale, sy + slotSize - 2 * scale);
      }
    }

    // Build menu hint
    if (!state.buildMenu.open) {
      drawText('[B] Build  [E] Gather  [F] Eat  [C] Cook  [Space] Swing  [P/Esc] Pause',
        canvas.width * 0.5, canvas.height - pad, 13 * scale, PALETTE.textMuted, 'center', 'bottom');
    }

    ctx.restore();
  }

  /** Draw build menu. */
  function drawBuildMenu(state) {
    if (!state.buildMenu.open) return;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const scale = camera.scale;
    const panelW = UI.panelWidth * scale;
    const panelX = canvas.width * 0.5 - panelW * 0.5;
    const panelY = canvas.height * 0.5 - 150 * scale;
    const itemH = 60 * scale;

    // Background
    ctx.fillStyle = PALETTE.panelBg;
    ctx.fillRect(panelX, panelY, panelW, 320 * scale);
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 2 * scale;
    ctx.strokeRect(panelX, panelY, panelW, 320 * scale);

    // Title
    drawText('BUILD MENU', canvas.width * 0.5, panelY + 30 * scale, 24 * scale, PALETTE.text, 'center');

    // Items
    for (let i = 0; i < state.buildMenu.items.length; i++) {
      const item = state.buildMenu.items[i];
      const iy = panelY + 70 * scale + i * itemH;
      const selected = i === state.buildMenu.selected;

      // Item background
      ctx.fillStyle = selected ? PALETTE.buttonHover : PALETTE.buttonBg;
      ctx.fillRect(panelX + 10 * scale, iy, panelW - 20 * scale, itemH - 10 * scale);

      if (selected) {
        ctx.strokeStyle = PALETTE.text;
        ctx.lineWidth = 2 * scale;
        ctx.strokeRect(panelX + 12 * scale, iy + 2 * scale, panelW - 24 * scale, itemH - 14 * scale);
      }

      // Item name
      const canAfford = Object.entries(item.cost).every(([k, v]) => (state.inventory[k] || 0) >= v);
      drawText(item.name, panelX + 20 * scale, iy + 10 * scale, 18 * scale,
        canAfford ? PALETTE.text : PALETTE.disabledText);

      // Cost
      let costText = '';
      for (const [k, v] of Object.entries(item.cost)) {
        const have = state.inventory[k] || 0;
        costText += `${ITEMS[k].name[0]}:${have}/${v}  `;
      }
      drawText(costText.trim(), panelX + 20 * scale, iy + 32 * scale, 13 * scale,
        canAfford ? PALETTE.textMuted : PALETTE.disabledText);

      // Description
      drawText(item.desc, panelW * 0.5 + panelX, iy + 48 * scale, 12 * scale, PALETTE.textMuted, 'center');
    }

    // Controls hint
    drawText('[↑/↓] Select  [Enter/Space] Build  [B/Esc] Close',
      canvas.width * 0.5, panelY + 290 * scale, 13 * scale, PALETTE.textMuted, 'center');

    ctx.restore();
  }

  /** Draw screen panels (title, pause, game over). */
  function drawPanel(title, lines, prompt, showStats = null) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const scale = camera.scale;
    const panelW = 500 * scale;
    const lineH = 36 * scale;
    const height = 100 * scale + lines.length * lineH + 80 * scale + (showStats ? 80 * scale : 0);
    const x = canvas.width * 0.5 - panelW * 0.5;
    const y = canvas.height * 0.5 - height * 0.5;

    // Dim background
    ctx.fillStyle = 'rgba(13, 15, 20, 0.92)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Panel
    ctx.fillStyle = PALETTE.panelBg;
    ctx.fillRect(x, y, panelW, height);
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 2 * scale;
    ctx.strokeRect(x, y, panelW, height);

    // Title
    drawTextStroke(title, canvas.width * 0.5, y + 60 * scale, 40 * scale, PALETTE.text, PALETTE.backdrop, 'center');

    // Lines
    for (let i = 0; i < lines.length; i++) {
      drawText(lines[i], canvas.width * 0.5, y + 100 * scale + i * lineH, 20 * scale, PALETTE.textMuted, 'center');
    }

    // Stats
    if (showStats) {
      const sy = y + 100 * scale + lines.length * lineH + 20 * scale;
      drawText(`Days Survived: ${showStats.days}`, canvas.width * 0.5, sy, 22 * scale, PALETTE.text, 'center');
      drawText(`Items Crafted: ${showStats.crafted}`, canvas.width * 0.5, sy + 32 * scale, 22 * scale, PALETTE.text, 'center');
      drawText(`Score: ${showStats.days + showStats.crafted}`, canvas.width * 0.5, sy + 64 * scale, 24 * scale, PALETTE.coin || '#f2c94c', 'center');
    }

    // Prompt
    drawText(prompt, canvas.width * 0.5, y + height - 35 * scale, 22 * scale, PALETTE.coin || '#f2c94c', 'center');

    ctx.restore();
  }

  let lastScreen = null;
  let lastDarkness = -1;

  /** Main draw function. */
  function draw(state, screen, best) {
    console.log('render.js: draw called, screen=', screen);
    // Update camera to follow player
    camera.x = clamp(state.player.x, VIEWPORT.width * 0.5, WORLD.width - VIEWPORT.width * 0.5);
    camera.y = clamp(state.player.y, VIEWPORT.height * 0.5, WORLD.height - VIEWPORT.height * 0.5);

    // Clear
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw star field (screen-space, behind world)
    drawStars(state.dayNight.darkness, state.gameTime);

    // Transform to viewport coordinates
    ctx.setTransform(camera.scale, 0, 0, camera.scale, camera.viewX - camera.x * camera.scale, camera.viewY - camera.y * camera.scale);

    // Draw world
    drawGrass(state);
    drawPond();

    // Draw resources
    for (const res of state.resources) {
      if (!res.active) continue;
      if (res.kind === KIND.TREE) drawTree(res);
      else if (res.kind === KIND.ROCK) drawRock(res);
      else if (res.kind === KIND.BUSH) drawBush(res, state.gameTime);
    }

    // Draw buildings
    for (const bld of state.buildings) {
      if (!bld.active) continue;
      if (bld.kind === 'lean-to') drawLeanTo(bld);
      else if (bld.kind === KIND.CAMFIRE) drawCampfire(bld);
      else if (bld.kind === KIND.WALL) drawWall(bld);
    }

    // Draw wraiths
    for (const w of state.wraiths) {
      if (w.active) drawWraith(w, state);
    }

    // Draw player
    drawPlayer(state.player, state.dayNight);

    // Draw particles and float texts (on top)
    drawParticles(state.particles);
    drawFloatTexts(state.floatTexts);

    // Draw vignette (night darkness)
    drawVignette(state.dayNight.darkness, state.player, state.buildings);

    // Reset transform for HUD/UI
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Draw HUD during play
    if (screen === SCREEN.PLAY || screen === SCREEN.PAUSED) {
      drawHUD(state);
    }

    // Draw build menu
    if (state.buildMenu.open && screen === SCREEN.PLAY) {
      drawBuildMenu(state);
    }

    // Draw screen panels
    if (screen === SCREEN.TITLE) {
      drawPanel('EMBERFALL', [
        'The ember falls. The hollow wake.',
        'Survive the night. Build fire. Endure.',
      ], 'Press [Space] or Click to Begin');
    } else if (screen === SCREEN.PAUSED) {
      drawPanel('PAUSED', ['The world waits.'], 'Press [P] or [Esc] to Resume');
    } else if (screen === SCREEN.OVER) {
      drawPanel('GAME OVER', [
        `The ember faded on Day ${state.score}.`,
      ], 'Press [Space] or Click to Restart', {
        days: state.score,
        crafted: state.itemsCrafted,
      });
    }
  }

  // Expose clamp for camera
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}