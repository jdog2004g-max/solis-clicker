import { BASE_COST, csprngInt } from '../math/index.js';
import {
  GREECE_REG, GREECE_REG_SET, GREECE_PAYTABLE, isGreeceScatter, isGreeceWild,
  ROME_REG, ROME_PAYTABLE, isRomeScatter, isRomeWild,
  NORSE_REG, NORSE_REG_SET, getNorseClusterPay, isNorseScatter, isNorseWild,
  CAMELOT_REG, CAMELOT_PAYTABLE, isCamelotScatter, isCamelotWild,
} from './data-ancient.js';
import {
  IND_REG, IND_REG_SET, IND_PAYTABLE, IND_GEAR_LUT, isIndustrialScatter, isIndustrialWild,
  WWII_REG, WWII_PAYTABLE, isWwiiScatter, isWwiiWild,
  APOLLO_REG, APOLLO_PAYTABLE, isApolloScatter, isApolloWild,
  MODERN_REG, MODERN_PAYTABLE, MODERN_HIGH_SET, MODERN_LOW_SET, MODERN_LINES, isModernScatter, isModernWild,
} from './data-modern.js';
import { drawEraOrbPrize } from './thresholds.js';

function rollGladiatorDuelMult(isEmperor, duelBonusAdd = 0) {
  const table = [2, 2, 2, 3, 3, 3, 4, 4, 5, 5, 8, 10];
  const raw = table[csprngInt(table.length)] + Math.min(5, duelBonusAdd);
  return isEmperor ? raw * 2 : raw;
}

function evalGreeceGridOnce(grid, h, globalMult, stake) {
  const gwMult = h.wildMult * 2.0;
  const wins = [];
  let waysTotal = 0;
  const winCellMask = Array.from({ length: 6 }, () => [false, false, false, false]);

  for (const sym of GREECE_REG) {
    const pays = GREECE_PAYTABLE[sym];
    let count = 0, effWays = 1;
    const matched = [];
    for (let c = 0; c < 6; c++) {
      let sc = 0, wc = 0, gwc = 0;
      const rows = [];
      for (let r = 0; r < 4; r++) {
        const cell = grid[c][r];
        if (cell === sym) { sc++; rows.push(r); }
        else if (cell === 'W_G') { wc++; rows.push(r); }
        else if (cell === 'GW_G') { gwc++; rows.push(r); }
      }
      if (sc + wc + gwc === 0) break;
      count++;
      effWays *= (sc + h.wildMult * wc + gwMult * gwc);
      matched.push(rows);
    }
    if (pays[count]) {
      const boost = count >= 5 ? h.fiveKindBoost : count === 4 ? h.fourKindBoost : h.lowKindBoost;
      const payout = (pays[count] / BASE_COST) * effWays * globalMult * h.payMult * boost * stake;
      waysTotal += payout;
      wins.push({ sym, count, effWays, payout });
      for (let c = 0; c < count; c++) for (const r of matched[c]) winCellMask[c][r] = true;
    }
  }
  return { wins, waysTotal, winCellMask };
}

