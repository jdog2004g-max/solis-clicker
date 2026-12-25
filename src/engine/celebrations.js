import { rootState } from '../core/state.js';

const ERA_CELEBRATION_PALETTES = {
  egypt:      { primary: '#ffd95c', secondary: '#ff9d2e', accent: '#38bdf8', rim: '#78480a', label: 'gold' },
  greece:     { primary: '#ffe082', secondary: '#60a5fa', accent: '#e0f2fe', rim: '#1e3a8a', label: 'gold' },
  rome:       { primary: '#fbbf24', secondary: '#ef4444', accent: '#fde68a', rim: '#7f1d1d', label: 'gold' },
  norse:      { primary: '#6ee7b7', secondary: '#38bdf8', accent: '#c4b5fd', rim: '#065f46', label: 'rune' },
  camelot:    { primary: '#fde047', secondary: '#34d399', accent: '#f87171', rim: '#713f12', label: 'gold' },
  industrial: { primary: '#fbbf24', secondary: '#f97316', accent: '#fcd34d', rim: '#7c2d12', label: 'brass' },
  wwii:       { primary: '#fde047', secondary: '#60a5fa', accent: '#f8fafc', rim: '#1e3a5f', label: 'star' },
  apollo:     { primary: '#fde68a', secondary: '#38bdf8', accent: '#e2e8f0', rim: '#475569', label: 'foil' },
  modern:     { primary: '#38bdf8', secondary: '#a78bfa', accent: '#34d399', rim: '#0f172a', label: 'neon' },
  blackjack:  { primary: '#facc15', secondary: '#10b981', accent: '#f43f5e', rim: '#064e3b', label: 'chip' },
};

const TIER_PRESETS = {
  big:       { coins: 24, sparks: 28, ribbons: 14, rings: 1, waves: 1, shake: 'soft' },
  mega:      { coins: 48, sparks: 56, ribbons: 26, rings: 2, waves: 2, shake: 'med' },
  jackpot:   { coins: 84, sparks: 92, ribbons: 44, rings: 3, waves: 3, shake: 'heavy' },
  blackjack: { coins: 44, sparks: 48, ribbons: 22, rings: 2, waves: 2, shake: 'soft' },
  ascend:    { coins: 76, sparks: 84, ribbons: 40, rings: 3, waves: 3, shake: 'heavy' },
};

function getCelebrationConfig(tier = 'big', { lowFx = false, era = 'egypt', coinOverride = null } = {}) {
  const base = TIER_PRESETS[tier] || TIER_PRESETS.big;
  const palette = ERA_CELEBRATION_PALETTES[era] || ERA_CELEBRATION_PALETTES.egypt;
  const scale = lowFx ? 0.30 : 1.0;
  const rawCoins = typeof coinOverride === 'number' && coinOverride > 0 ? Math.max(base.coins, coinOverride) : base.coins;
  return {
    tier: TIER_PRESETS[tier] ? tier : 'big',
    era: ERA_CELEBRATION_PALETTES[era] ? era : 'egypt',
    coins: Math.max(4, Math.round(rawCoins * scale)),
    sparks: Math.max(6, Math.round(base.sparks * scale)),
    ribbons: Math.max(0, lowFx ? 0 : Math.round(base.ribbons * scale)),
    rings: lowFx ? Math.min(1, base.rings) : base.rings,
    waves: lowFx ? 1 : base.waves,
    shake: lowFx ? 'none' : base.shake,
    palette,
  };
}

let rafId = 0;
let particles = [];
let rings = [];
let waveTimers = [];
let canvasCtx = null;
let canvasEl = null;
let viewW = 0;
let viewH = 0;
let lastFrameTs = 0;

