import { csprngInt } from '../math/index.js';

/* =========================================================================
   XIV. GRAND VIP CRAPS — PURE LAYER 0 ENGINE
   Pass/Don't Pass · True 0%-Edge Odds · Place 4–10 · Field · Hardways
   4 Tables: Downtown 3-4-5× · Strip 10× · High-Limit 20× · Fire Bet
   ========================================================================= */

const CR_TABLES = [
  {
    id: 'downtown',
    roman: 'I',
    name: 'Downtown 3-4-5× Odds',
    short: '3-4-5× Odds',
    oddsMode: '345',
    triple12Field: false,
    fireBet: false,
    unlockCost: 0,
    accent: '#34d399',
    desc: 'Classic Vegas table with true 0%-edge 3-4-5× Pass Line Odds.',
  },
  {
    id: 'vegas10x',
    roman: 'II',
    name: 'Vegas Strip 10× Odds',
    short: '10× Odds',
    oddsMode: '10x',
    triple12Field: false,
    fireBet: false,
    unlockCost: 10000,
    accent: '#60a5fa',
    desc: 'Raise your True Odds cap to 10× behind your Pass Line bet!',
  },
  {
    id: 'highlimit',
    roman: 'III',
    name: 'High-Limit 20× · Triple 12',
    short: '20× · 3×12',
    oddsMode: '20x',
    triple12Field: true,
    fireBet: false,
    unlockCost: 120000,
    accent: '#a78bfa',
    desc: '20× True Odds plus Triple Payout (3:1) when 12 hits the Field!',
  },
  {
    id: 'firebet',
    roman: 'IV',
    name: 'Fire Bet & Lightning Dice',
    short: 'Fire Bet',
    oddsMode: '20x',
    triple12Field: true,
    fireBet: true,
    unlockCost: 750000,
    accent: '#fb923c',
    desc: 'Tracks unique Points made (4/5/6 pts = 24/249/999:1) + 1-in-6 Hot Shooter 2×–5×!',
  },
];

const CR_BET_DEFS = {
  pass:     { id: 'pass',     label: 'PASS LINE', group: 'line' },
  dontPass: { id: 'dontPass', label: "DON'T PASS", group: 'line' },
  passOdds: { id: 'passOdds', label: 'PASS ODDS', group: 'odds' },
  place4:   { id: 'place4',   label: 'PLACE 4',   group: 'place', num: 4,  payNum: 9, payDen: 5 },
  place5:   { id: 'place5',   label: 'PLACE 5',   group: 'place', num: 5,  payNum: 7, payDen: 5 },
  place6:   { id: 'place6',   label: 'PLACE 6',   group: 'place', num: 6,  payNum: 7, payDen: 6 },
  place8:   { id: 'place8',   label: 'PLACE 8',   group: 'place', num: 8,  payNum: 7, payDen: 6 },
  place9:   { id: 'place9',   label: 'PLACE 9',   group: 'place', num: 9,  payNum: 7, payDen: 5 },
  place10:  { id: 'place10',  label: 'PLACE 10',  group: 'place', num: 10, payNum: 9, payDen: 5 },
  field:    { id: 'field',    label: 'FIELD',     group: 'oneRoll' },
  hard4:    { id: 'hard4',    label: 'HARD 4',    group: 'hard', num: 4,  mult: 7 },
  hard6:    { id: 'hard6',    label: 'HARD 6',    group: 'hard', num: 6,  mult: 9 },
  hard8:    { id: 'hard8',    label: 'HARD 8',    group: 'hard', num: 8,  mult: 9 },
  hard10:   { id: 'hard10',   label: 'HARD 10',   group: 'hard', num: 10, mult: 7 },
  any7:     { id: 'any7',     label: 'ANY 7',     group: 'oneRoll', mult: 4 },
  yo11:     { id: 'yo11',     label: 'YO 11',     group: 'oneRoll', mult: 15 },
};

const CR_POINT_NUMS = [4, 5, 6, 8, 9, 10];
const CR_PLACE_MAP = { 4: 'place4', 5: 'place5', 6: 'place6', 8: 'place8', 9: 'place9', 10: 'place10' };
const CR_HARD_MAP = { 4: 'hard4', 6: 'hard6', 8: 'hard8', 10: 'hard10' };

function getCrapsTableById(id) {
  return CR_TABLES.find((t) => t.id === id) || CR_TABLES[0];
}

function getCrapsDenoms(bankBreaks = 0) {
  const scale = Math.pow(5, Math.max(0, Math.min(20, Number(bankBreaks) || 0)));
  return [10, 50, 250, 1000, 5000].map((v) => Math.round(v * scale));
}

function getMaxPassOdds(passBet, point, tableId = 'downtown') {
  const pb = Math.max(0, Number(passBet) || 0);
  if (!pb || !CR_POINT_NUMS.includes(point)) return 0;
  const table = getCrapsTableById(tableId);
  if (table.oddsMode === '20x') return pb * 20;
  if (table.oddsMode === '10x') return pb * 10;
  if (point === 4 || point === 10) return pb * 3;
  if (point === 5 || point === 9) return pb * 4;
  return pb * 5; // 6 or 8
}