function resolveGreeceCascades(strips, stops, h, startMult, stake, persistentMult = false) {
  const cursors = stops.slice();
  const grid = Array.from({ length: 6 }, (_, c) => {
    const st = strips[c], L = st.length, s = stops[c];
    return [st[s % L], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
  });

  const steps = [];
  let curMult = startMult;
  let totalWin = 0;

  for (let stepIdx = 0; stepIdx < 12; stepIdx++) {
    const ev = evalGreeceGridOnce(grid, h, curMult, stake);
    if (ev.waysTotal <= 0) break;
    totalWin += ev.waysTotal;
    const beforeGrid = grid.map((col) => [...col]);
    const shatterMask = Array.from({ length: 6 }, () => [false, false, false, false]);
    const dropRows = Array.from({ length: 6 }, () => [0, 0, 0, 0]);

    // Shatter winning regular/wild cells, compute exact physics drop distance for surviving & new symbols!
    for (let c = 0; c < 6; c++) {
      const kept = []; // { sym, fromRow }
      for (let r = 3; r >= 0; r--) {
        const sym = grid[c][r];
        const shatter = ev.winCellMask[c][r] && (GREECE_REG_SET.has(sym) || isGreeceWild(sym));
        shatterMask[c][r] = shatter;
        if (!shatter) kept.unshift({ sym, fromRow: r });
      }
      const need = 4 - kept.length;
      const st = strips[c], L = st.length;
      const incoming = [];
      for (let k = 0; k < need; k++) {
        cursors[c] = (cursors[c] - 1 + L) % L;
        incoming.unshift({ sym: st[cursors[c]], fromRow: -(k + 1) });
      }
      const fullCol = incoming.concat(kept);
      grid[c] = fullCol.map((x) => x.sym);
      for (let r = 0; r < 4; r++) {
        dropRows[c][r] = r - fullCol[r].fromRow;
      }
    }

    const nextMult = curMult + h.cascadeStep;
    steps.push({
      grid: beforeGrid,
      nextGrid: grid.map((col) => [...col]),
      winCellMask: ev.winCellMask,
      shatterMask,
      dropRows,
      wins: ev.wins,
      stepWin: ev.waysTotal,
      cascadeMult: curMult,
      nextCascadeMult: nextMult,
    });
    curMult = nextMult;
  }

  // Count bonus symbols on the final settled 6×4 grid
  let pearlCoords = [], boltCoords = [], oracleCoords = [], labCoords = [];
  for (let c = 0; c < 6; c++) {
    for (let r = 0; r < 4; r++) {
      const s = grid[c][r];
      if (s === 'PEARL') pearlCoords.push({ col: c, row: r });
      else if (s === 'BOLT') boltCoords.push({ col: c, row: r });
      else if (s === 'ORACLE') oracleCoords.push({ col: c, row: r });
      else if (s === 'LABYRINTH') labCoords.push({ col: c, row: r });
    }
  }

  return {
    finalGrid: grid, steps, cascadeCount: steps.length,
    endMult: persistentMult ? curMult : startMult,
    totalWin, pearlCoords, boltCoords, oracleCoords, labCoords,
  };
}

function evaluateRomeGrid(grid, h, globalMult, stake, stickyDuelMap = null) {
  const duelMults = {};
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 4; r++) {
      const key = `${c},${r}`;
      if (stickyDuelMap && stickyDuelMap[key]) {
        grid[c][r] = stickyDuelMap[key].sym;
        duelMults[key] = stickyDuelMap[key].mult;
      } else if (isRomeWild(grid[c][r])) {
        duelMults[key] = rollGladiatorDuelMult(grid[c][r] === 'GW_R', h.duelBonusAdd);
      }
    }
  }

  const wins = [];
  let waysTotal = 0;
  const winCellMask = Array.from({ length: 5 }, () => [false, false, false, false]);

  for (const sym of ROME_REG) {
    const pays = ROME_PAYTABLE[sym];
    let count = 0, effWays = 1, duelAddSum = 0;
    const matched = [];
    for (let c = 0; c < 5; c++) {
      let sc = 0, wc = 0, colDuelBonus = 0;
      const rows = [];
      for (let r = 0; r < 4; r++) {
        const cell = grid[c][r];
        if (cell === sym) { sc++; rows.push(r); }
        else if (isRomeWild(cell)) { wc++; colDuelBonus += (duelMults[`${c},${r}`] || 2); rows.push(r); }
      }
      if (sc + wc === 0) break;
      count++;
      effWays *= (sc + wc);
      duelAddSum += colDuelBonus;
      matched.push(rows);
    }
    if (pays[count]) {
      const boost = count >= 5 ? h.fiveKindBoost : count === 4 ? h.fourKindBoost : h.lowKindBoost;
      const duelMultTotal = duelAddSum > 0 ? (1 + duelAddSum * 0.65) : 1;
      const payout = (pays[count] / BASE_COST) * effWays * duelMultTotal * globalMult * h.payMult * boost * stake;
      waysTotal += payout;
      wins.push({ sym, count, effWays, duelMultTotal, payout });
      for (let c = 0; c < count; c++) for (const r of matched[c]) winCellMask[c][r] = true;
    }
  }

  const denariusCoords = [], arenaCoords = [], raceCoords = [], triumphCoords = [];
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 4; r++) {
      const s = grid[c][r];
      if (s === 'DENARIUS') denariusCoords.push({ col: c, row: r });
      else if (s === 'ARENA') arenaCoords.push({ col: c, row: r });
      else if (s === 'RACE') raceCoords.push({ col: c, row: r });
      else if (s === 'TRIUMPH') triumphCoords.push({ col: c, row: r });
    }
  }
  const maxDuelMult = Object.values(duelMults).reduce((a, b) => Math.max(a, b), 0);
  return {
    wins, waysTotal, totalWin: waysTotal, winCellMask, duelMults, maxDuelMult,
    denariusCoords, arenaCoords, raceCoords, triumphCoords,
  };
}

/* =========================================================================
   CAMELOT 5×4 EXPANDING EXCALIBUR WILDS + MYSTERY SHIELDS EVALUATOR
   ========================================================================= */
function rollCamelotMysterySymbol() {
  const r = csprngInt(100);
  if (r < 6) return 'W_C';
  if (r < 24) return 'ARTHUR';
  if (r < 42) return 'DRAGON';
  if (r < 58) return 'MERLIN';
  if (r < 74) return 'KNIGHT';
  if (r < 88) return 'GRAIL';
  return 'CASTLE';
}

function rollExcaliburReelMult(isGolden, bonusAdd = 0) {
  const r = csprngInt(100);
  let m = r < 52 ? 2 : r < 82 ? 3 : r < 95 ? 4 : 5;
  m += Math.min(4, bonusAdd);
  if (isGolden) m *= 2;
  return Math.min(12, m);
}

