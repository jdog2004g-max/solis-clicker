import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  buildBaccaratRoads,
  createBaccaratShoe,
  dealBaccaratRound,
  handTotal,
  shouldBankerDraw,
} from '../src/casino/baccarat-engine.js';
import {
  getMaxPassOdds,
  resolveCrapsRoll,
  trueOddsProfit,
} from '../src/casino/craps-engine.js';
import {
  computeCompPointsEarned,
  getDailyGrandEvent,
  getPlayersClubBonuses,
  getPlayersClubTier,
} from '../src/casino/resort-engine.js';
import { defaultRootState, encodeSaveCode, decodeSaveCodeOrJson, hydrateRootState } from '../src/core/state.js';
import { TROPHY_DEFS } from '../src/math/index.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Baccarat engine: 8-deck shoe, Punto Banco rules, EZ Dragon 7, Panda 8, Lightning & Roadmaps', () => {
  const shoe = createBaccaratShoe(8);
  assert.equal(shoe.length, 416);

  // Hand total mod 10
  assert.equal(handTotal([{ r: 'K', s: 'S' }, { r: '9', s: 'H' }]), 9);
  assert.equal(handTotal([{ r: '7', s: 'D' }, { r: '8', s: 'C' }]), 5);
  assert.equal(handTotal([{ r: 'A', s: 'S' }, { r: '7', s: 'H' }]), 8);

  // Banker third-card drawing tableau
  assert.equal(shouldBankerDraw(3, true, 8), false);
  assert.equal(shouldBankerDraw(3, true, 7), true);
  assert.equal(shouldBankerDraw(4, true, 1), false);
  assert.equal(shouldBankerDraw(4, true, 2), true);
  assert.equal(shouldBankerDraw(5, true, 3), false);
  assert.equal(shouldBankerDraw(5, true, 6), true);
  assert.equal(shouldBankerDraw(6, true, 5), false);
  assert.equal(shouldBankerDraw(6, true, 6), true);
  assert.equal(shouldBankerDraw(7, true, 6), false);

  // Deterministic EZ Dragon 7 test: deal order P1, B1, P2, B2, P3, B3 (popped from end of shoe)
  // P = 2 + A + 3 = 6; B = 2 + 2 (4 draws vs p3=3) + 3 = 7 (3-card Banker 7 win!)
  const pad = Array.from({ length: 16 }, () => ({ r: '5', s: 'S' }));
  const d7Shoe = [
    ...pad,
    { r: '3', s: 'C' }, // B3 (popped last)
    { r: '3', s: 'D' }, // P3
    { r: '2', s: 'H' }, // B2
    { r: 'A', s: 'S' }, // P2
    { r: '2', s: 'C' }, // B1
    { r: '2', s: 'H' }, // P1 (popped first)
  ];
  const ezRes = dealBaccaratRound(d7Shoe, { banker: 100, dragon7: 10 }, 'ez');
  assert.equal(ezRes.isDragon7, true);
  assert.equal(ezRes.winner, 'B');
  // Banker pushes on Dragon 7 in EZ (100 back), Dragon 7 pays 40:1 (10 + 400 = 410)
  assert.equal(ezRes.totalReturn, 510);

  // Deterministic Panda 8 test: P = 3 + 2 + 3 = 8; B = 2 + 2 + 1 = 5
  const p8Shoe = [
    ...pad,
    { r: 'A', s: 'C' }, // B3
    { r: '3', s: 'D' }, // P3
    { r: '2', s: 'H' }, // B2
    { r: '2', s: 'S' }, // P2
    { r: '2', s: 'C' }, // B1
    { r: '3', s: 'H' }, // P1
  ];
  const p8Res = dealBaccaratRound(p8Shoe, { player: 100, panda8: 10 }, 'classic');
  assert.equal(p8Res.isPanda8, true);
  assert.equal(p8Res.winner, 'P');
  assert.equal(p8Res.totalReturn, 200 + 260);

  // Lightning Baccarat charges 20% fee
  const ltRes = dealBaccaratRound(createBaccaratShoe(8), { player: 100 }, 'lightning');
  assert.equal(ltRes.fee, 20);
  assert.equal(ltRes.totalWager, 120);
  assert.ok(ltRes.lightningCards.length >= 1 && ltRes.lightningCards.length <= 5);

  // Roads generation
  const roads = buildBaccaratRoads([
    { w: 'P' }, { w: 'P' }, { w: 'T' }, { w: 'B' }, { w: 'B' }, { w: 'B' },
  ]);
  assert.equal(roads.bead.length, 6);
  assert.equal(roads.bigRoad.length, 2);
  assert.equal(roads.bigRoad[0].length, 2);
  assert.equal(roads.bigRoad[0][1].ties, 1);
  assert.equal(roads.bigRoad[1].length, 3);
});

