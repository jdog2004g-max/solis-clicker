import { animateVaultTasks } from './egypt.js';
import { sfx, triggerHaptic } from '../core/audio.js';
import { $, dom, runtime } from '../core/dom.js';
import { LIVE_FS_STRIPS, eraHelpers, getBonusSpeed, getEffectiveHoldHitPermille, getMotorMult, hasMastery, hasP1, scaleBonusMs } from '../core/economy.js';
import { fmtNum, rootState, state } from '../core/state.js';
import { advanceBounty, animateWinCountUp, awardCredits, getCellHeight, showToast, sleep, spawnCoinShower, triggerCabinetShake } from '../engine/fx-bounties.js';
import { animateHoldPostFx, checkAutoSmartStop, ensureMobilePlayForBonus, recordBigHit, recordPrestigeTierWin, showBonusCurtain, showBonusTallyCard, showCabinetOverlay, waitForInteractiveChoice } from '../engine/overlays.js';
import { animateApolloReveal, animateReelsToTarget, getOrbCreditValue, hideCascadeMultPill, sampleStops, showCascadeMultPill } from '../engine/reels.js';
import { SolisEras as E } from '../eras/index.js';
import { BIT_B, csprngInt } from '../math/index.js';
import { uiHooks } from '../core/hooks.js';

/* =========================================================================
   9G. ERA VIII: SPACE AGE BONUSES (LUNAR LANDING, ORBITAL FS, ASCENT & DESCENT)
   ========================================================================= */
async function playApolloCabinetFx(kind) {
  if (document.hidden || !dom.cabinetEventFx) return;
  ensureMobilePlayForBonus('bonus', 'APOLLO MISSION IGNITION');
  const durMs = scaleBonusMs(state.fastBonusOn ? 460 : (rootState.lowFx ? 440 : 980), 300);
  const durSec = (durMs / 1000).toFixed(2);
  let inner = '';
  if (kind === 'lunar' || kind === 'ascent') {
    inner = `<div class="apollo-ignition-plume" style="--fx-dur:${durSec}s;"></div><div class="bifrost-ring" style="--ring-d:0.06s;"></div><div class="bifrost-ring" style="--ring-d:0.20s;"></div>`;
    sfx.rocketRumble();
  } else if (kind === 'orbital') {
    inner = `<div class="apollo-ignition-plume" style="--fx-dur:${durSec}s;"></div><div class="bifrost-ring" style="--ring-d:0.04s;"></div>`;
    sfx.telemetryBeep(); sfx.laserZap();
  } else {
    inner = `<div class="bifrost-ring" style="--ring-d:0.04s;"></div><div class="bifrost-ring" style="--ring-d:0.16s;"></div>`;
    sfx.telemetryBeep(); sfx.rocketRumble();
  }
  dom.cabinetEventFx.innerHTML = inner;
  dom.cabinetEventFx.className = 'cabinet-event-fx fx-active';
  triggerCabinetShake(); triggerHaptic([26, 40, 34]);
  await sleep(durMs);
  dom.cabinetEventFx.className = 'cabinet-event-fx';
  dom.cabinetEventFx.innerHTML = '';
}

