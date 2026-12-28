import { sfx, triggerHaptic } from '../core/audio.js';
import { dom, runtime, setText } from '../core/dom.js';
import { uiHooks } from '../core/hooks.js';
import { fmtNum, rootState, saveState } from '../core/state.js';
import { playCelebration } from '../engine/celebrations.js';
import { abortActiveSpinOrBonus, checkTrophies, showToast, triggerCabinetShake } from '../engine/fx-bounties.js';
import { clearMobileBonusBanner, scheduleMobileScrollLock } from '../engine/overlays.js';
import { hideSymbolPopover } from '../engine/reels.js';
import { closeEraPicker } from '../ui/panels.js';
import {
  CR_BET_DEFS,
  CR_POINT_NUMS,
  CR_TABLES,
  getCrapsDenoms,
  getCrapsTableById,
  getMaxPassOdds,
  resolveCrapsRoll,
  rollDice,
} from './craps-engine.js';
import { getDailyGrandEvent } from './resort-engine.js';

/* =========================================================================
   XIV. GRAND VIP CRAPS UI (LAYER 5)
   Twin SVG Dice · ON/OFF Point Puck · True Odds · Fire Bet Tracker
   ========================================================================= */

const crRuntime = {
  rolling: false,
  point: 0,
  bets: {},
  firePoints: [],
  shooterPts: 0,
  lastRoll: null,
  rollToken: 0,
};

function isCrapsBusy() {
  return crRuntime.rolling;
}

function getActiveDenom() {
  const denoms = getCrapsDenoms(rootState.blackjack?.bankBreaks || 0);
  const idx = Math.max(0, Math.min(denoms.length - 1, rootState.craps?.chipIdx || 0));
  return denoms[idx];
}

function getTotalWorkingBets() {
  let sum = 0;
  for (const v of Object.values(crRuntime.bets)) sum += Math.max(0, Number(v) || 0);
  return sum;
}

function refundCrapsPendingBets() {
  const sum = getTotalWorkingBets();
  if (sum > 0 && rootState.blackjack) {
    rootState.blackjack.chips += sum;
    crRuntime.bets = {};
  }
}

function crResetRuntime() {
  crRuntime.rollToken++;
  crRuntime.rolling = false;
  crRuntime.point = 0;
  crRuntime.bets = {};
  crRuntime.firePoints = [];
  crRuntime.shooterPts = 0;
  crRuntime.lastRoll = null;
}

