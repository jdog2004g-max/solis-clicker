import { SolisBlackjack as BJ } from './blackjack-engine.js';
import { getDailyGrandEvent } from './resort-engine.js';
import { sfx, triggerHaptic } from '../core/audio.js';
import { dom, runtime, setText } from '../core/dom.js';
import { fmtNum, rootState, saveState } from '../core/state.js';
import { playCelebration } from '../engine/celebrations.js';
import { abortActiveSpinOrBonus, checkTrophies, showToast, sleep, spawnCoinShower, triggerCabinetShake } from '../engine/fx-bounties.js';
import { clearMobileBonusBanner, scheduleMobileScrollLock } from '../engine/overlays.js';
import { uiHooks } from '../core/hooks.js';
import { hideSymbolPopover } from '../engine/reels.js';
import { ERA_META, ERA_ORDER } from '../math/index.js';
import { applyEraLayoutAndTheme, closeEraPicker, switchEra, updateEraSwitcherUI, updateHud } from '../ui/panels.js';

/* =========================================================================
   X. GRAND VIP BLACKJACK CONTROLLER — 6-Deck Vegas S17 + Mastery Chip Engine
   ========================================================================= */
const bjRuntime = {
  phase: 'BETTING', // BETTING | DEALING | INSURANCE | PLAYING | DEALER | RESULT
  shoe: BJ ? BJ.createShoe() : [],
  activeSpot: 'main', // main | pp | t213
  mainBet: 0,
  ppBet: 0,
  t213Bet: 0,
  insuranceBet: 0,
  dealerCards: [],
  dealerHoleHidden: true,
  hands: [], // [{ cards, bet, doubled, surrendered, fromSplit, outcome, label, payout, net }]
  activeHandIdx: 0,
  bannerMsg: 'Place your wager and press DEAL',
  bannerCls: '',
  sideBetMsg: '',
  activePane: 'bjPaneTables',
  activeMobView: 'table',
  lastAnimKey: '',
  actionLock: false,
};

function bjResetRuntime() {
  bjRuntime.phase = 'BETTING';
  bjRuntime.activeSpot = 'main';
  bjRuntime.mainBet = 0;
  bjRuntime.ppBet = 0;
  bjRuntime.t213Bet = 0;
  bjRuntime.insuranceBet = 0;
  bjRuntime.dealerCards = [];
  bjRuntime.dealerHoleHidden = true;
  bjRuntime.hands = [];
  bjRuntime.activeHandIdx = 0;
  bjRuntime.bannerMsg = 'Place your wager and press DEAL';
  bjRuntime.bannerCls = '';
  bjRuntime.sideBetMsg = '';
  bjRuntime.actionLock = false;
  bjRuntime.lastAnimKey = '';
}

function bjLimits() {
  const bj = rootState.blackjack;
  return BJ.getTableLimits(bj.activeTable, bj.bankBreaks);
}

function syncBlackjackMasteryChips(showToasts = false) {
  if (!BJ || !rootState.blackjack) return 0;
  const bj = rootState.blackjack;
  if (rootState.wonders.modern && !bj.unlocked) bj.unlocked = true;
  if (!bj.unlocked) return 0;
  let totalAdded = 0;
  if (!bj.welcomeCompClaimed) {
    bj.welcomeCompClaimed = true;
    bj.chips += BJ.WELCOME_COMP_CHIPS;
    totalAdded += BJ.WELCOME_COMP_CHIPS;
  }
  const perEraAwarded = [];
  for (const id of ERA_ORDER) {
    const asc = rootState.eras[id]?.ascensions || 0;
    const curM = Math.max(0, asc - 4);
    const claimed = bj.claimedMasteryByEra[id] || 0;
    if (curM > claimed) {
      const mult = BJ.getVipCrossEraBonuses(bj).masteryChipMult;
      const delta = Math.round((BJ.getMasteryChipsCumulative(curM) - BJ.getMasteryChipsCumulative(claimed)) * mult);
      bj.claimedMasteryByEra[id] = curM;
      bj.chips += delta;
      bj.totalMasteryChipsEarned += delta;
      totalAdded += delta;
      perEraAwarded.push(`${ERA_META[id].name} M${curM} (+${fmtNum(delta, 0)})`);
    }
  }
  if (totalAdded > 0 && showToasts) {
    showToast(`+${fmtNum(totalAdded, 0)} VIP Blackjack Chips!`, perEraAwarded.join(' · ') || 'Grand Salon Welcome Comp!');
  }
  if (dom.eraSubBlackjack) updateEraSwitcherUI();
  return totalAdded;
}

function bjTotalPendingBet() {
  return bjRuntime.mainBet + bjRuntime.ppBet + bjRuntime.t213Bet;
}

function isBlackjackBusy() {
  return bjRuntime.phase === 'DEALING' || bjRuntime.phase === 'INSURANCE' || bjRuntime.phase === 'PLAYING' || bjRuntime.phase === 'DEALER';
}

function bjRefundPendingBets() {
  if (isBlackjackBusy()) return;
  const bj = rootState.blackjack;
  const sum = bjTotalPendingBet();
  if (sum > 0) {
    bj.chips += sum;
    bjRuntime.mainBet = 0;
    bjRuntime.ppBet = 0;
    bjRuntime.t213Bet = 0;
  }
}

function bjEnsureShoe() {
  if (!BJ) return;
  if (BJ.needsReshuffle(bjRuntime.shoe)) {
    bjRuntime.shoe = BJ.createShoe();
    if (rootState.blackjack) rootState.blackjack.shoeShieldUsed = false;
    if (rootState.inBlackjack) {
      showToast('Fresh 6-Deck Shoe Shuffled', '312 Web Crypto CSPRNG cards ready!');
    }
  }
}

