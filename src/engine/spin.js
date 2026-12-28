import { runApolloOrbitalFreeSpins, runEagleDescentBonus, runLunarLandingBonus, runRocketAscentBonus } from '../bonuses/apollo.js';
import { runCamelotSiegeFreeSpins, runDragonHoardBonus, runDragonLairBonus, runJoustTournamentBonus } from '../bonuses/camelot.js';
import { applyAstralTripleChain, maskToTitle } from '../bonuses/egypt-helpers.js';
import { runFreeSpinsBonus, runSunVaultBonus } from '../bonuses/egypt.js';
import { runLabyrinthBonus, runOlympusFreeSpins, runOracleWheelBonus, runPoseidonCollectorBonus } from '../bonuses/greece.js';
import { runIronFoundryBonus, runRailRaceBonus, runSteamworksFreeSpins, runVaultHeistBonus } from '../bonuses/industrial.js';
import { resolveModernSpin, runDataVaultBonus, runGlobalIpoBonus, runPenthouseElevatorBonus, runSiliconFreeSpins } from '../bonuses/modern.js';
import { runNineRealmsWheelBonus, runRagnarokFreeSpins, runValhallaHoardBonus } from '../bonuses/norse.js';
import { runCaesarTriumphBonus, runChariotRaceBonus, runColosseumFreeSpins } from '../bonuses/rome.js';
import { runAirborneFreeSpins, runBattleshipStrikeBonus, runConvoyEscortBonus, runEnigmaCipherBonus } from '../bonuses/wwii.js';
import { sfx, triggerHaptic } from '../core/audio.js';
import { dom, runtime } from '../core/dom.js';
import { LIVE_MATH, activeVolatility, eraCfg, eraHelpers, eraId, eraMeta, getActiveSpinSpeed, getAutoIntervalMs, getBonusBuyDefs, getEffectivePopPermille, getEffectiveStake, getGlobalPermMult, getHotStreakMult, getMeta, getMotorMult, getPassiveRateForEra, getPrestigeWinPct, getRegularSpinSpeed, getVipBonuses, hasMastery, hasP1, hasP2, hasP3, hasP4, hasSapphire, hasSunVault, isAutoBuyUnlocked, isAutoClaimUnlocked, isAutoPatronUnlocked, isPrestigeReady, rebuildLiveStripsAndMath } from '../core/economy.js';
import { uiHooks } from '../core/hooks.js';
import { fmtNum, rootState, saveState, state } from '../core/state.js';
import { advanceBounty, animateWinCountUp, awardCredits, checkTrophies, claimBounty, cleanupTransientFx, getActiveBountyDef, getCellHeight, showToast, sleep, spawnCoinShower, spawnFloatPopup, syncFastBonusFlag } from './fx-bounties.js';
import { animateRelicOrbsToVessels, checkAutoSmartStop, clearMobileBonusBanner, dismissCabinetOverlay, maybeCelebrateTieredWin, resetBaseModeHeader, sampleSessionPoint } from './overlays.js';
import { animateApolloReveal, animateCamelotReveal, animateGreeceCascadeStep, animateIndustrialGearReveal, animateIndustrialTumbleStep, animateNorseClusterStep, animateReelsToTarget, animateRomeDuelReveal, animateWwiiTacticalReveal, buildGrid, clearFxOverlay, drawActiveOrbPrize, formatWaysCallout, hideCascadeMultPill, hideSymbolPopover, renderStaticGrid, sampleStops, setAmbienceIntensity, showCascadeMultPill, spawnGridWinPopup } from './reels.js';
import { SolisEras as E } from '../eras/index.js';
import { BIT_B, BIT_G, BIT_R, ERA_ORDER, POP_INIT_FS, SCATTER_FS_INIT, buildLiveStrips, computeBulkBuy, csprngInt, evaluateWaysGrid } from '../math/index.js';

/* =========================================================================
   10. UNIFIED 7-ERA SPIN ENGINE, GOLDEN RELIC EVENT & PASSIVE TRIBUTE TICK
   ========================================================================= */
function handleSpinAction() {
  sfx.unlock();
  if (runtime.overlayResolver) { dismissCabinetOverlay(); return; }
  if (runtime.phase === 'IDLE') {
    triggerHaptic(12);
    sfx.leverPull();
    executeSpin(false);
  } else if (runtime.phase === 'SPINNING') {
    triggerHaptic(18);
    runtime.slamBoost = 1.48;
  }
}

