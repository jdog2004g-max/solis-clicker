import {
  SolisMath as M,
  WILD_STEPS,
  csprngInt,
  getEffectiveVolatility,
  getPantheonBonuses,
} from '../math/index.js';
import {
  GREECE_REG, GREECE_REG_SET, GREECE_SYM_META, GREECE_PAYTABLE, GREECE_JACKPOTS, GREECE_PEARL_LUT,
  GREECE_SANCTUMS, GREECE_LADDER, GREECE_UPGRADES, GREECE_BOUNTIES, ORIG_GREECE_STRIPS,
  isGreeceScatter, isGreeceWild,
  ROME_REG, ROME_REG_SET, ROME_SYM_META, ROME_PAYTABLE, ROME_JACKPOTS, ROME_DENARIUS_LUT,
  ROME_SANCTUMS, ROME_LADDER, ROME_UPGRADES, ROME_BOUNTIES, ORIG_ROME_STRIPS,
  isRomeScatter, isRomeWild,
  NORSE_REG, NORSE_REG_SET, NORSE_SYM_META, NORSE_PAYTABLE, NORSE_JACKPOTS, NORSE_ORB_LUT,
  NORSE_SANCTUMS, NORSE_LADDER, NORSE_UPGRADES, NORSE_BOUNTIES, ORIG_NORSE_STRIPS,
  isNorseScatter, isNorseWild,
  CAMELOT_REG, CAMELOT_REG_SET, CAMELOT_SYM_META, CAMELOT_PAYTABLE, CAMELOT_JACKPOTS, CAMELOT_SOV_LUT,
  CAMELOT_SANCTUMS, CAMELOT_LADDER, CAMELOT_UPGRADES, CAMELOT_BOUNTIES, ORIG_CAMELOT_STRIPS,
  isCamelotScatter, isCamelotWild,
} from './data-ancient.js';
import {
  IND_REG, IND_REG_SET, IND_SYM_META, IND_PAYTABLE, IND_JACKPOTS, IND_BULLION_LUT,
  IND_SANCTUMS, IND_LADDER, IND_UPGRADES, IND_BOUNTIES, ORIG_IND_STRIPS,
  isIndustrialScatter, isIndustrialWild,
  WWII_REG, WWII_REG_SET, WWII_SYM_META, WWII_PAYTABLE, WWII_JACKPOTS, WWII_BOND_LUT,
  WWII_SANCTUMS, WWII_LADDER, WWII_UPGRADES, WWII_BOUNTIES, ORIG_WWII_STRIPS,
  isWwiiScatter, isWwiiWild,
  APOLLO_REG, APOLLO_REG_SET, APOLLO_SYM_META, APOLLO_PAYTABLE, APOLLO_JACKPOTS, APOLLO_POD_LUT,
  APOLLO_SANCTUMS, APOLLO_LADDER, APOLLO_UPGRADES, APOLLO_BOUNTIES, ORIG_APOLLO_STRIPS,
  isApolloScatter, isApolloWild,
  MODERN_REG, MODERN_REG_SET, MODERN_SYM_META, MODERN_PAYTABLE, MODERN_JACKPOTS, MODERN_ORB_LUT,
  MODERN_SANCTUMS, MODERN_LADDER, MODERN_UPGRADES, MODERN_BOUNTIES, ORIG_MODERN_STRIPS,
  isModernScatter, isModernWild,
} from './data-modern.js';

/* =========================================================================
   ERA THRESHOLDS & MILESTONES
   ========================================================================= */
function getEraPrestigeThreshold(eraId, asc) {
  if (eraId === 'egypt') return M.getPrestigeThreshold(asc);
  if (eraId === 'greece') {
    if (asc === 0) return 1500;
    if (asc === 1) return 400000;
    if (asc === 2) return 400000000000;
    if (asc === 3) return 15000000000000;
    return Math.round(300000000000000 * Math.pow(5.5, asc - 4));
  }
  if (eraId === 'rome') {
    if (asc === 0) return 7500;
    if (asc === 1) return 10000000;
    if (asc === 2) return 1500000000000;
    if (asc === 3) return 100000000000000;
    return Math.round(750000000000000 * Math.pow(5.5, asc - 4));
  }
  if (eraId === 'norse') {
    if (asc === 0) return 30000;
    if (asc === 1) return 12000000;
    if (asc === 2) return 3000000000000;
    if (asc === 3) return 200000000000000;
    return Math.round(2000000000000000 * Math.pow(5.5, asc - 4));
  }
  if (eraId === 'camelot') {
    if (asc === 0) return 5500;
    if (asc === 1) return 550000;
    if (asc === 2) return 40000000000;
    if (asc === 3) return 15000000000000;
    return Math.round(300000000000000 * Math.pow(6.0, asc - 4));
  }
  if (eraId === 'industrial') {
    if (asc === 0) return 400000;
    if (asc === 1) return 400000000;
    if (asc === 2) return 20000000000000;
    if (asc === 3) return 1200000000000000;
    return Math.round(15000000000000000 * Math.pow(6.0, asc - 4));
  }
  if (eraId === 'wwii') {
    if (asc === 0) return 300000;
    if (asc === 1) return 120000000;
    if (asc === 2) return 40000000000000;
    if (asc === 3) return 3000000000000000;
    return Math.round(55000000000000000 * Math.pow(6.5, asc - 4));
  }
  if (eraId === 'modern') {
    if (asc === 0) return 12000000;
    if (asc === 1) return 110000000000;
    if (asc === 2) return 7500000000000000;
    if (asc === 3) return 220000000000000000;
    return Math.round(4800000000000000000 * Math.pow(6.5, asc - 4));
  }
  if (asc === 0) return 4000000;
  if (asc === 1) return 30000000000;
  if (asc === 2) return 2000000000000000;
  if (asc === 3) return 55000000000000000;
  return Math.round(1200000000000000000 * Math.pow(6.5, asc - 4));
}