function ensureCanvas() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;
  if (!canvasEl) canvasEl = document.getElementById('celebrationCanvas');
  if (!canvasEl) return null;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  if (viewW !== w || viewH !== h || canvasEl.width !== Math.round(w * dpr) || canvasEl.height !== Math.round(h * dpr)) {
    viewW = w;
    viewH = h;
    canvasEl.width = Math.round(w * dpr);
    canvasEl.height = Math.round(h * dpr);
  }
  canvasCtx = canvasEl.getContext('2d');
  if (canvasCtx) canvasCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return canvasCtx;
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function spawnWave(cfg, waveIndex) {
  const { palette } = cfg;
  const cx = viewW * 0.5;
  const cy = viewH * 0.44;
  const isChip = cfg.era === 'blackjack';
  const coinCount = Math.max(3, Math.round(cfg.coins / cfg.waves));
  const sparkCount = Math.max(4, Math.round(cfg.sparks / cfg.waves));
  const ribbonCount = Math.round(cfg.ribbons / cfg.waves);

  // Shockwave halo rings
  if (waveIndex < cfg.rings) {
    rings.push({
      x: cx,
      y: cy,
      r: 18,
      maxR: Math.max(viewW, viewH) * (0.42 + waveIndex * 0.10),
      color: waveIndex % 2 === 0 ? palette.primary : palette.secondary,
      alpha: 0.78,
      lineWidth: 6 - waveIndex,
      speed: 780 + waveIndex * 140,
    });
  }

  // Spinning 3D coins / casino chips (fountain + side cannons on mega/jackpot)
  const dualCannons = cfg.tier === 'jackpot' || cfg.tier === 'ascend' || cfg.tier === 'mega';
  for (let i = 0; i < coinCount; i++) {
    let sx = cx + rand(-90, 90);
    let sy = viewH * 0.78 + rand(-24, 30);
    let vx = rand(-280, 280);
    let vy = rand(-860, -500);
    if (dualCannons && i % 3 !== 0) {
      const fromLeft = i % 2 === 0;
      sx = fromLeft ? viewW * 0.08 : viewW * 0.92;
      sy = viewH * 0.74 + rand(-40, 40);
      vx = fromLeft ? rand(180, 520) : rand(-520, -180);
      vy = rand(-820, -440);
    }
    particles.push({
      kind: isChip ? 'chip' : 'coin',
      x: sx, y: sy, vx, vy,
      size: isChip ? rand(10, 14) : rand(8, 13),
      spin: rand(0, Math.PI * 2),
      spinSpeed: rand(6, 13) * (Math.random() < 0.5 ? 1 : -1),
      tilt: rand(-0.6, 0.6),
      color: i % 5 === 0 ? palette.secondary : palette.primary,
      rim: palette.rim,
      accent: palette.accent,
      bounces: 0,
      life: 0,
      maxLife: rand(2.1, 3.2),
    });
  }

  // Radial starburst sparks
  const bx = waveIndex === 0 ? cx : cx + rand(-viewW * 0.22, viewW * 0.22);
  const by = waveIndex === 0 ? cy : cy + rand(-viewH * 0.14, viewH * 0.12);
  for (let i = 0; i < sparkCount; i++) {
    const angle = (Math.PI * 2 * i) / sparkCount + rand(-0.14, 0.14);
    const speed = rand(140, cfg.tier === 'jackpot' || cfg.tier === 'ascend' ? 560 : 410);
    particles.push({
      kind: 'spark',
      x: bx, y: by,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      size: rand(2.2, 5.2),
      color: i % 3 === 0 ? palette.primary : i % 3 === 1 ? palette.secondary : palette.accent,
      life: 0,
      maxLife: rand(0.65, 1.35),
      twinkle: rand(0, Math.PI * 2),
    });
  }

  // Confetti ribbons
  for (let i = 0; i < ribbonCount; i++) {
    particles.push({
      kind: 'ribbon',
      x: cx + rand(-viewW * 0.35, viewW * 0.35),
      y: rand(-40, viewH * 0.24),
      vx: rand(-110, 110),
      vy: rand(120, 260),
      w: rand(6, 12),
      h: rand(3, 5.5),
      rot: rand(0, Math.PI * 2),
      rotSpeed: rand(-9, 9),
      sway: rand(0, Math.PI * 2),
      color: i % 3 === 0 ? palette.primary : i % 3 === 1 ? palette.secondary : palette.accent,
      life: 0,
      maxLife: rand(1.9, 3.0),
    });
  }
}