function enterBlackjack(opts = {}) {
  if (!BJ) return;
  const bj = rootState.blackjack;
  if (!bj.unlocked) {
    showToast('Grand VIP Blackjack Locked', 'Reach Modern Age Prestige IV and build The Quantum Spire in the Pantheon tab!');
    return;
  }
  if (uiHooks.isVideoPokerBusy()) {
    showToast('Finish Current Hand', 'Complete your active Video Poker hand before switching tables!');
    return;
  }
  if (uiHooks.isRouletteBusy()) {
    showToast('Spin In Progress', 'Wait for your Roulette spin to finish before switching tables!');
    return;
  }
  if (uiHooks.isBaccaratBusy()) {
    showToast('Squeeze In Progress', 'Reveal your Baccarat hand before switching tables!');
    return;
  }
  if (uiHooks.isCrapsBusy()) {
    showToast('Roll In Progress', 'Wait for your Craps roll to finish before switching tables!');
    return;
  }
  uiHooks.refundCrapsPendingBets();
  uiHooks.stopRouletteAutoTimer();
  if (runtime.phase !== 'IDLE') abortActiveSpinOrBonus();
  if (runtime.activeScarabEl) { runtime.activeScarabEl.remove(); runtime.activeScarabEl = null; }
  clearMobileBonusBanner();
  syncBlackjackMasteryChips(!opts.silent);
  if (!bjRuntime.shoe.length) bjRuntime.shoe = BJ.createShoe();

  rootState.inBlackjack = true;
  rootState.casinoGame = 'blackjack';
  closeEraPicker();
  dom.app.classList.add('mode-blackjack');
  if (dom.bjWorkspace) dom.bjWorkspace.setAttribute('data-casino-game', 'blackjack');
  dom.app.setAttribute('data-bj-mob', bjRuntime.activeMobView || 'table');
  if (dom.btnCasinoFloorBj) dom.btnCasinoFloorBj.classList.add('active');
  if (dom.btnCasinoFloorVp) dom.btnCasinoFloorVp.classList.remove('active');
  if (dom.btnCasinoFloorRl) dom.btnCasinoFloorRl.classList.remove('active');
  if (dom.btnCasinoFloorBc) dom.btnCasinoFloorBc.classList.remove('active');
  if (dom.btnCasinoFloorCr) dom.btnCasinoFloorCr.classList.remove('active');
  if (dom.bjWorkspace?.querySelector('#vpPaneMachines.active, #rlPaneTables.active, #bcPaneTables.active, #crPaneTables.active')) {
    dom.bjWorkspace.querySelectorAll('.bj-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.bjPane === 'bjPaneTables'));
    dom.bjWorkspace.querySelectorAll('.bj-pane').forEach((p) => p.classList.toggle('active', p.id === 'bjPaneTables'));
    bjRuntime.activePane = 'bjPaneTables';
  }
  const mobTblSpan = dom.bjMobileNav?.querySelector('[data-bj-mob="bjPaneTables"] span');
  if (mobTblSpan) mobTblSpan.textContent = 'Tables';
  hideSymbolPopover();
  if (!opts.silent) { sfx.unlock(); sfx.chipClink(); }
  saveState();
  updateEraSwitcherUI();
  renderSharedCasinoHeader();
  renderBlackjackAll();
  uiHooks.renderResortHub();
  scheduleMobileScrollLock();
}

function exitBlackjack() {
  if (isBlackjackBusy()) {
    showToast('Finish Current Hand', 'Complete your active Blackjack hand before leaving the table!');
    return false;
  }
  if (uiHooks.isVideoPokerBusy()) {
    showToast('Finish Current Hand', 'Complete your active Video Poker hand before leaving the VIP floor!');
    return false;
  }
  if (uiHooks.isRouletteBusy()) {
    showToast('Spin In Progress', 'Wait for your Roulette spin to finish before leaving the VIP floor!');
    return false;
  }
  if (uiHooks.isBaccaratBusy()) {
    showToast('Squeeze In Progress', 'Reveal your Baccarat hand before leaving the VIP floor!');
    return false;
  }
  if (uiHooks.isCrapsBusy()) {
    showToast('Roll In Progress', 'Wait for your Craps roll to finish before leaving the VIP floor!');
    return false;
  }
  uiHooks.stopRouletteAutoTimer();
  bjRefundPendingBets();
  uiHooks.refundCrapsPendingBets();
  rootState.inBlackjack = false;
  dom.app.classList.remove('mode-blackjack');
  if (dom.bjWorkspace) dom.bjWorkspace.removeAttribute('data-casino-game');
  dom.app.removeAttribute('data-bj-mob');
  saveState();
  applyEraLayoutAndTheme();
  updateHud();
  return true;
}

function bjRenderCardsInto(container, cards, hideHole = false, animateFrom = 99, flippedIdx = -1) {
  if (!container) return;
  const backId = rootState.blackjack.activeCardBack || 'navy';
  container.innerHTML = cards.map((card, i) => {
    const isHidden = hideHole && i === 1;
    const animCls = i === flippedIdx ? ' bj-card-flip' : (i >= animateFrom ? ' bj-card-enter' : '');
    return `<div class="bj-card-slot${animCls}">${BJ.renderCardSVG(card, isHidden, backId)}</div>`;
  }).join('');
}

function renderBlackjackHudAndTable(animateDealerFrom = 99, flippedDealerIdx = -1, animateHandIdx = -1, animateHandFrom = 99) {
  if (!BJ || !dom.bjCabinet) return;
  const bj = rootState.blackjack;
  const { min, max, table } = bjLimits();
  const sMult = BJ.getStreakMult(bj.streak);
  const perks = bj.perks || {};
  const vip = BJ.getVipCrossEraBonuses(bj);
  const has2to1 = (perks.natural2to1 || 0) >= 1;
  const hasShield = (perks.streakShield || 0) >= 1;

  dom.bjCabinet.setAttribute('data-felt', bj.activeFelt || 'emerald');
  setText(dom.sanctumHeaderSub, `Grand VIP Salon · ${table.name} · 6-Deck Vegas Blackjack`);
  setText(dom.bjChipsVal, fmtNum(bj.chips, 0));
  setText(dom.bjChipsSub, vip.passiveChipsPerSec > 0
    ? `Mastery: +${fmtNum(bj.totalMasteryChipsEarned, 0)} · +${fmtNum(vip.passiveChipsPerSec, 0)}/s`
    : `Mastery: +${fmtNum(bj.totalMasteryChipsEarned, 0)}`);
  setText(dom.bjTableNameVal, table.short);
  setText(dom.bjTableLimitsLbl, `Min ${fmtNum(min, 0)} · Max ${fmtNum(max, 0)}`);
  setText(dom.bjStreakVal, String(bj.streak));
  setText(dom.bjStreakMultLbl, hasShield
    ? `${sMult.toFixed(2)}× · ${bj.shoeShieldUsed ? 'Shield Used' : 'Shield Ready'}`
    : `${sMult.toFixed(2)}× Win Mult`);
  setText(dom.bjShoeVal, `${bjRuntime.shoe.length} / 312`);
  setText(dom.bjCrownVal, `Breaks: ${bj.bankBreaks} · 👑 ${bj.crownTokens || 0}`);
  setText(dom.bjTableTag, `${table.roman}. ${table.name.toUpperCase()} · 6-DECK S17 · ${has2to1 ? '2:1' : '3:2'} BJ`);
  if (dom.bjFeltRules) {
    setText(dom.bjFeltRules, `BLACKJACK PAYS ${has2to1 ? '2 TO 1 (VIP)' : '3 TO 2'} · DEALER STANDS ON ALL 17`);
  }
  setText(dom.bjShoePill, `CUT: ${BJ.SHOE_CUT_REMAINING}`);

  // Dealer display
  bjRenderCardsInto(dom.bjDealerCards, bjRuntime.dealerCards, bjRuntime.dealerHoleHidden, animateDealerFrom, flippedDealerIdx);
  if (!bjRuntime.dealerCards.length) {
    setText(dom.bjDealerTotal, '—');
    dom.bjDealerTotal.className = 'bj-total-badge';
  } else if (bjRuntime.dealerHoleHidden) {
    const upVal = BJ.cardValue(bjRuntime.dealerCards[0]);
    setText(dom.bjDealerTotal, bjRuntime.dealerCards[0].r === 'A' ? 'A' : String(upVal));
    dom.bjDealerTotal.className = 'bj-total-badge';
  } else {
    const dEv = BJ.evaluateHand(bjRuntime.dealerCards);
    setText(dom.bjDealerTotal, dEv.label);
    dom.bjDealerTotal.className = 'bj-total-badge' + (dEv.isBust ? ' bust' : dEv.isNaturalBj ? ' bj' : '');
  }

  // Center banner
  setText(dom.bjBannerMsg, bjRuntime.bannerMsg);
  dom.bjBannerMsg.className = 'bj-banner-msg' + (bjRuntime.bannerCls ? ` ${bjRuntime.bannerCls}` : '');
  setText(dom.bjSideBetMsg, bjRuntime.sideBetMsg || '');

  // Player hands
  if (dom.bjPlayerHands) {
    if (!bjRuntime.hands.length) {
      dom.bjPlayerHands.innerHTML = `<div class="bj-hand-box"><div class="bj-cards-row"></div><div class="bj-hand-meta"><span>Main: ${fmtNum(bjRuntime.mainBet, 0)}</span>${bjRuntime.ppBet ? `<span>PP: ${fmtNum(bjRuntime.ppBet, 0)}</span>` : ''}${bjRuntime.t213Bet ? `<span>21+3: ${fmtNum(bjRuntime.t213Bet, 0)}</span>` : ''}</div></div>`;
    } else {
      const backId = bj.activeCardBack || 'navy';
      dom.bjPlayerHands.innerHTML = bjRuntime.hands.map((h, hi) => {
        const ev = BJ.evaluateHand(h.cards);
        const isActive = bjRuntime.phase === 'PLAYING' && hi === bjRuntime.activeHandIdx;
        const outCls = h.outcome === 'WIN' || h.outcome === 'BJ' ? ' hand-win'
          : (h.outcome === 'LOSE' || h.outcome === 'BUST' || h.outcome === 'SURRENDER' ? ' hand-lose' : '');
        const totCls = ev.isBust ? ' bust' : (ev.isNaturalBj && !h.fromSplit ? ' bj' : '');
        const cardsHtml = h.cards.map((c, ci) => {
          const animCls = (hi === animateHandIdx && ci >= animateHandFrom) ? ' bj-card-enter' : '';
          return `<div class="bj-card-slot${animCls}">${BJ.renderCardSVG(c, false, backId)}</div>`;
        }).join('');
        const outBadge = h.label ? `<span class="bj-hand-outcome ${h.outcome.toLowerCase()}">${h.label}</span>` : '';
        return `<div class="bj-hand-box${isActive ? ' active-hand' : ''}${outCls}">
          <div class="bj-cards-row">${cardsHtml}</div>
          <div class="bj-hand-meta">
            <span class="bj-total-badge${totCls}">${ev.label}</span>
            <span>Bet: ${fmtNum(h.bet, 0)}</span>
            ${outBadge}
          </div>
        </div>`;
      }).join('');
    }
  }

  // Spot buttons & control bars
  setText(dom.bjSpotMainVal, fmtNum(bjRuntime.mainBet, 0));
  setText(dom.bjSpotPpVal, fmtNum(bjRuntime.ppBet, 0));
  setText(dom.bjSpot213Val, fmtNum(bjRuntime.t213Bet, 0));
  document.querySelectorAll('.bj-spot-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.bjSpot === bjRuntime.activeSpot);
  });

  const isBet = bjRuntime.phase === 'BETTING';
  const isIns = bjRuntime.phase === 'INSURANCE';
  const isPlay = bjRuntime.phase === 'PLAYING';
  const isRes = bjRuntime.phase === 'RESULT';
  if (dom.bjBetControls) dom.bjBetControls.style.display = isBet ? 'block' : 'none';
  if (dom.bjInsuranceBar) dom.bjInsuranceBar.style.display = isIns ? 'flex' : 'none';
  if (dom.bjActionControls) dom.bjActionControls.style.display = isPlay ? 'grid' : 'none';
  if (dom.bjResultControls) dom.bjResultControls.style.display = isRes ? 'grid' : 'none';

  if (isBet) {
    const denoms = BJ.getChipDenomsForTable(min, max);
    dom.bjChipRack.innerHTML = denoms.map((v, idx) =>
      `<button class="bj-chip-btn c${idx}" data-bj-chip="${v}" type="button" ${bj.chips < v ? 'disabled' : ''}>${fmtNum(v, 0)}</button>`
    ).join('');
    dom.bjDealBtn.disabled = bjRuntime.mainBet < min;
    dom.bjRebetBtn.disabled = bj.lastMainBet <= 0 || bj.chips < (bj.lastMainBet + bj.lastPpBet + bj.last213Bet);
    dom.bjClearBetBtn.disabled = bjTotalPendingBet() <= 0;
    dom.bjDoubleBetBtn.disabled = bjRuntime.mainBet <= 0;
    dom.bjMaxBetBtn.disabled = bj.chips < min;
    if (dom.bjRebuyBar) dom.bjRebuyBar.style.display = (bj.chips + bjTotalPendingBet() < min) ? 'flex' : 'none';
  }
  if (isIns) {
    const insCost = Math.floor(bjRuntime.hands[0]?.bet * 0.5);
    setText(dom.bjInsuranceTxt, `Dealer shows Ace! Insurance (${fmtNum(insCost, 0)} Chips, pays 2:1)?`);
    dom.bjInsYesBtn.disabled = bj.chips < insCost;
  }
  if (isPlay) {
    const h = bjRuntime.hands[bjRuntime.activeHandIdx];
    const allowDas = (perks.splitMastery || 0) >= 1;
    const maxSplitHands = allowDas ? 3 : 2;
    const canFreeDbl = Boolean(h && h.cards.length === 2 && (!h.fromSplit || allowDas) && BJ.canFreeDoubleHand(h.cards, perks));
    const canDbl = Boolean(h && h.cards.length === 2 && (!h.fromSplit || allowDas) && (canFreeDbl || bj.chips >= h.bet));
    const canSpl = Boolean(h && BJ.canSplitHand(h.cards, bjRuntime.hands.length, maxSplitHands) && bj.chips >= h.bet);
    const canSur = Boolean(h && h.cards.length === 2 && !h.fromSplit && bjRuntime.hands.length === 1);
    dom.bjHitBtn.disabled = false;
    dom.bjStandBtn.disabled = false;
    dom.bjDoubleBtn.disabled = !canDbl;
    dom.bjDoubleBtn.innerHTML = canFreeDbl ? 'FREE DBL <small>D</small>' : 'DOUBLE <small>D</small>';
    dom.bjSplitBtn.disabled = !canSpl;
    dom.bjSurrenderBtn.disabled = !canSur;
  }
  if (isRes) {
    const needRebet = Math.max(min, bj.lastMainBet) + bj.lastPpBet + bj.last213Bet;
    dom.bjRebetDealBtn.disabled = bj.chips < needRebet;
  }
  updateEraSwitcherUI();
  scheduleMobileScrollLock();
}

