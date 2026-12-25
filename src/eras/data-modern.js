import { AUTO_INTERVALS_MS, WILD_STEPS, MOTOR_STEPS } from '../math/index.js';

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
  { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Clockwork Auto-Engine',       max: 5,  baseCost: 14000,    growth: 3.45, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? `${(1000 / AUTO_INTERVALS_MS[5]).toFixed(2)}/s MAX` : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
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
  { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Automated Command Desk',      max: 5,  baseCost: 63000,     growth: 3.45, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? `${(1000 / AUTO_INTERVALS_MS[5]).toFixed(2)}/s MAX` : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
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
  { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Apollo Guidance Computer',     max: 5,  baseCost: 240000,    growth: 3.45, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? `${(1000 / AUTO_INTERVALS_MS[5]).toFixed(2)}/s MAX` : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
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
  { id: 'autoSpin',     minPrestige: 0, cat: 'BASE',  name: 'Cloud Bot Auto-Spinner',       max: 5,  baseCost: 520000,    growth: 3.45, effectText: (l) => `${l === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[l]).toFixed(2)}/s`} → ${l >= 5 ? `${(1000 / AUTO_INTERVALS_MS[5]).toFixed(2)}/s MAX` : `${(1000 / AUTO_INTERVALS_MS[l + 1]).toFixed(2)}/s`}` },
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

export {
  IND_REG, IND_REG_SET, IND_SCATTERS, isIndustrialScatter, isIndustrialWild,
  IND_SYM_META, IND_PAYTABLE, IND_JACKPOTS, IND_BULLION_TABLE, IND_BULLION_LUT, IND_GEAR_LUT,
  IND_SANCTUMS, IND_LADDER, IND_UPGRADES, IND_BOUNTIES, ORIG_IND_STRIPS,
  WWII_REG, WWII_REG_SET, WWII_SCATTERS, isWwiiScatter, isWwiiWild,
  WWII_SYM_META, WWII_PAYTABLE, WWII_JACKPOTS, WWII_BOND_TABLE, WWII_BOND_LUT,
  WWII_SANCTUMS, WWII_LADDER, WWII_UPGRADES, WWII_BOUNTIES, ORIG_WWII_STRIPS,
  APOLLO_REG, APOLLO_REG_SET, APOLLO_SCATTERS, isApolloScatter, isApolloWild,
  APOLLO_SYM_META, APOLLO_PAYTABLE, APOLLO_JACKPOTS, APOLLO_POD_TABLE, APOLLO_POD_LUT,
  APOLLO_SANCTUMS, APOLLO_LADDER, APOLLO_UPGRADES, APOLLO_BOUNTIES, ORIG_APOLLO_STRIPS,
  MODERN_REG, MODERN_REG_SET, MODERN_SCATTERS, isModernScatter, isModernWild,
  MODERN_SYM_META, MODERN_PAYTABLE, MODERN_HIGH_SET, MODERN_LOW_SET, MODERN_LINES, MODERN_JACKPOTS,
  MODERN_ORB_TABLE, MODERN_ORB_LUT,
  MODERN_SANCTUMS, MODERN_LADDER, MODERN_UPGRADES, MODERN_BOUNTIES, ORIG_MODERN_STRIPS,
};
