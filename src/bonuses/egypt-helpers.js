import { getMeta, hasEmerald, hasMastery, hasRuby, hasSapphire } from '../core/economy.js';
import { state } from '../core/state.js';
import { BIT_B, BIT_G, BIT_R, REG_SET, csprngInt, getHelpers } from '../math/index.js';

function applyFeatureTransformsToGrid(grid, mask, extraWildStrikes = 0, hOverride = null) {
  const h = hOverride || getHelpers(state, getMeta());
  const surgeSet = new Set(), rubySet = new Set();
  if (mask & BIT_G) {
    const upgJ = (state.upg.vesselPower || 0) >= 3;
    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 3; r++) {
        if (grid[c][r] === 'T') { grid[c][r] = 'ANK'; surgeSet.add(`${c},${r}`); }
        else if (upgJ && grid[c][r] === 'J') { grid[c][r] = 'PHX'; surgeSet.add(`${c},${r}`); }
      }
    }
  }
  const strikes = Math.min(3, ((mask & BIT_R) ? h.redStrikes : 0) + extraWildStrikes);
  if (strikes > 0) {
    const reels = [1, 2, 3];
    for (let i = reels.length - 1; i > 0; i--) {
      const j = csprngInt(i + 1);
      const tmp = reels[i]; reels[i] = reels[j]; reels[j] = tmp;
    }
    for (let i = 0; i < strikes; i++) {
      const rc = reels[i], rr = csprngInt(3);
      if (REG_SET.has(grid[rc][rr])) {
        grid[rc][rr] = hasMastery() && csprngInt(4) === 0 ? 'GW' : 'W';
        rubySet.add(`${rc},${rr}`);
      }
    }
  }
  return { surgeSet, rubySet };
}

function applyAstralTripleChain(mask) {
  const rank = state.astral.aTriple || 0;
  if (!rank) return mask;
  const pChain = rank * 140;
  let out = mask;
  const bits = [];
  if (hasSapphire()) bits.push(BIT_B);
  if (hasEmerald()) bits.push(BIT_G);
  if (hasRuby()) bits.push(BIT_R);
  for (const bit of bits) {
    if (!(out & bit) && csprngInt(1000) < pChain) out |= bit;
  }
  return out;
}

function maskToTitle(mask) {
  if (mask === 7) return 'TRIPLE SANCTUM SUPER BONUS!';
  const names = [];
  if (mask & BIT_B) names.push('SAPPHIRE');
  if (mask & BIT_G) names.push('EMERALD');
  if (mask & BIT_R) names.push('RUBY');
  return names.length === 2 ? `${names.join(' + ')} DOUBLE BONUS!` : `${names[0] || 'SOLAR'} FREE SPINS!`;
}

export {
  applyAstralTripleChain,
  applyFeatureTransformsToGrid,
  maskToTitle,
};
