/* =========================================================================
   SOLIS CLICKER — XI. GRAND VIP VIDEO POKER CONTROLLER (videopoker-ui.js)
   Shares Wing X VIP Casino Floor, Chips, Crowns, Card Backs & Resort Wings
   Supports 4 Paytables · 1/3/5/10-Play · STP · Ultimate X · Dream Card
   Zero circular imports (Layer 5b)
   ========================================================================= */
import { SolisBlackjack as BJ } from './blackjack-engine.js';
import { SolisVideoPoker as VP } from './videopoker-engine.js';
import { getDailyGrandEvent } from './resort-engine.js';
import { sfx, triggerHaptic } from '../core/audio.js';
import { dom, runtime, setText } from '../core/dom.js';
import { uiHooks } from '../core/hooks.js';
import { fmtNum, rootState, saveState } from '../core/state.js';
import { playCelebration } from '../engine/celebrations.js';
import { abortActiveSpinOrBonus, checkTrophies, showToast, triggerCabinetShake } from '../engine/fx-bounties.js';
import { clearMobileBonusBanner, scheduleMobileScrollLock } from '../engine/overlays.js';
import { hideSymbolPopover } from '../engine/reels.js';
import { closeEraPicker, updateEraSwitcherUI } from '../ui/panels.js';

const vpRuntime = {
  phase: 'BETTING', // BETTING | DEALING | HOLDING | DRAWING | RESULT | DOUBLE
  initialCards: [],
  held: [false, false, false, false, false],
  replacedMask: [false, false, false, false, false],
  baseDeckRemaining: [],
  dreamCardIdx: -1,
  dreamPending: false,
  stpMult: 1,
  drawnHands: [],
  lastBestHand: null,
  doubleAvailable: 0,
  doubleStake: 0,
  doubleCount: 0,
  doubleDealerCard: null,
  doublePickCards: [],
  doublePickedIdx: -1,
  doubleResult: '',
  doubleRevealedAll: false,
  bannerMsg: 'Select your machine & press DEAL',
  bannerCls: '',
  lastHint: '',
  lastHintMask: [false, false, false, false, false],
  animToken: 0,
  animPhase: '', // '' | 'deal' | 'dreamReveal' | 'draw'
  justHeldIdx: -1,
  paytableExpanded: false,
  countUpRaf: 0,
  fxTimer: 0,
};

function cancelVpAnimations() {
  vpRuntime.animToken++;
  if (vpRuntime.countUpRaf) {
    cancelAnimationFrame(vpRuntime.countUpRaf);
    vpRuntime.countUpRaf = 0;
  }
  vpRuntime.dreamPending = false;
  vpRuntime.animPhase = '';
  vpRuntime.justHeldIdx = -1;
}

function triggerVpFxBanner(text, cls = 'gold') {
  if (!dom.vpFxBanner || rootState.lowFx) return;
  if (vpRuntime.fxTimer) { clearTimeout(vpRuntime.fxTimer); vpRuntime.fxTimer = 0; }
  dom.vpFxBanner.textContent = text;
  dom.vpFxBanner.className = `vp-fx-banner ${cls}`;
  // Force reflow so rapid consecutive bursts replay cleanly
  void dom.vpFxBanner.offsetWidth;
  dom.vpFxBanner.classList.add('show');
  vpRuntime.fxTimer = setTimeout(() => {
    if (dom.vpFxBanner) dom.vpFxBanner.classList.remove('show');
    vpRuntime.fxTimer = 0;
  }, 1150);
}

function animateVpWinBanner(label, targetAmount, myToken) {
  if (!dom.vpBannerMsg || rootState.lowFx || targetAmount <= 0) return;
  const start = performance.now();
  const duration = 380;
  const step = (now) => {
    if (vpRuntime.animToken !== myToken || !dom.vpBannerMsg) {
      vpRuntime.countUpRaf = 0;
      return;
    }
    const t = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const val = Math.round(targetAmount * eased);
    dom.vpBannerMsg.textContent = `${label} — WON +${fmtNum(val, 0)} CHIPS!`;
    if (t < 1) {
      vpRuntime.countUpRaf = requestAnimationFrame(step);
    } else {
      dom.vpBannerMsg.textContent = `${label} — WON +${fmtNum(targetAmount, 0)} CHIPS!`;
      vpRuntime.countUpRaf = 0;
    }
  };
  vpRuntime.countUpRaf = requestAnimationFrame(step);
}

function isVideoPokerBusy() {
  return vpRuntime.phase === 'DEALING' || vpRuntime.phase === 'HOLDING' || vpRuntime.phase === 'DRAWING' || vpRuntime.phase === 'DOUBLE';
}

function getActiveDenom() {
  const bj = rootState.blackjack;
  const vp = rootState.videopoker;
  const denoms = VP.getVpDenoms(bj?.bankBreaks || 0);
  const idx = Math.max(0, Math.min(denoms.length - 1, vp?.denomIdx || 0));
  return denoms[idx];
}

function getCurrentDealBet() {
  const vp = rootState.videopoker;
  return VP.getVpDealBet(getActiveDenom(), vp.activeMode, vp.activePlayCount);
}

