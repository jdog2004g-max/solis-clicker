import { SolisMath as M, csprngInt, drawModifierOrb } from '../math/index.js';
import {
  GREECE_JACKPOTS, ROME_JACKPOTS, NORSE_JACKPOTS, CAMELOT_JACKPOTS,
} from './data-ancient.js';
import {
  IND_JACKPOTS, WWII_JACKPOTS, APOLLO_JACKPOTS, MODERN_JACKPOTS,
} from './data-modern.js';
import {
  getHoldOrbScale, getEraHelpers, drawEraOrbPrize,
} from './thresholds.js';
import {
  _pickRandomKeys, drawEraHoldSpecial, resolveEraHoldSpecial,
} from './hold-specials.js';
import {
  resolveGreeceCascades, evaluateRomeGrid, evaluateCamelotGrid,
  createEmptyRuneSpots, resolveNorseClusters, resolveIndustrialTumbles,
  evaluateWwiiGrid, evaluateApolloGrid, applyModernAutoNudge, evaluateModernGrid,
} from './evaluators.js';

function simEraHoldFast(eraId, cols, rows, jp, initCount, h, stake = 1, progMults = null) {
  const totalCells = cols * rows;
  const locked = {};
  const hitTiers = new Set();
  const hsScale = getHoldOrbScale(eraId);
  const orbMult = h.patronOrbMult || 1;
  const hitPermille = h.effectiveHoldHitPermille || h.holdHitPermille;
  const superSeedBoost = (h.rel && h.rel.rSuperKey) ? 1.5 : 1.0;
  const valOf = (p) => {
    if (p.tier) {
      const progBonus = progMults ? (progMults[p.tier] || 0) : 0;
      if (progMults && progBonus > 0) progMults[p.tier] = 0;
      return (jp[p.tier].seed * (p.tier === 'GRAND' || p.tier === 'SUPER' ? superSeedBoost : 1.0) + progBonus) * h.jackpotMult * hsScale * stake * orbMult;
    }
    return p.mult * h.orbCrownMult * hsScale * stake * orbMult;
  };

  const coords = [];
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) coords.push([c, r]);
  const initCoords = _pickRandomKeys(coords.map(([c, r]) => `${c},${r}`), Math.min(totalCells - 1, Math.max(6, initCount)));
  for (const k of initCoords) {
    const p = drawEraOrbPrize(eraId, h.hasMastery);
    if (p.tier) hitTiers.add(p.tier);
    locked[k] = { val: valOf(p), tier: p.tier || null };
  }

  const livesState = { maxLives: h.holdStartLives };
  let lives = livesState.maxLives;
  const specialPermille = Math.min(340, 150 + (h.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
  let guard = 0;

  while (lives > 0 && Object.keys(locked).length < totalCells && guard < 120) {
    guard++;
    let got = 0;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const k = `${c},${r}`;
        if (locked[k]) continue;
        if (csprngInt(1000) < hitPermille) {
          got++;
          if (csprngInt(1000) < specialPermille) {
            const sp = drawEraHoldSpecial(eraId, livesState.maxLives < 5);
            const res = resolveEraHoldSpecial(eraId, sp, c, r, cols, rows, locked, stake * orbMult, h, livesState, jp, progMults);
            if (res.mysteryTier) hitTiers.add(res.mysteryTier);
            locked[k] = res.item;
          } else {
            const p = drawEraOrbPrize(eraId, h.hasMastery);
            if (p.tier) hitTiers.add(p.tier);
            locked[k] = { val: valOf(p), tier: p.tier || null };
          }
        }
      }
    }
    if (got > 0) lives = livesState.maxLives;
    else lives--;
  }

  let total = 0;
  for (const v of Object.values(locked)) total += (v.val || 0);
  const lockedCount = Object.keys(locked).length;
  const hitGrand = lockedCount >= totalCells;
  if (hitGrand) {
    const gProg = progMults ? (progMults.GRAND || 0) : 0;
    if (progMults && gProg > 0) progMults.GRAND = 0;
    total = total * 1.5 + (jp.GRAND.seed * superSeedBoost + gProg) * h.jackpotMult * hsScale * stake;
    hitTiers.add('GRAND');
  } else if (lockedCount >= Math.ceil(totalCells * 0.75)) {
    total *= 1.35;
  }
  return { total, lockedCount, hitGrand, isGrand: hitGrand, hitTiers };
}

/* =========================================================================
   GREECE & ROME BONUS SIMULATORS + LIVE CSPRNG MATH ESTIMATOR
   ========================================================================= */
function simPoseidonCollectorFast(initCount, h, stake = 1, progMults = null) {
  return simEraHoldFast('greece', 6, 4, GREECE_JACKPOTS, initCount, h, stake, progMults);
}

function simOlympusFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0, bonusStartMult = 1) {
  let spinsLeft = h.baseFsSpins + bonusSpins;
  let persistMult = Math.max(h.volatility === 'extreme' ? 3 : 1, bonusStartMult);
  let total = 0, guard = 0;
  while (spinsLeft > 0 && guard < 120) {
    spinsLeft--; guard++;
    const stops = stripsFs.map((st) => csprngInt(st.length));
    const res = resolveGreeceCascades(stripsFs, stops, h, persistMult, stake * h.bonusPayMult * 1.25, true);
    total += res.totalWin;
    persistMult = res.endMult;
    if (res.boltCoords.length >= 3) spinsLeft += 4;
    if (h.hasP1 && res.pearlCoords.length >= 6) {
      total += simPoseidonCollectorFast(res.pearlCoords.length, h, stake, progMults).total;
    }
  }
  return { total, finalMult: persistMult, spinsPlayed: guard };
}

function rollBonusRingMult() {
  const r = csprngInt(100);
  if (r < 45) return 2;
  if (r < 77) return 3;
  if (r < 93) return 4;
  return 5;
}

function simOracleWheelFast(stripsFs, h, stake = 1, progMults = null) {
  const jp = GREECE_JACKPOTS;
  const ringMult = rollBonusRingMult();
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  const jpScale = h.jackpotMult * (h.p3Scale || 1) * 0.55;
  const roll = csprngInt(100);
  if (roll < 16) return { total: 42 * h.bonusPayMult * ps * ringMult * stake, label: `42× DRACHMAS (${ringMult}× RING)`, ringMult };
  if (roll < 34) return { total: (jp.MINI.seed + (progMults?.MINI || 0)) * jpScale * ringMult * stake, label: `MINI JACKPOT (${ringMult}×)`, tier: 'MINI', ringMult };
  if (roll < 50) return { total: 85 * h.bonusPayMult * ps * ringMult * stake, label: `85× DRACHMAS (${ringMult}× RING)`, ringMult };
  if (roll < 68) return { total: (jp.MINOR.seed + (progMults?.MINOR || 0)) * jpScale * ringMult * stake, label: `MINOR JACKPOT (${ringMult}×)`, tier: 'MINOR', ringMult };
  if (roll < 86) {
    const fs = simOlympusFsFast(stripsFs, h, stake, progMults, 2, 2 + ringMult);
    return { total: fs.total, label: `SUPER OLYMPUS FS (${2 + ringMult}× START)`, ringMult };
  }
  return { total: (jp.MAJOR.seed + (progMults?.MAJOR || 0)) * jpScale * ringMult * stake, label: `MAJOR JACKPOT (${ringMult}×)`, tier: 'MAJOR', ringMult };
}

