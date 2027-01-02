import { MODEL_REGISTRY, resolveModelKey } from "../model-registry.js";
import { parseUnifiDeviceUniqueId } from "../unique-id.js";
import { canonicalStatText, entityText, lower } from "./entity-text.js";
import { hasIndexedPortId } from "./port-discovery.js";

// ─────────────────────────────────────────────────
// Header telemetry and availability
// ─────────────────────────────────────────────────

function isSensorEntity(entity) {
  return lower(entity?.entity_id).startsWith("sensor.");
}

function findDeviceEntityByPatterns(entities, patterns = [], candidateIsValid = null) {
  for (const entity of entities || []) {
    if (!isSensorEntity(entity)) continue;
    if (isPortLevelTelemetrySensor(entity)) continue;
    const text = entityText(entity);
    if (patterns.some((pattern) => text.includes(pattern))) {
      if (candidateIsValid && !candidateIsValid(entity, text)) continue;
      return entity.entity_id;
    }
  }
  return null;
}

function findDeviceEntityByCanonicalSuffix(entities, key) {
  const canonicalKey = canonicalStatText(key);
  for (const entity of entities || []) {
    if (!isSensorEntity(entity)) continue;
    if (isPortLevelTelemetrySensor(entity)) continue;
    const candidates = [entity?.entity_id?.split(".").slice(1).join("."), entity?.original_name, entity?.name];
    if (candidates.some((value) => {
      const canonicalValue = canonicalStatText(value);
      return canonicalValue === canonicalKey || canonicalValue.endsWith(`_${canonicalKey}`);
    })) {
      return entity.entity_id;
    }
  }
  return null;
}

function isPortLevelTelemetrySensor(entity) {
  const text = typeof entity === "string" ? lower(entity) : entityText(entity);
  return (
    hasIndexedPortId(text) ||
    text.includes("_wan_") ||
    text.includes("link_speed") ||
    text.includes("port_link_speed") ||
    text.includes("port_bandwidth") ||
    text.includes("poe_power") ||
    text.includes("_rx") ||
    text.includes("_tx") ||
    text.includes("throughput")
  );
}

function findDeviceUniqueIdTelemetryEntity(entities, features = []) {
  const allowed = new Set(features);

  for (const entity of entities || []) {
    if (!isSensorEntity(entity)) continue;
    const parsed = parseUnifiDeviceUniqueId(entity?.unique_id);
    if (parsed?.feature && allowed.has(parsed.feature)) return entity.entity_id;
  }
  return null;
}

function findCoreDeviceTelemetryEntity(entities, matchFn) {
  for (const entity of entities || []) {
    if (!isSensorEntity(entity)) continue;
    const text = entityText(entity);
    if (isPortLevelTelemetrySensor(entity) && !matchFn(entity, text)) continue;
    if (matchFn(entity, text)) return entity.entity_id;
  }
  return null;
}

function findSystemStatEntity(entities, includePatterns = [], excludePatterns = [], candidateIsValid = null) {
  for (const entity of entities || []) {
    if (!isSensorEntity(entity)) continue;
    if (isPortLevelTelemetrySensor(entity)) continue;
    const text = entityText(entity);
    if (!includePatterns.some((pattern) => text.includes(pattern))) continue;
    if (excludePatterns.some((pattern) => text.includes(pattern))) continue;
    if (candidateIsValid && !candidateIsValid(entity, text)) continue;
    return entity.entity_id;
  }
  return null;
}

const NON_TEMPERATURE_TELEMETRY_PATTERNS = [
  "uptime",
  "last_seen",
  "last seen",
  "lastseen",
  "timestamp",
  "date_time",
  "datetime",
  "date",
  "time",
  "duration",
  "connected_at",
  "updated_at",
];

const TEMPERATURE_TELEMETRY_TEXT_PATTERNS = [
  "device_temperature",
  "system_temperature",
  "board_temperature",
  "chassis_temperature",
  "internal_temperature",
  "ambient_temperature",
  "sensor.temperature",
];
const ABBREVIATED_TEMPERATURE_TEXT_RE = /(?:^|[._\-\s])(?:device|system|board|chassis|internal|ambient)?[._\-\s]?temp(?:$|[._\-\s])/;

