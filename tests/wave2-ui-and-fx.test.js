import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ERA_ORDER } from '../src/math/index.js';
import { defaultRootState, hydrateRootState, setRootState } from '../src/core/state.js';
import { HAPTIC_PATTERNS, triggerHaptic } from '../src/core/audio.js';
import { ERA_CELEBRATION_PALETTES, getCelebrationConfig } from '../src/engine/celebrations.js';
import { APP_VERSION } from '../src/core/pwa.js';

const ROOT = process.cwd();

test('Wave 2 state preferences default cleanly and migrate v43/v42 saves', () => {
  const fresh = defaultRootState();
  assert.equal(fresh.hapticsOn, true);
  assert.equal(fresh.widescreenMode, 'auto');

  const legacy = hydrateRootState({ activeEra: 'egypt', soundOn: false });
  assert.equal(legacy.hapticsOn, true);
  assert.equal(legacy.widescreenMode, 'auto');

  const saved = hydrateRootState({ hapticsOn: false, widescreenMode: 'wide' });
  assert.equal(saved.hapticsOn, false);
  assert.equal(saved.widescreenMode, 'wide');

  const invalid = hydrateRootState({ hapticsOn: 'yes', widescreenMode: 'ultra' });
  assert.equal(invalid.hapticsOn, true);
  assert.equal(invalid.widescreenMode, 'auto');
});

test('HAPTIC_PATTERNS and triggerHaptic honor rootState.hapticsOn', () => {
  assert.ok(HAPTIC_PATTERNS.reelStop && HAPTIC_PATTERNS.nudge && HAPTIC_PATTERNS.jackpot && HAPTIC_PATTERNS.chip && HAPTIC_PATTERNS.card);

  const calls = [];
  const prevNav = globalThis.navigator;
  const fakeNav = { vibrate: (p) => { calls.push(p); return true; } };
  Object.defineProperty(globalThis, 'navigator', { value: fakeNav, configurable: true });
  try {
    const r = defaultRootState();
    r.hapticsOn = false;
    setRootState(r);
    triggerHaptic('jackpot');
    assert.equal(calls.length, 0, 'triggerHaptic must not vibrate when hapticsOn is false');

    r.hapticsOn = true;
    setRootState(r);
    triggerHaptic('jackpot');
    triggerHaptic([10, 20]);
    assert.deepEqual(calls[0], HAPTIC_PATTERNS.jackpot);
    assert.deepEqual(calls[1], [10, 20]);
  } finally {
    if (prevNav !== undefined) Object.defineProperty(globalThis, 'navigator', { value: prevNav, configurable: true });
    else delete globalThis.navigator;
  }
});

test('getCelebrationConfig covers all 9 eras + blackjack and reduces counts in Low FX', () => {
  for (const id of [...ERA_ORDER, 'blackjack']) {
    assert.ok(ERA_CELEBRATION_PALETTES[id], `Missing celebration palette for ${id}`);
  }
  for (const tier of ['big', 'mega', 'jackpot', 'blackjack', 'ascend']) {
    const full = getCelebrationConfig(tier, { lowFx: false, era: 'norse' });
    const low = getCelebrationConfig(tier, { lowFx: true, era: 'norse' });
    assert.ok(full.coins > low.coins, `${tier} Low FX should reduce coins`);
    assert.ok(full.sparks > low.sparks, `${tier} Low FX should reduce sparks`);
    assert.equal(low.ribbons, 0, `${tier} Low FX should skip confetti ribbons`);
    assert.equal(low.shake, 'none', `${tier} Low FX should disable shake`);
    assert.equal(full.palette, ERA_CELEBRATION_PALETTES.norse);
  }
});

test('index.html exposes all Wave 2 DOM hooks and current APP_VERSION', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const id of [
    'celebrationCanvas',
    'eraNavShell',
    'btnEraPrev',
    'btnEraPicker',
    'btnEraNext',
    'eraPickerTitle',
    'eraPickerSub',
    'eraPickerDot',
    'desktopTelemetryRail',
    'railEraName',
    'railRtpVal',
    'railEvVal',
    'railPrestigeFill',
    'railBountyFill',
    'railErasFeed',
    'railRecentHits',
    'btnHaptics',
    'btnSettingsPopover',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html missing #${id}`);
  }
  assert.match(html, /id="bjMobileNav"[\s\S]*?<svg[\s\S]*?<\/nav>/);
  assert.ok(html.includes(`Version ${APP_VERSION}`));
});
