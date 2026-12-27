import { animateVaultTasks } from './egypt.js';
import { sfx, triggerHaptic } from '../core/audio.js';
import { $, dom, runtime } from '../core/dom.js';
import { LIVE_FS_STRIPS, eraHelpers, getActiveSpinSpeed, getBonusSpeed, getEffectiveHoldHitPermille, getEffectivePopPermille, getHotStreakMult, getMotorMult, getPrestigeWinPct, hasMastery, hasP1, hasP2, hasP3, hasP4, scaleBonusMs } from '../core/economy.js';
import { fmtNum, rootState, state } from '../core/state.js';
import { advanceBounty, animateWinCountUp, awardCredits, getCellHeight, showToast, sleep, spawnCoinShower, triggerCabinetShake } from '../engine/fx-bounties.js';
import { animateHoldPostFx, animateRelicOrbsToVessels, checkAutoSmartStop, ensureMobilePlayForBonus, maybeCelebrateTieredWin, recordBigHit, recordPrestigeTierWin, showBonusCurtain, showBonusTallyCard, showCabinetOverlay, waitForInteractiveChoice } from '../engine/overlays.js';
import { animateReelsToTarget, clearFxOverlay, getCellCenterInViewport, getOrbCreditValue, hideCascadeMultPill, renderStaticGrid, sampleStops, setAmbienceIntensity, showCascadeMultPill, spawnGridWinPopup } from '../engine/reels.js';
import { SolisEras as E } from '../eras/index.js';
import { BIT_B, BIT_G, BIT_R, csprngInt } from '../math/index.js';
import { uiHooks } from '../core/hooks.js';

/* =========================================================================
   ERA IX: MODERN AGE — 3×3 LASER PAYLINES, AUTO-NUDGE & 4 SILICON BONUSES
   ========================================================================= */
async function playModernCabinetFx(kind) {
  if (document.hidden || rootState.lowFx) return;
  ensureMobilePlayForBonus('bonus', kind === 'vault' ? 'DATA VAULT ACTIVATED' : kind === 'ipo' ? 'GLOBAL IPO OPENING BELL' : 'SILICON OVERCLOCK');
  const fx = document.createElement('div');
  fx.className = 'era-cabinet-fx active';
  const durSec = (scaleBonusMs(820, 280) / 1000).toFixed(2);
  fx.innerHTML = `<div class="bifrost-ring" style="--ring-d:0.04s;border-color:#38bdf8;"></div><div class="bifrost-ring" style="--ring-d:0.18s;border-color:#a78bfa;"></div><div class="apollo-ignition-plume" style="--fx-dur:${durSec}s;background:radial-gradient(circle,rgba(56,189,248,0.45),rgba(167,139,250,0.22) 55%,transparent 75%);"></div>`;
  dom.cabinetOuter.appendChild(fx);
  if (kind === 'ipo') sfx.ipoBell();
  else if (kind === 'elevator') sfx.elevatorDing();
  else sfx.laserZap();
  await sleep(scaleBonusMs(520, 180));
  fx.remove();
}

function drawModernLaserPaylines(wins) {
  if (!dom.fxOverlaySvg || !wins || !wins.length || document.hidden) return;
  const vpW = (dom.reelsViewport && dom.reelsViewport.clientWidth) || 420;
  const vpH = (dom.reelsViewport && dom.reelsViewport.clientHeight) || 280;
  dom.fxOverlaySvg.setAttribute('viewBox', `0 0 ${vpW} ${vpH}`);
  const palette = ['#38bdf8', '#c084fc', '#34d399', '#ffe484', '#f472b6'];
  const svgParts = wins.map((w, idx) => {
    const pts = [0, 1, 2].map((c) => {
      const p = getCellCenterInViewport(c, w.line[c]);
      return `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`;
    }).join(' ');
    const col = palette[w.lineIdx % palette.length];
    return `<polyline class="modern-payline-glow" points="${pts}" style="stroke:${col};animation-delay:${idx * 55}ms;"/>
            <polyline class="modern-payline-core" points="${pts}" style="animation-delay:${idx * 55}ms;"/>`;
  }).join('');
  dom.fxOverlaySvg.innerHTML = svgParts;
}

