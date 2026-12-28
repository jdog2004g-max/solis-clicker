import { sfx, triggerHaptic } from '../core/audio.js';
import { dom, setText } from '../core/dom.js';
import { uiHooks } from '../core/hooks.js';
import { fmtNum, rootState, saveState } from '../core/state.js';
import { playCelebration } from '../engine/celebrations.js';
import { checkTrophies, showToast, triggerCabinetShake } from '../engine/fx-bounties.js';
import {
  PRIZE_WHEEL_WEDGES,
  computeCompPointsEarned,
  computeMegabucksContribution,
  computeMissionReward,
  getDailyGrandEvent,
  getMegabucksSeed,
  getMissionDef,
  getNextPlayersClubTier,
  getPlayersClubBonuses,
  getPlayersClubTier,
  rollMegabucksDrop,
  rollResortMissions,
  spinPrizeWheel,
} from './resort-engine.js';

/* =========================================================================
   SOLIS RESORT HUB — LINKED MEGABUCKS, CROSS-WING MISSIONS & PRIZE WHEEL
   ========================================================================= */

const resortRuntime = {
  wheelSpinning: false,
  wheelAngle: 0,
  lastWheelPrize: '',
  wheelToken: 0,
};

function resortResetRuntime() {
  resortRuntime.wheelToken++;
  resortRuntime.wheelSpinning = false;
  resortRuntime.lastWheelPrize = '';
  renderResortHub();
}

function buildPrizeWheelSVG() {
  const n = PRIZE_WHEEL_WEDGES.length;
  const cx = 110, cy = 110, r = 102;
  const step = (2 * Math.PI) / n;
  const slices = PRIZE_WHEEL_WEDGES.map((w, i) => {
    const a0 = i * step - Math.PI / 2;
    const a1 = (i + 1) * step - Math.PI / 2;
    const x0 = (cx + r * Math.cos(a0)).toFixed(1);
    const y0 = (cy + r * Math.sin(a0)).toFixed(1);
    const x1 = (cx + r * Math.cos(a1)).toFixed(1);
    const y1 = (cy + r * Math.sin(a1)).toFixed(1);
    const deg = ((i + 0.5) * 360) / n;
    return `<g>
      <path d="M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1} Z" fill="${w.color}" stroke="rgba(255,224,130,0.65)" stroke-width="1.6"/>
      <g transform="rotate(${deg} ${cx} ${cy})">
        <text x="${cx}" y="38" text-anchor="middle" fill="#fff8d6" stroke="rgba(0,0,0,0.85)" stroke-width="2.6" paint-order="stroke" font-family="Georgia,serif" font-weight="800" font-size="11.5">${w.shortTop}</text>
        <text x="${cx}" y="52" text-anchor="middle" fill="#ffe082" stroke="rgba(0,0,0,0.85)" stroke-width="2" paint-order="stroke" font-family="monospace" font-weight="800" font-size="8.5">${w.shortSub}</text>
      </g>
    </g>`;
  }).join('');
  return `<svg viewBox="0 0 220 220" width="210" height="210" aria-hidden="true">
    <circle cx="${cx}" cy="${cy}" r="106" fill="#23180c" stroke="#f6d378" stroke-width="3.5"/>
    ${slices}
    <circle cx="${cx}" cy="${cy}" r="18" fill="#1b140d" stroke="#f6d378" stroke-width="3"/>
    <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#ffe484" font-family="Georgia,serif" font-weight="800" font-size="10">VIP</text>
  </svg>`;
}

