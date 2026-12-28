import { getVipCrossEraBonuses } from '../casino/blackjack-engine.js';
import { getDailyGrandEvent, getPlayersClubBonuses } from '../casino/resort-engine.js';
import { runtime } from './dom.js';
import { rootState, state } from './state.js';
import { SolisEras as E } from '../eras/index.js';
import { AUTO_INTERVALS_MS, BASE_STAKE, ERA_META, ERA_ORDER, ERA_WONDERS, MOTOR_STEPS, PATRON_GODS, buildLiveStrips, computeLiveExactMath, getEffectiveVolatility, getEraVolatilityModes, getHelpers, getMasteryChallenge, getPantheonBonuses, getPrestigeMilestone, getPrestigeThreshold } from '../math/index.js';

let onAsyncMathReady = null;
function setOnAsyncMathReady(fn) { onAsyncMathReady = fn; }

/* =========================================================================
   2. ERA-AWARE ECONOMY, PANTHEON BONUSES, PASSIVE TRIBUTE & STRIPS
   ========================================================================= */
const eraId = () => rootState.activeEra;
const eraMeta = () => ERA_META[rootState.activeEra];
const eraCfg = () => E.getEraConfig(rootState.activeEra);
const eraVolModes = () => getEraVolatilityModes(eraId());
const getMeta = () => ({ pantheonNodes: rootState.pantheon.nodes, wonders: rootState.wonders });
const getPB = () => getPantheonBonuses(rootState.pantheon.nodes, rootState.wonders);
const getVipBonuses = () => getVipCrossEraBonuses(rootState.blackjack);
const getClubBonuses = () => getPlayersClubBonuses(rootState.resortHub);
const getTodayEvent = () => getDailyGrandEvent();
const getActiveChallenge = (erSt = state) => getMasteryChallenge((erSt?.ascensions || 0) >= 5 ? erSt?.activeChallenge : 'none');
function getActivePatron(id = eraId(), erSt = state) {
  const list = PATRON_GODS[id] || PATRON_GODS.egypt;
  return list.find((g) => g.id === erSt?.patronGod) || list[0];
}
function isPatronActiveKind(kind) {
  return typeof runtime !== 'undefined' && runtime.patronActiveUntil > performance.now() && runtime.patronActiveKind === kind;
}
function getEffectivePopPermille(h) {
  const now = performance.now();
  const patron = getActivePatron();
  const passivePop = patron.passive?.popScale || 1;
  const activePop = isPatronActiveKind('popBoost') ? (patron.active?.mult || 2.5) : 1;
  const surgeMult = (typeof runtime !== 'undefined' && runtime.resonanceBuffUntil > now) ? 3.0 : 1.0;
  const vipPop = getVipBonuses().popScale;
  const chPop = getActiveChallenge().popMult;
  const ev = getTodayEvent();
  const evPop = (ev.id === 'pharaohGold' && eraId() === 'egypt') ? 1.15 : 1.0;
  return Math.min(600, Math.round(h.basePopPermille * passivePop * activePop * surgeMult * vipPop * chPop * evPop));
}
function getEffectiveHoldHitPermille(h) {
  const lockAdd = isPatronActiveKind('holdBoost') ? (getActivePatron().active?.lockAdd || 20) : 0;
  return Math.min(280, h.holdHitPermille + lockAdd);
}
const eraHelpers = () => {
  const id = eraId();
  const h = id === 'egypt' ? getHelpers(state, getMeta()) : E.getEraHelpers(id, state, getMeta());
  const patron = getActivePatron(id, state);
  const p = patron.passive || {};
  if (p.duelAdd && typeof h.duelBonusAdd === 'number') h.duelBonusAdd += p.duelAdd;
  if (p.streakScale && typeof h.cascadeStep === 'number') h.cascadeStep *= p.streakScale;
  if (p.streakScale && typeof h.runeSpotScale === 'number') h.runeSpotScale *= p.streakScale;
  if (p.wildAdd) {
    if (typeof h.wildMult === 'number') h.wildMult += p.wildAdd;
    h.patronWildAdd = (h.patronWildAdd || 0) + p.wildAdd;
  }
  const ch = getActiveChallenge(state);
  if (ch.basePayMult !== 1) h.baseEraMult *= ch.basePayMult;
  if (ch.bonusPayMult !== 1) {
    if (typeof h.bonusPayMult === 'number') h.bonusPayMult *= ch.bonusPayMult;
    if (typeof h.fsWaysBonusMult === 'number') h.fsWaysBonusMult *= ch.bonusPayMult;
    if (typeof h.orbCrownMult === 'number') h.orbCrownMult *= ch.bonusPayMult;
    if (typeof h.jackpotMult === 'number') h.jackpotMult *= ch.bonusPayMult;
  }
  const ev = getTodayEvent();
  const evOrbBoost = (ev.id === 'pharaohGold' && id === 'egypt') ? 1.30 : 1.0;
  if (ev.id === 'olympusStorm' && id === 'greece') {
    if (typeof h.cascadeStep === 'number') h.cascadeStep *= 1.35;
    if (typeof h.bonusPayMult === 'number') h.bonusPayMult *= 1.35;
  }
  h.patronOrbMult = (p.orbMult || 1) * (isPatronActiveKind('holdBoost') ? (patron.active?.orbMult || 1.3) : 1) * evOrbBoost;
  h.effectiveHoldHitPermille = getEffectiveHoldHitPermille(h);
  h.effectivePopPermille = getEffectivePopPermille(h);
  return h;
};

