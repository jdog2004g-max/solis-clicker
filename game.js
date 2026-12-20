(() => {
  'use strict';

  const M = window.SolisMath;
  const E = window.SolisEras;
  const BJ = window.SolisBlackjack;
  const {
    REGULAR_SYMS, REG_SET, isScatterSym, isWildSym, VOLATILITY_MODES, getEraVolatilityModes,
    ERA_ORDER, ERA_META, ERA_WONDERS, PANTHEON_NODES, PATRON_GODS, getPantheonBonuses, drawModifierOrb, drawMysteryJackpotTier,
    BIT_B, BIT_G, BIT_R, FEATURE_INFO, SYM_META,
    BASE_STAKE, AUTO_INTERVALS_MS, MOTOR_STEPS,
    SCATTER_FS_INIT, SCATTER_FS_RETRIG, POP_INIT_FS, MID_POP_EXTRA_SPINS,
    JACKPOTS, ORB_TABLE, SANCTUMS, PRESTIGE_LADDER, SOLAR_RELIC_DEFS,
    UPGRADE_DEFS, ASTRAL_PERKS, TROPHY_DEFS, BOUNTY_POOL,
    getPrestigeThreshold, getPrestigeMilestone, computeBulkBuy, getSanctumCost, getEffectiveVolatility,
    csprngInt, drawOrbPrize, getHelpers, buildLiveStrips, computeLiveExactMath, evaluateWaysGrid,
  } = M;

  /* =========================================================================
     1. MULTI-ERA STATE PERSISTENCE, V3 MIGRATION & FORMATTING
     ========================================================================= */
  const STORAGE_KEY = 'solis_clicker_v3_save';

  function defaultEraState(id) {
    const cfg = E.getEraConfig(id);
    const upg = {};
    cfg.upgrades.forEach((u) => { upg[u.id] = 0; });
    const ast = {};
    ASTRAL_PERKS.forEach((a) => { ast[a.id] = 0; });
    const relics = {};
    SOLAR_RELIC_DEFS.forEach((r) => { relics[r.id] = false; });

    return {
      credits: 0,
      runCredits: 0,
      lifetimeCredits: 0,
      shards: 0,
      totalShardsEarned: 0,
      ascensions: 0,
      sanctumUnlocked: 0,
      highestSanctumEver: 0,
      activeSanctum: 0,
      autoPlayOn: false,
      fastBonusOn: false,
      volatility: 'medium',
      patronGod: (PATRON_GODS[id] && PATRON_GODS[id][0]?.id) || 'ra',
      upg,
      astral: ast,
      solarRelics: relics,
      craft: { wilds: [], orbs: [], relics: [] },
      progMults: { MINI: 0, MINOR: 0, MAJOR: 0, GRAND: 0, SUPER: 0 },
      runFeats: {
        hotStreaks3: 0, vaults: 0, sapphireFs: 0, doubleSanctums: 0, tripleSanctums: 0,
        cascades3: 0, freeSpins: 0, wheels: 0, labyrinths: 0, duels5x: 0, races: 0, clusters8: 0,
        mysteryHits: 0, jousts: 0, lairs: 0,
        gearWins: 0, railRaces: 0, vaultHeists: 0,
        radarHits: 0, convoys: 0, enigmas: 0,
        splitHits: 0, ascents: 0, descents: 0,
        nudgeWildHits: 0, elevators: 0, ipos: 0,
      },
      bounty: { id: cfg.bounties[0].id, prog: 0 },
      stats: {
        spins: 0, bestStreak: 0, bigWins: 0, megaWins: 0,
        highVolSpins: 0, extremeBonuses: 0,
        vesselPops: 0, triplePops: 0, vaults: 0, grands: 0, scarabs: 0,
        bounties: 0, biggestWin: 0,
      },
    };
  }

  function hydrateEraState(id, p) {
    const def = defaultEraState(id);
    const cfg = E.getEraConfig(id);
    if (!p || typeof p !== 'object') return def;
    const upg = { ...def.upg, ...(p.upg || {}) };
    if (!upg.hotStreak && p.upg?.solarCharge) upg.hotStreak = Math.min(8, p.upg.solarCharge);
    const astral = { ...def.astral, ...(p.astral || {}) };
    if (!astral.aStreak && p.astral?.aFlare) astral.aStreak = Math.min(5, p.astral.aFlare);
    let vol = p.volatility || (p.doctrine === 'jackpot' ? 'high' : 'medium');
    if (vol === 'extreme' && (p.ascensions || 0) < 1) vol = 'high';
    if (vol !== 'medium' && vol !== 'high' && vol !== 'extreme') vol = 'medium';
    const validBounty = p.bounty && p.bounty.id && cfg.bounties.some((b) => b.id === p.bounty.id);
    const eraGods = PATRON_GODS[id] || [];
    const validPatron = eraGods.some((g) => g.id === p.patronGod) ? p.patronGod : def.patronGod;
    return {
      ...def,
      ...p,
      credits: typeof p.credits === 'number' ? p.credits : 0,
      runCredits: typeof p.runCredits === 'number' ? p.runCredits : (typeof p.credits === 'number' ? p.credits : 0),
      lifetimeCredits: typeof p.lifetimeCredits === 'number' ? p.lifetimeCredits : (typeof p.credits === 'number' ? p.credits : 0),
      volatility: vol,
      patronGod: validPatron,
      upg,
      astral,
      solarRelics: { ...def.solarRelics, ...(p.solarRelics || {}) },
      craft: {
        wilds: Array.isArray(p.craft?.wilds) ? p.craft.wilds.slice() : [],
        orbs: Array.isArray(p.craft?.orbs) ? p.craft.orbs.slice() : [],
        relics: Array.isArray(p.craft?.relics) ? p.craft.relics.slice() : [],
      },
      progMults: { ...def.progMults, ...(p.progMults || {}) },
      runFeats: { ...def.runFeats, ...(p.runFeats || {}) },
      bounty: validBounty ? { ...p.bounty } : { ...def.bounty },
      stats: { ...def.stats, ...(p.stats || {}) },
    };
  }

  function defaultBlackjackState() {
    const claimed = {};
    for (const id of ERA_ORDER) claimed[id] = 0;
    return {
      unlocked: false,
      chips: 0,
      totalMasteryChipsEarned: 0,
      welcomeCompClaimed: false,
      claimedMasteryByEra: claimed,
      activeTable: 'downtown',
      unlockedTables: { downtown: true },
      activeFelt: 'emerald',
      unlockedFelts: { emerald: true },
      activeCardBack: 'navy',
      unlockedCardBacks: { navy: true },
      streak: 0,
      bestStreak: 0,
      bankBreaks: 0,
      lastMainBet: 25,
      lastPpBet: 0,
      last213Bet: 0,
      stats: { hands: 0, wins: 0, losses: 0, pushes: 0, blackjacks: 0, sideWins: 0, biggestHand: 0, netProfit: 0 },
      bigHands: [],
    };
  }

  function hydrateBlackjackState(raw, modernWonderBuilt) {
    const def = defaultBlackjackState();
    const p = (raw && typeof raw === 'object') ? raw : {};
    const claimed = { ...def.claimedMasteryByEra };
    if (p.claimedMasteryByEra && typeof p.claimedMasteryByEra === 'object') {
      for (const id of ERA_ORDER) {
        const v = Number(p.claimedMasteryByEra[id]);
        claimed[id] = Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
      }
    }
    const unlockedTables = { downtown: true, ...(p.unlockedTables || {}) };
    const unlockedFelts = { emerald: true, ...(p.unlockedFelts || {}) };
    const unlockedCardBacks = { navy: true, ...(p.unlockedCardBacks || {}) };
    const activeTable = unlockedTables[p.activeTable] ? p.activeTable : 'downtown';
    const activeFelt = unlockedFelts[p.activeFelt] ? p.activeFelt : 'emerald';
    const activeCardBack = unlockedCardBacks[p.activeCardBack] ? p.activeCardBack : 'navy';
    return {
      ...def,
      unlocked: Boolean(p.unlocked || modernWonderBuilt),
      chips: Math.max(0, Number(p.chips) || 0),
      totalMasteryChipsEarned: Math.max(0, Number(p.totalMasteryChipsEarned) || 0),
      welcomeCompClaimed: Boolean(p.welcomeCompClaimed),
      claimedMasteryByEra: claimed,
      activeTable,
      unlockedTables,
      activeFelt,
      unlockedFelts,
      activeCardBack,
      unlockedCardBacks,
      streak: Math.max(0, Math.floor(Number(p.streak) || 0)),
      bestStreak: Math.max(0, Math.floor(Number(p.bestStreak) || 0)),
      bankBreaks: Math.max(0, Math.floor(Number(p.bankBreaks) || 0)),
      lastMainBet: Math.max(0, Number(p.lastMainBet) || 0),
      lastPpBet: Math.max(0, Number(p.lastPpBet) || 0),
      last213Bet: Math.max(0, Number(p.last213Bet) || 0),
      stats: { ...def.stats, ...(p.stats || {}) },
      bigHands: Array.isArray(p.bigHands) ? p.bigHands.slice(0, 20) : [],
    };
  }

  function defaultRootState() {
    return {
      version: 5,
      activeEra: 'egypt',
      inBlackjack: false,
      unlockedEras: { egypt: true, greece: false, rome: false, norse: false, camelot: false, industrial: false, wwii: false, apollo: false, modern: false },
      wonders: { egypt: false, greece: false, rome: false, norse: false, camelot: false, industrial: false, wwii: false, apollo: false, modern: false },
      blackjack: defaultBlackjackState(),
      pantheon: { points: 0, totalPoints: 0, nodes: {} },
      trophies: {},
      autoStops: { onBonus: false, onBigWin: false, onPrestige: false },
      bigHits: [],
      scientific: false,
      soundOn: true,
      masterVol: 0.75,
      lowFx: false,
      wakeLockOn: true,
      mobileSwipesOn: true,
      mobileControlsExpanded: false,
      autoClaimBounties: false,
      autoBuyUpgrades: false,
      cabinetSkin: 'default',
      pantheonFilter: 'all',
      spinSpeedIdx: 2,
      bonusSpeedIdx: 2,
      bonusMode: 'interactive',
      buyMode: '1',
      eras: {
        egypt: defaultEraState('egypt'),
        greece: defaultEraState('greece'),
        rome: defaultEraState('rome'),
        norse: defaultEraState('norse'),
        camelot: defaultEraState('camelot'),
        industrial: defaultEraState('industrial'),
        wwii: defaultEraState('wwii'),
        apollo: defaultEraState('apollo'),
        modern: defaultEraState('modern'),
      },
      lastSavedAt: Date.now(),
    };
  }

  function hydrateRootState(p) {
    const def = defaultRootState();
    if (!p || typeof p !== 'object') return def;

    // Seamless migration from single-era v3 Egypt saves!
    if (!p.eras && typeof p.credits === 'number') {
      const egypt = hydrateEraState('egypt', p);
      const retroPts = Math.max(0, (egypt.ascensions || 0) * 2);
      const out = {
        ...def,
        scientific: Boolean(p.scientific),
        soundOn: p.soundOn !== false,
        buyMode: p.buyMode || '1',
        trophies: { ...(p.trophies || {}) },
        pantheon: { points: retroPts, totalPoints: retroPts, nodes: {} },
        eras: {
          egypt,
          greece: defaultEraState('greece'),
          rome: defaultEraState('rome'),
          norse: defaultEraState('norse'),
          camelot: defaultEraState('camelot'),
          industrial: defaultEraState('industrial'),
          wwii: defaultEraState('wwii'),
          apollo: defaultEraState('apollo'),
          modern: defaultEraState('modern'),
        },
        lastSavedAt: p.lastSavedAt || Date.now(),
      };
      return out;
    }

    const eras = {
      egypt: hydrateEraState('egypt', p.eras?.egypt),
      greece: hydrateEraState('greece', p.eras?.greece),
      rome: hydrateEraState('rome', p.eras?.rome),
      norse: hydrateEraState('norse', p.eras?.norse),
      camelot: hydrateEraState('camelot', p.eras?.camelot),
      industrial: hydrateEraState('industrial', p.eras?.industrial),
      wwii: hydrateEraState('wwii', p.eras?.wwii),
      apollo: hydrateEraState('apollo', p.eras?.apollo),
      modern: hydrateEraState('modern', p.eras?.modern),
    };
    const wonders = {
      egypt: Boolean(p.wonders?.egypt),
      greece: Boolean(p.wonders?.greece),
      rome: Boolean(p.wonders?.rome),
      norse: Boolean(p.wonders?.norse),
      camelot: Boolean(p.wonders?.camelot),
      industrial: Boolean(p.wonders?.industrial),
      wwii: Boolean(p.wonders?.wwii),
      apollo: Boolean(p.wonders?.apollo),
      modern: Boolean(p.wonders?.modern),
    };
    const unlockedEras = {
      egypt: true,
      greece: Boolean(p.unlockedEras?.greece || wonders.egypt),
      rome: Boolean(p.unlockedEras?.rome || wonders.greece),
      norse: Boolean(p.unlockedEras?.norse || wonders.rome),
      camelot: Boolean(p.unlockedEras?.camelot || wonders.norse),
      industrial: Boolean(p.unlockedEras?.industrial || wonders.camelot),
      wwii: Boolean(p.unlockedEras?.wwii || wonders.industrial),
      apollo: Boolean(p.unlockedEras?.apollo || wonders.wwii),
      modern: Boolean(p.unlockedEras?.modern || wonders.apollo),
    };
    const activeEra = (ERA_ORDER.includes(p.activeEra) && unlockedEras[p.activeEra]) ? p.activeEra : 'egypt';
    const pan = p.pantheon || {};
    const stops = p.autoStops || {};
    return {
      ...def,
      version: 5,
      activeEra,
      unlockedEras,
      wonders,
      pantheon: {
        points: typeof pan.points === 'number' ? pan.points : 0,
        totalPoints: typeof pan.totalPoints === 'number' ? pan.totalPoints : (typeof pan.points === 'number' ? pan.points : 0),
        nodes: { ...(pan.nodes || {}) },
      },
      trophies: { ...(p.trophies || {}) },
      autoStops: {
        onBonus: Boolean(stops.onBonus),
        onBigWin: Boolean(stops.onBigWin),
        onPrestige: Boolean(stops.onPrestige),
      },
      bigHits: Array.isArray(p.bigHits) ? p.bigHits.slice(0, 20) : [],
      scientific: Boolean(p.scientific),
      soundOn: p.soundOn !== false,
      masterVol: (typeof p.masterVol === 'number' && p.masterVol >= 0 && p.masterVol <= 1) ? p.masterVol : 0.75,
      lowFx: Boolean(p.lowFx),
      wakeLockOn: p.wakeLockOn !== false,
      mobileSwipesOn: p.mobileSwipesOn !== false,
      mobileControlsExpanded: Boolean(p.mobileControlsExpanded),
      autoClaimBounties: Boolean(p.autoClaimBounties),
      autoBuyUpgrades: Boolean(p.autoBuyUpgrades),
      cabinetSkin: typeof p.cabinetSkin === 'string' ? p.cabinetSkin : 'default',
      pantheonFilter: typeof p.pantheonFilter === 'string' ? p.pantheonFilter : 'all',
      spinSpeedIdx: (typeof p.spinSpeedIdx === 'number' && p.spinSpeedIdx >= 0 && p.spinSpeedIdx <= 4) ? Math.round(p.spinSpeedIdx) : 2,
      bonusSpeedIdx: (typeof p.bonusSpeedIdx === 'number' && p.bonusSpeedIdx >= 0 && p.bonusSpeedIdx <= 4) ? Math.round(p.bonusSpeedIdx) : 2,
      bonusMode: (p.bonusMode === 'autoWatch' || p.bonusMode === 'fast' || p.bonusMode === 'interactive')
        ? p.bonusMode
        : (eras[activeEra]?.fastBonusOn ? 'fast' : 'interactive'),
      buyMode: (p.buyMode === '5' || p.buyMode === 'all') ? p.buyMode : '1',
      blackjack: hydrateBlackjackState(p.blackjack, wonders.modern),
      inBlackjack: Boolean((p.inBlackjack || p.activeEra === 'blackjack') && (p.blackjack?.unlocked || wonders.modern)),
      eras,
      lastSavedAt: p.lastSavedAt || Date.now(),
    };
  }

  function loadRootState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) return hydrateRootState(JSON.parse(raw));
    } catch {}
    return defaultRootState();
  }

  let rootState = loadRootState();
  let state = rootState.eras[rootState.activeEra];

  let saveDebounceTimer = null;
  function saveState() {
    if (saveDebounceTimer) { clearTimeout(saveDebounceTimer); saveDebounceTimer = null; }
    rootState.lastSavedAt = Date.now();
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rootState)); } catch {}
  }
  function scheduleSaveState(delayMs = 420) {
    if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
    saveDebounceTimer = setTimeout(saveState, delayMs);
  }

  const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  function fmtNum(n, decimals = 2) {
    if (!Number.isFinite(n)) return '0';
    const neg = n < 0;
    const v = Math.abs(n);
    if (v < 1000) {
      const str = (decimals === 0 || v >= 100) ? Math.round(v).toString() : v >= 10 ? v.toFixed(1) : v.toFixed(decimals);
      return (neg ? '-' : '') + str;
    }
    if (rootState.scientific) return (neg ? '-' : '') + v.toExponential(2).replace('+', '');
    const tier = Math.min(SUFFIXES.length - 1, Math.floor(Math.log10(v) / 3));
    const scaled = v / Math.pow(1000, tier);
    const d = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
    return (neg ? '-' : '') + scaled.toFixed(d) + SUFFIXES[tier];
  }

  /* =========================================================================
     2. ERA-AWARE ECONOMY, PANTHEON BONUSES, PASSIVE TRIBUTE & STRIPS
     ========================================================================= */
  const eraId = () => rootState.activeEra;
  const eraMeta = () => ERA_META[rootState.activeEra];
  const eraCfg = () => E.getEraConfig(rootState.activeEra);
  const eraVolModes = () => getEraVolatilityModes(eraId());
  const getMeta = () => ({ pantheonNodes: rootState.pantheon.nodes, wonders: rootState.wonders });
  const getPB = () => getPantheonBonuses(rootState.pantheon.nodes, rootState.wonders);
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
    const activePop = isPatronActiveKind('popBoost') ? 2.5 : 1;
    const surgeMult = (typeof runtime !== 'undefined' && runtime.resonanceBuffUntil > now) ? 3.0 : 1.0;
    return Math.min(600, Math.round(h.basePopPermille * passivePop * activePop * surgeMult));
  }
  function getEffectiveHoldHitPermille(h) {
    return Math.min(280, h.holdHitPermille + (isPatronActiveKind('holdBoost') ? 20 : 0));
  }
  const eraHelpers = () => {
    const id = eraId();
    const h = id === 'egypt' ? getHelpers(state, getMeta()) : E.getEraHelpers(id, state, getMeta());
    const p = getActivePatron(id, state).passive || {};
    if (p.duelAdd && typeof h.duelBonusAdd === 'number') h.duelBonusAdd += p.duelAdd;
    if (p.streakScale && typeof h.cascadeStep === 'number') h.cascadeStep *= p.streakScale;
    if (p.streakScale && typeof h.runeSpotScale === 'number') h.runeSpotScale *= p.streakScale;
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

  function updateSpeedDialsUI() {
    const rSpd = getRegularSpinSpeed();
    const bSpd = getBonusSpeed();
    const volPct = Math.round((rootState.masterVol ?? 0.75) * 100);
    const fmtSpd = (v) => `${v === 1 ? '1.0' : v}×`;
    if (dom.rngSpinSpeed) dom.rngSpinSpeed.value = String(rootState.spinSpeedIdx ?? 2);
    if (dom.rngBonusSpeed) dom.rngBonusSpeed.value = String(rootState.bonusSpeedIdx ?? 2);
    if (dom.rngMasterVol) dom.rngMasterVol.value = String(volPct);
    setText(dom.spinSpeedVal, fmtSpd(rSpd));
    setText(dom.bonusSpeedVal, fmtSpd(bSpd));
    setText(dom.masterVolVal, `${volPct}%`);
    sfx.setVolume((rootState.masterVol ?? 0.75));
    if (dom.btnDesktopSpeed) {
      const label = rSpd === bSpd ? `Speed: ${rSpd}×` : `Speed: ${rSpd}× / ${bSpd}×`;
      setText(dom.btnDesktopSpeed, label);
      dom.btnDesktopSpeed.classList.toggle('active', rSpd !== 1 || bSpd !== 1);
    }
  }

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
  function getEraMasteryBonusMult() { return 1 + getMasteredEraCount() * 0.05; }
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
  ];
  function isCabinetSkinUnlocked(sk) {
    if (!sk || !sk.reqEra) return true;
    return (rootState.eras[sk.reqEra]?.ascensions || 0) >= 4;
  }

  function getAutoIntervalMs(erSt = state) { return AUTO_INTERVALS_MS[getEffAutoLevel(erSt)]; }
  function getMotorMult(erSt = state) {
    const speedBoost = (erSt === state ? (getActivePatron().passive?.speedMult || 1) : 1);
    return MOTOR_STEPS[getEffMotorLevel(erSt)] * speedBoost * getEraMasterySpeedMult();
  }
  function isFastBonusUnlocked() { return (hasP2() && (state.upg.fastBonus || 0) >= 1) || getPB().eternalQol; }
  function isAutoClaimUnlocked() { return hasP1() && (state.upg.autoClaim || 0) >= 1; }
  function isAutoBuyUnlocked()   { return hasP1() && (state.upg.autoBuy || 0) >= 1; }

  function getHotStreakMult(streak) {
    const lv = state.upg.hotStreak || 0;
    const patronStreak = getActivePatron().passive?.streakScale || 1;
    const streakPerk = (1 + (state.astral.aStreak || 0) * 0.15) * getPB().streakCascadeScale * patronStreak;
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
    return list[erSt.activeSanctum]?.mult || 1;
  }
  function getPrestigeStakeMult(erSt = state) { return Math.pow(1.85, erSt.ascensions || 0); }
  function getStakeBase(erSt = state) {
    const pb = getPB();
    const sundialBoost = erSt.solarRelics?.rSunDial ? 1.25 : 1.0;
    return BASE_STAKE * getPrestigeStakeMult(erSt) * Math.pow(1.26, erSt.upg?.lever || 0) * sundialBoost * pb.stakeMult;
  }
  function getGlobalPermMult(id = eraId(), erSt = state) {
    const momentumMult = 1 + (erSt.astral?.aStreak || 0) * 0.15;
    return getSanctumMult(id, erSt) * getShardMult(erSt) * getTrophyMult() * momentumMult * getTributeMult() * getEraMasteryBonusMult();
  }
  function getLiveActiveMult() {
    const now = performance.now();
    let m = getGlobalPermMult();
    if (runtime.bountyBuffUntil > now) m *= 1.5;
    if (runtime.goldenBuffUntil > now) m *= 2.5;
    if (isPatronActiveKind('waysBoost')) m *= 2.0;
    return m;
  }
  function getEffectiveStake() { return getStakeBase() * getLiveActiveMult(); }

  function getEraThreshold(id = eraId(), asc = state.ascensions) {
    return id === 'egypt' ? getPrestigeThreshold(asc) : E.getEraPrestigeThreshold(id, asc);
  }
  function getEraMilestone(id = eraId(), asc = state.ascensions, feats = state.runFeats) {
    return id === 'egypt' ? getPrestigeMilestone(asc, feats) : E.getEraPrestigeMilestone(id, asc, feats);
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
      const TOTAL = 1200, CHUNK = 200;
      let done = 0, sumRet = 0, hrHits = 0, fsHits = 0, spHits = 0;

      function runChunk() {
        if (jobId !== eraMathJobSeq || eraId() !== targetEraId) return;
        const n = Math.min(CHUNK, TOTAL - done);
        const res = E.runEraSample(targetEraId, stSnap, stripsB, stripsF, metaSnap, n);
        done += n;
        sumRet += (res.rawRtp || 0) * n;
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
          refBaseWays: rawRtp * 0.6,
          hrOneIn: hrHits > 0 ? TOTAL / hrHits : Infinity,
          fsOneIn: fsHits > 0 ? TOTAL / fsHits : Infinity,
          spOneIn: spHits > 0 ? TOTAL / spHits : Infinity,
        };
        ERA_EV_CACHE[targetEraId] = rawRtp || ERA_EV_CACHE[targetEraId];
        if (typeof updateHud === 'function') updateHud();
        if (typeof runtime !== 'undefined' && runtime.activeTab === 'paneMath' && typeof renderLiveMathTab === 'function') {
          renderLiveMathTab();
        }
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
      LIVE_MATH = computeLiveExactMath(state, LIVE_BASE_STRIPS, LIVE_FS_STRIPS, meta);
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

  /* =========================================================================
     3. BESPOKE SVG ARTWORK (EGYPT + GREECE + ROME) & AUDIO ENGINE
     ========================================================================= */
  function getEgyptSymbolSVG(sym, wildMult = 1) {
    switch (sym) {
      case 'SUN':
        return `<svg viewBox="0 0 100 100"><g fill="#f2bc4b" opacity="0.9"><polygon points="50,3 55,18 45,18"/><polygon points="24,10 35,22 27,26"/><polygon points="76,10 73,26 65,22"/><polygon points="10,28 24,33 19,40"/><polygon points="90,28 81,40 76,33"/></g><path d="M22,28 Q50,12 78,28 L88,78 Q72,84 64,76 L62,48 L38,48 L36,76 Q28,84 12,78 Z" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2"/><g stroke="url(#gLapisSun)" stroke-width="3.2" stroke-linecap="round"><line x1="25" y1="36" x2="75" y2="36"/><line x1="21" y1="46" x2="36" y2="46"/><line x1="64" y1="46" x2="79" y2="46"/><line x1="18" y1="56" x2="35" y2="56"/><line x1="65" y1="56" x2="82" y2="56"/><line x1="16" y1="66" x2="34" y2="66"/><line x1="66" y1="66" x2="84" y2="66"/></g><path d="M35,38 Q50,32 65,38 L63,68 Q50,82 37,68 Z" fill="url(#gGoldSun)" stroke="#6e440a" stroke-width="1.8"/><circle cx="50" cy="28" r="5" fill="#d9323a" stroke="#fff0b0" stroke-width="1.5"/><path d="M40,51 Q44,48 48,51 Q44,54 40,51 Z" fill="#13253a"/><circle cx="44" cy="51" r="1.5" fill="#78e8ff"/><path d="M52,51 Q56,48 60,51 Q56,54 52,51 Z" fill="#13253a"/><circle cx="56" cy="51" r="1.5" fill="#78e8ff"/><path d="M45,76 L55,76 L53,94 L47,94 Z" fill="url(#gLapisSun)" stroke="#f6d378" stroke-width="1.5"/></svg>`;
      case 'ANU':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="54" r="39" fill="#101b2e" stroke="url(#gAnuGold)" stroke-width="3"/><path d="M35,42 L29,8 L45,30 Z" fill="url(#gAnuObs)" stroke="url(#gAnuGold)" stroke-width="2"/><path d="M53,34 L63,8 L65,40 Z" fill="url(#gAnuObs)" stroke="url(#gAnuGold)" stroke-width="2"/><path d="M32,42 Q48,28 65,42 L84,54 L80,62 L61,60 L66,85 L32,85 Z" fill="url(#gAnuObs)" stroke="url(#gAnuGold)" stroke-width="2"/><path d="M30,72 Q49,82 68,72 L70,86 Q49,94 28,86 Z" fill="url(#gAnuGold)"/><path d="M33,78 Q49,86 65,78" fill="none" stroke="#2d72c9" stroke-width="3"/><polygon points="52,47 61,45 58,52 50,51" fill="#63c2ff"/><circle cx="55.5" cy="48.5" r="1.8" fill="#ffffff"/></svg>`;
      case 'PHX':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="30" r="16" fill="url(#gPhxGold)" stroke="#fff3c2" stroke-width="1.5"/><path d="M50,48 C34,32 14,24 6,34 C12,48 22,58 38,62 L50,56 Z" fill="url(#gPhxRed)" stroke="url(#gPhxGold)" stroke-width="2"/><path d="M50,48 C66,32 86,24 94,34 C88,48 78,58 62,62 L50,56 Z" fill="url(#gPhxRed)" stroke="url(#gPhxGold)" stroke-width="2"/><path d="M16,38 L38,50 M18,47 L38,55 M84,38 L62,50 M82,47 L62,55" stroke="#ffd875" stroke-width="1.8"/><path d="M41,42 Q50,34 59,42 L56,74 L64,90 L50,82 L36,90 L44,74 Z" fill="url(#gPhxGold)" stroke="#693b08" stroke-width="1.8"/><circle cx="50" cy="54" r="5" fill="#d92b32" stroke="#fff2b5" stroke-width="1.4"/></svg>`;
      case 'ANK':
        return `<svg viewBox="0 0 100 100"><path d="M50,10 C32,10 26,28 36,44 L44,54 L56,54 L64,44 C74,28 68,10 50,10 Z M50,20 C59,20 60,31 54,41 L50,46 L46,41 C40,31 41,20 50,20 Z" fill="url(#gAnkGold)" stroke="#5c3605" stroke-width="2" fill-rule="evenodd"/><rect x="20" y="50" width="60" height="12" rx="4" fill="url(#gAnkGold)" stroke="#5c3605" stroke-width="2"/><path d="M43,54 L57,54 L60,92 L40,92 Z" fill="url(#gAnkGold)" stroke="#5c3605" stroke-width="2"/><polygon points="50,44 60,56 50,68 40,56" fill="url(#gAnkEm)" stroke="#fff3bf" stroke-width="1.8"/></svg>`;
      case 'W': {
        const wLbl = wildMult > 1 ? `WILD ${wildMult}×` : 'WILD';
        return `<svg viewBox="0 0 100 100"><path d="M50,42 C32,20 12,18 6,34 C12,50 26,56 42,54 Z" fill="url(#gWildGold)" stroke="#593204" stroke-width="2"/><path d="M50,42 C68,20 88,18 94,34 C88,50 74,56 58,54 Z" fill="url(#gWildGold)" stroke="#593204" stroke-width="2"/><circle cx="50" cy="18" r="11" fill="url(#gWildOrb)" stroke="#fff8cc" stroke-width="1.5"/><ellipse cx="50" cy="50" rx="18" ry="22" fill="#175c48" stroke="url(#gWildGold)" stroke-width="3"/><line x1="50" y1="36" x2="50" y2="71" stroke="#f6d378" stroke-width="2"/><rect x="10" y="68" width="80" height="24" rx="6" fill="#211204" stroke="#ffe484" stroke-width="2"/><text x="50" y="85" text-anchor="middle" fill="#ffe794" font-family="Georgia,serif" font-weight="800" font-size="13">${wLbl}</text></svg>`;
      }
      case 'GW': {
        const gwLbl = `GOLD ${(wildMult * 2).toFixed(0)}×`;
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="44" fill="rgba(255,214,82,0.18)" stroke="#fff2a6" stroke-width="2" stroke-dasharray="5 3"/><path d="M50,42 C30,16 10,14 4,32 C10,50 26,56 42,54 Z" fill="url(#gGoldenWild)" stroke="#7a3e04" stroke-width="2"/><path d="M50,42 C70,16 90,14 96,32 C90,50 74,56 58,54 Z" fill="url(#gGoldenWild)" stroke="#7a3e04" stroke-width="2"/><circle cx="50" cy="16" r="12" fill="#ffffff" stroke="#ffe478" stroke-width="2.5"/><ellipse cx="50" cy="49" rx="18" ry="22" fill="url(#gGoldenWild)" stroke="#fff9d6" stroke-width="2.8"/><rect x="8" y="68" width="84" height="24" rx="6" fill="#3a1604" stroke="#fff6b8" stroke-width="2.2"/><text x="50" y="85" text-anchor="middle" fill="#fff6c4" font-family="Georgia,serif" font-weight="800" font-size="13">${gwLbl}</text></svg>`;
      }
      case 'SC_B':
      case 'SC_G':
      case 'SC_R': {
        const cfg = {
          SC_B: { bg: 'url(#gScBlue)',  rim: '#8ccaff', gem: '#cceaff', pill: '#0b2245', lbl: 'MULT' },
          SC_G: { bg: 'url(#gScGreen)', rim: '#78f5be', gem: '#ccffe6', pill: '#073622', lbl: 'SURGE' },
          SC_R: { bg: 'url(#gScRed)',   rim: '#ff9699', gem: '#ffd6d7', pill: '#45090c', lbl: 'WILDS' },
        }[sym];
        return `<svg viewBox="0 0 100 100"><rect x="8" y="8" width="84" height="84" rx="14" fill="${cfg.bg}" stroke="${cfg.rim}" stroke-width="2.8"/><polygon points="50,14 63,31 50,48 37,31" fill="${cfg.gem}" stroke="#fff" stroke-width="1.2"/><polygon points="18,68 82,68 72,54 28,54" fill="url(#gScPyr)" stroke="#4f2d04" stroke-width="1.5"/><polygon points="27,54 73,54 64,42 36,42" fill="url(#gScPyr)" stroke="#4f2d04" stroke-width="1.5"/><rect x="10" y="70" width="80" height="21" rx="5" fill="${cfg.pill}" stroke="${cfg.rim}" stroke-width="1.8"/><text x="50" y="85" text-anchor="middle" fill="#fff" font-family="Georgia,serif" font-weight="800" font-size="13">${cfg.lbl}</text></svg>`;
      }
      case 'ORB':
        return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="40" fill="none" stroke="#ffbd3d" stroke-width="2.5" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="34" fill="url(#gOrbCore)" stroke="#fff0b0" stroke-width="2.5"/><ellipse cx="40" cy="34" rx="10" ry="6" fill="#fff" opacity="0.35" transform="rotate(-24 40 34)"/></svg>`;
      case 'BLANK':
        return `<svg viewBox="0 0 100 100"><polygon points="22,14 78,14 86,22 86,78 78,86 22,86 14,78 14,22" fill="#18130e" stroke="#473824" stroke-width="2"/><polygon points="28,22 72,22 78,28 78,72 72,78 28,78 22,72 22,28" fill="#120e0a" stroke="#302518" stroke-width="1.4"/><polygon points="50,34 62,50 50,66 38,50" fill="none" stroke="#59462d" stroke-width="1.8" opacity="0.65"/><circle cx="50" cy="50" r="3" fill="#59462d" opacity="0.55"/></svg>`;
      default: {
        const st = { A: ['A','#f5a578'], K: ['K','#9cc9ff'], Q: ['Q','#89f0c2'], J: ['J','#ffe099'], T: ['10','#96ecef'] }[sym] || [sym,'#ffe6a3'];
        return `<svg viewBox="0 0 100 100"><polygon points="22,12 78,12 88,22 88,78 78,88 22,88 12,78 12,22" fill="#231c14" stroke="#9e742d" stroke-width="2.5"/><polygon points="26,18 74,18 82,26 82,74 74,82 26,82 18,74 18,26" fill="url(#gTab${sym})" stroke="${st[1]}" stroke-width="1.6"/><text x="50" y="64" text-anchor="middle" fill="#fff7e2" stroke="#1f1407" stroke-width="2.5" paint-order="stroke" font-family="Georgia,serif" font-weight="800" font-size="${sym === 'T' ? '36' : '44'}">${st[0]}</text></svg>`;
      }
    }
  }

  const SVG_CACHE = new Map();
  function getSymbolSVG(sym, wildMult = 1, duelMult = null) {
    const id = eraId();
    const key = `${id}|${sym}|${wildMult}|${duelMult || ''}`;
    let cached = SVG_CACHE.get(key);
    if (cached !== undefined) return cached;
    cached = id === 'egypt' ? getEgyptSymbolSVG(sym, wildMult) : E.getEraSymbolSVG(id, sym, wildMult, duelMult);
    if (SVG_CACHE.size > 420) SVG_CACHE.clear();
    SVG_CACHE.set(key, cached);
    return cached;
  }

  class CasinoAudio {
    constructor() { this.ctx = null; this.on = rootState.soundOn; this.vol = rootState.masterVol ?? 0.75; }
    unlock() {
      if (!this.ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.ctx = new AC(); }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    }
    setVolume(v) { this.vol = Math.max(0, Math.min(1, Number(v) || 0)); }
    t(f, d, type = 'sine', g = 0.14, delay = 0, fe = null) {
      if (!this.on || !this.ctx || this.vol <= 0.001) return;
      const now = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator(), gn = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, now);
      if (fe) o.frequency.exponentialRampToValueAtTime(Math.max(20, fe), now + d);
      gn.gain.setValueAtTime(0.0001, now);
      gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, g * 0.48 * this.vol), now + 0.008);
      gn.gain.exponentialRampToValueAtTime(0.0001, now + d);
      o.connect(gn); gn.connect(this.ctx.destination);
      o.start(now); o.stop(now + d + 0.02);
    }
    leverPull() { this.unlock(); this.t(210, 0.09, 'sawtooth', 0.11, 0, 120); this.t(380, 0.06, 'triangle', 0.1, 0.04, 520); }
    reelWhirrTick(activeCount = 5) { const f = 260 + activeCount * 28 + csprngInt(40); this.t(f, 0.024, 'triangle', 0.036, 0, f * 0.72); }
    reelStop(c, sp) {
      this.t(108 - c * 4, 0.12, 'triangle', 0.24, 0, 42);
      this.t(64 - c * 2, 0.09, 'sine', 0.18, 0, 34);
      if (sp) this.t(580 + c * 85, 0.26, 'sine', 0.21, 0.02);
    }
    cascadePop(step) { const f = 440 * Math.pow(1.12, Math.min(8, step)); this.t(f, 0.16, 'triangle', 0.18, 0, f * 1.35); this.t(f * 1.5, 0.14, 'sine', 0.13, 0.04); }
    lightningStrike(step = 1) {
      const pitch = Math.pow(1.09, Math.min(8, Math.max(0, step - 1)));
      this.t(1480 * pitch, 0.075, 'sawtooth', 0.15, 0, 320);
      this.t(2150 * pitch, 0.06, 'square', 0.075, 0.015, 780);
      this.t(96 * Math.min(1.35, pitch), 0.24, 'triangle', 0.22, 0.01, 42);
      this.t(520 * pitch, 0.16, 'sine', 0.12, 0.055, 740 * pitch);
    }
    lightningStorm() {
      if (!this.on || !this.ctx) return;
      this.t(1620, 0.09, 'sawtooth', 0.18, 0.0, 260);
      this.t(86, 0.42, 'triangle', 0.28, 0.02, 34);
      this.t(1940, 0.08, 'sawtooth', 0.16, 0.14, 340);
      this.t(110, 0.36, 'triangle', 0.24, 0.16, 40);
      this.t(2320, 0.09, 'square', 0.12, 0.28, 520);
      this.t(74, 0.52, 'triangle', 0.26, 0.30, 30);
    }
    oceanWave() {
      if (!this.on || !this.ctx) return;
      try {
        const sr = this.ctx.sampleRate;
        const dur = 0.85;
        const buf = this.ctx.createBuffer(1, Math.floor(sr * dur), sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        const now = this.ctx.currentTime;
        filter.frequency.setValueAtTime(180, now);
        filter.frequency.exponentialRampToValueAtTime(1150, now + 0.36);
        filter.frequency.exponentialRampToValueAtTime(240, now + dur);
        filter.Q.value = 1.4;
        const gn = this.ctx.createGain();
        gn.gain.setValueAtTime(0.001, now);
        gn.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.18 * this.vol), now + 0.32);
        gn.gain.exponentialRampToValueAtTime(0.001, now + dur);
        src.connect(filter); filter.connect(gn); gn.connect(this.ctx.destination);
        src.start(now); src.stop(now + dur + 0.02);
      } catch {}
      this.t(146.8, 0.48, 'sine', 0.16, 0.04, 196);
      this.t(293.7, 0.42, 'triangle', 0.12, 0.16, 440);
      this.t(587.3, 0.38, 'sine', 0.10, 0.26, 880);
    }
    cascadeLand() {
      this.t(165, 0.085, 'triangle', 0.13, 0, 68);
      this.t(410, 0.055, 'sine', 0.07, 0.015, 290);
    }
    duelClash() { this.t(820, 0.09, 'sawtooth', 0.16, 0, 240); this.t(1240, 0.14, 'triangle', 0.15, 0.03, 620); }
    arenaRoar() { this.t(92, 0.55, 'sawtooth', 0.18, 0, 58); this.t(220, 0.32, 'triangle', 0.16, 0.08, 330); this.t(440, 0.34, 'triangle', 0.14, 0.16, 554); this.t(1180, 0.16, 'sawtooth', 0.15, 0.22, 420); }
    imperialFanfare() { [293.7, 369.99, 440, 587.33, 739.99].forEach((f, i) => this.t(f, 0.36, 'triangle', 0.16, i * 0.07)); }
    chariotThunder() { this.t(110, 0.45, 'sawtooth', 0.16, 0, 68); [330, 440, 554, 659].forEach((f, i) => this.t(f, 0.24, 'triangle', 0.13, 0.06 + i * 0.055)); }
    auroraBlizzard() { this.t(185, 0.62, 'sine', 0.15, 0, 392); [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => this.t(f, 0.42, 'sine', 0.13, 0.05 + i * 0.075)); }
    bifrostBeam() { this.t(130.8, 0.52, 'triangle', 0.22, 0, 523.25); [392, 523.25, 659.25, 987.77, 1318.5].forEach((f, i) => this.t(f, 0.38, 'sine', 0.16, 0.04 + i * 0.06)); }
    yggdrasilBloom() { [261.6, 329.6, 392, 523.25, 659.25, 783.99].forEach((f, i) => this.t(f, 0.44, 'sine', 0.14, i * 0.065)); }
    solarEclipse() { this.t(82.4, 0.65, 'triangle', 0.22, 0, 123.5); [246.9, 329.6, 493.9, 659.25].forEach((f, i) => this.t(f, 0.46, 'sine', 0.14, 0.08 + i * 0.08)); }
    sandstormRush() { this.t(140, 0.55, 'sawtooth', 0.14, 0, 420); this.t(330, 0.45, 'triangle', 0.12, 0.1, 220); }
    frostBurst() { this.t(1180, 0.14, 'sine', 0.15, 0, 1860); this.t(740, 0.18, 'triangle', 0.12, 0.03, 1480); }
    dragonRoar() { this.t(76, 0.62, 'sawtooth', 0.22, 0, 44); this.t(196, 0.42, 'sawtooth', 0.14, 0.08, 128); this.t(520, 0.28, 'triangle', 0.12, 0.18, 280); }
    excaliburRing() { [329.6, 493.9, 659.25, 987.77, 1318.5].forEach((f, i) => this.t(f, 0.42, 'triangle', 0.15, i * 0.05)); }
    joustClash() { this.t(145, 0.26, 'sawtooth', 0.18, 0, 72); this.t(940, 0.16, 'triangle', 0.16, 0.04, 480); this.t(1420, 0.18, 'sine', 0.13, 0.07, 780); }
    mysteryFlip() { this.t(587.3, 0.12, 'triangle', 0.14, 0, 880); this.t(880, 0.16, 'sine', 0.12, 0.04, 1174.7); }
    suspenseBeat(stage, prog, kind) {
      const bf = (kind === 'orb' ? 118 : 136) * (1 + (stage - 1) * 0.14 + prog * 0.34);
      this.t(bf, 0.13, 'triangle', 0.22, 0, bf * 0.62);
      this.t((kind === 'orb' ? 540 : 660) * (1 + prog * 0.55), 0.14, 'sine', 0.12, 0.015);
    }
    nearMissSigh() { this.t(440, 0.26, 'sine', 0.12, 0, 210); }
    vesselShimmer() { this.t(480, 0.34, 'sine', 0.14, 0, 880); this.t(720, 0.34, 'triangle', 0.09, 0.04, 1180); }
    sealCrack() { this.t(190, 0.14, 'sawtooth', 0.16, 0, 82); this.t(784, 0.28, 'triangle', 0.18, 0.04); this.t(1046.5, 0.32, 'sine', 0.18, 0.1); }
    coinTick(p) { this.t(740 + p * 420, 0.045, 'triangle', 0.09); }
    win(tier, streak = 1) {
      const pitchShift = Math.pow(1.05, Math.min(8, Math.max(0, streak - 1)));
      const id = eraId();
      const scales = {
        egypt:      [329.6, 349.2, 415.3, 440.0, 523.3, 659.3, 830.6],
        greece:     [392.0, 440.0, 493.9, 554.4, 587.3, 739.9, 987.8],
        rome:       [293.7, 440.0, 587.3, 740.0, 880.0, 1174.7, 1480.0],
        norse:      [349.2, 415.3, 466.2, 523.3, 698.5, 932.3, 1046.5],
        camelot:    [293.7, 349.2, 440.0, 493.9, 587.3, 698.5, 880.0],
        industrial: [261.6, 329.6, 392.0, 493.9, 587.3, 784.0, 1046.5],
        wwii:       [349.2, 440.0, 523.3, 698.5, 880.0, 1046.5, 1396.9],
        apollo:     [261.6, 329.6, 370.0, 493.9, 587.3, 740.0, 1174.7],
        modern:     [293.7, 349.2, 440.0, 523.3, 659.3, 880.0, 1174.7],
      };
      const sc = scales[id] || scales.egypt;
      const notes = tier >= 2 ? sc : tier === 1 ? sc.slice(1, 6) : sc.slice(2, 5);
      const wave = id === 'industrial' || id === 'rome' ? 'sawtooth' : id === 'norse' ? 'sine' : 'triangle';
      notes.forEach((f, i) => {
        this.t(f * pitchShift, tier >= 2 ? 0.38 : tier === 1 ? 0.28 : 0.17, wave, tier >= 2 ? 0.16 : 0.14, i * 0.052);
      });
      if (tier >= 2) {
        this.t(sc[0] * 0.5, 0.55, 'triangle', 0.22, 0, sc[0] * 0.5);
        this.t(sc[sc.length - 1] * pitchShift, 0.52, 'sine', 0.17, notes.length * 0.052);
      }
    }
    pistonSlam() { this.t(96, 0.22, 'sawtooth', 0.26, 0, 38); this.t(420, 0.14, 'square', 0.12, 0.03, 180); this.t(860, 0.16, 'triangle', 0.11, 0.06, 520); }
    cruciblePour() { this.t(190, 0.34, 'triangle', 0.18, 0, 520); [587.3, 740, 880, 1174.7].forEach((f, i) => this.t(f, 0.2, 'sine', 0.14, 0.04 + i * 0.045)); }
    radarPing() { this.t(1320, 0.26, 'sine', 0.18, 0, 1320); this.t(1980, 0.22, 'sine', 0.1, 0.03, 1980); }
    artillerySalvo() { this.t(74, 0.36, 'sawtooth', 0.28, 0, 32); this.t(240, 0.18, 'triangle', 0.18, 0.04, 68); this.t(680, 0.14, 'sawtooth', 0.12, 0.08, 220); }
    safeDialClick() { this.t(920, 0.055, 'square', 0.11, 0, 540); this.t(1480, 0.08, 'triangle', 0.12, 0.035, 1120); }
    enigmaKey() { this.t(640, 0.05, 'triangle', 0.13, 0, 480); this.t(1180, 0.11, 'sine', 0.14, 0.04, 1560); }
    telemetryBeep() { this.t(2525, 0.09, 'sine', 0.14, 0, 2525); this.t(2475, 0.07, 'sine', 0.1, 0.12, 2475); }
    laserZap() { this.t(1680, 0.18, 'sawtooth', 0.14, 0, 420); this.t(980, 0.22, 'sine', 0.13, 0.02, 2240); }
    rocketRumble() { this.t(68, 0.65, 'sawtooth', 0.24, 0, 42); this.t(110, 0.55, 'triangle', 0.2, 0.06, 74); this.t(2525, 0.11, 'sine', 0.11, 0.02, 2525); }
    wheelTick(pitch = 1) { this.t(880 * pitch, 0.032, 'triangle', 0.14, 0, 420 * pitch); this.t(1560 * pitch, 0.022, 'sine', 0.07, 0.008, 980 * pitch); }
    enigmaClack() { this.t(520, 0.045, 'square', 0.12, 0, 260); this.t(1340, 0.06, 'triangle', 0.11, 0.025, 1680); }
    thrusterBurst() { this.t(92, 0.28, 'sawtooth', 0.22, 0, 54); this.t(185, 0.22, 'triangle', 0.16, 0.03, 120); }
    stepperNudge() { this.t(520, 0.055, 'square', 0.12, 0, 740); this.t(1040, 0.09, 'sine', 0.11, 0.035, 1320); }
    elevatorDing() { this.t(1046.5, 0.22, 'sine', 0.18, 0, 1046.5); this.t(1568.0, 0.34, 'triangle', 0.14, 0.05, 1568.0); }
    ipoBell() { [880, 1318.5, 1760, 2637].forEach((f, i) => this.t(f, 0.52 - i * 0.07, 'sine', 0.18 - i * 0.025, i * 0.04)); }
    cardSlide() { this.t(380, 0.06, 'triangle', 0.10, 0, 190); this.t(980, 0.04, 'sine', 0.06, 0.01, 520); }
    cardFlip() { this.t(520, 0.05, 'triangle', 0.12, 0, 880); this.t(1240, 0.05, 'sine', 0.08, 0.02, 740); }
    chipClink() { this.t(1880, 0.04, 'sine', 0.11, 0, 2460); this.t(2940, 0.05, 'triangle', 0.07, 0.015, 2220); }
    blackjackFanfare() { [523.3, 659.3, 784.0, 1046.5, 1318.5].forEach((f, i) => this.t(f, 0.34, 'triangle', 0.18, i * 0.055)); }
    tableLose() { [293.7, 246.9, 196.0].forEach((f, i) => this.t(f, 0.19, 'triangle', 0.13, i * 0.06)); }
    vesselPop() { this.t(115, 0.36, 'triangle', 0.26, 0, 52); [523, 659, 784, 1046, 1318].forEach((f, i) => this.t(f, 0.32, 'sine', 0.18, 0.03 + i * 0.045)); }
    upgrade() { this.t(523.25, 0.11, 'triangle', 0.16, 0); this.t(783.99, 0.16, 'sine', 0.16, 0.06); }
    scarab() { [659, 880, 1174, 1568].forEach((f, i) => this.t(f, 0.22, 'sine', 0.18, i * 0.045)); }
    ascend() { [130, 196, 261, 392, 523, 784, 1046, 1318].forEach((f, i) => this.t(f, 0.56, 'triangle', 0.19, i * 0.065)); }
  }
  const sfx = new CasinoAudio();

  /* =========================================================================
     4. DOM REFERENCES & LIVE RUNTIME STATE
     ========================================================================= */
  const $ = (id) => document.getElementById(id);

  const dom = {
    app: $('app'), sanctumHeaderSub: $('sanctumHeaderSub'),
    eraBtns: { egypt: $('eraBtnEgypt'), greece: $('eraBtnGreece'), rome: $('eraBtnRome'), norse: $('eraBtnNorse'), camelot: $('eraBtnCamelot'), industrial: $('eraBtnIndustrial'), wwii: $('eraBtnWwii'), apollo: $('eraBtnApollo'), modern: $('eraBtnModern') },
    eraSubs: { egypt: $('eraSubEgypt'), greece: $('eraSubGreece'), rome: $('eraSubRome'), norse: $('eraSubNorse'), camelot: $('eraSubCamelot'), industrial: $('eraSubIndustrial'), wwii: $('eraSubWwii'), apollo: $('eraSubApollo'), modern: $('eraSubModern') },
    eraBtnBlackjack: $('eraBtnBlackjack'), eraSubBlackjack: $('eraSubBlackjack'),
    bjWorkspace: $('blackjackWorkspace'), bjCabinet: $('bjCabinet'),
    bjChipsVal: $('bjChipsVal'), bjChipsSub: $('bjChipsSub'),
    bjTableNameVal: $('bjTableNameVal'), bjTableLimitsLbl: $('bjTableLimitsLbl'),
    bjStreakVal: $('bjStreakVal'), bjStreakMultLbl: $('bjStreakMultLbl'),
    bjShoeVal: $('bjShoeVal'), bjCrownVal: $('bjCrownVal'),
    bjTableTag: $('bjTableTag'), bjShoePill: $('bjShoePill'),
    bjDealerTotal: $('bjDealerTotal'), bjDealerCards: $('bjDealerCards'),
    bjBannerMsg: $('bjBannerMsg'), bjSideBetMsg: $('bjSideBetMsg'),
    bjPlayerHands: $('bjPlayerHands'),
    bjInsuranceBar: $('bjInsuranceBar'), bjInsuranceTxt: $('bjInsuranceTxt'), bjInsYesBtn: $('bjInsYesBtn'), bjInsNoBtn: $('bjInsNoBtn'),
    bjBetControls: $('bjBetControls'), bjChipRack: $('bjChipRack'),
    bjSpotMainVal: $('bjSpotMainVal'), bjSpotPpVal: $('bjSpotPpVal'), bjSpot213Val: $('bjSpot213Val'),
    bjClearBetBtn: $('bjClearBetBtn'), bjRebetBtn: $('bjRebetBtn'), bjDoubleBetBtn: $('bjDoubleBetBtn'), bjMaxBetBtn: $('bjMaxBetBtn'), bjDealBtn: $('bjDealBtn'),
    bjRebuyBar: $('bjRebuyBar'), bjRebuyBtn: $('bjRebuyBtn'),
    bjActionControls: $('bjActionControls'), bjHitBtn: $('bjHitBtn'), bjStandBtn: $('bjStandBtn'), bjDoubleBtn: $('bjDoubleBtn'), bjSplitBtn: $('bjSplitBtn'), bjSurrenderBtn: $('bjSurrenderBtn'),
    bjResultControls: $('bjResultControls'), bjRebetDealBtn: $('bjRebetDealBtn'), bjNewBetBtn: $('bjNewBetBtn'),
    bjBankCount: $('bjBankCount'), bjBankDesc: $('bjBankDesc'), bjBankFill: $('bjBankFill'), bjBankProgTxt: $('bjBankProgTxt'), bjBankBreakBtn: $('bjBankBreakBtn'),
    bjTablesList: $('bjTablesList'), bjFeltsGrid: $('bjFeltsGrid'), bjBacksGrid: $('bjBacksGrid'),
    bjMasteryTotalVal: $('bjMasteryTotalVal'), bjMasteryLedger: $('bjMasteryLedger'),
    bjStatsGrid: $('bjStatsGrid'), bjHallOfFame: $('bjHallOfFame'),
    bjMobileNav: $('bjMobileNav'),
    btnFastBonus: $('btnFastBonus'), btnFxMode: $('btnFxMode'), btnNotation: $('btnNotation'), btnSound: $('btnSound'),
    rngMasterVol: $('rngMasterVol'), masterVolVal: $('masterVolVal'),
    nextUnlockBar: $('nextUnlockBar'), nextUnlockLabel: $('nextUnlockLabel'), nextUnlockPct: $('nextUnlockPct'), nextUnlockFill: $('nextUnlockFill'),
    btnAutoClaimBounty: $('btnAutoClaimBounty'), btnAutoBuyUpg: $('btnAutoBuyUpg'), btnAutoPlaceAllCraft: $('btnAutoPlaceAllCraft'),
    pantheonFilterBar: $('pantheonFilterBar'), hallOfFameList: $('hallOfFameList'), btnCopySaveCode: $('btnCopySaveCode'),
    eraMasterySummary: $('eraMasterySummary'), cabinetSkinsGrid: $('cabinetSkinsGrid'),
    currencyLabel: $('currencyLabel'), shardsLabel: $('shardsLabel'),
    creditsVal: $('creditsVal'), cpsVal: $('cpsVal'), stakeVal: $('stakeVal'), wildMultLbl: $('wildMultLbl'),
    prestigeTierVal: $('prestigeTierVal'), prestigeProgLbl: $('prestigeProgLbl'),
    shardsVal: $('shardsVal'), shardMultLbl: $('shardMultLbl'),

    jackpotStrip: $('jackpotStrip'),
    jpCards: { SUPER: $('jpCardSUPER'), GRAND: $('jpCardGRAND'), MAJOR: $('jpCardMAJOR'), MINOR: $('jpCardMINOR'), MINI: $('jpCardMINI') },
    jpVals:  { SUPER: $('jpValSUPER'),  GRAND: $('jpValGRAND'),  MAJOR: $('jpValMAJOR'),  MINOR: $('jpValMINOR'),  MINI: $('jpValMINI') },

    vesselsStrip: $('vesselsStrip'),
    vessels: { B: $('vesselB'), G: $('vesselG'), R: $('vesselR') },
    vTitles: { B: $('vTitleB'), G: $('vTitleG'), R: $('vTitleR') },
    vBadges: { B: $('vBadgeB'), G: $('vBadgeG'), R: $('vBadgeR') },
    vSubs:   { B: $('vSubB'),   G: $('vSubG'),   R: $('vSubR') },

    cabinetOuter: $('cabinetOuter'), eraAmbience: $('eraAmbience'), cabinetEventFx: $('cabinetEventFx'),
    modeBadge: $('modeBadge'), cascadeMultPill: $('cascadeMultPill'), modeInfo: $('modeInfo'), modeRight: $('modeRight'),
    reelsViewport: $('reelsViewport'), fxOverlaySvg: $('fxOverlaySvg'), suspenseBanner: $('suspenseBanner'),
    symPopover: $('symPopover'),
    reelCols: [0, 1, 2, 3, 4, 5].map((i) => $('reelCol' + i)),
    reelTracks: [0, 1, 2, 3, 4, 5].map((i) => $('reelTrack' + i)),
    suspBadges: [0, 1, 2, 3, 4, 5].map((i) => $('suspBadge' + i)),
    vaultOverlay: $('vaultOverlay'),
    cabinetOverlay: $('cabinetOverlay'), overlayCard: $('overlayCard'),
    ovKicker: $('ovKicker'), ovTitle: $('ovTitle'), ovAmount: $('ovAmount'), ovSub: $('ovSub'),
    ovCustomArea: $('ovCustomArea'), ovBtn: $('ovBtn'),
    winCalloutBar: $('winCalloutBar'), winTallyNum: $('winTallyNum'),
    winTickerMsg: $('winTickerMsg'), winTickerStops: $('winTickerStops'),

    patronBar: $('patronBar'), patronGodList: $('patronGodList'), patronPassiveReadout: $('patronPassiveReadout'),
    btnPatronActive: $('btnPatronActive'), patronActiveTitle: $('patronActiveTitle'), patronActiveTimer: $('patronActiveTimer'),
    volStatusTitle: $('volStatusTitle'), totalMultReadout: $('totalMultReadout'),
    chipStreak: $('chipStreak'), chipTrophy: $('chipTrophy'), chipTribute: $('chipTribute'),
    chipPatronActive: $('chipPatronActive'),
    chipBountyBuff: $('chipBountyBuff'), chipGoldenBuff: $('chipGoldenBuff'), chipResonance: $('chipResonance'),
    smartStopsRow: $('smartStopsRow'), stopBonus: $('stopBonus'), stopBigWin: $('stopBigWin'), stopPrestige: $('stopPrestige'),
    btnVolMedium: $('btnVolMedium'), btnVolHigh: $('btnVolHigh'), btnVolExtreme: $('btnVolExtreme'),
    btnAutoToggle: $('btnAutoToggle'), autoBtnSub: $('autoBtnSub'),
    btnSpin: $('btnSpin'), spinBtnLabel: $('spinBtnLabel'), spinBtnSub: $('spinBtnSub'),

    tabUpgradesBtn: $('tabUpgradesBtn'), dotUpgrades: $('dotUpgrades'),
    tabCraftBtn: $('tabCraftBtn'), dotCraft: $('dotCraft'),
    tabPrestigeBtn: $('tabPrestigeBtn'), dotPrestige: $('dotPrestige'),
    tabPantheonBtn: $('tabPantheonBtn'), dotPantheon: $('dotPantheon'),

    bountyCard: $('bountyCard'), bountyReward: $('bountyReward'), bountyTitle: $('bountyTitle'),
    bountyFill: $('bountyFill'), bountyProgText: $('bountyProgText'), btnClaimBounty: $('btnClaimBounty'),
    btnBuyAllAff: $('btnBuyAllAff'), upgradeList: $('upgradeList'),

    volCardMedium: $('volCardMedium'), volCardHigh: $('volCardHigh'), volCardExtreme: $('volCardExtreme'),
    volExtremeBadge: $('volExtremeBadge'), craftBody: $('craftBody'),

    eraWonderBanner: $('eraWonderBanner'),
    ascTierHeading: $('ascTierHeading'), ascPendingBadge: $('ascPendingBadge'),
    ascNextUnlockBox: $('ascNextUnlockBox'),
    gateCreditsRow: $('gateCreditsRow'), gateCreditsVal: $('gateCreditsVal'), ascProgFill: $('ascProgFill'),
    gateFeatRow: $('gateFeatRow'), gateFeatLabel: $('gateFeatLabel'), gateFeatVal: $('gateFeatVal'), ascFeatFill: $('ascFeatFill'),
    btnAscend: $('btnAscend'), prestigeLadder: $('prestigeLadder'),
    masteryRelicsSection: $('masteryRelicsSection'), solarRelicsList: $('solarRelicsList'),
    sanctumList: $('sanctumList'), astralList: $('astralList'),

    pantheonPtsVal: $('pantheonPtsVal'), wondersList: $('wondersList'), pantheonTree: $('pantheonTree'),

    mLiveRtp: $('mLiveRtp'), mEvSpin: $('mEvSpin'), mHrOddsLbl: $('mHrOddsLbl'), mHrOdds: $('mHrOdds'),
    mFsOddsLbl: $('mFsOddsLbl'), mFsOdds: $('mFsOdds'), mTopColHdr: $('mTopColHdr'), mOrbColHdr: $('mOrbColHdr'),
    mStripBody: $('mStripBody'), btnRunVerify: $('btnRunVerify'), mcVerifyStatus: $('mcVerifyStatus'), mcVerifyOut: $('mcVerifyOut'),

    subStatsBtn: $('subStatsBtn'), subTrophiesBtn: $('subTrophiesBtn'),
    subStatsView: $('subStatsView'), subTrophiesView: $('subTrophiesView'), trophySubBadge: $('trophySubBadge'),
    trophyCount: $('trophyCount'), trophyBonusVal: $('trophyBonusVal'), trophyGrid: $('trophyGrid'),
    stLifetime: $('stLifetime'), stRun: $('stRun'), stSpins: $('stSpins'), stStreak: $('stStreak'),
    stBigWins: $('stBigWins'), stPops: $('stPops'), stVaults: $('stVaults'), stBounties: $('stBounties'),
    stBiggest: $('stBiggest'), stAsc: $('stAsc'),
    sessionChartSvg: $('sessionChartSvg'), sessionRateSub: $('sessionRateSub'), bigHitsList: $('bigHitsList'),
    btnExportSave: $('btnExportSave'), btnHardReset: $('btnHardReset'),

    offlineModal: $('offlineModal'), offTime: $('offTime'), offEarned: $('offEarned'),
    offDetail: $('offDetail'), btnClaimOffline: $('btnClaimOffline'), toastStack: $('toastStack'),

    btnMobileSettings: $('btnMobileSettings'), topActionsDrawer: $('topActionsDrawer'),
    btnDesktopSpeed: $('btnDesktopSpeed'), speedDialsPanel: $('speedDialsPanel'),
    rngSpinSpeed: $('rngSpinSpeed'), rngBonusSpeed: $('rngBonusSpeed'),
    spinSpeedVal: $('spinSpeedVal'), bonusSpeedVal: $('bonusSpeedVal'),
    btnWakeLock: $('btnWakeLock'), btnMobileSwipes: $('btnMobileSwipes'), btnReloadApp: $('btnReloadApp'),
    mobileBonusBanner: $('mobileBonusBanner'), mobileBonusText: $('mobileBonusText'), mobileBonusCta: $('mobileBonusCta'),
    btnMobileControlsToggle: $('btnMobileControlsToggle'), mctSummary: $('mctSummary'), mctChevron: $('mctChevron'),
    workspaceGrid: document.querySelector('.workspace-grid'),
    leftPane: document.querySelector('.left-pane'),
    rightPane: document.querySelector('.right-pane'),
    playBountyPill: $('playBountyPill'), playBountyText: $('playBountyText'), playBountyReward: $('playBountyReward'),
    mobileBottomBar: $('mobileBottomBar'), mobileNavBar: $('mobileNavBar'),
    mobBtnAuto: $('mobBtnAuto'), mobAutoSub: $('mobAutoSub'),
    mobBtnPatron: $('mobBtnPatron'), mobPatronTitle: $('mobPatronTitle'), mobPatronTimer: $('mobPatronTimer'),
    mobBtnSpin: $('mobBtnSpin'), mobSpinLabel: $('mobSpinLabel'), mobSpinSub: $('mobSpinSub'),
    mobDotUpgrades: $('mobDotUpgrades'), mobDotCraft: $('mobDotCraft'),
    mobDotPrestige: $('mobDotPrestige'), mobDotPantheon: $('mobDotPantheon'),
    subMathBtnMobile: $('subMathBtnMobile'), btnMobileBackStats: $('btnMobileBackStats'),
  };

  function makeInitialGridForEra(id) {
    if (id === 'greece') {
      return [
        ['LYRE', 'ZEUS', 'HELM', 'LAUREL'],
        ['ATHENA', 'W_G', 'AMPHORA', 'PEGASUS'],
        ['POSEIDON', 'ZEUS', 'LYRE', 'OMEGA'],
        ['PEGASUS', 'W_G', 'ATHENA', 'HELM'],
        ['AMPHORA', 'ZEUS', 'POSEIDON', 'LAUREL'],
        ['HELM', 'LYRE', 'ATHENA', 'OMEGA'],
      ];
    }
    if (id === 'rome') {
      return [
        ['SHIELD', 'CAESAR', 'CHARIOT', 'SWORD'],
        ['GLAD', 'W_R', 'LION', 'WREATH'],
        ['EAGLE', 'CAESAR', 'SHIELD', 'COIN_LOW'],
        ['LION', 'W_R', 'GLAD', 'SWORD'],
        ['CHARIOT', 'CAESAR', 'EAGLE', 'WREATH'],
      ];
    }
    if (id === 'camelot') {
      return [
        ['CASTLE', 'ARTHUR', 'LONGBOW', 'ROSE'],
        ['DRAGON', 'W_C', 'MERLIN', 'CROWN'],
        ['KNIGHT', 'MYSTERY', 'GRAIL', 'CASTLE'],
        ['MERLIN', 'W_C', 'ARTHUR', 'LONGBOW'],
        ['GRAIL', 'DRAGON', 'KNIGHT', 'CROWN'],
      ];
    }
    if (id === 'industrial') {
      return [
        ['ANVIL', 'LOCO', 'POCKETWATCH', 'LAMP', 'WRENCH'],
        ['FACTORY', 'W_I', 'AIRSHIP', 'TOPHAT', 'ANVIL'],
        ['DYNAMO', 'LOCO', 'GEAR_MULT', 'POCKETWATCH', 'LAMP'],
        ['AIRSHIP', 'W_I', 'FACTORY', 'TOPHAT', 'WRENCH'],
        ['TOPHAT', 'LOCO', 'DYNAMO', 'ANVIL', 'LAMP'],
        ['POCKETWATCH', 'FACTORY', 'AIRSHIP', 'WRENCH', 'DYNAMO'],
      ];
    }
    if (id === 'wwii') {
      return [
        ['COMPASS', 'SPITFIRE', 'RADIO', 'DOG_TAGS'],
        ['BATTLESHIP', 'W_W', 'RADAR', 'MEDAL'],
        ['SHERMAN', 'SPITFIRE', 'ENIGMA', 'COMPASS'],
        ['RADAR', 'W_W', 'BATTLESHIP', 'RADIO'],
        ['ENIGMA', 'SHERMAN', 'MEDAL', 'DOG_TAGS'],
      ];
    }
    if (id === 'apollo') {
      return [
        ['CONSOLE', 'SATURN', 'HELMET', 'PATCH'],
        ['LANDER', 'W_A', 'SATELLITE', 'ROVER'],
        ['ASTRONAUT', 'SATURN', 'SPLIT_BOOST', 'CAPSULE'],
        ['SATELLITE', 'W_A', 'LANDER', 'HELMET'],
        ['ROVER', 'ASTRONAUT', 'SATURN', 'PATCH'],
      ];
    }
    if (id === 'modern') {
      return [
        ['SUPERCAR', 'QUANTUM', 'PHONE'],
        ['VR_HEAD', 'W_M', 'DRONE'],
        ['QUANTUM', 'DISH', 'FIBER'],
      ];
    }
    if (id === 'norse') {
      return [
        ['RUNE_F', 'ODIN', 'VALKYRIE', 'AXE', 'RUNE_U'],
        ['THOR', 'W_N', 'WOLF', 'HELM_N', 'RUNE_T'],
        ['RAVEN', 'ODIN', 'MJOLNIR', 'RUNE_A', 'SHIELD_N'],
        ['WOLF', 'W_N', 'THOR', 'AXE', 'RUNE_F'],
        ['VALKYRIE', 'ODIN', 'RAVEN', 'RUNE_U', 'HELM_N'],
        ['MJOLNIR', 'THOR', 'SHIELD_N', 'RUNE_T', 'RUNE_A'],
      ];
    }
    return [
      ['A', 'SUN', 'ANK'],
      ['ANU', 'W', 'PHX'],
      ['K', 'SUN', 'Q'],
      ['ANK', 'W', 'A'],
      ['PHX', 'SUN', 'K'],
    ];
  }

  const runtime = {
    phase: 'IDLE',
    slamBoost: 1,
    hotStreak: 0,
    bountyBuffUntil: 0,
    goldenBuffUntil: 0,
    resonanceBuffUntil: 0,
    patronActiveUntil: 0,
    patronCooldownUntil: 0,
    patronActiveKind: null,
    patronActiveGodId: null,
    activeFeatureMask: 0,
    activeRuneSpots: null,
    wasPrestigeReady: false,
    sessionPoints: [],
    lastChartSampleAt: 0,
    displayCredits: state.credits,
    currentGrid: makeInitialGridForEra(rootState.activeEra),
    recentEarnings: [],
    activeTab: 'paneUpgrades',
    statsSubTab: 'stats',
    mcRunning: false,
    lastSpinEndAt: 0,
    lastSaveAt: performance.now(),
    lastTickAt: performance.now(),
    overlayResolver: null,
    overlayTimer: null,
    overlayAllowBackdrop: true,
    nextScarabAt: performance.now() + 45000,
    activeScarabEl: null,
    ascConfirmUntil: 0,
    resetConfirmUntil: 0,
    pendingOfflineCredits: 0,
    countUpToken: 0,
    runToken: 0,
    abortRejectors: new Set(),
  };

  /* =========================================================================
     5. ROLLING BALANCE HUD, VISUAL FX, TROPHIES & TEMPLE BOUNTIES
     ========================================================================= */
  function makeRunAbortedError() {
    const err = new Error('Run aborted for Prestige');
    err.name = 'RunAbortedError';
    return err;
  }

  function abortablePromise(executor) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const onAbort = (err) => {
        if (settled) return;
        settled = true;
        runtime.abortRejectors.delete(onAbort);
        reject(err);
      };
      runtime.abortRejectors.add(onAbort);
      const safeResolve = (v) => {
        if (settled) return;
        settled = true;
        runtime.abortRejectors.delete(onAbort);
        resolve(v);
      };
      const safeReject = (e) => {
        if (settled) return;
        settled = true;
        runtime.abortRejectors.delete(onAbort);
        reject(e);
      };
      executor(safeResolve, safeReject, () => settled);
    });
  }

  function getBonusMode() {
    const m = rootState.bonusMode || 'interactive';
    if (m === 'fast' && !isFastBonusUnlocked()) return 'interactive';
    return (m === 'autoWatch' || m === 'fast') ? m : 'interactive';
  }
  function syncFastBonusFlag() {
    state.fastBonusOn = (getBonusMode() === 'fast');
  }

  function cleanupTransientFx() {
    document.querySelectorAll('.flying-orb, .flying-orb-trail, .bonus-curtain, .hold-era-fx, .hold-link-svg, .hold-val-pop, .grid-win-popup').forEach((el) => el.remove());
    document.querySelectorAll('.bonus-pop-source').forEach((el) => el.classList.remove('bonus-pop-source'));
    if (dom.vessels) {
      for (const k of ['B', 'G', 'R']) {
        if (dom.vessels[k]) dom.vessels[k].classList.remove('vessel-shimmer', 'vessel-burst-pop', 'vessel-feed');
      }
    }
  }

  function abortActiveSpinOrBonus() {
    runtime.runToken = (runtime.runToken || 0) + 1;
    runtime.countUpToken = (runtime.countUpToken || 0) + 1;
    const toReject = Array.from(runtime.abortRejectors);
    runtime.abortRejectors.clear();
    const abortErr = makeRunAbortedError();
    for (const fn of toReject) { try { fn(abortErr); } catch {} }
    if (runtime.overlayTimer) { clearTimeout(runtime.overlayTimer); runtime.overlayTimer = null; }
    runtime.overlayResolver = null;
    if (dom.cabinetOverlay) dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    if (dom.ovCustomArea) dom.ovCustomArea.innerHTML = '';
    if (dom.ovBtn) dom.ovBtn.style.display = 'inline-block';
    if (dom.vaultOverlay) {
      dom.vaultOverlay.classList.remove('active');
      dom.vaultOverlay.innerHTML = '';
    }
    if (dom.cabinetOuter) dom.cabinetOuter.classList.remove('vault-active');
    if (dom.cabinetEventFx) {
      dom.cabinetEventFx.className = 'cabinet-event-fx';
      dom.cabinetEventFx.innerHTML = '';
    }
    cleanupTransientFx();
    clearSuspenseVisuals();
    clearFxOverlay();
    hideCascadeMultPill();
    clearMobileBonusBanner();
    runtime.activeFeatureMask = 0;
    runtime.activeRuneSpots = null;
    runtime.pendingVolatility = null;
    runtime.phase = 'IDLE';
  }

  function sleep(ms) {
    return new Promise((resolve, reject) => {
      const onAbort = (err) => {
        clearTimeout(tid);
        runtime.abortRejectors.delete(onAbort);
        reject(err);
      };
      const tid = setTimeout(() => {
        runtime.abortRejectors.delete(onAbort);
        resolve();
      }, ms);
      runtime.abortRejectors.add(onAbort);
    });
  }
  function getCellHeight() {
    const col = dom.reelCols[0];
    const rows = eraMeta().rows;
    return col && col.clientHeight ? col.clientHeight / rows : (rows === 5 ? 68 : rows === 4 ? 88 : 124);
  }
  function getViewportCenter() {
    const r = dom.reelsViewport.getBoundingClientRect();
    return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.45 };
  }

  function setText(el, str) {
    if (el && el.textContent !== str) el.textContent = str;
  }

  let rollingCreditsRaf = 0;
  function requestRollingCreditsUpdate() {
    if (document.hidden) {
      runtime.displayCredits = state.credits;
      setText(dom.creditsVal, fmtNum(runtime.displayCredits));
      return;
    }
    if (Math.abs(state.credits - runtime.displayCredits) < 0.05) {
      runtime.displayCredits = state.credits;
      setText(dom.creditsVal, fmtNum(runtime.displayCredits));
      return;
    }
    if (rollingCreditsRaf) return;
    function step() {
      rollingCreditsRaf = 0;
      const diff = state.credits - runtime.displayCredits;
      if (Math.abs(diff) < 0.05 || document.hidden) {
        runtime.displayCredits = state.credits;
        setText(dom.creditsVal, fmtNum(runtime.displayCredits));
        return;
      }
      runtime.displayCredits += diff * 0.24;
      setText(dom.creditsVal, fmtNum(runtime.displayCredits));
      rollingCreditsRaf = requestAnimationFrame(step);
    }
    rollingCreditsRaf = requestAnimationFrame(step);
  }

  function startRollingCreditsLoop() {
    runtime.displayCredits = state.credits;
    setText(dom.creditsVal, fmtNum(runtime.displayCredits));
  }

  function applyFxModeUI() {
    const low = Boolean(rootState.lowFx);
    if (dom.app) dom.app.classList.toggle('low-fx', low);
    if (dom.btnFxMode) {
      dom.btnFxMode.textContent = low ? 'FX: Low' : 'FX: Full';
      dom.btnFxMode.classList.toggle('active', !low);
    }
  }

  let activeFxParticles = 0;
  function getParticleBudget() {
    return rootState.lowFx ? 10 : 48;
  }

  function spawnFloatPopup(x, y, text, cls = '') {
    if (document.hidden) return;
    const el = document.createElement('div');
    el.className = 'float-popup' + (cls ? ' ' + cls : '');
    el.textContent = text;
    el.style.left = `${x + (csprngInt(32) - 16)}px`;
    el.style.top = `${y + (csprngInt(16) - 8)}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1160);
  }

  function spawnParticleBurst(x, y, color = '#ffe07d', count = 12) {
    if (document.hidden) return;
    const cap = Math.min(rootState.lowFx ? Math.ceil(count * 0.35) : count, Math.max(0, getParticleBudget() - activeFxParticles));
    for (let i = 0; i < cap; i++) {
      activeFxParticles++;
      const p = document.createElement('div');
      p.className = 'burst-particle';
      p.style.left = `${x}px`; p.style.top = `${y}px`;
      p.style.background = color;
      if (!rootState.lowFx) p.style.boxShadow = `0 0 8px ${color}`;
      const angle = (csprngInt(360) * Math.PI) / 180;
      const dist = 36 + csprngInt(80);
      document.body.appendChild(p);
      requestAnimationFrame(() => {
        p.style.transform = `translate(${(Math.cos(angle) * dist).toFixed(1)}px, ${(Math.sin(angle) * dist - 14).toFixed(1)}px) scale(0.25)`;
        p.style.opacity = '0';
      });
      setTimeout(() => { p.remove(); activeFxParticles = Math.max(0, activeFxParticles - 1); }, 740);
    }
  }

  function spawnCoinShower(count = 26) {
    if (document.hidden) return;
    const desired = rootState.lowFx ? Math.min(8, Math.ceil(count * 0.25)) : count;
    const cap = Math.min(desired, Math.max(0, getParticleBudget() - activeFxParticles));
    if (cap <= 0) return;
    const pt = getViewportCenter();
    for (let i = 0; i < cap; i++) {
      activeFxParticles++;
      const c = document.createElement('div');
      c.className = 'coin-particle';
      const sx = pt.x + (csprngInt(160) - 80), sy = pt.y + (csprngInt(40) - 20);
      c.style.left = `${sx}px`; c.style.top = `${sy}px`;
      document.body.appendChild(c);
      const dx = (csprngInt(360) - 180), dy = -120 - csprngInt(140), fallY = 140 + csprngInt(160), delay = csprngInt(240);
      setTimeout(() => {
        c.style.transform = `translate(${dx}px, ${dy}px) rotate(${csprngInt(360)}deg) scale(1.1)`;
        setTimeout(() => {
          c.style.transform = `translate(${(dx * 1.25).toFixed(0)}px, ${fallY}px) rotate(${360 + csprngInt(360)}deg) scale(0.5)`;
          c.style.opacity = '0';
        }, 320);
      }, delay);
      setTimeout(() => { c.remove(); activeFxParticles = Math.max(0, activeFxParticles - 1); }, delay + 1020);
    }
  }

  function triggerCabinetShake() {
    if (rootState.lowFx || document.hidden) return;
    dom.cabinetOuter.classList.remove('cabinet-shake');
    void dom.cabinetOuter.offsetWidth;
    dom.cabinetOuter.classList.add('cabinet-shake');
    setTimeout(() => dom.cabinetOuter.classList.remove('cabinet-shake'), 400);
  }

  function showToast(title, body = '') {
    const isMob = window.innerWidth <= 820;
    const maxToasts = isMob ? 1 : 4;
    while (dom.toastStack.children.length >= maxToasts) dom.toastStack.firstChild.remove();
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.innerHTML = `<strong style="color:#ffe89e;">${title}</strong>${body ? `<div style="margin-top:2px;color:#d6c3a1;">${body}</div>` : ''}`;
    el.addEventListener('click', () => el.remove());
    dom.toastStack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0'; el.style.transition = 'opacity 0.22s';
      setTimeout(() => el.remove(), 230);
    }, isMob ? 2600 : 3800);
  }

  function animateWinCountUp(targetAmount, durationMs = 580) {
    const tok = ++runtime.countUpToken;
    if (targetAmount <= 0) {
      dom.winTallyNum.textContent = '0';
      dom.winCalloutBar.classList.remove('has-win');
      return Promise.resolve();
    }
    const effDur = Math.max(120, Math.round(durationMs / getActiveSpinSpeed()));
    dom.winCalloutBar.classList.add('has-win');
    const start = performance.now();
    let lastTick = 0;
    return new Promise((resolve) => {
      function step(now) {
        if (tok !== runtime.countUpToken) { resolve(); return; }
        const t = Math.min(1, (now - start) / effDur);
        const eased = 1 - Math.pow(1 - t, 3);
        dom.winTallyNum.textContent = `+${fmtNum(targetAmount * eased)}`;
        if (now - lastTick > 75 && t < 0.96) { lastTick = now; sfx.coinTick(t); }
        if (t < 1) requestAnimationFrame(step);
        else { dom.winTallyNum.textContent = `+${fmtNum(targetAmount)}`; resolve(); }
      }
      requestAnimationFrame(step);
    });
  }

  function awardCredits(amount, opts = {}) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    state.credits += amount;
    state.runCredits += amount;
    state.lifetimeCredits += amount;
    if (!opts.skipBiggest && amount > state.stats.biggestWin) state.stats.biggestWin = amount;
    runtime.recentEarnings.push({ t: performance.now(), amt: amount });
    if (opts.popup) {
      const pt = opts.x != null ? { x: opts.x, y: opts.y } : getViewportCenter();
      spawnFloatPopup(pt.x, pt.y, opts.popupText || `+${fmtNum(amount)}`, opts.popupCls || '');
    }
    requestRollingCreditsUpdate();
    checkTrophies();
  }

  function checkTrophies() {
    let unlockedAny = false;
    for (const t of TROPHY_DEFS) {
      if (!rootState.trophies[t.id] && t.check(state)) {
        rootState.trophies[t.id] = true;
        unlockedAny = true;
        showToast(`Trophy Unlocked: ${t.name}`, `${t.desc} (+4% All-Era Permanent Bonus!)`);
        sfx.upgrade();
      }
    }
    if (unlockedAny) { renderTrophies(); updateHud(); }
  }

  /* =========================================================================
     6. ERA-AWARE ACTIVE TEMPLE BOUNTIES
     ========================================================================= */
  function getActiveBountyDef() {
    const pool = eraCfg().bounties;
    let def = pool.find((b) => b.id === state.bounty?.id);
    if (!def || def.minP > state.ascensions) {
      const eligible = pool.filter((b) => b.minP <= state.ascensions);
      def = eligible[0] || pool[0];
      state.bounty = { id: def.id, prog: 0 };
    }
    return def;
  }

  function getBountyCreditReward(def) {
    const refWays = LIVE_MATH ? (LIVE_MATH.refBaseWays || LIVE_MATH.baseWays || 0.38) : 0.38;
    const baseEv = getStakeBase() * getGlobalPermMult() * refWays;
    const mult = Math.max(4, Math.min(8, Math.round(def.multEv || 6)));
    return Math.max(40 * getGlobalPermMult(), baseEv * mult);
  }

  function advanceBounty(type, amt = 1) {
    const def = getActiveBountyDef();
    if (def.type !== type || state.bounty.prog >= def.goal) return;
    state.bounty.prog = Math.min(def.goal, state.bounty.prog + amt);
    if (state.bounty.prog >= def.goal) {
      showToast('BOUNTY COMPLETE!', `Claim "${def.text}" in the Upgrades tab!`);
      sfx.upgrade();
    }
    renderBountyCard();
    updateTabNotificationDots();
  }

  function claimBounty() {
    const def = getActiveBountyDef();
    if (state.bounty.prog < def.goal) return;
    const rewardCr = getBountyCreditReward(def);
    const pool = eraCfg().bounties;
    sfx.unlock(); sfx.scarab();
    state.stats.bounties = (state.stats.bounties || 0) + 1;
    awardCredits(rewardCr, { popup: true, popupText: `BOUNTY +${fmtNum(rewardCr)}!`, popupCls: 'big', skipBiggest: true });
    runtime.bountyBuffUntil = performance.now() + 15000;
    const eligible = pool.filter((b) => b.minP <= state.ascensions && b.id !== def.id);
    const next = eligible.length ? eligible[csprngInt(eligible.length)] : def;
    state.bounty = { id: next.id, prog: 0 };
    showToast('Bounty Claimed!', `+${fmtNum(rewardCr)} ${eraMeta().currencyShort} & 1.5× Blessing for 15s!`);
    checkTrophies();
    renderBountyCard();
    updateHud();
    updateSpinDeckUI();
    refreshShopAffordability();
    saveState();
  }

  function renderBountyCard() {
    const def = getActiveBountyDef();
    const done = state.bounty.prog >= def.goal;
    const rewardCr = getBountyCreditReward(def);
    dom.bountyCard.classList.toggle('claimable', done);
    dom.bountyTitle.textContent = def.text;
    dom.bountyReward.textContent = `+${fmtNum(rewardCr, 0)} ${eraMeta().currencyShort} · 1.5× (15s)`;
    dom.bountyFill.style.width = `${Math.min(100, (state.bounty.prog / def.goal) * 100).toFixed(1)}%`;
    dom.bountyProgText.textContent = `${state.bounty.prog}/${def.goal}`;
    dom.btnClaimBounty.style.display = done ? 'inline-block' : 'none';
    if (dom.playBountyPill) {
      dom.playBountyPill.classList.toggle('claimable', done);
      if (done) {
        setText(dom.playBountyText, def.text);
        setText(dom.playBountyReward, `CLAIM +${fmtNum(rewardCr, 0)}`);
      }
    }
  }

  function triggerHaptic(pattern = 12) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch {}
  }

  let wakeLockSentinel = null;
  async function syncWakeLock() {
    const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
    if (dom.btnDesktopSpeed && dom.speedDialsPanel) {
    dom.btnDesktopSpeed.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const open = dom.speedDialsPanel.classList.toggle('open');
      dom.btnDesktopSpeed.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', (ev) => {
      if (dom.speedDialsPanel.classList.contains('open') && !ev.target.closest('#speedDialsPanel') && !ev.target.closest('#btnDesktopSpeed')) {
        dom.speedDialsPanel.classList.remove('open');
        dom.btnDesktopSpeed.setAttribute('aria-expanded', 'false');
      }
    });
  }
  if (dom.rngSpinSpeed) {
    dom.rngSpinSpeed.addEventListener('input', () => {
      rootState.spinSpeedIdx = Math.max(0, Math.min(4, Number(dom.rngSpinSpeed.value)));
      updateSpeedDialsUI();
      scheduleSaveState();
    });
  }
  if (dom.rngBonusSpeed) {
    dom.rngBonusSpeed.addEventListener('input', () => {
      rootState.bonusSpeedIdx = Math.max(0, Math.min(4, Number(dom.rngBonusSpeed.value)));
      updateSpeedDialsUI();
      scheduleSaveState();
    });
  }

  if (dom.btnWakeLock) {
      if (!supported) {
        setText(dom.btnWakeLock, 'Wake Lock: N/A');
        dom.btnWakeLock.classList.remove('active');
        dom.btnWakeLock.disabled = true;
      } else {
        const on = Boolean(rootState.wakeLockOn);
        setText(dom.btnWakeLock, on ? 'Wake Lock: On' : 'Wake Lock: Off');
        dom.btnWakeLock.classList.toggle('active', on);
        dom.btnWakeLock.disabled = false;
      }
    }
    if (!supported) return;
    const shouldHold = Boolean(rootState.wakeLockOn && state.autoPlayOn && !document.hidden);
    if (shouldHold) {
      if (!wakeLockSentinel) {
        try {
          wakeLockSentinel = await navigator.wakeLock.request('screen');
          wakeLockSentinel.addEventListener('release', () => { wakeLockSentinel = null; });
        } catch {}
      }
    } else if (wakeLockSentinel) {
      try { await wakeLockSentinel.release(); } catch {}
      wakeLockSentinel = null;
    }
  }

  /* =========================================================================
     7. OVERLAYS, PRESTIGE-GOAL BIG WIN TIERS & EGYPT PICK-A-RELIC
     ========================================================================= */
  function dismissCabinetOverlay(force = false) {
    if (!runtime.overlayResolver) return;
    if (!force && !runtime.overlayAllowBackdrop) return;
    const res = runtime.overlayResolver;
    runtime.overlayResolver = null;
    if (runtime.overlayTimer) { clearTimeout(runtime.overlayTimer); runtime.overlayTimer = null; }
    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    res();
  }

  function setMobileView(target) {
    if (!dom.app) return;
    if (target === 'play') {
      dom.app.setAttribute('data-mobile-view', 'play');
      if (dom.mobileNavBar) {
        dom.mobileNavBar.querySelectorAll('.mob-nav-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.mobNav === 'play');
        });
      }
      syncMobileBonusBanner();
      scheduleMobileScrollLock();
      return;
    }
    dom.app.setAttribute('data-mobile-view', 'shop');
    activateShopPane(target);
    if (dom.mobileNavBar) {
      const navKey = target === 'paneMath' ? 'paneStats' : target;
      dom.mobileNavBar.querySelectorAll('.mob-nav-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.mobNav === navKey);
      });
    }
    syncMobileBonusBanner();
    scheduleMobileScrollLock();
  }

  let scrollLockRaf = 0;
  function syncMobileScrollLock() {
    scrollLockRaf = 0;
    if (!dom.app) return;
    if (window.innerWidth > 820) {
      document.documentElement.classList.remove('no-page-scroll');
      document.body.classList.remove('no-page-scroll');
      dom.app.classList.remove('no-page-scroll');
      return;
    }
    let activePane;
    if (rootState.inBlackjack) {
      activePane = (bjRuntime.activeMobView || 'table') === 'table'
        ? (dom.bjWorkspace && dom.bjWorkspace.querySelector('.bj-left-pane'))
        : (dom.bjWorkspace && dom.bjWorkspace.querySelector('.bj-right-pane'));
    } else {
      const view = dom.app.getAttribute('data-mobile-view') || 'play';
      activePane = view === 'play' ? dom.leftPane : dom.rightPane;
    }
    if (!activePane) return;
    const dockRect = dom.mobileBottomBar ? dom.mobileBottomBar.getBoundingClientRect() : null;
    const dockTop = (dockRect && dockRect.height > 0) ? dockRect.top : (window.innerHeight - 118);
    const paneRect = activePane.getBoundingClientRect();
    const contentBottom = paneRect.bottom + window.scrollY;
    const fitsWithoutScroll = contentBottom + 8 <= dockTop;
    document.documentElement.classList.toggle('no-page-scroll', fitsWithoutScroll);
    document.body.classList.toggle('no-page-scroll', fitsWithoutScroll);
    dom.app.classList.toggle('no-page-scroll', fitsWithoutScroll);
    if (fitsWithoutScroll && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function scheduleMobileScrollLock() {
    if (scrollLockRaf) return;
    scrollLockRaf = requestAnimationFrame(syncMobileScrollLock);
  }

  function activateShopPane(paneId) {
    runtime.activeTab = paneId;
    document.querySelectorAll('.shop-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.pane === paneId));
    document.querySelectorAll('.shop-pane').forEach((p) => p.classList.toggle('active', p.id === paneId));
    if (paneId === 'paneUpgrades') renderUpgrades();
    else if (paneId === 'paneCraft') renderCraftTab();
    else if (paneId === 'panePrestige') renderPrestigeTab();
    else if (paneId === 'panePantheon') renderPantheonTab();
    else if (paneId === 'paneMath') renderLiveMathTab();
    else if (paneId === 'paneStats') { renderStats(); renderTrophies(); }
    scheduleMobileScrollLock();
  }

  function syncMobileBonusBanner() {
    if (!dom.mobileBonusBanner || !dom.app) return;
    if (rootState.inBlackjack) {
      dom.mobileBonusBanner.classList.remove('visible', 'interactive-waiting');
      return;
    }
    const onShop = window.innerWidth <= 820 && dom.app.getAttribute('data-mobile-view') !== 'play';
    const isInteractive = Boolean(dom.cabinetOverlay && dom.cabinetOverlay.classList.contains('active') && dom.cabinetOverlay.classList.contains('no-backdrop-dismiss'));
    const active = onShop && (runtime.phase === 'BONUS' || isInteractive || Boolean(runtime.mobileBonusBannerMode));
    dom.mobileBonusBanner.classList.toggle('visible', active);
    const waiting = isInteractive || runtime.mobileBonusBannerMode === 'interactive';
    dom.mobileBonusBanner.classList.toggle('interactive-waiting', active && waiting);
    if (active) {
      setText(dom.mobileBonusText, runtime.mobileBonusBannerLabel || (waiting ? 'INTERACTIVE BONUS READY' : 'BONUS ROUND RUNNING'));
      setText(dom.mobileBonusCta, waiting ? 'Tap to Play →' : 'Tap to Watch →');
    }
    scheduleMobileScrollLock();
  }

  function ensureMobilePlayForBonus(mode = 'bonus', label = '') {
    runtime.mobileBonusBannerMode = mode;
    runtime.mobileBonusBannerLabel = label || (mode === 'interactive' ? 'INTERACTIVE BONUS READY' : 'BONUS ROUND RUNNING');
    syncMobileBonusBanner();
  }

  function clearMobileBonusBanner() {
    runtime.mobileBonusBannerMode = null;
    runtime.mobileBonusBannerLabel = '';
    syncMobileBonusBanner();
  }

  function applyMobileControlsUI() {
    if (!dom.app) return;
    const open = Boolean(rootState.mobileControlsExpanded);
    dom.app.classList.toggle('mobile-controls-open', open);
    if (dom.btnMobileControlsToggle) {
      dom.btnMobileControlsToggle.classList.toggle('open', open);
      dom.btnMobileControlsToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    if (dom.mctChevron) setText(dom.mctChevron, open ? 'Hide ▴' : 'Show ▾');
    scheduleMobileScrollLock();
  }

  function applyMobileSwipesUI() {
    if (!dom.btnMobileSwipes) return;
    const on = rootState.mobileSwipesOn !== false;
    dom.btnMobileSwipes.classList.toggle('active', on);
    setText(dom.btnMobileSwipes, on ? 'Swipes: On' : 'Swipes: Off');
  }

  let swipeAnimTimer = 0;
  function clearWorkspaceSwipeStyles() {
    const el = dom.workspaceGrid;
    if (!el) return;
    el.classList.remove('swipe-out-left', 'swipe-out-right', 'swipe-from-right', 'swipe-from-left');
    el.style.transform = '';
    el.style.opacity = '';
    el.style.transition = '';
  }

  function runMobileSwipeTransition(dir, onMidpoint) {
    const el = dom.workspaceGrid;
    if (!el || rootState.lowFx) {
      onMidpoint();
      return;
    }
    if (swipeAnimTimer) { clearTimeout(swipeAnimTimer); swipeAnimTimer = 0; }
    el.classList.remove('swipe-out-left', 'swipe-out-right', 'swipe-from-right', 'swipe-from-left');
    el.style.transition = '';
    const outCls = dir === 'right' ? 'swipe-out-left' : 'swipe-out-right';
    const inCls = dir === 'right' ? 'swipe-from-right' : 'swipe-from-left';
    void el.offsetWidth;
    el.style.transform = '';
    el.style.opacity = '';
    el.classList.add(outCls);
    swipeAnimTimer = setTimeout(() => {
      el.classList.remove(outCls);
      onMidpoint();
      void el.offsetWidth;
      el.classList.add(inCls);
      swipeAnimTimer = setTimeout(() => {
        clearWorkspaceSwipeStyles();
        swipeAnimTimer = 0;
      }, 270);
    }, 105);
  }

  function showCabinetOverlay({ kicker, title, amount, sub, btnText = 'CONTINUE', autoMs = 2300, tierCls = '', forceShow = false }) {
    if (state.fastBonusOn && !forceShow) return Promise.resolve();
    ensureMobilePlayForBonus();
    if (tierCls === 'tier-mega' || tierCls === 'tier-jackpot') triggerHaptic([28, 45, 38]);
    runtime.overlayAllowBackdrop = true;
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';
    dom.overlayCard.className = 'overlay-card' + (tierCls ? ' ' + tierCls : '');
    dom.ovKicker.textContent = kicker;
    dom.ovTitle.textContent = title;
    dom.ovAmount.textContent = amount;
    dom.ovAmount.style.display = amount ? 'block' : 'none';
    dom.ovSub.textContent = sub;
    dom.ovBtn.textContent = btnText;
    dom.cabinetOverlay.classList.remove('no-backdrop-dismiss');
    dom.cabinetOverlay.classList.add('active');
    return abortablePromise((resolve) => {
      runtime.overlayResolver = resolve;
      if (autoMs > 0) runtime.overlayTimer = setTimeout(() => dismissCabinetOverlay(true), scaleBonusMs(autoMs, 350));
    });
  }

  // Punchy ~1s Era-themed transition curtain directly ON the reels (respects Bonus Speed & Fast-Bonus)
  async function showBonusCurtain(kicker, title, eraKey = eraId()) {
    const mount = dom.reelsViewport || dom.cabinetOuter;
    if (state.fastBonusOn || document.hidden || !mount) return;
    ensureMobilePlayForBonus();
    mount.querySelectorAll('.bonus-curtain').forEach((el) => el.remove());
    const cur = document.createElement('div');
    cur.className = `bonus-curtain curtain-${eraKey}`;
    cur.innerHTML = `<div class="bonus-curtain-bar"></div><div class="bonus-curtain-inner"><div class="bonus-curtain-kicker">${kicker}</div><div class="bonus-curtain-title">${title}</div></div>`;
    mount.appendChild(cur);
    sfx.vesselPop();
    const dur = scaleBonusMs(920, 300);
    try {
      await sleep(dur);
    } finally {
      cur.classList.add('out');
      setTimeout(() => cur.remove(), 220);
    }
  }

  // Celebratory rolling 'TOTAL BONUS WIN' coin-fountain tally card (tap anywhere to fast-forward/skip)
  function showBonusTallyCard({ kicker, title, amountVal, currency = eraMeta().currencyShort, sub = '', tierCls = 'tier-mega', btnText = 'COLLECT', autoMs = 2800 }) {
    if (state.fastBonusOn) return Promise.resolve();
    ensureMobilePlayForBonus();
    if (tierCls === 'tier-mega' || tierCls === 'tier-jackpot') triggerHaptic([28, 45, 38]);
    spawnCoinShower(tierCls === 'tier-jackpot' ? 44 : 28);
    runtime.overlayAllowBackdrop = true;
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';
    dom.overlayCard.className = 'overlay-card bonus-tally-card' + (tierCls ? ' ' + tierCls : '');
    dom.ovKicker.textContent = kicker;
    dom.ovTitle.textContent = title;
    dom.ovAmount.style.display = 'block';
    dom.ovAmount.textContent = `+0 ${currency}`;
    dom.ovSub.textContent = sub;
    dom.ovBtn.textContent = btnText;
    dom.cabinetOverlay.classList.remove('no-backdrop-dismiss');
    dom.cabinetOverlay.classList.add('active');

    const rollMs = scaleBonusMs(850, 220);
    const startT = performance.now();
    let rafId = 0;
    let rolledDone = false;
    const finishRoll = () => {
      rolledDone = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      dom.ovAmount.textContent = `+${fmtNum(amountVal)} ${currency}`;
    };
    const stepRoll = (now) => {
      if (rolledDone || !dom.cabinetOverlay.classList.contains('active')) return;
      const p = Math.min(1, (now - startT) / Math.max(80, rollMs));
      const eased = 1 - Math.pow(1 - p, 3);
      dom.ovAmount.textContent = `+${fmtNum(amountVal * eased)} ${currency}`;
      if (p < 1) rafId = requestAnimationFrame(stepRoll);
      else finishRoll();
    };
    rafId = requestAnimationFrame(stepRoll);

    return abortablePromise((resolve) => {
      runtime.overlayResolver = () => { finishRoll(); resolve(); };
      if (autoMs > 0) runtime.overlayTimer = setTimeout(() => dismissCabinetOverlay(true), scaleBonusMs(autoMs + rollMs, 420));
    }, () => { finishRoll(); });
  }

  // Reusable interactive bonus selector:
  // - Bonus: Interactive (default) waits for YOU to click a choice (never auto-clicks!)
  // - Bonus: Auto-Watch auto-chooses after a brisk beat while still playing the full animated bonus!
  function waitForInteractiveChoice(items, { defaultIndex = 0, hintEl = null, countdownMs = 1050, onAutoPick = null } = {}) {
    return abortablePromise((resolve) => {
      let settled = false;
      let timerId = null;
      let tickId = null;
      const cleanups = [];
      const finish = (val, wasAuto = false) => {
        if (settled) return;
        settled = true;
        if (timerId) clearTimeout(timerId);
        if (tickId) clearInterval(tickId);
        for (const fn of cleanups) fn();
        if (hintEl) hintEl.textContent = '';
        if (wasAuto && onAutoPick) onAutoPick(val);
        resolve(val);
      };
      items.forEach((it, idx) => {
        const el = it.el || it;
        const val = Object.prototype.hasOwnProperty.call(it, 'value') ? it.value : idx;
        if (!el || el.disabled) return;
        const onClick = (ev) => { if (ev) ev.stopPropagation(); finish(val, false); };
        el.addEventListener('click', onClick);
        cleanups.push(() => el.removeEventListener('click', onClick));
      });
      if (getBonusMode() === 'autoWatch' && items.length > 0) {
        const safeIdx = Math.min(items.length - 1, Math.max(0, defaultIndex));
        const defIt = items[safeIdx];
        const defVal = Object.prototype.hasOwnProperty.call(defIt, 'value') ? defIt.value : safeIdx;
        const waitMs = Math.max(420, Math.round(countdownMs / Math.sqrt(getBonusSpeed())));
        const endAt = performance.now() + waitMs;
        const updateHint = () => {
          if (!hintEl || settled) return;
          const rem = Math.max(0, (endAt - performance.now()) / 1000);
          hintEl.textContent = `Auto-Watch: choosing in ${rem.toFixed(1)}s (click to choose yourself)`;
        };
        updateHint();
        tickId = setInterval(updateHint, 100);
        timerId = setTimeout(() => finish(defVal, true), waitMs);
      } else if (hintEl) {
        hintEl.textContent = '';
      }
      return () => {
        settled = true;
        if (timerId) clearTimeout(timerId);
        if (tickId) clearInterval(tickId);
        for (const fn of cleanups) fn();
      };
    });
  }

  async function runPickARelicMiniGame(maskTitle) {
    const prismBoost = state.solarRelics.rTrinity ? 1.25 : 1.0;
    const extraSpins = Math.round(3 * prismBoost);
    const extraMult = state.solarRelics.rTrinity ? 1.25 : 1.0;
    const options = [
      { id: 'spins', title: `+${extraSpins} FREE SPINS`, desc: 'More bonus spins', addSpins: extraSpins, addMult: 0, addWilds: 0 },
      { id: 'mult',  title: `+${extraMult}× BONUS MULT`, desc: 'Stacks on all wins', addSpins: 0, addMult: extraMult, addWilds: 0 },
      { id: 'wild',  title: '+1 WILD STRIKE', desc: 'Guaranteed Wild/spin', addSpins: 0, addMult: 0, addWilds: 1 },
    ];
    for (let i = options.length - 1; i > 0; i--) {
      const j = csprngInt(i + 1);
      const tmp = options[i]; options[i] = options[j]; options[j] = tmp;
    }
    if (state.fastBonusOn) return options[0];
    ensureMobilePlayForBonus('interactive', 'PICK-A-RELIC READY');

    runtime.overlayAllowBackdrop = false;
    dom.overlayCard.className = 'overlay-card tier-reveal';
    dom.ovKicker.textContent = 'PICK-A-RELIC CHAMBER';
    dom.ovTitle.textContent = maskTitle;
    dom.ovAmount.style.display = 'none';
    dom.ovSub.textContent = 'Crack 1 of 3 Ancient Stone Seals to empower your Free Spins!';
    dom.ovBtn.style.display = 'none';
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

    const sealSVG = `<svg viewBox="0 0 64 64" width="46" height="46" aria-hidden="true">
      <polygon points="32,4 58,18 58,46 32,60 6,46 6,18" fill="#2c2012" stroke="#f6d378" stroke-width="3"/>
      <polygon points="32,12 49,22 49,42 32,52 15,42 15,22" fill="#463218" stroke="#ffe484" stroke-width="1.6"/>
      <circle cx="32" cy="32" r="9" fill="#f6d378" opacity="0.85"/>
    </svg>`;

    dom.ovCustomArea.innerHTML = `<div class="pick-seal-grid">${options.map((_, i) => `
      <button class="seal-btn" data-seal="${i}" type="button">
        ${sealSVG}
        <span class="seal-title">SEAL ${['I', 'II', 'III'][i]}</span>
        <span class="seal-desc">Click to Crack</span>
      </button>`).join('')}</div><div id="pickRelicAutoHint" class="auto-pick-hint"></div>`;

    const btns = Array.from(dom.ovCustomArea.querySelectorAll('.seal-btn'));
    const idx = await waitForInteractiveChoice(
      btns.map((el, i) => ({ el, value: i })),
      { defaultIndex: csprngInt(3), hintEl: $('pickRelicAutoHint'), countdownMs: 1050 }
    );
    const btn = btns[idx];
    const chosen = options[idx];
    sfx.sealCrack();
    if (btn) {
      const r = btn.getBoundingClientRect();
      spawnParticleBurst(r.left + r.width / 2, r.top + r.height / 2, '#ffe484', 20);
    }
    btns.forEach((b, bi) => {
      b.disabled = true;
      const o = options[bi];
      b.classList.toggle('chosen', bi === idx);
      b.classList.toggle('unpicked', bi !== idx);
      b.querySelector('.seal-title').textContent = o.title;
      b.querySelector('.seal-desc').textContent = bi === idx ? 'WON!' : o.desc;
    });
    dom.ovSub.textContent = `Seal cracked! Granted ${chosen.title} for this entire Free Spins bonus!`;
    await sleep(scaleBonusMs(1050, 320));
    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';
    return chosen;
  }

  /* ----- Big Hits History, Session Sparkline & Auto-Play Smart Stops ----- */
  function recordBigHit(kind, title, amount) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const meta = eraMeta();
    const entry = {
      era: eraId(),
      eraName: meta.roman,
      kind,
      title,
      amount,
      pct: getPrestigeWinPct(amount),
      short: meta.currencyShort,
      ts: Date.now(),
    };
    if (!Array.isArray(rootState.bigHits)) rootState.bigHits = [];
    rootState.bigHits.unshift(entry);
    if (rootState.bigHits.length > 20) rootState.bigHits.length = 20;
    if (runtime.activeTab === 'paneStats' && runtime.statsSubTab === 'stats') renderSessionChartAndHistory();
  }

  function sampleSessionPoint(force = false) {
    const now = performance.now();
    if (!force && now - runtime.lastChartSampleAt < 2800) return;
    runtime.lastChartSampleAt = now;
    runtime.sessionPoints.push(state.runCredits);
    if (runtime.sessionPoints.length > 30) runtime.sessionPoints.shift();
  }

  function updateSmartStopsUI() {
    const s = rootState.autoStops || {};
    if (dom.stopBonus) dom.stopBonus.classList.toggle('active', Boolean(s.onBonus));
    if (dom.stopBigWin) dom.stopBigWin.classList.toggle('active', Boolean(s.onBigWin));
    if (dom.stopPrestige) dom.stopPrestige.classList.toggle('active', Boolean(s.onPrestige));
  }

  function checkAutoSmartStop(key, reasonText) {
    if (!state.autoPlayOn || !rootState.autoStops || !rootState.autoStops[key]) return;
    state.autoPlayOn = false;
    updateSpinDeckUI();
    saveState();
    showToast('Auto-Play Smart Stop', reasonText);
  }

  function getModifierOrbSVG(mod) {
    if (mod === 'COLLECT') {
      return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="40" fill="rgba(168,85,247,0.22)" stroke="#e8b8ff" stroke-width="2.6" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="32" fill="#4c1d95" stroke="#f0abfc" stroke-width="2.6"/><path d="M50,24 L62,48 L50,72 L38,48 Z" fill="#f5d0fe" stroke="#ffffff" stroke-width="1.6"/><circle cx="50" cy="48" r="7" fill="#ffffff"/></svg>`;
    }
    if (mod === 'DOUBLE') {
      return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="40" fill="rgba(56,189,248,0.22)" stroke="#7dd3fc" stroke-width="2.6" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="32" fill="#0c4a6e" stroke="#bae6fd" stroke-width="2.6"/><text x="50" y="59" text-anchor="middle" fill="#e0f2fe" font-family="Georgia,serif" font-weight="900" font-size="34">2×</text></svg>`;
    }
    if (mod === 'MYSTERY_JP') {
      return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="40" fill="rgba(255,215,90,0.24)" stroke="#ffe88a" stroke-width="2.8" stroke-dasharray="7 4"/><polygon points="50,12 80,30 80,66 50,84 20,66 20,30" fill="#52267a" stroke="#ffd866" stroke-width="2.6"/><polygon points="50,20 72,34 72,62 50,76 28,62 28,34" fill="#7c2d9c" stroke="#fff2b8" stroke-width="1.4"/><text x="50" y="61" text-anchor="middle" fill="#fff3b0" font-family="Georgia,serif" font-weight="900" font-size="38">?</text></svg>`;
    }
    return `<svg viewBox="0 0 100 100"><circle cx="50" cy="48" r="40" fill="rgba(52,211,153,0.22)" stroke="#6ee7b7" stroke-width="2.6" stroke-dasharray="6 4"/><circle cx="50" cy="48" r="32" fill="#065f46" stroke="#a7f3d0" stroke-width="2.6"/><path d="M50,64 C32,52 28,36 39,30 C45,27 50,32 50,36 C50,32 55,27 61,30 C72,36 68,52 50,64 Z" fill="#6ee7b7" stroke="#ffffff" stroke-width="1.8"/></svg>`;
  }

  function applyHoldModifierOrb(mo, lockedMap, stake, h, livesState) {
    const entries = Object.entries(lockedMap);
    const stdEntries = entries.filter(([, x]) => !x.mod && !x.isTrident && (!x.role || x.role === 'COIN' || x.role === 'BULLION' || x.role === 'BOND'));
    const boostedKeys = new Set();
    if (mo.mod === 'COLLECT') {
      const pool = stdEntries.length ? stdEntries : entries;
      const sum = pool.reduce((a, [, x]) => a + (x.val || 0), 0) * 0.75;
      for (const [ek] of pool) boostedKeys.add(ek);
      const val = Math.max(stake * h.orbCrownMult * 4, sum);
      return {
        item: { val, tier: null, mod: 'COLLECT' },
        boostedKeys,
        toastTitle: 'COLLECTOR ORB!',
        toastMsg: `Absorbed 75% of ${pool.length} locked orbs (+${fmtNum(val)})!`,
      };
    }
    if (mo.mod === 'DOUBLE') {
      const candidates = stdEntries.filter(([, x]) => !x.tier);
      const pool = candidates.length ? candidates : stdEntries.length ? stdEntries : entries;
      const picks = Math.min(pool.length, 3);
      const shuffled = pool.slice();
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = csprngInt(i + 1);
        const tmp = shuffled[i]; shuffled[i] = shuffled[j]; shuffled[j] = tmp;
      }
      for (let i = 0; i < picks; i++) {
        shuffled[i][1].val = (shuffled[i][1].val || 0) * 2;
        boostedKeys.add(shuffled[i][0]);
      }
      return {
        item: { val: stake * h.orbCrownMult * 3.5, tier: null, mod: 'DOUBLE' },
        boostedKeys,
        toastTitle: 'DOUBLER ORB (2×)!',
        toastMsg: `Doubled ${picks} locked orbs on the board!`,
      };
    }
    if (mo.mod === 'MYSTERY_JP') {
      const tier = drawMysteryJackpotTier(hasMastery());
      const jpTable = eraCfg().jackpots;
      const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
      const seed = (jpTable[tier]?.seed || 25) * (tier === 'GRAND' || tier === 'SUPER' ? superSeedBoost : 1.0);
      const val = (seed + (state.progMults[tier] || 0)) * h.jackpotMult * stake;
      return {
        item: { val, tier, mod: 'MYSTERY_JP', mysteryTier: tier },
        boostedKeys,
        mysteryTier: tier,
        toastTitle: `MYSTERY JACKPOT: ${tier}!`,
        toastMsg: `Revealed ${tier} Jackpot (+${fmtNum(val)})!`,
      };
    }
    livesState.maxLives = Math.min(5, livesState.maxLives + 1);
    return {
      item: { val: stake * h.orbCrownMult * 4, tier: null, mod: 'LIFE' },
      boostedKeys,
      toastTitle: '+1 MAX LIFE ORB!',
      toastMsg: `Max Respins permanently increased to ${livesState.maxLives} for this bonus!`,
    };
  }

  function spawnHoldValuePopup(col, row, cols, rows, text, extraCls = '') {
    if (document.hidden || !dom.vaultOverlay) return;
    const pop = document.createElement('div');
    pop.className = `hold-val-pop${extraCls ? ' ' + extraCls : ''}`;
    pop.textContent = text;
    pop.style.left = `${((col + 0.5) / cols) * 100}%`;
    pop.style.top = `${((row + 0.42) / rows) * 100}%`;
    dom.vaultOverlay.appendChild(pop);
    setTimeout(() => pop.remove(), 860);
  }

  function playHoldSpecialSfx(kind) {
    if (kind === 'beam' || kind === 'laser') sfx.laserZap();
    else if (kind === 'piston') sfx.pistonSlam();
    else if (kind === 'crucible') sfx.cruciblePour();
    else if (kind === 'salvo') sfx.artillerySalvo();
    else if (kind === 'radar') sfx.radarPing();
    else if (kind === 'dragon') sfx.dragonRoar();
    else if (kind === 'rocket') sfx.rocketRumble();
    else if (kind === 'clash') sfx.joustClash();
    else if (kind === 'mystery') sfx.wheelTick(1.1);
    else sfx.vesselPop();
  }

  async function animateHoldSpecialBeams(specialEvents, cols, rows) {
    if (!specialEvents || specialEvents.length === 0 || document.hidden || !dom.vaultOverlay) return;
    const ovRect = dom.vaultOverlay.getBoundingClientRect();
    if (!ovRect.width || !ovRect.height) return;
    for (const ev of specialEvents) {
      playHoldSpecialSfx(ev.soundKind);
      triggerCabinetShake();
      const srcEl = dom.vaultOverlay.querySelector(`[data-vcell="${ev.srcCol},${ev.srcRow}"]`);
      const sx = srcEl
        ? (srcEl.getBoundingClientRect().left - ovRect.left) + srcEl.getBoundingClientRect().width * 0.5
        : ((ev.srcCol + 0.5) / cols) * ovRect.width;
      const sy = srcEl
        ? (srcEl.getBoundingClientRect().top - ovRect.top) + srcEl.getBoundingClientRect().height * 0.5
        : ((ev.srcRow + 0.5) / rows) * ovRect.height;

      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'hold-link-svg');
      svg.setAttribute('viewBox', `0 0 ${Math.round(ovRect.width)} ${Math.round(ovRect.height)}`);
      svg.setAttribute('preserveAspectRatio', 'none');

      const targets = Array.isArray(ev.targets) ? ev.targets : [];
      if (targets.length === 0 && ev.actionTag) {
        spawnHoldValuePopup(ev.srcCol, ev.srcRow, cols, rows, ev.actionTag, 'boost-pop');
      } else {
        for (let i = 0; i < targets.length; i++) {
          const tk = targets[i];
          const [tc, tr] = tk.split(',').map(Number);
          const tEl = dom.vaultOverlay.querySelector(`[data-vcell="${tk}"]`);
          const tx = tEl
            ? (tEl.getBoundingClientRect().left - ovRect.left) + tEl.getBoundingClientRect().width * 0.5
            : ((tc + 0.5) / cols) * ovRect.width;
          const ty = tEl
            ? (tEl.getBoundingClientRect().top - ovRect.top) + tEl.getBoundingClientRect().height * 0.5
            : ((tr + 0.5) / rows) * ovRect.height;
          const mx = (sx + tx) * 0.5;
          const my = (sy + ty) * 0.5 - 22;
          const d = `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)}`;
          const delay = `${Math.min(i * 38, 190)}ms`;

          const outer = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          outer.setAttribute('class', 'hold-link-beam');
          outer.setAttribute('d', d);
          outer.setAttribute('stroke', ev.beamColor || '#ffe066');
          outer.style.animationDelay = delay;
          svg.appendChild(outer);

          const core = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          core.setAttribute('class', 'hold-link-core');
          core.setAttribute('d', d);
          core.style.animationDelay = delay;
          svg.appendChild(core);

          if (!rootState.lowFx) {
            spawnParticleBurst(ovRect.left + tx, ovRect.top + ty, ev.beamColor || '#ffe066', 7);
          }
          if (ev.actionTag) {
            spawnHoldValuePopup(tc, tr, cols, rows, ev.actionTag, 'boost-pop');
          }
        }
      }
      dom.vaultOverlay.appendChild(svg);
      await sleep(scaleBonusMs(440, 170));
      svg.remove();
    }
  }

  async function animateHoldPostFx({ eraKey, locked, newlyLocked, boostedSet, cols, rows, hitTiers, specialEvents = [] }) {
    if (document.hidden || !dom.vaultOverlay) return;
    const mysteryKeys = [];
    for (const k of newlyLocked) {
      const item = locked[k];
      if (!item) continue;
      const [c, r] = k.split(',').map(Number);
      if (item.mod === 'MYSTERY_JP' || item.specialId === 'MYSTERY_JP') {
        mysteryKeys.push({ k, c, r, item });
      } else {
        const lbl = item.tier ? `${item.tier}!` : `+${fmtNum(item.val, 0)}`;
        spawnHoldValuePopup(c, r, cols, rows, lbl, item.tier ? 'tier-pop' : '');
      }
    }

    // Bespoke Era special FX + animated linking beams when special balls fire
    if (boostedSet && boostedSet.size > 0) {
      playHoldEraSpecialFx(eraKey, [...boostedSet], cols, rows);
      if (!specialEvents || specialEvents.length === 0) {
        for (const bk of boostedSet) {
          const [bc, br] = bk.split(',').map(Number);
          spawnHoldValuePopup(bc, br, cols, rows, 'BOOST!', 'boost-pop');
        }
      }
    }
    if (specialEvents && specialEvents.length > 0) {
      await animateHoldSpecialBeams(specialEvents, cols, rows);
    }

    // Spinning Mystery Jackpot Orb live reveal (cycles MINI → MINOR → MAJOR → GRAND → wonTier!)
    if (mysteryKeys.length > 0) {
      const tiers = hasMastery() ? ['MINI', 'MINOR', 'MAJOR', 'GRAND', 'SUPER'] : ['MINI', 'MINOR', 'MAJOR', 'GRAND'];
      const tickMs = scaleBonusMs(92, 42);
      for (const mk of mysteryKeys) {
        const cellEl = dom.vaultOverlay?.querySelector(`[data-vcell="${mk.k}"]`);
        const badgeEl = cellEl?.querySelector('.orb-label-badge');
        if (cellEl) cellEl.classList.add('mystery-jp-spinning');
        for (let t = 0; t < 6; t++) {
          const fakeT = tiers[(t + mk.c) % tiers.length];
          if (badgeEl) badgeEl.textContent = `? ${fakeT}`;
          sfx.wheelTick(0.95 + t * 0.08);
          await sleep(tickMs);
        }
        if (badgeEl) {
          badgeEl.textContent = mk.item.tier || fmtNum(mk.item.val, 0);
          badgeEl.className = `orb-label-badge tier-${(mk.item.tier || 'mini').toLowerCase()}`;
        }
        if (cellEl) {
          cellEl.classList.remove('mystery-jp-spinning');
          cellEl.classList.add('mystery-jp-locked');
        }
        if (hitTiers && mk.item.tier) hitTiers.add(mk.item.tier);
        sfx.win(mk.item.tier === 'GRAND' || mk.item.tier === 'SUPER' ? 2 : 1, 5);
        spawnHoldValuePopup(mk.c, mk.r, cols, rows, `${mk.item.tier} JACKPOT!`, 'tier-pop');
        await sleep(scaleBonusMs(260, 110));
      }
    }
  }

  function playHoldEraSpecialFx(eraKey, targetKeys, cols, rows) {
    if (document.hidden || !dom.vaultOverlay || rootState.lowFx) return;
    const fx = document.createElement('div');
    fx.className = `hold-era-fx hold-fx-${eraKey}`;
    if (eraKey === 'greece') {
      fx.innerHTML = `<div class="hold-wave-crest"></div>`;
    } else if (eraKey === 'camelot') {
      fx.innerHTML = `<svg class="hold-dragon-fly" viewBox="0 0 220 90"><path d="M18,52 Q58,18 112,34 Q152,16 196,42 Q160,54 128,48 Q90,68 42,58 Z" fill="#b91c1c" stroke="#ffd866" stroke-width="2.5"/><path d="M188,42 L218,32 L212,48 L218,58 Z" fill="#ff9e2c"/><circle cx="176" cy="39" r="3.5" fill="#fff6b8"/></svg><div class="hold-flame-sweep"></div>`;
    } else if (eraKey === 'wwii') {
      const shells = targetKeys.slice(0, 4).map((tk, idx) => {
        const [c, r] = tk.split(',').map(Number);
        const tx = ((c + 0.5) / cols) * 100;
        const ty = ((r + 0.5) / rows) * 100;
        return `<div class="hold-shell-ring" style="left:${tx.toFixed(1)}%;top:${ty.toFixed(1)}%;animation-delay:${idx * 65}ms;"></div>`;
      }).join('');
      fx.innerHTML = shells;
    } else if (eraKey === 'industrial') {
      fx.innerHTML = `<div class="hold-piston-flash"></div>`;
    } else if (eraKey === 'apollo') {
      const beams = targetKeys.slice(0, 5).map((tk, idx) => {
        const [c, r] = tk.split(',').map(Number);
        const x2 = ((c + 0.5) / cols) * 100;
        const y2 = ((r + 0.5) / rows) * 100;
        return `<line x1="50" y1="0" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#60f5ff" stroke-width="1.6" stroke-dasharray="140" class="hold-dock-beam" style="animation-delay:${idx * 45}ms;"/>`;
      }).join('');
      fx.innerHTML = `<svg class="hold-dock-svg" viewBox="0 0 100 100" preserveAspectRatio="none">${beams}</svg>`;
    } else if (eraKey === 'modern') {
      const beams = targetKeys.slice(0, 6).map((tk, idx) => {
        const [c, r] = tk.split(',').map(Number);
        const x2 = ((c + 0.5) / cols) * 100;
        const y2 = ((r + 0.5) / rows) * 100;
        const col = idx % 2 === 0 ? '#38bdf8' : '#c084fc';
        return `<line x1="50" y1="50" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${col}" stroke-width="2" stroke-dasharray="140" class="hold-dock-beam" style="animation-delay:${idx * 40}ms;"/>`;
      }).join('');
      fx.innerHTML = `<svg class="hold-dock-svg" viewBox="0 0 100 100" preserveAspectRatio="none">${beams}</svg>`;
    } else if (eraKey === 'norse') {
      fx.innerHTML = `<div class="hold-bifrost-ribbon"></div>`;
    } else if (eraKey === 'rome') {
      fx.innerHTML = `<div class="hold-eagle-flare"></div>`;
    } else {
      fx.innerHTML = `<div class="hold-solar-sweep"></div>`;
    }
    dom.vaultOverlay.appendChild(fx);
    setTimeout(() => fx.remove(), 680);
  }

  function recordPrestigeTierWin(amount, opts = {}) {
    const pct = getPrestigeWinPct(amount);
    const jpTitle = eraId() === 'greece' ? 'OLYMPIAN JACKPOT WIN!'
      : eraId() === 'rome' ? 'IMPERIAL JACKPOT WIN!'
      : eraId() === 'norse' ? 'VALHALLA JACKPOT WIN!'
      : eraId() === 'camelot' ? 'CAMELOT ROYAL JACKPOT!'
      : eraId() === 'industrial' ? 'IRONWORKS TYCOON JACKPOT!'
      : eraId() === 'wwii' ? 'SUPREME VICTORY JACKPOT!'
      : eraId() === 'apollo' ? 'APOLLO TRANQUILITY JACKPOT!'
      : eraId() === 'modern' ? 'QUANTUM SINGULARITY JACKPOT!'
      : 'SOLAR JACKPOT WIN!';
    let hit = null;
    if (pct >= 35) {
      state.stats.bigWins++; state.stats.megaWins++;
      advanceBounty('bigWins', 1);
      hit = { tier: 'jackpot', pct, label: jpTitle, tierCls: 'tier-jackpot' };
    } else if (pct >= 15) {
      state.stats.bigWins++; state.stats.megaWins++;
      advanceBounty('bigWins', 1);
      hit = { tier: 'mega', pct, label: 'MEGA WIN!', tierCls: 'tier-mega' };
    } else if (pct >= 5) {
      state.stats.bigWins++;
      advanceBounty('bigWins', 1);
      hit = { tier: 'big', pct, label: 'BIG WIN!', tierCls: '' };
    }
    if (hit) {
      triggerHaptic([24, 40, 32]);
      if (!opts.skipHistory) recordBigHit(hit.tier, opts.title || hit.label, amount);
      checkAutoSmartStop('onBigWin', `${hit.label} (+${fmtNum(amount)} ${eraMeta().currencyShort}, ${hit.pct.toFixed(1)}% Goal)!`);
    }
    return hit;
  }

  async function maybeCelebrateTieredWin(amount) {
    const hit = recordPrestigeTierWin(amount);
    if (!hit) return;
    const pctStr = `${hit.pct.toFixed(1)}% OF PRESTIGE GOAL`;
    const cur = eraMeta().currencyName;
    if (hit.tier === 'jackpot') {
      sfx.win(2, runtime.hotStreak); triggerCabinetShake(); spawnCoinShower(54);
      await showCabinetOverlay({
        kicker: pctStr, title: hit.label,
        amount: `+${fmtNum(amount)}`, sub: `Monumental leap of ${cur} toward your next Prestige!`,
        btnText: 'COLLECT', autoMs: 2400, tierCls: 'tier-jackpot', forceShow: true,
      });
    } else if (hit.tier === 'mega') {
      sfx.win(2, runtime.hotStreak); triggerCabinetShake(); spawnCoinShower(36);
      await showCabinetOverlay({
        kicker: pctStr, title: 'MEGA WIN!',
        amount: `+${fmtNum(amount)}`, sub: `Massive burst of ${cur} toward your Prestige Goal!`,
        btnText: 'COLLECT', autoMs: 2100, tierCls: 'tier-mega', forceShow: true,
      });
    } else {
      sfx.win(1, runtime.hotStreak); spawnCoinShower(22);
      await showCabinetOverlay({
        kicker: pctStr, title: 'BIG WIN!',
        amount: `+${fmtNum(amount)}`, sub: `Strong hit pushing your Prestige Goal forward!`,
        btnText: 'NICE!', autoMs: 1850, forceShow: true,
      });
    }
  }

  async function animateRelicOrbsToVessels(coloredScatters, poppedMask = 0) {
    if (!coloredScatters.length || document.hidden) return;
    const { cols, rows } = eraMeta();
    const vpRect = dom.reelsViewport.getBoundingClientRect();
    const colW = vpRect.width / cols, rowH = vpRect.height / rows;
    const spd = Math.max(0.75, getActiveSpinSpeed());
    const flyMs = state.fastBonusOn ? 230 : Math.max(210, Math.round(420 / Math.sqrt(spd)));
    const orbs = [];
    const sourceCells = [];

    for (const sc of coloredScatters) {
      const info = FEATURE_INFO[sc.key], targetEl = dom.vessels[sc.key];
      if (!info || !targetEl || !targetEl.classList.contains('revealed')) continue;
      const tRect = targetEl.getBoundingClientRect();
      if (tRect.width === 0 && tRect.height === 0) continue;

      const cellEl = dom.reelTracks[sc.col]?.children?.[sc.row] || null;
      let startX = vpRect.left + (sc.col + 0.5) * colW;
      let startY = vpRect.top + (sc.row + 0.5) * rowH;
      if (cellEl) {
        const cRect = cellEl.getBoundingClientRect();
        if (cRect.width > 0 && cRect.height > 0) {
          startX = cRect.left + cRect.width * 0.5;
          startY = cRect.top + cRect.height * 0.5;
        }
        cellEl.classList.add('bonus-pop-source');
        sourceCells.push(cellEl);
      }

      const orb = document.createElement('div');
      orb.className = `flying-orb ${info.flyClass}`;
      orb.style.setProperty('--fly-dur', `${(flyMs / 1000).toFixed(2)}s`);
      orb.style.left = `${startX.toFixed(1)}px`;
      orb.style.top = `${startY.toFixed(1)}px`;
      document.body.appendChild(orb);
      const failTimer = setTimeout(() => orb.remove(), flyMs + 700);
      orbs.push({ orb, failTimer, startX, startY, endX: tRect.left + tRect.width * 0.5, endY: tRect.top + tRect.height * 0.5, key: sc.key, info });
    }
    if (!orbs.length) return;

    const trailTimers = [];
    const hitKeys = [...new Set(orbs.map((o) => o.key))];
    try {
      // Force layout so the browser always paints the symbol start position before flying to the vessel
      void orbs[0].orb.offsetWidth;
      for (const o of orbs) {
        o.orb.style.left = `${o.endX.toFixed(1)}px`;
        o.orb.style.top = `${o.endY.toFixed(1)}px`;
        o.orb.style.transform = 'translate(-50%, -50%) scale(0.62)';
      }

      // Spawn luminous trail sparkles along each orb's path so the flight toward the vessel is unmistakably visible
      if (!rootState.lowFx) {
        [0.33, 0.66].forEach((frac) => {
          const tid = setTimeout(() => {
            for (const o of orbs) {
              const tr = document.createElement('div');
              tr.className = 'flying-orb-trail';
              tr.style.background = o.info.color;
              tr.style.boxShadow = `0 0 10px 3px ${o.info.color}`;
              tr.style.left = `${(o.startX + (o.endX - o.startX) * frac).toFixed(1)}px`;
              tr.style.top = `${(o.startY + (o.endY - o.startY) * (frac * 0.92)).toFixed(1)}px`;
              document.body.appendChild(tr);
              setTimeout(() => tr.remove(), 350);
            }
          }, Math.round(flyMs * frac));
          trailTimers.push(tid);
        });
      }

      await sleep(flyMs + 25);
      sourceCells.forEach((el) => el.classList.remove('bonus-pop-source'));

      for (const o of orbs) {
        clearTimeout(o.failTimer);
        o.orb.remove();
        const didPop = Boolean(poppedMask & o.info.bit);
        spawnParticleBurst(o.endX, o.endY, o.info.color, didPop ? 20 : 10);
      }

      sfx.vesselShimmer();
      hitKeys.forEach((k) => dom.vessels[k].classList.add('vessel-shimmer'));
      const teaseMs = state.fastBonusOn ? 200 : Math.max(180, Math.round((poppedMask ? 400 : 300) / Math.sqrt(spd)));
      await sleep(teaseMs);
      hitKeys.forEach((k) => dom.vessels[k].classList.remove('vessel-shimmer'));

      if (poppedMask) {
        const poppedKeys = hitKeys.filter((k) => Boolean(poppedMask & FEATURE_INFO[k].bit));
        if (poppedKeys.length) {
          sfx.vesselPop();
          triggerCabinetShake();
          poppedKeys.forEach((k) => dom.vessels[k].classList.add('vessel-burst-pop'));
          await sleep(state.fastBonusOn ? 200 : 320);
          poppedKeys.forEach((k) => dom.vessels[k].classList.remove('vessel-burst-pop'));
        }
      }
    } finally {
      for (const tid of trailTimers) clearTimeout(tid);
      for (const o of orbs) { clearTimeout(o.failTimer); o.orb.remove(); }
      sourceCells.forEach((el) => el.classList.remove('bonus-pop-source'));
      hitKeys.forEach((k) => {
        if (dom.vessels[k]) dom.vessels[k].classList.remove('vessel-shimmer', 'vessel-burst-pop');
      });
    }
  }

  /* =========================================================================
     8. DYNAMIC 5×3 / 6×4 / 5×4 REEL RENDERING & CLOSE-CALL SUSPENSE
     ========================================================================= */
  function sampleStops(strips) { return strips.map((st) => csprngInt(st.length)); }
  function buildGrid(strips, stops) {
    const { cols, rows } = eraMeta();
    const grid = new Array(cols);
    for (let c = 0; c < cols; c++) {
      const st = strips[c], L = st.length, s = stops[c];
      const col = new Array(rows);
      for (let r = 0; r < rows; r++) col[r] = st[(s + r) % L];
      grid[c] = col;
    }
    return grid;
  }

  function drawActiveOrbPrize() {
    if (eraId() === 'egypt') return drawOrbPrize(hasMastery());
    return E.drawEraOrbPrize(eraId(), hasMastery());
  }

  function getOrbCreditValue(prize, stake) {
    const h = eraHelpers();
    const id = eraId();
    const jpTable = eraCfg().jackpots;
    const hsScale = E.getHoldOrbScale(id);
    const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
    const patronOrbMult = (getActivePatron().passive?.orbMult || 1) * (isPatronActiveKind('holdBoost') ? 1.3 : 1);
    if (prize.tier) {
      const baseSeed = jpTable[prize.tier].seed * (prize.tier === 'GRAND' || prize.tier === 'SUPER' ? superSeedBoost : 1.0);
      return (baseSeed + (state.progMults[prize.tier] || 0)) * h.jackpotMult * hsScale * stake * patronOrbMult;
    }
    return prize.mult * h.orbCrownMult * hsScale * stake * patronOrbMult;
  }

  function getOrbLabelText(prize, stake) {
    return prize.tier ? prize.tier : fmtNum(getOrbCreditValue(prize, stake), 0);
  }

  function formatWaysCallout(wins, streakMult = 1, prefix = '') {
    if (!wins.length) return '';
    const symMeta = eraCfg().symMeta;
    const sorted = [...wins].sort((a, b) => b.payout - a.payout).slice(0, 2);
    const parts = sorted.map((w) => {
      const duelTag = w.duelMultTotal && w.duelMultTotal > 1.01 ? ` · DUEL ${w.duelMultTotal.toFixed(1)}×` : '';
      return `${w.count}× ${(symMeta[w.sym] || w.sym).toUpperCase()} (${Math.round(w.effWays)}W${duelTag})`;
    });
    const tags = [];
    if (prefix) tags.push(prefix);
    if (streakMult > 1.001) tags.push(`Streak ${streakMult.toFixed(2)}×`);
    return parts.join('  ·  ') + (tags.length ? `  [${tags.join(' + ')}]` : '');
  }

  function makeCellHTML(sym, orbPrize, wildMult, stake, extraCls = '', duelMult = null, duelReveal = false, runeSpot = 0, radarLock = 0, radarPop = false, dataRow = -1, inlineStyle = '') {
    const orbSym = eraCfg().orbSym;
    let badge = '';
    if (sym === orbSym && orbPrize) {
      const tierCls = orbPrize.tier ? ` tier-${orbPrize.tier.toLowerCase()}` : '';
      badge = `<span class="orb-label-badge${tierCls}">${getOrbLabelText(orbPrize, stake)}</span>`;
    }
    if (duelMult && sym !== 'GEAR_MULT' && sym !== 'SPLIT_BOOST') {
      badge += `<span class="duel-mult-badge${duelReveal ? ' duel-pop-reveal' : ''}">${duelMult}×</span>`;
    }
    let runeCls = '';
    if (runeSpot >= 2) {
      runeCls = runeSpot >= 8 ? ' rune-spot-cell rune-spot-high' : ' rune-spot-cell';
      badge += `<span class="rune-spot-badge">${runeSpot}×</span>`;
    }
    if (radarLock >= 2) {
      badge += `<span class="radar-lock-badge${radarPop ? ' radar-pop' : ''}"><span class="radar-lock-pill">${radarLock}×</span></span>`;
    }
    const gwCls = (sym === 'GW' || sym === 'GW_G' || sym === 'GW_R' || sym === 'GW_N' || sym === 'GW_C' || sym === 'GW_I' || sym === 'GW_W' || sym === 'GW_A') ? ' golden-wild-cell' : '';
    const blkCls = sym === 'BLANK' ? ' blank-cell' : '';
    const rowAttr = dataRow >= 0 ? ` data-row="${dataRow}"` : '';
    const styleAttr = inlineStyle ? ` style="${inlineStyle}"` : '';
    return `<div class="sym-cell ${extraCls}${gwCls}${blkCls}${runeCls}" data-sym="${sym}"${rowAttr}${styleAttr}><div class="sym-cell-inner">${getSymbolSVG(sym, wildMult, duelMult)}${badge}</div></div>`;
  }

  function renderStaticGrid(grid, orbPrizes, wildMult, stake, opts = {}) {
    const { winCellMask = null, anyWin = false, rubySet = null, surgeSet = null, shatterMask = null, strikeMask = null, duelMults = null, stickyMap = null, revealDuelSet = null, runeSpots = null, mysteryFrameSet = null, flipSet = null, gearValGrid = null, gearLitSet = null, gearSpinSet = null, gearRevealSet = null, gearHideVal = false, radarLocks = null, newRadarSet = null, paraDropSet = null, splitMap = null, splitPopSet = null, splitChargeSet = null, lockedSplits = null, splitAnimate = false, animateCols = null } = opts;
    const { cols, rows } = eraMeta();
    const cfg = eraCfg();
    const animateTracks = [];
    for (let c = 0; c < cols; c++) {
      const track = dom.reelTracks[c];
      track.classList.remove('fast-blur');
      track.style.transform = '';
      if (dom.reelCols[c]) dom.reelCols[c].classList.toggle('split-reel-locked', Boolean(lockedSplits && lockedSplits[c] >= 2));
      const colLen = grid[c].length;
      const rowUnits = [];
      let colTotalRows = 0;
      for (let r = 0; r < colLen; r++) {
        const key = `${c},${r}`;
        const u = (splitMap && splitMap[key] && splitMap[key].factor >= 2) ? splitMap[key].factor : 1;
        rowUnits.push(u);
        colTotalRows += u;
      }
      const prevColRows = colLen;
      const isExpandedCol = colTotalRows > rows;
      const shouldAnimCol = Boolean(splitAnimate && (!animateCols || animateCols.has(c)) && colTotalRows > prevColRows);
      if (isExpandedCol) {
        track.style.setProperty('--col-rows', String(colTotalRows));
        track.style.setProperty('--prev-col-rows', String(prevColRows));
        track.classList.add('reel-split-expanded');
        if (shouldAnimCol) {
          track.classList.remove('split-expanded-active');
          animateTracks.push(track);
        } else {
          track.classList.add('split-expanded-active');
        }
      } else {
        track.classList.remove('reel-split-expanded', 'split-expanded-active');
        track.style.removeProperty('--col-rows');
        track.style.removeProperty('--prev-col-rows');
      }
      let html = '';
      for (let r = 0; r < colLen; r++) {
        const sym = grid[c][r], key = `${c},${r}`, clsList = [];
        const u = rowUnits[r];
        if (strikeMask && strikeMask[c]?.[r]) clsList.push('cascade-strike');
        else if (shatterMask && shatterMask[c]?.[r]) clsList.push('cascade-shatter');
        else if (anyWin && winCellMask) clsList.push(winCellMask[c][r] ? 'win-hit' : 'win-dim');
        if (rubySet && rubySet.has(key)) clsList.push('ruby-strike');
        if (surgeSet && surgeSet.has(key)) clsList.push('emerald-surge');
        if (stickyMap && stickyMap[key]) clsList.push('sticky-duel-cell');
        if (mysteryFrameSet && mysteryFrameSet.has(key)) clsList.push('sticky-mystery-frame');
        if (flipSet && flipSet.has(key)) clsList.push('mystery-shield-flip');
        if (gearLitSet && gearLitSet.has(key)) clsList.push('gear-mult-lit');
        if (gearSpinSet && gearSpinSet.has(key)) clsList.push('gear-spinning');
        if (gearRevealSet && gearRevealSet.has(key)) clsList.push('gear-reveal-pop');
        if (paraDropSet && paraDropSet.has(key)) clsList.push('para-drop-anim');
        if (splitChargeSet && splitChargeSet.has(key)) clsList.push('split-charge-pulse');
        if (u >= 2) clsList.push('split-expanded-cell');
        if (splitPopSet && splitPopSet.has(key)) clsList.push('split-boost-pop');
        let dm = duelMults ? duelMults[key] : (stickyMap && stickyMap[key] ? stickyMap[key].mult : null);
        if (!dm && sym === 'GEAR_MULT') {
          if (gearSpinSet && gearSpinSet.has(key)) dm = '?';
          else if (!gearHideVal && gearValGrid && gearValGrid[c]?.[r]) dm = gearValGrid[c][r];
        }
        const rev = Boolean(revealDuelSet && revealDuelSet.has(key));
        const rSpot = runeSpots && runeSpots[c] ? (runeSpots[c][r] || 0) : 0;
        const rLock = radarLocks && radarLocks[key] ? radarLocks[key] : 0;
        const rPop = Boolean(newRadarSet && newRadarSet.has(key));
        const baseCls = clsList.join(' ');
        for (let copy = 0; copy < u; copy++) {
          const isBorn = shouldAnimCol && u >= 2 && copy > 0;
          const cellCls = isBorn ? `${baseCls} split-born-cell` : baseCls;
          const cellStyle = isBorn ? `--split-delay:${copy * 45}ms;` : '';
          html += makeCellHTML(sym, orbPrizes ? orbPrizes[key] : null, wildMult, stake, cellCls, dm, rev, rSpot, rLock, rPop, r, cellStyle);
        }
      }
      track.innerHTML = html;
    }
    if (animateTracks.length > 0) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          for (const tr of animateTracks) tr.classList.add('split-expanded-active');
        });
      });
    }
  }

  /* ----- Era Ambience, Cascade Multiplier Pill, Lightning Bolts & Rome Duel FX ----- */
  function rebuildEraAmbience() {
    if (!dom.eraAmbience) return;
    const id = eraId();
    const count = 14;
    let html = '';
    for (let i = 0; i < count; i++) {
      const left = ((i * 7.3 + (i % 3) * 4.1) % 94) + 3;
      const top = (id === 'rome' || id === 'camelot' || id === 'industrial') ? (68 + (i % 5) * 7) : id === 'norse' ? (6 + (i * 11) % 38) : id === 'greece' ? (12 + (i * 19) % 74) : (20 + (i * 23) % 72);
      const size = 3 + (i % 3) * 1.4;
      const dur = (id === 'greece' ? 3.4 : (id === 'rome' || id === 'camelot' || id === 'industrial') ? 4.6 : (id === 'norse' || id === 'wwii' || id === 'apollo' || id === 'modern') ? 5.2 : 6.2) + (i % 5) * 0.75;
      const delay = -((i * 0.85) % dur);
      const sway = (i % 2 === 0 ? 1 : -1) * (10 + (i % 4) * 6);
      html += `<span class="amb-mote amb-${id}" style="left:${left.toFixed(1)}%;top:${top.toFixed(1)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;--dur:${dur.toFixed(2)}s;--delay:${delay.toFixed(2)}s;--sway:${sway}px;"></span>`;
    }
    dom.eraAmbience.innerHTML = html;
    dom.eraAmbience.classList.toggle('amb-intense', runtime.hotStreak >= 2);
  }

  function setAmbienceIntensity(active) {
    if (dom.eraAmbience) dom.eraAmbience.classList.toggle('amb-intense', Boolean(active));
  }

  function showCascadeMultPill(mult, label = 'ZEUS') {
    if (!dom.cascadeMultPill) return;
    dom.cascadeMultPill.style.display = 'inline-flex';
    dom.cascadeMultPill.textContent = `${mult.toFixed(1)}× ${label}`;
    dom.cascadeMultPill.classList.remove('pill-pop');
    void dom.cascadeMultPill.offsetWidth;
    dom.cascadeMultPill.classList.add('pill-pop');
  }

  function hideCascadeMultPill() {
    if (!dom.cascadeMultPill) return;
    dom.cascadeMultPill.style.display = 'none';
    dom.cascadeMultPill.classList.remove('pill-pop');
  }

  function clearFxOverlay() {
    if (dom.fxOverlaySvg) dom.fxOverlaySvg.innerHTML = '';
  }

  function getCellCenterInViewport(col, row) {
    const colEl = dom.reelCols[col];
    const track = dom.reelTracks[col];
    const cx = colEl ? (colEl.offsetLeft + colEl.offsetWidth * 0.5) : ((col + 0.5) * 90);
    if (track) {
      const cells = track.querySelectorAll(`.sym-cell[data-row="${row}"]`);
      if (cells.length > 0) {
        let sumY = 0;
        for (const el of cells) sumY += el.offsetTop + el.offsetHeight * 0.5;
        return { cx, cy: (colEl ? colEl.offsetTop : 0) + sumY / cells.length };
      }
    }
    const cellH = getCellHeight();
    const cy = (row + 0.5) * cellH + (colEl ? colEl.offsetTop : 0);
    return { cx, cy };
  }

  function spawnGridWinPopup(coords, text, extraCls = '') {
    if (!coords || !coords.length || !dom.reelsViewport) return;
    let sx = 0, sy = 0;
    for (const pt of coords) {
      const { cx, cy } = getCellCenterInViewport(pt.col, pt.row);
      sx += cx; sy += cy;
    }
    const cx = sx / coords.length;
    const cy = Math.max(28, (sy / coords.length) - 8);
    const el = document.createElement('div');
    el.className = `grid-win-popup${extraCls ? ' ' + extraCls : ''}`;
    el.textContent = text;
    el.style.left = `${cx.toFixed(1)}px`;
    el.style.top = `${cy.toFixed(1)}px`;
    dom.reelsViewport.appendChild(el);
    setTimeout(() => el.remove(), 920);
  }

  function spawnElectricSparks(vpX, vpY, count = 5) {
    if (document.hidden || rootState.lowFx || !dom.reelsViewport) return;
    const cap = Math.min(count, Math.max(0, getParticleBudget() - activeFxParticles));
    if (cap <= 0) return;
    const vr = dom.reelsViewport.getBoundingClientRect();
    const gx = vr.left + vpX, gy = vr.top + vpY;
    for (let i = 0; i < cap; i++) {
      activeFxParticles++;
      const sp = document.createElement('div');
      sp.className = 'electric-spark';
      sp.style.left = `${gx}px`;
      sp.style.top = `${gy}px`;
      document.body.appendChild(sp);
      const ang = (Math.PI * 2 * i) / cap + (Math.random() - 0.5) * 0.65;
      const dist = 26 + Math.random() * 42;
      requestAnimationFrame(() => {
        sp.style.transform = `translate3d(${(Math.cos(ang) * dist).toFixed(1)}px, ${(Math.sin(ang) * dist).toFixed(1)}px, 0) scale(0.2)`;
        sp.style.opacity = '0';
      });
      setTimeout(() => { sp.remove(); activeFxParticles = Math.max(0, activeFxParticles - 1); }, 390);
    }
  }

  function buildLightningPath(startX, startY, endX, endY, segs = 6) {
    const pts = [`M ${startX.toFixed(1)} ${startY.toFixed(1)}`];
    let branchD = '';
    for (let i = 1; i < segs; i++) {
      const f = i / segs;
      const jitter = (Math.random() - 0.5) * 26;
      const px = startX + (endX - startX) * f + jitter;
      const py = startY + (endY - startY) * f;
      pts.push(`L ${px.toFixed(1)} ${py.toFixed(1)}`);
      if (i === Math.floor(segs * 0.55)) {
        const bx = px + (jitter >= 0 ? 18 : -18) + (Math.random() - 0.5) * 10;
        const by = py + 18 + Math.random() * 14;
        branchD = `M ${px.toFixed(1)} ${py.toFixed(1)} L ${bx.toFixed(1)} ${by.toFixed(1)}`;
      }
    }
    pts.push(`L ${endX.toFixed(1)} ${endY.toFixed(1)}`);
    return { mainD: pts.join(' '), branchD };
  }

  async function playOlympusLightningStorm() {
    if (document.hidden || !dom.cabinetEventFx) return;
    ensureMobilePlayForBonus();
    const baseMs = state.fastBonusOn ? 520 : (rootState.lowFx ? 460 : 1050);
    const durMs = scaleBonusMs(baseMs, 340);
    const durSec = (durMs / 1000).toFixed(2);
    const boltsCount = rootState.lowFx ? 4 : 8;
    const W = 600, H = 400;
    let svgBolts = '';
    let spotsHtml = '';
    const spdScale = state.fastBonusOn ? 1.8 : getBonusSpeed();
    for (let i = 0; i < boltsCount; i++) {
      const endX = 52 + (i * ((W - 104) / Math.max(1, boltsCount - 1))) + (Math.random() - 0.5) * 28;
      const startX = endX + (Math.random() - 0.5) * 70;
      const endY = H * (0.56 + Math.random() * 0.34);
      const { mainD, branchD } = buildLightningPath(startX, -10, endX, endY, 7);
      const delay = ((i * 0.055) / spdScale).toFixed(2);
      const bDur = Math.max(0.24, 0.44 / Math.sqrt(spdScale)).toFixed(2);
      svgBolts += `<path class="storm-bolt-glow" style="--bolt-delay:${delay}s;--bolt-dur:${bDur}s;" d="${mainD}"/>`;
      svgBolts += `<path class="storm-bolt-core" style="--bolt-delay:${delay}s;--bolt-dur:${bDur}s;" d="${mainD}"/>`;
      if (branchD) {
        svgBolts += `<path class="storm-bolt-glow" style="stroke-width:7;--bolt-delay:${delay}s;--bolt-dur:${bDur}s;" d="${branchD}"/>`;
        svgBolts += `<path class="storm-bolt-core" style="stroke-width:2.4;--bolt-delay:${delay}s;--bolt-dur:${bDur}s;" d="${branchD}"/>`;
      }
      const px = ((endX / W) * 100).toFixed(1);
      const py = ((endY / H) * 100).toFixed(1);
      spotsHtml += `<div class="storm-flash-spot" style="left:${px}%;top:${py}%;--bolt-delay:${delay}s;--bolt-dur:${bDur}s;"></div>`;
    }
    dom.cabinetEventFx.style.setProperty('--fx-dur', `${durSec}s`);
    dom.cabinetEventFx.className = 'cabinet-event-fx';
    dom.cabinetEventFx.innerHTML = `<div class="storm-backdrop"></div><svg class="storm-bolts-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${svgBolts}</svg>${spotsHtml}`;
    void dom.cabinetEventFx.offsetWidth;
    dom.cabinetEventFx.className = 'cabinet-event-fx storm-active';
    sfx.lightningStorm();
    triggerCabinetShake();
    triggerHaptic([30, 45, 40]);
    const pt = getViewportCenter();
    spawnParticleBurst(pt.x, pt.y, '#6ce8ff', 24);
    await sleep(durMs);
    dom.cabinetEventFx.className = 'cabinet-event-fx';
    dom.cabinetEventFx.innerHTML = '';
  }

  async function playPoseidonWaveSurge() {
    if (document.hidden || !dom.cabinetEventFx) return;
    ensureMobilePlayForBonus();
    const baseMs = state.fastBonusOn ? 560 : (rootState.lowFx ? 480 : 1120);
    const durMs = scaleBonusMs(baseMs, 360);
    const durSec = (durMs / 1000).toFixed(2);
    const bubbleCount = rootState.lowFx ? 0 : 14;
    const spdScale = state.fastBonusOn ? 1.8 : getBonusSpeed();
    let bubblesHtml = '';
    for (let i = 0; i < bubbleCount; i++) {
      const left = 6 + ((i * 7.4) % 88);
      const sz = 6 + (i % 4) * 3;
      const dly = ((i % 5) * 0.055 / spdScale).toFixed(2);
      bubblesHtml += `<span class="wave-bubble" style="left:${left.toFixed(1)}%;width:${sz}px;height:${sz}px;--b-delay:${dly}s;"></span>`;
    }
    dom.cabinetEventFx.style.setProperty('--fx-dur', `${durSec}s`);
    dom.cabinetEventFx.className = 'cabinet-event-fx';
    dom.cabinetEventFx.innerHTML = `
      <div class="wave-backdrop"></div>
      <svg class="poseidon-wave-layer poseidon-wave-back" viewBox="0 0 600 320" preserveAspectRatio="none">
        <path d="M0,78 Q75,24 150,68 T300,62 T450,70 T600,56 L600,320 L0,320 Z" fill="rgba(12, 82, 128, 0.90)"/>
        <path d="M0,78 Q75,24 150,68 T300,62 T450,70 T600,56" fill="none" stroke="rgba(126, 236, 255, 0.82)" stroke-width="6"/>
      </svg>
      <svg class="poseidon-wave-layer poseidon-wave-mid" viewBox="0 0 600 320" preserveAspectRatio="none">
        <path d="M0,96 Q90,34 180,86 T360,78 T540,90 L600,76 L600,320 L0,320 Z" fill="rgba(16, 126, 158, 0.92)"/>
        <path d="M0,96 Q90,34 180,86 T360,78 T540,90 L600,76" fill="none" stroke="rgba(176, 255, 246, 0.92)" stroke-width="7"/>
      </svg>
      <svg class="poseidon-wave-layer poseidon-wave-front" viewBox="0 0 600 320" preserveAspectRatio="none">
        <path d="M0,118 Q65,54 140,104 T290,96 T440,110 T600,92 L600,320 L0,320 Z" fill="rgba(26, 168, 178, 0.88)"/>
        <path d="M0,118 Q65,54 140,104 T290,96 T440,110 T600,92" fill="none" stroke="#e4ffff" stroke-width="8"/>
      </svg>
      ${bubblesHtml}`;
    void dom.cabinetEventFx.offsetWidth;
    dom.cabinetEventFx.className = 'cabinet-event-fx wave-active';
    sfx.oceanWave();
    triggerCabinetShake();
    triggerHaptic([26, 40, 36]);
    const pt = getViewportCenter();
    spawnParticleBurst(pt.x, pt.y, '#62f5e0', 24);
    await sleep(durMs);
    dom.cabinetEventFx.className = 'cabinet-event-fx';
    dom.cabinetEventFx.innerHTML = '';
  }

  async function runCabinetEventFx(html, { baseMs = 1040, fastMs = 500, sfxFn = null, burstColor = '#ffe484', haptic = [28, 40, 36] } = {}) {
    if (document.hidden || !dom.cabinetEventFx) return;
    ensureMobilePlayForBonus();
    const rawMs = state.fastBonusOn ? fastMs : (rootState.lowFx ? Math.round(baseMs * 0.5) : baseMs);
    const durMs = scaleBonusMs(rawMs, 320);
    const durSec = (durMs / 1000).toFixed(2);
    dom.cabinetEventFx.style.setProperty('--fx-dur', `${durSec}s`);
    dom.cabinetEventFx.className = 'cabinet-event-fx';
    dom.cabinetEventFx.innerHTML = html;
    void dom.cabinetEventFx.offsetWidth;
    dom.cabinetEventFx.className = 'cabinet-event-fx fx-active';
    if (sfxFn) sfxFn();
    triggerCabinetShake();
    triggerHaptic(haptic);
    const pt = getViewportCenter();
    spawnParticleBurst(pt.x, pt.y, burstColor, 24);
    await sleep(durMs);
    dom.cabinetEventFx.className = 'cabinet-event-fx';
    dom.cabinetEventFx.innerHTML = '';
  }

  async function playColosseumBattleTrigger() {
    const embers = rootState.lowFx ? '' : Array.from({ length: 16 }, (_, i) => {
      const left = 6 + ((i * 6.2) % 88);
      const sz = 5 + (i % 3) * 3;
      const dly = ((i % 5) * 0.05).toFixed(2);
      const drift = ((i % 2 === 0 ? 1 : -1) * (14 + (i % 4) * 10)).toFixed(0);
      return `<span class="rome-ember" style="left:${left.toFixed(1)}%;width:${sz}px;height:${sz}px;--e-delay:${dly}s;--e-drift:${drift}px;"></span>`;
    }).join('');
    await runCabinetEventFx(`
      <div class="rome-fire-backdrop"></div>
      <div class="arena-gate arena-gate-l"></div>
      <div class="arena-gate arena-gate-r"></div>
      <svg class="arena-clash-svg" viewBox="0 0 600 400" preserveAspectRatio="none">
        <path class="arena-slash" d="M 80 40 L 520 360"/>
        <path class="arena-slash" style="animation-delay:0.08s;" d="M 520 40 L 80 360"/>
      </svg>
      ${embers}`, { baseMs: 1060, fastMs: 520, sfxFn: () => sfx.arenaRoar(), burstColor: '#ff7a2e' });
  }

  async function playCaesarTriumphTrigger() {
    const coins = rootState.lowFx ? '' : Array.from({ length: 18 }, (_, i) => {
      const left = 5 + ((i * 5.3) % 90);
      const dly = ((i % 6) * 0.055).toFixed(2);
      return `<span class="rain-coin" style="left:${left.toFixed(1)}%;--c-delay:${dly}s;"></span>`;
    }).join('');
    await runCabinetEventFx(`
      <div class="caesar-backdrop"></div>
      <div class="imperial-banner"><span class="ib-sub">CAESAR TRIUMPH</span><span class="ib-main">SPQR</span></div>
      ${coins}`, { baseMs: 1050, fastMs: 520, sfxFn: () => sfx.imperialFanfare(), burstColor: '#ffd454' });
  }

  async function playChariotRaceTrigger() {
    const streaks = Array.from({ length: rootState.lowFx ? 4 : 10 }, (_, i) => {
      const top = 10 + i * 8.5;
      const w = 120 + (i % 3) * 70;
      const dly = ((i % 4) * 0.06).toFixed(2);
      return `<span class="speed-streak" style="top:${top.toFixed(1)}%;width:${w}px;--s-delay:${dly}s;"></span>`;
    }).join('');
    await runCabinetEventFx(`
      <div class="chariot-backdrop"></div>
      ${streaks}`, { baseMs: 960, fastMs: 480, sfxFn: () => sfx.chariotThunder(), burstColor: '#ffbe42' });
  }

  async function playRagnarokAuroraTrigger() {
    const flakes = rootState.lowFx ? '' : Array.from({ length: 18 }, (_, i) => {
      const left = 12 + ((i * 5.8) % 95);
      const sz = 4 + (i % 3) * 2.5;
      const dly = ((i % 6) * 0.055).toFixed(2);
      return `<span class="blizzard-flake" style="left:${left.toFixed(1)}%;width:${sz}px;height:${sz}px;--f-delay:${dly}s;"></span>`;
    }).join('');
    const runes = ['ᚦ', 'ᚨ', 'ᚱ', 'ᚲ', 'ᛟ'].map((g, i) =>
      `<span class="rag-rune-glyph" style="left:${(18 + i * 16)}%;top:${(44 + (i % 2 ? 12 : -8))}%;--r-delay:${(i * 0.06).toFixed(2)}s;">${g}</span>`
    ).join('');
    await runCabinetEventFx(`
      <div class="aurora-backdrop"></div>
      <div class="aurora-ribbon aurora-r1"></div>
      <div class="aurora-ribbon aurora-r2"></div>
      ${flakes}${runes}`, { baseMs: 1120, fastMs: 540, sfxFn: () => sfx.auroraBlizzard(), burstColor: '#78f5be' });
  }

  async function playValhallaBifrostTrigger() {
    await runCabinetEventFx(`
      <div class="bifrost-backdrop"></div>
      <div class="bifrost-beam"></div>
      <div class="bifrost-ring" style="--ring-d:0.12s;"></div>
      <div class="bifrost-ring" style="--ring-d:0.26s;border-color:#78f5be;"></div>
      <div class="bifrost-ring" style="--ring-d:0.40s;border-color:#82d8ff;"></div>`, { baseMs: 1080, fastMs: 520, sfxFn: () => sfx.bifrostBeam(), burstColor: '#82f0ff' });
  }

  async function playNineRealmsYggdrasilTrigger() {
    await runCabinetEventFx(`
      <div class="yggdrasil-backdrop"></div>
      <svg class="yggdrasil-svg" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice">
        <circle cx="300" cy="145" r="126" fill="rgba(46, 212, 152, 0.36)" stroke="#78f5be" stroke-width="3"/>
        <circle cx="215" cy="170" r="82" fill="rgba(56, 232, 178, 0.30)"/>
        <circle cx="385" cy="170" r="82" fill="rgba(56, 232, 178, 0.30)"/>
        <path d="M300,360 L300,130 M300,235 L205,155 M300,235 L395,155 M300,190 L245,115 M300,190 L355,115 M300,315 L175,385 M300,315 L425,385 M300,330 L240,395 M300,330 L360,395" fill="none" stroke="#ffe484" stroke-width="11" stroke-linecap="round"/>
      </svg>`, { baseMs: 1040, fastMs: 500, sfxFn: () => sfx.yggdrasilBloom(), burstColor: '#66f5be' });
  }

  async function playEgyptSolarEclipseTrigger() {
    await runCabinetEventFx(`
      <div class="eclipse-backdrop"></div>
      <div class="eclipse-rays"></div>
      <div class="eclipse-disc"></div>`, { baseMs: 1080, fastMs: 520, sfxFn: () => sfx.solarEclipse(), burstColor: '#ffd454' });
  }

  async function playEgyptSandstormTrigger() {
    const gusts = Array.from({ length: rootState.lowFx ? 4 : 10 }, (_, i) => {
      const top = 8 + i * 9;
      const dly = ((i % 5) * 0.055).toFixed(2);
      return `<span class="sand-gust" style="top:${top.toFixed(1)}%;--g-delay:${dly}s;"></span>`;
    }).join('');
    await runCabinetEventFx(`
      <div class="sandstorm-backdrop"></div>
      ${gusts}`, { baseMs: 1020, fastMs: 500, sfxFn: () => sfx.sandstormRush(), burstColor: '#f6c854' });
  }

  async function playDragonHoardTrigger() {
    const coins = rootState.lowFx ? '' : Array.from({ length: 14 }, (_, i) => {
      const left = 6 + ((i * 6.8) % 88);
      const dly = ((i % 5) * 0.06).toFixed(2);
      return `<span class="rain-coin" style="left:${left.toFixed(1)}%;--c-delay:${dly}s;"></span>`;
    }).join('');
    await runCabinetEventFx(`
      <div class="dragon-fire-backdrop"></div>
      <div class="dragon-flame-wave" style="top:12%;--df-d:0s;"></div>
      <div class="dragon-flame-wave" style="top:44%;--df-d:0.1s;"></div>
      ${coins}`, { baseMs: 1080, fastMs: 520, sfxFn: () => sfx.dragonRoar(), burstColor: '#ff8a2e' });
  }

  async function playCamelotSiegeTrigger() {
    await runCabinetEventFx(`
      <div class="excalibur-sky-backdrop"></div>
      <svg class="excalibur-sky-sword" viewBox="0 0 140 260">
        <polygon points="70,10 84,42 80,176 60,176 56,42" fill="#eef8ff" stroke="#ffe484" stroke-width="3"/>
        <line x1="70" y1="22" x2="70" y2="172" stroke="#ffffff" stroke-width="4"/>
        <rect x="24" y="168" width="92" height="16" rx="6" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.4"/>
        <rect x="61" y="184" width="18" height="46" rx="4" fill="#8f181d" stroke="#ffe484" stroke-width="2"/>
        <circle cx="70" cy="238" r="14" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.4"/>
      </svg>
      <div class="bifrost-ring" style="--ring-d:0.22s;border-color:#ffe484;"></div>
      <div class="bifrost-ring" style="--ring-d:0.36s;border-color:#78f5be;"></div>`, { baseMs: 1100, fastMs: 540, sfxFn: () => sfx.excaliburRing(), burstColor: '#ffe484' });
  }

  async function playJoustTrigger() {
    await runCabinetEventFx(`
      <div class="chariot-backdrop"></div>
      <div class="joust-lance joust-lance-l"></div>
      <div class="joust-lance joust-lance-r"></div>
      <div class="bifrost-ring" style="--ring-d:0.32s;border-color:#ffe89e;"></div>`, { baseMs: 1020, fastMs: 500, sfxFn: () => sfx.joustClash(), burstColor: '#ffcf54' });
  }

  async function playDragonLairTrigger() {
    await runCabinetEventFx(`
      <div class="dragon-fire-backdrop"></div>
      <svg class="lair-eye-wrap" viewBox="0 0 220 90">
        <polygon points="18,32 88,52 38,68" fill="#ffe866" stroke="#ff5e1c" stroke-width="3"/>
        <polygon points="202,32 132,52 182,68" fill="#ffe866" stroke="#ff5e1c" stroke-width="3"/>
        <ellipse cx="52" cy="49" rx="5" ry="13" fill="#180506"/>
        <ellipse cx="168" cy="49" rx="5" ry="13" fill="#180506"/>
      </svg>`, { baseMs: 1080, fastMs: 520, sfxFn: () => sfx.dragonRoar(), burstColor: '#ff642e' });
  }

  function easeOutGravityBounce(t) {
    if (t >= 1) return 1;
    if (t < 0.78) {
      const u = t / 0.78;
      return u * u;
    }
    const u = (t - 0.78) / 0.22;
    return 1 - Math.sin(u * Math.PI) * 0.055;
  }

  async function animateGreeceCascadeStep(stp, orbMap, wildMult, stake, streakMult, stepIdx, opts = {}) {
    const { label = 'ZEUS' } = opts;
    const { cols, rows } = eraMeta();
    const cellH = getCellHeight();
    const speedFactor = Math.min(2.6, Math.sqrt(getMotorMult()) * getActiveSpinSpeed());

    setAmbienceIntensity(true);

    // Ensure every Pearl on current grid has an orb prize badge
    if (hasP1()) {
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const key = `${c},${r}`;
          if (stp.grid[c][r] === 'PEARL' && !orbMap[key]) orbMap[key] = E.drawEraOrbPrize('greece', hasMastery());
        }
      }
    }

    // Collect every struck cell
    const struck = [];
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        if (stp.shatterMask[c][r]) struck.push({ col: c, row: r });
      }
    }

    // Phase 1: Render pre-shatter grid, strike every winning icon with jagged SVG lightning bolts
    renderStaticGrid(stp.grid, orbMap, wildMult, stake, {
      winCellMask: stp.shatterMask,
      anyWin: true,
      strikeMask: stp.shatterMask,
    });

    if (dom.fxOverlaySvg && dom.reelsViewport) {
      const vpW = dom.reelsViewport.clientWidth || 540;
      const vpH = dom.reelsViewport.clientHeight || (cellH * rows);
      dom.fxOverlaySvg.setAttribute('viewBox', `0 0 ${vpW} ${vpH}`);
      let svgHtml = '';
      for (const pt of struck) {
        const { cx, cy } = getCellCenterInViewport(pt.col, pt.row);
        const startX = cx + (Math.random() - 0.5) * 34;
        const segs = Math.max(4, Math.min(8, Math.round(cy / 42)));
        const { mainD, branchD } = buildLightningPath(startX, -6, cx, cy, segs);
        svgHtml += `<path class="lightning-bolt-outer" d="${mainD}"/>`;
        svgHtml += `<path class="lightning-bolt-core" d="${mainD}"/>`;
        if (branchD) {
          svgHtml += `<path class="lightning-bolt-outer" style="stroke-width:4;" d="${branchD}"/>`;
          svgHtml += `<path class="lightning-bolt-core" style="stroke-width:1.6;" d="${branchD}"/>`;
        }
        svgHtml += `<circle class="lightning-impact-ring" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="18"/>`;
        spawnElectricSparks(cx, cy, 4);
      }
      dom.fxOverlaySvg.innerHTML = svgHtml;
    }

    sfx.lightningStrike(stepIdx + 1);
    showCascadeMultPill(stp.cascadeMult, label);
    const stepDisplayWin = stp.stepWin * streakMult;
    spawnGridWinPopup(struck, `+${fmtNum(stepDisplayWin)} Dr · ${stp.cascadeMult.toFixed(1)}×`);
    dom.winTickerMsg.textContent = formatWaysCallout(stp.wins, streakMult, `CASCADE ×${stepIdx + 1} · ${stp.cascadeMult.toFixed(1)}× ${label}`);

    await sleep(Math.round(230 / speedFactor));

    // Phase 2: Vaporize struck icons so they visibly disappear leaving open gaps
    for (const pt of struck) {
      const cellEl = dom.reelTracks[pt.col]?.children[pt.row];
      if (cellEl) {
        cellEl.classList.remove('cascade-strike');
        cellEl.classList.add('cascade-vaporize');
      }
    }
    await sleep(Math.round(235 / speedFactor));
    clearFxOverlay();

    // Phase 3: Render post-gravity nextGrid and smoothly fall surviving + new symbols into place
    const nextOrbs = {};
    if (hasP1()) {
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          if (stp.nextGrid[c][r] === 'PEARL') {
            const srcRow = r - stp.dropRows[c][r];
            const prevKey = `${c},${srcRow}`;
            nextOrbs[`${c},${r}`] = (srcRow >= 0 && orbMap[prevKey]) ? orbMap[prevKey] : E.drawEraOrbPrize('greece', hasMastery());
          }
        }
      }
    }
    renderStaticGrid(stp.nextGrid, nextOrbs, wildMult, stake);

    // Position every dropping cell at its exact pre-fall offset
    const dropping = [];
    for (let c = 0; c < cols; c++) {
      const track = dom.reelTracks[c];
      for (let r = 0; r < rows; r++) {
        const dRows = stp.dropRows[c][r];
        if (dRows > 0 && track.children[r]) {
          const el = track.children[r];
          const startY = -dRows * cellH;
          el.style.transform = `translateY(${Math.round(startY)}px)`;
          dropping.push({ el, startY, delayMs: c * 22 });
        }
      }
    }

    if (dropping.length > 0) {
      void dom.reelsViewport.offsetHeight;
      const dropDur = Math.round(330 / speedFactor);
      const t0 = performance.now();
      await abortablePromise((resolve, _rej, isSettled) => {
        function frame(now) {
          if (isSettled()) return;
          let allDone = true;
          for (const item of dropping) {
            const elapsed = now - t0 - item.delayMs;
            if (elapsed <= 0) {
              allDone = false;
              continue;
            }
            const p = Math.min(1, elapsed / dropDur);
            const eased = easeOutGravityBounce(p);
            const curY = item.startY * (1 - eased);
            item.el.style.transform = p >= 1 ? '' : `translateY(${Math.round(curY)}px)`;
            if (p < 1) allDone = false;
          }
          if (allDone) resolve();
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
      sfx.cascadeLand();
    }

    showCascadeMultPill(stp.nextCascadeMult, label);
    await sleep(Math.round(95 / speedFactor));
    return nextOrbs;
  }

  async function animateNorseClusterStep(stp, orbMap, wildMult, stake, streakMult, stepIdx, opts = {}) {
    const { label = 'RUNES' } = opts;
    const { cols, rows } = eraMeta();
    const cellH = getCellHeight();
    const speedFactor = Math.min(2.6, Math.sqrt(getMotorMult()) * getActiveSpinSpeed());

    setAmbienceIntensity(true);

    if (hasP1()) {
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const key = `${c},${r}`;
          if (stp.grid[c][r] === 'BIFROST' && !orbMap[key]) orbMap[key] = E.drawEraOrbPrize('norse', hasMastery());
        }
      }
    }

    const struck = [];
    const leveledSpots = [];
    let peakSpot = 0;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        if (stp.shatterMask[c][r]) struck.push({ col: c, row: r });
        const beforeSp = (stp.beforeSpots && stp.beforeSpots[c] && stp.beforeSpots[c][r]) || 0;
        const sp = stp.afterSpots[c][r] || 0;
        if (sp > beforeSp && sp >= 2) leveledSpots.push({ col: c, row: r, val: sp });
        if (sp > peakSpot) peakSpot = sp;
      }
    }

    // Phase 1: Bifrost Rainbow Shimmer across winning 5+ clusters before they shatter
    renderStaticGrid(stp.grid, orbMap, wildMult, stake, {
      winCellMask: stp.shatterMask,
      anyWin: true,
      runeSpots: stp.beforeSpots,
    });
    for (const pt of struck) {
      const cellEl = dom.reelTracks[pt.col]?.children[pt.row];
      if (cellEl) cellEl.classList.add('norse-cluster-shimmer');
    }

    if (peakSpot >= 2) showCascadeMultPill(peakSpot, label);
    const stepDisplayWin = stp.stepWin * streakMult;
    spawnGridWinPopup(struck, `+${fmtNum(stepDisplayWin)} Rn${peakSpot >= 2 ? ` · ${peakSpot}× RUNE` : ''}`);
    const symMeta = eraCfg().symMeta;
    const topW = [...stp.wins].sort((a, b) => b.payout - a.payout).slice(0, 2);
    const msg = topW.map((w) => `${w.size}× ${(symMeta[w.sym] || w.sym).toUpperCase()}${w.spotMultSum > 1 ? ` (${w.spotMultSum}× RUNES)` : ''}`).join('  ·  ');
    dom.winTickerMsg.textContent = `${msg}  [CLUSTER ×${stepIdx + 1}${streakMult > 1.001 ? ` + Streak ${streakMult.toFixed(2)}×` : ''}]`;

    await sleep(Math.round(165 / speedFactor));

    // Phase 2: Icy Frost Fracture & Shatter
    if (dom.fxOverlaySvg && dom.reelsViewport) {
      const vpW = dom.reelsViewport.clientWidth || 540;
      const vpH = dom.reelsViewport.clientHeight || (cellH * rows);
      dom.fxOverlaySvg.setAttribute('viewBox', `0 0 ${vpW} ${vpH}`);
      let svgHtml = '';
      for (const pt of struck) {
        const { cx, cy } = getCellCenterInViewport(pt.col, pt.row);
        const rad = Math.min(26, Math.round(cellH * 0.38));
        svgHtml += `<path class="frost-crack-line" d="M ${(cx - rad).toFixed(1)} ${(cy - rad * 0.5).toFixed(1)} L ${cx.toFixed(1)} ${cy.toFixed(1)} L ${(cx + rad).toFixed(1)} ${(cy + rad * 0.4).toFixed(1)} M ${(cx + rad * 0.45).toFixed(1)} ${(cy - rad).toFixed(1)} L ${cx.toFixed(1)} ${cy.toFixed(1)} L ${(cx - rad * 0.45).toFixed(1)} ${(cy + rad).toFixed(1)}"/>`;
        svgHtml += `<circle class="rune-frost-ring" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="15"/>`;
        spawnElectricSparks(cx, cy, 3);
      }
      dom.fxOverlaySvg.innerHTML = svgHtml;
    }

    sfx.frostBurst();
    for (const pt of struck) {
      const cellEl = dom.reelTracks[pt.col]?.children[pt.row];
      if (cellEl) {
        cellEl.classList.remove('norse-cluster-shimmer');
        cellEl.classList.add('norse-ice-shatter');
      }
    }
    await sleep(Math.round(230 / speedFactor));
    clearFxOverlay();

    // Phase 3: Smooth Gravity Cascade Fall
    const nextOrbs = {};
    if (hasP1()) {
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          if (stp.nextGrid[c][r] === 'BIFROST') {
            const srcRow = r - stp.dropRows[c][r];
            const prevKey = `${c},${srcRow}`;
            nextOrbs[`${c},${r}`] = (srcRow >= 0 && orbMap[prevKey]) ? orbMap[prevKey] : E.drawEraOrbPrize('norse', hasMastery());
          }
        }
      }
    }
    renderStaticGrid(stp.nextGrid, nextOrbs, wildMult, stake, { runeSpots: stp.afterSpots });

    const dropping = [];
    for (let c = 0; c < cols; c++) {
      const track = dom.reelTracks[c];
      for (let r = 0; r < rows; r++) {
        const dRows = stp.dropRows[c][r];
        if (dRows > 0 && track.children[r]) {
          const el = track.children[r];
          const startY = -dRows * cellH;
          el.style.transform = `translateY(${Math.round(startY)}px)`;
          dropping.push({ el, startY, delayMs: c * 20 });
        }
      }
    }

    if (dropping.length > 0) {
      void dom.reelsViewport.offsetHeight;
      const dropDur = Math.round(310 / speedFactor);
      const t0 = performance.now();
      await abortablePromise((resolve, _rej, isSettled) => {
        function frame(now) {
          if (isSettled()) return;
          let allDone = true;
          for (const item of dropping) {
            const elapsed = now - t0 - item.delayMs;
            if (elapsed <= 0) { allDone = false; continue; }
            const p = Math.min(1, elapsed / dropDur);
            const eased = easeOutGravityBounce(p);
            const curY = item.startY * (1 - eased);
            item.el.style.transform = p >= 1 ? '' : `translateY(${Math.round(curY)}px)`;
            if (p < 1) allDone = false;
          }
          if (allDone) resolve();
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
      sfx.cascadeLand();
    }

    // Phase 4: Glowing Frost Burst on every Rune Multiplier Spot that just leveled up!
    if (leveledSpots.length > 0) {
      if (dom.fxOverlaySvg && dom.reelsViewport) {
        const vpW = dom.reelsViewport.clientWidth || 540;
        const vpH = dom.reelsViewport.clientHeight || (cellH * rows);
        dom.fxOverlaySvg.setAttribute('viewBox', `0 0 ${vpW} ${vpH}`);
        let spotSvg = '';
        for (const ls of leveledSpots) {
          const { cx, cy } = getCellCenterInViewport(ls.col, ls.row);
          spotSvg += `<circle class="rune-frost-ring" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="19"/>`;
          const cellEl = dom.reelTracks[ls.col]?.children[ls.row];
          if (cellEl) cellEl.classList.add('rune-levelup-burst');
        }
        dom.fxOverlaySvg.innerHTML = spotSvg;
      }
      await sleep(Math.round(160 / speedFactor));
      clearFxOverlay();
    } else {
      await sleep(Math.round(85 / speedFactor));
    }
    return nextOrbs;
  }

  async function animateRomeDuelReveal(duelMults, grid, orbPrizes, wildMult, stake, opts = {}) {
    const { stickyMap = null, winCellMask = null, anyWin = false, clashKeys = null, upgradedSet = null, popupLabel = null } = opts;
    const keys = clashKeys ? Array.from(clashKeys) : Object.keys(duelMults || {});
    if (!keys.length) return;

    const { rows } = eraMeta();
    const cellH = getCellHeight();
    setAmbienceIntensity(true);

    const pts = [];
    let maxMult = 0;
    for (const k of keys) {
      const [c, r] = k.split(',').map(Number);
      pts.push({ col: c, row: r, key: k, isUpgrade: Boolean(upgradedSet && upgradedSet.has(k)) });
      const m = (duelMults && duelMults[k]) || (stickyMap && stickyMap[k]?.mult) || 0;
      if (m > maxMult) maxMult = m;
    }

    if (dom.fxOverlaySvg && dom.reelsViewport) {
      const vpW = dom.reelsViewport.clientWidth || 540;
      const vpH = dom.reelsViewport.clientHeight || (cellH * rows);
      const vr = dom.reelsViewport.getBoundingClientRect();
      dom.fxOverlaySvg.setAttribute('viewBox', `0 0 ${vpW} ${vpH}`);
      let svgHtml = '';
      for (const pt of pts) {
        const { cx, cy } = getCellCenterInViewport(pt.col, pt.row);
        const s = 30;
        svgHtml += `<path class="duel-blade" d="M ${(cx - s).toFixed(1)} ${(cy - s).toFixed(1)} L ${(cx + s).toFixed(1)} ${(cy + s).toFixed(1)}"/>`;
        svgHtml += `<path class="duel-blade" style="animation-delay:0.04s;" d="M ${(cx + s).toFixed(1)} ${(cy - s).toFixed(1)} L ${(cx - s).toFixed(1)} ${(cy + s).toFixed(1)}"/>`;
        svgHtml += `<polygon class="duel-clash-flash" points="${cx},${cy - 14} ${cx + 4},${cy - 4} ${cx + 14},${cy} ${cx + 4},${cy + 4} ${cx},${cy + 14} ${cx - 4},${cy + 4} ${cx - 14},${cy} ${cx - 4},${cy - 4}"/>`;
        if (pt.isUpgrade) {
          svgHtml += `<circle class="duel-shield-ring" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="22"/>`;
        }
        spawnParticleBurst(vr.left + cx, vr.top + cy, pt.isUpgrade ? '#ff822e' : '#ffd86b', pt.isUpgrade ? 12 : 7);
      }
      dom.fxOverlaySvg.innerHTML = svgHtml;
    }

    const duelSpeed = Math.min(2.4, Math.sqrt(getMotorMult()) * getActiveSpinSpeed());
    sfx.duelClash();
    if (maxMult >= 5 || (upgradedSet && upgradedSet.size > 0)) triggerCabinetShake();
    await sleep(Math.round(215 / duelSpeed));

    renderStaticGrid(grid, orbPrizes, wildMult, stake, {
      winCellMask, anyWin, duelMults, stickyMap,
      revealDuelSet: new Set(keys),
    });

    if (upgradedSet && upgradedSet.size > 0) {
      for (const pt of pts) {
        if (pt.isUpgrade) {
          const cellEl = dom.reelTracks[pt.col]?.children[pt.row];
          if (cellEl) cellEl.classList.add('sticky-shield-bash');
        }
      }
    }

    spawnGridWinPopup(pts, popupLabel || `GLADIATOR DUEL ${maxMult}×!`, 'rome-duel-pop');
    await sleep(Math.round(275 / duelSpeed));
    clearFxOverlay();
  }

  async function animateCamelotReveal(ev, rawGrid, orbPrizes, wildMult, stake, opts = {}) {
    const { stickyFrames = null } = opts;
    const speed = Math.min(2.2, Math.sqrt(getMotorMult()) * getActiveSpinSpeed());
    const hasMystery = ev.mysteryCoords && ev.mysteryCoords.length > 0;
    const expCols = Object.keys(ev.expandedReels || {}).map(Number).sort((a, b) => a - b);
    const hasExpand = expCols.length > 0;

    // Build per-cell multiplier badge map for Expanded Excalibur Reels
    const excalMults = {};
    const excalRevealKeys = new Set();
    for (const c of expCols) {
      const m = ev.expandedReels[c].mult;
      for (let r = 0; r < 4; r++) {
        if (ev.resolvedGrid[c][r] === 'W_C' || ev.resolvedGrid[c][r] === 'GW_C') {
          excalMults[`${c},${r}`] = m;
          excalRevealKeys.add(`${c},${r}`);
        }
      }
    }

    // Working display grid starts from the raw landed grid (showing closed Mystery Shields & unexpanded wilds)
    const dispGrid = rawGrid.map((col) => [...col]);
    if (stickyFrames && stickyFrames.size > 0) {
      for (const k of stickyFrames) {
        const [cc, rr] = k.split(',').map(Number);
        if (!E.isCamelotScatter(dispGrid[cc][rr]) && dispGrid[cc][rr] !== 'SOVEREIGN' && !E.isCamelotWild(dispGrid[cc][rr])) {
          dispGrid[cc][rr] = 'MYSTERY';
        }
      }
    }

    // 1. Slowed Dramatic 3D Knight Mystery Shield Card-Flip Wave (~0.75s at 1×)
    if (hasMystery) {
      renderStaticGrid(dispGrid, orbPrizes, wildMult, stake, { mysteryFrameSet: stickyFrames });
      for (const pt of ev.mysteryCoords) {
        const el = dom.reelTracks[pt.col]?.children?.[pt.row];
        if (el) el.classList.add('mystery-shield-charge');
      }
      sfx.vesselShimmer();
      await sleep(Math.round(230 / speed));

      // Group Mystery coords by column for a smooth left-to-right 3D flip wave
      const byCol = new Map();
      for (const pt of ev.mysteryCoords) {
        if (!byCol.has(pt.col)) byCol.set(pt.col, []);
        byCol.get(pt.col).push(pt);
      }
      const colsOrdered = Array.from(byCol.keys()).sort((a, b) => a - b);
      const flipHalfMs = Math.max(90, Math.round(165 / speed));
      const flipInMs = Math.max(120, Math.round(240 / speed));
      const colStaggerMs = Math.max(45, Math.round(85 / speed));
      const vr = dom.reelsViewport.getBoundingClientRect();

      const colPromises = colsOrdered.map((colIdx, waveIdx) => (async () => {
        if (waveIdx > 0) await sleep(waveIdx * colStaggerMs);
        const pts = byCol.get(colIdx);
        for (const pt of pts) {
          const el = dom.reelTracks[pt.col]?.children?.[pt.row];
          if (el) {
            el.style.setProperty('--flip-half', `${(flipHalfMs / 1000).toFixed(2)}s`);
            el.classList.remove('mystery-shield-charge');
            el.classList.add('mystery-flip-out');
          }
        }
        await sleep(flipHalfMs);
        sfx.mysteryFlip();
        for (const pt of pts) {
          const revSym = ev.resolvedGrid[pt.col][pt.row];
          dispGrid[pt.col][pt.row] = revSym;
          const el = dom.reelTracks[pt.col]?.children?.[pt.row];
          if (el) {
            const inner = el.querySelector('.sym-cell-inner');
            if (inner) inner.innerHTML = getSymbolSVG(revSym, wildMult, null);
            el.setAttribute('data-sym', revSym);
            el.style.setProperty('--flip-in', `${(flipInMs / 1000).toFixed(2)}s`);
            el.classList.remove('mystery-flip-out');
            el.classList.add('mystery-flip-in');
          }
          const { cx, cy } = getCellCenterInViewport(pt.col, pt.row);
          spawnParticleBurst(vr.left + cx, vr.top + cy, '#ffe484', 9);
        }
        await sleep(flipInMs);
      })());

      await Promise.all(colPromises);
      const revName = (E.CAMELOT_SYM_META[ev.mysteryRevealSym] || ev.mysteryRevealSym || '').toUpperCase();
      spawnGridWinPopup(ev.mysteryCoords, `MYSTERY → ${revName}!`);
      await sleep(Math.round(140 / speed));
    }

    // 2. Slowed Excalibur Plunging Sword & Outward Full-Reel Wild Expansion (~0.80s at 1×)
    if (hasExpand) {
      if (!hasMystery) renderStaticGrid(dispGrid, orbPrizes, wildMult, stake, { mysteryFrameSet: stickyFrames });
      const exDurMs = Math.max(360, Math.round(800 / speed));
      const exDurSec = (exDurMs / 1000).toFixed(2);
      const vr = dom.reelsViewport.getBoundingClientRect();
      const overlays = [];

      for (const c of expCols) {
        const colEl = dom.reelCols[c];
        const leftPx = colEl ? colEl.offsetLeft : (c * (dom.reelsViewport.clientWidth / 5));
        const widthPx = colEl ? colEl.offsetWidth : (dom.reelsViewport.clientWidth / 5);
        const info = ev.expandedReels[c];
        const wrap = document.createElement('div');
        wrap.className = 'excalibur-plunge-wrap';
        wrap.style.left = `${leftPx}px`;
        wrap.style.width = `${widthPx}px`;
        wrap.style.setProperty('--ex-dur', `${exDurSec}s`);
        wrap.innerHTML = `
          <div class="excalibur-beam-pillar"></div>
          <svg class="excalibur-plunge-sword" viewBox="0 0 100 240" preserveAspectRatio="xMidYMid meet">
            <polygon points="50,8 62,34 58,162 42,162 38,34" fill="#f0f9ff" stroke="#ffe484" stroke-width="3"/>
            <line x1="50" y1="18" x2="50" y2="158" stroke="#ffffff" stroke-width="3.5"/>
            <rect x="16" y="156" width="68" height="14" rx="5" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.2"/>
            <rect x="43" y="170" width="14" height="40" rx="4" fill="#8f181d" stroke="#ffe484" stroke-width="2"/>
            <circle cx="50" cy="218" r="11" fill="url(#gGoldSun)" stroke="#5c3605" stroke-width="2.2"/>
          </svg>
          <div class="excalibur-mult-crest">${info.isGolden ? 'KING' : 'EXCALIBUR'} ${info.mult}×</div>`;
        dom.reelsViewport.appendChild(wrap);
        overlays.push(wrap);
      }

      sfx.excaliburRing();
      triggerCabinetShake();

      // Ripple cell transformations outward from each reel's landed wild row
      const stepMs = Math.max(45, Math.round(85 / speed));
      await sleep(Math.round(140 / speed));
      for (let dist = 0; dist <= 3; dist++) {
        let changed = false;
        for (const c of expCols) {
          const info = ev.expandedReels[c];
          const origin = info.originRow ?? 1;
          const rowsAtDist = dist === 0 ? [origin] : [origin - dist, origin + dist];
          for (const r of rowsAtDist) {
            if (r < 0 || r >= 4) continue;
            const targetSym = ev.resolvedGrid[c][r];
            if (targetSym !== 'W_C' && targetSym !== 'GW_C') continue;
            changed = true;
            dispGrid[c][r] = targetSym;
            const el = dom.reelTracks[c]?.children?.[r];
            if (el) {
              const inner = el.querySelector('.sym-cell-inner');
              if (inner) {
                inner.innerHTML = `${getSymbolSVG(targetSym, wildMult, info.mult)}<span class="duel-mult-badge duel-pop-reveal">${info.mult}×</span>`;
              }
              el.setAttribute('data-sym', targetSym);
              el.classList.add('excalibur-cell-ignite');
            }
            const { cx, cy } = getCellCenterInViewport(c, r);
            spawnParticleBurst(vr.left + cx, vr.top + cy, '#ffe89e', 8);
          }
        }
        if (changed && dist < 3) await sleep(stepMs);
      }

      await sleep(Math.max(180, exDurMs - Math.round(140 / speed) - stepMs * 3));
      overlays.forEach((o) => o.remove());
    }

    renderStaticGrid(ev.resolvedGrid, orbPrizes, wildMult, stake, {
      winCellMask: ev.winCellMask,
      anyWin: ev.wins.length > 0,
      duelMults: excalMults,
      revealDuelSet: excalRevealKeys,
      mysteryFrameSet: stickyFrames,
    });
  }

  /* ----- Interactive Hover / Tap Symbol Paytable Popover ----- */
  let pinnedPopoverCell = null;

  function getSymbolPopoverMeta(sym) {
    const id = eraId();
    const cfg = eraCfg();
    const h = eraHelpers();
    const name = cfg.symMeta[sym] || sym;
    if (sym === 'BLANK') {
      return { name, tag: 'VOLATILITY SPACER', note: 'Non-paying stone block added in High & Extreme Volatility to concentrate RTP into big hits and Bonuses.' };
    }
    if (sym === 'MYSTERY') {
      return { name, tag: 'MYSTERY SHIELD', note: 'All Knight Mystery Shields flip together into the SAME high-value symbol — or an Excalibur Expanding Wild! Sticks as Golden Frames in Siege FS.' };
    }
    if (sym === 'GEAR_MULT') {
      return { name, tag: 'GEAR MULTIPLIER', note: 'Rolls a 2×–50× Brass Gear Multiplier! All Gears on screen sum together to multiply winning Pay-Anywhere tumbles — and add permanently to the Total Factory Multiplier in Steamworks FS!' };
    }
    if (sym === 'SPLIT_BOOST') {
      return { name, tag: 'SPLIT-BOOSTER', note: 'Splits into 2× or 3× stacked matching symbols, dynamically expanding Ways up to 16,807+! Locks onto the entire reel during Apollo Orbital Free Spins!' };
    }
    if (sym === cfg.gWildSym) {
      const note = id === 'rome'
        ? `Mastery Golden Gladiator Wild! Always clashes in a Duel for 4×–10× boosted multipliers and substitutes for all regular symbols.`
        : id === 'camelot'
          ? `Mastery Golden Excalibur! Expands to cover the ENTIRE reel with 2× boosted multipliers!`
          : id === 'industrial'
            ? `Mastery Golden Turbine Wild! Counts as 2 matching symbols on every Pay-Anywhere win!`
            : id === 'wwii'
              ? `Mastery Supreme Allied Wild! Substitutes for all regular symbols with ${(h.wildMult * 2).toFixed(0)}× Wild power & stacks with Radar Lock-On!`
              : id === 'apollo'
                ? `Mastery Golden Apollo Wild! Substitutes for all regular symbols with ${(h.wildMult * 2).toFixed(0)}× power & climbs the Mission Multiplier in Orbital FS!`
                : id === 'modern'
                  ? `Mastery Golden Quantum Stepper Wild! Multiplies with other Wilds up to 250× per laser payline!`
                  : `Mastery 4th-Tier Golden Wild! Substitutes for all regular symbols with ${(h.wildMult * 2).toFixed(0)}× boosted Wild Multiplier.`;
      return { name, tag: 'GOLDEN WILD · MASTERY', note };
    }
    if (sym === cfg.wildSym) {
      const note = id === 'rome'
        ? `Gladiator Duel Wild (Reels 2–5): Clashes with crossed swords to reveal a 2×–10× Duel Multiplier on every spin!`
        : id === 'greece'
          ? `Substitutes for all regular symbols with ${h.wildMult}× Wild Multiplier and shatters during Lightning Cascades.`
          : id === 'norse'
            ? `Valkyrie Rune Wild: Bridges adjacent orthogonal clusters on the 6×5 Valhalla board with ${h.wildMult}× Wild power!`
            : id === 'camelot'
              ? `Excalibur Expanding Wild (Reels 2–4): Expands full-reel with a 2×–5×+ Multiplier Beam! Grows +1× each landing in Siege FS!`
              : id === 'industrial'
                ? `Steam Piston Wild: Substitutes for every 5+ symbol group on the 6×5 Pay-Anywhere board to complete 8+/10+/12+ tumbles!`
                : id === 'wwii'
                  ? `Airborne Paratrooper Wild (Reels 2–4): Drops from C-47 transports with ${h.wildMult}× power and multiplies with Radar Lock-On crosshairs!`
                  : id === 'apollo'
                    ? `Orbital Laser Wild (Reels 2–4): Beamed down by Satellite Sweeps carrying 2×–6×+ Multipliers, climbing the never-resetting Mission Mult in Orbital FS!`
                    : id === 'modern'
                      ? `Multiplicative Stepper Wild (2×/3×/5×) on all 3 reels! Multiplies together on the same laser payline up to 125× (250× Golden) with Auto-Nudge!`
                      : `Substitutes for all regular symbols on Reels 2–4 with ${h.wildMult}× Wild Multiplier.`;
      return { name, tag: 'WILD SYMBOL', note };
    }
    if (sym === cfg.orbSym) {
      const bonusName = id === 'greece' ? 'Poseidon Pearl Collector' : id === 'rome' ? 'Caesar Triumph Hold & Win' : id === 'norse' ? 'Valhalla Hoard Hold & Spin' : id === 'camelot' ? 'Dragon’s Hoard Hold & Spin' : id === 'industrial' ? 'Iron Foundry Hold & Spin' : id === 'wwii' ? 'Battleship Strike Hold & Spin' : id === 'apollo' ? 'Lunar Landing Hold & Spin' : id === 'modern' ? 'Dual-Layer Data Vault (3×3)' : 'Sun Vault Hold & Win';
      return { name, tag: 'HOLD & WIN ORB', note: id === 'modern' ? `Carries cash prizes, Jackpots & Silicon Specials. Land 3+ to trigger ${bonusName}! Fill Layer 1 (9/9) for ×1.5 & unlock Layer 2 (2× values)!` : `Carries instant cash prizes, Progressive Jackpots, or special Collector/Doubler/+1 Life Modifier Orbs. Land 6+ to trigger ${bonusName}!` };
    }
    if (cfg.isScatter(sym)) {
      if (id === 'egypt') {
        const fKey = M.SC_TO_KEY[sym];
        const info = FEATURE_INFO[fKey];
        const desc = fKey === 'B' ? `Sapphire Free Spins (${h.blueMult.toFixed(1)}× all ways)`
          : fKey === 'G' ? `Emerald Free Spins (+${h.greenSpins} extra spins)`
          : `Ruby Free Spins (+${h.redStrikes} guaranteed Wild strikes/spin)`;
        return { name: info ? info.name : name, tag: 'BONUS SCATTER', note: `3+ Scatters guarantee Free Spins (or random single-relic Vessel Pop!). Unlocks ${desc}.` };
      }
      if (sym === 'BOLT') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Olympus Bolts (or random Vessel Pop) trigger ${h.baseFsSpins} Mount Olympus Free Spins with a NEVER-resetting Zeus Cascade Multiplier!` };
      if (sym === 'ORACLE') return { name, tag: 'WHEEL SCATTER', note: 'Triggers the Oracle of Delphi Wheel of Fate for Jackpots, Drachma bursts, or Super 3× Olympus Free Spins!' };
      if (sym === 'LABYRINTH') return { name, tag: 'PICK BONUS SCATTER', note: 'Triggers the Minotaur Labyrinth Pick Bonus — open marble doors for escalating Drachma prizes!' };
      if (sym === 'ARENA') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Colosseum Shields (or random Pop) trigger ${h.baseFsSpins} Colosseum Battle Free Spins with STICKY upgrading Gladiator Wilds!` };
      if (sym === 'RACE') return { name, tag: 'RACE SCATTER', note: 'Triggers the Circus Maximus Chariot Jackpot Race — first chariot to 6 laps wins its Progressive Jackpot!' };
      if (sym === 'RAGNAROK') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Ragnarok Horns (or random Pop) trigger ${h.baseFsSpins} Ragnarok Free Spins where glowing Rune Multiplier Spots (up to ${h.maxRuneSpot || 32}×) NEVER reset!` };
      if (sym === 'YGGDRASIL') return { name, tag: 'WHEEL SCATTER', note: 'Triggers the Yggdrasil Nine Realms Wheel for Jackpots, Runic Gold bursts, or Super Ragnarok Free Spins!' };
      if (sym === 'SIEGE') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Siege Banners (or random Pop) trigger ${h.baseFsSpins} Siege of Camelot Free Spins with Sticky Mystery Frames & growing Excalibur Wild Reels!` };
      if (sym === 'JOUST') return { name, tag: 'TOURNAMENT SCATTER', note: 'Triggers the Grand Royal Jousting Tournament — charge through 3 Knight clashes with a 2×–5× Ring for Jackpots or Super Siege FS!' };
      if (sym === 'LAIR') return { name, tag: 'BOSS BONUS SCATTER', note: 'Triggers the Dragon’s Lair Boss Encounter — strike the Red Dragon for Boss Multipliers + a guaranteed Minor/Major/Grand Jackpot Chest!' };
      if (sym === 'BOILER') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Steamworks Boilers (or random Pop) trigger ${h.baseFsSpins} Grand Steamworks Free Spins where Brass Gear Multipliers add to a NEVER-resetting Factory Multiplier!` };
      if (sym === 'RAIL') return { name, tag: 'RAIL RACE SCATTER', note: 'Triggers the Transcontinental Rail Race — 4 Steam Locomotives race across the brass track + 2×–5× Pressure Ring for Jackpots or Super Steamworks FS!' };
      if (sym === 'SAFE') return { name, tag: 'VAULT HEIST SCATTER', note: 'Triggers the Tycoon Vault Heist — crack 3 brass vault dials for escalating Bullion payouts + a guaranteed Jackpot Chest!' };
      if (sym === 'BLITZ_FS') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Airborne Wings (or random Pop) trigger ${h.baseFsSpins} Airborne Assault Free Spins with persistent Radar Crosshairs upgrading 2×→4×→8×→16×!` };
      if (sym === 'CONVOY') return { name, tag: 'CONVOY SCATTER', note: 'Triggers the Atlantic Convoy Escort — navigate 3 naval sonar waves + 2×–5× Command Ring for Fleet Jackpots or Super Airborne FS!' };
      if (sym === 'CIPHER') return { name, tag: 'CODEBREAKER SCATTER', note: 'Triggers the Enigma Codebreaker — decrypt 3 Enigma Rotors for Ultra Intel payouts + a guaranteed Supreme Command Jackpot Chest!' };
      if (sym === 'ORBIT_FS') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Apollo Orbital Scatters (or random Pop) trigger ${h.baseFsSpins} Apollo Orbital Free Spins with persistent Locked Split Reels (up to 16,807+ Ways) & a never-resetting Mission Multiplier!` };
      if (sym === 'ROCKET_STG') return { name, tag: 'ASCENT SCATTER', note: 'Triggers the 3-Stage Rocket Ascent — ride Liftoff → Stratosphere → Lunar Orbit with a 2×–5× Thrust Ring for Jackpots or Super Orbital FS!' };
      if (sym === 'EAGLE_PAD') return { name, tag: 'DESCENT SCATTER', note: 'Triggers Eagle Lunar Descent — execute 3 interactive landing burns (Retro-Burn / Hover / Touchdown) for escalating Lunar Credits + a guaranteed Jackpot!' };
      if (sym === 'NEON_FS') return { name, tag: 'FREE SPINS SCATTER', note: `3+ Overclock Chips (or random Pop) trigger ${h.baseFsSpins} Silicon Overclock Free Spins with a locked climbing Center Wild (2×→10×) & 100% Auto-Nudge!` };
      if (sym === 'ELEV_SC') return { name, tag: 'PENTHOUSE SCATTER', note: 'Triggers Vegas Penthouse Elevator — ride 3 floors (Express Lift vs. VIP Suite) with a 2×–5× Executive Ring for Jackpots or Super Overclock FS!' };
      if (sym === 'IPO_SC') return { name, tag: 'IPO BELL SCATTER', note: 'Triggers Global IPO Bell — run 3 interactive valuation auction rounds & ring the brass bell for a guaranteed IPO Jackpot Chest!' };
      return { name, tag: 'BONUS SCATTER', note: 'Triggers a signature Era Bonus round when 3+ land or on a lucky Vessel Pop.' };
    }
    const idx = cfg.regSyms.indexOf(sym);
    const tag = idx === 0 ? 'TOP PREMIUM' : idx > 0 && idx <= 3 ? 'HIGH PREMIUM' : 'STANDARD SYMBOL';
    const note = id === 'greece'
      ? `Pays left-to-right across 4,096 Ways. Winning icons are struck by lightning & trigger +${h.cascadeStep.toFixed(2)}× cascades!`
      : id === 'rome'
        ? 'Pays left-to-right across 1,024 Ways. Boosted massively when paired with Gladiator Duel Wilds!'
        : id === 'norse'
          ? `6×5 Cluster-Pays! Connect 5+ matching symbols orthogonally to shatter & charge Rune Multiplier Spots (2× → ${h.maxRuneSpot || 32}×)!`
          : id === 'camelot'
            ? 'Pays left-to-right across 1,024 Ways! Pair with Excalibur Expanding Wild Reels & Knight Mystery Shields!'
            : id === 'industrial'
              ? '6×5 Pay-Anywhere! Land 8+ matching symbols anywhere on screen to trigger Steam Tumbles & sum all Brass Gear Multipliers (2×–50×)!'
              : id === 'wwii'
                ? '5×4 Tactical 1,024 Ways! Boosted by Sweeping Radar Lock-On crosshairs (2×–16×) & Airborne Paratrooper Wild Drops!'
                : id === 'apollo'
                  ? '5×4 Split-Booster Ways! Orbital Split-Boosters multiply ways dynamically up to 16,807+ alongside 2×–6× Satellite Laser Wilds!'
                  : id === 'modern'
                    ? 'Classic 3×3 with 5 Laser Paylines & Any High / Any Low mixed pays! Pair with Auto-Nudge & multiplicative Stepper Wilds (2×/3×/5×)!'
                    : 'Pays left-to-right across 243 Ways (scaled by your live Stake, Sanctum & Hot Streak).';
    return { name, tag, note };
  }

  function showSymbolPopover(sym, anchorEl) {
    if (!dom.symPopover || !sym || runtime.phase !== 'IDLE') return;
    if (dom.cabinetOverlay.classList.contains('active')) return;
    const cfg = eraCfg();
    const meta = eraMeta();
    const h = eraHelpers();
    const stake = getEffectiveStake();
    const spec = getSymbolPopoverMeta(sym);
    const pays = cfg.paytable ? cfg.paytable[sym] : null;
    const isNorse = eraId() === 'norse';
    const isInd = eraId() === 'industrial';
    const isModern = eraId() === 'modern';

    let rowsHtml = '';
    if (pays) {
      const counts = Object.keys(pays).map(Number).sort((a, b) => b - a);
      rowsHtml = `<div class="sym-pop-rows">${counts.map((cnt) => {
        const boost = isNorse
          ? (cnt >= 10 ? h.fiveKindBoost : cnt >= 7 ? h.fourKindBoost : h.lowKindBoost)
          : isInd
            ? (cnt >= 12 ? h.fiveKindBoost : cnt >= 10 ? h.fourKindBoost : h.lowKindBoost)
            : (cnt >= 5 ? h.fiveKindBoost : cnt === 4 ? h.fourKindBoost : h.lowKindBoost);
        const denom = (isNorse || isInd) ? M.BASE_COST : BASE_STAKE;
        const mult = isModern
          ? pays[cnt] * (h.baseEraMult || 1) * h.payMult
          : (pays[cnt] / denom) * h.payMult * boost;
        const amt = mult * stake;
        const lbl = isNorse ? `${cnt}+ cluster` : isInd ? `${cnt}+ anywhere` : isModern ? `${cnt}× payline` : `${cnt}× of a kind`;
        return `<div class="sym-pop-row"><span>${lbl}</span><strong>${fmtNum(amt)} ${meta.currencyShort} (${mult.toFixed(2)}×)</strong></div>`;
      }).join('')}</div>`;
    }

    dom.symPopover.innerHTML = `
      <div class="sym-pop-head">
        <div class="sym-pop-icon">${getSymbolSVG(sym, h.wildMult)}</div>
        <div>
          <div class="sym-pop-name">${spec.name}</div>
          <div class="sym-pop-tag">${spec.tag}</div>
        </div>
      </div>
      ${rowsHtml}
      <div class="sym-pop-note">${spec.note}</div>`;

    dom.symPopover.classList.add('open');
    dom.symPopover.setAttribute('aria-hidden', 'false');

    const rect = anchorEl.getBoundingClientRect();
    const popW = dom.symPopover.offsetWidth || 228;
    const popH = dom.symPopover.offsetHeight || 150;
    let left = rect.right + 10;
    if (left + popW > window.innerWidth - 12) left = rect.left - popW - 10;
    left = Math.max(12, Math.min(window.innerWidth - popW - 12, left));
    let top = rect.top + (rect.height - popH) * 0.5;
    top = Math.max(12, Math.min(window.innerHeight - popH - 12, top));
    dom.symPopover.style.left = `${left.toFixed(1)}px`;
    dom.symPopover.style.top = `${top.toFixed(1)}px`;
  }

  function hideSymbolPopover() {
    pinnedPopoverCell = null;
    if (!dom.symPopover) return;
    dom.symPopover.classList.remove('open');
    dom.symPopover.setAttribute('aria-hidden', 'true');
  }

  function clearSuspenseVisuals() {
    dom.cabinetOuter.classList.remove('tension-scatter', 'tension-orb', 'tension-dual', 'tension-sun');
    dom.suspenseBanner.className = 'suspense-banner';
    dom.suspenseBanner.textContent = '';
    for (let c = 0; c < 6; c++) {
      dom.reelCols[c].classList.remove('reel-dimmed', 'suspense-active', 'suspense-scatter', 'suspense-orb', 'suspense-dual', 'suspense-sun');
      dom.suspBadges[c].textContent = '';
    }
  }

  function easeOutReelBounce(t) {
    if (t >= 1) return 1;
    if (t < 0.86) { const u = t / 0.86; return (1 - Math.pow(1 - u, 3)) * 1.007; }
    const u = (t - 0.86) / 0.14;
    return 1.007 - 0.007 * (1 - Math.pow(1 - u, 2));
  }
  function easeOutSuspense(t) {
    if (t < 0.55) return (t / 0.55) * 0.74;
    const u = (t - 0.55) / 0.45;
    return 0.74 + 0.26 * (1 - Math.pow(1 - u, 3.6));
  }

  async function animateReelsToTarget(strips, stops, grid, orbPrizes, wildMult, stake, opts = {}) {
    const { rubySet = null, surgeSet = null, duelMults = null, stickyMap = null, runeSpots = null, lockedSplits = null } = opts;
    clearSuspenseVisuals();

    const cfg = eraCfg();
    const { cols, rows } = eraMeta();
    const cellH = getCellHeight();
    const motorSpeed = getMotorMult() * getActiveSpinSpeed();
    const orbSym = cfg.orbSym, topSym = cfg.topSym;
    const isSc = cfg.isScatter, isW = cfg.isWild;

    const suspInfo = new Array(cols).fill(null);
    let orbSoFar = 0, scSoFar = 0, topChain = 0, suspStage = 0;
    for (let c = 0; c < cols; c++) {
      const orbNeed = hasP1() && (cols === 3 ? (orbSoFar >= 2 && orbSoFar < 3) : (orbSoFar < 6 && (orbSoFar >= 4 || (c === 2 && orbSoFar >= 3))));
      const scNeed = hasP2() && scSoFar === 2;
      const topTease = cols === 3 ? (c === 2 && topChain === 2) : (c >= 3 && topChain === c);

      if (c > 0 && (orbNeed || scNeed || topTease)) {
        suspStage++;
        const kind = (orbNeed && scNeed) ? 'dual' : orbNeed ? 'orb' : scNeed ? 'scatter' : 'sun';
        suspInfo[c] = { stage: suspStage, kind };
      }

      let hasTopOrW = false;
      for (let r = 0; r < grid[c].length; r++) {
        const s = grid[c][r];
        if (s === orbSym) orbSoFar++;
        else if (isSc(s)) scSoFar++;
        if (s === topSym || isW(s)) hasTopOrW = true;
      }
      if (hasTopOrW && topChain === c) topChain++;
    }

    const extraRows = [7, 10, 13, 16, 19, 22];
    const tracksMeta = [];

    for (let c = 0; c < cols; c++) {
      const isSusp = Boolean(suspInfo[c]);
      const fillerCount = extraRows[c] + (isSusp ? 10 : 0);
      const st = strips[c], L = st.length;
      const lockedF = (lockedSplits && lockedSplits[c] >= 2) ? lockedSplits[c] : 1;
      const targetCellsCount = grid[c].length;
      const isExpandedCol = targetCellsCount > rows;
      const colCellH = isExpandedCol ? ((cellH * rows) / targetCellsCount) : cellH;
      let html = '';

      for (let r = 0; r < targetCellsCount; r++) {
        const sym = grid[c][r], key = `${c},${r}`, clsList = [];
        if (rubySet && rubySet.has(key)) clsList.push('ruby-strike');
        if (surgeSet && surgeSet.has(key)) clsList.push('emerald-surge');
        if (stickyMap && stickyMap[key]) clsList.push('sticky-duel-cell');
        const dm = duelMults ? duelMults[key] : (stickyMap && stickyMap[key] ? stickyMap[key].mult : null);
        const rSpot = runeSpots && runeSpots[c] ? (runeSpots[c][r] || 0) : 0;
        html += makeCellHTML(sym, orbPrizes ? orbPrizes[key] : null, wildMult, stake, clsList.join(' '), dm, false, rSpot, 0, false, r);
      }
      const startOff = (stops[c] + targetCellsCount) % L;
      const effFiller = fillerCount + (isExpandedCol ? 4 : 0);
      for (let k = 0; k < effFiller; k++) {
        const sym = st[(startOff + k) % L];
        html += makeCellHTML(sym, sym === orbSym ? ORB_TABLE[1] : null, wildMult, stake);
      }
      const prevCol = runtime.currentGrid[c] || [];
      for (let r = 0; r < targetCellsCount; r++) {
        const prevSym = (r < prevCol.length) ? prevCol[r] : st[(startOff + effFiller + r) % L];
        html += makeCellHTML(prevSym, prevSym === orbSym ? ORB_TABLE[1] : null, wildMult, stake);
      }

      const startY = -(effFiller + targetCellsCount) * colCellH;
      const track = dom.reelTracks[c];
      if (dom.reelCols[c]) dom.reelCols[c].classList.toggle('split-reel-locked', lockedF >= 2);
      if (isExpandedCol) {
        track.style.setProperty('--col-rows', String(targetCellsCount));
        track.style.setProperty('--prev-col-rows', String(targetCellsCount));
        track.classList.add('reel-split-expanded', 'split-expanded-active');
      } else {
        track.classList.remove('reel-split-expanded', 'split-expanded-active');
        track.style.removeProperty('--col-rows');
        track.style.removeProperty('--prev-col-rows');
      }
      track.innerHTML = html;
      track.style.transform = `translateY(${Math.round(startY)}px)`;
      track.classList.add('fast-blur');

      const baseDur = (640 + c * 200) / motorSpeed;
      const suspExtra = isSusp ? ((1200 + suspInfo[c].stage * 260) / Math.min(1.3, motorSpeed)) : 0;

      tracksMeta.push({
        c, track, startY, progress: 0, durMs: baseDur + suspExtra,
        stopped: false, isSusp, susp: suspInfo[c], suspLit: false, nextBeat: 0,
      });
    }

    await abortablePromise((resolve, _rej, isSettled) => {
      let prevTime = performance.now();
      let nextWhirrAt = prevTime + 55;

      function frame(now) {
        if (isSettled()) return;
        const dt = Math.min(50, now - prevTime);
        prevTime = now;
        let spinningCount = 0;

        for (const m of tracksMeta) {
          if (m.stopped) continue;
          spinningCount++;

          if (m.isSusp && !m.suspLit && (m.c === 0 || tracksMeta[m.c - 1].stopped)) {
            m.suspLit = true;
            const colEl = dom.reelCols[m.c];
            colEl.classList.add('suspense-active', `suspense-${m.susp.kind}`);
            dom.cabinetOuter.classList.remove('tension-scatter', 'tension-orb', 'tension-dual', 'tension-sun');
            dom.cabinetOuter.classList.add(`tension-${m.susp.kind}`);

            for (let pc = 0; pc < m.c; pc++) {
              let hasTease = false;
              const cells = dom.reelTracks[pc].children;
              for (let r = 0; r < rows; r++) {
                const s = grid[pc][r];
                const matchOrb = (m.susp.kind === 'orb' || m.susp.kind === 'dual') && s === orbSym;
                const matchSc = (m.susp.kind === 'scatter' || m.susp.kind === 'dual') && isSc(s);
                const matchTop = m.susp.kind === 'sun' && (s === topSym || isW(s));
                if (matchOrb || matchSc || matchTop) {
                  hasTease = true;
                  if (cells[r]) cells[r].classList.add('tease-lit');
                }
              }
              if (!hasTease) dom.reelCols[pc].classList.add('reel-dimmed');
            }
          }

          m.progress = Math.min(1, m.progress + (dt * runtime.slamBoost) / m.durMs);
          if (m.suspLit && m.progress < 0.96 && now >= m.nextBeat) {
            sfx.suspenseBeat(m.susp.stage, m.progress, m.susp.kind);
            m.nextBeat = now + Math.max(92, 210 - m.progress * 115);
          }

          const eased = m.isSusp ? easeOutSuspense(m.progress) : easeOutReelBounce(m.progress);
          const curY = m.startY * (1 - eased);
          m.track.style.transform = `translateY(${Math.round(curY)}px)`;
          if (m.progress > (m.isSusp ? 0.55 : 0.68)) m.track.classList.remove('fast-blur');

          if (m.progress >= 1) {
            m.stopped = true;
            m.track.style.transform = '';
            m.track.classList.remove('fast-blur');
            const landedSp = grid[m.c].some((s) => s === orbSym || isSc(s) || s === cfg.gWildSym);
            sfx.reelStop(m.c, landedSp);
            if (m.suspLit) {
              dom.reelCols[m.c].classList.remove('suspense-active', 'suspense-scatter', 'suspense-orb', 'suspense-dual', 'suspense-sun');
              dom.suspBadges[m.c].textContent = '';
              const hitTarget = (m.susp.kind === 'orb' && grid[m.c].includes(orbSym))
                || (m.susp.kind === 'scatter' && grid[m.c].some(isSc))
                || (m.susp.kind === 'sun' && grid[m.c].some((s) => s === topSym || isW(s)))
                || (m.susp.kind === 'dual' && grid[m.c].some((s) => s === orbSym || isSc(s)));
              if (!hitTarget && m.c === cols - 1) sfx.nearMissSigh();
            }
          }
        }

        if (spinningCount > 0 && now >= nextWhirrAt) {
          sfx.reelWhirrTick(spinningCount);
          nextWhirrAt = now + (68 + (cols - spinningCount) * 8);
        }

        if (spinningCount === 0) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });

    clearSuspenseVisuals();
    runtime.currentGrid = grid.map((col) => [...col]);
  }

  /* =========================================================================
     9A. EGYPT BONUSES: FLYING-ORB SUN VAULT & PICK-A-RELIC FREE SPINS
     ========================================================================= */
  function applyFeatureTransformsToGrid(grid, mask, extraWildStrikes = 0) {
    const h = getHelpers(state, getMeta());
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

  function simulateSunVaultFast(initOrbPrizes, stake) {
    const h = eraHelpers();
    const res = E.simEraHoldFast('egypt', 5, 3, JACKPOTS, Object.keys(initOrbPrizes || {}).length, h, stake, state.progMults);
    for (const tier of res.hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++;
    state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    advanceBounty('vaults', 1);
    if (res.hitGrand) state.stats.grands++;
    return { total: res.total, lockedCount: res.lockedCount, hitGrand: res.hitGrand };
  }

  async function runSunVaultBonus(grid, orbPrizes, stake) {
    await playEgyptSandstormTrigger();
    if (state.fastBonusOn) {
      const res = simulateSunVaultFast(orbPrizes, stake);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', res.hitGrand ? 'Sun Vault 15/15 GRAND' : 'Sun Vault Hold & Spin', res.total);
      awardCredits(res.total, { popup: true, popupText: res.hitGrand ? `GRAND +${fmtNum(res.total)}!` : `VAULT +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 500);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
      if (res.hitGrand) showToast('15/15 GRAND JACKPOT!', `Won +${fmtNum(res.total)} in Sun Vault!`);
      else if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Sun Vault awarded +${fmtNum(res.total)}!`);
      checkAutoSmartStop('onBonus', `Sun Vault completed (+${fmtNum(res.total)} cr)!`);
      updateHud();
      return res.total;
    }

    const h = eraHelpers();
    const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
    const locked = {};
    const hitTiers = new Set();
    for (const [k, p] of Object.entries(orbPrizes)) {
      if (p.tier) hitTiers.add(p.tier);
      locked[k] = { val: getOrbCreditValue(p, stake), tier: p.tier || null, mod: null };
    }
    const livesState = { maxLives: h.holdStartLives };
    let lives = livesState.maxLives;
    const hitPermille = getEffectiveHoldHitPermille(h);
    const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);

    sfx.vesselPop(); triggerCabinetShake();
    await showCabinetOverlay({
      kicker: '6+ SUN ORBS LANDED', title: 'SUN VAULT HOLD & RESPIN',
      amount: `${Object.keys(locked).length} / 15 LOCKED`,
      sub: `${livesState.maxLives} Respins — Ra’s Sunbeam, Golden Scarab, Pharaoh Tax, Ankh Rebirth & Pharaoh Sarcophagus! Fill 15/15 for GRAND!`,
      btnText: 'ENTER VAULT', autoMs: 2200, tierCls: 'tier-mega',
    });

    dom.modeBadge.textContent = 'SUN VAULT';
    dom.modeInfo.textContent = `Respins Left: ${lives}/${livesState.maxLives} · Egyptian Special Orbs active!`;
    dom.modeRight.textContent = `${Object.keys(locked).length} / 15 ORBS`;
    dom.vaultOverlay.classList.add('active');

    const orbSvgHTML = getEgyptSymbolSVG('ORB');
    const renderVaultStatic = (justLockedSet = null, boostedSet = null) => {
      let html = '';
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 5; c++) {
          const k = `${c},${r}`, item = locked[k];
          if (item) {
            const spCls = item.specialId ? ' era-special-orb' : '';
            const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const jl = justLockedSet && justLockedSet.has(k) ? ' just-locked' : '';
            const bf = boostedSet && boostedSet.has(k) ? ' mod-boost-flash' : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('egypt', item.specialId) : orbSvgHTML;
            const lbl = item.tier || fmtNum(item.val, 0);
            html += `<div class="vault-cell locked${spCls}${jl}${bf}" data-vcell="${k}"${accent}>${art}<span class="orb-label-badge${tc}">${lbl}</span></div>`;
          } else {
            html += `<div class="vault-cell" data-vcell="${k}"><div class="vault-blank-glyph"></div></div>`;
          }
        }
      }
      dom.vaultOverlay.innerHTML = html;
    };

    renderVaultStatic();
    await sleep(340);

    const cellH = getCellHeight();

    while (lives > 0 && Object.keys(locked).length < 15) {
      const lockedCountNow = Object.keys(locked).length;
      const isVaultSuspense = lives === 1 || lockedCountNow >= 13;
      dom.modeInfo.textContent = isVaultSuspense
        ? `FINAL TENSION! Respins: ${lives}/${livesState.maxLives} · ${15 - lockedCountNow} chamber${15 - lockedCountNow > 1 ? 's' : ''} to GRAND!`
        : `Respins Left: ${lives}/${livesState.maxLives} · Spinning open Sun Vault chambers...`;

      const cellTasks = [];
      const newlyLocked = new Set();
      const boostedSet = new Set();
      const specialEvents = [];
      let specialMsg = null;

      for (let c = 0; c < 5; c++) {
        for (let r = 0; r < 3; r++) {
          const k = `${c},${r}`;
          if (locked[k]) continue;
          const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
          if (!cellEl) continue;

          const didHit = csprngInt(1000) < hitPermille;
          let item = null;
          if (didHit) {
            if (csprngInt(1000) < specialPermille) {
              const sp = E.drawEraHoldSpecial('egypt', livesState.maxLives < 5);
              const res = E.resolveEraHoldSpecial('egypt', sp, c, r, 5, 3, locked, stake, h, livesState, JACKPOTS, state.progMults);
              item = res.item;
              if (item.tier) hitTiers.add(item.tier);
              for (const tk of res.targets) boostedSet.add(tk);
              specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
              specialMsg = res.hudMsg;
            } else {
              const p = drawOrbPrize(hasMastery());
              if (p.tier) hitTiers.add(p.tier);
              item = { val: getOrbCreditValue(p, stake), tier: p.tier || null, mod: null };
            }
            locked[k] = item;
            newlyLocked.add(k);
          }

          const fillerCnt = (isVaultSuspense ? 10 : 6) + c * 2;
          let trackHtml = '';
          if (didHit) {
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('egypt', item.specialId) : orbSvgHTML;
            trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
          } else {
            trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
          }
          for (let f = 0; f < fillerCnt; f++) {
            const showOrb = (f % 2 === 0) || (isVaultSuspense && f === 1);
            trackHtml += `<div class="vault-mini-item blur-orb">${showOrb ? orbSvgHTML : '<div class="vault-blank-glyph"></div>'}</div>`;
          }

          cellEl.classList.toggle('vault-suspense', isVaultSuspense);
          cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
          const trackEl = cellEl.firstElementChild;
          const startY = -fillerCnt * cellH;
          trackEl.style.transform = `translateY(${Math.round(startY)}px)`;

          const durMs = ((isVaultSuspense ? 780 : 480) + c * 110 + r * 35) / (getMotorMult() * getBonusSpeed());
          cellTasks.push({ cellEl, trackEl, startY, durMs, progress: 0, stopped: false, didHit, col: c });
        }
      }

      await animateVaultTasks(cellTasks, isVaultSuspense);

      if (newlyLocked.size > 0) {
        lives = livesState.maxLives;
        sfx.win(specialMsg ? 1 : 0, newlyLocked.size + 1);
        triggerCabinetShake();
        const pt = getViewportCenter();
        spawnParticleBurst(pt.x, pt.y, specialMsg ? '#e8b8ff' : '#ffcf4d', 20);
        if (specialMsg) dom.modeInfo.textContent = specialMsg;
      } else {
        lives--;
        if (isVaultSuspense) sfx.nearMissSigh();
        else sfx.reelStop(2, false);
      }
      renderVaultStatic(newlyLocked, boostedSet);
      await animateHoldPostFx({ eraKey: 'egypt', locked, newlyLocked, boostedSet, cols: 5, rows: 3, hitTiers, specialEvents });
      dom.modeRight.textContent = `${Object.keys(locked).length} / 15 ORBS`;
      await sleep(Math.round(380 / (getMotorMult() * getBonusSpeed())));
    }

    let total = Object.values(locked).reduce((a, x) => a + x.val, 0);
    const lockedTotalCnt = Object.keys(locked).length;
    let hitGrand = false;
    let boardBonusTag = '';
    if (lockedTotalCnt >= 15) {
      hitGrand = true;
      total = total * 1.5 + (JACKPOTS.GRAND.seed * superSeedBoost + (state.progMults.GRAND || 0)) * h.jackpotMult * stake;
      hitTiers.add('GRAND');
      boardBonusTag = ' · 1.5× FULL BOARD';
      dom.jpCards.GRAND.classList.add('jp-won');
      setTimeout(() => dom.jpCards.GRAND.classList.remove('jp-won'), 3500);
      showToast('15/15 GRAND JACKPOT!', `Sun Vault filled (1.5× Board + GRAND)! Won +${fmtNum(total)}!`);
    } else if (lockedTotalCnt >= 12) {
      total *= 1.35;
      boardBonusTag = ' · 1.35× MOMENTUM';
    }

    for (const tier of hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++;
    state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    advanceBounty('vaults', 1);
    if (hitGrand) state.stats.grands++;

    const hit = recordPrestigeTierWin(total, { skipHistory: true });
    recordBigHit('bonus', hitGrand ? 'Sun Vault 15/15 GRAND' : 'Sun Vault Hold & Spin', total);
    awardCredits(total, { popup: true, popupText: `VAULT +${fmtNum(total)}!`, popupCls: 'big' });
    animateWinCountUp(total, 700);
    sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : (hit?.tier === 'jackpot' ? 52 : 32));

    const vKicker = hitGrand
      ? `15/15 GRAND JACKPOT · ${getPrestigeWinPct(total).toFixed(1)}% OF PRESTIGE GOAL`
      : (hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'SUN VAULT COMPLETE');
    const vTierCls = (hitGrand || hit?.tier === 'jackpot') ? 'tier-jackpot' : 'tier-mega';

    await showBonusTallyCard({
      kicker: vKicker,
      title: `${Object.keys(locked).length} ORBS COLLECTED`,
      amountVal: total, currency: 'cr', sub: 'Solar Credits added to your Sanctum treasury!',
      btnText: 'COLLECT', autoMs: 2500, tierCls: vTierCls,
    });

    dom.vaultOverlay.classList.remove('active');
    checkAutoSmartStop('onBonus', `Sun Vault completed (+${fmtNum(total)} cr)!`);
    updateHud();
    return total;
  }

  function animateVaultTasks(cellTasks, isVaultSuspense) {
    return abortablePromise((resolve, _rej, isSettled) => {
      let prevT = performance.now();
      let nextTick = prevT + 60;
      function frame(now) {
        if (isSettled()) return;
        const dt = Math.min(50, now - prevT);
        prevT = now;
        let active = 0;
        for (const t of cellTasks) {
          if (t.stopped) continue;
          active++;
          t.progress = Math.min(1, t.progress + dt / t.durMs);
          const eased = isVaultSuspense ? easeOutSuspense(t.progress) : easeOutReelBounce(t.progress);
          t.trackEl.style.transform = `translateY(${Math.round(t.startY * (1 - eased))}px)`;
          if (t.progress >= 1) {
            t.stopped = true;
            t.trackEl.style.transform = '';
            t.cellEl.classList.remove('vault-suspense');
            if (t.didHit) {
              t.cellEl.classList.add('locked', 'just-locked');
              sfx.reelStop(t.col, true);
            }
          }
        }
        if (active > 0 && now >= nextTick) {
          sfx.reelWhirrTick(Math.min(6, active));
          nextTick = now + (isVaultSuspense ? 105 : 72);
        }
        if (active === 0) resolve();
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }

  function recordFreeSpinMilestoneFeats(mask) {
    if (mask & BIT_B) state.runFeats.sapphireFs = (state.runFeats.sapphireFs || 0) + 1;
    const popCount = ((mask & BIT_B) ? 1 : 0) + ((mask & BIT_G) ? 1 : 0) + ((mask & BIT_R) ? 1 : 0);
    if (popCount >= 2) {
      state.runFeats.doubleSanctums = (state.runFeats.doubleSanctums || 0) + 1;
      advanceBounty('doubleFs', 1);
    }
    if (mask === 7) state.runFeats.tripleSanctums = (state.runFeats.tripleSanctums || 0) + 1;
    advanceBounty('freeSpins', 1);
  }

  function simulateFreeSpinsFast(initSpins, initMask, stake, seal) {
    const h = getHelpers(state, getMeta());
    let mask = initMask;
    let spinsLeft = initSpins + ((mask & BIT_G) ? h.greenSpins : 0) + (seal?.addSpins || 0) + (h.pb?.extraFsSpins || 0) + (h.extremeExtraFs || 0);
    let total = 0, guard = 0;
    const bits = [];
    if (hasSapphire()) bits.push(BIT_B);
    if (hasEmerald()) bits.push(BIT_G);
    if (hasRuby()) bits.push(BIT_R);

    while (spinsLeft > 0 && guard < 250) {
      spinsLeft--; guard++;
      const stops = sampleStops(LIVE_FS_STRIPS);
      const grid = buildGrid(LIVE_FS_STRIPS, stops);
      applyFeatureTransformsToGrid(grid, mask, seal?.addWilds || 0);
      const orbPrizes = {};
      for (let c = 0; c < 5; c++) for (let r = 0; r < 3; r++) if (grid[c][r] === 'ORB') orbPrizes[`${c},${r}`] = drawOrbPrize(hasMastery());
      const mult = (((mask & BIT_B) ? h.blueMult : 1) + (seal?.addMult || 0)) * h.fsWaysBonusMult;
      const ev = evaluateWaysGrid(grid, h.wildMult, mult, stake, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, h.extremeBonusMult);
      total += ev.totalWin;
      if (hasSunVault() && ev.orbCount >= 6) total += simulateSunVaultFast(orbPrizes, stake).total;
      let nm = 0;
      for (const bit of bits) if ((ev.scMask & bit) && !(mask & bit) && (ev.scCount >= 3 || csprngInt(1000) < h.fsUpgPermille)) nm |= bit;
      if (ev.scCount >= 3) {
        if (nm) { mask |= nm; state.stats.vesselPops++; if (mask === 7) state.stats.triplePops++; }
        spinsLeft += SCATTER_FS_RETRIG[Math.min(5, ev.scCount)] + ((nm & BIT_G) ? h.greenSpins : 0);
      } else if (nm) {
        mask |= nm; state.stats.vesselPops++; if (mask === 7) state.stats.triplePops++;
        for (const bit of bits) if (nm & bit) spinsLeft += (bit === BIT_G) ? h.greenSpins : MID_POP_EXTRA_SPINS;
      }
    }
    recordFreeSpinMilestoneFeats(mask);
    return { total, finalMask: mask, spinsPlayed: guard };
  }

  async function runFreeSpinsBonus(initSpins, initMask, title, stake) {
    const h = getHelpers(state, getMeta());
    await playEgyptSolarEclipseTrigger();
    const seal = await runPickARelicMiniGame(title);

    if (state.fastBonusOn) {
      const res = simulateFreeSpinsFast(initSpins, initMask, stake, seal);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', res.finalMask === 7 ? 'Triple Sanctum FS' : 'Sanctum Free Spins', res.total);
      awardCredits(res.total, { popup: true, popupText: `${res.finalMask === 7 ? 'TRIPLE' : 'BONUS'} +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 600);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak); spawnCoinShower(34);
      dom.winTickerMsg.textContent = `Fast Bonus (${res.spinsPlayed} FS · Seal: ${seal.title}): +${fmtNum(res.total)}!`;
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Free Spins awarded +${fmtNum(res.total)}!`);
      checkAutoSmartStop('onBonus', `Sanctum Free Spins completed (+${fmtNum(res.total)} cr)!`);
      updateHud();
      return res.total;
    }

    let mask = initMask;
    runtime.activeFeatureMask = mask;
    let spinsLeft = initSpins + ((mask & BIT_G) ? h.greenSpins : 0) + (seal.addSpins || 0) + (h.pb?.extraFsSpins || 0) + (h.extremeExtraFs || 0);
    let totalSpins = spinsLeft;
    let spinsPlayed = 0, bonusTotal = 0;

    const describeMask = (m) => {
      const p = [];
      const mult = ((m & BIT_B) ? h.blueMult : 1) + (seal.addMult || 0);
      if (mult > 1) p.push(`${mult.toFixed(1)}× Global Mult`);
      if (m & BIT_G) p.push(`Emerald Surge (+${h.greenSpins} FS)`);
      const wTotal = ((m & BIT_R) ? h.redStrikes : 0) + (seal.addWilds || 0);
      if (wTotal > 0) p.push(`+${wTotal} Wild Strike${wTotal > 1 ? 's' : ''}/spin`);
      p.push(`Seal: ${seal.title}`);
      return p.join(' · ');
    };

    updateVesselsUI(); sfx.vesselPop(); triggerCabinetShake();
    await showCabinetOverlay({
      kicker: mask === 7 ? 'ALL THREE VESSELS SHATTERED!' : 'SANCTUM FREE SPINS',
      title, amount: `${spinsLeft} FREE SPINS`, sub: describeMask(mask),
      btnText: 'BEGIN BONUS', autoMs: 2100, tierCls: mask === 7 ? 'tier-jackpot' : 'tier-mega',
    });

    const bits = [];
    if (hasSapphire()) bits.push(BIT_B);
    if (hasEmerald()) bits.push(BIT_G);
    if (hasRuby()) bits.push(BIT_R);

    while (spinsLeft > 0 && spinsPlayed < 250) {
      spinsLeft--; spinsPlayed++;
      dom.modeBadge.textContent = mask === 7 ? 'TRIPLE SANCTUM' : 'FREE SPINS';
      dom.modeInfo.textContent = `Spin ${spinsPlayed} of ${totalSpins} · ${describeMask(mask)}`;
      dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;

      const stops = sampleStops(LIVE_FS_STRIPS);
      const grid = buildGrid(LIVE_FS_STRIPS, stops);
      const { surgeSet, rubySet } = applyFeatureTransformsToGrid(grid, mask, seal.addWilds || 0);
      const orbPrizes = {};
      for (let c = 0; c < 5; c++) for (let r = 0; r < 3; r++) if (grid[c][r] === 'ORB') orbPrizes[`${c},${r}`] = drawOrbPrize(hasMastery());

      runtime.slamBoost = 1;
      await animateReelsToTarget(LIVE_FS_STRIPS, stops, grid, orbPrizes, h.wildMult, stake, { rubySet, surgeSet });

      const mult = (((mask & BIT_B) ? h.blueMult : 1) + (seal.addMult || 0)) * h.fsWaysBonusMult;
      const ev = evaluateWaysGrid(grid, h.wildMult, mult, stake, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, h.extremeBonusMult);
      renderStaticGrid(grid, orbPrizes, h.wildMult, stake, { winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0, rubySet, surgeSet });

      if (ev.totalWin > 0) {
        bonusTotal += ev.totalWin;
        const isBigFsSpin = getPrestigeWinPct(ev.totalWin) >= 5;
        awardCredits(ev.totalWin, { popup: true, popupCls: isBigFsSpin ? 'big' : '' });
        dom.winTickerMsg.textContent = formatWaysCallout(ev.wins) || `Bonus Scatter Pay +${fmtNum(ev.scPay)}`;
        await animateWinCountUp(ev.totalWin, isBigFsSpin ? 650 : 380);
        sfx.win(isBigFsSpin ? 1 : 0, spinsPlayed);
      }

      let nm = 0;
      for (const bit of bits) if ((ev.scMask & bit) && !(mask & bit) && (ev.scCount >= 3 || csprngInt(1000) < h.fsUpgPermille)) nm |= bit;
      if (ev.coloredScatters.length) await animateRelicOrbsToVessels(ev.coloredScatters, nm);

      if (ev.scCount >= 3) {
        if (nm) { mask |= nm; runtime.activeFeatureMask = mask; state.stats.vesselPops++; if (mask === 7) state.stats.triplePops++; sfx.vesselPop(); triggerCabinetShake(); updateVesselsUI(); }
        const addSp = SCATTER_FS_RETRIG[Math.min(5, ev.scCount)] + ((nm & BIT_G) ? h.greenSpins : 0);
        spinsLeft += addSp; totalSpins += addSp;
        showToast(nm ? 'RETRIGGER + VESSEL POP!' : 'FREE SPINS RETRIGGER!', `+${addSp} Free Spins added!`);
      } else if (nm) {
        mask |= nm; runtime.activeFeatureMask = mask; state.stats.vesselPops++; if (mask === 7) state.stats.triplePops++;
        let addSp = 0;
        for (const bit of bits) if (nm & bit) addSp += (bit === BIT_G) ? h.greenSpins : MID_POP_EXTRA_SPINS;
        spinsLeft += addSp; totalSpins += addSp;
        sfx.vesselPop(); triggerCabinetShake(); updateVesselsUI();
        showToast('MID-BONUS VESSEL POP!', `${maskToTitle(mask)} · +${addSp} Extra Spins!`);
      }

      if (hasSunVault() && ev.orbCount >= 6) bonusTotal += await runSunVaultBonus(grid, orbPrizes, stake);

      dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;
      updateHud();
      await sleep(Math.round(380 / (getMotorMult() * getBonusSpeed())));
    }

    recordFreeSpinMilestoneFeats(mask);
    const fsHit = recordPrestigeTierWin(bonusTotal, { skipHistory: true });
    recordBigHit('bonus', mask === 7 ? 'Triple Sanctum FS' : 'Sanctum Free Spins', bonusTotal);
    runtime.activeFeatureMask = 0;
    updateVesselsUI();
    sfx.win(2, runtime.hotStreak); spawnCoinShower(fsHit?.tier === 'jackpot' ? 56 : 42);
    const fsKicker = fsHit ? `${fsHit.label} · ${fsHit.pct.toFixed(1)}% OF PRESTIGE GOAL` : `${spinsPlayed} FREE SPINS COMPLETE`;
    const fsTierCls = (mask === 7 || fsHit?.tier === 'jackpot') ? 'tier-jackpot' : 'tier-mega';
    await showCabinetOverlay({
      kicker: fsKicker, title: mask === 7 ? 'TRIPLE SANCTUM VICTORY!' : 'FREE SPINS COMPLETE',
      amount: `+${fmtNum(bonusTotal)}`, sub: describeMask(mask),
      btnText: 'RETURN TO SANCTUM', autoMs: 2500, tierCls: fsTierCls,
    });
    checkAutoSmartStop('onBonus', `Free Spins completed (+${fmtNum(bonusTotal)} cr)!`);
    resetBaseModeHeader();
    return bonusTotal;
  }

  /* =========================================================================
     9B. ANCIENT GREECE BONUSES: POSEIDON COLLECTOR, OLYMPUS FS, WHEEL, MAZE
     ========================================================================= */
  async function runPoseidonCollectorBonus(initPearlCoords, stake) {
    const h = eraHelpers();
    const jp = E.GREECE_JACKPOTS;
    const totalCells = 24;

    await playPoseidonWaveSurge();

    if (state.fastBonusOn) {
      const res = E.simPoseidonCollectorFast(initPearlCoords.length, h, stake, state.progMults);
      for (const tier of res.hitTiers) state.progMults[tier] = 0;
      state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
      if (res.hitGrand) state.stats.grands++;
      advanceBounty('vaults', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', res.hitGrand ? 'Poseidon 24/24 GRAND' : 'Poseidon Collector', res.total);
      awardCredits(res.total, { popup: true, popupText: `POSEIDON +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Poseidon Collector won +${fmtNum(res.total)} Dr!`);
      checkAutoSmartStop('onBonus', `Poseidon Collector completed (+${fmtNum(res.total)} Dr)!`);
      updateHud();
      return res.total;
    }

    const locked = {}; // "c,r" -> { val, tier, isTrident, mod }
    const hitTiers = new Set();
    for (const pt of initPearlCoords) {
      const p = E.drawEraOrbPrize('greece', hasMastery());
      if (p.tier) hitTiers.add(p.tier);
      locked[`${pt.col},${pt.row}`] = { val: getOrbCreditValue(p, stake), tier: p.tier, isTrident: false, mod: null };
    }

    const livesState = { maxLives: h.holdStartLives };
    let lives = livesState.maxLives;
    const hitPermille = getEffectiveHoldHitPermille(h);
    const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
    const pearlSvg = E.getEraSymbolSVG('greece', 'PEARL');

    sfx.vesselPop(); triggerCabinetShake();
    await showCabinetOverlay({
      kicker: '6+ POSEIDON PEARLS LANDED', title: 'POSEIDON’S TRIDENT COLLECTOR',
      amount: `${Object.keys(locked).length} / 24 LOCKED`,
      sub: `${livesState.maxLives} Respins — Trident, Whirlpool Vortex, Zeus Bolt, Ambrosia Shell & Pandora’s Urn! Fill 24/24 for GRAND!`,
      btnText: 'DIVE DEEP', autoMs: 2200, tierCls: 'tier-mega',
    });

    dom.modeBadge.textContent = 'POSEIDON COLLECTOR';
    dom.modeInfo.textContent = `Respins: ${lives}/${livesState.maxLives} · Olympian Special Pearls active!`;
    dom.modeRight.textContent = `${Object.keys(locked).length} / 24 PEARLS`;
    dom.vaultOverlay.classList.add('active');

    const renderBoard = (justLocked = null, boostedSet = null) => {
      let html = '';
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 6; c++) {
          const k = `${c},${r}`, item = locked[k];
          if (item) {
            const spCls = item.specialId ? ' era-special-orb' : '';
            const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const jl = justLocked && justLocked.has(k) ? ' just-locked' : '';
            const bf = boostedSet && boostedSet.has(k) ? ' mod-boost-flash' : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('greece', item.specialId) : pearlSvg;
            const lbl = item.tier || fmtNum(item.val, 0);
            html += `<div class="vault-cell locked${spCls}${jl}${bf}" data-vcell="${k}"${accent}>${art}<span class="orb-label-badge${tc}">${lbl}</span></div>`;
          } else {
            html += `<div class="vault-cell" data-vcell="${k}"><div class="vault-blank-glyph"></div></div>`;
          }
        }
      }
      dom.vaultOverlay.innerHTML = html;
    };

    renderBoard();
    await sleep(320);
    const cellH = getCellHeight();

    while (lives > 0 && Object.keys(locked).length < totalCells) {
      const cntNow = Object.keys(locked).length;
      const isSusp = lives === 1 || cntNow >= 21;
      dom.modeInfo.textContent = isSusp
        ? `FINAL TENSION! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to GRAND!`
        : `Respins: ${lives}/${livesState.maxLives} · Flying Pearls & Olympian Specials...`;

      const cellTasks = [];
      const newlyLocked = new Set();
      const boostedSet = new Set();
      const specialEvents = [];
      let specialMsg = null;

      for (let c = 0; c < 6; c++) {
        for (let r = 0; r < 4; r++) {
          const k = `${c},${r}`;
          if (locked[k]) continue;
          const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
          if (!cellEl) continue;

          const didHit = csprngInt(1000) < hitPermille;
          let item = null;
          if (didHit) {
            if (csprngInt(1000) < specialPermille) {
              const sp = E.drawEraHoldSpecial('greece', livesState.maxLives < 5);
              const res = E.resolveEraHoldSpecial('greece', sp, c, r, 6, 4, locked, stake, h, livesState, jp, state.progMults);
              item = res.item;
              if (item.tier) hitTiers.add(item.tier);
              for (const tk of res.targets) boostedSet.add(tk);
              specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
              specialMsg = res.hudMsg;
            } else {
              const p = E.drawEraOrbPrize('greece', hasMastery());
              if (p.tier) hitTiers.add(p.tier);
              item = { val: getOrbCreditValue(p, stake), tier: p.tier, isTrident: false, mod: null };
            }
            locked[k] = item;
            newlyLocked.add(k);
          }

          const fillerCnt = (isSusp ? 9 : 5) + c * 2;
          let trackHtml = '';
          if (didHit) {
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('greece', item.specialId) : pearlSvg;
            trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
          } else {
            trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
          }
          for (let f = 0; f < fillerCnt; f++) {
            trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? pearlSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
          }
          cellEl.classList.toggle('vault-suspense', isSusp);
          cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
          const trackEl = cellEl.firstElementChild;
          const startY = -fillerCnt * cellH;
          trackEl.style.transform = `translateY(${Math.round(startY)}px)`;
          const durMs = ((isSusp ? 740 : 450) + c * 85 + r * 28) / (getMotorMult() * getBonusSpeed());
          cellTasks.push({ cellEl, trackEl, startY, durMs, progress: 0, stopped: false, didHit, col: c });
        }
      }

      await animateVaultTasks(cellTasks, isSusp);

      if (newlyLocked.size > 0) {
        lives = livesState.maxLives;
        sfx.win(specialMsg ? 1 : 0, newlyLocked.size + 1);
        triggerCabinetShake();
        if (specialMsg) dom.modeInfo.textContent = specialMsg;
      } else {
        lives--;
        if (isSusp) sfx.nearMissSigh();
        else sfx.reelStop(2, false);
      }
      renderBoard(newlyLocked, boostedSet);
      await animateHoldPostFx({ eraKey: 'greece', locked, newlyLocked, boostedSet, cols: 6, rows: 4, hitTiers, specialEvents });
      dom.modeRight.textContent = `${Object.keys(locked).length} / 24 PEARLS`;
      await sleep(Math.round(350 / (getMotorMult() * getBonusSpeed())));
    }

    let total = Object.values(locked).reduce((a, x) => a + x.val, 0);
    const lockedCnt = Object.keys(locked).length;
    const hitGrand = lockedCnt >= totalCells;
    if (hitGrand) {
      total = total * 1.5 + (jp.GRAND.seed + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale(eraId()) * stake;
      hitTiers.add('GRAND');
      showToast('24/24 OLYMPUS GRAND JACKPOT!', `1.5× Full Board + GRAND! Won +${fmtNum(total)} Dr!`);
    } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
      total *= 1.35;
    }
    for (const tier of hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    if (hitGrand) state.stats.grands++;
    advanceBounty('vaults', 1);

    const hit = recordPrestigeTierWin(total, { skipHistory: true });
    recordBigHit('bonus', hitGrand ? 'Poseidon 24/24 GRAND' : 'Poseidon Collector', total);
    awardCredits(total, { popup: true, popupText: `POSEIDON +${fmtNum(total)}!`, popupCls: 'big' });
    animateWinCountUp(total, 700);
    sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : 36);

    await showBonusTallyCard({
      kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'POSEIDON COLLECTOR COMPLETE',
      title: `${Object.keys(locked).length} PEARLS & TRIDENTS`,
      amountVal: total, currency: 'Dr', sub: 'Greek Drachmas added to your Agora treasury!',
      btnText: 'COLLECT', autoMs: 2500, tierCls: hitGrand || hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
    });
    dom.vaultOverlay.classList.remove('active');
    checkAutoSmartStop('onBonus', `Poseidon Collector completed (+${fmtNum(total)} Dr)!`);
    updateHud();
    return total;
  }

  async function runOlympusFreeSpins(stake, startMult = 1.0, title = 'MOUNT OLYMPUS LIGHTNING FREE SPINS') {
    const h = eraHelpers();
    await playOlympusLightningStorm();
    if (state.fastBonusOn) {
      const res = E.simOlympusFsFast(LIVE_FS_STRIPS, h, stake, state.progMults);
      state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
      advanceBounty('freeSpins', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', 'Olympus Free Spins', res.total);
      awardCredits(res.total, { popup: true, popupText: `OLYMPUS +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 600);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak); spawnCoinShower(36);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Olympus Free Spins won +${fmtNum(res.total)} Dr!`);
      checkAutoSmartStop('onBonus', `Olympus Free Spins completed (+${fmtNum(res.total)} Dr)!`);
      updateHud();
      return res.total;
    }

    let spinsLeft = h.baseFsSpins;
    let totalSpins = spinsLeft;
    let spinsPlayed = 0, bonusTotal = 0;
    let globalMult = Math.max(h.volatility === 'extreme' ? 3.0 : 1.0, startMult);
    runtime.activeFeatureMask = BIT_B;
    updateVesselsUI();

    sfx.vesselPop(); triggerCabinetShake();
    await showCabinetOverlay({
      kicker: 'ZEUS THUNDER UNLEASHED', title,
      amount: `${spinsLeft} FREE SPINS`,
      sub: `Persistent Global Cascade Multiplier (starts ${globalMult.toFixed(1)}×) climbs +${h.cascadeStep.toFixed(2)}× every cascade and NEVER resets!`,
      btnText: 'UNLEASH LIGHTNING', autoMs: 2200, tierCls: 'tier-mega',
    });

    showCascadeMultPill(globalMult, 'ZEUS FS');
    while (spinsLeft > 0 && spinsPlayed < 120) {
      spinsLeft--; spinsPlayed++;
      dom.modeBadge.textContent = 'OLYMPUS FS';
      dom.modeInfo.textContent = `Spin ${spinsPlayed} of ${totalSpins} · Persistent Zeus Cascade Mult: ${globalMult.toFixed(1)}×`;
      dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · ${globalMult.toFixed(1)}×`;

      const stops = sampleStops(LIVE_FS_STRIPS);
      const initGrid = buildGrid(LIVE_FS_STRIPS, stops);
      let liveOrbs = {};
      for (let c = 0; c < 6; c++) for (let r = 0; r < 4; r++) if (initGrid[c][r] === 'PEARL') liveOrbs[`${c},${r}`] = E.drawEraOrbPrize('greece', hasMastery());

      runtime.slamBoost = 1;
      await animateReelsToTarget(LIVE_FS_STRIPS, stops, initGrid, liveOrbs, h.wildMult, stake);

      const casc = E.resolveGreeceCascades(LIVE_FS_STRIPS, stops, h, globalMult, stake * h.bonusPayMult * 1.25, true);
      globalMult = casc.endMult;

      for (let si = 0; si < casc.steps.length; si++) {
        liveOrbs = await animateGreeceCascadeStep(casc.steps[si], liveOrbs, h.wildMult, stake, 1, si, { label: 'ZEUS FS' });
      }
      renderStaticGrid(casc.finalGrid, liveOrbs, h.wildMult, stake);
      runtime.currentGrid = casc.finalGrid.map((col) => [...col]);

      if (casc.totalWin > 0) {
        bonusTotal += casc.totalWin;
        awardCredits(casc.totalWin, { popup: true, popupCls: getPrestigeWinPct(casc.totalWin) >= 5 ? 'big' : '' });
        await animateWinCountUp(casc.totalWin, 420);
        sfx.win(casc.cascadeCount >= 3 ? 1 : 0, casc.cascadeCount);
      }
      if (casc.boltCoords.length >= 3) {
        spinsLeft += 4; totalSpins += 4;
        showToast('OLYMPUS RETRIGGER!', '+4 Lightning Free Spins added!');
      }
      if (hasP1() && casc.pearlCoords.length >= 6) {
        bonusTotal += await runPoseidonCollectorBonus(casc.pearlCoords, stake);
      }
      dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · ${globalMult.toFixed(1)}×`;
      updateHud();
      await sleep(Math.round(320 / (getMotorMult() * getBonusSpeed())));
    }
    hideCascadeMultPill();

    state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    runtime.activeFeatureMask = 0;
    updateVesselsUI();

    const hit = recordPrestigeTierWin(bonusTotal, { skipHistory: true });
    recordBigHit('bonus', `Olympus FS (${globalMult.toFixed(1)}× Peak)`, bonusTotal);
    sfx.win(2, runtime.hotStreak); spawnCoinShower(44);
    await showCabinetOverlay({
      kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : `${spinsPlayed} OLYMPUS SPINS COMPLETE`,
      title: `PEAK ${globalMult.toFixed(1)}× ZEUS LIGHTNING!`,
      amount: `+${fmtNum(bonusTotal)} Dr`, sub: 'Cascading thunder Drachmas added to your treasury!',
      btnText: 'RETURN TO AGORA', autoMs: 2500, tierCls: hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Olympus Free Spins completed (+${fmtNum(bonusTotal)} Dr)!`);
    resetBaseModeHeader();
    return bonusTotal;
  }

  async function runDualConcentricWheelUI({ eraKey, kicker, title, sub, btnLabel, segments, chosen, ringMult, revealLine }) {
    await showBonusCurtain(kicker, title, eraKey);
    ensureMobilePlayForBonus('interactive', title);
    runtime.overlayAllowBackdrop = false;
    dom.overlayCard.className = 'overlay-card tier-reveal';
    dom.ovKicker.textContent = kicker;
    dom.ovTitle.textContent = title;
    dom.ovAmount.style.display = 'none';
    dom.ovSub.textContent = sub;
    dom.ovBtn.style.display = 'none';
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

    const innerAngles = { 2: 45, 3: 135, 4: 225, 5: 315 };
    const pegDots = Array.from({ length: 12 }, (_, i) => {
      const a = (i * 30 - 90) * Math.PI / 180;
      const x = 100 + Math.cos(a) * 94, y = 100 + Math.sin(a) * 94;
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="#fff3b0" stroke="#7a4c10" stroke-width="1.2"/>`;
    }).join('');
    const innerRingSvg = `<svg viewBox="0 0 120 120" class="inner-ring-svg">
      <circle cx="60" cy="60" r="56" fill="#182238" stroke="#ffd866" stroke-width="3"/>
      <line x1="60" y1="4" x2="60" y2="116" stroke="rgba(255,220,120,0.45)" stroke-width="1.5"/>
      <line x1="4" y1="60" x2="116" y2="60" stroke="rgba(255,220,120,0.45)" stroke-width="1.5"/>
      <text x="84" y="39" text-anchor="middle" fill="#a8e8ff" font-family="Georgia,serif" font-weight="900" font-size="16" transform="rotate(45 84 39)">2×</text>
      <text x="84" y="87" text-anchor="middle" fill="#9effc4" font-family="Georgia,serif" font-weight="900" font-size="16" transform="rotate(135 84 87)">3×</text>
      <text x="36" y="87" text-anchor="middle" fill="#ffe07a" font-family="Georgia,serif" font-weight="900" font-size="16" transform="rotate(225 36 87)">4×</text>
      <text x="36" y="39" text-anchor="middle" fill="#ff9e9e" font-family="Georgia,serif" font-weight="900" font-size="16" transform="rotate(315 36 39)">5×</text>
    </svg>`;

    dom.ovCustomArea.innerHTML = `
      <div class="wheel-wrap dual-wheel-wrap">
        <div id="dualWheelPointer" class="wheel-pointer dual-pointer"></div>
        <div id="dualWheelSparks" class="dual-wheel-sparks"></div>
        <div id="dualOuterDisc" class="wheel-disc dual-outer-disc">
          ${buildWheelLabelsSVG(segments)}
          <svg class="wheel-pegs-svg" viewBox="0 0 200 200">${pegDots}</svg>
        </div>
        <div id="dualInnerDisc" class="dual-inner-disc">${innerRingSvg}</div>
        <div id="dualWheelHub" class="wheel-hub dual-wheel-hub">2×–5×<br>RING</div>
      </div>
      <div id="dualRingBanner" class="ring-mult-pill">DUAL RINGS READY · OUTER PRIZE × INNER MULTIPLIER</div>
      <button id="btnSpinDualWheel" class="overlay-cta" type="button">${btnLabel}</button>
      <div id="dualWheelAutoHint" class="auto-pick-hint"></div>`;

    const spinBtn = $('btnSpinDualWheel');
    const hintEl = $('dualWheelAutoHint');
    await waitForInteractiveChoice([spinBtn], { defaultIndex: 0, hintEl, countdownMs: 1100 });
    spinBtn.disabled = true;
    sfx.vesselPop();

    const outerEl = $('dualOuterDisc');
    const innerEl = $('dualInnerDisc');
    const ptrEl = $('dualWheelPointer');
    const hubEl = $('dualWheelHub');
    const bannerEl = $('dualRingBanner');
    const sparksEl = $('dualWheelSparks');

    // Slight dramatic near-miss offset that crawls home during final 20%
    const outerTarget = 1800 + (360 - chosen.angle);
    const innerTarget = -(1440 + (innerAngles[ringMult] || 45));
    const totalMs = scaleBonusMs(3200, 750);

    await abortablePromise((resolve) => {
      const t0 = performance.now();
      let lastPeg = -1;
      let raf = 0;
      const easeSuspense = (t) => 1 - Math.pow(1 - t, 4);
      const step = (now) => {
        const p = Math.min(1, (now - t0) / totalMs);
        const e = easeSuspense(p);
        const oDeg = outerTarget * e;
        const iDeg = innerTarget * Math.min(1, easeSuspense(Math.min(1, p * 1.12)));
        if (outerEl) outerEl.style.transform = `rotate(${oDeg.toFixed(2)}deg)`;
        if (innerEl) innerEl.style.transform = `rotate(${iDeg.toFixed(2)}deg)`;
        const pegIdx = Math.floor(oDeg / 30);
        if (pegIdx !== lastPeg) {
          lastPeg = pegIdx;
          sfx.wheelTick(0.9 + (1 - p) * 0.25);
          if (ptrEl) {
            ptrEl.classList.remove('peg-kick');
            void ptrEl.offsetWidth;
            ptrEl.classList.add('peg-kick');
          }
          if (hubEl && p < 0.88) {
            const fake = [2, 3, 4, 5][pegIdx % 4];
            hubEl.innerHTML = `${fake}×<br>RING`;
          }
        }
        if (p < 1) {
          raf = requestAnimationFrame(step);
        } else {
          resolve();
        }
      };
      raf = requestAnimationFrame(step);
      return () => { if (raf) cancelAnimationFrame(raf); };
    });

    if (bannerEl) { bannerEl.textContent = `LOCKED: ${ringMult}× ${chosen.label}!`; bannerEl.classList.add('locked'); }
    if (hubEl) hubEl.innerHTML = `${ringMult}×<br>LOCK`;
    if (sparksEl && !rootState.lowFx) {
      sparksEl.innerHTML = Array.from({ length: 10 }, (_, i) => `<span class="wheel-spark" style="--sa:${i * 36}deg;"></span>`).join('');
    }
    sfx.win(2, 4); triggerCabinetShake(); spawnCoinShower(42);
    dom.ovSub.textContent = revealLine;
    await sleep(scaleBonusMs(1150, 320));
    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';
  }

  async function runOracleWheelBonus(stake) {
    const h = eraHelpers();
    const jp = E.GREECE_JACKPOTS;
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    const jpScale = h.jackpotMult * (h.p3Scale || 1) * 0.55;
    const segments = [
      { label: '42× DRACHMAS',     shortTop: '42×',   shortSub: 'DRACHMAS', angle: 30,  kind: 'cash', mult: 42 },
      { label: 'MINI JACKPOT',     shortTop: 'MINI',  shortSub: 'JACKPOT',  angle: 90,  kind: 'jp',   tier: 'MINI' },
      { label: '85× DRACHMAS',     shortTop: '85×',   shortSub: 'DRACHMAS', angle: 150, kind: 'cash', mult: 85 },
      { label: 'MINOR JACKPOT',    shortTop: 'MINOR', shortSub: 'JACKPOT',  angle: 210, kind: 'jp',   tier: 'MINOR' },
      { label: 'SUPER OLYMPUS FS', shortTop: 'SUPER', shortSub: 'OLYMP FS', angle: 270, kind: 'fs' },
      { label: 'MAJOR JACKPOT',    shortTop: 'MAJOR', shortSub: 'JACKPOT',  angle: 330, kind: 'jp',   tier: 'MAJOR' },
    ];
    const weights = [16, 18, 16, 18, 18, 14];
    const roll = csprngInt(100);
    let acc = 0, pickIdx = 0;
    for (let i = 0; i < weights.length; i++) { acc += weights[i]; if (roll < acc) { pickIdx = i; break; } }
    const chosen = segments[pickIdx];
    const ringMult = E.rollBonusRingMult();

    if (state.fastBonusOn) {
      let won = 0;
      if (chosen.kind === 'cash') won = chosen.mult * h.bonusPayMult * ps * ringMult * stake;
      else if (chosen.kind === 'jp') { won = (jp[chosen.tier].seed + (state.progMults[chosen.tier] || 0)) * jpScale * ringMult * stake; state.progMults[chosen.tier] = 0; }
      else won = await runOlympusFreeSpins(stake, 2.0 + ringMult, `ORACLE SUPER OLYMPUS FS (${2 + ringMult}× START)`);
      if (chosen.kind !== 'fs') {
        awardCredits(won, { popup: true, popupText: `ORACLE ${ringMult}× +${fmtNum(won)}!`, popupCls: 'big' });
        recordBigHit('bonus', `Delphi Wheel (${ringMult}× ${chosen.label})`, won);
        checkAutoSmartStop('onBonus', `Delphi Wheel completed (+${fmtNum(won)} Dr)!`);
      }
      state.runFeats.wheels = (state.runFeats.wheels || 0) + 1;
      advanceBounty('wheelBonus', 1);
      updateHud();
      return won;
    }

    await runDualConcentricWheelUI({
      eraKey: 'greece',
      kicker: 'ORACLE OF DELPHI · PRESTIGE III',
      title: 'DUAL WHEEL OF FATE',
      sub: 'Outer Prize Wheel × Counter-Rotating Inner 2×–5× Multiplier Ring!',
      btnLabel: 'SPIN DUAL WHEEL OF FATE',
      segments, chosen, ringMult,
      revealLine: chosen.kind === 'fs'
        ? `THE ORACLE DECREES: SUPER OLYMPUS FS (${2 + ringMult}× START MULT)!`
        : `THE ORACLE DECREES: ${ringMult}× ${chosen.label}!`,
    });

    state.runFeats.wheels = (state.runFeats.wheels || 0) + 1;
    advanceBounty('wheelBonus', 1);

    if (chosen.kind === 'fs') {
      return await runOlympusFreeSpins(stake, 2.0 + ringMult, `ORACLE SUPER OLYMPUS FS (${2 + ringMult}× START)`);
    }
    let won = 0;
    if (chosen.kind === 'cash') won = chosen.mult * h.bonusPayMult * ps * ringMult * stake;
    else { won = (jp[chosen.tier].seed + (state.progMults[chosen.tier] || 0)) * jpScale * ringMult * stake; state.progMults[chosen.tier] = 0; }
    awardCredits(won, { popup: true, popupText: `${ringMult}× ${chosen.label} +${fmtNum(won)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Delphi Wheel: ${ringMult}× ${chosen.label}`, won);
    animateWinCountUp(won, 620);
    await showBonusTallyCard({
      kicker: `ORACLE OF DELPHI · ${ringMult}× RING BOOST`,
      title: chosen.label,
      amountVal: won, currency: 'Dr',
      sub: 'Concentric Wheel of Fate prize added to your Agora treasury!',
      tierCls: chosen.tier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Delphi Wheel completed (+${fmtNum(won)} Dr)!`);
    updateHud();
    return won;
  }

  async function runLabyrinthBonus(stake) {
    const h = eraHelpers();
    const jp = E.GREECE_JACKPOTS;
    const ps = (h.payShare || 1) * (h.p4Scale || 1);
    if (state.fastBonusOn) {
      const res = E.simLabyrinthFast(h, stake, state.progMults);
      if (res.chestTier) state.progMults[res.chestTier] = 0;
      state.runFeats.labyrinths = (state.runFeats.labyrinths || 0) + 1;
      awardCredits(res.total, { popup: true, popupText: res.chestTier ? `MAZE ${res.chestTier} +${fmtNum(res.total)}!` : `LABYRINTH +${fmtNum(res.total)}!`, popupCls: 'big' });
      recordBigHit('bonus', res.chestTier ? `Labyrinth + ${res.chestTier} Chest` : 'Labyrinth of Crete', res.total);
      animateWinCountUp(res.total, 580);
      sfx.win(2, 3);
      checkAutoSmartStop('onBonus', `Labyrinth completed (+${fmtNum(res.total)} Dr)!`);
      updateHud();
      return res.total;
    }

    const multSteps = [24, 48, 86, 150, 280];
    let floor = 0, bankMult = 0;
    let wonChestTier = null;
    await showBonusCurtain('LABYRINTH OF CRETE · PRESTIGE IV', 'MINOTAUR DUNGEON MAP', 'greece');
    ensureMobilePlayForBonus('interactive', 'LABYRINTH READY');
    runtime.overlayAllowBackdrop = false;
    dom.overlayCard.className = 'overlay-card tier-reveal';
    dom.ovKicker.textContent = 'LABYRINTH OF CRETE · PRESTIGE IV';
    dom.ovTitle.textContent = 'MINOTAUR DUNGEON MAP';
    dom.ovBtn.style.display = 'none';
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

    let total = 0;
    while (floor < 5) {
      const prizeMult = multSteps[floor];
      const bankedCredits = bankMult * h.bonusPayMult * ps * stake;
      dom.ovAmount.style.display = 'block';
      dom.ovAmount.textContent = bankMult > 0 ? `BANKED: ${fmtNum(bankedCredits)} Dr` : 'CHAMBER I OF V';
      dom.ovSub.textContent = floor === 4
        ? `FINAL CHAMBER V/5 — Pick a glowing archway for +${prizeMult}× + GUARANTEED 2.2× JACKPOT CHEST!`
        : `Chamber ${floor + 1}/5 — Click a torchlit doorway for +${prizeMult}× Fleece (or Bank & Exit safely)!`;

      dom.ovCustomArea.innerHTML = `
        <div class="stage-svg-box stage-greece-maze">
          <svg viewBox="0 0 360 88" class="stage-scene-svg">
            <rect x="0" y="0" width="360" height="88" fill="#101824"/>
            <g id="mazeMinotaur" transform="translate(180, 44)">
              <path d="M-28,-16 Q-44,-34 -24,-30 Q-16,-24 -12,-14 L12,-14 Q16,-24 24,-30 Q44,-34 28,-16 L20,18 L-20,18 Z" fill="#2c1d18" stroke="#c89a54" stroke-width="1.6"/>
              <circle cx="-7" cy="-2" r="3" fill="#ff5454"/><circle cx="7" cy="-2" r="3" fill="#ff5454"/>
              <circle cx="0" cy="10" r="4" fill="none" stroke="#ffd866" stroke-width="1.8"/>
            </g>
            ${[0, 1, 2, 3, 4].map((cIdx) => {
              const cx = 64 + cIdx * 58;
              const col = cIdx < floor ? '#5cf5a4' : cIdx === floor ? '#ffd866' : '#334155';
              return `<circle cx="${cx}" cy="76" r="6" fill="${col}" stroke="#fff" stroke-width="1"/><text x="${cx}" y="79" text-anchor="middle" fill="#0b1220" font-size="7.5" font-weight="900">${cIdx + 1}</text>`;
            }).join('')}
          </svg>
        </div>
        <div class="pick-seal-grid maze-doors-grid">
          ${[0, 1, 2].map((i) => `<button class="seal-btn maze-arch-btn" data-door="${i}" type="button">
            <span class="seal-title">🏛 ARCH ${['I', 'II', 'III'][i]}</span>
            <span class="seal-desc">${floor === 4 ? 'Vault Door' : `+${prizeMult}× Fleece`}</span>
          </button>`).join('')}
        </div>
        ${floor >= 1 ? `<button id="btnBankMaze" class="overlay-cta" type="button" style="margin-top:6px;">BANK ${fmtNum(bankedCredits)} Dr &amp; EXIT</button>` : ''}
        <div id="mazeAutoHint" class="auto-pick-hint"></div>`;

      const doors = Array.from(dom.ovCustomArea.querySelectorAll('[data-door]'));
      const bankBtn = $('btnBankMaze');
      const items = doors.map((el, i) => ({ el, value: `door_${i}` }));
      if (bankBtn) items.push({ el: bankBtn, value: 'bank' });
      const defIdx = floor >= 3 ? items.length - 1 : csprngInt(3);
      const choice = await waitForInteractiveChoice(items, { defaultIndex: defIdx, hintEl: $('mazeAutoHint'), countdownMs: 1100 });

      doors.forEach((b) => { b.disabled = true; });
      if (bankBtn) bankBtn.disabled = true;

      if (choice === 'bank') {
        sfx.win(2, 3);
        total = bankedCredits;
        break;
      }
      const pick = Number(choice.split('_')[1]);
      const pickedBtn = doors[pick];
      const hitMinotaur = csprngInt(4) === 0;
      if (hitMinotaur) {
        sfx.nearMissSigh(); triggerCabinetShake();
        const mino = $('mazeMinotaur');
        if (mino) mino.setAttribute('transform', 'translate(180, 40) scale(1.25)');
        pickedBtn.classList.add('unpicked');
        pickedBtn.querySelector('.seal-title').textContent = 'MINOTAUR!';
        pickedBtn.querySelector('.seal-desc').textContent = '45% Salvage';
        dom.ovSub.textContent = 'The Minotaur ambushed the corridor! Escaped with 45% Golden Fleece salvage!';
        await sleep(scaleBonusMs(920, 280));
        total = Math.max(28, bankMult * 0.45) * h.bonusPayMult * ps * stake;
        break;
      } else {
        sfx.sealCrack();
        bankMult += prizeMult;
        pickedBtn.classList.add('chosen');
        pickedBtn.querySelector('.seal-title').textContent = `+${prizeMult}× FLEECE!`;
        pickedBtn.querySelector('.seal-desc').textContent = 'CHAMBER CLEAR ✓';
        await sleep(scaleBonusMs(560, 180));
        floor++;
        if (floor >= 5) {
          const rChest = csprngInt(100);
          wonChestTier = rChest < 42 ? 'MINOR' : rChest < 82 ? 'MAJOR' : 'GRAND';
          const chestWin = (jp[wonChestTier].seed + (state.progMults[wonChestTier] || 0)) * h.jackpotMult * 2.2 * stake;
          state.progMults[wonChestTier] = 0;
          total = bankMult * h.bonusPayMult * ps * stake + chestWin;
          sfx.win(2, 6); triggerCabinetShake();
        }
      }
    }

    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';

    state.runFeats.labyrinths = (state.runFeats.labyrinths || 0) + 1;
    awardCredits(total, { popup: true, popupText: wonChestTier ? `MAZE ${wonChestTier} +${fmtNum(total)}!` : `LABYRINTH +${fmtNum(total)}!`, popupCls: 'big' });
    recordBigHit('bonus', wonChestTier ? `Labyrinth + ${wonChestTier} Chest` : 'Labyrinth of Crete', total);
    animateWinCountUp(total, 650);
    await showBonusTallyCard({
      kicker: wonChestTier ? `5/5 CHAMBERS CLEARED · ${wonChestTier} CHEST!` : `LABYRINTH OF CRETE COMPLETE`,
      title: wonChestTier ? `${wonChestTier} MINOTAUR JACKPOT!` : 'GOLDEN FLEECE SECURED!',
      amountVal: total, currency: 'Dr',
      sub: 'Labyrinth treasure added to your Agora treasury!',
      tierCls: wonChestTier === 'GRAND' || wonChestTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Labyrinth completed (+${fmtNum(total)} Dr)!`);
    updateHud();
    return total;
  }

  /* =========================================================================
     9C. ANCIENT ROME BONUSES: CAESAR TRIUMPH, COLOSSEUM FS, CHARIOT RACE
     ========================================================================= */
  async function runCaesarTriumphBonus(initCoords, stake) {
    const h = eraHelpers();
    const jp = E.ROME_JACKPOTS;
    const totalCells = 20;

    await playCaesarTriumphTrigger();

    if (state.fastBonusOn) {
      const res = E.simCaesarTriumphFast(initCoords.length, h, stake, state.progMults);
      for (const tier of res.hitTiers) state.progMults[tier] = 0;
      state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
      if (res.hitGrand) state.stats.grands++;
      advanceBounty('vaults', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', res.hitGrand ? 'Caesar 20/20 GRAND' : 'Caesar’s Triumph', res.total);
      awardCredits(res.total, { popup: true, popupText: `TRIUMPH +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Caesar’s Triumph won +${fmtNum(res.total)} Dn!`);
      checkAutoSmartStop('onBonus', `Caesar’s Triumph completed (+${fmtNum(res.total)} Dn)!`);
      updateHud();
      return res.total;
    }

    const locked = {}; // "c,r" -> { val, tier, role, mod }
    const hitTiers = new Set();
    for (const pt of initCoords) {
      const p = E.drawEraOrbPrize('rome', hasMastery());
      if (p.tier) hitTiers.add(p.tier);
      locked[`${pt.col},${pt.row}`] = { val: getOrbCreditValue(p, stake), tier: p.tier, role: 'COIN', mod: null };
    }

    const livesState = { maxLives: h.holdStartLives };
    let lives = livesState.maxLives;
    const hitPermille = getEffectiveHoldHitPermille(h);
    const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
    const coinSvg = E.getEraSymbolSVG('rome', 'DENARIUS');

    sfx.vesselPop(); triggerCabinetShake();
    await showCabinetOverlay({
      kicker: '6+ IMPERIAL DENARII LANDED', title: 'CAESAR’S TRIUMPH HOLD & UPGRADE',
      amount: `${Object.keys(locked).length} / 20 LOCKED`,
      sub: `${livesState.maxLives} Respins — Centurion Tax, Gladiator Duel, Legion Banner, Emperor Laurel & Imperial Vault!`,
      btnText: 'HAIL CAESAR', autoMs: 2200, tierCls: 'tier-mega',
    });

    dom.modeBadge.textContent = 'CAESAR TRIUMPH';
    dom.modeInfo.textContent = `Respins: ${lives}/${livesState.maxLives} · Roman Special Coins active!`;
    dom.modeRight.textContent = `${Object.keys(locked).length} / 20 COINS`;
    dom.vaultOverlay.classList.add('active');

    const renderBoard = (justLocked = null, boostedSet = null) => {
      let html = '';
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 5; c++) {
          const k = `${c},${r}`, item = locked[k];
          if (item) {
            const spCls = item.specialId ? ' era-special-orb' : '';
            const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const jl = justLocked && justLocked.has(k) ? ' just-locked' : '';
            const bf = boostedSet && boostedSet.has(k) ? ' mod-boost-flash' : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('rome', item.specialId) : coinSvg;
            const lbl = item.tier || fmtNum(item.val, 0);
            html += `<div class="vault-cell locked${spCls}${jl}${bf}" data-vcell="${k}"${accent}>${art}<span class="orb-label-badge${tc}">${lbl}</span></div>`;
          } else {
            html += `<div class="vault-cell" data-vcell="${k}"><div class="vault-blank-glyph"></div></div>`;
          }
        }
      }
      dom.vaultOverlay.innerHTML = html;
    };

    renderBoard();
    await sleep(320);
    const cellH = getCellHeight();

    while (lives > 0 && Object.keys(locked).length < totalCells) {
      const cntNow = Object.keys(locked).length;
      const isSusp = lives === 1 || cntNow >= 18;
      dom.modeInfo.textContent = isSusp
        ? `FINAL TENSION! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to CAESAR GRAND!`
        : `Respins: ${lives}/${livesState.maxLives} · Flying Denarii & Imperial Specials...`;

      const cellTasks = [];
      const newlyLocked = new Set();
      const boostedSet = new Set();
      const specialEvents = [];
      let specialMsg = null;

      for (let c = 0; c < 5; c++) {
        for (let r = 0; r < 4; r++) {
          const k = `${c},${r}`;
          if (locked[k]) continue;
          const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
          if (!cellEl) continue;

          const didHit = csprngInt(1000) < hitPermille;
          let item = null;
          if (didHit) {
            if (csprngInt(1000) < specialPermille) {
              const sp = E.drawEraHoldSpecial('rome', livesState.maxLives < 5);
              const res = E.resolveEraHoldSpecial('rome', sp, c, r, 5, 4, locked, stake, h, livesState, jp, state.progMults);
              item = res.item;
              if (item.tier) hitTiers.add(item.tier);
              for (const tk of res.targets) boostedSet.add(tk);
              specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
              specialMsg = res.hudMsg;
            } else {
              const p = E.drawEraOrbPrize('rome', hasMastery());
              if (p.tier) hitTiers.add(p.tier);
              item = { val: getOrbCreditValue(p, stake), tier: p.tier, role: 'COIN', mod: null };
            }
            locked[k] = item;
            newlyLocked.add(k);
          }

          const fillerCnt = (isSusp ? 9 : 5) + c * 2;
          let trackHtml = '';
          if (didHit) {
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('rome', item.specialId) : coinSvg;
            trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
          } else {
            trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
          }
          for (let f = 0; f < fillerCnt; f++) {
            trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? coinSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
          }
          cellEl.classList.toggle('vault-suspense', isSusp);
          cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
          const trackEl = cellEl.firstElementChild;
          const startY = -fillerCnt * cellH;
          trackEl.style.transform = `translateY(${Math.round(startY)}px)`;
          const durMs = ((isSusp ? 740 : 450) + c * 95 + r * 30) / (getMotorMult() * getBonusSpeed());
          cellTasks.push({ cellEl, trackEl, startY, durMs, progress: 0, stopped: false, didHit, col: c });
        }
      }

      await animateVaultTasks(cellTasks, isSusp);

      if (newlyLocked.size > 0) {
        lives = livesState.maxLives;
        sfx.win(specialMsg ? 1 : 0, newlyLocked.size + 1);
        triggerCabinetShake();
        if (specialMsg) dom.modeInfo.textContent = specialMsg;
      } else {
        lives--;
        if (isSusp) sfx.nearMissSigh();
        else sfx.reelStop(2, false);
      }
      renderBoard(newlyLocked, boostedSet);
      await animateHoldPostFx({ eraKey: 'rome', locked, newlyLocked, boostedSet, cols: 5, rows: 4, hitTiers, specialEvents });
      dom.modeRight.textContent = `${Object.keys(locked).length} / 20 COINS`;
      await sleep(Math.round(350 / (getMotorMult() * getBonusSpeed())));
    }

    let total = Object.values(locked).reduce((a, x) => a + x.val, 0);
    const lockedCnt = Object.keys(locked).length;
    const hitGrand = lockedCnt >= totalCells;
    if (hitGrand) {
      total = total * 1.5 + (jp.GRAND.seed + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale(eraId()) * stake;
      hitTiers.add('GRAND');
      showToast('20/20 CAESAR GRAND JACKPOT!', `1.5× Full Board + GRAND! Won +${fmtNum(total)} Dn!`);
    } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
      total *= 1.35;
    }
    for (const tier of hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    if (hitGrand) state.stats.grands++;
    advanceBounty('vaults', 1);

    const hit = recordPrestigeTierWin(total, { skipHistory: true });
    recordBigHit('bonus', hitGrand ? 'Caesar 20/20 GRAND' : 'Caesar’s Triumph', total);
    awardCredits(total, { popup: true, popupText: `TRIUMPH +${fmtNum(total)}!`, popupCls: 'big' });
    animateWinCountUp(total, 700);
    sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : 36);

    await showBonusTallyCard({
      kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'CAESAR’S TRIUMPH COMPLETE',
      title: `${Object.keys(locked).length} IMPERIAL COINS CLAIMED`,
      amountVal: total, currency: 'Dn', sub: 'Roman Denarii added to your Imperial treasury!',
      btnText: 'COLLECT', autoMs: 2500, tierCls: hitGrand || hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
    });
    dom.vaultOverlay.classList.remove('active');
    checkAutoSmartStop('onBonus', `Caesar’s Triumph completed (+${fmtNum(total)} Dn)!`);
    updateHud();
    return total;
  }

  async function runColosseumFreeSpins(stake) {
    const h = eraHelpers();
    await playColosseumBattleTrigger();
    if (state.fastBonusOn) {
      const res = E.simColosseumFsFast(LIVE_FS_STRIPS, h, stake, state.progMults);
      state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
      advanceBounty('freeSpins', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', 'Colosseum Battle FS', res.total);
      awardCredits(res.total, { popup: true, popupText: `COLOSSEUM +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 600);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak); spawnCoinShower(36);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Colosseum Battle won +${fmtNum(res.total)} Dn!`);
      checkAutoSmartStop('onBonus', `Colosseum Battle FS completed (+${fmtNum(res.total)} Dn)!`);
      updateHud();
      return res.total;
    }

    let spinsLeft = h.baseFsSpins;
    let totalSpins = spinsLeft;
    let spinsPlayed = 0, bonusTotal = 0;
    const sticky = h.hasP4
      ? { '1,1': { sym: 'W_R', mult: h.volatility === 'extreme' ? 4 : 3 }, '3,2': { sym: 'W_R', mult: h.volatility === 'extreme' ? 4 : 3 } }
      : (h.volatility === 'extreme' ? { '2,1': { sym: 'W_R', mult: 4 } } : {}); // "c,r" -> { sym, mult }
    runtime.activeFeatureMask = BIT_B;
    updateVesselsUI();

    sfx.vesselPop(); triggerCabinetShake();
    await showCabinetOverlay({
      kicker: 'THE ARENA ROARS!', title: 'COLOSSEUM BATTLE FREE SPINS',
      amount: `${spinsLeft} FREE SPINS`,
      sub: h.hasP4
        ? 'IMPERIAL P4 BOOST: Starts with 2 guaranteed Sticky Gladiator Wilds! Duel Wilds grow +1× to +3× every spin!'
        : (h.volatility === 'extreme'
          ? 'TRIUMPH HUNT BOOST: Starts with a Sticky 4× Gladiator Wild pre-locked at center! Duel Wilds grow +1× to +3× every spin!'
          : 'Gladiator Wilds lock STICKY & duel every spin for permanent +1× to +3× multiplier growth!'),
      btnText: 'ENTER ARENA', autoMs: 2200, tierCls: 'tier-mega',
    });

    while (spinsLeft > 0 && spinsPlayed < 120) {
      spinsLeft--; spinsPlayed++;
      dom.modeBadge.textContent = 'COLOSSEUM FS';
      dom.modeInfo.textContent = `Spin ${spinsPlayed} of ${totalSpins} · Sticky Gladiators: ${Object.keys(sticky).length}/6`;
      dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;

      const upgradedKeys = [];
      for (const k of Object.keys(sticky)) {
        if (csprngInt(100) < 42) {
          sticky[k].mult = Math.min(25, sticky[k].mult + 1 + csprngInt(3));
          upgradedKeys.push(k);
        }
      }

      const stops = sampleStops(LIVE_FS_STRIPS);
      const grid = buildGrid(LIVE_FS_STRIPS, stops);
      const ev = E.evaluateRomeGrid(grid, h, h.bonusPayMult, stake, sticky);
      const orbPrizes = {};
      for (const pt of ev.denariusCoords) orbPrizes[`${pt.col},${pt.row}`] = E.drawEraOrbPrize('rome', hasMastery());

      const preSticky = {};
      for (const [k, v] of Object.entries(sticky)) preSticky[k] = { ...v };
      const clashKeys = new Set(upgradedKeys);
      for (const [k, m] of Object.entries(ev.duelMults)) {
        if (!sticky[k]) {
          clashKeys.add(k);
          if (Object.keys(sticky).length < 6) {
            const [cc, rr] = k.split(',').map(Number);
            sticky[k] = { sym: grid[cc][rr], mult: m };
          }
        }
      }

      runtime.slamBoost = 1;
      await animateReelsToTarget(LIVE_FS_STRIPS, stops, grid, orbPrizes, h.wildMult, stake, { stickyMap: preSticky });
      if (clashKeys.size > 0) {
        await animateRomeDuelReveal(ev.duelMults, grid, orbPrizes, h.wildMult, stake, {
          stickyMap: sticky, winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0, clashKeys,
          upgradedSet: new Set(upgradedKeys),
          popupLabel: upgradedKeys.length ? `SHIELD-BASH DUEL UPGRADE!` : null,
        });
      } else {
        renderStaticGrid(grid, orbPrizes, h.wildMult, stake, { winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0, duelMults: ev.duelMults, stickyMap: sticky });
      }
      if (ev.totalWin > 0) {
        bonusTotal += ev.totalWin;
        awardCredits(ev.totalWin, { popup: true, popupCls: getPrestigeWinPct(ev.totalWin) >= 5 ? 'big' : '' });
        dom.winTickerMsg.textContent = formatWaysCallout(ev.wins, 1, `STICKY ${Object.keys(sticky).length} GLADIATORS`);
        await animateWinCountUp(ev.totalWin, 420);
        sfx.win(getPrestigeWinPct(ev.totalWin) >= 5 ? 1 : 0, spinsPlayed);
      }
      if (ev.arenaCoords.length >= 3) {
        spinsLeft += 4; totalSpins += 4;
        showToast('ARENA RETRIGGER!', '+4 Colosseum Battle Spins!');
      }
      if (hasP1() && ev.denariusCoords.length >= 6) {
        bonusTotal += await runCaesarTriumphBonus(ev.denariusCoords, stake);
      }
      dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;
      updateHud();
      await sleep(Math.round(320 / (getMotorMult() * getBonusSpeed())));
    }

    state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    runtime.activeFeatureMask = 0;
    updateVesselsUI();

    const hit = recordPrestigeTierWin(bonusTotal, { skipHistory: true });
    recordBigHit('bonus', 'Colosseum Battle FS', bonusTotal);
    sfx.win(2, runtime.hotStreak); spawnCoinShower(44);
    await showCabinetOverlay({
      kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : `${spinsPlayed} ARENA SPINS COMPLETE`,
      title: 'GLADIATOR VICTORY!',
      amount: `+${fmtNum(bonusTotal)} Dn`, sub: `${Object.keys(sticky).length} Sticky Gladiator Wilds dominated the Colosseum!`,
      btnText: 'RETURN TO FORUM', autoMs: 2500, tierCls: hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Colosseum Battle FS completed (+${fmtNum(bonusTotal)} Dn)!`);
    resetBaseModeHeader();
    return bonusTotal;
  }

  async function runChariotRaceBonus(stake) {
    const h = eraHelpers();
    const jp = E.ROME_JACKPOTS;
    const ps = (h.payShare || 1) * (h.p3Scale || 1);

    await playChariotRaceTrigger();

    if (state.fastBonusOn) {
      const res = E.simChariotRaceFast(h, stake, state.progMults);
      state.progMults[res.winnerTier] = 0;
      state.runFeats.races = (state.runFeats.races || 0) + 1;
      advanceBounty('chariotRace', 1);
      awardCredits(res.total, { popup: true, popupText: `${res.ringMult}× ${res.winnerTier} CHARIOT +${fmtNum(res.total)}!`, popupCls: 'big' });
      recordBigHit('bonus', `Chariot Race (${res.ringMult}× ${res.winnerTier})`, res.total);
      animateWinCountUp(res.total, 600);
      sfx.win(2, 4);
      checkAutoSmartStop('onBonus', `Chariot Race completed (+${fmtNum(res.total)} Dn)!`);
      updateHud();
      return res.total;
    }

    const racers = [
      { tier: 'MINI',  name: 'Emerald',  color: '#52e3a4', y: 20, w: 26 },
      { tier: 'MINOR', name: 'Sapphire', color: '#78c0ff', y: 46, w: 30 },
      { tier: 'MAJOR', name: 'Aureus',   color: '#ffd65c', y: 72, w: 30 },
      { tier: 'GRAND', name: 'Caesar',   color: '#ff6e70', y: 98, w: 14 },
    ];
    const pos = [0, 0, 0, 0];
    const ringMult = E.rollBonusRingMult();

    await showBonusCurtain('CIRCUS MAXIMUS · PRESTIGE III', 'CHARIOT JACKPOT RACE', 'rome');
    ensureMobilePlayForBonus('interactive', 'CHARIOT RACE READY');
    runtime.overlayAllowBackdrop = false;
    dom.overlayCard.className = 'overlay-card tier-mega';
    dom.ovKicker.textContent = 'CIRCUS MAXIMUS · PRESTIGE III';
    dom.ovTitle.textContent = 'CHARIOT JACKPOT RACE';
    dom.ovAmount.style.display = 'none';
    dom.ovSub.textContent = 'Call tactical maneuvers across 3 Sprints to boost Lap Payouts & push for Caesar’s GRAND Chariot!';
    dom.ovBtn.style.display = 'none';
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

    const chariotSvg = (color) => `<g class="racer-body"><rect x="-12" y="-6" width="16" height="9" rx="2" fill="${color}" stroke="#fff3c4" stroke-width="1.2"/><circle cx="-6" cy="4" r="4" fill="#3a2310" stroke="#ffd866" stroke-width="1.4"/><polygon points="4,-5 16,-2 16,3 4,2" fill="#e8c89e"/><circle cx="15" cy="-3" r="2.2" fill="#fff"/></g>`;

    dom.ovCustomArea.innerHTML = `
      <div class="stage-svg-box stage-rome">
        <svg viewBox="0 0 360 118" class="stage-scene-svg">
          <rect x="0" y="0" width="360" height="118" fill="#2a190d"/>
          <line x1="16" y1="33" x2="338" y2="33" stroke="rgba(255,216,130,0.22)" stroke-dasharray="6 4"/>
          <line x1="16" y1="59" x2="338" y2="59" stroke="rgba(255,216,130,0.22)" stroke-dasharray="6 4"/>
          <line x1="16" y1="85" x2="338" y2="85" stroke="rgba(255,216,130,0.22)" stroke-dasharray="6 4"/>
          <rect x="328" y="6" width="8" height="106" fill="#fff" opacity="0.85"/>
          <rect x="328" y="6" width="8" height="106" fill="none" stroke="#ffd866" stroke-width="1.5"/>
          ${racers.map((r, i) => `
            <text x="8" y="${r.y + 4}" fill="${r.color}" font-size="8.5" font-weight="800" font-family="monospace">${r.tier}</text>
            <g id="chDust${i}" opacity="0"><circle cx="46" cy="${r.y + 2}" r="4" fill="#d9b482"/><circle cx="38" cy="${r.y - 1}" r="3" fill="#c79b64"/></g>
            <g id="chRacer${i}" class="svg-racer-node" transform="translate(56, ${r.y})">${chariotSvg(r.color)}</g>`).join('')}
        </svg>
      </div>
      <div id="chariotRingBanner" class="ring-mult-pill">CIRCUS RING: ${ringMult}× CHAMPION MULTIPLIER LOCKED!</div>
      <div id="chTacticRow" class="tactic-choice-row">
        <button class="tactic-btn" data-t="safe" type="button"><strong>STEADY PACE</strong><span>+1.0× Lap · Balanced</span></button>
        <button class="tactic-btn" data-t="turbo" type="button"><strong>WHIP OVERDRIVE</strong><span>+1.45× Lap · Major Push</span></button>
        <button class="tactic-btn" data-t="risk" type="button"><strong>INSIDE CUT</strong><span>+1.85× Lap · Grand Surge</span></button>
      </div>
      <div id="chAutoHint" class="auto-pick-hint"></div>`;

    const chRingEl = $('chariotRingBanner');
    if (chRingEl) chRingEl.classList.add('locked');
    const tacticBtns = Array.from(dom.ovCustomArea.querySelectorAll('.tactic-btn'));
    const hintEl = $('chAutoHint');

    let winner = 0, laps = 0, tacticMultSum = 0;
    for (let leg = 0; leg < 3; leg++) {
      dom.ovSub.textContent = `SPRINT ${leg + 1} OF 3 — Pick your Circus Maximus maneuver!`;
      tacticBtns.forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
      const choice = await waitForInteractiveChoice(
        tacticBtns.map((el) => ({ el, value: el.dataset.t })),
        { defaultIndex: 1, hintEl, countdownMs: 1100 }
      );
      tacticBtns.forEach((b) => { b.disabled = true; if (b.dataset.t === choice) b.classList.add('picked'); });
      const legBoost = choice === 'risk' ? 1.85 : choice === 'turbo' ? 1.45 : 1.0;
      tacticMultSum += legBoost;
      const wMod = choice === 'risk' ? [18, 24, 34, 24] : choice === 'turbo' ? [20, 28, 34, 18] : [26, 30, 30, 14];
      const stepsThisLeg = leg === 2 ? 22 : 4;
      for (let stp = 0; stp < stepsThisLeg; stp++) {
        await sleep(scaleBonusMs(220, 80));
        laps++;
        const roll = csprngInt(100);
        let acc = 0, pick = 0;
        for (let i = 0; i < 4; i++) { acc += wMod[i]; if (roll < acc) { pick = i; break; } }
        pos[pick]++;
        sfx.reelStop(pick, pos[pick] >= 5);
        const x = 56 + (Math.min(6, pos[pick]) / 6) * 260;
        const rNode = $(`chRacer${pick}`), dNode = $(`chDust${pick}`);
        if (rNode) rNode.setAttribute('transform', `translate(${x.toFixed(1)}, ${racers[pick].y})`);
        if (dNode) { dNode.setAttribute('transform', `translate(${(x - 62).toFixed(1)}, 0)`); dNode.setAttribute('opacity', '0.75'); setTimeout(() => dNode.setAttribute('opacity', '0'), 260); }
        if (pos[pick] >= 6) { winner = pick; break; }
      }
      if (pos[winner] >= 6) break;
    }

    const winRacer = racers[winner];
    const avgTactic = Math.max(1, tacticMultSum / Math.max(1, Math.min(3, Math.ceil(laps / 4))));
    const jpWin = (jp[winRacer.tier].seed + (state.progMults[winRacer.tier] || 0)) * h.jackpotMult * 1.45 * ringMult * stake;
    const lapBonus = laps * 11.0 * avgTactic * h.bonusPayMult * ps * ringMult * stake;
    const total = jpWin + lapBonus;
    state.progMults[winRacer.tier] = 0;

    sfx.win(2, 5); triggerCabinetShake();
    dom.ovSub.textContent = `PHOTO FINISH! ${winRacer.name.toUpperCase()} (${winRacer.tier}) TAKES THE LAURELS!`;
    await sleep(scaleBonusMs(850, 260));

    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';

    state.runFeats.races = (state.runFeats.races || 0) + 1;
    advanceBounty('chariotRace', 1);
    awardCredits(total, { popup: true, popupText: `${ringMult}× ${winRacer.tier} +${fmtNum(total)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Chariot Race (${ringMult}× ${winRacer.tier})`, total);
    animateWinCountUp(total, 650);
    await showBonusTallyCard({
      kicker: `CIRCUS MAXIMUS · ${ringMult}× CHAMPION RING`,
      title: `${winRacer.name.toUpperCase()} (${winRacer.tier}) WINS!`,
      amountVal: total, currency: 'Dn',
      sub: `Progressive ${winRacer.tier} Jackpot + ${laps} Tactical Sprint Laps credited!`,
      tierCls: winRacer.tier === 'GRAND' || winRacer.tier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Chariot Race completed (+${fmtNum(total)} Dn)!`);
    updateHud();
    return total;
  }

  /* =========================================================================
     9D. NORSE MYTHOLOGY BONUSES: VALHALLA HOARD, RAGNAROK FS, NINE REALMS WHEEL
     ========================================================================= */
  async function runValhallaHoardBonus(initCoords, stake) {
    const h = eraHelpers();
    const jp = E.NORSE_JACKPOTS;
    const totalCells = 30;

    await playValhallaBifrostTrigger();

    if (state.fastBonusOn) {
      const res = E.simValhallaHoardFast(initCoords.length, h, stake, state.progMults);
      for (const tier of res.hitTiers) state.progMults[tier] = 0;
      state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
      if (res.hitGrand) state.stats.grands++;
      advanceBounty('vaults', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', res.hitGrand ? 'Valhalla 30/30 GRAND' : 'Valhalla Hoard', res.total);
      awardCredits(res.total, { popup: true, popupText: `VALHALLA +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Valhalla Hoard won +${fmtNum(res.total)} Rn!`);
      checkAutoSmartStop('onBonus', `Valhalla Hoard completed (+${fmtNum(res.total)} Rn)!`);
      updateHud();
      return res.total;
    }

    const locked = {};
    const hitTiers = new Set();
    for (const pt of initCoords) {
      const p = E.drawEraOrbPrize('norse', hasMastery());
      if (p.tier) hitTiers.add(p.tier);
      locked[`${pt.col},${pt.row}`] = { val: getOrbCreditValue(p, stake), tier: p.tier, mod: null };
    }

    const livesState = { maxLives: h.holdStartLives };
    let lives = livesState.maxLives;
    const hitPermille = getEffectiveHoldHitPermille(h);
    const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
    const orbSvg = E.getEraSymbolSVG('norse', 'BIFROST');

    sfx.vesselPop(); triggerCabinetShake();
    await showCabinetOverlay({
      kicker: '6+ BIFROST ORBS LANDED', title: 'VALHALLA HOARD HOLD & SPIN',
      amount: `${Object.keys(locked).length} / 30 LOCKED`,
      sub: `${livesState.maxLives} Respins — Mjolnir Hammer, Loki Mimic, Odin’s Raven, Valkyrie Shield & Odin’s Rune Stone! Fill 30/30 for GRAND!`,
      btnText: 'RAID VALHALLA', autoMs: 2200, tierCls: 'tier-mega',
    });

    dom.modeBadge.textContent = 'VALHALLA HOARD';
    dom.modeInfo.textContent = `Respins: ${lives}/${livesState.maxLives} · Norse Special Orbs active!`;
    dom.modeRight.textContent = `${Object.keys(locked).length} / 30 ORBS`;
    dom.vaultOverlay.classList.add('active');

    const renderBoard = (justLocked = null, boostedSet = null) => {
      let html = '';
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 6; c++) {
          const k = `${c},${r}`, item = locked[k];
          if (item) {
            const spCls = item.specialId ? ' era-special-orb' : '';
            const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const jl = justLocked && justLocked.has(k) ? ' just-locked' : '';
            const bf = boostedSet && boostedSet.has(k) ? ' mod-boost-flash' : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('norse', item.specialId) : orbSvg;
            const lbl = item.tier || fmtNum(item.val, 0);
            html += `<div class="vault-cell locked${spCls}${jl}${bf}" data-vcell="${k}"${accent}>${art}<span class="orb-label-badge${tc}">${lbl}</span></div>`;
          } else {
            html += `<div class="vault-cell" data-vcell="${k}"><div class="vault-blank-glyph"></div></div>`;
          }
        }
      }
      dom.vaultOverlay.innerHTML = html;
    };

    renderBoard();
    await sleep(320);
    const cellH = getCellHeight();

    while (lives > 0 && Object.keys(locked).length < totalCells) {
      const cntNow = Object.keys(locked).length;
      const isSusp = lives === 1 || cntNow >= 26;
      dom.modeInfo.textContent = isSusp
        ? `FINAL TENSION! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to VALHALLA GRAND!`
        : `Respins: ${lives}/${livesState.maxLives} · Bifrost & Norse Specials spinning...`;

      const cellTasks = [];
      const newlyLocked = new Set();
      const boostedSet = new Set();
      const specialEvents = [];
      let specialMsg = null;

      for (let c = 0; c < 6; c++) {
        for (let r = 0; r < 5; r++) {
          const k = `${c},${r}`;
          if (locked[k]) continue;
          const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
          if (!cellEl) continue;

          const didHit = csprngInt(1000) < hitPermille;
          let item = null;
          if (didHit) {
            if (csprngInt(1000) < specialPermille) {
              const sp = E.drawEraHoldSpecial('norse', livesState.maxLives < 5);
              const res = E.resolveEraHoldSpecial('norse', sp, c, r, 6, 5, locked, stake, h, livesState, jp, state.progMults);
              item = res.item;
              if (item.tier) hitTiers.add(item.tier);
              for (const tk of res.targets) boostedSet.add(tk);
              specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
              specialMsg = res.hudMsg;
            } else {
              const p = E.drawEraOrbPrize('norse', hasMastery());
              if (p.tier) hitTiers.add(p.tier);
              item = { val: getOrbCreditValue(p, stake), tier: p.tier, mod: null };
            }
            locked[k] = item;
            newlyLocked.add(k);
          }

          const fillerCnt = (isSusp ? 8 : 5) + c * 2;
          let trackHtml = '';
          if (didHit) {
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('norse', item.specialId) : orbSvg;
            trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
          } else {
            trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
          }
          for (let f = 0; f < fillerCnt; f++) {
            trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? orbSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
          }
          cellEl.classList.toggle('vault-suspense', isSusp);
          cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
          const trackEl = cellEl.firstElementChild;
          const startY = -fillerCnt * cellH;
          trackEl.style.transform = `translateY(${Math.round(startY)}px)`;
          const durMs = ((isSusp ? 720 : 440) + c * 80 + r * 24) / (getMotorMult() * getBonusSpeed());
          cellTasks.push({ cellEl, trackEl, startY, durMs, progress: 0, stopped: false, didHit, col: c });
        }
      }

      await animateVaultTasks(cellTasks, isSusp);

      if (newlyLocked.size > 0) {
        lives = livesState.maxLives;
        sfx.win(specialMsg ? 1 : 0, newlyLocked.size + 1);
        triggerCabinetShake();
        if (specialMsg) dom.modeInfo.textContent = specialMsg;
      } else {
        lives--;
        if (isSusp) sfx.nearMissSigh();
        else sfx.reelStop(2, false);
      }
      renderBoard(newlyLocked, boostedSet);
      await animateHoldPostFx({ eraKey: 'norse', locked, newlyLocked, boostedSet, cols: 6, rows: 5, hitTiers, specialEvents });
      dom.modeRight.textContent = `${Object.keys(locked).length} / 30 ORBS`;
      await sleep(Math.round(330 / (getMotorMult() * getBonusSpeed())));
    }

    let total = Object.values(locked).reduce((a, x) => a + x.val, 0);
    const lockedCnt = Object.keys(locked).length;
    const hitGrand = lockedCnt >= totalCells;
    if (hitGrand) {
      total = total * 1.5 + (jp.GRAND.seed + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale(eraId()) * stake;
      hitTiers.add('GRAND');
      showToast('30/30 VALHALLA GRAND JACKPOT!', `1.5× Full Board + GRAND! Won +${fmtNum(total)} Rn!`);
    } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
      total *= 1.35;
    }
    for (const tier of hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    if (hitGrand) state.stats.grands++;
    advanceBounty('vaults', 1);

    const hit = recordPrestigeTierWin(total, { skipHistory: true });
    recordBigHit('bonus', hitGrand ? 'Valhalla 30/30 GRAND' : 'Valhalla Hoard', total);
    awardCredits(total, { popup: true, popupText: `VALHALLA +${fmtNum(total)}!`, popupCls: 'big' });
    animateWinCountUp(total, 700);
    sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : 38);

    await showBonusTallyCard({
      kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'VALHALLA HOARD COMPLETE',
      title: `${Object.keys(locked).length} BIFROST ORBS CLAIMED`,
      amountVal: total, currency: 'Rn', sub: 'Runic Gold added to your Longhall treasury!',
      btnText: 'COLLECT', autoMs: 2500, tierCls: hitGrand || hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
    });
    dom.vaultOverlay.classList.remove('active');
    checkAutoSmartStop('onBonus', `Valhalla Hoard completed (+${fmtNum(total)} Rn)!`);
    updateHud();
    return total;
  }

  async function runRagnarokFreeSpins(stake, bonusSpins = 0, title = 'RAGNAROK RUNE FREE SPINS') {
    const h = eraHelpers();
    await playRagnarokAuroraTrigger();
    if (state.fastBonusOn) {
      const res = E.simRagnarokFsFast(LIVE_FS_STRIPS, h, stake, state.progMults, bonusSpins);
      state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
      advanceBounty('freeSpins', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', 'Ragnarok Free Spins', res.total);
      awardCredits(res.total, { popup: true, popupText: `RAGNAROK +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 600);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak); spawnCoinShower(38);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Ragnarok Free Spins won +${fmtNum(res.total)} Rn!`);
      checkAutoSmartStop('onBonus', `Ragnarok Free Spins completed (+${fmtNum(res.total)} Rn)!`);
      updateHud();
      return res.total;
    }

    let spinsLeft = h.baseFsSpins + bonusSpins;
    let totalSpins = spinsLeft;
    let spinsPlayed = 0, bonusTotal = 0;
    let runeSpots = E.createEmptyRuneSpots();
    if (h.hasP4) {
      const initR = h.volatility === 'extreme' ? 6 : 4;
      runeSpots[2][1] = initR; runeSpots[3][1] = initR;
      runeSpots[2][3] = initR; runeSpots[3][3] = initR;
    } else if (h.volatility === 'extreme') {
      runeSpots[2][1] = 2; runeSpots[3][1] = 2;
      runeSpots[2][3] = 2; runeSpots[3][3] = 2;
    }
    runtime.activeRuneSpots = runeSpots;
    runtime.activeFeatureMask = BIT_B;
    updateVesselsUI();

    sfx.vesselPop(); triggerCabinetShake();
    await showCabinetOverlay({
      kicker: 'THE HORN OF HEIMDALL SOUNDS!', title,
      amount: `${spinsLeft} FREE SPINS`,
      sub: h.hasP4
        ? `ASGARD P4 BOOST: 4 center Rune Spots start pre-charged at ${h.volatility === 'extreme' ? 6 : 4}× + 1.45× payouts & ${h.maxRuneSpot || 64}× cap!`
        : (h.volatility === 'extreme'
          ? `RAGNAROK HUNT BOOST: 4 center Rune Spots start pre-charged at 2× and climb to ${h.maxRuneSpot || 32}× without resetting!`
          : `Glowing Rune Multiplier Spots (2× → 4× → 8× → ${h.maxRuneSpot || 32}×) NEVER RESET between spins!`),
      btnText: 'UNLEASH RAGNAROK', autoMs: 2200, tierCls: 'tier-mega',
    });

    while (spinsLeft > 0 && spinsPlayed < 120) {
      spinsLeft--; spinsPlayed++;
      let peakSpot = 0, activeSpots = 0;
      for (let c = 0; c < 6; c++) for (let r = 0; r < 5; r++) {
        if (runeSpots[c][r] >= 2) activeSpots++;
        if (runeSpots[c][r] > peakSpot) peakSpot = runeSpots[c][r];
      }
      dom.modeBadge.textContent = 'RAGNAROK FS';
      dom.modeInfo.textContent = `Spin ${spinsPlayed} of ${totalSpins} · Rune Spots: ${activeSpots}/30 (Peak ${Math.max(1, peakSpot)}×)`;
      dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;
      if (peakSpot >= 2) showCascadeMultPill(peakSpot, 'RAGNAROK');

      const stops = sampleStops(LIVE_FS_STRIPS);
      const initGrid = buildGrid(LIVE_FS_STRIPS, stops);
      let liveOrbs = {};
      for (let c = 0; c < 6; c++) for (let r = 0; r < 5; r++) if (initGrid[c][r] === 'BIFROST') liveOrbs[`${c},${r}`] = E.drawEraOrbPrize('norse', hasMastery());

      runtime.slamBoost = 1;
      await animateReelsToTarget(LIVE_FS_STRIPS, stops, initGrid, liveOrbs, h.wildMult, stake, { runeSpots });

      const res = E.resolveNorseClusters(LIVE_FS_STRIPS, stops, h, runeSpots, stake * h.bonusPayMult * (h.hasP4 ? 1.45 : 1.0), true, 1);
      runeSpots = res.endRuneSpots;
      runtime.activeRuneSpots = runeSpots;

      for (let si = 0; si < res.steps.length; si++) {
        liveOrbs = await animateNorseClusterStep(res.steps[si], liveOrbs, h.wildMult, stake, 1, si, { label: 'RAGNAROK' });
      }
      renderStaticGrid(res.finalGrid, liveOrbs, h.wildMult, stake, { runeSpots });
      runtime.currentGrid = res.finalGrid.map((col) => [...col]);

      if (res.totalWin > 0) {
        bonusTotal += res.totalWin;
        awardCredits(res.totalWin, { popup: true, popupCls: getPrestigeWinPct(res.totalWin) >= 5 ? 'big' : '' });
        await animateWinCountUp(res.totalWin, 420);
        sfx.win(res.cascadeCount >= 3 ? 1 : 0, res.cascadeCount);
      }
      if (res.fsCoords.length >= 3) {
        spinsLeft += 4; totalSpins += 4;
        showToast('RAGNAROK RETRIGGER!', '+4 Ragnarok Free Spins added!');
      }
      if (hasP1() && res.orbCoords.length >= 6) {
        bonusTotal += await runValhallaHoardBonus(res.orbCoords, stake);
      }
      dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;
      updateHud();
      await sleep(Math.round(310 / (getMotorMult() * getBonusSpeed())));
    }
    hideCascadeMultPill();

    state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    runtime.activeRuneSpots = null;
    runtime.activeFeatureMask = 0;
    updateVesselsUI();

    const hit = recordPrestigeTierWin(bonusTotal, { skipHistory: true });
    recordBigHit('bonus', 'Ragnarok Free Spins', bonusTotal);
    sfx.win(2, runtime.hotStreak); spawnCoinShower(46);
    await showCabinetOverlay({
      kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : `${spinsPlayed} RAGNAROK SPINS COMPLETE`,
      title: 'VALHALLA TRIUMPH!',
      amount: `+${fmtNum(bonusTotal)} Rn`, sub: 'Persistent Rune Multiplier Gold added to your Longhall!',
      btnText: 'RETURN TO ASGARD', autoMs: 2500, tierCls: hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Ragnarok Free Spins completed (+${fmtNum(bonusTotal)} Rn)!`);
    resetBaseModeHeader();
    return bonusTotal;
  }

  async function runNineRealmsWheelBonus(stake) {
    const h = eraHelpers();
    const jp = E.NORSE_JACKPOTS;
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    const jpScale = h.jackpotMult * (h.p3Scale || 1) * 0.55;
    await playNineRealmsYggdrasilTrigger();
    const segments = [
      { label: '55× RUNIC GOLD',    shortTop: '55×',   shortSub: 'RUNES',    angle: 30,  kind: 'cash', mult: 55 },
      { label: 'MINI JACKPOT',      shortTop: 'MINI',  shortSub: 'JACKPOT',  angle: 90,  kind: 'jp',   tier: 'MINI' },
      { label: '110× RUNIC GOLD',   shortTop: '110×',  shortSub: 'RUNES',    angle: 150, kind: 'cash', mult: 110 },
      { label: 'MINOR JACKPOT',     shortTop: 'MINOR', shortSub: 'JACKPOT',  angle: 210, kind: 'jp',   tier: 'MINOR' },
      { label: 'SUPER RAGNAROK FS', shortTop: 'SUPER', shortSub: 'RAGNAROK', angle: 270, kind: 'fs' },
      { label: 'MAJOR JACKPOT',     shortTop: 'MAJOR', shortSub: 'JACKPOT',  angle: 330, kind: 'jp',   tier: 'MAJOR' },
    ];
    const weights = [15, 17, 16, 18, 19, 15];
    const roll = csprngInt(100);
    let acc = 0, pickIdx = 0;
    for (let i = 0; i < weights.length; i++) { acc += weights[i]; if (roll < acc) { pickIdx = i; break; } }
    const chosen = segments[pickIdx];
    const ringMult = E.rollBonusRingMult();

    if (state.fastBonusOn) {
      let won = 0;
      if (chosen.kind === 'cash') won = chosen.mult * h.bonusPayMult * ps * ringMult * stake;
      else if (chosen.kind === 'jp') { won = (jp[chosen.tier].seed + (state.progMults[chosen.tier] || 0)) * jpScale * ringMult * stake; state.progMults[chosen.tier] = 0; }
      else won = await runRagnarokFreeSpins(stake, ringMult, `YGGDRASIL SUPER RAGNAROK (+${ringMult} FS)`);
      if (chosen.kind !== 'fs') {
        awardCredits(won, { popup: true, popupText: `YGGDRASIL ${ringMult}× +${fmtNum(won)}!`, popupCls: 'big' });
        recordBigHit('bonus', `Nine Realms (${ringMult}× ${chosen.label})`, won);
        checkAutoSmartStop('onBonus', `Nine Realms Wheel completed (+${fmtNum(won)} Rn)!`);
      }
      state.runFeats.wheels = (state.runFeats.wheels || 0) + 1;
      advanceBounty('wheelBonus', 1);
      updateHud();
      return won;
    }

    await runDualConcentricWheelUI({
      eraKey: 'norse',
      kicker: 'YGGDRASIL WORLD TREE · PRESTIGE III',
      title: 'DUAL NINE REALMS WHEEL',
      sub: 'Outer Nine Realms Wheel × Counter-Rotating Inner 2×–5× Bifrost Ring!',
      btnLabel: 'SPIN NINE REALMS WHEEL',
      segments, chosen, ringMult,
      revealLine: chosen.kind === 'fs'
        ? `THE WORLD TREE GRANTS: SUPER RAGNAROK (+${ringMult} EXTRA FS)!`
        : `THE WORLD TREE GRANTS: ${ringMult}× ${chosen.label}!`,
    });

    state.runFeats.wheels = (state.runFeats.wheels || 0) + 1;
    advanceBounty('wheelBonus', 1);

    if (chosen.kind === 'fs') {
      return await runRagnarokFreeSpins(stake, ringMult, `YGGDRASIL SUPER RAGNAROK (+${ringMult} FS)`);
    }
    let won = 0;
    if (chosen.kind === 'cash') won = chosen.mult * h.bonusPayMult * ps * ringMult * stake;
    else { won = (jp[chosen.tier].seed + (state.progMults[chosen.tier] || 0)) * jpScale * ringMult * stake; state.progMults[chosen.tier] = 0; }
    awardCredits(won, { popup: true, popupText: `${ringMult}× ${chosen.label} +${fmtNum(won)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Nine Realms: ${ringMult}× ${chosen.label}`, won);
    animateWinCountUp(won, 620);
    await showBonusTallyCard({
      kicker: `YGGDRASIL WORLD TREE · ${ringMult}× BIFROST RING`,
      title: chosen.label,
      amountVal: won, currency: 'Rn',
      sub: 'Concentric Nine Realms Wheel prize added to your Longhall treasury!',
      tierCls: chosen.tier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Nine Realms Wheel completed (+${fmtNum(won)} Rn)!`);
    updateHud();
    return won;
  }

  /* =========================================================================
     9E. MEDIEVAL ENGLAND BONUSES: DRAGON HOARD, CAMELOT SIEGE, JOUST, LAIR
     ========================================================================= */
  async function runDragonHoardBonus(initCoords, stake) {
    const h = eraHelpers();
    const jp = E.CAMELOT_JACKPOTS;
    const totalCells = 20;

    await playDragonHoardTrigger();

    if (state.fastBonusOn) {
      const res = E.simDragonHoardFast(initCoords.length, h, stake, state.progMults);
      for (const tier of res.hitTiers) state.progMults[tier] = 0;
      state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
      if (res.hitGrand) state.stats.grands++;
      advanceBounty('vaults', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', res.hitGrand ? 'Dragon Hoard 20/20 GRAND' : 'Dragon’s Hoard', res.total);
      awardCredits(res.total, { popup: true, popupText: `DRAGON HOARD +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Dragon’s Hoard won +${fmtNum(res.total)} Sv!`);
      checkAutoSmartStop('onBonus', `Dragon’s Hoard completed (+${fmtNum(res.total)} Sv)!`);
      updateHud();
      return res.total;
    }

    const locked = {};
    const hitTiers = new Set();
    for (const pt of initCoords) {
      const p = E.drawEraOrbPrize('camelot', hasMastery());
      if (p.tier) hitTiers.add(p.tier);
      locked[`${pt.col},${pt.row}`] = { val: getOrbCreditValue(p, stake), tier: p.tier, isDragon: false, mod: null };
    }

    const livesState = { maxLives: h.holdStartLives };
    let lives = livesState.maxLives;
    const hitPermille = getEffectiveHoldHitPermille(h);
    const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
    const sovSvg = E.getEraSymbolSVG('camelot', 'SOVEREIGN');

    sfx.vesselPop(); triggerCabinetShake();
    await showCabinetOverlay({
      kicker: '6+ GOLD SOVEREIGNS LANDED', title: 'DRAGON’S HOARD HOLD & SPIN',
      amount: `${Object.keys(locked).length} / 20 LOCKED`,
      sub: `${livesState.maxLives} Respins — Fire Dragon, Excalibur Cleave, Merlin Chalice, Knight’s Oath & Holy Grail! Fill 20/20 for GRAND!`,
      btnText: 'CLAIM HOARD', autoMs: 2200, tierCls: 'tier-mega',
    });

    dom.modeBadge.textContent = 'DRAGON HOARD';
    dom.modeInfo.textContent = `Respins: ${lives}/${livesState.maxLives} · Camelot Special Orbs active!`;
    dom.modeRight.textContent = `${Object.keys(locked).length} / 20 COINS`;
    dom.vaultOverlay.classList.add('active');

    const renderBoard = (justLocked = null, boostedSet = null) => {
      let html = '';
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 5; c++) {
          const k = `${c},${r}`, item = locked[k];
          if (item) {
            const spCls = item.specialId ? ' era-special-orb' : '';
            const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const jl = justLocked && justLocked.has(k) ? ' just-locked' : '';
            const bf = boostedSet && boostedSet.has(k) ? ' mod-boost-flash' : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('camelot', item.specialId) : sovSvg;
            const lbl = item.tier || fmtNum(item.val, 0);
            html += `<div class="vault-cell locked${spCls}${jl}${bf}" data-vcell="${k}"${accent}>${art}<span class="orb-label-badge${tc}">${lbl}</span></div>`;
          } else {
            html += `<div class="vault-cell" data-vcell="${k}"><div class="vault-blank-glyph"></div></div>`;
          }
        }
      }
      dom.vaultOverlay.innerHTML = html;
    };

    renderBoard();
    await sleep(320);
    const cellH = getCellHeight();

    while (lives > 0 && Object.keys(locked).length < totalCells) {
      const cntNow = Object.keys(locked).length;
      const isSusp = lives === 1 || cntNow >= 18;
      dom.modeInfo.textContent = isSusp
        ? `FINAL TENSION! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to CAMELOT GRAND!`
        : `Respins: ${lives}/${livesState.maxLives} · Gold Sovereigns & Camelot Specials...`;

      const cellTasks = [];
      const newlyLocked = new Set();
      const boostedSet = new Set();
      const specialEvents = [];
      let specialMsg = null;

      for (let c = 0; c < 5; c++) {
        for (let r = 0; r < 4; r++) {
          const k = `${c},${r}`;
          if (locked[k]) continue;
          const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
          if (!cellEl) continue;

          const didHit = csprngInt(1000) < hitPermille;
          let item = null;
          if (didHit) {
            if (csprngInt(1000) < specialPermille) {
              const sp = E.drawEraHoldSpecial('camelot', livesState.maxLives < 5);
              const res = E.resolveEraHoldSpecial('camelot', sp, c, r, 5, 4, locked, stake, h, livesState, jp, state.progMults);
              item = res.item;
              if (item.tier) hitTiers.add(item.tier);
              for (const tk of res.targets) boostedSet.add(tk);
              specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
              specialMsg = res.hudMsg;
            } else {
              const p = E.drawEraOrbPrize('camelot', hasMastery());
              if (p.tier) hitTiers.add(p.tier);
              item = { val: getOrbCreditValue(p, stake), tier: p.tier, isDragon: false, mod: null };
            }
            locked[k] = item;
            newlyLocked.add(k);
          }

          const fillerCnt = (isSusp ? 9 : 5) + c * 2;
          let trackHtml = '';
          if (didHit) {
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('camelot', item.specialId) : sovSvg;
            trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
          } else {
            trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
          }
          for (let f = 0; f < fillerCnt; f++) {
            trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? sovSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
          }
          cellEl.classList.toggle('vault-suspense', isSusp);
          cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
          const trackEl = cellEl.firstElementChild;
          const startY = -fillerCnt * cellH;
          trackEl.style.transform = `translateY(${Math.round(startY)}px)`;
          const durMs = ((isSusp ? 740 : 450) + c * 95 + r * 30) / (getMotorMult() * getBonusSpeed());
          cellTasks.push({ cellEl, trackEl, startY, durMs, progress: 0, stopped: false, didHit, col: c });
        }
      }

      await animateVaultTasks(cellTasks, isSusp);

      if (newlyLocked.size > 0) {
        lives = livesState.maxLives;
        sfx.win(specialMsg ? 1 : 0, newlyLocked.size + 1);
        triggerCabinetShake();
        if (specialMsg) dom.modeInfo.textContent = specialMsg;
      } else {
        lives--;
        if (isSusp) sfx.nearMissSigh();
        else sfx.reelStop(2, false);
      }

      renderBoard(newlyLocked, boostedSet);
      await animateHoldPostFx({ eraKey: 'camelot', locked, newlyLocked, boostedSet, cols: 5, rows: 4, hitTiers, specialEvents });
      dom.modeRight.textContent = `${Object.keys(locked).length} / 20 COINS`;
      await sleep(Math.round(350 / (getMotorMult() * getBonusSpeed())));
    }

    let total = Object.values(locked).reduce((a, x) => a + x.val, 0);
    const lockedCnt = Object.keys(locked).length;
    const hitGrand = lockedCnt >= totalCells;
    if (hitGrand) {
      total = total * 1.5 + (jp.GRAND.seed + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale(eraId()) * stake;
      hitTiers.add('GRAND');
      showToast('20/20 CAMELOT GRAND JACKPOT!', `1.5× Full Board + GRAND! Won +${fmtNum(total)} Sv!`);
    } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
      total *= 1.35;
    }
    for (const tier of hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    if (hitGrand) state.stats.grands++;
    advanceBounty('vaults', 1);

    const hit = recordPrestigeTierWin(total, { skipHistory: true });
    recordBigHit('bonus', hitGrand ? 'Dragon Hoard 20/20 GRAND' : 'Dragon’s Hoard', total);
    awardCredits(total, { popup: true, popupText: `DRAGON HOARD +${fmtNum(total)}!`, popupCls: 'big' });
    animateWinCountUp(total, 700);
    sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : 38);

    await showBonusTallyCard({
      kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'DRAGON’S HOARD COMPLETE',
      title: `${lockedCnt} GOLD SOVEREIGNS CLAIMED`,
      amountVal: total, currency: 'Sv', sub: 'Royal Gold Sovereigns added to your Camelot treasury!',
      btnText: 'COLLECT', autoMs: 2500, tierCls: hitGrand || hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
    });
    dom.vaultOverlay.classList.remove('active');
    checkAutoSmartStop('onBonus', `Dragon’s Hoard completed (+${fmtNum(total)} Sv)!`);
    updateHud();
    return total;
  }

  async function runCamelotSiegeFreeSpins(stake, bonusSpins = 0, startExpandBonus = 0, title = 'SIEGE OF CAMELOT FREE SPINS') {
    const h = eraHelpers();
    await playCamelotSiegeTrigger();
    if (state.fastBonusOn) {
      const res = E.simCamelotSiegeFsFast(LIVE_FS_STRIPS, h, stake, state.progMults, bonusSpins, startExpandBonus);
      state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
      advanceBounty('freeSpins', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', 'Siege of Camelot FS', res.total);
      awardCredits(res.total, { popup: true, popupText: `CAMELOT FS +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 600);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak); spawnCoinShower(38);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Siege of Camelot won +${fmtNum(res.total)} Sv!`);
      checkAutoSmartStop('onBonus', `Siege of Camelot FS completed (+${fmtNum(res.total)} Sv)!`);
      updateHud();
      return res.total;
    }

    let spinsLeft = h.baseFsSpins + bonusSpins;
    let totalSpins = spinsLeft;
    let spinsPlayed = 0, bonusTotal = 0;
    const stickyFrames = h.volatility === 'extreme' ? new Set(['1,1', '3,2']) : new Set();
    let expandBonus = startExpandBonus;
    runtime.activeFeatureMask = BIT_B;
    updateVesselsUI();

    sfx.vesselPop(); triggerCabinetShake();
    await showCabinetOverlay({
      kicker: 'EXCALIBUR RISES!', title,
      amount: `${spinsLeft} FREE SPINS`,
      sub: h.volatility === 'extreme'
        ? 'DRAGON SIEGE BOOST: Starts with 2 Sticky Golden Mystery Frames pre-locked! Excalibur Wild Reels grow +1× each landing!'
        : 'Mystery Shields lock STICKY Golden Frames that flip together every spin — Excalibur Wild Reels grow +1× each landing!',
      btnText: 'DEFEND CAMELOT', autoMs: 2200, tierCls: 'tier-mega',
    });

    while (spinsLeft > 0 && spinsPlayed < 120) {
      spinsLeft--; spinsPlayed++;
      dom.modeBadge.textContent = 'CAMELOT SIEGE';
      dom.modeInfo.textContent = `Spin ${spinsPlayed} of ${totalSpins} · Sticky Frames: ${stickyFrames.size}/8 · Excalibur +${expandBonus}×`;
      dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;
      if (expandBonus > 0) showCascadeMultPill(2 + expandBonus, 'EXCALIBUR');

      const stops = sampleStops(LIVE_FS_STRIPS);
      const grid = buildGrid(LIVE_FS_STRIPS, stops);
      const ev = E.evaluateCamelotGrid(grid, h, h.bonusPayMult * 4.2, stake, { stickyFrames, fsExpandBonus: expandBonus });
      const orbPrizes = {};
      for (const pt of ev.sovereignCoords) orbPrizes[`${pt.col},${pt.row}`] = E.drawEraOrbPrize('camelot', hasMastery());

      const preFrames = new Set(stickyFrames);
      for (const pt of ev.mysteryCoords) {
        if (stickyFrames.size < 8) stickyFrames.add(`${pt.col},${pt.row}`);
      }
      const expCnt = Object.keys(ev.expandedReels).length;
      if (expCnt > 0) expandBonus = Math.min(5, expandBonus + expCnt);

      runtime.slamBoost = 1;
      await animateReelsToTarget(LIVE_FS_STRIPS, stops, grid, orbPrizes, h.wildMult, stake);
      await animateCamelotReveal(ev, grid, orbPrizes, h.wildMult, stake, { stickyFrames: preFrames });
      if (stickyFrames.size > preFrames.size) {
        renderStaticGrid(ev.resolvedGrid, orbPrizes, h.wildMult, stake, { winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0, mysteryFrameSet: stickyFrames });
      }

      if (ev.totalWin > 0) {
        bonusTotal += ev.totalWin;
        awardCredits(ev.totalWin, { popup: true, popupCls: getPrestigeWinPct(ev.totalWin) >= 5 ? 'big' : '' });
        dom.winTickerMsg.textContent = formatWaysCallout(ev.wins, 1, `SIEGE · ${stickyFrames.size} FRAMES`);
        await animateWinCountUp(ev.totalWin, 420);
        sfx.win(getPrestigeWinPct(ev.totalWin) >= 5 ? 1 : 0, spinsPlayed);
      }
      if (ev.siegeCoords.length >= 3) {
        spinsLeft += 4; totalSpins += 4;
        showToast('CAMELOT RETRIGGER!', '+4 Siege of Camelot Free Spins!');
      }
      if (hasP1() && ev.sovereignCoords.length >= 6) {
        bonusTotal += await runDragonHoardBonus(ev.sovereignCoords, stake);
      }
      dom.modeRight.textContent = `${spinsPlayed} of ${totalSpins} Spins · +${fmtNum(bonusTotal)}`;
      updateHud();
      await sleep(Math.round(310 / (getMotorMult() * getBonusSpeed())));
    }
    hideCascadeMultPill();

    state.stats.vesselPops++; state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    runtime.activeFeatureMask = 0;
    updateVesselsUI();

    const hit = recordPrestigeTierWin(bonusTotal, { skipHistory: true });
    recordBigHit('bonus', 'Siege of Camelot FS', bonusTotal);
    sfx.win(2, runtime.hotStreak); spawnCoinShower(46);
    await showCabinetOverlay({
      kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : `${spinsPlayed} SIEGE SPINS COMPLETE`,
      title: 'VICTORY FOR CAMELOT!',
      amount: `+${fmtNum(bonusTotal)} Sv`, sub: `${stickyFrames.size} Sticky Mystery Shields & +${expandBonus}× Excalibur Power!`,
      btnText: 'RETURN TO COURT', autoMs: 2500, tierCls: hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Siege of Camelot FS completed (+${fmtNum(bonusTotal)} Sv)!`);
    resetBaseModeHeader();
    return bonusTotal;
  }

  async function runJoustTournamentBonus(stake) {
    const h = eraHelpers();
    const jp = E.CAMELOT_JACKPOTS;
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    await playJoustTrigger();

    if (state.fastBonusOn) {
      const res = E.simJoustTournamentFast(LIVE_FS_STRIPS, h, stake, state.progMults);
      if (res.tier !== 'SUPER_FS' && jp[res.tier]) state.progMults[res.tier] = 0;
      state.runFeats.jousts = (state.runFeats.jousts || 0) + 1;
      advanceBounty('joustWins', 1);
      awardCredits(res.total, { popup: true, popupText: `JOUST ${res.ringMult}× +${fmtNum(res.total)}!`, popupCls: 'big' });
      recordBigHit('bonus', `Royal Joust (${res.ringMult}× ${res.tier})`, res.total);
      animateWinCountUp(res.total, 600);
      sfx.win(2, 4);
      checkAutoSmartStop('onBonus', `Royal Joust completed (+${fmtNum(res.total)} Sv)!`);
      updateHud();
      return res.total;
    }

    const ringMult = E.rollBonusRingMult();
    const rounds = [
      { name: 'ROUND I · QUARTERFINAL', opp: 'Black Baron',  mult: 16, winOdds: 70 },
      { name: 'ROUND II · SEMIFINAL',   opp: 'Iron Warden',  mult: 34, winOdds: 58 },
      { name: 'ROUND III · ROYAL FINAL',opp: 'Crimson Duke', mult: 68, winOdds: 44 },
    ];

    await showBonusCurtain('GRAND ROYAL TOURNAMENT · PRESTIGE III', 'ROYAL JOUSTING DUEL', 'camelot');
    ensureMobilePlayForBonus('interactive', 'ROYAL JOUST READY');
    runtime.overlayAllowBackdrop = false;
    dom.overlayCard.className = 'overlay-card tier-mega';
    dom.ovKicker.textContent = 'GRAND ROYAL TOURNAMENT · PRESTIGE III';
    dom.ovTitle.textContent = 'ROYAL JOUSTING DUEL';
    dom.ovAmount.style.display = 'none';
    dom.ovSub.textContent = 'Choose your Lance Stance before each clash! Sweeping 3/3 unlocks MAJOR / GRAND or Super Siege FS!';
    dom.ovBtn.style.display = 'none';
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

    dom.ovCustomArea.innerHTML = `
      <div class="stage-svg-box stage-camelot">
        <svg viewBox="0 0 360 108" class="stage-scene-svg">
          <rect x="0" y="0" width="360" height="68" fill="#172336"/>
          <rect x="0" y="68" width="360" height="40" fill="#1f3b26"/>
          <line x1="16" y1="78" x2="344" y2="78" stroke="#c89a54" stroke-width="3"/>
          <polygon points="36,16 58,24 36,32" fill="#e11d48"/>
          <polygon points="324,16 302,24 324,32" fill="#eab308"/>
          <g id="joustKnightL" class="svg-racer-node" transform="translate(52, 66)">
            <ellipse cx="0" cy="6" rx="18" ry="10" fill="#e5e7eb" stroke="#ffd866" stroke-width="1.5"/>
            <rect x="-8" y="-12" width="14" height="16" rx="3" fill="#1d4ed8" stroke="#ffd866" stroke-width="1.4"/>
            <circle cx="-1" cy="-16" r="6" fill="#ffd866"/>
            <line x1="6" y1="-6" x2="48" y2="-8" stroke="#ffe899" stroke-width="3" stroke-linecap="round"/>
          </g>
          <g id="joustKnightR" class="svg-racer-node" transform="translate(308, 66)">
            <ellipse cx="0" cy="6" rx="18" ry="10" fill="#27272a" stroke="#f87171" stroke-width="1.5"/>
            <rect x="-6" y="-12" width="14" height="16" rx="3" fill="#991b1b" stroke="#fca5a5" stroke-width="1.4"/>
            <circle cx="1" cy="-16" r="6" fill="#f87171"/>
            <line x1="-6" y1="-6" x2="-48" y2="-8" stroke="#fca5a5" stroke-width="3" stroke-linecap="round"/>
          </g>
          <g id="joustSpark" opacity="0" transform="translate(180, 56)">
            <polygon points="0,-20 5,-6 20,-8 8,3 15,18 0,9 -15,18 -8,3 -20,-8 -5,-6" fill="#ffe878" stroke="#ff7a2e" stroke-width="1.6"/>
          </g>
        </svg>
        <div class="joust-versus-row" style="margin-top:4px;">
          <span style="color:#ffe484;">SIR ARTHUR</span>
          <span id="joustRoundLbl" style="color:#82f0bf;font-size:10.5px;">ROUND I</span>
          <span id="joustOppLbl" style="color:#ff9494;">BLACK BARON</span>
        </div>
        <div class="joust-rounds-strip" style="margin-top:4px;">
          <div id="joustRd0" class="joust-rd-pill">RD I · +16×</div>
          <div id="joustRd1" class="joust-rd-pill">RD II · +34×</div>
          <div id="joustRd2" class="joust-rd-pill">RD III · +68×</div>
        </div>
      </div>
      <div id="joustRingBanner" class="ring-mult-pill locked">ROYAL BANNER RING: ${ringMult}× LOCKED!</div>
      <div id="joustStanceRow" class="tactic-choice-row">
        <button class="tactic-btn" data-st="guard" type="button"><strong>SHIELD GUARD</strong><span>+14% Win Odds · 1.0×</span></button>
        <button class="tactic-btn" data-st="mid" type="button"><strong>MID CHARGE</strong><span>Balanced · 1.3× Lance</span></button>
        <button class="tactic-btn" data-st="high" type="button"><strong>HIGH LANCE</strong><span>Crit Risk · 1.75× Lance</span></button>
      </div>
      <div id="joustAutoHint" class="auto-pick-hint"></div>`;

    let wins = 0, lanceMult = 0;
    const kL = $('joustKnightL'), kR = $('joustKnightR'), spark = $('joustSpark');
    const rdLbl = $('joustRoundLbl'), oppLbl = $('joustOppLbl');
    const stanceBtns = Array.from(dom.ovCustomArea.querySelectorAll('.tactic-btn'));
    const hintEl = $('joustAutoHint');

    for (let i = 0; i < 3; i++) {
      const r = rounds[i];
      if (rdLbl) rdLbl.textContent = r.name;
      if (oppLbl) oppLbl.textContent = r.opp.toUpperCase();
      if (kL) kL.setAttribute('transform', 'translate(52, 66)');
      if (kR) kR.setAttribute('transform', 'translate(308, 66)');
      if (spark) spark.setAttribute('opacity', '0');

      dom.ovSub.textContent = `${r.name} vs ${r.opp} — Select your Jousting Stance!`;
      stanceBtns.forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
      const stance = await waitForInteractiveChoice(
        stanceBtns.map((el) => ({ el, value: el.dataset.st })),
        { defaultIndex: 1, hintEl, countdownMs: 1100 }
      );
      stanceBtns.forEach((b) => { b.disabled = true; if (b.dataset.st === stance) b.classList.add('picked'); });

      const oddsDelta = stance === 'guard' ? 14 : stance === 'high' ? -6 : 4;
      const multBoost = stance === 'high' ? 1.75 : stance === 'mid' ? 1.30 : 1.0;

      // Charge!
      if (kL) kL.setAttribute('transform', 'translate(148, 66)');
      if (kR) kR.setAttribute('transform', 'translate(212, 66)');
      await sleep(scaleBonusMs(420, 140));

      sfx.joustClash(); triggerCabinetShake();
      if (spark) spark.setAttribute('opacity', '1');
      const roundGain = Math.round(r.mult * multBoost);
      lanceMult += roundGain;
      const didWin = csprngInt(100) < Math.min(92, Math.max(25, r.winOdds + oddsDelta));
      const pill = $(`joustRd${i}`);
      if (didWin) {
        wins++;
        if (kL) kL.setAttribute('transform', 'translate(210, 66)');
        if (kR) kR.setAttribute('transform', 'translate(292, 74) rotate(18)');
        if (pill) { pill.classList.add('won'); pill.textContent = `WIN! +${roundGain}×`; }
      } else {
        if (kL) kL.setAttribute('transform', 'translate(84, 74) rotate(-16)');
        if (kR) kR.setAttribute('transform', 'translate(160, 66)');
        if (pill) { pill.classList.add('lost'); pill.textContent = `CLASH +${roundGain}×`; }
      }
      await sleep(scaleBonusMs(540, 180));
      if (spark) spark.setAttribute('opacity', '0');
    }

    const lanceCash = lanceMult * h.bonusPayMult * ps * ringMult * stake;
    const isSuperFs = wins === 3 && csprngInt(100) < 25;
    const tier = isSuperFs ? 'SUPER_FS' : wins === 3 ? (csprngInt(100) < 10 ? 'GRAND' : 'MAJOR') : wins === 2 ? (csprngInt(100) < 42 ? 'MAJOR' : 'MINOR') : wins === 1 ? 'MINOR' : 'MINI';

    let total = lanceCash;
    if (!isSuperFs) {
      const jpWin = (jp[tier].seed + (state.progMults[tier] || 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.4 : ringMult * 1.1) * stake;
      state.progMults[tier] = 0;
      total += jpWin;
    }

    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';

    state.runFeats.jousts = (state.runFeats.jousts || 0) + 1;
    advanceBounty('joustWins', 1);

    if (isSuperFs) {
      awardCredits(lanceCash, { popup: true, popupText: `JOUST +${fmtNum(lanceCash)}!`, popupCls: 'big' });
      const fsWon = await runCamelotSiegeFreeSpins(stake, ringMult, 2, `CHAMPION SUPER SIEGE (+${ringMult} FS)`);
      return lanceCash + fsWon;
    }

    awardCredits(total, { popup: true, popupText: `JOUST ${ringMult}× ${tier} +${fmtNum(total)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Royal Joust (${ringMult}× ${tier})`, total);
    animateWinCountUp(total, 650);
    await showBonusTallyCard({
      kicker: `${wins}/3 JOUST VICTORIES · ${ringMult}× ROYAL RING`,
      title: `${tier} TOURNAMENT CHAMPION!`,
      amountVal: total, currency: 'Sv',
      sub: `Lance Bounty (+${lanceMult}×) + ${tier} Jackpot added to your Camelot treasury!`,
      tierCls: tier === 'GRAND' || tier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Royal Joust completed (+${fmtNum(total)} Sv)!`);
    updateHud();
    return total;
  }

  async function runDragonLairBonus(stake) {
    const h = eraHelpers();
    const jp = E.CAMELOT_JACKPOTS;
    const ps = (h.payShare || 1) * (h.p4Scale || 1);
    await playDragonLairTrigger();

    if (state.fastBonusOn) {
      const res = E.simDragonLairFast(h, stake, state.progMults);
      state.progMults[res.chestTier] = 0;
      state.runFeats.lairs = (state.runFeats.lairs || 0) + 1;
      awardCredits(res.total, { popup: true, popupText: `DRAGON ${res.chestTier} +${fmtNum(res.total)}!`, popupCls: 'big' });
      recordBigHit('bonus', `Dragon’s Lair + ${res.chestTier} Chest`, res.total);
      animateWinCountUp(res.total, 620);
      sfx.win(2, 5);
      checkAutoSmartStop('onBonus', `Dragon’s Lair completed (+${fmtNum(res.total)} Sv)!`);
      updateHud();
      return res.total;
    }

    let strikes = 0, dmgMult = 0;
    let wonChestTier = 'MINOR';
    await showBonusCurtain('DRAGON’S LAIR BOSS · PRESTIGE IV', 'SLAY THE RED DRAGON', 'camelot');
    ensureMobilePlayForBonus('interactive', 'DRAGON LAIR READY');
    runtime.overlayAllowBackdrop = false;
    dom.overlayCard.className = 'overlay-card tier-reveal';
    dom.ovKicker.textContent = 'DRAGON’S LAIR BOSS · PRESTIGE IV';
    dom.ovTitle.textContent = 'SLAY THE RED DRAGON';
    dom.ovBtn.style.display = 'none';
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

    let total = 0;
    while (strikes < 3) {
      const curLoot = dmgMult * h.bonusPayMult * ps * stake;
      const hpPct = Math.max(0, Math.round(((3 - strikes) / 3) * 100));
      dom.ovAmount.style.display = 'block';
      dom.ovAmount.textContent = strikes === 0 ? 'TARGET DRAGON WEAK-SPOTS' : `HOARD LOOT: ${fmtNum(curLoot)} Sv`;
      dom.ovSub.textContent = `Strike ${strikes + 1}/3 — Click a glowing target on the Red Dragon to shatter its scales for the 2× Boss Jackpot Chest!`;
      dom.ovCustomArea.innerHTML = `
        <div class="stage-svg-box stage-dragon-cave">
          <svg viewBox="0 0 360 108" class="stage-scene-svg">
            <rect x="0" y="0" width="360" height="108" fill="#180a0c"/>
            <ellipse cx="180" cy="96" rx="140" ry="18" fill="#52360c"/>
            <g id="bossDragonNode" transform="translate(180, 56)">
              <path d="M-92,16 Q-55,-38 0,-20 Q58,-38 96,16 Q56,6 24,26 L-24,26 Q-56,6 -92,16 Z" fill="#8f1820" stroke="#ffd866" stroke-width="1.8"/>
              <path d="M-16,-24 L0,-44 L16,-24 L8,18 L-8,18 Z" fill="#b91c1c" stroke="#ffe484" stroke-width="1.6"/>
              <circle cx="-5" cy="-31" r="2.8" fill="#fff59d"/><circle cx="5" cy="-31" r="2.8" fill="#fff59d"/>
            </g>
            <g id="dragonHitFlash" opacity="0"><circle cx="180" cy="50" r="28" fill="rgba(255,216,102,0.55)"/></g>
            <rect x="60" y="6" width="240" height="8" rx="4" fill="#2c1215" stroke="#fca5a5" stroke-width="1"/>
            <rect x="60" y="6" width="${Math.round(2.4 * hpPct)}" height="8" rx="4" fill="#ef4444"/>
          </svg>
        </div>
        <div class="pick-seal-grid">
          <button class="seal-btn" data-atk="heart" type="button"><span class="seal-title">⚔ DRAGON HEART</span><span class="seal-desc">Crit Strike (1.45×)</span></button>
          <button class="seal-btn" data-atk="wing" type="button"><span class="seal-title">✨ WING SCALES</span><span class="seal-desc">Arcane Bolt (1.2×)</span></button>
          <button class="seal-btn" data-atk="hoard" type="button"><span class="seal-title">💰 HOARD CHEST</span><span class="seal-desc">Guaranteed Loot</span></button>
        </div>
        <div id="dragonAutoHint" class="auto-pick-hint"></div>`;

      const btns = Array.from(dom.ovCustomArea.querySelectorAll('[data-atk]'));
      const pick = await waitForInteractiveChoice(
        btns.map((el) => ({ el, value: el.dataset.atk })),
        { defaultIndex: 0, hintEl: $('dragonAutoHint'), countdownMs: 1100 }
      );
      btns.forEach((b) => { b.disabled = true; });
      const chosenBtn = btns.find((b) => b.dataset.atk === pick) || btns[0];
      const baseRoll = 26 + csprngInt(48);
      const scale = pick === 'heart' ? (csprngInt(100) < 68 ? 1.45 : 0.85) : pick === 'wing' ? 1.18 : 1.05;
      const hitM = Math.round(baseRoll * scale);
      dmgMult += hitM;
      strikes++;

      sfx.joustClash(); sfx.dragonRoar(); triggerCabinetShake();
      const dNode = $('bossDragonNode'), fNode = $('dragonHitFlash');
      if (dNode) dNode.setAttribute('transform', 'translate(180, 50) scale(1.08)');
      if (fNode) fNode.setAttribute('opacity', '1');
      chosenBtn.classList.add('chosen');
      chosenBtn.querySelector('.seal-title').textContent = `+${hitM}× HIT!`;
      chosenBtn.querySelector('.seal-desc').textContent = 'SCALES SHATTERED!';
      await sleep(scaleBonusMs(600, 200));
    }

    const rChest = csprngInt(100);
    wonChestTier = rChest < 22 ? 'MINI' : rChest < 66 ? 'MINOR' : rChest < 92 ? 'MAJOR' : 'GRAND';
    const chestWin = (jp[wonChestTier].seed + (state.progMults[wonChestTier] || 0)) * h.jackpotMult * 2.0 * stake;
    state.progMults[wonChestTier] = 0;
    total = dmgMult * h.bonusPayMult * ps * stake + chestWin;

    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';

    state.runFeats.lairs = (state.runFeats.lairs || 0) + 1;
    awardCredits(total, { popup: true, popupText: `DRAGON ${wonChestTier} +${fmtNum(total)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Dragon’s Lair + ${wonChestTier} Chest`, total);
    animateWinCountUp(total, 650);
    sfx.win(2, 6);
    await showBonusTallyCard({
      kicker: `RED DRAGON SLAIN · ${dmgMult}× BOSS LOOT`,
      title: `${wonChestTier} DRAGON HOARD CHEST!`,
      amountVal: total, currency: 'Sv',
      sub: `Boss Strikes + 2× ${wonChestTier} Jackpot Chest added to your Camelot treasury!`,
      tierCls: wonChestTier === 'GRAND' || wonChestTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Dragon’s Lair completed (+${fmtNum(total)} Sv)!`);
    updateHud();
    return total;
  }

  /* =========================================================================
     9F. INDUSTRIAL AGE TRIGGERS & BONUSES: IRON FOUNDRY, STEAMWORKS FS, RAIL RACE, VAULT HEIST
     ========================================================================= */
  async function playIndustrialCabinetFx(kind) {
    if (document.hidden || !dom.cabinetEventFx) return;
    ensureMobilePlayForBonus();
    const durMs = scaleBonusMs(state.fastBonusOn ? 460 : (rootState.lowFx ? 440 : 980), 300);
    const durSec = (durMs / 1000).toFixed(2);
    dom.cabinetEventFx.style.setProperty('--fx-dur', `${durSec}s`);
    let inner = '';
    if (kind === 'foundry') {
      let embers = '';
      for (let i = 0; i < (rootState.lowFx ? 8 : 18); i++) {
        const l = 6 + ((i * 19) % 88), sz = 5 + (i % 4) * 2.5, d = (i * 0.03).toFixed(2);
        embers += `<div class="rome-ember" style="left:${l}%;width:${sz}px;height:${sz}px;--e-delay:${d}s;--e-drift:${(i % 2 === 0 ? 1 : -1) * 18}px;"></div>`;
      }
      inner = `<div class="ind-foundry-backdrop"></div>${embers}`;
      sfx.dragonRoar();
    } else if (kind === 'steamworks') {
      let puffs = '';
      for (let i = 0; i < (rootState.lowFx ? 6 : 12); i++) {
        const l = 8 + ((i * 17) % 84), sz = 36 + (i % 4) * 18, d = (i * 0.04).toFixed(2);
        puffs += `<div class="steam-puff" style="left:${l}%;width:${sz}px;height:${sz}px;--s-delay:${d}s;"></div>`;
      }
      inner = `<div class="ind-steam-backdrop"></div>${puffs}`;
      sfx.vesselPop();
    } else if (kind === 'rail') {
      let streaks = '';
      for (let i = 0; i < 10; i++) {
        const t = 12 + i * 8, w = 28 + (i % 3) * 14, d = (i * 0.04).toFixed(2);
        streaks += `<div class="speed-streak" style="top:${t}%;width:${w}%;--s-delay:${d}s;"></div>`;
      }
      inner = `<div class="chariot-backdrop"></div>${streaks}`;
      sfx.win(1, 3);
    } else {
      inner = `<div class="ind-foundry-backdrop"></div><div class="bifrost-ring" style="--ring-d:0.06s;"></div><div class="bifrost-ring" style="--ring-d:0.18s;"></div>`;
      sfx.vesselPop();
    }
    dom.cabinetEventFx.innerHTML = inner;
    dom.cabinetEventFx.classList.add('fx-active');
    triggerCabinetShake();
    await sleep(durMs);
    dom.cabinetEventFx.classList.remove('fx-active');
    dom.cabinetEventFx.innerHTML = '';
  }

  async function runIronFoundryBonus(initCoords, stake) {
    const h = eraHelpers();
    const jp = E.IND_JACKPOTS;
    const totalCells = 30; // 6×5 Iron Foundry!

    await playIndustrialCabinetFx('foundry');

    if (state.fastBonusOn) {
      const res = E.simIronFoundryFast(initCoords.length, h, stake, state.progMults);
      for (const tier of res.hitTiers) state.progMults[tier] = 0;
      state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
      if (res.hitGrand) state.stats.grands++;
      advanceBounty('vaults', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', res.hitGrand ? 'Iron Foundry 30/30 GRAND' : 'Iron Foundry Hold & Spin', res.total);
      awardCredits(res.total, { popup: true, popupText: `IRON FOUNDRY +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Iron Foundry won +${fmtNum(res.total)} Bn!`);
      checkAutoSmartStop('onBonus', `Iron Foundry completed (+${fmtNum(res.total)} Bn)!`);
      updateHud();
      return res.total;
    }

    const locked = {};
    const hitTiers = new Set();
    for (const pt of initCoords) {
      const p = E.drawEraOrbPrize('industrial', hasMastery());
      if (p.tier) hitTiers.add(p.tier);
      locked[`${pt.col},${pt.row}`] = { val: getOrbCreditValue(p, stake), tier: p.tier, role: 'BULLION', mod: null };
    }

    const livesState = { maxLives: h.holdStartLives };
    let lives = livesState.maxLives;
    const hitPermille = getEffectiveHoldHitPermille(h);
    const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
    const bulSvg = E.getEraSymbolSVG('industrial', 'BULLION');

    await showCabinetOverlay({
      kicker: '6+ GOLD BULLION LANDED', title: 'IRON FOUNDRY HOLD & SPIN',
      amount: `${Object.keys(locked).length} / 30 LOCKED`,
      sub: `${livesState.maxLives} Respins — Hydraulic Piston, Molten Crucible, Steam Dynamo & Brass Safe! Fill 30/30 for GRAND!`,
      btnText: 'FIRE THE FOUNDRY', autoMs: 2200, tierCls: 'tier-mega',
    });

    dom.modeBadge.textContent = 'IRON FOUNDRY';
    dom.modeInfo.textContent = `Respins: ${lives}/${livesState.maxLives} · Foundry Special Orbs active!`;
    dom.modeRight.textContent = `${Object.keys(locked).length} / 30 BARS`;
    dom.vaultOverlay.classList.add('active');

    const renderBoard = (justLocked = null, boostedSet = null) => {
      let html = '';
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 6; c++) {
          const k = `${c},${r}`, item = locked[k];
          if (item) {
            const spCls = item.specialId ? ' era-special-orb' : '';
            const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const jl = justLocked && justLocked.has(k) ? ' just-locked' : '';
            const bf = boostedSet && boostedSet.has(k) ? ' foundry-boosted' : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('industrial', item.specialId) : bulSvg;
            const lbl = item.tier || fmtNum(item.val, 0);
            html += `<div class="vault-cell locked${spCls}${jl}${bf}" data-vcell="${k}"${accent}>${art}<span class="orb-label-badge${tc}">${lbl}</span></div>`;
          } else {
            html += `<div class="vault-cell" data-vcell="${k}"><div class="vault-blank-glyph"></div></div>`;
          }
        }
      }
      dom.vaultOverlay.innerHTML = html;
    };

    renderBoard();
    await sleep(300);
    const cellH = getCellHeight();

    while (lives > 0 && Object.keys(locked).length < totalCells) {
      const cntNow = Object.keys(locked).length;
      const isSusp = lives === 1 || cntNow >= 27;
      dom.modeInfo.textContent = isSusp
        ? `FINAL STEAM! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to IRONWORKS GRAND!`
        : `Respins: ${lives}/${livesState.maxLives} · Bullion & Foundry Specials spinning...`;

      const cellTasks = [];
      const newlyLocked = new Set();
      const boostedSet = new Set();
      const specialEvents = [];
      let specialMsg = null;

      for (let c = 0; c < 6; c++) {
        for (let r = 0; r < 5; r++) {
          const k = `${c},${r}`;
          if (locked[k]) continue;
          const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
          if (!cellEl) continue;

          const didHit = csprngInt(1000) < hitPermille;
          let item = null;
          if (didHit) {
            if (csprngInt(1000) < specialPermille) {
              const sp = E.drawEraHoldSpecial('industrial', livesState.maxLives < 5);
              const res = E.resolveEraHoldSpecial('industrial', sp, c, r, 6, 5, locked, stake, h, livesState, jp, state.progMults);
              item = res.item;
              if (item.tier) hitTiers.add(item.tier);
              for (const tk of res.targets) boostedSet.add(tk);
              specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
              specialMsg = res.hudMsg;
            } else {
              const p = E.drawEraOrbPrize('industrial', hasMastery());
              if (p.tier) hitTiers.add(p.tier);
              item = { val: getOrbCreditValue(p, stake), tier: p.tier, role: 'BULLION', mod: null };
            }
            locked[k] = item;
            newlyLocked.add(k);
          }

          const fillerCnt = (isSusp ? 8 : 4) + c;
          let trackHtml = '';
          if (didHit) {
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('industrial', item.specialId) : bulSvg;
            trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
          } else {
            trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
          }
          for (let f = 0; f < fillerCnt; f++) {
            trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? bulSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
          }
          cellEl.classList.toggle('vault-suspense', isSusp);
          cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
          const trackEl = cellEl.firstElementChild;
          const startY = -fillerCnt * cellH;
          trackEl.style.transform = `translateY(${Math.round(startY)}px)`;
          const durMs = ((isSusp ? 680 : 420) + c * 75 + r * 24) / (getMotorMult() * getBonusSpeed());
          cellTasks.push({ cellEl, trackEl, startY, durMs, progress: 0, stopped: false, didHit, col: c });
        }
      }

      await animateVaultTasks(cellTasks, isSusp);
      if (newlyLocked.size > 0) {
        lives = livesState.maxLives;
        sfx.win(specialMsg ? 1 : 0, newlyLocked.size + 1);
        triggerCabinetShake();
        if (specialMsg) dom.modeInfo.textContent = specialMsg;
      } else {
        lives--;
        if (isSusp) sfx.nearMissSigh();
        else sfx.reelStop(2, false);
      }
      renderBoard(newlyLocked, boostedSet);
      await animateHoldPostFx({ eraKey: 'industrial', locked, newlyLocked, boostedSet, cols: 6, rows: 5, hitTiers, specialEvents });
      dom.modeRight.textContent = `${Object.keys(locked).length} / 30 BARS`;
      await sleep(Math.round(330 / (getMotorMult() * getBonusSpeed())));
    }

    let total = Object.values(locked).reduce((a, x) => a + x.val, 0);
    const lockedCnt = Object.keys(locked).length;
    const hitGrand = lockedCnt >= totalCells;
    if (hitGrand) {
      total = total * 1.5 + (jp.GRAND.seed + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale(eraId()) * stake;
      hitTiers.add('GRAND');
      showToast('30/30 IRONWORKS GRAND JACKPOT!', `1.5× Full Board + GRAND! Won +${fmtNum(total)} Bn!`);
    } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
      total *= 1.35;
    }
    for (const tier of hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    if (hitGrand) state.stats.grands++;
    advanceBounty('vaults', 1);

    const hit = recordPrestigeTierWin(total, { skipHistory: true });
    recordBigHit('bonus', hitGrand ? 'Iron Foundry 30/30 GRAND' : 'Iron Foundry Hold & Spin', total);
    awardCredits(total, { popup: true, popupText: `IRON FOUNDRY +${fmtNum(total)}!`, popupCls: 'big' });
    animateWinCountUp(total, 680);
    sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : 38);

    await showBonusTallyCard({
      kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'IRON FOUNDRY COMPLETE',
      title: `${lockedCnt} GOLD BULLION FORGED`,
      amountVal: total, currency: 'Bn', sub: 'Molten Gold Bullion added to your Grand Ironworks!',
      btnText: 'COLLECT', autoMs: 2500, tierCls: hitGrand || hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
    });
    dom.vaultOverlay.classList.remove('active');
    checkAutoSmartStop('onBonus', `Iron Foundry completed (+${fmtNum(total)} Bn)!`);
    updateHud();
    return total;
  }

  async function runSteamworksFreeSpins(stake, bonusSpins = 0, startMult = 3, title = 'GRAND STEAMWORKS FREE SPINS') {
    const h = eraHelpers();
    await playIndustrialCabinetFx('steamworks');

    if (state.fastBonusOn) {
      const res = E.simSteamworksFsFast(LIVE_FS_STRIPS, h, stake, state.progMults, bonusSpins, startMult);
      state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
      advanceBounty('freeSpins', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', `${title} (${res.endFactoryMult}× Factory)`, res.total);
      awardCredits(res.total, { popup: true, popupText: `STEAMWORKS FS +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Steamworks FS won +${fmtNum(res.total)} Bn!`);
      checkAutoSmartStop('onBonus', `Steamworks FS completed (+${fmtNum(res.total)} Bn)!`);
      updateHud();
      return res.total;
    }

    let spinsLeft = h.baseFsSpins + bonusSpins;
    let totalSpins = spinsLeft;
    let factoryMult = Math.max(h.volatility === 'extreme' ? 5 : 3, startMult);
    let totalBonusWin = 0;
    runtime.activeFeatureMask = BIT_B;
    updateVesselsUI();

    await showCabinetOverlay({
      kicker: 'STEAMWORKS BOILER IGNITED!', title,
      amount: `${spinsLeft} FREE SPINS`,
      sub: h.volatility === 'extreme'
        ? `GRAND FOUNDRY BOOST: Starts at ${factoryMult}× Total Factory Multiplier! Every Brass Gear on a winning tumble adds PERMANENTLY!`
        : `Starts at ${factoryMult}× Factory Mult — every Brass Gear (2×–50×) on a winning tumble adds PERMANENTLY without resetting!`,
      btnText: 'START STEAMWORKS', autoMs: 2200, tierCls: 'tier-mega',
    });

    dom.modeBadge.className = 'mode-pill fs-pill';
    dom.modeBadge.textContent = 'STEAMWORKS FS';
    showCascadeMultPill(factoryMult, 'FACTORY');

    let guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      dom.modeInfo.textContent = `Spin ${guard} of ${totalSpins} · Total Factory Mult: ${factoryMult}× · Bonus: ${fmtNum(totalBonusWin)} Bn`;
      dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${factoryMult}×`;

      const stops = sampleStops(LIVE_FS_STRIPS);
      const res = E.resolveIndustrialTumbles(LIVE_FS_STRIPS, stops, h, factoryMult, stake, true, h.bonusPayMult * 7.8);
      const initGrid = res.steps.length ? res.steps[0].grid : res.finalGrid;
      const initGears = res.steps.length ? res.steps[0].gearValGrid : res.finalGearValGrid;
      const liveOrbs = {};
      if (hasP1()) {
        for (let c = 0; c < 6; c++) for (let r = 0; r < 5; r++) if (initGrid[c][r] === 'BULLION') liveOrbs[`${c},${r}`] = E.drawEraOrbPrize('industrial', hasMastery());
      }
      await animateReelsToTarget(LIVE_FS_STRIPS, stops, initGrid, liveOrbs, h.wildMult, stake);
      renderStaticGrid(initGrid, liveOrbs, h.wildMult, stake, { gearHideVal: true });

      for (let si = 0; si < res.steps.length; si++) {
        await animateIndustrialTumbleStep(res.steps[si], liveOrbs, h.wildMult, stake, factoryMult, si);
      }

      if (res.rawSpinWin > 0 && res.spinGearSum > 0) {
        await animateIndustrialGearReveal(res.finalGrid, res.finalGearValGrid, res.gearCoords, liveOrbs, h.wildMult, stake);
        const litSet = new Set(res.gearCoords.map((pt) => `${pt.col},${pt.row}`));
        renderStaticGrid(res.finalGrid, liveOrbs, h.wildMult, stake, { gearValGrid: res.finalGearValGrid, gearLitSet: litSet });
        factoryMult = res.endPersistMult;
        showCascadeMultPill(factoryMult, 'FACTORY');
        sfx.win(1, Math.min(8, Math.floor(factoryMult / 4) + 2));
        spawnGridWinPopup(res.gearCoords, `+${res.spinGearSum}× → FACTORY ${factoryMult}×!`);
        await sleep(scaleBonusMs(420, 180));
      } else {
        factoryMult = res.endPersistMult;
      }

      runtime.currentGrid = res.finalGrid.map((col) => [...col]);
      if (res.totalWin > 0) {
        totalBonusWin += res.totalWin;
        awardCredits(res.totalWin, { popup: res.totalWin >= stake * 15, popupCls: 'big' });
        dom.winTickerMsg.textContent = `STEAMWORKS SPIN ${guard} OF ${totalSpins}: +${fmtNum(res.totalWin)} Bn (${res.cascadeCount} tumble${res.cascadeCount > 1 ? 's' : ''} × ${res.appliedGearMult}× Factory)!`;
        await animateWinCountUp(res.totalWin, 360);
      }
      if (res.boilerCoords.length >= 3) {
        spinsLeft += 4; totalSpins += 4;
        sfx.vesselPop();
        showToast('STEAMWORKS RETRIGGER!', '+4 Extra Grand Steamworks Free Spins!');
      }
      if (hasP1() && res.bullionCoords.length >= 6) {
        totalBonusWin += await runIronFoundryBonus(res.bullionCoords, stake);
        dom.modeBadge.className = 'mode-pill fs-pill';
        dom.modeBadge.textContent = 'STEAMWORKS FS';
      }
      dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${factoryMult}×`;
      await sleep(Math.round(240 / getBonusSpeed()));
    }

    runtime.activeFeatureMask = 0;
    hideCascadeMultPill();
    updateVesselsUI();
    resetBaseModeHeader();
    state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    const hit = recordPrestigeTierWin(totalBonusWin, { skipHistory: true });
    recordBigHit('bonus', `${title} (${factoryMult}× Factory)`, totalBonusWin);
    sfx.win(2, 4); spawnCoinShower(42);
    await showCabinetOverlay({
      kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'STEAMWORKS FREE SPINS COMPLETE',
      title: `FINAL FACTORY MULT: ${factoryMult}×`,
      amount: `+${fmtNum(totalBonusWin)} Bn`, sub: `Total Bullion forged across ${guard} Steamworks Spins!`,
      btnText: 'COLLECT', autoMs: 2400, tierCls: hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Steamworks FS completed (+${fmtNum(totalBonusWin)} Bn)!`);
    updateHud();
    return totalBonusWin;
  }

  async function runRailRaceBonus(stake) {
    const h = eraHelpers();
    const jp = E.IND_JACKPOTS;
    await playIndustrialCabinetFx('rail');

    if (state.fastBonusOn) {
      const res = E.simRailRaceFast(LIVE_FS_STRIPS, h, stake, state.progMults);
      if (res.winnerTier !== 'SUPER_FS') state.progMults[res.winnerTier] = 0;
      state.runFeats.railRaces = (state.runFeats.railRaces || 0) + 1;
      advanceBounty('railRaces', 1);
      recordBigHit('bonus', `Rail Race · ${res.winnerTier} (${res.ringMult}×)`, res.total);
      awardCredits(res.total, { popup: true, popupText: `RAIL RACE +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      sfx.win(2, 3);
      checkAutoSmartStop('onBonus', `Rail Race completed (+${fmtNum(res.total)} Bn)!`);
      updateHud();
      return res.total;
    }

    const ringMult = E.rollBonusRingMult();
    const tiers = [
      { key: 'MINI',  name: 'Copper Local',     color: '#78e8ff', y: 20 },
      { key: 'MINOR', name: 'Ironhorse',        color: '#69f2b5', y: 46 },
      { key: 'MAJOR', name: 'Orient Flyer',     color: '#ff9666', y: 72 },
      { key: 'GRAND', name: 'Transcontinental', color: '#ffe484', y: 98 },
    ];
    const pos = [0, 0, 0, 0];
    let winner = 0, laps = 0, boilerBoostSum = 0;

    await showBonusCurtain('TRANSCONTINENTAL EXPRESS · PRESTIGE III', 'STEAM LOCOMOTIVE RAIL RACE', 'industrial');
    ensureMobilePlayForBonus('interactive', 'RAIL RACE READY');
    runtime.overlayAllowBackdrop = false;
    dom.overlayCard.className = 'overlay-card tier-mega';
    dom.ovKicker.textContent = 'TRANSCONTINENTAL EXPRESS!';
    dom.ovTitle.textContent = 'STEAM LOCOMOTIVE RAIL RACE';
    dom.ovAmount.style.display = 'none';
    dom.ovSub.textContent = 'Command the Boiler across 3 Express Legs — first locomotive to Station 6 wins its Progressive Jackpot or Super Steamworks FS!';
    dom.ovBtn.style.display = 'none';
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

    const locoSvg = (color) => `<g><rect x="-14" y="-6" width="24" height="10" rx="2" fill="${color}" stroke="#2b1908" stroke-width="1.3"/><rect x="-14" y="-11" width="9" height="6" fill="#3a2310" stroke="${color}" stroke-width="1.1"/><rect x="4" y="-11" width="4" height="5" fill="#1e1510"/><circle cx="-8" cy="5" r="3.4" fill="#1e1510" stroke="#ffd866" stroke-width="1.2"/><circle cx="4" cy="5" r="3.4" fill="#1e1510" stroke="#ffd866" stroke-width="1.2"/></g>`;

    dom.ovCustomArea.innerHTML = `
      <div class="stage-svg-box stage-industrial">
        <svg viewBox="0 0 360 118" class="stage-scene-svg">
          <rect x="0" y="0" width="360" height="118" fill="#1b130c"/>
          ${tiers.map((t, idx) => `
            <line x1="48" y1="${t.y + 8}" x2="338" y2="${t.y + 8}" stroke="#8a6a44" stroke-width="2" stroke-dasharray="5 3"/>
            <text x="6" y="${t.y + 4}" fill="${t.color}" font-size="8.5" font-weight="800" font-family="monospace">${t.key}</text>
            <g id="railSteam${idx}" opacity="0"><circle cx="44" cy="${t.y - 10}" r="4.5" fill="#e5e7eb"/><circle cx="36" cy="${t.y - 14}" r="3.2" fill="#cbd5e1"/></g>
            <g id="railLoco${idx}" class="svg-racer-node" transform="translate(56, ${t.y})">${locoSvg(t.color)}</g>`).join('')}
          <rect x="330" y="6" width="10" height="106" fill="#f59e0b" opacity="0.82"/>
          <text x="335" y="62" text-anchor="middle" fill="#1b120a" font-size="7.5" font-weight="900" transform="rotate(-90 335 62)">STATION 6</text>
        </svg>
      </div>
      <div id="railRingPill" class="ring-mult-pill locked">BRASS PRESSURE RING: ${ringMult}× LOCKED!</div>
      <div id="railTacticRow" class="tactic-choice-row">
        <button class="tactic-btn" data-t="steady" type="button"><strong>STEADY STEAM</strong><span>+1.0× Leg · Safe</span></button>
        <button class="tactic-btn" data-t="stoke" type="button"><strong>STOKE FURNACE</strong><span>+1.5× Leg · Flyer Push</span></button>
        <button class="tactic-btn" data-t="over" type="button"><strong>OVERPRESSURE</strong><span>+1.9× Leg · Grand Burst</span></button>
      </div>
      <div id="railAutoHint" class="auto-pick-hint"></div>`;

    const tacticBtns = Array.from(dom.ovCustomArea.querySelectorAll('.tactic-btn'));
    const hintEl = $('railAutoHint');

    for (let leg = 0; leg < 3; leg++) {
      dom.ovSub.textContent = `EXPRESS LEG ${leg + 1} OF 3 — Issue your Steam Boiler Command!`;
      tacticBtns.forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
      const choice = await waitForInteractiveChoice(
        tacticBtns.map((el) => ({ el, value: el.dataset.t })),
        { defaultIndex: 1, hintEl, countdownMs: 1100 }
      );
      tacticBtns.forEach((b) => { b.disabled = true; if (b.dataset.t === choice) b.classList.add('picked'); });
      boilerBoostSum += choice === 'over' ? 1.9 : choice === 'stoke' ? 1.5 : 1.0;
      const wMod = choice === 'over' ? [18, 26, 34, 22] : choice === 'stoke' ? [22, 28, 34, 16] : [28, 32, 28, 12];
      const steps = leg === 2 ? 24 : 4;
      for (let stp = 0; stp < steps; stp++) {
        await sleep(scaleBonusMs(200, 75));
        laps++;
        const roll = csprngInt(100);
        let acc = 0, pick = 0;
        for (let i = 0; i < 4; i++) { acc += wMod[i]; if (roll < acc) { pick = i; break; } }
        pos[pick]++;
        const x = 56 + (Math.min(6, pos[pick]) / 6) * 262;
        const lNode = $(`railLoco${pick}`), sNode = $(`railSteam${pick}`);
        if (lNode) lNode.setAttribute('transform', `translate(${x.toFixed(1)}, ${tiers[pick].y})`);
        if (sNode) { sNode.setAttribute('transform', `translate(${(x - 56).toFixed(1)}, 0)`); sNode.setAttribute('opacity', '0.85'); setTimeout(() => sNode.setAttribute('opacity', '0'), 280); }
        sfx.safeDialClick();
        if (pos[pick] >= 6) { winner = pick; break; }
      }
      if (pos[winner] >= 6) break;
    }

    const winTier = tiers[winner].key;
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    const avgBoiler = Math.max(1, boilerBoostSum / Math.max(1, Math.min(3, Math.ceil(laps / 4))));
    const lapBonus = laps * 9.5 * avgBoiler * h.bonusPayMult * ps * ringMult * stake;
    const triggerSuper = (winTier === 'MAJOR' || winTier === 'GRAND') && csprngInt(100) < 25;

    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';

    state.runFeats.railRaces = (state.runFeats.railRaces || 0) + 1;
    advanceBounty('railRaces', 1);

    if (triggerSuper) {
      awardCredits(lapBonus, { popup: true });
      const fsWon = await runSteamworksFreeSpins(stake, ringMult, 3, 'SUPER STEAMWORKS FREE SPINS (3× START)');
      const tot = lapBonus + fsWon;
      recordBigHit('bonus', `Rail Race → Super Steamworks FS`, tot);
      checkAutoSmartStop('onBonus', `Rail Race + Super FS completed (+${fmtNum(tot)} Bn)!`);
      return tot;
    }

    const jpWin = (jp[winTier].seed + (state.progMults[winTier] || 0)) * h.jackpotMult * (winTier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
    state.progMults[winTier] = 0;
    const total = lapBonus + jpWin;
    awardCredits(total, { popup: true, popupText: `RAIL ${winTier} +${fmtNum(total)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Rail Race · ${winTier} (${ringMult}×)`, total);
    animateWinCountUp(total, 640);
    sfx.win(2, 4);
    await showBonusTallyCard({
      kicker: `STATION 6 WINNER · ${ringMult}× PRESSURE RING`,
      title: `${tiers[winner].name.toUpperCase()} (${winTier}) WINS!`,
      amountVal: total, currency: 'Bn',
      sub: `Progressive ${winTier} Jackpot + ${laps} Steam Station bonuses added to your Ironworks!`,
      tierCls: winTier === 'GRAND' || winTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Rail Race completed (+${fmtNum(total)} Bn)!`);
    updateHud();
    return total;
  }

  async function runVaultHeistBonus(stake) {
    const h = eraHelpers();
    const jp = E.IND_JACKPOTS;
    await playIndustrialCabinetFx('vault');

    if (state.fastBonusOn) {
      const res = E.simVaultHeistFast(h, stake, state.progMults);
      state.progMults[res.chestTier] = 0;
      state.runFeats.vaultHeists = (state.runFeats.vaultHeists || 0) + 1;
      recordBigHit('bonus', `Tycoon Vault + ${res.chestTier}`, res.total);
      awardCredits(res.total, { popup: true, popupText: `VAULT HEIST +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      sfx.win(2, 3);
      checkAutoSmartStop('onBonus', `Tycoon Vault Heist completed (+${fmtNum(res.total)} Bn)!`);
      updateHud();
      return res.total;
    }

    const ps = (h.payShare || 1) * (h.p4Scale || 1);
    let total = 0, dialMultSum = 0;
    let wonTier = 'MINOR';
    let rotDeg = 0;

    await showBonusCurtain('TYCOON VAULT HEIST · PRESTIGE IV', 'CRACK THE BRASS VAULT', 'industrial');
    ensureMobilePlayForBonus('interactive', 'VAULT HEIST READY');
    runtime.overlayAllowBackdrop = false;
    dom.overlayCard.className = 'overlay-card tier-mega';
    dom.ovBtn.style.display = 'none';
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

    for (let dial = 0; dial < 3; dial++) {
      dom.ovKicker.textContent = `TYCOON VAULT HEIST · SAFE ${dial + 1} / 3`;
      dom.ovTitle.textContent = 'CRACK THE BRASS VAULT!';
      dom.ovAmount.style.display = 'block';
      dom.ovAmount.textContent = total > 0 ? `+${fmtNum(total)} Bn` : 'PICK A VAULT SAFE TO CRACK';
      dom.ovSub.textContent = 'Crack 3 Brass Vault Safes to spin the Master Tumbler & blast open the 2× Tycoon Jackpot Safe!';
      dom.ovCustomArea.innerHTML = `
        <div class="stage-svg-box stage-industrial">
          <svg viewBox="0 0 360 104" class="stage-scene-svg">
            <rect x="0" y="0" width="360" height="104" fill="#1b120a"/>
            <rect x="70" y="8" width="220" height="88" rx="10" fill="#2c1d10" stroke="#f5b841" stroke-width="2.4"/>
            <g id="vaultWheelG" class="svg-racer-node" transform="translate(180, 52) rotate(${rotDeg})">
              <circle cx="0" cy="0" r="32" fill="#442b12" stroke="#ffd866" stroke-width="3"/>
              <line x1="-28" y1="0" x2="28" y2="0" stroke="#ffd866" stroke-width="4"/>
              <line x1="0" y1="-28" x2="0" y2="28" stroke="#ffd866" stroke-width="4"/>
              <circle cx="0" cy="0" r="9" fill="#f59e0b" stroke="#fff3b0" stroke-width="1.6"/>
            </g>
            ${[0, 1, 2].map((i) => `<circle cx="${100 + i * 80}" cy="18" r="5" fill="${i < dial ? '#5cf5a4' : '#475569'}" stroke="#ffd866" stroke-width="1.2"/>`).join('')}
          </svg>
        </div>
        <div class="pick-seal-grid">
          <button class="seal-btn" data-vault-dial="0" type="button"><strong>🔐 BULLION SAFE</strong><span>Steady Loot</span></button>
          <button class="seal-btn" data-vault-dial="1" type="button"><strong>⚙ MASTER TUMBLER</strong><span>+1.25× Vault</span></button>
          <button class="seal-btn" data-vault-dial="2" type="button"><strong>💥 THERMITE CHARGE</strong><span>High Spike</span></button>
        </div>
        <div id="vaultAutoHint" class="auto-pick-hint"></div>`;

      const btns = Array.from(dom.ovCustomArea.querySelectorAll('[data-vault-dial]'));
      const pickIdx = await waitForInteractiveChoice(
        btns.map((el, i) => ({ el, value: i })),
        { defaultIndex: 1, hintEl: $('vaultAutoHint'), countdownMs: 1100 }
      );
      btns.forEach((b) => { b.disabled = true; });
      sfx.safeDialClick(); triggerHaptic(16);
      rotDeg += 135 + csprngInt(90);
      const wg = $('vaultWheelG');
      if (wg) wg.setAttribute('transform', `translate(180, 52) rotate(${rotDeg})`);
      const baseM = 32 + csprngInt(52);
      const multHit = Math.round(baseM * (pickIdx === 2 ? (csprngInt(100) < 66 ? 1.45 : 0.85) : pickIdx === 1 ? 1.2 : 1.05));
      dialMultSum += multHit;
      total += multHit * h.bonusPayMult * ps * stake;
      btns[pickIdx].classList.add('chosen');
      btns[pickIdx].innerHTML = `<strong>+${multHit}× CRACKED!</strong><span>TUMBLER OPEN ✓</span>`;
      dom.ovAmount.textContent = `+${fmtNum(total)} Bn`;
      await sleep(scaleBonusMs(540, 180));
    }

    const r = csprngInt(100);
    wonTier = r < 22 ? 'MINI' : r < 64 ? 'MINOR' : r < 91 ? 'MAJOR' : 'GRAND';
    const jpWin = (jp[wonTier].seed + (state.progMults[wonTier] || 0)) * h.jackpotMult * 2.0 * stake;
    state.progMults[wonTier] = 0;
    total += jpWin;
    sfx.pistonSlam(); sfx.win(2, 4); triggerCabinetShake();

    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';

    state.runFeats.vaultHeists = (state.runFeats.vaultHeists || 0) + 1;
    awardCredits(total, { popup: true, popupText: `VAULT ${wonTier} +${fmtNum(total)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Tycoon Vault + ${wonTier}`, total);
    animateWinCountUp(total, 650);
    await showBonusTallyCard({
      kicker: `VAULT DOOR BLOWN OPEN · ${dialMultSum}× BULLION`,
      title: `${wonTier} TYCOON JACKPOT SAFE!`,
      amountVal: total, currency: 'Bn',
      sub: `3 Vault Tumblers + 2× ${wonTier} Jackpot Safe added to your Ironworks!`,
      tierCls: wonTier === 'GRAND' || wonTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Tycoon Vault Heist completed (+${fmtNum(total)} Bn)!`);
    updateHud();
    return total;
  }

  /* =========================================================================
     9G. WORLD WAR II TRIGGERS & BONUSES: BATTLESHIP STRIKE, AIRBORNE FS, CONVOY, ENIGMA
     ========================================================================= */
  async function playWwiiCabinetFx(kind) {
    if (document.hidden || !dom.cabinetEventFx) return;
    ensureMobilePlayForBonus();
    const durMs = scaleBonusMs(state.fastBonusOn ? 460 : (rootState.lowFx ? 440 : 980), 300);
    const durSec = (durMs / 1000).toFixed(2);
    dom.cabinetEventFx.style.setProperty('--fx-dur', `${durSec}s`);
    let inner = '';
    if (kind === 'battleship') {
      inner = `<div class="wwii-salvo-backdrop"></div><div class="bifrost-ring" style="--ring-d:0.05s;"></div><div class="bifrost-ring" style="--ring-d:0.18s;"></div>`;
      sfx.dragonRoar();
    } else if (kind === 'airborne' || kind === 'convoy') {
      inner = `<div class="wwii-radar-backdrop"></div><div class="wwii-radar-sweep"></div>`;
      sfx.vesselPop();
    } else {
      inner = `<div class="wwii-radar-backdrop"></div><div class="wwii-radar-sweep"></div><div class="bifrost-ring" style="--ring-d:0.12s;"></div>`;
      sfx.win(1, 3);
    }
    dom.cabinetEventFx.innerHTML = inner;
    dom.cabinetEventFx.classList.add('fx-active');
    triggerCabinetShake();
    await sleep(durMs);
    dom.cabinetEventFx.classList.remove('fx-active');
    dom.cabinetEventFx.innerHTML = '';
  }

  async function runBattleshipStrikeBonus(initCoords, stake) {
    const h = eraHelpers();
    const jp = E.WWII_JACKPOTS;
    const totalCells = 20;

    await playWwiiCabinetFx('battleship');

    if (state.fastBonusOn) {
      const res = E.simBattleshipStrikeFast(initCoords.length, h, stake, state.progMults);
      for (const tier of res.hitTiers) state.progMults[tier] = 0;
      state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
      if (res.hitGrand) state.stats.grands++;
      advanceBounty('vaults', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', res.hitGrand ? 'Battleship 20/20 GRAND' : 'Battleship Strike Hold & Spin', res.total);
      awardCredits(res.total, { popup: true, popupText: `BATTLESHIP +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Battleship Strike won +${fmtNum(res.total)} Wb!`);
      checkAutoSmartStop('onBonus', `Battleship Strike completed (+${fmtNum(res.total)} Wb)!`);
      updateHud();
      return res.total;
    }

    const locked = {};
    const hitTiers = new Set();
    for (const pt of initCoords) {
      const p = E.drawEraOrbPrize('wwii', hasMastery());
      if (p.tier) hitTiers.add(p.tier);
      locked[`${pt.col},${pt.row}`] = { val: getOrbCreditValue(p, stake), tier: p.tier, role: 'BOND', mod: null };
    }

    const livesState = { maxLives: h.holdStartLives };
    let lives = livesState.maxLives;
    const hitPermille = getEffectiveHoldHitPermille(h);
    const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);
    const bondSvg = E.getEraSymbolSVG('wwii', 'BOND');

    await showCabinetOverlay({
      kicker: '6+ GOLD WAR BONDS LANDED', title: 'BATTLESHIP STRIKE HOLD & SPIN',
      amount: `${Object.keys(locked).length} / 20 LOCKED`,
      sub: `${livesState.maxLives} Respins — Battleship Salvo, Radar Targeter, Parachute Supply & Enigma Crate! Fill 20/20 for VICTORY GRAND!`,
      btnText: 'FIRE BROADSIDES', autoMs: 2200, tierCls: 'tier-mega',
    });

    dom.modeBadge.textContent = 'BATTLESHIP H&S';
    dom.modeInfo.textContent = `Respins: ${lives}/${livesState.maxLives} · WWII Special Orbs active!`;
    dom.modeRight.textContent = `${Object.keys(locked).length} / 20 BONDS`;
    dom.vaultOverlay.classList.add('active');

    const renderBoard = (justLocked = null, boostedSet = null) => {
      let html = '';
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 5; c++) {
          const k = `${c},${r}`, item = locked[k];
          if (item) {
            const spCls = item.specialId ? ' era-special-orb' : '';
            const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const jl = justLocked && justLocked.has(k) ? ' just-locked' : '';
            const bf = boostedSet && boostedSet.has(k) ? ' salvo-struck' : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('wwii', item.specialId) : bondSvg;
            const lbl = item.tier || fmtNum(item.val, 0);
            html += `<div class="vault-cell locked${spCls}${jl}${bf}" data-vcell="${k}"${accent}>${art}<span class="orb-label-badge${tc}">${lbl}</span></div>`;
          } else {
            html += `<div class="vault-cell" data-vcell="${k}"><div class="vault-blank-glyph"></div></div>`;
          }
        }
      }
      dom.vaultOverlay.innerHTML = html;
    };

    renderBoard();
    await sleep(300);
    const cellH = getCellHeight();

    while (lives > 0 && Object.keys(locked).length < totalCells) {
      const cntNow = Object.keys(locked).length;
      const isSusp = lives === 1 || cntNow >= 18;
      dom.modeInfo.textContent = isSusp
        ? `FINAL SALVO! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to VICTORY GRAND!`
        : `Respins: ${lives}/${livesState.maxLives} · War Bonds & Naval Specials...`;

      const cellTasks = [];
      const newlyLocked = new Set();
      const boostedSet = new Set();
      const specialEvents = [];
      let specialMsg = null;

      for (let c = 0; c < 5; c++) {
        for (let r = 0; r < 4; r++) {
          const k = `${c},${r}`;
          if (locked[k]) continue;
          const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
          if (!cellEl) continue;

          const didHit = csprngInt(1000) < hitPermille;
          let item = null;
          if (didHit) {
            if (csprngInt(1000) < specialPermille) {
              const sp = E.drawEraHoldSpecial('wwii', livesState.maxLives < 5);
              const res = E.resolveEraHoldSpecial('wwii', sp, c, r, 5, 4, locked, stake, h, livesState, jp, state.progMults);
              item = res.item;
              if (item.tier) hitTiers.add(item.tier);
              for (const tk of res.targets) boostedSet.add(tk);
              specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
              specialMsg = res.hudMsg;
            } else {
              const p = E.drawEraOrbPrize('wwii', hasMastery());
              if (p.tier) hitTiers.add(p.tier);
              item = { val: getOrbCreditValue(p, stake), tier: p.tier, role: 'BOND', mod: null };
            }
            locked[k] = item;
            newlyLocked.add(k);
          }

          const fillerCnt = (isSusp ? 9 : 5) + c * 2;
          let trackHtml = '';
          if (didHit) {
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('wwii', item.specialId) : bondSvg;
            trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
          } else {
            trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
          }
          for (let f = 0; f < fillerCnt; f++) {
            trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? bondSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
          }
          cellEl.classList.toggle('vault-suspense', isSusp);
          cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
          const trackEl = cellEl.firstElementChild;
          const startY = -fillerCnt * cellH;
          trackEl.style.transform = `translateY(${Math.round(startY)}px)`;
          const durMs = ((isSusp ? 720 : 440) + c * 90 + r * 28) / (getMotorMult() * getBonusSpeed());
          cellTasks.push({ cellEl, trackEl, startY, durMs, progress: 0, stopped: false, didHit, col: c });
        }
      }

      await animateVaultTasks(cellTasks, isSusp);
      if (newlyLocked.size > 0) {
        lives = livesState.maxLives;
        sfx.win(specialMsg ? 1 : 0, newlyLocked.size + 1);
        triggerCabinetShake();
        if (specialMsg) dom.modeInfo.textContent = specialMsg;
      } else {
        lives--;
        if (isSusp) sfx.nearMissSigh();
        else sfx.reelStop(2, false);
      }
      renderBoard(newlyLocked, boostedSet);
      await animateHoldPostFx({ eraKey: 'wwii', locked, newlyLocked, boostedSet, cols: 5, rows: 4, hitTiers, specialEvents });
      dom.modeRight.textContent = `${Object.keys(locked).length} / 20 BONDS`;
      await sleep(Math.round(330 / (getMotorMult() * getBonusSpeed())));
    }

    let total = Object.values(locked).reduce((a, x) => a + x.val, 0);
    const lockedCnt = Object.keys(locked).length;
    const hitGrand = lockedCnt >= totalCells;
    if (hitGrand) {
      total = total * 1.5 + (jp.GRAND.seed + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale(eraId()) * stake;
      hitTiers.add('GRAND');
      showToast('20/20 VICTORY GRAND JACKPOT!', `1.5× Full Board + GRAND! Won +${fmtNum(total)} Wb!`);
    } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
      total *= 1.35;
    }
    for (const tier of hitTiers) state.progMults[tier] = 0;
    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    if (hitGrand) state.stats.grands++;
    advanceBounty('vaults', 1);

    const hit = recordPrestigeTierWin(total, { skipHistory: true });
    recordBigHit('bonus', hitGrand ? 'Battleship 20/20 GRAND' : 'Battleship Strike Hold & Spin', total);
    awardCredits(total, { popup: true, popupText: `BATTLESHIP +${fmtNum(total)}!`, popupCls: 'big' });
    animateWinCountUp(total, 680);
    sfx.win(2, runtime.hotStreak); spawnCoinShower(hitGrand ? 58 : 38);

    await showBonusTallyCard({
      kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'BATTLESHIP STRIKE COMPLETE',
      title: `${lockedCnt} GOLD WAR BONDS SECURED`,
      amountVal: total, currency: 'Wb', sub: 'Allied War Bonds added to your Operation Victory treasury!',
      btnText: 'COLLECT', autoMs: 2500, tierCls: hitGrand || hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
    });
    dom.vaultOverlay.classList.remove('active');
    checkAutoSmartStop('onBonus', `Battleship Strike completed (+${fmtNum(total)} Wb)!`);
    updateHud();
    return total;
  }

  async function runAirborneFreeSpins(stake, bonusSpins = 0, seedLocks = null, title = 'AIRBORNE ASSAULT FREE SPINS') {
    const h = eraHelpers();
    await playWwiiCabinetFx('airborne');

    if (state.fastBonusOn) {
      const res = E.simAirborneFsFast(LIVE_FS_STRIPS, h, stake, state.progMults, bonusSpins, seedLocks);
      state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
      advanceBounty('freeSpins', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', `${title} (${res.lockCount} Radar Locks)`, res.total);
      awardCredits(res.total, { popup: true, popupText: `AIRBORNE FS +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Airborne FS won +${fmtNum(res.total)} Wb!`);
      checkAutoSmartStop('onBonus', `Airborne FS completed (+${fmtNum(res.total)} Wb)!`);
      updateHud();
      return res.total;
    }

    let spinsLeft = h.baseFsSpins + bonusSpins;
    let totalSpins = spinsLeft;
    let radarLocks = seedLocks
      ? { ...seedLocks }
      : (h.volatility === 'extreme' ? { '1,1': 4, '2,2': 4, '3,1': 4 } : { '1,1': 2, '3,2': 2 });
    let totalBonusWin = 0;
    runtime.activeFeatureMask = BIT_B;
    updateVesselsUI();

    await showCabinetOverlay({
      kicker: 'AIRBORNE DROP ZONE CLEARED!', title,
      amount: `${spinsLeft} FREE SPINS`,
      sub: h.volatility === 'extreme' && !seedLocks
        ? 'OVERLORD HUNT BOOST: 3 Tactical Radar Crosshairs start pre-locked at 4× and upgrade up to 16× while Paratrooper Wilds drop!'
        : 'Tactical Radar Crosshairs STAY LOCKED and upgrade 2× → 4× → 8× → 16× while Paratrooper Wilds drop onto the grid!',
      btnText: 'LAUNCH AIRBORNE', autoMs: 2200, tierCls: 'tier-mega',
    });

    dom.modeBadge.className = 'mode-pill fs-pill';
    dom.modeBadge.textContent = 'AIRBORNE FS';

    let guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      const lockCnt = Object.keys(radarLocks).length;
      dom.modeInfo.textContent = `Spin ${guard} of ${totalSpins} · ${lockCnt}/7 Radar Locks · Bonus: ${fmtNum(totalBonusWin)} Wb`;
      dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${lockCnt} Locks`;

      const stops = sampleStops(LIVE_FS_STRIPS);
      const rawGrid = buildGrid(LIVE_FS_STRIPS, stops);
      const orbPrizes = {};
      if (hasP1()) {
        for (let c = 0; c < 5; c++) for (let r = 0; r < 4; r++) if (rawGrid[c][r] === 'BOND') orbPrizes[`${c},${r}`] = E.drawEraOrbPrize('wwii', hasMastery());
      }
      await animateReelsToTarget(LIVE_FS_STRIPS, stops, rawGrid, orbPrizes, h.wildMult, stake);

      const ev = E.evaluateWwiiGrid(rawGrid, h, h.bonusPayMult * 4.2, stake, { persistentLocks: radarLocks, isFs: true });
      radarLocks = ev.radarLocks;
      await animateWwiiTacticalReveal(ev, orbPrizes, h.wildMult, stake);
      runtime.currentGrid = ev.resolvedGrid.map((col) => [...col]);

      if (ev.totalWin > 0) {
        totalBonusWin += ev.totalWin;
        awardCredits(ev.totalWin, { popup: ev.totalWin >= stake * 15, popupCls: 'big' });
        dom.winTickerMsg.textContent = `AIRBORNE SPIN ${guard} OF ${totalSpins}: +${fmtNum(ev.totalWin)} Wb!`;
        await animateWinCountUp(ev.totalWin, 360);
      }
      if (ev.blitzCoords.length >= 3) {
        spinsLeft += 4; totalSpins += 4;
        sfx.vesselPop();
        showToast('AIRBORNE RETRIGGER!', '+4 Extra Airborne Assault Free Spins!');
      }
      if (hasP1() && ev.bondCoords.length >= 6) {
        totalBonusWin += await runBattleshipStrikeBonus(ev.bondCoords, stake);
        dom.modeBadge.className = 'mode-pill fs-pill';
        dom.modeBadge.textContent = 'AIRBORNE FS';
      }
      dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${Object.keys(radarLocks).length} Locks`;
      await sleep(Math.round(240 / getBonusSpeed()));
    }

    runtime.activeFeatureMask = 0;
    updateVesselsUI();
    resetBaseModeHeader();
    state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    const hit = recordPrestigeTierWin(totalBonusWin, { skipHistory: true });
    recordBigHit('bonus', `${title} (${Object.keys(radarLocks).length} Radar Locks)`, totalBonusWin);
    sfx.win(2, 4); spawnCoinShower(42);
    await showCabinetOverlay({
      kicker: hit ? `${hit.label} · ${hit.pct.toFixed(1)}% OF PRESTIGE GOAL` : 'AIRBORNE ASSAULT COMPLETE',
      title: `${Object.keys(radarLocks).length} RADAR CROSSHAIRS LOCKED`,
      amount: `+${fmtNum(totalBonusWin)} Wb`, sub: `Total War Bonds won across ${guard} Airborne Spins!`,
      btnText: 'COLLECT', autoMs: 2400, tierCls: hit?.tier === 'jackpot' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Airborne FS completed (+${fmtNum(totalBonusWin)} Wb)!`);
    updateHud();
    return totalBonusWin;
  }

  async function runConvoyEscortBonus(stake) {
    const h = eraHelpers();
    const jp = E.WWII_JACKPOTS;
    await playWwiiCabinetFx('convoy');

    if (state.fastBonusOn) {
      const res = E.simConvoyEscortFast(LIVE_FS_STRIPS, h, stake, state.progMults);
      if (res.tier !== 'SUPER_FS') state.progMults[res.tier] = 0;
      state.runFeats.convoys = (state.runFeats.convoys || 0) + 1;
      advanceBounty('convoys', 1);
      recordBigHit('bonus', `Convoy Escort · ${res.tier} (${res.ringMult}×)`, res.total);
      awardCredits(res.total, { popup: true, popupText: `CONVOY +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      sfx.win(2, 3);
      checkAutoSmartStop('onBonus', `Atlantic Convoy completed (+${fmtNum(res.total)} Wb)!`);
      updateHud();
      return res.total;
    }

    const ringMult = E.rollBonusRingMult();
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    const baseWaves = [20, 42, 82];
    const clearOdds = [74, 62, 46];
    let waveMult = 0, cleared = 0;

    await showBonusCurtain('ATLANTIC FLEET ESCORT · PRESTIGE III', 'NAVAL CONVOY SONAR WAVES', 'wwii');
    ensureMobilePlayForBonus('interactive', 'CONVOY ESCORT READY');
    runtime.overlayAllowBackdrop = false;
    dom.overlayCard.className = 'overlay-card tier-mega';
    dom.ovKicker.textContent = 'ATLANTIC FLEET ESCORT!';
    dom.ovTitle.textContent = 'NAVAL CONVOY SONAR WAVES';
    dom.ovAmount.style.display = 'none';
    dom.ovSub.textContent = 'Issue Fleet Orders across 3 Sonar Sectors for Massive War Bond Cargo & Fleet Jackpots (or Super Airborne FS)!';
    dom.ovBtn.style.display = 'none';
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

    dom.ovCustomArea.innerHTML = `
      <div class="stage-svg-box stage-wwii">
        <svg viewBox="0 0 360 112" class="stage-scene-svg">
          <rect x="0" y="0" width="360" height="112" fill="#071a18"/>
          <circle cx="180" cy="56" r="48" fill="none" stroke="rgba(120,245,168,0.22)" stroke-width="1.2"/>
          <circle cx="180" cy="56" r="28" fill="none" stroke="rgba(120,245,168,0.18)" stroke-width="1"/>
          <line x1="0" y1="56" x2="360" y2="56" stroke="rgba(120,245,168,0.14)"/>
          <line x1="120" y1="0" x2="120" y2="112" stroke="rgba(120,245,168,0.14)" stroke-dasharray="4 4"/>
          <line x1="240" y1="0" x2="240" y2="112" stroke="rgba(120,245,168,0.14)" stroke-dasharray="4 4"/>
          <g id="convoyShips" class="svg-racer-node" transform="translate(46, 56)">
            <polygon points="-22,6 18,6 26,-2 -18,-2" fill="#94a3b8" stroke="#8cf5a2" stroke-width="1.4"/>
            <rect x="-8" y="-10" width="12" height="8" fill="#cbd5e1"/>
            <line x1="-2" y1="-10" x2="-2" y2="-17" stroke="#8cf5a2" stroke-width="1.5"/>
          </g>
          <g id="convoySplash" opacity="0" transform="translate(180, 56)">
            <circle cx="0" cy="0" r="18" fill="none" stroke="#8cf5a2" stroke-width="2.5"/>
            <circle cx="0" cy="0" r="9" fill="rgba(140,245,162,0.35)"/>
          </g>
          <text x="328" y="22" text-anchor="middle" fill="#82d8ff" font-size="9" font-weight="800" font-family="monospace">PORT</text>
        </svg>
        <div class="joust-rounds-strip" style="margin-top:4px;">
          <div id="convoyW0" class="joust-rd-pill">SECTOR 1</div>
          <div id="convoyW1" class="joust-rd-pill">SECTOR 2</div>
          <div id="convoyW2" class="joust-rd-pill">SECTOR 3</div>
        </div>
      </div>
      <div id="convoyRingPill" class="ring-mult-pill locked">COMMAND RING: ${ringMult}× LOCKED!</div>
      <div id="convoyTacticRow" class="tactic-choice-row">
        <button class="tactic-btn" data-t="evade" type="button"><strong>ZIG-ZAG EVADE</strong><span>+14% Clear · 1.0×</span></button>
        <button class="tactic-btn" data-t="depth" type="button"><strong>DEPTH CHARGE</strong><span>Balanced · 1.4× Cargo</span></button>
        <button class="tactic-btn" data-t="flank" type="button"><strong>FLANK SPEED</strong><span>Risky · 1.85× Cargo</span></button>
      </div>
      <div id="convoyAutoHint" class="auto-pick-hint"></div>`;

    const tacticBtns = Array.from(dom.ovCustomArea.querySelectorAll('.tactic-btn'));
    const hintEl = $('convoyAutoHint');
    const shipNode = $('convoyShips'), splashNode = $('convoySplash');

    for (let w = 0; w < 3; w++) {
      dom.ovSub.textContent = `SONAR SECTOR ${w + 1} OF 3 — Issue your Escort Fleet Order!`;
      tacticBtns.forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
      const choice = await waitForInteractiveChoice(
        tacticBtns.map((el) => ({ el, value: el.dataset.t })),
        { defaultIndex: 1, hintEl, countdownMs: 1100 }
      );
      tacticBtns.forEach((b) => { b.disabled = true; if (b.dataset.t === choice) b.classList.add('picked'); });

      const oddsDelta = choice === 'evade' ? 14 : choice === 'flank' ? -6 : 4;
      const cargoScale = choice === 'flank' ? 1.85 : choice === 'depth' ? 1.40 : 1.0;
      const gain = Math.round(baseWaves[w] * cargoScale);
      waveMult += gain;
      const ok = csprngInt(100) < Math.min(94, Math.max(28, clearOdds[w] + oddsDelta));
      if (ok) cleared++;

      const sx = 110 + w * 98;
      if (shipNode) shipNode.setAttribute('transform', `translate(${sx}, 56)`);
      sfx.radarPing();
      await sleep(scaleBonusMs(260, 100));
      if (splashNode) {
        splashNode.setAttribute('transform', `translate(${sx + 16}, 56)`);
        splashNode.setAttribute('opacity', '1');
      }
      if (choice === 'depth') sfx.artillerySalvo();
      const pill = $(`convoyW${w}`);
      if (pill) {
        pill.className = `joust-rd-pill ${ok ? 'won' : 'lost'}`;
        pill.textContent = ok ? `S${w + 1} CLEAR +${gain}×` : `S${w + 1} +${gain}×`;
      }
      sfx.win(ok ? 1 : 0, w + 2);
      await sleep(scaleBonusMs(480, 180));
      if (splashNode) splashNode.setAttribute('opacity', '0');
    }

    const convoyCash = waveMult * h.bonusPayMult * ps * ringMult * stake;
    const superFs = cleared === 3 && csprngInt(100) < 25;
    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';

    state.runFeats.convoys = (state.runFeats.convoys || 0) + 1;
    advanceBounty('convoys', 1);

    if (superFs) {
      awardCredits(convoyCash, { popup: true });
      const fsWon = await runAirborneFreeSpins(stake, ringMult, { '1,1': 4, '2,2': 4, '3,1': 4 }, 'SUPER AIRBORNE FS (3× 4× LOCKS)');
      const tot = convoyCash + fsWon;
      recordBigHit('bonus', `Convoy Escort → Super Airborne FS`, tot);
      checkAutoSmartStop('onBonus', `Convoy + Super Airborne FS (+${fmtNum(tot)} Wb)!`);
      return tot;
    }

    const tier = cleared === 3 ? (csprngInt(100) < 12 ? 'GRAND' : 'MAJOR') : cleared === 2 ? (csprngInt(100) < 44 ? 'MAJOR' : 'MINOR') : cleared === 1 ? 'MINOR' : 'MINI';
    const jpWin = (jp[tier].seed + (state.progMults[tier] || 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
    state.progMults[tier] = 0;
    const total = convoyCash + jpWin;
    awardCredits(total, { popup: true, popupText: `CONVOY ${tier} +${fmtNum(total)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Convoy Escort · ${tier} (${ringMult}×)`, total);
    animateWinCountUp(total, 640);
    sfx.win(2, 4);
    await showBonusTallyCard({
      kicker: `${cleared}/3 SECTORS CLEARED · ${ringMult}× COMMAND RING`,
      title: `${tier} FLEET JACKPOT!`,
      amountVal: total, currency: 'Wb',
      sub: `Convoy Cargo (+${waveMult}×) & ${tier} Fleet Jackpot secured!`,
      tierCls: tier === 'GRAND' || tier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Atlantic Convoy completed (+${fmtNum(total)} Wb)!`);
    updateHud();
    return total;
  }

  async function runEnigmaCipherBonus(stake) {
    const h = eraHelpers();
    const jp = E.WWII_JACKPOTS;
    await playWwiiCabinetFx('enigma');

    if (state.fastBonusOn) {
      const res = E.simEnigmaCipherFast(h, stake, state.progMults);
      state.progMults[res.chestTier] = 0;
      state.runFeats.enigmas = (state.runFeats.enigmas || 0) + 1;
      recordBigHit('bonus', `Enigma Cipher + ${res.chestTier}`, res.total);
      awardCredits(res.total, { popup: true, popupText: `ENIGMA +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      sfx.win(2, 3);
      checkAutoSmartStop('onBonus', `Enigma Codebreaker completed (+${fmtNum(res.total)} Wb)!`);
      updateHud();
      return res.total;
    }

    const ps = (h.payShare || 1) * (h.p4Scale || 1);
    let total = 0, intelSum = 0;
    let wonTier = 'MINOR';
    const word = ['V', 'I', 'C', 'T', 'O', 'R', 'Y'];
    const rotorLetters = ['A', 'M', 'Z'];
    const rotorLocked = [false, false, false];

    await showBonusCurtain('BLETCHLEY PARK · PRESTIGE IV', 'ENIGMA 3-ROTOR MACHINE', 'wwii');
    ensureMobilePlayForBonus('interactive', 'ENIGMA MACHINE READY');
    runtime.overlayAllowBackdrop = false;
    dom.overlayCard.className = 'overlay-card tier-mega';
    dom.ovKicker.textContent = 'BLETCHLEY PARK · INTERACTIVE ENIGMA';
    dom.ovTitle.textContent = 'SPIN ALL 3 BRASS ROTORS!';
    dom.ovBtn.style.display = 'none';
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

    for (let step = 0; step < 3; step++) {
      const litCount = step === 0 ? 0 : step === 1 ? 2 : 5;
      dom.ovAmount.style.display = 'block';
      dom.ovAmount.textContent = total > 0 ? `+${fmtNum(total)} Wb` : `ROTOR ${step + 1} OF 3 READY`;
      dom.ovSub.textContent = 'Click any unlocked Brass Rotor drum to spin its cipher teeth & illuminate the ULTRA Victory Lampboard!';
      dom.ovCustomArea.innerHTML = `
        <div class="enigma-machine-chassis">
          <div class="enigma-lampboard">${word.map((ch, idx) => `<span class="enigma-lamp${idx < litCount ? ' lit' : ''}">${ch}</span>`).join('')}</div>
          <div class="enigma-rotors-row">
            ${[0, 1, 2].map((rIdx) => `
              <button class="enigma-rotor-btn${rotorLocked[rIdx] ? ' locked' : ''}" data-enigma-rotor="${rIdx}" type="button" ${rotorLocked[rIdx] ? 'disabled' : ''}>
                <span class="rotor-lbl">ROTOR ${['I', 'II', 'III'][rIdx]}</span>
                <span id="enigmaDrum${rIdx}" class="rotor-window">${rotorLetters[rIdx]}</span>
                <span class="rotor-sub">${rotorLocked[rIdx] ? 'DECODED ✓' : 'SPIN DRUM'}</span>
              </button>`).join('')}
          </div>
        </div>
        <div id="enigmaAutoHint" class="auto-pick-hint"></div>`;

      const openBtns = Array.from(dom.ovCustomArea.querySelectorAll('[data-enigma-rotor]:not([disabled])'));
      const pickRotor = await waitForInteractiveChoice(
        openBtns.map((el) => ({ el, value: Number(el.dataset.enigmaRotor) })),
        { defaultIndex: 0, hintEl: $('enigmaAutoHint'), countdownMs: 1100 }
      );
      openBtns.forEach((b) => { b.disabled = true; });
      const drumEl = $(`enigmaDrum${pickRotor}`);
      const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      for (let t = 0; t < 5; t++) {
        sfx.enigmaClack();
        if (drumEl) drumEl.textContent = alpha[csprngInt(26)];
        await sleep(scaleBonusMs(70, 35));
      }
      rotorLetters[pickRotor] = ['V', 'U', 'W'][pickRotor];
      if (drumEl) drumEl.textContent = rotorLetters[pickRotor];
      rotorLocked[pickRotor] = true;
      const m = 36 + csprngInt(56);
      intelSum += m;
      total += m * h.bonusPayMult * ps * stake;
      sfx.enigmaKey(); triggerHaptic(16);
      dom.ovAmount.textContent = `+${fmtNum(total)} Wb (+${m}×)`;
      await sleep(scaleBonusMs(420, 150));
    }

    const r = csprngInt(100);
    wonTier = r < 20 ? 'MINI' : r < 62 ? 'MINOR' : r < 90 ? 'MAJOR' : 'GRAND';
    const jpWin = (jp[wonTier].seed + (state.progMults[wonTier] || 0)) * h.jackpotMult * 2.1 * stake;
    state.progMults[wonTier] = 0;
    total += jpWin;
    sfx.radarPing(); sfx.win(2, 4); triggerCabinetShake();

    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';

    state.runFeats.enigmas = (state.runFeats.enigmas || 0) + 1;
    awardCredits(total, { popup: true, popupText: `ENIGMA ${wonTier} +${fmtNum(total)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Enigma Cipher + ${wonTier}`, total);
    animateWinCountUp(total, 650);
    await showBonusTallyCard({
      kicker: `VICTORY CIPHER DECODED · ${intelSum}× ULTRA INTEL`,
      title: `${wonTier} SUPREME COMMAND JACKPOT!`,
      amountVal: total, currency: 'Wb',
      sub: `3 Enigma Rotors + 2.1× ${wonTier} Allied Jackpot added to your treasury!`,
      tierCls: wonTier === 'GRAND' || wonTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Enigma Codebreaker completed (+${fmtNum(total)} Wb)!`);
    updateHud();
    return total;
  }

  /* =========================================================================
     9G. ERA VIII: SPACE AGE BONUSES (LUNAR LANDING, ORBITAL FS, ASCENT & DESCENT)
     ========================================================================= */
  async function playApolloCabinetFx(kind) {
    if (document.hidden || !dom.cabinetEventFx) return;
    ensureMobilePlayForBonus('bonus', 'APOLLO MISSION IGNITION');
    const durMs = scaleBonusMs(state.fastBonusOn ? 460 : (rootState.lowFx ? 440 : 980), 300);
    const durSec = (durMs / 1000).toFixed(2);
    let inner = '';
    if (kind === 'lunar' || kind === 'ascent') {
      inner = `<div class="apollo-ignition-plume" style="--fx-dur:${durSec}s;"></div><div class="bifrost-ring" style="--ring-d:0.06s;"></div><div class="bifrost-ring" style="--ring-d:0.20s;"></div>`;
      sfx.rocketRumble();
    } else if (kind === 'orbital') {
      inner = `<div class="apollo-ignition-plume" style="--fx-dur:${durSec}s;"></div><div class="bifrost-ring" style="--ring-d:0.04s;"></div>`;
      sfx.telemetryBeep(); sfx.laserZap();
    } else {
      inner = `<div class="bifrost-ring" style="--ring-d:0.04s;"></div><div class="bifrost-ring" style="--ring-d:0.16s;"></div>`;
      sfx.telemetryBeep(); sfx.rocketRumble();
    }
    dom.cabinetEventFx.innerHTML = inner;
    dom.cabinetEventFx.className = 'cabinet-event-fx fx-active';
    triggerCabinetShake(); triggerHaptic([26, 40, 34]);
    await sleep(durMs);
    dom.cabinetEventFx.className = 'cabinet-event-fx';
    dom.cabinetEventFx.innerHTML = '';
  }

  async function runLunarLandingBonus(initCoords, stake) {
    const h = eraHelpers();
    const jp = E.APOLLO_JACKPOTS;
    await playApolloCabinetFx('lunar');

    if (state.fastBonusOn) {
      const res = E.simLunarLandingFast(initCoords.length, h, stake, state.progMults);
      if (res.isGrand) { state.progMults.GRAND = 0; state.stats.grands++; }
      state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
      advanceBounty('vaults', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit(res.isGrand ? 'jackpot' : 'bonus', res.isGrand ? 'Lunar Landing GRAND!' : `Lunar Landing (${res.lockedCount}/20)`, res.total);
      awardCredits(res.total, { popup: true, popupText: `LUNAR PODS +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Lunar Landing won +${fmtNum(res.total)} Lc!`);
      checkAutoSmartStop('onBonus', `Lunar Landing completed (+${fmtNum(res.total)} Lc)!`);
      updateHud();
      return res.total;
    }

    const totalCells = 20;
    const locked = {};
    const hitTiers = new Set();
    for (const pt of initCoords) {
      let row = pt.row;
      if (row >= 4 || locked[`${pt.col},${row}`]) {
        row = -1;
        for (let rr = 0; rr < 4; rr++) {
          if (!locked[`${pt.col},${rr}`]) { row = rr; break; }
        }
        if (row < 0) {
          outer: for (let cc = 0; cc < 5; cc++) {
            for (let rr = 0; rr < 4; rr++) {
              if (!locked[`${cc},${rr}`]) { locked[`${cc},${rr}`] = null; pt.col = cc; row = rr; break outer; }
            }
          }
        }
      }
      if (row < 0) continue;
      const p = E.drawEraOrbPrize('apollo', hasMastery());
      if (p.tier) hitTiers.add(p.tier);
      locked[`${pt.col},${row}`] = { val: getOrbCreditValue(p, stake), tier: p.tier, role: 'POD', mod: null };
    }

    const livesState = { maxLives: h.holdStartLives };
    let lives = livesState.maxLives;
    const hitPermille = Math.min(190, h.holdHitPermille + 12 + (isPatronActiveKind('holdBoost') ? 25 : 0));
    const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);

    const podSvg = E.getEraSymbolSVG('apollo', 'LUNAR_POD');

    const renderBoard = (newSet = null, boostSet = null) => {
      let html = '';
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 5; c++) {
          const k = `${c},${r}`, item = locked[k];
          if (item) {
            const spCls = item.specialId ? ' era-special-orb' : '';
            const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('apollo', item.specialId) : podSvg;
            const tag = item.tier || fmtNum(item.val, 0);
            const bCls = boostSet && boostSet.has(k) ? ' mod-boost-flash' : '';
            html += `<div class="vault-cell locked${newSet && newSet.has(k) ? ' just-locked' : ''}${spCls}${bCls}" data-vcell="${k}"${accent}>${art}<span class="orb-label-badge${tc}">${tag}</span></div>`;
          } else {
            html += `<div class="vault-cell" data-vcell="${k}"></div>`;
          }
        }
      }
      dom.vaultOverlay.innerHTML = html;
    };

    dom.vaultOverlay.classList.add('active');
    renderBoard();
    dom.modeBadge.className = 'mode-pill vault-pill';
    dom.modeBadge.textContent = 'LUNAR LANDING';
    await showCabinetOverlay({
      kicker: 'TRANQUILITY BASE TOUCHDOWN!', title: 'LUNAR LANDING HOLD & SPIN',
      amount: `${initCoords.length} / 20 PODS LOCKED`,
      sub: 'Saturn Thruster, Docking Module, Solar Array, Orbital Beacon & Lunar Monolith · Fill 20/20 for APOLLO GRAND!',
      btnText: 'BEGIN LANDING', autoMs: 2200, tierCls: 'tier-mega',
    });

    const cellH = Math.max(46, Math.round(getCellHeight() * 0.96));
    let guard = 0;
    while (lives > 0 && Object.keys(locked).length < totalCells && guard < 120) {
      guard++;
      const cntNow = Object.keys(locked).length;
      const isSusp = lives === 1 || cntNow >= 18;
      dom.modeInfo.textContent = isSusp
        ? `FINAL BURN! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left to APOLLO GRAND!`
        : `Respins: ${lives}/${livesState.maxLives} · Lunar Pods & Apollo Specials...`;

      const cellTasks = [];
      const newlyLocked = new Set();
      const boostedSet = new Set();
      const specialEvents = [];
      let specialMsg = null;

      for (let c = 0; c < 5; c++) {
        for (let r = 0; r < 4; r++) {
          const k = `${c},${r}`;
          if (locked[k]) continue;
          const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
          if (!cellEl) continue;

          const didHit = csprngInt(1000) < hitPermille;
          let item = null;
          if (didHit) {
            if (csprngInt(1000) < specialPermille) {
              const sp = E.drawEraHoldSpecial('apollo', livesState.maxLives < 5);
              const res = E.resolveEraHoldSpecial('apollo', sp, c, r, 5, 4, locked, stake, h, livesState, jp, state.progMults);
              item = res.item;
              if (item.tier) hitTiers.add(item.tier);
              for (const tk of res.targets) boostedSet.add(tk);
              specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets, beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
              specialMsg = res.hudMsg;
            } else {
              const p = E.drawEraOrbPrize('apollo', hasMastery());
              if (p.tier) hitTiers.add(p.tier);
              item = { val: getOrbCreditValue(p, stake), tier: p.tier, role: 'POD', mod: null };
            }
            locked[k] = item;
            newlyLocked.add(k);
          }

          const fillerCnt = (isSusp ? 9 : 5) + c * 2;
          let trackHtml = '';
          if (didHit) {
            const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
            const art = item.specialId ? E.getEraHoldSpecialSVG('apollo', item.specialId) : podSvg;
            trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
          } else {
            trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
          }
          for (let f = 0; f < fillerCnt; f++) {
            trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? podSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
          }
          cellEl.classList.toggle('vault-suspense', isSusp);
          cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
          const trackEl = cellEl.firstElementChild;
          const startY = -fillerCnt * cellH;
          trackEl.style.transform = `translateY(${Math.round(startY)}px)`;
          const durMs = ((isSusp ? 720 : 440) + c * 90 + r * 28) / (getMotorMult() * getBonusSpeed());
          cellTasks.push({ cellEl, trackEl, startY, durMs, progress: 0, stopped: false, didHit, col: c });
        }
      }

      await animateVaultTasks(cellTasks, isSusp);
      if (newlyLocked.size > 0) {
        lives = livesState.maxLives;
        sfx.win(specialMsg ? 1 : 0, newlyLocked.size + 1);
        triggerCabinetShake();
        if (specialMsg) dom.modeInfo.textContent = specialMsg;
      } else {
        lives--;
        if (isSusp) sfx.nearMissSigh();
        else sfx.reelStop(2, false);
      }
      renderBoard(newlyLocked, boostedSet);
      await animateHoldPostFx({ eraKey: 'apollo', locked, newlyLocked, boostedSet, cols: 5, rows: 4, hitTiers, specialEvents });
      let runSum = 0;
      for (const v of Object.values(locked)) runSum += v.val;
      dom.modeRight.textContent = `${Object.keys(locked).length}/20 · ${fmtNum(runSum)} Lc`;
      await sleep(scaleBonusMs(isSusp ? 340 : 210, 95));
    }

    let total = 0;
    for (const v of Object.values(locked)) total += v.val;
    const lockedCnt = Object.keys(locked).length;
    const isGrand = lockedCnt >= totalCells;
    if (isGrand) {
      total = total * 1.5 + (jp.GRAND.seed + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale('apollo') * stake;
      state.progMults.GRAND = 0;
      state.stats.grands++;
    } else if (lockedCnt >= Math.ceil(totalCells * 0.75)) {
      total *= 1.35;
    }
    for (const t of hitTiers) state.progMults[t] = 0;

    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    advanceBounty('vaults', 1);
    awardCredits(total, { popup: true, popupText: isGrand ? `APOLLO GRAND +${fmtNum(total)}!` : `LUNAR LANDING +${fmtNum(total)}!`, popupCls: 'big' });
    recordBigHit(isGrand ? 'jackpot' : 'bonus', isGrand ? 'Lunar Landing GRAND!' : `Lunar Landing (${Object.keys(locked).length}/20)`, total);
    animateWinCountUp(total, 720);
    sfx.win(2, 4); spawnCoinShower(isGrand ? 58 : 34); triggerCabinetShake();
    await showBonusTallyCard({
      kicker: isGrand ? '20 / 20 TRANQUILITY GRAND!' : 'LUNAR LANDING COMPLETE',
      title: isGrand ? 'APOLLO GRAND JACKPOT!' : `${Object.keys(locked).length} LUNAR PODS SECURED!`,
      amountVal: total, currency: 'Lc',
      sub: 'All Lunar Pods, Thruster boosts & Docking collections credited!',
      btnText: 'COLLECT', autoMs: 2500, tierCls: isGrand ? 'tier-jackpot' : 'tier-mega',
    });
    dom.vaultOverlay.classList.remove('active');
    checkAutoSmartStop('onBonus', `Lunar Landing completed (+${fmtNum(total)} Lc)!`);
    updateHud();
    return total;
  }

  async function runApolloOrbitalFreeSpins(stake, bonusSpins = 0, seedSplits = null, startMult = 1, title = 'APOLLO ORBITAL FREE SPINS') {
    const h = eraHelpers();
    await playApolloCabinetFx('orbital');

    if (state.fastBonusOn) {
      const res = E.simApolloOrbitalFsFast(LIVE_FS_STRIPS, h, stake, state.progMults, bonusSpins, seedSplits, startMult);
      state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
      advanceBounty('freeSpins', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', `${title} (${res.missionMult}× Mult)`, res.total);
      awardCredits(res.total, { popup: true, popupText: `ORBITAL FS +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Apollo Orbital FS won +${fmtNum(res.total)} Lc!`);
      checkAutoSmartStop('onBonus', `Apollo Orbital FS completed (+${fmtNum(res.total)} Lc)!`);
      updateHud();
      return res.total;
    }

    let spinsLeft = h.baseFsSpins + bonusSpins;
    let totalSpins = spinsLeft;
    let lockedSplits = seedSplits ? { ...seedSplits } : (h.volatility === 'extreme' ? { 1: 3, 3: 3 } : {});
    let missionMult = Math.max(h.volatility === 'extreme' ? 3 : 1, startMult);
    let totalBonusWin = 0;
    runtime.activeFeatureMask = BIT_B;
    updateVesselsUI();

    await showCabinetOverlay({
      kicker: 'TRANSLUNAR ORBIT ACHIEVED!', title,
      amount: `${spinsLeft} FREE SPINS`,
      sub: h.volatility === 'extreme' && !seedSplits
        ? `DEEP SPACE HUNT BOOST: Reels 2 & 4 start PRE-LOCKED at 3× Split Ways + ${missionMult}× persistent Mission Mult!`
        : `Split-Boosters STAY LOCKED on reels (up to 16,807+ Ways) & every Orbital Wild climbs your never-resetting Mission Mult (starts ${missionMult}×)!`,
      btnText: 'ENTER ORBIT', autoMs: 2200, tierCls: 'tier-mega',
    });

    dom.modeBadge.className = 'mode-pill fs-pill';
    dom.modeBadge.textContent = 'ORBITAL FS';
    showCascadeMultPill(missionMult, 'MISSION');

    let guard = 0;
    while (spinsLeft > 0 && guard < 120) {
      spinsLeft--; guard++;
      const lockedCnt = Object.keys(lockedSplits).length;
      dom.modeInfo.textContent = `Spin ${guard} of ${totalSpins} · ${lockedCnt}/5 Split Reels · Mission ${missionMult}× · Bonus: ${fmtNum(totalBonusWin)} Lc`;
      dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${missionMult}×`;

      const stops = sampleStops(LIVE_FS_STRIPS);
      const rawGrid = LIVE_FS_STRIPS.map((st, c) => {
        const L = st.length, s = stops[c];
        const colRows = 4 + ((lockedSplits[c] >= 2) ? (lockedSplits[c] - 1) : 0);
        const col = new Array(colRows);
        for (let r = 0; r < colRows; r++) col[r] = st[(s + r) % L];
        return col;
      });
      const orbPrizes = {};
      if (hasP1()) {
        for (let c = 0; c < 5; c++) for (let r = 0; r < rawGrid[c].length; r++) if (rawGrid[c][r] === 'LUNAR_POD') orbPrizes[`${c},${r}`] = E.drawEraOrbPrize('apollo', hasMastery());
      }
      await animateReelsToTarget(LIVE_FS_STRIPS, stops, rawGrid, orbPrizes, h.wildMult, stake, { lockedSplits });

      const prevLockedSplits = { ...lockedSplits };
      const ev = E.evaluateApolloGrid(rawGrid, h, h.bonusPayMult * 0.68 * missionMult, stake, { lockedSplits, isFs: true });
      lockedSplits = ev.lockedSplits;
      if (ev.orbitalWildCount > 0) {
        missionMult = Math.min(10, missionMult + 1);
        showCascadeMultPill(missionMult, 'MISSION');
      }
      await animateApolloReveal(ev, orbPrizes, h.wildMult, stake, lockedSplits, rawGrid, prevLockedSplits);
      runtime.currentGrid = ev.resolvedGrid.map((col, c) => {
        const flat = [];
        for (let r = 0; r < col.length; r++) {
          const cnt = ev.splitMap[`${c},${r}`]?.factor || 1;
          for (let cp = 0; cp < cnt; cp++) flat.push(col[r]);
        }
        return flat;
      });

      if (ev.totalWin > 0) {
        totalBonusWin += ev.totalWin;
        awardCredits(ev.totalWin, { popup: true, popupCls: ev.totalWin >= stake * 30 ? 'big' : '' });
        dom.winTickerMsg.textContent = `ORBITAL FS (${ev.totalWays.toLocaleString()} WAYS · ${missionMult}×): +${fmtNum(ev.totalWin)} Lc!`;
        sfx.win(ev.totalWin >= stake * 25 ? 1 : 0, Math.min(8, missionMult));
        await animateWinCountUp(ev.totalWin, 340);
      }
      if (ev.orbitCoords.length >= 3) {
        spinsLeft += 4; totalSpins += 4;
        sfx.telemetryBeep();
        showToast('ORBITAL RETRIGGER!', '+4 Extra Apollo Orbital Free Spins!');
      }
      if (hasP1() && ev.podCoords.length >= 6) {
        totalBonusWin += await runLunarLandingBonus(ev.podCoords, stake);
        dom.modeBadge.className = 'mode-pill fs-pill';
        dom.modeBadge.textContent = 'ORBITAL FS';
      }
      dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${missionMult}×`;
      await sleep(scaleBonusMs(240, 100));
    }

    for (let c = 0; c < 5; c++) if (dom.reelCols[c]) dom.reelCols[c].classList.remove('split-reel-locked');
    runtime.currentGrid = runtime.currentGrid.map((col) => col.slice(0, 4));
    hideCascadeMultPill();
    runtime.activeFeatureMask = 0;
    updateVesselsUI();
    state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    recordBigHit('bonus', `${title} (${missionMult}× Mission)`, totalBonusWin);
    sfx.win(2, 4); spawnCoinShower(42); triggerCabinetShake();
    await showCabinetOverlay({
      kicker: `ORBITAL MISSION COMPLETE · ${missionMult}× MULT`,
      title: 'APOLLO ORBITAL TOTAL!',
      amount: `+${fmtNum(totalBonusWin)} Lc`,
      sub: `${guard} Free Spins · ${Object.keys(lockedSplits).length}/5 Split Reels locked!`,
      btnText: 'COLLECT', autoMs: 2200, tierCls: 'tier-mega',
    });
    await maybeCelebrateTieredWin(totalBonusWin);
    checkAutoSmartStop('onBonus', `Apollo Orbital FS completed (+${fmtNum(totalBonusWin)} Lc)!`);
    updateHud();
    return totalBonusWin;
  }

  async function runRocketAscentBonus(stake) {
    const h = eraHelpers();
    const jp = E.APOLLO_JACKPOTS;
    await playApolloCabinetFx('ascent');

    if (state.fastBonusOn) {
      const res = E.simRocketAscentFast(LIVE_FS_STRIPS, h, stake, state.progMults);
      if (res.tier !== 'SUPER_FS' && jp[res.tier]) state.progMults[res.tier] = 0;
      state.runFeats.ascents = (state.runFeats.ascents || 0) + 1;
      advanceBounty('ascents', 1);
      recordBigHit('bonus', `Rocket Ascent · ${res.tier} (${res.ringMult}×)`, res.total);
      awardCredits(res.total, { popup: true, popupText: `ASCENT +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      sfx.win(2, 3);
      checkAutoSmartStop('onBonus', `3-Stage Rocket Ascent completed (+${fmtNum(res.total)} Lc)!`);
      updateHud();
      return res.total;
    }

    const ringMult = E.rollBonusRingMult();
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    const baseStages = [24, 50, 96];
    const clearOdds = [76, 64, 48];
    const stageNames = ['STAGE I · LIFTOFF', 'STAGE II · STRATOSPHERE', 'STAGE III · LUNAR ORBIT'];
    const alts = ['68 KM', '185 KM', '384,400 KM'];
    let stageMult = 0, cleared = 0;

    await showBonusCurtain('SATURN V COUNTDOWN · PRESTIGE III', '3-STAGE ROCKET ASCENT', 'apollo');
    ensureMobilePlayForBonus('interactive', 'ROCKET ASCENT READY');
    runtime.overlayAllowBackdrop = false;
    dom.overlayCard.className = 'overlay-card tier-mega';
    dom.ovKicker.textContent = 'SATURN V COUNTDOWN: T-MINUS ZERO!';
    dom.ovTitle.textContent = '3-STAGE ROCKET ASCENT';
    dom.ovAmount.style.display = 'none';
    dom.ovSub.textContent = 'Command Saturn V thrust vectors across Liftoff → Stratosphere → Lunar Orbit for Cosmic Jackpots or Super Orbital FS!';
    dom.ovBtn.style.display = 'none';
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

    dom.ovCustomArea.innerHTML = `
      <div class="stage-svg-box stage-apollo">
        <svg viewBox="0 0 360 120" class="stage-scene-svg">
          <rect x="0" y="0" width="360" height="120" fill="#060d1c"/>
          <circle cx="310" cy="30" r="18" fill="#cbd5e1" stroke="#ffe484" stroke-width="1.5"/>
          <circle cx="304" cy="26" r="4" fill="#94a3b8"/><circle cx="316" cy="34" r="3" fill="#94a3b8"/>
          <circle cx="48" cy="22" r="1.4" fill="#fff"/><circle cx="135" cy="18" r="1.5" fill="#9ef0ff"/><circle cx="218" cy="28" r="1.2" fill="#fff"/>
          <path d="M 38 96 Q 175 80 302 36" fill="none" stroke="rgba(120,232,255,0.28)" stroke-width="1.6" stroke-dasharray="5 5"/>
          <g id="ascentRocket" class="svg-racer-node" transform="translate(46, 94) rotate(56)">
            <polygon points="0,-16 6,-4 6,12 -6,12 -6,-4" fill="#f1f5f9" stroke="#38bdf8" stroke-width="1.2"/>
            <polygon points="-6,6 -11,14 -6,12" fill="#ef4444"/><polygon points="6,6 11,14 6,12" fill="#ef4444"/>
            <polygon id="ascentFlame" points="-4,12 4,12 0,28" fill="#ffb703" opacity="0.9"/>
          </g>
          <text id="ascentAlt" x="14" y="18" fill="#82ffbe" font-size="9.5" font-weight="800" font-family="monospace">ALT: 0 KM</text>
        </svg>
        <div class="joust-rounds-strip" style="margin-top:4px;">
          <div id="ascentS0" class="joust-rd-pill">STAGE I</div>
          <div id="ascentS1" class="joust-rd-pill">STAGE II</div>
          <div id="ascentS2" class="joust-rd-pill">STAGE III</div>
        </div>
      </div>
      <div id="ascentRingPill" class="ring-mult-pill locked">THRUST RING: ${ringMult}× LOCKED!</div>
      <div id="ascentTacticRow" class="tactic-choice-row">
        <button class="tactic-btn" data-t="nom" type="button"><strong>NOMINAL BURN</strong><span>+14% Clear · 1.0×</span></button>
        <button class="tactic-btn" data-t="over" type="button"><strong>OVERTHRUST</strong><span>Balanced · 1.45× Boost</span></button>
        <button class="tactic-btn" data-t="maxq" type="button"><strong>MAX-Q SLINGSHOT</strong><span>Risky · 1.9× Telemetry</span></button>
      </div>
      <div id="ascentAutoHint" class="auto-pick-hint"></div>`;

    const tacticBtns = Array.from(dom.ovCustomArea.querySelectorAll('.tactic-btn'));
    const hintEl = $('ascentAutoHint');
    const rocketNode = $('ascentRocket'), altEl = $('ascentAlt');
    const coords = [[124, 78, 62], [212, 58, 68], [286, 38, 72]];

    for (let s = 0; s < 3; s++) {
      dom.ovSub.textContent = `${stageNames[s]} — Issue Houston Flight Vector!`;
      tacticBtns.forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
      const choice = await waitForInteractiveChoice(
        tacticBtns.map((el) => ({ el, value: el.dataset.t })),
        { defaultIndex: 1, hintEl, countdownMs: 1100 }
      );
      tacticBtns.forEach((b) => { b.disabled = true; if (b.dataset.t === choice) b.classList.add('picked'); });

      const oddsDelta = choice === 'nom' ? 14 : choice === 'maxq' ? -6 : 4;
      const multScale = choice === 'maxq' ? 1.90 : choice === 'over' ? 1.45 : 1.0;
      const gain = Math.round(baseStages[s] * multScale);
      stageMult += gain;
      const ok = csprngInt(100) < Math.min(94, Math.max(28, clearOdds[s] + oddsDelta));
      if (ok) cleared++;

      const [rx, ry, rot] = coords[s];
      if (rocketNode) rocketNode.setAttribute('transform', `translate(${rx}, ${ry}) rotate(${rot})`);
      if (altEl) altEl.textContent = `ALT: ${alts[s]}`;
      const pill = $(`ascentS${s}`);
      if (pill) {
        pill.className = `joust-rd-pill ${ok ? 'won' : 'lost'}`;
        pill.textContent = ok ? `STG ${s + 1} GO +${gain}×` : `STG ${s + 1} +${gain}×`;
      }
      sfx.rocketRumble();
      await sleep(scaleBonusMs(560, 200));
    }

    const ascentCash = stageMult * h.bonusPayMult * ps * ringMult * stake;
    const superFs = cleared === 3 && csprngInt(100) < 25;
    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';

    state.runFeats.ascents = (state.runFeats.ascents || 0) + 1;
    advanceBounty('ascents', 1);

    if (superFs) {
      awardCredits(ascentCash, { popup: true });
      const fsWon = await runApolloOrbitalFreeSpins(stake, ringMult, { 1: 3, 3: 3 }, 3, 'SUPER APOLLO ORBITAL FS (2× 3× SPLITS · 3× START)');
      const tot = ascentCash + fsWon;
      recordBigHit('bonus', `Rocket Ascent → Super Orbital FS`, tot);
      checkAutoSmartStop('onBonus', `Rocket Ascent + Super Orbital FS (+${fmtNum(tot)} Lc)!`);
      return tot;
    }

    const tier = cleared === 3 ? (csprngInt(100) < 12 ? 'GRAND' : 'MAJOR') : cleared === 2 ? (csprngInt(100) < 46 ? 'MAJOR' : 'MINOR') : cleared === 1 ? 'MINOR' : 'MINI';
    const jpWin = (jp[tier].seed + (state.progMults[tier] || 0)) * h.jackpotMult * (tier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
    state.progMults[tier] = 0;
    const total = ascentCash + jpWin;
    awardCredits(total, { popup: true, popupText: `ASCENT ${tier} +${fmtNum(total)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Rocket Ascent · ${tier} (${ringMult}×)`, total);
    animateWinCountUp(total, 640);
    sfx.win(2, 4);
    await showBonusTallyCard({
      kicker: `${cleared}/3 STAGES NOMINAL · ${ringMult}× THRUST RING`,
      title: `${tier} MISSION JACKPOT!`,
      amountVal: total, currency: 'Lc',
      sub: `Saturn V Telemetry (+${stageMult}×) & ${tier} Cosmic Jackpot secured!`,
      tierCls: tier === 'GRAND' || tier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `3-Stage Rocket Ascent completed (+${fmtNum(total)} Lc)!`);
    updateHud();
    return total;
  }

  async function runEagleDescentBonus(stake) {
    const h = eraHelpers();
    const jp = E.APOLLO_JACKPOTS;
    await playApolloCabinetFx('descent');

    if (state.fastBonusOn) {
      const res = E.simEagleDescentFast(h, stake, state.progMults);
      state.progMults[res.chestTier] = 0;
      state.runFeats.descents = (state.runFeats.descents || 0) + 1;
      recordBigHit('bonus', `Eagle Descent + ${res.chestTier}`, res.total);
      awardCredits(res.total, { popup: true, popupText: `EAGLE LANDED +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      sfx.win(2, 3);
      checkAutoSmartStop('onBonus', `Eagle Lunar Descent completed (+${fmtNum(res.total)} Lc)!`);
      updateHud();
      return res.total;
    }

    const ps = (h.payShare || 1) * (h.p4Scale || 1);
    let total = 0, burnMultSum = 0, perfectBurns = 0;
    let wonTier = 'MINOR';
    const alts = ['50,000 FT', '12,000 FT', '400 FT', '0 FT · CONTACT LIGHT'];
    const phaseNames = ['RETRO-BURN', 'HOVER ALIGN', 'FINAL TOUCHDOWN'];
    const landerYs = [22, 46, 72, 92];

    await showBonusCurtain('SEA OF TRANQUILITY · PRESTIGE IV', 'EAGLE LUNAR LANDING', 'apollo');
    ensureMobilePlayForBonus('interactive', 'EAGLE LANDING READY');
    runtime.overlayAllowBackdrop = false;
    dom.overlayCard.className = 'overlay-card tier-reveal';
    dom.ovBtn.style.display = 'none';
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');

    dom.ovCustomArea.innerHTML = `
      <div class="stage-svg-box stage-apollo">
        <svg viewBox="0 0 360 124" class="stage-scene-svg">
          <rect x="0" y="0" width="360" height="124" fill="#050b17"/>
          <circle cx="42" cy="18" r="1.4" fill="#fff"/><circle cx="110" cy="24" r="1.3" fill="#8cf8ff"/><circle cx="268" cy="16" r="1.6" fill="#fff"/><circle cx="320" cy="30" r="1.2" fill="#ffe484"/>
          <path d="M0,104 Q90,94 180,104 Q270,112 360,100 L360,124 L0,124 Z" fill="#475569" stroke="#94a3b8" stroke-width="1.4"/>
          <ellipse cx="180" cy="108" rx="34" ry="5" fill="#1e293b" stroke="#5cf5a4" stroke-width="1.5" stroke-dasharray="4 3"/>
          <g id="eagleDust" opacity="0" transform="translate(180, 106)">
            <ellipse cx="-24" cy="0" rx="16" ry="5" fill="#cbd5e1" opacity="0.65"/>
            <ellipse cx="24" cy="0" rx="16" ry="5" fill="#cbd5e1" opacity="0.65"/>
          </g>
          <g id="eagleLanderNode" class="svg-racer-node" transform="translate(180, 22)">
            <polygon id="eaglePlume" points="-5,12 5,12 0,28" fill="#ffb703" opacity="0"/>
            <line x1="-12" y1="8" x2="-18" y2="17" stroke="#e2e8f0" stroke-width="1.8"/>
            <line x1="12" y1="8" x2="18" y2="17" stroke="#e2e8f0" stroke-width="1.8"/>
            <rect x="-12" y="1" width="24" height="9" rx="2" fill="#eab308" stroke="#fff3b0" stroke-width="1.3"/>
            <polygon points="-9,1 -6,-10 6,-10 9,1" fill="#e2e8f0" stroke="#38bdf8" stroke-width="1.2"/>
          </g>
          <text id="eagleAltTxt" x="12" y="16" fill="#82ffbe" font-size="9" font-weight="800" font-family="monospace">ALT: 50,000 FT</text>
        </svg>
      </div>
      <div class="thrust-gauge-wrap">
        <div class="thrust-gauge-bar">
          <div class="thrust-zone-yellow"></div>
          <div class="thrust-zone-green"></div>
          <div id="eagleNeedle" class="thrust-needle" style="left:10%;"></div>
        </div>
        <div id="eagleGaugeStatus" class="thrust-gauge-lbl">TAP BURN IN THE GREEN ZONE FOR PERFECT THRUST (×1.65)!</div>
      </div>
      <button id="btnEagleBurn" class="overlay-cta" type="button">🔥 FIRE THRUSTERS — RETRO-BURN</button>
      <div id="eagleAutoHint" class="auto-pick-hint"></div>`;

    const landerEl = $('eagleLanderNode'), plumeEl = $('eaglePlume'), dustEl = $('eagleDust');
    const altEl = $('eagleAltTxt'), needleEl = $('eagleNeedle'), statusEl = $('eagleGaugeStatus');
    const burnBtn = $('btnEagleBurn'), hintEl = $('eagleAutoHint');

    for (let burn = 0; burn < 3; burn++) {
      dom.ovKicker.textContent = `EAGLE LUNAR DESCENT · BURN ${burn + 1} / 3`;
      dom.ovTitle.textContent = `${phaseNames[burn]}!`;
      dom.ovAmount.style.display = 'block';
      dom.ovAmount.textContent = total > 0 ? `+${fmtNum(total)} Lc` : 'ALIGN THRUST IN GREEN ZONE';
      dom.ovSub.textContent = 'Tap FIRE THRUSTERS when the glowing needle crosses the emerald Green Zone for a Perfect Landing Bonus!';
      if (burnBtn) { burnBtn.disabled = false; burnBtn.textContent = `🔥 FIRE THRUSTERS — ${phaseNames[burn]}`; }

      let needlePos = 10;
      const sweepSpeed = (1.35 + burn * 0.35) * Math.min(1.4, getBonusSpeed());
      let sweepRaf = 0;
      const tStart = performance.now();
      const runSweep = (now) => {
        const elapsed = (now - tStart) / 1000;
        needlePos = 50 + Math.sin(elapsed * sweepSpeed * Math.PI) * 44;
        if (needleEl) needleEl.style.left = `${needlePos.toFixed(1)}%`;
        sweepRaf = requestAnimationFrame(runSweep);
      };
      sweepRaf = requestAnimationFrame(runSweep);

      let wasAutoPicked = false;
      try {
        await waitForInteractiveChoice([burnBtn], { defaultIndex: 0, hintEl, countdownMs: 1100, onAutoPick: () => { wasAutoPicked = true; } });
      } finally {
        cancelAnimationFrame(sweepRaf);
      }

      if (burnBtn) burnBtn.disabled = true;
      // Only auto-align when Auto-Watch fired; manual clicks always use your real needle timing!
      const effPos = wasAutoPicked ? (44 + csprngInt(13)) : needlePos;
      if (needleEl) needleEl.style.left = `${effPos.toFixed(1)}%`;
      const dist = Math.abs(effPos - 50);
      const isPerfect = dist <= 11;
      const isNominal = !isPerfect && dist <= 24;
      const zoneMult = isPerfect ? 1.65 : isNominal ? 1.25 : 1.0;
      if (isPerfect) perfectBurns++;
      const baseRoll = 40 + csprngInt(62);
      const multHit = Math.round(baseRoll * zoneMult);
      burnMultSum += multHit;
      const burnWin = multHit * h.bonusPayMult * ps * stake;
      total += burnWin;

      sfx.thrusterBurst(); sfx.telemetryBeep(); triggerCabinetShake();
      if (plumeEl) plumeEl.setAttribute('opacity', '1');
      if (landerEl) landerEl.setAttribute('transform', `translate(180, ${landerYs[burn + 1]})`);
      if (altEl) altEl.textContent = `ALT: ${alts[burn + 1]}`;
      if (burn === 2 && dustEl) dustEl.setAttribute('opacity', '0.9');
      if (statusEl) statusEl.textContent = isPerfect ? `★ PERFECT BURN! +${multHit}× (+${fmtNum(burnWin)} Lc)` : isNominal ? `NOMINAL BURN! +${multHit}× (+${fmtNum(burnWin)} Lc)` : `HARD BURN +${multHit}× (+${fmtNum(burnWin)} Lc)`;
      dom.ovAmount.textContent = `+${fmtNum(total)} Lc`;
      await sleep(scaleBonusMs(620, 220));
      if (plumeEl) plumeEl.setAttribute('opacity', '0');
    }

    const rPad = csprngInt(100) + perfectBurns * 7;
    wonTier = rPad < 18 ? 'MINI' : rPad < 60 ? 'MINOR' : rPad < 90 ? 'MAJOR' : 'GRAND';
    const jpWin = (jp[wonTier].seed + (state.progMults[wonTier] || 0)) * h.jackpotMult * 2.2 * stake;
    state.progMults[wonTier] = 0;
    total += jpWin;
    sfx.telemetryBeep(); sfx.win(2, 5); triggerCabinetShake();

    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';

    state.runFeats.descents = (state.runFeats.descents || 0) + 1;
    awardCredits(total, { popup: true, popupText: `EAGLE ${wonTier} +${fmtNum(total)}!`, popupCls: 'big' });
    recordBigHit('bonus', `Eagle Descent + ${wonTier}`, total);
    animateWinCountUp(total, 650);
    await showBonusTallyCard({
      kicker: `THE EAGLE HAS LANDED · ${perfectBurns}/3 PERFECT BURNS`,
      title: `${wonTier} TRANQUILITY JACKPOT!`,
      amountVal: total, currency: 'Lc',
      sub: `Descent Telemetry (+${burnMultSum}×) + 2.2× ${wonTier} Jackpot credited!`,
      tierCls: wonTier === 'GRAND' || wonTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Eagle Lunar Descent completed (+${fmtNum(total)} Lc)!`);
    updateHud();
    return total;
  }

  /* =========================================================================
     ERA IX: MODERN AGE — 3×3 LASER PAYLINES, AUTO-NUDGE & 4 SILICON BONUSES
     ========================================================================= */
  async function playModernCabinetFx(kind) {
    if (document.hidden || rootState.lowFx) return;
    ensureMobilePlayForBonus('bonus', kind === 'vault' ? 'DATA VAULT ACTIVATED' : kind === 'ipo' ? 'GLOBAL IPO OPENING BELL' : 'SILICON OVERCLOCK');
    const fx = document.createElement('div');
    fx.className = 'era-cabinet-fx active';
    const durSec = (scaleBonusMs(820, 280) / 1000).toFixed(2);
    fx.innerHTML = `<div class="bifrost-ring" style="--ring-d:0.04s;border-color:#38bdf8;"></div><div class="bifrost-ring" style="--ring-d:0.18s;border-color:#a78bfa;"></div><div class="apollo-ignition-plume" style="--fx-dur:${durSec}s;background:radial-gradient(circle,rgba(56,189,248,0.45),rgba(167,139,250,0.22) 55%,transparent 75%);"></div>`;
    dom.cabinetOuter.appendChild(fx);
    if (kind === 'ipo') sfx.ipoBell();
    else if (kind === 'elevator') sfx.elevatorDing();
    else sfx.laserZap();
    await sleep(scaleBonusMs(520, 180));
    fx.remove();
  }

  function drawModernLaserPaylines(wins) {
    if (!dom.fxOverlaySvg || !wins || !wins.length || document.hidden) return;
    const vpW = (dom.reelsViewport && dom.reelsViewport.clientWidth) || 420;
    const vpH = (dom.reelsViewport && dom.reelsViewport.clientHeight) || 280;
    dom.fxOverlaySvg.setAttribute('viewBox', `0 0 ${vpW} ${vpH}`);
    const palette = ['#38bdf8', '#c084fc', '#34d399', '#ffe484', '#f472b6'];
    const svgParts = wins.map((w, idx) => {
      const pts = [0, 1, 2].map((c) => {
        const p = getCellCenterInViewport(c, w.line[c]);
        return `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`;
      }).join(' ');
      const col = palette[w.lineIdx % palette.length];
      return `<polyline class="modern-payline-glow" points="${pts}" style="stroke:${col};animation-delay:${idx * 55}ms;"/>
              <polyline class="modern-payline-core" points="${pts}" style="animation-delay:${idx * 55}ms;"/>`;
    }).join('');
    dom.fxOverlaySvg.innerHTML = svgParts;
  }

  async function resolveModernSpin(strips, stops, orbPrizes, h, vol, stake) {
    const nudgeRes = E.applyModernAutoNudge(strips, stops, h, { isFs: false });
    const activeStops = nudgeRes.stops;
    const grid = strips.map((st, c) => {
      const L = st.length, s = activeStops[c];
      return [st[s], st[(s + 1) % L], st[(s + 2) % L]];
    });

    if (nudgeRes.nudges.length > 0) {
      // Ensure any nudged-in DATA_ORB gets a prize badge
      for (let c = 0; c < 3; c++) {
        for (let r = 0; r < 3; r++) {
          const k = `${c},${r}`;
          if (grid[c][r] === 'DATA_ORB' && !orbPrizes[k] && hasP1()) {
            orbPrizes[k] = E.drawEraOrbPrize('modern', hasMastery());
          }
        }
      }
      sfx.stepperNudge();
      renderStaticGrid(grid, orbPrizes, h.wildMult, stake);
      nudgeRes.nudges.forEach((n) => {
        const colEl = dom.reelCols[n.col];
        if (colEl) {
          colEl.classList.remove('reel-nudge-up', 'reel-nudge-down');
          void colEl.offsetWidth;
          colEl.classList.add(n.dir === 'up' ? 'reel-nudge-up' : 'reel-nudge-down');
          setTimeout(() => colEl.classList.remove('reel-nudge-up', 'reel-nudge-down'), 320);
        }
      });
      spawnGridWinPopup(nudgeRes.nudges.map((n) => ({ col: n.col, row: 1 })), 'NUDGE!');
      await sleep(Math.round(300 / getActiveSpinSpeed()));
    }

    const ev = E.evaluateModernGrid(grid, h, h.baseEraMult, stake, { isFs: false });
    let streakMult = 1;
    if (ev.totalWin > 0) {
      runtime.hotStreak++;
      if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
      streakMult = getHotStreakMult(runtime.hotStreak);
    } else {
      runtime.hotStreak = 0;
    }

    renderStaticGrid(ev.resolvedGrid, orbPrizes, h.wildMult, stake, {
      winCellMask: ev.totalWin > 0 ? ev.winCellMask : null,
      anyWin: ev.totalWin > 0,
      duelMults: ev.wildMultMap,
    });
    runtime.currentGrid = ev.resolvedGrid.map((col) => [...col]);
    setAmbienceIntensity(runtime.hotStreak >= 2);

    if (nudgeRes.nudges.length > 0 || (ev.hasWildMultHit && ev.totalWin > 0)) {
      state.runFeats.nudgeWildHits = (state.runFeats.nudgeWildHits || 0) + 1;
      advanceBounty('nudgeWildHits', 1);
    }
    if (ev.wins.some((w) => w.sym === 'QUANTUM' || w.sym === 'TRIPLE_WILD')) advanceBounty('topSymWays', 1);
    if (hasP1() && ev.orbCoords.length > 0) advanceBounty('orbsLanded', ev.orbCoords.length);

    const finalWin = ev.totalWin * streakMult;
    if (finalWin > 0) {
      drawModernLaserPaylines(ev.wins);
      const isBig = getPrestigeWinPct(finalWin) >= 5;
      awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
      const topLine = ev.wins.slice().sort((a, b) => b.pay - a.pay)[0];
      const lbl = topLine.sym === 'TRIPLE_WILD' ? 'TRIPLE WILD' : topLine.sym === 'MIXED_HIGH' ? 'ANY HIGH' : topLine.sym === 'MIXED_LOW' ? 'ANY LOW' : (E.MODERN_SYM_META[topLine.sym] || topLine.sym);
      const multTxt = topLine.wildMult > 1 ? ` · ${topLine.wildMult}× WILD` : '';
      dom.winTickerMsg.textContent = `${ev.wins.length} Line${ev.wins.length > 1 ? 's' : ''}: ${lbl}${multTxt}${streakMult > 1 ? ` · ${streakMult.toFixed(2)}× Streak` : ''}`;
      if (!isBig) sfx.win(ev.hasWildMultHit ? 1 : 0, runtime.hotStreak);
      await animateWinCountUp(finalWin, isBig ? 740 : 420);
      await maybeCelebrateTieredWin(finalWin);
    } else {
      dom.winTickerMsg.textContent = vol === 'extreme'
        ? 'BONUS-ONLY 3×3 — Hunting Data Orbs & Silicon Scatters!'
        : (nudgeRes.nudges.length > 0 ? 'Auto-Nudge locked! Try again for a Laser Payline.' : 'No line match — pull SPIN REELS!');
    }

    const pPop = h.basePopPermille;
    const neonPop = hasP2() && ev.neonCoords.length > 0 && (ev.neonCoords.length >= 3 || csprngInt(1000) < pPop * ev.neonCoords.length);
    const elevPop = hasP3() && ev.elevCoords.length > 0 && (ev.elevCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.elevCoords.length);
    const ipoPop = hasP4() && ev.ipoCoords.length > 0 && (ev.ipoCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * ev.ipoCoords.length);

    const scatters = [];
    if (hasP2()) for (const pt of ev.neonCoords) scatters.push({ col: pt.col, row: pt.row, key: 'B' });
    if (hasP3()) for (const pt of ev.elevCoords) scatters.push({ col: pt.col, row: pt.row, key: 'G' });
    if (hasP4()) for (const pt of ev.ipoCoords) scatters.push({ col: pt.col, row: pt.row, key: 'R' });
    const popMask = (neonPop ? BIT_B : 0) | (elevPop ? BIT_G : 0) | (ipoPop ? BIT_R : 0);
    if (scatters.length) await animateRelicOrbsToVessels(scatters, popMask);

    if (hasP1() && ev.orbCoords.length >= 3) {
      clearFxOverlay();
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runDataVaultBonus(ev.orbCoords, stake);
    }
    if (neonPop) {
      clearFxOverlay();
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runSiliconFreeSpins(stake, 0, 2);
    }
    if (elevPop) {
      clearFxOverlay();
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runPenthouseElevatorBonus(stake);
    }
    if (ipoPop) {
      clearFxOverlay();
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runGlobalIpoBonus(stake);
    }
  }

  async function runDataVaultBonus(initCoords, stake) {
    const h = eraHelpers();
    const jp = E.MODERN_JACKPOTS;
    await playModernCabinetFx('vault');

    if (state.fastBonusOn) {
      const res = E.simDataVaultFast(initCoords.length, h, stake, state.progMults);
      if (res.isGrand) { state.progMults.GRAND = 0; state.stats.grands++; }
      state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
      advanceBounty('vaults', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      const tag = res.isGrand ? 'Data Vault QUANTUM GRAND!' : res.reachedL2 ? 'Data Vault LAYER 2!' : `Data Vault (${res.lockedCount}/9)`;
      recordBigHit(res.isGrand ? 'jackpot' : 'bonus', tag, res.total);
      awardCredits(res.total, { popup: true, popupText: `DATA VAULT +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Data Vault won +${fmtNum(res.total)} Dc!`);
      checkAutoSmartStop('onBonus', `Data Vault completed (+${fmtNum(res.total)} Dc)!`);
      updateHud();
      return res.total;
    }

    const totalCells = 9;
    const orbSvg = E.getEraSymbolSVG('modern', 'DATA_ORB');
    const hitTiers = new Set();
    const hitPermille = Math.min(285, Math.round((h.holdHitPermille || 110) * 1.15) + 40 + (isPatronActiveKind('holdBoost') ? 25 : 0));
    const specialPermille = Math.min(340, 150 + (state.upg.vaultMastery || 0) * 28 + (h.pb?.modOrbBonusPct || 0) * 10);

    const runLayerLive = async (layerNum, layerMult, seedCoords) => {
      const locked = {};
      const placed = new Set();
      if (seedCoords && seedCoords.length) {
        for (const pt of seedCoords) {
          let r = pt.row, c = pt.col;
          if (c < 0 || c >= 3 || r < 0 || r >= 3 || placed.has(`${c},${r}`)) continue;
          placed.add(`${c},${r}`);
          const p = E.drawEraOrbPrize('modern', hasMastery());
          if (p.tier) hitTiers.add(p.tier);
          locked[`${c},${r}`] = { val: getOrbCreditValue(p, stake) * layerMult, tier: p.tier, specialId: null };
        }
      }
      if (Object.keys(locked).length < 3) {
        const pool = [];
        for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) if (!locked[`${c},${r}`]) pool.push(`${c},${r}`);
        while (Object.keys(locked).length < 3 && pool.length) {
          const idx = csprngInt(pool.length);
          const k = pool.splice(idx, 1)[0];
          const p = E.drawEraOrbPrize('modern', hasMastery());
          if (p.tier) hitTiers.add(p.tier);
          locked[k] = { val: getOrbCreditValue(p, stake) * layerMult, tier: p.tier, specialId: null };
        }
      }

      const renderBoard = (newSet = null, boostSet = null) => {
        let html = '';
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            const k = `${c},${r}`, item = locked[k];
            if (item) {
              const spCls = item.specialId ? ' era-special-orb' : '';
              const accent = item.beamColor ? ` style="--orb-accent:${item.beamColor}"` : '';
              const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
              const art = item.specialId ? E.getEraHoldSpecialSVG('modern', item.specialId) : orbSvg;
              const tag = item.tier || fmtNum(item.val, 0);
              const bCls = boostSet && boostSet.has(k) ? ' mod-boost-flash' : '';
              html += `<div class="vault-cell locked${newSet && newSet.has(k) ? ' just-locked' : ''}${spCls}${bCls}" data-vcell="${k}"${accent}>${art}<span class="orb-label-badge${tc}">${tag}</span></div>`;
            } else {
              html += `<div class="vault-cell" data-vcell="${k}"></div>`;
            }
          }
        }
        dom.vaultOverlay.innerHTML = html;
      };

      const livesState = { maxLives: h.holdStartLives || 3 };
      let lives = livesState.maxLives;
      dom.vaultOverlay.classList.toggle('vault-layer2-active', layerNum === 2);
      renderBoard();
      dom.modeBadge.className = 'mode-pill vault-pill';
      dom.modeBadge.textContent = layerNum === 2 ? 'DATA VAULT · LAYER 2 (2×)' : 'DATA VAULT · LAYER 1';

      if (layerNum === 1) {
        await showCabinetOverlay({
          kicker: 'SILICON SECURITY BREACHED!',
          title: 'DATA VAULT DUAL-LAYER HOLD & SPIN',
          amount: `${Object.keys(locked).length} / 9 DATA ORBS LOCKED`,
          sub: 'Overclock, AI Clone, Cloud Sync, Backup Battery & Hardware Wallet · Fill 9/9 for ×1.5 & unlock Layer 2 (2× Orbs)!',
          btnText: 'ENTER VAULT',
          autoMs: 2200,
          tierCls: 'tier-mega',
        });
      }

      const cellH = Math.max(46, Math.round(getCellHeight() * 0.96));
      let guard = 0;
      while (lives > 0 && Object.keys(locked).length < totalCells && guard < 45) {
        guard++;
        const cntNow = Object.keys(locked).length;
        const isSusp = lives === 1 || cntNow >= 7;
        dom.modeInfo.textContent = isSusp
          ? `FINAL CYCLE! Respins: ${lives}/${livesState.maxLives} · ${totalCells - cntNow} left for ${layerNum === 1 ? 'LAYER 2!' : 'QUANTUM GRAND!'}`
          : `Layer ${layerNum} · Respins: ${lives}/${livesState.maxLives} · Overclock, AI Clone & Cloud Sync...`;

        const cellTasks = [];
        const newlyLocked = new Set();
        const boostedSet = new Set();
        const specialEvents = [];
        let specialMsg = '';

        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            const k = `${c},${r}`;
            if (locked[k]) continue;
            const cellEl = dom.vaultOverlay.querySelector(`[data-vcell="${k}"]`);
            if (!cellEl) continue;

            const didHit = csprngInt(1000) < hitPermille;
            let item = null;
            if (didHit) {
              if (csprngInt(1000) < specialPermille) {
                const sp = E.drawEraHoldSpecial('modern', livesState.maxLives < 5);
                const res = E.resolveEraHoldSpecial('modern', sp, c, r, 3, 3, locked, stake * layerMult, h, livesState, jp, state.progMults);
                item = res.item;
                if (item.tier) hitTiers.add(item.tier);
                if (res.targets && res.targets.length) for (const tk of res.targets) boostedSet.add(tk);
                specialEvents.push({ srcCol: c, srcRow: r, targets: res.targets || [], beamColor: res.beamColor, actionTag: res.actionTag, soundKind: res.soundKind });
                specialMsg = res.hudMsg;
              } else {
                const p = E.drawEraOrbPrize('modern', hasMastery());
                if (p.tier) hitTiers.add(p.tier);
                item = { val: getOrbCreditValue(p, stake) * layerMult, tier: p.tier, specialId: null };
              }
              locked[k] = item;
              newlyLocked.add(k);
            }

            const fillerCnt = (isSusp ? 9 : 5) + c * 2;
            let trackHtml = '';
            if (didHit) {
              const tc = item.tier ? ` tier-${item.tier.toLowerCase()}` : '';
              const art = item.specialId ? E.getEraHoldSpecialSVG('modern', item.specialId) : orbSvg;
              trackHtml += `<div class="vault-mini-item">${art}<span class="orb-label-badge${tc}">${item.tier || fmtNum(item.val, 0)}</span></div>`;
            } else {
              trackHtml += `<div class="vault-mini-item"><div class="vault-blank-glyph"></div></div>`;
            }
            for (let f = 0; f < fillerCnt; f++) {
              trackHtml += `<div class="vault-mini-item blur-orb">${f % 2 === 0 ? orbSvg : '<div class="vault-blank-glyph"></div>'}</div>`;
            }
            cellEl.classList.toggle('vault-suspense', isSusp);
            cellEl.innerHTML = `<div class="vault-mini-track">${trackHtml}</div>`;
            const trackEl = cellEl.firstElementChild;
            const startY = -fillerCnt * cellH;
            trackEl.style.transform = `translateY(${Math.round(startY)}px)`;
            const durMs = ((isSusp ? 720 : 440) + c * 90 + r * 28) / (getMotorMult() * getBonusSpeed());
            cellTasks.push({ cellEl, trackEl, startY, durMs, progress: 0, stopped: false, didHit, col: c });
          }
        }

        await animateVaultTasks(cellTasks, isSusp);
        if (newlyLocked.size > 0) {
          lives = livesState.maxLives;
          sfx.win(specialMsg ? 1 : 0, newlyLocked.size + 1);
          triggerCabinetShake();
          if (specialMsg) dom.modeInfo.textContent = specialMsg;
        } else {
          lives--;
          if (isSusp) sfx.nearMissSigh();
          else sfx.reelStop(1, false);
        }
        renderBoard(newlyLocked, boostedSet);
        await animateHoldPostFx({ eraKey: 'modern', locked, newlyLocked, boostedSet, cols: 3, rows: 3, hitTiers, specialEvents });
        let runSum = 0;
        for (const v of Object.values(locked)) runSum += v.val;
        dom.modeRight.textContent = `L${layerNum} ${Object.keys(locked).length}/9 · ${fmtNum(runSum)} Dc`;
        await sleep(scaleBonusMs(isSusp ? 340 : 210, 95));
      }

      let sum = 0;
      for (const v of Object.values(locked)) sum += v.val;
      const cnt = Object.keys(locked).length;
      const filled = cnt >= totalCells;
      if (filled) sum *= 1.5;
      return { sum, filled, cnt };
    };

    dom.vaultOverlay.classList.add('active');
    if (dom.cabinetOuter) dom.cabinetOuter.classList.add('vault-active');
    let l1 = { sum: 0, filled: false, cnt: 0 };
    let total = 0;
    let reachedL2 = false;
    let isGrand = false;
    try {
      l1 = await runLayerLive(1, 1, initCoords);
      total = l1.sum;

      if (l1.filled) {
        reachedL2 = true;
        sfx.win(2, 4); spawnCoinShower(28);
        dom.modeInfo.textContent = '9/9 LAYER 1 COMPLETE (×1.5)! UNLOCKING LAYER 2 — ALL ORBS 2×!';
        await sleep(scaleBonusMs(920, 320));
        const l2 = await runLayerLive(2, 2, null);
        total += l2.sum;
        if (l2.filled) {
          isGrand = true;
          total += (jp.GRAND.seed + (state.progMults.GRAND || 0)) * h.jackpotMult * E.getHoldOrbScale('modern') * stake;
          state.progMults.GRAND = 0;
          state.stats.grands++;
        }
      }
    } finally {
      dom.vaultOverlay.classList.remove('active', 'vault-layer2-active');
      if (dom.cabinetOuter) dom.cabinetOuter.classList.remove('vault-active');
    }
    for (const t of hitTiers) state.progMults[t] = 0;

    state.stats.vaults++; state.runFeats.vaults = (state.runFeats.vaults || 0) + 1;
    advanceBounty('vaults', 1);
    const label = isGrand ? 'Data Vault QUANTUM GRAND!' : reachedL2 ? 'Data Vault LAYER 2!' : `Data Vault (${l1.cnt}/9)`;
    awardCredits(total, { popup: true, popupText: isGrand ? `QUANTUM GRAND +${fmtNum(total)}!` : `DATA VAULT +${fmtNum(total)}!`, popupCls: 'big' });
    recordBigHit(isGrand ? 'jackpot' : 'bonus', label, total);
    animateWinCountUp(total, 720);
    sfx.win(2, 4); spawnCoinShower(isGrand ? 58 : reachedL2 ? 42 : 28); triggerCabinetShake();
    await showBonusTallyCard({
      kicker: isGrand ? 'LAYER 2 · 9/9 QUANTUM GRAND!' : reachedL2 ? 'DUAL-LAYER VAULT COMPLETE' : 'DATA VAULT COMPLETE',
      title: isGrand ? 'QUANTUM GRAND JACKPOT!' : reachedL2 ? 'LAYER 2 CLEARED (2× ORBS)!' : `${l1.cnt}/9 DATA ORBS SECURED!`,
      amountVal: total, currency: 'Dc',
      sub: 'All Data Orbs, Overclock boosts & Hardware Wallet Jackpots credited!',
      btnText: 'COLLECT', autoMs: 2500, tierCls: isGrand ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Data Vault completed (+${fmtNum(total)} Dc)!`);
    updateHud();
    return total;
  }

  async function runSiliconFreeSpins(stake, bonusSpins = 0, startCenterMult = 2, title = 'SILICON OVERCLOCK FREE SPINS') {
    const h = eraHelpers();
    await playModernCabinetFx('fs');

    if (state.fastBonusOn) {
      const res = E.simSiliconFsFast(LIVE_FS_STRIPS, h, stake, state.progMults, bonusSpins, startCenterMult);
      state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
      advanceBounty('freeSpins', 1);
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit('bonus', `${title} (${res.centerMult}× Wild)`, res.total);
      awardCredits(res.total, { popup: true, popupText: `OVERCLOCK FS +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, runtime.hotStreak);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Silicon Overclock FS won +${fmtNum(res.total)} Dc!`);
      checkAutoSmartStop('onBonus', `Silicon Overclock FS completed (+${fmtNum(res.total)} Dc)!`);
      updateHud();
      return res.total;
    }

    const ladder = [2, 3, 5, 8, 10];
    let stepIdx = Math.max(0, ladder.indexOf(startCenterMult));
    if (startCenterMult > 2 && stepIdx === 0) stepIdx = 2;
    let spinsLeft = h.baseFsSpins + bonusSpins;
    let totalSpins = spinsLeft;
    let totalBonusWin = 0;
    runtime.activeFeatureMask = BIT_B;
    updateVesselsUI();

    await showCabinetOverlay({
      kicker: 'CENTER REEL OVERCLOCK LOCKED!', title,
      amount: `${spinsLeft} FREE SPINS`,
      sub: `Center Reel stays LOCKED as a climbing Stepper Wild (starts ${ladder[stepIdx]}× → 10×) with 100% guaranteed Auto-Nudges on Reels 1 & 3!`,
      btnText: 'OVERCLOCK NOW', autoMs: 2200, tierCls: 'tier-mega',
    });

    dom.modeBadge.className = 'mode-pill fs-pill';
    dom.modeBadge.textContent = 'OVERCLOCK FS';
    if (dom.reelCols[1]) dom.reelCols[1].classList.add('modern-center-wild-locked');
    showCascadeMultPill(ladder[stepIdx], 'CENTER WILD');

    try {
      let guard = 0;
      while (spinsLeft > 0 && guard < 120) {
        spinsLeft--; guard++;
        const centerMult = ladder[Math.min(ladder.length - 1, stepIdx)];
        dom.modeInfo.textContent = `Spin ${guard} of ${totalSpins} · Center Wild ${centerMult}× · Bonus: ${fmtNum(totalBonusWin)} Dc`;
        dom.modeRight.textContent = `${guard} of ${totalSpins} Spins · ${centerMult}×`;

        const rawStops = sampleStops(LIVE_FS_STRIPS);
        const { stops } = E.applyModernAutoNudge(LIVE_FS_STRIPS, rawStops, h, { isFs: true, lockedCenter: true, forceChance: 100 });
        const rawGrid = LIVE_FS_STRIPS.map((st, c) => {
          const L = st.length, s = stops[c];
          if (c === 1) return ['W_M', 'W_M', 'W_M'];
          return [st[s], st[(s + 1) % L], st[(s + 2) % L]];
        });
        const orbPrizes = {};
        if (hasP1()) {
          for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) if (rawGrid[c][r] === 'DATA_ORB') orbPrizes[`${c},${r}`] = E.drawEraOrbPrize('modern', hasMastery());
        }
        const centerMap = { '1,0': centerMult, '1,1': centerMult, '1,2': centerMult };
        await animateReelsToTarget(LIVE_FS_STRIPS, stops, rawGrid, orbPrizes, centerMult, stake, { duelMults: centerMap });

        const ev = E.evaluateModernGrid(rawGrid, h, h.bonusPayMult * 1.25, stake, { isFs: true, centerWildMult: centerMult });
        renderStaticGrid(ev.resolvedGrid, orbPrizes, centerMult, stake, {
          winCellMask: ev.totalWin > 0 ? ev.winCellMask : null,
          anyWin: ev.totalWin > 0,
          duelMults: ev.wildMultMap,
        });
        runtime.currentGrid = ev.resolvedGrid.map((col) => [...col]);

        if (ev.totalWin > 0) {
          drawModernLaserPaylines(ev.wins);
          totalBonusWin += ev.totalWin;
          awardCredits(ev.totalWin, { popup: true, popupCls: ev.totalWin >= stake * 30 ? 'big' : '' });
          sfx.win(1, stepIdx + 1);
          await animateWinCountUp(ev.totalWin, 340);
          stepIdx = Math.min(ladder.length - 1, stepIdx + 1);
          showCascadeMultPill(ladder[stepIdx], 'CENTER WILD');
          clearFxOverlay();
        }
        if (ev.neonCoords.length >= 2) {
          spinsLeft += 3; totalSpins += 3;
          sfx.vesselPop();
          showToast('OVERCLOCK RETRIGGER!', '+3 Extra Silicon Free Spins!');
        }
        if (hasP1() && ev.orbCoords.length >= 3) {
          totalBonusWin += await runDataVaultBonus(ev.orbCoords, stake);
        }
        await sleep(scaleBonusMs(220, 80));
      }
    } finally {
      if (dom.reelCols[1]) dom.reelCols[1].classList.remove('modern-center-wild-locked');
      hideCascadeMultPill();
      clearFxOverlay();
    }

    state.runFeats.freeSpins = (state.runFeats.freeSpins || 0) + 1;
    advanceBounty('freeSpins', 1);
    recordBigHit('bonus', `${title} (${ladder[stepIdx]}×)`, totalBonusWin);
    await showBonusTallyCard({
      kicker: 'OVERCLOCK SESSION COMPLETE',
      title: 'SILICON OVERCLOCK TOTAL!',
      amountVal: totalBonusWin, currency: 'Dc',
      sub: `Peak Center Reel Wild: ${ladder[stepIdx]}× · Guaranteed Auto-Nudge Active!`,
      btnText: 'COLLECT', autoMs: 2400, tierCls: 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Silicon Overclock FS completed (+${fmtNum(totalBonusWin)} Dc)!`);
    updateHud();
    return totalBonusWin;
  }

  async function runPenthouseElevatorBonus(stake) {
    const h = eraHelpers();
    const jp = E.MODERN_JACKPOTS;
    await playModernCabinetFx('elevator');

    if (state.fastBonusOn) {
      const res = E.simPenthouseElevatorFast(LIVE_FS_STRIPS, h, stake, state.progMults);
      state.runFeats.elevators = (state.runFeats.elevators || 0) + 1;
      if (res.tier !== 'SUPER_FS' && jp[res.tier]) state.progMults[res.tier] = 0;
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit(res.tier === 'GRAND' ? 'jackpot' : 'bonus', `Penthouse Elevator (${res.tier})`, res.total);
      awardCredits(res.total, { popup: true, popupText: `PENTHOUSE +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, 4);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Penthouse Elevator won +${fmtNum(res.total)} Dc!`);
      checkAutoSmartStop('onBonus', `Penthouse Elevator completed (+${fmtNum(res.total)} Dc)!`);
      updateHud();
      return res.total;
    }

    const ringMult = E.rollBonusRingMult();
    const ps = (h.payShare || 1) * (h.p3Scale || 1);
    const baseFloors = [26, 54, 102];
    const clearOdds = [76, 64, 48];
    const floorNames = ['FLOOR 32 · SKY LOBBY', 'FLOOR 64 · EXECUTIVE LOUNGE', 'PENTHOUSE · ROOFTOP SUITE'];
    let cleared = 0, floorMult = 0;

    await showBonusCurtain('SILICON TOWER · PRESTIGE III', 'VEGAS PENTHOUSE ELEVATOR', 'modern');
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');
    dom.ovKicker.textContent = 'PENTHOUSE ELEVATOR BONUS';
    dom.ovTitle.textContent = `LOCKED ${ringMult}× EXECUTIVE RING`;
    dom.ovAmount.textContent = '0 Dc';
    dom.ovSub.textContent = 'Ride 3 floors — choose Express Lift vs. VIP Suite!';
    dom.ovBtn.style.display = 'none';
    dom.ovCustomArea.innerHTML = `
      <div class="modern-stage-shell">
        <svg viewBox="0 0 320 96" width="100%" style="display:block;max-height:96px;" aria-hidden="true">
          <rect x="0" y="0" width="320" height="96" rx="8" fill="#091020" stroke="#38bdf8" stroke-width="1.6"/>
          <line x1="160" y1="8" x2="160" y2="88" stroke="#334155" stroke-width="2" stroke-dasharray="4 4"/>
          <rect x="130" y="62" width="60" height="22" rx="4" id="elevCarSvg" fill="#1e293b" stroke="#38bdf8" stroke-width="2"/>
          <text id="elevFloorTxt" x="160" y="77" text-anchor="middle" fill="#e0f2fe" font-family="monospace" font-weight="900" font-size="10">L01</text>
          <text x="16" y="22" fill="#34d399" font-size="9" font-family="monospace" font-weight="800">EXECUTIVE RING: ${ringMult}×</text>
          <rect x="260" y="14" width="46" height="16" rx="4" fill="#1e1b4b" stroke="#a78bfa" stroke-width="1.4"/>
          <text x="283" y="25" text-anchor="middle" fill="#e9d5ff" font-size="8" font-family="monospace" font-weight="800">PH</text>
        </svg>
        <div class="joust-rounds-strip" style="margin-top:6px;">
          <div id="elevP0" class="joust-rd-pill">FLR 32</div>
          <div id="elevP1" class="joust-rd-pill">FLR 64</div>
          <div id="elevP2" class="joust-rd-pill">PENTHS</div>
        </div>
      </div>
      <div id="elevChoiceRow" class="tactic-choice-row" style="margin-top:8px;">
        <button class="tactic-btn" data-t="express" type="button"><strong>EXPRESS LIFT</strong><span>+16% Clear · 1.0×</span></button>
        <button class="tactic-btn" data-t="vip" type="button"><strong>VIP SUITE</strong><span>Risky · 1.55× Payout</span></button>
      </div>
      <div id="elevAutoHint" class="auto-pick-hint"></div>`;

    const btns = Array.from(dom.ovCustomArea.querySelectorAll('.tactic-btn'));
    const hintEl = $('elevAutoHint');
    const carEl = $('elevCarSvg'), flrTxt = $('elevFloorTxt');
    const carYs = [62, 38, 14];
    const carLbls = ['F32', 'F64', 'PH!'];

    for (let f = 0; f < 3; f++) {
      dom.ovSub.textContent = `${floorNames[f]} — Choose Your Lift!`;
      btns.forEach((b) => { b.disabled = false; b.classList.remove('picked'); });
      const choice = await waitForInteractiveChoice(
        btns.map((el) => ({ el, value: el.dataset.t })),
        { defaultIndex: 0, hintEl, countdownMs: 1100 }
      );
      btns.forEach((b) => { b.disabled = true; if (b.dataset.t === choice) b.classList.add('picked'); });

      const oddsDelta = choice === 'express' ? 16 : -6;
      const multScale = choice === 'vip' ? 1.55 : 1.0;
      const gain = Math.round(baseFloors[f] * multScale);
      floorMult += gain;
      const ok = csprngInt(100) < Math.min(95, Math.max(30, clearOdds[f] + oddsDelta));
      if (ok) cleared++;
      if (carEl) carEl.setAttribute('y', String(carYs[f]));
      if (flrTxt) { flrTxt.setAttribute('y', String(carYs[f] + 15)); flrTxt.textContent = carLbls[f]; }
      const pill = $(`elevP${f}`);
      if (pill) {
        pill.className = `joust-rd-pill ${ok ? 'won' : 'lost'}`;
        pill.textContent = ok ? `${carLbls[f]} +${gain}×` : `+${gain}×`;
      }
      sfx.elevatorDing();
      dom.ovAmount.textContent = `+${fmtNum(floorMult * h.bonusPayMult * ps * ringMult * stake)} Dc`;
      await sleep(scaleBonusMs(520, 180));
    }

    const elevCash = floorMult * h.bonusPayMult * ps * ringMult * stake;
    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';

    let total = elevCash;
    let resTier = '';
    if (cleared === 3 && csprngInt(100) < 28) {
      resTier = 'SUPER_FS';
      awardCredits(elevCash, { popup: true, popupText: `PENTHOUSE +${fmtNum(elevCash)}!`, popupCls: 'big' });
      total += await runSiliconFreeSpins(stake, ringMult, 5, 'SUPER SILICON FS (5× START CENTER WILD)');
    } else {
      resTier = cleared === 3 ? (csprngInt(100) < 14 ? 'GRAND' : 'MAJOR') : cleared === 2 ? (csprngInt(100) < 46 ? 'MAJOR' : 'MINOR') : cleared === 1 ? 'MINOR' : 'MINI';
      const jpWin = (jp[resTier].seed + (state.progMults[resTier] || 0)) * h.jackpotMult * (resTier === 'GRAND' ? 1.45 : ringMult * 1.15) * stake;
      state.progMults[resTier] = 0;
      total += jpWin;
      awardCredits(total, { popup: true, popupText: `PENTHOUSE ${resTier} +${fmtNum(total)}!`, popupCls: 'big' });
      sfx.win(2, 4); spawnCoinShower(resTier === 'GRAND' ? 52 : 30); triggerCabinetShake();
      await showBonusTallyCard({
        kicker: `PENTHOUSE REACHED · ${cleared}/3 FLOORS · ${ringMult}× RING`,
        title: `${resTier} EXECUTIVE JACKPOT!`,
        amountVal: total, currency: 'Dc',
        sub: `Elevator Floor payouts + ${resTier} Jackpot credited!`,
        btnText: 'COLLECT', autoMs: 2400, tierCls: resTier === 'GRAND' || resTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
      });
    }
    state.runFeats.elevators = (state.runFeats.elevators || 0) + 1;
    recordBigHit(resTier === 'GRAND' ? 'jackpot' : 'bonus', `Penthouse Elevator (${resTier})`, total);
    checkAutoSmartStop('onBonus', `Penthouse Elevator completed (+${fmtNum(total)} Dc)!`);
    updateHud();
    return total;
  }

  async function runGlobalIpoBonus(stake) {
    const h = eraHelpers();
    const jp = E.MODERN_JACKPOTS;
    await playModernCabinetFx('ipo');

    if (state.fastBonusOn) {
      const res = E.simGlobalIpoFast(h, stake, state.progMults);
      state.runFeats.ipos = (state.runFeats.ipos || 0) + 1;
      if (jp[res.chestTier]) state.progMults[res.chestTier] = 0;
      const hit = recordPrestigeTierWin(res.total, { skipHistory: true });
      recordBigHit(res.chestTier === 'GRAND' ? 'jackpot' : 'bonus', `Global IPO + ${res.chestTier}`, res.total);
      awardCredits(res.total, { popup: true, popupText: `IPO ${res.chestTier} +${fmtNum(res.total)}!`, popupCls: 'big' });
      animateWinCountUp(res.total, 520);
      triggerCabinetShake(); sfx.win(2, 4);
      if (hit) showToast(`${hit.label} (${hit.pct.toFixed(1)}% Goal)`, `Global IPO Bell won +${fmtNum(res.total)} Dc!`);
      checkAutoSmartStop('onBonus', `Global IPO Bell completed (+${fmtNum(res.total)} Dc)!`);
      updateHud();
      return res.total;
    }

    const ps = (h.payShare || 1) * (h.p4Scale || 1);
    const rounds = ['OPENING BID', 'INSTITUTIONAL SURGE', 'RING THE BELL'];
    let bidSum = 0, total = 0;

    await showBonusCurtain('GLOBAL EXCHANGE · PRESTIGE IV', 'GLOBAL IPO OPENING BELL', 'modern');
    dom.cabinetOverlay.classList.add('active', 'no-backdrop-dismiss');
    dom.ovKicker.textContent = 'GLOBAL IPO VALUATION AUCTION';
    dom.ovTitle.textContent = 'RING THE OPENING BELL!';
    dom.ovAmount.textContent = '0 Dc';
    dom.ovSub.textContent = 'Build market valuation across 3 rounds!';
    dom.ovBtn.style.display = 'none';
    dom.ovCustomArea.innerHTML = `
      <div class="modern-stage-shell">
        <svg viewBox="0 0 320 92" width="100%" style="display:block;max-height:92px;" aria-hidden="true">
          <rect x="0" y="0" width="320" height="92" rx="8" fill="#091020" stroke="#ffe484" stroke-width="1.6"/>
          <polyline id="ipoChartLine" points="20,76 20,76" fill="none" stroke="#34d399" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
          <text id="ipoValTxt" x="16" y="22" fill="#ffe484" font-family="monospace" font-size="10" font-weight="900">VALUATION: $0B</text>
          <path d="M276,22 C264,22 260,32 260,42 L254,52 L298,52 L292,42 C292,32 288,22 276,22 Z" fill="url(#gGoldSun)" stroke="#fff4b8" stroke-width="1.6"/>
        </svg>
      </div>
      <div style="margin-top:8px;">
        <button id="btnIpoRing" class="tactic-btn" style="width:100%;" type="button"><strong>RING ROUND BELL</strong><span>Lock next bid surge!</span></button>
      </div>
      <div id="ipoAutoHint" class="auto-pick-hint"></div>`;

    const btnRing = $('btnIpoRing');
    const hintEl = $('ipoAutoHint');
    const chartEl = $('ipoChartLine');
    const valTxt = $('ipoValTxt');
    const pts = [[20, 76]];

    for (let i = 0; i < 3; i++) {
      dom.ovSub.textContent = `Round ${i + 1}/3: ${rounds[i]}`;
      if (btnRing) { btnRing.disabled = false; btnRing.querySelector('strong').textContent = rounds[i]; }
      await waitForInteractiveChoice([{ el: btnRing, value: 'ring' }], { defaultIndex: 0, hintEl, countdownMs: 1100 });
      if (btnRing) btnRing.disabled = true;

      const m = 42 + csprngInt(66);
      bidSum += m;
      total += m * h.bonusPayMult * ps * stake;
      pts.push([20 + (i + 1) * 72, Math.max(16, 76 - Math.round((bidSum / 320) * 58))]);
      if (chartEl) chartEl.setAttribute('points', pts.map((p) => p.join(',')).join(' '));
      if (valTxt) valTxt.textContent = `VALUATION: $${Math.round(bidSum * 1.4)}B`;
      sfx.ipoBell(); triggerCabinetShake();
      dom.ovAmount.textContent = `+${fmtNum(total)} Dc (+${m}×)`;
      await sleep(scaleBonusMs(440, 160));
    }

    const rBell = csprngInt(100);
    const chestTier = rBell < 18 ? 'MINI' : rBell < 58 ? 'MINOR' : rBell < 88 ? 'MAJOR' : 'GRAND';
    const jpWin = (jp[chestTier].seed + (state.progMults[chestTier] || 0)) * h.jackpotMult * 2.2 * stake;
    state.progMults[chestTier] = 0;
    total += jpWin;
    sfx.ipoBell(); sfx.win(2, 4); spawnCoinShower(chestTier === 'GRAND' ? 60 : 34); triggerCabinetShake();

    dom.cabinetOverlay.classList.remove('active', 'no-backdrop-dismiss');
    dom.ovCustomArea.innerHTML = '';
    dom.ovBtn.style.display = 'inline-block';

    state.runFeats.ipos = (state.runFeats.ipos || 0) + 1;
    awardCredits(total, { popup: true, popupText: `IPO ${chestTier} +${fmtNum(total)}!`, popupCls: 'big' });
    recordBigHit(chestTier === 'GRAND' ? 'jackpot' : 'bonus', `Global IPO + ${chestTier}`, total);
    animateWinCountUp(total, 680);
    await showBonusTallyCard({
      kicker: `IPO BELL RUNG · ${bidSum}× VALUATION`,
      title: `${chestTier} GRAND IPO JACKPOT!`,
      amountVal: total, currency: 'Dc',
      sub: `3 Auction Rounds + 2.2× ${chestTier} IPO Jackpot added to your treasury!`,
      btnText: 'COLLECT', autoMs: 2500, tierCls: chestTier === 'GRAND' || chestTier === 'MAJOR' ? 'tier-jackpot' : 'tier-mega',
    });
    checkAutoSmartStop('onBonus', `Global IPO Bell completed (+${fmtNum(total)} Dc)!`);
    updateHud();
    return total;
  }

  /* =========================================================================
     10. UNIFIED 7-ERA SPIN ENGINE, GOLDEN RELIC EVENT & PASSIVE TRIBUTE TICK
     ========================================================================= */
  function resetBaseModeHeader() {
    const vol = activeVolatility();
    const id = eraId();
    const h = eraHelpers();
    const vm = eraVolModes();
    const curVm = vm[vol] || vm.medium;
    const waysLabel = eraMeta().waysLabel;
    dom.modeBadge.className = vol === 'extreme' ? 'mode-pill extreme-pill' : (vol === 'high' ? 'mode-pill high-pill' : 'mode-pill');
    dom.modeBadge.textContent = `${curVm.name.toUpperCase()} · ${curVm.tag}`;
    dom.modeInfo.textContent = curVm.short;

    if (vol === 'extreme') {
      dom.modeRight.textContent = '2.2× BONUS PAYS';
    } else if (id === 'greece') {
      dom.modeRight.textContent = `+${h.cascadeStep.toFixed(2)}× CASCADE · 4,096 WAYS`;
    } else if (id === 'rome') {
      dom.modeRight.textContent = `DUEL +${h.duelBonusAdd}× · 1,024 WAYS`;
    } else if (id === 'norse') {
      dom.modeRight.textContent = `RUNES ×${(h.runeSpotScale || 1).toFixed(2)} · CLUSTERS`;
    } else if (id === 'camelot') {
      dom.modeRight.textContent = vol === 'high' ? `EXCALIBUR +2× · 1,024 WAYS` : `EXCALIBUR · 1,024 WAYS`;
    } else if (id === 'industrial') {
      dom.modeRight.textContent = vol === 'high' ? `GEARS ×1.45 · PAY ANYWHERE` : `GEAR MULTS · PAY ANYWHERE`;
    } else if (id === 'wwii') {
      dom.modeRight.textContent = vol === 'high' ? `RADAR 65% · 2× PARADROPS` : `RADAR LOCK · 1,024 WAYS`;
    } else if (id === 'apollo') {
      dom.modeRight.textContent = vol === 'high' ? `LASER 56% · +2 SPLITS` : `SPLIT WAYS · 1,024+`;
    } else if (id === 'modern') {
      dom.modeRight.textContent = vol === 'high' ? `OVERCLOCK WILDS · 42% NUDGE` : `5 LINES · AUTO-NUDGE`;
    } else {
      dom.modeRight.textContent = `${h.wildMult}× WILD · ${waysLabel}`;
    }
  }

  function handleSpinAction() {
    sfx.unlock();
    if (runtime.overlayResolver) { dismissCabinetOverlay(); return; }
    if (runtime.phase === 'IDLE') {
      triggerHaptic(12);
      sfx.leverPull();
      executeSpin(false);
    } else if (runtime.phase === 'SPINNING') {
      triggerHaptic(18);
      runtime.slamBoost = 1.48;
    }
  }

  async function executeSpin(isAuto = false) {
    if (runtime.phase !== 'IDLE') return;
    hideSymbolPopover();
    cleanupTransientFx();
    syncFastBonusFlag();
    const spinToken = runtime.runToken;
    runtime.phase = 'SPINNING';
    runtime.slamBoost = 1;
    dom.winCalloutBar.classList.remove('has-win');
    dom.winTallyNum.textContent = '0';
    updateSpinDeckUI();

    try {
      const id = eraId();
      const cfg = eraCfg();
      const { cols, rows } = eraMeta();
      const built = id === 'egypt' ? buildLiveStrips(state, getMeta()) : E.buildEraStrips(id, state, getMeta());
      const activeBaseStrips = built.base;
      const h = eraHelpers();
      const vol = h.volatility;
      const stake = getEffectiveStake();

      if (hasP1()) {
        for (const [tier, jcfg] of Object.entries(cfg.jackpots)) {
          if (jcfg.masteryOnly && !hasMastery()) continue;
          state.progMults[tier] = (state.progMults[tier] || 0) + jcfg.contrib;
        }
      }

      const stops = sampleStops(activeBaseStrips);
      const grid = buildGrid(activeBaseStrips, stops);
      const orbPrizes = {};
      if (hasP1()) {
        for (let c = 0; c < cols; c++) {
          for (let r = 0; r < rows; r++) {
            if (grid[c][r] === cfg.orbSym) orbPrizes[`${c},${r}`] = drawActiveOrbPrize();
          }
        }
      }

      dom.winTickerStops.textContent = `STOPS: [${stops.join(', ')}]`;
      dom.winTickerMsg.textContent = vol === 'extreme'
        ? `EXTREME BONUS HUNT — scanning ${cols}×${rows} Blank Stones for Bonus Symbols...`
        : (isAuto ? `Auto-Play spinning the ${cols}×${rows} ${eraMeta().name} CSPRNG reels...`
          : `Reels spinning on live ${eraMeta().name} Web Crypto CSPRNG strips...`);

      // For Rome, evaluate Gladiator Duel multipliers before animating; hide badges on landing so swords clash & spring-reveal them!
      const preRomeEv = id === 'rome' ? E.evaluateRomeGrid(grid.map((c) => [...c]), h, h.baseEraMult, stake, null) : null;
      await animateReelsToTarget(activeBaseStrips, stops, grid, orbPrizes, h.wildMult, stake);

      state.stats.spins++;
      if (vol === 'high') state.stats.highVolSpins = (state.stats.highVolSpins || 0) + 1;
      advanceBounty('spins', 1);

      if (id === 'egypt') {
        await resolveEgyptSpin(grid, orbPrizes, h, vol, stake);
      } else if (id === 'greece') {
        await resolveGreeceSpin(activeBaseStrips, stops, orbPrizes, h, vol, stake);
      } else if (id === 'rome') {
        await resolveRomeSpin(grid, preRomeEv, orbPrizes, h, vol, stake);
      } else if (id === 'norse') {
        await resolveNorseSpin(activeBaseStrips, stops, orbPrizes, h, vol, stake);
      } else if (id === 'camelot') {
        await resolveCamelotSpin(grid, orbPrizes, h, vol, stake);
      } else if (id === 'industrial') {
        await resolveIndustrialSpin(activeBaseStrips, stops, orbPrizes, h, vol, stake);
      } else if (id === 'wwii') {
        await resolveWwiiSpin(grid, orbPrizes, h, vol, stake);
      } else if (id === 'apollo') {
        await resolveApolloSpin(grid, orbPrizes, h, vol, stake);
      } else {
        await resolveModernSpin(activeBaseStrips, stops, orbPrizes, h, vol, stake);
      }

      sampleSessionPoint(true);
      const readyNow = isPrestigeReady();
      if (readyNow && !runtime.wasPrestigeReady) {
        runtime.wasPrestigeReady = true;
        checkAutoSmartStop('onPrestige', `Prestige ${state.ascensions + 1} is READY in ${eraMeta().name}!`);
      } else if (!readyNow) {
        runtime.wasPrestigeReady = false;
      }

      checkTrophies();
      updateHud();
      updateVesselsUI();
      updateSpinDeckUI();
      refreshShopAffordability();
      updateTabNotificationDots();
    } catch (err) {
      if (err && err.name === 'RunAbortedError') return;
      throw err;
    } finally {
      if (spinToken === runtime.runToken) {
        runtime.phase = 'IDLE';
        runtime.lastSpinEndAt = performance.now();
        if (eraId() !== 'modern') clearFxOverlay();
        hideCascadeMultPill();
        clearMobileBonusBanner();
        if (dom.cabinetOuter) dom.cabinetOuter.classList.remove('vault-active');
        setAmbienceIntensity(runtime.hotStreak >= 2);
        if (runtime.pendingVolatility) {
          const queuedVol = runtime.pendingVolatility;
          runtime.pendingVolatility = null;
          if (queuedVol !== state.volatility && (queuedVol !== 'extreme' || hasP1())) {
            applyVolatilityNow(queuedVol, { previewReels: !state.autoPlayOn, queued: true });
          } else {
            renderCraftTab();
            updateSpinDeckUI();
          }
        }
        resetBaseModeHeader();
        updateSpinDeckUI();
      }
    }
  }

  async function resolveEgyptSpin(grid, orbPrizes, h, vol, stake) {
    const ev = evaluateWaysGrid(grid, h.wildMult, h.baseEraMult, stake, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, h.extremeBonusMult);
    let streakMult = 1;
    if (ev.totalWin > 0) {
      runtime.hotStreak++;
      if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
      if (runtime.hotStreak === 3) { state.runFeats.hotStreaks3 = (state.runFeats.hotStreaks3 || 0) + 1; advanceBounty('streakHit', 1); }
      streakMult = getHotStreakMult(runtime.hotStreak);
    } else {
      runtime.hotStreak = 0;
    }
    const finalSpinWin = ev.totalWin * streakMult;

    renderStaticGrid(grid, orbPrizes, h.wildMult, stake, { winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0 });
    if (ev.wins.some((w) => w.sym === 'SUN')) advanceBounty('sunWays', 1);
    if (hasSunVault() && ev.orbCount > 0) advanceBounty('orbsLanded', ev.orbCount);
    if (hasSapphire() && ev.scCount > 0) advanceBounty('relicsLanded', ev.scCount);

    if (finalSpinWin > 0) {
      const isBigSpin = getPrestigeWinPct(finalSpinWin) >= 5;
      awardCredits(finalSpinWin, { popup: true, popupCls: isBigSpin ? 'big' : '' });
      dom.winTickerMsg.textContent = formatWaysCallout(ev.wins, streakMult) || `Scatter Win +${fmtNum(ev.scPay * streakMult)}`;
      if (!isBigSpin) sfx.win(0, runtime.hotStreak);
      await animateWinCountUp(finalSpinWin, isBigSpin ? 780 : 460);
      await maybeCelebrateTieredWin(finalSpinWin);
    } else {
      dom.winTickerMsg.textContent = vol === 'extreme'
        ? 'EXTREME BONUS HUNT — no base ways (Orbs & Relics only · ~2× Bonus Odds & 2.2× Pays!)'
        : 'No ways hit — build Hot Streaks & watch for Golden Sun Orbs & Bonus Relics!';
    }

    let popMask = 0;
    if (hasSapphire() && ev.coloredScatters.length > 0) {
      if (ev.scCount >= 3) popMask = ev.scMask;
      else {
        const pPop = getEffectivePopPermille(h);
        for (const bit of [BIT_B, BIT_G, BIT_R]) {
          if ((ev.scMask & bit) && csprngInt(1000) < pPop) popMask |= bit;
        }
      }
      await animateRelicOrbsToVessels(ev.coloredScatters, popMask);
    }

    if (hasSunVault() && ev.orbCount >= 6) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runSunVaultBonus(grid, orbPrizes, stake);
    }
    if (hasSapphire() && popMask) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      const chained = applyAstralTripleChain(popMask);
      state.stats.vesselPops++;
      if (chained === 7) state.stats.triplePops++;
      const initSp = ev.scCount >= 3 ? SCATTER_FS_INIT[Math.min(5, ev.scCount)] : POP_INIT_FS;
      await runFreeSpinsBonus(initSp, chained, maskToTitle(chained), stake);
    }
  }

  async function resolveGreeceSpin(strips, stops, orbPrizes, h, vol, stake) {
    const casc = E.resolveGreeceCascades(strips, stops, h, 1.0, stake * h.baseEraMult, false);
    let streakMult = 1;
    if (casc.totalWin > 0) {
      runtime.hotStreak++;
      if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
      streakMult = getHotStreakMult(runtime.hotStreak);
    } else {
      runtime.hotStreak = 0;
    }

    if (casc.cascadeCount >= 3) {
      state.runFeats.cascades3 = (state.runFeats.cascades3 || 0) + 1;
      advanceBounty('cascade3', 1);
    }

    let liveOrbs = { ...orbPrizes };
    for (let si = 0; si < casc.steps.length; si++) {
      const stp = casc.steps[si];
      if (stp.wins.some((w) => w.sym === 'ZEUS')) advanceBounty('topSymWays', 1);
      liveOrbs = await animateGreeceCascadeStep(stp, liveOrbs, h.wildMult, stake, streakMult, si, { label: 'ZEUS' });
    }

    const finalOrbs = {};
    if (hasP1()) {
      for (const pt of casc.pearlCoords) {
        const key = `${pt.col},${pt.row}`;
        finalOrbs[key] = liveOrbs[key] || E.drawEraOrbPrize('greece', hasMastery());
      }
    }
    renderStaticGrid(casc.finalGrid, finalOrbs, h.wildMult, stake);
    runtime.currentGrid = casc.finalGrid.map((col) => [...col]);
    setAmbienceIntensity(runtime.hotStreak >= 2);

    if (hasP1() && casc.pearlCoords.length > 0) advanceBounty('orbsLanded', casc.pearlCoords.length);

    const finalWin = casc.totalWin * streakMult;
    if (finalWin > 0) {
      const isBig = getPrestigeWinPct(finalWin) >= 5;
      awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
      if (!isBig) sfx.win(casc.cascadeCount >= 3 ? 1 : 0, runtime.hotStreak);
      await animateWinCountUp(finalWin, isBig ? 760 : 450);
      await maybeCelebrateTieredWin(finalWin);
    } else {
      dom.winTickerMsg.textContent = vol === 'extreme'
        ? 'EXTREME OLYMPUS HUNT — Pearls, Bolts, Oracles & Labyrinth Keys only (2.2× Bonus Pays!)'
        : 'No cascade hit — chain 3+ Lightning Cascades to amplify Zeus Multiplier!';
    }

    const pPop = getEffectivePopPermille(h);
    const boltPop = hasP2() && casc.boltCoords.length > 0 && (casc.boltCoords.length >= 3 || csprngInt(1000) < pPop * casc.boltCoords.length);
    const oraclePop = hasP3() && casc.oracleCoords.length > 0 && (casc.oracleCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * casc.oracleCoords.length);
    const labPop = hasP4() && casc.labCoords.length > 0 && (casc.labCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * casc.labCoords.length);

    const greeceScatters = [];
    if (hasP2()) for (const pt of casc.boltCoords) greeceScatters.push({ col: pt.col, row: pt.row, key: 'B' });
    if (hasP3()) for (const pt of casc.oracleCoords) greeceScatters.push({ col: pt.col, row: pt.row, key: 'G' });
    if (hasP4()) for (const pt of casc.labCoords) greeceScatters.push({ col: pt.col, row: pt.row, key: 'R' });
    const greecePopMask = (boltPop ? BIT_B : 0) | (oraclePop ? BIT_G : 0) | (labPop ? BIT_R : 0);
    if (greeceScatters.length) await animateRelicOrbsToVessels(greeceScatters, greecePopMask);

    if (hasP1() && casc.pearlCoords.length >= 6) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runPoseidonCollectorBonus(casc.pearlCoords, stake);
    }
    if (boltPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runOlympusFreeSpins(stake, 1.0);
    }
    if (oraclePop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runOracleWheelBonus(stake);
    }
    if (labPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runLabyrinthBonus(stake);
    }
  }

  async function resolveRomeSpin(grid, ev, orbPrizes, h, vol, stake) {
    let streakMult = 1;
    if (ev.totalWin > 0) {
      runtime.hotStreak++;
      if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
      streakMult = getHotStreakMult(runtime.hotStreak);
    } else {
      runtime.hotStreak = 0;
    }

    const duelKeys = Object.keys(ev.duelMults || {});
    if (duelKeys.length > 0) {
      await animateRomeDuelReveal(ev.duelMults, grid, orbPrizes, h.wildMult, stake, {
        winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0,
      });
    } else {
      renderStaticGrid(grid, orbPrizes, h.wildMult, stake, { winCellMask: ev.winCellMask, anyWin: ev.wins.length > 0, duelMults: ev.duelMults });
    }
    if (ev.maxDuelMult >= 5 && ev.totalWin > 0) {
      state.runFeats.duels5x = (state.runFeats.duels5x || 0) + 1;
      advanceBounty('duelWin5x', 1);
    }
    setAmbienceIntensity(runtime.hotStreak >= 2);
    if (ev.wins.some((w) => w.sym === 'CAESAR')) advanceBounty('topSymWays', 1);
    if (hasP1() && ev.denariusCoords.length > 0) advanceBounty('orbsLanded', ev.denariusCoords.length);

    const finalWin = ev.totalWin * streakMult;
    if (finalWin > 0) {
      const isBig = getPrestigeWinPct(finalWin) >= 5;
      awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
      dom.winTickerMsg.textContent = formatWaysCallout(ev.wins, streakMult);
      if (!isBig) sfx.win(ev.maxDuelMult >= 5 ? 1 : 0, runtime.hotStreak);
      await animateWinCountUp(finalWin, isBig ? 760 : 450);
      await maybeCelebrateTieredWin(finalWin);
    } else {
      dom.winTickerMsg.textContent = vol === 'extreme'
        ? 'EXTREME IMPERIAL HUNT — Denarii, Arena Battles & Chariot Races only (2.2× Bonus Pays!)'
        : 'No arena hit — Gladiator Wilds clash for up to 10× Duel Multipliers!';
    }

    const pPop = getEffectivePopPermille(h);
    const arenaPop = hasP2() && ev.arenaCoords.length > 0 && (ev.arenaCoords.length >= 3 || csprngInt(1000) < pPop * ev.arenaCoords.length);
    const racePop = hasP3() && ev.raceCoords.length > 0 && (ev.raceCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.raceCoords.length);

    const romeScatters = [];
    if (hasP2()) for (const pt of ev.arenaCoords) romeScatters.push({ col: pt.col, row: pt.row, key: 'B' });
    if (hasP3()) for (const pt of ev.raceCoords) romeScatters.push({ col: pt.col, row: pt.row, key: 'G' });
    const romePopMask = (arenaPop ? BIT_B : 0) | (racePop ? BIT_G : 0);
    if (romeScatters.length) await animateRelicOrbsToVessels(romeScatters, romePopMask);

    if (hasP1() && ev.denariusCoords.length >= 6) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runCaesarTriumphBonus(ev.denariusCoords, stake);
    }
    if (arenaPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runColosseumFreeSpins(stake);
    }
    if (racePop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runChariotRaceBonus(stake);
    }
  }

  async function resolveNorseSpin(strips, stops, orbPrizes, h, vol, stake) {
    const res = E.resolveNorseClusters(strips, stops, h, E.createEmptyRuneSpots(), stake, false, h.baseEraMult);
    let streakMult = 1;
    if (res.totalWin > 0) {
      runtime.hotStreak++;
      if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
      streakMult = getHotStreakMult(runtime.hotStreak);
    } else {
      runtime.hotStreak = 0;
    }

    if (res.maxClusterSize >= 8) {
      state.runFeats.clusters8 = (state.runFeats.clusters8 || 0) + 1;
      advanceBounty('cluster8', 1);
    }
    if (res.cascadeCount >= 3) {
      state.runFeats.cascades3 = (state.runFeats.cascades3 || 0) + 1;
    }

    let liveOrbs = { ...orbPrizes };
    for (let si = 0; si < res.steps.length; si++) {
      const stp = res.steps[si];
      if (stp.wins.some((w) => w.sym === 'ODIN')) advanceBounty('topSymWays', 1);
      liveOrbs = await animateNorseClusterStep(stp, liveOrbs, h.wildMult, stake, streakMult, si, { label: 'RUNES' });
    }

    const finalOrbs = {};
    if (hasP1()) {
      for (const pt of res.orbCoords) {
        const key = `${pt.col},${pt.row}`;
        finalOrbs[key] = liveOrbs[key] || E.drawEraOrbPrize('norse', hasMastery());
      }
    }
    const lastSpots = res.steps.length ? res.steps[res.steps.length - 1].afterSpots : null;
    renderStaticGrid(res.finalGrid, finalOrbs, h.wildMult, stake, { runeSpots: lastSpots });
    runtime.currentGrid = res.finalGrid.map((col) => [...col]);
    setAmbienceIntensity(runtime.hotStreak >= 2);

    if (hasP1() && res.orbCoords.length > 0) advanceBounty('orbsLanded', res.orbCoords.length);

    const finalWin = res.totalWin * streakMult;
    if (finalWin > 0) {
      const isBig = getPrestigeWinPct(finalWin) >= 5;
      awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
      if (!isBig) sfx.win(res.cascadeCount >= 3 ? 1 : 0, runtime.hotStreak);
      await animateWinCountUp(finalWin, isBig ? 760 : 450);
      await maybeCelebrateTieredWin(finalWin);
    } else {
      dom.winTickerMsg.textContent = vol === 'extreme'
        ? 'EXTREME VALHALLA HUNT — Bifrost Orbs, Ragnarok Horns & Yggdrasil only (2.2× Bonus Pays!)'
        : 'No 5+ cluster hit — chain Frost Cascades to charge glowing 2×–64× Rune Spots!';
    }

    const pPop = getEffectivePopPermille(h);
    const fsPop = hasP2() && res.fsCoords.length > 0 && (res.fsCoords.length >= 3 || csprngInt(1000) < pPop * res.fsCoords.length);
    const wheelPop = hasP3() && res.wheelCoords.length > 0 && (res.wheelCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * res.wheelCoords.length);

    const norseScatters = [];
    if (hasP2()) for (const pt of res.fsCoords) norseScatters.push({ col: pt.col, row: pt.row, key: 'B' });
    if (hasP3()) for (const pt of res.wheelCoords) norseScatters.push({ col: pt.col, row: pt.row, key: 'G' });
    const norsePopMask = (fsPop ? BIT_B : 0) | (wheelPop ? BIT_G : 0);
    if (norseScatters.length) await animateRelicOrbsToVessels(norseScatters, norsePopMask);

    if (hasP1() && res.orbCoords.length >= 6) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runValhallaHoardBonus(res.orbCoords, stake);
    }
    if (fsPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runRagnarokFreeSpins(stake, 0);
    }
    if (wheelPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runNineRealmsWheelBonus(stake);
    }
  }

  async function resolveCamelotSpin(grid, orbPrizes, h, vol, stake) {
    const ev = E.evaluateCamelotGrid(grid, h, h.baseEraMult, stake);
    let streakMult = 1;
    if (ev.totalWin > 0) {
      runtime.hotStreak++;
      if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
      streakMult = getHotStreakMult(runtime.hotStreak);
    } else {
      runtime.hotStreak = 0;
    }

    await animateCamelotReveal(ev, grid, orbPrizes, h.wildMult, stake);
    runtime.currentGrid = ev.resolvedGrid.map((col) => [...col]);
    setAmbienceIntensity(runtime.hotStreak >= 2);

    if (ev.mysteryCoords.length > 0 && ev.totalWin > 0) {
      state.runFeats.mysteryHits = (state.runFeats.mysteryHits || 0) + 1;
      advanceBounty('mysteryHits', 1);
    }
    if (ev.wins.some((w) => w.sym === 'ARTHUR')) advanceBounty('topSymWays', 1);
    if (hasP1() && ev.sovereignCoords.length > 0) advanceBounty('orbsLanded', ev.sovereignCoords.length);

    const finalWin = ev.totalWin * streakMult;
    if (finalWin > 0) {
      const isBig = getPrestigeWinPct(finalWin) >= 5;
      awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
      dom.winTickerMsg.textContent = formatWaysCallout(ev.wins, streakMult);
      if (!isBig) sfx.win(Object.keys(ev.expandedReels).length > 0 ? 1 : 0, runtime.hotStreak);
      await animateWinCountUp(finalWin, isBig ? 760 : 450);
      await maybeCelebrateTieredWin(finalWin);
    } else {
      dom.winTickerMsg.textContent = vol === 'extreme'
        ? 'EXTREME CAMELOT HUNT — Sovereigns, Siege Banners, Jousting Lances & Dragon Lair Keys only (2.2× Pays!)'
        : 'No ways hit — watch for Knight Mystery Shields & Excalibur Expanding Wild Reels!';
    }

    const pPop = getEffectivePopPermille(h);
    const siegePop = hasP2() && ev.siegeCoords.length > 0 && (ev.siegeCoords.length >= 3 || csprngInt(1000) < pPop * ev.siegeCoords.length);
    const joustPop = hasP3() && ev.joustCoords.length > 0 && (ev.joustCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.joustCoords.length);
    const lairPop = hasP4() && ev.lairCoords.length > 0 && (ev.lairCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * ev.lairCoords.length);

    const camelotScatters = [];
    if (hasP2()) for (const pt of ev.siegeCoords) camelotScatters.push({ col: pt.col, row: pt.row, key: 'B' });
    if (hasP3()) for (const pt of ev.joustCoords) camelotScatters.push({ col: pt.col, row: pt.row, key: 'G' });
    if (hasP4()) for (const pt of ev.lairCoords) camelotScatters.push({ col: pt.col, row: pt.row, key: 'R' });
    const camelotPopMask = (siegePop ? BIT_B : 0) | (joustPop ? BIT_G : 0) | (lairPop ? BIT_R : 0);
    if (camelotScatters.length) await animateRelicOrbsToVessels(camelotScatters, camelotPopMask);

    if (hasP1() && ev.sovereignCoords.length >= 6) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runDragonHoardBonus(ev.sovereignCoords, stake);
    }
    if (siegePop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runCamelotSiegeFreeSpins(stake, 0, 0);
    }
    if (joustPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runJoustTournamentBonus(stake);
    }
    if (lairPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runDragonLairBonus(stake);
    }
  }

  async function animateIndustrialGearReveal(grid, gearValGrid, gearCoords, orbMap, wildMult, stake) {
    const gears = [];
    if (Array.isArray(gearCoords) && gearCoords.length) {
      for (const pt of gearCoords) {
        const val = gearValGrid?.[pt.col]?.[pt.row];
        if (val) gears.push({ c: pt.col, r: pt.row, key: `${pt.col},${pt.row}`, val });
      }
    } else {
      for (let c = 0; c < 6; c++) {
        for (let r = 0; r < 5; r++) {
          if (grid[c][r] === 'GEAR_MULT' && gearValGrid?.[c]?.[r]) {
            gears.push({ c, r, key: `${c},${r}`, val: gearValGrid[c][r] });
          }
        }
      }
    }
    if (!gears.length) return;

    const spinSet = new Set(gears.map((g) => g.key));
    renderStaticGrid(grid, orbMap, wildMult, stake, { gearValGrid, gearSpinSet: spinSet });

    if (!document.hidden) {
      const rollPool = [2, 3, 5, 8, 10, 15, 25, 50];
      const tickMs = Math.max(42, Math.round(76 / getActiveSpinSpeed()));
      for (let t = 0; t < 4; t++) {
        for (let gi = 0; gi < gears.length; gi++) {
          const g = gears[gi];
          const txtEl = dom.reelTracks[g.c]?.children[g.r]?.querySelector('.gear-mult-text');
          if (txtEl) {
            const sample = rollPool[(t * 2 + gi * 3 + csprngInt(rollPool.length)) % rollPool.length];
            txtEl.textContent = `${sample}×`;
          }
        }
        sfx.safeDialClick();
        await sleep(tickMs);
      }
    }

    let peakVal = 0;
    for (const g of gears) if (g.val > peakVal) peakVal = g.val;
    renderStaticGrid(grid, orbMap, wildMult, stake, { gearValGrid, gearRevealSet: spinSet });
    sfx.win(0, peakVal >= 15 ? 3 : 1);
    if (!document.hidden) {
      await sleep(Math.max(85, Math.round(170 / getActiveSpinSpeed())));
    }
  }

  async function animateIndustrialTumbleStep(step, orbMap, wildMult, stake, factoryMult = 1, stepIdx = 0) {
    renderStaticGrid(step.grid, orbMap, wildMult, stake, { winCellMask: step.winCellMask, anyWin: true, gearHideVal: true });
    const winPts = [];
    for (let c = 0; c < 6; c++) for (let r = 0; r < 5; r++) if (step.shatterMask[c][r]) winPts.push({ col: c, row: r });
    sfx.cascadePop(stepIdx + 1);
    if (winPts.length) spawnGridWinPopup(winPts, `+${fmtNum(step.stepRawWin * factoryMult)} Bn`);
    await sleep(Math.round(310 / getActiveSpinSpeed()));

    for (const pt of winPts) {
      const cellEl = dom.reelTracks[pt.col]?.children[pt.row];
      if (cellEl) cellEl.classList.add('steam-shatter');
    }
    await sleep(Math.round(240 / getActiveSpinSpeed()));

    const nextOrbs = {};
    for (let c = 0; c < 6; c++) {
      for (let r = 0; r < 5; r++) {
        if (step.nextGrid[c][r] === 'BULLION') {
          const srcRow = r - step.dropRows[c][r];
          const prevKey = `${c},${srcRow}`;
          nextOrbs[`${c},${r}`] = (srcRow >= 0 && orbMap[prevKey]) ? orbMap[prevKey] : E.drawEraOrbPrize('industrial', hasMastery());
        }
      }
    }
    Object.keys(orbMap).forEach((k) => delete orbMap[k]);
    Object.assign(orbMap, nextOrbs);

    renderStaticGrid(step.nextGrid, orbMap, wildMult, stake, { gearHideVal: true });
    const cellH = getCellHeight();
    const fallMs = Math.round(290 / getActiveSpinSpeed());
    for (let c = 0; c < 6; c++) {
      const track = dom.reelTracks[c];
      for (let r = 0; r < 5; r++) {
        const drop = step.dropRows[c][r];
        if (drop > 0 && track.children[r]) {
          const cell = track.children[r];
          cell.style.transition = 'none';
          cell.style.transform = `translateY(${Math.round(-drop * cellH)}px)`;
        }
      }
    }
    void dom.reelsViewport.offsetHeight;
    for (let c = 0; c < 6; c++) {
      const track = dom.reelTracks[c];
      for (let r = 0; r < 5; r++) {
        const drop = step.dropRows[c][r];
        if (drop > 0 && track.children[r]) {
          const cell = track.children[r];
          cell.style.transition = `transform ${fallMs}ms cubic-bezier(0.22, 0.9, 0.34, 1)`;
          cell.style.transform = 'translateY(0px)';
        }
      }
    }
    await sleep(fallMs + 30);
    sfx.cascadeLand();
    for (let c = 0; c < 6; c++) {
      const track = dom.reelTracks[c];
      for (let r = 0; r < 5; r++) {
        if (track.children[r]) { track.children[r].style.transition = ''; track.children[r].style.transform = ''; }
      }
    }
  }

  async function resolveIndustrialSpin(strips, stops, orbPrizes, h, vol, stake) {
    const res = E.resolveIndustrialTumbles(strips, stops, h, 1, stake, false, h.baseEraMult);
    let streakMult = 1;
    if (res.totalWin > 0) {
      runtime.hotStreak++;
      if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
      streakMult = getHotStreakMult(runtime.hotStreak);
    } else {
      runtime.hotStreak = 0;
    }

    const liveOrbs = { ...orbPrizes };
    const initGrid = res.steps.length ? res.steps[0].grid : res.finalGrid;
    renderStaticGrid(initGrid, liveOrbs, h.wildMult, stake, { gearHideVal: true });

    for (let si = 0; si < res.steps.length; si++) {
      await animateIndustrialTumbleStep(res.steps[si], liveOrbs, h.wildMult, stake, 1, si);
    }

    if (res.rawSpinWin > 0 && res.spinGearSum > 0) {
      await animateIndustrialGearReveal(res.finalGrid, res.finalGearValGrid, res.gearCoords, liveOrbs, h.wildMult, stake);
      const litSet = new Set(res.gearCoords.map((pt) => `${pt.col},${pt.row}`));
      renderStaticGrid(res.finalGrid, liveOrbs, h.wildMult, stake, { gearValGrid: res.finalGearValGrid, gearLitSet: litSet });
      showCascadeMultPill(res.spinGearSum, 'GEARS');
      sfx.win(1, Math.min(8, res.gearCoords.length + 2));
      spawnGridWinPopup(res.gearCoords, `BRASS GEARS: ${res.spinGearSum}×!`);
      await sleep(Math.round(420 / getActiveSpinSpeed()));
      state.runFeats.gearWins = (state.runFeats.gearWins || 0) + 1;
      advanceBounty('gearWins', 1);
    }
    hideCascadeMultPill();

    runtime.currentGrid = res.finalGrid.map((col) => [...col]);
    setAmbienceIntensity(runtime.hotStreak >= 2);
    if (res.steps.some((st) => st.wins.some((w) => w.sym === 'LOCO'))) advanceBounty('topSymWays', 1);
    if (hasP1() && res.bullionCoords.length > 0) advanceBounty('orbsLanded', res.bullionCoords.length);

    const finalWin = res.totalWin * streakMult;
    if (finalWin > 0) {
      const isBig = getPrestigeWinPct(finalWin) >= 5;
      awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
      const gTag = res.spinGearSum > 0 ? ` × ${res.spinGearSum}× GEARS` : '';
      dom.winTickerMsg.textContent = `STEAM TUMBLE ×${res.cascadeCount}${gTag} → +${fmtNum(finalWin)} Bn!`;
      if (!isBig) sfx.win(res.spinGearSum > 0 ? 1 : 0, runtime.hotStreak);
      await animateWinCountUp(finalWin, isBig ? 740 : 440);
      await maybeCelebrateTieredWin(finalWin);
    } else {
      dom.winTickerMsg.textContent = vol === 'extreme'
        ? 'EXTREME IRONWORKS HUNT — Bullion, Boilers, Rail Tickets & Vault Keys only (2.2× Pays!)'
        : 'No 8+ Pay-Anywhere match — land 8+ anywhere for Steam Tumbles & 2×–50× Brass Gears!';
    }

    const pPop = getEffectivePopPermille(h);
    const boilerPop = hasP2() && res.boilerCoords.length > 0 && (res.boilerCoords.length >= 3 || csprngInt(1000) < pPop * res.boilerCoords.length);
    const railPop = hasP3() && res.railCoords.length > 0 && (res.railCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * res.railCoords.length);
    const safePop = hasP4() && res.safeCoords.length > 0 && (res.safeCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * res.safeCoords.length);

    const indScatters = [];
    if (hasP2()) for (const pt of res.boilerCoords) indScatters.push({ col: pt.col, row: pt.row, key: 'B' });
    if (hasP3()) for (const pt of res.railCoords) indScatters.push({ col: pt.col, row: pt.row, key: 'G' });
    if (hasP4()) for (const pt of res.safeCoords) indScatters.push({ col: pt.col, row: pt.row, key: 'R' });
    const indPopMask = (boilerPop ? BIT_B : 0) | (railPop ? BIT_G : 0) | (safePop ? BIT_R : 0);
    if (indScatters.length) await animateRelicOrbsToVessels(indScatters, indPopMask);

    if (hasP1() && res.bullionCoords.length >= 6) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runIronFoundryBonus(res.bullionCoords, stake);
    }
    if (boilerPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runSteamworksFreeSpins(stake, 0, 3);
    }
    if (railPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runRailRaceBonus(stake);
    }
    if (safePop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runVaultHeistBonus(stake);
    }
  }

  async function animateWwiiTacticalReveal(ev, orbPrizes, wildMult, stake) {
    const paraSet = new Set(ev.paraDrops.map((pt) => `${pt.col},${pt.row}`));
    const newRadarSet = new Set(ev.newRadarCells.map((pt) => `${pt.col},${pt.row}`));
    if (paraSet.size > 0 || newRadarSet.size > 0) {
      if (newRadarSet.size > 0 && !document.hidden && dom.reelsViewport) {
        const beam = document.createElement('div');
        beam.className = 'radar-scan-sweep-line';
        dom.reelsViewport.appendChild(beam);
        sfx.radarPing(); triggerHaptic(14);
        setTimeout(() => beam.remove(), 580);
      }
      if (paraSet.size > 0 && !document.hidden && dom.reelsViewport) {
        for (const pt of ev.paraDrops) {
          const { cx, cy } = getCellCenterInViewport(pt.col, pt.row);
          const chute = document.createElement('div');
          chute.className = 'paratrooper-canopy-fx';
          chute.style.left = `${cx.toFixed(1)}px`;
          chute.style.top = `${cy.toFixed(1)}px`;
          chute.innerHTML = `<svg viewBox="0 0 60 60" width="46" height="46"><path d="M6,28 A24,20 0 0,1 54,28 Z" fill="#eef6ea" stroke="#5cf59b" stroke-width="2.5"/><line x1="12" y1="28" x2="30" y2="48" stroke="#ffe484" stroke-width="2"/><line x1="30" y1="28" x2="30" y2="48" stroke="#ffe484" stroke-width="2"/><line x1="48" y1="28" x2="30" y2="48" stroke="#ffe484" stroke-width="2"/><circle cx="30" cy="49" r="5" fill="#ffe484"/></svg>`;
          dom.reelsViewport.appendChild(chute);
          setTimeout(() => chute.remove(), 600);
        }
      }
      renderStaticGrid(ev.resolvedGrid, orbPrizes, wildMult, stake, {
        radarLocks: ev.radarLocks, newRadarSet, paraDropSet: paraSet,
      });
      if (paraSet.size > 0) {
        sfx.mysteryFlip();
        spawnGridWinPopup(ev.paraDrops, `PARATROOPER WILD${paraSet.size > 1 ? 'S' : ''} DROPPED!`);
      }
      if (newRadarSet.size > 0) {
        const upg = ev.newRadarCells.some((c) => c.upgraded);
        spawnGridWinPopup(ev.newRadarCells, upg ? `RADAR UPGRADE ${Math.max(...ev.newRadarCells.map((x) => x.mult))}×!` : `RADAR LOCK-ON!`);
      }
      await sleep(Math.round(480 / getActiveSpinSpeed()));
    }
    if (ev.totalWin > 0) {
      renderStaticGrid(ev.resolvedGrid, orbPrizes, wildMult, stake, {
        winCellMask: ev.winCellMask, anyWin: true, radarLocks: ev.radarLocks,
      });
    } else if (Object.keys(ev.radarLocks).length > 0) {
      renderStaticGrid(ev.resolvedGrid, orbPrizes, wildMult, stake, { radarLocks: ev.radarLocks });
    }
  }

  async function resolveWwiiSpin(grid, orbPrizes, h, vol, stake) {
    const ev = E.evaluateWwiiGrid(grid, h, h.baseEraMult, stake);
    let streakMult = 1;
    if (ev.totalWin > 0) {
      runtime.hotStreak++;
      if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
      streakMult = getHotStreakMult(runtime.hotStreak);
    } else {
      runtime.hotStreak = 0;
    }

    await animateWwiiTacticalReveal(ev, orbPrizes, h.wildMult, stake);
    runtime.currentGrid = ev.resolvedGrid.map((col) => [...col]);
    setAmbienceIntensity(runtime.hotStreak >= 2);

    if (ev.radarTriggered && ev.totalWin > 0) {
      state.runFeats.radarHits = (state.runFeats.radarHits || 0) + 1;
      advanceBounty('radarHits', 1);
    }
    if (ev.wins.some((w) => w.sym === 'SPITFIRE')) advanceBounty('topSymWays', 1);
    if (hasP1() && ev.bondCoords.length > 0) advanceBounty('orbsLanded', ev.bondCoords.length);

    const finalWin = ev.totalWin * streakMult;
    if (finalWin > 0) {
      const isBig = getPrestigeWinPct(finalWin) >= 5;
      awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
      dom.winTickerMsg.textContent = formatWaysCallout(ev.wins, streakMult, ev.radarTriggered ? 'RADAR LOCK' : '');
      if (!isBig) sfx.win(ev.radarTriggered ? 1 : 0, runtime.hotStreak);
      await animateWinCountUp(finalWin, isBig ? 740 : 440);
      await maybeCelebrateTieredWin(finalWin);
    } else {
      dom.winTickerMsg.textContent = vol === 'extreme'
        ? 'EXTREME WWII HUNT — War Bonds, Airborne Wings, Convoys & Enigma Rotors only (2.2× Pays!)'
        : 'No ways hit — watch for Sweeping Radar Lock-On crosshairs & Paratrooper Wild Drops!';
    }

    const pPop = getEffectivePopPermille(h);
    const blitzPop = hasP2() && ev.blitzCoords.length > 0 && (ev.blitzCoords.length >= 3 || csprngInt(1000) < pPop * ev.blitzCoords.length);
    const convoyPop = hasP3() && ev.convoyCoords.length > 0 && (ev.convoyCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.convoyCoords.length);
    const cipherPop = hasP4() && ev.cipherCoords.length > 0 && (ev.cipherCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * ev.cipherCoords.length);

    const wwiiScatters = [];
    if (hasP2()) for (const pt of ev.blitzCoords) wwiiScatters.push({ col: pt.col, row: pt.row, key: 'B' });
    if (hasP3()) for (const pt of ev.convoyCoords) wwiiScatters.push({ col: pt.col, row: pt.row, key: 'G' });
    if (hasP4()) for (const pt of ev.cipherCoords) wwiiScatters.push({ col: pt.col, row: pt.row, key: 'R' });
    const wwiiPopMask = (blitzPop ? BIT_B : 0) | (convoyPop ? BIT_G : 0) | (cipherPop ? BIT_R : 0);
    if (wwiiScatters.length) await animateRelicOrbsToVessels(wwiiScatters, wwiiPopMask);

    if (hasP1() && ev.bondCoords.length >= 6) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runBattleshipStrikeBonus(ev.bondCoords, stake);
    }
    if (blitzPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runAirborneFreeSpins(stake, 0, null);
    }
    if (convoyPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runConvoyEscortBonus(stake);
    }
    if (cipherPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runEnigmaCipherBonus(stake);
    }
  }

  async function animateApolloReveal(ev, orbPrizes, wildMult, stake, lockedSplits = null, rawGrid = null, prevLockedSplits = null) {
    const splitPopSet = new Set(ev.splitEvents.map((s) => `${s.col},${s.row}`));
    const animateCols = new Set(ev.splitEvents.map((s) => s.col));
    const preLaserGrid = (rawGrid && ev.laserEvents.length > 0)
      ? rawGrid.map((col, c) => col.map((s, r) => (ev.splitMap[`${c},${r}`] ? ev.splitMap[`${c},${r}`].sym : s)))
      : ev.resolvedGrid;
    if (ev.splitEvents.length > 0 && !document.hidden) {
      sfx.telemetryBeep();
      if (rawGrid) {
        renderStaticGrid(rawGrid, orbPrizes, wildMult, stake, { splitChargeSet: splitPopSet, lockedSplits: prevLockedSplits });
        await sleep(Math.round(145 / getActiveSpinSpeed()));
      }
      renderStaticGrid(preLaserGrid, orbPrizes, wildMult, stake, {
        splitMap: ev.splitMap, splitPopSet, lockedSplits, splitAnimate: true, animateCols,
      });
      spawnGridWinPopup(ev.splitEvents.map((s) => ({ col: s.col, row: s.row })), `${ev.totalWays.toLocaleString()} WAYS!`);
      await sleep(Math.round(440 / getActiveSpinSpeed()));
    }
    if (ev.laserEvents.length > 0 && !document.hidden && dom.fxOverlaySvg) {
      sfx.laserZap();
      renderStaticGrid(ev.resolvedGrid, orbPrizes, wildMult, stake, {
        duelMults: ev.laserMap, revealDuelSet: new Set(ev.laserEvents.map((l) => `${l.col},${l.row}`)),
        splitMap: ev.splitMap, lockedSplits,
      });
      const vpW = dom.reelsViewport.clientWidth || 420;
      const lines = ev.laserEvents.map((le) => {
        const pt = getCellCenterInViewport(le.col, le.row);
        return `<line class="apollo-laser-line" x1="${(vpW * 0.5).toFixed(1)}" y1="-6" x2="${pt.cx.toFixed(1)}" y2="${pt.cy.toFixed(1)}"/>
                <line class="apollo-laser-core" x1="${(vpW * 0.5).toFixed(1)}" y1="-6" x2="${pt.cx.toFixed(1)}" y2="${pt.cy.toFixed(1)}"/>`;
      }).join('');
      dom.fxOverlaySvg.innerHTML = lines;
      spawnGridWinPopup(ev.laserEvents.map((l) => ({ col: l.col, row: l.row })), `LASER WILD ${ev.laserEvents.map((l) => `${l.mult}×`).join(' + ')}!`);
      await sleep(Math.round(380 / getActiveSpinSpeed()));
      clearFxOverlay();
    }
    renderStaticGrid(ev.resolvedGrid, orbPrizes, wildMult, stake, {
      winCellMask: ev.totalWin > 0 ? ev.winCellMask : null,
      anyWin: ev.totalWin > 0,
      duelMults: ev.laserMap,
      splitMap: ev.splitMap,
      lockedSplits,
    });
  }

  async function resolveApolloSpin(grid, orbPrizes, h, vol, stake) {
    const ev = E.evaluateApolloGrid(grid, h, h.baseEraMult, stake);
    let streakMult = 1;
    if (ev.totalWin > 0) {
      runtime.hotStreak++;
      if (runtime.hotStreak > state.stats.bestStreak) state.stats.bestStreak = runtime.hotStreak;
      streakMult = getHotStreakMult(runtime.hotStreak);
    } else {
      runtime.hotStreak = 0;
    }

    await animateApolloReveal(ev, orbPrizes, h.wildMult, stake, null, grid);
    runtime.currentGrid = ev.resolvedGrid.map((col) => [...col]);
    setAmbienceIntensity(runtime.hotStreak >= 2);

    const featTriggered = ev.splitEvents.length > 0 || ev.laserEvents.length > 0;
    if (featTriggered && ev.totalWin > 0) {
      state.runFeats.splitHits = (state.runFeats.splitHits || 0) + 1;
      advanceBounty('splitHits', 1);
    }
    if (ev.wins.some((w) => w.sym === 'SATURN')) advanceBounty('topSymWays', 1);
    if (hasP1() && ev.podCoords.length > 0) advanceBounty('orbsLanded', ev.podCoords.length);

    const finalWin = ev.totalWin * streakMult;
    if (finalWin > 0) {
      const isBig = getPrestigeWinPct(finalWin) >= 5;
      awardCredits(finalWin, { popup: true, popupCls: isBig ? 'big' : '' });
      const tag = ev.totalWays > 1024 ? `${ev.totalWays.toLocaleString()} WAYS` : (ev.laserEvents.length ? 'LASER WILD' : '');
      dom.winTickerMsg.textContent = formatWaysCallout(ev.wins.map((w) => ({ ...w, count: w.len, effWays: w.ways, payout: w.amount })), streakMult, tag);
      if (!isBig) sfx.win(featTriggered ? 1 : 0, runtime.hotStreak);
      await animateWinCountUp(finalWin, isBig ? 740 : 440);
      await maybeCelebrateTieredWin(finalWin);
    } else {
      dom.winTickerMsg.textContent = vol === 'extreme'
        ? 'DEEP SPACE HUNT — Lunar Pods & Apollo Mission Scatters only (2.2× Pays!)'
        : 'No ways hit — watch for Orbital Split-Boosters (up to 16,807+ Ways) & Satellite Laser Wilds!';
    }

    const pPop = getEffectivePopPermille(h);
    const orbitPop = hasP2() && ev.orbitCoords.length > 0 && (ev.orbitCoords.length >= 3 || csprngInt(1000) < pPop * ev.orbitCoords.length);
    const ascentPop = hasP3() && ev.ascentCoords.length > 0 && (ev.ascentCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.85) * ev.ascentCoords.length);
    const descentPop = hasP4() && ev.descentCoords.length > 0 && (ev.descentCoords.length >= 3 || csprngInt(1000) < Math.round(pPop * 0.75) * ev.descentCoords.length);

    const apolloScatters = [];
    if (hasP2()) for (const pt of ev.orbitCoords) apolloScatters.push({ col: pt.col, row: pt.row, key: 'B' });
    if (hasP3()) for (const pt of ev.ascentCoords) apolloScatters.push({ col: pt.col, row: pt.row, key: 'G' });
    if (hasP4()) for (const pt of ev.descentCoords) apolloScatters.push({ col: pt.col, row: pt.row, key: 'R' });
    const apolloPopMask = (orbitPop ? BIT_B : 0) | (ascentPop ? BIT_G : 0) | (descentPop ? BIT_R : 0);
    if (apolloScatters.length) await animateRelicOrbsToVessels(apolloScatters, apolloPopMask);

    if (hasP1() && ev.podCoords.length >= 6) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runLunarLandingBonus(ev.podCoords, stake);
    }
    if (orbitPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runApolloOrbitalFreeSpins(stake, 0, null, 1);
    }
    if (ascentPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runRocketAscentBonus(stake);
    }
    if (descentPop) {
      runtime.phase = 'BONUS';
      if (vol === 'extreme') state.stats.extremeBonuses = (state.stats.extremeBonuses || 0) + 1;
      await runEagleDescentBonus(stake);
    }
  }

  function spawnGoldenScarab() {
    if (rootState.inBlackjack) return;
    if (runtime.activeScarabEl) return;
    if (window.innerWidth <= 820 && dom.app && dom.app.getAttribute('data-mobile-view') !== 'play') {
      runtime.nextScarabAt = performance.now() + 4500;
      return;
    }
    const fromLeft = csprngInt(2) === 0;
    const startY = 18 + csprngInt(54);
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'golden-scarab-event';
    const id = eraId();
    const titleName = id === 'greece' ? 'Golden Owl of Athena'
      : id === 'rome' ? 'Imperial Golden Eagle'
      : id === 'norse' ? 'Valkyrie Golden Raven'
      : id === 'camelot' ? 'Crimson Royal Dragon'
      : id === 'industrial' ? 'Golden Brass Airship'
      : id === 'wwii' ? 'Allied Spitfire Ace'
      : id === 'apollo' ? 'Apollo Command Module'
      : id === 'modern' ? 'Quantum Delivery Drone'
      : 'Golden Scarab';
    el.title = `Click the drifting ${titleName} for a Blessing!`;
    el.innerHTML = id === 'greece'
      ? E.getEraSymbolSVG('greece', 'ATHENA')
      : id === 'rome'
        ? E.getEraSymbolSVG('rome', 'EAGLE')
        : id === 'norse'
          ? E.getEraSymbolSVG('norse', 'RAVEN')
          : id === 'camelot'
            ? E.getEraSymbolSVG('camelot', 'DRAGON')
            : id === 'industrial'
              ? E.getEraSymbolSVG('industrial', 'AIRSHIP')
              : id === 'wwii'
                ? E.getEraSymbolSVG('wwii', 'SPITFIRE')
                : id === 'apollo'
                  ? E.getEraSymbolSVG('apollo', 'CAPSULE')
                  : id === 'modern'
                    ? E.getEraSymbolSVG('modern', 'DRONE')
                    : `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
      <path d="M32,26 C20,12 6,12 3,24 C8,34 18,38 28,36 Z" fill="#fff2a6" stroke="#7a4405" stroke-width="2"/>
      <path d="M32,26 C44,12 58,12 61,24 C56,34 46,38 36,36 Z" fill="#fff2a6" stroke="#7a4405" stroke-width="2"/>
      <ellipse cx="32" cy="34" rx="12" ry="15" fill="#d97706" stroke="#fff8cc" stroke-width="2.2"/>
      <circle cx="32" cy="14" r="6" fill="#ffffff"/>
    </svg>`;
    el.style.top = `${startY}vh`;
    el.style.left = fromLeft ? '-74px' : 'calc(100vw + 10px)';
    (dom.app || document.body).appendChild(el);
    runtime.activeScarabEl = el;

    const driftMs = 12500;
    el.style.transition = `left ${driftMs}ms linear`;
    requestAnimationFrame(() => { el.style.left = fromLeft ? 'calc(100vw + 16px)' : '-80px'; });

    const removeScarab = () => {
      if (el.parentNode) el.remove();
      if (runtime.activeScarabEl === el) runtime.activeScarabEl = null;
      runtime.nextScarabAt = performance.now() + 55000 + csprngInt(28000);
    };
    const timer = setTimeout(removeScarab, driftMs + 150);

    el.addEventListener('click', (ev) => {
      clearTimeout(timer);
      const r = el.getBoundingClientRect();
      const cx = ev.clientX || r.left + 32, cy = ev.clientY || r.top + 32;
      removeScarab();

      sfx.unlock(); sfx.scarab();
      state.stats.scarabs++;
      advanceBounty('scarabs', 1);
      spawnCoinShower(18);

      const options = hasP2() ? 3 : 2;
      const roll = csprngInt(options);
      const refWays = LIVE_MATH ? (LIVE_MATH.refBaseWays || LIVE_MATH.baseWays || 0.38) : 0.38;
      const baseEvPerSpin = getEffectiveStake() * refWays;

      if (roll === 0) {
        const burst = Math.max(65 * getGlobalPermMult(), baseEvPerSpin * 8);
        awardCredits(burst, { popup: true, x: cx, y: cy, popupText: `+${fmtNum(burst)} ${eraMeta().currencyShort}!`, popupCls: 'big' });
        showToast(`${titleName.toUpperCase()}!`, `Granted +${fmtNum(burst)} ${eraMeta().currencyName}!`);
      } else if (roll === 1) {
        runtime.goldenBuffUntil = performance.now() + 25000;
        spawnFloatPopup(cx, cy, '2.5× GOLDEN BLESSING (25s)!', 'big');
        showToast('GOLDEN BLESSING!', '2.5× ALL Slot Payouts for 25 seconds!');
      } else {
        runtime.resonanceBuffUntil = performance.now() + 20000;
        spawnFloatPopup(cx, cy, '3× BONUS POP SURGE (20s)!', 'big');
        showToast('DIVINE RESONANCE SURGE!', '3× Random Bonus Pop chance for 20 seconds!');
      }
      checkTrophies(); updateHud(); updateSpinDeckUI(); refreshShopAffordability();
    });
  }

  function gameTick() {
    const now = performance.now();
    const dtSec = Math.min(2.0, Math.max(0.05, (now - runtime.lastTickAt) / 1000));
    runtime.lastTickAt = now;

    // Accrue Passive Era Tribute for all unlocked INACTIVE Eras!
    for (const id of ERA_ORDER) {
      if ((rootState.inBlackjack || id !== eraId()) && rootState.unlockedEras[id]) {
        const rate = getPassiveRateForEra(id);
        if (rate > 0) {
          const add = rate * dtSec;
          const er = rootState.eras[id];
          er.credits += add;
          er.runCredits += add;
          er.lifetimeCredits += add;
        }
      }
    }

    if (rootState.inBlackjack) {
      if (!document.hidden) updateEraSwitcherUI();
      if (now - runtime.lastSaveAt >= 5000) { runtime.lastSaveAt = now; saveState(); }
      return;
    }

    const cutoff = now - 15000;
    while (runtime.recentEarnings.length && runtime.recentEarnings[0].t < cutoff) runtime.recentEarnings.shift();

    // Unlockable Automation: Per-Era Prestige I Shop Upgrades (Auto-Claim Bounties & Auto-Buy Upgrades)
    // Run BEFORE Auto-Play triggers the next spin so Auto-Play never starves Auto-Buy!
    if (isAutoClaimUnlocked() && rootState.autoClaimBounties) {
      const bDef = getActiveBountyDef();
      if (state.bounty.prog >= bDef.goal) claimBounty();
    }
    if (isAutoBuyUnlocked() && rootState.autoBuyUpgrades && (!runtime.lastAutoBuyAt || now - runtime.lastAutoBuyAt >= 1200)) {
      runtime.lastAutoBuyAt = now;
      const visible = eraCfg().upgrades.filter((u) => u.minPrestige <= state.ascensions);
      let boughtAny = false;
      for (let k = 0; k < 8; k++) {
        let bestU = null, bestCost = Infinity;
        for (const u of visible) {
          const lvl = state.upg[u.id] || 0;
          if (lvl >= u.max) continue;
          const one = computeBulkBuy(u, lvl, state.credits, '1');
          if (one.affordable && one.totalCost < bestCost) { bestCost = one.totalCost; bestU = u; }
        }
        if (!bestU) break;
        const prev = state.upg[bestU.id] || 0;
        state.credits -= bestCost;
        state.upg[bestU.id] = prev + 1;
        if (bestU.id === 'autoSpin' && prev === 0) state.autoPlayOn = true;
        if (bestU.id === 'autoClaim' && prev === 0) rootState.autoClaimBounties = true;
        if (bestU.id === 'autoBuy' && prev === 0) rootState.autoBuyUpgrades = true;
        boughtAny = true;
      }
      if (boughtAny) {
        rebuildLiveStripsAndMath();
        applyProgressiveRevealUI();
        patchUpgradeCardsInPlace();
        if (runtime.activeTab === 'paneCraft') renderCraftTab();
        if (runtime.activeTab === 'paneMath') renderLiveMathTab();
        updateVesselsUI();
        updateHud();
        updateTabNotificationDots();
      }
    }

    const interval = getAutoIntervalMs();
    if (interval && state.autoPlayOn && runtime.phase === 'IDLE') {
      const breather = Math.max(140, (interval - (1560 / getMotorMult())) / getRegularSpinSpeed());
      if (now - runtime.lastSpinEndAt >= breather) executeSpin(true);
    }

    if (!document.hidden) {
      sampleSessionPoint(false);
      if (now >= runtime.nextScarabAt && !runtime.activeScarabEl) spawnGoldenScarab();
      updateEraSwitcherUI();
      updatePatronBarUI();
      updateSpinDeckUI();
      updateHud();
      refreshShopAffordability();
      updateTabNotificationDots();
    }

    if (now - runtime.lastSaveAt >= 5000) { runtime.lastSaveAt = now; saveState(); }
  }

  /* =========================================================================
     11. ERA SWITCHING, PANTHEON TREE, WONDERS, UI RENDERERS & 25K VERIFIER
     ========================================================================= */
  /* ----- Patron God Selection & Active Divine Blessing ----- */
  function renderPatronBar() {
    if (!dom.patronGodList) return;
    const gods = PATRON_GODS[eraId()] || PATRON_GODS.egypt;
    const active = getActivePatron();
    dom.patronGodList.innerHTML = gods.map((g) => {
      const isAct = g.id === active.id;
      return `<button class="patron-god-btn${isAct ? ' active' : ''}" data-patron="${g.id}" type="button" title="${g.role}: ${g.passiveDesc} · Active: ${g.activeName} (${g.activeDesc})">
        <span class="patron-god-dot" style="background:${g.color};"></span>${g.name}
      </button>`;
    }).join('');
    updatePatronBarUI();
  }

  function updatePatronBarUI() {
    if (!dom.btnPatronActive) return;
    const now = performance.now();
    const active = getActivePatron();
    setText(dom.patronPassiveReadout, `${active.role}: ${active.passiveDesc}`);
    setText(dom.patronActiveTitle, active.activeName.toUpperCase());

    const isRunning = runtime.patronActiveUntil > now;
    const isCd = !isRunning && runtime.patronCooldownUntil > now;
    const activeTitle = active.activeName.toUpperCase();
    dom.btnPatronActive.classList.toggle('running', isRunning);
    dom.btnPatronActive.classList.toggle('ready', !isRunning && !isCd);
    if (dom.btnPatronActive.disabled !== (isRunning || isCd)) dom.btnPatronActive.disabled = isRunning || isCd;

    let timerTxt = 'READY';
    if (isRunning) {
      const rem = Math.max(1, Math.ceil((runtime.patronActiveUntil - now) / 1000));
      timerTxt = `ACTIVE ${rem}s`;
    } else if (isCd) {
      const rem = Math.max(1, Math.ceil((runtime.patronCooldownUntil - now) / 1000));
      timerTxt = `CD ${rem}s`;
    }
    setText(dom.patronActiveTimer, timerTxt);

    if (dom.mobBtnPatron) {
      dom.mobBtnPatron.classList.toggle('running', isRunning);
      dom.mobBtnPatron.classList.toggle('ready', !isRunning && !isCd);
      if (dom.mobBtnPatron.disabled !== (isRunning || isCd)) dom.mobBtnPatron.disabled = isRunning || isCd;
      setText(dom.mobPatronTitle, activeTitle);
      setText(dom.mobPatronTimer, timerTxt);
    }
  }

  function selectPatronGod(godId) {
    const gods = PATRON_GODS[eraId()] || [];
    const target = gods.find((g) => g.id === godId);
    if (!target || state.patronGod === target.id) return;
    sfx.unlock(); sfx.upgrade();
    state.patronGod = target.id;
    renderPatronBar();
    updateVesselsUI();
    updateSpinDeckUI();
    updateHud();
    resetBaseModeHeader();
    saveState();
    showToast(`Patron Swapped: ${target.name}`, `${target.passiveDesc} · Active: ${target.activeName}`);
  }

  function activatePatronBlessing() {
    const now = performance.now();
    if (runtime.patronActiveUntil > now || runtime.patronCooldownUntil > now) return;
    const god = getActivePatron();
    triggerHaptic(22);
    sfx.unlock(); sfx.vesselPop(); triggerCabinetShake();
    const pt = getViewportCenter();
    spawnParticleBurst(pt.x, pt.y, god.color, 20);
    const cdMs = Math.round(god.cooldownSec * getPB().patronCdScale * 1000);
    runtime.patronActiveUntil = now + god.durationSec * 1000;
    runtime.patronCooldownUntil = now + cdMs;
    runtime.patronActiveKind = god.active.kind;
    runtime.patronActiveGodId = god.id;
    updatePatronBarUI();
    updateVesselsUI();
    updateSpinDeckUI();
    updateHud();
    showToast(`${god.name.toUpperCase()}: ${god.activeName.toUpperCase()}!`, god.activeDesc);
  }

  function updateEraSwitcherUI() {
    for (const id of ERA_ORDER) {
      const btn = dom.eraBtns[id];
      const sub = dom.eraSubs[id];
      if (!btn || !sub) continue;
      const unlocked = Boolean(rootState.unlockedEras[id]);
      const active = !rootState.inBlackjack && eraId() === id;
      const meta = ERA_META[id];
      btn.classList.toggle('active', active);
      btn.classList.toggle('locked', !unlocked);
      const titleEl = btn.querySelector('.era-tab-title');
      if (titleEl) {
        const shortName = id === 'egypt' ? 'I. Egypt'
          : id === 'greece' ? 'II. Greece'
          : id === 'rome' ? 'III. Rome'
          : id === 'norse' ? 'IV. Norse'
          : id === 'camelot' ? 'V. England'
          : id === 'industrial' ? 'VI. Industrial'
          : id === 'wwii' ? 'VII. WWII'
          : id === 'apollo' ? 'VIII. Space'
          : 'IX. Modern';
        setText(titleEl, unlocked ? shortName : `${shortName} 🔒`);
      }
      if (!unlocked) {
        setText(sub, id === 'greece' ? 'Egypt P4'
          : id === 'rome' ? 'Greece P4'
          : id === 'norse' ? 'Rome P4'
          : id === 'camelot' ? 'Norse P4'
          : id === 'industrial' ? 'England P4'
          : id === 'wwii' ? 'Industrial P4'
          : id === 'apollo' ? 'WWII P4'
          : 'Space P4');
      } else if (active) {
        setText(sub, `${meta.cols}×${meta.rows} Active`);
      } else {
        const rate = getPassiveRateForEra(id);
        setText(sub, `+${fmtNum(rate, 1)}/s ${meta.currencyShort}`);
      }
    }
    if (dom.eraBtnBlackjack && dom.eraSubBlackjack) {
      const bj = rootState.blackjack;
      const unlocked = Boolean(bj && bj.unlocked);
      const active = Boolean(rootState.inBlackjack && unlocked);
      dom.eraBtnBlackjack.classList.toggle('active', active);
      dom.eraBtnBlackjack.classList.toggle('locked', !unlocked);
      const tEl = dom.eraBtnBlackjack.querySelector('.era-tab-title');
      if (tEl) setText(tEl, unlocked ? 'X. Blackjack' : 'X. Blackjack 🔒');
      if (!unlocked) setText(dom.eraSubBlackjack, 'Modern P4');
      else if (active) setText(dom.eraSubBlackjack, 'VIP Active');
      else setText(dom.eraSubBlackjack, `${fmtNum(bj.chips, 0)} Chips`);
    }
  }

  function centerActiveEraTab(smooth = false) {
    if (window.innerWidth > 820) return;
    const activeBtn = dom.eraBtns[eraId()];
    const scroller = activeBtn && activeBtn.parentElement;
    if (!activeBtn || !scroller) return;
    const targetLeft = Math.max(0, activeBtn.offsetLeft - (scroller.clientWidth - activeBtn.offsetWidth) / 2);
    if (scroller.scrollTo) scroller.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' });
    else scroller.scrollLeft = targetLeft;
  }

  function applyEraLayoutAndTheme() {
    const id = eraId();
    const meta = eraMeta();
    const cfg = eraCfg();
    const { cols, rows } = meta;

    dom.app.classList.remove('era-egypt', 'era-greece', 'era-rome', 'era-norse', 'era-camelot', 'era-industrial', 'era-wwii', 'era-apollo', 'era-modern', 'sanctum-0', 'sanctum-1', 'sanctum-2', 'sanctum-3', 'sanctum-4');
    if (id !== 'egypt') dom.app.classList.add(`era-${id}`);
    if (state.activeSanctum > 0) dom.app.classList.add(`sanctum-${state.activeSanctum}`);

    dom.reelsViewport.className = `reels-viewport grid-${cols}x${rows}`;
    dom.cabinetOuter.classList.toggle('grid-4row', rows === 4);
    dom.cabinetOuter.classList.toggle('grid-5row', rows === 5);
    dom.cabinetOuter.classList.remove('skin-gold', 'skin-marble', 'skin-crimson', 'skin-aurora', 'skin-emerald', 'skin-brass', 'skin-starlight', 'skin-apollo', 'skin-modern');
    const eqSkin = CABINET_SKINS.find((sk) => sk.id === rootState.cabinetSkin);
    if (eqSkin && eqSkin.id !== 'default' && isCabinetSkinUnlocked(eqSkin)) {
      dom.cabinetOuter.classList.add(`skin-${eqSkin.id}`);
    }
    dom.vaultOverlay.className = `vault-grid-overlay vault-${cols}x${rows}`;

    dom.currencyLabel.textContent = meta.currencyName;
    dom.shardsLabel.textContent = meta.shardName;
    dom.mTopColHdr.textContent = id === 'greece' ? 'ZEUS' : id === 'rome' ? 'CAES' : id === 'norse' ? 'ODIN' : id === 'camelot' ? 'ARTH' : id === 'industrial' ? 'LOCO' : id === 'wwii' ? 'SPIT' : id === 'apollo' ? 'SATV' : id === 'modern' ? 'CHIP' : 'SUN';
    dom.mOrbColHdr.textContent = id === 'greece' ? 'PRL' : id === 'rome' ? 'DEN' : id === 'norse' ? 'BIF' : id === 'camelot' ? 'SOV' : id === 'industrial' ? 'BUL' : id === 'wwii' ? 'BND' : id === 'apollo' ? 'POD' : id === 'modern' ? 'DAT' : 'ORB';
    dom.mHrOddsLbl.textContent = id === 'greece' ? 'Poseidon Odds' : id === 'rome' ? 'Triumph Odds' : id === 'norse' ? 'Valhalla Odds' : id === 'camelot' ? 'Dragon Hoard' : id === 'industrial' ? 'Iron Foundry' : id === 'wwii' ? 'Battleship H&S' : id === 'apollo' ? 'Lunar Landing' : id === 'modern' ? 'Data Vault' : 'Sun Vault Odds';
    dom.mFsOddsLbl.textContent = id === 'greece' ? 'Olympus FS' : id === 'rome' ? 'Colosseum FS' : id === 'norse' ? 'Ragnarok FS' : id === 'camelot' ? 'Camelot Siege' : id === 'industrial' ? 'Steamworks FS' : id === 'wwii' ? 'Airborne FS' : id === 'apollo' ? 'Orbital FS' : id === 'modern' ? 'Overclock FS' : 'Free Spins Odds';

    const s = cfg.sanctums[state.activeSanctum] || cfg.sanctums[0];
    dom.sanctumHeaderSub.textContent = `${meta.title} · ${s.name} (${s.mult}×) · ${meta.cols}×${meta.rows} ${meta.waysLabel}`;
    rebuildEraAmbience();
    hideCascadeMultPill();
    clearFxOverlay();
    renderPatronBar();
    updateEraSwitcherUI();
  }

  function switchEra(targetId) {
    if (rootState.inBlackjack) {
      if (!exitBlackjack()) return;
      if (targetId === eraId()) return;
    }
    if (targetId === eraId()) return;
    if (!rootState.unlockedEras[targetId]) {
      const req = targetId === 'greece'
        ? 'Reach Egypt Prestige IV and build the Great Pyramid of Solis in the Pantheon tab!'
        : targetId === 'rome'
          ? 'Reach Greece Prestige IV and build The Parthenon of Athena in the Pantheon tab!'
          : targetId === 'norse'
            ? 'Reach Rome Prestige IV and build The Colosseum of Imperium in the Pantheon tab!'
            : targetId === 'camelot'
              ? 'Reach Norse Prestige IV and build Yggdrasil, The World Tree in the Pantheon tab!'
              : targetId === 'industrial'
                ? 'Reach Medieval England Prestige IV and build Camelot Citadel in the Pantheon tab!'
                : targetId === 'wwii'
                  ? 'Reach Industrial Age Prestige IV and build The Crystal Palace in the Pantheon tab!'
                  : targetId === 'apollo'
                    ? 'Reach World War II Prestige IV and build the Monument of Victory in the Pantheon tab!'
                    : 'Reach Space Age Prestige IV and build Tranquility Lunar Base in the Pantheon tab!';
      showToast(`${ERA_META[targetId].name} Locked`, req);
      return;
    }
    if (runtime.phase !== 'IDLE') {
      abortActiveSpinOrBonus();
    }
    sfx.unlock(); sfx.upgrade();
    hideSymbolPopover();
    saveState();
    rootState.activeEra = targetId;
    state = rootState.eras[targetId];
    runtime.displayCredits = state.credits;
    runtime.hotStreak = 0;
    runtime.recentEarnings = [];
    runtime.sessionPoints = [state.runCredits];
    runtime.wasPrestigeReady = isPrestigeReady();
    runtime.bountyBuffUntil = 0;
    runtime.goldenBuffUntil = 0;
    runtime.resonanceBuffUntil = 0;
    runtime.activeFeatureMask = 0;
    runtime.activeRuneSpots = null;
    runtime.pendingVolatility = null;
    runtime.currentGrid = makeInitialGridForEra(targetId);

    rebuildLiveStripsAndMath({ eraSwitch: true, immediate: true });
    applyEraLayoutAndTheme();
    applyProgressiveRevealUI();

    if (activeVolatility() !== 'medium') {
      runtime.currentGrid = buildGrid(LIVE_BASE_STRIPS, sampleStops(LIVE_BASE_STRIPS));
    }
    const initOrbs = {};
    const cfg = eraCfg();
    const { cols, rows } = eraMeta();
    if (hasP1()) {
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          if (runtime.currentGrid[c][r] === cfg.orbSym) initOrbs[`${c},${r}`] = drawActiveOrbPrize();
        }
      }
    }
    renderStaticGrid(runtime.currentGrid, initOrbs, eraHelpers().wildMult, getEffectiveStake());
    dom.winCalloutBar.classList.remove('has-win');
    dom.winTallyNum.textContent = '0';
    dom.winTickerMsg.textContent = `Welcome to ${ERA_META[targetId].name} — click SPIN REELS or hover any symbol to inspect live payouts!`;
    dom.winTickerStops.textContent = '';
    dom.cabinetOuter.classList.remove('era-switch-anim');
    void dom.cabinetOuter.offsetWidth;
    dom.cabinetOuter.classList.add('era-switch-anim');
    setTimeout(() => dom.cabinetOuter.classList.remove('era-switch-anim'), 420);
    renderUpgrades(true);
    renderCraftTab();
    renderPrestigeTab();
    renderPantheonTab();
    renderLiveMathTab();
    renderStats();
    updateVesselsUI();
    updateSpinDeckUI();
    updateHud();
    updateTabNotificationDots();
    resetBaseModeHeader();
    centerActiveEraTab(true);
    if (state.ascensions >= 5 && rootState.blackjack?.unlocked) {
      syncBlackjackMasteryChips(true);
    }
    saveState();
    showToast(`Entered Era ${eraMeta().roman}: ${eraMeta().name}!`, `${eraMeta().title} (${cols}×${rows} ${eraMeta().waysLabel})`);
  }

  function updateTabNotificationDots() {
    const bountyDef = getActiveBountyDef();
    const bountyReady = state.bounty.prog >= bountyDef.goal;
    let anyUpgAffordable = false;
    for (const u of eraCfg().upgrades) {
      if (u.minPrestige > state.ascensions) continue;
      const lvl = state.upg[u.id] || 0;
      if (lvl < u.max && computeBulkBuy(u, lvl, state.credits, '1').affordable) { anyUpgAffordable = true; break; }
    }
    const upgDotCls = 'tab-dot' + ((anyUpgAffordable || bountyReady) ? ' dot-gold' : '');
    dom.dotUpgrades.className = upgDotCls;
    if (dom.mobDotUpgrades) dom.mobDotUpgrades.className = upgDotCls;

    const tok = getUnspentCraftTokens();
    if (dom.btnAutoPlaceAllCraft) {
      dom.btnAutoPlaceAllCraft.style.display = tok.total > 0 ? 'inline-flex' : 'none';
      dom.btnAutoPlaceAllCraft.textContent = `Auto-Place All (${tok.total})`;
    }
    const craftDotCls = 'tab-dot' + (tok.total > 0 ? ' dot-gold' : '');
    dom.dotCraft.className = craftDotCls;
    if (dom.mobDotCraft) dom.mobDotCraft.className = craftDotCls;

    const pReady = isPrestigeReady();
    const nextSanctum = eraCfg().sanctums[state.sanctumUnlocked + 1];
    const sanctumAffordable = Boolean(nextSanctum && state.credits >= getSanctumCost(nextSanctum, state.highestSanctumEver));
    const pDotCls = 'tab-dot' + (pReady ? ' dot-blue' : sanctumAffordable ? ' dot-gold' : '');
    dom.dotPrestige.className = pDotCls;
    dom.tabPrestigeBtn.classList.toggle('ready-glow', pReady);
    if (dom.mobDotPrestige) dom.mobDotPrestige.className = pDotCls;
    const mobPrestigeNav = dom.mobileNavBar?.querySelector('[data-mob-nav="panePrestige"]');
    if (mobPrestigeNav) mobPrestigeNav.classList.toggle('ready-glow', pReady);

    const anyWonderReady = ERA_ORDER.some((id) => canBuildWonder(id));
    const anyPantheonBuy = PANTHEON_NODES.some((n) => !rootState.pantheon.nodes[n.id] && (!n.req || rootState.pantheon.nodes[n.req]) && rootState.pantheon.points >= n.cost);
    const panDotCls = 'tab-dot' + ((anyWonderReady || anyPantheonBuy) ? ' dot-gold' : '');
    dom.dotPantheon.className = panDotCls;
    if (dom.mobDotPantheon) dom.mobDotPantheon.className = panDotCls;
  }

  function applyProgressiveRevealUI() {
    const showJp = hasP1();
    const vKeys = unlockedVesselKeys();
    const vCnt = vKeys.length;

    dom.jackpotStrip.classList.toggle('unlocked', showJp);
    dom.jackpotStrip.classList.toggle('has-super', hasMastery());
    dom.cabinetOuter.classList.toggle('has-jp', showJp);
    dom.cabinetOuter.classList.toggle('has-vessels', vCnt > 0);

    const jpSuperName = dom.jpCards.SUPER?.querySelector('.jp-name');
    if (jpSuperName) {
      jpSuperName.textContent = eraId() === 'greece' ? 'OLYMPUS SUPER'
        : eraId() === 'rome' ? 'CAESAR SUPER'
        : eraId() === 'norse' ? 'VALHALLA SUPER'
        : eraId() === 'camelot' ? 'CAMELOT SUPER'
        : eraId() === 'industrial' ? 'IRONWORKS SUPER'
        : eraId() === 'wwii' ? 'VICTORY SUPER'
        : eraId() === 'apollo' ? 'APOLLO SUPER'
        : eraId() === 'modern' ? 'QUANTUM SUPER'
        : 'SOLIS SUPER';
    }

    dom.vesselsStrip.classList.remove('unlocked-1', 'unlocked-2', 'unlocked-3');
    if (vCnt > 0) dom.vesselsStrip.classList.add(`unlocked-${vCnt}`);
    for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('revealed', vKeys.includes(k));

    dom.btnFastBonus.style.display = 'inline-flex';
    syncFastBonusFlag();
    const autoUnlocked = getEffAutoLevel() >= 1;
    dom.btnAutoToggle.classList.toggle('unlocked', autoUnlocked);
    if (dom.mobBtnAuto) dom.mobBtnAuto.classList.toggle('unlocked', autoUnlocked);
    if (dom.smartStopsRow) dom.smartStopsRow.style.display = autoUnlocked ? 'flex' : 'none';
    updateSmartStopsUI();
    if (!autoUnlocked) state.autoPlayOn = false;
  }

  function updateSpinDeckUI() {
    const now = performance.now();
    const vol = activeVolatility();
    const inBounty = runtime.bountyBuffUntil > now;
    const inGolden = runtime.goldenBuffUntil > now;
    const inResonance = runtime.resonanceBuffUntil > now;
    const extremeUnlocked = hasP1();

    dom.app.classList.toggle('vol-extreme-app', vol === 'extreme');
    dom.btnSpin.classList.toggle('extreme-btn', vol === 'extreme');

    const vm = eraVolModes();
    const curVm = vm[vol] || vm.medium;
    const qVol = runtime.pendingVolatility;
    const qVm = qVol ? vm[qVol] : null;
    dom.volStatusTitle.className = 'vol-status-title' + (vol === 'extreme' ? ' vol-extreme-txt' : vol === 'high' ? ' vol-high-txt' : '');
    dom.volStatusTitle.textContent = qVm
      ? `VOLATILITY · ${curVm.name.toUpperCase()} → ${qVm.name.toUpperCase()} NEXT`
      : `VOLATILITY · ${curVm.name.toUpperCase()} (${curVm.tag})`;
    dom.totalMultReadout.textContent = `Total Mult: ${fmtNum(getLiveActiveMult(), 2)}×`;

    const sm = getHotStreakMult(runtime.hotStreak);
    dom.chipStreak.textContent = runtime.hotStreak >= 2 ? `Hot Streak: ${runtime.hotStreak} (${sm.toFixed(2)}×)` : `Hot Streak: ${runtime.hotStreak}`;
    dom.chipStreak.className = runtime.hotStreak >= 2 ? 'buff-chip streak' : 'buff-chip';
    if (runtime.phase === 'IDLE') setAmbienceIntensity(runtime.hotStreak >= 2);
    dom.chipTrophy.textContent = `Trophies: +${getTrophyCount() * 4}%`;

    const tribPct = getTributeBonusPct();
    dom.chipTribute.style.display = tribPct > 0 ? 'inline-block' : 'none';
    if (tribPct > 0) {
      dom.chipTribute.className = 'buff-chip streak';
      dom.chipTribute.textContent = `Era Tribute: +${tribPct}%`;
    }

    dom.chipBountyBuff.style.display = inBounty ? 'inline-block' : 'none';
    if (inBounty) { dom.chipBountyBuff.className = 'buff-chip hot'; dom.chipBountyBuff.textContent = `1.5× Bounty (${((runtime.bountyBuffUntil - now) / 1000).toFixed(0)}s)`; }
    dom.chipGoldenBuff.style.display = inGolden ? 'inline-block' : 'none';
    if (inGolden) { dom.chipGoldenBuff.className = 'buff-chip hot'; dom.chipGoldenBuff.textContent = `2.5× Golden (${((runtime.goldenBuffUntil - now) / 1000).toFixed(0)}s)`; }
    dom.chipResonance.style.display = inResonance ? 'inline-block' : 'none';
    if (inResonance) { dom.chipResonance.className = 'buff-chip hot'; dom.chipResonance.textContent = `3× Pop (${((runtime.resonanceBuffUntil - now) / 1000).toFixed(0)}s)`; }

    const inPatron = runtime.patronActiveUntil > now;
    if (dom.chipPatronActive) {
      dom.chipPatronActive.style.display = inPatron ? 'inline-block' : 'none';
      if (inPatron) {
        const rem = Math.max(1, Math.ceil((runtime.patronActiveUntil - now) / 1000));
        const lbl = runtime.patronActiveKind === 'waysBoost' ? '2× Patron'
          : runtime.patronActiveKind === 'popBoost' ? '2.5× Pop'
          : 'Hold Boost';
        dom.chipPatronActive.className = 'buff-chip hot';
        dom.chipPatronActive.textContent = `${lbl} (${rem}s)`;
      }
    }

    dom.btnVolMedium.className = 'vol-btn' + (vol === 'medium' ? ' active' : '') + (qVol === 'medium' ? ' vol-queued' : '');
    dom.btnVolHigh.className = 'vol-btn' + (vol === 'high' ? ' high-active' : '') + (qVol === 'high' ? ' vol-queued' : '');
    dom.btnVolExtreme.className = 'vol-btn' + (vol === 'extreme' ? ' extreme-active' : '') + (qVol === 'extreme' ? ' vol-queued' : '') + (!extremeUnlocked ? ' locked-vol' : '');
    dom.btnVolMedium.textContent = qVol === 'medium' ? 'Med (Next)' : 'Medium';
    dom.btnVolHigh.textContent = qVol === 'high' ? 'High (Next)' : 'High';
    dom.btnVolExtreme.textContent = !extremeUnlocked ? 'Extreme 🔒' : (qVol === 'extreme' ? 'Ext (Next)' : 'Extreme');
    dom.btnVolMedium.title = `${vm.medium.tag}: ${vm.medium.short}`;
    dom.btnVolHigh.title = `${vm.high.tag}: ${vm.high.short}`;
    dom.btnVolExtreme.title = extremeUnlocked
      ? `${vm.extreme.tag}: ${vm.extreme.short}`
      : `Unlocks at Prestige I — ${vm.extreme.tag}: ${vm.extreme.short}`;

    const interval = getAutoIntervalMs();
    const autoOn = Boolean(interval && state.autoPlayOn);
    const autoSubTxt = state.autoPlayOn ? `${(1000 / (interval || 3200)).toFixed(2)}/s` : 'OFF';
    dom.btnAutoToggle.classList.toggle('on', autoOn);
    dom.autoBtnSub.textContent = autoSubTxt;

    const spinLbl = runtime.phase === 'SPINNING' ? 'STOP FASTER'
      : (vol === 'extreme' ? 'BONUS HUNT' : 'SPIN REELS');
    const spinSubTxt = vol === 'extreme'
      ? 'FREE · 2.2× BONUS PAYS'
      : `FREE · ${fmtNum(getEffectiveStake())} ${eraMeta().currencyShort}`;
    dom.spinBtnLabel.textContent = spinLbl;
    dom.spinBtnSub.textContent = spinSubTxt;

    if (dom.mobBtnAuto) {
      dom.mobBtnAuto.classList.toggle('on', autoOn);
      setText(dom.mobAutoSub, autoSubTxt);
    }
    if (dom.mobBtnSpin) {
      dom.mobBtnSpin.classList.toggle('extreme-btn', vol === 'extreme');
      setText(dom.mobSpinLabel, spinLbl);
      setText(dom.mobSpinSub, spinSubTxt);
    }
    if (dom.mctSummary) {
      const activeBuffs = (inBounty ? 1 : 0) + (inGolden ? 1 : 0) + (inResonance ? 1 : 0) + (inPatron ? 1 : 0);
      const buffNote = activeBuffs > 0 ? ` · ${activeBuffs} Buff${activeBuffs > 1 ? 's' : ''}` : '';
      setText(dom.mctSummary, `${getActivePatron().name} · ${curVm.name} Vol${buffNote}`);
    }
    if (dom.cabinetOuter && dom.vaultOverlay) {
      dom.cabinetOuter.classList.toggle('vault-active', dom.vaultOverlay.classList.contains('active'));
    }
    syncMobileBonusBanner();
    syncWakeLock();
  }

  function updateVesselsUI() {
    const h = eraHelpers();
    const id = eraId();
    const popPct = (getEffectivePopPermille(h) / 10).toFixed(1);

    if (id === 'egypt') {
      dom.vTitles.B.textContent = `SAPPHIRE ${h.blueMult.toFixed(1)}×`;
      dom.vTitles.G.textContent = `EMERALD +${h.greenSpins}`;
      dom.vTitles.R.textContent = `RUBY +${h.redStrikes}W`;
      for (const k of ['B', 'G', 'R']) {
        const card = dom.vessels[k], info = FEATURE_INFO[k];
        const isPopped = Boolean(runtime.activeFeatureMask & info.bit);
        card.classList.toggle('vessel-popped', isPopped);
        dom.vBadges[k].textContent = isPopped ? 'ACTIVE' : `${popPct}% POP`;
        dom.vSubs[k].textContent = isPopped ? 'Active in Free Spins!' : 'Random Pop on Relic or 3+ Relics';
      }
    } else if (id === 'greece') {
      dom.vTitles.B.textContent = `OLYMPUS FS`;
      dom.vTitles.G.textContent = `DELPHI WHEEL`;
      dom.vTitles.R.textContent = `CRETE MAZE`;
      dom.vBadges.B.textContent = `${popPct}% POP`;
      dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
      dom.vBadges.R.textContent = `${(Number(popPct) * 0.75).toFixed(1)}% POP`;
      dom.vSubs.B.textContent = 'Persistent Zeus Cascade Mult FS';
      dom.vSubs.G.textContent = 'Spin 3-Ring Wheel of Fate';
      dom.vSubs.R.textContent = 'Push-Your-Luck 5-Chamber Maze';
      for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
    } else if (id === 'rome') {
      dom.vTitles.B.textContent = `COLOSSEUM FS`;
      dom.vTitles.G.textContent = `CHARIOT RACE`;
      dom.vTitles.R.textContent = `IMPERIAL APEX`;
      dom.vBadges.B.textContent = `${popPct}% POP`;
      dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
      dom.vBadges.R.textContent = 'PASSIVE';
      dom.vSubs.B.textContent = 'Sticky Growing Gladiator Wilds';
      dom.vSubs.G.textContent = '4-Chariot Progressive Race';
      dom.vSubs.R.textContent = 'Unlock The Colosseum Wonder!';
      for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
    } else if (id === 'norse') {
      dom.vTitles.B.textContent = `RAGNAROK FS`;
      dom.vTitles.G.textContent = `NINE REALMS`;
      dom.vTitles.R.textContent = `ASGARD APEX`;
      dom.vBadges.B.textContent = `${popPct}% POP`;
      dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
      dom.vBadges.R.textContent = '64× RUNES';
      dom.vSubs.B.textContent = 'Persistent Rune Multiplier Spots';
      dom.vSubs.G.textContent = 'Yggdrasil Nine Realms Wheel';
      dom.vSubs.R.textContent = 'Construct Yggdrasil World Tree!';
      for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
    } else if (id === 'camelot') {
      dom.vTitles.B.textContent = `SIEGE FS`;
      dom.vTitles.G.textContent = `ROYAL JOUST`;
      dom.vTitles.R.textContent = `DRAGON LAIR`;
      dom.vBadges.B.textContent = `${popPct}% POP`;
      dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
      dom.vBadges.R.textContent = `${(Number(popPct) * 0.75).toFixed(1)}% POP`;
      dom.vSubs.B.textContent = 'Sticky Mystery Shields & Excalibur';
      dom.vSubs.G.textContent = '3-Round Joust + 2×–5× Ring';
      dom.vSubs.R.textContent = 'Boss Strike + Jackpot Chest';
      for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
    } else if (id === 'industrial') {
      dom.vTitles.B.textContent = `STEAMWORKS FS`;
      dom.vTitles.G.textContent = `RAIL RACE`;
      dom.vTitles.R.textContent = `VAULT HEIST`;
      dom.vBadges.B.textContent = `${popPct}% POP`;
      dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
      dom.vBadges.R.textContent = `${(Number(popPct) * 0.75).toFixed(1)}% POP`;
      dom.vSubs.B.textContent = 'Never-Resetting Factory Gear Mult';
      dom.vSubs.G.textContent = '4-Locomotive Race + Pressure Ring';
      dom.vSubs.R.textContent = '3-Dial Safe Crack + Jackpot Chest';
      for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
    } else if (id === 'wwii') {
      dom.vTitles.B.textContent = `AIRBORNE FS`;
      dom.vTitles.G.textContent = `CONVOY ESCORT`;
      dom.vTitles.R.textContent = `ENIGMA CIPHER`;
      dom.vBadges.B.textContent = `${popPct}% POP`;
      dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
      dom.vBadges.R.textContent = `${(Number(popPct) * 0.75).toFixed(1)}% POP`;
      dom.vSubs.B.textContent = 'Upgrading Radar Locks (2×→16×)';
      dom.vSubs.G.textContent = '3-Wave Sonar Escort + 2×–5× Ring';
      dom.vSubs.R.textContent = '3-Rotor Decrypt + Jackpot Chest';
      for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
    } else if (id === 'apollo') {
      dom.vTitles.B.textContent = `ORBITAL FS`;
      dom.vTitles.G.textContent = `ROCKET ASCENT`;
      dom.vTitles.R.textContent = `EAGLE DESCENT`;
      dom.vBadges.B.textContent = `${popPct}% POP`;
      dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
      dom.vBadges.R.textContent = `${(Number(popPct) * 0.75).toFixed(1)}% POP`;
      dom.vSubs.B.textContent = 'Locked Split Reels & Mission Mult';
      dom.vSubs.G.textContent = '3-Stage Launch + 2×–5× Thrust Ring';
      dom.vSubs.R.textContent = '3-Burn Lunar Pad + Jackpot';
      for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
    } else {
      dom.vTitles.B.textContent = `OVERCLOCK FS`;
      dom.vTitles.G.textContent = `PENTHOUSE LIFT`;
      dom.vTitles.R.textContent = `IPO BELL`;
      dom.vBadges.B.textContent = `${popPct}% POP`;
      dom.vBadges.G.textContent = `${(Number(popPct) * 0.85).toFixed(1)}% POP`;
      dom.vBadges.R.textContent = `${(Number(popPct) * 0.75).toFixed(1)}% POP`;
      dom.vSubs.B.textContent = 'Center Wild 2×→10× & Nudge';
      dom.vSubs.G.textContent = '3-Floor Lift + 2×–5× Ring';
      dom.vSubs.R.textContent = '3-Round Auction + IPO Chest';
      for (const k of ['B', 'G', 'R']) dom.vessels[k].classList.toggle('vessel-popped', k === 'B' && Boolean(runtime.activeFeatureMask & BIT_B));
    }
  }

  function updateHud() {
    const h = eraHelpers();
    const cfg = eraCfg();
    const meta = eraMeta();
    const stake = getEffectiveStake();
    const evPerSpin = stake * (LIVE_MATH ? LIVE_MATH.rawRtp : 0.45);
    const rollingCps = runtime.recentEarnings.reduce((a, x) => a + x.amt, 0) / 15;
    const thresh = getEraThreshold();
    const gate = getEraMilestone();
    const ready = isPrestigeReady();

    setText(dom.cpsVal, `+${fmtNum(rollingCps)}/s · EV ${fmtNum(evPerSpin)}/spin`);
    setText(dom.stakeVal, `${fmtNum(stake)} ${meta.currencyShort}`);
    const volLabel = eraVolModes()[h.volatility]?.name || 'Medium';
    setText(dom.wildMultLbl, eraId() === 'rome'
      ? `Duel Wilds: 2–10× (+${h.duelBonusAdd}) · ${volLabel} Vol`
      : eraId() === 'modern'
        ? `Stepper Wilds: 2×/3×/5× (up to ${hasMastery() ? '250×' : '125×'}) · ${volLabel} Vol`
        : `Wilds: ${h.wildMult}×${hasMastery() ? ' (+Gold 2×)' : ''} · ${volLabel} Vol`);

    const romans = ['I', 'II', 'III', 'IV'];
    setText(dom.prestigeTierVal, state.ascensions === 0 ? 'Run I'
      : (state.ascensions <= 4 ? `Prestige ${romans[state.ascensions - 1]}` : `Mastery ${state.ascensions - 4}`));
    setText(dom.prestigeProgLbl, ready
      ? 'READY TO ASCEND!'
      : `${fmtNum(state.runCredits)}/${fmtNum(thresh)} · ${gate.cur}/${gate.req}`);
    const progColor = ready ? '#78c0ff' : '#b8a68a';
    if (dom.prestigeProgLbl.style.color !== progColor) dom.prestigeProgLbl.style.color = progColor;

    setText(dom.shardsVal, fmtNum(state.shards, 0));
    setText(dom.shardMultLbl, `+${Math.round(state.totalShardsEarned * 15)}% Perm`);

    // Update compact "Next Unlock" Progress Tracker Bar
    if (dom.nextUnlockBar) {
      const idNow = eraId();
      const wonderReady = canBuildWonder(idNow);
      const nextLad = cfg.ladder[state.ascensions] || null;
      const crPct = Math.min(1, state.runCredits / Math.max(1, thresh));
      const ftPct = Math.min(1, (gate.cur || 0) / Math.max(1, gate.req || 1));
      const combPct = wonderReady ? 100 : Math.round(((crPct * 0.7) + (ftPct * 0.3)) * 100);
      dom.nextUnlockBar.classList.toggle('ready', ready || wonderReady);
      if (wonderReady) {
        setText(dom.nextUnlockLabel, `WONDER READY: Build ${ERA_WONDERS[idNow].name}!`);
        setText(dom.nextUnlockPct, 'BUILD →');
      } else if (ready) {
        setText(dom.nextUnlockLabel, nextLad ? `READY: Ascend for ${nextLad.title}!` : `READY: Ascend to Mastery ${state.ascensions - 3}!`);
        setText(dom.nextUnlockPct, '100% →');
      } else {
        const lbl = nextLad ? `NEXT: P${nextLad.roman} ${nextLad.title}` : `NEXT: Mastery ${state.ascensions - 3}`;
        setText(dom.nextUnlockLabel, lbl);
        setText(dom.nextUnlockPct, `${combPct}%`);
      }
      if (dom.nextUnlockFill) dom.nextUnlockFill.style.width = `${combPct}%`;
    }

    // Update Auto-Claim Bounties & Auto-Buy Upgrades pills (require Prestige I + Shop Upgrade per Era)
    const canAutoClaim = isAutoClaimUnlocked();
    if (dom.btnAutoClaimBounty) {
      dom.btnAutoClaimBounty.style.display = canAutoClaim ? 'inline-block' : 'none';
      dom.btnAutoClaimBounty.classList.toggle('on', Boolean(rootState.autoClaimBounties));
      setText(dom.btnAutoClaimBounty, rootState.autoClaimBounties ? 'Auto-Claim: ON' : 'Auto-Claim: OFF');
    }
    const canAutoBuy = isAutoBuyUnlocked();
    if (dom.btnAutoBuyUpg) {
      dom.btnAutoBuyUpg.style.display = canAutoBuy ? 'inline-block' : 'none';
      dom.btnAutoBuyUpg.classList.toggle('on', Boolean(rootState.autoBuyUpgrades));
      setText(dom.btnAutoBuyUpg, rootState.autoBuyUpgrades ? 'Auto-Buy: ON' : 'Auto-Buy: OFF');
    }

    if (hasP1()) {
      const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
      for (const [tier, jcfg] of Object.entries(cfg.jackpots)) {
        if (jcfg.masteryOnly && !hasMastery()) continue;
        const seed = jcfg.seed * (tier === 'GRAND' || tier === 'SUPER' ? superSeedBoost : 1.0);
        setText(dom.jpVals[tier], fmtNum((seed + (state.progMults[tier] || 0)) * h.jackpotMult * stake));
      }
    }

    syncFastBonusFlag();
    const bMode = getBonusMode();
    dom.btnFastBonus.classList.toggle('active', bMode !== 'interactive');
    setText(dom.btnFastBonus, bMode === 'fast' ? 'Bonus: Fast Skip' : bMode === 'autoWatch' ? 'Bonus: Auto-Watch' : 'Bonus: Interactive');
    setText(dom.btnNotation, rootState.scientific ? 'Format: Sci' : 'Format: K/M/B');
    dom.btnNotation.classList.toggle('active', rootState.scientific);
    setText(dom.btnSound, rootState.soundOn ? 'SFX: On' : 'SFX: Off');
    dom.btnSound.classList.toggle('active', rootState.soundOn);
    applyFxModeUI();
    requestRollingCreditsUpdate();

    if (runtime.activeTab === 'paneMath' && LIVE_MATH) setText(dom.mEvSpin, `${fmtNum(evPerSpin)} ${meta.currencyShort}`);
    if (runtime.activeTab === 'paneStats') renderStats();
  }

  let upgradesRenderedKey = '';

  function updateBuyAllAffordableBtn(affordableCount) {
    if (!dom.btnBuyAllAff) return;
    const ready = affordableCount > 0;
    if (dom.btnBuyAllAff.disabled !== !ready) dom.btnBuyAllAff.disabled = !ready;
    dom.btnBuyAllAff.classList.toggle('ready', ready);
    setText(dom.btnBuyAllAff, ready ? `Buy All Affordable (${affordableCount})` : 'Buy All Affordable');
  }

  function patchUpgradeCardsInPlace() {
    const upgList = eraCfg().upgrades;
    const cards = dom.upgradeList.children;
    let affordableCards = 0;
    for (let i = 0; i < cards.length; i++) {
      const card = cards[i];
      const u = upgList.find((d) => d.id === card.dataset.upg);
      if (!u) continue;
      const lvl = state.upg[u.id] || 0;
      const maxed = lvl >= u.max;
      const bulk = computeBulkBuy(u, lvl, state.credits, rootState.buyMode);
      const canBuy = !maxed && bulk.affordable;
      if (!maxed && (canBuy || computeBulkBuy(u, lvl, state.credits, '1').affordable)) affordableCards++;
      const pct = maxed ? 100 : Math.min(100, (state.credits / Math.max(1, bulk.totalCost)) * 100);
      const qtyTag = (!maxed && bulk.count > 1) ? ` (+${bulk.count})` : '';
      const lvlText = `Lv ${lvl}/${u.max}`;
      const effText = u.effectText(lvl);
      const btnText = maxed ? 'MAXED' : `${fmtNum(bulk.totalCost, 0)}${qtyTag}`;
      const pctStr = `${pct.toFixed(1)}%`;

      card.classList.toggle('affordable', canBuy);
      card.classList.toggle('maxed', maxed);

      const lvlEl = card._lvlEl || (card._lvlEl = card.querySelector('.upg-lvl'));
      if (lvlEl && lvlEl.textContent !== lvlText) lvlEl.textContent = lvlText;

      const effEl = card._effEl || (card._effEl = card.querySelector('.upg-effect'));
      if (effEl && effEl.textContent !== effText) effEl.textContent = effText;

      const btn = card._btnEl || (card._btnEl = card.querySelector('.buy-btn'));
      if (btn) {
        if (btn.disabled !== !canBuy) btn.disabled = !canBuy;
        btn.classList.toggle('can-buy', canBuy);
        if (btn.textContent !== btnText) btn.textContent = btnText;
      }

      const fill = card._fillEl || (card._fillEl = card.querySelector('.upg-prog-fill'));
      if (fill && fill.style.width !== pctStr) fill.style.width = pctStr;
    }
    updateBuyAllAffordableBtn(affordableCards);
  }

  function renderUpgrades(forceRebuild = false) {
    renderBountyCard();
    document.querySelectorAll('.buy-mode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.buymode === rootState.buyMode);
    });

    const list = eraCfg().upgrades.filter((u) => u.minPrestige <= state.ascensions);
    const key = `${eraId()}|${state.ascensions}|${list.length}`;
    if (!forceRebuild && upgradesRenderedKey === key && dom.upgradeList.children.length === list.length) {
      patchUpgradeCardsInPlace();
      return;
    }
    upgradesRenderedKey = key;
    dom.upgradeList.innerHTML = list.map((u) => {
      const lvl = state.upg[u.id] || 0;
      const maxed = lvl >= u.max;
      const bulk = computeBulkBuy(u, lvl, state.credits, rootState.buyMode);
      const canBuy = !maxed && bulk.affordable;
      const pct = maxed ? 100 : Math.min(100, (state.credits / Math.max(1, bulk.totalCost)) * 100);
      const qtyTag = (!maxed && bulk.count > 1) ? ` (+${bulk.count})` : '';
      return `
        <div class="upg-card${canBuy ? ' affordable' : ''}${maxed ? ' maxed' : ''}" data-upg="${u.id}">
          <div class="upg-meta">
            <div class="upg-head">
              <span class="upg-name">${u.name}</span>
              <span class="upg-lvl">Lv ${lvl}/${u.max}</span>
            </div>
            <div class="upg-effect">${u.effectText(lvl)}</div>
          </div>
          <button class="buy-btn${canBuy ? ' can-buy' : ''}" data-buy="${u.id}" type="button" ${canBuy ? '' : 'disabled'}>${maxed ? 'MAXED' : `${fmtNum(bulk.totalCost, 0)}${qtyTag}`}</button>
          <div class="upg-prog-line"><div class="upg-prog-fill" style="width:${pct.toFixed(1)}%;"></div></div>
        </div>`;
    }).join('');
    let affCnt = 0;
    for (const u of list) {
      const lvl = state.upg[u.id] || 0;
      if (lvl < u.max && computeBulkBuy(u, lvl, state.credits, '1').affordable) affCnt++;
    }
    updateBuyAllAffordableBtn(affCnt);
  }

  function patchPrestigeTabInPlace() {
    const id = eraId();
    const cfg = eraCfg();
    const meta = eraMeta();
    const thresh = getEraThreshold();
    const gate = getEraMilestone();
    const pending = getPendingShards();
    const panPts = getPendingPantheonPts();
    const ready = isPrestigeReady();

    const pendTxt = `+${fmtNum(pending, 0)} ${meta.shardName.split(' ')[0]} · +${panPts} Pan`;
    if (dom.ascPendingBadge.textContent !== pendTxt) dom.ascPendingBadge.textContent = pendTxt;

    const crMet = state.runCredits >= thresh;
    const featMet = gate.cur >= gate.req;
    dom.gateCreditsRow.classList.toggle('met', crMet);
    const crValTxt = `${fmtNum(state.runCredits)} / ${fmtNum(thresh)} ${crMet ? '✓' : ''}`;
    if (dom.gateCreditsVal.textContent !== crValTxt) dom.gateCreditsVal.textContent = crValTxt;
    const crPct = `${Math.min(100, (state.runCredits / Math.max(1, thresh)) * 100).toFixed(1)}%`;
    if (dom.ascProgFill.style.width !== crPct) dom.ascProgFill.style.width = crPct;

    dom.gateFeatRow.classList.toggle('met', featMet);
    if (dom.gateFeatLabel.textContent !== gate.label) dom.gateFeatLabel.textContent = gate.label;
    const featValTxt = `${gate.cur} / ${gate.req} ${featMet ? '✓' : ''}`;
    if (dom.gateFeatVal.textContent !== featValTxt) dom.gateFeatVal.textContent = featValTxt;
    const featPct = `${Math.min(100, (gate.cur / Math.max(1, gate.req)) * 100).toFixed(1)}%`;
    if (dom.ascFeatFill.style.width !== featPct) dom.ascFeatFill.style.width = featPct;

    if (dom.btnAscend.disabled !== !ready) dom.btnAscend.disabled = !ready;
    dom.btnAscend.classList.toggle('can-buy', ready);
    if (performance.now() > runtime.ascConfirmUntil) {
      const ascTxt = ready
        ? `ASCEND (+${fmtNum(pending, 0)} Shards · +${panPts} Pantheon Pts)`
        : (!crMet && !featMet ? 'Complete Credits & Milestone Gate' : !crMet ? `Earn ${fmtNum(thresh)} Run ${meta.currencyShort}` : `Complete: ${gate.label}`);
      if (dom.btnAscend.textContent !== ascTxt) dom.btnAscend.textContent = ascTxt;
    }

    // Patch Sanctum unlock button affordability in-place without rebuilding DOM
    const nextSanctumBtn = dom.sanctumList.querySelector('[data-unlock-sanctum]');
    if (nextSanctumBtn) {
      const sid = Number(nextSanctumBtn.dataset.unlockSanctum);
      const s = cfg.sanctums[sid];
      if (s) {
        const cost = getSanctumCost(s, state.highestSanctumEver);
        const canUnlock = state.credits >= cost;
        if (nextSanctumBtn.disabled !== !canUnlock) nextSanctumBtn.disabled = !canUnlock;
        nextSanctumBtn.classList.toggle('can-buy', canUnlock);
        const card = nextSanctumBtn.closest('.upg-card');
        if (card) card.classList.toggle('affordable', canUnlock);
      }
    }

    // Patch Mastery Relics & Astral Perks affordability in-place
    if (hasMastery()) {
      dom.solarRelicsList.querySelectorAll('[data-buy-relic]').forEach((btn) => {
        const r = SOLAR_RELIC_DEFS.find((x) => x.id === btn.dataset.buyRelic);
        if (!r) return;
        const owned = Boolean(state.solarRelics[r.id]);
        const canBuy = !owned && state.shards >= r.cost;
        if (btn.disabled !== !canBuy) btn.disabled = !canBuy;
        btn.classList.toggle('can-buy', canBuy);
        const card = btn.closest('.upg-card');
        if (card) card.classList.toggle('affordable', canBuy);
      });
    }
    dom.astralList.querySelectorAll('[data-buy-astral]').forEach((btn) => {
      const a = ASTRAL_PERKS.find((x) => x.id === btn.dataset.buyAstral);
      if (!a) return;
      const lvl = state.astral[a.id] || 0, maxed = lvl >= a.max, cost = getAstralCost(a);
      const canBuy = !maxed && state.shards >= cost;
      if (btn.disabled !== !canBuy) btn.disabled = !canBuy;
      btn.classList.toggle('can-buy', canBuy);
      const card = btn.closest('.upg-card');
      if (card) card.classList.toggle('affordable', canBuy);
    });

    // If Wonder newly became buildable and banner isn't shown yet, do a full render once
    const wonderReady = canBuildWonder(id);
    if (wonderReady && dom.eraWonderBanner.style.display === 'none') renderPrestigeTab();
  }

  function patchPantheonTabInPlace() {
    const ptsTxt = `${rootState.pantheon.points} Pantheon Pts`;
    if (dom.pantheonPtsVal.textContent !== ptsTxt) dom.pantheonPtsVal.textContent = ptsTxt;
    dom.pantheonTree.querySelectorAll('[data-buy-pantheon]').forEach((btn) => {
      const n = PANTHEON_NODES.find((x) => x.id === btn.dataset.buyPantheon);
      if (!n) return;
      const owned = Boolean(rootState.pantheon.nodes[n.id]);
      const prereqOk = !n.req || Boolean(rootState.pantheon.nodes[n.req]);
      const canBuy = !owned && prereqOk && rootState.pantheon.points >= n.cost;
      if (btn.disabled !== !canBuy) btn.disabled = !canBuy;
      btn.classList.toggle('owned', owned);
      btn.classList.toggle('available', canBuy);
      btn.classList.toggle('locked', !owned && !canBuy);
    });
  }

  function refreshShopAffordability() {
    if (runtime.activeTab === 'paneUpgrades') {
      patchUpgradeCardsInPlace();
    } else if (runtime.activeTab === 'panePrestige') {
      patchPrestigeTabInPlace();
    } else if (runtime.activeTab === 'panePantheon') {
      patchPantheonTabInPlace();
    }
  }

  function buyUpgrade(id) {
    const u = eraCfg().upgrades.find((d) => d.id === id);
    if (!u || u.minPrestige > state.ascensions) return false;
    const lvl = state.upg[id] || 0;
    if (lvl >= u.max) return false;
    const bulk = computeBulkBuy(u, lvl, state.credits, rootState.buyMode);
    if (!bulk.affordable || bulk.count <= 0) return false;

    sfx.unlock(); sfx.upgrade();
    state.credits -= bulk.totalCost;
    state.upg[id] = lvl + bulk.count;
    if (id === 'autoSpin' && lvl === 0) state.autoPlayOn = true;
    if (id === 'autoClaim' && lvl === 0) {
      rootState.autoClaimBounties = true;
      showToast('Auto-Claim Bounties Unlocked!', 'Completed Bounties in this Era will now claim automatically.');
    }
    if (id === 'autoBuy' && lvl === 0) {
      rootState.autoBuyUpgrades = true;
      showToast('Auto-Buy Upgrades Unlocked!', 'Cheapest affordable upgrades in this Era will now purchase automatically.');
    }

    if (id === 'addWilds' || id === 'addOrbs' || id === 'addRelics') {
      const label = id === 'addWilds' ? 'Wild'
        : id === 'addOrbs' ? (eraId() === 'greece' ? 'Pearl' : eraId() === 'rome' ? 'Denarius' : eraId() === 'norse' ? 'Bifrost Orb' : eraId() === 'camelot' ? 'Sovereign' : eraId() === 'industrial' ? 'Gold Bullion' : eraId() === 'wwii' ? 'War Bond' : eraId() === 'apollo' ? 'Lunar Pod' : eraId() === 'modern' ? 'Data Orb' : 'Sun Orb')
        : 'Bonus Scatter';
      showToast(`+${bulk.count} Craft Token${bulk.count > 1 ? 's' : ''} Ready!`, `Open the Craft tab to place your new ${label} on any reel!`);
    }

    rebuildLiveStripsAndMath();
    applyProgressiveRevealUI();
    checkTrophies();
    patchUpgradeCardsInPlace();

    const boughtCard = dom.upgradeList.querySelector(`.upg-card[data-upg="${id}"]`);
    if (boughtCard) {
      boughtCard.classList.remove('just-bought');
      if (boughtCard._flashTimer) clearTimeout(boughtCard._flashTimer);
      requestAnimationFrame(() => boughtCard.classList.add('just-bought'));
      boughtCard._flashTimer = setTimeout(() => {
        boughtCard.classList.remove('just-bought');
        boughtCard._flashTimer = null;
      }, 330);
    }

    if (runtime.activeTab === 'paneCraft') renderCraftTab();
    if (runtime.activeTab === 'paneMath') renderLiveMathTab();
    updateVesselsUI();
    updateSpinDeckUI();
    updateHud();
    updateTabNotificationDots();
    resetBaseModeHeader();
    scheduleSaveState();
    return true;
  }

  function buyAllAffordableUpgrades() {
    const visible = eraCfg().upgrades.filter((u) => u.minPrestige <= state.ascensions);
    let totalBought = 0;
    let craftTokensAdded = 0;
    const touchedIds = new Set();

    for (let iter = 0; iter < 500; iter++) {
      let bestU = null;
      let bestCost = Infinity;
      for (const u of visible) {
        const lvl = state.upg[u.id] || 0;
        if (lvl >= u.max) continue;
        const one = computeBulkBuy(u, lvl, state.credits, '1');
        if (one.affordable && one.totalCost < bestCost) {
          bestCost = one.totalCost;
          bestU = u;
        }
      }
      if (!bestU) break;
      const prevLvl = state.upg[bestU.id] || 0;
      state.credits -= bestCost;
      state.upg[bestU.id] = prevLvl + 1;
      if (bestU.id === 'autoSpin' && prevLvl === 0) state.autoPlayOn = true;
      if (bestU.id === 'autoClaim' && prevLvl === 0) rootState.autoClaimBounties = true;
      if (bestU.id === 'autoBuy' && prevLvl === 0) rootState.autoBuyUpgrades = true;
      if (bestU.id === 'addWilds' || bestU.id === 'addOrbs' || bestU.id === 'addRelics') craftTokensAdded++;
      touchedIds.add(bestU.id);
      totalBought++;
    }

    if (totalBought <= 0) return;

    sfx.unlock(); sfx.upgrade();
    rebuildLiveStripsAndMath();
    applyProgressiveRevealUI();
    checkTrophies();
    patchUpgradeCardsInPlace();

    for (const id of touchedIds) {
      const card = dom.upgradeList.querySelector(`.upg-card[data-upg="${id}"]`);
      if (card) {
        card.classList.remove('just-bought');
        if (card._flashTimer) clearTimeout(card._flashTimer);
        requestAnimationFrame(() => card.classList.add('just-bought'));
        card._flashTimer = setTimeout(() => { card.classList.remove('just-bought'); card._flashTimer = null; }, 330);
      }
    }

    if (runtime.activeTab === 'paneCraft') renderCraftTab();
    if (runtime.activeTab === 'paneMath') renderLiveMathTab();
    updateVesselsUI();
    updateSpinDeckUI();
    updateHud();
    updateTabNotificationDots();
    resetBaseModeHeader();
    scheduleSaveState();

    const extra = craftTokensAdded > 0 ? ` (+${craftTokensAdded} Craft Token${craftTokensAdded > 1 ? 's' : ''} ready!)` : '';
    showToast(`Bought ${totalBought} Upgrade Level${totalBought > 1 ? 's' : ''}!`, `Purchased cheapest affordable upgrades across ${touchedIds.size} tier${touchedIds.size > 1 ? 's' : ''}.${extra}`);
  }

  function applyVolatilityNow(mode, { previewReels = true, queued = false } = {}) {
    state.volatility = mode;
    rebuildLiveStripsAndMath();

    if (previewReels) {
      const cfg = eraCfg();
      const { cols, rows } = eraMeta();
      const previewStops = sampleStops(LIVE_BASE_STRIPS);
      const previewGrid = buildGrid(LIVE_BASE_STRIPS, previewStops);
      const previewOrbs = {};
      if (hasP1()) {
        for (let c = 0; c < cols; c++) {
          for (let r = 0; r < rows; r++) {
            if (previewGrid[c][r] === cfg.orbSym) previewOrbs[`${c},${r}`] = drawActiveOrbPrize();
          }
        }
      }
      runtime.currentGrid = previewGrid.map((col) => [...col]);
      renderStaticGrid(previewGrid, previewOrbs, eraHelpers().wildMult, getEffectiveStake());
    }

    renderCraftTab();
    renderLiveMathTab();
    updateVesselsUI();
    updateSpinDeckUI();
    updateHud();
    resetBaseModeHeader();
    saveState();

    const vMeta = eraVolModes()[mode] || VOLATILITY_MODES[mode];
    showToast(`${vMeta.name} · ${vMeta.tag}`, queued ? `Activated for next spin — ${vMeta.short}` : vMeta.short);
  }

  function setVolatility(mode) {
    if (mode === 'extreme' && !hasP1()) {
      showToast('Extreme Volatility Locked', 'Ascend to Prestige I in this Era to unlock Extreme (Bonus Symbols Only) mode!');
      return;
    }
    if (runtime.phase !== 'IDLE') {
      if (mode === state.volatility) {
        if (runtime.pendingVolatility) {
          runtime.pendingVolatility = null;
          renderCraftTab();
          updateSpinDeckUI();
          showToast('Queued Switch Cancelled', `Staying on ${eraVolModes()[mode]?.name || 'current'} Volatility.`);
        }
        return;
      }
      if (runtime.pendingVolatility === mode) return;
      sfx.unlock(); sfx.upgrade();
      runtime.pendingVolatility = mode;
      renderCraftTab();
      updateSpinDeckUI();
      const vMeta = eraVolModes()[mode] || VOLATILITY_MODES[mode];
      showToast(`Queued: ${vMeta.name} · ${vMeta.tag}`, 'Will switch automatically on the next spin!');
      return;
    }
    if (state.volatility === mode) {
      if (runtime.pendingVolatility) {
        runtime.pendingVolatility = null;
        renderCraftTab();
        updateSpinDeckUI();
      }
      return;
    }
    sfx.unlock(); sfx.upgrade();
    runtime.pendingVolatility = null;
    applyVolatilityNow(mode, { previewReels: true, queued: false });
  }

  function renderCraftTab() {
    const vol = activeVolatility();
    const qVol = runtime.pendingVolatility;
    const extremeUnlocked = hasP1();
    const cfg = eraCfg();
    const cols = eraMeta().cols;
    const allReels = Array.from({ length: cols }, (_, i) => i);
    const vm = eraVolModes();

    dom.volCardMedium.classList.toggle('active', vol === 'medium');
    dom.volCardHigh.classList.toggle('active', vol === 'high');
    dom.volCardExtreme.classList.toggle('active', vol === 'extreme');
    dom.volCardMedium.classList.toggle('vol-queued', qVol === 'medium');
    dom.volCardHigh.classList.toggle('vol-queued', qVol === 'high');
    dom.volCardExtreme.classList.toggle('vol-queued', qVol === 'extreme');
    dom.volCardExtreme.classList.toggle('locked-vol', !extremeUnlocked);

    const syncVolCard = (card, meta, locked, isQueued) => {
      if (!card || !meta) return;
      const tagEl = card.querySelector('.vol-card-tag');
      const descEl = card.querySelector('.vol-card-desc');
      if (tagEl) tagEl.textContent = locked ? 'PRESTIGE I 🔒' : (isQueued ? `NEXT SPIN · ${meta.tag}` : meta.tag);
      if (descEl) descEl.innerHTML = meta.desc;
    };
    syncVolCard(dom.volCardMedium, vm.medium, false, qVol === 'medium');
    syncVolCard(dom.volCardHigh, vm.high, false, qVol === 'high');
    syncVolCard(dom.volCardExtreme, vm.extreme, !extremeUnlocked, qVol === 'extreme');

    const tok = getUnspentCraftTokens();
    if (dom.btnAutoPlaceAllCraft) {
      dom.btnAutoPlaceAllCraft.style.display = tok.total > 0 ? 'inline-flex' : 'none';
      dom.btnAutoPlaceAllCraft.textContent = `Auto-Place All (${tok.total})`;
    }
    const orbTitle = eraId() === 'greece' ? 'Poseidon Pearls' : eraId() === 'rome' ? 'Imperial Denarii' : eraId() === 'norse' ? 'Bifrost Orbs' : eraId() === 'camelot' ? 'Gold Sovereigns' : eraId() === 'industrial' ? 'Gold Bullion Bars' : eraId() === 'wwii' ? 'Gold War Bonds' : eraId() === 'apollo' ? 'Lunar Supply Pods' : eraId() === 'modern' ? 'Data Orbs' : 'Golden Sun Orbs';
    const scTitle = eraId() === 'greece' ? 'Olympus / Oracle Scatters' : eraId() === 'rome' ? 'Arena / Chariot Scatters' : eraId() === 'norse' ? 'Ragnarok / Yggdrasil Scatters' : eraId() === 'camelot' ? 'Siege / Joust / Lair Scatters' : eraId() === 'industrial' ? 'Boiler / Rail / Vault Scatters' : eraId() === 'wwii' ? 'Airborne / Convoy / Enigma Scatters' : eraId() === 'apollo' ? 'Orbital / Ascent / Descent Scatters' : eraId() === 'modern' ? 'Overclock / Penthouse / IPO Scatters' : 'Bonus Relics';

    const groups = [
      { key: 'wilds',  title: 'Crafted Wilds',        cap: state.upg.addWilds || 0,  left: tok.wildLeft,  reels: cfg.wildReels, unlocked: true },
      { key: 'orbs',   title: `Crafted ${orbTitle}`,  cap: state.upg.addOrbs || 0,   left: tok.orbLeft,   reels: allReels,      unlocked: hasP1() },
      { key: 'relics', title: `Crafted ${scTitle}`,   cap: state.upg.addRelics || 0, left: tok.relLeft,   reels: allReels,      unlocked: hasP2() },
    ];

    dom.craftBody.innerHTML = groups.map((g) => {
      if (!g.unlocked) {
        return `<div class="upg-card" style="opacity:0.55;"><div class="upg-meta"><div class="upg-head"><span class="upg-name">${g.title}</span><span class="upg-lvl">Locked</span></div><div class="upg-desc">Unlocks at ${g.key === 'orbs' ? 'Prestige I' : 'Prestige II'} in ${eraMeta().name}.</div></div></div>`;
      }
      const placed = state.craft[g.key] || [];
      const counts = new Array(cols).fill(0);
      placed.forEach((r) => { if (r >= 0 && r < cols) counts[r]++; });
      return `
        <div class="upg-card${g.left > 0 ? ' affordable' : ''}" style="flex-direction:column;align-items:stretch;">
          <div class="upg-head" style="justify-content:space-between;">
            <span class="upg-name">${g.title}</span>
            <span class="upg-lvl" style="color:${g.left > 0 ? '#ffe484' : '#82f0bf'};">${g.left > 0 ? `${g.left} to place!` : `${placed.length}/${g.cap} placed`}</span>
          </div>
          <div class="craft-reel-grid" style="grid-template-columns:repeat(${cols},minmax(0,1fr));">
            ${allReels.map((r) => {
              const allowed = g.reels.includes(r);
              return `<button class="craft-reel-btn" data-craft-type="${g.key}" data-craft-reel="${r}" type="button" ${(!allowed || g.left <= 0) ? 'disabled' : ''}>R${r + 1}<br>+${counts[r]}</button>`;
            }).join('')}
          </div>
          <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:6px;">
            ${g.left > 0 ? `<button class="pill-btn" data-craft-auto="${g.key}" type="button" style="padding:3px 8px;font-size:11px;">Auto-Spread</button>` : ''}
            ${placed.length > 0 ? `<button class="pill-btn" data-craft-reset="${g.key}" type="button" style="padding:3px 8px;font-size:11px;">Reset Placements</button>` : ''}
          </div>
        </div>`;
    }).join('');
  }

  function renderPrestigeTab() {
    const id = eraId();
    const cfg = eraCfg();
    const meta = eraMeta();
    const thresh = getEraThreshold();
    const gate = getEraMilestone();
    const pending = getPendingShards();
    const panPts = getPendingPantheonPts();
    const ready = isPrestigeReady();
    const nextUnlock = cfg.ladder[state.ascensions] || null;

    // Show Era Wonder Banner whenever P4 is reached and this Era's Wonder is not yet built!
    if (canBuildWonder(id)) {
      const w = ERA_WONDERS[id];
      dom.eraWonderBanner.style.display = 'block';
      dom.eraWonderBanner.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
          <strong style="font-family:var(--font-display);font-size:13px;color:#82f0bf;">WONDER READY: ${w.name.toUpperCase()}!</strong>
        </div>
        <div style="font-size:11px;color:#d8ffe9;margin-bottom:8px;">${w.buffText}</div>
        <button class="buy-btn can-buy" data-build-wonder="${id}" type="button" style="width:100%;">CONSTRUCT ${w.name.toUpperCase()}!</button>`;
    } else {
      dom.eraWonderBanner.style.display = 'none';
    }

    dom.ascTierHeading.textContent = nextUnlock
      ? `ASCEND TO PRESTIGE ${nextUnlock.roman}`
      : `ASCEND TO MASTERY ${state.ascensions - 3}`;
    dom.ascPendingBadge.textContent = `+${fmtNum(pending, 0)} ${meta.shardName.split(' ')[0]} · +${panPts} Pan`;

    dom.ascNextUnlockBox.innerHTML = nextUnlock
      ? `<strong style="color:#9ad0ff;">Prestige ${nextUnlock.roman} Unlocks: ${nextUnlock.title}</strong><div style="margin-top:3px;color:#d6c3a1;">${nextUnlock.short}</div>`
      : `<strong style="color:#ffe484;">Endless Mastery Trial ${state.ascensions - 3}</strong><div style="margin-top:3px;color:#d6c3a1;">1.85× Base Stake, +${panPts} Pantheon Points &amp; stronger Super Jackpots!</div>`;

    const crMet = state.runCredits >= thresh;
    const featMet = gate.cur >= gate.req;
    dom.gateCreditsRow.classList.toggle('met', crMet);
    dom.gateCreditsVal.textContent = `${fmtNum(state.runCredits)} / ${fmtNum(thresh)} ${crMet ? '✓' : ''}`;
    dom.ascProgFill.style.width = `${Math.min(100, (state.runCredits / Math.max(1, thresh)) * 100).toFixed(1)}%`;

    dom.gateFeatRow.classList.toggle('met', featMet);
    dom.gateFeatLabel.textContent = gate.label;
    dom.gateFeatVal.textContent = `${gate.cur} / ${gate.req} ${featMet ? '✓' : ''}`;
    dom.ascFeatFill.style.width = `${Math.min(100, (gate.cur / Math.max(1, gate.req)) * 100).toFixed(1)}%`;

    dom.btnAscend.disabled = !ready;
    dom.btnAscend.classList.toggle('can-buy', ready);
    if (performance.now() > runtime.ascConfirmUntil) {
      dom.btnAscend.textContent = ready
        ? `ASCEND (+${fmtNum(pending, 0)} Shards · +${panPts} Pantheon Pts)`
        : (!crMet && !featMet ? 'Complete Credits & Milestone Gate' : !crMet ? `Earn ${fmtNum(thresh)} Run ${meta.currencyShort}` : `Complete: ${gate.label}`);
    }

    dom.prestigeLadder.innerHTML = cfg.ladder.map((item) => {
      const done = state.ascensions >= item.tier;
      const isNext = state.ascensions + 1 === item.tier;
      return `<div class="ladder-row${done ? ' done' : isNext ? ' next' : ''}">
        <div><strong>P${item.roman}: ${item.title}</strong><div style="font-size:11px;color:#b8a68a;">${item.short}</div></div>
        <span style="font-family:var(--font-mono);font-size:11px;white-space:nowrap;">${done ? 'UNLOCKED ✓' : isNext ? 'NEXT' : 'LOCKED'}</span>
      </div>`;
    }).join('');

    dom.masteryRelicsSection.style.display = hasMastery() ? 'block' : 'none';
    if (hasMastery()) {
      dom.solarRelicsList.innerHTML = SOLAR_RELIC_DEFS.map((r) => {
        const owned = Boolean(state.solarRelics[r.id]);
        const canBuy = !owned && state.shards >= r.cost;
        return `<div class="upg-card${owned ? ' maxed' : canBuy ? ' affordable' : ''}">
          <div class="upg-meta">
            <div class="upg-head"><span class="upg-name">${r.name}</span><span class="upg-lvl">${owned ? 'OWNED' : 'MASTERY'}</span></div>
            <div class="upg-desc">${r.desc}</div>
          </div>
          <button class="buy-btn${canBuy ? ' can-buy' : ''}" data-buy-relic="${r.id}" type="button" ${canBuy ? '' : 'disabled'}>
            ${owned ? 'ACTIVE ✓' : `${r.cost} Shards`}
          </button></div>`;
      }).join('');
    }

    dom.sanctumList.innerHTML = cfg.sanctums.map((s) => {
      const unlocked = s.id <= state.sanctumUnlocked, active = s.id === state.activeSanctum;
      const isNext = s.id === state.sanctumUnlocked + 1;
      const cost = getSanctumCost(s, state.highestSanctumEver);
      const discounted = s.id > 0 && s.id <= state.highestSanctumEver;
      const canUnlock = isNext && state.credits >= cost;
      let btnHtml = '';
      if (active) btnHtml = `<button class="buy-btn" type="button" disabled>ACTIVE</button>`;
      else if (unlocked) btnHtml = `<button class="buy-btn can-buy" data-enter-sanctum="${s.id}" type="button">ENTER</button>`;
      else if (isNext) btnHtml = `<button class="buy-btn${canUnlock ? ' can-buy' : ''}" data-unlock-sanctum="${s.id}" type="button" ${canUnlock ? '' : 'disabled'}>${fmtNum(cost, 0)}</button>`;
      else btnHtml = `<button class="buy-btn" type="button" disabled>LOCKED</button>`;
      return `<div class="upg-card${active ? ' maxed' : canUnlock ? ' affordable' : ''}">
        <div class="upg-meta">
          <div class="upg-head"><span class="upg-name">${s.name}</span><span class="upg-lvl">${s.mult}×${discounted ? ' (-40%)' : ''}</span></div>
          <div class="upg-desc">${s.desc}</div>
        </div>${btnHtml}</div>`;
    }).join('');

    dom.astralList.innerHTML = ASTRAL_PERKS.map((a) => {
      const lvl = state.astral[a.id] || 0, maxed = lvl >= a.max, cost = getAstralCost(a);
      const canBuy = !maxed && state.shards >= cost;
      return `<div class="upg-card${canBuy ? ' affordable' : ''}${maxed ? ' maxed' : ''}">
        <div class="upg-meta">
          <div class="upg-head"><span class="upg-name">${a.name}</span><span class="upg-lvl">Rk ${lvl}/${a.max}</span></div>
          <div class="upg-desc">${a.desc}</div>
        </div>
        <button class="buy-btn${canBuy ? ' can-buy' : ''}" data-buy-astral="${a.id}" type="button" ${canBuy ? '' : 'disabled'}>
          ${maxed ? 'MAXED' : `${cost} Shards`}
        </button></div>`;
    }).join('');
  }

  function renderPantheonTab() {
    dom.pantheonPtsVal.textContent = `${rootState.pantheon.points} Pantheon Pts`;

    dom.wondersList.innerHTML = ERA_ORDER.map((id) => {
      const w = ERA_WONDERS[id];
      const built = Boolean(rootState.wonders[id]);
      const ready = canBuildWonder(id);
      const ascNow = rootState.eras[id].ascensions || 0;
      const btnHtml = built
        ? `<button class="buy-btn" type="button" disabled>BUILT ✓</button>`
        : ready
          ? `<button class="buy-btn can-buy" data-build-wonder="${id}" type="button">BUILD!</button>`
          : `<button class="buy-btn" type="button" disabled>P${ascNow}/P4</button>`;
      return `<div class="wonder-card${built ? ' built' : ready ? ' ready' : ''}">
        <div style="flex-shrink:0;">${E.getWonderSVG(id)}</div>
        <div class="upg-meta">
          <div class="upg-head"><span class="upg-name">${w.name}</span><span class="upg-lvl">${ERA_META[id].name}</span></div>
          <div class="upg-desc">${w.buffText}</div>
        </div>
        ${btnHtml}
      </div>`;
    }).join('');

    const branches = [
      { id: 'solar',    label: 'SOLAR (EGYPT)' },
      { id: 'olympus',  label: 'OLYMPUS (GREECE)' },
      { id: 'imperial', label: 'IMPERIAL (ROME)' },
      { id: 'valhalla', label: 'VALHALLA (NORSE)' },
      { id: 'camelot',    label: 'CAMELOT (ENGLAND)' },
      { id: 'industrial', label: 'IRONWORKS (INDUSTRIAL)' },
      { id: 'victory',    label: 'VICTORY (WWII)' },
      { id: 'apollo',     label: 'APOLLO (SPACE AGE)' },
      { id: 'modern',     label: 'MODERN AGE (SILICON)' },
    ];
    const activeFilter = rootState.pantheonFilter || 'all';
    if (dom.pantheonFilterBar) {
      dom.pantheonFilterBar.querySelectorAll('[data-pfilter]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.pfilter === activeFilter);
      });
    }
    const shownBranches = activeFilter === 'all' ? branches : branches.filter((b) => b.id === activeFilter);
    dom.pantheonTree.innerHTML = shownBranches.map((b) => {
      const nodes = PANTHEON_NODES.filter((n) => n.branch === b.id);
      return `<div class="pantheon-col">
        <div class="pantheon-col-hdr ${b.id}">${b.label}</div>
        ${nodes.map((n) => {
          const owned = Boolean(rootState.pantheon.nodes[n.id]);
          const prereqOk = !n.req || Boolean(rootState.pantheon.nodes[n.req]);
          const canBuy = !owned && prereqOk && rootState.pantheon.points >= n.cost;
          const cls = owned ? 'owned' : canBuy ? 'available' : 'locked';
          return `<button class="p-node ${cls}" data-buy-pantheon="${n.id}" type="button" ${canBuy ? '' : 'disabled'}>
            <span class="p-node-name">${owned ? '★ ' : ''}${n.name}</span>
            <span class="p-node-desc">${n.desc}</span>
            <span class="p-node-cost">${owned ? 'ACTIVE ✓' : `${n.cost} Pts`}</span>
          </button>`;
        }).join('')}
      </div>`;
    }).join('');
  }

  async function buildWonder(id) {
    if (!canBuildWonder(id)) return;
    const w = ERA_WONDERS[id];
    const nextId = ERA_META[id].nextEra;
    sfx.unlock(); sfx.ascend(); triggerCabinetShake(); spawnCoinShower(60);
    rootState.wonders[id] = true;
    if (nextId) rootState.unlockedEras[nextId] = true;
    let bjCompNote = '';
    if (id === 'modern' && BJ) {
      rootState.blackjack.unlocked = true;
      const awarded = syncBlackjackMasteryChips(false);
      bjCompNote = awarded > 0 ? ` · +${fmtNum(awarded, 0)} VIP Blackjack Chips awarded!` : '';
    }

    rebuildLiveStripsAndMath();
    updateEraSwitcherUI();
    renderPrestigeTab();
    renderPantheonTab();
    renderLiveMathTab();
    updateHud();
    updateSpinDeckUI();
    updateTabNotificationDots();
    saveState();

    const isBjUnlock = id === 'modern' && BJ;
    await showCabinetOverlay({
      kicker: 'CIVILIZATION WONDER CONSTRUCTED!',
      title: w.name.toUpperCase(),
      amount: nextId ? `ERA ${ERA_META[nextId].roman}: ${ERA_META[nextId].name.toUpperCase()} UNLOCKED!` : (isBjUnlock ? 'X. GRAND VIP BLACKJACK UNLOCKED!' : 'TRANQUILITY LUNAR APEX ACHIEVED!'),
      sub: `${w.buffText}${bjCompNote}`,
      btnText: nextId ? `ADVANCE TO ${ERA_META[nextId].name.toUpperCase()}!` : (isBjUnlock ? 'ENTER VIP BLACKJACK!' : 'SALUTE MISSION COMMANDER!'),
      autoMs: 0, tierCls: 'tier-jackpot', forceShow: true,
    });
    if (nextId && runtime.phase === 'IDLE') switchEra(nextId);
    else if (isBjUnlock && runtime.phase === 'IDLE') enterBlackjack();
  }

  function buyPantheonNode(nodeId) {
    const n = PANTHEON_NODES.find((x) => x.id === nodeId);
    if (!n || rootState.pantheon.nodes[n.id]) return;
    if (n.req && !rootState.pantheon.nodes[n.req]) return;
    if (rootState.pantheon.points < n.cost) return;
    sfx.unlock(); sfx.ascend();
    rootState.pantheon.points -= n.cost;
    rootState.pantheon.nodes[n.id] = true;
    rebuildLiveStripsAndMath();
    applyProgressiveRevealUI();
    renderPantheonTab();
    const boughtNode = dom.pantheonTree.querySelector(`.p-node[data-buy-pantheon="${nodeId}"]`);
    if (boughtNode) {
      boughtNode.classList.add('just-bought');
      setTimeout(() => boughtNode.classList.remove('just-bought'), 390);
    }
    renderLiveMathTab();
    updateHud();
    updateSpinDeckUI();
    updateTabNotificationDots();
    saveState();
    showToast(`Pantheon Blessing: ${n.name}`, n.desc);
  }

  async function performAscension() {
    if (!isPrestigeReady()) return;
    const pending = getPendingShards();
    const panPts = getPendingPantheonPts();
    const now = performance.now();
    const busyNow = runtime.phase !== 'IDLE';
    if (now > runtime.ascConfirmUntil) {
      runtime.ascConfirmUntil = now + 5000;
      dom.btnAscend.textContent = busyNow
        ? `CLICK AGAIN TO SKIP BONUS & ASCEND (+${fmtNum(pending, 0)} SHARDS · +${panPts} PAN)`
        : `CLICK AGAIN (+${fmtNum(pending, 0)} SHARDS · +${panPts} PAN)`;
      return;
    }
    runtime.ascConfirmUntil = 0;
    if (runtime.phase !== 'IDLE') {
      abortActiveSpinOrBonus();
    }

    const cfg = eraCfg();
    const meta = eraMeta();
    const unlockedFeature = cfg.ladder[state.ascensions] || null;
    sfx.unlock(); sfx.ascend(); triggerCabinetShake(); spawnCoinShower(48);

    state.shards += pending;
    state.totalShardsEarned += pending;
    rootState.pantheon.points += panPts;
    rootState.pantheon.totalPoints += panPts;
    state.ascensions++;
    state.credits = 0;
    state.runCredits = 0;
    runtime.displayCredits = 0;
    cfg.upgrades.forEach((u) => { state.upg[u.id] = 0; });
    state.craft = { wilds: [], orbs: [], relics: [] };
    state.sanctumUnlocked = 0;
    state.activeSanctum = 0;
    state.fastBonusOn = false;
    state.progMults = { MINI: 0, MINOR: 0, MAJOR: 0, GRAND: 0, SUPER: 0 };
    state.runFeats = {
      hotStreaks3: 0, vaults: 0, sapphireFs: 0, doubleSanctums: 0, tripleSanctums: 0,
      cascades3: 0, freeSpins: 0, wheels: 0, labyrinths: 0, duels5x: 0, races: 0, clusters8: 0,
      mysteryHits: 0, jousts: 0, lairs: 0,
      gearWins: 0, railRaces: 0, vaultHeists: 0,
      radarHits: 0, convoys: 0, enigmas: 0,
      splitHits: 0, ascents: 0, descents: 0,
      nudgeWildHits: 0, elevators: 0, ipos: 0,
    };
    runtime.hotStreak = 0;
    runtime.bountyBuffUntil = 0;
    runtime.wasPrestigeReady = false;
    runtime.sessionPoints = [0];

    rebuildLiveStripsAndMath({ eraSwitch: true, immediate: true });
    applyEraLayoutAndTheme();
    applyProgressiveRevealUI();
    runtime.currentGrid = makeInitialGridForEra(eraId());
    renderStaticGrid(runtime.currentGrid, {}, eraHelpers().wildMult, getEffectiveStake(), { gearHideVal: eraId() === 'industrial' });
    checkTrophies();
    renderUpgrades();
    renderCraftTab();
    renderPrestigeTab();
    renderPantheonTab();
    renderLiveMathTab();
    updateVesselsUI();
    updateSpinDeckUI();
    updateHud();
    updateTabNotificationDots();
    resetBaseModeHeader();
    centerActiveEraTab(true);
    if (state.ascensions >= 5 && rootState.blackjack?.unlocked) {
      syncBlackjackMasteryChips(true);
    }
    saveState();

    if (unlockedFeature) {
      await showCabinetOverlay({
        kicker: `${meta.name.toUpperCase()} PRESTIGE ${unlockedFeature.roman} · +${panPts} PANTHEON PTS`,
        title: unlockedFeature.title.toUpperCase(),
        amount: `1.85× BASE STAKE BOOST!`,
        sub: unlockedFeature.desc,
        btnText: 'BEGIN NEW RUN', autoMs: 0, tierCls: 'tier-reveal', forceShow: true,
      });
    } else {
      showToast(`MASTERY ${state.ascensions - 4} COMPLETE!`, `+${fmtNum(pending, 0)} ${meta.shardName} & +${panPts} Pantheon Points!`);
    }
  }

  function renderLiveMathTab() {
    if (!LIVE_MATH) return;
    const cfg = eraCfg();
    const meta = eraMeta();
    const stake = getEffectiveStake();
    const evPerSpin = stake * LIVE_MATH.rawRtp;

    dom.mLiveRtp.textContent = `${(LIVE_MATH.rawRtp * 100).toFixed(2)}%`;
    dom.mEvSpin.textContent = `${fmtNum(evPerSpin)} ${meta.currencyShort}`;
    dom.mHrOdds.textContent = hasP1() ? (Number.isFinite(LIVE_MATH.hrOneIn) ? `1 in ${LIVE_MATH.hrOneIn.toFixed(1)}` : '—') : 'Prestige I';
    dom.mFsOdds.textContent = hasP2() ? (Number.isFinite(LIVE_MATH.fsOneIn) ? `1 in ${LIVE_MATH.fsOneIn.toFixed(1)}` : '—') : 'Prestige II';

    dom.mStripBody.innerHTML = LIVE_BASE_STRIPS.map((st, idx) => {
      const cnt = (s) => st.filter((x) => x === s).length;
      const orbCell = hasP1() ? cnt(cfg.orbSym) : '—';
      const scCell = hasP2() ? st.filter((x) => cfg.isScatter(x)).length : '—';
      const gwCell = hasMastery() ? cnt(cfg.gWildSym) : '—';
      return `<tr>
        <td>Reel ${idx + 1}</td>
        <td class="num">${st.length}</td>
        <td class="num">${cnt(cfg.topSym)}</td>
        <td class="num" style="color:#ffe484;">${cnt(cfg.wildSym)}</td>
        <td class="num" style="color:#fff4a8;">${gwCell}</td>
        <td class="num" style="color:#ffb838;">${orbCell}</td>
        <td class="num" style="color:#78c0ff;">${scCell}</td>
        <td class="num" style="color:#9e8d73;">${cnt('BLANK')}</td>
      </tr>`;
    }).join('');
  }

  function runLive25kVerifier() {
    if (runtime.mcRunning) return;
    runtime.mcRunning = true;
    dom.btnRunVerify.disabled = true;
    dom.mcVerifyOut.style.display = 'block';
    const id = eraId();
    const meta = eraMeta();
    dom.mcVerifyOut.textContent = `Running 25,000 unbiased Web Crypto CSPRNG spins on live ${meta.name} strips...`;

    const TOTAL = 25000, CHUNK = 2500;
    const stripsB = LIVE_BASE_STRIPS, stripsF = LIVE_FS_STRIPS;

    if (id !== 'egypt') {
      let done = 0, sumRet = 0, hrHits = 0, fsHits = 0, spHits = 0;
      let lastChi2 = 0, lastDf = stripsB[0].length - 1;
      function stepEra() {
        const chunkN = Math.min(CHUNK, TOTAL - done);
        const res = E.runEraSample(id, state, stripsB, stripsF, getMeta(), chunkN);
        done += chunkN;
        sumRet += res.rawRtp * chunkN;
        hrHits += res.hrHits; fsHits += res.fsHits; spHits += res.spHits;
        lastChi2 = res.chi2; lastDf = res.df;
        dom.mcVerifyStatus.textContent = `${done.toLocaleString()} / ${TOTAL.toLocaleString()}`;
        if (done < TOTAL) { setTimeout(stepEra, 0); return; }

        const simRtp = (sumRet / TOTAL) * 100;
        const zChi = (lastChi2 - lastDf) / Math.sqrt(2 * lastDf);
        const chiPass = Math.abs(zChi) < 3.2;
        dom.mcVerifyStatus.textContent = 'Verified ✓';
        dom.mcVerifyOut.innerHTML =
          `<div><strong>${meta.name} Simulated RTP (25k):</strong> <span style="color:#52e3a4;">${simRtp.toFixed(2)}%</span></div>` +
          `<div><strong>Simulated EV / Spin:</strong> ${fmtNum(getEffectiveStake() * (sumRet / TOTAL))} ${meta.currencyShort}</div>` +
          (hasP1() ? `<div><strong>Hold Bonuses:</strong> ${hrHits} (1 in ${(TOTAL / Math.max(1, hrHits)).toFixed(1)})${hasP2() ? ` · <strong>Free Spins:</strong> ${fsHits} (1 in ${(TOTAL / Math.max(1, fsHits)).toFixed(1)})` : ''}${hasP3() ? ` · <strong>Specials:</strong> ${spHits}` : ''}</div>` : '') +
          `<div><strong>Reel 1 CSPRNG χ² (df=${lastDf}):</strong> ${lastChi2.toFixed(1)} — <span style="color:${chiPass ? '#52e3a4' : '#ffb838'};">${chiPass ? 'UNIFORM PASS' : 'BORDERLINE'}</span></div>`;
        runtime.mcRunning = false;
        dom.btnRunVerify.disabled = false;
      }
      setTimeout(stepEra, 0);
      return;
    }

    // Egypt exact vs 25k CSPRNG verifier
    const h = getHelpers(state, getMeta());
    const superSeedBoost = state.solarRelics.rSuperKey ? 1.5 : 1.0;
    const progPerSpin = h.hasSunVault
      ? Object.values(JACKPOTS).filter((j) => !j.masteryOnly || h.hasMastery).reduce((a, j) => a + j.contrib, 0) * h.jackpotMult
      : 0;
    const bits = [];
    if (h.hasSapphire) bits.push(BIT_B);
    if (h.hasEmerald) bits.push(BIT_G);
    if (h.hasRuby) bits.push(BIT_R);

    const r1Len = stripsB[0].length, r1Hist = new Int32Array(r1Len);
    let done = 0, totalRet = 0, fsHits = 0, hrHits = 0;

    const simHold = (n0) => {
      let locked = n0, lives = h.holdStartLives, ret = 0;
      const prizeVal = (p) => p.tier ? p.mult * (p.tier === 'SUPER' ? superSeedBoost : 1) * h.jackpotMult : p.mult * h.orbCrownMult;
      for (let i = 0; i < n0; i++) ret += prizeVal(drawOrbPrize(h.hasMastery));
      while (lives > 0 && locked < 15) {
        const emp = 15 - locked; let got = 0;
        for (let i = 0; i < emp; i++) if (csprngInt(1000) < h.holdHitPermille) { got++; ret += prizeVal(drawOrbPrize(h.hasMastery)); }
        if (got > 0) { locked += got; lives = h.holdStartLives; } else lives--;
      }
      if (locked >= 15) ret += JACKPOTS.GRAND.seed * superSeedBoost * h.jackpotMult;
      return ret;
    };

    const simFs = (sp0, m0) => {
      let mask = m0, left = sp0 + ((mask & BIT_G) ? h.greenSpins : 0) + (h.pb?.extraFsSpins || 0), ret = 0, guard = 0;
      while (left > 0 && guard < 250) {
        left--; guard++;
        const g = buildGrid(stripsF, sampleStops(stripsF));
        applyFeatureTransformsToGrid(g, mask, 0);
        const ev = evaluateWaysGrid(g, h.wildMult, ((mask & BIT_B) ? h.blueMult : 1) * h.fsWaysBonusMult, 1, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, h.extremeBonusMult);
        ret += ev.totalWin;
        if (h.hasSunVault && ev.orbCount >= 6) ret += simHold(ev.orbCount);
        let nm = 0;
        for (const bit of bits) if ((ev.scMask & bit) && !(mask & bit) && (ev.scCount >= 3 || csprngInt(1000) < h.fsUpgPermille)) nm |= bit;
        if (ev.scCount >= 3) { mask |= nm; left += SCATTER_FS_RETRIG[Math.min(5, ev.scCount)] + ((nm & BIT_G) ? h.greenSpins : 0); }
        else if (nm) { mask |= nm; for (const bit of bits) if (nm & bit) left += (bit === BIT_G) ? h.greenSpins : MID_POP_EXTRA_SPINS; }
      }
      return ret;
    };

    function step() {
      const end = Math.min(TOTAL, done + CHUNK);
      for (; done < end; done++) {
        const st = sampleStops(stripsB);
        r1Hist[st[0]]++;
        const g = buildGrid(stripsB, st);
        const ev = evaluateWaysGrid(g, h.wildMult, 1, 1, h.payMult, h.lowKindBoost, h.fourKindBoost, h.fiveKindBoost, h.extremeBonusMult);
        let ret = ev.totalWin + progPerSpin;
        if (h.hasSunVault && ev.orbCount >= 6) { hrHits++; ret += simHold(ev.orbCount); }
        if (h.hasSapphire) {
          let pop = 0;
          if (ev.scCount >= 3) pop = ev.scMask;
          else if (ev.scMask) for (const bit of bits) if ((ev.scMask & bit) && csprngInt(1000) < h.basePopPermille) pop |= bit;
          if (pop) {
            pop = applyAstralTripleChain(pop);
            fsHits++;
            ret += simFs(ev.scCount >= 3 ? SCATTER_FS_INIT[Math.min(5, ev.scCount)] : POP_INIT_FS, pop);
          }
        }
        totalRet += ret;
      }
      dom.mcVerifyStatus.textContent = `${done.toLocaleString()} / ${TOTAL.toLocaleString()}`;
      if (done < TOTAL) { setTimeout(step, 0); return; }

      const exp = TOTAL / r1Len;
      let chi2 = 0;
      for (let i = 0; i < r1Len; i++) { const d = r1Hist[i] - exp; chi2 += (d * d) / exp; }
      const simRtp = (totalRet / TOTAL) * 100;
      const thRtp = LIVE_MATH.rawRtp * 100;
      const zChi = (chi2 - (r1Len - 1)) / Math.sqrt(2 * (r1Len - 1));
      const chiPass = Math.abs(zChi) < 3.1;
      dom.mcVerifyStatus.textContent = 'Verified ✓';
      dom.mcVerifyOut.innerHTML =
        `<div><strong>Simulated Live RTP:</strong> <span style="color:#52e3a4;">${simRtp.toFixed(2)}%</span> (Exact Math: ${thRtp.toFixed(2)}%)</div>` +
        `<div><strong>Simulated EV / Spin:</strong> ${fmtNum(getEffectiveStake() * (totalRet / TOTAL))} cr</div>` +
        (h.hasSunVault ? `<div><strong>Sun Vaults:</strong> ${hrHits} (1 in ${(TOTAL / Math.max(1, hrHits)).toFixed(1)})${h.hasSapphire ? ` · <strong>Free Spins:</strong> ${fsHits} (1 in ${(TOTAL / Math.max(1, fsHits)).toFixed(1)})` : ''}</div>` : '') +
        `<div><strong>Reel 1 CSPRNG χ² (df=${r1Len - 1}):</strong> ${chi2.toFixed(1)} — <span style="color:${chiPass ? '#52e3a4' : '#ffb838'};">${chiPass ? 'UNIFORM PASS' : 'BORDERLINE'}</span></div>`;
      runtime.mcRunning = false;
      dom.btnRunVerify.disabled = false;
    }
    setTimeout(step, 0);
  }

  function renderTrophies() {
    const masteredCnt = getMasteredEraCount();
    if (dom.eraMasterySummary) {
      dom.eraMasterySummary.innerHTML = `Eras Mastered (P4+): <strong style="color:#ffe484;">${masteredCnt} / ${ERA_ORDER.length}</strong> · Permanent Perk: <strong style="color:#52e3a4;">+${masteredCnt * 5}% All-Era Pays &amp; +${masteredCnt * 4}% Speed</strong>`;
    }
    if (dom.cabinetSkinsGrid) {
      dom.cabinetSkinsGrid.innerHTML = CABINET_SKINS.map((sk) => {
        const unl = isCabinetSkinUnlocked(sk);
        const eq = (rootState.cabinetSkin || 'default') === sk.id;
        return `<button class="skin-card${eq ? ' equipped' : ''}${!unl ? ' locked' : ''}" data-equip-skin="${sk.id}" type="button" ${unl ? '' : 'disabled'}>
          <span class="skin-name">${eq ? '✓ ' : (unl ? '◆ ' : '🔒 ')}${sk.name}</span>
          <span class="skin-req">${eq ? 'EQUIPPED' : (unl ? 'Click to Equip' : sk.reqText)}</span>
        </button>`;
      }).join('');
    }
    const cnt = getTrophyCount();
    dom.trophyCount.textContent = `${cnt} / ${TROPHY_DEFS.length}`;
    dom.trophySubBadge.textContent = String(cnt);
    dom.trophyBonusVal.textContent = `+${cnt * 4}%`;
    dom.trophyGrid.innerHTML = TROPHY_DEFS.map((t) => {
      const u = Boolean(rootState.trophies[t.id]);
      return `<div class="trophy-card${u ? ' unlocked' : ''}"><div class="trophy-name">${u ? '★ ' : '○ '}${t.name}</div><div class="trophy-desc">${t.desc}</div></div>`;
    }).join('');
  }

  let lastSessionChartSvg = '';
  let lastBigHitsHtml = '';
  let lastHofHtml = '';

  function renderSessionChartAndHistory() {
    if (dom.sessionChartSvg) {
      const pts = runtime.sessionPoints.length >= 2 ? runtime.sessionPoints : [state.runCredits, state.runCredits];
      const W = 320, H = 68, padX = 6, padY = 8;
      const minV = Math.min(...pts);
      const maxV = Math.max(...pts);
      const span = Math.max(1, maxV - minV);
      const coords = pts.map((v, i) => {
        const x = padX + (i / Math.max(1, pts.length - 1)) * (W - padX * 2);
        const y = H - padY - ((v - minV) / span) * (H - padY * 2);
        return [x, y];
      });
      const lineD = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
      const areaD = `${lineD} L ${coords[coords.length - 1][0].toFixed(1)} ${H - padY} L ${coords[0][0].toFixed(1)} ${H - padY} Z`;
      const last = coords[coords.length - 1];
      const chartSvg = `
        <defs><linearGradient id="sessAreaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#52e3a4" stop-opacity="0.38"/><stop offset="100%" stop-color="#52e3a4" stop-opacity="0.02"/></linearGradient></defs>
        <path d="${areaD}" fill="url(#sessAreaGrad)"/>
        <path d="${lineD}" fill="none" stroke="#52e3a4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3.4" fill="#ffe484" stroke="#111" stroke-width="1"/>`;
      if (chartSvg !== lastSessionChartSvg) {
        lastSessionChartSvg = chartSvg;
        dom.sessionChartSvg.innerHTML = chartSvg;
      }
      const rollingCps = runtime.recentEarnings.reduce((a, x) => a + x.amt, 0) / 15;
      if (dom.sessionRateSub) setText(dom.sessionRateSub, `+${fmtNum(rollingCps)}/s ${eraMeta().currencyShort}`);
    }

    if (dom.bigHitsList) {
      const hits = rootState.bigHits || [];
      const hitsHtml = !hits.length
        ? `<div style="font-size:11px;color:#9d8c70;padding:8px 10px;border:1px dashed var(--border-stone);border-radius:8px;text-align:center;">Land a Big Win (5%+ Prestige Goal) or complete any Bonus Round to populate your Hall of Hits!</div>`
        : hits.map((h) => {
          const cls = h.kind === 'jackpot' ? 'hit-jp' : h.kind === 'bonus' ? 'hit-bonus' : '';
          return `<div class="big-hit-row ${cls}">
            <div class="big-hit-left">
              <span class="big-hit-era">${h.eraName || (ERA_META[h.era]?.roman || 'I')}</span>
              <span class="big-hit-title">${h.title}</span>
            </div>
            <div class="big-hit-right">
              <span class="big-hit-amt">+${fmtNum(h.amount)} ${h.short || 'cr'}</span>
              <span class="big-hit-pct">${(h.pct || 0).toFixed(1)}%</span>
            </div>
          </div>`;
        }).join('');
      if (hitsHtml !== lastBigHitsHtml) {
        lastBigHitsHtml = hitsHtml;
        dom.bigHitsList.innerHTML = hitsHtml;
      }
    }
  }

  function renderStats() {
    setText(dom.stLifetime, fmtNum(state.lifetimeCredits));
    setText(dom.stRun, fmtNum(state.runCredits));
    setText(dom.stSpins, fmtNum(state.stats.spins, 0));
    setText(dom.stStreak, String(state.stats.bestStreak));
    setText(dom.stBigWins, String(state.stats.bigWins || 0));
    setText(dom.stPops, fmtNum(state.stats.vesselPops, 0));
    setText(dom.stVaults, `${state.stats.vaults} / ${state.stats.grands}`);
    setText(dom.stBounties, String(state.stats.bounties || 0));
    setText(dom.stBiggest, fmtNum(state.stats.biggestWin));
    setText(dom.stAsc, state.ascensions >= 5 ? `P4 / M${state.ascensions - 4}` : String(state.ascensions));
    if (dom.hallOfFameList) {
      const hofHtml = ERA_ORDER.map((id) => {
        const er = rootState.eras[id];
        const m = ERA_META[id];
        const unl = Boolean(rootState.unlockedEras[id]);
        const built = Boolean(rootState.wonders[id]);
        const big = er?.stats?.biggestWin || 0;
        return `<div class="big-hit-row${built ? ' hit-jackpot' : ''}">
          <span class="big-hit-era">${m.roman}</span>
          <span class="big-hit-title">${m.name} ${built ? '★' : (unl ? `· P${er.ascensions || 0}` : '🔒')}</span>
          <span class="big-hit-amt">${big > 0 ? `${fmtNum(big)} ${m.currencyShort}` : '—'}</span>
        </div>`;
      }).join('');
      if (hofHtml !== lastHofHtml) {
        lastHofHtml = hofHtml;
        dom.hallOfFameList.innerHTML = hofHtml;
      }
    }
    renderSessionChartAndHistory();
  }

  function checkOfflineProgress() {
    const interval = getAutoIntervalMs();
    if (!interval || !state.autoPlayOn) return;
    const awaySec = Math.floor((Date.now() - (rootState.lastSavedAt || Date.now())) / 1000);
    if (awaySec < 45) return;
    const cappedSec = Math.min(awaySec, 8 * 3600);
    const spins = Math.floor((cappedSec * 1000) / Math.max(1000, interval));
    const earned = spins * getStakeBase() * getGlobalPermMult() * LIVE_MATH.rawRtp * 0.65;
    if (earned < 1) return;
    runtime.pendingOfflineCredits = earned;
    const mins = Math.floor(cappedSec / 60), hrs = Math.floor(mins / 60);
    dom.offTime.textContent = hrs > 0 ? `Away for ${hrs}h ${mins % 60}m` : `Away for ${mins}m ${cappedSec % 60}s`;
    dom.offEarned.textContent = `+${fmtNum(earned)} ${eraMeta().currencyShort}`;
    dom.offDetail.textContent = `${fmtNum(spins, 0)} natural-pace Auto-Play spins resolved at ${(LIVE_MATH.rawRtp * 100).toFixed(1)}% Live Strip RTP.`;
    dom.offlineModal.classList.add('open');
  }

  /* =========================================================================
     12. EVENT BINDINGS & BOOT SEQUENCE
     ========================================================================= */
  ERA_ORDER.forEach((id) => {
    if (dom.eraBtns[id]) dom.eraBtns[id].addEventListener('click', () => switchEra(id));
  });
  if (dom.eraBtnBlackjack) {
    dom.eraBtnBlackjack.addEventListener('click', () => enterBlackjack());
  }

  if (dom.patronGodList) {
    dom.patronGodList.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-patron]');
      if (btn) selectPatronGod(btn.dataset.patron);
    });
  }
  if (dom.btnPatronActive) {
    dom.btnPatronActive.addEventListener('click', () => activatePatronBlessing());
  }
  if (dom.smartStopsRow) {
    dom.smartStopsRow.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-stop]');
      if (!btn) return;
      const key = btn.dataset.stop;
      if (!rootState.autoStops) rootState.autoStops = { onBonus: false, onBigWin: false, onPrestige: false };
      rootState.autoStops[key] = !rootState.autoStops[key];
      sfx.unlock(); sfx.upgrade();
      updateSmartStopsUI();
      saveState();
    });
  }

  let spinHoldSuppressedUntil = 0;
  function bindSpinButton(btnEl) {
    if (!btnEl) return;
    let holdTimer = null;
    const clearHold = () => { if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; } };
    btnEl.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      clearHold();
      holdTimer = setTimeout(() => {
        holdTimer = null;
        if (getEffAutoLevel() < 1) return;
        spinHoldSuppressedUntil = performance.now() + 450;
        sfx.unlock();
        state.autoPlayOn = !state.autoPlayOn;
        triggerHaptic([16, 30, 16]);
        updateSpinDeckUI();
        saveState();
        showToast(state.autoPlayOn ? 'Auto-Play ON' : 'Auto-Play OFF', 'Hold SPIN for 0.6s anytime to toggle Auto-Play.');
      }, 600);
    });
    btnEl.addEventListener('pointerup', clearHold);
    btnEl.addEventListener('pointercancel', clearHold);
    btnEl.addEventListener('pointerleave', clearHold);
    btnEl.addEventListener('click', () => {
      if (performance.now() < spinHoldSuppressedUntil) return;
      handleSpinAction();
    });
  }
  bindSpinButton(dom.btnSpin);
  const toggleAutoPlay = () => {
    if (getEffAutoLevel() < 1) return;
    sfx.unlock(); state.autoPlayOn = !state.autoPlayOn; triggerHaptic(14); updateSpinDeckUI(); saveState();
  };
  dom.btnAutoToggle.addEventListener('click', toggleAutoPlay);

  bindSpinButton(dom.mobBtnSpin);
  if (dom.mobBtnAuto) dom.mobBtnAuto.addEventListener('click', toggleAutoPlay);
  if (dom.mobBtnPatron) dom.mobBtnPatron.addEventListener('click', () => activatePatronBlessing());
  if (dom.playBountyPill) dom.playBountyPill.addEventListener('click', () => claimBounty());

  const closeMobileSettings = () => {
    if (dom.topActionsDrawer) dom.topActionsDrawer.classList.remove('mobile-settings-open');
    if (dom.btnMobileSettings) {
      dom.btnMobileSettings.classList.remove('open');
      dom.btnMobileSettings.setAttribute('aria-expanded', 'false');
    }
  };
  if (dom.btnMobileSettings && dom.topActionsDrawer) {
    dom.btnMobileSettings.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const open = dom.topActionsDrawer.classList.toggle('mobile-settings-open');
      dom.btnMobileSettings.classList.toggle('open', open);
      dom.btnMobileSettings.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', (ev) => {
      if (dom.topActionsDrawer.classList.contains('mobile-settings-open') && !ev.target.closest('#topActionsDrawer') && !ev.target.closest('#btnMobileSettings')) {
        closeMobileSettings();
      }
    });
  }

  if (dom.btnDesktopSpeed && dom.speedDialsPanel) {
    dom.btnDesktopSpeed.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const open = dom.speedDialsPanel.classList.toggle('open');
      dom.btnDesktopSpeed.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', (ev) => {
      if (dom.speedDialsPanel.classList.contains('open') && !ev.target.closest('#speedDialsPanel') && !ev.target.closest('#btnDesktopSpeed')) {
        dom.speedDialsPanel.classList.remove('open');
        dom.btnDesktopSpeed.setAttribute('aria-expanded', 'false');
      }
    });
  }
  if (dom.rngSpinSpeed) {
    dom.rngSpinSpeed.addEventListener('input', () => {
      rootState.spinSpeedIdx = Math.max(0, Math.min(4, Number(dom.rngSpinSpeed.value)));
      updateSpeedDialsUI();
      scheduleSaveState();
    });
  }
  if (dom.rngBonusSpeed) {
    dom.rngBonusSpeed.addEventListener('input', () => {
      rootState.bonusSpeedIdx = Math.max(0, Math.min(4, Number(dom.rngBonusSpeed.value)));
      updateSpeedDialsUI();
      scheduleSaveState();
    });
  }

  if (dom.btnWakeLock) {
    dom.btnWakeLock.addEventListener('click', () => {
      rootState.wakeLockOn = !rootState.wakeLockOn;
      syncWakeLock();
      saveState();
      showToast(rootState.wakeLockOn ? 'Wake Lock Enabled' : 'Wake Lock Disabled', rootState.wakeLockOn ? 'Screen will stay awake while Auto-Play is running.' : 'Screen will follow your normal sleep timer.');
    });
  }

  if (dom.btnMobileSwipes) {
    dom.btnMobileSwipes.addEventListener('click', () => {
      rootState.mobileSwipesOn = rootState.mobileSwipesOn === false;
      applyMobileSwipesUI();
      saveState();
      showToast(rootState.mobileSwipesOn ? 'Mobile Swipes On' : 'Mobile Swipes Off', rootState.mobileSwipesOn ? 'Top swipe switches Era · bottom swipe switches tab.' : 'Horizontal swipe gestures disabled.');
    });
  }

  if (dom.mobileBonusBanner) {
    dom.mobileBonusBanner.addEventListener('click', () => {
      closeMobileSettings();
      hideSymbolPopover();
      setMobileView('play');
      window.scrollTo({ top: 0, behavior: 'instant' });
      scheduleMobileScrollLock();
    });
  }

  if (dom.btnMobileControlsToggle) {
    dom.btnMobileControlsToggle.addEventListener('click', () => {
      rootState.mobileControlsExpanded = !rootState.mobileControlsExpanded;
      applyMobileControlsUI();
      saveState();
    });
  }

  if (dom.btnReloadApp) {
    dom.btnReloadApp.addEventListener('click', () => {
      saveState();
      const baseUrl = window.location.origin + window.location.pathname;
      window.location.replace(`${baseUrl}?r=${Date.now()}`);
    });
  }

  if (dom.mobileNavBar) {
    dom.mobileNavBar.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-mob-nav]');
      if (!btn) return;
      closeMobileSettings();
      hideSymbolPopover();
      setMobileView(btn.dataset.mobNav);
      window.scrollTo({ top: 0, behavior: 'instant' });
      scheduleMobileScrollLock();
    });
  }
  if (dom.subMathBtnMobile) {
    dom.subMathBtnMobile.addEventListener('click', () => {
      activateShopPane('paneMath');
      window.scrollTo({ top: 0, behavior: 'instant' });
      scheduleMobileScrollLock();
    });
  }
  if (dom.btnMobileBackStats) {
    dom.btnMobileBackStats.addEventListener('click', () => {
      activateShopPane('paneStats');
      window.scrollTo({ top: 0, behavior: 'instant' });
      scheduleMobileScrollLock();
    });
  }

  dom.btnVolMedium.addEventListener('click', () => setVolatility('medium'));
  dom.btnVolHigh.addEventListener('click', () => setVolatility('high'));
  dom.btnVolExtreme.addEventListener('click', () => setVolatility('extreme'));

  dom.cabinetOverlay.addEventListener('click', () => dismissCabinetOverlay());
  dom.ovBtn.addEventListener('click', (ev) => { ev.stopPropagation(); dismissCabinetOverlay(true); });
  dom.btnClaimBounty.addEventListener('click', () => claimBounty());

  document.querySelectorAll('.buy-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      rootState.buyMode = btn.dataset.buymode;
      renderUpgrades();
      saveState();
    });
  });
  if (dom.btnBuyAllAff) dom.btnBuyAllAff.addEventListener('click', () => buyAllAffordableUpgrades());

  dom.volCardMedium.addEventListener('click', () => setVolatility('medium'));
  dom.volCardHigh.addEventListener('click', () => setVolatility('high'));
  dom.volCardExtreme.addEventListener('click', () => setVolatility('extreme'));

  dom.craftBody.addEventListener('click', (ev) => {
    const placeBtn = ev.target.closest('[data-craft-type]');
    if (placeBtn && !placeBtn.disabled) {
      const key = placeBtn.dataset.craftType, reel = Number(placeBtn.dataset.craftReel);
      sfx.unlock(); sfx.upgrade();
      state.craft[key].push(reel);
      rebuildLiveStripsAndMath(); renderCraftTab(); renderLiveMathTab(); updateTabNotificationDots(); saveState();
      return;
    }
    const autoBtn = ev.target.closest('[data-craft-auto]');
    if (autoBtn && !autoBtn.disabled) {
      const key = autoBtn.dataset.craftAuto;
      const cap = key === 'wilds' ? (state.upg.addWilds || 0) : key === 'orbs' ? (state.upg.addOrbs || 0) : (state.upg.addRelics || 0);
      const reels = key === 'wilds' ? eraCfg().wildReels : Array.from({ length: eraMeta().cols }, (_, i) => i);
      while (state.craft[key].length < cap) state.craft[key].push(reels[state.craft[key].length % reels.length]);
      sfx.unlock(); sfx.upgrade();
      rebuildLiveStripsAndMath(); renderCraftTab(); renderLiveMathTab(); updateTabNotificationDots(); saveState();
      return;
    }
    const resetBtn = ev.target.closest('[data-craft-reset]');
    if (resetBtn && !resetBtn.disabled) {
      state.craft[resetBtn.dataset.craftReset] = [];
      rebuildLiveStripsAndMath(); renderCraftTab(); renderLiveMathTab(); updateTabNotificationDots(); saveState();
    }
  });

  dom.btnFastBonus.addEventListener('click', () => {
    const cur = getBonusMode();
    const fastAvail = isFastBonusUnlocked();
    const next = cur === 'interactive'
      ? 'autoWatch'
      : (cur === 'autoWatch' && fastAvail)
        ? 'fast'
        : 'interactive';
    rootState.bonusMode = next;
    syncFastBonusFlag();
    updateHud();
    saveState();
    const msg = next === 'interactive'
      ? 'Interactive bonuses now wait for your clicks!'
      : next === 'autoWatch'
        ? 'Auto-chooses interactive picks while still playing the full animated bonus!'
        : 'Instant Fast-Skip enabled for rapid bonus resolution!';
    showToast(`Bonus Mode: ${next === 'fast' ? 'Fast Skip' : next === 'autoWatch' ? 'Auto-Watch' : 'Interactive'}`, msg);
  });
  dom.btnFxMode.addEventListener('click', () => {
    rootState.lowFx = !rootState.lowFx;
    applyFxModeUI();
    saveState();
  });
  dom.btnNotation.addEventListener('click', () => {
    rootState.scientific = !rootState.scientific;
    updateHud(); renderUpgrades(); if (runtime.activeTab === 'panePrestige') renderPrestigeTab(); if (runtime.activeTab === 'paneMath') renderLiveMathTab(); saveState();
  });
  dom.btnSound.addEventListener('click', () => {
    rootState.soundOn = !rootState.soundOn; sfx.on = rootState.soundOn;
    if (rootState.soundOn) sfx.unlock();
    updateHud(); saveState();
  });

  document.querySelectorAll('.shop-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => activateShopPane(btn.dataset.pane));
  });

  dom.subStatsBtn.addEventListener('click', () => {
    runtime.statsSubTab = 'stats';
    dom.subStatsBtn.classList.add('active'); dom.subTrophiesBtn.classList.remove('active');
    dom.subStatsView.style.display = 'block'; dom.subTrophiesView.style.display = 'none';
    renderStats();
  });
  dom.subTrophiesBtn.addEventListener('click', () => {
    runtime.statsSubTab = 'trophies';
    dom.subTrophiesBtn.classList.add('active'); dom.subStatsBtn.classList.remove('active');
    dom.subStatsView.style.display = 'none'; dom.subTrophiesView.style.display = 'block';
    renderTrophies();
  });

  let holdBuyDelayTimer = null;
  let holdBuyRepeatTimer = null;
  let holdBuyTargetBtn = null;
  let lastPointerBuyAt = 0;

  function stopHoldBuy() {
    if (holdBuyDelayTimer) { clearTimeout(holdBuyDelayTimer); holdBuyDelayTimer = null; }
    if (holdBuyRepeatTimer) { clearInterval(holdBuyRepeatTimer); holdBuyRepeatTimer = null; }
    holdBuyTargetBtn = null;
  }

  dom.upgradeList.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    const btn = ev.target.closest('[data-buy]');
    if (!btn || btn.disabled) return;
    stopHoldBuy();
    const id = btn.dataset.buy;
    lastPointerBuyAt = performance.now();
    if (!buyUpgrade(id)) return;
    holdBuyTargetBtn = btn;
    holdBuyDelayTimer = setTimeout(() => {
      holdBuyDelayTimer = null;
      holdBuyRepeatTimer = setInterval(() => {
        if (!holdBuyTargetBtn || holdBuyTargetBtn.disabled || !buyUpgrade(id)) stopHoldBuy();
      }, 75);
    }, 320);
  });
  dom.upgradeList.addEventListener('pointerout', (ev) => {
    if (holdBuyTargetBtn && !holdBuyTargetBtn.contains(ev.relatedTarget)) stopHoldBuy();
  });
  window.addEventListener('pointerup', stopHoldBuy);
  window.addEventListener('pointercancel', stopHoldBuy);
  window.addEventListener('blur', stopHoldBuy);

  dom.upgradeList.addEventListener('click', (ev) => {
    // Keyboard activation (Enter/Space) fires click without pointerdown; skip duplicate mouse click right after pointerdown
    if (performance.now() - lastPointerBuyAt < 450 && ev.detail > 0) return;
    const btn = ev.target.closest('[data-buy]');
    if (btn && !btn.disabled) buyUpgrade(btn.dataset.buy);
  });

  dom.eraWonderBanner.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-build-wonder]');
    if (btn) buildWonder(btn.dataset.buildWonder);
  });

  dom.wondersList.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-build-wonder]');
    if (btn && !btn.disabled) buildWonder(btn.dataset.buildWonder);
  });

  dom.pantheonTree.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-buy-pantheon]');
    if (btn && !btn.disabled) buyPantheonNode(btn.dataset.buyPantheon);
  });

  dom.solarRelicsList.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-buy-relic]');
    if (!btn || btn.disabled) return;
    const def = SOLAR_RELIC_DEFS.find((r) => r.id === btn.dataset.buyRelic);
    if (!def || state.solarRelics[def.id] || state.shards < def.cost) return;
    sfx.unlock(); sfx.ascend();
    state.shards -= def.cost;
    state.solarRelics[def.id] = true;
    rebuildLiveStripsAndMath(); renderPrestigeTab(); renderLiveMathTab(); updateHud(); saveState();
    showToast(`Mastery Relic Claimed: ${def.name}`, def.desc);
  });

  dom.sanctumList.addEventListener('click', (ev) => {
    const sanctums = eraCfg().sanctums;
    const uBtn = ev.target.closest('[data-unlock-sanctum]');
    if (uBtn && !uBtn.disabled) {
      const sid = Number(uBtn.dataset.unlockSanctum), s = sanctums[sid];
      const cost = getSanctumCost(s, state.highestSanctumEver);
      if (s && state.credits >= cost) {
        sfx.unlock(); state.credits -= cost;
        state.sanctumUnlocked = Math.max(state.sanctumUnlocked, sid);
        state.highestSanctumEver = Math.max(state.highestSanctumEver, sid);
        state.activeSanctum = sid;
        sfx.ascend(); triggerCabinetShake(); applyEraLayoutAndTheme(); checkTrophies();
        renderPrestigeTab(); renderLiveMathTab(); updateHud(); saveState();
        showToast(`SANCTUM UNLOCKED: ${s.name}!`, `ALL earnings multiplied by ${s.mult}× this run!`);
      }
      return;
    }
    const eBtn = ev.target.closest('[data-enter-sanctum]');
    if (eBtn) {
      const sid = Number(eBtn.dataset.enterSanctum);
      if (sid <= state.sanctumUnlocked) {
        state.activeSanctum = sid; applyEraLayoutAndTheme(); renderPrestigeTab(); renderLiveMathTab(); updateHud(); saveState();
      }
    }
  });

  dom.btnAscend.addEventListener('click', () => performAscension());

  dom.astralList.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-buy-astral]');
    if (!btn || btn.disabled) return;
    const def = ASTRAL_PERKS.find((a) => a.id === btn.dataset.buyAstral);
    if (!def) return;
    const lvl = state.astral[def.id] || 0, cost = getAstralCost(def);
    if (lvl >= def.max || state.shards < cost) return;
    sfx.unlock(); state.shards -= cost; state.astral[def.id] = lvl + 1; sfx.upgrade();
    rebuildLiveStripsAndMath(); applyProgressiveRevealUI(); renderPrestigeTab(); renderLiveMathTab(); updateHud(); updateSpinDeckUI(); saveState();
    showToast(`Astral Perk Upgraded: ${def.name}`, `Now Rank ${lvl + 1}/${def.max}`);
  });

  dom.btnRunVerify.addEventListener('click', () => runLive25kVerifier());

  dom.btnClaimOffline.addEventListener('click', () => {
    const amt = runtime.pendingOfflineCredits;
    runtime.pendingOfflineCredits = 0;
    dom.offlineModal.classList.remove('open');
    if (amt > 0) {
      sfx.unlock(); sfx.win(1, 1);
      awardCredits(amt, { popup: true, popupText: `OFFLINE +${fmtNum(amt)}!`, popupCls: 'big' });
      updateHud(); refreshShopAffordability(); saveState();
    }
  });

  if (dom.rngMasterVol) {
    dom.rngMasterVol.addEventListener('input', () => {
      const pct = Math.max(0, Math.min(100, Number(dom.rngMasterVol.value) || 0));
      rootState.masterVol = pct / 100;
      sfx.unlock();
      updateSpeedDialsUI();
      sfx.safeDialClick();
      saveState();
    });
  }
  if (dom.nextUnlockBar) {
    dom.nextUnlockBar.addEventListener('click', () => {
      const dest = canBuildWonder(eraId()) ? 'panePantheon' : 'panePrestige';
      if (window.innerWidth <= 820) setMobileView(dest);
      else activateShopPane(dest);
    });
  }
  if (dom.btnAutoClaimBounty) {
    dom.btnAutoClaimBounty.addEventListener('click', () => {
      if (!isAutoClaimUnlocked()) return;
      rootState.autoClaimBounties = !rootState.autoClaimBounties;
      sfx.unlock(); sfx.upgrade();
      updateHud(); saveState();
    });
  }
  if (dom.btnAutoBuyUpg) {
    dom.btnAutoBuyUpg.addEventListener('click', () => {
      if (!isAutoBuyUnlocked()) return;
      rootState.autoBuyUpgrades = !rootState.autoBuyUpgrades;
      sfx.unlock(); sfx.upgrade();
      updateHud(); saveState();
      showToast(rootState.autoBuyUpgrades ? 'Auto-Buy Upgrades ON' : 'Auto-Buy Upgrades OFF', rootState.autoBuyUpgrades ? 'Automatically invests in cheapest affordable upgrades between spins.' : 'Manual upgrade buying restored.');
    });
  }
  if (dom.btnAutoPlaceAllCraft) {
    dom.btnAutoPlaceAllCraft.addEventListener('click', () => {
      const cfg = eraCfg();
      const cols = eraMeta().cols;
      const allReels = Array.from({ length: cols }, (_, i) => i);
      const tok = getUnspentCraftTokens();
      if (tok.total <= 0) return;
      sfx.unlock(); sfx.upgrade();
      for (let i = 0; i < tok.wildLeft; i++) state.craft.wilds.push(cfg.wildReels[state.craft.wilds.length % cfg.wildReels.length]);
      for (let i = 0; i < tok.orbLeft; i++) state.craft.orbs.push(allReels[state.craft.orbs.length % cols]);
      for (let i = 0; i < tok.relLeft; i++) state.craft.relics.push(allReels[state.craft.relics.length % cols]);
      rebuildLiveStripsAndMath();
      renderCraftTab(); renderLiveMathTab(); updateHud(); updateTabNotificationDots(); saveState();
      showToast(`Auto-Placed ${tok.total} Craft Tokens!`, 'Balanced evenly across all valid reels.');
    });
  }
  if (dom.pantheonFilterBar) {
    dom.pantheonFilterBar.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-pfilter]');
      if (!btn) return;
      rootState.pantheonFilter = btn.dataset.pfilter;
      renderPantheonTab();
      saveState();
    });
  }
  if (dom.cabinetSkinsGrid) {
    dom.cabinetSkinsGrid.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-equip-skin]');
      if (!btn || btn.disabled) return;
      const sk = CABINET_SKINS.find((x) => x.id === btn.dataset.equipSkin);
      if (!sk || !isCabinetSkinUnlocked(sk)) return;
      rootState.cabinetSkin = sk.id;
      sfx.unlock(); sfx.upgrade();
      applyEraLayoutAndTheme();
      renderTrophies();
      saveState();
      showToast(`Cabinet Frame: ${sk.name}`, 'Cosmetic frame applied to your slot cabinet!');
    });
  }

  function encodeSaveCode(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'SOLIS1:' + btoa(bin);
  }
  function decodeSaveCodeOrJson(raw) {
    const txt = (raw || '').trim();
    if (txt.startsWith('SOLIS1:')) {
      const bin = atob(txt.slice(7));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return JSON.parse(new TextDecoder().decode(bytes));
    }
    return JSON.parse(txt);
  }

  const importModalEl = $('importModal'), importTextEl = $('importTextarea');

  if (dom.btnCopySaveCode) {
    dom.btnCopySaveCode.addEventListener('click', () => {
      saveState();
      const code = encodeSaveCode(rootState);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(
          () => showToast('Save Code Copied!', 'Paste this SOLIS1:... code on your phone or desktop to transfer all 9 Eras!'),
          () => { importTextEl.value = code; importModalEl.classList.add('open'); importTextEl.select(); }
        );
      } else {
        importTextEl.value = code;
        importModalEl.classList.add('open');
        importTextEl.select();
      }
    });
  }

  dom.btnExportSave.addEventListener('click', () => {
    saveState();
    const json = JSON.stringify(rootState, null, 2);
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'solis-clicker-save.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Save JSON Downloaded!', 'Saved solis-clicker-save.json with all 9 Eras.');
    } catch {
      showToast('Save Stored', `${json.length} bytes stored in localStorage.`);
    }
  });

  $('btnImportSave').addEventListener('click', () => { importTextEl.value = ''; importModalEl.classList.add('open'); importTextEl.focus(); });
  $('btnCancelImport').addEventListener('click', () => importModalEl.classList.remove('open'));
  $('btnConfirmImport').addEventListener('click', () => {
    try {
      const parsed = decodeSaveCodeOrJson(importTextEl.value);
      if (!parsed || typeof parsed !== 'object' || (typeof parsed.credits !== 'number' && !parsed.eras)) {
        showToast('Invalid Save JSON', 'Save must be a valid Solis Clicker JSON object.');
        return;
      }
      rootState = hydrateRootState(parsed);
      state = rootState.eras[rootState.activeEra];
      runtime.displayCredits = state.credits;
      runtime.wasPrestigeReady = isPrestigeReady();
      runtime.sessionPoints = [state.runCredits];
      runtime.activeRuneSpots = null;
      runtime.currentGrid = makeInitialGridForEra(eraId());
      importModalEl.classList.remove('open');

      rebuildLiveStripsAndMath();
      applyEraLayoutAndTheme();
      applyProgressiveRevealUI();
      updateSpeedDialsUI();
      if (activeVolatility() !== 'medium') {
        runtime.currentGrid = buildGrid(LIVE_BASE_STRIPS, sampleStops(LIVE_BASE_STRIPS));
      }
      const impOrbs = {};
      const cfg = eraCfg();
      const { cols, rows } = eraMeta();
      if (hasP1()) {
        for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) if (runtime.currentGrid[c][r] === cfg.orbSym) impOrbs[`${c},${r}`] = drawActiveOrbPrize();
      }
      renderStaticGrid(runtime.currentGrid, impOrbs, eraHelpers().wildMult, getEffectiveStake());
      renderUpgrades(); renderCraftTab(); renderPrestigeTab(); renderPantheonTab(); renderLiveMathTab(); renderTrophies(); renderStats();
      updateVesselsUI(); updateSpinDeckUI(); updateHud(); updateTabNotificationDots(); resetBaseModeHeader();
      saveState();
      showToast('Save Imported!', `Restored ${eraMeta().name} & Pantheon progress cleanly.`);
    } catch {
      showToast('Invalid Save JSON', 'Could not parse JSON — check for missing braces.');
    }
  });

  dom.btnHardReset.addEventListener('click', () => {
    const now = performance.now();
    if (now > runtime.resetConfirmUntil) {
      runtime.resetConfirmUntil = now + 5000;
      dom.btnHardReset.textContent = 'Click Again to Confirm Hard Reset';
      setTimeout(() => { if (performance.now() >= runtime.resetConfirmUntil) dom.btnHardReset.textContent = 'Hard Reset All Progress'; }, 5100);
      return;
    }
    window.localStorage.removeItem(STORAGE_KEY);
    rootState = defaultRootState();
    state = rootState.eras.egypt;
    runtime.displayCredits = 0; runtime.hotStreak = 0; runtime.recentEarnings = []; runtime.resetConfirmUntil = 0;
    runtime.patronActiveUntil = 0; runtime.patronCooldownUntil = 0; runtime.patronActiveKind = null;
    runtime.wasPrestigeReady = false; runtime.sessionPoints = [0]; runtime.activeRuneSpots = null;
    runtime.currentGrid = makeInitialGridForEra('egypt');
    dom.btnHardReset.textContent = 'Hard Reset All Progress';
    rebuildLiveStripsAndMath(); applyEraLayoutAndTheme(); applyProgressiveRevealUI(); updateSpeedDialsUI();
    renderStaticGrid(runtime.currentGrid, {}, eraHelpers().wildMult, getEffectiveStake());
    renderUpgrades(); renderCraftTab(); renderPrestigeTab(); renderPantheonTab(); renderLiveMathTab(); renderTrophies(); renderStats();
    updateVesselsUI(); updateSpinDeckUI(); updateHud(); updateTabNotificationDots(); resetBaseModeHeader();
    showToast('Progress Reset', 'Fresh Run I Ancient Egypt cabinet ready!');
  });

  dom.reelsViewport.addEventListener('pointerover', (ev) => {
    if (ev.pointerType === 'touch' || runtime.phase !== 'IDLE' || pinnedPopoverCell) return;
    const cell = ev.target.closest('.sym-cell[data-sym]');
    if (cell) showSymbolPopover(cell.dataset.sym, cell);
  });
  dom.reelsViewport.addEventListener('pointerout', (ev) => {
    if (pinnedPopoverCell) return;
    const related = ev.relatedTarget && ev.relatedTarget.closest ? ev.relatedTarget.closest('.sym-cell[data-sym]') : null;
    if (!related) hideSymbolPopover();
  });
  dom.reelsViewport.addEventListener('click', (ev) => {
    if (runtime.phase === 'SPINNING') {
      hideSymbolPopover();
      handleSpinAction();
      return;
    }
    if (runtime.phase !== 'IDLE') return;
    const cell = ev.target.closest('.sym-cell[data-sym]');
    if (!cell) { hideSymbolPopover(); return; }
    if (pinnedPopoverCell === cell) { hideSymbolPopover(); return; }
    pinnedPopoverCell = cell;
    showSymbolPopover(cell.dataset.sym, cell);
  });

  // Mobile Zone Swipes with Live Rubber-Band Drag + 2-Stage Slide Transition
  // Top 42% -> Switch Unlocked Eras (all pages); Bottom 58% -> Switch Page Tabs
  const MOBILE_SWIPE_TABS = ['play', 'paneUpgrades', 'paneCraft', 'panePrestige', 'panePantheon', 'paneStats'];
  let swipeStartX = 0, swipeStartY = 0, swipeStartT = 0, swipeBlocked = false, swipeDragging = false, swipeZoneTop = false;

  function resolveSwipeTarget(isTopZone, dx) {
    if (isTopZone) {
      const unlockedList = ERA_ORDER.filter((id) => rootState.unlockedEras[id]);
      if (unlockedList.length <= 1) return null;
      const ci = unlockedList.indexOf(eraId());
      const ni = dx < 0 ? Math.min(unlockedList.length - 1, ci + 1) : Math.max(0, ci - 1);
      if (ni === ci) return null;
      return { kind: 'era', id: unlockedList[ni] };
    }
    const view = dom.app.getAttribute('data-mobile-view') || 'play';
    const curKey = view === 'play' ? 'play' : (runtime.activeTab === 'paneMath' ? 'paneStats' : runtime.activeTab);
    const curIdx = Math.max(0, MOBILE_SWIPE_TABS.indexOf(curKey));
    const nextIdx = dx < 0 ? Math.min(MOBILE_SWIPE_TABS.length - 1, curIdx + 1) : Math.max(0, curIdx - 1);
    if (nextIdx === curIdx) return null;
    return { kind: 'tab', tab: MOBILE_SWIPE_TABS[nextIdx] };
  }

  function snapBackSwipeDrag() {
    const el = dom.workspaceGrid;
    if (!el || !swipeDragging) return;
    swipeDragging = false;
    el.style.transition = 'transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.18s ease-out';
    el.style.transform = 'translateX(0px)';
    el.style.opacity = '1';
    setTimeout(() => {
      if (!swipeDragging) clearWorkspaceSwipeStyles();
    }, 190);
  }

  if (dom.app) {
    dom.app.addEventListener('touchstart', (ev) => {
      if (rootState.inBlackjack || window.innerWidth > 820 || rootState.mobileSwipesOn === false || ev.touches.length !== 1) { swipeBlocked = true; return; }
      const tgt = ev.target;
      const onPlayView = (dom.app.getAttribute('data-mobile-view') || 'play') === 'play';
      const blockingSheet = onPlayView && dom.cabinetOverlay && dom.cabinetOverlay.classList.contains('active') && dom.cabinetOverlay.classList.contains('no-backdrop-dismiss');
      if (
        blockingSheet ||
        (dom.offlineModal && dom.offlineModal.classList.contains('open')) ||
        (importModalEl && importModalEl.classList.contains('open')) ||
        (tgt && tgt.closest && tgt.closest('input, textarea, #topActionsDrawer, #eraSwitcher, #pantheonFilterBar, .table-scroll-wrap'))
      ) {
        swipeBlocked = true;
        return;
      }
      swipeBlocked = false;
      swipeDragging = false;
      swipeStartX = ev.touches[0].clientX;
      swipeStartY = ev.touches[0].clientY;
      swipeZoneTop = swipeStartY <= window.innerHeight * 0.42;
      swipeStartT = performance.now();
    }, { passive: true });

    dom.app.addEventListener('touchmove', (ev) => {
      if (swipeBlocked || window.innerWidth > 820 || rootState.mobileSwipesOn === false || ev.touches.length !== 1) return;
      const dx = ev.touches[0].clientX - swipeStartX;
      const dy = ev.touches[0].clientY - swipeStartY;
      if (!swipeDragging) {
        if (Math.abs(dy) > 28 && Math.abs(dy) > Math.abs(dx)) {
          swipeBlocked = true;
          return;
        }
        if (Math.abs(dx) < 16 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
        swipeDragging = true;
      }
      const target = resolveSwipeTarget(swipeZoneTop, dx);
      const damp = target ? 0.42 : 0.14;
      const maxShift = target ? 56 : 18;
      const shift = Math.max(-maxShift, Math.min(maxShift, dx * damp));
      if (dom.workspaceGrid && !rootState.lowFx) {
        dom.workspaceGrid.style.transition = 'none';
        dom.workspaceGrid.style.transform = `translateX(${shift.toFixed(1)}px)`;
        dom.workspaceGrid.style.opacity = target ? (1 - Math.abs(shift) / 230).toFixed(3) : '1';
      }
    }, { passive: true });

    dom.app.addEventListener('touchcancel', () => {
      snapBackSwipeDrag();
      swipeBlocked = true;
    }, { passive: true });

    dom.app.addEventListener('touchend', (ev) => {
      if (swipeBlocked || window.innerWidth > 820 || rootState.mobileSwipesOn === false || !ev.changedTouches.length) {
        snapBackSwipeDrag();
        return;
      }
      const dx = ev.changedTouches[0].clientX - swipeStartX;
      const dy = ev.changedTouches[0].clientY - swipeStartY;
      const dt = performance.now() - swipeStartT;
      const qualifies = dt <= 460 && Math.abs(dx) >= 74 && Math.abs(dy) <= 60 && Math.abs(dx) >= Math.abs(dy) * 1.9;
      const target = qualifies ? resolveSwipeTarget(swipeZoneTop, dx) : null;
      if (!target) {
        snapBackSwipeDrag();
        return;
      }
      swipeDragging = false;
      const dir = dx < 0 ? 'right' : 'left';
      closeMobileSettings();
      hideSymbolPopover();
      triggerHaptic(target.kind === 'era' ? 18 : 12);
      runMobileSwipeTransition(dir, () => {
        if (target.kind === 'era') {
          switchEra(target.id);
        } else {
          setMobileView(target.tab);
          window.scrollTo({ top: 0, behavior: 'instant' });
        }
      });
    }, { passive: true });
  }
  document.addEventListener('click', (ev) => {
    if (pinnedPopoverCell && !ev.target.closest('#reelsViewport')) hideSymbolPopover();
  });
  window.addEventListener('scroll', () => hideSymbolPopover(), { passive: true });

  window.addEventListener('keydown', (ev) => {
    if (ev.code === 'Escape') { hideSymbolPopover(); return; }
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return;
    if (rootState.inBlackjack) {
      if (ev.code === 'Space' && !ev.repeat) {
        ev.preventDefault();
        if (bjRuntime.phase === 'BETTING') bjDealHand();
        else if (bjRuntime.phase === 'RESULT') bjRebetAndDeal();
      } else if (bjRuntime.phase === 'PLAYING' && !ev.repeat) {
        const k = (ev.key || '').toLowerCase();
        if (k === 'h') bjHit();
        else if (k === 's') bjStand();
        else if (k === 'd') bjDouble();
        else if (k === 'p') bjSplit();
      }
      return;
    }
    if (ev.code !== 'Space' || ev.repeat) return;
    ev.preventDefault();
    handleSpinAction();
  });
  window.addEventListener('beforeunload', () => saveState());
  document.addEventListener('visibilitychange', () => {
    if (dom.app) dom.app.classList.toggle('tab-hidden', document.hidden);
    syncWakeLock();
    if (!document.hidden) {
      updateEraSwitcherUI();
      updateSpinDeckUI();
      updateHud();
      refreshShopAffordability();
      updateTabNotificationDots();
    }
  });

  /* =========================================================================
     X. GRAND VIP BLACKJACK CONTROLLER — 6-Deck Vegas S17 + Mastery Chip Engine
     ========================================================================= */
  const bjRuntime = {
    phase: 'BETTING', // BETTING | DEALING | INSURANCE | PLAYING | DEALER | RESULT
    shoe: BJ ? BJ.createShoe() : [],
    activeSpot: 'main', // main | pp | t213
    mainBet: 0,
    ppBet: 0,
    t213Bet: 0,
    insuranceBet: 0,
    dealerCards: [],
    dealerHoleHidden: true,
    hands: [], // [{ cards, bet, doubled, surrendered, fromSplit, outcome, label, payout, net }]
    activeHandIdx: 0,
    bannerMsg: 'Place your wager and press DEAL',
    bannerCls: '',
    sideBetMsg: '',
    activePane: 'bjPaneTables',
    activeMobView: 'table',
    lastAnimKey: '',
  };

  function bjLimits() {
    const bj = rootState.blackjack;
    return BJ.getTableLimits(bj.activeTable, bj.bankBreaks);
  }

  function syncBlackjackMasteryChips(showToasts = false) {
    if (!BJ || !rootState.blackjack) return 0;
    const bj = rootState.blackjack;
    if (rootState.wonders.modern && !bj.unlocked) bj.unlocked = true;
    if (!bj.unlocked) return 0;
    let totalAdded = 0;
    if (!bj.welcomeCompClaimed) {
      bj.welcomeCompClaimed = true;
      bj.chips += BJ.WELCOME_COMP_CHIPS;
      totalAdded += BJ.WELCOME_COMP_CHIPS;
    }
    const perEraAwarded = [];
    for (const id of ERA_ORDER) {
      const asc = rootState.eras[id]?.ascensions || 0;
      const curM = Math.max(0, asc - 4);
      const claimed = bj.claimedMasteryByEra[id] || 0;
      if (curM > claimed) {
        const delta = BJ.getMasteryChipsCumulative(curM) - BJ.getMasteryChipsCumulative(claimed);
        bj.claimedMasteryByEra[id] = curM;
        bj.chips += delta;
        bj.totalMasteryChipsEarned += delta;
        totalAdded += delta;
        perEraAwarded.push(`${ERA_META[id].name} M${curM} (+${fmtNum(delta, 0)})`);
      }
    }
    if (totalAdded > 0 && showToasts) {
      showToast(`+${fmtNum(totalAdded, 0)} VIP Blackjack Chips!`, perEraAwarded.join(' · ') || 'Grand Salon Welcome Comp!');
    }
    if (dom.eraSubBlackjack) updateEraSwitcherUI();
    return totalAdded;
  }

  function bjTotalPendingBet() {
    return bjRuntime.mainBet + bjRuntime.ppBet + bjRuntime.t213Bet;
  }

  function bjRefundPendingBets() {
    const bj = rootState.blackjack;
    const sum = bjTotalPendingBet();
    if (sum > 0) {
      bj.chips += sum;
      bjRuntime.mainBet = 0;
      bjRuntime.ppBet = 0;
      bjRuntime.t213Bet = 0;
    }
  }

  function bjEnsureShoe() {
    if (!BJ) return;
    if (BJ.needsReshuffle(bjRuntime.shoe)) {
      bjRuntime.shoe = BJ.createShoe();
      if (rootState.inBlackjack) {
        showToast('Fresh 6-Deck Shoe Shuffled', '312 Web Crypto CSPRNG cards ready!');
      }
    }
  }

  function enterBlackjack(opts = {}) {
    if (!BJ) return;
    const bj = rootState.blackjack;
    if (!bj.unlocked) {
      showToast('Grand VIP Blackjack Locked', 'Reach Modern Age Prestige IV and build The Quantum Spire in the Pantheon tab!');
      return;
    }
    if (runtime.phase !== 'IDLE') abortActiveSpinOrBonus();
    if (runtime.activeScarabEl) { runtime.activeScarabEl.remove(); runtime.activeScarabEl = null; }
    clearMobileBonusBanner();
    syncBlackjackMasteryChips(!opts.silent);
    if (!bjRuntime.shoe.length) bjRuntime.shoe = BJ.createShoe();

    rootState.inBlackjack = true;
    dom.app.classList.add('mode-blackjack');
    dom.app.setAttribute('data-bj-mob', bjRuntime.activeMobView || 'table');
    hideSymbolPopover();
    if (!opts.silent) { sfx.unlock(); sfx.chipClink(); }
    saveState();
    updateEraSwitcherUI();
    renderBlackjackAll();
    scheduleMobileScrollLock();
  }

  function exitBlackjack() {
    if (bjRuntime.phase === 'DEALING' || bjRuntime.phase === 'INSURANCE' || bjRuntime.phase === 'PLAYING' || bjRuntime.phase === 'DEALER') {
      showToast('Finish Current Hand', 'Complete your active Blackjack hand before leaving the table!');
      return false;
    }
    bjRefundPendingBets();
    rootState.inBlackjack = false;
    dom.app.classList.remove('mode-blackjack');
    dom.app.removeAttribute('data-bj-mob');
    saveState();
    applyEraLayoutAndTheme();
    updateHud();
    return true;
  }

  function bjRenderCardsInto(container, cards, hideHole = false, animateFrom = 99, flippedIdx = -1) {
    if (!container) return;
    const backId = rootState.blackjack.activeCardBack || 'navy';
    container.innerHTML = cards.map((card, i) => {
      const isHidden = hideHole && i === 1;
      const animCls = i === flippedIdx ? ' bj-card-flip' : (i >= animateFrom ? ' bj-card-enter' : '');
      return `<div class="bj-card-slot${animCls}">${BJ.renderCardSVG(card, isHidden, backId)}</div>`;
    }).join('');
  }

  function renderBlackjackHudAndTable(animateDealerFrom = 99, flippedDealerIdx = -1, animateHandIdx = -1, animateHandFrom = 99) {
    if (!BJ || !dom.bjCabinet) return;
    const bj = rootState.blackjack;
    const { min, max, table } = bjLimits();
    const sMult = BJ.getStreakMult(bj.streak);

    dom.bjCabinet.setAttribute('data-felt', bj.activeFelt || 'emerald');
    setText(dom.sanctumHeaderSub, `Grand VIP Salon · ${table.name} · 6-Deck Vegas Blackjack`);
    setText(dom.bjChipsVal, fmtNum(bj.chips, 0));
    setText(dom.bjChipsSub, `Mastery: +${fmtNum(bj.totalMasteryChipsEarned, 0)}`);
    setText(dom.bjTableNameVal, table.short);
    setText(dom.bjTableLimitsLbl, `Min ${fmtNum(min, 0)} · Max ${fmtNum(max, 0)}`);
    setText(dom.bjStreakVal, String(bj.streak));
    setText(dom.bjStreakMultLbl, `${sMult.toFixed(2)}× Win Mult`);
    setText(dom.bjShoeVal, `${bjRuntime.shoe.length} / 312`);
    setText(dom.bjCrownVal, `Bank Breaks: ${bj.bankBreaks}`);
    setText(dom.bjTableTag, `${table.roman}. ${table.name.toUpperCase()} · 6-DECK S17 · 3:2 BJ`);
    setText(dom.bjShoePill, `CUT: ${BJ.SHOE_CUT_REMAINING}`);

    // Dealer display
    bjRenderCardsInto(dom.bjDealerCards, bjRuntime.dealerCards, bjRuntime.dealerHoleHidden, animateDealerFrom, flippedDealerIdx);
    if (!bjRuntime.dealerCards.length) {
      setText(dom.bjDealerTotal, '—');
      dom.bjDealerTotal.className = 'bj-total-badge';
    } else if (bjRuntime.dealerHoleHidden) {
      const upVal = BJ.cardValue(bjRuntime.dealerCards[0]);
      setText(dom.bjDealerTotal, bjRuntime.dealerCards[0].r === 'A' ? 'A' : String(upVal));
      dom.bjDealerTotal.className = 'bj-total-badge';
    } else {
      const dEv = BJ.evaluateHand(bjRuntime.dealerCards);
      setText(dom.bjDealerTotal, dEv.label);
      dom.bjDealerTotal.className = 'bj-total-badge' + (dEv.isBust ? ' bust' : dEv.isNaturalBj ? ' bj' : '');
    }

    // Center banner
    setText(dom.bjBannerMsg, bjRuntime.bannerMsg);
    dom.bjBannerMsg.className = 'bj-banner-msg' + (bjRuntime.bannerCls ? ` ${bjRuntime.bannerCls}` : '');
    setText(dom.bjSideBetMsg, bjRuntime.sideBetMsg || '');

    // Player hands
    if (dom.bjPlayerHands) {
      if (!bjRuntime.hands.length) {
        dom.bjPlayerHands.innerHTML = `<div class="bj-hand-box"><div class="bj-cards-row"></div><div class="bj-hand-meta"><span>Main: ${fmtNum(bjRuntime.mainBet, 0)}</span>${bjRuntime.ppBet ? `<span>PP: ${fmtNum(bjRuntime.ppBet, 0)}</span>` : ''}${bjRuntime.t213Bet ? `<span>21+3: ${fmtNum(bjRuntime.t213Bet, 0)}</span>` : ''}</div></div>`;
      } else {
        const backId = bj.activeCardBack || 'navy';
        dom.bjPlayerHands.innerHTML = bjRuntime.hands.map((h, hi) => {
          const ev = BJ.evaluateHand(h.cards);
          const isActive = bjRuntime.phase === 'PLAYING' && hi === bjRuntime.activeHandIdx;
          const outCls = h.outcome === 'WIN' || h.outcome === 'BJ' ? ' hand-win'
            : (h.outcome === 'LOSE' || h.outcome === 'BUST' || h.outcome === 'SURRENDER' ? ' hand-lose' : '');
          const totCls = ev.isBust ? ' bust' : (ev.isNaturalBj && !h.fromSplit ? ' bj' : '');
          const cardsHtml = h.cards.map((c, ci) => {
            const animCls = (hi === animateHandIdx && ci >= animateHandFrom) ? ' bj-card-enter' : '';
            return `<div class="bj-card-slot${animCls}">${BJ.renderCardSVG(c, false, backId)}</div>`;
          }).join('');
          const outBadge = h.label ? `<span class="bj-hand-outcome ${h.outcome.toLowerCase()}">${h.label}</span>` : '';
          return `<div class="bj-hand-box${isActive ? ' active-hand' : ''}${outCls}">
            <div class="bj-cards-row">${cardsHtml}</div>
            <div class="bj-hand-meta">
              <span class="bj-total-badge${totCls}">${ev.label}</span>
              <span>Bet: ${fmtNum(h.bet, 0)}</span>
              ${outBadge}
            </div>
          </div>`;
        }).join('');
      }
    }

    // Spot buttons & control bars
    setText(dom.bjSpotMainVal, fmtNum(bjRuntime.mainBet, 0));
    setText(dom.bjSpotPpVal, fmtNum(bjRuntime.ppBet, 0));
    setText(dom.bjSpot213Val, fmtNum(bjRuntime.t213Bet, 0));
    document.querySelectorAll('.bj-spot-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.bjSpot === bjRuntime.activeSpot);
    });

    const isBet = bjRuntime.phase === 'BETTING';
    const isIns = bjRuntime.phase === 'INSURANCE';
    const isPlay = bjRuntime.phase === 'PLAYING';
    const isRes = bjRuntime.phase === 'RESULT';
    if (dom.bjBetControls) dom.bjBetControls.style.display = isBet ? 'block' : 'none';
    if (dom.bjInsuranceBar) dom.bjInsuranceBar.style.display = isIns ? 'flex' : 'none';
    if (dom.bjActionControls) dom.bjActionControls.style.display = isPlay ? 'grid' : 'none';
    if (dom.bjResultControls) dom.bjResultControls.style.display = isRes ? 'grid' : 'none';

    if (isBet) {
      const denoms = BJ.getChipDenomsForTable(min, max);
      dom.bjChipRack.innerHTML = denoms.map((v, idx) =>
        `<button class="bj-chip-btn c${idx}" data-bj-chip="${v}" type="button" ${bj.chips < v ? 'disabled' : ''}>${fmtNum(v, 0)}</button>`
      ).join('');
      dom.bjDealBtn.disabled = bjRuntime.mainBet < min;
      dom.bjRebetBtn.disabled = bj.lastMainBet <= 0 || bj.chips < (bj.lastMainBet + bj.lastPpBet + bj.last213Bet);
      dom.bjClearBetBtn.disabled = bjTotalPendingBet() <= 0;
      dom.bjDoubleBetBtn.disabled = bjRuntime.mainBet <= 0;
      dom.bjMaxBetBtn.disabled = bj.chips < min;
      if (dom.bjRebuyBar) dom.bjRebuyBar.style.display = (bj.chips + bjTotalPendingBet() < min) ? 'flex' : 'none';
    }
    if (isIns) {
      const insCost = Math.floor(bjRuntime.hands[0]?.bet * 0.5);
      setText(dom.bjInsuranceTxt, `Dealer shows Ace! Insurance (${fmtNum(insCost, 0)} Chips, pays 2:1)?`);
      dom.bjInsYesBtn.disabled = bj.chips < insCost;
    }
    if (isPlay) {
      const h = bjRuntime.hands[bjRuntime.activeHandIdx];
      const canDbl = Boolean(h && h.cards.length === 2 && !h.fromSplit && bj.chips >= h.bet);
      const canSpl = Boolean(h && BJ.canSplitHand(h.cards, bjRuntime.hands.length) && bj.chips >= h.bet);
      const canSur = Boolean(h && h.cards.length === 2 && !h.fromSplit && bjRuntime.hands.length === 1);
      dom.bjHitBtn.disabled = false;
      dom.bjStandBtn.disabled = false;
      dom.bjDoubleBtn.disabled = !canDbl;
      dom.bjSplitBtn.disabled = !canSpl;
      dom.bjSurrenderBtn.disabled = !canSur;
    }
    if (isRes) {
      const needRebet = Math.max(min, bj.lastMainBet) + bj.lastPpBet + bj.last213Bet;
      dom.bjRebetDealBtn.disabled = bj.chips < needRebet;
    }
    updateEraSwitcherUI();
    scheduleMobileScrollLock();
  }

  function renderBlackjackSidePanels() {
    if (!BJ) return;
    const bj = rootState.blackjack;
    const target = BJ.getBankBreakTarget(bj.bankBreaks);
    const pct = Math.min(100, (bj.chips / Math.max(1, target)) * 100);
    setText(dom.bjBankCount, `×${bj.bankBreaks}`);
    setText(dom.bjBankDesc, `Reach ${fmtNum(target, 0)} Chips to Break the Bank — scales all VIP Table limits & crowns your Salon!`);
    if (dom.bjBankFill) dom.bjBankFill.style.width = `${pct.toFixed(1)}%`;
    setText(dom.bjBankProgTxt, `${pct.toFixed(1)}%`);
    if (dom.bjBankBreakBtn) {
      const canBreak = bj.chips >= target && (bjRuntime.phase === 'BETTING' || bjRuntime.phase === 'RESULT');
      dom.bjBankBreakBtn.disabled = !canBreak;
      dom.bjBankBreakBtn.classList.toggle('can-buy', canBreak);
    }

    if (dom.bjTablesList) {
      dom.bjTablesList.innerHTML = BJ.VIP_TABLES.map((t) => {
        const lim = BJ.getTableLimits(t.id, bj.bankBreaks);
        const owned = Boolean(bj.unlockedTables[t.id]);
        const active = bj.activeTable === t.id;
        const canBuy = !owned && bj.chips >= t.unlockCost && (bjRuntime.phase === 'BETTING' || bjRuntime.phase === 'RESULT');
        const btn = active
          ? `<button class="buy-btn" type="button" disabled>SEATED</button>`
          : owned
            ? `<button class="buy-btn can-buy" data-bj-table="${t.id}" type="button">SIT DOWN</button>`
            : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-bj-unlock-table="${t.id}" type="button" ${canBuy ? '' : 'disabled'}>${fmtNum(t.unlockCost, 0)}</button>`;
        return `<div class="bj-table-card${active ? ' active' : ''}">
          <div class="bj-table-info">
            <div class="bj-table-name">${t.roman}. ${t.name}</div>
            <div class="bj-table-sub">Limits ${fmtNum(lim.min, 0)}–${fmtNum(lim.max, 0)} · ${t.desc}</div>
          </div>
          ${btn}
        </div>`;
      }).join('');
    }

    if (dom.bjFeltsGrid) {
      dom.bjFeltsGrid.innerHTML = BJ.FELT_THEMES.map((f) => {
        const owned = Boolean(bj.unlockedFelts[f.id]);
        const active = bj.activeFelt === f.id;
        const canBuy = !owned && bj.chips >= f.cost;
        const btn = active
          ? `<button class="buy-btn" type="button" disabled style="width:100%;">EQUIPPED</button>`
          : owned
            ? `<button class="buy-btn can-buy" data-bj-felt="${f.id}" type="button" style="width:100%;">USE</button>`
            : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-bj-buy-felt="${f.id}" type="button" style="width:100%;" ${canBuy ? '' : 'disabled'}>${fmtNum(f.cost, 0)}</button>`;
        return `<div class="bj-cosm-card${active ? ' active' : ''}">
          <div class="bj-felt-swatch" style="background:${f.swatch};border-color:${f.border};"></div>
          <div class="bj-cosm-name">${f.name}</div>
          ${btn}
        </div>`;
      }).join('');
    }

    if (dom.bjBacksGrid) {
      dom.bjBacksGrid.innerHTML = BJ.CARD_BACKS.map((cb) => {
        const owned = Boolean(bj.unlockedCardBacks[cb.id]);
        const active = bj.activeCardBack === cb.id;
        const canBuy = !owned && bj.chips >= cb.cost;
        const btn = active
          ? `<button class="buy-btn" type="button" disabled style="width:100%;">EQUIPPED</button>`
          : owned
            ? `<button class="buy-btn can-buy" data-bj-back="${cb.id}" type="button" style="width:100%;">USE</button>`
            : `<button class="buy-btn${canBuy ? ' can-buy' : ''}" data-bj-buy-back="${cb.id}" type="button" style="width:100%;" ${canBuy ? '' : 'disabled'}>${fmtNum(cb.cost, 0)}</button>`;
        return `<div class="bj-cosm-card${active ? ' active' : ''}">
          <div class="bj-back-prev">${BJ.renderCardBackSVG(cb.id)}</div>
          <div class="bj-cosm-name">${cb.name}</div>
          ${btn}
        </div>`;
      }).join('');
    }

    if (dom.bjMasteryTotalVal) setText(dom.bjMasteryTotalVal, `+${fmtNum(bj.totalMasteryChipsEarned, 0)} Chips`);
    if (dom.bjMasteryLedger) {
      dom.bjMasteryLedger.innerHTML = ERA_ORDER.map((id) => {
        const asc = rootState.eras[id]?.ascensions || 0;
        const m = Math.max(0, asc - 4);
        const earned = BJ.getMasteryChipsCumulative(m);
        const nextRew = BJ.getMasteryLevelReward(m + 1);
        const meta = ERA_META[id];
        return `<div class="bj-mastery-row">
          <div class="bj-m-info">
            <div class="bj-table-name">${meta.roman}. ${meta.name} · Mastery ${m}</div>
            <div class="bj-table-sub">Claimed: +${fmtNum(earned, 0)} Chips · Next (M${m + 1}): +${fmtNum(nextRew, 0)} Chips</div>
          </div>
          <button class="buy-btn can-buy" data-bj-jump-era="${id}" type="button" style="min-width:74px;">Play →</button>
        </div>`;
      }).join('');
    }

    if (dom.bjStatsGrid) {
      const s = bj.stats;
      dom.bjStatsGrid.innerHTML = [
        ['Hands Played', fmtNum(s.hands, 0)],
        ['Hands Won', fmtNum(s.wins, 0)],
        ['Blackjacks (3:2)', fmtNum(s.blackjacks, 0)],
        ['Best Streak', String(bj.bestStreak)],
        ['Biggest Hand', fmtNum(s.biggestHand, 0)],
        ['Side-Bet Wins', fmtNum(s.sideWins, 0)],
        ['Bank Breaks', String(bj.bankBreaks)],
        ['Net Profit', `${s.netProfit >= 0 ? '+' : ''}${fmtNum(s.netProfit, 0)}`],
      ].map(([lbl, val]) => `<div class="kpi-card"><div class="kpi-label">${lbl}</div><div class="kpi-val">${val}</div></div>`).join('');
    }

    if (dom.bjHallOfFame) {
      dom.bjHallOfFame.innerHTML = bj.bigHands.length
        ? bj.bigHands.map((h) => `<div class="big-hit-row"><span class="big-hit-title">${h.label}</span><strong style="color:#fde047;">+${fmtNum(h.amount, 0)}</strong></div>`).join('')
        : `<div style="font-size:11px;color:#b8a68a;padding:8px 0;">Play hands at the VIP tables to fill your Hall of Fame!</div>`;
    }
    scheduleMobileScrollLock();
  }

  function renderBlackjackAll() {
    renderBlackjackHudAndTable();
    renderBlackjackSidePanels();
  }

  function bjAddChip(val) {
    if (bjRuntime.phase !== 'BETTING') return;
    const bj = rootState.blackjack;
    const { max } = bjLimits();
    const field = bjRuntime.activeSpot === 'pp' ? 'ppBet' : bjRuntime.activeSpot === 't213' ? 't213Bet' : 'mainBet';
    const cur = bjRuntime[field];
    const cap = bjRuntime.activeSpot === 'main' ? max : Math.max(5, Math.floor(max * 0.25));
    const room = Math.max(0, cap - cur);
    const add = Math.min(val, bj.chips, room);
    if (add <= 0) return;
    bj.chips -= add;
    bjRuntime[field] = cur + add;
    sfx.unlock(); sfx.chipClink();
    renderBlackjackHudAndTable();
  }

  function bjClearBet() {
    if (bjRuntime.phase !== 'BETTING') return;
    bjRefundPendingBets();
    sfx.unlock(); sfx.safeDialClick();
    renderBlackjackHudAndTable();
  }

  function bjRebet() {
    if (bjRuntime.phase !== 'BETTING') return;
    const bj = rootState.blackjack;
    bjRefundPendingBets();
    const { min, max } = bjLimits();
    const m = Math.min(max, Math.max(min, bj.lastMainBet || min));
    const p = Math.min(Math.floor(max * 0.25), bj.lastPpBet || 0);
    const t = Math.min(Math.floor(max * 0.25), bj.last213Bet || 0);
    if (bj.chips < m + p + t) {
      if (bj.chips >= m) { bj.chips -= m; bjRuntime.mainBet = m; }
      else return;
    } else {
      bj.chips -= (m + p + t);
      bjRuntime.mainBet = m; bjRuntime.ppBet = p; bjRuntime.t213Bet = t;
    }
    sfx.unlock(); sfx.chipClink();
    renderBlackjackHudAndTable();
  }

  async function bjDealHand() {
    if (bjRuntime.phase !== 'BETTING') return;
    const bj = rootState.blackjack;
    const { min } = bjLimits();
    if (bjRuntime.mainBet < min) {
      showToast('Minimum Wager Required', `Place at least ${fmtNum(min, 0)} Chips on Main Bet!`);
      return;
    }
    sfx.unlock();
    bjEnsureShoe();
    bj.lastMainBet = bjRuntime.mainBet;
    bj.lastPpBet = bjRuntime.ppBet;
    bj.last213Bet = bjRuntime.t213Bet;
    bjRuntime.phase = 'DEALING';
    bjRuntime.insuranceBet = 0;
    bjRuntime.dealerCards = [];
    bjRuntime.dealerHoleHidden = true;
    bjRuntime.hands = [{ cards: [], bet: bjRuntime.mainBet, doubled: false, surrendered: false, fromSplit: false, outcome: '', label: '', payout: 0, net: 0 }];
    bjRuntime.activeHandIdx = 0;
    bjRuntime.bannerMsg = 'Dealing...';
    bjRuntime.bannerCls = '';
    bjRuntime.sideBetMsg = '';
    renderBlackjackHudAndTable();

    const p = bjRuntime.hands[0];
    p.cards.push(BJ.drawCard(bjRuntime.shoe)); sfx.cardSlide(); renderBlackjackHudAndTable(99, -1, 0, 0); await sleep(150);
    bjRuntime.dealerCards.push(BJ.drawCard(bjRuntime.shoe)); sfx.cardSlide(); renderBlackjackHudAndTable(0, -1, -1, 99); await sleep(150);
    p.cards.push(BJ.drawCard(bjRuntime.shoe)); sfx.cardSlide(); renderBlackjackHudAndTable(99, -1, 0, 1); await sleep(150);
    bjRuntime.dealerCards.push(BJ.drawCard(bjRuntime.shoe)); sfx.cardSlide(); renderBlackjackHudAndTable(1, -1, -1, 99); await sleep(180);

    // Evaluate Side Bets immediately on initial deal!
    const sbParts = [];
    if (bjRuntime.ppBet > 0) {
      const pp = BJ.evaluatePerfectPairs(p.cards[0], p.cards[1]);
      if (pp.mult > 0) {
        const win = bjRuntime.ppBet * (pp.mult + 1);
        bj.chips += win; bj.stats.sideWins++; bj.stats.netProfit += (win - bjRuntime.ppBet);
        sbParts.push(`PP: ${pp.name} +${fmtNum(win, 0)} (${pp.mult}:1)!`);
      } else {
        bj.stats.netProfit -= bjRuntime.ppBet;
      }
    }
    if (bjRuntime.t213Bet > 0) {
      const t2 = BJ.evaluate21Plus3(p.cards[0], p.cards[1], bjRuntime.dealerCards[0]);
      if (t2.mult > 0) {
        const win = bjRuntime.t213Bet * (t2.mult + 1);
        bj.chips += win; bj.stats.sideWins++; bj.stats.netProfit += (win - bjRuntime.t213Bet);
        sbParts.push(`21+3: ${t2.name} +${fmtNum(win, 0)} (${t2.mult}:1)!`);
      } else {
        bj.stats.netProfit -= bjRuntime.t213Bet;
      }
    }
    if (sbParts.length) {
      bjRuntime.sideBetMsg = sbParts.join(' · ');
      sfx.win(1, 3);
      showToast('SIDE BET WIN!', bjRuntime.sideBetMsg);
    }

    const pEv = BJ.evaluateHand(p.cards);
    const dUp = bjRuntime.dealerCards[0];
    if (dUp.r === 'A' && bj.chips >= Math.floor(p.bet * 0.5)) {
      bjRuntime.phase = 'INSURANCE';
      bjRuntime.bannerMsg = 'Insurance?';
      renderBlackjackHudAndTable();
      return;
    }
    if (pEv.isNaturalBj || BJ.evaluateHand(bjRuntime.dealerCards).isNaturalBj) {
      await bjFinishRound();
      return;
    }
    bjRuntime.phase = 'PLAYING';
    bjRuntime.bannerMsg = 'Your Turn — Hit, Stand, Double, Split or Surrender';
    renderBlackjackHudAndTable();
  }

  async function bjResolveInsurance(take) {
    if (bjRuntime.phase !== 'INSURANCE') return;
    const bj = rootState.blackjack;
    const p = bjRuntime.hands[0];
    if (take) {
      const ins = Math.floor(p.bet * 0.5);
      if (bj.chips >= ins) {
        bj.chips -= ins;
        bjRuntime.insuranceBet = ins;
        sfx.chipClink();
      }
    }
    const dBj = BJ.evaluateHand(bjRuntime.dealerCards).isNaturalBj;
    const pBj = BJ.evaluateHand(p.cards).isNaturalBj;
    if (dBj || pBj) {
      await bjFinishRound();
      return;
    }
    bjRuntime.phase = 'PLAYING';
    bjRuntime.bannerMsg = take ? 'No Dealer Blackjack — Your Turn' : 'Your Turn — Choose Action';
    renderBlackjackHudAndTable();
  }

  async function bjAdvanceOrFinish() {
    while (bjRuntime.activeHandIdx < bjRuntime.hands.length) {
      const h = bjRuntime.hands[bjRuntime.activeHandIdx];
      const ev = BJ.evaluateHand(h.cards);
      if (!h.surrendered && !ev.isBust && ev.total < 21 && !(h.fromSplit && h.cards[0].r === 'A' && h.cards.length >= 2)) {
        bjRuntime.phase = 'PLAYING';
        bjRuntime.bannerMsg = bjRuntime.hands.length > 1 ? `Hand ${bjRuntime.activeHandIdx + 1} of ${bjRuntime.hands.length}` : 'Your Turn';
        renderBlackjackHudAndTable();
        return;
      }
      bjRuntime.activeHandIdx++;
    }
    await bjFinishRound();
  }

  async function bjHit() {
    if (bjRuntime.phase !== 'PLAYING') return;
    const h = bjRuntime.hands[bjRuntime.activeHandIdx];
    if (!h) return;
    bjEnsureShoe();
    h.cards.push(BJ.drawCard(bjRuntime.shoe));
    sfx.unlock(); sfx.cardSlide();
    renderBlackjackHudAndTable(99, -1, bjRuntime.activeHandIdx, h.cards.length - 1);
    const ev = BJ.evaluateHand(h.cards);
    if (ev.isBust || ev.total === 21) {
      await sleep(220);
      bjRuntime.activeHandIdx++;
      await bjAdvanceOrFinish();
    }
  }

  async function bjStand() {
    if (bjRuntime.phase !== 'PLAYING') return;
    sfx.unlock(); sfx.safeDialClick();
    bjRuntime.activeHandIdx++;
    await bjAdvanceOrFinish();
  }

  async function bjDouble() {
    if (bjRuntime.phase !== 'PLAYING') return;
    const bj = rootState.blackjack;
    const h = bjRuntime.hands[bjRuntime.activeHandIdx];
    if (!h || h.cards.length !== 2 || h.fromSplit || bj.chips < h.bet) return;
    bj.chips -= h.bet;
    h.bet *= 2;
    h.doubled = true;
    bjEnsureShoe();
    h.cards.push(BJ.drawCard(bjRuntime.shoe));
    sfx.unlock(); sfx.chipClink(); sfx.cardSlide();
    renderBlackjackHudAndTable(99, -1, bjRuntime.activeHandIdx, h.cards.length - 1);
    await sleep(320);
    bjRuntime.activeHandIdx++;
    await bjAdvanceOrFinish();
  }

  async function bjSplit() {
    if (bjRuntime.phase !== 'PLAYING') return;
    const bj = rootState.blackjack;
    const h = bjRuntime.hands[bjRuntime.activeHandIdx];
    if (!h || !BJ.canSplitHand(h.cards, bjRuntime.hands.length) || bj.chips < h.bet) return;
    bj.chips -= h.bet;
    const c2 = h.cards.pop();
    h.fromSplit = true;
    const h2 = { cards: [c2], bet: h.bet, doubled: false, surrendered: false, fromSplit: true, outcome: '', label: '', payout: 0, net: 0 };
    bjEnsureShoe(); h.cards.push(BJ.drawCard(bjRuntime.shoe));
    bjEnsureShoe(); h2.cards.push(BJ.drawCard(bjRuntime.shoe));
    bjRuntime.hands.push(h2);
    sfx.unlock(); sfx.chipClink(); sfx.cardSlide();
    renderBlackjackHudAndTable(99, -1, bjRuntime.activeHandIdx, 1);
    await sleep(220);
    await bjAdvanceOrFinish();
  }

  async function bjSurrender() {
    if (bjRuntime.phase !== 'PLAYING') return;
    const h = bjRuntime.hands[bjRuntime.activeHandIdx];
    if (!h || h.cards.length !== 2 || h.fromSplit || bjRuntime.hands.length !== 1) return;
    h.surrendered = true;
    sfx.unlock(); sfx.tableLose();
    bjRuntime.activeHandIdx++;
    await bjAdvanceOrFinish();
  }

  async function bjFinishRound() {
    const bj = rootState.blackjack;
    bjRuntime.phase = 'DEALER';
    bjRuntime.dealerHoleHidden = false;
    sfx.cardFlip();
    renderBlackjackHudAndTable(99, 1, -1, 99);
    await sleep(340);

    const anyLive = bjRuntime.hands.some((h) => !h.surrendered && !BJ.evaluateHand(h.cards).isBust);
    const anyNonNatural = bjRuntime.hands.some((h) => !h.surrendered && !BJ.evaluateHand(h.cards).isBust && !(BJ.evaluateHand(h.cards).isNaturalBj && !h.fromSplit));
    if (anyLive && anyNonNatural && !BJ.evaluateHand(bjRuntime.dealerCards).isNaturalBj) {
      while (BJ.evaluateHand(bjRuntime.dealerCards).total < 17) {
        bjEnsureShoe();
        bjRuntime.dealerCards.push(BJ.drawCard(bjRuntime.shoe));
        sfx.cardSlide();
        renderBlackjackHudAndTable(bjRuntime.dealerCards.length - 1, -1, -1, 99);
        await sleep(340);
      }
    }

    const res = BJ.resolveRoundPayouts(bjRuntime.hands, bjRuntime.dealerCards, bj.streak, bjRuntime.insuranceBet);
    bj.chips += res.totalReturned;
    bj.streak = res.nextStreak;
    if (bj.streak > bj.bestStreak) bj.bestStreak = bj.streak;
    bj.stats.hands += bjRuntime.hands.length;
    bj.stats.wins += res.winHands;
    bj.stats.losses += res.lossHands;
    bj.stats.pushes += res.pushHands;
    bj.stats.blackjacks += res.naturalBjCount;
    bj.stats.netProfit += res.net;

    res.results.forEach((r, i) => {
      if (bjRuntime.hands[i]) {
        bjRuntime.hands[i].outcome = r.outcome;
        bjRuntime.hands[i].label = r.label;
        bjRuntime.hands[i].payout = r.payout;
        bjRuntime.hands[i].net = r.net;
      }
    });

    if (res.net > bj.stats.biggestHand) bj.stats.biggestHand = res.net;
    if (res.net > 0) {
      const label = res.naturalBjCount > 0 ? 'Natural Blackjack 3:2!' : (bjRuntime.hands.length > 1 ? 'Split Hand Win' : 'Winning Hand');
      bj.bigHands.unshift({ label: `${label} (${res.streakMultUsed.toFixed(2)}×)`, amount: res.net });
      bj.bigHands = bj.bigHands.slice(0, 20);
      bjRuntime.bannerMsg = res.naturalBjCount > 0 ? `BLACKJACK! +${fmtNum(res.net, 0)} Chips` : `YOU WIN! +${fmtNum(res.net, 0)} Chips`;
      bjRuntime.bannerCls = res.naturalBjCount > 0 ? 'bj' : 'win';
      if (res.naturalBjCount > 0) sfx.blackjackFanfare(); else sfx.win(1, Math.min(4, bj.streak));
    } else if (res.net === 0) {
      bjRuntime.bannerMsg = 'PUSH — Wager Returned';
      bjRuntime.bannerCls = '';
    } else {
      bjRuntime.bannerMsg = res.dealerEval.isNaturalBj ? `DEALER BLACKJACK (${fmtNum(res.net, 0)})` : `DEALER WINS (${fmtNum(res.net, 0)})`;
      bjRuntime.bannerCls = 'lose';
      sfx.tableLose();
    }

    bjRuntime.mainBet = 0;
    bjRuntime.ppBet = 0;
    bjRuntime.t213Bet = 0;
    bjRuntime.insuranceBet = 0;
    bjRuntime.phase = 'RESULT';
    saveState();
    renderBlackjackAll();
  }

  function bjRebetAndDeal() {
    if (bjRuntime.phase !== 'RESULT') return;
    bjRuntime.phase = 'BETTING';
    bjRuntime.hands = [];
    bjRuntime.dealerCards = [];
    bjRebet();
    if (bjRuntime.mainBet >= bjLimits().min) bjDealHand();
  }

  function bjBreakBank() {
    const bj = rootState.blackjack;
    const target = BJ.getBankBreakTarget(bj.bankBreaks);
    if (bj.chips < target) return;
    bj.bankBreaks++;
    bj.chips = BJ.WELCOME_COMP_CHIPS * Math.pow(5, bj.bankBreaks);
    bj.streak = 0;
    sfx.ascend(); spawnCoinShower(60); triggerCabinetShake();
    showToast(`BANK BROKEN ×${bj.bankBreaks}!`, `All VIP Table limits expanded! New stake: ${fmtNum(bj.chips, 0)} Chips!`);
    bjRuntime.phase = 'BETTING';
    bjRuntime.hands = [];
    bjRuntime.dealerCards = [];
    saveState();
    renderBlackjackAll();
  }

  // Blackjack Event Bindings
  if (dom.bjWorkspace) {
    dom.bjWorkspace.addEventListener('click', (ev) => {
      const bj = rootState.blackjack;
      const spotBtn = ev.target.closest('[data-bj-spot]');
      if (spotBtn) { bjRuntime.activeSpot = spotBtn.dataset.bjSpot; renderBlackjackHudAndTable(); return; }
      const chipBtn = ev.target.closest('[data-bj-chip]');
      if (chipBtn && !chipBtn.disabled) { bjAddChip(Number(chipBtn.dataset.bjChip)); return; }
      const tabBtn = ev.target.closest('[data-bj-pane]');
      if (tabBtn) {
        bjRuntime.activePane = tabBtn.dataset.bjPane;
        dom.bjWorkspace.querySelectorAll('.bj-tab-btn').forEach((b) => b.classList.toggle('active', b === tabBtn));
        dom.bjWorkspace.querySelectorAll('.bj-pane').forEach((p) => p.classList.toggle('active', p.id === bjRuntime.activePane));
        renderBlackjackSidePanels();
        return;
      }
      const unlTbl = ev.target.closest('[data-bj-unlock-table]');
      if (unlTbl && !unlTbl.disabled) {
        const t = BJ.getTableById(unlTbl.dataset.bjUnlockTable);
        if (bj.chips >= t.unlockCost) {
          bj.chips -= t.unlockCost;
          bj.unlockedTables[t.id] = true;
          bj.activeTable = t.id;
          bjRefundPendingBets();
          sfx.ascend();
          showToast(`${t.name} Unlocked!`, `Now seated at ${t.name}!`);
          saveState(); renderBlackjackAll();
        }
        return;
      }
      const sitTbl = ev.target.closest('[data-bj-table]');
      if (sitTbl) {
        bj.activeTable = sitTbl.dataset.bjTable;
        bjRefundPendingBets();
        sfx.chipClink();
        saveState(); renderBlackjackAll();
        return;
      }
      const buyFelt = ev.target.closest('[data-bj-buy-felt]');
      if (buyFelt && !buyFelt.disabled) {
        const f = BJ.FELT_THEMES.find((x) => x.id === buyFelt.dataset.bjBuyFelt);
        if (f && bj.chips >= f.cost) {
          bj.chips -= f.cost; bj.unlockedFelts[f.id] = true; bj.activeFelt = f.id;
          sfx.upgrade(); saveState(); renderBlackjackAll();
        }
        return;
      }
      const useFelt = ev.target.closest('[data-bj-felt]');
      if (useFelt) { bj.activeFelt = useFelt.dataset.bjFelt; sfx.safeDialClick(); saveState(); renderBlackjackAll(); return; }
      const buyBack = ev.target.closest('[data-bj-buy-back]');
      if (buyBack && !buyBack.disabled) {
        const cb = BJ.CARD_BACKS.find((x) => x.id === buyBack.dataset.bjBuyBack);
        if (cb && bj.chips >= cb.cost) {
          bj.chips -= cb.cost; bj.unlockedCardBacks[cb.id] = true; bj.activeCardBack = cb.id;
          sfx.upgrade(); saveState(); renderBlackjackAll();
        }
        return;
      }
      const useBack = ev.target.closest('[data-bj-back]');
      if (useBack) { bj.activeCardBack = useBack.dataset.bjBack; sfx.safeDialClick(); saveState(); renderBlackjackAll(); return; }
      const jump = ev.target.closest('[data-bj-jump-era]');
      if (jump) { switchEra(jump.dataset.bjJumpEra); return; }
    });
  }
  if (dom.bjClearBetBtn) dom.bjClearBetBtn.addEventListener('click', bjClearBet);
  if (dom.bjRebetBtn) dom.bjRebetBtn.addEventListener('click', bjRebet);
  if (dom.bjDoubleBetBtn) dom.bjDoubleBetBtn.addEventListener('click', () => {
    if (bjRuntime.phase !== 'BETTING' || bjRuntime.mainBet <= 0) return;
    const { max } = bjLimits();
    const extra = Math.min(bjRuntime.mainBet, max - bjRuntime.mainBet, rootState.blackjack.chips);
    if (extra > 0) { rootState.blackjack.chips -= extra; bjRuntime.mainBet += extra; sfx.chipClink(); renderBlackjackHudAndTable(); }
  });
  if (dom.bjMaxBetBtn) dom.bjMaxBetBtn.addEventListener('click', () => {
    if (bjRuntime.phase !== 'BETTING') return;
    bjRefundPendingBets();
    const { min, max } = bjLimits();
    const amt = Math.min(max, rootState.blackjack.chips);
    if (amt >= min) { rootState.blackjack.chips -= amt; bjRuntime.mainBet = amt; sfx.chipClink(); renderBlackjackHudAndTable(); }
  });
  if (dom.bjDealBtn) dom.bjDealBtn.addEventListener('click', () => bjDealHand());
  if (dom.bjRebuyBtn) dom.bjRebuyBtn.addEventListener('click', () => {
    rootState.blackjack.chips += BJ.EMERGENCY_REBUY_CHIPS;
    sfx.chipClink();
    showToast('Lounge Comp!', `+${BJ.EMERGENCY_REBUY_CHIPS} Blackjack Chips added!`);
    saveState(); renderBlackjackAll();
  });
  if (dom.bjInsYesBtn) dom.bjInsYesBtn.addEventListener('click', () => bjResolveInsurance(true));
  if (dom.bjInsNoBtn) dom.bjInsNoBtn.addEventListener('click', () => bjResolveInsurance(false));
  if (dom.bjHitBtn) dom.bjHitBtn.addEventListener('click', () => bjHit());
  if (dom.bjStandBtn) dom.bjStandBtn.addEventListener('click', () => bjStand());
  if (dom.bjDoubleBtn) dom.bjDoubleBtn.addEventListener('click', () => bjDouble());
  if (dom.bjSplitBtn) dom.bjSplitBtn.addEventListener('click', () => bjSplit());
  if (dom.bjSurrenderBtn) dom.bjSurrenderBtn.addEventListener('click', () => bjSurrender());
  if (dom.bjRebetDealBtn) dom.bjRebetDealBtn.addEventListener('click', () => bjRebetAndDeal());
  if (dom.bjNewBetBtn) dom.bjNewBetBtn.addEventListener('click', () => {
    bjRuntime.phase = 'BETTING'; bjRuntime.hands = []; bjRuntime.dealerCards = [];
    bjRuntime.bannerMsg = 'Place your wager and press DEAL'; bjRuntime.bannerCls = ''; bjRuntime.sideBetMsg = '';
    renderBlackjackHudAndTable();
  });
  if (dom.bjBankBreakBtn) dom.bjBankBreakBtn.addEventListener('click', bjBreakBank);
  if (dom.bjMobileNav) {
    dom.bjMobileNav.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-bj-mob]');
      if (!btn) return;
      const view = btn.dataset.bjMob;
      bjRuntime.activeMobView = view;
      dom.app.setAttribute('data-bj-mob', view);
      dom.bjMobileNav.querySelectorAll('.bj-mob-btn').forEach((b) => b.classList.toggle('active', b === btn));
      if (view !== 'table') {
        bjRuntime.activePane = view;
        dom.bjWorkspace.querySelectorAll('.bj-tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.bjPane === view));
        dom.bjWorkspace.querySelectorAll('.bj-pane').forEach((p) => p.classList.toggle('active', p.id === view));
        renderBlackjackSidePanels();
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
      scheduleMobileScrollLock();
    });
  }

  // Boot Sequence
  applyFxModeUI();
  applyMobileControlsUI();
  applyMobileSwipesUI();
  updateSpeedDialsUI();
  if (typeof ResizeObserver !== 'undefined') {
    const mobScrollRo = new ResizeObserver(() => scheduleMobileScrollLock());
    if (dom.leftPane) mobScrollRo.observe(dom.leftPane);
    if (dom.rightPane) mobScrollRo.observe(dom.rightPane);
    if (dom.bjWorkspace) {
      const bjL = dom.bjWorkspace.querySelector('.bj-left-pane');
      const bjR = dom.bjWorkspace.querySelector('.bj-right-pane');
      if (bjL) mobScrollRo.observe(bjL);
      if (bjR) mobScrollRo.observe(bjR);
    }
    if (dom.mobileBottomBar) mobScrollRo.observe(dom.mobileBottomBar);
  }
  window.addEventListener('resize', scheduleMobileScrollLock, { passive: true });
  window.addEventListener('orientationchange', scheduleMobileScrollLock, { passive: true });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', scheduleMobileScrollLock, { passive: true });
  scheduleMobileScrollLock();
  rebuildLiveStripsAndMath({ immediate: true });
  applyEraLayoutAndTheme();
  centerActiveEraTab(false);
  applyProgressiveRevealUI();
  runtime.wasPrestigeReady = isPrestigeReady();
  runtime.sessionPoints = [state.runCredits];
  if (activeVolatility() !== 'medium') {
    runtime.currentGrid = buildGrid(LIVE_BASE_STRIPS, sampleStops(LIVE_BASE_STRIPS));
  }
  const bootOrbs = {};
  if (hasP1()) {
    const cfg = eraCfg();
    const { cols, rows } = eraMeta();
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) if (runtime.currentGrid[c][r] === cfg.orbSym) bootOrbs[`${c},${r}`] = drawActiveOrbPrize();
  }
  renderStaticGrid(runtime.currentGrid, bootOrbs, eraHelpers().wildMult, getEffectiveStake());
  renderUpgrades(true);
  renderCraftTab();
  renderPrestigeTab();
  renderPantheonTab();
  renderLiveMathTab();
  renderTrophies();
  renderStats();
  updateVesselsUI();
  updateSpinDeckUI();
  updateHud();
  updateTabNotificationDots();
  resetBaseModeHeader();
  checkOfflineProgress();
  startRollingCreditsLoop();
  syncBlackjackMasteryChips(false);
  if (rootState.inBlackjack && rootState.blackjack?.unlocked) {
    enterBlackjack({ silent: true });
  } else {
    updateEraSwitcherUI();
  }

  setInterval(gameTick, 400);
})();
