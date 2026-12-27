import { animateVaultTasks } from './egypt.js';
import { sfx, triggerHaptic } from '../core/audio.js';
import { $, dom, runtime } from '../core/dom.js';
import { LIVE_FS_STRIPS, eraHelpers, eraId, getBonusSpeed, getEffectiveHoldHitPermille, getMotorMult, hasMastery, hasP1, scaleBonusMs } from '../core/economy.js';
import { fmtNum, rootState, state } from '../core/state.js';
import { advanceBounty, animateWinCountUp, awardCredits, getCellHeight, showToast, sleep, spawnCoinShower, triggerCabinetShake } from '../engine/fx-bounties.js';
import { animateHoldPostFx, checkAutoSmartStop, ensureMobilePlayForBonus, recordBigHit, recordPrestigeTierWin, resetBaseModeHeader, showBonusCurtain, showBonusTallyCard, showCabinetOverlay, waitForInteractiveChoice } from '../engine/overlays.js';
import { animateReelsToTarget, animateWwiiTacticalReveal, buildGrid, getOrbCreditValue, sampleStops } from '../engine/reels.js';
import { SolisEras as E } from '../eras/index.js';
import { BIT_B, csprngInt } from '../math/index.js';
import { uiHooks } from '../core/hooks.js';

/* =========================================================================
   9G. WORLD WAR II TRIGGERS & BONUSES: BATTLESHIP STRIKE, AIRBORNE FS, CONVOY, ENIGMA
   ========================================================================= */
async function playWwiiCabinetFx(kind) {
  if (document.hidden || !dom.cabinetEventFx) return;
  ensureMobilePlayForBonus();
  const durMs = scaleBonusMs(state.fastBonusOn ? 460 : (rootState.lowFx ? 440 : 980), 300);
  const durSec = (durMs / 1000).toFixed(2);
  dom.cabinetEventFx.style.setProperty('--fx-dur', `${durSec}s`);
  let inner = '';
  if (kind === 'battleship') {
    inner = `<div class="wwii-salvo-backdrop"></div><div class="bifrost-ring" style="--ring-d:0.05s;"></div><div class="bifrost-ring" style="--ring-d:0.18s;"></div>`;
    sfx.dragonRoar();
  } else if (kind === 'airborne' || kind === 'convoy') {
    inner = `<div class="wwii-radar-backdrop"></div><div class="wwii-radar-sweep"></div>`;
    sfx.vesselPop();
  } else {
    inner = `<div class="wwii-radar-backdrop"></div><div class="wwii-radar-sweep"></div><div class="bifrost-ring" style="--ring-d:0.12s;"></div>`;
    sfx.win(1, 3);
  }
  dom.cabinetEventFx.innerHTML = inner;
  dom.cabinetEventFx.classList.add('fx-active');
  triggerCabinetShake();
  await sleep(durMs);
  dom.cabinetEventFx.classList.remove('fx-active');
  dom.cabinetEventFx.innerHTML = '';
}

