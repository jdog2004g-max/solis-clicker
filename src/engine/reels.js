import { getSymbolSVG } from '../core/artwork-egypt.js';
import { sfx, triggerHaptic } from '../core/audio.js';
import { dom, runtime } from '../core/dom.js';
import { eraCfg, eraHelpers, eraId, eraMeta, getActiveSpinSpeed, getBonusSpeed, getEffectiveStake, getMotorMult, hasMastery, hasP1, hasP2, scaleBonusMs } from '../core/economy.js';
import { fmtNum, rootState, state } from '../core/state.js';
import { abortablePromise, adjustActiveFxParticles, getActiveFxParticles, getCellHeight, getParticleBudget, getViewportCenter, sleep, spawnParticleBurst, triggerCabinetShake } from './fx-bounties.js';
import { ensureMobilePlayForBonus } from './overlays.js';
import { SolisEras as E } from '../eras/index.js';
import { FEATURE_INFO, ORB_TABLE, SolisMath as M, csprngInt, drawOrbPrize } from '../math/index.js';

/* =========================================================================
   8. DYNAMIC 5×3 / 6×4 / 5×4 REEL RENDERING & CLOSE-CALL SUSPENSE
   ========================================================================= */
function sampleStops(strips) { return strips.map((st) => csprngInt(st.length)); }
function buildGrid(strips, stops) {
  const { cols, rows } = eraMeta();
  const grid = new Array(cols);
  for (let c = 0; c < cols; c++) {
    const st = strips[c], L = st.length, s = stops[c];
    const col = new Array(rows);
    for (let r = 0; r < rows; r++) col[r] = st[(s + r) % L];
    grid[c] = col;
  }
  return grid;
}

function drawActiveOrbPrize() {
  if (eraId() === 'egypt') return drawOrbPrize(hasMastery());
  return E.drawEraOrbPrize(eraId(), hasMastery());
}

function getOrbCreditValue(prize, stake, opts = {}) {
  const { consumeProg = false, layerMult = 1 } = opts || {};
  const h = eraHelpers();
  const id = eraId();
  const jpTable = eraCfg().jackpots;
  const hsScale = E.getHoldOrbScale(id);
  const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
  const patronOrbMult = h.patronOrbMult || 1;
  if (prize.tier) {
    const baseSeed = jpTable[prize.tier].seed * (prize.tier === 'GRAND' || prize.tier === 'SUPER' ? superSeedBoost : 1.0);
    const progBonus = state.progMults[prize.tier] || 0;
    if (consumeProg && progBonus > 0) state.progMults[prize.tier] = 0;
    return (baseSeed * layerMult + progBonus) * h.jackpotMult * hsScale * stake * patronOrbMult;
  }
  return prize.mult * h.orbCrownMult * hsScale * stake * patronOrbMult * layerMult;
}

function getOrbLabelText(prize, stake) {
  return prize.tier ? prize.tier : fmtNum(getOrbCreditValue(prize, stake), 0);
}

function formatWaysCallout(wins, streakMult = 1, prefix = '') {
  if (!wins.length) return '';
  const symMeta = eraCfg().symMeta;
  const sorted = [...wins].sort((a, b) => b.payout - a.payout).slice(0, 2);
  const parts = sorted.map((w) => {
    const duelTag = w.duelMultTotal && w.duelMultTotal > 1.01 ? ` · DUEL ${w.duelMultTotal.toFixed(1)}×` : '';
    return `${w.count}× ${(symMeta[w.sym] || w.sym).toUpperCase()} (${Math.round(w.effWays)}W${duelTag})`;
  });
  const tags = [];
  if (prefix) tags.push(prefix);
  if (streakMult > 1.001) tags.push(`Streak ${streakMult.toFixed(2)}×`);
  return parts.join('  ·  ') + (tags.length ? `  [${tags.join(' + ')}]` : '');
}

function makeCellHTML(sym, orbPrize, wildMult, stake, extraCls = '', duelMult = null, duelReveal = false, runeSpot = 0, radarLock = 0, radarPop = false, dataRow = -1, inlineStyle = '') {
  const orbSym = eraCfg().orbSym;
  let badge = '';
  if (sym === orbSym && orbPrize) {
    const tierCls = orbPrize.tier ? ` tier-${orbPrize.tier.toLowerCase()}` : '';
    badge = `<span class="orb-label-badge${tierCls}">${getOrbLabelText(orbPrize, stake)}</span>`;
  }
  if (duelMult && sym !== 'GEAR_MULT' && sym !== 'SPLIT_BOOST') {
    badge += `<span class="duel-mult-badge${duelReveal ? ' duel-pop-reveal' : ''}">${duelMult}×</span>`;
  }
  let runeCls = '';
  if (runeSpot >= 2) {
    runeCls = runeSpot >= 8 ? ' rune-spot-cell rune-spot-high' : ' rune-spot-cell';
    badge += `<span class="rune-spot-badge">${runeSpot}×</span>`;
  }
  if (radarLock >= 2) {
    badge += `<span class="radar-lock-badge${radarPop ? ' radar-pop' : ''}"><span class="radar-lock-pill">${radarLock}×</span></span>`;
  }
  const gwCls = (sym === 'GW' || sym === 'GW_G' || sym === 'GW_R' || sym === 'GW_N' || sym === 'GW_C' || sym === 'GW_I' || sym === 'GW_W' || sym === 'GW_A') ? ' golden-wild-cell' : '';
  const blkCls = sym === 'BLANK' ? ' blank-cell' : '';
  const rowAttr = dataRow >= 0 ? ` data-row="${dataRow}"` : '';
  const styleAttr = inlineStyle ? ` style="${inlineStyle}"` : '';
  return `<div class="sym-cell ${extraCls}${gwCls}${blkCls}${runeCls}" data-sym="${sym}"${rowAttr}${styleAttr}><div class="sym-cell-inner">${getSymbolSVG(sym, wildMult, duelMult)}${badge}</div></div>`;
}

function renderStaticGrid(grid, orbPrizes, wildMult, stake, opts = {}) {
  const { winCellMask = null, anyWin = false, rubySet = null, surgeSet = null, shatterMask = null, strikeMask = null, duelMults = null, stickyMap = null, revealDuelSet = null, runeSpots = null, mysteryFrameSet = null, flipSet = null, gearValGrid = null, gearLitSet = null, gearSpinSet = null, gearRevealSet = null, gearHideVal = false, radarLocks = null, newRadarSet = null, paraDropSet = null, splitMap = null, splitPopSet = null, splitChargeSet = null, lockedSplits = null, splitAnimate = false, animateCols = null } = opts;
  const { cols, rows } = eraMeta();
  const cfg = eraCfg();
  const animateTracks = [];
  for (let c = 0; c < cols; c++) {
    const track = dom.reelTracks[c];
    track.classList.remove('fast-blur');
    track.style.transform = '';
    if (dom.reelCols[c]) dom.reelCols[c].classList.toggle('split-reel-locked', Boolean(lockedSplits && lockedSplits[c] >= 2));
    const colLen = grid[c].length;
    const rowUnits = [];
    let colTotalRows = 0;
    for (let r = 0; r < colLen; r++) {
      const key = `${c},${r}`;
      const u = (splitMap && splitMap[key] && splitMap[key].factor >= 2) ? splitMap[key].factor : 1;
      rowUnits.push(u);
      colTotalRows += u;
    }
    const prevColRows = colLen;
    const isExpandedCol = colTotalRows > rows;
    const shouldAnimCol = Boolean(splitAnimate && (!animateCols || animateCols.has(c)) && colTotalRows > prevColRows);
    if (isExpandedCol) {
      track.style.setProperty('--col-rows', String(colTotalRows));
      track.style.setProperty('--prev-col-rows', String(prevColRows));
      track.classList.add('reel-split-expanded');
      if (shouldAnimCol) {
        track.classList.remove('split-expanded-active');
        animateTracks.push(track);
      } else {
        track.classList.add('split-expanded-active');
      }
    } else {
      track.classList.remove('reel-split-expanded', 'split-expanded-active');
      track.style.removeProperty('--col-rows');
      track.style.removeProperty('--prev-col-rows');
    }
    let html = '';
    for (let r = 0; r < colLen; r++) {
      const sym = grid[c][r], key = `${c},${r}`, clsList = [];
      const u = rowUnits[r];
      if (strikeMask && strikeMask[c]?.[r]) clsList.push('cascade-strike');
      else if (shatterMask && shatterMask[c]?.[r]) clsList.push('cascade-shatter');
      else if (anyWin && winCellMask) clsList.push(winCellMask[c][r] ? 'win-hit' : 'win-dim');
      if (rubySet && rubySet.has(key)) clsList.push('ruby-strike');
      if (surgeSet && surgeSet.has(key)) clsList.push('emerald-surge');
      if (stickyMap && stickyMap[key]) clsList.push('sticky-duel-cell');
      if (mysteryFrameSet && mysteryFrameSet.has(key)) clsList.push('sticky-mystery-frame');
      if (flipSet && flipSet.has(key)) clsList.push('mystery-shield-flip');
      if (gearLitSet && gearLitSet.has(key)) clsList.push('gear-mult-lit');
      if (gearSpinSet && gearSpinSet.has(key)) clsList.push('gear-spinning');
      if (gearRevealSet && gearRevealSet.has(key)) clsList.push('gear-reveal-pop');
      if (paraDropSet && paraDropSet.has(key)) clsList.push('para-drop-anim');
      if (splitChargeSet && splitChargeSet.has(key)) clsList.push('split-charge-pulse');
      if (u >= 2) clsList.push('split-expanded-cell');
      if (splitPopSet && splitPopSet.has(key)) clsList.push('split-boost-pop');
      let dm = duelMults ? duelMults[key] : (stickyMap && stickyMap[key] ? stickyMap[key].mult : null);
      if (!dm && sym === 'GEAR_MULT') {
        if (gearSpinSet && gearSpinSet.has(key)) dm = '?';
        else if (!gearHideVal && gearValGrid && gearValGrid[c]?.[r]) dm = gearValGrid[c][r];
      }
      const rev = Boolean(revealDuelSet && revealDuelSet.has(key));
      const rSpot = runeSpots && runeSpots[c] ? (runeSpots[c][r] || 0) : 0;
      const rLock = radarLocks && radarLocks[key] ? radarLocks[key] : 0;
      const rPop = Boolean(newRadarSet && newRadarSet.has(key));
      const baseCls = clsList.join(' ');
      for (let copy = 0; copy < u; copy++) {
        const isBorn = shouldAnimCol && u >= 2 && copy > 0;
        const cellCls = isBorn ? `${baseCls} split-born-cell` : baseCls;
        const cellStyle = isBorn ? `--split-delay:${copy * 45}ms;` : '';
        html += makeCellHTML(sym, orbPrizes ? orbPrizes[key] : null, wildMult, stake, cellCls, dm, rev, rSpot, rLock, rPop, r, cellStyle);
      }
    }
    track.innerHTML = html;
  }
  if (animateTracks.length > 0) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        for (const tr of animateTracks) tr.classList.add('split-expanded-active');
      });
    });
  }
}

/* ----- Era Ambience, Cascade Multiplier Pill, Lightning Bolts & Rome Duel FX ----- */
function rebuildEraAmbience() {
  if (!dom.eraAmbience) return;
  const id = eraId();
  const count = 14;
  let html = '';
  for (let i = 0; i < count; i++) {
    const left = ((i * 7.3 + (i % 3) * 4.1) % 94) + 3;
    const top = (id === 'rome' || id === 'camelot' || id === 'industrial') ? (68 + (i % 5) * 7) : id === 'norse' ? (6 + (i * 11) % 38) : id === 'greece' ? (12 + (i * 19) % 74) : (20 + (i * 23) % 72);
    const size = 3 + (i % 3) * 1.4;
    const dur = (id === 'greece' ? 3.4 : (id === 'rome' || id === 'camelot' || id === 'industrial') ? 4.6 : (id === 'norse' || id === 'wwii' || id === 'apollo' || id === 'modern') ? 5.2 : 6.2) + (i % 5) * 0.75;
    const delay = -((i * 0.85) % dur);
    const sway = (i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 6);
    html += `<span class="amb-mote amb-${id}" style="left:${left.toFixed(1)}%;top:${top.toFixed(1)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;--dur:${dur.toFixed(2)}s;--delay:${delay.toFixed(2)}s;--sway:${sway}px;"></span>`;
  }
  dom.eraAmbience.innerHTML = html;
  dom.eraAmbience.classList.toggle('amb-intense', runtime.hotStreak >= 2);
}

