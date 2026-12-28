const REGULAR_SYMS = ['SUN', 'ANU', 'PHX', 'ANK', 'A', 'K', 'Q', 'J', 'T'];
const REG_SET = new Set(REGULAR_SYMS);
const SC_SYMS = new Set(['SC_B', 'SC_G', 'SC_R']);
const isScatterSym = (s) => SC_SYMS.has(s);
const isWildSym = (s) => s === 'W' || s === 'GW';
const REPLACE_POOL = ['A', 'K', 'Q', 'J', 'ANK', 'PHX', 'ANU', 'Q', 'K', 'SUN'];

const BIT_B = 1; // Sapphire (Blue): Global FS Multiplier
const BIT_G = 2; // Emerald (Green): Extra Spins + Relic Surge
const BIT_R = 4; // Ruby (Red): Guaranteed Solar Wild Storm
const SC_TO_BIT = { SC_B: BIT_B, SC_G: BIT_G, SC_R: BIT_R };
const SC_TO_KEY = { SC_B: 'B', SC_G: 'G', SC_R: 'R' };

const FEATURE_INFO = {
  B: { bit: BIT_B, name: 'SAPPHIRE MULT',   flyClass: 'fly-blue',  color: '#9ad0ff' },
  G: { bit: BIT_G, name: 'EMERALD SURGE',   flyClass: 'fly-green', color: '#82f0bf' },
  R: { bit: BIT_R, name: 'RUBY WILD STORM', flyClass: 'fly-red',   color: '#ff9c9e' },
};

const SYM_META = {
  SUN: 'Mask of Solis', ANU: 'Obsidian Jackal', PHX: 'Solar Falcon', ANK: 'Emerald Ankh',
  A: 'Ruby Ace', K: 'Sapphire King', Q: 'Emerald Queen', J: 'Amber Jack', T: 'Turquoise Ten',
  W: 'Scarab Wild', GW: 'Golden Scarab Wild', BLANK: 'Obsidian Blank',
  SC_B: 'Sapphire Relic', SC_G: 'Emerald Relic', SC_R: 'Ruby Relic', ORB: 'Golden Sun Orb',
};

const ERA_ORDER = ['egypt', 'greece', 'rome', 'norse', 'camelot', 'industrial', 'wwii', 'apollo', 'modern'];

const ERA_META = {
  egypt: {
    id: 'egypt', roman: 'I', name: 'Ancient Egypt', title: 'Sanctum of Solis',
    currencyName: 'Solar Credits', currencyShort: 'cr',
    shardName: 'Solar Shards', cols: 5, rows: 3, waysLabel: '243 WAYS',
    unlockDesc: 'Starting Era — 5×3 243-Ways Slot',
    nextEra: 'greece',
  },
  greece: {
    id: 'greece', roman: 'II', name: 'Ancient Greece', title: 'Sanctum of Olympus',
    currencyName: 'Greek Drachmas', currencyShort: 'Dr',
    shardName: 'Ambrosia Shards', cols: 6, rows: 4, waysLabel: '4,096 CASCADING WAYS',
    unlockDesc: 'Complete Egypt Prestige IV & build the Great Pyramid',
    nextEra: 'rome',
  },
  rome: {
    id: 'rome', roman: 'III', name: 'Ancient Rome', title: 'Colosseum of Imperium',
    currencyName: 'Roman Denarii', currencyShort: 'Dn',
    shardName: 'Imperial Laurels', cols: 5, rows: 4, waysLabel: '1,024 ARENA WAYS',
    unlockDesc: 'Complete Greece Prestige IV & build the Parthenon',
    nextEra: 'norse',
  },
  norse: {
    id: 'norse', roman: 'IV', name: 'Norse Valhalla', title: 'Hall of Valhalla',
    currencyName: 'Norse Hacksilver', currencyShort: 'Hs',
    shardName: 'Valkyrie Runes', cols: 6, rows: 5, waysLabel: '6×5 CLUSTER PAYS',
    unlockDesc: 'Complete Rome Prestige IV & build The Colosseum',
    nextEra: 'camelot',
  },
  camelot: {
    id: 'camelot', roman: 'V', name: 'Medieval England', title: 'Camelot of Excalibur',
    currencyName: 'Gold Sovereigns', currencyShort: 'Sv',
    shardName: 'Grail Shards', cols: 5, rows: 4, waysLabel: '1,024 EXCALIBUR WAYS',
    unlockDesc: 'Complete Norse Prestige IV & build Yggdrasil',
    nextEra: 'industrial',
  },
  industrial: {
    id: 'industrial', roman: 'VI', name: 'Industrial Age', title: 'Grand Ironworks',
    currencyName: 'Gold Bullion', currencyShort: 'Bn',
    shardName: 'Steam Cogs', cols: 6, rows: 5, waysLabel: '6×5 PAY-ANYWHERE TUMBLE',
    unlockDesc: 'Complete England Prestige IV & build Camelot Citadel',
    nextEra: 'wwii',
  },
  wwii: {
    id: 'wwii', roman: 'VII', name: 'World War II', title: 'Operation Victory',
    currencyName: 'War Bonds', currencyShort: 'Wb',
    shardName: 'Victory Stars', cols: 5, rows: 4, waysLabel: '1,024 RADAR TACTICAL WAYS',
    unlockDesc: 'Complete Industrial Prestige IV & build The Crystal Palace',
    nextEra: 'apollo',
  },
  apollo: {
    id: 'apollo', roman: 'VIII', name: 'Space Age', title: 'Mission Control Apollo',
    currencyName: 'Lunar Credits', currencyShort: 'Lc',
    shardName: 'Starlight Shards', cols: 5, rows: 4, waysLabel: '5×4 SPLIT-BOOSTER WAYS',
    unlockDesc: 'Complete WWII Prestige IV & build the Monument of Victory',
    nextEra: 'modern',
  },
  modern: {
    id: 'modern', roman: 'IX', name: 'Modern Age', title: 'Silicon Valley 3-Reel',
    currencyName: 'Digital Credits', currencyShort: 'Dc',
    shardName: 'Quantum Shards', cols: 3, rows: 3, waysLabel: '5 CLASSIC LINES',
    unlockDesc: 'Complete Space Age Prestige IV & build Tranquility Lunar Base',
    nextEra: null,
  },
};

const ERA_WONDERS = {
  egypt: {
    id: 'egypt', name: 'Great Pyramid of Solis', era: 'egypt', reqAsc: 4,
    buffText: '+40% All-Era Payouts & unlocks Era II: Ancient Greece!',
    allPayMult: 1.40,
  },
  greece: {
    id: 'greece', name: 'The Parthenon of Athena', era: 'greece', reqAsc: 4,
    buffText: '+60% All-Era Bonus Payouts & unlocks Era III: Ancient Rome!',
    bonusMult: 1.60,
  },
  rome: {
    id: 'rome', name: 'The Colosseum of Imperium', era: 'rome', reqAsc: 4,
    buffText: '+100% All-Era Payouts, +1 Extra FS/Hold Life & unlocks Era IV: Norse Valhalla!',
    allPayMult: 2.0, extraLife: 1,
  },
  norse: {
    id: 'norse', name: 'Yggdrasil, The World Tree', era: 'norse', reqAsc: 4,
    buffText: '+120% All-Era Payouts, +25% Rune/Cascade/Duel Mults & unlocks Era V: Medieval England!',
    allPayMult: 2.20,
  },
  camelot: {
    id: 'camelot', name: 'Camelot Citadel', era: 'camelot', reqAsc: 4,
    buffText: '+150% All-Era Payouts, +15% Bonus Power & unlocks Era VI: Industrial Age!',
    allPayMult: 2.50,
  },
  industrial: {
    id: 'industrial', name: 'The Crystal Palace', era: 'industrial', reqAsc: 4,
    buffText: '+180% All-Era Payouts, +20% Gear & Bonus Mults & unlocks Era VII: World War II!',
    allPayMult: 2.80,
  },
  wwii: {
    id: 'wwii', name: 'Monument of Victory', era: 'wwii', reqAsc: 4,
    buffText: '+220% All-Era Payouts, +1 Extra FS/Hold Life & unlocks Era VIII: Space Age!',
    allPayMult: 3.20, extraLife: 1,
  },
  apollo: {
    id: 'apollo', name: 'Tranquility Lunar Base', era: 'apollo', reqAsc: 4,
    buffText: '+260% All-Era Payouts, +25% Bonus Trigger Odds & unlocks Era IX: Modern Age!',
    allPayMult: 3.60, popMult: 1.25,
  },
  modern: {
    id: 'modern', name: 'The Quantum Spire', era: 'modern', reqAsc: 4,
    buffText: '+400% All-Era Payouts, +1 Base Wild Mult, +25% Bonus Power & unlocks X. Grand VIP Blackjack!',
    allPayMult: 4.00, bonusMult: 1.25, wildAdd: 1,
  },
};

// Shared Branching Pantheon Skill Tree (4 Civilization Branches, 16 Nodes — Rebalanced)
const PANTHEON_NODES = [
  // Solar Branch (Egypt)
  { id: 'pSunWays',      branch: 'solar',    tier: 1, cost: 3, req: null,           name: 'Sun-Blessed Reels',   desc: '+8% All-Era Ways, Cascade & Cluster payouts.' },
  { id: 'pVaultKey',     branch: 'solar',    tier: 2, cost: 4, req: 'pSunWays',     name: 'Golden Vault Key',    desc: '+0.6% Hold & Spin lock rate across all Eras.' },
  { id: 'pPopAura',      branch: 'solar',    tier: 3, cost: 5, req: 'pVaultKey',    name: 'Pyramid Resonance',   desc: '+10% Random Bonus Pop & Feature trigger odds across all Eras.' },
  { id: 'pEternalQol',   branch: 'solar',    tier: 4, cost: 6, req: 'pPopAura',     name: 'Pharaoh’s Eternity',  desc: 'Start every Era & Prestige with Auto-Play Lv 1 & Fast-Bonus unlocked!' },

  // Olympian Branch (Greece)
  { id: 'pZeusFlow',     branch: 'olympus',  tier: 1, cost: 3, req: null,           name: 'Zeus’s Momentum',     desc: '+10% stronger Hot Streaks & Zeus Cascade multipliers in all Eras.' },
  { id: 'pOracleEye',    branch: 'olympus',  tier: 2, cost: 4, req: 'pZeusFlow',    name: 'Oracle’s Foresight',  desc: '+10% Bonus Round payouts across all 4 Eras.' },
  { id: 'pHephaestus',   branch: 'olympus',  tier: 3, cost: 5, req: 'pOracleEye',   name: 'Forge of Hephaestus', desc: '+1 permanent extra Wild on strips in every Era.' },
  { id: 'pAmbrosia',     branch: 'olympus',  tier: 4, cost: 6, req: 'pHephaestus',  name: 'Ambrosia Tribute',    desc: '+35% Passive Era Tribute income & cross-Era Tribute multiplier.' },

  // Imperial Branch (Rome)
  { id: 'pGladEdge',     branch: 'imperial', tier: 1, cost: 3, req: null,           name: 'Gladiator’s Edge',    desc: '+0.25× base Wild & Duel Multiplier across all Eras.' },
  { id: 'pLegionGold',   branch: 'imperial', tier: 2, cost: 4, req: 'pGladEdge',    name: 'Legion Logistics',    desc: '+15% Base Stake across all 4 Eras.' },
  { id: 'pSenateJp',     branch: 'imperial', tier: 3, cost: 5, req: 'pLegionGold',  name: 'Senate Treasury',     desc: '+20% Progressive Jackpot seeds across all 4 Eras.' },
  { id: 'pPaxImperia',   branch: 'imperial', tier: 4, cost: 7, req: 'pSenateJp',    name: 'Pax Imperia',         desc: '+1 Free Spin & +8% Bonus Payouts in every Era bonus.' },

  // Valhalla Branch (Norse)
  { id: 'pNorseCluster', branch: 'valhalla', tier: 1, cost: 3, req: null,           name: 'Runic Harmony',       desc: '+10% Cluster & All-Era Ways payouts.' },
  { id: 'pBifrostOrb',   branch: 'valhalla', tier: 2, cost: 4, req: 'pNorseCluster',name: 'Bifrost Modifier',    desc: '+4% Modifier Orb (Collect / 2× / +1 Life) chance inside Hold & Spin.' },
  { id: 'pValkyrieCd',   branch: 'valhalla', tier: 3, cost: 5, req: 'pBifrostOrb',  name: 'Valkyrie Haste',      desc: '-20% Patron God active ability cooldown across all Eras.' },
  { id: 'pWorldTree',    branch: 'valhalla', tier: 4, cost: 7, req: 'pValkyrieCd',  name: 'Roots of Yggdrasil',  desc: '+15% All-Era Payouts & +25% Passive Era Tribute!' },

  // Camelot Branch (Medieval England)
  { id: 'pExcaliburEdge',branch: 'camelot',   tier: 1, cost: 3, req: null,           name: 'Blade of Excalibur',  desc: '+12% All-Era Ways, Cascade, Cluster & Mystery Shield payouts.' },
  { id: 'pDragonFire',   branch: 'camelot',   tier: 2, cost: 4, req: 'pExcaliburEdge',name: 'Dragonfire Forge',   desc: '+15% Hold & Spin Orb values & Jackpot seeds across all Eras.' },
  { id: 'pRoundTable',   branch: 'camelot',   tier: 3, cost: 5, req: 'pDragonFire',  name: 'Chivalry of the Table',desc: '+15% Random Bonus Pop & Wheel/Joust/Maze payouts across all Eras.' },
  { id: 'pHolyGrail',    branch: 'camelot',   tier: 4, cost: 8, req: 'pRoundTable',  name: 'Eternal Holy Grail',  desc: '+20% All-Era Payouts, +1 Extra Free Spin & +30% Passive Era Tribute!' },

  // Ironworks Branch (Industrial Revolution)
  { id: 'pSteamBoiler',  branch: 'industrial',tier: 1, cost: 4, req: null,           name: 'High-Pressure Boiler',desc: '+14% Pay-Anywhere, Cascade & All-Era Ways payouts.' },
  { id: 'pBrassDynamo',  branch: 'industrial',tier: 2, cost: 5, req: 'pSteamBoiler', name: 'Brass Dynamo',        desc: '+18% Hold & Spin Crucible, Piston & Orb payouts across all Eras.' },
  { id: 'pRailBaron',    branch: 'industrial',tier: 3, cost: 6, req: 'pBrassDynamo', name: 'Railroad Magnate',    desc: '+18% Base Stake & +15% Race/Wheel/Heist Bonus payouts.' },
  { id: 'pCrystalCrown', branch: 'industrial',tier: 4, cost: 9, req: 'pRailBaron',   name: 'Crystal Exposition',  desc: '+25% All-Era Payouts & +35% Passive Era Tribute across all 7 Eras!' },

  // Victory Branch (World War II)
  { id: 'pRadarLock',    branch: 'victory',   tier: 1, cost: 4, req: null,           name: 'Radar Fire Control',  desc: '+15% Tactical Lock-On, Wild & All-Era Ways payouts.' },
  { id: 'pEnigmaBreak',  branch: 'victory',   tier: 2, cost: 5, req: 'pRadarLock',   name: 'Enigma Decryption',   desc: '+18% Random Bonus Pop & +5% Hold & Spin Modifier Orb odds.' },
  { id: 'pFleetCommand', branch: 'victory',   tier: 3, cost: 6, req: 'pEnigmaBreak', name: 'Supreme Fleet',       desc: '+25% Progressive Jackpot seeds & -15% Patron cooldowns.' },
  { id: 'pVictoryMedal', branch: 'victory',   tier: 4, cost: 10,req: 'pFleetCommand',name: 'Medal of Victory',    desc: '+30% All-Era Payouts, +1 Extra Free Spin & +40% Era Tribute!' },

  // Apollo Branch (Space Age)
  { id: 'pSaturnThrust', branch: 'apollo',    tier: 1, cost: 5, req: null,           name: 'Saturn V Propulsion', desc: '+18% Split-Booster, Wild & All-Era Ways payouts.' },
  { id: 'pTelemetryNet', branch: 'apollo',    tier: 2, cost: 6, req: 'pSaturnThrust',name: 'Telemetry Array',     desc: '+20% Random Bonus Pop & +5% Hold & Spin Modifier Orb odds.' },
  { id: 'pLunarOrbit',   branch: 'apollo',    tier: 3, cost: 7, req: 'pTelemetryNet',name: 'Lunar Orbit Relay',   desc: '+30% Progressive Jackpot seeds & -15% Patron cooldowns.' },
  { id: 'pTranquility',  branch: 'apollo',    tier: 4, cost: 12,req: 'pLunarOrbit',  name: 'Tranquility Horizon', desc: '+35% All-Era Payouts, +1 Extra Free Spin & +45% Era Tribute!' },

  // Modern Tech Branch (Silicon Valley 3-Reel)
  { id: 'pSiliconClock', branch: 'modern',    tier: 1, cost: 5, req: null,           name: 'Silicon Clock Cycle', desc: '+18% Stepper Wild, Nudge & All-Era Ways/Line payouts.' },
  { id: 'pNeuralNet',    branch: 'modern',    tier: 2, cost: 6, req: 'pSiliconClock',name: 'Neural Net Router',   desc: '+20% Random Bonus Pop & +5% Hold & Spin Special Orb odds.' },
  { id: 'pQuantumLedger',branch: 'modern',    tier: 3, cost: 7, req: 'pNeuralNet',   name: 'Quantum Ledger',      desc: '+30% Progressive Jackpot seeds & -15% Patron cooldowns.' },
  { id: 'pSingularity',  branch: 'modern',    tier: 4, cost: 12,req: 'pQuantumLedger',name: 'The Singularity',    desc: '+40% All-Era Payouts, +1 Extra Free Spin & +50% Era Tribute!' },
];