function hasTemperatureDeviceClass(entity) {
  return lower(entity?.device_class) === "temperature" || lower(entity?.original_device_class) === "temperature";
}

function hasNonTemperatureTelemetrySignal(entity, text = entityText(entity)) {
  const deviceClass = lower(entity?.device_class);
  const originalDeviceClass = lower(entity?.original_device_class);
  if (["timestamp", "date", "datetime", "duration"].includes(deviceClass)) return true;
  if (["timestamp", "date", "datetime", "duration"].includes(originalDeviceClass)) return true;
  return NON_TEMPERATURE_TELEMETRY_PATTERNS.some((pattern) => text.includes(pattern));
}

function hasTemperatureTextSignal(text) {
  return (
    TEMPERATURE_TELEMETRY_TEXT_PATTERNS.some((pattern) => text.includes(pattern)) ||
    ABBREVIATED_TEMPERATURE_TEXT_RE.test(text)
  );
}

function isValidTemperatureTelemetryEntity(entity, { allowSubTemperature = true } = {}) {
  if (!isSensorEntity(entity)) return false;
  if (isPortLevelTelemetrySensor(entity)) return false;

  const text = entityText(entity);
  if (hasNonTemperatureTelemetrySignal(entity, text)) return false;

  if (hasTemperatureDeviceClass(entity)) return true;

  const parsed = parseUnifiDeviceUniqueId(entity?.unique_id);
  if (parsed?.feature === "temperature") return true;
  if (allowSubTemperature && parsed?.feature === "sub_temperature") return true;

  const translationKey = lower(entity?.translation_key);
  if (translationKey === "device_temperature") return true;
  if (allowSubTemperature && translationKey === "device_sub_temperature") return true;

  const uid = lower(entity?.unique_id);
  if (uid.startsWith("device_temperature-")) return true;
  if (allowSubTemperature && uid.startsWith("temperature-cpu-")) return true;

  return hasTemperatureTextSignal(text);
}

const HEADER_TELEMETRY_MATCHERS = {
  cpu_utilization: {
    features: new Set(["cpu_utilization"]),
    translationKeys: new Set(["device_cpu_utilization"]),
    uniqueIdPrefixes: ["cpu_utilization-"],
  },
  cpu_temperature: {
    features: new Set(["sub_temperature"]),
    translationKeys: new Set(["device_sub_temperature"]),
    uniqueIdPrefixes: ["temperature-cpu-"],
    textPatterns: ["cpu", "processor", "temperature-cpu"],
  },
  memory_utilization: {
    features: new Set(["memory_utilization"]),
    translationKeys: new Set(["device_memory_utilization"]),
    uniqueIdPrefixes: ["memory_utilization-"],
  },
  temperature: {
    features: new Set(["temperature"]),
    translationKeys: new Set(["device_temperature"]),
    uniqueIdPrefixes: ["device_temperature-"],
  },
  sub_temperature: {
    features: new Set(["sub_temperature"]),
    translationKeys: new Set(["device_sub_temperature"]),
  },
};

function matchesHeaderTelemetryTarget(entity, target) {
  if (!isSensorEntity(entity)) return false;

  if ((target === "temperature" || target === "sub_temperature") && !isValidTemperatureTelemetryEntity(entity)) {
    return false;
  }

  const matcher = HEADER_TELEMETRY_MATCHERS[target];
  if (!matcher) return false;

  const parsed = parseUnifiDeviceUniqueId(entity?.unique_id);
  if (parsed?.feature && matcher.features?.has(parsed.feature)) {
    if (!matcher.textPatterns?.length) return true;
    const text = entityText(entity);
    return matcher.textPatterns.some((pattern) => text.includes(pattern));
  }

  const uid = lower(entity?.unique_id);
  if (uid && matcher.uniqueIdPrefixes?.some((prefix) => uid.startsWith(prefix))) {
    if (!matcher.textPatterns?.length) return true;
    const text = entityText(entity);
    return matcher.textPatterns.some((pattern) => text.includes(pattern));
  }

  const tk = lower(entity?.translation_key);
  if (matcher.translationKeys?.has(tk)) {
    if (!matcher.textPatterns?.length) return true;
    const text = entityText(entity);
    return matcher.textPatterns.some((pattern) => text.includes(pattern));
  }

  return false;
}