function setAmbienceIntensity(active) {
  if (dom.eraAmbience) dom.eraAmbience.classList.toggle('amb-intense', Boolean(active));
}

function showCascadeMultPill(mult, label = 'ZEUS') {
  if (!dom.cascadeMultPill) return;
  dom.cascadeMultPill.style.display = 'inline-flex';
  dom.cascadeMultPill.textContent = `${mult.toFixed(1)}× ${label}`;
  dom.cascadeMultPill.classList.remove('pill-pop');
  void dom.cascadeMultPill.offsetWidth;
  dom.cascadeMultPill.classList.add('pill-pop');
}

function hideCascadeMultPill() {
  if (!dom.cascadeMultPill) return;
  dom.cascadeMultPill.style.display = 'none';
  dom.cascadeMultPill.classList.remove('pill-pop');
}

function clearFxOverlay() {
  if (dom.fxOverlaySvg) dom.fxOverlaySvg.innerHTML = '';
}

function getCellCenterInViewport(col, row) {
  const colEl = dom.reelCols[col];
  const track = dom.reelTracks[col];
  const cx = colEl ? (colEl.offsetLeft + colEl.offsetWidth * 0.5) : ((col + 0.5) * 90);
  if (track) {
    const cells = track.querySelectorAll(`.sym-cell[data-row="${row}"]`);
    if (cells.length > 0) {
      let sumY = 0;
      for (const el of cells) sumY += el.offsetTop + el.offsetHeight * 0.5;
      return { cx, cy: (colEl ? colEl.offsetTop : 0) + sumY / cells.length };
    }
  }
  const cellH = getCellHeight();
  const cy = (row + 0.5) * cellH + (colEl ? colEl.offsetTop : 0);
  return { cx, cy };
}

function spawnGridWinPopup(coords, text, extraCls = '') {
  if (!coords || !coords.length || !dom.reelsViewport) return;
  let sx = 0, sy = 0;
  for (const pt of coords) {
    const { cx, cy } = getCellCenterInViewport(pt.col, pt.row);
    sx += cx; sy += cy;
  }
  const cx = sx / coords.length;
  const cy = Math.max(28, (sy / coords.length) - 8);
  const el = document.createElement('div');
  el.className = `grid-win-popup${extraCls ? ' ' + extraCls : ''}`;
  el.textContent = text;
  el.style.left = `${cx.toFixed(1)}px`;
  el.style.top = `${cy.toFixed(1)}px`;
  dom.reelsViewport.appendChild(el);
  setTimeout(() => el.remove(), 920);
}

function spawnElectricSparks(vpX, vpY, count = 5) {
  if (document.hidden || rootState.lowFx || !dom.reelsViewport) return;
  const cap = Math.min(count, Math.max(0, getParticleBudget() - getActiveFxParticles()));
  if (cap <= 0) return;
  const vr = dom.reelsViewport.getBoundingClientRect();
  const gx = vr.left + vpX, gy = vr.top + vpY;
  for (let i = 0; i < cap; i++) {
    adjustActiveFxParticles(1);
    const sp = document.createElement('div');
    sp.className = 'electric-spark';
    sp.style.left = `${gx}px`;
    sp.style.top = `${gy}px`;
    document.body.appendChild(sp);
    const ang = (Math.PI * 2 * i) / cap + (Math.random() - 0.5) * 0.65;
    const dist = 26 + Math.random() * 42;
    requestAnimationFrame(() => {
      sp.style.transform = `translate3d(${(Math.cos(ang) * dist).toFixed(1)}px, ${(Math.sin(ang) * dist).toFixed(1)}px, 0) scale(0.2)`;
      sp.style.opacity = '0';
    });
    setTimeout(() => { sp.remove(); adjustActiveFxParticles(-1); }, 390);
  }
}

function buildLightningPath(startX, startY, endX, endY, segs = 6) {
  const pts = [`M ${startX.toFixed(1)} ${startY.toFixed(1)}`];
  let branchD = '';
  for (let i = 1; i < segs; i++) {
    const f = i / segs;
    const jitter = (Math.random() - 0.5) * 26;
    const px = startX + (endX - startX) * f + jitter;
    const py = startY + (endY - startY) * f;
    pts.push(`L ${px.toFixed(1)} ${py.toFixed(1)}`);
    if (i === Math.floor(segs * 0.55)) {
      const bx = px + (jitter >= 0 ? 18 : -18) + (Math.random() - 0.5) * 10;
      const by = py + 18 + Math.random() * 14;
      branchD = `M ${px.toFixed(1)} ${py.toFixed(1)} L ${bx.toFixed(1)} ${by.toFixed(1)}`;
    }
  }
  pts.push(`L ${endX.toFixed(1)} ${endY.toFixed(1)}`);
  return { mainD: pts.join(' '), branchD };
}

async function playOlympusLightningStorm() {
  if (document.hidden || !dom.cabinetEventFx) return;
  ensureMobilePlayForBonus();
  const baseMs = state.fastBonusOn ? 520 : (rootState.lowFx ? 460 : 1050);
  const durMs = scaleBonusMs(baseMs, 340);
  const durSec = (durMs / 1000).toFixed(2);
  const boltsCount = rootState.lowFx ? 4 : 8;
  const W = 600, H = 400;
  let svgBolts = '';
  let spotsHtml = '';
  const spdScale = state.fastBonusOn ? 1.8 : getBonusSpeed();
  for (let i = 0; i < boltsCount; i++) {
    const endX = 52 + (i * ((W - 104) / Math.max(1, boltsCount - 1))) + (Math.random() - 0.5) * 28;
    const startX = endX + (Math.random() - 0.5) * 70;
    const endY = H * (0.56 + Math.random() * 0.34);
    const { mainD, branchD } = buildLightningPath(startX, -10, endX, endY, 7);
    const delay = ((i * 0.055) / spdScale).toFixed(2);
    const bDur = Math.max(0.24, 0.44 / Math.sqrt(spdScale)).toFixed(2);
    svgBolts += `<path class="storm-bolt-glow" style="--bolt-delay:${delay}s;--bolt-dur:${bDur}s;" d="${mainD}"/>`;
    svgBolts += `<path class="storm-bolt-core" style="--bolt-delay:${delay}s;--bolt-dur:${bDur}s;" d="${mainD}"/>`;
    if (branchD) {
      svgBolts += `<path class="storm-bolt-glow" style="stroke-width:7;--bolt-delay:${delay}s;--bolt-dur:${bDur}s;" d="${branchD}"/>`;
      svgBolts += `<path class="storm-bolt-core" style="stroke-width:2.4;--bolt-delay:${delay}s;--bolt-dur:${bDur}s;" d="${branchD}"/>`;
    }
    const px = ((endX / W) * 100).toFixed(1);
    const py = ((endY / H) * 100).toFixed(1);
    spotsHtml += `<div class="storm-flash-spot" style="left:${px}%;top:${py}%;--bolt-delay:${delay}s;--bolt-dur:${bDur}s;"></div>`;
  }
  dom.cabinetEventFx.style.setProperty('--fx-dur', `${durSec}s`);
  dom.cabinetEventFx.className = 'cabinet-event-fx';
  dom.cabinetEventFx.innerHTML = `<div class="storm-backdrop"></div><svg class="storm-bolts-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${svgBolts}</svg>${spotsHtml}`;
  void dom.cabinetEventFx.offsetWidth;
  dom.cabinetEventFx.className = 'cabinet-event-fx storm-active';
  sfx.lightningStorm();
  triggerCabinetShake();
  triggerHaptic([30, 45, 40]);
  const pt = getViewportCenter();
  spawnParticleBurst(pt.x, pt.y, '#6ce8ff', 24);
  await sleep(durMs);
  dom.cabinetEventFx.className = 'cabinet-event-fx';
  dom.cabinetEventFx.innerHTML = '';
}

async function playPoseidonWaveSurge() {
  if (document.hidden || !dom.cabinetEventFx) return;
  ensureMobilePlayForBonus();
  const baseMs = state.fastBonusOn ? 560 : (rootState.lowFx ? 480 : 1120);
  const durMs = scaleBonusMs(baseMs, 360);
  const durSec = (durMs / 1000).toFixed(2);
  const bubbleCount = rootState.lowFx ? 0 : 14;
  const spdScale = state.fastBonusOn ? 1.8 : getBonusSpeed();
  let bubblesHtml = '';
  for (let i = 0; i < bubbleCount; i++) {
    const left = 6 + ((i * 7.4) % 88);
    const sz = 6 + (i % 4) * 3;
    const dly = ((i % 5) * 0.055 / spdScale).toFixed(2);
    bubblesHtml += `<span class="wave-bubble" style="left:${left.toFixed(1)}%;width:${sz}px;height:${sz}px;--b-delay:${dly}s;"></span>`;
  }
  dom.cabinetEventFx.style.setProperty('--fx-dur', `${durSec}s`);
  dom.cabinetEventFx.className = 'cabinet-event-fx';
  dom.cabinetEventFx.innerHTML = `
    <div class="wave-backdrop"></div>
    <svg class="poseidon-wave-layer poseidon-wave-back" viewBox="0 0 600 320" preserveAspectRatio="none">
      <path d="M0,78 Q75,24 150,68 T300,62 T450,70 T600,56 L600,320 L0,320 Z" fill="rgba(12, 82, 128, 0.90)"/>
      <path d="M0,78 Q75,24 150,68 T300,62 T450,70 T600,56" fill="none" stroke="rgba(126, 236, 255, 0.82)" stroke-width="6"/>
    </svg>
    <svg class="poseidon-wave-layer poseidon-wave-mid" viewBox="0 0 600 320" preserveAspectRatio="none">
      <path d="M0,96 Q90,34 180,86 T360,78 T540,90 L600,76 L600,320 L0,320 Z" fill="rgba(16, 126, 158, 0.92)"/>
      <path d="M0,96 Q90,34 180,86 T360,78 T540,90 L600,76" fill="none" stroke="rgba(176, 255, 246, 0.92)" stroke-width="7"/>
    </svg>
    <svg class="poseidon-wave-layer poseidon-wave-front" viewBox="0 0 600 320" preserveAspectRatio="none">
      <path d="M0,118 Q65,54 140,104 T290,96 T440,110 T600,92 L600,320 L0,320 Z" fill="rgba(26, 168, 178, 0.88)"/>
      <path d="M0,118 Q65,54 140,104 T290,96 T440,110 T600,92" fill="none" stroke="#e4ffff" stroke-width="8"/>
    </svg>
    ${bubblesHtml}`;
  void dom.cabinetEventFx.offsetWidth;
  dom.cabinetEventFx.className = 'cabinet-event-fx wave-active';
  sfx.oceanWave();
  triggerCabinetShake();
  triggerHaptic([26, 40, 36]);
  const pt = getViewportCenter();
  spawnParticleBurst(pt.x, pt.y, '#62f5e0', 24);
  await sleep(durMs);
  dom.cabinetEventFx.className = 'cabinet-event-fx';
  dom.cabinetEventFx.innerHTML = '';
}

async function runCabinetEventFx(html, { baseMs = 1040, fastMs = 500, sfxFn = null, burstColor = '#ffe484', haptic = [28, 40, 36] } = {}) {
  if (document.hidden || !dom.cabinetEventFx) return;
  ensureMobilePlayForBonus();
  const rawMs = state.fastBonusOn ? fastMs : (rootState.lowFx ? Math.round(baseMs * 0.5) : baseMs);
  const durMs = scaleBonusMs(rawMs, 320);
  const durSec = (durMs / 1000).toFixed(2);
  dom.cabinetEventFx.style.setProperty('--fx-dur', `${durSec}s`);
  dom.cabinetEventFx.className = 'cabinet-event-fx';
  dom.cabinetEventFx.innerHTML = html;
  void dom.cabinetEventFx.offsetWidth;
  dom.cabinetEventFx.className = 'cabinet-event-fx fx-active';
  if (sfxFn) sfxFn();
  triggerCabinetShake();
  triggerHaptic(haptic);
  const pt = getViewportCenter();
  spawnParticleBurst(pt.x, pt.y, burstColor, 24);
  await sleep(durMs);
  dom.cabinetEventFx.className = 'cabinet-event-fx';
  dom.cabinetEventFx.innerHTML = '';
}