// Swappable Patron Gods (3 per Era — Passive Playstyle + Active Cooldown Blessing)
const PATRON_GODS = {
  egypt: [
    {
      id: 'ra', name: 'Ra', role: 'Speed / Streak', color: '#ffd65c',
      passiveDesc: '+15% Reel Speed & +20% Hot Streak scaling',
      activeName: 'Solar Flare', activeDesc: '2× All Slot Payouts for 20s',
      cooldownSec: 75, durationSec: 20,
      passive: { speedMult: 1.15, streakScale: 1.20 },
      active: { kind: 'waysBoost', mult: 2.0 },
    },
    {
      id: 'anubis', name: 'Anubis', role: 'Bonus Hunter', color: '#78c0ff',
      passiveDesc: '+18% Random Bonus Pop & Relic odds',
      activeName: 'Soul Harvest', activeDesc: '2.5× Bonus Pop chance for 20s',
      cooldownSec: 80, durationSec: 20,
      passive: { popScale: 1.18 },
      active: { kind: 'popBoost', mult: 2.5 },
    },
    {
      id: 'sobek', name: 'Sobek', role: 'Jackpot Chaser', color: '#52e3a4',
      passiveDesc: '+15% Sun Orb & Jackpot payouts',
      activeName: 'Nile Flood', activeDesc: '+20% Hold lock odds & 1.3× Orb values (25s)',
      cooldownSec: 85, durationSec: 25,
      passive: { orbMult: 1.15 },
      active: { kind: 'holdBoost', lockAdd: 20, orbMult: 1.3 },
    },
  ],
  greece: [
    {
      id: 'hermes', name: 'Hermes', role: 'Speed / Cascade', color: '#7de8ff',
      passiveDesc: '+15% Reel Speed & +18% Zeus Cascade step',
      activeName: 'Winged Rush', activeDesc: '2× All Cascade Payouts for 20s',
      cooldownSec: 75, durationSec: 20,
      passive: { speedMult: 1.15, streakScale: 1.18 },
      active: { kind: 'waysBoost', mult: 2.0 },
    },
    {
      id: 'athena', name: 'Athena', role: 'Bonus Hunter', color: '#ffe484',
      passiveDesc: '+18% Olympus / Wheel / Maze Pop odds',
      activeName: 'Aegis Vision', activeDesc: '2.5× Bonus Pop chance for 20s',
      cooldownSec: 80, durationSec: 20,
      passive: { popScale: 1.18 },
      active: { kind: 'popBoost', mult: 2.5 },
    },
    {
      id: 'poseidon', name: 'Poseidon', role: 'Jackpot Chaser', color: '#59e8d0',
      passiveDesc: '+15% Pearl & Jackpot payouts',
      activeName: 'Tidal Surge', activeDesc: '+20% Hold lock odds & 1.3× Pearl values (25s)',
      cooldownSec: 85, durationSec: 25,
      passive: { orbMult: 1.15 },
      active: { kind: 'holdBoost', lockAdd: 20, orbMult: 1.3 },
    },
  ],
  rome: [
    {
      id: 'mars', name: 'Mars', role: 'Speed / Duel', color: '#ff8278',
      passiveDesc: '+15% Reel Speed & +1 Gladiator Duel min power',
      activeName: 'War Cry', activeDesc: '2× All Arena & Duel Payouts for 20s',
      cooldownSec: 75, durationSec: 20,
      passive: { speedMult: 1.15, duelAdd: 1 },
      active: { kind: 'waysBoost', mult: 2.0 },
    },
    {
      id: 'fortuna', name: 'Fortuna', role: 'Bonus Hunter', color: '#ffd65c',
      passiveDesc: '+18% Colosseum / Chariot Pop odds',
      activeName: 'Wheel of Fortune', activeDesc: '2.5× Bonus Pop chance for 20s',
      cooldownSec: 80, durationSec: 20,
      passive: { popScale: 1.18 },
      active: { kind: 'popBoost', mult: 2.5 },
    },
    {
      id: 'jupiter', name: 'Jupiter', role: 'Jackpot Chaser', color: '#c4a6ff',
      passiveDesc: '+15% Denarius & Jackpot payouts',
      activeName: 'Imperial Decree', activeDesc: '+20% Hold lock odds & 1.3× Coin values (25s)',
      cooldownSec: 85, durationSec: 25,
      passive: { orbMult: 1.15 },
      active: { kind: 'holdBoost', lockAdd: 20, orbMult: 1.3 },
    },
  ],
  norse: [
    {
      id: 'thor', name: 'Thor', role: 'Speed / Runes', color: '#82f0ff',
      passiveDesc: '+15% Reel Speed & +20% Cluster Rune scaling',
      activeName: 'Mjolnir Smash', activeDesc: '2× All Cluster & Rune Payouts for 20s',
      cooldownSec: 75, durationSec: 20,
      passive: { speedMult: 1.15, streakScale: 1.20 },
      active: { kind: 'waysBoost', mult: 2.0 },
    },
    {
      id: 'odin', name: 'Odin', role: 'Bonus Hunter', color: '#d4a6ff',
      passiveDesc: '+18% Ragnarok & Yggdrasil Pop odds',
      activeName: 'Allfather’s Gaze', activeDesc: '2.5× Bonus Pop chance for 20s',
      cooldownSec: 80, durationSec: 20,
      passive: { popScale: 1.18 },
      active: { kind: 'popBoost', mult: 2.5 },
    },
    {
      id: 'freyja', name: 'Freyja', role: 'Jackpot Chaser', color: '#78f5be',
      passiveDesc: '+15% Bifrost Orb & Jackpot payouts',
      activeName: 'Golden Tears', activeDesc: '+20% Hold lock odds & 1.3× Orb values (25s)',
      cooldownSec: 85, durationSec: 25,
      passive: { orbMult: 1.15 },
      active: { kind: 'holdBoost', lockAdd: 20, orbMult: 1.3 },
    },
  ],
  camelot: [
    {
      id: 'arthur', name: 'King Arthur', role: 'Ways / Excalibur', color: '#ffe484',
      passiveDesc: '+15% Ways & +0.5× Expanding Wild Mult',
      activeName: 'Excalibur Surge', activeDesc: '2.2× All Ways & Expanding Wild Payouts for 20s',
      cooldownSec: 75, durationSec: 20,
      passive: { speedMult: 1.12, streakScale: 1.20 },
      active: { kind: 'waysBoost', mult: 2.2 },
    },
    {
      id: 'merlin', name: 'Merlin', role: 'Bonus Hunter', color: '#78f5be',
      passiveDesc: '+20% Siege, Joust & Dragon Lair Pop odds',
      activeName: 'Arcane Spell Surge', activeDesc: '2.5× Bonus Pop chance for 22s',
      cooldownSec: 80, durationSec: 22,
      passive: { popScale: 1.20 },
      active: { kind: 'popBoost', mult: 2.5 },
    },
    {
      id: 'ladyLake', name: 'Lady of the Lake', role: 'Jackpot Chaser', color: '#82d8ff',
      passiveDesc: '+18% Sovereign Orb & Jackpot payouts',
      activeName: 'Avalon Blessing', activeDesc: '+22% Hold lock odds & 1.3× Sovereign values (25s)',
      cooldownSec: 85, durationSec: 25,
      passive: { orbMult: 1.18 },
      active: { kind: 'holdBoost', lockAdd: 22, orbMult: 1.3 },
    },
  ],
  industrial: [
    {
      id: 'watt', name: 'James Watt', role: 'Steam / Gears', color: '#f6c854',
      passiveDesc: '+15% Reel Speed & +20% Gear Multiplier power',
      activeName: 'Full Steam Ahead', activeDesc: '2.2× All Pay-Anywhere & Gear Payouts for 20s',
      cooldownSec: 75, durationSec: 20,
      passive: { speedMult: 1.15, streakScale: 1.20 },
      active: { kind: 'waysBoost', mult: 2.2 },
    },
    {
      id: 'tesla', name: 'Nikola Tesla', role: 'Bonus Hunter', color: '#78e8ff',
      passiveDesc: '+22% Steamworks, Rail & Vault Pop odds',
      activeName: 'Tesla Coil Surge', activeDesc: '2.6× Bonus Pop chance for 22s',
      cooldownSec: 80, durationSec: 22,
      passive: { popScale: 1.22 },
      active: { kind: 'popBoost', mult: 2.6 },
    },
    {
      id: 'victoria', name: 'Queen Victoria', role: 'Bullion Treasury', color: '#ff94a8',
      passiveDesc: '+20% Bullion Orb & Jackpot payouts',
      activeName: 'Imperial Mint', activeDesc: '+22% Hold lock odds & 1.35× Bullion values (25s)',
      cooldownSec: 85, durationSec: 25,
      passive: { orbMult: 1.20 },
      active: { kind: 'holdBoost', lockAdd: 22, orbMult: 1.35 },
    },
  ],
  wwii: [
    {
      id: 'eisenhower', name: 'Gen. Eisenhower', role: 'Airborne / Ways', color: '#9cf5a4',
      passiveDesc: '+16% Speed & +22% Radar/Streak scaling',
      activeName: 'Airborne Overlord', activeDesc: '2.3× All Ways & Radar Lock-On Payouts for 20s',
      cooldownSec: 75, durationSec: 20,
      passive: { speedMult: 1.16, streakScale: 1.22 },
      active: { kind: 'waysBoost', mult: 2.3 },
    },
    {
      id: 'turing', name: 'Alan Turing', role: 'Cipher / Pop', color: '#82f0ff',
      passiveDesc: '+24% Airborne, Convoy & Enigma Pop odds',
      activeName: 'Ultra Decryption', activeDesc: '2.7× Bonus Pop chance for 22s',
      cooldownSec: 78, durationSec: 22,
      passive: { popScale: 1.24 },
      active: { kind: 'popBoost', mult: 2.7 },
    },
    {
      id: 'nimitz', name: 'Adm. Nimitz', role: 'Fleet / Jackpots', color: '#ffd65c',
      passiveDesc: '+22% War Bond & Fleet Jackpot payouts',
      activeName: 'Pacific Salvo', activeDesc: '+24% Hold lock odds & 1.35× Bond values (25s)',
      cooldownSec: 85, durationSec: 25,
      passive: { orbMult: 1.22 },
      active: { kind: 'holdBoost', lockAdd: 24, orbMult: 1.35 },
    },
  ],
  apollo: [
    {
      id: 'director', name: 'Flight Director', role: 'Speed / Splits', color: '#60e8ff',
      passiveDesc: '+16% Reel Speed & +25% Hot-Streak scaling',
      activeName: 'Go For Launch', activeDesc: '2.4× All Split-Booster & Ways Payouts for 20s',
      cooldownSec: 75, durationSec: 20,
      passive: { speedMult: 1.16, streakScale: 1.25 },
      active: { kind: 'waysBoost', mult: 2.4 },
    },
    {
      id: 'engineer', name: 'Chief Engineer', role: 'Lunar Pods / Orbs', color: '#ffe066',
      passiveDesc: '+24% Lunar Pod & Mission Jackpot payouts',
      activeName: 'Thruster Ignition', activeDesc: '+25% Hold lock odds & 1.4× Lunar Pod values (25s)',
      cooldownSec: 82, durationSec: 25,
      passive: { orbMult: 1.24 },
      active: { kind: 'holdBoost', lockAdd: 25, orbMult: 1.4 },
    },
    {
      id: 'commander', name: 'Mission Commander', role: 'Orbital / Bonus Pop', color: '#5cf5a4',
      passiveDesc: '+25% Orbital FS, Ascent & Descent Pop odds',
      activeName: 'Orbital Telemetry', activeDesc: '2.8× Bonus Pop chance for 22s',
      cooldownSec: 78, durationSec: 22,
      passive: { popScale: 1.25 },
      active: { kind: 'popBoost', mult: 2.8 },
    },
  ],
  modern: [
    {
      id: 'architect', name: 'The Architect', role: 'Speed / Wilds', color: '#38bdf8',
      passiveDesc: '+18% Reel Speed & +1 Base Wild Mult',
      activeName: 'Overclock Bus', activeDesc: '2.0× All Slot Payouts for 20s',
      cooldownSec: 75, durationSec: 20,
      passive: { speedMult: 1.18, wildAdd: 1 },
      active: { kind: 'waysBoost', mult: 2.0 },
    },
    {
      id: 'hacker', name: 'The Hacker', role: 'Bonus Pops', color: '#a78bfa',
      passiveDesc: '+20% Random Bonus Pop & Scatter odds',
      activeName: 'Zero-Day Exploit', activeDesc: '2.5× Bonus Pop chance for 20s',
      cooldownSec: 80, durationSec: 20,
      passive: { popScale: 1.20 },
      active: { kind: 'popBoost', mult: 2.5 },
    },
    {
      id: 'founder', name: 'The Founder', role: 'Vault / Jackpots', color: '#34d399',
      passiveDesc: '+20% Data Orb & Hardware Wallet payouts',
      activeName: 'Seed Round', activeDesc: '+20% Hold lock odds & 1.3× Orb values (25s)',
      cooldownSec: 85, durationSec: 25,
      passive: { orbMult: 1.20 },
      active: { kind: 'holdBoost', lockAdd: 20, orbMult: 1.3 },
    },
  ],
};

