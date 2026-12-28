import { sfx } from '../core/audio.js';
import { dom, runtime, setText } from '../core/dom.js';
import { LIVE_MATH, eraCfg, eraId, eraMeta, getActiveSpinSpeed, getGlobalPermMult, getStakeBase, isFastBonusUnlocked } from '../core/economy.js';
import { uiHooks } from '../core/hooks.js';
import { fmtNum, rootState, saveState, state } from '../core/state.js';
import { playCelebration, stopCelebration } from './celebrations.js';
import { TROPHY_DEFS, csprngInt } from '../math/index.js';

/* =========================================================================
   5. ROLLING BALANCE HUD, VISUAL FX, TROPHIES & TEMPLE BOUNTIES
   ========================================================================= */
function makeRunAbortedError() {
  const err = new Error('Run aborted for Prestige');
  err.name = 'RunAbortedError';
  return err;
}

function abortablePromise(executor, onAbortCleanup = null) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let cleanupFn = null;
    const runCleanup = () => {
      if (typeof cleanupFn === 'function') { try { cleanupFn(); } catch {} cleanupFn = null; }
      if (typeof onAbortCleanup === 'function') { try { onAbortCleanup(); } catch {} }
    };
    const onAbort = (err) => {
      if (settled) return;
      settled = true;
      runtime.abortRejectors.delete(onAbort);
      runCleanup();
      reject(err);
    };
    runtime.abortRejectors.add(onAbort);
    const safeResolve = (v) => {
      if (settled) return;
      settled = true;
      runtime.abortRejectors.delete(onAbort);
      resolve(v);
    };
    const safeReject = (e) => {
      if (settled) return;
      settled = true;
      runtime.abortRejectors.delete(onAbort);
      runCleanup();
      reject(e);
    };
    cleanupFn = executor(safeResolve, safeReject, () => settled);
  });
}

function getBonusMode() {
  const m = rootState.bonusMode || 'interactive';
  if (m === 'fast' && !isFastBonusUnlocked()) return 'interactive';
  return (m === 'autoWatch' || m === 'fast') ? m : 'interactive';
}
function syncFastBonusFlag() {
  state.fastBonusOn = (getBonusMode() === 'fast');
}

function cleanupTransientFx() {
  document.querySelectorAll('.flying-orb, .flying-orb-trail, .bonus-curtain, .hold-era-fx, .hold-link-svg, .hold-val-pop, .grid-win-popup').forEach((el) => el.remove());
  document.querySelectorAll('.bonus-pop-source').forEach((el) => el.classList.remove('bonus-pop-source'));
  if (dom.vessels) {
    for (const k of ['B', 'G', 'R']) {
      if (dom.vessels[k]) dom.vessels[k].classList.remove('vessel-shimmer', 'vessel-burst-pop', 'vessel-feed');
    }
  }
  stopCelebration();
}

function abortActiveSpinOrBonus() {
  runtime.runToken = (runtime.runToken || 0) + 1;
  runtime.countUpToken = (runtime.countUpToken || 0) + 1;
  const toReject = Array.from(runtime.abortRejectors);
  runtime.abortRejectors.clear();
  const abortErr = makeRunAbortedError();
  for (const fn of toReject) { try { fn(abortErr); } catch {} }
  if (runtime.overlayTimer) { clearTimeout(runtime.overlayTimer); runtime.overlayTimer = null; }
  runtime.overlayResolver = null;
  if (dom.cabinetOverlay) dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
  if (dom.ovCustomArea) dom.ovCustomArea.innerHTML = '';
  if (dom.ovBtn) dom.ovBtn.style.display = 'inline-block';
  if (dom.vaultOverlay) {
    dom.vaultOverlay.classList.remove('active', 'vault-layer2-active');
    dom.vaultOverlay.innerHTML = '';
  }
  if (dom.reelCols) {
    for (const col of dom.reelCols) {
      if (col) col.classList.remove('split-reel-locked', 'modern-center-wild-locked');
    }
  }
  if (dom.cabinetOuter) dom.cabinetOuter.classList.remove('vault-active');
  if (dom.cabinetEventFx) {
    dom.cabinetEventFx.className = 'cabinet-event-fx';
    dom.cabinetEventFx.innerHTML = '';
  }
  cleanupTransientFx();
  uiHooks.clearSuspenseVisuals();
  uiHooks.clearFxOverlay();
  uiHooks.hideCascadeMultPill();
  uiHooks.clearMobileBonusBanner();
  runtime.activeFeatureMask = 0;
  runtime.activeRuneSpots = null;
  runtime.pendingVolatility = null;
  runtime.phase = 'IDLE';
}