async function executeSpin(isAuto = false) {
  if (runtime.phase !== 'IDLE') return;
  hideSymbolPopover();
  cleanupTransientFx();
  syncFastBonusFlag();
  const spinToken = runtime.runToken;
  runtime.phase = 'SPINNING';
  runtime.slamBoost = 1;
  dom.winCalloutBar.classList.remove('has-win');
  dom.winTallyNum.textContent = '0';
  uiHooks.updateSpinDeckUI();

  try {
    const id = eraId();
    const cfg = eraCfg();
    const { cols, rows } = eraMeta();
    const built = id === 'egypt' ? buildLiveStrips(state, getMeta()) : E.buildEraStrips(id, state, getMeta());
    const activeBaseStrips = built.base;
    const h = eraHelpers();
    const vol = h.volatility;
    const stake = getEffectiveStake();

    if (hasP1()) {
      for (const [tier, jcfg] of Object.entries(cfg.jackpots)) {
        if (jcfg.masteryOnly && !hasMastery()) continue;
        state.progMults[tier] = (state.progMults[tier] || 0) + jcfg.contrib;
      }
    }

    const stops = sampleStops(activeBaseStrips);
    const grid = buildGrid(activeBaseStrips, stops);
    const orbPrizes = {};
    if (hasP1()) {
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          if (grid[c][r] === cfg.orbSym) orbPrizes[`${c},${r}`] = drawActiveOrbPrize();
        }
      }
    }

    dom.winTickerMsg.textContent = vol === 'extreme'
      ? `EXTREME BONUS HUNT — scanning ${cols}×${rows} Blank Stones for Bonus Symbols...`
      : (isAuto ? `Auto-Play spinning the ${cols}×${rows} ${eraMeta().name} CSPRNG reels...`
        : `Reels spinning on live ${eraMeta().name} Web Crypto CSPRNG strips...`);

    // For Rome, evaluate Gladiator Duel multipliers before animating; hide badges on landing so swords clash & spring-reveal them!
    const preRomeEv = id === 'rome' ? E.evaluateRomeGrid(grid.map((c) => [...c]), h, h.baseEraMult, stake, null) : null;
    await animateReelsToTarget(activeBaseStrips, stops, grid, orbPrizes, h.wildMult, stake);

    const preRunCr = state.runCredits;
    const preVaults = state.stats.vaults || 0;
    const prePops = state.stats.vesselPops || 0;

    state.stats.spins++;
    if (vol === 'high') state.stats.highVolSpins = (state.stats.highVolSpins || 0) + 1;
    advanceBounty('spins', 1);
    uiHooks.recordResortActivity('slotSpins', 1);

    if (id === 'egypt') {
      await resolveEgyptSpin(grid, orbPrizes, h, vol, stake);
    } else if (id === 'greece') {
      await resolveGreeceSpin(activeBaseStrips, stops, orbPrizes, h, vol, stake);
    } else if (id === 'rome') {
      await resolveRomeSpin(grid, preRomeEv, orbPrizes, h, vol, stake);
    } else if (id === 'norse') {
      await resolveNorseSpin(activeBaseStrips, stops, orbPrizes, h, vol, stake);
    } else if (id === 'camelot') {
      await resolveCamelotSpin(grid, orbPrizes, h, vol, stake);
    } else if (id === 'industrial') {
      await resolveIndustrialSpin(activeBaseStrips, stops, orbPrizes, h, vol, stake);
    } else if (id === 'wwii') {
      await resolveWwiiSpin(grid, orbPrizes, h, vol, stake);
    } else if (id === 'apollo') {
      await resolveApolloSpin(grid, orbPrizes, h, vol, stake);
    } else {
      await resolveModernSpin(activeBaseStrips, stops, orbPrizes, h, vol, stake);
    }

    // Track Session Luck Meter & Bonus Drought
    const luck = runtime.sessionLuck || (runtime.sessionLuck = { spins: 0, totalStake: 0, totalWin: 0, spinsSinceHold: 0, spinsSinceFs: 0, recentMults: [] });
    const spinWinDelta = Math.max(0, state.runCredits - preRunCr);
    luck.spins++;
    luck.totalStake += Math.max(0.01, stake);
    luck.totalWin += spinWinDelta;
    luck.spinsSinceHold = (state.stats.vaults || 0) > preVaults ? 0 : luck.spinsSinceHold + 1;
    luck.spinsSinceFs = (state.stats.vesselPops || 0) > prePops ? 0 : luck.spinsSinceFs + 1;
    luck.recentMults.push(Math.min(50, spinWinDelta / Math.max(0.01, stake)));
    if (luck.recentMults.length > 50) luck.recentMults.shift();
    if (runtime.activeTab === 'paneMath') uiHooks.renderLiveMathTab();

    sampleSessionPoint(true);
    const readyNow = isPrestigeReady();
    if (readyNow && !runtime.wasPrestigeReady) {
      runtime.wasPrestigeReady = true;
      checkAutoSmartStop('onPrestige', `Prestige ${state.ascensions + 1} is READY in ${eraMeta().name}!`);
    } else if (!readyNow) {
      runtime.wasPrestigeReady = false;
    }

    checkTrophies();
    uiHooks.updateHud();
    uiHooks.updateVesselsUI();
    uiHooks.updateSpinDeckUI();
    uiHooks.refreshShopAffordability();
    uiHooks.updateTabNotificationDots();
  } catch (err) {
    if (err && err.name === 'RunAbortedError') return;
    throw err;
  } finally {
    if (spinToken === runtime.runToken) {
      runtime.phase = 'IDLE';
      runtime.lastSpinEndAt = performance.now();
      if (eraId() !== 'modern') clearFxOverlay();
      hideCascadeMultPill();
      clearMobileBonusBanner();
      if (dom.cabinetOuter) dom.cabinetOuter.classList.remove('vault-active');
      setAmbienceIntensity(runtime.hotStreak >= 2);
      if (runtime.pendingVolatility) {
        const queuedVol = runtime.pendingVolatility;
        runtime.pendingVolatility = null;
        if (queuedVol !== state.volatility && (queuedVol !== 'extreme' || hasP1())) {
          uiHooks.applyVolatilityNow(queuedVol, { previewReels: !state.autoPlayOn, queued: true });
        } else {
          uiHooks.renderCraftTab();
          uiHooks.updateSpinDeckUI();
        }
      }
      resetBaseModeHeader();
      uiHooks.updateSpinDeckUI();
    }
  }
}

async function resolveEgyptSpin(grid, orbPrizes, h, vol, stake) {
  const ev = evaluateWaysGrid(grid, h.wildMult, h.baseEraMult, stake, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, h.extremeBonusMult);
  let streakMult = 1;
  if (ev.totalWin > 0) {
    runtime.hotStreak++;
    if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
    if (runtime.hotStreak === 3) { state.runFeats.hotStreaks3 = (state.runFeats.hotStreaks3 || 0) + 1; advanceBounty('streakHit', 1); }
    streakMult = getHotStreakMult(runtime.hotStreak);
  } else {
    runtime.hotStreak = 0;
  }
  const finalSpinWin = ev.totalWin * streakMult;

  renderStaticGrid(grid, orbPrizes, h.wildMult, stake, { winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0 });
  if (ev.wins.some((w) => w.sym === 'SUN')) advanceBounty('sunWays', 1);
  if (hasSunVault() && ev.orbCount > 0) advanceBounty('orbsLanded', ev.orbCount);
  if (hasSapphire() && ev.scCount > 0) advanceBounty('relicsLanded', ev.scCount);

  if (finalSpinWin > 0) {
    const isBigSpin = getPrestigeWinPct(finalSpinWin) >= 5;
    awardCredits(finalSpinWin, { popup: true, popupCls: isBigSpin ? 'big' : '' });
    dom.winTickerMsg.textContent = formatWaysCallout(ev.wins, streakMult) || `Scatter Win +${fmtNum(ev.scPay * streakMult)}`;
    if (!isBigSpin) sfx.win(0, runtime.hotStreak);
    await animateWinCountUp(finalSpinWin, isBigSpin ? 780 : 460);
    await maybeCelebrateTieredWin(finalSpinWin);
  } else {
    dom.winTickerMsg.textContent = vol === 'extreme'
      ? 'EXTREME BONUS HUNT — no base ways (Orbs & Relics only · ~2× Bonus Odds & 2.2× Pays!)'
      : 'No ways hit — build Hot Streaks & watch for Golden Sun Orbs & Bonus Relics!';
  }

  let popMask = 0;
  if (hasSapphire() && ev.coloredScatters.length > 0) {
    if (ev.scCount >= 3) popMask = ev.scMask;
    else {
      const pPop = getEffectivePopPermille(h);
      for (const bit of [BIT_B, BIT_G, BIT_R]) {
        if ((ev.scMask & bit) && csprngInt(1000) < pPop) popMask |= bit;
      }
    }
    await animateRelicOrbsToVessels(ev.coloredScatters, popMask);
  }

  if (hasSunVault() && ev.orbCount >= 6) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runSunVaultBonus(grid, orbPrizes, stake);
  }
  if (hasSapphire() && popMask) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    const chained = applyAstralTripleChain(popMask);
    state.stats.vesselPops++;
    if (chained === 7) state.stats.triplePops++;
    const initSp = ev.scCount >= 3 ? SCATTER_FS_INIT[Math.min(5, ev.scCount)] : POP_INIT_FS;
    await runFreeSpinsBonus(initSp, chained, maskToTitle(chained), stake);
  }
}