function evaluateCamelotGrid(rawGrid, h, globalMult = 1, stake = 1, opts = {}) {
  const { stickyFrames = null, fsExpandBonus = 0 } = opts;
  const grid = rawGrid.map((col) => [...col]);

  // 1. Natural Excalibur Wilds on Reels 2–4 expand full-reel!
  const expandedReels = {};
  for (let c = 1; c <= 3; c++) {
    let hasW = false, isGold = false, originRow = 1;
    for (let r = 0; r < 4; r++) {
      if (grid[c][r] === 'W_C') { if (!hasW) originRow = r; hasW = true; }
      else if (grid[c][r] === 'GW_C') { if (!hasW) originRow = r; hasW = true; isGold = true; }
    }
    if (hasW) {
      const mult = rollExcaliburReelMult(isGold, h.duelBonusAdd + fsExpandBonus);
      expandedReels[c] = { mult, isGolden: isGold, originRow };
      for (let r = 0; r < 4; r++) {
        if (!isCamelotScatter(grid[c][r]) && grid[c][r] !== 'SOVEREIGN') {
          grid[c][r] = isGold ? 'GW_C' : 'W_C';
        }
      }
    }
  }

  // 2. Knight Mystery Shields + Sticky Siege Frames flip together into the SAME symbol (or single-cell Wilds)
  const mysteryCoords = [];
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 4; r++) {
      const key = `${c},${r}`;
      if (!expandedReels[c] && (rawGrid[c][r] === 'MYSTERY' || (stickyFrames && stickyFrames.has(key)))) {
        mysteryCoords.push({ col: c, row: r });
      }
    }
  }
  const mysteryRevealSym = mysteryCoords.length ? rollCamelotMysterySymbol() : null;
  if (mysteryRevealSym) {
    for (const pt of mysteryCoords) {
      if (!isCamelotScatter(grid[pt.col][pt.row]) && grid[pt.col][pt.row] !== 'SOVEREIGN') {
        grid[pt.col][pt.row] = mysteryRevealSym;
      }
    }
  }

  const wins = [];
  let waysTotal = 0;
  const winCellMask = Array.from({ length: 5 }, () => [false, false, false, false]);

  for (const sym of CAMELOT_REG) {
    let count = 0;
    let effWays = 1;
    let expandAddSum = 0;
    const matched = [];
    for (let c = 0; c < 5; c++) {
      let mSym = 0, mW = 0;
      const rowsHit = [];
      for (let r = 0; r < 4; r++) {
        const s = grid[c][r];
        if (s === sym) { mSym++; rowsHit.push(r); }
        else if (isCamelotWild(s)) { mW++; rowsHit.push(r); }
      }
      if (mSym + mW === 0) break;
      count++;
      // An expanded Excalibur reel counts as 2 Wild ways + adds its Excalibur Multiplier cleanly (no exponential explosion)
      if (expandedReels[c] && mW > 0) {
        effWays *= 2;
        expandAddSum += (expandedReels[c].mult - 1);
      } else {
        effWays *= (mSym + mW);
      }
      matched.push(rowsHit);
    }
    const pays = CAMELOT_PAYTABLE[sym];
    if (count >= 3 && pays && pays[count]) {
      let boost = 1;
      if (count === 3) boost = h.lowKindBoost;
      else if (count === 4) boost = h.fourKindBoost;
      else if (count >= 5) boost = h.fiveKindBoost;
      const expandMultTotal = expandAddSum > 0 ? (1 + expandAddSum * 0.55) : 1;
      const payout = (pays[count] / BASE_COST) * effWays * expandMultTotal * globalMult * h.payMult * boost * stake;
      waysTotal += payout;
      wins.push({ sym, count, effWays, duelMultTotal: expandMultTotal, payout });
      for (let c = 0; c < count; c++) for (const r of matched[c]) winCellMask[c][r] = true;
    }
  }

  const sovereignCoords = [], siegeCoords = [], joustCoords = [], lairCoords = [];
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 4; r++) {
      const s = rawGrid[c][r];
      if (s === 'SOVEREIGN') sovereignCoords.push({ col: c, row: r });
      else if (s === 'SIEGE') siegeCoords.push({ col: c, row: r });
      else if (s === 'JOUST') joustCoords.push({ col: c, row: r });
      else if (s === 'LAIR') lairCoords.push({ col: c, row: r });
    }
  }

  return {
    resolvedGrid: grid, wins, waysTotal, totalWin: waysTotal, winCellMask,
    mysteryCoords, mysteryRevealSym, expandedReels,
    sovereignCoords, siegeCoords, joustCoords, lairCoords,
  };
}

/* =========================================================================
   NORSE 6×5 CLUSTER-PAYS + RUNE MULTIPLIER SPOTS EVALUATOR
   ========================================================================= */
function createEmptyRuneSpots() {
  return Array.from({ length: 6 }, () => [0, 0, 0, 0, 0]);
}

function cloneRuneSpots(spots) {
  if (!spots) return createEmptyRuneSpots();
  return spots.map((col) => col.slice());
}

function evalNorseGridOnce(grid, runeSpots, h, globalMult, stake) {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const wins = [];
  let clusterTotal = 0;
  let maxClusterSize = 0;
  const winCellMask = Array.from({ length: 6 }, () => [false, false, false, false, false]);

  for (const sym of NORSE_REG) {
    const visited = Array.from({ length: 6 }, () => [false, false, false, false, false]);
    for (let c = 0; c < 6; c++) {
      for (let r = 0; r < 5; r++) {
        if (visited[c][r] || grid[c][r] !== sym) continue;
        const queue = [[c, r]];
        visited[c][r] = true;
        const cells = [];
        let wc = 0, gwc = 0;
        while (queue.length > 0) {
          const [cc, rr] = queue.shift();
          cells.push([cc, rr]);
          const cur = grid[cc][rr];
          if (cur === 'W_N') wc++;
          else if (cur === 'GW_N') gwc++;
          for (const [dc, dr] of dirs) {
            const nc = cc + dc, nr = rr + dr;
            if (nc < 0 || nc >= 6 || nr < 0 || nr >= 5 || visited[nc][nr]) continue;
            const ns = grid[nc][nr];
            if (ns === sym || isNorseWild(ns)) {
              visited[nc][nr] = true;
              queue.push([nc, nr]);
            }
          }
        }
        const size = cells.length;
        if (size >= 5) {
          if (size > maxClusterSize) maxClusterSize = size;
          const basePay = getNorseClusterPay(sym, size);
          let spotSum = 0;
          for (const [cc, rr] of cells) {
            winCellMask[cc][rr] = true;
            if (runeSpots[cc][rr] > 0) spotSum += runeSpots[cc][rr];
          }
          const spotMult = spotSum > 0 ? Math.max(1, spotSum * h.runeSpotScale) : 1;
          const wildBoost = 1 + wc * Math.max(0.5, (h.wildMult - 1) * 0.55) + gwc * Math.max(1.2, h.wildMult);
          const volBoost = size >= 9 ? h.fiveKindBoost : size >= 7 ? h.fourKindBoost : h.lowKindBoost;
          const payout = (basePay / BASE_COST) * spotMult * wildBoost * globalMult * h.payMult * volBoost * stake;
          clusterTotal += payout;
          wins.push({ sym, count: size, spotMult, wildBoost, payout, cells });
        }
      }
    }
  }
  return { wins, clusterTotal, maxClusterSize, winCellMask };
}