function sleep(ms) {
  return new Promise((resolve, reject) => {
    const onAbort = (err) => {
      clearTimeout(tid);
      runtime.abortRejectors.delete(onAbort);
      reject(err);
    };
    const tid = setTimeout(() => {
      runtime.abortRejectors.delete(onAbort);
      resolve();
    }, ms);
    runtime.abortRejectors.add(onAbort);
  });
}
function getCellHeight() {
  const col = dom.reelCols[0];
  const rows = eraMeta().rows;
  return col && col.clientHeight ? col.clientHeight / rows : (rows === 5 ? 68 : rows === 4 ? 88 : 124);
}
function getViewportCenter() {
  const r = dom.reelsViewport.getBoundingClientRect();
  return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.45 };
}

let rollingCreditsRaf = 0;
function requestRollingCreditsUpdate() {
  if (document.hidden) {
    runtime.displayCredits = state.credits;
    setText(dom.creditsVal, fmtNum(runtime.displayCredits));
    return;
  }
  if (Math.abs(state.credits - runtime.displayCredits) < 0.05) {
    runtime.displayCredits = state.credits;
    setText(dom.creditsVal, fmtNum(runtime.displayCredits));
    return;
  }
  if (rollingCreditsRaf) return;
  function step() {
    rollingCreditsRaf = 0;
    const diff = state.credits - runtime.displayCredits;
    if (Math.abs(diff) < 0.05 || document.hidden) {
      runtime.displayCredits = state.credits;
      setText(dom.creditsVal, fmtNum(runtime.displayCredits));
      return;
    }
    runtime.displayCredits += diff * 0.24;
    setText(dom.creditsVal, fmtNum(runtime.displayCredits));
    rollingCreditsRaf = requestAnimationFrame(step);
  }
  rollingCreditsRaf = requestAnimationFrame(step);
}

function startRollingCreditsLoop() {
  runtime.displayCredits = state.credits;
  setText(dom.creditsVal, fmtNum(runtime.displayCredits));
}

function applyFxModeUI() {
  const low = Boolean(rootState.lowFx);
  if (dom.app) dom.app.classList.toggle('low-fx', low);
  if (dom.btnFxMode) {
    dom.btnFxMode.textContent = low ? 'FX: Low' : 'FX: Full';
    dom.btnFxMode.classList.toggle('active', !low);
  }
}

let activeFxParticles = 0;
function getActiveFxParticles() {
  return activeFxParticles;
}
function adjustActiveFxParticles(delta) {
  activeFxParticles = Math.max(0, activeFxParticles + delta);
}
function getParticleBudget() {
  return rootState.lowFx ? 10 : 48;
}