async function resolveGreeceSpin(strips, stops, orbPrizes, h, vol, stake) {
  const casc = E.resolveGreeceCascades(strips, stops, h, 1.0, stake * h.baseEraMult, false);
  let streakMult = 1;
  if (casc.totalWin > 0) {
    runtime.hotStreak++;
    if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
    streakMult = getHotStreakMult(runtime.hotStreak);
  } else {
    runtime.hotStreak = 0;
  }

  if (casc.cascadeCount >= 3) {
    state.runFeats.cascades3 = (state.runFeats.cascades3 || 0) + 1;
    advanceBounty('cascade3', 1);
  }

  let liveOrbs = { ...orbPrizes };
  for (let si = 0; si < casc.steps.length; si++) {
    const stp = casc.steps[si];
    if (stp.wins.some((w) => w.sym === 'ZEUS')) advanceBounty('topSymWays', 1);
    liveOrbs = await animateGreeceCascadeStep(stp, liveOrbs, h.wildMult, stake, streakMult, si, { label: 'ZEUS' });
  }

  const finalOrbs = {};
  if (hasP1()) {
    for (const pt of casc.pearlCoords) {
      const key = `${pt.col},${pt.row}`;
      finalOrbs[key] = liveOrbs[key] || E.drawEraOrbPrize('greece', hasMastery());
    }
  }
  renderStaticGrid(casc.finalGrid, finalOrbs, h.wildMult, stake);
  runtime.currentGrid = casc.finalGrid.map((col) => [...col]);
  setAmbienceIntensity(runtime.hotStreak >= 2);

  if (hasP1() && casc.pearlCoords.length > 0) advanceBounty('orbsLanded', casc.pearlCoords.length);

  const finalWin = casc.totalWin * streakMult;
  if (finalWin > 0) {
    const isBig = getPrestigeWinPct(finalWin) >= 5;
    awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
    if (!isBig) sfx.win(casc.cascadeCount >= 3 ? 1 : 0, runtime.hotStreak);
    await animateWinCountUp(finalWin, isBig ? 760 : 450);
    await maybeCelebrateTieredWin(finalWin);
  } else {
    dom.winTickerMsg.textContent = vol === 'extreme'
      ? 'EXTREME OLYMPUS HUNT — Pearls, Bolts, Oracles & Labyrinth Keys only (2.2× Bonus Pays!)'
      : 'No cascade hit — chain 3+ Lightning Cascades to amplify Zeus Multiplier!';
  }

  const pPop = getEffectivePopPermille(h);
  const boltPop = hasP2() && casc.boltCoords.length > 0 && (casc.boltCoords.length >= 3 || csprngInt(1000) < pPop * casc.boltCoords.length);
  const oraclePop = hasP3() && casc.oracleCoords.length > 0 && (casc.oracleCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * casc.oracleCoords.length);
  const labPop = hasP4() && casc.labCoords.length > 0 && (casc.labCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * casc.labCoords.length);

  const greeceScatters = [];
  if (hasP2()) for (const pt of casc.boltCoords) greeceScatters.push({ col: pt.col, row: pt.row, key: 'B' });
  if (hasP3()) for (const pt of casc.oracleCoords) greeceScatters.push({ col: pt.col, row: pt.row, key: 'G' });
  if (hasP4()) for (const pt of casc.labCoords) greeceScatters.push({ col: pt.col, row: pt.row, key: 'R' });
  const greecePopMask = (boltPop ? BIT_B : 0) | (oraclePop ? BIT_G : 0) | (labPop ? BIT_R : 0);
  if (greeceScatters.length) await animateRelicOrbsToVessels(greeceScatters, greecePopMask);

  if (hasP1() && casc.pearlCoords.length >= 6) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runPoseidonCollectorBonus(casc.pearlCoords, stake);
  }
  if (boltPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runOlympusFreeSpins(stake, 1.0);
  }
  if (oraclePop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runOracleWheelBonus(stake);
  }
  if (labPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runLabyrinthBonus(stake);
  }
}

async function resolveRomeSpin(grid, ev, orbPrizes, h, vol, stake) {
  let streakMult = 1;
  if (ev.totalWin > 0) {
    runtime.hotStreak++;
    if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
    streakMult = getHotStreakMult(runtime.hotStreak);
  } else {
    runtime.hotStreak = 0;
  }

  const duelKeys = Object.keys(ev.duelMults || {});
  if (duelKeys.length > 0) {
    await animateRomeDuelReveal(ev.duelMults, grid, orbPrizes, h.wildMult, stake, {
      winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0,
    });
  } else {
    renderStaticGrid(grid, orbPrizes, h.wildMult, stake, { winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0, duelMults: ev.duelMults });
  }
  if (ev.maxDuelMult >= 5 && ev.totalWin > 0) {
    state.runFeats.duels5x = (state.runFeats.duels5x || 0) + 1;
    advanceBounty('duelWin5x', 1);
  }
  setAmbienceIntensity(runtime.hotStreak >= 2);
  if (ev.wins.some((w) => w.sym === 'CAESAR')) advanceBounty('topSymWays', 1);
  if (hasP1() && ev.denariusCoords.length > 0) advanceBounty('orbsLanded', ev.denariusCoords.length);

  const finalWin = ev.totalWin * streakMult;
  if (finalWin > 0) {
    const isBig = getPrestigeWinPct(finalWin) >= 5;
    awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
    dom.winTickerMsg.textContent = formatWaysCallout(ev.wins, streakMult);
    if (!isBig) sfx.win(ev.maxDuelMult >= 5 ? 1 : 0, runtime.hotStreak);
    await animateWinCountUp(finalWin, isBig ? 760 : 450);
    await maybeCelebrateTieredWin(finalWin);
  } else {
    dom.winTickerMsg.textContent = vol === 'extreme'
      ? 'EXTREME IMPERIAL HUNT — Denarii, Arena Battles & Chariot Races only (2.2× Bonus Pays!)'
      : 'No arena hit — Gladiator Wilds clash for up to 10× Duel Multipliers!';
  }

  const pPop = getEffectivePopPermille(h);
  const arenaPop = hasP2() && ev.arenaCoords.length > 0 && (ev.arenaCoords.length >= 3 || csprngInt(1000) < pPop * ev.arenaCoords.length);
  const racePop = hasP3() && ev.raceCoords.length > 0 && (ev.raceCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.raceCoords.length);

  const romeScatters = [];
  if (hasP2()) for (const pt of ev.arenaCoords) romeScatters.push({ col: pt.col, row: pt.row, key: 'B' });
  if (hasP3()) for (const pt of ev.raceCoords) romeScatters.push({ col: pt.col, row: pt.row, key: 'G' });
  const romePopMask = (arenaPop ? BIT_B : 0) | (racePop ? BIT_G : 0);
  if (romeScatters.length) await animateRelicOrbsToVessels(romeScatters, romePopMask);

  if (hasP1() && ev.denariusCoords.length >= 6) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runCaesarTriumphBonus(ev.denariusCoords, stake);
  }
  if (arenaPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runColosseumFreeSpins(stake);
  }
  if (racePop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runChariotRaceBonus(stake);
  }
}

