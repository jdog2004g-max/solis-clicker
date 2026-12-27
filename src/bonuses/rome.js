import { animateVaultTasks } from './egypt.js';
import { sfx } from '../core/audio.js';
import { $, dom, runtime } from '../core/dom.js';
import { LIVE_FS_STRIPS, eraHelpers, eraId, getBonusSpeed, getEffectiveHoldHitPermille, getMotorMult, getPrestigeWinPct, hasMastery, hasP1, scaleBonusMs } from '../core/economy.js';
import { fmtNum, state } from '../core/state.js';
import { advanceBounty, animateWinCountUp, awardCredits, getCellHeight, showToast, sleep, spawnCoinShower, triggerCabinetShake } from '../engine/fx-bounties.js';
import { animateHoldPostFx, checkAutoSmartStop, ensureMobilePlayForBonus, recordBigHit, recordPrestigeTierWin, showBonusCurtain, showBonusTallyCard, resetBaseModeHeader, showCabinetOverlay, waitForInteractiveChoice } from '../engine/overlays.js';
import { animateReelsToTarget, animateRomeDuelReveal, buildGrid, formatWaysCallout, getOrbCreditValue, playCaesarTriumphTrigger, playChariotRaceTrigger, playColosseumBattleTrigger, renderStaticGrid, sampleStops } from '../engine/reels.js';
import { SolisEras as E } from '../eras/index.js';
import { BIT_B, csprngInt } from '../math/index.js';
import { uiHooks } from '../core/hooks.js';

/* =========================================================================
   9C. ANCIENT ROME BONUSES: CAESAR TRIUMPH, COLOSSEUM FS, CHARIOT RACE
   ========================================================================= */
