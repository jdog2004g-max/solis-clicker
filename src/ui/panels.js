import { applyAstralTripleChain, applyFeatureTransformsToGrid } from '../bonuses/egypt-helpers.js';
import { SolisBlackjack as BJ } from '../casino/blackjack-engine.js';
import { sfx, syncWakeLock, triggerHaptic } from '../core/audio.js';
import { dom, makeInitialGridForEra, runtime, setText } from '../core/dom.js';
import { CABINET_SKINS, LIVE_BASE_STRIPS, LIVE_FS_STRIPS, LIVE_MATH, activeVolatility, canBuildWonder, eraCfg, eraHelpers, eraId, eraMeta, eraVolModes, getActiveChallenge, getActivePatron, getAstralCost, getAutoIntervalMs, getBonusBuyDefs, getBonusSpeed, getEffAutoLevel, getEffectivePopPermille, getEffectiveStake, getEraMasteryBonusMult, getEraMilestone, getEraThreshold, getGlobalPermMult, getHotStreakMult, getLiveActiveMult, getMasteredEraCount, getMeta, getMultiplierBreakdown, getPB, getPassiveRateForEra, getPendingPantheonPts, getPendingShards, getRegularSpinSpeed, getStakeBase, getTotalMasteryRanks, getTrophyCount, getUnspentCraftTokens, getVipBonuses, hasMastery, hasP1, hasP2, hasP3, isAutoBuyUnlocked, isAutoClaimUnlocked, isAutoPatronUnlocked, isCabinetSkinUnlocked, isPrestigeReady, rebuildLiveStripsAndMath, unlockedVesselKeys } from '../core/economy.js';
import { uiHooks } from '../core/hooks.js';
import { fmtNum, getSaveSlotMeta, rootState, saveState, scheduleSaveState, setActiveEraState, state } from '../core/state.js';
import { playCelebration } from '../engine/celebrations.js';
import { abortActiveSpinOrBonus, applyFxModeUI, checkTrophies, getActiveBountyDef, getBonusMode, getBountyCreditReward, getViewportCenter, renderBountyCard, requestRollingCreditsUpdate, showToast, spawnCoinShower, spawnParticleBurst, syncFastBonusFlag, triggerCabinetShake } from '../engine/fx-bounties.js';
import { resetBaseModeHeader, showCabinetOverlay, syncMobileBonusBanner, updateSmartStopsUI } from '../engine/overlays.js';
import { buildGrid, clearFxOverlay, drawActiveOrbPrize, hideCascadeMultPill, hideSymbolPopover, rebuildEraAmbience, renderStaticGrid, sampleStops, setAmbienceIntensity } from '../engine/reels.js';
import { SolisEras as E } from '../eras/index.js';
import { ASTRAL_PERKS, BIT_B, BIT_G, BIT_R, ERA_META, ERA_ORDER, ERA_WONDERS, FEATURE_INFO, JACKPOTS, MASTERY_CHALLENGES, MID_POP_EXTRA_SPINS, PANTHEON_NODES, PATRON_GODS, POP_INIT_FS, SCATTER_FS_INIT, SCATTER_FS_RETRIG, SOLAR_RELIC_DEFS, TROPHY_DEFS, VOLATILITY_MODES, computeBulkBuy, csprngInt, evaluateWaysGrid, getMasteryChallenge } from '../math/index.js';

function updateSpeedDialsUI() {
  const rSpd = getRegularSpinSpeed();
  const bSpd = getBonusSpeed();
  const volPct = Math.round((rootState.masterVol ?? 0.75) * 100);
  const fmtSpd = (v) => `${v === 1 ? '1.0' : v}×`;
  if (dom.rngSpinSpeed) dom.rngSpinSpeed.value = String(rootState.spinSpeedIdx ?? 2);
  if (dom.rngBonusSpeed) dom.rngBonusSpeed.value = String(rootState.bonusSpeedIdx ?? 2);
  if (dom.rngMasterVol) dom.rngMasterVol.value = String(volPct);
  setText(dom.spinSpeedVal, fmtSpd(rSpd));
  setText(dom.bonusSpeedVal, fmtSpd(bSpd));
  setText(dom.masterVolVal, `${volPct}%`);
  sfx.setVolume((rootState.masterVol ?? 0.75));
  if (dom.btnDesktopSpeed) {
    const label = rSpd === bSpd ? `Speed: ${rSpd}×` : `Speed: ${rSpd}× / ${bSpd}×`;
    setText(dom.btnDesktopSpeed, label);
    dom.btnDesktopSpeed.classList.toggle('active', rSpd !== 1 || bSpd !== 1);
  }
}

/* =========================================================================
   11. ERA SWITCHING, PANTHEON TREE, WONDERS, UI RENDERERS & 25K VERIFIER
   ========================================================================= */
/* ----- Patron God Selection & Active Divine Blessing ----- */
function renderPatronBar() {
  if (!dom.patronGodList) return;
  const gods = PATRON_GODS[eraId()] || PATRON_GODS.egypt;
  const active = getActivePatron();
  dom.patronGodList.innerHTML = gods.map((g) => {
    const isAct = g.id === active.id;
    return `<button class="patron-god-btn${isAct ? ' active' : ''}" data-patron="${g.id}" type="button" title="${g.role}: ${g.passiveDesc} · Active: ${g.activeName} (${g.activeDesc})">
      <span class="patron-god-dot" style="background:${g.color};"></span>${g.name}
    </button>`;
  }).join('');
  updatePatronBarUI();
}

function updatePatronBarUI() {
  if (!dom.btnPatronActive) return;
  const now = performance.now();
  const active = getActivePatron();
  setText(dom.patronPassiveReadout, `${active.role}: ${active.passiveDesc}`);
  setText(dom.patronActiveTitle, active.activeName.toUpperCase());

  const isRunning = runtime.patronActiveUntil > now;
  const isCd = !isRunning && runtime.patronCooldownUntil > now;
  const activeTitle = active.activeName.toUpperCase();
  dom.btnPatronActive.classList.toggle('running', isRunning);
  dom.btnPatronActive.classList.toggle('ready', !isRunning && !isCd);
  if (dom.btnPatronActive.disabled !== (isRunning || isCd)) dom.btnPatronActive.disabled = isRunning || isCd;

  let timerTxt = 'READY';
  if (isRunning) {
    const rem = Math.max(1, Math.ceil((runtime.patronActiveUntil - now) / 1000));
    timerTxt = `ACTIVE ${rem}s`;
  } else if (isCd) {
    const rem = Math.max(1, Math.ceil((runtime.patronCooldownUntil - now) / 1000));
    timerTxt = `CD ${rem}s`;
  }
  setText(dom.patronActiveTimer, timerTxt);

  if (dom.btnAutoPatron) {
    const apUnl = isAutoPatronUnlocked();
    dom.btnAutoPatron.style.display = apUnl ? 'inline-block' : 'none';
    dom.btnAutoPatron.classList.toggle('on', Boolean(rootState.autoPatronOn));
    setText(dom.btnAutoPatron, rootState.autoPatronOn ? 'Auto: ON' : 'Auto: OFF');
  }
  if (dom.mobBtnPatron) {
    dom.mobBtnPatron.classList.toggle('running', isRunning);
    dom.mobBtnPatron.classList.toggle('ready', !isRunning && !isCd);
    if (dom.mobBtnPatron.disabled !== (isRunning || isCd)) dom.mobBtnPatron.disabled = isRunning || isCd;
    setText(dom.mobPatronTitle, activeTitle);
    setText(dom.mobPatronTimer, timerTxt);
  }
}

function selectPatronGod(godId) {
  const gods = PATRON_GODS[eraId()] || [];
  const target = gods.find((g) => g.id === godId);
  if (!target || state.patronGod === target.id) return;
  sfx.unlock(); sfx.upgrade();
  state.patronGod = target.id;
  renderPatronBar();
  updateVesselsUI();
  updateSpinDeckUI();
  updateHud();
  resetBaseModeHeader();
  saveState();
  showToast(`Patron Swapped: ${target.name}`, `${target.passiveDesc} · Active: ${target.activeName}`);
}

function activatePatronBlessing() {
  const now = performance.now();
  if (runtime.patronActiveUntil > now || runtime.patronCooldownUntil > now) return;
  const god = getActivePatron();
  triggerHaptic(22);
  sfx.unlock(); sfx.vesselPop(); triggerCabinetShake();
  const pt = getViewportCenter();
  spawnParticleBurst(pt.x, pt.y, god.color, 20);
  const cdMs = Math.round(god.cooldownSec * getPB().patronCdScale * 1000);
  runtime.patronActiveUntil = now + god.durationSec * 1000;
  runtime.patronCooldownUntil = now + cdMs;
  runtime.patronActiveKind = god.active.kind;
  runtime.patronActiveGodId = god.id;
  updatePatronBarUI();
  updateVesselsUI();
  updateSpinDeckUI();
  updateHud();
  showToast(`${god.name.toUpperCase()}: ${god.activeName.toUpperCase()}!`, god.activeDesc);
}

function updateEraSwitcherUI() {
  for (const id of ERA_ORDER) {
    const btn = dom.eraBtns[id];
    const sub = dom.eraSubs[id];
    if (!btn || !sub) continue;
    const unlocked = Boolean(rootState.unlockedEras[id]);
    const active = !rootState.inBlackjack && eraId() === id;
    const meta = ERA_META[id];
    btn.classList.toggle('active', active);
    btn.classList.toggle('locked', !unlocked);
    const titleEl = btn.querySelector('.era-tab-title');
    if (titleEl) {
      const shortName = id === 'egypt' ? 'I. Egypt'
        : id === 'greece' ? 'II. Greece'
        : id === 'rome' ? 'III. Rome'
        : id === 'norse' ? 'IV. Norse'
        : id === 'camelot' ? 'V. England'
        : id === 'industrial' ? 'VI. Industrial'
        : id === 'wwii' ? 'VII. WWII'
        : id === 'apollo' ? 'VIII. Space'
        : 'IX. Modern';
      setText(titleEl, unlocked ? shortName : `${shortName} 🔒`);
    }
    if (!unlocked) {
      setText(sub, id === 'greece' ? 'Egypt P4'
        : id === 'rome' ? 'Greece P4'
        : id === 'norse' ? 'Rome P4'
        : id === 'camelot' ? 'Norse P4'
        : id === 'industrial' ? 'England P4'
        : id === 'wwii' ? 'Industrial P4'
        : id === 'apollo' ? 'WWII P4'
        : 'Space P4');
      btn.classList.remove('has-ready');
    } else {
      const erSt = rootState.eras[id];
      const erThresh = getEraThreshold(id, erSt.ascensions);
      const erGate = getEraMilestone(id, erSt.ascensions, erSt.runFeats);
      const erReady = (erSt.runCredits >= erThresh && erGate.cur >= erGate.req) || canBuildWonder(id);
      btn.classList.toggle('has-ready', Boolean(erReady));
      if (active) {
        setText(sub, erReady ? `${meta.cols}×${meta.rows} · READY!` : `${meta.cols}×${meta.rows} Active`);
      } else {
        const rate = getPassiveRateForEra(id);
        setText(sub, erReady ? `READY · +${fmtNum(rate, 1)}/s` : `+${fmtNum(rate, 1)}/s ${meta.currencyShort}`);
      }
    }
  }
  if (dom.eraBtnBlackjack && dom.eraSubBlackjack) {
    const bj = rootState.blackjack;
    const unlocked = Boolean(bj && bj.unlocked);
    const active = Boolean(rootState.inBlackjack && !['videopoker', 'roulette', 'baccarat', 'craps'].includes(rootState.casinoGame) && unlocked);
    dom.eraBtnBlackjack.classList.toggle('active', active);
    dom.eraBtnBlackjack.classList.toggle('locked', !unlocked);
    const tEl = dom.eraBtnBlackjack.querySelector('.era-tab-title');
    if (tEl) setText(tEl, unlocked ? 'X. Blackjack' : 'X. Blackjack 🔒');
    if (!unlocked) setText(dom.eraSubBlackjack, 'Modern P4');
    else if (active) setText(dom.eraSubBlackjack, 'VIP Active');
    else setText(dom.eraSubBlackjack, `${fmtNum(bj.chips, 0)} Chips`);
  }
  if (dom.eraBtnVideoPoker && dom.eraSubVideoPoker) {
    const bj = rootState.blackjack;
    const unlocked = Boolean(bj && bj.unlocked);
    const active = Boolean(rootState.inBlackjack && rootState.casinoGame === 'videopoker' && unlocked);
    dom.eraBtnVideoPoker.classList.toggle('active', active);
    dom.eraBtnVideoPoker.classList.toggle('locked', !unlocked);
    const tEl = dom.eraBtnVideoPoker.querySelector('.era-tab-title');
    if (tEl) setText(tEl, unlocked ? 'XI. Video Poker' : 'XI. Video Poker 🔒');
    if (!unlocked) setText(dom.eraSubVideoPoker, 'Modern P4');
    else if (active) setText(dom.eraSubVideoPoker, 'VP Active');
    else setText(dom.eraSubVideoPoker, `${fmtNum(bj.chips, 0)} Chips`);
  }
  if (dom.eraBtnRoulette && dom.eraSubRoulette) {
    const bj = rootState.blackjack;
    const unlocked = Boolean(bj && bj.unlocked);
    const active = Boolean(rootState.inBlackjack && rootState.casinoGame === 'roulette' && unlocked);
    dom.eraBtnRoulette.classList.toggle('active', active);
    dom.eraBtnRoulette.classList.toggle('locked', !unlocked);
    const tEl = dom.eraBtnRoulette.querySelector('.era-tab-title');
    if (tEl) setText(tEl, unlocked ? 'XII. Roulette' : 'XII. Roulette 🔒');
    if (!unlocked) setText(dom.eraSubRoulette, 'Modern P4');
    else if (active) setText(dom.eraSubRoulette, 'Wheel Active');
    else setText(dom.eraSubRoulette, `${fmtNum(bj.chips, 0)} Chips`);
  }
  if (dom.eraBtnBaccarat && dom.eraSubBaccarat) {
    const bj = rootState.blackjack;
    const unlocked = Boolean(bj && bj.unlocked);
    const active = Boolean(rootState.inBlackjack && rootState.casinoGame === 'baccarat' && unlocked);
    dom.eraBtnBaccarat.classList.toggle('active', active);
    dom.eraBtnBaccarat.classList.toggle('locked', !unlocked);
    const tEl = dom.eraBtnBaccarat.querySelector('.era-tab-title');
    if (tEl) setText(tEl, unlocked ? 'XIII. Baccarat' : 'XIII. Baccarat 🔒');
    if (!unlocked) setText(dom.eraSubBaccarat, 'Modern P4');
    else if (active) setText(dom.eraSubBaccarat, 'Salon Active');
    else setText(dom.eraSubBaccarat, `${fmtNum(bj.chips, 0)} Chips`);
  }
  if (dom.eraBtnCraps && dom.eraSubCraps) {
    const bj = rootState.blackjack;
    const unlocked = Boolean(bj && bj.unlocked);
    const active = Boolean(rootState.inBlackjack && rootState.casinoGame === 'craps' && unlocked);
    dom.eraBtnCraps.classList.toggle('active', active);
    dom.eraBtnCraps.classList.toggle('locked', !unlocked);
    const tEl = dom.eraBtnCraps.querySelector('.era-tab-title');
    if (tEl) setText(tEl, unlocked ? 'XIV. Craps' : 'XIV. Craps 🔒');
    if (!unlocked) setText(dom.eraSubCraps, 'Modern P4');
    else if (active) setText(dom.eraSubCraps, 'Dice Active');
    else setText(dom.eraSubCraps, `${fmtNum(bj.chips, 0)} Chips`);
  }
  if (dom.eraPickerTitle && dom.eraPickerSub) {
    if (rootState.inBlackjack) {
      const cTitle = rootState.casinoGame === 'videopoker' ? 'XI. Video Poker'
        : rootState.casinoGame === 'roulette' ? 'XII. Roulette'
          : rootState.casinoGame === 'baccarat' ? 'XIII. Baccarat'
            : rootState.casinoGame === 'craps' ? 'XIV. Craps'
              : 'X. Blackjack';
      setText(dom.eraPickerTitle, cTitle);
      setText(dom.eraPickerSub, `${fmtNum(rootState.blackjack?.chips || 0, 0)} Chips`);
    } else {
      const curId = eraId();
      const curMeta = ERA_META[curId];
      const curShort = curId === 'egypt' ? 'I. Egypt'
        : curId === 'greece' ? 'II. Greece'
        : curId === 'rome' ? 'III. Rome'
        : curId === 'norse' ? 'IV. Norse'
        : curId === 'camelot' ? 'V. England'
        : curId === 'industrial' ? 'VI. Industrial'
        : curId === 'wwii' ? 'VII. WWII'
        : curId === 'apollo' ? 'VIII. Space'
        : 'IX. Modern';
      setText(dom.eraPickerTitle, curShort);
      setText(dom.eraPickerSub, `${curMeta.cols}×${curMeta.rows} · Active`);
    }
  }
  if (dom.eraPickerDot) {
    let anyReady = false;
    for (const id of ERA_ORDER) {
      if (!rootState.unlockedEras[id]) continue;
      if (!rootState.inBlackjack && id === eraId()) continue;
      const erSt = rootState.eras[id];
      const th = getEraThreshold(id, erSt.ascensions);
      const gt = getEraMilestone(id, erSt.ascensions, erSt.runFeats);
      if ((erSt.runCredits >= th && gt.cur >= gt.req) || canBuildWonder(id)) { anyReady = true; break; }
    }
    dom.eraPickerDot.classList.toggle('show', anyReady);
  }
}

