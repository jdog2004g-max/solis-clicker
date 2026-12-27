import { csprngInt, drawMysteryJackpotTier } from '../math/index.js';
import { drawEraOrbPrize, getHoldOrbScale } from './thresholds.js';

/* =========================================================================
   TAILORED 8-ERA HOLD & SPIN SPECIAL BALL REGISTRY, RESOLVER & SVGs
   (Zero <filter> tags in SVGs for strict iOS Safari GPU safety!)
   ========================================================================= */
const ERA_HOLD_SPECIALS = {
  egypt: {
    mysteryName: 'Pharaoh Sarcophagus',
    pool: [
      { id: 'RA_SUNBEAM',    name: 'Ra’s Sunbeam',        weight: 26, beamColor: '#ffe066', actionTag: '×1.6' },
      { id: 'GOLDEN_SCARAB', name: 'Golden Scarab',       weight: 24, beamColor: '#ffd43b', actionTag: '×2' },
      { id: 'PHARAOH_TAX',   name: 'Pharaoh’s Tax',       weight: 20, beamColor: '#f59e0b', actionTag: 'TAX' },
      { id: 'ANKH_REBIRTH',  name: 'Ankh of Rebirth',     weight: 12, beamColor: '#52e3a4', actionTag: '+1L', isLife: true },
      { id: 'MYSTERY_JP',    name: 'Pharaoh Sarcophagus', weight: 18, beamColor: '#f0abfc', actionTag: '?' },
    ],
  },
  greece: {
    mysteryName: 'Pandora’s Urn',
    pool: [
      { id: 'POSEIDON_TRIDENT', name: 'Poseidon’s Trident', weight: 26, beamColor: '#38bdf8', actionTag: '×1.5' },
      { id: 'WHIRLPOOL_VORTEX', name: 'Whirlpool Vortex',   weight: 22, beamColor: '#22d3ee', actionTag: 'SWIRL' },
      { id: 'ZEUS_BOLT',        name: 'Zeus Bolt',          weight: 22, beamColor: '#a5f3fc', actionTag: '×2' },
      { id: 'AMBROSIA_SHELL',   name: 'Ambrosia Shell',     weight: 12, beamColor: '#6ee7b7', actionTag: '+1L', isLife: true },
      { id: 'MYSTERY_JP',       name: 'Pandora’s Urn',      weight: 18, beamColor: '#f0abfc', actionTag: '?' },
    ],
  },
  rome: {
    mysteryName: 'Imperial Vault',
    pool: [
      { id: 'CENTURION_TAX',  name: 'Centurion Collector', weight: 24, beamColor: '#f87171', actionTag: 'TAX' },
      { id: 'GLADIATOR_DUEL', name: 'Gladiator Duel Coin', weight: 22, beamColor: '#fb923c', actionTag: '×2' },
      { id: 'LEGION_BANNER',  name: 'Legion Banner',       weight: 20, beamColor: '#fde047', actionTag: '×1.6' },
      { id: 'EMPEROR_LAUREL', name: 'Emperor’s Laurel',    weight: 16, beamColor: '#facc15', actionTag: '+PAID' },
      { id: 'MYSTERY_JP',     name: 'Imperial Vault',      weight: 18, beamColor: '#f0abfc', actionTag: '?' },
    ],
  },
  norse: {
    mysteryName: 'Odin’s Rune Stone',
    pool: [
      { id: 'MJOLNIR_HAMMER',  name: 'Mjolnir Hammer',   weight: 26, beamColor: '#38bdf8', actionTag: '×1.75' },
      { id: 'LOKI_MIMIC',      name: 'Loki Mimic',       weight: 22, beamColor: '#34d399', actionTag: 'CLONE' },
      { id: 'ODIN_RAVEN',      name: 'Odin’s Raven',     weight: 22, beamColor: '#a78bfa', actionTag: 'EDGE' },
      { id: 'VALKYRIE_SHIELD', name: 'Valkyrie Shield',  weight: 12, beamColor: '#6ee7b7', actionTag: '+1L', isLife: true },
      { id: 'MYSTERY_JP',      name: 'Odin’s Rune Stone',weight: 18, beamColor: '#f0abfc', actionTag: '?' },
    ],
  },
  camelot: {
    mysteryName: 'Holy Grail',
    pool: [
      { id: 'FIRE_DRAGON',      name: 'Fire Dragon',      weight: 26, beamColor: '#fb923c', actionTag: '×1.85' },
      { id: 'EXCALIBUR_CLEAVE', name: 'Excalibur Cleave', weight: 22, beamColor: '#fde047', actionTag: '×1.75' },
      { id: 'MERLIN_CHALICE',   name: 'Merlin’s Chalice', weight: 22, beamColor: '#60a5fa', actionTag: 'SIP' },
      { id: 'KNIGHT_OATH',      name: 'Knight’s Oath',    weight: 12, beamColor: '#6ee7b7', actionTag: '+1L', isLife: true },
      { id: 'MYSTERY_JP',       name: 'Holy Grail',       weight: 18, beamColor: '#f0abfc', actionTag: '?' },
    ],
  },
  industrial: {
    mysteryName: 'Brass Safe',
    pool: [
      { id: 'HYDRAULIC_PISTON', name: 'Hydraulic Piston', weight: 28, beamColor: '#fbbf24', actionTag: '×1.6' },
      { id: 'MOLTEN_CRUCIBLE',  name: 'Molten Crucible',  weight: 28, beamColor: '#f97316', actionTag: '×1.7' },
      { id: 'STEAM_DYNAMO',     name: 'Steam Dynamo',     weight: 26, beamColor: '#38bdf8', actionTag: '+ALL' },
      { id: 'MYSTERY_JP',       name: 'Brass Safe',       weight: 18, beamColor: '#f0abfc', actionTag: '?' },
    ],
  },
  wwii: {
    mysteryName: 'Enigma Crate',
    pool: [
      { id: 'BATTLESHIP_SALVO', name: 'Battleship Salvo', weight: 36, beamColor: '#86efac', actionTag: '×1.75' },
      { id: 'RADAR_TARGETER',   name: 'Radar Targeter',   weight: 30, beamColor: '#4ade80', actionTag: '×2 MAX' },
      { id: 'PARACHUTE_SUPPLY', name: 'Parachute Supply', weight: 16, beamColor: '#6ee7b7', actionTag: '+1L', isLife: true },
      { id: 'MYSTERY_JP',       name: 'Enigma Crate',     weight: 18, beamColor: '#f0abfc', actionTag: '?' },
    ],
  },
  apollo: {
    mysteryName: 'Lunar Monolith',
    pool: [
      { id: 'SATURN_THRUSTER', name: 'Saturn V Thruster', weight: 26, beamColor: '#fbbf24', actionTag: '×1.65' },
      { id: 'DOCKING_MODULE',  name: 'Docking Module',    weight: 22, beamColor: '#38bdf8', actionTag: 'DOCK' },
      { id: 'SOLAR_ARRAY',     name: 'Solar Array',       weight: 22, beamColor: '#fde047', actionTag: 'CLONE' },
      { id: 'ORBITAL_BEACON',  name: 'Orbital Beacon',    weight: 12, beamColor: '#5cf5a4', actionTag: '+1L', isLife: true },
      { id: 'MYSTERY_JP',      name: 'Lunar Monolith',    weight: 18, beamColor: '#f0abfc', actionTag: '?' },
    ],
  },
  modern: {
    mysteryName: 'Hardware Wallet',
    pool: [
      { id: 'OVERCLOCK',      name: 'Overclock',       weight: 26, beamColor: '#38bdf8', actionTag: '×1.6' },
      { id: 'AI_CLONE',       name: 'AI Clone',        weight: 22, beamColor: '#c084fc', actionTag: 'CLONED' },
      { id: 'CLOUD_SYNC',     name: 'Cloud Sync',      weight: 22, beamColor: '#60f5ff', actionTag: '+SYNC' },
      { id: 'BACKUP_BATTERY', name: 'Backup Battery',  weight: 12, beamColor: '#34d399', actionTag: '+1L', isLife: true },
      { id: 'MYSTERY_JP',     name: 'Hardware Wallet', weight: 18, beamColor: '#ffe066', actionTag: '?' },
    ],
  },
};