const hasP1 = () => state.ascensions >= 1;
const hasP2 = () => state.ascensions >= 2;
const hasP3 = () => state.ascensions >= 3;
const hasP4 = () => state.ascensions >= 4;
const hasMastery = () => state.ascensions >= 5;
const hasSunVault = hasP1;
const hasSapphire = hasP2;
const hasEmerald = hasP3;
const hasRuby = hasP4;

const unlockedVesselKeys = () => {
  const k = [];
  if (hasP2()) k.push('B');
  if (hasP3()) k.push('G');
  if (hasP4()) k.push('R');
  return k;
};

const activeVolatility = () => getEffectiveVolatility(state);

function getAstralCost(def) { return Math.round(def.baseCost * Math.pow(def.growth, state.astral[def.id] || 0)); }
function getEffAutoLevel(erSt = state) {
  const base = (erSt.upg.autoSpin || 0) + (erSt.astral.aSpark || 0) + (getPB().eternalQol ? 1 : 0);
  return Math.min(5, base);
}
function getEffMotorLevel(erSt = state) { return Math.min(4, (erSt.upg.reelMotor || 0) + (erSt.astral.aSpark || 0)); }
const SPEED_STEPS = [0.5, 0.75, 1.0, 1.5, 2.25];
function getRegularSpinSpeed() { return SPEED_STEPS[rootState.spinSpeedIdx ?? 2] || 1.0; }
function getBonusSpeed() { return SPEED_STEPS[rootState.bonusSpeedIdx ?? 2] || 1.0; }
function getActiveSpinSpeed() { return runtime.phase === 'BONUS' ? getBonusSpeed() : getRegularSpinSpeed(); }
function scaleBonusMs(ms, minMs = 90) { return Math.max(minMs, Math.round(ms / getBonusSpeed())); }


function buildWheelLabelsSVG(segments) {
  const cx = 110, cy = 110;
  const spokes = [0, 60, 120, 180, 240, 300].map((deg) => {
    const rad = (deg * Math.PI) / 180;
    const x2 = (cx + 108 * Math.sin(rad)).toFixed(1);
    const y2 = (cy - 108 * Math.cos(rad)).toFixed(1);
    return `<line x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}" stroke="rgba(255,228,140,0.65)" stroke-width="1.8"/>`;
  }).join('');
  const labels = segments.map((s) => `
    <g transform="rotate(${s.angle} ${cx} ${cy})">
      <text x="${cx}" y="35" text-anchor="middle" fill="#fff8d6" stroke="rgba(0,0,0,0.85)" stroke-width="3" paint-order="stroke" font-family="Georgia,serif" font-weight="800" font-size="13">${s.shortTop}</text>
      <text x="${cx}" y="49" text-anchor="middle" fill="#ffe082" stroke="rgba(0,0,0,0.85)" stroke-width="2.4" paint-order="stroke" font-family="monospace" font-weight="800" font-size="9">${s.shortSub}</text>
    </g>`).join('');
  return `<svg class="wheel-labels-svg" viewBox="0 0 220 220" aria-hidden="true">${spokes}${labels}</svg>`;
}