async function resolveNorseSpin(strips, stops, orbPrizes, h, vol, stake) {
  const res = E.resolveNorseClusters(strips, stops, h, E.createEmptyRuneSpots(), stake, false, h.baseEraMult);
  let streakMult = 1;
  if (res.totalWin > 0) {
    runtime.hotStreak++;
    if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
    streakMult = getHotStreakMult(runtime.hotStreak);
  } else {
    runtime.hotStreak = 0;
  }

  if (res.maxClusterSize >= 8) {
    state.runFeats.clusters8 = (state.runFeats.clusters8 || 0) + 1;
    advanceBounty('cluster8', 1);
  }
  if (res.cascadeCount >= 3) {
    state.runFeats.cascades3 = (state.runFeats.cascades3 || 0) + 1;
  }

  let liveOrbs = { ...orbPrizes };
  for (let si = 0; si < res.steps.length; si++) {
    const stp = res.steps[si];
    if (stp.wins.some((w) => w.sym === 'ODIN')) advanceBounty('topSymWays', 1);
    liveOrbs = await animateNorseClusterStep(stp, liveOrbs, h.wildMult, stake, streakMult, si, { label: 'RUNES' });
  }

  const finalOrbs = {};
  if (hasP1()) {
    for (const pt of res.orbCoords) {
      const key = `${pt.col},${pt.row}`;
      finalOrbs[key] = liveOrbs[key] || E.drawEraOrbPrize('norse', hasMastery());
    }
  }
  const lastSpots = res.steps.length ? res.steps[res.steps.length - 1].afterSpots : null;
  renderStaticGrid(res.finalGrid, finalOrbs, h.wildMult, stake, { runeSpots: lastSpots });
  runtime.currentGrid = res.finalGrid.map((col) => [...col]);
  setAmbienceIntensity(runtime.hotStreak >= 2);

  if (hasP1() && res.orbCoords.length > 0) advanceBounty('orbsLanded', res.orbCoords.length);

  const finalWin = res.totalWin * streakMult;
  if (finalWin > 0) {
    const isBig = getPrestigeWinPct(finalWin) >= 5;
    awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
    if (!isBig) sfx.win(res.cascadeCount >= 3 ? 1 : 0, runtime.hotStreak);
    await animateWinCountUp(finalWin, isBig ? 760 : 450);
    await maybeCelebrateTieredWin(finalWin);
  } else {
    dom.winTickerMsg.textContent = vol === 'extreme'
      ? 'EXTREME VALHALLA HUNT — Bifrost Orbs, Ragnarok Horns & Yggdrasil only (2.2× Bonus Pays!)'
      : 'No 5+ cluster hit — chain Frost Cascades to charge glowing 2×–64× Rune Spots!';
  }

  const pPop = getEffectivePopPermille(h);
  const fsPop = hasP2() && res.fsCoords.length > 0 && (res.fsCoords.length >= 3 || csprngInt(1000) < pPop * res.fsCoords.length);
  const wheelPop = hasP3() && res.wheelCoords.length > 0 && (res.wheelCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * res.wheelCoords.length);

  const norseScatters = [];
  if (hasP2()) for (const pt of res.fsCoords) norseScatters.push({ col: pt.col, row: pt.row, key: 'B' });
  if (hasP3()) for (const pt of res.wheelCoords) norseScatters.push({ col: pt.col, row: pt.row, key: 'G' });
  const norsePopMask = (fsPop ? BIT_B : 0) | (wheelPop ? BIT_G : 0);
  if (norseScatters.length) await animateRelicOrbsToVessels(norseScatters, norsePopMask);

  if (hasP1() && res.orbCoords.length >= 6) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runValhallaHoardBonus(res.orbCoords, stake);
  }
  if (fsPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runRagnarokFreeSpins(stake, 0);
  }
  if (wheelPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runNineRealmsWheelBonus(stake);
  }
}

async function resolveCamelotSpin(grid, orbPrizes, h, vol, stake) {
  const ev = E.evaluateCamelotGrid(grid, h, h.baseEraMult, stake);
  let streakMult = 1;
  if (ev.totalWin > 0) {
    runtime.hotStreak++;
    if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
    streakMult = getHotStreakMult(runtime.hotStreak);
  } else {
    runtime.hotStreak = 0;
  }

  await animateCamelotReveal(ev, grid, orbPrizes, h.wildMult, stake);
  runtime.currentGrid = ev.resolvedGrid.map((col) => [...col]);
  setAmbienceIntensity(runtime.hotStreak >= 2);

  if (ev.mysteryCoords.length > 0 && ev.totalWin > 0) {
    state.runFeats.mysteryHits = (state.runFeats.mysteryHits || 0) + 1;
    advanceBounty('mysteryHits', 1);
  }
  if (ev.wins.some((w) => w.sym === 'ARTHUR')) advanceBounty('topSymWays', 1);
  if (hasP1() && ev.sovereignCoords.length > 0) advanceBounty('orbsLanded', ev.sovereignCoords.length);

  const finalWin = ev.totalWin * streakMult;
  if (finalWin > 0) {
    const isBig = getPrestigeWinPct(finalWin) >= 5;
    awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
    dom.winTickerMsg.textContent = formatWaysCallout(ev.wins, streakMult);
    if (!isBig) sfx.win(Object.keys(ev.expandedReels).length > 0 ? 1 : 0, runtime.hotStreak);
    await animateWinCountUp(finalWin, isBig ? 760 : 450);
    await maybeCelebrateTieredWin(finalWin);
  } else {
    dom.winTickerMsg.textContent = vol === 'extreme'
      ? 'EXTREME CAMELOT HUNT — Sovereigns, Siege Banners, Jousting Lances & Dragon Lair Keys only (2.2× Pays!)'
      : 'No ways hit — watch for Knight Mystery Shields & Excalibur Expanding Wild Reels!';
  }

  const pPop = getEffectivePopPermille(h);
  const siegePop = hasP2() && ev.siegeCoords.length > 0 && (ev.siegeCoords.length >= 3 || csprngInt(1000) < pPop * ev.siegeCoords.length);
  const joustPop = hasP3() && ev.joustCoords.length > 0 && (ev.joustCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.joustCoords.length);
  const lairPop = hasP4() && ev.lairCoords.length > 0 && (ev.lairCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * ev.lairCoords.length);

  const camelotScatters = [];
  if (hasP2()) for (const pt of ev.siegeCoords) camelotScatters.push({ col: pt.col, row: pt.row, key: 'B' });
  if (hasP3()) for (const pt of ev.joustCoords) camelotScatters.push({ col: pt.col, row: pt.row, key: 'G' });
  if (hasP4()) for (const pt of ev.lairCoords) camelotScatters.push({ col: pt.col, row: pt.row, key: 'R' });
  const camelotPopMask = (siegePop ? BIT_B : 0) | (joustPop ? BIT_G : 0) | (lairPop ? BIT_R : 0);
  if (camelotScatters.length) await animateRelicOrbsToVessels(camelotScatters, camelotPopMask);

  if (hasP1() && ev.sovereignCoords.length >= 6) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runDragonHoardBonus(ev.sovereignCoords, stake);
  }
  if (siegePop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runCamelotSiegeFreeSpins(stake, 0, 0);
  }
  if (joustPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runJoustTournamentBonus(stake);
  }
  if (lairPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runDragonLairBonus(stake);
  }
}

