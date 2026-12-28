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
  BC_BETS,
  BC_SUIT_COLOR,
  BC_SUIT_GLYPH,
  BC_TABLES,
  buildBaccaratRoads,
  cardKey,
  createBaccaratShoe,
  dealBaccaratRound,
  getBaccaratDenoms,
  getBaccaratTableById,
} from './baccarat-engine.js';
import { getDailyGrandEvent } from './resort-engine.js';

/* =========================================================================
   XIII. GRAND VIP BACCARAT UI (LAYER 5)
   Interactive Corner-Peel Card Squeeze · Bead Plate & Big Road
   ========================================================================= */

const bcRuntime = {
  phase: 'BETTING', // 'BETTING' | 'SQUEEZE' | 'RESULT'
  shoe: createBaccaratShoe(8),
  bets: {},
  pendingRound: null,
  lastRound: null,
  roundToken: 0,
  winningSpots: new Set(),
};

function isBaccaratBusy() {
  return bcRuntime.phase === 'SQUEEZE';
}

function getActiveDenom() {
  const denoms = getBaccaratDenoms(rootState.blackjack?.bankBreaks || 0);
  const idx = Math.max(0, Math.min(denoms.length - 1, rootState.baccarat?.chipIdx || 0));
  return denoms[idx];
}

function getTotalBaseBet() {
  let sum = 0;
  for (const v of Object.values(bcRuntime.bets)) sum += Math.max(0, Number(v) || 0);
  return sum;
}

function getTotalWagerWithFee() {
  const base = getTotalBaseBet();
  const table = getBaccaratTableById(rootState.baccarat?.activeTable);
  return base + (table.feeRate > 0 ? Math.round(base * table.feeRate) : 0);
}

function bcResetRuntime() {
  bcRuntime.roundToken++;
  bcRuntime.phase = 'BETTING';
  bcRuntime.bets = {};
  bcRuntime.pendingRound = null;
  bcRuntime.lastRound = null;
  bcRuntime.winningSpots = new Set();
  bcRuntime.shoe = createBaccaratShoe(8);
}

