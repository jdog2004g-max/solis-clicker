import { bjDealHand, bjDouble, bjHit, bjRebetAndDeal, bjRuntime, bjSplit, bjStand, enterBlackjack } from '../casino/blackjack-ui.js';
import { enterVideoPoker, vpDealOrDraw, vpStartDoubleUp, vpToggleAutoHold, vpToggleHold } from '../casino/videopoker-ui.js';
import { enterRoulette, rlSpin } from '../casino/roulette-ui.js';
import { bcDealOrReveal, enterBaccarat } from '../casino/baccarat-ui.js';
import { crRollDice, enterCraps } from '../casino/craps-ui.js';
import { sfx, syncWakeLock, triggerHaptic } from '../core/audio.js';
import { $, dom, makeInitialGridForEra, runtime } from '../core/dom.js';
import { CABINET_SKINS, LIVE_BASE_STRIPS, activeVolatility, canBuildWonder, eraCfg, eraHelpers, eraId, eraMeta, getAstralCost, getEffAutoLevel, getEffectiveStake, getUnspentCraftTokens, hasMastery, hasP1, isAutoBuyUnlocked, isAutoClaimUnlocked, isCabinetSkinUnlocked, isFastBonusUnlocked, isPrestigeReady, rebuildLiveStripsAndMath } from '../core/economy.js';
import { uiHooks } from '../core/hooks.js';
import { STORAGE_KEY, clearSaveSlot, decodeSaveCodeOrJson, defaultRootState, encodeSaveCode, fmtNum, hydrateRootState, loadRootFromSlot, rootState, saveRootToSlot, saveState, scheduleSaveState, setRootState, state } from '../core/state.js';
import { abortActiveSpinOrBonus, applyFxModeUI, awardCredits, claimBounty, getBonusMode, showToast, syncFastBonusFlag } from '../engine/fx-bounties.js';
import { activateShopPane, applyMobileControlsUI, clearWorkspaceSwipeStyles, dismissCabinetOverlay, runMobileSwipeTransition, scheduleMobileScrollLock, setMobileView, updateSmartStopsUI } from '../engine/overlays.js';
import { buildGrid, drawActiveOrbPrize, getPinnedPopoverCell, hideSymbolPopover, renderStaticGrid, sampleStops, setPinnedPopoverCell, showSymbolPopover } from '../engine/reels.js';
import { resetBaseModeHeader } from '../engine/overlays.js';
import { executeBonusBuy, handleSpinAction } from '../engine/spin.js';
import { ASTRAL_PERKS, ERA_ORDER, SOLAR_RELIC_DEFS } from '../math/index.js';
import { activatePatronBlessing, applyEraLayoutAndTheme, applyHapticsUI, applyProgressiveRevealUI, buildWonder, buyAllAffordableUpgrades, buyPantheonNode, buyUpgrade, closeEraPicker, openEraRulesModal, performAscension, refreshShopAffordability, renderCraftTab, renderDesktopTelemetryRail, renderLiveMathTab, renderMultiplierBreakdown, renderPantheonTab, renderPrestigeTab, renderSaveSlots, renderStats, renderTrophies, renderUpgrades, runLive25kVerifier, selectPatronGod, setVolatility, switchEra, updateEraSwitcherUI, updateHud, updatePatronBarUI, updateSpeedDialsUI, updateSpinDeckUI, updateTabNotificationDots, updateVesselsUI } from './panels.js';

