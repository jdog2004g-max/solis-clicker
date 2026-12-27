import { animateVaultTasks } from './egypt.js';
import { sfx } from '../core/audio.js';
import { $, dom, runtime } from '../core/dom.js';
import { LIVE_FS_STRIPS, eraHelpers, eraId, getBonusSpeed, getEffectiveHoldHitPermille, getMotorMult, getPrestigeWinPct, hasMastery, hasP1, scaleBonusMs } from '../core/economy.js';
import { fmtNum, state } from '../core/state.js';
import { advanceBounty, animateWinCountUp, awardCredits, getCellHeight, showToast, sleep, spawnCoinShower, triggerCabinetShake } from '../engine/fx-bounties.js';
import { animateHoldPostFx, checkAutoSmartStop, ensureMobilePlayForBonus, recordBigHit, recordPrestigeTierWin, showBonusCurtain, showBonusTallyCard, resetBaseModeHeader, showCabinetOverlay, waitForInteractiveChoice } from '../engine/overlays.js';
import { animateCamelotReveal, animateReelsToTarget, buildGrid, formatWaysCallout, getOrbCreditValue, hideCascadeMultPill, playCamelotSiegeTrigger, playDragonHoardTrigger, playDragonLairTrigger, playJoustTrigger, renderStaticGrid, sampleStops, showCascadeMultPill } from '../engine/reels.js';
import { SolisEras as E } from '../eras/index.js';
import { BIT_B, csprngInt } from '../math/index.js';
import { uiHooks } from '../core/hooks.js';

/* =========================================================================
   9E. MEDIEVAL ENGLAND BONUSES: DRAGON HOARD, CAMELOT SIEGE, JOUST, LAIR
   ========================================================================= */