function rollDice(randFn = csprngInt) {
  const d1 = 1 + randFn(6);
  const d2 = 1 + randFn(6);
  return { d1, d2, sum: d1 + d2, isHard: d1 === d2 };
}

function trueOddsProfit(amount, point) {
  if (point === 4 || point === 10) return amount * 2;
  if (point === 5 || point === 9) return Math.round((amount * 3) / 2);
  return Math.round((amount * 6) / 5);
}

function fireBetMultiplier(uniqueCount) {
  if (uniqueCount >= 6) return 999;
  if (uniqueCount === 5) return 249;
  if (uniqueCount === 4) return 24;
  return 0;
}

function resolveCrapsRoll({ point = 0, bets = {}, firePoints = [], tableId = 'downtown', eventBonusMult = 1 } = {}, roll, randFn = csprngInt) {
  const table = getCrapsTableById(tableId);
  const r = roll || rollDice(randFn);
  const sum = r.sum;
  const isHard = Boolean(r.isHard);
  const isComeOut = !CR_POINT_NUMS.includes(point);
  const boost = Math.max(1, Number(eventBonusMult) || 1);

  const nextBets = {};
  for (const k of Object.keys(CR_BET_DEFS)) {
    const v = Math.max(0, Math.round(Number(bets[k]) || 0));
    if (v > 0) nextBets[k] = v;
  }

  let nextPoint = isComeOut ? 0 : point;
  let nextFirePoints = Array.isArray(firePoints) ? firePoints.slice() : [];
  let totalReturned = 0;
  let totalLost = 0;
  let pointMade = false;
  let sevenOut = false;
  let comeOutWin = false;
  let hardwayHit = false;
  let firePayout = 0;
  let hotMult = 1;
  const details = [];

  if (table.fireBet && randFn(6) === 0) {
    const hotChoices = [2, 2, 3, 3, 5];
    hotMult = hotChoices[randFn(hotChoices.length)];
  }
  const winMult = boost * hotMult;

  // 1. One-roll Field bet
  if (nextBets.field) {
    const amt = nextBets.field;
    delete nextBets.field;
    if (sum === 2) {
      const prof = Math.round(amt * 2 * winMult);
      totalReturned += amt + prof;
      details.push(`Field 2 (2:1) +${prof}`);
    } else if (sum === 12) {
      const rate = table.triple12Field ? 3 : 2;
      const prof = Math.round(amt * rate * winMult);
      totalReturned += amt + prof;
      details.push(`Field 12 (${rate}:1) +${prof}`);
    } else if ([3, 4, 9, 10, 11].includes(sum)) {
      const prof = Math.round(amt * winMult);
      totalReturned += amt + prof;
      details.push(`Field ${sum} +${prof}`);
    } else {
      totalLost += amt;
    }
  }

  // 2. One-roll Prop bets
  if (nextBets.any7) {
    const amt = nextBets.any7;
    delete nextBets.any7;
    if (sum === 7) {
      const prof = Math.round(amt * 4 * winMult);
      totalReturned += amt + prof;
      details.push(`Any 7 (4:1) +${prof}`);
    } else {
      totalLost += amt;
    }
  }

  if (nextBets.yo11) {
    const amt = nextBets.yo11;
    delete nextBets.yo11;
    if (sum === 11) {
      const prof = Math.round(amt * 15 * winMult);
      totalReturned += amt + prof;
      details.push(`Yo 11 (15:1) +${prof}`);
    } else {
      totalLost += amt;
    }
  }

  // 3. Hardways (always working when active unless noted)
  for (const hNum of [4, 6, 8, 10]) {
    const key = CR_HARD_MAP[hNum];
    if (!nextBets[key]) continue;
    const amt = nextBets[key];
    const def = CR_BET_DEFS[key];
    if (sum === hNum && isHard) {
      const prof = Math.round(amt * def.mult * winMult);
      totalReturned += amt + prof;
      delete nextBets[key];
      hardwayHit = true;
      details.push(`Hard ${hNum} (${def.mult}:1) +${prof}`);
    } else if (sum === 7 || (sum === hNum && !isHard)) {
      totalLost += amt;
      delete nextBets[key];
      details.push(`Hard ${hNum} lost`);
    }
  }

  // 4. Place Bets (working during Point phase; OFF on Come-Out except if player wants to keep, standard off on come-out 7/hit)
  if (!isComeOut) {
    if (sum === 7) {
      for (const pNum of CR_POINT_NUMS) {
        const key = CR_PLACE_MAP[pNum];
        if (nextBets[key]) {
          totalLost += nextBets[key];
          delete nextBets[key];
        }
      }
    } else if (CR_PLACE_MAP[sum] && nextBets[CR_PLACE_MAP[sum]]) {
      const key = CR_PLACE_MAP[sum];
      const def = CR_BET_DEFS[key];
      const amt = nextBets[key];
      const prof = Math.round(((amt * def.payNum) / def.payDen) * winMult);
      totalReturned += prof; // place bet stays working on felt unless cleared!
      details.push(`Place ${sum} +${prof}`);
    }
  }

  // 5. Pass Line, Don't Pass & Pass Odds
  if (isComeOut) {
    if (sum === 7 || sum === 11) {
      comeOutWin = true;
      if (nextBets.pass) {
        const amt = nextBets.pass;
        const prof = Math.round(amt * winMult);
        totalReturned += amt + prof;
        delete nextBets.pass;
        details.push(`Pass Line Win +${prof}`);
      }
      if (nextBets.dontPass) {
        totalLost += nextBets.dontPass;
        delete nextBets.dontPass;
      }
    } else if (sum === 2 || sum === 3 || sum === 12) {
      if (nextBets.pass) {
        totalLost += nextBets.pass;
        delete nextBets.pass;
        details.push(`Craps ${sum}!`);
      }
      if (nextBets.dontPass) {
        if (sum === 12) {
          totalReturned += nextBets.dontPass;
          details.push("Don't Pass Push (12)");
        } else {
          const prof = Math.round(nextBets.dontPass * winMult);
          totalReturned += nextBets.dontPass + prof;
          details.push(`Don't Pass Win +${prof}`);
        }
        delete nextBets.dontPass;
      }
    } else {
      nextPoint = sum;
      details.push(`POINT IS ${sum}`);
    }
  } else if (sum === point) {
    pointMade = true;
    if (nextBets.pass) {
      const amt = nextBets.pass;
      const prof = Math.round(amt * winMult);
      totalReturned += amt + prof;
      delete nextBets.pass;
      details.push(`Point ${point} HIT! +${prof}`);
    }
    if (nextBets.passOdds) {
      const amt = nextBets.passOdds;
      const prof = Math.round(trueOddsProfit(amt, point) * winMult);
      totalReturned += amt + prof;
      delete nextBets.passOdds;
      details.push(`True Odds +${prof}`);
    }
    if (nextBets.dontPass) {
      totalLost += nextBets.dontPass;
      delete nextBets.dontPass;
    }
    if (table.fireBet && !nextFirePoints.includes(point)) {
      nextFirePoints.push(point);
      details.push(`🔥 Fire Point ${point} (${nextFirePoints.length}/6)`);
    }
    nextPoint = 0;
  } else if (sum === 7) {
    sevenOut = true;
    if (nextBets.pass) {
      totalLost += nextBets.pass;
      delete nextBets.pass;
    }
    if (nextBets.passOdds) {
      totalLost += nextBets.passOdds;
      delete nextBets.passOdds;
    }
    if (nextBets.dontPass) {
      const amt = nextBets.dontPass;
      const prof = Math.round(amt * winMult);
      totalReturned += amt + prof;
      delete nextBets.dontPass;
      details.push(`Don't Pass Win +${prof}`);
    }
    if (table.fireBet && nextFirePoints.length >= 4) {
      const fMult = fireBetMultiplier(nextFirePoints.length);
      const baseFire = Math.round(getCrapsDenoms(0)[0] * 1);
      firePayout = baseFire * fMult;
      totalReturned += firePayout;
      details.push(`🔥 FIRE BET ${nextFirePoints.length} PTS (${fMult}:1) +${firePayout}`);
    }
    nextFirePoints = [];
    nextPoint = 0;
    if (!details.some((d) => d.includes("Don't Pass"))) details.push('SEVEN OUT!');
  }

  let headline = `Rolled ${sum} (${r.d1} + ${r.d2})`;
  if (pointMade) headline = `POINT ${point} MADE! (${r.d1}+${r.d2})`;
  else if (sevenOut) headline = `SEVEN OUT! (${r.d1}+${r.d2})`;
  else if (comeOutWin) headline = `NATURAL ${sum}! WINNER!`;
  else if (isComeOut && nextPoint > 0) headline = `POINT SET TO ${nextPoint}`;
  if (hotMult > 1 && totalReturned > 0) headline = `⚡ ${hotMult}× HOT SHOOTER · ${headline}`;

  return {
    roll: r,
    nextPoint,
    nextBets,
    nextFirePoints,
    totalReturned,
    totalLost,
    netDelta: totalReturned - totalLost,
    pointMade,
    sevenOut,
    comeOutWin,
    hardwayHit,
    firePayout,
    hotMult,
    headline,
    details,
  };
}

const SolisCraps = {
  CR_BET_DEFS,
  CR_HARD_MAP,
  CR_PLACE_MAP,
  CR_POINT_NUMS,
  CR_TABLES,
  fireBetMultiplier,
  getCrapsDenoms,
  getCrapsTableById,
  getMaxPassOdds,
  resolveCrapsRoll,
  rollDice,
  trueOddsProfit,
};

export {
  CR_BET_DEFS,
  CR_HARD_MAP,
  CR_PLACE_MAP,
  CR_POINT_NUMS,
  CR_TABLES,
  SolisCraps,
  fireBetMultiplier,
  getCrapsDenoms,
  getCrapsTableById,
  getMaxPassOdds,
  resolveCrapsRoll,
  rollDice,
  trueOddsProfit,
};