function simLabyrinthFast(h, stake = 1, progMults = null) {
  const jp = GREECE_JACKPOTS;
  const steps = [24, 48, 86, 150, 280];
  const ps = (h.payShare || 1) * (h.p4Scale || 1);
  let bankMult = 0;
  let chestTier = null;
  for (let floor = 0; floor < 5; floor++) {
    if (csprngInt(4) === 0) {
      const salvage = Math.max(28, bankMult * 0.45) * h.bonusPayMult * ps * stake;
      return { total: salvage, chestTier: null, cleared: false };
    }
    bankMult += steps[floor];
  }
  const rChest = csprngInt(100);
  chestTier = rChest < 42 ? 'MINOR' : rChest < 82 ? 'MAJOR' : 'GRAND';
  const chestWin = (jp[chestTier].seed + (progMults ? (progMults[chestTier] || 0) : 0)) * h.jackpotMult * 2.2 * stake;
  return { total: bankMult * h.bonusPayMult * ps * stake + chestWin, chestTier, cleared: true };
}

function simCaesarTriumphFast(initCount, h, stake = 1, progMults = null) {
  return simEraHoldFast('rome', 5, 4, ROME_JACKPOTS, initCount, h, stake, progMults);
}

function simColosseumFsFast(stripsFs, h, stake = 1, progMults = null) {
  let spinsLeft = h.baseFsSpins;
  const sticky = h.hasP4
    ? { '1,1': { sym: 'W_R', mult: h.volatility === 'extreme' ? 4 : 3 }, '3,2': { sym: 'W_R', mult: h.volatility === 'extreme' ? 4 : 3 } }
    : (h.volatility === 'extreme' ? { '2,1': { sym: 'W_R', mult: 4 } } : {}); // "c,r" -> { sym, mult }
  let total = 0, guard = 0;
  while (spinsLeft > 0 && guard < 120) {
    spinsLeft--; guard++;
    const grid = stripsFs.map((st) => {
      const L = st.length, s = csprngInt(L);
      return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
    });
    // Existing sticky Gladiator Wilds duel again for +1× to +3×!
    for (const k of Object.keys(sticky)) {
      if (csprngInt(100) < 42) sticky[k].mult = Math.min(25, sticky[k].mult + 1 + csprngInt(3));
    }
    const ev = evaluateRomeGrid(grid, h, h.bonusPayMult, stake, sticky);
    // Cap sticky Gladiator Wilds at 6 so Colosseum Battles are thrilling without overflowing
    for (const [k, m] of Object.entries(ev.duelMults)) {
      if (!sticky[k] && Object.keys(sticky).length < 6) {
        sticky[k] = { sym: grid[Number(k.split(',')[0])][Number(k.split(',')[1])], mult: m };
      }
    }
    total += ev.totalWin;
    if (ev.arenaCoords.length >= 3) spinsLeft += 4;
    if (h.hasP1 && ev.denariusCoords.length >= 6) {
      total += simCaesarTriumphFast(ev.denariusCoords.length, h, stake, progMults).total;
    }
  }
  return { total, stickyCount: Object.keys(sticky).length, spinsPlayed: guard };
}

function simChariotRaceFast(h, stake = 1, progMults = null) {
  const jp = ROME_JACKPOTS;
  const pos = [0, 0, 0, 0]; // MINI, MINOR, MAJOR, GRAND
  const tiers = ['MINI', 'MINOR', 'MAJOR', 'GRAND'];
  const weights = [26, 30, 30, 14];
  let winner = 0, laps = 0;
  while (laps < 40) {
    laps++;
    const roll = csprngInt(100);
    let acc = 0, pick = 0;
    for (let i = 0; i < 4; i++) { acc += weights[i]; if (roll < acc) { pick = i; break; } }
    pos[pick]++;
    if (pos[pick] >= 6) { winner = pick; break; }
  }
  const tier = tiers[winner];
  const ringMult = rollBonusRingMult();
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  const jpWin = (jp[tier].seed + (progMults ? (progMults[tier] || 0) : 0)) * h.jackpotMult * 1.45 * ringMult * stake;
  const lapBonus = laps * 11.0 * 1.18 * h.bonusPayMult * ps * ringMult * stake;
  return { total: jpWin + lapBonus, winnerTier: tier, laps, ringMult };
}

function simValhallaHoardFast(initCount, h, stake = 1, progMults = null) {
  return simEraHoldFast('norse', 6, 5, NORSE_JACKPOTS, initCount, h, stake, progMults);
}

function simRagnarokFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0) {
  let spinsLeft = h.baseFsSpins + bonusSpins;
  let runeSpots = createEmptyRuneSpots();
  if (h.hasP4) {
    const initR = h.volatility === 'extreme' ? 6 : 4;
    runeSpots[2][1] = initR; runeSpots[3][1] = initR; runeSpots[2][3] = initR; runeSpots[3][3] = initR;
  } else if (h.volatility === 'extreme') {
    runeSpots[2][1] = 2; runeSpots[3][1] = 2; runeSpots[2][3] = 2; runeSpots[3][3] = 2;
  }
  let total = 0, guard = 0;
  while (spinsLeft > 0 && guard < 120) {
    spinsLeft--; guard++;
    const stops = stripsFs.map((st) => csprngInt(st.length));
    const res = resolveNorseClusters(stripsFs, stops, h, runeSpots, stake * h.bonusPayMult * (h.hasP4 ? 1.45 : 1.0), true, 1);
    total += res.totalWin;
    runeSpots = res.endRuneSpots;
    if (res.fsCoords.length >= 3) spinsLeft += 4;
    if (h.hasP1 && res.orbCoords.length >= 6) {
      total += simValhallaHoardFast(res.orbCoords.length, h, stake, progMults).total;
    }
  }
  return { total, spinsPlayed: guard };
}

