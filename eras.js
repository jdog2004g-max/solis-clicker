(function (root) {
  'use strict';

  const M = (typeof module !== 'undefined' && module.exports) ? require('./math.js') : root.SolisMath;
  const {
    BASE_COST, BASE_STAKE, WILD_STEPS, MOTOR_STEPS, AUTO_INTERVALS_MS,
    csprngInt, getEffectiveVolatility, getPantheonBonuses, drawModifierOrb,
  } = M;

  /* =========================================================================
     ERA II: ANCIENT GREECE — SANCTUM OF OLYMPUS (6×4 CASCADING REELS)
     ========================================================================= */
  const GREECE_REG = ['ZEUS', 'ATHENA', 'POSEIDON', 'PEGASUS', 'LYRE', 'AMPHORA', 'HELM', 'LAUREL', 'OMEGA'];
  const GREECE_REG_SET = new Set(GREECE_REG);
  const GREECE_SCATTERS = new Set(['BOLT', 'ORACLE', 'LABYRINTH']);
  const isGreeceScatter = (s) => GREECE_SCATTERS.has(s);
  const isGreeceWild = (s) => s === 'W_G' || s === 'GW_G';

  const GREECE_SYM_META = {
    ZEUS: 'Crown of Zeus', ATHENA: 'Owl of Athena', POSEIDON: 'Trident Crest', PEGASUS: 'Winged Pegasus',
    LYRE: 'Golden Lyre', AMPHORA: 'Aegean Amphora', HELM: 'Spartan Helm', LAUREL: 'Olive Laurel', OMEGA: 'Bronze Omega',
    W_G: 'Lightning Wild', GW_G: 'Olympian Wild', BLANK: 'Marble Blank',
    PEARL: 'Poseidon Pearl', BOLT: 'Olympus Bolt', ORACLE: 'Delphi Oracle', LABYRINTH: 'Labyrinth Key',
  };

  // 6×4 Cascading Paytable (calibrated for 4,096 Ways + multi-tumble cascades ≈ 48–55% P0 base RTP)
  const GREECE_PAYTABLE = {
    ZEUS:     { 2: 0.6, 3: 3.0, 4: 8.5, 5: 22,  6: 65 },
    ATHENA:   { 3: 2.4, 4: 6.5, 5: 16,  6: 46 },
    POSEIDON: { 3: 2.0, 4: 5.2, 5: 13,  6: 36 },
    PEGASUS:  { 3: 1.6, 4: 4.2, 5: 11,  6: 28 },
    LYRE:     { 3: 1.0, 4: 2.8, 5: 7.0, 6: 18 },
    AMPHORA:  { 3: 0.8, 4: 2.4, 5: 5.8, 6: 14 },
    HELM:     { 3: 0.7, 4: 2.0, 5: 4.8, 6: 12 },
    LAUREL:   { 3: 0.5, 4: 1.6, 5: 3.8, 6: 9.5 },
    OMEGA:    { 3: 0.5, 4: 1.4, 5: 3.2, 6: 8.0 },
  };

  const GREECE_JACKPOTS = {
    MINI:  { seed: 18,   contrib: 0.0030 },
    MINOR: { seed: 60,   contrib: 0.0040 },
    MAJOR: { seed: 300,  contrib: 0.0050 },
    GRAND: { seed: 3000, contrib: 0.0080 },
    SUPER: { seed: 9000, contrib: 0.0100, masteryOnly: true },
  };

  const GREECE_PEARL_TABLE = [
    { label: '0.6×',  mult: 0.6,   weight: 210, tier: null },
    { label: '1.2×',  mult: 1.2,   weight: 265, tier: null },
    { label: '2×',    mult: 2.0,   weight: 165, tier: null },
    { label: '3×',    mult: 3.0,   weight: 135, tier: null },
    { label: '5×',    mult: 5.0,   weight: 90,  tier: null },
    { label: '8×',    mult: 8.0,   weight: 55,  tier: null },
    { label: '12×',   mult: 12.0,  weight: 30,  tier: null },
    { label: '20×',   mult: 20.0,  weight: 18,  tier: null },
    { label: 'MINI',  mult: 18.0,  weight: 24,  tier: 'MINI' },
    { label: 'MINOR', mult: 60.0,  weight: 6,   tier: 'MINOR' },
    { label: 'MAJOR', mult: 300.0, weight: 2,   tier: 'MAJOR' },
  ];
  const GREECE_PEARL_LUT = [];
  for (const e of GREECE_PEARL_TABLE) for (let i = 0; i < e.weight; i++) GREECE_PEARL_LUT.push(e);

  const GREECE_SANCTUMS = [
    { id: 0, name: 'I. Agora of Athens',       mult: 1.0,  cost: 0,         desc: 'Marble halls beneath Mount Olympus.' },
    { id: 1, name: 'II. Temple of Poseidon',   mult: 1.6,  cost: 5200,      desc: '1.6× ALL Drachma payouts & jackpots this run.' },
    { id: 2, name: 'III. Oracle of Delphi',    mult: 2.8,  cost: 195000,    desc: '2.8× ALL Drachma payouts & jackpots this run.' },
    { id: 3, name: 'IV. Minoan Labyrinth',     mult: 5.0,  cost: 8000000,   desc: '5.0× ALL Drachma payouts & jackpots this run.' },
    { id: 4, name: 'V. Summit of Olympus',     mult: 10.0, cost: 300000000, desc: '10× ALL Drachma payouts & jackpots this run.' },
  ];

  const GREECE_LADDER = [
    { tier: 1, roman: 'I',   title: 'Poseidon’s Trident Collector & Extreme', short: 'Poseidon Pearls, Trident Collector Hold & Spin, 4-Tier Jackpots & Extreme Vol', desc: 'Unveils Poseidon Pearls & Trident Collectors that scoop EVERY pearl on screen and upgrade remaining pearls — plus Extreme Bonus-Only Volatility!' },
    { tier: 2, roman: 'II',  title: 'Mount Olympus Lightning Free Spins',     short: 'Olympus Bolts, Random Thunder Pop & Persistent Cascade Multiplier FS', desc: 'Unveils Olympus Lightning Free Spins! Every cascade permanently raises your Global Multiplier for the entire bonus round!' },
    { tier: 3, roman: 'III', title: 'Oracle of Delphi Wheel of Fate',         short: 'Delphi Oracles & Multi-Ring Spinning Wheel of Fortune', desc: 'Unveils the Oracle of Delphi! Spin the animated 3-Ring Wheel of Fate for Jackpots, massive Multipliers, or Super Olympus Free Spins!' },
    { tier: 4, roman: 'IV',  title: 'Labyrinth of Crete & The Parthenon',     short: 'Labyrinth Keys, Push-Your-Luck Maze & Era III: Ancient Rome!', desc: 'Unveils the Labyrinth of Crete pick-and-advance dungeon — and lets you construct THE PARTHENON to sail to Era III: Ancient Rome!' },
    { tier: 5, roman: 'V',   title: 'Olympian Mastery: Golden Lightning',     short: 'Olympian 2× Wilds, OLYMPUS SUPER Jackpot & Endless Trials', desc: 'Master Mount Olympus with double-strength Olympian Wilds and the OLYMPUS SUPER Jackpot!' },
  ];

  const GREECE_UPGRADES = [
    { id: 'lever',        minPrestige: 0, cat: 'BASE',  name: 'Drachma Stake Pillar',       max: 35, baseCost: 55,    growth: 2.40, effectText: (l) => `Stake ${Math.pow(1.26, l).toFixed(2)}× → ${Math.pow(1.26, l + 1).toFixed(2)}× (0-cost spins)` },
    { id: 'relicPolish',  minPrestige: 0, cat: 'MATH',  name: 'Marble Paytable Carvings',   max: 30, baseCost: 90,    growth: 2.55, effectText: (l) => `Cascade ways ${Math.pow(1.15, l).toFixed(2)}× → ${Math.pow(1.15, l + 1).toFixed(2)}×` },
    { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Hephaestus Automaton',       max: 5,  baseCost: 120,   growth: 3.30, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? '1.00/s MAX' : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
    { id: 'hotStreak',    minPrestige: 0, cat: 'BASE',  name: 'Zeus Cascade Conduit',       max: 8,  baseCost: 150,   growth: 2.85, effectText: (l) => `Cascade step +${(1 + l * 0.35).toFixed(2)}× → +${(1 + (l + 1) * 0.35).toFixed(2)}× per tumble` },
    { id: 'reelMotor',    minPrestige: 0, cat: 'BASE',  name: 'Hermes Winged Motor',        max: 4,  baseCost: 190,   growth: 3.45, effectText: (l) => `Reel pace ${MOTOR_STEPS[l].toFixed(2)}× → ${MOTOR_STEPS[Math.min(4, l + 1)].toFixed(2)}×` },
    { id: 'wildMult',     minPrestige: 0, cat: 'MATH',  name: 'Thunderbolt Wild Charge',    max: 4,  baseCost: 420,   growth: 7.20, effectText: (l) => `Wild Multiplier ${WILD_STEPS[l]}× → ${WILD_STEPS[Math.min(4, l + 1)]}×` },
    { id: 'addWilds',     minPrestige: 0, cat: 'MATH',  name: 'Aegis Forge (+Craft Wild)',  max: 6,  baseCost: 580,   growth: 4.30, effectText: (l) => `+${l} → +${l + 1} crafted Lightning Wilds (Craft tab)` },
    { id: 'purgeLow',     minPrestige: 0, cat: 'MATH',  name: 'Purge Omegas (Ω → Zeus)',    max: 8,  baseCost: 780,   growth: 3.90, effectText: (l) => `${l * 3} → ${(l + 1) * 3} low Omegas upgraded on strips` },
    { id: 'addOrbs',      minPrestige: 1, cat: 'MATH',  name: 'Aegean Reef (+Craft Pearl)', max: 6,  baseCost: 2200,  growth: 4.80, effectText: (l) => `+${l} → +${l + 1} crafted Poseidon Pearls (Craft tab)` },
    { id: 'vaultMastery', minPrestige: 1, cat: 'BONUS', name: 'Trident Collector Mastery',  max: 6,  baseCost: 3400,  growth: 4.60, effectText: (l) => `${(14 + l * 3)}% Trident chance · ${(1 + l * 0.45).toFixed(2)}× Pearl value` },
    { id: 'jackpotCrown', minPrestige: 1, cat: 'BONUS', name: 'Olympian Laurel Crown',      max: 10, baseCost: 2600,  growth: 3.80, effectText: (l) => `${Math.pow(1.22, l).toFixed(2)}× → ${Math.pow(1.22, l + 1).toFixed(2)}× All Pearls & Jackpots` },
    { id: 'addRelics',    minPrestige: 2, cat: 'MATH',  name: 'Oracle Shrine (+Craft Bonus)',max: 6, baseCost: 6500,  growth: 4.90, effectText: (l) => `+${l} → +${l + 1} crafted Olympus/Oracle/Labyrinth Scatters` },
    { id: 'vesselPop',    minPrestige: 2, cat: 'BONUS', name: 'Divine Vision Resonance',    max: 8,  baseCost: 5800,  growth: 4.20, effectText: (l) => `Random Pop ${(2.0 + l * 0.7).toFixed(1)}% → ${(2.0 + (l + 1) * 0.7).toFixed(1)}% per Scatter` },
    { id: 'vesselPower',  minPrestige: 2, cat: 'BONUS', name: 'Mount Olympus Empowerment',  max: 6,  baseCost: 9500,  growth: 4.60, effectText: (l) => `FS/Wheel/Maze pays ${(1 + l * 0.40).toFixed(2)}× · +${8 + l} base FS` },
    { id: 'fastBonus',    minPrestige: 2, cat: 'BONUS', name: 'Fast-Bonus Automator',       max: 1,  baseCost: 65000, growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in header!' : 'Optional instant bonus-resolve toggle' },
  ];

  const GREECE_BOUNTIES = [
    { id: 'gSpins12',   minP: 0, type: 'spins',       goal: 12, text: 'Spin the 6×4 Olympus reels 12 times',         multEv: 5 },
    { id: 'gCascade3',  minP: 0, type: 'cascade3',    goal: 1,  text: 'Hit a 3+ Lightning Cascade chain in 1 spin',  multEv: 7 },
    { id: 'gZeus3',     minP: 0, type: 'topSymWays',  goal: 3,  text: 'Land 3 Crown of Zeus ways wins',              multEv: 6 },
    { id: 'gBigWin1',   minP: 0, type: 'bigWins',     goal: 1,  text: 'Land a Big Win (5%+ of Prestige Goal)',       multEv: 7 },
    { id: 'gVault1',    minP: 1, type: 'vaults',      goal: 1,  text: 'Trigger Poseidon’s Trident Collector',        multEv: 7 },
    { id: 'gPearls18',  minP: 1, type: 'orbsLanded',  goal: 18, text: 'Land 18 Poseidon Pearls on the reels',        multEv: 6 },
    { id: 'gFs1',       minP: 2, type: 'freeSpins',   goal: 1,  text: 'Trigger Mount Olympus Lightning Free Spins',  multEv: 7 },
    { id: 'gWheel1',    minP: 3, type: 'wheelBonus',  goal: 1,  text: 'Spin the Oracle of Delphi Wheel of Fate',     multEv: 8 },
  ];

  // Deterministic 6-reel Greek strips (64 symbols each)
  function generateGreeceBaseStrips() {
    const weights = [
      ['ZEUS', 4], ['ATHENA', 5], ['POSEIDON', 6], ['PEGASUS', 6],
      ['LYRE', 8], ['AMPHORA', 8], ['HELM', 9], ['LAUREL', 9], ['OMEGA', 9],
    ];
    const strips = [];
    for (let r = 0; r < 6; r++) {
      const arr = [];
      let seed = 1337 + r * 97;
      const next = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
      for (const [sym, cnt] of weights) for (let i = 0; i < cnt; i++) arr.push(sym);
      // Shuffle deterministically
      for (let i = arr.length - 1; i > 0; i--) {
        const j = next() % (i + 1);
        const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      // Wilds on reels 2..5 (indices 1..4)
      if (r >= 1 && r <= 4) { arr.splice(12, 0, 'W_G'); arr.splice(42, 0, 'W_G'); }
      // Stacked Pearls (3 per reel across 6×4 gives ~1/120 Trident Collector in Medium, ~1/55 in Extreme)
      arr.splice(8, 0, 'PEARL', 'PEARL');
      arr.splice(38, 0, 'PEARL');
      // Scatters evenly spaced
      arr.splice(3, 0, 'BOLT');
      arr.splice(24, 0, 'ORACLE');
      arr.splice(49, 0, 'LABYRINTH');
      strips.push(arr);
    }
    return strips;
  }
  const ORIG_GREECE_STRIPS = generateGreeceBaseStrips();

  /* =========================================================================
     ERA III: ANCIENT ROME — COLOSSEUM OF IMPERIUM (5×4 GLADIATOR DUEL ARENA)
     ========================================================================= */
  const ROME_REG = ['CAESAR', 'GLAD', 'EAGLE', 'LION', 'SHIELD', 'CHARIOT', 'WREATH', 'SWORD', 'COIN_LOW'];
  const ROME_REG_SET = new Set(ROME_REG);
  const ROME_SCATTERS = new Set(['ARENA', 'RACE', 'TRIUMPH']);
  const isRomeScatter = (s) => ROME_SCATTERS.has(s);
  const isRomeWild = (s) => s === 'W_R' || s === 'GW_R';

  const ROME_SYM_META = {
    CAESAR: 'Golden Caesar', GLAD: 'Gladiator Helm', EAGLE: 'Aquila Standard', LION: 'Colosseum Lion',
    SHIELD: 'Legion Scutum', CHARIOT: 'War Chariot', WREATH: 'Laurel Wreath', SWORD: 'Roman Gladius', COIN_LOW: 'Bronze As',
    W_R: 'Gladiator Duel Wild', GW_R: 'Emperor Duel Wild', BLANK: 'Travertine Blank',
    DENARIUS: 'Gold Denarius', ARENA: 'Colosseum Shield', RACE: 'Circus Chariot', TRIUMPH: 'Imperial Seal',
  };

  // 5×4 Arena Paytable (calibrated for 1,024 Ways + 2×–10× Gladiator Duel Wilds ≈ 50–65% P0 base RTP)
  const ROME_PAYTABLE = {
    CAESAR:   { 2: 0.7, 3: 3.2, 4: 10.5, 5: 38 },
    GLAD:     { 3: 2.6, 4: 8.0, 5: 26 },
    EAGLE:    { 3: 2.1, 4: 6.2, 5: 20 },
    LION:     { 3: 1.7, 4: 5.0, 5: 15 },
    SHIELD:   { 3: 1.0, 4: 2.8, 5: 9.0 },
    CHARIOT:  { 3: 0.9, 4: 2.4, 5: 7.5 },
    WREATH:   { 3: 0.8, 4: 2.0, 5: 6.2 },
    SWORD:    { 3: 0.6, 4: 1.6, 5: 4.8 },
    COIN_LOW: { 3: 0.5, 4: 1.4, 5: 4.0 },
  };

  const ROME_JACKPOTS = {
    MINI:  { seed: 20,    contrib: 0.0030 },
    MINOR: { seed: 75,    contrib: 0.0040 },
    MAJOR: { seed: 350,   contrib: 0.0050 },
    GRAND: { seed: 3500,  contrib: 0.0080 },
    SUPER: { seed: 10000, contrib: 0.0100, masteryOnly: true },
  };

  const ROME_DENARIUS_TABLE = [
    { label: '0.8×',  mult: 0.8,   weight: 210, tier: null },
    { label: '1.5×',  mult: 1.5,   weight: 260, tier: null },
    { label: '2.5×',  mult: 2.5,   weight: 165, tier: null },
    { label: '4×',    mult: 4.0,   weight: 135, tier: null },
    { label: '6×',    mult: 6.0,   weight: 90,  tier: null },
    { label: '10×',   mult: 10.0,  weight: 55,  tier: null },
    { label: '15×',   mult: 15.0,  weight: 32,  tier: null },
    { label: '25×',   mult: 25.0,  weight: 18,  tier: null },
    { label: 'MINI',  mult: 20.0,  weight: 25,  tier: 'MINI' },
    { label: 'MINOR', mult: 75.0,  weight: 7,   tier: 'MINOR' },
    { label: 'MAJOR', mult: 350.0, weight: 3,   tier: 'MAJOR' },
  ];
  const ROME_DENARIUS_LUT = [];
  for (const e of ROME_DENARIUS_TABLE) for (let i = 0; i < e.weight; i++) ROME_DENARIUS_LUT.push(e);

  const ROME_SANCTUMS = [
    { id: 0, name: 'I. Roman Forum',         mult: 1.0,  cost: 0,         desc: 'Heart of the Eternal Republic.' },
    { id: 1, name: 'II. Circus Maximus',     mult: 1.6,  cost: 6400,      desc: '1.6× ALL Denarii payouts & jackpots this run.' },
    { id: 2, name: 'III. Pantheon of Mars',  mult: 2.8,  cost: 240000,    desc: '2.8× ALL Denarii payouts & jackpots this run.' },
    { id: 3, name: 'IV. Senate Basilica',    mult: 5.0,  cost: 9800000,   desc: '5.0× ALL Denarii payouts & jackpots this run.' },
    { id: 4, name: 'V. Grand Colosseum',     mult: 10.0, cost: 360000000, desc: '10× ALL Denarii payouts & jackpots this run.' },
  ];

  const ROME_LADDER = [
    { tier: 1, roman: 'I',   title: 'Caesar’s Triumph Hold & Extreme',       short: 'Gold Denarii, Centurion/Senator/Caesar Upgrades & Extreme Vol', desc: 'Unveils Caesar’s Triumph Hold & Upgrade! Centurions collect all coins, Senators double adjacent coins, and Caesar multiplies the whole board!' },
    { tier: 2, roman: 'II',  title: 'Colosseum Battle Free Spins',           short: 'Arena Shields, Sticky Gladiator Duel Wilds (+1× to +5× per duel!)', desc: 'Unveils Colosseum Battle Free Spins! Gladiator Wilds stay STICKY and duel every spin to gain permanent +1× to +5× multipliers!' },
    { tier: 3, roman: 'III', title: 'Circus Maximus Chariot Race',           short: 'Circus Chariots & Live Animated 4-Chariot Jackpot Race', desc: 'Unveils the Circus Maximus Chariot Race! Four chariots race 6 laps for guaranteed MINI / MINOR / MAJOR / CAESAR GRAND Jackpots!' },
    { tier: 4, roman: 'IV',  title: 'Imperial Apex & The Colosseum Wonder',  short: 'Imperial Seals, Double Arena Fury & The Colosseum Wonder!', desc: 'Completes the Roman Empire! Unlocks Imperial Seals, massive Dual-Arena multipliers, and lets you construct THE COLOSSEUM WONDER!' },
    { tier: 5, roman: 'V',   title: 'Pax Imperia: Emperor Mastery',          short: 'Emperor 2× Duel Wilds, CAESAR SUPER Jackpot & Endless Trials', desc: 'Rule the Eternal Empire with double-power Emperor Duel Wilds and the CAESAR SUPER Jackpot!' },
  ];

  const ROME_UPGRADES = [
    { id: 'lever',        minPrestige: 0, cat: 'BASE',  name: 'Imperial Denarii Mint',      max: 35, baseCost: 55,    growth: 2.40, effectText: (l) => `Stake ${Math.pow(1.26, l).toFixed(2)}× → ${Math.pow(1.26, l + 1).toFixed(2)}× (0-cost spins)` },
    { id: 'relicPolish',  minPrestige: 0, cat: 'MATH',  name: 'Senate Paytable Decree',     max: 30, baseCost: 90,    growth: 2.55, effectText: (l) => `Arena ways ${Math.pow(1.15, l).toFixed(2)}× → ${Math.pow(1.15, l + 1).toFixed(2)}×` },
    { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Praetorian Auto-Spinner',    max: 5,  baseCost: 120,   growth: 3.30, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? '1.00/s MAX' : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
    { id: 'hotStreak',    minPrestige: 0, cat: 'BASE',  name: 'Gladiator Duel Fury',        max: 8,  baseCost: 150,   growth: 2.85, effectText: (l) => `Duel Wilds +${l} min power & Streak ${(1.65 + l * 0.16).toFixed(2)}×` },
    { id: 'reelMotor',    minPrestige: 0, cat: 'BASE',  name: 'Chariot Axle Motor',         max: 4,  baseCost: 190,   growth: 3.45, effectText: (l) => `Reel pace ${MOTOR_STEPS[l].toFixed(2)}× → ${MOTOR_STEPS[Math.min(4, l + 1)].toFixed(2)}×` },
    { id: 'wildMult',     minPrestige: 0, cat: 'MATH',  name: 'Gladius Blade Tempering',    max: 4,  baseCost: 420,   growth: 7.20, effectText: (l) => `Base Duel Mult +${l}× → +${l + 1}× on every Gladiator Wild` },
    { id: 'addWilds',     minPrestige: 0, cat: 'MATH',  name: 'Ludus Barracks (+Craft Wild)',max: 6, baseCost: 580,   growth: 4.30, effectText: (l) => `+${l} → +${l + 1} crafted Gladiator Duel Wilds (Craft tab)` },
    { id: 'purgeLow',     minPrestige: 0, cat: 'MATH',  name: 'Purge Bronze Coins (→ Caesar)',max: 8,baseCost: 780,   growth: 3.90, effectText: (l) => `${l * 3} → ${(l + 1) * 3} Bronze coins upgraded on strips` },
    { id: 'addOrbs',      minPrestige: 1, cat: 'MATH',  name: 'Caesar Treasury (+Craft Coin)',max: 6,baseCost: 2200,  growth: 4.80, effectText: (l) => `+${l} → +${l + 1} crafted Gold Denarii (Craft tab)` },
    { id: 'vaultMastery', minPrestige: 1, cat: 'BONUS', name: 'Legion Triumph Mastery',     max: 6,  baseCost: 3400,  growth: 4.60, effectText: (l) => `${(18 + l * 3)}% Centurion/Senator/Caesar · ${(1 + l * 0.45).toFixed(2)}× Coin value` },
    { id: 'jackpotCrown', minPrestige: 1, cat: 'BONUS', name: 'Caesar’s Imperial Crown',    max: 10, baseCost: 2600,  growth: 3.80, effectText: (l) => `${Math.pow(1.22, l).toFixed(2)}× → ${Math.pow(1.22, l + 1).toFixed(2)}× All Coins & Jackpots` },
    { id: 'addRelics',    minPrestige: 2, cat: 'MATH',  name: 'Arena Gate (+Craft Scatter)',max: 6,  baseCost: 6500,  growth: 4.90, effectText: (l) => `+${l} → +${l + 1} crafted Arena/Chariot Scatters` },
    { id: 'vesselPop',    minPrestige: 2, cat: 'BONUS', name: 'Colosseum Crowd Roar',       max: 8,  baseCost: 5800,  growth: 4.20, effectText: (l) => `Random Pop ${(2.0 + l * 0.7).toFixed(1)}% → ${(2.0 + (l + 1) * 0.7).toFixed(1)}% per Scatter` },
    { id: 'vesselPower',  minPrestige: 2, cat: 'BONUS', name: 'Imperium Arena Mastery',     max: 6,  baseCost: 9500,  growth: 4.60, effectText: (l) => `Battle/Race pays ${(1 + l * 0.40).toFixed(2)}× · +${8 + l} base Battle FS` },
    { id: 'fastBonus',    minPrestige: 2, cat: 'BONUS', name: 'Fast-Bonus Automator',       max: 1,  baseCost: 65000, growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in header!' : 'Optional instant bonus-resolve toggle' },
  ];

  const ROME_BOUNTIES = [
    { id: 'rSpins12',   minP: 0, type: 'spins',       goal: 12, text: 'Spin the 5×4 Colosseum Arena 12 times',       multEv: 5 },
    { id: 'rDuel5x',    minP: 0, type: 'duelWin5x',   goal: 2,  text: 'Land 2 Gladiator Duel Wilds (5×+)',           multEv: 7 },
    { id: 'rCaesar3',   minP: 0, type: 'topSymWays',  goal: 3,  text: 'Land 3 Golden Caesar ways wins',              multEv: 6 },
    { id: 'rBigWin1',   minP: 0, type: 'bigWins',     goal: 1,  text: 'Land a Big Win (5%+ of Prestige Goal)',       multEv: 7 },
    { id: 'rVault1',    minP: 1, type: 'vaults',      goal: 1,  text: 'Trigger Caesar’s Triumph Hold & Upgrade',     multEv: 7 },
    { id: 'rCoins18',   minP: 1, type: 'orbsLanded',  goal: 18, text: 'Land 18 Gold Denarii on the Arena',           multEv: 6 },
    { id: 'rFs1',       minP: 2, type: 'freeSpins',   goal: 1,  text: 'Trigger Colosseum Battle Free Spins',         multEv: 7 },
    { id: 'rRace1',     minP: 3, type: 'chariotRace', goal: 1,  text: 'Complete a Circus Maximus Chariot Race',      multEv: 8 },
  ];

  function generateRomeBaseStrips() {
    const weights = [
      ['CAESAR', 4], ['GLAD', 5], ['EAGLE', 6], ['LION', 6],
      ['SHIELD', 8], ['CHARIOT', 8], ['WREATH', 9], ['SWORD', 9], ['COIN_LOW', 9],
    ];
    const strips = [];
    for (let r = 0; r < 5; r++) {
      const arr = [];
      let seed = 4242 + r * 131;
      const next = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
      for (const [sym, cnt] of weights) for (let i = 0; i < cnt; i++) arr.push(sym);
      for (let i = arr.length - 1; i > 0; i--) {
        const j = next() % (i + 1);
        const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      if (r >= 1 && r <= 3) { arr.splice(14, 0, 'W_R'); arr.splice(44, 0, 'W_R'); }
      arr.splice(9, 0, 'DENARIUS', 'DENARIUS');
      arr.splice(38, 0, 'DENARIUS', 'DENARIUS');
      arr.splice(4, 0, 'ARENA');
      arr.splice(28, 0, 'RACE');
      arr.splice(52, 0, 'TRIUMPH');
      strips.push(arr);
    }
    return strips;
  }
  const ORIG_ROME_STRIPS = generateRomeBaseStrips();

  /* =========================================================================
     ERA IV: NORSE VALHALLA — HALL OF VALHALLA (6×5 CLUSTER PAYS + RUNE SPOTS)
     ========================================================================= */
  const NORSE_REG = ['ODIN', 'THOR', 'FENRIR', 'VALKYRIE', 'RAVEN', 'SHIELD_N', 'HORN', 'AXE', 'RUNE'];
  const NORSE_REG_SET = new Set(NORSE_REG);
  const NORSE_SCATTERS = new Set(['RAGNAROK', 'YGGDRASIL']);
  const isNorseScatter = (s) => NORSE_SCATTERS.has(s);
  const isNorseWild = (s) => s === 'W_N' || s === 'GW_N';

  const NORSE_SYM_META = {
    ODIN: 'Crown of Odin', THOR: 'Mjolnir Hammer', FENRIR: 'Fenrir Wolf', VALKYRIE: 'Valkyrie Wing',
    RAVEN: 'Huginn Raven', SHIELD_N: 'Viking Shield', HORN: 'Mead Horn', AXE: 'Frost Axe', RUNE: 'Elder Rune',
    W_N: 'Bifrost Wild', GW_N: 'Asgardian Wild', BLANK: 'Glacier Slate',
    BIFROST: 'Bifrost Orb', RAGNAROK: 'Ragnarok Horn', YGGDRASIL: 'Yggdrasil Seed',
  };

  // 6×5 Cluster-Pays Paytable (5 to 15+ orthogonally connected symbols; calibrated for ~0.55–0.65 P0 base RTP + Rune Multiplier Spots)
  const NORSE_PAYTABLE = {
    ODIN:     { 5: 8.5, 6: 15,  7: 26,  8: 44,  9: 68,  10: 105, 12: 200, 15: 420 },
    THOR:     { 5: 6.8, 6: 12,  7: 21,  8: 34,  9: 54,  10: 82,  12: 155, 15: 330 },
    FENRIR:   { 5: 5.4, 6: 9.8, 7: 17,  8: 27,  9: 42,  10: 65,  12: 125, 15: 260 },
    VALKYRIE: { 5: 4.4, 6: 8.0, 7: 14,  8: 22,  9: 34,  10: 52,  12: 100, 15: 210 },
    RAVEN:    { 5: 3.0, 6: 5.5, 7: 9.5, 8: 15,  9: 24,  10: 36,  12: 72,  15: 150 },
    SHIELD_N: { 5: 2.5, 6: 4.6, 7: 8.0, 8: 12.5,9: 19,  10: 29,  12: 58,  15: 120 },
    HORN:     { 5: 2.1, 6: 3.8, 7: 6.8, 8: 10.8,9: 16.5,10: 24,  12: 48,  15: 100 },
    AXE:      { 5: 1.7, 6: 3.2, 7: 5.6, 8: 9.0, 9: 14,  10: 21,  12: 40,  15: 84 },
    RUNE:     { 5: 1.4, 6: 2.6, 7: 4.6, 8: 7.5, 9: 11.5,10: 17.5,12: 34,  15: 68 },
  };

  function getNorseClusterPay(sym, size) {
    const row = NORSE_PAYTABLE[sym];
    if (!row || size < 5) return 0;
    if (size >= 15) return row[15] * (1 + (size - 15) * 0.14);
    if (size >= 12) return row[12] + (row[15] - row[12]) * ((size - 12) / 3);
    if (size >= 10) return row[10] + (row[12] - row[10]) * ((size - 10) / 2);
    return row[size] || row[5];
  }

  const NORSE_JACKPOTS = {
    MINI:  { seed: 25,    contrib: 0.0030 },
    MINOR: { seed: 90,    contrib: 0.0040 },
    MAJOR: { seed: 420,   contrib: 0.0050 },
    GRAND: { seed: 4200,  contrib: 0.0080 },
    SUPER: { seed: 12000, contrib: 0.0100, masteryOnly: true },
  };

  const NORSE_ORB_TABLE = [
    { label: '1×',    mult: 1.0,   weight: 210, tier: null },
    { label: '1.8×',  mult: 1.8,   weight: 255, tier: null },
    { label: '3×',    mult: 3.0,   weight: 165, tier: null },
    { label: '5×',    mult: 5.0,   weight: 135, tier: null },
    { label: '8×',    mult: 8.0,   weight: 90,  tier: null },
    { label: '12×',   mult: 12.0,  weight: 55,  tier: null },
    { label: '20×',   mult: 20.0,  weight: 32,  tier: null },
    { label: '30×',   mult: 30.0,  weight: 18,  tier: null },
    { label: 'MINI',  mult: 25.0,  weight: 26,  tier: 'MINI' },
    { label: 'MINOR', mult: 90.0,  weight: 8,   tier: 'MINOR' },
    { label: 'MAJOR', mult: 420.0, weight: 3,   tier: 'MAJOR' },
  ];
  const NORSE_ORB_LUT = [];
  for (const e of NORSE_ORB_TABLE) for (let i = 0; i < e.weight; i++) NORSE_ORB_LUT.push(e);

  const NORSE_SANCTUMS = [
    { id: 0, name: 'I. Midgard Longhouse',    mult: 1.0,  cost: 0,         desc: 'Frostbound hearth beneath the aurora.' },
    { id: 1, name: 'II. Bifrost Rainbow Bridge', mult: 1.6, cost: 7800,   desc: '1.6× ALL Hacksilver payouts & jackpots this run.' },
    { id: 2, name: 'III. Forge of Nidavellir',mult: 2.8,  cost: 295000,    desc: '2.8× ALL Hacksilver payouts & jackpots this run.' },
    { id: 3, name: 'IV. Mead Hall of Valhalla',mult: 5.0, cost: 12000000,  desc: '5.0× ALL Hacksilver payouts & jackpots this run.' },
    { id: 4, name: 'V. Crown of Asgard',      mult: 10.0, cost: 440000000, desc: '10× ALL Hacksilver payouts & jackpots this run.' },
  ];

  const NORSE_LADDER = [
    { tier: 1, roman: 'I',   title: 'Valhalla Hoard Hold & Extreme',       short: 'Bifrost Orbs, Modifier Orbs (Collect / 2× / +1 Life) & Extreme Vol', desc: 'Unveils Valhalla Hoard on the 6×5 board! Land Collector, Doubler & +1 Life Modifier Orbs alongside Hacksilver Orbs & Jackpots!' },
    { tier: 2, roman: 'II',  title: 'Ragnarok Persistent Rune Free Spins', short: 'Ragnarok Horns & Permanent 2×–32× Rune Multiplier Spots all bonus!', desc: 'Unveils Ragnarok Free Spins! Glowing Rune Multiplier Spots NEVER reset between spins — stack entire boards of 16×–32× Runes!' },
    { tier: 3, roman: 'III', title: 'Yggdrasil Nine-Realms Wheel',         short: 'Yggdrasil Seeds & Animated Nine-Realms Jackpot Wheel', desc: 'Unveils the Yggdrasil Nine-Realms Wheel! Spin through Midgard, Jotunheim & Asgard for Jackpots or Super Ragnarok Free Spins!' },
    { tier: 4, roman: 'IV',  title: 'Asgardian Apex & Yggdrasil Wonder',   short: 'Max 64× Rune Spots & Construct Yggdrasil, The World Tree!', desc: 'Ascend to Asgard! Unlock 64× Elder Rune Spots and construct YGGDRASIL, THE WORLD TREE for +120% All-Era payouts!' },
    { tier: 5, roman: 'V',   title: 'Allfather Mastery: Asgardian Wilds',  short: 'Asgardian 2× Wilds, VALHALLA SUPER Jackpot & Endless Trials', desc: 'Command the Nine Realms with double-strength Asgardian Wilds and the VALHALLA SUPER Jackpot!' },
  ];

  const NORSE_UPGRADES = [
    { id: 'lever',        minPrestige: 0, cat: 'BASE',  name: 'Hacksilver Hoard Stake',     max: 35, baseCost: 55,    growth: 2.40, effectText: (l) => `Stake ${Math.pow(1.26, l).toFixed(2)}× → ${Math.pow(1.26, l + 1).toFixed(2)}× (0-cost spins)` },
    { id: 'relicPolish',  minPrestige: 0, cat: 'MATH',  name: 'Elder Futhark Carvings',     max: 30, baseCost: 90,    growth: 2.55, effectText: (l) => `Cluster pays ${Math.pow(1.15, l).toFixed(2)}× → ${Math.pow(1.15, l + 1).toFixed(2)}×` },
    { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Dwarven Automaton Loom',     max: 5,  baseCost: 120,   growth: 3.30, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? '1.00/s MAX' : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
    { id: 'hotStreak',    minPrestige: 0, cat: 'BASE',  name: 'Runic Spot Resonance',       max: 8,  baseCost: 150,   growth: 2.85, effectText: (l) => `Rune Spot boost ${(1 + l * 0.22).toFixed(2)}× → ${(1 + (l + 1) * 0.22).toFixed(2)}×` },
    { id: 'reelMotor',    minPrestige: 0, cat: 'BASE',  name: 'Sleipnir 8-Legged Motor',    max: 4,  baseCost: 190,   growth: 3.45, effectText: (l) => `Reel pace ${MOTOR_STEPS[l].toFixed(2)}× → ${MOTOR_STEPS[Math.min(4, l + 1)].toFixed(2)}×` },
    { id: 'wildMult',     minPrestige: 0, cat: 'MATH',  name: 'Bifrost Prism Wilds',        max: 4,  baseCost: 420,   growth: 7.20, effectText: (l) => `Wild Cluster Mult ${WILD_STEPS[l]}× → ${WILD_STEPS[Math.min(4, l + 1)]}×` },
    { id: 'addWilds',     minPrestige: 0, cat: 'MATH',  name: 'Nidavellir Anvil (+Wild)',   max: 6,  baseCost: 580,   growth: 4.30, effectText: (l) => `+${l} → +${l + 1} crafted Bifrost Wilds (Craft tab)` },
    { id: 'purgeLow',     minPrestige: 0, cat: 'MATH',  name: 'Purge Runes (→ Odin/Thor)',  max: 8,  baseCost: 780,   growth: 3.90, effectText: (l) => `${l * 3} → ${(l + 1) * 3} low Elder Runes upgraded on strips` },
    { id: 'addOrbs',      minPrestige: 1, cat: 'MATH',  name: 'Bifrost Shard (+Craft Orb)', max: 6,  baseCost: 2200,  growth: 4.80, effectText: (l) => `+${l} → +${l + 1} crafted Bifrost Orbs (Craft tab)` },
    { id: 'vaultMastery', minPrestige: 1, cat: 'BONUS', name: 'Valhalla Hoard Mastery',     max: 6,  baseCost: 3400,  growth: 4.60, effectText: (l) => `+${l * 2}% Mod Orb odds · ${(1 + l * 0.45).toFixed(2)}× Orb value` },
    { id: 'jackpotCrown', minPrestige: 1, cat: 'BONUS', name: 'Allfather’s Golden Torc',    max: 10, baseCost: 2600,  growth: 3.80, effectText: (l) => `${Math.pow(1.22, l).toFixed(2)}× → ${Math.pow(1.22, l + 1).toFixed(2)}× All Orbs & Jackpots` },
    { id: 'addRelics',    minPrestige: 2, cat: 'MATH',  name: 'Gjallarhorn (+Craft Bonus)', max: 6,  baseCost: 6500,  growth: 4.90, effectText: (l) => `+${l} → +${l + 1} crafted Ragnarok/Yggdrasil Scatters` },
    { id: 'vesselPop',    minPrestige: 2, cat: 'BONUS', name: 'Aurora Borealis Resonance',  max: 8,  baseCost: 5800,  growth: 4.20, effectText: (l) => `Random Pop ${(2.0 + l * 0.7).toFixed(1)}% → ${(2.0 + (l + 1) * 0.7).toFixed(1)}% per Scatter` },
    { id: 'vesselPower',  minPrestige: 2, cat: 'BONUS', name: 'Ragnarok Fury Mastery',      max: 6,  baseCost: 9500,  growth: 4.60, effectText: (l) => `Ragnarok/Wheel pays ${(1 + l * 0.40).toFixed(2)}× · +${8 + l} base FS` },
    { id: 'fastBonus',    minPrestige: 2, cat: 'BONUS', name: 'Fast-Bonus Automator',       max: 1,  baseCost: 65000, growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in header!' : 'Optional instant bonus-resolve toggle' },
  ];

  const NORSE_BOUNTIES = [
    { id: 'nSpins12',   minP: 0, type: 'spins',       goal: 12, text: 'Spin the 6×5 Valhalla board 12 times',         multEv: 5 },
    { id: 'nCluster8',  minP: 0, type: 'cluster8',    goal: 2,  text: 'Hit 2 large 8+ Symbol Clusters',               multEv: 7 },
    { id: 'nOdin3',     minP: 0, type: 'topSymWays',  goal: 3,  text: 'Land 3 Crown of Odin / Thor clusters',         multEv: 6 },
    { id: 'nBigWin1',   minP: 0, type: 'bigWins',     goal: 1,  text: 'Land a Big Win (5%+ of Prestige Goal)',        multEv: 7 },
    { id: 'nVault1',    minP: 1, type: 'vaults',      goal: 1,  text: 'Trigger Valhalla Hoard Hold & Spin',           multEv: 7 },
    { id: 'nOrbs18',    minP: 1, type: 'orbsLanded',  goal: 18, text: 'Land 18 Bifrost Orbs on the 6×5 grid',         multEv: 6 },
    { id: 'nFs1',       minP: 2, type: 'freeSpins',   goal: 1,  text: 'Trigger Ragnarok Persistent-Rune Free Spins',  multEv: 7 },
    { id: 'nWheel1',    minP: 3, type: 'wheelBonus',  goal: 1,  text: 'Spin the Yggdrasil Nine-Realms Wheel',         multEv: 8 },
  ];

  // Deterministic 6-reel Norse strips with clustered symbol pairs so 5+ orthogonal clusters hit ~38% of spins!
  function generateNorseBaseStrips() {
    const weights = [
      ['ODIN', 5], ['THOR', 6], ['FENRIR', 6], ['VALKYRIE', 7],
      ['RAVEN', 8], ['SHIELD_N', 8], ['HORN', 9], ['AXE', 9], ['RUNE', 10],
    ];
    const strips = [];
    for (let r = 0; r < 6; r++) {
      const blocks = [];
      let seed = 7771 + r * 157;
      const next = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
      for (const [sym, cnt] of weights) {
        let rem = cnt;
        while (rem > 0) {
          const take = rem >= 2 ? 2 : 1; // Pairs encourage natural clusters!
          blocks.push(Array(take).fill(sym));
          rem -= take;
        }
      }
      for (let i = blocks.length - 1; i > 0; i--) {
        const j = next() % (i + 1);
        const tmp = blocks[i]; blocks[i] = blocks[j]; blocks[j] = tmp;
      }
      const arr = blocks.flat();
      if (r >= 1 && r <= 4) { arr.splice(11, 0, 'W_N'); arr.splice(41, 0, 'W_N'); }
      arr.splice(7, 0, 'BIFROST', 'BIFROST');
      arr.splice(37, 0, 'BIFROST');
      arr.splice(4, 0, 'RAGNAROK');
      arr.splice(28, 0, 'YGGDRASIL');
      strips.push(arr);
    }
    return strips;
  }
  const ORIG_NORSE_STRIPS = generateNorseBaseStrips();

  /* =========================================================================
     ERA THRESHOLDS & MILESTONES
     ========================================================================= */
  function getEraPrestigeThreshold(eraId, asc) {
    if (eraId === 'egypt') return M.getPrestigeThreshold(asc);
    const scale = eraId === 'norse' ? 1.55 : eraId === 'rome' ? 1.35 : 1.15;
    if (asc === 0) return Math.round(9000 * scale);
    if (asc === 1) return Math.round(11500000 * scale);
    if (asc === 2) return Math.round(38000000000 * scale);
    if (asc === 3) return Math.round(2600000000000 * scale);
    return Math.round(130000000000000 * scale * Math.pow(16, asc - 4));
  }

  function getEraPrestigeMilestone(eraId, asc, runFeats) {
    if (eraId === 'egypt') return M.getPrestigeMilestone(asc, runFeats);
    const f = runFeats || {};
    if (eraId === 'greece') {
      if (asc === 0) return { label: 'Hit a 3+ Cascade Chain 3× this run', cur: f.cascades3 || 0, req: 3 };
      if (asc === 1) return { label: 'Complete 3 Poseidon Collectors this run', cur: f.vaults || 0, req: 3 };
      if (asc === 2) return { label: 'Trigger 2 Olympus Free Spins this run', cur: f.freeSpins || 0, req: 2 };
      if (asc === 3) return { label: 'Spin 2 Oracle Wheels of Fate this run', cur: f.wheels || 0, req: 2 };
      if (asc === 4) return { label: 'Complete 1 Labyrinth of Crete this run', cur: f.labyrinths || 0, req: 1 };
      const reqV = 2 + Math.min(6, asc - 4);
      return { label: `Olympian Mastery: Complete ${reqV} Poseidon Collectors`, cur: f.vaults || 0, req: reqV };
    }
    if (eraId === 'rome') {
      if (asc === 0) return { label: 'Win 3 Gladiator Duels (5×+ Wild) this run', cur: f.duels5x || 0, req: 3 };
      if (asc === 1) return { label: 'Complete 3 Caesar’s Triumphs this run', cur: f.vaults || 0, req: 3 };
      if (asc === 2) return { label: 'Trigger 2 Colosseum Battles this run', cur: f.freeSpins || 0, req: 2 };
      if (asc === 3) return { label: 'Complete 2 Chariot Races this run', cur: f.races || 0, req: 2 };
      if (asc === 4) return { label: 'Trigger 3 Colosseum Battles this run', cur: f.freeSpins || 0, req: 3 };
      const reqV = 2 + Math.min(6, asc - 4);
      return { label: `Imperial Mastery: Complete ${reqV} Caesar’s Triumphs`, cur: f.vaults || 0, req: reqV };
    }
    // Norse Valhalla
    if (asc === 0) return { label: 'Hit 3 Large Clusters (8+ symbols) this run', cur: f.clusters8 || 0, req: 3 };
    if (asc === 1) return { label: 'Complete 3 Valhalla Hoards this run', cur: f.vaults || 0, req: 3 };
    if (asc === 2) return { label: 'Trigger 2 Ragnarok Free Spins this run', cur: f.freeSpins || 0, req: 2 };
    if (asc === 3) return { label: 'Spin 2 Yggdrasil Nine-Realms Wheels', cur: f.wheels || 0, req: 2 };
    if (asc === 4) return { label: 'Trigger 3 Ragnarok Free Spins this run', cur: f.freeSpins || 0, req: 3 };
    const reqV = 2 + Math.min(6, asc - 4);
    return { label: `Asgardian Mastery: Complete ${reqV} Valhalla Hoards`, cur: f.vaults || 0, req: reqV };
  }

  /* =========================================================================
     ERA HELPERS & VOLATILITY STRIP BUILDERS (GREECE & ROME)
     ========================================================================= */
  function getEraHelpers(eraId, eraState, meta = null) {
    const asc = eraState.ascensions || 0;
    const upg = eraState.upg || {};
    const ast = eraState.astral || {};
    const rel = eraState.solarRelics || {};
    const volatility = getEffectiveVolatility(eraState);
    const pb = meta ? getPantheonBonuses(meta.pantheonNodes, meta.wonders) : getPantheonBonuses();

    const hasP1 = asc >= 1;
    const hasP2 = asc >= 2;
    const hasP3 = asc >= 3;
    const hasP4 = asc >= 4;
    const hasMastery = asc >= 5;

    const wildMult = WILD_STEPS[Math.min(4, upg.wildMult || 0)] + pb.wildAdd;
    const payMult = Math.pow(1.15, upg.relicPolish || 0) * pb.waysMult;
    const crownMult = Math.pow(1.35, ast.aCrown || 0);
    const relicBonusMult = (rel.rSunDial ? 1.20 : 1.0) * pb.bonusMult;
    const extremeBonusMult = volatility === 'extreme' ? 2.2 : 1.0;

    const jackpotMult = Math.pow(1.22, upg.jackpotCrown || 0) * crownMult * relicBonusMult * extremeBonusMult * pb.jpSeedMult;
    const vaultOrbMult = 1 + (upg.vaultMastery || 0) * 0.45;
    const orbCrownMult = jackpotMult * vaultOrbMult;

    const volPopScale = volatility === 'extreme' ? 2.0 : volatility === 'high' ? 1.25 : 1.0;
    const basePopPermille = Math.round((20 + (upg.vesselPop || 0) * 7) * volPopScale * pb.popScale);
    const holdHitPermille = Math.round((40 + (upg.vaultMastery || 0) * 5.0 + pb.holdLockBonusPermille) * (volatility === 'extreme' ? 1.08 : 1.0));
    const holdStartLives = ((upg.vaultMastery || 0) >= 4 ? 4 : 3) + pb.extraHoldLives;
    const bonusPayMult = (1 + (upg.vesselPower || 0) * 0.40) * relicBonusMult * extremeBonusMult;
    const baseFsSpins = 8 + (upg.vesselPower || 0) + pb.extraFsSpins;
    const cascadeStep = (1.0 + (upg.hotStreak || 0) * 0.35) * (volatility === 'medium' ? 1.15 : 1.0) * pb.streakCascadeScale;
    const runeSpotScale = (1.0 + (upg.hotStreak || 0) * 0.22) * (volatility === 'medium' ? 1.12 : 1.0) * pb.streakCascadeScale;
    const maxRuneSpot = hasP4 ? 64 : 32;
    const duelBonusAdd = (upg.wildMult || 0) + Math.floor((upg.hotStreak || 0) / 2) + Math.round(pb.wildAdd * 2);

    const lowKindBoost = volatility === 'medium' ? 1.15 : 1.0;
    const fourKindBoost = volatility === 'high' ? 1.45 : (volatility === 'medium' ? 1.15 : 1.0);
    const fiveKindBoost = volatility === 'high' ? 1.45 : 1.0;

    return {
      eraId, asc, volatility, hasP1, hasP2, hasP3, hasP4, hasMastery, pb,
      wildMult, payMult, jackpotMult, orbCrownMult, vaultOrbMult, bonusPayMult, extremeBonusMult,
      basePopPermille, holdHitPermille, holdStartLives, baseFsSpins, cascadeStep, runeSpotScale, maxRuneSpot, duelBonusAdd,
      lowKindBoost, fourKindBoost, fiveKindBoost, upg, ast, rel,
    };
  }

  function buildEraStrips(eraId, eraState, meta = null) {
    const h = getEraHelpers(eraId, eraState, meta);
    const isGreece = eraId === 'greece';
    const isNorse = eraId === 'norse';
    const orig = isGreece ? ORIG_GREECE_STRIPS : isNorse ? ORIG_NORSE_STRIPS : ORIG_ROME_STRIPS;
    const cols = (isGreece || isNorse) ? 6 : 5;
    const orbSym = isGreece ? 'PEARL' : isNorse ? 'BIFROST' : 'DENARIUS';
    const wildSym = isGreece ? 'W_G' : isNorse ? 'W_N' : 'W_R';
    const gWildSym = isGreece ? 'GW_G' : isNorse ? 'GW_N' : 'GW_R';
    const low1 = isGreece ? 'OMEGA' : isNorse ? 'RUNE' : 'COIN_LOW';
    const low2 = isGreece ? 'LAUREL' : isNorse ? 'AXE' : 'SWORD';
    const top1 = isGreece ? 'ZEUS' : isNorse ? 'ODIN' : 'CAESAR';
    const top2 = isGreece ? 'ATHENA' : isNorse ? 'THOR' : 'GLAD';
    const sc1 = isGreece ? 'BOLT' : isNorse ? 'RAGNAROK' : 'ARENA';
    const sc2 = isGreece ? 'ORACLE' : isNorse ? 'YGGDRASIL' : 'RACE';
    const sc3 = isGreece ? 'LABYRINTH' : isNorse ? null : 'TRIUMPH';
    const regPool = isGreece ? GREECE_REG : isNorse ? NORSE_REG : ROME_REG;

    const filterFn = (strips) => strips.map((st, r) => st.map((sym, idx) => {
      if (sym === orbSym && !h.hasP1) return regPool[(r * 5 + idx * 3) % regPool.length];
      if (sym === sc1 && !h.hasP2) return regPool[(r * 7 + idx * 2) % regPool.length];
      if (sym === sc2 && !h.hasP3) return regPool[(r * 3 + idx * 5) % regPool.length];
      if (sc3 && sym === sc3 && !h.hasP4) return regPool[(r * 5 + idx + 2) % regPool.length];
      return sym;
    }));

    const base = filterFn(orig);
    const fs = filterFn(orig);
    const craft = eraState.craft || { wilds: [], orbs: [], relics: [] };
    const aBonus = (h.ast.aWild || 0);
    const wildExtra = aBonus + (h.pb?.extraWildSym || 0);

    // 1. Purge Low Glyphs
    let purgeRem = (h.upg.purgeLow || 0) * 3;
    let pReel = 0;
    while (purgeRem > 0) {
      const st = base[pReel % cols];
      const idx = st.indexOf(low1);
      if (idx >= 0) { st[idx] = (purgeRem % 2 === 0) ? top1 : top2; purgeRem--; }
      else if (base.every((a) => !a.includes(low1))) break;
      pReel++;
    }

    // 2. Crafted Wilds
    const wildReels = (isGreece || isNorse) ? [1, 2, 3, 4] : [1, 2, 3];
    const wildTargets = (craft.wilds || []).slice(0, h.upg.addWilds || 0);
    for (let i = 0; i < wildExtra; i++) wildTargets.push(wildReels[i % wildReels.length]);
    if (h.volatility === 'high') { wildTargets.push(1, 3); }
    wildTargets.forEach((reelIdx, i) => {
      const r = wildReels.includes(reelIdx) ? reelIdx : wildReels[i % wildReels.length];
      const pos = (i * 17 + 9) % base[r].length;
      base[r].splice(pos, 0, wildSym);
      fs[r].splice(pos % fs[r].length, 0, wildSym);
    });

    if (h.hasMastery) {
      let gwCount = 1 + Math.floor(Math.max(0, h.asc - 5) / 2);
      for (let oi = 0; oi < 8 && gwCount > 0; oi++) {
        const rPick = wildReels[oi % wildReels.length];
        const iB = base[rPick].indexOf(wildSym);
        if (iB >= 0) { base[rPick][iB] = gWildSym; gwCount--; }
        const iF = fs[rPick].indexOf(wildSym);
        if (iF >= 0) fs[rPick][iF] = gWildSym;
      }
    }

    // 3. Crafted Orbs / Pearls / Denarii
    if (h.hasP1) {
      const orbTargets = (craft.orbs || []).slice(0, h.upg.addOrbs || 0);
      for (let i = 0; i < aBonus; i++) orbTargets.push(i % cols);
      if (h.volatility === 'high') orbTargets.push(1, 3);
      else if (h.volatility === 'extreme') { for (let c = 0; c < cols; c++) orbTargets.push(c); }
      orbTargets.forEach((reelIdx, i) => {
        const r = Math.max(0, Math.min(cols - 1, reelIdx));
        const idx = base[r].indexOf(orbSym);
        base[r].splice(idx >= 0 ? idx : 10, 0, orbSym);
        fs[r].splice(idx >= 0 ? idx % fs[r].length : 10, 0, orbSym);
      });
    }

    // 4. Crafted Scatters
    if (h.hasP2) {
      const scPool = [sc1];
      if (h.hasP3) scPool.push(sc2);
      if (sc3 && h.hasP4) scPool.push(sc3);
      const relTargets = (craft.relics || []).slice(0, h.upg.addRelics || 0);
      for (let i = 0; i < aBonus; i++) relTargets.push(i % cols);
      if (h.volatility === 'high') relTargets.push(2);
      else if (h.volatility === 'extreme') { for (let c = 0; c < cols; c++) relTargets.push(c); }
      relTargets.forEach((reelIdx, i) => {
        const r = Math.max(0, Math.min(cols - 1, reelIdx));
        const sym = scPool[i % scPool.length];
        const pos = (i * 19 + 14) % base[r].length;
        base[r].splice(pos, 0, sym);
        fs[r].splice(pos % fs[r].length, 0, sym);
      });
    }

    // 5. Volatility Base-Strip Transformation
    const isSc = isGreece ? isGreeceScatter : isNorse ? isNorseScatter : isRomeScatter;
    if (h.volatility === 'high') {
      for (let r = 0; r < cols; r++) {
        base[r] = base[r].map((sym, idx) => ((sym === low1 || sym === low2) && (idx % 5 !== 0)) ? 'BLANK' : sym);
      }
    } else if (h.volatility === 'extreme') {
      for (let r = 0; r < cols; r++) {
        base[r] = base[r].map((sym) => (sym === orbSym || isSc(sym)) ? sym : 'BLANK');
      }
    }
    return { base, fs };
  }

  /* =========================================================================
     GREECE 6×4 CASCADING, ROME 5×4 DUEL & NORSE 6×5 CLUSTER EVALUATORS
     ========================================================================= */
  function drawEraOrbPrize(eraId, masteryActive = false) {
    if (eraId === 'greece') {
      if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 9000, tier: 'SUPER' };
      return GREECE_PEARL_LUT[csprngInt(GREECE_PEARL_LUT.length)];
    }
    if (eraId === 'norse') {
      if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 12000, tier: 'SUPER' };
      return NORSE_ORB_LUT[csprngInt(NORSE_ORB_LUT.length)];
    }
    if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 10000, tier: 'SUPER' };
    return ROME_DENARIUS_LUT[csprngInt(ROME_DENARIUS_LUT.length)];
  }

  function rollGladiatorDuelMult(isEmperor, duelBonusAdd = 0) {
    const table = [2, 2, 2, 3, 3, 3, 4, 4, 5, 5, 8, 10];
    const raw = table[csprngInt(table.length)] + Math.min(5, duelBonusAdd);
    return isEmperor ? raw * 2 : raw;
  }

  function evalGreeceGridOnce(grid, h, globalMult, stake) {
    const gwMult = h.wildMult * 2.0;
    const wins = [];
    let waysTotal = 0;
    const winCellMask = Array.from({ length: 6 }, () => [false, false, false, false]);

    for (const sym of GREECE_REG) {
      const pays = GREECE_PAYTABLE[sym];
      let count = 0, effWays = 1;
      const matched = [];
      for (let c = 0; c < 6; c++) {
        let sc = 0, wc = 0, gwc = 0;
        const rows = [];
        for (let r = 0; r < 4; r++) {
          const cell = grid[c][r];
          if (cell === sym) { sc++; rows.push(r); }
          else if (cell === 'W_G') { wc++; rows.push(r); }
          else if (cell === 'GW_G') { gwc++; rows.push(r); }
        }
        if (sc + wc + gwc === 0) break;
        count++;
        effWays *= (sc + h.wildMult * wc + gwMult * gwc);
        matched.push(rows);
      }
      if (pays[count]) {
        const boost = count >= 5 ? h.fiveKindBoost : count === 4 ? h.fourKindBoost : h.lowKindBoost;
        const payout = (pays[count] / BASE_COST) * effWays * globalMult * h.payMult * boost * stake;
        waysTotal += payout;
        wins.push({ sym, count, effWays, payout });
        for (let c = 0; c < count; c++) for (const r of matched[c]) winCellMask[c][r] = true;
      }
    }
    return { wins, waysTotal, winCellMask };
  }

  function resolveGreeceCascades(strips, stops, h, startMult, stake, persistentMult = false) {
    const cursors = stops.slice();
    const grid = Array.from({ length: 6 }, (_, c) => {
      const st = strips[c], L = st.length, s = stops[c];
      return [st[s % L], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
    });

    const steps = [];
    let curMult = startMult;
    let totalWin = 0;

    for (let stepIdx = 0; stepIdx < 12; stepIdx++) {
      const ev = evalGreeceGridOnce(grid, h, curMult, stake);
      if (ev.waysTotal <= 0) break;
      totalWin += ev.waysTotal;
      const beforeGrid = grid.map((col) => [...col]);
      const shatterMask = Array.from({ length: 6 }, () => [false, false, false, false]);
      const dropRows = Array.from({ length: 6 }, () => [0, 0, 0, 0]);

      // Shatter winning regular/wild cells, compute exact physics drop distance for surviving & new symbols!
      for (let c = 0; c < 6; c++) {
        const kept = []; // { sym, fromRow }
        for (let r = 3; r >= 0; r--) {
          const sym = grid[c][r];
          const shatter = ev.winCellMask[c][r] && (GREECE_REG_SET.has(sym) || isGreeceWild(sym));
          shatterMask[c][r] = shatter;
          if (!shatter) kept.unshift({ sym, fromRow: r });
        }
        const need = 4 - kept.length;
        const st = strips[c], L = st.length;
        const incoming = [];
        for (let k = 0; k < need; k++) {
          cursors[c] = (cursors[c] - 1 + L) % L;
          incoming.unshift({ sym: st[cursors[c]], fromRow: -(k + 1) });
        }
        const fullCol = incoming.concat(kept);
        grid[c] = fullCol.map((x) => x.sym);
        for (let r = 0; r < 4; r++) {
          dropRows[c][r] = r - fullCol[r].fromRow;
        }
      }

      const nextMult = curMult + h.cascadeStep;
      steps.push({
        grid: beforeGrid,
        nextGrid: grid.map((col) => [...col]),
        winCellMask: ev.winCellMask,
        shatterMask,
        dropRows,
        wins: ev.wins,
        stepWin: ev.waysTotal,
        cascadeMult: curMult,
        nextCascadeMult: nextMult,
      });
      curMult = nextMult;
    }

    // Count bonus symbols on the final settled 6×4 grid
    let pearlCoords = [], boltCoords = [], oracleCoords = [], labCoords = [];
    for (let c = 0; c < 6; c++) {
      for (let r = 0; r < 4; r++) {
        const s = grid[c][r];
        if (s === 'PEARL') pearlCoords.push({ col: c, row: r });
        else if (s === 'BOLT') boltCoords.push({ col: c, row: r });
        else if (s === 'ORACLE') oracleCoords.push({ col: c, row: r });
        else if (s === 'LABYRINTH') labCoords.push({ col: c, row: r });
      }
    }

    return {
      finalGrid: grid, steps, cascadeCount: steps.length,
      endMult: persistentMult ? curMult : startMult,
      totalWin, pearlCoords, boltCoords, oracleCoords, labCoords,
    };
  }

  function evaluateRomeGrid(grid, h, globalMult, stake, stickyDuelMap = null) {
    const duelMults = {};
    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 4; r++) {
        const key = `${c},${r}`;
        if (stickyDuelMap && stickyDuelMap[key]) {
          grid[c][r] = stickyDuelMap[key].sym;
          duelMults[key] = stickyDuelMap[key].mult;
        } else if (isRomeWild(grid[c][r])) {
          duelMults[key] = rollGladiatorDuelMult(grid[c][r] === 'GW_R', h.duelBonusAdd);
        }
      }
    }

    const wins = [];
    let waysTotal = 0;
    const winCellMask = Array.from({ length: 5 }, () => [false, false, false, false]);

    for (const sym of ROME_REG) {
      const pays = ROME_PAYTABLE[sym];
      let count = 0, effWays = 1, duelAddSum = 0;
      const matched = [];
      for (let c = 0; c < 5; c++) {
        let sc = 0, wc = 0, colDuelBonus = 0;
        const rows = [];
        for (let r = 0; r < 4; r++) {
          const cell = grid[c][r];
          if (cell === sym) { sc++; rows.push(r); }
          else if (isRomeWild(cell)) { wc++; colDuelBonus += (duelMults[`${c},${r}`] || 2); rows.push(r); }
        }
        if (sc + wc === 0) break;
        count++;
        effWays *= (sc + wc);
        duelAddSum += colDuelBonus;
        matched.push(rows);
      }
      if (pays[count]) {
        const boost = count >= 5 ? h.fiveKindBoost : count === 4 ? h.fourKindBoost : h.lowKindBoost;
        const duelMultTotal = duelAddSum > 0 ? (1 + duelAddSum * 0.65) : 1;
        const payout = (pays[count] / BASE_COST) * effWays * duelMultTotal * globalMult * h.payMult * boost * stake;
        waysTotal += payout;
        wins.push({ sym, count, effWays, duelMultTotal, payout });
        for (let c = 0; c < count; c++) for (const r of matched[c]) winCellMask[c][r] = true;
      }
    }

    const denariusCoords = [], arenaCoords = [], raceCoords = [], triumphCoords = [];
    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 4; r++) {
        const s = grid[c][r];
        if (s === 'DENARIUS') denariusCoords.push({ col: c, row: r });
        else if (s === 'ARENA') arenaCoords.push({ col: c, row: r });
        else if (s === 'RACE') raceCoords.push({ col: c, row: r });
        else if (s === 'TRIUMPH') triumphCoords.push({ col: c, row: r });
      }
    }
    const maxDuelMult = Object.values(duelMults).reduce((a, b) => Math.max(a, b), 0);
    return {
      wins, waysTotal, totalWin: waysTotal, winCellMask, duelMults, maxDuelMult,
      denariusCoords, arenaCoords, raceCoords, triumphCoords,
    };
  }

  /* =========================================================================
     NORSE 6×5 CLUSTER-PAYS + RUNE MULTIPLIER SPOTS EVALUATOR
     ========================================================================= */
  function createEmptyRuneSpots() {
    return Array.from({ length: 6 }, () => [0, 0, 0, 0, 0]);
  }

  function cloneRuneSpots(spots) {
    if (!spots) return createEmptyRuneSpots();
    return spots.map((col) => col.slice());
  }

  function evalNorseGridOnce(grid, runeSpots, h, globalMult, stake) {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const wins = [];
    let clusterTotal = 0;
    let maxClusterSize = 0;
    const winCellMask = Array.from({ length: 6 }, () => [false, false, false, false, false]);

    for (const sym of NORSE_REG) {
      const visited = Array.from({ length: 6 }, () => [false, false, false, false, false]);
      for (let c = 0; c < 6; c++) {
        for (let r = 0; r < 5; r++) {
          if (visited[c][r] || grid[c][r] !== sym) continue;
          const queue = [[c, r]];
          visited[c][r] = true;
          const cells = [];
          let wc = 0, gwc = 0;
          while (queue.length > 0) {
            const [cc, rr] = queue.shift();
            cells.push([cc, rr]);
            const cur = grid[cc][rr];
            if (cur === 'W_N') wc++;
            else if (cur === 'GW_N') gwc++;
            for (const [dc, dr] of dirs) {
              const nc = cc + dc, nr = rr + dr;
              if (nc < 0 || nc >= 6 || nr < 0 || nr >= 5 || visited[nc][nr]) continue;
              const ns = grid[nc][nr];
              if (ns === sym || isNorseWild(ns)) {
                visited[nc][nr] = true;
                queue.push([nc, nr]);
              }
            }
          }
          const size = cells.length;
          if (size >= 5) {
            if (size > maxClusterSize) maxClusterSize = size;
            const basePay = getNorseClusterPay(sym, size);
            let spotSum = 0;
            for (const [cc, rr] of cells) {
              winCellMask[cc][rr] = true;
              if (runeSpots[cc][rr] > 0) spotSum += runeSpots[cc][rr];
            }
            const spotMult = spotSum > 0 ? Math.max(1, spotSum * h.runeSpotScale) : 1;
            const wildBoost = 1 + wc * Math.max(0.5, (h.wildMult - 1) * 0.55) + gwc * Math.max(1.2, h.wildMult);
            const volBoost = size >= 9 ? h.fiveKindBoost : size >= 7 ? h.fourKindBoost : h.lowKindBoost;
            const payout = (basePay / BASE_COST) * spotMult * wildBoost * globalMult * h.payMult * volBoost * stake;
            clusterTotal += payout;
            wins.push({ sym, count: size, spotMult, wildBoost, payout, cells });
          }
        }
      }
    }
    return { wins, clusterTotal, maxClusterSize, winCellMask };
  }

  function resolveNorseClusters(strips, stops, h, initRuneSpots, stake, persistentSpots = false, globalMult = 1) {
    const cursors = stops.slice();
    const grid = Array.from({ length: 6 }, (_, c) => {
      const st = strips[c], L = st.length, s = stops[c];
      return [st[s % L], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L], st[(s + 4) % L]];
    });
    const runeSpots = cloneRuneSpots(initRuneSpots);
    const steps = [];
    let totalWin = 0;
    let maxClusterSize = 0;

    for (let stepIdx = 0; stepIdx < 12; stepIdx++) {
      const ev = evalNorseGridOnce(grid, runeSpots, h, globalMult, stake);
      if (ev.clusterTotal <= 0) break;
      totalWin += ev.clusterTotal;
      if (ev.maxClusterSize > maxClusterSize) maxClusterSize = ev.maxClusterSize;
      const beforeGrid = grid.map((col) => [...col]);
      const beforeSpots = cloneRuneSpots(runeSpots);
      const shatterMask = Array.from({ length: 6 }, () => [false, false, false, false, false]);
      const dropRows = Array.from({ length: 6 }, () => [0, 0, 0, 0, 0]);

      for (let c = 0; c < 6; c++) {
        const kept = [];
        for (let r = 4; r >= 0; r--) {
          const sym = grid[c][r];
          const shatter = ev.winCellMask[c][r] && (NORSE_REG_SET.has(sym) || isNorseWild(sym));
          shatterMask[c][r] = shatter;
          if (shatter) {
            const curSpot = runeSpots[c][r];
            runeSpots[c][r] = curSpot === 0 ? 2 : Math.min(h.maxRuneSpot, curSpot * 2);
          } else {
            kept.unshift({ sym, fromRow: r });
          }
        }
        const need = 5 - kept.length;
        const st = strips[c], L = st.length;
        const incoming = [];
        for (let k = 0; k < need; k++) {
          cursors[c] = (cursors[c] - 1 + L) % L;
          incoming.unshift({ sym: st[cursors[c]], fromRow: -(k + 1) });
        }
        const fullCol = incoming.concat(kept);
        grid[c] = fullCol.map((x) => x.sym);
        for (let r = 0; r < 5; r++) dropRows[c][r] = r - fullCol[r].fromRow;
      }

      steps.push({
        grid: beforeGrid,
        nextGrid: grid.map((col) => [...col]),
        beforeSpots,
        afterSpots: cloneRuneSpots(runeSpots),
        winCellMask: ev.winCellMask,
        shatterMask,
        dropRows,
        wins: ev.wins,
        stepWin: ev.clusterTotal,
        maxClusterSize: ev.maxClusterSize,
      });
    }

    const orbCoords = [], fsCoords = [], wheelCoords = [];
    for (let c = 0; c < 6; c++) {
      for (let r = 0; r < 5; r++) {
        const s = grid[c][r];
        if (s === 'BIFROST') orbCoords.push({ col: c, row: r });
        else if (s === 'RAGNAROK') fsCoords.push({ col: c, row: r });
        else if (s === 'YGGDRASIL') wheelCoords.push({ col: c, row: r });
      }
    }

    return {
      finalGrid: grid,
      steps,
      cascadeCount: steps.length,
      maxClusterSize,
      endRuneSpots: persistentSpots ? runeSpots : createEmptyRuneSpots(),
      totalWin,
      orbCoords,
      fsCoords,
      wheelCoords,
    };
  }

  /* =========================================================================
     GREECE & ROME BONUS SIMULATORS + LIVE CSPRNG MATH ESTIMATOR
     ========================================================================= */
  function simPoseidonCollectorFast(initCount, h, stake = 1, progMults = null) {
    const jp = GREECE_JACKPOTS;
    const locked = [];
    const hitTiers = new Set();
    const valOf = (p) => p.tier
      ? (jp[p.tier].seed + (progMults ? (progMults[p.tier] || 0) : 0)) * h.jackpotMult * stake
      : p.mult * h.orbCrownMult * stake;

    for (let i = 0; i < initCount; i++) {
      const p = drawEraOrbPrize('greece', h.hasMastery);
      if (p.tier) hitTiers.add(p.tier);
      locked.push({ val: valOf(p), isTrident: false });
    }
    let maxLives = h.holdStartLives;
    let lives = maxLives;
    const tridentPermille = 110 + (h.upg.vaultMastery || 0) * 20;
    const modOrbPermille = (8 + (h.pb?.modOrbBonusPct || 0)) * 10;
    const totalCells = 24; // 6×4 grid!

    while (lives > 0 && locked.length < totalCells) {
      const emp = totalCells - locked.length;
      let got = 0;
      for (let i = 0; i < emp; i++) {
        if (csprngInt(1000) < h.holdHitPermille) {
          got++;
          const rMod = csprngInt(1000);
          if (rMod < modOrbPermille) {
            const mo = drawModifierOrb(maxLives < 5);
            if (mo.mod === 'COLLECT') {
              const stdSum = locked.filter((x) => !x.isMod).reduce((a, x) => a + x.val, 0);
              locked.push({ val: Math.max(stake * h.orbCrownMult * 3, stdSum * 0.55), isTrident: true, isMod: true });
            } else if (mo.mod === 'DOUBLE') {
              const pool = locked.filter((x) => !x.isMod);
              const picks = Math.min(pool.length, 2);
              for (let k = 0; k < picks; k++) pool[csprngInt(pool.length)].val *= 2;
              locked.push({ val: stake * h.orbCrownMult * 2, isTrident: true, isMod: true });
            } else {
              maxLives = Math.min(5, maxLives + 1);
              locked.push({ val: stake * h.orbCrownMult * 2.5, isTrident: true, isMod: true });
            }
          } else if (rMod < modOrbPermille + tridentPermille) {
            // POSEIDON TRIDENT COLLECTOR: scoops up to 40% of standard pearls + boosts 2 pearls +25%!
            const std = locked.filter((x) => !x.isMod);
            const scoop = std.reduce((a, x) => a + x.val, 0) * 0.40;
            for (let k = 0; k < Math.min(2, std.length); k++) std[csprngInt(std.length)].val *= 1.25;
            locked.push({ val: Math.max(stake * h.orbCrownMult * 2, scoop), isTrident: true, isMod: true });
          } else {
            const p = drawEraOrbPrize('greece', h.hasMastery);
            if (p.tier) hitTiers.add(p.tier);
            locked.push({ val: valOf(p), isTrident: false });
          }
        }
      }
      if (got > 0) lives = maxLives;
      else lives--;
    }

    let total = locked.reduce((a, x) => a + x.val, 0);
    const hitGrand = locked.length >= totalCells;
    if (hitGrand) {
      total += (jp.GRAND.seed + (progMults ? (progMults.GRAND || 0) : 0)) * h.jackpotMult * stake;
      hitTiers.add('GRAND');
    }
    return { total, lockedCount: locked.length, hitGrand, hitTiers };
  }

  function simOlympusFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0, bonusStartMult = 1) {
    let spinsLeft = h.baseFsSpins + bonusSpins;
    let persistMult = Math.max(1, bonusStartMult);
    let total = 0, guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      const stops = stripsFs.map((st) => csprngInt(st.length));
      const res = resolveGreeceCascades(stripsFs, stops, h, persistMult, stake * h.bonusPayMult, true);
      total += res.totalWin;
      persistMult = res.endMult;
      if (res.boltCoords.length >= 3) spinsLeft += 4;
      if (h.hasP1 && res.pearlCoords.length >= 6) {
        total += simPoseidonCollectorFast(res.pearlCoords.length, h, stake, progMults).total;
      }
    }
    return { total, finalMult: persistMult, spinsPlayed: guard };
  }

  function simOracleWheelFast(stripsFs, h, stake = 1, progMults = null) {
    const jp = GREECE_JACKPOTS;
    // Outer ring: instant mults or ADVANCE to Inner Ring
    const roll = csprngInt(100);
    if (roll < 35) return { total: (18 + csprngInt(24)) * h.bonusPayMult * stake, label: 'DRACHMA MULT' };
    if (roll < 62) return { total: (jp.MINI.seed + (progMults?.MINI || 0)) * h.jackpotMult * stake, label: 'MINI JACKPOT', tier: 'MINI' };
    if (roll < 82) return { total: (jp.MINOR.seed + (progMults?.MINOR || 0)) * h.jackpotMult * stake, label: 'MINOR JACKPOT', tier: 'MINOR' };
    if (roll < 94) {
      const fs = simOlympusFsFast(stripsFs, h, stake, progMults, 2, 3);
      return { total: fs.total, label: 'SUPER OLYMPUS FS' };
    }
    return { total: (jp.MAJOR.seed + (progMults?.MAJOR || 0)) * h.jackpotMult * stake, label: 'MAJOR JACKPOT', tier: 'MAJOR' };
  }

  function simLabyrinthFast(h, stake = 1) {
    // Average player picks 3 safe chambers out of 5 before banking!
    let mult = 8;
    for (let floor = 1; floor <= 4; floor++) {
      if (csprngInt(5) === 0 && floor >= 3) { mult *= 0.5; break; } // Minotaur hit halves loot
      mult += (8 + floor * 6);
    }
    return { total: mult * h.bonusPayMult * stake };
  }

  function simCaesarTriumphFast(initCount, h, stake = 1, progMults = null) {
    const jp = ROME_JACKPOTS;
    const totalCells = 20; // 5×4 Arena!
    const locked = [];
    const hitTiers = new Set();
    const valOf = (p) => p.tier
      ? (jp[p.tier].seed + (progMults ? (progMults[p.tier] || 0) : 0)) * h.jackpotMult * stake
      : p.mult * h.orbCrownMult * stake;

    for (let i = 0; i < initCount; i++) {
      const p = drawEraOrbPrize('rome', h.hasMastery);
      if (p.tier) hitTiers.add(p.tier);
      locked.push({ val: valOf(p), role: 'COIN' });
    }
    let maxLives = h.holdStartLives;
    let lives = maxLives;
    const specialPermille = 150 + (h.upg.vaultMastery || 0) * 25;
    const modOrbPermille = (8 + (h.pb?.modOrbBonusPct || 0)) * 10;

    while (lives > 0 && locked.length < totalCells) {
      const emp = totalCells - locked.length;
      let got = 0;
      for (let i = 0; i < emp; i++) {
        if (csprngInt(1000) < h.holdHitPermille) {
          got++;
          const rRoll = csprngInt(1000);
          if (rRoll < modOrbPermille) {
            const mo = drawModifierOrb(maxLives < 5);
            if (mo.mod === 'COLLECT') {
              const stdSum = locked.filter((x) => x.role === 'COIN').reduce((a, x) => a + x.val, 0);
              locked.push({ val: Math.max(stake * h.orbCrownMult * 3, stdSum * 0.6), role: 'COLLECT' });
            } else if (mo.mod === 'DOUBLE') {
              const pool = locked.filter((x) => x.role === 'COIN');
              const picks = Math.min(pool.length, 2);
              for (let k = 0; k < picks; k++) pool[csprngInt(pool.length)].val *= 2;
              locked.push({ val: stake * h.orbCrownMult * 2.5, role: 'DOUBLE' });
            } else {
              maxLives = Math.min(5, maxLives + 1);
              locked.push({ val: stake * h.orbCrownMult * 3, role: 'LIFE' });
            }
          } else if (rRoll < modOrbPermille + specialPermille) {
            const spRoll = csprngInt(10);
            const std = locked.filter((x) => x.role === 'COIN');
            if (spRoll < 5) {
              const sum = std.reduce((a, x) => a + x.val, 0) * 0.45;
              locked.push({ val: Math.max(stake * h.orbCrownMult * 2, sum), role: 'CENTURION' });
            } else if (spRoll < 9) {
              const targets = Math.min(std.length, 2);
              for (let k = 0; k < targets; k++) std[csprngInt(std.length)].val *= 1.5;
              locked.push({ val: stake * h.orbCrownMult * 2.5, role: 'SENATOR' });
            } else {
              for (const x of std) x.val *= 1.25;
              locked.push({ val: stake * h.orbCrownMult * 4, role: 'CAESAR' });
            }
          } else {
            const p = drawEraOrbPrize('rome', h.hasMastery);
            if (p.tier) hitTiers.add(p.tier);
            locked.push({ val: valOf(p), role: 'COIN' });
          }
        }
      }
      if (got > 0) lives = maxLives;
      else lives--;
    }

    let total = locked.reduce((a, x) => a + x.val, 0);
    const hitGrand = locked.length >= totalCells;
    if (hitGrand) {
      total += (jp.GRAND.seed + (progMults ? (progMults.GRAND || 0) : 0)) * h.jackpotMult * stake;
      hitTiers.add('GRAND');
    }
    return { total, lockedCount: locked.length, hitGrand, hitTiers };
  }

  function simColosseumFsFast(stripsFs, h, stake = 1, progMults = null) {
    let spinsLeft = h.baseFsSpins;
    const sticky = {}; // "c,r" -> { sym, mult }
    let total = 0, guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      const grid = stripsFs.map((st) => {
        const L = st.length, s = csprngInt(L);
        return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
      });
      // Existing sticky Gladiator Wilds duel again for +1× to +3×!
      for (const k of Object.keys(sticky)) {
        if (csprngInt(100) < 42) sticky[k].mult = Math.min(25, sticky[k].mult + 1 + csprngInt(3));
      }
      const ev = evaluateRomeGrid(grid, h, h.bonusPayMult, stake, sticky);
      // Cap sticky Gladiator Wilds at 6 so Colosseum Battles are thrilling without overflowing
      for (const [k, m] of Object.entries(ev.duelMults)) {
        if (!sticky[k] && Object.keys(sticky).length < 6) {
          sticky[k] = { sym: grid[Number(k.split(',')[0])][Number(k.split(',')[1])], mult: m };
        }
      }
      total += ev.totalWin;
      if (ev.arenaCoords.length >= 3) spinsLeft += 4;
      if (h.hasP1 && ev.denariusCoords.length >= 6) {
        total += simCaesarTriumphFast(ev.denariusCoords.length, h, stake, progMults).total;
      }
    }
    return { total, stickyCount: Object.keys(sticky).length, spinsPlayed: guard };
  }

  function simChariotRaceFast(h, stake = 1, progMults = null) {
    const jp = ROME_JACKPOTS;
    const pos = [0, 0, 0, 0]; // MINI, MINOR, MAJOR, GRAND
    const tiers = ['MINI', 'MINOR', 'MAJOR', 'GRAND'];
    const weights = [38, 32, 22, 8];
    let winner = 0, laps = 0;
    while (laps < 40) {
      laps++;
      const roll = csprngInt(100);
      let acc = 0, pick = 0;
      for (let i = 0; i < 4; i++) { acc += weights[i]; if (roll < acc) { pick = i; break; } }
      pos[pick]++;
      if (pos[pick] >= 6) { winner = pick; break; }
    }
    const tier = tiers[winner];
    const jpWin = (jp[tier].seed + (progMults ? (progMults[tier] || 0) : 0)) * h.jackpotMult * stake;
    const lapBonus = laps * 2.5 * h.bonusPayMult * stake;
    return { total: jpWin + lapBonus, winnerTier: tier, laps };
  }

  function simValhallaHoardFast(initCount, h, stake = 1, progMults = null) {
    const jp = NORSE_JACKPOTS;
    const totalCells = 30; // 6×5 Valhalla board!
    const locked = [];
    const hitTiers = new Set();
    const valOf = (p) => p.tier
      ? (jp[p.tier].seed + (progMults ? (progMults[p.tier] || 0) : 0)) * h.jackpotMult * stake
      : p.mult * h.orbCrownMult * stake;

    for (let i = 0; i < initCount; i++) {
      const p = drawEraOrbPrize('norse', h.hasMastery);
      if (p.tier) hitTiers.add(p.tier);
      locked.push({ val: valOf(p), mod: null });
    }
    let maxLives = h.holdStartLives;
    let lives = maxLives;
    const modPermille = (8 + (h.upg.vaultMastery || 0) * 1.5 + (h.pb?.modOrbBonusPct || 0)) * 10;

    while (lives > 0 && locked.length < totalCells) {
      const emp = totalCells - locked.length;
      let got = 0;
      for (let i = 0; i < emp; i++) {
        if (csprngInt(1000) < h.holdHitPermille) {
          got++;
          if (csprngInt(1000) < modPermille) {
            const mo = drawModifierOrb(maxLives < 5);
            if (mo.mod === 'COLLECT') {
              const stdSum = locked.filter((x) => !x.mod).reduce((a, x) => a + x.val, 0);
              locked.push({ val: Math.max(stake * h.orbCrownMult * 3, stdSum * 0.55), mod: 'COLLECT' });
            } else if (mo.mod === 'DOUBLE') {
              const pool = locked.filter((x) => !x.mod);
              const picks = Math.min(pool.length, 2);
              for (let k = 0; k < picks; k++) pool[csprngInt(pool.length)].val *= 2;
              locked.push({ val: stake * h.orbCrownMult * 2.5, mod: 'DOUBLE' });
            } else {
              maxLives = Math.min(5, maxLives + 1);
              locked.push({ val: stake * h.orbCrownMult * 3, mod: 'LIFE' });
            }
          } else {
            const p = drawEraOrbPrize('norse', h.hasMastery);
            if (p.tier) hitTiers.add(p.tier);
            locked.push({ val: valOf(p), mod: null });
          }
        }
      }
      if (got > 0) lives = maxLives;
      else lives--;
    }

    let total = locked.reduce((a, x) => a + x.val, 0);
    const hitGrand = locked.length >= totalCells;
    if (hitGrand) {
      total += (jp.GRAND.seed + (progMults ? (progMults.GRAND || 0) : 0)) * h.jackpotMult * stake;
      hitTiers.add('GRAND');
    }
    return { total, lockedCount: locked.length, hitGrand, hitTiers };
  }

  function simRagnarokFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0) {
    let spinsLeft = h.baseFsSpins + bonusSpins;
    let runeSpots = createEmptyRuneSpots();
    let total = 0, guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      const stops = stripsFs.map((st) => csprngInt(st.length));
      const res = resolveNorseClusters(stripsFs, stops, h, runeSpots, stake * h.bonusPayMult, true, 1);
      total += res.totalWin;
      runeSpots = res.endRuneSpots;
      if (res.fsCoords.length >= 3) spinsLeft += 4;
      if (h.hasP1 && res.orbCoords.length >= 6) {
        total += simValhallaHoardFast(res.orbCoords.length, h, stake, progMults).total;
      }
    }
    return { total, spinsPlayed: guard };
  }

  function simNineRealmsWheelFast(stripsFs, h, stake = 1, progMults = null) {
    const jp = NORSE_JACKPOTS;
    const roll = csprngInt(100);
    if (roll < 32) return { total: (24 + csprngInt(30)) * h.bonusPayMult * stake, label: 'MIDGARD BOUNTY' };
    if (roll < 58) return { total: (jp.MINI.seed + (progMults?.MINI || 0)) * h.jackpotMult * stake, label: 'MINI JACKPOT', tier: 'MINI' };
    if (roll < 78) return { total: (jp.MINOR.seed + (progMults?.MINOR || 0)) * h.jackpotMult * stake, label: 'MINOR JACKPOT', tier: 'MINOR' };
    if (roll < 92) {
      const fs = simRagnarokFsFast(stripsFs, h, stake, progMults, 2);
      return { total: fs.total, label: 'SUPER RAGNAROK FS' };
    }
    return { total: (jp.MAJOR.seed + (progMults?.MAJOR || 0)) * h.jackpotMult * stake, label: 'MAJOR JACKPOT', tier: 'MAJOR' };
  }

  function runEraSample(eraId, eraState, stripsBase, stripsFs, meta, sampleCount = 2400) {
    const h = getEraHelpers(eraId, eraState, meta);
    const isGreece = eraId === 'greece';
    const isNorse = eraId === 'norse';
    const jp = isGreece ? GREECE_JACKPOTS : isNorse ? NORSE_JACKPOTS : ROME_JACKPOTS;
    const progPerSpin = h.hasP1
      ? Object.values(jp).filter((j) => !j.masteryOnly || h.hasMastery).reduce((a, j) => a + j.contrib, 0) * h.jackpotMult
      : 0;

    let totalRet = 0, baseWaysSum = 0, hrHits = 0, fsHits = 0, spHits = 0;
    const r1Len = stripsBase[0].length;
    const r1Hist = new Int32Array(r1Len);

    for (let i = 0; i < sampleCount; i++) {
      const stops = stripsBase.map((st) => csprngInt(st.length));
      r1Hist[stops[0]]++;
      let ret = progPerSpin;

      if (isGreece) {
        const res = resolveGreeceCascades(stripsBase, stops, h, 1, 1, false);
        baseWaysSum += res.totalWin;
        ret += res.totalWin;
        if (h.hasP1 && res.pearlCoords.length >= 6) {
          hrHits++;
          ret += simPoseidonCollectorFast(res.pearlCoords.length, h, 1, null).total;
        }
        if (h.hasP2 && res.boltCoords.length > 0) {
          if (res.boltCoords.length >= 3 || csprngInt(1000) < h.basePopPermille * res.boltCoords.length) {
            fsHits++;
            ret += simOlympusFsFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP3 && res.oracleCoords.length > 0) {
          if (res.oracleCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.85) * res.oracleCoords.length) {
            spHits++;
            ret += simOracleWheelFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP4 && res.labCoords.length > 0) {
          if (res.labCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.75) * res.labCoords.length) {
            spHits++;
            ret += simLabyrinthFast(h, 1).total;
          }
        }
      } else if (isNorse) {
        const res = resolveNorseClusters(stripsBase, stops, h, null, 1, false, 1);
        baseWaysSum += res.totalWin;
        ret += res.totalWin;
        if (h.hasP1 && res.orbCoords.length >= 6) {
          hrHits++;
          ret += simValhallaHoardFast(res.orbCoords.length, h, 1, null).total;
        }
        if (h.hasP2 && res.fsCoords.length > 0) {
          if (res.fsCoords.length >= 3 || csprngInt(1000) < h.basePopPermille * res.fsCoords.length) {
            fsHits++;
            ret += simRagnarokFsFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP3 && res.wheelCoords.length > 0) {
          if (res.wheelCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.85) * res.wheelCoords.length) {
            spHits++;
            ret += simNineRealmsWheelFast(stripsFs, h, 1, null).total;
          }
        }
      } else {
        const grid = stripsBase.map((st, c) => {
          const L = st.length, s = stops[c];
          return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
        });
        const ev = evaluateRomeGrid(grid, h, 1, 1, null);
        baseWaysSum += ev.totalWin;
        ret += ev.totalWin;
        if (h.hasP1 && ev.denariusCoords.length >= 6) {
          hrHits++;
          ret += simCaesarTriumphFast(ev.denariusCoords.length, h, 1, null).total;
        }
        if (h.hasP2 && ev.arenaCoords.length > 0) {
          if (ev.arenaCoords.length >= 3 || csprngInt(1000) < h.basePopPermille * ev.arenaCoords.length) {
            fsHits++;
            ret += simColosseumFsFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP3 && ev.raceCoords.length > 0) {
          if (ev.raceCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.85) * ev.raceCoords.length) {
            spHits++;
            ret += simChariotRaceFast(h, 1, null).total;
          }
        }
      }
      totalRet += ret;
    }

    const baseWays = baseWaysSum / sampleCount;
    // Reference base ways for Extreme mode Bounties & Golden Events
    let refBaseWays = baseWays;
    if (h.volatility === 'extreme') {
      let refSum = 0;
      const refN = Math.min(400, sampleCount);
      for (let i = 0; i < refN; i++) {
        const st = stripsFs.map((s) => csprngInt(s.length));
        if (isGreece) refSum += resolveGreeceCascades(stripsFs, st, h, 1, 1, false).totalWin;
        else if (isNorse) refSum += resolveNorseClusters(stripsFs, st, h, null, 1, false, 1).totalWin;
        else {
          const g = stripsFs.map((s, c) => [s[st[c]], s[(st[c] + 1) % s.length], s[(st[c] + 2) % s.length], s[(st[c] + 3) % s.length]]);
          refSum += evaluateRomeGrid(g, h, 1, 1, null).totalWin;
        }
      }
      refBaseWays = Math.max(0.35, refSum / refN);
    }

    const exp = sampleCount / r1Len;
    let chi2 = 0;
    for (let i = 0; i < r1Len; i++) { const d = r1Hist[i] - exp; chi2 += (d * d) / exp; }

    return {
      rawRtp: totalRet / sampleCount,
      baseWays,
      refBaseWays,
      hrHits, fsHits, spHits,
      hrOneIn: hrHits > 0 ? sampleCount / hrHits : (h.hasP1 ? sampleCount : Infinity),
      fsOneIn: fsHits > 0 ? sampleCount / fsHits : (h.hasP2 ? sampleCount : Infinity),
      spOneIn: spHits > 0 ? sampleCount / spHits : Infinity,
      chi2, df: r1Len - 1,
    };
  }

  /* =========================================================================
     BESPOKE SVG SYMBOL ARTWORK FOR ANCIENT GREECE, ANCIENT ROME & WONDERS
     ========================================================================= */
  function getEraSymbolSVG(eraId, sym, wildMult = 1, duelMult = null) {
    if (sym === 'BLANK') {
      const stroke = eraId === 'greece' ? '#395575' : eraId === 'norse' ? '#3a6678' : '#63413a';
      const fill = eraId === 'greece' ? '#0e1622' : eraId === 'norse' ? '#0b1822' : '#1a1110';
      return `<svg viewBox="0 0 100 100"><polygon points="22,14 78,14 86,22 86,78 78,86 22,86 14,78 14,22" fill="${fill}" stroke="${stroke}" stroke-width="2"/><polygon points="50,34 62,50 50,66 38,50" fill="none" stroke="${stroke}" stroke-width="1.8" opacity="0.65"/></svg>`;
    }

    if (eraId === 'norse') {
      switch (sym) {
        case 'ODIN':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#0d1e2e" stroke="#ffe484" stroke-width="3"/><path d="M22,52 C14,34 22,16 36,24 L42,36 L50,18 L58,36 L64,24 C78,16 86,34 78,52 Z" fill="url(#gGoldSun)" stroke="#fff4c4" stroke-width="2"/><rect x="24" y="50" width="52" height="14" rx="4" fill="#183852" stroke="#7de8ff" stroke-width="2"/><circle cx="38" cy="70" r="5" fill="#7de8ff"/><path d="M56,66 L68,74 M68,66 L56,74" stroke="#ffe484" stroke-width="2.6" stroke-linecap="round"/></svg>`;
        case 'THOR':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#0a2436" stroke="#82f0ff" stroke-width="2.8"/><rect x="20" y="22" width="60" height="32" rx="6" fill="#9fb6cc" stroke="#e6f7ff" stroke-width="2.6"/><path d="M36,28 L52,48 M58,28 L46,48" stroke="#62e8ff" stroke-width="2.5"/><rect x="44" y="54" width="12" height="30" rx="3" fill="#8a5422" stroke="#ffe484" stroke-width="2"/><circle cx="50" cy="84" r="6" fill="url(#gGoldSun)"/></svg>`;
        case 'FENRIR':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#1a1833" stroke="#b994ff" stroke-width="2.6"/><polygon points="24,26 38,40 50,34 62,40 76,26 72,62 50,82 28,62" fill="#5e6b85" stroke="#d9e6ff" stroke-width="2.2"/><polygon points="36,48 44,52 38,56" fill="#82f0ff"/><polygon points="64,48 56,52 62,56" fill="#82f0ff"/><path d="M38,66 L44,72 L50,66 L56,72 L62,66" fill="none" stroke="#ffffff" stroke-width="2.4"/></svg>`;
        case 'VALKYRIE':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#0e2a2c" stroke="#78f5be" stroke-width="2.6"/><path d="M16,44 C20,24 38,24 46,46 L34,64 C22,62 16,54 16,44 Z M84,44 C80,24 62,24 54,46 L66,64 C78,62 84,54 84,44 Z" fill="#e6f7ff" stroke="#78f5be" stroke-width="2"/><path d="M38,44 Q50,24 62,44 L60,76 L50,84 L40,76 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/></svg>`;
        case 'RAVEN':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="#141a2b" stroke="#8ad4ff" stroke-width="2.4"/><path d="M22,64 C28,34 46,24 68,26 L82,34 L66,42 C66,62 52,74 28,74 Z" fill="#1f293d" stroke="#a6c8ff" stroke-width="2.2"/><circle cx="62" cy="34" r="3.4" fill="#ffe484"/></svg>`;
        case 'SHIELD_N':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="#1c4a5c" stroke="#ffe484" stroke-width="4"/><path d="M50,12 L50,88 M12,50 L88,50" stroke="#78f5be" stroke-width="3.2"/><circle cx="50" cy="50" r="12" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/></svg>`;
        case 'HORN':
          return `<svg viewBox="0 0 100 100"><path d="M24,26 C26,64 52,82 80,74 C64,66 56,50 56,28 Z" fill="#e8d8b0" stroke="#8a5a18" stroke-width="2.6"/><rect x="20" y="22" width="40" height="10" rx="4" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.8"/><path d="M40,54 L58,48" stroke="#78f5be" stroke-width="4"/></svg>`;
        case 'AXE':
          return `<svg viewBox="0 0 100 100"><rect x="46" y="16" width="8" height="70" rx="3" fill="#8a5422" stroke="#ffe484" stroke-width="1.6"/><path d="M52,22 C74,16 84,32 82,54 C70,48 60,46 52,46 Z M48,24 C32,20 22,30 24,48 C34,44 42,44 48,44 Z" fill="#b8d4e8" stroke="#e8f7ff" stroke-width="2.2"/></svg>`;
        case 'RUNE':
          return `<svg viewBox="0 0 100 100"><polygon points="24,14 76,14 86,26 86,74 76,86 24,86 14,74 14,26" fill="#122634" stroke="#6ae8cf" stroke-width="2.6"/><path d="M40,26 L40,74 M40,34 L62,24 M40,50 L62,40" fill="none" stroke="#96f7ff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        case 'W_N':
        case 'GW_N': {
          const isG = sym === 'GW_N';
          const lbl = isG ? `ASGARD ${Math.round(wildMult * 2)}×` : (wildMult > 1 ? `BIFROST ${wildMult}×` : 'BIFROST');
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="${isG ? 'url(#gGoldenWild)' : 'url(#gLapisSun)'}" stroke="#78f5be" stroke-width="3"/><path d="M22,64 A28,28 0 0,1 78,64" fill="none" stroke="#ffe484" stroke-width="6"/><path d="M30,64 A20,20 0 0,1 70,64" fill="none" stroke="#62f5d8" stroke-width="5"/><path d="M38,64 A12,12 0 0,1 62,64" fill="none" stroke="#d49cff" stroke-width="4"/><rect x="8" y="68" width="84" height="22" rx="5" fill="#091a26" stroke="#78f5be" stroke-width="1.8"/><text x="50" y="83" text-anchor="middle" fill="#ffe794" font-family="Georgia,serif" font-weight="800" font-size="11">${lbl}</text></svg>`;
        }
        case 'BIFROST':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="38" fill="none" stroke="#78f5be" stroke-width="2.6" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="32" fill="url(#gScGreen)" stroke="#d4fff2" stroke-width="2.8"/><circle cx="41" cy="37" r="9" fill="#ffffff" opacity="0.5"/></svg>`;
        case 'RAGNAROK':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="url(#gScRed)" stroke="#82f0ff" stroke-width="2.8"/><path d="M26,56 C30,30 50,18 72,26 C60,40 58,52 68,62 L26,56 Z" fill="#ffe484" stroke="#5c2804" stroke-width="2"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#2b0c12" stroke="#82f0ff" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="11">RAGNAROK</text></svg>`;
        default:
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="url(#gScGreen)" stroke="#ffe484" stroke-width="2.8"/><path d="M50,66 L50,36 M50,48 L34,34 M50,48 L66,34" stroke="#ffe484" stroke-width="4.5" stroke-linecap="round"/><circle cx="50" cy="28" r="14" fill="#78f5be" opacity="0.85"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#092920" stroke="#ffe484" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="10">YGGDRASIL</text></svg>`;
      }
    }

    if (eraId === 'greece') {
      switch (sym) {
        case 'ZEUS':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#0d2347" stroke="#ffe484" stroke-width="3"/><polygon points="18,62 28,28 42,46 50,20 58,46 72,28 82,62" fill="url(#gGoldSun)" stroke="#fff4bf" stroke-width="2"/><rect x="18" y="62" width="64" height="14" rx="4" fill="#1e56a0" stroke="#ffe484" stroke-width="2"/><polygon points="50,34 56,50 48,50 54,64 42,48 50,48" fill="#82e8ff"/></svg>`;
        case 'ATHENA':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#0d233d" stroke="#8ad4ff" stroke-width="2.6"/><path d="M24,62 C20,44 26,34 33,34 L36,74 C27,72 25,68 24,62 Z M76,62 C80,44 74,34 67,34 L64,74 C73,72 75,68 76,62 Z" fill="#9c6a22" stroke="#ffe494" stroke-width="1.6"/><path d="M33,46 Q50,40 67,46 L65,78 Q50,86 35,78 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.8"/><path d="M40,60 L45,64 L50,60 L55,64 L60,60 M42,69 L47,73 L50,69 L53,73 L58,69" fill="none" stroke="#6e4108" stroke-width="1.8" stroke-linecap="round"/><path d="M27,20 L38,28 Q50,24 62,28 L73,20 L69,36 Q68,52 50,53 Q32,52 31,36 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.8"/><path d="M32,33 Q42,27 50,37 Q58,27 68,33 Q65,48 50,49 Q35,48 32,33 Z" fill="#17304d" stroke="#ffe89c" stroke-width="1.4"/><circle cx="40" cy="39" r="6.8" fill="#ffe066" stroke="#101c2c" stroke-width="1.6"/><circle cx="60" cy="39" r="6.8" fill="#ffe066" stroke="#101c2c" stroke-width="1.6"/><circle cx="40" cy="39" r="3.2" fill="#0c1828"/><circle cx="60" cy="39" r="3.2" fill="#0c1828"/><circle cx="38.2" cy="37.2" r="1.4" fill="#ffffff"/><circle cx="58.2" cy="37.2" r="1.4" fill="#ffffff"/><polygon points="46,44 54,44 50,53" fill="#ffad33" stroke="#5c3004" stroke-width="1.2"/><path d="M41,80 L38,87 M44,80 L44,87 M56,80 L56,87 M59,80 L62,87" stroke="#ffe484" stroke-width="2.2" stroke-linecap="round"/></svg>`;
        case 'POSEIDON':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#092d38" stroke="#59e8d0" stroke-width="2.6"/><path d="M50,14 L50,86 M28,22 L28,48 Q50,58 72,48 L72,22" fill="none" stroke="#ffe484" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><polygon points="50,8 57,22 43,22" fill="#8cf5e8"/><polygon points="28,14 34,26 22,26" fill="#8cf5e8"/><polygon points="72,14 78,26 66,26" fill="#8cf5e8"/></svg>`;
        case 'PEGASUS':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#102244" stroke="#c8e2ff" stroke-width="2.6"/><circle cx="26" cy="24" r="1.5" fill="#fff2b2" opacity="0.8"/><circle cx="80" cy="24" r="1.5" fill="#fff2b2" opacity="0.8"/><path d="M46,50 C34,40 24,26 22,16 C31,20 39,26 45,35 C42,24 38,18 35,14 C44,19 50,29 53,42 Z" fill="#a8d2ff" stroke="#5b96e0" stroke-width="1.6" stroke-linejoin="round"/><path d="M32,57 C23,60 18,67 17,75 C24,73 29,68 33,63 Z" fill="url(#gGoldSun)" stroke="#8c5a0a" stroke-width="1.3"/><path d="M59,23 C54,28 50,36 47,45 L53,45 C56,37 59,30 63,25 Z" fill="url(#gGoldSun)" stroke="#8c5a0a" stroke-width="1.2"/><path d="M34,68 L30,82 L35,82 L39,69 L45,69 L45,82 L50,82 L50,67 C56,66 61,63 64,58 L74,58 L78,66 L82,64 L77,53 L66,52 C66,46 66,41 68,36 L73,37 L82,41 C84,41 85,39 84,37 L77,29 L72,24 L70,17 L66,21 L63,18 L61,24 C56,31 52,39 49,47 C41,48 33,53 31,61 C30,64 31,67 34,68 Z" fill="#f5faff" stroke="#5c98e2" stroke-width="2" stroke-linejoin="round"/><path d="M62,60 L68,70 L64,78 L68,79 L73,70 L66,57 Z" fill="#e6f2ff" stroke="#5c98e2" stroke-width="1.8" stroke-linejoin="round"/><rect x="29" y="80" width="6" height="3.5" rx="1" fill="#ffe07d"/><rect x="44" y="80" width="6" height="3.5" rx="1" fill="#ffe07d"/><rect x="76" y="63" width="6" height="3.5" rx="1" transform="rotate(-24 79 65)" fill="#ffe07d"/><rect x="63" y="76" width="6" height="3.5" rx="1" transform="rotate(14 66 78)" fill="#ffe07d"/><circle cx="72" cy="30.5" r="2.2" fill="#102244"/><circle cx="72.7" cy="29.9" r="0.8" fill="#ffffff"/><circle cx="81" cy="38.2" r="1" fill="#5c98e2"/><path d="M51,54 C38,54 24,48 16,38 C22,39 27,38 30,36 C20,33 15,27 16,22 C24,26 32,29 39,31 C32,24 29,18 32,16 C42,23 50,35 55,49 Z" fill="#ffffff" stroke="#5b98e6" stroke-width="2" stroke-linejoin="round"/><path d="M48,49 L25,38 M49,45 L24,27 M51,42 L35,23" stroke="#96c4fa" stroke-width="1.6" stroke-linecap="round"/></svg>`;
        case 'LYRE':
          return `<svg viewBox="0 0 100 100"><path d="M28,22 C18,44 22,74 42,82 L58,82 C78,74 82,44 72,22" fill="none" stroke="url(#gGoldSun)" stroke-width="7" stroke-linecap="round"/><line x1="24" y1="26" x2="76" y2="26" stroke="#ffe89e" stroke-width="5"/><g stroke="#fff2c2" stroke-width="1.8"><line x1="40" y1="26" x2="40" y2="80"/><line x1="50" y1="26" x2="50" y2="80"/><line x1="60" y1="26" x2="60" y2="80"/></g></svg>`;
        case 'AMPHORA':
          return `<svg viewBox="0 0 100 100"><path d="M38,16 L62,16 L58,28 C72,38 74,62 60,78 L64,86 L36,86 L40,78 C26,62 28,38 42,28 Z" fill="#c96e38" stroke="#ffe09e" stroke-width="2.4"/><path d="M36,28 C20,30 20,50 32,54 M64,28 C80,30 80,50 68,54" fill="none" stroke="#ffe09e" stroke-width="3.2"/><rect x="33" y="48" width="34" height="10" fill="#1c140e" stroke="#ffe09e" stroke-width="1.4"/></svg>`;
        case 'HELM':
          return `<svg viewBox="0 0 100 100"><path d="M26,28 Q50,8 74,28 L76,78 L58,82 L54,58 L46,58 L42,82 L24,78 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.2"/><path d="M26,22 Q50,4 74,22 Q50,16 26,22 Z" fill="#c92e36"/><rect x="32" y="44" width="36" height="8" rx="2" fill="#14100b"/></svg>`;
        case 'LAUREL':
          return `<svg viewBox="0 0 100 100"><path d="M34,82 C16,66 16,34 36,18 M66,82 C84,66 84,34 64,18" fill="none" stroke="#52e3a4" stroke-width="5" stroke-linecap="round"/><g fill="#78f5be"><ellipse cx="22" cy="52" rx="8" ry="4" transform="rotate(-30 22 52)"/><ellipse cx="26" cy="34" rx="8" ry="4" transform="rotate(-15 26 34)"/><ellipse cx="78" cy="52" rx="8" ry="4" transform="rotate(30 78 52)"/><ellipse cx="74" cy="34" rx="8" ry="4" transform="rotate(15 74 34)"/></g><circle cx="50" cy="50" r="14" fill="url(#gGoldSun)" stroke="#fff0b0" stroke-width="2"/></svg>`;
        case 'OMEGA':
          return `<svg viewBox="0 0 100 100"><polygon points="22,12 78,12 88,22 88,78 78,88 22,88 12,78 12,22" fill="#182233" stroke="#7ab4e8" stroke-width="2.5"/><text x="50" y="67" text-anchor="middle" fill="#b8e0ff" font-family="Georgia,serif" font-weight="800" font-size="48">Ω</text></svg>`;
        case 'W_G':
        case 'GW_G': {
          const isG = sym === 'GW_G';
          const lbl = isG ? `OLYMP ${Math.round(wildMult * 2)}×` : (wildMult > 1 ? `WILD ${wildMult}×` : 'WILD');
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="${isG ? 'url(#gGoldenWild)' : 'url(#gScBlue)'}" stroke="#fff0a8" stroke-width="3"/><polygon points="56,14 34,52 50,52 42,84 68,44 52,44" fill="#fff6b8" stroke="#18345c" stroke-width="2"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#0d1e38" stroke="#ffe484" stroke-width="1.8"/><text x="50" y="84" text-anchor="middle" fill="#ffe794" font-family="Georgia,serif" font-weight="800" font-size="12">${lbl}</text></svg>`;
        }
        case 'PEARL':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="38" fill="none" stroke="#62ebd0" stroke-width="2.5" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="32" fill="url(#gLapisSun)" stroke="#c7fff4" stroke-width="2.8"/><circle cx="40" cy="36" r="9" fill="#ffffff" opacity="0.55"/></svg>`;
        case 'BOLT':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="url(#gScBlue)" stroke="#9ad8ff" stroke-width="2.8"/><polygon points="56,14 32,50 49,50 40,76 70,40 53,40" fill="#ffe878" stroke="#fff" stroke-width="1.6"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#081a38" stroke="#9ad8ff" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="12">OLYMPUS</text></svg>`;
        case 'ORACLE':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="46" r="36" fill="url(#gScGreen)" stroke="#ffe89e" stroke-width="3"/><circle cx="50" cy="46" r="22" fill="none" stroke="#c8ffe4" stroke-width="2" stroke-dasharray="6 4"/><circle cx="50" cy="46" r="8" fill="#ffe484"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#083020" stroke="#82f0bf" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="12">WHEEL</text></svg>`;
        case 'LABYRINTH':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="#3a204d" stroke="#f0a8ff" stroke-width="2.8"/><rect x="24" y="20" width="52" height="44" fill="none" stroke="#ffe484" stroke-width="3.5"/><rect x="34" y="28" width="32" height="28" fill="none" stroke="#f0a8ff" stroke-width="2.5"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#230e33" stroke="#f0a8ff" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="11">MAZE</text></svg>`;
      }
    }

    // Ancient Rome SVG Art
    switch (sym) {
      case 'CAESAR':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#4a0f14" stroke="#ffe484" stroke-width="3"/><circle cx="50" cy="46" r="22" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/><path d="M26,42 C24,24 38,16 50,18 C62,16 76,24 74,42" fill="none" stroke="#52e3a4" stroke-width="4.5"/><path d="M28,82 Q50,66 72,82" fill="url(#gPhxRed)" stroke="#ffe484" stroke-width="2"/></svg>`;
      case 'GLAD':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#2b1612" stroke="#ffb866" stroke-width="2.6"/><path d="M26,38 Q50,14 74,38 L78,76 L50,86 L22,76 Z" fill="#9ca7b8" stroke="#ffe484" stroke-width="2.2"/><path d="M36,22 Q50,4 64,22" fill="#d92b32"/><line x1="34" y1="54" x2="66" y2="54" stroke="#18120e" stroke-width="4"/><line x1="50" y1="42" x2="50" y2="78" stroke="#18120e" stroke-width="4"/></svg>`;
      case 'EAGLE':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#3b0c10" stroke="#ffe484" stroke-width="2.6"/><path d="M50,46 C30,24 10,22 8,38 C16,52 30,58 44,56 Z M50,46 C70,24 90,22 92,38 C84,52 70,58 56,56 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/><rect x="46" y="42" width="8" height="44" fill="#ffe484"/><rect x="30" y="64" width="40" height="12" rx="3" fill="#8f181d" stroke="#ffe484" stroke-width="1.6"/><text x="50" y="74" text-anchor="middle" fill="#ffe794" font-size="10" font-weight="800">SPQR</text></svg>`;
      case 'LION':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#47230a" stroke="#ffb84d" stroke-width="2.6"/><circle cx="50" cy="50" r="30" fill="#b85a14" stroke="#ffe082" stroke-width="2.4" stroke-dasharray="7 3"/><circle cx="50" cy="50" r="20" fill="url(#gGoldSun)"/><circle cx="43" cy="46" r="3" fill="#241205"/><circle cx="57" cy="46" r="3" fill="#241205"/><polygon points="50,52 55,58 45,58" fill="#5c2208"/></svg>`;
      case 'SHIELD':
        return `<svg viewBox="0 0 100 100"><rect x="22" y="14" width="56" height="72" rx="10" fill="url(#gPhxRed)" stroke="#ffe484" stroke-width="3"/><circle cx="50" cy="50" r="11" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/><path d="M26,24 L74,76 M74,24 L26,76" stroke="#ffe484" stroke-width="2.4" opacity="0.8"/></svg>`;
      case 'CHARIOT':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#261712" stroke="#f0be5b" stroke-width="2.4"/><path d="M22,56 L72,56 L78,34 L46,34 L40,56" fill="url(#gGoldSun)" stroke="#693b08" stroke-width="2"/><circle cx="38" cy="68" r="14" fill="none" stroke="#ffe484" stroke-width="4"/><circle cx="66" cy="68" r="10" fill="none" stroke="#ffe484" stroke-width="3"/></svg>`;
      case 'WREATH':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="34" fill="none" stroke="#ffe484" stroke-width="7" stroke-dasharray="10 5"/><circle cx="50" cy="50" r="16" fill="#7d161b" stroke="#ffe484" stroke-width="2"/><text x="50" y="55" text-anchor="middle" fill="#ffe794" font-family="Georgia,serif" font-weight="800" font-size="14">IMP</text></svg>`;
      case 'SWORD':
        return `<svg viewBox="0 0 100 100"><polygon points="50,12 58,24 56,66 44,66 42,24" fill="#d8e2f0" stroke="#6d788a" stroke-width="2"/><rect x="30" y="64" width="40" height="8" rx="3" fill="url(#gGoldSun)"/><rect x="46" y="72" width="8" height="14" fill="#8a1a1f"/><circle cx="50" cy="88" r="5" fill="#ffe484"/></svg>`;
      case 'COIN_LOW':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="36" fill="#5e3a1c" stroke="#d49b56" stroke-width="3"/><text x="50" y="61" text-anchor="middle" fill="#ffdca8" font-family="Georgia,serif" font-weight="800" font-size="30">X</text></svg>`;
      case 'W_R':
      case 'GW_R': {
        const isE = sym === 'GW_R';
        const mTxt = duelMult ? `DUEL ${duelMult}×` : (isE ? 'EMPEROR 2×' : 'DUEL WILD');
        return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="${isE ? 'url(#gGoldenWild)' : 'url(#gScRed)'}" stroke="#ffe89e" stroke-width="3"/><path d="M26,24 L74,64 M74,24 L26,64" stroke="#fff6d6" stroke-width="6" stroke-linecap="round"/><rect x="8" y="68" width="84" height="22" rx="5" fill="#2b080a" stroke="#ffe484" stroke-width="2"/><text x="50" y="83" text-anchor="middle" fill="#ffe794" font-family="Georgia,serif" font-weight="800" font-size="12">${mTxt}</text></svg>`;
      }
      case 'DENARIUS':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="38" fill="none" stroke="#ffcf54" stroke-width="2.5" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="32" fill="url(#gOrbCore)" stroke="#fff0b0" stroke-width="2.8"/><text x="50" y="55" text-anchor="middle" fill="#5c2804" font-family="Georgia,serif" font-weight="800" font-size="22">Dn</text></svg>`;
      case 'ARENA':
        return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="url(#gScRed)" stroke="#ffb0b2" stroke-width="2.8"/><path d="M20,62 L20,34 L80,34 L80,62 Z" fill="url(#gGoldSun)" stroke="#4f2d04" stroke-width="2"/><rect x="28" y="42" width="10" height="14" rx="4" fill="#3a0a0c"/><rect x="45" y="42" width="10" height="14" rx="4" fill="#3a0a0c"/><rect x="62" y="42" width="10" height="14" rx="4" fill="#3a0a0c"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#38080b" stroke="#ff9c9e" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="12">BATTLE</text></svg>`;
      case 'RACE':
        return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="#5e330a" stroke="#ffe484" stroke-width="2.8"/><circle cx="38" cy="48" r="14" fill="none" stroke="#ffe89e" stroke-width="4"/><circle cx="64" cy="48" r="14" fill="none" stroke="#ffe89e" stroke-width="4"/><path d="M24,36 L76,36" stroke="#ff6e70" stroke-width="5" stroke-linecap="round"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#2c1404" stroke="#ffe484" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="12">CHARIOT</text></svg>`;
      default:
        return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="#4f164f" stroke="#ffe484" stroke-width="2.8"/><polygon points="50,16 62,42 84,42 66,56 72,76 50,64 28,76 34,56 16,42 38,42" fill="#ffe484"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#290a29" stroke="#ffe484" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="11">IMPERIUM</text></svg>`;
    }
  }

  function getWonderSVG(eraId) {
    if (eraId === 'egypt') {
      return `<svg viewBox="0 0 80 56" width="64" height="44" aria-hidden="true"><circle cx="62" cy="14" r="9" fill="#ffe484"/><polygon points="8,50 40,10 72,50" fill="url(#gGoldSun)" stroke="#fff0b0" stroke-width="2"/><polygon points="40,10 72,50 52,50" fill="#8f5a12" opacity="0.55"/></svg>`;
    }
    if (eraId === 'greece') {
      return `<svg viewBox="0 0 80 56" width="64" height="44" aria-hidden="true"><polygon points="8,20 40,6 72,20" fill="#c8e4ff" stroke="#ffe484" stroke-width="2"/><rect x="12" y="20" width="56" height="5" fill="#ffe484"/><g fill="#e6f2ff"><rect x="16" y="25" width="6" height="20"/><rect x="29" y="25" width="6" height="20"/><rect x="45" y="25" width="6" height="20"/><rect x="58" y="25" width="6" height="20"/></g><rect x="8" y="45" width="64" height="6" fill="#9bc4f0"/></svg>`;
    }
    if (eraId === 'norse') {
      return `<svg viewBox="0 0 80 56" width="64" height="44" aria-hidden="true"><circle cx="40" cy="22" r="18" fill="#18544a" stroke="#78f5be" stroke-width="2"/><circle cx="28" cy="24" r="11" fill="#227564" opacity="0.9"/><circle cx="52" cy="24" r="11" fill="#227564" opacity="0.9"/><path d="M40,50 L40,22 M40,34 L28,22 M40,34 L52,22 M40,48 L24,52 M40,48 L56,52" stroke="#ffe484" stroke-width="3.5" stroke-linecap="round"/></svg>`;
    }
    return `<svg viewBox="0 0 80 56" width="64" height="44" aria-hidden="true"><path d="M10,50 L10,20 Q40,8 70,20 L70,50 Z" fill="url(#gGoldSun)" stroke="#ff9c9e" stroke-width="2"/><g fill="#3a0e12"><rect x="18" y="26" width="8" height="10" rx="4"/><rect x="30" y="24" width="8" height="12" rx="4"/><rect x="42" y="24" width="8" height="12" rx="4"/><rect x="54" y="26" width="8" height="10" rx="4"/><rect x="18" y="40" width="8" height="10" rx="4"/><rect x="30" y="40" width="8" height="10" rx="4"/><rect x="42" y="40" width="8" height="10" rx="4"/><rect x="54" y="40" width="8" height="10" rx="4"/></g></svg>`;
  }

  function getEraConfig(eraId) {
    if (eraId === 'greece') {
      return {
        regSyms: GREECE_REG, regSet: GREECE_REG_SET, symMeta: GREECE_SYM_META, paytable: GREECE_PAYTABLE,
        jackpots: GREECE_JACKPOTS, sanctums: GREECE_SANCTUMS, ladder: GREECE_LADDER,
        upgrades: GREECE_UPGRADES, bounties: GREECE_BOUNTIES,
        isScatter: isGreeceScatter, isWild: isGreeceWild,
        orbSym: 'PEARL', wildSym: 'W_G', gWildSym: 'GW_G', topSym: 'ZEUS',
        wildReels: [1, 2, 3, 4], cols: 6, rows: 4,
      };
    }
    if (eraId === 'rome') {
      return {
        regSyms: ROME_REG, regSet: ROME_REG_SET, symMeta: ROME_SYM_META, paytable: ROME_PAYTABLE,
        jackpots: ROME_JACKPOTS, sanctums: ROME_SANCTUMS, ladder: ROME_LADDER,
        upgrades: ROME_UPGRADES, bounties: ROME_BOUNTIES,
        isScatter: isRomeScatter, isWild: isRomeWild,
        orbSym: 'DENARIUS', wildSym: 'W_R', gWildSym: 'GW_R', topSym: 'CAESAR',
        wildReels: [1, 2, 3], cols: 5, rows: 4,
      };
    }
    if (eraId === 'norse') {
      return {
        regSyms: NORSE_REG, regSet: NORSE_REG_SET, symMeta: NORSE_SYM_META, paytable: NORSE_PAYTABLE,
        jackpots: NORSE_JACKPOTS, sanctums: NORSE_SANCTUMS, ladder: NORSE_LADDER,
        upgrades: NORSE_UPGRADES, bounties: NORSE_BOUNTIES,
        isScatter: isNorseScatter, isWild: isNorseWild,
        orbSym: 'BIFROST', wildSym: 'W_N', gWildSym: 'GW_N', topSym: 'ODIN',
        wildReels: [1, 2, 3, 4], cols: 6, rows: 5,
      };
    }
    return {
      regSyms: M.REGULAR_SYMS, regSet: M.REG_SET, symMeta: M.SYM_META, paytable: M.PAYTABLE,
      jackpots: M.JACKPOTS, sanctums: M.SANCTUMS, ladder: M.PRESTIGE_LADDER,
      upgrades: M.UPGRADE_DEFS, bounties: M.BOUNTY_POOL,
      isScatter: M.isScatterSym, isWild: M.isWildSym,
      orbSym: 'ORB', wildSym: 'W', gWildSym: 'GW', topSym: 'SUN',
      wildReels: [1, 2, 3], cols: 5, rows: 3,
    };
  }

  const api = {
    GREECE_REG, GREECE_SYM_META, GREECE_PAYTABLE, GREECE_JACKPOTS, GREECE_SANCTUMS, GREECE_LADDER, GREECE_UPGRADES, GREECE_BOUNTIES,
    ROME_REG, ROME_SYM_META, ROME_PAYTABLE, ROME_JACKPOTS, ROME_SANCTUMS, ROME_LADDER, ROME_UPGRADES, ROME_BOUNTIES,
    NORSE_REG, NORSE_SYM_META, NORSE_PAYTABLE, NORSE_JACKPOTS, NORSE_SANCTUMS, NORSE_LADDER, NORSE_UPGRADES, NORSE_BOUNTIES,
    isGreeceScatter, isGreeceWild, isRomeScatter, isRomeWild, isNorseScatter, isNorseWild,
    getEraConfig, getEraPrestigeThreshold, getEraPrestigeMilestone, getEraHelpers, buildEraStrips,
    drawEraOrbPrize, rollGladiatorDuelMult, resolveGreeceCascades, evaluateRomeGrid,
    createEmptyRuneSpots, cloneRuneSpots, getNorseClusterPay, resolveNorseClusters,
    simPoseidonCollectorFast, simOlympusFsFast, simOracleWheelFast, simLabyrinthFast,
    simCaesarTriumphFast, simColosseumFsFast, simChariotRaceFast,
    simValhallaHoardFast, simRagnarokFsFast, simNineRealmsWheelFast, runEraSample,
    getEraSymbolSVG, getWonderSVG,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SolisEras = api;
})(typeof window !== 'undefined' ? window : globalThis);
