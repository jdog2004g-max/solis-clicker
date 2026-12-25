import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  VP_MODES,
  VP_PLAY_COUNTS,
  VP_VARIANTS,
  createDeck,
  evaluatePokerHand,
  getOptimalHoldMask,
  getVpDealBet,
  getVpDenoms,
  pickDreamCard,
  resolveDoubleUpPick,
  resolveMultiHandDraw,
  rollSuperTimesPayMult,
} from '../src/casino/videopoker-engine.js';
import {
  decodeSaveCodeOrJson,
  defaultRootState,
  encodeSaveCode,
  hydrateRootState,
} from '../src/core/state.js';
import { TROPHY_DEFS } from '../src/math/index.js';

const c = (r, s) => ({ r, s });

test('Video Poker evaluator handles all 4 paytables accurately', () => {
  // 9/6 Jacks or Better
  assert.equal(evaluatePokerHand([c('A', 'S'), c('K', 'S'), c('Q', 'S'), c('J', 'S'), c('10', 'S')], 'job', 5).payCoins, 4000);
  assert.equal(evaluatePokerHand([c('A', 'H'), c('2', 'H'), c('3', 'H'), c('4', 'H'), c('5', 'H')], 'job', 5).id, 'strFlush');
  assert.equal(evaluatePokerHand([c('9', 'S'), c('9', 'H'), c('9', 'D'), c('4', 'C'), c('4', 'S')], 'job', 5).payCoins, 45);
  assert.equal(evaluatePokerHand([c('2', 'S'), c('6', 'S'), c('9', 'S'), c('J', 'S'), c('K', 'S')], 'job', 5).payCoins, 30);
  assert.equal(evaluatePokerHand([c('A', 'S'), c('2', 'H'), c('3', 'D'), c('4', 'C'), c('5', 'S')], 'job', 5).id, 'straight');
  assert.equal(evaluatePokerHand([c('J', 'S'), c('J', 'H'), c('3', 'D'), c('5', 'C'), c('9', 'S')], 'job', 5).payCoins, 5);
  assert.equal(evaluatePokerHand([c('10', 'S'), c('10', 'H'), c('3', 'D'), c('5', 'C'), c('9', 'S')], 'job', 5).payCoins, 0);

  // 8/5 Bonus Poker
  assert.equal(evaluatePokerHand([c('A', 'S'), c('A', 'H'), c('A', 'D'), c('A', 'C'), c('K', 'S')], 'bonus', 5).payCoins, 400);
  assert.equal(evaluatePokerHand([c('3', 'S'), c('3', 'H'), c('3', 'D'), c('3', 'C'), c('9', 'S')], 'bonus', 5).payCoins, 200);
  assert.equal(evaluatePokerHand([c('K', 'S'), c('K', 'H'), c('K', 'D'), c('K', 'C'), c('2', 'S')], 'bonus', 5).payCoins, 125);
  assert.equal(evaluatePokerHand([c('Q', 'S'), c('Q', 'H'), c('Q', 'D'), c('7', 'C'), c('7', 'S')], 'bonus', 5).payCoins, 40);

  // 9/6 Double Double Bonus (kicker accuracy)
  assert.equal(evaluatePokerHand([c('A', 'S'), c('A', 'H'), c('A', 'D'), c('A', 'C'), c('3', 'S')], 'ddb', 5).payCoins, 2000);
  assert.equal(evaluatePokerHand([c('A', 'S'), c('A', 'H'), c('A', 'D'), c('A', 'C'), c('9', 'S')], 'ddb', 5).payCoins, 800);
  assert.equal(evaluatePokerHand([c('4', 'S'), c('4', 'H'), c('4', 'D'), c('4', 'C'), c('A', 'S')], 'ddb', 5).payCoins, 800);
  assert.equal(evaluatePokerHand([c('4', 'S'), c('4', 'H'), c('4', 'D'), c('4', 'C'), c('K', 'S')], 'ddb', 5).payCoins, 400);
  assert.equal(evaluatePokerHand([c('8', 'S'), c('8', 'H'), c('5', 'D'), c('5', 'C'), c('2', 'S')], 'ddb', 5).payCoins, 5);

  // Full-Pay Deuces Wild
  assert.equal(evaluatePokerHand([c('A', 'D'), c('K', 'D'), c('Q', 'D'), c('J', 'D'), c('10', 'D')], 'deuces', 5).id, 'royal');
  assert.equal(evaluatePokerHand([c('2', 'S'), c('2', 'H'), c('2', 'D'), c('2', 'C'), c('7', 'S')], 'deuces', 5).payCoins, 1000);
  assert.equal(evaluatePokerHand([c('2', 'S'), c('A', 'H'), c('K', 'H'), c('Q', 'H'), c('J', 'H')], 'deuces', 5).id, 'wildRoyal');
  assert.equal(evaluatePokerHand([c('2', 'S'), c('A', 'H'), c('A', 'D'), c('A', 'C'), c('A', 'S')], 'deuces', 5).id, 'fiveKind');
  assert.equal(evaluatePokerHand([c('2', 'S'), c('7', 'H'), c('7', 'D'), c('K', 'C'), c('K', 'S')], 'deuces', 5).id, 'fullHouse');
  assert.equal(evaluatePokerHand([c('2', 'S'), c('9', 'H'), c('9', 'D'), c('4', 'C'), c('8', 'S')], 'deuces', 5).id, 'trips');
  assert.equal(evaluatePokerHand([c('2', 'S'), c('2', 'H'), c('5', 'D'), c('9', 'C'), c('K', 'S')], 'deuces', 5).id, 'trips');
  assert.equal(evaluatePokerHand([c('J', 'S'), c('J', 'H'), c('4', 'D'), c('8', 'C'), c('Q', 'S')], 'deuces', 5).payCoins, 0);
});

