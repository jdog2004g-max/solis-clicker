import { getEgyptSymbolSVG } from '../core/artwork-egypt.js';
import { sfx } from '../core/audio.js';
import { dom, runtime } from '../core/dom.js';
import { LIVE_FS_STRIPS, eraHelpers, getBonusSpeed, getEffectiveHoldHitPermille, getMeta, getMotorMult, getPrestigeWinPct, hasEmerald, hasMastery, hasRuby, hasSapphire, hasSunVault } from '../core/economy.js';
import { fmtNum, state } from '../core/state.js';
import { abortablePromise, advanceBounty, animateWinCountUp, awardCredits, getCellHeight, getViewportCenter, showToast, sleep, spawnCoinShower, spawnParticleBurst, triggerCabinetShake } from '../engine/fx-bounties.js';
import { animateHoldPostFx, animateRelicOrbsToVessels, checkAutoSmartStop, recordBigHit, recordPrestigeTierWin, runPickARelicMiniGame, showBonusTallyCard, showCabinetOverlay } from '../engine/overlays.js';
import { animateReelsToTarget, buildGrid, easeOutReelBounce, easeOutSuspense, formatWaysCallout, getOrbCreditValue, playEgyptSandstormTrigger, playEgyptSolarEclipseTrigger, renderStaticGrid, sampleStops } from '../engine/reels.js';
import { resetBaseModeHeader } from '../engine/spin.js';
import { SolisEras as E } from '../eras/index.js';
import { BIT_B, BIT_G, BIT_R, JACKPOTS, MID_POP_EXTRA_SPINS, REG_SET, SCATTER_FS_RETRIG, csprngInt, drawOrbPrize, evaluateWaysGrid, getHelpers } from '../math/index.js';
import { updateHud, updateVesselsUI } from '../ui/panels.js';

/* =========================================================================
   9A. EGYPT BONUSES: FLYING-ORB SUN VAULT & PICK-A-RELIC FREE SPINS
   ========================================================================= */
function applyFeatureTransformsToGrid(grid, mask, extraWildStrikes = 0) {
  const h = getHelpers(state, getMeta());
  const surgeSet = new Set(), rubySet = new Set();
  if (mask & BIT_G) {
    const upgJ = (state.upg.vesselPower || 0) >= 3;
    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 3; r++) {
        if (grid[c][r] === 'T') { grid[c][r] = 'ANK'; surgeSet.add(`${c},${r}`); }
        else if (upgJ && grid[c][r] === 'J') { grid[c][r] = 'PHX'; surgeSet.add(`${c},${r}`); }
      }
    }
  }
  const strikes = Math.min(3, ((mask & BIT_R) ? h.redStrikes : 0) + extraWildStrikes);
  if (strikes > 0) {
    const reels = [1, 2, 3];
    for (let i = reels.length - 1; i > 0; i--) {
      const j = csprngInt(i + 1);
      const tmp = reels[i]; reels[i] = reels[j]; reels[j] = tmp;
    }
    for (let i = 0; i < strikes; i++) {
      const rc = reels[i], rr = csprngInt(3);
      if (REG_SET.has(grid[rc][rr])) {
        grid[rc][rr] = hasMastery() && csprngInt(4) === 0 ? 'GW' : 'W';
        rubySet.add(`${rc},${rr}`);
      }
    }
  }
  return { surgeSet, rubySet };
}

function applyAstralTripleChain(mask) {
  const rank = state.astral.aTriple || 0;
  if (!rank) return mask;
  const pChain = rank * 140;
  let out = mask;
  const bits = [];
  if (hasSapphire()) bits.push(BIT_B);
  if (hasEmerald()) bits.push(BIT_G);
  if (hasRuby()) bits.push(BIT_R);
  for (const bit of bits) {
    if (!(out & bit) && csprngInt(1000) < pChain) out |= bit;
  }
  return out;
}

