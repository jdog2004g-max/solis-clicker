/* =========================================================================
   SOLIS CLICKER — X. GRAND VIP BLACKJACK ENGINE (blackjack.js)
   Authentic 6-Deck Vegas S17 Blackjack · Web Crypto CSPRNG Shoe
   Perfect Pairs & 21+3 Side Bets · Hot-Shoe Streak · 5 VIP Tables
   Zero <filter> tags in all SVG card faces & backs (iOS Safari GPU safe)
   ========================================================================= */
import { csprngInt } from '../math/index.js';

const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUIT_GLYPH = { S: '♠', H: '♥', D: '♦', C: '♣' };
const SUIT_COLOR = { S: '#0f172a', H: '#dc2626', D: '#dc2626', C: '#0f172a' };

const STREAK_MULTS = [1.0, 1.15, 1.35, 1.60, 2.00, 2.50];
const WELCOME_COMP_CHIPS = 500;
const EMERGENCY_REBUY_CHIPS = 100;
const SHOE_DECKS = 6;
const SHOE_CUT_REMAINING = 78; // 75% penetration on 312 cards

const VIP_TABLES = [
  { id: 'downtown',   roman: 'I',   name: 'Downtown Lounge',        short: 'Downtown',    min: 5,     max: 250,     unlockCost: 0,       accent: '#34d399', desc: 'Classic emerald felt tables with low minimums and warm Vegas lights.' },
  { id: 'strip',      roman: 'II',  name: 'Vegas Strip Floor',      short: 'Vegas Strip', min: 25,    max: 2500,    unlockCost: 2500,    accent: '#60a5fa', desc: 'Center-floor Strip action with 10× higher high-limit ceilings.' },
  { id: 'bellagio',   roman: 'III', name: 'Bellagio High-Limit',    short: 'Bellagio',    min: 250,   max: 25000,   unlockCost: 25000,   accent: '#a78bfa', desc: 'Velvet rope high-limit room built for serious chip stacks.' },
  { id: 'montecarlo', roman: 'IV',  name: 'Monte Carlo Salon Privé',short: 'Monte Carlo', min: 2500,  max: 250000,  unlockCost: 250000,  accent: '#fbbf24', desc: 'European grand salon with brushed-gold rails and huge bets.' },
  { id: 'whale',      roman: 'V',   name: 'Whale Private Penthouse',short: 'Whale Salon', min: 25000, max: 5000000, unlockCost: 2500000, accent: '#f472b6', desc: 'Private sky-suite salon where legends Break the Bank.' },
];

const FELT_THEMES = [
  { id: 'emerald',  name: 'Emerald Classic', cost: 0,       swatch: '#0d5b3e', border: '#d9b14c' },
  { id: 'crimson',  name: 'Monte Crimson',   cost: 5000,    swatch: '#6b1626', border: '#f0c869' },
  { id: 'midnight', name: 'Sapphire Night',  cost: 40000,   swatch: '#0e2d5c', border: '#7dd3fc' },
  { id: 'obsidian', name: 'Obsidian Gold',   cost: 350000,  swatch: '#181c26', border: '#ffe484' },
  { id: 'royal',    name: 'Imperial Violet', cost: 2000000, swatch: '#35165c', border: '#e9d5ff' },
  { id: 'noir',     name: 'Obsidian Noir',   cost: 0,       clubTier: 'noir', swatch: '#090a0d', border: '#f5d061' },
];

const CARD_BACKS = [
  { id: 'navy',    name: 'Solis Navy',      cost: 0 },
  { id: 'crimson', name: 'Velvet Ruby',     cost: 3500 },
  { id: 'deco',    name: 'Gilded Deco',     cost: 30000 },
  { id: 'quantum', name: 'Quantum Circuit', cost: 250000 },
  { id: 'diamond', name: 'Diamond Crown',   cost: 1500000 },
  { id: 'noir',    name: 'Obsidian Noir',   cost: 0, clubTier: 'noir' },
];

