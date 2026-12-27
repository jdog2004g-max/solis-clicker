import { registerUiHooks } from './core/hooks.js';
import { SolisBlackjack } from './casino/blackjack-engine.js';
import { bindBlackjackEvents, bjRefundPendingBets, bjResetRuntime, enterBlackjack, exitBlackjack, isBlackjackBusy, renderBlackjackSidePanels, syncBlackjackMasteryChips } from './casino/blackjack-ui.js';
import { SolisVideoPoker } from './casino/videopoker-engine.js';
import { bindVideoPokerEvents, enterVideoPoker, isVideoPokerBusy, refreshVideoPokerTick, renderVideoPokerAll, vpResetRuntime } from './casino/videopoker-ui.js';
import { SolisRoulette } from './casino/roulette-engine.js';
import { bindRouletteEvents, clearAutoRebetTimer, enterRoulette, isRouletteBusy, refreshRouletteTick, renderRouletteAll, rlResetRuntime } from './casino/roulette-ui.js';
import { SolisResort } from './casino/resort-engine.js';
import { bindResortHubEvents, recordResortActivity, refreshResortHubTick, renderResortHub, resortResetRuntime } from './casino/resort-ui.js';
import { dom, runtime } from './core/dom.js';
import { LIVE_BASE_STRIPS, activeVolatility, eraCfg, eraHelpers, eraMeta, getEffectiveStake, hasP1, isPrestigeReady, rebuildLiveStripsAndMath, setOnAsyncMathReady } from './core/economy.js';
import { initPWA } from './core/pwa.js';
import { rootState, saveState, state } from './core/state.js';
import { playCelebration, stopCelebration, getCelebrationConfig } from './engine/celebrations.js';
import { applyFxModeUI, startRollingCreditsLoop } from './engine/fx-bounties.js';
import { applyMobileControlsUI, applyMobileSwipesUI, clearMobileBonusBanner, resetBaseModeHeader, scheduleMobileScrollLock } from './engine/overlays.js';
import { buildGrid, clearFxOverlay, clearSuspenseVisuals, drawActiveOrbPrize, hideCascadeMultPill, renderStaticGrid, sampleStops } from './engine/reels.js';
import { gameTick } from './engine/spin.js';
import { SolisEras } from './eras/index.js';
import { SolisMath } from './math/index.js';
import { bindAllEvents } from './ui/events.js';
import { activatePatronBlessing, applyEraLayoutAndTheme, applyHapticsUI, applyProgressiveRevealUI, applyVolatilityNow, applyWidescreenLayoutUI, centerActiveEraTab, checkOfflineProgress, patchUpgradeCardsInPlace, refreshShopAffordability, renderCraftTab, renderDesktopTelemetryRail, renderLiveMathTab, renderPantheonTab, renderPrestigeTab, renderSaveSlots, renderSessionChartAndHistory, renderStats, renderTrophies, renderUpgrades, updateEraSwitcherUI, updateHud, updatePatronBarUI, updateSpeedDialsUI, updateSpinDeckUI, updateTabNotificationDots, updateVesselsUI } from './ui/panels.js';

// Register cross-layer callbacks before event binding or boot
registerUiHooks({
  clearSuspenseVisuals,
  clearFxOverlay,
  hideCascadeMultPill,
  clearMobileBonusBanner,
  activatePatronBlessing,
  updateHud,
  updateVesselsUI,
  updateSpinDeckUI,
  updateTabNotificationDots,
  updateEraSwitcherUI,
  updatePatronBarUI,
  refreshShopAffordability,
  patchUpgradeCardsInPlace,
  applyProgressiveRevealUI,
  applyVolatilityNow,
  renderDesktopTelemetryRail,
  renderUpgrades,
  renderCraftTab,
  renderPrestigeTab,
  renderPantheonTab,
  renderLiveMathTab,
  renderStats,
  renderTrophies,
  renderSessionChartAndHistory,
  enterBlackjack,
  exitBlackjack,
  isBlackjackBusy,
  refundBlackjackPendingBets: bjRefundPendingBets,
  syncBlackjackMasteryChips,
  enterVideoPoker,
  renderVideoPokerAll,
  isVideoPokerBusy,
  refreshVideoPokerTick,
  enterRoulette,
  renderRouletteAll,
  isRouletteBusy,
  refreshRouletteTick,
  renderResortHub,
  refreshResortHubTick,
  recordResortActivity,
  resetCasinoRuntimes: () => {
    bjResetRuntime();
    vpResetRuntime();
    rlResetRuntime();
    resortResetRuntime();
  },
  stopRouletteAutoTimer: clearAutoRebetTimer,
  refreshCasinoSidePanels: renderBlackjackSidePanels,
});

// Expose pure engines for debugging & console inspection
window.SolisMath = SolisMath;
window.SolisEras = SolisEras;
window.SolisBlackjack = SolisBlackjack;
window.SolisVideoPoker = SolisVideoPoker;
window.SolisRoulette = SolisRoulette;
window.SolisResort = SolisResort;
window.SolisFX = { playCelebration, stopCelebration, getCelebrationConfig };

// Break economy -> UI circular call for async era Monte Carlo math completion
setOnAsyncMathReady(() => {
  updateHud();
  if (runtime.activeTab === 'paneMath') renderLiveMathTab();
});

// Wire UI & Casino event listeners before boot sequence
bindAllEvents();
bindBlackjackEvents();
bindVideoPokerEvents();
bindRouletteEvents();
bindResortHubEvents();

// Boot Sequence
applyFxModeUI();
applyHapticsUI();
applyWidescreenLayoutUI();
applyMobileControlsUI();
applyMobileSwipesUI();
updateSpeedDialsUI();
renderDesktopTelemetryRail();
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
renderSaveSlots();
renderResortHub();
updateVesselsUI();
updateSpinDeckUI();
updateHud();
updateTabNotificationDots();
resetBaseModeHeader();
checkOfflineProgress();
startRollingCreditsLoop();
syncBlackjackMasteryChips(false);
if (rootState.inBlackjack && rootState.blackjack?.unlocked) {
  if (rootState.casinoGame === 'videopoker') enterVideoPoker({ silent: true });
  else if (rootState.casinoGame === 'roulette') enterRoulette({ silent: true });
  else enterBlackjack({ silent: true });
} else {
  updateEraSwitcherUI();
}

setInterval(gameTick, 400);

// Register offline-first Service Worker & update banner
initPWA({ onBeforeReload: saveState });