async function playColosseumBattleTrigger() {
  const embers = rootState.lowFx ? '' : Array.from({ length: 16 }, (_, i) => {
    const left = 6 + ((i * 6.2) % 88);
    const sz = 5 + (i % 3) * 3;
    const dly = ((i % 5) * 0.05).toFixed(2);
    const drift = ((i % 2 === 0 ? 1 : -1) * (14 + (i % 4) * 10)).toFixed(0);
    return `<span class="rome-ember" style="left:${left.toFixed(1)}%;width:${sz}px;height:${sz}px;--e-delay:${dly}s;--e-drift:${drift}px;"></span>`;
  }).join('');
  await runCabinetEventFx(`
    <div class="rome-fire-backdrop"></div>
    <div class="arena-gate arena-gate-l"></div>
    <div class="arena-gate arena-gate-r"></div>
    <svg class="arena-clash-svg" viewBox="0 0 600 400" preserveAspectRatio="none">
      <path class="arena-slash" d="M 80 40 L 520 360"/>
      <path class="arena-slash" style="animation-delay:0.08s;" d="M 520 40 L 80 360"/>
    </svg>
    ${embers}`, { baseMs: 1060, fastMs: 520, sfxFn: () => sfx.arenaRoar(), burstColor: '#ff7a2e' });
}

async function playCaesarTriumphTrigger() {
  const coins = rootState.lowFx ? '' : Array.from({ length: 18 }, (_, i) => {
    const left = 5 + ((i * 5.3) % 90);
    const dly = ((i % 6) * 0.055).toFixed(2);
    return `<span class="rain-coin" style="left:${left.toFixed(1)}%;--c-delay:${dly}s;"></span>`;
  }).join('');
  await runCabinetEventFx(`
    <div class="caesar-backdrop"></div>
    <div class="imperial-banner"><span class="ib-sub">CAESAR TRIUMPH</span><span class="ib-main">SPQR</span></div>
    ${coins}`, { baseMs: 1050, fastMs: 520, sfxFn: () => sfx.imperialFanfare(), burstColor: '#ffd454' });
}

async function playChariotRaceTrigger() {
  const streaks = Array.from({ length: rootState.lowFx ? 4 : 10 }, (_, i) => {
    const top = 10 + i * 8.5;
    const w = 120 + (i % 3) * 70;
    const dly = ((i % 4) * 0.06).toFixed(2);
    return `<span class="speed-streak" style="top:${top.toFixed(1)}%;width:${w}px;--s-delay:${dly}s;"></span>`;
  }).join('');
  await runCabinetEventFx(`
    <div class="chariot-backdrop"></div>
    ${streaks}`, { baseMs: 960, fastMs: 480, sfxFn: () => sfx.chariotThunder(), burstColor: '#ffbe42' });
}

async function playRagnarokAuroraTrigger() {
  const flakes = rootState.lowFx ? '' : Array.from({ length: 18 }, (_, i) => {
    const left = 12 + ((i * 5.8) % 95);
    const sz = 4 + (i % 3) * 2.5;
    const dly = ((i % 6) * 0.055).toFixed(2);
    return `<span class="blizzard-flake" style="left:${left.toFixed(1)}%;width:${sz}px;height:${sz}px;--f-delay:${dly}s;"></span>`;
  }).join('');
  const runes = ['ᚦ', 'ᚨ', 'ᚱ', 'ᚲ', 'ᛟ'].map((g, i) =>
    `<span class="rag-rune-glyph" style="left:${(18 + i * 16)}%;top:${(44 + (i % 2 ? 12 : -8))}%;--r-delay:${(i * 0.06).toFixed(2)}s;">${g}</span>`
  ).join('');
  await runCabinetEventFx(`
    <div class="aurora-backdrop"></div>
    <div class="aurora-ribbon aurora-r1"></div>
    <div class="aurora-ribbon aurora-r2"></div>
    ${flakes}${runes}`, { baseMs: 1120, fastMs: 540, sfxFn: () => sfx.auroraBlizzard(), burstColor: '#78f5be' });
}

async function playValhallaBifrostTrigger() {
  await runCabinetEventFx(`
    <div class="bifrost-backdrop"></div>
    <div class="bifrost-beam"></div>
    <div class="bifrost-ring" style="--ring-d:0.12s;"></div>
    <div class="bifrost-ring" style="--ring-d:0.26s;border-color:#78f5be;"></div>
    <div class="bifrost-ring" style="--ring-d:0.40s;border-color:#82d8ff;"></div>`, { baseMs: 1080, fastMs: 520, sfxFn: () => sfx.bifrostBeam(), burstColor: '#82f0ff' });
}

async function playNineRealmsYggdrasilTrigger() {
  await runCabinetEventFx(`
    <div class="yggdrasil-backdrop"></div>
    <svg class="yggdrasil-svg" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice">
      <circle cx="300" cy="145" r="126" fill="rgba(46, 212, 152, 0.36)" stroke="#78f5be" stroke-width="3"/>
      <circle cx="215" cy="170" r="82" fill="rgba(56, 232, 178, 0.30)"/>
      <circle cx="385" cy="170" r="82" fill="rgba(56, 232, 178, 0.30)"/>
      <path d="M300,360 L300,130 M300,235 L205,155 M300,235 L395,155 M300,190 L245,115 M300,190 L355,115 M300,315 L175,385 M300,315 L425,385 M300,330 L240,395 M300,330 L360,395" fill="none" stroke="#ffe484" stroke-width="11" stroke-linecap="round"/>
    </svg>`, { baseMs: 1040, fastMs: 500, sfxFn: () => sfx.yggdrasilBloom(), burstColor: '#66f5be' });
}

async function playEgyptSolarEclipseTrigger() {
  await runCabinetEventFx(`
    <div class="eclipse-backdrop"></div>
    <div class="eclipse-rays"></div>
    <div class="eclipse-disc"></div>`, { baseMs: 1080, fastMs: 520, sfxFn: () => sfx.solarEclipse(), burstColor: '#ffd454' });
}

async function playEgyptSandstormTrigger() {
  const gusts = Array.from({ length: rootState.lowFx ? 4 : 10 }, (_, i) => {
    const top = 8 + i * 9;
    const dly = ((i % 5) * 0.055).toFixed(2);
    return `<span class="sand-gust" style="top:${top.toFixed(1)}%;--g-delay:${dly}s;"></span>`;
  }).join('');
  await runCabinetEventFx(`
    <div class="sandstorm-backdrop"></div>
    ${gusts}`, { baseMs: 1020, fastMs: 500, sfxFn: () => sfx.sandstormRush(), burstColor: '#f6c854' });
}

async function playDragonHoardTrigger() {
  const coins = rootState.lowFx ? '' : Array.from({ length: 14 }, (_, i) => {
    const left = 6 + ((i * 6.8) % 88);
    const dly = ((i % 5) * 0.06).toFixed(2);
    return `<span class="rain-coin" style="left:${left.toFixed(1)}%;--c-delay:${dly}s;"></span>`;
  }).join('');
  await runCabinetEventFx(`
    <div class="dragon-fire-backdrop"></div>
    <div class="dragon-flame-wave" style="top:12%;--df-d:0s;"></div>
    <div class="dragon-flame-wave" style="top:44%;--df-d:0.1s;"></div>
    ${coins}`, { baseMs: 1080, fastMs: 520, sfxFn: () => sfx.dragonRoar(), burstColor: '#ff8a2e' });
}

async function playCamelotSiegeTrigger() {
  await runCabinetEventFx(`
    <div class="excalibur-sky-backdrop"></div>
    <svg class="excalibur-sky-sword" viewBox="0 0 140 260">
      <polygon points="70,10 84,42 80,176 60,176 56,42" fill="#eef8ff" stroke="#ffe484" stroke-width="3"/>
      <line x1="70" y1="22" x2="70" y2="172" stroke="#ffffff" stroke-width="4"/>
      <rect x="24" y="168" width="92" height="16" rx="6" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.4"/>
      <rect x="61" y="184" width="18" height="46" rx="4" fill="#8f181d" stroke="#ffe484" stroke-width="2"/>
      <circle cx="70" cy="238" r="14" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.4"/>
    </svg>
    <div class="bifrost-ring" style="--ring-d:0.22s;border-color:#ffe484;"></div>
    <div class="bifrost-ring" style="--ring-d:0.36s;border-color:#78f5be;"></div>`, { baseMs: 1100, fastMs: 540, sfxFn: () => sfx.excaliburRing(), burstColor: '#ffe484' });
}

async function playJoustTrigger() {
  await runCabinetEventFx(`
    <div class="chariot-backdrop"></div>
    <div class="joust-lance joust-lance-l"></div>
    <div class="joust-lance joust-lance-r"></div>
    <div class="bifrost-ring" style="--ring-d:0.32s;border-color:#ffe89e;"></div>`, { baseMs: 1020, fastMs: 500, sfxFn: () => sfx.joustClash(), burstColor: '#ffcf54' });
}

async function playDragonLairTrigger() {
  await runCabinetEventFx(`
    <div class="dragon-fire-backdrop"></div>
    <svg class="lair-eye-wrap" viewBox="0 0 220 90">
      <polygon points="18,32 88,52 38,68" fill="#ffe866" stroke="#ff5e1c" stroke-width="3"/>
      <polygon points="202,32 132,52 182,68" fill="#ffe866" stroke="#ff5e1c" stroke-width="3"/>
      <ellipse cx="52" cy="49" rx="5" ry="13" fill="#180506"/>
      <ellipse cx="168" cy="49" rx="5" ry="13" fill="#180506"/>
    </svg>`, { baseMs: 1080, fastMs: 520, sfxFn: () => sfx.dragonRoar(), burstColor: '#ff642e' });
}

function easeOutGravityBounce(t) {
  if (t >= 1) return 1;
  if (t < 0.78) {
    const u = t / 0.78;
    return u * u;
  }
  const u = (t - 0.78) / 0.22;
  return 1 - Math.sin(u * Math.PI) * 0.055;
}