function getPantheonBonuses(pantheonNodes = {}, wonders = {}) {
  const n = pantheonNodes || {};
  const w = wonders || {};
  return {
    waysMult: (n.pSunWays ? 1.08 : 1.0) * (n.pNorseCluster ? 1.10 : 1.0) * (n.pWorldTree ? 1.15 : 1.0)
      * (n.pExcaliburEdge ? 1.12 : 1.0) * (n.pHolyGrail ? 1.20 : 1.0)
      * (n.pSteamBoiler ? 1.14 : 1.0) * (n.pCrystalCrown ? 1.25 : 1.0)
      * (n.pRadarLock ? 1.15 : 1.0) * (n.pVictoryMedal ? 1.30 : 1.0)
      * (n.pSaturnThrust ? 1.18 : 1.0) * (n.pTranquility ? 1.35 : 1.0)
      * (n.pSiliconClock ? 1.18 : 1.0) * (n.pSingularity ? 1.40 : 1.0)
      * (w.egypt ? 1.40 : 1.0) * (w.rome ? 2.0 : 1.0) * (w.norse ? 2.20 : 1.0)
      * (w.camelot ? 2.50 : 1.0) * (w.industrial ? 2.80 : 1.0) * (w.wwii ? 3.20 : 1.0) * (w.apollo ? 3.60 : 1.0) * (w.modern ? 5.00 : 1.0),
    bonusMult: (n.pOracleEye ? 1.10 : 1.0) * (n.pPaxImperia ? 1.08 : 1.0) * (n.pRoundTable ? 1.15 : 1.0)
      * (n.pRailBaron ? 1.15 : 1.0) * (w.greece ? 1.60 : 1.0) * (w.camelot ? 1.15 : 1.0) * (w.industrial ? 1.20 : 1.0) * (w.modern ? 1.25 : 1.0),
    holdLockBonusPermille: n.pVaultKey ? 6 : 0,
    popScale: (n.pPopAura ? 1.10 : 1.0) * (n.pRoundTable ? 1.15 : 1.0) * (n.pEnigmaBreak ? 1.18 : 1.0)
      * (n.pTelemetryNet ? 1.20 : 1.0) * (n.pNeuralNet ? 1.20 : 1.0) * (w.apollo ? 1.25 : 1.0),
    eternalQol: Boolean(n.pEternalQol),
    streakCascadeScale: (n.pZeusFlow ? 1.10 : 1.0) * (w.norse ? 1.25 : 1.0) * (w.camelot ? 1.15 : 1.0) * (w.industrial ? 1.20 : 1.0),
    extraWildSym: n.pHephaestus ? 1 : 0,
    extraStripSym: 0,
    tributeScale: (n.pAmbrosia ? 1.35 : 1.0) * (n.pWorldTree ? 1.25 : 1.0) * (n.pHolyGrail ? 1.30 : 1.0)
      * (n.pCrystalCrown ? 1.35 : 1.0) * (n.pVictoryMedal ? 1.40 : 1.0) * (n.pTranquility ? 1.45 : 1.0) * (n.pSingularity ? 1.50 : 1.0),
    wildAdd: (n.pGladEdge ? 0.25 : 0) + (w.camelot ? 0.25 : 0) + (w.modern ? 1.0 : 0),
    stakeMult: (n.pLegionGold ? 1.15 : 1.0) * (n.pRailBaron ? 1.18 : 1.0),
    jpSeedMult: (n.pSenateJp ? 1.20 : 1.0) * (n.pDragonFire ? 1.15 : 1.0) * (n.pBrassDynamo ? 1.18 : 1.0) * (n.pFleetCommand ? 1.25 : 1.0) * (n.pLunarOrbit ? 1.30 : 1.0) * (n.pQuantumLedger ? 1.30 : 1.0),
    extraFsSpins: (n.pPaxImperia ? 1 : 0) + (w.rome ? 1 : 0) + (n.pHolyGrail ? 1 : 0) + (n.pVictoryMedal ? 1 : 0) + (w.wwii ? 1 : 0) + (n.pTranquility ? 1 : 0) + (n.pSingularity ? 1 : 0),
    extraHoldLives: (w.rome ? 1 : 0) + (w.wwii ? 1 : 0),
    modOrbBonusPct: (n.pBifrostOrb ? 4 : 0) + (n.pEnigmaBreak ? 5 : 0) + (n.pTelemetryNet ? 5 : 0) + (n.pNeuralNet ? 5 : 0),
    patronCdScale: (n.pValkyrieCd ? 0.80 : 1.0) * (n.pFleetCommand ? 0.85 : 1.0) * (n.pLunarOrbit ? 0.85 : 1.0) * (n.pQuantumLedger ? 0.85 : 1.0),
  };
}

// Special Modifier Orbs inside Hold & Spin bonuses (Collector, Doubler, Mystery JP, +1 Life)
function drawMysteryJackpotTier(hasMastery = false) {
  const r = csprngInt(100);
  if (r < 36) return 'MINI';
  if (r < 70) return 'MINOR';
  if (r < 91) return 'MAJOR';
  if (hasMastery && r >= 98) return 'SUPER';
  return 'GRAND';
}

function drawModifierOrb(allowLife = true) {
  const roll = csprngInt(100);
  if (roll < 34) return { mod: 'COLLECT', label: 'COLLECT', mult: 0, tier: null };
  if (roll < 66) return { mod: 'DOUBLE', label: '2× BOOST', mult: 0, tier: null };
  if (roll < 88 || !allowLife) return { mod: 'MYSTERY_JP', label: '? JACKPOT', mult: 0, tier: null };
  return { mod: 'LIFE', label: '+1 LIFE', mult: 0, tier: null };
}

const ERA_VOLATILITY_MODES = {
  egypt: {
    medium: {
      id: 'medium', name: 'Medium', tag: 'BALANCED SANCTUM', minPrestige: 0,
      short: 'Full 243-Ways · +15% 3/4-of-a-kind · +25% Hot-Streak scaling',
      desc: 'Balanced sandstone reels with +15% 3/4-of-a-kind consistency and +25% stronger Hot-Streak multipliers.',
    },
    high: {
      id: 'high', name: 'High', tag: 'PHARAOH’S RISK', minPrestige: 0,
      short: 'Blank Stones over J/10 · +45% 4/5-of-a-kind · +30% Vessel Pop & +2 Wilds',
      desc: 'Carves Blank Stones over low J/10 glyphs for bigger hits: +45% 4/5-of-a-kind pays, +2 extra Scarab Wilds & +30% Sanctum Vessel Pop.',
    },
    extreme: {
      id: 'extreme', name: 'Extreme', tag: 'ECLIPSE HUNT', minPrestige: 1,
      short: 'Orbs & Relics ONLY · 2× Pop · 2.2× Pays · +1 Hold Life & +1 FS!',
      desc: '<strong>BONUS SYMBOLS ONLY</strong> in Base · ~2× Bonus Odds · <strong>2.2× Bonus Pays</strong> · <strong>+1 Extra Sun Vault Life &amp; +1 Extra Free Spin!</strong>',
    },
  },
  greece: {
    medium: {
      id: 'medium', name: 'Medium', tag: 'OLYMPIAN FLOW', minPrestige: 0,
      short: 'Full 4,096 Ways · +15% 3/4-kind · +20% Zeus Cascade steps',
      desc: 'Smooth 6×4 lightning cascades with +15% 3/4-of-a-kind consistency and +20% steady Zeus Cascade steps.',
    },
    high: {
      id: 'high', name: 'High', tag: 'THUNDERSTORM SURGE', minPrestige: 0,
      short: 'Blank Stones over Ω/Laurel · +65% Zeus Cascade Steps · +45% 4–6 kind!',
      desc: 'Thins low Ω/Laurel with Blank Stones to supercharge lightning chains: <strong>+65% bigger Zeus Cascade steps</strong> &amp; +45% 4/5/6-of-a-kind pays!',
    },
    extreme: {
      id: 'extreme', name: 'Extreme', tag: 'TITAN STORM HUNT', minPrestige: 1,
      short: 'Pearls/Bolts/Wheels/Mazes ONLY · 2× Pop · 2.2× Pays · 3× Olympus FS Start!',
      desc: '<strong>BONUS SYMBOLS ONLY</strong> in Base · ~2× Bonus Odds · <strong>2.2× Bonus Pays</strong> · <strong>Olympus Free Spins start at 3× Zeus Mult!</strong>',
    },
  },
  rome: {
    medium: {
      id: 'medium', name: 'Medium', tag: 'LEGION DISCIPLINE', minPrestige: 0,
      short: 'Full 1,024 Arena Ways · +15% 3/4-kind · steady Gladiator Duels',
      desc: 'Balanced 5×4 Colosseum strips with +15% 3/4-of-a-kind consistency and reliable Gladiator Duel hits.',
    },
    high: {
      id: 'high', name: 'High', tag: 'GLADIATOR BLOODSPORT', minPrestige: 0,
      short: 'Blank Stones over Coins/Swords · +2× Duel Power & +2 Extra Duel Wilds!',
      desc: 'Carves Blank Stones over low Coins/Swords to pack the arena with champions: <strong>+2× min Gladiator Duel Mult</strong>, +2 Duel Wilds &amp; +45% 4/5-kind!',
    },
    extreme: {
      id: 'extreme', name: 'Extreme', tag: 'TRIUMPH HUNT', minPrestige: 1,
      short: 'Denarii/Arena/Race ONLY · 2× Pop · 2.2× Pays · 1 Pre-Locked 4× Sticky Wild!',
      desc: '<strong>BONUS SYMBOLS ONLY</strong> in Base · ~2× Bonus Odds · <strong>2.2× Bonus Pays</strong> · <strong>Colosseum FS starts with a Sticky 4× Duel Wild locked!</strong>',
    },
  },
  norse: {
    medium: {
      id: 'medium', name: 'Medium', tag: 'MIDGARD HARMONY', minPrestige: 0,
      short: 'Full 6×5 Clusters · +15% 5–8 clusters · steady Rune Spot charging',
      desc: 'Balanced 6×5 cluster grid with +15% on 5–8 symbol clusters and smooth Rune Multiplier Spot charging.',
    },
    high: {
      id: 'high', name: 'High', tag: 'BIFROST SHATTER', minPrestige: 0,
      short: 'Blank Stones over Runes/Axes · 1.5× Rune Spot Power · +50% 10+ Mega Clusters!',
      desc: 'Thins low Runes/Axes for explosive frost cascades: <strong>1.5× stronger Rune Multiplier Spots</strong> &amp; <strong>+50% on 10+ Mega Clusters</strong>!',
    },
    extreme: {
      id: 'extreme', name: 'Extreme', tag: 'RAGNAROK HUNT', minPrestige: 1,
      short: 'Bifrost/Ragnarok/Yggdrasil ONLY · 2× Pop · 2.2× Pays · 4 Pre-Charged 2× Runes!',
      desc: '<strong>BONUS SYMBOLS ONLY</strong> in Base · ~2× Bonus Odds · <strong>2.2× Bonus Pays</strong> · <strong>Ragnarok FS starts with 4 Pre-Charged 2× Rune Spots!</strong>',
    },
  },
  camelot: {
    medium: {
      id: 'medium', name: 'Medium', tag: 'ROUND TABLE', minPrestige: 0,
      short: 'Full 1,024 Ways · +15% 3/4-kind · steady Mystery Shield flips',
      desc: 'Balanced 5×4 Camelot reels with +15% 3/4-of-a-kind pays and frequent Knight Mystery Shield flips.',
    },
    high: {
      id: 'high', name: 'High', tag: 'EXCALIBUR CHARGE', minPrestige: 0,
      short: 'Blank Stones over Roses/Crowns · +2 Mystery Shields & +2× Excalibur Reels!',
      desc: 'Clears low Roses/Crowns for royal peaks: <strong>+2 extra Mystery Shields</strong> on strips, <strong>+2× Excalibur Expanding Reel Mult</strong> &amp; +45% 4/5-kind!',
    },
    extreme: {
      id: 'extreme', name: 'Extreme', tag: 'DRAGON SIEGE HUNT', minPrestige: 1,
      short: 'Sovereigns/Siege/Joust/Lair ONLY · 2× Pop · 2.2× Pays · 2 Pre-Locked Frames!',
      desc: '<strong>BONUS SYMBOLS ONLY</strong> in Base · ~2× Bonus Odds · <strong>2.2× Bonus Pays</strong> · <strong>Siege FS starts with 2 Sticky Golden Mystery Frames!</strong>',
    },
  },
  industrial: {
    medium: {
      id: 'medium', name: 'Medium', tag: 'CLOCKWORK RHYTHM', minPrestige: 0,
      short: 'Full 6×5 Pay-Anywhere · +18% 8–9 tumbles · steady Brass Gear hits',
      desc: 'Smooth 6×5 Pay-Anywhere engine with +18% 8–9 symbol tumble consistency and reliable Brass Gear Multipliers.',
    },
    high: {
      id: 'high', name: 'High', tag: 'OVERPRESSURE BOILER', minPrestige: 0,
      short: 'Blank Stones over Wrenches/Lamps · +6 Brass Gears & 1.45× Gear Multipliers!',
      desc: 'Thins low Wrenches/Lamps to crank steam pressure: <strong>+1 extra Brass Gear on every reel</strong>, <strong>1.45× Brass Gear Mults</strong> &amp; +45% on 10–12+ tumbles!',
    },
    extreme: {
      id: 'extreme', name: 'Extreme', tag: 'GRAND FOUNDRY HUNT', minPrestige: 1,
      short: 'Bullion/Boiler/Rail/Vault ONLY · 2× Pop · 2.2× Pays · 5× Factory FS Start!',
      desc: '<strong>BONUS SYMBOLS ONLY</strong> in Base · ~2× Bonus Odds · <strong>2.2× Bonus Pays</strong> · <strong>Steamworks FS starts at 5× Total Factory Mult!</strong>',
    },
  },
  wwii: {
    medium: {
      id: 'medium', name: 'Medium', tag: 'COMBINED ARMS', minPrestige: 0,
      short: 'Full 1,024 Tactical Ways · +15% 3/4-kind · steady Radar Lock-On sweeps',
      desc: 'Balanced 5×4 Operation Victory strips with +15% 3/4-of-a-kind pays and steady Radar Lock-On sweeps.',
    },
    high: {
      id: 'high', name: 'High', tag: 'BLITZKRIEG STRIKE', minPrestige: 0,
      short: 'Blank Stones over Tags/Radios · 65% Radar Lock-On & 2× Paratrooper Drops!',
      desc: 'Clears low Dog Tags/Radios for tactical shockwaves: <strong>65% Radar Lock-On sweep rate</strong>, <strong>2× Paratrooper Wild Drops</strong> &amp; +45% 4/5-kind!',
    },
    extreme: {
      id: 'extreme', name: 'Extreme', tag: 'OVERLORD HUNT', minPrestige: 1,
      short: 'Bonds/Airborne/Convoy/Enigma ONLY · 2× Pop · 2.2× Pays · 3 Pre-Locked 4× Radars!',
      desc: '<strong>BONUS SYMBOLS ONLY</strong> in Base · ~2× Bonus Odds · <strong>2.2× Bonus Pays</strong> · <strong>Airborne FS starts with 3 Pre-Locked 4× Radar Crosshairs!</strong>',
    },
  },
  apollo: {
    medium: {
      id: 'medium', name: 'Medium', tag: 'SMOOTH ORBIT', minPrestige: 0,
      short: 'Full 5×4 Split-Ways · +15% 3/4-kind · steady Satellite Laser sweeps',
      desc: 'Balanced Mission Control 5×4 reels with +15% 3/4-of-a-kind consistency, Orbital Split-Boosters & steady Satellite Laser wilds.',
    },
    high: {
      id: 'high', name: 'High', tag: 'OVERTHRUST', minPrestige: 0,
      short: 'Space Debris over Patches/Helmets · +2 Extra Split-Boosters & 2× Satellite Lasers!',
      desc: 'Thins low Patches/Helmets for orbital surge hits: <strong>+2 extra Split-Boosters on strips</strong>, <strong>2× Satellite Laser sweep rate (56%)</strong> &amp; +45% 4/5-kind!',
    },
    extreme: {
      id: 'extreme', name: 'Extreme', tag: 'DEEP SPACE HUNT', minPrestige: 1,
      short: 'Lunar Pods & Mission Scatters ONLY · 2 Pre-Locked 3× Split Reels & 3× FS Mult!',
      desc: '<strong>BONUS SYMBOLS ONLY</strong> in Base · ~2× Bonus Odds · <strong>Apollo Orbital FS starts with 2 Pre-Locked 3× Split Reels &amp; 3× Mission Mult!</strong>',
    },
  },
  modern: {
    medium: {
      id: 'medium', name: 'Medium', tag: 'STANDARD STACK', minPrestige: 0,
      short: '5 Lines + Mixed Pays · 2×–5× Stepper Wilds & Auto-Nudge',
      desc: 'Balanced Silicon Valley 3×3 stepper reels with 5 classic paylines, Any-High / Any-Low mixed tech pays &amp; steady Auto-Nudges.',
    },
    high: {
      id: 'high', name: 'High', tag: 'OVERCLOCKED WILDS', minPrestige: 0,
      short: 'Extra 2×/3×/5× Stepper Wilds · High Auto-Nudge rate (42%) & low blanks!',
      desc: 'Thins low Fiber/Dish stops for explosive classic 3-reel hits: <strong>extra Stepper Wilds</strong>, <strong>42% Auto-Nudge rate</strong> &amp; higher Wild multiplier rolls!',
    },
    extreme: {
      id: 'extreme', name: 'Extreme', tag: 'BONUS-ONLY 3×3', minPrestige: 1,
      short: 'Data Orbs & Tech Scatters ONLY on Base Reels · Data Vault, Overclock FS, Elevator & IPO!',
      desc: '<strong>BONUS SYMBOLS ONLY</strong> on the 3×3 stepper reels — scan for <strong>3+ Data Orbs</strong>, <strong>Overclock FS</strong>, <strong>Penthouse Elevator</strong> &amp; <strong>Global IPO Bell</strong>!',
    },
  },
};
const VOLATILITY_MODES = ERA_VOLATILITY_MODES.egypt;
function getEraVolatilityModes(eraId = 'egypt') {
  return ERA_VOLATILITY_MODES[eraId] || ERA_VOLATILITY_MODES.egypt;
}