function resolveNorseClusters(strips, stops, h, initRuneSpots, stake, persistentSpots = false, globalMult = 1) {
  const cursors = stops.slice();
  const grid = Array.from({ length: 6 }, (_, c) => {
    const st = strips[c], L = st.length, s = stops[c];
    return [st[s % L], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L], st[(s + 4) % L]];
  });
  const runeSpots = cloneRuneSpots(initRuneSpots);
  const steps = [];
  let totalWin = 0;
  let maxClusterSize = 0;

  for (let stepIdx = 0; stepIdx < 12; stepIdx++) {
    const ev = evalNorseGridOnce(grid, runeSpots, h, globalMult, stake);
    if (ev.clusterTotal <= 0) break;
    totalWin += ev.clusterTotal;
    if (ev.maxClusterSize > maxClusterSize) maxClusterSize = ev.maxClusterSize;
    const beforeGrid = grid.map((col) => [...col]);
    const beforeSpots = cloneRuneSpots(runeSpots);
    const shatterMask = Array.from({ length: 6 }, () => [false, false, false, false, false]);
    const dropRows = Array.from({ length: 6 }, () => [0, 0, 0, 0, 0]);

    for (let c = 0; c < 6; c++) {
      const kept = [];
      for (let r = 4; r >= 0; r--) {
        const sym = grid[c][r];
        const shatter = ev.winCellMask[c][r] && (NORSE_REG_SET.has(sym) || isNorseWild(sym));
        shatterMask[c][r] = shatter;
        if (shatter) {
          const curSpot = runeSpots[c][r];
          runeSpots[c][r] = curSpot === 0 ? 2 : Math.min(h.maxRuneSpot, curSpot * 2);
        } else {
          kept.unshift({ sym, fromRow: r });
        }
      }
      const need = 5 - kept.length;
      const st = strips[c], L = st.length;
      const incoming = [];
      for (let k = 0; k < need; k++) {
        cursors[c] = (cursors[c] - 1 + L) % L;
        incoming.unshift({ sym: st[cursors[c]], fromRow: -(k + 1) });
      }
      const fullCol = incoming.concat(kept);
      grid[c] = fullCol.map((x) => x.sym);
      for (let r = 0; r < 5; r++) dropRows[c][r] = r - fullCol[r].fromRow;
    }

    steps.push({
      grid: beforeGrid,
      nextGrid: grid.map((col) => [...col]),
      beforeSpots,
      afterSpots: cloneRuneSpots(runeSpots),
      winCellMask: ev.winCellMask,
      shatterMask,
      dropRows,
      wins: ev.wins,
      stepWin: ev.clusterTotal,
      maxClusterSize: ev.maxClusterSize,
    });
  }

  const orbCoords = [], fsCoords = [], wheelCoords = [];
  for (let c = 0; c < 6; c++) {
    for (let r = 0; r < 5; r++) {
      const s = grid[c][r];
      if (s === 'BIFROST') orbCoords.push({ col: c, row: r });
      else if (s === 'RAGNAROK') fsCoords.push({ col: c, row: r });
      else if (s === 'YGGDRASIL') wheelCoords.push({ col: c, row: r });
    }
  }

  return {
    finalGrid: grid,
    steps,
    cascadeCount: steps.length,
    maxClusterSize,
    endRuneSpots: persistentSpots ? runeSpots : createEmptyRuneSpots(),
    totalWin,
    orbCoords,
    fsCoords,
    wheelCoords,
  };
}

function rollIndustrialGearMult(h, isFs = false) {
  let raw = IND_GEAR_LUT[csprngInt(IND_GEAR_LUT.length)];
  const floorAdd = Math.min(4, (h.upg.wildMult || 0));
  const scale = (1 + (h.upg.hotStreak || 0) * 0.12) * (h.gearVolMult || 1.0);
  let m = Math.round((raw + floorAdd) * scale * (isFs ? 1.15 : 1.0));
  return Math.max(2, Math.min(50, m));
}

function evalIndustrialGridOnce(grid, h, stake) {
  const counts = {};
  const coords = {};
  const wildCoords = [];
  let wildBonus = 0;
  for (let c = 0; c < 6; c++) {
    for (let r = 0; r < 5; r++) {
      const s = grid[c][r];
      if (IND_REG_SET.has(s)) {
        counts[s] = (counts[s] || 0) + 1;
        if (!coords[s]) coords[s] = [];
        coords[s].push({ col: c, row: r });
      } else if (s === 'W_I') {
        wildBonus += 1;
        wildCoords.push({ col: c, row: r });
      } else if (s === 'GW_I') {
        wildBonus += 2;
        wildCoords.push({ col: c, row: r });
      }
    }
  }
  const wins = [];
  let rawTotal = 0;
  const winCellMask = Array.from({ length: 6 }, () => [false, false, false, false, false]);
  let usedWild = false;

  for (const sym of IND_REG) {
    const nat = counts[sym] || 0;
    if (nat < 5) continue;
    const tot = nat + wildBonus;
    if (tot < 8) continue;
    const pays = IND_PAYTABLE[sym];
    const tierKey = tot >= 12 ? 12 : tot >= 10 ? 10 : 8;
    const boost = tot >= 12 ? h.fiveKindBoost : tot >= 10 ? h.fourKindBoost : h.lowKindBoost;
    const payout = (pays[tierKey] / BASE_COST) * h.payMult * boost * stake;
    rawTotal += payout;
    wins.push({ sym, count: tot, natCount: nat, payout });
    for (const pt of coords[sym]) winCellMask[pt.col][pt.row] = true;
    if (wildCoords.length) usedWild = true;
  }
  if (usedWild) {
    for (const pt of wildCoords) winCellMask[pt.col][pt.row] = true;
  }
  return { wins, rawTotal, winCellMask };
}

