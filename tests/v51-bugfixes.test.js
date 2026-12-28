import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Minimal DOM & performance stub so economy.js / videopoker-engine.js import cleanly in Node
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    hidden: false,
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
}

import { defaultRootState, rootState, setActiveEraState, setRootState } from '../src/core/state.js';
import { runtime } from '../src/core/dom.js';
import { eraHelpers, getEffectiveHoldHitPermille, getEffectivePopPermille, getLiveActiveMult } from '../src/core/economy.js';
import { getEraHelpers, rollModernWildMult } from '../src/eras/index.js';
import { createDeck, resolveMultiHandDraw } from '../src/casino/videopoker-engine.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('Cursed Strips Gauntlet scales baseEraMult by 0.55 and boosts all bonus mults by 1.45 without nerfing payMult', () => {
  const prev = rootState;
  try {
    for (const id of ['egypt', 'wwii']) {
      const r = defaultRootState();
      r.eras[id].ascensions = 5;
      r.eras[id].volatility = 'medium';
      r.eras[id].activeChallenge = 'none';
      r.activeEra = id;
      setRootState(r);
      setActiveEraState(id);
      const baseH = eraHelpers();

      r.eras[id].activeChallenge = 'cursedStrips';
      const cursedH = eraHelpers();

      assert.ok(Math.abs(cursedH.baseEraMult / baseH.baseEraMult - 0.55) < 1e-9, `${id} baseEraMult should be 0.55x`);
      assert.equal(cursedH.payMult, baseH.payMult, `${id} payMult must NOT be nerfed`);
      assert.ok(Math.abs(cursedH.orbCrownMult / baseH.orbCrownMult - 1.45) < 1e-9, `${id} orbCrownMult should be 1.45x`);
      assert.ok(Math.abs(cursedH.jackpotMult / baseH.jackpotMult - 1.45) < 1e-9, `${id} jackpotMult should be 1.45x`);
      if (id === 'egypt') {
        assert.ok(Math.abs(cursedH.fsWaysBonusMult / baseH.fsWaysBonusMult - 1.45) < 1e-9, 'egypt fsWaysBonusMult should be 1.45x');
      } else {
        assert.ok(Math.abs(cursedH.bonusPayMult / baseH.bonusPayMult - 1.45) < 1e-9, `${id} bonusPayMult should be 1.45x`);
      }
    }
  } finally {
    setRootState(prev);
    setActiveEraState(prev.activeEra);
  }
});

test('rollModernWildMult raises floor monotonically for wildMult Lv 0..4 and adds patronWildAdd', () => {
  const minFor = (lv, patronWildAdd = 0) => {
    let min = Infinity;
    for (let i = 0; i < 200; i++) {
      const m = rollModernWildMult({ upg: { wildMult: lv }, patronWildAdd }, false, 2);
      if (m < min) min = m;
    }
    return min;
  };
  const m0 = minFor(0, 0);
  const m1 = minFor(1, 0);
  const m2 = minFor(2, 0);
  const m3 = minFor(3, 0);
  const m4 = minFor(4, 0);
  assert.equal(m0, 2);
  assert.equal(m1, 3);
  assert.equal(m2, 4);
  assert.equal(m3, 5);
  assert.equal(m4, 6);
  assert.equal(minFor(2, 1), 5);
  assert.ok(rollModernWildMult({ upg: { wildMult: 2 }, patronWildAdd: 1 }, true, 2) >= 10);
});

test('Patron God active multipliers use per-era stats and The Architect applies wildAdd: 1', () => {
  const prev = rootState;
  const prevActiveUntil = runtime.patronActiveUntil;
  const prevActiveKind = runtime.patronActiveKind;
  try {
    const r = defaultRootState();
    r.unlockedEras.apollo = true;
    r.unlockedEras.modern = true;
    setRootState(r);

    // Apollo active blessings
    r.activeEra = 'apollo';
    setActiveEraState('apollo');
    r.eras.apollo.patronGod = 'director';
    runtime.patronActiveUntil = 0;
    const baseMult = getLiveActiveMult();
    runtime.patronActiveUntil = performance.now() + 60000;
    runtime.patronActiveKind = 'waysBoost';
    assert.ok(Math.abs(getLiveActiveMult() / baseMult - 2.4) < 1e-9, 'Flight Director waysBoost should be 2.4x');

    r.eras.apollo.patronGod = 'commander';
    runtime.patronActiveKind = 'popBoost';
    const rawH = getEraHelpers('apollo', r.eras.apollo);
    const popInactive = (() => {
      runtime.patronActiveUntil = 0;
      return getEffectivePopPermille(rawH);
    })();
    runtime.patronActiveUntil = performance.now() + 60000;
    const popActive = getEffectivePopPermille(rawH);
    assert.ok(Math.abs(popActive / popInactive - 2.8) < 0.08, `Mission Commander popBoost expected ~2.8x, got ${(popActive / popInactive).toFixed(2)}x`);

    r.eras.apollo.patronGod = 'engineer';
    runtime.patronActiveKind = 'holdBoost';
    assert.equal(getEffectiveHoldHitPermille(rawH), Math.min(280, rawH.holdHitPermille + 25), 'Chief Engineer lockAdd should be +25');
    const engH = eraHelpers();
    assert.ok(Math.abs(engH.patronOrbMult - 1.24 * 1.4) < 1e-9, `Chief Engineer patronOrbMult expected ${1.24 * 1.4}, got ${engH.patronOrbMult}`);

    // Modern Age The Architect passive wildAdd: 1
    runtime.patronActiveUntil = 0;
    r.activeEra = 'modern';
    setActiveEraState('modern');
    r.eras.modern.patronGod = 'hacker';
    const hNoWild = eraHelpers();
    r.eras.modern.patronGod = 'architect';
    const hArch = eraHelpers();
    assert.equal(hArch.wildMult, hNoWild.wildMult + 1, 'The Architect must add +1 to wildMult');
    assert.equal(hArch.patronWildAdd, 1, 'The Architect must set patronWildAdd = 1');
  } finally {
    runtime.patronActiveUntil = prevActiveUntil;
    runtime.patronActiveKind = prevActiveKind;
    setRootState(prev);
    setActiveEraState(prev.activeEra);
  }
});