function getMasteredEraCount() {
  let cnt = 0;
  for (const id of ERA_ORDER) if ((rootState.eras[id]?.ascensions || 0) >= 4) cnt++;
  return cnt;
}
function getTotalMasteryRanks() {
  let ranks = 0;
  for (const id of ERA_ORDER) {
    const asc = rootState.eras[id]?.ascensions || 0;
    if (asc >= 5) ranks += asc - 4;
  }
  return ranks;
}
function getEraMasteryBonusMult() { return 1 + getMasteredEraCount() * 0.05 + getTotalMasteryRanks() * 0.04; }
function getEraMasterySpeedMult() { return 1 + getMasteredEraCount() * 0.04; }

const CABINET_SKINS = [
  { id: 'default',   name: 'Default Era Frame',  reqEra: null,         reqText: 'Always unlocked' },
  { id: 'gold',      name: 'Sun-Forged Gold',    reqEra: 'egypt',      reqText: 'Egypt P4' },
  { id: 'marble',    name: 'Olympian Marble',    reqEra: 'greece',     reqText: 'Greece P4' },
  { id: 'crimson',   name: 'Imperial Crimson',   reqEra: 'rome',       reqText: 'Rome P4' },
  { id: 'aurora',    name: 'Frost Aurora',       reqEra: 'norse',      reqText: 'Norse P4' },
  { id: 'emerald',   name: 'Royal Emerald',      reqEra: 'camelot',    reqText: 'England P4' },
  { id: 'brass',     name: 'Victorian Brass',    reqEra: 'industrial', reqText: 'Industrial P4' },
  { id: 'starlight', name: 'Allied Starlight',   reqEra: 'wwii',       reqText: 'WWII P4' },
  { id: 'apollo',    name: 'Apollo Gold Foil',       reqEra: 'apollo',     reqText: 'Space Age P4' },
  { id: 'modern',    name: 'Silicon Glass-Aluminum', reqEra: 'modern',     reqText: 'Modern Age P4' },
  { id: 'noir',      name: 'Obsidian Noir VIP',      reqClubTier: 'noir',  reqText: 'Players Club Noir' },
];
function isCabinetSkinUnlocked(sk) {
  if (!sk) return true;
  if (sk.reqClubTier === 'noir') return getClubBonuses().noirUnlocked;
  if (!sk.reqEra) return true;
  return (rootState.eras[sk.reqEra]?.ascensions || 0) >= 4;
}

function hasAnyEraPrestige(minP) {
  return ERA_ORDER.some((id) => (rootState.eras[id]?.ascensions || 0) >= minP);
}

function getAutoIntervalMs(erSt = state) { return AUTO_INTERVALS_MS[getEffAutoLevel(erSt)]; }
function getMotorMult(erSt = state) {
  const speedBoost = (erSt === state ? (getActivePatron().passive?.speedMult || 1) : 1);
  return MOTOR_STEPS[getEffMotorLevel(erSt)] * speedBoost * getEraMasterySpeedMult() * getActiveChallenge(erSt).speedMult;
}
function isFastBonusUnlocked() { return hasAnyEraPrestige(2) || getPB().eternalQol || (state.upg?.fastBonus || 0) >= 1; }
function isAutoClaimUnlocked() { return hasAnyEraPrestige(1) || (state.upg?.autoClaim || 0) >= 1; }
function isAutoBuyUnlocked()   { return hasAnyEraPrestige(1) || (state.upg?.autoBuy || 0) >= 1; }
function isAutoPatronUnlocked() { return hasP1() || getEffAutoLevel() >= 1; }

const BONUS_BUY_K = {
  egypt:      { hold: 65,  fs: 7,   p3: 11,  p4: 14 },
  greece:     { hold: 115, fs: 14,  p3: 230, p4: 230 },
  rome:       { hold: 95,  fs: 390, p3: 950, p4: 950 },
  norse:      { hold: 290, fs: 85,  p3: 200, p4: 200 },
  camelot:    { hold: 110, fs: 100, p3: 330, p4: 330 },
  industrial: { hold: 290, fs: 90,  p3: 210, p4: 210 },
  wwii:       { hold: 160, fs: 65,  p3: 220, p4: 220 },
  apollo:     { hold: 175, fs: 115, p3: 260, p4: 240 },
  modern:     { hold: 140, fs: 760, p3: 300, p4: 285 },
};