const BASE_COST = 25;
const BASE_STAKE = 10;
const WILD_STEPS = [1.0, 1.5, 2.0, 2.5, 3.0];
const MOTOR_STEPS = [1.0, 1.12, 1.24, 1.35, 1.45];
const AUTO_INTERVALS_MS = [null, 2600, 2000, 1550, 1150, 850];

const PAYTABLE = {
  SUN: { 2: 5,  3: 25, 4: 80,  5: 275 },
  ANU: { 3: 20, 4: 60, 5: 160 },
  PHX: { 3: 15, 4: 45, 5: 125 },
  ANK: { 3: 12, 4: 35, 5: 100 },
  A:   { 3: 5,  4: 18, 5: 50  },
  K:   { 3: 4,  4: 15, 5: 40  },
  Q:   { 3: 4,  4: 12, 5: 35  },
  J:   { 3: 3,  4: 10, 5: 30  },
  T:   { 3: 3,  4: 8,  5: 25  },
};

const SCATTER_PAY_BET = { 3: 2, 4: 10, 5: 50 };
const SCATTER_FS_INIT = { 3: 8, 4: 12, 5: 16 };
const SCATTER_FS_RETRIG = { 3: 4, 4: 8, 5: 12 };
const POP_INIT_FS = 8;
const MID_POP_EXTRA_SPINS = 3;

const JACKPOTS = {
  MINI:  { seed: 15,   contrib: 0.0030 },
  MINOR: { seed: 50,   contrib: 0.0040 },
  MAJOR: { seed: 250,  contrib: 0.0050 },
  GRAND: { seed: 2500, contrib: 0.0080 },
  SUPER: { seed: 7500, contrib: 0.0100, masteryOnly: true },
};

const ORB_TABLE = [
  { label: '0.5×',  mult: 0.5,   weight: 210, tier: null },
  { label: '1×',    mult: 1.0,   weight: 275, tier: null },
  { label: '1.5×',  mult: 1.5,   weight: 155, tier: null },
  { label: '2×',    mult: 2.0,   weight: 145, tier: null },
  { label: '3×',    mult: 3.0,   weight: 85,  tier: null },
  { label: '5×',    mult: 5.0,   weight: 58,  tier: null },
  { label: '8×',    mult: 8.0,   weight: 24,  tier: null },
  { label: '10×',   mult: 10.0,  weight: 15,  tier: null },
  { label: '20×',   mult: 20.0,  weight: 6,   tier: null },
  { label: 'MINI',  mult: 15.0,  weight: 22,  tier: 'MINI' },
  { label: 'MINOR', mult: 50.0,  weight: 4,   tier: 'MINOR' },
  { label: 'MAJOR', mult: 250.0, weight: 1,   tier: 'MAJOR' },
];
const ORB_LUT = [];
for (const e of ORB_TABLE) for (let i = 0; i < e.weight; i++) ORB_LUT.push(e);

const ORIG_BASE_STRIPS = [
  ['SC_B','A','Q','Q','PHX','T','T','J','A','ORB','ORB','ORB','PHX','J','J','Q','A','A','SUN','A','ANK','K','K','PHX','SUN','K','Q','J','ANK','A','T','K','T','PHX','T','T','K','T','SC_G','Q','A','ORB','ORB','J','T','PHX','SUN','A','ANU','J','A','Q','Q','ANU','ANU','ANU','ANK','SUN','J','K','K','J','ANU','J','K','ANK','Q','T','Q','Q','T','K','ANK','ANK','J','PHX'],
  ['SC_G','A','T','ANU','K','K','J','ANK','Q','T','PHX','ORB','ORB','ORB','Q','Q','T','W','A','J','A','J','K','Q','T','PHX','T','T','Q','K','ANU','J','Q','A','J','T','ORB','ORB','SC_R','K','PHX','A','ANK','ANU','T','J','A','Q','T','J','ANK','SUN','A','K','PHX','K','Q','K','ANU','J','T','SUN','W','ANK','ANK','PHX','J','K','Q','T','J','J','Q','A','T','SUN'],
  ['SC_B','J','PHX','J','Q','A','ANU','T','T','J','PHX','ORB','ORB','ORB','K','SUN','T','K','Q','J','ANK','K','K','T','A','SC_G','PHX','A','Q','T','J','K','A','Q','Q','A','ORB','ORB','J','W','K','ANK','ANK','Q','ANK','ANU','Q','ANU','T','J','Q','SC_R','T','ANU','K','PHX','Q','T','K','J','J','J','T','J','PHX','SUN','W','A','A','T','Q','T','A','ANK','K','SUN'],
  ['SC_R','T','T','J','PHX','ANU','J','J','Q','PHX','J','ORB','ORB','ORB','T','Q','A','W','K','T','Q','SUN','A','T','J','Q','K','K','K','ANU','Q','ANU','Q','ANK','SUN','ORB','ORB','T','SC_B','J','PHX','K','PHX','J','Q','J','T','T','K','ANK','ANK','A','A','T','ANU','W','PHX','Q','SUN','ANK','K','T','T','T','A','Q','A','K','A','Q','J','J','A','K','ANK','J'],
  ['SC_B','ANK','A','ANU','T','Q','A','ANU','ORB','ORB','ORB','T','J','K','Q','Q','K','ANK','J','Q','T','J','Q','ANK','ANU','SC_G','K','Q','T','ANU','T','A','SUN','A','PHX','J','A','T','T','K','PHX','PHX','ANK','Q','A','J','J','ORB','ORB','Q','ANU','SC_R','Q','Q','K','T','A','ANK','T','PHX','J','SUN','SUN','J','K','T','J','K','SUN','T','J','PHX','ANK','K','K','A']
];

const ORIG_FS_STRIPS = [
  ['SC_B','K','T','K','ANK','A','ORB','ORB','ORB','T','A','K','J','SUN','Q','A','T','A','A','ANK','ANU','J','A','T','PHX','Q','ANU','Q','ANK','K','A','K','ANK','A','PHX','Q','Q','SC_G','T','Q','K','PHX','J','SUN','J','J','A','ORB','J','A','Q','SUN','SUN','J','ANU','Q','ANK','T','ANU','K','J','PHX','PHX','K','K','J','K','K','PHX','J','ANU','Q','ANK','Q'],
  ['SC_R','J','ORB','ORB','ORB','T','A','Q','ANK','A','ANU','Q','A','Q','A','T','SUN','Q','K','K','A','ANK','T','PHX','A','J','Q','A','PHX','PHX','SUN','PHX','J','A','J','K','J','J','ORB','A','ANU','Q','Q','J','ANK','Q','K','K','T','T','K','K','ANK','J','ANU','Q','K','A','J','J','K','J','T','ANU','SUN','PHX','Q','J','Q','Q','ANK','W','K','K'],
  ['SC_B','ORB','ORB','ORB','SUN','ANU','PHX','A','Q','J','ANK','T','K','Q','ANK','A','K','T','J','ANU','T','ANU','ANK','PHX','K','K','A','Q','Q','A','A','PHX','K','A','A','Q','ORB','SC_R','Q','PHX','Q','J','T','SUN','J','W','A','Q','Q','Q','J','J','J','K','J','K','PHX','A','T','A','K','J','Q','K','ANU','J','SUN','T','K','J','J','ANK','ANK','K'],
  ['SC_G','J','ORB','ORB','ORB','J','A','J','A','J','SUN','Q','PHX','Q','J','A','K','J','Q','ANU','ANK','T','Q','SUN','A','K','J','K','J','T','ANU','K','K','Q','A','Q','ANK','SC_R','J','W','Q','PHX','K','ANU','J','ORB','ANK','Q','J','K','A','Q','Q','A','A','K','T','T','T','A','PHX','J','T','ANK','PHX','Q','SUN','ANU','K','ANK','PHX','A','K','K'],
  ['SC_B','ANU','K','ANU','K','Q','J','PHX','ANK','Q','Q','ORB','ORB','ORB','J','K','J','SUN','K','J','T','K','J','J','Q','A','ANU','ANK','K','K','ANK','ANU','Q','A','T','ORB','Q','SC_G','SUN','K','PHX','T','K','A','SUN','A','K','PHX','A','Q','J','ANK','A','ANK','PHX','T','J','PHX','J','T','J','K','ANU','SUN','A','A','Q','T','Q','ANK','A','PHX','Q','A']
];

// Gentle Sanctum multipliers (1.6x / 2.8x / 5x / 10x), re-unlocked each Prestige at -40% discount!
const SANCTUMS = [
  { id: 0, name: 'I. Sandstone Sanctum',         mult: 1.0,  cost: 0,          desc: 'The outer temple of Solis.' },
  { id: 1, name: 'II. Lapis Catacombs',          mult: 1.6,  cost: 2800,       desc: '1.6× ALL slot payouts & jackpots this run.' },
  { id: 2, name: 'III. Emerald Ziggurat',        mult: 2.8,  cost: 160000,     desc: '2.8× ALL slot payouts & jackpots this run.' },
  { id: 3, name: 'IV. Obsidian Sun Vault',       mult: 5.0,  cost: 6500000,    desc: '5.0× ALL slot payouts & jackpots this run.' },
  { id: 4, name: 'V. Celestial Temple of Solis', mult: 10.0, cost: 240000000,  desc: '10× ALL slot payouts & jackpots this run.' },
];

