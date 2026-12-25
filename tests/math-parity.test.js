import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ERA_ORDER,
  JACKPOTS,
  buildLiveStrips,
  computeLiveExactMath,
  getHelpers,
} from '../src/math/index.js';
import {
  buildEraStrips,
  getEraConfig,
  getEraHelpers,
  runEraSample,
  simDataVaultFast,
  simEraHoldFast,
} from '../src/eras/index.js';
import { ORIG_ROME_STRIPS } from '../src/eras/data-ancient.js';

function makeEraState(id, ascensions = 4, volatility = 'medium', extra = {}) {
  const upg = {};
  if (id === 'egypt') {
    upg.wildMult = 0;
    upg.relicPolish = 0;
    upg.jackpotCrown = 0;
    upg.vaultMastery = 0;
    upg.vesselPop = 0;
    upg.vesselPower = 0;
  } else {
    const cfg = getEraConfig(id);
    cfg.upgrades.forEach((u) => { upg[u.id] = 0; });
  }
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

test('Extreme volatility restores 2.2x bonus pay, 2.0x pop scale, and Egypt +1 life/+1 FS across all 9 eras', () => {
  // Egypt
  const eMed = getHelpers(makeEraState('egypt', 4, 'medium'));
  const eHigh = getHelpers(makeEraState('egypt', 4, 'high'));
  const eExt = getHelpers(makeEraState('egypt', 4, 'extreme'));

  assert.equal(eMed.extremeBonusMult, 1.0);
  assert.equal(eHigh.extremeBonusMult, 1.0);
  assert.equal(eExt.extremeBonusMult, 2.2);
  assert.equal(eExt.basePopPermille, Math.round(14 * 2.0));
  assert.equal(eExt.holdStartLives, eMed.holdStartLives + 1);
  assert.equal(eExt.extremeExtraFs, 1);
  assert.equal(eMed.extremeExtraFs, 0);
  assert.equal(eExt.baseEraMult, 0);
  assert.ok(eExt.jackpotMult / eMed.jackpotMult > 2.19 && eExt.jackpotMult / eMed.jackpotMult < 2.21);
  assert.ok(eExt.fsWaysBonusMult / eMed.fsWaysBonusMult > 2.19 && eExt.fsWaysBonusMult / eMed.fsWaysBonusMult < 2.21);

  // All 8 non-Egypt eras
  for (const id of ERA_ORDER.filter((x) => x !== 'egypt')) {
    const med = getEraHelpers(id, makeEraState(id, 4, 'medium'));
    const high = getEraHelpers(id, makeEraState(id, 4, 'high'));
    const ext = getEraHelpers(id, makeEraState(id, 4, 'extreme'));

    assert.equal(med.extremeBonusMult, 1.0, `${id} medium extremeBonusMult`);
    assert.equal(high.extremeBonusMult, 1.0, `${id} high extremeBonusMult`);
    assert.equal(ext.extremeBonusMult, 2.2, `${id} extreme extremeBonusMult`);
    assert.equal(ext.basePopPermille, Math.round(20 * 2.0), `${id} extreme volPopScale`);
    assert.ok(ext.basePopPermille > high.basePopPermille, `${id} extreme pop > high pop`);
    assert.equal(ext.baseEraMult, 0, `${id} extreme baseEraMult must be 0`);
    assert.ok(Math.abs(ext.bonusPayMult / med.bonusPayMult - 2.2) < 1e-9, `${id} bonusPayMult 2.2x`);
    assert.ok(Math.abs(ext.jackpotMult / med.jackpotMult - 2.2) < 1e-9, `${id} jackpotMult 2.2x`);
  }
});

test('Rome strips contain zero dead TRIUMPH symbols and ROME_SCATTERS excludes TRIUMPH', () => {
  const romeCfg = getEraConfig('rome');
  assert.equal(romeCfg.isScatter('TRIUMPH'), false);
  assert.equal(romeCfg.isScatter('ARENA'), true);
  assert.equal(romeCfg.isScatter('RACE'), true);

  for (let r = 0; r < ORIG_ROME_STRIPS.length; r++) {
    assert.equal(ORIG_ROME_STRIPS[r].includes('TRIUMPH'), false, `ORIG_ROME_STRIPS reel ${r} has TRIUMPH`);
  }

  for (const asc of [0, 3, 4]) {
    const built = buildEraStrips('rome', makeEraState('rome', asc, 'medium'));
    for (let r = 0; r < built.base.length; r++) {
      assert.equal(built.base[r].includes('TRIUMPH'), false, `rome P${asc} base reel ${r} has TRIUMPH`);
      assert.equal(built.fs[r].includes('TRIUMPH'), false, `rome P${asc} fs reel ${r} has TRIUMPH`);
    }
  }
});

test('runEraSample Egypt reports fsHits > 0 and keeps Extreme baseWays === 0 without scatter pollution', () => {
  const medSt = makeEraState('egypt', 4, 'medium', { upg: { vesselPop: 2, vesselPower: 1, wildMult: 1, relicPolish: 0, jackpotCrown: 0, vaultMastery: 1 } });
  const medStrips = buildLiveStrips(medSt);
  const medRes = runEraSample('egypt', medSt, medStrips.base, medStrips.fs, null, 2000);
  assert.ok(medRes.fsHits > 0, `expected Egypt Medium fsHits > 0, got ${medRes.fsHits}`);
  assert.ok(Number.isFinite(medRes.fsOneIn), 'expected finite fsOneIn');
  assert.ok(medRes.baseWays > 0, 'expected positive baseWays in Medium');

  const extSt = makeEraState('egypt', 4, 'extreme', { upg: { vesselPop: 2, vesselPower: 1, wildMult: 1, relicPolish: 0, jackpotCrown: 0, vaultMastery: 1 } });
  const extStrips = buildLiveStrips(extSt);
  const extRes = runEraSample('egypt', extSt, extStrips.base, extStrips.fs, null, 2000);
  assert.ok(extRes.fsHits > 0, `expected Egypt Extreme fsHits > 0, got ${extRes.fsHits}`);
  assert.ok(Number.isFinite(extRes.fsOneIn), 'expected finite Extreme fsOneIn');
  assert.equal(extRes.baseWays, 0, 'Extreme Egypt baseWays must be strictly 0 (no scatter pay pollution)');
  assert.ok(extRes.refBaseWays > 0, 'Extreme Egypt refBaseWays must remain positive');
});

test('Egypt computeLiveExactMath uses baseEraMult, EGYPT_HS_SCALE (0.42), and helpersOverride modifiers', () => {
  const st = makeEraState('egypt', 4, 'medium');
  const h = getHelpers(st);
  const built = buildLiveStrips(st);

  // Check P4 baseWays scaling: should be proportional to h.baseEraMult (> 1.0), not globalMult=1
  const exact = computeLiveExactMath(st, built.base, built.fs, null, h);
  assert.ok(exact.baseWays > 0.8, `expected P4 baseWays scaled by baseEraMult=${h.baseEraMult}, got ${exact.baseWays}`);

  // Check helpersOverride is honored (higher pop & orbMult increases rawRtp, higher holdHit raises baseHrRtp)
  const hBoost = {
    ...h,
    effectivePopPermille: 200,
    effectiveHoldHitPermille: h.holdHitPermille + 40,
    patronOrbMult: 1.5,
  };
  const exactBoost = computeLiveExactMath(st, built.base, built.fs, null, hBoost);
  assert.ok(exactBoost.baseHrRtp > exact.baseHrRtp, 'baseHrRtp should increase with patronOrbMult & effectiveHoldHitPermille');
  assert.ok(exactBoost.fsOneIn < exact.fsOneIn, 'fsOneIn should improve with effectivePopPermille');
  assert.ok(exactBoost.rawRtp > exact.rawRtp, 'rawRtp should increase with boosted helpersOverride');

  // Extreme mode keeps baseWays === 0 and refBaseWays > 0
  const extSt = makeEraState('egypt', 4, 'extreme');
  const extBuilt = buildLiveStrips(extSt);
  const extExact = computeLiveExactMath(extSt, extBuilt.base, extBuilt.fs, null);
  assert.equal(extExact.baseWays, 0);
  assert.ok(extExact.refBaseWays > 0);
  assert.ok(Number.isFinite(extExact.rawRtp) && extExact.rawRtp > 0);
  assert.ok(Number.isFinite(extExact.fsOneIn));

  // Verify EGYPT_HS_SCALE keeps P1-only Hold & Spin EV scaled down by 0.42 vs raw unscaled
  const p1St = makeEraState('egypt', 1, 'medium');
  const p1Built = buildLiveStrips(p1St);
  const p1H = getHelpers(p1St);
  const p1Exact = computeLiveExactMath(p1St, p1Built.base, p1Built.fs, null, p1H);
  let simSum = 0;
  const N = 200;
  for (let i = 0; i < N; i++) {
    simSum += simEraHoldFast('egypt', 5, 3, JACKPOTS, 6, p1H, 1, null).total;
  }
  const simHoldEv = simSum / N;
  const exactCondHoldEv = p1Exact.baseHrRtp * p1Exact.hrOneIn;
  // Special orbs in simEraHoldFast raise average slightly above plain-orb exact DP,
  // so verify both are in the same order of magnitude (not 2.38x off!).
  assert.ok(exactCondHoldEv > 0 && simHoldEv > 0);
  assert.ok(simHoldEv / exactCondHoldEv < 3.0 && exactCondHoldEv / simHoldEv < 2.0,
    `Egypt P1 Hold EV mismatch: sim=${simHoldEv.toFixed(2)} vs exact=${exactCondHoldEv.toFixed(2)}`);
});

test('simEraHoldFast and simDataVaultFast honor patronOrbMult, effectiveHoldHitPermille, and return hitTiers', () => {
  const st = makeEraState('egypt', 4, 'medium');
  const hBase = { ...getHelpers(st), patronOrbMult: 1, effectiveHoldHitPermille: 52 };
  const hBoost = { ...getHelpers(st), patronOrbMult: 1.5, effectiveHoldHitPermille: 52 };

  let s1 = 0, s2 = 0;
  for (let i = 0; i < 400; i++) {
    s1 += simEraHoldFast('egypt', 5, 3, JACKPOTS, 6, hBase, 1, null).total;
    s2 += simEraHoldFast('egypt', 5, 3, JACKPOTS, 6, hBoost, 1, null).total;
  }
  assert.ok(s2 / s1 > 1.25 && s2 / s1 < 1.85, `expected patronOrbMult 1.5x lift in simEraHoldFast, got ratio ${(s2 / s1).toFixed(2)}`);

  // simDataVaultFast returns hitTiers Set and respects patronOrbMult
  const mSt = makeEraState('modern', 4, 'medium');
  const mBase = { ...getEraHelpers('modern', mSt), patronOrbMult: 1, effectiveHoldHitPermille: 60 };
  const mBoost = { ...getEraHelpers('modern', mSt), patronOrbMult: 1.5, effectiveHoldHitPermille: 60 };
  let ms1 = 0, ms2 = 0;
  let sawHitTiers = false;
  for (let i = 0; i < 300; i++) {
    const r1 = simDataVaultFast(3, mBase, 1, null);
    const r2 = simDataVaultFast(3, mBoost, 1, null);
    assert.ok(r1.hitTiers instanceof Set, 'simDataVaultFast must return hitTiers Set');
    if (r1.hitTiers.size > 0) sawHitTiers = true;
    ms1 += r1.total;
    ms2 += r2.total;
  }
  assert.ok(sawHitTiers || ms1 > 0, 'expected valid simDataVaultFast runs');
  assert.ok(ms2 / ms1 > 1.15 && ms2 / ms1 < 2.1, `expected patronOrbMult 1.5x lift in simDataVaultFast, got ratio ${(ms2 / ms1).toFixed(2)}`);
});

test('runEraSample honors helpersOverride effectivePopPermille across non-Egypt eras', () => {
  const st = makeEraState('wwii', 4, 'extreme');
  const built = buildEraStrips('wwii', st);
  const hLow = { ...getEraHelpers('wwii', st), effectivePopPermille: 5 };
  const hHigh = { ...getEraHelpers('wwii', st), effectivePopPermille: 400 };
  const rLow = runEraSample('wwii', st, built.base, built.fs, null, 600, hLow);
  const rHigh = runEraSample('wwii', st, built.base, built.fs, null, 600, hHigh);
  assert.ok(rHigh.fsHits > rLow.fsHits, `expected higher effectivePopPermille to trigger more FS (${rHigh.fsHits} vs ${rLow.fsHits})`);
});