function getBonusBuyDefs(id = eraId()) {
  const stake = getEffectiveStake();
  const h = eraHelpers();
  const k = BONUS_BUY_K[id] || BONUS_BUY_K.egypt;
  const livesMult = 1 + Math.max(0, (h.holdStartLives || 3) - 3) * 0.45;
  const holdEvMult = k.hold * (h.orbCrownMult || 1) * E.getHoldOrbScale(id) * (h.patronOrbMult || 1) * livesMult;
  const fsEvMult = id === 'egypt'
    ? k.fs * (h.fsWaysBonusMult || 1) * (h.payMult || 1)
    : k.fs * (h.bonusPayMult || 1) * (h.payMult || 1);
  const superEvMult = id === 'egypt'
    ? (hasP4() ? k.p4 : k.p3) * (h.fsWaysBonusMult || 1) * (h.payMult || 1)
    : (hasP4() ? k.p4 : k.p3) * (h.bonusPayMult || 1) * (h.payShare || 1) * (hasP4() ? (h.p4Scale || 1) : (h.p3Scale || 1));
  const premium = 1.25;
  const superLabel = id === 'egypt'
    ? (hasP4() ? 'Triple Sanctum' : 'Double Sanctum')
    : (id === 'norse' ? '9-Realms Wheel' : 'Super Feature');
  const holdMult = Math.max(10, Math.round(holdEvMult * premium));
  const fsMult = Math.max(15, Math.round(fsEvMult * premium));
  const superMult = Math.max(25, Math.round(superEvMult * premium));
  return [
    { id: 'hold', minP: 1, mult: holdMult, label: 'Hold & Spin', cost: Math.max(25, Math.round(stake * holdMult)) },
    { id: 'fs', minP: 2, mult: fsMult, label: 'Free Spins', cost: Math.max(40, Math.round(stake * fsMult)) },
    { id: 'super', minP: 3, mult: superMult, label: superLabel, cost: Math.max(60, Math.round(stake * superMult)) },
  ];
}

function getHotStreakMult(streak) {
  const lv = state.upg.hotStreak || 0;
  const patronStreak = getActivePatron().passive?.streakScale || 1;
  const streakPerk = (1 + (state.astral.aStreak || 0) * 0.15) * getPB().streakCascadeScale * patronStreak * getActiveChallenge().streakMult;
  const volScale = activeVolatility() === 'medium' ? (eraId() === 'egypt' ? 1.25 : 1.15) : 1.0;
  if (streak <= 1) return 1;
  if (streak === 2) return 1 + (0.12 + lv * 0.03) * volScale * streakPerk;
  if (streak === 3) return 1 + (0.26 + lv * 0.06) * volScale * streakPerk;
  if (streak === 4) return 1 + (0.44 + lv * 0.10) * volScale * streakPerk;
  return 1 + (0.65 + lv * 0.16) * volScale * streakPerk;
}

function getTrophyCount() { return Object.keys(rootState.trophies).length; }
function getTrophyMult() { return 1 + getTrophyCount() * 0.04; }

function getTributeBonusPct() {
  const pb = getPB();
  let inactiveUnlocked = 0;
  for (const id of ERA_ORDER) {
    if (id !== eraId() && rootState.unlockedEras[id]) inactiveUnlocked++;
  }
  let wondersBuilt = 0;
  for (const id of ERA_ORDER) if (rootState.wonders[id]) wondersBuilt++;
  const rawPct = inactiveUnlocked * 15 + wondersBuilt * 10;
  return Math.round(rawPct * pb.tributeScale);
}
function getTributeMult() { return 1 + getTributeBonusPct() / 100; }

