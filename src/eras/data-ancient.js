import { AUTO_INTERVALS_MS, WILD_STEPS, MOTOR_STEPS } from '../math/index.js';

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
  { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Hephaestus Automaton',       max: 5,  baseCost: 300,    growth: 3.30, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? `${(1000 / AUTO_INTERVALS_MS[5]).toFixed(2)}/s MAX` : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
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
  { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Praetorian Auto-Spinner',    max: 5,  baseCost: 720,    growth: 3.30, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? `${(1000 / AUTO_INTERVALS_MS[5]).toFixed(2)}/s MAX` : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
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
  { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Dwarven Automaton Loom',     max: 5,  baseCost: 1680,   growth: 3.30, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? `${(1000 / AUTO_INTERVALS_MS[5]).toFixed(2)}/s MAX` : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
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
  { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Squire Auto-Spinner',        max: 5,  baseCost: 2800,    growth: 3.40, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? `${(1000 / AUTO_INTERVALS_MS[5]).toFixed(2)}/s MAX` : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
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

export {
  GREECE_REG, GREECE_REG_SET, GREECE_SCATTERS, isGreeceScatter, isGreeceWild,
  GREECE_SYM_META, GREECE_PAYTABLE, GREECE_JACKPOTS, GREECE_PEARL_TABLE, GREECE_PEARL_LUT,
  GREECE_SANCTUMS, GREECE_LADDER, GREECE_UPGRADES, GREECE_BOUNTIES, ORIG_GREECE_STRIPS,
  ROME_REG, ROME_REG_SET, ROME_SCATTERS, isRomeScatter, isRomeWild,
  ROME_SYM_META, ROME_PAYTABLE, ROME_JACKPOTS, ROME_DENARIUS_TABLE, ROME_DENARIUS_LUT,
  ROME_SANCTUMS, ROME_LADDER, ROME_UPGRADES, ROME_BOUNTIES, ORIG_ROME_STRIPS,
  NORSE_REG, NORSE_REG_SET, NORSE_SCATTERS, isNorseScatter, isNorseWild,
  NORSE_SYM_META, NORSE_PAYTABLE, getNorseClusterPay, NORSE_JACKPOTS, NORSE_ORB_TABLE, NORSE_ORB_LUT,
  NORSE_SANCTUMS, NORSE_LADDER, NORSE_UPGRADES, NORSE_BOUNTIES, ORIG_NORSE_STRIPS,
  CAMELOT_REG, CAMELOT_REG_SET, CAMELOT_SCATTERS, isCamelotScatter, isCamelotWild,
  CAMELOT_SYM_META, CAMELOT_PAYTABLE, CAMELOT_JACKPOTS, CAMELOT_SOV_TABLE, CAMELOT_SOV_LUT,
  CAMELOT_SANCTUMS, CAMELOT_LADDER, CAMELOT_UPGRADES, CAMELOT_BOUNTIES, ORIG_CAMELOT_STRIPS,
};