async function runBattleshipStrikeBonus(initCoords, stake) {
  const h = eraHelpers();
  const jp = E.WWII_JACKPOTS;
  const totalCells = 20;

  await playWwiiCabinetFx('battleship');

  if (state.fastBonusOn) {
    const res = E.simBattleshipStrikeFast(initCoords.length, h, stake, state.progMults);
    for (const tier of res.hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    if (res.hitGrand) state.stats.grands++;
    advanceBounty('vaults', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', res.hitGrand ? 'Battleship 20/20 GRAND' : 'Battleship Strike Hold & Spin', res.total);
    awardCredits(res.total, { popup: true, popupText: `BATTLESHIP +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Battleship Strike won +${fmtNum(res.total)} Wb!`);
    checkAutoSmartStop('onBonus', `Battleship Strike completed (+${fmtNum(res.total)} Wb)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const locked = {};
  const hitTiers = new Set();
  for (const pt of initCoords) {
    const p = E.drawEraOrbPrize('wwii', hasMastery());
    if (p.tier) hitTiers.add(p.tier);
    locked[`${pt.col},${pt.row}`] = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, role: 'BOND', mod: null };
  }

  const livesState = { maxLives: h.holdStartLives };
  let lives = livesState.maxLives;
  const hitPermille = getEffectiveHoldHitPermille(h);
  const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
  const bondSvg = E.getEraSymbolSVG('wwii', 'BOND');

  await showCabinetOverlay({
    kicker: '6+ GOLD WAR BONDS LANDED', title: 'BATTLESHIP STRIKE HOLD & SPIN',
    amount: `${Object.keys(locked).length} / 20 LOCKED`,
    sub: `${livesState.maxLives} Respins — Battleship Salvo, Radar Targeter, Parachute Supply & Enigma Crate! Fill 20/20 for VICTORY GRAND!`,
    btnText: 'FIRE BROADSIDES', autoMs: 2200, tierCls: 'tier-mega',
  });

  dom.modeBadge.textContent = 'BATTLESHIP H&S';
  dom.modeInfo.textContent = `Respins: ${lives}/${livesState.maxLives} · WWII Special Orbs active!`;
  dom.modeRight.textContent = `${Object.keys(locked).length} / 20 BONDS`;
  dom.vaultOverlay.classList.add('active');

  const renderBoard = (justLocked = null, boostedSet = null) => {
    let html = '';
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 5; c++) {
        const k = `${c},${r}`, item = locked[k];
        if (item) {
          const spCls = item.specialId ? ' era-special-orb' : '';
          const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
          const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
          const jl = justLocked && justLocked.has(k) ? ' just-locked' : '';
          const bf = boostedSet && boostedSet.has(k) ? ' salvo-struck' : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('wwii', item.specialId) : bondSvg;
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
    const isSusp = lives === 1 || cntNow >= 18;
    dom.modeInfo.textContent = isSusp
      ? `FINAL SALVO! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to VICTORY GRAND!`
      : `Respins: ${lives}/${livesState.maxLives} · War Bonds & Naval Specials...`;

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
            const sp = E.drawEraHoldSpecial('wwii', livesState.maxLives < 5);
            const res = E.resolveEraHoldSpecial('wwii', sp, c, r, 5, 4, locked, stake * (h.patronOrbMult || 1), h, livesState, jp, state.progMults);
            item = res.item;
            if (item.tier) hitTiers.add(item.tier);
            for (const tk of res.targets) boostedSet.add(tk);
            specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
            specialMsg = res.hudMsg;
          } else {
            const p = E.drawEraOrbPrize('wwii', hasMastery());
            if (p.tier) hitTiers.add(p.tier);
            item = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, role: 'BOND', mod: null };
          }
          locked[k] = item;
          newlyLocked.add(k);
        }

        const fillerCnt = (isSusp ? 9 : 5) + c * 2;
        let trackHtml = '';
        if (didHit) {
          const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('wwii', item.specialId) : bondSvg;
          trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
        } else {
          trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
        }
        for (let f = 0; f < fillerCnt; f++) {
          trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? bondSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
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
    await animateHoldPostFx({ eraKey: 'wwii', locked, newlyLocked, boostedSet, cols: 5, rows: 4, hitTiers, specialEvents });
    dom.modeRight.textContent = `${Object.keys(locked).length} / 20 BONDS`;
    await sleep(Math.round(330 / (getMotorMult() * getBonusSpeed())));
  }

  let total = Object.values(locked).reduce((a, x) => a + x.val, 0);
  const lockedCnt = Object.keys(locked).length;
  const hitGrand = lockedCnt >= totalCells;
  if (hitGrand) {
    const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
    total = total * 1.5 + (jp.GRAND.seed * superSeedBoost + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale(eraId()) * stake;
    hitTiers.add('GRAND');
    showToast('20/20 VICTORY GRAND JACKPOT!', `1.5× Full Board + GRAND! Won +${fmtNum(total)} Wb!`);
  } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
    total *= 1.35;
  }
  for (const tier of hitTiers) state.progMults[tier] = 0;
  state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
  if (hitGrand) state.stats.grands++;
  advanceBounty('vaults', 1);

  const hit = recordPrestigeTierWin(total, { skipHistory: true });
  recordBigHit('bonus', hitGrand ? 'Battleship 20/20 GRAND' : 'Battleship Strike Hold & Spin', total);
  awardCredits(total, { popup: true, popupText: `BATTLESHIP +${fmtNum(total)}!`, popupCls: 'big' });
  animateWinCountUp(total, 680);
  sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : 38);

  await showBonusTallyCard({
    kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'BATTLESHIP STRIKE COMPLETE',
    title: `${lockedCnt} GOLD WAR BONDS SECURED`,
    amountVal: total, currency: 'Wb', sub: 'Allied War Bonds added to your Operation Victory treasury!',
    btnText: 'COLLECT', autoMs: 2500, tierCls: hitGrand || hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
  });
  dom.vaultOverlay.classList.remove('active');
  checkAutoSmartStop('onBonus', `Battleship Strike completed (+${fmtNum(total)} Wb)!`);
  uiHooks.updateHud();
  return total;
}

async function runAirborneFreeSpins(stake, bonusSpins = 0, seedLocks = null, title = 'AIRBORNE ASSAULT FREE SPINS') {
  const h = eraHelpers();
  await playWwiiCabinetFx('airborne');

  if (state.fastBonusOn) {
    const res = E.simAirborneFsFast(LIVE_FS_STRIPS, h, stake, state.progMults, bonusSpins, seedLocks);
    state.stats.vesselPops = (state.stats.vesselPops || 0) + 1;
    state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', `${title} (${res.lockCount} Radar Locks)`, res.total);
    awardCredits(res.total, { popup: true, popupText: `AIRBORNE FS +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Airborne FS won +${fmtNum(res.total)} Wb!`);
    checkAutoSmartStop('onBonus', `Airborne FS completed (+${fmtNum(res.total)} Wb)!`);
    uiHooks.updateHud();
    return res.total;
  }

  let spinsLeft = h.baseFsSpins + bonusSpins;
  let totalSpins = spinsLeft;
  let radarLocks = seedLocks
    ? { ...seedLocks }
    : (h.volatility === 'extreme' ? { '1,1': 4, '2,2': 4, '3,1': 4 } : { '1,1': 2, '3,2': 2 });
  let totalBonusWin = 0;
  runtime.activeFeatureMask = BIT_B;
  uiHooks.updateVesselsUI();

  await showCabinetOverlay({
    kicker: 'AIRBORNE DROP ZONE CLEARED!', title,
    amount: `${spinsLeft} FREE SPINS`,
    sub: h.volatility === 'extreme' && !seedLocks
      ? 'OVERLORD HUNT BOOST: 3 Tactical Radar Crosshairs start pre-locked at 4× and upgrade up to 16× while Paratrooper Wilds drop!'
      : 'Tactical Radar Crosshairs STAY LOCKED and upgrade 2× → 4× → 8× → 16× while Paratrooper Wilds drop onto the grid!',
    btnText: 'LAUNCH AIRBORNE', autoMs: 2200, tierCls: 'tier-mega',
  });

  dom.modeBadge.className = 'mode-pill fs-pill';
  dom.modeBadge.textContent = 'AIRBORNE FS';

  let guard = 0;
  while (spinsLeft > 0 && guard < 120) {
    spinsLeft--; guard++;
    const lockCnt = Object.keys(radarLocks).length;
    dom.modeInfo.textContent = `Spin ${guard} of ${totalSpins} · ${lockCnt}/7 Radar Locks · Bonus: ${fmtNum(totalBonusWin)} Wb`;
    dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${lockCnt} Locks`;

    const stops = sampleStops(LIVE_FS_STRIPS);
    const rawGrid = buildGrid(LIVE_FS_STRIPS, stops);
    const orbPrizes = {};
    if (hasP1()) {
      for (let c = 0; c < 5; c++) for (let r = 0; r < 4; r++) if (rawGrid[c][r] === 'BOND') orbPrizes[`${c},${r}`] = E.drawEraOrbPrize('wwii', hasMastery());
    }
    await animateReelsToTarget(LIVE_FS_STRIPS, stops, rawGrid, orbPrizes, h.wildMult, stake);

    const ev = E.evaluateWwiiGrid(rawGrid, h, h.bonusPayMult * 4.2, stake, { persistentLocks: radarLocks, isFs: true });
    radarLocks = ev.radarLocks;
    await animateWwiiTacticalReveal(ev, orbPrizes, h.wildMult, stake);
    runtime.currentGrid = ev.resolvedGrid.map((col) => [...col]);

    if (ev.totalWin > 0) {
      totalBonusWin += ev.totalWin;
      awardCredits(ev.totalWin, { popup: ev.totalWin >= stake * 15, popupCls: 'big' });
      dom.winTickerMsg.textContent = `AIRBORNE SPIN ${guard} OF ${totalSpins}: +${fmtNum(ev.totalWin)} Wb!`;
      await animateWinCountUp(ev.totalWin, 360);
    }
    if (ev.blitzCoords.length >= 3) {
      spinsLeft += 4; totalSpins += 4;
      sfx.vesselPop();
      showToast('AIRBORNE RETRIGGER!', '+4 Extra Airborne Assault Free Spins!');
    }
    if (hasP1() && ev.bondCoords.length >= 6) {
      totalBonusWin += await runBattleshipStrikeBonus(ev.bondCoords, stake);
      dom.modeBadge.className = 'mode-pill fs-pill';
      dom.modeBadge.textContent = 'AIRBORNE FS';
    }
    dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${Object.keys(radarLocks).length} Locks`;
    await sleep(Math.round(240 / getBonusSpeed()));
  }

  runtime.activeFeatureMask = 0;
  uiHooks.updateVesselsUI();
  resetBaseModeHeader();
  state.stats.vesselPops = (state.stats.vesselPops || 0) + 1;
  state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
  advanceBounty('freeSpins', 1);
  const hit = recordPrestigeTierWin(totalBonusWin, { skipHistory: true });
  recordBigHit('bonus', `${title} (${Object.keys(radarLocks).length} Radar Locks)`, totalBonusWin);
  sfx.win(2, 4); spawnCoinShower(42);
  await showCabinetOverlay({
    kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'AIRBORNE ASSAULT COMPLETE',
    title: `${Object.keys(radarLocks).length} RADAR CROSSHAIRS LOCKED`,
    amount: `+${fmtNum(totalBonusWin)} Wb`, sub: `Total War Bonds won across ${guard} Airborne Spins!`,
    btnText: 'COLLECT', autoMs: 2400, tierCls: hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Airborne FS completed (+${fmtNum(totalBonusWin)} Wb)!`);
  uiHooks.updateHud();
  return totalBonusWin;
}

async function runConvoyEscortBonus(stake) {
  const h = eraHelpers();
  const jp = E.WWII_JACKPOTS;
  await playWwiiCabinetFx('convoy');

  if (state.fastBonusOn) {
    const res = E.simConvoyEscortFast(LIVE_FS_STRIPS, h, stake, state.progMults);
    if (res.tier !== 'SUPER_FS') state.progMults[res.tier] = 0;
    state.runFeats.convoys = (state.runFeats.convoys || 0) + 1;
    advanceBounty('convoys', 1);
    recordBigHit('bonus', `Convoy Escort · ${res.tier} (${res.ringMult}×)`, res.total);
    awardCredits(res.total, { popup: true, popupText: `CONVOY +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    sfx.win(2, 3);
    checkAutoSmartStop('onBonus', `Atlantic Convoy completed (+${fmtNum(res.total)} Wb)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const ringMult = E.rollBonusRingMult();
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  const baseWaves = [20, 42, 82];
  const clearOdds = [74, 62, 46];
  let waveMult = 0, cleared = 0;

  await showBonusCurtain('ATLANTIC FLEET ESCORT · PRESTIGE III', 'NAVAL CONVOY SONAR WAVES', 'wwii');
  ensureMobilePlayForBonus('interactive', 'CONVOY ESCORT READY');
  runtime.overlayAllowBackdrop = false;
  dom.overlayCard.className = 'overlay-card tier-mega';
  dom.ovKicker.textContent = 'ATLANTIC FLEET ESCORT!';
  dom.ovTitle.textContent = 'NAVAL CONVOY SONAR WAVES';
  dom.ovAmount.style.display = 'none';
  dom.ovSub.textContent = 'Issue Fleet Orders across 3 Sonar Sectors for Massive War Bond Cargo & Fleet Jackpots (or Super Airborne FS)!';
  dom.ovBtn.style.display = 'none';
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

  dom.ovCustomArea.innerHTML = `
    <div class="stage-svg-box stage-wwii">
      <svg viewBox="0 0 360 112" class="stage-scene-svg">
        <rect x="0" y="0" width="360" height="112" fill="#071a18"/>
        <circle cx="180" cy="56" r="48" fill="none" stroke="rgba(120,245,168,0.22)" stroke-width="1.2"/>
        <circle cx="180" cy="56" r="28" fill="none" stroke="rgba(120,245,168,0.18)" stroke-width="1"/>
        <line x1="0" y1="56" x2="360" y2="56" stroke="rgba(120,245,168,0.14)"/>
        <line x1="120" y1="0" x2="120" y2="112" stroke="rgba(120,245,168,0.14)" stroke-dasharray="4 4"/>
        <line x1="240" y1="0" x2="240" y2="112" stroke="rgba(120,245,168,0.14)" stroke-dasharray="4 4"/>
        <g id="convoyShips" class="svg-racer-node" transform="translate(46, 56)">
          <polygon points="-22,6 18,6 26,-2 -18,-2" fill="#94a3b8" stroke="#8cf5a2" stroke-width="1.4"/>
          <rect x="-8" y="-10" width="12" height="8" fill="#cbd5e1"/>
          <line x1="-2" y1="-10" x2="-2" y2="-17" stroke="#8cf5a2" stroke-width="1.5"/>
        </g>
        <g id="convoySplash" opacity="0" transform="translate(180, 56)">
          <circle cx="0" cy="0" r="18" fill="none" stroke="#8cf5a2" stroke-width="2.5"/>
          <circle cx="0" cy="0" r="9" fill="rgba(140,245,162,0.35)"/>
        </g>
        <text x="328" y="22" text-anchor="middle" fill="#82d8ff" font-size="9" font-weight="800" font-family="monospace">PORT</text>
      </svg>
      <div class="joust-rounds-strip" style="margin-top:4px;">
        <div id="convoyW0" class="joust-rd-pill">SECTOR 1</div>
        <div id="convoyW1" class="joust-rd-pill">SECTOR 2</div>
        <div id="convoyW2" class="joust-rd-pill">SECTOR 3</div>
      </div>
    </div>
    <div id="convoyRingPill" class="ring-mult-pill locked">COMMAND RING: ${ringMult}× LOCKED!</div>
    <div id="convoyTacticRow" class="tactic-choice-row">
      <button class="tactic-btn" data-t="evade" type="button"><strong>ZIG-ZAG EVADE</strong><span>+14% Clear · 1.0×</span></button>
      <button class="tactic-btn" data-t="depth" type="button"><strong>DEPTH CHARGE</strong><span>Balanced · 1.4× Cargo</span></button>
      <button class="tactic-btn" data-t="flank" type="button"><strong>FLANK SPEED</strong><span>Risky · 1.85× Cargo</span></button>
    </div>
    <div id="convoyAutoHint" class="auto-pick-hint"></div>`;

  const tacticBtns = Array.from(dom.ovCustomArea.querySelectorAll('.tactic-btn'));
  const hintEl = $('convoyAutoHint');
  const shipNode = $('convoyShips'), splashNode = $('convoySplash');

  for (let w = 0; w < 3; w++) {
    dom.ovSub.textContent = `SONAR SECTOR ${w + 1} OF 3 — Issue your Escort Fleet Order!`;
    tacticBtns.forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
    const choice = await waitForInteractiveChoice(
      tacticBtns.map((el) => ({ el, value: el.dataset.t })),
      { defaultIndex: 1, hintEl, countdownMs: 1100 }
    );
    tacticBtns.forEach((b) => { b.disabled = true; if (b.dataset.t === choice) b.classList.add('picked'); });

    const oddsDelta = choice === 'evade' ? 14 : choice === 'flank' ? -6 : 4;
    const cargoScale = choice === 'flank' ? 1.85 : choice === 'depth' ? 1.40 : 1.0;
    const gain = Math.round(baseWaves[w] * cargoScale);
    waveMult += gain;
    const ok = csprngInt(100) < Math.min(94, Math.max(28, clearOdds[w] + oddsDelta));
    if (ok) cleared++;

    const sx = 110 + w * 98;
    if (shipNode) shipNode.setAttribute('transform', `translate(${sx}, 56)`);
    sfx.radarPing();
    await sleep(scaleBonusMs(260, 100));
    if (splashNode) {
      splashNode.setAttribute('transform', `translate(${sx + 16}, 56)`);
      splashNode.setAttribute('opacity', '1');
    }
    if (choice === 'depth') sfx.artillerySalvo();
    const pill = $(`convoyW${w}`);
    if (pill) {
      pill.className = `joust-rd-pill ${ok ? 'won' : 'lost'}`;
      pill.textContent = ok ? `S${w + 1} CLEAR +${gain}×` : `S${w + 1} +${gain}×`;
    }
    sfx.win(ok ? 1 : 0, w + 2);
    await sleep(scaleBonusMs(480, 180));
    if (splashNode) splashNode.setAttribute('opacity', '0');
  }

  const convoyCash = waveMult * h.bonusPayMult * ps * ringMult * stake;
  const superFs = cleared === 3 && csprngInt(100) < 25;
  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';

  state.runFeats.convoys = (state.runFeats.convoys || 0) + 1;
  advanceBounty('convoys', 1);

  if (superFs) {
    awardCredits(convoyCash, { popup: true });
    const fsWon = await runAirborneFreeSpins(stake, ringMult, { '1,1': 4, '2,2': 4, '3,1': 4 }, 'SUPER AIRBORNE FS (3× 4× LOCKS)');
    const tot = convoyCash + fsWon;
    recordBigHit('bonus', `Convoy Escort → Super Airborne FS`, tot);
    checkAutoSmartStop('onBonus', `Convoy + Super Airborne FS (+${fmtNum(tot)} Wb)!`);
    return tot;
  }

  const tier = cleared === 3 ? (csprngInt(100) < 12 ? 'GRAND' : 'MAJOR') : cleared === 2 ? (csprngInt(100) < 44 ? 'MAJOR' : 'MINOR') : cleared === 1 ? 'MINOR' : 'MINI';
  const jpWin = (jp[tier].seed + (state.progMults[tier] || 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
  state.progMults[tier] = 0;
  const total = convoyCash + jpWin;
  awardCredits(total, { popup: true, popupText: `CONVOY ${tier} +${fmtNum(total)}!`, popupCls: 'big' });
  recordBigHit('bonus', `Convoy Escort · ${tier} (${ringMult}×)`, total);
  animateWinCountUp(total, 640);
  sfx.win(2, 4);
  await showBonusTallyCard({
    kicker: `${cleared}/3 SECTORS CLEARED · ${ringMult}× COMMAND RING`,
    title: `${tier} FLEET JACKPOT!`,
    amountVal: total, currency: 'Wb',
    sub: `Convoy Cargo (+${waveMult}×) & ${tier} Fleet Jackpot secured!`,
    tierCls: tier === 'GRAND' || tier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Atlantic Convoy completed (+${fmtNum(total)} Wb)!`);
  uiHooks.updateHud();
  return total;
}

async function runEnigmaCipherBonus(stake) {
  const h = eraHelpers();
  const jp = E.WWII_JACKPOTS;
  await playWwiiCabinetFx('enigma');

  if (state.fastBonusOn) {
    const res = E.simEnigmaCipherFast(h, stake, state.progMults);
    state.progMults[res.chestTier] = 0;
    state.runFeats.enigmas = (state.runFeats.enigmas || 0) + 1;
    recordBigHit('bonus', `Enigma Cipher + ${res.chestTier}`, res.total);
    awardCredits(res.total, { popup: true, popupText: `ENIGMA +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    sfx.win(2, 3);
    checkAutoSmartStop('onBonus', `Enigma Codebreaker completed (+${fmtNum(res.total)} Wb)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const ps = (h.payShare || 1) * (h.p4Scale || 1);
  let total = 0, intelSum = 0;
  let wonTier = 'MINOR';
  const word = ['V', 'I', 'C', 'T', 'O', 'R', 'Y'];
  const rotorLetters = ['A', 'M', 'Z'];
  const rotorLocked = [false, false, false];

  await showBonusCurtain('BLETCHLEY PARK · PRESTIGE IV', 'ENIGMA 3-ROTOR MACHINE', 'wwii');
  ensureMobilePlayForBonus('interactive', 'ENIGMA MACHINE READY');
  runtime.overlayAllowBackdrop = false;
  dom.overlayCard.className = 'overlay-card tier-mega';
  dom.ovKicker.textContent = 'BLETCHLEY PARK · INTERACTIVE ENIGMA';
  dom.ovTitle.textContent = 'SPIN ALL 3 BRASS ROTORS!';
  dom.ovBtn.style.display = 'none';
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

  for (let step = 0; step < 3; step++) {
    const litCount = step === 0 ? 0 : step === 1 ? 2 : 5;
    dom.ovAmount.style.display = 'block';
    dom.ovAmount.textContent = total > 0 ? `+${fmtNum(total)} Wb` : `ROTOR ${step + 1} OF 3 READY`;
    dom.ovSub.textContent = 'Click any unlocked Brass Rotor drum to spin its cipher teeth & illuminate the ULTRA Victory Lampboard!';
    dom.ovCustomArea.innerHTML = `
      <div class="enigma-machine-chassis">
        <div class="enigma-lampboard">${word.map((ch, idx) => `<span class="enigma-lamp${idx < litCount ? ' lit' : ''}">${ch}</span>`).join('')}</div>
        <div class="enigma-rotors-row">
          ${[0, 1, 2].map((rIdx) => `
            <button class="enigma-rotor-btn${rotorLocked[rIdx] ? ' locked' : ''}" data-enigma-rotor="${rIdx}" type="button" ${rotorLocked[rIdx] ? 'disabled' : ''}>
              <span class="rotor-lbl">ROTOR ${['I', 'II', 'III'][rIdx]}</span>
              <span id="enigmaDrum${rIdx}" class="rotor-window">${rotorLetters[rIdx]}</span>
              <span class="rotor-sub">${rotorLocked[rIdx] ? 'DECODED ✓' : 'SPIN DRUM'}</span>
            </button>`).join('')}
        </div>
      </div>
      <div id="enigmaAutoHint" class="auto-pick-hint"></div>`;

    const openBtns = Array.from(dom.ovCustomArea.querySelectorAll('[data-enigma-rotor]:not([disabled])'));
    const pickRotor = await waitForInteractiveChoice(
      openBtns.map((el) => ({ el, value: Number(el.dataset.enigmaRotor) })),
      { defaultIndex: 0, hintEl: $('enigmaAutoHint'), countdownMs: 1100 }
    );
    openBtns.forEach((b) => { b.disabled = true; });
    const drumEl = $(`enigmaDrum${pickRotor}`);
    const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (let t = 0; t < 5; t++) {
      sfx.enigmaClack();
      if (drumEl) drumEl.textContent = alpha[csprngInt(26)];
      await sleep(scaleBonusMs(70, 35));
    }
    rotorLetters[pickRotor] = ['V', 'U', 'W'][pickRotor];
    if (drumEl) drumEl.textContent = rotorLetters[pickRotor];
    rotorLocked[pickRotor] = true;
    const m = 36 + csprngInt(56);
    intelSum += m;
    total += m * h.bonusPayMult * ps * stake;
    sfx.enigmaKey(); triggerHaptic(16);
    dom.ovAmount.textContent = `+${fmtNum(total)} Wb (+${m}×)`;
    await sleep(scaleBonusMs(420, 150));
  }

  const r = csprngInt(100);
  wonTier = r < 20 ? 'MINI' : r < 62 ? 'MINOR' : r < 90 ? 'MAJOR' : 'GRAND';
  const jpWin = (jp[wonTier].seed + (state.progMults[wonTier] || 0)) * h.jackpotMult * 2.1 * stake;
  state.progMults[wonTier] = 0;
  total += jpWin;
  sfx.radarPing(); sfx.win(2, 4); triggerCabinetShake();

  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';

  state.runFeats.enigmas = (state.runFeats.enigmas || 0) + 1;
  awardCredits(total, { popup: true, popupText: `ENIGMA ${wonTier} +${fmtNum(total)}!`, popupCls: 'big' });
  recordBigHit('bonus', `Enigma Cipher + ${wonTier}`, total);
  animateWinCountUp(total, 650);
  await showBonusTallyCard({
    kicker: `VICTORY CIPHER DECODED · ${intelSum}× ULTRA INTEL`,
    title: `${wonTier} SUPREME COMMAND JACKPOT!`,
    amountVal: total, currency: 'Wb',
    sub: `3 Enigma Rotors + 2.1× ${wonTier} Allied Jackpot added to your treasury!`,
    tierCls: wonTier === 'GRAND' || wonTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Enigma Codebreaker completed (+${fmtNum(total)} Wb)!`);
  uiHooks.updateHud();
  return total;
}


export {
  playWwiiCabinetFx,
  runAirborneFreeSpins,
  runBattleshipStrikeBonus,
  runConvoyEscortBonus,
  runEnigmaCipherBonus,
};