async function resolveModernSpin(strips, stops, orbPrizes, h, vol, stake) {
  const nudgeRes = E.applyModernAutoNudge(strips, stops, h, { isFs: false });
  const activeStops = nudgeRes.stops;
  const grid = strips.map((st, c) => {
    const L = st.length, s = activeStops[c];
    return [st[s], st[(s + 1) % L], st[(s + 2) % L]];
  });

  if (nudgeRes.nudges.length > 0) {
    // Ensure any nudged-in DATA_ORB gets a prize badge
    for (let c = 0; c < 3; c++) {
      for (let r = 0; r < 3; r++) {
        const k = `${c},${r}`;
        if (grid[c][r] === 'DATA_ORB' && !orbPrizes[k] && hasP1()) {
          orbPrizes[k] = E.drawEraOrbPrize('modern', hasMastery());
        }
      }
    }
    sfx.stepperNudge();
    triggerHaptic('nudge');
    renderStaticGrid(grid, orbPrizes, h.wildMult, stake);
    nudgeRes.nudges.forEach((n) => {
      const colEl = dom.reelCols[n.col];
      if (colEl) {
        colEl.classList.remove('reel-nudge-up', 'reel-nudge-down');
        void colEl.offsetWidth;
        colEl.classList.add(n.dir === 'up' ? 'reel-nudge-up' : 'reel-nudge-down');
        setTimeout(() => colEl.classList.remove('reel-nudge-up', 'reel-nudge-down'), 320);
      }
    });
    spawnGridWinPopup(nudgeRes.nudges.map((n) => ({ col: n.col, row: 1 })), 'NUDGE!');
    await sleep(Math.round(300 / getActiveSpinSpeed()));
  }

  const ev = E.evaluateModernGrid(grid, h, h.baseEraMult, stake, { isFs: false });
  let streakMult = 1;
  if (ev.totalWin > 0) {
    runtime.hotStreak++;
    if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
    streakMult = getHotStreakMult(runtime.hotStreak);
  } else {
    runtime.hotStreak = 0;
  }

  renderStaticGrid(ev.resolvedGrid, orbPrizes, h.wildMult, stake, {
    winCellMask: ev.totalWin > 0 ? ev.winCellMask : null,
    anyWin: ev.totalWin > 0,
    duelMults: ev.wildMultMap,
  });
  runtime.currentGrid = ev.resolvedGrid.map((col) => [...col]);
  setAmbienceIntensity(runtime.hotStreak >= 2);

  if (nudgeRes.nudges.length > 0 || (ev.hasWildMultHit && ev.totalWin > 0)) {
    state.runFeats.nudgeWildHits = (state.runFeats.nudgeWildHits || 0) + 1;
    advanceBounty('nudgeWildHits', 1);
  }
  if (ev.wins.some((w) => w.sym === 'QUANTUM' || w.sym === 'TRIPLE_WILD')) advanceBounty('topSymWays', 1);
  if (hasP1() && ev.orbCoords.length > 0) advanceBounty('orbsLanded', ev.orbCoords.length);

  const finalWin = ev.totalWin * streakMult;
  if (finalWin > 0) {
    drawModernLaserPaylines(ev.wins);
    const isBig = getPrestigeWinPct(finalWin) >= 5;
    awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
    const topLine = ev.wins.slice().sort((a, b) => b.pay - a.pay)[0];
    const lbl = topLine.sym === 'TRIPLE_WILD' ? 'TRIPLE WILD' : topLine.sym === 'MIXED_HIGH' ? 'ANY HIGH' : topLine.sym === 'MIXED_LOW' ? 'ANY LOW' : (E.MODERN_SYM_META[topLine.sym] || topLine.sym);
    const multTxt = topLine.wildMult > 1 ? ` · ${topLine.wildMult}× WILD` : '';
    dom.winTickerMsg.textContent = `${ev.wins.length} Line${ev.wins.length > 1 ? 's' : ''}: ${lbl}${multTxt}${streakMult > 1 ? ` · ${streakMult.toFixed(2)}× Streak` : ''}`;
    if (!isBig) sfx.win(ev.hasWildMultHit ? 1 : 0, runtime.hotStreak);
    await animateWinCountUp(finalWin, isBig ? 740 : 420);
    await maybeCelebrateTieredWin(finalWin);
  } else {
    dom.winTickerMsg.textContent = vol === 'extreme'
      ? 'BONUS-ONLY 3×3 — Hunting Data Orbs & Silicon Scatters!'
      : (nudgeRes.nudges.length > 0 ? 'Auto-Nudge locked! Try again for a Laser Payline.' : 'No line match — pull SPIN REELS!');
  }

  const pPop = getEffectivePopPermille(h);
  const neonPop = hasP2() && ev.neonCoords.length > 0 && (ev.neonCoords.length >= 3 || csprngInt(1000) < pPop * ev.neonCoords.length);
  const elevPop = hasP3() && ev.elevCoords.length > 0 && (ev.elevCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.elevCoords.length);
  const ipoPop = hasP4() && ev.ipoCoords.length > 0 && (ev.ipoCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * ev.ipoCoords.length);

  const scatters = [];
  if (hasP2()) for (const pt of ev.neonCoords) scatters.push({ col: pt.col, row: pt.row, key: 'B' });
  if (hasP3()) for (const pt of ev.elevCoords) scatters.push({ col: pt.col, row: pt.row, key: 'G' });
  if (hasP4()) for (const pt of ev.ipoCoords) scatters.push({ col: pt.col, row: pt.row, key: 'R' });
  const popMask = (neonPop ? BIT_B : 0) | (elevPop ? BIT_G : 0) | (ipoPop ? BIT_R : 0);
  if (scatters.length) await animateRelicOrbsToVessels(scatters, popMask);

  if (hasP1() && ev.orbCoords.length >= 3) {
    clearFxOverlay();
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runDataVaultBonus(ev.orbCoords, stake);
  }
  if (neonPop) {
    clearFxOverlay();
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runSiliconFreeSpins(stake, 0, 2);
  }
  if (elevPop) {
    clearFxOverlay();
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runPenthouseElevatorBonus(stake);
  }
  if (ipoPop) {
    clearFxOverlay();
    runtime.phase = 'BONUS';
    if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
    await runGlobalIpoBonus(stake);
  }
}