function closeEraPicker() {
  if (dom.eraSwitcher) dom.eraSwitcher.classList.remove('picker-open');
  if (dom.btnEraPicker) dom.btnEraPicker.setAttribute('aria-expanded', 'false');
}

function centerActiveEraTab(smooth = false) {
  if (window.innerWidth > 820) return;
  const activeBtn = dom.eraBtns[eraId()];
  const scroller = activeBtn && activeBtn.parentElement;
  if (!activeBtn || !scroller) return;
  const targetLeft = Math.max(0, activeBtn.offsetLeft - (scroller.clientWidth - activeBtn.offsetWidth) / 2);
  if (scroller.scrollTo) scroller.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' });
  else scroller.scrollLeft = targetLeft;
}

function applyEraLayoutAndTheme() {
  const id = eraId();
  const meta = eraMeta();
  const cfg = eraCfg();
  const { cols, rows } = meta;

  dom.app.classList.remove('era-egypt', 'era-greece', 'era-rome', 'era-norse', 'era-camelot', 'era-industrial', 'era-wwii', 'era-apollo', 'era-modern', 'sanctum-0', 'sanctum-1', 'sanctum-2', 'sanctum-3', 'sanctum-4');
  if (id !== 'egypt') dom.app.classList.add(`era-${id}`);
  if (state.activeSanctum > 0) dom.app.classList.add(`sanctum-${state.activeSanctum}`);

  dom.reelsViewport.className = `reels-viewport grid-${cols}x${rows}`;
  dom.cabinetOuter.classList.toggle('grid-4row', rows === 4);
  dom.cabinetOuter.classList.toggle('grid-5row', rows === 5);
  dom.cabinetOuter.classList.remove('skin-gold', 'skin-marble', 'skin-crimson', 'skin-aurora', 'skin-emerald', 'skin-brass', 'skin-starlight', 'skin-apollo', 'skin-modern');
  const eqSkin = CABINET_SKINS.find((sk) => sk.id === rootState.cabinetSkin);
  if (eqSkin && eqSkin.id !== 'default' && isCabinetSkinUnlocked(eqSkin)) {
    dom.cabinetOuter.classList.add(`skin-${eqSkin.id}`);
  }
  dom.vaultOverlay.className = `vault-grid-overlay vault-${cols}x${rows}`;

  dom.currencyLabel.textContent = meta.currencyName;
  dom.shardsLabel.textContent = meta.shardName;
  dom.mTopColHdr.textContent = id === 'greece' ? 'ZEUS' : id === 'rome' ? 'CAES' : id === 'norse' ? 'ODIN' : id === 'camelot' ? 'ARTH' : id === 'industrial' ? 'LOCO' : id === 'wwii' ? 'SPIT' : id === 'apollo' ? 'SATV' : id === 'modern' ? 'CHIP' : 'SUN';
  dom.mOrbColHdr.textContent = id === 'greece' ? 'PRL' : id === 'rome' ? 'DEN' : id === 'norse' ? 'BIF' : id === 'camelot' ? 'SOV' : id === 'industrial' ? 'BUL' : id === 'wwii' ? 'BND' : id === 'apollo' ? 'POD' : id === 'modern' ? 'DAT' : 'ORB';
  dom.mHrOddsLbl.textContent = id === 'greece' ? 'Poseidon Odds' : id === 'rome' ? 'Triumph Odds' : id === 'norse' ? 'Valhalla Odds' : id === 'camelot' ? 'Dragon Hoard' : id === 'industrial' ? 'Iron Foundry' : id === 'wwii' ? 'Battleship H&S' : id === 'apollo' ? 'Lunar Landing' : id === 'modern' ? 'Data Vault' : 'Sun Vault Odds';
  dom.mFsOddsLbl.textContent = id === 'greece' ? 'Olympus FS' : id === 'rome' ? 'Colosseum FS' : id === 'norse' ? 'Ragnarok FS' : id === 'camelot' ? 'Camelot Siege' : id === 'industrial' ? 'Steamworks FS' : id === 'wwii' ? 'Airborne FS' : id === 'apollo' ? 'Orbital FS' : id === 'modern' ? 'Overclock FS' : 'Free Spins Odds';

  const s = cfg.sanctums[state.activeSanctum] || cfg.sanctums[0];
  dom.sanctumHeaderSub.textContent = `${meta.title} · ${s.name} (${s.mult}×) · ${meta.cols}×${meta.rows} ${meta.waysLabel}`;
  rebuildEraAmbience();
  hideCascadeMultPill();
  clearFxOverlay();
  renderPatronBar();
  updateEraSwitcherUI();
}

function switchEra(targetId) {
  closeEraPicker();
  if (rootState.inBlackjack) {
    if (!uiHooks.exitBlackjack()) return;
    if (targetId === eraId()) return;
  }
  if (targetId === eraId()) return;
  if (!rootState.unlockedEras[targetId]) {
    const req = targetId === 'greece'
      ? 'Reach Egypt Prestige IV and build the Great Pyramid of Solis in the Pantheon tab!'
      : targetId === 'rome'
        ? 'Reach Greece Prestige IV and build The Parthenon of Athena in the Pantheon tab!'
        : targetId === 'norse'
          ? 'Reach Rome Prestige IV and build The Colosseum of Imperium in the Pantheon tab!'
          : targetId === 'camelot'
            ? 'Reach Norse Prestige IV and build Yggdrasil, The World Tree in the Pantheon tab!'
            : targetId === 'industrial'
              ? 'Reach Medieval England Prestige IV and build Camelot Citadel in the Pantheon tab!'
              : targetId === 'wwii'
                ? 'Reach Industrial Age Prestige IV and build The Crystal Palace in the Pantheon tab!'
                : targetId === 'apollo'
                  ? 'Reach World War II Prestige IV and build the Monument of Victory in the Pantheon tab!'
                  : 'Reach Space Age Prestige IV and build Tranquility Lunar Base in the Pantheon tab!';
    showToast(`${ERA_META[targetId].name} Locked`, req);
    return;
  }
  if (runtime.phase !== 'IDLE') {
    abortActiveSpinOrBonus();
  }
  sfx.unlock(); sfx.upgrade();
  hideSymbolPopover();
  saveState();
  rootState.activeEra = targetId;
  setActiveEraState(targetId);
  runtime.displayCredits = state.credits;
  runtime.hotStreak = 0;
  runtime.recentEarnings = [];
  runtime.sessionPoints = [state.runCredits];
  runtime.wasPrestigeReady = isPrestigeReady();
  runtime.bountyBuffUntil = 0;
  runtime.goldenBuffUntil = 0;
  runtime.resonanceBuffUntil = 0;
  runtime.activeFeatureMask = 0;
  runtime.activeRuneSpots = null;
  runtime.pendingVolatility = null;
  runtime.sessionLuck = { spins: 0, totalStake: 0, totalWin: 0, spinsSinceHold: 0, spinsSinceFs: 0, recentMults: [] };
  runtime.currentGrid = makeInitialGridForEra(targetId);

  rebuildLiveStripsAndMath({ eraSwitch: true, immediate: true });
  applyEraLayoutAndTheme();
  applyProgressiveRevealUI();

  if (activeVolatility() !== 'medium') {
    runtime.currentGrid = buildGrid(LIVE_BASE_STRIPS, sampleStops(LIVE_BASE_STRIPS));
  }
  const initOrbs = {};
  const cfg = eraCfg();
  const { cols, rows } = eraMeta();
  if (hasP1()) {
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        if (runtime.currentGrid[c][r] === cfg.orbSym) initOrbs[`${c},${r}`] = drawActiveOrbPrize();
      }
    }
  }
  renderStaticGrid(runtime.currentGrid, initOrbs, eraHelpers().wildMult, getEffectiveStake());
  dom.winCalloutBar.classList.remove('has-win');
  dom.winTallyNum.textContent = '0';
  dom.winTickerMsg.textContent = `Welcome to ${ERA_META[targetId].name} — click SPIN REELS or hover any symbol to inspect live payouts!`;
  dom.cabinetOuter.classList.remove('era-switch-anim');
  void dom.cabinetOuter.offsetWidth;
  dom.cabinetOuter.classList.add('era-switch-anim');
  setTimeout(() => dom.cabinetOuter.classList.remove('era-switch-anim'), 420);
  renderUpgrades(true);
  renderCraftTab();
  renderPrestigeTab();
  renderPantheonTab();
  renderLiveMathTab();
  renderStats();
  updateVesselsUI();
  updateSpinDeckUI();
  updateHud();
  updateTabNotificationDots();
  resetBaseModeHeader();
  centerActiveEraTab(true);
  if (state.ascensions >= 5 && rootState.blackjack?.unlocked) {
    uiHooks.syncBlackjackMasteryChips(true);
  }
  saveState();
  showToast(`Entered Era ${eraMeta().roman}: ${eraMeta().name}!`, `${eraMeta().title} (${cols}×${rows} ${eraMeta().waysLabel})`);
}

function updateTabNotificationDots() {
  const bountyDef = getActiveBountyDef();
  const bountyReady = state.bounty.prog >= bountyDef.goal;
  let anyUpgAffordable = false;
  for (const u of eraCfg().upgrades) {
    if (u.minPrestige > state.ascensions) continue;
    const lvl = state.upg[u.id] || 0;
    if (lvl < u.max && computeBulkBuy(u, lvl, state.credits, '1').affordable) { anyUpgAffordable = true; break; }
  }
  const upgDotCls = 'tab-dot' + ((anyUpgAffordable || bountyReady) ? ' dot-gold' : '');
  dom.dotUpgrades.className = upgDotCls;
  if (dom.mobDotUpgrades) dom.mobDotUpgrades.className = upgDotCls;

  const tok = getUnspentCraftTokens();
  if (dom.craftPresetsBar) {
    const presets = Array.isArray(state.craftPresets) ? state.craftPresets : [null, null, null];
    dom.craftPresetsBar.innerHTML = [0, 1, 2].map((i) => {
      const pr = presets[i];
      const countTxt = pr ? `${(pr.wilds?.length || 0) + (pr.orbs?.length || 0) + (pr.relics?.length || 0)} tok` : 'Empty';
      return `<div class="craft-preset-slot">
        <div class="cps-meta"><strong>Preset ${i + 1}</strong><span>${countTxt}</span></div>
        <div class="cps-btns">
          <button class="pill-btn" data-craft-preset-save="${i}" type="button" style="padding:2px 7px;font-size:10px;">Save</button>
          <button class="pill-btn" data-craft-preset-load="${i}" type="button" style="padding:2px 7px;font-size:10px;" ${pr ? '' : 'disabled'}>Load</button>
        </div>
      </div>`;
    }).join('');
  }
  if (dom.btnAutoPlaceAllCraft) {
    dom.btnAutoPlaceAllCraft.style.display = tok.total > 0 ? 'inline-flex' : 'none';
    dom.btnAutoPlaceAllCraft.textContent = `Auto-Place All (${tok.total})`;
  }
  const craftDotCls = 'tab-dot' + (tok.total > 0 ? ' dot-gold' : '');
  dom.dotCraft.className = craftDotCls;
  if (dom.mobDotCraft) dom.mobDotCraft.className = craftDotCls;

  const pReady = isPrestigeReady();
  const pDotCls = 'tab-dot' + (pReady ? ' dot-blue' : '');
  dom.dotPrestige.className = pDotCls;
  dom.tabPrestigeBtn.classList.toggle('ready-glow', pReady);
  if (dom.mobDotPrestige) dom.mobDotPrestige.className = pDotCls;
  const mobPrestigeNav = dom.mobileNavBar?.querySelector('[data-mob-nav="panePrestige"]');
  if (mobPrestigeNav) mobPrestigeNav.classList.toggle('ready-glow', pReady);

  const anyWonderReady = ERA_ORDER.some((id) => canBuildWonder(id));
  const anyPantheonBuy = PANTHEON_NODES.some((n) => !rootState.pantheon.nodes[n.id] && (!n.req || rootState.pantheon.nodes[n.req]) && rootState.pantheon.points >= n.cost);
  const panDotCls = 'tab-dot' + ((anyWonderReady || anyPantheonBuy) ? ' dot-gold' : '');
  dom.dotPantheon.className = panDotCls;
  if (dom.mobDotPantheon) dom.mobDotPantheon.className = panDotCls;
}

function applyProgressiveRevealUI() {
  const showJp = hasP1();
  const vKeys = unlockedVesselKeys();
  const vCnt = vKeys.length;

  dom.jackpotStrip.classList.toggle('unlocked', showJp);
  dom.jackpotStrip.classList.toggle('has-super', hasMastery());
  dom.cabinetOuter.classList.toggle('has-jp', showJp);
  dom.cabinetOuter.classList.toggle('has-vessels', vCnt > 0);

  const jpSuperName = dom.jpCards.SUPER?.querySelector('.jp-name');
  if (jpSuperName) {
    jpSuperName.textContent = eraId() === 'greece' ? 'OLYMPUS SUPER'
      : eraId() === 'rome' ? 'CAESAR SUPER'
      : eraId() === 'norse' ? 'VALHALLA SUPER'
      : eraId() === 'camelot' ? 'CAMELOT SUPER'
      : eraId() === 'industrial' ? 'IRONWORKS SUPER'
      : eraId() === 'wwii' ? 'VICTORY SUPER'
      : eraId() === 'apollo' ? 'APOLLO SUPER'
      : eraId() === 'modern' ? 'QUANTUM SUPER'
      : 'SOLIS SUPER';
  }

  dom.vesselsStrip.classList.remove('unlocked-1', 'unlocked-2', 'unlocked-3');
  if (vCnt > 0) dom.vesselsStrip.classList.add(`unlocked-${vCnt}`);
  for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('revealed', vKeys.includes(k));

  dom.btnFastBonus.style.display = 'inline-flex';
  syncFastBonusFlag();
  const autoUnlocked = getEffAutoLevel() >= 1;
  dom.btnAutoToggle.classList.toggle('unlocked', autoUnlocked);
  if (dom.mobBtnAuto) dom.mobBtnAuto.classList.toggle('unlocked', autoUnlocked);
  if (dom.smartStopsRow) dom.smartStopsRow.style.display = autoUnlocked ? 'flex' : 'none';
  if (dom.bonusBuyRow) dom.bonusBuyRow.style.display = hasP1() ? 'flex' : 'none';
  updateSmartStopsUI();
  if (!autoUnlocked) state.autoPlayOn = false;
}