function awardMegabucksJackpot(sourceLabel) {
  const bj = rootState.blackjack;
  const hub = rootState.resortHub;
  if (!bj?.unlocked || !hub) return;
  const pool = Math.round(Math.max(getMegabucksSeed(bj.bankBreaks), hub.megabucks || 0));
  bj.chips += pool;
  bj.crownTokens = (bj.crownTokens || 0) + 1;
  bj.totalCrownTokensEarned = (bj.totalCrownTokensEarned || 0) + 1;
  hub.goldenTickets = (hub.goldenTickets || 0) + 2;
  hub.megabucksWins = (hub.megabucksWins || 0) + 1;
  if (pool > (hub.megabucksBiggest || 0)) hub.megabucksBiggest = pool;
  hub.recentWinners.unshift({ source: sourceLabel, amount: pool, ts: Date.now() });
  if (hub.recentWinners.length > 12) hub.recentWinners.length = 12;
  hub.megabucks = getMegabucksSeed(bj.bankBreaks);

  sfx.ascend();
  triggerHaptic('jackpot');
  playCelebration('jackpot', { era: 'blackjack' });
  triggerCabinetShake('heavy');
  showToast('SOLIS MEGABUCKS JACKPOT!', `${sourceLabel} hit +${fmtNum(pool, 0)} VIP Chips, +1 Crown & +2 🎟 Tickets!`);
  checkTrophies();
  saveState();
  refreshResortHubTick();
  renderResortHub();
}

function awardClubPoints(source, unitsOrWager) {
  const bj = rootState.blackjack;
  const hub = rootState.resortHub;
  if (!hub) return;
  const ev = getDailyGrandEvent();
  const evMult = ev.id === 'megabucksRush' ? 1.5 : 1.0;
  const pts = computeCompPointsEarned(source, unitsOrWager, bj?.bankBreaks || 0, evMult);
  hub.clubPoints = (hub.clubPoints || 0) + pts;
  const curTier = getPlayersClubTier(hub.clubPoints);
  if (curTier.idx > (hub.clubClaimedTier || 0)) {
    const prevIdx = hub.clubClaimedTier || 0;
    hub.clubClaimedTier = curTier.idx;
    if (curTier.vouchers > 0) {
      hub.freeBonusVouchers = (hub.freeBonusVouchers || 0) + curTier.vouchers;
    }
    if (curTier.id === 'noir' && bj) {
      bj.unlockedFelts.noir = true;
      bj.unlockedCardBacks.noir = true;
    }
    sfx.ascend();
    triggerHaptic('bigWin');
    showToast(`PLAYERS CLUB: ${curTier.name.toUpperCase()}!`, `${curTier.desc}${prevIdx < curTier.idx && curTier.vouchers ? ` (+${curTier.vouchers} Free Bonus Voucher${curTier.vouchers > 1 ? 's' : ''}!)` : ''}`);
    checkTrophies();
    uiHooks.updateHud();
  }
}

function recordCasinoWagerOutcome(game, wager, totalReturn) {
  const bj = rootState.blackjack;
  const hub = rootState.resortHub;
  if (!bj?.unlocked || !hub) return;
  const w = Math.max(0, Number(wager) || 0);
  const ret = Math.max(0, Number(totalReturn) || 0);
  if (w <= 0) return;
  awardClubPoints(game, w);
  const club = getPlayersClubBonuses(hub);
  if (ret < w && club.rebatePct > 0) {
    hub.lossRebateBank = (hub.lossRebateBank || 0) + Math.round((w - ret) * club.rebatePct);
  }
  refreshResortHubTick();
}

function claimLossRebate() {
  const bj = rootState.blackjack;
  const hub = rootState.resortHub;
  const amt = Math.floor(Number(hub?.lossRebateBank) || 0);
  if (!bj?.unlocked || !hub || amt <= 0) return;
  bj.chips += amt;
  hub.lossRebateBank = 0;
  hub.totalRebateClaimed = (hub.totalRebateClaimed || 0) + amt;
  sfx.win(1, 3);
  triggerHaptic('win');
  showToast('Loss Rebate Claimed!', `+${fmtNum(amt, 0)} VIP Chips returned from Solis Players Club!`);
  saveState();
  uiHooks.renderSharedCasinoHeader();
  renderResortHub();
}

