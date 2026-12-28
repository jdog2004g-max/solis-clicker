import { SolisEras as E } from '../eras/index.js';
import { ASTRAL_PERKS, ERA_ORDER, MASTERY_CHALLENGES, PATRON_GODS, SOLAR_RELIC_DEFS } from '../math/index.js';
import { RESORT_WINGS, VIP_PERKS } from '../casino/blackjack-engine.js';
import { VP_MODES, VP_PLAY_COUNTS, VP_VARIANTS } from '../casino/videopoker-engine.js';
import { RL_LIGHTNING_TIERS, RL_RULES, RL_WHEEL_COUNTS } from '../casino/roulette-engine.js';
import { BC_TABLES } from '../casino/baccarat-engine.js';
import { CR_TABLES } from '../casino/craps-engine.js';
import { RESORT_MISSION_POOL, getMegabucksSeed, rollResortMissions } from '../casino/resort-engine.js';

/* =========================================================================
   1. MULTI-ERA STATE PERSISTENCE, V3 MIGRATION & FORMATTING
   ========================================================================= */
const STORAGE_KEY = 'solis_clicker_v3_save';

function defaultEraState(id) {
  const cfg = E.getEraConfig(id);
  const upg = {};
  cfg.upgrades.forEach((u) => { upg[u.id] = 0; });
  const ast = {};
  ASTRAL_PERKS.forEach((a) => { ast[a.id] = 0; });
  const relics = {};
  SOLAR_RELIC_DEFS.forEach((r) => { relics[r.id] = false; });

  return {
    credits: 0,
    runCredits: 0,
    lifetimeCredits: 0,
    shards: 0,
    totalShardsEarned: 0,
    ascensions: 0,
    sanctumUnlocked: 0,
    highestSanctumEver: 0,
    activeSanctum: 0,
    autoPlayOn: false,
    fastBonusOn: false,
    volatility: 'medium',
    activeChallenge: 'none',
    nextChallenge: 'none',
    completedChallenges: {},
    patronGod: (PATRON_GODS[id] && PATRON_GODS[id][0]?.id) || 'ra',
    upg,
    astral: ast,
    solarRelics: relics,
    craft: { wilds: [], orbs: [], relics: [] },
    craftPresets: [null, null, null],
    progMults: { MINI: 0, MINOR: 0, MAJOR: 0, GRAND: 0, SUPER: 0 },
    runFeats: {
      hotStreaks3: 0, vaults: 0, sapphireFs: 0, doubleSanctums: 0, tripleSanctums: 0,
      cascades3: 0, freeSpins: 0, wheels: 0, labyrinths: 0, duels5x: 0, races: 0, clusters8: 0,
      mysteryHits: 0, jousts: 0, lairs: 0,
      gearWins: 0, railRaces: 0, vaultHeists: 0,
      radarHits: 0, convoys: 0, enigmas: 0,
      splitHits: 0, ascents: 0, descents: 0,
      nudgeWildHits: 0, elevators: 0, ipos: 0,
    },
    bounty: { id: cfg.bounties[0].id, prog: 0 },
    stats: {
      spins: 0, bestStreak: 0, bigWins: 0, megaWins: 0,
      highVolSpins: 0, extremeBonuses: 0,
      vesselPops: 0, triplePops: 0, vaults: 0, grands: 0, scarabs: 0,
      bounties: 0, biggestWin: 0,
    },
  };
}