function updateSpinDeckUI() {
  const now = performance.now();
  const vol = activeVolatility();
  const inBounty = runtime.bountyBuffUntil > now;
  const inGolden = runtime.goldenBuffUntil > now;
  const inResonance = runtime.resonanceBuffUntil > now;
  const extremeUnlocked = hasP1();

  dom.app.classList.toggle('vol-extreme-app', vol === 'extreme');
  dom.btnSpin.classList.toggle('extreme-btn', vol === 'extreme');

  const vm = eraVolModes();
  const curVm = vm[vol] || vm.medium;
  const qVol = runtime.pendingVolatility;
  const qVm = qVol ? vm[qVol] : null;
  dom.volStatusTitle.className = 'vol-status-title' + (vol === 'extreme' ? ' vol-extreme-txt' : vol === 'high' ? ' vol-high-txt' : '');
  dom.volStatusTitle.textContent = qVm
    ? `VOLATILITY · ${curVm.name.toUpperCase()} → ${qVm.name.toUpperCase()} NEXT`
    : `VOLATILITY · ${curVm.name.toUpperCase()} (${curVm.tag})`;
  dom.totalMultReadout.textContent = `Total Mult: ${fmtNum(getLiveActiveMult(), 2)}× ▾`;

  const sm = getHotStreakMult(runtime.hotStreak);
  dom.chipStreak.textContent = runtime.hotStreak >= 2 ? `Hot Streak: ${runtime.hotStreak} (${sm.toFixed(2)}×)` : `Hot Streak: ${runtime.hotStreak}`;
  dom.chipStreak.className = runtime.hotStreak >= 2 ? 'buff-chip streak' : 'buff-chip';
  if (runtime.phase === 'IDLE') setAmbienceIntensity(runtime.hotStreak >= 2);
  // Passive multipliers live inside the clickable Total Mult breakdown popover
  if (dom.chipTrophy) dom.chipTrophy.style.display = 'none';
  if (dom.bonusBuyRow && hasP1()) {
    const bbDefs = getBonusBuyDefs(eraId());
    const vouchers = rootState.resortHub?.freeBonusVouchers || 0;
    const btnMap = { hold: dom.btnBonusBuyHold, fs: dom.btnBonusBuyFs, super: dom.btnBonusBuySuper };
    for (const d of bbDefs) {
      const btn = btnMap[d.id];
      if (!btn) continue;
      const unlocked = state.ascensions >= d.minP;
      btn.style.display = unlocked ? 'inline-flex' : 'none';
      if (unlocked) {
        const canAff = runtime.phase === 'IDLE' && (vouchers > 0 || state.credits >= d.cost);
        btn.disabled = !canAff;
        btn.classList.toggle('can-buy', canAff);
        setText(btn, vouchers > 0 ? `${d.label} · FREE (🎁)` : `${d.label} · ${fmtNum(d.cost)}`);
      }
    }
  }

  if (dom.chipTribute) dom.chipTribute.style.display = 'none';
  if (dom.chipVipEmpire) dom.chipVipEmpire.style.display = 'none';
  if (dom.chipChallenge) {
    const actCh = getActiveChallenge(state);
    const showCh = state.ascensions >= 5 && actCh.id !== 'none';
    dom.chipChallenge.style.display = showCh ? 'inline-block' : 'none';
    if (showCh) {
      dom.chipChallenge.className = 'buff-chip hot';
      dom.chipChallenge.textContent = `⚔ ${actCh.name}`;
    }
  }

  dom.chipBountyBuff.style.display = inBounty ? 'inline-block' : 'none';
  if (inBounty) { dom.chipBountyBuff.className = 'buff-chip hot'; dom.chipBountyBuff.textContent = `1.5× Bounty (${((runtime.bountyBuffUntil - now) / 1000).toFixed(0)}s)`; }
  dom.chipGoldenBuff.style.display = inGolden ? 'inline-block' : 'none';
  if (inGolden) { dom.chipGoldenBuff.className = 'buff-chip hot'; dom.chipGoldenBuff.textContent = `2.5× Golden (${((runtime.goldenBuffUntil - now) / 1000).toFixed(0)}s)`; }
  dom.chipResonance.style.display = inResonance ? 'inline-block' : 'none';
  if (inResonance) { dom.chipResonance.className = 'buff-chip hot'; dom.chipResonance.textContent = `3× Pop (${((runtime.resonanceBuffUntil - now) / 1000).toFixed(0)}s)`; }

  const inPatron = runtime.patronActiveUntil > now;
  if (dom.chipPatronActive) {
    dom.chipPatronActive.style.display = inPatron ? 'inline-block' : 'none';
    if (inPatron) {
      const rem = Math.max(1, Math.ceil((runtime.patronActiveUntil - now) / 1000));
      const actPatron = getActivePatron();
      const lbl = runtime.patronActiveKind === 'waysBoost' ? `${actPatron.active?.mult || 2}× Patron`
        : runtime.patronActiveKind === 'popBoost' ? `${actPatron.active?.mult || 2.5}× Pop`
        : 'Hold Boost';
      dom.chipPatronActive.className = 'buff-chip hot';
      dom.chipPatronActive.textContent = `${lbl} (${rem}s)`;
    }
  }

  dom.btnVolMedium.className = 'vol-btn' + (vol === 'medium' ? ' active' : '') + (qVol === 'medium' ? ' vol-queued' : '');
  dom.btnVolHigh.className = 'vol-btn' + (vol === 'high' ? ' high-active' : '') + (qVol === 'high' ? ' vol-queued' : '');
  dom.btnVolExtreme.className = 'vol-btn' + (vol === 'extreme' ? ' extreme-active' : '') + (qVol === 'extreme' ? ' vol-queued' : '') + (!extremeUnlocked ? ' locked-vol' : '');
  dom.btnVolMedium.textContent = qVol === 'medium' ? 'Med (Next)' : 'Medium';
  dom.btnVolHigh.textContent = qVol === 'high' ? 'High (Next)' : 'High';
  dom.btnVolExtreme.textContent = !extremeUnlocked ? 'Extreme 🔒' : (qVol === 'extreme' ? 'Ext (Next)' : 'Extreme');
  dom.btnVolMedium.title = `${vm.medium.tag}: ${vm.medium.short}`;
  dom.btnVolHigh.title = `${vm.high.tag}: ${vm.high.short}`;
  dom.btnVolExtreme.title = extremeUnlocked
    ? `${vm.extreme.tag}: ${vm.extreme.short}`
    : `Unlocks at Prestige I — ${vm.extreme.tag}: ${vm.extreme.short}`;

  const interval = getAutoIntervalMs();
  const autoOn = Boolean(interval && state.autoPlayOn);
  const autoSubTxt = state.autoPlayOn ? `${(1000 / (interval || 3200)).toFixed(2)}/s` : 'OFF';
  dom.btnAutoToggle.classList.toggle('on', autoOn);
  dom.autoBtnSub.textContent = autoSubTxt;

  const spinLbl = runtime.phase === 'SPINNING' ? 'STOP FASTER'
    : (vol === 'extreme' ? 'BONUS HUNT' : 'SPIN REELS');
  const spinSubTxt = vol === 'extreme'
    ? 'FREE · 2.2× BONUS PAYS'
    : `FREE · ${fmtNum(getEffectiveStake())} ${eraMeta().currencyShort}`;
  dom.spinBtnLabel.textContent = spinLbl;
  dom.spinBtnSub.textContent = spinSubTxt;

  if (dom.mobBtnAuto) {
    dom.mobBtnAuto.classList.toggle('on', autoOn);
    setText(dom.mobAutoSub, autoSubTxt);
  }
  if (dom.mobBtnSpin) {
    dom.mobBtnSpin.classList.toggle('extreme-btn', vol === 'extreme');
    setText(dom.mobSpinLabel, spinLbl);
    setText(dom.mobSpinSub, spinSubTxt);
  }
  if (dom.mctSummary) {
    const activeBuffs = (inBounty ? 1 : 0) + (inGolden ? 1 : 0) + (inResonance ? 1 : 0) + (inPatron ? 1 : 0);
    const buffNote = activeBuffs > 0 ? ` · ${activeBuffs} Buff${activeBuffs > 1 ? 's' : ''}` : '';
    setText(dom.mctSummary, `${getActivePatron().name} · ${curVm.name} Vol${buffNote}`);
  }
  if (dom.cabinetOuter && dom.vaultOverlay) {
    dom.cabinetOuter.classList.toggle('vault-active', dom.vaultOverlay.classList.contains('active'));
  }
  syncMobileBonusBanner();
  syncWakeLock();
}

function updateVesselsUI() {
  const h = eraHelpers();
  const id = eraId();
  const popPct = (getEffectivePopPermille(h) / 10).toFixed(1);

  if (id === 'egypt') {
    dom.vTitles.B.textContent = `SAPPHIRE ${h.blueMult.toFixed(1)}×`;
    dom.vTitles.G.textContent = `EMERALD +${h.greenSpins}`;
    dom.vTitles.R.textContent = `RUBY +${h.redStrikes}W`;
    for (const k of ['B', 'G', 'R']) {
      const card = dom.vessels[k], info = FEATURE_INFO[k];
      const isPopped = Boolean(runtime.activeFeatureMask & info.bit);
      card.classList.toggle('vessel-popped', isPopped);
      dom.vBadges[k].textContent = isPopped ? 'ACTIVE' : `${popPct}% POP`;
      dom.vSubs[k].textContent = isPopped ? 'Active in Free Spins!' : 'Random Pop on Relic or 3+ Relics';
    }
  } else if (id === 'greece') {
    dom.vTitles.B.textContent = `OLYMPUS FS`;
    dom.vTitles.G.textContent = `DELPHI WHEEL`;
    dom.vTitles.R.textContent = `CRETE MAZE`;
    dom.vBadges.B.textContent = `${popPct}% POP`;
    dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
    dom.vBadges.R.textContent = `${(Number(popPct) * 0.75).toFixed(1)}% POP`;
    dom.vSubs.B.textContent = 'Persistent Zeus Cascade Mult FS';
    dom.vSubs.G.textContent = 'Spin 3-Ring Wheel of Fate';
    dom.vSubs.R.textContent = 'Push-Your-Luck 5-Chamber Maze';
    for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
  } else if (id === 'rome') {
    dom.vTitles.B.textContent = `COLOSSEUM FS`;
    dom.vTitles.G.textContent = `CHARIOT RACE`;
    dom.vTitles.R.textContent = `IMPERIAL APEX`;
    dom.vBadges.B.textContent = `${popPct}% POP`;
    dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
    dom.vBadges.R.textContent = 'PASSIVE';
    dom.vSubs.B.textContent = 'Sticky Growing Gladiator Wilds';
    dom.vSubs.G.textContent = '4-Chariot Progressive Race';
    dom.vSubs.R.textContent = 'Unlock The Colosseum Wonder!';
    for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
  } else if (id === 'norse') {
    dom.vTitles.B.textContent = `RAGNAROK FS`;
    dom.vTitles.G.textContent = `NINE REALMS`;
    dom.vTitles.R.textContent = `ASGARD APEX`;
    dom.vBadges.B.textContent = `${popPct}% POP`;
    dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
    dom.vBadges.R.textContent = '64× RUNES';
    dom.vSubs.B.textContent = 'Persistent Rune Multiplier Spots';
    dom.vSubs.G.textContent = 'Yggdrasil Nine Realms Wheel';
    dom.vSubs.R.textContent = 'Construct Yggdrasil World Tree!';
    for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
  } else if (id === 'camelot') {
    dom.vTitles.B.textContent = `SIEGE FS`;
    dom.vTitles.G.textContent = `ROYAL JOUST`;
    dom.vTitles.R.textContent = `DRAGON LAIR`;
    dom.vBadges.B.textContent = `${popPct}% POP`;
    dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
    dom.vBadges.R.textContent = `${(Number(popPct) * 0.75).toFixed(1)}% POP`;
    dom.vSubs.B.textContent = 'Sticky Mystery Shields & Excalibur';
    dom.vSubs.G.textContent = '3-Round Joust + 2×–5× Ring';
    dom.vSubs.R.textContent = 'Boss Strike + Jackpot Chest';
    for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
  } else if (id === 'industrial') {
    dom.vTitles.B.textContent = `STEAMWORKS FS`;
    dom.vTitles.G.textContent = `RAIL RACE`;
    dom.vTitles.R.textContent = `VAULT HEIST`;
    dom.vBadges.B.textContent = `${popPct}% POP`;
    dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
    dom.vBadges.R.textContent = `${(Number(popPct) * 0.75).toFixed(1)}% POP`;
    dom.vSubs.B.textContent = 'Never-Resetting Factory Gear Mult';
    dom.vSubs.G.textContent = '4-Locomotive Race + Pressure Ring';
    dom.vSubs.R.textContent = '3-Dial Safe Crack + Jackpot Chest';
    for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
  } else if (id === 'wwii') {
    dom.vTitles.B.textContent = `AIRBORNE FS`;
    dom.vTitles.G.textContent = `CONVOY ESCORT`;
    dom.vTitles.R.textContent = `ENIGMA CIPHER`;
    dom.vBadges.B.textContent = `${popPct}% POP`;
    dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
    dom.vBadges.R.textContent = `${(Number(popPct) * 0.75).toFixed(1)}% POP`;
    dom.vSubs.B.textContent = 'Upgrading Radar Locks (2×→16×)';
    dom.vSubs.G.textContent = '3-Wave Sonar Escort + 2×–5× Ring';
    dom.vSubs.R.textContent = '3-Rotor Decrypt + Jackpot Chest';
    for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
  } else if (id === 'apollo') {
    dom.vTitles.B.textContent = `ORBITAL FS`;
    dom.vTitles.G.textContent = `ROCKET ASCENT`;
    dom.vTitles.R.textContent = `EAGLE DESCENT`;
    dom.vBadges.B.textContent = `${popPct}% POP`;
    dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
    dom.vBadges.R.textContent = `${(Number(popPct) * 0.75).toFixed(1)}% POP`;
    dom.vSubs.B.textContent = 'Locked Split Reels & Mission Mult';
    dom.vSubs.G.textContent = '3-Stage Launch + 2×–5× Thrust Ring';
    dom.vSubs.R.textContent = '3-Burn Lunar Pad + Jackpot';
    for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
  } else {
    dom.vTitles.B.textContent = `OVERCLOCK FS`;
    dom.vTitles.G.textContent = `PENTHOUSE LIFT`;
    dom.vTitles.R.textContent = `IPO BELL`;
    dom.vBadges.B.textContent = `${popPct}% POP`;
    dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
    dom.vBadges.R.textContent = `${(Number(popPct) * 0.75).toFixed(1)}% POP`;
    dom.vSubs.B.textContent = 'Center Wild 2×→10× & Nudge';
    dom.vSubs.G.textContent = '3-Floor Lift + 2×–5× Ring';
    dom.vSubs.R.textContent = '3-Round Auction + IPO Chest';
    for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
  }
}

