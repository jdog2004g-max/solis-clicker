/* =========================================================================
   UI & Cross-Layer Callback Registry
   Breaks circular imports between core/engine/bonuses and UI/Blackjack layers.
   Registered once in src/main.js before event binding and boot.
   ========================================================================= */
const noop = () => {};

const uiHooks = {
  // Visual cleanup (implemented in reels.js / overlays.js)
  clearSuspenseVisuals: noop,
  clearFxOverlay: noop,
  hideCascadeMultPill: noop,
  clearMobileBonusBanner: noop,

  // UI panels & HUD (implemented in src/ui/panels.js)
  activatePatronBlessing: noop,
  updateHud: noop,
  updateVesselsUI: noop,
  updateSpinDeckUI: noop,
  updateTabNotificationDots: noop,
  updateEraSwitcherUI: noop,
  updatePatronBarUI: noop,
  refreshShopAffordability: noop,
  patchUpgradeCardsInPlace: noop,
  applyProgressiveRevealUI: noop,
  applyVolatilityNow: noop,
  renderDesktopTelemetryRail: noop,
  renderUpgrades: noop,
  renderCraftTab: noop,
  renderPrestigeTab: noop,
  renderPantheonTab: noop,
  renderLiveMathTab: noop,
  renderStats: noop,
  renderTrophies: noop,
  renderSessionChartAndHistory: noop,

  // Blackjack, Video Poker, Lightning Roulette, Baccarat, Craps & Solis Resort controllers
  enterBlackjack: noop,
  exitBlackjack: () => true,
  isBlackjackBusy: () => false,
  refundBlackjackPendingBets: noop,
  syncBlackjackMasteryChips: () => 0,
  enterVideoPoker: noop,
  renderVideoPokerAll: noop,
  isVideoPokerBusy: () => false,
  refreshVideoPokerTick: noop,
  enterRoulette: noop,
  renderRouletteAll: noop,
  isRouletteBusy: () => false,
  refreshRouletteTick: noop,
  enterBaccarat: noop,
  renderBaccaratAll: noop,
  isBaccaratBusy: () => false,
  refreshBaccaratTick: noop,
  enterCraps: noop,
  renderCrapsAll: noop,
  isCrapsBusy: () => false,
  refreshCrapsTick: noop,
  refundCrapsPendingBets: noop,
  renderSharedCasinoHeader: noop,
  recordCasinoWagerOutcome: noop,
  exportTrophyCardPNG: noop,
  openEraRulesModal: noop,
  renderResortHub: noop,
  refreshResortHubTick: noop,
  recordResortActivity: noop,
  resetCasinoRuntimes: noop,
  stopRouletteAutoTimer: noop,
  refreshCasinoSidePanels: noop,
};

function registerUiHooks(partial) {
  if (!partial || typeof partial !== 'object') return;
  for (const [key, fn] of Object.entries(partial)) {
    if (!Object.prototype.hasOwnProperty.call(uiHooks, key)) {
      throw new Error(`Unknown uiHooks key: ${key}`);
    }
    if (typeof fn !== 'function') {
      throw new TypeError(`uiHooks.${key} must be a function`);
    }
    uiHooks[key] = fn;
  }
}

export {
  registerUiHooks,
  uiHooks,
};