function hydrateEraState(id, p) {
  const def = defaultEraState(id);
  const cfg = E.getEraConfig(id);
  if (!p || typeof p !== 'object') return def;
  const upg = { ...def.upg, ...(p.upg || {}) };
  if (!upg.hotStreak && p.upg?.solarCharge) upg.hotStreak = Math.min(8, p.upg.solarCharge);
  const astral = { ...def.astral, ...(p.astral || {}) };
  if (!astral.aStreak && p.astral?.aFlare) astral.aStreak = Math.min(5, p.astral.aFlare);
  let vol = p.volatility || (p.doctrine === 'jackpot' ? 'high' : 'medium');
  const validChallengeIds = new Set(MASTERY_CHALLENGES.map((c) => c.id));
  const ascVal = p.ascensions || 0;
  const activeChallenge = (ascVal >= 5 && validChallengeIds.has(p.activeChallenge)) ? p.activeChallenge : 'none';
  const nextChallenge = validChallengeIds.has(p.nextChallenge) ? p.nextChallenge : 'none';
  const completedChallenges = {};
  if (p.completedChallenges && typeof p.completedChallenges === 'object') {
    for (const [k, v] of Object.entries(p.completedChallenges)) {
      if (validChallengeIds.has(k) && k !== 'none') {
        const cnt = Number(v);
        if (Number.isFinite(cnt) && cnt > 0) completedChallenges[k] = Math.floor(cnt);
      }
    }
  }
  if (activeChallenge === 'bonusHunter') vol = 'extreme';
  else if (vol === 'extreme' && ascVal < 1) vol = 'high';
  if (vol !== 'medium' && vol !== 'high' && vol !== 'extreme') vol = 'medium';
  const validBounty = p.bounty && p.bounty.id && cfg.bounties.some((b) => b.id === p.bounty.id);
  const eraGods = PATRON_GODS[id] || [];
  const validPatron = eraGods.some((g) => g.id === p.patronGod) ? p.patronGod : def.patronGod;
  return {
    ...def,
    ...p,
    credits: typeof p.credits === 'number' ? p.credits : 0,
    runCredits: typeof p.runCredits === 'number' ? p.runCredits : (typeof p.credits === 'number' ? p.credits : 0),
    lifetimeCredits: typeof p.lifetimeCredits === 'number' ? p.lifetimeCredits : (typeof p.credits === 'number' ? p.credits : 0),
    volatility: vol,
    activeChallenge,
    nextChallenge,
    completedChallenges,
    patronGod: validPatron,
    upg,
    astral,
    solarRelics: { ...def.solarRelics, ...(p.solarRelics || {}) },
    craft: {
      wilds: Array.isArray(p.craft?.wilds) ? p.craft.wilds.slice() : [],
      orbs: Array.isArray(p.craft?.orbs) ? p.craft.orbs.slice() : [],
      relics: Array.isArray(p.craft?.relics) ? p.craft.relics.slice() : [],
    },
    craftPresets: [0, 1, 2].map((i) => {
      const pr = Array.isArray(p.craftPresets) ? p.craftPresets[i] : null;
      if (!pr || typeof pr !== 'object') return null;
      return {
        name: typeof pr.name === 'string' && pr.name.trim() ? pr.name.trim().slice(0, 20) : `Loadout ${i + 1}`,
        wilds: Array.isArray(pr.wilds) ? pr.wilds.filter((n) => Number.isInteger(n) && n >= 0) : [],
        orbs: Array.isArray(pr.orbs) ? pr.orbs.filter((n) => Number.isInteger(n) && n >= 0) : [],
        relics: Array.isArray(pr.relics) ? pr.relics.filter((n) => Number.isInteger(n) && n >= 0) : [],
      };
    }),
    progMults: { ...def.progMults, ...(p.progMults || {}) },
    runFeats: { ...def.runFeats, ...(p.runFeats || {}) },
    bounty: validBounty ? { ...p.bounty } : { ...def.bounty },
    stats: { ...def.stats, ...(p.stats || {}) },
  };
}

function defaultBlackjackState() {
  const claimed = {};
  for (const id of ERA_ORDER) claimed[id] = 0;
  return {
    unlocked: false,
    chips: 0,
    totalMasteryChipsEarned: 0,
    welcomeCompClaimed: false,
    claimedMasteryByEra: claimed,
    activeTable: 'downtown',
    unlockedTables: { downtown: true },
    activeFelt: 'emerald',
    unlockedFelts: { emerald: true },
    activeCardBack: 'navy',
    unlockedCardBacks: { navy: true },
    streak: 0,
    bestStreak: 0,
    bankBreaks: 0,
    crownTokens: 0,
    totalCrownTokensEarned: 0,
    totalResortChipsEarned: 0,
    shoeShieldUsed: false,
    perks: { natural2to1: 0, freeDouble: 0, streakShield: 0, sideBetVip: 0, splitMastery: 0, goldenComp: 0 },
    resort: { skyLounge: 0, highLimitVault: 0, privateJet: 0, grandTheater: 0, solisPenthouse: 0 },
    lastMainBet: 25,
    lastPpBet: 0,
    last213Bet: 0,
    stats: { hands: 0, wins: 0, losses: 0, pushes: 0, blackjacks: 0, sideWins: 0, biggestHand: 0, netProfit: 0 },
    bigHands: [],
  };
}