function updateHud() {
  const h = eraHelpers();
  const cfg = eraCfg();
  const meta = eraMeta();
  const stake = getEffectiveStake();
  const evPerSpin = stake * (LIVE_MATH ? LIVE_MATH.rawRtp : 0.45);
  const rollingCps = runtime.recentEarnings.reduce((a, x) => a + x.amt, 0) / 15;
  const thresh = getEraThreshold();
  const gate = getEraMilestone();
  const ready = isPrestigeReady();

  setText(dom.cpsVal, `+${fmtNum(rollingCps)}/s · EV ${fmtNum(evPerSpin)}/spin`);
  setText(dom.stakeVal, `${fmtNum(stake)} ${meta.currencyShort}`);
  const volLabel = eraVolModes()[h.volatility]?.name || 'Medium';
  setText(dom.wildMultLbl, eraId() === 'rome'
    ? `Duel Wilds: 2–10× (+${h.duelBonusAdd}) · ${volLabel} Vol`
    : eraId() === 'modern'
      ? `Stepper Wilds: 2×/3×/5× (up to ${hasMastery() ? '250×' : '125×'}) · ${volLabel} Vol`
      : `Wilds: ${h.wildMult}×${hasMastery() ? ' (+Gold 2×)' : ''} · ${volLabel} Vol`);

  const romans = ['I', 'II', 'III', 'IV'];
  setText(dom.prestigeTierVal, state.ascensions === 0 ? 'Run I'
    : (state.ascensions <= 4 ? `Prestige ${romans[state.ascensions - 1]}` : `Mastery ${state.ascensions - 4}`));
  setText(dom.prestigeProgLbl, ready
    ? 'READY TO ASCEND!'
    : `${fmtNum(state.runCredits)}/${fmtNum(thresh)} · ${gate.cur}/${gate.req}`);
  const progColor = ready ? '#78c0ff' : '#b8a68a';
  if (dom.prestigeProgLbl.style.color !== progColor) dom.prestigeProgLbl.style.color = progColor;

  setText(dom.shardsVal, fmtNum(state.shards, 0));
  setText(dom.shardMultLbl, `+${Math.round(state.totalShardsEarned * 15)}% Perm`);

  // Update compact "Next Unlock" Progress Tracker Bar
  if (dom.nextUnlockBar) {
    const idNow = eraId();
    const wonderReady = canBuildWonder(idNow);
    const nextLad = cfg.ladder[state.ascensions] || null;
    const crPct = Math.min(1, state.runCredits / Math.max(1, thresh));
    const ftPct = Math.min(1, (gate.cur || 0) / Math.max(1, gate.req || 1));
    const combPct = wonderReady ? 100 : Math.round(((crPct * 0.7) + (ftPct * 0.3)) * 100);
    dom.nextUnlockBar.classList.toggle('ready', ready || wonderReady);
    if (wonderReady) {
      setText(dom.nextUnlockLabel, `WONDER READY: Build ${ERA_WONDERS[idNow].name}!`);
      setText(dom.nextUnlockPct, 'BUILD →');
    } else if (ready) {
      setText(dom.nextUnlockLabel, nextLad ? `READY: Ascend for ${nextLad.title}!` : `READY: Ascend to Mastery ${state.ascensions - 3}!`);
      setText(dom.nextUnlockPct, '100% →');
    } else {
      const lbl = nextLad ? `NEXT: P${nextLad.roman} ${nextLad.title}` : `NEXT: Mastery ${state.ascensions - 3}`;
      setText(dom.nextUnlockLabel, lbl);
      setText(dom.nextUnlockPct, `${combPct}%`);
    }
    if (dom.nextUnlockFill) dom.nextUnlockFill.style.width = `${combPct}%`;
  }

  // Update Auto-Claim Bounties & Auto-Buy Upgrades pills (require Prestige I + Shop Upgrade per Era)
  const canAutoClaim = isAutoClaimUnlocked();
  if (dom.btnAutoClaimBounty) {
    dom.btnAutoClaimBounty.style.display = canAutoClaim ? 'inline-block' : 'none';
    dom.btnAutoClaimBounty.classList.toggle('on', Boolean(rootState.autoClaimBounties));
    setText(dom.btnAutoClaimBounty, rootState.autoClaimBounties ? 'Auto-Claim: ON' : 'Auto-Claim: OFF');
  }
  const canAutoBuy = isAutoBuyUnlocked();
  if (dom.btnAutoBuyUpg) {
    dom.btnAutoBuyUpg.style.display = canAutoBuy ? 'inline-block' : 'none';
    dom.btnAutoBuyUpg.classList.toggle('on', Boolean(rootState.autoBuyUpgrades));
    setText(dom.btnAutoBuyUpg, rootState.autoBuyUpgrades ? 'Auto-Buy: ON' : 'Auto-Buy: OFF');
  }
  renderDesktopTelemetryRail();

  if (hasP1()) {
    const id = eraId();
    const hsScale = E.getHoldOrbScale(id);
    const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
    for (const [tier, jcfg] of Object.entries(cfg.jackpots)) {
      if (jcfg.masteryOnly && !hasMastery()) continue;
      const seed = jcfg.seed * (tier === 'GRAND' || tier === 'SUPER' ? superSeedBoost : 1.0);
      setText(dom.jpVals[tier], fmtNum((seed + (state.progMults[tier] || 0)) * h.jackpotMult * hsScale * stake));
    }
  }

  syncFastBonusFlag();
  const bMode = getBonusMode();
  dom.btnFastBonus.classList.toggle('active', bMode !== 'interactive');
  setText(dom.btnFastBonus, bMode === 'fast' ? 'Bonus: Fast Skip' : bMode === 'autoWatch' ? 'Bonus: Auto-Watch' : 'Bonus: Interactive');
  setText(dom.btnNotation, rootState.scientific ? 'Format: Sci' : 'Format: K/M/B');
  dom.btnNotation.classList.toggle('active', rootState.scientific);
  setText(dom.btnSound, rootState.soundOn ? 'SFX: On' : 'SFX: Off');
  dom.btnSound.classList.toggle('active', rootState.soundOn);
  applyFxModeUI();
  requestRollingCreditsUpdate();

  if (runtime.activeTab === 'paneMath' && LIVE_MATH) setText(dom.mEvSpin, `${fmtNum(evPerSpin)} ${meta.currencyShort}`);
  if (runtime.activeTab === 'paneStats') renderStats();
}

let upgradesRenderedKey = '';

function updateBuyAllAffordableBtn(affordableCount) {
  if (!dom.btnBuyAllAff) return;
  const ready = affordableCount > 0;
  if (dom.btnBuyAllAff.disabled !== !ready) dom.btnBuyAllAff.disabled = !ready;
  dom.btnBuyAllAff.classList.toggle('ready', ready);
  setText(dom.btnBuyAllAff, ready ? `Buy All Affordable (${affordableCount})` : 'Buy All Affordable');
}

function patchUpgradeCardsInPlace() {
  const upgList = eraCfg().upgrades;
  const cards = dom.upgradeList.children;
  let affordableCards = 0;
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    const u = upgList.find((d) => d.id === card.dataset.upg);
    if (!u) continue;
    const lvl = state.upg[u.id] || 0;
    const maxed = lvl >= u.max;
    const bulk = computeBulkBuy(u, lvl, state.credits, rootState.buyMode);
    const canBuy = !maxed && bulk.affordable;
    if (!maxed && (canBuy || computeBulkBuy(u, lvl, state.credits, '1').affordable)) affordableCards++;
    const pct = maxed ? 100 : Math.min(100, (state.credits / Math.max(1, bulk.totalCost)) * 100);
    const qtyTag = (!maxed && bulk.count > 1) ? ` (+${bulk.count})` : '';
    const lvlText = `Lv ${lvl}/${u.max}`;
    const effText = u.effectText(lvl);
    const btnText = maxed ? 'MAXED' : `${fmtNum(bulk.totalCost, 0)}${qtyTag}`;
    const pctStr = `${pct.toFixed(1)}%`;

    card.classList.toggle('affordable', canBuy);
    card.classList.toggle('maxed', maxed);

    const lvlEl = card._lvlEl || (card._lvlEl = card.querySelector('.upg-lvl'));
    if (lvlEl && lvlEl.textContent !== lvlText) lvlEl.textContent = lvlText;

    const effEl = card._effEl || (card._effEl = card.querySelector('.upg-effect'));
    if (effEl && effEl.textContent !== effText) effEl.textContent = effText;

    const btn = card._btnEl || (card._btnEl = card.querySelector('.buy-btn'));
    if (btn) {
      if (btn.disabled !== !canBuy) btn.disabled = !canBuy;
      btn.classList.toggle('can-buy', canBuy);
      if (btn.textContent !== btnText) btn.textContent = btnText;
    }

    const fill = card._fillEl || (card._fillEl = card.querySelector('.upg-prog-fill'));
    if (fill && fill.style.width !== pctStr) fill.style.width = pctStr;
  }
  updateBuyAllAffordableBtn(affordableCards);
}

function renderUpgrades(forceRebuild = false) {
  renderBountyCard();
  document.querySelectorAll('.buy-mode-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.buymode === rootState.buyMode);
  });

  const list = eraCfg().upgrades.filter((u) => u.minPrestige <= state.ascensions);
  const key = `${eraId()}|${state.ascensions}|${list.length}`;
  if (!forceRebuild && upgradesRenderedKey === key && dom.upgradeList.children.length === list.length) {
    patchUpgradeCardsInPlace();
    return;
  }
  upgradesRenderedKey = key;
  dom.upgradeList.innerHTML = list.map((u) => {
    const lvl = state.upg[u.id] || 0;
    const maxed = lvl >= u.max;
    const bulk = computeBulkBuy(u, lvl, state.credits, rootState.buyMode);
    const canBuy = !maxed && bulk.affordable;
    const pct = maxed ? 100 : Math.min(100, (state.credits / Math.max(1, bulk.totalCost)) * 100);
    const qtyTag = (!maxed && bulk.count > 1) ? ` (+${bulk.count})` : '';
    return `
      <div class="upg-card${canBuy ? ' affordable' : ''}${maxed ? ' maxed' : ''}" data-upg="${u.id}">
        <div class="upg-meta">
          <div class="upg-head">
            <span class="upg-name">${u.name}</span>
            <span class="upg-lvl">Lv ${lvl}/${u.max}</span>
          </div>
          <div class="upg-effect">${u.effectText(lvl)}</div>
        </div>
        <button class="buy-btn${canBuy ? ' can-buy' : ''}" data-buy="${u.id}" type="button" ${canBuy ? '' : 'disabled'}>${maxed ? 'MAXED' : `${fmtNum(bulk.totalCost, 0)}${qtyTag}`}</button>
        <div class="upg-prog-line"><div class="upg-prog-fill" style="width:${pct.toFixed(1)}%;"></div></div>
      </div>`;
  }).join('');
  let affCnt = 0;
  for (const u of list) {
    const lvl = state.upg[u.id] || 0;
    if (lvl < u.max && computeBulkBuy(u, lvl, state.credits, '1').affordable) affCnt++;
  }
  updateBuyAllAffordableBtn(affCnt);
}

function patchPrestigeTabInPlace() {
  const id = eraId();
  const meta = eraMeta();
  const thresh = getEraThreshold();
  const gate = getEraMilestone();
  const pending = getPendingShards();
  const panPts = getPendingPantheonPts();
  const ready = isPrestigeReady();

  const pendTxt = `+${fmtNum(pending, 0)} ${meta.shardName.split(' ')[0]} · +${panPts} Pan`;
  if (dom.ascPendingBadge.textContent !== pendTxt) dom.ascPendingBadge.textContent = pendTxt;

  const crMet = state.runCredits >= thresh;
  const featMet = gate.cur >= gate.req;
  dom.gateCreditsRow.classList.toggle('met', crMet);
  const crValTxt = `${fmtNum(state.runCredits)} / ${fmtNum(thresh)} ${crMet ? '✓' : ''}`;
  if (dom.gateCreditsVal.textContent !== crValTxt) dom.gateCreditsVal.textContent = crValTxt;
  const crPct = `${Math.min(100, (state.runCredits / Math.max(1, thresh)) * 100).toFixed(1)}%`;
  if (dom.ascProgFill.style.width !== crPct) dom.ascProgFill.style.width = crPct;

  dom.gateFeatRow.classList.toggle('met', featMet);
  if (dom.gateFeatLabel.textContent !== gate.label) dom.gateFeatLabel.textContent = gate.label;
  const featValTxt = `${gate.cur} / ${gate.req} ${featMet ? '✓' : ''}`;
  if (dom.gateFeatVal.textContent !== featValTxt) dom.gateFeatVal.textContent = featValTxt;
  const featPct = `${Math.min(100, (gate.cur / Math.max(1, gate.req)) * 100).toFixed(1)}%`;
  if (dom.ascFeatFill.style.width !== featPct) dom.ascFeatFill.style.width = featPct;

  if (dom.btnAscend.disabled !== !ready) dom.btnAscend.disabled = !ready;
  dom.btnAscend.classList.toggle('can-buy', ready);
  if (performance.now() > runtime.ascConfirmUntil) {
    const ascTxt = ready
      ? `ASCEND (+${fmtNum(pending, 0)} Shards · +${panPts} Pantheon Pts)`
      : (!crMet && !featMet ? 'Complete Credits & Milestone Gate' : !crMet ? `Earn ${fmtNum(thresh)} Run ${meta.currencyShort}` : `Complete: ${gate.label}`);
    if (dom.btnAscend.textContent !== ascTxt) dom.btnAscend.textContent = ascTxt;
  }

  // Patch Mastery Relics & Astral Perks affordability in-place
  if (hasMastery()) {
    dom.solarRelicsList.querySelectorAll('[data-buy-relic]').forEach((btn) => {
      const r = SOLAR_RELIC_DEFS.find((x) => x.id === btn.dataset.buyRelic);
      if (!r) return;
      const owned = Boolean(state.solarRelics[r.id]);
      const canBuy = !owned && state.shards >= r.cost;
      if (btn.disabled !== !canBuy) btn.disabled = !canBuy;
      btn.classList.toggle('can-buy', canBuy);
      const card = btn.closest('.upg-card');
      if (card) card.classList.toggle('affordable', canBuy);
    });
  }
  dom.astralList.querySelectorAll('[data-buy-astral]').forEach((btn) => {
    const a = ASTRAL_PERKS.find((x) => x.id === btn.dataset.buyAstral);
    if (!a || (a.minMastery && !hasMastery())) return;
    const lvl = state.astral[a.id] || 0, maxed = lvl >= a.max, cost = getAstralCost(a);
    const canBuy = !maxed && state.shards >= cost;
    if (btn.disabled !== !canBuy) btn.disabled = !canBuy;
    btn.classList.toggle('can-buy', canBuy);
    const card = btn.closest('.upg-card');
    if (card) card.classList.toggle('affordable', canBuy);
  });

  // If Wonder newly became buildable and banner isn't shown yet, do a full render once
  const wonderReady = canBuildWonder(id);
  if (wonderReady && dom.eraWonderBanner.style.display === 'none') renderPrestigeTab();
}

function patchPantheonTabInPlace() {
  const ptsTxt = `${rootState.pantheon.points} Pantheon Pts`;
  if (dom.pantheonPtsVal.textContent !== ptsTxt) dom.pantheonPtsVal.textContent = ptsTxt;
  dom.pantheonTree.querySelectorAll('[data-buy-pantheon]').forEach((btn) => {
    const n = PANTHEON_NODES.find((x) => x.id === btn.dataset.buyPantheon);
    if (!n) return;
    const owned = Boolean(rootState.pantheon.nodes[n.id]);
    const prereqOk = !n.req || Boolean(rootState.pantheon.nodes[n.req]);
    const canBuy = !owned && prereqOk && rootState.pantheon.points >= n.cost;
    if (btn.disabled !== !canBuy) btn.disabled = !canBuy;
    btn.classList.toggle('owned', owned);
    btn.classList.toggle('available', canBuy);
    btn.classList.toggle('locked', !owned && !canBuy);
  });
}

function refreshShopAffordability() {
  if (runtime.activeTab === 'paneUpgrades') {
    patchUpgradeCardsInPlace();
  } else if (runtime.activeTab === 'panePrestige') {
    patchPrestigeTabInPlace();
  } else if (runtime.activeTab === 'panePantheon') {
    patchPantheonTabInPlace();
  }
}

function buyUpgrade(id) {
  const u = eraCfg().upgrades.find((d) => d.id === id);
  if (!u || u.minPrestige > state.ascensions) return false;
  const lvl = state.upg[id] || 0;
  if (lvl >= u.max) return false;
  const bulk = computeBulkBuy(u, lvl, state.credits, rootState.buyMode);
  if (!bulk.affordable || bulk.count <= 0) return false;

  sfx.unlock(); sfx.upgrade();
  state.credits -= bulk.totalCost;
  state.upg[id] = lvl + bulk.count;
  if (id === 'autoSpin' && lvl === 0) state.autoPlayOn = true;
  if (id === 'autoClaim' && lvl === 0) {
    rootState.autoClaimBounties = true;
    showToast('Auto-Claim Bounties Unlocked!', 'Completed Bounties in this Era will now claim automatically.');
  }
  if (id === 'autoBuy' && lvl === 0) {
    rootState.autoBuyUpgrades = true;
    showToast('Auto-Buy Upgrades Unlocked!', 'Cheapest affordable upgrades in this Era will now purchase automatically.');
  }

  if (id === 'addWilds' || id === 'addOrbs' || id === 'addRelics') {
    const label = id === 'addWilds' ? 'Wild'
      : id === 'addOrbs' ? (eraId() === 'greece' ? 'Pearl' : eraId() === 'rome' ? 'Denarius' : eraId() === 'norse' ? 'Bifrost Orb' : eraId() === 'camelot' ? 'Sovereign' : eraId() === 'industrial' ? 'Gold Bullion' : eraId() === 'wwii' ? 'War Bond' : eraId() === 'apollo' ? 'Lunar Pod' : eraId() === 'modern' ? 'Data Orb' : 'Sun Orb')
      : 'Bonus Scatter';
    showToast(`+${bulk.count} Craft Token${bulk.count > 1 ? 's' : ''} Ready!`, `Open the Craft tab to place your new ${label} on any reel!`);
  }

  rebuildLiveStripsAndMath();
  applyProgressiveRevealUI();
  checkTrophies();
  patchUpgradeCardsInPlace();

  const boughtCard = dom.upgradeList.querySelector(`.upg-card[data-upg="${id}"]`);
  if (boughtCard) {
    boughtCard.classList.remove('just-bought');
    if (boughtCard._flashTimer) clearTimeout(boughtCard._flashTimer);
    requestAnimationFrame(() => boughtCard.classList.add('just-bought'));
    boughtCard._flashTimer = setTimeout(() => {
      boughtCard.classList.remove('just-bought');
      boughtCard._flashTimer = null;
    }, 330);
  }

  if (runtime.activeTab === 'paneCraft') renderCraftTab();
  if (runtime.activeTab === 'paneMath') renderLiveMathTab();
  updateVesselsUI();
  updateSpinDeckUI();
  updateHud();
  updateTabNotificationDots();
  resetBaseModeHeader();
  scheduleSaveState();
  return true;
}

