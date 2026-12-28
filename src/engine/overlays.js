import { sfx, triggerHaptic } from '../core/audio.js';
import { $, dom, runtime, setText } from '../core/dom.js';
import { activeVolatility, eraCfg, eraHelpers, eraId, eraMeta, eraVolModes, getActiveSpinSpeed, getBonusSpeed, getMultiplierBreakdown, getPrestigeWinPct, hasMastery, scaleBonusMs } from '../core/economy.js';
import { uiHooks } from '../core/hooks.js';
import { fmtNum, rootState, saveState, state } from '../core/state.js';
import { playCelebration } from './celebrations.js';
import { abortablePromise, advanceBounty, getBonusMode, showToast, sleep, spawnCoinShower, spawnParticleBurst, triggerCabinetShake } from './fx-bounties.js';
import { FEATURE_INFO, csprngInt, drawMysteryJackpotTier } from '../math/index.js';

function resetBaseModeHeader() {
  const vol = activeVolatility();
  const id = eraId();
  const h = eraHelpers();
  const vm = eraVolModes();
  const curVm = vm[vol] || vm.medium;
  const waysLabel = eraMeta().waysLabel;
  dom.modeBadge.className = vol === 'extreme' ? 'mode-pill extreme-pill' : (vol === 'high' ? 'mode-pill high-pill' : 'mode-pill');
  dom.modeBadge.textContent = `${curVm.name.toUpperCase()} · ${curVm.tag}`;
  dom.modeInfo.textContent = curVm.short;

  if (vol === 'extreme') {
    dom.modeRight.textContent = '2.2× BONUS PAYS';
  } else if (id === 'greece') {
    dom.modeRight.textContent = `+${h.cascadeStep.toFixed(2)}× CASCADE · 4,096 WAYS`;
  } else if (id === 'rome') {
    dom.modeRight.textContent = `DUEL +${h.duelBonusAdd}× · 1,024 WAYS`;
  } else if (id === 'norse') {
    dom.modeRight.textContent = `RUNES ×${(h.runeSpotScale || 1).toFixed(2)} · CLUSTERS`;
  } else if (id === 'camelot') {
    dom.modeRight.textContent = vol === 'high' ? `EXCALIBUR +2× · 1,024 WAYS` : `EXCALIBUR · 1,024 WAYS`;
  } else if (id === 'industrial') {
    dom.modeRight.textContent = vol === 'high' ? `GEARS ×1.45 · PAY ANYWHERE` : `GEAR MULTS · PAY ANYWHERE`;
  } else if (id === 'wwii') {
    dom.modeRight.textContent = vol === 'high' ? `RADAR 65% · 2× PARADROPS` : `RADAR LOCK · 1,024 WAYS`;
  } else if (id === 'apollo') {
    dom.modeRight.textContent = vol === 'high' ? `LASER 56% · +2 SPLITS` : `SPLIT WAYS · 1,024+`;
  } else if (id === 'modern') {
    dom.modeRight.textContent = vol === 'high' ? `OVERCLOCK WILDS · 42% NUDGE` : `5 LINES · AUTO-NUDGE`;
  } else {
    dom.modeRight.textContent = `${h.wildMult}× WILD · ${waysLabel}`;
  }
}

/* =========================================================================
   7. OVERLAYS, PRESTIGE-GOAL BIG WIN TIERS & EGYPT PICK-A-RELIC
   ========================================================================= */
function dismissCabinetOverlay(force = false) {
  if (!runtime.overlayResolver) return;
  if (!force && !runtime.overlayAllowBackdrop) return;
  const res = runtime.overlayResolver;
  runtime.overlayResolver = null;
  if (runtime.overlayTimer) { clearTimeout(runtime.overlayTimer); runtime.overlayTimer = null; }
  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  res();
}

function setMobileView(target) {
  if (!dom.app) return;
  if (target === 'play') {
    dom.app.setAttribute('data-mobile-view', 'play');
    if (dom.mobileNavBar) {
      dom.mobileNavBar.querySelectorAll('.mob-nav-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.mobNav === 'play');
      });
    }
    syncMobileBonusBanner();
    scheduleMobileScrollLock();
    return;
  }
  dom.app.setAttribute('data-mobile-view', 'shop');
  activateShopPane(target);
  if (dom.mobileNavBar) {
    const navKey = target === 'paneMath' ? 'paneStats' : target;
    dom.mobileNavBar.querySelectorAll('.mob-nav-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.mobNav === navKey);
    });
  }
  syncMobileBonusBanner();
  scheduleMobileScrollLock();
}