test('resolveMultiHandDraw preserves inactive Ultimate X multipliers when stepping down playCount', () => {
  const startMults = [2, 4, 8, 12, 3, 5, 7, 10, 4, 6];
  const initialCards = [
    { r: 'A', s: 'S' }, { r: 'K', s: 'S' }, { r: 'Q', s: 'S' }, { r: 'J', s: 'S' }, { r: 'T', s: 'S' },
  ];
  const remDeck = createDeck().filter((c) => !initialCards.some((k) => k.r === c.r && k.s === c.s));
  const res = resolveMultiHandDraw(initialCards, [true, true, true, true, true], remDeck, {
    variantId: 'job',
    modeId: 'ultimatex',
    denom: 10,
    playCount: 3,
    activeMults: startMults,
  });
  assert.equal(res.nextUxMults.length, 10);
  // Inactive lines 3..9 must be preserved intact
  for (let i = 3; i < 10; i++) {
    assert.equal(res.nextUxMults[i], startMults[i], `line ${i + 1} UX mult should be preserved (${startMults[i]}), got ${res.nextUxMults[i]}`);
  }
});

test('Static guards for Modern bounty, Norse ticker, Paytable popover, Hold special orbMult & Blackjack locks', () => {
  // Modern Age mElev1 bounty advances in both fast-skip and live paths
  const modernJs = readSrc('src/bonuses/modern.js');
  const elevCalls = modernJs.match(/advanceBounty\('elevators',\s*1\)/g) || [];
  assert.equal(elevCalls.length, 2, `Expected 2 advanceBounty('elevators', 1) calls in modern.js, got ${elevCalls.length}`);

  // Norse cluster win ticker uses w.count and w.spotMult
  const reelsJs = readSrc('src/engine/reels.js');
  assert.match(reelsJs, /w\.count.*w\.spotMult/, 'animateNorseClusterStep should use w.count and w.spotMult');
  assert.doesNotMatch(reelsJs, /w\.size\b/, 'reels.js must not reference undefined w.size');
  assert.doesNotMatch(reelsJs, /w\.spotMultSum\b/, 'reels.js must not reference undefined w.spotMultSum');
  assert.match(reelsJs, /\(pays\[cnt\] \/ M\.BASE_COST\) \* h\.baseEraMult \* h\.payMult \* boost/, 'showSymbolPopover must divide by M.BASE_COST and multiply by h.baseEraMult');

  // All 9 bonus files pass patronOrbMult into resolveEraHoldSpecial
  for (const era of ['egypt', 'greece', 'rome', 'norse', 'camelot', 'industrial', 'wwii', 'apollo', 'modern']) {
    const src = readSrc(`src/bonuses/${era}.js`);
    assert.match(src, /resolveEraHoldSpecial\([^\n]*h\.patronOrbMult/, `${era}.js must pass h.patronOrbMult into resolveEraHoldSpecial`);
  }

  // Blackjack exploit guards
  const bjJs = readSrc('src/casino/blackjack-ui.js');
  assert.match(bjJs, /function bjRefundPendingBets\(\) \{\s*if \(isBlackjackBusy\(\)\) return;/, 'bjRefundPendingBets must guard on isBlackjackBusy()');
  assert.match(bjJs, /function bjBreakBank\(\) \{\s*if \(isBlackjackBusy\(\) \|\| uiHooks\.isVideoPokerBusy\(\)(?: \|\| uiHooks\.is[A-Za-z]+Busy\(\))*\) \{/, 'bjBreakBank must guard on busy state');
  assert.match(bjJs, /bjRuntime\.mainBet = 0;\s*bjRuntime\.ppBet = 0;\s*bjRuntime\.t213Bet = 0;\s*bjRuntime\.insuranceBet = 0;/, 'bjBreakBank must clear pending bets');
});