function enterBaccarat(opts = {}) {
  const bj = rootState.blackjack;
  if (!bj?.unlocked) {
    showToast('Grand VIP Baccarat Locked', 'Reach Modern Age Prestige IV and build The Quantum Spire in the Pantheon tab!');
    return;
  }
  if (uiHooks.isBlackjackBusy()) { showToast('Finish Current Hand', 'Complete your active Blackjack hand first!'); return; }
  if (uiHooks.isVideoPokerBusy()) { showToast('Finish Current Hand', 'Complete your active Video Poker hand first!'); return; }
  if (uiHooks.isRouletteBusy()) { showToast('Spin In Progress', 'Wait for the Roulette wheel to finish!'); return; }
  if (uiHooks.isCrapsBusy()) { showToast('Roll In Progress', 'Wait for the Craps roll to finish!'); return; }

  uiHooks.refundBlackjackPendingBets();
  uiHooks.refundCrapsPendingBets();
  uiHooks.stopRouletteAutoTimer();
  if (runtime.phase !== 'IDLE') abortActiveSpinOrBonus();
  if (runtime.activeScarabEl) { runtime.activeScarabEl.remove(); runtime.activeScarabEl = null; }
  clearMobileBonusBanner();
  uiHooks.syncBlackjackMasteryChips(!opts.silent);

  rootState.inBlackjack = true;
  rootState.casinoGame = 'baccarat';
  closeEraPicker();
  dom.app.classList.add('mode-blackjack');
  if (dom.bjWorkspace) dom.bjWorkspace.setAttribute('data-casino-game', 'baccarat');
  dom.app.setAttribute('data-bj-mob', runtime.bjActiveMobView || 'table');
  if (dom.btnCasinoFloorBj) dom.btnCasinoFloorBj.classList.remove('active');
  if (dom.btnCasinoFloorVp) dom.btnCasinoFloorVp.classList.remove('active');
  if (dom.btnCasinoFloorRl) dom.btnCasinoFloorRl.classList.remove('active');
  if (dom.btnCasinoFloorBc) dom.btnCasinoFloorBc.classList.add('active');
  if (dom.btnCasinoFloorCr) dom.btnCasinoFloorCr.classList.remove('active');

  const needSwitch = dom.bjWorkspace?.querySelector('#bjPaneTables.active, #vpPaneMachines.active, #rlPaneTables.active, #crPaneTables.active') || !dom.bjWorkspace?.querySelector('.bj-pane.active');
  if (needSwitch && dom.bjWorkspace) {
    dom.bjWorkspace.querySelectorAll('.bj-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.bjPane === 'bcPaneTables'));
    dom.bjWorkspace.querySelectorAll('.bj-pane').forEach((p) => p.classList.toggle('active', p.id === 'bcPaneTables'));
  }
  const mobTblSpan = dom.bjMobileNav?.querySelector('[data-bj-mob="bjPaneTables"] span');
  if (mobTblSpan) mobTblSpan.textContent = 'Salons';
  hideSymbolPopover();
  if (!opts.silent) { sfx.unlock(); sfx.chipClink(); }
  saveState();
  uiHooks.updateEraSwitcherUI();
  uiHooks.renderSharedCasinoHeader();
  renderBaccaratAll();
  uiHooks.refreshCasinoSidePanels();
  uiHooks.renderResortHub();
  scheduleMobileScrollLock();
}

function renderCardHtml(card, opts = {}) {
  if (opts.hidden) {
    return `<div class="bc-card back${opts.squeeze ? ' squeeze-peel' : ''}" data-squeeze-card="1" title="${opts.squeeze ? 'Tap to Squeeze & Reveal' : ''}">♦</div>`;
  }
  const color = BC_SUIT_COLOR[card.s] || '#0f172a';
  const glyph = BC_SUIT_GLYPH[card.s] || '♠';
  const ltCls = opts.ltHit ? ' lt-hit' : '';
  return `<div class="bc-card${ltCls}" style="color:${color};"><span>${card.r}</span><span class="bc-card-mid">${glyph}</span><span style="align-self:flex-end;">${card.r}</span></div>`;
}

function renderBaccaratHud() {
  if (!dom.bcCabinet) return;
  const bc = rootState.baccarat;
  const table = getBaccaratTableById(bc.activeTable);
  setText(dom.sanctumHeaderSub, `Grand VIP Salon · Baccarat · ${table.name}`);
  setText(dom.bcTableVal, table.short);
  setText(dom.bcShoeVal, String(bcRuntime.shoe.length));
  setText(dom.bcBetTotalVal, fmtNum(getTotalWagerWithFee(), 0));
  setText(dom.bcHeaderTag, `${table.name.toUpperCase()} · 8-DECK`);
  if (dom.bcSqueezeBadge) {
    dom.bcSqueezeBadge.textContent = bc.squeezeOn ? 'SQUEEZE ON' : 'TURBO DEAL';
  }
  if (dom.bcSqueezeToggle) {
    dom.bcSqueezeToggle.textContent = `Squeeze: ${bc.squeezeOn ? 'ON' : 'OFF'}`;
  }
}

function renderBaccaratTable() {
  const rnd = bcRuntime.phase === 'SQUEEZE' ? bcRuntime.pendingRound : bcRuntime.lastRound;
  const isSqueeze = bcRuntime.phase === 'SQUEEZE';
  const ltKeys = new Set((rnd?.lightningCards || []).map((c) => c.key));

  if (dom.bcLightningBar) {
    const cards = rnd?.lightningCards || [];
    const table = getBaccaratTableById(rootState.baccarat?.activeTable);
    dom.bcLightningBar.innerHTML = cards.length
      ? cards.map((c) => `<span class="rl-strike-pill">⚡ ${c.r}${BC_SUIT_GLYPH[c.s]} · ${c.mult}×</span>`).join('')
      : `<span class="rl-strike-idle">${table.lightning ? 'Lightning Cards draw on DEAL (2×–8×)!' : table.desc}</span>`;
  }

  if (dom.bcPlayerCards && dom.bcBankerCards) {
    if (!rnd) {
      dom.bcPlayerCards.innerHTML = '';
      dom.bcBankerCards.innerHTML = '';
      setText(dom.bcPlayerTotal, '—');
      setText(dom.bcBankerTotal, '—');
    } else {
      dom.bcPlayerCards.innerHTML = rnd.playerCards.map((c, idx) =>
        renderCardHtml(c, { hidden: isSqueeze && idx >= 1, squeeze: isSqueeze && idx === rnd.playerCards.length - 1, ltHit: ltKeys.has(cardKey(c)) }),
      ).join('');
      dom.bcBankerCards.innerHTML = rnd.bankerCards.map((c, idx) =>
        renderCardHtml(c, { hidden: isSqueeze && idx >= 1, squeeze: isSqueeze && idx === rnd.bankerCards.length - 1, ltHit: ltKeys.has(cardKey(c)) }),
      ).join('');
      setText(dom.bcPlayerTotal, isSqueeze ? '?' : String(rnd.pTotal));
      setText(dom.bcBankerTotal, isSqueeze ? '?' : String(rnd.bTotal));
    }
  }

  if (dom.bcSqueezePrompt) dom.bcSqueezePrompt.style.display = isSqueeze ? 'flex' : 'none';

  if (dom.bcBetGrid) {
    const mainSpots = [
      { id: 'player', cls: 'player', label: 'PLAYER', sub: '1:1' },
      { id: 'tie', cls: 'tie', label: 'TIE', sub: '8:1' },
      { id: 'banker', cls: 'banker', label: 'BANKER', sub: getBaccaratTableById(rootState.baccarat?.activeTable).commission > 0 ? '0.95:1' : '1:1 No Comm' },
    ];
    const sideSpots = [
      { id: 'ppair', label: 'P PAIR', sub: '11:1' },
      { id: 'bpair', label: 'B PAIR', sub: '11:1' },
      { id: 'dragon7', label: 'DRAGON 7', sub: '40:1' },
      { id: 'panda8', label: 'PANDA 8', sub: '25:1' },
    ];
    const badge = (id) => (bcRuntime.bets[id] ? `<em class="rl-chip-badge">${fmtNum(bcRuntime.bets[id], 0)}</em>` : '');
    const winCls = (id) => (bcRuntime.winningSpots.has(id) ? ' bc-win' : '');
    dom.bcBetGrid.innerHTML = mainSpots.map((s) =>
      `<button type="button" class="bc-spot ${s.cls}${winCls(s.id)}" data-bc-bet="${s.id}"><span>${s.label}</span><small>${s.sub}</small>${badge(s.id)}</button>`,
    ).join('') + `<div class="bc-side-row">${sideSpots.map((s) =>
      `<button type="button" class="bc-spot side${winCls(s.id)}" data-bc-bet="${s.id}"><span>${s.label}</span><small>${s.sub}</small>${badge(s.id)}</button>`,
    ).join('')}</div>`;
  }

  // Scoreboard Roads
  const roads = buildBaccaratRoads(rootState.baccarat?.history || []);
  if (dom.bcBeadGrid) {
    dom.bcBeadGrid.innerHTML = roads.bead.map((b) => `<span class="bc-bead ${b.w}" title="${b.w === 'P' ? 'Player' : b.w === 'B' ? 'Banker' : 'Tie'}">${b.w}</span>`).join('');
  }
  if (dom.bcBigRoadGrid) {
    dom.bcBigRoadGrid.innerHTML = roads.bigRoad.map((col) =>
      `<div class="bc-br-col">${col.map((cell) => `<span class="bc-br-cell ${cell.w}">${cell.ties > 0 ? cell.ties : ''}</span>`).join('')}</div>`,
    ).join('');
  }
}

function renderBaccaratControls() {
  const bj = rootState.blackjack;
  const bc = rootState.baccarat;
  const denoms = getBaccaratDenoms(bj?.bankBreaks || 0);
  if (dom.bcChipRack) {
    dom.bcChipRack.innerHTML = denoms.map((d, i) =>
      `<button type="button" class="vp-denom-btn${i === bc.chipIdx ? ' active' : ''}" data-bc-chip="${i}">${fmtNum(d, 0)}</button>`,
    ).join('');
  }
  const wager = getTotalWagerWithFee();
  const busy = isBaccaratBusy();
  if (dom.bcDealBtn) {
    dom.bcDealBtn.disabled = busy || wager <= 0 || bj.chips < wager;
    dom.bcDealBtn.textContent = busy ? 'SQUEEZING...' : `DEAL (${fmtNum(wager, 0)})`;
  }
  if (dom.bcRebuyBar) dom.bcRebuyBar.style.display = (bj.chips < denoms[0] && !busy) ? 'flex' : 'none';
}

function renderBaccaratTablesPane() {
  if (!dom.bcTablesList) return;
  const bj = rootState.blackjack;
  const bc = rootState.baccarat;
  dom.bcTablesList.innerHTML = BC_TABLES.map((t) => {
    const unlocked = Boolean(bc.unlockedTables[t.id]);
    const active = bc.activeTable === t.id;
    return `<div class="bj-table-card${active ? ' active' : ''}">
      <div class="bj-tc-head"><strong style="color:${t.accent};">${t.roman}. ${t.name}</strong><span class="bj-tc-badge">${active ? 'SEATED' : unlocked ? 'OPEN' : fmtNum(t.unlockCost, 0)}</span></div>
      <div class="bj-tc-desc">${t.desc}</div>
      <div class="bj-tc-actions">
        ${active
          ? `<button class="buy-btn" type="button" disabled>PLAYING</button>`
          : unlocked
            ? `<button class="buy-btn can-buy" type="button" data-bc-select="${t.id}">SELECT</button>`
            : `<button class="buy-btn${bj.chips >= t.unlockCost ? ' can-buy' : ''}" type="button" data-bc-unlock="${t.id}" ${bj.chips >= t.unlockCost ? '' : 'disabled'}>UNLOCK ${fmtNum(t.unlockCost, 0)}</button>`}
      </div>
    </div>`;
  }).join('');
}

function renderBaccaratStats() {
  const bc = rootState.baccarat;
  if (dom.bcStatsGrid) {
    const s = bc.stats;
    dom.bcStatsGrid.innerHTML = [
      ['Hands Played', fmtNum(s.hands, 0)],
      ['Wins / Ties', `${fmtNum(s.wins, 0)} / ${fmtNum(s.ties, 0)}`],
      ['Naturals', fmtNum(s.naturals, 0)],
      ['Dragon 7 / Panda 8', `${fmtNum(s.dragon7s, 0)} / ${fmtNum(s.panda8s, 0)}`],
      ['Lightning Hits', fmtNum(s.lightningHits, 0)],
      ['Biggest Win', fmtNum(s.biggestWin, 0)],
    ].map(([l, v]) => `<div class="kpi-card"><div class="kpi-label">${l}</div><div class="kpi-val">${v}</div></div>`).join('');
  }
  if (dom.bcHallOfFame) {
    dom.bcHallOfFame.innerHTML = (bc.bigHands || []).length
      ? bc.bigHands.map((h, i) => `<div class="big-hit-row"><span><strong>${h.title}</strong> · ${h.sub}</span><span style="color:#fde047;font-family:var(--font-mono);">+${fmtNum(h.amount, 0)}<button class="hof-card-btn" type="button" data-bc-card="${i}" title="Save Trophy Card PNG">📷</button></span></div>`).join('')
      : '<div class="kpi-empty">No big Baccarat hands recorded yet.</div>';
  }
}

function renderBaccaratAll() {
  renderBaccaratHud();
  renderBaccaratTable();
  renderBaccaratControls();
  renderBaccaratTablesPane();
  renderBaccaratStats();
}

function refreshBaccaratTick() {
  if (!rootState.inBlackjack || rootState.casinoGame !== 'baccarat') return;
  renderBaccaratHud();
  renderBaccaratControls();
}

function settleBaccaratRound(res) {
  const bj = rootState.blackjack;
  const bc = rootState.baccarat;
  bj.chips += res.totalReturn;

  bc.stats.hands = (bc.stats.hands || 0) + 1;
  if (res.totalReturn > res.totalWager) bc.stats.wins = (bc.stats.wins || 0) + 1;
  if (res.winner === 'T') bc.stats.ties = (bc.stats.ties || 0) + 1;
  if (res.isNatural) bc.stats.naturals = (bc.stats.naturals || 0) + 1;
  if (res.isDragon7) bc.stats.dragon7s = (bc.stats.dragon7s || 0) + 1;
  if (res.isPanda8) bc.stats.panda8s = (bc.stats.panda8s || 0) + 1;
  if (res.hitLightningMult > 1 && res.totalReturn > res.totalWager) bc.stats.lightningHits = (bc.stats.lightningHits || 0) + 1;
  bc.stats.netProfit = (bc.stats.netProfit || 0) + res.netProfit;
  if (res.totalReturn > (bc.stats.biggestWin || 0)) bc.stats.biggestWin = res.totalReturn;

  bc.history.push({ w: res.winner, pp: res.pPair, bp: res.bPair, n: res.isNatural, d7: res.isDragon7, p8: res.isPanda8 });
  if (bc.history.length > 60) bc.history = bc.history.slice(-60);

  bcRuntime.winningSpots = new Set();
  if (res.winner === 'P') bcRuntime.winningSpots.add('player');
  if (res.winner === 'B') bcRuntime.winningSpots.add('banker');
  if (res.winner === 'T') bcRuntime.winningSpots.add('tie');
  if (res.isDragon7) bcRuntime.winningSpots.add('dragon7');
  if (res.isPanda8) bcRuntime.winningSpots.add('panda8');
  if (res.pPair) bcRuntime.winningSpots.add('ppair');
  if (res.bPair) bcRuntime.winningSpots.add('bpair');

  const winLabel = res.winner === 'P' ? 'PLAYER WINS' : res.winner === 'B' ? 'BANKER WINS' : 'TIE GAME';
  const tags = [];
  if (res.isNatural) tags.push('NATURAL');
  if (res.isDragon7) tags.push('DRAGON 7');
  if (res.isPanda8) tags.push('PANDA 8');
  if (res.hitLightningMult > 1) tags.push(`⚡${res.hitLightningMult}×`);
  setText(dom.bcBannerMsg, `${winLabel} (${res.pTotal}–${res.bTotal})${tags.length ? ` · ${tags.join(' ')}` : ''} — ${res.netProfit >= 0 ? `+${fmtNum(res.netProfit, 0)}` : fmtNum(res.netProfit, 0)} net`);

  if (res.totalReturn >= res.totalWager * 3 || res.isDragon7 || res.isPanda8 || res.hitLightningMult >= 4) {
    bc.bigHands.unshift({
      title: `${winLabel}${tags.length ? ` · ${tags[0]}` : ''}`,
      sub: `${res.pTotal}–${res.bTotal} on ${fmtNum(res.totalWager, 0)} bet`,
      amount: res.totalReturn,
      ts: Date.now(),
    });
    if (bc.bigHands.length > 20) bc.bigHands.length = 20;
    playCelebration(res.totalReturn >= res.totalWager * 10 ? 'jackpot' : 'big', { era: 'blackjack' });
    triggerCabinetShake('med');
    sfx.bigWin();
    uiHooks.recordResortActivity('bigWins', 1);
  } else if (res.totalReturn > res.totalWager) {
    sfx.win();
  }

  uiHooks.recordCasinoWagerOutcome('baccarat', res.totalWager, res.totalReturn);
  uiHooks.recordResortActivity('bcHands', 1);
  if (res.totalReturn > res.totalWager) uiHooks.recordResortActivity('bcWins', 1);
  if (res.isDragon7 || res.isPanda8) uiHooks.recordResortActivity('megabucksRoll', 'bcDragonPanda');
  else if (res.isNatural) uiHooks.recordResortActivity('megabucksRoll', 'bcNatural');

  bcRuntime.lastRound = res;
  bcRuntime.pendingRound = null;
  bcRuntime.phase = 'RESULT';
  checkTrophies();
  saveState();
  uiHooks.renderSharedCasinoHeader();
  renderBaccaratAll();
}

function bcDealOrReveal() {
  if (bcRuntime.phase === 'SQUEEZE' && bcRuntime.pendingRound) {
    sfx.chipClink();
    triggerHaptic(18);
    settleBaccaratRound(bcRuntime.pendingRound);
    return;
  }
  const bj = rootState.blackjack;
  const bc = rootState.baccarat;
  const base = getTotalBaseBet();
  if (base <= 0) {
    showToast('Place a Bet', 'Tap Player, Banker, Tie, or a Side Bet first!');
    return;
  }
  const totalWager = getTotalWagerWithFee();
  if (bj.chips < totalWager) {
    showToast('Insufficient Chips', `Need ${fmtNum(totalWager, 0)} VIP Chips (includes table fee if Lightning).`);
    return;
  }

  sfx.unlock(); sfx.chipClink();
  triggerHaptic(14);
  bj.chips -= totalWager;
  bc.lastBets = { ...bcRuntime.bets };
  const ev = getDailyGrandEvent();
  const res = dealBaccaratRound(bcRuntime.shoe, bcRuntime.bets, bc.activeTable, {
    eventBonusMult: ev.id === 'macauSqueeze' ? 1.20 : 1.0,
  });

  if (bc.squeezeOn) {
    bcRuntime.pendingRound = res;
    bcRuntime.phase = 'SQUEEZE';
    bcRuntime.winningSpots = new Set();
    setText(dom.bcBannerMsg, 'Cards dealt! Tap the glowing card or SQUEEZE button to peel & reveal!');
    uiHooks.renderSharedCasinoHeader();
    renderBaccaratAll();
  } else {
    settleBaccaratRound(res);
  }
}

function bindBaccaratEvents() {
  if (dom.btnCasinoFloorBc) dom.btnCasinoFloorBc.addEventListener('click', () => enterBaccarat());
  if (dom.eraBtnBaccarat) dom.eraBtnBaccarat.addEventListener('click', () => enterBaccarat());
  if (dom.bcDealBtn) dom.bcDealBtn.addEventListener('click', bcDealOrReveal);
  if (dom.btnBcSqueezeReveal) dom.btnBcSqueezeReveal.addEventListener('click', bcDealOrReveal);

  if (dom.bcPlayerCards) {
    dom.bcPlayerCards.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-squeeze-card]')) bcDealOrReveal();
    });
  }
  if (dom.bcBankerCards) {
    dom.bcBankerCards.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-squeeze-card]')) bcDealOrReveal();
    });
  }

  if (dom.bcBetGrid) {
    dom.bcBetGrid.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-bc-bet]');
      if (!btn || isBaccaratBusy()) return;
      const key = btn.dataset.bcBet;
      if (!BC_BETS[key]) return;
      const add = getActiveDenom();
      const nextBase = getTotalBaseBet() + add;
      const table = getBaccaratTableById(rootState.baccarat?.activeTable);
      const nextTotal = nextBase + (table.feeRate > 0 ? Math.round(nextBase * table.feeRate) : 0);
      if (nextTotal > rootState.blackjack.chips) {
        showToast('Insufficient Chips', 'Lower your chip denomination to fit this bet.');
        return;
      }
      sfx.chipClink();
      bcRuntime.bets[key] = (bcRuntime.bets[key] || 0) + add;
      bcRuntime.winningSpots = new Set();
      renderBaccaratAll();
    });
  }

  if (dom.bcChipRack) {
    dom.bcChipRack.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-bc-chip]');
      if (!btn) return;
      rootState.baccarat.chipIdx = Number(btn.dataset.bcChip) || 0;
      sfx.chipClink();
      renderBaccaratControls();
    });
  }

  if (dom.bcClearBtn) dom.bcClearBtn.addEventListener('click', () => {
    if (isBaccaratBusy()) return;
    bcRuntime.bets = {};
    bcRuntime.winningSpots = new Set();
    renderBaccaratAll();
  });

  if (dom.bcRebetBtn) dom.bcRebetBtn.addEventListener('click', () => {
    if (isBaccaratBusy()) return;
    const prev = rootState.baccarat.lastBets || {};
    let sum = 0;
    for (const v of Object.values(prev)) sum += Math.max(0, Number(v) || 0);
    const table = getBaccaratTableById(rootState.baccarat?.activeTable);
    const total = sum + (table.feeRate > 0 ? Math.round(sum * table.feeRate) : 0);
    if (sum <= 0 || total > rootState.blackjack.chips) {
      showToast('Cannot Rebet', sum <= 0 ? 'No previous Baccarat wager found.' : 'Not enough VIP Chips to repeat that bet.');
      return;
    }
    bcRuntime.bets = { ...prev };
    sfx.chipClink();
    renderBaccaratAll();
  });

  if (dom.bcDoubleBtn) dom.bcDoubleBtn.addEventListener('click', () => {
    if (isBaccaratBusy()) return;
    const base = getTotalBaseBet();
    const table = getBaccaratTableById(rootState.baccarat?.activeTable);
    const nextTotal = base * 2 + (table.feeRate > 0 ? Math.round(base * 2 * table.feeRate) : 0);
    if (base <= 0 || nextTotal > rootState.blackjack.chips) return;
    for (const k of Object.keys(bcRuntime.bets)) bcRuntime.bets[k] *= 2;
    sfx.chipClink();
    renderBaccaratAll();
  });

  if (dom.bcSqueezeToggle) dom.bcSqueezeToggle.addEventListener('click', () => {
    rootState.baccarat.squeezeOn = !rootState.baccarat.squeezeOn;
    saveState();
    renderBaccaratHud();
  });

  if (dom.bcRebuyBtn) dom.bcRebuyBtn.addEventListener('click', () => {
    if (isBaccaratBusy()) return;
    rootState.blackjack.chips += 100;
    showToast('Lounge Comp!', '+100 VIP Chips granted.');
    saveState();
    uiHooks.renderSharedCasinoHeader();
    renderBaccaratControls();
  });

  if (dom.bcTablesList) {
    dom.bcTablesList.addEventListener('click', (ev) => {
      const sel = ev.target.closest('[data-bc-select]');
      const unl = ev.target.closest('[data-bc-unlock]');
      if (isBaccaratBusy()) return;
      if (sel) {
        rootState.baccarat.activeTable = sel.dataset.bcSelect;
        saveState();
        renderBaccaratAll();
      } else if (unl) {
        const def = getBaccaratTableById(unl.dataset.bcUnlock);
        if (rootState.blackjack.chips >= def.unlockCost) {
          rootState.blackjack.chips -= def.unlockCost;
          rootState.baccarat.unlockedTables[def.id] = true;
          rootState.baccarat.activeTable = def.id;
          sfx.upgrade();
          showToast('Baccarat Salon Unlocked!', def.name);
          saveState();
          uiHooks.renderSharedCasinoHeader();
          renderBaccaratAll();
        }
      }
    });
  }

  if (dom.bcHallOfFame) {
    dom.bcHallOfFame.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-bc-card]');
      if (!btn) return;
      const h = rootState.baccarat.bigHands?.[Number(btn.dataset.bcCard)];
      if (h) uiHooks.exportTrophyCardPNG({ era: 'XIII. VIP Baccarat', label: h.title, amount: h.amount, sub: h.sub, ts: h.ts });
    });
  }
}

export {
  bcDealOrReveal,
  bcResetRuntime,
  bindBaccaratEvents,
  enterBaccarat,
  isBaccaratBusy,
  refreshBaccaratTick,
  renderBaccaratAll,
  renderBaccaratStats,
};
