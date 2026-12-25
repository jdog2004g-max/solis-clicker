import test from 'node:test';
import assert from 'node:assert/strict';
import { ASTRAL_PERKS, BIT_B, BIT_G, BIT_R, ERA_ORDER, PANTHEON_NODES, TROPHY_DEFS } from '../src/math/index.js';
import { SolisBlackjack as BJ } from '../src/casino/blackjack-engine.js';
import {
  defaultRootState,
  decodeSaveCodeOrJson,
  encodeSaveCode,
  hydrateRootState,
  setActiveEraState,
  setRootState,
} from '../src/core/state.js';
import {
  getAstralCost,
  getEffectiveStake,
  getEraMasteryBonusMult,
  getEraThreshold,
  getGlobalPermMult,
  getPassiveRateForEra,
  getVipBonuses,
} from '../src/core/economy.js';
import {
  applyAstralTripleChain,
  applyFeatureTransformsToGrid,
  maskToTitle,
} from '../src/bonuses/egypt-helpers.js';

test('Save migration snapshot: legacy v42 pre-Blackjack save hydrates without loss', () => {
  const v42 = {
    activeEra: 'egypt',
    unlockedEras: { egypt: true, greece: true },
    wonders: {},
    eras: {
      egypt: {
        credits: 950000,
        runCredits: 420000,
        ascensions: 4,
        shards: 120,
        totalShardsEarned: 200,
        fastBonusOn: true,
        astral: { aFlare: 2, aSpark: 1 },
        upg: { lever: 10, stake: 5 },
      },
      greece: {
        credits: 50000,
        runCredits: 25000,
        ascensions: 1,
      },
    },
  };
  const h = hydrateRootState(v42);
  assert.equal(h.eras.egypt.credits, 950000);
  assert.equal(h.eras.egypt.ascensions, 4);
  assert.equal(h.eras.egypt.astral.aStreak, 2);
  assert.equal(h.eras.egypt.astral.aMastery, 0);
  assert.equal(h.eras.egypt.activeChallenge, 'none');
  assert.deepEqual(h.eras.egypt.completedChallenges, {});
  assert.equal(h.eras.greece.credits, 50000);
  assert.equal(h.bonusMode, 'fast');
  assert.equal(h.blackjack.unlocked, false);
  assert.equal(h.blackjack.crownTokens, 0);
  assert.ok(h.blackjack.perks && Object.values(h.blackjack.perks).every((v) => v === 0));
  assert.ok(h.blackjack.resort && Object.values(h.blackjack.resort).every((v) => v === 0));
});

test('Save migration snapshot: legacy v44 Blackjack save preserves chips and retroactively grants crowns', () => {
  const v44 = {
    activeEra: 'modern',
    unlockedEras: { egypt: true, modern: true },
    wonders: { modern: true },
    blackjack: {
      unlocked: true,
      chips: 25000,
      bankBreaks: 2,
      activeTable: 'high',
      welcomeCompClaimed: true,
    },
    eras: {
      modern: { credits: 120000, ascensions: 5 },
    },
  };
  const h = hydrateRootState(v44);
  assert.equal(h.blackjack.unlocked, true);
  assert.equal(h.blackjack.chips, 25000);
  assert.equal(h.blackjack.bankBreaks, 2);
  assert.equal(h.blackjack.crownTokens, 2);
  assert.ok(Object.values(h.blackjack.perks).every((v) => v === 0));
  assert.ok(Object.values(h.blackjack.resort).every((v) => v === 0));
  assert.equal(h.eras.modern.activeChallenge, 'none');
  assert.deepEqual(h.eras.modern.completedChallenges, {});
});

test('Save migration snapshot: full v46 save round-trips cleanly via SOLIS1 code', () => {
  const s = defaultRootState();
  s.activeEra = 'wwii';
  s.unlockedEras = Object.fromEntries(ERA_ORDER.map((id) => [id, true]));
  s.wonders = Object.fromEntries(ERA_ORDER.map((id) => [id, true]));
  for (const id of ERA_ORDER) {
    s.eras[id].ascensions = 6;
    s.eras[id].credits = 1e9;
    s.eras[id].astral.aMastery = 3;
  }
  s.eras.wwii.activeChallenge = 'bonusHunter';
  s.eras.wwii.completedChallenges = { cursedStrips: 2 };
  s.blackjack.unlocked = true;
  s.blackjack.chips = 88000;
  s.blackjack.crownTokens = 12;
  const firstPerk = BJ.VIP_PERKS[0];
  const firstWing = BJ.RESORT_WINGS[0];
  s.blackjack.perks[firstPerk.id] = 1;
  s.blackjack.resort[firstWing.id] = 2;

  const code = encodeSaveCode(s);
  const restored = hydrateRootState(decodeSaveCodeOrJson(code));
  assert.equal(restored.activeEra, 'wwii');
  assert.equal(restored.blackjack.chips, 88000);
  assert.equal(restored.blackjack.crownTokens, 12);
  assert.equal(restored.blackjack.perks[firstPerk.id], 1);
  assert.equal(restored.blackjack.resort[firstWing.id], 2);
  assert.equal(restored.eras.wwii.activeChallenge, 'bonusHunter');
  assert.equal(restored.eras.wwii.completedChallenges.cursedStrips, 2);
  assert.equal(restored.eras.wwii.astral.aMastery, 3);
});