function resolveIndustrialTumbles(strips, stops, h, persistMult = 1, stake = 1, isFs = false, baseGlobalMult = 1) {
  const cursors = stops.slice();
  const grid = Array.from({ length: 6 }, (_, c) => {
    const st = strips[c], L = st.length, s = stops[c];
    return [st[s % L], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L], st[(s + 4) % L]];
  });
  // Track per-cell rolled Gear Multiplier so Gears stay intact across tumbles!
  const gearValGrid = Array.from({ length: 6 }, (_, c) =>
    grid[c].map((s) => (s === 'GEAR_MULT' ? rollIndustrialGearMult(h, isFs) : 0))
  );

  const steps = [];
  let rawSpinWin = 0;

  for (let stepIdx = 0; stepIdx < 12; stepIdx++) {
    const ev = evalIndustrialGridOnce(grid, h, stake);
    if (ev.rawTotal <= 0) break;
    rawSpinWin += ev.rawTotal;

    const beforeGrid = grid.map((col) => [...col]);
    const beforeGears = gearValGrid.map((col) => [...col]);
    const shatterMask = Array.from({ length: 6 }, () => [false, false, false, false, false]);
    const dropRows = Array.from({ length: 6 }, () => [0, 0, 0, 0, 0]);

    for (let c = 0; c < 6; c++) {
      const kept = [];
      for (let r = 4; r >= 0; r--) {
        const sym = grid[c][r];
        const shatter = ev.winCellMask[c][r] && (IND_REG_SET.has(sym) || isIndustrialWild(sym));
        shatterMask[c][r] = shatter;
        if (!shatter) kept.unshift({ sym, gearVal: gearValGrid[c][r], fromRow: r });
      }
      const need = 5 - kept.length;
      const st = strips[c], L = st.length;
      const incoming = [];
      for (let k = 0; k < need; k++) {
        cursors[c] = (cursors[c] - 1 + L) % L;
        const ns = st[cursors[c]];
        incoming.unshift({ sym: ns, gearVal: ns === 'GEAR_MULT' ? rollIndustrialGearMult(h, isFs) : 0, fromRow: -(k + 1) });
      }
      const fullCol = incoming.concat(kept);
      grid[c] = fullCol.map((x) => x.sym);
      gearValGrid[c] = fullCol.map((x) => x.gearVal);
      for (let r = 0; r < 5; r++) dropRows[c][r] = r - fullCol[r].fromRow;
    }

    steps.push({
      grid: beforeGrid,
      gearValGrid: beforeGears,
      nextGrid: grid.map((col) => [...col]),
      nextGearValGrid: gearValGrid.map((col) => [...col]),
      winCellMask: ev.winCellMask,
      shatterMask,
      dropRows,
      wins: ev.wins,
      stepRawWin: ev.rawTotal,
    });
  }

  const gearCoords = [];
  let spinGearSum = 0;
  const bullionCoords = [], boilerCoords = [], railCoords = [], safeCoords = [];
  for (let c = 0; c < 6; c++) {
    for (let r = 0; r < 5; r++) {
      const s = grid[c][r];
      if (s === 'GEAR_MULT') {
        const mv = gearValGrid[c][r] || 2;
        gearCoords.push({ col: c, row: r, mult: mv });
        spinGearSum += mv;
      } else if (s === 'BULLION') bullionCoords.push({ col: c, row: r });
      else if (s === 'BOILER') boilerCoords.push({ col: c, row: r });
      else if (s === 'RAIL') railCoords.push({ col: c, row: r });
      else if (s === 'SAFE') safeCoords.push({ col: c, row: r });
    }
  }

  let appliedGearMult = 1;
  let endPersistMult = persistMult;
  if (rawSpinWin > 0) {
    if (isFs) {
      if (spinGearSum > 0) {
        endPersistMult = Math.min(200, (persistMult <= 1 ? 0 : persistMult) + spinGearSum);
      }
      appliedGearMult = Math.max(1, endPersistMult);
    } else {
      appliedGearMult = spinGearSum > 0 ? spinGearSum : 1;
    }
  }
  const totalWin = rawSpinWin * appliedGearMult * baseGlobalMult;

  return {
    finalGrid: grid,
    finalGearValGrid: gearValGrid,
    steps,
    cascadeCount: steps.length,
    rawSpinWin,
    spinGearSum,
    appliedGearMult,
    endPersistMult,
    totalWin,
    gearCoords,
    bullionCoords,
    boilerCoords,
    railCoords,
    safeCoords,
  };
}

function rollWwiiRadarMult(h) {
  const r = csprngInt(100);
  let base = r < 54 ? 2 : r < 82 ? 3 : r < 95 ? 4 : 5;
  base += Math.min(3, Math.floor((h.upg.wildMult || 0) / 2) + Math.floor((h.upg.hotStreak || 0) / 4));
  return Math.min(8, base);
}