function spawnFloatPopup(x, y, text, cls = '') {
  if (document.hidden) return;
  const el = document.createElement('div');
  el.className = 'float-popup' + (cls ? ' ' + cls : '');
  el.textContent = text;
  el.style.left = `${x + (csprngInt(32) - 16)}px`;
  el.style.top = `${y + (csprngInt(16) - 8)}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1160);
}

function spawnParticleBurst(x, y, color = '#ffe07d', count = 12) {
  if (document.hidden) return;
  const cap = Math.min(rootState.lowFx ? Math.ceil(count * 0.35) : count, Math.max(0, getParticleBudget() - activeFxParticles));
  for (let i = 0; i < cap; i++) {
    activeFxParticles++;
    const p = document.createElement('div');
    p.className = 'burst-particle';
    p.style.left = `${x}px`; p.style.top = `${y}px`;
    p.style.background = color;
    if (!rootState.lowFx) p.style.boxShadow = `0 0 8px ${color}`;
    const angle = (csprngInt(360) * Math.PI) / 180;
    const dist = 36 + csprngInt(80);
    document.body.appendChild(p);
    requestAnimationFrame(() => {
      p.style.transform = `translate(${(Math.cos(angle) * dist).toFixed(1)}px, ${(Math.sin(angle) * dist - 14).toFixed(1)}px) scale(0.25)`;
      p.style.opacity = '0';
    });
    setTimeout(() => { p.remove(); activeFxParticles = Math.max(0, activeFxParticles - 1); }, 740);
  }
}

function spawnCoinShower(count = 26) {
  if (document.hidden) return;
  const tier = count >= 45 ? 'jackpot' : count >= 30 ? 'mega' : 'big';
  const era = rootState.inBlackjack ? 'blackjack' : eraId();
  if (playCelebration(tier, { era, coinOverride: count })) return;
  const desired = rootState.lowFx ? Math.min(8, Math.ceil(count * 0.25)) : count;
  const cap = Math.min(desired, Math.max(0, getParticleBudget() - activeFxParticles));
  if (cap <= 0) return;
  const pt = getViewportCenter();
  for (let i = 0; i < cap; i++) {
    activeFxParticles++;
    const c = document.createElement('div');
    c.className = 'coin-particle';
    const sx = pt.x + (csprngInt(160) - 80), sy = pt.y + (csprngInt(40) - 20);
    c.style.left = `${sx}px`; c.style.top = `${sy}px`;
    document.body.appendChild(c);
    const dx = (csprngInt(360) - 180), dy = -120 - csprngInt(140), fallY = 140 + csprngInt(160), delay = csprngInt(240);
    setTimeout(() => {
      c.style.transform = `translate(${dx}px, ${dy}px) rotate(${csprngInt(360)}deg) scale(1.1)`;
      setTimeout(() => {
        c.style.transform = `translate(${(dx * 1.25).toFixed(0)}px, ${fallY}px) rotate(${360 + csprngInt(360)}deg) scale(0.5)`;
        c.style.opacity = '0';
      }, 320);
    }, delay);
    setTimeout(() => { c.remove(); activeFxParticles = Math.max(0, activeFxParticles - 1); }, delay + 1020);
  }
}

function triggerCabinetShake(intensity = 'med') {
  if (rootState.lowFx || document.hidden) return;
  const target = rootState.inBlackjack && dom.bjCabinet ? dom.bjCabinet : dom.cabinetOuter;
  if (!target) return;
  const cls = intensity === 'soft' ? 'cabinet-shake-soft' : intensity === 'heavy' ? 'cabinet-shake-heavy' : 'cabinet-shake';
  const durMs = intensity === 'soft' ? 300 : intensity === 'heavy' ? 580 : 400;
  target.classList.remove('cabinet-shake-soft', 'cabinet-shake', 'cabinet-shake-heavy');
  void target.offsetWidth;
  target.classList.add(cls);
  setTimeout(() => target.classList.remove(cls), durMs);
}

function showToast(title, body = '') {
  const isMob = window.innerWidth <= 820;
  const maxToasts = isMob ? 1 : 4;
  while (dom.toastStack.children.length >= maxToasts) dom.toastStack.firstChild.remove();
  const el = document.createElement('div');
  el.className = 'toast-item';
  el.innerHTML = `<strong style="color:#ffe89e;">${title}</strong>${body ? `<div style="margin-top:2px;color:#d6c3a1;">${body}</div>` : ''}`;
  el.addEventListener('click', () => el.remove());
  dom.toastStack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0'; el.style.transition = 'opacity 0.22s';
    setTimeout(() => el.remove(), 230);
  }, isMob ? 2600 : 3800);
}

function animateWinCountUp(targetAmount, durationMs = 580) {
  const tok = ++runtime.countUpToken;
  if (targetAmount <= 0) {
    dom.winTallyNum.textContent = '0';
    dom.winCalloutBar.classList.remove('has-win');
    return Promise.resolve();
  }
  const effDur = Math.max(120, Math.round(durationMs / getActiveSpinSpeed()));
  dom.winCalloutBar.classList.add('has-win');
  const start = performance.now();
  let lastTick = 0;
  return new Promise((resolve) => {
    function step(now) {
      if (tok !== runtime.countUpToken) { resolve(); return; }
      const t = Math.min(1, (now - start) / effDur);
      const eased = 1 - Math.pow(1 - t, 3);
      dom.winTallyNum.textContent = `+${fmtNum(targetAmount * eased)}`;
      if (now - lastTick > 75 && t < 0.96) { lastTick = now; sfx.coinTick(t); }
      if (t < 1) requestAnimationFrame(step);
      else { dom.winTallyNum.textContent = `+${fmtNum(targetAmount)}`; resolve(); }
    }
    requestAnimationFrame(step);
  });
}

function awardCredits(amount, opts = {}) {
  if (!Number.isFinite(amount) || amount <= 0) return;
  state.credits += amount;
  state.runCredits += amount;
  state.lifetimeCredits += amount;
  if (!opts.skipBiggest && amount > state.stats.biggestWin) state.stats.biggestWin = amount;
  runtime.recentEarnings.push({ t: performance.now(), amt: amount });
  if (opts.popup) {
    const pt = opts.x != null ? { x: opts.x, y: opts.y } : getViewportCenter();
    spawnFloatPopup(pt.x, pt.y, opts.popupText || `+${fmtNum(amount)}`, opts.popupCls || '');
  }
  requestRollingCreditsUpdate();
  checkTrophies();
}

function checkTrophies() {
  let unlockedAny = false;
  for (const t of TROPHY_DEFS) {
    if (!rootState.trophies[t.id] && t.check(state, rootState)) {
      rootState.trophies[t.id] = true;
      unlockedAny = true;
      showToast(`Trophy Unlocked: ${t.name}`, `${t.desc} (+4% All-Era Permanent Bonus!)`);
      sfx.upgrade();
    }
  }
  if (unlockedAny) { uiHooks.renderTrophies(); uiHooks.updateHud(); }
}

/* =========================================================================
   6. ERA-AWARE ACTIVE TEMPLE BOUNTIES
   ========================================================================= */
function getActiveBountyDef() {
  const pool = eraCfg().bounties;
  let def = pool.find((b) => b.id === state.bounty?.id);
  if (!def || def.minP > state.ascensions) {
    const eligible = pool.filter((b) => b.minP <= state.ascensions);
    def = eligible[0] || pool[0];
    state.bounty = { id: def.id, prog: 0 };
  }
  return def;
}

function getBountyCreditReward(def) {
  const refWays = LIVE_MATH ? (LIVE_MATH.refBaseWays || LIVE_MATH.baseWays || 0.38) : 0.38;
  const baseEv = getStakeBase() * getGlobalPermMult() * refWays;
  const mult = Math.max(4, Math.min(8, Math.round(def.multEv || 6)));
  return Math.max(40 * getGlobalPermMult(), baseEv * mult);
}

function advanceBounty(type, amt = 1) {
  if (type === 'vaults' || type === 'freeSpins' || type === 'wheelBonus' || type === 'elevators') {
    uiHooks.recordResortActivity('slotBonuses', amt);
  } else if (type === 'bigWins') {
    uiHooks.recordResortActivity('bigWins', amt);
  }
  const def = getActiveBountyDef();
  if (def.type !== type || state.bounty.prog >= def.goal) return;
  state.bounty.prog = Math.min(def.goal, state.bounty.prog + amt);
  if (state.bounty.prog >= def.goal) {
    showToast('BOUNTY COMPLETE!', `Claim "${def.text}" in the Upgrades tab!`);
    sfx.upgrade();
  }
  renderBountyCard();
  uiHooks.updateTabNotificationDots();
}

function claimBounty() {
  const def = getActiveBountyDef();
  if (state.bounty.prog < def.goal) return;
  const rewardCr = getBountyCreditReward(def);
  const pool = eraCfg().bounties;
  sfx.unlock(); sfx.scarab();
  state.stats.bounties = (state.stats.bounties || 0) + 1;
  awardCredits(rewardCr, { popup: true, popupText: `BOUNTY +${fmtNum(rewardCr)}!`, popupCls: 'big', skipBiggest: true });
  runtime.bountyBuffUntil = performance.now() + 15000;
  const eligible = pool.filter((b) => b.minP <= state.ascensions && b.id !== def.id);
  const next = eligible.length ? eligible[csprngInt(eligible.length)] : def;
  state.bounty = { id: next.id, prog: 0 };
  showToast('Bounty Claimed!', `+${fmtNum(rewardCr)} ${eraMeta().currencyShort} & 1.5× Blessing for 15s!`);
  checkTrophies();
  renderBountyCard();
  uiHooks.updateHud();
  uiHooks.updateSpinDeckUI();
  uiHooks.refreshShopAffordability();
  saveState();
}

function renderBountyCard() {
  const def = getActiveBountyDef();
  const done = state.bounty.prog >= def.goal;
  const rewardCr = getBountyCreditReward(def);
  dom.bountyCard.classList.toggle('claimable', done);
  dom.bountyTitle.textContent = def.text;
  dom.bountyReward.textContent = `+${fmtNum(rewardCr, 0)} ${eraMeta().currencyShort} · 1.5× (15s)`;
  dom.bountyFill.style.width = `${Math.min(100, (state.bounty.prog / def.goal) * 100).toFixed(1)}%`;
  dom.bountyProgText.textContent = `${state.bounty.prog}/${def.goal}`;
  dom.btnClaimBounty.style.display = done ? 'inline-block' : 'none';
  if (dom.playBountyPill) {
    dom.playBountyPill.classList.toggle('claimable', done);
    if (done) {
      setText(dom.playBountyText, def.text);
      setText(dom.playBountyReward, `CLAIM +${fmtNum(rewardCr, 0)}`);
    }
  }
  uiHooks.renderDesktopTelemetryRail();
}

function exportTrophyCardPNG(hit = {}) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 420;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 800, 420);
    grad.addColorStop(0, '#16110b');
    grad.addColorStop(0.5, '#271d10');
    grad.addColorStop(1, '#0e0a06');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 800, 420);

    ctx.strokeStyle = '#f5d061';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, 772, 392);
    ctx.strokeStyle = 'rgba(245, 208, 97, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, 752, 372);

    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('SOLIS CLICKER · HALL OF FAME SNAPSHOT', 400, 68);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(String(hit.era || eraMeta().name).toUpperCase(), 400, 102);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText(String(hit.label || 'BIG WIN!').slice(0, 32), 400, 160);

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 58px monospace';
    ctx.fillText(String(hit.amountText || (hit.amount != null ? `+${fmtNum(hit.amount)}` : '+WIN')), 400, 236);

    if (hit.sub || hit.mult) {
      ctx.fillStyle = '#86efac';
      ctx.font = 'bold 22px monospace';
      ctx.fillText(String(hit.sub || `${hit.mult}× STAKE`), 400, 278);
    }

    const chips = Array.isArray(hit.breakdown) ? hit.breakdown.slice(0, 5) : [];
    if (chips.length) {
      ctx.font = '14px monospace';
      ctx.fillStyle = '#fef08a';
      ctx.fillText(chips.map((c) => `${c.label}: ${typeof c.val === 'number' ? `${c.val.toFixed(2)}×` : c.val}`).join('  ·  ').slice(0, 95), 400, 324);
    }

    ctx.fillStyle = '#b8a68a';
    ctx.font = '13px monospace';
    ctx.fillText(new Date(hit.ts || Date.now()).toLocaleString(), 400, 368);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `solis-hit-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('Snapshot Saved!', 'Downloaded your Hall-of-Fame Trophy Card PNG.');
  } catch {
    showToast('Export Failed', 'Could not generate Trophy Card PNG in this browser.');
  }
}

export {
  abortActiveSpinOrBonus,
  abortablePromise,
  adjustActiveFxParticles,
  advanceBounty,
  animateWinCountUp,
  applyFxModeUI,
  awardCredits,
  checkTrophies,
  claimBounty,
  cleanupTransientFx,
  exportTrophyCardPNG,
  getActiveBountyDef,
  getActiveFxParticles,
  getBonusMode,
  getBountyCreditReward,
  getCellHeight,
  getParticleBudget,
  getViewportCenter,
  makeRunAbortedError,
  renderBountyCard,
  requestRollingCreditsUpdate,
  showToast,
  sleep,
  spawnCoinShower,
  spawnFloatPopup,
  spawnParticleBurst,
  startRollingCreditsLoop,
  syncFastBonusFlag,
  triggerCabinetShake,
};