function getEraPrestigeMilestone(eraId, asc, runFeats) {
  if (eraId === 'egypt') return M.getPrestigeMilestone(asc, runFeats);
  const f = runFeats || {};
  if (eraId === 'greece') {
    if (asc === 0) return { label: 'Hit a 3+ Cascade Chain 3× this run', cur: f.cascades3 || 0, req: 3 };
    if (asc === 1) return { label: 'Complete 3 Poseidon Collectors this run', cur: f.vaults || 0, req: 3 };
    if (asc === 2) return { label: 'Trigger 3 Olympus Free Spins this run', cur: f.freeSpins || 0, req: 3 };
    if (asc === 3) return { label: 'Spin 3 Oracle Wheels of Fate this run', cur: f.wheels || 0, req: 3 };
    if (asc === 4) return { label: 'Complete 2 Labyrinths of Crete this run', cur: f.labyrinths || 0, req: 2 };
    const reqB = 2 + Math.min(3, asc - 4);
    return { label: `Olympian Mastery: Complete ${reqB} Bonuses (Vault / FS)`, cur: (f.vaults || 0) + (f.freeSpins || 0), req: reqB };
  }
  if (eraId === 'rome') {
    if (asc === 0) return { label: 'Win 3 Gladiator Duels (5×+ Wild) this run', cur: f.duels5x || 0, req: 3 };
    if (asc === 1) return { label: 'Complete 3 Caesar’s Triumphs this run', cur: f.vaults || 0, req: 3 };
    if (asc === 2) return { label: 'Trigger 3 Colosseum Battles this run', cur: f.freeSpins || 0, req: 3 };
    if (asc === 3) return { label: 'Complete 3 Chariot Races this run', cur: f.races || 0, req: 3 };
    if (asc === 4) return { label: 'Trigger 4 Colosseum Battles this run', cur: f.freeSpins || 0, req: 4 };
    const reqB = 2 + Math.min(3, asc - 4);
    return { label: `Imperial Mastery: Complete ${reqB} Bonuses (Vault / FS)`, cur: (f.vaults || 0) + (f.freeSpins || 0), req: reqB };
  }
  if (eraId === 'camelot') {
    if (asc === 0) return { label: 'Reveal 4 Knight Mystery Shield wins this run', cur: f.mysteryHits || 0, req: 4 };
    if (asc === 1) return { label: 'Complete 3 Dragon’s Hoards this run', cur: f.vaults || 0, req: 3 };
    if (asc === 2) return { label: 'Trigger 3 Siege of Camelot FS this run', cur: f.freeSpins || 0, req: 3 };
    if (asc === 3) return { label: 'Complete 3 Royal Jousting Tournaments', cur: f.jousts || 0, req: 3 };
    if (asc === 4) return { label: 'Defeat 2 Dragon’s Lair Boss Chests this run', cur: f.lairs || 0, req: 2 };
    const reqB = 2 + Math.min(3, asc - 4);
    return { label: `Chivalry Mastery: Complete ${reqB} Bonuses (Vault / FS)`, cur: (f.vaults || 0) + (f.freeSpins || 0), req: reqB };
  }
  if (eraId === 'industrial') {
    if (asc === 0) return { label: 'Land 4 winning Brass Gear Multiplier tumbles', cur: f.gearWins || 0, req: 4 };
    if (asc === 1) return { label: 'Complete 3 Iron Foundry Hold & Spins this run', cur: f.vaults || 0, req: 3 };
    if (asc === 2) return { label: 'Trigger 3 Grand Steamworks Free Spins this run', cur: f.freeSpins || 0, req: 3 };
    if (asc === 3) return { label: 'Complete 3 Transcontinental Rail Races', cur: f.railRaces || 0, req: 3 };
    if (asc === 4) return { label: 'Crack 2 Tycoon Vault Heists this run', cur: f.vaultHeists || 0, req: 2 };
    const reqB = 2 + Math.min(3, asc - 4);
    return { label: `Ironworks Mastery: Complete ${reqB} Bonuses (Vault / FS)`, cur: (f.vaults || 0) + (f.freeSpins || 0), req: reqB };
  }
  if (eraId === 'wwii') {
    if (asc === 0) return { label: 'Score 4 Radar Lock-On multiplied wins this run', cur: f.radarHits || 0, req: 4 };
    if (asc === 1) return { label: 'Complete 3 Battleship Strike Hold & Spins', cur: f.vaults || 0, req: 3 };
    if (asc === 2) return { label: 'Trigger 3 Airborne Assault Free Spins this run', cur: f.freeSpins || 0, req: 3 };
    if (asc === 3) return { label: 'Complete 3 Atlantic Convoy Escorts this run', cur: f.convoys || 0, req: 3 };
    if (asc === 4) return { label: 'Decrypt 2 Enigma Codebreakers this run', cur: f.enigmas || 0, req: 2 };
    const reqB = 2 + Math.min(3, asc - 4);
    return { label: `Supreme Mastery: Complete ${reqB} Bonuses (Vault / FS)`, cur: (f.vaults || 0) + (f.freeSpins || 0), req: reqB };
  }
  if (eraId === 'apollo') {
    if (asc === 0) return { label: 'Score 4 Split-Booster or Laser Wild wins this run', cur: f.splitHits || 0, req: 4 };
    if (asc === 1) return { label: 'Complete 3 Lunar Landing Hold & Spins', cur: f.vaults || 0, req: 3 };
    if (asc === 2) return { label: 'Trigger 3 Apollo Orbital Free Spins this run', cur: f.freeSpins || 0, req: 3 };
    if (asc === 3) return { label: 'Complete 3 3-Stage Rocket Ascents this run', cur: f.ascents || 0, req: 3 };
    if (asc === 4) return { label: 'Land 2 Eagle Lunar Descents this run', cur: f.descents || 0, req: 2 };
    const reqB = 2 + Math.min(3, asc - 4);
    return { label: `Apollo Mastery: Complete ${reqB} Bonuses (Vault / FS)`, cur: (f.vaults || 0) + (f.freeSpins || 0), req: reqB };
  }
  if (eraId === 'modern') {
    if (asc === 0) return { label: 'Score 4 Auto-Nudge or Stepper Wild wins this run', cur: f.nudgeWildHits || 0, req: 4 };
    if (asc === 1) return { label: 'Complete 3 Dual-Layer Data Vaults this run', cur: f.vaults || 0, req: 3 };
    if (asc === 2) return { label: 'Trigger 3 Silicon Overclock Free Spins this run', cur: f.freeSpins || 0, req: 3 };
    if (asc === 3) return { label: 'Ride 3 Vegas Penthouse Elevators this run', cur: f.elevators || 0, req: 3 };
    if (asc === 4) return { label: 'Ring 2 Global IPO Opening Bells this run', cur: f.ipos || 0, req: 2 };
    const reqB = 2 + Math.min(3, asc - 4);
    return { label: `Singularity Mastery: Complete ${reqB} Bonuses (Vault / FS)`, cur: (f.vaults || 0) + (f.freeSpins || 0), req: reqB };
  }
  // Norse Valhalla
  if (asc === 0) return { label: 'Hit 3 Large Clusters (8+ symbols) this run', cur: f.clusters8 || 0, req: 3 };
  if (asc === 1) return { label: 'Complete 3 Valhalla Hoards this run', cur: f.vaults || 0, req: 3 };
  if (asc === 2) return { label: 'Trigger 3 Ragnarok Free Spins this run', cur: f.freeSpins || 0, req: 3 };
  if (asc === 3) return { label: 'Spin 3 Yggdrasil Nine-Realms Wheels', cur: f.wheels || 0, req: 3 };
  if (asc === 4) return { label: 'Trigger 4 Ragnarok Free Spins this run', cur: f.freeSpins || 0, req: 4 };
  const reqB = 2 + Math.min(3, asc - 4);
  return { label: `Asgardian Mastery: Complete ${reqB} Bonuses (Vault / FS)`, cur: (f.vaults || 0) + (f.freeSpins || 0), req: reqB };
}

