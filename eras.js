(function (root) {
  'use strict';

  const M = (typeof module !== 'undefined' && module.exports) ? require('./math.js') : root.SolisMath;
  const {
    BASE_COST, BASE_STAKE, WILD_STEPS, MOTOR_STEPS, AUTO_INTERVALS_MS,
    csprngInt, getEffectiveVolatility, getPantheonBonuses, drawModifierOrb, drawMysteryJackpotTier,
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
    { id: 1, name: 'II. Temple of Poseidon',   mult: 1.6,  cost: 12000,     desc: '1.6× ALL Drachma payouts & jackpots this run.' },
    { id: 2, name: 'III. Oracle of Delphi',    mult: 2.8,  cost: 500000,    desc: '2.8× ALL Drachma payouts & jackpots this run.' },
    { id: 3, name: 'IV. Minoan Labyrinth',     mult: 5.0,  cost: 22000000,  desc: '5.0× ALL Drachma payouts & jackpots this run.' },
    { id: 4, name: 'V. Summit of Olympus',     mult: 10.0, cost: 900000000, desc: '10× ALL Drachma payouts & jackpots this run.' },
  ];

  const GREECE_LADDER = [
    { tier: 1, roman: 'I',   title: 'Poseidon’s Trident Collector & Extreme', short: 'Poseidon Pearls, Trident Collector Hold & Spin, 4-Tier Jackpots & Extreme Vol', desc: 'Unveils Poseidon Pearls & Trident Collectors that scoop EVERY pearl on screen and upgrade remaining pearls — plus Extreme Bonus-Only Volatility!' },
    { tier: 2, roman: 'II',  title: 'Mount Olympus Lightning Free Spins',     short: 'Olympus Bolts, Random Thunder Pop & Persistent Cascade Multiplier FS', desc: 'Unveils Olympus Lightning Free Spins! Every cascade permanently raises your Global Multiplier for the entire bonus round!' },
    { tier: 3, roman: 'III', title: 'Oracle of Delphi Wheel of Fate',         short: 'Delphi Oracles & Multi-Ring Spinning Wheel of Fortune', desc: 'Unveils the Oracle of Delphi! Spin the animated 3-Ring Wheel of Fate for Jackpots, massive Multipliers, or Super Olympus Free Spins!' },
    { tier: 4, roman: 'IV',  title: 'Labyrinth of Crete & The Parthenon',     short: 'Labyrinth Keys, Push-Your-Luck Maze & Era III: Ancient Rome!', desc: 'Unveils the Labyrinth of Crete pick-and-advance dungeon — and lets you construct THE PARTHENON to sail to Era III: Ancient Rome!' },
    { tier: 5, roman: 'V',   title: 'Olympian Mastery: Golden Lightning',     short: 'Olympian 2× Wilds, OLYMPUS SUPER Jackpot & Endless Trials', desc: 'Master Mount Olympus with double-strength Olympian Wilds and the OLYMPUS SUPER Jackpot!' },
  ];

  const GREECE_UPGRADES = [
    { id: 'lever',        minPrestige: 0, cat: 'BASE',  name: 'Drachma Stake Pillar',       max: 45, baseCost: 140,    growth: 2.40, effectText: (l) => `Stake ${Math.pow(1.26, l).toFixed(2)}× → ${Math.pow(1.26, l + 1).toFixed(2)}× (0-cost spins)` },
    { id: 'relicPolish',  minPrestige: 0, cat: 'MATH',  name: 'Marble Paytable Carvings',   max: 40, baseCost: 225,    growth: 2.55, effectText: (l) => `Cascade ways ${Math.pow(1.15, l).toFixed(2)}× → ${Math.pow(1.15, l + 1).toFixed(2)}×` },
    { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Hephaestus Automaton',       max: 5,  baseCost: 300,    growth: 3.30, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? '1.00/s MAX' : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
    { id: 'hotStreak',    minPrestige: 0, cat: 'BASE',  name: 'Zeus Cascade Conduit',       max: 8,  baseCost: 375,    growth: 2.85, effectText: (l) => `Cascade step +${(1 + l * 0.35).toFixed(2)}× → +${(1 + (l + 1) * 0.35).toFixed(2)}× per tumble` },
    { id: 'reelMotor',    minPrestige: 0, cat: 'BASE',  name: 'Hermes Winged Motor',        max: 4,  baseCost: 475,    growth: 3.45, effectText: (l) => `Reel pace ${MOTOR_STEPS[l].toFixed(2)}× → ${MOTOR_STEPS[Math.min(4, l + 1)].toFixed(2)}×` },
    { id: 'wildMult',     minPrestige: 0, cat: 'MATH',  name: 'Thunderbolt Wild Charge',    max: 4,  baseCost: 1050,   growth: 7.20, effectText: (l) => `Wild Multiplier ${WILD_STEPS[l]}× → ${WILD_STEPS[Math.min(4, l + 1)]}×` },
    { id: 'addWilds',     minPrestige: 0, cat: 'MATH',  name: 'Aegis Forge (+Craft Wild)',  max: 6,  baseCost: 1450,   growth: 4.30, effectText: (l) => `+${l} → +${l + 1} crafted Lightning Wilds (Craft tab)` },
    { id: 'purgeLow',     minPrestige: 0, cat: 'MATH',  name: 'Purge Omegas (Ω → Zeus)',    max: 8,  baseCost: 1950,   growth: 3.90, effectText: (l) => `${l * 3} → ${(l + 1) * 3} low Omegas upgraded on strips` },
    { id: 'addOrbs',      minPrestige: 1, cat: 'MATH',  name: 'Aegean Reef (+Craft Pearl)', max: 6,  baseCost: 5500,   growth: 4.80, effectText: (l) => `+${l} → +${l + 1} crafted Poseidon Pearls (Craft tab)` },
    { id: 'vaultMastery', minPrestige: 1, cat: 'BONUS', name: 'Trident Collector Mastery',  max: 6,  baseCost: 8500,   growth: 4.60, effectText: (l) => `${(14 + l * 3)}% Trident chance · ${(1 + l * 0.45).toFixed(2)}× Pearl value` },
    { id: 'jackpotCrown', minPrestige: 1, cat: 'BONUS', name: 'Olympian Laurel Crown',      max: 10, baseCost: 6500,   growth: 3.80, effectText: (l) => `${Math.pow(1.22, l).toFixed(2)}× → ${Math.pow(1.22, l + 1).toFixed(2)}× All Pearls & Jackpots` },
    { id: 'autoClaim',    minPrestige: 1, cat: 'AUTO',  name: 'Auto-Claim Bounties',        max: 1,  baseCost: 10500,  growth: 1,    effectText: (l) => l ? 'Unlocked — toggle on Bounty card!' : 'Unlocks automatic Bounty claiming for Greece' },
    { id: 'autoBuy',      minPrestige: 1, cat: 'AUTO',  name: 'Auto-Buy Upgrades',          max: 1,  baseCost: 30000,  growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in Upgrades bar!' : 'Unlocks automatic cheapest-upgrade buying for Greece' },
    { id: 'addRelics',    minPrestige: 2, cat: 'MATH',  name: 'Oracle Shrine (+Craft Bonus)',max: 6, baseCost: 16250,  growth: 4.90, effectText: (l) => `+${l} → +${l + 1} crafted Olympus/Oracle/Labyrinth Scatters` },
    { id: 'vesselPop',    minPrestige: 2, cat: 'BONUS', name: 'Divine Vision Resonance',    max: 8,  baseCost: 14500,  growth: 4.20, effectText: (l) => `Random Pop ${(2.0 + l * 0.7).toFixed(1)}% → ${(2.0 + (l + 1) * 0.7).toFixed(1)}% per Scatter` },
    { id: 'vesselPower',  minPrestige: 2, cat: 'BONUS', name: 'Mount Olympus Empowerment',  max: 6,  baseCost: 23750,  growth: 4.60, effectText: (l) => `FS/Wheel/Maze pays ${(1 + l * 0.40).toFixed(2)}× · +${8 + l} base FS` },
    { id: 'fastBonus',    minPrestige: 2, cat: 'BONUS', name: 'Fast-Bonus Automator',       max: 1,  baseCost: 160000, growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in header!' : 'Optional instant bonus-resolve toggle' },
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
    { id: 1, name: 'II. Circus Maximus',     mult: 1.6,  cost: 32000,      desc: '1.6× ALL Denarii payouts & jackpots this run.' },
    { id: 2, name: 'III. Pantheon of Mars',  mult: 2.8,  cost: 1400000,    desc: '2.8× ALL Denarii payouts & jackpots this run.' },
    { id: 3, name: 'IV. Senate Basilica',    mult: 5.0,  cost: 65000000,   desc: '5.0× ALL Denarii payouts & jackpots this run.' },
    { id: 4, name: 'V. Grand Colosseum',     mult: 10.0, cost: 3000000000, desc: '10× ALL Denarii payouts & jackpots this run.' },
  ];

  const ROME_LADDER = [
    { tier: 1, roman: 'I',   title: 'Caesar’s Triumph Hold & Extreme',       short: 'Gold Denarii, Centurion/Senator/Caesar Upgrades & Extreme Vol', desc: 'Unveils Caesar’s Triumph Hold & Upgrade! Centurions collect all coins, Senators double adjacent coins, and Caesar multiplies the whole board!' },
    { tier: 2, roman: 'II',  title: 'Colosseum Battle Free Spins',           short: 'Arena Shields, Sticky Gladiator Duel Wilds (+1× to +5× per duel!)', desc: 'Unveils Colosseum Battle Free Spins! Gladiator Wilds stay STICKY and duel every spin to gain permanent +1× to +5× multipliers!' },
    { tier: 3, roman: 'III', title: 'Circus Maximus Chariot Race',           short: 'Circus Chariots & Live Animated 4-Chariot Jackpot Race', desc: 'Unveils the Circus Maximus Chariot Race! Four chariots race 6 laps for guaranteed MINI / MINOR / MAJOR / CAESAR GRAND Jackpots!' },
    { tier: 4, roman: 'IV',  title: 'Imperial Apex & The Colosseum Wonder',  short: '2× Pre-Locked Sticky Gladiators & The Colosseum Wonder!', desc: 'Completes the Roman Empire! Colosseum Battles start with 2 guaranteed Sticky 3× Gladiator Wilds, plus THE COLOSSEUM WONDER!' },
    { tier: 5, roman: 'V',   title: 'Pax Imperia: Emperor Mastery',          short: 'Emperor 2× Duel Wilds, CAESAR SUPER Jackpot & Endless Trials', desc: 'Rule the Eternal Empire with double-power Emperor Duel Wilds and the CAESAR SUPER Jackpot!' },
  ];

  const ROME_UPGRADES = [
    { id: 'lever',        minPrestige: 0, cat: 'BASE',  name: 'Imperial Denarii Mint',      max: 45, baseCost: 330,    growth: 2.40, effectText: (l) => `Stake ${Math.pow(1.26, l).toFixed(2)}× → ${Math.pow(1.26, l + 1).toFixed(2)}× (0-cost spins)` },
    { id: 'relicPolish',  minPrestige: 0, cat: 'MATH',  name: 'Senate Paytable Decree',     max: 40, baseCost: 540,    growth: 2.55, effectText: (l) => `Arena ways ${Math.pow(1.15, l).toFixed(2)}× → ${Math.pow(1.15, l + 1).toFixed(2)}×` },
    { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Praetorian Auto-Spinner',    max: 5,  baseCost: 720,    growth: 3.30, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? '1.00/s MAX' : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
    { id: 'hotStreak',    minPrestige: 0, cat: 'BASE',  name: 'Gladiator Duel Fury',        max: 8,  baseCost: 900,    growth: 2.85, effectText: (l) => `Duel Wilds +${l} min power & Streak ${(1.65 + l * 0.16).toFixed(2)}×` },
    { id: 'reelMotor',    minPrestige: 0, cat: 'BASE',  name: 'Chariot Axle Motor',         max: 4,  baseCost: 1140,   growth: 3.45, effectText: (l) => `Reel pace ${MOTOR_STEPS[l].toFixed(2)}× → ${MOTOR_STEPS[Math.min(4, l + 1)].toFixed(2)}×` },
    { id: 'wildMult',     minPrestige: 0, cat: 'MATH',  name: 'Gladius Blade Tempering',    max: 4,  baseCost: 2520,   growth: 7.20, effectText: (l) => `Base Duel Mult +${l}× → +${l + 1}× on every Gladiator Wild` },
    { id: 'addWilds',     minPrestige: 0, cat: 'MATH',  name: 'Ludus Barracks (+Craft Wild)',max: 6, baseCost: 3480,   growth: 4.30, effectText: (l) => `+${l} → +${l + 1} crafted Gladiator Duel Wilds (Craft tab)` },
    { id: 'purgeLow',     minPrestige: 0, cat: 'MATH',  name: 'Purge Bronze Coins (→ Caesar)',max: 8,baseCost: 4680,   growth: 3.90, effectText: (l) => `${l * 3} → ${(l + 1) * 3} Bronze coins upgraded on strips` },
    { id: 'addOrbs',      minPrestige: 1, cat: 'MATH',  name: 'Caesar Treasury (+Craft Coin)',max: 6,baseCost: 13200,  growth: 4.80, effectText: (l) => `+${l} → +${l + 1} crafted Gold Denarii (Craft tab)` },
    { id: 'vaultMastery', minPrestige: 1, cat: 'BONUS', name: 'Legion Triumph Mastery',     max: 6,  baseCost: 20400,  growth: 4.60, effectText: (l) => `${(18 + l * 3)}% Centurion/Senator/Caesar · ${(1 + l * 0.45).toFixed(2)}× Coin value` },
    { id: 'jackpotCrown', minPrestige: 1, cat: 'BONUS', name: 'Caesar’s Imperial Crown',    max: 10, baseCost: 15600,  growth: 3.80, effectText: (l) => `${Math.pow(1.22, l).toFixed(2)}× → ${Math.pow(1.22, l + 1).toFixed(2)}× All Coins & Jackpots` },
    { id: 'autoClaim',    minPrestige: 1, cat: 'AUTO',  name: 'Auto-Claim Bounties',        max: 1,  baseCost: 25200,  growth: 1,    effectText: (l) => l ? 'Unlocked — toggle on Bounty card!' : 'Unlocks automatic Bounty claiming for Rome' },
    { id: 'autoBuy',      minPrestige: 1, cat: 'AUTO',  name: 'Auto-Buy Upgrades',          max: 1,  baseCost: 72000,  growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in Upgrades bar!' : 'Unlocks automatic cheapest-upgrade buying for Rome' },
    { id: 'addRelics',    minPrestige: 2, cat: 'MATH',  name: 'Arena Gate (+Craft Scatter)',max: 6,  baseCost: 39000,  growth: 4.90, effectText: (l) => `+${l} → +${l + 1} crafted Arena/Chariot Scatters` },
    { id: 'vesselPop',    minPrestige: 2, cat: 'BONUS', name: 'Colosseum Crowd Roar',       max: 8,  baseCost: 34800,  growth: 4.20, effectText: (l) => `Random Pop ${(2.0 + l * 0.7).toFixed(1)}% → ${(2.0 + (l + 1) * 0.7).toFixed(1)}% per Scatter` },
    { id: 'vesselPower',  minPrestige: 2, cat: 'BONUS', name: 'Imperium Arena Mastery',     max: 6,  baseCost: 57000,  growth: 4.60, effectText: (l) => `Battle/Race pays ${(1 + l * 0.40).toFixed(2)}× · +${8 + l} base Battle FS` },
    { id: 'fastBonus',    minPrestige: 2, cat: 'BONUS', name: 'Fast-Bonus Automator',       max: 1,  baseCost: 390000, growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in header!' : 'Optional instant bonus-resolve toggle' },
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
    { id: 1, name: 'II. Bifrost Rainbow Bridge', mult: 1.6, cost: 85000,       desc: '1.6× ALL Hacksilver payouts & jackpots this run.' },
    { id: 2, name: 'III. Forge of Nidavellir',mult: 2.8,  cost: 4200000,     desc: '2.8× ALL Hacksilver payouts & jackpots this run.' },
    { id: 3, name: 'IV. Mead Hall of Valhalla',mult: 5.0, cost: 220000000,   desc: '5.0× ALL Hacksilver payouts & jackpots this run.' },
    { id: 4, name: 'V. Crown of Asgard',      mult: 10.0, cost: 12000000000, desc: '10× ALL Hacksilver payouts & jackpots this run.' },
  ];

  const NORSE_LADDER = [
    { tier: 1, roman: 'I',   title: 'Valhalla Hoard Hold & Extreme',       short: 'Bifrost Orbs, Modifier Orbs (Collect / 2× / +1 Life) & Extreme Vol', desc: 'Unveils Valhalla Hoard on the 6×5 board! Land Collector, Doubler & +1 Life Modifier Orbs alongside Hacksilver Orbs & Jackpots!' },
    { tier: 2, roman: 'II',  title: 'Ragnarok Persistent Rune Free Spins', short: 'Ragnarok Horns & Permanent 2×–32× Rune Multiplier Spots all bonus!', desc: 'Unveils Ragnarok Free Spins! Glowing Rune Multiplier Spots NEVER reset between spins — stack entire boards of 16×–32× Runes!' },
    { tier: 3, roman: 'III', title: 'Yggdrasil Nine-Realms Wheel',         short: 'Yggdrasil Seeds & Animated Nine-Realms Jackpot Wheel', desc: 'Unveils the Yggdrasil Nine-Realms Wheel! Spin through Midgard, Jotunheim & Asgard for Jackpots or Super Ragnarok Free Spins!' },
    { tier: 4, roman: 'IV',  title: 'Asgardian Apex & Yggdrasil Wonder',   short: '4× Pre-Charged Runes, 1.45× Ragnarok FS, 64× Cap & Yggdrasil Wonder!', desc: 'Ascend to Asgard! Ragnarok FS starts with 4 center 4× Rune Spots, 1.45× payouts, 64× cap, plus YGGDRASIL, THE WORLD TREE!' },
    { tier: 5, roman: 'V',   title: 'Allfather Mastery: Asgardian Wilds',  short: 'Asgardian 2× Wilds, VALHALLA SUPER Jackpot & Endless Trials', desc: 'Command the Nine Realms with double-strength Asgardian Wilds and the VALHALLA SUPER Jackpot!' },
  ];

  const NORSE_UPGRADES = [
    { id: 'lever',        minPrestige: 0, cat: 'BASE',  name: 'Hacksilver Hoard Stake',     max: 45, baseCost: 780,    growth: 2.40, effectText: (l) => `Stake ${Math.pow(1.26, l).toFixed(2)}× → ${Math.pow(1.26, l + 1).toFixed(2)}× (0-cost spins)` },
    { id: 'relicPolish',  minPrestige: 0, cat: 'MATH',  name: 'Elder Futhark Carvings',     max: 40, baseCost: 1250,   growth: 2.55, effectText: (l) => `Cluster pays ${Math.pow(1.15, l).toFixed(2)}× → ${Math.pow(1.15, l + 1).toFixed(2)}×` },
    { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Dwarven Automaton Loom',     max: 5,  baseCost: 1680,   growth: 3.30, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? '1.00/s MAX' : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
    { id: 'hotStreak',    minPrestige: 0, cat: 'BASE',  name: 'Runic Spot Resonance',       max: 8,  baseCost: 2100,   growth: 2.85, effectText: (l) => `Rune Spot boost ${(1 + l * 0.22).toFixed(2)}× → ${(1 + (l + 1) * 0.22).toFixed(2)}×` },
    { id: 'reelMotor',    minPrestige: 0, cat: 'BASE',  name: 'Sleipnir 8-Legged Motor',    max: 4,  baseCost: 2660,   growth: 3.45, effectText: (l) => `Reel pace ${MOTOR_STEPS[l].toFixed(2)}× → ${MOTOR_STEPS[Math.min(4, l + 1)].toFixed(2)}×` },
    { id: 'wildMult',     minPrestige: 0, cat: 'MATH',  name: 'Bifrost Prism Wilds',        max: 4,  baseCost: 5880,   growth: 7.20, effectText: (l) => `Wild Cluster Mult ${WILD_STEPS[l]}× → ${WILD_STEPS[Math.min(4, l + 1)]}×` },
    { id: 'addWilds',     minPrestige: 0, cat: 'MATH',  name: 'Nidavellir Anvil (+Wild)',   max: 6,  baseCost: 8120,   growth: 4.30, effectText: (l) => `+${l} → +${l + 1} crafted Bifrost Wilds (Craft tab)` },
    { id: 'purgeLow',     minPrestige: 0, cat: 'MATH',  name: 'Purge Runes (→ Odin/Thor)',  max: 8,  baseCost: 10900,  growth: 3.90, effectText: (l) => `${l * 3} → ${(l + 1) * 3} low Elder Runes upgraded on strips` },
    { id: 'addOrbs',      minPrestige: 1, cat: 'MATH',  name: 'Bifrost Shard (+Craft Orb)', max: 6,  baseCost: 30800,  growth: 4.80, effectText: (l) => `+${l} → +${l + 1} crafted Bifrost Orbs (Craft tab)` },
    { id: 'vaultMastery', minPrestige: 1, cat: 'BONUS', name: 'Valhalla Hoard Mastery',     max: 6,  baseCost: 47600,  growth: 4.60, effectText: (l) => `+${l * 2}% Mod Orb odds · ${(1 + l * 0.45).toFixed(2)}× Orb value` },
    { id: 'jackpotCrown', minPrestige: 1, cat: 'BONUS', name: 'Allfather’s Golden Torc',    max: 10, baseCost: 36400,  growth: 3.80, effectText: (l) => `${Math.pow(1.22, l).toFixed(2)}× → ${Math.pow(1.22, l + 1).toFixed(2)}× All Orbs & Jackpots` },
    { id: 'autoClaim',    minPrestige: 1, cat: 'AUTO',  name: 'Auto-Claim Bounties',        max: 1,  baseCost: 58800,  growth: 1,    effectText: (l) => l ? 'Unlocked — toggle on Bounty card!' : 'Unlocks automatic Bounty claiming for Norse' },
    { id: 'autoBuy',      minPrestige: 1, cat: 'AUTO',  name: 'Auto-Buy Upgrades',          max: 1,  baseCost: 168000, growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in Upgrades bar!' : 'Unlocks automatic cheapest-upgrade buying for Norse' },
    { id: 'addRelics',    minPrestige: 2, cat: 'MATH',  name: 'Gjallarhorn (+Craft Bonus)', max: 6,  baseCost: 91000,  growth: 4.90, effectText: (l) => `+${l} → +${l + 1} crafted Ragnarok/Yggdrasil Scatters` },
    { id: 'vesselPop',    minPrestige: 2, cat: 'BONUS', name: 'Aurora Borealis Resonance',  max: 8,  baseCost: 81200,  growth: 4.20, effectText: (l) => `Random Pop ${(2.0 + l * 0.7).toFixed(1)}% → ${(2.0 + (l + 1) * 0.7).toFixed(1)}% per Scatter` },
    { id: 'vesselPower',  minPrestige: 2, cat: 'BONUS', name: 'Ragnarok Fury Mastery',      max: 6,  baseCost: 133000, growth: 4.60, effectText: (l) => `Ragnarok/Wheel pays ${(1 + l * 0.40).toFixed(2)}× · +${8 + l} base FS` },
    { id: 'fastBonus',    minPrestige: 2, cat: 'BONUS', name: 'Fast-Bonus Automator',       max: 1,  baseCost: 910000, growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in header!' : 'Optional instant bonus-resolve toggle' },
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
     ERA V: MEDIEVAL ENGLAND — CAMELOT OF EXCALIBUR (5×4 EXPANDING + MYSTERY)
     ========================================================================= */
  const CAMELOT_REG = ['ARTHUR', 'DRAGON', 'MERLIN', 'KNIGHT', 'GRAIL', 'CASTLE', 'LONGBOW', 'CROWN', 'ROSE'];
  const CAMELOT_REG_SET = new Set(CAMELOT_REG);
  const CAMELOT_SCATTERS = new Set(['SIEGE', 'JOUST', 'LAIR']);
  const isCamelotScatter = (s) => CAMELOT_SCATTERS.has(s);
  const isCamelotWild = (s) => s === 'W_C' || s === 'GW_C';

  const CAMELOT_SYM_META = {
    ARTHUR: 'King Arthur', DRAGON: 'Red Dragon', MERLIN: 'Archmage Merlin', KNIGHT: 'Round Table Knight',
    GRAIL: 'Holy Grail', CASTLE: 'Camelot Keep', LONGBOW: 'Yew Longbow', CROWN: 'Tudor Crown', ROSE: 'Tudor Rose',
    MYSTERY: 'Knight Mystery Shield', W_C: 'Excalibur Wild', GW_C: 'Golden Excalibur', BLANK: 'Castle Cobble',
    SOVEREIGN: 'Gold Sovereign', SIEGE: 'Siege Banner', JOUST: 'Jousting Lance', LAIR: 'Dragon Lair Key',
  };

  // 5×4 (1,024-Ways) Paytable calibrated for ~0.56–0.60 P0 base RTP (true slow-burn Era V!)
  const CAMELOT_PAYTABLE = {
    ARTHUR:  { 3: 3.3, 4: 9.8, 5: 34 },
    DRAGON:  { 3: 2.6, 4: 7.5, 5: 25 },
    MERLIN:  { 3: 2.0, 4: 5.8, 5: 19 },
    KNIGHT:  { 3: 1.5, 4: 4.5, 5: 14 },
    GRAIL:   { 3: 1.15,4: 3.1, 5: 9.5 },
    CASTLE:  { 3: 0.92,4: 2.4, 5: 7.5 },
    LONGBOW: { 3: 0.75,4: 1.95,5: 5.8 },
    CROWN:   { 3: 0.58,4: 1.5, 5: 4.6 },
    ROSE:    { 3: 0.48,4: 1.25,5: 3.7 },
  };

  const CAMELOT_JACKPOTS = {
    MINI:  { seed: 20,    contrib: 0.0030 },
    MINOR: { seed: 75,    contrib: 0.0040 },
    MAJOR: { seed: 320,   contrib: 0.0050 },
    GRAND: { seed: 3500,  contrib: 0.0080 },
    SUPER: { seed: 11000, contrib: 0.0100, masteryOnly: true },
  };

  const CAMELOT_SOV_TABLE = [
    { label: '0.8×',  mult: 0.8,   weight: 225, tier: null },
    { label: '1.5×',  mult: 1.5,   weight: 265, tier: null },
    { label: '2.5×',  mult: 2.5,   weight: 165, tier: null },
    { label: '4×',    mult: 4.0,   weight: 130, tier: null },
    { label: '6×',    mult: 6.0,   weight: 85,  tier: null },
    { label: '10×',   mult: 10.0,  weight: 50,  tier: null },
    { label: '16×',   mult: 16.0,  weight: 28,  tier: null },
    { label: '25×',   mult: 25.0,  weight: 16,  tier: null },
    { label: 'MINI',  mult: 20.0,  weight: 26,  tier: 'MINI' },
    { label: 'MINOR', mult: 75.0,  weight: 7,   tier: 'MINOR' },
    { label: 'MAJOR', mult: 320.0, weight: 3,   tier: 'MAJOR' },
  ];
  const CAMELOT_SOV_LUT = [];
  for (const e of CAMELOT_SOV_TABLE) for (let i = 0; i < e.weight; i++) CAMELOT_SOV_LUT.push(e);

  const CAMELOT_SANCTUMS = [
    { id: 0, name: 'I. Village Tavern',      mult: 1.0,  cost: 0,            desc: 'Humble hearth of the English realm.' },
    { id: 1, name: 'II. Sherwood Keep',      mult: 1.6,  cost: 220000,       desc: '1.6× ALL Sovereign payouts & jackpots this run.' },
    { id: 2, name: 'III. Round Table Hall',  mult: 2.8,  cost: 18000000,     desc: '2.8× ALL Sovereign payouts & jackpots this run.' },
    { id: 3, name: 'IV. Windsor Stronghold', mult: 5.0,  cost: 1800000000,   desc: '5.0× ALL Sovereign payouts & jackpots this run.' },
    { id: 4, name: 'V. Camelot High Citadel',mult: 10.0, cost: 220000000000, desc: '10× ALL Sovereign payouts & jackpots this run.' },
  ];

  const CAMELOT_LADDER = [
    { tier: 1, roman: 'I',   title: 'Dragon’s Hoard Hold & Extreme',         short: 'Gold Sovereigns, Fire-Dragon Row/Col Burn & Extreme Vol', desc: 'Unveils Dragon’s Hoard Hold & Spin! Fire Dragons swoop across rows & columns to torch and double every locked Sovereign!' },
    { tier: 2, roman: 'II',  title: 'Siege of Camelot Free Spins',           short: 'Sticky Mystery Shield Frames & Growing Excalibur Wild Reels', desc: 'Unveils Siege of Camelot Free Spins! Mystery Shields lock permanent Golden Frames that flip in unison every spin while Excalibur Wilds grow +1×!' },
    { tier: 3, roman: 'III', title: 'Grand Royal Jousting Tournament',       short: 'Jousting Lances & 3-Round Knight Jousting + 2×–5× Ring', desc: 'Unveils the Grand Royal Jousting Tournament! Charge through 3 animated Knight clashes for Lance Multipliers, Jackpots, or Super Siege FS!' },
    { tier: 4, roman: 'IV',  title: 'Dragon’s Lair Boss & Camelot Citadel',  short: 'Dragon’s Lair Boss Chest, 2× Mastery & Camelot Citadel Wonder!', desc: 'Completes Medieval England! Unlocks the Dragon’s Lair Boss Chest bonus and lets you construct CAMELOT CITADEL!' },
    { tier: 5, roman: 'V',   title: 'Once & Future King: Chivalry Mastery',  short: 'Golden Excalibur 2× Reels, CAMELOT SUPER Jackpot & Endless Trials', desc: 'Reign over the eternal kingdom with Golden Excalibur 2× Wild Reels and the CAMELOT SUPER Jackpot!' },
  ];

  const CAMELOT_UPGRADES = [
    { id: 'lever',        minPrestige: 0, cat: 'BASE',  name: 'Royal Sovereign Mint',       max: 45, baseCost: 1400,    growth: 2.48, effectText: (l) => `Stake ${Math.pow(1.26, l).toFixed(2)}× → ${Math.pow(1.26, l + 1).toFixed(2)}× (0-cost spins)` },
    { id: 'relicPolish',  minPrestige: 0, cat: 'MATH',  name: 'Royal Heraldry Decree',      max: 40, baseCost: 2200,    growth: 2.62, effectText: (l) => `Camelot ways ${Math.pow(1.15, l).toFixed(2)}× → ${Math.pow(1.15, l + 1).toFixed(2)}×` },
    { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Squire Auto-Spinner',        max: 5,  baseCost: 2800,    growth: 3.40, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? '1.00/s MAX' : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
    { id: 'hotStreak',    minPrestige: 0, cat: 'BASE',  name: 'Chivalry Streak & Shields',  max: 8,  baseCost: 3600,    growth: 2.95, effectText: (l) => `Excalibur base +${Math.floor(l / 2)}× & Streak ${(1.65 + l * 0.16).toFixed(2)}×` },
    { id: 'reelMotor',    minPrestige: 0, cat: 'BASE',  name: 'Drawbridge Winch Motor',     max: 4,  baseCost: 4600,    growth: 3.55, effectText: (l) => `Reel pace ${MOTOR_STEPS[l].toFixed(2)}× → ${MOTOR_STEPS[Math.min(4, l + 1)].toFixed(2)}×` },
    { id: 'wildMult',     minPrestige: 0, cat: 'MATH',  name: 'Excalibur Tempering',        max: 4,  baseCost: 10000,   growth: 7.40, effectText: (l) => `Excalibur Reel Mult +${l}× → +${l + 1}× on every Expanding Wild` },
    { id: 'addWilds',     minPrestige: 0, cat: 'MATH',  name: 'Lake of Avalon (+Craft Wild)',max: 6, baseCost: 14000,   growth: 4.45, effectText: (l) => `+${l} → +${l + 1} crafted Excalibur Expanding Wilds (Craft tab)` },
    { id: 'purgeLow',     minPrestige: 0, cat: 'MATH',  name: 'Purge Tudor Roses (→ Arthur)',max: 8, baseCost: 18500,   growth: 4.05, effectText: (l) => `${l * 3} → ${(l + 1) * 3} low Roses upgraded on strips` },
    { id: 'addOrbs',      minPrestige: 1, cat: 'MATH',  name: 'Dragon Vault (+Craft Coin)', max: 6,  baseCost: 55000,   growth: 4.95, effectText: (l) => `+${l} → +${l + 1} crafted Gold Sovereigns (Craft tab)` },
    { id: 'vaultMastery', minPrestige: 1, cat: 'BONUS', name: 'Dragonfire Hoard Mastery',   max: 6,  baseCost: 85000,   growth: 4.75, effectText: (l) => `${16 + l * 3}% Fire Dragon burn · ${(1 + l * 0.45).toFixed(2)}× Sovereign value` },
    { id: 'jackpotCrown', minPrestige: 1, cat: 'BONUS', name: 'Crown Jewels Treasury',      max: 10, baseCost: 65000,   growth: 3.95, effectText: (l) => `${Math.pow(1.22, l).toFixed(2)}× → ${Math.pow(1.22, l + 1).toFixed(2)}× All Sovereigns & Jackpots` },
    { id: 'autoClaim',    minPrestige: 1, cat: 'AUTO',  name: 'Auto-Claim Bounties',        max: 1,  baseCost: 110000,  growth: 1,    effectText: (l) => l ? 'Unlocked — toggle on Bounty card!' : 'Unlocks automatic Bounty claiming for England' },
    { id: 'autoBuy',      minPrestige: 1, cat: 'AUTO',  name: 'Auto-Buy Upgrades',          max: 1,  baseCost: 300000,  growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in Upgrades bar!' : 'Unlocks automatic cheapest-upgrade buying for England' },
    { id: 'addRelics',    minPrestige: 2, cat: 'MATH',  name: 'Round Table (+Craft Scatter)',max: 6, baseCost: 160000,  growth: 5.05, effectText: (l) => `+${l} → +${l + 1} crafted Siege/Joust/Lair Scatters` },
    { id: 'vesselPop',    minPrestige: 2, cat: 'BONUS', name: 'Merlin’s Arcane Resonance',  max: 8,  baseCost: 140000,  growth: 4.35, effectText: (l) => `Random Pop ${(2.0 + l * 0.7).toFixed(1)}% → ${(2.0 + (l + 1) * 0.7).toFixed(1)}% per Scatter` },
    { id: 'vesselPower',  minPrestige: 2, cat: 'BONUS', name: 'Camelot Siege Mastery',      max: 6,  baseCost: 240000,  growth: 4.75, effectText: (l) => `Siege/Joust/Lair pays ${(1 + l * 0.40).toFixed(2)}× · +${8 + l} base Siege FS` },
    { id: 'fastBonus',    minPrestige: 2, cat: 'BONUS', name: 'Fast-Bonus Automator',       max: 1,  baseCost: 1500000, growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in header!' : 'Optional instant bonus-resolve toggle' },
  ];

  const CAMELOT_BOUNTIES = [
    { id: 'cSpins12',   minP: 0, type: 'spins',       goal: 12, text: 'Spin the 5×4 Camelot Citadel 12 times',         multEv: 5 },
    { id: 'cMyst3',     minP: 0, type: 'mysteryHits', goal: 3,  text: 'Reveal 3 Knight Mystery Shield wins',           multEv: 7 },
    { id: 'cArthur3',   minP: 0, type: 'topSymWays',  goal: 3,  text: 'Land 3 King Arthur ways wins',                  multEv: 6 },
    { id: 'cBigWin1',   minP: 0, type: 'bigWins',     goal: 1,  text: 'Land a Big Win (5%+ of Prestige Goal)',         multEv: 7 },
    { id: 'cVault1',    minP: 1, type: 'vaults',      goal: 1,  text: 'Complete a Dragon’s Hoard Hold & Spin',         multEv: 7 },
    { id: 'cOrbs18',    minP: 1, type: 'orbsLanded',  goal: 18, text: 'Land 18 Gold Sovereigns on the reels',          multEv: 6 },
    { id: 'cFs1',       minP: 2, type: 'freeSpins',   goal: 1,  text: 'Trigger Siege of Camelot Free Spins',           multEv: 7 },
    { id: 'cJoust1',    minP: 3, type: 'joustWins',   goal: 1,  text: 'Complete a Grand Royal Jousting Tournament',    multEv: 8 },
  ];

  function generateCamelotBaseStrips() {
    const weights = [
      ['ARTHUR', 4], ['DRAGON', 5], ['MERLIN', 6], ['KNIGHT', 6],
      ['GRAIL', 7], ['CASTLE', 8], ['LONGBOW', 8], ['CROWN', 9], ['ROSE', 9],
      ['MYSTERY', 2],
    ];
    const strips = [];
    for (let r = 0; r < 5; r++) {
      const arr = [];
      let seed = 9191 + r * 173;
      const next = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
      for (const [sym, cnt] of weights) for (let i = 0; i < cnt; i++) arr.push(sym);
      for (let i = arr.length - 1; i > 0; i--) {
        const j = next() % (i + 1);
        const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      if (r >= 1 && r <= 3) { arr.splice(14, 0, 'W_C'); arr.splice(44, 0, 'W_C'); }
      arr.splice(8, 0, 'SOVEREIGN', 'SOVEREIGN');
      arr.splice(36, 0, 'SOVEREIGN', 'SOVEREIGN');
      arr.splice(4, 0, 'SIEGE');
      arr.splice(27, 0, 'JOUST');
      arr.splice(51, 0, 'LAIR');
      strips.push(arr);
    }
    return strips;
  }
  const ORIG_CAMELOT_STRIPS = generateCamelotBaseStrips();

  /* =========================================================================
     ERA VI: INDUSTRIAL AGE (GRAND IRONWORKS — 6×5 PAY-ANYWHERE TUMBLE + BRASS GEARS)
     ========================================================================= */
  const IND_REG = ['LOCO', 'FACTORY', 'DYNAMO', 'AIRSHIP', 'TOPHAT', 'POCKETWATCH', 'ANVIL', 'LAMP', 'WRENCH'];
  const IND_REG_SET = new Set(IND_REG);
  const IND_SCATTERS = new Set(['BOILER', 'RAIL', 'SAFE']);
  const isIndustrialScatter = (s) => IND_SCATTERS.has(s);
  const isIndustrialWild = (s) => s === 'W_I' || s === 'GW_I';

  const IND_SYM_META = {
    LOCO: 'Iron Steam Locomotive', FACTORY: 'Grand Ironworks Foundry', DYNAMO: 'Tesla Brass Dynamo',
    AIRSHIP: 'Victorian Brass Airship', TOPHAT: 'Tycoon Top Hat', POCKETWATCH: 'Brass Pocket Watch',
    ANVIL: 'Forged Steel Anvil', LAMP: 'Victorian Gaslight Lamp', WRENCH: 'Iron Pipe Wrench',
    GEAR_MULT: 'Brass Gear Multiplier (2×–50×)', W_I: 'Steam Piston Wild', GW_I: 'Golden Turbine Wild (2×)',
    BULLION: 'Gold Bullion', BOILER: 'Steamworks Boiler', RAIL: 'Express Rail Ticket', SAFE: 'Tycoon Vault Key',
    BLANK: 'Sooty Iron Blank',
  };

  // Pay-Anywhere on 6×5 (30 cells): pays for 8–9, 10–11, 12+ matching symbols anywhere on grid!
  const IND_PAYTABLE = {
    LOCO:        { 8: 40,  10: 98,  12: 250 },
    FACTORY:     { 8: 29,  10: 72,  12: 180 },
    DYNAMO:      { 8: 22,  10: 54,  12: 135 },
    AIRSHIP:     { 8: 17,  10: 42,  12: 105 },
    TOPHAT:      { 8: 12.5,10: 31,  12: 76  },
    POCKETWATCH: { 8: 10,  10: 24,  12: 58  },
    ANVIL:       { 8: 8.0, 10: 18.5,12: 44  },
    LAMP:        { 8: 6.2, 10: 14.5,12: 34  },
    WRENCH:      { 8: 4.8, 10: 11.5,12: 27  },
  };

  const IND_JACKPOTS = {
    MINI:  { name: 'MINI',  seed: 22,    contrib: 0.012 },
    MINOR: { name: 'MINOR', seed: 82,    contrib: 0.014 },
    MAJOR: { name: 'MAJOR', seed: 350,   contrib: 0.016 },
    GRAND: { name: 'GRAND', seed: 2000,  contrib: 0.020 },
    SUPER: { name: 'SUPER', seed: 13500, contrib: 0.010, masteryOnly: true },
  };

  const IND_BULLION_TABLE = [
    { label: '2×',    mult: 2.0,   weight: 160, tier: null },
    { label: '3×',    mult: 3.0,   weight: 140, tier: null },
    { label: '5×',    mult: 5.0,   weight: 115, tier: null },
    { label: '8×',    mult: 8.0,   weight: 85,  tier: null },
    { label: '12×',   mult: 12.0,  weight: 50,  tier: null },
    { label: '18×',   mult: 18.0,  weight: 28,  tier: null },
    { label: '28×',   mult: 28.0,  weight: 16,  tier: null },
    { label: 'MINI',  mult: 22.0,  weight: 26,  tier: 'MINI' },
    { label: 'MINOR', mult: 82.0,  weight: 7,   tier: 'MINOR' },
    { label: 'MAJOR', mult: 350.0, weight: 3,   tier: 'MAJOR' },
  ];
  const IND_BULLION_LUT = [];
  for (const e of IND_BULLION_TABLE) for (let i = 0; i < e.weight; i++) IND_BULLION_LUT.push(e);

  const IND_GEAR_TABLE = [
    { mult: 2,  weight: 260 },
    { mult: 3,  weight: 220 },
    { mult: 4,  weight: 160 },
    { mult: 5,  weight: 130 },
    { mult: 6,  weight: 85  },
    { mult: 8,  weight: 60  },
    { mult: 10, weight: 40  },
    { mult: 12, weight: 22  },
    { mult: 15, weight: 12  },
    { mult: 20, weight: 6   },
    { mult: 25, weight: 3   },
    { mult: 50, weight: 2   },
  ];
  const IND_GEAR_LUT = [];
  for (const e of IND_GEAR_TABLE) for (let i = 0; i < e.weight; i++) IND_GEAR_LUT.push(e.mult);

  const IND_SANCTUMS = [
    { id: 0, name: 'I. Coal Mill Workshop',   mult: 1.0,  cost: 0,             desc: 'Humble soot-stained workshop of the iron age.' },
    { id: 1, name: 'II. Steam Ironworks',     mult: 1.6,  cost: 1200000,       desc: '1.6× ALL Gold Bullion payouts & jackpots this run.' },
    { id: 2, name: 'III. Grand Rail Terminus',mult: 2.8,  cost: 110000000,     desc: '2.8× ALL Gold Bullion payouts & jackpots this run.' },
    { id: 3, name: 'IV. Electric Dynamo Hall',mult: 5.0,  cost: 12000000000,   desc: '5.0× ALL Gold Bullion payouts & jackpots this run.' },
    { id: 4, name: 'V. Crystal Palace Dome',  mult: 10.0, cost: 1500000000000, desc: '10× ALL Gold Bullion payouts & jackpots this run.' },
  ];

  const IND_LADDER = [
    { tier: 1, roman: 'I',   title: 'Iron Foundry Hold & Extreme',          short: 'Gold Bullion, Molten Crucibles, Steam Pistons & Extreme Vol', desc: 'Unveils Iron Foundry Hold & Spin on the full 6×5 board! Molten Crucibles pour liquid gold onto neighboring cells while Steam Pistons slam across entire rows!' },
    { tier: 2, roman: 'II',  title: 'Grand Steamworks Free Spins',          short: 'Never-Resetting Total Factory Multiplier from Brass Gears', desc: 'Unveils Grand Steamworks Free Spins! Every Brass Gear Multiplier (2×–50×) on a winning tumble adds permanently to your Total Factory Multiplier!' },
    { tier: 3, roman: 'III', title: 'Transcontinental Rail Race',           short: 'Express Rail Tickets & 4-Locomotive Steam Race + Pressure Ring', desc: 'Unveils the Transcontinental Rail Race! Four iron locomotives race across the brass track with a 2×–5× Pressure Ring for Jackpots or Super Steamworks FS!' },
    { tier: 4, roman: 'IV',  title: 'Tycoon Vault Heist & Crystal Palace',  short: 'Tycoon Vault Safe-Crack, 2× Mastery & The Crystal Palace Wonder!', desc: 'Completes the Industrial Age! Unlocks the Tycoon Vault Heist bonus and lets you construct THE CRYSTAL PALACE to unlock Era VII: World War II!' },
    { tier: 5, roman: 'V',   title: 'Grand Tycoon: Age of Steam Mastery',   short: 'Golden Turbine 2× Wilds, IRONWORKS SUPER Jackpot & Endless Trials', desc: 'Master the Age of Steam with Golden Turbine 2× Wilds and the IRONWORKS SUPER Jackpot!' },
  ];

  const IND_UPGRADES = [
    { id: 'lever',        minPrestige: 0, cat: 'BASE',  name: 'Imperial Bullion Press',      max: 45, baseCost: 6800,     growth: 2.50, effectText: (l) => `Stake ${Math.pow(1.26, l).toFixed(2)}× → ${Math.pow(1.26, l + 1).toFixed(2)}× (0-cost spins)` },
    { id: 'relicPolish',  minPrestige: 0, cat: 'MATH',  name: 'Bessemer Steel Refining',     max: 40, baseCost: 11000,    growth: 2.64, effectText: (l) => `Pay-Anywhere pays ${Math.pow(1.15, l).toFixed(2)}× → ${Math.pow(1.15, l + 1).toFixed(2)}×` },
    { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Clockwork Auto-Engine',       max: 5,  baseCost: 14000,    growth: 3.45, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? '1.00/s MAX' : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
    { id: 'hotStreak',    minPrestige: 0, cat: 'BASE',  name: 'Steam Pressure & Gear Gauge', max: 8,  baseCost: 18000,    growth: 2.98, effectText: (l) => `Gear Mult boost +${l * 12}% & Streak ${(1.65 + l * 0.16).toFixed(2)}×` },
    { id: 'reelMotor',    minPrestige: 0, cat: 'BASE',  name: 'Watt Flywheel Governor',      max: 4,  baseCost: 23000,    growth: 3.55, effectText: (l) => `Reel pace ${MOTOR_STEPS[l].toFixed(2)}× → ${MOTOR_STEPS[Math.min(4, l + 1)].toFixed(2)}×` },
    { id: 'wildMult',     minPrestige: 0, cat: 'MATH',  name: 'High-Torque Brass Gears',     max: 4,  baseCost: 48000,    growth: 7.45, effectText: (l) => `Gear Multiplier floor +${l}× → +${l + 1}× & Wild boost` },
    { id: 'addWilds',     minPrestige: 0, cat: 'MATH',  name: 'Piston Forge (+Craft Wild)',  max: 6,  baseCost: 68000,    growth: 4.50, effectText: (l) => `+${l} → +${l + 1} crafted Steam Piston Wilds (Craft tab)` },
    { id: 'purgeLow',     minPrestige: 0, cat: 'MATH',  name: 'Melt Pipe Wrenches (→ Loco)', max: 8,  baseCost: 90000,    growth: 4.10, effectText: (l) => `${l * 3} → ${(l + 1) * 3} low Wrenches upgraded on strips` },
    { id: 'addOrbs',      minPrestige: 1, cat: 'MATH',  name: 'Bullion Foundry (+Craft Bar)',max: 6,  baseCost: 280000,   growth: 5.00, effectText: (l) => `+${l} → +${l + 1} crafted Gold Bullion bars (Craft tab)` },
    { id: 'vaultMastery', minPrestige: 1, cat: 'BONUS', name: 'Crucible & Piston Mastery',   max: 6,  baseCost: 420000,   growth: 4.80, effectText: (l) => `${15 + l * 2.5}% Crucible/Piston rate · ${(1 + l * 0.45).toFixed(2)}× Bullion value` },
    { id: 'jackpotCrown', minPrestige: 1, cat: 'BONUS', name: 'Bank of London Treasury',     max: 10, baseCost: 320000,   growth: 4.00, effectText: (l) => `${Math.pow(1.22, l).toFixed(2)}× → ${Math.pow(1.22, l + 1).toFixed(2)}× All Bullion & Jackpots` },
    { id: 'autoClaim',    minPrestige: 1, cat: 'AUTO',  name: 'Auto-Claim Bounties',         max: 1,  baseCost: 520000,   growth: 1,    effectText: (l) => l ? 'Unlocked — toggle on Bounty card!' : 'Unlocks automatic Bounty claiming for Industrial' },
    { id: 'autoBuy',      minPrestige: 1, cat: 'AUTO',  name: 'Auto-Buy Upgrades',           max: 1,  baseCost: 1400000,  growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in Upgrades bar!' : 'Unlocks automatic cheapest-upgrade buying for Industrial' },
    { id: 'addRelics',    minPrestige: 2, cat: 'MATH',  name: 'Grand Depot (+Craft Scatter)',max: 6,  baseCost: 800000,   growth: 5.10, effectText: (l) => `+${l} → +${l + 1} crafted Boiler/Rail/Vault Scatters` },
    { id: 'vesselPop',    minPrestige: 2, cat: 'BONUS', name: 'Tesla Coil Resonance',        max: 8,  baseCost: 700000,   growth: 4.40, effectText: (l) => `Random Pop ${(2.0 + l * 0.7).toFixed(1)}% → ${(2.0 + (l + 1) * 0.7).toFixed(1)}% per Scatter` },
    { id: 'vesselPower',  minPrestige: 2, cat: 'BONUS', name: 'Steamworks Dynamo Mastery',   max: 6,  baseCost: 1200000,  growth: 4.80, effectText: (l) => `Steamworks/Rail/Vault pays ${(1 + l * 0.40).toFixed(2)}× · +${8 + l} base FS` },
    { id: 'fastBonus',    minPrestige: 2, cat: 'BONUS', name: 'Fast-Bonus Automator',        max: 1,  baseCost: 7500000,  growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in header!' : 'Optional instant bonus-resolve toggle' },
  ];

  const IND_BOUNTIES = [
    { id: 'iSpins12',   minP: 0, type: 'spins',       goal: 12, text: 'Spin the 6×5 Grand Ironworks 12 times',         multEv: 5 },
    { id: 'iGears3',    minP: 0, type: 'gearWins',    goal: 3,  text: 'Land 3 winning Brass Gear Multiplier tumbles',  multEv: 7 },
    { id: 'iLoco3',     minP: 0, type: 'topSymWays',  goal: 3,  text: 'Hit 3 Steam Locomotive Pay-Anywhere wins',      multEv: 6 },
    { id: 'iBigWin1',   minP: 0, type: 'bigWins',     goal: 1,  text: 'Land a Big Win (5%+ of Prestige Goal)',         multEv: 7 },
    { id: 'iVault1',    minP: 1, type: 'vaults',      goal: 1,  text: 'Complete an Iron Foundry Hold & Spin',          multEv: 7 },
    { id: 'iOrbs18',    minP: 1, type: 'orbsLanded',  goal: 18, text: 'Land 18 Gold Bullion bars on the reels',        multEv: 6 },
    { id: 'iFs1',       minP: 2, type: 'freeSpins',   goal: 1,  text: 'Trigger Grand Steamworks Free Spins',           multEv: 7 },
    { id: 'iRail1',     minP: 3, type: 'railRaces',   goal: 1,  text: 'Complete a Transcontinental Rail Race',         multEv: 8 },
  ];

  function generateIndustrialBaseStrips() {
    const weights = [
      ['LOCO', 5], ['FACTORY', 6], ['DYNAMO', 6], ['AIRSHIP', 7],
      ['TOPHAT', 8], ['POCKETWATCH', 9], ['ANVIL', 9], ['LAMP', 10], ['WRENCH', 10],
      ['GEAR_MULT', 2],
    ];
    const strips = [];
    for (let r = 0; r < 6; r++) {
      const arr = [];
      let seed = 1851 + r * 227;
      const next = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
      for (const [sym, cnt] of weights) for (let i = 0; i < cnt; i++) arr.push(sym);
      for (let i = arr.length - 1; i > 0; i--) {
        const j = next() % (i + 1);
        const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      if (r >= 1 && r <= 4) arr.splice(18, 0, 'W_I');
      arr.splice(7, 0, 'BULLION', 'BULLION');
      arr.splice(38, 0, 'BULLION', 'BULLION');
      arr.splice(12, 0, 'BOILER');
      arr.splice(31, 0, 'RAIL');
      arr.splice(54, 0, 'SAFE');
      strips.push(arr);
    }
    return strips;
  }
  const ORIG_IND_STRIPS = generateIndustrialBaseStrips();

  /* =========================================================================
     ERA VII: WORLD WAR II (OPERATION VICTORY — 5×4 1,024 WAYS + RADAR LOCK-ON + PARATROOPERS)
     ========================================================================= */
  const WWII_REG = ['SPITFIRE', 'BATTLESHIP', 'SHERMAN', 'RADAR', 'ENIGMA', 'MEDAL', 'COMPASS', 'RADIO', 'DOG_TAGS'];
  const WWII_REG_SET = new Set(WWII_REG);
  const WWII_SCATTERS = new Set(['BLITZ_FS', 'CONVOY', 'CIPHER']);
  const isWwiiScatter = (s) => WWII_SCATTERS.has(s);
  const isWwiiWild = (s) => s === 'W_W' || s === 'GW_W';

  const WWII_SYM_META = {
    SPITFIRE: 'Spitfire Mk IX Fighter', BATTLESHIP: 'Allied Dreadnought Battleship', SHERMAN: 'M4 Sherman Tank',
    RADAR: 'Tactical Radar Dish', ENIGMA: 'Enigma Cipher Machine', MEDAL: 'Medal of Valor',
    COMPASS: 'Officer Field Compass', RADIO: 'Command Field Radio', DOG_TAGS: 'Allied Dog Tags',
    W_W: 'Airborne Paratrooper Wild', GW_W: 'Supreme Allied Wild (2×)',
    BOND: 'Gold War Bond', BLITZ_FS: 'Airborne Assault Wings', CONVOY: 'Atlantic Convoy', CIPHER: 'Enigma Code Rotor',
    BLANK: 'Armored Steel Blank',
  };

  const WWII_PAYTABLE = {
    SPITFIRE:   { 3: 4.4,  4: 11.5, 5: 34.0 },
    BATTLESHIP: { 3: 3.2,  4: 8.2,  5: 24.0 },
    SHERMAN:    { 3: 2.35, 4: 6.1,  5: 17.5 },
    RADAR:      { 3: 1.85, 4: 4.9,  5: 14.0 },
    ENIGMA:     { 3: 1.40, 4: 3.6,  5: 10.0 },
    MEDAL:      { 3: 1.10, 4: 2.8,  5: 7.5  },
    COMPASS:    { 3: 0.88, 4: 2.2,  5: 5.8  },
    RADIO:      { 3: 0.70, 4: 1.75, 5: 4.6  },
    DOG_TAGS:   { 3: 0.52, 4: 1.35, 5: 3.5  },
  };

  const WWII_JACKPOTS = {
    MINI:  { name: 'MINI',  seed: 24,    contrib: 0.012 },
    MINOR: { name: 'MINOR', seed: 90,    contrib: 0.014 },
    MAJOR: { name: 'MAJOR', seed: 380,   contrib: 0.016 },
    GRAND: { name: 'GRAND', seed: 2200,  contrib: 0.020 },
    SUPER: { name: 'SUPER', seed: 15000, contrib: 0.010, masteryOnly: true },
  };

  const WWII_BOND_TABLE = [
    { label: '2×',    mult: 2.0,   weight: 160, tier: null },
    { label: '3×',    mult: 3.0,   weight: 140, tier: null },
    { label: '5×',    mult: 5.0,   weight: 115, tier: null },
    { label: '8×',    mult: 8.0,   weight: 85,  tier: null },
    { label: '12×',   mult: 12.0,  weight: 50,  tier: null },
    { label: '18×',   mult: 18.0,  weight: 28,  tier: null },
    { label: '30×',   mult: 30.0,  weight: 16,  tier: null },
    { label: 'MINI',  mult: 24.0,  weight: 26,  tier: 'MINI' },
    { label: 'MINOR', mult: 90.0,  weight: 7,   tier: 'MINOR' },
    { label: 'MAJOR', mult: 380.0, weight: 3,   tier: 'MAJOR' },
  ];
  const WWII_BOND_LUT = [];
  for (const e of WWII_BOND_TABLE) for (let i = 0; i < e.weight; i++) WWII_BOND_LUT.push(e);

  const WWII_SANCTUMS = [
    { id: 0, name: 'I. Forward Outpost',      mult: 1.0,  cost: 0,               desc: 'Allied field camp on the eve of Operation Victory.' },
    { id: 1, name: 'II. Bletchley Park',      mult: 1.6,  cost: 4500000,       desc: '1.6× ALL War Bond payouts & jackpots this run.' },
    { id: 2, name: 'III. RAF Airfield Base',  mult: 2.8,  cost: 450000000,     desc: '2.8× ALL War Bond payouts & jackpots this run.' },
    { id: 3, name: 'IV. Atlantic Fleet HQ',   mult: 5.0,  cost: 48000000000,   desc: '5.0× ALL War Bond payouts & jackpots this run.' },
    { id: 4, name: 'V. Supreme Allied HQ',    mult: 10.0, cost: 6000000000000, desc: '10× ALL War Bond payouts & jackpots this run.' },
  ];

  const WWII_LADDER = [
    { tier: 1, roman: 'I',   title: 'Battleship Strike Hold & Extreme',    short: 'Gold War Bonds, Artillery Salvos (×1.75) & Extreme Vol', desc: 'Unveils Battleship Strike Hold & Spin! Naval Artillery Salvos bombard up to 4 locked War Bonds per strike, multiplying their values ×1.75!' },
    { tier: 2, roman: 'II',  title: 'Airborne Assault Free Spins',         short: 'Persistent Upgrading Radar Crosshairs (2×→16×) & Paratrooper Drops', desc: 'Unveils Airborne Assault Free Spins! Radar Lock-On crosshairs stay locked across spins and upgrade 2× → 4× → 8× → 16× while Paratroopers drop onto reels!' },
    { tier: 3, roman: 'III', title: 'Atlantic Convoy Escort',              short: '3-Wave Animated Naval Convoy Escort + 2×–5× Command Ring', desc: 'Unveils the Atlantic Convoy Escort! Guide Allied ships through 3 sonar waves with a 2×–5× Command Ring for Fleet Jackpots or Super Airborne FS!' },
    { tier: 4, roman: 'IV',  title: 'Enigma Codebreaker & Victory Wonder', short: 'Enigma 3-Rotor Cipher Bonus, 2× Mastery & Monument of Victory!', desc: 'Completes World War II! Unlocks the Enigma Codebreaker bonus and lets you erect the MONUMENT OF VICTORY across all 7 Eras!' },
    { tier: 5, roman: 'V',   title: 'Supreme Commander: Victory Mastery',  short: 'Supreme Allied 2× Wilds, VICTORY SUPER Jackpot & Endless Trials', desc: 'Command the final frontier with Supreme Allied 2× Wilds and the VICTORY SUPER Jackpot!' },
  ];

  const WWII_UPGRADES = [
    { id: 'lever',        minPrestige: 0, cat: 'BASE',  name: 'War Bonds Treasury Press',    max: 45, baseCost: 32000,     growth: 2.52, effectText: (l) => `Stake ${Math.pow(1.26, l).toFixed(2)}× → ${Math.pow(1.26, l + 1).toFixed(2)}× (0-cost spins)` },
    { id: 'relicPolish',  minPrestige: 0, cat: 'MATH',  name: 'Combined Arms Doctrine',      max: 40, baseCost: 52000,     growth: 2.66, effectText: (l) => `Tactical 1,024 ways ${Math.pow(1.15, l).toFixed(2)}× → ${Math.pow(1.15, l + 1).toFixed(2)}×` },
    { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Automated Command Desk',      max: 5,  baseCost: 63000,     growth: 3.45, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? '1.00/s MAX' : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
    { id: 'hotStreak',    minPrestige: 0, cat: 'BASE',  name: 'Radar Lock & Momentum',       max: 8,  baseCost: 84000,     growth: 3.05, effectText: (l) => `Radar Lock power +${Math.floor(l / 2)}× & Streak ${(1.65 + l * 0.16).toFixed(2)}×` },
    { id: 'reelMotor',    minPrestige: 0, cat: 'BASE',  name: 'Merlin Aero-Engine Drive',    max: 4,  baseCost: 105000,    growth: 3.55, effectText: (l) => `Reel pace ${MOTOR_STEPS[l].toFixed(2)}× → ${MOTOR_STEPS[Math.min(4, l + 1)].toFixed(2)}×` },
    { id: 'wildMult',     minPrestige: 0, cat: 'MATH',  name: 'Radar Fire-Control Optics',   max: 4,  baseCost: 220000,    growth: 7.50, effectText: (l) => `Radar Lock & Paratrooper Mult +${l}× → +${l + 1}×` },
    { id: 'addWilds',     minPrestige: 0, cat: 'MATH',  name: 'C-47 Airlift (+Craft Wild)',  max: 6,  baseCost: 310000,    growth: 4.55, effectText: (l) => `+${l} → +${l + 1} crafted Paratrooper Wilds (Craft tab)` },
    { id: 'purgeLow',     minPrestige: 0, cat: 'MATH',  name: 'Promote Dog Tags (→ Spitfire)',max: 8, baseCost: 420000,    growth: 4.15, effectText: (l) => `${l * 3} → ${(l + 1) * 3} low Dog Tags upgraded on strips` },
    { id: 'addOrbs',      minPrestige: 1, cat: 'MATH',  name: 'War Bond Drive (+Craft Bond)',max: 6,  baseCost: 1370000,   growth: 5.05, effectText: (l) => `+${l} → +${l + 1} crafted Gold War Bonds (Craft tab)` },
    { id: 'vaultMastery', minPrestige: 1, cat: 'BONUS', name: 'Battleship Broadside Mastery',max: 6,  baseCost: 1980000,   growth: 4.85, effectText: (l) => `${16 + l * 3}% Artillery Salvo rate · ${(1 + l * 0.45).toFixed(2)}× Bond value` },
    { id: 'jackpotCrown', minPrestige: 1, cat: 'BONUS', name: 'Allied Reserve Treasury',     max: 10, baseCost: 1520000,   growth: 4.05, effectText: (l) => `${Math.pow(1.22, l).toFixed(2)}× → ${Math.pow(1.22, l + 1).toFixed(2)}× All Bonds & Jackpots` },
    { id: 'autoClaim',    minPrestige: 1, cat: 'AUTO',  name: 'Auto-Claim Bounties',         max: 1,  baseCost: 2470000,   growth: 1,    effectText: (l) => l ? 'Unlocked — toggle on Bounty card!' : 'Unlocks automatic Bounty claiming for WWII' },
    { id: 'autoBuy',      minPrestige: 1, cat: 'AUTO',  name: 'Auto-Buy Upgrades',           max: 1,  baseCost: 6650000,   growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in Upgrades bar!' : 'Unlocks automatic cheapest-upgrade buying for WWII' },
    { id: 'addRelics',    minPrestige: 2, cat: 'MATH',  name: 'Signal Corps (+Craft Scatter)',max: 6, baseCost: 4000000,   growth: 5.15, effectText: (l) => `+${l} → +${l + 1} crafted Airborne/Convoy/Cipher Scatters` },
    { id: 'vesselPop',    minPrestige: 2, cat: 'BONUS', name: 'Ultra Signal Intercept',      max: 8,  baseCost: 3500000,   growth: 4.45, effectText: (l) => `Random Pop ${(2.0 + l * 0.7).toFixed(1)}% → ${(2.0 + (l + 1) * 0.7).toFixed(1)}% per Scatter` },
    { id: 'vesselPower',  minPrestige: 2, cat: 'BONUS', name: 'Operation Overlord Mastery',  max: 6,  baseCost: 5900000,   growth: 4.85, effectText: (l) => `Airborne/Convoy/Enigma pays ${(1 + l * 0.40).toFixed(2)}× · +${8 + l} base FS` },
    { id: 'fastBonus',    minPrestige: 2, cat: 'BONUS', name: 'Fast-Bonus Automator',        max: 1,  baseCost: 36000000,  growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in header!' : 'Optional instant bonus-resolve toggle' },
  ];

  const WWII_BOUNTIES = [
    { id: 'wSpins12',   minP: 0, type: 'spins',       goal: 12, text: 'Spin the 5×4 Command Grid 12 times',            multEv: 5 },
    { id: 'wRadar3',    minP: 0, type: 'radarHits',   goal: 3,  text: 'Score 3 Radar Lock-On multiplied wins',         multEv: 7 },
    { id: 'wSpit3',     minP: 0, type: 'topSymWays',  goal: 3,  text: 'Land 3 Spitfire Fighter ways wins',             multEv: 6 },
    { id: 'wBigWin1',   minP: 0, type: 'bigWins',     goal: 1,  text: 'Land a Big Win (5%+ of Prestige Goal)',         multEv: 7 },
    { id: 'wVault1',    minP: 1, type: 'vaults',      goal: 1,  text: 'Complete a Battleship Strike Hold & Spin',      multEv: 7 },
    { id: 'wOrbs18',    minP: 1, type: 'orbsLanded',  goal: 18, text: 'Land 18 Gold War Bonds on the reels',           multEv: 6 },
    { id: 'wFs1',       minP: 2, type: 'freeSpins',   goal: 1,  text: 'Trigger Airborne Assault Free Spins',           multEv: 7 },
    { id: 'wConvoy1',   minP: 3, type: 'convoys',     goal: 1,  text: 'Complete an Atlantic Convoy Escort',            multEv: 8 },
  ];

  function generateWwiiBaseStrips() {
    const weights = [
      ['SPITFIRE', 4], ['BATTLESHIP', 5], ['SHERMAN', 6], ['RADAR', 6],
      ['ENIGMA', 7], ['MEDAL', 8], ['COMPASS', 8], ['RADIO', 9], ['DOG_TAGS', 9],
    ];
    const strips = [];
    for (let r = 0; r < 5; r++) {
      const arr = [];
      let seed = 1944 + r * 263;
      const next = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
      for (const [sym, cnt] of weights) for (let i = 0; i < cnt; i++) arr.push(sym);
      for (let i = arr.length - 1; i > 0; i--) {
        const j = next() % (i + 1);
        const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      if (r >= 1 && r <= 3) { arr.splice(15, 0, 'W_W'); arr.splice(42, 0, 'W_W'); }
      arr.splice(7, 0, 'BOND', 'BOND');
      arr.splice(35, 0, 'BOND', 'BOND');
      arr.splice(4, 0, 'BLITZ_FS');
      arr.splice(26, 0, 'CONVOY');
      arr.splice(49, 0, 'CIPHER');
      strips.push(arr);
    }
    return strips;
  }
  const ORIG_WWII_STRIPS = generateWwiiBaseStrips();

  /* =========================================================================
     ERA VIII: SPACE AGE — MISSION CONTROL APOLLO (5×4 SPLIT-BOOSTER WAYS)
     ========================================================================= */
  const APOLLO_REG = ['SATURN', 'LANDER', 'ASTRONAUT', 'CAPSULE', 'SATELLITE', 'ROVER', 'CONSOLE', 'HELMET', 'PATCH'];
  const APOLLO_REG_SET = new Set(APOLLO_REG);
  const APOLLO_SCATTERS = new Set(['ORBIT_FS', 'ROCKET_STG', 'EAGLE_PAD']);
  const isApolloScatter = (s) => APOLLO_SCATTERS.has(s);
  const isApolloWild = (s) => s === 'W_A' || s === 'GW_A';

  const APOLLO_SYM_META = {
    SATURN: 'Saturn V Heavy Rocket', LANDER: 'Apollo Lunar Module', ASTRONAUT: 'Apollo Astronaut',
    CAPSULE: 'Command Service Module', SATELLITE: 'Orbital Relay Satellite', ROVER: 'Lunar Surface Rover',
    CONSOLE: 'Mission Control CRT', HELMET: 'Gold-Visor Helmet', PATCH: 'Flight Mission Patch',
    SPLIT_BOOST: 'Orbital Split-Booster (2×–3× Ways)', W_A: 'Orbital Laser Wild (2×–6×)', GW_A: 'Golden Apollo Wild (2×)',
    LUNAR_POD: 'Lunar Supply Pod', ORBIT_FS: 'Apollo Orbital Scatter', ROCKET_STG: '3-Stage Rocket Scatter',
    EAGLE_PAD: 'Eagle Descent Scatter', BLANK: 'Deep Space Debris',
  };

  // 5×4 Split-Booster Ways (1,024 base ways expanding dynamically up to 16,807+!)
  const APOLLO_PAYTABLE = {
    SATURN:    { 3: 3.4,  4: 9.0,  5: 26.0 },
    LANDER:    { 3: 2.5,  4: 6.5,  5: 18.5 },
    ASTRONAUT: { 3: 1.8,  4: 4.8,  5: 13.5 },
    CAPSULE:   { 3: 1.4,  4: 3.7,  5: 10.5 },
    SATELLITE: { 3: 1.1,  4: 2.9,  5: 7.8  },
    ROVER:     { 3: 0.85, 4: 2.2,  5: 5.8  },
    CONSOLE:   { 3: 0.65, 4: 1.65, 5: 4.5  },
    HELMET:    { 3: 0.52, 4: 1.32, 5: 3.5  },
    PATCH:     { 3: 0.40, 4: 1.02, 5: 2.6  },
  };

  const APOLLO_JACKPOTS = {
    MINI:  { name: 'MINI',  seed: 26,    contrib: 0.009 },
    MINOR: { name: 'MINOR', seed: 100,   contrib: 0.013 },
    MAJOR: { name: 'MAJOR', seed: 420,   contrib: 0.017 },
    GRAND: { name: 'GRAND', seed: 2500,  contrib: 0.022 },
    SUPER: { name: 'SUPER', seed: 18000, contrib: 0.012, masteryOnly: true },
  };

  const APOLLO_POD_TABLE = [
    { label: '2×',    mult: 2.0,   weight: 158, tier: null },
    { label: '3×',    mult: 3.0,   weight: 138, tier: null },
    { label: '5×',    mult: 5.0,   weight: 115, tier: null },
    { label: '8×',    mult: 8.0,   weight: 86,  tier: null },
    { label: '12×',   mult: 12.0,  weight: 52,  tier: null },
    { label: '18×',   mult: 18.0,  weight: 28,  tier: null },
    { label: '32×',   mult: 32.0,  weight: 17,  tier: null },
    { label: 'MINI',  mult: 26.0,  weight: 26,  tier: 'MINI' },
    { label: 'MINOR', mult: 100.0, weight: 7,   tier: 'MINOR' },
    { label: 'MAJOR', mult: 420.0, weight: 3,   tier: 'MAJOR' },
  ];
  const APOLLO_POD_LUT = [];
  for (const e of APOLLO_POD_TABLE) for (let i = 0; i < e.weight; i++) APOLLO_POD_LUT.push(e);

  const APOLLO_SANCTUMS = [
    { id: 0, name: 'I. Pad 39A Launch Complex',  mult: 1.0,  cost: 0,               desc: 'Cape Kennedy launch gantry on countdown to liftoff.' },
    { id: 1, name: 'II. Houston Mission Control', mult: 1.6,  cost: 22000000,       desc: '1.6× ALL Lunar Credit payouts & jackpots this run.' },
    { id: 2, name: 'III. Low Earth Orbit Dock',   mult: 2.8,  cost: 2000000000,     desc: '2.8× ALL Lunar Credit payouts & jackpots this run.' },
    { id: 3, name: 'IV. Translunar Injection',    mult: 5.0,  cost: 220000000000,   desc: '5.0× ALL Lunar Credit payouts & jackpots this run.' },
    { id: 4, name: 'V. Sea of Tranquility Base',  mult: 10.0, cost: 28000000000000, desc: '10× ALL Lunar Credit payouts & jackpots this run.' },
  ];

  const APOLLO_LADDER = [
    { tier: 1, roman: 'I',   title: 'Lunar Landing Hold & Extreme',     short: 'Lunar Pods, Thruster Column Boosts (×1.5), Docking Collectors & Extreme Vol', desc: 'Unveils Lunar Landing Hold & Spin! Thruster Orbs fire ×1.5 column boosts while Docking Collectors vacuum every locked Lunar Pod!' },
    { tier: 2, roman: 'II',  title: 'Apollo Orbital Free Spins',        short: 'Persistent Locked Split-Booster Reels (up to 16,807+ Ways) & Climbing Mission Mult', desc: 'Unveils Apollo Orbital Free Spins! Split-Boosters lock onto reels for the entire bonus while Orbital Wilds climb a never-resetting Mission Multiplier!' },
    { tier: 3, roman: 'III', title: '3-Stage Rocket Ascent',            short: 'Interactive Liftoff → Stratosphere → Lunar Orbit + 2×–5× Thrust Ring', desc: 'Unveils 3-Stage Rocket Ascent! Ride Saturn V through 3 telemetry stages with a 2×–5× Thrust Ring for Cosmic Jackpots or Super Orbital FS!' },
    { tier: 4, roman: 'IV',  title: 'Eagle Lunar Descent & Base Wonder', short: 'Interactive 3-Burn Moon Landing, 2× Mastery & Tranquility Lunar Base!', desc: 'Completes the Space Age! Unlocks Eagle Lunar Descent and lets you erect TRANQUILITY LUNAR BASE across all 8 Eras!' },
    { tier: 5, roman: 'V',   title: 'Deep Space Pioneer: Mastery',      short: 'Golden Apollo 2× Wilds, APOLLO SUPER Jackpot & Endless Missions', desc: 'Chart the stars with Golden Apollo 2× Wilds and the APOLLO SUPER Jackpot!' },
  ];

  const APOLLO_UPGRADES = [
    { id: 'lever',        minPrestige: 0, cat: 'BASE',  name: 'NASA Mission Budget',          max: 45, baseCost: 120000,    growth: 2.54, effectText: (l) => `Stake ${Math.pow(1.26, l).toFixed(2)}× → ${Math.pow(1.26, l + 1).toFixed(2)}× (0-cost spins)` },
    { id: 'relicPolish',  minPrestige: 0, cat: 'MATH',  name: 'Split-Booster Calibration',    max: 40, baseCost: 190000,    growth: 2.68, effectText: (l) => `Split-Booster ways ${Math.pow(1.15, l).toFixed(2)}× → ${Math.pow(1.15, l + 1).toFixed(2)}×` },
    { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Apollo Guidance Computer',     max: 5,  baseCost: 240000,    growth: 3.45, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? '1.00/s MAX' : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
    { id: 'hotStreak',    minPrestige: 0, cat: 'BASE',  name: 'Orbital Telemetry & Streak',   max: 8,  baseCost: 325000,    growth: 3.00, effectText: (l) => `Laser Wild power +${Math.floor(l / 2)}× & Streak ${(1.65 + l * 0.16).toFixed(2)}×` },
    { id: 'reelMotor',    minPrestige: 0, cat: 'BASE',  name: 'F-1 Cryogenic Turbopump',      max: 4,  baseCost: 410000,    growth: 3.55, effectText: (l) => `Reel pace ${MOTOR_STEPS[l].toFixed(2)}× → ${MOTOR_STEPS[Math.min(4, l + 1)].toFixed(2)}×` },
    { id: 'wildMult',     minPrestige: 0, cat: 'MATH',  name: 'Satellite Laser Optics',       max: 4,  baseCost: 840000,    growth: 7.50, effectText: (l) => `Orbital Laser Wild Mult +${l}× → +${l + 1}×` },
    { id: 'addWilds',     minPrestige: 0, cat: 'MATH',  name: 'Orbital Relay (+Craft Wild)',  max: 6,  baseCost: 1200000,   growth: 4.55, effectText: (l) => `+${l} → +${l + 1} crafted Orbital Wilds (Craft tab)` },
    { id: 'purgeLow',     minPrestige: 0, cat: 'MATH',  name: 'Promote Patches (→ Saturn V)', max: 8,  baseCost: 1620000,   growth: 4.15, effectText: (l) => `${l * 3} → ${(l + 1) * 3} low Flight Patches upgraded on strips` },
    { id: 'addOrbs',      minPrestige: 1, cat: 'MATH',  name: 'Lunar Cargo (+Craft Pod)',     max: 6,  baseCost: 5100000,   growth: 5.05, effectText: (l) => `+${l} → +${l + 1} crafted Lunar Supply Pods (Craft tab)` },
    { id: 'vaultMastery', minPrestige: 1, cat: 'BONUS', name: 'Thruster & Docking Mastery',   max: 6,  baseCost: 7500000,   growth: 4.85, effectText: (l) => `${16 + l * 3}% Thruster/Docking rate · ${(1 + l * 0.45).toFixed(2)}× Pod value` },
    { id: 'jackpotCrown', minPrestige: 1, cat: 'BONUS', name: 'Apollo Gold Foil Reserve',     max: 10, baseCost: 5700000,   growth: 4.05, effectText: (l) => `${Math.pow(1.22, l).toFixed(2)}× → ${Math.pow(1.22, l + 1).toFixed(2)}× All Pods & Jackpots` },
    { id: 'autoClaim',    minPrestige: 1, cat: 'AUTO',  name: 'Auto-Claim Bounties',          max: 1,  baseCost: 9600000,   growth: 1,    effectText: (l) => l ? 'Unlocked — toggle on Bounty card!' : 'Unlocks automatic Bounty claiming for Space Age' },
    { id: 'autoBuy',      minPrestige: 1, cat: 'AUTO',  name: 'Auto-Buy Upgrades',            max: 1,  baseCost: 25200000,  growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in Upgrades bar!' : 'Unlocks automatic cheapest-upgrade buying for Space Age' },
    { id: 'addRelics',    minPrestige: 2, cat: 'MATH',  name: 'Deep Space Dish (+Craft Scat)',max: 6,  baseCost: 14400000,  growth: 5.15, effectText: (l) => `+${l} → +${l + 1} crafted Orbital/Ascent/Descent Scatters` },
    { id: 'vesselPop',    minPrestige: 2, cat: 'BONUS', name: 'Houston Telemetry Boost',      max: 8,  baseCost: 12600000,  growth: 4.45, effectText: (l) => `Random Pop ${(2.0 + l * 0.7).toFixed(1)}% → ${(2.0 + (l + 1) * 0.7).toFixed(1)}% per Scatter` },
    { id: 'vesselPower',  minPrestige: 2, cat: 'BONUS', name: 'Apollo Program Mastery',       max: 6,  baseCost: 21600000,  growth: 4.85, effectText: (l) => `Orbital/Ascent/Descent pays ${(1 + l * 0.40).toFixed(2)}× · +${8 + l} base FS` },
    { id: 'fastBonus',    minPrestige: 2, cat: 'BONUS', name: 'Fast-Bonus Automator',         max: 1,  baseCost: 132000000, growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in header!' : 'Optional instant bonus-resolve toggle' },
  ];

  const APOLLO_BOUNTIES = [
    { id: 'aSpins12',   minP: 0, type: 'spins',       goal: 12, text: 'Spin the 5×4 Apollo Control Grid 12 times',    multEv: 5 },
    { id: 'aSplit3',    minP: 0, type: 'splitHits',   goal: 3,  text: 'Score 3 Split-Booster or Laser Wild wins',     multEv: 7 },
    { id: 'aSat3',      minP: 0, type: 'topSymWays',  goal: 3,  text: 'Land 3 Saturn V Heavy Rocket ways wins',       multEv: 6 },
    { id: 'aBigWin1',   minP: 0, type: 'bigWins',     goal: 1,  text: 'Land a Big Win (5%+ of Prestige Goal)',        multEv: 7 },
    { id: 'aVault1',    minP: 1, type: 'vaults',      goal: 1,  text: 'Complete a Lunar Landing Hold & Spin',         multEv: 7 },
    { id: 'aOrbs18',    minP: 1, type: 'orbsLanded',  goal: 18, text: 'Land 18 Lunar Supply Pods on the reels',       multEv: 6 },
    { id: 'aFs1',       minP: 2, type: 'freeSpins',   goal: 1,  text: 'Trigger Apollo Orbital Free Spins',            multEv: 7 },
    { id: 'aAscent1',   minP: 3, type: 'ascents',     goal: 1,  text: 'Complete a 3-Stage Rocket Ascent',             multEv: 8 },
  ];

  function generateApolloBaseStrips() {
    const weights = [
      ['SATURN', 4], ['LANDER', 5], ['ASTRONAUT', 6], ['CAPSULE', 6],
      ['SATELLITE', 7], ['ROVER', 8], ['CONSOLE', 8], ['HELMET', 9], ['PATCH', 9],
      ['SPLIT_BOOST', 2],
    ];
    const strips = [];
    for (let r = 0; r < 5; r++) {
      const arr = [];
      let seed = 1969 + r * 281;
      const next = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
      for (const [sym, cnt] of weights) for (let i = 0; i < cnt; i++) arr.push(sym);
      for (let i = arr.length - 1; i > 0; i--) {
        const j = next() % (i + 1);
        const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      if (r >= 1 && r <= 3) { arr.splice(16, 0, 'W_A'); arr.splice(44, 0, 'W_A'); }
      arr.splice(7, 0, 'LUNAR_POD', 'LUNAR_POD');
      arr.splice(36, 0, 'LUNAR_POD', 'LUNAR_POD');
      arr.splice(4, 0, 'ORBIT_FS');
      arr.splice(27, 0, 'ROCKET_STG');
      arr.splice(51, 0, 'EAGLE_PAD');
      strips.push(arr);
    }
    return strips;
  }
  const ORIG_APOLLO_STRIPS = generateApolloBaseStrips();

  /* =========================================================================
     ERA IX: MODERN AGE — SILICON VALLEY CLASSIC 3-REEL 5-LINE SLOT
     ========================================================================= */
  const MODERN_REG = ['QUANTUM', 'SUPERCAR', 'VR_HEAD', 'PHONE', 'DRONE', 'DISH', 'FIBER'];
  const MODERN_REG_SET = new Set(MODERN_REG);
  const MODERN_SCATTERS = new Set(['NEON_FS', 'ELEV_SC', 'IPO_SC']);
  const isModernScatter = (s) => MODERN_SCATTERS.has(s);
  const isModernWild = (s) => s === 'W_M' || s === 'GW_M';

  const MODERN_SYM_META = {
    QUANTUM:  'Quantum Chip',
    SUPERCAR: 'Electric Supercar',
    VR_HEAD:  'VR Headset',
    PHONE:    'Smartphone',
    DRONE:    'Delivery Drone',
    DISH:     'Satellite Dish',
    FIBER:    'Fiber Node',
    W_M:      'Stepper Wild (2×/3×/5×)',
    GW_M:     'Golden Quantum Wild (2× Stepper)',
    DATA_ORB: 'Data Orb (3+ Dual Vault)',
    NEON_FS:  'Overclock Chip (FS)',
    ELEV_SC:  'Penthouse Lift (P3)',
    IPO_SC:   'IPO Opening Bell (P4)',
    BLANK:    'Circuit Gap',
  };

  // Classic 3-reel 5-line paytable (in BASE_COST units per 3-of-a-kind line hit)
  const MODERN_PAYTABLE = {
    TRIPLE_WILD: { 3: 18 },
    QUANTUM:     { 3: 9.0 },
    SUPERCAR:    { 3: 5.5 },
    VR_HEAD:     { 3: 3.8 },
    MIXED_HIGH:  { 3: 1.9 },
    PHONE:       { 3: 2.5 },
    DRONE:       { 3: 1.9 },
    DISH:        { 3: 1.4 },
    FIBER:       { 3: 1.0 },
    MIXED_LOW:   { 3: 0.55 },
  };
  const MODERN_HIGH_SET = new Set(['QUANTUM', 'SUPERCAR', 'VR_HEAD']);
  const MODERN_LOW_SET  = new Set(['PHONE', 'DRONE', 'DISH', 'FIBER']);
  const MODERN_LINES = [
    [0, 0, 0], // Top row
    [1, 1, 1], // Center row
    [2, 2, 2], // Bottom row
    [0, 1, 2], // Diagonal ↘
    [2, 1, 0], // Diagonal ↗
  ];

  const MODERN_JACKPOTS = {
    MINI:  { label: 'MINI',  seed: 35,   contrib: 0.0040 },
    MINOR: { label: 'MINOR', seed: 110,  contrib: 0.0030 },
    MAJOR: { label: 'MAJOR', seed: 420,  contrib: 0.0020 },
    GRAND: { label: 'GRAND', seed: 2200, contrib: 0.0012 },
    SUPER: { label: 'SUPER', seed: 9500, contrib: 0.0005, masteryOnly: true },
  };

  const MODERN_ORB_TABLE = [
    { label: '2×',    mult: 2.0,  weight: 22, tier: null },
    { label: '4×',    mult: 4.0,  weight: 24, tier: null },
    { label: '6×',    mult: 6.0,  weight: 20, tier: null },
    { label: '8×',    mult: 8.0,  weight: 14, tier: null },
    { label: '12×',   mult: 12.0, weight: 9,  tier: null },
    { label: 'MINI',  mult: 35,   weight: 6,  tier: 'MINI' },
    { label: 'MINOR', mult: 110,  weight: 3,  tier: 'MINOR' },
    { label: 'MAJOR', mult: 420,  weight: 2,  tier: 'MAJOR' },
  ];
  const MODERN_ORB_LUT = [];
  for (const e of MODERN_ORB_TABLE) for (let i = 0; i < e.weight; i++) MODERN_ORB_LUT.push(e);

  const MODERN_SANCTUMS = [
    { id: 0, name: 'I. Garage Prototype Lab',  mult: 1.0,  cost: 0,               desc: 'Startup desk where the first 3-reel chip spun.' },
    { id: 1, name: 'II. Fiber Optics Campus',  mult: 1.6,  cost: 95000000,        desc: '1.6× ALL Digital Credit payouts & jackpots this run.' },
    { id: 2, name: 'III. Hyper-Scale Cloud',   mult: 2.8,  cost: 9000000000,      desc: '2.8× ALL Digital Credit payouts & jackpots this run.' },
    { id: 3, name: 'IV. Neural Data Spire',    mult: 5.0,  cost: 950000000000,    desc: '5.0× ALL Digital Credit payouts & jackpots this run.' },
    { id: 4, name: 'V. The Quantum Spire',     mult: 10.0, cost: 120000000000000, desc: '10× ALL Digital Credit payouts & jackpots this run.' },
  ];

  const MODERN_LADDER = [
    { tier: 1, roman: 'I',   title: 'Dual-Layer Data Vault & Extreme',   short: '3×3 Data Vault (Layer 2 = 2× Super!), Tech Specials & Extreme Vol', desc: 'Unveils the 3×3 Dual-Layer Data Vault! Fill all 9 cells to bank ×1.5 and unlock the 2× Super Vault Layer with Overclock, AI Clone, Cloud Sync & Hardware Wallet!' },
    { tier: 2, roman: 'II',  title: 'Silicon Overclock Free Spins',      short: 'Center Reel Locked Wild (2×→10×) + Guaranteed Auto-Nudges!', desc: 'Unveils Silicon Overclock Free Spins! Reel 2 locks as a climbing Multiplier Wild (2×→3×→5×→8×→10×) with guaranteed Auto-Nudges on Reels 1 & 3!' },
    { tier: 3, roman: 'III', title: 'Vegas Penthouse Elevator',          short: '3-Floor Express vs. VIP Lift + 2×–5× Executive Ring', desc: 'Unveils the Vegas Penthouse Elevator! Ride 3 floors choosing Express or VIP Suite stops for Jackpots or Super Silicon Free Spins!' },
    { tier: 4, roman: 'IV',  title: 'Global IPO Bell & Quantum Spire',   short: '3-Round Valuation Auction, Grand IPO & The Quantum Spire Wonder!', desc: 'Completes the Modern Age! Unlocks the Global IPO Bell bonus and lets you construct THE QUANTUM SPIRE across all 9 Eras!' },
    { tier: 5, roman: 'V',   title: 'Singularity Mastery: Quantum Wilds',short: 'Golden 2× Stepper Wilds, QUANTUM SUPER Jackpot & Endless Trials', desc: 'Achieve technological singularity with Golden 2× Stepper Wilds and the QUANTUM SUPER Jackpot!' },
  ];

  const MODERN_UPGRADES = [
    { id: 'lever',        minPrestige: 0, cat: 'BASE',  name: 'Venture Capital Lever',        max: 45, baseCost: 220000,    growth: 2.54, effectText: (l) => `Stake ${Math.pow(1.26, l).toFixed(2)}× → ${Math.pow(1.26, l + 1).toFixed(2)}× (0-cost spins)` },
    { id: 'relicPolish',  minPrestige: 0, cat: 'MATH',  name: 'Firmware Line Tuning',         max: 40, baseCost: 360000,    growth: 2.68, effectText: (l) => `5-line & mixed pays ${Math.pow(1.15, l).toFixed(2)}× → ${Math.pow(1.15, l + 1).toFixed(2)}×` },
    { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Cloud Bot Auto-Spinner',       max: 5,  baseCost: 520000,    growth: 3.45, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? '1.00/s MAX' : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
    { id: 'hotStreak',    minPrestige: 0, cat: 'BASE',  name: 'Turbo Bus & Hot-Streak',       max: 8,  baseCost: 750000,    growth: 3.00, effectText: (l) => `5-Win Streak ${(1.65 + l * 0.16).toFixed(2)}× → ${(1.65 + (l + 1) * 0.16).toFixed(2)}×` },
    { id: 'reelMotor',    minPrestige: 0, cat: 'BASE',  name: 'Servo Stepper Drive',          max: 4,  baseCost: 980000,    growth: 3.55, effectText: (l) => `Reel pace ${MOTOR_STEPS[l].toFixed(2)}× → ${MOTOR_STEPS[Math.min(4, l + 1)].toFixed(2)}×` },
    { id: 'wildMult',     minPrestige: 0, cat: 'MATH',  name: 'Overclocked Stepper Wilds',    max: 4,  baseCost: 3000000,   growth: 7.50, effectText: (l) => `Stepper Wild floor +${l}× → +${l + 1}× (up to 10× Golden!)` },
    { id: 'addWilds',     minPrestige: 0, cat: 'MATH',  name: 'GPU Rack (+Craft Wild)',       max: 6,  baseCost: 4200000,   growth: 4.55, effectText: (l) => `+${l} → +${l + 1} crafted Stepper Wilds (Craft tab)` },
    { id: 'purgeLow',     minPrestige: 0, cat: 'MATH',  name: 'Upgrade Fiber (→ Quantum)',    max: 8,  baseCost: 5800000,   growth: 4.15, effectText: (l) => `${l * 3} → ${(l + 1) * 3} low Fiber Nodes upgraded on strips` },
    { id: 'addOrbs',      minPrestige: 1, cat: 'MATH',  name: 'Data Center (+Craft Orb)',     max: 6,  baseCost: 18000000,  growth: 5.05, effectText: (l) => `+${l} → +${l + 1} crafted Data Orbs (Craft tab)` },
    { id: 'vaultMastery', minPrestige: 1, cat: 'BONUS', name: 'Dual-Layer Vault Mastery',     max: 6,  baseCost: 26000000,  growth: 4.85, effectText: (l) => `${15 + Math.round(l * 2.8)}% Tech Special odds · ${(1 + l * 0.45).toFixed(2)}× Orb value` },
    { id: 'jackpotCrown', minPrestige: 1, cat: 'BONUS', name: 'Cold Storage Treasury',        max: 10, baseCost: 20000000,  growth: 4.05, effectText: (l) => `${Math.pow(1.22, l).toFixed(2)}× → ${Math.pow(1.22, l + 1).toFixed(2)}× All Orbs & Jackpots` },
    { id: 'autoClaim',    minPrestige: 1, cat: 'AUTO',  name: 'Auto-Claim Bounties',          max: 1,  baseCost: 32000000,  growth: 1,    effectText: (l) => l ? 'Unlocked — toggle on Bounty card!' : 'Unlocks automatic Bounty claiming for Modern Age' },
    { id: 'autoBuy',      minPrestige: 1, cat: 'AUTO',  name: 'Auto-Buy Upgrades',            max: 1,  baseCost: 85000000,  growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in Upgrades bar!' : 'Unlocks automatic cheapest-upgrade buying for Modern Age' },
    { id: 'addRelics',    minPrestige: 2, cat: 'MATH',  name: 'API Gateway (+Craft Scatter)', max: 6,  baseCost: 50000000,  growth: 5.15, effectText: (l) => `+${l} → +${l + 1} crafted Overclock/Elevator/IPO Scatters` },
    { id: 'vesselPop',    minPrestige: 2, cat: 'BONUS', name: 'Zero-Latency Pop Boost',       max: 8,  baseCost: 44000000,  growth: 4.45, effectText: (l) => `Random Pop ${(2.0 + l * 0.7).toFixed(1)}% → ${(2.0 + (l + 1) * 0.7).toFixed(1)}% per Scatter` },
    { id: 'vesselPower',  minPrestige: 2, cat: 'BONUS', name: 'Silicon Empire Mastery',       max: 6,  baseCost: 75000000,  growth: 4.85, effectText: (l) => `Overclock/Elevator/IPO pays ${(1 + l * 0.40).toFixed(2)}× · +${8 + l} base FS` },
    { id: 'fastBonus',    minPrestige: 2, cat: 'BONUS', name: 'Fast-Bonus Automator',         max: 1,  baseCost: 450000000, growth: 1,    effectText: (l) => l ? 'Unlocked — toggle in header!' : 'Optional instant bonus-resolve toggle' },
  ];

  const MODERN_BOUNTIES = [
    { id: 'mSpins12',   minP: 0, type: 'spins',         goal: 12, text: 'Spin the 3×3 Silicon Stepper reels 12 times',  multEv: 5 },
    { id: 'mNudge3',    minP: 0, type: 'nudgeWildHits', goal: 3,  text: 'Score 3 Auto-Nudge or Stepper Wild wins',      multEv: 7 },
    { id: 'mChip3',     minP: 0, type: 'topSymWays',    goal: 3,  text: 'Land 3 Quantum Chip line wins',                multEv: 6 },
    { id: 'mBigWin1',   minP: 0, type: 'bigWins',       goal: 1,  text: 'Land a Big Win (5%+ of Prestige Goal)',        multEv: 7 },
    { id: 'mVault1',    minP: 1, type: 'vaults',        goal: 1,  text: 'Complete a Dual-Layer Data Vault',             multEv: 7 },
    { id: 'mOrbs10',    minP: 1, type: 'orbsLanded',    goal: 10, text: 'Land 10 Data Orbs on the 3×3 reels',           multEv: 6 },
    { id: 'mFs1',       minP: 2, type: 'freeSpins',     goal: 1,  text: 'Trigger Silicon Overclock Free Spins',         multEv: 7 },
    { id: 'mElev1',     minP: 3, type: 'elevators',     goal: 1,  text: 'Ride the Vegas Penthouse Elevator',            multEv: 8 },
  ];

  // Classic 3-reel strips (56 stops per drum) tuned for punchy 5-line hits, Auto-Nudges & 3+ Data Orb Vaults!
  function generateModernBaseStrips() {
    const weights = [
      ['QUANTUM', 3], ['SUPERCAR', 5], ['VR_HEAD', 6], ['PHONE', 7],
      ['DRONE', 8], ['DISH', 8], ['FIBER', 9],
    ];
    const strips = [];
    for (let r = 0; r < 3; r++) {
      const arr = [];
      let seed = 19973 + r * 313;
      const next = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed; };
      for (const [sym, cnt] of weights) for (let i = 0; i < cnt; i++) arr.push(sym);
      for (let i = arr.length - 1; i > 0; i--) {
        const j = next() % (i + 1);
        const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      }
      // Stepper Wilds on all 3 drums for multiplicative 2×/3×/5× classic line action!
      arr.splice(9, 0, 'W_M');
      arr.splice(31, 0, 'W_M');
      if (r === 1) arr.splice(22, 0, 'W_M');
      // Data Orbs (4 per drum; 3+ triggers Dual-Layer 3×3 Vault)
      arr.splice(4, 0, 'DATA_ORB');
      arr.splice(18, 0, 'DATA_ORB');
      arr.splice(33, 0, 'DATA_ORB');
      arr.splice(47, 0, 'DATA_ORB');
      // Scatters (2 per drum each; 3 triggers or Random Pop)
      arr.splice(11, 0, 'NEON_FS');
      arr.splice(38, 0, 'NEON_FS');
      arr.splice(23, 0, 'ELEV_SC');
      arr.splice(50, 0, 'ELEV_SC');
      arr.splice(15, 0, 'IPO_SC');
      arr.splice(42, 0, 'IPO_SC');
      strips.push(arr);
    }
    return strips;
  }
  const ORIG_MODERN_STRIPS = generateModernBaseStrips();

  /* =========================================================================
     ERA THRESHOLDS & MILESTONES
     ========================================================================= */
  function getEraPrestigeThreshold(eraId, asc) {
    if (eraId === 'egypt') return M.getPrestigeThreshold(asc);
    if (eraId === 'greece') {
      if (asc === 0) return 1500;
      if (asc === 1) return 400000;
      if (asc === 2) return 400000000000;
      if (asc === 3) return 15000000000000;
      return Math.round(300000000000000 * Math.pow(16, asc - 4));
    }
    if (eraId === 'rome') {
      if (asc === 0) return 7500;
      if (asc === 1) return 10000000;
      if (asc === 2) return 1500000000000;
      if (asc === 3) return 100000000000000;
      return Math.round(750000000000000 * Math.pow(16, asc - 4));
    }
    if (eraId === 'norse') {
      if (asc === 0) return 30000;
      if (asc === 1) return 12000000;
      if (asc === 2) return 3000000000000;
      if (asc === 3) return 200000000000000;
      return Math.round(2000000000000000 * Math.pow(16, asc - 4));
    }
    if (eraId === 'camelot') {
      if (asc === 0) return 5500;
      if (asc === 1) return 550000;
      if (asc === 2) return 40000000000;
      if (asc === 3) return 15000000000000;
      return Math.round(300000000000000 * Math.pow(18, asc - 4));
    }
    if (eraId === 'industrial') {
      if (asc === 0) return 400000;
      if (asc === 1) return 400000000;
      if (asc === 2) return 20000000000000;
      if (asc === 3) return 1200000000000000;
      return Math.round(15000000000000000 * Math.pow(18, asc - 4));
    }
    if (eraId === 'wwii') {
      if (asc === 0) return 300000;
      if (asc === 1) return 120000000;
      if (asc === 2) return 40000000000000;
      if (asc === 3) return 3000000000000000;
      return Math.round(55000000000000000 * Math.pow(20, asc - 4));
    }
    if (eraId === 'modern') {
      if (asc === 0) return 12000000;
      if (asc === 1) return 110000000000;
      if (asc === 2) return 7500000000000000;
      if (asc === 3) return 220000000000000000;
      return Math.round(4800000000000000000 * Math.pow(20, asc - 4));
    }
    if (asc === 0) return 4000000;
    if (asc === 1) return 30000000000;
    if (asc === 2) return 2000000000000000;
    if (asc === 3) return 55000000000000000;
    return Math.round(1200000000000000000 * Math.pow(20, asc - 4));
  }

  function getEraPrestigeMilestone(eraId, asc, runFeats) {
    if (eraId === 'egypt') return M.getPrestigeMilestone(asc, runFeats);
    const f = runFeats || {};
    if (eraId === 'greece') {
      if (asc === 0) return { label: 'Hit a 3+ Cascade Chain 3× this run', cur: f.cascades3 || 0, req: 3 };
      if (asc === 1) return { label: 'Complete 3 Poseidon Collectors this run', cur: f.vaults || 0, req: 3 };
      if (asc === 2) return { label: 'Trigger 3 Olympus Free Spins this run', cur: f.freeSpins || 0, req: 3 };
      if (asc === 3) return { label: 'Spin 3 Oracle Wheels of Fate this run', cur: f.wheels || 0, req: 3 };
      if (asc === 4) return { label: 'Complete 2 Labyrinths of Crete this run', cur: f.labyrinths || 0, req: 2 };
      const reqV = 2 + Math.min(6, asc - 4);
      return { label: `Olympian Mastery: Complete ${reqV} Poseidon Collectors`, cur: f.vaults || 0, req: reqV };
    }
    if (eraId === 'rome') {
      if (asc === 0) return { label: 'Win 3 Gladiator Duels (5×+ Wild) this run', cur: f.duels5x || 0, req: 3 };
      if (asc === 1) return { label: 'Complete 3 Caesar’s Triumphs this run', cur: f.vaults || 0, req: 3 };
      if (asc === 2) return { label: 'Trigger 3 Colosseum Battles this run', cur: f.freeSpins || 0, req: 3 };
      if (asc === 3) return { label: 'Complete 3 Chariot Races this run', cur: f.races || 0, req: 3 };
      if (asc === 4) return { label: 'Trigger 4 Colosseum Battles this run', cur: f.freeSpins || 0, req: 4 };
      const reqV = 2 + Math.min(6, asc - 4);
      return { label: `Imperial Mastery: Complete ${reqV} Caesar’s Triumphs`, cur: f.vaults || 0, req: reqV };
    }
    if (eraId === 'camelot') {
      if (asc === 0) return { label: 'Reveal 4 Knight Mystery Shield wins this run', cur: f.mysteryHits || 0, req: 4 };
      if (asc === 1) return { label: 'Complete 3 Dragon’s Hoards this run', cur: f.vaults || 0, req: 3 };
      if (asc === 2) return { label: 'Trigger 3 Siege of Camelot FS this run', cur: f.freeSpins || 0, req: 3 };
      if (asc === 3) return { label: 'Complete 3 Royal Jousting Tournaments', cur: f.jousts || 0, req: 3 };
      if (asc === 4) return { label: 'Defeat 2 Dragon’s Lair Boss Chests this run', cur: f.lairs || 0, req: 2 };
      const reqV = 3 + Math.min(6, asc - 4);
      return { label: `Chivalry Mastery: Complete ${reqV} Dragon’s Hoards`, cur: f.vaults || 0, req: reqV };
    }
    if (eraId === 'industrial') {
      if (asc === 0) return { label: 'Land 4 winning Brass Gear Multiplier tumbles', cur: f.gearWins || 0, req: 4 };
      if (asc === 1) return { label: 'Complete 3 Iron Foundry Hold & Spins this run', cur: f.vaults || 0, req: 3 };
      if (asc === 2) return { label: 'Trigger 3 Grand Steamworks Free Spins this run', cur: f.freeSpins || 0, req: 3 };
      if (asc === 3) return { label: 'Complete 3 Transcontinental Rail Races', cur: f.railRaces || 0, req: 3 };
      if (asc === 4) return { label: 'Crack 2 Tycoon Vault Heists this run', cur: f.vaultHeists || 0, req: 2 };
      const reqV = 3 + Math.min(6, asc - 4);
      return { label: `Ironworks Mastery: Complete ${reqV} Iron Foundries`, cur: f.vaults || 0, req: reqV };
    }
    if (eraId === 'wwii') {
      if (asc === 0) return { label: 'Score 4 Radar Lock-On multiplied wins this run', cur: f.radarHits || 0, req: 4 };
      if (asc === 1) return { label: 'Complete 3 Battleship Strike Hold & Spins', cur: f.vaults || 0, req: 3 };
      if (asc === 2) return { label: 'Trigger 3 Airborne Assault Free Spins this run', cur: f.freeSpins || 0, req: 3 };
      if (asc === 3) return { label: 'Complete 3 Atlantic Convoy Escorts this run', cur: f.convoys || 0, req: 3 };
      if (asc === 4) return { label: 'Decrypt 2 Enigma Codebreakers this run', cur: f.enigmas || 0, req: 2 };
      const reqV = 3 + Math.min(6, asc - 4);
      return { label: `Supreme Mastery: Complete ${reqV} Battleship Strikes`, cur: f.vaults || 0, req: reqV };
    }
    if (eraId === 'apollo') {
      if (asc === 0) return { label: 'Score 4 Split-Booster or Laser Wild wins this run', cur: f.splitHits || 0, req: 4 };
      if (asc === 1) return { label: 'Complete 3 Lunar Landing Hold & Spins', cur: f.vaults || 0, req: 3 };
      if (asc === 2) return { label: 'Trigger 3 Apollo Orbital Free Spins this run', cur: f.freeSpins || 0, req: 3 };
      if (asc === 3) return { label: 'Complete 3 3-Stage Rocket Ascents this run', cur: f.ascents || 0, req: 3 };
      if (asc === 4) return { label: 'Land 2 Eagle Lunar Descents this run', cur: f.descents || 0, req: 2 };
      const reqV = 3 + Math.min(6, asc - 4);
      return { label: `Apollo Mastery: Complete ${reqV} Lunar Landings`, cur: f.vaults || 0, req: reqV };
    }
    if (eraId === 'modern') {
      if (asc === 0) return { label: 'Score 4 Auto-Nudge or Stepper Wild wins this run', cur: f.nudgeWildHits || 0, req: 4 };
      if (asc === 1) return { label: 'Complete 3 Dual-Layer Data Vaults this run', cur: f.vaults || 0, req: 3 };
      if (asc === 2) return { label: 'Trigger 3 Silicon Overclock Free Spins this run', cur: f.freeSpins || 0, req: 3 };
      if (asc === 3) return { label: 'Ride 3 Vegas Penthouse Elevators this run', cur: f.elevators || 0, req: 3 };
      if (asc === 4) return { label: 'Ring 2 Global IPO Opening Bells this run', cur: f.ipos || 0, req: 2 };
      const reqV = 3 + Math.min(6, asc - 4);
      return { label: `Singularity Mastery: Complete ${reqV} Data Vaults`, cur: f.vaults || 0, req: reqV };
    }
    // Norse Valhalla
    if (asc === 0) return { label: 'Hit 3 Large Clusters (8+ symbols) this run', cur: f.clusters8 || 0, req: 3 };
    if (asc === 1) return { label: 'Complete 3 Valhalla Hoards this run', cur: f.vaults || 0, req: 3 };
    if (asc === 2) return { label: 'Trigger 3 Ragnarok Free Spins this run', cur: f.freeSpins || 0, req: 3 };
    if (asc === 3) return { label: 'Spin 3 Yggdrasil Nine-Realms Wheels', cur: f.wheels || 0, req: 3 };
    if (asc === 4) return { label: 'Trigger 4 Ragnarok Free Spins this run', cur: f.freeSpins || 0, req: 4 };
    const reqV = 2 + Math.min(6, asc - 4);
    return { label: `Asgardian Mastery: Complete ${reqV} Valhalla Hoards`, cur: f.vaults || 0, req: reqV };
  }

  /* =========================================================================
     ERA HELPERS & VOLATILITY STRIP BUILDERS (GREECE & ROME)
     ========================================================================= */
  const ERA_PARITY_SCALES = {
    egypt:      { hsScale: 0.42, p3Scale: 4.2,  p4Scale: 8.4,   baseScale: 1.00 },
    greece:     { hsScale: 0.31, p3Scale: 4.8,  p4Scale: 17.5,  baseScale: 0.55 },
    rome:       { hsScale: 1.95, p3Scale: 13.0, p4Scale: 8.4,   baseScale: 2.20 },
    norse:      { hsScale: 0.20, p3Scale: 7.4,  p4Scale: 8.4,   baseScale: 3.40 },
    camelot:    { hsScale: 0.36, p3Scale: 1.9,  p4Scale: 5.0,   baseScale: 0.55 },
    industrial: { hsScale: 0.46, p3Scale: 13.5, p4Scale: 50.0,  baseScale: 5.20 },
    wwii:       { hsScale: 0.82, p3Scale: 20.0, p4Scale: 69.0,  baseScale: 2.20 },
    apollo:     { hsScale: 1.75, p3Scale: 55.0, p4Scale: 215.0, baseScale: 4.00 },
    modern:     { hsScale: 2.60, p3Scale: 6.2,  p4Scale: 23.0,  baseScale: 0.56 },
  };
  function getHoldOrbScale(eraId) {
    return (ERA_PARITY_SCALES[eraId] && ERA_PARITY_SCALES[eraId].hsScale) || 1.0;
  }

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
    const payShare = Math.pow(Math.max(1, payMult), 0.82);
    const crownMult = Math.pow(1.35, ast.aCrown || 0);
    const relicBonusMult = (rel.rSunDial ? 1.20 : 1.0) * pb.bonusMult;
    const extremeBonusMult = 1.0;
    const parity = ERA_PARITY_SCALES[eraId] || ERA_PARITY_SCALES.egypt;

    const baseTier = asc === 0 ? 1.0 : asc === 1 ? 2.8 : asc === 2 ? 9.5 : asc === 3 ? 22.0 : 42.0 * Math.pow(1.35, Math.max(0, asc - 4));
    const baseEraMult = volatility === 'extreme' ? 0 : baseTier * (parity.baseScale || 1.0) * (volatility === 'medium' ? 1.45 : 1.05);

    const jackpotMult = Math.pow(1.22, upg.jackpotCrown || 0) * crownMult * relicBonusMult * extremeBonusMult * pb.jpSeedMult * payShare;
    const vaultOrbMult = 1 + (upg.vaultMastery || 0) * 0.45;
    const orbCrownMult = jackpotMult * vaultOrbMult;
    const hsScale = parity.hsScale;
    const p3Scale = parity.p3Scale;
    const p4Scale = parity.p4Scale;

    const volPopScale = volatility === 'extreme' ? 1.02 : volatility === 'high' ? 1.06 : 1.0;
    const basePopPermille = Math.round((20 + (upg.vesselPop || 0) * 7) * volPopScale * pb.popScale);
    const holdHitPermille = Math.round((40 + (upg.vaultMastery || 0) * 5.0 + pb.holdLockBonusPermille) * (volatility === 'extreme' ? 1.03 : 1.0));
    const holdStartLives = ((upg.vaultMastery || 0) >= 4 ? 4 : 3) + pb.extraHoldLives;
    const bonusPayMult = (1 + (upg.vesselPower || 0) * 0.40) * relicBonusMult * extremeBonusMult;
    const baseFsSpins = 8 + (upg.vesselPower || 0) + pb.extraFsSpins;
    const cascadeVolScale = eraId === 'greece'
      ? (volatility === 'high' ? 1.65 : volatility === 'medium' ? 1.20 : 1.0)
      : (volatility === 'medium' ? 1.15 : 1.0);
    const cascadeStep = (1.0 + (upg.hotStreak || 0) * 0.35) * cascadeVolScale * pb.streakCascadeScale;
    const runeVolScale = eraId === 'norse'
      ? (volatility === 'high' ? 1.50 : volatility === 'medium' ? 1.15 : 1.0)
      : (volatility === 'medium' ? 1.12 : 1.0);
    const runeSpotScale = (1.0 + (upg.hotStreak || 0) * 0.22) * runeVolScale * pb.streakCascadeScale;
    const maxRuneSpot = hasP4 ? 64 : 32;
    const duelVolAdd = ((eraId === 'rome' || eraId === 'camelot') && volatility === 'high') ? 2 : 0;
    const duelBonusAdd = (upg.wildMult || 0) + Math.floor((upg.hotStreak || 0) / 2) + Math.round(pb.wildAdd * 2) + duelVolAdd;
    const gearVolMult = (eraId === 'industrial' && volatility === 'high') ? 1.90 : 1.0;

    const lowKindBoost = volatility === 'medium' ? (eraId === 'industrial' ? 1.18 : 1.15) : 1.0;
    const fourKindBoost = volatility === 'high' ? 1.45 : (volatility === 'medium' ? 1.15 : 1.0);
    const fiveKindBoost = volatility === 'high' ? (eraId === 'norse' ? 1.50 : 1.45) : 1.0;

    return {
      eraId, asc, volatility, hasP1, hasP2, hasP3, hasP4, hasMastery, pb,
      wildMult, payMult, payShare, baseEraMult, jackpotMult, orbCrownMult, vaultOrbMult, bonusPayMult, extremeBonusMult, hsScale, p3Scale, p4Scale,
      basePopPermille, holdHitPermille, holdStartLives, baseFsSpins, cascadeStep, runeSpotScale, maxRuneSpot, duelBonusAdd, gearVolMult,
      lowKindBoost, fourKindBoost, fiveKindBoost, upg, ast, rel,
    };
  }

  function buildEraStrips(eraId, eraState, meta = null) {
    const h = getEraHelpers(eraId, eraState, meta);
    const isGreece = eraId === 'greece';
    const isNorse = eraId === 'norse';
    const isCamelot = eraId === 'camelot';
    const isIndustrial = eraId === 'industrial';
    const isWwii = eraId === 'wwii';
    const isApollo = eraId === 'apollo';
    const isModern = eraId === 'modern';
    const orig = isGreece ? ORIG_GREECE_STRIPS : isNorse ? ORIG_NORSE_STRIPS : isCamelot ? ORIG_CAMELOT_STRIPS : isIndustrial ? ORIG_IND_STRIPS : isWwii ? ORIG_WWII_STRIPS : isApollo ? ORIG_APOLLO_STRIPS : isModern ? ORIG_MODERN_STRIPS : ORIG_ROME_STRIPS;
    const cols = isModern ? 3 : (isGreece || isNorse || isIndustrial) ? 6 : 5;
    const orbSym = isGreece ? 'PEARL' : isNorse ? 'BIFROST' : isCamelot ? 'SOVEREIGN' : isIndustrial ? 'BULLION' : isWwii ? 'BOND' : isApollo ? 'LUNAR_POD' : isModern ? 'DATA_ORB' : 'DENARIUS';
    const wildSym = isGreece ? 'W_G' : isNorse ? 'W_N' : isCamelot ? 'W_C' : isIndustrial ? 'W_I' : isWwii ? 'W_W' : isApollo ? 'W_A' : isModern ? 'W_M' : 'W_R';
    const gWildSym = isGreece ? 'GW_G' : isNorse ? 'GW_N' : isCamelot ? 'GW_C' : isIndustrial ? 'GW_I' : isWwii ? 'GW_W' : isApollo ? 'GW_A' : isModern ? 'GW_M' : 'GW_R';
    const low1 = isGreece ? 'OMEGA' : isNorse ? 'RUNE' : isCamelot ? 'ROSE' : isIndustrial ? 'WRENCH' : isWwii ? 'DOG_TAGS' : isApollo ? 'PATCH' : isModern ? 'FIBER' : 'COIN_LOW';
    const low2 = isGreece ? 'LAUREL' : isNorse ? 'AXE' : isCamelot ? 'CROWN' : isIndustrial ? 'LAMP' : isWwii ? 'RADIO' : isApollo ? 'HELMET' : isModern ? 'DISH' : 'SWORD';
    const top1 = isGreece ? 'ZEUS' : isNorse ? 'ODIN' : isCamelot ? 'ARTHUR' : isIndustrial ? 'LOCO' : isWwii ? 'SPITFIRE' : isApollo ? 'SATURN' : isModern ? 'QUANTUM' : 'CAESAR';
    const top2 = isGreece ? 'ATHENA' : isNorse ? 'THOR' : isCamelot ? 'DRAGON' : isIndustrial ? 'FACTORY' : isWwii ? 'BATTLESHIP' : isApollo ? 'LANDER' : isModern ? 'SUPERCAR' : 'GLAD';
    const sc1 = isGreece ? 'BOLT' : isNorse ? 'RAGNAROK' : isCamelot ? 'SIEGE' : isIndustrial ? 'BOILER' : isWwii ? 'BLITZ_FS' : isApollo ? 'ORBIT_FS' : isModern ? 'NEON_FS' : 'ARENA';
    const sc2 = isGreece ? 'ORACLE' : isNorse ? 'YGGDRASIL' : isCamelot ? 'JOUST' : isIndustrial ? 'RAIL' : isWwii ? 'CONVOY' : isApollo ? 'ROCKET_STG' : isModern ? 'ELEV_SC' : 'RACE';
    const sc3 = isGreece ? 'LABYRINTH' : isNorse ? null : isCamelot ? 'LAIR' : isIndustrial ? 'SAFE' : isWwii ? 'CIPHER' : isApollo ? 'EAGLE_PAD' : isModern ? 'IPO_SC' : 'TRIUMPH';
    const regPool = isGreece ? GREECE_REG : isNorse ? NORSE_REG : isCamelot ? CAMELOT_REG : isIndustrial ? IND_REG : isWwii ? WWII_REG : isApollo ? APOLLO_REG : isModern ? MODERN_REG : ROME_REG;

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
    const wildReels = isModern ? [0, 1, 2] : (isGreece || isNorse || isIndustrial) ? [1, 2, 3, 4] : [1, 2, 3];
    const wildTargets = (craft.wilds || []).slice(0, h.upg.addWilds || 0);
    for (let i = 0; i < wildExtra; i++) wildTargets.push(wildReels[i % wildReels.length]);
    if (h.volatility === 'high') { wildTargets.push(isModern ? 1 : 2); }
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
      if (h.volatility === 'high') orbTargets.push(isModern ? 1 : 2);
      else if (h.volatility === 'extreme') { orbTargets.push(isModern ? 0 : 1, isModern ? 2 : 3); }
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
      if (h.volatility === 'extreme') { relTargets.push(isModern ? 0 : 1, isModern ? 2 : 3); }
      relTargets.forEach((reelIdx, i) => {
        const r = Math.max(0, Math.min(cols - 1, reelIdx));
        const sym = scPool[i % scPool.length];
        const pos = (i * 19 + 14) % base[r].length;
        base[r].splice(pos, 0, sym);
        fs[r].splice(pos % fs[r].length, 0, sym);
      });
    }

    // 5. Volatility Base-Strip Transformation + Era-Specific High-Vol Injections
    const isSc = isGreece ? isGreeceScatter : isNorse ? isNorseScatter : isCamelot ? isCamelotScatter : isIndustrial ? isIndustrialScatter : isWwii ? isWwiiScatter : isApollo ? isApolloScatter : isModern ? isModernScatter : isRomeScatter;
    if (h.volatility === 'high') {
      if (isModern) {
        // Overclocked Wilds: +1 extra Stepper Wild on each outer drum too!
        base[0].splice(18, 0, 'W_M');
        base[2].splice(28, 0, 'W_M');
        fs[0].splice(18, 0, 'W_M');
        fs[2].splice(28, 0, 'W_M');
      } else if (isCamelot) {
        // Excalibur Charge: +2 extra Mystery Shields across the strips
        base[1].splice(20, 0, 'MYSTERY');
        base[3].splice(32, 0, 'MYSTERY');
        fs[1].splice(20, 0, 'MYSTERY');
        fs[3].splice(32, 0, 'MYSTERY');
      } else if (isIndustrial) {
        // Overpressure Boiler: +1 extra Brass Gear Multiplier on every reel!
        for (let r = 0; r < cols; r++) {
          base[r].splice(22, 0, 'GEAR_MULT');
          fs[r].splice(22, 0, 'GEAR_MULT');
        }
      } else if (isApollo) {
        // Overthrust: +2 extra Split-Boosters on strips (reels 1 & 3)!
        base[1].splice(19, 0, 'SPLIT_BOOST');
        base[3].splice(31, 0, 'SPLIT_BOOST');
        fs[1].splice(19, 0, 'SPLIT_BOOST');
        fs[3].splice(31, 0, 'SPLIT_BOOST');
      }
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
    if (eraId === 'egypt') return M.drawOrbPrize(masteryActive);
    if (eraId === 'greece') {
      if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 9000, tier: 'SUPER' };
      return GREECE_PEARL_LUT[csprngInt(GREECE_PEARL_LUT.length)];
    }
    if (eraId === 'norse') {
      if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 12000, tier: 'SUPER' };
      return NORSE_ORB_LUT[csprngInt(NORSE_ORB_LUT.length)];
    }
    if (eraId === 'camelot') {
      if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 11000, tier: 'SUPER' };
      return CAMELOT_SOV_LUT[csprngInt(CAMELOT_SOV_LUT.length)];
    }
    if (eraId === 'industrial') {
      if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 13500, tier: 'SUPER' };
      return IND_BULLION_LUT[csprngInt(IND_BULLION_LUT.length)];
    }
    if (eraId === 'wwii') {
      if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 15000, tier: 'SUPER' };
      return WWII_BOND_LUT[csprngInt(WWII_BOND_LUT.length)];
    }
    if (eraId === 'apollo') {
      if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 18000, tier: 'SUPER' };
      return APOLLO_POD_LUT[csprngInt(APOLLO_POD_LUT.length)];
    }
    if (eraId === 'modern') {
      if (masteryActive && csprngInt(1000) < 2) return { label: 'SUPER', mult: 22000, tier: 'SUPER' };
      return MODERN_ORB_LUT[csprngInt(MODERN_ORB_LUT.length)];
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
     CAMELOT 5×4 EXPANDING EXCALIBUR WILDS + MYSTERY SHIELDS EVALUATOR
     ========================================================================= */
  function rollCamelotMysterySymbol() {
    const r = csprngInt(100);
    if (r < 6) return 'W_C';
    if (r < 24) return 'ARTHUR';
    if (r < 42) return 'DRAGON';
    if (r < 58) return 'MERLIN';
    if (r < 74) return 'KNIGHT';
    if (r < 88) return 'GRAIL';
    return 'CASTLE';
  }

  function rollExcaliburReelMult(isGolden, bonusAdd = 0) {
    const r = csprngInt(100);
    let m = r < 52 ? 2 : r < 82 ? 3 : r < 95 ? 4 : 5;
    m += Math.min(4, bonusAdd);
    if (isGolden) m *= 2;
    return Math.min(12, m);
  }

  function evaluateCamelotGrid(rawGrid, h, globalMult = 1, stake = 1, opts = {}) {
    const { stickyFrames = null, fsExpandBonus = 0 } = opts;
    const grid = rawGrid.map((col) => [...col]);

    // 1. Natural Excalibur Wilds on Reels 2–4 expand full-reel!
    const expandedReels = {};
    for (let c = 1; c <= 3; c++) {
      let hasW = false, isGold = false, originRow = 1;
      for (let r = 0; r < 4; r++) {
        if (grid[c][r] === 'W_C') { if (!hasW) originRow = r; hasW = true; }
        else if (grid[c][r] === 'GW_C') { if (!hasW) originRow = r; hasW = true; isGold = true; }
      }
      if (hasW) {
        const mult = rollExcaliburReelMult(isGold, h.duelBonusAdd + fsExpandBonus);
        expandedReels[c] = { mult, isGolden: isGold, originRow };
        for (let r = 0; r < 4; r++) {
          if (!isCamelotScatter(grid[c][r]) && grid[c][r] !== 'SOVEREIGN') {
            grid[c][r] = isGold ? 'GW_C' : 'W_C';
          }
        }
      }
    }

    // 2. Knight Mystery Shields + Sticky Siege Frames flip together into the SAME symbol (or single-cell Wilds)
    const mysteryCoords = [];
    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 4; r++) {
        const key = `${c},${r}`;
        if (!expandedReels[c] && (rawGrid[c][r] === 'MYSTERY' || (stickyFrames && stickyFrames.has(key)))) {
          mysteryCoords.push({ col: c, row: r });
        }
      }
    }
    const mysteryRevealSym = mysteryCoords.length ? rollCamelotMysterySymbol() : null;
    if (mysteryRevealSym) {
      for (const pt of mysteryCoords) {
        if (!isCamelotScatter(grid[pt.col][pt.row]) && grid[pt.col][pt.row] !== 'SOVEREIGN') {
          grid[pt.col][pt.row] = mysteryRevealSym;
        }
      }
    }

    const wins = [];
    let waysTotal = 0;
    const winCellMask = Array.from({ length: 5 }, () => [false, false, false, false]);

    for (const sym of CAMELOT_REG) {
      let count = 0;
      let effWays = 1;
      let expandAddSum = 0;
      const matched = [];
      for (let c = 0; c < 5; c++) {
        let mSym = 0, mW = 0;
        const rowsHit = [];
        for (let r = 0; r < 4; r++) {
          const s = grid[c][r];
          if (s === sym) { mSym++; rowsHit.push(r); }
          else if (isCamelotWild(s)) { mW++; rowsHit.push(r); }
        }
        if (mSym + mW === 0) break;
        count++;
        // An expanded Excalibur reel counts as 2 Wild ways + adds its Excalibur Multiplier cleanly (no exponential explosion)
        if (expandedReels[c] && mW > 0) {
          effWays *= 2;
          expandAddSum += (expandedReels[c].mult - 1);
        } else {
          effWays *= (mSym + mW);
        }
        matched.push(rowsHit);
      }
      const pays = CAMELOT_PAYTABLE[sym];
      if (count >= 3 && pays && pays[count]) {
        let boost = 1;
        if (count === 3) boost = h.lowKindBoost;
        else if (count === 4) boost = h.fourKindBoost;
        else if (count >= 5) boost = h.fiveKindBoost;
        const expandMultTotal = expandAddSum > 0 ? (1 + expandAddSum * 0.55) : 1;
        const payout = (pays[count] / BASE_COST) * effWays * expandMultTotal * globalMult * h.payMult * boost * stake;
        waysTotal += payout;
        wins.push({ sym, count, effWays, duelMultTotal: expandMultTotal, payout });
        for (let c = 0; c < count; c++) for (const r of matched[c]) winCellMask[c][r] = true;
      }
    }

    const sovereignCoords = [], siegeCoords = [], joustCoords = [], lairCoords = [];
    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 4; r++) {
        const s = rawGrid[c][r];
        if (s === 'SOVEREIGN') sovereignCoords.push({ col: c, row: r });
        else if (s === 'SIEGE') siegeCoords.push({ col: c, row: r });
        else if (s === 'JOUST') joustCoords.push({ col: c, row: r });
        else if (s === 'LAIR') lairCoords.push({ col: c, row: r });
      }
    }

    return {
      resolvedGrid: grid, wins, waysTotal, totalWin: waysTotal, winCellMask,
      mysteryCoords, mysteryRevealSym, expandedReels,
      sovereignCoords, siegeCoords, joustCoords, lairCoords,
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
      val = (seed + (progMults ? (progMults[tier] || 0) : 0)) * (h.jackpotMult || 1) * hsScale * stake;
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

  function simEraHoldFast(eraId, cols, rows, jp, initCount, h, stake = 1, progMults = null) {
    const totalCells = cols * rows;
    const locked = {};
    const hitTiers = new Set();
    const hsScale = getHoldOrbScale(eraId);
    const superSeedBoost = (h.rel && h.rel.rSuperKey) ? 1.5 : 1.0;
    const valOf = (p) => p.tier
      ? (jp[p.tier].seed * (p.tier === 'GRAND' || p.tier === 'SUPER' ? superSeedBoost : 1.0) + (progMults ? (progMults[p.tier] || 0) : 0)) * h.jackpotMult * hsScale * stake
      : p.mult * h.orbCrownMult * hsScale * stake;

    const coords = [];
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) coords.push([c, r]);
    const initCoords = _pickRandomKeys(coords.map(([c, r]) => `${c},${r}`), Math.min(totalCells - 1, Math.max(6, initCount)));
    for (const k of initCoords) {
      const p = drawEraOrbPrize(eraId, h.hasMastery);
      if (p.tier) hitTiers.add(p.tier);
      locked[k] = { val: valOf(p), tier: p.tier || null };
    }

    const livesState = { maxLives: h.holdStartLives };
    let lives = livesState.maxLives;
    const specialPermille = Math.min(340, 150 + (h.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
    let guard = 0;

    while (lives > 0 && Object.keys(locked).length < totalCells && guard < 120) {
      guard++;
      let got = 0;
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const k = `${c},${r}`;
          if (locked[k]) continue;
          if (csprngInt(1000) < h.holdHitPermille) {
            got++;
            if (csprngInt(1000) < specialPermille) {
              const sp = drawEraHoldSpecial(eraId, livesState.maxLives < 5);
              const res = resolveEraHoldSpecial(eraId, sp, c, r, cols, rows, locked, stake, h, livesState, jp, progMults);
              if (res.mysteryTier) hitTiers.add(res.mysteryTier);
              locked[k] = res.item;
            } else {
              const p = drawEraOrbPrize(eraId, h.hasMastery);
              if (p.tier) hitTiers.add(p.tier);
              locked[k] = { val: valOf(p), tier: p.tier || null };
            }
          }
        }
      }
      if (got > 0) lives = livesState.maxLives;
      else lives--;
    }

    let total = 0;
    for (const v of Object.values(locked)) total += (v.val || 0);
    const lockedCount = Object.keys(locked).length;
    const hitGrand = lockedCount >= totalCells;
    if (hitGrand) {
      total = total * 1.5 + (jp.GRAND.seed * superSeedBoost + (progMults ? (progMults.GRAND || 0) : 0)) * h.jackpotMult * hsScale * stake;
      hitTiers.add('GRAND');
    } else if (lockedCount >= Math.ceil(totalCells * 0.75)) {
      total *= 1.35;
    }
    return { total, lockedCount, hitGrand, isGrand: hitGrand, hitTiers };
  }

  /* =========================================================================
     GREECE & ROME BONUS SIMULATORS + LIVE CSPRNG MATH ESTIMATOR
     ========================================================================= */
  function simPoseidonCollectorFast(initCount, h, stake = 1, progMults = null) {
    return simEraHoldFast('greece', 6, 4, GREECE_JACKPOTS, initCount, h, stake, progMults);
  }

  function simOlympusFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0, bonusStartMult = 1) {
    let spinsLeft = h.baseFsSpins + bonusSpins;
    let persistMult = Math.max(h.volatility === 'extreme' ? 3 : 1, bonusStartMult);
    let total = 0, guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      const stops = stripsFs.map((st) => csprngInt(st.length));
      const res = resolveGreeceCascades(stripsFs, stops, h, persistMult, stake * h.bonusPayMult * 1.25, true);
      total += res.totalWin;
      persistMult = res.endMult;
      if (res.boltCoords.length >= 3) spinsLeft += 4;
      if (h.hasP1 && res.pearlCoords.length >= 6) {
        total += simPoseidonCollectorFast(res.pearlCoords.length, h, stake, progMults).total;
      }
    }
    return { total, finalMult: persistMult, spinsPlayed: guard };
  }

  function rollBonusRingMult() {
    const r = csprngInt(100);
    if (r < 45) return 2;
    if (r < 77) return 3;
    if (r < 93) return 4;
    return 5;
  }

  function simOracleWheelFast(stripsFs, h, stake = 1, progMults = null) {
    const jp = GREECE_JACKPOTS;
    const ringMult = rollBonusRingMult();
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    const jpScale = h.jackpotMult * (h.p3Scale || 1) * 0.55;
    const roll = csprngInt(100);
    if (roll < 16) return { total: 42 * h.bonusPayMult * ps * ringMult * stake, label: `42× DRACHMAS (${ringMult}× RING)`, ringMult };
    if (roll < 34) return { total: (jp.MINI.seed + (progMults?.MINI || 0)) * jpScale * ringMult * stake, label: `MINI JACKPOT (${ringMult}×)`, tier: 'MINI', ringMult };
    if (roll < 50) return { total: 85 * h.bonusPayMult * ps * ringMult * stake, label: `85× DRACHMAS (${ringMult}× RING)`, ringMult };
    if (roll < 68) return { total: (jp.MINOR.seed + (progMults?.MINOR || 0)) * jpScale * ringMult * stake, label: `MINOR JACKPOT (${ringMult}×)`, tier: 'MINOR', ringMult };
    if (roll < 86) {
      const fs = simOlympusFsFast(stripsFs, h, stake, progMults, 2, 2 + ringMult);
      return { total: fs.total, label: `SUPER OLYMPUS FS (${2 + ringMult}× START)`, ringMult };
    }
    return { total: (jp.MAJOR.seed + (progMults?.MAJOR || 0)) * jpScale * ringMult * stake, label: `MAJOR JACKPOT (${ringMult}×)`, tier: 'MAJOR', ringMult };
  }

  function simLabyrinthFast(h, stake = 1, progMults = null) {
    const jp = GREECE_JACKPOTS;
    const steps = [24, 48, 86, 150, 280];
    const ps = (h.payShare || 1) * (h.p4Scale || 1);
    let bankMult = 0;
    let chestTier = null;
    for (let floor = 0; floor < 5; floor++) {
      if (csprngInt(4) === 0) {
        const salvage = Math.max(28, bankMult * 0.45) * h.bonusPayMult * ps * stake;
        return { total: salvage, chestTier: null, cleared: false };
      }
      bankMult += steps[floor];
    }
    const rChest = csprngInt(100);
    chestTier = rChest < 42 ? 'MINOR' : rChest < 82 ? 'MAJOR' : 'GRAND';
    const chestWin = (jp[chestTier].seed + (progMults ? (progMults[chestTier] || 0) : 0)) * h.jackpotMult * 2.2 * stake;
    return { total: bankMult * h.bonusPayMult * ps * stake + chestWin, chestTier, cleared: true };
  }

  function simCaesarTriumphFast(initCount, h, stake = 1, progMults = null) {
    return simEraHoldFast('rome', 5, 4, ROME_JACKPOTS, initCount, h, stake, progMults);
  }

  function simColosseumFsFast(stripsFs, h, stake = 1, progMults = null) {
    let spinsLeft = h.baseFsSpins;
    const sticky = h.hasP4
      ? { '1,1': { sym: 'W_R', mult: h.volatility === 'extreme' ? 4 : 3 }, '3,2': { sym: 'W_R', mult: h.volatility === 'extreme' ? 4 : 3 } }
      : (h.volatility === 'extreme' ? { '2,1': { sym: 'W_R', mult: 4 } } : {}); // "c,r" -> { sym, mult }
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
    const weights = [26, 30, 30, 14];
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
    const ringMult = rollBonusRingMult();
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    const jpWin = (jp[tier].seed + (progMults ? (progMults[tier] || 0) : 0)) * h.jackpotMult * 1.45 * ringMult * stake;
    const lapBonus = laps * 11.0 * 1.18 * h.bonusPayMult * ps * ringMult * stake;
    return { total: jpWin + lapBonus, winnerTier: tier, laps, ringMult };
  }

  function simValhallaHoardFast(initCount, h, stake = 1, progMults = null) {
    return simEraHoldFast('norse', 6, 5, NORSE_JACKPOTS, initCount, h, stake, progMults);
  }

  function simRagnarokFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0) {
    let spinsLeft = h.baseFsSpins + bonusSpins;
    let runeSpots = createEmptyRuneSpots();
    if (h.hasP4) {
      const initR = h.volatility === 'extreme' ? 6 : 4;
      runeSpots[2][1] = initR; runeSpots[3][1] = initR; runeSpots[2][3] = initR; runeSpots[3][3] = initR;
    } else if (h.volatility === 'extreme') {
      runeSpots[2][1] = 2; runeSpots[3][1] = 2; runeSpots[2][3] = 2; runeSpots[3][3] = 2;
    }
    let total = 0, guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      const stops = stripsFs.map((st) => csprngInt(st.length));
      const res = resolveNorseClusters(stripsFs, stops, h, runeSpots, stake * h.bonusPayMult * (h.hasP4 ? 1.45 : 1.0), true, 1);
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
    const ringMult = rollBonusRingMult();
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    const jpScale = h.jackpotMult * (h.p3Scale || 1) * 0.55;
    const roll = csprngInt(100);
    if (roll < 15) return { total: 55 * h.bonusPayMult * ps * ringMult * stake, label: `55× MIDGARD (${ringMult}× RING)`, ringMult };
    if (roll < 32) return { total: (jp.MINI.seed + (progMults?.MINI || 0)) * jpScale * ringMult * stake, label: `MINI JACKPOT (${ringMult}×)`, tier: 'MINI', ringMult };
    if (roll < 48) return { total: 110 * h.bonusPayMult * ps * ringMult * stake, label: `110× MIDGARD (${ringMult}× RING)`, ringMult };
    if (roll < 66) return { total: (jp.MINOR.seed + (progMults?.MINOR || 0)) * jpScale * ringMult * stake, label: `MINOR JACKPOT (${ringMult}×)`, tier: 'MINOR', ringMult };
    if (roll < 85) {
      const fs = simRagnarokFsFast(stripsFs, h, stake, progMults, ringMult);
      return { total: fs.total, label: `SUPER RAGNAROK (+${ringMult} FS)`, ringMult };
    }
    return { total: (jp.MAJOR.seed + (progMults?.MAJOR || 0)) * jpScale * ringMult * stake, label: `MAJOR JACKPOT (${ringMult}×)`, tier: 'MAJOR', ringMult };
  }

  function simDragonHoardFast(initCount, h, stake = 1, progMults = null) {
    return simEraHoldFast('camelot', 5, 4, CAMELOT_JACKPOTS, initCount, h, stake, progMults);
  }

  function simCamelotSiegeFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0, startExpandBonus = 0) {
    let spinsLeft = h.baseFsSpins + bonusSpins;
    const stickyFrames = h.volatility === 'extreme' ? new Set(['1,1', '3,2']) : new Set();
    let expandBonus = startExpandBonus;
    let total = 0, guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      const grid = stripsFs.map((st) => {
        const L = st.length, s = csprngInt(L);
        return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
      });
      const ev = evaluateCamelotGrid(grid, h, h.bonusPayMult * 4.2, stake, { stickyFrames, fsExpandBonus: expandBonus });
      for (const pt of ev.mysteryCoords) {
        if (stickyFrames.size < 8) stickyFrames.add(`${pt.col},${pt.row}`);
      }
      const expCnt = Object.keys(ev.expandedReels).length;
      if (expCnt > 0) expandBonus = Math.min(5, expandBonus + expCnt);
      total += ev.totalWin;
      if (ev.siegeCoords.length >= 3) spinsLeft += 4;
      if (h.hasP1 && ev.sovereignCoords.length >= 6) {
        total += simDragonHoardFast(ev.sovereignCoords.length, h, stake, progMults).total;
      }
    }
    return { total, frames: stickyFrames.size, expandBonus, spinsPlayed: guard };
  }

  function simJoustTournamentFast(stripsFs, h, stake = 1, progMults = null) {
    const jp = CAMELOT_JACKPOTS;
    const ringMult = rollBonusRingMult();
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    let lanceMult = 0;
    let wins = 0;
    const roundMults = [16, 34, 68];
    const winOdds = [70, 58, 44];
    for (let rd = 0; rd < 3; rd++) {
      lanceMult += roundMults[rd];
      if (csprngInt(100) < winOdds[rd]) wins++;
    }
    const lanceCash = lanceMult * h.bonusPayMult * ps * ringMult * stake;
    if (wins === 3 && csprngInt(100) < 25) {
      const fs = simCamelotSiegeFsFast(stripsFs, h, stake, progMults, ringMult, 2);
      return { total: lanceCash + fs.total, tier: 'SUPER_FS', wins, ringMult };
    }
    const tier = wins === 3 ? (csprngInt(100) < 10 ? 'GRAND' : 'MAJOR') : wins === 2 ? (csprngInt(100) < 42 ? 'MAJOR' : 'MINOR') : wins === 1 ? 'MINOR' : 'MINI';
    const jpWin = (jp[tier].seed + (progMults ? (progMults[tier] || 0) : 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.4 : ringMult * 1.1) * stake;
    return { total: lanceCash + jpWin, tier, wins, ringMult };
  }

  function simDragonLairFast(h, stake = 1, progMults = null) {
    const jp = CAMELOT_JACKPOTS;
    const ps = (h.payShare || 1) * (h.p4Scale || 1);
    let dmgMult = 0;
    for (let i = 0; i < 3; i++) dmgMult += 26 + csprngInt(48);
    const rChest = csprngInt(100);
    const chestTier = rChest < 22 ? 'MINI' : rChest < 66 ? 'MINOR' : rChest < 92 ? 'MAJOR' : 'GRAND';
    const chestWin = (jp[chestTier].seed + (progMults ? (progMults[chestTier] || 0) : 0)) * h.jackpotMult * 2.0 * stake;
    return { total: dmgMult * h.bonusPayMult * ps * stake + chestWin, chestTier, dmgMult };
  }

  /* =========================================================================
     ERA VI: INDUSTRIAL 6×5 PAY-ANYWHERE TUMBLE + BRASS GEAR MULTIPLIERS & BONUSES
     ========================================================================= */
  function rollIndustrialGearMult(h, isFs = false) {
    let raw = IND_GEAR_LUT[csprngInt(IND_GEAR_LUT.length)];
    const floorAdd = Math.min(4, (h.upg.wildMult || 0));
    const scale = (1 + (h.upg.hotStreak || 0) * 0.12) * (h.gearVolMult || 1.0);
    let m = Math.round((raw + floorAdd) * scale * (isFs ? 1.15 : 1.0));
    return Math.max(2, Math.min(50, m));
  }

  function evalIndustrialGridOnce(grid, h, stake) {
    const counts = {};
    const coords = {};
    const wildCoords = [];
    let wildBonus = 0;
    for (let c = 0; c < 6; c++) {
      for (let r = 0; r < 5; r++) {
        const s = grid[c][r];
        if (IND_REG_SET.has(s)) {
          counts[s] = (counts[s] || 0) + 1;
          if (!coords[s]) coords[s] = [];
          coords[s].push({ col: c, row: r });
        } else if (s === 'W_I') {
          wildBonus += 1;
          wildCoords.push({ col: c, row: r });
        } else if (s === 'GW_I') {
          wildBonus += 2;
          wildCoords.push({ col: c, row: r });
        }
      }
    }
    const wins = [];
    let rawTotal = 0;
    const winCellMask = Array.from({ length: 6 }, () => [false, false, false, false, false]);
    let usedWild = false;

    for (const sym of IND_REG) {
      const nat = counts[sym] || 0;
      if (nat < 5) continue;
      const tot = nat + wildBonus;
      if (tot < 8) continue;
      const pays = IND_PAYTABLE[sym];
      const tierKey = tot >= 12 ? 12 : tot >= 10 ? 10 : 8;
      const boost = tot >= 12 ? h.fiveKindBoost : tot >= 10 ? h.fourKindBoost : h.lowKindBoost;
      const payout = (pays[tierKey] / BASE_COST) * h.payMult * boost * stake;
      rawTotal += payout;
      wins.push({ sym, count: tot, natCount: nat, payout });
      for (const pt of coords[sym]) winCellMask[pt.col][pt.row] = true;
      if (wildCoords.length) usedWild = true;
    }
    if (usedWild) {
      for (const pt of wildCoords) winCellMask[pt.col][pt.row] = true;
    }
    return { wins, rawTotal, winCellMask };
  }

  function resolveIndustrialTumbles(strips, stops, h, persistMult = 1, stake = 1, isFs = false, baseGlobalMult = 1) {
    const cursors = stops.slice();
    const grid = Array.from({ length: 6 }, (_, c) => {
      const st = strips[c], L = st.length, s = stops[c];
      return [st[s % L], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L], st[(s + 4) % L]];
    });
    // Track per-cell rolled Gear Multiplier so Gears stay intact across tumbles!
    const gearValGrid = Array.from({ length: 6 }, (_, c) =>
      grid[c].map((s) => (s === 'GEAR_MULT' ? rollIndustrialGearMult(h, isFs) : 0))
    );

    const steps = [];
    let rawSpinWin = 0;

    for (let stepIdx = 0; stepIdx < 12; stepIdx++) {
      const ev = evalIndustrialGridOnce(grid, h, stake);
      if (ev.rawTotal <= 0) break;
      rawSpinWin += ev.rawTotal;

      const beforeGrid = grid.map((col) => [...col]);
      const beforeGears = gearValGrid.map((col) => [...col]);
      const shatterMask = Array.from({ length: 6 }, () => [false, false, false, false, false]);
      const dropRows = Array.from({ length: 6 }, () => [0, 0, 0, 0, 0]);

      for (let c = 0; c < 6; c++) {
        const kept = [];
        for (let r = 4; r >= 0; r--) {
          const sym = grid[c][r];
          const shatter = ev.winCellMask[c][r] && (IND_REG_SET.has(sym) || isIndustrialWild(sym));
          shatterMask[c][r] = shatter;
          if (!shatter) kept.unshift({ sym, gearVal: gearValGrid[c][r], fromRow: r });
        }
        const need = 5 - kept.length;
        const st = strips[c], L = st.length;
        const incoming = [];
        for (let k = 0; k < need; k++) {
          cursors[c] = (cursors[c] - 1 + L) % L;
          const ns = st[cursors[c]];
          incoming.unshift({ sym: ns, gearVal: ns === 'GEAR_MULT' ? rollIndustrialGearMult(h, isFs) : 0, fromRow: -(k + 1) });
        }
        const fullCol = incoming.concat(kept);
        grid[c] = fullCol.map((x) => x.sym);
        gearValGrid[c] = fullCol.map((x) => x.gearVal);
        for (let r = 0; r < 5; r++) dropRows[c][r] = r - fullCol[r].fromRow;
      }

      steps.push({
        grid: beforeGrid,
        gearValGrid: beforeGears,
        nextGrid: grid.map((col) => [...col]),
        nextGearValGrid: gearValGrid.map((col) => [...col]),
        winCellMask: ev.winCellMask,
        shatterMask,
        dropRows,
        wins: ev.wins,
        stepRawWin: ev.rawTotal,
      });
    }

    const gearCoords = [];
    let spinGearSum = 0;
    const bullionCoords = [], boilerCoords = [], railCoords = [], safeCoords = [];
    for (let c = 0; c < 6; c++) {
      for (let r = 0; r < 5; r++) {
        const s = grid[c][r];
        if (s === 'GEAR_MULT') {
          const mv = gearValGrid[c][r] || 2;
          gearCoords.push({ col: c, row: r, mult: mv });
          spinGearSum += mv;
        } else if (s === 'BULLION') bullionCoords.push({ col: c, row: r });
        else if (s === 'BOILER') boilerCoords.push({ col: c, row: r });
        else if (s === 'RAIL') railCoords.push({ col: c, row: r });
        else if (s === 'SAFE') safeCoords.push({ col: c, row: r });
      }
    }

    let appliedGearMult = 1;
    let endPersistMult = persistMult;
    if (rawSpinWin > 0) {
      if (isFs) {
        if (spinGearSum > 0) {
          endPersistMult = Math.min(200, (persistMult <= 1 ? 0 : persistMult) + spinGearSum);
        }
        appliedGearMult = Math.max(1, endPersistMult);
      } else {
        appliedGearMult = spinGearSum > 0 ? spinGearSum : 1;
      }
    }
    const totalWin = rawSpinWin * appliedGearMult * baseGlobalMult;

    return {
      finalGrid: grid,
      finalGearValGrid: gearValGrid,
      steps,
      cascadeCount: steps.length,
      rawSpinWin,
      spinGearSum,
      appliedGearMult,
      endPersistMult,
      totalWin,
      gearCoords,
      bullionCoords,
      boilerCoords,
      railCoords,
      safeCoords,
    };
  }

  function simIronFoundryFast(initCount, h, stake = 1, progMults = null) {
    return simEraHoldFast('industrial', 6, 5, IND_JACKPOTS, initCount, h, stake, progMults);
  }

  function simSteamworksFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0, startMult = 3) {
    let spinsLeft = h.baseFsSpins + bonusSpins;
    let factoryMult = Math.max(h.volatility === 'extreme' ? 5 : 3, startMult);
    let total = 0, guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      const stops = stripsFs.map((st) => csprngInt(st.length));
      const res = resolveIndustrialTumbles(stripsFs, stops, h, factoryMult, stake, true, h.bonusPayMult * 7.8);
      total += res.totalWin;
      factoryMult = res.endPersistMult;
      if (res.boilerCoords.length >= 3) spinsLeft += 4;
      if (h.hasP1 && res.bullionCoords.length >= 6) {
        total += simIronFoundryFast(res.bullionCoords.length, h, stake, progMults).total;
      }
    }
    return { total, endFactoryMult: factoryMult, spinsPlayed: guard };
  }

  function simRailRaceFast(stripsFs, h, stake = 1, progMults = null) {
    const jp = IND_JACKPOTS;
    const pos = [0, 0, 0, 0];
    const tiers = ['MINI', 'MINOR', 'MAJOR', 'GRAND'];
    const weights = [28, 32, 28, 12];
    let winner = 0, laps = 0;
    while (laps < 42) {
      laps++;
      const roll = csprngInt(100);
      let acc = 0, pick = 0;
      for (let i = 0; i < 4; i++) { acc += weights[i]; if (roll < acc) { pick = i; break; } }
      pos[pick]++;
      if (pos[pick] >= 6) { winner = pick; break; }
    }
    const tier = tiers[winner];
    const ringMult = rollBonusRingMult();
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    const lapBonus = laps * 9.5 * 1.18 * h.bonusPayMult * ps * ringMult * stake;
    if ((tier === 'MAJOR' || tier === 'GRAND') && csprngInt(100) < 25) {
      const fs = simSteamworksFsFast(stripsFs, h, stake, progMults, ringMult, 3);
      return { total: lapBonus + fs.total, winnerTier: 'SUPER_FS', laps, ringMult };
    }
    const jpWin = (jp[tier].seed + (progMults ? (progMults[tier] || 0) : 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
    return { total: jpWin + lapBonus, winnerTier: tier, laps, ringMult };
  }

  function simVaultHeistFast(h, stake = 1, progMults = null) {
    const jp = IND_JACKPOTS;
    const ps = (h.payShare || 1) * (h.p4Scale || 1);
    let dialMult = 0;
    for (let i = 0; i < 3; i++) dialMult += 32 + csprngInt(52);
    const rChest = csprngInt(100);
    const chestTier = rChest < 22 ? 'MINI' : rChest < 64 ? 'MINOR' : rChest < 91 ? 'MAJOR' : 'GRAND';
    const chestWin = (jp[chestTier].seed + (progMults ? (progMults[chestTier] || 0) : 0)) * h.jackpotMult * 2.0 * stake;
    return { total: dialMult * h.bonusPayMult * ps * stake + chestWin, chestTier, dialMult };
  }

  /* =========================================================================
     ERA VII: WORLD WAR II 5×4 RADAR LOCK-ON + PARATROOPER DROPS & BONUSES
     ========================================================================= */
  function rollWwiiRadarMult(h) {
    const r = csprngInt(100);
    let base = r < 54 ? 2 : r < 82 ? 3 : r < 95 ? 4 : 5;
    base += Math.min(3, Math.floor((h.upg.wildMult || 0) / 2) + Math.floor((h.upg.hotStreak || 0) / 4));
    return Math.min(8, base);
  }

  function evaluateWwiiGrid(rawGrid, h, globalMult = 1, stake = 1, opts = {}) {
    const { persistentLocks = null, isFs = false } = opts;
    const grid = rawGrid.map((col) => [...col]);

    // 1. Airborne Paratrooper Wild Drops (reels 2–4 over non-bonus cells)
    const paraDrops = [];
    const dropChance = isFs ? 68 : (h.volatility === 'high' ? 32 : 16);
    if ((isFs || h.volatility !== 'extreme') && csprngInt(100) < dropChance) {
      const dropCnt = csprngInt(100) < (isFs ? 55 : 35) ? 2 : 1;
      for (let d = 0; d < dropCnt; d++) {
        const c = 1 + csprngInt(3);
        const r = csprngInt(4);
        const cur = grid[c][r];
        if (!isWwiiScatter(cur) && cur !== 'BOND' && !isWwiiWild(cur) && cur !== 'BLANK') {
          grid[c][r] = (h.hasMastery && csprngInt(100) < 25) ? 'GW_W' : 'W_W';
          paraDrops.push({ col: c, row: r, sym: grid[c][r] });
        }
      }
    }

    // 2. Tactical Sweeping Radar Lock-On Multipliers
    const radarLocks = persistentLocks ? { ...persistentLocks } : {};
    const newRadarCells = [];
    const radarChance = h.volatility === 'high' ? 65 : 42;
    if ((isFs || h.volatility !== 'extreme') && (isFs || csprngInt(100) < radarChance)) {
      const sweepCnt = isFs ? 2 : (1 + csprngInt(3));
      for (let s = 0; s < sweepCnt; s++) {
        const c = csprngInt(5);
        const r = csprngInt(4);
        const key = `${c},${r}`;
        if (isFs) {
          if (radarLocks[key]) {
            radarLocks[key] = Math.min(16, radarLocks[key] * 2);
            newRadarCells.push({ col: c, row: r, mult: radarLocks[key], upgraded: true });
          } else if (Object.keys(radarLocks).length < 7) {
            radarLocks[key] = 2;
            newRadarCells.push({ col: c, row: r, mult: 2, upgraded: false });
          }
        } else if (!radarLocks[key]) {
          const mv = rollWwiiRadarMult(h);
          radarLocks[key] = mv;
          newRadarCells.push({ col: c, row: r, mult: mv, upgraded: false });
        }
      }
    }

    const wins = [];
    let waysTotal = 0;
    let radarTriggered = false;
    const winCellMask = Array.from({ length: 5 }, () => [false, false, false, false]);

    for (const sym of WWII_REG) {
      const pays = WWII_PAYTABLE[sym];
      let count = 0, effWays = 1, radarAddSum = 0;
      const matched = [];
      for (let c = 0; c < 5; c++) {
        let mSym = 0, mW = 0, mGW = 0;
        const rowsHit = [];
        for (let r = 0; r < 4; r++) {
          const cell = grid[c][r];
          if (cell === sym) { mSym++; rowsHit.push(r); }
          else if (cell === 'W_W') { mW++; rowsHit.push(r); }
          else if (cell === 'GW_W') { mGW++; rowsHit.push(r); }
        }
        if (mSym + mW + mGW === 0) break;
        count++;
        effWays *= (mSym + mW * h.wildMult + mGW * h.wildMult * 2);
        for (const r of rowsHit) {
          const lk = radarLocks[`${c},${r}`];
          if (lk && lk > 1) radarAddSum += (lk - 1);
        }
        matched.push(rowsHit);
      }
      if (pays[count]) {
        const boost = count >= 5 ? h.fiveKindBoost : count === 4 ? h.fourKindBoost : h.lowKindBoost;
        const radarMultTotal = radarAddSum > 0 ? (1 + radarAddSum * 0.52) : 1;
        if (radarAddSum > 0) radarTriggered = true;
        const payout = (pays[count] / BASE_COST) * effWays * radarMultTotal * globalMult * h.payMult * boost * stake;
        waysTotal += payout;
        wins.push({ sym, count, effWays, radarMultTotal, payout });
        for (let c = 0; c < count; c++) for (const r of matched[c]) winCellMask[c][r] = true;
      }
    }

    const bondCoords = [], blitzCoords = [], convoyCoords = [], cipherCoords = [];
    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < 4; r++) {
        const s = grid[c][r];
        if (s === 'BOND') bondCoords.push({ col: c, row: r });
        else if (s === 'BLITZ_FS') blitzCoords.push({ col: c, row: r });
        else if (s === 'CONVOY') convoyCoords.push({ col: c, row: r });
        else if (s === 'CIPHER') cipherCoords.push({ col: c, row: r });
      }
    }

    return {
      resolvedGrid: grid,
      wins,
      waysTotal,
      totalWin: waysTotal,
      winCellMask,
      paraDrops,
      radarLocks,
      newRadarCells,
      radarTriggered,
      bondCoords,
      blitzCoords,
      convoyCoords,
      cipherCoords,
    };
  }

  function simBattleshipStrikeFast(initCount, h, stake = 1, progMults = null) {
    return simEraHoldFast('wwii', 5, 4, WWII_JACKPOTS, initCount, h, stake, progMults);
  }

  function simAirborneFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0, seedLocks = null) {
    let spinsLeft = h.baseFsSpins + bonusSpins;
    const extLocks = h.volatility === 'extreme' ? { '1,1': 4, '2,2': 4, '3,1': 4 } : { '1,1': 2, '3,2': 2 };
    let radarLocks = seedLocks ? { ...seedLocks } : extLocks;
    let total = 0, guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      const grid = stripsFs.map((st) => {
        const L = st.length, s = csprngInt(L);
        return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
      });
      const ev = evaluateWwiiGrid(grid, h, h.bonusPayMult * 4.2, stake, { persistentLocks: radarLocks, isFs: true });
      radarLocks = ev.radarLocks;
      total += ev.totalWin;
      if (ev.blitzCoords.length >= 3) spinsLeft += 4;
      if (h.hasP1 && ev.bondCoords.length >= 6) {
        total += simBattleshipStrikeFast(ev.bondCoords.length, h, stake, progMults).total;
      }
    }
    return { total, lockCount: Object.keys(radarLocks).length, spinsPlayed: guard };
  }

  function simConvoyEscortFast(stripsFs, h, stake = 1, progMults = null) {
    const jp = WWII_JACKPOTS;
    const ringMult = rollBonusRingMult();
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    let waveMult = 0;
    let cleared = 0;
    const baseWaves = [20, 42, 82];
    const clearOdds = [74, 62, 46];
    for (let w = 0; w < 3; w++) {
      waveMult += baseWaves[w];
      if (csprngInt(100) < clearOdds[w]) cleared++;
    }
    const convoyCash = waveMult * h.bonusPayMult * ps * ringMult * stake;
    if (cleared === 3 && csprngInt(100) < 25) {
      const fs = simAirborneFsFast(stripsFs, h, stake, progMults, ringMult, { '1,1': 4, '2,2': 4, '3,1': 4 });
      return { total: convoyCash + fs.total, tier: 'SUPER_FS', cleared, ringMult };
    }
    const tier = cleared === 3 ? (csprngInt(100) < 12 ? 'GRAND' : 'MAJOR') : cleared === 2 ? (csprngInt(100) < 44 ? 'MAJOR' : 'MINOR') : cleared === 1 ? 'MINOR' : 'MINI';
    const jpWin = (jp[tier].seed + (progMults ? (progMults[tier] || 0) : 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
    return { total: convoyCash + jpWin, tier, cleared, ringMult };
  }

  function simEnigmaCipherFast(h, stake = 1, progMults = null) {
    const jp = WWII_JACKPOTS;
    const ps = (h.payShare || 1) * (h.p4Scale || 1);
    let intelMult = 0;
    for (let i = 0; i < 3; i++) intelMult += 36 + csprngInt(56);
    const rChest = csprngInt(100);
    const chestTier = rChest < 20 ? 'MINI' : rChest < 62 ? 'MINOR' : rChest < 90 ? 'MAJOR' : 'GRAND';
    const chestWin = (jp[chestTier].seed + (progMults ? (progMults[chestTier] || 0) : 0)) * h.jackpotMult * 2.1 * stake;
    return { total: intelMult * h.bonusPayMult * ps * stake + chestWin, chestTier, intelMult };
  }

  /* =========================================================================
     ERA VIII: SPACE AGE — SPLIT-BOOSTER WAYS, SATELLITE LASERS & 4 BONUSES
     ========================================================================= */
  function rollApolloLaserMult(h) {
    const basePool = [2, 2, 3, 3, 4, 5, 6];
    const bonus = Math.min(4, Math.floor((h.upg.wildMult || 0) + Math.floor((h.upg.hotStreak || 0) / 2)));
    return Math.min(10, basePool[csprngInt(basePool.length)] + bonus);
  }

  function evaluateApolloGrid(rawGrid, h, globalMult = 1, stake = 1, opts = {}) {
    const { lockedSplits = null, isFs = false } = opts || {};
    const resolvedGrid = rawGrid.map((col) => [...col]);
    const nextLockedSplits = lockedSplits ? { ...lockedSplits } : {};
    const splitMap = {}; // "c,r" -> { factor: 2|3, sym }
    const laserMap = {}; // "c,r" -> mult (2..10)
    const splitEvents = [];
    const laserEvents = [];
    const podCoords = [], orbitCoords = [], ascentCoords = [], descentCoords = [];
    const revealPool = ['SATURN', 'LANDER', 'ASTRONAUT', 'CAPSULE', 'SATELLITE', 'ROVER'];
    const sharedSplitSym = revealPool[csprngInt(revealPool.length)];

    // 1. Collect bonus coords & resolve Split-Boosters (2× or 3× ways per cell!)
    const addedInCol = [0, 0, 0, 0, 0];
    for (let c = 0; c < 5; c++) {
      for (let r = 0; r < resolvedGrid[c].length; r++) {
        const s = resolvedGrid[c][r];
        if (s === 'LUNAR_POD') podCoords.push({ col: c, row: r });
        else if (s === 'ORBIT_FS') orbitCoords.push({ col: c, row: r });
        else if (s === 'ROCKET_STG') ascentCoords.push({ col: c, row: r });
        else if (s === 'EAGLE_PAD') descentCoords.push({ col: c, row: r });
        else if (s === 'SPLIT_BOOST' && (isFs || h.volatility !== 'extreme')) {
          const factor = (csprngInt(100) < (h.volatility === 'high' || isFs ? 48 : 35)) ? 3 : 2;
          resolvedGrid[c][r] = sharedSplitSym;
          if (isFs) {
            const curRows = resolvedGrid[c].length + addedInCol[c];
            const targetRows = curRows >= 7 ? 7
              : curRows === 6 ? (factor >= 3 ? 7 : 6)
              : curRows === 5 ? 6
              : (3 + factor);
            const delta = Math.max(0, targetRows - curRows);
            if (delta > 0) {
              addedInCol[c] += delta;
              nextLockedSplits[c] = (curRows + delta) - 3;
              splitMap[`${c},${r}`] = { factor: 1 + delta, sym: sharedSplitSym };
              splitEvents.push({ col: c, row: r, factor: 1 + delta, sym: sharedSplitSym });
            }
          } else {
            splitMap[`${c},${r}`] = { factor, sym: sharedSplitSym };
            splitEvents.push({ col: c, row: r, factor, sym: sharedSplitSym });
          }
        }
      }
    }

    // 2. Satellite Laser Sweep: beams down 2×–6× Orbital Wilds onto reels 1..3!
    if (isFs || h.volatility !== 'extreme') {
      const laserChance = isFs ? 30 : (h.volatility === 'high' ? 24 : 16);
      if (csprngInt(100) < laserChance) {
        const cands = [];
        for (let c = 1; c <= 3; c++) {
          for (let r = 0; r < resolvedGrid[c].length; r++) {
            const s = resolvedGrid[c][r];
            if (s !== 'LUNAR_POD' && !isApolloScatter(s) && s !== 'BLANK' && !isApolloWild(s)) {
              cands.push({ col: c, row: r });
            }
          }
        }
        const zapCount = Math.min(cands.length, isFs ? (1 + (csprngInt(100) < 35 ? 1 : 0)) : 1);
        for (let z = 0; z < zapCount; z++) {
          const idx = csprngInt(cands.length);
          const pt = cands.splice(idx, 1)[0];
          const m = rollApolloLaserMult(h);
          resolvedGrid[pt.col][pt.row] = 'W_A';
          laserMap[`${pt.col},${pt.row}`] = m;
          laserEvents.push({ col: pt.col, row: pt.row, mult: m });
        }
      }
    }

    // 3. Compute dynamic Ways across all 5 reels (in FS, resolvedGrid[c] already holds 4..7 real symbols!)
    const colWays = [0, 0, 0, 0, 0];
    let totalWays = 1;
    for (let c = 0; c < 5; c++) {
      let cSum = 0;
      for (let r = 0; r < resolvedGrid[c].length; r++) {
        cSum += splitMap[`${c},${r}`]?.factor || 1;
      }
      colWays[c] = cSum;
      totalWays *= cSum;
    }

    // 4. Evaluate 5-reel Split-Booster Ways Payouts + Orbital Laser Wild multipliers
    const winCellMask = Array.from({ length: 5 }, (_, c) => new Array(resolvedGrid[c].length).fill(false));
    const wins = [];
    let totalWin = 0;
    let orbitalWildCount = laserEvents.length;
    for (let c = 0; c < 5; c++) for (let r = 0; r < resolvedGrid[c].length; r++) {
      if (isApolloWild(resolvedGrid[c][r]) && !laserMap[`${c},${r}`]) orbitalWildCount++;
    }

    const basePayScale = (h.payMult || 1) * globalMult;
    for (const sym of APOLLO_REG) {
      const pays = APOLLO_PAYTABLE[sym];
      let len = 0;
      let ways = 1;
      let laserBonusSum = 0;
      const symCoords = [];
      for (let c = 0; c < 5; c++) {
        let matchUnits = 0;
        for (let r = 0; r < resolvedGrid[c].length; r++) {
          const s = resolvedGrid[c][r];
          const unit = splitMap[`${c},${r}`]?.factor || 1;
          if (s === sym) {
            matchUnits += unit;
            symCoords.push({ col: c, row: r });
          } else if (isApolloWild(s)) {
            const wFactor = s === 'GW_A' ? Math.max(2, h.wildMult * 2) : h.wildMult;
            matchUnits += unit * wFactor;
            symCoords.push({ col: c, row: r });
            if (laserMap[`${c},${r}`]) laserBonusSum += (laserMap[`${c},${r}`] - 1);
          }
        }
        if (matchUnits === 0) break;
        len++;
        ways *= matchUnits;
      }
      if (len >= 3) {
        const kindBoost = len === 5 ? (h.fiveKindBoost || 1) : (len === 4 ? (h.fourKindBoost || 1) : (h.lowKindBoost || 1));
        const laserMult = laserBonusSum > 0 ? (1 + laserBonusSum * 0.35) : 1;
        const amount = (pays[len] / BASE_COST) * ways * laserMult * kindBoost * basePayScale * stake;
        totalWin += amount;
        wins.push({ sym, len, ways, amount, wildProd: laserMult });
        for (const pt of symCoords) if (pt.col < len) winCellMask[pt.col][pt.row] = true;
      }
    }

    return {
      resolvedGrid, totalWin, wins, winCellMask, totalWays, colWays,
      splitMap, splitEvents, laserMap, laserEvents, lockedSplits: nextLockedSplits,
      orbitalWildCount, podCoords, orbitCoords, ascentCoords, descentCoords,
    };
  }

  function simLunarLandingFast(initCount, h, stake = 1, progMults = null) {
    return simEraHoldFast('apollo', 5, 4, APOLLO_JACKPOTS, initCount, h, stake, progMults);
  }

  function simApolloOrbitalFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0, seedSplits = null, startMult = 1) {
    let spinsLeft = h.baseFsSpins + bonusSpins;
    let lockedSplits = seedSplits ? { ...seedSplits } : (h.volatility === 'extreme' ? { 1: 3, 3: 3 } : {});
    let missionMult = Math.max(h.volatility === 'extreme' ? 3 : 1, startMult);
    let total = 0, guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      const grid = stripsFs.map((st, c) => {
        const L = st.length, s = csprngInt(L);
        const colRows = 4 + ((lockedSplits[c] >= 2) ? (lockedSplits[c] - 1) : 0);
        const col = new Array(colRows);
        for (let r = 0; r < colRows; r++) col[r] = st[(s + r) % L];
        return col;
      });
      const ev = evaluateApolloGrid(grid, h, h.bonusPayMult * 0.68 * missionMult, stake, { lockedSplits, isFs: true });
      lockedSplits = ev.lockedSplits;
      if (ev.orbitalWildCount > 0) missionMult = Math.min(10, missionMult + 1);
      total += ev.totalWin;
      if (ev.orbitCoords.length >= 3) spinsLeft += 4;
      if (h.hasP1 && ev.podCoords.length >= 6) {
        total += simLunarLandingFast(ev.podCoords.length, h, stake, progMults).total;
      }
    }
    return { total, missionMult, splitCount: Object.keys(lockedSplits).length, spinsPlayed: guard };
  }

  function simRocketAscentFast(stripsFs, h, stake = 1, progMults = null) {
    const jp = APOLLO_JACKPOTS;
    const ringMult = rollBonusRingMult();
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    let stageMult = 0, cleared = 0;
    const baseStages = [24, 50, 96];
    const clearOdds = [76, 64, 48];
    for (let s = 0; s < 3; s++) {
      stageMult += baseStages[s];
      if (csprngInt(100) < clearOdds[s]) cleared++;
    }
    const ascentCash = stageMult * h.bonusPayMult * ps * ringMult * stake;
    if (cleared === 3 && csprngInt(100) < 25) {
      const fs = simApolloOrbitalFsFast(stripsFs, h, stake, progMults, ringMult, { 1: 3, 3: 3 }, 3);
      return { total: ascentCash + fs.total, tier: 'SUPER_FS', cleared, ringMult };
    }
    const tier = cleared === 3 ? (csprngInt(100) < 12 ? 'GRAND' : 'MAJOR') : cleared === 2 ? (csprngInt(100) < 46 ? 'MAJOR' : 'MINOR') : cleared === 1 ? 'MINOR' : 'MINI';
    const jpWin = (jp[tier].seed + (progMults ? (progMults[tier] || 0) : 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
    return { total: ascentCash + jpWin, tier, cleared, ringMult };
  }

  function simEagleDescentFast(h, stake = 1, progMults = null) {
    const jp = APOLLO_JACKPOTS;
    const ps = (h.payShare || 1) * (h.p4Scale || 1);
    let burnMult = 0;
    for (let i = 0; i < 3; i++) burnMult += 40 + csprngInt(62);
    const rPad = csprngInt(100);
    const chestTier = rPad < 18 ? 'MINI' : rPad < 60 ? 'MINOR' : rPad < 89 ? 'MAJOR' : 'GRAND';
    const chestWin = (jp[chestTier].seed + (progMults ? (progMults[chestTier] || 0) : 0)) * h.jackpotMult * 2.2 * stake;
    return { total: burnMult * h.bonusPayMult * ps * stake + chestWin, chestTier, burnMult };
  }

  /* =========================================================================
     ERA IX: MODERN AGE — 3×3 CLASSIC STEPPER, AUTO-NUDGE & DUAL-LAYER VAULT
     ========================================================================= */
  function rollModernWildMult(h, isGolden = false, minMult = 2) {
    const r = csprngInt(100);
    const hasWM = ((h && h.upg && h.upg.wildMult) || 0) > 0;
    const base = r < (hasWM ? 42 : 55) ? 2 : (r < (hasWM ? 78 : 86) ? 3 : 5);
    const m = Math.max(minMult, base);
    return isGolden ? m * 2 : m;
  }

  function applyModernAutoNudge(strips, stops, h, opts = {}) {
    const { isFs = false, lockedCenter = false, forceChance = null } = opts || {};
    const nudges = [];
    const outStops = [...stops];
    const nudgeChance = forceChance != null ? forceChance
      : (isFs ? 100 : (h.volatility === 'high' ? 42 : h.volatility === 'extreme' ? 36 : 26));
    const isWant = (sym) => {
      if (isModernWild(sym)) return !isFs && h.volatility !== 'extreme';
      if (sym === 'QUANTUM') return !isFs && h.volatility !== 'extreme';
      if (sym === 'DATA_ORB') return !!h.hasP1;
      if (sym === 'NEON_FS') return !!h.hasP2;
      if (sym === 'ELEV_SC') return !!h.hasP3;
      if (sym === 'IPO_SC') return !!h.hasP4;
      return false;
    };
    const isHighPri = (sym) => sym === 'DATA_ORB' || isModernScatter(sym);
    for (let c = 0; c < 3; c++) {
      if (lockedCenter && c === 1) continue;
      const st = strips[c];
      const L = st.length;
      const s = outStops[c];
      const vis = [st[s], st[(s + 1) % L], st[(s + 2) % L]];
      const above = st[(s - 1 + L) % L];
      const below = st[(s + 3) % L];
      // Skip if reel already displays a bonus/orb symbol unless FS center-locked wants wild/quantum
      const alreadyBonus = vis.some((x) => isHighPri(x));
      if (alreadyBonus && !isFs) continue;
      const wantAbove = isWant(above);
      const wantBelow = isWant(below);
      if (!wantAbove && !wantBelow) continue;
      const pickAbove = wantAbove && wantBelow
        ? (isHighPri(above) && !isHighPri(below) ? true : isHighPri(below) && !isHighPri(above) ? false : csprngInt(2) === 0)
        : wantAbove;
      const sym = pickAbove ? above : below;
      const chance = (isFs && (c === 0 || c === 2)) ? 100 : (isHighPri(sym) ? Math.min(100, nudgeChance + 14) : nudgeChance);
      if (csprngInt(100) < chance) {
        outStops[c] = pickAbove ? (s - 1 + L) % L : (s + 1) % L;
        nudges.push({ col: c, dir: pickAbove ? 'down' : 'up', sym });
      }
    }
    return { stops: outStops, nudges };
  }

  function evaluateModernGrid(rawGrid, h, globalMult = 1, stake = 1, opts = {}) {
    const { isFs = false, centerWildMult = 0 } = opts || {};
    const resolvedGrid = rawGrid.map((col) => [...col]);
    const wildMultMap = {};
    const orbCoords = [], neonCoords = [], elevCoords = [], ipoCoords = [];
    let hasWildMultHit = false;

    for (let c = 0; c < 3; c++) {
      for (let r = 0; r < 3; r++) {
        if (isFs && c === 1 && centerWildMult > 0) {
          resolvedGrid[c][r] = 'W_M';
          wildMultMap[`${c},${r}`] = centerWildMult;
          continue;
        }
        const s = resolvedGrid[c][r];
        if (s === 'DATA_ORB') orbCoords.push({ col: c, row: r });
        else if (s === 'NEON_FS') neonCoords.push({ col: c, row: r });
        else if (s === 'ELEV_SC') elevCoords.push({ col: c, row: r });
        else if (s === 'IPO_SC') ipoCoords.push({ col: c, row: r });
        else if (isModernWild(s)) {
          wildMultMap[`${c},${r}`] = rollModernWildMult(h, s === 'GW_M');
        }
      }
    }

    const wins = [];
    const winCellMask = [[false, false, false], [false, false, false], [false, false, false]];
    let totalWin = 0;
    const payMult = (h.payMult || 1) * (h.extremeBonusMult || 1);

    if (isFs || h.volatility !== 'extreme') {
      for (let li = 0; li < MODERN_LINES.length; li++) {
        const line = MODERN_LINES[li];
        const syms = [resolvedGrid[0][line[0]], resolvedGrid[1][line[1]], resolvedGrid[2][line[2]]];
        if (syms.some((s) => s === 'BLANK' || s === 'DATA_ORB' || isModernScatter(s))) continue;

        const nonWilds = syms.filter((s) => !isModernWild(s));
        let kind = null;
        let basePay = 0;

        if (nonWilds.length === 0) {
          kind = 'TRIPLE_WILD';
          basePay = MODERN_PAYTABLE.TRIPLE_WILD[3];
        } else if (nonWilds.every((s) => s === nonWilds[0]) && MODERN_PAYTABLE[nonWilds[0]]) {
          kind = nonWilds[0];
          basePay = MODERN_PAYTABLE[kind][3];
        } else if (nonWilds.every((s) => MODERN_HIGH_SET.has(s))) {
          kind = 'MIXED_HIGH';
          basePay = MODERN_PAYTABLE.MIXED_HIGH[3];
        } else if (nonWilds.every((s) => MODERN_LOW_SET.has(s))) {
          kind = 'MIXED_LOW';
          basePay = MODERN_PAYTABLE.MIXED_LOW[3];
        }
        if (!kind) continue;

        let lineWildMult = 1;
        let hasGolden = false;
        let wildCount = 0;
        for (let c = 0; c < 3; c++) {
          const s = syms[c];
          if (isModernWild(s)) {
            wildCount++;
            if (s === 'GW_M') hasGolden = true;
            lineWildMult *= (wildMultMap[`${c},${line[c]}`] || 2);
          }
        }
        const cap = hasGolden ? 250 : 125;
        lineWildMult = Math.min(cap, lineWildMult);
        if (wildCount > 0) hasWildMultHit = true;

        const pay = basePay * (lineWildMult || 1) * globalMult * payMult * stake;
        totalWin += pay;
        wins.push({
          lineIdx: li,
          line,
          sym: kind,
          wildMult: lineWildMult,
          wildCount,
          pay,
        });
        for (let c = 0; c < 3; c++) winCellMask[c][line[c]] = true;
      }
    }

    return {
      resolvedGrid,
      wildMultMap,
      wins,
      winCellMask,
      totalWin,
      hasWildMultHit,
      orbCoords,
      neonCoords,
      elevCoords,
      ipoCoords,
    };
  }

  function simDataVaultFast(initCount, h, stake = 1, progMults = null) {
    const jp = MODERN_JACKPOTS;
    const cols = 3, rows = 3, totalCells = 9;
    const orbScale = getHoldOrbScale('modern');
    const orbVal = (p, multBoost = 1) => {
      if (p.tier) return (p.mult + (progMults ? (progMults[p.tier] || 0) : 0)) * h.jackpotMult * orbScale * stake * multBoost;
      return p.mult * (h.orbCrownMult || 1) * orbScale * stake * multBoost;
    };
    const seedCells = (count, multBoost = 1) => {
      const locked = {};
      const pool = [];
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) pool.push(`${c},${r}`);
      for (let i = pool.length - 1; i > 0; i--) { const j = csprngInt(i + 1); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
      const n = Math.min(count, totalCells);
      for (let i = 0; i < n; i++) {
        const p = drawEraOrbPrize('modern', !!h.hasMastery);
        locked[pool[i]] = { val: orbVal(p, multBoost), tier: p.tier, specialId: null };
      }
      return locked;
    };
    const runLayer = (startCount, layerMult) => {
      const locked = seedCells(startCount, layerMult);
      const livesState = { maxLives: h.holdStartLives || (3 + (h.hasEmerald ? 1 : 0)) };
      let respins = livesState.maxLives;
      let filled = false;
      let guard = 0;
      const hitPermille = Math.min(285, Math.round((h.holdHitPermille || 110) * 1.15) + 40);
      const specialPermille = Math.min(320, 150 + ((h.upg && h.upg.vaultMastery) || 0) * 28 + ((h.pb && h.pb.modOrbBonusPct) || 0) * 10);
      while (respins > 0 && guard < 45) {
        guard++;
        const empty = [];
        for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) if (!locked[`${c},${r}`]) empty.push(`${c},${r}`);
        if (!empty.length) { filled = true; break; }
        let landedAny = false;
        for (const k of empty) {
          if (csprngInt(1000) < hitPermille) {
            landedAny = true;
            const [cc, rr] = k.split(',').map(Number);
            if (csprngInt(1000) < specialPermille) {
              const sp = drawEraHoldSpecial('modern', livesState.maxLives < 5);
              const res = resolveEraHoldSpecial('modern', sp, cc, rr, cols, rows, locked, stake * layerMult, h, livesState, jp, progMults);
              locked[k] = res.item;
            } else {
              const p = drawEraOrbPrize('modern', !!h.hasMastery);
              locked[k] = { val: orbVal(p, layerMult), tier: p.tier, specialId: null };
            }
            if (Object.keys(locked).length >= totalCells) { filled = true; break; }
          }
        }
        if (filled) break;
        if (landedAny) respins = livesState.maxLives;
        else respins--;
      }
      let sum = 0;
      for (const k of Object.keys(locked)) sum += locked[k].val;
      if (filled) sum *= 1.5;
      return { sum, filled, count: Object.keys(locked).length };
    };

    const l1 = runLayer(Math.max(3, Math.min(5, initCount || 3)), 1);
    let total = l1.sum;
    let reachedL2 = false;
    let isGrand = false;
    if (l1.filled) {
      reachedL2 = true;
      const l2 = runLayer(3, 2);
      total += l2.sum;
      if (l2.filled) {
        isGrand = true;
        total += (jp.GRAND.seed + (progMults ? (progMults.GRAND || 0) : 0)) * h.jackpotMult * orbScale * stake;
      }
    }
    return { total, reachedL2, isGrand, lockedCount: l1.count };
  }

  function simSiliconFsFast(stripsFs, h, stake = 1, progMults = null, bonusSpins = 0, startCenterMult = 2) {
    let spinsLeft = h.baseFsSpins + bonusSpins;
    const ladder = [2, 3, 5, 8, 10];
    let stepIdx = Math.max(0, ladder.indexOf(startCenterMult));
    if (startCenterMult > 2 && stepIdx === 0) stepIdx = 2;
    let total = 0, guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      const centerMult = ladder[Math.min(ladder.length - 1, stepIdx)];
      const rawStops = stripsFs.map((st) => csprngInt(st.length));
      const { stops } = applyModernAutoNudge(stripsFs, rawStops, h, { isFs: true, lockedCenter: true, forceChance: 100 });
      const grid = stripsFs.map((st, c) => {
        const L = st.length, s = stops[c];
        return [st[s], st[(s + 1) % L], st[(s + 2) % L]];
      });
      const ev = evaluateModernGrid(grid, h, h.bonusPayMult * 1.25, stake, { isFs: true, centerWildMult: centerMult });
      total += ev.totalWin;
      if (ev.totalWin > 0) stepIdx = Math.min(ladder.length - 1, stepIdx + 1);
      if (ev.neonCoords.length >= 2) spinsLeft += 3;
      if (h.hasP1 && ev.orbCoords.length >= 3) {
        total += simDataVaultFast(ev.orbCoords.length, h, stake, progMults).total;
      }
    }
    return { total, centerMult: ladder[Math.min(ladder.length - 1, stepIdx)], spinsPlayed: guard };
  }

  function simPenthouseElevatorFast(stripsFs, h, stake = 1, progMults = null) {
    const jp = MODERN_JACKPOTS;
    const ringMult = rollBonusRingMult();
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    let floorMult = 0, cleared = 0;
    const baseFloors = [26, 54, 102];
    const clearOdds = [76, 64, 48];
    for (let f = 0; f < 3; f++) {
      floorMult += baseFloors[f];
      if (csprngInt(100) < clearOdds[f]) cleared++;
    }
    const elevCash = floorMult * h.bonusPayMult * ps * ringMult * stake;
    if (cleared === 3 && csprngInt(100) < 28) {
      const fs = simSiliconFsFast(stripsFs, h, stake, progMults, ringMult, 5);
      return { total: elevCash + fs.total, tier: 'SUPER_FS', cleared, ringMult };
    }
    const tier = cleared === 3 ? (csprngInt(100) < 14 ? 'GRAND' : 'MAJOR') : cleared === 2 ? (csprngInt(100) < 46 ? 'MAJOR' : 'MINOR') : cleared === 1 ? 'MINOR' : 'MINI';
    const jpWin = (jp[tier].seed + (progMults ? (progMults[tier] || 0) : 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
    return { total: elevCash + jpWin, tier, cleared, ringMult };
  }

  function simGlobalIpoFast(h, stake = 1, progMults = null) {
    const jp = MODERN_JACKPOTS;
    const ps = (h.payShare || 1) * (h.p4Scale || 1);
    let bidMult = 0;
    for (let i = 0; i < 3; i++) bidMult += 42 + csprngInt(66);
    const rBell = csprngInt(100);
    const chestTier = rBell < 18 ? 'MINI' : rBell < 58 ? 'MINOR' : rBell < 88 ? 'MAJOR' : 'GRAND';
    const chestWin = (jp[chestTier].seed + (progMults ? (progMults[chestTier] || 0) : 0)) * h.jackpotMult * 2.2 * stake;
    return { total: bidMult * h.bonusPayMult * ps * stake + chestWin, chestTier, bidMult };
  }

  function runEraSample(eraId, eraState, stripsBase, stripsFs, meta, sampleCount = 2400) {
    const isEgypt = eraId === 'egypt';
    const isGreece = eraId === 'greece';
    const isNorse = eraId === 'norse';
    const isCamelot = eraId === 'camelot';
    const isIndustrial = eraId === 'industrial';
    const isWwii = eraId === 'wwii';
    const isApollo = eraId === 'apollo';
    const isModern = eraId === 'modern';
    const h = isEgypt ? M.getHelpers(eraState, meta) : getEraHelpers(eraId, eraState, meta);
    const jp = isEgypt ? M.JACKPOTS : isGreece ? GREECE_JACKPOTS : isNorse ? NORSE_JACKPOTS : isCamelot ? CAMELOT_JACKPOTS : isIndustrial ? IND_JACKPOTS : isWwii ? WWII_JACKPOTS : isApollo ? APOLLO_JACKPOTS : isModern ? MODERN_JACKPOTS : ROME_JACKPOTS;
    const hasHold = isEgypt ? h.hasSunVault : h.hasP1;
    const progPerSpin = hasHold
      ? Object.values(jp).filter((j) => !j.masteryOnly || h.hasMastery).reduce((a, j) => a + j.contrib, 0) * h.jackpotMult
      : 0;

    let totalRet = 0, baseWaysSum = 0, hrHits = 0, fsHits = 0, spHits = 0;
    const r1Len = stripsBase[0].length;
    const r1Hist = new Int32Array(r1Len);

    for (let i = 0; i < sampleCount; i++) {
      const stops = stripsBase.map((st) => csprngInt(st.length));
      r1Hist[stops[0]]++;
      let ret = progPerSpin;

      if (isEgypt) {
        const grid = stripsBase.map((st, c) => {
          const L = st.length, s = stops[c];
          return [st[s], st[(s + 1) % L], st[(s + 2) % L]];
        });
        const ev = M.evaluateWaysGrid(grid, h.wildMult, h.baseEraMult, 1, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, h.extremeBonusMult);
        baseWaysSum += ev.totalWin;
        ret += ev.totalWin;
        if (h.hasSunVault && ev.orbCount >= 6) {
          hrHits++;
          ret += simEraHoldFast('egypt', 5, 3, M.JACKPOTS, ev.orbCount, h, 1, null).total;
        }
        if (h.hasSapphire && ev.scatterCount > 0) {
          if (ev.scatterCount >= 3 || csprngInt(1000) < h.basePopPermille * ev.scatterCount) {
            fsHits++;
            let spinsLeft = 8 + (h.hasEmerald ? h.greenSpins : 0) + (h.extremeExtraFs || 0);
            let fsSum = 0, fsGuard = 0;
            while (spinsLeft > 0 && fsGuard < 60) {
              spinsLeft--; fsGuard++;
              const fg = stripsFs.map((st) => {
                const L = st.length, s = csprngInt(L);
                return [st[s], st[(s + 1) % L], st[(s + 2) % L]];
              });
              const fev = M.evaluateWaysGrid(fg, h.wildMult, h.blueMult * h.fsWaysBonusMult, 1, h.payMult, 1, 1, 1, 1);
              fsSum += fev.totalWin;
              if (h.hasSunVault && fev.orbCount >= 6) fsSum += simEraHoldFast('egypt', 5, 3, M.JACKPOTS, fev.orbCount, h, 1, null).total;
            }
            ret += fsSum;
          }
        }
      } else if (isGreece) {
        const res = resolveGreeceCascades(stripsBase, stops, h, 1, h.baseEraMult, false);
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
        const res = resolveNorseClusters(stripsBase, stops, h, null, 1, false, h.baseEraMult);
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
      } else if (isCamelot) {
        const grid = stripsBase.map((st, c) => {
          const L = st.length, s = stops[c];
          return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
        });
        const ev = evaluateCamelotGrid(grid, h, h.baseEraMult, 1);
        baseWaysSum += ev.totalWin;
        ret += ev.totalWin;
        if (h.hasP1 && ev.sovereignCoords.length >= 6) {
          hrHits++;
          ret += simDragonHoardFast(ev.sovereignCoords.length, h, 1, null).total;
        }
        if (h.hasP2 && ev.siegeCoords.length > 0) {
          if (ev.siegeCoords.length >= 3 || csprngInt(1000) < h.basePopPermille * ev.siegeCoords.length) {
            fsHits++;
            ret += simCamelotSiegeFsFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP3 && ev.joustCoords.length > 0) {
          if (ev.joustCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.85) * ev.joustCoords.length) {
            spHits++;
            ret += simJoustTournamentFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP4 && ev.lairCoords.length > 0) {
          if (ev.lairCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.75) * ev.lairCoords.length) {
            spHits++;
            ret += simDragonLairFast(h, 1, null).total;
          }
        }
      } else if (isIndustrial) {
        const res = resolveIndustrialTumbles(stripsBase, stops, h, 1, 1, false, h.baseEraMult);
        baseWaysSum += res.totalWin;
        ret += res.totalWin;
        if (h.hasP1 && res.bullionCoords.length >= 6) {
          hrHits++;
          ret += simIronFoundryFast(res.bullionCoords.length, h, 1, null).total;
        }
        if (h.hasP2 && res.boilerCoords.length > 0) {
          if (res.boilerCoords.length >= 3 || csprngInt(1000) < h.basePopPermille * res.boilerCoords.length) {
            fsHits++;
            ret += simSteamworksFsFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP3 && res.railCoords.length > 0) {
          if (res.railCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.85) * res.railCoords.length) {
            spHits++;
            ret += simRailRaceFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP4 && res.safeCoords.length > 0) {
          if (res.safeCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.75) * res.safeCoords.length) {
            spHits++;
            ret += simVaultHeistFast(h, 1, null).total;
          }
        }
      } else if (isWwii) {
        const grid = stripsBase.map((st, c) => {
          const L = st.length, s = stops[c];
          return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
        });
        const ev = evaluateWwiiGrid(grid, h, h.baseEraMult, 1);
        baseWaysSum += ev.totalWin;
        ret += ev.totalWin;
        if (h.hasP1 && ev.bondCoords.length >= 6) {
          hrHits++;
          ret += simBattleshipStrikeFast(ev.bondCoords.length, h, 1, null).total;
        }
        if (h.hasP2 && ev.blitzCoords.length > 0) {
          if (ev.blitzCoords.length >= 3 || csprngInt(1000) < h.basePopPermille * ev.blitzCoords.length) {
            fsHits++;
            ret += simAirborneFsFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP3 && ev.convoyCoords.length > 0) {
          if (ev.convoyCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.85) * ev.convoyCoords.length) {
            spHits++;
            ret += simConvoyEscortFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP4 && ev.cipherCoords.length > 0) {
          if (ev.cipherCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.75) * ev.cipherCoords.length) {
            spHits++;
            ret += simEnigmaCipherFast(h, 1, null).total;
          }
        }
      } else if (isApollo) {
        const grid = stripsBase.map((st, c) => {
          const L = st.length, s = stops[c];
          return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
        });
        const ev = evaluateApolloGrid(grid, h, h.baseEraMult, 1);
        baseWaysSum += ev.totalWin;
        ret += ev.totalWin;
        if (h.hasP1 && ev.podCoords.length >= 6) {
          hrHits++;
          ret += simLunarLandingFast(ev.podCoords.length, h, 1, null).total;
        }
        if (h.hasP2 && ev.orbitCoords.length > 0) {
          if (ev.orbitCoords.length >= 3 || csprngInt(1000) < h.basePopPermille * ev.orbitCoords.length) {
            fsHits++;
            ret += simApolloOrbitalFsFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP3 && ev.ascentCoords.length > 0) {
          if (ev.ascentCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.85) * ev.ascentCoords.length) {
            spHits++;
            ret += simRocketAscentFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP4 && ev.descentCoords.length > 0) {
          if (ev.descentCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.75) * ev.descentCoords.length) {
            spHits++;
            ret += simEagleDescentFast(h, 1, null).total;
          }
        }
      } else if (isModern) {
        const { stops: nudgedStops } = applyModernAutoNudge(stripsBase, stops, h, { isFs: false });
        const grid = stripsBase.map((st, c) => {
          const L = st.length, s = nudgedStops[c];
          return [st[s], st[(s + 1) % L], st[(s + 2) % L]];
        });
        const ev = evaluateModernGrid(grid, h, h.baseEraMult, 1, { isFs: false });
        baseWaysSum += ev.totalWin;
        ret += ev.totalWin;
        if (h.hasP1 && ev.orbCoords.length >= 3) {
          hrHits++;
          ret += simDataVaultFast(ev.orbCoords.length, h, 1, null).total;
        }
        if (h.hasP2 && ev.neonCoords.length > 0) {
          if (ev.neonCoords.length >= 3 || csprngInt(1000) < h.basePopPermille * ev.neonCoords.length) {
            fsHits++;
            ret += simSiliconFsFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP3 && ev.elevCoords.length > 0) {
          if (ev.elevCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.85) * ev.elevCoords.length) {
            spHits++;
            ret += simPenthouseElevatorFast(stripsFs, h, 1, null).total;
          }
        }
        if (h.hasP4 && ev.ipoCoords.length > 0) {
          if (ev.ipoCoords.length >= 3 || csprngInt(1000) < Math.round(h.basePopPermille * 0.75) * ev.ipoCoords.length) {
            spHits++;
            ret += simGlobalIpoFast(h, 1, null).total;
          }
        }
      } else {
        const grid = stripsBase.map((st, c) => {
          const L = st.length, s = stops[c];
          return [st[s], st[(s + 1) % L], st[(s + 2) % L], st[(s + 3) % L]];
        });
        const ev = evaluateRomeGrid(grid, h, h.baseEraMult, 1, null);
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
        if (isEgypt) {
          const g = stripsFs.map((s, c) => [s[st[c]], s[(st[c] + 1) % s.length], s[(st[c] + 2) % s.length]]);
          refSum += M.evaluateWaysGrid(g, h.wildMult, 1, 1, h.payMult, 1, 1, 1, 1).totalWin;
        } else if (isGreece) refSum += resolveGreeceCascades(stripsFs, st, h, 1, 1, false).totalWin;
        else if (isNorse) refSum += resolveNorseClusters(stripsFs, st, h, null, 1, false, 1).totalWin;
        else if (isCamelot) {
          const g = stripsFs.map((s, c) => [s[st[c]], s[(st[c] + 1) % s.length], s[(st[c] + 2) % s.length], s[(st[c] + 3) % s.length]]);
          refSum += evaluateCamelotGrid(g, h, 1, 1).totalWin;
        } else if (isIndustrial) {
          refSum += resolveIndustrialTumbles(stripsFs, st, h, 1, 1, false, 1).totalWin;
        } else if (isWwii) {
          const g = stripsFs.map((s, c) => [s[st[c]], s[(st[c] + 1) % s.length], s[(st[c] + 2) % s.length], s[(st[c] + 3) % s.length]]);
          refSum += evaluateWwiiGrid(g, h, 1, 1).totalWin;
        } else if (isApollo) {
          const g = stripsFs.map((s, c) => [s[st[c]], s[(st[c] + 1) % s.length], s[(st[c] + 2) % s.length], s[(st[c] + 3) % s.length]]);
          refSum += evaluateApolloGrid(g, h, 1, 1).totalWin;
        } else if (isModern) {
          const g = stripsFs.map((s, c) => [s[st[c]], s[(st[c] + 1) % s.length], s[(st[c] + 2) % s.length]]);
          refSum += evaluateModernGrid(g, h, 1, 1, { isFs: false }).totalWin;
        } else {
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
      const stroke = eraId === 'greece' ? '#395575' : eraId === 'norse' ? '#3a6678' : eraId === 'camelot' ? '#5e4b3c' : eraId === 'industrial' ? '#7a5a3a' : eraId === 'wwii' ? '#4a644e' : eraId === 'apollo' ? '#365884' : eraId === 'modern' ? '#38bdf8' : '#63413a';
      const fill = eraId === 'greece' ? '#0e1622' : eraId === 'norse' ? '#0b1822' : eraId === 'camelot' ? '#191412' : eraId === 'industrial' ? '#1a1410' : eraId === 'wwii' ? '#121914' : eraId === 'apollo' ? '#091220' : eraId === 'modern' ? '#0d1526' : '#1a1110';
      return `<svg viewBox="0 0 100 100"><polygon points="22,14 78,14 86,22 86,78 78,86 22,86 14,78 14,22" fill="${fill}" stroke="${stroke}" stroke-width="2" opacity="0.7"/><polygon points="50,34 62,50 50,66 38,50" fill="none" stroke="${stroke}" stroke-width="1.8" opacity="0.45"/></svg>`;
    }

    if (eraId === 'modern') {
      switch (sym) {
        case 'QUANTUM':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="16" fill="#0d172a" stroke="#38bdf8" stroke-width="2.8"/><g stroke="#a78bfa" stroke-width="2.4" stroke-linecap="round"><line x1="30" y1="14" x2="30" y2="26"/><line x1="50" y1="14" x2="50" y2="26"/><line x1="70" y1="14" x2="70" y2="26"/><line x1="30" y1="74" x2="30" y2="86"/><line x1="50" y1="74" x2="50" y2="86"/><line x1="70" y1="74" x2="70" y2="86"/><line x1="14" y1="30" x2="26" y2="30"/><line x1="14" y1="50" x2="26" y2="50"/><line x1="14" y1="70" x2="26" y2="70"/><line x1="74" y1="30" x2="86" y2="30"/><line x1="74" y1="50" x2="86" y2="50"/><line x1="74" y1="70" x2="86" y2="70"/></g><rect x="26" y="26" width="48" height="48" rx="8" fill="#1e293b" stroke="#7dd3fc" stroke-width="2.5"/><polygon points="50,32 68,50 50,68 32,50" fill="#38bdf8" opacity="0.28" stroke="#a78bfa" stroke-width="2"/><circle cx="50" cy="50" r="10" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2"/><circle cx="50" cy="50" r="4" fill="#ffffff"/></svg>`;
        case 'SUPERCAR':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="43" fill="#0f172a" stroke="#a78bfa" stroke-width="2.6"/><path d="M12,60 L22,48 L38,38 L66,38 L82,49 L90,56 L86,64 L14,64 Z" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2" stroke-linejoin="round"/><path d="M36,41 L64,41 L74,49 L30,49 Z" fill="#0f172a" stroke="#a78bfa" stroke-width="1.6"/><circle cx="28" cy="64" r="10" fill="#1e293b" stroke="#7dd3fc" stroke-width="2.6"/><circle cx="28" cy="64" r="4" fill="#a78bfa"/><circle cx="72" cy="64" r="10" fill="#1e293b" stroke="#7dd3fc" stroke-width="2.6"/><circle cx="72" cy="64" r="4" fill="#a78bfa"/><line x1="82" y1="53" x2="88" y2="53" stroke="#ffe484" stroke-width="3" stroke-linecap="round"/><line x1="12" y1="56" x2="18" y2="56" stroke="#f472b6" stroke-width="3" stroke-linecap="round"/></svg>`;
        case 'VR_HEAD':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#14182c" stroke="#c084fc" stroke-width="2.6"/><path d="M18,52 C18,32 30,24 50,24 C70,24 82,32 82,52" fill="none" stroke="#94a3b8" stroke-width="6"/><rect x="16" y="42" width="68" height="30" rx="14" fill="#1e293b" stroke="#7dd3fc" stroke-width="2.6"/><rect x="24" y="48" width="52" height="18" rx="9" fill="#0f172a" stroke="#a78bfa" stroke-width="1.8"/><ellipse cx="38" cy="57" rx="8" ry="5" fill="#38bdf8" opacity="0.85"/><ellipse cx="62" cy="57" rx="8" ry="5" fill="#c084fc" opacity="0.85"/><circle cx="36" cy="55" r="2" fill="#ffffff"/><circle cx="60" cy="55" r="2" fill="#ffffff"/></svg>`;
        case 'PHONE':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#0f172a" stroke="#7dd3fc" stroke-width="2.4"/><rect x="30" y="14" width="40" height="72" rx="8" fill="#1e293b" stroke="#e2e8f0" stroke-width="2.5"/><rect x="34" y="20" width="32" height="58" rx="4" fill="#0c2640" stroke="#38bdf8" stroke-width="1.6"/><rect x="42" y="22" width="16" height="4" rx="2" fill="#0f172a"/><circle cx="43" cy="38" r="4" fill="#38bdf8"/><circle cx="57" cy="38" r="4" fill="#a78bfa"/><circle cx="43" cy="52" r="4" fill="#34d399"/><circle cx="57" cy="52" r="4" fill="#fbbf24"/><rect x="39" y="64" width="22" height="6" rx="3" fill="#38bdf8" opacity="0.7"/></svg>`;
        case 'DRONE':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#0f1a2c" stroke="#34d399" stroke-width="2.4"/><line x1="24" y1="28" x2="76" y2="72" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/><line x1="76" y1="28" x2="24" y2="72" stroke="#94a3b8" stroke-width="4" stroke-linecap="round"/><ellipse cx="24" cy="28" rx="14" ry="5" fill="none" stroke="#38bdf8" stroke-width="2.6"/><ellipse cx="76" cy="28" rx="14" ry="5" fill="none" stroke="#38bdf8" stroke-width="2.6"/><ellipse cx="24" cy="72" rx="14" ry="5" fill="none" stroke="#34d399" stroke-width="2.6"/><ellipse cx="76" cy="72" rx="14" ry="5" fill="none" stroke="#34d399" stroke-width="2.6"/><rect x="38" y="38" width="24" height="24" rx="7" fill="#1e293b" stroke="#e2e8f0" stroke-width="2.2"/><circle cx="50" cy="50" r="6" fill="#34d399"/></svg>`;
        case 'DISH':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#0d1726" stroke="#60a5fa" stroke-width="2.4"/><line x1="48" y1="62" x2="48" y2="82" stroke="#94a3b8" stroke-width="4"/><line x1="34" y1="82" x2="62" y2="82" stroke="#cbd5e1" stroke-width="4" stroke-linecap="round"/><path d="M22,42 Q40,78 72,56 Z" fill="#cbd5e1" stroke="#38bdf8" stroke-width="2.4" stroke-linejoin="round"/><line x1="44" y1="54" x2="64" y2="30" stroke="#e2e8f0" stroke-width="2.6"/><circle cx="64" cy="30" r="4" fill="#38bdf8"/><path d="M72,22 A18,18 0 0,1 80,38" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-linecap="round"/><path d="M78,16 A26,26 0 0,1 88,42" fill="none" stroke="#a78bfa" stroke-width="2" stroke-linecap="round"/></svg>`;
        case 'FIBER':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#0f172a" stroke="#818cf8" stroke-width="2.4"/><path d="M20,76 C36,54 44,44 50,24 M34,78 C44,58 48,46 50,24 M50,80 L50,24 M66,78 C56,58 52,46 50,24 M80,76 C64,54 56,44 50,24" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round"/><circle cx="20" cy="76" r="4" fill="#a78bfa"/><circle cx="34" cy="78" r="4" fill="#38bdf8"/><circle cx="50" cy="80" r="4.5" fill="#34d399"/><circle cx="66" cy="78" r="4" fill="#38bdf8"/><circle cx="80" cy="76" r="4" fill="#a78bfa"/><circle cx="50" cy="24" r="7" fill="#e0f2fe" stroke="#38bdf8" stroke-width="2.2"/></svg>`;
        case 'W_M':
        case 'GW_M': {
          const isG = sym === 'GW_M';
          const lbl = duelMult ? `WILD ${duelMult}×` : (isG ? 'GOLD 2×' : '2×–5×');
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="16" fill="${isG ? 'url(#gGoldenWild)' : '#1e293b'}" stroke="${isG ? '#fff4b8' : '#38bdf8'}" stroke-width="3.2"/><polygon points="50,16 74,40 50,64 26,40" fill="${isG ? '#3b1c04' : '#0f172a'}" stroke="${isG ? '#ffe484' : '#a78bfa'}" stroke-width="2.6"/><text x="50" y="48" text-anchor="middle" fill="${isG ? '#ffe89e' : '#38bdf8'}" font-family="system-ui,sans-serif" font-weight="900" font-size="24">W</text><rect x="10" y="66" width="80" height="22" rx="6" fill="#091020" stroke="${isG ? '#ffe484' : '#38bdf8'}" stroke-width="2"/><text x="50" y="81" text-anchor="middle" fill="${isG ? '#ffe89e' : '#e0f2fe'}" font-family="system-ui,sans-serif" font-weight="900" font-size="11">${lbl}</text></svg>`;
        }
        case 'DATA_ORB':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="43" fill="#0c192c" stroke="#38bdf8" stroke-width="3"/><circle cx="50" cy="50" r="34" fill="#172554" stroke="#a78bfa" stroke-width="2.4" stroke-dasharray="6 4"/><circle cx="50" cy="50" r="21" fill="#38bdf8" stroke="#e0f2fe" stroke-width="2.4"/><path d="M36,50 L64,50 M50,36 L50,64" stroke="#0f172a" stroke-width="2.6"/><circle cx="50" cy="50" r="6" fill="#ffffff"/></svg>`;
        case 'NEON_FS':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="16" fill="#171436" stroke="#c084fc" stroke-width="3"/><polygon points="54,14 28,50 48,50 40,68 72,36 52,36" fill="#38bdf8" stroke="#e0f2fe" stroke-width="1.8"/><rect x="10" y="66" width="80" height="22" rx="6" fill="#0b0820" stroke="#c084fc" stroke-width="1.8"/><text x="50" y="81" text-anchor="middle" fill="#e9d5ff" font-family="system-ui,sans-serif" font-weight="900" font-size="11">OVERCLK</text></svg>`;
        case 'ELEV_SC':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="16" fill="#0e2a28" stroke="#34d399" stroke-width="3"/><rect x="26" y="16" width="48" height="46" rx="5" fill="#0f172a" stroke="#6ee7b7" stroke-width="2.2"/><line x1="50" y1="16" x2="50" y2="62" stroke="#34d399" stroke-width="2"/><polygon points="50,24 62,38 38,38" fill="#34d399"/><rect x="10" y="66" width="80" height="22" rx="6" fill="#071a18" stroke="#34d399" stroke-width="1.8"/><text x="50" y="81" text-anchor="middle" fill="#a7f3d0" font-family="system-ui,sans-serif" font-weight="900" font-size="11">PENTHS</text></svg>`;
        case 'IPO_SC':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="16" fill="#2c1d0a" stroke="#ffe484" stroke-width="3"/><path d="M50,18 C36,18 30,30 30,44 L24,56 L76,56 L70,44 C70,30 64,18 50,18 Z" fill="url(#gGoldSun)" stroke="#fff4b8" stroke-width="2"/><circle cx="50" cy="60" r="5" fill="#ffe484"/><rect x="10" y="66" width="80" height="22" rx="6" fill="#1a1104" stroke="#ffe484" stroke-width="1.8"/><text x="50" y="81" text-anchor="middle" fill="#ffe89e" font-family="system-ui,sans-serif" font-weight="900" font-size="11">IPO BELL</text></svg>`;
      }
    }

    if (eraId === 'apollo') {
      switch (sym) {
        case 'SATURN':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="#081326" stroke="#ffe484" stroke-width="2.6"/><circle cx="22" cy="24" r="1.8" fill="#8cf8ff"/><circle cx="78" cy="28" r="2" fill="#ffe89e"/><circle cx="76" cy="72" r="1.6" fill="#5cf5a4"/><polygon points="50,8 57,26 43,26" fill="#eef6ff" stroke="#5c789c" stroke-width="1.6"/><rect x="43" y="26" width="14" height="40" fill="#f4f8ff" stroke="#3c5270" stroke-width="1.6"/><rect x="43" y="34" width="14" height="6" fill="#182234"/><rect x="43" y="52" width="14" height="7" fill="#182234"/><polygon points="43,54 31,72 43,66" fill="#d4dee8" stroke="#5c789c" stroke-width="1.4"/><polygon points="57,54 69,72 57,66" fill="#d4dee8" stroke="#5c789c" stroke-width="1.4"/><polygon points="44,66 56,66 50,90" fill="#ff9e2c"/><polygon points="47,66 53,66 50,83" fill="#fff4a8"/></svg>`;
        case 'LANDER':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="43" fill="#0b182c" stroke="#f6c854" stroke-width="2.4"/><polygon points="34,26 66,26 72,46 28,46" fill="#c8d6e6" stroke="#3a4c64" stroke-width="2"/><rect x="30" y="46" width="40" height="18" rx="3" fill="url(#gGoldSun)" stroke="#6e4406" stroke-width="2"/><polygon points="42,32 58,32 55,40 45,40" fill="#102840" stroke="#78e8ff" stroke-width="1.6"/><line x1="32" y1="64" x2="18" y2="82" stroke="#dce6f2" stroke-width="3" stroke-linecap="round"/><line x1="68" y1="64" x2="82" y2="82" stroke="#dce6f2" stroke-width="3" stroke-linecap="round"/><line x1="50" y1="64" x2="50" y2="82" stroke="#dce6f2" stroke-width="2.6"/><ellipse cx="18" cy="83" rx="6" ry="2.6" fill="#f6c854"/><ellipse cx="82" cy="83" rx="6" ry="2.6" fill="#f6c854"/><ellipse cx="50" cy="83" rx="6" ry="2.6" fill="#f6c854"/></svg>`;
        case 'ASTRONAUT':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="43" fill="#0c1c34" stroke="#78e8ff" stroke-width="2.4"/><path d="M24,84 C26,64 36,56 50,56 C64,56 74,64 76,84 Z" fill="#e8f2fc" stroke="#4a6484" stroke-width="2.2"/><rect x="40" y="64" width="20" height="12" rx="3" fill="#243854" stroke="#ffe484" stroke-width="1.6"/><circle cx="46" cy="70" r="2.2" fill="#5cf5a4"/><circle cx="54" cy="70" r="2.2" fill="#ff7075"/><circle cx="50" cy="36" r="21" fill="#eef6ff" stroke="#5c789c" stroke-width="2.4"/><ellipse cx="50" cy="37" rx="14" ry="11" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/><path d="M40,33 Q47,29 56,33" fill="none" stroke="#fffbe0" stroke-width="2.4" stroke-linecap="round"/></svg>`;
        case 'CAPSULE':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#0a1628" stroke="#9ec4e8" stroke-width="2.4"/><polygon points="50,16 74,56 26,56" fill="#d4e2f0" stroke="#4a6484" stroke-width="2.2"/><rect x="32" y="56" width="36" height="16" rx="3" fill="#647892" stroke="#dce8f4" stroke-width="1.8"/><polygon points="40,72 60,72 56,84 44,84" fill="#3a4658" stroke="#ffe484" stroke-width="1.6"/><circle cx="50" cy="38" r="6" fill="#0e2a4a" stroke="#78e8ff" stroke-width="2"/></svg>`;
        case 'SATELLITE':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#091526" stroke="#5cf5a4" stroke-width="2.2"/><rect x="10" y="38" width="24" height="24" rx="2" fill="#184a82" stroke="#78e8ff" stroke-width="2"/><rect x="66" y="38" width="24" height="24" rx="2" fill="#184a82" stroke="#78e8ff" stroke-width="2"/><line x1="22" y1="38" x2="22" y2="62" stroke="#78e8ff" stroke-width="1.4"/><line x1="78" y1="38" x2="78" y2="62" stroke="#78e8ff" stroke-width="1.4"/><rect x="38" y="34" width="24" height="32" rx="4" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/><path d="M38,24 Q50,14 62,24" fill="none" stroke="#5cf5a4" stroke-width="2.6" stroke-linecap="round"/><circle cx="50" cy="24" r="3" fill="#5cf5a4"/></svg>`;
        case 'ROVER':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="41" fill="#121c2c" stroke="#c8d8e8" stroke-width="2.2"/><rect x="22" y="48" width="56" height="14" rx="3" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/><path d="M28,48 L36,30 L48,30 L48,48" fill="none" stroke="#dce8f4" stroke-width="2.8"/><circle cx="64" cy="32" r="10" fill="none" stroke="#ffe484" stroke-width="2.4"/><line x1="64" y1="42" x2="64" y2="48" stroke="#dce8f4" stroke-width="2.4"/><circle cx="30" cy="68" r="9" fill="#2c384a" stroke="#dce8f4" stroke-width="2.4"/><circle cx="70" cy="68" r="9" fill="#2c384a" stroke="#dce8f4" stroke-width="2.4"/></svg>`;
        case 'CONSOLE':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="41" fill="#081422" stroke="#5cf5a4" stroke-width="2.2"/><rect x="18" y="24" width="64" height="42" rx="6" fill="#1c2a3a" stroke="#9eb8d2" stroke-width="2.4"/><rect x="24" y="30" width="52" height="30" rx="3" fill="#062218" stroke="#5cf5a4" stroke-width="1.6"/><path d="M28,52 Q44,34 72,38" fill="none" stroke="#5cf5a4" stroke-width="2.4"/><circle cx="70" cy="38" r="3" fill="#ffe484"/><rect x="26" y="70" width="48" height="10" rx="3" fill="#3a4c62" stroke="#9eb8d2" stroke-width="1.6"/></svg>`;
        case 'HELMET':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#0c182a" stroke="#78b8e8" stroke-width="2.2"/><circle cx="50" cy="50" r="28" fill="#eef6ff" stroke="#4a6484" stroke-width="2.6"/><ellipse cx="50" cy="52" rx="19" ry="15" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.2"/><path d="M36,46 Q48,40 62,46" fill="none" stroke="#fffbe0" stroke-width="2.6" stroke-linecap="round"/></svg>`;
        case 'PATCH':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="#10244a" stroke="#ffe484" stroke-width="3"/><circle cx="50" cy="50" r="30" fill="none" stroke="#78e8ff" stroke-width="1.4" stroke-dasharray="4 3"/><polygon points="50,24 56,42 74,42 60,52 65,70 50,59 35,70 40,52 26,42 44,42" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.6"/></svg>`;
        case 'SPLIT_BOOST': {
          const sLbl = duelMult ? `${duelMult}× WAYS` : 'SPLIT';
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="#0b2438" stroke="#5cf5a4" stroke-width="3"/><path d="M24,38 L50,18 L76,38 M24,52 L50,32 L76,52" fill="none" stroke="#78f5ff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><rect x="12" y="64" width="76" height="22" rx="6" fill="#061422" stroke="#5cf5a4" stroke-width="2"/><text x="50" y="79" text-anchor="middle" fill="#8cffc8" font-family="monospace" font-weight="900" font-size="13">${sLbl}</text></svg>`;
        }
        case 'W_A':
        case 'GW_A': {
          const isG = sym === 'GW_A';
          const lbl = duelMult ? `ORBIT ${duelMult}×` : (isG ? 'APOLLO 2×' : 'ORBIT WILD');
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="${isG ? 'url(#gGoldenWild)' : '#12365c'}" stroke="#ffe89e" stroke-width="3"/><ellipse cx="50" cy="42" rx="30" ry="11" fill="none" stroke="#78f5ff" stroke-width="3" transform="rotate(-18 50 42)"/><circle cx="50" cy="42" r="14" fill="url(#gGoldSun)" stroke="#fff8cc" stroke-width="2.4"/><rect x="8" y="66" width="84" height="22" rx="5" fill="#071222" stroke="#ffe484" stroke-width="1.8"/><text x="50" y="81" text-anchor="middle" fill="#ffe794" font-family="Georgia,serif" font-weight="900" font-size="11">${lbl}</text></svg>`;
        }
        case 'LUNAR_POD':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="43" fill="url(#gOrbCore)" stroke="#fff4b8" stroke-width="3"/><polygon points="50,18 68,46 62,64 38,64 32,46" fill="#eef6ff" stroke="#5c3605" stroke-width="2"/><circle cx="50" cy="42" r="9" fill="#0b2442" stroke="#78e8ff" stroke-width="2"/><rect x="34" y="64" width="32" height="8" rx="3" fill="#d48c20" stroke="#5c3605" stroke-width="1.5"/></svg>`;
        case 'ORBIT_FS':
          return `<svg viewBox="0 0 100 100"><rect x="9" y="9" width="82" height="82" rx="16" fill="#0b264a" stroke="#78e8ff" stroke-width="3"/><circle cx="50" cy="40" r="18" fill="#184a82" stroke="#78e8ff" stroke-width="2"/><ellipse cx="50" cy="40" rx="34" ry="12" fill="none" stroke="#ffe484" stroke-width="2.6" transform="rotate(-15 50 40)"/><rect x="10" y="66" width="80" height="20" rx="5" fill="#051328" stroke="#78e8ff" stroke-width="1.6"/><text x="50" y="80" text-anchor="middle" fill="#b8f4ff" font-family="Georgia,serif" font-weight="800" font-size="11">ORBIT FS</text></svg>`;
        case 'ROCKET_STG':
          return `<svg viewBox="0 0 100 100"><rect x="9" y="9" width="82" height="82" rx="16" fill="#103828" stroke="#5cf5a4" stroke-width="3"/><polygon points="50,14 60,36 56,58 44,58 40,36" fill="#eef6ff" stroke="#5cf5a4" stroke-width="2"/><polygon points="44,58 56,58 50,70" fill="#ff9e2c"/><rect x="10" y="68" width="80" height="19" rx="5" fill="#061e14" stroke="#5cf5a4" stroke-width="1.6"/><text x="50" y="81" text-anchor="middle" fill="#a8ffd6" font-family="Georgia,serif" font-weight="800" font-size="11">ASCENT</text></svg>`;
        case 'EAGLE_PAD':
          return `<svg viewBox="0 0 100 100"><rect x="9" y="9" width="82" height="82" rx="16" fill="#3a1c0a" stroke="#ffe484" stroke-width="3"/><polygon points="34,26 66,26 70,52 30,52" fill="url(#gGoldSun)" stroke="#fff4b8" stroke-width="2"/><line x1="34" y1="52" x2="22" y2="66" stroke="#eef6ff" stroke-width="3"/><line x1="66" y1="52" x2="78" y2="66" stroke="#eef6ff" stroke-width="3"/><rect x="10" y="68" width="80" height="19" rx="5" fill="#200d04" stroke="#ffe484" stroke-width="1.6"/><text x="50" y="81" text-anchor="middle" fill="#ffe89e" font-family="Georgia,serif" font-weight="800" font-size="11">DESCENT</text></svg>`;
      }
    }

    if (eraId === 'wwii') {
      switch (sym) {
        case 'SPITFIRE':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#132620" stroke="#9cf5a4" stroke-width="2.8"/><path d="M50,12 L56,34 L86,44 L86,52 L56,50 L54,74 L68,82 L68,87 L50,83 L32,87 L32,82 L46,74 L44,50 L14,52 L14,44 L44,34 Z" fill="#829e88" stroke="#e4f5e8" stroke-width="2" stroke-linejoin="round"/><ellipse cx="50" cy="44" rx="4.5" ry="9" fill="#7cf2ff" stroke="#182e24" stroke-width="1.4"/><circle cx="28" cy="47" r="4.5" fill="#1d4ea8" stroke="#fff" stroke-width="1.2"/><circle cx="28" cy="47" r="2" fill="#d92b32"/><circle cx="72" cy="47" r="4.5" fill="#1d4ea8" stroke="#fff" stroke-width="1.2"/><circle cx="72" cy="47" r="2" fill="#d92b32"/><line x1="40" y1="15" x2="60" y2="15" stroke="#ffe484" stroke-width="2.8" stroke-linecap="round"/></svg>`;
        case 'BATTLESHIP':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#0d1e2e" stroke="#82d8ff" stroke-width="2.8"/><path d="M12,72 Q30,66 50,72 Q70,78 88,72 L88,82 L12,82 Z" fill="#1c4c70" opacity="0.85"/><polygon points="14,62 86,62 78,74 22,74" fill="#6e7e8c" stroke="#dce8f2" stroke-width="2" stroke-linejoin="round"/><rect x="34" y="42" width="32" height="20" rx="2" fill="#8494a3" stroke="#dce8f2" stroke-width="1.8"/><rect x="44" y="28" width="12" height="14" fill="#5e6e7c" stroke="#ffe484" stroke-width="1.5"/><line x1="50" y1="16" x2="50" y2="28" stroke="#ffe484" stroke-width="2.4"/><line x1="42" y1="22" x2="58" y2="22" stroke="#ffe484" stroke-width="2"/><line x1="22" y1="54" x2="36" y2="48" stroke="#ffe484" stroke-width="3.2" stroke-linecap="round"/><line x1="78" y1="54" x2="64" y2="48" stroke="#ffe484" stroke-width="3.2" stroke-linecap="round"/></svg>`;
        case 'SHERMAN':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#1b2416" stroke="#c8d88a" stroke-width="2.8"/><rect x="20" y="56" width="60" height="18" rx="9" fill="#2e3628" stroke="#9eb87a" stroke-width="2.4"/><g fill="#6d7c58" stroke="#dce8b8" stroke-width="1.2"><circle cx="30" cy="65" r="5"/><circle cx="43" cy="65" r="5"/><circle cx="57" cy="65" r="5"/><circle cx="70" cy="65" r="5"/></g><polygon points="24,56 32,44 70,44 76,56" fill="#4f633e" stroke="#dce8b8" stroke-width="2"/><path d="M36,44 Q38,30 50,30 Q62,30 64,44 Z" fill="#5e754a" stroke="#dce8b8" stroke-width="2"/><line x1="60" y1="36" x2="88" y2="32" stroke="#dce8b8" stroke-width="4.5" stroke-linecap="round"/><polygon points="50,34 52,38 56,38 53,40 54,44 50,41 46,44 47,40 44,38 48,38" fill="#ffffff"/></svg>`;
        case 'RADAR':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#082418" stroke="#5cf59b" stroke-width="2.8"/><circle cx="50" cy="50" r="30" fill="none" stroke="#2cb86b" stroke-width="1.6"/><circle cx="50" cy="50" r="18" fill="none" stroke="#2cb86b" stroke-width="1.4"/><line x1="50" y1="12" x2="50" y2="88" stroke="#2cb86b" stroke-width="1.4"/><line x1="12" y1="50" x2="88" y2="50" stroke="#2cb86b" stroke-width="1.4"/><path d="M50,50 L74,24 A34,34 0 0,1 84,50 Z" fill="#5cf59b" opacity="0.45"/><line x1="50" y1="50" x2="74" y2="24" stroke="#b8ffd4" stroke-width="3" stroke-linecap="round"/><circle cx="64" cy="36" r="4" fill="#ffe866"/><circle cx="36" cy="62" r="3" fill="#5cf59b"/></svg>`;
        case 'ENIGMA':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#1e1b18" stroke="#f0be64" stroke-width="2.6"/><rect x="20" y="22" width="60" height="58" rx="6" fill="#4f3722" stroke="#ffe484" stroke-width="2.2"/><rect x="28" y="28" width="12" height="18" rx="2" fill="#d8c89e" stroke="#2b1a0c" stroke-width="1.4"/><rect x="44" y="28" width="12" height="18" rx="2" fill="#d8c89e" stroke="#2b1a0c" stroke-width="1.4"/><rect x="60" y="28" width="12" height="18" rx="2" fill="#d8c89e" stroke="#2b1a0c" stroke-width="1.4"/><g fill="#ffe878"><circle cx="32" cy="56" r="3.5"/><circle cx="44" cy="56" r="3.5"/><circle cx="56" cy="56" r="3.5"/><circle cx="68" cy="56" r="3.5"/></g><g fill="#dce4ec"><circle cx="36" cy="68" r="3"/><circle cx="50" cy="68" r="3"/><circle cx="64" cy="68" r="3"/></g></svg>`;
        case 'MEDAL':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#1e162e" stroke="#ffe484" stroke-width="2.6"/><rect x="34" y="14" width="32" height="24" fill="#1d4ea8" stroke="#ffe484" stroke-width="1.6"/><rect x="45" y="14" width="10" height="24" fill="#d92b32"/><polygon points="50,36 58,52 76,54 62,66 66,84 50,74 34,84 38,66 24,54 42,52" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2" stroke-linejoin="round"/><circle cx="50" cy="60" r="7" fill="#fff4b8"/></svg>`;
        case 'COMPASS':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="#1c2b22" stroke="#f0be64" stroke-width="3"/><circle cx="50" cy="50" r="30" fill="#101a14" stroke="#8ad49c" stroke-width="1.6"/><polygon points="50,20 57,50 50,46 43,50" fill="#e03a3e"/><polygon points="50,80 57,50 50,54 43,50" fill="#dce8f2"/><circle cx="50" cy="50" r="4.5" fill="url(#gGoldSun)"/></svg>`;
        case 'RADIO':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#18221a" stroke="#9ec494" stroke-width="2.4"/><line x1="68" y1="12" x2="68" y2="34" stroke="#ffe484" stroke-width="2.6" stroke-linecap="round"/><rect x="24" y="34" width="52" height="44" rx="5" fill="#465942" stroke="#dce8c8" stroke-width="2.2"/><rect x="30" y="42" width="26" height="16" rx="2" fill="#14291b" stroke="#5cf59b" stroke-width="1.4"/><path d="M33,50 L39,46 L44,54 L53,48" fill="none" stroke="#5cf59b" stroke-width="2"/><circle cx="66" cy="48" r="5" fill="url(#gGoldSun)"/><circle cx="66" cy="64" r="5" fill="url(#gGoldSun)"/><line x1="30" y1="66" x2="54" y2="66" stroke="#dce8c8" stroke-width="2.4"/></svg>`;
        case 'DOG_TAGS':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="#1a2228" stroke="#a6b8c4" stroke-width="2.6"/><path d="M36,18 Q50,8 64,18" fill="none" stroke="#ffe484" stroke-width="2.4" stroke-dasharray="3 2"/><rect x="24" y="26" width="34" height="50" rx="14" transform="rotate(-10 41 51)" fill="#7e8e9c" stroke="#dce8f2" stroke-width="2"/><rect x="42" y="28" width="34" height="50" rx="14" transform="rotate(10 59 53)" fill="#9eb0bf" stroke="#ffffff" stroke-width="2"/><line x1="48" y1="48" x2="66" y2="51" stroke="#24303a" stroke-width="2.2"/><line x1="46" y1="58" x2="64" y2="61" stroke="#24303a" stroke-width="2.2"/></svg>`;
        case 'W_W':
        case 'GW_W': {
          const isG = sym === 'GW_W';
          const lbl = isG ? `ALLIED ${Math.round(wildMult * 2)}×` : 'PARATROOP';
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="${isG ? 'url(#gGoldenWild)' : '#1a422c'}" stroke="#9cf5a4" stroke-width="3"/><path d="M22,42 A28,24 0 0,1 78,42 Z" fill="#eef6ea" stroke="#244230" stroke-width="2"/><line x1="28" y1="42" x2="50" y2="60" stroke="#ffe484" stroke-width="1.8"/><line x1="50" y1="42" x2="50" y2="60" stroke="#ffe484" stroke-width="1.8"/><line x1="72" y1="42" x2="50" y2="60" stroke="#ffe484" stroke-width="1.8"/><circle cx="50" cy="60" r="5" fill="#ffe484" stroke="#182e20" stroke-width="1.5"/><rect x="8" y="68" width="84" height="22" rx="5" fill="#0d2216" stroke="#9cf5a4" stroke-width="1.8"/><text x="50" y="83" text-anchor="middle" fill="#ffe794" font-family="Georgia,serif" font-weight="800" font-size="11">${lbl}</text></svg>`;
        }
        case 'BOND':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="39" fill="none" stroke="#ffcf54" stroke-width="2.6" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="33" fill="#183324" stroke="#ffe89e" stroke-width="2.8"/><polygon points="50,22 56,36 72,38 60,48 63,62 50,54 37,62 40,48 28,38 44,36" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.6"/><text x="50" y="74" text-anchor="middle" fill="#ffe89e" font-family="Georgia,serif" font-weight="900" font-size="12">BOND</text></svg>`;
        case 'BLITZ_FS':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="#163b26" stroke="#9cf5a4" stroke-width="2.8"/><path d="M16,38 L44,44 L44,54 L20,48 Z M84,38 L56,44 L56,54 L80,48 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.6"/><path d="M36,36 A14,12 0 0,1 64,36 Z" fill="#eef6ea" stroke="#ffe484" stroke-width="1.6"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#0b2416" stroke="#9cf5a4" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="11">AIRBORNE</text></svg>`;
        case 'CONVOY':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="#102c48" stroke="#82d8ff" stroke-width="2.8"/><polygon points="18,52 82,52 74,62 26,62" fill="#b8cce0" stroke="#fff" stroke-width="1.8"/><rect x="38" y="34" width="24" height="18" fill="#82a4c4" stroke="#fff" stroke-width="1.6"/><rect x="46" y="22" width="8" height="12" fill="#ffe484"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#081a30" stroke="#82d8ff" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="11">CONVOY</text></svg>`;
        default:
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="#2e2414" stroke="#ffe484" stroke-width="2.8"/><circle cx="50" cy="40" r="20" fill="#1a140c" stroke="#ffe484" stroke-width="3" stroke-dasharray="6 4"/><circle cx="50" cy="40" r="10" fill="url(#gGoldSun)"/><text x="50" y="45" text-anchor="middle" fill="#241608" font-family="Georgia,serif" font-weight="900" font-size="12">E</text><rect x="10" y="70" width="80" height="20" rx="5" fill="#1f180b" stroke="#ffe484" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="11">ENIGMA</text></svg>`;
      }
    }

    if (eraId === 'industrial') {
      switch (sym) {
        case 'LOCO':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#2c160c" stroke="#f6c854" stroke-width="3"/><circle cx="30" cy="24" r="7" fill="#d8e2ec" opacity="0.72"/><circle cx="42" cy="18" r="9" fill="#eef4fa" opacity="0.62"/><rect x="24" y="28" width="11" height="18" rx="2" fill="#3a322c" stroke="#f6c854" stroke-width="1.6"/><rect x="20" y="42" width="46" height="24" rx="5" fill="#241e1b" stroke="#e09a42" stroke-width="2.2"/><rect x="54" y="30" width="24" height="36" rx="3" fill="#8f241c" stroke="#f6c854" stroke-width="2"/><rect x="60" y="36" width="12" height="11" rx="2" fill="#ffdf78" stroke="#5c2804" stroke-width="1.4"/><polygon points="10,66 22,52 22,66" fill="#d48a34" stroke="#ffe484" stroke-width="1.6"/><line x1="20" y1="52" x2="54" y2="52" stroke="#f6c854" stroke-width="2.4"/><circle cx="30" cy="70" r="8" fill="#5c3a14" stroke="#f6c854" stroke-width="2.4"/><circle cx="49" cy="70" r="9" fill="#5c3a14" stroke="#f6c854" stroke-width="2.4"/><circle cx="69" cy="70" r="9" fill="#5c3a14" stroke="#f6c854" stroke-width="2.4"/><line x1="30" y1="70" x2="69" y2="70" stroke="#ffe484" stroke-width="2.6"/></svg>`;
        case 'FACTORY':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#26140e" stroke="#e09446" stroke-width="2.8"/><circle cx="32" cy="20" r="7" fill="#c7d0da" opacity="0.65"/><circle cx="56" cy="18" r="8" fill="#d8e0e8" opacity="0.6"/><rect x="24" y="24" width="10" height="30" fill="#593a28" stroke="#f0b65c" stroke-width="1.6"/><rect x="46" y="22" width="11" height="32" fill="#593a28" stroke="#f0b65c" stroke-width="1.6"/><polygon points="16,52 38,38 38,52 60,38 60,52 84,38 84,78 16,78" fill="#8a3c22" stroke="#f6c854" stroke-width="2" stroke-linejoin="round"/><rect x="24" y="58" width="10" height="12" rx="1.5" fill="#ffcf54"/><rect x="45" y="58" width="10" height="12" rx="1.5" fill="#ffcf54"/><rect x="66" y="58" width="10" height="12" rx="1.5" fill="#ffcf54"/></svg>`;
        case 'DYNAMO':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#102230" stroke="#78e8ff" stroke-width="2.8"/><rect x="26" y="68" width="48" height="12" rx="3" fill="#5c3c1e" stroke="#f6c854" stroke-width="1.8"/><rect x="34" y="34" width="32" height="34" rx="4" fill="#b86b28" stroke="#ffe484" stroke-width="2"/><line x1="34" y1="42" x2="66" y2="42" stroke="#ffe484" stroke-width="2.4"/><line x1="34" y1="50" x2="66" y2="50" stroke="#ffe484" stroke-width="2.4"/><line x1="34" y1="58" x2="66" y2="58" stroke="#ffe484" stroke-width="2.4"/><circle cx="50" cy="24" r="10" fill="url(#gGoldSun)" stroke="#fff6cc" stroke-width="2"/><path d="M18,26 L34,24 L26,34 M82,26 L66,24 L74,34 M50,14 L46,8 L54,8" fill="none" stroke="#7cf2ff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        case 'AIRSHIP':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#1e1c2e" stroke="#f0be64" stroke-width="2.8"/><ellipse cx="50" cy="40" rx="34" ry="18" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.2"/><path d="M18,40 L82,40 M34,24 Q38,40 34,56 M50,22 L50,58 M66,24 Q62,40 66,56" fill="none" stroke="#7a4410" stroke-width="1.6"/><polygon points="74,30 88,22 86,36" fill="#9c2824" stroke="#ffe484" stroke-width="1.4"/><polygon points="74,50 88,58 86,44" fill="#9c2824" stroke="#ffe484" stroke-width="1.4"/><line x1="38" y1="57" x2="40" y2="68" stroke="#ffe484" stroke-width="1.8"/><line x1="62" y1="57" x2="60" y2="68" stroke="#ffe484" stroke-width="1.8"/><path d="M34,68 L66,68 L62,78 L38,78 Z" fill="#5c3318" stroke="#f6c854" stroke-width="2"/><circle cx="44" cy="73" r="2.2" fill="#7cf2ff"/><circle cx="56" cy="73" r="2.2" fill="#7cf2ff"/></svg>`;
        case 'TOPHAT':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#2a141c" stroke="#f6c854" stroke-width="2.6"/><path d="M26,64 L32,20 Q50,14 68,20 L74,64 Z" fill="#242024" stroke="#d8c094" stroke-width="2.2"/><rect x="28" y="54" width="44" height="10" fill="#9e1e26" stroke="#f6c854" stroke-width="1.6"/><ellipse cx="50" cy="66" rx="34" ry="8" fill="#181418" stroke="#f6c854" stroke-width="2.2"/><circle cx="42" cy="40" r="8" fill="#8ad4ff" stroke="#f6c854" stroke-width="2.4"/><circle cx="60" cy="40" r="8" fill="#8ad4ff" stroke="#f6c854" stroke-width="2.4"/><line x1="50" y1="40" x2="52" y2="40" stroke="#f6c854" stroke-width="2.4"/></svg>`;
        case 'POCKETWATCH':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="56" r="34" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.4"/><circle cx="50" cy="56" r="26" fill="#fff7e2" stroke="#8a5410" stroke-width="2"/><circle cx="50" cy="18" r="7" fill="none" stroke="#f6c854" stroke-width="3.2"/><rect x="46" y="21" width="8" height="6" rx="2" fill="#f6c854"/><line x1="50" y1="56" x2="50" y2="38" stroke="#2c1808" stroke-width="3.2" stroke-linecap="round"/><line x1="50" y1="56" x2="64" y2="62" stroke="#9e1e26" stroke-width="2.6" stroke-linecap="round"/><circle cx="50" cy="56" r="3.5" fill="#5c3605"/><g fill="#5c3605"><circle cx="50" cy="34" r="2"/><circle cx="72" cy="56" r="2"/><circle cx="50" cy="78" r="2"/><circle cx="28" cy="56" r="2"/></g></svg>`;
        case 'ANVIL':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#221916" stroke="#d48c44" stroke-width="2.6"/><path d="M12,42 L34,36 L82,36 L82,48 L66,54 L66,68 L78,76 L24,76 L36,68 L36,54 L12,48 Z" fill="#6b7480" stroke="#ffe484" stroke-width="2.2" stroke-linejoin="round"/><line x1="34" y1="40" x2="78" y2="40" stroke="#dce6f2" stroke-width="2.5"/><path d="M44,24 L56,16 L60,22 L48,30 Z" fill="#ff9d2e"/><circle cx="38" cy="28" r="2.2" fill="#ffe866"/><circle cx="64" cy="26" r="2" fill="#ff7828"/></svg>`;
        case 'LAMP':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#181c28" stroke="#f0be64" stroke-width="2.4"/><polygon points="36,30 64,30 58,62 42,62" fill="#ffe888" stroke="#d48c34" stroke-width="2.4"/><polygon points="32,30 50,16 68,30" fill="#3a322c" stroke="#f6c854" stroke-width="2"/><rect x="44" y="62" width="12" height="22" rx="2" fill="#3a322c" stroke="#f6c854" stroke-width="1.8"/><ellipse cx="50" cy="46" rx="7" ry="10" fill="#fff8d4"/><circle cx="50" cy="48" r="4" fill="#ff9c24"/></svg>`;
        case 'WRENCH':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="#1e2228" stroke="#a8b4c2" stroke-width="2.6"/><path d="M30,24 C20,30 20,44 30,50 L62,82 C66,86 74,86 78,82 C82,78 82,70 78,66 L46,34 C46,24 38,18 30,24 Z" fill="#9aa8b8" stroke="#eef6ff" stroke-width="2.2" stroke-linejoin="round"/><polygon points="22,28 34,26 36,36 26,42" fill="#1e2228"/><circle cx="70" cy="74" r="4" fill="#1e2228" stroke="#ffe484" stroke-width="1.4"/></svg>`;
        case 'GEAR_MULT': {
          const isMystery = duelMult === '?';
          const gLbl = isMystery ? '?×' : (duelMult ? `${duelMult}×` : 'GEAR');
          const fSize = isMystery ? 22 : (duelMult && duelMult >= 10 ? 20 : 22);
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="43" fill="#2b1408" stroke="#ffe484" stroke-width="2.6"/><g class="gear-teeth-ring" fill="url(#gGoldSun)" stroke="#5c3004" stroke-width="1.8"><rect x="44" y="8" width="12" height="84" rx="3"/><rect x="8" y="44" width="84" height="12" rx="3"/><rect x="44" y="8" width="12" height="84" rx="3" transform="rotate(45 50 50)"/><rect x="8" y="44" width="84" height="12" rx="3" transform="rotate(45 50 50)"/></g><circle cx="50" cy="50" r="30" fill="url(#gGoldSun)" stroke="#fff4b8" stroke-width="2.4"/><circle cx="50" cy="50" r="22" fill="#3b160a" stroke="#ffe484" stroke-width="2"/><text class="gear-mult-text" x="50" y="57" text-anchor="middle" fill="#ffe878" font-family="Georgia,serif" font-weight="900" font-size="${fSize}">${gLbl}</text></svg>`;
        }
        case 'W_I':
        case 'GW_I': {
          const isG = sym === 'GW_I';
          const lbl = isG ? 'TURBINE 2×' : 'PISTON WILD';
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="${isG ? 'url(#gGoldenWild)' : '#7a3b14'}" stroke="#ffe89e" stroke-width="3"/><rect x="30" y="18" width="40" height="22" rx="4" fill="#d4dee8" stroke="#5c3605" stroke-width="2"/><rect x="44" y="40" width="12" height="24" fill="#f6c854" stroke="#5c3605" stroke-width="1.6"/><circle cx="24" cy="30" r="5" fill="#7cf2ff" opacity="0.8"/><circle cx="76" cy="30" r="5" fill="#7cf2ff" opacity="0.8"/><rect x="8" y="68" width="84" height="22" rx="5" fill="#241208" stroke="#ffe484" stroke-width="1.8"/><text x="50" y="83" text-anchor="middle" fill="#ffe794" font-family="Georgia,serif" font-weight="800" font-size="11">${lbl}</text></svg>`;
        }
        case 'BULLION':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="39" fill="none" stroke="#ffcf54" stroke-width="2.6" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="33" fill="#3a1c08" stroke="#ffe89e" stroke-width="2.6"/><polygon points="24,60 32,36 68,36 76,60" fill="url(#gGoldSun)" stroke="#fff4b8" stroke-width="2.2" stroke-linejoin="round"/><polygon points="32,36 68,36 62,46 38,46" fill="#fff3b0"/><text x="50" y="57" text-anchor="middle" fill="#5c2804" font-family="Georgia,serif" font-weight="900" font-size="13">Bn</text></svg>`;
        case 'BOILER':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="url(#gScRed)" stroke="#ffe484" stroke-width="2.8"/><rect x="24" y="22" width="52" height="40" rx="12" fill="#4a2818" stroke="#f6c854" stroke-width="2.4"/><circle cx="50" cy="42" r="13" fill="#fff6d6" stroke="#c97b24" stroke-width="2.4"/><line x1="50" y1="42" x2="59" y2="35" stroke="#d92b32" stroke-width="2.8" stroke-linecap="round"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#38080b" stroke="#ffe484" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="11">STEAM FS</text></svg>`;
        case 'RAIL':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="#183c34" stroke="#ffe484" stroke-width="2.8"/><line x1="20" y1="62" x2="40" y2="20" stroke="#ffe484" stroke-width="4"/><line x1="80" y1="62" x2="60" y2="20" stroke="#ffe484" stroke-width="4"/><line x1="25" y1="54" x2="75" y2="54" stroke="#d48c34" stroke-width="4"/><line x1="30" y1="42" x2="70" y2="42" stroke="#d48c34" stroke-width="3.5"/><line x1="36" y1="30" x2="64" y2="30" stroke="#d48c34" stroke-width="3"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#0d2620" stroke="#8cf5be" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="11">RAIL RACE</text></svg>`;
        default:
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="#332014" stroke="#f6c854" stroke-width="2.8"/><rect x="22" y="18" width="56" height="46" rx="6" fill="#4f5a66" stroke="#ffe484" stroke-width="2.4"/><circle cx="50" cy="41" r="14" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/><line x1="50" y1="29" x2="50" y2="53" stroke="#5c3605" stroke-width="2.4"/><line x1="38" y1="41" x2="62" y2="41" stroke="#5c3605" stroke-width="2.4"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#24140a" stroke="#f6c854" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="11">VAULT</text></svg>`;
      }
    }

    if (eraId === 'camelot') {
      switch (sym) {
        case 'ARTHUR':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#420e16" stroke="#ffe484" stroke-width="3"/><path d="M22,84 C26,68 38,63 50,63 C62,63 74,68 78,84 Z" fill="#18593c" stroke="#ffe484" stroke-width="2"/><path d="M36,64 L50,76 L64,64" fill="#9e1824" stroke="#ffe484" stroke-width="1.8"/><path d="M36,42 L64,42 L62,60 L50,70 L38,60 Z" fill="#e6c49e" stroke="#6e4422" stroke-width="1.6"/><path d="M35,54 C36,66 43,72 50,74 C57,72 64,66 65,54 C59,59 54,60 50,59 C46,60 41,59 35,54 Z" fill="#8a5624" stroke="#4f2d0c" stroke-width="1.4"/><circle cx="43" cy="48" r="2.2" fill="#1f140c"/><circle cx="57" cy="48" r="2.2" fill="#1f140c"/><polygon points="26,42 30,22 41,34 50,18 59,34 70,22 74,42" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.8" stroke-linejoin="round"/><rect x="26" y="39" width="48" height="7" rx="2.5" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.4"/><circle cx="50" cy="42.5" r="2.8" fill="#d92b32"/><circle cx="37" cy="42.5" r="2.2" fill="#52e3a4"/><circle cx="63" cy="42.5" r="2.2" fill="#52e3a4"/></svg>`;
        case 'DRAGON':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#2e0b0d" stroke="#ff944d" stroke-width="2.8"/><path d="M22,22 L38,34 L46,24 L54,32 L64,20 L62,40 L78,34 L72,48 L86,54 L66,62 L72,74 L50,82 L30,74 L36,60 L16,52 L30,44 Z" fill="#b81f24" stroke="#ffcf54" stroke-width="1.8" stroke-linejoin="round"/><path d="M34,42 L50,36 L66,42 L62,62 L50,72 L38,62 Z" fill="#d92b32" stroke="#ffe082" stroke-width="1.5"/><polygon points="36,46 46,50 38,53" fill="#ffe866"/><polygon points="64,46 54,50 62,53" fill="#ffe866"/><path d="M39,62 Q50,74 61,62 L57,72 L50,78 L43,72 Z" fill="#3a0709"/><polygon points="41,63 45,70 47,65" fill="#fff"/><polygon points="59,63 55,70 53,65" fill="#fff"/><path d="M46,74 Q50,88 54,74" fill="#ff9d24"/></svg>`;
        case 'MERLIN':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#0d2624" stroke="#78f5be" stroke-width="2.8"/><polygon points="50,12 28,44 72,44" fill="#184a6e" stroke="#ffe484" stroke-width="2" stroke-linejoin="round"/><ellipse cx="50" cy="44" rx="28" ry="6" fill="#133a59" stroke="#ffe484" stroke-width="1.8"/><circle cx="48" cy="28" r="2.2" fill="#ffe89e"/><circle cx="56" cy="34" r="1.8" fill="#82f0ff"/><path d="M36,48 L64,48 L62,62 L50,84 L38,62 Z" fill="#d9c2a6"/><path d="M32,56 C30,70 38,82 50,86 C62,82 70,70 68,56 C61,62 55,63 50,61 C45,63 39,62 32,56 Z" fill="#eef6ff" stroke="#8ab4d6" stroke-width="1.6"/><circle cx="43" cy="53" r="2.5" fill="#6ef5c8"/><circle cx="57" cy="53" r="2.5" fill="#6ef5c8"/><line x1="78" y1="30" x2="74" y2="82" stroke="#c98924" stroke-width="3.2" stroke-linecap="round"/><circle cx="78" cy="28" r="5.5" fill="#78f5be" stroke="#ffffff" stroke-width="1.5"/></svg>`;
        case 'KNIGHT':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#18222e" stroke="#d4e2f0" stroke-width="2.8"/><path d="M34,20 C44,8 62,10 68,26 C58,20 44,20 34,20 Z" fill="#c9222c" stroke="#ffe484" stroke-width="1.5"/><path d="M28,36 Q50,16 72,36 L74,72 L50,86 L26,72 Z" fill="#a8b8c9" stroke="#eef6ff" stroke-width="2.2" stroke-linejoin="round"/><path d="M32,48 L68,48 L64,74 L50,82 L36,74 Z" fill="#7a8b9e" stroke="#ffe484" stroke-width="1.8"/><rect x="33" y="47" width="34" height="6" rx="2" fill="#101822"/><line x1="50" y1="32" x2="50" y2="82" stroke="#ffe484" stroke-width="3"/><g fill="#18222e"><circle cx="40" cy="61" r="2"/><circle cx="44" cy="68" r="2"/><circle cx="60" cy="61" r="2"/><circle cx="56" cy="68" r="2"/></g></svg>`;
        case 'GRAIL':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#2e1b0a" stroke="#ffe484" stroke-width="2.6"/><path d="M26,22 L74,22 C72,44 62,56 50,58 C38,56 28,44 26,22 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.2"/><ellipse cx="50" cy="22" rx="24" ry="5" fill="#fff2b2" stroke="#8a560d" stroke-width="1.6"/><rect x="45" y="56" width="10" height="18" rx="3" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.8"/><path d="M32,78 Q50,70 68,78 L70,84 L30,84 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.8"/><polygon points="50,31 56,40 50,49 44,40" fill="#d92b32" stroke="#fff4c4" stroke-width="1.4"/></svg>`;
        case 'CASTLE':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#162824" stroke="#c8b89a" stroke-width="2.6"/><path d="M22,78 L22,36 L30,36 L30,42 L36,42 L36,36 L44,36 L44,24 L56,24 L56,36 L64,36 L64,42 L70,42 L70,36 L78,36 L78,78 Z" fill="#9c9388" stroke="#ffe484" stroke-width="2" stroke-linejoin="round"/><polygon points="44,24 50,12 56,24" fill="#b82328" stroke="#ffe484" stroke-width="1.4"/><path d="M40,78 L40,58 A10,10 0 0,1 60,58 L60,78 Z" fill="#2b1910" stroke="#ffe484" stroke-width="1.8"/><rect x="28" y="49" width="6" height="9" rx="3" fill="#ffcf54"/><rect x="66" y="49" width="6" height="9" rx="3" fill="#ffcf54"/></svg>`;
        case 'LONGBOW':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#132e1e" stroke="#8cf5be" stroke-width="2.4"/><path d="M36,16 C18,36 18,64 36,84" fill="none" stroke="#c98436" stroke-width="6" stroke-linecap="round"/><line x1="36" y1="18" x2="36" y2="82" stroke="#f0ead6" stroke-width="1.8"/><line x1="26" y1="50" x2="80" y2="50" stroke="url(#gGoldSun)" stroke-width="4" stroke-linecap="round"/><polygon points="84,50 70,42 73,50 70,58" fill="#ffe89e" stroke="#5c3605" stroke-width="1.2"/><polygon points="22,44 34,50 22,56 26,50" fill="#d92b32"/></svg>`;
        case 'CROWN':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#3b0c14" stroke="#ffe484" stroke-width="2.6"/><polygon points="18,66 24,32 39,48 50,24 61,48 76,32 82,66" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.2" stroke-linejoin="round"/><rect x="18" y="64" width="64" height="12" rx="4" fill="#8f161d" stroke="#ffe484" stroke-width="2"/><circle cx="50" cy="70" r="4" fill="#ffe484"/><circle cx="32" cy="70" r="3" fill="#52e3a4"/><circle cx="68" cy="70" r="3" fill="#52e3a4"/></svg>`;
        case 'ROSE':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="#182e20" stroke="#f2a2a8" stroke-width="2.6"/><g fill="#c9222c" stroke="#ffe484" stroke-width="1.5"><circle cx="50" cy="30" r="14"/><circle cx="69" cy="44" r="14"/><circle cx="62" cy="66" r="14"/><circle cx="38" cy="66" r="14"/><circle cx="31" cy="44" r="14"/></g><g fill="#f7f2e8" stroke="#d9a036" stroke-width="1.2"><circle cx="50" cy="39" r="9"/><circle cx="60" cy="47" r="9"/><circle cx="56" cy="59" r="9"/><circle cx="44" cy="59" r="9"/><circle cx="40" cy="47" r="9"/></g><circle cx="50" cy="50" r="8" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.6"/></svg>`;
        case 'MYSTERY':
          return `<svg viewBox="0 0 100 100"><path d="M18,14 L82,14 L82,50 C82,70 66,82 50,88 C34,82 18,70 18,50 Z" fill="#143b2a" stroke="#ffe484" stroke-width="3.2" stroke-linejoin="round"/><path d="M50,16 L50,86 M20,46 L80,46" stroke="#c9222c" stroke-width="9"/><path d="M50,16 L50,86 M20,46 L80,46" stroke="#ffe484" stroke-width="2"/><text x="50" y="61" text-anchor="middle" fill="#fff6c4" font-family="Georgia,serif" font-weight="900" font-size="38">?</text></svg>`;
        case 'W_C':
        case 'GW_C': {
          const isG = sym === 'GW_C';
          const lbl = duelMult ? `EXCAL ${duelMult}×` : (isG ? `KING ${Math.round(wildMult * 2)}×` : 'EXCALIBUR');
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="${isG ? 'url(#gGoldenWild)' : 'url(#gScGreen)'}" stroke="#ffe89e" stroke-width="3"/><polygon points="50,10 58,24 55,62 45,62 42,24" fill="#eef8ff" stroke="#365c78" stroke-width="1.8"/><line x1="50" y1="15" x2="50" y2="60" stroke="#fffbe0" stroke-width="2.2"/><rect x="28" y="56" width="44" height="8" rx="4" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.6"/><rect x="8" y="68" width="84" height="22" rx="5" fill="#11241c" stroke="#ffe484" stroke-width="1.8"/><text x="50" y="83" text-anchor="middle" fill="#ffe794" font-family="Georgia,serif" font-weight="800" font-size="11">${lbl}</text></svg>`;
        }
        case 'SOVEREIGN':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="39" fill="none" stroke="#ffcf54" stroke-width="2.6" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="33" fill="url(#gOrbCore)" stroke="#fff4b8" stroke-width="2.8"/><polygon points="34,56 38,34 45,44 50,30 55,44 62,34 66,56" fill="#5c2804" opacity="0.82"/><text x="50" y="69" text-anchor="middle" fill="#5c2804" font-family="Georgia,serif" font-weight="800" font-size="13">Sv</text></svg>`;
        case 'SIEGE':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="url(#gScRed)" stroke="#ffe484" stroke-width="2.8"/><path d="M24,64 L24,30 L34,30 L34,38 L42,38 L42,24 L58,24 L58,38 L66,38 L66,30 L76,30 L76,64 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.8"/><path d="M44,64 L44,48 A6,6 0 0,1 56,48 L56,64 Z" fill="#3b0a0e"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#38080b" stroke="#ffe484" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="12">SIEGE</text></svg>`;
        case 'JOUST':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="url(#gScGreen)" stroke="#ffe484" stroke-width="2.8"/><path d="M18,58 L78,24 M82,58 L22,24" stroke="#ffe89e" stroke-width="5.5" stroke-linecap="round"/><polygon points="20,44 36,36 30,52" fill="#d92b32" stroke="#ffe484" stroke-width="1.2"/><polygon points="80,44 64,36 70,52" fill="#3a8ee6" stroke="#ffe484" stroke-width="1.2"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#0d2e20" stroke="#8cf5be" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="12">JOUST</text></svg>`;
        default:
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="#3b1024" stroke="#ff9c54" stroke-width="2.8"/><path d="M22,52 C32,26 68,26 78,52 C68,62 32,62 22,52 Z" fill="#7a141c" stroke="#ffe484" stroke-width="2"/><polygon points="36,42 46,47 38,51" fill="#ffe866"/><polygon points="64,42 54,47 62,51" fill="#ffe866"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#240710" stroke="#ff9c54" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="11">LAIR</text></svg>`;
      }
    }

    if (eraId === 'norse') {
      switch (sym) {
        case 'ODIN':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#0c1c2e" stroke="#ffe484" stroke-width="2.8"/><path d="M16,42 C12,24 22,14 34,26 L36,42 Z M84,42 C88,24 78,14 66,26 L64,42 Z" fill="#dceeff" stroke="#7bc4f5" stroke-width="1.6" stroke-linejoin="round"/><path d="M30,44 Q32,18 50,16 Q68,18 70,44 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.8"/><polygon points="50,21 55,31 45,31" fill="none" stroke="#82f0ff" stroke-width="1.6"/><rect x="28" y="38" width="44" height="8" rx="3" fill="#173854" stroke="#ffe484" stroke-width="1.6"/><path d="M32,46 L68,46 L66,64 L50,86 L34,64 Z" fill="#d9c0a3" stroke="#5c3d22" stroke-width="1.4"/><path d="M29,56 C28,70 38,83 50,88 C62,83 72,70 71,56 C64,61 57,62 50,60 C43,62 36,61 29,56 Z" fill="#e8f2fc" stroke="#7f9bb8" stroke-width="1.8" stroke-linejoin="round"/><path d="M38,68 L42,80 M50,64 L50,84 M62,68 L58,80" stroke="#9db8d4" stroke-width="1.5" stroke-linecap="round"/><circle cx="40" cy="51" r="4.5" fill="#10253b"/><circle cx="40" cy="51" r="2.7" fill="#78f2ff"/><circle cx="39.2" cy="50.2" r="1" fill="#ffffff"/><path d="M54,47 L67,55 M55,54 L66,48" stroke="#ffe484" stroke-width="1.8"/><ellipse cx="60.5" cy="51" rx="5.2" ry="4" fill="#1d2633" stroke="#ffe484" stroke-width="1.5"/><path d="M35,58 Q50,53 65,58 Q58,66 50,62 Q42,66 35,58 Z" fill="#f7fbff" stroke="#8aa6c2" stroke-width="1.4"/></svg>`;
        case 'THOR':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#091f34" stroke="#82f0ff" stroke-width="2.8"/><path d="M12,38 L22,32 L18,42 L26,38 M88,36 L78,30 L82,40 L74,36" fill="none" stroke="#7af0ff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><rect x="44" y="52" width="12" height="32" rx="3" fill="#7a4618" stroke="#ffe484" stroke-width="1.8"/><path d="M44,58 L56,64 M44,66 L56,72 M44,74 L56,80" stroke="#d99a3b" stroke-width="1.8"/><circle cx="50" cy="84" r="6" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.6"/><polygon points="22,22 78,22 84,36 78,52 22,52 16,36" fill="#9eb5cc" stroke="#e8f7ff" stroke-width="2.4" stroke-linejoin="round"/><polygon points="26,26 74,26 78,36 74,48 26,48 22,36" fill="#6d86a1" stroke="#c8e6ff" stroke-width="1.2"/><path d="M36,30 L50,44 L64,30 M42,44 L50,36 L58,44" fill="none" stroke="#78f2ff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><rect x="42" y="18" width="16" height="6" rx="2" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.4"/></svg>`;
        case 'FENRIR':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#181533" stroke="#b994ff" stroke-width="2.8"/><polygon points="22,20 38,34 50,28 62,34 78,20 74,44 82,56 70,66 50,86 30,66 18,56 26,44" fill="#525f7d" stroke="#d9e6ff" stroke-width="2.2" stroke-linejoin="round"/><polygon points="26,25 35,34 29,39" fill="#2c244d"/><polygon points="74,25 65,34 71,39" fill="#2c244d"/><polygon points="34,42 50,34 66,42 62,62 50,74 38,62" fill="#7787a8" stroke="#c9daf5" stroke-width="1.4"/><polygon points="33,44 45,49 36,53" fill="#7cf2ff"/><polygon points="67,44 55,49 64,53" fill="#7cf2ff"/><polygon points="45,56 55,56 50,62" fill="#131826"/><path d="M35,66 Q50,78 65,66 L61,76 L50,82 L39,76 Z" fill="#2b0f1c" stroke="#d9e6ff" stroke-width="1.4"/><polygon points="38,67 42,75 45,69" fill="#ffffff"/><polygon points="62,67 58,75 55,69" fill="#ffffff"/><polygon points="47,69 50,74 53,69" fill="#ffffff"/></svg>`;
        case 'VALKYRIE':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#0b262a" stroke="#78f5be" stroke-width="2.8"/><path d="M36,48 C22,42 12,30 14,18 C22,22 28,28 33,36 C25,30 18,28 14,32 C20,38 26,44 33,49 C22,48 16,52 17,58 C25,58 32,56 38,53 Z" fill="#f0faff" stroke="#78f5be" stroke-width="1.6" stroke-linejoin="round"/><path d="M64,48 C78,42 88,30 86,18 C78,22 72,28 67,36 C75,30 82,28 86,32 C80,38 74,44 67,49 C78,48 84,52 83,58 C75,58 68,56 62,53 Z" fill="#f0faff" stroke="#78f5be" stroke-width="1.6" stroke-linejoin="round"/><path d="M34,48 Q35,24 50,20 Q65,24 66,48 L64,74 L54,82 L53,60 L47,60 L46,82 L36,74 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2" stroke-linejoin="round"/><path d="M36,48 L64,48 L61,56 L50,53 L39,56 Z" fill="#102c32" stroke="#ffe89e" stroke-width="1.4"/><polygon points="50,27 56,37 50,45 44,37" fill="#5bf2ad" stroke="#e8fff5" stroke-width="1.4"/></svg>`;
        case 'RAVEN':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#11192e" stroke="#8ad4ff" stroke-width="2.6"/><circle cx="50" cy="50" r="32" fill="none" stroke="#427aa8" stroke-width="1.4" stroke-dasharray="5 5" opacity="0.65"/><path d="M22,72 C24,52 34,36 52,26 C60,22 70,22 75,28 L86,34 L73,39 C72,54 62,68 42,74 L24,80 L30,72 Z" fill="#1b2438" stroke="#a6cfff" stroke-width="2.2" stroke-linejoin="round"/><path d="M32,62 C40,48 52,42 64,42 C56,52 46,60 32,68 Z" fill="#2c3a59" stroke="#8ad4ff" stroke-width="1.5"/><path d="M36,56 L56,48 M34,63 L52,56" stroke="#78b8e8" stroke-width="1.4" stroke-linecap="round"/><polygon points="74,28 87,34 73,38" fill="#5e6e8a" stroke="#cfe4ff" stroke-width="1.2"/><circle cx="65" cy="31" r="3.4" fill="#ffe484"/><circle cx="66" cy="30.2" r="1.2" fill="#11192e"/></svg>`;
        case 'SHIELD_N':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#194a5c" stroke="#c8d8e6" stroke-width="5"/><circle cx="50" cy="50" r="35" fill="none" stroke="#ffe484" stroke-width="2"/><path d="M50,15 A35,35 0 0,1 85,50 L50,50 Z M50,85 A35,35 0 0,1 15,50 L50,50 Z" fill="#103242"/><path d="M50,15 L50,85 M15,50 L85,50" stroke="#78f5be" stroke-width="2.8"/><g fill="#ffe484"><circle cx="50" cy="11" r="2.2"/><circle cx="89" cy="50" r="2.2"/><circle cx="50" cy="89" r="2.2"/><circle cx="11" cy="50" r="2.2"/><circle cx="22" cy="22" r="2.2"/><circle cx="78" cy="22" r="2.2"/><circle cx="78" cy="78" r="2.2"/><circle cx="22" cy="78" r="2.2"/></g><circle cx="50" cy="50" r="13" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.2"/><circle cx="47" cy="47" r="4" fill="#fff7cc" opacity="0.7"/></svg>`;
        case 'HORN':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#142330" stroke="#c8a86b" stroke-width="2.4"/><path d="M26,24 C24,58 46,82 82,72 C64,64 56,48 56,24 Z" fill="#efe2c2" stroke="#8a5a18" stroke-width="2.4" stroke-linejoin="round"/><path d="M26,22 Q41,14 56,22 Q41,28 26,22 Z" fill="#fff8e0" stroke="#d49b35" stroke-width="1.6"/><rect x="23" y="21" width="36" height="9" rx="3" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.8"/><path d="M35,52 L57,46 L61,54 L41,62 Z" fill="#15473e" stroke="#78f5be" stroke-width="1.8"/><path d="M71,69 L83,72 L75,78 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.4"/></svg>`;
        case 'AXE':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#0f2130" stroke="#7ec8e8" stroke-width="2.4"/><rect x="46" y="14" width="8" height="72" rx="3" fill="#7c481c" stroke="#ffe484" stroke-width="1.6"/><path d="M46,56 L54,62 M46,66 L54,72 M46,76 L54,82" stroke="#d99a3b" stroke-width="1.6"/><path d="M53,20 C75,14 86,28 84,54 C74,47 64,45 53,46 Z M47,20 C25,14 14,28 16,54 C26,47 36,45 47,46 Z" fill="#b8d6eb" stroke="#eef9ff" stroke-width="2.2" stroke-linejoin="round"/><path d="M56,26 C70,23 77,32 76,46 M44,26 C30,23 23,32 24,46" fill="none" stroke="#68e8ff" stroke-width="2.2" stroke-linecap="round"/><rect x="43" y="24" width="14" height="18" rx="3" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.6"/><circle cx="50" cy="85" r="5" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.4"/></svg>`;
        case 'RUNE':
          return `<svg viewBox="0 0 100 100"><polygon points="26,12 74,12 86,26 84,78 72,88 28,88 16,78 14,26" fill="#122738" stroke="#6ae8cf" stroke-width="2.8" stroke-linejoin="round"/><polygon points="30,18 70,18 79,28 78,74 68,82 32,82 22,74 21,28" fill="#1b3a50" stroke="#9cf7ff" stroke-width="1.2" opacity="0.8"/><path d="M38,24 L38,76 M38,34 L64,22 M38,52 L64,40 M38,66 L58,74" fill="none" stroke="#88f7ff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M38,24 L38,76 M38,34 L64,22 M38,52 L64,40" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round"/></svg>`;
        case 'W_N':
        case 'GW_N': {
          const isG = sym === 'GW_N';
          const lbl = isG ? `ASGARD ${Math.round(wildMult * 2)}×` : (wildMult > 1 ? `BIFROST ${wildMult}×` : 'BIFROST');
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="${isG ? 'url(#gGoldenWild)' : 'url(#gLapisSun)'}" stroke="#78f5be" stroke-width="3"/><circle cx="24" cy="22" r="1.6" fill="#fff"/><circle cx="76" cy="20" r="1.8" fill="#ffe484"/><circle cx="50" cy="18" r="1.4" fill="#fff"/><path d="M18,68 A32,32 0 0,1 82,68" fill="none" stroke="#ffe484" stroke-width="6.5"/><path d="M25,68 A25,25 0 0,1 75,68" fill="none" stroke="#5cf5d0" stroke-width="5.5"/><path d="M32,68 A18,18 0 0,1 68,68" fill="none" stroke="#72c8ff" stroke-width="5"/><path d="M39,68 A11,11 0 0,1 61,68" fill="none" stroke="#d89eff" stroke-width="4.5"/><rect x="14" y="48" width="8" height="22" rx="2" fill="url(#gGoldSun)"/><rect x="78" y="48" width="8" height="22" rx="2" fill="url(#gGoldSun)"/><rect x="8" y="68" width="84" height="22" rx="5" fill="#091a26" stroke="#78f5be" stroke-width="1.8"/><text x="50" y="83" text-anchor="middle" fill="#ffe794" font-family="Georgia,serif" font-weight="800" font-size="11">${lbl}</text></svg>`;
        }
        case 'BIFROST':
          return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="39" fill="none" stroke="#78f5be" stroke-width="2.6" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="33" fill="url(#gScGreen)" stroke="#d8fff4" stroke-width="2.8"/><path d="M26,56 A26,26 0 0,1 74,40" fill="none" stroke="#ffe484" stroke-width="4.5" opacity="0.85"/><path d="M30,62 A24,24 0 0,1 72,48" fill="none" stroke="#7ce8ff" stroke-width="4" opacity="0.85"/><circle cx="40" cy="36" r="9" fill="#ffffff" opacity="0.58"/><circle cx="58" cy="56" r="4" fill="#d89eff" opacity="0.7"/></svg>`;
        case 'RAGNAROK':
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="url(#gScRed)" stroke="#82f0ff" stroke-width="2.8"/><path d="M20,56 C24,28 46,16 74,24 C60,36 58,48 70,60 L20,56 Z" fill="url(#gGoldSun)" stroke="#5c2804" stroke-width="2" stroke-linejoin="round"/><path d="M24,48 L58,34 M30,54 L62,46" stroke="#82f0ff" stroke-width="2.6" stroke-linecap="round"/><polygon points="72,22 84,18 78,30" fill="#ffcf54"/><polygon points="70,56 84,60 76,48" fill="#82f0ff"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#2b0c12" stroke="#82f0ff" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="11">RAGNAROK</text></svg>`;
        default:
          return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="url(#gScGreen)" stroke="#ffe484" stroke-width="2.8"/><circle cx="50" cy="30" r="18" fill="#22b886" stroke="#a6ffdc" stroke-width="1.6"/><circle cx="36" cy="35" r="12" fill="#2cd49b" opacity="0.9"/><circle cx="64" cy="35" r="12" fill="#2cd49b" opacity="0.9"/><path d="M50,68 L50,30 M50,48 L34,34 M50,48 L66,34 M50,62 L32,68 M50,62 L68,68" stroke="url(#gGoldSun)" stroke-width="4.5" stroke-linecap="round"/><circle cx="42" cy="24" r="2" fill="#fff4b8"/><circle cx="58" cy="24" r="2" fill="#fff4b8"/><circle cx="50" cy="18" r="2.2" fill="#fff4b8"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#092920" stroke="#ffe484" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="10">YGGDRASIL</text></svg>`;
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
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#4a0c12" stroke="#ffe484" stroke-width="3"/><circle cx="50" cy="50" r="36" fill="none" stroke="#c98924" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.7"/><path d="M22,84 C26,70 36,64 50,64 C64,64 74,70 78,84 Z" fill="url(#gPhxRed)" stroke="#ffe484" stroke-width="2"/><path d="M36,66 L50,76 L64,66" fill="none" stroke="#ffe484" stroke-width="2.4"/><path d="M40,65 L40,56 C33,52 30,42 32,33 C35,23 43,19 52,20 C61,21 67,27 68,36 L73,44 L67,47 L69,52 L65,55 L64,61 C60,64 56,65 52,64 L52,69 L40,65 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.8" stroke-linejoin="round"/><circle cx="59" cy="39" r="2.2" fill="#4a0c12"/><path d="M55,36 L63,36" stroke="#5c3605" stroke-width="1.6" stroke-linecap="round"/><path d="M30,36 C32,22 44,16 58,20 C64,22 68,26 70,30" fill="none" stroke="#52e3a4" stroke-width="3.6" stroke-linecap="round"/><g fill="#78f5be"><ellipse cx="36" cy="25" rx="5.5" ry="2.8" transform="rotate(-35 36 25)"/><ellipse cx="47" cy="20" rx="5.5" ry="2.8" transform="rotate(-10 47 20)"/><ellipse cx="59" cy="22" rx="5.5" ry="2.8" transform="rotate(18 59 22)"/></g></svg>`;
      case 'GLAD':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#2c1410" stroke="#ffb866" stroke-width="2.8"/><path d="M26,28 C34,8 66,8 74,28 C64,20 36,20 26,28 Z" fill="#d92b32" stroke="#ff8285" stroke-width="1.5"/><path d="M26,40 Q50,16 74,40 L79,76 L62,84 L50,86 L38,84 L21,76 Z" fill="#9eaabd" stroke="#ffe484" stroke-width="2.2" stroke-linejoin="round"/><path d="M26,44 Q50,36 74,44" fill="none" stroke="url(#gGoldSun)" stroke-width="4.5"/><path d="M32,52 L68,52 L64,78 L50,82 L36,78 Z" fill="#242933" stroke="#ffe484" stroke-width="1.6"/><line x1="50" y1="48" x2="50" y2="82" stroke="#ffe484" stroke-width="3"/><line x1="34" y1="60" x2="66" y2="60" stroke="#9eaabd" stroke-width="2.2"/><line x1="36" y1="69" x2="64" y2="69" stroke="#9eaabd" stroke-width="2.2"/><circle cx="41" cy="56" r="2.2" fill="#ffcf54"/><circle cx="59" cy="56" r="2.2" fill="#ffcf54"/></svg>`;
      case 'EAGLE':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#3b0a0e" stroke="#ffe484" stroke-width="2.8"/><path d="M48,46 C34,26 16,20 10,32 C16,36 22,38 26,38 C16,42 12,48 16,54 C24,54 34,54 44,54 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.8" stroke-linejoin="round"/><path d="M52,46 C66,26 84,20 90,32 C84,36 78,38 74,38 C84,42 88,48 84,54 C76,54 66,54 56,54 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.8" stroke-linejoin="round"/><path d="M43,34 C43,24 52,20 58,24 L64,28 L57,33 L56,56 L44,56 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.8" stroke-linejoin="round"/><circle cx="53" cy="27" r="2" fill="#3b0a0e"/><rect x="46" y="54" width="8" height="32" fill="#ffe484" stroke="#5c3605" stroke-width="1.2"/><rect x="28" y="64" width="44" height="14" rx="3" fill="#8f161b" stroke="#ffe484" stroke-width="1.8"/><text x="50" y="75" text-anchor="middle" fill="#ffe794" font-family="Georgia,serif" font-size="10.5" font-weight="800">SPQR</text></svg>`;
      case 'LION':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#471e08" stroke="#ffb84d" stroke-width="2.8"/><polygon points="50,12 58,22 70,17 72,29 84,32 78,44 86,54 76,62 79,74 66,76 62,87 50,82 38,87 34,76 21,74 24,62 14,54 22,44 16,32 28,29 30,17 42,22" fill="#9c420e" stroke="#ffcf54" stroke-width="1.8" stroke-linejoin="round"/><circle cx="34" cy="34" r="6" fill="url(#gGoldSun)" stroke="#5c2804" stroke-width="1.6"/><circle cx="66" cy="34" r="6" fill="url(#gGoldSun)" stroke="#5c2804" stroke-width="1.6"/><path d="M30,44 C30,30 70,30 70,44 C70,60 62,72 50,74 C38,72 30,60 30,44 Z" fill="url(#gGoldSun)" stroke="#5c2804" stroke-width="1.8"/><polygon points="36,44 45,48 38,50" fill="#2b1204"/><polygon points="64,44 55,48 62,50" fill="#2b1204"/><polygon points="45,54 55,54 50,60" fill="#5c2208"/><path d="M40,63 Q50,73 60,63 L56,70 L44,70 Z" fill="#3a0a0c" stroke="#5c2208" stroke-width="1.2"/><polygon points="42,64 45,69 47,65" fill="#fff"/><polygon points="58,64 55,69 53,65" fill="#fff"/></svg>`;
      case 'SHIELD':
        return `<svg viewBox="0 0 100 100"><path d="M22,18 Q50,10 78,18 L78,82 Q50,90 22,82 Z" fill="url(#gPhxRed)" stroke="#ffe484" stroke-width="3.2" stroke-linejoin="round"/><path d="M28,24 Q50,18 72,24 L72,76 Q50,82 28,76 Z" fill="none" stroke="#ffcf54" stroke-width="1.4" opacity="0.8"/><path d="M30,28 L46,44 M70,28 L54,44 M30,72 L46,56 M70,72 L54,56" stroke="#ffe484" stroke-width="3.2" stroke-linecap="round"/><path d="M36,44 C30,38 30,62 36,56 M64,44 C70,38 70,62 64,56" fill="none" stroke="#ffcf54" stroke-width="2.4"/><circle cx="50" cy="50" r="12" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.2"/><circle cx="47" cy="47" r="3.5" fill="#fff8cc" opacity="0.7"/></svg>`;
      case 'CHARIOT':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="#24140e" stroke="#f0be5b" stroke-width="2.6"/><path d="M16,62 L84,62" stroke="#8a5a18" stroke-width="3"/><path d="M28,58 L64,58 L74,34 C60,30 46,32 36,42 L28,58 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2" stroke-linejoin="round"/><path d="M68,36 L86,28 L76,42 Z" fill="#d92b32" stroke="#ffe484" stroke-width="1.4"/><circle cx="44" cy="64" r="16" fill="#1a0e09" stroke="#ffe484" stroke-width="3.8"/><path d="M44,48 L44,80 M28,64 L60,64 M33,53 L55,75 M55,53 L33,75" stroke="#ffcf54" stroke-width="2"/><circle cx="44" cy="64" r="4.5" fill="url(#gGoldSun)"/><path d="M74,56 L88,52" stroke="#ffe484" stroke-width="3.2" stroke-linecap="round"/></svg>`;
      case 'WREATH':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#3b0d18" stroke="#f0be5b" stroke-width="2.4"/><path d="M38,80 C16,66 16,32 40,18 M62,80 C84,66 84,32 60,18" fill="none" stroke="#c98c24" stroke-width="3.5" stroke-linecap="round"/><g fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1"><ellipse cx="24" cy="56" rx="8" ry="4" transform="rotate(-48 24 56)"/><ellipse cx="22" cy="40" rx="8" ry="4" transform="rotate(-18 22 40)"/><ellipse cx="32" cy="25" rx="8" ry="4" transform="rotate(14 32 25)"/><ellipse cx="76" cy="56" rx="8" ry="4" transform="rotate(48 76 56)"/><ellipse cx="78" cy="40" rx="8" ry="4" transform="rotate(18 78 40)"/><ellipse cx="68" cy="25" rx="8" ry="4" transform="rotate(-14 68 25)"/></g><polygon points="50,74 40,86 48,84 50,89 52,84 60,86" fill="#d92b32" stroke="#ffe484" stroke-width="1.2"/><polygon points="50,36 60,50 50,64 40,50" fill="url(#gScRed)" stroke="#ffe484" stroke-width="2"/></svg>`;
      case 'SWORD':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#221614" stroke="#d49b56" stroke-width="2.4"/><polygon points="50,12 60,26 57,64 43,64 40,26" fill="#dce6f2" stroke="#5a6678" stroke-width="2" stroke-linejoin="round"/><polygon points="50,12 60,26 57,64 50,64" fill="#a8b8cc"/><line x1="50" y1="18" x2="50" y2="62" stroke="#ffffff" stroke-width="1.8"/><rect x="30" y="62" width="40" height="8" rx="4" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.6"/><rect x="46" y="70" width="8" height="14" rx="2" fill="#8f181d" stroke="#ffe484" stroke-width="1.4"/><circle cx="50" cy="86" r="5.5" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.5"/></svg>`;
      case 'COIN_LOW':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="#6e431e" stroke="#f0be5b" stroke-width="3.2"/><circle cx="50" cy="50" r="31" fill="#4f2d11" stroke="#ffd882" stroke-width="1.6" stroke-dasharray="4 3"/><text x="50" y="62" text-anchor="middle" fill="#ffe6ad" font-family="Georgia,serif" font-weight="800" font-size="34">X</text></svg>`;
      case 'W_R':
      case 'GW_R': {
        const isE = sym === 'GW_R';
        const mTxt = duelMult ? `DUEL ${duelMult}×` : (isE ? 'EMPEROR 2×' : 'DUEL WILD');
        return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="${isE ? 'url(#gGoldenWild)' : 'url(#gScRed)'}" stroke="#ffe89e" stroke-width="3"/><polygon points="22,20 30,20 74,60 66,66 22,26" fill="#eef6ff" stroke="#5c3605" stroke-width="1.6"/><polygon points="78,20 70,20 26,60 34,66 78,26" fill="#eef6ff" stroke="#5c3605" stroke-width="1.6"/><circle cx="50" cy="42" r="14" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/><polygon points="50,32 53,39 60,42 53,45 50,52 47,45 40,42 47,39" fill="#fffbe0"/><rect x="8" y="68" width="84" height="22" rx="5" fill="#2b080a" stroke="#ffe484" stroke-width="2"/><text x="50" y="83" text-anchor="middle" fill="#ffe794" font-family="Georgia,serif" font-weight="800" font-size="12">${mTxt}</text></svg>`;
      }
      case 'DENARIUS':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="39" fill="none" stroke="#ffcf54" stroke-width="2.6" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="33" fill="url(#gOrbCore)" stroke="#fff4b8" stroke-width="2.8"/><circle cx="50" cy="48" r="26" fill="none" stroke="#8a4b06" stroke-width="1.6" stroke-dasharray="3 3"/><text x="50" y="56" text-anchor="middle" fill="#5c2804" font-family="Georgia,serif" font-weight="800" font-size="24">Dn</text></svg>`;
      case 'ARENA':
        return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="url(#gScRed)" stroke="#ffb0b2" stroke-width="2.8"/><path d="M18,64 L18,32 Q50,22 82,32 L82,64 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/><g fill="#3a0a0c"><rect x="24" y="34" width="9" height="11" rx="4.5"/><rect x="38" y="32" width="9" height="13" rx="4.5"/><rect x="53" y="32" width="9" height="13" rx="4.5"/><rect x="67" y="34" width="9" height="11" rx="4.5"/><rect x="24" y="50" width="9" height="12" rx="4.5"/><rect x="38" y="50" width="9" height="12" rx="4.5"/><rect x="53" y="50" width="9" height="12" rx="4.5"/><rect x="67" y="50" width="9" height="12" rx="4.5"/></g><rect x="10" y="70" width="80" height="20" rx="5" fill="#38080b" stroke="#ff9c9e" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="12">BATTLE</text></svg>`;
      case 'RACE':
        return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="#5e2d08" stroke="#ffe484" stroke-width="2.8"/><path d="M16,26 L68,26 M22,34 L78,34" stroke="#ffcf54" stroke-width="3" stroke-linecap="round"/><circle cx="35" cy="50" r="14" fill="#2c1404" stroke="#ffe89e" stroke-width="3.6"/><path d="M35,36 L35,64 M21,50 L49,50" stroke="#ffcf54" stroke-width="2"/><circle cx="65" cy="50" r="14" fill="#2c1404" stroke="#ffe89e" stroke-width="3.6"/><path d="M65,36 L65,64 M51,50 L79,50" stroke="#ffcf54" stroke-width="2"/><path d="M24,36 L76,36 L82,22 L48,22 Z" fill="#d92b32" stroke="#ffe484" stroke-width="1.6"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#2c1404" stroke="#ffe484" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="12">CHARIOT</text></svg>`;
      default:
        return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="#4f144f" stroke="#ffe484" stroke-width="2.8"/><path d="M20,64 L20,26 L80,26 L80,64 L62,64 L62,44 A12,12 0 0,0 38,44 L38,64 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/><polygon points="50,15 54,23 62,23 56,28 58,36 50,31 42,36 44,28 38,23 46,23" fill="#fff4b8"/><rect x="10" y="70" width="80" height="20" rx="5" fill="#290a29" stroke="#ffe484" stroke-width="1.6"/><text x="50" y="84" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="11">IMPERIUM</text></svg>`;
    }
  }

  function getWonderSVG(eraId) {
    if (eraId === 'egypt') {
      return `<svg viewBox="0 0 80 56" width="64" height="44" aria-hidden="true"><circle cx="62" cy="14" r="9" fill="#ffe484"/><polygon points="8,50 40,10 72,50" fill="url(#gGoldSun)" stroke="#fff0b0" stroke-width="2"/><polygon points="40,10 72,50 52,50" fill="#8f5a12" opacity="0.55"/></svg>`;
    }
    if (eraId === 'greece') {
      return `<svg viewBox="0 0 80 56" width="64" height="44" aria-hidden="true"><polygon points="8,20 40,6 72,20" fill="#c8e4ff" stroke="#ffe484" stroke-width="2"/><rect x="12" y="20" width="56" height="5" fill="#ffe484"/><g fill="#e6f2ff"><rect x="16" y="25" width="6" height="20"/><rect x="29" y="25" width="6" height="20"/><rect x="45" y="25" width="6" height="20"/><rect x="58" y="25" width="6" height="20"/></g><rect x="8" y="45" width="64" height="6" fill="#9bc4f0"/></svg>`;
    }
    if (eraId === 'camelot') {
      return `<svg viewBox="0 0 80 56" width="64" height="44" aria-hidden="true"><path d="M12,50 L12,24 L20,24 L20,28 L26,28 L26,18 L34,18 L34,12 L46,12 L46,18 L54,18 L54,28 L60,28 L60,24 L68,24 L68,50 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/><polygon points="34,12 40,3 46,12" fill="#c9222c"/><polygon points="12,24 16,16 20,24" fill="#1d7854"/><polygon points="60,24 64,16 68,24" fill="#1d7854"/><path d="M33,50 L33,36 A7,7 0 0,1 47,36 L47,50 Z" fill="#2b0c12" stroke="#ffe484" stroke-width="1.5"/></svg>`;
    }
    if (eraId === 'industrial') {
      return `<svg viewBox="0 0 80 56" width="64" height="44" aria-hidden="true"><path d="M10,50 L10,30 L24,30 A16,16 0 0,1 56,30 L70,30 L70,50 Z" fill="#78d6f0" stroke="#ffe484" stroke-width="2"/><path d="M24,30 L24,50 M40,14 L40,50 M56,30 L56,50 M10,40 L70,40" stroke="#ffe484" stroke-width="1.5"/><path d="M34,50 L34,38 A6,6 0 0,1 46,38 L46,50 Z" fill="#2c180c" stroke="#ffe484" stroke-width="1.4"/></svg>`;
    }
    if (eraId === 'wwii') {
      return `<svg viewBox="0 0 80 56" width="64" height="44" aria-hidden="true"><rect x="14" y="44" width="52" height="7" rx="2" fill="#8ea492" stroke="#ffe484" stroke-width="1.6"/><polygon points="34,44 37,14 43,14 46,44" fill="#d8e6dc" stroke="#ffe484" stroke-width="1.8"/><polygon points="40,4 43,11 50,12 45,16 46,23 40,19 34,23 35,16 30,12 37,11" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="1.2"/></svg>`;
    }
    if (eraId === 'apollo') {
      return `<svg viewBox="0 0 80 56" width="64" height="44" aria-hidden="true"><path d="M6,50 Q40,36 74,50 Z" fill="#8ca0b8" stroke="#dce8f4" stroke-width="1.6"/><path d="M22,42 A18,16 0 0,1 58,42 Z" fill="#183862" stroke="#78e8ff" stroke-width="2"/><line x1="40" y1="26" x2="40" y2="10" stroke="#ffe484" stroke-width="2.2"/><polygon points="40,10 54,14 40,18" fill="#ffe484"/><circle cx="16" cy="14" r="2.2" fill="#78e8ff"/><circle cx="64" cy="16" r="2.2" fill="#5cf5a4"/></svg>`;
    }
    if (eraId === 'modern') {
      return `<svg viewBox="0 0 80 56" width="64" height="44" aria-hidden="true"><rect x="10" y="46" width="60" height="6" rx="2" fill="#1e293b" stroke="#38bdf8" stroke-width="1.6"/><polygon points="26,46 34,12 40,4 46,12 54,46" fill="#0f172a" stroke="#a78bfa" stroke-width="2"/><line x1="40" y1="4" x2="40" y2="46" stroke="#38bdf8" stroke-width="2"/><line x1="31" y1="26" x2="49" y2="26" stroke="#7dd3fc" stroke-width="1.6"/><line x1="28" y1="36" x2="52" y2="36" stroke="#7dd3fc" stroke-width="1.6"/><circle cx="40" cy="4" r="2.8" fill="#34d399"/><circle cx="18" cy="18" r="2" fill="#38bdf8"/><circle cx="62" cy="16" r="2" fill="#c084fc"/></svg>`;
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
    if (eraId === 'camelot') {
      return {
        regSyms: CAMELOT_REG, regSet: CAMELOT_REG_SET, symMeta: CAMELOT_SYM_META, paytable: CAMELOT_PAYTABLE,
        jackpots: CAMELOT_JACKPOTS, sanctums: CAMELOT_SANCTUMS, ladder: CAMELOT_LADDER,
        upgrades: CAMELOT_UPGRADES, bounties: CAMELOT_BOUNTIES,
        isScatter: isCamelotScatter, isWild: isCamelotWild,
        orbSym: 'SOVEREIGN', wildSym: 'W_C', gWildSym: 'GW_C', topSym: 'ARTHUR',
        wildReels: [1, 2, 3], cols: 5, rows: 4,
      };
    }
    if (eraId === 'industrial') {
      return {
        regSyms: IND_REG, regSet: IND_REG_SET, symMeta: IND_SYM_META, paytable: IND_PAYTABLE,
        jackpots: IND_JACKPOTS, sanctums: IND_SANCTUMS, ladder: IND_LADDER,
        upgrades: IND_UPGRADES, bounties: IND_BOUNTIES,
        isScatter: isIndustrialScatter, isWild: isIndustrialWild,
        orbSym: 'BULLION', wildSym: 'W_I', gWildSym: 'GW_I', topSym: 'LOCO',
        wildReels: [1, 2, 3, 4], cols: 6, rows: 5,
      };
    }
    if (eraId === 'wwii') {
      return {
        regSyms: WWII_REG, regSet: WWII_REG_SET, symMeta: WWII_SYM_META, paytable: WWII_PAYTABLE,
        jackpots: WWII_JACKPOTS, sanctums: WWII_SANCTUMS, ladder: WWII_LADDER,
        upgrades: WWII_UPGRADES, bounties: WWII_BOUNTIES,
        isScatter: isWwiiScatter, isWild: isWwiiWild,
        orbSym: 'BOND', wildSym: 'W_W', gWildSym: 'GW_W', topSym: 'SPITFIRE',
        wildReels: [1, 2, 3], cols: 5, rows: 4,
      };
    }
    if (eraId === 'apollo') {
      return {
        regSyms: APOLLO_REG, regSet: APOLLO_REG_SET, symMeta: APOLLO_SYM_META, paytable: APOLLO_PAYTABLE,
        jackpots: APOLLO_JACKPOTS, sanctums: APOLLO_SANCTUMS, ladder: APOLLO_LADDER,
        upgrades: APOLLO_UPGRADES, bounties: APOLLO_BOUNTIES,
        isScatter: isApolloScatter, isWild: isApolloWild,
        orbSym: 'LUNAR_POD', wildSym: 'W_A', gWildSym: 'GW_A', topSym: 'SATURN',
        wildReels: [1, 2, 3], cols: 5, rows: 4,
      };
    }
    if (eraId === 'modern') {
      return {
        regSyms: MODERN_REG, regSet: MODERN_REG_SET, symMeta: MODERN_SYM_META, paytable: MODERN_PAYTABLE,
        jackpots: MODERN_JACKPOTS, sanctums: MODERN_SANCTUMS, ladder: MODERN_LADDER,
        upgrades: MODERN_UPGRADES, bounties: MODERN_BOUNTIES,
        isScatter: isModernScatter, isWild: isModernWild,
        orbSym: 'DATA_ORB', wildSym: 'W_M', gWildSym: 'GW_M', topSym: 'QUANTUM',
        wildReels: [0, 1, 2], cols: 3, rows: 3,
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
    CAMELOT_REG, CAMELOT_SYM_META, CAMELOT_PAYTABLE, CAMELOT_JACKPOTS, CAMELOT_SANCTUMS, CAMELOT_LADDER, CAMELOT_UPGRADES, CAMELOT_BOUNTIES,
    IND_REG, IND_SYM_META, IND_PAYTABLE, IND_JACKPOTS, IND_SANCTUMS, IND_LADDER, IND_UPGRADES, IND_BOUNTIES,
    WWII_REG, WWII_SYM_META, WWII_PAYTABLE, WWII_JACKPOTS, WWII_SANCTUMS, WWII_LADDER, WWII_UPGRADES, WWII_BOUNTIES,
    APOLLO_REG, APOLLO_SYM_META, APOLLO_PAYTABLE, APOLLO_JACKPOTS, APOLLO_SANCTUMS, APOLLO_LADDER, APOLLO_UPGRADES, APOLLO_BOUNTIES,
    MODERN_REG, MODERN_SYM_META, MODERN_PAYTABLE, MODERN_JACKPOTS, MODERN_SANCTUMS, MODERN_LADDER, MODERN_UPGRADES, MODERN_BOUNTIES, MODERN_LINES,
    isGreeceScatter, isGreeceWild, isRomeScatter, isRomeWild, isNorseScatter, isNorseWild, isCamelotScatter, isCamelotWild, isIndustrialScatter, isIndustrialWild, isWwiiScatter, isWwiiWild, isApolloScatter, isApolloWild, isModernScatter, isModernWild,
    getEraConfig, getEraPrestigeThreshold, getEraPrestigeMilestone, getEraHelpers, buildEraStrips,
    drawEraOrbPrize, rollGladiatorDuelMult, rollIndustrialGearMult, rollWwiiRadarMult, rollApolloLaserMult, rollModernWildMult, applyModernAutoNudge, resolveGreeceCascades, evaluateRomeGrid, evaluateCamelotGrid, resolveIndustrialTumbles, evaluateWwiiGrid, evaluateApolloGrid, evaluateModernGrid,
    createEmptyRuneSpots, cloneRuneSpots, getNorseClusterPay, resolveNorseClusters,
    simPoseidonCollectorFast, simOlympusFsFast, simOracleWheelFast, simLabyrinthFast,
    simCaesarTriumphFast, simColosseumFsFast, simChariotRaceFast,
    simValhallaHoardFast, simRagnarokFsFast, simNineRealmsWheelFast,
    simDragonHoardFast, simCamelotSiegeFsFast, simJoustTournamentFast, simDragonLairFast,
    simIronFoundryFast, simSteamworksFsFast, simRailRaceFast, simVaultHeistFast,
    simBattleshipStrikeFast, simAirborneFsFast, simConvoyEscortFast, simEnigmaCipherFast,
    simLunarLandingFast, simApolloOrbitalFsFast, simRocketAscentFast, simEagleDescentFast,
    simDataVaultFast, simSiliconFsFast, simPenthouseElevatorFast, simGlobalIpoFast,
    rollBonusRingMult, runEraSample,
    simEraHoldFast, getHoldOrbScale,
    ERA_HOLD_SPECIALS, drawEraHoldSpecial, resolveEraHoldSpecial, getEraHoldSpecialSVG,
    getEraSymbolSVG, getWonderSVG,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SolisEras = api;
})(typeof window !== 'undefined' ? window : globalThis);
