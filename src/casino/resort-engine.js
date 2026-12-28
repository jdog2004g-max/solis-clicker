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
  bcNatural: 90,
  bcDragonPanda: 18,
  crPoint: 65,
  crHardway: 45,
  crFire: 8,
};

function rollMegabucksDrop(kind, randFn = csprngInt, oddsMult = 1) {
  const baseOneIn = MEGABUCKS_DROP_ODDS[kind];
  if (!baseOneIn) return false;
  const eff = Math.max(1, Math.round(baseOneIn / Math.max(1, Number(oddsMult) || 1)));
  return randFn(eff) === 0;
}

const RESORT_MISSION_POOL = [
  { id: 'mSlotSpin',  type: 'slotSpins',   wing: 'SLOTS',     label: 'Spin any Slot Era 25 times',             goal: 25, tier: 1, chipMult: 2,   tickets: 1, crowns: 0 },
  { id: 'mSlotBonus', type: 'slotBonuses', wing: 'SLOTS',     label: 'Complete 2 Slot Bonus Rounds',           goal: 2,  tier: 2, chipMult: 4,   tickets: 1, crowns: 0 },
  { id: 'mBigWin',    type: 'bigWins',     wing: 'SLOTS',     label: 'Land 3 Big Wins across any Wing',        goal: 3,  tier: 2, chipMult: 5,   tickets: 1, crowns: 0 },
  { id: 'mBjHands',   type: 'bjHands',     wing: 'BLACKJACK', label: 'Play 12 hands of VIP Blackjack',         goal: 12, tier: 1, chipMult: 2.5, tickets: 1, crowns: 0 },
  { id: 'mBjWins',    type: 'bjWins',      wing: 'BLACKJACK', label: 'Win 6 hands of VIP Blackjack',           goal: 6,  tier: 2, chipMult: 4,   tickets: 1, crowns: 0 },
  { id: 'mVpHands',   type: 'vpHands',     wing: 'POKER',     label: 'Play 15 Video Poker hands',              goal: 15, tier: 1, chipMult: 2.5, tickets: 1, crowns: 0 },
  { id: 'mVpWins',    type: 'vpWins',      wing: 'POKER',     label: 'Hit 8 winning Video Poker hands',        goal: 8,  tier: 2, chipMult: 4.5, tickets: 1, crowns: 0 },
  { id: 'mRlSpins',   type: 'rlSpins',     wing: 'ROULETTE',  label: 'Spin Lightning Roulette 10 times',       goal: 10, tier: 1, chipMult: 2.5, tickets: 1, crowns: 0 },
  { id: 'mRlWins',    type: 'rlWins',      wing: 'ROULETTE',  label: 'Win 5 Lightning Roulette spins',         goal: 5,  tier: 2, chipMult: 4.5, tickets: 1, crowns: 0 },
  { id: 'mRlLight',   type: 'rlLightning', wing: 'ROULETTE',  label: 'Hit a Quantum Lightning strike',         goal: 1,  tier: 3, chipMult: 8,   tickets: 2, crowns: 1 },
  { id: 'mBcHands',   type: 'bcHands',     wing: 'BACCARAT',  label: 'Play 12 hands of VIP Baccarat',          goal: 12, tier: 1, chipMult: 2.5, tickets: 1, crowns: 0 },
  { id: 'mBcWins',    type: 'bcWins',      wing: 'BACCARAT',  label: 'Win 6 hands of VIP Baccarat',            goal: 6,  tier: 2, chipMult: 4,   tickets: 1, crowns: 0 },
  { id: 'mCrRolls',   type: 'crRolls',     wing: 'CRAPS',     label: 'Roll the dice 15 times in VIP Craps',    goal: 15, tier: 1, chipMult: 2.5, tickets: 1, crowns: 0 },
  { id: 'mCrPoints',  type: 'crPoints',    wing: 'CRAPS',     label: 'Make 2 Points in VIP Craps',             goal: 2,  tier: 2, chipMult: 5,   tickets: 1, crowns: 0 },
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

const PLAYERS_CLUB_TIERS = [
  { idx: 0, id: 'bronze',   name: 'Bronze Member',  short: 'BRONZE',   minPts: 0,     rebatePct: 0,    slotPayPct: 0,  megaOddsMult: 1.0,  vouchers: 0, color: '#cd7f32', desc: 'Earn Comp Points from every Slot spin & Casino wager.' },
  { idx: 1, id: 'silver',   name: 'Silver Select',  short: 'SILVER',   minPts: 500,   rebatePct: 0.05, slotPayPct: 5,  megaOddsMult: 1.10, vouchers: 0, color: '#cbd5e1', desc: '5% Casino Loss Rebate · +5% All-Era Slots · +10% Megabucks odds.' },
  { idx: 2, id: 'gold',     name: 'Gold Reserve',   short: 'GOLD',     minPts: 2500,  rebatePct: 0.08, slotPayPct: 12, megaOddsMult: 1.20, vouchers: 1, color: '#facc15', desc: '8% Loss Rebate · +12% Slots · +20% Megabucks · +1 Free Bonus Buy Voucher!' },
  { idx: 3, id: 'platinum', name: 'Platinum Privé', short: 'PLATINUM', minPts: 10000, rebatePct: 0.12, slotPayPct: 22, megaOddsMult: 1.35, vouchers: 2, color: '#67e8f9', desc: '12% Loss Rebate · +22% Slots · +35% Megabucks · +2 Bonus Buy Vouchers!' },
  { idx: 4, id: 'noir',     name: 'Obsidian Noir',  short: 'NOIR',     minPts: 35000, rebatePct: 0.15, slotPayPct: 35, megaOddsMult: 1.50, vouchers: 3, color: '#f5d061', desc: '15% Loss Rebate · +35% Slots · +50% Megabucks · +3 Vouchers · Noir Cosmetics!' },
];

function getPlayersClubTier(points = 0) {
  const pts = Math.max(0, Number(points) || 0);
  let cur = PLAYERS_CLUB_TIERS[0];
  for (const t of PLAYERS_CLUB_TIERS) {
    if (pts >= t.minPts) cur = t;
  }
  return cur;
}

function getNextPlayersClubTier(points = 0) {
  const cur = getPlayersClubTier(points);
  return PLAYERS_CLUB_TIERS[cur.idx + 1] || null;
}

function getPlayersClubBonuses(resortHub) {
  const pts = Math.max(0, Number(resortHub?.clubPoints) || 0);
  const tier = getPlayersClubTier(pts);
  return {
    tier,
    nextTier: getNextPlayersClubTier(pts),
    slotPayMult: 1 + (tier.slotPayPct || 0) / 100,
    rebatePct: tier.rebatePct || 0,
    megaOddsMult: tier.megaOddsMult || 1,
    noirUnlocked: tier.id === 'noir',
  };
}

function computeCompPointsEarned(source, amountOrUnits = 1, bankBreaks = 0, eventMult = 1) {
  const scale = Math.pow(5, Math.max(0, Number(bankBreaks) || 0));
  let base;
  if (source === 'slots' || source === 'slotSpins') {
    base = Math.max(1, Math.round(Number(amountOrUnits) || 1));
  } else if (source === 'slotBonuses') {
    base = Math.max(8, Math.round(8 * Math.max(1, Number(amountOrUnits) || 1)));
  } else {
    // Casino wager scaled by current bank-break tier so late-game wagers don't trivialize Noir
    const normalized = Math.max(0, Number(amountOrUnits) || 0) / Math.max(1, scale);
    base = Math.max(1, Math.round(normalized / 120));
  }
  return Math.max(1, Math.round(base * Math.max(1, Number(eventMult) || 1)));
}

const DAILY_EVENTS = [
  { id: 'olympusStorm',    wing: 'greece',     badge: 'GREECE',     title: 'Olympus Storm',        desc: '+35% Greece Cascade & Bonus mult · 2× Mission Tickets!' },
  { id: 'ultimateXFrenzy', wing: 'videopoker', badge: 'POKER',      title: 'Ultimate X Frenzy',    desc: '2× Minimum Multiplier Floor on Video Poker Ultimate X!' },
  { id: 'supernovaNight',  wing: 'roulette',   badge: 'ROULETTE',   title: 'Supernova Night',      desc: '+1 Extra Lightning Strike on every Quantum/Supernova spin!' },
  { id: 'macauSqueeze',    wing: 'baccarat',   badge: 'BACCARAT',   title: 'Macau High-Roller',    desc: '+20% Bonus Profit on all winning VIP Baccarat hands!' },
  { id: 'hotShooter',      wing: 'craps',      badge: 'CRAPS',      title: 'Hot Shooter Fever',    desc: '+20% Bonus Profit on all Craps Points, Odds & Hardways!' },
  { id: 'pharaohGold',     wing: 'egypt',      badge: 'EGYPT',      title: 'Pharaoh’s Sun Surge',  desc: '+30% Hold & Spin Orb value & +15% Vessel Pop odds!' },
  { id: 'blackjackRoyale', wing: 'blackjack',  badge: 'BLACKJACK',  title: 'Blackjack Royale',     desc: '+20% Win Profit on all VIP Blackjack hands!' },
  { id: 'megabucksRush',   wing: 'all',        badge: 'RESORT',     title: 'Megabucks Gold Rush',  desc: '2× Linked Megabucks drop odds & +50% Players Club Points!' },
];

function getDailyGrandEvent(date = new Date()) {
  const d = (date instanceof Date && !Number.isNaN(date.getTime())) ? date : new Date();
  const key = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  // Simple deterministic integer hash (no backend needed)
  let h = key;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = (h ^ (h >>> 16)) >>> 0;
  const ev = DAILY_EVENTS[h % DAILY_EVENTS.length];
  return { ...ev, dateKey: key };
}

const SolisResort = {
  DAILY_EVENTS,
  MEGABUCKS_DROP_ODDS,
  PLAYERS_CLUB_TIERS,
  RESORT_MISSION_POOL,
  PRIZE_WHEEL_WEDGES,
  computeCompPointsEarned,
  getDailyGrandEvent,
  getMegabucksSeed,
  getNextPlayersClubTier,
  getPlayersClubBonuses,
  getPlayersClubTier,
  computeMegabucksContribution,
  rollMegabucksDrop,
  getMissionDef,
  rollResortMissions,
  computeMissionReward,
  spinPrizeWheel,
};

export {
  DAILY_EVENTS,
  MEGABUCKS_DROP_ODDS,
  PLAYERS_CLUB_TIERS,
  PRIZE_WHEEL_WEDGES,
  RESORT_MISSION_POOL,
  SolisResort,
  computeCompPointsEarned,
  computeMegabucksContribution,
  computeMissionReward,
  getDailyGrandEvent,
  getMegabucksSeed,
  getMissionDef,
  getNextPlayersClubTier,
  getPlayersClubBonuses,
  getPlayersClubTier,
  rollMegabucksDrop,
  rollResortMissions,
  spinPrizeWheel,
};