function hydrateBlackjackState(raw, modernWonderBuilt) {
  const def = defaultBlackjackState();
  const p = (raw && typeof raw === 'object') ? raw : {};
  const claimed = { ...def.claimedMasteryByEra };
  if (p.claimedMasteryByEra && typeof p.claimedMasteryByEra === 'object') {
    for (const id of ERA_ORDER) {
      const v = Number(p.claimedMasteryByEra[id]);
      claimed[id] = Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
    }
  }
  const unlockedTables = { downtown: true, ...(p.unlockedTables || {}) };
  const unlockedFelts = { emerald: true, ...(p.unlockedFelts || {}) };
  const unlockedCardBacks = { navy: true, ...(p.unlockedCardBacks || {}) };
  const activeTable = unlockedTables[p.activeTable] ? p.activeTable : 'downtown';
  const activeFelt = unlockedFelts[p.activeFelt] ? p.activeFelt : 'emerald';
  const activeCardBack = unlockedCardBacks[p.activeCardBack] ? p.activeCardBack : 'navy';
  const bankBreaks = Math.max(0, Math.floor(Number(p.bankBreaks) || 0));
  const hasCrownField = typeof p.crownTokens === 'number' && Number.isFinite(p.crownTokens);
  const crownTokens = hasCrownField ? Math.max(0, Math.floor(p.crownTokens)) : bankBreaks;
  const totalCrownTokensEarned = (typeof p.totalCrownTokensEarned === 'number' && Number.isFinite(p.totalCrownTokensEarned))
    ? Math.max(crownTokens, Math.floor(p.totalCrownTokensEarned))
    : bankBreaks;
  const perks = { ...def.perks };
  if (p.perks && typeof p.perks === 'object') {
    for (const defP of VIP_PERKS) {
      const v = Math.floor(Number(p.perks[defP.id]) || 0);
      perks[defP.id] = Math.max(0, Math.min(defP.max, v));
    }
  }
  const resort = { ...def.resort };
  if (p.resort && typeof p.resort === 'object') {
    for (const defW of RESORT_WINGS) {
      const v = Math.floor(Number(p.resort[defW.id]) || 0);
      resort[defW.id] = Math.max(0, Math.min(defW.max, v));
    }
  }
  return {
    ...def,
    unlocked: Boolean(p.unlocked || modernWonderBuilt),
    chips: Math.max(0, Number(p.chips) || 0),
    totalMasteryChipsEarned: Math.max(0, Number(p.totalMasteryChipsEarned) || 0),
    welcomeCompClaimed: Boolean(p.welcomeCompClaimed),
    claimedMasteryByEra: claimed,
    activeTable,
    unlockedTables,
    activeFelt,
    unlockedFelts,
    activeCardBack,
    unlockedCardBacks,
    streak: Math.max(0, Math.floor(Number(p.streak) || 0)),
    bestStreak: Math.max(0, Math.floor(Number(p.bestStreak) || 0)),
    bankBreaks,
    crownTokens,
    totalCrownTokensEarned,
    totalResortChipsEarned: Math.max(0, Number(p.totalResortChipsEarned) || 0),
    shoeShieldUsed: Boolean(p.shoeShieldUsed),
    perks,
    resort,
    lastMainBet: Math.max(0, Number(p.lastMainBet) || 0),
    lastPpBet: Math.max(0, Number(p.lastPpBet) || 0),
    last213Bet: Math.max(0, Number(p.last213Bet) || 0),
    stats: { ...def.stats, ...(p.stats || {}) },
    bigHands: Array.isArray(p.bigHands) ? p.bigHands.slice(0, 20) : [],
  };
}

function defaultVideoPokerState() {
  return {
    activeVariant: 'job',
    unlockedVariants: { job: true },
    activeMode: 'classic',
    unlockedModes: { classic: true },
    activePlayCount: 1,
    unlockedPlayCounts: { 1: true },
    denomIdx: 0,
    autoHold: false,
    uxMults: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    uxMultsByKey: {},
    stats: {
      hands: 0,
      deals: 0,
      wins: 0,
      quads: 0,
      royals: 0,
      dreamCards: 0,
      stpHits: 0,
      doubleWins: 0,
      biggestWin: 0,
      netProfit: 0,
    },
    bigHands: [],
  };
}

function hydrateVideoPokerState(raw) {
  const def = defaultVideoPokerState();
  const p = (raw && typeof raw === 'object') ? raw : {};
  const validVarIds = new Set(VP_VARIANTS.map((v) => v.id));
  const validModeIds = new Set(VP_MODES.map((m) => m.id));
  const validCounts = new Set(VP_PLAY_COUNTS.map((c) => c.count));

  const unlockedVariants = { job: true };
  if (p.unlockedVariants && typeof p.unlockedVariants === 'object') {
    for (const [k, v] of Object.entries(p.unlockedVariants)) {
      if (v && validVarIds.has(k)) unlockedVariants[k] = true;
    }
  }
  const activeVariant = unlockedVariants[p.activeVariant] ? p.activeVariant : 'job';

  const unlockedModes = { classic: true };
  if (p.unlockedModes && typeof p.unlockedModes === 'object') {
    for (const [k, v] of Object.entries(p.unlockedModes)) {
      if (v && validModeIds.has(k)) unlockedModes[k] = true;
    }
  }
  const activeMode = unlockedModes[p.activeMode] ? p.activeMode : 'classic';

  const unlockedPlayCounts = { 1: true };
  if (p.unlockedPlayCounts && typeof p.unlockedPlayCounts === 'object') {
    for (const [k, v] of Object.entries(p.unlockedPlayCounts)) {
      const n = Number(k);
      if (v && validCounts.has(n)) unlockedPlayCounts[n] = true;
    }
  }
  const reqCount = Number(p.activePlayCount);
  const activePlayCount = unlockedPlayCounts[reqCount] ? reqCount : 1;

  const denomIdx = (typeof p.denomIdx === 'number' && Number.isFinite(p.denomIdx))
    ? Math.max(0, Math.min(5, Math.floor(p.denomIdx)))
    : 0;

  const uxMults = Array.from({ length: 10 }, (_, i) => {
    const v = Number(Array.isArray(p.uxMults) ? p.uxMults[i] : 1);
    return (Number.isFinite(v) && v >= 1 && v <= 12) ? Math.floor(v) : 1;
  });
  const uxMultsByKey = {};
  if (p.uxMultsByKey && typeof p.uxMultsByKey === 'object') {
    for (const [k, arr] of Object.entries(p.uxMultsByKey)) {
      if (Array.isArray(arr)) {
        uxMultsByKey[k] = Array.from({ length: 10 }, (_, i) => {
          const v = Number(arr[i]);
          return (Number.isFinite(v) && v >= 1 && v <= 12) ? Math.floor(v) : 1;
        });
      }
    }
  }

  return {
    ...def,
    activeVariant,
    unlockedVariants,
    activeMode,
    unlockedModes,
    activePlayCount,
    unlockedPlayCounts,
    denomIdx,
    autoHold: Boolean(p.autoHold),
    uxMults,
    uxMultsByKey,
    stats: { ...def.stats, ...(p.stats && typeof p.stats === 'object' ? p.stats : {}) },
    bigHands: Array.isArray(p.bigHands) ? p.bigHands.slice(0, 20) : [],
  };
}