async function runCaesarTriumphBonus(initCoords, stake) {
  const h = eraHelpers();
  const jp = E.ROME_JACKPOTS;
  const totalCells = 20;

  await playCaesarTriumphTrigger();

  if (state.fastBonusOn) {
    const res = E.simCaesarTriumphFast(initCoords.length, h, stake, state.progMults);
    for (const tier of res.hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    if (res.hitGrand) state.stats.grands++;
    advanceBounty('vaults', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', res.hitGrand ? 'Caesar 20/20 GRAND' : 'Caesar’s Triumph', res.total);
    awardCredits(res.total, { popup: true, popupText: `TRIUMPH +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Caesar’s Triumph won +${fmtNum(res.total)} Dn!`);
    checkAutoSmartStop('onBonus', `Caesar’s Triumph completed (+${fmtNum(res.total)} Dn)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const locked = {}; // "c,r" -> { val, tier, role, mod }
  const hitTiers = new Set();
  for (const pt of initCoords) {
    const p = E.drawEraOrbPrize('rome', hasMastery());
    if (p.tier) hitTiers.add(p.tier);
    locked[`${pt.col},${pt.row}`] = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, role: 'COIN', mod: null };
  }

  const livesState = { maxLives: h.holdStartLives };
  let lives = livesState.maxLives;
  const hitPermille = getEffectiveHoldHitPermille(h);
  const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
  const coinSvg = E.getEraSymbolSVG('rome', 'DENARIUS');

  sfx.vesselPop(); triggerCabinetShake();
  await showCabinetOverlay({
    kicker: '6+ IMPERIAL DENARII LANDED', title: 'CAESAR’S TRIUMPH HOLD & UPGRADE',
    amount: `${Object.keys(locked).length} / 20 LOCKED`,
    sub: `${livesState.maxLives} Respins — Centurion Tax, Gladiator Duel, Legion Banner, Emperor Laurel & Imperial Vault!`,
    btnText: 'HAIL CAESAR', autoMs: 2200, tierCls: 'tier-mega',
  });

  dom.modeBadge.textContent = 'CAESAR TRIUMPH';
  dom.modeInfo.textContent = `Respins: ${lives}/${livesState.maxLives} · Roman Special Coins active!`;
  dom.modeRight.textContent = `${Object.keys(locked).length} / 20 COINS`;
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
          const bf = boostedSet && boostedSet.has(k) ? ' mod-boost-flash' : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('rome', item.specialId) : coinSvg;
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
    const isSusp = lives === 1 || cntNow >= 18;
    dom.modeInfo.textContent = isSusp
      ? `FINAL TENSION! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to CAESAR GRAND!`
      : `Respins: ${lives}/${livesState.maxLives} · Flying Denarii & Imperial Specials...`;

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
            const sp = E.drawEraHoldSpecial('rome', livesState.maxLives < 5);
            const res = E.resolveEraHoldSpecial('rome', sp, c, r, 5, 4, locked, stake * (h.patronOrbMult || 1), h, livesState, jp, state.progMults);
            item = res.item;
            if (item.tier) hitTiers.add(item.tier);
            for (const tk of res.targets) boostedSet.add(tk);
            specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
            specialMsg = res.hudMsg;
          } else {
            const p = E.drawEraOrbPrize('rome', hasMastery());
            if (p.tier) hitTiers.add(p.tier);
            item = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, role: 'COIN', mod: null };
          }
          locked[k] = item;
          newlyLocked.add(k);
        }

        const fillerCnt = (isSusp ? 9 : 5) + c * 2;
        let trackHtml = '';
        if (didHit) {
          const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('rome', item.specialId) : coinSvg;
          trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
        } else {
          trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
        }
        for (let f = 0; f < fillerCnt; f++) {
          trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? coinSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
        }
        cellEl.classList.toggle('vault-suspense', isSusp);
        cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
        const trackEl = cellEl.firstElementChild;
        const startY = -fillerCnt * cellH;
        trackEl.style.transform = `translateY(${Math.round(startY)}px)`;
        const durMs = ((isSusp ? 740 : 450) + c * 95 + r * 30) / (getMotorMult() * getBonusSpeed());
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
    await animateHoldPostFx({ eraKey: 'rome', locked, newlyLocked, boostedSet, cols: 5, rows: 4, hitTiers, specialEvents });
    dom.modeRight.textContent = `${Object.keys(locked).length} / 20 COINS`;
    await sleep(Math.round(350 / (getMotorMult() * getBonusSpeed())));
  }

  let total = Object.values(locked).reduce((a, x) => a + x.val, 0);
  const lockedCnt = Object.keys(locked).length;
  const hitGrand = lockedCnt >= totalCells;
  if (hitGrand) {
    const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
    total = total * 1.5 + (jp.GRAND.seed * superSeedBoost + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale(eraId()) * stake;
    hitTiers.add('GRAND');
    showToast('20/20 CAESAR GRAND JACKPOT!', `1.5× Full Board + GRAND! Won +${fmtNum(total)} Dn!`);
  } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
    total *= 1.35;
  }
  for (const tier of hitTiers) state.progMults[tier] = 0;
  state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
  if (hitGrand) state.stats.grands++;
  advanceBounty('vaults', 1);

  const hit = recordPrestigeTierWin(total, { skipHistory: true });
  recordBigHit('bonus', hitGrand ? 'Caesar 20/20 GRAND' : 'Caesar’s Triumph', total);
  awardCredits(total, { popup: true, popupText: `TRIUMPH +${fmtNum(total)}!`, popupCls: 'big' });
  animateWinCountUp(total, 700);
  sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : 36);

  await showBonusTallyCard({
    kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'CAESAR’S TRIUMPH COMPLETE',
    title: `${Object.keys(locked).length} IMPERIAL COINS CLAIMED`,
    amountVal: total, currency: 'Dn', sub: 'Roman Denarii added to your Imperial treasury!',
    btnText: 'COLLECT', autoMs: 2500, tierCls: hitGrand || hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
  });
  dom.vaultOverlay.classList.remove('active');
  checkAutoSmartStop('onBonus', `Caesar’s Triumph completed (+${fmtNum(total)} Dn)!`);
  uiHooks.updateHud();
  return total;
}

async function runColosseumFreeSpins(stake) {
  const h = eraHelpers();
  await playColosseumBattleTrigger();
  if (state.fastBonusOn) {
    const res = E.simColosseumFsFast(LIVE_FS_STRIPS, h, stake, state.progMults);
    state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', 'Colosseum Battle FS', res.total);
    awardCredits(res.total, { popup: true, popupText: `COLOSSEUM +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 600);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak); spawnCoinShower(36);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Colosseum Battle won +${fmtNum(res.total)} Dn!`);
    checkAutoSmartStop('onBonus', `Colosseum Battle FS completed (+${fmtNum(res.total)} Dn)!`);
    uiHooks.updateHud();
    return res.total;
  }

  let spinsLeft = h.baseFsSpins;
  let totalSpins = spinsLeft;
  let spinsPlayed = 0, bonusTotal = 0;
  const sticky = h.hasP4
    ? { '1,1': { sym: 'W_R', mult: h.volatility === 'extreme' ? 4 : 3 }, '3,2': { sym: 'W_R', mult: h.volatility === 'extreme' ? 4 : 3 } }
    : (h.volatility === 'extreme' ? { '2,1': { sym: 'W_R', mult: 4 } } : {}); // "c,r" -> { sym, mult }
  runtime.activeFeatureMask = BIT_B;
  uiHooks.updateVesselsUI();

  sfx.vesselPop(); triggerCabinetShake();
  await showCabinetOverlay({
    kicker: 'THE ARENA ROARS!', title: 'COLOSSEUM BATTLE FREE SPINS',
    amount: `${spinsLeft} FREE SPINS`,
    sub: h.hasP4
      ? 'IMPERIAL P4 BOOST: Starts with 2 guaranteed Sticky Gladiator Wilds! Duel Wilds grow +1× to +3× every spin!'
      : (h.volatility === 'extreme'
        ? 'TRIUMPH HUNT BOOST: Starts with a Sticky 4× Gladiator Wild pre-locked at center! Duel Wilds grow +1× to +3× every spin!'
        : 'Gladiator Wilds lock STICKY & duel every spin for permanent +1× to +3× multiplier growth!'),
    btnText: 'ENTER ARENA', autoMs: 2200, tierCls: 'tier-mega',
  });

  while (spinsLeft > 0 && spinsPlayed < 120) {
    spinsLeft--; spinsPlayed++;
    dom.modeBadge.textContent = 'COLOSSEUM FS';
    dom.modeInfo.textContent = `Spin ${spinsPlayed} of ${totalSpins} · Sticky Gladiators: ${Object.keys(sticky).length}/6`;
    dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;

    const upgradedKeys = [];
    for (const k of Object.keys(sticky)) {
      if (csprngInt(100) < 42) {
        sticky[k].mult = Math.min(25, sticky[k].mult + 1 + csprngInt(3));
        upgradedKeys.push(k);
      }
    }

    const stops = sampleStops(LIVE_FS_STRIPS);
    const grid = buildGrid(LIVE_FS_STRIPS, stops);
    const ev = E.evaluateRomeGrid(grid, h, h.bonusPayMult, stake, sticky);
    const orbPrizes = {};
    for (const pt of ev.denariusCoords) orbPrizes[`${pt.col},${pt.row}`] = E.drawEraOrbPrize('rome', hasMastery());

    const preSticky = {};
    for (const [k, v] of Object.entries(sticky)) preSticky[k] = { ...v };
    const clashKeys = new Set(upgradedKeys);
    for (const [k, m] of Object.entries(ev.duelMults)) {
      if (!sticky[k]) {
        clashKeys.add(k);
        if (Object.keys(sticky).length < 6) {
          const [cc, rr] = k.split(',').map(Number);
          sticky[k] = { sym: grid[cc][rr], mult: m };
        }
      }
    }

    runtime.slamBoost = 1;
    await animateReelsToTarget(LIVE_FS_STRIPS, stops, grid, orbPrizes, h.wildMult, stake, { stickyMap: preSticky });
    if (clashKeys.size > 0) {
      await animateRomeDuelReveal(ev.duelMults, grid, orbPrizes, h.wildMult, stake, {
        stickyMap: sticky, winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0, clashKeys,
        upgradedSet: new Set(upgradedKeys),
        popupLabel: upgradedKeys.length ? `SHIELD-BASH DUEL UPGRADE!` : null,
      });
    } else {
      renderStaticGrid(grid, orbPrizes, h.wildMult, stake, { winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0, duelMults: ev.duelMults, stickyMap: sticky });
    }
    if (ev.totalWin > 0) {
      bonusTotal += ev.totalWin;
      awardCredits(ev.totalWin, { popup: true, popupCls: getPrestigeWinPct(ev.totalWin) >= 5 ? 'big' : '' });
      dom.winTickerMsg.textContent = formatWaysCallout(ev.wins, 1, `STICKY ${Object.keys(sticky).length} GLADIATORS`);
      await animateWinCountUp(ev.totalWin, 420);
      sfx.win(getPrestigeWinPct(ev.totalWin) >= 5 ? 1 : 0, spinsPlayed);
    }
    if (ev.arenaCoords.length >= 3) {
      spinsLeft += 4; totalSpins += 4;
      showToast('ARENA RETRIGGER!', '+4 Colosseum Battle Spins!');
    }
    if (hasP1() && ev.denariusCoords.length >= 6) {
      bonusTotal += await runCaesarTriumphBonus(ev.denariusCoords, stake);
    }
    dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;
    uiHooks.updateHud();
    await sleep(Math.round(320 / (getMotorMult() * getBonusSpeed())));
  }

  state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
  advanceBounty('freeSpins', 1);
  runtime.activeFeatureMask = 0;
  uiHooks.updateVesselsUI();

  const hit = recordPrestigeTierWin(bonusTotal, { skipHistory: true });
  recordBigHit('bonus', 'Colosseum Battle FS', bonusTotal);
  sfx.win(2, runtime.hotStreak); spawnCoinShower(44);
  await showCabinetOverlay({
    kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : `${spinsPlayed} ARENA SPINS COMPLETE`,
    title: 'GLADIATOR VICTORY!',
    amount: `+${fmtNum(bonusTotal)} Dn`, sub: `${Object.keys(sticky).length} Sticky Gladiator Wilds dominated the Colosseum!`,
    btnText: 'RETURN TO FORUM', autoMs: 2500, tierCls: hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Colosseum Battle FS completed (+${fmtNum(bonusTotal)} Dn)!`);
  resetBaseModeHeader();
  return bonusTotal;
}

async function runChariotRaceBonus(stake) {
  const h = eraHelpers();
  const jp = E.ROME_JACKPOTS;
  const ps = (h.payShare || 1) * (h.p3Scale || 1);

  await playChariotRaceTrigger();

  if (state.fastBonusOn) {
    const res = E.simChariotRaceFast(h, stake, state.progMults);
    state.progMults[res.winnerTier] = 0;
    state.runFeats.races = (state.runFeats.races || 0) + 1;
    advanceBounty('chariotRace', 1);
    awardCredits(res.total, { popup: true, popupText: `${res.ringMult}× ${res.winnerTier} CHARIOT +${fmtNum(res.total)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Chariot Race (${res.ringMult}× ${res.winnerTier})`, res.total);
    animateWinCountUp(res.total, 600);
    sfx.win(2, 4);
    checkAutoSmartStop('onBonus', `Chariot Race completed (+${fmtNum(res.total)} Dn)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const racers = [
    { tier: 'MINI',  name: 'Emerald',  color: '#52e3a4', y: 20, w: 26 },
    { tier: 'MINOR', name: 'Sapphire', color: '#78c0ff', y: 46, w: 30 },
    { tier: 'MAJOR', name: 'Aureus',   color: '#ffd65c', y: 72, w: 30 },
    { tier: 'GRAND', name: 'Caesar',   color: '#ff6e70', y: 98, w: 14 },
  ];
  const pos = [0, 0, 0, 0];
  const ringMult = E.rollBonusRingMult();

  await showBonusCurtain('CIRCUS MAXIMUS · PRESTIGE III', 'CHARIOT JACKPOT RACE', 'rome');
  ensureMobilePlayForBonus('interactive', 'CHARIOT RACE READY');
  runtime.overlayAllowBackdrop = false;
  dom.overlayCard.className = 'overlay-card tier-mega';
  dom.ovKicker.textContent = 'CIRCUS MAXIMUS · PRESTIGE III';
  dom.ovTitle.textContent = 'CHARIOT JACKPOT RACE';
  dom.ovAmount.style.display = 'none';
  dom.ovSub.textContent = 'Call tactical maneuvers across 3 Sprints to boost Lap Payouts & push for Caesar’s GRAND Chariot!';
  dom.ovBtn.style.display = 'none';
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

  const chariotSvg = (color) => `<g class="racer-body"><rect x="-12" y="-6" width="16" height="9" rx="2" fill="${color}" stroke="#fff3c4" stroke-width="1.2"/><circle cx="-6" cy="4" r="4" fill="#3a2310" stroke="#ffd866" stroke-width="1.4"/><polygon points="4,-5 16,-2 16,3 4,2" fill="#e8c89e"/><circle cx="15" cy="-3" r="2.2" fill="#fff"/></g>`;

  dom.ovCustomArea.innerHTML = `
    <div class="stage-svg-box stage-rome">
      <svg viewBox="0 0 360 118" class="stage-scene-svg">
        <rect x="0" y="0" width="360" height="118" fill="#2a190d"/>
        <line x1="16" y1="33" x2="338" y2="33" stroke="rgba(255,216,130,0.22)" stroke-dasharray="6 4"/>
        <line x1="16" y1="59" x2="338" y2="59" stroke="rgba(255,216,130,0.22)" stroke-dasharray="6 4"/>
        <line x1="16" y1="85" x2="338" y2="85" stroke="rgba(255,216,130,0.22)" stroke-dasharray="6 4"/>
        <rect x="328" y="6" width="8" height="106" fill="#fff" opacity="0.85"/>
        <rect x="328" y="6" width="8" height="106" fill="none" stroke="#ffd866" stroke-width="1.5"/>
        ${racers.map((r, i) => `
          <text x="8" y="${r.y + 4}" fill="${r.color}" font-size="8.5" font-weight="800" font-family="monospace">${r.tier}</text>
          <g id="chDust${i}" opacity="0"><circle cx="46" cy="${r.y + 2}" r="4" fill="#d9b482"/><circle cx="38" cy="${r.y - 1}" r="3" fill="#c79b64"/></g>
          <g id="chRacer${i}" class="svg-racer-node" transform="translate(56, ${r.y})">${chariotSvg(r.color)}</g>`).join('')}
      </svg>
    </div>
    <div id="chariotRingBanner" class="ring-mult-pill">CIRCUS RING: ${ringMult}× CHAMPION MULTIPLIER LOCKED!</div>
    <div id="chTacticRow" class="tactic-choice-row">
      <button class="tactic-btn" data-t="safe" type="button"><strong>STEADY PACE</strong><span>+1.0× Lap · Balanced</span></button>
      <button class="tactic-btn" data-t="turbo" type="button"><strong>WHIP OVERDRIVE</strong><span>+1.45× Lap · Major Push</span></button>
      <button class="tactic-btn" data-t="risk" type="button"><strong>INSIDE CUT</strong><span>+1.85× Lap · Grand Surge</span></button>
    </div>
    <div id="chAutoHint" class="auto-pick-hint"></div>`;

  const chRingEl = $('chariotRingBanner');
  if (chRingEl) chRingEl.classList.add('locked');
  const tacticBtns = Array.from(dom.ovCustomArea.querySelectorAll('.tactic-btn'));
  const hintEl = $('chAutoHint');

  let winner = 0, laps = 0, tacticMultSum = 0;
  for (let leg = 0; leg < 3; leg++) {
    dom.ovSub.textContent = `SPRINT ${leg + 1} OF 3 — Pick your Circus Maximus maneuver!`;
    tacticBtns.forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
    const choice = await waitForInteractiveChoice(
      tacticBtns.map((el) => ({ el, value: el.dataset.t })),
      { defaultIndex: 1, hintEl, countdownMs: 1100 }
    );
    tacticBtns.forEach((b) => { b.disabled = true; if (b.dataset.t === choice) b.classList.add('picked'); });
    const legBoost = choice === 'risk' ? 1.85 : choice === 'turbo' ? 1.45 : 1.0;
    tacticMultSum += legBoost;
    const wMod = choice === 'risk' ? [18, 24, 34, 24] : choice === 'turbo' ? [20, 28, 34, 18] : [26, 30, 30, 14];
    const stepsThisLeg = leg === 2 ? 22 : 4;
    for (let stp = 0; stp < stepsThisLeg; stp++) {
      await sleep(scaleBonusMs(220, 80));
      laps++;
      const roll = csprngInt(100);
      let acc = 0, pick = 0;
      for (let i = 0; i < 4; i++) { acc += wMod[i]; if (roll < acc) { pick = i; break; } }
      pos[pick]++;
      sfx.reelStop(pick, pos[pick] >= 5);
      const x = 56 + (Math.min(6, pos[pick]) / 6) * 260;
      const rNode = $(`chRacer${pick}`), dNode = $(`chDust${pick}`);
      if (rNode) rNode.setAttribute('transform', `translate(${x.toFixed(1)}, ${racers[pick].y})`);
      if (dNode) { dNode.setAttribute('transform', `translate(${(x - 62).toFixed(1)}, 0)`); dNode.setAttribute('opacity', '0.75'); setTimeout(() => dNode.setAttribute('opacity', '0'), 260); }
      if (pos[pick] >= 6) { winner = pick; break; }
    }
    if (pos[winner] >= 6) break;
  }

  const winRacer = racers[winner];
  const avgTactic = Math.max(1, tacticMultSum / Math.max(1, Math.min(3, Math.ceil(laps / 4))));
  const jpWin = (jp[winRacer.tier].seed + (state.progMults[winRacer.tier] || 0)) * h.jackpotMult * 1.45 * ringMult * stake;
  const lapBonus = laps * 11.0 * avgTactic * h.bonusPayMult * ps * ringMult * stake;
  const total = jpWin + lapBonus;
  state.progMults[winRacer.tier] = 0;

  sfx.win(2, 5); triggerCabinetShake();
  dom.ovSub.textContent = `PHOTO FINISH! ${winRacer.name.toUpperCase()} (${winRacer.tier}) TAKES THE LAURELS!`;
  await sleep(scaleBonusMs(850, 260));

  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';

  state.runFeats.races = (state.runFeats.races || 0) + 1;
  advanceBounty('chariotRace', 1);
  awardCredits(total, { popup: true, popupText: `${ringMult}× ${winRacer.tier} +${fmtNum(total)}!`, popupCls: 'big' });
  recordBigHit('bonus', `Chariot Race (${ringMult}× ${winRacer.tier})`, total);
  animateWinCountUp(total, 650);
  await showBonusTallyCard({
    kicker: `CIRCUS MAXIMUS · ${ringMult}× CHAMPION RING`,
    title: `${winRacer.name.toUpperCase()} (${winRacer.tier}) WINS!`,
    amountVal: total, currency: 'Dn',
    sub: `Progressive ${winRacer.tier} Jackpot + ${laps} Tactical Sprint Laps credited!`,
    tierCls: winRacer.tier === 'GRAND' || winRacer.tier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Chariot Race completed (+${fmtNum(total)} Dn)!`);
  uiHooks.updateHud();
  return total;
}


export {
  runCaesarTriumphBonus,
  runChariotRaceBonus,
  runColosseumFreeSpins,
};