function evaluateWwiiGrid(rawGrid, h, globalMult = 1, stake = 1, opts = {}) {
  const { persistentLocks = null, isFs = false } = opts;
  const grid = rawGrid.map((col) => [...col]);

  // 1. Airborne Paratrooper Wild Drops (reels 2–4 over non-bonus cells)
  const paraDrops = [];
  const dropChance = isFs ? 68 : (h.volatility === 'high' ? 32 : 16);
  if ((isFs || h.volatility !== 'extreme') && csprngInt(100) < dropChance) {
    const dropCnt = csprngInt(100) < (isFs ? 55 : 35) ? 2 : 1;
    for (let d = 0; d < dropCnt; d++) {
      const c = 1 + csprngInt(3);
      const r = csprngInt(4);
      const cur = grid[c][r];
      if (!isWwiiScatter(cur) && cur !== 'BOND' && !isWwiiWild(cur) && cur !== 'BLANK') {
        grid[c][r] = (h.hasMastery && csprngInt(100) < 25) ? 'GW_W' : 'W_W';
        paraDrops.push({ col: c, row: r, sym: grid[c][r] });
      }
    }
  }

  // 2. Tactical Sweeping Radar Lock-On Multipliers
  const radarLocks = persistentLocks ? { ...persistentLocks } : {};
  const newRadarCells = [];
  const radarChance = h.volatility === 'high' ? 65 : 42;
  if ((isFs || h.volatility !== 'extreme') && (isFs || csprngInt(100) < radarChance)) {
    const sweepCnt = isFs ? 2 : (1 + csprngInt(3));
    for (let s = 0; s < sweepCnt; s++) {
      const c = csprngInt(5);
      const r = csprngInt(4);
      const key = `${c},${r}`;
      if (isFs) {
        if (radarLocks[key]) {
          radarLocks[key] = Math.min(16, radarLocks[key] * 2);
          newRadarCells.push({ col: c, row: r, mult: radarLocks[key], upgraded: true });
        } else if (Object.keys(radarLocks).length < 7) {
          radarLocks[key] = 2;
          newRadarCells.push({ col: c, row: r, mult: 2, upgraded: false });
        }
      } else if (!radarLocks[key]) {
        const mv = rollWwiiRadarMult(h);
        radarLocks[key] = mv;
        newRadarCells.push({ col: c, row: r, mult: mv, upgraded: false });
      }
    }
  }

  const wins = [];
  let waysTotal = 0;
  let radarTriggered = false;
  const winCellMask = Array.from({ length: 5 }, () => [false, false, false, false]);

  for (const sym of WWII_REG) {
    const pays = WWII_PAYTABLE[sym];
    let count = 0, effWays = 1, radarAddSum = 0;
    const matched = [];
    for (let c = 0; c < 5; c++) {
      let mSym = 0, mW = 0, mGW = 0;
      const rowsHit = [];
      for (let r = 0; r < 4; r++) {
        const cell = grid[c][r];
        if (cell === sym) { mSym++; rowsHit.push(r); }
        else if (cell === 'W_W') { mW++; rowsHit.push(r); }
        else if (cell === 'GW_W') { mGW++; rowsHit.push(r); }
      }
      if (mSym + mW + mGW === 0) break;
      count++;
      effWays *= (mSym + mW * h.wildMult + mGW * h.wildMult * 2);
      for (const r of rowsHit) {
        const lk = radarLocks[`${c},${r}`];
        if (lk && lk > 1) radarAddSum += (lk - 1);
      }
      matched.push(rowsHit);
    }
    if (pays[count]) {
      const boost = count >= 5 ? h.fiveKindBoost : count === 4 ? h.fourKindBoost : h.lowKindBoost;
      const radarMultTotal = radarAddSum > 0 ? (1 + radarAddSum * 0.52) : 1;
      if (radarAddSum > 0) radarTriggered = true;
      const payout = (pays[count] / BASE_COST) * effWays * radarMultTotal * globalMult * h.payMult * boost * stake;
      waysTotal += payout;
      wins.push({ sym, count, effWays, radarMultTotal, payout });
      for (let c = 0; c < count; c++) for (const r of matched[c]) winCellMask[c][r] = true;
    }
  }

  const bondCoords = [], blitzCoords = [], convoyCoords = [], cipherCoords = [];
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 4; r++) {
      const s = grid[c][r];
      if (s === 'BOND') bondCoords.push({ col: c, row: r });
      else if (s === 'BLITZ_FS') blitzCoords.push({ col: c, row: r });
      else if (s === 'CONVOY') convoyCoords.push({ col: c, row: r });
      else if (s === 'CIPHER') cipherCoords.push({ col: c, row: r });
    }
  }

  return {
    resolvedGrid: grid,
    wins,
    waysTotal,
    totalWin: waysTotal,
    winCellMask,
    paraDrops,
    radarLocks,
    newRadarCells,
    radarTriggered,
    bondCoords,
    blitzCoords,
    convoyCoords,
    cipherCoords,
  };
}

function rollApolloLaserMult(h) {
  const basePool = [2, 2, 3, 3, 4, 5, 6];
  const bonus = Math.min(4, Math.floor((h.upg.wildMult || 0) + Math.floor((h.upg.hotStreak || 0) / 2)));
  return Math.min(10, basePool[csprngInt(basePool.length)] + bonus);
}

