/* =========================================================================
   SOLIS CLICKER — XI. GRAND VIP VIDEO POKER ENGINE (videopoker-engine.js)
   Authentic Vegas Video Poker · Web Crypto CSPRNG Decks
   4 Paytables: 9/6 JoB · 8/5 Bonus · 9/6 DDB · Full-Pay Deuces Wild
   Multi-Play (1/3/5/10-Play) · Super Times Pay · Ultimate X · Dream Card
   Zero circular imports (Layer 0 pure engine)
   ========================================================================= */
import { csprngInt } from '../math/index.js';
import { SolisBlackjack, renderCardSVG } from './blackjack-engine.js';
const { RANKS, SUITS } = SolisBlackjack;

const VP_VARIANTS = [
  {
    id: 'job',
    name: '9/6 Jacks or Better',
    short: '9/6 JoB',
    unlockCost: 0,
    wildRank: null,
    desc: 'Classic full-pay Vegas standard — 9/6 Full House/Flush, 99.54% optimal return.',
    paytable: [
      { id: 'royal',      name: 'Royal Flush',     pays: [250, 500, 750, 1000, 4000], uxMult: 12 },
      { id: 'strFlush',   name: 'Straight Flush',  pays: [50,  100, 150, 200,  250],  uxMult: 12 },
      { id: 'quads',      name: 'Four of a Kind',  pays: [25,  50,  75,  100,  125],  uxMult: 12 },
      { id: 'fullHouse',  name: 'Full House',      pays: [9,   18,  27,  36,   45],   uxMult: 12 },
      { id: 'flush',      name: 'Flush',           pays: [6,   12,  18,  24,   30],   uxMult: 11 },
      { id: 'straight',   name: 'Straight',        pays: [4,   8,   12,  16,   20],   uxMult: 7 },
      { id: 'trips',      name: 'Three of a Kind', pays: [3,   6,   9,   12,   15],   uxMult: 4 },
      { id: 'twoPair',    name: 'Two Pair',        pays: [2,   4,   6,   8,    10],   uxMult: 3 },
      { id: 'job',        name: 'Jacks or Better', pays: [1,   2,   3,   4,    5],    uxMult: 2 },
    ],
  },
  {
    id: 'bonus',
    name: '8/5 Bonus Poker',
    short: '8/5 Bonus',
    unlockCost: 5000,
    wildRank: null,
    desc: 'Boosted Four-of-a-Kind payouts — Four Aces pay 400 coins & Four 2s–4s pay 200!',
    paytable: [
      { id: 'royal',      name: 'Royal Flush',     pays: [250, 500, 750, 1000, 4000], uxMult: 12 },
      { id: 'strFlush',   name: 'Straight Flush',  pays: [50,  100, 150, 200,  250],  uxMult: 12 },
      { id: 'quadAces',   name: 'Four Aces',       pays: [80,  160, 240, 320,  400],  uxMult: 12 },
      { id: 'quad234',    name: 'Four 2s–4s',      pays: [40,  80,  120, 160,  200],  uxMult: 12 },
      { id: 'quad5K',     name: 'Four 5s–Ks',      pays: [25,  50,  75,  100,  125],  uxMult: 12 },
      { id: 'fullHouse',  name: 'Full House',      pays: [8,   16,  24,  32,   40],   uxMult: 12 },
      { id: 'flush',      name: 'Flush',           pays: [5,   10,  15,  20,   25],   uxMult: 11 },
      { id: 'straight',   name: 'Straight',        pays: [4,   8,   12,  16,   20],   uxMult: 7 },
      { id: 'trips',      name: 'Three of a Kind', pays: [3,   6,   9,   12,   15],   uxMult: 4 },
      { id: 'twoPair',    name: 'Two Pair',        pays: [2,   4,   6,   8,    10],   uxMult: 3 },
      { id: 'job',        name: 'Jacks or Better', pays: [1,   2,   3,   4,    5],    uxMult: 2 },
    ],
  },
  {
    id: 'ddb',
    name: '9/6 Double Double Bonus',
    short: '9/6 DDB',
    unlockCost: 35000,
    wildRank: null,
    desc: 'High-volatility Vegas favorite! 4 Aces w/ 2–4 kicker pays 2,000 coins!',
    paytable: [
      { id: 'royal',          name: 'Royal Flush',       pays: [250, 500, 750, 1000, 4000], uxMult: 12 },
      { id: 'strFlush',       name: 'Straight Flush',    pays: [50,  100, 150, 200,  250],  uxMult: 12 },
      { id: 'quadAcesKicker', name: '4 Aces + 2–4',      pays: [400, 800, 1200, 1600, 2000], uxMult: 12 },
      { id: 'quad234Kicker',  name: '4 2s–4s + A–4',     pays: [160, 320, 480, 640,  800],  uxMult: 12 },
      { id: 'quadAces',       name: 'Four Aces',         pays: [160, 320, 480, 640,  800],  uxMult: 12 },
      { id: 'quad234',        name: 'Four 2s–4s',        pays: [80,  160, 240, 320,  400],  uxMult: 12 },
      { id: 'quad5K',         name: 'Four 5s–Ks',        pays: [50,  100, 150, 200,  250],  uxMult: 12 },
      { id: 'fullHouse',      name: 'Full House',        pays: [9,   18,  27,  36,   45],   uxMult: 12 },
      { id: 'flush',          name: 'Flush',             pays: [6,   12,  18,  24,   30],   uxMult: 11 },
      { id: 'straight',       name: 'Straight',          pays: [4,   8,   12,  16,   20],   uxMult: 7 },
      { id: 'trips',          name: 'Three of a Kind',   pays: [3,   6,   9,   12,   15],   uxMult: 4 },
      { id: 'twoPair',        name: 'Two Pair',          pays: [1,   2,   3,   4,    5],    uxMult: 3 },
      { id: 'job',            name: 'Jacks or Better',   pays: [1,   2,   3,   4,    5],    uxMult: 2 },
    ],
  },
  {
    id: 'deuces',
    name: 'Full-Pay Deuces Wild',
    short: 'Deuces Wild',
    unlockCost: 250000,
    wildRank: '2',
    desc: 'All 2s are WILD! Four Deuces pay 1,000 coins & 3+ of a Kind wins — 100.76% optimal!',
    paytable: [
      { id: 'royal',      name: 'Natural Royal',   pays: [250, 500, 750, 1000, 4000], uxMult: 12 },
      { id: 'fourDeuces', name: 'Four Deuces',     pays: [200, 400, 600, 800,  1000], uxMult: 12 },
      { id: 'wildRoyal',  name: 'Wild Royal',      pays: [25,  50,  75,  100,  125],  uxMult: 12 },
      { id: 'fiveKind',   name: 'Five of a Kind',  pays: [15,  30,  45,  60,   75],   uxMult: 12 },
      { id: 'strFlush',   name: 'Straight Flush',  pays: [9,   18,  27,  36,   45],   uxMult: 12 },
      { id: 'quads',      name: 'Four of a Kind',  pays: [5,   10,  15,  20,   25],   uxMult: 10 },
      { id: 'fullHouse',  name: 'Full House',      pays: [3,   6,   9,   12,   15],   uxMult: 7 },
      { id: 'flush',      name: 'Flush',           pays: [2,   4,   6,   8,    10],   uxMult: 5 },
      { id: 'straight',   name: 'Straight',        pays: [2,   4,   6,   8,    10],   uxMult: 4 },
      { id: 'trips',      name: 'Three of a Kind', pays: [1,   2,   3,   4,    5],    uxMult: 2 },
    ],
  },
];