const PRESTIGE_LADDER = [
  { tier: 1, roman: 'I',   title: 'Sun Vault, Jackpots & Extreme Vol', short: 'Sun Orbs, Flying-Orb Hold & Respin, 4-Tier Jackpots & Extreme Volatility', desc: 'Unveils Golden Sun Orbs, 4-Tier Progressive Jackpots, Flying-Orb Sun Vault Hold & Respin, AND Extreme Bonus-Only Volatility!' },
  { tier: 2, roman: 'II',  title: 'Sapphire Vessel & Pick-a-Relic FS', short: 'Sapphire Relics, Random Pop / 3-Symbol Free Spins & Pick-a-Relic', desc: 'Unveils the Sapphire Vessel! Land 3+ Relics or hit a Random CSPRNG Vessel Pop to crack a Stone Seal in Pick-a-Relic before 2.5×+ Global Free Spins!' },
  { tier: 3, roman: 'III', title: 'Emerald Vessel (Relic Surge)',     short: 'Emerald Relics, Extra Free Spins & Double Sanctum Combos', desc: 'Unveils the Emerald Vessel! Grants +4 Extra Free Spins and transforms low 10s into Emerald Ankhs — unlocking explosive Double Sanctum combos!' },
  { tier: 4, roman: 'IV',  title: 'Ruby Vessel & Triple Sanctum',     short: 'Ruby Relics, Guaranteed Wild Storm & Full 3-Vessel Slot', desc: 'Completes the Sanctum of Solis! Unveils the Ruby Vessel guaranteeing Solar Wild Strikes on Reels 2–4 every Free Spin — unlocking the TRIPLE SANCTUM SUPER BONUS!' },
  { tier: 5, roman: 'V',   title: 'Mastery I: Golden Wilds & Super JP', short: '4th-Tier Golden Wilds (2× Wild Mult), SOLIS SUPER Jackpot & Solar Relics', desc: 'Ascend into endless Mastery Tiers! Unveils radiant 4th-tier Golden Scarab Wilds, the Prestige-only SOLIS SUPER Jackpot, collectible Solar Relics, and escalating Temple Trials!' },
];

function getPrestigeThreshold(asc) {
  if (asc === 0) return 450;
  if (asc === 1) return 18000;
  if (asc === 2) return 45000000;
  if (asc === 3) return 30000000000;
  return Math.round(1500000000000 * Math.pow(5.5, asc - 4));
}

function getPrestigeMilestone(asc, runFeats) {
  const f = runFeats || {};
  if (asc === 0) return { label: 'Reach a 3-Spin Hot Streak 2× this run', cur: f.hotStreaks3 || 0, req: 2 };
  if (asc === 1) return { label: 'Complete 2 Sun Vaults this run', cur: f.vaults || 0, req: 2 };
  if (asc === 2) return { label: 'Trigger 3 Sapphire Free Spins this run', cur: f.sapphireFs || 0, req: 3 };
  if (asc === 3) return { label: 'Trigger 1 Double Sanctum Bonus this run', cur: f.doubleSanctums || 0, req: 1 };
  if (asc === 4) return { label: 'Trigger 1 Triple Sanctum Bonus this run', cur: f.tripleSanctums || 0, req: 1 };
  const reqBonuses = 2 + Math.min(3, asc - 4);
  return { label: `Mastery Trial: Complete ${reqBonuses} Sun Vaults or Free Spins this run`, cur: (f.vaults || 0) + (f.sapphireFs || 0), req: reqBonuses };
}

const SOLAR_RELIC_DEFS = [
  { id: 'rSunDial',  name: 'Astral Sundial',      cost: 12, desc: 'Permanent +25% Base Stake & +20% Bonus Payout Multiplier.' },
  { id: 'rGilded',   name: 'Golden Scarab Crown', cost: 18, desc: 'Upgrades 1 Scarab Wild on Reels 2–4 into a 4th-tier Golden Wild (2× extra Wild mult!).' },
  { id: 'rSuperKey', name: 'Super Vault Signet',  cost: 24, desc: '+50% SOLIS SUPER & GRAND Jackpot seeds and +1.2% Vault Orb lock rate.' },
  { id: 'rTrinity',  name: 'Tri-Relic Prism',     cost: 30, desc: '+25% higher Pick-a-Relic bonuses & +15% Random Vessel Pop odds.' },
];

const UPGRADE_DEFS = [
  {
    id: 'lever', minPrestige: 0, cat: 'BASE', name: 'Sun-Forged Stake Lever', max: 45,
    baseCost: 35, growth: 2.25,
    effectText: (lvl) => `Stake ${Math.pow(1.26, lvl).toFixed(2)}× → ${Math.pow(1.26, lvl + 1).toFixed(2)}× (0-cost spins)`,
  },
  {
    id: 'relicPolish', minPrestige: 0, cat: 'MATH', name: 'Relic Paytable Polish', max: 40,
    baseCost: 60, growth: 2.40,
    effectText: (lvl) => `Ways pays ${Math.pow(1.15, lvl).toFixed(2)}× → ${Math.pow(1.15, lvl + 1).toFixed(2)}×`,
  },
  {
    id: 'autoSpin', minPrestige: 0, cat: 'BASE', name: 'Auto-Play Automaton', max: 5,
    baseCost: 65, growth: 2.95,
    effectText: (lvl) => {
      const cur = lvl === 0 ? 'Manual' : `${(1000 / AUTO_INTERVALS_MS[lvl]).toFixed(2)}/s`;
      const nxt = lvl >= 5 ? `${(1000 / AUTO_INTERVALS_MS[5]).toFixed(2)}/s MAX` : `${(1000 / AUTO_INTERVALS_MS[lvl + 1]).toFixed(2)}/s`;
      return `${cur} → ${nxt} natural slot cadence`;
    },
  },
  {
    id: 'hotStreak', minPrestige: 0, cat: 'BASE', name: 'Blazing Hot-Streak', max: 8,
    baseCost: 95, growth: 2.65,
    effectText: (lvl) => `5-Win Streak ${(1.65 + lvl * 0.16).toFixed(2)}× → ${(1.65 + (lvl + 1) * 0.16).toFixed(2)}×`,
  },
  {
    id: 'reelMotor', minPrestige: 0, cat: 'BASE', name: 'Precision Reel Motor', max: 4,
    baseCost: 115, growth: 3.10,
    effectText: (lvl) => `Reel pace ${MOTOR_STEPS[lvl].toFixed(2)}× → ${MOTOR_STEPS[Math.min(4, lvl + 1)].toFixed(2)}×`,
  },
  {
    id: 'wildMult', minPrestige: 0, cat: 'MATH', name: 'Scarab Wild Awakening', max: 4,
    baseCost: 280, growth: 6.20,
    effectText: (lvl) => `Wild Multiplier ${WILD_STEPS[lvl]}× → ${WILD_STEPS[Math.min(4, lvl + 1)]}× on Reels 2–4`,
  },
  {
    id: 'addWilds', minPrestige: 0, cat: 'MATH', name: 'Scarab Nest (+Craft Wild)', max: 6,
    baseCost: 360, growth: 3.90,
    effectText: (lvl) => `+${lvl} → +${lvl + 1} crafted Wilds (choose reel in Craft tab!)`,
  },
  {
    id: 'purgeLow', minPrestige: 0, cat: 'MATH', name: 'Purge Low Glyphs (10 → Solis)', max: 8,
    baseCost: 480, growth: 3.60,
    effectText: (lvl) => `${lvl * 3} → ${(lvl + 1) * 3} low 10s upgraded on Base strips`,
  },
  {
    id: 'addOrbs', minPrestige: 1, cat: 'MATH', name: 'Solar Forge (+Craft Sun Orb)', max: 6,
    baseCost: 1400, growth: 4.50,
    effectText: (lvl) => `+${lvl} → +${lvl + 1} crafted Sun Orbs (choose reel in Craft tab!)`,
  },
  {
    id: 'vaultMastery', minPrestige: 1, cat: 'BONUS', name: 'Sun Vault Mastery', max: 6,
    baseCost: 2200, growth: 4.30,
    effectText: (lvl) => `${(5.2 + lvl * 0.6).toFixed(1)}% lock · ${(1 + lvl * 0.45).toFixed(2)}× Orb value · ${lvl >= 4 ? 4 : 3} lives`,
  },
  {
    id: 'jackpotCrown', minPrestige: 1, cat: 'BONUS', name: 'Pharaoh Jackpot Crown', max: 10,
    baseCost: 1800, growth: 3.60,
    effectText: (lvl) => `${Math.pow(1.22, lvl).toFixed(2)}× → ${Math.pow(1.22, lvl + 1).toFixed(2)}× All Orbs & Jackpots`,
  },
  {
    id: 'addRelics', minPrestige: 2, cat: 'MATH', name: 'Relic Shrine (+Craft Relic)', max: 6,
    baseCost: 6500, growth: 4.90,
    effectText: (lvl) => `+${lvl} → +${lvl + 1} crafted Bonus Relics (choose reel in Craft tab!)`,
  },
  {
    id: 'vesselPop', minPrestige: 2, cat: 'BONUS', name: 'Vessel Resonance', max: 8,
    baseCost: 5800, growth: 4.20,
    effectText: (lvl) => `Random CSPRNG pop ${(1.4 + lvl * 0.65).toFixed(2)}% → ${(1.4 + (lvl + 1) * 0.65).toFixed(2)}% per Relic`,
  },
  {
    id: 'vesselPower', minPrestige: 2, cat: 'BONUS', name: 'Sanctum Vessel Empowerment', max: 6,
    baseCost: 9500, growth: 4.60,
    effectText: (lvl) => `Sapphire ${(2.5 + lvl * 0.75).toFixed(2)}× · FS Ways ${(1 + lvl * 0.35).toFixed(2)}× · Em +${4 + lvl}sp · Ru ${1 + Math.floor((lvl + 1) / 3)}W`,
  },
];

const ASTRAL_PERKS = [
  { id: 'aSpark',  name: 'Eternal Spark',     max: 4, baseCost: 2, growth: 2.3, desc: 'Start every Prestige with +1 free Auto-Play & +1 Reel Motor rank.' },
  { id: 'aWild',   name: 'Gilded Scarabs',    max: 4, baseCost: 3, growth: 2.5, desc: 'Permanently grants +1 Wild (and +1 Orb/Relic once unlocked) on strips.' },
  { id: 'aStreak', name: 'Solar Momentum',    max: 5, baseCost: 3, growth: 2.4, desc: 'Permanently boosts ALL slot payouts & Hot Streaks by +15% per rank.' },
  { id: 'aCrown',  name: 'Astral Jackpots',   max: 5, baseCost: 4, growth: 2.6, desc: 'Permanently boosts all Sun Orb & Jackpot payouts by 1.35× per rank.' },
  { id: 'aTriple', name: 'Trinity Resonance', max: 5, baseCost: 5, growth: 2.6, desc: '+14% CSPRNG chance per rank to chain-pop another unlocked Vessel!' },
  { id: 'aMastery', name: 'Ascendant Mastery Sigil', max: 50, baseCost: 12, growth: 1.45, minMastery: true, desc: 'Mastery Perk: Permanently multiplies ALL slot payouts & jackpots by 1.35× per rank.' },
];

