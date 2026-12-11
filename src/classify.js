import {
  AP_MODEL_PREFIXES,
  GATEWAY_MODEL_PREFIXES,
  MODEL_REGISTRY,
  resolveExactModelKey,
  resolveModelKey,
  SWITCH_MODEL_PREFIXES,
} from "./model-registry.js";

// Device classifier:
// prioritizes registry identity/capabilities first,
// then falls back to model-registry and lightweight name heuristics.

function normalizeModel(value) {
  return String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function startsWithAny(value, prefixes) {
  return prefixes.some((prefix) => value.startsWith(prefix));
}

function fromModel(model) {
  if (startsWithAny(model, GATEWAY_MODEL_PREFIXES)) return "gateway";
  if (startsWithAny(model, SWITCH_MODEL_PREFIXES)) return "switch";
  if (startsWithAny(model, AP_MODEL_PREFIXES)) return "access_point";
  return null;
}

// HA registers each SSID as a service whose client sensor resembles AP telemetry.
export function isUnifiWlan(device) {
  return normalizeModel(device?.model) === "UNIFIWLAN";
}

export function classifyDeviceType(identity, capabilities, entities = [], device = null) {
  if (isUnifiWlan(device ?? identity)) return "unknown";

  // HA 2026.9+ returns logical child devices in config/device_registry/list.
  // They belong to the same config entry as their parent but intentionally do
  // not carry their own hardware identity. Do not classify them as standalone
  // UniFi infrastructure devices, even if their entities look port-like.
  if (identity?.is_child_device || identity?.parent_device_id || device?.parent_device_id) {
    return "unknown";
  }

  const model = normalizeModel(identity?.model_id || identity?.model || identity?.hw_version || "");
  const manufacturer = String(identity?.manufacturer || "").toLowerCase();
  const name = String(identity?.name || "").toLowerCase();
  const translationKeys = new Set((entities || []).map((entity) => String(entity?.translation_key || "").toLowerCase()));

  const upsSignals =
    ["USPDA2B", "USWDA24", "USWDA25"].includes(model) ||
    translationKeys.has("ups_battery_level") ||
    translationKeys.has("ups_battery_runtime") ||
    name.includes("ups 2u") ||
    name.includes("uninterruptible power supply");
  if (upsSignals) return "ups";

  const modelIdentity = device ?? identity;
  const exactKind = MODEL_REGISTRY[resolveExactModelKey(modelIdentity)]?.kind;
  if (exactKind) return exactKind;

  const modelKey = resolveModelKey(modelIdentity);
  if (MODEL_REGISTRY[modelKey]?.kind === "power_distribution") return "power_distribution";

  const registryType = fromModel(model);
  if (registryType) return registryType;

  const gatewaySignals =
    model.startsWith("UXG") ||
    model.startsWith("UDM") ||
    model.startsWith("UCG") ||
    model.startsWith("UGW") ||
    model.startsWith("UX") ||
    model.startsWith("UDW") ||
    model.startsWith("EFG") ||
    model.startsWith("UTR") ||
    name.includes("gateway") ||
    name.includes("router");
  if (gatewaySignals) return "gateway";

  const gatewayModelKeys = ["UDM", "UDR", "UDMPRO", "UDMPROSE", "UDMPROMAX", "UDMBEAST", "UXGPRO", "UXGL", "UXGMAX", "UX", "UX7", "UGW3", "UGW4", "UGWXG", "UCGULTRA", "UCGMAX", "UCGFIBER", "UCGINDUSTRIAL", "UDR7", "UDRULT", "UDR5GMAX", "UDW", "EFG", "UTR"];
  const hasPortSignals = !!(capabilities?.ports || capabilities?.port_control || capabilities?.poe_power);

  if (modelKey) {
    const resolvedModelType = MODEL_REGISTRY[modelKey]?.kind;
    if (["gateway", "switch", "access_point"].includes(resolvedModelType)) {
      return resolvedModelType;
    }

    if (gatewayModelKeys.includes(modelKey)) {
      return "gateway";
    }
    if (["USMINI", "USWULTRA", "US8P60", "US8P150", "USL8LP", "USL16LP", "US24PRO", "US48PRO"].includes(modelKey) || modelKey.startsWith("US") || modelKey.startsWith("ECS")) {
      return "switch";
    }
  }

  // Network devices such as the Mission Critical switch can also expose AC
  // outlets. Use outlet capabilities only after known model checks.
  if (capabilities?.outlet_control || capabilities?.outlet_power) return "power_distribution";

  if (capabilities?.ap_stats || capabilities?.uplink_mac) return "access_point";
  if (hasPortSignals) return "switch";

  if (manufacturer.includes("ubiquiti") || manufacturer.includes("unifi")) {
    if (name.includes("switch")) return "switch";
    if (name.includes("access point") || name.includes(" ap")) return "access_point";
  }

  if (translationKeys.has("port_control") || translationKeys.has("poe_port_control")) return "switch";
  if (translationKeys.has("device_uplink_mac")) return "access_point";

  const entityIds = (entities || []).map((e) => String(e?.entity_id || "").toLowerCase());
  if (entityIds.some((id) => id.includes("_port_") || id.includes("_sfp_"))) return "switch";

  return "unknown";
}
