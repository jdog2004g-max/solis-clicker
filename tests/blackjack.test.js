import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SHOE_DECKS,
  SHOE_CUT_REMAINING,
  createShoe,
  needsReshuffle,
  evaluateHand,
  evaluatePerfectPairs,
  evaluate21Plus3,
  resolveRoundPayouts,
  getMasteryChipsCumulative,
  getBankBreakTarget,
  getTableLimits,
} from '../src/casino/blackjack-engine.js';

test('6-deck shoe contains 312 exact cards and reshuffles at cut threshold', () => {
  const shoe = createShoe(SHOE_DECKS);
  assert.equal(shoe.length, 312);
  const counts = new Map();
  for (const c of shoe) {
    const k = `${c.r}${c.s}`;
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  assert.equal(counts.size, 52);
  for (const cnt of counts.values()) assert.equal(cnt, 6);

  assert.equal(needsReshuffle(shoe, SHOE_CUT_REMAINING), false);
  assert.equal(needsReshuffle(new Array(78), SHOE_CUT_REMAINING), true);
});

test('evaluateHand scores hard totals, soft Aces, multi-Ace reductions, busts, and natural BJ', () => {
  const bj = evaluateHand([{ r: 'A', s: 'S' }, { r: 'K', s: 'H' }]);
  assert.equal(bj.total, 21);
  assert.equal(bj.isNaturalBj, true);

  const soft = evaluateHand([{ r: 'A', s: 'S' }, { r: '6', s: 'H' }]);
  assert.equal(soft.total, 17);
  assert.equal(soft.soft, true);
  assert.equal(soft.label, '7/17');

  const multi = evaluateHand([{ r: 'A', s: 'S' }, { r: 'A', s: 'H' }, { r: '9', s: 'D' }]);
  assert.equal(multi.total, 21);
  assert.equal(multi.isNaturalBj, false);

  const bust = evaluateHand([{ r: '10', s: 'S' }, { r: '8', s: 'D' }, { r: '7', s: 'C' }]);
  assert.equal(bust.total, 25);
  assert.equal(bust.isBust, true);
});

test('Side bets evaluate Perfect Pairs and 21+3 accurately', () => {
  assert.equal(evaluatePerfectPairs({ r: 'A', s: 'S' }, { r: 'A', s: 'S' }).mult, 25);
  assert.equal(evaluatePerfectPairs({ r: 'A', s: 'S' }, { r: 'A', s: 'C' }).mult, 10);
  assert.equal(evaluatePerfectPairs({ r: 'A', s: 'S' }, { r: 'A', s: 'H' }).mult, 5);
  assert.equal(evaluatePerfectPairs({ r: 'A', s: 'S' }, { r: 'K', s: 'S' }).mult, 0);

  assert.equal(evaluate21Plus3({ r: 'K', s: 'H' }, { r: 'K', s: 'H' }, { r: 'K', s: 'H' }).mult, 100);
  assert.equal(evaluate21Plus3({ r: '9', s: 'S' }, { r: '10', s: 'S' }, { r: 'J', s: 'S' }).mult, 40);
  assert.equal(evaluate21Plus3({ r: '7', s: 'S' }, { r: '7', s: 'H' }, { r: '7', s: 'D' }).mult, 30);
  assert.equal(evaluate21Plus3({ r: 'A', s: 'S' }, { r: '2', s: 'H' }, { r: '3', s: 'D' }).mult, 10);
  assert.equal(evaluate21Plus3({ r: 'Q', s: 'S' }, { r: 'K', s: 'H' }, { r: 'A', s: 'D' }).mult, 10);
  assert.equal(evaluate21Plus3({ r: '2', s: 'C' }, { r: '6', s: 'C' }, { r: 'K', s: 'C' }).mult, 5);
});

test('resolveRoundPayouts handles BJ 3:2, streaks, insurance, surrender, splits, pushes, and busts', () => {
  // Natural BJ 3:2
  const nat = resolveRoundPayouts([{ cards: [{ r: 'A', s: 'S' }, { r: 'K', s: 'H' }], bet: 100 }], [{ r: '9', s: 'D' }, { r: '8', s: 'C' }], 0, 0);
  assert.equal(nat.totalReturned, 250);
  assert.equal(nat.net, 150);
  assert.equal(nat.nextStreak, 1);

  // Max streak 2.5x on regular win
  const streakWin = resolveRoundPayouts([{ cards: [{ r: '10', s: 'S' }, { r: '10', s: 'H' }], bet: 100 }], [{ r: '9', s: 'D' }, { r: '8', s: 'C' }], 10, 0);
  assert.equal(streakWin.streakMultUsed, 2.5);
  assert.equal(streakWin.totalReturned, 350);

  // Insurance 2:1 vs dealer natural BJ
  const ins = resolveRoundPayouts([{ cards: [{ r: '10', s: 'S' }, { r: '8', s: 'H' }], bet: 100 }], [{ r: 'A', s: 'D' }, { r: 'K', s: 'C' }], 0, 50);
  assert.equal(ins.insuranceReturned, 150);
  assert.equal(ins.net, 0);

  // Surrender 50% refund
  const surr = resolveRoundPayouts([{ cards: [{ r: '10', s: 'S' }, { r: '6', s: 'H' }], bet: 100, surrendered: true }], [{ r: '10', s: 'D' }, { r: '8', s: 'C' }], 2, 0);
  assert.equal(surr.totalReturned, 50);
  assert.equal(surr.net, -50);

  // Split 21 pays 1:1, NOT 3:2 natural BJ
  const split21 = resolveRoundPayouts([{ cards: [{ r: 'A', s: 'S' }, { r: 'K', s: 'H' }], bet: 100, fromSplit: true }], [{ r: '10', s: 'D' }, { r: '8', s: 'C' }], 0, 0);
  assert.equal(split21.totalReturned, 200);
  assert.equal(split21.naturalBjCount, 0);

  // Push returns original bet
  const push = resolveRoundPayouts([{ cards: [{ r: '10', s: 'S' }, { r: '8', s: 'H' }], bet: 100 }], [{ r: '9', s: 'D' }, { r: '9', s: 'C' }], 0, 0);
  assert.equal(push.totalReturned, 100);
  assert.equal(push.pushHands, 1);

  // Bust loses bet
  const bust = resolveRoundPayouts([{ cards: [{ r: '10', s: 'S' }, { r: '8', s: 'H' }, { r: '7', s: 'D' }], bet: 100 }], [{ r: '9', s: 'D' }, { r: '9', s: 'C' }], 3, 0);
  assert.equal(bust.totalReturned, 0);
  assert.equal(bust.nextStreak, 0);
});

test('Mastery chips cumulative, Bank Break target, and VIP table limits scale accurately', () => {
  assert.equal(getMasteryChipsCumulative(0), 0);
  assert.equal(getMasteryChipsCumulative(3), 50 * (1 + 2 + 3));
  assert.equal(getBankBreakTarget(0), 25000000);
  assert.equal(getBankBreakTarget(2), 2500000000);

  const l0 = getTableLimits('downtown', 0);
  const l2 = getTableLimits('downtown', 2);
  assert.equal(l2.min, l0.min * 4);
  assert.equal(l2.max, l0.max * 25);
});