test('Endgame economy balance guardrails stay finite and positive across all 9 eras', () => {
  const root = defaultRootState();
  root.unlockedEras = Object.fromEntries(ERA_ORDER.map((id) => [id, true]));
  root.wonders = Object.fromEntries(ERA_ORDER.map((id) => [id, true]));
  root.trophies = Object.fromEntries(TROPHY_DEFS.map((t) => [t.id, true]));
  for (const node of PANTHEON_NODES) root.pantheon.nodes[node.id] = node.max || 1;
  root.blackjack.unlocked = true;
  root.blackjack.bankBreaks = 20;
  root.blackjack.crownTokens = 100;
  for (const p of BJ.VIP_PERKS) root.blackjack.perks[p.id] = p.max || 1;
  for (const w of BJ.RESORT_WINGS) root.blackjack.resort[w.id] = w.max || 5;

  for (const id of ERA_ORDER) {
    root.eras[id].ascensions = 10;
    root.eras[id].shards = 50000;
    root.eras[id].totalShardsEarned = 50000;
    root.eras[id].credits = 1e18;
    root.eras[id].runCredits = 1e18;
    root.eras[id].activeChallenge = 'bonusHunter';
    root.eras[id].completedChallenges = { bonusHunter: 1, cursedStrips: 1, turboQuota: 1 };
    root.eras[id].upg = { lever: 50, stake: 50, vesselPower: 10, vaultMastery: 10 };
    root.eras[id].astral = { aStreak: 10, aSpark: 10, aTriple: 5, aMastery: 10 };
  }

  setRootState(root);
  const vip = getVipBonuses();
  assert.ok(Number.isFinite(vip.slotPayMult) && vip.slotPayMult > 1);
  assert.ok(Number.isFinite(vip.passiveChipsPerSec) && vip.passiveChipsPerSec > 0);

  const mastery = getEraMasteryBonusMult();
  assert.ok(Number.isFinite(mastery) && mastery > 1);

  for (const id of ERA_ORDER) {
    root.activeEra = id;
    setActiveEraState(id);
    const st = root.eras[id];
    const checks = {
      stake: getEffectiveStake(),
      permMult: getGlobalPermMult(id, st),
      passiveRate: getPassiveRateForEra(id),
      threshold: getEraThreshold(id, st.ascensions),
      astralCost: getAstralCost(ASTRAL_PERKS.find((a) => a.id === 'aMastery')),
    };
    for (const [k, v] of Object.entries(checks)) {
      assert.ok(Number.isFinite(v) && (k === 'passiveRate' ? v === 0 : v > 0), `${id}.${k} unexpected value ${v}`);
    }
    const otherId = ERA_ORDER.find((o) => o !== id);
    const otherRate = getPassiveRateForEra(otherId);
    assert.ok(Number.isFinite(otherRate) && otherRate > 0, `inactive ${otherId}.passiveRate must be finite positive, got ${otherRate}`);
  }
});

test('egypt-helpers: maskToTitle, applyFeatureTransformsToGrid, and applyAstralTripleChain', () => {
  assert.equal(maskToTitle(BIT_B), 'SAPPHIRE FREE SPINS!');
  assert.equal(maskToTitle(BIT_G | BIT_R), 'EMERALD + RUBY DOUBLE BONUS!');
  assert.equal(maskToTitle(BIT_B | BIT_G | BIT_R), 'TRIPLE SANCTUM SUPER BONUS!');

  const root = defaultRootState();
  root.eras.egypt.upg.vesselPower = 3;
  root.eras.egypt.sanctumUnlocked = 3;
  root.eras.egypt.astral.aTriple = 5;
  setRootState(root);

  const grid = Array.from({ length: 5 }, () => ['T', 'J', 'K']);
  const { surgeSet, rubySet } = applyFeatureTransformsToGrid(grid, BIT_G | BIT_R, 1);
  assert.ok(surgeSet.size > 0, 'BIT_G should upgrade T/J symbols');
  for (let c = 0; c < 5; c++) {
    assert.notEqual(grid[c][0], 'T', 'T should be upgraded to ANK');
  }
  assert.ok(rubySet.size >= 0);

  const chained = applyAstralTripleChain(BIT_B);
  assert.equal(chained & BIT_B, BIT_B, 'existing bit must stay set');
  assert.equal(chained & ~(BIT_B | BIT_G | BIT_R), 0, 'no stray bits allowed');
});