function drawEraHoldSpecial(eraId, allowLife = true) {
  const cfg = ERA_HOLD_SPECIALS[eraId] || ERA_HOLD_SPECIALS.egypt;
  const pool = allowLife ? cfg.pool : cfg.pool.filter((x) => !x.isLife);
  let totalW = 0;
  for (const s of pool) totalW += s.weight;
  let r = csprngInt(totalW);
  for (const s of pool) {
    if (r < s.weight) return s;
    r -= s.weight;
  }
  return pool[0];
}

function _pickRandomKeys(keys, maxN) {
  const copy = keys.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = csprngInt(i + 1);
    const t = copy[i]; copy[i] = copy[j]; copy[j] = t;
  }
  return copy.slice(0, Math.min(maxN, copy.length));
}

function _nearestKeys(keys, srcCol, srcRow, maxN) {
  return keys
    .slice()
    .sort((a, b) => {
      const [ac, ar] = a.split(',').map(Number);
      const [bc, br] = b.split(',').map(Number);
      const da = (ac - srcCol) * (ac - srcCol) + (ar - srcRow) * (ar - srcRow);
      const db = (bc - srcCol) * (bc - srcCol) + (br - srcRow) * (br - srcRow);
      return da - db;
    })
    .slice(0, Math.min(maxN, keys.length));
}