function bindAllEvents() {
  /* =========================================================================
     12. EVENT BINDINGS & BOOT SEQUENCE
     ========================================================================= */
  ERA_ORDER.forEach((id) => {
    if (dom.eraBtns[id]) dom.eraBtns[id].addEventListener('click', () => switchEra(id));
  });
  if (dom.eraBtnBlackjack) {
    dom.eraBtnBlackjack.addEventListener('click', () => enterBlackjack());
  }
  if (dom.eraBtnVideoPoker) {
    dom.eraBtnVideoPoker.addEventListener('click', () => enterVideoPoker());
  }
  if (dom.eraBtnRoulette) {
    dom.eraBtnRoulette.addEventListener('click', () => enterRoulette());
  }
  if (dom.eraBtnBaccarat) {
    dom.eraBtnBaccarat.addEventListener('click', () => enterBaccarat());
  }
  if (dom.eraBtnCraps) {
    dom.eraBtnCraps.addEventListener('click', () => enterCraps());
  }

  const stepUnlockedWing = (dir) => {
    const wings = ERA_ORDER.filter((id) => rootState.unlockedEras[id]);
    if (rootState.blackjack?.unlocked) wings.push('blackjack', 'videopoker', 'roulette', 'baccarat', 'craps');
    if (wings.length <= 1) return;
    const curKey = rootState.inBlackjack
      ? (['videopoker', 'roulette', 'baccarat', 'craps'].includes(rootState.casinoGame) ? rootState.casinoGame : 'blackjack')
      : eraId();
    const curIdx = Math.max(0, wings.indexOf(curKey));
    const nextKey = wings[(curIdx + dir + wings.length) % wings.length];
    if (nextKey === 'blackjack') enterBlackjack();
    else if (nextKey === 'videopoker') enterVideoPoker();
    else if (nextKey === 'roulette') enterRoulette();
    else if (nextKey === 'baccarat') enterBaccarat();
    else if (nextKey === 'craps') enterCraps();
    else switchEra(nextKey);
  };
  if (dom.btnEraPrev) dom.btnEraPrev.addEventListener('click', () => { closeEraPicker(); stepUnlockedWing(-1); });
  if (dom.btnEraNext) dom.btnEraNext.addEventListener('click', () => { closeEraPicker(); stepUnlockedWing(1); });
  if (dom.btnEraPicker && dom.eraSwitcher) {
    dom.btnEraPicker.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const open = dom.eraSwitcher.classList.toggle('picker-open');
      dom.btnEraPicker.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) updateEraSwitcherUI();
    });
    document.addEventListener('click', (ev) => {
      if (dom.eraSwitcher.classList.contains('picker-open') && (!dom.eraNavShell || !dom.eraNavShell.contains(ev.target))) {
        closeEraPicker();
      }
    });
  }

  if (dom.btnHaptics) {
    dom.btnHaptics.addEventListener('click', () => {
      rootState.hapticsOn = !(rootState.hapticsOn !== false);
      applyHapticsUI();
      if (rootState.hapticsOn) triggerHaptic('tap');
      saveState();
      showToast(rootState.hapticsOn ? 'Haptics ON' : 'Haptics OFF', rootState.hapticsOn ? 'Tactile feedback enabled on supported devices.' : 'Vibration feedback muted.');
    });
  }
  if (dom.btnSettingsPopover && dom.settingsPopover) {
    dom.btnSettingsPopover.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const open = dom.settingsPopover.classList.toggle('open');
      dom.btnSettingsPopover.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', (ev) => {
      if (dom.settingsPopover.classList.contains('open') && !dom.settingsPopover.contains(ev.target) && ev.target !== dom.btnSettingsPopover) {
        dom.settingsPopover.classList.remove('open');
        dom.btnSettingsPopover.setAttribute('aria-expanded', 'false');
      }
    });
  }
  if (dom.btnQuickMute) {
    dom.btnQuickMute.addEventListener('click', () => {
      rootState.soundOn = !rootState.soundOn;
      sfx.on = rootState.soundOn;
      if (rootState.soundOn) sfx.unlock();
      dom.btnQuickMute.textContent = rootState.soundOn ? '🔊' : '🔇';
      dom.btnQuickMute.classList.toggle('active', rootState.soundOn);
      updateHud(); saveState();
    });
  }
  if (dom.btnEraRules) dom.btnEraRules.addEventListener('click', () => openEraRulesModal());
  if (dom.btnCloseEraRules && dom.eraRulesModal) {
    dom.btnCloseEraRules.addEventListener('click', () => dom.eraRulesModal.classList.remove('open'));
    dom.eraRulesModal.addEventListener('click', (ev) => {
      if (ev.target === dom.eraRulesModal) dom.eraRulesModal.classList.remove('open');
    });
  }
  if (dom.totalMultReadout && dom.multBreakdownPopover) {
    dom.totalMultReadout.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const open = dom.multBreakdownPopover.classList.toggle('open');
      dom.totalMultReadout.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) renderMultiplierBreakdown();
    });
    document.addEventListener('click', (ev) => {
      if (dom.multBreakdownPopover.classList.contains('open') && !dom.multBreakdownPopover.contains(ev.target) && ev.target !== dom.totalMultReadout) {
        dom.multBreakdownPopover.classList.remove('open');
        dom.totalMultReadout.setAttribute('aria-expanded', 'false');
      }
    });
  }
  if (dom.btnSaveWinCard) {
    dom.btnSaveWinCard.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (runtime.lastWinBreakdown) uiHooks.exportTrophyCardPNG(runtime.lastWinBreakdown);
    });
  }
  if (dom.bigHitsList) {
    dom.bigHitsList.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-slot-card]');
      if (!btn) return;
      const h = rootState.bigHits?.[Number(btn.dataset.slotCard)];
      if (h) uiHooks.exportTrophyCardPNG({ era: h.eraName || h.era, label: h.title, amountText: `+${fmtNum(h.amount)} ${h.short || 'cr'}`, breakdown: h.breakdown, ts: h.ts });
    });
  }

  if (dom.btnRailClaimBounty) dom.btnRailClaimBounty.addEventListener('click', () => claimBounty());
  if (dom.btnRailJumpPrestige) {
    dom.btnRailJumpPrestige.addEventListener('click', () => {
      activateShopPane('panePrestige');
    });
  }
  if (dom.railErasFeed) {
    dom.railErasFeed.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-rail-era]');
      if (btn && btn.dataset.railEra) switchEra(btn.dataset.railEra);
    });
  }
  window.addEventListener('resize', () => renderDesktopTelemetryRail(), { passive: true });

  if (dom.patronGodList) {
    dom.patronGodList.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-patron]');
      if (btn) selectPatronGod(btn.dataset.patron);
    });
  }
  if (dom.btnPatronActive) {
    dom.btnPatronActive.addEventListener('click', () => activatePatronBlessing());
  }
  if (dom.smartStopsRow) {
    dom.smartStopsRow.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-stop]');
      if (!btn) return;
      const key = btn.dataset.stop;
      if (!rootState.autoStops) rootState.autoStops = { onBonus: false, onBigWin: false, onPrestige: false };
      rootState.autoStops[key] = !rootState.autoStops[key];
      sfx.unlock(); sfx.upgrade();
      updateSmartStopsUI();
      saveState();
    });
  }

  let spinHoldSuppressedUntil = 0;
  function bindSpinButton(btnEl) {
    if (!btnEl) return;
    let holdTimer = null;
    const clearHold = () => { if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; } };
    btnEl.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      clearHold();
      holdTimer = setTimeout(() => {
        holdTimer = null;
        if (getEffAutoLevel() < 1) return;
        spinHoldSuppressedUntil = performance.now() + 450;
        sfx.unlock();
        state.autoPlayOn = !state.autoPlayOn;
        triggerHaptic([16, 30, 16]);
        updateSpinDeckUI();
        saveState();
        showToast(state.autoPlayOn ? 'Auto-Play ON' : 'Auto-Play OFF', 'Hold SPIN for 0.6s anytime to toggle Auto-Play.');
      }, 600);
    });
    btnEl.addEventListener('pointerup', clearHold);
    btnEl.addEventListener('pointercancel', clearHold);
    btnEl.addEventListener('pointerleave', clearHold);
    btnEl.addEventListener('click', () => {
      if (performance.now() < spinHoldSuppressedUntil) return;
      handleSpinAction();
    });
  }
  bindSpinButton(dom.btnSpin);
  const toggleAutoPlay = () => {
    if (getEffAutoLevel() < 1) return;
    sfx.unlock(); state.autoPlayOn = !state.autoPlayOn; triggerHaptic(14); updateSpinDeckUI(); saveState();
  };
  dom.btnAutoToggle.addEventListener('click', toggleAutoPlay);

  bindSpinButton(dom.mobBtnSpin);
  if (dom.mobBtnAuto) dom.mobBtnAuto.addEventListener('click', toggleAutoPlay);
  if (dom.mobBtnPatron) dom.mobBtnPatron.addEventListener('click', () => activatePatronBlessing());
  if (dom.playBountyPill) dom.playBountyPill.addEventListener('click', () => claimBounty());

  const closeMobileSettings = () => {
    if (dom.topActionsDrawer) dom.topActionsDrawer.classList.remove('mobile-settings-open');
    if (dom.btnMobileSettings) {
      dom.btnMobileSettings.classList.remove('open');
      dom.btnMobileSettings.setAttribute('aria-expanded', 'false');
    }
  };
  if (dom.btnMobileSettings && dom.topActionsDrawer) {
    dom.btnMobileSettings.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const open = dom.topActionsDrawer.classList.toggle('mobile-settings-open');
      dom.btnMobileSettings.classList.toggle('open', open);
      dom.btnMobileSettings.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', (ev) => {
      if (dom.topActionsDrawer.classList.contains('mobile-settings-open') && !ev.target.closest('#topActionsDrawer') && !ev.target.closest('#btnMobileSettings')) {
        closeMobileSettings();
      }
    });
  }

  if (dom.btnDesktopSpeed && dom.speedDialsPanel) {
    dom.btnDesktopSpeed.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const open = dom.speedDialsPanel.classList.toggle('open');
      dom.btnDesktopSpeed.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', (ev) => {
      if (dom.speedDialsPanel.classList.contains('open') && !ev.target.closest('#speedDialsPanel') && !ev.target.closest('#btnDesktopSpeed')) {
        dom.speedDialsPanel.classList.remove('open');
        dom.btnDesktopSpeed.setAttribute('aria-expanded', 'false');
      }
    });
  }
  if (dom.rngSpinSpeed) {
    dom.rngSpinSpeed.addEventListener('input', () => {
      rootState.spinSpeedIdx = Math.max(0, Math.min(4, Number(dom.rngSpinSpeed.value)));
      updateSpeedDialsUI();
      scheduleSaveState();
    });
  }
  if (dom.rngBonusSpeed) {
    dom.rngBonusSpeed.addEventListener('input', () => {
      rootState.bonusSpeedIdx = Math.max(0, Math.min(4, Number(dom.rngBonusSpeed.value)));
      updateSpeedDialsUI();
      scheduleSaveState();
    });
  }

  if (dom.btnWakeLock) {
    dom.btnWakeLock.addEventListener('click', () => {
      rootState.wakeLockOn = !rootState.wakeLockOn;
      syncWakeLock();
      saveState();
      showToast(rootState.wakeLockOn ? 'Wake Lock Enabled' : 'Wake Lock Disabled', rootState.wakeLockOn ? 'Screen will stay awake while Auto-Play is running.' : 'Screen will follow your normal sleep timer.');
    });
  }

  if (dom.mobileBonusBanner) {
    dom.mobileBonusBanner.addEventListener('click', () => {
      closeMobileSettings();
      hideSymbolPopover();
      setMobileView('play');
      window.scrollTo({ top: 0, behavior: 'instant' });
      scheduleMobileScrollLock();
    });
  }

  if (dom.btnMobileControlsToggle) {
    dom.btnMobileControlsToggle.addEventListener('click', () => {
      rootState.mobileControlsExpanded = !rootState.mobileControlsExpanded;
      applyMobileControlsUI();
      saveState();
    });
  }

  if (dom.mobileNavBar) {
    dom.mobileNavBar.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-mob-nav]');
      if (!btn) return;
      closeMobileSettings();
      hideSymbolPopover();
      setMobileView(btn.dataset.mobNav);
      window.scrollTo({ top: 0, behavior: 'instant' });
      scheduleMobileScrollLock();
    });
  }
  if (dom.subMathBtnMobile) {
    dom.subMathBtnMobile.addEventListener('click', () => {
      activateShopPane('paneMath');
      window.scrollTo({ top: 0, behavior: 'instant' });
      scheduleMobileScrollLock();
    });
  }
  if (dom.btnMobileBackStats) {
    dom.btnMobileBackStats.addEventListener('click', () => {
      activateShopPane('paneStats');
      window.scrollTo({ top: 0, behavior: 'instant' });
      scheduleMobileScrollLock();
    });
  }

  dom.btnVolMedium.addEventListener('click', () => setVolatility('medium'));
  dom.btnVolHigh.addEventListener('click', () => setVolatility('high'));
  dom.btnVolExtreme.addEventListener('click', () => setVolatility('extreme'));

  dom.cabinetOverlay.addEventListener('click', () => dismissCabinetOverlay());
  dom.ovBtn.addEventListener('click', (ev) => { ev.stopPropagation(); dismissCabinetOverlay(true); });
  dom.btnClaimBounty.addEventListener('click', () => claimBounty());

  document.querySelectorAll('.buy-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      rootState.buyMode = btn.dataset.buymode;
      renderUpgrades();
      saveState();
    });
  });
  if (dom.btnBuyAllAff) dom.btnBuyAllAff.addEventListener('click', () => buyAllAffordableUpgrades());

  dom.craftBody.addEventListener('click', (ev) => {
    const placeBtn = ev.target.closest('[data-craft-type]');
    if (placeBtn && !placeBtn.disabled) {
      const key = placeBtn.dataset.craftType, reel = Number(placeBtn.dataset.craftReel);
      sfx.unlock(); sfx.upgrade();
      state.craft[key].push(reel);
      rebuildLiveStripsAndMath(); renderCraftTab(); renderLiveMathTab(); updateTabNotificationDots(); saveState();
      return;
    }
    const autoBtn = ev.target.closest('[data-craft-auto]');
    if (autoBtn && !autoBtn.disabled) {
      const key = autoBtn.dataset.craftAuto;
      const cap = key === 'wilds' ? (state.upg.addWilds || 0) : key === 'orbs' ? (state.upg.addOrbs || 0) : (state.upg.addRelics || 0);
      const reels = key === 'wilds' ? eraCfg().wildReels : Array.from({ length: eraMeta().cols }, (_, i) => i);
      while (state.craft[key].length < cap) state.craft[key].push(reels[state.craft[key].length % reels.length]);
      sfx.unlock(); sfx.upgrade();
      rebuildLiveStripsAndMath(); renderCraftTab(); renderLiveMathTab(); updateTabNotificationDots(); saveState();
      return;
    }
    const resetBtn = ev.target.closest('[data-craft-reset]');
    if (resetBtn && !resetBtn.disabled) {
      state.craft[resetBtn.dataset.craftReset] = [];
      rebuildLiveStripsAndMath(); renderCraftTab(); renderLiveMathTab(); updateTabNotificationDots(); saveState();
    }
  });

  dom.btnFastBonus.addEventListener('click', () => {
    const cur = getBonusMode();
    const fastAvail = isFastBonusUnlocked();
    const next = cur === 'interactive'
      ? 'autoWatch'
      : (cur === 'autoWatch' && fastAvail)
        ? 'fast'
        : 'interactive';
    rootState.bonusMode = next;
    syncFastBonusFlag();
    updateHud();
    saveState();
    const msg = next === 'interactive'
      ? 'Interactive bonuses now wait for your clicks!'
      : next === 'autoWatch'
        ? 'Auto-chooses interactive picks while still playing the full animated bonus!'
        : 'Instant Fast-Skip enabled for rapid bonus resolution!';
    showToast(`Bonus Mode: ${next === 'fast' ? 'Fast Skip' : next === 'autoWatch' ? 'Auto-Watch' : 'Interactive'}`, msg);
  });
  dom.btnFxMode.addEventListener('click', () => {
    rootState.lowFx = !rootState.lowFx;
    applyFxModeUI();
    saveState();
  });
  dom.btnNotation.addEventListener('click', () => {
    rootState.scientific = !rootState.scientific;
    updateHud(); renderUpgrades(); if (runtime.activeTab === 'panePrestige') renderPrestigeTab(); if (runtime.activeTab === 'paneMath') renderLiveMathTab(); saveState();
  });
  dom.btnSound.addEventListener('click', () => {
    rootState.soundOn = !rootState.soundOn; sfx.on = rootState.soundOn;
    if (rootState.soundOn) sfx.unlock();
    if (dom.btnQuickMute) {
      dom.btnQuickMute.textContent = rootState.soundOn ? '🔊' : '🔇';
      dom.btnQuickMute.classList.toggle('active', rootState.soundOn);
    }
    updateHud(); saveState();
  });

  document.querySelectorAll('.shop-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => activateShopPane(btn.dataset.pane));
  });

  dom.subStatsBtn.addEventListener('click', () => {
    runtime.statsSubTab = 'stats';
    dom.subStatsBtn.classList.add('active'); dom.subTrophiesBtn.classList.remove('active');
    dom.subStatsView.style.display = 'block'; dom.subTrophiesView.style.display = 'none';
    renderStats();
  });
  dom.subTrophiesBtn.addEventListener('click', () => {
    runtime.statsSubTab = 'trophies';
    dom.subTrophiesBtn.classList.add('active'); dom.subStatsBtn.classList.remove('active');
    dom.subStatsView.style.display = 'none'; dom.subTrophiesView.style.display = 'block';
    renderTrophies();
  });

  let holdBuyDelayTimer = null;
  let holdBuyRepeatTimer = null;
  let holdBuyTargetBtn = null;
  let lastPointerBuyAt = 0;

  function stopHoldBuy() {
    if (holdBuyDelayTimer) { clearTimeout(holdBuyDelayTimer); holdBuyDelayTimer = null; }
    if (holdBuyRepeatTimer) { clearInterval(holdBuyRepeatTimer); holdBuyRepeatTimer = null; }
    holdBuyTargetBtn = null;
  }

  dom.upgradeList.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    const btn = ev.target.closest('[data-buy]');
    if (!btn || btn.disabled) return;
    stopHoldBuy();
    const id = btn.dataset.buy;
    lastPointerBuyAt = performance.now();
    if (!buyUpgrade(id)) return;
    holdBuyTargetBtn = btn;
    holdBuyDelayTimer = setTimeout(() => {
      holdBuyDelayTimer = null;
      holdBuyRepeatTimer = setInterval(() => {
        if (!holdBuyTargetBtn || holdBuyTargetBtn.disabled || !buyUpgrade(id)) stopHoldBuy();
      }, 75);
    }, 320);
  });
  dom.upgradeList.addEventListener('pointerout', (ev) => {
    if (holdBuyTargetBtn && !holdBuyTargetBtn.contains(ev.relatedTarget)) stopHoldBuy();
  });
  window.addEventListener('pointerup', stopHoldBuy);
  window.addEventListener('pointercancel', stopHoldBuy);
  window.addEventListener('blur', stopHoldBuy);

  dom.upgradeList.addEventListener('click', (ev) => {
    // Keyboard activation (Enter/Space) fires click without pointerdown; skip duplicate mouse click right after pointerdown
    if (performance.now() - lastPointerBuyAt < 450 && ev.detail > 0) return;
    const btn = ev.target.closest('[data-buy]');
    if (btn && !btn.disabled) buyUpgrade(btn.dataset.buy);
  });

  dom.eraWonderBanner.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-build-wonder]');
    if (btn) buildWonder(btn.dataset.buildWonder);
  });

  if (dom.masteryChallengeBox) {
    dom.masteryChallengeBox.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-select-challenge]');
      if (!btn) return;
      state.nextChallenge = btn.dataset.selectChallenge;
      sfx.unlock(); sfx.safeDialClick();
      renderPrestigeTab();
      saveState();
    });
  }

  dom.wondersList.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-build-wonder]');
    if (btn && !btn.disabled) buildWonder(btn.dataset.buildWonder);
  });

  dom.pantheonTree.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-buy-pantheon]');
    if (btn && !btn.disabled) buyPantheonNode(btn.dataset.buyPantheon);
  });

  dom.solarRelicsList.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-buy-relic]');
    if (!btn || btn.disabled) return;
    const def = SOLAR_RELIC_DEFS.find((r) => r.id === btn.dataset.buyRelic);
    if (!def || state.solarRelics[def.id] || state.shards < def.cost) return;
    sfx.unlock(); sfx.ascend();
    state.shards -= def.cost;
    state.solarRelics[def.id] = true;
    rebuildLiveStripsAndMath(); renderPrestigeTab(); renderLiveMathTab(); updateHud(); saveState();
    showToast(`Mastery Relic Claimed: ${def.name}`, def.desc);
  });

  dom.btnAscend.addEventListener('click', () => performAscension());

  dom.astralList.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-buy-astral]');
    if (!btn || btn.disabled) return;
    const def = ASTRAL_PERKS.find((a) => a.id === btn.dataset.buyAstral);
    if (!def || (def.minMastery && !hasMastery())) return;
    const lvl = state.astral[def.id] || 0, cost = getAstralCost(def);
    if (lvl >= def.max || state.shards < cost) return;
    sfx.unlock(); state.shards -= cost; state.astral[def.id] = lvl + 1; sfx.upgrade();
    rebuildLiveStripsAndMath(); applyProgressiveRevealUI(); renderPrestigeTab(); renderLiveMathTab(); updateHud(); updateSpinDeckUI(); saveState();
    showToast(`Astral Perk Upgraded: ${def.name}`, `Now Rank ${lvl + 1}/${def.max}`);
  });

  dom.btnRunVerify.addEventListener('click', () => runLive25kVerifier());

  dom.btnClaimOffline.addEventListener('click', () => {
    const amt = runtime.pendingOfflineCredits;
    runtime.pendingOfflineCredits = 0;
    dom.offlineModal.classList.remove('open');
    if (amt > 0) {
      sfx.unlock(); sfx.win(1, 1);
      awardCredits(amt, { popup: true, popupText: `OFFLINE +${fmtNum(amt)}!`, popupCls: 'big' });
      updateHud(); refreshShopAffordability(); saveState();
    }
  });

  if (dom.rngMasterVol) {
    dom.rngMasterVol.addEventListener('input', () => {
      const pct = Math.max(0, Math.min(100, Number(dom.rngMasterVol.value) || 0));
      rootState.masterVol = pct / 100;
      sfx.unlock();
      updateSpeedDialsUI();
      sfx.safeDialClick();
      saveState();
    });
  }
  if (dom.nextUnlockBar) {
    dom.nextUnlockBar.addEventListener('click', () => {
      const dest = canBuildWonder(eraId()) ? 'panePantheon' : 'panePrestige';
      if (window.innerWidth <= 820) setMobileView(dest);
      else activateShopPane(dest);
    });
  }
  if (dom.btnAutoClaimBounty) {
    dom.btnAutoClaimBounty.addEventListener('click', () => {
      if (!isAutoClaimUnlocked()) return;
      rootState.autoClaimBounties = !rootState.autoClaimBounties;
      sfx.unlock(); sfx.upgrade();
      updateHud(); saveState();
    });
  }
  if (dom.btnAutoBuyUpg) {
    dom.btnAutoBuyUpg.addEventListener('click', () => {
      if (!isAutoBuyUnlocked()) return;
      rootState.autoBuyUpgrades = !rootState.autoBuyUpgrades;
      sfx.unlock(); sfx.upgrade();
      updateHud(); saveState();
      showToast(rootState.autoBuyUpgrades ? 'Auto-Buy Upgrades ON' : 'Auto-Buy Upgrades OFF', rootState.autoBuyUpgrades ? 'Automatically invests in cheapest affordable upgrades between spins.' : 'Manual upgrade buying restored.');
    });
  }
  if (dom.btnAutoPlaceAllCraft) {
    dom.btnAutoPlaceAllCraft.addEventListener('click', () => {
      const cfg = eraCfg();
      const cols = eraMeta().cols;
      const allReels = Array.from({ length: cols }, (_, i) => i);
      const tok = getUnspentCraftTokens();
      if (tok.total <= 0) return;
      sfx.unlock(); sfx.upgrade();
      for (let i = 0; i < tok.wildLeft; i++) state.craft.wilds.push(cfg.wildReels[state.craft.wilds.length % cfg.wildReels.length]);
      for (let i = 0; i < tok.orbLeft; i++) state.craft.orbs.push(allReels[state.craft.orbs.length % cols]);
      for (let i = 0; i < tok.relLeft; i++) state.craft.relics.push(allReels[state.craft.relics.length % cols]);
      rebuildLiveStripsAndMath();
      renderCraftTab(); renderLiveMathTab(); updateHud(); updateTabNotificationDots(); saveState();
      showToast(`Auto-Placed ${tok.total} Craft Tokens!`, 'Balanced evenly across all valid reels.');
    });
  }
  if (dom.pantheonFilterBar) {
    dom.pantheonFilterBar.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-pfilter]');
      if (!btn) return;
      rootState.pantheonFilter = btn.dataset.pfilter;
      renderPantheonTab();
      saveState();
    });
  }
  if (dom.cabinetSkinsGrid) {
    dom.cabinetSkinsGrid.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-equip-skin]');
      if (!btn || btn.disabled) return;
      const sk = CABINET_SKINS.find((x) => x.id === btn.dataset.equipSkin);
      if (!sk || !isCabinetSkinUnlocked(sk)) return;
      rootState.cabinetSkin = sk.id;
      sfx.unlock(); sfx.upgrade();
      applyEraLayoutAndTheme();
      renderTrophies();
      saveState();
      showToast(`Cabinet Frame: ${sk.name}`, 'Cosmetic frame applied to your slot cabinet!');
    });
  }

  const importModalEl = $('importModal'), importTextEl = $('importTextarea');

  if (dom.btnCopySaveCode) {
    dom.btnCopySaveCode.addEventListener('click', () => {
      saveState();
      const code = encodeSaveCode(rootState);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(
          () => showToast('Save Code Copied!', 'Paste this SOLIS1:... code on your phone or desktop to transfer all 9 Eras!'),
          () => { importTextEl.value = code; importModalEl.classList.add('open'); importTextEl.select(); }
        );
      } else {
        importTextEl.value = code;
        importModalEl.classList.add('open');
        importTextEl.select();
      }
    });
  }

  dom.btnExportSave.addEventListener('click', () => {
    saveState();
    const json = JSON.stringify(rootState, null, 2);
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'solis-clicker-save.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Save JSON Downloaded!', 'Saved solis-clicker-save.json with all 9 Eras.');
    } catch {
      showToast('Save Stored', `${json.length} bytes stored in localStorage.`);
    }
  });

  $('btnImportSave').addEventListener('click', () => { importTextEl.value = ''; importModalEl.classList.add('open'); importTextEl.focus(); });
  const applyImportedRootState = (parsed, toastTitle = 'Save Imported!') => {
    abortActiveSpinOrBonus();
    uiHooks.resetCasinoRuntimes();
    setRootState(hydrateRootState(parsed));
    const wantCasino = Boolean(rootState.inBlackjack && rootState.blackjack?.unlocked);
    const wantGame = rootState.casinoGame || 'blackjack';
    rootState.inBlackjack = false;
    dom.app.classList.remove('mode-blackjack');
    dom.app.removeAttribute('data-bj-mob');
    if (dom.bjWorkspace) dom.bjWorkspace.removeAttribute('data-casino-game');
    runtime.displayCredits = state.credits;
    runtime.hotStreak = 0; runtime.recentEarnings = [];
    runtime.bountyBuffUntil = 0; runtime.goldenBuffUntil = 0; runtime.resonanceBuffUntil = 0;
    runtime.patronActiveUntil = 0; runtime.patronCooldownUntil = 0; runtime.patronActiveKind = null;
    runtime.pendingVolatility = null; runtime.activeFeatureMask = 0;
    runtime.activeRuneSpots = null; runtime.activeRadarLocks = null; runtime.activeLockedSplits = null;
    runtime.wasPrestigeReady = isPrestigeReady();
    runtime.sessionPoints = [state.runCredits];
    runtime.sessionLuck = { spins: 0, totalStake: 0, totalWin: 0, spinsSinceHold: 0, spinsSinceFs: 0, recentMults: [] };
    runtime.currentGrid = makeInitialGridForEra(eraId());
    if (dom.settingsPopover) dom.settingsPopover.classList.remove('open');
    if (dom.multBreakdownPopover) dom.multBreakdownPopover.classList.remove('open');
    if (dom.eraRulesModal) dom.eraRulesModal.classList.remove('open');
    importModalEl.classList.remove('open');

    rebuildLiveStripsAndMath();
    applyEraLayoutAndTheme();
    applyProgressiveRevealUI();
    updateSpeedDialsUI();
    if (activeVolatility() !== 'medium') {
      runtime.currentGrid = buildGrid(LIVE_BASE_STRIPS, sampleStops(LIVE_BASE_STRIPS));
    }
    const impOrbs = {};
    const cfg = eraCfg();
    const { cols, rows } = eraMeta();
    if (hasP1()) {
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) if (runtime.currentGrid[c][r] === cfg.orbSym) impOrbs[`${c},${r}`] = drawActiveOrbPrize();
    }
    renderStaticGrid(runtime.currentGrid, impOrbs, eraHelpers().wildMult, getEffectiveStake());
    renderUpgrades(); renderCraftTab(); renderPrestigeTab(); renderPantheonTab(); renderLiveMathTab(); renderTrophies(); renderStats(); renderSaveSlots(); uiHooks.renderResortHub();
    updateVesselsUI(); updateSpinDeckUI(); updateHud(); updateTabNotificationDots(); resetBaseModeHeader();
    saveState();
    if (wantCasino) {
      if (wantGame === 'videopoker') enterVideoPoker({ silent: true });
      else if (wantGame === 'roulette') enterRoulette({ silent: true });
      else if (wantGame === 'baccarat') enterBaccarat({ silent: true });
      else if (wantGame === 'craps') enterCraps({ silent: true });
      else enterBlackjack({ silent: true });
    }
    const gameLabel = wantGame === 'videopoker' ? 'Video Poker' : wantGame === 'roulette' ? 'Roulette' : 'Blackjack';
    showToast(toastTitle, wantCasino ? `Restored Wing X ${gameLabel} cleanly.` : `Restored ${eraMeta().name} & Pantheon progress cleanly.`);
  };

  if (dom.btnAutoPatron) {
    dom.btnAutoPatron.addEventListener('click', () => {
      rootState.autoPatronOn = !rootState.autoPatronOn;
      sfx.unlock(); sfx.safeDialClick();
      updatePatronBarUI(); saveState();
      showToast(rootState.autoPatronOn ? 'Auto-Patron ON' : 'Auto-Patron OFF', rootState.autoPatronOn ? 'Fires your Patron blessing off cooldown during Auto-Play.' : 'Manual Patron activation restored.');
    });
  }

  if (dom.bonusBuyRow) {
    dom.bonusBuyRow.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-bonus-buy]');
      if (!btn || btn.disabled) return;
      executeBonusBuy(btn.dataset.bonusBuy);
    });
  }

  if (dom.craftPresetsBar) {
    dom.craftPresetsBar.addEventListener('click', (ev) => {
      const saveBtn = ev.target.closest('[data-craft-preset-save]');
      if (saveBtn) {
        const idx = Number(saveBtn.dataset.craftPresetSave);
        if (!Array.isArray(state.craftPresets)) state.craftPresets = [null, null, null];
        state.craftPresets[idx] = {
          name: `Preset ${idx + 1}`,
          wilds: (state.craft.wilds || []).slice(),
          orbs: (state.craft.orbs || []).slice(),
          relics: (state.craft.relics || []).slice(),
        };
        sfx.unlock(); sfx.upgrade();
        renderCraftTab(); saveState();
        showToast(`Saved Craft Preset ${idx + 1}`, 'Loadout stored for this Era.');
        return;
      }
      const loadBtn = ev.target.closest('[data-craft-preset-load]');
      if (loadBtn && !loadBtn.disabled) {
        const idx = Number(loadBtn.dataset.craftPresetLoad);
        const pr = state.craftPresets?.[idx];
        if (!pr) return;
        const cfg = eraCfg();
        const cols = eraMeta().cols;
        state.craft.wilds = (pr.wilds || []).filter((r) => cfg.wildReels.includes(r)).slice(0, state.upg.addWilds || 0);
        state.craft.orbs = hasP1() ? (pr.orbs || []).filter((r) => r >= 0 && r < cols).slice(0, state.upg.addOrbs || 0) : [];
        state.craft.relics = (state.ascensions >= 2) ? (pr.relics || []).filter((r) => r >= 0 && r < cols).slice(0, state.upg.addRelics || 0) : [];
        sfx.unlock(); sfx.upgrade();
        rebuildLiveStripsAndMath();
        renderCraftTab(); renderLiveMathTab(); updateHud(); updateTabNotificationDots(); saveState();
        showToast(`Loaded Craft Preset ${idx + 1}`, 'Reel strips rebuilt with your saved loadout.');
      }
    });
  }

  if (dom.saveSlotsList) {
    dom.saveSlotsList.addEventListener('click', (ev) => {
      const sBtn = ev.target.closest('[data-save-slot-save]');
      if (sBtn) {
        const idx = Number(sBtn.dataset.saveSlotSave);
        saveRootToSlot(idx, rootState);
        sfx.unlock(); sfx.upgrade();
        renderSaveSlots();
        showToast(`Saved to Slot ${idx + 1}`, `${eraMeta().name} build backed up locally.`);
        return;
      }
      const lBtn = ev.target.closest('[data-save-slot-load]');
      if (lBtn && !lBtn.disabled) {
        const idx = Number(lBtn.dataset.saveSlotLoad);
        const parsed = loadRootFromSlot(idx);
        if (parsed) applyImportedRootState(parsed, `Loaded Save Slot ${idx + 1}!`);
        return;
      }
      const cBtn = ev.target.closest('[data-save-slot-clear]');
      if (cBtn) {
        const idx = Number(cBtn.dataset.saveSlotClear);
        clearSaveSlot(idx);
        sfx.safeDialClick();
        renderSaveSlots();
        showToast(`Cleared Slot ${idx + 1}`, 'Local save slot removed.');
      }
    });
  }

  $('btnCancelImport').addEventListener('click', () => importModalEl.classList.remove('open'));
  $('btnConfirmImport').addEventListener('click', () => {
    try {
      const parsed = decodeSaveCodeOrJson(importTextEl.value);
      if (!parsed || typeof parsed !== 'object' || (typeof parsed.credits !== 'number' && !parsed.eras)) {
        showToast('Invalid Save JSON', 'Save must be a valid Solis Clicker JSON object.');
        return;
      }
      applyImportedRootState(parsed, 'Save Imported!');
    } catch {
      showToast('Invalid Save JSON', 'Could not parse JSON — check for missing braces.');
    }
  });

  dom.btnHardReset.addEventListener('click', () => {
    const now = performance.now();
    if (now > runtime.resetConfirmUntil) {
      runtime.resetConfirmUntil = now + 5000;
      dom.btnHardReset.textContent = 'Click Again to Confirm Hard Reset';
      setTimeout(() => { if (performance.now() >= runtime.resetConfirmUntil) dom.btnHardReset.textContent = 'Hard Reset All Progress'; }, 5100);
      return;
    }
    abortActiveSpinOrBonus();
    uiHooks.resetCasinoRuntimes();
    window.localStorage.removeItem(STORAGE_KEY);
    setRootState(defaultRootState());
    dom.app.classList.remove('mode-blackjack');
    dom.app.removeAttribute('data-bj-mob');
    if (dom.bjWorkspace) dom.bjWorkspace.removeAttribute('data-casino-game');
    runtime.displayCredits = 0; runtime.hotStreak = 0; runtime.recentEarnings = []; runtime.resetConfirmUntil = 0;
    runtime.bountyBuffUntil = 0; runtime.goldenBuffUntil = 0; runtime.resonanceBuffUntil = 0;
    runtime.patronActiveUntil = 0; runtime.patronCooldownUntil = 0; runtime.patronActiveKind = null;
    runtime.pendingVolatility = null; runtime.activeFeatureMask = 0;
    runtime.wasPrestigeReady = false; runtime.sessionPoints = [0];
    runtime.sessionLuck = { spins: 0, totalStake: 0, totalWin: 0, spinsSinceHold: 0, spinsSinceFs: 0, recentMults: [] };
    if (dom.settingsPopover) dom.settingsPopover.classList.remove('open');
    if (dom.multBreakdownPopover) dom.multBreakdownPopover.classList.remove('open');
    if (dom.eraRulesModal) dom.eraRulesModal.classList.remove('open');
    runtime.activeRuneSpots = null; runtime.activeRadarLocks = null; runtime.activeLockedSplits = null;
    runtime.currentGrid = makeInitialGridForEra('egypt');
    dom.btnHardReset.textContent = 'Hard Reset All Progress';
    rebuildLiveStripsAndMath(); applyEraLayoutAndTheme(); applyProgressiveRevealUI(); updateSpeedDialsUI();
    renderStaticGrid(runtime.currentGrid, {}, eraHelpers().wildMult, getEffectiveStake());
    renderUpgrades(); renderCraftTab(); renderPrestigeTab(); renderPantheonTab(); renderLiveMathTab(); renderTrophies(); renderStats(); renderSaveSlots(); uiHooks.renderResortHub();
    updateVesselsUI(); updateSpinDeckUI(); updateHud(); updateTabNotificationDots(); resetBaseModeHeader();
    showToast('Progress Reset', 'Fresh Run I Ancient Egypt cabinet ready!');
  });

  dom.reelsViewport.addEventListener('pointerover', (ev) => {
    if (ev.pointerType === 'touch' || runtime.phase !== 'IDLE' || getPinnedPopoverCell()) return;
    const cell = ev.target.closest('.sym-cell[data-sym]');
    if (cell) showSymbolPopover(cell.dataset.sym, cell);
  });
  dom.reelsViewport.addEventListener('pointerout', (ev) => {
    if (getPinnedPopoverCell()) return;
    const related = ev.relatedTarget && ev.relatedTarget.closest ? ev.relatedTarget.closest('.sym-cell[data-sym]') : null;
    if (!related) hideSymbolPopover();
  });
  dom.reelsViewport.addEventListener('click', (ev) => {
    if (runtime.phase === 'SPINNING') {
      hideSymbolPopover();
      handleSpinAction();
      return;
    }
    if (runtime.phase !== 'IDLE') return;
    const cell = ev.target.closest('.sym-cell[data-sym]');
    if (!cell) { hideSymbolPopover(); return; }
    if (getPinnedPopoverCell() === cell) { hideSymbolPopover(); return; }
    setPinnedPopoverCell(cell);
    showSymbolPopover(cell.dataset.sym, cell);
  });

  // Mobile Zone Swipes with Live Rubber-Band Drag + 2-Stage Slide Transition
  // Top 42% -> Switch Unlocked Eras (all pages); Bottom 58% -> Switch Page Tabs
  const MOBILE_SWIPE_TABS = ['play', 'paneUpgrades', 'paneCraft', 'panePrestige', 'panePantheon', 'paneStats'];
  let swipeStartX = 0, swipeStartY = 0, swipeStartT = 0, swipeBlocked = false, swipeDragging = false, swipeZoneTop = false;

  function resolveSwipeTarget(isTopZone, dx) {
    if (isTopZone) {
      const unlockedList = ERA_ORDER.filter((id) => rootState.unlockedEras[id]);
      if (unlockedList.length <= 1) return null;
      const ci = unlockedList.indexOf(eraId());
      const ni = dx < 0 ? Math.min(unlockedList.length - 1, ci + 1) : Math.max(0, ci - 1);
      if (ni === ci) return null;
      return { kind: 'era', id: unlockedList[ni] };
    }
    const view = dom.app.getAttribute('data-mobile-view') || 'play';
    const curKey = view === 'play' ? 'play' : (runtime.activeTab === 'paneMath' ? 'paneStats' : runtime.activeTab);
    const curIdx = Math.max(0, MOBILE_SWIPE_TABS.indexOf(curKey));
    const nextIdx = dx < 0 ? Math.min(MOBILE_SWIPE_TABS.length - 1, curIdx + 1) : Math.max(0, curIdx - 1);
    if (nextIdx === curIdx) return null;
    return { kind: 'tab', tab: MOBILE_SWIPE_TABS[nextIdx] };
  }

  function snapBackSwipeDrag() {
    const el = dom.workspaceGrid;
    if (!el || !swipeDragging) return;
    swipeDragging = false;
    el.style.transition = 'transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease-out';
    el.style.transform = 'translateX(0px)';
    el.style.opacity = '1';
    setTimeout(() => {
      if (!swipeDragging) clearWorkspaceSwipeStyles();
    }, 190);
  }

  if (dom.app) {
    dom.app.addEventListener('touchstart', (ev) => {
      if (rootState.inBlackjack || window.innerWidth > 820 || rootState.mobileSwipesOn === false || ev.touches.length !== 1) { swipeBlocked = true; return; }
      const tgt = ev.target;
      const onPlayView = (dom.app.getAttribute('data-mobile-view') || 'play') === 'play';
      const blockingSheet = onPlayView && dom.cabinetOverlay && dom.cabinetOverlay.classList.contains('active') && dom.cabinetOverlay.classList.contains('no-backdrop-dismiss');
      if (
        blockingSheet ||
        (dom.offlineModal && dom.offlineModal.classList.contains('open')) ||
        (importModalEl && importModalEl.classList.contains('open')) ||
        (tgt && tgt.closest && tgt.closest('input, textarea, #topActionsDrawer, #eraSwitcher, #pantheonFilterBar, .table-scroll-wrap'))
      ) {
        swipeBlocked = true;
        return;
      }
      swipeBlocked = false;
      swipeDragging = false;
      swipeStartX = ev.touches[0].clientX;
      swipeStartY = ev.touches[0].clientY;
      swipeZoneTop = swipeStartY <= window.innerHeight * 0.42;
      swipeStartT = performance.now();
    }, { passive: true });

    dom.app.addEventListener('touchmove', (ev) => {
      if (swipeBlocked || window.innerWidth > 820 || rootState.mobileSwipesOn === false || ev.touches.length !== 1) return;
      const dx = ev.touches[0].clientX - swipeStartX;
      const dy = ev.touches[0].clientY - swipeStartY;
      if (!swipeDragging) {
        if (Math.abs(dy) > 28 && Math.abs(dy) > Math.abs(dx)) {
          swipeBlocked = true;
          return;
        }
        if (Math.abs(dx) < 16 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
        swipeDragging = true;
      }
      const target = resolveSwipeTarget(swipeZoneTop, dx);
      const damp = target ? 0.42 : 0.14;
      const maxShift = target ? 56 : 18;
      const shift = Math.max(-maxShift, Math.min(maxShift, dx * damp));
      if (dom.workspaceGrid && !rootState.lowFx) {
        dom.workspaceGrid.style.transition = 'none';
        dom.workspaceGrid.style.transform = `translateX(${shift.toFixed(1)}px)`;
        dom.workspaceGrid.style.opacity = target ? (1 - Math.abs(shift) / 230).toFixed(3) : '1';
      }
    }, { passive: true });

    dom.app.addEventListener('touchcancel', () => {
      snapBackSwipeDrag();
      swipeBlocked = true;
    }, { passive: true });

    dom.app.addEventListener('touchend', (ev) => {
      if (swipeBlocked || window.innerWidth > 820 || rootState.mobileSwipesOn === false || !ev.changedTouches.length) {
        snapBackSwipeDrag();
        return;
      }
      const dx = ev.changedTouches[0].clientX - swipeStartX;
      const dy = ev.changedTouches[0].clientY - swipeStartY;
      const dt = performance.now() - swipeStartT;
      const qualifies = dt <= 460 && Math.abs(dx) >= 74 && Math.abs(dy) <= 60 && Math.abs(dx) >= Math.abs(dy) * 1.9;
      const target = qualifies ? resolveSwipeTarget(swipeZoneTop, dx) : null;
      if (!target) {
        snapBackSwipeDrag();
        return;
      }
      swipeDragging = false;
      const dir = dx < 0 ? 'right' : 'left';
      closeMobileSettings();
      hideSymbolPopover();
      triggerHaptic(target.kind === 'era' ? 18 : 12);
      runMobileSwipeTransition(dir, () => {
        if (target.kind === 'era') {
          switchEra(target.id);
        } else {
          setMobileView(target.tab);
          window.scrollTo({ top: 0, behavior: 'instant' });
        }
      });
    }, { passive: true });
  }
  document.addEventListener('click', (ev) => {
    if (getPinnedPopoverCell() && !ev.target.closest('#reelsViewport')) hideSymbolPopover();
  });
  window.addEventListener('scroll', () => hideSymbolPopover(), { passive: true });

  window.addEventListener('keydown', (ev) => {
    if (ev.code === 'Escape') {
      hideSymbolPopover();
      closeEraPicker();
      if (dom.settingsPopover) dom.settingsPopover.classList.remove('open');
      if (dom.multBreakdownPopover) dom.multBreakdownPopover.classList.remove('open');
      if (dom.eraRulesModal) dom.eraRulesModal.classList.remove('open');
      return;
    }
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
    if (rootState.inBlackjack) {
      if (rootState.casinoGame === 'videopoker') {
        if ((ev.code === 'Space' || ev.code === 'Enter') && !ev.repeat) {
          ev.preventDefault();
          vpDealOrDraw();
        } else if (!ev.repeat) {
          const k = (ev.key || '').toLowerCase();
          if (k >= '1' && k <= '5') vpToggleHold(Number(k) - 1);
          else if (k === 'h') vpToggleAutoHold();
          else if (k === 'd') vpStartDoubleUp();
        }
        return;
      }
      if (rootState.casinoGame === 'roulette') {
        if ((ev.code === 'Space' || ev.code === 'Enter') && !ev.repeat) {
          ev.preventDefault();
          rlSpin();
        }
        return;
      }
      if (rootState.casinoGame === 'baccarat') {
        if ((ev.code === 'Space' || ev.code === 'Enter') && !ev.repeat) {
          ev.preventDefault();
          bcDealOrReveal();
        }
        return;
      }
      if (rootState.casinoGame === 'craps') {
        if ((ev.code === 'Space' || ev.code === 'Enter') && !ev.repeat) {
          ev.preventDefault();
          crRollDice();
        }
        return;
      }
      if (ev.code === 'Space' && !ev.repeat) {
        ev.preventDefault();
        if (bjRuntime.phase === 'BETTING') bjDealHand();
        else if (bjRuntime.phase === 'RESULT') bjRebetAndDeal();
      } else if (bjRuntime.phase === 'PLAYING' && !ev.repeat) {
        const k = (ev.key || '').toLowerCase();
        if (k === 'h') bjHit();
        else if (k === 's') bjStand();
        else if (k === 'd') bjDouble();
        else if (k === 'p') bjSplit();
      }
      return;
    }
    if (ev.code !== 'Space' || ev.repeat) return;
    ev.preventDefault();
    handleSpinAction();
  });
  window.addEventListener('beforeunload', () => saveState());
  document.addEventListener('visibilitychange', () => {
    if (dom.app) dom.app.classList.toggle('tab-hidden', document.hidden);
    syncWakeLock();
    if (!document.hidden) {
      updateEraSwitcherUI();
      updateSpinDeckUI();
      updateHud();
      refreshShopAffordability();
      updateTabNotificationDots();
    }
  });
}

export {
  bindAllEvents,
};