const VIP_PERKS = [
  { id: 'natural2to1',  name: 'Royal 2:1 Blackjack',    cost: 1, max: 1, desc: 'Natural 2-card Blackjack pays 2:1 instead of 3:2.' },
  { id: 'freeDouble',   name: 'Free Double 9–11',       cost: 1, max: 1, desc: 'Doubling on an initial total of 9, 10, or 11 costs 0 extra chips while still doubling your payout!' },
  { id: 'streakShield', name: 'Velvet Streak Shield',   cost: 1, max: 1, desc: 'Absorbs 1 losing round per shoe without resetting your Hot-Shoe Win Streak.' },
  { id: 'sideBetVip',   name: 'High-Limit Side Bets',   cost: 1, max: 2, desc: 'Raises Perfect Pairs & 21+3 caps (50% / 100% of table max) and boosts side-bet payouts (+25% / +50%).' },
  { id: 'splitMastery', name: 'Split & DAS Mastery',    cost: 2, max: 1, desc: 'Allows Double After Split (DAS) and splitting up to 3 simultaneous hands.' },
  { id: 'goldenComp',   name: 'Imperial Slot Synergy',  cost: 2, max: 3, desc: '+30% All-Era Slot Multiplier & -8% Era Mastery credit goal per rank.' },
];

const RESORT_WINGS = [
  { id: 'skyLounge',      name: 'Solis Sky Lounge',          baseCost: 10000,     growth: 3.2, max: 5, chipsPerSec: 15,     slotPayPct: 10, desc: '+15 VIP Chips/s (×2 per Bank Break) & +10% All-Era Slot Payout per level.' },
  { id: 'highLimitVault', name: 'High-Limit Reserve Vault',  baseCost: 150000,    growth: 3.2, max: 5, chipsPerSec: 120,    popPct: 6,      desc: '+120 VIP Chips/s & +6% All-Era Bonus/Vessel Pop odds per level.' },
  { id: 'privateJet',     name: 'VIP Private Jet Terminal',  baseCost: 2500000,   growth: 3.2, max: 5, chipsPerSec: 1500,   masteryReducePct: 6, desc: '+1.5K VIP Chips/s & -6% Era Mastery credit threshold per level.' },
  { id: 'grandTheater',   name: 'Colosseum Grand Theater',   baseCost: 40000000,  growth: 3.2, max: 5, chipsPerSec: 18000,  slotPayPct: 15, masteryChipPct: 10, desc: '+18K VIP Chips/s, +15% All-Era Slot Payout & +10% Mastery Chips per level.' },
  { id: 'solisPenthouse', name: 'Solis Tower Penthouse',     baseCost: 500000000, growth: 3.2, max: 5, chipsPerSec: 220000, slotPayPct: 25, bjProfitPct: 10, desc: '+220K VIP Chips/s, +25% All-Era Slot Payout & +10% Blackjack Win Profit per level.' },
];

function getResortWingCost(wing, level = 0) {
  return Math.round(wing.baseCost * Math.pow(wing.growth || 3.2, Math.max(0, level)));
}

function getResortPassiveChipsPerSec(bj) {
  if (!bj || !bj.unlocked) return 0;
  let base = 0;
  for (const w of RESORT_WINGS) {
    base += (bj.resort?.[w.id] || 0) * w.chipsPerSec;
  }
  return base * Math.pow(2, Math.min(20, bj.bankBreaks || 0));
}

function getSideBetCapRatio(perks) {
  const lv = perks?.sideBetVip || 0;
  return lv >= 2 ? 1.0 : lv >= 1 ? 0.5 : 0.25;
}

function getSideBetPayoutMult(perks) {
  return 1 + (perks?.sideBetVip || 0) * 0.25;
}

function canFreeDoubleHand(cards, perks) {
  return Boolean((perks?.freeDouble || 0) >= 1 && cards && cards.length === 2 && [9, 10, 11].includes(evaluateHand(cards).total));
}