function buyAllAffordableUpgrades() {
  const visible = eraCfg().upgrades.filter((u) => u.minPrestige <= state.ascensions);
  let totalBought = 0;
  let craftTokensAdded = 0;
  const touchedIds = new Set();

  for (let iter = 0; iter < 500; iter++) {
    let bestU = null;
    let bestCost = Infinity;
    for (const u of visible) {
      const lvl = state.upg[u.id] || 0;
      if (lvl >= u.max) continue;
      const one = computeBulkBuy(u, lvl, state.credits, '1');
      if (one.affordable && one.totalCost < bestCost) {
        bestCost = one.totalCost;
        bestU = u;
      }
    }
    if (!bestU) break;
    const prevLvl = state.upg[bestU.id] || 0;
    state.credits -= bestCost;
    state.upg[bestU.id] = prevLvl + 1;
    if (bestU.id === 'autoSpin' && prevLvl === 0) state.autoPlayOn = true;
    if (bestU.id === 'autoClaim' && prevLvl === 0) rootState.autoClaimBounties = true;
    if (bestU.id === 'autoBuy' && prevLvl === 0) rootState.autoBuyUpgrades = true;
    if (bestU.id === 'addWilds' || bestU.id === 'addOrbs' || bestU.id === 'addRelics') craftTokensAdded++;
    touchedIds.add(bestU.id);
    totalBought++;
  }

  if (totalBought <= 0) return;

  sfx.unlock(); sfx.upgrade();
  rebuildLiveStripsAndMath();
  applyProgressiveRevealUI();
  checkTrophies();
  patchUpgradeCardsInPlace();

  for (const id of touchedIds) {
    const card = dom.upgradeList.querySelector(`.upg-card[data-upg="${id}"]`);
    if (card) {
      card.classList.remove('just-bought');
      if (card._flashTimer) clearTimeout(card._flashTimer);
      requestAnimationFrame(() => card.classList.add('just-bought'));
      card._flashTimer = setTimeout(() => { card.classList.remove('just-bought'); card._flashTimer = null; }, 330);
    }
  }

  if (runtime.activeTab === 'paneCraft') renderCraftTab();
  if (runtime.activeTab === 'paneMath') renderLiveMathTab();
  updateVesselsUI();
  updateSpinDeckUI();
  updateHud();
  updateTabNotificationDots();
  resetBaseModeHeader();
  scheduleSaveState();

  const extra = craftTokensAdded > 0 ? ` (+${craftTokensAdded} Craft Token${craftTokensAdded > 1 ? 's' : ''} ready!)` : '';
  showToast(`Bought ${totalBought} Upgrade Level${totalBought > 1 ? 's' : ''}!`, `Purchased cheapest affordable upgrades across ${touchedIds.size} tier${touchedIds.size > 1 ? 's' : ''}.${extra}`);
}

function applyVolatilityNow(mode, { previewReels = true, queued = false } = {}) {
  state.volatility = mode;
  rebuildLiveStripsAndMath();

  if (previewReels) {
    const cfg = eraCfg();
    const { cols, rows } = eraMeta();
    const previewStops = sampleStops(LIVE_BASE_STRIPS);
    const previewGrid = buildGrid(LIVE_BASE_STRIPS, previewStops);
    const previewOrbs = {};
    if (hasP1()) {
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          if (previewGrid[c][r] === cfg.orbSym) previewOrbs[`${c},${r}`] = drawActiveOrbPrize();
        }
      }
    }
    runtime.currentGrid = previewGrid.map((col) => [...col]);
    renderStaticGrid(previewGrid, previewOrbs, eraHelpers().wildMult, getEffectiveStake());
  }

  renderCraftTab();
  renderLiveMathTab();
  updateVesselsUI();
  updateSpinDeckUI();
  updateHud();
  resetBaseModeHeader();
  saveState();

  const vMeta = eraVolModes()[mode] || VOLATILITY_MODES[mode];
  showToast(`${vMeta.name} · ${vMeta.tag}`, queued ? `Activated for next spin — ${vMeta.short}` : vMeta.short);
}

function setVolatility(mode) {
  if (state.ascensions >= 5 && state.activeChallenge === 'bonusHunter' && mode !== 'extreme') {
    showToast('Bonus-Only Trial Active', 'Extreme Volatility is locked for this Mastery Trial! Complete or change trial next Ascension.');
    return;
  }
  if (mode === 'extreme' && !hasP1()) {
    showToast('Extreme Volatility Locked', 'Ascend to Prestige I in this Era to unlock Extreme (Bonus Symbols Only) mode!');
    return;
  }
  if (runtime.phase !== 'IDLE') {
    if (mode === state.volatility) {
      if (runtime.pendingVolatility) {
        runtime.pendingVolatility = null;
        renderCraftTab();
        updateSpinDeckUI();
        showToast('Queued Switch Cancelled', `Staying on ${eraVolModes()[mode]?.name || 'current'} Volatility.`);
      }
      return;
    }
    if (runtime.pendingVolatility === mode) return;
    sfx.unlock(); sfx.upgrade();
    runtime.pendingVolatility = mode;
    renderCraftTab();
    updateSpinDeckUI();
    const vMeta = eraVolModes()[mode] || VOLATILITY_MODES[mode];
    showToast(`Queued: ${vMeta.name} · ${vMeta.tag}`, 'Will switch automatically on the next spin!');
    return;
  }
  if (state.volatility === mode) {
    if (runtime.pendingVolatility) {
      runtime.pendingVolatility = null;
      renderCraftTab();
      updateSpinDeckUI();
    }
    return;
  }
  sfx.unlock(); sfx.upgrade();
  runtime.pendingVolatility = null;
  applyVolatilityNow(mode, { previewReels: true, queued: false });
}

function renderCraftTab() {
  const cfg = eraCfg();
  const cols = eraMeta().cols;
  const allReels = Array.from({ length: cols }, (_, i) => i);

  const tok = getUnspentCraftTokens();
  if (dom.craftPresetsBar) {
    const presets = Array.isArray(state.craftPresets) ? state.craftPresets : [null, null, null];
    dom.craftPresetsBar.innerHTML = [0, 1, 2].map((i) => {
      const pr = presets[i];
      const countTxt = pr ? `${(pr.wilds?.length || 0) + (pr.orbs?.length || 0) + (pr.relics?.length || 0)} tok` : 'Empty';
      return `<div class="craft-preset-slot">
        <div class="cps-meta"><strong>Preset ${i + 1}</strong><span>${countTxt}</span></div>
        <div class="cps-btns">
          <button class="pill-btn" data-craft-preset-save="${i}" type="button" style="padding:2px 7px;font-size:10px;">Save</button>
          <button class="pill-btn" data-craft-preset-load="${i}" type="button" style="padding:2px 7px;font-size:10px;" ${pr ? '' : 'disabled'}>Load</button>
        </div>
      </div>`;
    }).join('');
  }
  if (dom.btnAutoPlaceAllCraft) {
    dom.btnAutoPlaceAllCraft.style.display = tok.total > 0 ? 'inline-flex' : 'none';
    dom.btnAutoPlaceAllCraft.textContent = `Auto-Place All (${tok.total})`;
  }
  const orbTitle = eraId() === 'greece' ? 'Poseidon Pearls' : eraId() === 'rome' ? 'Imperial Denarii' : eraId() === 'norse' ? 'Bifrost Orbs' : eraId() === 'camelot' ? 'Gold Sovereigns' : eraId() === 'industrial' ? 'Gold Bullion Bars' : eraId() === 'wwii' ? 'Gold War Bonds' : eraId() === 'apollo' ? 'Lunar Supply Pods' : eraId() === 'modern' ? 'Data Orbs' : 'Golden Sun Orbs';
  const scTitle = eraId() === 'greece' ? 'Olympus / Oracle Scatters' : eraId() === 'rome' ? 'Arena / Chariot Scatters' : eraId() === 'norse' ? 'Ragnarok / Yggdrasil Scatters' : eraId() === 'camelot' ? 'Siege / Joust / Lair Scatters' : eraId() === 'industrial' ? 'Boiler / Rail / Vault Scatters' : eraId() === 'wwii' ? 'Airborne / Convoy / Enigma Scatters' : eraId() === 'apollo' ? 'Orbital / Ascent / Descent Scatters' : eraId() === 'modern' ? 'Overclock / Penthouse / IPO Scatters' : 'Bonus Relics';

  const groups = [
    { key: 'wilds',  title: 'Crafted Wilds',        cap: state.upg.addWilds || 0,  left: tok.wildLeft,  reels: cfg.wildReels, unlocked: true },
    { key: 'orbs',   title: `Crafted ${orbTitle}`,  cap: state.upg.addOrbs || 0,   left: tok.orbLeft,   reels: allReels,      unlocked: hasP1() },
    { key: 'relics', title: `Crafted ${scTitle}`,   cap: state.upg.addRelics || 0, left: tok.relLeft,   reels: allReels,      unlocked: hasP2() },
  ];

  dom.craftBody.innerHTML = groups.map((g) => {
    if (!g.unlocked) {
      return `<div class="upg-card" style="opacity:0.55;"><div class="upg-meta"><div class="upg-head"><span class="upg-name">${g.title}</span><span class="upg-lvl">Locked</span></div><div class="upg-desc">Unlocks at ${g.key === 'orbs' ? 'Prestige I' : 'Prestige II'} in ${eraMeta().name}.</div></div></div>`;
    }
    const placed = state.craft[g.key] || [];
    const counts = new Array(cols).fill(0);
    placed.forEach((r) => { if (r >= 0 && r < cols) counts[r]++; });
    return `
      <div class="upg-card${g.left > 0 ? ' affordable' : ''}" style="flex-direction:column;align-items:stretch;">
        <div class="upg-head" style="justify-content:space-between;">
          <span class="upg-name">${g.title}</span>
          <span class="upg-lvl" style="color:${g.left > 0 ? '#ffe484' : '#82f0bf'};">${g.left > 0 ? `${g.left} to place!` : `${placed.length}/${g.cap} placed`}</span>
        </div>
        <div class="craft-reel-grid" style="grid-template-columns:repeat(${cols},minmax(0,1fr));">
          ${allReels.map((r) => {
            const allowed = g.reels.includes(r);
            return `<button class="craft-reel-btn" data-craft-type="${g.key}" data-craft-reel="${r}" type="button" ${(!allowed || g.left <= 0) ? 'disabled' : ''}>R${r + 1}<br>+${counts[r]}</button>`;
          }).join('')}
        </div>
        <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:6px;">
          ${g.left > 0 ? `<button class="pill-btn" data-craft-auto="${g.key}" type="button" style="padding:3px 8px;font-size:11px;">Auto-Spread</button>` : ''}
          ${placed.length > 0 ? `<button class="pill-btn" data-craft-reset="${g.key}" type="button" style="padding:3px 8px;font-size:11px;">Reset Placements</button>` : ''}
        </div>
      </div>`;
  }).join('');
}