function evaluateApolloGrid(rawGrid, h, globalMult = 1, stake = 1, opts = {}) {
  const { lockedSplits = null, isFs = false } = opts || {};
  const resolvedGrid = rawGrid.map((col) => [...col]);
  const nextLockedSplits = lockedSplits ? { ...lockedSplits } : {};
  const splitMap = {}; // "c,r" -> { factor: 2|3, sym }
  const laserMap = {}; // "c,r" -> mult (2..10)
  const splitEvents = [];
  const laserEvents = [];
  const podCoords = [], orbitCoords = [], ascentCoords = [], descentCoords = [];
  const revealPool = ['SATURN', 'LANDER', 'ASTRONAUT', 'CAPSULE', 'SATELLITE', 'ROVER'];
  const sharedSplitSym = revealPool[csprngInt(revealPool.length)];

  // 1. Collect bonus coords & resolve Split-Boosters (2× or 3× ways per cell!)
  const addedInCol = [0, 0, 0, 0, 0];
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < resolvedGrid[c].length; r++) {
      const s = resolvedGrid[c][r];
      if (s === 'LUNAR_POD') podCoords.push({ col: c, row: r });
      else if (s === 'ORBIT_FS') orbitCoords.push({ col: c, row: r });
      else if (s === 'ROCKET_STG') ascentCoords.push({ col: c, row: r });
      else if (s === 'EAGLE_PAD') descentCoords.push({ col: c, row: r });
      else if (s === 'SPLIT_BOOST' && (isFs || h.volatility !== 'extreme')) {
        const factor = (csprngInt(100) < (h.volatility === 'high' || isFs ? 48 : 35)) ? 3 : 2;
        resolvedGrid[c][r] = sharedSplitSym;
        if (isFs) {
          const curRows = resolvedGrid[c].length + addedInCol[c];
          const targetRows = curRows >= 7 ? 7
            : curRows === 6 ? (factor >= 3 ? 7 : 6)
            : curRows === 5 ? 6
            : (3 + factor);
          const delta = Math.max(0, targetRows - curRows);
          if (delta > 0) {
            addedInCol[c] += delta;
            nextLockedSplits[c] = (curRows + delta) - 3;
            splitMap[`${c},${r}`] = { factor: 1 + delta, sym: sharedSplitSym };
            splitEvents.push({ col: c, row: r, factor: 1 + delta, sym: sharedSplitSym });
          }
        } else {
          splitMap[`${c},${r}`] = { factor, sym: sharedSplitSym };
          splitEvents.push({ col: c, row: r, factor, sym: sharedSplitSym });
        }
      }
    }
  }

  // 2. Satellite Laser Sweep: beams down 2×–6× Orbital Wilds onto reels 1..3!
  if (isFs || h.volatility !== 'extreme') {
    const laserChance = isFs ? 30 : (h.volatility === 'high' ? 24 : 16);
    if (csprngInt(100) < laserChance) {
      const cands = [];
      for (let c = 1; c <= 3; c++) {
        for (let r = 0; r < resolvedGrid[c].length; r++) {
          const s = resolvedGrid[c][r];
          if (s !== 'LUNAR_POD' && !isApolloScatter(s) && s !== 'BLANK' && !isApolloWild(s)) {
            cands.push({ col: c, row: r });
          }
        }
      }
      const zapCount = Math.min(cands.length, isFs ? (1 + (csprngInt(100) < 35 ? 1 : 0)) : 1);
      for (let z = 0; z < zapCount; z++) {
        const idx = csprngInt(cands.length);
        const pt = cands.splice(idx, 1)[0];
        const m = rollApolloLaserMult(h);
        resolvedGrid[pt.col][pt.row] = 'W_A';
        laserMap[`${pt.col},${pt.row}`] = m;
        laserEvents.push({ col: pt.col, row: pt.row, mult: m });
      }
    }
  }

  // 3. Compute dynamic Ways across all 5 reels (in FS, resolvedGrid[c] already holds 4..7 real symbols!)
  const colWays = [0, 0, 0, 0, 0];
  let totalWays = 1;
  for (let c = 0; c < 5; c++) {
    let cSum = 0;
    for (let r = 0; r < resolvedGrid[c].length; r++) {
      cSum += splitMap[`${c},${r}`]?.factor || 1;
    }
    colWays[c] = cSum;
    totalWays *= cSum;
  }

  // 4. Evaluate 5-reel Split-Booster Ways Payouts + Orbital Laser Wild multipliers
  const winCellMask = Array.from({ length: 5 }, (_, c) => new Array(resolvedGrid[c].length).fill(false));
  const wins = [];
  let totalWin = 0;
  let orbitalWildCount = laserEvents.length;
  for (let c = 0; c < 5; c++) for (let r = 0; r < resolvedGrid[c].length; r++) {
    if (isApolloWild(resolvedGrid[c][r]) && !laserMap[`${c},${r}`]) orbitalWildCount++;
  }

  const basePayScale = (h.payMult || 1) * globalMult;
  for (const sym of APOLLO_REG) {
    const pays = APOLLO_PAYTABLE[sym];
    let len = 0;
    let ways = 1;
    let laserBonusSum = 0;
    const symCoords = [];
    for (let c = 0; c < 5; c++) {
      let matchUnits = 0;
      for (let r = 0; r < resolvedGrid[c].length; r++) {
        const s = resolvedGrid[c][r];
        const unit = splitMap[`${c},${r}`]?.factor || 1;
        if (s === sym) {
          matchUnits += unit;
          symCoords.push({ col: c, row: r });
        } else if (isApolloWild(s)) {
          const wFactor = s === 'GW_A' ? Math.max(2, h.wildMult * 2) : h.wildMult;
          matchUnits += unit * wFactor;
          symCoords.push({ col: c, row: r });
          if (laserMap[`${c},${r}`]) laserBonusSum += (laserMap[`${c},${r}`] - 1);
        }
      }
      if (matchUnits === 0) break;
      len++;
      ways *= matchUnits;
    }
    if (len >= 3) {
      const kindBoost = len === 5 ? (h.fiveKindBoost || 1) : (len === 4 ? (h.fourKindBoost || 1) : (h.lowKindBoost || 1));
      const laserMult = laserBonusSum > 0 ? (1 + laserBonusSum * 0.35) : 1;
      const amount = (pays[len] / BASE_COST) * ways * laserMult * kindBoost * basePayScale * stake;
      totalWin += amount;
      wins.push({ sym, len, ways, amount, wildProd: laserMult });
      for (const pt of symCoords) if (pt.col < len) winCellMask[pt.col][pt.row] = true;
    }
  }

  return {
    resolvedGrid, totalWin, wins, winCellMask, totalWays, colWays,
    splitMap, splitEvents, laserMap, laserEvents, lockedSplits: nextLockedSplits,
    orbitalWildCount, podCoords, orbitCoords, ascentCoords, descentCoords,
  };
}

function rollModernWildMult(h, isGolden = false, minMult = 2) {
  const lv = Math.max(0, (h && h.upg && h.upg.wildMult) || 0);
  const patronAdd = (h && h.patronWildAdd) || 0;
  const r = csprngInt(100);
  const base = r < (lv > 0 ? 42 : 55) ? 2 : (r < (lv > 0 ? 78 : 86) ? 3 : 5);
  const m = Math.max(minMult, base + lv) + patronAdd;
  return isGolden ? m * 2 : m;
}

