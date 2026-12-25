import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  VIP_PERKS,
  RESORT_WINGS,
  getResortWingCost,
  getResortPassiveChipsPerSec,
  getSideBetCapRatio,
  getSideBetPayoutMult,
  canFreeDoubleHand,
  canSplitHand,
  getVipCrossEraBonuses,
  resolveRoundPayouts,
} from '../src/casino/blackjack-engine.js';
import { MASTERY_CHALLENGES, TROPHY_DEFS, getMasteryChallenge } from '../src/math/index.js';
import { defaultRootState, hydrateRootState } from '../src/core/state.js';

const ROOT = process.cwd();

test('VIP_PERKS: 2:1 Natural BJ, Free Double 9-11, Streak Shield, Side Bets & 3-Hand Split', () => {
  assert.equal(VIP_PERKS.length, 6);

  // 2:1 Natural Blackjack
  const bjHand = [{ cards: [{ r: 'A', s: 'S' }, { r: 'K', s: 'H' }], bet: 100 }];
  const dealer18 = [{ r: '10', s: 'D' }, { r: '8', s: 'C' }];
  const res32 = resolveRoundPayouts(bjHand, dealer18, 0, 0);
  assert.equal(res32.net, 150);
  const res21 = resolveRoundPayouts(bjHand, dealer18, 0, 0, { naturalBjMult: 2.0 });
  assert.equal(res21.net, 200);
  assert.match(res21.results[0].label, /2:1/);

  // Free Double on 9-11 (risks 0 extra chips, doubles profit on win)
  assert.equal(canFreeDoubleHand([{ r: '6', s: 'S' }, { r: '5', s: 'D' }], { freeDouble: 0 }), false);
  assert.equal(canFreeDoubleHand([{ r: '6', s: 'S' }, { r: '5', s: 'D' }], { freeDouble: 1 }), true);
  assert.equal(canFreeDoubleHand([{ r: '6', s: 'S' }, { r: '6', s: 'D' }], { freeDouble: 1 }), false);

  const freeDblWin = resolveRoundPayouts(
    [{ cards: [{ r: '5', s: 'S' }, { r: '6', s: 'D' }, { r: '10', s: 'C' }], bet: 100, freeDoubled: true, freeDoubleBonus: 100 }],
    [{ r: '10', s: 'H' }, { r: '8', s: 'S' }],
    0,
    0,
  );
  assert.equal(freeDblWin.totalWagered, 100);
  assert.equal(freeDblWin.net, 200);

  const freeDblLoss = resolveRoundPayouts(
    [{ cards: [{ r: '5', s: 'S' }, { r: '4', s: 'D' }, { r: '2', s: 'C' }], bet: 100, freeDoubled: true, freeDoubleBonus: 100 }],
    [{ r: '10', s: 'H' }, { r: '9', s: 'S' }],
    0,
    0,
  );
  assert.equal(freeDblLoss.totalWagered, 100);
  assert.equal(freeDblLoss.net, -100);

  // Velvet Streak Shield preserves streak on 1 losing round
  const shieldRes = resolveRoundPayouts(
    [{ cards: [{ r: '10', s: 'S' }, { r: '7', s: 'D' }], bet: 50 }],
    [{ r: '10', s: 'H' }, { r: '9', s: 'C' }],
    3,
    0,
    { streakShieldActive: true },
  );
  assert.equal(shieldRes.shieldUsed, true);
  assert.equal(shieldRes.nextStreak, 3);

  // Side-bet caps & payout mult
  assert.equal(getSideBetCapRatio({ sideBetVip: 0 }), 0.25);
  assert.equal(getSideBetCapRatio({ sideBetVip: 1 }), 0.5);
  assert.equal(getSideBetCapRatio({ sideBetVip: 2 }), 1.0);
  assert.equal(getSideBetPayoutMult({ sideBetVip: 0 }), 1.0);
  assert.equal(getSideBetPayoutMult({ sideBetVip: 2 }), 1.5);

  // Split up to 3 hands with Split & DAS Mastery
  assert.equal(canSplitHand([{ r: '8', s: 'S' }, { r: '8', s: 'H' }], 2), false);
  assert.equal(canSplitHand([{ r: '8', s: 'S' }, { r: '8', s: 'H' }], 2, 3), true);
  assert.equal(canSplitHand([{ r: '8', s: 'S' }, { r: '8', s: 'H' }], 3, 3), false);
});