/* =========================================================================
   ERA HELPERS & VOLATILITY STRIP BUILDERS (GREECE & ROME)
   ========================================================================= */
const ERA_PARITY_SCALES = {
  egypt:      { hsScale: 0.42, p3Scale: 4.2,  p4Scale: 8.4,   baseScale: 1.00 },
  greece:     { hsScale: 0.31, p3Scale: 4.8,  p4Scale: 17.5,  baseScale: 0.55 },
  rome:       { hsScale: 1.95, p3Scale: 13.0, p4Scale: 8.4,   baseScale: 2.20 },
  norse:      { hsScale: 0.20, p3Scale: 7.4,  p4Scale: 8.4,   baseScale: 3.40 },
  camelot:    { hsScale: 0.36, p3Scale: 1.9,  p4Scale: 5.0,   baseScale: 0.55 },
  industrial: { hsScale: 0.46, p3Scale: 13.5, p4Scale: 50.0,  baseScale: 5.20 },
  wwii:       { hsScale: 0.82, p3Scale: 20.0, p4Scale: 69.0,  baseScale: 2.20 },
  apollo:     { hsScale: 1.75, p3Scale: 55.0, p4Scale: 215.0, baseScale: 4.00 },
  modern:     { hsScale: 2.60, p3Scale: 6.2,  p4Scale: 23.0,  baseScale: 0.56 },
};
function getHoldOrbScale(eraId) {
  return (ERA_PARITY_SCALES[eraId] && ERA_PARITY_SCALES[eraId].hsScale) || 1.0;
}