async function runLunarLandingBonus(initCoords, stake) {
  const h = eraHelpers();
  const jp = E.APOLLO_JACKPOTS;
  await playApolloCabinetFx('lunar');

  if (state.fastBonusOn) {
    const res = E.simLunarLandingFast(initCoords.length, h, stake, state.progMults);
    for (const t of res.hitTiers) state.progMults[t] = 0;
    if (res.isGrand) state.stats.grands++;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    advanceBounty('vaults', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit(res.isGrand ? 'jackpot' : 'bonus', res.isGrand ? 'Lunar Landing GRAND!' : `Lunar Landing (${res.lockedCount}/20)`, res.total);
    awardCredits(res.total, { popup: true, popupText: `LUNAR PODS +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Lunar Landing won +${fmtNum(res.total)} Lc!`);
    checkAutoSmartStop('onBonus', `Lunar Landing completed (+${fmtNum(res.total)} Lc)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const totalCells = 20;
  const locked = {};
  const hitTiers = new Set();
  for (const pt of initCoords) {
    let row = pt.row;
    if (row >= 4 || locked[`${pt.col},${row}`]) {
      row = -1;
      for (let rr = 0; rr < 4; rr++) {
        if (!locked[`${pt.col},${rr}`]) { row = rr; break; }
      }
      if (row < 0) {
        outer: for (let cc = 0; cc < 5; cc++) {
          for (let rr = 0; rr < 4; rr++) {
            if (!locked[`${cc},${rr}`]) { locked[`${cc},${rr}`] = null; pt.col = cc; row = rr; break outer; }
          }
        }
      }
    }
    if (row < 0) continue;
    const p = E.drawEraOrbPrize('apollo', hasMastery());
    if (p.tier) hitTiers.add(p.tier);
    locked[`${pt.col},${row}`] = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, role: 'POD', mod: null };
  }

  const livesState = { maxLives: h.holdStartLives };
  let lives = livesState.maxLives;
  const hitPermille = getEffectiveHoldHitPermille(h);
  const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);

  const podSvg = E.getEraSymbolSVG('apollo', 'LUNAR_POD');

  const renderBoard = (newSet = null, boostSet = null) => {
    let html = '';
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        const k = `${c},${r}`, item = locked[k];
        if (item) {
          const spCls = item.specialId ? ' era-special-orb' : '';
          const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
          const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('apollo', item.specialId) : podSvg;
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

  dom.vaultOverlay.classList.add('active');
  renderBoard();
  dom.modeBadge.className = 'mode-pill vault-pill';
  dom.modeBadge.textContent = 'LUNAR LANDING';
  await showCabinetOverlay({
    kicker: 'TRANQUILITY BASE TOUCHDOWN!', title: 'LUNAR LANDING HOLD & SPIN',
    amount: `${initCoords.length} / 20 PODS LOCKED`,
    sub: 'Saturn Thruster, Docking Module, Solar Array, Orbital Beacon & Lunar Monolith · Fill 20/20 for APOLLO GRAND!',
    btnText: 'BEGIN LANDING', autoMs: 2200, tierCls: 'tier-mega',
  });

  const cellH = Math.max(46, Math.round(getCellHeight() * 0.96));
  let guard = 0;
  while (lives > 0 && Object.keys(locked).length < totalCells && guard < 120) {
    guard++;
    const cntNow = Object.keys(locked).length;
    const isSusp = lives === 1 || cntNow >= 18;
    dom.modeInfo.textContent = isSusp
      ? `FINAL BURN! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to APOLLO GRAND!`
      : `Respins: ${lives}/${livesState.maxLives} · Lunar Pods & Apollo Specials...`;

    const cellTasks = [];
    const newlyLocked = new Set();
    const boostedSet = new Set();
    const specialEvents = [];
    let specialMsg = null;

    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 4; r++) {
        const k = `${c},${r}`;
        if (locked[k]) continue;
        const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
        if (!cellEl) continue;

        const didHit = csprngInt(1000) < hitPermille;
        let item = null;
        if (didHit) {
          if (csprngInt(1000) < specialPermille) {
            const sp = E.drawEraHoldSpecial('apollo', livesState.maxLives < 5);
            const res = E.resolveEraHoldSpecial('apollo', sp, c, r, 5, 4, locked, stake * (h.patronOrbMult || 1), h, livesState, jp, state.progMults);
            item = res.item;
            if (item.tier) hitTiers.add(item.tier);
            for (const tk of res.targets) boostedSet.add(tk);
            specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
            specialMsg = res.hudMsg;
          } else {
            const p = E.drawEraOrbPrize('apollo', hasMastery());
            if (p.tier) hitTiers.add(p.tier);
            item = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, role: 'POD', mod: null };
          }
          locked[k] = item;
          newlyLocked.add(k);
        }

        const fillerCnt = (isSusp ? 9 : 5) + c * 2;
        let trackHtml = '';
        if (didHit) {
          const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('apollo', item.specialId) : podSvg;
          trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
        } else {
          trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
        }
        for (let f = 0; f < fillerCnt; f++) {
          trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? podSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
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
      else sfx.reelStop(2, false);
    }
    renderBoard(newlyLocked, boostedSet);
    await animateHoldPostFx({ eraKey: 'apollo', locked, newlyLocked, boostedSet, cols: 5, rows: 4, hitTiers, specialEvents });
    let runSum = 0;
    for (const v of Object.values(locked)) runSum += v.val;
    dom.modeRight.textContent = `${Object.keys(locked).length}/20 · ${fmtNum(runSum)} Lc`;
    await sleep(scaleBonusMs(isSusp ? 340 : 210, 95));
  }

  let total = 0;
  for (const v of Object.values(locked)) total += v.val;
  const lockedCnt = Object.keys(locked).length;
  const isGrand = lockedCnt >= totalCells;
  if (isGrand) {
    const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
    total = total * 1.5 + (jp.GRAND.seed * superSeedBoost + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale('apollo') * stake;
    state.progMults.GRAND = 0;
    state.stats.grands++;
  } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
    total *= 1.35;
  }
  for (const t of hitTiers) state.progMults[t] = 0;

  state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
  advanceBounty('vaults', 1);
  recordPrestigeTierWin(total, { skipHistory: true });
  awardCredits(total, { popup: true, popupText: isGrand ? `APOLLO GRAND +${fmtNum(total)}!` : `LUNAR LANDING +${fmtNum(total)}!`, popupCls: 'big' });
  recordBigHit(isGrand ? 'jackpot' : 'bonus', isGrand ? 'Lunar Landing GRAND!' : `Lunar Landing (${Object.keys(locked).length}/20)`, total);
  animateWinCountUp(total, 720);
  sfx.win(2, 4); spawnCoinShower(isGrand ? 58 : 34); triggerCabinetShake();
  await showBonusTallyCard({
    kicker: isGrand ? '20 / 20 TRANQUILITY GRAND!' : 'LUNAR LANDING COMPLETE',
    title: isGrand ? 'APOLLO GRAND JACKPOT!' : `${Object.keys(locked).length} LUNAR PODS SECURED!`,
    amountVal: total, currency: 'Lc',
    sub: 'All Lunar Pods, Thruster boosts & Docking collections credited!',
    btnText: 'COLLECT', autoMs: 2500, tierCls: isGrand ? 'tier-jackpot' : 'tier-mega',
  });
  dom.vaultOverlay.classList.remove('active');
  checkAutoSmartStop('onBonus', `Lunar Landing completed (+${fmtNum(total)} Lc)!`);
  uiHooks.updateHud();
  return total;
}

async function runApolloOrbitalFreeSpins(stake, bonusSpins = 0, seedSplits = null, startMult = 1, title = 'APOLLO ORBITAL FREE SPINS') {
  const h = eraHelpers();
  await playApolloCabinetFx('orbital');

  if (state.fastBonusOn) {
    const res = E.simApolloOrbitalFsFast(LIVE_FS_STRIPS, h, stake, state.progMults, bonusSpins, seedSplits, startMult);
    state.stats.vesselPops = (state.stats.vesselPops || 0) + 1;
    state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', `${title} (${res.missionMult}× Mult)`, res.total);
    awardCredits(res.total, { popup: true, popupText: `ORBITAL FS +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Apollo Orbital FS won +${fmtNum(res.total)} Lc!`);
    checkAutoSmartStop('onBonus', `Apollo Orbital FS completed (+${fmtNum(res.total)} Lc)!`);
    uiHooks.updateHud();
    return res.total;
  }

  let spinsLeft = h.baseFsSpins + bonusSpins;
  let totalSpins = spinsLeft;
  let lockedSplits = seedSplits ? { ...seedSplits } : (h.volatility === 'extreme' ? { 1: 3, 3: 3 } : {});
  let missionMult = Math.max(h.volatility === 'extreme' ? 3 : 1, startMult);
  let totalBonusWin = 0;
  runtime.activeFeatureMask = BIT_B;
  uiHooks.updateVesselsUI();

  await showCabinetOverlay({
    kicker: 'TRANSLUNAR ORBIT ACHIEVED!', title,
    amount: `${spinsLeft} FREE SPINS`,
    sub: h.volatility === 'extreme' && !seedSplits
      ? `DEEP SPACE HUNT BOOST: Reels 2 & 4 start PRE-LOCKED at 3× Split Ways + ${missionMult}× persistent Mission Mult!`
      : `Split-Boosters STAY LOCKED on reels (up to 16,807+ Ways) & every Orbital Wild climbs your never-resetting Mission Mult (starts ${missionMult}×)!`,
    btnText: 'ENTER ORBIT', autoMs: 2200, tierCls: 'tier-mega',
  });

  dom.modeBadge.className = 'mode-pill fs-pill';
  dom.modeBadge.textContent = 'ORBITAL FS';
  showCascadeMultPill(missionMult, 'MISSION');

  let guard = 0;
  while (spinsLeft > 0 && guard < 120) {
    spinsLeft--; guard++;
    const lockedCnt = Object.keys(lockedSplits).length;
    dom.modeInfo.textContent = `Spin ${guard} of ${totalSpins} · ${lockedCnt}/5 Split Reels · Mission ${missionMult}× · Bonus: ${fmtNum(totalBonusWin)} Lc`;
    dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${missionMult}×`;

    const stops = sampleStops(LIVE_FS_STRIPS);
    const rawGrid = LIVE_FS_STRIPS.map((st, c) => {
      const L = st.length, s = stops[c];
      const colRows = 4 + ((lockedSplits[c] >= 2) ? (lockedSplits[c] - 1) : 0);
      const col = new Array(colRows);
      for (let r = 0; r < colRows; r++) col[r] = st[(s + r) % L];
      return col;
    });
    const orbPrizes = {};
    if (hasP1()) {
      for (let c = 0; c < 5; c++) for (let r = 0; r < rawGrid[c].length; r++) if (rawGrid[c][r] === 'LUNAR_POD') orbPrizes[`${c},${r}`] = E.drawEraOrbPrize('apollo', hasMastery());
    }
    await animateReelsToTarget(LIVE_FS_STRIPS, stops, rawGrid, orbPrizes, h.wildMult, stake, { lockedSplits });

    const prevLockedSplits = { ...lockedSplits };
    const ev = E.evaluateApolloGrid(rawGrid, h, h.bonusPayMult * 0.68 * missionMult, stake, { lockedSplits, isFs: true });
    lockedSplits = ev.lockedSplits;
    if (ev.orbitalWildCount > 0) {
      missionMult = Math.min(10, missionMult + 1);
      showCascadeMultPill(missionMult, 'MISSION');
    }
    await animateApolloReveal(ev, orbPrizes, h.wildMult, stake, lockedSplits, rawGrid, prevLockedSplits);
    runtime.currentGrid = ev.resolvedGrid.map((col, c) => {
      const flat = [];
      for (let r = 0; r < col.length; r++) {
        const cnt = ev.splitMap[`${c},${r}`]?.factor || 1;
        for (let cp = 0; cp < cnt; cp++) flat.push(col[r]);
      }
      return flat;
    });

    if (ev.totalWin > 0) {
      totalBonusWin += ev.totalWin;
      awardCredits(ev.totalWin, { popup: true, popupCls: ev.totalWin >= stake * 30 ? 'big' : '' });
      dom.winTickerMsg.textContent = `ORBITAL FS (${ev.totalWays.toLocaleString()} WAYS · ${missionMult}×): +${fmtNum(ev.totalWin)} Lc!`;
      sfx.win(ev.totalWin >= stake * 25 ? 1 : 0, Math.min(8, missionMult));
      await animateWinCountUp(ev.totalWin, 340);
    }
    if (ev.orbitCoords.length >= 3) {
      spinsLeft += 4; totalSpins += 4;
      sfx.telemetryBeep();
      showToast('ORBITAL RETRIGGER!', '+4 Extra Apollo Orbital Free Spins!');
    }
    if (hasP1() && ev.podCoords.length >= 6) {
      totalBonusWin += await runLunarLandingBonus(ev.podCoords, stake);
      dom.modeBadge.className = 'mode-pill fs-pill';
      dom.modeBadge.textContent = 'ORBITAL FS';
    }
    dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${missionMult}×`;
    await sleep(scaleBonusMs(240, 100));
  }

  for (let c = 0; c < 5; c++) if (dom.reelCols[c]) dom.reelCols[c].classList.remove('split-reel-locked');
  runtime.currentGrid = runtime.currentGrid.map((col) => col.slice(0, 4));
  hideCascadeMultPill();
  runtime.activeFeatureMask = 0;
  uiHooks.updateVesselsUI();
  state.stats.vesselPops = (state.stats.vesselPops || 0) + 1;
  state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
  advanceBounty('freeSpins', 1);
  recordPrestigeTierWin(totalBonusWin, { skipHistory: true });
  recordBigHit('bonus', `${title} (${missionMult}× Mission)`, totalBonusWin);
  sfx.win(2, 4); spawnCoinShower(42); triggerCabinetShake();
  await showCabinetOverlay({
    kicker: `ORBITAL MISSION COMPLETE · ${missionMult}× MULT`,
    title: 'APOLLO ORBITAL TOTAL!',
    amount: `+${fmtNum(totalBonusWin)} Lc`,
    sub: `${guard} Free Spins · ${Object.keys(lockedSplits).length}/5 Split Reels locked!`,
    btnText: 'COLLECT', autoMs: 2200, tierCls: 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Apollo Orbital FS completed (+${fmtNum(totalBonusWin)} Lc)!`);
  uiHooks.updateHud();
  return totalBonusWin;
}

async function runRocketAscentBonus(stake) {
  const h = eraHelpers();
  const jp = E.APOLLO_JACKPOTS;
  await playApolloCabinetFx('ascent');

  if (state.fastBonusOn) {
    const res = E.simRocketAscentFast(LIVE_FS_STRIPS, h, stake, state.progMults);
    if (res.tier !== 'SUPER_FS' && jp[res.tier]) state.progMults[res.tier] = 0;
    state.runFeats.ascents = (state.runFeats.ascents || 0) + 1;
    advanceBounty('ascents', 1);
    recordBigHit('bonus', `Rocket Ascent · ${res.tier} (${res.ringMult}×)`, res.total);
    awardCredits(res.total, { popup: true, popupText: `ASCENT +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    sfx.win(2, 3);
    checkAutoSmartStop('onBonus', `3-Stage Rocket Ascent completed (+${fmtNum(res.total)} Lc)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const ringMult = E.rollBonusRingMult();
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  const baseStages = [24, 50, 96];
  const clearOdds = [76, 64, 48];
  const stageNames = ['STAGE I · LIFTOFF', 'STAGE II · STRATOSPHERE', 'STAGE III · LUNAR ORBIT'];
  const alts = ['68 KM', '185 KM', '384,400 KM'];
  let stageMult = 0, cleared = 0;

  await showBonusCurtain('SATURN V COUNTDOWN · PRESTIGE III', '3-STAGE ROCKET ASCENT', 'apollo');
  ensureMobilePlayForBonus('interactive', 'ROCKET ASCENT READY');
  runtime.overlayAllowBackdrop = false;
  dom.overlayCard.className = 'overlay-card tier-mega';
  dom.ovKicker.textContent = 'SATURN V COUNTDOWN: T-MINUS ZERO!';
  dom.ovTitle.textContent = '3-STAGE ROCKET ASCENT';
  dom.ovAmount.style.display = 'none';
  dom.ovSub.textContent = 'Command Saturn V thrust vectors across Liftoff → Stratosphere → Lunar Orbit for Cosmic Jackpots or Super Orbital FS!';
  dom.ovBtn.style.display = 'none';
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

  dom.ovCustomArea.innerHTML = `
    <div class="stage-svg-box stage-apollo">
      <svg viewBox="0 0 360 120" class="stage-scene-svg">
        <rect x="0" y="0" width="360" height="120" fill="#060d1c"/>
        <circle cx="310" cy="30" r="18" fill="#cbd5e1" stroke="#ffe484" stroke-width="1.5"/>
        <circle cx="304" cy="26" r="4" fill="#94a3b8"/><circle cx="316" cy="34" r="3" fill="#94a3b8"/>
        <circle cx="48" cy="22" r="1.4" fill="#fff"/><circle cx="135" cy="18" r="1.5" fill="#9ef0ff"/><circle cx="218" cy="28" r="1.2" fill="#fff"/>
        <path d="M 38 96 Q 175 80 302 36" fill="none" stroke="rgba(120,232,255,0.28)" stroke-width="1.6" stroke-dasharray="5 5"/>
        <g id="ascentRocket" class="svg-racer-node" transform="translate(46, 94) rotate(56)">
          <polygon points="0,-16 6,-4 6,12 -6,12 -6,-4" fill="#f1f5f9" stroke="#38bdf8" stroke-width="1.2"/>
          <polygon points="-6,6 -11,14 -6,12" fill="#ef4444"/><polygon points="6,6 11,14 6,12" fill="#ef4444"/>
          <polygon id="ascentFlame" points="-4,12 4,12 0,28" fill="#ffb703" opacity="0.9"/>
        </g>
        <text id="ascentAlt" x="14" y="18" fill="#82ffbe" font-size="9.5" font-weight="800" font-family="monospace">ALT: 0 KM</text>
      </svg>
      <div class="joust-rounds-strip" style="margin-top:4px;">
        <div id="ascentS0" class="joust-rd-pill">STAGE I</div>
        <div id="ascentS1" class="joust-rd-pill">STAGE II</div>
        <div id="ascentS2" class="joust-rd-pill">STAGE III</div>
      </div>
    </div>
    <div id="ascentRingPill" class="ring-mult-pill locked">THRUST RING: ${ringMult}× LOCKED!</div>
    <div id="ascentTacticRow" class="tactic-choice-row">
      <button class="tactic-btn" data-t="nom" type="button"><strong>NOMINAL BURN</strong><span>+14% Clear · 1.0×</span></button>
      <button class="tactic-btn" data-t="over" type="button"><strong>OVERTHRUST</strong><span>Balanced · 1.45× Boost</span></button>
      <button class="tactic-btn" data-t="maxq" type="button"><strong>MAX-Q SLINGSHOT</strong><span>Risky · 1.9× Telemetry</span></button>
    </div>
    <div id="ascentAutoHint" class="auto-pick-hint"></div>`;

  const tacticBtns = Array.from(dom.ovCustomArea.querySelectorAll('.tactic-btn'));
  const hintEl = $('ascentAutoHint');
  const rocketNode = $('ascentRocket'), altEl = $('ascentAlt');
  const coords = [[124, 78, 62], [212, 58, 68], [286, 38, 72]];

  for (let s = 0; s < 3; s++) {
    dom.ovSub.textContent = `${stageNames[s]} — Issue Houston Flight Vector!`;
    tacticBtns.forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
    const choice = await waitForInteractiveChoice(
      tacticBtns.map((el) => ({ el, value: el.dataset.t })),
      { defaultIndex: 1, hintEl, countdownMs: 1100 }
    );
    tacticBtns.forEach((b) => { b.disabled = true; if (b.dataset.t === choice) b.classList.add('picked'); });

    const oddsDelta = choice === 'nom' ? 14 : choice === 'maxq' ? -6 : 4;
    const multScale = choice === 'maxq' ? 1.90 : choice === 'over' ? 1.45 : 1.0;
    const gain = Math.round(baseStages[s] * multScale);
    stageMult += gain;
    const ok = csprngInt(100) < Math.min(94, Math.max(28, clearOdds[s] + oddsDelta));
    if (ok) cleared++;

    const [rx, ry, rot] = coords[s];
    if (rocketNode) rocketNode.setAttribute('transform', `translate(${rx}, ${ry}) rotate(${rot})`);
    if (altEl) altEl.textContent = `ALT: ${alts[s]}`;
    const pill = $(`ascentS${s}`);
    if (pill) {
      pill.className = `joust-rd-pill ${ok ? 'won' : 'lost'}`;
      pill.textContent = ok ? `STG ${s + 1} GO +${gain}×` : `STG ${s + 1} +${gain}×`;
    }
    sfx.rocketRumble();
    await sleep(scaleBonusMs(560, 200));
  }

  const ascentCash = stageMult * h.bonusPayMult * ps * ringMult * stake;
  const superFs = cleared === 3 && csprngInt(100) < 25;
  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';

  state.runFeats.ascents = (state.runFeats.ascents || 0) + 1;
  advanceBounty('ascents', 1);

  if (superFs) {
    awardCredits(ascentCash, { popup: true });
    const fsWon = await runApolloOrbitalFreeSpins(stake, ringMult, { 1: 3, 3: 3 }, 3, 'SUPER APOLLO ORBITAL FS (2× 3× SPLITS · 3× START)');
    const tot = ascentCash + fsWon;
    recordBigHit('bonus', `Rocket Ascent → Super Orbital FS`, tot);
    checkAutoSmartStop('onBonus', `Rocket Ascent + Super Orbital FS (+${fmtNum(tot)} Lc)!`);
    return tot;
  }

  const tier = cleared === 3 ? (csprngInt(100) < 12 ? 'GRAND' : 'MAJOR') : cleared === 2 ? (csprngInt(100) < 46 ? 'MAJOR' : 'MINOR') : cleared === 1 ? 'MINOR' : 'MINI';
  const jpWin = (jp[tier].seed + (state.progMults[tier] || 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
  state.progMults[tier] = 0;
  const total = ascentCash + jpWin;
  awardCredits(total, { popup: true, popupText: `ASCENT ${tier} +${fmtNum(total)}!`, popupCls: 'big' });
  recordBigHit('bonus', `Rocket Ascent · ${tier} (${ringMult}×)`, total);
  animateWinCountUp(total, 640);
  sfx.win(2, 4);
  await showBonusTallyCard({
    kicker: `${cleared}/3 STAGES NOMINAL · ${ringMult}× THRUST RING`,
    title: `${tier} MISSION JACKPOT!`,
    amountVal: total, currency: 'Lc',
    sub: `Saturn V Telemetry (+${stageMult}×) & ${tier} Cosmic Jackpot secured!`,
    tierCls: tier === 'GRAND' || tier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `3-Stage Rocket Ascent completed (+${fmtNum(total)} Lc)!`);
  uiHooks.updateHud();
  return total;
}

async function runEagleDescentBonus(stake) {
  const h = eraHelpers();
  const jp = E.APOLLO_JACKPOTS;
  await playApolloCabinetFx('descent');

  if (state.fastBonusOn) {
    const res = E.simEagleDescentFast(h, stake, state.progMults);
    state.progMults[res.chestTier] = 0;
    state.runFeats.descents = (state.runFeats.descents || 0) + 1;
    recordBigHit('bonus', `Eagle Descent + ${res.chestTier}`, res.total);
    awardCredits(res.total, { popup: true, popupText: `EAGLE LANDED +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    sfx.win(2, 3);
    checkAutoSmartStop('onBonus', `Eagle Lunar Descent completed (+${fmtNum(res.total)} Lc)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const ps = (h.payShare || 1) * (h.p4Scale || 1);
  let total = 0, burnMultSum = 0, perfectBurns = 0;
  let wonTier = 'MINOR';
  const alts = ['50,000 FT', '12,000 FT', '400 FT', '0 FT · CONTACT LIGHT'];
  const phaseNames = ['RETRO-BURN', 'HOVER ALIGN', 'FINAL TOUCHDOWN'];
  const landerYs = [22, 46, 72, 92];

  await showBonusCurtain('SEA OF TRANQUILITY · PRESTIGE IV', 'EAGLE LUNAR LANDING', 'apollo');
  ensureMobilePlayForBonus('interactive', 'EAGLE LANDING READY');
  runtime.overlayAllowBackdrop = false;
  dom.overlayCard.className = 'overlay-card tier-reveal';
  dom.ovBtn.style.display = 'none';
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

  dom.ovCustomArea.innerHTML = `
    <div class="stage-svg-box stage-apollo">
      <svg viewBox="0 0 360 124" class="stage-scene-svg">
        <rect x="0" y="0" width="360" height="124" fill="#050b17"/>
        <circle cx="42" cy="18" r="1.4" fill="#fff"/><circle cx="110" cy="24" r="1.3" fill="#8cf8ff"/><circle cx="268" cy="16" r="1.6" fill="#fff"/><circle cx="320" cy="30" r="1.2" fill="#ffe484"/>
        <path d="M0,104 Q90,94 180,104 Q270,112 360,100 L360,124 L0,124 Z" fill="#475569" stroke="#94a3b8" stroke-width="1.4"/>
        <ellipse cx="180" cy="108" rx="34" ry="5" fill="#1e293b" stroke="#5cf5a4" stroke-width="1.5" stroke-dasharray="4 3"/>
        <g id="eagleDust" opacity="0" transform="translate(180, 106)">
          <ellipse cx="-24" cy="0" rx="16" ry="5" fill="#cbd5e1" opacity="0.65"/>
          <ellipse cx="24" cy="0" rx="16" ry="5" fill="#cbd5e1" opacity="0.65"/>
        </g>
        <g id="eagleLanderNode" class="svg-racer-node" transform="translate(180, 22)">
          <polygon id="eaglePlume" points="-5,12 5,12 0,28" fill="#ffb703" opacity="0"/>
          <line x1="-12" y1="8" x2="-18" y2="17" stroke="#e2e8f0" stroke-width="1.8"/>
          <line x1="12" y1="8" x2="18" y2="17" stroke="#e2e8f0" stroke-width="1.8"/>
          <rect x="-12" y="1" width="24" height="9" rx="2" fill="#eab308" stroke="#fff3b0" stroke-width="1.3"/>
          <polygon points="-9,1 -6,-10 6,-10 9,1" fill="#e2e8f0" stroke="#38bdf8" stroke-width="1.2"/>
        </g>
        <text id="eagleAltTxt" x="12" y="16" fill="#82ffbe" font-size="9" font-weight="800" font-family="monospace">ALT: 50,000 FT</text>
      </svg>
    </div>
    <div class="thrust-gauge-wrap">
      <div class="thrust-gauge-bar">
        <div class="thrust-zone-yellow"></div>
        <div class="thrust-zone-green"></div>
        <div id="eagleNeedle" class="thrust-needle" style="left:10%;"></div>
      </div>
      <div id="eagleGaugeStatus" class="thrust-gauge-lbl">TAP BURN IN THE GREEN ZONE FOR PERFECT THRUST (×1.65)!</div>
    </div>
    <button id="btnEagleBurn" class="overlay-cta" type="button">🔥 FIRE THRUSTERS — RETRO-BURN</button>
    <div id="eagleAutoHint" class="auto-pick-hint"></div>`;

  const landerEl = $('eagleLanderNode'), plumeEl = $('eaglePlume'), dustEl = $('eagleDust');
  const altEl = $('eagleAltTxt'), needleEl = $('eagleNeedle'), statusEl = $('eagleGaugeStatus');
  const burnBtn = $('btnEagleBurn'), hintEl = $('eagleAutoHint');

  for (let burn = 0; burn < 3; burn++) {
    dom.ovKicker.textContent = `EAGLE LUNAR DESCENT · BURN ${burn + 1} / 3`;
    dom.ovTitle.textContent = `${phaseNames[burn]}!`;
    dom.ovAmount.style.display = 'block';
    dom.ovAmount.textContent = total > 0 ? `+${fmtNum(total)} Lc` : 'ALIGN THRUST IN GREEN ZONE';
    dom.ovSub.textContent = 'Tap FIRE THRUSTERS when the glowing needle crosses the emerald Green Zone for a Perfect Landing Bonus!';
    if (burnBtn) { burnBtn.disabled = false; burnBtn.textContent = `🔥 FIRE THRUSTERS — ${phaseNames[burn]}`; }

    let needlePos = 10;
    const sweepSpeed = (1.35 + burn * 0.35) * Math.min(1.4, getBonusSpeed());
    let sweepRaf = 0;
    const tStart = performance.now();
    const runSweep = (now) => {
      const elapsed = (now - tStart) / 1000;
      needlePos = 50 + Math.sin(elapsed * sweepSpeed * Math.PI) * 44;
      if (needleEl) needleEl.style.left = `${needlePos.toFixed(1)}%`;
      sweepRaf = requestAnimationFrame(runSweep);
    };
    sweepRaf = requestAnimationFrame(runSweep);

    let wasAutoPicked = false;
    try {
      await waitForInteractiveChoice([burnBtn], { defaultIndex: 0, hintEl, countdownMs: 1100, onAutoPick: () => { wasAutoPicked = true; } });
    } finally {
      cancelAnimationFrame(sweepRaf);
    }

    if (burnBtn) burnBtn.disabled = true;
    // Only auto-align when Auto-Watch fired; manual clicks always use your real needle timing!
    const effPos = wasAutoPicked ? (44 + csprngInt(13)) : needlePos;
    if (needleEl) needleEl.style.left = `${effPos.toFixed(1)}%`;
    const dist = Math.abs(effPos - 50);
    const isPerfect = dist <= 11;
    const isNominal = !isPerfect && dist <= 24;
    const zoneMult = isPerfect ? 1.65 : isNominal ? 1.25 : 1.0;
    if (isPerfect) perfectBurns++;
    const baseRoll = 40 + csprngInt(62);
    const multHit = Math.round(baseRoll * zoneMult);
    burnMultSum += multHit;
    const burnWin = multHit * h.bonusPayMult * ps * stake;
    total += burnWin;

    sfx.thrusterBurst(); sfx.telemetryBeep(); triggerCabinetShake();
    if (plumeEl) plumeEl.setAttribute('opacity', '1');
    if (landerEl) landerEl.setAttribute('transform', `translate(180, ${landerYs[burn + 1]})`);
    if (altEl) altEl.textContent = `ALT: ${alts[burn + 1]}`;
    if (burn === 2 && dustEl) dustEl.setAttribute('opacity', '0.9');
    if (statusEl) statusEl.textContent = isPerfect ? `★ PERFECT BURN! +${multHit}× (+${fmtNum(burnWin)} Lc)` : isNominal ? `NOMINAL BURN! +${multHit}× (+${fmtNum(burnWin)} Lc)` : `HARD BURN +${multHit}× (+${fmtNum(burnWin)} Lc)`;
    dom.ovAmount.textContent = `+${fmtNum(total)} Lc`;
    await sleep(scaleBonusMs(620, 220));
    if (plumeEl) plumeEl.setAttribute('opacity', '0');
  }

  const rPad = csprngInt(100) + perfectBurns * 7;
  wonTier = rPad < 18 ? 'MINI' : rPad < 60 ? 'MINOR' : rPad < 90 ? 'MAJOR' : 'GRAND';
  const jpWin = (jp[wonTier].seed + (state.progMults[wonTier] || 0)) * h.jackpotMult * 2.2 * stake;
  state.progMults[wonTier] = 0;
  total += jpWin;
  sfx.telemetryBeep(); sfx.win(2, 5); triggerCabinetShake();

  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';

  state.runFeats.descents = (state.runFeats.descents || 0) + 1;
  awardCredits(total, { popup: true, popupText: `EAGLE ${wonTier} +${fmtNum(total)}!`, popupCls: 'big' });
  recordBigHit('bonus', `Eagle Descent + ${wonTier}`, total);
  animateWinCountUp(total, 650);
  await showBonusTallyCard({
    kicker: `THE EAGLE HAS LANDED · ${perfectBurns}/3 PERFECT BURNS`,
    title: `${wonTier} TRANQUILITY JACKPOT!`,
    amountVal: total, currency: 'Lc',
    sub: `Descent Telemetry (+${burnMultSum}×) + 2.2× ${wonTier} Jackpot credited!`,
    tierCls: wonTier === 'GRAND' || wonTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Eagle Lunar Descent completed (+${fmtNum(total)} Lc)!`);
  uiHooks.updateHud();
  return total;
}


export {
  playApolloCabinetFx,
  runApolloOrbitalFreeSpins,
  runEagleDescentBonus,
  runLunarLandingBonus,
  runRocketAscentBonus,
};