function findHeaderTelemetryEntity(entities, target) {
  for (const entity of entities || []) {
    if (matchesHeaderTelemetryTarget(entity, target)) return entity.entity_id;
  }
  return null;
}

function findFallbackSubTemperatureEntity(entities) {
  for (const entity of entities || []) {
    if (!matchesHeaderTelemetryTarget(entity, "sub_temperature")) continue;
    const text = entityText(entity);
    if (text.includes("cpu") || text.includes("processor")) continue;
    return entity.entity_id;
  }
  return null;
}

export function classifyHeaderTelemetryWarningType(entity) {
  if (matchesHeaderTelemetryTarget(entity, "cpu_utilization")) return "header_cpu";
  if (matchesHeaderTelemetryTarget(entity, "memory_utilization")) return "header_memory";
  if (matchesHeaderTelemetryTarget(entity, "cpu_temperature")) return "header_cpu_temperature";
  if (matchesHeaderTelemetryTarget(entity, "temperature")) return "header_temperature";
  if (matchesHeaderTelemetryTarget(entity, "sub_temperature")) return "header_temperature";
  return null;
}

function prioritizeAvailableTelemetryEntities(entities, hass) {
  if (!hass?.states) return entities || [];

  return (entities || [])
    .map((entity, index) => {
      const state = hass.states[entity?.entity_id];
      const hasUsableState = !!state && state.state !== "unknown" && state.state !== "unavailable";
      return { entity, index, hasUsableState };
    })
    .sort((left, right) =>
      Number(right.hasUsableState) - Number(left.hasUsableState) || left.index - right.index
    )
    .map(({ entity }) => entity);
}

function preferUsableTelemetryMatch(entityIds, hass) {
  const matches = entityIds.filter(Boolean);
  if (!hass?.states) return matches[0] || null;

  return matches.find((entityId) => {
    const state = hass.states[entityId];
    return state && state.state !== "unknown" && state.state !== "unavailable";
  }) || matches[0] || null;
}

