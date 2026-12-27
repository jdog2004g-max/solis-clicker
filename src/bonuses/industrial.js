import { animateVaultTasks } from './egypt.js';
import { sfx, triggerHaptic } from '../core/audio.js';
import { $, dom, runtime } from '../core/dom.js';
import { LIVE_FS_STRIPS, eraHelpers, eraId, getBonusSpeed, getEffectiveHoldHitPermille, getMotorMult, hasMastery, hasP1, scaleBonusMs } from '../core/economy.js';
import { fmtNum, rootState, state } from '../core/state.js';
import { advanceBounty, animateWinCountUp, awardCredits, getCellHeight, showToast, sleep, spawnCoinShower, triggerCabinetShake } from '../engine/fx-bounties.js';
import { animateHoldPostFx, checkAutoSmartStop, ensureMobilePlayForBonus, recordBigHit, recordPrestigeTierWin, resetBaseModeHeader, showBonusCurtain, showBonusTallyCard, showCabinetOverlay, waitForInteractiveChoice } from '../engine/overlays.js';
import { animateIndustrialGearReveal, animateIndustrialTumbleStep, animateReelsToTarget, getOrbCreditValue, hideCascadeMultPill, renderStaticGrid, sampleStops, showCascadeMultPill, spawnGridWinPopup } from '../engine/reels.js';
import { SolisEras as E } from '../eras/index.js';
import { BIT_B, csprngInt } from '../math/index.js';
import { uiHooks } from '../core/hooks.js';

/* =========================================================================
   9F. INDUSTRIAL AGE TRIGGERS & BONUSES: IRON FOUNDRY, STEAMWORKS FS, RAIL RACE, VAULT HEIST
   ========================================================================= */
async function playIndustrialCabinetFx(kind) {
  if (document.hidden || !dom.cabinetEventFx) return;
  ensureMobilePlayForBonus();
  const durMs = scaleBonusMs(state.fastBonusOn ? 460 : (rootState.lowFx ? 440 : 980), 300);
  const durSec = (durMs / 1000).toFixed(2);
  dom.cabinetEventFx.style.setProperty('--fx-dur', `${durSec}s`);
  let inner = '';
  if (kind === 'foundry') {
    let embers = '';
    for (let i = 0; i < (rootState.lowFx ? 8 : 18); i++) {
      const l = 6 + ((i * 19) % 88), sz = 5 + (i % 4) * 2.5, d = (i * 0.03).toFixed(2);
      embers += `<div class="rome-ember" style="left:${l}%;width:${sz}px;height:${sz}px;--e-delay:${d}s;--e-drift:${(i % 2 === 0 ? 1 : -1) * 18}px;"></div>`;
    }
    inner = `<div class="ind-foundry-backdrop"></div>${embers}`;
    sfx.dragonRoar();
  } else if (kind === 'steamworks') {
    let puffs = '';
    for (let i = 0; i < (rootState.lowFx ? 6 : 12); i++) {
      const l = 8 + ((i * 17) % 84), sz = 36 + (i % 4) * 18, d = (i * 0.04).toFixed(2);
      puffs += `<div class="steam-puff" style="left:${l}%;width:${sz}px;height:${sz}px;--s-delay:${d}s;"></div>`;
    }
    inner = `<div class="ind-steam-backdrop"></div>${puffs}`;
    sfx.vesselPop();
  } else if (kind === 'rail') {
    let streaks = '';
    for (let i = 0; i < 10; i++) {
      const t = 12 + i * 8, w = 28 + (i % 3) * 14, d = (i * 0.04).toFixed(2);
      streaks += `<div class="speed-streak" style="top:${t}%;width:${w}%;--s-delay:${d}s;"></div>`;
    }
    inner = `<div class="chariot-backdrop"></div>${streaks}`;
    sfx.win(1, 3);
  } else {
    inner = `<div class="ind-foundry-backdrop"></div><div class="bifrost-ring" style="--ring-d:0.06s;"></div><div class="bifrost-ring" style="--ring-d:0.18s;"></div>`;
    sfx.vesselPop();
  }
  dom.cabinetEventFx.innerHTML = inner;
  dom.cabinetEventFx.classList.add('fx-active');
  triggerCabinetShake();
  await sleep(durMs);
  dom.cabinetEventFx.classList.remove('fx-active');
  dom.cabinetEventFx.innerHTML = '';
}

