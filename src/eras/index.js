import {
  GREECE_REG, GREECE_SYM_META, GREECE_PAYTABLE, GREECE_JACKPOTS, GREECE_SANCTUMS, GREECE_LADDER, GREECE_UPGRADES, GREECE_BOUNTIES,
  ROME_REG, ROME_SYM_META, ROME_PAYTABLE, ROME_JACKPOTS, ROME_SANCTUMS, ROME_LADDER, ROME_UPGRADES, ROME_BOUNTIES,
  NORSE_REG, NORSE_SYM_META, NORSE_PAYTABLE, NORSE_JACKPOTS, NORSE_SANCTUMS, NORSE_LADDER, NORSE_UPGRADES, NORSE_BOUNTIES,
  CAMELOT_REG, CAMELOT_SYM_META, CAMELOT_PAYTABLE, CAMELOT_JACKPOTS, CAMELOT_SANCTUMS, CAMELOT_LADDER, CAMELOT_UPGRADES, CAMELOT_BOUNTIES,
  isGreeceScatter, isGreeceWild, isRomeScatter, isRomeWild, isNorseScatter, isNorseWild, isCamelotScatter, isCamelotWild,
  getNorseClusterPay,
} from './data-ancient.js';
import {
  IND_REG, IND_SYM_META, IND_PAYTABLE, IND_JACKPOTS, IND_SANCTUMS, IND_LADDER, IND_UPGRADES, IND_BOUNTIES,
  WWII_REG, WWII_SYM_META, WWII_PAYTABLE, WWII_JACKPOTS, WWII_SANCTUMS, WWII_LADDER, WWII_UPGRADES, WWII_BOUNTIES,
  APOLLO_REG, APOLLO_SYM_META, APOLLO_PAYTABLE, APOLLO_JACKPOTS, APOLLO_SANCTUMS, APOLLO_LADDER, APOLLO_UPGRADES, APOLLO_BOUNTIES,
  MODERN_REG, MODERN_SYM_META, MODERN_PAYTABLE, MODERN_JACKPOTS, MODERN_SANCTUMS, MODERN_LADDER, MODERN_UPGRADES, MODERN_BOUNTIES, MODERN_LINES,
  isIndustrialScatter, isIndustrialWild, isWwiiScatter, isWwiiWild, isApolloScatter, isApolloWild, isModernScatter, isModernWild,
} from './data-modern.js';
import {
  getEraConfig, getEraPrestigeThreshold, getEraPrestigeMilestone, getEraHelpers, buildEraStrips, drawEraOrbPrize, getHoldOrbScale,
} from './thresholds.js';
import {
  ERA_HOLD_SPECIALS, drawEraHoldSpecial, resolveEraHoldSpecial, getEraHoldSpecialSVG,
} from './hold-specials.js';
import {
  rollGladiatorDuelMult, rollIndustrialGearMult, rollWwiiRadarMult, rollApolloLaserMult, rollModernWildMult, applyModernAutoNudge,
  resolveGreeceCascades, evaluateRomeGrid, evaluateCamelotGrid, resolveIndustrialTumbles, evaluateWwiiGrid, evaluateApolloGrid, evaluateModernGrid,
  createEmptyRuneSpots, cloneRuneSpots, resolveNorseClusters,
} from './evaluators.js';
import {
  simPoseidonCollectorFast, simOlympusFsFast, simOracleWheelFast, simLabyrinthFast,
  simCaesarTriumphFast, simColosseumFsFast, simChariotRaceFast,
  simValhallaHoardFast, simRagnarokFsFast, simNineRealmsWheelFast,
  simDragonHoardFast, simCamelotSiegeFsFast, simJoustTournamentFast, simDragonLairFast,
  simIronFoundryFast, simSteamworksFsFast, simRailRaceFast, simVaultHeistFast,
  simBattleshipStrikeFast, simAirborneFsFast, simConvoyEscortFast, simEnigmaCipherFast,
  simLunarLandingFast, simApolloOrbitalFsFast, simRocketAscentFast, simEagleDescentFast,
  simDataVaultFast, simSiliconFsFast, simPenthouseElevatorFast, simGlobalIpoFast,
  rollBonusRingMult, runEraSample, simEraHoldFast,
} from './simulators.js';
import { getEraSymbolSVG, getWonderSVG } from './artwork.js';

export const SolisEras = {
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

export {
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