const VP_PLAY_COUNTS = [
  { count: 1,  name: 'Single Hand (1-Play)', unlockCost: 0,       desc: 'Classic single-line 5-card Vegas draw cabinet.' },
  { count: 3,  name: 'Triple Play (3-Hand)', unlockCost: 10000,   desc: 'Play 3 simultaneous hands from independent draw decks.' },
  { count: 5,  name: 'Five Play (5-Hand)',   unlockCost: 150000,  desc: 'Play 5 simultaneous hands — massive Ultimate X & Dream Card synergy!' },
  { count: 10, name: 'Ten Play (10-Hand)',   unlockCost: 2000000, desc: 'Full 10-line high-limit Vegas VIP bank!' },
];

const VP_MODES = [
  { id: 'classic',     name: 'Classic Video Poker',          short: 'Classic',         costChips: 0,      costCrowns: 0, requires: [],                         coinsPerHand: 5,  desc: 'Authentic 5-coin Vegas Video Poker.' },
  { id: 'stp',         name: 'Super Times Pay',              short: 'Super Times Pay', costChips: 25000,  costCrowns: 0, requires: [],                         coinsPerHand: 6,  desc: '+1 coin/hand activates random 2×–10× Super Times Pay deal multipliers (~1 in 12 deals)!' },
  { id: 'ultimatex',   name: 'Ultimate X Poker',             short: 'Ultimate X',      costChips: 150000, costCrowns: 0, requires: [],                         coinsPerHand: 10, desc: '2× bet/hand: every winning line earns a 2×–12× multiplier on that line for the NEXT deal!' },
  { id: 'dreamcard',   name: 'Dream Card Poker',             short: 'Dream Card',      costChips: 750000, costCrowns: 0, requires: [],                         coinsPerHand: 10, desc: '2× bet/hand: 50% of deals turn Card #5 into the mathematically optimal Dream Card!' },
  { id: 'uxDreamGold', name: 'Ultimate X + Dream Card Gold', short: 'UX + Dream Gold', costChips: 0,      costCrowns: 2, requires: ['ultimatex', 'dreamcard'], coinsPerHand: 15, desc: 'VIP Crown Edition (3× bet/hand): 100% Dream Card on EVERY deal + live 2×–12× Ultimate X multipliers!' },
];

