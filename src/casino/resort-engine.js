import { csprngInt } from '../math/index.js';

/* =========================================================================
   SOLIS RESORT HUB — PURE LAYER 0 ENGINE
   Linked Wide-Area Megabucks Progressive, Cross-Wing VIP Missions,
   and 8-Wedge High-Roller Prize Wheel.
   ========================================================================= */

function getMegabucksSeed(bankBreaks = 0) {
  return Math.round(25000 * Math.pow(5, Math.max(0, Number(bankBreaks) || 0)));
}

function computeMegabucksContribution(source, wagerOrUnits = 1, bankBreaks = 0) {
  const scale = Math.pow(5, Math.max(0, Number(bankBreaks) || 0));
  if (source === 'slots' || source === 'slotSpins' || source === 'slotBonuses') {
    return Math.max(5, Math.round(8 * Math.max(1, Number(wagerOrUnits) || 1) * scale));
  }
  return Math.max(1, Math.round(Math.max(1, Number(wagerOrUnits) || 0) * 0.006));
}

const MEGABUCKS_DROP_ODDS = {
  slotBonus: 90,
  bjNatural: 120,
  vpQuad: 45,
  vpRoyal: 4,
  rlLightning: 25,
  rlSpin: 250,
};

function rollMegabucksDrop(kind, randFn = csprngInt) {
  const oneIn = MEGABUCKS_DROP_ODDS[kind];
  if (!oneIn) return false;
  return randFn(oneIn) === 0;
}

const RESORT_MISSION_POOL = [
  { id: 'mSlotSpin',  type: 'slotSpins',   wing: 'SLOTS',     label: 'Spin any Slot Era 25 times',             goal: 25, tier: 1, chipMult: 2,  tickets: 1, crowns: 0 },
  { id: 'mSlotBonus', type: 'slotBonuses', wing: 'SLOTS',     label: 'Complete 2 Slot Bonus Rounds',           goal: 2,  tier: 2, chipMult: 4,  tickets: 1, crowns: 0 },
  { id: 'mBigWin',    type: 'bigWins',     wing: 'SLOTS',     label: 'Land 3 Big Wins across any Wing',        goal: 3,  tier: 2, chipMult: 5,  tickets: 1, crowns: 0 },
  { id: 'mBjHands',   type: 'bjHands',     wing: 'BLACKJACK', label: 'Play 12 hands of VIP Blackjack',         goal: 12, tier: 1, chipMult: 2.5, tickets: 1, crowns: 0 },
  { id: 'mBjWins',    type: 'bjWins',      wing: 'BLACKJACK', label: 'Win 6 hands of VIP Blackjack',           goal: 6,  tier: 2, chipMult: 4,  tickets: 1, crowns: 0 },
  { id: 'mVpHands',   type: 'vpHands',     wing: 'POKER',     label: 'Play 15 Video Poker hands',              goal: 15, tier: 1, chipMult: 2.5, tickets: 1, crowns: 0 },
  { id: 'mVpWins',    type: 'vpWins',      wing: 'POKER',     label: 'Hit 8 winning Video Poker hands',        goal: 8,  tier: 2, chipMult: 4.5, tickets: 1, crowns: 0 },
  { id: 'mRlSpins',   type: 'rlSpins',     wing: 'ROULETTE',  label: 'Spin Lightning Roulette 10 times',       goal: 10, tier: 1, chipMult: 2.5, tickets: 1, crowns: 0 },
  { id: 'mRlWins',    type: 'rlWins',      wing: 'ROULETTE',  label: 'Win 5 Lightning Roulette spins',         goal: 5,  tier: 2, chipMult: 4.5, tickets: 1, crowns: 0 },
  { id: 'mRlLight',   type: 'rlLightning', wing: 'ROULETTE',  label: 'Hit a Quantum Lightning strike',         goal: 1,  tier: 3, chipMult: 8,  tickets: 2, crowns: 1 },
];

function getMissionDef(id) {
  return RESORT_MISSION_POOL.find((m) => m.id === id) || RESORT_MISSION_POOL[0];
}