async function resolveIndustrialSpin(strips, stops, orbPrizes, h, vol, stake) {
  const res = E.resolveIndustrialTumbles(strips, stops, h, 1, stake, false, h.baseEraMult);
  let streakMult = 1;
  if (res.totalWin > 0) {
    runtime.hotStreak++;
    if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
    streakMult = getHotStreakMult(runtime.hotStreak);
  } else {
    runtime.hotStreak = 0;
  }

  const liveOrbs = { ...orbPrizes };
  const initGrid = res.steps.length ? res.steps[0].grid : res.finalGrid;
  renderStaticGrid(initGrid, liveOrbs, h.wildMult, stake, { gearHideVal: true });

  for (let si = 0; si < res.steps.length; si++) {
    await animateIndustrialTumbleStep(res.steps[si], liveOrbs, h.wildMult, stake, 1, si);
  }

  if (res.rawSpinWin > 0 && res.spinGearSum > 0) {
    await animateIndustrialGearReveal(res.finalGrid, res.finalGearValGrid, res.gearCoords, liveOrbs, h.wildMult, stake);
    const litSet = new Set(res.gearCoords.map((pt) => `${pt.col},${pt.row}`));
    renderStaticGrid(res.finalGrid, liveOrbs, h.wildMult, stake, { gearValGrid: res.finalGearValGrid, gearLitSet: litSet });
    showCascadeMultPill(res.spinGearSum, 'GEARS');
    sfx.win(1, Math.min(8, res.gearCoords.length + 2));
    spawnGridWinPopup(res.gearCoords, `BRASS GEARS: ${res.spinGearSum}×!`);
    await sleep(Math.round(420 / getActiveSpinSpeed()));
    state.runFeats.gearWins = (state.runFeats.gearWins || 0) + 1;
    advanceBounty('gearWins', 1);
  }
  hideCascadeMultPill();

  runtime.currentGrid = res.finalGrid.map((col) => [...col]);
  setAmbienceIntensity(runtime.hotStreak >= 2);
  if (res.steps.some((st) => st.wins.some((w) => w.sym === 'LOCO'))) advanceBounty('topSymWays', 1);
  if (hasP1() && res.bullionCoords.length > 0) advanceBounty('orbsLanded', res.bullionCoords.length);

  const finalWin = res.totalWin * streakMult;
  if (finalWin > 0) {
    const isBig = getPrestigeWinPct(finalWin) >= 5;
    awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
    const gTag = res.spinGearSum > 0 ? ` × ${res.spinGearSum}× GEARS` : '';
    dom.winTickerMsg.textContent = `STEAM TUMBLE ×${res.cascadeCount}${gTag} → +${fmtNum(finalWin)} Bn!`;
    if (!isBig) sfx.win(res.spinGearSum > 0 ? 1 : 0, runtime.hotStreak);
    await animateWinCountUp(finalWin, isBig ? 740 : 440);
    await maybeCelebrateTieredWin(finalWin);
  } else {
    dom.winTickerMsg.textContent = vol === 'extreme'
      ? 'EXTREME IRONWORKS HUNT — Bullion, Boilers, Rail Tickets & Vault Keys only (2.2× Pays!)'
      : 'No 8+ Pay-Anywhere match — land 8+ anywhere for Steam Tumbles & 2×–50× Brass Gears!';
  }

  const pPop = getEffectivePopPermille(h);
  const boilerPop = hasP2() && res.boilerCoords.length > 0 && (res.boilerCoords.length >= 3 || csprngInt(1000) < pPop * res.boilerCoords.length);
  const railPop = hasP3() && res.railCoords.length > 0 && (res.railCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * res.railCoords.length);
  const safePop = hasP4() && res.safeCoords.length > 0 && (res.safeCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * res.safeCoords.length);

  const indScatters = [];
  if (hasP2()) for (const pt of res.boilerCoords) indScatters.push({ col: pt.col, row: pt.row, key: 'B' });
  if (hasP3()) for (const pt of res.railCoords) indScatters.push({ col: pt.col, row: pt.row, key: 'G' });
  if (hasP4()) for (const pt of res.safeCoords) indScatters.push({ col: pt.col, row: pt.row, key: 'R' });
  const indPopMask = (boilerPop ? BIT_B : 0) | (railPop ? BIT_G : 0) | (safePop ? BIT_R : 0);
  if (indScatters.length) await animateRelicOrbsToVessels(indScatters, indPopMask);

  if (hasP1() && res.bullionCoords.length >= 6) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runIronFoundryBonus(res.bullionCoords, stake);
  }
  if (boilerPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runSteamworksFreeSpins(stake, 0, 3);
  }
  if (railPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runRailRaceBonus(stake);
  }
  if (safePop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runVaultHeistBonus(stake);
  }
}

async function resolveWwiiSpin(grid, orbPrizes, h, vol, stake) {
  const ev = E.evaluateWwiiGrid(grid, h, h.baseEraMult, stake);
  let streakMult = 1;
  if (ev.totalWin > 0) {
    runtime.hotStreak++;
    if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
    streakMult = getHotStreakMult(runtime.hotStreak);
  } else {
    runtime.hotStreak = 0;
  }

  await animateWwiiTacticalReveal(ev, orbPrizes, h.wildMult, stake);
  runtime.currentGrid = ev.resolvedGrid.map((col) => [...col]);
  setAmbienceIntensity(runtime.hotStreak >= 2);

  if (ev.radarTriggered && ev.totalWin > 0) {
    state.runFeats.radarHits = (state.runFeats.radarHits || 0) + 1;
    advanceBounty('radarHits', 1);
  }
  if (ev.wins.some((w) => w.sym === 'SPITFIRE')) advanceBounty('topSymWays', 1);
  if (hasP1() && ev.bondCoords.length > 0) advanceBounty('orbsLanded', ev.bondCoords.length);

  const finalWin = ev.totalWin * streakMult;
  if (finalWin > 0) {
    const isBig = getPrestigeWinPct(finalWin) >= 5;
    awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
    dom.winTickerMsg.textContent = formatWaysCallout(ev.wins, streakMult, ev.radarTriggered ? 'RADAR LOCK' : '');
    if (!isBig) sfx.win(ev.radarTriggered ? 1 : 0, runtime.hotStreak);
    await animateWinCountUp(finalWin, isBig ? 740 : 440);
    await maybeCelebrateTieredWin(finalWin);
  } else {
    dom.winTickerMsg.textContent = vol === 'extreme'
      ? 'EXTREME WWII HUNT — War Bonds, Airborne Wings, Convoys & Enigma Rotors only (2.2× Pays!)'
      : 'No ways hit — watch for Sweeping Radar Lock-On crosshairs & Paratrooper Wild Drops!';
  }

  const pPop = getEffectivePopPermille(h);
  const blitzPop = hasP2() && ev.blitzCoords.length > 0 && (ev.blitzCoords.length >= 3 || csprngInt(1000) < pPop * ev.blitzCoords.length);
  const convoyPop = hasP3() && ev.convoyCoords.length > 0 && (ev.convoyCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.convoyCoords.length);
  const cipherPop = hasP4() && ev.cipherCoords.length > 0 && (ev.cipherCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * ev.cipherCoords.length);

  const wwiiScatters = [];
  if (hasP2()) for (const pt of ev.blitzCoords) wwiiScatters.push({ col: pt.col, row: pt.row, key: 'B' });
  if (hasP3()) for (const pt of ev.convoyCoords) wwiiScatters.push({ col: pt.col, row: pt.row, key: 'G' });
  if (hasP4()) for (const pt of ev.cipherCoords) wwiiScatters.push({ col: pt.col, row: pt.row, key: 'R' });
  const wwiiPopMask = (blitzPop ? BIT_B : 0) | (convoyPop ? BIT_G : 0) | (cipherPop ? BIT_R : 0);
  if (wwiiScatters.length) await animateRelicOrbsToVessels(wwiiScatters, wwiiPopMask);

  if (hasP1() && ev.bondCoords.length >= 6) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runBattleshipStrikeBonus(ev.bondCoords, stake);
  }
  if (blitzPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runAirborneFreeSpins(stake, 0, null);
  }
  if (convoyPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runConvoyEscortBonus(stake);
  }
  if (cipherPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runEnigmaCipherBonus(stake);
  }
}