function recordResortActivity(type, delta = 1, meta = {}) {
  const bj = rootState.blackjack;
  const hub = rootState.resortHub;
  if (!hub || !delta) return;

  if (type === 'slotSpins' || type === 'slotBonuses') {
    awardClubPoints(type, delta);
  }

  if (!bj?.unlocked) return;

  const ev = getDailyGrandEvent();
  const club = getPlayersClubBonuses(hub);
  const megaOddsMult = (club.megaOddsMult || 1) * (ev.id === 'megabucksRush' ? 2.0 : 1.0);

  if (type === 'megabucksRoll') {
    if (rollMegabucksDrop(delta, undefined, megaOddsMult)) awardMegabucksJackpot(String(delta).toUpperCase());
    refreshResortHubTick();
    return;
  }

  // 1. Feed wide-area Megabucks progressive
  const contrib = computeMegabucksContribution(type, meta.wager || delta, bj.bankBreaks || 0);
  hub.megabucks = (hub.megabucks || getMegabucksSeed(bj.bankBreaks)) + contrib;

  // 2. Advance matching active Cross-Wing Missions
  let completedNow = false;
  for (const m of hub.missions || []) {
    const def = getMissionDef(m.id);
    if (def.type !== type || m.prog >= def.goal) continue;
    m.prog = Math.min(def.goal, m.prog + delta);
    if (m.prog >= def.goal) {
      completedNow = true;
      showToast('VIP MISSION READY!', `"${def.label}" — Claim in Missions!`);
      sfx.upgrade();
    }
  }

  // 3. Roll Megabucks drop on major events
  if (type === 'slotBonuses' && rollMegabucksDrop('slotBonus', undefined, megaOddsMult)) awardMegabucksJackpot('Slot Bonus');
  else if (type === 'bjNatural' && rollMegabucksDrop('bjNatural', undefined, megaOddsMult)) awardMegabucksJackpot('Blackjack 21');
  else if (type === 'vpQuad' && rollMegabucksDrop('vpQuad', undefined, megaOddsMult)) awardMegabucksJackpot('Video Poker Quad');
  else if (type === 'vpRoyal' && rollMegabucksDrop('vpRoyal', undefined, megaOddsMult)) awardMegabucksJackpot('Video Poker Royal');
  else if (type === 'rlLightning' && rollMegabucksDrop('rlLightning', undefined, megaOddsMult)) awardMegabucksJackpot('Lightning Strike');
  else if (type === 'rlSpins' && rollMegabucksDrop('rlSpin', undefined, megaOddsMult)) awardMegabucksJackpot('Roulette Spin');

  if (completedNow) renderResortHub();
  refreshResortHubTick();
}

