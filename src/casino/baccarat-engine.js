import { csprngInt } from '../math/index.js';

/* =========================================================================
   XIII. GRAND VIP BACCARAT — PURE LAYER 0 ENGINE
   Authentic 8-Deck Punto Banco 3rd-Card Rules · Web Crypto CSPRNG Shoe
   4 Salons: Classic 5% · EZ No-Comm · Lightning 8× · Macau VIP Squeeze
   ========================================================================= */

const BC_SUITS = ['S', 'H', 'D', 'C'];
const BC_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const BC_SUIT_GLYPH = { S: '♠', H: '♥', D: '♦', C: '♣' };
const BC_SUIT_COLOR = { S: '#0f172a', H: '#dc2626', D: '#dc2626', C: '#0f172a' };

const BC_TABLES = [
  {
    id: 'classic',
    roman: 'I',
    name: 'Classic Punto Banco',
    short: 'Classic',
    commission: 0.05,
    dragon7Push: false,
    lightning: false,
    feeRate: 0,
    naturalBonus: 1,
    unlockCost: 0,
    accent: '#34d399',
    desc: '8-deck Vegas shoe with standard 5% Banker commission & Pair side bets.',
  },
  {
    id: 'ez',
    roman: 'II',
    name: 'EZ Baccarat (No Comm)',
    short: 'EZ No-Comm',
    commission: 0,
    dragon7Push: true,
    lightning: false,
    feeRate: 0,
    naturalBonus: 1,
    unlockCost: 5000,
    accent: '#60a5fa',
    desc: 'No 5% Banker commission! Banker 3-card 7 pushes (pays 40:1 on Dragon 7).',
  },
  {
    id: 'lightning',
    roman: 'III',
    name: 'Lightning Baccarat',
    short: 'Lightning',
    commission: 0.05,
    dragon7Push: false,
    lightning: true,
    feeRate: 0.20,
    naturalBonus: 1,
    unlockCost: 60000,
    accent: '#fbbf24',
    desc: '1–5 random Lightning Cards (2×–8×) multiply winning hands! (20% fee).',
  },
  {
    id: 'salonsqueeze',
    roman: 'IV',
    name: 'Macau VIP Squeeze',
    short: 'Macau VIP',
    commission: 0,
    dragon7Push: true,
    lightning: false,
    feeRate: 0,
    naturalBonus: 1.15,
    unlockCost: 500000,
    accent: '#f472b6',
    desc: 'No-Commission salon paying 1.15× bonus profit on Natural 8 & 9 wins!',
  },
];

const BC_BETS = {
  player:  { id: 'player',  label: 'PLAYER',   payout: 1.0,  desc: '1:1' },
  banker:  { id: 'banker',  label: 'BANKER',   payout: 0.95, desc: '0.95:1' },
  tie:     { id: 'tie',     label: 'TIE',      payout: 8.0,  desc: '8:1' },
  dragon7: { id: 'dragon7', label: 'DRAGON 7', payout: 40.0, desc: '40:1' },
  panda8:  { id: 'panda8',  label: 'PANDA 8',  payout: 25.0, desc: '25:1' },
  ppair:   { id: 'ppair',   label: 'P PAIR',   payout: 11.0, desc: '11:1' },
  bpair:   { id: 'bpair',   label: 'B PAIR',   payout: 11.0, desc: '11:1' },
};

const BC_LIGHTNING_MULTS = [2, 3, 4, 5, 8];

function getBaccaratTableById(id) {
  return BC_TABLES.find((t) => t.id === id) || BC_TABLES[0];
}

function getBaccaratDenoms(bankBreaks = 0) {
  const scale = Math.pow(5, Math.max(0, Math.min(20, Number(bankBreaks) || 0)));
  return [10, 50, 250, 1000, 5000].map((v) => Math.round(v * scale));
}

function createBaccaratShoe(decks = 8, randFn = csprngInt) {
  const shoe = [];
  for (let d = 0; d < decks; d++) {
    for (const s of BC_SUITS) {
      for (const r of BC_RANKS) shoe.push({ r, s });
    }
  }
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = randFn(i + 1);
    const tmp = shoe[i];
    shoe[i] = shoe[j];
    shoe[j] = tmp;
  }
  return shoe;
}

function cardBaccaratVal(card) {
  if (!card) return 0;
  if (card.r === 'A') return 1;
  if (card.r === '10' || card.r === 'J' || card.r === 'Q' || card.r === 'K') return 0;
  return Number(card.r) || 0;
}

function handTotal(cards) {
  let sum = 0;
  for (const c of (cards || [])) sum += cardBaccaratVal(c);
  return sum % 10;
}

function cardKey(card) {
  return card ? `${card.r}${card.s}` : '';
}