async function runDataVaultBonus(initCoords, stake) {
  const h = eraHelpers();
  const jp = E.MODERN_JACKPOTS;
  await playModernCabinetFx('vault');

  if (state.fastBonusOn) {
    const res = E.simDataVaultFast(initCoords.length, h, stake, state.progMults);
    for (const t of res.hitTiers) state.progMults[t] = 0;
    if (res.isGrand) state.stats.grands++;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    advanceBounty('vaults', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    const tag = res.isGrand ? 'Data Vault QUANTUM GRAND!' : res.reachedL2 ? 'Data Vault LAYER 2!' : `Data Vault (${res.lockedCount}/9)`;
    recordBigHit(res.isGrand ? 'jackpot' : 'bonus', tag, res.total);
    awardCredits(res.total, { popup: true, popupText: `DATA VAULT +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Data Vault won +${fmtNum(res.total)} Dc!`);
    checkAutoSmartStop('onBonus', `Data Vault completed (+${fmtNum(res.total)} Dc)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const totalCells = 9;
  const orbSvg = E.getEraSymbolSVG('modern', 'DATA_ORB');
  const hitTiers = new Set();
  const hitPermille = Math.min(285, Math.round(getEffectiveHoldHitPermille(h) * 1.15) + 40);
  const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);

  const runLayerLive = async (layerNum, layerMult, seedCoords) => {
    const locked = {};
    const placed = new Set();
    if (seedCoords && seedCoords.length) {
      for (const pt of seedCoords) {
        let r = pt.row, c = pt.col;
        if (c < 0 || c >= 3 || r < 0 || r >= 3 || placed.has(`${c},${r}`)) continue;
        placed.add(`${c},${r}`);
        const p = E.drawEraOrbPrize('modern', hasMastery());
        if (p.tier) hitTiers.add(p.tier);
        locked[`${c},${r}`] = { val: getOrbCreditValue(p, stake, { consumeProg: true, layerMult }), tier: p.tier, specialId: null };
      }
    }
    if (Object.keys(locked).length < 3) {
      const pool = [];
      for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) if (!locked[`${c},${r}`]) pool.push(`${c},${r}`);
      while (Object.keys(locked).length < 3 && pool.length) {
        const idx = csprngInt(pool.length);
        const k = pool.splice(idx, 1)[0];
        const p = E.drawEraOrbPrize('modern', hasMastery());
        if (p.tier) hitTiers.add(p.tier);
        locked[k] = { val: getOrbCreditValue(p, stake, { consumeProg: true, layerMult }), tier: p.tier, specialId: null };
      }
    }

    const renderBoard = (newSet = null, boostSet = null) => {
      let html = '';
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const k = `${c},${r}`, item = locked[k];
          if (item) {
            const spCls = item.specialId ? ' era-special-orb' : '';
            const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('modern', item.specialId) : orbSvg;
            const tag = item.tier || fmtNum(item.val, 0);
            const bCls = boostSet && boostSet.has(k) ? ' mod-boost-flash' : '';
            html += `<div class="vault-cell locked${newSet && newSet.has(k) ? ' just-locked' : ''}${spCls}${bCls}" data-vcell="${k}"${accent}>${art}<span class="orb-label-badge${tc}">${tag}</span></div>`;
          } else {
            html += `<div class="vault-cell" data-vcell="${k}"></div>`;
          }
        }
      }
      dom.vaultOverlay.innerHTML = html;
    };

    const livesState = { maxLives: h.holdStartLives || 3 };
    let lives = livesState.maxLives;
    dom.vaultOverlay.classList.toggle('vault-layer2-active', layerNum === 2);
    renderBoard();
    dom.modeBadge.className = 'mode-pill vault-pill';
    dom.modeBadge.textContent = layerNum === 2 ? 'DATA VAULT · LAYER 2 (2×)' : 'DATA VAULT · LAYER 1';

    if (layerNum === 1) {
      await showCabinetOverlay({
        kicker: 'SILICON SECURITY BREACHED!',
        title: 'DATA VAULT DUAL-LAYER HOLD & SPIN',
        amount: `${Object.keys(locked).length} / 9 DATA ORBS LOCKED`,
        sub: 'Overclock, AI Clone, Cloud Sync, Backup Battery & Hardware Wallet · Fill 9/9 for ×1.5 & unlock Layer 2 (2× Orbs)!',
        btnText: 'ENTER VAULT',
        autoMs: 2200,
        tierCls: 'tier-mega',
      });
    }

    const cellH = Math.max(46, Math.round(getCellHeight() * 0.96));
    let guard = 0;
    while (lives > 0 && Object.keys(locked).length < totalCells && guard < 45) {
      guard++;
      const cntNow = Object.keys(locked).length;
      const isSusp = lives === 1 || cntNow >= 7;
      dom.modeInfo.textContent = isSusp
        ? `FINAL CYCLE! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left for ${layerNum === 1 ? 'LAYER 2!' : 'QUANTUM GRAND!'}`
        : `Layer ${layerNum} · Respins: ${lives}/${livesState.maxLives} · Overclock, AI Clone & Cloud Sync...`;

      const cellTasks = [];
      const newlyLocked = new Set();
      const boostedSet = new Set();
      const specialEvents = [];
      let specialMsg = '';

      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const k = `${c},${r}`;
          if (locked[k]) continue;
          const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
          if (!cellEl) continue;

          const didHit = csprngInt(1000) < hitPermille;
          let item = null;
          if (didHit) {
            if (csprngInt(1000) < specialPermille) {
              const sp = E.drawEraHoldSpecial('modern', livesState.maxLives < 5);
              const res = E.resolveEraHoldSpecial('modern', sp, c, r, 3, 3, locked, stake * layerMult * (h.patronOrbMult || 1), h, livesState, jp, state.progMults);
              item = res.item;
              if (item.tier) hitTiers.add(item.tier);
              if (res.targets && res.targets.length) for (const tk of res.targets) boostedSet.add(tk);
              specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets || [], beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
              specialMsg = res.hudMsg;
            } else {
              const p = E.drawEraOrbPrize('modern', hasMastery());
              if (p.tier) hitTiers.add(p.tier);
              item = { val: getOrbCreditValue(p, stake, { consumeProg: true, layerMult }), tier: p.tier, specialId: null };
            }
            locked[k] = item;
            newlyLocked.add(k);
          }

          const fillerCnt = (isSusp ? 9 : 5) + c * 2;
          let trackHtml = '';
          if (didHit) {
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('modern', item.specialId) : orbSvg;
            trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
          } else {
            trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
          }
          for (let f = 0; f < fillerCnt; f++) {
            trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? orbSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
          }
          cellEl.classList.toggle('vault-suspense', isSusp);
          cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
          const trackEl = cellEl.firstElementChild;
          const startY = -fillerCnt * cellH;
          trackEl.style.transform = `translateY(${Math.round(startY)}px)`;
          const durMs = ((isSusp ? 720 : 440) + c * 90 + r * 28) / (getMotorMult() * getBonusSpeed());
          cellTasks.push({ cellEl, trackEl, startY, durMs, progress: 0, stopped: false, didHit, col: c });
        }
      }

      await animateVaultTasks(cellTasks, isSusp);
      if (newlyLocked.size > 0) {
        lives = livesState.maxLives;
        sfx.win(specialMsg ? 1 : 0, newlyLocked.size + 1);
        triggerCabinetShake();
        if (specialMsg) dom.modeInfo.textContent = specialMsg;
      } else {
        lives--;
        if (isSusp) sfx.nearMissSigh();
        else sfx.reelStop(1, false);
      }
      renderBoard(newlyLocked, boostedSet);
      await animateHoldPostFx({ eraKey: 'modern', locked, newlyLocked, boostedSet, cols: 3, rows: 3, hitTiers, specialEvents });
      let runSum = 0;
      for (const v of Object.values(locked)) runSum += v.val;
      dom.modeRight.textContent = `L${layerNum} ${Object.keys(locked).length}/9 · ${fmtNum(runSum)} Dc`;
      await sleep(scaleBonusMs(isSusp ? 340 : 210, 95));
    }

    let sum = 0;
    for (const v of Object.values(locked)) sum += v.val;
    const cnt = Object.keys(locked).length;
    const filled = cnt >= totalCells;
    if (filled) sum *= 1.5;
    return { sum, filled, cnt };
  };

  dom.vaultOverlay.classList.add('active');
  if (dom.cabinetOuter) dom.cabinetOuter.classList.add('vault-active');
  let l1 = { sum: 0, filled: false, cnt: 0 };
  let total = 0;
  let reachedL2 = false;
  let isGrand = false;
  try {
    l1 = await runLayerLive(1, 1, initCoords);
    total = l1.sum;

    if (l1.filled) {
      reachedL2 = true;
      sfx.win(2, 4); spawnCoinShower(28);
      dom.modeInfo.textContent = '9/9 LAYER 1 COMPLETE (×1.5)! UNLOCKING LAYER 2 — ALL ORBS 2×!';
      await sleep(scaleBonusMs(920, 320));
      const l2 = await runLayerLive(2, 2, null);
      total += l2.sum;
      if (l2.filled) {
        const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
        isGrand = true;
        total += (jp.GRAND.seed * superSeedBoost + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale('modern') * stake;
        state.progMults.GRAND = 0;
        state.stats.grands++;
      }
    }
  } finally {
    dom.vaultOverlay.classList.remove('active', 'vault-layer2-active');
    if (dom.cabinetOuter) dom.cabinetOuter.classList.remove('vault-active');
  }
  for (const t of hitTiers) state.progMults[t] = 0;

  state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
  advanceBounty('vaults', 1);
  recordPrestigeTierWin(total, { skipHistory: true });
  const label = isGrand ? 'Data Vault QUANTUM GRAND!' : reachedL2 ? 'Data Vault LAYER 2!' : `Data Vault (${l1.cnt}/9)`;
  awardCredits(total, { popup: true, popupText: isGrand ? `QUANTUM GRAND +${fmtNum(total)}!` : `DATA VAULT +${fmtNum(total)}!`, popupCls: 'big' });
  recordBigHit(isGrand ? 'jackpot' : 'bonus', label, total);
  animateWinCountUp(total, 720);
  sfx.win(2, 4); spawnCoinShower(isGrand ? 58 : reachedL2 ? 42 : 28); triggerCabinetShake();
  await showBonusTallyCard({
    kicker: isGrand ? 'LAYER 2 · 9/9 QUANTUM GRAND!' : reachedL2 ? 'DUAL-LAYER VAULT COMPLETE' : 'DATA VAULT COMPLETE',
    title: isGrand ? 'QUANTUM GRAND JACKPOT!' : reachedL2 ? 'LAYER 2 CLEARED (2× ORBS)!' : `${l1.cnt}/9 DATA ORBS SECURED!`,
    amountVal: total, currency: 'Dc',
    sub: 'All Data Orbs, Overclock boosts & Hardware Wallet Jackpots credited!',
    btnText: 'COLLECT', autoMs: 2500, tierCls: isGrand ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Data Vault completed (+${fmtNum(total)} Dc)!`);
  uiHooks.updateHud();
  return total;
}

async function runSiliconFreeSpins(stake, bonusSpins = 0, startCenterMult = 2, title = 'SILICON OVERCLOCK FREE SPINS') {
  const h = eraHelpers();
  await playModernCabinetFx('fs');

  if (state.fastBonusOn) {
    const res = E.simSiliconFsFast(LIVE_FS_STRIPS, h, stake, state.progMults, bonusSpins, startCenterMult);
    state.stats.vesselPops = (state.stats.vesselPops || 0) + 1;
    state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', `${title} (${res.centerMult}× Wild)`, res.total);
    awardCredits(res.total, { popup: true, popupText: `OVERCLOCK FS +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Silicon Overclock FS won +${fmtNum(res.total)} Dc!`);
    checkAutoSmartStop('onBonus', `Silicon Overclock FS completed (+${fmtNum(res.total)} Dc)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const ladder = [2, 3, 5, 8, 10];
  let stepIdx = Math.max(0, ladder.indexOf(startCenterMult));
  if (startCenterMult > 2 && stepIdx === 0) stepIdx = 2;
  let spinsLeft = h.baseFsSpins + bonusSpins;
  let totalSpins = spinsLeft;
  let totalBonusWin = 0;
  runtime.activeFeatureMask = BIT_B;
  uiHooks.updateVesselsUI();

  await showCabinetOverlay({
    kicker: 'CENTER REEL OVERCLOCK LOCKED!', title,
    amount: `${spinsLeft} FREE SPINS`,
    sub: `Center Reel stays LOCKED as a climbing Stepper Wild (starts ${ladder[stepIdx]}× → 10×) with 100% guaranteed Auto-Nudges on Reels 1 & 3!`,
    btnText: 'OVERCLOCK NOW', autoMs: 2200, tierCls: 'tier-mega',
  });

  dom.modeBadge.className = 'mode-pill fs-pill';
  dom.modeBadge.textContent = 'OVERCLOCK FS';
  if (dom.reelCols[1]) dom.reelCols[1].classList.add('modern-center-wild-locked');
  showCascadeMultPill(ladder[stepIdx], 'CENTER WILD');

  try {
    let guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      const centerMult = ladder[Math.min(ladder.length - 1, stepIdx)];
      dom.modeInfo.textContent = `Spin ${guard} of ${totalSpins} · Center Wild ${centerMult}× · Bonus: ${fmtNum(totalBonusWin)} Dc`;
      dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${centerMult}×`;

      const rawStops = sampleStops(LIVE_FS_STRIPS);
      const { stops } = E.applyModernAutoNudge(LIVE_FS_STRIPS, rawStops, h, { isFs: true, lockedCenter: true, forceChance: 100 });
      const rawGrid = LIVE_FS_STRIPS.map((st, c) => {
        const L = st.length, s = stops[c];
        if (c === 1) return ['W_M', 'W_M', 'W_M'];
        return [st[s], st[(s + 1) % L], st[(s + 2) % L]];
      });
      const orbPrizes = {};
      if (hasP1()) {
        for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) if (rawGrid[c][r] === 'DATA_ORB') orbPrizes[`${c},${r}`] = E.drawEraOrbPrize('modern', hasMastery());
      }
      const centerMap = { '1,0': centerMult, '1,1': centerMult, '1,2': centerMult };
      await animateReelsToTarget(LIVE_FS_STRIPS, stops, rawGrid, orbPrizes, centerMult, stake, { duelMults: centerMap });

      const ev = E.evaluateModernGrid(rawGrid, h, h.bonusPayMult * 1.25, stake, { isFs: true, centerWildMult: centerMult });
      renderStaticGrid(ev.resolvedGrid, orbPrizes, centerMult, stake, {
        winCellMask: ev.totalWin > 0 ? ev.winCellMask : null,
        anyWin: ev.totalWin > 0,
        duelMults: ev.wildMultMap,
      });
      runtime.currentGrid = ev.resolvedGrid.map((col) => [...col]);

      if (ev.totalWin > 0) {
        drawModernLaserPaylines(ev.wins);
        totalBonusWin += ev.totalWin;
        awardCredits(ev.totalWin, { popup: true, popupCls: ev.totalWin >= stake * 30 ? 'big' : '' });
        sfx.win(1, stepIdx + 1);
        await animateWinCountUp(ev.totalWin, 340);
        stepIdx = Math.min(ladder.length - 1, stepIdx + 1);
        showCascadeMultPill(ladder[stepIdx], 'CENTER WILD');
        clearFxOverlay();
      }
      if (ev.neonCoords.length >= 2) {
        spinsLeft += 3; totalSpins += 3;
        sfx.vesselPop();
        showToast('OVERCLOCK RETRIGGER!', '+3 Extra Silicon Free Spins!');
      }
      if (hasP1() && ev.orbCoords.length >= 3) {
        totalBonusWin += await runDataVaultBonus(ev.orbCoords, stake);
        dom.modeBadge.textContent = 'OVERCLOCK FS';
      }
      await sleep(scaleBonusMs(220, 80));
    }
  } finally {
    if (dom.reelCols[1]) dom.reelCols[1].classList.remove('modern-center-wild-locked');
    runtime.activeFeatureMask = 0;
    uiHooks.updateVesselsUI();
    hideCascadeMultPill();
    clearFxOverlay();
  }

  state.stats.vesselPops = (state.stats.vesselPops || 0) + 1;
  state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
  advanceBounty('freeSpins', 1);
  recordPrestigeTierWin(totalBonusWin, { skipHistory: true });
  recordBigHit('bonus', `${title} (${ladder[stepIdx]}×)`, totalBonusWin);
  await showBonusTallyCard({
    kicker: 'OVERCLOCK SESSION COMPLETE',
    title: 'SILICON OVERCLOCK TOTAL!',
    amountVal: totalBonusWin, currency: 'Dc',
    sub: `Peak Center Reel Wild: ${ladder[stepIdx]}× · Guaranteed Auto-Nudge Active!`,
    btnText: 'COLLECT', autoMs: 2400, tierCls: 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Silicon Overclock FS completed (+${fmtNum(totalBonusWin)} Dc)!`);
  uiHooks.updateHud();
  return totalBonusWin;
}

async function runPenthouseElevatorBonus(stake) {
  const h = eraHelpers();
  const jp = E.MODERN_JACKPOTS;
  await playModernCabinetFx('elevator');

  if (state.fastBonusOn) {
    const res = E.simPenthouseElevatorFast(LIVE_FS_STRIPS, h, stake, state.progMults);
    state.runFeats.elevators = (state.runFeats.elevators || 0) + 1;
    advanceBounty('elevators', 1);
    if (res.tier !== 'SUPER_FS' && jp[res.tier]) state.progMults[res.tier] = 0;
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit(res.tier === 'GRAND' ? 'jackpot' : 'bonus', `Penthouse Elevator (${res.tier})`, res.total);
    awardCredits(res.total, { popup: true, popupText: `PENTHOUSE +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, 4);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Penthouse Elevator won +${fmtNum(res.total)} Dc!`);
    checkAutoSmartStop('onBonus', `Penthouse Elevator completed (+${fmtNum(res.total)} Dc)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const ringMult = E.rollBonusRingMult();
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  const baseFloors = [26, 54, 102];
  const clearOdds = [76, 64, 48];
  const floorNames = ['FLOOR 32 · SKY LOBBY', 'FLOOR 64 · EXECUTIVE LOUNGE', 'PENTHOUSE · ROOFTOP SUITE'];
  let cleared = 0, floorMult = 0;

  await showBonusCurtain('SILICON TOWER · PRESTIGE III', 'VEGAS PENTHOUSE ELEVATOR', 'modern');
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');
  dom.ovKicker.textContent = 'PENTHOUSE ELEVATOR BONUS';
  dom.ovTitle.textContent = `LOCKED ${ringMult}× EXECUTIVE RING`;
  dom.ovAmount.textContent = '0 Dc';
  dom.ovSub.textContent = 'Ride 3 floors — choose Express Lift vs. VIP Suite!';
  dom.ovBtn.style.display = 'none';
  dom.ovCustomArea.innerHTML = `
    <div class="modern-stage-shell">
      <svg viewBox="0 0 320 96" width="100%" style="display:block;max-height:96px;" aria-hidden="true">
        <rect x="0" y="0" width="320" height="96" rx="8" fill="#091020" stroke="#38bdf8" stroke-width="1.6"/>
        <line x1="160" y1="8" x2="160" y2="88" stroke="#334155" stroke-width="2" stroke-dasharray="4 4"/>
        <rect x="130" y="62" width="60" height="22" rx="4" id="elevCarSvg" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
        <text id="elevFloorTxt" x="160" y="77" text-anchor="middle" fill="#e0f2fe" font-family="monospace" font-weight="900" font-size="10">L01</text>
        <text x="16" y="22" fill="#34d399" font-size="9" font-family="monospace" font-weight="800">EXECUTIVE RING: ${ringMult}×</text>
        <rect x="260" y="14" width="46" height="16" rx="4" fill="#1e1b4b" stroke="#a78bfa" stroke-width="1.4"/>
        <text x="283" y="25" text-anchor="middle" fill="#e9d5ff" font-size="8" font-family="monospace" font-weight="800">PH</text>
      </svg>
      <div class="joust-rounds-strip" style="margin-top:6px;">
        <div id="elevP0" class="joust-rd-pill">FLR 32</div>
        <div id="elevP1" class="joust-rd-pill">FLR 64</div>
        <div id="elevP2" class="joust-rd-pill">PENTHS</div>
      </div>
    </div>
    <div id="elevChoiceRow" class="tactic-choice-row" style="margin-top:8px;">
      <button class="tactic-btn" data-t="express" type="button"><strong>EXPRESS LIFT</strong><span>+16% Clear · 1.0×</span></button>
      <button class="tactic-btn" data-t="vip" type="button"><strong>VIP SUITE</strong><span>Risky · 1.55× Payout</span></button>
    </div>
    <div id="elevAutoHint" class="auto-pick-hint"></div>`;

  const btns = Array.from(dom.ovCustomArea.querySelectorAll('.tactic-btn'));
  const hintEl = $('elevAutoHint');
  const carEl = $('elevCarSvg'), flrTxt = $('elevFloorTxt');
  const carYs = [62, 38, 14];
  const carLbls = ['F32', 'F64', 'PH!'];

  for (let f = 0; f < 3; f++) {
    dom.ovSub.textContent = `${floorNames[f]} — Choose Your Lift!`;
    btns.forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
    const choice = await waitForInteractiveChoice(
      btns.map((el) => ({ el, value: el.dataset.t })),
      { defaultIndex: 0, hintEl, countdownMs: 1100 }
    );
    btns.forEach((b) => { b.disabled = true; if (b.dataset.t === choice) b.classList.add('picked'); });

    const oddsDelta = choice === 'express' ? 16 : -6;
    const multScale = choice === 'vip' ? 1.55 : 1.0;
    const gain = Math.round(baseFloors[f] * multScale);
    floorMult += gain;
    const ok = csprngInt(100) < Math.min(95, Math.max(30, clearOdds[f] + oddsDelta));
    if (ok) cleared++;
    if (carEl) carEl.setAttribute('y', String(carYs[f]));
    if (flrTxt) { flrTxt.setAttribute('y', String(carYs[f] + 15)); flrTxt.textContent = carLbls[f]; }
    const pill = $(`elevP${f}`);
    if (pill) {
      pill.className = `joust-rd-pill ${ok ? 'won' : 'lost'}`;
      pill.textContent = ok ? `${carLbls[f]} +${gain}×` : `+${gain}×`;
    }
    sfx.elevatorDing();
    dom.ovAmount.textContent = `+${fmtNum(floorMult * h.bonusPayMult * ps * ringMult * stake)} Dc`;
    await sleep(scaleBonusMs(520, 180));
  }

  const elevCash = floorMult * h.bonusPayMult * ps * ringMult * stake;
  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';

  let total = elevCash;
  let resTier = '';
  if (cleared === 3 && csprngInt(100) < 28) {
    resTier = 'SUPER_FS';
    awardCredits(elevCash, { popup: true, popupText: `PENTHOUSE +${fmtNum(elevCash)}!`, popupCls: 'big' });
    total += await runSiliconFreeSpins(stake, ringMult, 5, 'SUPER SILICON FS (5× START CENTER WILD)');
  } else {
    resTier = cleared === 3 ? (csprngInt(100) < 14 ? 'GRAND' : 'MAJOR') : cleared === 2 ? (csprngInt(100) < 46 ? 'MAJOR' : 'MINOR') : cleared === 1 ? 'MINOR' : 'MINI';
    const jpWin = (jp[resTier].seed + (state.progMults[resTier] || 0)) * h.jackpotMult * (resTier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
    state.progMults[resTier] = 0;
    total += jpWin;
    awardCredits(total, { popup: true, popupText: `PENTHOUSE ${resTier} +${fmtNum(total)}!`, popupCls: 'big' });
    sfx.win(2, 4); spawnCoinShower(resTier === 'GRAND' ? 52 : 30); triggerCabinetShake();
    await showBonusTallyCard({
      kicker: `PENTHOUSE REACHED · ${cleared}/3 FLOORS · ${ringMult}× RING`,
      title: `${resTier} EXECUTIVE JACKPOT!`,
      amountVal: total, currency: 'Dc',
      sub: `Elevator Floor payouts + ${resTier} Jackpot credited!`,
      btnText: 'COLLECT', autoMs: 2400, tierCls: resTier === 'GRAND' || resTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
  }
  state.runFeats.elevators = (state.runFeats.elevators || 0) + 1;
  advanceBounty('elevators', 1);
  recordPrestigeTierWin(total, { skipHistory: true });
  recordBigHit(resTier === 'GRAND' ? 'jackpot' : 'bonus', `Penthouse Elevator (${resTier})`, total);
  checkAutoSmartStop('onBonus', `Penthouse Elevator completed (+${fmtNum(total)} Dc)!`);
  uiHooks.updateHud();
  return total;
}

async function runGlobalIpoBonus(stake) {
  const h = eraHelpers();
  const jp = E.MODERN_JACKPOTS;
  await playModernCabinetFx('ipo');

  if (state.fastBonusOn) {
    const res = E.simGlobalIpoFast(h, stake, state.progMults);
    state.runFeats.ipos = (state.runFeats.ipos || 0) + 1;
    if (jp[res.chestTier]) state.progMults[res.chestTier] = 0;
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit(res.chestTier === 'GRAND' ? 'jackpot' : 'bonus', `Global IPO + ${res.chestTier}`, res.total);
    awardCredits(res.total, { popup: true, popupText: `IPO ${res.chestTier} +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, 4);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Global IPO Bell won +${fmtNum(res.total)} Dc!`);
    checkAutoSmartStop('onBonus', `Global IPO Bell completed (+${fmtNum(res.total)} Dc)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const ps = (h.payShare || 1) * (h.p4Scale || 1);
  const rounds = ['OPENING BID', 'INSTITUTIONAL SURGE', 'RING THE BELL'];
  let bidSum = 0, total = 0;

  await showBonusCurtain('GLOBAL EXCHANGE · PRESTIGE IV', 'GLOBAL IPO OPENING BELL', 'modern');
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');
  dom.ovKicker.textContent = 'GLOBAL IPO VALUATION AUCTION';
  dom.ovTitle.textContent = 'RING THE OPENING BELL!';
  dom.ovAmount.textContent = '0 Dc';
  dom.ovSub.textContent = 'Build market valuation across 3 rounds!';
  dom.ovBtn.style.display = 'none';
  dom.ovCustomArea.innerHTML = `
    <div class="modern-stage-shell">
      <svg viewBox="0 0 320 92" width="100%" style="display:block;max-height:92px;" aria-hidden="true">
        <rect x="0" y="0" width="320" height="92" rx="8" fill="#091020" stroke="#ffe484" stroke-width="1.6"/>
        <polyline id="ipoChartLine" points="20,76 20,76" fill="none" stroke="#34d399" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
        <text id="ipoValTxt" x="16" y="22" fill="#ffe484" font-family="monospace" font-size="10" font-weight="900">VALUATION: $0B</text>
        <path d="M276,22 C264,22 260,32 260,42 L254,52 L298,52 L292,42 C292,32 288,22 276,22 Z" fill="url(#gGoldSun)" stroke="#fff4b8" stroke-width="1.6"/>
      </svg>
    </div>
    <div style="margin-top:8px;">
      <button id="btnIpoRing" class="tactic-btn" style="width:100%;" type="button"><strong>RING ROUND BELL</strong><span>Lock next bid surge!</span></button>
    </div>
    <div id="ipoAutoHint" class="auto-pick-hint"></div>`;

  const btnRing = $('btnIpoRing');
  const hintEl = $('ipoAutoHint');
  const chartEl = $('ipoChartLine');
  const valTxt = $('ipoValTxt');
  const pts = [[20, 76]];

  for (let i = 0; i < 3; i++) {
    dom.ovSub.textContent = `Round ${i + 1}/3: ${rounds[i]}`;
    if (btnRing) { btnRing.disabled = false; btnRing.querySelector('strong').textContent = rounds[i]; }
    await waitForInteractiveChoice([{ el: btnRing, value: 'ring' }], { defaultIndex: 0, hintEl, countdownMs: 1100 });
    if (btnRing) btnRing.disabled = true;

    const m = 42 + csprngInt(66);
    bidSum += m;
    total += m * h.bonusPayMult * ps * stake;
    pts.push([20 + (i + 1) * 72, Math.max(16, 76 - Math.round((bidSum / 320) * 58))]);
    if (chartEl) chartEl.setAttribute('points', pts.map((p) => p.join(',')).join(' '));
    if (valTxt) valTxt.textContent = `VALUATION: $${Math.round(bidSum * 1.4)}B`;
    sfx.ipoBell(); triggerCabinetShake();
    dom.ovAmount.textContent = `+${fmtNum(total)} Dc (+${m}×)`;
    await sleep(scaleBonusMs(440, 160));
  }

  const rBell = csprngInt(100);
  const chestTier = rBell < 18 ? 'MINI' : rBell < 58 ? 'MINOR' : rBell < 88 ? 'MAJOR' : 'GRAND';
  const jpWin = (jp[chestTier].seed + (state.progMults[chestTier] || 0)) * h.jackpotMult * 2.2 * stake;
  state.progMults[chestTier] = 0;
  total += jpWin;
  sfx.ipoBell(); sfx.win(2, 4); spawnCoinShower(chestTier === 'GRAND' ? 60 : 34); triggerCabinetShake();

  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';

  state.runFeats.ipos = (state.runFeats.ipos || 0) + 1;
  recordPrestigeTierWin(total, { skipHistory: true });
  awardCredits(total, { popup: true, popupText: `IPO ${chestTier} +${fmtNum(total)}!`, popupCls: 'big' });
  recordBigHit(chestTier === 'GRAND' ? 'jackpot' : 'bonus', `Global IPO + ${chestTier}`, total);
  animateWinCountUp(total, 680);
  await showBonusTallyCard({
    kicker: `IPO BELL RUNG · ${bidSum}× VALUATION`,
    title: `${chestTier} GRAND IPO JACKPOT!`,
    amountVal: total, currency: 'Dc',
    sub: `3 Auction Rounds + 2.2× ${chestTier} IPO Jackpot added to your treasury!`,
    btnText: 'COLLECT', autoMs: 2500, tierCls: chestTier === 'GRAND' || chestTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Global IPO Bell completed (+${fmtNum(total)} Dc)!`);
  uiHooks.updateHud();
  return total;
}


export {
  drawModernLaserPaylines,
  playModernCabinetFx,
  resolveModernSpin,
  runDataVaultBonus,
  runGlobalIpoBonus,
  runPenthouseElevatorBonus,
  runSiliconFreeSpins,
};