function simNineRealmsWheelFast(stripsFs, h, stake = 1, progMults = null) {
  const jp = NORSE_JACKPOTS;
  const ringMult = rollBonusRingMult();
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  const jpScale = h.jackpotMult * (h.p3Scale || 1) * 0.55;
  const roll = csprngInt(100);
  if (roll < 15) return { total: 55 * h.bonusPayMult * ps * ringMult * stake, label: `55× MIDGARD (${ringMult}× RING)`, ringMult };
  if (roll < 32) return { total: (jp.MINI.seed + (progMults?.MINI || 0)) * jpScale * ringMult * stake, label: `MINI JACKPOT (${ringMult}×)`, tier: 'MINI', ringMult };
  if (roll < 48) return { total: 110 * h.bonusPayMult * ps * ringMult * stake, label: `110× MIDGARD (${ringMult}× RING)`, ringMult };
  if (roll < 66) return { total: (jp.MINOR.seed + (progMults?.MINOR || 0)) * jpScale * ringMult * stake, label: `MINOR JACKPOT (${ringMult}×)`, tier: 'MINOR', ringMult };
  if (roll < 85) {
    const fs = simRagnarokFsFast(stripsFs, h, stake, progMults, ringMult);
    return { total: fs.total, label: `SUPER RAGNAROK (+${ringMult} FS)`, ringMult };
  }
  return { total: (jp.MAJOR.seed + (progMults?.MAJOR || 0)) * jpScale * ringMult * stake, label: `MAJOR JACKPOT (${ringMult}×)`, tier: 'MAJOR', ringMult };
}

function simDragonHoardFast(initCount, h, stake = 1, progMults = null) {
  return simEraHoldFast('camelot', 5, 4, CAMELOT_JACKPOTS, initCount, h, stake, progMults);
}

function simCamelotSiegeFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0, startExpandBonus = 0) {
  let spinsLeft = h.baseFsSpins + bonusSpins;
  const stickyFrames = h.volatility === 'extreme' ? new Set(['1,1', '3,2']) : new Set();
  let expandBonus = startExpandBonus;
  let total = 0, guard = 0;
  while (spinsLeft > 0 && guard < 120) {
    spinsLeft--; guard++;
    const grid = stripsFs.map((st) => {
      const L = st.length, s = csprngInt(L);
      return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
    });
    const ev = evaluateCamelotGrid(grid, h, h.bonusPayMult * 4.2, stake, { stickyFrames, fsExpandBonus: expandBonus });
    for (const pt of ev.mysteryCoords) {
      if (stickyFrames.size < 8) stickyFrames.add(`${pt.col},${pt.row}`);
    }
    const expCnt = Object.keys(ev.expandedReels).length;
    if (expCnt > 0) expandBonus = Math.min(5, expandBonus + expCnt);
    total += ev.totalWin;
    if (ev.siegeCoords.length >= 3) spinsLeft += 4;
    if (h.hasP1 && ev.sovereignCoords.length >= 6) {
      total += simDragonHoardFast(ev.sovereignCoords.length, h, stake, progMults).total;
    }
  }
  return { total, frames: stickyFrames.size, expandBonus, spinsPlayed: guard };
}

function simJoustTournamentFast(stripsFs, h, stake = 1, progMults = null) {
  const jp = CAMELOT_JACKPOTS;
  const ringMult = rollBonusRingMult();
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  let lanceMult = 0;
  let wins = 0;
  const roundMults = [16, 34, 68];
  const winOdds = [70, 58, 44];
  for (let rd = 0; rd < 3; rd++) {
    lanceMult += roundMults[rd];
    if (csprngInt(100) < winOdds[rd]) wins++;
  }
  const lanceCash = lanceMult * h.bonusPayMult * ps * ringMult * stake;
  if (wins === 3 && csprngInt(100) < 25) {
    const fs = simCamelotSiegeFsFast(stripsFs, h, stake, progMults, ringMult, 2);
    return { total: lanceCash + fs.total, tier: 'SUPER_FS', wins, ringMult };
  }
  const tier = wins === 3 ? (csprngInt(100) < 10 ? 'GRAND' : 'MAJOR') : wins === 2 ? (csprngInt(100) < 42 ? 'MAJOR' : 'MINOR') : wins === 1 ? 'MINOR' : 'MINI';
  const jpWin = (jp[tier].seed + (progMults ? (progMults[tier] || 0) : 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.4 : ringMult * 1.1) * stake;
  return { total: lanceCash + jpWin, tier, wins, ringMult };
}

function simDragonLairFast(h, stake = 1, progMults = null) {
  const jp = CAMELOT_JACKPOTS;
  const ps = (h.payShare || 1) * (h.p4Scale || 1);
  let dmgMult = 0;
  for (let i = 0; i < 3; i++) dmgMult += 26 + csprngInt(48);
  const rChest = csprngInt(100);
  const chestTier = rChest < 22 ? 'MINI' : rChest < 66 ? 'MINOR' : rChest < 92 ? 'MAJOR' : 'GRAND';
  const chestWin = (jp[chestTier].seed + (progMults ? (progMults[chestTier] || 0) : 0)) * h.jackpotMult * 2.0 * stake;
  return { total: dmgMult * h.bonusPayMult * ps * stake + chestWin, chestTier, dmgMult };
}

function simIronFoundryFast(initCount, h, stake = 1, progMults = null) {
  return simEraHoldFast('industrial', 6, 5, IND_JACKPOTS, initCount, h, stake, progMults);
}

function simSteamworksFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0, startMult = 3) {
  let spinsLeft = h.baseFsSpins + bonusSpins;
  let factoryMult = Math.max(h.volatility === 'extreme' ? 5 : 3, startMult);
  let total = 0, guard = 0;
  while (spinsLeft > 0 && guard < 120) {
    spinsLeft--; guard++;
    const stops = stripsFs.map((st) => csprngInt(st.length));
    const res = resolveIndustrialTumbles(stripsFs, stops, h, factoryMult, stake, true, h.bonusPayMult * 7.8);
    total += res.totalWin;
    factoryMult = res.endPersistMult;
    if (res.boilerCoords.length >= 3) spinsLeft += 4;
    if (h.hasP1 && res.bullionCoords.length >= 6) {
      total += simIronFoundryFast(res.bullionCoords.length, h, stake, progMults).total;
    }
  }
  return { total, endFactoryMult: factoryMult, spinsPlayed: guard };
}