function rollResortMissions(excludeIds = [], count = 3, randFn = csprngInt) {
  const excluded = new Set(Array.isArray(excludeIds) ? excludeIds : []);
  let pool = RESORT_MISSION_POOL.filter((m) => !excluded.has(m.id));
  if (pool.length < count) pool = RESORT_MISSION_POOL.slice();
  const picks = [];
  const avail = pool.slice();
  while (picks.length < count && avail.length > 0) {
    const idx = randFn(avail.length);
    const chosen = avail.splice(idx, 1)[0];
    picks.push({ id: chosen.id, prog: 0 });
  }
  return picks;
}

function computeMissionReward(def, bankBreaks = 0) {
  const scale = Math.pow(5, Math.max(0, Number(bankBreaks) || 0));
  return {
    chips: Math.round((def?.chipMult || 2) * 500 * scale),
    tickets: Math.max(1, Number(def?.tickets) || 1),
    crowns: Math.max(0, Number(def?.crowns) || 0),
  };
}

const PRIZE_WHEEL_WEDGES = [
  { id: 'chipsSm',    label: '1.5K CHIPS',     shortTop: '1.5K',  shortSub: 'CHIPS',   color: '#1e3a5f', kind: 'chips',    mult: 3 },
  { id: 'crown1',     label: '+1 CROWN',       shortTop: '+1 👑', shortSub: 'CROWN',   color: '#7c2d12', kind: 'crown',    amount: 1 },
  { id: 'slotBoost',  label: '+5% SLOT MULT',  shortTop: '+5%',   shortSub: 'ALL ERA', color: '#14532d', kind: 'slotBoost', pct: 5 },
  { id: 'chipsMd',    label: '5K CHIPS',       shortTop: '5K',    shortSub: 'CHIPS',   color: '#3b0764', kind: 'chips',    mult: 10 },
  { id: 'megaSurge',  label: '+15% MEGABUCKS', shortTop: '+15%',  shortSub: 'MEGA',    color: '#78350f', kind: 'megaSurge', pct: 0.15 },
  { id: 'ticketPair', label: '+2 🎟 + CHIPS',  shortTop: '+2 🎟', shortSub: 'BONUS',   color: '#0f766e', kind: 'tickets',  tickets: 2, mult: 4 },
  { id: 'crown2',     label: '+2 CROWNS',      shortTop: '+2 👑', shortSub: 'JACKPOT', color: '#881337', kind: 'crown',    amount: 2 },
  { id: 'chipsLg',    label: '15K CHIPS',      shortTop: '15K',   shortSub: 'MEGA',    color: '#92400e', kind: 'chips',    mult: 30 },
];

function spinPrizeWheel(bankBreaks = 0, randFn = csprngInt) {
  const scale = Math.pow(5, Math.max(0, Number(bankBreaks) || 0));
  const wedgeIdx = randFn(PRIZE_WHEEL_WEDGES.length);
  const wedge = PRIZE_WHEEL_WEDGES[wedgeIdx];
  return {
    wedgeIdx,
    wedge,
    chips: wedge.mult ? Math.round(wedge.mult * 500 * scale) : 0,
    crowns: wedge.kind === 'crown' ? wedge.amount : 0,
    slotBoostPct: wedge.kind === 'slotBoost' ? wedge.pct : 0,
    megaSurge: wedge.kind === 'megaSurge' ? wedge.pct : 0,
    extraTickets: wedge.kind === 'tickets' ? wedge.tickets : 0,
  };
}

const SolisResort = {
  MEGABUCKS_DROP_ODDS,
  RESORT_MISSION_POOL,
  PRIZE_WHEEL_WEDGES,
  getMegabucksSeed,
  computeMegabucksContribution,
  rollMegabucksDrop,
  getMissionDef,
  rollResortMissions,
  computeMissionReward,
  spinPrizeWheel,
};

export {
  MEGABUCKS_DROP_ODDS,
  PRIZE_WHEEL_WEDGES,
  RESORT_MISSION_POOL,
  SolisResort,
  computeMegabucksContribution,
  computeMissionReward,
  getMegabucksSeed,
  getMissionDef,
  rollMegabucksDrop,
  rollResortMissions,
  spinPrizeWheel,
};