async function runIronFoundryBonus(initCoords, stake) {
  const h = eraHelpers();
  const jp = E.IND_JACKPOTS;
  const totalCells = 30; // 6×5 Iron Foundry!

  await playIndustrialCabinetFx('foundry');

  if (state.fastBonusOn) {
    const res = E.simIronFoundryFast(initCoords.length, h, stake, state.progMults);
    for (const tier of res.hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    if (res.hitGrand) state.stats.grands++;
    advanceBounty('vaults', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', res.hitGrand ? 'Iron Foundry 30/30 GRAND' : 'Iron Foundry Hold & Spin', res.total);
    awardCredits(res.total, { popup: true, popupText: `IRON FOUNDRY +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Iron Foundry won +${fmtNum(res.total)} Bn!`);
    checkAutoSmartStop('onBonus', `Iron Foundry completed (+${fmtNum(res.total)} Bn)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const locked = {};
  const hitTiers = new Set();
  for (const pt of initCoords) {
    const p = E.drawEraOrbPrize('industrial', hasMastery());
    if (p.tier) hitTiers.add(p.tier);
    locked[`${pt.col},${pt.row}`] = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, role: 'BULLION', mod: null };
  }

  const livesState = { maxLives: h.holdStartLives };
  let lives = livesState.maxLives;
  const hitPermille = getEffectiveHoldHitPermille(h);
  const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
  const bulSvg = E.getEraSymbolSVG('industrial', 'BULLION');

  await showCabinetOverlay({
    kicker: '6+ GOLD BULLION LANDED', title: 'IRON FOUNDRY HOLD & SPIN',
    amount: `${Object.keys(locked).length} / 30 LOCKED`,
    sub: `${livesState.maxLives} Respins — Hydraulic Piston, Molten Crucible, Steam Dynamo & Brass Safe! Fill 30/30 for GRAND!`,
    btnText: 'FIRE THE FOUNDRY', autoMs: 2200, tierCls: 'tier-mega',
  });

  dom.modeBadge.textContent = 'IRON FOUNDRY';
  dom.modeInfo.textContent = `Respins: ${lives}/${livesState.maxLives} · Foundry Special Orbs active!`;
  dom.modeRight.textContent = `${Object.keys(locked).length} / 30 BARS`;
  dom.vaultOverlay.classList.add('active');

  const renderBoard = (justLocked = null, boostedSet = null) => {
    let html = '';
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) {
        const k = `${c},${r}`, item = locked[k];
        if (item) {
          const spCls = item.specialId ? ' era-special-orb' : '';
          const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
          const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
          const jl = justLocked && justLocked.has(k) ? ' just-locked' : '';
          const bf = boostedSet && boostedSet.has(k) ? ' foundry-boosted' : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('industrial', item.specialId) : bulSvg;
          const lbl = item.tier || fmtNum(item.val, 0);
          html += `<div class="vault-cell locked${spCls}${jl}${bf}" data-vcell="${k}"${accent}>${art}<span class="orb-label-badge${tc}">${lbl}</span></div>`;
        } else {
          html += `<div class="vault-cell" data-vcell="${k}"><div class="vault-blank-glyph"></div></div>`;
        }
      }
    }
    dom.vaultOverlay.innerHTML = html;
  };

  renderBoard();
  await sleep(300);
  const cellH = getCellHeight();

  while (lives > 0 && Object.keys(locked).length < totalCells) {
    const cntNow = Object.keys(locked).length;
    const isSusp = lives === 1 || cntNow >= 27;
    dom.modeInfo.textContent = isSusp
      ? `FINAL STEAM! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to IRONWORKS GRAND!`
      : `Respins: ${lives}/${livesState.maxLives} · Bullion & Foundry Specials spinning...`;

    const cellTasks = [];
    const newlyLocked = new Set();
    const boostedSet = new Set();
    const specialEvents = [];
    let specialMsg = null;

    for (let c = 0; c < 6; c++) {
      for (let r = 0; r < 5; r++) {
        const k = `${c},${r}`;
        if (locked[k]) continue;
        const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
        if (!cellEl) continue;

        const didHit = csprngInt(1000) < hitPermille;
        let item = null;
        if (didHit) {
          if (csprngInt(1000) < specialPermille) {
            const sp = E.drawEraHoldSpecial('industrial', livesState.maxLives < 5);
            const res = E.resolveEraHoldSpecial('industrial', sp, c, r, 6, 5, locked, stake * (h.patronOrbMult || 1), h, livesState, jp, state.progMults);
            item = res.item;
            if (item.tier) hitTiers.add(item.tier);
            for (const tk of res.targets) boostedSet.add(tk);
            specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
            specialMsg = res.hudMsg;
          } else {
            const p = E.drawEraOrbPrize('industrial', hasMastery());
            if (p.tier) hitTiers.add(p.tier);
            item = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, role: 'BULLION', mod: null };
          }
          locked[k] = item;
          newlyLocked.add(k);
        }

        const fillerCnt = (isSusp ? 8 : 4) + c;
        let trackHtml = '';
        if (didHit) {
          const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('industrial', item.specialId) : bulSvg;
          trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
        } else {
          trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
        }
        for (let f = 0; f < fillerCnt; f++) {
          trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? bulSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
        }
        cellEl.classList.toggle('vault-suspense', isSusp);
        cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
        const trackEl = cellEl.firstElementChild;
        const startY = -fillerCnt * cellH;
        trackEl.style.transform = `translateY(${Math.round(startY)}px)`;
        const durMs = ((isSusp ? 680 : 420) + c * 75 + r * 24) / (getMotorMult() * getBonusSpeed());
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
    await animateHoldPostFx({ eraKey: 'industrial', locked, newlyLocked, boostedSet, cols: 6, rows: 5, hitTiers, specialEvents });
    dom.modeRight.textContent = `${Object.keys(locked).length} / 30 BARS`;
    await sleep(Math.round(330 / (getMotorMult() * getBonusSpeed())));
  }

  let total = Object.values(locked).reduce((a, x) => a + x.val, 0);
  const lockedCnt = Object.keys(locked).length;
  const hitGrand = lockedCnt >= totalCells;
  if (hitGrand) {
    const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
    total = total * 1.5 + (jp.GRAND.seed * superSeedBoost + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale(eraId()) * stake;
    hitTiers.add('GRAND');
    showToast('30/30 IRONWORKS GRAND JACKPOT!', `1.5× Full Board + GRAND! Won +${fmtNum(total)} Bn!`);
  } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
    total *= 1.35;
  }
  for (const tier of hitTiers) state.progMults[tier] = 0;
  state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
  if (hitGrand) state.stats.grands++;
  advanceBounty('vaults', 1);

  const hit = recordPrestigeTierWin(total, { skipHistory: true });
  recordBigHit('bonus', hitGrand ? 'Iron Foundry 30/30 GRAND' : 'Iron Foundry Hold & Spin', total);
  awardCredits(total, { popup: true, popupText: `IRON FOUNDRY +${fmtNum(total)}!`, popupCls: 'big' });
  animateWinCountUp(total, 680);
  sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : 38);

  await showBonusTallyCard({
    kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'IRON FOUNDRY COMPLETE',
    title: `${lockedCnt} GOLD BULLION FORGED`,
    amountVal: total, currency: 'Bn', sub: 'Molten Gold Bullion added to your Grand Ironworks!',
    btnText: 'COLLECT', autoMs: 2500, tierCls: hitGrand || hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
  });
  dom.vaultOverlay.classList.remove('active');
  checkAutoSmartStop('onBonus', `Iron Foundry completed (+${fmtNum(total)} Bn)!`);
  uiHooks.updateHud();
  return total;
}

async function runSteamworksFreeSpins(stake, bonusSpins = 0, startMult = 3, title = 'GRAND STEAMWORKS FREE SPINS') {
  const h = eraHelpers();
  await playIndustrialCabinetFx('steamworks');

  if (state.fastBonusOn) {
    const res = E.simSteamworksFsFast(LIVE_FS_STRIPS, h, stake, state.progMults, bonusSpins, startMult);
    state.stats.vesselPops = (state.stats.vesselPops || 0) + 1;
    state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', `${title} (${res.endFactoryMult}× Factory)`, res.total);
    awardCredits(res.total, { popup: true, popupText: `STEAMWORKS FS +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Steamworks FS won +${fmtNum(res.total)} Bn!`);
    checkAutoSmartStop('onBonus', `Steamworks FS completed (+${fmtNum(res.total)} Bn)!`);
    uiHooks.updateHud();
    return res.total;
  }

  let spinsLeft = h.baseFsSpins + bonusSpins;
  let totalSpins = spinsLeft;
  let factoryMult = Math.max(h.volatility === 'extreme' ? 5 : 3, startMult);
  let totalBonusWin = 0;
  runtime.activeFeatureMask = BIT_B;
  uiHooks.updateVesselsUI();

  await showCabinetOverlay({
    kicker: 'STEAMWORKS BOILER IGNITED!', title,
    amount: `${spinsLeft} FREE SPINS`,
    sub: h.volatility === 'extreme'
      ? `GRAND FOUNDRY BOOST: Starts at ${factoryMult}× Total Factory Multiplier! Every Brass Gear on a winning tumble adds PERMANENTLY!`
      : `Starts at ${factoryMult}× Factory Mult — every Brass Gear (2×–50×) on a winning tumble adds PERMANENTLY without resetting!`,
    btnText: 'START STEAMWORKS', autoMs: 2200, tierCls: 'tier-mega',
  });

  dom.modeBadge.className = 'mode-pill fs-pill';
  dom.modeBadge.textContent = 'STEAMWORKS FS';
  showCascadeMultPill(factoryMult, 'FACTORY');

  let guard = 0;
  while (spinsLeft > 0 && guard < 120) {
    spinsLeft--; guard++;
    dom.modeInfo.textContent = `Spin ${guard} of ${totalSpins} · Total Factory Mult: ${factoryMult}× · Bonus: ${fmtNum(totalBonusWin)} Bn`;
    dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${factoryMult}×`;

    const stops = sampleStops(LIVE_FS_STRIPS);
    const res = E.resolveIndustrialTumbles(LIVE_FS_STRIPS, stops, h, factoryMult, stake, true, h.bonusPayMult * 7.8);
    const initGrid = res.steps.length ? res.steps[0].grid : res.finalGrid;
    const initGears = res.steps.length ? res.steps[0].gearValGrid : res.finalGearValGrid;
    const liveOrbs = {};
    if (hasP1()) {
      for (let c = 0; c < 6; c++) for (let r = 0; r < 5; r++) if (initGrid[c][r] === 'BULLION') liveOrbs[`${c},${r}`] = E.drawEraOrbPrize('industrial', hasMastery());
    }
    await animateReelsToTarget(LIVE_FS_STRIPS, stops, initGrid, liveOrbs, h.wildMult, stake);
    renderStaticGrid(initGrid, liveOrbs, h.wildMult, stake, { gearHideVal: true });

    for (let si = 0; si < res.steps.length; si++) {
      await animateIndustrialTumbleStep(res.steps[si], liveOrbs, h.wildMult, stake, factoryMult, si);
    }

    if (res.rawSpinWin > 0 && res.spinGearSum > 0) {
      await animateIndustrialGearReveal(res.finalGrid, res.finalGearValGrid, res.gearCoords, liveOrbs, h.wildMult, stake);
      const litSet = new Set(res.gearCoords.map((pt) => `${pt.col},${pt.row}`));
      renderStaticGrid(res.finalGrid, liveOrbs, h.wildMult, stake, { gearValGrid: res.finalGearValGrid, gearLitSet: litSet });
      factoryMult = res.endPersistMult;
      showCascadeMultPill(factoryMult, 'FACTORY');
      sfx.win(1, Math.min(8, Math.floor(factoryMult / 4) + 2));
      spawnGridWinPopup(res.gearCoords, `+${res.spinGearSum}× → FACTORY ${factoryMult}×!`);
      await sleep(scaleBonusMs(420, 180));
    } else {
      factoryMult = res.endPersistMult;
    }

    runtime.currentGrid = res.finalGrid.map((col) => [...col]);
    if (res.totalWin > 0) {
      totalBonusWin += res.totalWin;
      awardCredits(res.totalWin, { popup: res.totalWin >= stake * 15, popupCls: 'big' });
      dom.winTickerMsg.textContent = `STEAMWORKS SPIN ${guard} OF ${totalSpins}: +${fmtNum(res.totalWin)} Bn (${res.cascadeCount} tumble${res.cascadeCount > 1 ? 's' : ''} × ${res.appliedGearMult}× Factory)!`;
      await animateWinCountUp(res.totalWin, 360);
    }
    if (res.boilerCoords.length >= 3) {
      spinsLeft += 4; totalSpins += 4;
      sfx.vesselPop();
      showToast('STEAMWORKS RETRIGGER!', '+4 Extra Grand Steamworks Free Spins!');
    }
    if (hasP1() && res.bullionCoords.length >= 6) {
      totalBonusWin += await runIronFoundryBonus(res.bullionCoords, stake);
      dom.modeBadge.className = 'mode-pill fs-pill';
      dom.modeBadge.textContent = 'STEAMWORKS FS';
    }
    dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${factoryMult}×`;
    await sleep(Math.round(240 / getBonusSpeed()));
  }

  runtime.activeFeatureMask = 0;
  hideCascadeMultPill();
  uiHooks.updateVesselsUI();
  resetBaseModeHeader();
  state.stats.vesselPops = (state.stats.vesselPops || 0) + 1;
  state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
  advanceBounty('freeSpins', 1);
  const hit = recordPrestigeTierWin(totalBonusWin, { skipHistory: true });
  recordBigHit('bonus', `${title} (${factoryMult}× Factory)`, totalBonusWin);
  sfx.win(2, 4); spawnCoinShower(42);
  await showCabinetOverlay({
    kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'STEAMWORKS FREE SPINS COMPLETE',
    title: `FINAL FACTORY MULT: ${factoryMult}×`,
    amount: `+${fmtNum(totalBonusWin)} Bn`, sub: `Total Bullion forged across ${guard} Steamworks Spins!`,
    btnText: 'COLLECT', autoMs: 2400, tierCls: hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Steamworks FS completed (+${fmtNum(totalBonusWin)} Bn)!`);
  uiHooks.updateHud();
  return totalBonusWin;
}

async function runRailRaceBonus(stake) {
  const h = eraHelpers();
  const jp = E.IND_JACKPOTS;
  await playIndustrialCabinetFx('rail');

  if (state.fastBonusOn) {
    const res = E.simRailRaceFast(LIVE_FS_STRIPS, h, stake, state.progMults);
    if (res.winnerTier !== 'SUPER_FS') state.progMults[res.winnerTier] = 0;
    state.runFeats.railRaces = (state.runFeats.railRaces || 0) + 1;
    advanceBounty('railRaces', 1);
    recordBigHit('bonus', `Rail Race · ${res.winnerTier} (${res.ringMult}×)`, res.total);
    awardCredits(res.total, { popup: true, popupText: `RAIL RACE +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    sfx.win(2, 3);
    checkAutoSmartStop('onBonus', `Rail Race completed (+${fmtNum(res.total)} Bn)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const ringMult = E.rollBonusRingMult();
  const tiers = [
    { key: 'MINI',  name: 'Copper Local',     color: '#78e8ff', y: 20 },
    { key: 'MINOR', name: 'Ironhorse',        color: '#69f2b5', y: 46 },
    { key: 'MAJOR', name: 'Orient Flyer',     color: '#ff9666', y: 72 },
    { key: 'GRAND', name: 'Transcontinental', color: '#ffe484', y: 98 },
  ];
  const pos = [0, 0, 0, 0];
  let winner = 0, laps = 0, boilerBoostSum = 0;

  await showBonusCurtain('TRANSCONTINENTAL EXPRESS · PRESTIGE III', 'STEAM LOCOMOTIVE RAIL RACE', 'industrial');
  ensureMobilePlayForBonus('interactive', 'RAIL RACE READY');
  runtime.overlayAllowBackdrop = false;
  dom.overlayCard.className = 'overlay-card tier-mega';
  dom.ovKicker.textContent = 'TRANSCONTINENTAL EXPRESS!';
  dom.ovTitle.textContent = 'STEAM LOCOMOTIVE RAIL RACE';
  dom.ovAmount.style.display = 'none';
  dom.ovSub.textContent = 'Command the Boiler across 3 Express Legs — first locomotive to Station 6 wins its Progressive Jackpot or Super Steamworks FS!';
  dom.ovBtn.style.display = 'none';
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

  const locoSvg = (color) => `<g><rect x="-14" y="-6" width="24" height="10" rx="2" fill="${color}" stroke="#2b1908" stroke-width="1.3"/><rect x="-14" y="-11" width="9" height="6" fill="#3a2310" stroke="${color}" stroke-width="1.1"/><rect x="4" y="-11" width="4" height="5" fill="#1e1510"/><circle cx="-8" cy="5" r="3.4" fill="#1e1510" stroke="#ffd866" stroke-width="1.2"/><circle cx="4" cy="5" r="3.4" fill="#1e1510" stroke="#ffd866" stroke-width="1.2"/></g>`;

  dom.ovCustomArea.innerHTML = `
    <div class="stage-svg-box stage-industrial">
      <svg viewBox="0 0 360 118" class="stage-scene-svg">
        <rect x="0" y="0" width="360" height="118" fill="#1b130c"/>
        ${tiers.map((t, idx) => `
          <line x1="48" y1="${t.y + 8}" x2="338" y2="${t.y + 8}" stroke="#8a6a44" stroke-width="2" stroke-dasharray="5 3"/>
          <text x="6" y="${t.y + 4}" fill="${t.color}" font-size="8.5" font-weight="800" font-family="monospace">${t.key}</text>
          <g id="railSteam${idx}" opacity="0"><circle cx="44" cy="${t.y - 10}" r="4.5" fill="#e5e7eb"/><circle cx="36" cy="${t.y - 14}" r="3.2" fill="#cbd5e1"/></g>
          <g id="railLoco${idx}" class="svg-racer-node" transform="translate(56, ${t.y})">${locoSvg(t.color)}</g>`).join('')}
        <rect x="330" y="6" width="10" height="106" fill="#f59e0b" opacity="0.82"/>
        <text x="335" y="62" text-anchor="middle" fill="#1b120a" font-size="7.5" font-weight="900" transform="rotate(-90 335 62)">STATION 6</text>
      </svg>
    </div>
    <div id="railRingPill" class="ring-mult-pill locked">BRASS PRESSURE RING: ${ringMult}× LOCKED!</div>
    <div id="railTacticRow" class="tactic-choice-row">
      <button class="tactic-btn" data-t="steady" type="button"><strong>STEADY STEAM</strong><span>+1.0× Leg · Safe</span></button>
      <button class="tactic-btn" data-t="stoke" type="button"><strong>STOKE FURNACE</strong><span>+1.5× Leg · Flyer Push</span></button>
      <button class="tactic-btn" data-t="over" type="button"><strong>OVERPRESSURE</strong><span>+1.9× Leg · Grand Burst</span></button>
    </div>
    <div id="railAutoHint" class="auto-pick-hint"></div>`;

  const tacticBtns = Array.from(dom.ovCustomArea.querySelectorAll('.tactic-btn'));
  const hintEl = $('railAutoHint');

  for (let leg = 0; leg < 3; leg++) {
    dom.ovSub.textContent = `EXPRESS LEG ${leg + 1} OF 3 — Issue your Steam Boiler Command!`;
    tacticBtns.forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
    const choice = await waitForInteractiveChoice(
      tacticBtns.map((el) => ({ el, value: el.dataset.t })),
      { defaultIndex: 1, hintEl, countdownMs: 1100 }
    );
    tacticBtns.forEach((b) => { b.disabled = true; if (b.dataset.t === choice) b.classList.add('picked'); });
    boilerBoostSum += choice === 'over' ? 1.9 : choice === 'stoke' ? 1.5 : 1.0;
    const wMod = choice === 'over' ? [18, 26, 34, 22] : choice === 'stoke' ? [22, 28, 34, 16] : [28, 32, 28, 12];
    const steps = leg === 2 ? 24 : 4;
    for (let stp = 0; stp < steps; stp++) {
      await sleep(scaleBonusMs(200, 75));
      laps++;
      const roll = csprngInt(100);
      let acc = 0, pick = 0;
      for (let i = 0; i < 4; i++) { acc += wMod[i]; if (roll < acc) { pick = i; break; } }
      pos[pick]++;
      const x = 56 + (Math.min(6, pos[pick]) / 6) * 262;
      const lNode = $(`railLoco${pick}`), sNode = $(`railSteam${pick}`);
      if (lNode) lNode.setAttribute('transform', `translate(${x.toFixed(1)}, ${tiers[pick].y})`);
      if (sNode) { sNode.setAttribute('transform', `translate(${(x - 56).toFixed(1)}, 0)`); sNode.setAttribute('opacity', '0.85'); setTimeout(() => sNode.setAttribute('opacity', '0'), 280); }
      sfx.safeDialClick();
      if (pos[pick] >= 6) { winner = pick; break; }
    }
    if (pos[winner] >= 6) break;
  }

  const winTier = tiers[winner].key;
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  const avgBoiler = Math.max(1, boilerBoostSum / Math.max(1, Math.min(3, Math.ceil(laps / 4))));
  const lapBonus = laps * 9.5 * avgBoiler * h.bonusPayMult * ps * ringMult * stake;
  const triggerSuper = (winTier === 'MAJOR' || winTier === 'GRAND') && csprngInt(100) < 25;

  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';

  state.runFeats.railRaces = (state.runFeats.railRaces || 0) + 1;
  advanceBounty('railRaces', 1);

  if (triggerSuper) {
    awardCredits(lapBonus, { popup: true });
    const fsWon = await runSteamworksFreeSpins(stake, ringMult, 3, 'SUPER STEAMWORKS FREE SPINS (3× START)');
    const tot = lapBonus + fsWon;
    recordBigHit('bonus', `Rail Race → Super Steamworks FS`, tot);
    checkAutoSmartStop('onBonus', `Rail Race + Super FS completed (+${fmtNum(tot)} Bn)!`);
    return tot;
  }

  const jpWin = (jp[winTier].seed + (state.progMults[winTier] || 0)) * h.jackpotMult * (winTier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
  state.progMults[winTier] = 0;
  const total = lapBonus + jpWin;
  awardCredits(total, { popup: true, popupText: `RAIL ${winTier} +${fmtNum(total)}!`, popupCls: 'big' });
  recordBigHit('bonus', `Rail Race · ${winTier} (${ringMult}×)`, total);
  animateWinCountUp(total, 640);
  sfx.win(2, 4);
  await showBonusTallyCard({
    kicker: `STATION 6 WINNER · ${ringMult}× PRESSURE RING`,
    title: `${tiers[winner].name.toUpperCase()} (${winTier}) WINS!`,
    amountVal: total, currency: 'Bn',
    sub: `Progressive ${winTier} Jackpot + ${laps} Steam Station bonuses added to your Ironworks!`,
    tierCls: winTier === 'GRAND' || winTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Rail Race completed (+${fmtNum(total)} Bn)!`);
  uiHooks.updateHud();
  return total;
}

async function runVaultHeistBonus(stake) {
  const h = eraHelpers();
  const jp = E.IND_JACKPOTS;
  await playIndustrialCabinetFx('vault');

  if (state.fastBonusOn) {
    const res = E.simVaultHeistFast(h, stake, state.progMults);
    state.progMults[res.chestTier] = 0;
    state.runFeats.vaultHeists = (state.runFeats.vaultHeists || 0) + 1;
    recordBigHit('bonus', `Tycoon Vault + ${res.chestTier}`, res.total);
    awardCredits(res.total, { popup: true, popupText: `VAULT HEIST +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    sfx.win(2, 3);
    checkAutoSmartStop('onBonus', `Tycoon Vault Heist completed (+${fmtNum(res.total)} Bn)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const ps = (h.payShare || 1) * (h.p4Scale || 1);
  let total = 0, dialMultSum = 0;
  let wonTier = 'MINOR';
  let rotDeg = 0;

  await showBonusCurtain('TYCOON VAULT HEIST · PRESTIGE IV', 'CRACK THE BRASS VAULT', 'industrial');
  ensureMobilePlayForBonus('interactive', 'VAULT HEIST READY');
  runtime.overlayAllowBackdrop = false;
  dom.overlayCard.className = 'overlay-card tier-mega';
  dom.ovBtn.style.display = 'none';
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

  for (let dial = 0; dial < 3; dial++) {
    dom.ovKicker.textContent = `TYCOON VAULT HEIST · SAFE ${dial + 1} / 3`;
    dom.ovTitle.textContent = 'CRACK THE BRASS VAULT!';
    dom.ovAmount.style.display = 'block';
    dom.ovAmount.textContent = total > 0 ? `+${fmtNum(total)} Bn` : 'PICK A VAULT SAFE TO CRACK';
    dom.ovSub.textContent = 'Crack 3 Brass Vault Safes to spin the Master Tumbler & blast open the 2× Tycoon Jackpot Safe!';
    dom.ovCustomArea.innerHTML = `
      <div class="stage-svg-box stage-industrial">
        <svg viewBox="0 0 360 104" class="stage-scene-svg">
          <rect x="0" y="0" width="360" height="104" fill="#1b120a"/>
          <rect x="70" y="8" width="220" height="88" rx="10" fill="#2c1d10" stroke="#f5b841" stroke-width="2.4"/>
          <g id="vaultWheelG" class="svg-racer-node" transform="translate(180, 52) rotate(${rotDeg})">
            <circle cx="0" cy="0" r="32" fill="#442b12" stroke="#ffd866" stroke-width="3"/>
            <line x1="-28" y1="0" x2="28" y2="0" stroke="#ffd866" stroke-width="4"/>
            <line x1="0" y1="-28" x2="0" y2="28" stroke="#ffd866" stroke-width="4"/>
            <circle cx="0" cy="0" r="9" fill="#f59e0b" stroke="#fff3b0" stroke-width="1.6"/>
          </g>
          ${[0, 1, 2].map((i) => `<circle cx="${100 + i * 80}" cy="18" r="5" fill="${i < dial ? '#5cf5a4' : '#475569'}" stroke="#ffd866" stroke-width="1.2"/>`).join('')}
        </svg>
      </div>
      <div class="pick-seal-grid">
        <button class="seal-btn" data-vault-dial="0" type="button"><strong>🔐 BULLION SAFE</strong><span>Steady Loot</span></button>
        <button class="seal-btn" data-vault-dial="1" type="button"><strong>⚙ MASTER TUMBLER</strong><span>+1.25× Vault</span></button>
        <button class="seal-btn" data-vault-dial="2" type="button"><strong>💥 THERMITE CHARGE</strong><span>High Spike</span></button>
      </div>
      <div id="vaultAutoHint" class="auto-pick-hint"></div>`;

    const btns = Array.from(dom.ovCustomArea.querySelectorAll('[data-vault-dial]'));
    const pickIdx = await waitForInteractiveChoice(
      btns.map((el, i) => ({ el, value: i })),
      { defaultIndex: 1, hintEl: $('vaultAutoHint'), countdownMs: 1100 }
    );
    btns.forEach((b) => { b.disabled = true; });
    sfx.safeDialClick(); triggerHaptic(16);
    rotDeg += 135 + csprngInt(90);
    const wg = $('vaultWheelG');
    if (wg) wg.setAttribute('transform', `translate(180, 52) rotate(${rotDeg})`);
    const baseM = 32 + csprngInt(52);
    const multHit = Math.round(baseM * (pickIdx === 2 ? (csprngInt(100) < 66 ? 1.45 : 0.85) : pickIdx === 1 ? 1.2 : 1.05));
    dialMultSum += multHit;
    total += multHit * h.bonusPayMult * ps * stake;
    btns[pickIdx].classList.add('chosen');
    btns[pickIdx].innerHTML = `<strong>+${multHit}× CRACKED!</strong><span>TUMBLER OPEN ✓</span>`;
    dom.ovAmount.textContent = `+${fmtNum(total)} Bn`;
    await sleep(scaleBonusMs(540, 180));
  }

  const r = csprngInt(100);
  wonTier = r < 22 ? 'MINI' : r < 64 ? 'MINOR' : r < 91 ? 'MAJOR' : 'GRAND';
  const jpWin = (jp[wonTier].seed + (state.progMults[wonTier] || 0)) * h.jackpotMult * 2.0 * stake;
  state.progMults[wonTier] = 0;
  total += jpWin;
  sfx.pistonSlam(); sfx.win(2, 4); triggerCabinetShake();

  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';

  state.runFeats.vaultHeists = (state.runFeats.vaultHeists || 0) + 1;
  awardCredits(total, { popup: true, popupText: `VAULT ${wonTier} +${fmtNum(total)}!`, popupCls: 'big' });
  recordBigHit('bonus', `Tycoon Vault + ${wonTier}`, total);
  animateWinCountUp(total, 650);
  await showBonusTallyCard({
    kicker: `VAULT DOOR BLOWN OPEN · ${dialMultSum}× BULLION`,
    title: `${wonTier} TYCOON JACKPOT SAFE!`,
    amountVal: total, currency: 'Bn',
    sub: `3 Vault Tumblers + 2× ${wonTier} Jackpot Safe added to your Ironworks!`,
    tierCls: wonTier === 'GRAND' || wonTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Tycoon Vault Heist completed (+${fmtNum(total)} Bn)!`);
  uiHooks.updateHud();
  return total;
}


export {
  playIndustrialCabinetFx,
  runIronFoundryBonus,
  runRailRaceBonus,
  runSteamworksFreeSpins,
  runVaultHeistBonus,
};