export function getDeviceTelemetry(entities, hass = null) {
  const candidates = prioritizeAvailableTelemetryEntities(entities, hass);
  const coreCpuUtilization = findHeaderTelemetryEntity(candidates, "cpu_utilization");
  const coreCpuTemperature = findHeaderTelemetryEntity(candidates, "cpu_temperature");
  const coreMemoryUtilization = findHeaderTelemetryEntity(candidates, "memory_utilization");

  return {
    cpu_utilization_entity: preferUsableTelemetryMatch([
      coreCpuUtilization,
      findDeviceEntityByPatterns(candidates, ["cpu_utilization", "cpu_usage", "processor_utilization"]),
      findSystemStatEntity(candidates, ["cpu"], ["temperature", "temp", "clock", "frequency", "fan"]),
    ], hass),
    cpu_temperature_entity: preferUsableTelemetryMatch([
      coreCpuTemperature,
      findDeviceEntityByPatterns(candidates, ["cpu_temperature", "processor_temperature", "temperature_cpu", "temperature-cpu"]),
      findSystemStatEntity(candidates, ["cpu_temp", "cpu_temperature", "processor_temperature", "temperature_cpu", "cpu"], ["utilization", "usage", "clock", "frequency"]),
    ], hass),
    memory_utilization_entity: preferUsableTelemetryMatch([
      coreMemoryUtilization,
      findDeviceEntityByPatterns(candidates, ["memory_utilization", "memory_usage", "ram_utilization"]),
      findSystemStatEntity(candidates, ["memory", "ram"], ["temperature", "temp", "slot"]),
    ], hass),
    temperature_entity: preferUsableTelemetryMatch([
      findHeaderTelemetryEntity(candidates, "temperature"),
      findFallbackSubTemperatureEntity(candidates),
      findDeviceEntityByPatterns(
        candidates,
        ["device_temperature", "system_temperature", "board_temperature", "chassis_temperature"],
        (entity) => isValidTemperatureTelemetryEntity(entity, { allowSubTemperature: false })
      ),
      findSystemStatEntity(
        candidates,
        ["temperature", "temp"],
        ["cpu", "processor", "memory", "ram", "wan", "sfp", "uplink", "link_speed", "link", "rx", "tx", "throughput", "poe", "fan"],
        (entity) => isValidTemperatureTelemetryEntity(entity, { allowSubTemperature: false })
      ),
    ], hass),
    ...Object.fromEntries([
      "ups_battery_level",
      "ups_battery_runtime",
      "ups_output_power",
      "ups_output_current",
      "ups_output_voltage",
      "ups_input_voltage",
      "ups_bypass_voltage",
      "ups_output_power_factor",
    ].map((key) => [
      `${key}_entity`,
      preferUsableTelemetryMatch([
        findDeviceUniqueIdTelemetryEntity(candidates, [key]),
        findCoreDeviceTelemetryEntity(candidates, (entity) => lower(entity?.translation_key) === key),
        findDeviceEntityByCanonicalSuffix(candidates, key),
      ], hass),
    ])),
    ...Object.fromEntries([
      ["ups_power_budget", "ac_power_budget", "smartpower_ac_power_budget"],
      ["ups_power_consumption", "ac_power_consumption", "smartpower_ac_power_consumption"],
    ].map(([key, feature, translationKey]) => [
      `${key}_entity`,
      preferUsableTelemetryMatch([
        findDeviceUniqueIdTelemetryEntity(candidates, [feature]),
        findCoreDeviceTelemetryEntity(candidates, (entity) => lower(entity?.translation_key) === translationKey),
      ], hass),
    ])),
  };
}

export function getUnavailableHeaderTelemetryKeys(deviceContext) {
  if (!deviceContext) return [];
  if (deviceContext.type === "power_distribution") return [];

  if (deviceContext.type === "ups") {
    const expected = [
      "ups_battery_level",
      "ups_battery_runtime",
      "ups_output_power",
      "ups_output_current",
      "ups_output_voltage",
      "ups_output_power_factor",
    ];
    const model = deviceContext.layout?.modelKey
      ?? resolveModelKey(deviceContext.device ?? deviceContext.identity ?? deviceContext);
    if (MODEL_REGISTRY[model]?.upsFrontDisplay) expected.push("ups_input_voltage");
    if (model === "USWDA25") expected.push("ups_bypass_voltage");
    return expected.filter((key) => !deviceContext[`${key}_entity`]);
  }

  const unavailable = [];
  if (!deviceContext.cpu_utilization_entity) unavailable.push("cpu_utilization");
  if (!deviceContext.memory_utilization_entity) unavailable.push("memory_utilization");
  if (!deviceContext.cpu_temperature_entity && !deviceContext.temperature_entity) {
    unavailable.push("temperature");
  }
  return unavailable;
}

export function getDeviceOnlineEntity(entities) {
  for (const entity of entities || []) {
    const id = lower(entity.entity_id);
    if (!id.startsWith("binary_sensor.")) continue;
    if (
      id.endsWith("_is_online") ||
      id.endsWith("_status") ||
      id.includes("_connected") ||
      id.includes("is_online")
    ) {
      return entity.entity_id;
    }
  }

  for (const entity of entities || []) {
    const id = lower(entity.entity_id);
    if (!id.startsWith("sensor.")) continue;
    if (
      id.endsWith("_state") ||
      id.endsWith("_status") ||
      id.includes("_connected") ||
      id.includes("is_online")
    ) {
      return entity.entity_id;
    }
  }
  return null;
}