function getShardMult(erSt = state) { return 1 + (erSt.totalShardsEarned || 0) * 0.15; }
function getSanctumMult(id = eraId(), erSt = state) {
  const list = E.getEraConfig(id).sanctums;
  const idx = Math.min(list.length - 1, Math.max(erSt.activeSanctum || 0, erSt.ascensions || 0));
  return list[idx]?.mult || 1;
}
function getPrestigeStakeMult(erSt = state) {
  const asc = erSt.ascensions || 0;
  return asc <= 4 ? Math.pow(1.85, asc) : Math.pow(1.85, 4) * Math.pow(2.45, asc - 4);
}
function getStakeBase(erSt = state) {
  const pb = getPB();
  const sundialBoost = erSt.solarRelics?.rSunDial ? 1.25 : 1.0;
  return BASE_STAKE * getPrestigeStakeMult(erSt) * Math.pow(1.26, erSt.upg?.lever || 0) * sundialBoost * pb.stakeMult;
}
function getGlobalPermMult(id = eraId(), erSt = state) {
  const momentumMult = 1 + (erSt.astral?.aStreak || 0) * 0.15;
  const masterySigilMult = Math.pow(1.35, erSt.astral?.aMastery || 0);
  const wheelSlotMult = 1 + ((rootState.resortHub?.wheelSlotBoostPct || 0) / 100);
  const clubMult = getClubBonuses().slotPayMult;
  return getSanctumMult(id, erSt) * getShardMult(erSt) * getTrophyMult() * momentumMult * masterySigilMult * getTributeMult() * getEraMasteryBonusMult() * getVipBonuses().slotPayMult * wheelSlotMult * clubMult;
}
function getMultiplierBreakdown() {
  const now = performance.now();
  const sanc = getSanctumMult();
  const shards = getShardMult();
  const trophies = getTrophyMult();
  const momentum = 1 + (state.astral?.aStreak || 0) * 0.15;
  const masterySigil = Math.pow(1.35, state.astral?.aMastery || 0);
  const tribute = getTributeMult();
  const eraMastery = getEraMasteryBonusMult();
  const vipEmpire = getVipBonuses().slotPayMult;
  const wheel = 1 + ((rootState.resortHub?.wheelSlotBoostPct || 0) / 100);
  const club = getClubBonuses().slotPayMult;
  const items = [
    { label: 'Prestige Sanctum (Auto)', val: sanc, active: false },
    { label: 'Solar Shards', val: shards, active: false },
    { label: `Trophies (${getTrophyCount()})`, val: trophies, active: false },
    { label: 'Astral Momentum', val: momentum, active: false },
    { label: 'Mastery Sigil', val: masterySigil, active: false },
    { label: 'Cross-Era Tribute', val: tribute, active: false },
    { label: 'Era Mastery Bonus', val: eraMastery, active: false },
    { label: 'VIP Empire Synergy', val: vipEmpire, active: false },
    { label: 'Prize Wheel Boost', val: wheel, active: false },
    { label: `Players Club (${getClubBonuses().tier.short})`, val: club, active: false },
  ];
  if (runtime.bountyBuffUntil > now) items.push({ label: 'Bounty Blessing', val: 1.5, active: true });
  if (runtime.goldenBuffUntil > now) items.push({ label: 'Golden Blessing', val: 2.5, active: true });
  if (isPatronActiveKind('waysBoost')) items.push({ label: 'Patron Blessing', val: getActivePatron().active?.mult || 2.0, active: true });
  return { total: getLiveActiveMult(), items: items.filter((it) => it.val > 1.0001 || it.active) };
}
function getLiveActiveMult() {
  const now = performance.now();
  let m = getGlobalPermMult();
  if (runtime.bountyBuffUntil > now) m *= 1.5;
  if (runtime.goldenBuffUntil > now) m *= 2.5;
  if (isPatronActiveKind('waysBoost')) m *= (getActivePatron().active?.mult || 2.0);
  return m;
}
function getEffectiveStake() { return getStakeBase() * getLiveActiveMult(); }

