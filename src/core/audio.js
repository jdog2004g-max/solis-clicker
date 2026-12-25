import { dom } from './dom.js';
import { eraId } from './economy.js';
import { rootState, state } from './state.js';
import { setText } from '../engine/fx-bounties.js';
import { csprngInt } from '../math/index.js';

class CasinoAudio {
  constructor() { this.ctx = null; this.on = rootState.soundOn; this.vol = rootState.masterVol ?? 0.75; }
  unlock() {
    if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  setVolume(v) { this.vol = Math.max(0, Math.min(1, Number(v) || 0)); }
  t(f, d, type = 'sine', g = 0.14, delay = 0, fe = null) {
    if (!this.on || !this.ctx || this.vol <= 0.001) return;
    const now = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), gn = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, now);
    if (fe) o.frequency.exponentialRampToValueAtTime(Math.max(20, fe), now + d);
    gn.gain.setValueAtTime(0.0001, now);
    gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, g * 0.48 * this.vol), now + 0.008);
    gn.gain.exponentialRampToValueAtTime(0.0001, now + d);
    o.connect(gn); gn.connect(this.ctx.destination);
    o.start(now); o.stop(now + d + 0.02);
  }
  leverPull() { this.unlock(); this.t(210, 0.09, 'sawtooth', 0.11, 0, 120); this.t(380, 0.06, 'triangle', 0.1, 0.04, 520); }
  reelWhirrTick(activeCount = 5) { const f = 260 + activeCount * 28 + csprngInt(40); this.t(f, 0.024, 'triangle', 0.036, 0, f * 0.72); }
  reelStop(c, sp) {
    this.t(108 - c * 4, 0.12, 'triangle', 0.24, 0, 42);
    this.t(64 - c * 2, 0.09, 'sine', 0.18, 0, 34);
    if (sp) this.t(580 + c * 85, 0.26, 'sine', 0.21, 0.02);
  }
  cascadePop(step) { const f = 440 * Math.pow(1.12, Math.min(8, step)); this.t(f, 0.16, 'triangle', 0.18, 0, f * 1.35); this.t(f * 1.5, 0.14, 'sine', 0.13, 0.04); }
  lightningStrike(step = 1) {
    const pitch = Math.pow(1.09, Math.min(8, Math.max(0, step - 1)));
    this.t(1480 * pitch, 0.075, 'sawtooth', 0.15, 0, 320);
    this.t(2150 * pitch, 0.06, 'square', 0.075, 0.015, 780);
    this.t(96 * Math.min(1.35, pitch), 0.24, 'triangle', 0.22, 0.01, 42);
    this.t(520 * pitch, 0.16, 'sine', 0.12, 0.055, 740 * pitch);
  }
  lightningStorm() {
    if (!this.on || !this.ctx) return;
    this.t(1620, 0.09, 'sawtooth', 0.18, 0.0, 260);
    this.t(86, 0.42, 'triangle', 0.28, 0.02, 34);
    this.t(1940, 0.08, 'sawtooth', 0.16, 0.14, 340);
    this.t(110, 0.36, 'triangle', 0.24, 0.16, 40);
    this.t(2320, 0.09, 'square', 0.12, 0.28, 520);
    this.t(74, 0.52, 'triangle', 0.26, 0.30, 30);
  }
  oceanWave() {
    if (!this.on || !this.ctx) return;
    try {
      const sr = this.ctx.sampleRate;
      const dur = 0.85;
      const buf = this.ctx.createBuffer(1, Math.floor(sr * dur), sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      const now = this.ctx.currentTime;
      filter.frequency.setValueAtTime(180, now);
      filter.frequency.exponentialRampToValueAtTime(1150, now + 0.36);
      filter.frequency.exponentialRampToValueAtTime(240, now + dur);
      filter.Q.value = 1.4;
      const gn = this.ctx.createGain();
      gn.gain.setValueAtTime(0.001, now);
      gn.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.18 * this.vol), now + 0.32);
      gn.gain.exponentialRampToValueAtTime(0.001, now + dur);
      src.connect(filter); filter.connect(gn); gn.connect(this.ctx.destination);
      src.start(now); src.stop(now + dur + 0.02);
    } catch {}
    this.t(146.8, 0.48, 'sine', 0.16, 0.04, 196);
    this.t(293.7, 0.42, 'triangle', 0.12, 0.16, 440);
    this.t(587.3, 0.38, 'sine', 0.10, 0.26, 880);
  }
  cascadeLand() {
    this.t(165, 0.085, 'triangle', 0.13, 0, 68);
    this.t(410, 0.055, 'sine', 0.07, 0.015, 290);
  }
  duelClash() { this.t(820, 0.09, 'sawtooth', 0.16, 0, 240); this.t(1240, 0.14, 'triangle', 0.15, 0.03, 620); }
  arenaRoar() { this.t(92, 0.55, 'sawtooth', 0.18, 0, 58); this.t(220, 0.32, 'triangle', 0.16, 0.08, 330); this.t(440, 0.34, 'triangle', 0.14, 0.16, 554); this.t(1180, 0.16, 'sawtooth', 0.15, 0.22, 420); }
  imperialFanfare() { [293.7, 369.99, 440, 587.33, 739.99].forEach((f, i) => this.t(f, 0.36, 'triangle', 0.16, i * 0.07)); }
  chariotThunder() { this.t(110, 0.45, 'sawtooth', 0.16, 0, 68); [330, 440, 554, 659].forEach((f, i) => this.t(f, 0.24, 'triangle', 0.13, 0.06 + i * 0.055)); }
  auroraBlizzard() { this.t(185, 0.62, 'sine', 0.15, 0, 392); [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.t(f, 0.42, 'sine', 0.13, 0.05 + i * 0.075)); }
  bifrostBeam() { this.t(130.8, 0.52, 'triangle', 0.22, 0, 523.25); [392, 523.25, 659.25, 987.77, 1318.5].forEach((f, i) => this.t(f, 0.38, 'sine', 0.16, 0.04 + i * 0.06)); }
  yggdrasilBloom() { [261.6, 329.6, 392, 523.25, 659.25, 783.99].forEach((f, i) => this.t(f, 0.44, 'sine', 0.14, i * 0.065)); }
  solarEclipse() { this.t(82.4, 0.65, 'triangle', 0.22, 0, 123.5); [246.9, 329.6, 493.9, 659.25].forEach((f, i) => this.t(f, 0.46, 'sine', 0.14, 0.08 + i * 0.08)); }
  sandstormRush() { this.t(140, 0.55, 'sawtooth', 0.14, 0, 420); this.t(330, 0.45, 'triangle', 0.12, 0.1, 220); }
  frostBurst() { this.t(1180, 0.14, 'sine', 0.15, 0, 1860); this.t(740, 0.18, 'triangle', 0.12, 0.03, 1480); }
  dragonRoar() { this.t(76, 0.62, 'sawtooth', 0.22, 0, 44); this.t(196, 0.42, 'sawtooth', 0.14, 0.08, 128); this.t(520, 0.28, 'triangle', 0.12, 0.18, 280); }
  excaliburRing() { [329.6, 493.9, 659.25, 987.77, 1318.5].forEach((f, i) => this.t(f, 0.42, 'triangle', 0.15, i * 0.05)); }
  joustClash() { this.t(145, 0.26, 'sawtooth', 0.18, 0, 72); this.t(940, 0.16, 'triangle', 0.16, 0.04, 480); this.t(1420, 0.18, 'sine', 0.13, 0.07, 780); }
  mysteryFlip() { this.t(587.3, 0.12, 'triangle', 0.14, 0, 880); this.t(880, 0.16, 'sine', 0.12, 0.04, 1174.7); }
  suspenseBeat(stage, prog, kind) {
    const bf = (kind === 'orb' ? 118 : 136) * (1 + (stage - 1) * 0.14 + prog * 0.34);
    this.t(bf, 0.13, 'triangle', 0.22, 0, bf * 0.62);
    this.t((kind === 'orb' ? 540 : 660) * (1 + prog * 0.55), 0.14, 'sine', 0.12, 0.015);
  }
  nearMissSigh() { this.t(440, 0.26, 'sine', 0.12, 0, 210); }
  vesselShimmer() { this.t(480, 0.34, 'sine', 0.14, 0, 880); this.t(720, 0.34, 'triangle', 0.09, 0.04, 1180); }
  sealCrack() { this.t(190, 0.14, 'sawtooth', 0.16, 0, 82); this.t(784, 0.28, 'triangle', 0.18, 0.04); this.t(1046.5, 0.32, 'sine', 0.18, 0.1); }
  coinTick(p) { this.t(740 + p * 420, 0.045, 'triangle', 0.09); }
  win(tier, streak = 1) {
    const pitchShift = Math.pow(1.05, Math.min(8, Math.max(0, streak - 1)));
    const id = eraId();
    const scales = {
      egypt:      [329.6, 349.2, 415.3, 440.0, 523.3, 659.3, 830.6],
      greece:     [392.0, 440.0, 493.9, 554.4, 587.3, 739.9, 987.8],
      rome:       [293.7, 440.0, 587.3, 740.0, 880.0, 1174.7, 1480.0],
      norse:      [349.2, 415.3, 466.2, 523.3, 698.5, 932.3, 1046.5],
      camelot:    [293.7, 349.2, 440.0, 493.9, 587.3, 698.5, 880.0],
      industrial: [261.6, 329.6, 392.0, 493.9, 587.3, 784.0, 1046.5],
      wwii:       [349.2, 440.0, 523.3, 698.5, 880.0, 1046.5, 1396.9],
      apollo:     [261.6, 329.6, 370.0, 493.9, 587.3, 740.0, 1174.7],
      modern:     [293.7, 349.2, 440.0, 523.3, 659.3, 880.0, 1174.7],
    };
    const sc = scales[id] || scales.egypt;
    const notes = tier >= 2 ? sc : tier === 1 ? sc.slice(1, 6) : sc.slice(2, 5);
    const wave = id === 'industrial' || id === 'rome' ? 'sawtooth' : id === 'norse' ? 'sine' : 'triangle';
    notes.forEach((f, i) => {
      this.t(f * pitchShift, tier >= 2 ? 0.38 : tier === 1 ? 0.28 : 0.17, wave, tier >= 2 ? 0.16 : 0.14, i * 0.052);
    });
    if (tier >= 2) {
      this.t(sc[0] * 0.5, 0.55, 'triangle', 0.22, 0, sc[0] * 0.5);
      this.t(sc[sc.length - 1] * pitchShift, 0.52, 'sine', 0.17, notes.length * 0.052);
    }
  }
  pistonSlam() { this.t(96, 0.22, 'sawtooth', 0.26, 0, 38); this.t(420, 0.14, 'square', 0.12, 0.03, 180); this.t(860, 0.16, 'triangle', 0.11, 0.06, 520); }
  cruciblePour() { this.t(190, 0.34, 'triangle', 0.18, 0, 520); [587.3, 740, 880, 1174.7].forEach((f, i) => this.t(f, 0.2, 'sine', 0.14, 0.04 + i * 0.045)); }
  radarPing() { this.t(1320, 0.26, 'sine', 0.18, 0, 1320); this.t(1980, 0.22, 'sine', 0.1, 0.03, 1980); }
  artillerySalvo() { this.t(74, 0.36, 'sawtooth', 0.28, 0, 32); this.t(240, 0.18, 'triangle', 0.18, 0.04, 68); this.t(680, 0.14, 'sawtooth', 0.12, 0.08, 220); }
  safeDialClick() { this.t(920, 0.055, 'square', 0.11, 0, 540); this.t(1480, 0.08, 'triangle', 0.12, 0.035, 1120); }
  enigmaKey() { this.t(640, 0.05, 'triangle', 0.13, 0, 480); this.t(1180, 0.11, 'sine', 0.14, 0.04, 1560); }
  telemetryBeep() { this.t(2525, 0.09, 'sine', 0.14, 0, 2525); this.t(2475, 0.07, 'sine', 0.1, 0.12, 2475); }
  laserZap() { this.t(1680, 0.18, 'sawtooth', 0.14, 0, 420); this.t(980, 0.22, 'sine', 0.13, 0.02, 2240); }
  rocketRumble() { this.t(68, 0.65, 'sawtooth', 0.24, 0, 42); this.t(110, 0.55, 'triangle', 0.2, 0.06, 74); this.t(2525, 0.11, 'sine', 0.11, 0.02, 2525); }
  wheelTick(pitch = 1) { this.t(880 * pitch, 0.032, 'triangle', 0.14, 0, 420 * pitch); this.t(1560 * pitch, 0.022, 'sine', 0.07, 0.008, 980 * pitch); }
  enigmaClack() { this.t(520, 0.045, 'square', 0.12, 0, 260); this.t(1340, 0.06, 'triangle', 0.11, 0.025, 1680); }
  thrusterBurst() { this.t(92, 0.28, 'sawtooth', 0.22, 0, 54); this.t(185, 0.22, 'triangle', 0.16, 0.03, 120); }
  stepperNudge() { this.t(520, 0.055, 'square', 0.12, 0, 740); this.t(1040, 0.09, 'sine', 0.11, 0.035, 1320); }
  elevatorDing() { this.t(1046.5, 0.22, 'sine', 0.18, 0, 1046.5); this.t(1568.0, 0.34, 'triangle', 0.14, 0.05, 1568.0); }
  ipoBell() { [880, 1318.5, 1760, 2637].forEach((f, i) => this.t(f, 0.52 - i * 0.07, 'sine', 0.18 - i * 0.025, i * 0.04)); }
  cardSlide() { this.t(380, 0.06, 'triangle', 0.10, 0, 190); this.t(980, 0.04, 'sine', 0.06, 0.01, 520); }
  cardFlip() { this.t(520, 0.05, 'triangle', 0.12, 0, 880); this.t(1240, 0.05, 'sine', 0.08, 0.02, 740); }
  chipClink() { this.t(1880, 0.04, 'sine', 0.11, 0, 2460); this.t(2940, 0.05, 'triangle', 0.07, 0.015, 2220); }
  blackjackFanfare() { [523.3, 659.3, 784.0, 1046.5, 1318.5].forEach((f, i) => this.t(f, 0.34, 'triangle', 0.18, i * 0.055)); }
  tableLose() { [293.7, 246.9, 196.0].forEach((f, i) => this.t(f, 0.19, 'triangle', 0.13, i * 0.06)); }
  vesselPop() { this.t(115, 0.36, 'triangle', 0.26, 0, 52); [523, 659, 784, 1046, 1318].forEach((f, i) => this.t(f, 0.32, 'sine', 0.18, 0.03 + i * 0.045)); }
  upgrade() { this.t(523.25, 0.11, 'triangle', 0.16, 0); this.t(783.99, 0.16, 'sine', 0.16, 0.06); }
  scarab() { [659, 880, 1174, 1568].forEach((f, i) => this.t(f, 0.22, 'sine', 0.18, i * 0.045)); }
  ascend() { [130, 196, 261, 392, 523, 784, 1046, 1318].forEach((f, i) => this.t(f, 0.56, 'triangle', 0.19, i * 0.065)); }
}
const sfx = new CasinoAudio();