function getEraHelpers(eraId, eraState, meta = null) {
  const asc = eraState.ascensions || 0;
  const upg = eraState.upg || {};
  const ast = eraState.astral || {};
  const rel = eraState.solarRelics || {};
  const volatility = getEffectiveVolatility(eraState);
  const pb = meta ? getPantheonBonuses(meta.pantheonNodes, meta.wonders) : getPantheonBonuses();

  const hasP1 = asc >= 1;
  const hasP2 = asc >= 2;
  const hasP3 = asc >= 3;
  const hasP4 = asc >= 4;
  const hasMastery = asc >= 5;

  const wildMult = WILD_STEPS[Math.min(4, upg.wildMult || 0)] + pb.wildAdd;
  const payMult = Math.pow(1.15, upg.relicPolish || 0) * pb.waysMult;
  const payShare = Math.pow(Math.max(1, payMult), 0.82);
  const crownMult = Math.pow(1.35, ast.aCrown || 0);
  const masteryLv = Math.max(0, asc - 4);
  const masteryPayMult = asc >= 5 ? Math.pow(1.38, masteryLv) : 1.0;
  const relicBonusMult = (rel.rSunDial ? 1.20 : 1.0) * pb.bonusMult * masteryPayMult;
  const extremeBonusMult = volatility === 'extreme' ? 2.2 : 1.0;
  const parity = ERA_PARITY_SCALES[eraId] || ERA_PARITY_SCALES.egypt;

  const baseTier = asc === 0 ? 1.0 : asc === 1 ? 2.8 : asc === 2 ? 9.5 : asc === 3 ? 22.0 : 42.0 * Math.pow(1.38, masteryLv);
  const baseEraMult = volatility === 'extreme' ? 0 : baseTier * (parity.baseScale || 1.0) * (volatility === 'medium' ? 1.45 : 1.05);

  const jackpotMult = Math.pow(1.22, upg.jackpotCrown || 0) * crownMult * relicBonusMult * extremeBonusMult * pb.jpSeedMult * payShare;
  const vaultOrbMult = 1 + (upg.vaultMastery || 0) * 0.45;
  const orbCrownMult = jackpotMult * vaultOrbMult;
  const hsScale = parity.hsScale;
  const p3Scale = parity.p3Scale;
  const p4Scale = parity.p4Scale;

  const volPopScale = volatility === 'extreme' ? 2.0 : volatility === 'high' ? 1.06 : 1.0;
  const basePopPermille = Math.round((20 + (upg.vesselPop || 0) * 7) * volPopScale * pb.popScale);
  const holdHitPermille = Math.round((40 + (upg.vaultMastery || 0) * 5.0 + pb.holdLockBonusPermille) * (volatility === 'extreme' ? 1.03 : 1.0));
  const holdStartLives = ((upg.vaultMastery || 0) >= 4 ? 4 : 3) + pb.extraHoldLives;
  const bonusPayMult = (1 + (upg.vesselPower || 0) * 0.40) * relicBonusMult * extremeBonusMult;
  const baseFsSpins = 8 + (upg.vesselPower || 0) + pb.extraFsSpins;
  const cascadeVolScale = eraId === 'greece'
    ? (volatility === 'high' ? 1.65 : volatility === 'medium' ? 1.20 : 1.0)
    : (volatility === 'medium' ? 1.15 : 1.0);
  const cascadeStep = (1.0 + (upg.hotStreak || 0) * 0.35) * cascadeVolScale * pb.streakCascadeScale;
  const runeVolScale = eraId === 'norse'
    ? (volatility === 'high' ? 1.50 : volatility === 'medium' ? 1.15 : 1.0)
    : (volatility === 'medium' ? 1.12 : 1.0);
  const runeSpotScale = (1.0 + (upg.hotStreak || 0) * 0.22) * runeVolScale * pb.streakCascadeScale;
  const maxRuneSpot = hasP4 ? 64 : 32;
  const duelVolAdd = ((eraId === 'rome' || eraId === 'camelot') && volatility === 'high') ? 2 : 0;
  const duelBonusAdd = (upg.wildMult || 0) + Math.floor((upg.hotStreak || 0) / 2) + Math.round(pb.wildAdd * 2) + duelVolAdd;
  const gearVolMult = (eraId === 'industrial' && volatility === 'high') ? 1.90 : 1.0;

  const lowKindBoost = volatility === 'medium' ? (eraId === 'industrial' ? 1.18 : 1.15) : 1.0;
  const fourKindBoost = volatility === 'high' ? 1.45 : (volatility === 'medium' ? 1.15 : 1.0);
  const fiveKindBoost = volatility === 'high' ? (eraId === 'norse' ? 1.50 : 1.45) : 1.0;

  return {
    eraId, asc, volatility, hasP1, hasP2, hasP3, hasP4, hasMastery, pb,
    wildMult, payMult, payShare, baseEraMult, jackpotMult, orbCrownMult, vaultOrbMult, bonusPayMult, extremeBonusMult, masteryPayMult, hsScale, p3Scale, p4Scale,
    basePopPermille, holdHitPermille, holdStartLives, baseFsSpins, cascadeStep, runeSpotScale, maxRuneSpot, duelBonusAdd, gearVolMult,
    lowKindBoost, fourKindBoost, fiveKindBoost, upg, ast, rel,
  };
}

