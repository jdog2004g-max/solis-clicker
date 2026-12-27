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

import {
  AMERICAN_WHEEL,
  EUROPEAN_WHEEL,
  evaluateRouletteBets,
  generateLightningStrikes,
  getPocketColor,
  getRouletteDenoms,
  spinMultiWheelRoulette,
} from '../src/casino/roulette-engine.js';
import {
  PRIZE_WHEEL_WEDGES,
  RESORT_MISSION_POOL,
  computeMegabucksContribution,
  computeMissionReward,
  getMegabucksSeed,
  getMissionDef,
  rollResortMissions,
  spinPrizeWheel,
} from '../src/casino/resort-engine.js';
import { TROPHY_DEFS } from '../src/math/index.js';
import {
  defaultRootState,
  hydrateRootState,
  rootState,
  setActiveEraState,
  setRootState,
} from '../src/core/state.js';
import { getBonusBuyDefs, getGlobalPermMult } from '../src/core/economy.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Roulette engine handles European 37, American 38, Lightning strikes, La Partage, and Multi-Wheel accurately', () => {
  assert.equal(EUROPEAN_WHEEL.length, 37);
  assert.equal(AMERICAN_WHEEL.length, 38);
  assert.equal(getPocketColor(0), 'green');
  assert.equal(getPocketColor('00'), 'green');
  assert.equal(getPocketColor(1), 'red');
  assert.equal(getPocketColor(2), 'black');
  assert.equal(getPocketColor(36), 'red');

  // Denoms scale 5x per bank break
  assert.deepEqual(getRouletteDenoms(0), [10, 50, 250, 1000, 5000]);
  assert.deepEqual(getRouletteDenoms(1), [50, 250, 1250, 5000, 25000]);

  // Classic Straight-Up pays 35:1 (36x return)
  const classicHit = evaluateRouletteBets({ 'n:17': 100 }, 17, [], { ruleId: 'european', lightningId: 'classic' });
  assert.equal(classicHit.totalReturn, 3600);
  assert.equal(classicHit.netProfit, 3500);
  assert.equal(classicHit.lightningHit, false);

  // Quantum non-struck Straight-Up pays 29:1 (30x return); struck pays strike mult
  const qBase = evaluateRouletteBets({ 'n:17': 100 }, 17, [{ pocket: 5, mult: 100 }], { ruleId: 'european', lightningId: 'quantum' });
  assert.equal(qBase.totalReturn, 3000);
  const qHit = evaluateRouletteBets({ 'n:17': 100 }, 17, [{ pocket: 17, mult: 200 }], { ruleId: 'european', lightningId: 'supernova' });
  assert.equal(qHit.totalReturn, 20000);
  assert.equal(qHit.lightningHit, true);
  assert.equal(qHit.bestLightningMult, 200);

  // Dozens & Columns pay 2:1 (3x return), Even-Money pays 1:1 (2x return)
  const outside = evaluateRouletteBets({ 'd:2': 100, 'c:2': 100, 'o:red': 100, 'o:even': 100, 'o:low': 100 }, 14, [], { ruleId: 'european' });
  assert.equal(outside.totalReturn, 300 + 300 + 200 + 200 + 200);

  // French La Partage refunds 50% on Even-Money bets when 0 hits
  const frenchZero = evaluateRouletteBets({ 'o:red': 200, 'd:1': 100 }, 0, [], { ruleId: 'french' });
  assert.equal(frenchZero.totalReturn, 100);
  const euroZero = evaluateRouletteBets({ 'o:red': 200, 'd:1': 100 }, 0, [], { ruleId: 'european' });
  assert.equal(euroZero.totalReturn, 0);

  // Lightning strike generator produces unique valid pockets
  const strikes = generateLightningStrikes('american', 'supernova');
  assert.ok(strikes.length >= 2 && strikes.length <= 5);
  assert.equal(new Set(strikes.map((s) => String(s.pocket))).size, strikes.length);

  // Multi-Wheel spins N independent wheels
  const mw = spinMultiWheelRoulette({ 'o:red': 50, 'o:black': 50 }, { ruleId: 'european', wheelCount: 4, lightningId: 'quantum' });
  assert.equal(mw.wheels.length, 4);
  assert.equal(mw.totalStake, 400);
});

test('Resort Hub engine scales Megabucks, rolls distinct missions, and spins 8-wedge Prize Wheel', () => {
  assert.equal(getMegabucksSeed(0), 25000);
  assert.equal(getMegabucksSeed(1), 125000);
  assert.ok(computeMegabucksContribution('slotSpins', 1, 0) > 0);
  assert.ok(computeMegabucksContribution('rlSpins', 1000, 0) === 6);

  const m = rollResortMissions([], 3);
  assert.equal(m.length, 3);
  assert.equal(new Set(m.map((x) => x.id)).size, 3);
  const def = getMissionDef(RESORT_MISSION_POOL[0].id);
  const r0 = computeMissionReward(def, 0);
  const r1 = computeMissionReward(def, 1);
  assert.equal(r1.chips, r0.chips * 5);

  assert.equal(PRIZE_WHEEL_WEDGES.length, 8);
  const w = spinPrizeWheel(0, () => 2); // slotBoost wedge
  assert.equal(w.wedgeIdx, 2);
  assert.equal(w.slotBoostPct, 5);
});