function refreshResortHubTick() {
  const bj = rootState.blackjack;
  const hub = rootState.resortHub;
  const unlocked = Boolean(bj?.unlocked && hub);
  const megaVal = unlocked ? fmtNum(hub.megabucks || getMegabucksSeed(bj.bankBreaks), 0) : '0';

  if (dom.slotMegabucksChip) {
    dom.slotMegabucksChip.style.display = unlocked ? 'inline-block' : 'none';
    if (unlocked) setText(dom.slotMegabucksChip, `Megabucks: ${megaVal}`);
  }
  if (dom.casinoMegabucksBar) {
    dom.casinoMegabucksBar.style.display = unlocked ? 'flex' : 'none';
    setText(dom.casinoMegabucksVal, megaVal);
    setText(dom.casinoTicketsBadge, `🎟 ${hub?.goldenTickets || 0}`);
  }
  if (dom.resortMegaVal) setText(dom.resortMegaVal, `${megaVal} Chips`);
  if (dom.resortTicketsVal) setText(dom.resortTicketsVal, `🎟 ${hub?.goldenTickets || 0}`);
  if (dom.resortSlotBoostVal) setText(dom.resortSlotBoostVal, `+${hub?.wheelSlotBoostPct || 0}%`);

  const readyCount = unlocked
    ? (hub.missions || []).filter((m) => m.prog >= getMissionDef(m.id).goal).length
    : 0;
  const hasRebate = unlocked && Math.floor(hub.lossRebateBank || 0) > 0;
  if (dom.dotCasinoMissions) dom.dotCasinoMissions.classList.toggle('show', readyCount > 0 || (hub?.goldenTickets || 0) > 0 || hasRebate);
  if (dom.mobDotCasinoMissions) dom.mobDotCasinoMissions.classList.toggle('show', readyCount > 0 || (hub?.goldenTickets || 0) > 0 || hasRebate);
  if (dom.btnSpinPrizeWheel) {
    dom.btnSpinPrizeWheel.disabled = resortRuntime.wheelSpinning || !unlocked || (hub?.goldenTickets || 0) < 1;
  }

  // Daily Grand Event banners
  const ev = getDailyGrandEvent();
  const evHtml = `<span class="deb-badge">TODAY · ${ev.badge}</span><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><span class="deb-title">${ev.title}:</span> ${ev.desc}</span>`;
  if (dom.slotEventBanner) {
    dom.slotEventBanner.style.display = 'flex';
    if (dom.slotEventBanner.dataset.ev !== ev.id) {
      dom.slotEventBanner.innerHTML = evHtml;
      dom.slotEventBanner.dataset.ev = ev.id;
    }
  }
  if (dom.casinoEventBanner) {
    dom.casinoEventBanner.style.display = 'flex';
    if (dom.casinoEventBanner.dataset.ev !== ev.id) {
      dom.casinoEventBanner.innerHTML = evHtml;
      dom.casinoEventBanner.dataset.ev = ev.id;
    }
  }

  // Solis Players Club Card
  if (hub && dom.clubCard) {
    const pts = hub.clubPoints || 0;
    const tier = getPlayersClubTier(pts);
    const next = getNextPlayersClubTier(pts);
    dom.clubCard.className = `club-card tier-${tier.id}`;
    setText(dom.clubTierName, tier.name);
    setText(dom.clubTierBadge, tier.short);
    setText(dom.clubPtsVal, next ? `${fmtNum(pts, 0)} / ${fmtNum(next.minPts, 0)} pts` : `${fmtNum(pts, 0)} pts · MAX TIER`);
    setText(dom.clubVouchersVal, `🎁 ${hub.freeBonusVouchers || 0} Voucher${(hub.freeBonusVouchers || 0) === 1 ? '' : 's'}`);
    const pct = next ? Math.min(100, ((pts - tier.minPts) / Math.max(1, next.minPts - tier.minPts)) * 100) : 100;
    if (dom.clubProgFill) dom.clubProgFill.style.width = `${pct.toFixed(1)}%`;
    setText(dom.clubPerksText, tier.desc);
    const rebate = Math.floor(hub.lossRebateBank || 0);
    setText(dom.clubRebateVal, `Loss Rebate Bank: ${fmtNum(rebate, 0)}`);
    if (dom.btnClaimRebate) {
      dom.btnClaimRebate.disabled = rebate <= 0;
      dom.btnClaimRebate.classList.toggle('can-buy', rebate > 0);
    }
  }
}