function renderSharedCasinoHeader() {
  if (!BJ) return;
  const bj = rootState.blackjack;
  const vip = BJ.getVipCrossEraBonuses(bj);
  const target = BJ.getBankBreakTarget(bj.bankBreaks);
  const pct = Math.min(100, (bj.chips / Math.max(1, target)) * 100);
  setText(dom.casinoSharedChipsVal, fmtNum(bj.chips, 0));
  setText(dom.casinoSharedChipsSub, vip.passiveChipsPerSec > 0
    ? `👑 ${bj.crownTokens || 0} · +${fmtNum(vip.passiveChipsPerSec, 0)}/s`
    : `Crowns: 👑 ${bj.crownTokens || 0}`);
  setText(dom.casinoSharedBankCount, `×${bj.bankBreaks || 0}`);
  setText(dom.casinoSharedBankDesc, `Reach ${fmtNum(target, 0)} Chips to scale all 5 VIP games & earn +1 Crown!`);
  if (dom.casinoSharedBankFill) dom.casinoSharedBankFill.style.width = `${pct.toFixed(1)}%`;
  setText(dom.casinoSharedBankProgTxt, `${pct.toFixed(1)}%`);
  const busy = isBlackjackBusy() || uiHooks.isVideoPokerBusy() || uiHooks.isRouletteBusy() || uiHooks.isBaccaratBusy() || uiHooks.isCrapsBusy();
  if (dom.casinoSharedBankBreakBtn) {
    const canBreak = bj.chips >= target && !busy;
    dom.casinoSharedBankBreakBtn.disabled = !canBreak;
    dom.casinoSharedBankBreakBtn.classList.toggle('can-buy', canBreak);
  }
}

function applyCasinoStatsFilter() {
  const f = runtime.casinoStatsFilter || 'all';
  if (dom.casinoStatsFilterBar) {
    dom.casinoStatsFilterBar.querySelectorAll('[data-cfilter]').forEach((b) => b.classList.toggle('active', b.dataset.cfilter === f));
  }
  if (dom.bjWorkspace) {
    dom.bjWorkspace.querySelectorAll('.cs-section[data-cs-game]').forEach((sec) => {
      sec.style.display = (f === 'all' || sec.dataset.csGame === f) ? 'block' : 'none';
    });
  }
}