function getVipCrossEraBonuses(bj) {
  if (!bj || !bj.unlocked) {
    return { slotPayMult: 1, popScale: 1, masteryThreshMult: 1, masteryChipMult: 1, bjProfitMult: 1, totalWings: 0, totalPerks: 0, passiveChipsPerSec: 0 };
  }
  const bb = Math.max(0, Number(bj.bankBreaks) || 0);
  const perks = bj.perks || {};
  const resort = bj.resort || {};

  let totalSlotPayPct = bb * 20 + (perks.goldenComp || 0) * 30;
  let totalPopPct = bb * 5;
  let totalMasteryReducePct = (perks.goldenComp || 0) * 8;
  let totalMasteryChipPct = 0;
  let totalBjProfitPct = 0;
  let totalWings = 0;
  let totalPerks = 0;

  for (const p of VIP_PERKS) totalPerks += Math.max(0, Number(perks[p.id]) || 0);
  for (const w of RESORT_WINGS) {
    const lv = Math.max(0, Number(resort[w.id]) || 0);
    totalWings += lv;
    if (w.slotPayPct) totalSlotPayPct += lv * w.slotPayPct;
    if (w.popPct) totalPopPct += lv * w.popPct;
    if (w.masteryReducePct) totalMasteryReducePct += lv * w.masteryReducePct;
    if (w.masteryChipPct) totalMasteryChipPct += lv * w.masteryChipPct;
    if (w.bjProfitPct) totalBjProfitPct += lv * w.bjProfitPct;
  }

  return {
    slotPayMult: 1 + totalSlotPayPct / 100,
    popScale: 1 + totalPopPct / 100,
    masteryThreshMult: Math.max(0.40, 1 - totalMasteryReducePct / 100),
    masteryChipMult: 1 + totalMasteryChipPct / 100,
    bjProfitMult: 1 + totalBjProfitPct / 100,
    totalWings,
    totalPerks,
    passiveChipsPerSec: getResortPassiveChipsPerSec(bj),
  };
}

function defaultRandInt(n) {
  if (typeof csprngInt === 'function') {
    return csprngInt(n);
  }
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return buf[0] % n;
  }
  return Math.floor(Math.random() * n);
}

function getTableById(tableId) {
  return VIP_TABLES.find((t) => t.id === tableId) || VIP_TABLES[0];
}

function getTableLimits(tableId, bankBreaks = 0) {
  const t = getTableById(tableId);
  const b = Math.max(0, Math.min(20, Number(bankBreaks) || 0));
  const min = Math.round(t.min * Math.pow(2, b));
  const max = Math.round(t.max * Math.pow(5, b));
  return { min, max, table: t };
}

function getBankBreakTarget(bankBreaks = 0) {
  const b = Math.max(0, Number(bankBreaks) || 0);
  return 25000000 * Math.pow(10, b);
}

function getMasteryLevelReward(masteryLv) {
  const m = Math.max(0, Math.floor(Number(masteryLv) || 0));
  return 50 * m;
}

function getMasteryChipsCumulative(masteryLv) {
  const m = Math.max(0, Math.floor(Number(masteryLv) || 0));
  return m <= 0 ? 0 : (50 * m * (m + 1)) / 2;
}

function getChipDenomsForTable(minBet, maxBet) {
  const candidates = [
    1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000,
    25000, 50000, 100000, 250000, 500000, 1000000, 2500000, 5000000,
  ];
  const inRange = candidates.filter((v) => v >= minBet && v <= maxBet);
  if (inRange.length <= 5) {
    return inRange.length ? inRange : [minBet];
  }
  const idxs = [
    0,
    Math.floor((inRange.length - 1) * 0.25),
    Math.floor((inRange.length - 1) * 0.50),
    Math.floor((inRange.length - 1) * 0.75),
    inRange.length - 1,
  ];
  return [...new Set(idxs.map((i) => inRange[i]))];
}

function cardRankIndex(rank) {
  return RANKS.indexOf(rank); // 0=A, 1=2, ..., 9=10, 10=J, 11=Q, 12=K
}

function cardValue(card) {
  if (!card) return 0;
  if (card.r === 'A') return 11;
  if (card.r === 'J' || card.r === 'Q' || card.r === 'K') return 10;
  return Number(card.r) || 0;
}

function isRedSuit(suit) {
  return suit === 'H' || suit === 'D';
}

function createShoe(decks = SHOE_DECKS, randFn = defaultRandInt) {
  const shoe = [];
  for (let d = 0; d < decks; d++) {
    for (const s of SUITS) {
      for (const r of RANKS) shoe.push({ r, s });
    }
  }
  // Unbiased Fisher-Yates shuffle
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = randFn(i + 1);
    const tmp = shoe[i];
    shoe[i] = shoe[j];
    shoe[j] = tmp;
  }
  return shoe;
}

function needsReshuffle(shoe, cutRemaining = SHOE_CUT_REMAINING) {
  return !shoe || shoe.length <= cutRemaining;
}