function renderResortHub() {
  const bj = rootState.blackjack;
  const hub = rootState.resortHub;
  if (!hub) return;

  if (dom.resortWheelSvg && !dom.resortWheelSvg.dataset.built) {
    dom.resortWheelSvg.innerHTML = buildPrizeWheelSVG();
    dom.resortWheelSvg.dataset.built = '1';
  }
  if (dom.resortWheelSvg) {
    dom.resortWheelSvg.style.transform = `rotate(${resortRuntime.wheelAngle}deg)`;
  }
  if (dom.resortWheelResult) {
    setText(dom.resortWheelResult, resortRuntime.lastWheelPrize || 'Complete Cross-Wing Missions to earn Golden Tickets (🎟)!');
  }

  if (dom.resortMissionsList) {
    dom.resortMissionsList.innerHTML = (hub.missions || []).map((m, idx) => {
      const def = getMissionDef(m.id);
      const reward = computeMissionReward(def, bj?.bankBreaks || 0);
      const pct = Math.min(100, (m.prog / Math.max(1, def.goal)) * 100);
      const ready = m.prog >= def.goal;
      const rwParts = [`+${fmtNum(reward.chips, 0)}`, `+${reward.tickets} 🎟`];
      if (reward.crowns > 0) rwParts.push(`+${reward.crowns} 👑`);
      return `<div class="resort-mission-card${ready ? ' ready' : ''}">
        <div class="rm-top">
          <span class="rm-wing rm-wing-${def.wing.toLowerCase()}">${def.wing}</span>
          <span class="rm-reward">${rwParts.join(' · ')}</span>
        </div>
        <div class="rm-label">${def.label}</div>
        <div class="bounty-bar-row">
          <div class="bounty-track"><div class="bounty-fill" style="width:${pct.toFixed(1)}%;"></div></div>
          <span style="font-family:var(--font-mono);font-size:11px;color:#d6c3a1;">${m.prog}/${def.goal}</span>
          ${ready ? `<button class="buy-btn can-buy" data-claim-mission="${idx}" type="button" style="min-width:66px;padding:4px 8px;">CLAIM</button>` : ''}
        </div>
      </div>`;
    }).join('');
  }

  if (dom.resortWinnersList) {
    dom.resortWinnersList.innerHTML = hub.recentWinners?.length
      ? hub.recentWinners.map((w) => `<div class="big-hit-row hit-jackpot">
          <span><strong>${w.source}</strong> · MEGABUCKS</span>
          <span class="big-hit-amt">+${fmtNum(w.amount, 0)}</span>
        </div>`).join('')
      : `<div class="kpi-empty">No Megabucks drops yet — play Slots, BJ, Poker &amp; Roulette!</div>`;
  }

  refreshResortHubTick();
}

function claimResortMission(idx) {
  const bj = rootState.blackjack;
  const hub = rootState.resortHub;
  if (!bj?.unlocked || !hub || !hub.missions?.[idx]) return;
  const m = hub.missions[idx];
  const def = getMissionDef(m.id);
  if (m.prog < def.goal) return;

  const reward = computeMissionReward(def, bj.bankBreaks || 0);
  const ticketMult = getDailyGrandEvent().id === 'olympusStorm' ? 2 : 1;
  const ticketsWon = reward.tickets * ticketMult;
  bj.chips += reward.chips;
  hub.goldenTickets = (hub.goldenTickets || 0) + ticketsWon;
  if (reward.crowns > 0) {
    bj.crownTokens = (bj.crownTokens || 0) + reward.crowns;
    bj.totalCrownTokensEarned = (bj.totalCrownTokensEarned || 0) + reward.crowns;
  }
  hub.missionsCompleted = (hub.missionsCompleted || 0) + 1;

  const exclude = hub.missions.map((x) => x.id);
  const replacement = rollResortMissions(exclude, 1)[0];
  hub.missions[idx] = replacement;

  sfx.win(1, 3);
  triggerHaptic('win');
  showToast('Mission Complete!', `+${fmtNum(reward.chips, 0)} Chips, +${ticketsWon} 🎟${reward.crowns ? ` & +${reward.crowns} 👑` : ''}!`);
  checkTrophies();
  saveState();
  renderResortHub();
  uiHooks.refreshCasinoSidePanels();
  if (rootState.casinoGame === 'videopoker') uiHooks.renderVideoPokerAll();
  if (rootState.casinoGame === 'roulette') uiHooks.renderRouletteAll();
}