const TROPHY_DEFS = [
  { id: 'tSpin1',      name: 'First Pull',       desc: 'Spin the Sanctum reels once.',                    check: (s) => s.stats.spins >= 1 },
  { id: 'tSpin50',     name: 'Casino Rhythm',    desc: 'Complete 50 spins.',                              check: (s) => s.stats.spins >= 50 },
  { id: 'tSpin250',    name: 'Temple Regular',   desc: 'Complete 250 spins.',                             check: (s) => s.stats.spins >= 250 },
  { id: 'tSpin1k',     name: 'Master Spinner',   desc: 'Complete 1,000 spins.',                           check: (s) => s.stats.spins >= 1000 },
  { id: 'tStreak3',    name: 'Heating Up',       desc: 'Reach a 3-Spin Hot Streak.',                      check: (s) => s.stats.bestStreak >= 3 },
  { id: 'tStreak6',    name: 'Blazing Reels',    desc: 'Reach a 6-Spin Hot Streak.',                      check: (s) => s.stats.bestStreak >= 6 },
  { id: 'tVolHigh',    name: 'High Stakes',      desc: 'Spin the reels in High Volatility mode.',         check: (s) => (s.stats.highVolSpins || 0) >= 1 },
  { id: 'tVolExtreme', name: 'All or Nothing',   desc: 'Trigger a bonus in Extreme Volatility mode.',     check: (s) => (s.stats.extremeBonuses || 0) >= 1 },
  { id: 'tBounty3',    name: 'Bounty Hunter',    desc: 'Complete 3 Temple Bounties.',                     check: (s) => (s.stats.bounties || 0) >= 3 },
  { id: 'tBig1',       name: 'Big Winner',       desc: 'Land a Big Win (5%+ of Prestige Goal).',          check: (s) => s.stats.bigWins >= 1 },
  { id: 'tMega1',      name: 'Mega Fortune',     desc: 'Land a Mega Win (15%+ of Prestige Goal).',        check: (s) => s.stats.megaWins >= 1 },
  { id: 'tWild2',      name: 'Awakened Scarab',  desc: 'Upgrade Wild Multiplier to 2×.',                  check: (s) => (s.upg.wildMult || 0) >= 2 },
  { id: 'tScarab1',    name: 'Golden Catch',     desc: 'Catch a drifting Golden Scarab.',                 check: (s) => s.stats.scarabs >= 1 },
  { id: 'tScarab10',   name: 'Scarab Hunter',    desc: 'Catch 10 drifting Golden Scarabs.',               check: (s) => s.stats.scarabs >= 10 },
  { id: 'tAsc1',       name: 'Prestige I',       desc: 'Ascend to unlock Sun Vault & Extreme Vol.',       check: (s) => s.ascensions >= 1 },
  { id: 'tVault1',     name: 'Sun Vault Raider', desc: 'Complete your first Sun Vault bonus.',            check: (s) => s.stats.vaults >= 1 },
  { id: 'tGrand1',     name: 'Pharaoh’s Crown',  desc: 'Fill 15/15 Orbs for the GRAND JACKPOT!',          check: (s) => s.stats.grands >= 1 },
  { id: 'tAsc2',       name: 'Prestige II',      desc: 'Ascend to unlock Sapphire Free Spins.',           check: (s) => s.ascensions >= 2 },
  { id: 'tPop1',       name: 'Vessel Breaker',   desc: 'Trigger your first Free Spins bonus.',            check: (s) => s.stats.vesselPops >= 1 },
  { id: 'tAsc3',       name: 'Prestige III',     desc: 'Ascend to unlock Emerald Relic Surge.',           check: (s) => s.ascensions >= 3 },
  { id: 'tAsc4',       name: 'Prestige IV',      desc: 'Ascend to unlock Ruby & Triple Sanctum!',         check: (s) => s.ascensions >= 4 },
  { id: 'tAsc5',       name: 'Mastery Awakened', desc: 'Reach Prestige V+ Mastery Tiers!',                check: (s) => s.ascensions >= 5 },
  { id: 'tTriple1',    name: 'Trinity of Solis', desc: 'Trigger a TRIPLE SANCTUM SUPER BONUS!',           check: (s) => s.stats.triplePops >= 1 },
  { id: 'tSanc2',      name: 'Catacomb Key',     desc: 'Unlock II. Lapis Catacombs.',                     check: (s) => (s.highestSanctumEver || s.sanctumUnlocked || 0) >= 1 },
  { id: 'tCred1m',     name: 'Temple Treasury',  desc: 'Earn 1M lifetime credits.',                       check: (s) => s.lifetimeCredits >= 1e6 },
  { id: 'tCred1b',     name: 'Sun Sovereign',    desc: 'Earn 1B lifetime credits.',                       check: (s) => s.lifetimeCredits >= 1e9 },
  { id: 'tVipBreak1',  name: 'Bank Breaker',     desc: 'Break the Bank in Grand VIP Blackjack.',          check: (s, rs) => (rs?.blackjack?.bankBreaks || 0) >= 1 },
  { id: 'tVipPerk1',   name: 'High-Roller Privilege', desc: 'Unlock any VIP Crown Perk in Blackjack.',    check: (s, rs) => Object.values(rs?.blackjack?.perks || {}).some((v) => v > 0) },
  { id: 'tVipResort1', name: 'Solis Resort Mogul', desc: 'Build 5 total VIP Resort Wing levels.',         check: (s, rs) => Object.values(rs?.blackjack?.resort || {}).reduce((a, b) => a + b, 0) >= 5 },
  { id: 'tMasteryTrial1', name: 'Mastery Challenger', desc: 'Complete any Era Mastery Challenge (Prestige V+).', check: (s, rs) => Object.values(s?.completedChallenges || {}).some((v) => v > 0) || Object.values(rs?.eras || {}).some((e) => Object.values(e?.completedChallenges || {}).some((v) => v > 0)) },
  { id: 'tVpHand1',       name: 'Video Poker Debut',  desc: 'Complete your first Grand VIP Video Poker hand.',   check: (s, rs) => (rs?.videopoker?.stats?.hands || 0) >= 1 },
  { id: 'tVpQuad1',       name: 'Four of a Kind',     desc: 'Hit Four of a Kind (or better) in Video Poker.',    check: (s, rs) => (rs?.videopoker?.stats?.quads || 0) >= 1 },
  { id: 'tVpRoyal1',      name: 'Royal Flush Legend', desc: 'Hit a Royal Flush in Grand VIP Video Poker!',       check: (s, rs) => (rs?.videopoker?.stats?.royals || 0) >= 1 },
  { id: 'tRlSpin1',       name: 'Wheel Watcher',      desc: 'Spin Grand VIP Lightning Roulette once.',           check: (s, rs) => (rs?.roulette?.stats?.spins || 0) >= 1 },
  { id: 'tRlLight1',      name: 'Struck by Lightning', desc: 'Hit a Quantum Lightning number in Roulette.',      check: (s, rs) => (rs?.roulette?.stats?.lightningHits || 0) >= 1 },
  { id: 'tRlMulti1',      name: 'Carousel High-Roller', desc: 'Unlock 2-Wheel or 4-Wheel Roulette.',             check: (s, rs) => Boolean(rs?.roulette?.unlockedWheelCounts?.[2] || rs?.roulette?.unlockedWheelCounts?.[4]) },
  { id: 'tBonusBuy1',     name: 'High-Roller Buy-In', desc: 'Purchase any Slot Bonus Buy.',                      check: (s, rs) => (rs?.bonusBuysTotal || 0) >= 1 },
  { id: 'tMission3',      name: 'Solis VIP Concierge', desc: 'Complete 3 Cross-Wing VIP Missions.',              check: (s, rs) => (rs?.resortHub?.missionsCompleted || 0) >= 3 },
  { id: 'tMegabucks1',    name: 'Megabucks Winner',   desc: 'Spin the High-Roller Prize Wheel or hit Megabucks.', check: (s, rs) => (rs?.resortHub?.wheelSpins || 0) >= 1 || (rs?.resortHub?.megabucksWins || 0) >= 1 },
  { id: 'tBcHand1',       name: 'Punto Banco Debut',  desc: 'Complete your first VIP Baccarat hand.',            check: (s, rs) => (rs?.baccarat?.stats?.hands || 0) >= 1 },
  { id: 'tBcSide1',       name: 'Dragon & Lightning', desc: 'Hit a Dragon 7, Panda 8, or Lightning win in Baccarat.', check: (s, rs) => ((rs?.baccarat?.stats?.dragon7s || 0) + (rs?.baccarat?.stats?.panda8s || 0) + (rs?.baccarat?.stats?.lightningHits || 0)) >= 1 },
  { id: 'tCrRoll1',       name: 'Shooter Coming Out', desc: 'Roll the dice in Grand VIP Craps.',                 check: (s, rs) => (rs?.craps?.stats?.rolls || 0) >= 1 },
  { id: 'tCrPoint1',      name: 'Hot Shooter',        desc: 'Make a Point or hit a Hardway in VIP Craps.',       check: (s, rs) => ((rs?.craps?.stats?.pointsMade || 0) + (rs?.craps?.stats?.hardways || 0)) >= 1 },
  { id: 'tClubSilver',    name: 'Silver Select VIP',  desc: 'Reach Silver Select (500 pts) in the Players Club.', check: (s, rs) => (rs?.resortHub?.clubPoints || 0) >= 500 },
  { id: 'tClubNoir',      name: 'Obsidian Noir Legend', desc: 'Reach Obsidian Noir (35K pts) in the Players Club.', check: (s, rs) => (rs?.resortHub?.clubPoints || 0) >= 35000 },
];

const MASTERY_CHALLENGES = [
  { id: 'none', name: 'Standard Mastery', short: '1.0× Mastery Chips', desc: 'Standard Mastery pacing with no extra handicaps.', threshMult: 1.0, extraFeatReq: 0, popMult: 1.0, speedMult: 1.0, streakMult: 1.0, basePayMult: 1.0, bonusPayMult: 1.0, forceExtreme: false, chipMult: 1.0, crownBonus: 0 },
  { id: 'bonusHunter', name: 'Bonus-Only Trial', short: '2.5× VIP Chips + 1 Crown', desc: 'Locks Extreme Volatility (bonus symbols only) & 1.5× Credit Goal; grants +50% Bonus Pop odds.', threshMult: 1.5, extraFeatReq: 0, popMult: 1.5, speedMult: 1.0, streakMult: 1.0, basePayMult: 1.0, bonusPayMult: 1.0, forceExtreme: true, chipMult: 2.5, crownBonus: 1 },
  { id: 'cursedStrips', name: 'Cursed Strips Gauntlet', short: '3.0× VIP Chips + 1 Crown', desc: '0.55× Base Ways Pays & +2 Milestone Goal; boosts Hold & Free Spins payouts 1.45×.', threshMult: 1.25, extraFeatReq: 2, popMult: 1.0, speedMult: 1.0, streakMult: 1.0, basePayMult: 0.55, bonusPayMult: 1.45, forceExtreme: false, chipMult: 3.0, crownBonus: 1 },
  { id: 'turboQuota', name: 'Turbo Overdrive Trial', short: '2.25× VIP Chips + 1 Crown', desc: '2.2× Credit Goal with 1.5× Reel Pace & +25% Hot Streak power.', threshMult: 2.2, extraFeatReq: 0, popMult: 1.0, speedMult: 1.5, streakMult: 1.25, basePayMult: 1.0, bonusPayMult: 1.0, forceExtreme: false, chipMult: 2.25, crownBonus: 1 },
];

function getMasteryChallenge(id) {
  return MASTERY_CHALLENGES.find((c) => c.id === id) || MASTERY_CHALLENGES[0];
}

const BOUNTY_POOL = [
  { id: 'bSpins12',   minP: 0, type: 'spins',       goal: 12, text: 'Complete 12 spins on the Sanctum reels',  multEv: 5 },
  { id: 'bStreak3',   minP: 0, type: 'streakHit',   goal: 1,  text: 'Hit a 3-Spin Hot Streak',                 multEv: 7 },
  { id: 'bMask3',     minP: 0, type: 'sunWays',     goal: 3,  text: 'Land 3 Mask of Solis ways wins',          multEv: 6 },
  { id: 'bBigWin1',   minP: 0, type: 'bigWins',     goal: 1,  text: 'Land a Big Win (5%+ of Prestige Goal)',   multEv: 7 },
  { id: 'bScarab1',   minP: 0, type: 'scarabs',     goal: 1,  text: 'Catch a drifting Golden Scarab',          multEv: 6 },
  { id: 'bVault1',    minP: 1, type: 'vaults',      goal: 1,  text: 'Trigger a Sun Vault Hold & Respin',       multEv: 7 },
  { id: 'bOrbs18',    minP: 1, type: 'orbsLanded',  goal: 18, text: 'Land 18 Golden Sun Orbs on the reels',    multEv: 6 },
  { id: 'bFreeSpin1', minP: 2, type: 'freeSpins',   goal: 1,  text: 'Trigger a Free Spins bonus (Pop or 3×)',  multEv: 7 },
  { id: 'bRelics8',   minP: 2, type: 'relicsLanded',goal: 8,  text: 'Land 8 Bonus Relics on the reels',        multEv: 6 },
  { id: 'bDouble1',   minP: 3, type: 'doubleFs',    goal: 1,  text: 'Trigger a Double Sanctum Free Spins',     multEv: 8 },
];

/* =========================================================================
   UNBIASED WEB CRYPTO CSPRNG (BROWSER + NODE COMPATIBLE)
   ========================================================================= */
const cryptoApi = (typeof window !== 'undefined' && window.crypto)
  ? window.crypto
  : globalThis.crypto;

const RNG_POOL_SIZE = 4096;
const rngPool = new Uint32Array(RNG_POOL_SIZE);
let rngCursor = RNG_POOL_SIZE;

function nextUint32() {
  if (rngCursor >= RNG_POOL_SIZE) {
    cryptoApi.getRandomValues(rngPool);
    rngCursor = 0;
  }
  return rngPool[rngCursor++];
}

function csprngInt(maxExclusive) {
  const range = maxExclusive >>> 0;
  if (range <= 1) return 0;
  const limit = Math.floor(0x100000000 / range) * range;
  let val;
  do { val = nextUint32(); } while (val >= limit);
  return val % range;
}

function drawOrbPrize(masteryActive = false) {
  if (masteryActive && csprngInt(1000) < 2) {
    return { label: 'SUPER', mult: 7500, weight: 0, tier: 'SUPER' };
  }
  return ORB_LUT[csprngInt(1000)];
}

/* =========================================================================
   ECONOMY & BULK-BUY CALCULATORS
   ========================================================================= */
function getUpgCostAt(def, lvl) { return Math.round(def.baseCost * Math.pow(def.growth, lvl)); }

function computeBulkBuy(def, curLvl, credits, mode) {
  const rem = def.max - curLvl;
  if (rem <= 0) return { count: 0, totalCost: 0, affordable: false };
  if (mode === '1' || mode === 1) {
    const c = getUpgCostAt(def, curLvl);
    return { count: 1, totalCost: c, affordable: credits >= c };
  }
  if (mode === '5' || mode === 5) {
    const target = Math.min(5, rem);
    let sum = 0;
    for (let i = 0; i < target; i++) sum += getUpgCostAt(def, curLvl + i);
    return { count: target, totalCost: sum, affordable: credits >= sum };
  }
  let sum = 0, cnt = 0;
  for (let i = 0; i < rem; i++) {
    const nxt = getUpgCostAt(def, curLvl + i);
    if (sum + nxt <= credits) { sum += nxt; cnt++; } else break;
  }
  if (cnt === 0) {
    const c = getUpgCostAt(def, curLvl);
    return { count: 1, totalCost: c, affordable: false };
  }
  return { count: cnt, totalCost: sum, affordable: true };
}

function getSanctumCost(sanctum, highestEver) {
  if (sanctum.id === 0) return 0;
  const discount = sanctum.id <= (highestEver || 0) ? 0.6 : 1.0;
  return Math.round(sanctum.cost * discount);
}

function getEffectiveVolatility(state) {
  const v = state.volatility || 'medium';
  if (v === 'extreme' && (state.ascensions || 0) < 1) return 'high';
  if (v === 'medium' || v === 'high' || v === 'extreme') return v;
  return 'medium';
}

/* =========================================================================
   VOLATILITY-DRIVEN STRIP BUILDER & EXACT COMBINATORIAL MARKOV DP MATH
   ========================================================================= */