test('v52 state hydration supports roulette, resortHub, craftPresets, autoPatronOn, and legacy saves', () => {
  const def = defaultRootState();
  assert.equal(def.autoPatronOn, false);
  assert.equal(def.bonusBuysTotal, 0);
  assert.equal(def.roulette.activeRule, 'american');
  assert.equal(def.resortHub.missions.length, 3);
  assert.deepEqual(def.eras.egypt.craftPresets, [null, null, null]);

  const legacy = { credits: 500, ascensions: 1, buyMode: '5' };
  const hyd = hydrateRootState(legacy);
  assert.equal(hyd.roulette.activeWheelCount, 1);
  assert.equal(hyd.resortHub.missions.length, 3);
  assert.equal(hyd.resortHub.megabucks, 25000);
  assert.equal(hyd.autoPatronOn, false);

  const withRl = hydrateRootState({
    ...def,
    inBlackjack: true,
    casinoGame: 'roulette',
    blackjack: { ...def.blackjack, unlocked: true, chips: 10000 },
    roulette: { activeRule: 'french', unlockedRules: { american: true, french: true }, activeWheelCount: 2, unlockedWheelCounts: { 1: true, 2: true } },
    resortHub: { megabucks: 99000, goldenTickets: 4, wheelSlotBoostPct: 15, missionsCompleted: 3, missions: [{ id: 'mSlotSpin', prog: 10 }] },
  });
  assert.equal(withRl.casinoGame, 'roulette');
  assert.equal(withRl.inBlackjack, true);
  assert.equal(withRl.roulette.activeRule, 'french');
  assert.equal(withRl.roulette.activeWheelCount, 2);
  assert.equal(withRl.resortHub.megabucks, 99000);
  assert.equal(withRl.resortHub.goldenTickets, 4);
  assert.equal(withRl.resortHub.wheelSlotBoostPct, 15);
  assert.equal(withRl.resortHub.missions.length, 3); // padded back to 3 distinct missions
});

test('Bonus Buy defs, wheelSlotBoostPct multiplier, and 6 new v52 trophies work cleanly', () => {
  const prev = rootState;
  try {
    const r = defaultRootState();
    r.activeEra = 'egypt';
    r.eras.egypt.ascensions = 4;
    r.resortHub.wheelSlotBoostPct = 0;
    setRootState(r);
    setActiveEraState('egypt');
    const baseMult = getGlobalPermMult();
    const bb = getBonusBuyDefs('egypt');
    assert.equal(bb.length, 3);
    assert.equal(bb[0].id, 'hold');
    assert.equal(bb[1].id, 'fs');
    assert.equal(bb[2].id, 'super');
    assert.ok(bb[2].cost > bb[1].cost && bb[1].cost > bb[0].cost);

    r.resortHub.wheelSlotBoostPct = 20;
    assert.ok(Math.abs(getGlobalPermMult() / baseMult - 1.2) < 1e-9, 'wheelSlotBoostPct should multiply global perm mult');
  } finally {
    setRootState(prev);
    setActiveEraState(prev.activeEra);
  }

  assert.equal(TROPHY_DEFS.length, 39);
  for (const id of ['tRlSpin1', 'tRlLight1', 'tRlMulti1', 'tBonusBuy1', 'tMission3', 'tMegabucks1']) {
    assert.ok(TROPHY_DEFS.some((t) => t.id === id), `missing trophy ${id}`);
  }
});

test('Part A polish guards: VP CSS classes, jackpot hsScale, hit-jackpot, vesselPops & live recordPrestigeTierWin', () => {
  const html = readSrc('index.html');
  assert.ok(html.includes(`0 / ${TROPHY_DEFS.length}`), `index.html trophyCount should read 0 / ${TROPHY_DEFS.length}`);

  const vpUi = readSrc('src/casino/videopoker-ui.js');
  assert.doesNotMatch(vpUi, /bj-table-meta|bj-table-title|kpi-k|kpi-v\b/);
  assert.match(vpUi, /bj-table-info/);
  assert.match(vpUi, /kpi-label/);

  const panels = readSrc('src/ui/panels.js');
  assert.match(panels, /hit-jackpot/);
  assert.doesNotMatch(panels, /'hit-jp'/);
  assert.match(panels, /E\.getHoldOrbScale\(id\)/);

  for (const era of ['industrial', 'wwii', 'apollo', 'modern']) {
    const src = readSrc(`src/bonuses/${era}.js`);
    assert.match(src, /state\.stats\.vesselPops\s*=/, `${era}.js must increment state.stats.vesselPops`);
  }
  const apollo = readSrc('src/bonuses/apollo.js');
  assert.equal((apollo.match(/recordPrestigeTierWin\(/g) || []).length, 4, 'apollo.js should call recordPrestigeTierWin in all fast+live Hold/FS paths');
  assert.doesNotMatch(apollo, /maybeCelebrateTieredWin/);

  const modern = readSrc('src/bonuses/modern.js');
  assert.ok((modern.match(/recordPrestigeTierWin\(/g) || []).length >= 8, 'modern.js should call recordPrestigeTierWin in all 4 fast+live bonuses');
});