async function animateGreeceCascadeStep(stp, orbMap, wildMult, stake, streakMult, stepIdx, opts = {}) {
  const { label = 'ZEUS' } = opts;
  const { cols, rows } = eraMeta();
  const cellH = getCellHeight();
  const speedFactor = Math.min(2.6, Math.sqrt(getMotorMult()) * getActiveSpinSpeed());

  setAmbienceIntensity(true);

  // Ensure every Pearl on current grid has an orb prize badge
  if (hasP1()) {
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const key = `${c},${r}`;
        if (stp.grid[c][r] === 'PEARL' && !orbMap[key]) orbMap[key] = E.drawEraOrbPrize('greece', hasMastery());
      }
    }
  }

  // Collect every struck cell
  const struck = [];
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      if (stp.shatterMask[c][r]) struck.push({ col: c, row: r });
    }
  }

  // Phase 1: Render pre-shatter grid, strike every winning icon with jagged SVG lightning bolts
  renderStaticGrid(stp.grid, orbMap, wildMult, stake, {
    winCellMask: stp.shatterMask,
    anyWin: true,
    strikeMask: stp.shatterMask,
  });

  if (dom.fxOverlaySvg && dom.reelsViewport) {
    const vpW = dom.reelsViewport.clientWidth || 540;
    const vpH = dom.reelsViewport.clientHeight || (cellH * rows);
    dom.fxOverlaySvg.setAttribute('viewBox', `0 0 ${vpW} ${vpH}`);
    let svgHtml = '';
    for (const pt of struck) {
      const { cx, cy } = getCellCenterInViewport(pt.col, pt.row);
      const startX = cx + (Math.random() - 0.5) * 34;
      const segs = Math.max(4, Math.min(8, Math.round(cy / 42)));
      const { mainD, branchD } = buildLightningPath(startX, -6, cx, cy, segs);
      svgHtml += `<path class="lightning-bolt-outer" d="${mainD}"/>`;
      svgHtml += `<path class="lightning-bolt-core" d="${mainD}"/>`;
      if (branchD) {
        svgHtml += `<path class="lightning-bolt-outer" style="stroke-width:4;" d="${branchD}"/>`;
        svgHtml += `<path class="lightning-bolt-core" style="stroke-width:1.6;" d="${branchD}"/>`;
      }
      svgHtml += `<circle class="lightning-impact-ring" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="18"/>`;
      spawnElectricSparks(cx, cy, 4);
    }
    dom.fxOverlaySvg.innerHTML = svgHtml;
  }

  sfx.lightningStrike(stepIdx + 1);
  showCascadeMultPill(stp.cascadeMult, label);
  const stepDisplayWin = stp.stepWin * streakMult;
  spawnGridWinPopup(struck, `+${fmtNum(stepDisplayWin)} Dr · ${stp.cascadeMult.toFixed(1)}×`);
  dom.winTickerMsg.textContent = formatWaysCallout(stp.wins, streakMult, `CASCADE ×${stepIdx + 1} · ${stp.cascadeMult.toFixed(1)}× ${label}`);

  await sleep(Math.round(230 / speedFactor));

  // Phase 2: Vaporize struck icons so they visibly disappear leaving open gaps
  for (const pt of struck) {
    const cellEl = dom.reelTracks[pt.col]?.children[pt.row];
    if (cellEl) {
      cellEl.classList.remove('cascade-strike');
      cellEl.classList.add('cascade-vaporize');
    }
  }
  await sleep(Math.round(235 / speedFactor));
  clearFxOverlay();

  // Phase 3: Render post-gravity nextGrid and smoothly fall surviving + new symbols into place
  const nextOrbs = {};
  if (hasP1()) {
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        if (stp.nextGrid[c][r] === 'PEARL') {
          const srcRow = r - stp.dropRows[c][r];
          const prevKey = `${c},${srcRow}`;
          nextOrbs[`${c},${r}`] = (srcRow >= 0 && orbMap[prevKey]) ? orbMap[prevKey] : E.drawEraOrbPrize('greece', hasMastery());
        }
      }
    }
  }
  renderStaticGrid(stp.nextGrid, nextOrbs, wildMult, stake);

  // Position every dropping cell at its exact pre-fall offset
  const dropping = [];
  for (let c = 0; c < cols; c++) {
    const track = dom.reelTracks[c];
    for (let r = 0; r < rows; r++) {
      const dRows = stp.dropRows[c][r];
      if (dRows > 0 && track.children[r]) {
        const el = track.children[r];
        const startY = -dRows * cellH;
        el.style.transform = `translateY(${Math.round(startY)}px)`;
        dropping.push({ el, startY, delayMs: c * 22 });
      }
    }
  }

  if (dropping.length > 0) {
    void dom.reelsViewport.offsetHeight;
    const dropDur = Math.round(330 / speedFactor);
    const t0 = performance.now();
    await abortablePromise((resolve, _rej, isSettled) => {
      function frame(now) {
        if (isSettled()) return;
        let allDone = true;
        for (const item of dropping) {
          const elapsed = now - t0 - item.delayMs;
          if (elapsed <= 0) {
            allDone = false;
            continue;
          }
          const p = Math.min(1, elapsed / dropDur);
          const eased = easeOutGravityBounce(p);
          const curY = item.startY * (1 - eased);
          item.el.style.transform = p >= 1 ? '' : `translateY(${Math.round(curY)}px)`;
          if (p < 1) allDone = false;
        }
        if (allDone) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    sfx.cascadeLand();
  }

  showCascadeMultPill(stp.nextCascadeMult, label);
  await sleep(Math.round(95 / speedFactor));
  return nextOrbs;
}

async function animateNorseClusterStep(stp, orbMap, wildMult, stake, streakMult, stepIdx, opts = {}) {
  const { label = 'RUNES' } = opts;
  const { cols, rows } = eraMeta();
  const cellH = getCellHeight();
  const speedFactor = Math.min(2.6, Math.sqrt(getMotorMult()) * getActiveSpinSpeed());

  setAmbienceIntensity(true);

  if (hasP1()) {
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const key = `${c},${r}`;
        if (stp.grid[c][r] === 'BIFROST' && !orbMap[key]) orbMap[key] = E.drawEraOrbPrize('norse', hasMastery());
      }
    }
  }

  const struck = [];
  const leveledSpots = [];
  let peakSpot = 0;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      if (stp.shatterMask[c][r]) struck.push({ col: c, row: r });
      const beforeSp = (stp.beforeSpots && stp.beforeSpots[c] && stp.beforeSpots[c][r]) || 0;
      const sp = stp.afterSpots[c][r] || 0;
      if (sp > beforeSp && sp >= 2) leveledSpots.push({ col: c, row: r, val: sp });
      if (sp > peakSpot) peakSpot = sp;
    }
  }

  // Phase 1: Bifrost Rainbow Shimmer across winning 5+ clusters before they shatter
  renderStaticGrid(stp.grid, orbMap, wildMult, stake, {
    winCellMask: stp.shatterMask,
    anyWin: true,
    runeSpots: stp.beforeSpots,
  });
  for (const pt of struck) {
    const cellEl = dom.reelTracks[pt.col]?.children[pt.row];
    if (cellEl) cellEl.classList.add('norse-cluster-shimmer');
  }

  if (peakSpot >= 2) showCascadeMultPill(peakSpot, label);
  const stepDisplayWin = stp.stepWin * streakMult;
  spawnGridWinPopup(struck, `+${fmtNum(stepDisplayWin)} Rn${peakSpot >= 2 ? ` · ${peakSpot}× RUNE` : ''}`);
  const symMeta = eraCfg().symMeta;
  const topW = [...stp.wins].sort((a, b) => b.payout - a.payout).slice(0, 2);
  const msg = topW.map((w) => `${w.count}× ${(symMeta[w.sym] || w.sym).toUpperCase()}${w.spotMult > 1 ? ` (${w.spotMult}× RUNES)` : ''}`).join('  ·  ');
  dom.winTickerMsg.textContent = `${msg}  [CLUSTER ×${stepIdx + 1}${streakMult > 1.001 ? ` + Streak ${streakMult.toFixed(2)}×` : ''}]`;

  await sleep(Math.round(165 / speedFactor));

  // Phase 2: Icy Frost Fracture & Shatter
  if (dom.fxOverlaySvg && dom.reelsViewport) {
    const vpW = dom.reelsViewport.clientWidth || 540;
    const vpH = dom.reelsViewport.clientHeight || (cellH * rows);
    dom.fxOverlaySvg.setAttribute('viewBox', `0 0 ${vpW} ${vpH}`);
    let svgHtml = '';
    for (const pt of struck) {
      const { cx, cy } = getCellCenterInViewport(pt.col, pt.row);
      const rad = Math.min(26, Math.round(cellH * 0.38));
      svgHtml += `<path class="frost-crack-line" d="M ${(cx - rad).toFixed(1)} ${(cy - rad * 0.5).toFixed(1)} L ${cx.toFixed(1)} ${cy.toFixed(1)} L ${(cx + rad).toFixed(1)} ${(cy + rad * 0.4).toFixed(1)} M ${(cx + rad * 0.45).toFixed(1)} ${(cy - rad).toFixed(1)} L ${cx.toFixed(1)} ${cy.toFixed(1)} L ${(cx - rad * 0.45).toFixed(1)} ${(cy + rad).toFixed(1)}"/>`;
      svgHtml += `<circle class="rune-frost-ring" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="15"/>`;
      spawnElectricSparks(cx, cy, 3);
    }
    dom.fxOverlaySvg.innerHTML = svgHtml;
  }

  sfx.frostBurst();
  for (const pt of struck) {
    const cellEl = dom.reelTracks[pt.col]?.children[pt.row];
    if (cellEl) {
      cellEl.classList.remove('norse-cluster-shimmer');
      cellEl.classList.add('norse-ice-shatter');
    }
  }
  await sleep(Math.round(230 / speedFactor));
  clearFxOverlay();

  // Phase 3: Smooth Gravity Cascade Fall
  const nextOrbs = {};
  if (hasP1()) {
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        if (stp.nextGrid[c][r] === 'BIFROST') {
          const srcRow = r - stp.dropRows[c][r];
          const prevKey = `${c},${srcRow}`;
          nextOrbs[`${c},${r}`] = (srcRow >= 0 && orbMap[prevKey]) ? orbMap[prevKey] : E.drawEraOrbPrize('norse', hasMastery());
        }
      }
    }
  }
  renderStaticGrid(stp.nextGrid, nextOrbs, wildMult, stake, { runeSpots: stp.afterSpots });

  const dropping = [];
  for (let c = 0; c < cols; c++) {
    const track = dom.reelTracks[c];
    for (let r = 0; r < rows; r++) {
      const dRows = stp.dropRows[c][r];
      if (dRows > 0 && track.children[r]) {
        const el = track.children[r];
        const startY = -dRows * cellH;
        el.style.transform = `translateY(${Math.round(startY)}px)`;
        dropping.push({ el, startY, delayMs: c * 20 });
      }
    }
  }

  if (dropping.length > 0) {
    void dom.reelsViewport.offsetHeight;
    const dropDur = Math.round(310 / speedFactor);
    const t0 = performance.now();
    await abortablePromise((resolve, _rej, isSettled) => {
      function frame(now) {
        if (isSettled()) return;
        let allDone = true;
        for (const item of dropping) {
          const elapsed = now - t0 - item.delayMs;
          if (elapsed <= 0) { allDone = false; continue; }
          const p = Math.min(1, elapsed / dropDur);
          const eased = easeOutGravityBounce(p);
          const curY = item.startY * (1 - eased);
          item.el.style.transform = p >= 1 ? '' : `translateY(${Math.round(curY)}px)`;
          if (p < 1) allDone = false;
        }
        if (allDone) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    sfx.cascadeLand();
  }

  // Phase 4: Glowing Frost Burst on every Rune Multiplier Spot that just leveled up!
  if (leveledSpots.length > 0) {
    if (dom.fxOverlaySvg && dom.reelsViewport) {
      const vpW = dom.reelsViewport.clientWidth || 540;
      const vpH = dom.reelsViewport.clientHeight || (cellH * rows);
      dom.fxOverlaySvg.setAttribute('viewBox', `0 0 ${vpW} ${vpH}`);
      let spotSvg = '';
      for (const ls of leveledSpots) {
        const { cx, cy } = getCellCenterInViewport(ls.col, ls.row);
        spotSvg += `<circle class="rune-frost-ring" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="19"/>`;
        const cellEl = dom.reelTracks[ls.col]?.children[ls.row];
        if (cellEl) cellEl.classList.add('rune-levelup-burst');
      }
      dom.fxOverlaySvg.innerHTML = spotSvg;
    }
    await sleep(Math.round(160 / speedFactor));
    clearFxOverlay();
  } else {
    await sleep(Math.round(85 / speedFactor));
  }
  return nextOrbs;
}

async function animateRomeDuelReveal(duelMults, grid, orbPrizes, wildMult, stake, opts = {}) {
  const { stickyMap = null, winCellMask = null, anyWin = false, clashKeys = null, upgradedSet = null, popupLabel = null } = opts;
  const keys = clashKeys ? Array.from(clashKeys) : Object.keys(duelMults || {});
  if (!keys.length) return;

  const { rows } = eraMeta();
  const cellH = getCellHeight();
  setAmbienceIntensity(true);

  const pts = [];
  let maxMult = 0;
  for (const k of keys) {
    const [c, r] = k.split(',').map(Number);
    pts.push({ col: c, row: r, key: k, isUpgrade: Boolean(upgradedSet && upgradedSet.has(k)) });
    const m = (duelMults && duelMults[k]) || (stickyMap && stickyMap[k]?.mult) || 0;
    if (m > maxMult) maxMult = m;
  }

  if (dom.fxOverlaySvg && dom.reelsViewport) {
    const vpW = dom.reelsViewport.clientWidth || 540;
    const vpH = dom.reelsViewport.clientHeight || (cellH * rows);
    const vr = dom.reelsViewport.getBoundingClientRect();
    dom.fxOverlaySvg.setAttribute('viewBox', `0 0 ${vpW} ${vpH}`);
    let svgHtml = '';
    for (const pt of pts) {
      const { cx, cy } = getCellCenterInViewport(pt.col, pt.row);
      const s = 30;
      svgHtml += `<path class="duel-blade" d="M ${(cx - s).toFixed(1)} ${(cy - s).toFixed(1)} L ${(cx + s).toFixed(1)} ${(cy + s).toFixed(1)}"/>`;
      svgHtml += `<path class="duel-blade" style="animation-delay:0.04s;" d="M ${(cx + s).toFixed(1)} ${(cy - s).toFixed(1)} L ${(cx - s).toFixed(1)} ${(cy + s).toFixed(1)}"/>`;
      svgHtml += `<polygon class="duel-clash-flash" points="${cx},${cy - 14} ${cx + 4},${cy - 4} ${cx + 14},${cy} ${cx + 4},${cy + 4} ${cx},${cy + 14} ${cx - 4},${cy + 4} ${cx - 14},${cy} ${cx - 4},${cy - 4}"/>`;
      if (pt.isUpgrade) {
        svgHtml += `<circle class="duel-shield-ring" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="22"/>`;
      }
      spawnParticleBurst(vr.left + cx, vr.top + cy, pt.isUpgrade ? '#ff822e' : '#ffd86b', pt.isUpgrade ? 12 : 7);
    }
    dom.fxOverlaySvg.innerHTML = svgHtml;
  }

  const duelSpeed = Math.min(2.4, Math.sqrt(getMotorMult()) * getActiveSpinSpeed());
  sfx.duelClash();
  if (maxMult >= 5 || (upgradedSet && upgradedSet.size > 0)) triggerCabinetShake();
  await sleep(Math.round(215 / duelSpeed));

  renderStaticGrid(grid, orbPrizes, wildMult, stake, {
    winCellMask, anyWin, duelMults, stickyMap,
    revealDuelSet: new Set(keys),
  });

  if (upgradedSet && upgradedSet.size > 0) {
    for (const pt of pts) {
      if (pt.isUpgrade) {
        const cellEl = dom.reelTracks[pt.col]?.children[pt.row];
        if (cellEl) cellEl.classList.add('sticky-shield-bash');
      }
    }
  }

  spawnGridWinPopup(pts, popupLabel || `GLADIATOR DUEL ${maxMult}×!`, 'rome-duel-pop');
  await sleep(Math.round(275 / duelSpeed));
  clearFxOverlay();
}

async function animateCamelotReveal(ev, rawGrid, orbPrizes, wildMult, stake, opts = {}) {
  const { stickyFrames = null } = opts;
  const speed = Math.min(2.2, Math.sqrt(getMotorMult()) * getActiveSpinSpeed());
  const hasMystery = ev.mysteryCoords && ev.mysteryCoords.length > 0;
  const expCols = Object.keys(ev.expandedReels || {}).map(Number).sort((a, b) => a - b);
  const hasExpand = expCols.length > 0;

  // Build per-cell multiplier badge map for Expanded Excalibur Reels
  const excalMults = {};
  const excalRevealKeys = new Set();
  for (const c of expCols) {
    const m = ev.expandedReels[c].mult;
    for (let r = 0; r < 4; r++) {
      if (ev.resolvedGrid[c][r] === 'W_C' || ev.resolvedGrid[c][r] === 'GW_C') {
        excalMults[`${c},${r}`] = m;
        excalRevealKeys.add(`${c},${r}`);
      }
    }
  }

  // Working display grid starts from the raw landed grid (showing closed Mystery Shields & unexpanded wilds)
  const dispGrid = rawGrid.map((col) => [...col]);
  if (stickyFrames && stickyFrames.size > 0) {
    for (const k of stickyFrames) {
      const [cc, rr] = k.split(',').map(Number);
      if (!E.isCamelotScatter(dispGrid[cc][rr]) && dispGrid[cc][rr] !== 'SOVEREIGN' && !E.isCamelotWild(dispGrid[cc][rr])) {
        dispGrid[cc][rr] = 'MYSTERY';
      }
    }
  }

  // 1. Slowed Dramatic 3D Knight Mystery Shield Card-Flip Wave (~0.75s at 1×)
  if (hasMystery) {
    renderStaticGrid(dispGrid, orbPrizes, wildMult, stake, { mysteryFrameSet: stickyFrames });
    for (const pt of ev.mysteryCoords) {
      const el = dom.reelTracks[pt.col]?.children?.[pt.row];
      if (el) el.classList.add('mystery-shield-charge');
    }
    sfx.vesselShimmer();
    await sleep(Math.round(230 / speed));

    // Group Mystery coords by column for a smooth left-to-right 3D flip wave
    const byCol = new Map();
    for (const pt of ev.mysteryCoords) {
      if (!byCol.has(pt.col)) byCol.set(pt.col, []);
      byCol.get(pt.col).push(pt);
    }
    const colsOrdered = Array.from(byCol.keys()).sort((a, b) => a - b);
    const flipHalfMs = Math.max(90, Math.round(165 / speed));
    const flipInMs = Math.max(120, Math.round(240 / speed));
    const colStaggerMs = Math.max(45, Math.round(85 / speed));
    const vr = dom.reelsViewport.getBoundingClientRect();

    const colPromises = colsOrdered.map((colIdx, waveIdx) => (async () => {
      if (waveIdx > 0) await sleep(waveIdx * colStaggerMs);
      const pts = byCol.get(colIdx);
      for (const pt of pts) {
        const el = dom.reelTracks[pt.col]?.children?.[pt.row];
        if (el) {
          el.style.setProperty('--flip-half', `${(flipHalfMs / 1000).toFixed(2)}s`);
          el.classList.remove('mystery-shield-charge');
          el.classList.add('mystery-flip-out');
        }
      }
      await sleep(flipHalfMs);
      sfx.mysteryFlip();
      for (const pt of pts) {
        const revSym = ev.resolvedGrid[pt.col][pt.row];
        dispGrid[pt.col][pt.row] = revSym;
        const el = dom.reelTracks[pt.col]?.children?.[pt.row];
        if (el) {
          const inner = el.querySelector('.sym-cell-inner');
          if (inner) inner.innerHTML = getSymbolSVG(revSym, wildMult, null);
          el.setAttribute('data-sym', revSym);
          el.style.setProperty('--flip-in', `${(flipInMs / 1000).toFixed(2)}s`);
          el.classList.remove('mystery-flip-out');
          el.classList.add('mystery-flip-in');
        }
        const { cx, cy } = getCellCenterInViewport(pt.col, pt.row);
        spawnParticleBurst(vr.left + cx, vr.top + cy, '#ffe484', 9);
      }
      await sleep(flipInMs);
    })());

    await Promise.all(colPromises);
    const revName = (E.CAMELOT_SYM_META[ev.mysteryRevealSym] || ev.mysteryRevealSym || '').toUpperCase();
    spawnGridWinPopup(ev.mysteryCoords, `MYSTERY → ${revName}!`);
    await sleep(Math.round(140 / speed));
  }

  // 2. Slowed Excalibur Plunging Sword & Outward Full-Reel Wild Expansion (~0.80s at 1×)
  if (hasExpand) {
    if (!hasMystery) renderStaticGrid(dispGrid, orbPrizes, wildMult, stake, { mysteryFrameSet: stickyFrames });
    const exDurMs = Math.max(360, Math.round(800 / speed));
    const exDurSec = (exDurMs / 1000).toFixed(2);
    const vr = dom.reelsViewport.getBoundingClientRect();
    const overlays = [];

    for (const c of expCols) {
      const colEl = dom.reelCols[c];
      const leftPx = colEl ? colEl.offsetLeft : (c * (dom.reelsViewport.clientWidth / 5));
      const widthPx = colEl ? colEl.offsetWidth : (dom.reelsViewport.clientWidth / 5);
      const info = ev.expandedReels[c];
      const wrap = document.createElement('div');
      wrap.className = 'excalibur-plunge-wrap';
      wrap.style.left = `${leftPx}px`;
      wrap.style.width = `${widthPx}px`;
      wrap.style.setProperty('--ex-dur', `${exDurSec}s`);
      wrap.innerHTML = `
        <div class="excalibur-beam-pillar"></div>
        <svg class="excalibur-plunge-sword" viewBox="0 0 100 240" preserveAspectRatio="xMidYMid meet">
          <polygon points="50,8 62,34 58,162 42,162 38,34" fill="#f0f9ff" stroke="#ffe484" stroke-width="3"/>
          <line x1="50" y1="18" x2="50" y2="158" stroke="#ffffff" stroke-width="3.5"/>
          <rect x="16" y="156" width="68" height="14" rx="5" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.2"/>
          <rect x="43" y="170" width="14" height="40" rx="4" fill="#8f181d" stroke="#ffe484" stroke-width="2"/>
          <circle cx="50" cy="218" r="11" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.2"/>
        </svg>
        <div class="excalibur-mult-crest">${info.isGolden ? 'KING' : 'EXCALIBUR'} ${info.mult}×</div>`;
      dom.reelsViewport.appendChild(wrap);
      overlays.push(wrap);
    }

    sfx.excaliburRing();
    triggerCabinetShake();

    // Ripple cell transformations outward from each reel's landed wild row
    const stepMs = Math.max(45, Math.round(85 / speed));
    await sleep(Math.round(140 / speed));
    for (let dist = 0; dist <= 3; dist++) {
      let changed = false;
      for (const c of expCols) {
        const info = ev.expandedReels[c];
        const origin = info.originRow ?? 1;
        const rowsAtDist = dist === 0 ? [origin] : [origin - dist, origin + dist];
        for (const r of rowsAtDist) {
          if (r < 0 || r >= 4) continue;
          const targetSym = ev.resolvedGrid[c][r];
          if (targetSym !== 'W_C' && targetSym !== 'GW_C') continue;
          changed = true;
          dispGrid[c][r] = targetSym;
          const el = dom.reelTracks[c]?.children?.[r];
          if (el) {
            const inner = el.querySelector('.sym-cell-inner');
            if (inner) {
              inner.innerHTML = `${getSymbolSVG(targetSym, wildMult, info.mult)}<span class="duel-mult-badge duel-pop-reveal">${info.mult}×</span>`;
            }
            el.setAttribute('data-sym', targetSym);
            el.classList.add('excalibur-cell-ignite');
          }
          const { cx, cy } = getCellCenterInViewport(c, r);
          spawnParticleBurst(vr.left + cx, vr.top + cy, '#ffe89e', 8);
        }
      }
      if (changed && dist < 3) await sleep(stepMs);
    }

    await sleep(Math.max(180, exDurMs - Math.round(140 / speed) - stepMs * 3));
    overlays.forEach((o) => o.remove());
  }

  renderStaticGrid(ev.resolvedGrid, orbPrizes, wildMult, stake, {
    winCellMask: ev.winCellMask,
    anyWin: ev.wins.length > 0,
    duelMults: excalMults,
    revealDuelSet: excalRevealKeys,
    mysteryFrameSet: stickyFrames,
  });
}

/* ----- Interactive Hover / Tap Symbol Paytable Popover ----- */
let pinnedPopoverCell = null;
function getPinnedPopoverCell() {
  return pinnedPopoverCell;
}
function setPinnedPopoverCell(cell) {
  pinnedPopoverCell = cell;
}

function getSymbolPopoverMeta(sym) {
  const id = eraId();
  const cfg = eraCfg();
  const h = eraHelpers();
  const name = cfg.symMeta[sym] || sym;
  if (sym === 'BLANK') {
    return { name, tag: 'VOLATILITY SPACER', note: 'Non-paying stone block added in High & Extreme Volatility to concentrate RTP into big hits and Bonuses.' };
  }
  if (sym === 'MYSTERY') {
    return { name, tag: 'MYSTERY SHIELD', note: 'All Knight Mystery Shields flip together into the SAME high-value symbol — or an Excalibur Expanding Wild! Sticks as Golden Frames in Siege FS.' };
  }
  if (sym === 'GEAR_MULT') {
    return { name, tag: 'GEAR MULTIPLIER', note: 'Rolls a 2×–50× Brass Gear Multiplier! All Gears on screen sum together to multiply winning Pay-Anywhere tumbles — and add permanently to the Total Factory Multiplier in Steamworks FS!' };
  }
  if (sym === 'SPLIT_BOOST') {
    return { name, tag: 'SPLIT-BOOSTER', note: 'Splits into 2× or 3× stacked matching symbols, dynamically expanding Ways up to 16,807+! Locks onto the entire reel during Apollo Orbital Free Spins!' };
  }
  if (sym === cfg.gWildSym) {
    const note = id === 'rome'
      ? `Mastery Golden Gladiator Wild! Always clashes in a Duel for 4×–10× boosted multipliers and substitutes for all regular symbols.`
      : id === 'camelot'
        ? `Mastery Golden Excalibur! Expands to cover the ENTIRE reel with 2× boosted multipliers!`
        : id === 'industrial'
          ? `Mastery Golden Turbine Wild! Counts as 2 matching symbols on every Pay-Anywhere win!`
          : id === 'wwii'
            ? `Mastery Supreme Allied Wild! Substitutes for all regular symbols with ${(h.wildMult * 2).toFixed(0)}× Wild power & stacks with Radar Lock-On!`
            : id === 'apollo'
              ? `Mastery Golden Apollo Wild! Substitutes for all regular symbols with ${(h.wildMult * 2).toFixed(0)}× power & climbs the Mission Multiplier in Orbital FS!`
              : id === 'modern'
                ? `Mastery Golden Quantum Stepper Wild! Multiplies with other Wilds up to 250× per laser payline!`
                : `Mastery 4th-Tier Golden Wild! Substitutes for all regular symbols with ${(h.wildMult * 2).toFixed(0)}× boosted Wild Multiplier.`;
    return { name, tag: 'GOLDEN WILD · MASTERY', note };
  }
  if (sym === cfg.wildSym) {
    const note = id === 'rome'
      ? `Gladiator Duel Wild (Reels 2–5): Clashes with crossed swords to reveal a 2×–10× Duel Multiplier on every spin!`
      : id === 'greece'
        ? `Substitutes for all regular symbols with ${h.wildMult}× Wild Multiplier and shatters during Lightning Cascades.`
        : id === 'norse'
          ? `Valkyrie Rune Wild: Bridges adjacent orthogonal clusters on the 6×5 Valhalla board with ${h.wildMult}× Wild power!`
          : id === 'camelot'
            ? `Excalibur Expanding Wild (Reels 2–4): Expands full-reel with a 2×–5×+ Multiplier Beam! Grows +1× each landing in Siege FS!`
            : id === 'industrial'
              ? `Steam Piston Wild: Substitutes for every 5+ symbol group on the 6×5 Pay-Anywhere board to complete 8+/10+/12+ tumbles!`
              : id === 'wwii'
                ? `Airborne Paratrooper Wild (Reels 2–4): Drops from C-47 transports with ${h.wildMult}× power and multiplies with Radar Lock-On crosshairs!`
                : id === 'apollo'
                  ? `Orbital Laser Wild (Reels 2–4): Beamed down by Satellite Sweeps carrying 2×–6×+ Multipliers, climbing the never-resetting Mission Mult in Orbital FS!`
                  : id === 'modern'
                    ? `Multiplicative Stepper Wild (2×/3×/5×) on all 3 reels! Multiplies together on the same laser payline up to 125× (250× Golden) with Auto-Nudge!`
                    : `Substitutes for all regular symbols on Reels 2–4 with ${h.wildMult}× Wild Multiplier.`;
    return { name, tag: 'WILD SYMBOL', note };
  }
  if (sym === cfg.orbSym) {
    const bonusName = id === 'greece' ? 'Poseidon Pearl Collector' : id === 'rome' ? 'Caesar Triumph Hold & Win' : id === 'norse' ? 'Valhalla Hoard Hold & Spin' : id === 'camelot' ? 'Dragon’s Hoard Hold & Spin' : id === 'industrial' ? 'Iron Foundry Hold & Spin' : id === 'wwii' ? 'Battleship Strike Hold & Spin' : id === 'apollo' ? 'Lunar Landing Hold & Spin' : id === 'modern' ? 'Dual-Layer Data Vault (3×3)' : 'Sun Vault Hold & Win';
    return { name, tag: 'HOLD & WIN ORB', note: id === 'modern' ? `Carries cash prizes, Jackpots & Silicon Specials. Land 3+ to trigger ${bonusName}! Fill Layer 1 (9/9) for ×1.5 & unlock Layer 2 (2× values)!` : `Carries instant cash prizes, Progressive Jackpots, or special Collector/Doubler/+1 Life Modifier Orbs. Land 6+ to trigger ${bonusName}!` };
  }
  if (cfg.isScatter(sym)) {
    if (id === 'egypt') {
      const fKey = M.SC_TO_KEY[sym];
      const info = FEATURE_INFO[fKey];
      const desc = fKey === 'B' ? `Sapphire Free Spins (${h.blueMult.toFixed(1)}× all ways)`
        : fKey === 'G' ? `Emerald Free Spins (+${h.greenSpins} extra spins)`
        : `Ruby Free Spins (+${h.redStrikes} guaranteed Wild strikes/spin)`;
      return { name: info ? info.name : name, tag: 'BONUS SCATTER', note: `3+ Scatters guarantee Free Spins (or random single-relic Vessel Pop!). Unlocks ${desc}.` };
    }
    if (sym === 'BOLT') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Olympus Bolts (or random Vessel Pop) trigger ${h.baseFsSpins} Mount Olympus Free Spins with a NEVER-resetting Zeus Cascade Multiplier!` };
    if (sym === 'ORACLE') return { name, tag: 'WHEEL SCATTER', note: 'Triggers the Oracle of Delphi Wheel of Fate for Jackpots, Drachma bursts, or Super 3× Olympus Free Spins!' };
    if (sym === 'LABYRINTH') return { name, tag: 'PICK BONUS SCATTER', note: 'Triggers the Minotaur Labyrinth Pick Bonus — open marble doors for escalating Drachma prizes!' };
    if (sym === 'ARENA') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Colosseum Shields (or random Pop) trigger ${h.baseFsSpins} Colosseum Battle Free Spins with STICKY upgrading Gladiator Wilds!` };
    if (sym === 'RACE') return { name, tag: 'RACE SCATTER', note: 'Triggers the Circus Maximus Chariot Jackpot Race — first chariot to 6 laps wins its Progressive Jackpot!' };
    if (sym === 'RAGNAROK') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Ragnarok Horns (or random Pop) trigger ${h.baseFsSpins} Ragnarok Free Spins where glowing Rune Multiplier Spots (up to ${h.maxRuneSpot || 32}×) NEVER reset!` };
    if (sym === 'YGGDRASIL') return { name, tag: 'WHEEL SCATTER', note: 'Triggers the Yggdrasil Nine Realms Wheel for Jackpots, Runic Gold bursts, or Super Ragnarok Free Spins!' };
    if (sym === 'SIEGE') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Siege Banners (or random Pop) trigger ${h.baseFsSpins} Siege of Camelot Free Spins with Sticky Mystery Frames & growing Excalibur Wild Reels!` };
    if (sym === 'JOUST') return { name, tag: 'TOURNAMENT SCATTER', note: 'Triggers the Grand Royal Jousting Tournament — charge through 3 Knight clashes with a 2×–5× Ring for Jackpots or Super Siege FS!' };
    if (sym === 'LAIR') return { name, tag: 'BOSS BONUS SCATTER', note: 'Triggers the Dragon’s Lair Boss Encounter — strike the Red Dragon for Boss Multipliers + a guaranteed Minor/Major/Grand Jackpot Chest!' };
    if (sym === 'BOILER') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Steamworks Boilers (or random Pop) trigger ${h.baseFsSpins} Grand Steamworks Free Spins where Brass Gear Multipliers add to a NEVER-resetting Factory Multiplier!` };
    if (sym === 'RAIL') return { name, tag: 'RAIL RACE SCATTER', note: 'Triggers the Transcontinental Rail Race — 4 Steam Locomotives race across the brass track + 2×–5× Pressure Ring for Jackpots or Super Steamworks FS!' };
    if (sym === 'SAFE') return { name, tag: 'VAULT HEIST SCATTER', note: 'Triggers the Tycoon Vault Heist — crack 3 brass vault dials for escalating Bullion payouts + a guaranteed Jackpot Chest!' };
    if (sym === 'BLITZ_FS') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Airborne Wings (or random Pop) trigger ${h.baseFsSpins} Airborne Assault Free Spins with persistent Radar Crosshairs upgrading 2×→4×→8×→16×!` };
    if (sym === 'CONVOY') return { name, tag: 'CONVOY SCATTER', note: 'Triggers the Atlantic Convoy Escort — navigate 3 naval sonar waves + 2×–5× Command Ring for Fleet Jackpots or Super Airborne FS!' };
    if (sym === 'CIPHER') return { name, tag: 'CODEBREAKER SCATTER', note: 'Triggers the Enigma Codebreaker — decrypt 3 Enigma Rotors for Ultra Intel payouts + a guaranteed Supreme Command Jackpot Chest!' };
    if (sym === 'ORBIT_FS') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Apollo Orbital Scatters (or random Pop) trigger ${h.baseFsSpins} Apollo Orbital Free Spins with persistent Locked Split Reels (up to 16,807+ Ways) & a never-resetting Mission Multiplier!` };
    if (sym === 'ROCKET_STG') return { name, tag: 'ASCENT SCATTER', note: 'Triggers the 3-Stage Rocket Ascent — ride Liftoff → Stratosphere → Lunar Orbit with a 2×–5× Thrust Ring for Jackpots or Super Orbital FS!' };
    if (sym === 'EAGLE_PAD') return { name, tag: 'DESCENT SCATTER', note: 'Triggers Eagle Lunar Descent — execute 3 interactive landing burns (Retro-Burn / Hover / Touchdown) for escalating Lunar Credits + a guaranteed Jackpot!' };
    if (sym === 'NEON_FS') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Overclock Chips (or random Pop) trigger ${h.baseFsSpins} Silicon Overclock Free Spins with a locked climbing Center Wild (2×→10×) & 100% Auto-Nudge!` };
    if (sym === 'ELEV_SC') return { name, tag: 'PENTHOUSE SCATTER', note: 'Triggers Vegas Penthouse Elevator — ride 3 floors (Express Lift vs. VIP Suite) with a 2×–5× Executive Ring for Jackpots or Super Overclock FS!' };
    if (sym === 'IPO_SC') return { name, tag: 'IPO BELL SCATTER', note: 'Triggers Global IPO Bell — run 3 interactive valuation auction rounds & ring the brass bell for a guaranteed IPO Jackpot Chest!' };
    return { name, tag: 'BONUS SCATTER', note: 'Triggers a signature Era Bonus round when 3+ land or on a lucky Vessel Pop.' };
  }
  const idx = cfg.regSyms.indexOf(sym);
  const tag = idx === 0 ? 'TOP PREMIUM' : idx > 0 && idx <= 3 ? 'HIGH PREMIUM' : 'STANDARD SYMBOL';
  const note = id === 'greece'
    ? `Pays left-to-right across 4,096 Ways. Winning icons are struck by lightning & trigger +${h.cascadeStep.toFixed(2)}× cascades!`
    : id === 'rome'
      ? 'Pays left-to-right across 1,024 Ways. Boosted massively when paired with Gladiator Duel Wilds!'
      : id === 'norse'
        ? `6×5 Cluster-Pays! Connect 5+ matching symbols orthogonally to shatter & charge Rune Multiplier Spots (2× → ${h.maxRuneSpot || 32}×)!`
        : id === 'camelot'
          ? 'Pays left-to-right across 1,024 Ways! Pair with Excalibur Expanding Wild Reels & Knight Mystery Shields!'
          : id === 'industrial'
            ? '6×5 Pay-Anywhere! Land 8+ matching symbols anywhere on screen to trigger Steam Tumbles & sum all Brass Gear Multipliers (2×–50×)!'
            : id === 'wwii'
              ? '5×4 Tactical 1,024 Ways! Boosted by Sweeping Radar Lock-On crosshairs (2×–16×) & Airborne Paratrooper Wild Drops!'
              : id === 'apollo'
                ? '5×4 Split-Booster Ways! Orbital Split-Boosters multiply ways dynamically up to 16,807+ alongside 2×–6× Satellite Laser Wilds!'
                : id === 'modern'
                  ? 'Classic 3×3 with 5 Laser Paylines & Any High / Any Low mixed pays! Pair with Auto-Nudge & multiplicative Stepper Wilds (2×/3×/5×)!'
                  : 'Pays left-to-right across 243 Ways (scaled by your live Stake, Sanctum & Hot Streak).';
  return { name, tag, note };
}