function applyModernAutoNudge(strips, stops, h, opts = {}) {
  const { isFs = false, lockedCenter = false, forceChance = null } = opts || {};
  const nudges = [];
  const outStops = [...stops];
  const nudgeChance = forceChance != null ? forceChance
    : (isFs ? 100 : (h.volatility === 'high' ? 42 : h.volatility === 'extreme' ? 36 : 26));
  const isWant = (sym) => {
    if (isModernWild(sym)) return !isFs && h.volatility !== 'extreme';
    if (sym === 'QUANTUM') return !isFs && h.volatility !== 'extreme';
    if (sym === 'DATA_ORB') return !!h.hasP1;
    if (sym === 'NEON_FS') return !!h.hasP2;
    if (sym === 'ELEV_SC') return !!h.hasP3;
    if (sym === 'IPO_SC') return !!h.hasP4;
    return false;
  };
  const isHighPri = (sym) => sym === 'DATA_ORB' || isModernScatter(sym);
  for (let c = 0; c < 3; c++) {
    if (lockedCenter && c === 1) continue;
    const st = strips[c];
    const L = st.length;
    const s = outStops[c];
    const vis = [st[s], st[(s + 1) % L], st[(s + 2) % L]];
    const above = st[(s - 1 + L) % L];
    const below = st[(s + 3) % L];
    // Skip if reel already displays a bonus/orb symbol unless FS center-locked wants wild/quantum
    const alreadyBonus = vis.some((x) => isHighPri(x));
    if (alreadyBonus && !isFs) continue;
    const wantAbove = isWant(above);
    const wantBelow = isWant(below);
    if (!wantAbove && !wantBelow) continue;
    const pickAbove = wantAbove && wantBelow
      ? (isHighPri(above) && !isHighPri(below) ? true : isHighPri(below) && !isHighPri(above) ? false : csprngInt(2) === 0)
      : wantAbove;
    const sym = pickAbove ? above : below;
    const chance = (isFs && (c === 0 || c === 2)) ? 100 : (isHighPri(sym) ? Math.min(100, nudgeChance + 14) : nudgeChance);
    if (csprngInt(100) < chance) {
      outStops[c] = pickAbove ? (s - 1 + L) % L : (s + 1) % L;
      nudges.push({ col: c, dir: pickAbove ? 'down' : 'up', sym });
    }
  }
  return { stops: outStops, nudges };
}

function evaluateModernGrid(rawGrid, h, globalMult = 1, stake = 1, opts = {}) {
  const { isFs = false, centerWildMult = 0 } = opts || {};
  const resolvedGrid = rawGrid.map((col) => [...col]);
  const wildMultMap = {};
  const orbCoords = [], neonCoords = [], elevCoords = [], ipoCoords = [];
  let hasWildMultHit = false;

  for (let c = 0; c < 3; c++) {
    for (let r = 0; r < 3; r++) {
      if (isFs && c === 1 && centerWildMult > 0) {
        resolvedGrid[c][r] = 'W_M';
        wildMultMap[`${c},${r}`] = centerWildMult;
        continue;
      }
      const s = resolvedGrid[c][r];
      if (s === 'DATA_ORB') orbCoords.push({ col: c, row: r });
      else if (s === 'NEON_FS') neonCoords.push({ col: c, row: r });
      else if (s === 'ELEV_SC') elevCoords.push({ col: c, row: r });
      else if (s === 'IPO_SC') ipoCoords.push({ col: c, row: r });
      else if (isModernWild(s)) {
        wildMultMap[`${c},${r}`] = rollModernWildMult(h, s === 'GW_M');
      }
    }
  }

  const wins = [];
  const winCellMask = [[false, false, false], [false, false, false], [false, false, false]];
  let totalWin = 0;
  const payMult = (h.payMult || 1) * (h.extremeBonusMult || 1);

  if (isFs || h.volatility !== 'extreme') {
    for (let li = 0; li < MODERN_LINES.length; li++) {
      const line = MODERN_LINES[li];
      const syms = [resolvedGrid[0][line[0]], resolvedGrid[1][line[1]], resolvedGrid[2][line[2]]];
      if (syms.some((s) => s === 'BLANK' || s === 'DATA_ORB' || isModernScatter(s))) continue;

      const nonWilds = syms.filter((s) => !isModernWild(s));
      let kind = null;
      let basePay = 0;

      if (nonWilds.length === 0) {
        kind = 'TRIPLE_WILD';
        basePay = MODERN_PAYTABLE.TRIPLE_WILD[3];
      } else if (nonWilds.every((s) => s === nonWilds[0]) && MODERN_PAYTABLE[nonWilds[0]]) {
        kind = nonWilds[0];
        basePay = MODERN_PAYTABLE[kind][3];
      } else if (nonWilds.every((s) => MODERN_HIGH_SET.has(s))) {
        kind = 'MIXED_HIGH';
        basePay = MODERN_PAYTABLE.MIXED_HIGH[3];
      } else if (nonWilds.every((s) => MODERN_LOW_SET.has(s))) {
        kind = 'MIXED_LOW';
        basePay = MODERN_PAYTABLE.MIXED_LOW[3];
      }
      if (!kind) continue;

      let lineWildMult = 1;
      let hasGolden = false;
      let wildCount = 0;
      for (let c = 0; c < 3; c++) {
        const s = syms[c];
        if (isModernWild(s)) {
          wildCount++;
          if (s === 'GW_M') hasGolden = true;
          lineWildMult *= (wildMultMap[`${c},${line[c]}`] || 2);
        }
      }
      const cap = hasGolden ? 250 : 125;
      lineWildMult = Math.min(cap, lineWildMult);
      if (wildCount > 0) hasWildMultHit = true;

      const pay = basePay * (lineWildMult || 1) * globalMult * payMult * stake;
      totalWin += pay;
      wins.push({
        lineIdx: li,
        line,
        sym: kind,
        wildMult: lineWildMult,
        wildCount,
        pay,
      });
      for (let c = 0; c < 3; c++) winCellMask[c][line[c]] = true;
    }
  }

  return {
    resolvedGrid,
    wildMultMap,
    wins,
    winCellMask,
    totalWin,
    hasWildMultHit,
    orbCoords,
    neonCoords,
    elevCoords,
    ipoCoords,
  };
}

export {
  rollGladiatorDuelMult,
  resolveGreeceCascades,
  evaluateRomeGrid,
  evaluateCamelotGrid,
  createEmptyRuneSpots,
  cloneRuneSpots,
  getNorseClusterPay,
  resolveNorseClusters,
  rollIndustrialGearMult,
  resolveIndustrialTumbles,
  rollWwiiRadarMult,
  evaluateWwiiGrid,
  rollApolloLaserMult,
  evaluateApolloGrid,
  rollModernWildMult,
  applyModernAutoNudge,
  evaluateModernGrid,
};