function resolveEraHoldSpecial(eraId, special, srcCol, srcRow, cols, rows, lockedMap, stake, h, livesState, jpTable, progMults) {
  const selfKey = `${srcCol},${srcRow}`;
  const allKeys = Object.keys(lockedMap).filter((k) => k !== selfKey);
  const stdKeys = allKeys.filter((k) => !lockedMap[k].specialId && !lockedMap[k].tier);
  const hsScale = getHoldOrbScale(eraId);
  const baseUnit = stake * (h.orbCrownMult || 1) * hsScale;
  const beamColor = special.beamColor || '#ffe066';
  const id = special.id;
  let targets = [];
  let val = baseUnit * 4.5;
  let tier = null;
  let mysteryTier = null;
  let actionTag = special.actionTag || 'BOOST';
  let hudMsg = `${special.name.toUpperCase()}!`;
  let soundKind = 'win';

  if (id === 'MYSTERY_JP') {
    mysteryTier = drawMysteryJackpotTier(h.hasMastery);
    tier = mysteryTier;
    const superBoost = (h.rel && h.rel.rSuperKey && (tier === 'GRAND' || tier === 'SUPER')) ? 1.5 : 1.0;
    const seed = ((jpTable && jpTable[tier] ? jpTable[tier].seed : 25) * superBoost);
    const progBonus = progMults ? (progMults[tier] || 0) : 0;
    if (progMults && progBonus > 0) progMults[tier] = 0;
    val = (seed + progBonus) * (h.jackpotMult || 1) * hsScale * stake;
    hudMsg = `${special.name.toUpperCase()} REVEALS ${tier}!`;
    soundKind = 'mystery';
  } else if (special.isLife) {
    livesState.maxLives = Math.min(5, (livesState.maxLives || 3) + 1);
    val = baseUnit * 4;
    hudMsg = `${special.name.toUpperCase()}! MAX RESPINS → ${livesState.maxLives}!`;
    soundKind = 'life';
  } else if (id === 'RA_SUNBEAM' || id === 'HYDRAULIC_PISTON' || id === 'OVERCLOCK') {
    const mult = 1.6;
    const rowKeys = allKeys.filter((k) => Number(k.split(',')[1]) === srcRow);
    targets = rowKeys.length ? rowKeys : _pickRandomKeys(allKeys, 3);
    for (const tk of targets) lockedMap[tk].val *= mult;
    val = baseUnit * 4.5;
    actionTag = '×1.6';
    hudMsg = `${special.name.toUpperCase()}! BOOSTED ${targets.length} IN ROW ×1.6!`;
    soundKind = id === 'HYDRAULIC_PISTON' ? 'piston' : id === 'OVERCLOCK' ? 'laser' : 'beam';
  } else if (id === 'GOLDEN_SCARAB' || id === 'ZEUS_BOLT' || id === 'GLADIATOR_DUEL') {
    const maxTargets = id === 'GLADIATOR_DUEL' ? 2 : 3;
    const pool = stdKeys.length ? stdKeys : allKeys;
    targets = _pickRandomKeys(pool, maxTargets);
    for (const tk of targets) lockedMap[tk].val *= 2;
    val = baseUnit * 3.8;
    actionTag = '×2';
    hudMsg = `${special.name.toUpperCase()}! DOUBLED ${targets.length} ORBS!`;
    soundKind = id === 'GLADIATOR_DUEL' ? 'clash' : 'laser';
  } else if (id === 'PHARAOH_TAX' || id === 'CENTURION_TAX' || id === 'DOCKING_MODULE') {
    const pct = id === 'PHARAOH_TAX' ? 0.75 : 0.70;
    const pool = stdKeys.length ? stdKeys : allKeys;
    targets = pool.slice();
    const scooped = targets.reduce((a, tk) => a + (lockedMap[tk].val || 0), 0) * pct;
    val = Math.max(baseUnit * 4, scooped);
    actionTag = 'SCOOP';
    hudMsg = `${special.name.toUpperCase()}! COLLECTED ${Math.round(pct * 100)}% OF ${targets.length} ORBS!`;
    soundKind = id === 'DOCKING_MODULE' ? 'laser' : 'collect';
  } else if (id === 'POSEIDON_TRIDENT') {
    const rowKeys = allKeys.filter((k) => Number(k.split(',')[1]) === srcRow);
    targets = rowKeys.length ? rowKeys : _pickRandomKeys(allKeys, 3);
    for (const tk of targets) lockedMap[tk].val *= 1.5;
    const scoop = allKeys.reduce((a, tk) => a + (lockedMap[tk].val || 0), 0) * 0.40;
    val = Math.max(baseUnit * 4, scoop);
    actionTag = '×1.5';
    hudMsg = `POSEIDON’S TRIDENT! ROW ×1.5 & SCOOPED 40%!`;
    soundKind = 'wave';
  } else if (id === 'WHIRLPOOL_VORTEX' || id === 'MERLIN_CHALICE') {
    const adj = allKeys.filter((k) => {
      const [c, r] = k.split(',').map(Number);
      return Math.abs(c - srcCol) <= 1 && Math.abs(r - srcRow) <= 1;
    });
    targets = adj.length ? adj : _nearestKeys(allKeys, srcCol, srcRow, 2);
    const absorbed = targets.reduce((a, tk) => a + (lockedMap[tk].val || 0), 0);
    val = Math.max(baseUnit * 4.5, absorbed);
    actionTag = 'ABSORB';
    hudMsg = `${special.name.toUpperCase()}! ABSORBED ${targets.length} NEIGHBORS!`;
    soundKind = 'collect';
  } else if (id === 'LEGION_BANNER' || id === 'SATURN_THRUSTER') {
    const mult = id === 'SATURN_THRUSTER' ? 1.65 : 1.6;
    const colKeys = allKeys.filter((k) => Number(k.split(',')[0]) === srcCol);
    targets = colKeys.length ? colKeys : _pickRandomKeys(allKeys, 3);
    for (const tk of targets) lockedMap[tk].val *= mult;
    val = baseUnit * 4.5;
    actionTag = `×${mult}`;
    hudMsg = `${special.name.toUpperCase()}! COLUMN ${srcCol + 1} BOOSTED ×${mult}!`;
    soundKind = id === 'SATURN_THRUSTER' ? 'rocket' : 'clash';
  } else if (id === 'EMPEROR_LAUREL') {
    const payAmt = baseUnit * 4.5;
    const adj = allKeys.filter((k) => {
      const [c, r] = k.split(',').map(Number);
      return Math.abs(c - srcCol) <= 1 && Math.abs(r - srcRow) <= 1;
    });
    targets = adj.length ? adj : _nearestKeys(allKeys, srcCol, srcRow, 3);
    for (const tk of targets) lockedMap[tk].val += payAmt;
    val = payAmt;
    actionTag = '+PAID';
    hudMsg = `EMPEROR’S LAUREL! PAID +${targets.length} ADJACENT COINS!`;
    soundKind = 'crucible';
  } else if (id === 'MJOLNIR_HAMMER') {
    const cross = allKeys.filter((k) => {
      const [c, r] = k.split(',').map(Number);
      return c === srcCol || r === srcRow;
    });
    targets = cross.length ? cross : _nearestKeys(allKeys, srcCol, srcRow, 4);
    for (const tk of targets) lockedMap[tk].val *= 1.75;
    val = baseUnit * 4.8;
    actionTag = '×1.75';
    hudMsg = `MJOLNIR HAMMER! + CROSS SMASHED ${targets.length} ORBS ×1.75!`;
    soundKind = 'piston';
  } else if (id === 'LOKI_MIMIC' || id === 'SOLAR_ARRAY' || id === 'AI_CLONE') {
    let maxKey = null, maxVal = 0;
    for (const k of allKeys) {
      const v = lockedMap[k].val || 0;
      if (v > maxVal) { maxVal = v; maxKey = k; }
    }
    targets = maxKey ? [maxKey] : [];
    val = Math.max(baseUnit * 5, maxVal);
    actionTag = 'CLONED';
    hudMsg = `${special.name.toUpperCase()}! CLONED HIGHEST ORB ON BOARD!`;
    soundKind = 'laser';
  } else if (id === 'ODIN_RAVEN') {
    const edges = allKeys.filter((k) => {
      const [c, r] = k.split(',').map(Number);
      return c === 0 || c === cols - 1 || r === 0 || r === rows - 1;
    });
    targets = edges.length ? edges : allKeys.slice();
    const scooped = targets.reduce((a, tk) => a + (lockedMap[tk].val || 0), 0) * 0.85;
    val = Math.max(baseUnit * 4.5, scooped);
    actionTag = 'SCOOP';
    hudMsg = `ODIN’S RAVEN! SCOOPED 85% OF ${targets.length} EDGE ORBS!`;
    soundKind = 'collect';
  } else if (id === 'FIRE_DRAGON') {
    const rowKeys = allKeys.filter((k) => Number(k.split(',')[1]) === srcRow);
    const colKeys = allKeys.filter((k) => Number(k.split(',')[0]) === srcCol);
    const useRow = rowKeys.length > colKeys.length ? true : (colKeys.length > rowKeys.length ? false : (csprngInt(2) === 0));
    targets = useRow ? rowKeys : colKeys;
    if (!targets.length) targets = _pickRandomKeys(allKeys, 3);
    for (const tk of targets) lockedMap[tk].val *= 1.85;
    val = baseUnit * 5;
    actionTag = '×1.85';
    hudMsg = `FIRE DRAGON! TORCHED ${useRow ? 'ROW' : 'COLUMN'} (${targets.length}) ×1.85!`;
    soundKind = 'dragon';
  } else if (id === 'EXCALIBUR_CLEAVE') {
    const diag = allKeys.filter((k) => {
      const [c, r] = k.split(',').map(Number);
      return Math.abs(c - srcCol) === Math.abs(r - srcRow);
    });
    targets = diag.length ? diag : _nearestKeys(allKeys, srcCol, srcRow, 3);
    for (const tk of targets) lockedMap[tk].val *= 1.75;
    val = baseUnit * 4.8;
    actionTag = '×1.75';
    hudMsg = `EXCALIBUR CLEAVE! SLASHED X (${targets.length}) ×1.75!`;
    soundKind = 'clash';
  } else if (id === 'MOLTEN_CRUCIBLE') {
    const adj = allKeys.filter((k) => {
      const [c, r] = k.split(',').map(Number);
      return Math.abs(c - srcCol) <= 1 && Math.abs(r - srcRow) <= 1;
    });
    targets = adj.length ? _pickRandomKeys(adj, 4) : _nearestKeys(allKeys, srcCol, srcRow, 4);
    for (const tk of targets) lockedMap[tk].val *= 1.7;
    val = baseUnit * 5;
    actionTag = '×1.7';
    hudMsg = `MOLTEN CRUCIBLE! POURED GOLD ON ${targets.length} BARS ×1.7!`;
    soundKind = 'crucible';
  } else if (id === 'STEAM_DYNAMO' || id === 'CLOUD_SYNC') {
    const payAmt = baseUnit * 3.2;
    targets = allKeys.slice();
    for (const tk of targets) lockedMap[tk].val += payAmt;
    val = payAmt;
    actionTag = id === 'CLOUD_SYNC' ? '+SYNC' : '+ALL';
    hudMsg = `${special.name.toUpperCase()}! PAID EVERY LOCKED ORB (${targets.length})!`;
    soundKind = id === 'CLOUD_SYNC' ? 'laser' : 'piston';
  } else if (id === 'BATTLESHIP_SALVO') {
    targets = _pickRandomKeys(allKeys, 4);
    for (const tk of targets) lockedMap[tk].val *= 1.75;
    val = baseUnit * 5;
    actionTag = '×1.75';
    hudMsg = `BATTLESHIP SALVO! STRUCK ${targets.length} BONDS ×1.75!`;
    soundKind = 'salvo';
  } else if (id === 'RADAR_TARGETER') {
    let maxKey = null, maxVal = 0;
    for (const k of allKeys) {
      const v = lockedMap[k].val || 0;
      if (v > maxVal) { maxVal = v; maxKey = k; }
    }
    if (maxKey) {
      lockedMap[maxKey].val *= 2;
      targets = [maxKey];
    }
    val = baseUnit * 4.5;
    actionTag = '×2 MAX';
    hudMsg = `RADAR TARGETER! LOCKED & DOUBLED HIGHEST WAR BOND!`;
    soundKind = 'radar';
  }

  return {
    item: {
      val: Number.isFinite(val) ? val : baseUnit * 4,
      tier,
      specialId: id,
      beamColor,
      mysteryTier,
      mod: id === 'MYSTERY_JP' ? 'MYSTERY_JP' : null,
    },
    targets,
    beamColor,
    actionTag,
    hudMsg,
    soundKind,
    mysteryTier,
  };
}

