// Preserve existing imports while keeping implementation details inside helpers/.
export {
  applyLagGroups,
  applyPortNames,
  clampApScale,
  clampOpacity,
  clampPortSize,
  isDynamicOutletDetailsEnabled,
  isOutletDeviceType,
  normalizeFontScale,
  normalizeLagGroups,
  normalizeLinkLedColor,
  normalizePortLedBlinkSpeed,
  normalizePortNames,
  normalizePositivePortNumbers,
  normalizeUpsLayout,
} from "./helpers/configuration.js";
export {
  getDeviceOutletEntities,
  getDeviceType,
  getUnifiDevices,
  hasUpsFrontDisplay,
  isUpsTower,
  loadUnifiDevices,
} from "./helpers/devices.js";
export { getAllData, isUnifiPortOrOutletDevice } from "./helpers/registry.js";
export { getDeviceContext, loadDeviceContext } from "./helpers/device-context.js";
export {
  getDeviceOnlineEntity,
  getDeviceTelemetry,
  getUnavailableHeaderTelemetryKeys,
} from "./helpers/telemetry.js";
export {
  getAccessPointStatEntities,
  getDeviceRebootEntity,
  getDeviceStatEntities,
} from "./helpers/device-stats.js";
export { getDeviceWarningInfo, getRelevantEntityWarningsForDevice } from "./helpers/entity-warnings.js";
export { discoverPorts, discoverSpecialPorts } from "./helpers/port-discovery.js";
export {
  allowsPoeOutput,
  getDefaultPort,
  getDefaultPortCandidates,
  isApPortPanelAvailable,
  mergePortsWithLayout,
  mergeSpecialsWithLayout,
  resolveDisplayPort,
  shouldShowHybridVisualPanel,
  supportsDeviceLayoutModes,
} from "./helpers/port-layout.js";
export {
  applyGatewayPortOverrides,
  applyWanPortOverride,
  getGatewayPortChoices,
} from "./helpers/gateway-ports.js";
export {
  formatState,
  formatUptimeState,
  humanizeDurationSeconds,
  isOn,
  isUptimeTimestampState,
  parseLinkSpeedMbit,
  stateObj,
  stateValue,
} from "./helpers/states.js";
export {
  getExplicitPortMedia,
  getLinkLedClass,
  getPoeStatus,
  getPortLinkText,
  getPortSpeedText,
  hasTraffic,
  isPortConnected,
  isSfpLikePort,
  trafficValue,
} from "./helpers/port-status.js";
