import { animateVaultTasks } from './egypt.js';
import { sfx } from '../core/audio.js';
import { $, dom, runtime } from '../core/dom.js';
import { LIVE_FS_STRIPS, buildWheelLabelsSVG, eraHelpers, eraId, getBonusSpeed, getEffectiveHoldHitPermille, getMotorMult, getPrestigeWinPct, hasMastery, hasP1, scaleBonusMs } from '../core/economy.js';
import { fmtNum, rootState, state } from '../core/state.js';
import { abortablePromise, advanceBounty, animateWinCountUp, awardCredits, getCellHeight, showToast, sleep, spawnCoinShower, triggerCabinetShake } from '../engine/fx-bounties.js';
import { animateHoldPostFx, checkAutoSmartStop, ensureMobilePlayForBonus, recordBigHit, recordPrestigeTierWin, showBonusCurtain, showBonusTallyCard, resetBaseModeHeader, showCabinetOverlay, waitForInteractiveChoice } from '../engine/overlays.js';
import { animateGreeceCascadeStep, animateReelsToTarget, buildGrid, getOrbCreditValue, hideCascadeMultPill, playOlympusLightningStorm, playPoseidonWaveSurge, renderStaticGrid, sampleStops, showCascadeMultPill } from '../engine/reels.js';
import { SolisEras as E } from '../eras/index.js';
import { BIT_B, csprngInt } from '../math/index.js';
import { uiHooks } from '../core/hooks.js';

/* =========================================================================
   9B. ANCIENT GREECE BONUSES: POSEIDON COLLECTOR, OLYMPUS FS, WHEEL, MAZE
   ========================================================================= */