let scrollLockRaf = 0;
function syncMobileScrollLock() {
  scrollLockRaf = 0;
  if (!dom.app) return;
  if (window.innerWidth > 820) {
    document.documentElement.classList.remove('no-page-scroll');
    document.body.classList.remove('no-page-scroll');
    dom.app.classList.remove('no-page-scroll');
    return;
  }
  let activePane;
  if (rootState.inBlackjack) {
    activePane = (runtime.bjActiveMobView || 'table') === 'table'
      ? (dom.bjWorkspace && dom.bjWorkspace.querySelector('.bj-left-pane'))
      : (dom.bjWorkspace && dom.bjWorkspace.querySelector('.bj-right-pane'));
  } else {
    const view = dom.app.getAttribute('data-mobile-view') || 'play';
    activePane = view === 'play' ? dom.leftPane : dom.rightPane;
  }
  if (!activePane) return;
  const dockRect = dom.mobileBottomBar ? dom.mobileBottomBar.getBoundingClientRect() : null;
  const dockTop = (dockRect && dockRect.height > 0) ? dockRect.top : (window.innerHeight - 118);
  const paneRect = activePane.getBoundingClientRect();
  const contentBottom = paneRect.bottom + window.scrollY;
  const fitsWithoutScroll = contentBottom + 8 <= dockTop;
  document.documentElement.classList.toggle('no-page-scroll', fitsWithoutScroll);
  document.body.classList.toggle('no-page-scroll', fitsWithoutScroll);
  dom.app.classList.toggle('no-page-scroll', fitsWithoutScroll);
  if (fitsWithoutScroll && window.scrollY > 0) {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
}

function scheduleMobileScrollLock() {
  if (scrollLockRaf) return;
  scrollLockRaf = requestAnimationFrame(syncMobileScrollLock);
}

function activateShopPane(paneId) {
  runtime.activeTab = paneId;
  document.querySelectorAll('.shop-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.pane === paneId));
  document.querySelectorAll('.shop-pane').forEach((p) => p.classList.toggle('active', p.id === paneId));
  if (paneId === 'paneUpgrades') uiHooks.renderUpgrades();
  else if (paneId === 'paneCraft') uiHooks.renderCraftTab();
  else if (paneId === 'panePrestige') uiHooks.renderPrestigeTab();
  else if (paneId === 'panePantheon') uiHooks.renderPantheonTab();
  else if (paneId === 'paneMath') uiHooks.renderLiveMathTab();
  else if (paneId === 'paneStats') { uiHooks.renderStats(); uiHooks.renderTrophies(); }
  scheduleMobileScrollLock();
}

function syncMobileBonusBanner() {
  if (!dom.mobileBonusBanner || !dom.app) return;
  if (rootState.inBlackjack) {
    dom.mobileBonusBanner.classList.remove('visible', 'interactive-waiting');
    return;
  }
  const onShop = window.innerWidth <= 820 && dom.app.getAttribute('data-mobile-view') !== 'play';
  const isInteractive = Boolean(dom.cabinetOverlay && dom.cabinetOverlay.classList.contains('active') && dom.cabinetOverlay.classList.contains('no-backdrop-dismiss'));
  const active = onShop && (runtime.phase === 'BONUS' || isInteractive || Boolean(runtime.mobileBonusBannerMode));
  dom.mobileBonusBanner.classList.toggle('visible', active);
  const waiting = isInteractive || runtime.mobileBonusBannerMode === 'interactive';
  dom.mobileBonusBanner.classList.toggle('interactive-waiting', active && waiting);
  if (active) {
    setText(dom.mobileBonusText, runtime.mobileBonusBannerLabel || (waiting ? 'INTERACTIVE BONUS READY' : 'BONUS ROUND RUNNING'));
    setText(dom.mobileBonusCta, waiting ? 'Tap to Play →' : 'Tap to Watch →');
  }
  scheduleMobileScrollLock();
}

function ensureMobilePlayForBonus(mode = 'bonus', label = '') {
  runtime.mobileBonusBannerMode = mode;
  runtime.mobileBonusBannerLabel = label || (mode === 'interactive' ? 'INTERACTIVE BONUS READY' : 'BONUS ROUND RUNNING');
  syncMobileBonusBanner();
}

function clearMobileBonusBanner() {
  runtime.mobileBonusBannerMode = null;
  runtime.mobileBonusBannerLabel = '';
  syncMobileBonusBanner();
}

function applyMobileControlsUI() {
  if (!dom.app) return;
  const open = Boolean(rootState.mobileControlsExpanded);
  dom.app.classList.toggle('mobile-controls-open', open);
  if (dom.btnMobileControlsToggle) {
    dom.btnMobileControlsToggle.classList.toggle('open', open);
    dom.btnMobileControlsToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  if (dom.mctChevron) setText(dom.mctChevron, open ? 'Hide ▴' : 'Show ▾');
  scheduleMobileScrollLock();
}

function applyMobileSwipesUI() {
  if (!dom.btnMobileSwipes) return;
  const on = rootState.mobileSwipesOn !== false;
  dom.btnMobileSwipes.classList.toggle('active', on);
  setText(dom.btnMobileSwipes, on ? 'Swipes: On' : 'Swipes: Off');
}

let swipeAnimTimer = 0;
function clearWorkspaceSwipeStyles() {
  const el = dom.workspaceGrid;
  if (!el) return;
  el.classList.remove('swipe-out-left', 'swipe-out-right', 'swipe-from-right', 'swipe-from-left');
  el.style.transform = '';
  el.style.opacity = '';
  el.style.transition = '';
}

function runMobileSwipeTransition(dir, onMidpoint) {
  const el = dom.workspaceGrid;
  if (!el || rootState.lowFx) {
    onMidpoint();
    return;
  }
  if (swipeAnimTimer) { clearTimeout(swipeAnimTimer); swipeAnimTimer = 0; }
  el.classList.remove('swipe-out-left', 'swipe-out-right', 'swipe-from-right', 'swipe-from-left');
  el.style.transition = '';
  const outCls = dir === 'right' ? 'swipe-out-left' : 'swipe-out-right';
  const inCls = dir === 'right' ? 'swipe-from-right' : 'swipe-from-left';
  void el.offsetWidth;
  el.style.transform = '';
  el.style.opacity = '';
  el.classList.add(outCls);
  swipeAnimTimer = setTimeout(() => {
    el.classList.remove(outCls);
    onMidpoint();
    void el.offsetWidth;
    el.classList.add(inCls);
    swipeAnimTimer = setTimeout(() => {
      clearWorkspaceSwipeStyles();
      swipeAnimTimer = 0;
    }, 270);
  }, 105);
}

function showCabinetOverlay({ kicker, title, amount, sub, btnText = 'CONTINUE', autoMs = 2300, tierCls = '', forceShow = false, breakdown = null }) {
  if (state.fastBonusOn && !forceShow) return Promise.resolve();
  ensureMobilePlayForBonus();
  if (tierCls === 'tier-mega' || tierCls === 'tier-jackpot') triggerHaptic([28, 45, 38]);
  runtime.overlayAllowBackdrop = true;
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';
  dom.overlayCard.className = 'overlay-card' + (tierCls ? ' ' + tierCls : '');
  dom.ovKicker.textContent = kicker;
  dom.ovTitle.textContent = title;
  dom.ovAmount.textContent = amount;
  dom.ovAmount.style.display = amount ? 'block' : 'none';
  dom.ovSub.textContent = sub;
  dom.ovBtn.textContent = btnText;
  const bdList = Array.isArray(breakdown)
    ? breakdown
    : (tierCls === 'tier-big' || tierCls === 'tier-mega' || tierCls === 'tier-jackpot')
      ? getMultiplierBreakdown().items.slice(0, 6)
      : null;
  if (dom.ovBreakdownArea) {
    if (bdList && bdList.length) {
      dom.ovBreakdownArea.innerHTML = bdList.map((b) => `<span class="ov-bd-chip">${b.label} ${typeof b.val === 'number' ? `${b.val.toFixed(2)}×` : b.val}</span>`).join('');
      dom.ovBreakdownArea.style.display = 'flex';
    } else {
      dom.ovBreakdownArea.innerHTML = '';
      dom.ovBreakdownArea.style.display = 'none';
    }
  }
  if (dom.btnSaveWinCard) {
    const showSave = Boolean(bdList && bdList.length);
    dom.btnSaveWinCard.style.display = showSave ? 'inline-flex' : 'none';
    runtime.lastWinBreakdown = showSave ? { era: eraMeta().name, label: title, amountText: amount, sub, breakdown: bdList, ts: Date.now() } : null;
  }
  dom.cabinetOverlay.classList.remove('no-backdrop-dismiss');
  dom.cabinetOverlay.classList.add('active');
  return abortablePromise((resolve) => {
    runtime.overlayResolver = resolve;
    if (autoMs > 0) runtime.overlayTimer = setTimeout(() => dismissCabinetOverlay(true), scaleBonusMs(autoMs, 350));
  });
}

// Punchy ~1s Era-themed transition curtain directly ON the reels (respects Bonus Speed & Fast-Bonus)
async function showBonusCurtain(kicker, title, eraKey = eraId()) {
  const mount = dom.reelsViewport || dom.cabinetOuter;
  if (state.fastBonusOn || document.hidden || !mount) return;
  ensureMobilePlayForBonus();
  mount.querySelectorAll('.bonus-curtain').forEach((el) => el.remove());
  const cur = document.createElement('div');
  cur.className = `bonus-curtain curtain-${eraKey}`;
  cur.innerHTML = `<div class="bonus-curtain-bar"></div><div class="bonus-curtain-inner"><div class="bonus-curtain-kicker">${kicker}</div><div class="bonus-curtain-title">${title}</div></div>`;
  mount.appendChild(cur);
  sfx.vesselPop();
  const dur = scaleBonusMs(920, 300);
  try {
    await sleep(dur);
  } finally {
    cur.classList.add('out');
    setTimeout(() => cur.remove(), 220);
  }
}

// Celebratory rolling 'TOTAL BONUS WIN' coin-fountain tally card (tap anywhere to fast-forward/skip)
function showBonusTallyCard({ kicker, title, amountVal, currency = eraMeta().currencyShort, sub = '', tierCls = 'tier-mega', btnText = 'COLLECT', autoMs = 2800 }) {
  if (state.fastBonusOn) return Promise.resolve();
  ensureMobilePlayForBonus();
  if (tierCls === 'tier-mega' || tierCls === 'tier-jackpot') triggerHaptic([28, 45, 38]);
  spawnCoinShower(tierCls === 'tier-jackpot' ? 44 : 28);
  runtime.overlayAllowBackdrop = true;
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';
  dom.overlayCard.className = 'overlay-card bonus-tally-card' + (tierCls ? ' ' + tierCls : '');
  dom.ovKicker.textContent = kicker;
  dom.ovTitle.textContent = title;
  dom.ovAmount.style.display = 'block';
  dom.ovAmount.textContent = `+0 ${currency}`;
  dom.ovSub.textContent = sub;
  dom.ovBtn.textContent = btnText;
  dom.cabinetOverlay.classList.remove('no-backdrop-dismiss');
  dom.cabinetOverlay.classList.add('active');

  const rollMs = scaleBonusMs(850, 220);
  const startT = performance.now();
  let rafId = 0;
  let rolledDone = false;
  const finishRoll = () => {
    rolledDone = true;
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    dom.ovAmount.textContent = `+${fmtNum(amountVal)} ${currency}`;
  };
  const stepRoll = (now) => {
    if (rolledDone || !dom.cabinetOverlay.classList.contains('active')) return;
    const p = Math.min(1, (now - startT) / Math.max(80, rollMs));
    const eased = 1 - Math.pow(1 - p, 3);
    dom.ovAmount.textContent = `+${fmtNum(amountVal * eased)} ${currency}`;
    if (p < 1) rafId = requestAnimationFrame(stepRoll);
    else finishRoll();
  };
  rafId = requestAnimationFrame(stepRoll);

  return abortablePromise((resolve) => {
    runtime.overlayResolver = () => { finishRoll(); resolve(); };
    if (autoMs > 0) runtime.overlayTimer = setTimeout(() => dismissCabinetOverlay(true), scaleBonusMs(autoMs + rollMs, 420));
  }, () => { finishRoll(); });
}

// Reusable interactive bonus selector:
// - Bonus: Interactive (default) waits for YOU to click a choice (never auto-clicks!)
// - Bonus: Auto-Watch auto-chooses after a brisk beat while still playing the full animated bonus!
function waitForInteractiveChoice(items, { defaultIndex = 0, hintEl = null, countdownMs = 1050, onAutoPick = null } = {}) {
  return abortablePromise((resolve) => {
    let settled = false;
    let timerId = null;
    let tickId = null;
    const cleanups = [];
    const finish = (val, wasAuto = false) => {
      if (settled) return;
      settled = true;
      if (timerId) clearTimeout(timerId);
      if (tickId) clearInterval(tickId);
      for (const fn of cleanups) fn();
      if (hintEl) hintEl.textContent = '';
      if (wasAuto && onAutoPick) onAutoPick(val);
      resolve(val);
    };
    items.forEach((it, idx) => {
      const el = it.el || it;
      const val = Object.prototype.hasOwnProperty.call(it, 'value') ? it.value : idx;
      if (!el || el.disabled) return;
      const onClick = (ev) => { if (ev) ev.stopPropagation(); finish(val, false); };
      el.addEventListener('click', onClick);
      cleanups.push(() => el.removeEventListener('click', onClick));
    });
    if (getBonusMode() === 'autoWatch' && items.length > 0) {
      const safeIdx = Math.min(items.length - 1, Math.max(0, defaultIndex));
      const defIt = items[safeIdx];
      const defVal = Object.prototype.hasOwnProperty.call(defIt, 'value') ? defIt.value : safeIdx;
      const waitMs = Math.max(420, Math.round(countdownMs / Math.sqrt(getBonusSpeed())));
      const endAt = performance.now() + waitMs;
      const updateHint = () => {
        if (!hintEl || settled) return;
        const rem = Math.max(0, (endAt - performance.now()) / 1000);
        hintEl.textContent = `Auto-Watch: choosing in ${rem.toFixed(1)}s (click to choose yourself)`;
      };
      updateHint();
      tickId = setInterval(updateHint, 100);
      timerId = setTimeout(() => finish(defVal, true), waitMs);
    } else if (hintEl) {
      hintEl.textContent = '';
    }
    return () => {
      settled = true;
      if (timerId) clearTimeout(timerId);
      if (tickId) clearInterval(tickId);
      for (const fn of cleanups) fn();
    };
  });
}

async function runPickARelicMiniGame(maskTitle) {
  const prismBoost = state.solarRelics.rTrinity ? 1.25 : 1.0;
  const extraSpins = Math.round(3 * prismBoost);
  const extraMult = state.solarRelics.rTrinity ? 1.25 : 1.0;
  const options = [
    { id: 'spins', title: `+${extraSpins} FREE SPINS`, desc: 'More bonus spins', addSpins: extraSpins, addMult: 0, addWilds: 0 },
    { id: 'mult',  title: `+${extraMult}× BONUS MULT`, desc: 'Stacks on all wins', addSpins: 0, addMult: extraMult, addWilds: 0 },
    { id: 'wild',  title: '+1 WILD STRIKE', desc: 'Guaranteed Wild/spin', addSpins: 0, addMult: 0, addWilds: 1 },
  ];
  for (let i = options.length - 1; i > 0; i--) {
    const j = csprngInt(i + 1);
    const tmp = options[i]; options[i] = options[j]; options[j] = tmp;
  }
  if (state.fastBonusOn) return options[0];
  ensureMobilePlayForBonus('interactive', 'PICK-A-RELIC READY');

  runtime.overlayAllowBackdrop = false;
  dom.overlayCard.className = 'overlay-card tier-reveal';
  dom.ovKicker.textContent = 'PICK-A-RELIC CHAMBER';
  dom.ovTitle.textContent = maskTitle;
  dom.ovAmount.style.display = 'none';
  dom.ovSub.textContent = 'Crack 1 of 3 Ancient Stone Seals to empower your Free Spins!';
  dom.ovBtn.style.display = 'none';
  dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

  const sealSVG = `<svg viewBox="0 0 64 64" width="46" height="46" aria-hidden="true">
    <polygon points="32,4 58,18 58,46 32,60 6,46 6,18" fill="#2c2012" stroke="#f6d378" stroke-width="3"/>
    <polygon points="32,12 49,22 49,42 32,52 15,42 15,22" fill="#463218" stroke="#ffe484" stroke-width="1.6"/>
    <circle cx="32" cy="32" r="9" fill="#f6d378" opacity="0.85"/>
  </svg>`;

  dom.ovCustomArea.innerHTML = `<div class="pick-seal-grid">${options.map((_, i) => `
    <button class="seal-btn" data-seal="${i}" type="button">
      ${sealSVG}
      <span class="seal-title">SEAL ${['I', 'II', 'III'][i]}</span>
      <span class="seal-desc">Click to Crack</span>
    </button>`).join('')}</div><div id="pickRelicAutoHint" class="auto-pick-hint"></div>`;

  const btns = Array.from(dom.ovCustomArea.querySelectorAll('.seal-btn'));
  const idx = await waitForInteractiveChoice(
    btns.map((el, i) => ({ el, value: i })),
    { defaultIndex: csprngInt(3), hintEl: $('pickRelicAutoHint'), countdownMs: 1050 }
  );
  const btn = btns[idx];
  const chosen = options[idx];
  sfx.sealCrack();
  if (btn) {
    const r = btn.getBoundingClientRect();
    spawnParticleBurst(r.left + r.width / 2, r.top + r.height / 2, '#ffe484', 20);
  }
  btns.forEach((b, bi) => {
    b.disabled = true;
    const o = options[bi];
    b.classList.toggle('chosen', bi === idx);
    b.classList.toggle('unpicked', bi !== idx);
    b.querySelector('.seal-title').textContent = o.title;
    b.querySelector('.seal-desc').textContent = bi === idx ? 'WON!' : o.desc;
  });
  dom.ovSub.textContent = `Seal cracked! Granted ${chosen.title} for this entire Free Spins bonus!`;
  await sleep(scaleBonusMs(1050, 320));
  dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  dom.ovCustomArea.innerHTML = '';
  dom.ovBtn.style.display = 'inline-block';
  return chosen;
}

/* ----- Big Hits History, Session Sparkline & Auto-Play Smart Stops ----- */
function recordBigHit(kind, title, amount) {
  if (!Number.isFinite(amount) || amount <= 0) return;
  const meta = eraMeta();
  const entry = {
    era: eraId(),
    eraName: meta.roman,
    kind,
    title,
    amount,
    pct: getPrestigeWinPct(amount),
    short: meta.currencyShort,
    breakdown: getMultiplierBreakdown().items.slice(0, 6),
    ts: Date.now(),
  };
  if (!Array.isArray(rootState.bigHits)) rootState.bigHits = [];
  rootState.bigHits.unshift(entry);
  if (rootState.bigHits.length > 20) rootState.bigHits.length = 20;
  if (runtime.activeTab === 'paneStats' && runtime.statsSubTab === 'stats') uiHooks.renderSessionChartAndHistory();
}

function sampleSessionPoint(force = false) {
  const now = performance.now();
  if (!force && now - runtime.lastChartSampleAt < 2800) return;
  runtime.lastChartSampleAt = now;
  runtime.sessionPoints.push(state.runCredits);
  if (runtime.sessionPoints.length > 30) runtime.sessionPoints.shift();
}

function updateSmartStopsUI() {
  const s = rootState.autoStops || {};
  if (dom.stopBonus) dom.stopBonus.classList.toggle('active', Boolean(s.onBonus));
  if (dom.stopBigWin) dom.stopBigWin.classList.toggle('active', Boolean(s.onBigWin));
  if (dom.stopPrestige) dom.stopPrestige.classList.toggle('active', Boolean(s.onPrestige));
}

function checkAutoSmartStop(key, reasonText) {
  if (!state.autoPlayOn || !rootState.autoStops || !rootState.autoStops[key]) return;
  state.autoPlayOn = false;
  uiHooks.updateSpinDeckUI();
  saveState();
  showToast('Auto-Play Smart Stop', reasonText);
}

function getModifierOrbSVG(mod) {
  if (mod === 'COLLECT') {
    return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="40" fill="rgba(168,85,247,0.22)" stroke="#e8b8ff" stroke-width="2.6" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="32" fill="#4c1d95" stroke="#f0abfc" stroke-width="2.6"/><path d="M50,24 L62,48 L50,72 L38,48 Z" fill="#f5d0fe" stroke="#ffffff" stroke-width="1.6"/><circle cx="50" cy="48" r="7" fill="#ffffff"/></svg>`;
  }
  if (mod === 'DOUBLE') {
    return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="40" fill="rgba(56,189,248,0.22)" stroke="#7dd3fc" stroke-width="2.6" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="32" fill="#0c4a6e" stroke="#bae6fd" stroke-width="2.6"/><text x="50" y="59" text-anchor="middle" fill="#e0f2fe" font-family="Georgia,serif" font-weight="900" font-size="34">2×</text></svg>`;
  }
  if (mod === 'MYSTERY_JP') {
    return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="40" fill="rgba(255,215,90,0.24)" stroke="#ffe88a" stroke-width="2.8" stroke-dasharray="7 4"/><polygon points="50,12 80,30 80,66 50,84 20,66 20,30" fill="#52267a" stroke="#ffd866" stroke-width="2.6"/><polygon points="50,20 72,34 72,62 50,76 28,62 28,34" fill="#7c2d9c" stroke="#fff2b8" stroke-width="1.4"/><text x="50" y="61" text-anchor="middle" fill="#fff3b0" font-family="Georgia,serif" font-weight="900" font-size="38">?</text></svg>`;
  }
  return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="40" fill="rgba(52,211,153,0.22)" stroke="#6ee7b7" stroke-width="2.6" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="32" fill="#065f46" stroke="#a7f3d0" stroke-width="2.6"/><path d="M50,64 C32,52 28,36 39,30 C45,27 50,32 50,36 C50,32 55,27 61,30 C72,36 68,52 50,64 Z" fill="#6ee7b7" stroke="#ffffff" stroke-width="1.8"/></svg>`;
}

function applyHoldModifierOrb(mo, lockedMap, stake, h, livesState) {
  const entries = Object.entries(lockedMap);
  const stdEntries = entries.filter(([, x]) => !x.mod && !x.isTrident && (!x.role || x.role === 'COIN' || x.role === 'BULLION' || x.role === 'BOND'));
  const boostedKeys = new Set();
  if (mo.mod === 'COLLECT') {
    const pool = stdEntries.length ? stdEntries : entries;
    const sum = pool.reduce((a, [, x]) => a + (x.val || 0), 0) * 0.75;
    for (const [ek] of pool) boostedKeys.add(ek);
    const val = Math.max(stake * h.orbCrownMult * 4, sum);
    return {
      item: { val, tier: null, mod: 'COLLECT' },
      boostedKeys,
      toastTitle: 'COLLECTOR ORB!',
      toastMsg: `Absorbed 75% of ${pool.length} locked orbs (+${fmtNum(val)})!`,
    };
  }
  if (mo.mod === 'DOUBLE') {
    const candidates = stdEntries.filter(([, x]) => !x.tier);
    const pool = candidates.length ? candidates : stdEntries.length ? stdEntries : entries;
    const picks = Math.min(pool.length, 3);
    const shuffled = pool.slice();
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = csprngInt(i + 1);
      const tmp = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = tmp;
    }
    for (let i = 0; i < picks; i++) {
      shuffled[i][1].val = (shuffled[i][1].val || 0) * 2;
      boostedKeys.add(shuffled[i][0]);
    }
    return {
      item: { val: stake * h.orbCrownMult * 3.5, tier: null, mod: 'DOUBLE' },
      boostedKeys,
      toastTitle: 'DOUBLER ORB (2×)!',
      toastMsg: `Doubled ${picks} locked orbs on the board!`,
    };
  }
  if (mo.mod === 'MYSTERY_JP') {
    const tier = drawMysteryJackpotTier(hasMastery());
    const jpTable = eraCfg().jackpots;
    const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
    const seed = (jpTable[tier]?.seed || 25) * (tier === 'GRAND' || tier === 'SUPER' ? superSeedBoost : 1.0);
    const val = (seed + (state.progMults[tier] || 0)) * h.jackpotMult * stake;
    return {
      item: { val, tier, mod: 'MYSTERY_JP', mysteryTier: tier },
      boostedKeys,
      mysteryTier: tier,
      toastTitle: `MYSTERY JACKPOT: ${tier}!`,
      toastMsg: `Revealed ${tier} Jackpot (+${fmtNum(val)})!`,
    };
  }
  livesState.maxLives = Math.min(5, livesState.maxLives + 1);
  return {
    item: { val: stake * h.orbCrownMult * 4, tier: null, mod: 'LIFE' },
    boostedKeys,
    toastTitle: '+1 MAX LIFE ORB!',
    toastMsg: `Max Respins permanently increased to ${livesState.maxLives} for this bonus!`,
  };
}

function spawnHoldValuePopup(col, row, cols, rows, text, extraCls = '') {
  if (document.hidden || !dom.vaultOverlay) return;
  const pop = document.createElement('div');
  pop.className = `hold-val-pop${extraCls ? ' ' + extraCls : ''}`;
  pop.textContent = text;
  pop.style.left = `${((col + 0.5) / cols) * 100}%`;
  pop.style.top = `${((row + 0.42) / rows) * 100}%`;
  dom.vaultOverlay.appendChild(pop);
  setTimeout(() => pop.remove(), 860);
}

function playHoldSpecialSfx(kind) {
  if (kind === 'beam' || kind === 'laser') sfx.laserZap();
  else if (kind === 'piston') sfx.pistonSlam();
  else if (kind === 'crucible') sfx.cruciblePour();
  else if (kind === 'salvo') sfx.artillerySalvo();
  else if (kind === 'radar') sfx.radarPing();
  else if (kind === 'dragon') sfx.dragonRoar();
  else if (kind === 'rocket') sfx.rocketRumble();
  else if (kind === 'clash') sfx.joustClash();
  else if (kind === 'mystery') sfx.wheelTick(1.1);
  else sfx.vesselPop();
}

async function animateHoldSpecialBeams(specialEvents, cols, rows) {
  if (!specialEvents || specialEvents.length === 0 || document.hidden || !dom.vaultOverlay) return;
  const ovRect = dom.vaultOverlay.getBoundingClientRect();
  if (!ovRect.width || !ovRect.height) return;
  for (const ev of specialEvents) {
    playHoldSpecialSfx(ev.soundKind);
    triggerCabinetShake();
    const srcEl = dom.vaultOverlay.querySelector(`[data-vcell="${ev.srcCol},${ev.srcRow}"]`);
    const sx = srcEl
      ? (srcEl.getBoundingClientRect().left - ovRect.left) + srcEl.getBoundingClientRect().width * 0.5
      : ((ev.srcCol + 0.5) / cols) * ovRect.width;
    const sy = srcEl
      ? (srcEl.getBoundingClientRect().top - ovRect.top) + srcEl.getBoundingClientRect().height * 0.5
      : ((ev.srcRow + 0.5) / rows) * ovRect.height;

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'hold-link-svg');
    svg.setAttribute('viewBox', `0 0 ${Math.round(ovRect.width)} ${Math.round(ovRect.height)}`);
    svg.setAttribute('preserveAspectRatio', 'none');

    const targets = Array.isArray(ev.targets) ? ev.targets : [];
    if (targets.length === 0 && ev.actionTag) {
      spawnHoldValuePopup(ev.srcCol, ev.srcRow, cols, rows, ev.actionTag, 'boost-pop');
    } else {
      for (let i = 0; i < targets.length; i++) {
        const tk = targets[i];
        const [tc, tr] = tk.split(',').map(Number);
        const tEl = dom.vaultOverlay.querySelector(`[data-vcell="${tk}"]`);
        const tx = tEl
          ? (tEl.getBoundingClientRect().left - ovRect.left) + tEl.getBoundingClientRect().width * 0.5
          : ((tc + 0.5) / cols) * ovRect.width;
        const ty = tEl
          ? (tEl.getBoundingClientRect().top - ovRect.top) + tEl.getBoundingClientRect().height * 0.5
          : ((tr + 0.5) / rows) * ovRect.height;
        const mx = (sx + tx) * 0.5;
        const my = (sy + ty) * 0.5 - 22;
        const d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}`;
        const delay = `${Math.min(i * 38, 190)}ms`;

        const outer = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        outer.setAttribute('class', 'hold-link-beam');
        outer.setAttribute('d', d);
        outer.setAttribute('stroke', ev.beamColor || '#ffe066');
        outer.style.animationDelay = delay;
        svg.appendChild(outer);

        const core = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        core.setAttribute('class', 'hold-link-core');
        core.setAttribute('d', d);
        core.style.animationDelay = delay;
        svg.appendChild(core);

        if (!rootState.lowFx) {
          spawnParticleBurst(ovRect.left + tx, ovRect.top + ty, ev.beamColor || '#ffe066', 7);
        }
        if (ev.actionTag) {
          spawnHoldValuePopup(tc, tr, cols, rows, ev.actionTag, 'boost-pop');
        }
      }
    }
    dom.vaultOverlay.appendChild(svg);
    await sleep(scaleBonusMs(440, 170));
    svg.remove();
  }
}

async function animateHoldPostFx({ eraKey, locked, newlyLocked, boostedSet, cols, rows, hitTiers, specialEvents = [] }) {
  if (document.hidden || !dom.vaultOverlay) return;
  const mysteryKeys = [];
  for (const k of newlyLocked) {
    const item = locked[k];
    if (!item) continue;
    const [c, r] = k.split(',').map(Number);
    if (item.mod === 'MYSTERY_JP' || item.specialId === 'MYSTERY_JP') {
      mysteryKeys.push({ k, c, r, item });
    } else {
      const lbl = item.tier ? `${item.tier}!` : `+${fmtNum(item.val, 0)}`;
      spawnHoldValuePopup(c, r, cols, rows, lbl, item.tier ? 'tier-pop' : '');
    }
  }

  // Bespoke Era special FX + animated linking beams when special balls fire
  if (boostedSet && boostedSet.size > 0) {
    playHoldEraSpecialFx(eraKey, [...boostedSet], cols, rows);
    if (!specialEvents || specialEvents.length === 0) {
      for (const bk of boostedSet) {
        const [bc, br] = bk.split(',').map(Number);
        spawnHoldValuePopup(bc, br, cols, rows, 'BOOST!', 'boost-pop');
      }
    }
  }
  if (specialEvents && specialEvents.length > 0) {
    await animateHoldSpecialBeams(specialEvents, cols, rows);
  }

  // Spinning Mystery Jackpot Orb live reveal (cycles MINI → MINOR → MAJOR → GRAND → wonTier!)
  if (mysteryKeys.length > 0) {
    const tiers = hasMastery() ? ['MINI', 'MINOR', 'MAJOR', 'GRAND', 'SUPER'] : ['MINI', 'MINOR', 'MAJOR', 'GRAND'];
    const tickMs = scaleBonusMs(92, 42);
    for (const mk of mysteryKeys) {
      const cellEl = dom.vaultOverlay?.querySelector(`[data-vcell="${mk.k}"]`);
      const badgeEl = cellEl?.querySelector('.orb-label-badge');
      if (cellEl) cellEl.classList.add('mystery-jp-spinning');
      for (let t = 0; t < 6; t++) {
        const fakeT = tiers[(t + mk.c) % tiers.length];
        if (badgeEl) badgeEl.textContent = `? ${fakeT}`;
        sfx.wheelTick(0.95 + t * 0.08);
        await sleep(tickMs);
      }
      if (badgeEl) {
        badgeEl.textContent = mk.item.tier || fmtNum(mk.item.val, 0);
        badgeEl.className = `orb-label-badge tier-${(mk.item.tier || 'mini').toLowerCase()}`;
      }
      if (cellEl) {
        cellEl.classList.remove('mystery-jp-spinning');
        cellEl.classList.add('mystery-jp-locked');
      }
      if (hitTiers && mk.item.tier) hitTiers.add(mk.item.tier);
      sfx.win(mk.item.tier === 'GRAND' || mk.item.tier === 'SUPER' ? 2 : 1, 5);
      spawnHoldValuePopup(mk.c, mk.r, cols, rows, `${mk.item.tier} JACKPOT!`, 'tier-pop');
      await sleep(scaleBonusMs(260, 110));
    }
  }
}

function playHoldEraSpecialFx(eraKey, targetKeys, cols, rows) {
  if (document.hidden || !dom.vaultOverlay || rootState.lowFx) return;
  const fx = document.createElement('div');
  fx.className = `hold-era-fx hold-fx-${eraKey}`;
  if (eraKey === 'greece') {
    fx.innerHTML = `<div class="hold-wave-crest"></div>`;
  } else if (eraKey === 'camelot') {
    fx.innerHTML = `<svg class="hold-dragon-fly" viewBox="0 0 220 90"><path d="M18,52 Q58,18 112,34 Q152,16 196,42 Q160,54 128,48 Q90,68 42,58 Z" fill="#b91c1c" stroke="#ffd866" stroke-width="2.5"/><path d="M188,42 L218,32 L212,48 L218,58 Z" fill="#ff9e2c"/><circle cx="176" cy="39" r="3.5" fill="#fff6b8"/></svg><div class="hold-flame-sweep"></div>`;
  } else if (eraKey === 'wwii') {
    const shells = targetKeys.slice(0, 4).map((tk, idx) => {
      const [c, r] = tk.split(',').map(Number);
      const tx = ((c + 0.5) / cols) * 100;
      const ty = ((r + 0.5) / rows) * 100;
      return `<div class="hold-shell-ring" style="left:${tx.toFixed(1)}%;top:${ty.toFixed(1)}%;animation-delay:${idx * 65}ms;"></div>`;
    }).join('');
    fx.innerHTML = shells;
  } else if (eraKey === 'industrial') {
    fx.innerHTML = `<div class="hold-piston-flash"></div>`;
  } else if (eraKey === 'apollo') {
    const beams = targetKeys.slice(0, 5).map((tk, idx) => {
      const [c, r] = tk.split(',').map(Number);
      const x2 = ((c + 0.5) / cols) * 100;
      const y2 = ((r + 0.5) / rows) * 100;
      return `<line x1="50" y1="0" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#60f5ff" stroke-width="1.6" stroke-dasharray="140" class="hold-dock-beam" style="animation-delay:${idx * 45}ms;"/>`;
    }).join('');
    fx.innerHTML = `<svg class="hold-dock-svg" viewBox="0 0 100 100" preserveAspectRatio="none">${beams}</svg>`;
  } else if (eraKey === 'modern') {
    const beams = targetKeys.slice(0, 6).map((tk, idx) => {
      const [c, r] = tk.split(',').map(Number);
      const x2 = ((c + 0.5) / cols) * 100;
      const y2 = ((r + 0.5) / rows) * 100;
      const col = idx % 2 === 0 ? '#38bdf8' : '#c084fc';
      return `<line x1="50" y1="50" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="2" stroke-dasharray="140" class="hold-dock-beam" style="animation-delay:${idx * 40}ms;"/>`;
    }).join('');
    fx.innerHTML = `<svg class="hold-dock-svg" viewBox="0 0 100 100" preserveAspectRatio="none">${beams}</svg>`;
  } else if (eraKey === 'norse') {
    fx.innerHTML = `<div class="hold-bifrost-ribbon"></div>`;
  } else if (eraKey === 'rome') {
    fx.innerHTML = `<div class="hold-eagle-flare"></div>`;
  } else {
    fx.innerHTML = `<div class="hold-solar-sweep"></div>`;
  }
  dom.vaultOverlay.appendChild(fx);
  setTimeout(() => fx.remove(), 680);
}

function recordPrestigeTierWin(amount, opts = {}) {
  const pct = getPrestigeWinPct(amount);
  const jpTitle = eraId() === 'greece' ? 'OLYMPIAN JACKPOT WIN!'
    : eraId() === 'rome' ? 'IMPERIAL JACKPOT WIN!'
    : eraId() === 'norse' ? 'VALHALLA JACKPOT WIN!'
    : eraId() === 'camelot' ? 'CAMELOT ROYAL JACKPOT!'
    : eraId() === 'industrial' ? 'IRONWORKS TYCOON JACKPOT!'
    : eraId() === 'wwii' ? 'SUPREME VICTORY JACKPOT!'
    : eraId() === 'apollo' ? 'APOLLO TRANQUILITY JACKPOT!'
    : eraId() === 'modern' ? 'QUANTUM SINGULARITY JACKPOT!'
    : 'SOLAR JACKPOT WIN!';
  let hit = null;
  if (pct >= 35) {
    state.stats.bigWins++; state.stats.megaWins++;
    advanceBounty('bigWins', 1);
    hit = { tier: 'jackpot', pct, label: jpTitle, tierCls: 'tier-jackpot' };
  } else if (pct >= 15) {
    state.stats.bigWins++; state.stats.megaWins++;
    advanceBounty('bigWins', 1);
    hit = { tier: 'mega', pct, label: 'MEGA WIN!', tierCls: 'tier-mega' };
  } else if (pct >= 5) {
    state.stats.bigWins++;
    advanceBounty('bigWins', 1);
    hit = { tier: 'big', pct, label: 'BIG WIN!', tierCls: '' };
  }
  if (hit) {
    if (!opts.silentHaptic) triggerHaptic(hit.tier === 'jackpot' ? 'jackpot' : hit.tier === 'mega' ? 'megaWin' : 'bigWin');
    if (!opts.skipHistory) recordBigHit(hit.tier, opts.title || hit.label, amount);
    checkAutoSmartStop('onBigWin', `${hit.label} (+${fmtNum(amount)} ${eraMeta().currencyShort}, ${hit.pct.toFixed(1)}% Goal)!`);
  }
  return hit;
}

async function maybeCelebrateTieredWin(amount) {
  const hit = recordPrestigeTierWin(amount, { silentHaptic: true });
  if (!hit) return;
  const pctStr = `${hit.pct.toFixed(1)}% OF PRESTIGE GOAL`;
  const cur = eraMeta().currencyName;
  if (hit.tier === 'jackpot') {
    sfx.win(2, runtime.hotStreak); triggerCabinetShake('heavy'); triggerHaptic('jackpot'); playCelebration('jackpot', { era: eraId() });
    await showCabinetOverlay({
      kicker: pctStr, title: hit.label,
      amount: `+${fmtNum(amount)}`, sub: `Monumental leap of ${cur} toward your next Prestige!`,
      btnText: 'COLLECT', autoMs: 2400, tierCls: 'tier-jackpot', forceShow: true,
    });
  } else if (hit.tier === 'mega') {
    sfx.win(2, runtime.hotStreak); triggerCabinetShake('med'); triggerHaptic('megaWin'); playCelebration('mega', { era: eraId() });
    await showCabinetOverlay({
      kicker: pctStr, title: 'MEGA WIN!',
      amount: `+${fmtNum(amount)}`, sub: `Massive burst of ${cur} toward your Prestige Goal!`,
      btnText: 'COLLECT', autoMs: 2100, tierCls: 'tier-mega', forceShow: true,
    });
  } else {
    sfx.win(1, runtime.hotStreak); triggerCabinetShake('soft'); triggerHaptic('bigWin'); playCelebration('big', { era: eraId() });
    await showCabinetOverlay({
      kicker: pctStr, title: 'BIG WIN!',
      amount: `+${fmtNum(amount)}`, sub: `Strong hit pushing your Prestige Goal forward!`,
      btnText: 'NICE!', autoMs: 1850, forceShow: true,
    });
  }
}

async function animateRelicOrbsToVessels(coloredScatters, poppedMask = 0) {
  if (!coloredScatters.length || document.hidden) return;
  const { cols, rows } = eraMeta();
  const vpRect = dom.reelsViewport.getBoundingClientRect();
  const colW = vpRect.width / cols, rowH = vpRect.height / rows;
  const spd = Math.max(0.75, getActiveSpinSpeed());
  const flyMs = state.fastBonusOn ? 230 : Math.max(210, Math.round(420 / Math.sqrt(spd)));
  const orbs = [];
  const sourceCells = [];

  for (const sc of coloredScatters) {
    const info = FEATURE_INFO[sc.key], targetEl = dom.vessels[sc.key];
    if (!info || !targetEl || !targetEl.classList.contains('revealed')) continue;
    const tRect = targetEl.getBoundingClientRect();
    if (tRect.width === 0 && tRect.height === 0) continue;

    const cellEl = dom.reelTracks[sc.col]?.children?.[sc.row] || null;
    let startX = vpRect.left + (sc.col + 0.5) * colW;
    let startY = vpRect.top + (sc.row + 0.5) * rowH;
    if (cellEl) {
      const cRect = cellEl.getBoundingClientRect();
      if (cRect.width > 0 && cRect.height > 0) {
        startX = cRect.left + cRect.width * 0.5;
        startY = cRect.top + cRect.height * 0.5;
      }
      cellEl.classList.add('bonus-pop-source');
      sourceCells.push(cellEl);
    }

    const orb = document.createElement('div');
    orb.className = `flying-orb ${info.flyClass}`;
    orb.style.setProperty('--fly-dur', `${(flyMs / 1000).toFixed(2)}s`);
    orb.style.left = `${startX.toFixed(1)}px`;
    orb.style.top = `${startY.toFixed(1)}px`;
    document.body.appendChild(orb);
    const failTimer = setTimeout(() => orb.remove(), flyMs + 700);
    orbs.push({ orb, failTimer, startX, startY, endX: tRect.left + tRect.width * 0.5, endY: tRect.top + tRect.height * 0.5, key: sc.key, info });
  }
  if (!orbs.length) return;

  const trailTimers = [];
  const hitKeys = [...new Set(orbs.map((o) => o.key))];
  try {
    // Force layout so the browser always paints the symbol start position before flying to the vessel
    void orbs[0].orb.offsetWidth;
    for (const o of orbs) {
      o.orb.style.left = `${o.endX.toFixed(1)}px`;
      o.orb.style.top = `${o.endY.toFixed(1)}px`;
      o.orb.style.transform = 'translate(-50%, -50%) scale(0.62)';
    }

    // Spawn luminous trail sparkles along each orb's path so the flight toward the vessel is unmistakably visible
    if (!rootState.lowFx) {
      [0.33, 0.66].forEach((frac) => {
        const tid = setTimeout(() => {
          for (const o of orbs) {
            const tr = document.createElement('div');
            tr.className = 'flying-orb-trail';
            tr.style.background = o.info.color;
            tr.style.boxShadow = `0 0 10px 3px ${o.info.color}`;
            tr.style.left = `${(o.startX + (o.endX - o.startX) * frac).toFixed(1)}px`;
            tr.style.top = `${(o.startY + (o.endY - o.startY) * (frac * 0.92)).toFixed(1)}px`;
            document.body.appendChild(tr);
            setTimeout(() => tr.remove(), 350);
          }
        }, Math.round(flyMs * frac));
        trailTimers.push(tid);
      });
    }

    await sleep(flyMs + 25);
    sourceCells.forEach((el) => el.classList.remove('bonus-pop-source'));

    for (const o of orbs) {
      clearTimeout(o.failTimer);
      o.orb.remove();
      const didPop = Boolean(poppedMask & o.info.bit);
      spawnParticleBurst(o.endX, o.endY, o.info.color, didPop ? 20 : 10);
    }

    sfx.vesselShimmer();
    hitKeys.forEach((k) => dom.vessels[k].classList.add('vessel-shimmer'));
    const teaseMs = state.fastBonusOn ? 200 : Math.max(180, Math.round((poppedMask ? 400 : 300) / Math.sqrt(spd)));
    await sleep(teaseMs);
    hitKeys.forEach((k) => dom.vessels[k].classList.remove('vessel-shimmer'));

    if (poppedMask) {
      const poppedKeys = hitKeys.filter((k) => Boolean(poppedMask & FEATURE_INFO[k].bit));
      if (poppedKeys.length) {
        sfx.vesselPop();
        triggerCabinetShake();
        poppedKeys.forEach((k) => dom.vessels[k].classList.add('vessel-burst-pop'));
        await sleep(state.fastBonusOn ? 200 : 320);
        poppedKeys.forEach((k) => dom.vessels[k].classList.remove('vessel-burst-pop'));
      }
    }
  } finally {
    for (const tid of trailTimers) clearTimeout(tid);
    for (const o of orbs) { clearTimeout(o.failTimer); o.orb.remove(); }
    sourceCells.forEach((el) => el.classList.remove('bonus-pop-source'));
    hitKeys.forEach((k) => {
      if (dom.vessels[k]) dom.vessels[k].classList.remove('vessel-shimmer', 'vessel-burst-pop');
    });
  }
}


export {
  activateShopPane,
  animateHoldPostFx,
  animateHoldSpecialBeams,
  animateRelicOrbsToVessels,
  applyHoldModifierOrb,
  applyMobileControlsUI,
  applyMobileSwipesUI,
  checkAutoSmartStop,
  clearMobileBonusBanner,
  clearWorkspaceSwipeStyles,
  dismissCabinetOverlay,
  ensureMobilePlayForBonus,
  getModifierOrbSVG,
  maybeCelebrateTieredWin,
  playHoldEraSpecialFx,
  playHoldSpecialSfx,
  recordBigHit,
  recordPrestigeTierWin,
  resetBaseModeHeader,
  runMobileSwipeTransition,
  runPickARelicMiniGame,
  sampleSessionPoint,
  scheduleMobileScrollLock,
  setMobileView,
  showBonusCurtain,
  showBonusTallyCard,
  showCabinetOverlay,
  spawnHoldValuePopup,
  syncMobileBonusBanner,
  syncMobileScrollLock,
  updateSmartStopsUI,
  waitForInteractiveChoice,
};