function getEraHoldSpecialSVG(eraId, specialId) {
  if (specialId === 'MYSTERY_JP') {
    const styles = {
      egypt:      { bg: '#5c3c0e', stroke: '#ffe484', motif: '<path d="M36,24 L64,24 L69,48 L60,78 L40,78 L31,48 Z" fill="#b47518" stroke="#fff3b0" stroke-width="2.4"/><line x1="34" y1="38" x2="66" y2="38" stroke="#fff3b0" stroke-width="2"/><line x1="36" y1="54" x2="64" y2="54" stroke="#fff3b0" stroke-width="2"/>' },
      greece:     { bg: '#164572', stroke: '#93c5fd', motif: '<ellipse cx="50" cy="54" rx="20" ry="22" fill="#1d4ed8" stroke="#e0f2fe" stroke-width="2.4"/><rect x="38" y="24" width="24" height="9" rx="3" fill="#dbeafe" stroke="#93c5fd" stroke-width="1.8"/><path d="M30,44 Q19,40 24,56 Q27,60 32,56" fill="none" stroke="#bae6fd" stroke-width="2.4"/><path d="M70,44 Q81,40 76,56 Q73,60 68,56" fill="none" stroke="#bae6fd" stroke-width="2.4"/>' },
      rome:       { bg: '#6e141c', stroke: '#fcd34d', motif: '<rect x="24" y="26" width="52" height="48" rx="7" fill="#7f1d1d" stroke="#fde047" stroke-width="2.8"/><circle cx="50" cy="50" r="16" fill="#450a0a" stroke="#fcd34d" stroke-width="2.4"/>' },
      norse:      { bg: '#123e4a', stroke: '#6ee7b7', motif: '<polygon points="50,16 74,30 68,78 32,78 26,30" fill="#1e3a4c" stroke="#6ee7b7" stroke-width="2.6"/><path d="M50,28 L50,68 M38,40 L50,28 L62,40" fill="none" stroke="#a7f3d0" stroke-width="2.4"/>' },
      camelot:    { bg: '#5a1420', stroke: '#fde047', motif: '<path d="M30,24 L70,24 L62,48 Q50,60 38,48 Z" fill="#eab308" stroke="#fef08a" stroke-width="2.4"/><rect x="46" y="54" width="8" height="16" fill="#eab308"/><rect x="34" y="70" width="32" height="8" rx="3" fill="#facc15" stroke="#fef08a" stroke-width="1.8"/>' },
      industrial: { bg: '#4a2c10', stroke: '#fbbf24', motif: '<rect x="24" y="24" width="52" height="52" rx="6" fill="#291a0d" stroke="#fbbf24" stroke-width="3"/><circle cx="50" cy="50" r="17" fill="#78350f" stroke="#fde68a" stroke-width="2.4"/>' },
      wwii:       { bg: '#1a3822', stroke: '#86efac', motif: '<rect x="22" y="26" width="56" height="48" rx="5" fill="#14291a" stroke="#86efac" stroke-width="2.8"/><line x1="22" y1="40" x2="78" y2="40" stroke="#4ade80" stroke-width="2"/><line x1="22" y1="60" x2="78" y2="60" stroke="#4ade80" stroke-width="2"/>' },
      apollo:     { bg: '#0c1f3d', stroke: '#60f5ff', motif: '<rect x="32" y="16" width="36" height="68" rx="4" fill="#0f172a" stroke="#7dd3fc" stroke-width="2.8"/><line x1="38" y1="24" x2="62" y2="24" stroke="#5cf5a4" stroke-width="2"/>' },
      modern:     { bg: '#0f172a', stroke: '#38bdf8', motif: '<rect x="24" y="30" width="52" height="42" rx="7" fill="#1e293b" stroke="#a78bfa" stroke-width="2.8"/><rect x="30" y="38" width="16" height="12" rx="2" fill="#38bdf8"/><circle cx="64" cy="48" r="6" fill="#34d399"/>' },
    };
    const st = styles[eraId] || styles.egypt;
    return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="${st.bg}" stroke="${st.stroke}" stroke-width="3" stroke-dasharray="7 4"/>${st.motif}<text x="50" y="61" text-anchor="middle" fill="#fff8c4" font-family="Georgia,serif" font-weight="900" font-size="34">?</text></svg>`;
  }

  const icons = {
    RA_SUNBEAM:       '<circle cx="50" cy="50" r="42" fill="#4a2b06" stroke="#ffe066" stroke-width="3"/><circle cx="50" cy="50" r="18" fill="#fbbf24" stroke="#fff7cc" stroke-width="2.4"/><path d="M50,14 L50,26 M50,74 L50,86 M14,50 L26,50 M74,50 L86,50 M24,24 L33,33 M67,67 L76,76 M76,24 L67,33 M33,67 L24,76" stroke="#ffe066" stroke-width="3.6" stroke-linecap="round"/>',
    GOLDEN_SCARAB:    '<circle cx="50" cy="50" r="42" fill="#3b2306" stroke="#ffd43b" stroke-width="3"/><path d="M50,42 C32,26 16,28 16,42 C24,52 38,54 50,52 Z" fill="#fef08a" stroke="#92400e" stroke-width="2"/><path d="M50,42 C68,26 84,28 84,42 C76,52 62,54 50,52 Z" fill="#fef08a" stroke="#92400e" stroke-width="2"/><ellipse cx="50" cy="52" rx="14" ry="20" fill="#d97706" stroke="#fff7cc" stroke-width="2.2"/><circle cx="50" cy="27" r="7" fill="#fde047"/>',
    PHARAOH_TAX:      '<circle cx="50" cy="50" r="42" fill="#451a03" stroke="#f59e0b" stroke-width="3"/><polygon points="28,70 72,70 64,28 50,18 36,28" fill="#b45309" stroke="#fde68a" stroke-width="2.4"/><path d="M35,38 L65,38 M32,50 L68,50 M30,62 L70,62" stroke="#fcd34d" stroke-width="2.6"/><circle cx="50" cy="28" r="5" fill="#fef08a"/>',
    ANKH_REBIRTH:     '<circle cx="50" cy="50" r="42" fill="#064e3b" stroke="#6ee7b7" stroke-width="3"/><ellipse cx="50" cy="34" rx="12" ry="15" fill="none" stroke="#a7f3d0" stroke-width="5"/><line x1="30" y1="52" x2="70" y2="52" stroke="#a7f3d0" stroke-width="5" stroke-linecap="round"/><line x1="50" y1="48" x2="50" y2="79" stroke="#a7f3d0" stroke-width="5" stroke-linecap="round"/>',
    POSEIDON_TRIDENT: '<circle cx="50" cy="50" r="42" fill="#0c2d52" stroke="#38bdf8" stroke-width="3"/><path d="M50,18 L50,80 M30,28 L30,44 Q30,54 50,54 Q70,54 70,44 L70,28" fill="none" stroke="#bae6fd" stroke-width="4.4" stroke-linecap="round"/><polygon points="50,14 56,28 44,28" fill="#e0f2fe"/><polygon points="30,20 35,32 25,32" fill="#7dd3fc"/><polygon points="70,20 75,32 65,32" fill="#7dd3fc"/>',
    WHIRLPOOL_VORTEX: '<circle cx="50" cy="50" r="42" fill="#083344" stroke="#22d3ee" stroke-width="3"/><path d="M50,24 A26,26 0 1,1 26,58 A17,17 0 1,1 58,42 A9,9 0 1,1 44,50" fill="none" stroke="#a5f3fc" stroke-width="4.2" stroke-linecap="round"/><circle cx="50" cy="50" r="5" fill="#ffffff"/>',
    ZEUS_BOLT:        '<circle cx="50" cy="50" r="42" fill="#172554" stroke="#a5f3fc" stroke-width="3"/><polygon points="56,14 30,52 49,52 41,84 72,44 52,44" fill="#fef08a" stroke="#e0f2fe" stroke-width="2.2"/>',
    AMBROSIA_SHELL:   '<circle cx="50" cy="50" r="42" fill="#064e3b" stroke="#6ee7b7" stroke-width="3"/><path d="M22,64 Q50,18 78,64 Q50,76 22,64 Z" fill="#10b981" stroke="#d1fae5" stroke-width="2.4"/><path d="M50,26 L50,68 M36,34 L46,66 M64,34 L54,66" stroke="#a7f3d0" stroke-width="2"/><circle cx="50" cy="58" r="8" fill="#fff8cc"/>',
    CENTURION_TAX:    '<circle cx="50" cy="50" r="42" fill="#450a0a" stroke="#f87171" stroke-width="3"/><path d="M28,34 Q50,14 72,34 L70,60 Q50,80 30,60 Z" fill="#b91c1c" stroke="#fde047" stroke-width="2.6"/><path d="M50,26 L54,44 L70,44 L56,54 L60,68 L50,58 L40,68 L44,54 L30,44 L46,44 Z" fill="#fde047"/>',
    GLADIATOR_DUEL:   '<circle cx="50" cy="50" r="42" fill="#431407" stroke="#fb923c" stroke-width="3"/><line x1="24" y1="74" x2="74" y2="24" stroke="#f1f5f9" stroke-width="5" stroke-linecap="round"/><line x1="76" y1="74" x2="26" y2="24" stroke="#f1f5f9" stroke-width="5" stroke-linecap="round"/><circle cx="50" cy="50" r="10" fill="#fbbf24" stroke="#7c2d12" stroke-width="2"/>',
    LEGION_BANNER:    '<circle cx="50" cy="50" r="42" fill="#422006" stroke="#fde047" stroke-width="3"/><line x1="36" y1="20" x2="36" y2="82" stroke="#fcd34d" stroke-width="4"/><polygon points="36,24 76,34 68,48 76,60 36,54" fill="#dc2626" stroke="#fde047" stroke-width="2.2"/><circle cx="54" cy="41" r="6" fill="#fde047"/>',
    EMPEROR_LAUREL:   '<circle cx="50" cy="50" r="42" fill="#3f2b06" stroke="#facc15" stroke-width="3"/><path d="M32,68 Q16,44 36,24 M68,68 Q84,44 64,24" fill="none" stroke="#fde047" stroke-width="5.2" stroke-linecap="round"/><polygon points="50,30 62,50 50,68 38,50" fill="#fef08a" stroke="#92400e" stroke-width="2"/>',
    MJOLNIR_HAMMER:   '<circle cx="50" cy="50" r="42" fill="#0c263a" stroke="#38bdf8" stroke-width="3"/><rect x="24" y="24" width="52" height="28" rx="5" fill="#94a3b8" stroke="#e0f2fe" stroke-width="2.6"/><rect x="44" y="52" width="12" height="28" rx="3" fill="#78350f" stroke="#fde68a" stroke-width="2"/><polygon points="48,30 40,44 52,44 48,50 60,36 48,36" fill="#38bdf8"/>',
    LOKI_MIMIC:       '<circle cx="50" cy="50" r="42" fill="#052e16" stroke="#34d399" stroke-width="3"/><rect x="24" y="28" width="32" height="36" rx="6" fill="#10b981" stroke="#a7f3d0" stroke-width="2.2"/><rect x="44" y="38" width="32" height="36" rx="6" fill="#047857" stroke="#fde047" stroke-width="2.4"/><path d="M54,48 L66,48 M60,42 L60,54" stroke="#fef08a" stroke-width="3" stroke-linecap="round"/>',
    ODIN_RAVEN:       '<circle cx="50" cy="50" r="42" fill="#2e1065" stroke="#a78bfa" stroke-width="3"/><path d="M18,52 Q36,24 50,38 Q64,24 82,52 Q66,48 56,64 L50,56 L44,64 Q34,48 18,52 Z" fill="#1e1b4b" stroke="#c4b5fd" stroke-width="2.6"/><circle cx="50" cy="40" r="4" fill="#fde047"/>',
    VALKYRIE_SHIELD:  '<circle cx="50" cy="50" r="42" fill="#064e3b" stroke="#6ee7b7" stroke-width="3"/><circle cx="50" cy="50" r="24" fill="#0f766e" stroke="#fde047" stroke-width="3.2"/><path d="M50,26 L50,74 M26,50 L74,50" stroke="#a7f3d0" stroke-width="2.6"/><circle cx="50" cy="50" r="8" fill="#fde047"/>',
    FIRE_DRAGON:      '<circle cx="50" cy="50" r="42" fill="#450a0a" stroke="#fb923c" stroke-width="3"/><path d="M50,18 Q74,40 66,64 Q58,78 50,78 Q38,78 32,62 Q26,42 50,18 Z" fill="#ea580c" stroke="#fde047" stroke-width="2.4"/><path d="M50,38 Q60,52 54,68 Q48,74 44,64 Q40,52 50,38 Z" fill="#fef08a"/>',
    EXCALIBUR_CLEAVE: '<circle cx="50" cy="50" r="42" fill="#1e293b" stroke="#fde047" stroke-width="3"/><polygon points="50,14 58,32 55,60 45,60 42,32" fill="#e0f2fe" stroke="#fde047" stroke-width="2.2"/><rect x="30" y="58" width="40" height="8" rx="3" fill="#eab308"/><rect x="46" y="66" width="8" height="16" rx="2" fill="#991b1b"/>',
    MERLIN_CHALICE:   '<circle cx="50" cy="50" r="42" fill="#172554" stroke="#60a5fa" stroke-width="3"/><path d="M28,26 L72,26 L62,50 Q50,62 38,50 Z" fill="#3b82f6" stroke="#dbeafe" stroke-width="2.4"/><rect x="46" y="54" width="8" height="16" fill="#93c5fd"/><rect x="32" y="70" width="36" height="8" rx="3" fill="#60a5fa"/><circle cx="50" cy="36" r="6" fill="#fef08a"/>',
    KNIGHT_OATH:      '<circle cx="50" cy="50" r="42" fill="#064e3b" stroke="#6ee7b7" stroke-width="3"/><path d="M50,20 L74,30 L70,58 Q50,78 50,78 Q50,78 30,58 L26,30 Z" fill="#047857" stroke="#fde047" stroke-width="2.6"/><path d="M50,32 L50,64 M36,46 L64,46" stroke="#fef08a" stroke-width="4.2" stroke-linecap="round"/>',
    HYDRAULIC_PISTON: '<circle cx="50" cy="50" r="42" fill="#331e0a" stroke="#fbbf24" stroke-width="3"/><rect x="20" y="36" width="60" height="28" rx="5" fill="#92400e" stroke="#fde68a" stroke-width="2.6"/><rect x="36" y="20" width="28" height="16" rx="3" fill="#d97706" stroke="#fff3c4" stroke-width="2"/><rect x="36" y="64" width="28" height="16" rx="3" fill="#d97706" stroke="#fff3c4" stroke-width="2"/>',
    MOLTEN_CRUCIBLE:  '<circle cx="50" cy="50" r="42" fill="#431407" stroke="#f97316" stroke-width="3"/><path d="M24,34 L76,34 L66,74 L34,74 Z" fill="#7c2d12" stroke="#fdba74" stroke-width="2.6"/><path d="M30,40 Q50,22 70,40 Z" fill="#fde047"/><circle cx="44" cy="30" r="4" fill="#fff7cc"/>',
    STEAM_DYNAMO:     '<circle cx="50" cy="50" r="42" fill="#0c2a42" stroke="#38bdf8" stroke-width="3"/><circle cx="50" cy="50" r="24" fill="#1e3a5f" stroke="#7dd3fc" stroke-width="2.8" stroke-dasharray="6 4"/><polygon points="54,28 38,52 50,52 44,72 64,46 52,46" fill="#fde047"/>',
    BATTLESHIP_SALVO: '<circle cx="50" cy="50" r="42" fill="#14291a" stroke="#86efac" stroke-width="3"/><path d="M18,60 L82,60 L72,72 L26,72 Z" fill="#64748b" stroke="#e2e8f0" stroke-width="2"/><rect x="36" y="46" width="28" height="14" fill="#94a3b8"/><line x1="56" y1="50" x2="78" y2="30" stroke="#fde047" stroke-width="4" stroke-linecap="round"/><circle cx="78" cy="28" r="6" fill="#fb923c"/>',
    RADAR_TARGETER:   '<circle cx="50" cy="50" r="42" fill="#052e16" stroke="#4ade80" stroke-width="3"/><circle cx="50" cy="50" r="28" fill="none" stroke="#86efac" stroke-width="2.2"/><circle cx="50" cy="50" r="14" fill="none" stroke="#4ade80" stroke-width="2"/><line x1="50" y1="16" x2="50" y2="84" stroke="#86efac" stroke-width="2"/><line x1="16" y1="50" x2="84" y2="50" stroke="#86efac" stroke-width="2"/><circle cx="50" cy="50" r="5" fill="#fef08a"/>',
    PARACHUTE_SUPPLY: '<circle cx="50" cy="50" r="42" fill="#064e3b" stroke="#6ee7b7" stroke-width="3"/><path d="M22,44 Q50,14 78,44 Z" fill="#a7f3d0" stroke="#ffffff" stroke-width="2"/><line x1="26" y1="44" x2="44" y2="66" stroke="#e2e8f0" stroke-width="1.8"/><line x1="74" y1="44" x2="56" y2="66" stroke="#e2e8f0" stroke-width="1.8"/><rect x="40" y="62" width="20" height="16" rx="3" fill="#eab308" stroke="#fff3c4" stroke-width="1.8"/>',
    SATURN_THRUSTER:  '<circle cx="50" cy="50" r="42" fill="#0c1b36" stroke="#fbbf24" stroke-width="3"/><polygon points="50,16 62,38 62,62 38,62 38,38" fill="#f1f5f9" stroke="#38bdf8" stroke-width="2"/><polygon points="40,62 60,62 50,86" fill="#f59e0b" stroke="#fef08a" stroke-width="1.6"/>',
    DOCKING_MODULE:   '<circle cx="50" cy="50" r="42" fill="#08243d" stroke="#38bdf8" stroke-width="3"/><circle cx="50" cy="50" r="18" fill="#1e3a5f" stroke="#7dd3fc" stroke-width="3"/><line x1="16" y1="50" x2="32" y2="50" stroke="#e0f2fe" stroke-width="4"/><line x1="68" y1="50" x2="84" y2="50" stroke="#e0f2fe" stroke-width="4"/><line x1="50" y1="16" x2="50" y2="32" stroke="#e0f2fe" stroke-width="4"/><line x1="50" y1="68" x2="50" y2="84" stroke="#e0f2fe" stroke-width="4"/>',
    SOLAR_ARRAY:      '<circle cx="50" cy="50" r="42" fill="#0c1f3d" stroke="#fde047" stroke-width="3"/><rect x="16" y="34" width="26" height="32" rx="2" fill="#1d4ed8" stroke="#93c5fd" stroke-width="2"/><rect x="58" y="34" width="26" height="32" rx="2" fill="#1d4ed8" stroke="#93c5fd" stroke-width="2"/><line x1="42" y1="50" x2="58" y2="50" stroke="#fde047" stroke-width="4"/><circle cx="50" cy="50" r="7" fill="#fef08a"/>',
    ORBITAL_BEACON:   '<circle cx="50" cy="50" r="42" fill="#063d34" stroke="#5cf5a4" stroke-width="3"/><circle cx="50" cy="50" r="11" fill="#5cf5a4" stroke="#ffffff" stroke-width="2"/><circle cx="50" cy="50" r="22" fill="none" stroke="#82ffbe" stroke-width="2.4" stroke-dasharray="6 4"/><circle cx="50" cy="50" r="32" fill="none" stroke="#a7f3d0" stroke-width="1.6" opacity="0.7"/>',
    OVERCLOCK:        '<circle cx="50" cy="50" r="42" fill="#0f172a" stroke="#38bdf8" stroke-width="3"/><rect x="28" y="28" width="44" height="44" rx="7" fill="#1e293b" stroke="#7dd3fc" stroke-width="2.4"/><polygon points="54,32 39,52 50,52 45,68 62,46 51,46" fill="#38bdf8"/><path d="M36,20 L36,28 M50,20 L50,28 M64,20 L64,28 M36,72 L36,80 M50,72 L50,80 M64,72 L64,80" stroke="#7dd3fc" stroke-width="3" stroke-linecap="round"/>',
    AI_CLONE:         '<circle cx="50" cy="50" r="42" fill="#1e1b4b" stroke="#c084fc" stroke-width="3"/><polygon points="36,26 56,36 56,60 36,70 16,60 16,36" fill="#4c1d95" stroke="#e9d5ff" stroke-width="2" transform="translate(8 -2)"/><polygon points="36,26 56,36 56,60 36,70 16,60 16,36" fill="#6d28d9" stroke="#f5d0fe" stroke-width="2.4" transform="translate(20 6)"/><circle cx="56" cy="54" r="7" fill="#38bdf8"/>',
    CLOUD_SYNC:       '<circle cx="50" cy="50" r="42" fill="#082f49" stroke="#60f5ff" stroke-width="3"/><path d="M28,60 A13,13 0 0,1 32,36 A18,18 0 0,1 66,38 A12,12 0 0,1 72,60 Z" fill="#0284c7" stroke="#bae6fd" stroke-width="2.4"/><path d="M40,50 A10,10 0 0,1 59,46 M60,52 A10,10 0 0,1 41,56" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round"/>',
    BACKUP_BATTERY:   '<circle cx="50" cy="50" r="42" fill="#052e16" stroke="#34d399" stroke-width="3"/><rect x="26" y="34" width="42" height="32" rx="5" fill="#064e3b" stroke="#6ee7b7" stroke-width="2.6"/><rect x="68" y="42" width="7" height="16" rx="2" fill="#6ee7b7"/><rect x="32" y="40" width="9" height="20" rx="1.5" fill="#34d399"/><rect x="44" y="40" width="9" height="20" rx="1.5" fill="#34d399"/><rect x="56" y="40" width="6" height="20" rx="1.5" fill="#a7f3d0"/>',
  };
  return `<svg viewBox="0 0 100 100">${icons[specialId] || icons.RA_SUNBEAM}</svg>`;
}

export {
  ERA_HOLD_SPECIALS,
  _pickRandomKeys,
  drawEraHoldSpecial,
  resolveEraHoldSpecial,
  getEraHoldSpecialSVG,
};