async function runPoseidonCollectorBonus(initPearlCoords, stake) {
  const h = eraHelpers();
  const jp = E.GREECE_JACKPOTS;
  const totalCells = 24;

  await playPoseidonWaveSurge();

  if (state.fastBonusOn) {
    const res = E.simPoseidonCollectorFast(initPearlCoords.length, h, stake, state.progMults);
    for (const tier of res.hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    if (res.hitGrand) state.stats.grands++;
    advanceBounty('vaults', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', res.hitGrand ? 'Poseidon 24/24 GRAND' : 'Poseidon Collector', res.total);
    awardCredits(res.total, { popup: true, popupText: `POSEIDON +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Poseidon Collector won +${fmtNum(res.total)} Dr!`);
    checkAutoSmartStop('onBonus', `Poseidon Collector completed (+${fmtNum(res.total)} Dr)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const locked = {}; // "c,r" -> { val, tier, isTrident, mod }
  const hitTiers = new Set();
  for (const pt of initPearlCoords) {
    const p = E.drawEraOrbPrize('greece', hasMastery());
    if (p.tier) hitTiers.add(p.tier);
    locked[`${pt.col},${pt.row}`] = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, isTrident: false, mod: null };
  }

  const livesState = { maxLives: h.holdStartLives };
  let lives = livesState.maxLives;
  const hitPermille = getEffectiveHoldHitPermille(h);
  const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
  const pearlSvg = E.getEraSymbolSVG('greece', 'PEARL');

  sfx.vesselPop(); triggerCabinetShake();
  await showCabinetOverlay({
    kicker: '6+ POSEIDON PEARLS LANDED', title: 'POSEIDON’S TRIDENT COLLECTOR',
    amount: `${Object.keys(locked).length} / 24 LOCKED`,
    sub: `${livesState.maxLives} Respins — Trident, Whirlpool Vortex, Zeus Bolt, Ambrosia Shell & Pandora’s Urn! Fill 24/24 for GRAND!`,
    btnText: 'DIVE DEEP', autoMs: 2200, tierCls: 'tier-mega',
  });

  dom.modeBadge.textContent = 'POSEIDON COLLECTOR';
  dom.modeInfo.textContent = `Respins: ${lives}/${livesState.maxLives} · Olympian Special Pearls active!`;
  dom.modeRight.textContent = `${Object.keys(locked).length} / 24 PEARLS`;
  dom.vaultOverlay.classList.add('active');

  const renderBoard = (justLocked = null, boostedSet = null) => {
    let html = '';
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 6; c++) {
        const k = `${c},${r}`, item = locked[k];
        if (item) {
          const spCls = item.specialId ? ' era-special-orb' : '';
          const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
          const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
          const jl = justLocked && justLocked.has(k) ? ' just-locked' : '';
          const bf = boostedSet && boostedSet.has(k) ? ' mod-boost-flash' : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('greece', item.specialId) : pearlSvg;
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
  await sleep(320);
  const cellH = getCellHeight();

  while (lives > 0 && Object.keys(locked).length < totalCells) {
    const cntNow = Object.keys(locked).length;
    const isSusp = lives === 1 || cntNow >= 21;
    dom.modeInfo.textContent = isSusp
      ? `FINAL TENSION! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to GRAND!`
      : `Respins: ${lives}/${livesState.maxLives} · Flying Pearls & Olympian Specials...`;

    const cellTasks = [];
    const newlyLocked = new Set();
    const boostedSet = new Set();
    const specialEvents = [];
    let specialMsg = null;

    for (let c = 0; c < 6; c++) {
      for (let r = 0; r < 4; r++) {
        const k = `${c},${r}`;
        if (locked[k]) continue;
        const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
        if (!cellEl) continue;

        const didHit = csprngInt(1000) < hitPermille;
        let item = null;
        if (didHit) {
          if (csprngInt(1000) < specialPermille) {
            const sp = E.drawEraHoldSpecial('greece', livesState.maxLives < 5);
            const res = E.resolveEraHoldSpecial('greece', sp, c, r, 6, 4, locked, stake * (h.patronOrbMult || 1), h, livesState, jp, state.progMults);
            item = res.item;
            if (item.tier) hitTiers.add(item.tier);
            for (const tk of res.targets) boostedSet.add(tk);
            specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
            specialMsg = res.hudMsg;
          } else {
            const p = E.drawEraOrbPrize('greece', hasMastery());
            if (p.tier) hitTiers.add(p.tier);
            item = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, isTrident: false, mod: null };
          }
          locked[k] = item;
          newlyLocked.add(k);
        }

        const fillerCnt = (isSusp ? 9 : 5) + c * 2;
        let trackHtml = '';
        if (didHit) {
          const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('greece', item.specialId) : pearlSvg;
          trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
        } else {
          trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
        }
        for (let f = 0; f < fillerCnt; f++) {
          trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? pearlSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
        }
        cellEl.classList.toggle('vault-suspense', isSusp);
        cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
        const trackEl = cellEl.firstElementChild;
        const startY = -fillerCnt * cellH;
        trackEl.style.transform = `translateY(${Math.round(startY)}px)`;
        const durMs = ((isSusp ? 740 : 450) + c * 85 + r * 28) / (getMotorMult() * getBonusSpeed());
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
    await animateHoldPostFx({ eraKey: 'greece', locked, newlyLocked, boostedSet, cols: 6, rows: 4, hitTiers, specialEvents });
    dom.modeRight.textContent = `${Object.keys(locked).length} / 24 PEARLS`;
    await sleep(Math.round(350 / (getMotorMult() * getBonusSpeed())));
  }

  let total = Object.values(locked).reduce((a, x) => a + x.val, 0);
  const lockedCnt = Object.keys(locked).length;
  const hitGrand = lockedCnt >= totalCells;
  if (hitGrand) {
    const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
    total = total * 1.5 + (jp.GRAND.seed * superSeedBoost + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale(eraId()) * stake;
    hitTiers.add('GRAND');
    showToast('24/24 OLYMPUS GRAND JACKPOT!', `1.5× Full Board + GRAND! Won +${fmtNum(total)} Dr!`);
  } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
    total *= 1.35;
  }
  for (const tier of hitTiers) state.progMults[tier] = 0;
  state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
  if (hitGrand) state.stats.grands++;
  advanceBounty('vaults', 1);

  const hit = recordPrestigeTierWin(total, { skipHistory: true });
  recordBigHit('bonus', hitGrand ? 'Poseidon 24/24 GRAND' : 'Poseidon Collector', total);
  awardCredits(total, { popup: true, popupText: `POSEIDON +${fmtNum(total)}!`, popupCls: 'big' });
  animateWinCountUp(total, 700);
  sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : 36);

  await showBonusTallyCard({
    kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'POSEIDON COLLECTOR COMPLETE',
    title: `${Object.keys(locked).length} PEARLS & TRIDENTS`,
    amountVal: total, currency: 'Dr', sub: 'Greek Drachmas added to your Agora treasury!',
    btnText: 'COLLECT', autoMs: 2500, tierCls: hitGrand || hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
  });
  dom.vaultOverlay.classList.remove('active');
  checkAutoSmartStop('onBonus', `Poseidon Collector completed (+${fmtNum(total)} Dr)!`);
  uiHooks.updateHud();
  return total;
}

async function runOlympusFreeSpins(stake, startMult = 1.0, title = 'MOUNT OLYMPUS LIGHTNING FREE SPINS', bonusSpins = 0) {
  const h = eraHelpers();
  await playOlympusLightningStorm();
  if (state.fastBonusOn) {
    const res = E.simOlympusFsFast(LIVE_FS_STRIPS, h, stake, state.progMults, bonusSpins, startMult);
    state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', 'Olympus Free Spins', res.total);
    awardCredits(res.total, { popup: true, popupText: `OLYMPUS +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 600);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak); spawnCoinShower(36);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Olympus Free Spins won +${fmtNum(res.total)} Dr!`);
    checkAutoSmartStop('onBonus', `Olympus Free Spins completed (+${fmtNum(res.total)} Dr)!`);
    uiHooks.updateHud();
    return res.total;
  }

  let spinsLeft = h.baseFsSpins + bonusSpins;
  let totalSpins = spinsLeft;
  let spinsPlayed = 0, bonusTotal = 0;
  let globalMult = Math.max(h.volatility === 'extreme' ? 3.0 : 1.0, startMult);
  runtime.activeFeatureMask = BIT_B;
  uiHooks.updateVesselsUI();

  sfx.vesselPop(); triggerCabinetShake();
  await showCabinetOverlay({
    kicker: 'ZEUS THUNDER UNLEASHED', title,
    amount: `${spinsLeft} FREE SPINS`,
    sub: `Persistent Global Cascade Multiplier (starts ${globalMult.toFixed(1)}×) climbs +${h.cascadeStep.toFixed(2)}× every cascade and NEVER resets!`,
    btnText: 'UNLEASH LIGHTNING', autoMs: 2200, tierCls: 'tier-mega',
  });

  showCascadeMultPill(globalMult, 'ZEUS FS');
  while (spinsLeft > 0 && spinsPlayed < 120) {
    spinsLeft--; spinsPlayed++;
    dom.modeBadge.textContent = 'OLYMPUS FS';
    dom.modeInfo.textContent = `Spin ${spinsPlayed} of ${totalSpins} · Persistent Zeus Cascade Mult: ${globalMult.toFixed(1)}×`;
    dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · ${globalMult.toFixed(1)}×`;

    const stops = sampleStops(LIVE_FS_STRIPS);
    const initGrid = buildGrid(LIVE_FS_STRIPS, stops);
    let liveOrbs = {};
    for (let c = 0; c < 6; c++) for (let r = 0; r < 4; r++) if (initGrid[c][r] === 'PEARL') liveOrbs[`${c},${r}`] = E.drawEraOrbPrize('greece', hasMastery());

    runtime.slamBoost = 1;
    await animateReelsToTarget(LIVE_FS_STRIPS, stops, initGrid, liveOrbs, h.wildMult, stake);

    const casc = E.resolveGreeceCascades(LIVE_FS_STRIPS, stops, h, globalMult, stake * h.bonusPayMult * 1.25, true);
    globalMult = casc.endMult;

    for (let si = 0; si < casc.steps.length; si++) {
      liveOrbs = await animateGreeceCascadeStep(casc.steps[si], liveOrbs, h.wildMult, stake, 1, si, { label: 'ZEUS FS' });
    }
    renderStaticGrid(casc.finalGrid, liveOrbs, h.wildMult, stake);
    runtime.currentGrid = casc.finalGrid.map((col) => [...col]);

    if (casc.totalWin > 0) {
      bonusTotal += casc.totalWin;
      awardCredits(casc.totalWin, { popup: true, popupCls: getPrestigeWinPct(casc.totalWin) >= 5 ? 'big' : '' });
      await animateWinCountUp(casc.totalWin, 420);
      sfx.win(casc.cascadeCount >= 3 ? 1 : 0, casc.cascadeCount);
    }
    if (casc.boltCoords.length >= 3) {
      spinsLeft += 4; totalSpins += 4;
      showToast('OLYMPUS RETRIGGER!', '+4 Lightning Free Spins added!');
    }
    if (hasP1() && casc.pearlCoords.length >= 6) {
      bonusTotal += await runPoseidonCollectorBonus(casc.pearlCoords, stake);
    }
    dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · ${globalMult.toFixed(1)}×`;
    uiHooks.updateHud();
    await sleep(Math.round(320 / (getMotorMult() * getBonusSpeed())));
  }
  hideCascadeMultPill();

  state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
  advanceBounty('freeSpins', 1);
  runtime.activeFeatureMask = 0;
  uiHooks.updateVesselsUI();

  const hit = recordPrestigeTierWin(bonusTotal, { skipHistory: true });
  recordBigHit('bonus', `Olympus FS (${globalMult.toFixed(1)}× Peak)`, bonusTotal);
  sfx.win(2, runtime.hotStreak); spawnCoinShower(44);
  await showCabinetOverlay({
    kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : `${spinsPlayed} OLYMPUS SPINS COMPLETE`,
    title: `PEAK ${globalMult.toFixed(1)}× ZEUS LIGHTNING!`,
    amount: `+${fmtNum(bonusTotal)} Dr`, sub: 'Cascading thunder Drachmas added to your treasury!',
    btnText: 'RETURN TO AGORA', autoMs: 2500, tierCls: hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Olympus Free Spins completed (+${fmtNum(bonusTotal)} Dr)!`);
  resetBaseModeHeader();
  return bonusTotal;
}

async function runDualConcentricWheelUI({ eraKey, kicker, title, sub, btnLabel, segments, chosen, ringMult, revealLine }) {
  await showBonusCurtain(kicker, title, eraKey);
  ensureMobilePlayForBonus('interactive', title);
  runtime.overlayAllowBackdrop = false;
  dom.overlayCard.className = 'overlay-card tier-reveal';
  dom.ovKicker.textContent = kicker;
  dom.ovTitle.textContent = title;
  dom.ovAmount.style.display = 'none';
  dom.ovSub.textContent = sub;
  dom.ovBtn.style.display = 'none';
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

  const innerAngles = { 2: 45, 3: 135, 4: 225, 5: 315 };
  const pegDots = Array.from({ length: 12 }, (_, i) => {
    const a = (i * 30 - 90) * Math.PI / 180;
    const x = 100 + Math.cos(a) * 94, y = 100 + Math.sin(a) * 94;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="#fff3b0" stroke="#7a4c10" stroke-width="1.2"/>`;
  }).join('');
  const innerRingSvg = `<svg viewBox="0 0 120 120" class="inner-ring-svg">
    <circle cx="60" cy="60" r="56" fill="#182238" stroke="#ffd866" stroke-width="3"/>
    <line x1="60" y1="4" x2="60" y2="116" stroke="rgba(255,220,120,0.45)" stroke-width="1.5"/>
    <line x1="4" y1="60" x2="116" y2="60" stroke="rgba(255,220,120,0.45)" stroke-width="1.5"/>
    <text x="84" y="39" text-anchor="middle" fill="#a8e8ff" font-family="Georgia,serif" font-weight="900" font-size="16" transform="rotate(45 84 39)">2×</text>
    <text x="84" y="87" text-anchor="middle" fill="#9effc4" font-family="Georgia,serif" font-weight="900" font-size="16" transform="rotate(135 84 87)">3×</text>
    <text x="36" y="87" text-anchor="middle" fill="#ffe07a" font-family="Georgia,serif" font-weight="900" font-size="16" transform="rotate(225 36 87)">4×</text>
    <text x="36" y="39" text-anchor="middle" fill="#ff9e9e" font-family="Georgia,serif" font-weight="900" font-size="16" transform="rotate(315 36 39)">5×</text>
  </svg>`;

  dom.ovCustomArea.innerHTML = `
    <div class="wheel-wrap dual-wheel-wrap">
      <div id="dualWheelPointer" class="wheel-pointer dual-pointer"></div>
      <div id="dualWheelSparks" class="dual-wheel-sparks"></div>
      <div id="dualOuterDisc" class="wheel-disc dual-outer-disc">
        ${buildWheelLabelsSVG(segments)}
        <svg class="wheel-pegs-svg" viewBox="0 0 200 200">${pegDots}</svg>
      </div>
      <div id="dualInnerDisc" class="dual-inner-disc">${innerRingSvg}</div>
      <div id="dualWheelHub" class="wheel-hub dual-wheel-hub">2×–5×<br>RING</div>
    </div>
    <div id="dualRingBanner" class="ring-mult-pill">DUAL RINGS READY · OUTER PRIZE × INNER MULTIPLIER</div>
    <button id="btnSpinDualWheel" class="overlay-cta" type="button">${btnLabel}</button>
    <div id="dualWheelAutoHint" class="auto-pick-hint"></div>`;

  const spinBtn = $('btnSpinDualWheel');
  const hintEl = $('dualWheelAutoHint');
  await waitForInteractiveChoice([spinBtn], { defaultIndex: 0, hintEl, countdownMs: 1100 });
  spinBtn.disabled = true;
  sfx.vesselPop();

  const outerEl = $('dualOuterDisc');
  const innerEl = $('dualInnerDisc');
  const ptrEl = $('dualWheelPointer');
  const hubEl = $('dualWheelHub');
  const bannerEl = $('dualRingBanner');
  const sparksEl = $('dualWheelSparks');

  // Slight dramatic near-miss offset that crawls home during final 20%
  const outerTarget = 1800 + (360 - chosen.angle);
  const innerTarget = -(1440 + (innerAngles[ringMult] || 45));
  const totalMs = scaleBonusMs(3200, 750);

  await abortablePromise((resolve) => {
    const t0 = performance.now();
    let lastPeg = -1;
    let raf = 0;
    const easeSuspense = (t) => 1 - Math.pow(1 - t, 4);
    const step = (now) => {
      const p = Math.min(1, (now - t0) / totalMs);
      const e = easeSuspense(p);
      const oDeg = outerTarget * e;
      const iDeg = innerTarget * Math.min(1, easeSuspense(Math.min(1, p * 1.12)));
      if (outerEl) outerEl.style.transform = `rotate(${oDeg.toFixed(2)}deg)`;
      if (innerEl) innerEl.style.transform = `rotate(${iDeg.toFixed(2)}deg)`;
      const pegIdx = Math.floor(oDeg / 30);
      if (pegIdx !== lastPeg) {
        lastPeg = pegIdx;
        sfx.wheelTick(0.9 + (1 - p) * 0.25);
        if (ptrEl) {
          ptrEl.classList.remove('peg-kick');
          void ptrEl.offsetWidth;
          ptrEl.classList.add('peg-kick');
        }
        if (hubEl && p < 0.88) {
          const fake = [2, 3, 4, 5][pegIdx % 4];
          hubEl.innerHTML = `${fake}×<br>RING`;
        }
      }
      if (p < 1) {
        raf = requestAnimationFrame(step);
      } else {
        resolve();
      }
    };
    raf = requestAnimationFrame(step);
    return () => { if (raf) cancelAnimationFrame(raf); };
  });

  if (bannerEl) { bannerEl.textContent = `LOCKED: ${ringMult}× ${chosen.label}!`; bannerEl.classList.add('locked'); }
  if (hubEl) hubEl.innerHTML = `${ringMult}×<br>LOCK`;
  if (sparksEl && !rootState.lowFx) {
    sparksEl.innerHTML = Array.from({ length: 10 }, (_, i) => `<span class="wheel-spark" style="--sa:${i * 36}deg;"></span>`).join('');
  }
  sfx.win(2, 4); triggerCabinetShake(); spawnCoinShower(42);
  dom.ovSub.textContent = revealLine;
  await sleep(scaleBonusMs(1150, 320));
  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';
}

async function runOracleWheelBonus(stake) {
  const h = eraHelpers();
  const jp = E.GREECE_JACKPOTS;
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  const jpScale = h.jackpotMult * (h.p3Scale || 1) * 0.55;
  const segments = [
    { label: '42× DRACHMAS',     shortTop: '42×',   shortSub: 'DRACHMAS', angle: 30,  kind: 'cash', mult: 42 },
    { label: 'MINI JACKPOT',     shortTop: 'MINI',  shortSub: 'JACKPOT',  angle: 90,  kind: 'jp',   tier: 'MINI' },
    { label: '85× DRACHMAS',     shortTop: '85×',   shortSub: 'DRACHMAS', angle: 150, kind: 'cash', mult: 85 },
    { label: 'MINOR JACKPOT',    shortTop: 'MINOR', shortSub: 'JACKPOT',  angle: 210, kind: 'jp',   tier: 'MINOR' },
    { label: 'SUPER OLYMPUS FS', shortTop: 'SUPER', shortSub: 'OLYMP FS', angle: 270, kind: 'fs' },
    { label: 'MAJOR JACKPOT',    shortTop: 'MAJOR', shortSub: 'JACKPOT',  angle: 330, kind: 'jp',   tier: 'MAJOR' },
  ];
  const weights = [16, 18, 16, 18, 18, 14];
  const roll = csprngInt(100);
  let acc = 0, pickIdx = 0;
  for (let i = 0; i < weights.length; i++) { acc += weights[i]; if (roll < acc) { pickIdx = i; break; } }
  const chosen = segments[pickIdx];
  const ringMult = E.rollBonusRingMult();

  if (state.fastBonusOn) {
    let won = 0;
    if (chosen.kind === 'cash') won = chosen.mult * h.bonusPayMult * ps * ringMult * stake;
    else if (chosen.kind === 'jp') { won = (jp[chosen.tier].seed + (state.progMults[chosen.tier] || 0)) * jpScale * ringMult * stake; state.progMults[chosen.tier] = 0; }
    else won = await runOlympusFreeSpins(stake, 2.0 + ringMult, `ORACLE SUPER OLYMPUS FS (${2 + ringMult}× START)`, 2);
    if (chosen.kind !== 'fs') {
      awardCredits(won, { popup: true, popupText: `ORACLE ${ringMult}× +${fmtNum(won)}!`, popupCls: 'big' });
      recordBigHit('bonus', `Delphi Wheel (${ringMult}× ${chosen.label})`, won);
      checkAutoSmartStop('onBonus', `Delphi Wheel completed (+${fmtNum(won)} Dr)!`);
    }
    state.runFeats.wheels = (state.runFeats.wheels || 0) + 1;
    advanceBounty('wheelBonus', 1);
    uiHooks.updateHud();
    return won;
  }

  await runDualConcentricWheelUI({
    eraKey: 'greece',
    kicker: 'ORACLE OF DELPHI · PRESTIGE III',
    title: 'DUAL WHEEL OF FATE',
    sub: 'Outer Prize Wheel × Counter-Rotating Inner 2×–5× Multiplier Ring!',
    btnLabel: 'SPIN DUAL WHEEL OF FATE',
    segments, chosen, ringMult,
    revealLine: chosen.kind === 'fs'
      ? `THE ORACLE DECREES: SUPER OLYMPUS FS (${2 + ringMult}× START MULT)!`
      : `THE ORACLE DECREES: ${ringMult}× ${chosen.label}!`,
  });

  state.runFeats.wheels = (state.runFeats.wheels || 0) + 1;
  advanceBounty('wheelBonus', 1);

  if (chosen.kind === 'fs') {
    return await runOlympusFreeSpins(stake, 2.0 + ringMult, `ORACLE SUPER OLYMPUS FS (${2 + ringMult}× START)`, 2);
  }
  let won = 0;
  if (chosen.kind === 'cash') won = chosen.mult * h.bonusPayMult * ps * ringMult * stake;
  else { won = (jp[chosen.tier].seed + (state.progMults[chosen.tier] || 0)) * jpScale * ringMult * stake; state.progMults[chosen.tier] = 0; }
  awardCredits(won, { popup: true, popupText: `${ringMult}× ${chosen.label} +${fmtNum(won)}!`, popupCls: 'big' });
  recordBigHit('bonus', `Delphi Wheel: ${ringMult}× ${chosen.label}`, won);
  animateWinCountUp(won, 620);
  await showBonusTallyCard({
    kicker: `ORACLE OF DELPHI · ${ringMult}× RING BOOST`,
    title: chosen.label,
    amountVal: won, currency: 'Dr',
    sub: 'Concentric Wheel of Fate prize added to your Agora treasury!',
    tierCls: chosen.tier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Delphi Wheel completed (+${fmtNum(won)} Dr)!`);
  uiHooks.updateHud();
  return won;
}

async function runLabyrinthBonus(stake) {
  const h = eraHelpers();
  const jp = E.GREECE_JACKPOTS;
  const ps = (h.payShare || 1) * (h.p4Scale || 1);
  if (state.fastBonusOn) {
    const res = E.simLabyrinthFast(h, stake, state.progMults);
    if (res.chestTier) state.progMults[res.chestTier] = 0;
    state.runFeats.labyrinths = (state.runFeats.labyrinths || 0) + 1;
    awardCredits(res.total, { popup: true, popupText: res.chestTier ? `MAZE ${res.chestTier} +${fmtNum(res.total)}!` : `LABYRINTH +${fmtNum(res.total)}!`, popupCls: 'big' });
    recordBigHit('bonus', res.chestTier ? `Labyrinth + ${res.chestTier} Chest` : 'Labyrinth of Crete', res.total);
    animateWinCountUp(res.total, 580);
    sfx.win(2, 3);
    checkAutoSmartStop('onBonus', `Labyrinth completed (+${fmtNum(res.total)} Dr)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const multSteps = [24, 48, 86, 150, 280];
  let floor = 0, bankMult = 0;
  let wonChestTier = null;
  await showBonusCurtain('LABYRINTH OF CRETE · PRESTIGE IV', 'MINOTAUR DUNGEON MAP', 'greece');
  ensureMobilePlayForBonus('interactive', 'LABYRINTH READY');
  runtime.overlayAllowBackdrop = false;
  dom.overlayCard.className = 'overlay-card tier-reveal';
  dom.ovKicker.textContent = 'LABYRINTH OF CRETE · PRESTIGE IV';
  dom.ovTitle.textContent = 'MINOTAUR DUNGEON MAP';
  dom.ovBtn.style.display = 'none';
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

  let total = 0;
  while (floor < 5) {
    const prizeMult = multSteps[floor];
    const bankedCredits = bankMult * h.bonusPayMult * ps * stake;
    dom.ovAmount.style.display = 'block';
    dom.ovAmount.textContent = bankMult > 0 ? `BANKED: ${fmtNum(bankedCredits)} Dr` : 'CHAMBER I OF V';
    dom.ovSub.textContent = floor === 4
      ? `FINAL CHAMBER V/5 — Pick a glowing archway for +${prizeMult}× + GUARANTEED 2.2× JACKPOT CHEST!`
      : `Chamber ${floor + 1}/5 — Click a torchlit doorway for +${prizeMult}× Fleece (or Bank & Exit safely)!`;

    dom.ovCustomArea.innerHTML = `
      <div class="stage-svg-box stage-greece-maze">
        <svg viewBox="0 0 360 88" class="stage-scene-svg">
          <rect x="0" y="0" width="360" height="88" fill="#101824"/>
          <g id="mazeMinotaur" transform="translate(180, 44)">
            <path d="M-28,-16 Q-44,-34 -24,-30 Q-16,-24 -12,-14 L12,-14 Q16,-24 24,-30 Q44,-34 28,-16 L20,18 L-20,18 Z" fill="#2c1d18" stroke="#c89a54" stroke-width="1.6"/>
            <circle cx="-7" cy="-2" r="3" fill="#ff5454"/><circle cx="7" cy="-2" r="3" fill="#ff5454"/>
            <circle cx="0" cy="10" r="4" fill="none" stroke="#ffd866" stroke-width="1.8"/>
          </g>
          ${[0, 1, 2, 3, 4].map((cIdx) => {
            const cx = 64 + cIdx * 58;
            const col = cIdx < floor ? '#5cf5a4' : cIdx === floor ? '#ffd866' : '#334155';
            return `<circle cx="${cx}" cy="76" r="6" fill="${col}" stroke="#fff" stroke-width="1"/><text x="${cx}" y="79" text-anchor="middle" fill="#0b1220" font-size="7.5" font-weight="900">${cIdx + 1}</text>`;
          }).join('')}
        </svg>
      </div>
      <div class="pick-seal-grid maze-doors-grid">
        ${[0, 1, 2].map((i) => `<button class="seal-btn maze-arch-btn" data-door="${i}" type="button">
          <span class="seal-title">🏛 ARCH ${['I', 'II', 'III'][i]}</span>
          <span class="seal-desc">${floor === 4 ? 'Vault Door' : `+${prizeMult}× Fleece`}</span>
        </button>`).join('')}
      </div>
      ${floor >= 1 ? `<button id="btnBankMaze" class="overlay-cta" type="button" style="margin-top:6px;">BANK ${fmtNum(bankedCredits)} Dr &amp; EXIT</button>` : ''}
      <div id="mazeAutoHint" class="auto-pick-hint"></div>`;

    const doors = Array.from(dom.ovCustomArea.querySelectorAll('[data-door]'));
    const bankBtn = $('btnBankMaze');
    const items = doors.map((el, i) => ({ el, value: `door_${i}` }));
    if (bankBtn) items.push({ el: bankBtn, value: 'bank' });
    const defIdx = floor >= 3 ? items.length - 1 : csprngInt(3);
    const choice = await waitForInteractiveChoice(items, { defaultIndex: defIdx, hintEl: $('mazeAutoHint'), countdownMs: 1100 });

    doors.forEach((b) => { b.disabled = true; });
    if (bankBtn) bankBtn.disabled = true;

    if (choice === 'bank') {
      sfx.win(2, 3);
      total = bankedCredits;
      break;
    }
    const pick = Number(choice.split('_')[1]);
    const pickedBtn = doors[pick];
    const hitMinotaur = csprngInt(4) === 0;
    if (hitMinotaur) {
      sfx.nearMissSigh(); triggerCabinetShake();
      const mino = $('mazeMinotaur');
      if (mino) mino.setAttribute('transform', 'translate(180, 40) scale(1.25)');
      pickedBtn.classList.add('unpicked');
      pickedBtn.querySelector('.seal-title').textContent = 'MINOTAUR!';
      pickedBtn.querySelector('.seal-desc').textContent = '45% Salvage';
      dom.ovSub.textContent = 'The Minotaur ambushed the corridor! Escaped with 45% Golden Fleece salvage!';
      await sleep(scaleBonusMs(920, 280));
      total = Math.max(28, bankMult * 0.45) * h.bonusPayMult * ps * stake;
      break;
    } else {
      sfx.sealCrack();
      bankMult += prizeMult;
      pickedBtn.classList.add('chosen');
      pickedBtn.querySelector('.seal-title').textContent = `+${prizeMult}× FLEECE!`;
      pickedBtn.querySelector('.seal-desc').textContent = 'CHAMBER CLEAR ✓';
      await sleep(scaleBonusMs(560, 180));
      floor++;
      if (floor >= 5) {
        const rChest = csprngInt(100);
        wonChestTier = rChest < 42 ? 'MINOR' : rChest < 82 ? 'MAJOR' : 'GRAND';
        const chestWin = (jp[wonChestTier].seed + (state.progMults[wonChestTier] || 0)) * h.jackpotMult * 2.2 * stake;
        state.progMults[wonChestTier] = 0;
        total = bankMult * h.bonusPayMult * ps * stake + chestWin;
        sfx.win(2, 6); triggerCabinetShake();
      }
    }
  }

  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';

  state.runFeats.labyrinths = (state.runFeats.labyrinths || 0) + 1;
  awardCredits(total, { popup: true, popupText: wonChestTier ? `MAZE ${wonChestTier} +${fmtNum(total)}!` : `LABYRINTH +${fmtNum(total)}!`, popupCls: 'big' });
  recordBigHit('bonus', wonChestTier ? `Labyrinth + ${wonChestTier} Chest` : 'Labyrinth of Crete', total);
  animateWinCountUp(total, 650);
  await showBonusTallyCard({
    kicker: wonChestTier ? `5/5 CHAMBERS CLEARED · ${wonChestTier} CHEST!` : `LABYRINTH OF CRETE COMPLETE`,
    title: wonChestTier ? `${wonChestTier} MINOTAUR JACKPOT!` : 'GOLDEN FLEECE SECURED!',
    amountVal: total, currency: 'Dr',
    sub: 'Labyrinth treasure added to your Agora treasury!',
    tierCls: wonChestTier === 'GRAND' || wonChestTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Labyrinth completed (+${fmtNum(total)} Dr)!`);
  uiHooks.updateHud();
  return total;
}


export {
  runDualConcentricWheelUI,
  runLabyrinthBonus,
  runOlympusFreeSpins,
  runOracleWheelBonus,
  runPoseidonCollectorBonus,
};