async function resolveApolloSpin(grid, orbPrizes, h, vol, stake) {
  const ev = E.evaluateApolloGrid(grid, h, h.baseEraMult, stake);
  let streakMult = 1;
  if (ev.totalWin > 0) {
    runtime.hotStreak++;
    if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
    streakMult = getHotStreakMult(runtime.hotStreak);
  } else {
    runtime.hotStreak = 0;
  }

  await animateApolloReveal(ev, orbPrizes, h.wildMult, stake, null, grid);
  runtime.currentGrid = ev.resolvedGrid.map((col) => [...col]);
  setAmbienceIntensity(runtime.hotStreak >= 2);

  const featTriggered = ev.splitEvents.length > 0 || ev.laserEvents.length > 0;
  if (featTriggered && ev.totalWin > 0) {
    state.runFeats.splitHits = (state.runFeats.splitHits || 0) + 1;
    advanceBounty('splitHits', 1);
  }
  if (ev.wins.some((w) => w.sym === 'SATURN')) advanceBounty('topSymWays', 1);
  if (hasP1() && ev.podCoords.length > 0) advanceBounty('orbsLanded', ev.podCoords.length);

  const finalWin = ev.totalWin * streakMult;
  if (finalWin > 0) {
    const isBig = getPrestigeWinPct(finalWin) >= 5;
    awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
    const tag = ev.totalWays > 1024 ? `${ev.totalWays.toLocaleString()} WAYS` : (ev.laserEvents.length ? 'LASER WILD' : '');
    dom.winTickerMsg.textContent = formatWaysCallout(ev.wins.map((w) => ({ ...w, count: w.len, effWays: w.ways, payout: w.amount })), streakMult, tag);
    if (!isBig) sfx.win(featTriggered ? 1 : 0, runtime.hotStreak);
    await animateWinCountUp(finalWin, isBig ? 740 : 440);
    await maybeCelebrateTieredWin(finalWin);
  } else {
    dom.winTickerMsg.textContent = vol === 'extreme'
      ? 'DEEP SPACE HUNT — Lunar Pods & Apollo Mission Scatters only (2.2× Pays!)'
      : 'No ways hit — watch for Orbital Split-Boosters (up to 16,807+ Ways) & Satellite Laser Wilds!';
  }

  const pPop = getEffectivePopPermille(h);
  const orbitPop = hasP2() && ev.orbitCoords.length > 0 && (ev.orbitCoords.length >= 3 || csprngInt(1000) < pPop * ev.orbitCoords.length);
  const ascentPop = hasP3() && ev.ascentCoords.length > 0 && (ev.ascentCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.ascentCoords.length);
  const descentPop = hasP4() && ev.descentCoords.length > 0 && (ev.descentCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * ev.descentCoords.length);

  const apolloScatters = [];
  if (hasP2()) for (const pt of ev.orbitCoords) apolloScatters.push({ col: pt.col, row: pt.row, key: 'B' });
  if (hasP3()) for (const pt of ev.ascentCoords) apolloScatters.push({ col: pt.col, row: pt.row, key: 'G' });
  if (hasP4()) for (const pt of ev.descentCoords) apolloScatters.push({ col: pt.col, row: pt.row, key: 'R' });
  const apolloPopMask = (orbitPop ? BIT_B : 0) | (ascentPop ? BIT_G : 0) | (descentPop ? BIT_R : 0);
  if (apolloScatters.length) await animateRelicOrbsToVessels(apolloScatters, apolloPopMask);

  if (hasP1() && ev.podCoords.length >= 6) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runLunarLandingBonus(ev.podCoords, stake);
  }
  if (orbitPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runApolloOrbitalFreeSpins(stake, 0, null, 1);
  }
  if (ascentPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runRocketAscentBonus(stake);
  }
  if (descentPop) {
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runEagleDescentBonus(stake);
  }
}

function spawnGoldenScarab() {
  if (rootState.inBlackjack) return;
  if (runtime.activeScarabEl) return;
  if (window.innerWidth <= 820 && dom.app && dom.app.getAttribute('data-mobile-view') !== 'play') {
    runtime.nextScarabAt = performance.now() + 4500;
    return;
  }
  const fromLeft = csprngInt(2) === 0;
  const startY = 18 + csprngInt(54);
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'golden-scarab-event';
  const id = eraId();
  const titleName = id === 'greece' ? 'Golden Owl of Athena'
    : id === 'rome' ? 'Imperial Golden Eagle'
    : id === 'norse' ? 'Valkyrie Golden Raven'
    : id === 'camelot' ? 'Crimson Royal Dragon'
    : id === 'industrial' ? 'Golden Brass Airship'
    : id === 'wwii' ? 'Allied Spitfire Ace'
    : id === 'apollo' ? 'Apollo Command Module'
    : id === 'modern' ? 'Quantum Delivery Drone'
    : 'Golden Scarab';
  el.title = `Click the drifting ${titleName} for a Blessing!`;
  el.innerHTML = id === 'greece'
    ? E.getEraSymbolSVG('greece', 'ATHENA')
    : id === 'rome'
      ? E.getEraSymbolSVG('rome', 'EAGLE')
      : id === 'norse'
        ? E.getEraSymbolSVG('norse', 'RAVEN')
        : id === 'camelot'
          ? E.getEraSymbolSVG('camelot', 'DRAGON')
          : id === 'industrial'
            ? E.getEraSymbolSVG('industrial', 'AIRSHIP')
            : id === 'wwii'
              ? E.getEraSymbolSVG('wwii', 'SPITFIRE')
              : id === 'apollo'
                ? E.getEraSymbolSVG('apollo', 'CAPSULE')
                : id === 'modern'
                  ? E.getEraSymbolSVG('modern', 'DRONE')
                  : `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
    <path d="M32,26 C20,12 6,12 3,24 C8,34 18,38 28,36 Z" fill="#fff2a6" stroke="#7a4405" stroke-width="2"/>
    <path d="M32,26 C44,12 58,12 61,24 C56,34 46,38 36,36 Z" fill="#fff2a6" stroke="#7a4405" stroke-width="2"/>
    <ellipse cx="32" cy="34" rx="12" ry="15" fill="#d97706" stroke="#fff8cc" stroke-width="2.2"/>
    <circle cx="32" cy="14" r="6" fill="#ffffff"/>
  </svg>`;
  el.style.top = `${startY}vh`;
  el.style.left = fromLeft ? '-74px' : 'calc(100vw + 10px)';
  (dom.app || document.body).appendChild(el);
  runtime.activeScarabEl = el;

  const driftMs = 12500;
  el.style.transition = `left ${driftMs}ms linear`;
  requestAnimationFrame(() => { el.style.left = fromLeft ? 'calc(100vw + 16px)' : '-80px'; });

  const removeScarab = () => {
    if (el.parentNode) el.remove();
    if (runtime.activeScarabEl === el) runtime.activeScarabEl = null;
    runtime.nextScarabAt = performance.now() + 55000 + csprngInt(28000);
  };
  const timer = setTimeout(removeScarab, driftMs + 150);

  el.addEventListener('click', (ev) => {
    clearTimeout(timer);
    const r = el.getBoundingClientRect();
    const cx = ev.clientX || r.left + 32, cy = ev.clientY || r.top + 32;
    removeScarab();

    sfx.unlock(); sfx.scarab();
    state.stats.scarabs++;
    advanceBounty('scarabs', 1);
    spawnCoinShower(18);

    const options = hasP2() ? 3 : 2;
    const roll = csprngInt(options);
    const refWays = LIVE_MATH ? (LIVE_MATH.refBaseWays || LIVE_MATH.baseWays || 0.38) : 0.38;
    const baseEvPerSpin = getEffectiveStake() * refWays;

    if (roll === 0) {
      const burst = Math.max(65 * getGlobalPermMult(), baseEvPerSpin * 8);
      awardCredits(burst, { popup: true, x: cx, y: cy, popupText: `+${fmtNum(burst)} ${eraMeta().currencyShort}!`, popupCls: 'big' });
      showToast(`${titleName.toUpperCase()}!`, `Granted +${fmtNum(burst)} ${eraMeta().currencyName}!`);
    } else if (roll === 1) {
      runtime.goldenBuffUntil = performance.now() + 25000;
      spawnFloatPopup(cx, cy, '2.5× GOLDEN BLESSING (25s)!', 'big');
      showToast('GOLDEN BLESSING!', '2.5× ALL Slot Payouts for 25 seconds!');
    } else {
      runtime.resonanceBuffUntil = performance.now() + 20000;
      spawnFloatPopup(cx, cy, '3× BONUS POP SURGE (20s)!', 'big');
      showToast('DIVINE RESONANCE SURGE!', '3× Random Bonus Pop chance for 20 seconds!');
    }
    checkTrophies(); uiHooks.updateHud(); uiHooks.updateSpinDeckUI(); uiHooks.refreshShopAffordability();
  });
}