function activateCasinoPane(paneId) {
  if (!dom.bjWorkspace) return;
  dom.bjWorkspace.querySelectorAll('.bj-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.bjPane === paneId));
  dom.bjWorkspace.querySelectorAll('.bj-pane').forEach((p) => p.classList.toggle('active', p.id === paneId));
}

function getVpUxKey(vp = rootState.videopoker) {
  return `${vp?.activeVariant || 'job'}|${vp?.activeMode || 'classic'}|${vp?.denomIdx || 0}`;
}

function getActiveUxMults(vp = rootState.videopoker) {
  if (!vp) return [1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  if (!vp.uxMultsByKey || typeof vp.uxMultsByKey !== 'object') vp.uxMultsByKey = {};
  const key = getVpUxKey(vp);
  if (!Array.isArray(vp.uxMultsByKey[key])) {
    const isLegacyEmpty = Object.keys(vp.uxMultsByKey).length === 0 && Array.isArray(vp.uxMults);
    vp.uxMultsByKey[key] = isLegacyEmpty
      ? Array.from({ length: 10 }, (_, i) => Math.max(1, Math.min(12, Math.floor(Number(vp.uxMults[i]) || 1))))
      : [1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  }
  vp.uxMults = vp.uxMultsByKey[key];
  return vp.uxMults;
}

function vpResetRuntime() {
  cancelVpAnimations();
  vpRuntime.phase = 'BETTING';
  vpRuntime.initialCards = [];
  vpRuntime.baseDeckRemaining = [];
  vpRuntime.held = [false, false, false, false, false];
  vpRuntime.autoHeldMask = [false, false, false, false, false];
  vpRuntime.drawnHands = [];
  vpRuntime.lastBestHand = null;
  vpRuntime.stpMult = 1;
  vpRuntime.dreamCardIdx = -1;
  vpRuntime.dreamPending = false;
  vpRuntime.dreamRevealed = false;
  vpRuntime.doubleAvailable = 0;
  vpRuntime.doubleStake = 0;
  vpRuntime.doubleCount = 0;
  vpRuntime.doubleDealerCard = null;
  vpRuntime.doublePickCards = [];
  vpRuntime.doublePickedIdx = -1;
  vpRuntime.doubleResult = '';
  vpRuntime.doubleRevealedAll = false;
  vpRuntime.animPhase = '';
  vpRuntime.bannerMsg = 'Select your machine & press DEAL';
  vpRuntime.bannerCls = '';
}

function enterVideoPoker(opts = {}) {
  const bj = rootState.blackjack;
  if (!bj?.unlocked) {
    showToast('Grand VIP Video Poker Locked', 'Reach Modern Age Prestige IV and build The Quantum Spire in the Pantheon tab!');
    return;
  }
  if (uiHooks.isBlackjackBusy()) {
    showToast('Finish Current Hand', 'Complete your active Blackjack hand before switching to Video Poker!');
    return;
  }
  if (uiHooks.isRouletteBusy()) {
    showToast('Spin In Progress', 'Wait for your Roulette spin to finish before switching to Video Poker!');
    return;
  }
  if (uiHooks.isBaccaratBusy()) {
    showToast('Squeeze In Progress', 'Reveal your Baccarat hand before switching to Video Poker!');
    return;
  }
  if (uiHooks.isCrapsBusy()) {
    showToast('Roll In Progress', 'Wait for your Craps roll to finish before switching to Video Poker!');
    return;
  }
  uiHooks.stopRouletteAutoTimer();
  uiHooks.refundBlackjackPendingBets();
  uiHooks.refundCrapsPendingBets();
  if (runtime.phase !== 'IDLE') abortActiveSpinOrBonus();
  if (runtime.activeScarabEl) { runtime.activeScarabEl.remove(); runtime.activeScarabEl = null; }
  clearMobileBonusBanner();
  uiHooks.syncBlackjackMasteryChips(!opts.silent);

  rootState.inBlackjack = true;
  rootState.casinoGame = 'videopoker';
  closeEraPicker();
  dom.app.classList.add('mode-blackjack');
  if (dom.bjWorkspace) dom.bjWorkspace.setAttribute('data-casino-game', 'videopoker');
  dom.app.setAttribute('data-bj-mob', runtime.bjActiveMobView || 'table');
  if (dom.btnCasinoFloorBj) dom.btnCasinoFloorBj.classList.remove('active');
  if (dom.btnCasinoFloorVp) dom.btnCasinoFloorVp.classList.add('active');
  if (dom.btnCasinoFloorRl) dom.btnCasinoFloorRl.classList.remove('active');
  if (dom.btnCasinoFloorBc) dom.btnCasinoFloorBc.classList.remove('active');
  if (dom.btnCasinoFloorCr) dom.btnCasinoFloorCr.classList.remove('active');
  const bjTablesActive = dom.bjWorkspace?.querySelector('#bjPaneTables.active, #rlPaneTables.active, #bcPaneTables.active, #crPaneTables.active');
  if (bjTablesActive || !dom.bjWorkspace?.querySelector('.bj-pane.active')) {
    activateCasinoPane('vpPaneMachines');
  }
  const mobTblSpan = dom.bjMobileNav?.querySelector('[data-bj-mob="bjPaneTables"] span');
  if (mobTblSpan) mobTblSpan.textContent = 'Machines';
  hideSymbolPopover();
  if (!opts.silent) { sfx.unlock(); sfx.chipClink(); }
  saveState();
  updateEraSwitcherUI();
  uiHooks.renderSharedCasinoHeader();
  renderVideoPokerAll();
  uiHooks.refreshCasinoSidePanels();
  uiHooks.renderResortHub();
  scheduleMobileScrollLock();
}

function renderVideoPokerHud() {
  if (!dom.vpCabinet) return;
  const bj = rootState.blackjack;
  const vp = rootState.videopoker;
  const variant = VP.getVariantById(vp.activeVariant);
  const mode = VP.getModeById(vp.activeMode);
  const denom = getActiveDenom();
  const dealBet = getCurrentDealBet();
  const vip = BJ.getVipCrossEraBonuses(bj);
  const usesUx = mode.id === 'ultimatex' || mode.id === 'uxDreamGold';

  setText(dom.sanctumHeaderSub, `Grand VIP Salon · ${variant.name} · ${vp.activePlayCount}-Play ${mode.short}`);
  setText(dom.vpChipsVal, fmtNum(bj.chips, 0));
  setText(dom.vpChipsSub, vip.passiveChipsPerSec > 0
    ? `Mastery: +${fmtNum(bj.totalMasteryChipsEarned, 0)} · +${fmtNum(vip.passiveChipsPerSec, 0)}/s`
    : `Crowns: 👑 ${bj.crownTokens || 0}`);
  setText(dom.vpMachineNameVal, variant.short);
  setText(dom.vpMachineModeLbl, `${vp.activePlayCount}-Play · ${mode.short}`);
  setText(dom.vpDenomVal, `${fmtNum(denom, 0)} / coin`);
  setText(dom.vpBetTotalLbl, `Total Bet: ${fmtNum(dealBet, 0)} (${mode.coinsPerHand * vp.activePlayCount} coins)`);

  let multText = '1× Base';
  if (mode.id === 'stp') {
    multText = vpRuntime.stpMult > 1 ? `STP ${vpRuntime.stpMult}×!` : 'STP Ready';
  } else if (usesUx) {
    const activeSlice = getActiveUxMults(vp).slice(0, vp.activePlayCount);
    const maxUx = Math.max(1, ...activeSlice);
    const boosted = activeSlice.filter((m) => m > 1).length;
    multText = boosted > 0 ? `UX up to ${maxUx}× (${boosted})` : 'UX Active';
  } else if (mode.id === 'dreamcard') {
    multText = vpRuntime.dreamCardIdx >= 0 ? 'DREAM CARD!' : '50% Dream';
  }
  setText(dom.vpMultStatusVal, multText);
  setText(dom.vpCrownVal, `Bank Breaks: ${bj.bankBreaks || 0}`);
  setText(dom.vpHeaderTag, `${variant.name.toUpperCase()} · ${vp.activePlayCount}-PLAY`);

  if (dom.vpModeBadge) {
    dom.vpModeBadge.textContent = mode.id === 'stp' && vpRuntime.stpMult > 1
      ? `⚡ STP ${vpRuntime.stpMult}×`
      : mode.id === 'uxDreamGold'
        ? '★ UX + DREAM GOLD'
        : mode.id === 'dreamcard'
          ? '★ DREAM CARD 50%'
          : mode.id === 'ultimatex'
            ? '⚡ ULTIMATE X'
            : '5-COIN CLASSIC';
    dom.vpModeBadge.className = `vp-mode-badge mode-${mode.id}${(vpRuntime.stpMult > 1 || vpRuntime.dreamCardIdx >= 0) ? ' hot' : ''}`;
  }
}

function renderVideoPokerPaytable() {
  if (!dom.vpPaytable) return;
  const vp = rootState.videopoker;
  const variant = VP.getVariantById(vp.activeVariant);
  const mode = VP.getModeById(vp.activeMode);
  const usesUx = mode.id === 'ultimatex' || mode.id === 'uxDreamGold';

  dom.vpPaytable.classList.toggle('expanded', Boolean(vpRuntime.paytableExpanded));
  if (dom.vpPaytableToggle) {
    dom.vpPaytableToggle.setAttribute('aria-expanded', vpRuntime.paytableExpanded ? 'true' : 'false');
    dom.vpPaytableToggle.textContent = vpRuntime.paytableExpanded ? 'Compact ▴' : 'Paytable ▾';
  }

  let activeHitId = null;
  if (vpRuntime.phase === 'HOLDING' && vpRuntime.initialCards.length === 5) {
    activeHitId = VP.evaluatePokerHand(vpRuntime.initialCards, variant.id, 5).id;
  } else if (vpRuntime.phase === 'RESULT' && vpRuntime.lastBestHand) {
    activeHitId = vpRuntime.lastBestHand.id;
  }

  const rows = variant.paytable.map((row) => {
    const isHit = activeHitId === row.id;
    const pulseCls = isHit && vpRuntime.phase === 'RESULT' ? ' hit-pulse' : '';
    const multTag = usesUx ? `<span class="vp-pt-ux">${row.uxMult}×</span>` : '';
    return `<div class="vp-pt-row${isHit ? ' hit' : ''}${pulseCls}">
      <span class="vp-pt-name">${row.name}</span>
      <span class="vp-pt-coins">${row.pays.map((p, ci) => `<em class="${ci === 4 ? 'max-coin' : ''}">${p}</em>`).join('')}</span>
      ${multTag}
    </div>`;
  }).join('');
  dom.vpPaytable.innerHTML = `<div class="vp-pt-head">
    <span>HAND</span>
    <span class="vp-pt-coins"><em>1</em><em>2</em><em>3</em><em>4</em><em class="max-coin">5</em></span>
    ${usesUx ? '<span class="vp-pt-ux-hdr">UX</span>' : ''}
  </div>${rows}`;
}

function renderVideoPokerTable() {
  if (!dom.vpCabinet) return;
  const bj = rootState.blackjack;
  const vp = rootState.videopoker;
  const mode = VP.getModeById(vp.activeMode);
  const backId = bj.activeCardBack || 'navy';
  const usesUx = mode.id === 'ultimatex' || mode.id === 'uxDreamGold';
  const dealBet = getCurrentDealBet();
  const minBet = VP.getVpDealBet(VP.getVpDenoms(bj.bankBreaks || 0)[0], 'classic', 1);

  // Banner & Strategy Hint
  if (dom.vpBannerMsg) {
    dom.vpBannerMsg.textContent = vpRuntime.bannerMsg;
    dom.vpBannerMsg.className = `vp-banner-msg${vpRuntime.bannerCls ? ' ' + vpRuntime.bannerCls : ''}`;
  }
  if (dom.vpHintMsg) {
    dom.vpHintMsg.textContent = vpRuntime.phase === 'HOLDING' && vpRuntime.lastHint
      ? `Optimal Strategy: ${vpRuntime.lastHint}`
      : (mode.id === 'uxDreamGold'
        ? '100% Dream Card active on Card #5 + live Ultimate X line multipliers!'
        : mode.id === 'dreamcard'
          ? '50% chance Card #5 transforms into the optimal Dream Card!'
          : mode.id === 'ultimatex'
            ? 'Winning hands boost that line’s multiplier (2×–12×) for the NEXT deal!'
            : mode.id === 'stp'
              ? '+1 coin/hand unlocks random 2×–10× Super Times Pay deal multipliers!'
              : 'Tap cards (or press 1–5) to HOLD, then press DRAW!');
  }

  // Multi-hand grid (3 / 5 / 10-Play)
  if (dom.vpMultiGrid) {
    if (vp.activePlayCount > 1 && vpRuntime.phase !== 'DOUBLE') {
      dom.vpMultiGrid.style.display = 'grid';
      dom.vpMultiGrid.dataset.plays = String(vp.activePlayCount);
      const items = [];
      for (let i = 0; i < vp.activePlayCount; i++) {
        const drawn = vpRuntime.phase === 'RESULT' ? vpRuntime.drawnHands[i] : null;
        const uxVal = drawn ? drawn.appliedMult : (usesUx ? Math.max(1, getActiveUxMults(vp)[i] || 1) : (mode.id === 'stp' ? vpRuntime.stpMult : 1));
        const nextUxVal = drawn && usesUx ? drawn.earnedUxMult : 1;
        const svgMiniCards = Array.from({ length: 5 }, (_, s) => {
          const isDreamHidden = vpRuntime.dreamPending && s === 4;
          const showFace = drawn
            ? true
            : (!isDreamHidden && vpRuntime.phase === 'HOLDING' && vpRuntime.held[s] && vpRuntime.initialCards[s]);
          const card = drawn ? drawn.cards[s] : (showFace ? vpRuntime.initialCards[s] : null);
          return `<div class="vp-mini-card${showFace && !drawn ? ' held' : ''}">${VP.renderCardSVG(card, !showFace, backId)}</div>`;
        }).join('');
        const pipMiniCards = Array.from({ length: 5 }, (_, s) => {
          const isDreamHidden = vpRuntime.dreamPending && s === 4;
          const showFace = drawn
            ? true
            : (!isDreamHidden && (vpRuntime.phase === 'HOLDING' || vpRuntime.phase === 'DEALING') && vpRuntime.held[s] && vpRuntime.initialCards[s]);
          const card = drawn ? drawn.cards[s] : (showFace ? vpRuntime.initialCards[s] : null);
          if (!showFace || !card) return `<span class="vp-pip-card back">?</span>`;
          const isRed = card.s === 'H' || card.s === 'D';
          const glyph = BJ.SUIT_GLYPH[card.s] || '♠';
          const isWild2 = vp.activeVariant === 'deuces' && card.r === '2';
          return `<span class="vp-pip-card${isRed ? ' red' : ''}${showFace && !drawn ? ' held' : ''}${isWild2 ? ' wild2' : ''}">${card.r}${glyph}</span>`;
        }).join('');
        const resLabel = drawn
          ? (drawn.payout > 0 ? `+${fmtNum(drawn.payout, 0)}` : '—')
          : (usesUx && nextUxVal > 1 ? `Next ${nextUxVal}×` : (vpRuntime.phase === 'HOLDING' ? 'HELD' : `#${i + 1}`));
        const uxBadge = (usesUx || mode.id === 'stp') && uxVal > 1
          ? `<span class="vp-ux-badge${drawn && drawn.payout > 0 ? ' ux-hit' : ''}">${uxVal}×</span>`
          : '';
        const nextBadge = drawn && usesUx && nextUxVal > 1
          ? `<span class="vp-ux-next${vpRuntime.animPhase === 'draw' ? ' ux-pop' : ''}">→${nextUxVal}×</span>`
          : '';
        const winCls = drawn && drawn.payout > 0 ? ` win${vpRuntime.animPhase === 'draw' ? ' anim-win' : ''}` : '';
        items.push(`<div class="vp-multi-hand${winCls}" style="--vp-h:${i}">
          <div class="vp-multi-head"><span>#${i + 1}</span>${uxBadge}${nextBadge}<span class="vp-multi-amt">${resLabel}</span></div>
          <div class="vp-multi-cards vp-mini-svg-cards">${svgMiniCards}</div>
          <div class="vp-mini-pip-cards">${pipMiniCards}</div>
          <div class="vp-multi-foot">${drawn && drawn.payout > 0 ? `+${fmtNum(drawn.payout, 0)} · ${drawn.eval.name}` : resLabel}</div>
        </div>`);
      }
      dom.vpMultiGrid.innerHTML = items.join('');
    } else {
      dom.vpMultiGrid.style.display = 'none';
      dom.vpMultiGrid.innerHTML = '';
    }
  }

  // Main 5 cards row
  if (dom.vpCardsRow) {
    dom.vpCardsRow.style.display = vpRuntime.phase === 'DOUBLE' ? 'none' : 'grid';
    if (vpRuntime.phase !== 'DOUBLE') {
      const cards = vpRuntime.phase === 'RESULT' && vpRuntime.drawnHands[0]
        ? vpRuntime.drawnHands[0].cards
        : vpRuntime.initialCards;
      const showBaseFace = cards.length === 5 && vpRuntime.phase !== 'BETTING';
      const showHint = vpRuntime.phase === 'HOLDING';
      dom.vpCardsRow.innerHTML = Array.from({ length: 5 }, (_, i) => {
        const isDreamSuspense = vpRuntime.dreamPending && i === 4;
        const showFace = showBaseFace && !isDreamSuspense;
        const card = showFace ? cards[i] : null;
        const isHeld = vpRuntime.phase === 'HOLDING' && vpRuntime.held[i];
        const isDream = showFace && vpRuntime.dreamCardIdx === i && vpRuntime.phase !== 'RESULT';
        const isDreamResult = vpRuntime.dreamCardIdx === i && vpRuntime.phase === 'RESULT' && vpRuntime.held[i];
        const isHint = showHint && !vp.autoHold && vpRuntime.lastHintMask[i] && !isHeld;
        const isWild2 = card && vp.activeVariant === 'deuces' && card.r === '2';

        let animCls = '';
        if (vpRuntime.animPhase === 'deal' && !isDreamSuspense) animCls = ' anim-deal';
        else if (vpRuntime.animPhase === 'dreamReveal' && i === 4) animCls = ' anim-dream-reveal';
        else if (vpRuntime.animPhase === 'draw' && vpRuntime.replacedMask[i]) animCls = ' anim-draw';
        const holdBounceCls = vpRuntime.justHeldIdx === i && isHeld ? ' just-held' : '';

        return `<button class="vp-card-btn${isHeld ? ' held' : ''}${(isDream || isDreamResult) ? ' dream' : ''}${isDreamSuspense ? ' dream-suspense' : ''}${isHint ? ' hint' : ''}${isWild2 ? ' wild2' : ''}${animCls}${holdBounceCls}" style="--vp-i:${i}" data-vp-card="${i}" type="button" ${vpRuntime.phase !== 'HOLDING' ? 'disabled' : ''} aria-label="Card ${i + 1}${isHeld ? ' Held' : ''}">
          ${isHeld ? `<span class="vp-held-stamp${holdBounceCls ? ' pop' : ''}">HELD</span>` : ''}
          ${isDreamSuspense ? '<span class="vp-dream-stamp pulse">★ DREAM...</span>' : ''}
          ${(isDream || isDreamResult) ? '<span class="vp-dream-stamp">★ DREAM</span>' : ''}
          ${isWild2 && showFace ? '<span class="vp-wild-stamp">WILD</span>' : ''}
          ${VP.renderCardSVG(card, !showFace, backId)}
          <span class="vp-card-key">${i + 1}</span>
        </button>`;
      }).join('');
    }
  }

  // Double-Up Panel
  if (dom.vpDoublePanel) {
    const inDouble = vpRuntime.phase === 'DOUBLE';
    dom.vpDoublePanel.style.display = inDouble ? 'flex' : 'none';
    if (inDouble) {
      if (dom.vpDoubleDealerSlot) {
        dom.vpDoubleDealerSlot.innerHTML = VP.renderCardSVG(vpRuntime.doubleDealerCard, false, backId);
      }
      if (dom.vpDoublePickRow) {
        dom.vpDoublePickRow.innerHTML = vpRuntime.doublePickCards.map((c, i) => {
          const picked = vpRuntime.doublePickedIdx === i;
          const revealed = picked || vpRuntime.doubleRevealedAll;
          const unpickedCls = !picked && vpRuntime.doubleRevealedAll ? ' unpicked-reveal' : '';
          const flipCls = picked ? ' anim-double-flip' : (vpRuntime.doubleRevealedAll ? ' anim-double-flip' : '');
          return `<button class="vp-double-card${picked ? ' picked ' + vpRuntime.doubleResult : ''}${unpickedCls}${flipCls}" data-vp-double-pick="${i}" type="button" ${vpRuntime.doublePickedIdx >= 0 ? 'disabled' : ''}>
            ${VP.renderCardSVG(c, !revealed, backId)}
          </button>`;
        }).join('');
      }
      if (dom.vpDoubleInfo) {
        dom.vpDoubleInfo.textContent = vpRuntime.doublePickedIdx < 0
          ? `Beat ${vpRuntime.doubleDealerCard?.r || ''} to double ${fmtNum(vpRuntime.doubleStake, 0)} → ${fmtNum(vpRuntime.doubleStake * 2, 0)} Chips! (${vpRuntime.doubleCount}/5)`
          : (vpRuntime.doubleResult === 'win'
            ? `YOU WIN! Stake doubled to ${fmtNum(vpRuntime.doubleStake, 0)} Chips!`
            : vpRuntime.doubleResult === 'push'
              ? `PUSH! Stake stays ${fmtNum(vpRuntime.doubleStake, 0)} Chips — pick again or collect!`
              : 'DEALER WINS — Double-Up forfeited.');
      }
      if (dom.vpDoubleCollectBtn) {
        dom.vpDoubleCollectBtn.textContent = vpRuntime.doubleStake > 0
          ? `COLLECT ${fmtNum(vpRuntime.doubleStake, 0)}`
          : 'BACK TO CABINET';
      }
    }
  }

  // Denom selector
  if (dom.vpDenomRack) {
    const denoms = VP.getVpDenoms(bj.bankBreaks || 0);
    const locked = vpRuntime.phase === 'HOLDING' || vpRuntime.phase === 'DOUBLE';
    dom.vpDenomRack.innerHTML = denoms.map((d, idx) =>
      `<button class="vp-denom-btn${idx === (vp.denomIdx || 0) ? ' active' : ''}" data-vp-denom="${idx}" type="button" ${locked ? 'disabled' : ''}>${fmtNum(d, 0)}</button>`
    ).join('');
  }

  // Controls
  if (dom.vpAutoHoldBtn) {
    dom.vpAutoHoldBtn.classList.toggle('active', Boolean(vp.autoHold));
    dom.vpAutoHoldBtn.textContent = vp.autoHold ? 'Auto-Hold: ON' : 'Auto-Hold: OFF';
  }
  if (dom.vpDoubleBtn) {
    const canDouble = vpRuntime.phase === 'RESULT' && vpRuntime.doubleAvailable > 0 && bj.chips >= vpRuntime.doubleAvailable;
    dom.vpDoubleBtn.style.display = canDouble ? 'inline-flex' : 'none';
    if (canDouble) dom.vpDoubleBtn.textContent = `DOUBLE UP (${fmtNum(vpRuntime.doubleAvailable, 0)})`;
  }
  if (dom.vpDealDrawBtn) {
    if (vpRuntime.phase === 'HOLDING') {
      dom.vpDealDrawBtn.textContent = 'DRAW';
      dom.vpDealDrawBtn.disabled = false;
      dom.vpDealDrawBtn.className = 'vp-deal-btn draw-mode';
    } else if (vpRuntime.phase === 'DOUBLE') {
      dom.vpDealDrawBtn.textContent = 'PICK A CARD';
      dom.vpDealDrawBtn.disabled = true;
      dom.vpDealDrawBtn.className = 'vp-deal-btn';
    } else {
      dom.vpDealDrawBtn.textContent = `DEAL (${fmtNum(dealBet, 0)})`;
      dom.vpDealDrawBtn.disabled = bj.chips < dealBet;
      dom.vpDealDrawBtn.className = 'vp-deal-btn';
    }
  }
  if (dom.vpRebuyBar) {
    dom.vpRebuyBar.style.display = (vpRuntime.phase !== 'HOLDING' && vpRuntime.phase !== 'DOUBLE' && bj.chips < minBet) ? 'flex' : 'none';
  }
}

function renderVideoPokerMachinesPanel() {
  if (!dom.vpPaneMachines) return;
  const bj = rootState.blackjack;
  const vp = rootState.videopoker;
  const target = BJ.getBankBreakTarget(bj.bankBreaks || 0);
  const pct = Math.min(100, (bj.chips / target) * 100);
  const ready = bj.chips >= target && !isVideoPokerBusy() && !uiHooks.isBlackjackBusy() && !uiHooks.isRouletteBusy();
  setText(dom.vpBankCount, `×${bj.bankBreaks || 0}`);
  setText(dom.vpBankDesc, `Reach ${fmtNum(target)} Chips to Break the Bank — scales all VIP tables & Video Poker denoms!`);
  if (dom.vpBankFill) dom.vpBankFill.style.width = `${pct.toFixed(1)}%`;
  setText(dom.vpBankProgTxt, `${pct.toFixed(1)}%`);
  if (dom.vpBankBreakBtn) {
    dom.vpBankBreakBtn.disabled = !ready;
    dom.vpBankBreakBtn.textContent = ready ? 'BREAK!' : 'BREAK';
    dom.vpBankBreakBtn.classList.toggle('can-buy', ready);
  }

  if (dom.vpVariantsList) {
    dom.vpVariantsList.innerHTML = VP.VP_VARIANTS.map((v) => {
      const unlocked = Boolean(vp.unlockedVariants[v.id]);
      const active = vp.activeVariant === v.id;
      const canBuy = !unlocked && bj.chips >= v.unlockCost;
      return `<div class="bj-table-card${active ? ' active' : ''}">
        <div class="bj-table-info">
          <div class="bj-table-name">${v.name}</div>
          <div class="bj-table-sub">${v.desc}</div>
        </div>
        ${active
          ? `<button class="buy-btn" type="button" disabled>PLAYING</button>`
          : unlocked
            ? `<button class="buy-btn can-buy" data-vp-variant="${v.id}" type="button">SELECT</button>`
            : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-vp-buy-variant="${v.id}" type="button" ${canBuy ? '' : 'disabled'}>${fmtNum(v.unlockCost, 0)}</button>`}
      </div>`;
    }).join('');
  }

  if (dom.vpPlayCountsList) {
    dom.vpPlayCountsList.innerHTML = VP.VP_PLAY_COUNTS.map((pc) => {
      const unlocked = Boolean(vp.unlockedPlayCounts[pc.count]);
      const active = vp.activePlayCount === pc.count;
      const canBuy = !unlocked && bj.chips >= pc.unlockCost;
      return `<div class="bj-table-card${active ? ' active' : ''}">
        <div class="bj-table-info">
          <div class="bj-table-name">${pc.name}</div>
          <div class="bj-table-sub">${pc.desc}</div>
        </div>
        ${active
          ? `<button class="buy-btn" type="button" disabled>ACTIVE</button>`
          : unlocked
            ? `<button class="buy-btn can-buy" data-vp-play="${pc.count}" type="button">SELECT</button>`
            : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-vp-buy-play="${pc.count}" type="button" ${canBuy ? '' : 'disabled'}>${fmtNum(pc.unlockCost, 0)}</button>`}
      </div>`;
    }).join('');
  }

  if (dom.vpModesList) {
    dom.vpModesList.innerHTML = VP.VP_MODES.map((m) => {
      const unlocked = Boolean(vp.unlockedModes[m.id]);
      const active = vp.activeMode === m.id;
      const reqsMet = (m.requires || []).every((r) => vp.unlockedModes[r]);
      const isCrown = m.costCrowns > 0;
      const canBuy = !unlocked && reqsMet && (isCrown ? (bj.crownTokens || 0) >= m.costCrowns : bj.chips >= m.costChips);
      const costLbl = isCrown ? `👑 ${m.costCrowns}` : fmtNum(m.costChips, 0);
      return `<div class="bj-table-card${active ? ' active' : ''}${isCrown ? ' vp-gold-card' : ''}">
        <div class="bj-table-info">
          <div class="bj-table-name">${m.name} <span class="vp-coin-tag">${m.coinsPerHand}c/hand</span></div>
          <div class="bj-table-sub">${m.desc}${!reqsMet && !unlocked ? ' (Requires Ultimate X & Dream Card)' : ''}</div>
        </div>
        ${active
          ? `<button class="buy-btn" type="button" disabled>ACTIVE</button>`
          : unlocked
            ? `<button class="buy-btn can-buy" data-vp-mode="${m.id}" type="button">SELECT</button>`
            : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-vp-buy-mode="${m.id}" type="button" ${canBuy ? '' : 'disabled'}>${reqsMet ? costLbl : 'LOCKED'}</button>`}
      </div>`;
    }).join('');
  }
}

function renderVideoPokerStats() {
  const vp = rootState.videopoker;
  if (dom.vpStatsGrid) {
    const s = vp.stats;
    const hitPct = s.hands > 0 ? ((s.wins / s.hands) * 100).toFixed(1) + '%' : '0%';
    dom.vpStatsGrid.innerHTML = [
      ['Hands Played', fmtNum(s.hands, 0)],
      ['Win Rate', hitPct],
      ['Quads+ / Royals', `${s.quads || 0} / ${s.royals || 0}`],
      ['Dream Cards', fmtNum(s.dreamCards || 0, 0)],
      ['STP Triggers', fmtNum(s.stpHits || 0, 0)],
      ['Biggest Win', fmtNum(s.biggestWin || 0, 0)],
    ].map(([k, v]) => `<div class="kpi-card"><div class="kpi-label">${k}</div><div class="kpi-val">${v}</div></div>`).join('');
  }
  if (dom.vpHallOfFame) {
    dom.vpHallOfFame.innerHTML = vp.bigHands.length
      ? vp.bigHands.map((h, i) => `<div class="big-hit-row">
          <span><strong>${h.label}</strong> <small style="color:#a8a29e;">· ${h.variant} (${h.mode})</small></span>
          <span class="big-hit-amt">+${fmtNum(h.payout, 0)}<button class="hof-card-btn" type="button" data-vp-card="${i}" title="Save Trophy Card PNG">📷</button></span>
        </div>`).join('')
      : `<div class="kpi-empty">No big Video Poker hands recorded yet!</div>`;
  }
}

function renderVideoPokerAll() {
  renderVideoPokerHud();
  renderVideoPokerPaytable();
  renderVideoPokerTable();
  renderVideoPokerMachinesPanel();
  renderVideoPokerStats();
}

function vpDeal() {
  if (vpRuntime.phase === 'DEALING' || vpRuntime.phase === 'HOLDING' || vpRuntime.phase === 'DOUBLE') return;
  const bj = rootState.blackjack;
  const vp = rootState.videopoker;
  const mode = VP.getModeById(vp.activeMode);
  const bet = getCurrentDealBet();
  if (bj.chips < bet) {
    showToast('Insufficient VIP Chips', `Need ${fmtNum(bet, 0)} Chips for this deal. Lower denom or play fewer hands!`);
    return;
  }

  cancelVpAnimations();
  const myToken = vpRuntime.animToken;

  sfx.unlock();
  sfx.cardSlide();
  triggerHaptic('card');
  bj.chips -= bet;
  vp.stats.deals = (vp.stats.deals || 0) + 1;
  vp.stats.netProfit = (vp.stats.netProfit || 0) - bet;
  vpRuntime.doubleAvailable = 0;
  vpRuntime.drawnHands = [];
  vpRuntime.lastBestHand = null;
  vpRuntime.dreamCardIdx = -1;
  vpRuntime.stpMult = 1;
  vpRuntime.replacedMask = [false, false, false, false, false];

  const deck = VP.createDeck();
  const dreamTriggers = mode.id === 'uxDreamGold' || (mode.id === 'dreamcard' && Math.random() < 0.5);
  let hand;
  if (dreamTriggers) {
    const first4 = [deck.pop(), deck.pop(), deck.pop(), deck.pop()];
    const pick = VP.pickDreamCard(first4, deck, vp.activeVariant);
    deck.splice(pick.indexInDeck, 1);
    hand = [...first4, pick.card];
    vpRuntime.dreamCardIdx = 4;
    vp.stats.dreamCards = (vp.stats.dreamCards || 0) + 1;
  } else {
    hand = [deck.pop(), deck.pop(), deck.pop(), deck.pop(), deck.pop()];
  }

  if (mode.id === 'stp') {
    vpRuntime.stpMult = VP.rollSuperTimesPayMult();
    if (vpRuntime.stpMult > 1) {
      vp.stats.stpHits = (vp.stats.stpHits || 0) + 1;
      sfx.blackjackFanfare();
      triggerHaptic('bigWin');
      triggerVpFxBanner(`⚡ SUPER TIMES PAY ${vpRuntime.stpMult}×!`, 'stp');
      showToast(`SUPER TIMES PAY ${vpRuntime.stpMult}×!`, `All winning lines multiplied by ${vpRuntime.stpMult}× this deal!`);
    }
  }

  vpRuntime.initialCards = hand;
  vpRuntime.baseDeckRemaining = deck;
  const opt = VP.getOptimalHoldMask(hand, vp.activeVariant);
  vpRuntime.lastHint = opt.reason;
  vpRuntime.lastHintMask = opt.hold;

  const made = VP.evaluatePokerHand(hand, vp.activeVariant, 5);
  if (dreamTriggers && !rootState.lowFx) {
    vpRuntime.held = [false, false, false, false, false];
    vpRuntime.phase = 'DEALING';
    vpRuntime.dreamPending = true;
    vpRuntime.animPhase = 'deal';
    vpRuntime.bannerMsg = '★ DREAM CARD INCOMING...';
    vpRuntime.bannerCls = 'gold';
    saveState();
    renderVideoPokerAll();
    uiHooks.refreshCasinoSidePanels();
    setTimeout(() => {
      if (vpRuntime.animToken !== myToken) return;
      vpRuntime.dreamPending = false;
      vpRuntime.phase = 'HOLDING';
      vpRuntime.animPhase = 'dreamReveal';
      vpRuntime.held = vp.autoHold ? opt.hold.slice() : [false, false, false, false, false];
      vpRuntime.bannerMsg = `★ DREAM CARD DEAL! ${made.name ? `Dealt ${made.name}!` : 'Choose cards to HOLD & press DRAW'}`;
      vpRuntime.bannerCls = 'gold';
      sfx.scarab();
      triggerHaptic('bonusTrigger');
      if (vpRuntime.stpMult <= 1) triggerVpFxBanner('★ DREAM CARD REVEALED!', 'gold');
      renderVideoPokerAll();
    }, 290);
    return;
  }

  if (dreamTriggers) {
    sfx.scarab();
    triggerHaptic('bonusTrigger');
  }
  vpRuntime.held = vp.autoHold ? opt.hold.slice() : [false, false, false, false, false];
  vpRuntime.phase = 'HOLDING';
  vpRuntime.animPhase = rootState.lowFx ? '' : 'deal';

  if (vpRuntime.dreamCardIdx >= 0) {
    vpRuntime.bannerMsg = `★ DREAM CARD DEAL! ${made.name ? `Dealt ${made.name}!` : 'Choose cards to HOLD & press DRAW'}`;
    vpRuntime.bannerCls = 'gold';
  } else if (vpRuntime.stpMult > 1) {
    vpRuntime.bannerMsg = `⚡ SUPER TIMES PAY ${vpRuntime.stpMult}×! Hold cards & press DRAW!`;
    vpRuntime.bannerCls = 'gold';
  } else if (made.name) {
    vpRuntime.bannerMsg = `Dealt ${made.name}! Tap cards to HOLD & press DRAW`;
    vpRuntime.bannerCls = 'win';
  } else {
    vpRuntime.bannerMsg = 'Tap cards (1–5) to HOLD, then press DRAW';
    vpRuntime.bannerCls = '';
  }

  saveState();
  renderVideoPokerAll();
  uiHooks.refreshCasinoSidePanels();
}

function vpToggleHold(idx) {
  if (vpRuntime.phase !== 'HOLDING' || idx < 0 || idx > 4) return;
  vpRuntime.held[idx] = !vpRuntime.held[idx];
  vpRuntime.animPhase = '';
  vpRuntime.justHeldIdx = vpRuntime.held[idx] ? idx : -1;
  sfx.cardFlip();
  triggerHaptic('tap');
  renderVideoPokerTable();
  vpRuntime.justHeldIdx = -1;
}

function vpDraw() {
  if (vpRuntime.phase !== 'HOLDING') return;
  cancelVpAnimations();
  const myToken = vpRuntime.animToken;
  const bj = rootState.blackjack;
  const vp = rootState.videopoker;
  const variant = VP.getVariantById(vp.activeVariant);
  const mode = VP.getModeById(vp.activeMode);
  const denom = getActiveDenom();
  const vip = BJ.getVipCrossEraBonuses(bj);

  const baseUx = getActiveUxMults(vp);
  const activeUx = getDailyGrandEvent().id === 'ultimateXFrenzy' ? baseUx.map((m) => Math.max(2, m)) : baseUx;
  const res = VP.resolveMultiHandDraw(vpRuntime.initialCards, vpRuntime.held, vpRuntime.baseDeckRemaining, {
    playCount: vp.activePlayCount,
    variantId: vp.activeVariant,
    denom,
    activeMults: activeUx,
    stpMult: vpRuntime.stpMult,
    vipProfitMult: vip.bjProfitMult,
    modeId: vp.activeMode,
  });

  vpRuntime.replacedMask = vpRuntime.held.map((h) => !h);
  vpRuntime.animPhase = rootState.lowFx ? '' : 'draw';
  vpRuntime.drawnHands = res.hands;
  vpRuntime.lastBestHand = res.bestHand;
  vpRuntime.phase = 'RESULT';

  if (mode.id === 'ultimatex' || mode.id === 'uxDreamGold') {
    const uxKey = getVpUxKey(vp);
    if (!vp.uxMultsByKey || typeof vp.uxMultsByKey !== 'object') vp.uxMultsByKey = {};
    vp.uxMultsByKey[uxKey] = res.nextUxMults;
    vp.uxMults = res.nextUxMults;
  }

  vp.stats.hands = (vp.stats.hands || 0) + vp.activePlayCount;
  uiHooks.recordCasinoWagerOutcome('videopoker', getCurrentDealBet(), res.totalPayout);
  uiHooks.renderSharedCasinoHeader();
  uiHooks.recordResortActivity('vpHands', vp.activePlayCount, { wager: getCurrentDealBet() });
  if (res.totalPayout > 0) uiHooks.recordResortActivity('vpWins', res.winCount);
  if (res.isRoyal) uiHooks.recordResortActivity('vpRoyal', 1);
  else if (res.isQuadOrBetter) uiHooks.recordResortActivity('vpQuad', 1);
  let winLabel = '';
  if (res.totalPayout > 0) {
    // Bank immediately for reload safety; Double-Up wagers from banked winnings if chosen
    bj.chips += res.totalPayout;
    vp.stats.wins = (vp.stats.wins || 0) + res.winCount;
    vp.stats.netProfit = (vp.stats.netProfit || 0) + res.totalPayout;
    if (res.totalPayout > (vp.stats.biggestWin || 0)) vp.stats.biggestWin = res.totalPayout;
    if (res.isQuadOrBetter) vp.stats.quads = (vp.stats.quads || 0) + 1;
    if (res.isRoyal) vp.stats.royals = (vp.stats.royals || 0) + 1;

    vpRuntime.doubleAvailable = res.totalPayout;
    winLabel = res.bestHand ? `${res.bestHand.name}${res.winCount > 1 ? ` (×${res.winCount} lines)` : ''}` : 'WIN';
    vpRuntime.bannerMsg = `${winLabel} — WON +${fmtNum(res.totalPayout, 0)} CHIPS!`;
    vpRuntime.bannerCls = res.isQuadOrBetter ? 'gold' : 'win';

    if (res.isRoyal) {
      sfx.ascend(); triggerHaptic('jackpot'); playCelebration('jackpot', { era: 'blackjack' }); triggerCabinetShake('heavy');
      triggerVpFxBanner('ROYAL FLUSH!', 'gold');
      showToast('ROYAL FLUSH!', `Incredible +${fmtNum(res.totalPayout, 0)} VIP Chips in ${variant.short}!`);
    } else if (res.isQuadOrBetter) {
      sfx.blackjackFanfare(); triggerHaptic('megaWin'); playCelebration('mega', { era: 'blackjack' }); triggerCabinetShake('medium');
      triggerVpFxBanner(`${res.bestHand.name.toUpperCase()}!`, 'gold');
      showToast(`${res.bestHand.name}!`, `Won +${fmtNum(res.totalPayout, 0)} VIP Chips!`);
    } else {
      sfx.win(res.winCount >= 2 ? 1 : 0, 1);
      triggerHaptic('win');
    }

    if (res.isQuadOrBetter || res.totalPayout >= getCurrentDealBet() * 4) {
      uiHooks.recordResortActivity('bigWins', 1);
      vp.bigHands.unshift({ label: winLabel, variant: variant.short, mode: mode.short, payout: res.totalPayout, ts: Date.now() });
      if (vp.bigHands.length > 20) vp.bigHands.length = 20;
    }
  } else {
    vpRuntime.doubleAvailable = 0;
    vpRuntime.bannerMsg = 'No winning hand — press DEAL for the next draw';
    vpRuntime.bannerCls = 'loss';
    sfx.tableLose();
  }

  checkTrophies();
  saveState();
  updateEraSwitcherUI();
  renderVideoPokerAll();
  uiHooks.refreshCasinoSidePanels();
  if (res.totalPayout > 0) animateVpWinBanner(winLabel, res.totalPayout, myToken);
}

function vpStartDoubleUp() {
  const bj = rootState.blackjack;
  if (vpRuntime.phase !== 'RESULT' || vpRuntime.doubleAvailable <= 0 || bj.chips < vpRuntime.doubleAvailable) return;
  cancelVpAnimations();
  const stake = vpRuntime.doubleAvailable;
  bj.chips -= stake;
  rootState.videopoker.stats.netProfit = (rootState.videopoker.stats.netProfit || 0) - stake;
  vpRuntime.doubleAvailable = 0;
  vpRuntime.doubleStake = stake;
  vpRuntime.doubleCount = 0;
  const deck = VP.createDeck();
  vpRuntime.doubleDealerCard = deck.pop();
  vpRuntime.doublePickCards = [deck.pop(), deck.pop(), deck.pop(), deck.pop()];
  vpRuntime.doublePickedIdx = -1;
  vpRuntime.doubleResult = '';
  vpRuntime.doubleRevealedAll = false;
  vpRuntime.phase = 'DOUBLE';
  vpRuntime.bannerMsg = `DOUBLE UP — Pick a card higher than ${vpRuntime.doubleDealerCard.r}!`;
  vpRuntime.bannerCls = 'gold';
  sfx.cardSlide();
  saveState();
  renderVideoPokerAll();
}

function vpPickDoubleCard(idx) {
  if (vpRuntime.phase !== 'DOUBLE' || vpRuntime.doublePickedIdx >= 0 || idx < 0 || idx > 3) return;
  const myToken = vpRuntime.animToken;
  const bj = rootState.blackjack;
  const vp = rootState.videopoker;
  vpRuntime.doublePickedIdx = idx;
  vpRuntime.doubleRevealedAll = false;
  const res = VP.resolveDoubleUpPick(vpRuntime.doubleDealerCard, vpRuntime.doublePickCards[idx], vpRuntime.doubleStake);
  vpRuntime.doubleResult = res.outcome;
  sfx.cardFlip();
  if (!rootState.lowFx) {
    setTimeout(() => {
      if (vpRuntime.animToken !== myToken || vpRuntime.phase !== 'DOUBLE') return;
      vpRuntime.doubleRevealedAll = true;
      renderVideoPokerTable();
    }, 140);
  } else {
    vpRuntime.doubleRevealedAll = true;
  }
  if (res.outcome === 'win') {
    vpRuntime.doubleStake = res.nextWin;
    vpRuntime.doubleCount++;
    vp.stats.doubleWins = (vp.stats.doubleWins || 0) + 1;
    sfx.blackjackFanfare();
    triggerHaptic('bigWin');
    if (vpRuntime.doubleCount >= 5) {
      const payout = vpRuntime.doubleStake;
      bj.chips += payout;
      vp.stats.netProfit = (vp.stats.netProfit || 0) + payout;
      if (payout > (vp.stats.biggestWin || 0)) vp.stats.biggestWin = payout;
      vpRuntime.doubleStake = 0;
      showToast('MAX DOUBLE-UP (32×)!', `Collected +${fmtNum(payout, 0)} VIP Chips!`);
      setTimeout(() => {
        if (vpRuntime.animToken !== myToken || vpRuntime.phase !== 'DOUBLE') return;
        vpRuntime.phase = 'BETTING';
        vpRuntime.bannerMsg = 'Max Double-Up collected! Press DEAL!';
        vpRuntime.bannerCls = 'gold';
        renderVideoPokerAll();
      }, 950);
    } else {
      setTimeout(() => {
        if (vpRuntime.animToken !== myToken || vpRuntime.phase !== 'DOUBLE' || vpRuntime.doubleResult !== 'win') return;
        const deck = VP.createDeck();
        vpRuntime.doubleDealerCard = deck.pop();
        vpRuntime.doublePickCards = [deck.pop(), deck.pop(), deck.pop(), deck.pop()];
        vpRuntime.doublePickedIdx = -1;
        vpRuntime.doubleResult = '';
        vpRuntime.doubleRevealedAll = false;
        renderVideoPokerTable();
      }, 950);
    }
  } else if (res.outcome === 'push') {
    setTimeout(() => {
      if (vpRuntime.animToken !== myToken || vpRuntime.phase !== 'DOUBLE' || vpRuntime.doubleResult !== 'push') return;
      const deck = VP.createDeck();
      vpRuntime.doubleDealerCard = deck.pop();
      vpRuntime.doublePickCards = [deck.pop(), deck.pop(), deck.pop(), deck.pop()];
      vpRuntime.doublePickedIdx = -1;
      vpRuntime.doubleResult = '';
      vpRuntime.doubleRevealedAll = false;
      renderVideoPokerTable();
    }, 850);
  } else {
    vpRuntime.doubleStake = 0;
    sfx.tableLose();
    setTimeout(() => {
      if (vpRuntime.animToken !== myToken || vpRuntime.phase !== 'DOUBLE') return;
      vpRuntime.phase = 'BETTING';
      vpRuntime.bannerMsg = 'Double-Up lost — press DEAL to play again';
      vpRuntime.bannerCls = 'loss';
      renderVideoPokerAll();
    }, 950);
  }
  saveState();
  renderVideoPokerAll();
  uiHooks.refreshCasinoSidePanels();
}

function vpCollectDouble() {
  if (vpRuntime.phase !== 'DOUBLE') return;
  const bj = rootState.blackjack;
  const vp = rootState.videopoker;
  if (vpRuntime.doubleStake > 0) {
    bj.chips += vpRuntime.doubleStake;
    vp.stats.netProfit = (vp.stats.netProfit || 0) + vpRuntime.doubleStake;
    if (vpRuntime.doubleStake > (vp.stats.biggestWin || 0)) vp.stats.biggestWin = vpRuntime.doubleStake;
    sfx.chipClink();
    showToast('Double-Up Collected!', `Banked +${fmtNum(vpRuntime.doubleStake, 0)} VIP Chips!`);
  }
  vpRuntime.doubleStake = 0;
  vpRuntime.phase = 'BETTING';
  vpRuntime.bannerMsg = 'Collected! Press DEAL for next hand';
  vpRuntime.bannerCls = 'win';
  saveState();
  renderVideoPokerAll();
  uiHooks.refreshCasinoSidePanels();
}

function vpDealOrDraw() {
  if (vpRuntime.phase === 'HOLDING') vpDraw();
  else if (vpRuntime.phase !== 'DOUBLE') vpDeal();
}

function vpToggleAutoHold() {
  const vp = rootState.videopoker;
  vp.autoHold = !vp.autoHold;
  sfx.safeDialClick();
  if (vpRuntime.phase === 'HOLDING' && vp.autoHold) {
    vpRuntime.held = vpRuntime.lastHintMask.slice();
  }
  saveState();
  renderVideoPokerTable();
}

function refreshVideoPokerTick() {
  const bj = rootState.blackjack;
  if (!bj) return;
  const vip = BJ.getVipCrossEraBonuses(bj);
  setText(dom.vpChipsVal, fmtNum(bj.chips, 0));
  setText(dom.vpChipsSub, vip.passiveChipsPerSec > 0
    ? `Mastery: +${fmtNum(bj.totalMasteryChipsEarned, 0)} · +${fmtNum(vip.passiveChipsPerSec, 0)}/s`
    : `Crowns: 👑 ${bj.crownTokens || 0}`);
  if (dom.vpDealDrawBtn && (vpRuntime.phase === 'BETTING' || vpRuntime.phase === 'RESULT')) {
    dom.vpDealDrawBtn.disabled = bj.chips < getCurrentDealBet();
  }
  if (dom.vpBankBreakBtn) {
    const target = BJ.getBankBreakTarget(bj.bankBreaks || 0);
    const ready = bj.chips >= target && !isVideoPokerBusy() && !uiHooks.isBlackjackBusy() && !uiHooks.isRouletteBusy();
    dom.vpBankBreakBtn.disabled = !ready;
    dom.vpBankBreakBtn.textContent = ready ? 'BREAK!' : 'BREAK';
    dom.vpBankBreakBtn.classList.toggle('can-buy', ready);
  }
}

function bindVideoPokerEvents() {
  if (dom.btnCasinoFloorBj) dom.btnCasinoFloorBj.addEventListener('click', () => {
    if (isVideoPokerBusy()) {
      showToast('Finish Active Hand', 'Complete your current Video Poker hand before switching tables!');
      return;
    }
    uiHooks.enterBlackjack();
  });
  if (dom.btnCasinoFloorVp) dom.btnCasinoFloorVp.addEventListener('click', () => enterVideoPoker());

  if (dom.vpDealDrawBtn) dom.vpDealDrawBtn.addEventListener('click', vpDealOrDraw);
  if (dom.vpAutoHoldBtn) dom.vpAutoHoldBtn.addEventListener('click', vpToggleAutoHold);
  if (dom.vpDoubleBtn) dom.vpDoubleBtn.addEventListener('click', vpStartDoubleUp);
  if (dom.vpDoubleCollectBtn) dom.vpDoubleCollectBtn.addEventListener('click', vpCollectDouble);
  if (dom.vpPaytableToggle) dom.vpPaytableToggle.addEventListener('click', () => {
    vpRuntime.paytableExpanded = !vpRuntime.paytableExpanded;
    sfx.safeDialClick();
    renderVideoPokerPaytable();
    scheduleMobileScrollLock();
  });
  if (dom.vpBankBreakBtn) dom.vpBankBreakBtn.addEventListener('click', () => {
    if (isVideoPokerBusy() || uiHooks.isBlackjackBusy() || uiHooks.isRouletteBusy()) {
      showToast('Finish Current Hand', 'Complete your active casino hand before Breaking the Bank!');
      return;
    }
    dom.bjBankBreakBtn?.click();
  });
  if (dom.vpRebuyBtn) dom.vpRebuyBtn.addEventListener('click', () => {
    rootState.blackjack.chips += BJ.EMERGENCY_REBUY_CHIPS;
    sfx.chipClink();
    showToast('Lounge Comp!', `+${BJ.EMERGENCY_REBUY_CHIPS} VIP Chips added!`);
    saveState();
    renderVideoPokerAll();
    uiHooks.refreshCasinoSidePanels();
  });

  if (dom.vpLeftStage) {
    dom.vpLeftStage.addEventListener('click', (ev) => {
      const cardBtn = ev.target.closest('[data-vp-card]');
      if (cardBtn && !cardBtn.disabled) { vpToggleHold(Number(cardBtn.dataset.vpCard)); return; }
      const dBtn = ev.target.closest('[data-vp-denom]');
      if (dBtn && !dBtn.disabled && !isVideoPokerBusy()) {
        rootState.videopoker.denomIdx = Number(dBtn.dataset.vpDenom);
        getActiveUxMults(rootState.videopoker);
        sfx.chipClink();
        saveState();
        renderVideoPokerAll();
        return;
      }
      const pBtn = ev.target.closest('[data-vp-double-pick]');
      if (pBtn && !pBtn.disabled) { vpPickDoubleCard(Number(pBtn.dataset.vpDoublePick)); }
    });
  }

  if (dom.vpPaneMachines) {
    dom.vpPaneMachines.addEventListener('click', (ev) => {
      const bj = rootState.blackjack;
      const vp = rootState.videopoker;
      if (isVideoPokerBusy()) {
        showToast('Finish Active Hand', 'Complete your current hand before switching machines!');
        return;
      }
      const buyV = ev.target.closest('[data-vp-buy-variant]');
      if (buyV && !buyV.disabled) {
        const v = VP.getVariantById(buyV.dataset.vpBuyVariant);
        if (bj.chips >= v.unlockCost) {
          bj.chips -= v.unlockCost;
          vp.unlockedVariants[v.id] = true;
          vp.activeVariant = v.id;
          getActiveUxMults(vp);
          vpRuntime.phase = 'BETTING';
          sfx.upgrade();
          showToast(`${v.name} Unlocked!`, 'Now active on your Video Poker cabinet!');
          saveState(); renderVideoPokerAll(); uiHooks.refreshCasinoSidePanels();
        }
        return;
      }
      const selV = ev.target.closest('[data-vp-variant]');
      if (selV) {
        vp.activeVariant = selV.dataset.vpVariant;
        getActiveUxMults(vp);
        vpRuntime.phase = 'BETTING';
        sfx.safeDialClick();
        saveState(); renderVideoPokerAll();
        return;
      }
      const buyP = ev.target.closest('[data-vp-buy-play]');
      if (buyP && !buyP.disabled) {
        const pc = VP.getPlayCountByNum(buyP.dataset.vpBuyPlay);
        if (bj.chips >= pc.unlockCost) {
          bj.chips -= pc.unlockCost;
          vp.unlockedPlayCounts[pc.count] = true;
          vp.activePlayCount = pc.count;
          vpRuntime.phase = 'BETTING';
          sfx.upgrade();
          showToast(`${pc.name} Unlocked!`, `Now playing ${pc.count} simultaneous hands!`);
          saveState(); renderVideoPokerAll(); uiHooks.refreshCasinoSidePanels();
        }
        return;
      }
      const selP = ev.target.closest('[data-vp-play]');
      if (selP) {
        vp.activePlayCount = Number(selP.dataset.vpPlay);
        vpRuntime.phase = 'BETTING';
        sfx.safeDialClick();
        saveState(); renderVideoPokerAll();
        return;
      }
      const buyM = ev.target.closest('[data-vp-buy-mode]');
      if (buyM && !buyM.disabled) {
        const m = VP.getModeById(buyM.dataset.vpBuyMode);
        const reqsMet = (m.requires || []).every((r) => vp.unlockedModes[r]);
        if (!reqsMet) return;
        if (m.costCrowns > 0 && (bj.crownTokens || 0) >= m.costCrowns) {
          bj.crownTokens -= m.costCrowns;
          vp.unlockedModes[m.id] = true;
          vp.activeMode = m.id;
          getActiveUxMults(vp);
          vpRuntime.phase = 'BETTING';
          sfx.ascend();
          showToast(`${m.name} Unlocked!`, '100% Dream Card + live Ultimate X active!');
          saveState(); renderVideoPokerAll(); uiHooks.refreshCasinoSidePanels();
        } else if (m.costChips > 0 && bj.chips >= m.costChips) {
          bj.chips -= m.costChips;
          vp.unlockedModes[m.id] = true;
          vp.activeMode = m.id;
          getActiveUxMults(vp);
          vpRuntime.phase = 'BETTING';
          sfx.ascend();
          showToast(`${m.name} Unlocked!`, m.desc);
          saveState(); renderVideoPokerAll(); uiHooks.refreshCasinoSidePanels();
        }
        return;
      }
      const selM = ev.target.closest('[data-vp-mode]');
      if (selM) {
        vp.activeMode = selM.dataset.vpMode;
        getActiveUxMults(vp);
        vpRuntime.phase = 'BETTING';
        sfx.safeDialClick();
        saveState(); renderVideoPokerAll();
      }
    });
  }
  if (dom.vpHallOfFame) {
    dom.vpHallOfFame.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-vp-card]');
      if (!btn) return;
      const h = rootState.videopoker.bigHands?.[Number(btn.dataset.vpCard)];
      if (h) uiHooks.exportTrophyCardPNG({ era: 'XI. VIP Video Poker', label: h.label, amount: h.payout, sub: `${h.variant} (${h.mode})`, ts: h.ts });
    });
  }
}

export {
  bindVideoPokerEvents,
  enterVideoPoker,
  isVideoPokerBusy,
  refreshVideoPokerTick,
  renderVideoPokerAll,
  renderVideoPokerHud,
  renderVideoPokerMachinesPanel,
  renderVideoPokerPaytable,
  renderVideoPokerStats,
  renderVideoPokerTable,
  vpDealOrDraw,
  vpResetRuntime,
  vpRuntime,
  vpStartDoubleUp,
  vpToggleAutoHold,
  vpToggleHold,
};