function rollLightningCards(randFn = csprngInt) {
  const count = 1 + randFn(5); // 1..5 distinct cards
  const picks = [];
  const seen = new Set();
  let guard = 0;
  while (picks.length < count && guard < 100) {
    guard++;
    const r = BC_RANKS[randFn(BC_RANKS.length)];
    const s = BC_SUITS[randFn(BC_SUITS.length)];
    const key = `${r}${s}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // Weighted toward 2x/3x/4x, rarer 5x/8x
    const roll = randFn(100);
    const mult = roll < 42 ? 2 : roll < 70 ? 3 : roll < 86 ? 4 : roll < 95 ? 5 : 8;
    picks.push({ r, s, key, mult });
  }
  return picks;
}

function drawFromShoe(shoe, randFn = csprngInt) {
  if (!Array.isArray(shoe) || shoe.length === 0) {
    const fresh = createBaccaratShoe(8, randFn);
    if (Array.isArray(shoe)) {
      shoe.push(...fresh);
      return shoe.pop();
    }
    return fresh.pop();
  }
  return shoe.pop();
}

function shouldBankerDraw(bTotal, playerDrewThird, p3Val) {
  if (!playerDrewThird) return bTotal <= 5;
  if (bTotal <= 2) return true;
  if (bTotal === 3) return p3Val !== 8;
  if (bTotal === 4) return p3Val >= 2 && p3Val <= 7;
  if (bTotal === 5) return p3Val >= 4 && p3Val <= 7;
  if (bTotal === 6) return p3Val === 6 || p3Val === 7;
  return false;
}

function dealBaccaratRound(shoe, bets = {}, tableId = 'classic', opts = {}, randFn = csprngInt) {
  const table = getBaccaratTableById(tableId);
  const cleanBets = {};
  let baseWager = 0;
  for (const key of Object.keys(BC_BETS)) {
    const v = Math.max(0, Math.round(Number(bets[key]) || 0));
    if (v > 0) {
      cleanBets[key] = v;
      baseWager += v;
    }
  }
  const fee = table.feeRate > 0 ? Math.round(baseWager * table.feeRate) : 0;
  const totalWager = baseWager + fee;

  if (Array.isArray(shoe) && shoe.length < 14) {
    shoe.length = 0;
    shoe.push(...createBaccaratShoe(8, randFn));
  }

  const lightningCards = table.lightning ? rollLightningCards(randFn) : [];
  const ltMap = new Map(lightningCards.map((c) => [c.key, c.mult]));

  // Deal initial 2 cards each (P, B, P, B)
  const playerCards = [drawFromShoe(shoe, randFn)];
  const bankerCards = [drawFromShoe(shoe, randFn)];
  playerCards.push(drawFromShoe(shoe, randFn));
  bankerCards.push(drawFromShoe(shoe, randFn));

  let pTotal = handTotal(playerCards);
  let bTotal = handTotal(bankerCards);
  const isNatural = pTotal >= 8 || bTotal >= 8;

  if (!isNatural) {
    let playerDrewThird = false;
    let p3Val = 0;
    if (pTotal <= 5) {
      const p3 = drawFromShoe(shoe, randFn);
      playerCards.push(p3);
      playerDrewThird = true;
      p3Val = cardBaccaratVal(p3);
      pTotal = handTotal(playerCards);
    }
    if (shouldBankerDraw(bTotal, playerDrewThird, p3Val)) {
      const b3 = drawFromShoe(shoe, randFn);
      bankerCards.push(b3);
      bTotal = handTotal(bankerCards);
    }
  }

  const winner = pTotal > bTotal ? 'P' : bTotal > pTotal ? 'B' : 'T';
  const isDragon7 = winner === 'B' && bTotal === 7 && bankerCards.length === 3;
  const isPanda8 = winner === 'P' && pTotal === 8 && playerCards.length === 3;
  const pPair = playerCards[0].r === playerCards[1].r;
  const bPair = bankerCards[0].r === bankerCards[1].r;

  // Lightning multiplier applies to winning cards (Player, Banker, or Tie)
  let hitLightningMult = 1;
  if (table.lightning && lightningCards.length > 0) {
    const winCards = winner === 'P' ? playerCards : winner === 'B' ? bankerCards : [...playerCards, ...bankerCards];
    for (const c of winCards) {
      const m = ltMap.get(cardKey(c));
      if (m) hitLightningMult *= m;
    }
    hitLightningMult = Math.min(512, hitLightningMult);
  }

  const eventBonusMult = Math.max(1, Number(opts.eventBonusMult) || 1);
  const natMult = isNatural ? table.naturalBonus : 1;
  const totalProfitBoost = eventBonusMult * natMult;

  let totalReturn = 0;
  const breakdown = [];

  if (cleanBets.player) {
    if (winner === 'P') {
      const profit = Math.round(cleanBets.player * BC_BETS.player.payout * hitLightningMult * totalProfitBoost);
      totalReturn += cleanBets.player + profit;
      breakdown.push(`Player +${profit}`);
    } else if (winner === 'T') {
      totalReturn += cleanBets.player;
      breakdown.push('Player Push (Tie)');
    }
  }

  if (cleanBets.banker) {
    if (winner === 'B') {
      if (table.dragon7Push && isDragon7) {
        totalReturn += cleanBets.banker;
        breakdown.push('Banker Push (Dragon 7)');
      } else {
        const payRate = table.commission > 0 ? (1 - table.commission) : 1.0;
        const profit = Math.round(cleanBets.banker * payRate * hitLightningMult * totalProfitBoost);
        totalReturn += cleanBets.banker + profit;
        breakdown.push(`Banker +${profit}`);
      }
    } else if (winner === 'T') {
      totalReturn += cleanBets.banker;
      breakdown.push('Banker Push (Tie)');
    }
  }

  if (cleanBets.tie && winner === 'T') {
    const profit = Math.round(cleanBets.tie * BC_BETS.tie.payout * hitLightningMult * eventBonusMult);
    totalReturn += cleanBets.tie + profit;
    breakdown.push(`Tie 8:1 +${profit}`);
  }

  if (cleanBets.dragon7 && isDragon7) {
    const profit = Math.round(cleanBets.dragon7 * BC_BETS.dragon7.payout * eventBonusMult);
    totalReturn += cleanBets.dragon7 + profit;
    breakdown.push(`Dragon 7 (40:1) +${profit}`);
  }

  if (cleanBets.panda8 && isPanda8) {
    const profit = Math.round(cleanBets.panda8 * BC_BETS.panda8.payout * eventBonusMult);
    totalReturn += cleanBets.panda8 + profit;
    breakdown.push(`Panda 8 (25:1) +${profit}`);
  }

  if (cleanBets.ppair && pPair) {
    const profit = Math.round(cleanBets.ppair * BC_BETS.ppair.payout * eventBonusMult);
    totalReturn += cleanBets.ppair + profit;
    breakdown.push(`Player Pair (11:1) +${profit}`);
  }

  if (cleanBets.bpair && bPair) {
    const profit = Math.round(cleanBets.bpair * BC_BETS.bpair.payout * eventBonusMult);
    totalReturn += cleanBets.bpair + profit;
    breakdown.push(`Banker Pair (11:1) +${profit}`);
  }

  return {
    playerCards,
    bankerCards,
    pTotal,
    bTotal,
    winner,
    isNatural,
    isDragon7,
    isPanda8,
    pPair,
    bPair,
    lightningCards,
    hitLightningMult,
    fee,
    baseWager,
    totalWager,
    totalReturn,
    netProfit: totalReturn - totalWager,
    breakdown,
    shoeRemaining: Array.isArray(shoe) ? shoe.length : 0,
  };
}

function buildBaccaratRoads(history = []) {
  const list = Array.isArray(history) ? history : [];
  const bead = list.slice(-36).map((h) => ({
    w: h.w || 'T',
    pp: Boolean(h.pp),
    bp: Boolean(h.bp),
    n: Boolean(h.n),
    d7: Boolean(h.d7),
    p8: Boolean(h.p8),
  }));

  // Big Road: columns of consecutive non-tie outcomes; ties increment slash counter
  const cols = [];
  for (const h of list) {
    const w = h.w || 'T';
    if (w === 'T') {
      if (cols.length === 0) {
        cols.push([{ w: 'T', ties: 1, pp: Boolean(h.pp), bp: Boolean(h.bp) }]);
      } else {
        const lastCol = cols[cols.length - 1];
        const lastCell = lastCol[lastCol.length - 1];
        lastCell.ties = (lastCell.ties || 0) + 1;
      }
      continue;
    }
    const lastCol = cols[cols.length - 1];
    if (!lastCol || (lastCol[0].w !== w && lastCol[0].w !== 'T')) {
      cols.push([{ w, ties: 0, pp: Boolean(h.pp), bp: Boolean(h.bp) }]);
    } else if (lastCol[0].w === 'T') {
      lastCol[0] = { w, ties: lastCol[0].ties || 1, pp: Boolean(h.pp), bp: Boolean(h.bp) };
    } else {
      if (lastCol.length < 6) {
        lastCol.push({ w, ties: 0, pp: Boolean(h.pp), bp: Boolean(h.bp) });
      } else {
        cols.push([{ w, ties: 0, pp: Boolean(h.pp), bp: Boolean(h.bp) }]);
      }
    }
  }

  return {
    bead,
    bigRoad: cols.slice(-18),
  };
}

const SolisBaccarat = {
  BC_BETS,
  BC_LIGHTNING_MULTS,
  BC_RANKS,
  BC_SUITS,
  BC_SUIT_COLOR,
  BC_SUIT_GLYPH,
  BC_TABLES,
  buildBaccaratRoads,
  cardBaccaratVal,
  cardKey,
  createBaccaratShoe,
  dealBaccaratRound,
  getBaccaratDenoms,
  getBaccaratTableById,
  handTotal,
  rollLightningCards,
  shouldBankerDraw,
};

export {
  BC_BETS,
  BC_LIGHTNING_MULTS,
  BC_RANKS,
  BC_SUITS,
  BC_SUIT_COLOR,
  BC_SUIT_GLYPH,
  BC_TABLES,
  SolisBaccarat,
  buildBaccaratRoads,
  cardBaccaratVal,
  cardKey,
  createBaccaratShoe,
  dealBaccaratRound,
  getBaccaratDenoms,
  getBaccaratTableById,
  handTotal,
  rollLightningCards,
  shouldBankerDraw,
};