const BASE_VP_DENOMS = [1, 5, 25, 100, 500, 2500];

const STP_TABLE = [
  { mult: 2,  weight: 30 },
  { mult: 3,  weight: 24 },
  { mult: 4,  weight: 18 },
  { mult: 5,  weight: 14 },
  { mult: 8,  weight: 9 },
  { mult: 10, weight: 5 },
];

const STRAIGHT_WINDOWS = [
  [14, 2, 3, 4, 5],
  [2, 3, 4, 5, 6],
  [3, 4, 5, 6, 7],
  [4, 5, 6, 7, 8],
  [5, 6, 7, 8, 9],
  [6, 7, 8, 9, 10],
  [7, 8, 9, 10, 11],
  [8, 9, 10, 11, 12],
  [9, 10, 11, 12, 13],
  [10, 11, 12, 13, 14],
];

const BROADWAY_SET = new Set([10, 11, 12, 13, 14]);
const HIGH_RANK_SET = new Set([11, 12, 13, 14]);

function defaultRandInt(n) {
  if (typeof csprngInt === 'function') return csprngInt(n);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % n;
  }
  return Math.floor(Math.random() * n);
}

function getVariantById(id) {
  return VP_VARIANTS.find((v) => v.id === id) || VP_VARIANTS[0];
}

function getModeById(id) {
  return VP_MODES.find((m) => m.id === id) || VP_MODES[0];
}

function getPlayCountByNum(n) {
  return VP_PLAY_COUNTS.find((p) => p.count === Number(n)) || VP_PLAY_COUNTS[0];
}

function getVpDenoms(bankBreaks = 0) {
  const scale = Math.pow(5, Math.min(12, Math.max(0, Number(bankBreaks) || 0)));
  return BASE_VP_DENOMS.map((v) => Math.round(v * scale));
}

function getVpDealBet(denom, modeId = 'classic', playCount = 1) {
  const mode = getModeById(modeId);
  return Math.max(0, Number(denom) || 1) * mode.coinsPerHand * Math.max(1, Number(playCount) || 1);
}

function rankStrength(rank) {
  if (rank === 'A') return 14;
  if (rank === 'K') return 13;
  if (rank === 'Q') return 12;
  if (rank === 'J') return 11;
  return Number(rank) || 0;
}