function getEraThreshold(id = eraId(), asc = state.ascensions) {
  const base = id === 'egypt' ? getPrestigeThreshold(asc) : E.getEraPrestigeThreshold(id, asc);
  if (asc >= 5) {
    const ch = getActiveChallenge(rootState.eras[id]);
    return Math.round(base * getVipBonuses().masteryThreshMult * ch.threshMult);
  }
  return base;
}
function getEraMilestone(id = eraId(), asc = state.ascensions, feats = state.runFeats) {
  const gate = id === 'egypt' ? getPrestigeMilestone(asc, feats) : E.getEraPrestigeMilestone(id, asc, feats);
  if (asc >= 5) {
    const extra = getActiveChallenge(rootState.eras[id]).extraFeatReq || 0;
    if (extra > 0) return { ...gate, req: gate.req + extra };
  }
  return gate;
}
function getPrestigeWinPct(amount) {
  return (amount / Math.max(1, getEraThreshold())) * 100;
}
function getPendingShards() {
  const thresh = getEraThreshold();
  if (state.runCredits < thresh) return 0;
  return Math.max(3, Math.floor(3 * Math.pow(state.runCredits / thresh, 0.42) * (1 + state.ascensions * 0.45)));
}
function getPendingPantheonPts() {
  return 2 + state.ascensions;
}
function isPrestigeReady() {
  const thresh = getEraThreshold();
  const gate = getEraMilestone();
  return state.runCredits >= thresh && gate.cur >= gate.req;
}
function canBuildWonder(id) {
  return !rootState.wonders[id] && rootState.unlockedEras[id] && (rootState.eras[id].ascensions || 0) >= ERA_WONDERS[id].reqAsc;
}

function getUnspentCraftTokens() {
  const wildLeft = Math.max(0, (state.upg.addWilds || 0) - state.craft.wilds.length);
  const orbLeft = hasP1() ? Math.max(0, (state.upg.addOrbs || 0) - state.craft.orbs.length) : 0;
  const relLeft = hasP2() ? Math.max(0, (state.upg.addRelics || 0) - state.craft.relics.length) : 0;
  return { wildLeft, orbLeft, relLeft, total: wildLeft + orbLeft + relLeft };
}

let LIVE_BASE_STRIPS = [];
let LIVE_FS_STRIPS = [];
let LIVE_MATH = null;
const ERA_EV_CACHE = { egypt: 0.3835, greece: 0.56, rome: 0.65, norse: 0.54, camelot: 0.62, industrial: 0.62, wwii: 0.62, apollo: 0.64, modern: 0.65 };
let eraMathJobSeq = 0;
let eraMathDebounceTimer = null;

function scheduleAsyncEraMath(targetEraId, immediate = false) {
  eraMathJobSeq++;
  const jobId = eraMathJobSeq;
  if (eraMathDebounceTimer) { clearTimeout(eraMathDebounceTimer); eraMathDebounceTimer = null; }

  const startSampling = () => {
    eraMathDebounceTimer = null;
    if (jobId !== eraMathJobSeq || eraId() !== targetEraId) return;
    const stripsB = LIVE_BASE_STRIPS;
    const stripsF = LIVE_FS_STRIPS;
    const stSnap = state;
    const metaSnap = getMeta();
    const hSnap = eraHelpers();
    const TOTAL = 1200, CHUNK = 200;
    let done = 0, sumRet = 0, sumRefWays = 0, hrHits = 0, fsHits = 0, spHits = 0;

    function runChunk() {
      if (jobId !== eraMathJobSeq || eraId() !== targetEraId) return;
      const n = Math.min(CHUNK, TOTAL - done);
      const res = E.runEraSample(targetEraId, stSnap, stripsB, stripsF, metaSnap, n, hSnap);
      done += n;
      sumRet += (res.rawRtp || 0) * n;
      sumRefWays += (res.refBaseWays || 0) * n;
      hrHits += res.hrHits || 0;
      fsHits += res.fsHits || 0;
      spHits += res.spHits || 0;

      if (done < TOTAL) {
        setTimeout(runChunk, 0);
        return;
      }
      const rawRtp = sumRet / TOTAL;
      LIVE_MATH = {
        rawRtp,
        refBaseWays: sumRefWays > 0 ? (sumRefWays / TOTAL) : rawRtp * 0.6,
        hrOneIn: hrHits > 0 ? TOTAL / hrHits : Infinity,
        fsOneIn: fsHits > 0 ? TOTAL / fsHits : Infinity,
        spOneIn: spHits > 0 ? TOTAL / spHits : Infinity,
      };
      ERA_EV_CACHE[targetEraId] = rawRtp || ERA_EV_CACHE[targetEraId];
      if (typeof onAsyncMathReady === 'function') onAsyncMathReady();
    }
    setTimeout(runChunk, 0);
  };

  eraMathDebounceTimer = setTimeout(startSampling, immediate ? 16 : 240);
}