test('pickDreamCard chooses exact Royal, DDB kicker quad, and 4th Deuce completions', () => {
  const deck = createDeck();

  // 4 to a Royal Flush -> picks A♠
  const royal4 = [c('K', 'S'), c('Q', 'S'), c('J', 'S'), c('10', 'S')];
  const remR = deck.filter((x) => !royal4.some((y) => y.r === x.r && y.s === x.s));
  const pickR = pickDreamCard(royal4, remR, 'job');
  assert.equal(pickR.card.r, 'A');
  assert.equal(pickR.card.s, 'S');
  assert.equal(pickR.previewEval.id, 'royal');

  // 3 Aces in DDB -> picks 4th Ace
  const aces3 = [c('A', 'S'), c('A', 'H'), c('A', 'D'), c('3', 'C')];
  const remA = deck.filter((x) => !aces3.some((y) => y.r === x.r && y.s === x.s));
  const pickA = pickDreamCard(aces3, remA, 'ddb');
  assert.equal(pickA.card.r, 'A');
  assert.equal(pickA.previewEval.id, 'quadAcesKicker');

  // 3 Deuces in Deuces Wild -> picks 4th Deuce
  const d3 = [c('2', 'S'), c('2', 'H'), c('2', 'D'), c('9', 'C')];
  const remD = deck.filter((x) => !d3.some((y) => y.r === x.r && y.s === x.s));
  const pickD = pickDreamCard(d3, remD, 'deuces');
  assert.equal(pickD.card.r, '2');
  assert.equal(pickD.previewEval.id, 'fourDeuces');
});

test('getOptimalHoldMask prioritizes 4-to-a-Royal, Deuces, and High Pairs accurately', () => {
  // 4 to a Royal with a non-matching Ace -> holds the 4 royal cards, drops Ace♥
  const r4 = getOptimalHoldMask([c('K', 'S'), c('Q', 'S'), c('J', 'S'), c('10', 'S'), c('A', 'H')], 'job');
  assert.deepEqual(r4.hold, [true, true, true, true, false]);

  // 4 to a Royal beating a made Flush (10♠ J♠ Q♠ K♠ 3♠ -> wait that's Flush, drop 3♠!)
  const r4vsFl = getOptimalHoldMask([c('K', 'S'), c('Q', 'S'), c('J', 'S'), c('10', 'S'), c('3', 'S')], 'job');
  assert.deepEqual(r4vsFl.hold, [true, true, true, true, false]);

  // High Pair (Queens) beats bare King
  const hp = getOptimalHoldMask([c('Q', 'S'), c('Q', 'H'), c('K', 'D'), c('5', 'C'), c('2', 'S')], 'job');
  assert.deepEqual(hp.hold, [true, true, false, false, false]);

  // Deuces Wild always holds all 2s
  const dw = getOptimalHoldMask([c('2', 'S'), c('2', 'H'), c('9', 'D'), c('4', 'C'), c('7', 'S')], 'deuces');
  assert.deepEqual(dw.hold, [true, true, false, false, false]);
});

