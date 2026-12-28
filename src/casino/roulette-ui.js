import { sfx, triggerHaptic } from '../core/audio.js';
import { dom, runtime, setText } from '../core/dom.js';
import { uiHooks } from '../core/hooks.js';
import { fmtNum, rootState, saveState } from '../core/state.js';
import { playCelebration } from '../engine/celebrations.js';
import { abortActiveSpinOrBonus, checkTrophies, showToast, triggerCabinetShake } from '../engine/fx-bounties.js';
import { clearMobileBonusBanner, scheduleMobileScrollLock } from '../engine/overlays.js';
import { hideSymbolPopover } from '../engine/reels.js';
import { closeEraPicker } from '../ui/panels.js';
import { SolisBlackjack as BJ } from './blackjack-engine.js';
import { getDailyGrandEvent } from './resort-engine.js';
import {
  RL_LIGHTNING_TIERS,
  RL_RULES,
  RL_WHEEL_COUNTS,
  getLightningById,
  getPocketColor,
  getRouletteDenoms,
  getRuleById,
  getWheelOrder,
  spinMultiWheelRoulette,
} from './roulette-engine.js';

/* =========================================================================
   XII. GRAND VIP LIGHTNING ROULETTE UI (LAYER 5b)
   ========================================================================= */

const rlRuntime = {
  phase: 'BETTING', // 'BETTING' | 'SPINNING' | 'RESULT'
  bets: {},
  spinToken: 0,
  wheelAngle: 0,
  lastResult: null,
  activeStrikes: [],
  winningKeys: new Set(),
  autoTimer: null,
};

function isRouletteBusy() {
  return rlRuntime.phase === 'SPINNING';
}

function getActiveDenom() {
  const denoms = getRouletteDenoms(rootState.blackjack?.bankBreaks || 0);
  const idx = Math.max(0, Math.min(denoms.length - 1, rootState.roulette?.chipIdx || 0));
  return denoms[idx];
}

function getTotalFeltBet() {
  let sum = 0;
  for (const v of Object.values(rlRuntime.bets)) sum += Math.max(0, Number(v) || 0);
  return sum;
}

function getTotalWager() {
  return getTotalFeltBet() * (rootState.roulette?.activeWheelCount || 1);
}

function clearAutoRebetTimer() {
  if (rlRuntime.autoTimer) {
    clearTimeout(rlRuntime.autoTimer);
    rlRuntime.autoTimer = null;
  }
}

function rlResetRuntime() {
  clearAutoRebetTimer();
  rlRuntime.spinToken++;
  rlRuntime.phase = 'BETTING';
  rlRuntime.bets = {};
  rlRuntime.lastResult = null;
  rlRuntime.activeStrikes = [];
  rlRuntime.winningKeys = new Set();
}