test('Craps engine: Come-Out, Point, True Odds, Place, Field, Hardways & Fire Bet', () => {
  // Come-Out natural 7 wins Pass
  const co7 = resolveCrapsRoll({ point: 0, bets: { pass: 100, dontPass: 50 }, tableId: 'downtown' }, { d1: 3, d2: 4, sum: 7, isHard: false });
  assert.equal(co7.comeOutWin, true);
  assert.equal(co7.totalReturned, 200);
  assert.equal(co7.totalLost, 50);

  // Come-Out 12 craps: Pass loses, Don't Pass pushes
  const co12 = resolveCrapsRoll({ point: 0, bets: { pass: 100, dontPass: 50 }, tableId: 'downtown' }, { d1: 6, d2: 6, sum: 12, isHard: true });
  assert.equal(co12.totalLost, 100);
  assert.equal(co12.totalReturned, 50);

  // True Odds caps & payouts
  assert.equal(getMaxPassOdds(100, 4, 'downtown'), 300);
  assert.equal(getMaxPassOdds(100, 6, 'downtown'), 500);
  assert.equal(getMaxPassOdds(100, 6, 'vegas10x'), 1000);
  assert.equal(getMaxPassOdds(100, 6, 'highlimit'), 2000);
  assert.equal(trueOddsProfit(100, 4), 200);
  assert.equal(trueOddsProfit(100, 5), 150);
  assert.equal(trueOddsProfit(100, 6), 120);

  // Point 6 hit with Pass + True Odds + Place 6 working
  const ptHit = resolveCrapsRoll(
    { point: 6, bets: { pass: 100, passOdds: 500, place6: 60 }, tableId: 'downtown' },
    { d1: 2, d2: 4, sum: 6, isHard: false },
  );
  assert.equal(ptHit.pointMade, true);
  assert.equal(ptHit.nextPoint, 0);
  assert.equal(ptHit.totalReturned, 200 + 1100 + 70);
  assert.equal(ptHit.nextBets.place6, 60); // stays up

  // Triple-12 Field on High-Limit table
  const f12 = resolveCrapsRoll({ point: 6, bets: { field: 100 }, tableId: 'highlimit' }, { d1: 6, d2: 6, sum: 12, isHard: true });
  assert.equal(f12.totalReturned, 400);

  // Hard 6 wins on 3+3, loses on 2+4
  const h6Win = resolveCrapsRoll({ point: 8, bets: { hard6: 10 }, tableId: 'downtown' }, { d1: 3, d2: 3, sum: 6, isHard: true });
  assert.equal(h6Win.hardwayHit, true);
  assert.equal(h6Win.totalReturned, 100);
  const h6Lose = resolveCrapsRoll({ point: 8, bets: { hard6: 10 }, tableId: 'downtown' }, { d1: 2, d2: 4, sum: 6, isHard: false });
  assert.equal(h6Lose.totalLost, 10);

  // Fire Bet 4 unique points pays 24:1 on Seven-Out
  const fb = resolveCrapsRoll(
    { point: 8, bets: { pass: 100 }, firePoints: [4, 5, 6, 9], tableId: 'firebet' },
    { d1: 3, d2: 4, sum: 7, isHard: false },
    () => 5, // avoid hot shooter random variance
  );
  assert.equal(fb.sevenOut, true);
  assert.equal(fb.firePayout, 240);
  assert.equal(fb.nextFirePoints.length, 0);
});