function drawFrame(ts) {
  if (!canvasCtx || !canvasEl) { stopCelebration(); return; }
  const dt = lastFrameTs ? Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000)) : 0.016;
  lastFrameTs = ts;

  const ctx = canvasCtx;
  ctx.clearRect(0, 0, viewW, viewH);

  // Draw shockwave halo rings
  for (let i = rings.length - 1; i >= 0; i--) {
    const rg = rings[i];
    rg.r += rg.speed * dt;
    rg.alpha = Math.max(0, 0.78 * (1 - rg.r / rg.maxR));
    if (rg.r >= rg.maxR || rg.alpha <= 0.01) { rings.splice(i, 1); continue; }
    ctx.save();
    ctx.globalAlpha = rg.alpha;
    ctx.strokeStyle = rg.color;
    ctx.lineWidth = Math.max(1, rg.lineWidth * (1 - rg.r / rg.maxR));
    ctx.beginPath();
    ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Draw particles
  const gravity = 980;
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life += dt;
    if (p.life >= p.maxLife) { particles.splice(i, 1); continue; }
    const t = p.life / p.maxLife;
    const alpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);

    if (p.kind === 'coin' || p.kind === 'chip') {
      p.vy += gravity * dt;
      p.vx *= 0.992;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.spin += p.spinSpeed * dt;
      const floorY = viewH - p.size - 4;
      if (p.y > floorY && p.vy > 0 && p.bounces < 2) {
        p.y = floorY;
        p.vy = -p.vy * 0.44;
        p.vx *= 0.78;
        p.bounces++;
      }
      const scaleX = Math.max(0.18, Math.abs(Math.cos(p.spin)));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.tilt);
      ctx.scale(scaleX, 1);
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.lineWidth = p.kind === 'chip' ? 3 : 2;
      ctx.strokeStyle = p.kind === 'chip' ? '#fff7d6' : p.rim;
      ctx.stroke();
      // Specular glint / chip inner ring
      ctx.beginPath();
      ctx.arc(p.kind === 'chip' ? 0 : -p.size * 0.25, p.kind === 'chip' ? 0 : -p.size * 0.25, p.size * (p.kind === 'chip' ? 0.56 : 0.28), 0, Math.PI * 2);
      if (p.kind === 'chip') {
        ctx.strokeStyle = p.accent;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.68)';
        ctx.fill();
      }
      ctx.restore();
    } else if (p.kind === 'spark') {
      p.vx *= 0.94;
      p.vy = p.vy * 0.94 + 210 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const tw = 0.65 + 0.35 * Math.sin(p.life * 24 + p.twinkle);
      ctx.save();
      ctx.globalAlpha = alpha * tw;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 - t * 0.55), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 'ribbon') {
      p.sway += dt * 4.5;
      p.x += (p.vx + Math.sin(p.sway) * 65) * dt;
      p.y += p.vy * dt;
      p.rot += p.rotSpeed * dt;
      ctx.save();
      ctx.globalAlpha = alpha * 0.92;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
      ctx.restore();
    }
  }

  if (particles.length > 0 || rings.length > 0 || waveTimers.length > 0) {
    rafId = requestAnimationFrame(drawFrame);
  } else {
    rafId = 0;
    lastFrameTs = 0;
    ctx.clearRect(0, 0, viewW, viewH);
  }
}

function playCelebration(tier = 'big', opts = {}) {
  if (typeof document === 'undefined' || document.hidden) return false;
  if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return false;
  }
  const ctx = ensureCanvas();
  if (!ctx) return false;

  const lowFx = opts.lowFx !== undefined ? Boolean(opts.lowFx) : Boolean(rootState.lowFx);
  const era = opts.era || (rootState.inBlackjack ? 'blackjack' : rootState.activeEra || 'egypt');
  const cfg = getCelebrationConfig(tier, { lowFx, era, coinOverride: opts.coinOverride });

  spawnWave(cfg, 0);
  for (let w = 1; w < cfg.waves; w++) {
    const tid = setTimeout(() => {
      waveTimers = waveTimers.filter((id) => id !== tid);
      if (typeof document !== 'undefined' && !document.hidden) {
        ensureCanvas();
        spawnWave(cfg, w);
        if (!rafId) {
          lastFrameTs = 0;
          rafId = requestAnimationFrame(drawFrame);
        }
      }
    }, w * 260);
    waveTimers.push(tid);
  }

  if (!rafId) {
    lastFrameTs = 0;
    rafId = requestAnimationFrame(drawFrame);
  }
  return true;
}

function stopCelebration() {
  for (const tid of waveTimers) clearTimeout(tid);
  waveTimers = [];
  particles = [];
  rings = [];
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  lastFrameTs = 0;
  if (canvasCtx && viewW && viewH) {
    canvasCtx.clearRect(0, 0, viewW, viewH);
  }
}

export {
  ERA_CELEBRATION_PALETTES,
  getCelebrationConfig,
  playCelebration,
  stopCelebration,
};