function defaultRouletteState() {
  return {
    activeRule: 'american',
    unlockedRules: { american: true },
    activeWheelCount: 1,
    unlockedWheelCounts: { 1: true },
    activeLightning: 'classic',
    unlockedLightning: { classic: true },
    chipIdx: 0,
    autoRebet: false,
    lastBets: {},
    stats: {
      spins: 0,
      wins: 0,
      lightningHits: 0,
      biggestWin: 0,
      netProfit: 0,
    },
    bigSpins: [],
  };
}

function hydrateRouletteState(raw) {
  const def = defaultRouletteState();
  const p = (raw && typeof raw === 'object') ? raw : {};
  const validRules = new Set(RL_RULES.map((r) => r.id));
  const validCounts = new Set(RL_WHEEL_COUNTS.map((c) => c.count));
  const validLight = new Set(RL_LIGHTNING_TIERS.map((t) => t.id));

  const unlockedRules = { american: true };
  if (p.unlockedRules && typeof p.unlockedRules === 'object') {
    for (const [k, v] of Object.entries(p.unlockedRules)) if (v && validRules.has(k)) unlockedRules[k] = true;
  }
  const activeRule = unlockedRules[p.activeRule] ? p.activeRule : 'american';

  const unlockedWheelCounts = { 1: true };
  if (p.unlockedWheelCounts && typeof p.unlockedWheelCounts === 'object') {
    for (const [k, v] of Object.entries(p.unlockedWheelCounts)) {
      const n = Number(k);
      if (v && validCounts.has(n)) unlockedWheelCounts[n] = true;
    }
  }
  const reqCount = Number(p.activeWheelCount);
  const activeWheelCount = unlockedWheelCounts[reqCount] ? reqCount : 1;

  const unlockedLightning = { classic: true };
  if (p.unlockedLightning && typeof p.unlockedLightning === 'object') {
    for (const [k, v] of Object.entries(p.unlockedLightning)) if (v && validLight.has(k)) unlockedLightning[k] = true;
  }
  const activeLightning = unlockedLightning[p.activeLightning] ? p.activeLightning : 'classic';

  const chipIdx = (typeof p.chipIdx === 'number' && Number.isFinite(p.chipIdx))
    ? Math.max(0, Math.min(4, Math.floor(p.chipIdx)))
    : 0;
  const lastBets = {};
  if (p.lastBets && typeof p.lastBets === 'object') {
    for (const [k, v] of Object.entries(p.lastBets)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) lastBets[k] = Math.round(n);
    }
  }

  return {
    ...def,
    activeRule,
    unlockedRules,
    activeWheelCount,
    unlockedWheelCounts,
    activeLightning,
    unlockedLightning,
    chipIdx,
    autoRebet: Boolean(p.autoRebet),
    lastBets,
    stats: { ...def.stats, ...(p.stats && typeof p.stats === 'object' ? p.stats : {}) },
    bigSpins: Array.isArray(p.bigSpins) ? p.bigSpins.slice(0, 20) : [],
  };
}

function defaultBaccaratState() {
  return {
    activeTable: 'classic',
    unlockedTables: { classic: true },
    chipIdx: 0,
    squeezeOn: true,
    lastBets: {},
    history: [],
    stats: {
      hands: 0,
      wins: 0,
      ties: 0,
      naturals: 0,
      dragon7s: 0,
      panda8s: 0,
      lightningHits: 0,
      biggestWin: 0,
      netProfit: 0,
    },
    bigHands: [],
  };
}