test('Multi-Play draws independent decks without duplicates, applies STP & Ultimate X', () => {
  const fullDeck = createDeck();
  const initial = fullDeck.slice(0, 5);
  const remaining = fullDeck.slice(5);
  const hold = [true, true, false, false, false];

  for (const pc of [3, 5, 10]) {
    const res = resolveMultiHandDraw(initial, hold, remaining, {
      playCount: pc,
      variantId: 'job',
      denom: 5,
      modeId: 'ultimatex',
      activeMults: [12, 7, 4, 2, 1, 1, 1, 1, 1, 1],
    });
    assert.equal(res.hands.length, pc);
    for (const h of res.hands) {
      const keys = new Set(h.cards.map((x) => `${x.r}${x.s}`));
      assert.equal(keys.size, 5, `duplicate card detected inside hand ${h.index}`);
    }
  }

  // Verify Ultimate X multiplier scaling and nextUxMults persistence on a forced made Full House
  const fh = [c('A', 'S'), c('A', 'H'), c('A', 'D'), c('K', 'S'), c('K', 'H')];
  const remFh = fullDeck.filter((x) => !fh.some((y) => y.r === x.r && y.s === x.s));
  const uxRes = resolveMultiHandDraw(fh, [true, true, true, true, true], remFh, {
    playCount: 3,
    variantId: 'job',
    denom: 2,
    modeId: 'ultimatex',
    activeMults: [10, 1, 4],
  });
  assert.equal(uxRes.hands[0].payout, 45 * 2 * 10);
  assert.equal(uxRes.hands[1].payout, 45 * 2 * 1);
  assert.equal(uxRes.hands[2].payout, 45 * 2 * 4);
  assert.deepEqual(uxRes.nextUxMults.slice(0, 3), [12, 12, 12]);

  // Verify Super Times Pay scaling
  const stpRes = resolveMultiHandDraw(fh, [true, true, true, true, true], remFh, {
    playCount: 3,
    variantId: 'job',
    denom: 1,
    modeId: 'stp',
    stpMult: 8,
  });
  assert.equal(stpRes.totalPayout, 45 * 8 * 3);
  assert.ok(rollSuperTimesPayMult(() => 999) === 1);
  assert.ok(rollSuperTimesPayMult(() => 0) >= 2);
});

test('Double-Up Hi-Lo, denoms, bets, save migration & Video Poker trophies work accurately', () => {
  assert.equal(VP_VARIANTS.length, 4);
  assert.equal(VP_PLAY_COUNTS.length, 4);
  assert.equal(VP_MODES.length, 5);
  assert.deepEqual(getVpDenoms(0), [1, 5, 25, 100, 500, 2500]);
  assert.equal(getVpDealBet(5, 'uxDreamGold', 5), 5 * 15 * 5);

  assert.deepEqual(resolveDoubleUpPick(c('7', 'S'), c('A', 'H'), 500), { outcome: 'win', nextWin: 1000 });
  assert.deepEqual(resolveDoubleUpPick(c('K', 'S'), c('K', 'D'), 500), { outcome: 'push', nextWin: 500 });
  assert.deepEqual(resolveDoubleUpPick(c('Q', 'S'), c('4', 'C'), 500), { outcome: 'lose', nextWin: 0 });

  // Legacy v47 save migration defaults videopoker cleanly
  const legacy = hydrateRootState({ activeEra: 'egypt', blackjack: { unlocked: true, chips: 10000 } });
  assert.equal(legacy.casinoGame, 'blackjack');
  assert.equal(legacy.videopoker.activeVariant, 'job');
  assert.equal(legacy.videopoker.activeMode, 'classic');
  assert.equal(legacy.videopoker.activePlayCount, 1);

  // Full v48 save round-trip
  const full = defaultRootState();
  full.blackjack.unlocked = true;
  full.inBlackjack = true;
  full.casinoGame = 'videopoker';
  full.videopoker.unlockedVariants.ddb = true;
  full.videopoker.activeVariant = 'ddb';
  full.videopoker.unlockedModes.ultimatex = true;
  full.videopoker.unlockedModes.dreamcard = true;
  full.videopoker.unlockedModes.uxDreamGold = true;
  full.videopoker.activeMode = 'uxDreamGold';
  full.videopoker.unlockedPlayCounts[5] = true;
  full.videopoker.activePlayCount = 5;
  full.videopoker.uxMults[2] = 12;
  full.videopoker.stats.hands = 5;
  full.videopoker.stats.quads = 1;
  full.videopoker.stats.royals = 1;

  const restored = hydrateRootState(decodeSaveCodeOrJson(encodeSaveCode(full)));
  assert.equal(restored.casinoGame, 'videopoker');
  assert.equal(restored.videopoker.activeVariant, 'ddb');
  assert.equal(restored.videopoker.activeMode, 'uxDreamGold');
  assert.equal(restored.videopoker.activePlayCount, 5);
  assert.equal(restored.videopoker.uxMults[2], 12);

  for (const id of ['tVpHand1', 'tVpQuad1', 'tVpRoyal1']) {
    const t = TROPHY_DEFS.find((x) => x.id === id);
    assert.ok(t, `missing trophy ${id}`);
    assert.equal(t.check(full.eras.egypt), false, `${id} must be safe with 1 arg`);
    assert.equal(t.check(full.eras.egypt, restored), true, `${id} should unlock`);
  }

  const html = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  assert.match(html, /id="vpPaytableToggle"/);
  assert.match(html, /id="vpFxBanner"/);
  assert.match(html, /class="resource-hud bj-hud vp-hud"/);
});
