import { rootState, state } from './state.js';

/* =========================================================================
   4. DOM REFERENCES & LIVE RUNTIME STATE
   ========================================================================= */
const $ = (id) => (typeof document !== 'undefined' ? document.getElementById(id) : null);
const $q = (sel) => (typeof document !== 'undefined' ? document.querySelector(sel) : null);

const dom = {
  app: $('app'), sanctumHeaderSub: $('sanctumHeaderSub'),
  eraBtns: { egypt: $('eraBtnEgypt'), greece: $('eraBtnGreece'), rome: $('eraBtnRome'), norse: $('eraBtnNorse'), camelot: $('eraBtnCamelot'), industrial: $('eraBtnIndustrial'), wwii: $('eraBtnWwii'), apollo: $('eraBtnApollo'), modern: $('eraBtnModern') },
  eraSubs: { egypt: $('eraSubEgypt'), greece: $('eraSubGreece'), rome: $('eraSubRome'), norse: $('eraSubNorse'), camelot: $('eraSubCamelot'), industrial: $('eraSubIndustrial'), wwii: $('eraSubWwii'), apollo: $('eraSubApollo'), modern: $('eraSubModern') },
  eraBtnBlackjack: $('eraBtnBlackjack'), eraSubBlackjack: $('eraSubBlackjack'),
  eraBtnVideoPoker: $('eraBtnVideoPoker'), eraSubVideoPoker: $('eraSubVideoPoker'),
  eraBtnRoulette: $('eraBtnRoulette'), eraSubRoulette: $('eraSubRoulette'),
  bjWorkspace: $('blackjackWorkspace'), bjCabinet: $('bjCabinet'),
  casinoFloorTabs: $('casinoFloorTabs'), btnCasinoFloorBj: $('btnCasinoFloorBj'), btnCasinoFloorVp: $('btnCasinoFloorVp'), btnCasinoFloorRl: $('btnCasinoFloorRl'),
  casinoMegabucksBar: $('casinoMegabucksBar'), casinoMegabucksVal: $('casinoMegabucksVal'), casinoTicketsBadge: $('casinoTicketsBadge'),
  slotMegabucksChip: $('slotMegabucksChip'),
  bjLeftStage: $('bjLeftStage'), vpLeftStage: $('vpLeftStage'), rlLeftStage: $('rlLeftStage'),
  rlCabinet: $('rlCabinet'), rlChipsVal: $('rlChipsVal'), rlChipsSub: $('rlChipsSub'),
  rlRuleVal: $('rlRuleVal'), rlRuleSub: $('rlRuleSub'), rlWheelMetaVal: $('rlWheelMetaVal'), rlWheelMetaSub: $('rlWheelMetaSub'),
  rlBetTotalVal: $('rlBetTotalVal'), rlBankSub: $('rlBankSub'),
  rlHeaderTag: $('rlHeaderTag'), rlLightningBadge: $('rlLightningBadge'),
  rlWheelSvg: $('rlWheelSvg'), rlBannerMsg: $('rlBannerMsg'), rlLightningBar: $('rlLightningBar'), rlResultsStrip: $('rlResultsStrip'),
  rlFeltGrid: $('rlFeltGrid'), rlChipRack: $('rlChipRack'),
  rlClearBtn: $('rlClearBtn'), rlRebetBtn: $('rlRebetBtn'), rlDoubleBtn: $('rlDoubleBtn'), rlAutoRebetBtn: $('rlAutoRebetBtn'), rlSpinBtn: $('rlSpinBtn'),
  rlRebuyBar: $('rlRebuyBar'), rlRebuyBtn: $('rlRebuyBtn'),
  rlTablesTabBtn: $('rlTablesTabBtn'), rlPaneTables: $('rlPaneTables'),
  rlBankCount: $('rlBankCount'), rlBankDesc: $('rlBankDesc'), rlBankFill: $('rlBankFill'), rlBankProgTxt: $('rlBankProgTxt'), rlBankBreakBtn: $('rlBankBreakBtn'),
  rlRulesList: $('rlRulesList'), rlWheelsList: $('rlWheelsList'), rlLightningList: $('rlLightningList'),
  rlStatsGrid: $('rlStatsGrid'), rlHallOfFame: $('rlHallOfFame'),
  casinoMissionsTabBtn: $('casinoMissionsTabBtn'), dotCasinoMissions: $('dotCasinoMissions'), mobDotCasinoMissions: $('mobDotCasinoMissions'),
  resortMegaVal: $('resortMegaVal'), resortTicketsVal: $('resortTicketsVal'), resortSlotBoostVal: $('resortSlotBoostVal'),
  resortWheelSvg: $('resortWheelSvg'), resortWheelResult: $('resortWheelResult'), btnSpinPrizeWheel: $('btnSpinPrizeWheel'),
  resortMissionsList: $('resortMissionsList'), resortWinnersList: $('resortWinnersList'),
  bonusBuyRow: $('bonusBuyRow'), btnBonusBuyHold: $('btnBonusBuyHold'), btnBonusBuyFs: $('btnBonusBuyFs'), btnBonusBuySuper: $('btnBonusBuySuper'),
  btnAutoPatron: $('btnAutoPatron'), craftPresetsBar: $('craftPresetsBar'), saveSlotsList: $('saveSlotsList'),
  vpCabinet: $('vpCabinet'),
  vpChipsVal: $('vpChipsVal'), vpChipsSub: $('vpChipsSub'),
  vpMachineNameVal: $('vpMachineNameVal'), vpMachineModeLbl: $('vpMachineModeLbl'),
  vpDenomVal: $('vpDenomVal'), vpBetTotalLbl: $('vpBetTotalLbl'),
  vpMultStatusVal: $('vpMultStatusVal'), vpCrownVal: $('vpCrownVal'),
  vpHeaderTag: $('vpHeaderTag'), vpModeBadge: $('vpModeBadge'),
  vpPaytableToggle: $('vpPaytableToggle'), vpFxBanner: $('vpFxBanner'),
  vpPaytable: $('vpPaytable'), vpMultiGrid: $('vpMultiGrid'),
  vpBannerMsg: $('vpBannerMsg'), vpHintMsg: $('vpHintMsg'),
  vpCardsRow: $('vpCardsRow'),
  vpDoublePanel: $('vpDoublePanel'), vpDoubleDealerSlot: $('vpDoubleDealerSlot'),
  vpDoublePickRow: $('vpDoublePickRow'), vpDoubleInfo: $('vpDoubleInfo'), vpDoubleCollectBtn: $('vpDoubleCollectBtn'),
  vpDenomRack: $('vpDenomRack'), vpAutoHoldBtn: $('vpAutoHoldBtn'), vpDoubleBtn: $('vpDoubleBtn'), vpDealDrawBtn: $('vpDealDrawBtn'),
  vpRebuyBar: $('vpRebuyBar'), vpRebuyBtn: $('vpRebuyBtn'),
  bjTablesTabBtn: $('bjTablesTabBtn'), vpMachinesTabBtn: $('vpMachinesTabBtn'),
  vpPaneMachines: $('vpPaneMachines'),
  vpBankCount: $('vpBankCount'), vpBankDesc: $('vpBankDesc'), vpBankFill: $('vpBankFill'), vpBankProgTxt: $('vpBankProgTxt'), vpBankBreakBtn: $('vpBankBreakBtn'),
  vpVariantsList: $('vpVariantsList'), vpPlayCountsList: $('vpPlayCountsList'), vpModesList: $('vpModesList'),
  vpStatsGrid: $('vpStatsGrid'), vpHallOfFame: $('vpHallOfFame'),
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
  bjFeltRules: $('bjFeltRules'), bjEmpireSynergyCard: $('bjEmpireSynergyCard'), bjCrownTokensBadge: $('bjCrownTokensBadge'),
  bjEmpireSynergyStats: $('bjEmpireSynergyStats'), bjPerksList: $('bjPerksList'), bjResortList: $('bjResortList'),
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
  chipVipEmpire: $('chipVipEmpire'), chipChallenge: $('chipChallenge'),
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
  btnAscend: $('btnAscend'), masteryChallengeBox: $('masteryChallengeBox'), prestigeLadder: $('prestigeLadder'),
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
  btnHaptics: $('btnHaptics'), btnWidescreenMode: $('btnWidescreenMode'),
  eraNavShell: $('eraNavShell'), eraSwitcher: $('eraSwitcher'),
  btnEraPrev: $('btnEraPrev'), btnEraNext: $('btnEraNext'), btnEraPicker: $('btnEraPicker'),
  eraPickerTitle: $('eraPickerTitle'), eraPickerSub: $('eraPickerSub'), eraPickerDot: $('eraPickerDot'),
  desktopTelemetryRail: $('desktopTelemetryRail'),
  railEraName: $('railEraName'), railEraMeta: $('railEraMeta'),
  railRtpVal: $('railRtpVal'), railEvVal: $('railEvVal'),
  railPrestigeLabel: $('railPrestigeLabel'), railPrestigePct: $('railPrestigePct'), railPrestigeFill: $('railPrestigeFill'),
  btnRailJumpPrestige: $('btnRailJumpPrestige'),
  railBountyText: $('railBountyText'), railBountyProg: $('railBountyProg'), railBountyFill: $('railBountyFill'),
  btnRailClaimBounty: $('btnRailClaimBounty'),
  railErasFeed: $('railErasFeed'), railRecentHits: $('railRecentHits'),
  mobileBonusBanner: $('mobileBonusBanner'), mobileBonusText: $('mobileBonusText'), mobileBonusCta: $('mobileBonusCta'),
  btnMobileControlsToggle: $('btnMobileControlsToggle'), mctSummary: $('mctSummary'), mctChevron: $('mctChevron'),
  workspaceGrid: $q('.workspace-grid'),
  leftPane: $q('.left-pane'),
  rightPane: $q('.right-pane'),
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
  bjActiveMobView: 'table',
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


function setText(el, str) {
  if (el && el.textContent !== str) el.textContent = str;
}

export {
  $,
  dom,
  makeInitialGridForEra,
  runtime,
  setText,
};