function enterRoulette(opts = {}) {
  const bj = rootState.blackjack;
  if (!bj?.unlocked) {
    showToast('Grand VIP Roulette Locked', 'Reach Modern Age Prestige IV and build The Quantum Spire in the Pantheon tab!');
    return;
  }
  if (uiHooks.isBlackjackBusy()) {
    showToast('Finish Current Hand', 'Complete your active Blackjack hand before switching to Roulette!');
    return;
  }
  if (uiHooks.isVideoPokerBusy()) {
    showToast('Finish Current Hand', 'Complete your active Video Poker hand before switching to Roulette!');
    return;
  }
  if (uiHooks.isBaccaratBusy()) {
    showToast('Squeeze In Progress', 'Reveal your Baccarat hand before switching to Roulette!');
    return;
  }
  if (uiHooks.isCrapsBusy()) {
    showToast('Roll In Progress', 'Wait for your Craps roll to finish before switching to Roulette!');
    return;
  }
  uiHooks.refundBlackjackPendingBets();
  uiHooks.refundCrapsPendingBets();
  if (runtime.phase !== 'IDLE') abortActiveSpinOrBonus();
  if (runtime.activeScarabEl) { runtime.activeScarabEl.remove(); runtime.activeScarabEl = null; }
  clearMobileBonusBanner();
  uiHooks.syncBlackjackMasteryChips(!opts.silent);

  rootState.inBlackjack = true;
  rootState.casinoGame = 'roulette';
  closeEraPicker();
  dom.app.classList.add('mode-blackjack');
  if (dom.bjWorkspace) dom.bjWorkspace.setAttribute('data-casino-game', 'roulette');
  dom.app.setAttribute('data-bj-mob', runtime.bjActiveMobView || 'table');
  if (dom.btnCasinoFloorBj) dom.btnCasinoFloorBj.classList.remove('active');
  if (dom.btnCasinoFloorVp) dom.btnCasinoFloorVp.classList.remove('active');
  if (dom.btnCasinoFloorRl) dom.btnCasinoFloorRl.classList.add('active');
  if (dom.btnCasinoFloorBc) dom.btnCasinoFloorBc.classList.remove('active');
  if (dom.btnCasinoFloorCr) dom.btnCasinoFloorCr.classList.remove('active');

  const needSwitch = dom.bjWorkspace?.querySelector('#bjPaneTables.active, #vpPaneMachines.active, #bcPaneTables.active, #crPaneTables.active') || !dom.bjWorkspace?.querySelector('.bj-pane.active');
  if (needSwitch && dom.bjWorkspace) {
    dom.bjWorkspace.querySelectorAll('.bj-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.bjPane === 'rlPaneTables'));
    dom.bjWorkspace.querySelectorAll('.bj-pane').forEach((p) => p.classList.toggle('active', p.id === 'rlPaneTables'));
  }
  const mobTblSpan = dom.bjMobileNav?.querySelector('[data-bj-mob="bjPaneTables"] span');
  if (mobTblSpan) mobTblSpan.textContent = 'Wheel';
  hideSymbolPopover();
  if (!opts.silent) { sfx.unlock(); sfx.chipClink(); }
  saveState();
  uiHooks.updateEraSwitcherUI();
  uiHooks.renderSharedCasinoHeader();
  renderRouletteAll();
  uiHooks.refreshCasinoSidePanels();
  uiHooks.renderResortHub();
  scheduleMobileScrollLock();
}

function buildRouletteWheelSVG(ruleId) {
  const order = getWheelOrder(ruleId);
  const n = order.length;
  const cx = 110, cy = 110, rOuter = 100, rInner = 64;
  const step = (2 * Math.PI) / n;
  const wedges = order.map((pocket, i) => {
    const a0 = i * step - Math.PI / 2 - step / 2;
    const a1 = a0 + step;
    const x0 = (cx + rOuter * Math.cos(a0)).toFixed(1);
    const y0 = (cy + rOuter * Math.sin(a0)).toFixed(1);
    const x1 = (cx + rOuter * Math.cos(a1)).toFixed(1);
    const y1 = (cy + rOuter * Math.sin(a1)).toFixed(1);
    const col = getPocketColor(pocket);
    const fill = col === 'green' ? '#0f7a44' : col === 'red' ? '#9e1c22' : '#18191e';
    const deg = (i * 360) / n;
    return `<g>
      <path d="M ${cx} ${cy} L ${x0} ${y0} A ${rOuter} ${rOuter} 0 0 1 ${x1} ${y1} Z" fill="${fill}" stroke="#d4af37" stroke-width="0.9"/>
      <g transform="rotate(${deg} ${cx} ${cy})">
        <text x="${cx}" y="22" text-anchor="middle" fill="#f8fafc" font-family="monospace" font-weight="800" font-size="${n > 37 ? '7.2' : '7.6'}">${pocket}</text>
      </g>
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 220 220" width="184" height="184" aria-hidden="true">
    <circle cx="${cx}" cy="${cy}" r="105" fill="#2d1c0c" stroke="#f6d378" stroke-width="4"/>
    ${wedges}
    <circle cx="${cx}" cy="${cy}" r="${rInner}" fill="#2c1f10" stroke="#e6c15e" stroke-width="2.5"/>
    <circle cx="${cx}" cy="${cy}" r="42" fill="#251a0f" stroke="#d4af37" stroke-width="2"/>
    <line x1="${cx - 28}" y1="${cy}" x2="${cx + 28}" y2="${cy}" stroke="#f6d378" stroke-width="4" stroke-linecap="round"/>
    <line x1="${cx}" y1="${cy - 28}" x2="${cx}" y2="${cy + 28}" stroke="#f6d378" stroke-width="4" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="10" fill="#fde047" stroke="#7c5a10" stroke-width="2"/>
  </svg>`;
}

function renderRouletteHud() {
  if (!dom.rlCabinet) return;
  const bj = rootState.blackjack;
  const rl = rootState.roulette;
  const rule = getRuleById(rl.activeRule);
  const lt = getLightningById(rl.activeLightning);
  const vip = BJ.getVipCrossEraBonuses(bj);

  setText(dom.sanctumHeaderSub, `Grand VIP Salon · Lightning Roulette · ${rule.short} · ${rl.activeWheelCount}× Wheel`);
  setText(dom.rlChipsVal, fmtNum(bj.chips, 0));
  setText(dom.rlChipsSub, vip.passiveChipsPerSec > 0
    ? `Mastery: +${fmtNum(bj.totalMasteryChipsEarned, 0)} · +${fmtNum(vip.passiveChipsPerSec, 0)}/s`
    : `Crowns: 👑 ${bj.crownTokens || 0}`);
  setText(dom.rlRuleVal, rule.short);
  setText(dom.rlRuleSub, `${rule.pockets} Pockets${rule.laPartage ? ' · 50% Zero' : ''}`);
  setText(dom.rlWheelMetaVal, `${rl.activeWheelCount}× Wheel`);
  setText(dom.rlWheelMetaSub, lt.short);
  setText(dom.rlBetTotalVal, fmtNum(getTotalWager(), 0));
  setText(dom.rlBankSub, `Bank Breaks: ${bj.bankBreaks || 0}`);
  setText(dom.rlHeaderTag, `${rule.name.toUpperCase()} · ${rl.activeWheelCount}-WHEEL`);
  if (dom.rlLightningBadge) {
    dom.rlLightningBadge.textContent = lt.id === 'supernova'
      ? '⚡ SUPERNOVA 500×'
      : lt.id === 'quantum'
        ? '⚡ QUANTUM 150×'
        : 'CLASSIC 35:1';
    dom.rlLightningBadge.className = `vp-mode-badge rl-lt-${lt.id}${rlRuntime.activeStrikes.length ? ' hot' : ''}`;
  }
}

function renderRouletteWheelAndStrikes() {
  const rl = rootState.roulette;
  if (dom.rlWheelSvg) {
    if (dom.rlWheelSvg.dataset.rule !== rl.activeRule) {
      dom.rlWheelSvg.innerHTML = buildRouletteWheelSVG(rl.activeRule);
      dom.rlWheelSvg.dataset.rule = rl.activeRule;
    }
    dom.rlWheelSvg.style.transform = `rotate(${rlRuntime.wheelAngle}deg)`;
  }

  if (dom.rlLightningBar) {
    const strikes = rlRuntime.activeStrikes;
    dom.rlLightningBar.innerHTML = strikes.length
      ? strikes.map((st) => `<span class="rl-strike-pill">⚡ ${st.pocket} · ${st.mult}×</span>`).join('')
      : `<span class="rl-strike-idle">${rl.activeLightning === 'classic' ? 'Upgrade to Quantum/Supernova for 50×–500× Lightning Strikes!' : 'Lightning Strikes arm when you press SPIN!'}</span>`;
  }

  if (dom.rlResultsStrip) {
    const res = rlRuntime.lastResult;
    if (!res) {
      dom.rlResultsStrip.innerHTML = '';
    } else {
      dom.rlResultsStrip.innerHTML = res.wheels.map((w, idx) =>
        `<div class="rl-res-chip rl-col-${w.color}${w.lightningHit ? ' hit-lt' : ''}">
          <small>W${idx + 1}</small><strong>${w.pocket}</strong>${w.lightningHit ? `<span class="rl-lt-tag">⚡${w.bestLightningMult}×</span>` : ''}
        </div>`
      ).join('');
    }
  }
}

function renderRouletteFelt() {
  if (!dom.rlFeltGrid) return;
  const rl = rootState.roulette;
  const strikeSet = new Set(rlRuntime.activeStrikes.map((s) => `n:${s.pocket}`));
  const cell = (key, label, cls = '') => {
    const bet = rlRuntime.bets[key] || 0;
    const isWin = rlRuntime.winningKeys.has(key);
    const isLt = strikeSet.has(key);
    return `<button class="rl-cell ${cls}${bet > 0 ? ' has-bet' : ''}${isWin ? ' rl-win' : ''}${isLt ? ' rl-lt' : ''}" data-rl-bet="${key}" type="button">
      <span>${label}</span>${bet > 0 ? `<em class="rl-chip-badge">${fmtNum(bet, 0)}</em>` : ''}
    </button>`;
  };

  const zeros = rl.activeRule === 'american'
    ? `<div class="rl-zeros two">${cell('n:0', '0', 'green')}${cell('n:00', '00', 'green')}</div>`
    : `<div class="rl-zeros one">${cell('n:0', '0', 'green')}</div>`;

  // Classic 3-row x 12-col layout (top row: 3,6..36; mid: 2,5..35; bot: 1,4..34)
  let numsHtml = '';
  for (const start of [3, 2, 1]) {
    for (let k = 0; k < 12; k++) {
      const n = start + k * 3;
      numsHtml += cell(`n:${n}`, String(n), getPocketColor(n));
    }
    const colIdx = start === 3 ? 3 : start === 2 ? 2 : 1;
    numsHtml += cell(`c:${colIdx}`, '2:1', 'outside');
  }

  dom.rlFeltGrid.innerHTML = `
    <div class="rl-main-row">
      ${zeros}
      <div class="rl-nums-grid">${numsHtml}</div>
    </div>
    <div class="rl-dozens-row">
      ${cell('d:1', '1st 12', 'outside')}
      ${cell('d:2', '2nd 12', 'outside')}
      ${cell('d:3', '3rd 12', 'outside')}
    </div>
    <div class="rl-outside-row">
      ${cell('o:low', '1–18', 'outside')}
      ${cell('o:even', 'EVEN', 'outside')}
      ${cell('o:red', 'RED', 'red')}
      ${cell('o:black', 'BLACK', 'black')}
      ${cell('o:odd', 'ODD', 'outside')}
      ${cell('o:high', '19–36', 'outside')}
    </div>`;

  if (dom.rlChipRack) {
    const denoms = getRouletteDenoms(rootState.blackjack?.bankBreaks || 0);
    dom.rlChipRack.innerHTML = denoms.map((v, i) =>
      `<button class="vp-denom-btn${(rl.chipIdx || 0) === i ? ' active' : ''}" data-rl-denom="${i}" type="button">${fmtNum(v, 0)}</button>`
    ).join('');
  }

  const busy = isRouletteBusy();
  const wager = getTotalWager();
  if (dom.rlSpinBtn) {
    dom.rlSpinBtn.disabled = busy || wager <= 0 || (rootState.blackjack?.chips || 0) < wager;
    dom.rlSpinBtn.textContent = busy ? 'SPINNING...' : `SPIN (${fmtNum(wager, 0)})`;
  }
  if (dom.rlAutoRebetBtn) {
    dom.rlAutoRebetBtn.textContent = rl.autoRebet ? 'Auto: ON' : 'Auto: OFF';
    dom.rlAutoRebetBtn.classList.toggle('active', Boolean(rl.autoRebet));
  }
  if (dom.rlRebuyBar) {
    const minDenom = getRouletteDenoms(rootState.blackjack?.bankBreaks || 0)[0];
    dom.rlRebuyBar.style.display = (rootState.blackjack?.chips || 0) < minDenom && wager <= 0 ? 'flex' : 'none';
  }
}

function renderRouletteSidePanels() {
  const bj = rootState.blackjack;
  const rl = rootState.roulette;
  if (!bj || !rl) return;
  const target = BJ.getBankBreakTarget(bj.bankBreaks || 0);
  const pct = Math.min(100, (bj.chips / target) * 100);
  const ready = bj.chips >= target && !isRouletteBusy() && !uiHooks.isBlackjackBusy() && !uiHooks.isVideoPokerBusy();
  setText(dom.rlBankCount, `×${bj.bankBreaks || 0}`);
  setText(dom.rlBankDesc, `Reach ${fmtNum(target)} Chips to Break the Bank — scales all VIP tables, Poker & Roulette chips!`);
  if (dom.rlBankFill) dom.rlBankFill.style.width = `${pct.toFixed(1)}%`;
  setText(dom.rlBankProgTxt, `${pct.toFixed(1)}%`);
  if (dom.rlBankBreakBtn) {
    dom.rlBankBreakBtn.disabled = !ready;
    dom.rlBankBreakBtn.textContent = ready ? 'BREAK!' : 'BREAK';
    dom.rlBankBreakBtn.classList.toggle('can-buy', ready);
  }

  if (dom.rlRulesList) {
    dom.rlRulesList.innerHTML = RL_RULES.map((r) => {
      const owned = Boolean(rl.unlockedRules[r.id]);
      const active = rl.activeRule === r.id;
      const canBuy = !owned && bj.chips >= r.unlockCost && !isRouletteBusy();
      return `<div class="bj-table-card${active ? ' active' : ''}">
        <div class="bj-table-info">
          <div class="bj-table-name">${r.name}</div>
          <div class="bj-table-sub">${r.desc}</div>
        </div>
        ${active
          ? `<button class="buy-btn" type="button" disabled>PLAYING</button>`
          : owned
            ? `<button class="buy-btn can-buy" data-rl-rule="${r.id}" type="button"${isRouletteBusy() ? ' disabled' : ''}>SELECT</button>`
            : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-rl-buy-rule="${r.id}" type="button" ${canBuy ? '' : 'disabled'}>${fmtNum(r.unlockCost, 0)}</button>`}
      </div>`;
    }).join('');
  }

  if (dom.rlWheelsList) {
    dom.rlWheelsList.innerHTML = RL_WHEEL_COUNTS.map((wc) => {
      const owned = Boolean(rl.unlockedWheelCounts[wc.count]);
      const active = rl.activeWheelCount === wc.count;
      const canBuy = !owned && bj.chips >= wc.unlockCost && !isRouletteBusy();
      return `<div class="bj-table-card${active ? ' active' : ''}">
        <div class="bj-table-info">
          <div class="bj-table-name">${wc.name}</div>
          <div class="bj-table-sub">${wc.desc}</div>
        </div>
        ${active
          ? `<button class="buy-btn" type="button" disabled>ACTIVE</button>`
          : owned
            ? `<button class="buy-btn can-buy" data-rl-wheel="${wc.count}" type="button"${isRouletteBusy() ? ' disabled' : ''}>SELECT</button>`
            : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-rl-buy-wheel="${wc.count}" type="button" ${canBuy ? '' : 'disabled'}>${fmtNum(wc.unlockCost, 0)}</button>`}
      </div>`;
    }).join('');
  }

  if (dom.rlLightningList) {
    dom.rlLightningList.innerHTML = RL_LIGHTNING_TIERS.map((lt) => {
      const owned = Boolean(rl.unlockedLightning[lt.id]);
      const active = rl.activeLightning === lt.id;
      const canBuy = !owned && bj.chips >= lt.unlockCost && !isRouletteBusy();
      return `<div class="bj-table-card${active ? ' active' : ''}${lt.id === 'supernova' ? ' vp-gold-card' : ''}">
        <div class="bj-table-info">
          <div class="bj-table-name">${lt.name}</div>
          <div class="bj-table-sub">${lt.desc}</div>
        </div>
        ${active
          ? `<button class="buy-btn" type="button" disabled>ACTIVE</button>`
          : owned
            ? `<button class="buy-btn can-buy" data-rl-light="${lt.id}" type="button"${isRouletteBusy() ? ' disabled' : ''}>SELECT</button>`
            : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-rl-buy-light="${lt.id}" type="button" ${canBuy ? '' : 'disabled'}>${fmtNum(lt.unlockCost, 0)}</button>`}
      </div>`;
    }).join('');
  }
}

function renderRouletteStats() {
  const rl = rootState.roulette;
  if (!rl) return;
  if (dom.rlStatsGrid) {
    const s = rl.stats;
    const hitPct = s.spins > 0 ? ((s.wins / s.spins) * 100).toFixed(1) + '%' : '0%';
    dom.rlStatsGrid.innerHTML = [
      ['Spins', fmtNum(s.spins, 0)],
      ['Win Rate', hitPct],
      ['Lightning Hits', fmtNum(s.lightningHits || 0, 0)],
      ['Biggest Win', fmtNum(s.biggestWin || 0, 0)],
      ['Net Profit', fmtNum(s.netProfit || 0, 0)],
    ].map(([k, v]) => `<div class="kpi-card"><div class="kpi-label">${k}</div><div class="kpi-val">${v}</div></div>`).join('');
  }
  if (dom.rlHallOfFame) {
    dom.rlHallOfFame.innerHTML = rl.bigSpins?.length
      ? rl.bigSpins.map((h, i) => `<div class="big-hit-row${h.lightning ? ' hit-jackpot' : ''}">
          <span><strong>${h.label}</strong> <small style="color:#a8a29e;">· ${h.wheels}× Wheel</small></span>
          <span class="big-hit-amt">+${fmtNum(h.payout, 0)}<button class="hof-card-btn" type="button" data-rl-card="${i}" title="Save Trophy Card PNG">📷</button></span>
        </div>`).join('')
      : `<div class="kpi-empty">No big Roulette hits recorded yet!</div>`;
  }
}

function renderRouletteAll() {
  renderRouletteHud();
  renderRouletteWheelAndStrikes();
  renderRouletteFelt();
  renderRouletteSidePanels();
  renderRouletteStats();
}

function refreshRouletteTick() {
  const bj = rootState.blackjack;
  const rl = rootState.roulette;
  if (!bj || !rl) return;
  const vip = BJ.getVipCrossEraBonuses(bj);
  setText(dom.rlChipsVal, fmtNum(bj.chips, 0));
  setText(dom.rlChipsSub, vip.passiveChipsPerSec > 0
    ? `Mastery: +${fmtNum(bj.totalMasteryChipsEarned, 0)} · +${fmtNum(vip.passiveChipsPerSec, 0)}/s`
    : `Crowns: 👑 ${bj.crownTokens || 0}`);
  const wager = getTotalWager();
  if (dom.rlSpinBtn && !isRouletteBusy()) {
    dom.rlSpinBtn.disabled = wager <= 0 || bj.chips < wager;
  }
  if (dom.rlBankBreakBtn) {
    const target = BJ.getBankBreakTarget(bj.bankBreaks || 0);
    const ready = bj.chips >= target && !isRouletteBusy() && !uiHooks.isBlackjackBusy() && !uiHooks.isVideoPokerBusy();
    dom.rlBankBreakBtn.disabled = !ready;
    dom.rlBankBreakBtn.textContent = ready ? 'BREAK!' : 'BREAK';
    dom.rlBankBreakBtn.classList.toggle('can-buy', ready);
  }
}

function rlSpin() {
  if (isRouletteBusy()) return;
  clearAutoRebetTimer();
  const bj = rootState.blackjack;
  const rl = rootState.roulette;
  const feltBet = getTotalFeltBet();
  const totalWager = feltBet * (rl.activeWheelCount || 1);
  if (feltBet <= 0) {
    showToast('Place a Bet', 'Tap numbers or outside bets on the Roulette felt first!');
    return;
  }
  if (bj.chips < totalWager) {
    showToast('Insufficient VIP Chips', `Need ${fmtNum(totalWager, 0)} Chips for ${rl.activeWheelCount}-Wheel spin.`);
    return;
  }

  sfx.unlock();
  bj.chips -= totalWager;
  rl.lastBets = { ...rlRuntime.bets };
  rlRuntime.phase = 'SPINNING';
  rlRuntime.winningKeys = new Set();
  const myToken = ++rlRuntime.spinToken;
  const vip = BJ.getVipCrossEraBonuses(bj);
  const evRl = getDailyGrandEvent();
  const res = spinMultiWheelRoulette(rlRuntime.bets, {
    ruleId: rl.activeRule,
    wheelCount: rl.activeWheelCount,
    lightningId: rl.activeLightning,
    extraStrikes: (evRl.id === 'supernovaNight' && rl.activeLightning !== 'classic') ? 1 : 0,
    vipProfitMult: vip.bjProfitMult,
  });

  const w0 = res.wheels[0];
  rlRuntime.activeStrikes = w0.strikes;
  const order = getWheelOrder(rl.activeRule);
  const pocketIdx = order.findIndex((p) => String(p) === String(w0.pocket));
  const stepDeg = 360 / order.length;
  const targetMod = (360 - (Math.max(0, pocketIdx) * stepDeg) % 360) % 360;
  const curMod = ((rlRuntime.wheelAngle % 360) + 360) % 360;
  const delta = ((targetMod - curMod) + 360) % 360;
  rlRuntime.wheelAngle += (rootState.lowFx ? 360 : 1080) + delta;

  setText(dom.rlBannerMsg, w0.strikes.length ? '⚡ LIGHTNING STRIKING...' : 'No more bets — ball in play...');
  if (dom.rlBannerMsg) dom.rlBannerMsg.className = 'vp-banner-msg gold';
  if (dom.rlWheelSvg) {
    dom.rlWheelSvg.style.transition = rootState.lowFx
      ? 'transform 0.35s ease-out'
      : 'transform 1.55s cubic-bezier(0.14, 0.85, 0.22, 1)';
  }
  renderRouletteAll();

  const waitMs = rootState.lowFx ? 380 : 1620;
  setTimeout(() => {
    if (rlRuntime.spinToken !== myToken) return;
    rlRuntime.phase = 'RESULT';
    rlRuntime.lastResult = res;
    const allWins = new Set();
    for (const w of res.wheels) for (const k of w.winningKeys) allWins.add(k);
    rlRuntime.winningKeys = allWins;

    bj.chips += res.totalReturn;
    rl.stats.spins = (rl.stats.spins || 0) + 1;
    rl.stats.netProfit = (rl.stats.netProfit || 0) + res.netProfit;
    if (res.totalReturn > totalWager) rl.stats.wins = (rl.stats.wins || 0) + 1;
    if (res.totalReturn > (rl.stats.biggestWin || 0)) rl.stats.biggestWin = res.totalReturn;
    if (res.anyLightningHit) {
      rl.stats.lightningHits = (rl.stats.lightningHits || 0) + 1;
      sfx.ascend();
      triggerHaptic('jackpot');
      playCelebration('jackpot', { era: 'blackjack' });
      triggerCabinetShake('heavy');
      showToast(`LIGHTNING ${res.peakMult}×!`, `Struck lucky number! Won +${fmtNum(res.totalReturn, 0)} VIP Chips!`);
    } else if (res.totalReturn > totalWager) {
      sfx.win(1, 2);
      triggerHaptic('win');
    } else if (res.totalReturn === 0) {
      sfx.tableLose();
    }

    if (res.anyLightningHit || res.totalReturn >= totalWager * 4) {
      uiHooks.recordResortActivity('bigWins', 1);
      rl.bigSpins.unshift({
        label: res.anyLightningHit ? `⚡ ${res.peakMult}× Strike (${w0.pocket})` : `Pocket ${w0.pocket} Hit`,
        wheels: rl.activeWheelCount,
        payout: res.totalReturn,
        lightning: res.anyLightningHit,
        ts: Date.now(),
      });
      if (rl.bigSpins.length > 20) rl.bigSpins.length = 20;
    }

    const msg = res.totalReturn > 0
      ? `${w0.pocket} (${w0.color.toUpperCase()}) — RETURNED +${fmtNum(res.totalReturn, 0)} (${res.netProfit >= 0 ? '+' : ''}${fmtNum(res.netProfit, 0)} net)`
      : `${w0.pocket} (${w0.color.toUpperCase()}) — No winning bet`;
    setText(dom.rlBannerMsg, msg);
    if (dom.rlBannerMsg) dom.rlBannerMsg.className = `vp-banner-msg ${res.anyLightningHit ? 'gold' : res.netProfit > 0 ? 'win' : 'loss'}`;

    uiHooks.recordCasinoWagerOutcome('roulette', totalWager, res.totalReturn);
    uiHooks.renderSharedCasinoHeader();
    uiHooks.recordResortActivity('rlSpins', 1, { wager: totalWager });
    if (res.totalReturn > totalWager) uiHooks.recordResortActivity('rlWins', 1);
    if (res.anyLightningHit) uiHooks.recordResortActivity('rlLightning', 1);

    checkTrophies();
    saveState();
    uiHooks.updateEraSwitcherUI();
    renderRouletteAll();
    uiHooks.refreshCasinoSidePanels();

    if (rl.autoRebet && rootState.inBlackjack && rootState.casinoGame === 'roulette' && bj.chips >= getTotalWager()) {
      rlRuntime.autoTimer = setTimeout(() => {
        if (rootState.inBlackjack && rootState.casinoGame === 'roulette' && rl.autoRebet && !isRouletteBusy()) rlSpin();
      }, 950);
    }
  }, waitMs);
}

function bindRouletteEvents() {
  if (dom.btnCasinoFloorRl) dom.btnCasinoFloorRl.addEventListener('click', () => enterRoulette());

  if (dom.rlFeltGrid) {
    dom.rlFeltGrid.addEventListener('click', (ev) => {
      if (isRouletteBusy()) return;
      const btn = ev.target.closest('[data-rl-bet]');
      if (!btn) return;
      const key = btn.dataset.rlBet;
      const chip = getActiveDenom();
      const needed = (getTotalFeltBet() + chip) * (rootState.roulette.activeWheelCount || 1);
      if (needed > rootState.blackjack.chips) {
        showToast('Insufficient Chips', 'Lower chip denomination or clear bets to add more.');
        return;
      }
      rlRuntime.bets[key] = (rlRuntime.bets[key] || 0) + chip;
      rlRuntime.winningKeys.clear();
      sfx.unlock(); sfx.chipClink();
      renderRouletteHud();
      renderRouletteFelt();
    });
  }

  if (dom.rlChipRack) {
    dom.rlChipRack.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-rl-denom]');
      if (!btn || isRouletteBusy()) return;
      rootState.roulette.chipIdx = Number(btn.dataset.rlDenom);
      sfx.safeDialClick();
      saveState();
      renderRouletteFelt();
    });
  }

  if (dom.rlClearBtn) dom.rlClearBtn.addEventListener('click', () => {
    if (isRouletteBusy()) return;
    clearAutoRebetTimer();
    rlRuntime.bets = {};
    rlRuntime.winningKeys.clear();
    renderRouletteHud();
    renderRouletteFelt();
  });

  if (dom.rlRebetBtn) dom.rlRebetBtn.addEventListener('click', () => {
    if (isRouletteBusy()) return;
    const rl = rootState.roulette;
    const filtered = {};
    let feltSum = 0;
    for (const [k, v] of Object.entries(rl.lastBets || {})) {
      if (k === 'n:00' && rl.activeRule !== 'american') continue;
      const amt = Math.max(0, Number(v) || 0);
      if (amt > 0) { filtered[k] = amt; feltSum += amt; }
    }
    if (!feltSum) return;
    const needed = feltSum * (rl.activeWheelCount || 1);
    if (needed > rootState.blackjack.chips) {
      showToast('Insufficient Chips', `Need ${fmtNum(needed, 0)} Chips to repeat that bet.`);
      return;
    }
    rlRuntime.bets = filtered;
    rlRuntime.winningKeys.clear();
    sfx.chipClink();
    renderRouletteHud();
    renderRouletteFelt();
  });

  if (dom.rlDoubleBtn) dom.rlDoubleBtn.addEventListener('click', () => {
    if (isRouletteBusy()) return;
    const felt = getTotalFeltBet();
    if (felt <= 0) return;
    if (felt * 2 * (rootState.roulette.activeWheelCount || 1) > rootState.blackjack.chips) {
      showToast('Insufficient Chips', 'Not enough chips to double the layout.');
      return;
    }
    for (const k of Object.keys(rlRuntime.bets)) rlRuntime.bets[k] *= 2;
    sfx.chipClink();
    renderRouletteHud();
    renderRouletteFelt();
  });

  if (dom.rlAutoRebetBtn) dom.rlAutoRebetBtn.addEventListener('click', () => {
    rootState.roulette.autoRebet = !rootState.roulette.autoRebet;
    if (!rootState.roulette.autoRebet) clearAutoRebetTimer();
    sfx.safeDialClick();
    saveState();
    renderRouletteFelt();
  });

  if (dom.rlSpinBtn) dom.rlSpinBtn.addEventListener('click', rlSpin);

  if (dom.rlBankBreakBtn) dom.rlBankBreakBtn.addEventListener('click', () => {
    if (isRouletteBusy() || uiHooks.isBlackjackBusy() || uiHooks.isVideoPokerBusy()) {
      showToast('Finish Current Round', 'Complete your active casino round before Breaking the Bank!');
      return;
    }
    dom.bjBankBreakBtn?.click();
  });

  if (dom.rlRebuyBtn) dom.rlRebuyBtn.addEventListener('click', () => {
    rootState.blackjack.chips += BJ.EMERGENCY_REBUY_CHIPS;
    sfx.chipClink();
    showToast('Lounge Comp!', `+${BJ.EMERGENCY_REBUY_CHIPS} VIP Chips added!`);
    saveState();
    renderRouletteAll();
    uiHooks.refreshCasinoSidePanels();
  });

  if (dom.rlPaneTables) {
    dom.rlPaneTables.addEventListener('click', (ev) => {
      if (isRouletteBusy()) return;
      const bj = rootState.blackjack;
      const rl = rootState.roulette;
      const buyR = ev.target.closest('[data-rl-buy-rule]');
      if (buyR && !buyR.disabled) {
        const r = getRuleById(buyR.dataset.rlBuyRule);
        if (bj.chips >= r.unlockCost) {
          bj.chips -= r.unlockCost; rl.unlockedRules[r.id] = true; rl.activeRule = r.id;
          rlRuntime.bets = {};
          if (r.id !== 'american' && rl.lastBets) delete rl.lastBets['n:00'];
          sfx.ascend(); showToast(`${r.name} Unlocked!`, r.desc);
          saveState(); renderRouletteAll(); uiHooks.refreshCasinoSidePanels();
        }
        return;
      }
      const selR = ev.target.closest('[data-rl-rule]');
      if (selR) {
        rl.activeRule = selR.dataset.rlRule; rlRuntime.bets = {};
        if (rl.activeRule !== 'american' && rl.lastBets) delete rl.lastBets['n:00'];
        sfx.safeDialClick(); saveState(); renderRouletteAll();
        return;
      }
      const buyW = ev.target.closest('[data-rl-buy-wheel]');
      if (buyW && !buyW.disabled) {
        const cnt = Number(buyW.dataset.rlBuyWheel);
        const wc = RL_WHEEL_COUNTS.find((x) => x.count === cnt);
        if (wc && bj.chips >= wc.unlockCost) {
          bj.chips -= wc.unlockCost; rl.unlockedWheelCounts[cnt] = true; rl.activeWheelCount = cnt;
          sfx.ascend(); checkTrophies(); showToast(`${wc.name} Unlocked!`, wc.desc);
          saveState(); renderRouletteAll(); uiHooks.refreshCasinoSidePanels();
        }
        return;
      }
      const selW = ev.target.closest('[data-rl-wheel]');
      if (selW) {
        rl.activeWheelCount = Number(selW.dataset.rlWheel);
        sfx.safeDialClick(); saveState(); renderRouletteAll();
        return;
      }
      const buyL = ev.target.closest('[data-rl-buy-light]');
      if (buyL && !buyL.disabled) {
        const lt = getLightningById(buyL.dataset.rlBuyLight);
        if (bj.chips >= lt.unlockCost) {
          bj.chips -= lt.unlockCost; rl.unlockedLightning[lt.id] = true; rl.activeLightning = lt.id;
          sfx.ascend(); showToast(`${lt.name} Unlocked!`, lt.desc);
          saveState(); renderRouletteAll(); uiHooks.refreshCasinoSidePanels();
        }
        return;
      }
      const selL = ev.target.closest('[data-rl-light]');
      if (selL) {
        rl.activeLightning = selL.dataset.rlLight; rlRuntime.activeStrikes = [];
        sfx.safeDialClick(); saveState(); renderRouletteAll();
      }
    });
  }
  if (dom.rlHallOfFame) {
    dom.rlHallOfFame.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-rl-card]');
      if (!btn) return;
      const h = rootState.roulette.bigSpins?.[Number(btn.dataset.rlCard)];
      if (h) uiHooks.exportTrophyCardPNG({ era: 'XII. VIP Roulette', label: h.label, amount: h.payout, sub: `${h.wheels}× Wheel`, ts: h.ts });
    });
  }
}

export {
  bindRouletteEvents,
  clearAutoRebetTimer,
  enterRoulette,
  isRouletteBusy,
  refreshRouletteTick,
  renderRouletteAll,
  rlResetRuntime,
  rlRuntime,
  rlSpin,
};
