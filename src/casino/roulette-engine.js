import { csprngInt } from '../math/index.js';

/* =========================================================================
   XII. GRAND VIP LIGHTNING ROULETTE — PURE LAYER 0 ENGINE
   Authentic European 37-pocket & American 38-pocket wheels, French La Partage,
   Multi-Wheel (1×/2×/4×), and Quantum/Supernova Lightning Strikes (50×–500×).
   ========================================================================= */

const EUROPEAN_WHEEL = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

const AMERICAN_WHEEL = [
  0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1,
  '00', 27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2,
];

const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

const RL_RULES = [
  { id: 'american', name: 'American 00', short: '00 Wheel', unlockCost: 0, pockets: 38, laPartage: false, desc: 'Classic 38-pocket Vegas wheel (0 & 00).' },
  { id: 'european', name: 'European Single-0', short: 'Single-0', unlockCost: 4000, pockets: 37, laPartage: false, desc: 'Single-Zero 37-pocket wheel — cuts house edge nearly in half!' },
  { id: 'french', name: 'French La Partage', short: 'La Partage', unlockCost: 45000, pockets: 37, laPartage: true, desc: 'Single-Zero + 50% refund on Even-Money bets when 0 hits!' },
];

const RL_WHEEL_COUNTS = [
  { count: 1, name: '1-Wheel Salon', unlockCost: 0, desc: 'Single VIP wheel.' },
  { count: 2, name: '2-Wheel Twin Turbo', unlockCost: 18000, desc: 'Spin 2 independent wheels on every bet!' },
  { count: 4, name: '4-Wheel Grand Carousel', unlockCost: 180000, desc: 'Spin 4 independent wheels with independent Lightning Strikes!' },
];

const RL_LIGHTNING_TIERS = [
  { id: 'classic', name: 'Classic 35:1', short: 'Classic', unlockCost: 0, straightPay: 35, minStrikes: 0, maxStrikes: 0, mults: [], desc: 'Traditional 35:1 Straight-Up payouts.' },
  { id: 'quantum', name: 'Quantum Lightning', short: 'Quantum 150×', unlockCost: 10000, straightPay: 29, minStrikes: 1, maxStrikes: 3, mults: [50, 75, 100, 150], desc: '1–3 numbers struck per wheel for 50×–150× (Straight base 29:1)!' },
  { id: 'supernova', name: 'Supernova Lightning', short: 'Supernova 500×', unlockCost: 140000, straightPay: 29, minStrikes: 2, maxStrikes: 5, mults: [50, 100, 200, 300, 500], desc: '2–5 numbers struck per wheel up to 500×!' },
];

const BASE_RL_DENOMS = [10, 50, 250, 1000, 5000];

function getRuleById(id) {
  return RL_RULES.find((r) => r.id === id) || RL_RULES[0];
}

function getLightningById(id) {
  return RL_LIGHTNING_TIERS.find((t) => t.id === id) || RL_LIGHTNING_TIERS[0];
}

function getWheelOrder(ruleId) {
  return ruleId === 'american' ? AMERICAN_WHEEL : EUROPEAN_WHEEL;
}

function getPocketColor(pocket) {
  if (pocket === 0 || pocket === '00' || pocket === '0') return 'green';
  const n = Number(pocket);
  return RED_NUMBERS.has(n) ? 'red' : 'black';
}

function getRouletteDenoms(bankBreaks = 0) {
  const scale = Math.pow(5, Math.max(0, Number(bankBreaks) || 0));
  return BASE_RL_DENOMS.map((v) => Math.round(v * scale));
}

function isOutsideEvenMoneyKey(key) {
  return key === 'o:red' || key === 'o:black' || key === 'o:even' || key === 'o:odd' || key === 'o:low' || key === 'o:high';
}

function generateLightningStrikes(ruleId, lightningId, randFn = csprngInt) {
  const tier = getLightningById(lightningId);
  if (!tier || tier.maxStrikes <= 0 || !tier.mults.length) return [];
  const wheel = getWheelOrder(ruleId);
  const span = Math.max(0, tier.maxStrikes - tier.minStrikes);
  const count = tier.minStrikes + (span > 0 ? randFn(span + 1) : 0);
  const used = new Set();
  const strikes = [];
  let guard = 0;
  while (strikes.length < count && guard < 100) {
    guard++;
    const pocket = wheel[randFn(wheel.length)];
    const key = String(pocket);
    if (used.has(key)) continue;
    used.add(key);
    const mult = tier.mults[randFn(tier.mults.length)];
    strikes.push({ pocket, mult });
  }
  return strikes;
}