function hydrateBaccaratState(raw) {
  const def = defaultBaccaratState();
  const p = (raw && typeof raw === 'object') ? raw : {};
  const validIds = new Set(BC_TABLES.map((t) => t.id));
  const unlockedTables = { classic: true };
  if (p.unlockedTables && typeof p.unlockedTables === 'object') {
    for (const [k, v] of Object.entries(p.unlockedTables)) if (v && validIds.has(k)) unlockedTables[k] = true;
  }
  const activeTable = unlockedTables[p.activeTable] ? p.activeTable : 'classic';
  const chipIdx = (typeof p.chipIdx === 'number' && Number.isFinite(p.chipIdx))
    ? Math.max(0, Math.min(4, Math.floor(p.chipIdx)))
    : 0;
  const lastBets = {};
  if (p.lastBets && typeof p.lastBets === 'object') {
    for (const [k, v] of Object.entries(p.lastBets)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) lastBets[k] = Math.round(n);
    }
  }
  return {
    ...def,
    activeTable,
    unlockedTables,
    chipIdx,
    squeezeOn: p.squeezeOn !== false,
    lastBets,
    history: Array.isArray(p.history) ? p.history.slice(-60) : [],
    stats: { ...def.stats, ...(p.stats && typeof p.stats === 'object' ? p.stats : {}) },
    bigHands: Array.isArray(p.bigHands) ? p.bigHands.slice(0, 20) : [],
  };
}

function defaultCrapsState() {
  return {
    activeTable: 'downtown',
    unlockedTables: { downtown: true },
    chipIdx: 0,
    lastBets: {},
    stats: {
      rolls: 0,
      pointsMade: 0,
      sevenOuts: 0,
      hardways: 0,
      fireHits: 0,
      bestShooterPts: 0,
      biggestWin: 0,
      netProfit: 0,
    },
    bigRolls: [],
  };
}

function hydrateCrapsState(raw) {
  const def = defaultCrapsState();
  const p = (raw && typeof raw === 'object') ? raw : {};
  const validIds = new Set(CR_TABLES.map((t) => t.id));
  const unlockedTables = { downtown: true };
  if (p.unlockedTables && typeof p.unlockedTables === 'object') {
    for (const [k, v] of Object.entries(p.unlockedTables)) if (v && validIds.has(k)) unlockedTables[k] = true;
  }
  const activeTable = unlockedTables[p.activeTable] ? p.activeTable : 'downtown';
  const chipIdx = (typeof p.chipIdx === 'number' && Number.isFinite(p.chipIdx))
    ? Math.max(0, Math.min(4, Math.floor(p.chipIdx)))
    : 0;
  const lastBets = {};
  if (p.lastBets && typeof p.lastBets === 'object') {
    for (const [k, v] of Object.entries(p.lastBets)) {
      const n = Number(v);
      if (Number.isFinite(n) && n > 0) lastBets[k] = Math.round(n);
    }
  }
  return {
    ...def,
    activeTable,
    unlockedTables,
    chipIdx,
    lastBets,
    stats: { ...def.stats, ...(p.stats && typeof p.stats === 'object' ? p.stats : {}) },
    bigRolls: Array.isArray(p.bigRolls) ? p.bigRolls.slice(0, 20) : [],
  };
}

function defaultResortHubState(bankBreaks = 0) {
  return {
    megabucks: getMegabucksSeed(bankBreaks),
    megabucksWins: 0,
    megabucksBiggest: 0,
    goldenTickets: 0,
    wheelSpins: 0,
    wheelSlotBoostPct: 0,
    missionsCompleted: 0,
    missions: rollResortMissions([], 3),
    recentWinners: [],
    clubPoints: 0,
    clubClaimedTier: 0,
    lossRebateBank: 0,
    freeBonusVouchers: 0,
    totalRebateClaimed: 0,
  };
}

