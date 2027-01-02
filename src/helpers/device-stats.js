import { parseUnifiDeviceUniqueId, parseUnifiPortUniqueId } from "../unique-id.js";
import { canonicalStatText, lower } from "./entity-text.js";
import { hasIndexedPortId } from "./port-discovery.js";

const DEVICE_STAT_MATCHERS = {
  uptime: {
    features: new Set(["uptime"]),
    translationKeys: new Set(["uptime", "device_uptime"]),
    textPatterns: ["uptime", "device_uptime"],
    fallbackId: (id) => id.endsWith("_uptime") || id.includes(" uptime") || id.includes("_uptime_") || id.includes("uptime"),
  },
  clients: {
    features: new Set(["clients"]),
    translationKeys: new Set(["clients", "device_clients", "connected_clients", "client_count", "num_clients", "active_clients", "station_count"]),
    textPatterns: ["clients", "device_clients", "connected_clients", "client_count", "num_clients", "active_clients", "station_count"],
    fallbackId: (id) => id.endsWith("_clients") || id.includes("_clients_") || id.includes(" clients"),
  },
  status: {
    features: new Set(["status"]),
    translationKeys: new Set(["state", "status", "device_state", "device_status"]),
    textPatterns: ["state", "status", "device_state", "device_status"],
    fallbackId: (id) => id.endsWith("_state") || id.includes("_state_") || id.endsWith("_status") || id.includes("_status_"),
  },
};

function hasPortLevelStatSignal(entity) {
  if (parseUnifiPortUniqueId(entity?.unique_id)) return true;
  if (hasIndexedPortId(entity?.entity_id)) return true;

  const displayText = [entity?.original_name, entity?.name].filter(Boolean).join(" ");
  return /\b(?:port|lan|eth|ethernet|sfp(?:28)?)\s*\d+\b/i.test(displayText);
}

function getDeviceStatDisplayText(entity) {
  return canonicalStatText([entity?.original_name, entity?.name].filter(Boolean).join(" "));
}

function getDeviceStatFallbackText(entity) {
  return canonicalStatText([entity?.entity_id, entity?.original_name, entity?.name].filter(Boolean).join(" "));
}

function statTextIncludes(text, patterns) {
  return patterns.some((pattern) => {
    const canonicalPattern = canonicalStatText(pattern);
    return text === canonicalPattern || text.includes(canonicalPattern);
  });
}

function isUnambiguousDeviceStatTranslationKey(entity, stat, matcher) {
  const tk = lower(entity?.translation_key);
  if (!matcher.translationKeys.has(tk)) return false;
  if (tk.startsWith("device_")) return true;
  return stat !== "status";
}

function findDeviceStatEntity(entities, stat) {
  const matcher = DEVICE_STAT_MATCHERS[stat];
  if (!matcher) return null;

  const sensors = (entities || []).filter((entity) => lower(entity?.entity_id).startsWith("sensor."));

  for (const entity of sensors) {
    const parsed = parseUnifiDeviceUniqueId(entity?.unique_id);
    if (parsed?.feature && matcher.features?.has(parsed.feature)) return entity.entity_id;
  }

  for (const entity of sensors) {
    if (isUnambiguousDeviceStatTranslationKey(entity, stat, matcher)) return entity.entity_id;
  }

  const deviceSensors = sensors.filter((entity) => !hasPortLevelStatSignal(entity));

  for (const entity of deviceSensors) {
    if (matcher.translationKeys.has(lower(entity?.translation_key))) return entity.entity_id;
  }

  for (const entity of deviceSensors) {
    const tk = canonicalStatText(entity?.translation_key);
    if (tk && statTextIncludes(tk, matcher.textPatterns)) return entity.entity_id;
  }

  for (const entity of deviceSensors) {
    if (statTextIncludes(getDeviceStatDisplayText(entity), matcher.textPatterns)) return entity.entity_id;
  }

  for (const entity of deviceSensors) {
    if (matcher.fallbackId(lower(entity?.entity_id)) || statTextIncludes(getDeviceStatFallbackText(entity), matcher.textPatterns)) {
      return entity.entity_id;
    }
  }

  return null;
}

export function getDeviceStatEntities(entities) {
  let ledSwitchEntity = null;
  let ledColorEntity = null;

  for (const entity of entities || []) {
    const id = lower(entity.entity_id);
    const tk = lower(entity.translation_key || "");

    if (
      !ledSwitchEntity &&
      id.startsWith("light.") &&
      (id.includes("led") || id.includes("indicator") || tk.includes("led") || tk.includes("indicator"))
    ) {
      ledSwitchEntity = entity.entity_id;
    }

    if (!id.startsWith("sensor.")) continue;

    if (
      !ledColorEntity &&
      (id.includes("led_color") ||
        id.includes("led_colour") ||
        id.includes("indicator_color") ||
        id.includes("indicator_colour"))
    ) {
      ledColorEntity = entity.entity_id;
    }
  }

  const statusEntity = findDeviceStatEntity(entities, "status");

  return {
    uptime_entity: findDeviceStatEntity(entities, "uptime"),
    clients_entity: findDeviceStatEntity(entities, "clients"),
    status_entity: statusEntity,
    ap_status_entity: statusEntity,
    led_switch_entity: ledSwitchEntity,
    led_color_entity: ledColorEntity,
  };
}

export function getAccessPointStatEntities(entities) {
  return getDeviceStatEntities(entities);
}

export function getDeviceRebootEntity(entities) {
  for (const entity of entities || []) {
    const id = lower(entity.entity_id);
    const tk = lower(entity.translation_key || "");
    if (!id.startsWith("button.")) continue;

    // The entity_id can be customized in Home Assistant.  The UniFi
    // integration's device_restart unique_id remains stable in that case.
    const deviceInfo = parseUnifiDeviceUniqueId(entity.unique_id);
    if (deviceInfo?.feature === "restart") return entity.entity_id;

    // A restart device class alone is ambiguous: UniFi port power-cycle
    // buttons use it too, and older registry responses can omit unique_id.
    // Keep the established entity-name/translation fallback for those rows.
    if (
      id.includes("reboot") ||
      id.includes("restart") ||
      tk.includes("reboot") ||
      tk.includes("restart")
    ) {
      return entity.entity_id;
    }
  }
  return null;
}