function drawCard(shoe, randFn = defaultRandInt) {
  if (!shoe || shoe.length === 0) {
    const fresh = createShoe(SHOE_DECKS, randFn);
    return fresh.pop();
  }
  return shoe.pop();
}

function evaluateHand(cards) {
  let total = 0;
  let aces = 0;
  for (const c of (cards || [])) {
    total += cardValue(c);
    if (c.r === 'A') aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  const soft = aces > 0 && total <= 21;
  const isBust = total > 21;
  const isNaturalBj = (cards && cards.length === 2 && total === 21);
  let label = String(total);
  if (isBust) label = `BUST (${total})`;
  else if (isNaturalBj) label = 'BJ!';
  else if (soft && total < 21) label = `${total - 10}/${total}`;
  return { total, soft, isNaturalBj, isBust, label };
}

function canSplitHand(cards, handCount, maxHands = 2) {
  if (!cards || cards.length !== 2 || handCount >= maxHands) return false;
  return cardValue(cards[0]) === cardValue(cards[1]);
}

function evaluatePerfectPairs(c1, c2) {
  if (!c1 || !c2 || c1.r !== c2.r) return { name: null, mult: 0 };
  if (c1.s === c2.s) return { name: 'Perfect Pair', mult: 25 };
  if (isRedSuit(c1.s) === isRedSuit(c2.s)) return { name: 'Colored Pair', mult: 10 };
  return { name: 'Mixed Pair', mult: 5 };
}

function evaluate21Plus3(p1, p2, dealerUp) {
  if (!p1 || !p2 || !dealerUp) return { name: null, mult: 0 };
  const cards = [p1, p2, dealerUp];
  const sameSuit = cards[0].s === cards[1].s && cards[1].s === cards[2].s;
  const sameRank = cards[0].r === cards[1].r && cards[1].r === cards[2].r;
  if (sameRank && sameSuit) return { name: 'Suited Trips', mult: 100 };

  const idxs = cards.map((c) => cardRankIndex(c.r)).sort((a, b) => a - b);
  const isLowStraight = idxs[0] === 0 && idxs[1] === 1 && idxs[2] === 2;      // A-2-3
  const isHighStraight = idxs[0] === 0 && idxs[1] === 11 && idxs[2] === 12;   // Q-K-A
  const isStdStraight = (idxs[1] === idxs[0] + 1) && (idxs[2] === idxs[1] + 1);
  const isStraight = isLowStraight || isHighStraight || isStdStraight;

  if (isStraight && sameSuit) return { name: 'Straight Flush', mult: 40 };
  if (sameRank) return { name: 'Three of a Kind', mult: 30 };
  if (isStraight) return { name: 'Straight', mult: 10 };
  if (sameSuit) return { name: 'Flush', mult: 5 };
  return { name: null, mult: 0 };
}

function getStreakMult(streak) {
  const s = Math.max(0, Math.floor(Number(streak) || 0));
  return STREAK_MULTS[Math.min(STREAK_MULTS.length - 1, s)];
}

/**
 * Resolves all player hands against the dealer hand using authentic Vegas S17 rules:
 * - Natural 2-card 21 on an UNSPLIT hand pays 3:2.
 * - Standard win pays 1:1.
 * - Hot-Shoe streak multiplier scales net win PROFIT on winning rounds.
 * - Push returns original bet.
 * - Surrender already refunded 50% when invoked (hand.surrendered === true).
 * - Insurance (optional, when dealer shows Ace) pays 2:1 if dealer has natural BJ (3:1 total returned).
 */
function resolveRoundPayouts(hands, dealerCards, streakBefore = 0, insuranceBet = 0, opts = {}) {
  const naturalBjMult = opts.naturalBjMult || 1.5;
  const bjProfitMult = opts.bjProfitMult || 1.0;
  const dEval = evaluateHand(dealerCards);
  const dBj = dEval.isNaturalBj;
  const streakMult = getStreakMult(streakBefore);

  let totalReturned = 0;
  let totalWagered = 0;
  let insuranceReturned = 0;
  let winHands = 0;
  let lossHands = 0;
  let pushHands = 0;
  let naturalBjCount = 0;
  const results = [];

  if (insuranceBet > 0) {
    totalWagered += insuranceBet;
    if (dBj) {
      insuranceReturned = insuranceBet * 3; // bet back + 2:1 win
      totalReturned += insuranceReturned;
    }
  }

  for (const h of hands) {
    const bet = h.bet || 0;
    const effectiveBet = h.freeDoubled ? bet + (h.freeDoubleBonus || 0) : bet;
    totalWagered += bet;
    if (h.surrendered) {
      const refund = bet * 0.5;
      totalReturned += refund;
      lossHands++;
      results.push({ outcome: 'SURRENDER', label: 'SURRENDER', payout: refund, net: -refund });
      continue;
    }
    const pEval = evaluateHand(h.cards);
    const isNatural = !h.fromSplit && pEval.isNaturalBj;

    if (pEval.isBust) {
      lossHands++;
      results.push({ outcome: 'BUST', label: 'BUST', payout: 0, net: -bet });
    } else if (dBj && isNatural) {
      pushHands++;
      totalReturned += bet;
      results.push({ outcome: 'PUSH', label: 'PUSH', payout: bet, net: 0 });
    } else if (dBj) {
      lossHands++;
      results.push({ outcome: 'LOSE', label: 'DEALER BJ', payout: 0, net: -bet });
    } else if (isNatural) {
      naturalBjCount++;
      winHands++;
      const profit = effectiveBet * naturalBjMult * streakMult * bjProfitMult;
      const payout = bet + profit;
      totalReturned += payout;
      const ratioLbl = naturalBjMult >= 2 ? '2:1' : '3:2';
      results.push({ outcome: 'BJ', label: streakMult > 1 ? `BLACKJACK! ${streakMult.toFixed(2)}×` : `BLACKJACK! ${ratioLbl}`, payout, net: profit });
    } else if (dEval.isBust || pEval.total > dEval.total) {
      winHands++;
      const profit = effectiveBet * streakMult * bjProfitMult;
      const payout = bet + profit;
      totalReturned += payout;
      results.push({ outcome: 'WIN', label: streakMult > 1 ? `WIN ${streakMult.toFixed(2)}×` : 'WIN', payout, net: profit });
    } else if (pEval.total === dEval.total) {
      pushHands++;
      totalReturned += bet;
      results.push({ outcome: 'PUSH', label: 'PUSH', payout: bet, net: 0 });
    } else {
      lossHands++;
      results.push({ outcome: 'LOSE', label: 'LOSE', payout: 0, net: -bet });
    }
  }

  const net = totalReturned - totalWagered;
  let nextStreak = streakBefore;
  let shieldUsed = false;
  if (winHands > 0 && net > 0) nextStreak = Math.min(STREAK_MULTS.length - 1, streakBefore + 1);
  else if (lossHands > 0 && net < 0) {
    if (streakBefore > 0 && opts.streakShieldActive) {
      nextStreak = streakBefore;
      shieldUsed = true;
    } else {
      nextStreak = 0;
    }
  }

  return {
    dealerEval: dEval,
    streakMultUsed: streakMult,
    nextStreak,
    shieldUsed,
    totalWagered,
    totalReturned,
    insuranceReturned,
    net,
    winHands,
    lossHands,
    pushHands,
    naturalBjCount,
    results,
  };
}

/* =========================================================================
   <filter>-FREE CRISP SVG PLAYING CARD & LUXURY CARD BACK RENDERERS
   ========================================================================= */
function renderCardBackSVG(backId = 'navy') {
  if (backId === 'noir') {
    return `<svg class="bj-card-svg" viewBox="0 0 100 140" aria-hidden="true">
      <rect x="2" y="2" width="96" height="136" rx="10" fill="#090a0d" stroke="#f5d061" stroke-width="2.4"/>
      <rect x="8" y="8" width="84" height="124" rx="7" fill="#12141b" stroke="#d4af37" stroke-width="1.5"/>
      <polygon points="50,24 78,70 50,116 22,70" fill="#090a0d" stroke="#f5d061" stroke-width="2"/>
      <polygon points="50,38 66,70 50,102 34,70" fill="#1f1a0d" stroke="#fde68a" stroke-width="1.2"/>
      <circle cx="50" cy="70" r="8" fill="#f5d061"/>
    </svg>`;
  }
  if (backId === 'crimson') {
    return `<svg class="bj-card-svg" viewBox="0 0 100 140" aria-hidden="true">
      <rect x="2" y="2" width="96" height="136" rx="10" fill="#fffaf0" stroke="#991b1b" stroke-width="2"/>
      <rect x="8" y="8" width="84" height="124" rx="7" fill="#7f1d1d" stroke="#f59e0b" stroke-width="2"/>
      <rect x="14" y="14" width="72" height="112" rx="4" fill="none" stroke="#fde68a" stroke-width="1.2" stroke-dasharray="4 3"/>
      <polygon points="50,32 72,70 50,108 28,70" fill="#450a0a" stroke="#fbbf24" stroke-width="2.2"/>
      <circle cx="50" cy="70" r="10" fill="#fbbf24"/>
      <circle cx="50" cy="70" r="5" fill="#7f1d1d"/>
    </svg>`;
  }
  if (backId === 'deco') {
    return `<svg class="bj-card-svg" viewBox="0 0 100 140" aria-hidden="true">
      <rect x="2" y="2" width="96" height="136" rx="10" fill="#fffdf5" stroke="#b45309" stroke-width="2"/>
      <rect x="8" y="8" width="84" height="124" rx="7" fill="#1c1917" stroke="#facc15" stroke-width="2.2"/>
      <g stroke="#eab308" stroke-width="1.5" opacity="0.85">
        <line x1="12" y1="70" x2="88" y2="70"/><line x1="50" y1="12" x2="50" y2="128"/>
        <polygon points="50,18 82,70 50,122 18,70" fill="none"/>
        <polygon points="50,34 68,70 50,106 32,70" fill="#292524"/>
      </g>
      <circle cx="50" cy="70" r="11" fill="#facc15" stroke="#78350f" stroke-width="1.5"/>
    </svg>`;
  }
  if (backId === 'quantum') {
    return `<svg class="bj-card-svg" viewBox="0 0 100 140" aria-hidden="true">
      <rect x="2" y="2" width="96" height="136" rx="10" fill="#0f172a" stroke="#38bdf8" stroke-width="2"/>
      <rect x="8" y="8" width="84" height="124" rx="7" fill="#1e1b4b" stroke="#a78bfa" stroke-width="1.8"/>
      <g stroke="#38bdf8" stroke-width="1.6" fill="none">
        <rect x="18" y="22" width="64" height="96" rx="6" opacity="0.7"/>
        <polyline points="18,48 36,48 46,58 54,58 64,48 82,48"/>
        <polyline points="18,92 36,92 46,82 54,82 64,92 82,92"/>
      </g>
      <polygon points="50,48 66,70 50,92 34,70" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2"/>
      <circle cx="50" cy="70" r="6" fill="#0f172a"/>
    </svg>`;
  }
  if (backId === 'diamond') {
    return `<svg class="bj-card-svg" viewBox="0 0 100 140" aria-hidden="true">
      <rect x="2" y="2" width="96" height="136" rx="10" fill="#18181b" stroke="#fde047" stroke-width="2.4"/>
      <rect x="8" y="8" width="84" height="124" rx="7" fill="#09090b" stroke="#e4e4e7" stroke-width="1.6"/>
      <polygon points="50,24 76,58 50,116 24,58" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
      <polygon points="50,36 66,60 50,102 34,60" fill="#e0f2fe" opacity="0.22"/>
      <polygon points="38,52 44,44 50,50 56,44 62,52 60,60 40,60" fill="#fde047" stroke="#78350f" stroke-width="1.4"/>
    </svg>`;
  }
  // Default: Solis Navy
  return `<svg class="bj-card-svg" viewBox="0 0 100 140" aria-hidden="true">
    <rect x="2" y="2" width="96" height="136" rx="10" fill="#f8fafc" stroke="#1e3a8a" stroke-width="2"/>
    <rect x="8" y="8" width="84" height="124" rx="7" fill="#10254a" stroke="#d9b14c" stroke-width="2"/>
    <rect x="14" y="14" width="72" height="112" rx="4" fill="none" stroke="#60a5fa" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.8"/>
    <circle cx="50" cy="70" r="20" fill="#17386b" stroke="#f6d378" stroke-width="2.2"/>
    <circle cx="50" cy="70" r="9" fill="#f6d378"/>
    <circle cx="50" cy="70" r="4" fill="#10254a"/>
  </svg>`;
}

function renderCardSVG(card, faceDown = false, backId = 'navy') {
  if (faceDown || !card) return renderCardBackSVG(backId);
  const glyph = SUIT_GLYPH[card.s] || '♠';
  const col = SUIT_COLOR[card.s] || '#0f172a';
  const isCourt = card.r === 'J' || card.r === 'Q' || card.r === 'K';
  const isAce = card.r === 'A';
  const center = isAce
    ? `<text x="50" y="84" text-anchor="middle" fill="${col}" font-family="Georgia,serif" font-size="50" font-weight="800">${glyph}</text>`
    : isCourt
      ? `<rect x="23" y="34" width="54" height="72" rx="6" fill="#f8fafc" stroke="${col}" stroke-width="2"/>
         <rect x="27" y="38" width="46" height="64" rx="4" fill="none" stroke="#d9b14c" stroke-width="1.4"/>
         <text x="50" y="75" text-anchor="middle" fill="${col}" font-family="Georgia,serif" font-size="30" font-weight="900">${card.r}</text>
         <text x="50" y="96" text-anchor="middle" fill="${col}" font-family="Georgia,serif" font-size="18">${glyph}</text>`
      : `<text x="50" y="81" text-anchor="middle" fill="${col}" font-family="Georgia,serif" font-size="40" font-weight="800">${glyph}</text>`;
  const rFont = card.r === '10' ? 17 : 20;
  return `<svg class="bj-card-svg" viewBox="0 0 100 140" aria-label="${card.r}${glyph}">
    <rect x="2" y="2" width="96" height="136" rx="10" fill="#fffdf8" stroke="#cbd5e1" stroke-width="2"/>
    <text x="12" y="26" fill="${col}" font-family="Georgia,serif" font-size="${rFont}" font-weight="900">${card.r}</text>
    <text x="13" y="42" fill="${col}" font-family="Georgia,serif" font-size="16">${glyph}</text>
    ${center}
    <g transform="rotate(180 50 70)">
      <text x="12" y="26" fill="${col}" font-family="Georgia,serif" font-size="${rFont}" font-weight="900">${card.r}</text>
      <text x="13" y="42" fill="${col}" font-family="Georgia,serif" font-size="16">${glyph}</text>
    </g>
  </svg>`;
}


const api = {
  SUITS, RANKS, SUIT_GLYPH, SUIT_COLOR,
  STREAK_MULTS, WELCOME_COMP_CHIPS, EMERGENCY_REBUY_CHIPS, SHOE_DECKS, SHOE_CUT_REMAINING,
  VIP_TABLES, FELT_THEMES, CARD_BACKS, VIP_PERKS, RESORT_WINGS,
  getTableById, getTableLimits, getBankBreakTarget,
  getResortWingCost, getResortPassiveChipsPerSec, getSideBetCapRatio, getSideBetPayoutMult, canFreeDoubleHand, getVipCrossEraBonuses,
  getMasteryLevelReward, getMasteryChipsCumulative, getChipDenomsForTable,
  cardValue, cardRankIndex, isRedSuit,
  createShoe, needsReshuffle, drawCard,
  evaluateHand, canSplitHand,
  evaluatePerfectPairs, evaluate21Plus3,
  getStreakMult, resolveRoundPayouts,
  renderCardSVG, renderCardBackSVG,
};

export const SolisBlackjack = api;

export {
  VIP_TABLES,
  FELT_THEMES,
  CARD_BACKS,
  VIP_PERKS,
  RESORT_WINGS,
  STREAK_MULTS,
  WELCOME_COMP_CHIPS,
  EMERGENCY_REBUY_CHIPS,
  SHOE_DECKS,
  SHOE_CUT_REMAINING,
  getTableById,
  getTableLimits,
  getBankBreakTarget,
  getResortWingCost,
  getResortPassiveChipsPerSec,
  getSideBetCapRatio,
  getSideBetPayoutMult,
  canFreeDoubleHand,
  getVipCrossEraBonuses,
  getMasteryLevelReward,
  getMasteryChipsCumulative,
  getChipDenomsForTable,
  createShoe,
  needsReshuffle,
  drawCard,
  evaluateHand,
  canSplitHand,
  evaluatePerfectPairs,
  evaluate21Plus3,
  getStreakMult,
  resolveRoundPayouts,
  renderCardBackSVG,
  renderCardSVG,
};