function hydrateResortHubState(raw, bankBreaks = 0) {
  const p = (raw && typeof raw === 'object') ? raw : {};
  const seed = getMegabucksSeed(bankBreaks);
  const validMids = new Set(RESORT_MISSION_POOL.map((m) => m.id));
  const seen = new Set();
  const missions = [];
  if (Array.isArray(p.missions)) {
    for (const item of p.missions) {
      if (item && validMids.has(item.id) && !seen.has(item.id) && missions.length < 3) {
        seen.add(item.id);
        missions.push({ id: item.id, prog: Math.max(0, Math.floor(Number(item.prog) || 0)) });
      }
    }
  }
  if (missions.length < 3) {
    const extra = rollResortMissions([...seen], 3 - missions.length);
    for (const m of extra) missions.push(m);
  }
  return {
    megabucks: Math.max(seed, Number(p.megabucks) || seed),
    megabucksWins: Math.max(0, Math.floor(Number(p.megabucksWins) || 0)),
    megabucksBiggest: Math.max(0, Number(p.megabucksBiggest) || 0),
    goldenTickets: Math.max(0, Math.floor(Number(p.goldenTickets) || 0)),
    wheelSpins: Math.max(0, Math.floor(Number(p.wheelSpins) || 0)),
    wheelSlotBoostPct: Math.max(0, Number(p.wheelSlotBoostPct) || 0),
    missionsCompleted: Math.max(0, Math.floor(Number(p.missionsCompleted) || 0)),
    missions,
    recentWinners: Array.isArray(p.recentWinners) ? p.recentWinners.slice(0, 12) : [],
    clubPoints: Math.max(0, Math.floor(Number(p.clubPoints) || 0)),
    clubClaimedTier: Math.max(0, Math.min(4, Math.floor(Number(p.clubClaimedTier) || 0))),
    lossRebateBank: Math.max(0, Number(p.lossRebateBank) || 0),
    freeBonusVouchers: Math.max(0, Math.floor(Number(p.freeBonusVouchers) || 0)),
    totalRebateClaimed: Math.max(0, Number(p.totalRebateClaimed) || 0),
  };
}

function defaultRootState() {
  return {
    version: 5,
    activeEra: 'egypt',
    inBlackjack: false,
    casinoGame: 'blackjack',
    unlockedEras: { egypt: true, greece: false, rome: false, norse: false, camelot: false, industrial: false, wwii: false, apollo: false, modern: false },
    wonders: { egypt: false, greece: false, rome: false, norse: false, camelot: false, industrial: false, wwii: false, apollo: false, modern: false },
    blackjack: defaultBlackjackState(),
    videopoker: defaultVideoPokerState(),
    roulette: defaultRouletteState(),
    baccarat: defaultBaccaratState(),
    craps: defaultCrapsState(),
    resortHub: defaultResortHubState(0),
    autoPatronOn: false,
    bonusBuysTotal: 0,
    pantheon: { points: 0, totalPoints: 0, nodes: {} },
    trophies: {},
    autoStops: { onBonus: false, onBigWin: false, onPrestige: false },
    bigHits: [],
    scientific: false,
    soundOn: true,
    hapticsOn: true,
    widescreenMode: 'auto',
    masterVol: 0.75,
    lowFx: false,
    wakeLockOn: true,
    mobileSwipesOn: true,
    mobileControlsExpanded: false,
    autoClaimBounties: false,
    autoBuyUpgrades: false,
    cabinetSkin: 'default',
    pantheonFilter: 'all',
    spinSpeedIdx: 2,
    bonusSpeedIdx: 2,
    bonusMode: 'interactive',
    buyMode: '1',
    eras: {
      egypt: defaultEraState('egypt'),
      greece: defaultEraState('greece'),
      rome: defaultEraState('rome'),
      norse: defaultEraState('norse'),
      camelot: defaultEraState('camelot'),
      industrial: defaultEraState('industrial'),
      wwii: defaultEraState('wwii'),
      apollo: defaultEraState('apollo'),
      modern: defaultEraState('modern'),
    },
    lastSavedAt: Date.now(),
  };
}

