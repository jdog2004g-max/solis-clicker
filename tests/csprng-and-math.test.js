import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_INTERVALS_MS,
  SANCTUMS,
  UPGRADE_DEFS,
  ASTRAL_PERKS,
  BASE_STAKE,
  csprngInt,
  getPrestigeThreshold,
  getPrestigeMilestone,
  getHelpers,
  buildLiveStrips,
  computeLiveExactMath,
  evaluateWaysGrid,
} from '../src/math/index.js';

function makeEgyptState(ascensions = 0, volatility = 'medium', extra = {}) {
  const upg = {};
  UPGRADE_DEFS.forEach((u) => { upg[u.id] = 0; });
  return {
    ascensions,
    volatility,
    upg,
    astral: {},
    solarRelics: {},
    craft: { wilds: [], orbs: [], relics: [] },
    ...extra,
  };
}

test('csprngInt respects bounds and shows uniform chi-square sanity', () => {
  const buckets = new Array(10).fill(0);
  const N = 5000;
  for (let i = 0; i < N; i++) {
    const v = csprngInt(10);
    assert.ok(Number.isInteger(v) && v >= 0 && v < 10);
    buckets[v]++;
  }
  const expected = N / 10;
  const chi2 = buckets.reduce((acc, c) => acc + ((c - expected) ** 2) / expected, 0);
  // df=9, p<0.0001 critical value is ~33.7; use generous 40 ceiling to avoid flaky CI
  assert.ok(chi2 < 40, `Expected uniform chi2 < 40, got ${chi2.toFixed(2)}`);
});

test('Egypt P0-P1 onboarding rebalance constants match Wave 1 targets', () => {
  assert.deepEqual(AUTO_INTERVALS_MS, [null, 2600, 2000, 1550, 1150, 850]);
  assert.equal(SANCTUMS[1].cost, 2800);

  const byId = Object.fromEntries(UPGRADE_DEFS.map((u) => [u.id, u]));
  assert.equal(byId.lever.baseCost, 35);
  assert.equal(byId.lever.growth, 2.25);
  assert.equal(byId.autoSpin.baseCost, 65);
  assert.equal(byId.autoSpin.growth, 2.95);
  assert.match(byId.autoSpin.effectText(5), /1\.18\/s MAX/);
  assert.equal(byId.relicPolish.baseCost, 60);
  assert.equal(byId.hotStreak.baseCost, 95);
  assert.equal(byId.reelMotor.baseCost, 115);
  assert.equal(byId.wildMult.baseCost, 280);
  // v54: autoClaim, autoBuy, and fastBonus are now account-wide QoL unlocks
  assert.equal(byId.autoClaim, undefined);
  assert.equal(byId.autoBuy, undefined);
  assert.equal(byId.fastBonus, undefined);

  assert.equal(getPrestigeThreshold(0), 450);
  assert.equal(getPrestigeThreshold(1), 18000);
  assert.equal(getPrestigeThreshold(2), 45000000);
  assert.equal(getPrestigeThreshold(3), 30000000000);
  assert.equal(getPrestigeThreshold(4), 1500000000000);

  assert.equal(getPrestigeMilestone(0, { hotStreaks3: 1 }).req, 2);
  assert.equal(getPrestigeMilestone(1, { vaults: 1 }).req, 2);
});

test('Egypt Post-P4 Mastery rebalance scales smoothly and gates aMastery', () => {
  const sigil = ASTRAL_PERKS.find((p) => p.id === 'aMastery');
  assert.ok(sigil, 'aMastery perk should exist');
  assert.equal(sigil.minMastery, true);
  assert.equal(sigil.max, 50);

  const p4 = getPrestigeThreshold(4);
  for (let asc = 5; asc <= 8; asc++) {
    const ratio = getPrestigeThreshold(asc) / getPrestigeThreshold(asc - 1);
    assert.ok(Math.abs(ratio - 5.5) < 0.01, `Expected 5.5× Mastery ratio at asc=${asc}, got ${ratio}`);
  }
  assert.equal(p4, 1500000000000);

  const m1 = getPrestigeMilestone(5, { vaults: 2, sapphireFs: 1 });
  assert.equal(m1.req, 3);
  assert.equal(m1.cur, 3);
  assert.equal(getPrestigeMilestone(12, { vaults: 0, sapphireFs: 0 }).req, 5);

  const hP4Med = getHelpers(makeEgyptState(4, 'medium'));
  const hM2Med = getHelpers(makeEgyptState(6, 'medium'));
  const hP4Ext = getHelpers(makeEgyptState(4, 'extreme'));
  const hM2Ext = getHelpers(makeEgyptState(6, 'extreme'));
  assert.equal(hP4Med.masteryPayMult, 1.0);
  assert.ok(Math.abs(hM2Med.masteryPayMult - (1.38 ** 2)) < 1e-6);
  assert.ok(Math.abs(hM2Ext.masteryPayMult - (1.38 ** 2)) < 1e-6);
  assert.ok(hM2Ext.jackpotMult > hP4Ext.jackpotMult * 1.8);
  assert.ok(hM2Med.fsWaysBonusMult > hP4Med.fsWaysBonusMult * 1.8);
});

test('Egypt buildLiveStrips and computeLiveExactMath return finite positive RTP across P0-P6', () => {
  for (const asc of [0, 1, 2, 3, 4, 5, 6]) {
    for (const vol of ['medium', 'high', 'extreme']) {
      if (asc === 0 && vol === 'extreme') continue;
      const st = makeEgyptState(asc, vol);
      const { base, fs } = buildLiveStrips(st);
      assert.equal(base.length, 5);
      assert.equal(fs.length, 5);
      const math = computeLiveExactMath(st, base, fs);
      assert.ok(Number.isFinite(math.rawRtp) && math.rawRtp > 0, `Invalid RTP at asc=${asc} vol=${vol}: ${math.rawRtp}`);
    }
  }
});

test('Egypt P0 Monte Carlo reaches first upgrade and Prestige I threshold smoothly', () => {
  const st = makeEgyptState(0, 'medium');
  const { base } = buildLiveStrips(st);
  const h = getHelpers(st);
  let credits = 0;
  let spinsToFirstUpg = -1;
  let spinsToP1 = -1;
  for (let i = 1; i <= 500; i++) {
    const grid = base.map((strip) => {
      const stop = csprngInt(strip.length);
      return [0, 1, 2].map((off) => strip[(stop + off) % strip.length]);
    });
    const ev = evaluateWaysGrid(grid, h.wildMult, 1, BASE_STAKE, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, 1);
    credits += ev.totalWin;
    if (spinsToFirstUpg < 0 && credits >= 35) spinsToFirstUpg = i;
    if (spinsToP1 < 0 && credits >= getPrestigeThreshold(0)) {
      spinsToP1 = i;
      break;
    }
  }
  assert.ok(spinsToFirstUpg > 0 && spinsToFirstUpg <= 120, `First upgrade took ${spinsToFirstUpg} spins`);
  assert.ok(spinsToP1 > 0 && spinsToP1 <= 500, `P0->P1 credit threshold took ${spinsToP1} spins`);
});