function getHelpers(state, meta = null) {
  const asc = state.ascensions || 0;
  const upg = state.upg || {};
  const ast = state.astral || {};
  const rel = state.solarRelics || {};
  const volatility = getEffectiveVolatility(state);
  const pb = meta ? getPantheonBonuses(meta.pantheonNodes, meta.wonders) : getPantheonBonuses();

  const hasSunVault = asc >= 1;
  const hasSapphire = asc >= 2;
  const hasEmerald  = asc >= 3;
  const hasRuby     = asc >= 4;
  const hasMastery  = asc >= 5;

  const wildMult = WILD_STEPS[Math.min(4, upg.wildMult || 0)] + pb.wildAdd;
  const payMult = Math.pow(1.15, upg.relicPolish || 0) * pb.waysMult;
  const payShare = Math.pow(Math.max(1, payMult), 0.82);
  const crownMult = Math.pow(1.35, ast.aCrown || 0);
  const masteryLv = Math.max(0, asc - 4);
  const masteryPayMult = asc >= 5 ? Math.pow(1.38, masteryLv) : 1.0;
  const relicBonusMult = (rel.rSunDial ? 1.20 : 1.0) * pb.bonusMult * masteryPayMult;
  const extremeBonusMult = volatility === 'extreme' ? 2.2 : 1.0;

  const baseTier = asc === 0 ? 1.25 : asc === 1 ? 2.15 : asc === 2 ? 3.8 : asc === 3 ? 6.8 : 12.0 * Math.pow(1.38, masteryLv);
  const baseEraMult = volatility === 'extreme' ? 0 : baseTier * (volatility === 'medium' ? 0.34 : 0.26);

  const jackpotMult = Math.pow(1.22, upg.jackpotCrown || 0) * crownMult * relicBonusMult * extremeBonusMult * pb.jpSeedMult * payShare;
  const vaultOrbMult = 1 + (upg.vaultMastery || 0) * 0.45;
  const orbCrownMult = jackpotMult * vaultOrbMult;

  // Egypt Volatility tuning: Medium/High/Extreme stay close in long-run EV (risk/rhythm choice)
  const volPopScale = volatility === 'extreme' ? 2.0 : volatility === 'high' ? 1.12 : 1.0;
  const basePopPermille = Math.round(
    (14 + (upg.vesselPop || 0) * 6.5) * volPopScale * (rel.rTrinity ? 1.15 : 1.0) * pb.popScale
  );
  const fsUpgPermille = Math.min(260, Math.round((75 + (upg.vesselPop || 0) * 12) * (volatility === 'extreme' ? 1.12 : 1.0) * pb.popScale));
  const holdHitPermille = Math.round((52 + (upg.vaultMastery || 0) * 6.0 + (rel.rSuperKey ? 12 : 0) + pb.holdLockBonusPermille) * (volatility === 'extreme' ? 1.03 : 1.0));
  const holdStartLives = ((upg.vaultMastery || 0) >= 4 ? 4 : 3) + pb.extraHoldLives + (volatility === 'extreme' ? 1 : 0);
  const blueMult = 2.5 + (upg.vesselPower || 0) * 0.75;
  const fsWaysBonusMult = (1 + (upg.vesselPower || 0) * 0.35) * 5.6 * relicBonusMult * extremeBonusMult;
  const greenSpins = 4 + (upg.vesselPower || 0);
  const redStrikes = 1 + Math.floor(((upg.vesselPower || 0) + 1) / 3);
  const extremeExtraFs = volatility === 'extreme' ? 1 : 0;

  // Volatility pay-tier shaping:
  // Medium: +15% on 2/3/4-of-a-kind consistency
  // High:   +45% on 4/5-of-a-kind peaks (and blank stones over low J/T in base)
  // Extreme: base game is bonus symbols only (0 base ways); FS uses full paying symbols * 1.28x!
  const lowKindBoost = volatility === 'medium' ? 1.15 : 1.0;
  const fourKindBoost = volatility === 'high' ? 1.45 : (volatility === 'medium' ? 1.15 : 1.0);
  const fiveKindBoost = volatility === 'high' ? 1.45 : 1.0;

  return {
    asc, volatility, hasSunVault, hasSapphire, hasEmerald, hasRuby, hasMastery, pb,
    wildMult, payMult, payShare, baseEraMult, jackpotMult, orbCrownMult, vaultOrbMult, fsWaysBonusMult, extremeBonusMult, masteryPayMult,
    basePopPermille, fsUpgPermille, holdHitPermille, holdStartLives, extremeExtraFs,
    blueMult, greenSpins, redStrikes, lowKindBoost, fourKindBoost, fiveKindBoost,
    rel, ast, upg,
  };
}

function filterStripForPrestige(strips, h) {
  return strips.map((st, r) => st.map((sym, idx) => {
    if (sym === 'ORB' && !h.hasSunVault) {
      return REPLACE_POOL[(r * 7 + idx * 3) % REPLACE_POOL.length];
    }
    if (isScatterSym(sym)) {
      if (!h.hasSapphire) return REPLACE_POOL[(r * 7 + idx * 3) % REPLACE_POOL.length];
      if (sym === 'SC_G' && !h.hasEmerald) return 'SC_B';
      if (sym === 'SC_R' && !h.hasRuby) return h.hasEmerald ? ((r + idx) % 2 === 0 ? 'SC_B' : 'SC_G') : 'SC_B';
    }
    return sym;
  }));
}

function buildLiveStrips(state, meta = null) {
  const h = getHelpers(state, meta);
  const base = filterStripForPrestige(ORIG_BASE_STRIPS, h);
  const fs = filterStripForPrestige(ORIG_FS_STRIPS, h);
  const craft = state.craft || { wilds: [], orbs: [], relics: [] };
  const aBonus = (h.ast.aWild || 0);
  const wildExtra = aBonus + (h.pb?.extraWildSym || 0);

  // 1. Purge Low Glyphs: upgrade 'T' -> SUN/ANU
  let purgeRem = (h.upg.purgeLow || 0) * 3;
  let pReel = 0;
  while (purgeRem > 0) {
    const st = base[pReel % 5];
    const idx = st.indexOf('T');
    if (idx >= 0) { st[idx] = (purgeRem % 2 === 0) ? 'SUN' : 'ANU'; purgeRem--; }
    else if (base.every((arr) => !arr.includes('T'))) break;
    pReel++;
  }

  // 2. Crafted Wilds (+High Volatility +25% bonus Wilds on R2 & R4!)
  const wildTargets = (craft.wilds || []).slice(0, h.upg.addWilds || 0);
  for (let i = 0; i < wildExtra; i++) wildTargets.push(1 + (i % 3));
  if (h.volatility === 'high') { wildTargets.push(2); }
  wildTargets.forEach((reelIdx, i) => {
    const r = Math.max(1, Math.min(3, reelIdx));
    const pos = (i * 19 + 11) % base[r].length;
    base[r].splice(pos, 0, 'W');
    fs[r].splice(pos % fs[r].length, 0, 'W');
  });

  // 2b. Prestige V+ Mastery: 4th-tier Golden Wilds (GW)
  if (h.hasMastery) {
    let gwCount = 1 + (h.rel.rGilded ? 1 : 0) + Math.floor(Math.max(0, h.asc - 5) / 2);
    const order = [2, 1, 3];
    let oi = 0;
    while (gwCount > 0 && oi < 12) {
      const rPick = order[oi % 3];
      const idxB = base[rPick].indexOf('W');
      if (idxB >= 0) { base[rPick][idxB] = 'GW'; gwCount--; }
      const idxF = fs[rPick].indexOf('W');
      if (idxF >= 0) fs[rPick][idxF] = 'GW';
      oi++;
    }
  }

  // 3. Crafted Sun Orbs (+High Vol +2 Orbs, +Extreme Vol extra Orbs for ~2x faster Vault triggers!)
  if (h.hasSunVault) {
    const orbTargets = (craft.orbs || []).slice(0, h.upg.addOrbs || 0);
    for (let i = 0; i < aBonus; i++) orbTargets.push(i % 5);
    if (h.volatility === 'high') { orbTargets.push(2); }
    else if (h.volatility === 'extreme') { orbTargets.push(1, 3); }
    orbTargets.forEach((reelIdx, i) => {
      const r = Math.max(0, Math.min(4, reelIdx));
      const idx = base[r].indexOf('ORB');
      base[r].splice(idx >= 0 ? idx : ((i * 13 + 7) % base[r].length), 0, 'ORB');
      const fIdx = fs[r].indexOf('ORB');
      fs[r].splice(fIdx >= 0 ? fIdx : 5, 0, 'ORB');
    });
  }

  // 4. Crafted Bonus Relics (+High Vol +1 Relic, +Extreme Vol +4 Relics for ~2x faster FS triggers!)
  if (h.hasSapphire) {
    const relicTargets = (craft.relics || []).slice(0, h.upg.addRelics || 0);
    for (let i = 0; i < aBonus; i++) relicTargets.push(i % 5);
    if (h.volatility === 'extreme') { relicTargets.push(1, 3); }
    const pool = ['SC_B'];
    if (h.hasEmerald) pool.push('SC_G');
    if (h.hasRuby) pool.push('SC_R');
    const insertSafely = (arr, sym, salt) => {
      const L = arr.length;
      for (let tries = 0; tries < L; tries++) {
        const p = (((salt * 17 + 15) % L) + tries) % L;
        let ok = true;
        for (let d = -2; d <= 2; d++) {
          if (isScatterSym(arr[(p + d + L) % L])) { ok = false; break; }
        }
        if (ok) { arr.splice(p, 0, sym); return; }
      }
    };
    relicTargets.forEach((reelIdx, i) => {
      const r = Math.max(0, Math.min(4, reelIdx));
      const sym = pool[i % pool.length];
      insertSafely(base[r], sym, i);
      insertSafely(fs[r], sym, i);
    });
  }

  // 5. VOLATILITY BASE-REEL TRANSFORMATION:
  // - High Volatility: converts 60% of low J & T symbols on Base strips into BLANK stones!
  // - Extreme Volatility: converts ALL regular symbols & Wilds on Base strips into BLANK stones (BONUS SYMBOLS ONLY!).
  //   Free Spins strips (fs) ALWAYS retain full paying symbols!
  if (h.volatility === 'high') {
    for (let r = 0; r < 5; r++) {
      base[r] = base[r].map((sym, idx) => ((sym === 'T' || sym === 'J') && (idx % 5 !== 0)) ? 'BLANK' : sym);
    }
  } else if (h.volatility === 'extreme') {
    for (let r = 0; r < 5; r++) {
      base[r] = base[r].map((sym) => (sym === 'ORB' || isScatterSym(sym)) ? sym : 'BLANK');
    }
  }

  return { base, fs };
}

function nCr(n, r) {
  if (r < 0 || r > n) return 0;
  let res = 1;
  for (let i = 1; i <= Math.min(r, n - r); i++) res = (res * (n - i + 1)) / i;
  return res;
}

function computeHoldDP(pHit, startLives) {
  const memo = new Map();
  function solve(n, r) {
    if (n === 15) return [15, 1];
    if (r === 0) return [n, 0];
    const key = n * 6 + r;
    if (memo.has(key)) return memo.get(key);
    const empty = 15 - n;
    let eo = 0, pg = 0;
    for (let m = 0; m <= empty; m++) {
      const prob = nCr(empty, m) * Math.pow(pHit, m) * Math.pow(1 - pHit, empty - m);
      const [se, sp] = m === 0 ? solve(n, r - 1) : solve(n + m, startLives);
      eo += prob * se; pg += prob * sp;
    }
    const out = [eo, pg];
    memo.set(key, out);
    return out;
  }
  const res = {};
  for (let k = 6; k <= 15; k++) res[k] = solve(k, startLives);
  return res;
}

function analyzeWaysExact(strips, wildMult, globalMult, payMult, lowKindBoost, fourKindBoost, fiveKindBoost, upgradeT, upgradeJ, rubyStrikes) {
  const gwMult = wildMult * 2.0;
  const reelWindows = strips.map((st) => {
    const mapped = upgradeT
      ? st.map((x) => (x === 'T' ? 'ANK' : (upgradeJ && x === 'J' ? 'PHX' : x)))
      : st;
    const L = mapped.length;
    const wins = new Array(L);
    for (let i = 0; i < L; i++) wins[i] = [mapped[i], mapped[(i + 1) % L], mapped[(i + 2) % L]];
    return wins;
  });

  const statsFor = (r, sym, struck) => {
    const wins = reelWindows[r], L = wins.length;
    let sumEff = 0, cntZero = 0;
    if (!struck) {
      for (let i = 0; i < L; i++) {
        const w = wins[i];
        let sc = 0, wc = 0, gwc = 0;
        for (let j = 0; j < 3; j++) {
          if (w[j] === sym) sc++;
          else if (w[j] === 'W') wc++;
          else if (w[j] === 'GW') gwc++;
        }
        if (sc + wc + gwc === 0) cntZero++;
        else sumEff += sc + wildMult * wc + gwMult * gwc;
      }
      return [sumEff / L, cntZero / L];
    }
    for (let i = 0; i < L; i++) {
      const w = wins[i];
      for (let tr = 0; tr < 3; tr++) {
        let sc = 0, wc = 0, gwc = 0;
        for (let j = 0; j < 3; j++) {
          const cell = (j === tr && REG_SET.has(w[j])) ? 'W' : w[j];
          if (cell === sym) sc++;
          else if (cell === 'W') wc++;
          else if (cell === 'GW') gwc++;
        }
        if (sc + wc + gwc === 0) cntZero++;
        else sumEff += sc + wildMult * wc + gwMult * gwc;
      }
    }
    return [sumEff / (L * 3), cntZero / (L * 3)];
  };

  const subsets = rubyStrikes <= 0 ? [[]] : rubyStrikes === 1 ? [[1],[2],[3]] : rubyStrikes === 2 ? [[1,2],[1,3],[2,3]] : [[1,2,3]];
  let total = 0;
  for (const sym of REGULAR_SYMS) {
    const baseSt = [0, 1, 2, 3, 4].map((r) => statsFor(r, sym, false));
    const struckSt = rubyStrikes > 0 ? [0, 1, 2, 3, 4].map((r) => (r >= 1 && r <= 3) ? statsFor(r, sym, true) : baseSt[r]) : null;
    const pays = PAYTABLE[sym];
    const evalWay = (e, z) => {
      let c = 0;
      if (pays[2]) c += e[0] * e[1] * z[2] * (pays[2] / BASE_COST) * lowKindBoost;
      if (pays[3]) c += e[0] * e[1] * e[2] * z[3] * (pays[3] / BASE_COST) * lowKindBoost;
      if (pays[4]) c += e[0] * e[1] * e[2] * e[3] * z[4] * (pays[4] / BASE_COST) * fourKindBoost;
      if (pays[5]) c += e[0] * e[1] * e[2] * e[3] * e[4] * (pays[5] / BASE_COST) * fiveKindBoost;
      return c * globalMult * payMult;
    };
    let symSum = 0;
    for (const sub of subsets) {
      const e = [0, 1, 2, 3, 4].map((r) => sub.includes(r) ? struckSt[r][0] : baseSt[r][0]);
      const z = [0, 1, 2, 3, 4].map((r) => sub.includes(r) ? struckSt[r][1] : baseSt[r][1]);
      symSum += evalWay(e, z);
    }
    total += symSum / subsets.length;
  }
  return total;
}

function computeStripSpecialDists(strips) {
  let scJoint = new Map([['0,0', 1]]);
  let orbDist = new Map([[0, 1]]);
  for (let r = 0; r < 5; r++) {
    const st = strips[r], L = st.length;
    const scR = new Map(), obR = new Map();
    for (let i = 0; i < L; i++) {
      let scC = 0, mask = 0, obC = 0;
      for (let j = 0; j < 3; j++) {
        const x = st[(i + j) % L];
        if (x === 'SC_B') { scC++; mask |= BIT_B; }
        else if (x === 'SC_G') { scC++; mask |= BIT_G; }
        else if (x === 'SC_R') { scC++; mask |= BIT_R; }
        else if (x === 'ORB') obC++;
      }
      scR.set(`${scC},${mask}`, (scR.get(`${scC},${mask}`) || 0) + 1);
      obR.set(obC, (obR.get(obC) || 0) + 1);
    }
    const nSc = new Map();
    for (const [k1, p1] of scJoint) {
      const [c1, m1] = k1.split(',').map(Number);
      for (const [k2, c] of scR) {
        const [c2, m2] = k2.split(',').map(Number);
        const nk = `${c1 + c2},${m1 | m2}`;
        nSc.set(nk, (nSc.get(nk) || 0) + p1 * (c / L));
      }
    }
    scJoint = nSc;
    const nOb = new Map();
    for (const [k1, p1] of orbDist) {
      for (const [k2, c] of obR) nOb.set(k1 + k2, (nOb.get(k1 + k2) || 0) + p1 * (c / L));
    }
    orbDist = nOb;
  }
  return { scJoint, orbDist };
}