function buildEraStrips(eraId, eraState, meta = null) {
  const h = getEraHelpers(eraId, eraState, meta);
  const isGreece = eraId === 'greece';
  const isNorse = eraId === 'norse';
  const isCamelot = eraId === 'camelot';
  const isIndustrial = eraId === 'industrial';
  const isWwii = eraId === 'wwii';
  const isApollo = eraId === 'apollo';
  const isModern = eraId === 'modern';
  const orig = isGreece ? ORIG_GREECE_STRIPS : isNorse ? ORIG_NORSE_STRIPS : isCamelot ? ORIG_CAMELOT_STRIPS : isIndustrial ? ORIG_IND_STRIPS : isWwii ? ORIG_WWII_STRIPS : isApollo ? ORIG_APOLLO_STRIPS : isModern ? ORIG_MODERN_STRIPS : ORIG_ROME_STRIPS;
  const cols = isModern ? 3 : (isGreece || isNorse || isIndustrial) ? 6 : 5;
  const orbSym = isGreece ? 'PEARL' : isNorse ? 'BIFROST' : isCamelot ? 'SOVEREIGN' : isIndustrial ? 'BULLION' : isWwii ? 'BOND' : isApollo ? 'LUNAR_POD' : isModern ? 'DATA_ORB' : 'DENARIUS';
  const wildSym = isGreece ? 'W_G' : isNorse ? 'W_N' : isCamelot ? 'W_C' : isIndustrial ? 'W_I' : isWwii ? 'W_W' : isApollo ? 'W_A' : isModern ? 'W_M' : 'W_R';
  const gWildSym = isGreece ? 'GW_G' : isNorse ? 'GW_N' : isCamelot ? 'GW_C' : isIndustrial ? 'GW_I' : isWwii ? 'GW_W' : isApollo ? 'GW_A' : isModern ? 'GW_M' : 'GW_R';
  const low1 = isGreece ? 'OMEGA' : isNorse ? 'RUNE' : isCamelot ? 'ROSE' : isIndustrial ? 'WRENCH' : isWwii ? 'DOG_TAGS' : isApollo ? 'PATCH' : isModern ? 'FIBER' : 'COIN_LOW';
  const low2 = isGreece ? 'LAUREL' : isNorse ? 'AXE' : isCamelot ? 'CROWN' : isIndustrial ? 'LAMP' : isWwii ? 'RADIO' : isApollo ? 'HELMET' : isModern ? 'DISH' : 'SWORD';
  const top1 = isGreece ? 'ZEUS' : isNorse ? 'ODIN' : isCamelot ? 'ARTHUR' : isIndustrial ? 'LOCO' : isWwii ? 'SPITFIRE' : isApollo ? 'SATURN' : isModern ? 'QUANTUM' : 'CAESAR';
  const top2 = isGreece ? 'ATHENA' : isNorse ? 'THOR' : isCamelot ? 'DRAGON' : isIndustrial ? 'FACTORY' : isWwii ? 'BATTLESHIP' : isApollo ? 'LANDER' : isModern ? 'SUPERCAR' : 'GLAD';
  const sc1 = isGreece ? 'BOLT' : isNorse ? 'RAGNAROK' : isCamelot ? 'SIEGE' : isIndustrial ? 'BOILER' : isWwii ? 'BLITZ_FS' : isApollo ? 'ORBIT_FS' : isModern ? 'NEON_FS' : 'ARENA';
  const sc2 = isGreece ? 'ORACLE' : isNorse ? 'YGGDRASIL' : isCamelot ? 'JOUST' : isIndustrial ? 'RAIL' : isWwii ? 'CONVOY' : isApollo ? 'ROCKET_STG' : isModern ? 'ELEV_SC' : 'RACE';
  const sc3 = isGreece ? 'LABYRINTH' : (isNorse || !isCamelot && !isIndustrial && !isWwii && !isApollo && !isModern) ? null : isCamelot ? 'LAIR' : isIndustrial ? 'SAFE' : isWwii ? 'CIPHER' : isApollo ? 'EAGLE_PAD' : 'IPO_SC';
  const regPool = isGreece ? GREECE_REG : isNorse ? NORSE_REG : isCamelot ? CAMELOT_REG : isIndustrial ? IND_REG : isWwii ? WWII_REG : isApollo ? APOLLO_REG : isModern ? MODERN_REG : ROME_REG;

  const filterFn = (strips) => strips.map((st, r) => st.map((sym, idx) => {
    if (sym === orbSym && !h.hasP1) return regPool[(r * 5 + idx * 3) % regPool.length];
    if (sym === sc1 && !h.hasP2) return regPool[(r * 7 + idx * 2) % regPool.length];
    if (sym === sc2 && !h.hasP3) return regPool[(r * 3 + idx * 5) % regPool.length];
    if (sc3 && sym === sc3 && !h.hasP4) return regPool[(r * 5 + idx + 2) % regPool.length];
    return sym;
  }));

  const base = filterFn(orig);
  const fs = filterFn(orig);
  const craft = eraState.craft || { wilds: [], orbs: [], relics: [] };
  const aBonus = (h.ast.aWild || 0);
  const wildExtra = aBonus + (h.pb?.extraWildSym || 0);

  // 1. Purge Low Glyphs
  let purgeRem = (h.upg.purgeLow || 0) * 3;
  let pReel = 0;
  while (purgeRem > 0) {
    const st = base[pReel % cols];
    const idx = st.indexOf(low1);
    if (idx >= 0) { st[idx] = (purgeRem % 2 === 0) ? top1 : top2; purgeRem--; }
    else if (base.every((a) => !a.includes(low1))) break;
    pReel++;
  }

  // 2. Crafted Wilds
  const wildReels = isModern ? [0, 1, 2] : (isGreece || isNorse || isIndustrial) ? [1, 2, 3, 4] : [1, 2, 3];
  const wildTargets = (craft.wilds || []).slice(0, h.upg.addWilds || 0);
  for (let i = 0; i < wildExtra; i++) wildTargets.push(wildReels[i % wildReels.length]);
  if (h.volatility === 'high') { wildTargets.push(isModern ? 1 : 2); }
  wildTargets.forEach((reelIdx, i) => {
    const r = wildReels.includes(reelIdx) ? reelIdx : wildReels[i % wildReels.length];
    const pos = (i * 17 + 9) % base[r].length;
    base[r].splice(pos, 0, wildSym);
    fs[r].splice(pos % fs[r].length, 0, wildSym);
  });

  if (h.hasMastery) {
    let gwCount = 1 + Math.floor(Math.max(0, h.asc - 5) / 2);
    for (let oi = 0; oi < 8 && gwCount > 0; oi++) {
      const rPick = wildReels[oi % wildReels.length];
      const iB = base[rPick].indexOf(wildSym);
      if (iB >= 0) { base[rPick][iB] = gWildSym; gwCount--; }
      const iF = fs[rPick].indexOf(wildSym);
      if (iF >= 0) fs[rPick][iF] = gWildSym;
    }
  }

  // 3. Crafted Orbs / Pearls / Denarii
  if (h.hasP1) {
    const orbTargets = (craft.orbs || []).slice(0, h.upg.addOrbs || 0);
    for (let i = 0; i < aBonus; i++) orbTargets.push(i % cols);
    if (h.volatility === 'high') orbTargets.push(isModern ? 1 : 2);
    else if (h.volatility === 'extreme') { orbTargets.push(isModern ? 0 : 1, isModern ? 2 : 3); }
    orbTargets.forEach((reelIdx, i) => {
      const r = Math.max(0, Math.min(cols - 1, reelIdx));
      const idx = base[r].indexOf(orbSym);
      base[r].splice(idx >= 0 ? idx : 10, 0, orbSym);
      fs[r].splice(idx >= 0 ? idx % fs[r].length : 10, 0, orbSym);
    });
  }

  // 4. Crafted Scatters
  if (h.hasP2) {
    const scPool = [sc1];
    if (h.hasP3) scPool.push(sc2);
    if (sc3 && h.hasP4) scPool.push(sc3);
    const relTargets = (craft.relics || []).slice(0, h.upg.addRelics || 0);
    for (let i = 0; i < aBonus; i++) relTargets.push(i % cols);
    if (h.volatility === 'extreme') { relTargets.push(isModern ? 0 : 1, isModern ? 2 : 3); }
    relTargets.forEach((reelIdx, i) => {
      const r = Math.max(0, Math.min(cols - 1, reelIdx));
      const sym = scPool[i % scPool.length];
      const pos = (i * 19 + 14) % base[r].length;
      base[r].splice(pos, 0, sym);
      fs[r].splice(pos % fs[r].length, 0, sym);
    });
  }

  // 5. Volatility Base-Strip Transformation + Era-Specific High-Vol Injections
  const isSc = isGreece ? isGreeceScatter : isNorse ? isNorseScatter : isCamelot ? isCamelotScatter : isIndustrial ? isIndustrialScatter : isWwii ? isWwiiScatter : isApollo ? isApolloScatter : isModern ? isModernScatter : isRomeScatter;
  if (h.volatility === 'high') {
    if (isModern) {
      // Overclocked Wilds: +1 extra Stepper Wild on each outer drum too!
      base[0].splice(18, 0, 'W_M');
      base[2].splice(28, 0, 'W_M');
      fs[0].splice(18, 0, 'W_M');
      fs[2].splice(28, 0, 'W_M');
    } else if (isCamelot) {
      // Excalibur Charge: +2 extra Mystery Shields across the strips
      base[1].splice(20, 0, 'MYSTERY');
      base[3].splice(32, 0, 'MYSTERY');
      fs[1].splice(20, 0, 'MYSTERY');
      fs[3].splice(32, 0, 'MYSTERY');
    } else if (isIndustrial) {
      // Overpressure Boiler: +1 extra Brass Gear Multiplier on every reel!
      for (let r = 0; r < cols; r++) {
        base[r].splice(22, 0, 'GEAR_MULT');
        fs[r].splice(22, 0, 'GEAR_MULT');
      }
    } else if (isApollo) {
      // Overthrust: +2 extra Split-Boosters on strips (reels 1 & 3)!
      base[1].splice(19, 0, 'SPLIT_BOOST');
      base[3].splice(31, 0, 'SPLIT_BOOST');
      fs[1].splice(19, 0, 'SPLIT_BOOST');
      fs[3].splice(31, 0, 'SPLIT_BOOST');
    }
    for (let r = 0; r < cols; r++) {
      base[r] = base[r].map((sym, idx) => ((sym === low1 || sym === low2) && (idx % 5 !== 0)) ? 'BLANK' : sym);
    }
  } else if (h.volatility === 'extreme') {
    for (let r = 0; r < cols; r++) {
      base[r] = base[r].map((sym) => (sym === orbSym || isSc(sym)) ? sym : 'BLANK');
    }
  }
  return { base, fs };
}