function gameTick() {
  const now = performance.now();
  const dtSec = Math.min(2.0, Math.max(0.05, (now - runtime.lastTickAt) / 1000));
  runtime.lastTickAt = now;

  // Accrue Passive Era Tribute for all unlocked INACTIVE Eras!
  for (const id of ERA_ORDER) {
    if ((rootState.inBlackjack || id !== eraId()) && rootState.unlockedEras[id]) {
      const rate = getPassiveRateForEra(id);
      if (rate > 0) {
        const add = rate * dtSec;
        const er = rootState.eras[id];
        er.credits += add;
        er.runCredits += add;
        er.lifetimeCredits += add;
      }
    }
  }

  // Accrue Passive VIP Resort Comps & Megabucks trickle (both while playing Slots and Wing X)
  if (rootState.blackjack?.unlocked) {
    const bbScale = Math.pow(5, Math.max(0, rootState.blackjack.bankBreaks || 0));
    const passiveChips = getVipBonuses().passiveChipsPerSec;
    if (passiveChips > 0) {
      const addChips = passiveChips * dtSec;
      rootState.blackjack.chips += addChips;
      rootState.blackjack.totalResortChipsEarned = (rootState.blackjack.totalResortChipsEarned || 0) + addChips;
    }
    if (rootState.resortHub) {
      rootState.resortHub.megabucks = (rootState.resortHub.megabucks || 0) + 2 * bbScale * dtSec;
    }
  }

  if (rootState.inBlackjack) {
    if (!document.hidden) {
      uiHooks.updateEraSwitcherUI();
      uiHooks.renderSharedCasinoHeader();
      if (rootState.casinoGame === 'videopoker') {
        uiHooks.refreshVideoPokerTick();
      } else if (rootState.casinoGame === 'roulette') {
        uiHooks.refreshRouletteTick();
      } else if (rootState.casinoGame === 'baccarat') {
        uiHooks.refreshBaccaratTick();
      } else if (rootState.casinoGame === 'craps') {
        uiHooks.refreshCrapsTick();
      } else {
        if (dom.bjChipsVal) dom.bjChipsVal.textContent = fmtNum(rootState.blackjack.chips, 0);
        if (dom.bjChipsSub) {
          const pChips = getVipBonuses().passiveChipsPerSec;
          dom.bjChipsSub.textContent = pChips > 0
            ? `Mastery: +${fmtNum(rootState.blackjack.totalMasteryChipsEarned, 0)} · +${fmtNum(pChips, 0)}/s`
            : `Mastery: +${fmtNum(rootState.blackjack.totalMasteryChipsEarned, 0)}`;
        }
      }
      uiHooks.refreshResortHubTick();
    }
    if (now - runtime.lastSaveAt >= 5000) { runtime.lastSaveAt = now; saveState(); }
    return;
  }

  const cutoff = now - 15000;
  while (runtime.recentEarnings.length && runtime.recentEarnings[0].t < cutoff) runtime.recentEarnings.shift();

  // Unlockable Automation: Per-Era Prestige I Shop Upgrades (Auto-Claim Bounties & Auto-Buy Upgrades)
  // Run BEFORE Auto-Play triggers the next spin so Auto-Play never starves Auto-Buy!
  if (isAutoClaimUnlocked() && rootState.autoClaimBounties) {
    const bDef = getActiveBountyDef();
    if (state.bounty.prog >= bDef.goal) claimBounty();
  }
  if (isAutoBuyUnlocked() && rootState.autoBuyUpgrades && (!runtime.lastAutoBuyAt || now - runtime.lastAutoBuyAt >= 1200)) {
    runtime.lastAutoBuyAt = now;
    const visible = eraCfg().upgrades.filter((u) => u.minPrestige <= state.ascensions);
    let boughtAny = false;
    for (let k = 0; k < 8; k++) {
      let bestU = null, bestCost = Infinity;
      for (const u of visible) {
        const lvl = state.upg[u.id] || 0;
        if (lvl >= u.max) continue;
        const one = computeBulkBuy(u, lvl, state.credits, '1');
        if (one.affordable && one.totalCost < bestCost) { bestCost = one.totalCost; bestU = u; }
      }
      if (!bestU) break;
      const prev = state.upg[bestU.id] || 0;
      state.credits -= bestCost;
      state.upg[bestU.id] = prev + 1;
      if (bestU.id === 'autoSpin' && prev === 0) state.autoPlayOn = true;
      if (bestU.id === 'autoClaim' && prev === 0) rootState.autoClaimBounties = true;
      if (bestU.id === 'autoBuy' && prev === 0) rootState.autoBuyUpgrades = true;
      boughtAny = true;
    }
    if (boughtAny) {
      rebuildLiveStripsAndMath();
      uiHooks.applyProgressiveRevealUI();
      uiHooks.patchUpgradeCardsInPlace();
      if (runtime.activeTab === 'paneCraft') uiHooks.renderCraftTab();
      if (runtime.activeTab === 'paneMath') uiHooks.renderLiveMathTab();
      uiHooks.updateVesselsUI();
      uiHooks.updateHud();
      uiHooks.updateTabNotificationDots();
    }
  }

  if (rootState.autoPatronOn && state.autoPlayOn && isAutoPatronUnlocked() && runtime.patronActiveUntil <= now && runtime.patronCooldownUntil <= now) {
    uiHooks.activatePatronBlessing();
  }

  const interval = getAutoIntervalMs();
  if (interval && state.autoPlayOn && runtime.phase === 'IDLE') {
    const breather = Math.max(140, (interval - (1560 / getMotorMult())) / getRegularSpinSpeed());
    if (now - runtime.lastSpinEndAt >= breather) executeSpin(true);
  }

  if (!document.hidden) {
    sampleSessionPoint(false);
    if (now >= runtime.nextScarabAt && !runtime.activeScarabEl) spawnGoldenScarab();
    uiHooks.updateEraSwitcherUI();
    uiHooks.updatePatronBarUI();
    uiHooks.updateSpinDeckUI();
    uiHooks.updateHud();
    uiHooks.refreshShopAffordability();
    uiHooks.updateTabNotificationDots();
    uiHooks.refreshResortHubTick();
  }

  if (now - runtime.lastSaveAt >= 5000) { runtime.lastSaveAt = now; saveState(); }
}