function hydrateRootState(p) {
  const def = defaultRootState();
  if (!p || typeof p !== 'object') return def;

  // Seamless migration from single-era v3 Egypt saves!
  if (!p.eras && typeof p.credits === 'number') {
    const egypt = hydrateEraState('egypt', p);
    const retroPts = Math.max(0, (egypt.ascensions || 0) * 2);
    const out = {
      ...def,
      scientific: Boolean(p.scientific),
      soundOn: p.soundOn !== false,
      buyMode: p.buyMode || '1',
      trophies: { ...(p.trophies || {}) },
      pantheon: { points: retroPts, totalPoints: retroPts, nodes: {} },
      eras: {
        egypt,
        greece: defaultEraState('greece'),
        rome: defaultEraState('rome'),
        norse: defaultEraState('norse'),
        camelot: defaultEraState('camelot'),
        industrial: defaultEraState('industrial'),
        wwii: defaultEraState('wwii'),
        apollo: defaultEraState('apollo'),
        modern: defaultEraState('modern'),
      },
      lastSavedAt: p.lastSavedAt || Date.now(),
    };
    return out;
  }

  const eras = {
    egypt: hydrateEraState('egypt', p.eras?.egypt),
    greece: hydrateEraState('greece', p.eras?.greece),
    rome: hydrateEraState('rome', p.eras?.rome),
    norse: hydrateEraState('norse', p.eras?.norse),
    camelot: hydrateEraState('camelot', p.eras?.camelot),
    industrial: hydrateEraState('industrial', p.eras?.industrial),
    wwii: hydrateEraState('wwii', p.eras?.wwii),
    apollo: hydrateEraState('apollo', p.eras?.apollo),
    modern: hydrateEraState('modern', p.eras?.modern),
  };
  const wonders = {
    egypt: Boolean(p.wonders?.egypt),
    greece: Boolean(p.wonders?.greece),
    rome: Boolean(p.wonders?.rome),
    norse: Boolean(p.wonders?.norse),
    camelot: Boolean(p.wonders?.camelot),
    industrial: Boolean(p.wonders?.industrial),
    wwii: Boolean(p.wonders?.wwii),
    apollo: Boolean(p.wonders?.apollo),
    modern: Boolean(p.wonders?.modern),
  };
  const unlockedEras = {
    egypt: true,
    greece: Boolean(p.unlockedEras?.greece || wonders.egypt),
    rome: Boolean(p.unlockedEras?.rome || wonders.greece),
    norse: Boolean(p.unlockedEras?.norse || wonders.rome),
    camelot: Boolean(p.unlockedEras?.camelot || wonders.norse),
    industrial: Boolean(p.unlockedEras?.industrial || wonders.camelot),
    wwii: Boolean(p.unlockedEras?.wwii || wonders.industrial),
    apollo: Boolean(p.unlockedEras?.apollo || wonders.wwii),
    modern: Boolean(p.unlockedEras?.modern || wonders.apollo),
  };
  const activeEra = (ERA_ORDER.includes(p.activeEra) && unlockedEras[p.activeEra]) ? p.activeEra : 'egypt';
  const pan = p.pantheon || {};
  const stops = p.autoStops || {};
  return {
    ...def,
    version: 5,
    activeEra,
    unlockedEras,
    wonders,
    pantheon: {
      points: typeof pan.points === 'number' ? pan.points : 0,
      totalPoints: typeof pan.totalPoints === 'number' ? pan.totalPoints : (typeof pan.points === 'number' ? pan.points : 0),
      nodes: { ...(pan.nodes || {}) },
    },
    trophies: { ...(p.trophies || {}) },
    autoStops: {
      onBonus: Boolean(stops.onBonus),
      onBigWin: Boolean(stops.onBigWin),
      onPrestige: Boolean(stops.onPrestige),
    },
    bigHits: Array.isArray(p.bigHits) ? p.bigHits.slice(0, 20) : [],
    scientific: Boolean(p.scientific),
    soundOn: p.soundOn !== false,
    hapticsOn: typeof p.hapticsOn === 'boolean' ? p.hapticsOn : true,
    widescreenMode: (p.widescreenMode === 'wide' || p.widescreenMode === 'classic') ? p.widescreenMode : 'auto',
    masterVol: (typeof p.masterVol === 'number' && p.masterVol >= 0 && p.masterVol <= 1) ? p.masterVol : 0.75,
    lowFx: Boolean(p.lowFx),
    wakeLockOn: p.wakeLockOn !== false,
    mobileSwipesOn: p.mobileSwipesOn !== false,
    mobileControlsExpanded: Boolean(p.mobileControlsExpanded),
    autoClaimBounties: Boolean(p.autoClaimBounties),
    autoBuyUpgrades: Boolean(p.autoBuyUpgrades),
    cabinetSkin: typeof p.cabinetSkin === 'string' ? p.cabinetSkin : 'default',
    pantheonFilter: typeof p.pantheonFilter === 'string' ? p.pantheonFilter : 'all',
    spinSpeedIdx: (typeof p.spinSpeedIdx === 'number' && p.spinSpeedIdx >= 0 && p.spinSpeedIdx <= 4) ? Math.round(p.spinSpeedIdx) : 2,
    bonusSpeedIdx: (typeof p.bonusSpeedIdx === 'number' && p.bonusSpeedIdx >= 0 && p.bonusSpeedIdx <= 4) ? Math.round(p.bonusSpeedIdx) : 2,
    bonusMode: (p.bonusMode === 'autoWatch' || p.bonusMode === 'fast' || p.bonusMode === 'interactive')
      ? p.bonusMode
      : (eras[activeEra]?.fastBonusOn ? 'fast' : 'interactive'),
    buyMode: (p.buyMode === '5' || p.buyMode === 'all') ? p.buyMode : '1',
    blackjack: hydrateBlackjackState(p.blackjack, wonders.modern),
    videopoker: hydrateVideoPokerState(p.videopoker),
    roulette: hydrateRouletteState(p.roulette),
    baccarat: hydrateBaccaratState(p.baccarat),
    craps: hydrateCrapsState(p.craps),
    resortHub: hydrateResortHubState(p.resortHub, Number(p.blackjack?.bankBreaks) || 0),
    autoPatronOn: Boolean(p.autoPatronOn),
    bonusBuysTotal: Math.max(0, Math.floor(Number(p.bonusBuysTotal) || 0)),
    casinoGame: ['blackjack', 'videopoker', 'roulette', 'baccarat', 'craps'].includes(p.casinoGame) ? p.casinoGame : 'blackjack',
    inBlackjack: Boolean((p.inBlackjack || ['blackjack', 'videopoker', 'roulette', 'baccarat', 'craps'].includes(p.activeEra)) && (p.blackjack?.unlocked || wonders.modern)),
    eras,
    lastSavedAt: p.lastSavedAt || Date.now(),
  };
}

