import { animateVaultTasks } from './egypt.js';
import { runDualConcentricWheelUI } from './greece.js';
import { sfx } from '../core/audio.js';
import { dom, runtime } from '../core/dom.js';
import { LIVE_FS_STRIPS, eraHelpers, eraId, getBonusSpeed, getEffectiveHoldHitPermille, getMotorMult, getPrestigeWinPct, hasMastery, hasP1 } from '../core/economy.js';
import { fmtNum, state } from '../core/state.js';
import { advanceBounty, animateWinCountUp, awardCredits, getCellHeight, showToast, sleep, spawnCoinShower, triggerCabinetShake } from '../engine/fx-bounties.js';
import { animateHoldPostFx, checkAutoSmartStop, recordBigHit, recordPrestigeTierWin, showBonusTallyCard, resetBaseModeHeader, showCabinetOverlay } from '../engine/overlays.js';
import { animateNorseClusterStep, animateReelsToTarget, buildGrid, getOrbCreditValue, hideCascadeMultPill, playNineRealmsYggdrasilTrigger, playRagnarokAuroraTrigger, playValhallaBifrostTrigger, renderStaticGrid, sampleStops, showCascadeMultPill } from '../engine/reels.js';
import { SolisEras as E } from '../eras/index.js';
import { BIT_B, csprngInt } from '../math/index.js';
import { uiHooks } from '../core/hooks.js';

/* =========================================================================
   9D. NORSE MYTHOLOGY BONUSES: VALHALLA HOARD, RAGNAROK FS, NINE REALMS WHEEL
   ========================================================================= */