function enterCraps(opts = {}) {
  const bj = rootState.blackjack;
  if (!bj?.unlocked) {
    showToast('Grand VIP Craps Locked', 'Reach Modern Age Prestige IV and build The Quantum Spire in the Pantheon tab!');
    return;
  }
  if (uiHooks.isBlackjackBusy()) { showToast('Finish Current Hand', 'Complete your active Blackjack hand first!'); return; }
  if (uiHooks.isVideoPokerBusy()) { showToast('Finish Current Hand', 'Complete your active Video Poker hand first!'); return; }
  if (uiHooks.isRouletteBusy()) { showToast('Spin In Progress', 'Wait for the Roulette wheel to finish!'); return; }
  if (uiHooks.isBaccaratBusy()) { showToast('Squeeze In Progress', 'Reveal your Baccarat hand first!'); return; }

  uiHooks.refundBlackjackPendingBets();
  uiHooks.stopRouletteAutoTimer();
  if (runtime.phase !== 'IDLE') abortActiveSpinOrBonus();
  if (runtime.activeScarabEl) { runtime.activeScarabEl.remove(); runtime.activeScarabEl = null; }
  clearMobileBonusBanner();
  uiHooks.syncBlackjackMasteryChips(!opts.silent);

  rootState.inBlackjack = true;
  rootState.casinoGame = 'craps';
  closeEraPicker();
  dom.app.classList.add('mode-blackjack');
  if (dom.bjWorkspace) dom.bjWorkspace.setAttribute('data-casino-game', 'craps');
  dom.app.setAttribute('data-bj-mob', runtime.bjActiveMobView || 'table');
  if (dom.btnCasinoFloorBj) dom.btnCasinoFloorBj.classList.remove('active');
  if (dom.btnCasinoFloorVp) dom.btnCasinoFloorVp.classList.remove('active');
  if (dom.btnCasinoFloorRl) dom.btnCasinoFloorRl.classList.remove('active');
  if (dom.btnCasinoFloorBc) dom.btnCasinoFloorBc.classList.remove('active');
  if (dom.btnCasinoFloorCr) dom.btnCasinoFloorCr.classList.add('active');

  const needSwitch = dom.bjWorkspace?.querySelector('#bjPaneTables.active, #vpPaneMachines.active, #rlPaneTables.active, #bcPaneTables.active') || !dom.bjWorkspace?.querySelector('.bj-pane.active');
  if (needSwitch && dom.bjWorkspace) {
    dom.bjWorkspace.querySelectorAll('.bj-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.bjPane === 'crPaneTables'));
    dom.bjWorkspace.querySelectorAll('.bj-pane').forEach((p) => p.classList.toggle('active', p.id === 'crPaneTables'));
  }
  const mobTblSpan = dom.bjMobileNav?.querySelector('[data-bj-mob="bjPaneTables"] span');
  if (mobTblSpan) mobTblSpan.textContent = 'Craps';
  hideSymbolPopover();
  if (!opts.silent) { sfx.unlock(); sfx.chipClink(); }
  saveState();
  uiHooks.updateEraSwitcherUI();
  uiHooks.renderSharedCasinoHeader();
  renderCrapsAll();
  uiHooks.refreshCasinoSidePanels();
  uiHooks.renderResortHub();
  scheduleMobileScrollLock();
}

const DIE_PIPS = {
  1: [[26, 26]],
  2: [[14, 14], [38, 38]],
  3: [[14, 14], [26, 26], [38, 38]],
  4: [[14, 14], [38, 14], [14, 38], [38, 38]],
  5: [[14, 14], [38, 14], [26, 26], [14, 38], [38, 38]],
  6: [[14, 12], [38, 12], [14, 26], [38, 26], [14, 40], [38, 40]],
};

function renderDieSVG(val = 1) {
  const pips = DIE_PIPS[val] || DIE_PIPS[1];
  return `<svg viewBox="0 0 52 52" width="52" height="52" aria-hidden="true">
    <rect x="2" y="2" width="48" height="48" rx="10" fill="#b91c1c" stroke="#fde68a" stroke-width="2.5"/>
    ${pips.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="4.5" fill="#fffdf7"/>`).join('')}
  </svg>`;
}

function renderCrapsHud() {
  if (!dom.crCabinet) return;
  const cr = rootState.craps;
  const table = getCrapsTableById(cr.activeTable);
  setText(dom.sanctumHeaderSub, `Grand VIP Salon · Craps · ${table.name}`);
  setText(dom.crTableVal, table.short);
  setText(dom.crPointVal, crRuntime.point > 0 ? `ON ${crRuntime.point}` : 'OFF');
  setText(dom.crBetTotalVal, fmtNum(getTotalWorkingBets(), 0));
  setText(dom.crHeaderTag, `${table.name.toUpperCase()}`);
  if (dom.crPhaseBadge) {
    dom.crPhaseBadge.textContent = crRuntime.point > 0 ? `POINT IS ${crRuntime.point}` : 'COME-OUT ROLL';
  }
}

function renderCrapsDiceAndFire() {
  const d1 = crRuntime.lastRoll?.d1 || 3;
  const d2 = crRuntime.lastRoll?.d2 || 4;
  if (dom.crDie1) dom.crDie1.innerHTML = renderDieSVG(d1);
  if (dom.crDie2) dom.crDie2.innerHTML = renderDieSVG(d2);
  setText(dom.crDiceTotal, crRuntime.lastRoll ? String(crRuntime.lastRoll.sum) : '—');
  const table = getCrapsTableById(rootState.craps?.activeTable);
  if (dom.crFireBar) {
    if (table.fireBet) {
      dom.crFireBar.style.display = 'flex';
      dom.crFireBar.innerHTML = `<span>🔥 FIRE BET:</span>${CR_POINT_NUMS.map((n) => `<span class="cr-fire-pip${crRuntime.firePoints.includes(n) ? ' lit' : ''}">${n}</span>`).join('')}`;
    } else {
      dom.crFireBar.style.display = 'none';
    }
  }
}

function renderCrapsFelt() {
  if (!dom.crFeltGrid) return;
  const table = getCrapsTableById(rootState.craps?.activeTable);
  const badge = (k) => (crRuntime.bets[k] ? `<em class="rl-chip-badge">${fmtNum(crRuntime.bets[k], 0)}</em>` : '');
  const oddsDisabled = !(crRuntime.point > 0 && crRuntime.bets.pass > 0);
  const maxOdds = getMaxPassOdds(crRuntime.bets.pass || 0, crRuntime.point, table.id);

  const placeRow = CR_POINT_NUMS.map((n) => {
    const k = `place${n}`;
    const isPt = crRuntime.point === n;
    const paySub = (n === 6 || n === 8) ? '7:6' : (n === 5 || n === 9) ? '7:5' : '9:5';
    return `<button type="button" class="cr-spot${isPt ? ' point-on' : ''}" data-cr-bet="${k}">${isPt ? '<span class="cr-puck">ON</span>' : ''}<span>${n}</span><small>${paySub}</small>${badge(k)}</button>`;
  }).join('');

  const lineRow = `
    <button type="button" class="cr-spot pass" data-cr-bet="pass"><span>PASS LINE</span><small>1:1</small>${badge('pass')}</button>
    <button type="button" class="cr-spot odds" data-cr-bet="passOdds" ${oddsDisabled ? 'disabled' : ''}><span>TRUE ODDS</span><small>${oddsDisabled ? 'Need Point' : `Max ${fmtNum(maxOdds, 0)}`}</small>${badge('passOdds')}</button>
    <button type="button" class="cr-spot dont" data-cr-bet="dontPass"><span>DON'T PASS</span><small>1:1</small>${badge('dontPass')}</button>
    <button type="button" class="cr-spot field" data-cr-bet="field"><span>FIELD · 2 (2:1) · 3 4 9 10 11 (1:1) · 12 (${table.triple12Field ? '3:1' : '2:1'})</span>${badge('field')}</button>
  `;

  const propRow = [
    { k: 'hard4', lbl: 'HARD 4', sub: '7:1' },
    { k: 'hard6', lbl: 'HARD 6', sub: '9:1' },
    { k: 'hard8', lbl: 'HARD 8', sub: '9:1' },
    { k: 'hard10', lbl: 'HARD 10', sub: '7:1' },
    { k: 'any7', lbl: 'ANY 7', sub: '4:1' },
    { k: 'yo11', lbl: 'YO 11', sub: '15:1' },
  ].map((p) => `<button type="button" class="cr-spot" data-cr-bet="${p.k}"><span>${p.lbl}</span><small>${p.sub}</small>${badge(p.k)}</button>`).join('');

  dom.crFeltGrid.innerHTML = `<div class="cr-row-place">${placeRow}</div><div class="cr-row-line">${lineRow}</div><div class="cr-row-props">${propRow}</div>`;
}

function renderCrapsControls() {
  const bj = rootState.blackjack;
  const cr = rootState.craps;
  const denoms = getCrapsDenoms(bj?.bankBreaks || 0);
  if (dom.crChipRack) {
    dom.crChipRack.innerHTML = denoms.map((d, i) =>
      `<button type="button" class="vp-denom-btn${i === cr.chipIdx ? ' active' : ''}" data-cr-chip="${i}">${fmtNum(d, 0)}</button>`,
    ).join('');
  }
  const working = getTotalWorkingBets();
  if (dom.crRollBtn) {
    dom.crRollBtn.disabled = crRuntime.rolling || working <= 0;
    dom.crRollBtn.textContent = crRuntime.rolling ? 'ROLLING...' : 'ROLL DICE';
  }
  if (dom.crRebuyBar) dom.crRebuyBar.style.display = (bj.chips < denoms[0] && working <= 0 && !crRuntime.rolling) ? 'flex' : 'none';
}

function renderCrapsTablesPane() {
  if (!dom.crTablesList) return;
  const bj = rootState.blackjack;
  const cr = rootState.craps;
  dom.crTablesList.innerHTML = CR_TABLES.map((t) => {
    const unlocked = Boolean(cr.unlockedTables[t.id]);
    const active = cr.activeTable === t.id;
    return `<div class="bj-table-card${active ? ' active' : ''}">
      <div class="bj-tc-head"><strong style="color:${t.accent};">${t.roman}. ${t.name}</strong><span class="bj-tc-badge">${active ? 'SEATED' : unlocked ? 'OPEN' : fmtNum(t.unlockCost, 0)}</span></div>
      <div class="bj-tc-desc">${t.desc}</div>
      <div class="bj-tc-actions">
        ${active
          ? `<button class="buy-btn" type="button" disabled>PLAYING</button>`
          : unlocked
            ? `<button class="buy-btn can-buy" type="button" data-cr-select="${t.id}">SELECT</button>`
            : `<button class="buy-btn${bj.chips >= t.unlockCost ? ' can-buy' : ''}" type="button" data-cr-unlock="${t.id}" ${bj.chips >= t.unlockCost ? '' : 'disabled'}>UNLOCK ${fmtNum(t.unlockCost, 0)}</button>`}
      </div>
    </div>`;
  }).join('');
}

function renderCrapsStats() {
  const cr = rootState.craps;
  if (dom.crStatsGrid) {
    const s = cr.stats;
    dom.crStatsGrid.innerHTML = [
      ['Total Rolls', fmtNum(s.rolls, 0)],
      ['Points Made', fmtNum(s.pointsMade, 0)],
      ['Seven-Outs', fmtNum(s.sevenOuts, 0)],
      ['Hardways Hit', fmtNum(s.hardways, 0)],
      ['Fire Bet Payouts', fmtNum(s.fireHits, 0)],
      ['Biggest Roll Win', fmtNum(s.biggestWin, 0)],
    ].map(([l, v]) => `<div class="kpi-card"><div class="kpi-label">${l}</div><div class="kpi-val">${v}</div></div>`).join('');
  }
  if (dom.crHallOfFame) {
    dom.crHallOfFame.innerHTML = (cr.bigRolls || []).length
      ? cr.bigRolls.map((h, i) => `<div class="big-hit-row"><span><strong>${h.title}</strong> · ${h.sub}</span><span style="color:#fde047;font-family:var(--font-mono);">+${fmtNum(h.amount, 0)}<button class="hof-card-btn" type="button" data-cr-card="${i}" title="Save Trophy Card PNG">📷</button></span></div>`).join('')
      : '<div class="kpi-empty">No big Craps rolls recorded yet.</div>';
  }
}

function renderCrapsAll() {
  renderCrapsHud();
  renderCrapsDiceAndFire();
  renderCrapsFelt();
  renderCrapsControls();
  renderCrapsTablesPane();
  renderCrapsStats();
}

function refreshCrapsTick() {
  if (!rootState.inBlackjack || rootState.casinoGame !== 'craps') return;
  renderCrapsHud();
  renderCrapsControls();
}

function crRollDice() {
  if (crRuntime.rolling) return;
  const working = getTotalWorkingBets();
  if (working <= 0) {
    showToast('Place a Bet', 'Tap Pass Line, Field, Place 6/8, or a Hardway first!');
    return;
  }

  sfx.unlock(); sfx.chipClink();
  triggerHaptic(18);
  const cr = rootState.craps;
  cr.lastBets = { ...crRuntime.bets };
  crRuntime.rolling = true;
  const tok = ++crRuntime.rollToken;
  if (dom.crDie1) dom.crDie1.classList.add('rolling');
  if (dom.crDie2) dom.crDie2.classList.add('rolling');
  renderCrapsControls();

  setTimeout(() => {
    if (tok !== crRuntime.rollToken) return;
    if (dom.crDie1) dom.crDie1.classList.remove('rolling');
    if (dom.crDie2) dom.crDie2.classList.remove('rolling');
    const roll = rollDice();
    const ev = getDailyGrandEvent();
    const res = resolveCrapsRoll({
      point: crRuntime.point,
      bets: crRuntime.bets,
      firePoints: crRuntime.firePoints,
      tableId: cr.activeTable,
      eventBonusMult: ev.id === 'hotShooter' ? 1.20 : 1.0,
    }, roll);

    crRuntime.lastRoll = roll;
    crRuntime.point = res.nextPoint;
    crRuntime.bets = res.nextBets;
    crRuntime.firePoints = res.nextFirePoints;
    crRuntime.rolling = false;

    if (res.totalReturned > 0) rootState.blackjack.chips += res.totalReturned;
    cr.stats.rolls = (cr.stats.rolls || 0) + 1;
    if (res.pointMade) {
      cr.stats.pointsMade = (cr.stats.pointsMade || 0) + 1;
      crRuntime.shooterPts++;
      if (crRuntime.shooterPts > (cr.stats.bestShooterPts || 0)) cr.stats.bestShooterPts = crRuntime.shooterPts;
      uiHooks.recordResortActivity('crPoints', 1);
      uiHooks.recordResortActivity('megabucksRoll', 'crPoint');
    }
    if (res.sevenOut) {
      cr.stats.sevenOuts = (cr.stats.sevenOuts || 0) + 1;
      crRuntime.shooterPts = 0;
    }
    if (res.hardwayHit) {
      cr.stats.hardways = (cr.stats.hardways || 0) + 1;
      uiHooks.recordResortActivity('megabucksRoll', 'crHardway');
    }
    if (res.firePayout > 0) {
      cr.stats.fireHits = (cr.stats.fireHits || 0) + 1;
      uiHooks.recordResortActivity('megabucksRoll', 'crFire');
    }
    cr.stats.netProfit = (cr.stats.netProfit || 0) + res.netDelta;
    if (res.totalReturned > (cr.stats.biggestWin || 0)) cr.stats.biggestWin = res.totalReturned;

    setText(dom.crBannerMsg, res.headline);
    setText(dom.crDetailMsg, res.details.length ? res.details.join(' · ') : `Point is ${crRuntime.point || 'OFF'}.`);

    if (res.firePayout > 0 || res.hardwayHit || res.totalReturned >= working * 2.5) {
      cr.bigRolls.unshift({
        title: res.headline,
        sub: res.details[0] || `Dice ${roll.d1}+${roll.d2}`,
        amount: res.totalReturned,
        ts: Date.now(),
      });
      if (cr.bigRolls.length > 20) cr.bigRolls.length = 20;
      playCelebration(res.firePayout > 0 ? 'jackpot' : 'big', { era: 'blackjack' });
      triggerCabinetShake('med');
      sfx.bigWin();
      uiHooks.recordResortActivity('bigWins', 1);
    } else if (res.totalReturned > res.totalLost) {
      sfx.win();
    }

    const settledRisk = res.totalLost + (res.totalReturned > 0 ? Math.min(working, res.totalReturned) : 0);
    if (settledRisk > 0) uiHooks.recordCasinoWagerOutcome('craps', settledRisk, res.totalReturned);
    uiHooks.recordResortActivity('crRolls', 1);
    checkTrophies();
    saveState();
    uiHooks.renderSharedCasinoHeader();
    renderCrapsAll();
  }, 420);
}

function bindCrapsEvents() {
  if (dom.btnCasinoFloorCr) dom.btnCasinoFloorCr.addEventListener('click', () => enterCraps());
  if (dom.eraBtnCraps) dom.eraBtnCraps.addEventListener('click', () => enterCraps());
  if (dom.crRollBtn) dom.crRollBtn.addEventListener('click', crRollDice);

  if (dom.crFeltGrid) {
    dom.crFeltGrid.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-cr-bet]');
      if (!btn || isCrapsBusy()) return;
      const key = btn.dataset.crBet;
      if (!CR_BET_DEFS[key]) return;
      if (key === 'passOdds') {
        if (!(crRuntime.point > 0 && crRuntime.bets.pass > 0)) return;
        const maxOdds = getMaxPassOdds(crRuntime.bets.pass, crRuntime.point, rootState.craps.activeTable);
        if ((crRuntime.bets.passOdds || 0) >= maxOdds) {
          showToast('Odds Cap Reached', `Maximum True Odds on this table is ${fmtNum(maxOdds, 0)}.`);
          return;
        }
      }
      const add = Math.min(
        getActiveDenom(),
        key === 'passOdds' ? Math.max(0, getMaxPassOdds(crRuntime.bets.pass, crRuntime.point, rootState.craps.activeTable) - (crRuntime.bets.passOdds || 0)) : Infinity,
      );
      if (add <= 0 || add > rootState.blackjack.chips) {
        showToast('Insufficient Chips', 'Lower your chip denomination or add chips.');
        return;
      }
      rootState.blackjack.chips -= add;
      crRuntime.bets[key] = (crRuntime.bets[key] || 0) + add;
      sfx.chipClink();
      uiHooks.renderSharedCasinoHeader();
      renderCrapsAll();
    });
  }

  if (dom.crChipRack) {
    dom.crChipRack.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-cr-chip]');
      if (!btn) return;
      rootState.craps.chipIdx = Number(btn.dataset.crChip) || 0;
      sfx.chipClink();
      renderCrapsControls();
    });
  }

  if (dom.crClearBtn) dom.crClearBtn.addEventListener('click', () => {
    if (isCrapsBusy()) return;
    refundCrapsPendingBets();
    uiHooks.renderSharedCasinoHeader();
    renderCrapsAll();
  });

  if (dom.crRebetBtn) dom.crRebetBtn.addEventListener('click', () => {
    if (isCrapsBusy()) return;
    const prev = rootState.craps.lastBets || {};
    let sum = 0;
    for (const [k, v] of Object.entries(prev)) {
      if (k === 'passOdds' && !(crRuntime.point > 0)) continue;
      sum += Math.max(0, Number(v) || 0);
    }
    if (sum <= 0 || sum > rootState.blackjack.chips) {
      showToast('Cannot Rebet', sum <= 0 ? 'No previous Craps bets to repeat.' : 'Not enough VIP Chips.');
      return;
    }
    rootState.blackjack.chips -= sum;
    for (const [k, v] of Object.entries(prev)) {
      if (k === 'passOdds' && !(crRuntime.point > 0)) continue;
      crRuntime.bets[k] = (crRuntime.bets[k] || 0) + Math.round(Number(v) || 0);
    }
    sfx.chipClink();
    uiHooks.renderSharedCasinoHeader();
    renderCrapsAll();
  });

  if (dom.crDoubleBtn) dom.crDoubleBtn.addEventListener('click', () => {
    if (isCrapsBusy()) return;
    const working = getTotalWorkingBets();
    if (working <= 0 || working > rootState.blackjack.chips) return;
    rootState.blackjack.chips -= working;
    for (const k of Object.keys(crRuntime.bets)) crRuntime.bets[k] *= 2;
    sfx.chipClink();
    uiHooks.renderSharedCasinoHeader();
    renderCrapsAll();
  });

  if (dom.crRebuyBtn) dom.crRebuyBtn.addEventListener('click', () => {
    if (isCrapsBusy()) return;
    rootState.blackjack.chips += 100;
    showToast('Lounge Comp!', '+100 VIP Chips granted.');
    saveState();
    uiHooks.renderSharedCasinoHeader();
    renderCrapsControls();
  });

  if (dom.crTablesList) {
    dom.crTablesList.addEventListener('click', (ev) => {
      const sel = ev.target.closest('[data-cr-select]');
      const unl = ev.target.closest('[data-cr-unlock]');
      if (isCrapsBusy()) return;
      if (sel) {
        rootState.craps.activeTable = sel.dataset.crSelect;
        saveState();
        renderCrapsAll();
      } else if (unl) {
        const def = getCrapsTableById(unl.dataset.crUnlock);
        if (rootState.blackjack.chips >= def.unlockCost) {
          rootState.blackjack.chips -= def.unlockCost;
          rootState.craps.unlockedTables[def.id] = true;
          rootState.craps.activeTable = def.id;
          sfx.upgrade();
          showToast('Craps Table Unlocked!', def.name);
          saveState();
          uiHooks.renderSharedCasinoHeader();
          renderCrapsAll();
        }
      }
    });
  }

  if (dom.crHallOfFame) {
    dom.crHallOfFame.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-cr-card]');
      if (!btn) return;
      const h = rootState.craps.bigRolls?.[Number(btn.dataset.crCard)];
      if (h) uiHooks.exportTrophyCardPNG({ era: 'XIV. VIP Craps', label: h.title, amount: h.amount, sub: h.sub, ts: h.ts });
    });
  }
}

export {
  bindCrapsEvents,
  crResetRuntime,
  crRollDice,
  enterCraps,
  isCrapsBusy,
  refreshCrapsTick,
  refundCrapsPendingBets,
  renderCrapsAll,
  renderCrapsStats,
};