function makeSeedOrbCoords(cols, rows, count) {
  const pool = [];
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) pool.push({ col: c, row: r });
  const picks = [];
  while (picks.length < count && pool.length) {
    picks.push(pool.splice(csprngInt(pool.length), 1)[0]);
  }
  return picks;
}

async function executeBonusBuy(kind) {
  if (runtime.phase !== 'IDLE' || rootState.inBlackjack) return false;
  const id = eraId();
  const defs = getBonusBuyDefs(id);
  const def = defs.find((d) => d.id === kind);
  if (!def) return false;
  if (state.ascensions < def.minP) {
    showToast('Bonus Buy Locked', `Requires Prestige ${def.minP} in ${eraMeta().name}!`);
    return false;
  }
  const useVoucher = (rootState.resortHub?.freeBonusVouchers || 0) > 0;
  if (!useVoucher && state.credits < def.cost) {
    showToast('Insufficient Currency', `Need ${fmtNum(def.cost)} ${eraMeta().currencyShort} for ${def.label}.`);
    return false;
  }

  sfx.unlock(); sfx.upgrade();
  hideSymbolPopover();
  cleanupTransientFx();
  syncFastBonusFlag();
  if (useVoucher) {
    rootState.resortHub.freeBonusVouchers = Math.max(0, rootState.resortHub.freeBonusVouchers - 1);
    showToast('Free Bonus Voucher Used!', `${def.label} unlocked FREE via Solis Players Club!`);
  } else {
    state.credits -= def.cost;
  }
  rootState.bonusBuysTotal = (rootState.bonusBuysTotal || 0) + 1;
  const buyToken = runtime.runToken;
  runtime.phase = 'BONUS';
  const stake = getEffectiveStake();
  uiHooks.updateHud();
  uiHooks.updateSpinDeckUI();

  try {
    if (kind === 'hold') {
      const { cols, rows } = eraMeta();
      const coords = makeSeedOrbCoords(cols, rows, id === 'modern' ? 3 : 6);
      if (id === 'egypt') {
        const orbPrizes = {};
        coords.forEach((pt) => { orbPrizes[`${pt.col},${pt.row}`] = drawActiveOrbPrize(); });
        await runSunVaultBonus(runtime.currentGrid, orbPrizes, stake);
      } else if (id === 'greece') await runPoseidonCollectorBonus(coords, stake);
      else if (id === 'rome') await runCaesarTriumphBonus(coords, stake);
      else if (id === 'norse') await runValhallaHoardBonus(coords, stake);
      else if (id === 'camelot') await runDragonHoardBonus(coords, stake);
      else if (id === 'industrial') await runIronFoundryBonus(coords, stake);
      else if (id === 'wwii') await runBattleshipStrikeBonus(coords, stake);
      else if (id === 'apollo') await runLunarLandingBonus(coords, stake);
      else await runDataVaultBonus(coords, stake);
    } else if (kind === 'fs') {
      if (id === 'egypt') await runFreeSpinsBonus(8, BIT_B, 'BOUGHT SAPPHIRE FREE SPINS!', stake);
      else if (id === 'greece') await runOlympusFreeSpins(stake, 1.0, 'BOUGHT OLYMPUS FREE SPINS');
      else if (id === 'rome') await runColosseumFreeSpins(stake);
      else if (id === 'norse') await runRagnarokFreeSpins(stake, 0, 'BOUGHT RAGNAROK FREE SPINS');
      else if (id === 'camelot') await runCamelotSiegeFreeSpins(stake, 0, 0, 'BOUGHT CAMELOT FREE SPINS');
      else if (id === 'industrial') await runSteamworksFreeSpins(stake, 0, 3, 'BOUGHT STEAMWORKS FREE SPINS');
      else if (id === 'wwii') await runAirborneFreeSpins(stake, 0, null, 'BOUGHT AIRBORNE FREE SPINS');
      else if (id === 'apollo') await runApolloOrbitalFreeSpins(stake, 0, null, 1, 'BOUGHT ORBITAL FREE SPINS');
      else await runSiliconFreeSpins(stake, 0, 2, 'BOUGHT SILICON OVERCLOCK FS');
    } else {
      if (id === 'egypt') await runFreeSpinsBonus(8, hasP4() ? 7 : (BIT_B | BIT_G), 'BOUGHT SUPER SANCTUM!', stake);
      else if (id === 'greece') await (hasP4() ? runLabyrinthBonus(stake) : runOracleWheelBonus(stake));
      else if (id === 'rome') await runChariotRaceBonus(stake);
      else if (id === 'norse') await runNineRealmsWheelBonus(stake);
      else if (id === 'camelot') await (hasP4() ? runDragonLairBonus(stake) : runJoustTournamentBonus(stake));
      else if (id === 'industrial') await (hasP4() ? runVaultHeistBonus(stake) : runRailRaceBonus(stake));
      else if (id === 'wwii') await (hasP4() ? runEnigmaCipherBonus(stake) : runConvoyEscortBonus(stake));
      else if (id === 'apollo') await (hasP4() ? runEagleDescentBonus(stake) : runRocketAscentBonus(stake));
      else await (hasP4() ? runGlobalIpoBonus(stake) : runPenthouseElevatorBonus(stake));
    }
  } catch (err) {
    if (err && err.name === 'RunAbortedError') return false;
    throw err;
  } finally {
    if (buyToken === runtime.runToken) {
      runtime.phase = 'IDLE';
      runtime.lastSpinEndAt = performance.now();
      if (eraId() !== 'modern') clearFxOverlay();
      hideCascadeMultPill();
      clearMobileBonusBanner();
      if (dom.cabinetOuter) dom.cabinetOuter.classList.remove('vault-active');
      resetBaseModeHeader();
      checkTrophies();
      uiHooks.updateHud();
      uiHooks.updateVesselsUI();
      uiHooks.updateSpinDeckUI();
      uiHooks.refreshShopAffordability();
      uiHooks.updateTabNotificationDots();
      saveState();
    }
  }
  return true;
}


export {
  executeBonusBuy,
  executeSpin,
  gameTick,
  handleSpinAction,
  resolveApolloSpin,
  resolveCamelotSpin,
  resolveEgyptSpin,
  resolveGreeceSpin,
  resolveIndustrialSpin,
  resolveNorseSpin,
  resolveRomeSpin,
  resolveWwiiSpin,
  spawnGoldenScarab,
};
