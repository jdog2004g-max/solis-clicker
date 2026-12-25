import test from 'node:test';
import assert from 'node:assert/strict';
import { ERA_ORDER } from '../src/math/index.js';
import {
  defaultRootState,
  hydrateRootState,
  encodeSaveCode,
  decodeSaveCodeOrJson,
  fmtNum,
  setRootState,
} from '../src/core/state.js';
import {
  getPrestigeStakeMult,
  getTotalMasteryRanks,
  getEraMasteryBonusMult,
  getGlobalPermMult,
} from '../src/core/economy.js';

test('defaultRootState initializes all 9 eras, aMastery: 0, and Blackjack state', () => {
  const root = defaultRootState();
  assert.equal(root.activeEra, 'egypt');
  for (const id of ERA_ORDER) {
    assert.ok(root.eras[id], `missing era ${id}`);
    assert.equal(root.eras[id].astral.aMastery, 0);
  }
  assert.ok(root.blackjack);
  assert.equal(root.blackjack.unlocked, false);
});

test('hydrateRootState upgrades legacy v42 save cleanly without data loss', () => {
  const legacyV42 = {
    activeEra: 'egypt',
    unlockedEras: { egypt: true, modern: true },
    wonders: { modern: true },
    eras: {
      egypt: {
        credits: 123456,
        runCredits: 98765,
        ascensions: 5,
        shards: 40,
        totalShardsEarned: 80,
        fastBonusOn: true,
        astral: { aFlare: 3, aSpark: 2 },
        upg: { lever: 7 },
      },
    },
  };
  const hydrated = hydrateRootState(legacyV42);
  assert.equal(hydrated.eras.egypt.credits, 123456);
  assert.equal(hydrated.eras.egypt.ascensions, 5);
  assert.equal(hydrated.eras.egypt.astral.aStreak, 3, 'legacy aFlare should migrate to aStreak');
  assert.equal(hydrated.eras.egypt.astral.aMastery, 0, 'missing aMastery should default to 0');
  assert.equal(hydrated.bonusMode, 'fast', 'legacy fastBonusOn should migrate to bonusMode fast');
  assert.equal(hydrated.blackjack.unlocked, true, 'Modern wonder should unlock Blackjack');
});

test('hydrateRootState safely handles null, empty, and corrupt saves', () => {
  for (const bad of [null, undefined, {}, { eras: 'nope', activeEra: 'mars', wonders: null }]) {
    const h = hydrateRootState(bad);
    assert.equal(h.activeEra, 'egypt');
    assert.ok(h.eras.egypt && h.eras.modern && h.blackjack);
  }
});

test('encodeSaveCode and decodeSaveCodeOrJson round-trip SOLIS1 and raw JSON', () => {
  const sample = defaultRootState();
  sample.eras.egypt.credits = 424242;
  sample.eras.egypt.ascensions = 6;

  const code = encodeSaveCode(sample);
  assert.ok(code.startsWith('SOLIS1:'));
  const decoded = decodeSaveCodeOrJson(code);
  assert.equal(decoded.eras.egypt.credits, 424242);
  assert.equal(decoded.eras.egypt.ascensions, 6);

  const decodedJson = decodeSaveCodeOrJson(JSON.stringify(sample));
  assert.equal(decodedJson.eras.egypt.credits, 424242);
});

test('Economy Mastery stake, sigil, cross-era ranks, and fmtNum behave accurately', () => {
  assert.ok(Math.abs(getPrestigeStakeMult({ ascensions: 4 }) - (1.85 ** 4)) < 1e-6);
  assert.ok(Math.abs(getPrestigeStakeMult({ ascensions: 6 }) - ((1.85 ** 4) * (2.45 ** 2))) < 1e-6);

  const root = defaultRootState();
  root.eras.egypt.ascensions = 6; // +2 mastery ranks
  root.eras.greece.ascensions = 5; // +1 mastery rank
  root.eras.egypt.astral.aMastery = 2;
  setRootState(root);

  assert.equal(getTotalMasteryRanks(), 3);
  const expectedCrossEra = 1 + 2 * 0.05 + 3 * 0.04;
  assert.ok(Math.abs(getEraMasteryBonusMult() - expectedCrossEra) < 1e-6);

  const withSigil = getGlobalPermMult('egypt', root.eras.egypt);
  const cloneNoSigil = { ...root.eras.egypt, astral: { ...root.eras.egypt.astral, aMastery: 0 } };
  const withoutSigil = getGlobalPermMult('egypt', cloneNoSigil);
  assert.ok(Math.abs(withSigil / withoutSigil - (1.35 ** 2)) < 1e-6);

  assert.equal(fmtNum(500, 0), '500');
  assert.match(fmtNum(1500), /^1\.50K$/);
  assert.match(fmtNum(2500000), /^2\.50M$/);
  root.scientific = true;
  assert.match(fmtNum(1500000), /e6$/);
});
