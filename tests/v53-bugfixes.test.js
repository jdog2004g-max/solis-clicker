import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    hidden: false,
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
}

import { JACKPOTS, TROPHY_DEFS, getHelpers, getPantheonBonuses } from '../src/math/index.js';
import {
  buildEraStrips,
  getEraConfig,
  getEraHelpers,
  simDataVaultFast,
  simEraHoldFast,
  simOlympusFsFast,
} from '../src/eras/index.js';
import {
  defaultRootState,
  hydrateRootState,
  rootState,
  setActiveEraState,
  setRootState,
} from '../src/core/state.js';
import { getBonusBuyDefs } from '../src/core/economy.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('All 45 TROPHY_DEFS have unique IDs and tMegabucks1 replaces duplicate tMega1', () => {
  assert.equal(TROPHY_DEFS.length, 45);
  const ids = TROPHY_DEFS.map((t) => t.id);
  assert.equal(new Set(ids).size, TROPHY_DEFS.length, 'TROPHY_DEFS contains duplicate IDs!');
  assert.ok(ids.includes('tMega1'), 'Mega Fortune trophy should keep tMega1');
  assert.ok(ids.includes('tMegabucks1'), 'Megabucks Winner trophy should use tMegabucks1');
});

test('Progressive jackpot pools are consumed at most once per Hold & Spin (including Modern Layer 2 & nested FS)', () => {
  // 1. simEraHoldFast consumes progMults.MINI immediately on first hit (never leaves it funded)
  const eSt = { ascensions: 4, volatility: 'medium', upg: {}, astral: {}, solarRelics: {}, craft: { wilds: [], orbs: [], relics: [] } };
  const eH = getHelpers(eSt);
  const MINI_PROG = 100000;
  let hitCount = 0;
  let ratioSum = 0;
  for (let i = 0; i < 600; i++) {
    const progs = { MINI: MINI_PROG, MINOR: 0, MAJOR: 0, GRAND: 0, SUPER: 0 };
    const res = simEraHoldFast('egypt', 5, 3, JACKPOTS, 6, eH, 1, progs);
    if (res.hitTiers.has('MINI')) {
      hitCount++;
      assert.equal(progs.MINI, 0, 'simEraHoldFast must consume progMults.MINI immediately');
      ratioSum += res.total / (MINI_PROG * eH.jackpotMult * 0.42);
    }
  }
  assert.ok(hitCount > 0, 'expected at least one MINI progressive hit during test');
  assert.ok(ratioSum / hitCount < 1.8, `average MINI hit ratio unexpectedly high (${(ratioSum / hitCount).toFixed(2)}x) — possible double-pay`);

  // 2. simDataVaultFast consumes MINI once and does NOT double progMults in Layer 2
  const mSt = { ascensions: 4, volatility: 'medium', upg: {}, astral: {}, solarRelics: {}, craft: { wilds: [], orbs: [], relics: [] } };
  const mH = getEraHelpers('modern', mSt);
  let mHitCount = 0;
  let mRatioSum = 0;
  for (let i = 0; i < 800; i++) {
    const progs = { MINI: MINI_PROG, MINOR: 0, MAJOR: 0, GRAND: 0, SUPER: 0 };
    const res = simDataVaultFast(3, mH, 1, progs);
    if (res.hitTiers.has('MINI')) {
      mHitCount++;
      assert.equal(progs.MINI, 0, 'simDataVaultFast must consume progMults.MINI immediately');
      mRatioSum += res.total / (MINI_PROG * mH.jackpotMult * 2.60);
    }
  }
  assert.ok(mHitCount > 0, 'expected at least one Modern MINI progressive hit during test');
  assert.ok(mRatioSum / mHitCount < 1.8, `average Modern MINI hit ratio unexpectedly high (${(mRatioSum / mHitCount).toFixed(2)}x) — possible double-pay`);

  // 3. Nested Hold & Spin inside non-Egypt fast-skip FS consumes progMults
  const gSt = { ascensions: 4, volatility: 'high', upg: {}, astral: {}, solarRelics: {}, craft: { wilds: [], orbs: [], relics: [] } };
  getEraConfig('greece').upgrades.forEach((u) => { gSt.upg[u.id] = 0; });
  gSt.upg.addOrbs = 4;
  const gBuilt = buildEraStrips('greece', gSt);
  const gH = getEraHelpers('greece', gSt);
  const gProgs = { MINI: 50000, MINOR: 50000, MAJOR: 50000, GRAND: 50000, SUPER: 50000 };
  for (let i = 0; i < 250 && Object.values(gProgs).every((v) => v > 0); i++) simOlympusFsFast(gBuilt.fs, gH, 1, gProgs, 4, 2);
  const remaining = Object.values(gProgs).filter((v) => v > 0).length;
  assert.ok(remaining < 5, 'expected nested Hold & Spin inside simOlympusFsFast to consume at least one progressive tier');
});