function showSymbolPopover(sym, anchorEl) {
  if (!dom.symPopover || !sym || runtime.phase !== 'IDLE') return;
  if (dom.cabinetOverlay.classList.contains('active')) return;
  const cfg = eraCfg();
  const meta = eraMeta();
  const h = eraHelpers();
  const stake = getEffectiveStake();
  const spec = getSymbolPopoverMeta(sym);
  const pays = cfg.paytable ? cfg.paytable[sym] : null;
  const isNorse = eraId() === 'norse';
  const isInd = eraId() === 'industrial';
  const isModern = eraId() === 'modern';

  let rowsHtml = '';
  if (pays) {
    const counts = Object.keys(pays).map(Number).sort((a, b) => b - a);
    rowsHtml = `<div class="sym-pop-rows">${counts.map((cnt) => {
      const boost = isNorse
        ? (cnt >= 9 ? h.fiveKindBoost : cnt >= 7 ? h.fourKindBoost : h.lowKindBoost)
        : isInd
          ? (cnt >= 12 ? h.fiveKindBoost : cnt >= 10 ? h.fourKindBoost : h.lowKindBoost)
          : (cnt >= 5 ? h.fiveKindBoost : cnt === 4 ? h.fourKindBoost : h.lowKindBoost);
      const mult = isModern
        ? pays[cnt] * h.baseEraMult * h.payMult
        : (pays[cnt] / M.BASE_COST) * h.baseEraMult * h.payMult * boost;
      const amt = mult * stake;
      const lbl = isNorse ? `${cnt}+ cluster` : isInd ? `${cnt}+ anywhere` : isModern ? `${cnt}× payline` : `${cnt}× of a kind`;
      return `<div class="sym-pop-row"><span>${lbl}</span><strong>${fmtNum(amt)} ${meta.currencyShort} (${mult.toFixed(2)}×)</strong></div>`;
    }).join('')}</div>`;
  }

  dom.symPopover.innerHTML = `
    <div class="sym-pop-head">
      <div class="sym-pop-icon">${getSymbolSVG(sym, h.wildMult)}</div>
      <div>
        <div class="sym-pop-name">${spec.name}</div>
        <div class="sym-pop-tag">${spec.tag}</div>
      </div>
    </div>
    ${rowsHtml}
    <div class="sym-pop-note">${spec.note}</div>`;

  dom.symPopover.classList.add('open');
  dom.symPopover.setAttribute('aria-hidden', 'false');

  const rect = anchorEl.getBoundingClientRect();
  const popW = dom.symPopover.offsetWidth || 228;
  const popH = dom.symPopover.offsetHeight || 150;
  let left = rect.right + 10;
  if (left + popW > window.innerWidth - 12) left = rect.left - popW - 10;
  left = Math.max(12, Math.min(window.innerWidth - popW - 12, left));
  let top = rect.top + (rect.height - popH) * 0.5;
  top = Math.max(12, Math.min(window.innerHeight - popH - 12, top));
  dom.symPopover.style.left = `${left.toFixed(1)}px`;
  dom.symPopover.style.top = `${top.toFixed(1)}px`;
}