function simRailRaceFast(stripsFs, h, stake = 1, progMults = null) {
  const jp = IND_JACKPOTS;
  const pos = [0, 0, 0, 0];
  const tiers = ['MINI', 'MINOR', 'MAJOR', 'GRAND'];
  const weights = [28, 32, 28, 12];
  let winner = 0, laps = 0;
  while (laps < 42) {
    laps++;
    const roll = csprngInt(100);
    let acc = 0, pick = 0;
    for (let i = 0; i < 4; i++) { acc += weights[i]; if (roll < acc) { pick = i; break; } }
    pos[pick]++;
    if (pos[pick] >= 6) { winner = pick; break; }
  }
  const tier = tiers[winner];
  const ringMult = rollBonusRingMult();
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  const lapBonus = laps * 9.5 * 1.18 * h.bonusPayMult * ps * ringMult * stake;
  if ((tier === 'MAJOR' || tier === 'GRAND') && csprngInt(100) < 25) {
    const fs = simSteamworksFsFast(stripsFs, h, stake, progMults, ringMult, 3);
    return { total: lapBonus + fs.total, winnerTier: 'SUPER_FS', laps, ringMult };
  }
  const jpWin = (jp[tier].seed + (progMults ? (progMults[tier] || 0) : 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
  return { total: jpWin + lapBonus, winnerTier: tier, laps, ringMult };
}

function simVaultHeistFast(h, stake = 1, progMults = null) {
  const jp = IND_JACKPOTS;
  const ps = (h.payShare || 1) * (h.p4Scale || 1);
  let dialMult = 0;
  for (let i = 0; i < 3; i++) dialMult += 32 + csprngInt(52);
  const rChest = csprngInt(100);
  const chestTier = rChest < 22 ? 'MINI' : rChest < 64 ? 'MINOR' : rChest < 91 ? 'MAJOR' : 'GRAND';
  const chestWin = (jp[chestTier].seed + (progMults ? (progMults[chestTier] || 0) : 0)) * h.jackpotMult * 2.0 * stake;
  return { total: dialMult * h.bonusPayMult * ps * stake + chestWin, chestTier, dialMult };
}

function simBattleshipStrikeFast(initCount, h, stake = 1, progMults = null) {
  return simEraHoldFast('wwii', 5, 4, WWII_JACKPOTS, initCount, h, stake, progMults);
}

function simAirborneFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0, seedLocks = null) {
  let spinsLeft = h.baseFsSpins + bonusSpins;
  const extLocks = h.volatility === 'extreme' ? { '1,1': 4, '2,2': 4, '3,1': 4 } : { '1,1': 2, '3,2': 2 };
  let radarLocks = seedLocks ? { ...seedLocks } : extLocks;
  let total = 0, guard = 0;
  while (spinsLeft > 0 && guard < 120) {
    spinsLeft--; guard++;
    const grid = stripsFs.map((st) => {
      const L = st.length, s = csprngInt(L);
      return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
    });
    const ev = evaluateWwiiGrid(grid, h, h.bonusPayMult * 4.2, stake, { persistentLocks: radarLocks, isFs: true });
    radarLocks = ev.radarLocks;
    total += ev.totalWin;
    if (ev.blitzCoords.length >= 3) spinsLeft += 4;
    if (h.hasP1 && ev.bondCoords.length >= 6) {
      total += simBattleshipStrikeFast(ev.bondCoords.length, h, stake, progMults).total;
    }
  }
  return { total, lockCount: Object.keys(radarLocks).length, spinsPlayed: guard };
}

function simConvoyEscortFast(stripsFs, h, stake = 1, progMults = null) {
  const jp = WWII_JACKPOTS;
  const ringMult = rollBonusRingMult();
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  let waveMult = 0;
  let cleared = 0;
  const baseWaves = [20, 42, 82];
  const clearOdds = [74, 62, 46];
  for (let w = 0; w < 3; w++) {
    waveMult += baseWaves[w];
    if (csprngInt(100) < clearOdds[w]) cleared++;
  }
  const convoyCash = waveMult * h.bonusPayMult * ps * ringMult * stake;
  if (cleared === 3 && csprngInt(100) < 25) {
    const fs = simAirborneFsFast(stripsFs, h, stake, progMults, ringMult, { '1,1': 4, '2,2': 4, '3,1': 4 });
    return { total: convoyCash + fs.total, tier: 'SUPER_FS', cleared, ringMult };
  }
  const tier = cleared === 3 ? (csprngInt(100) < 12 ? 'GRAND' : 'MAJOR') : cleared === 2 ? (csprngInt(100) < 44 ? 'MAJOR' : 'MINOR') : cleared === 1 ? 'MINOR' : 'MINI';
  const jpWin = (jp[tier].seed + (progMults ? (progMults[tier] || 0) : 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
  return { total: convoyCash + jpWin, tier, cleared, ringMult };
}

function simEnigmaCipherFast(h, stake = 1, progMults = null) {
  const jp = WWII_JACKPOTS;
  const ps = (h.payShare || 1) * (h.p4Scale || 1);
  let intelMult = 0;
  for (let i = 0; i < 3; i++) intelMult += 36 + csprngInt(56);
  const rChest = csprngInt(100);
  const chestTier = rChest < 20 ? 'MINI' : rChest < 62 ? 'MINOR' : rChest < 90 ? 'MAJOR' : 'GRAND';
  const chestWin = (jp[chestTier].seed + (progMults ? (progMults[chestTier] || 0) : 0)) * h.jackpotMult * 2.1 * stake;
  return { total: intelMult * h.bonusPayMult * ps * stake + chestWin, chestTier, intelMult };
}

function simLunarLandingFast(initCount, h, stake = 1, progMults = null) {
  return simEraHoldFast('apollo', 5, 4, APOLLO_JACKPOTS, initCount, h, stake, progMults);
}

function simApolloOrbitalFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0, seedSplits = null, startMult = 1) {
  let spinsLeft = h.baseFsSpins + bonusSpins;
  let lockedSplits = seedSplits ? { ...seedSplits } : (h.volatility === 'extreme' ? { 1: 3, 3: 3 } : {});
  let missionMult = Math.max(h.volatility === 'extreme' ? 3 : 1, startMult);
  let total = 0, guard = 0;
  while (spinsLeft > 0 && guard < 120) {
    spinsLeft--; guard++;
    const grid = stripsFs.map((st, c) => {
      const L = st.length, s = csprngInt(L);
      const colRows = 4 + ((lockedSplits[c] >= 2) ? (lockedSplits[c] - 1) : 0);
      const col = new Array(colRows);
      for (let r = 0; r < colRows; r++) col[r] = st[(s + r) % L];
      return col;
    });
    const ev = evaluateApolloGrid(grid, h, h.bonusPayMult * 0.68 * missionMult, stake, { lockedSplits, isFs: true });
    lockedSplits = ev.lockedSplits;
    if (ev.orbitalWildCount > 0) missionMult = Math.min(10, missionMult + 1);
    total += ev.totalWin;
    if (ev.orbitCoords.length >= 3) spinsLeft += 4;
    if (h.hasP1 && ev.podCoords.length >= 6) {
      total += simLunarLandingFast(ev.podCoords.length, h, stake, progMults).total;
    }
  }
  return { total, missionMult, splitCount: Object.keys(lockedSplits).length, spinsPlayed: guard };
}

function simRocketAscentFast(stripsFs, h, stake = 1, progMults = null) {
  const jp = APOLLO_JACKPOTS;
  const ringMult = rollBonusRingMult();
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  let stageMult = 0, cleared = 0;
  const baseStages = [24, 50, 96];
  const clearOdds = [76, 64, 48];
  for (let s = 0; s < 3; s++) {
    stageMult += baseStages[s];
    if (csprngInt(100) < clearOdds[s]) cleared++;
  }
  const ascentCash = stageMult * h.bonusPayMult * ps * ringMult * stake;
  if (cleared === 3 && csprngInt(100) < 25) {
    const fs = simApolloOrbitalFsFast(stripsFs, h, stake, progMults, ringMult, { 1: 3, 3: 3 }, 3);
    return { total: ascentCash + fs.total, tier: 'SUPER_FS', cleared, ringMult };
  }
  const tier = cleared === 3 ? (csprngInt(100) < 12 ? 'GRAND' : 'MAJOR') : cleared === 2 ? (csprngInt(100) < 46 ? 'MAJOR' : 'MINOR') : cleared === 1 ? 'MINOR' : 'MINI';
  const jpWin = (jp[tier].seed + (progMults ? (progMults[tier] || 0) : 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
  return { total: ascentCash + jpWin, tier, cleared, ringMult };
}

function simEagleDescentFast(h, stake = 1, progMults = null) {
  const jp = APOLLO_JACKPOTS;
  const ps = (h.payShare || 1) * (h.p4Scale || 1);
  let burnMult = 0;
  for (let i = 0; i < 3; i++) burnMult += 40 + csprngInt(62);
  const rPad = csprngInt(100);
  const chestTier = rPad < 18 ? 'MINI' : rPad < 60 ? 'MINOR' : rPad < 89 ? 'MAJOR' : 'GRAND';
  const chestWin = (jp[chestTier].seed + (progMults ? (progMults[chestTier] || 0) : 0)) * h.jackpotMult * 2.2 * stake;
  return { total: burnMult * h.bonusPayMult * ps * stake + chestWin, chestTier, burnMult };
}

function simDataVaultFast(initCount, h, stake = 1, progMults = null) {
  const jp = MODERN_JACKPOTS;
  const cols = 3, rows = 3, totalCells = 9;
  const orbScale = getHoldOrbScale('modern');
  const orbMult = h.patronOrbMult || 1;
  const superSeedBoost = (h.rel && h.rel.rSuperKey) ? 1.5 : 1.0;
  const hitTiers = new Set();
  const orbVal = (p, multBoost = 1) => {
    if (p.tier) {
      const seed = p.mult * (p.tier === 'GRAND' || p.tier === 'SUPER' ? superSeedBoost : 1.0);
      const progBonus = progMults ? (progMults[p.tier] || 0) : 0;
      if (progMults && progBonus > 0) progMults[p.tier] = 0;
      return (seed * multBoost + progBonus) * h.jackpotMult * orbScale * stake * orbMult;
    }
    return p.mult * (h.orbCrownMult || 1) * orbScale * stake * multBoost * orbMult;
  };
  const seedCells = (count, multBoost = 1) => {
    const locked = {};
    const pool = [];
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) pool.push(`${c},${r}`);
    for (let i = pool.length - 1; i > 0; i--) { const j = csprngInt(i + 1); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    const n = Math.min(count, totalCells);
    for (let i = 0; i < n; i++) {
      const p = drawEraOrbPrize('modern', !!h.hasMastery);
      if (p.tier) hitTiers.add(p.tier);
      locked[pool[i]] = { val: orbVal(p, multBoost), tier: p.tier, specialId: null };
    }
    return locked;
  };
  const runLayer = (startCount, layerMult) => {
    const locked = seedCells(startCount, layerMult);
    const livesState = { maxLives: h.holdStartLives || (3 + (h.hasEmerald ? 1 : 0)) };
    let respins = livesState.maxLives;
    let filled = false;
    let guard = 0;
    const hitPermille = Math.min(285, Math.round((h.effectiveHoldHitPermille || h.holdHitPermille || 110) * 1.15) + 40);
    const specialPermille = Math.min(340, 150 + ((h.upg && h.upg.vaultMastery) || 0) * 28 + ((h.pb && h.pb.modOrbBonusPct) || 0) * 10);
    while (respins > 0 && guard < 45) {
      guard++;
      const empty = [];
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) if (!locked[`${c},${r}`]) empty.push(`${c},${r}`);
      if (!empty.length) { filled = true; break; }
      let landedAny = false;
      for (const k of empty) {
        if (csprngInt(1000) < hitPermille) {
          landedAny = true;
          const [cc, rr] = k.split(',').map(Number);
          if (csprngInt(1000) < specialPermille) {
            const sp = drawEraHoldSpecial('modern', livesState.maxLives < 5);
            const res = resolveEraHoldSpecial('modern', sp, cc, rr, cols, rows, locked, stake * layerMult * orbMult, h, livesState, jp, progMults);
            if (res.item && res.item.tier) hitTiers.add(res.item.tier);
            if (res.mysteryTier) hitTiers.add(res.mysteryTier);
            locked[k] = res.item;
          } else {
            const p = drawEraOrbPrize('modern', !!h.hasMastery);
            if (p.tier) hitTiers.add(p.tier);
            locked[k] = { val: orbVal(p, layerMult), tier: p.tier, specialId: null };
          }
          if (Object.keys(locked).length >= totalCells) { filled = true; break; }
        }
      }
      if (filled) break;
      if (landedAny) respins = livesState.maxLives;
      else respins--;
    }
    let sum = 0;
    for (const k of Object.keys(locked)) sum += locked[k].val;
    if (filled) sum *= 1.5;
    return { sum, filled, count: Object.keys(locked).length };
  };

  const l1 = runLayer(Math.max(3, Math.min(5, initCount || 3)), 1);
  let total = l1.sum;
  let reachedL2 = false;
  let isGrand = false;
  if (l1.filled) {
    reachedL2 = true;
    const l2 = runLayer(3, 2);
    total += l2.sum;
    if (l2.filled) {
      isGrand = true;
      hitTiers.add('GRAND');
      const gProg = progMults ? (progMults.GRAND || 0) : 0;
      if (progMults && gProg > 0) progMults.GRAND = 0;
      total += (jp.GRAND.seed * superSeedBoost + gProg) * h.jackpotMult * orbScale * stake;
    }
  }
  return { total, reachedL2, isGrand, lockedCount: l1.count, hitTiers };
}

function simSiliconFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0, startCenterMult = 2) {
  let spinsLeft = h.baseFsSpins + bonusSpins;
  const ladder = [2, 3, 5, 8, 10];
  let stepIdx = Math.max(0, ladder.indexOf(startCenterMult));
  if (startCenterMult > 2 && stepIdx === 0) stepIdx = 2;
  let total = 0, guard = 0;
  while (spinsLeft > 0 && guard < 120) {
    spinsLeft--; guard++;
    const centerMult = ladder[Math.min(ladder.length - 1, stepIdx)];
    const rawStops = stripsFs.map((st) => csprngInt(st.length));
    const { stops } = applyModernAutoNudge(stripsFs, rawStops, h, { isFs: true, lockedCenter: true, forceChance: 100 });
    const grid = stripsFs.map((st, c) => {
      const L = st.length, s = stops[c];
      return [st[s], st[(s + 1) % L], st[(s + 2) % L]];
    });
    const ev = evaluateModernGrid(grid, h, h.bonusPayMult * 1.25, stake, { isFs: true, centerWildMult: centerMult });
    total += ev.totalWin;
    if (ev.totalWin > 0) stepIdx = Math.min(ladder.length - 1, stepIdx + 1);
    if (ev.neonCoords.length >= 2) spinsLeft += 3;
    if (h.hasP1 && ev.orbCoords.length >= 3) {
      total += simDataVaultFast(ev.orbCoords.length, h, stake, progMults).total;
    }
  }
  return { total, centerMult: ladder[Math.min(ladder.length - 1, stepIdx)], spinsPlayed: guard };
}

function simPenthouseElevatorFast(stripsFs, h, stake = 1, progMults = null) {
  const jp = MODERN_JACKPOTS;
  const ringMult = rollBonusRingMult();
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  let floorMult = 0, cleared = 0;
  const baseFloors = [26, 54, 102];
  const clearOdds = [76, 64, 48];
  for (let f = 0; f < 3; f++) {
    floorMult += baseFloors[f];
    if (csprngInt(100) < clearOdds[f]) cleared++;
  }
  const elevCash = floorMult * h.bonusPayMult * ps * ringMult * stake;
  if (cleared === 3 && csprngInt(100) < 28) {
    const fs = simSiliconFsFast(stripsFs, h, stake, progMults, ringMult, 5);
    return { total: elevCash + fs.total, tier: 'SUPER_FS', cleared, ringMult };
  }
  const tier = cleared === 3 ? (csprngInt(100) < 14 ? 'GRAND' : 'MAJOR') : cleared === 2 ? (csprngInt(100) < 46 ? 'MAJOR' : 'MINOR') : cleared === 1 ? 'MINOR' : 'MINI';
  const jpWin = (jp[tier].seed + (progMults ? (progMults[tier] || 0) : 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
  return { total: elevCash + jpWin, tier, cleared, ringMult };
}

function simGlobalIpoFast(h, stake = 1, progMults = null) {
  const jp = MODERN_JACKPOTS;
  const ps = (h.payShare || 1) * (h.p4Scale || 1);
  let bidMult = 0;
  for (let i = 0; i < 3; i++) bidMult += 42 + csprngInt(66);
  const rBell = csprngInt(100);
  const chestTier = rBell < 18 ? 'MINI' : rBell < 58 ? 'MINOR' : rBell < 88 ? 'MAJOR' : 'GRAND';
  const chestWin = (jp[chestTier].seed + (progMults ? (progMults[chestTier] || 0) : 0)) * h.jackpotMult * 2.2 * stake;
  return { total: bidMult * h.bonusPayMult * ps * stake + chestWin, chestTier, bidMult };
}

function runEraSample(eraId, eraState, stripsBase, stripsFs, meta, sampleCount = 2400, helpersOverride = null) {
  const isEgypt = eraId === 'egypt';
  const isGreece = eraId === 'greece';
  const isNorse = eraId === 'norse';
  const isCamelot = eraId === 'camelot';
  const isIndustrial = eraId === 'industrial';
  const isWwii = eraId === 'wwii';
  const isApollo = eraId === 'apollo';
  const isModern = eraId === 'modern';
  const h = helpersOverride || (isEgypt ? M.getHelpers(eraState, meta) : getEraHelpers(eraId, eraState, meta));
  const pPop = h.effectivePopPermille || h.basePopPermille;
  const jp = isEgypt ? M.JACKPOTS : isGreece ? GREECE_JACKPOTS : isNorse ? NORSE_JACKPOTS : isCamelot ? CAMELOT_JACKPOTS : isIndustrial ? IND_JACKPOTS : isWwii ? WWII_JACKPOTS : isApollo ? APOLLO_JACKPOTS : isModern ? MODERN_JACKPOTS : ROME_JACKPOTS;
  const hasHold = isEgypt ? h.hasSunVault : h.hasP1;
  const progPerSpin = hasHold
    ? Object.values(jp).filter((j) => !j.masteryOnly || h.hasMastery).reduce((a, j) => a + j.contrib, 0) * h.jackpotMult
    : 0;

  let totalRet = 0, baseWaysSum = 0, hrHits = 0, fsHits = 0, spHits = 0;
  const r1Len = stripsBase[0].length;
  const r1Hist = new Int32Array(r1Len);

  for (let i = 0; i < sampleCount; i++) {
    const stops = stripsBase.map((st) => csprngInt(st.length));
    r1Hist[stops[0]]++;
    let ret = progPerSpin;

    if (isEgypt) {
      const grid = stripsBase.map((st, c) => {
        const L = st.length, s = stops[c];
        return [st[s], st[(s + 1) % L], st[(s + 2) % L]];
      });
      const ev = M.evaluateWaysGrid(grid, h.wildMult, h.baseEraMult, 1, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, h.extremeBonusMult);
      baseWaysSum += ev.waysTotal;
      ret += ev.totalWin;
      if (h.hasSunVault && ev.orbCount >= 6) {
        hrHits++;
        ret += simEraHoldFast('egypt', 5, 3, M.JACKPOTS, ev.orbCount, h, 1, null).total;
      }
      if (h.hasSapphire && ev.scCount > 0) {
        if (ev.scCount >= 3 || csprngInt(1000) < pPop * ev.scCount) {
          fsHits++;
          let spinsLeft = 8 + (h.hasEmerald ? h.greenSpins : 0) + (h.pb?.extraFsSpins || 0) + (h.extremeExtraFs || 0);
          let fsSum = 0, fsGuard = 0;
          while (spinsLeft > 0 && fsGuard < 60) {
            spinsLeft--; fsGuard++;
            const fg = stripsFs.map((st) => {
              const L = st.length, s = csprngInt(L);
              return [st[s], st[(s + 1) % L], st[(s + 2) % L]];
            });
            const fev = M.evaluateWaysGrid(fg, h.wildMult, h.blueMult * h.fsWaysBonusMult, 1, h.payMult, 1, 1, 1, 1);
            fsSum += fev.totalWin;
            if (h.hasSunVault && fev.orbCount >= 6) fsSum += simEraHoldFast('egypt', 5, 3, M.JACKPOTS, fev.orbCount, h, 1, null).total;
          }
          ret += fsSum;
        }
      }
    } else if (isGreece) {
      const res = resolveGreeceCascades(stripsBase, stops, h, 1, h.baseEraMult, false);
      baseWaysSum += res.totalWin;
      ret += res.totalWin;
      if (h.hasP1 && res.pearlCoords.length >= 6) {
        hrHits++;
        ret += simPoseidonCollectorFast(res.pearlCoords.length, h, 1, null).total;
      }
      if (h.hasP2 && res.boltCoords.length > 0) {
        if (res.boltCoords.length >= 3 || csprngInt(1000) < pPop * res.boltCoords.length) {
          fsHits++;
          ret += simOlympusFsFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP3 && res.oracleCoords.length > 0) {
        if (res.oracleCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * res.oracleCoords.length) {
          spHits++;
          ret += simOracleWheelFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP4 && res.labCoords.length > 0) {
        if (res.labCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * res.labCoords.length) {
          spHits++;
          ret += simLabyrinthFast(h, 1).total;
        }
      }
    } else if (isNorse) {
      const res = resolveNorseClusters(stripsBase, stops, h, null, 1, false, h.baseEraMult);
      baseWaysSum += res.totalWin;
      ret += res.totalWin;
      if (h.hasP1 && res.orbCoords.length >= 6) {
        hrHits++;
        ret += simValhallaHoardFast(res.orbCoords.length, h, 1, null).total;
      }
      if (h.hasP2 && res.fsCoords.length > 0) {
        if (res.fsCoords.length >= 3 || csprngInt(1000) < pPop * res.fsCoords.length) {
          fsHits++;
          ret += simRagnarokFsFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP3 && res.wheelCoords.length > 0) {
        if (res.wheelCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * res.wheelCoords.length) {
          spHits++;
          ret += simNineRealmsWheelFast(stripsFs, h, 1, null).total;
        }
      }
    } else if (isCamelot) {
      const grid = stripsBase.map((st, c) => {
        const L = st.length, s = stops[c];
        return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
      });
      const ev = evaluateCamelotGrid(grid, h, h.baseEraMult, 1);
      baseWaysSum += ev.totalWin;
      ret += ev.totalWin;
      if (h.hasP1 && ev.sovereignCoords.length >= 6) {
        hrHits++;
        ret += simDragonHoardFast(ev.sovereignCoords.length, h, 1, null).total;
      }
      if (h.hasP2 && ev.siegeCoords.length > 0) {
        if (ev.siegeCoords.length >= 3 || csprngInt(1000) < pPop * ev.siegeCoords.length) {
          fsHits++;
          ret += simCamelotSiegeFsFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP3 && ev.joustCoords.length > 0) {
        if (ev.joustCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.joustCoords.length) {
          spHits++;
          ret += simJoustTournamentFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP4 && ev.lairCoords.length > 0) {
        if (ev.lairCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * ev.lairCoords.length) {
          spHits++;
          ret += simDragonLairFast(h, 1, null).total;
        }
      }
    } else if (isIndustrial) {
      const res = resolveIndustrialTumbles(stripsBase, stops, h, 1, 1, false, h.baseEraMult);
      baseWaysSum += res.totalWin;
      ret += res.totalWin;
      if (h.hasP1 && res.bullionCoords.length >= 6) {
        hrHits++;
        ret += simIronFoundryFast(res.bullionCoords.length, h, 1, null).total;
      }
      if (h.hasP2 && res.boilerCoords.length > 0) {
        if (res.boilerCoords.length >= 3 || csprngInt(1000) < pPop * res.boilerCoords.length) {
          fsHits++;
          ret += simSteamworksFsFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP3 && res.railCoords.length > 0) {
        if (res.railCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * res.railCoords.length) {
          spHits++;
          ret += simRailRaceFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP4 && res.safeCoords.length > 0) {
        if (res.safeCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * res.safeCoords.length) {
          spHits++;
          ret += simVaultHeistFast(h, 1, null).total;
        }
      }
    } else if (isWwii) {
      const grid = stripsBase.map((st, c) => {
        const L = st.length, s = stops[c];
        return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
      });
      const ev = evaluateWwiiGrid(grid, h, h.baseEraMult, 1);
      baseWaysSum += ev.totalWin;
      ret += ev.totalWin;
      if (h.hasP1 && ev.bondCoords.length >= 6) {
        hrHits++;
        ret += simBattleshipStrikeFast(ev.bondCoords.length, h, 1, null).total;
      }
      if (h.hasP2 && ev.blitzCoords.length > 0) {
        if (ev.blitzCoords.length >= 3 || csprngInt(1000) < pPop * ev.blitzCoords.length) {
          fsHits++;
          ret += simAirborneFsFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP3 && ev.convoyCoords.length > 0) {
        if (ev.convoyCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.convoyCoords.length) {
          spHits++;
          ret += simConvoyEscortFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP4 && ev.cipherCoords.length > 0) {
        if (ev.cipherCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * ev.cipherCoords.length) {
          spHits++;
          ret += simEnigmaCipherFast(h, 1, null).total;
        }
      }
    } else if (isApollo) {
      const grid = stripsBase.map((st, c) => {
        const L = st.length, s = stops[c];
        return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
      });
      const ev = evaluateApolloGrid(grid, h, h.baseEraMult, 1);
      baseWaysSum += ev.totalWin;
      ret += ev.totalWin;
      if (h.hasP1 && ev.podCoords.length >= 6) {
        hrHits++;
        ret += simLunarLandingFast(ev.podCoords.length, h, 1, null).total;
      }
      if (h.hasP2 && ev.orbitCoords.length > 0) {
        if (ev.orbitCoords.length >= 3 || csprngInt(1000) < pPop * ev.orbitCoords.length) {
          fsHits++;
          ret += simApolloOrbitalFsFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP3 && ev.ascentCoords.length > 0) {
        if (ev.ascentCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.ascentCoords.length) {
          spHits++;
          ret += simRocketAscentFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP4 && ev.descentCoords.length > 0) {
        if (ev.descentCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * ev.descentCoords.length) {
          spHits++;
          ret += simEagleDescentFast(h, 1, null).total;
        }
      }
    } else if (isModern) {
      const { stops: nudgedStops } = applyModernAutoNudge(stripsBase, stops, h, { isFs: false });
      const grid = stripsBase.map((st, c) => {
        const L = st.length, s = nudgedStops[c];
        return [st[s], st[(s + 1) % L], st[(s + 2) % L]];
      });
      const ev = evaluateModernGrid(grid, h, h.baseEraMult, 1, { isFs: false });
      baseWaysSum += ev.totalWin;
      ret += ev.totalWin;
      if (h.hasP1 && ev.orbCoords.length >= 3) {
        hrHits++;
        ret += simDataVaultFast(ev.orbCoords.length, h, 1, null).total;
      }
      if (h.hasP2 && ev.neonCoords.length > 0) {
        if (ev.neonCoords.length >= 3 || csprngInt(1000) < pPop * ev.neonCoords.length) {
          fsHits++;
          ret += simSiliconFsFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP3 && ev.elevCoords.length > 0) {
        if (ev.elevCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.elevCoords.length) {
          spHits++;
          ret += simPenthouseElevatorFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP4 && ev.ipoCoords.length > 0) {
        if (ev.ipoCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * ev.ipoCoords.length) {
          spHits++;
          ret += simGlobalIpoFast(h, 1, null).total;
        }
      }
    } else {
      const grid = stripsBase.map((st, c) => {
        const L = st.length, s = stops[c];
        return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
      });
      const ev = evaluateRomeGrid(grid, h, h.baseEraMult, 1, null);
      baseWaysSum += ev.totalWin;
      ret += ev.totalWin;
      if (h.hasP1 && ev.denariusCoords.length >= 6) {
        hrHits++;
        ret += simCaesarTriumphFast(ev.denariusCoords.length, h, 1, null).total;
      }
      if (h.hasP2 && ev.arenaCoords.length > 0) {
        if (ev.arenaCoords.length >= 3 || csprngInt(1000) < pPop * ev.arenaCoords.length) {
          fsHits++;
          ret += simColosseumFsFast(stripsFs, h, 1, null).total;
        }
      }
      if (h.hasP3 && ev.raceCoords.length > 0) {
        if (ev.raceCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.raceCoords.length) {
          spHits++;
          ret += simChariotRaceFast(h, 1, null).total;
        }
      }
    }
    totalRet += ret;
  }

  const baseWays = baseWaysSum / sampleCount;
  // Reference base ways for Extreme mode Bounties & Golden Events
  let refBaseWays = baseWays;
  if (h.volatility === 'extreme') {
    let refSum = 0;
    const refN = Math.min(400, sampleCount);
    for (let i = 0; i < refN; i++) {
      const st = stripsFs.map((s) => csprngInt(s.length));
      if (isEgypt) {
        const g = stripsFs.map((s, c) => [s[st[c]], s[(st[c] + 1) % s.length], s[(st[c] + 2) % s.length]]);
        refSum += M.evaluateWaysGrid(g, h.wildMult, 1, 1, h.payMult, 1, 1, 1, 1).totalWin;
      } else if (isGreece) refSum += resolveGreeceCascades(stripsFs, st, h, 1, 1, false).totalWin;
      else if (isNorse) refSum += resolveNorseClusters(stripsFs, st, h, null, 1, false, 1).totalWin;
      else if (isCamelot) {
        const g = stripsFs.map((s, c) => [s[st[c]], s[(st[c] + 1) % s.length], s[(st[c] + 2) % s.length], s[(st[c] + 3) % s.length]]);
        refSum += evaluateCamelotGrid(g, h, 1, 1).totalWin;
      } else if (isIndustrial) {
        refSum += resolveIndustrialTumbles(stripsFs, st, h, 1, 1, false, 1).totalWin;
      } else if (isWwii) {
        const g = stripsFs.map((s, c) => [s[st[c]], s[(st[c] + 1) % s.length], s[(st[c] + 2) % s.length], s[(st[c] + 3) % s.length]]);
        refSum += evaluateWwiiGrid(g, h, 1, 1).totalWin;
      } else if (isApollo) {
        const g = stripsFs.map((s, c) => [s[st[c]], s[(st[c] + 1) % s.length], s[(st[c] + 2) % s.length], s[(st[c] + 3) % s.length]]);
        refSum += evaluateApolloGrid(g, h, 1, 1).totalWin;
      } else if (isModern) {
        const g = stripsFs.map((s, c) => [s[st[c]], s[(st[c] + 1) % s.length], s[(st[c] + 2) % s.length]]);
        refSum += evaluateModernGrid(g, h, 1, 1, { isFs: false }).totalWin;
      } else {
        const g = stripsFs.map((s, c) => [s[st[c]], s[(st[c] + 1) % s.length], s[(st[c] + 2) % s.length], s[(st[c] + 3) % s.length]]);
        refSum += evaluateRomeGrid(g, h, 1, 1, null).totalWin;
      }
    }
    refBaseWays = Math.max(0.35, refSum / refN);
  }

  const exp = sampleCount / r1Len;
  let chi2 = 0;
  for (let i = 0; i < r1Len; i++) { const d = r1Hist[i] - exp; chi2 += (d * d) / exp; }

  return {
    rawRtp: totalRet / sampleCount,
    baseWays,
    refBaseWays,
    hrHits, fsHits, spHits,
    hrOneIn: hrHits > 0 ? sampleCount / hrHits : (h.hasP1 ? sampleCount : Infinity),
    fsOneIn: fsHits > 0 ? sampleCount / fsHits : (h.hasP2 ? sampleCount : Infinity),
    spOneIn: spHits > 0 ? sampleCount / spHits : Infinity,
    chi2, df: r1Len - 1,
  };
}

export {
  simEraHoldFast,
  simPoseidonCollectorFast, simOlympusFsFast, simOracleWheelFast, simLabyrinthFast,
  simCaesarTriumphFast, simColosseumFsFast, simChariotRaceFast,
  simValhallaHoardFast, simRagnarokFsFast, simNineRealmsWheelFast,
  simDragonHoardFast, simCamelotSiegeFsFast, simJoustTournamentFast, simDragonLairFast,
  simIronFoundryFast, simSteamworksFsFast, simRailRaceFast, simVaultHeistFast,
  simBattleshipStrikeFast, simAirborneFsFast, simConvoyEscortFast, simEnigmaCipherFast,
  simLunarLandingFast, simApolloOrbitalFsFast, simRocketAscentFast, simEagleDescentFast,
  simDataVaultFast, simSiliconFsFast, simPenthouseElevatorFast, simGlobalIpoFast,
  rollBonusRingMult,
  runEraSample,
};