function maskToTitle(mask) {
  if (mask === 7) return 'TRIPLE SANCTUM SUPER BONUS!';
  const names = [];
  if (mask & BIT_B) names.push('SAPPHIRE');
  if (mask & BIT_G) names.push('EMERALD');
  if (mask & BIT_R) names.push('RUBY');
  return names.length === 2 ? `${names.join(' + ')} DOUBLE BONUS!` : `${names[0] || 'SOLAR'} FREE SPINS!`;
}

function simulateSunVaultFast(initOrbPrizes, stake) {
  const h = eraHelpers();
  const res = E.simEraHoldFast('egypt', 5, 3, JACKPOTS, Object.keys(initOrbPrizes || {}).length, h, stake, state.progMults);
  for (const tier of res.hitTiers) state.progMults[tier] = 0;
  state.stats.vaults++;
  state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
  advanceBounty('vaults', 1);
  if (res.hitGrand) state.stats.grands++;
  return { total: res.total, lockedCount: res.lockedCount, hitGrand: res.hitGrand };
}

async function runSunVaultBonus(grid, orbPrizes, stake) {
  await playEgyptSandstormTrigger();
  if (state.fastBonusOn) {
    const res = simulateSunVaultFast(orbPrizes, stake);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', res.hitGrand ? 'Sun Vault 15/15 GRAND' : 'Sun Vault Hold & Spin', res.total);
    awardCredits(res.total, { popup: true, popupText: res.hitGrand ? `GRAND +${fmtNum(res.total)}!` : `VAULT +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 500);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
    if (res.hitGrand) showToast('15/15 GRAND JACKPOT!', `Won +${fmtNum(res.total)} in Sun Vault!`);
    else if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Sun Vault awarded +${fmtNum(res.total)}!`);
    checkAutoSmartStop('onBonus', `Sun Vault completed (+${fmtNum(res.total)} cr)!`);
    updateHud();
    return res.total;
  }

  const h = eraHelpers();
  const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
  const locked = {};
  const hitTiers = new Set();
  for (const [k, p] of Object.entries(orbPrizes)) {
    if (p.tier) hitTiers.add(p.tier);
    locked[k] = { val: getOrbCreditValue(p, stake), tier: p.tier || null, mod: null };
  }
  const livesState = { maxLives: h.holdStartLives };
  let lives = livesState.maxLives;
  const hitPermille = getEffectiveHoldHitPermille(h);
  const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);

  sfx.vesselPop(); triggerCabinetShake();
  await showCabinetOverlay({
    kicker: '6+ SUN ORBS LANDED', title: 'SUN VAULT HOLD & RESPIN',
    amount: `${Object.keys(locked).length} / 15 LOCKED`,
    sub: `${livesState.maxLives} Respins — Ra’s Sunbeam, Golden Scarab, Pharaoh Tax, Ankh Rebirth & Pharaoh Sarcophagus! Fill 15/15 for GRAND!`,
    btnText: 'ENTER VAULT', autoMs: 2200, tierCls: 'tier-mega',
  });

  dom.modeBadge.textContent = 'SUN VAULT';
  dom.modeInfo.textContent = `Respins Left: ${lives}/${livesState.maxLives} · Egyptian Special Orbs active!`;
  dom.modeRight.textContent = `${Object.keys(locked).length} / 15 ORBS`;
  dom.vaultOverlay.classList.add('active');

  const orbSvgHTML = getEgyptSymbolSVG('ORB');
  const renderVaultStatic = (justLockedSet = null, boostedSet = null) => {
    let html = '';
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 5; c++) {
        const k = `${c},${r}`, item = locked[k];
        if (item) {
          const spCls = item.specialId ? ' era-special-orb' : '';
          const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
          const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
          const jl = justLockedSet && justLockedSet.has(k) ? ' just-locked' : '';
          const bf = boostedSet && boostedSet.has(k) ? ' mod-boost-flash' : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('egypt', item.specialId) : orbSvgHTML;
          const lbl = item.tier || fmtNum(item.val, 0);
          html += `<div class="vault-cell locked${spCls}${jl}${bf}" data-vcell="${k}"${accent}>${art}<span class="orb-label-badge${tc}">${lbl}</span></div>`;
        } else {
          html += `<div class="vault-cell" data-vcell="${k}"><div class="vault-blank-glyph"></div></div>`;
        }
      }
    }
    dom.vaultOverlay.innerHTML = html;
  };

  renderVaultStatic();
  await sleep(340);

  const cellH = getCellHeight();

  while (lives > 0 && Object.keys(locked).length < 15) {
    const lockedCountNow = Object.keys(locked).length;
    const isVaultSuspense = lives === 1 || lockedCountNow >= 13;
    dom.modeInfo.textContent = isVaultSuspense
      ? `FINAL TENSION! Respins: ${lives}/${livesState.maxLives} · ${15 - lockedCountNow} chamber${15 - lockedCountNow > 1 ? 's' : ''} to GRAND!`
      : `Respins Left: ${lives}/${livesState.maxLives} · Spinning open Sun Vault chambers...`;

    const cellTasks = [];
    const newlyLocked = new Set();
    const boostedSet = new Set();
    const specialEvents = [];
    let specialMsg = null;

    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 3; r++) {
        const k = `${c},${r}`;
        if (locked[k]) continue;
        const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
        if (!cellEl) continue;

        const didHit = csprngInt(1000) < hitPermille;
        let item = null;
        if (didHit) {
          if (csprngInt(1000) < specialPermille) {
            const sp = E.drawEraHoldSpecial('egypt', livesState.maxLives < 5);
            const res = E.resolveEraHoldSpecial('egypt', sp, c, r, 5, 3, locked, stake, h, livesState, JACKPOTS, state.progMults);
            item = res.item;
            if (item.tier) hitTiers.add(item.tier);
            for (const tk of res.targets) boostedSet.add(tk);
            specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
            specialMsg = res.hudMsg;
          } else {
            const p = drawOrbPrize(hasMastery());
            if (p.tier) hitTiers.add(p.tier);
            item = { val: getOrbCreditValue(p, stake), tier: p.tier || null, mod: null };
          }
          locked[k] = item;
          newlyLocked.add(k);
        }

        const fillerCnt = (isVaultSuspense ? 10 : 6) + c * 2;
        let trackHtml = '';
        if (didHit) {
          const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
          const art = item.specialId ? E.getEraHoldSpecialSVG('egypt', item.specialId) : orbSvgHTML;
          trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
        } else {
          trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
        }
        for (let f = 0; f < fillerCnt; f++) {
          const showOrb = (f % 2 === 0) || (isVaultSuspense && f === 1);
          trackHtml += `<div class="vault-mini-item blur-orb">${showOrb ? orbSvgHTML : '<div class="vault-blank-glyph"></div>'}</div>`;
        }

        cellEl.classList.toggle('vault-suspense', isVaultSuspense);
        cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
        const trackEl = cellEl.firstElementChild;
        const startY = -fillerCnt * cellH;
        trackEl.style.transform = `translateY(${Math.round(startY)}px)`;

        const durMs = ((isVaultSuspense ? 780 : 480) + c * 110 + r * 35) / (getMotorMult() * getBonusSpeed());
        cellTasks.push({ cellEl, trackEl, startY, durMs, progress: 0, stopped: false, didHit, col: c });
      }
    }

    await animateVaultTasks(cellTasks, isVaultSuspense);

    if (newlyLocked.size > 0) {
      lives = livesState.maxLives;
      sfx.win(specialMsg ? 1 : 0, newlyLocked.size + 1);
      triggerCabinetShake();
      const pt = getViewportCenter();
      spawnParticleBurst(pt.x, pt.y, specialMsg ? '#e8b8ff' : '#ffcf4d', 20);
      if (specialMsg) dom.modeInfo.textContent = specialMsg;
    } else {
      lives--;
      if (isVaultSuspense) sfx.nearMissSigh();
      else sfx.reelStop(2, false);
    }
    renderVaultStatic(newlyLocked, boostedSet);
    await animateHoldPostFx({ eraKey: 'egypt', locked, newlyLocked, boostedSet, cols: 5, rows: 3, hitTiers, specialEvents });
    dom.modeRight.textContent = `${Object.keys(locked).length} / 15 ORBS`;
    await sleep(Math.round(380 / (getMotorMult() * getBonusSpeed())));
  }

  let total = Object.values(locked).reduce((a, x) => a + x.val, 0);
  const lockedTotalCnt = Object.keys(locked).length;
  let hitGrand = false;
  let boardBonusTag = '';
  if (lockedTotalCnt >= 15) {
    hitGrand = true;
    total = total * 1.5 + (JACKPOTS.GRAND.seed * superSeedBoost + (state.progMults.GRAND || 0)) * h.jackpotMult * stake;
    hitTiers.add('GRAND');
    boardBonusTag = ' · 1.5× FULL BOARD';
    dom.jpCards.GRAND.classList.add('jp-won');
    setTimeout(() => dom.jpCards.GRAND.classList.remove('jp-won'), 3500);
    showToast('15/15 GRAND JACKPOT!', `Sun Vault filled (1.5× Board + GRAND)! Won +${fmtNum(total)}!`);
  } else if (lockedTotalCnt >= 12) {
    total *= 1.35;
    boardBonusTag = ' · 1.35× MOMENTUM';
  }

  for (const tier of hitTiers) state.progMults[tier] = 0;
  state.stats.vaults++;
  state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
  advanceBounty('vaults', 1);
  if (hitGrand) state.stats.grands++;

  const hit = recordPrestigeTierWin(total, { skipHistory: true });
  recordBigHit('bonus', hitGrand ? 'Sun Vault 15/15 GRAND' : 'Sun Vault Hold & Spin', total);
  awardCredits(total, { popup: true, popupText: `VAULT +${fmtNum(total)}!`, popupCls: 'big' });
  animateWinCountUp(total, 700);
  sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : (hit?.tier === 'jackpot' ? 52 : 32));

  const vKicker = hitGrand
    ? `15/15 GRAND JACKPOT · ${getPrestigeWinPct(total).toFixed(1)}% OF PRESTIGE GOAL`
    : (hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'SUN VAULT COMPLETE');
  const vTierCls = (hitGrand || hit?.tier === 'jackpot') ? 'tier-jackpot' : 'tier-mega';

  await showBonusTallyCard({
    kicker: vKicker,
    title: `${Object.keys(locked).length} ORBS COLLECTED`,
    amountVal: total, currency: 'cr', sub: 'Solar Credits added to your Sanctum treasury!',
    btnText: 'COLLECT', autoMs: 2500, tierCls: vTierCls,
  });

  dom.vaultOverlay.classList.remove('active');
  checkAutoSmartStop('onBonus', `Sun Vault completed (+${fmtNum(total)} cr)!`);
  updateHud();
  return total;
}