test('RESORT_WINGS costs, passive comps/s scaling, and getVipCrossEraBonuses work accurately', () => {
  assert.equal(RESORT_WINGS.length, 5);
  const lounge = RESORT_WINGS[0];
  assert.equal(getResortWingCost(lounge, 0), 10000);
  assert.ok(getResortWingCost(lounge, 2) > getResortWingCost(lounge, 1));

  assert.equal(getResortPassiveChipsPerSec({ unlocked: false, resort: { skyLounge: 5 } }), 0);
  const bj = {
    unlocked: true,
    bankBreaks: 2,
    perks: { natural2to1: 1, goldenComp: 2 },
    resort: { skyLounge: 3, highLimitVault: 2, privateJet: 1, grandTheater: 1, solisPenthouse: 1 },
  };
  const vip = getVipCrossEraBonuses(bj);
  // Bank Breaks: 2*20=40, goldenComp: 2*30=60, skyLounge: 30, grandTheater: 15, solisPenthouse: 25 => +170% => 2.70x
  assert.ok(Math.abs(vip.slotPayMult - 2.70) < 1e-9);
  // Pop: 2*5=10 + highLimitVault 2*6=12 => 1.22x
  assert.ok(Math.abs(vip.popScale - 1.22) < 1e-9);
  // Mastery goal reduction: goldenComp 2*8=16 + privateJet 1*6=6 => 0.78x
  assert.ok(Math.abs(vip.masteryThreshMult - 0.78) < 1e-9);
  assert.ok(Math.abs(vip.masteryChipMult - 1.10) < 1e-9);
  assert.ok(Math.abs(vip.bjProfitMult - 1.10) < 1e-9);
  assert.equal(vip.totalWings, 8);
  assert.equal(vip.totalPerks, 3);
  assert.ok(vip.passiveChipsPerSec > 0);
  // Scales by 2^bankBreaks (x4 here)
  const expectedBase = 3 * 15 + 2 * 120 + 1 * 1500 + 1 * 18000 + 1 * 220000;
  assert.equal(vip.passiveChipsPerSec, expectedBase * 4);
});

test('MASTERY_CHALLENGES and legacy save migration to v46 work cleanly', () => {
  assert.equal(MASTERY_CHALLENGES.length, 4);
  assert.equal(getMasteryChallenge('bonusHunter').forceExtreme, true);
  assert.equal(getMasteryChallenge('unknown').id, 'none');

  const legacyV45 = {
    version: 5,
    activeEra: 'egypt',
    unlockedEras: { egypt: true },
    wonders: { modern: true },
    blackjack: { unlocked: true, chips: 5000, bankBreaks: 3 },
    eras: {
      egypt: { ascensions: 5, volatility: 'medium', activeChallenge: 'bonusHunter', nextChallenge: 'cursedStrips', completedChallenges: { bonusHunter: 2 } },
      modern: { ascensions: 4, activeChallenge: 'turboQuota' },
    },
  };
  const hydrated = hydrateRootState(legacyV45);
  assert.equal(hydrated.blackjack.crownTokens, 3, 'Retroactively awards 1 Crown Token per existing Bank Break');
  assert.equal(hydrated.blackjack.totalCrownTokensEarned, 3);
  assert.equal(hydrated.blackjack.perks.natural2to1, 0);
  assert.equal(hydrated.blackjack.resort.skyLounge, 0);
  assert.equal(hydrated.eras.egypt.activeChallenge, 'bonusHunter');
  assert.equal(hydrated.eras.egypt.volatility, 'extreme', 'Bonus-Only Trial enforces Extreme Volatility');
  assert.equal(hydrated.eras.egypt.nextChallenge, 'cursedStrips');
  assert.equal(hydrated.eras.egypt.completedChallenges.bonusHunter, 2);
  assert.equal(hydrated.eras.modern.activeChallenge, 'none', 'Sub-Mastery eras cannot hold an active trial');
});

test('VIP Empire trophies unlock with (state, rootState) and stay safe with 1 arg', () => {
  const fresh = defaultRootState();
  const vipIds = ['tVipBreak1', 'tVipPerk1', 'tVipResort1', 'tMasteryTrial1'];
  for (const id of vipIds) {
    const def = TROPHY_DEFS.find((t) => t.id === id);
    assert.ok(def, `Missing trophy ${id}`);
    assert.equal(Boolean(def.check(fresh.eras.egypt)), false);
  }
  fresh.blackjack.bankBreaks = 1;
  fresh.blackjack.perks.natural2to1 = 1;
  fresh.blackjack.resort.skyLounge = 5;
  fresh.eras.egypt.completedChallenges = { bonusHunter: 1 };
  for (const id of vipIds) {
    const def = TROPHY_DEFS.find((t) => t.id === id);
    assert.equal(def.check(fresh.eras.egypt, fresh), true, `Trophy ${id} should unlock`);
  }
});

test('index.html exposes all Wave 3 Empire & Mastery Challenge DOM hooks', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const id of [
    'bjPaneEmpire',
    'bjEmpireSynergyCard',
    'bjCrownTokensBadge',
    'bjEmpireSynergyStats',
    'bjPerksList',
    'bjResortList',
    'bjFeltRules',
    'masteryChallengeBox',
    'chipVipEmpire',
    'chipChallenge',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `index.html missing #${id}`);
  }
  assert.ok(html.includes(`0 / ${TROPHY_DEFS.length}`));
});