async function runDragonHoardBonus(initCoords, stake) {
  const h = eraHelpers();
  const jp = E.CAMELOT_JACKPOTS;
  const totalCells = 20;

  await playDragonHoardTrigger();

  if (state.fastBonusOn) {
    const res = E.simDragonHoardFast(initCoords.length, h, stake, state.progMults);
    for (const tier of res.hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    if (res.hitGrand) state.stats.grands++;
    advanceBounty('vaults', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', res.hitGrand ? 'Dragon Hoard 20/20 GRAND' : 'Dragon’s Hoard', res.total);
    awardCredits(res.total, { popup: true, popupText: `DRAGON HOARD +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 520);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Dragon’s Hoard won +${fmtNum(res.total)} Sv!`);
    checkAutoSmartStop('onBonus', `Dragon’s Hoard completed (+${fmtNum(res.total)} Sv)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const locked = {};
  const hitTiers = new Set();
  for (const pt of initCoords) {
    const p = E.drawEraOrbPrize('camelot', hasMastery());
    if (p.tier) hitTiers.add(p.tier);
    locked[`${pt.col},${pt.row}`] = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, isDragon: false, mod: null };
  }

  const livesState = { maxLives: h.holdStartLives };
  let lives = livesState.maxLives;
  const hitPermille = getEffectiveHoldHitPermille(h);
  const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
  const sovSvg = E.getEraSymbolSVG('camelot', 'SOVEREIGN');

  sfx.vesselPop(); triggerCabinetShake();
  await showCabinetOverlay({
    kicker: '6+ GOLD SOVEREIGNS LANDED', title: 'DRAGON’S HOARD HOLD & SPIN',
    amount: `${Object.keys(locked).length} / 20 LOCKED`,
    sub: `${livesState.maxLives} Respins — Fire Dragon, Excalibur Cleave, Merlin Chalice, Knight’s Oath & Holy Grail! Fill 20/20 for GRAND!`,
    btnText: 'CLAIM HOARD', autoMs: 2200, tierCls: 'tier-mega',
  });

  dom.modeBadge.textContent = 'DRAGON HOARD';
  dom.modeInfo.textContent = `Respins: ${lives}/${livesState.maxLives} · Camelot Special Orbs active!`;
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
          const art = item.specialId ? E.getEraHoldSpecialSVG('camelot', item.specialId) : sovSvg;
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
      ? `FINAL TENSION! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to CAMELOT GRAND!`
      : `Respins: ${lives}/${livesState.maxLives} · Gold Sovereigns & Camelot Specials...`;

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
            const sp = E.drawEraHoldSpecial('camelot', livesState.maxLives < 5);
            const res = E.resolveEraHoldSpecial('camelot', sp, c, r, 5, 4, locked, stake * (h.patronOrbMult || 1), h, livesState, jp, state.progMults);
            item = res.item;
            if (item.tier) hitTiers.add(item.tier);
            for (const tk of res.targets) boostedSet.add(tk);
            specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
            specialMsg = res.hudMsg;
          } else {
            const p = E.drawEraOrbPrize('camelot', hasMastery());
            if (p.tier) hitTiers.add(p.tier);
            item = { val: getOrbCreditValue(p, stake, { consumeProg: true }), tier: p.tier, isDragon: false, mod: null };
          }
          locked[k] = item;
          newlyLocked.add(k);
        }

        const fillerCnt = (isSusp ? 9 : 5) + c * 2;
        let trackHtml = '';
        if (didHit) {
          const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('camelot', item.specialId) : sovSvg;
          trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
        } else {
          trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
        }
        for (let f = 0; f < fillerCnt; f++) {
          trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? sovSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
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
    await animateHoldPostFx({ eraKey: 'camelot', locked, newlyLocked, boostedSet, cols: 5, rows: 4, hitTiers, specialEvents });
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
    showToast('20/20 CAMELOT GRAND JACKPOT!', `1.5× Full Board + GRAND! Won +${fmtNum(total)} Sv!`);
  } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
    total *= 1.35;
  }
  for (const tier of hitTiers) state.progMults[tier] = 0;
  state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
  if (hitGrand) state.stats.grands++;
  advanceBounty('vaults', 1);

  const hit = recordPrestigeTierWin(total, { skipHistory: true });
  recordBigHit('bonus', hitGrand ? 'Dragon Hoard 20/20 GRAND' : 'Dragon’s Hoard', total);
  awardCredits(total, { popup: true, popupText: `DRAGON HOARD +${fmtNum(total)}!`, popupCls: 'big' });
  animateWinCountUp(total, 700);
  sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : 38);

  await showBonusTallyCard({
    kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'DRAGON’S HOARD COMPLETE',
    title: `${lockedCnt} GOLD SOVEREIGNS CLAIMED`,
    amountVal: total, currency: 'Sv', sub: 'Royal Gold Sovereigns added to your Camelot treasury!',
    btnText: 'COLLECT', autoMs: 2500, tierCls: hitGrand || hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
  });
  dom.vaultOverlay.classList.remove('active');
  checkAutoSmartStop('onBonus', `Dragon’s Hoard completed (+${fmtNum(total)} Sv)!`);
  uiHooks.updateHud();
  return total;
}

async function runCamelotSiegeFreeSpins(stake, bonusSpins = 0, startExpandBonus = 0, title = 'SIEGE OF CAMELOT FREE SPINS') {
  const h = eraHelpers();
  await playCamelotSiegeTrigger();
  if (state.fastBonusOn) {
    const res = E.simCamelotSiegeFsFast(LIVE_FS_STRIPS, h, stake, state.progMults, bonusSpins, startExpandBonus);
    state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', 'Siege of Camelot FS', res.total);
    awardCredits(res.total, { popup: true, popupText: `CAMELOT FS +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 600);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak); spawnCoinShower(38);
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Siege of Camelot won +${fmtNum(res.total)} Sv!`);
    checkAutoSmartStop('onBonus', `Siege of Camelot FS completed (+${fmtNum(res.total)} Sv)!`);
    uiHooks.updateHud();
    return res.total;
  }

  let spinsLeft = h.baseFsSpins + bonusSpins;
  let totalSpins = spinsLeft;
  let spinsPlayed = 0, bonusTotal = 0;
  const stickyFrames = h.volatility === 'extreme' ? new Set(['1,1', '3,2']) : new Set();
  let expandBonus = startExpandBonus;
  runtime.activeFeatureMask = BIT_B;
  uiHooks.updateVesselsUI();

  sfx.vesselPop(); triggerCabinetShake();
  await showCabinetOverlay({
    kicker: 'EXCALIBUR RISES!', title,
    amount: `${spinsLeft} FREE SPINS`,
    sub: h.volatility === 'extreme'
      ? 'DRAGON SIEGE BOOST: Starts with 2 Sticky Golden Mystery Frames pre-locked! Excalibur Wild Reels grow +1× each landing!'
      : 'Mystery Shields lock STICKY Golden Frames that flip together every spin — Excalibur Wild Reels grow +1× each landing!',
    btnText: 'DEFEND CAMELOT', autoMs: 2200, tierCls: 'tier-mega',
  });

  while (spinsLeft > 0 && spinsPlayed < 120) {
    spinsLeft--; spinsPlayed++;
    dom.modeBadge.textContent = 'CAMELOT SIEGE';
    dom.modeInfo.textContent = `Spin ${spinsPlayed} of ${totalSpins} · Sticky Frames: ${stickyFrames.size}/8 · Excalibur +${expandBonus}×`;
    dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;
    if (expandBonus > 0) showCascadeMultPill(2 + expandBonus, 'EXCALIBUR');

    const stops = sampleStops(LIVE_FS_STRIPS);
    const grid = buildGrid(LIVE_FS_STRIPS, stops);
    const ev = E.evaluateCamelotGrid(grid, h, h.bonusPayMult * 4.2, stake, { stickyFrames, fsExpandBonus: expandBonus });
    const orbPrizes = {};
    for (const pt of ev.sovereignCoords) orbPrizes[`${pt.col},${pt.row}`] = E.drawEraOrbPrize('camelot', hasMastery());

    const preFrames = new Set(stickyFrames);
    for (const pt of ev.mysteryCoords) {
      if (stickyFrames.size < 8) stickyFrames.add(`${pt.col},${pt.row}`);
    }
    const expCnt = Object.keys(ev.expandedReels).length;
    if (expCnt > 0) expandBonus = Math.min(5, expandBonus + expCnt);

    runtime.slamBoost = 1;
    await animateReelsToTarget(LIVE_FS_STRIPS, stops, grid, orbPrizes, h.wildMult, stake);
    await animateCamelotReveal(ev, grid, orbPrizes, h.wildMult, stake, { stickyFrames: preFrames });
    if (stickyFrames.size > preFrames.size) {
      renderStaticGrid(ev.resolvedGrid, orbPrizes, h.wildMult, stake, { winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0, mysteryFrameSet: stickyFrames });
    }

    if (ev.totalWin > 0) {
      bonusTotal += ev.totalWin;
      awardCredits(ev.totalWin, { popup: true, popupCls: getPrestigeWinPct(ev.totalWin) >= 5 ? 'big' : '' });
      dom.winTickerMsg.textContent = formatWaysCallout(ev.wins, 1, `SIEGE · ${stickyFrames.size} FRAMES`);
      await animateWinCountUp(ev.totalWin, 420);
      sfx.win(getPrestigeWinPct(ev.totalWin) >= 5 ? 1 : 0, spinsPlayed);
    }
    if (ev.siegeCoords.length >= 3) {
      spinsLeft += 4; totalSpins += 4;
      showToast('CAMELOT RETRIGGER!', '+4 Siege of Camelot Free Spins!');
    }
    if (hasP1() && ev.sovereignCoords.length >= 6) {
      bonusTotal += await runDragonHoardBonus(ev.sovereignCoords, stake);
    }
    dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;
    uiHooks.updateHud();
    await sleep(Math.round(310 / (getMotorMult() * getBonusSpeed())));
  }
  hideCascadeMultPill();

  state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
  advanceBounty('freeSpins', 1);
  runtime.activeFeatureMask = 0;
  uiHooks.updateVesselsUI();

  const hit = recordPrestigeTierWin(bonusTotal, { skipHistory: true });
  recordBigHit('bonus', 'Siege of Camelot FS', bonusTotal);
  sfx.win(2, runtime.hotStreak); spawnCoinShower(46);
  await showCabinetOverlay({
    kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : `${spinsPlayed} SIEGE SPINS COMPLETE`,
    title: 'VICTORY FOR CAMELOT!',
    amount: `+${fmtNum(bonusTotal)} Sv`, sub: `${stickyFrames.size} Sticky Mystery Shields & +${expandBonus}× Excalibur Power!`,
    btnText: 'RETURN TO COURT', autoMs: 2500, tierCls: hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Siege of Camelot FS completed (+${fmtNum(bonusTotal)} Sv)!`);
  resetBaseModeHeader();
  return bonusTotal;
}

async function runJoustTournamentBonus(stake) {
  const h = eraHelpers();
  const jp = E.CAMELOT_JACKPOTS;
  const ps = (h.payShare || 1) * (h.p3Scale || 1);
  await playJoustTrigger();

  if (state.fastBonusOn) {
    const res = E.simJoustTournamentFast(LIVE_FS_STRIPS, h, stake, state.progMults);
    if (res.tier !== 'SUPER_FS' && jp[res.tier]) state.progMults[res.tier] = 0;
    state.runFeats.jousts = (state.runFeats.jousts || 0) + 1;
    advanceBounty('joustWins', 1);
    awardCredits(res.total, { popup: true, popupText: `JOUST ${res.ringMult}× +${fmtNum(res.total)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Royal Joust (${res.ringMult}× ${res.tier})`, res.total);
    animateWinCountUp(res.total, 600);
    sfx.win(2, 4);
    checkAutoSmartStop('onBonus', `Royal Joust completed (+${fmtNum(res.total)} Sv)!`);
    uiHooks.updateHud();
    return res.total;
  }

  const ringMult = E.rollBonusRingMult();
  const rounds = [
    { name: 'ROUND I · QUARTERFINAL', opp: 'Black Baron',  mult: 16, winOdds: 70 },
    { name: 'ROUND II · SEMIFINAL',   opp: 'Iron Warden',  mult: 34, winOdds: 58 },
    { name: 'ROUND III · ROYAL FINAL',opp: 'Crimson Duke', mult: 68, winOdds: 44 },
  ];

  await showBonusCurtain('GRAND ROYAL TOURNAMENT · PRESTIGE III', 'ROYAL JOUSTING DUEL', 'camelot');
  ensureMobilePlayForBonus('interactive', 'ROYAL JOUST READY');
  runtime.overlayAllowBackdrop = false;
  dom.overlayCard.className = 'overlay-card tier-mega';
  dom.ovKicker.textContent = 'GRAND ROYAL TOURNAMENT · PRESTIGE III';
  dom.ovTitle.textContent = 'ROYAL JOUSTING DUEL';
  dom.ovAmount.style.display = 'none';
  dom.ovSub.textContent = 'Choose your Lance Stance before each clash! Sweeping 3/3 unlocks MAJOR / GRAND or Super Siege FS!';
  dom.ovBtn.style.display = 'none';
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

  dom.ovCustomArea.innerHTML = `
    <div class="stage-svg-box stage-camelot">
      <svg viewBox="0 0 360 108" class="stage-scene-svg">
        <rect x="0" y="0" width="360" height="68" fill="#172336"/>
        <rect x="0" y="68" width="360" height="40" fill="#1f3b26"/>
        <line x1="16" y1="78" x2="344" y2="78" stroke="#c89a54" stroke-width="3"/>
        <polygon points="36,16 58,24 36,32" fill="#e11d48"/>
        <polygon points="324,16 302,24 324,32" fill="#eab308"/>
        <g id="joustKnightL" class="svg-racer-node" transform="translate(52, 66)">
          <ellipse cx="0" cy="6" rx="18" ry="10" fill="#e5e7eb" stroke="#ffd866" stroke-width="1.5"/>
          <rect x="-8" y="-12" width="14" height="16" rx="3" fill="#1d4ed8" stroke="#ffd866" stroke-width="1.4"/>
          <circle cx="-1" cy="-16" r="6" fill="#ffd866"/>
          <line x1="6" y1="-6" x2="48" y2="-8" stroke="#ffe899" stroke-width="3" stroke-linecap="round"/>
        </g>
        <g id="joustKnightR" class="svg-racer-node" transform="translate(308, 66)">
          <ellipse cx="0" cy="6" rx="18" ry="10" fill="#27272a" stroke="#f87171" stroke-width="1.5"/>
          <rect x="-6" y="-12" width="14" height="16" rx="3" fill="#991b1b" stroke="#fca5a5" stroke-width="1.4"/>
          <circle cx="1" cy="-16" r="6" fill="#f87171"/>
          <line x1="-6" y1="-6" x2="-48" y2="-8" stroke="#fca5a5" stroke-width="3" stroke-linecap="round"/>
        </g>
        <g id="joustSpark" opacity="0" transform="translate(180, 56)">
          <polygon points="0,-20 5,-6 20,-8 8,3 15,18 0,9 -15,18 -8,3 -20,-8 -5,-6" fill="#ffe878" stroke="#ff7a2e" stroke-width="1.6"/>
        </g>
      </svg>
      <div class="joust-versus-row" style="margin-top:4px;">
        <span style="color:#ffe484;">SIR ARTHUR</span>
        <span id="joustRoundLbl" style="color:#82f0bf;font-size:10.5px;">ROUND I</span>
        <span id="joustOppLbl" style="color:#ff9494;">BLACK BARON</span>
      </div>
      <div class="joust-rounds-strip" style="margin-top:4px;">
        <div id="joustRd0" class="joust-rd-pill">RD I · +16×</div>
        <div id="joustRd1" class="joust-rd-pill">RD II · +34×</div>
        <div id="joustRd2" class="joust-rd-pill">RD III · +68×</div>
      </div>
    </div>
    <div id="joustRingBanner" class="ring-mult-pill locked">ROYAL BANNER RING: ${ringMult}× LOCKED!</div>
    <div id="joustStanceRow" class="tactic-choice-row">
      <button class="tactic-btn" data-st="guard" type="button"><strong>SHIELD GUARD</strong><span>+14% Win Odds · 1.0×</span></button>
      <button class="tactic-btn" data-st="mid" type="button"><strong>MID CHARGE</strong><span>Balanced · 1.3× Lance</span></button>
      <button class="tactic-btn" data-st="high" type="button"><strong>HIGH LANCE</strong><span>Crit Risk · 1.75× Lance</span></button>
    </div>
    <div id="joustAutoHint" class="auto-pick-hint"></div>`;

  let wins = 0, lanceMult = 0;
  const kL = $('joustKnightL'), kR = $('joustKnightR'), spark = $('joustSpark');
  const rdLbl = $('joustRoundLbl'), oppLbl = $('joustOppLbl');
  const stanceBtns = Array.from(dom.ovCustomArea.querySelectorAll('.tactic-btn'));
  const hintEl = $('joustAutoHint');

  for (let i = 0; i < 3; i++) {
    const r = rounds[i];
    if (rdLbl) rdLbl.textContent = r.name;
    if (oppLbl) oppLbl.textContent = r.opp.toUpperCase();
    if (kL) kL.setAttribute('transform', 'translate(52, 66)');
    if (kR) kR.setAttribute('transform', 'translate(308, 66)');
    if (spark) spark.setAttribute('opacity', '0');

    dom.ovSub.textContent = `${r.name} vs ${r.opp} — Select your Jousting Stance!`;
    stanceBtns.forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
    const stance = await waitForInteractiveChoice(
      stanceBtns.map((el) => ({ el, value: el.dataset.st })),
      { defaultIndex: 1, hintEl, countdownMs: 1100 }
    );
    stanceBtns.forEach((b) => { b.disabled = true; if (b.dataset.st === stance) b.classList.add('picked'); });

    const oddsDelta = stance === 'guard' ? 14 : stance === 'high' ? -6 : 4;
    const multBoost = stance === 'high' ? 1.75 : stance === 'mid' ? 1.30 : 1.0;

    // Charge!
    if (kL) kL.setAttribute('transform', 'translate(148, 66)');
    if (kR) kR.setAttribute('transform', 'translate(212, 66)');
    await sleep(scaleBonusMs(420, 140));

    sfx.joustClash(); triggerCabinetShake();
    if (spark) spark.setAttribute('opacity', '1');
    const roundGain = Math.round(r.mult * multBoost);
    lanceMult += roundGain;
    const didWin = csprngInt(100) < Math.min(92, Math.max(25, r.winOdds + oddsDelta));
    const pill = $(`joustRd${i}`);
    if (didWin) {
      wins++;
      if (kL) kL.setAttribute('transform', 'translate(210, 66)');
      if (kR) kR.setAttribute('transform', 'translate(292, 74) rotate(18)');
      if (pill) { pill.classList.add('won'); pill.textContent = `WIN! +${roundGain}×`; }
    } else {
      if (kL) kL.setAttribute('transform', 'translate(84, 74) rotate(-16)');
      if (kR) kR.setAttribute('transform', 'translate(160, 66)');
      if (pill) { pill.classList.add('lost'); pill.textContent = `CLASH +${roundGain}×`; }
    }
    await sleep(scaleBonusMs(540, 180));
    if (spark) spark.setAttribute('opacity', '0');
  }

  const lanceCash = lanceMult * h.bonusPayMult * ps * ringMult * stake;
  const isSuperFs = wins === 3 && csprngInt(100) < 25;
  const tier = isSuperFs ? 'SUPER_FS' : wins === 3 ? (csprngInt(100) < 10 ? 'GRAND' : 'MAJOR') : wins === 2 ? (csprngInt(100) < 42 ? 'MAJOR' : 'MINOR') : wins === 1 ? 'MINOR' : 'MINI';

  let total = lanceCash;
  if (!isSuperFs) {
    const jpWin = (jp[tier].seed + (state.progMults[tier] || 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.4 : ringMult * 1.1) * stake;
    state.progMults[tier] = 0;
    total += jpWin;
  }

  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';

  state.runFeats.jousts = (state.runFeats.jousts || 0) + 1;
  advanceBounty('joustWins', 1);

  if (isSuperFs) {
    awardCredits(lanceCash, { popup: true, popupText: `JOUST +${fmtNum(lanceCash)}!`, popupCls: 'big' });
    const fsWon = await runCamelotSiegeFreeSpins(stake, ringMult, 2, `CHAMPION SUPER SIEGE (+${ringMult} FS)`);
    return lanceCash + fsWon;
  }

  awardCredits(total, { popup: true, popupText: `JOUST ${ringMult}× ${tier} +${fmtNum(total)}!`, popupCls: 'big' });
  recordBigHit('bonus', `Royal Joust (${ringMult}× ${tier})`, total);
  animateWinCountUp(total, 650);
  await showBonusTallyCard({
    kicker: `${wins}/3 JOUST VICTORIES · ${ringMult}× ROYAL RING`,
    title: `${tier} TOURNAMENT CHAMPION!`,
    amountVal: total, currency: 'Sv',
    sub: `Lance Bounty (+${lanceMult}×) + ${tier} Jackpot added to your Camelot treasury!`,
    tierCls: tier === 'GRAND' || tier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Royal Joust completed (+${fmtNum(total)} Sv)!`);
  uiHooks.updateHud();
  return total;
}

async function runDragonLairBonus(stake) {
  const h = eraHelpers();
  const jp = E.CAMELOT_JACKPOTS;
  const ps = (h.payShare || 1) * (h.p4Scale || 1);
  await playDragonLairTrigger();

  if (state.fastBonusOn) {
    const res = E.simDragonLairFast(h, stake, state.progMults);
    state.progMults[res.chestTier] = 0;
    state.runFeats.lairs = (state.runFeats.lairs || 0) + 1;
    awardCredits(res.total, { popup: true, popupText: `DRAGON ${res.chestTier} +${fmtNum(res.total)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Dragon’s Lair + ${res.chestTier} Chest`, res.total);
    animateWinCountUp(res.total, 620);
    sfx.win(2, 5);
    checkAutoSmartStop('onBonus', `Dragon’s Lair completed (+${fmtNum(res.total)} Sv)!`);
    uiHooks.updateHud();
    return res.total;
  }

  let strikes = 0, dmgMult = 0;
  let wonChestTier = 'MINOR';
  await showBonusCurtain('DRAGON’S LAIR BOSS · PRESTIGE IV', 'SLAY THE RED DRAGON', 'camelot');
  ensureMobilePlayForBonus('interactive', 'DRAGON LAIR READY');
  runtime.overlayAllowBackdrop = false;
  dom.overlayCard.className = 'overlay-card tier-reveal';
  dom.ovKicker.textContent = 'DRAGON’S LAIR BOSS · PRESTIGE IV';
  dom.ovTitle.textContent = 'SLAY THE RED DRAGON';
  dom.ovBtn.style.display = 'none';
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

  let total = 0;
  while (strikes < 3) {
    const curLoot = dmgMult * h.bonusPayMult * ps * stake;
    const hpPct = Math.max(0, Math.round(((3 - strikes) / 3) * 100));
    dom.ovAmount.style.display = 'block';
    dom.ovAmount.textContent = strikes === 0 ? 'TARGET DRAGON WEAK-SPOTS' : `HOARD LOOT: ${fmtNum(curLoot)} Sv`;
    dom.ovSub.textContent = `Strike ${strikes + 1}/3 — Click a glowing target on the Red Dragon to shatter its scales for the 2× Boss Jackpot Chest!`;
    dom.ovCustomArea.innerHTML = `
      <div class="stage-svg-box stage-dragon-cave">
        <svg viewBox="0 0 360 108" class="stage-scene-svg">
          <rect x="0" y="0" width="360" height="108" fill="#180a0c"/>
          <ellipse cx="180" cy="96" rx="140" ry="18" fill="#52360c"/>
          <g id="bossDragonNode" transform="translate(180, 56)">
            <path d="M-92,16 Q-55,-38 0,-20 Q58,-38 96,16 Q56,6 24,26 L-24,26 Q-56,6 -92,16 Z" fill="#8f1820" stroke="#ffd866" stroke-width="1.8"/>
            <path d="M-16,-24 L0,-44 L16,-24 L8,18 L-8,18 Z" fill="#b91c1c" stroke="#ffe484" stroke-width="1.6"/>
            <circle cx="-5" cy="-31" r="2.8" fill="#fff59d"/><circle cx="5" cy="-31" r="2.8" fill="#fff59d"/>
          </g>
          <g id="dragonHitFlash" opacity="0"><circle cx="180" cy="50" r="28" fill="rgba(255,216,102,0.55)"/></g>
          <rect x="60" y="6" width="240" height="8" rx="4" fill="#2c1215" stroke="#fca5a5" stroke-width="1"/>
          <rect x="60" y="6" width="${Math.round(2.4 * hpPct)}" height="8" rx="4" fill="#ef4444"/>
        </svg>
      </div>
      <div class="pick-seal-grid">
        <button class="seal-btn" data-atk="heart" type="button"><span class="seal-title">⚔ DRAGON HEART</span><span class="seal-desc">Crit Strike (1.45×)</span></button>
        <button class="seal-btn" data-atk="wing" type="button"><span class="seal-title">✨ WING SCALES</span><span class="seal-desc">Arcane Bolt (1.2×)</span></button>
        <button class="seal-btn" data-atk="hoard" type="button"><span class="seal-title">💰 HOARD CHEST</span><span class="seal-desc">Guaranteed Loot</span></button>
      </div>
      <div id="dragonAutoHint" class="auto-pick-hint"></div>`;

    const btns = Array.from(dom.ovCustomArea.querySelectorAll('[data-atk]'));
    const pick = await waitForInteractiveChoice(
      btns.map((el) => ({ el, value: el.dataset.atk })),
      { defaultIndex: 0, hintEl: $('dragonAutoHint'), countdownMs: 1100 }
    );
    btns.forEach((b) => { b.disabled = true; });
    const chosenBtn = btns.find((b) => b.dataset.atk === pick) || btns[0];
    const baseRoll = 26 + csprngInt(48);
    const scale = pick === 'heart' ? (csprngInt(100) < 68 ? 1.45 : 0.85) : pick === 'wing' ? 1.18 : 1.05;
    const hitM = Math.round(baseRoll * scale);
    dmgMult += hitM;
    strikes++;

    sfx.joustClash(); sfx.dragonRoar(); triggerCabinetShake();
    const dNode = $('bossDragonNode'), fNode = $('dragonHitFlash');
    if (dNode) dNode.setAttribute('transform', 'translate(180, 50) scale(1.08)');
    if (fNode) fNode.setAttribute('opacity', '1');
    chosenBtn.classList.add('chosen');
    chosenBtn.querySelector('.seal-title').textContent = `+${hitM}× HIT!`;
    chosenBtn.querySelector('.seal-desc').textContent = 'SCALES SHATTERED!';
    await sleep(scaleBonusMs(600, 200));
  }

  const rChest = csprngInt(100);
  wonChestTier = rChest < 22 ? 'MINI' : rChest < 66 ? 'MINOR' : rChest < 92 ? 'MAJOR' : 'GRAND';
  const chestWin = (jp[wonChestTier].seed + (state.progMults[wonChestTier] || 0)) * h.jackpotMult * 2.0 * stake;
  state.progMults[wonChestTier] = 0;
  total = dmgMult * h.bonusPayMult * ps * stake + chestWin;

  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';

  state.runFeats.lairs = (state.runFeats.lairs || 0) + 1;
  awardCredits(total, { popup: true, popupText: `DRAGON ${wonChestTier} +${fmtNum(total)}!`, popupCls: 'big' });
  recordBigHit('bonus', `Dragon’s Lair + ${wonChestTier} Chest`, total);
  animateWinCountUp(total, 650);
  sfx.win(2, 6);
  await showBonusTallyCard({
    kicker: `RED DRAGON SLAIN · ${dmgMult}× BOSS LOOT`,
    title: `${wonChestTier} DRAGON HOARD CHEST!`,
    amountVal: total, currency: 'Sv',
    sub: `Boss Strikes + 2× ${wonChestTier} Jackpot Chest added to your Camelot treasury!`,
    tierCls: wonChestTier === 'GRAND' || wonChestTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
  });
  checkAutoSmartStop('onBonus', `Dragon’s Lair completed (+${fmtNum(total)} Sv)!`);
  uiHooks.updateHud();
  return total;
}


export {
  runCamelotSiegeFreeSpins,
  runDragonHoardBonus,
  runDragonLairBonus,
  runJoustTournamentBonus,
};