function createDeck(randFn = defaultRandInt) {
  const deck = [];
  for (const s of SUITS) {
    for (const r of RANKS) deck.push({ r, s });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randFn(i + 1);
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

function rollSuperTimesPayMult(randFn = defaultRandInt) {
  if (randFn(1000) >= 85) return 1;
  let roll = randFn(100);
  for (const entry of STP_TABLE) {
    roll -= entry.weight;
    if (roll < 0) return entry.mult;
  }
  return 2;
}

function lookupPay(variant, handId, betCoins = 5) {
  const row = variant.paytable.find((r) => r.id === handId);
  if (!row) return { id: null, name: null, payCoins: 0, baseCoins: 0, uxMult: 1 };
  const idx = Math.max(0, Math.min(4, Math.floor(betCoins) - 1));
  return {
    id: row.id,
    name: row.name,
    payCoins: row.pays[idx],
    baseCoins: row.pays[0],
    uxMult: row.uxMult,
  };
}

function canFormStraightFromRanks(distinctNatRanks) {
  for (const win of STRAIGHT_WINDOWS) {
    let ok = true;
    for (const r of distinctNatRanks) {
      if (!win.includes(r)) { ok = false; break; }
    }
    if (ok) return true;
  }
  return false;
}

function isExactStraight(sortedStrs) {
  if (sortedStrs[0] === 2 && sortedStrs[1] === 3 && sortedStrs[2] === 4 && sortedStrs[3] === 5 && sortedStrs[4] === 14) {
    return true;
  }
  for (let i = 1; i < 5; i++) {
    if (sortedStrs[i] !== sortedStrs[i - 1] + 1) return false;
  }
  return true;
}

function evaluateDeucesWild(cards, variant, betCoins) {
  const wilds = [];
  const nats = [];
  for (const c of cards) {
    if (c.r === '2') wilds.push(c);
    else nats.push(c);
  }
  const wCount = wilds.length;
  const natCounts = new Map();
  const natSuits = new Set();
  for (const c of nats) {
    const str = rankStrength(c.r);
    natCounts.set(str, (natCounts.get(str) || 0) + 1);
    natSuits.add(c.s);
  }
  const distinctNatRanks = [...natCounts.keys()];
  const allDistinct = distinctNatRanks.length === nats.length;
  const maxNatCount = distinctNatRanks.length ? Math.max(...natCounts.values()) : 0;
  const sameSuit = natSuits.size <= 1;
  const allBroadway = distinctNatRanks.every((r) => BROADWAY_SET.has(r));

  if (wCount === 0 && sameSuit && allDistinct && allBroadway) return lookupPay(variant, 'royal', betCoins);
  if (wCount === 4) return lookupPay(variant, 'fourDeuces', betCoins);
  if (wCount >= 1 && sameSuit && allDistinct && allBroadway) return lookupPay(variant, 'wildRoyal', betCoins);
  if (maxNatCount + wCount >= 5) return lookupPay(variant, 'fiveKind', betCoins);
  if (sameSuit && allDistinct && canFormStraightFromRanks(distinctNatRanks)) return lookupPay(variant, 'strFlush', betCoins);
  if (maxNatCount + wCount >= 4) return lookupPay(variant, 'quads', betCoins);
  // Full house with wilds: 2 distinct natural ranks summing to 5-wCount with max <= 3
  if (distinctNatRanks.length === 2 && maxNatCount <= 3) return lookupPay(variant, 'fullHouse', betCoins);
  if (sameSuit) return lookupPay(variant, 'flush', betCoins);
  if (allDistinct && canFormStraightFromRanks(distinctNatRanks)) return lookupPay(variant, 'straight', betCoins);
  if (maxNatCount + wCount >= 3) return lookupPay(variant, 'trips', betCoins);
  return { id: null, name: null, payCoins: 0, baseCoins: 0, uxMult: 1 };
}

function evaluatePokerHand(cards, variantId = 'job', betCoins = 5) {
  const variant = getVariantById(variantId);
  if (!cards || cards.length !== 5) return { id: null, name: null, payCoins: 0, baseCoins: 0, uxMult: 1 };
  if (variant.wildRank === '2') return evaluateDeucesWild(cards, variant, betCoins);

  const counts = new Map();
  const suits = new Set();
  const strs = [];
  for (const c of cards) {
    const str = rankStrength(c.r);
    strs.push(str);
    counts.set(str, (counts.get(str) || 0) + 1);
    suits.add(c.s);
  }
  strs.sort((a, b) => a - b);
  const isFlush = suits.size === 1;
  const isDistinct = counts.size === 5;
  const isStraight = isDistinct && isExactStraight(strs);
  const isRoyal = isFlush && isStraight && strs[0] === 10 && strs[4] === 14;

  if (isRoyal) return lookupPay(variant, 'royal', betCoins);
  if (isFlush && isStraight) return lookupPay(variant, 'strFlush', betCoins);

  const entries = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  if (entries[0][1] === 4) {
    const qRank = entries[0][0];
    const kicker = entries[1][0];
    if (variant.id === 'ddb') {
      if (qRank === 14 && kicker >= 2 && kicker <= 4) return lookupPay(variant, 'quadAcesKicker', betCoins);
      if (qRank >= 2 && qRank <= 4 && (kicker === 14 || (kicker >= 2 && kicker <= 4))) return lookupPay(variant, 'quad234Kicker', betCoins);
      if (qRank === 14) return lookupPay(variant, 'quadAces', betCoins);
      if (qRank >= 2 && qRank <= 4) return lookupPay(variant, 'quad234', betCoins);
      return lookupPay(variant, 'quad5K', betCoins);
    }
    if (variant.id === 'bonus') {
      if (qRank === 14) return lookupPay(variant, 'quadAces', betCoins);
      if (qRank >= 2 && qRank <= 4) return lookupPay(variant, 'quad234', betCoins);
      return lookupPay(variant, 'quad5K', betCoins);
    }
    return lookupPay(variant, 'quads', betCoins);
  }
  if (entries[0][1] === 3 && entries[1][1] === 2) return lookupPay(variant, 'fullHouse', betCoins);
  if (isFlush) return lookupPay(variant, 'flush', betCoins);
  if (isStraight) return lookupPay(variant, 'straight', betCoins);
  if (entries[0][1] === 3) return lookupPay(variant, 'trips', betCoins);
  if (entries[0][1] === 2 && entries[1][1] === 2) return lookupPay(variant, 'twoPair', betCoins);
  if (entries[0][1] === 2 && entries[0][0] >= 11) return lookupPay(variant, 'job', betCoins);
  return { id: null, name: null, payCoins: 0, baseCoins: 0, uxMult: 1 };
}

function maskFromIndices(idxs) {
  const hold = [false, false, false, false, false];
  for (const i of idxs) hold[i] = true;
  return hold;
}

function findBestSubgroup(cards, predicate) {
  let best = [];
  const check = (indices) => {
    if (indices.length > best.length && predicate(indices)) best = indices.slice();
  };
  const suitMap = new Map();
  cards.forEach((c, i) => {
    if (!suitMap.has(c.s)) suitMap.set(c.s, []);
    suitMap.get(c.s).push(i);
  });
  for (const idxs of suitMap.values()) check(idxs);
  return best;
}

function findRoyalDraw(cards, targetLen, wildRank = null) {
  const suitMap = new Map();
  const wildIdxs = [];
  cards.forEach((c, i) => {
    if (wildRank && c.r === wildRank) {
      wildIdxs.push(i);
      return;
    }
    if (BROADWAY_SET.has(rankStrength(c.r))) {
      if (!suitMap.has(c.s)) suitMap.set(c.s, []);
      suitMap.get(c.s).push(i);
    }
  });
  let best = null;
  for (const list of suitMap.values()) {
    const uniq = [];
    const seen = new Set();
    for (const i of list) {
      const str = rankStrength(cards[i].r);
      if (!seen.has(str)) { seen.add(str); uniq.push(i); }
    }
    const combined = [...wildIdxs, ...uniq];
    if (combined.length >= targetLen && (!best || combined.length > best.length)) {
      best = combined;
    }
  }
  return best;
}

function findStraightFlushDraw(cards, targetLen, wildRank = null) {
  const wildIdxs = [];
  const bySuit = new Map();
  cards.forEach((c, i) => {
    if (wildRank && c.r === wildRank) { wildIdxs.push(i); return; }
    if (!bySuit.has(c.s)) bySuit.set(c.s, []);
    bySuit.get(c.s).push(i);
  });
  let best = null;
  for (const idxs of bySuit.values()) {
    for (const win of STRAIGHT_WINDOWS) {
      const matched = [];
      const seen = new Set();
      for (const i of idxs) {
        const str = rankStrength(cards[i].r);
        if (win.includes(str) && !seen.has(str)) {
          seen.add(str);
          matched.push(i);
        }
      }
      const combined = [...wildIdxs, ...matched];
      if (combined.length >= targetLen && (!best || combined.length > best.length)) {
        best = combined;
      }
    }
  }
  return best;
}

function findOutsideStraight4(cards) {
  const rankMap = new Map();
  cards.forEach((c, i) => {
    const str = rankStrength(c.r);
    if (!rankMap.has(str)) rankMap.set(str, i);
  });
  // Exclude A-high/A-low gutshots; true outside straights span exactly 4 consecutive ranks inside 2..13
  for (let low = 2; low <= 10; low++) {
    const idxs = [];
    for (let r = low; r < low + 4; r++) {
      if (rankMap.has(r)) idxs.push(rankMap.get(r));
    }
    if (idxs.length === 4) return idxs;
  }
  return null;
}

function drawPotentialScore(cards, variantId = 'job') {
  const variant = getVariantById(variantId);
  const wRank = variant.wildRank;
  let score = 0;
  if (findRoyalDraw(cards, 4, wRank)) score = Math.max(score, 900);
  if (findStraightFlushDraw(cards, 4, wRank)) score = Math.max(score, 700);
  const flush4 = findBestSubgroup(cards, (idxs) => idxs.length >= 4);
  if (flush4.length >= 4) score = Math.max(score, 400);

  const counts = new Map();
  for (const c of cards) {
    const str = rankStrength(c.r);
    counts.set(str, (counts.get(str) || 0) + 1);
  }
  let maxHigh = 0;
  for (const [str, cnt] of counts.entries()) {
    if (cnt >= 2) {
      if (HIGH_RANK_SET.has(str)) score = Math.max(score, 300 + str);
      else score = Math.max(score, 150 + str);
    }
    if (str > maxHigh) maxHigh = str;
  }
  if (findOutsideStraight4(cards)) score = Math.max(score, 220);
  if (findRoyalDraw(cards, 3, wRank)) score = Math.max(score, 200);
  return score + maxHigh * 0.5;
}

function pickDreamCard(fourCards, remainingDeck, variantId = 'job') {
  let bestScore = -1;
  let bestIdx = 0;
  let bestEval = null;
  const trial = [...fourCards, null];
  for (let i = 0; i < remainingDeck.length; i++) {
    trial[4] = remainingDeck[i];
    const ev = evaluatePokerHand(trial, variantId, 5);
    const sc = ev.payCoins * 1000 + drawPotentialScore(trial, variantId);
    if (sc > bestScore) {
      bestScore = sc;
      bestIdx = i;
      bestEval = ev;
    }
  }
  return {
    card: remainingDeck[bestIdx],
    indexInDeck: bestIdx,
    previewEval: bestEval,
  };
}

function getStandardOptimalHold(cards, allowHighCardPriority = true) {
  const rankMap = new Map();
  cards.forEach((c, i) => {
    const str = rankStrength(c.r);
    if (!rankMap.has(str)) rankMap.set(str, []);
    rankMap.get(str).push(i);
  });
  const byCount = [...rankMap.entries()].sort((a, b) => b[1].length - a[1].length || b[0] - a[0]);
  const ev = evaluatePokerHand(cards, 'job', 5);

  if (ev.id === 'royal' || ev.id === 'strFlush' || ev.id === 'quads' || ev.id === 'fullHouse') {
    return { hold: [true, true, true, true, true], reason: `Made ${ev.name}` };
  }
  const r4 = findRoyalDraw(cards, 4, null);
  if (r4) return { hold: maskFromIndices(r4), reason: '4 to a Royal Flush' };

  if (ev.id === 'flush' || ev.id === 'straight') {
    return { hold: [true, true, true, true, true], reason: `Made ${ev.name}` };
  }
  if (byCount[0][1].length === 3) {
    return { hold: maskFromIndices(byCount[0][1]), reason: 'Three of a Kind' };
  }
  const sf4 = findStraightFlushDraw(cards, 4, null);
  if (sf4) return { hold: maskFromIndices(sf4), reason: '4 to a Straight Flush' };

  if (byCount[0][1].length === 2 && byCount[1] && byCount[1][1].length === 2) {
    return { hold: maskFromIndices([...byCount[0][1], ...byCount[1][1]]), reason: 'Two Pair' };
  }
  if (allowHighCardPriority && byCount[0][1].length === 2 && HIGH_RANK_SET.has(byCount[0][0])) {
    return { hold: maskFromIndices(byCount[0][1]), reason: 'High Pair (Jacks+)' };
  }
  const r3 = findRoyalDraw(cards, 3, null);
  if (r3) return { hold: maskFromIndices(r3), reason: '3 to a Royal Flush' };

  const fl4 = findBestSubgroup(cards, (idxs) => idxs.length === 4);
  if (fl4.length === 4) return { hold: maskFromIndices(fl4), reason: '4 to a Flush' };

  if (byCount[0][1].length === 2) {
    return { hold: maskFromIndices(byCount[0][1]), reason: 'Low Pair' };
  }
  const os4 = findOutsideStraight4(cards);
  if (os4) return { hold: maskFromIndices(os4), reason: '4 to an Outside Straight' };

  if (allowHighCardPriority) {
    const highBySuit = new Map();
    cards.forEach((c, i) => {
      if (HIGH_RANK_SET.has(rankStrength(c.r))) {
        if (!highBySuit.has(c.s)) highBySuit.set(c.s, []);
        highBySuit.get(c.s).push(i);
      }
    });
    for (const idxs of highBySuit.values()) {
      if (idxs.length >= 2) return { hold: maskFromIndices(idxs), reason: 'Suited High Cards' };
    }
  }
  const sf3 = findStraightFlushDraw(cards, 3, null);
  if (sf3) return { hold: maskFromIndices(sf3), reason: '3 to a Straight Flush' };

  if (allowHighCardPriority) {
    const highs = [];
    cards.forEach((c, i) => {
      const str = rankStrength(c.r);
      if (HIGH_RANK_SET.has(str)) highs.push({ i, str });
    });
    highs.sort((a, b) => a.str - b.str);
    if (highs.length >= 2) {
      return { hold: maskFromIndices(highs.slice(0, highs.length >= 3 && highs[0].str === 11 && highs[2].str === 13 ? 3 : 2).map((h) => h.i)), reason: 'Unsuited High Cards' };
    }
    if (highs.length === 1) {
      return { hold: maskFromIndices([highs[0].i]), reason: `High Card (${cards[highs[0].i].r})` };
    }
  }
  return { hold: [false, false, false, false, false], reason: 'Draw 5 New Cards' };
}

function getOptimalHoldMask(cards, variantId = 'job') {
  if (!cards || cards.length !== 5) return { hold: [false, false, false, false, false], reason: '' };
  const variant = getVariantById(variantId);
  if (variant.wildRank !== '2') return getStandardOptimalHold(cards, true);

  const wildIdxs = [];
  const natByRank = new Map();
  cards.forEach((c, i) => {
    if (c.r === '2') wildIdxs.push(i);
    else {
      const str = rankStrength(c.r);
      if (!natByRank.has(str)) natByRank.set(str, []);
      natByRank.get(str).push(i);
    }
  });
  const wCount = wildIdxs.length;
  if (wCount === 0) return getStandardOptimalHold(cards, false);

  const ev = evaluatePokerHand(cards, 'deuces', 5);
  if (wCount >= 4) return { hold: maskFromIndices(wildIdxs), reason: 'Four Deuces!' };

  if (wCount === 3) {
    if (ev.id === 'wildRoyal' || ev.id === 'fiveKind') {
      return { hold: [true, true, true, true, true], reason: `Made ${ev.name}` };
    }
    return { hold: maskFromIndices(wildIdxs), reason: '3 Deuces Wild' };
  }

  if (wCount === 2) {
    if (ev.id === 'wildRoyal' || ev.id === 'fiveKind' || ev.id === 'strFlush' || ev.id === 'quads') {
      return { hold: [true, true, true, true, true], reason: `Made ${ev.name}` };
    }
    const r4 = findRoyalDraw(cards, 4, '2');
    if (r4) return { hold: maskFromIndices(r4), reason: '4 to a Wild Royal' };
    return { hold: maskFromIndices(wildIdxs), reason: '2 Deuces Wild' };
  }

  // Exactly 1 Deuce
  if (ev.id === 'wildRoyal' || ev.id === 'fiveKind' || ev.id === 'strFlush' || ev.id === 'quads' || ev.id === 'fullHouse') {
    return { hold: [true, true, true, true, true], reason: `Made ${ev.name}` };
  }
  const r4 = findRoyalDraw(cards, 4, '2');
  if (r4) return { hold: maskFromIndices(r4), reason: '4 to a Wild Royal' };
  const sf4 = findStraightFlushDraw(cards, 4, '2');
  if (sf4) return { hold: maskFromIndices(sf4), reason: '4 to a Straight Flush' };

  const natEntries = [...natByRank.entries()].sort((a, b) => b[1].length - a[1].length || b[0] - a[0]);
  if (natEntries[0] && natEntries[0][1].length >= 2) {
    return { hold: maskFromIndices([...wildIdxs, ...natEntries[0][1]]), reason: 'Wild Three of a Kind' };
  }
  if (ev.id === 'flush' || ev.id === 'straight') {
    return { hold: [true, true, true, true, true], reason: `Made ${ev.name}` };
  }
  const r3 = findRoyalDraw(cards, 3, '2');
  if (r3) return { hold: maskFromIndices(r3), reason: '3 to a Wild Royal' };
  return { hold: maskFromIndices(wildIdxs), reason: 'Hold Wild Deuce' };
}

function shuffleCopy(arr, randFn) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randFn(i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function resolveMultiHandDraw(initialCards, holdMask, baseDeckRemaining, opts = {}) {
  const playCount = Math.max(1, Number(opts.playCount) || 1);
  const variantId = opts.variantId || 'job';
  const denom = Math.max(1, Number(opts.denom) || 1);
  const activeMults = Array.isArray(opts.activeMults) ? opts.activeMults : [];
  const stpMult = Math.max(1, Number(opts.stpMult) || 1);
  const vipProfitMult = Math.max(1, Number(opts.vipProfitMult) || 1);
  const modeId = opts.modeId || 'classic';
  const randFn = typeof opts.randFn === 'function' ? opts.randFn : defaultRandInt;
  const usesUx = modeId === 'ultimatex' || modeId === 'uxDreamGold';

  const hands = [];
  const nextUxMults = Array.from({ length: 10 }, (_, idx) => Math.max(1, Number(activeMults[idx]) || 1));
  let totalPayout = 0;
  let winCount = 0;
  let bestHand = null;
  let isRoyal = false;
  let isQuadOrBetter = false;

  for (let i = 0; i < playCount; i++) {
    const handDeck = shuffleCopy(baseDeckRemaining, randFn);
    let cursor = 0;
    const cards = new Array(5);
    for (let s = 0; s < 5; s++) {
      cards[s] = holdMask[s] ? initialCards[s] : handDeck[cursor++];
    }
    const ev = evaluatePokerHand(cards, variantId, 5);
    const appliedMult = modeId === 'stp'
      ? stpMult
      : usesUx
        ? Math.max(1, Number(activeMults[i]) || 1)
        : 1;
    const rawWin = ev.payCoins * denom * appliedMult;
    const payout = rawWin > 0 ? Math.round(rawWin * vipProfitMult) : 0;
    const earnedUxMult = usesUx ? (ev.payCoins > 0 ? ev.uxMult : 1) : 1;
    nextUxMults[i] = earnedUxMult;

    if (payout > 0) {
      totalPayout += payout;
      winCount++;
      if (!bestHand || ev.payCoins > bestHand.payCoins) bestHand = { ...ev, payout, appliedMult };
      if (ev.id === 'royal' || ev.id === 'wildRoyal') isRoyal = true;
      if (ev.id && (ev.id.startsWith('quad') || ev.id === 'fourDeuces' || ev.id === 'fiveKind' || ev.id === 'strFlush' || ev.id === 'wildRoyal' || ev.id === 'royal')) {
        isQuadOrBetter = true;
      }
    }

    hands.push({
      index: i,
      cards,
      eval: ev,
      appliedMult,
      payout,
      earnedUxMult,
    });
  }

  return {
    hands,
    totalPayout,
    winCount,
    bestHand,
    nextUxMults,
    isRoyal,
    isQuadOrBetter,
  };
}

function resolveDoubleUpPick(dealerCard, pickCard, currentWin) {
  const d = rankStrength(dealerCard?.r);
  const p = rankStrength(pickCard?.r);
  if (p > d) return { outcome: 'win', nextWin: Math.round(currentWin * 2) };
  if (p === d) return { outcome: 'push', nextWin: Math.round(currentWin) };
  return { outcome: 'lose', nextWin: 0 };
}

const api = {
  VP_VARIANTS,
  VP_PLAY_COUNTS,
  VP_MODES,
  BASE_VP_DENOMS,
  STP_TABLE,
  getVariantById,
  getModeById,
  getPlayCountByNum,
  getVpDenoms,
  getVpDealBet,
  rankStrength,
  createDeck,
  rollSuperTimesPayMult,
  evaluatePokerHand,
  pickDreamCard,
  getOptimalHoldMask,
  resolveMultiHandDraw,
  resolveDoubleUpPick,
  renderCardSVG,
};

export const SolisVideoPoker = api;

export {
  VP_VARIANTS,
  VP_PLAY_COUNTS,
  VP_MODES,
  BASE_VP_DENOMS,
  STP_TABLE,
  getVariantById,
  getModeById,
  getPlayCountByNum,
  getVpDenoms,
  getVpDealBet,
  rankStrength,
  createDeck,
  rollSuperTimesPayMult,
  evaluatePokerHand,
  pickDreamCard,
  getOptimalHoldMask,
  resolveMultiHandDraw,
  resolveDoubleUpPick,
};