function drawEraOrbPrize(eraId, masteryActive = false) {
  if (eraId === 'egypt') return M.drawOrbPrize(masteryActive);
  if (eraId === 'greece') {
    if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 9000, tier: 'SUPER' };
    return GREECE_PEARL_LUT[csprngInt(GREECE_PEARL_LUT.length)];
  }
  if (eraId === 'norse') {
    if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 12000, tier: 'SUPER' };
    return NORSE_ORB_LUT[csprngInt(NORSE_ORB_LUT.length)];
  }
  if (eraId === 'camelot') {
    if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 11000, tier: 'SUPER' };
    return CAMELOT_SOV_LUT[csprngInt(CAMELOT_SOV_LUT.length)];
  }
  if (eraId === 'industrial') {
    if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 13500, tier: 'SUPER' };
    return IND_BULLION_LUT[csprngInt(IND_BULLION_LUT.length)];
  }
  if (eraId === 'wwii') {
    if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 15000, tier: 'SUPER' };
    return WWII_BOND_LUT[csprngInt(WWII_BOND_LUT.length)];
  }
  if (eraId === 'apollo') {
    if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 18000, tier: 'SUPER' };
    return APOLLO_POD_LUT[csprngInt(APOLLO_POD_LUT.length)];
  }
  if (eraId === 'modern') {
    if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 22000, tier: 'SUPER' };
    return MODERN_ORB_LUT[csprngInt(MODERN_ORB_LUT.length)];
  }
  if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 10000, tier: 'SUPER' };
  return ROME_DENARIUS_LUT[csprngInt(ROME_DENARIUS_LUT.length)];
}