function hideSymbolPopover() {
  pinnedPopoverCell = null;
  if (!dom.symPopover) return;
  dom.symPopover.classList.remove('open');
  dom.symPopover.setAttribute('aria-hidden', 'true');
}

function clearSuspenseVisuals() {
  dom.cabinetOuter.classList.remove('tension-scatter', 'tension-orb', 'tension-dual', 'tension-sun');
  dom.suspenseBanner.className = 'suspense-banner';
  dom.suspenseBanner.textContent = '';
  for (let c = 0; c < 6; c++) {
    dom.reelCols[c].classList.remove('reel-dimmed', 'suspense-active', 'suspense-scatter', 'suspense-orb', 'suspense-dual', 'suspense-sun');
    dom.suspBadges[c].textContent = '';
  }
}

function easeOutReelBounce(t) {
  if (t >= 1) return 1;
  if (t < 0.86) { const u = t / 0.86; return (1 - Math.pow(1 - u, 3)) * 1.007; }
  const u = (t - 0.86) / 0.14;
  return 1.007 - 0.007 * (1 - Math.pow(1 - u, 2));
}
function easeOutSuspense(t) {
  if (t < 0.55) return (t / 0.55) * 0.74;
  const u = (t - 0.55) / 0.45;
  return 0.74 + 0.26 * (1 - Math.pow(1 - u, 3.6));
}