function handleSpinPrizeWheel() {
  const bj = rootState.blackjack;
  const hub = rootState.resortHub;
  if (resortRuntime.wheelSpinning || !bj?.unlocked || !hub || (hub.goldenTickets || 0) < 1) return;

  hub.goldenTickets -= 1;
  resortRuntime.wheelSpinning = true;
  const myToken = ++resortRuntime.wheelToken;
  const res = spinPrizeWheel(bj.bankBreaks || 0);
  const wedgeDeg = 360 / PRIZE_WHEEL_WEDGES.length;
  // Wedge center at 0 deg top pointer
  const targetMod = (360 - ((res.wedgeIdx + 0.5) * wedgeDeg) % 360) % 360;
  const curMod = ((resortRuntime.wheelAngle % 360) + 360) % 360;
  const delta = ((targetMod - curMod) + 360) % 360;
  const fullTurns = rootState.lowFx ? 360 : 1440;
  resortRuntime.wheelAngle += fullTurns + delta;

  sfx.unlock();
  sfx.safeDialClick();
  if (dom.resortWheelSvg) {
    dom.resortWheelSvg.style.transition = rootState.lowFx
      ? 'transform 0.35s ease-out'
      : 'transform 2.2s cubic-bezier(0.14, 0.85, 0.22, 1)';
    dom.resortWheelSvg.style.transform = `rotate(${resortRuntime.wheelAngle}deg)`;
  }
  refreshResortHubTick();

  const waitMs = rootState.lowFx ? 380 : 2280;
  setTimeout(() => {
    if (resortRuntime.wheelToken !== myToken) return;
    resortRuntime.wheelSpinning = false;
    hub.wheelSpins = (hub.wheelSpins || 0) + 1;
    let desc = '';
    if (res.chips > 0) { bj.chips += res.chips; desc += `+${fmtNum(res.chips, 0)} Chips`; }
    if (res.crowns > 0) {
      bj.crownTokens = (bj.crownTokens || 0) + res.crowns;
      bj.totalCrownTokensEarned = (bj.totalCrownTokensEarned || 0) + res.crowns;
      desc += `${desc ? ' · ' : ''}+${res.crowns} 👑 Crown${res.crowns > 1 ? 's' : ''}`;
    }
    if (res.slotBoostPct > 0) {
      hub.wheelSlotBoostPct = (hub.wheelSlotBoostPct || 0) + res.slotBoostPct;
      desc += `+${res.slotBoostPct}% Perm All-Era Slot Mult (Now +${hub.wheelSlotBoostPct}%)`;
    }
    if (res.megaSurge > 0) {
      const add = Math.round((hub.megabucks || getMegabucksSeed(bj.bankBreaks)) * res.megaSurge);
      hub.megabucks = (hub.megabucks || 0) + add;
      desc += `Megabucks surged +${fmtNum(add, 0)}!`;
    }
    if (res.extraTickets > 0) {
      hub.goldenTickets = (hub.goldenTickets || 0) + res.extraTickets;
      desc += `${desc ? ' · ' : ''}+${res.extraTickets} 🎟 Tickets`;
    }
    resortRuntime.lastWheelPrize = `LAST PRIZE: ${res.wedge.label} (${desc})`;
    sfx.ascend();
    triggerHaptic('bigWin');
    showToast('HIGH-ROLLER WHEEL!', `${res.wedge.label} — ${desc}`);
    checkTrophies();
    saveState();
    renderResortHub();
    uiHooks.refreshCasinoSidePanels();
    uiHooks.updateHud();
    if (rootState.casinoGame === 'videopoker') uiHooks.renderVideoPokerAll();
    if (rootState.casinoGame === 'roulette') uiHooks.renderRouletteAll();
  }, waitMs);
}

function bindResortHubEvents() {
  if (dom.btnClaimRebate) {
    dom.btnClaimRebate.addEventListener('click', claimLossRebate);
  }
  if (dom.btnSpinPrizeWheel) {
    dom.btnSpinPrizeWheel.addEventListener('click', handleSpinPrizeWheel);
  }
  if (dom.resortMissionsList) {
    dom.resortMissionsList.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-claim-mission]');
      if (!btn) return;
      claimResortMission(Number(btn.dataset.claimMission));
    });
  }
}

export {
  bindResortHubEvents,
  claimLossRebate,
  claimResortMission,
  handleSpinPrizeWheel,
  recordCasinoWagerOutcome,
  recordResortActivity,
  refreshResortHubTick,
  renderResortHub,
  resortResetRuntime,
  resortRuntime,
};