function rebuildLiveStripsAndMath(opts = {}) {
  const id = eraId();
  const meta = getMeta();
  if (id === 'egypt') {
    eraMathJobSeq++;
    if (eraMathDebounceTimer) { clearTimeout(eraMathDebounceTimer); eraMathDebounceTimer = null; }
    const built = buildLiveStrips(state, meta);
    LIVE_BASE_STRIPS = built.base;
    LIVE_FS_STRIPS = built.fs;
    LIVE_MATH = computeLiveExactMath(state, LIVE_BASE_STRIPS, LIVE_FS_STRIPS, meta, eraHelpers());
    ERA_EV_CACHE[id] = LIVE_MATH.rawRtp || 0.4;
  } else {
    const built = E.buildEraStrips(id, state, meta);
    LIVE_BASE_STRIPS = built.base;
    LIVE_FS_STRIPS = built.fs;
    if (!LIVE_MATH || opts.eraSwitch) {
      const cached = ERA_EV_CACHE[id] || 0.56;
      LIVE_MATH = { rawRtp: cached, refBaseWays: cached * 0.6, hrOneIn: Infinity, fsOneIn: Infinity, spOneIn: Infinity };
    }
    scheduleAsyncEraMath(id, Boolean(opts.immediate));
  }
}

function getPassiveRateForEra(id) {
  if (!rootState.unlockedEras[id] || id === eraId()) return 0;
  const erSt = rootState.eras[id];
  const pb = getPB();
  const interval = getAutoIntervalMs(erSt);
  const spinsPerSec = Math.max(0.28, interval ? (1000 / interval) * 0.55 : 0.28);
  const ev = ERA_EV_CACHE[id] || 0.45;
  return spinsPerSec * getStakeBase(erSt) * getGlobalPermMult(id, erSt) * ev * 0.5 * pb.tributeScale;
}


export {
  CABINET_SKINS,
  ERA_EV_CACHE,
  LIVE_BASE_STRIPS,
  LIVE_FS_STRIPS,
  LIVE_MATH,
  SPEED_STEPS,
  activeVolatility,
  buildWheelLabelsSVG,
  canBuildWonder,
  eraCfg,
  eraHelpers,
  eraId,
  eraMeta,
  eraVolModes,
  getActiveChallenge,
  getActivePatron,
  getActiveSpinSpeed,
  getAstralCost,
  getAutoIntervalMs,
  getBonusBuyDefs,
  getBonusSpeed,
  getClubBonuses,
  getEffAutoLevel,
  getEffMotorLevel,
  getEffectiveHoldHitPermille,
  getEffectivePopPermille,
  getEffectiveStake,
  getEraMasteryBonusMult,
  getEraMasterySpeedMult,
  getEraMilestone,
  getEraThreshold,
  getGlobalPermMult,
  getHotStreakMult,
  getLiveActiveMult,
  getMasteredEraCount,
  getMeta,
  getMotorMult,
  getMultiplierBreakdown,
  getPB,
  getPassiveRateForEra,
  getPendingPantheonPts,
  getPendingShards,
  getPrestigeStakeMult,
  getPrestigeWinPct,
  getRegularSpinSpeed,
  getSanctumMult,
  getShardMult,
  getStakeBase,
  getTodayEvent,
  getTotalMasteryRanks,
  getTributeBonusPct,
  getTributeMult,
  getTrophyCount,
  getTrophyMult,
  getUnspentCraftTokens,
  getVipBonuses,
  hasAnyEraPrestige,
  hasEmerald,
  hasMastery,
  hasP1,
  hasP2,
  hasP3,
  hasP4,
  hasRuby,
  hasSapphire,
  hasSunVault,
  isAutoBuyUnlocked,
  isAutoClaimUnlocked,
  isAutoPatronUnlocked,
  isCabinetSkinUnlocked,
  isFastBonusUnlocked,
  isPatronActiveKind,
  isPrestigeReady,
  rebuildLiveStripsAndMath,
  scaleBonusMs,
  scheduleAsyncEraMath,
  setOnAsyncMathReady,
  unlockedVesselKeys,
};