async function animateReelsToTarget(strips, stops, grid, orbPrizes, wildMult, stake, opts = {}) {
  const { rubySet = null, surgeSet = null, duelMults = null, stickyMap = null, runeSpots = null, lockedSplits = null } = opts;
  clearSuspenseVisuals();

  const cfg = eraCfg();
  const { cols, rows } = eraMeta();
  const cellH = getCellHeight();
  const motorSpeed = getMotorMult() * getActiveSpinSpeed();
  const orbSym = cfg.orbSym, topSym = cfg.topSym;
  const isSc = cfg.isScatter, isW = cfg.isWild;

  const suspInfo = new Array(cols).fill(null);
  let orbSoFar = 0, scSoFar = 0, topChain = 0, suspStage = 0;
  for (let c = 0; c < cols; c++) {
    const orbNeed = hasP1() && (cols === 3 ? (orbSoFar >= 2 && orbSoFar < 3) : (orbSoFar < 6 && (orbSoFar >= 4 || (c === 2 && orbSoFar >= 3))));
    const scNeed = hasP2() && scSoFar === 2;
    const topTease = cols === 3 ? (c === 2 && topChain === 2) : (c >= 3 && topChain === c);

    if (c > 0 && (orbNeed || scNeed || topTease)) {
      suspStage++;
      const kind = (orbNeed && scNeed) ? 'dual' : orbNeed ? 'orb' : scNeed ? 'scatter' : 'sun';
      suspInfo[c] = { stage: suspStage, kind };
    }

    let hasTopOrW = false;
    for (let r = 0; r < grid[c].length; r++) {
      const s = grid[c][r];
      if (s === orbSym) orbSoFar++;
      else if (isSc(s)) scSoFar++;
      if (s === topSym || isW(s)) hasTopOrW = true;
    }
    if (hasTopOrW && topChain === c) topChain++;
  }

  const extraRows = [7, 10, 13, 16, 19, 22];
  const tracksMeta = [];

  for (let c = 0; c < cols; c++) {
    const isSusp = Boolean(suspInfo[c]);
    const fillerCount = extraRows[c] + (isSusp ? 10 : 0);
    const st = strips[c], L = st.length;
    const lockedF = (lockedSplits && lockedSplits[c] >= 2) ? lockedSplits[c] : 1;
    const targetCellsCount = grid[c].length;
    const isExpandedCol = targetCellsCount > rows;
    const colCellH = isExpandedCol ? ((cellH * rows) / targetCellsCount) : cellH;
    let html = '';

    for (let r = 0; r < targetCellsCount; r++) {
      const sym = grid[c][r], key = `${c},${r}`, clsList = [];
      if (rubySet && rubySet.has(key)) clsList.push('ruby-strike');
      if (surgeSet && surgeSet.has(key)) clsList.push('emerald-surge');
      if (stickyMap && stickyMap[key]) clsList.push('sticky-duel-cell');
      const dm = duelMults ? duelMults[key] : (stickyMap && stickyMap[key] ? stickyMap[key].mult : null);
      const rSpot = runeSpots && runeSpots[c] ? (runeSpots[c][r] || 0) : 0;
      html += makeCellHTML(sym, orbPrizes ? orbPrizes[key] : null, wildMult, stake, clsList.join(' '), dm, false, rSpot, 0, false, r);
    }
    const startOff = (stops[c] + targetCellsCount) % L;
    const effFiller = fillerCount + (isExpandedCol ? 4 : 0);
    for (let k = 0; k < effFiller; k++) {
      const sym = st[(startOff + k) % L];
      html += makeCellHTML(sym, sym === orbSym ? ORB_TABLE[1] : null, wildMult, stake);
    }
    const prevCol = runtime.currentGrid[c] || [];
    for (let r = 0; r < targetCellsCount; r++) {
      const prevSym = (r < prevCol.length) ? prevCol[r] : st[(startOff + effFiller + r) % L];
      html += makeCellHTML(prevSym, prevSym === orbSym ? ORB_TABLE[1] : null, wildMult, stake);
    }

    const startY = -(effFiller + targetCellsCount) * colCellH;
    const track = dom.reelTracks[c];
    if (dom.reelCols[c]) dom.reelCols[c].classList.toggle('split-reel-locked', lockedF >= 2);
    if (isExpandedCol) {
      track.style.setProperty('--col-rows', String(targetCellsCount));
      track.style.setProperty('--prev-col-rows', String(targetCellsCount));
      track.classList.add('reel-split-expanded', 'split-expanded-active');
    } else {
      track.classList.remove('reel-split-expanded', 'split-expanded-active');
      track.style.removeProperty('--col-rows');
      track.style.removeProperty('--prev-col-rows');
    }
    track.innerHTML = html;
    track.style.transform = `translateY(${Math.round(startY)}px)`;
    track.classList.add('fast-blur');

    const baseDur = (640 + c * 200) / motorSpeed;
    const suspExtra = isSusp ? ((1200 + suspInfo[c].stage * 260) / Math.min(1.3, motorSpeed)) : 0;

    tracksMeta.push({
      c, track, startY, progress: 0, durMs: baseDur + suspExtra,
      stopped: false, isSusp, susp: suspInfo[c], suspLit: false, nextBeat: 0,
    });
  }

  await abortablePromise((resolve, _rej, isSettled) => {
    let prevTime = performance.now();
    let nextWhirrAt = prevTime + 55;

    function frame(now) {
      if (isSettled()) return;
      const dt = Math.min(50, now - prevTime);
      prevTime = now;
      let spinningCount = 0;

      for (const m of tracksMeta) {
        if (m.stopped) continue;
        spinningCount++;

        if (m.isSusp && !m.suspLit && (m.c === 0 || tracksMeta[m.c - 1].stopped)) {
          m.suspLit = true;
          const colEl = dom.reelCols[m.c];
          colEl.classList.add('suspense-active', `suspense-${m.susp.kind}`);
          dom.cabinetOuter.classList.remove('tension-scatter', 'tension-orb', 'tension-dual', 'tension-sun');
          dom.cabinetOuter.classList.add(`tension-${m.susp.kind}`);

          for (let pc = 0; pc < m.c; pc++) {
            let hasTease = false;
            const cells = dom.reelTracks[pc].children;
            for (let r = 0; r < rows; r++) {
              const s = grid[pc][r];
              const matchOrb = (m.susp.kind === 'orb' || m.susp.kind === 'dual') && s === orbSym;
              const matchSc = (m.susp.kind === 'scatter' || m.susp.kind === 'dual') && isSc(s);
              const matchTop = m.susp.kind === 'sun' && (s === topSym || isW(s));
              if (matchOrb || matchSc || matchTop) {
                hasTease = true;
                if (cells[r]) cells[r].classList.add('tease-lit');
              }
            }
            if (!hasTease) dom.reelCols[pc].classList.add('reel-dimmed');
          }
        }

        m.progress = Math.min(1, m.progress + (dt * runtime.slamBoost) / m.durMs);
        if (m.suspLit && m.progress < 0.96 && now >= m.nextBeat) {
          sfx.suspenseBeat(m.susp.stage, m.progress, m.susp.kind);
          m.nextBeat = now + Math.max(92, 210 - m.progress * 115);
        }

        const eased = m.isSusp ? easeOutSuspense(m.progress) : easeOutReelBounce(m.progress);
        const curY = m.startY * (1 - eased);
        m.track.style.transform = `translateY(${Math.round(curY)}px)`;
        if (m.progress > (m.isSusp ? 0.55 : 0.68)) m.track.classList.remove('fast-blur');

        if (m.progress >= 1) {
          m.stopped = true;
          m.track.style.transform = '';
          m.track.classList.remove('fast-blur');
          const landedSp = grid[m.c].some((s) => s === orbSym || isSc(s) || s === cfg.gWildSym);
          sfx.reelStop(m.c, landedSp);
          triggerHaptic(landedSp ? 'reelStopSpecial' : 'reelStop');
          if (m.suspLit) {
            dom.reelCols[m.c].classList.remove('suspense-active', 'suspense-scatter', 'suspense-orb', 'suspense-dual', 'suspense-sun');
            dom.suspBadges[m.c].textContent = '';
            const hitTarget = (m.susp.kind === 'orb' && grid[m.c].includes(orbSym))
              || (m.susp.kind === 'scatter' && grid[m.c].some(isSc))
              || (m.susp.kind === 'sun' && grid[m.c].some((s) => s === topSym || isW(s)))
              || (m.susp.kind === 'dual' && grid[m.c].some((s) => s === orbSym || isSc(s)));
            if (!hitTarget && m.c === cols - 1) sfx.nearMissSigh();
          }
        }
      }

      if (spinningCount > 0 && now >= nextWhirrAt) {
        sfx.reelWhirrTick(spinningCount);
        nextWhirrAt = now + (68 + (cols - spinningCount) * 8);
      }

      if (spinningCount === 0) resolve();
      else requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });

  clearSuspenseVisuals();
  runtime.currentGrid = grid.map((col) => [...col]);
}


async function animateIndustrialGearReveal(grid, gearValGrid, gearCoords, orbMap, wildMult, stake) {
  const gears = [];
  if (Array.isArray(gearCoords) && gearCoords.length) {
    for (const pt of gearCoords) {
      const val = gearValGrid?.[pt.col]?.[pt.row];
      if (val) gears.push({ c: pt.col, r: pt.row, key: `${pt.col},${pt.row}`, val });
    }
  } else {
    for (let c = 0; c < 6; c++) {
      for (let r = 0; r < 5; r++) {
        if (grid[c][r] === 'GEAR_MULT' && gearValGrid?.[c]?.[r]) {
          gears.push({ c, r, key: `${c},${r}`, val: gearValGrid[c][r] });
        }
      }
    }
  }
  if (!gears.length) return;

  const spinSet = new Set(gears.map((g) => g.key));
  renderStaticGrid(grid, orbMap, wildMult, stake, { gearValGrid, gearSpinSet: spinSet });

  if (!document.hidden) {
    const rollPool = [2, 3, 5, 8, 10, 15, 25, 50];
    const tickMs = Math.max(42, Math.round(76 / getActiveSpinSpeed()));
    for (let t = 0; t < 4; t++) {
      for (let gi = 0; gi < gears.length; gi++) {
        const g = gears[gi];
        const txtEl = dom.reelTracks[g.c]?.children[g.r]?.querySelector('.gear-mult-text');
        if (txtEl) {
          const sample = rollPool[(t * 2 + gi * 3 + csprngInt(rollPool.length)) % rollPool.length];
          txtEl.textContent = `${sample}×`;
        }
      }
      sfx.safeDialClick();
      await sleep(tickMs);
    }
  }

  let peakVal = 0;
  for (const g of gears) if (g.val > peakVal) peakVal = g.val;
  renderStaticGrid(grid, orbMap, wildMult, stake, { gearValGrid, gearRevealSet: spinSet });
  sfx.win(0, peakVal >= 15 ? 3 : 1);
  if (!document.hidden) {
    await sleep(Math.max(85, Math.round(170 / getActiveSpinSpeed())));
  }
}

async function animateIndustrialTumbleStep(step, orbMap, wildMult, stake, factoryMult = 1, stepIdx = 0) {
  renderStaticGrid(step.grid, orbMap, wildMult, stake, { winCellMask: step.winCellMask, anyWin: true, gearHideVal: true });
  const winPts = [];
  for (let c = 0; c < 6; c++) for (let r = 0; r < 5; r++) if (step.shatterMask[c][r]) winPts.push({ col: c, row: r });
  sfx.cascadePop(stepIdx + 1);
  if (winPts.length) spawnGridWinPopup(winPts, `+${fmtNum(step.stepRawWin * factoryMult)} Bn`);
  await sleep(Math.round(310 / getActiveSpinSpeed()));

  for (const pt of winPts) {
    const cellEl = dom.reelTracks[pt.col]?.children[pt.row];
    if (cellEl) cellEl.classList.add('steam-shatter');
  }
  await sleep(Math.round(240 / getActiveSpinSpeed()));

  const nextOrbs = {};
  for (let c = 0; c < 6; c++) {
    for (let r = 0; r < 5; r++) {
      if (step.nextGrid[c][r] === 'BULLION') {
        const srcRow = r - step.dropRows[c][r];
        const prevKey = `${c},${srcRow}`;
        nextOrbs[`${c},${r}`] = (srcRow >= 0 && orbMap[prevKey]) ? orbMap[prevKey] : E.drawEraOrbPrize('industrial', hasMastery());
      }
    }
  }
  Object.keys(orbMap).forEach((k) => delete orbMap[k]);
  Object.assign(orbMap, nextOrbs);

  renderStaticGrid(step.nextGrid, orbMap, wildMult, stake, { gearHideVal: true });
  const cellH = getCellHeight();
  const fallMs = Math.round(290 / getActiveSpinSpeed());
  for (let c = 0; c < 6; c++) {
    const track = dom.reelTracks[c];
    for (let r = 0; r < 5; r++) {
      const drop = step.dropRows[c][r];
      if (drop > 0 && track.children[r]) {
        const cell = track.children[r];
        cell.style.transition = 'none';
        cell.style.transform = `translateY(${Math.round(-drop * cellH)}px)`;
      }
    }
  }
  void dom.reelsViewport.offsetHeight;
  for (let c = 0; c < 6; c++) {
    const track = dom.reelTracks[c];
    for (let r = 0; r < 5; r++) {
      const drop = step.dropRows[c][r];
      if (drop > 0 && track.children[r]) {
        const cell = track.children[r];
        cell.style.transition = `transform ${fallMs}ms cubic-bezier(0.22, 0.9, 0.34, 1)`;
        cell.style.transform = 'translateY(0px)';
      }
    }
  }
  await sleep(fallMs + 30);
  sfx.cascadeLand();
  for (let c = 0; c < 6; c++) {
    const track = dom.reelTracks[c];
    for (let r = 0; r < 5; r++) {
      if (track.children[r]) { track.children[r].style.transition = ''; track.children[r].style.transform = ''; }
    }
  }
}

async function animateWwiiTacticalReveal(ev, orbPrizes, wildMult, stake) {
  const paraSet = new Set(ev.paraDrops.map((pt) => `${pt.col},${pt.row}`));
  const newRadarSet = new Set(ev.newRadarCells.map((pt) => `${pt.col},${pt.row}`));
  if (paraSet.size > 0 || newRadarSet.size > 0) {
    if (newRadarSet.size > 0 && !document.hidden && dom.reelsViewport) {
      const beam = document.createElement('div');
      beam.className = 'radar-scan-sweep-line';
      dom.reelsViewport.appendChild(beam);
      sfx.radarPing(); triggerHaptic(14);
      setTimeout(() => beam.remove(), 580);
    }
    if (paraSet.size > 0 && !document.hidden && dom.reelsViewport) {
      for (const pt of ev.paraDrops) {
        const { cx, cy } = getCellCenterInViewport(pt.col, pt.row);
        const chute = document.createElement('div');
        chute.className = 'paratrooper-canopy-fx';
        chute.style.left = `${cx.toFixed(1)}px`;
        chute.style.top = `${cy.toFixed(1)}px`;
        chute.innerHTML = `<svg viewBox="0 0 60 60" width="46" height="46"><path d="M6,28 A24,20 0 0,1 54,28 Z" fill="#eef6ea" stroke="#5cf59b" stroke-width="2.5"/><line x1="12" y1="28" x2="30" y2="48" stroke="#ffe484" stroke-width="2"/><line x1="30" y1="28" x2="30" y2="48" stroke="#ffe484" stroke-width="2"/><line x1="48" y1="28" x2="30" y2="48" stroke="#ffe484" stroke-width="2"/><circle cx="30" cy="49" r="5" fill="#ffe484"/></svg>`;
        dom.reelsViewport.appendChild(chute);
        setTimeout(() => chute.remove(), 600);
      }
    }
    renderStaticGrid(ev.resolvedGrid, orbPrizes, wildMult, stake, {
      radarLocks: ev.radarLocks, newRadarSet, paraDropSet: paraSet,
    });
    if (paraSet.size > 0) {
      sfx.mysteryFlip();
      spawnGridWinPopup(ev.paraDrops, `PARATROOPER WILD${paraSet.size > 1 ? 'S' : ''} DROPPED!`);
    }
    if (newRadarSet.size > 0) {
      const upg = ev.newRadarCells.some((c) => c.upgraded);
      spawnGridWinPopup(ev.newRadarCells, upg ? `RADAR UPGRADE ${Math.max(...ev.newRadarCells.map((x) => x.mult))}×!` : `RADAR LOCK-ON!`);
    }
    await sleep(Math.round(480 / getActiveSpinSpeed()));
  }
  if (ev.totalWin > 0) {
    renderStaticGrid(ev.resolvedGrid, orbPrizes, wildMult, stake, {
      winCellMask: ev.winCellMask, anyWin: true, radarLocks: ev.radarLocks,
    });
  } else if (Object.keys(ev.radarLocks).length > 0) {
    renderStaticGrid(ev.resolvedGrid, orbPrizes, wildMult, stake, { radarLocks: ev.radarLocks });
  }
}

async function animateApolloReveal(ev, orbPrizes, wildMult, stake, lockedSplits = null, rawGrid = null, prevLockedSplits = null) {
  const splitPopSet = new Set(ev.splitEvents.map((s) => `${s.col},${s.row}`));
  const animateCols = new Set(ev.splitEvents.map((s) => s.col));
  const preLaserGrid = (rawGrid && ev.laserEvents.length > 0)
    ? rawGrid.map((col, c) => col.map((s, r) => (ev.splitMap[`${c},${r}`] ? ev.splitMap[`${c},${r}`].sym : s)))
    : ev.resolvedGrid;
  if (ev.splitEvents.length > 0 && !document.hidden) {
    sfx.telemetryBeep();
    if (rawGrid) {
      renderStaticGrid(rawGrid, orbPrizes, wildMult, stake, { splitChargeSet: splitPopSet, lockedSplits: prevLockedSplits });
      await sleep(Math.round(145 / getActiveSpinSpeed()));
    }
    renderStaticGrid(preLaserGrid, orbPrizes, wildMult, stake, {
      splitMap: ev.splitMap, splitPopSet, lockedSplits, splitAnimate: true, animateCols,
    });
    spawnGridWinPopup(ev.splitEvents.map((s) => ({ col: s.col, row: s.row })), `${ev.totalWays.toLocaleString()} WAYS!`);
    await sleep(Math.round(440 / getActiveSpinSpeed()));
  }
  if (ev.laserEvents.length > 0 && !document.hidden && dom.fxOverlaySvg) {
    sfx.laserZap();
    renderStaticGrid(ev.resolvedGrid, orbPrizes, wildMult, stake, {
      duelMults: ev.laserMap, revealDuelSet: new Set(ev.laserEvents.map((l) => `${l.col},${l.row}`)),
      splitMap: ev.splitMap, lockedSplits,
    });
    const vpW = dom.reelsViewport.clientWidth || 420;
    const vpH = dom.reelsViewport.clientHeight || 360;
    dom.fxOverlaySvg.setAttribute('viewBox', `0 0 ${vpW} ${vpH}`);
    const lines = ev.laserEvents.map((le) => {
      const pt = getCellCenterInViewport(le.col, le.row);
      return `<line class="apollo-laser-line" x1="${(vpW * 0.5).toFixed(1)}" y1="-6" x2="${pt.cx.toFixed(1)}" y2="${pt.cy.toFixed(1)}"/>
              <line class="apollo-laser-core" x1="${(vpW * 0.5).toFixed(1)}" y1="-6" x2="${pt.cx.toFixed(1)}" y2="${pt.cy.toFixed(1)}"/>`;
    }).join('');
    dom.fxOverlaySvg.innerHTML = lines;
    spawnGridWinPopup(ev.laserEvents.map((l) => ({ col: l.col, row: l.row })), `LASER WILD ${ev.laserEvents.map((l) => `${l.mult}×`).join(' + ')}!`);
    await sleep(Math.round(380 / getActiveSpinSpeed()));
    clearFxOverlay();
  }
  renderStaticGrid(ev.resolvedGrid, orbPrizes, wildMult, stake, {
    winCellMask: ev.totalWin > 0 ? ev.winCellMask : null,
    anyWin: ev.totalWin > 0,
    duelMults: ev.laserMap,
    splitMap: ev.splitMap,
    lockedSplits,
  });
}

export {
  animateCamelotReveal,
  animateGreeceCascadeStep,
  animateNorseClusterStep,
  animateReelsToTarget,
  animateRomeDuelReveal,
  buildGrid,
  buildLightningPath,
  clearFxOverlay,
  clearSuspenseVisuals,
  drawActiveOrbPrize,
  easeOutGravityBounce,
  easeOutReelBounce,
  easeOutSuspense,
  formatWaysCallout,
  getCellCenterInViewport,
  getOrbCreditValue,
  getOrbLabelText,
  getSymbolPopoverMeta,
  hideCascadeMultPill,
  hideSymbolPopover,
  makeCellHTML,
  playCaesarTriumphTrigger,
  playCamelotSiegeTrigger,
  playChariotRaceTrigger,
  playColosseumBattleTrigger,
  playDragonHoardTrigger,
  playDragonLairTrigger,
  playEgyptSandstormTrigger,
  playEgyptSolarEclipseTrigger,
  playJoustTrigger,
  playNineRealmsYggdrasilTrigger,
  playOlympusLightningStorm,
  playPoseidonWaveSurge,
  playRagnarokAuroraTrigger,
  playValhallaBifrostTrigger,
  rebuildEraAmbience,
  renderStaticGrid,
  runCabinetEventFx,
  sampleStops,
  setAmbienceIntensity,
  getPinnedPopoverCell,
  setPinnedPopoverCell,
  showCascadeMultPill,
  showSymbolPopover,
  spawnElectricSparks,
  spawnGridWinPopup,
  animateApolloReveal,
  animateIndustrialGearReveal,
  animateIndustrialTumbleStep,
  animateWwiiTacticalReveal,
};