function computeLiveExactMath(state, stripsBase, stripsFs, meta = null, helpersOverride = null) {
  const h = helpersOverride || getHelpers(state, meta);
  const EGYPT_HS_SCALE = 0.42;
  const baseWays = h.volatility === 'extreme'
    ? 0
    : analyzeWaysExact(stripsBase, h.wildMult, h.baseEraMult, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, false, false, 0);
  // Keep a reference non-zero ways EV for Bounty/Scarab scaling even while player is in Extreme mode!
  const refBaseWays = h.volatility === 'extreme'
    ? analyzeWaysExact(stripsFs, h.wildMult, 1, h.payMult, 1, 1, 1, false, false, 0)
    : baseWays;

  if (!h.hasSunVault) {
    return { rawRtp: baseWays, baseWays, refBaseWays, baseHrRtp: 0, fsRtp: 0, progRtp: 0, fsOneIn: Infinity, hrOneIn: Infinity, grandOneIn: Infinity };
  }

  const pHold = (h.effectiveHoldHitPermille || h.holdHitPermille) / 1000;
  const orbMult = h.patronOrbMult || 1;
  const superSeedBoost = h.rel.rSuperKey ? 1.5 : 1.0;
  let orbEv = ORB_TABLE.reduce((a, x) => a + x.mult * (x.tier ? h.jackpotMult : h.orbCrownMult) * x.weight, 0) / 1000;
  if (h.hasMastery) orbEv = orbEv * 0.998 + 0.002 * JACKPOTS.SUPER.seed * superSeedBoost * h.jackpotMult;
  orbEv *= EGYPT_HS_SCALE * orbMult;
  const hrDp = computeHoldDP(pHold, h.holdStartLives);
  const bDists = computeStripSpecialDists(stripsBase);

  const hrEv = (dist) => {
    let pT = 0, ev = 0, pG = 0;
    for (const [k, prob] of dist) {
      if (k >= 6) {
        pT += prob;
        const [eo, pg] = hrDp[Math.min(k, 15)];
        ev += prob * (eo * orbEv + pg * JACKPOTS.GRAND.seed * superSeedBoost * h.jackpotMult * EGYPT_HS_SCALE);
        pG += prob * pg;
      }
    }
    return { pT, ev, pG };
  };
  const bHr = hrEv(bDists.orbDist);
  const progRtp = Object.values(JACKPOTS)
    .filter((j) => !j.masteryOnly || h.hasMastery)
    .reduce((a, j) => a + j.contrib, 0) * h.jackpotMult;

  if (!h.hasSapphire) {
    return {
      rawRtp: baseWays + bHr.ev + progRtp,
      baseWays, refBaseWays, baseHrRtp: bHr.ev, fsRtp: 0, progRtp,
      fsOneIn: Infinity,
      hrOneIn: 1 / Math.max(1e-9, bHr.pT),
      grandOneIn: 1 / Math.max(1e-9, bHr.pG),
    };
  }

  const upgradeJ = (h.upg.vesselPower || 0) >= 3;
  const pBasePop = (h.effectivePopPermille || h.basePopPermille) / 1000;
  const pFsUpg = h.fsUpgPermille / 1000;
  const pChain = (h.ast.aTriple || 0) * 0.14;
  const unlockedBits = [BIT_B];
  if (h.hasEmerald) unlockedBits.push(BIT_G);
  if (h.hasRuby) unlockedBits.push(BIT_R);

  const fDists = computeStripSpecialDists(stripsFs);
  const fHr = hrEv(fDists.orbDist);

  const fs1 = {};
  for (let m = 1; m <= 7; m++) {
    fs1[m] = analyzeWaysExact(stripsFs, h.wildMult, ((m & BIT_B) ? h.blueMult : 1) * h.fsWaysBonusMult, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, Boolean(m & BIT_G), upgradeJ, (m & BIT_R) ? h.redStrikes : 0);
  }
  let fScPay = 0;
  for (const [k, prob] of fDists.scJoint) {
    const [cnt] = k.split(',').map(Number);
    if (cnt >= 3) fScPay += prob * SCATTER_PAY_BET[Math.min(5, cnt)] * h.extremeBonusMult;
  }

  const fsTrans = {};
  for (let mask = 1; mask <= 7; mask++) {
    const trans = new Map();
    for (const [k, prob] of fDists.scJoint) {
      if (!prob) continue;
      const [cnt, landedMask] = k.split(',').map(Number);
      const unp = landedMask & (~mask);
      if (cnt >= 3) {
        const nmask = mask | unp;
        const add = SCATTER_FS_RETRIG[Math.min(5, cnt)] + ((unp & BIT_G) ? h.greenSpins : 0);
        const tk = `${nmask},${add}`;
        trans.set(tk, (trans.get(tk) || 0) + prob);
      } else {
        const bits = unlockedBits.filter((b) => unp & b);
        for (let sub = 0; sub < (1 << bits.length); sub++) {
          let pSub = 1, popped = 0, add = 0;
          for (let i = 0; i < bits.length; i++) {
            if ((sub >> i) & 1) { pSub *= pFsUpg; popped |= bits[i]; add += (bits[i] === BIT_G) ? h.greenSpins : MID_POP_EXTRA_SPINS; }
            else pSub *= (1 - pFsUpg);
          }
          const tk = `${mask | popped},${add}`;
          trans.set(tk, (trans.get(tk) || 0) + prob * pSub);
        }
      }
    }
    fsTrans[mask] = Array.from(trans.entries()).map(([tk, p]) => { const [nm, ad] = tk.split(',').map(Number); return [nm, ad, p]; });
  }

  const MAX_REM = 80;
  const V = {}, G_PROB = {};
  for (let m = 1; m <= 7; m++) { V[m] = new Float64Array(MAX_REM + 1); G_PROB[m] = new Float64Array(MAX_REM + 1); }
  for (let mask = 7; mask >= 1; mask--) {
    const immEv = fs1[mask] + fScPay + fHr.ev;
    const trans = fsTrans[mask];
    for (let iter = 0; iter < 42; iter++) {
      const nv = new Float64Array(MAX_REM + 1), ng = new Float64Array(MAX_REM + 1);
      for (let rem = 1; rem <= MAX_REM; rem++) {
        let sv = immEv, sg = fHr.pG;
        for (let t = 0; t < trans.length; t++) {
          const [nmask, add, prob] = trans[t];
          const nrem = Math.min(MAX_REM, rem - 1 + add);
          if (nrem > 0) { sv += prob * V[nmask][nrem]; sg += prob * G_PROB[nmask][nrem]; }
        }
        nv[rem] = sv; ng[rem] = sg;
      }
      V[mask] = nv; G_PROB[mask] = ng;
    }
  }

  const addTriggerWithChain = (prob, baseSpins, initMask) => {
    const bonusBase = baseSpins + (h.pb?.extraFsSpins || 0) + (h.extremeExtraFs || 0);
    const missing = unlockedBits.filter((b) => !(initMask & b));
    if (pChain <= 0 || !missing.length) {
      const sp = Math.min(MAX_REM, bonusBase + ((initMask & BIT_G) ? h.greenSpins : 0));
      return [prob * V[initMask][sp], prob * G_PROB[initMask][sp]];
    }
    let evSum = 0, gSum = 0;
    for (let sub = 0; sub < (1 << missing.length); sub++) {
      let pSub = 1, fm = initMask;
      for (let i = 0; i < missing.length; i++) {
        if ((sub >> i) & 1) { pSub *= pChain; fm |= missing[i]; } else pSub *= (1 - pChain);
      }
      const sp = Math.min(MAX_REM, bonusBase + ((fm & BIT_G) ? h.greenSpins : 0));
      evSum += prob * pSub * V[fm][sp];
      gSum += prob * pSub * G_PROB[fm][sp];
    }
    return [evSum, gSum];
  };

  let bScPay = 0, pFsTotal = 0, fsRtp = 0, fsGrandP = 0;
  for (const [k, prob] of bDists.scJoint) {
    const [cnt, mask] = k.split(',').map(Number);
    if (!prob || cnt === 0) continue;
    if (cnt >= 3) {
      bScPay += prob * SCATTER_PAY_BET[Math.min(5, cnt)] * h.extremeBonusMult;
      pFsTotal += prob;
      const [eA, gA] = addTriggerWithChain(prob, SCATTER_FS_INIT[Math.min(5, cnt)], mask);
      fsRtp += eA; fsGrandP += gA;
    } else {
      const bits = unlockedBits.filter((b) => mask & b);
      for (let sub = 1; sub < (1 << bits.length); sub++) {
        let pSub = 1, pop = 0;
        for (let i = 0; i < bits.length; i++) {
          if ((sub >> i) & 1) { pSub *= pBasePop; pop |= bits[i]; } else pSub *= (1 - pBasePop);
        }
        const pEvt = prob * pSub;
        pFsTotal += pEvt;
        const [eA, gA] = addTriggerWithChain(pEvt, POP_INIT_FS, pop);
        fsRtp += eA; fsGrandP += gA;
      }
    }
  }

  return {
    rawRtp: baseWays + bScPay + bHr.ev + fsRtp + progRtp,
    baseWays, refBaseWays, baseHrRtp: bHr.ev, fsRtp, progRtp,
    fsOneIn: 1 / Math.max(1e-9, pFsTotal),
    hrOneIn: 1 / Math.max(1e-9, bHr.pT),
    grandOneIn: 1 / Math.max(1e-9, bHr.pG + fsGrandP),
  };
}

function evaluateWaysGrid(grid, wildMult, globalMult, stake, payMult, lowKindBoost = 1, fourKindBoost = 1, fiveKindBoost = 1, scatterMult = 1) {
  const gwMult = wildMult * 2.0;
  const wins = [];
  let waysTotal = 0;
  const winCellMask = Array.from({ length: 5 }, () => [false, false, false]);

  for (const sym of REGULAR_SYMS) {
    const pays = PAYTABLE[sym];
    let count = 0, effWays = 1;
    const matchedCols = [];
    for (let c = 0; c < 5; c++) {
      let sc = 0, wc = 0, gwc = 0;
      const rows = [];
      for (let r = 0; r < 3; r++) {
        const cell = grid[c][r];
        if (cell === sym) { sc++; rows.push(r); }
        else if (cell === 'W') { wc++; rows.push(r); }
        else if (cell === 'GW') { gwc++; rows.push(r); }
      }
      if (sc + wc + gwc === 0) break;
      count++;
      effWays *= (sc + wildMult * wc + gwMult * gwc);
      matchedCols.push(rows);
    }
    if (pays[count]) {
      const boost = count === 5 ? fiveKindBoost : count === 4 ? fourKindBoost : lowKindBoost;
      const payout = (pays[count] / BASE_COST) * effWays * globalMult * payMult * boost * stake;
      waysTotal += payout;
      wins.push({ sym, count, effWays, payout });
      for (let c = 0; c < count; c++) for (const r of matchedCols[c]) winCellMask[c][r] = true;
    }
  }

  const coloredScatters = [], orbCoords = [];
  let scMask = 0;
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 3; r++) {
      const cell = grid[c][r];
      if (isScatterSym(cell)) {
        const key = SC_TO_KEY[cell], bit = SC_TO_BIT[cell];
        scMask |= bit;
        coloredScatters.push({ col: c, row: r, sym: cell, key, bit });
      } else if (cell === 'ORB') orbCoords.push({ col: c, row: r });
    }
  }
  const scCount = coloredScatters.length;
  const scPay = scCount >= 3 ? SCATTER_PAY_BET[Math.min(5, scCount)] * scatterMult * stake : 0;
  return { wins, waysTotal, scPay, totalWin: waysTotal + scPay, coloredScatters, scMask, scCount, orbCoords, orbCount: orbCoords.length, winCellMask };
}

const api = {
  ERA_ORDER, ERA_META, ERA_WONDERS, PANTHEON_NODES, PATRON_GODS, getPantheonBonuses,
  REGULAR_SYMS, REG_SET, SC_SYMS, isScatterSym, isWildSym, VOLATILITY_MODES, ERA_VOLATILITY_MODES, getEraVolatilityModes,
  BIT_B, BIT_G, BIT_R, SC_TO_BIT, SC_TO_KEY, FEATURE_INFO, SYM_META,
  BASE_COST, BASE_STAKE, WILD_STEPS, MOTOR_STEPS, AUTO_INTERVALS_MS,
  PAYTABLE, SCATTER_PAY_BET, SCATTER_FS_INIT, SCATTER_FS_RETRIG, POP_INIT_FS, MID_POP_EXTRA_SPINS,
  JACKPOTS, ORB_TABLE, ORB_LUT, ORIG_BASE_STRIPS, ORIG_FS_STRIPS,
  SANCTUMS, PRESTIGE_LADDER, SOLAR_RELIC_DEFS, UPGRADE_DEFS, ASTRAL_PERKS, TROPHY_DEFS, BOUNTY_POOL, MASTERY_CHALLENGES, getMasteryChallenge,
  getPrestigeThreshold, getPrestigeMilestone, getUpgCostAt, computeBulkBuy, getSanctumCost, getEffectiveVolatility,
  csprngInt, drawOrbPrize, drawModifierOrb, drawMysteryJackpotTier, getHelpers, buildLiveStrips, computeLiveExactMath, evaluateWaysGrid,
};

export const SolisMath = api;
export {
  ERA_ORDER, ERA_META, ERA_WONDERS, PANTHEON_NODES, PATRON_GODS, getPantheonBonuses,
  REGULAR_SYMS, REG_SET, SC_SYMS, isScatterSym, isWildSym, VOLATILITY_MODES, ERA_VOLATILITY_MODES, getEraVolatilityModes,
  BIT_B, BIT_G, BIT_R, SC_TO_BIT, SC_TO_KEY, FEATURE_INFO, SYM_META,
  BASE_COST, BASE_STAKE, WILD_STEPS, MOTOR_STEPS, AUTO_INTERVALS_MS,
  PAYTABLE, SCATTER_PAY_BET, SCATTER_FS_INIT, SCATTER_FS_RETRIG, POP_INIT_FS, MID_POP_EXTRA_SPINS,
  JACKPOTS, ORB_TABLE, ORB_LUT, ORIG_BASE_STRIPS, ORIG_FS_STRIPS,
  SANCTUMS, PRESTIGE_LADDER, SOLAR_RELIC_DEFS, UPGRADE_DEFS, ASTRAL_PERKS, TROPHY_DEFS, BOUNTY_POOL, MASTERY_CHALLENGES, getMasteryChallenge,
  getPrestigeThreshold, getPrestigeMilestone, getUpgCostAt, computeBulkBuy, getSanctumCost, getEffectiveVolatility,
  csprngInt, drawOrbPrize, drawModifierOrb, drawMysteryJackpotTier, getHelpers, buildLiveStrips, computeLiveExactMath, evaluateWaysGrid,
};