function evaluateRouletteBets(betsMap, pocket, strikes = [], opts = {}) {
  const rule = getRuleById(opts.ruleId);
  const tier = getLightningById(opts.lightningId);
  const vipProfitMult = Math.max(1, Number(opts.vipProfitMult) || 1);
  const pStr = String(pocket);
  const isZero = pStr === '0' || pStr === '00';
  const pNum = isZero ? -1 : Number(pocket);
  const color = getPocketColor(pocket);

  const strikeMap = new Map();
  if (Array.isArray(strikes)) {
    for (const st of strikes) {
      if (st && st.pocket !== undefined) strikeMap.set(String(st.pocket), Number(st.mult) || 1);
    }
  }

  let totalStake = 0;
  let totalReturn = 0;
  let lightningHit = false;
  let bestLightningMult = 0;
  const winningKeys = [];

  for (const [key, rawStake] of Object.entries(betsMap || {})) {
    const stake = Math.max(0, Number(rawStake) || 0);
    if (stake <= 0) continue;
    totalStake += stake;

    let rawReturn = 0;
    let won = false;

    if (key.startsWith('n:')) {
      const target = key.slice(2);
      if (target === pStr) {
        won = true;
        if (strikeMap.has(pStr)) {
          const lm = strikeMap.get(pStr);
          rawReturn = stake * lm;
          lightningHit = true;
          if (lm > bestLightningMult) bestLightningMult = lm;
        } else {
          rawReturn = stake * (tier.straightPay + 1);
        }
      }
    } else if (key.startsWith('d:') && !isZero) {
      const dz = Number(key.slice(2));
      if ((dz === 1 && pNum >= 1 && pNum <= 12)
        || (dz === 2 && pNum >= 13 && pNum <= 24)
        || (dz === 3 && pNum >= 25 && pNum <= 36)) {
        won = true;
        rawReturn = stake * 3;
      }
    } else if (key.startsWith('c:') && !isZero) {
      const col = Number(key.slice(2));
      const rem = pNum % 3;
      if ((col === 1 && rem === 1) || (col === 2 && rem === 2) || (col === 3 && rem === 0)) {
        won = true;
        rawReturn = stake * 3;
      }
    } else if (isOutsideEvenMoneyKey(key)) {
      if (isZero) {
        if (rule.laPartage && pStr === '0') {
          rawReturn = Math.round(stake * 0.5);
        }
      } else if ((key === 'o:red' && color === 'red')
        || (key === 'o:black' && color === 'black')
        || (key === 'o:even' && pNum % 2 === 0)
        || (key === 'o:odd' && pNum % 2 === 1)
        || (key === 'o:low' && pNum >= 1 && pNum <= 18)
        || (key === 'o:high' && pNum >= 19 && pNum <= 36)) {
        won = true;
        rawReturn = stake * 2;
      }
    }

    if (won) {
      winningKeys.push(key);
      if (rawReturn > stake) {
        totalReturn += stake + Math.round((rawReturn - stake) * vipProfitMult);
      } else {
        totalReturn += rawReturn;
      }
    } else if (rawReturn > 0) {
      totalReturn += rawReturn;
    }
  }

  return {
    totalStake,
    totalReturn,
    netProfit: totalReturn - totalStake,
    lightningHit,
    bestLightningMult,
    winningKeys,
  };
}

function spinMultiWheelRoulette(betsMap, opts = {}) {
  const rule = getRuleById(opts.ruleId);
  const wheelCount = Math.max(1, Number(opts.wheelCount) || 1);
  const lightningId = opts.lightningId || 'classic';
  const randFn = typeof opts.randFn === 'function' ? opts.randFn : csprngInt;
  const order = getWheelOrder(rule.id);

  const wheels = [];
  let totalStake = 0;
  let totalReturn = 0;
  let anyLightningHit = false;
  let peakMult = 0;

  for (let i = 0; i < wheelCount; i++) {
    const pocket = order[randFn(order.length)];
    const strikes = generateLightningStrikes(rule.id, lightningId, randFn);
    if (opts.extraStrikes > 0 && lightningId !== 'classic') {
      const seen = new Set(strikes.map((s) => s.pocket));
      const pool = order.filter((p) => !seen.has(p));
      const tier = getLightningById(lightningId);
      for (let e = 0; e < opts.extraStrikes && pool.length > 0; e++) {
        const pick = pool.splice(randFn(pool.length), 1)[0];
        const m = tier.mults[randFn(tier.mults.length)];
        strikes.push({ pocket: pick, mult: m });
      }
    }
    const ev = evaluateRouletteBets(betsMap, pocket, strikes, {
      ruleId: rule.id,
      lightningId,
      vipProfitMult: opts.vipProfitMult,
    });
    totalStake += ev.totalStake;
    totalReturn += ev.totalReturn;
    if (ev.lightningHit) anyLightningHit = true;
    if (ev.bestLightningMult > peakMult) peakMult = ev.bestLightningMult;
    wheels.push({
      pocket,
      color: getPocketColor(pocket),
      strikes,
      totalReturn: ev.totalReturn,
      lightningHit: ev.lightningHit,
      bestLightningMult: ev.bestLightningMult,
      winningKeys: ev.winningKeys,
    });
  }

  return {
    wheels,
    totalStake,
    totalReturn,
    netProfit: totalReturn - totalStake,
    anyLightningHit,
    peakMult,
  };
}

const SolisRoulette = {
  EUROPEAN_WHEEL,
  AMERICAN_WHEEL,
  RED_NUMBERS,
  RL_RULES,
  RL_WHEEL_COUNTS,
  RL_LIGHTNING_TIERS,
  getRuleById,
  getLightningById,
  getWheelOrder,
  getPocketColor,
  getRouletteDenoms,
  generateLightningStrikes,
  evaluateRouletteBets,
  spinMultiWheelRoulette,
};

export {
  AMERICAN_WHEEL,
  EUROPEAN_WHEEL,
  RED_NUMBERS,
  RL_LIGHTNING_TIERS,
  RL_RULES,
  RL_WHEEL_COUNTS,
  SolisRoulette,
  evaluateRouletteBets,
  generateLightningStrikes,
  getLightningById,
  getPocketColor,
  getRouletteDenoms,
  getRuleById,
  getWheelOrder,
  spinMultiWheelRoulette,
};