test('Dynamic Bonus Buy pricing scales with era/volatility (no 188x ROI exploit) and fixes Egypt P3 label', () => {
  const prev = rootState;
  try {
    const r = defaultRootState();
    r.unlockedEras.apollo = true;
    r.unlockedEras.greece = true;
    r.eras.egypt.ascensions = 3;
    r.eras.apollo.ascensions = 4;
    r.eras.greece.ascensions = 4;

    // Egypt P3 label = Double Sanctum, P4 = Triple Sanctum
    r.activeEra = 'egypt';
    setRootState(r);
    setActiveEraState('egypt');
    assert.equal(getBonusBuyDefs('egypt')[2].label, 'Double Sanctum');
    r.eras.egypt.ascensions = 4;
    assert.equal(getBonusBuyDefs('egypt')[2].label, 'Triple Sanctum');

    // Apollo P4 Extreme super buy must scale massively above old flat 320x
    r.activeEra = 'apollo';
    r.eras.apollo.volatility = 'medium';
    setActiveEraState('apollo');
    const apMed = getBonusBuyDefs('apollo');
    r.eras.apollo.volatility = 'extreme';
    const apExt = getBonusBuyDefs('apollo');
    assert.ok(apMed[2].mult > 20000, `Apollo P4 Medium super buy should be > 20,000x, got ${apMed[2].mult}x`);
    assert.ok(apExt[2].mult / apMed[2].mult > 2.0, 'Apollo Extreme super buy should scale with 2.2x extremeBonusMult');

    // Greece P4 FS buy should be realistic (not 180x for a 12x bonus)
    r.activeEra = 'greece';
    r.eras.greece.volatility = 'medium';
    setActiveEraState('greece');
    const grMed = getBonusBuyDefs('greece');
    assert.ok(grMed[1].mult < 50, `Greece P4 Medium FS buy should be < 50x, got ${grMed[1].mult}x`);
  } finally {
    setRootState(prev);
    setActiveEraState(prev.activeEra);
  }
});

test('ERA_WONDERS.modern grants 5.00x (+400%) waysMult and Video Poker hydrates uxMultsByKey', () => {
  const without = getPantheonBonuses({}, { modern: false });
  const withMod = getPantheonBonuses({}, { modern: true });
  assert.ok(Math.abs(withMod.waysMult / without.waysMult - 5.0) < 1e-9, `ERA_WONDERS.modern should grant 5.0x waysMult, got ${withMod.waysMult / without.waysMult}`);

  const def = defaultRootState();
  def.videopoker.uxMultsByKey = {
    'job|ultimatex|0': [1, 4, 8, 12, 1, 1, 1, 1, 1, 1],
    'ddb|uxDreamGold|2': [2, 2, 2, 99, -5, 1, 1, 1, 1, 1],
  };
  const hyd = hydrateRootState(def);
  assert.deepEqual(hyd.videopoker.uxMultsByKey['job|ultimatex|0'], [1, 4, 8, 12, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual(hyd.videopoker.uxMultsByKey['ddb|uxDreamGold|2'], [2, 2, 2, 1, 1, 1, 1, 1, 1, 1]);
});

test('Static guards for v53 fixes: BJ race, Roulette hotkeys/rebet/wins, dot.show, era tab, Apollo viewBox & rail tier', () => {
  const bj = readSrc('src/casino/blackjack-ui.js');
  assert.match(bj, /actionLock/, 'bjRuntime.actionLock guard missing');
  assert.match(bj, /if \(bjRuntime\.phase === 'DEALER' \|\| bjRuntime\.phase === 'RESULT'\) return;/, 'bjFinishRound re-entrancy guard missing');
  assert.match(bj, /export \{[\s\S]*bjResetRuntime/, 'bjResetRuntime export missing');

  const events = readSrc('src/ui/events.js');
  assert.match(events, /if \(rootState\.casinoGame === 'roulette'\) \{[\s\S]*rlSpin\(\);/, 'Roulette keydown branch missing');
  assert.match(events, /uiHooks\.resetCasinoRuntimes\(\)/, 'resetCasinoRuntimes call missing in events.js');

  const rl = readSrc('src/casino/roulette-ui.js');
  assert.match(rl, /closeEraPicker\(\)/, 'enterRoulette must call closeEraPicker()');
  assert.match(rl, /if \(k === 'n:00' && rl\.activeRule !== 'american'\) continue;/, 'Rebet must strip n:00 on non-American wheels');
  assert.match(rl, /if \(res\.totalReturn > totalWager\) rl\.stats\.wins =/, 'rl.stats.wins must check totalReturn > totalWager');

  const css = readSrc('styles.css');
  assert.match(css, /\.tab-dot\.show\s*\{/, '.tab-dot.show CSS rule missing');

  const panels = readSrc('src/ui/panels.js');
  assert.match(panels, /!\[.*'roulette'.*\]\.includes\(rootState\.casinoGame\)/, 'updateEraSwitcherUI must exclude roulette from Blackjack active state');
  assert.match(panels, /h\.kind === 'jackpot' \? 'jackpot' : h\.kind === 'bonus' \? 'mega' : 'big'/, 'Desktop rail must map h.kind');

  const reels = readSrc('src/engine/reels.js');
  assert.match(reels, /dom\.fxOverlaySvg\.setAttribute\('viewBox',/, 'animateApolloReveal must set viewBox');

  const greece = readSrc('src/bonuses/greece.js');
  assert.match(greece, /simOlympusFsFast\(LIVE_FS_STRIPS, h, stake, state\.progMults, bonusSpins, startMult\)/, 'runOlympusFreeSpins must forward bonusSpins & startMult');
});