function animateVaultTasks(cellTasks, isVaultSuspense) {
  return abortablePromise((resolve, _rej, isSettled) => {
    let prevT = performance.now();
    let nextTick = prevT + 60;
    function frame(now) {
      if (isSettled()) return;
      const dt = Math.min(50, now - prevT);
      prevT = now;
      let active = 0;
      for (const t of cellTasks) {
        if (t.stopped) continue;
        active++;
        t.progress = Math.min(1, t.progress + dt / t.durMs);
        const eased = isVaultSuspense ? easeOutSuspense(t.progress) : easeOutReelBounce(t.progress);
        t.trackEl.style.transform = `translateY(${Math.round(t.startY * (1 - eased))}px)`;
        if (t.progress >= 1) {
          t.stopped = true;
          t.trackEl.style.transform = '';
          t.cellEl.classList.remove('vault-suspense');
          if (t.didHit) {
            t.cellEl.classList.add('locked', 'just-locked');
            sfx.reelStop(t.col, true);
          }
        }
      }
      if (active > 0 && now >= nextTick) {
        sfx.reelWhirrTick(Math.min(6, active));
        nextTick = now + (isVaultSuspense ? 105 : 72);
      }
      if (active === 0) resolve();
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}

function recordFreeSpinMilestoneFeats(mask) {
  if (mask & BIT_B) state.runFeats.sapphireFs = (state.runFeats.sapphireFs || 0) + 1;
  const popCount = ((mask & BIT_B) ? 1 : 0) + ((mask & BIT_G) ? 1 : 0) + ((mask & BIT_R) ? 1 : 0);
  if (popCount >= 2) {
    state.runFeats.doubleSanctums = (state.runFeats.doubleSanctums || 0) + 1;
    advanceBounty('doubleFs', 1);
  }
  if (mask === 7) state.runFeats.tripleSanctums = (state.runFeats.tripleSanctums || 0) + 1;
  advanceBounty('freeSpins', 1);
}

function simulateFreeSpinsFast(initSpins, initMask, stake, seal) {
  const h = getHelpers(state, getMeta());
  let mask = initMask;
  let spinsLeft = initSpins + ((mask & BIT_G) ? h.greenSpins : 0) + (seal?.addSpins || 0) + (h.pb?.extraFsSpins || 0) + (h.extremeExtraFs || 0);
  let total = 0, guard = 0;
  const bits = [];
  if (hasSapphire()) bits.push(BIT_B);
  if (hasEmerald()) bits.push(BIT_G);
  if (hasRuby()) bits.push(BIT_R);

  while (spinsLeft > 0 && guard < 250) {
    spinsLeft--; guard++;
    const stops = sampleStops(LIVE_FS_STRIPS);
    const grid = buildGrid(LIVE_FS_STRIPS, stops);
    applyFeatureTransformsToGrid(grid, mask, seal?.addWilds || 0);
    const orbPrizes = {};
    for (let c = 0; c < 5; c++) for (let r = 0; r < 3; r++) if (grid[c][r] === 'ORB') orbPrizes[`${c},${r}`] = drawOrbPrize(hasMastery());
    const mult = (((mask & BIT_B) ? h.blueMult : 1) + (seal?.addMult || 0)) * h.fsWaysBonusMult;
    const ev = evaluateWaysGrid(grid, h.wildMult, mult, stake, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, h.extremeBonusMult);
    total += ev.totalWin;
    if (hasSunVault() && ev.orbCount >= 6) total += simulateSunVaultFast(orbPrizes, stake).total;
    let nm = 0;
    for (const bit of bits) if ((ev.scMask & bit) && !(mask & bit) && (ev.scCount >= 3 || csprngInt(1000) < h.fsUpgPermille)) nm |= bit;
    if (ev.scCount >= 3) {
      if (nm) { mask |= nm; state.stats.vesselPops++; if (mask === 7) state.stats.triplePops++; }
      spinsLeft += SCATTER_FS_RETRIG[Math.min(5, ev.scCount)] + ((nm & BIT_G) ? h.greenSpins : 0);
    } else if (nm) {
      mask |= nm; state.stats.vesselPops++; if (mask === 7) state.stats.triplePops++;
      for (const bit of bits) if (nm & bit) spinsLeft += (bit === BIT_G) ? h.greenSpins : MID_POP_EXTRA_SPINS;
    }
  }
  recordFreeSpinMilestoneFeats(mask);
  return { total, finalMask: mask, spinsPlayed: guard };
}

async function runFreeSpinsBonus(initSpins, initMask, title, stake) {
  const h = getHelpers(state, getMeta());
  await playEgyptSolarEclipseTrigger();
  const seal = await runPickARelicMiniGame(title);

  if (state.fastBonusOn) {
    const res = simulateFreeSpinsFast(initSpins, initMask, stake, seal);
    const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
    recordBigHit('bonus', res.finalMask === 7 ? 'Triple Sanctum FS' : 'Sanctum Free Spins', res.total);
    awardCredits(res.total, { popup: true, popupText: `${res.finalMask === 7 ? 'TRIPLE' : 'BONUS'} +${fmtNum(res.total)}!`, popupCls: 'big' });
    animateWinCountUp(res.total, 600);
    triggerCabinetShake(); sfx.win(2, runtime.hotStreak); spawnCoinShower(34);
    dom.winTickerMsg.textContent = `Fast Bonus (${res.spinsPlayed} FS · Seal: ${seal.title}): +${fmtNum(res.total)}!`;
    if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Free Spins awarded +${fmtNum(res.total)}!`);
    checkAutoSmartStop('onBonus', `Sanctum Free Spins completed (+${fmtNum(res.total)} cr)!`);
    updateHud();
    return res.total;
  }

  let mask = initMask;
  runtime.activeFeatureMask = mask;
  let spinsLeft = initSpins + ((mask & BIT_G) ? h.greenSpins : 0) + (seal.addSpins || 0) + (h.pb?.extraFsSpins || 0) + (h.extremeExtraFs || 0);
  let totalSpins = spinsLeft;
  let spinsPlayed = 0, bonusTotal = 0;

  const describeMask = (m) => {
    const p = [];
    const mult = ((m & BIT_B) ? h.blueMult : 1) + (seal.addMult || 0);
    if (mult > 1) p.push(`${mult.toFixed(1)}× Global Mult`);
    if (m & BIT_G) p.push(`Emerald Surge (+${h.greenSpins} FS)`);
    const wTotal = ((m & BIT_R) ? h.redStrikes : 0) + (seal.addWilds || 0);
    if (wTotal > 0) p.push(`+${wTotal} Wild Strike${wTotal > 1 ? 's' : ''}/spin`);
    p.push(`Seal: ${seal.title}`);
    return p.join(' · ');
  };

  updateVesselsUI(); sfx.vesselPop(); triggerCabinetShake();
  await showCabinetOverlay({
    kicker: mask === 7 ? 'ALL THREE VESSELS SHATTERED!' : 'SANCTUM FREE SPINS',
    title, amount: `${spinsLeft} FREE SPINS`, sub: describeMask(mask),
    btnText: 'BEGIN BONUS', autoMs: 2100, tierCls: mask === 7 ? 'tier-jackpot' : 'tier-mega',
  });

  const bits = [];
  if (hasSapphire()) bits.push(BIT_B);
  if (hasEmerald()) bits.push(BIT_G);
  if (hasRuby()) bits.push(BIT_R);

  while (spinsLeft > 0 && spinsPlayed < 250) {
    spinsLeft--; spinsPlayed++;
    dom.modeBadge.textContent = mask === 7 ? 'TRIPLE SANCTUM' : 'FREE SPINS';
    dom.modeInfo.textContent = `Spin ${spinsPlayed} of ${totalSpins} · ${describeMask(mask)}`;
    dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;

    const stops = sampleStops(LIVE_FS_STRIPS);
    const grid = buildGrid(LIVE_FS_STRIPS, stops);
    const { surgeSet, rubySet } = applyFeatureTransformsToGrid(grid, mask, seal.addWilds || 0);
    const orbPrizes = {};
    for (let c = 0; c < 5; c++) for (let r = 0; r < 3; r++) if (grid[c][r] === 'ORB') orbPrizes[`${c},${r}`] = drawOrbPrize(hasMastery());

    runtime.slamBoost = 1;
    await animateReelsToTarget(LIVE_FS_STRIPS, stops, grid, orbPrizes, h.wildMult, stake, { rubySet, surgeSet });

    const mult = (((mask & BIT_B) ? h.blueMult : 1) + (seal.addMult || 0)) * h.fsWaysBonusMult;
    const ev = evaluateWaysGrid(grid, h.wildMult, mult, stake, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, h.extremeBonusMult);
    renderStaticGrid(grid, orbPrizes, h.wildMult, stake, { winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0, rubySet, surgeSet });

    if (ev.totalWin > 0) {
      bonusTotal += ev.totalWin;
      const isBigFsSpin = getPrestigeWinPct(ev.totalWin) >= 5;
      awardCredits(ev.totalWin, { popup: true, popupCls: isBigFsSpin ? 'big' : '' });
      dom.winTickerMsg.textContent = formatWaysCallout(ev.wins) || `Bonus Scatter Pay +${fmtNum(ev.scPay)}`;
      await animateWinCountUp(ev.totalWin, isBigFsSpin ? 650 : 380);
      sfx.win(isBigFsSpin ? 1 : 0, spinsPlayed);
    }

    let nm = 0;
    for (const bit of bits) if ((ev.scMask & bit) && !(mask & bit) && (ev.scCount >= 3 || csprngInt(1000) < h.fsUpgPermille)) nm |= bit;
    if (ev.coloredScatters.length) await animateRelicOrbsToVessels(ev.coloredScatters, nm);

    if (ev.scCount >= 3) {
      if (nm) { mask |= nm; runtime.activeFeatureMask = mask; state.stats.vesselPops++; if (mask === 7) state.stats.triplePops++; sfx.vesselPop(); triggerCabinetShake(); updateVesselsUI(); }
      const addSp = SCATTER_FS_RETRIG[Math.min(5, ev.scCount)] + ((nm & BIT_G) ? h.greenSpins : 0);
      spinsLeft += addSp; totalSpins += addSp;
      showToast(nm ? 'RETRIGGER + VESSEL POP!' : 'FREE SPINS RETRIGGER!', `+${addSp} Free Spins added!`);
    } else if (nm) {
      mask |= nm; runtime.activeFeatureMask = mask; state.stats.vesselPops++; if (mask === 7) state.stats.triplePops++;
      let addSp = 0;
      for (const bit of bits) if (nm & bit) addSp += (bit === BIT_G) ? h.greenSpins : MID_POP_EXTRA_SPINS;
      spinsLeft += addSp; totalSpins += addSp;
      sfx.vesselPop(); triggerCabinetShake(); updateVesselsUI();
      showToast('MID-BONUS VESSEL POP!', `${maskToTitle(mask)} · +${addSp} Extra Spins!`);
    }

    if (hasSunVault() && ev.orbCount >= 6) bonusTotal += await runSunVaultBonus(grid, orbPrizes, stake);

    dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;
    updateHud();
    await sleep(Math.round(380 / (getMotorMult() * getBonusSpeed())));
  }

  recordFreeSpinMilestoneFeats(mask);
  const fsHit = recordPrestigeTierWin(bonusTotal, { skipHistory: true });
  recordBigHit('bonus', mask === 7 ? 'Triple Sanctum FS' : 'Sanctum Free Spins', bonusTotal);
  runtime.activeFeatureMask = 0;
  updateVesselsUI();
  sfx.win(2, runtime.hotStreak); spawnCoinShower(fsHit?.tier === 'jackpot' ? 56 : 42);
  const fsKicker = fsHit ? `${fsHit.label} · ${fsHit.pct.toFixed(1)}% OF PRESTIGE GOAL` : `${spinsPlayed} FREE SPINS COMPLETE`;
  const fsTierCls = (mask === 7 || fsHit?.tier === 'jackpot') ? 'tier-jackpot' : 'tier-mega';
  await showCabinetOverlay({
    kicker: fsKicker, title: mask === 7 ? 'TRIPLE SANCTUM VICTORY!' : 'FREE SPINS COMPLETE',
    amount: `+${fmtNum(bonusTotal)}`, sub: describeMask(mask),
    btnText: 'RETURN TO SANCTUM', autoMs: 2500, tierCls: fsTierCls,
  });
  checkAutoSmartStop('onBonus', `Free Spins completed (+${fmtNum(bonusTotal)} cr)!`);
  resetBaseModeHeader();
  return bonusTotal;
}


export {
  animateVaultTasks,
  applyAstralTripleChain,
  applyFeatureTransformsToGrid,
  maskToTitle,
  recordFreeSpinMilestoneFeats,
  runFreeSpinsBonus,
  runSunVaultBonus,
  simulateFreeSpinsFast,
  simulateSunVaultFast,
};