function renderPrestigeTab() {
  const id = eraId();
  const cfg = eraCfg();
  const meta = eraMeta();
  const thresh = getEraThreshold();
  const gate = getEraMilestone();
  const pending = getPendingShards();
  const panPts = getPendingPantheonPts();
  const ready = isPrestigeReady();
  const nextUnlock = cfg.ladder[state.ascensions] || null;

  // Show Era Wonder Banner whenever P4 is reached and this Era's Wonder is not yet built!
  if (canBuildWonder(id)) {
    const w = ERA_WONDERS[id];
    dom.eraWonderBanner.style.display = 'block';
    dom.eraWonderBanner.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
        <strong style="font-family:var(--font-display);font-size:13px;color:#82f0bf;">WONDER READY: ${w.name.toUpperCase()}!</strong>
      </div>
      <div style="font-size:11px;color:#d8ffe9;margin-bottom:8px;">${w.buffText}</div>
      <button class="buy-btn can-buy" data-build-wonder="${id}" type="button" style="width:100%;">CONSTRUCT ${w.name.toUpperCase()}!</button>`;
  } else {
    dom.eraWonderBanner.style.display = 'none';
  }

  dom.ascTierHeading.textContent = nextUnlock
    ? `ASCEND TO PRESTIGE ${nextUnlock.roman}`
    : `ASCEND TO MASTERY ${state.ascensions - 3}`;
  dom.ascPendingBadge.textContent = `+${fmtNum(pending, 0)} ${meta.shardName.split(' ')[0]} · +${panPts} Pan`;

  dom.ascNextUnlockBox.innerHTML = nextUnlock
    ? `<strong style="color:#9ad0ff;">Prestige ${nextUnlock.roman} Unlocks: ${nextUnlock.title}</strong><div style="margin-top:3px;color:#d6c3a1;">${nextUnlock.short}</div>`
    : `<strong style="color:#ffe484;">Endless Mastery Trial ${state.ascensions - 3}</strong><div style="margin-top:3px;color:#d6c3a1;">1.85× Base Stake, +${panPts} Pantheon Points &amp; stronger Super Jackpots!</div>`;

  const crMet = state.runCredits >= thresh;
  const featMet = gate.cur >= gate.req;
  dom.gateCreditsRow.classList.toggle('met', crMet);
  dom.gateCreditsVal.textContent = `${fmtNum(state.runCredits)} / ${fmtNum(thresh)} ${crMet ? '✓' : ''}`;
  dom.ascProgFill.style.width = `${Math.min(100, (state.runCredits / Math.max(1, thresh)) * 100).toFixed(1)}%`;

  dom.gateFeatRow.classList.toggle('met', featMet);
  dom.gateFeatLabel.textContent = gate.label;
  dom.gateFeatVal.textContent = `${gate.cur} / ${gate.req} ${featMet ? '✓' : ''}`;
  dom.ascFeatFill.style.width = `${Math.min(100, (gate.cur / Math.max(1, gate.req)) * 100).toFixed(1)}%`;

  dom.btnAscend.disabled = !ready;
  dom.btnAscend.classList.toggle('can-buy', ready);
  if (performance.now() > runtime.ascConfirmUntil) {
    dom.btnAscend.textContent = ready
      ? `ASCEND (+${fmtNum(pending, 0)} Shards · +${panPts} Pantheon Pts)`
      : (!crMet && !featMet ? 'Complete Credits & Milestone Gate' : !crMet ? `Earn ${fmtNum(thresh)} Run ${meta.currencyShort}` : `Complete: ${gate.label}`);
  }

  if (dom.masteryChallengeBox) {
    if (state.ascensions >= 4) {
      const actCh = getActiveChallenge(state);
      const nextId = state.nextChallenge || 'none';
      const activeBadge = (state.ascensions >= 5 && actCh.id !== 'none')
        ? `<div class="challenge-active-pill">ACTIVE TRIAL: <strong>${actCh.name}</strong> · ${actCh.short}</div>`
        : '';
      const cards = MASTERY_CHALLENGES.map((ch) => {
        const picked = nextId === ch.id;
        const clears = state.completedChallenges?.[ch.id] || 0;
        const badge = ch.id !== 'none' && clears > 0 ? ` <span class="ch-clear-badge">✓×${clears}</span>` : '';
        return `<button class="challenge-btn${picked ? ' active' : ''}" data-select-challenge="${ch.id}" type="button">
          <div class="ch-head"><strong>${ch.name}${badge}</strong><span>${ch.short}</span></div>
          <div class="ch-desc">${ch.desc}</div>
        </button>`;
      }).join('');
      dom.masteryChallengeBox.style.display = 'block';
      dom.masteryChallengeBox.innerHTML = `${activeBadge}<div class="challenge-kicker">NEXT MASTERY ASCENSION TRIAL (OPTIONAL)</div><div class="challenge-grid">${cards}</div>`;
    } else {
      dom.masteryChallengeBox.style.display = 'none';
    }
  }

  dom.prestigeLadder.innerHTML = cfg.ladder.map((item) => {
    const done = state.ascensions >= item.tier;
    const isNext = state.ascensions + 1 === item.tier;
    return `<div class="ladder-row${done ? ' done' : isNext ? ' next' : ''}">
      <div><strong>P${item.roman}: ${item.title}</strong><div style="font-size:11px;color:#b8a68a;">${item.short}</div></div>
      <span style="font-family:var(--font-mono);font-size:11px;white-space:nowrap;">${done ? 'UNLOCKED ✓' : isNext ? 'NEXT' : 'LOCKED'}</span>
    </div>`;
  }).join('');

  dom.masteryRelicsSection.style.display = hasMastery() ? 'block' : 'none';
  if (hasMastery()) {
    dom.solarRelicsList.innerHTML = SOLAR_RELIC_DEFS.map((r) => {
      const owned = Boolean(state.solarRelics[r.id]);
      const canBuy = !owned && state.shards >= r.cost;
      return `<div class="upg-card${owned ? ' maxed' : canBuy ? ' affordable' : ''}">
        <div class="upg-meta">
          <div class="upg-head"><span class="upg-name">${r.name}</span><span class="upg-lvl">${owned ? 'OWNED' : 'MASTERY'}</span></div>
          <div class="upg-desc">${r.desc}</div>
        </div>
        <button class="buy-btn${canBuy ? ' can-buy' : ''}" data-buy-relic="${r.id}" type="button" ${canBuy ? '' : 'disabled'}>
          ${owned ? 'ACTIVE ✓' : `${r.cost} Shards`}
        </button></div>`;
    }).join('');
  }

  dom.astralList.innerHTML = ASTRAL_PERKS.filter((a) => !a.minMastery || hasMastery()).map((a) => {
    const lvl = state.astral[a.id] || 0, maxed = lvl >= a.max, cost = getAstralCost(a);
    const canBuy = !maxed && state.shards >= cost;
    return `<div class="upg-card${canBuy ? ' affordable' : ''}${maxed ? ' maxed' : ''}">
      <div class="upg-meta">
        <div class="upg-head"><span class="upg-name">${a.name}</span><span class="upg-lvl">Rk ${lvl}/${a.max}</span></div>
        <div class="upg-desc">${a.desc}</div>
      </div>
      <button class="buy-btn${canBuy ? ' can-buy' : ''}" data-buy-astral="${a.id}" type="button" ${canBuy ? '' : 'disabled'}>
        ${maxed ? 'MAXED' : `${cost} Shards`}
      </button></div>`;
  }).join('');
}

function renderPantheonTab() {
  dom.pantheonPtsVal.textContent = `${rootState.pantheon.points} Pantheon Pts`;

  dom.wondersList.innerHTML = ERA_ORDER.map((id) => {
    const w = ERA_WONDERS[id];
    const built = Boolean(rootState.wonders[id]);
    const ready = canBuildWonder(id);
    const ascNow = rootState.eras[id].ascensions || 0;
    const btnHtml = built
      ? `<button class="buy-btn" type="button" disabled>BUILT ✓</button>`
      : ready
        ? `<button class="buy-btn can-buy" data-build-wonder="${id}" type="button">BUILD!</button>`
        : `<button class="buy-btn" type="button" disabled>P${ascNow}/P4</button>`;
    return `<div class="wonder-card${built ? ' built' : ready ? ' ready' : ''}">
      <div style="flex-shrink:0;">${E.getWonderSVG(id)}</div>
      <div class="upg-meta">
        <div class="upg-head"><span class="upg-name">${w.name}</span><span class="upg-lvl">${ERA_META[id].name}</span></div>
        <div class="upg-desc">${w.buffText}</div>
      </div>
      ${btnHtml}
    </div>`;
  }).join('');

  const branches = [
    { id: 'solar',    label: 'SOLAR (EGYPT)' },
    { id: 'olympus',  label: 'OLYMPUS (GREECE)' },
    { id: 'imperial', label: 'IMPERIAL (ROME)' },
    { id: 'valhalla', label: 'VALHALLA (NORSE)' },
    { id: 'camelot',    label: 'CAMELOT (ENGLAND)' },
    { id: 'industrial', label: 'IRONWORKS (INDUSTRIAL)' },
    { id: 'victory',    label: 'VICTORY (WWII)' },
    { id: 'apollo',     label: 'APOLLO (SPACE AGE)' },
    { id: 'modern',     label: 'MODERN AGE (SILICON)' },
  ];
  const activeFilter = rootState.pantheonFilter || 'all';
  if (dom.pantheonFilterBar) {
    dom.pantheonFilterBar.querySelectorAll('[data-pfilter]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.pfilter === activeFilter);
    });
  }
  const shownBranches = activeFilter === 'all' ? branches : branches.filter((b) => b.id === activeFilter);
  dom.pantheonTree.innerHTML = shownBranches.map((b) => {
    const nodes = PANTHEON_NODES.filter((n) => n.branch === b.id);
    return `<div class="pantheon-col">
      <div class="pantheon-col-hdr ${b.id}">${b.label}</div>
      ${nodes.map((n) => {
        const owned = Boolean(rootState.pantheon.nodes[n.id]);
        const prereqOk = !n.req || Boolean(rootState.pantheon.nodes[n.req]);
        const canBuy = !owned && prereqOk && rootState.pantheon.points >= n.cost;
        const cls = owned ? 'owned' : canBuy ? 'available' : 'locked';
        return `<button class="p-node ${cls}" data-buy-pantheon="${n.id}" type="button" ${canBuy ? '' : 'disabled'}>
          <span class="p-node-name">${owned ? '★ ' : ''}${n.name}</span>
          <span class="p-node-desc">${n.desc}</span>
          <span class="p-node-cost">${owned ? 'ACTIVE ✓' : `${n.cost} Pts`}</span>
        </button>`;
      }).join('')}
    </div>`;
  }).join('');
}

async function buildWonder(id) {
  if (!canBuildWonder(id)) return;
  const w = ERA_WONDERS[id];
  const nextId = ERA_META[id].nextEra;
  sfx.unlock(); sfx.ascend(); triggerCabinetShake(); spawnCoinShower(60);
  rootState.wonders[id] = true;
  if (nextId) rootState.unlockedEras[nextId] = true;
  let bjCompNote = '';
  if (id === 'modern' && BJ) {
    rootState.blackjack.unlocked = true;
    const awarded = uiHooks.syncBlackjackMasteryChips(false);
    bjCompNote = awarded > 0 ? ` · +${fmtNum(awarded, 0)} VIP Blackjack Chips awarded!` : '';
  }

  rebuildLiveStripsAndMath();
  updateEraSwitcherUI();
  renderPrestigeTab();
  renderPantheonTab();
  renderLiveMathTab();
  updateHud();
  updateSpinDeckUI();
  updateTabNotificationDots();
  saveState();

  const isBjUnlock = id === 'modern' && BJ;
  await showCabinetOverlay({
    kicker: 'CIVILIZATION WONDER CONSTRUCTED!',
    title: w.name.toUpperCase(),
    amount: nextId ? `ERA ${ERA_META[nextId].roman}: ${ERA_META[nextId].name.toUpperCase()} UNLOCKED!` : (isBjUnlock ? 'X. GRAND VIP BLACKJACK UNLOCKED!' : 'TRANQUILITY LUNAR APEX ACHIEVED!'),
    sub: `${w.buffText}${bjCompNote}`,
    btnText: nextId ? `ADVANCE TO ${ERA_META[nextId].name.toUpperCase()}!` : (isBjUnlock ? 'ENTER VIP BLACKJACK!' : 'SALUTE MISSION COMMANDER!'),
    autoMs: 0, tierCls: 'tier-jackpot', forceShow: true,
  });
  if (nextId && runtime.phase === 'IDLE') switchEra(nextId);
  else if (isBjUnlock && runtime.phase === 'IDLE') uiHooks.enterBlackjack();
}

function buyPantheonNode(nodeId) {
  const n = PANTHEON_NODES.find((x) => x.id === nodeId);
  if (!n || rootState.pantheon.nodes[n.id]) return;
  if (n.req && !rootState.pantheon.nodes[n.req]) return;
  if (rootState.pantheon.points < n.cost) return;
  sfx.unlock(); sfx.ascend();
  rootState.pantheon.points -= n.cost;
  rootState.pantheon.nodes[n.id] = true;
  rebuildLiveStripsAndMath();
  applyProgressiveRevealUI();
  renderPantheonTab();
  const boughtNode = dom.pantheonTree.querySelector(`.p-node[data-buy-pantheon="${nodeId}"]`);
  if (boughtNode) {
    boughtNode.classList.add('just-bought');
    setTimeout(() => boughtNode.classList.remove('just-bought'), 390);
  }
  renderLiveMathTab();
  updateHud();
  updateSpinDeckUI();
  updateTabNotificationDots();
  saveState();
  showToast(`Pantheon Blessing: ${n.name}`, n.desc);
}

async function performAscension() {
  if (!isPrestigeReady()) return;
  const pending = getPendingShards();
  const panPts = getPendingPantheonPts();
  const now = performance.now();
  const busyNow = runtime.phase !== 'IDLE';
  if (now > runtime.ascConfirmUntil) {
    runtime.ascConfirmUntil = now + 5000;
    dom.btnAscend.textContent = busyNow
      ? `CLICK AGAIN TO SKIP BONUS & ASCEND (+${fmtNum(pending, 0)} SHARDS · +${panPts} PAN)`
      : `CLICK AGAIN (+${fmtNum(pending, 0)} SHARDS · +${panPts} PAN)`;
    return;
  }
  runtime.ascConfirmUntil = 0;
  if (runtime.phase !== 'IDLE') {
    abortActiveSpinOrBonus();
  }

  const cfg = eraCfg();
  const meta = eraMeta();
  const prevAsc = state.ascensions;
  const completedCh = (prevAsc >= 5 && state.activeChallenge && state.activeChallenge !== 'none')
    ? getMasteryChallenge(state.activeChallenge)
    : null;
  const unlockedFeature = cfg.ladder[state.ascensions] || null;
  sfx.unlock(); sfx.ascend(); triggerCabinetShake('heavy'); playCelebration('ascend', { era: eraId() });

  let challengeToast = null;
  if (completedCh) {
    if (!state.completedChallenges) state.completedChallenges = {};
    state.completedChallenges[completedCh.id] = (state.completedChallenges[completedCh.id] || 0) + 1;
    if (rootState.blackjack) {
      const bonusChips = Math.round(BJ.getMasteryLevelReward(Math.max(1, prevAsc - 3)) * (completedCh.chipMult - 1) * getVipBonuses().masteryChipMult);
      const bonusCrowns = completedCh.crownBonus || 0;
      rootState.blackjack.chips += bonusChips;
      rootState.blackjack.totalMasteryChipsEarned += bonusChips;
      rootState.blackjack.crownTokens = (rootState.blackjack.crownTokens || 0) + bonusCrowns;
      rootState.blackjack.totalCrownTokensEarned = (rootState.blackjack.totalCrownTokensEarned || 0) + bonusCrowns;
      challengeToast = `+${fmtNum(bonusChips, 0)} VIP Chips${bonusCrowns > 0 ? ` & +${bonusCrowns} 👑 Crown!` : '!'}`;
    }
  }

  state.shards += pending;
  state.totalShardsEarned += pending;
  rootState.pantheon.points += panPts;
  rootState.pantheon.totalPoints += panPts;
  state.ascensions++;
  state.activeChallenge = state.ascensions >= 5 ? (state.nextChallenge || 'none') : 'none';
  if (state.activeChallenge === 'bonusHunter') state.volatility = 'extreme';
  state.credits = 0;
  state.runCredits = 0;
  runtime.displayCredits = 0;
  cfg.upgrades.forEach((u) => { state.upg[u.id] = 0; });
  state.craft = { wilds: [], orbs: [], relics: [] };
  state.sanctumUnlocked = 0;
  state.activeSanctum = 0;
  state.fastBonusOn = false;
  state.progMults = { MINI: 0, MINOR: 0, MAJOR: 0, GRAND: 0, SUPER: 0 };
  state.runFeats = {
    hotStreaks3: 0, vaults: 0, sapphireFs: 0, doubleSanctums: 0, tripleSanctums: 0,
    cascades3: 0, freeSpins: 0, wheels: 0, labyrinths: 0, duels5x: 0, races: 0, clusters8: 0,
    mysteryHits: 0, jousts: 0, lairs: 0,
    gearWins: 0, railRaces: 0, vaultHeists: 0,
    radarHits: 0, convoys: 0, enigmas: 0,
    splitHits: 0, ascents: 0, descents: 0,
    nudgeWildHits: 0, elevators: 0, ipos: 0,
  };
  runtime.hotStreak = 0;
  runtime.bountyBuffUntil = 0;
  runtime.wasPrestigeReady = false;
  runtime.sessionPoints = [0];
  runtime.sessionLuck = { spins: 0, totalStake: 0, totalWin: 0, spinsSinceHold: 0, spinsSinceFs: 0, recentMults: [] };

  rebuildLiveStripsAndMath({ eraSwitch: true, immediate: true });
  applyEraLayoutAndTheme();
  applyProgressiveRevealUI();
  runtime.currentGrid = makeInitialGridForEra(eraId());
  renderStaticGrid(runtime.currentGrid, {}, eraHelpers().wildMult, getEffectiveStake(), { gearHideVal: eraId() === 'industrial' });
  checkTrophies();
  renderUpgrades();
  renderCraftTab();
  renderPrestigeTab();
  renderPantheonTab();
  renderLiveMathTab();
  updateVesselsUI();
  updateSpinDeckUI();
  updateHud();
  updateTabNotificationDots();
  resetBaseModeHeader();
  centerActiveEraTab(true);
  if (state.ascensions >= 5 && rootState.blackjack?.unlocked) {
    uiHooks.syncBlackjackMasteryChips(true);
  }
  if (challengeToast && completedCh) {
    showToast(`TRIAL CLEARED: ${completedCh.name}!`, challengeToast);
  }
  saveState();

  if (unlockedFeature) {
    await showCabinetOverlay({
      kicker: `${meta.name.toUpperCase()} PRESTIGE ${unlockedFeature.roman} · +${panPts} PANTHEON PTS`,
      title: unlockedFeature.title.toUpperCase(),
      amount: state.ascensions >= 5 ? `2.45× STAKE · 1.38× MASTERY PAYS!` : `1.85× BASE STAKE BOOST!`,
      sub: unlockedFeature.desc,
      btnText: 'BEGIN NEW RUN', autoMs: 0, tierCls: 'tier-reveal', forceShow: true,
    });
  } else {
    showToast(`MASTERY ${state.ascensions - 4} COMPLETE!`, `+${fmtNum(pending, 0)} ${meta.shardName}, +${panPts} Pantheon Pts & 2.45× Stake!`);
  }
}

function renderLiveMathTab() {
  if (!LIVE_MATH) return;
  const cfg = eraCfg();
  const meta = eraMeta();
  const stake = getEffectiveStake();
  const evPerSpin = stake * LIVE_MATH.rawRtp;

  dom.mLiveRtp.textContent = `${(LIVE_MATH.rawRtp * 100).toFixed(2)}%`;
  dom.mEvSpin.textContent = `${fmtNum(evPerSpin)} ${meta.currencyShort}`;
  dom.mHrOdds.textContent = hasP1() ? (Number.isFinite(LIVE_MATH.hrOneIn) ? `1 in ${LIVE_MATH.hrOneIn.toFixed(1)}` : '—') : 'Prestige I';
  dom.mFsOdds.textContent = hasP2() ? (Number.isFinite(LIVE_MATH.fsOneIn) ? `1 in ${LIVE_MATH.fsOneIn.toFixed(1)}` : '—') : 'Prestige II';

  dom.mStripBody.innerHTML = LIVE_BASE_STRIPS.map((st, idx) => {
    const cnt = (s) => st.filter((x) => x === s).length;
    const orbCell = hasP1() ? cnt(cfg.orbSym) : '—';
    const scCell = hasP2() ? st.filter((x) => cfg.isScatter(x)).length : '—';
    const gwCell = hasMastery() ? cnt(cfg.gWildSym) : '—';
    return `<tr>
      <td>Reel ${idx + 1}</td>
      <td class="num">${st.length}</td>
      <td class="num">${cnt(cfg.topSym)}</td>
      <td class="num" style="color:#ffe484;">${cnt(cfg.wildSym)}</td>
      <td class="num" style="color:#fff4a8;">${gwCell}</td>
      <td class="num" style="color:#ffb838;">${orbCell}</td>
      <td class="num" style="color:#78c0ff;">${scCell}</td>
      <td class="num" style="color:#9e8d73;">${cnt('BLANK')}</td>
    </tr>`;
  }).join('');
  renderSessionLuckMeter();
}

function renderMultiplierBreakdown() {
  if (!dom.multBreakdownList) return;
  const bd = getMultiplierBreakdown();
  const rows = bd.items.length
    ? bd.items.map((it) => `<div class="mbp-row${it.active ? ' live' : ''}"><span>${it.label}</span><span>${it.val.toFixed(2)}×</span></div>`).join('')
    : '<div class="mbp-row"><span>Base Stake</span><span>1.00×</span></div>';
  dom.multBreakdownList.innerHTML = `${rows}<div class="mbp-row total"><span>TOTAL ACTIVE</span><span>${fmtNum(bd.total, 2)}×</span></div>`;
}

function renderSessionLuckMeter() {
  const luck = runtime.sessionLuck || { spins: 0, totalStake: 0, totalWin: 0, spinsSinceHold: 0, spinsSinceFs: 0, recentMults: [] };
  const theory = LIVE_MATH ? LIVE_MATH.rawRtp * 100 : 0;
  const actual = luck.spins > 0 && luck.totalStake > 0 ? (luck.totalWin / luck.totalStake) * 100 : null;
  const delta = actual !== null ? actual - theory : 0;
  if (dom.luckActualRtp) setText(dom.luckActualRtp, actual !== null ? `${actual.toFixed(1)}%` : '—');
  if (dom.luckExpectedRtp) setText(dom.luckExpectedRtp, `${theory.toFixed(1)}%`);
  if (dom.luckDeltaBadge) {
    if (actual === null || luck.spins < 3) {
      dom.luckDeltaBadge.className = 'luck-delta-badge';
      setText(dom.luckDeltaBadge, `Warming up (${luck.spins}/3)`);
    } else if (delta >= 2) {
      dom.luckDeltaBadge.className = 'luck-delta-badge hot';
      setText(dom.luckDeltaBadge, `🔥 HOT +${delta.toFixed(1)}%`);
    } else if (delta <= -2) {
      dom.luckDeltaBadge.className = 'luck-delta-badge cold';
      setText(dom.luckDeltaBadge, `❄ COLD ${delta.toFixed(1)}%`);
    } else {
      dom.luckDeltaBadge.className = 'luck-delta-badge';
      setText(dom.luckDeltaBadge, `ON THEORY (${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%)`);
    }
  }
  if (dom.luckSinceHold) setText(dom.luckSinceHold, `${luck.spinsSinceHold} sp`);
  if (dom.luckSinceFs) setText(dom.luckSinceFs, `${luck.spinsSinceFs} sp`);
  if (dom.railLuckVal) setText(dom.railLuckVal, actual !== null && luck.spins >= 3 ? `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%` : '—');
  if (dom.railDroughtVal) setText(dom.railDroughtVal, `${Math.max(luck.spinsSinceHold, luck.spinsSinceFs)} sp`);

  if (dom.luckSparkSvg) {
    const arr = luck.recentMults || [];
    if (!arr.length) {
      dom.luckSparkSvg.innerHTML = '<text x="160" y="32" text-anchor="middle" fill="#6b7280" font-size="10" font-family="monospace">Spin reels to populate luck distribution</text>';
    } else {
      const W = 320, H = 56;
      const bw = Math.max(3, (W - 8) / Math.max(arr.length, 20));
      const maxM = Math.max(3, ...arr);
      dom.luckSparkSvg.innerHTML = arr.map((m, i) => {
        const h = Math.max(2, (Math.min(m, maxM) / maxM) * (H - 8));
        const x = 4 + i * bw;
        const color = m >= 5 ? '#fde047' : m >= 1 ? '#4ade80' : m > 0 ? '#60a5fa' : 'rgba(255,255,255,0.12)';
        return `<rect x="${x.toFixed(1)}" y="${(H - 4 - h).toFixed(1)}" width="${(bw - 1).toFixed(1)}" height="${h.toFixed(1)}" rx="1" fill="${color}"/>`;
      }).join('');
    }
  }
}

function openEraRulesModal() {
  if (!dom.eraRulesModal || !dom.eraRulesTitle || !dom.eraRulesBody) return;
  const meta = eraMeta();
  const cfg = eraCfg();
  const ladder = cfg.prestigeLadder || [];
  const pays = cfg.paytable || cfg.pays || {};
  const payRows = Object.entries(pays).slice(0, 12).map(([sym, arr]) => {
    const nums = Array.isArray(arr)
      ? arr.filter((v) => typeof v === 'number')
      : (arr && typeof arr === 'object'
        ? Object.values(arr).filter((v) => typeof v === 'number')
        : (typeof arr === 'number' ? [arr] : []));
    if (!nums.length) return '';
    const top = Math.max(...nums);
    const label = cfg.symNames?.[sym] || sym;
    return `<div class="er-sym-item"><span>${label}</span><strong style="color:#fde047;">${top.toFixed(2)}×</strong></div>`;
  }).filter(Boolean).join('');
  dom.eraRulesTitle.textContent = `${meta.roman}. ${meta.name} (${meta.cols}×${meta.rows})`;
  dom.eraRulesBody.innerHTML = `
    <div class="er-box">
      <h4>Core Mechanic · ${meta.waysLabel}</h4>
      <div>${eraVolModes().medium?.desc || 'Authentic Web Crypto CSPRNG ways evaluation with zero-cost incremental spins.'}</div>
    </div>
    ${payRows ? `<div class="er-box"><h4>Top Symbol Multipliers (Full-Reel Match)</h4><div class="er-sym-grid">${payRows}</div></div>` : ''}
    <div class="er-box">
      <h4>Bonus &amp; Mastery Unlocks</h4>
      ${ladder.map((l) => `<div style="margin-bottom:4px;"><strong style="color:#7dd3fc;">P${l.tier} — ${l.title}:</strong> ${l.short || l.desc}</div>`).join('')}
    </div>
    <div class="er-box">
      <h4>Special Volatility Rules</h4>
      <div><strong>Medium:</strong> Balanced ways &amp; Hot Streaks. · <strong>High:</strong> Blanks replace lows, bigger top hits. · <strong>Extreme (P1+):</strong> Bonus symbols only in Base, ~2× bonus odds &amp; <strong>2.2× Bonus Payouts</strong>!</div>
    </div>`;
  dom.eraRulesModal.classList.add('open');
}

function runLive25kVerifier() {
  if (runtime.mcRunning) return;
  runtime.mcRunning = true;
  dom.btnRunVerify.disabled = true;
  dom.mcVerifyOut.style.display = 'block';
  const id = eraId();
  const meta = eraMeta();
  dom.mcVerifyOut.textContent = `Running 25,000 unbiased Web Crypto CSPRNG spins on live ${meta.name} strips...`;

  const TOTAL = 25000, CHUNK = 2500;
  const stripsB = LIVE_BASE_STRIPS, stripsF = LIVE_FS_STRIPS;

  if (id !== 'egypt') {
    const hSnap = eraHelpers();
    let done = 0, sumRet = 0, hrHits = 0, fsHits = 0, spHits = 0;
    let lastChi2 = 0, lastDf = stripsB[0].length - 1;
    function stepEra() {
      const chunkN = Math.min(CHUNK, TOTAL - done);
      const res = E.runEraSample(id, state, stripsB, stripsF, getMeta(), chunkN, hSnap);
      done += chunkN;
      sumRet += res.rawRtp * chunkN;
      hrHits += res.hrHits; fsHits += res.fsHits; spHits += res.spHits;
      lastChi2 = res.chi2; lastDf = res.df;
      dom.mcVerifyStatus.textContent = `${done.toLocaleString()} / ${TOTAL.toLocaleString()}`;
      if (done < TOTAL) { setTimeout(stepEra, 0); return; }

      const simRtp = (sumRet / TOTAL) * 100;
      const zChi = (lastChi2 - lastDf) / Math.sqrt(2 * lastDf);
      const chiPass = Math.abs(zChi) < 3.2;
      dom.mcVerifyStatus.textContent = 'Verified ✓';
      dom.mcVerifyOut.innerHTML =
        `<div><strong>${meta.name} Simulated RTP (25k):</strong> <span style="color:#52e3a4;">${simRtp.toFixed(2)}%</span></div>` +
        `<div><strong>Simulated EV / Spin:</strong> ${fmtNum(getEffectiveStake() * (sumRet / TOTAL))} ${meta.currencyShort}</div>` +
        (hasP1() ? `<div><strong>Hold Bonuses:</strong> ${hrHits} (1 in ${(TOTAL / Math.max(1, hrHits)).toFixed(1)})${hasP2() ? ` · <strong>Free Spins:</strong> ${fsHits} (1 in ${(TOTAL / Math.max(1, fsHits)).toFixed(1)})` : ''}${hasP3() ? ` · <strong>Specials:</strong> ${spHits}` : ''}</div>` : '') +
        `<div><strong>Reel 1 CSPRNG χ² (df=${lastDf}):</strong> ${lastChi2.toFixed(1)} — <span style="color:${chiPass ? '#52e3a4' : '#ffb838'};">${chiPass ? 'UNIFORM PASS' : 'BORDERLINE'}</span></div>`;
      runtime.mcRunning = false;
      dom.btnRunVerify.disabled = false;
    }
    setTimeout(stepEra, 0);
    return;
  }

  // Egypt exact vs 25k CSPRNG verifier
  const h = eraHelpers();
  const pPop = h.effectivePopPermille || h.basePopPermille;
  const progPerSpin = h.hasSunVault
    ? Object.values(JACKPOTS).filter((j) => !j.masteryOnly || h.hasMastery).reduce((a, j) => a + j.contrib, 0) * h.jackpotMult
    : 0;
  const bits = [];
  if (h.hasSapphire) bits.push(BIT_B);
  if (h.hasEmerald) bits.push(BIT_G);
  if (h.hasRuby) bits.push(BIT_R);

  const r1Len = stripsB[0].length, r1Hist = new Int32Array(r1Len);
  let done = 0, totalRet = 0, fsHits = 0, hrHits = 0;

  const simHold = (n0) => E.simEraHoldFast('egypt', 5, 3, JACKPOTS, n0, h, 1, null).total;

  const simFs = (sp0, m0) => {
    let mask = m0, left = sp0 + ((mask & BIT_G) ? h.greenSpins : 0) + (h.pb?.extraFsSpins || 0) + (h.extremeExtraFs || 0), ret = 0, guard = 0;
    while (left > 0 && guard < 250) {
      left--; guard++;
      const g = buildGrid(stripsF, sampleStops(stripsF));
      applyFeatureTransformsToGrid(g, mask, 0, h);
      const ev = evaluateWaysGrid(g, h.wildMult, ((mask & BIT_B) ? h.blueMult : 1) * h.fsWaysBonusMult, 1, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, h.extremeBonusMult);
      ret += ev.totalWin;
      if (h.hasSunVault && ev.orbCount >= 6) ret += simHold(ev.orbCount);
      let nm = 0;
      for (const bit of bits) if ((ev.scMask & bit) && !(mask & bit) && (ev.scCount >= 3 || csprngInt(1000) < h.fsUpgPermille)) nm |= bit;
      if (ev.scCount >= 3) { mask |= nm; left += SCATTER_FS_RETRIG[Math.min(5, ev.scCount)] + ((nm & BIT_G) ? h.greenSpins : 0); }
      else if (nm) { mask |= nm; for (const bit of bits) if (nm & bit) left += (bit === BIT_G) ? h.greenSpins : MID_POP_EXTRA_SPINS; }
    }
    return ret;
  };

  function step() {
    const end = Math.min(TOTAL, done + CHUNK);
    for (; done < end; done++) {
      const st = sampleStops(stripsB);
      r1Hist[st[0]]++;
      const g = buildGrid(stripsB, st);
      const ev = evaluateWaysGrid(g, h.wildMult, h.baseEraMult, 1, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, h.extremeBonusMult);
      let ret = ev.totalWin + progPerSpin;
      if (h.hasSunVault && ev.orbCount >= 6) { hrHits++; ret += simHold(ev.orbCount); }
      if (h.hasSapphire) {
        let pop = 0;
        if (ev.scCount >= 3) pop = ev.scMask;
        else if (ev.scMask) for (const bit of bits) if ((ev.scMask & bit) && csprngInt(1000) < pPop) pop |= bit;
        if (pop) {
          pop = applyAstralTripleChain(pop);
          fsHits++;
          ret += simFs(ev.scCount >= 3 ? SCATTER_FS_INIT[Math.min(5, ev.scCount)] : POP_INIT_FS, pop);
        }
      }
      totalRet += ret;
    }
    dom.mcVerifyStatus.textContent = `${done.toLocaleString()} / ${TOTAL.toLocaleString()}`;
    if (done < TOTAL) { setTimeout(step, 0); return; }

    const exp = TOTAL / r1Len;
    let chi2 = 0;
    for (let i = 0; i < r1Len; i++) { const d = r1Hist[i] - exp; chi2 += (d * d) / exp; }
    const simRtp = (totalRet / TOTAL) * 100;
    const thRtp = LIVE_MATH.rawRtp * 100;
    const zChi = (chi2 - (r1Len - 1)) / Math.sqrt(2 * (r1Len - 1));
    const chiPass = Math.abs(zChi) < 3.1;
    dom.mcVerifyStatus.textContent = 'Verified ✓';
    dom.mcVerifyOut.innerHTML =
      `<div><strong>Simulated Live RTP:</strong> <span style="color:#52e3a4;">${simRtp.toFixed(2)}%</span> (Exact Math: ${thRtp.toFixed(2)}%)</div>` +
      `<div><strong>Simulated EV / Spin:</strong> ${fmtNum(getEffectiveStake() * (totalRet / TOTAL))} cr</div>` +
      (h.hasSunVault ? `<div><strong>Sun Vaults:</strong> ${hrHits} (1 in ${(TOTAL / Math.max(1, hrHits)).toFixed(1)})${h.hasSapphire ? ` · <strong>Free Spins:</strong> ${fsHits} (1 in ${(TOTAL / Math.max(1, fsHits)).toFixed(1)})` : ''}</div>` : '') +
      `<div><strong>Reel 1 CSPRNG χ² (df=${r1Len - 1}):</strong> ${chi2.toFixed(1)} — <span style="color:${chiPass ? '#52e3a4' : '#ffb838'};">${chiPass ? 'UNIFORM PASS' : 'BORDERLINE'}</span></div>`;
    runtime.mcRunning = false;
    dom.btnRunVerify.disabled = false;
  }
  setTimeout(step, 0);
}

function renderTrophies() {
  const masteredCnt = getMasteredEraCount();
  if (dom.eraMasterySummary) {
    const masteryRanks = getTotalMasteryRanks();
    const totalPayBonusPct = Math.round((getEraMasteryBonusMult() - 1) * 100);
    dom.eraMasterySummary.innerHTML = `Eras Mastered (P4+): <strong style="color:#ffe484;">${masteredCnt} / ${ERA_ORDER.length}</strong> · Mastery Ranks: <strong style="color:#fcd34d;">+${masteryRanks}</strong> · Permanent Perk: <strong style="color:#52e3a4;">+${totalPayBonusPct}% All-Era Pays &amp; +${masteredCnt * 4}% Speed</strong>`;
  }
  if (dom.cabinetSkinsGrid) {
    dom.cabinetSkinsGrid.innerHTML = CABINET_SKINS.map((sk) => {
      const unl = isCabinetSkinUnlocked(sk);
      const eq = (rootState.cabinetSkin || 'default') === sk.id;
      return `<button class="skin-card${eq ? ' equipped' : ''}${!unl ? ' locked' : ''}" data-equip-skin="${sk.id}" type="button" ${unl ? '' : 'disabled'}>
        <span class="skin-name">${eq ? '✓ ' : (unl ? '◆ ' : '🔒 ')}${sk.name}</span>
        <span class="skin-req">${eq ? 'EQUIPPED' : (unl ? 'Click to Equip' : sk.reqText)}</span>
      </button>`;
    }).join('');
  }
  const cnt = getTrophyCount();
  dom.trophyCount.textContent = `${cnt} / ${TROPHY_DEFS.length}`;
  dom.trophySubBadge.textContent = String(cnt);
  dom.trophyBonusVal.textContent = `+${cnt * 4}%`;
  dom.trophyGrid.innerHTML = TROPHY_DEFS.map((t) => {
    const u = Boolean(rootState.trophies[t.id]);
    return `<div class="trophy-card${u ? ' unlocked' : ''}"><div class="trophy-name">${u ? '★ ' : '○ '}${t.name}</div><div class="trophy-desc">${t.desc}</div></div>`;
  }).join('');
}

let lastSessionChartSvg = '';
let lastBigHitsHtml = '';
let lastHofHtml = '';

function renderSessionChartAndHistory() {
  if (dom.sessionChartSvg) {
    const pts = runtime.sessionPoints.length >= 2 ? runtime.sessionPoints : [state.runCredits, state.runCredits];
    const W = 320, H = 68, padX = 6, padY = 8;
    const minV = Math.min(...pts);
    const maxV = Math.max(...pts);
    const span = Math.max(1, maxV - minV);
    const coords = pts.map((v, i) => {
      const x = padX + (i / Math.max(1, pts.length - 1)) * (W - padX * 2);
      const y = H - padY - ((v - minV) / span) * (H - padY * 2);
      return [x, y];
    });
    const lineD = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
    const areaD = `${lineD} L ${coords[coords.length - 1][0].toFixed(1)} ${H - padY} L ${coords[0][0].toFixed(1)} ${H - padY} Z`;
    const last = coords[coords.length - 1];
    const chartSvg = `
      <defs><linearGradient id="sessAreaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#52e3a4" stop-opacity="0.38"/><stop offset="100%" stop-color="#52e3a4" stop-opacity="0.02"/></linearGradient></defs>
      <path d="${areaD}" fill="url(#sessAreaGrad)"/>
      <path d="${lineD}" fill="none" stroke="#52e3a4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3.4" fill="#ffe484" stroke="#111" stroke-width="1"/>`;
    if (chartSvg !== lastSessionChartSvg) {
      lastSessionChartSvg = chartSvg;
      dom.sessionChartSvg.innerHTML = chartSvg;
    }
    const rollingCps = runtime.recentEarnings.reduce((a, x) => a + x.amt, 0) / 15;
    if (dom.sessionRateSub) setText(dom.sessionRateSub, `+${fmtNum(rollingCps)}/s ${eraMeta().currencyShort}`);
  }

  if (dom.bigHitsList) {
    const hits = rootState.bigHits || [];
    const hitsHtml = !hits.length
      ? `<div style="font-size:11px;color:#9d8c70;padding:8px 10px;border:1px dashed var(--border-stone);border-radius:8px;text-align:center;">Land a Big Win (5%+ Prestige Goal) or complete any Bonus Round to populate your Hall of Hits!</div>`
      : hits.map((h, i) => {
        const cls = h.kind === 'jackpot' ? 'hit-jackpot' : h.kind === 'bonus' ? 'hit-bonus' : '';
        return `<div class="big-hit-row ${cls}">
          <div class="big-hit-left">
            <span class="big-hit-era">${h.eraName || (ERA_META[h.era]?.roman || 'I')}</span>
            <span class="big-hit-title">${h.title}</span>
          </div>
          <div class="big-hit-right">
            <span class="big-hit-amt">+${fmtNum(h.amount)} ${h.short || 'cr'}</span>
            <span class="big-hit-pct">${(h.pct || 0).toFixed(1)}%</span>
            <button class="hof-card-btn" type="button" data-slot-card="${i}" title="Save Trophy Card PNG">📷</button>
          </div>
        </div>`;
      }).join('');
    if (hitsHtml !== lastBigHitsHtml) {
      lastBigHitsHtml = hitsHtml;
      dom.bigHitsList.innerHTML = hitsHtml;
    }
  }
}

function renderStats() {
  setText(dom.stLifetime, fmtNum(state.lifetimeCredits));
  setText(dom.stRun, fmtNum(state.runCredits));
  setText(dom.stSpins, fmtNum(state.stats.spins, 0));
  setText(dom.stStreak, String(state.stats.bestStreak));
  setText(dom.stBigWins, String(state.stats.bigWins || 0));
  setText(dom.stPops, fmtNum(state.stats.vesselPops, 0));
  setText(dom.stVaults, `${state.stats.vaults} / ${state.stats.grands}`);
  setText(dom.stBounties, String(state.stats.bounties || 0));
  setText(dom.stBiggest, fmtNum(state.stats.biggestWin));
  setText(dom.stAsc, state.ascensions >= 5 ? `P4 / M${state.ascensions - 4}` : String(state.ascensions));
  if (dom.hallOfFameList) {
    const hofHtml = ERA_ORDER.map((id) => {
      const er = rootState.eras[id];
      const m = ERA_META[id];
      const unl = Boolean(rootState.unlockedEras[id]);
      const built = Boolean(rootState.wonders[id]);
      const big = er?.stats?.biggestWin || 0;
      return `<div class="big-hit-row${built ? ' hit-jackpot' : ''}">
        <span class="big-hit-era">${m.roman}</span>
        <span class="big-hit-title">${m.name} ${built ? '★' : (unl ? `· P${er.ascensions || 0}` : '🔒')}</span>
        <span class="big-hit-amt">${big > 0 ? `${fmtNum(big)} ${m.currencyShort}` : '—'}</span>
      </div>`;
    }).join('');
    if (hofHtml !== lastHofHtml) {
      lastHofHtml = hofHtml;
      dom.hallOfFameList.innerHTML = hofHtml;
    }
  }
  renderSessionChartAndHistory();
  renderDesktopTelemetryRail();
}

function applyHapticsUI() {
  if (!dom.btnHaptics) return;
  const on = rootState.hapticsOn !== false;
  setText(dom.btnHaptics, on ? 'Haptics: On' : 'Haptics: Off');
  dom.btnHaptics.classList.toggle('active', on);
}

let lastRailErasHtml = '';
let lastRailHitsHtml = '';
function renderDesktopTelemetryRail() {
  if (!dom.desktopTelemetryRail || typeof window === 'undefined') return;
  const mode = rootState.widescreenMode || 'auto';
  if (mode === 'classic') return;
  if (mode === 'auto' && window.innerWidth < 1440) return;
  if (mode === 'wide' && window.innerWidth < 1240) return;
  if (rootState.inBlackjack) return;

  const id = eraId();
  const meta = eraMeta();
  const vol = activeVolatility();
  const volLbl = vol === 'extreme' ? 'Extreme Vol' : vol === 'high' ? 'High Vol' : 'Medium Vol';
  const ascLbl = state.ascensions >= 5 ? `M${state.ascensions - 4}` : `P${state.ascensions}`;
  setText(dom.railEraName, meta.name);
  setText(dom.railEraMeta, `${meta.cols}×${meta.rows} · ${volLbl} · ${ascLbl}`);

  const rtp = LIVE_MATH ? LIVE_MATH.rawRtp : 0.3835;
  const stake = getEffectiveStake();
  setText(dom.railRtpVal, `${(rtp * 100).toFixed(1)}%`);
  setText(dom.railEvVal, `${fmtNum(rtp * stake)} ${meta.currencyShort}`);

  const thresh = getEraThreshold();
  const gate = getEraMilestone();
  const crPct = Math.min(1, state.runCredits / Math.max(1, thresh));
  const ftPct = Math.min(1, (gate.cur || 0) / Math.max(1, gate.req || 1));
  const combPct = Math.round(((crPct * 0.7) + (ftPct * 0.3)) * 100);
  const ready = isPrestigeReady();
  const nextLad = eraCfg().ladder[state.ascensions] || null;
  setText(dom.railPrestigeLabel, ready ? 'READY TO ASCEND' : (nextLad ? `Next: P${nextLad.roman}` : `Next: Mastery ${state.ascensions - 3}`));
  setText(dom.railPrestigePct, `${combPct}%`);
  if (dom.railPrestigeFill) dom.railPrestigeFill.style.width = `${combPct}%`;
  if (dom.btnRailJumpPrestige) {
    dom.btnRailJumpPrestige.classList.toggle('active', ready);
    setText(dom.btnRailJumpPrestige, ready ? 'Ascend Now →' : 'Open Prestige Gate →');
  }

  const bDef = getActiveBountyDef();
  const bDone = state.bounty.prog >= bDef.goal;
  const bReward = getBountyCreditReward(bDef);
  setText(dom.railBountyText, bDef.text);
  setText(dom.railBountyProg, `${state.bounty.prog}/${bDef.goal} · +${fmtNum(bReward, 0)} ${meta.currencyShort}`);
  if (dom.railBountyFill) dom.railBountyFill.style.width = `${Math.min(100, (state.bounty.prog / Math.max(1, bDef.goal)) * 100).toFixed(1)}%`;
  if (dom.btnRailClaimBounty) dom.btnRailClaimBounty.style.display = bDone ? 'inline-flex' : 'none';

  if (dom.railErasFeed) {
    const html = ERA_ORDER.map((eid) => {
      const unl = Boolean(rootState.unlockedEras[eid]);
      const em = ERA_META[eid];
      const erSt = rootState.eras[eid];
      const erReady = unl && ((erSt.runCredits >= getEraThreshold(eid, erSt.ascensions) && getEraMilestone(eid, erSt.ascensions, erSt.runFeats).cur >= getEraMilestone(eid, erSt.ascensions, erSt.runFeats).req) || canBuildWonder(eid));
      const short = eid === 'egypt' ? 'I. Egypt' : eid === 'greece' ? 'II. Greece' : eid === 'rome' ? 'III. Rome' : eid === 'norse' ? 'IV. Norse' : eid === 'camelot' ? 'V. England' : eid === 'industrial' ? 'VI. Industrial' : eid === 'wwii' ? 'VII. WWII' : eid === 'apollo' ? 'VIII. Space' : 'IX. Modern';
      if (!unl) return `<div class="rail-era-row locked"><span>${short}</span><span>🔒</span></div>`;
      const active = eid === id;
      const rateStr = active ? 'Active' : `+${fmtNum(getPassiveRateForEra(eid), 1)}/s`;
      return `<button class="rail-era-row${active ? ' active' : ''}${erReady ? ' ready' : ''}" data-rail-era="${eid}" type="button"><span>${short}</span><span>${erReady ? 'READY' : rateStr}</span></button>`;
    }).join('');
    if (html !== lastRailErasHtml) {
      lastRailErasHtml = html;
      dom.railErasFeed.innerHTML = html;
    }
  }

  if (dom.railRecentHits) {
    const hits = Array.isArray(rootState.bigHits) ? rootState.bigHits.slice(0, 5) : [];
    const html = hits.length
      ? hits.map((h) => {
        const cls = h.kind === 'jackpot' ? 'jackpot' : h.kind === 'bonus' ? 'mega' : 'big';
        return `<div class="rail-hit-row tier-${cls}"><span class="rail-hit-lbl">${h.title || h.label || 'Big Win'}</span><strong>+${fmtNum(h.amount || 0)}</strong></div>`;
      }).join('')
      : '<div class="rail-empty">No big hits yet this session.</div>';
    if (html !== lastRailHitsHtml) {
      lastRailHitsHtml = html;
      dom.railRecentHits.innerHTML = html;
    }
  }
  renderSessionLuckMeter();
}

function checkOfflineProgress() {
  const awaySec = Math.floor((Date.now() - (rootState.lastSavedAt || Date.now())) / 1000);
  if (awaySec < 45) return;
  const cappedSec = Math.min(awaySec, 8 * 3600);
  let offlineVipChips = 0;
  if (rootState.blackjack?.unlocked) {
    const pChips = getVipBonuses().passiveChipsPerSec;
    if (pChips > 0) {
      offlineVipChips = Math.floor(cappedSec * pChips);
      if (offlineVipChips > 0) {
        rootState.blackjack.chips += offlineVipChips;
        rootState.blackjack.totalResortChipsEarned = (rootState.blackjack.totalResortChipsEarned || 0) + offlineVipChips;
      }
    }
  }
  const interval = getAutoIntervalMs();
  if (!interval || !state.autoPlayOn) {
    if (offlineVipChips > 0) {
      showToast('VIP Resort Comps Collected!', `+${fmtNum(offlineVipChips, 0)} Blackjack Chips earned while away!`);
      saveState();
    }
    return;
  }
  const spins = Math.floor((cappedSec * 1000) / Math.max(1000, interval));
  const earned = spins * getStakeBase() * getGlobalPermMult() * LIVE_MATH.rawRtp * 0.65;
  if (earned < 1) {
    if (offlineVipChips > 0) {
      showToast('VIP Resort Comps Collected!', `+${fmtNum(offlineVipChips, 0)} Blackjack Chips earned while away!`);
      saveState();
    }
    return;
  }
  runtime.pendingOfflineCredits = earned;
  const mins = Math.floor(cappedSec / 60), hrs = Math.floor(mins / 60);
  dom.offTime.textContent = hrs > 0 ? `Away for ${hrs}h ${mins % 60}m` : `Away for ${mins}m ${cappedSec % 60}s`;
  dom.offEarned.textContent = `+${fmtNum(earned)} ${eraMeta().currencyShort}`;
  const vipTail = offlineVipChips > 0 ? ` Plus +${fmtNum(offlineVipChips, 0)} VIP Resort Chips!` : '';
  dom.offDetail.textContent = `${fmtNum(spins, 0)} natural-pace Auto-Play spins resolved at ${(LIVE_MATH.rawRtp * 100).toFixed(1)}% Live Strip RTP.${vipTail}`;
  dom.offlineModal.classList.add('open');
}


function renderSaveSlots() {
  if (!dom.saveSlotsList) return;
  dom.saveSlotsList.innerHTML = [0, 1, 2].map((i) => {
    const m = getSaveSlotMeta(i);
    if (m.empty) {
      return `<div class="save-slot-row empty">
        <div class="ss-info"><strong>Slot ${i + 1}</strong><span>Empty</span></div>
        <div class="ss-btns">
          <button class="pill-btn" data-save-slot-save="${i}" type="button" style="padding:3px 9px;font-size:11px;">Save</button>
          <button class="pill-btn" data-save-slot-load="${i}" type="button" style="padding:3px 9px;font-size:11px;" disabled>Load</button>
        </div>
      </div>`;
    }
    const eraLbl = ERA_META[m.activeEra]?.name || m.activeEra;
    const stamp = m.savedAt ? new Date(m.savedAt).toLocaleDateString() : '';
    return `<div class="save-slot-row">
      <div class="ss-info"><strong>Slot ${i + 1} · ${eraLbl} P${m.ascensions}</strong><span>${m.totalTrophies} Trophies · ${fmtNum(m.chips, 0)} Chips ${stamp ? `· ${stamp}` : ''}</span></div>
      <div class="ss-btns">
        <button class="pill-btn" data-save-slot-save="${i}" type="button" style="padding:3px 8px;font-size:11px;">Save</button>
        <button class="pill-btn active" data-save-slot-load="${i}" type="button" style="padding:3px 8px;font-size:11px;">Load</button>
        <button class="pill-btn" data-save-slot-clear="${i}" type="button" style="padding:3px 7px;font-size:11px;" title="Clear Slot ${i + 1}">✕</button>
      </div>
    </div>`;
  }).join('');
}

export {
  activatePatronBlessing,
  applyEraLayoutAndTheme,
  applyHapticsUI,
  applyProgressiveRevealUI,
  applyVolatilityNow,
  buildWonder,
  buyAllAffordableUpgrades,
  buyPantheonNode,
  buyUpgrade,
  centerActiveEraTab,
  checkOfflineProgress,
  closeEraPicker,
  openEraRulesModal,
  patchPantheonTabInPlace,
  patchPrestigeTabInPlace,
  patchUpgradeCardsInPlace,
  performAscension,
  refreshShopAffordability,
  renderCraftTab,
  renderDesktopTelemetryRail,
  renderLiveMathTab,
  renderMultiplierBreakdown,
  renderPantheonTab,
  renderPatronBar,
  renderPrestigeTab,
  renderSaveSlots,
  renderSessionChartAndHistory,
  renderSessionLuckMeter,
  renderStats,
  renderTrophies,
  renderUpgrades,
  runLive25kVerifier,
  selectPatronGod,
  setVolatility,
  switchEra,
  updateBuyAllAffordableBtn,
  updateEraSwitcherUI,
  updateHud,
  updatePatronBarUI,
  updateSpeedDialsUI,
  updateSpinDeckUI,
  updateTabNotificationDots,
  updateVesselsUI,
};