test('Players Club tiers, Daily Grand Events & v54 state round-trip', () => {
  assert.equal(getPlayersClubTier(0).id, 'bronze');
  assert.equal(getPlayersClubTier(500).id, 'silver');
  assert.equal(getPlayersClubTier(2500).id, 'gold');
  assert.equal(getPlayersClubTier(10000).id, 'platinum');
  assert.equal(getPlayersClubTier(35000).id, 'noir');

  const noir = getPlayersClubBonuses({ clubPoints: 40000 });
  assert.equal(noir.noirUnlocked, true);
  assert.equal(noir.rebatePct, 0.15);
  assert.ok(Math.abs(noir.slotPayMult - 1.35) < 1e-9);
  assert.ok(computeCompPointsEarned('slots', 1, 0, 1.5) >= 2);

  // Deterministic Daily Grand Event
  const e1 = getDailyGrandEvent(new Date('2026-12-27T12:00:00Z'));
  const e2 = getDailyGrandEvent(new Date('2026-12-27T23:59:00Z'));
  assert.equal(e1.id, e2.id);

  // Save round-trip for baccarat, craps & Players Club
  const root = defaultRootState();
  root.blackjack.unlocked = true;
  root.inBlackjack = true;
  root.casinoGame = 'baccarat';
  root.baccarat.unlockedTables.ez = true;
  root.baccarat.activeTable = 'ez';
  root.baccarat.history.push({ w: 'P', n: true });
  root.craps.unlockedTables.firebet = true;
  root.craps.activeTable = 'firebet';
  root.resortHub.clubPoints = 1234;
  root.resortHub.freeBonusVouchers = 2;
  root.resortHub.lossRebateBank = 550;

  const restored = hydrateRootState(decodeSaveCodeOrJson(encodeSaveCode(root)));
  assert.equal(restored.casinoGame, 'baccarat');
  assert.equal(restored.baccarat.activeTable, 'ez');
  assert.equal(restored.baccarat.history.length, 1);
  assert.equal(restored.craps.activeTable, 'firebet');
  assert.equal(restored.resortHub.clubPoints, 1234);
  assert.equal(restored.resortHub.freeBonusVouchers, 2);
  assert.equal(restored.resortHub.lossRebateBank, 550);

  // Legacy v42 pre-v54 save still hydrates safely
  const legacy = hydrateRootState({ activeEra: 'egypt', eras: { egypt: { credits: 500, ascensions: 1 } } });
  assert.equal(legacy.casinoGame, 'blackjack');
  assert.equal(legacy.baccarat.activeTable, 'classic');
  assert.equal(legacy.craps.activeTable, 'downtown');
});

test('v54 UI cuts, new DOM IDs & 45 unique trophies verified', () => {
  assert.equal(TROPHY_DEFS.length, 45);
  assert.equal(new Set(TROPHY_DEFS.map((t) => t.id)).size, 45);

  const html = readSrc('index.html');
  // Cut IDs removed
  for (const cutId of ['volCardMedium', 'volCardHigh', 'volCardExtreme', 'sanctumList', 'btnWidescreenMode', 'btnMobileSwipes', 'btnReloadApp', 'winTickerStops', 'bjPaneMastery']) {
    assert.ok(!html.includes(`id="${cutId}"`), `index.html still contains cut #${cutId}`);
  }
  // New v54 IDs present
  for (const newId of [
    'btnSettingsPopover', 'settingsPopover', 'btnQuickMute',
    'btnEraRules', 'eraRulesModal', 'multBreakdownPopover',
    'slotEventBanner', 'casinoEventBanner',
    'luckActualRtp', 'luckExpectedRtp', 'luckDeltaBadge', 'luckSparkSvg',
    'ovBreakdownArea', 'btnSaveWinCard',
    'casinoSharedHeader', 'casinoSharedChipsVal', 'casinoSharedBankBreakBtn',
    'bcCabinet', 'bcBetGrid', 'bcBeadGrid', 'bcBigRoadGrid',
    'crCabinet', 'crFeltGrid', 'crDie1', 'crDie2',
    'clubCard', 'clubTierBadge', 'btnClaimRebate',
    'casinoStatsFilterBar',
  ]) {
    assert.ok(html.includes(`id="${newId}"`), `index.html missing #${newId}`);
  }
});