function getEraConfig(eraId) {
  if (eraId === 'greece') {
    return {
      regSyms: GREECE_REG, regSet: GREECE_REG_SET, symMeta: GREECE_SYM_META, paytable: GREECE_PAYTABLE,
      jackpots: GREECE_JACKPOTS, sanctums: GREECE_SANCTUMS, ladder: GREECE_LADDER,
      upgrades: GREECE_UPGRADES, bounties: GREECE_BOUNTIES,
      isScatter: isGreeceScatter, isWild: isGreeceWild,
      orbSym: 'PEARL', wildSym: 'W_G', gWildSym: 'GW_G', topSym: 'ZEUS',
      wildReels: [1, 2, 3, 4], cols: 6, rows: 4,
    };
  }
  if (eraId === 'rome') {
    return {
      regSyms: ROME_REG, regSet: ROME_REG_SET, symMeta: ROME_SYM_META, paytable: ROME_PAYTABLE,
      jackpots: ROME_JACKPOTS, sanctums: ROME_SANCTUMS, ladder: ROME_LADDER,
      upgrades: ROME_UPGRADES, bounties: ROME_BOUNTIES,
      isScatter: isRomeScatter, isWild: isRomeWild,
      orbSym: 'DENARIUS', wildSym: 'W_R', gWildSym: 'GW_R', topSym: 'CAESAR',
      wildReels: [1, 2, 3], cols: 5, rows: 4,
    };
  }
  if (eraId === 'norse') {
    return {
      regSyms: NORSE_REG, regSet: NORSE_REG_SET, symMeta: NORSE_SYM_META, paytable: NORSE_PAYTABLE,
      jackpots: NORSE_JACKPOTS, sanctums: NORSE_SANCTUMS, ladder: NORSE_LADDER,
      upgrades: NORSE_UPGRADES, bounties: NORSE_BOUNTIES,
      isScatter: isNorseScatter, isWild: isNorseWild,
      orbSym: 'BIFROST', wildSym: 'W_N', gWildSym: 'GW_N', topSym: 'ODIN',
      wildReels: [1, 2, 3, 4], cols: 6, rows: 5,
    };
  }
  if (eraId === 'camelot') {
    return {
      regSyms: CAMELOT_REG, regSet: CAMELOT_REG_SET, symMeta: CAMELOT_SYM_META, paytable: CAMELOT_PAYTABLE,
      jackpots: CAMELOT_JACKPOTS, sanctums: CAMELOT_SANCTUMS, ladder: CAMELOT_LADDER,
      upgrades: CAMELOT_UPGRADES, bounties: CAMELOT_BOUNTIES,
      isScatter: isCamelotScatter, isWild: isCamelotWild,
      orbSym: 'SOVEREIGN', wildSym: 'W_C', gWildSym: 'GW_C', topSym: 'ARTHUR',
      wildReels: [1, 2, 3], cols: 5, rows: 4,
    };
  }
  if (eraId === 'industrial') {
    return {
      regSyms: IND_REG, regSet: IND_REG_SET, symMeta: IND_SYM_META, paytable: IND_PAYTABLE,
      jackpots: IND_JACKPOTS, sanctums: IND_SANCTUMS, ladder: IND_LADDER,
      upgrades: IND_UPGRADES, bounties: IND_BOUNTIES,
      isScatter: isIndustrialScatter, isWild: isIndustrialWild,
      orbSym: 'BULLION', wildSym: 'W_I', gWildSym: 'GW_I', topSym: 'LOCO',
      wildReels: [1, 2, 3, 4], cols: 6, rows: 5,
    };
  }
  if (eraId === 'wwii') {
    return {
      regSyms: WWII_REG, regSet: WWII_REG_SET, symMeta: WWII_SYM_META, paytable: WWII_PAYTABLE,
      jackpots: WWII_JACKPOTS, sanctums: WWII_SANCTUMS, ladder: WWII_LADDER,
      upgrades: WWII_UPGRADES, bounties: WWII_BOUNTIES,
      isScatter: isWwiiScatter, isWild: isWwiiWild,
      orbSym: 'BOND', wildSym: 'W_W', gWildSym: 'GW_W', topSym: 'SPITFIRE',
      wildReels: [1, 2, 3], cols: 5, rows: 4,
    };
  }
  if (eraId === 'apollo') {
    return {
      regSyms: APOLLO_REG, regSet: APOLLO_REG_SET, symMeta: APOLLO_SYM_META, paytable: APOLLO_PAYTABLE,
      jackpots: APOLLO_JACKPOTS, sanctums: APOLLO_SANCTUMS, ladder: APOLLO_LADDER,
      upgrades: APOLLO_UPGRADES, bounties: APOLLO_BOUNTIES,
      isScatter: isApolloScatter, isWild: isApolloWild,
      orbSym: 'LUNAR_POD', wildSym: 'W_A', gWildSym: 'GW_A', topSym: 'SATURN',
      wildReels: [1, 2, 3], cols: 5, rows: 4,
    };
  }
  if (eraId === 'modern') {
    return {
      regSyms: MODERN_REG, regSet: MODERN_REG_SET, symMeta: MODERN_SYM_META, paytable: MODERN_PAYTABLE,
      jackpots: MODERN_JACKPOTS, sanctums: MODERN_SANCTUMS, ladder: MODERN_LADDER,
      upgrades: MODERN_UPGRADES, bounties: MODERN_BOUNTIES,
      isScatter: isModernScatter, isWild: isModernWild,
      orbSym: 'DATA_ORB', wildSym: 'W_M', gWildSym: 'GW_M', topSym: 'QUANTUM',
      wildReels: [0, 1, 2], cols: 3, rows: 3,
    };
  }
  return {
    regSyms: M.REGULAR_SYMS, regSet: M.REG_SET, symMeta: M.SYM_META, paytable: M.PAYTABLE,
    jackpots: M.JACKPOTS, sanctums: M.SANCTUMS, ladder: M.PRESTIGE_LADDER,
    upgrades: M.UPGRADE_DEFS, bounties: M.BOUNTY_POOL,
    isScatter: M.isScatterSym, isWild: M.isWildSym,
    orbSym: 'ORB', wildSym: 'W', gWildSym: 'GW', topSym: 'SUN',
    wildReels: [1, 2, 3], cols: 5, rows: 3,
  };
}

export {
  ERA_PARITY_SCALES,
  getHoldOrbScale,
  getEraPrestigeThreshold,
  getEraPrestigeMilestone,
  getEraHelpers,
  buildEraStrips,
  drawEraOrbPrize,
  getEraConfig,
};