function loadRootState() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) return hydrateRootState(JSON.parse(raw));
    }
  } catch {}
  return defaultRootState();
}

let rootState = loadRootState();
let state = rootState.eras[rootState.activeEra];

function setRootState(next) {
  rootState = next;
  state = rootState.eras[rootState.activeEra];
}

function setActiveEraState(nextEraId) {
  state = rootState.eras[nextEraId];
}

let saveDebounceTimer = null;
function saveState() {
  if (saveDebounceTimer) { clearTimeout(saveDebounceTimer); saveDebounceTimer = null; }
  rootState.lastSavedAt = Date.now();
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rootState));
    }
  } catch {}
}
function scheduleSaveState(delayMs = 420) {
  if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(saveState, delayMs);
}

const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
function fmtNum(n, decimals = 2) {
  if (!Number.isFinite(n)) return '0';
  const neg = n < 0;
  const v = Math.abs(n);
  if (v < 1000) {
    const str = (decimals === 0 || v >= 100) ? Math.round(v).toString() : v >= 10 ? v.toFixed(1) : v.toFixed(decimals);
    return (neg ? '-' : '') + str;
  }
  if (rootState.scientific) return (neg ? '-' : '') + v.toExponential(2).replace('+', '');
  const tier = Math.min(SUFFIXES.length - 1, Math.floor(Math.log10(v) / 3));
  const scaled = v / Math.pow(1000, tier);
  const d = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
  return (neg ? '-' : '') + scaled.toFixed(d) + SUFFIXES[tier];
}


function encodeSaveCode(obj) {
  const json = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(json);
  if (typeof btoa === 'function') {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'SOLIS1:' + btoa(bin);
  }
  return 'SOLIS1:' + globalThis.Buffer.from(bytes).toString('base64');
}

function decodeSaveCodeOrJson(raw) {
  const txt = (raw || '').trim();
  if (txt.startsWith('SOLIS1:')) {
    const b64 = txt.slice(7);
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return JSON.parse(new TextDecoder().decode(bytes));
    }
    return JSON.parse(globalThis.Buffer.from(b64, 'base64').toString('utf8'));
  }
  return JSON.parse(txt);
}


const SAVE_SLOT_KEYS = ['solis_clicker_slot_1', 'solis_clicker_slot_2', 'solis_clicker_slot_3'];

function getSaveSlotMeta(idx) {
  const key = SAVE_SLOT_KEYS[idx];
  if (!key || typeof window === 'undefined' || !window.localStorage) return { empty: true };
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return { empty: true };
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return { empty: true };
    const activeEra = p.activeEra || 'egypt';
    const eraAsc = p.eras?.[activeEra]?.ascensions || 0;
    return {
      empty: false,
      savedAt: p.lastSavedAt || 0,
      activeEra,
      ascensions: eraAsc,
      chips: Number(p.blackjack?.chips) || 0,
      totalTrophies: Object.keys(p.trophies || {}).length,
      inBlackjack: Boolean(p.inBlackjack),
      casinoGame: p.casinoGame || 'blackjack',
    };
  } catch {
    return { empty: true };
  }
}

function saveRootToSlot(idx, rs = rootState) {
  const key = SAVE_SLOT_KEYS[idx];
  if (!key || typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const snap = { ...rs, lastSavedAt: Date.now() };
    window.localStorage.setItem(key, JSON.stringify(snap));
    return true;
  } catch {
    return false;
  }
}

function loadRootFromSlot(idx) {
  const key = SAVE_SLOT_KEYS[idx];
  if (!key || typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function clearSaveSlot(idx) {
  const key = SAVE_SLOT_KEYS[idx];
  if (!key || typeof window === 'undefined' || !window.localStorage) return false;
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export {
  SAVE_SLOT_KEYS,
  STORAGE_KEY,
  SUFFIXES,
  clearSaveSlot,
  decodeSaveCodeOrJson,
  defaultBlackjackState,
  defaultVideoPokerState,
  defaultRouletteState,
  defaultBaccaratState,
  defaultCrapsState,
  defaultResortHubState,
  defaultEraState,
  defaultRootState,
  encodeSaveCode,
  fmtNum,
  getSaveSlotMeta,
  hydrateBlackjackState,
  hydrateVideoPokerState,
  hydrateRouletteState,
  hydrateBaccaratState,
  hydrateCrapsState,
  hydrateResortHubState,
  hydrateEraState,
  hydrateRootState,
  loadRootFromSlot,
  loadRootState,
  rootState,
  saveRootToSlot,
  saveState,
  scheduleSaveState,
  setActiveEraState,
  setRootState,
  state,
};