const HAPTIC_PATTERNS = {
  tap: 8,
  reelStop: 10,
  reelStopSpecial: [14, 24, 18],
  nudge: [12, 22, 16],
  win: [16, 28, 20],
  bonusTrigger: [24, 36, 28, 36, 40],
  bigWin: [28, 40, 38],
  megaWin: [34, 42, 42, 42, 54],
  jackpot: [45, 45, 55, 45, 75],
  chip: 9,
  card: 7,
};

function triggerHaptic(pattern = 'tap') {
  if (!rootState.hapticsOn) return;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  const resolved = typeof pattern === 'string' ? (HAPTIC_PATTERNS[pattern] ?? 12) : pattern;
  try { navigator.vibrate(resolved); } catch {}
}

let wakeLockSentinel = null;
async function syncWakeLock() {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  if (dom.btnWakeLock) {
    if (!supported) {
      setText(dom.btnWakeLock, 'Wake Lock: N/A');
      dom.btnWakeLock.classList.remove('active');
      dom.btnWakeLock.disabled = true;
    } else {
      const on = Boolean(rootState.wakeLockOn);
      setText(dom.btnWakeLock, on ? 'Wake Lock: On' : 'Wake Lock: Off');
      dom.btnWakeLock.classList.toggle('active', on);
      dom.btnWakeLock.disabled = false;
    }
  }
  if (!supported) return;
  const shouldHold = Boolean(rootState.wakeLockOn && state.autoPlayOn && !document.hidden);
  if (shouldHold) {
    if (!wakeLockSentinel) {
      try {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
        wakeLockSentinel.addEventListener('release', () => { wakeLockSentinel = null; });
      } catch {}
    }
  } else if (wakeLockSentinel) {
    try { await wakeLockSentinel.release(); } catch {}
    wakeLockSentinel = null;
  }
}

export {
  CasinoAudio,
  HAPTIC_PATTERNS,
  sfx,
  syncWakeLock,
  triggerHaptic,
  wakeLockSentinel,
};