async function runValhallaHoardBonus(initCoords, stake) {
  const h = eraHelpers();
  const jp = E.NORSE_JACKPOTS;
  const totalCells = 30;

  await playValhallaBifrostTrigger();

  if (state.fastBonusOn) {
    const res = E.simValhallaHoardFast(initCoords.length, h, stake, state.progMults);
    for (const tier of res.hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    if (res.hitGrand) state.stats.grands++;
    advanceBounty('vaults', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', res.hitGrand ? 'Valhalla 30/30 GRAND' : 'Valhalla Hoard', res.total);
    awardCredits(res.total, { popup: true, popupText: `VALHALLA +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Valhalla Hoard won +${fmtNum(res.total)} Rn!`);
    checkAutoSmartStop('onBonus', `Valhalla Hoard completed (+${fmtNum(res.total)} Rn)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const locked = {};
  const hitTiers = new Set();
  for (const pt of initCoords) {
    const p = E.drawEraOrbPrize('norse', hasMastery());
    if (p.tier) hitTiers.add(p.tier);
    locked[`${pt.col},${pt.row}`] = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, mod: null };
  }

  const livesState = { maxLives: h.holdStartLives };
  let lives = livesState.maxLives;
  const hitPermille = getEffectiveHoldHitPermille(h);
  const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
  const orbSvg = E.getEraSymbolSVG('norse', 'BIFROST');

  sfx.vesselPop(); triggerCabinetShake();
  await showCabinetOverlay({
    kicker: '6+ BIFROST ORBS LANDED', title: 'VALHALLA HOARD HOLD & SPIN',
    amount: `${Object.keys(locked).length} / 30 LOCKED`,
    sub: `${livesState.maxLives} Respins — Mjolnir Hammer, Loki Mimic, Odin’s Raven, Valkyrie Shield & Odin’s Rune Stone! Fill 30/30 for GRAND!`,
    btnText: 'RAID VALHALLA', autoMs: 2200, tierCls: 'tier-mega',
  });

  dom.modeBadge.textContent = 'VALHALLA HOARD';
  dom.modeInfo.textContent = `Respins: ${lives}/${livesState.maxLives} · Norse Special Orbs active!`;
  dom.modeRight.textContent = `${Object.keys(locked).length} / 30 ORBS`;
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
          const bf = boostedSet && boostedSet.has(k) ? ' mod-boost-flash' : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('norse', item.specialId) : orbSvg;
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
    const isSusp = lives === 1 || cntNow >= 26;
    dom.modeInfo.textContent = isSusp
      ? `FINAL TENSION! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to VALHALLA GRAND!`
      : `Respins: ${lives}/${livesState.maxLives} · Bifrost & Norse Specials spinning...`;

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
            const sp = E.drawEraHoldSpecial('norse', livesState.maxLives < 5);
            const res = E.resolveEraHoldSpecial('norse', sp, c, r, 6, 5, locked, stake * (h.patronOrbMult || 1), h, livesState, jp, state.progMults);
            item = res.item;
            if (item.tier) hitTiers.add(item.tier);
            for (const tk of res.targets) boostedSet.add(tk);
            specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
            specialMsg = res.hudMsg;
          } else {
            const p = E.drawEraOrbPrize('norse', hasMastery());
            if (p.tier) hitTiers.add(p.tier);
            item = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, mod: null };
          }
          locked[k] = item;
          newlyLocked.add(k);
        }

        const fillerCnt = (isSusp ? 8 : 5) + c * 2;
        let trackHtml = '';
        if (didHit) {
          const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('norse', item.specialId) : orbSvg;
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
        const durMs = ((isSusp ? 720 : 440) + c * 80 + r * 24) / (getMotorMult() * getBonusSpeed());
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
    await animateHoldPostFx({ eraKey: 'norse', locked, newlyLocked, boostedSet, cols: 6, rows: 5, hitTiers, specialEvents });
    dom.modeRight.textContent = `${Object.keys(locked).length} / 30 ORBS`;
    await sleep(Math.round(330 / (getMotorMult() * getBonusSpeed())));
  }

  let total = Object.values(locked).reduce((a, x) => a + x.val, 0);
  const lockedCnt = Object.keys(locked).length;
  const hitGrand = lockedCnt >= totalCells;
  if (hitGrand) {
    const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
    total = total * 1.5 + (jp.GRAND.seed * superSeedBoost + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale(eraId()) * stake;
    hitTiers.add('GRAND');
    showToast('30/30 VALHALLA GRAND JACKPOT!', `1.5× Full Board + GRAND! Won +${fmtNum(total)} Rn!`);
  } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
    total *= 1.35;
  }
  for (const tier of hitTiers) state.progMults[tier] = 0;
  state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
  if (hitGrand) state.stats.grands++;
  advanceBounty('vaults', 1);

  const hit = recordPrestigeTierWin(total, { skipHistory: true });
  recordBigHit('bonus', hitGrand ? 'Valhalla 30/30 GRAND' : 'Valhalla Hoard', total);
  awardCredits(total, { popup: true, popupText: `VALHALLA +${fmtNum(total)}!`, popupCls: 'big' });
  animateWinCountUp(total, 700);
  sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : 38);

  await showBonusTallyCard({
    kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'VALHALLA HOARD COMPLETE',
    title: `${Object.keys(locked).length} BIFROST ORBS CLAIMED`,
    amountVal: total, currency: 'Rn', sub: 'Runic Gold added to your Longhall treasury!',
    btnText: 'COLLECT', autoMs: 2500, tierCls: hitGrand || hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
  });
  dom.vaultOverlay.classList.remove('active');
  checkAutoSmartStop('onBonus', `Valhalla Hoard completed (+${fmtNum(total)} Rn)!`);
  uiHooks.updateHud();
  return total;
}

async function runRagnarokFreeSpins(stake, bonusSpins = 0, title = 'RAGNAROK RUNE FREE SPINS') {
  const h = eraHelpers();
  await playRagnarokAuroraTrigger();
  if (state.fastBonusOn) {
    const res = E.simRagnarokFsFast(LIVE_FS_STRIPS, h, stake, state.progMults, bonusSpins);
    state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', 'Ragnarok Free Spins', res.total);
    awardCredits(res.total, { popup: true, popupText: `RAGNAROK +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 600);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak); spawnCoinShower(38);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Ragnarok Free Spins won +${fmtNum(res.total)} Rn!`);
    checkAutoSmartStop('onBonus', `Ragnarok Free Spins completed (+${fmtNum(res.total)} Rn)!`);
    uiHooks.updateHud();
    return res.total;
  }

  let spinsLeft = h.baseFsSpins + bonusSpins;
  let totalSpins = spinsLeft;
  let spinsPlayed = 0, bonusTotal = 0;
  let runeSpots = E.createEmptyRuneSpots();
  if (h.hasP4) {
    const initR = h.volatility === 'extreme' ? 6 : 4;
    runeSpots[2][1] = initR; runeSpots[3][1] = initR;
    runeSpots[2][3] = initR; runeSpots[3][3] = initR;
  } else if (h.volatility === 'extreme') {
    runeSpots[2][1] = 2; runeSpots[3][1] = 2;
    runeSpots[2][3] = 2; runeSpots[3][3] = 2;
  }
  runtime.activeRuneSpots = runeSpots;
  runtime.activeFeatureMask = BIT_B;
  uiHooks.updateVesselsUI();

  sfx.vesselPop(); triggerCabinetShake();
  await showCabinetOverlay({
    kicker: 'THE HORN OF HEIMDALL SOUNDS!', title,
    amount: `${spinsLeft} FREE SPINS`,
    sub: h.hasP4
      ? `ASGARD P4 BOOST: 4 center Rune Spots start pre-charged at ${h.volatility === 'extreme' ? 6 : 4}× + 1.45× payouts & ${h.maxRuneSpot || 64}× cap!`
      : (h.volatility === 'extreme'
        ? `RAGNAROK HUNT BOOST: 4 center Rune Spots start pre-charged at 2× and climb to ${h.maxRuneSpot || 32}× without resetting!`
        : `Glowing Rune Multiplier Spots (2× → 4× → 8× → ${h.maxRuneSpot || 32}×) NEVER RESET between spins!`),
    btnText: 'UNLEASH RAGNAROK', autoMs: 2200, tierCls: 'tier-mega',
  });

  while (spinsLeft > 0 && spinsPlayed < 120) {
    spinsLeft--; spinsPlayed++;
    let peakSpot = 0, activeSpots = 0;
    for (let c = 0; c < 6; c++) for (let r = 0; r < 5; r++) {
      if (runeSpots[c][r] >= 2) activeSpots++;
      if (runeSpots[c][r] > peakSpot) peakSpot = runeSpots[c][r];
    }
    dom.modeBadge.textContent = 'RAGNAROK FS';
    dom.modeInfo.textContent = `Spin ${spinsPlayed} of ${totalSpins} · Rune Spots: ${activeSpots}/30 (Peak ${Math.max(1, peakSpot)}×)`;
    dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;
    if (peakSpot >= 2) showCascadeMultPill(peakSpot, 'RAGNAROK');

    const stops = sampleStops(LIVE_FS_STRIPS);
    const initGrid = buildGrid(LIVE_FS_STRIPS, stops);
    let liveOrbs = {};
    for (let c = 0; c < 6; c++) for (let r = 0; r < 5; r++) if (initGrid[c][r] === 'BIFROST') liveOrbs[`${c},${r}`] = E.drawEraOrbPrize('norse', hasMastery());

    runtime.slamBoost = 1;
    await animateReelsToTarget(LIVE_FS_STRIPS, stops, initGrid, liveOrbs, h.wildMult, stake, { runeSpots });

    const res = E.resolveNorseClusters(LIVE_FS_STRIPS, stops, h, runeSpots, stake * h.bonusPayMult * (h.hasP4 ? 1.45 : 1.0), true, 1);
    runeSpots = res.endRuneSpots;
    runtime.activeRuneSpots = runeSpots;

    for (let si = 0; si < res.steps.length; si++) {
      liveOrbs = await animateNorseClusterStep(res.steps[si], liveOrbs, h.wildMult, stake, 1, si, { label: 'RAGNAROK' });
    }
    renderStaticGrid(res.finalGrid, liveOrbs, h.wildMult, stake, { runeSpots });
    runtime.currentGrid = res.finalGrid.map((col) => [...col]);

    if (res.totalWin > 0) {
      bonusTotal += res.totalWin;
      awardCredits(res.totalWin, { popup: true, popupCls: getPrestigeWinPct(res.totalWin) >= 5 ? 'big' : '' });
      await animateWinCountUp(res.totalWin, 420);
      sfx.win(res.cascadeCount >= 3 ? 1 : 0, res.cascadeCount);
    }
    if (res.fsCoords.length >= 3) {
      spinsLeft += 4; totalSpins += 4;
      showToast('RAGNAROK RETRIGGER!', '+4 Ragnarok Free Spins added!');
    }
    if (hasP1() && res.orbCoords.length >= 6) {
      bonusTotal += await runValhallaHoardBonus(res.orbCoords, stake);
    }
    dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;
    uiHooks.updateHud();
    await sleep(Math.round(310 / (getMotorMult() * getBonusSpeed())));
  }
  hideCascadeMultPill();

  state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
  advanceBounty('freeSpins', 1);
  runtime.activeRuneSpots = null;
  runtime.activeFeatureMask = 0;
  uiHooks.updateVesselsUI();

  const hit = recordPrestigeTierWin(bonusTotal, { skipHistory: true });
  recordBigHit('bonus', 'Ragnarok Free Spins', bonusTotal);
  sfx.win(2, runtime.hotStreak); spawnCoinShower(46);
  await showCabinetOverlay({
    kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : `${spinsPlayed} RAGNAROK SPINS COMPLETE`,
    title: 'VALHALLA TRIUMPH!',
    amount: `+${fmtNum(bonusTotal)} Rn`, sub: 'Persistent Rune Multiplier Gold added to your Longhall!',
    btnText: 'RETURN TO ASGARD', autoMs: 2500, tierCls: hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Ragnarok Free Spins completed (+${fmtNum(bonusTotal)} Rn)!`);
  resetBaseModeHeader();
  return bonusTotal;
}

async function runNineRealmsWheelBonus(stake) {
  const h = eraHelpers();
  const jp = E.NORSE_JACKPOTS;
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  const jpScale = h.jackpotMult * (h.p3Scale || 1) * 0.55;
  await playNineRealmsYggdrasilTrigger();
  const segments = [
    { label: '55× RUNIC GOLD',    shortTop: '55×',   shortSub: 'RUNES',    angle: 30,  kind: 'cash', mult: 55 },
    { label: 'MINI JACKPOT',      shortTop: 'MINI',  shortSub: 'JACKPOT',  angle: 90,  kind: 'jp',   tier: 'MINI' },
    { label: '110× RUNIC GOLD',   shortTop: '110×',  shortSub: 'RUNES',    angle: 150, kind: 'cash', mult: 110 },
    { label: 'MINOR JACKPOT',     shortTop: 'MINOR', shortSub: 'JACKPOT',  angle: 210, kind: 'jp',   tier: 'MINOR' },
    { label: 'SUPER RAGNAROK FS', shortTop: 'SUPER', shortSub: 'RAGNAROK', angle: 270, kind: 'fs' },
    { label: 'MAJOR JACKPOT',     shortTop: 'MAJOR', shortSub: 'JACKPOT',  angle: 330, kind: 'jp',   tier: 'MAJOR' },
  ];
  const weights = [15, 17, 16, 18, 19, 15];
  const roll = csprngInt(100);
  let acc = 0, pickIdx = 0;
  for (let i = 0; i < weights.length; i++) { acc += weights[i]; if (roll < acc) { pickIdx = i; break; } }
  const chosen = segments[pickIdx];
  const ringMult = E.rollBonusRingMult();

  if (state.fastBonusOn) {
    let won = 0;
    if (chosen.kind === 'cash') won = chosen.mult * h.bonusPayMult * ps * ringMult * stake;
    else if (chosen.kind === 'jp') { won = (jp[chosen.tier].seed + (state.progMults[chosen.tier] || 0)) * jpScale * ringMult * stake; state.progMults[chosen.tier] = 0; }
    else won = await runRagnarokFreeSpins(stake, ringMult, `YGGDRASIL SUPER RAGNAROK (+${ringMult} FS)`);
    if (chosen.kind !== 'fs') {
      awardCredits(won, { popup: true, popupText: `YGGDRASIL ${ringMult}× +${fmtNum(won)}!`, popupCls: 'big' });
      recordBigHit('bonus', `Nine Realms (${ringMult}× ${chosen.label})`, won);
      checkAutoSmartStop('onBonus', `Nine Realms Wheel completed (+${fmtNum(won)} Rn)!`);
    }
    state.runFeats.wheels = (state.runFeats.wheels || 0) + 1;
    advanceBounty('wheelBonus', 1);
    uiHooks.updateHud();
    return won;
  }

  await runDualConcentricWheelUI({
    eraKey: 'norse',
    kicker: 'YGGDRASIL WORLD TREE · PRESTIGE III',
    title: 'DUAL NINE REALMS WHEEL',
    sub: 'Outer Nine Realms Wheel × Counter-Rotating Inner 2×–5× Bifrost Ring!',
    btnLabel: 'SPIN NINE REALMS WHEEL',
    segments, chosen, ringMult,
    revealLine: chosen.kind === 'fs'
      ? `THE WORLD TREE GRANTS: SUPER RAGNAROK (+${ringMult} EXTRA FS)!`
      : `THE WORLD TREE GRANTS: ${ringMult}× ${chosen.label}!`,
  });

  state.runFeats.wheels = (state.runFeats.wheels || 0) + 1;
  advanceBounty('wheelBonus', 1);

  if (chosen.kind === 'fs') {
    return await runRagnarokFreeSpins(stake, ringMult, `YGGDRASIL SUPER RAGNAROK (+${ringMult} FS)`);
  }
  let won = 0;
  if (chosen.kind === 'cash') won = chosen.mult * h.bonusPayMult * ps * ringMult * stake;
  else { won = (jp[chosen.tier].seed + (state.progMults[chosen.tier] || 0)) * jpScale * ringMult * stake; state.progMults[chosen.tier] = 0; }
  awardCredits(won, { popup: true, popupText: `${ringMult}× ${chosen.label} +${fmtNum(won)}!`, popupCls: 'big' });
  recordBigHit('bonus', `Nine Realms: ${ringMult}× ${chosen.label}`, won);
  animateWinCountUp(won, 620);
  await showBonusTallyCard({
    kicker: `YGGDRASIL WORLD TREE · ${ringMult}× BIFROST RING`,
    title: chosen.label,
    amountVal: won, currency: 'Rn',
    sub: 'Concentric Nine Realms Wheel prize added to your Longhall treasury!',
    tierCls: chosen.tier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Nine Realms Wheel completed (+${fmtNum(won)} Rn)!`);
  uiHooks.updateHud();
  return won;
}


export {
  runNineRealmsWheelBonus,
  runRagnarokFreeSpins,
  runValhallaHoardBonus,
};