function renderBlackjackSidePanels() {
  if (!BJ) return;
  renderSharedCasinoHeader();
  const bj = rootState.blackjack;
  const bjBusy = isBlackjackBusy();

  if (dom.bjTablesList) {
    dom.bjTablesList.innerHTML = BJ.VIP_TABLES.map((t) => {
      const lim = BJ.getTableLimits(t.id, bj.bankBreaks);
      const owned = Boolean(bj.unlockedTables[t.id]);
      const active = bj.activeTable === t.id;
      const canBuy = !owned && bj.chips >= t.unlockCost && !bjBusy;
      const btn = active
        ? `<button class="buy-btn" type="button" disabled>SEATED</button>`
        : owned
          ? `<button class="buy-btn${bjBusy ? '' : ' can-buy'}" data-bj-table="${t.id}" type="button"${bjBusy ? ' disabled' : ''}>SIT DOWN</button>`
          : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-bj-unlock-table="${t.id}" type="button" ${canBuy ? '' : 'disabled'}>${fmtNum(t.unlockCost, 0)}</button>`;
      return `<div class="bj-table-card${active ? ' active' : ''}">
        <div class="bj-table-info">
          <div class="bj-table-name">${t.roman}. ${t.name}</div>
          <div class="bj-table-sub">Limits ${fmtNum(lim.min, 0)}–${fmtNum(lim.max, 0)} · ${t.desc}</div>
        </div>
        ${btn}
      </div>`;
    }).join('');
  }

  if (dom.bjFeltsGrid) {
    dom.bjFeltsGrid.innerHTML = BJ.FELT_THEMES.map((f) => {
      const owned = Boolean(bj.unlockedFelts[f.id]);
      const active = bj.activeFelt === f.id;
      const lockedClub = Boolean(f.clubTier && !owned);
      const canBuy = !owned && !lockedClub && bj.chips >= f.cost;
      const btn = active
        ? `<button class="buy-btn" type="button" disabled style="width:100%;">EQUIPPED</button>`
        : owned
          ? `<button class="buy-btn can-buy" data-bj-felt="${f.id}" type="button" style="width:100%;">USE</button>`
          : lockedClub
            ? `<button class="buy-btn" type="button" disabled style="width:100%;">CLUB NOIR</button>`
            : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-bj-buy-felt="${f.id}" type="button" style="width:100%;" ${canBuy ? '' : 'disabled'}>${fmtNum(f.cost, 0)}</button>`;
      return `<div class="bj-cosm-card${active ? ' active' : ''}">
        <div class="bj-felt-swatch" style="background:${f.swatch};border-color:${f.border};"></div>
        <div class="bj-cosm-name">${f.name}</div>
        ${btn}
      </div>`;
    }).join('');
  }

  if (dom.bjBacksGrid) {
    dom.bjBacksGrid.innerHTML = BJ.CARD_BACKS.map((cb) => {
      const owned = Boolean(bj.unlockedCardBacks[cb.id]);
      const active = bj.activeCardBack === cb.id;
      const lockedClub = Boolean(cb.clubTier && !owned);
      const canBuy = !owned && !lockedClub && bj.chips >= cb.cost;
      const btn = active
        ? `<button class="buy-btn" type="button" disabled style="width:100%;">EQUIPPED</button>`
        : owned
          ? `<button class="buy-btn can-buy" data-bj-back="${cb.id}" type="button" style="width:100%;">USE</button>`
          : lockedClub
            ? `<button class="buy-btn" type="button" disabled style="width:100%;">CLUB NOIR</button>`
            : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-bj-buy-back="${cb.id}" type="button" style="width:100%;" ${canBuy ? '' : 'disabled'}>${fmtNum(cb.cost, 0)}</button>`;
      return `<div class="bj-cosm-card${active ? ' active' : ''}">
        <div class="bj-back-prev">${BJ.renderCardBackSVG(cb.id)}</div>
        <div class="bj-cosm-name">${cb.name}</div>
        ${btn}
      </div>`;
    }).join('');
  }

  if (dom.empireMasterySummary) {
    setText(dom.empireMasterySummary, `9-Era Mastery Chips Earned: +${fmtNum(bj.totalMasteryChipsEarned || 0, 0)} (50 × Mastery Tier per Era)`);
  }
  applyCasinoStatsFilter();

  if (dom.bjStatsGrid) {
    const s = bj.stats;
    dom.bjStatsGrid.innerHTML = [
      ['Hands Played', fmtNum(s.hands, 0)],
      ['Hands Won', fmtNum(s.wins, 0)],
      ['Blackjacks (3:2)', fmtNum(s.blackjacks, 0)],
      ['Best Streak', String(bj.bestStreak)],
      ['Biggest Hand', fmtNum(s.biggestHand, 0)],
      ['Side-Bet Wins', fmtNum(s.sideWins, 0)],
      ['Bank Breaks', String(bj.bankBreaks)],
      ['Net Profit', `${s.netProfit >= 0 ? '+' : ''}${fmtNum(s.netProfit, 0)}`],
    ].map(([lbl, val]) => `<div class="kpi-card"><div class="kpi-label">${lbl}</div><div class="kpi-val">${val}</div></div>`).join('');
  }

  if (dom.bjHallOfFame) {
    dom.bjHallOfFame.innerHTML = bj.bigHands.length
      ? bj.bigHands.map((h, i) => `<div class="big-hit-row"><span class="big-hit-title">${h.label}</span><strong style="color:#fde047;">+${fmtNum(h.amount, 0)}<button class="hof-card-btn" type="button" data-bj-card="${i}" title="Save Trophy Card PNG">📷</button></strong></div>`).join('')
      : `<div style="font-size:11px;color:#b8a68a;padding:8px 0;">Play hands at the VIP tables to fill your Hall of Fame!</div>`;
  }

  // Empire tab: Two-Way Synergy Card, VIP Crown Perk Tree & Resort Builder
  const vip = BJ.getVipCrossEraBonuses(bj);
  const crowns = bj.crownTokens || 0;
  if (dom.bjCrownTokensBadge) setText(dom.bjCrownTokensBadge, `👑 ${crowns}`);
  if (dom.bjEmpireSynergyStats) {
    dom.bjEmpireSynergyStats.innerHTML = [
      ['All-Era Slot Mult', `${vip.slotPayMult.toFixed(2)}×`],
      ['Bonus Pop Odds', `+${Math.round((vip.popScale - 1) * 100)}%`],
      ['Mastery Goal', `-${Math.round((1 - vip.masteryThreshMult) * 100)}%`],
      ['Passive Comps', `+${fmtNum(vip.passiveChipsPerSec, 0)}/s`],
      ['Mastery Chips', `${vip.masteryChipMult.toFixed(2)}×`],
      ['BJ Win Profit', `${vip.bjProfitMult.toFixed(2)}×`],
    ].map(([lbl, val]) => `<div class="bj-syn-pill"><span>${lbl}</span><strong>${val}</strong></div>`).join('');
  }
  if (dom.bjPerksList) {
    dom.bjPerksList.innerHTML = BJ.VIP_PERKS.map((p) => {
      const lv = bj.perks?.[p.id] || 0;
      const maxed = lv >= p.max;
      const canBuy = !maxed && crowns >= p.cost;
      const btn = maxed
        ? `<button class="buy-btn" type="button" disabled>OWNED ✓</button>`
        : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-bj-buy-perk="${p.id}" type="button" ${canBuy ? '' : 'disabled'}>👑 ${p.cost}</button>`;
      return `<div class="bj-table-card bj-perk-card${maxed ? ' active' : ''}">
        <div class="bj-table-info">
          <div class="bj-table-name">${p.name} <span class="bj-lvl-tag">${lv}/${p.max}</span></div>
          <div class="bj-table-sub">${p.desc}</div>
        </div>
        ${btn}
      </div>`;
    }).join('');
  }
  if (dom.bjResortList) {
    dom.bjResortList.innerHTML = BJ.RESORT_WINGS.map((w) => {
      const lv = bj.resort?.[w.id] || 0;
      const maxed = lv >= w.max;
      const cost = BJ.getResortWingCost(w, lv);
      const canBuy = !maxed && bj.chips >= cost;
      const btn = maxed
        ? `<button class="buy-btn" type="button" disabled>MAXED ✓</button>`
        : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-bj-buy-resort="${w.id}" type="button" ${canBuy ? '' : 'disabled'}>${fmtNum(cost, 0)}</button>`;
      return `<div class="bj-table-card bj-resort-card${maxed ? ' active' : ''}">
        <div class="bj-table-info">
          <div class="bj-table-name">${w.name} <span class="bj-lvl-tag">Lv ${lv}/${w.max}</span></div>
          <div class="bj-table-sub">${w.desc}</div>
        </div>
        ${btn}
      </div>`;
    }).join('');
  }
  scheduleMobileScrollLock();
}

function renderBlackjackAll() {
  renderBlackjackHudAndTable();
  renderBlackjackSidePanels();
}

function bjAddChip(val) {
  if (bjRuntime.phase !== 'BETTING') return;
  const bj = rootState.blackjack;
  const { max } = bjLimits();
  const field = bjRuntime.activeSpot === 'pp' ? 'ppBet' : bjRuntime.activeSpot === 't213' ? 't213Bet' : 'mainBet';
  const cur = bjRuntime[field];
  const sideRatio = BJ.getSideBetCapRatio(bj.perks);
  const cap = bjRuntime.activeSpot === 'main' ? max : Math.max(5, Math.floor(max * sideRatio));
  const room = Math.max(0, cap - cur);
  const add = Math.min(val, bj.chips, room);
  if (add <= 0) return;
  bj.chips -= add;
  bjRuntime[field] = cur + add;
  sfx.unlock(); sfx.chipClink(); triggerHaptic('chip');
  renderBlackjackHudAndTable();
}

function bjClearBet() {
  if (bjRuntime.phase !== 'BETTING') return;
  bjRefundPendingBets();
  sfx.unlock(); sfx.safeDialClick();
  renderBlackjackHudAndTable();
}

function bjRebet() {
  if (bjRuntime.phase !== 'BETTING') return;
  const bj = rootState.blackjack;
  bjRefundPendingBets();
  const { min, max } = bjLimits();
  const sideRatio = BJ.getSideBetCapRatio(bj.perks);
  const m = Math.min(max, Math.max(min, bj.lastMainBet || min));
  const p = Math.min(Math.floor(max * sideRatio), bj.lastPpBet || 0);
  const t = Math.min(Math.floor(max * sideRatio), bj.last213Bet || 0);
  if (bj.chips < m + p + t) {
    if (bj.chips >= m) { bj.chips -= m; bjRuntime.mainBet = m; }
    else return;
  } else {
    bj.chips -= (m + p + t);
    bjRuntime.mainBet = m; bjRuntime.ppBet = p; bjRuntime.t213Bet = t;
  }
  sfx.unlock(); sfx.chipClink();
  renderBlackjackHudAndTable();
}

async function bjDealHand() {
  if (bjRuntime.phase !== 'BETTING') return;
  const bj = rootState.blackjack;
  const { min } = bjLimits();
  if (bjRuntime.mainBet < min) {
    showToast('Minimum Wager Required', `Place at least ${fmtNum(min, 0)} Chips on Main Bet!`);
    return;
  }
  sfx.unlock();
  bjEnsureShoe();
  bj.lastMainBet = bjRuntime.mainBet;
  bj.lastPpBet = bjRuntime.ppBet;
  bj.last213Bet = bjRuntime.t213Bet;
  bjRuntime.phase = 'DEALING';
  bjRuntime.insuranceBet = 0;
  bjRuntime.dealerCards = [];
  bjRuntime.dealerHoleHidden = true;
  bjRuntime.hands = [{ cards: [], bet: bjRuntime.mainBet, doubled: false, surrendered: false, fromSplit: false, outcome: '', label: '', payout: 0, net: 0 }];
  bjRuntime.activeHandIdx = 0;
  bjRuntime.bannerMsg = 'Dealing...';
  bjRuntime.bannerCls = '';
  bjRuntime.sideBetMsg = '';
  renderBlackjackHudAndTable();
  renderBlackjackSidePanels();

  const p = bjRuntime.hands[0];
  p.cards.push(BJ.drawCard(bjRuntime.shoe)); sfx.cardSlide(); triggerHaptic('card'); renderBlackjackHudAndTable(99, -1, 0, 0); await sleep(150);
  bjRuntime.dealerCards.push(BJ.drawCard(bjRuntime.shoe)); sfx.cardSlide(); renderBlackjackHudAndTable(0, -1, -1, 99); await sleep(150);
  p.cards.push(BJ.drawCard(bjRuntime.shoe)); sfx.cardSlide(); triggerHaptic('card'); renderBlackjackHudAndTable(99, -1, 0, 1); await sleep(150);
  bjRuntime.dealerCards.push(BJ.drawCard(bjRuntime.shoe)); sfx.cardSlide(); renderBlackjackHudAndTable(1, -1, -1, 99); await sleep(180);

  // Evaluate Side Bets immediately on initial deal!
  const sbMult = BJ.getSideBetPayoutMult(bj.perks);
  const sbParts = [];
  if (bjRuntime.ppBet > 0) {
    const pp = BJ.evaluatePerfectPairs(p.cards[0], p.cards[1]);
    if (pp.mult > 0) {
      const win = Math.round(bjRuntime.ppBet * (pp.mult * sbMult + 1));
      bj.chips += win; bj.stats.sideWins++; bj.stats.netProfit += (win - bjRuntime.ppBet);
      sbParts.push(`PP: ${pp.name} +${fmtNum(win, 0)} (${(pp.mult * sbMult).toFixed(sbMult > 1 ? 1 : 0)}:1)!`);
    } else {
      bj.stats.netProfit -= bjRuntime.ppBet;
    }
  }
  if (bjRuntime.t213Bet > 0) {
    const t2 = BJ.evaluate21Plus3(p.cards[0], p.cards[1], bjRuntime.dealerCards[0]);
    if (t2.mult > 0) {
      const win = Math.round(bjRuntime.t213Bet * (t2.mult * sbMult + 1));
      bj.chips += win; bj.stats.sideWins++; bj.stats.netProfit += (win - bjRuntime.t213Bet);
      sbParts.push(`21+3: ${t2.name} +${fmtNum(win, 0)} (${(t2.mult * sbMult).toFixed(sbMult > 1 ? 1 : 0)}:1)!`);
    } else {
      bj.stats.netProfit -= bjRuntime.t213Bet;
    }
  }
  if (sbParts.length) {
    bjRuntime.sideBetMsg = sbParts.join(' · ');
    sfx.win(1, 3);
    showToast('SIDE BET WIN!', bjRuntime.sideBetMsg);
  }

  const pEv = BJ.evaluateHand(p.cards);
  const dUp = bjRuntime.dealerCards[0];
  if (dUp.r === 'A' && bj.chips >= Math.floor(p.bet * 0.5)) {
    bjRuntime.phase = 'INSURANCE';
    bjRuntime.bannerMsg = 'Insurance?';
    renderBlackjackHudAndTable();
    return;
  }
  if (pEv.isNaturalBj || BJ.evaluateHand(bjRuntime.dealerCards).isNaturalBj) {
    await bjFinishRound();
    return;
  }
  bjRuntime.phase = 'PLAYING';
  bjRuntime.bannerMsg = 'Your Turn — Hit, Stand, Double, Split or Surrender';
  renderBlackjackHudAndTable();
}

async function bjResolveInsurance(take) {
  if (bjRuntime.phase !== 'INSURANCE') return;
  const bj = rootState.blackjack;
  const p = bjRuntime.hands[0];
  if (take) {
    const ins = Math.floor(p.bet * 0.5);
    if (bj.chips >= ins) {
      bj.chips -= ins;
      bjRuntime.insuranceBet = ins;
      sfx.chipClink();
    }
  }
  const dBj = BJ.evaluateHand(bjRuntime.dealerCards).isNaturalBj;
  const pBj = BJ.evaluateHand(p.cards).isNaturalBj;
  if (dBj || pBj) {
    await bjFinishRound();
    return;
  }
  bjRuntime.phase = 'PLAYING';
  bjRuntime.bannerMsg = take ? 'No Dealer Blackjack — Your Turn' : 'Your Turn — Choose Action';
  renderBlackjackHudAndTable();
}

async function bjAdvanceOrFinish() {
  while (bjRuntime.activeHandIdx < bjRuntime.hands.length) {
    const h = bjRuntime.hands[bjRuntime.activeHandIdx];
    const ev = BJ.evaluateHand(h.cards);
    if (!h.surrendered && !ev.isBust && ev.total < 21 && !(h.fromSplit && h.cards[0].r === 'A' && h.cards.length >= 2)) {
      bjRuntime.phase = 'PLAYING';
      bjRuntime.bannerMsg = bjRuntime.hands.length > 1 ? `Hand ${bjRuntime.activeHandIdx + 1} of ${bjRuntime.hands.length}` : 'Your Turn';
      renderBlackjackHudAndTable();
      return;
    }
    bjRuntime.activeHandIdx++;
  }
  await bjFinishRound();
}

async function bjHit() {
  if (bjRuntime.phase !== 'PLAYING' || bjRuntime.actionLock) return;
  const h = bjRuntime.hands[bjRuntime.activeHandIdx];
  if (!h) return;
  bjEnsureShoe();
  h.cards.push(BJ.drawCard(bjRuntime.shoe));
  sfx.unlock(); sfx.cardSlide(); triggerHaptic('card');
  renderBlackjackHudAndTable(99, -1, bjRuntime.activeHandIdx, h.cards.length - 1);
  const ev = BJ.evaluateHand(h.cards);
  if (ev.isBust || ev.total === 21) {
    bjRuntime.actionLock = true;
    try {
      await sleep(220);
      bjRuntime.activeHandIdx++;
      await bjAdvanceOrFinish();
    } finally {
      bjRuntime.actionLock = false;
    }
  }
}

async function bjStand() {
  if (bjRuntime.phase !== 'PLAYING' || bjRuntime.actionLock) return;
  bjRuntime.actionLock = true;
  try {
    sfx.unlock(); sfx.safeDialClick();
    bjRuntime.activeHandIdx++;
    await bjAdvanceOrFinish();
  } finally {
    bjRuntime.actionLock = false;
  }
}

async function bjDouble() {
  if (bjRuntime.phase !== 'PLAYING' || bjRuntime.actionLock) return;
  const bj = rootState.blackjack;
  const perks = bj.perks || {};
  const allowDas = (perks.splitMastery || 0) >= 1;
  const h = bjRuntime.hands[bjRuntime.activeHandIdx];
  if (!h || h.cards.length !== 2 || (h.fromSplit && !allowDas)) return;
  const isFree = BJ.canFreeDoubleHand(h.cards, perks);
  if (!isFree && bj.chips < h.bet) return;
  bjRuntime.actionLock = true;
  try {
    if (isFree) {
      h.freeDoubled = true;
      h.freeDoubleBonus = h.bet;
      showToast('FREE DOUBLE!', '9–11 doubled at 0 extra chip cost!');
    } else {
      bj.chips -= h.bet;
      h.bet *= 2;
    }
    h.doubled = true;
    bjEnsureShoe();
    h.cards.push(BJ.drawCard(bjRuntime.shoe));
    sfx.unlock(); sfx.chipClink(); sfx.cardSlide();
    renderBlackjackHudAndTable(99, -1, bjRuntime.activeHandIdx, h.cards.length - 1);
    await sleep(320);
    bjRuntime.activeHandIdx++;
    await bjAdvanceOrFinish();
  } finally {
    bjRuntime.actionLock = false;
  }
}

async function bjSplit() {
  if (bjRuntime.phase !== 'PLAYING' || bjRuntime.actionLock) return;
  const bj = rootState.blackjack;
  const maxSplitHands = (bj.perks?.splitMastery || 0) >= 1 ? 3 : 2;
  const h = bjRuntime.hands[bjRuntime.activeHandIdx];
  if (!h || !BJ.canSplitHand(h.cards, bjRuntime.hands.length, maxSplitHands) || bj.chips < h.bet) return;
  bjRuntime.actionLock = true;
  try {
    bj.chips -= h.bet;
    const c2 = h.cards.pop();
    h.fromSplit = true;
    const h2 = { cards: [c2], bet: h.bet, doubled: false, surrendered: false, fromSplit: true, outcome: '', label: '', payout: 0, net: 0 };
    bjEnsureShoe(); h.cards.push(BJ.drawCard(bjRuntime.shoe));
    bjEnsureShoe(); h2.cards.push(BJ.drawCard(bjRuntime.shoe));
    bjRuntime.hands.push(h2);
    sfx.unlock(); sfx.chipClink(); sfx.cardSlide();
    renderBlackjackHudAndTable(99, -1, bjRuntime.activeHandIdx, 1);
    await sleep(220);
    await bjAdvanceOrFinish();
  } finally {
    bjRuntime.actionLock = false;
  }
}

async function bjSurrender() {
  if (bjRuntime.phase !== 'PLAYING' || bjRuntime.actionLock) return;
  const h = bjRuntime.hands[bjRuntime.activeHandIdx];
  if (!h || h.cards.length !== 2 || h.fromSplit || bjRuntime.hands.length !== 1) return;
  bjRuntime.actionLock = true;
  try {
    h.surrendered = true;
    sfx.unlock(); sfx.tableLose();
    bjRuntime.activeHandIdx++;
    await bjAdvanceOrFinish();
  } finally {
    bjRuntime.actionLock = false;
  }
}

async function bjFinishRound() {
  if (bjRuntime.phase === 'DEALER' || bjRuntime.phase === 'RESULT') return;
  const bj = rootState.blackjack;
  bjRuntime.phase = 'DEALER';
  bjRuntime.actionLock = true;
  bjRuntime.dealerHoleHidden = false;
  sfx.cardFlip();
  renderBlackjackHudAndTable(99, 1, -1, 99);
  await sleep(340);

  const anyLive = bjRuntime.hands.some((h) => !h.surrendered && !BJ.evaluateHand(h.cards).isBust);
  const anyNonNatural = bjRuntime.hands.some((h) => !h.surrendered && !BJ.evaluateHand(h.cards).isBust && !(BJ.evaluateHand(h.cards).isNaturalBj && !h.fromSplit));
  if (anyLive && anyNonNatural && !BJ.evaluateHand(bjRuntime.dealerCards).isNaturalBj) {
    while (BJ.evaluateHand(bjRuntime.dealerCards).total < 17) {
      bjEnsureShoe();
      bjRuntime.dealerCards.push(BJ.drawCard(bjRuntime.shoe));
      sfx.cardSlide();
      renderBlackjackHudAndTable(bjRuntime.dealerCards.length - 1, -1, -1, 99);
      await sleep(340);
    }
  }

  const vip = BJ.getVipCrossEraBonuses(bj);
  const res = BJ.resolveRoundPayouts(bjRuntime.hands, bjRuntime.dealerCards, bj.streak, bjRuntime.insuranceBet, {
    naturalBjMult: (bj.perks?.natural2to1 || 0) >= 1 ? 2.0 : 1.5,
    bjProfitMult: vip.bjProfitMult,
    streakShieldActive: (bj.perks?.streakShield || 0) >= 1 && !bj.shoeShieldUsed,
  });
  bj.chips += res.totalReturned;
  bj.streak = res.nextStreak;
  if (res.shieldUsed) {
    bj.shoeShieldUsed = true;
    showToast('Velvet Streak Shield!', `Saved your ${bj.streak}-win Hot-Shoe Streak!`);
  }
  if (bj.streak > bj.bestStreak) bj.bestStreak = bj.streak;
  bj.stats.hands += bjRuntime.hands.length;
  bj.stats.wins += res.winHands;
  bj.stats.losses += res.lossHands;
  bj.stats.pushes += res.pushHands;
  bj.stats.blackjacks += res.naturalBjCount;
  bj.stats.netProfit += res.net;

  res.results.forEach((r, i) => {
    if (bjRuntime.hands[i]) {
      bjRuntime.hands[i].outcome = r.outcome;
      bjRuntime.hands[i].label = r.label;
      bjRuntime.hands[i].payout = r.payout;
      bjRuntime.hands[i].net = r.net;
    }
  });

  if (res.net > bj.stats.biggestHand) bj.stats.biggestHand = res.net;
  if (res.net > 0) {
    const bjRatio = (bj.perks?.natural2to1 || 0) >= 1 ? '2:1' : '3:2';
    const label = res.naturalBjCount > 0 ? `Natural Blackjack ${bjRatio}!` : (bjRuntime.hands.length > 1 ? 'Split Hand Win' : 'Winning Hand');
    bj.bigHands.unshift({ label: `${label} (${res.streakMultUsed.toFixed(2)}×)`, amount: res.net });
    bj.bigHands = bj.bigHands.slice(0, 20);
    bjRuntime.bannerMsg = res.naturalBjCount > 0 ? `BLACKJACK! +${fmtNum(res.net, 0)} Chips` : `YOU WIN! +${fmtNum(res.net, 0)} Chips`;
    bjRuntime.bannerCls = res.naturalBjCount > 0 ? 'bj' : 'win';
    if (res.naturalBjCount > 0) {
      sfx.blackjackFanfare();
      triggerHaptic('bigWin');
      playCelebration('blackjack', { era: 'blackjack' });
    } else {
      sfx.win(1, Math.min(4, bj.streak));
      triggerHaptic('win');
    }
  } else if (res.net === 0) {
    bjRuntime.bannerMsg = 'PUSH — Wager Returned';
    bjRuntime.bannerCls = '';
  } else {
    bjRuntime.bannerMsg = res.dealerEval.isNaturalBj ? `DEALER BLACKJACK (${fmtNum(res.net, 0)})` : `DEALER WINS (${fmtNum(res.net, 0)})`;
    bjRuntime.bannerCls = 'lose';
    sfx.tableLose();
  }

  const handWager = bjRuntime.hands.reduce((a, x) => a + x.bet, 0);
  const bjEv = getDailyGrandEvent();
  if (bjEv.id === 'blackjackRoyale' && res.net > 0) {
    const bonus = Math.round(res.net * 0.20);
    if (bonus > 0) { rootState.blackjack.chips += bonus; res.net += bonus; }
  }
  uiHooks.recordCasinoWagerOutcome('blackjack', handWager, Math.max(0, handWager + res.net));
  bjRuntime.mainBet = 0;
  bjRuntime.ppBet = 0;
  bjRuntime.t213Bet = 0;
  bjRuntime.insuranceBet = 0;
  bjRuntime.actionLock = false;
  bjRuntime.phase = 'RESULT';
  uiHooks.recordResortActivity('bjHands', bjRuntime.hands.length, { wager: handWager });
  if (res.winHands > 0) uiHooks.recordResortActivity('bjWins', res.winHands);
  if (res.naturalBjCount > 0) uiHooks.recordResortActivity('bjNatural', res.naturalBjCount);
  if (res.net > 0 && (res.naturalBjCount > 0 || res.net >= Math.max(250, bjLimits().min * 10))) {
    uiHooks.recordResortActivity('bigWins', 1);
  }
  checkTrophies();
  saveState();
  renderSharedCasinoHeader();
  renderBlackjackAll();
  uiHooks.renderVideoPokerAll();
  uiHooks.renderRouletteAll();
}

function bjRebetAndDeal() {
  if (bjRuntime.phase !== 'RESULT') return;
  bjRuntime.phase = 'BETTING';
  bjRuntime.hands = [];
  bjRuntime.dealerCards = [];
  bjRebet();
  if (bjRuntime.mainBet >= bjLimits().min) bjDealHand();
}

function bjBreakBank() {
  if (isBlackjackBusy() || uiHooks.isVideoPokerBusy() || uiHooks.isRouletteBusy() || uiHooks.isBaccaratBusy() || uiHooks.isCrapsBusy()) {
    showToast('Finish Current Hand', 'Complete your active casino hand before Breaking the Bank!');
    return;
  }
  uiHooks.stopRouletteAutoTimer();
  uiHooks.refundCrapsPendingBets();
  const bj = rootState.blackjack;
  const target = BJ.getBankBreakTarget(bj.bankBreaks);
  if (bj.chips < target) return;
  bjRuntime.mainBet = 0;
  bjRuntime.ppBet = 0;
  bjRuntime.t213Bet = 0;
  bjRuntime.insuranceBet = 0;
  bj.bankBreaks++;
  bj.crownTokens = (bj.crownTokens || 0) + 1;
  bj.totalCrownTokensEarned = (bj.totalCrownTokensEarned || 0) + 1;
  bj.chips = BJ.WELCOME_COMP_CHIPS * Math.pow(5, bj.bankBreaks);
  bj.streak = 0;
  sfx.ascend(); triggerHaptic('jackpot'); playCelebration('jackpot', { era: 'blackjack' }); triggerCabinetShake('heavy');
  showToast(`BANK BROKEN ×${bj.bankBreaks}!`, `+1 VIP Crown Token & +20% All-Era Slot Mult! New stake: ${fmtNum(bj.chips, 0)} Chips!`);
  bjRuntime.phase = 'BETTING';
  bjRuntime.hands = [];
  bjRuntime.dealerCards = [];
  checkTrophies();
  updateHud();
  saveState();
  renderSharedCasinoHeader();
  renderBlackjackAll();
  uiHooks.renderVideoPokerAll();
  uiHooks.renderRouletteAll();
  uiHooks.renderBaccaratAll();
  uiHooks.renderCrapsAll();
  uiHooks.renderResortHub();
}


function bindBlackjackEvents() {
  if (dom.bjWorkspace) {
    dom.bjWorkspace.addEventListener('click', (ev) => {
      const bj = rootState.blackjack;
      const spotBtn = ev.target.closest('[data-bj-spot]');
      if (spotBtn) { bjRuntime.activeSpot = spotBtn.dataset.bjSpot; renderBlackjackHudAndTable(); return; }
      const chipBtn = ev.target.closest('[data-bj-chip]');
      if (chipBtn && !chipBtn.disabled) { bjAddChip(Number(chipBtn.dataset.bjChip)); return; }
      const tabBtn = ev.target.closest('[data-bj-pane]');
      if (tabBtn) {
        bjRuntime.activePane = tabBtn.dataset.bjPane;
        dom.bjWorkspace.querySelectorAll('.bj-tab-btn').forEach((b) => b.classList.toggle('active', b === tabBtn));
        dom.bjWorkspace.querySelectorAll('.bj-pane').forEach((p) => p.classList.toggle('active', p.id === bjRuntime.activePane));
        renderBlackjackSidePanels();
        if (bjRuntime.activePane === 'bjPaneMissions') uiHooks.renderResortHub();
        if (bjRuntime.activePane === 'bjPaneStats') {
          uiHooks.renderRouletteAll();
          uiHooks.renderBaccaratAll();
          uiHooks.renderCrapsAll();
        }
        return;
      }
      const unlTbl = ev.target.closest('[data-bj-unlock-table]');
      if (unlTbl && !unlTbl.disabled) {
        if (isBlackjackBusy()) {
          showToast('Finish Current Hand', 'Complete your active Blackjack hand before switching tables!');
          return;
        }
        const t = BJ.getTableById(unlTbl.dataset.bjUnlockTable);
        if (bj.chips >= t.unlockCost) {
          bj.chips -= t.unlockCost;
          bj.unlockedTables[t.id] = true;
          bj.activeTable = t.id;
          bjRefundPendingBets();
          sfx.ascend();
          showToast(`${t.name} Unlocked!`, `Now seated at ${t.name}!`);
          saveState(); renderBlackjackAll();
        }
        return;
      }
      const sitTbl = ev.target.closest('[data-bj-table]');
      if (sitTbl) {
        if (isBlackjackBusy()) {
          showToast('Finish Current Hand', 'Complete your active Blackjack hand before switching tables!');
          return;
        }
        bj.activeTable = sitTbl.dataset.bjTable;
        bjRefundPendingBets();
        sfx.chipClink();
        saveState(); renderBlackjackAll();
        return;
      }
      const buyFelt = ev.target.closest('[data-bj-buy-felt]');
      if (buyFelt && !buyFelt.disabled) {
        const f = BJ.FELT_THEMES.find((x) => x.id === buyFelt.dataset.bjBuyFelt);
        if (f && bj.chips >= f.cost) {
          bj.chips -= f.cost; bj.unlockedFelts[f.id] = true; bj.activeFelt = f.id;
          sfx.upgrade(); saveState(); renderBlackjackAll();
        }
        return;
      }
      const useFelt = ev.target.closest('[data-bj-felt]');
      if (useFelt) { bj.activeFelt = useFelt.dataset.bjFelt; sfx.safeDialClick(); saveState(); renderBlackjackAll(); return; }
      const buyBack = ev.target.closest('[data-bj-buy-back]');
      if (buyBack && !buyBack.disabled) {
        const cb = BJ.CARD_BACKS.find((x) => x.id === buyBack.dataset.bjBuyBack);
        if (cb && bj.chips >= cb.cost) {
          bj.chips -= cb.cost; bj.unlockedCardBacks[cb.id] = true; bj.activeCardBack = cb.id;
          sfx.upgrade(); saveState(); renderBlackjackAll();
        }
        return;
      }
      const useBack = ev.target.closest('[data-bj-back]');
      if (useBack) { bj.activeCardBack = useBack.dataset.bjBack; sfx.safeDialClick(); saveState(); renderBlackjackAll(); return; }
      const buyPerk = ev.target.closest('[data-bj-buy-perk]');
      if (buyPerk && !buyPerk.disabled) {
        const p = BJ.VIP_PERKS.find((x) => x.id === buyPerk.dataset.bjBuyPerk);
        const lv = bj.perks?.[p?.id] || 0;
        if (p && lv < p.max && (bj.crownTokens || 0) >= p.cost) {
          bj.crownTokens -= p.cost;
          bj.perks[p.id] = lv + 1;
          sfx.ascend(); triggerHaptic('bigWin');
          showToast(`VIP Perk: ${p.name}`, p.desc);
          checkTrophies(); updateHud(); saveState(); renderBlackjackAll();
        }
        return;
      }
      const buyResort = ev.target.closest('[data-bj-buy-resort]');
      if (buyResort && !buyResort.disabled) {
        const w = BJ.RESORT_WINGS.find((x) => x.id === buyResort.dataset.bjBuyResort);
        const lv = bj.resort?.[w?.id] || 0;
        const cost = w ? BJ.getResortWingCost(w, lv) : Infinity;
        if (w && lv < w.max && bj.chips >= cost) {
          bj.chips -= cost;
          bj.resort[w.id] = lv + 1;
          sfx.upgrade(); triggerHaptic('chip');
          showToast(`${w.name} Lv ${lv + 1}!`, w.desc);
          checkTrophies(); updateHud(); saveState(); renderBlackjackAll();
        }
        return;
      }
      const jump = ev.target.closest('[data-bj-jump-era]');
      if (jump) { switchEra(jump.dataset.bjJumpEra); return; }
    });
  }
  if (dom.bjClearBetBtn) dom.bjClearBetBtn.addEventListener('click', bjClearBet);
  if (dom.bjRebetBtn) dom.bjRebetBtn.addEventListener('click', bjRebet);
  if (dom.bjDoubleBetBtn) dom.bjDoubleBetBtn.addEventListener('click', () => {
    if (bjRuntime.phase !== 'BETTING' || bjRuntime.mainBet <= 0) return;
    const { max } = bjLimits();
    const extra = Math.min(bjRuntime.mainBet, max - bjRuntime.mainBet, rootState.blackjack.chips);
    if (extra > 0) { rootState.blackjack.chips -= extra; bjRuntime.mainBet += extra; sfx.chipClink(); renderBlackjackHudAndTable(); }
  });
  if (dom.bjMaxBetBtn) dom.bjMaxBetBtn.addEventListener('click', () => {
    if (bjRuntime.phase !== 'BETTING') return;
    bjRefundPendingBets();
    const { min, max } = bjLimits();
    const amt = Math.min(max, rootState.blackjack.chips);
    if (amt >= min) { rootState.blackjack.chips -= amt; bjRuntime.mainBet = amt; sfx.chipClink(); renderBlackjackHudAndTable(); }
  });
  if (dom.bjDealBtn) dom.bjDealBtn.addEventListener('click', () => bjDealHand());
  if (dom.bjRebuyBtn) dom.bjRebuyBtn.addEventListener('click', () => {
    rootState.blackjack.chips += BJ.EMERGENCY_REBUY_CHIPS;
    sfx.chipClink();
    showToast('Lounge Comp!', `+${BJ.EMERGENCY_REBUY_CHIPS} Blackjack Chips added!`);
    saveState(); renderBlackjackAll();
  });
  if (dom.bjInsYesBtn) dom.bjInsYesBtn.addEventListener('click', () => bjResolveInsurance(true));
  if (dom.bjInsNoBtn) dom.bjInsNoBtn.addEventListener('click', () => bjResolveInsurance(false));
  if (dom.bjHitBtn) dom.bjHitBtn.addEventListener('click', () => bjHit());
  if (dom.bjStandBtn) dom.bjStandBtn.addEventListener('click', () => bjStand());
  if (dom.bjDoubleBtn) dom.bjDoubleBtn.addEventListener('click', () => bjDouble());
  if (dom.bjSplitBtn) dom.bjSplitBtn.addEventListener('click', () => bjSplit());
  if (dom.bjSurrenderBtn) dom.bjSurrenderBtn.addEventListener('click', () => bjSurrender());
  if (dom.bjRebetDealBtn) dom.bjRebetDealBtn.addEventListener('click', () => bjRebetAndDeal());
  if (dom.bjNewBetBtn) dom.bjNewBetBtn.addEventListener('click', () => {
    bjRuntime.phase = 'BETTING'; bjRuntime.hands = []; bjRuntime.dealerCards = [];
    bjRuntime.bannerMsg = 'Place your wager and press DEAL'; bjRuntime.bannerCls = ''; bjRuntime.sideBetMsg = '';
    renderBlackjackHudAndTable();
  });
  if (dom.casinoSharedBankBreakBtn) dom.casinoSharedBankBreakBtn.addEventListener('click', bjBreakBank);
  if (dom.empireSubPerksBtn && dom.empireSubSalonBtn) {
    dom.empireSubPerksBtn.addEventListener('click', () => {
      dom.empireSubPerksBtn.classList.add('active');
      dom.empireSubSalonBtn.classList.remove('active');
      if (dom.empirePerksView) dom.empirePerksView.style.display = 'block';
      if (dom.empireSalonView) dom.empireSalonView.style.display = 'none';
    });
    dom.empireSubSalonBtn.addEventListener('click', () => {
      dom.empireSubSalonBtn.classList.add('active');
      dom.empireSubPerksBtn.classList.remove('active');
      if (dom.empirePerksView) dom.empirePerksView.style.display = 'none';
      if (dom.empireSalonView) dom.empireSalonView.style.display = 'block';
    });
  }
  if (dom.casinoStatsFilterBar) {
    dom.casinoStatsFilterBar.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-cfilter]');
      if (!b) return;
      runtime.casinoStatsFilter = b.dataset.cfilter || 'all';
      applyCasinoStatsFilter();
    });
  }
  if (dom.bjHallOfFame) {
    dom.bjHallOfFame.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-bj-card]');
      if (!btn) return;
      const h = rootState.blackjack.bigHands?.[Number(btn.dataset.bjCard)];
      if (h) uiHooks.exportTrophyCardPNG({ era: 'X. VIP Blackjack', label: h.label, amount: h.amount, ts: h.ts });
    });
  }
  if (dom.bjMobileNav) {
    dom.bjMobileNav.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-bj-mob]');
      if (!btn) return;
      const view = btn.dataset.bjMob;
      bjRuntime.activeMobView = view;
      runtime.bjActiveMobView = view;
      dom.app.setAttribute('data-bj-mob', view);
      dom.bjMobileNav.querySelectorAll('.bj-mob-btn').forEach((b) => b.classList.toggle('active', b === btn));
      if (view !== 'table') {
        const gameMap = { videopoker: 'vpPaneMachines', roulette: 'rlPaneTables', baccarat: 'bcPaneTables', craps: 'crPaneTables' };
        const mapped = (view === 'bjPaneTables' && gameMap[rootState.casinoGame]) ? gameMap[rootState.casinoGame] : view;
        bjRuntime.activePane = mapped;
        dom.bjWorkspace.querySelectorAll('.bj-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.bjPane === mapped));
        dom.bjWorkspace.querySelectorAll('.bj-pane').forEach((p) => p.classList.toggle('active', p.id === mapped));
        renderBlackjackSidePanels();
        if (rootState.casinoGame === 'videopoker') uiHooks.renderVideoPokerAll();
        if (rootState.casinoGame === 'roulette') uiHooks.renderRouletteAll();
        if (rootState.casinoGame === 'baccarat') uiHooks.renderBaccaratAll();
        if (rootState.casinoGame === 'craps') uiHooks.renderCrapsAll();
        if (mapped === 'bjPaneMissions') uiHooks.renderResortHub();
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
      scheduleMobileScrollLock();
    });
  }
}

export {
  bindBlackjackEvents,
  bjAddChip,
  bjAdvanceOrFinish,
  bjBreakBank,
  bjClearBet,
  bjDealHand,
  bjDouble,
  bjEnsureShoe,
  bjFinishRound,
  bjHit,
  bjLimits,
  bjRebet,
  bjRebetAndDeal,
  bjRefundPendingBets,
  bjRenderCardsInto,
  bjResetRuntime,
  bjResolveInsurance,
  bjRuntime,
  bjSplit,
  bjStand,
  bjSurrender,
  bjTotalPendingBet,
  enterBlackjack,
  exitBlackjack,
  isBlackjackBusy,
  renderBlackjackAll,
  renderBlackjackHudAndTable,
  renderBlackjackSidePanels,
  renderSharedCasinoHeader,
  syncBlackjackMasteryChips,
};
