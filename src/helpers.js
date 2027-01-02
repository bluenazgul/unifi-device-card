import {
  AP_MODEL_PREFIXES,
  applyPortsPerRowOverride,
  GATEWAY_MODEL_PREFIXES,
  getFakeDevices,
  getDeviceLayout,
  MODEL_REGISTRY,
  resolveModelKey,
  SWITCH_MODEL_PREFIXES,
} from "./model-registry.js";
// Shared architecture modules:
// identity => canonical device identity + MAC helpers
// capabilities => per-device feature matrix
// classify => device type decision
// unique-id => stable UniFi unique_id parsing helpers
import { buildNormalizedDeviceIdentity, extractFirstMac, findDeviceByMac, normalizeMac } from "./identity.js";
import { buildDeviceCapabilities } from "./capabilities.js";
import { classifyDeviceType } from "./classify.js";
import { parseUnifiDeviceUniqueId, parseUnifiOutletUniqueId, parseUnifiPortUniqueId } from "./unique-id.js";

// ─────────────────────────────────────────────────
// String utilities
// ─────────────────────────────────────────────────

function normalize(value) {
  return String(value ?? "").trim();
}

function lower(value) {
  return normalize(value).toLowerCase();
}

export function normalizePositivePortNumbers(value) {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value
    .map((entry) => Number(entry))
    .filter((port) => Number.isInteger(port) && port > 0)))
    .sort((a, b) => a - b);
}

export function normalizeUpsLayout(value) {
  const layout = lower(value);
  return ["combined", "front", "back"].includes(layout) ? layout : "combined";
}

export function isDynamicOutletDetailsEnabled(config) {
  // Preserve the existing YAML option unless the dedicated outlet option is set.
  return typeof config?.dynamic_outlet_details === "boolean"
    ? config.dynamic_outlet_details
    : config?.dynamic_port_details === true;
}

export function isOutletDeviceType(type) {
  return type === "ups" || type === "power_distribution";
}

export function normalizePortNames(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};

  const normalized = {};
  for (const [rawPort, rawName] of Object.entries(value)) {
    const port = Number.parseInt(rawPort, 10);
    const name = typeof rawName === "string" ? rawName.trim() : "";
    if (!Number.isInteger(port) || port < 1 || String(port) !== String(rawPort).trim() || !name) continue;
    normalized[port] = name;
  }
  return normalized;
}

export function normalizeLagGroups(value) {
  if (!Array.isArray(value)) return [];

  const assignedPorts = new Set();
  const groups = [];

  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;

    const ports = normalizePositivePortNumbers(entry.ports)
      .filter((port) => !assignedPorts.has(port));
    if (ports.length < 2) continue;

    const name = typeof entry.name === "string" ? entry.name.trim() : "";
    const normalized = { name: name || `LAG ${groups.length + 1}`, ports };
    groups.push(normalized);
    ports.forEach((port) => assignedPorts.add(port));
  }

  return groups;
}

export function applyLagGroups(slotData, lagGroups) {
  const groupsByPort = new Map();
  normalizeLagGroups(lagGroups).forEach((group, index) => {
    const metadata = { ...group, index: index + 1 };
    group.ports.forEach((port) => groupsByPort.set(port, metadata));
  });

  const apply = (slots) => (slots || []).map((slot) => {
    const lag_group = groupsByPort.get(slot?.port);
    return lag_group ? { ...slot, lag_group } : slot;
  });

  return {
    specials: apply(slotData?.specials),
    numbered: apply(slotData?.numbered),
  };
}

export function applyPortNames(slotData, portNames) {
  const normalized = normalizePortNames(portNames);
  const apply = (slots) => (slots || []).map((slot) => {
    const name = normalized[slot?.port];
    return name ? { ...slot, port_label: name } : slot;
  });

  return {
    specials: apply(slotData?.specials),
    numbered: apply(slotData?.numbered),
  };
}

function entityText(entity) {
  const translationValues = entity?.translation_placeholders && typeof entity.translation_placeholders === "object"
    ? Object.values(entity.translation_placeholders)
    : [];

  return lower(
    [
      entity?.entity_id,
      entity?.unique_id,
      entity?.original_name,
      entity?.name,
      entity?.platform,
      entity?.device_class,
      entity?.translation_key,
      entity?.original_device_class,
      ...translationValues,
    ]
      .filter(Boolean)
      .join(" ")
  );
}

// ─────────────────────────────────────────────────
// UniFi config-entry detection
// ─────────────────────────────────────────────────

function isUnifiConfigEntry(entry) {
  const domain = lower(entry?.domain);
  const title = lower(entry?.title);
  return (
    domain === "unifi" ||
    domain === "unifi_network" ||
    domain.includes("unifi") ||
    title.includes("unifi")
  );
}

function extractUnifiEntryIds(configEntries) {
  return new Set(
    (configEntries || []).filter(isUnifiConfigEntry).map((e) => e.entry_id)
  );
}

// ─────────────────────────────────────────────────
// Device classification
// ─────────────────────────────────────────────────

function hasUbiquitiManufacturer(device) {
  const m = lower(device?.manufacturer);
  return m.includes("ubiquiti") || m.includes("unifi");
}

function normalizeModelStr(value) {
  return String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const INDEXED_PORT_ID_RE = /(?:^|[_-])(?:port|lan|eth|ethernet)[_-]?(\d+)(?:[_-]|$)|(?:^|[_-])q?sfp(?:28)?[_-]?(\d+)(?:[_-]|$)/i;

function findIndexedPortIdMatch(value) {
  const match = String(value || "").match(INDEXED_PORT_ID_RE);
  if (!match) return null;
  return [match[0], match[1] || match[2]];
}

function hasIndexedPortId(entityId) {
  return !!findIndexedPortIdMatch(entityId);
}

function modelStartsWith(device, prefixes) {
  const candidates = [device?.model_id, device?.model, device?.hw_version]
    .filter(Boolean)
    .map(normalizeModelStr);

  return prefixes.some((pfx) => candidates.some((c) => c.startsWith(pfx)));
}

function isVirtualControllerDevice(device) {
  const model = lower(device?.model);
  const name = lower(device?.name_by_user || device?.name);
  const combined = `${model} ${name}`;

  return (
    combined.includes("network application") ||
    combined.includes("unifi os") ||
    combined.includes("controller")
  );
}

function hasInfrastructureEntitySignals(entities = []) {
  if (entities.some((entity) =>
    hasIndexedPortId(entity.entity_id) ||
    parseUnifiPortUniqueId(entity.unique_id) ||
    parseUnifiOutletUniqueId(entity.unique_id)
  )) return true;

  const hasRebootControl = entities.some((e) => {
    const id = lower(e?.entity_id);
    if (!id.startsWith("button.")) return false;
    return id.includes("reboot") || id.includes("restart") || id.includes("power_cycle");
  });
  if (hasRebootControl) return true;

  const hasUpsTelemetry = entities.some((e) =>
    String(e?.translation_key || "").toLowerCase().startsWith("ups_")
  );
  if (hasUpsTelemetry) return true;

  return entities.some((e) => {
    const id = lower(e?.entity_id);
    if (!id.startsWith("sensor.") && !id.startsWith("binary_sensor.")) return false;
    const parsed = parseUnifiDeviceUniqueId(e?.unique_id);
    return (
      id.includes("cpu") ||
      id.includes("memory") ||
      id.includes("temperature") ||
      id.endsWith("_uptime") ||
      id.includes("_uptime_") ||
      id.endsWith("_clients") ||
      id.includes("_clients_") ||
      ["uptime", "clients", "status"].includes(parsed?.feature)
    );
  });
}

export function getDeviceType(device, entities = []) {
  const identity = buildNormalizedDeviceIdentity(device);
  const capabilities = buildDeviceCapabilities(entities, identity);
  return classifyDeviceType(identity, capabilities, entities, device);
}

export function hasUpsFrontDisplay(device) {
  return MODEL_REGISTRY[resolveModelKey(device)]?.upsFrontDisplay === true;
}

export function isUpsTower(device) {
  return MODEL_REGISTRY[resolveModelKey(device)]?.frontStyle === "ups-tower";
}

export function getDeviceOutletEntities(entities, identity = null) {
  const outlets = new Map();
  const deviceMac = normalizeMac(identity?.primary_mac);
  for (const entity of entities || []) {
    if (entity?.disabled_by) continue;
    const parsed = parseUnifiOutletUniqueId(entity?.unique_id);
    if (!parsed || (deviceMac && parsed.mac !== deviceMac)) continue;
    const control = parsed.feature === "outlet_control" && lower(entity?.entity_id).startsWith("switch.");
    const power = parsed.feature === "outlet_power" && lower(entity?.entity_id).startsWith("sensor.");
    if (!control && !power) continue;

    const outlet = outlets.get(parsed.outlet) || {
      index: parsed.outlet,
      entity_id: null,
      label: `Outlet ${parsed.outlet}`,
    };
    if (control) {
      outlet.entity_id = entity.entity_id;
      outlet.label = normalize(entity.child_device_name || entity.original_name || entity.name) || outlet.label;
    } else {
      outlet.power_entity = entity.entity_id;
      if (!outlet.entity_id) {
        outlet.label = normalize(entity.child_device_name || entity.translation_placeholders?.outlet_name) || outlet.label;
      }
    }
    outlets.set(parsed.outlet, outlet);
  }
  return Array.from(outlets.values()).sort((left, right) => left.index - right.index);
}

// ─────────────────────────────────────────────────
// WS helpers
// ─────────────────────────────────────────────────

function getWSErrorCode(err) {
  if (err?.code != null) return err.code;
  if (err?.error?.code != null) return err.error.code;
  return null;
}

function getWSErrorMessage(err) {
  return String(err?.message ?? err?.error?.message ?? "").toLowerCase();
}

function isIgnorableWSError(err) {
  const code = getWSErrorCode(err);
  const msg = getWSErrorMessage(err);

  return (
    code === 3 ||
    code === "3" ||
    code === "unknown_command" ||
    msg.includes("unknown command") ||
    msg.includes("not connected") ||
    msg.includes("disconnected") ||
    msg.includes("socket closed") ||
    msg.includes("connection lost")
  );
}

async function safeCallWS(hass, msg, fallback = []) {
  try {
    return await hass.callWS(msg);
  } catch (err) {
    if (!isIgnorableWSError(err)) {
      console.warn("[unifi-device-card] WS failed", msg?.type, err);
    }
    return fallback;
  }
}

const REGISTRY_CACHE_TTL = 30000;
const REGISTRY_RETRY_INTERVALS = [5000, 10000, 20000, 30000];
const _registryCache = new WeakMap();
const _registryInflight = new WeakMap();
const DEVICE_CONTEXT_CACHE_TTL = 30000;
const _deviceContextCache = new WeakMap();
const _deviceContextInflight = new WeakMap();

function normalizePortsPerRowForCache(cardConfig) {
  const raw = Number.parseInt(cardConfig?.ports_per_row, 10);
  if (!Number.isFinite(raw) || raw < 1) return "";
  return String(Math.floor(raw));
}

function getDeviceContextCacheKey(deviceId, cardConfig) {
  const source = cardConfig?.fake_device === true ? "fake" : "real";
  return `${source}::${deviceId}::${normalizePortsPerRowForCache(cardConfig) || "auto"}`;
}

function getContextCacheStore(map, hass) {
  if (!map.has(hass)) map.set(hass, new Map());
  return map.get(hass);
}

function groupEntitiesByDevice(entities) {
  const grouped = new Map();
  for (const entity of entities) {
    if (!entity.device_id) continue;
    if (!grouped.has(entity.device_id)) grouped.set(entity.device_id, []);
    grouped.get(entity.device_id).push(entity);
  }
  return grouped;
}

export function isUnifiPortOrOutletDevice(device) {
  return !!device?.parent_device_id && (device.identifiers || []).some(([domain, identifier]) =>
    domain === "unifi" && (
      parseUnifiPortUniqueId(identifier)?.feature === "port_control" ||
      parseUnifiOutletUniqueId(identifier)?.feature === "outlet_control"
    )
  );
}

function groupUnifiChildrenByParent(devices) {
  const grouped = new Map();
  for (const device of devices) {
    if (!isUnifiPortOrOutletDevice(device)) continue;
    if (!grouped.has(device.parent_device_id)) grouped.set(device.parent_device_id, []);
    grouped.get(device.parent_device_id).push(device);
  }
  return grouped;
}

function getDeviceEntities(deviceId, entitiesByDevice, childrenByParent) {
  const direct = entitiesByDevice.get(deviceId) || [];
  const children = childrenByParent.get(deviceId);
  // HA 2026.11 and earlier attach UniFi port and outlet entities directly
  // to the hardware. HA 2026.12+ attaches them to child devices.
  if (!children) return direct;
  return [
    ...direct,
    ...children.flatMap((child) => (entitiesByDevice.get(child.id) || [])
      .filter((entity) => entity.platform === "unifi")
      .map((entity) => ({ ...entity, child_device_name: child.name }))),
  ];
}

// Home Assistant replaces hass on state changes but retains the connection.
// Share registry snapshots and pending requests, not state-dependent contexts.
function registryScope(hass) {
  return hass.connection ?? hass;
}

async function loadRegistryList(hass, type, previous) {
  if (previous && Date.now() < previous.expiresAt) return previous;

  // [] is authoritative. Only a failed request may reuse the last good list.
  const result = await safeCallWS(hass, { type }, null);
  if (Array.isArray(result)) {
    return { items: result, expiresAt: Date.now() + REGISTRY_CACHE_TTL, failures: 0 };
  }

  const failures = Math.min((previous?.failures ?? 0) + 1, REGISTRY_RETRY_INTERVALS.length);
  return {
    items: previous?.items ?? [],
    expiresAt: Date.now() + REGISTRY_RETRY_INTERVALS[failures - 1],
    failures,
  };
}

export async function getAllData(hass) {
  return (await getRegistrySnapshot(hass)).data;
}

async function getRegistrySnapshot(hass) {
  const scope = registryScope(hass);
  const now = Date.now();
  const cached = _registryCache.get(scope);

  if (cached && now < cached.expiresAt) {
    return cached;
  }

  const inflight = _registryInflight.get(scope);
  if (inflight) return inflight;

  const promise = (async () => {
    const [deviceList, entityList, entryList] = await Promise.all([
      loadRegistryList(hass, "config/device_registry/list", cached?.deviceList),
      loadRegistryList(hass, "config/entity_registry/list", cached?.entityList),
      loadRegistryList(hass, "config_entries/get", cached?.entryList),
    ]);

    const devices = deviceList.items;
    const allEntities = entityList.items;
    const entities = allEntities.filter((e) => !e.disabled_by && !e.hidden_by);

    const data = {
      devices,
      entitiesByDevice: groupEntitiesByDevice(entities),
      allEntitiesByDevice: groupEntitiesByDevice(allEntities),
      childrenByParent: groupUnifiChildrenByParent(devices),
      configEntries: entryList.items,
    };

    const lists = [deviceList, entityList, entryList];
    const failures = lists.filter((list) => list.failures > 0);
    const snapshot = {
      data, deviceList, entityList, entryList,
      expiresAt: Math.min(...lists.map((list) => list.expiresAt)),
      retryAt: failures.length ? Math.min(...failures.map((list) => list.expiresAt)) : 0,
    };
    _registryCache.set(scope, snapshot);
    return snapshot;
  })();

  _registryInflight.set(scope, promise);

  try {
    return await promise;
  } finally {
    _registryInflight.delete(scope);
  }
}

function isUnifiDevice(device, unifiEntryIds, entities) {
  if (device.parent_device_id) return false;
  if (isVirtualControllerDevice(device)) return false;
  const hasInfraSignals = hasInfrastructureEntitySignals(entities);
  const configEntryId = normalize(device?.config_entry_id);
  const belongsToUnifiEntry = unifiEntryIds.has(configEntryId);

  if (belongsToUnifiEntry) {
    if (hasInfraSignals || !!resolveModelKey(device)) return true;

    if (
      modelStartsWith(device, [
        ...SWITCH_MODEL_PREFIXES,
        ...GATEWAY_MODEL_PREFIXES,
        ...AP_MODEL_PREFIXES,
      ])
    ) {
      return true;
    }

    if (hasUbiquitiManufacturer(device) && getDeviceType(device, entities) !== "unknown") {
      return true;
    }

    return false;
  }

  if (resolveModelKey(device)) return true;

  if (modelStartsWith(device, [
    ...SWITCH_MODEL_PREFIXES,
    ...GATEWAY_MODEL_PREFIXES,
    ...AP_MODEL_PREFIXES,
  ])) {
    return true;
  }

  if (
    entities.some((e) => hasIndexedPortId(e.entity_id)) &&
    hasUbiquitiManufacturer(device)
  ) {
    return true;
  }

  if (
    hasUbiquitiManufacturer(device) &&
    getDeviceType(device, entities) === "access_point" &&
    hasInfraSignals
  ) {
    return true;
  }

  return false;
}

function buildDeviceLabel(device, type) {
  const name =
    normalize(device.name_by_user) ||
    normalize(device.name) ||
    normalize(device.model) ||
    "Unknown device";

  const model = normalize(device.model);
  const typeLabel =
    type === "gateway" ? "Gateway" : type === "access_point" ? "Access Point" : type === "ups" ? "UPS" : type === "power_distribution" ? "SmartPower" : "Switch";

  if (model && lower(model) !== lower(name)) return `${name} · ${model} (${typeLabel})`;
  return `${name} (${typeLabel})`;
}

function extractFirmware(device) {
  if (normalize(device?.sw_version)) return normalize(device.sw_version);
  return "";
}

// ─────────────────────────────────────────────────
// Exported telemetry / reboot helpers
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

function classifyHeaderTelemetryWarningType(entity) {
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

function canonicalStatText(value) {
  return lower(value).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}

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

function safeEntityState(hass, entityId) {
  if (!entityId) return null;
  const raw = String(hass?.states?.[entityId]?.state ?? "").trim();
  if (!raw || raw === "unknown" || raw === "unavailable" || raw === "none") return null;
  return raw;
}

function readStateAttributes(hass, entityId) {
  if (!entityId) return {};
  const attrs = hass?.states?.[entityId]?.attributes;
  return attrs && typeof attrs === "object" ? attrs : {};
}

function pickAttribute(attrs, keys = []) {
  for (const key of keys) {
    if (attrs[key] !== undefined && attrs[key] !== null && String(attrs[key]).trim() !== "") {
      return attrs[key];
    }
  }
  return null;
}

const NETWORK_METRICS = {
  access_point: ["device_uplink_rx_rate", "device_uplink_tx_rate", "device_uplink_mlo_links"],
  gateway: ["speedtest_download", "speedtest_upload", "speedtest_ping"],
};

function discoverNetworkMetrics(type, entities) {
  const metrics = {};
  for (const key of NETWORK_METRICS[type] || []) {
    const sensor = entities.find((entity) =>
      entity.entity_id.startsWith("sensor.") &&
      entity.platform === "unifi" &&
      (entity.translation_key === key || entity.unique_id?.startsWith(`${key}-`))
    );
    if (sensor) metrics[key] = sensor.entity_id;
  }
  return metrics;
}

function discoverApUplinkEntities(entities) {
  const result = {
    uplink_mac_entity: null,
    mesh_peer_mac_entity: null,
    remote_port_entity: null,
    uplink_type_entity: null,
  };

  for (const entity of entities || []) {
    const id = lower(entity.entity_id);
    if (!id.startsWith("sensor.")) continue;
    const translationKey = lower(entity.translation_key || "");
    const displayText = lower([entity.original_name, entity.name].filter(Boolean).join(" "));
    const fallbackText = lower([entity.entity_id, entity.original_name, entity.name].filter(Boolean).join(" "));

    if (!result.uplink_mac_entity && translationKey === "device_uplink_mac") {
      result.uplink_mac_entity = entity.entity_id;
      continue;
    }

    if (!result.remote_port_entity && (translationKey === "device_uplink_remote_port" || translationKey === "uplink_remote_port")) {
      result.remote_port_entity = entity.entity_id;
      continue;
    }

    if (!result.uplink_type_entity && (translationKey === "device_uplink_type" || translationKey === "uplink_type")) {
      result.uplink_type_entity = entity.entity_id;
      continue;
    }

    if (!result.mesh_peer_mac_entity && (translationKey === "device_mesh_peer_mac" || translationKey === "mesh_peer_mac")) {
      result.mesh_peer_mac_entity = entity.entity_id;
      continue;
    }

    const hasUplinkSignal =
      translationKey.includes("uplink") ||
      displayText.includes("uplink") ||
      displayText.includes("mesh peer");
    if (!hasUplinkSignal) continue;

    if (
      !result.mesh_peer_mac_entity &&
      (translationKey.includes("mesh_peer_mac") ||
        (displayText.includes("mesh peer") && displayText.includes("mac")) ||
        (fallbackText.includes("meshv3") && fallbackText.includes("peer") && fallbackText.includes("mac")))
    ) {
      result.mesh_peer_mac_entity = entity.entity_id;
      continue;
    }

    if (
      !result.uplink_mac_entity &&
      ((translationKey.includes("uplink") && translationKey.includes("mac")) ||
        (displayText.includes("uplink") && displayText.includes("mac")) ||
        fallbackText.includes("_uplink_mac"))
    ) {
      result.uplink_mac_entity = entity.entity_id;
      continue;
    }

    if (
      !result.remote_port_entity &&
      ((translationKey.includes("uplink") && translationKey.includes("port")) ||
        (displayText.includes("uplink") && displayText.includes("port")) ||
        fallbackText.includes("_uplink_remote_port"))
    ) {
      result.remote_port_entity = entity.entity_id;
      continue;
    }

    if (
      !result.uplink_type_entity &&
      ((translationKey.includes("uplink") && (translationKey.includes("type") || translationKey.includes("source"))) ||
        (displayText.includes("uplink") && (displayText.includes("type") || displayText.includes("source"))))
    ) {
      result.uplink_type_entity = entity.entity_id;
    }
  }

  return result;
}

function resolveAccessPointUplink(hass, entities, allDevices) {
  const discovered = discoverApUplinkEntities(entities);
  const uplinkAttrs = readStateAttributes(hass, discovered.uplink_mac_entity);
  const uplinkMacRaw = safeEntityState(hass, discovered.uplink_mac_entity);
  const meshPeerMacRaw = safeEntityState(hass, discovered.mesh_peer_mac_entity);
  const remotePortRaw = safeEntityState(hass, discovered.remote_port_entity) || pickAttribute(uplinkAttrs, [
    "uplink_remote_port",
    "remote_port",
    "port",
    "uplink_port",
    "port_number",
    "remote_port_number",
    "uplink_port_number",
    "uplink_port_id",
  ]);
  const uplinkTypeRaw = lower(
    safeEntityState(hass, discovered.uplink_type_entity) || pickAttribute(uplinkAttrs, [
      "uplink_type",
      "type",
      "uplink_source",
      "connection_type",
      "media",
    ])
  );

  const uplinkMac = extractFirstMac(uplinkMacRaw);
  const meshPeerMac = extractFirstMac(meshPeerMacRaw);
  const viaMac = meshPeerMac || uplinkMac;
  const remotePortNormalized = normalize(remotePortRaw);
  const remotePortMatch = remotePortNormalized.match(/\d+/);
  const remotePort = remotePortMatch ? remotePortMatch[0] : remotePortNormalized;

  const viaDevice = findDeviceByMac(allDevices, viaMac);
  const viaDeviceName = viaDevice
    ? normalize(viaDevice.name_by_user) || normalize(viaDevice.name) || normalize(viaDevice.model)
    : null;

  const meshByType =
    uplinkTypeRaw.includes("mesh") ||
    uplinkTypeRaw.includes("wireless") ||
    uplinkTypeRaw.includes("wifi") ||
    uplinkTypeRaw.includes("wlan") ||
    uplinkAttrs.is_uplink_wireless === true;
  const wiredByType =
    uplinkTypeRaw.includes("wired") ||
    uplinkTypeRaw.includes("ethernet") ||
    uplinkTypeRaw.includes("lan") ||
    uplinkAttrs.is_uplink_wireless === false;
  const resolvedDeviceType = viaDevice ? getDeviceType(viaDevice, []) : null;

  const meshSignals = meshPeerMac || meshByType || uplinkTypeRaw.includes("wireless_uplink");
  const wiredSignals = remotePort || wiredByType || resolvedDeviceType === "switch" || resolvedDeviceType === "gateway";

  const kind = wiredSignals
    ? "wired"
    : meshSignals
      ? "mesh"
      : "unknown";

  if (!viaMac && !remotePort && !uplinkTypeRaw) return null;

  return {
    kind,
    via_device_id: viaDevice?.id || null,
    via_device_name: viaDeviceName || null,
    via_mac: viaMac || null,
    remote_port: remotePort || null,
  };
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

// ─────────────────────────────────────────────────
// Public: device list for editor
// ─────────────────────────────────────────────────

export async function getUnifiDevices(hass, cardConfig = null) {
  return (await loadUnifiDevices(hass, cardConfig)).devices;
}

export async function loadUnifiDevices(hass, cardConfig = null) {
  if (cardConfig?.fake_device === true) return { devices: getFakeDevices(), retryAt: 0 };

  const { data, retryAt } = await getRegistrySnapshot(hass);
  const { devices, allEntitiesByDevice, childrenByParent, configEntries } = data;
  const unifiEntryIds = extractUnifiEntryIds(configEntries);

  const results = [];
  for (const device of devices || []) {
    const entities = getDeviceEntities(device.id, allEntitiesByDevice, childrenByParent);
    if (!isUnifiDevice(device, unifiEntryIds, entities)) continue;

    const identity = buildNormalizedDeviceIdentity(device);
    const capabilities = buildDeviceCapabilities(entities, identity);
    const type = classifyDeviceType(identity, capabilities, entities, device);
    if (!["switch", "gateway", "access_point", "ups", "power_distribution"].includes(type)) continue;

    results.push({
      id: device.id,
      name: normalize(device.name_by_user) || normalize(device.name) || normalize(device.model),
      label: buildDeviceLabel(device, type),
      model: normalize(device.model),
      type,
    });
  }

  results.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );
  return { devices: results, retryAt };
}

// ─────────────────────────────────────────────────
// Warning helper for editor
// ─────────────────────────────────────────────────

const PORT_WARNING_TYPES = {
  port_control: "port_switch",
  poe_control: "poe_switch",
  poe_power: "poe_power",
  link_speed: "link_speed",
  port_rx: "rx_tx",
  port_tx: "rx_tx",
  power_cycle: "power_cycle",
};

function classifyRelevantEntityType(entity) {
  if (parseUnifiOutletUniqueId(entity.unique_id)) return null;
  const port = parseUnifiPortUniqueId(entity.unique_id);
  if (port) return PORT_WARNING_TYPES[port.feature];

  const headerTelemetryType = classifyHeaderTelemetryWarningType(entity);
  if (headerTelemetryType) return headerTelemetryType;

  const id = lower(entity.entity_id);
  const eid = entity.entity_id || "";
  const tk = lower(entity.translation_key || "");
  const dc = lower(entity.device_class || "");
  const odc = lower(entity.original_device_class || "");

  if (eid.startsWith("button.") && (id.includes("power_cycle") || tk === "power_cycle")) {
    return "power_cycle";
  }
  if (eid.startsWith("switch.") && hasIndexedPortId(id) && id.endsWith("_poe")) {
    return "poe_switch";
  }
  if (eid.startsWith("switch.") && hasIndexedPortId(id)) {
    return "port_switch";
  }
  if (
    eid.startsWith("sensor.") &&
    (
      id.includes("_poe_power") ||
      (id.includes("_poe") && id.includes("power")) ||
      id.includes("power_draw") ||
      id.includes("power_consumption") ||
      id.includes("consumption") ||
      tk === "poe_power" ||
      tk === "port_poe_power" ||
      tk === "poe_power_consumption" ||
      dc === "power" ||
      odc === "power"
    )
  ) {
    return "poe_power";
  }
  if (
    eid.startsWith("sensor.") &&
    (
      id.endsWith("_rx") ||
      id.endsWith("_tx") ||
      id.includes("_rx_") ||
      id.includes("_tx_") ||
      id.includes("throughput") ||
      id.includes("bandwidth") ||
      id.includes("download") ||
      id.includes("upload") ||
      tk === "port_bandwidth_rx" ||
      tk === "port_bandwidth_tx" ||
      tk === "rx" ||
      tk === "tx"
    )
  ) {
    return "rx_tx";
  }
  if (
    eid.startsWith("sensor.") &&
    (
      id.includes("link_speed") ||
      id.includes("ethernet_speed") ||
      id.includes("negotiated_speed") ||
      id.endsWith("_speed") ||
      tk === "port_link_speed" ||
      tk === "link_speed"
    )
  ) {
    return "link_speed";
  }
  if (
    eid.startsWith("binary_sensor.") &&
    (id.includes("_port_") || id.includes("_link") || tk === "port_link")
  ) {
    return "link";
  }

  return null;
}

export async function getRelevantEntityWarningsForDevice(hass, deviceId) {
  const { devices, allEntitiesByDevice, childrenByParent } = await getAllData(hass);
  if (!devices.some((device) => device.id === deviceId)) return null;

  const allForDevice = getDeviceEntities(deviceId, allEntitiesByDevice, childrenByParent);

  const disabled = {
    port_switch: [],
    poe_switch: [],
    poe_power: [],
    link_speed: [],
    rx_tx: [],
    power_cycle: [],
    link: [],
    header_cpu: [],
    header_memory: [],
    header_cpu_temperature: [],
    header_temperature: [],
  };
  const hidden = {
    port_switch: [],
    poe_switch: [],
    poe_power: [],
    link_speed: [],
    rx_tx: [],
    power_cycle: [],
    link: [],
    header_cpu: [],
    header_memory: [],
    header_cpu_temperature: [],
    header_temperature: [],
  };

  for (const entity of allForDevice) {
    const type = classifyRelevantEntityType(entity);
    if (!type) continue;

    if (entity.disabled_by) disabled[type]?.push(entity.entity_id);
    else if (entity.hidden_by) hidden[type]?.push(entity.entity_id);
  }

  const disabledCount = Object.values(disabled).flat().length;
  const hiddenCount = Object.values(hidden).flat().length;

  if (disabledCount === 0 && hiddenCount === 0) return null;
  return { disabled, hidden, disabledCount, hiddenCount };
}

// Alias, falls irgendwo noch der andere Name verwendet wird
export const getDeviceWarningInfo = getRelevantEntityWarningsForDevice;

// ─────────────────────────────────────────────────
// Port discovery
// ─────────────────────────────────────────────────

function extractPortNumber(entity, interfacePorts) {
  const parsedUid = parseUnifiPortUniqueId(entity?.unique_id);
  if (parsedUid?.port) return parsedUid.port;
  const interfacePort = interfacePorts?.[parsedUid?.interfaceName];
  if (Number.isInteger(interfacePort)) return interfacePort;

  const uid = normalize(entity.unique_id);
  const uidMatch = findIndexedPortIdMatch(uid) || uid.match(/-(\d+)-[a-z]/i);

  if (uidMatch) return parseInt(uidMatch[1], 10);

  const eid = lower(entity.entity_id);
  const eidMatch = findIndexedPortIdMatch(eid);
  if (eidMatch) return parseInt(eidMatch[1], 10);

  const originalNameMatch = (entity.child_device_name || entity.original_name || "").match(/\bport\s+(\d+)\b/i);
  if (originalNameMatch) return parseInt(originalNameMatch[1], 10);

  const nameMatch = (entity.name || "").match(/\bport\s+(\d+)\b/i);
  if (nameMatch) return parseInt(nameMatch[1], 10);

  return null;
}

function classifyPortEntity(entity, isSpecial = false) {
  const id = lower(entity.entity_id);
  const eid = entity.entity_id || "";
  const hasPortLikeId = hasIndexedPortId(id);
  const portInfo = parseUnifiPortUniqueId(entity.unique_id);
  const tk = lower(entity.translation_key || "");
  const dc = lower(entity.device_class || "");
  const odc = lower(entity.original_device_class || "");

  if (eid.startsWith("button.") && portInfo?.feature === "power_cycle") {
    return "power_cycle_entity";
  }
  if (eid.startsWith("switch.") && portInfo?.feature === "poe_control") {
    return "poe_switch_entity";
  }
  if (eid.startsWith("switch.") && portInfo?.feature === "port_control") {
    return "port_switch_entity";
  }
  if (eid.startsWith("sensor.") && portInfo?.feature === "port_rx") return "rx_entity";
  if (eid.startsWith("sensor.") && portInfo?.feature === "port_tx") return "tx_entity";
  if (eid.startsWith("sensor.") && portInfo?.feature === "link_speed") return "speed_entity";
  if (eid.startsWith("sensor.") && portInfo?.feature === "poe_power") return "poe_power_entity";

  if (
    eid.startsWith("button.") &&
    (id.includes("power_cycle") || tk === "power_cycle" || id.includes("_restart") || id.includes("_reboot"))
  ) {
    return "power_cycle_entity";
  }

  // Translation keys are stable even when users rename port entities.
  if (eid.startsWith("sensor.")) {
    if (tk === "port_bandwidth_rx" || tk === "rx") return "rx_entity";
    if (tk === "port_bandwidth_tx" || tk === "tx") return "tx_entity";
    if (tk === "port_link_speed" || tk === "link_speed") return "speed_entity";
    if (
      tk === "poe_power" ||
      tk === "port_poe_power" ||
      tk === "poe_power_consumption"
    ) {
      return "poe_power_entity";
    }
  }

  if (eid.startsWith("switch.") && hasPortLikeId && id.endsWith("_poe")) {
    return "poe_switch_entity";
  }

  if (eid.startsWith("switch.") && (hasPortLikeId || isSpecial)) {
    return "port_switch_entity";
  }

  if (eid.startsWith("binary_sensor.")) {
    if (hasPortLikeId) return "link_entity";
    if (
      isSpecial &&
      (
        id.includes("_wan") ||
        id.includes("_sfp") ||
        id.includes("_uplink") ||
        id.includes("_connected") ||
        id.includes("_link") ||
        tk === "port_link"
      )
    ) {
      return "link_entity";
    }
  }

  if (eid.startsWith("sensor.")) {
    if (hasPortLikeId) {
      if (
        id.endsWith("_rx") ||
        id.includes("_rx_") ||
        id.includes("download") ||
        tk === "port_bandwidth_rx" ||
        tk === "rx"
      ) {
        return "rx_entity";
      }

      if (
        id.endsWith("_tx") ||
        id.includes("_tx_") ||
        id.includes("upload") ||
        tk === "port_bandwidth_tx" ||
        tk === "tx"
      ) {
        return "tx_entity";
      }

      if (
        id.includes("link_speed") ||
        id.includes("ethernet_speed") ||
        id.includes("negotiated_speed") ||
        id.endsWith("_speed") ||
        tk === "port_link_speed" ||
        tk === "link_speed"
      ) {
        return "speed_entity";
      }

      if (
        id.includes("_poe_power") ||
        (id.includes("_poe") && id.includes("power")) ||
        id.includes("power_draw") ||
        id.includes("power_consumption") ||
        id.includes("consumption") ||
        tk === "poe_power" ||
        tk === "port_poe_power" ||
        tk === "poe_power_consumption" ||
        dc === "power" ||
        odc === "power"
      ) {
        return "poe_power_entity";
      }
    }

    if (
      isSpecial &&
      (id.includes("_wan") || id.includes("_sfp") || id.includes("_uplink"))
    ) {
      if (
        id.includes("download") ||
        id.includes("_rx") ||
        tk === "port_bandwidth_rx" ||
        tk === "rx"
      ) {
        return "rx_entity";
      }

      if (
        id.includes("upload") ||
        id.includes("_tx") ||
        tk === "port_bandwidth_tx" ||
        tk === "tx"
      ) {
        return "tx_entity";
      }

      if (
        id.includes("link_speed") ||
        id.includes("ethernet_speed") ||
        id.includes("negotiated_speed") ||
        id.endsWith("_speed") ||
        tk === "port_link_speed" ||
        tk === "link_speed"
      ) {
        return "speed_entity";
      }

      if (
        id.includes("_poe_power") ||
        (id.includes("_poe") && id.includes("power")) ||
        id.includes("power_draw") ||
        id.includes("power_consumption") ||
        id.includes("consumption") ||
        tk === "poe_power" ||
        tk === "port_poe_power" ||
        tk === "poe_power_consumption" ||
        dc === "power" ||
        odc === "power"
      ) {
        return "poe_power_entity";
      }
    }
  }

  return null;
}

function ensurePort(map, port) {
  if (!map.has(port)) {
    map.set(port, {
      key: `port-${port}`,
      port,
      label: String(port),
      kind: "numbered",
      link_entity: null,
      speed_entity: null,
      poe_switch_entity: null,
      poe_power_entity: null,
      port_switch_entity: null,
      power_cycle_entity: null,
      rx_entity: null,
      tx_entity: null,
      port_label: null,
      raw_entities: [],
    });
  }
  return map.get(port);
}

function detectSpecialPortKey(entity) {
  const id = lower(entity.entity_id);
  const tk = entity.translation_key || "";
  const text = lower([entity.entity_id, entity.translation_key, entity.original_name, entity.name].filter(Boolean).join(" "));

  if (id.includes("_wan2") || id.endsWith("wan2") || tk.includes("wan2")) {
    return { key: "wan2", label: "WAN 2" };
  }
  if (id.includes("_wan_") || id.endsWith("_wan") || tk.includes("wan")) {
    return { key: "wan", label: "WAN" };
  }

  const qsfpMatch = id.match(/_qsfp(?:28)?[_+]?(\d+)[_-]/) || tk.match(/qsfp(?:28)?[_+]?(\d+)/);
  if (qsfpMatch) return { key: `qsfp28_${qsfpMatch[1]}`, label: `QSFP28 ${qsfpMatch[1]}` };
  if (id.includes("_qsfp") || tk.includes("qsfp")) return { key: "qsfp28_1", label: "QSFP28" };

  const sfp28Match = id.match(/_sfp28[_+]?(\d+)[_-]/) || tk.match(/sfp28[_+]?(\d+)/);
  if (sfp28Match) return { key: `sfp28_${sfp28Match[1]}`, label: `SFP28 ${sfp28Match[1]}` };
  if (id.includes("_sfp28") || tk.includes("sfp28")) return { key: "sfp28_1", label: "SFP28" };

  const looksSfpPlus =
    text.includes("sfp+") ||
    text.includes("sfp plus") ||
    text.includes("sfpplus") ||
    tk.includes("sfp_plus") ||
    id.includes("sfpplus");

  const sfpMatch = id.match(/_sfp[_+]?(\d+)[_-]/) || tk.match(/sfp[_+]?(\d+)/);
  if (sfpMatch) {
    return { key: `sfp_${sfpMatch[1]}`, label: `${looksSfpPlus ? "SFP+" : "SFP"} ${sfpMatch[1]}` };
  }
  if (id.includes("_sfp") || id.includes("sfp+")) return { key: "sfp_1", label: looksSfpPlus ? "SFP+" : "SFP" };

  if (id.includes("_uplink") || tk.includes("uplink")) {
    return { key: "uplink", label: "Uplink" };
  }

  return null;
}

function ensureSpecialPort(map, key, label) {
  if (!map.has(key)) {
    map.set(key, {
      key,
      physical_key: key,
      port: null,
      label,
      kind: "special",
      link_entity: null,
      speed_entity: null,
      poe_switch_entity: null,
      poe_power_entity: null,
      port_switch_entity: null,
      power_cycle_entity: null,
      rx_entity: null,
      tx_entity: null,
      raw_entities: [],
      port_label: null,
    });
  }
  return map.get(key);
}

function extractPortLabel(entity) {
  const childName = normalize(entity.child_device_name);
  if (childName) return /^port \d+$/i.test(childName) ? null : childName;

  const isLabelSource =
    (entity.entity_id?.startsWith("button.") && lower(entity.entity_id).includes("power_cycle")) ||
    (entity.entity_id?.startsWith("sensor.") && lower(entity.entity_id).includes("_link_speed")) ||
    (entity.entity_id?.startsWith("sensor.") && lower(entity.entity_id).includes("_poe_power"));

  if (!isLabelSource) return null;

  const translatedPortName = normalize(entity.translation_placeholders?.port_name || "");
  if (translatedPortName) return translatedPortName;

  const name = normalize(entity.original_name || entity.name || "");
  if (!name) return null;

  let stripped = name;
  const metricSuffixes = [
    // English and the languages supported by the card. These are HA entity
    // metric labels, not card UI translations, and must never become part of
    // the discovered physical port name.
    / power cycle$/i,
    / aus- und wieder einschalten$/i,
    / stroomcyclus$/i,
    / cycle d['’]alimentation$/i,
    / ciclo de energía$/i,
    / spegnimento e riaccensione$/i,
    / strömcykel$/i,
    / strømcyklus$/i,
    / strømsyklus$/i,
    / virrankatkaisu$/i,
    / cykl zasilania$/i,
    / restart napájení$/i,
    / link speed$/i,
    / poe power$/i,
    / verbindungsgeschwindigkeit$/i,
    / poe[- ]leistung$/i,
    / verbindingssnelheid$/i,
    / poe[- ]vermogen$/i,
    / vitesse (?:de (?:la )?)?(?:liaison|connexion)$/i,
    / puissance poe$/i,
    / velocidad (?:de|del) (?:enlace|vínculo)$/i,
    / potencia poe$/i,
    / velocità (?:del )?(?:collegamento|link)$/i,
    / potenza poe$/i,
    / länkhastighet$/i,
    / poe[- ]effekt$/i,
    / linkhastighed$/i,
    / poe[- ]strøm$/i,
    / linkhastighet$/i,
    / linkkinopeus$/i,
    / poe[- ]teho$/i,
    / prędkość (?:łącza|połączenia)$/i,
    / moc poe$/i,
    / rychlost (?:linky|připojení)$/i,
    / napájení poe$/i,
  ];
  for (const suffix of metricSuffixes) {
    const c = name.replace(suffix, "").trim();
    if (c.length < name.length) {
      stripped = c;
      break;
    }
  }

  if (!stripped || /^(rx|tx|poe|link|uplink|downlink|sfp|wan|lan)$/i.test(stripped)) {
    return null;
  }
  return stripped;
}

export function discoverPorts(entities, interfacePorts) {
  const ports = new Map();

  for (const entity of entities || []) {
    if (parseUnifiOutletUniqueId(entity.unique_id)) continue;
    const port = extractPortNumber(entity, interfacePorts);
    if (!port) continue;

    const row = ensurePort(ports, port);
    row.raw_entities.push(entity.entity_id);

    const type = classifyPortEntity(entity);
    if (type && !row[type]) row[type] = entity.entity_id;

    if (!row.port_label) {
      const label = extractPortLabel(entity);
      if (label) row.port_label = label;
    }
  }

  return Array.from(ports.values()).sort((a, b) => a.port - b.port);
}

export function discoverSpecialPorts(entities, interfacePorts) {
  const specials = new Map();

  for (const entity of entities || []) {
    if (parseUnifiOutletUniqueId(entity.unique_id)) continue;
    if (extractPortNumber(entity, interfacePorts)) continue;

    const special = detectSpecialPortKey(entity);
    if (!special) continue;

    const row = ensureSpecialPort(specials, special.key, special.label);
    row.raw_entities.push(entity.entity_id);

    const type = classifyPortEntity(entity, true);
    if (type && !row[type]) row[type] = entity.entity_id;
  }

  return Array.from(specials.values());
}

function portHasPoe(portNumber, layout) {
  const r = layout?.poePortRange;
  if (!r) return false;
  return portNumber >= r[0] && portNumber <= r[1];
}

export function allowsPoeOutput(layout, portNumber) {
  return !hasKnownPoeRange(layout) || portHasPoe(portNumber, layout);
}

function stripPoeEntities(port) {
  return {
    ...port,
    poe_switch_entity: null,
    poe_power_entity: null,
    power_cycle_entity: null,
  };
}

function hasKnownPoeRange(layout) {
  return (
    Array.isArray(layout?.poePortRange) &&
    layout.poePortRange.length === 2 &&
    Number.isInteger(layout.poePortRange[0]) &&
    Number.isInteger(layout.poePortRange[1])
  );
}

export function mergePortsWithLayout(layout, discoveredPorts) {
  const byPort = new Map(discoveredPorts.map((p) => [p.port, p]));
  const layoutPorts = (layout?.rows || []).flat();

  const specialPortNumbers = new Set(
    (layout?.specialSlots || []).map((s) => s.port).filter((p) => p != null)
  );
  const specialApiPortNumbers = new Set(
    (layout?.specialSlots || []).map((s) => s.apiPort ?? s.port)
  );

  const merged = [];

  for (const portNumber of layoutPorts) {
    if (specialPortNumbers.has(portNumber)) continue;

    const discovered = byPort.get(portNumber);

    const port = discovered || {
      key: `port-${portNumber}`,
      port: portNumber,
      label: String(portNumber),
      kind: "numbered",
      link_entity: null,
      speed_entity: null,
      poe_switch_entity: null,
      poe_power_entity: null,
      port_switch_entity: null,
      power_cycle_entity: null,
      rx_entity: null,
      tx_entity: null,
      raw_entities: [],
      port_label: null,
    };

    merged.push(allowsPoeOutput(layout, portNumber) ? port : stripPoeEntities(port));
  }

  for (const port of discoveredPorts) {
    if (
      !layout?.preserveDeclaredRows &&
      !layoutPorts.includes(port.port) &&
      !specialPortNumbers.has(port.port) &&
      !specialApiPortNumbers.has(port.port)
    ) {
      merged.push(port);
    }
  }

  return merged.sort((a, b) => (a.port ?? 999) - (b.port ?? 999));
}

export function mergeSpecialsWithLayout(layout, discoveredSpecials, discoveredPorts = []) {
  const byKey = new Map(discoveredSpecials.map((s) => [s.key, s]));
  const byPort = new Map(discoveredPorts.map((p) => [p.port, p]));
  const layoutSpecials = layout?.specialSlots || [];

  const applyPoeCapabilities = (slot, port) =>
    allowsPoeOutput(layout, slot.port ?? port.port) ? port : stripPoeEntities(port);

  const merged = layoutSpecials.map((slot) => {
    const discoveryPort = slot.apiPort ?? slot.port;
    if (discoveryPort != null) {
      const portData = byPort.get(discoveryPort);
      if (portData) {
        return applyPoeCapabilities(slot, {
          ...portData,
          key: slot.key,
          physical_key: slot.key,
          label: slot.label,
          media: slot.media ?? portData.media,
          row: slot.row,
          kind: "special",
          port: slot.port ?? portData.port,
        });
      }
    }

    const keyData = byKey.get(slot.key);
    if (keyData) {
      return applyPoeCapabilities(slot, {
        ...keyData,
        key: slot.key,
        physical_key: slot.key,
        label: slot.label,
        media: slot.media ?? keyData.media,
        row: slot.row,
        kind: "special",
        port: slot.port ?? keyData.port ?? null,
      });
    }

    return {
      key: slot.key,
      physical_key: slot.key,
      port: slot.port ?? null,
      label: slot.label,
      media: slot.media,
      row: slot.row,
      kind: "special",
      link_entity: null,
      speed_entity: null,
      poe_switch_entity: null,
      poe_power_entity: null,
      port_switch_entity: null,
      power_cycle_entity: null,
      rx_entity: null,
      tx_entity: null,
      raw_entities: [],
      port_label: null,
    };
  });

  return merged;
}

// ─────────────────────────────────────────────────
// WAN / WAN2 overrides
// ─────────────────────────────────────────────────

function cloneSlot(slot) {
  return {
    ...slot,
    raw_entities: Array.isArray(slot?.raw_entities) ? [...slot.raw_entities] : [],
  };
}

function emptyNumberedPort(portNumber) {
  return {
    key: `port-${portNumber}`,
    port: portNumber,
    label: String(portNumber),
    kind: "numbered",
    link_entity: null,
    speed_entity: null,
    poe_switch_entity: null,
    poe_power_entity: null,
    port_switch_entity: null,
    power_cycle_entity: null,
    rx_entity: null,
    tx_entity: null,
    raw_entities: [],
    port_label: null,
  };
}

function emptySpecialPort(key, label, port = null) {
  return {
    key,
    physical_key: key,
    port,
    label,
    kind: "special",
    link_entity: null,
    speed_entity: null,
    poe_switch_entity: null,
    poe_power_entity: null,
    port_switch_entity: null,
    power_cycle_entity: null,
    rx_entity: null,
    tx_entity: null,
    raw_entities: [],
    port_label: null,
  };
}

function resolveGatewaySelection(selection, roleKey, layout, specialsByKey) {
  const normalized = String(selection || "auto");

  if (normalized === "none") return null;

  if (!selection || normalized === "auto") {
    const def = (layout?.specialSlots || []).find((s) => s.key === roleKey);
    if (!def) return null;

    if (def.port != null) {
      return {
        type: "port",
        port: def.port,
        key: def.key,
        label: def.label,
      };
    }

    return {
      type: "special",
      key: def.key,
      label: def.label,
    };
  }

  if (normalized.startsWith("port_")) {
    const port = parseInt(normalized.replace(/^port_/, ""), 10);
    if (!Number.isInteger(port)) return null;

    return {
      type: "port",
      port,
      key: roleKey,
      label: roleKey === "wan2" ? "WAN 2" : "WAN",
    };
  }

  const specialLayout = (layout?.specialSlots || []).find((s) => s.key === normalized);
  if (specialLayout?.port != null) {
    return {
      type: "port",
      port: specialLayout.port,
      key: specialLayout.key,
      label: specialLayout.label,
    };
  }

  const specialData = specialsByKey.get(normalized);
  if (specialData) {
    if (specialData.port != null) {
      return {
        type: "port",
        port: specialData.port,
        key: normalized,
        label: specialData.label,
      };
    }

    return {
      type: "special",
      key: normalized,
      label: specialData.label,
    };
  }

  return null;
}

function makeSpecialFromPhysical(roleKey, physical) {
  return {
    ...cloneSlot(physical),
    key: roleKey,
    physical_key: physical?.physical_key || physical?.key || roleKey,
    label: roleKey === "wan2" ? "WAN 2" : "WAN",
    kind: "special",
  };
}

function makeNumberedFromPhysical(portNumber, physical, layout) {
  const hasPoe = portHasPoe(portNumber, layout);
  const base = physical ? cloneSlot(physical) : emptyNumberedPort(portNumber);

  const numbered = {
    ...base,
    key: `port-${portNumber}`,
    port: portNumber,
    label: String(portNumber),
    kind: "numbered",
  };

  return hasPoe ? numbered : stripPoeEntities(numbered);
}

export function applyGatewayPortOverrides(config, specials, numbered, layout) {
  const wanPort = config?.wan_port;
  const wan2Port = config?.wan2_port;

  const normalizedWan = String(wanPort || "auto");
  const normalizedWan2 = String(wan2Port || "auto");

  if (
    (!wanPort || normalizedWan === "auto") &&
    (!wan2Port || normalizedWan2 === "auto")
  ) {
    return { specials, numbered };
  }

  const originalSpecials = (specials || []).map(cloneSlot);
  const originalNumbered = (numbered || []).map(cloneSlot);

  const specialsByKey = new Map(originalSpecials.map((s) => [s.key, s]));
  const physicalByPort = new Map();

  for (const slot of [...originalSpecials, ...originalNumbered]) {
    if (Number.isInteger(slot?.port) && !physicalByPort.has(slot.port)) {
      physicalByPort.set(slot.port, cloneSlot(slot));
    }
  }

  const wanSel = resolveGatewaySelection(wanPort, "wan", layout, specialsByKey);
  const wan2Sel = resolveGatewaySelection(wan2Port, "wan2", layout, specialsByKey);

  const roleAssignments = new Map();
  if (wanSel) roleAssignments.set("wan", wanSel);

  if (wan2Sel) {
    const samePort =
      wanSel?.type === "port" &&
      wan2Sel?.type === "port" &&
      wanSel.port === wan2Sel.port;

    const sameSpecial =
      wanSel?.type === "special" &&
      wan2Sel?.type === "special" &&
      wanSel.key === wan2Sel.key;

    if (!samePort && !sameSpecial) {
      roleAssignments.set("wan2", wan2Sel);
    }
  }

  const assignedPorts = new Set(
    Array.from(roleAssignments.values())
      .filter((s) => s?.type === "port")
      .map((s) => s.port)
  );

  const assignedSpecialKeys = new Set(
    Array.from(roleAssignments.values())
      .filter((s) => s?.type === "special")
      .map((s) => s.key)
  );

  const newSpecials = [];

  for (const roleKey of ["wan", "wan2"]) {
    const sel = roleAssignments.get(roleKey);
    if (!sel) continue;

    if (sel.type === "port") {
      const physicalByPortSlot = physicalByPort.get(sel.port);
      const physicalByKeySlot = sel.key ? specialsByKey.get(sel.key) : null;
      const physical = physicalByPortSlot || physicalByKeySlot || emptyNumberedPort(sel.port);
      newSpecials.push(makeSpecialFromPhysical(roleKey, physical));
    } else {
      const specialData =
        specialsByKey.get(sel.key) ||
        emptySpecialPort(roleKey, roleKey === "wan2" ? "WAN 2" : "WAN");

      newSpecials.push({
        ...cloneSlot(specialData),
        key: roleKey,
        physical_key: specialData?.physical_key || specialData?.key || roleKey,
        label: roleKey === "wan2" ? "WAN 2" : "WAN",
        kind: "special",
      });
    }
  }

  for (const slot of originalSpecials) {
    if (slot.key === "wan" || slot.key === "wan2") continue;

    if (Number.isInteger(slot.port) && assignedPorts.has(slot.port)) continue;
    if (!Number.isInteger(slot.port) && assignedSpecialKeys.has(slot.key)) continue;

    newSpecials.push(cloneSlot(slot));
  }

  const newNumbered = [];

  for (const slot of originalNumbered) {
    if (assignedPorts.has(slot.port)) continue;
    newNumbered.push(makeNumberedFromPhysical(slot.port, slot, layout));
  }

  for (const slot of originalSpecials) {
    if (!Number.isInteger(slot.port)) continue;
    if (assignedPorts.has(slot.port)) continue;
    if (slot.key === "wan" || slot.key === "wan2") {
      newNumbered.push(makeNumberedFromPhysical(slot.port, slot, layout));
    }
  }

  const seen = new Set();
  const deduped = [];
  for (const port of newNumbered.sort((a, b) => (a.port ?? 999) - (b.port ?? 999))) {
    if (!Number.isInteger(port.port)) continue;
    if (seen.has(port.port)) continue;
    seen.add(port.port);
    deduped.push(port);
  }

  return { specials: newSpecials, numbered: deduped };
}

export function applyWanPortOverride(wanPort, specials, numbered, layout) {
  return applyGatewayPortOverrides({ wan_port: wanPort }, specials, numbered, layout);
}

// Optional helper for older editor variants
export function getGatewayPortChoices(hassOrLayout, maybeDeviceId) {
  const layout =
    maybeDeviceId === undefined
      ? hassOrLayout
      : null;

  if (!layout) return [];

  const out = [];
  for (const slot of layout.specialSlots || []) {
    out.push({
      value: slot.key,
      label: slot.label,
      port: slot.port ?? null,
    });
  }

  for (const port of (layout.rows || []).flat()) {
    out.push({
      value: `port_${port}`,
      label: `Port ${port}`,
      port,
    });
  }

  return out;
}

// ─────────────────────────────────────────────────
// Full device context
// ─────────────────────────────────────────────────

const PORT_TRANSLATION_KEYS = new Set([
  "port_bandwidth_rx",
  "port_bandwidth_tx",
  "port_link_speed",
  "poe",
  "poe_power",
  "poe_port_control",
]);

function filterPortsByLayout(discoveredPorts, layout) {
  const layoutRows = (layout?.rows || []).flat();
  const specialPorts = (layout?.specialSlots || [])
    .map((slot) => slot?.apiPort ?? slot?.port)
    .filter((port) => Number.isInteger(port));

  const allowed = new Set([...layoutRows, ...specialPorts]);

  if (!allowed.size) return discoveredPorts;
  return discoveredPorts.filter((port) => allowed.has(port.port));
}

async function buildDeviceContext(hass, deviceId, cardConfig, registry) {
  const isFakeDevice = String(deviceId).startsWith("fake:");
  if (cardConfig?.fake_device === true && !isFakeDevice) return null;

  if (isFakeDevice) {
    if (cardConfig?.fake_device !== true) return null;
    const modelKey = String(deviceId).slice(5);
    const model = MODEL_REGISTRY[modelKey];
    if (!model) return null;

    let layout = getDeviceLayout({ model: modelKey });
    const configuredPortsPerRow = Number.parseInt(cardConfig?.ports_per_row, 10);
    if (Number.isFinite(configuredPortsPerRow) && configuredPortsPerRow > 0) {
      layout = applyPortsPerRowOverride(layout, configuredPortsPerRow);
    }

    const device = {
      id: deviceId,
      name: model.displayModel,
      model_id: modelKey,
      model: model.displayModel,
      manufacturer: "Ubiquiti",
    };

    return {
      device,
      identity: buildNormalizedDeviceIdentity(device),
      capabilities: {},
      entities: [],
      type: model.kind,
      layout,
      specialPorts: mergeSpecialsWithLayout(layout, [], []),
      numberedPorts: mergePortsWithLayout(layout, []),
      name: model.displayModel,
      model: model.displayModel,
      manufacturer: "Ubiquiti",
      firmware: "",
      online_entity: null,
      led_switch_entity: null,
      led_color_entity: null,
      uptime_entity: null,
      clients_entity: null,
      ap_status_entity: null,
      ap_uplink: null,
      reboot_entity: null,
      cpu_utilization_entity: null,
      cpu_temperature_entity: null,
      memory_utilization_entity: null,
      temperature_entity: null,
      outlet_entities: Array.from({ length: model.outletCount || 0 }, (_, index) => {
        const usb = model.previewUsbOutlets?.includes(index + 1);
        const powerDevice = model.kind === "power_distribution";
        const metered = !powerDevice || (model.previewMetering !== false && !usb);
        const powerIndex = powerDevice ? index - (model.previewUsbOutlets?.length || 0) : index;
        return {
          index: index + 1,
          entity_id: null,
          label: usb ? model.previewUsbGroup ? "USB Outlets" : `USB Outlet ${index + 1}` : `Outlet ${index + 1}`,
          preview_state: powerDevice && model.previewMetering !== false
            ? (usb ? index % 2 === 0 : powerIndex < 4) ? "on" : "off"
            : index < 4 ? "on" : "off",
          preview_power: metered ? [120, 85, 45, 30][powerIndex] || 0 : null,
        };
      }),
      preview_ups: model.kind === "ups" ? {
        battery_level: 76, battery_runtime: 1080, power_budget: 1000, power_consumption: 280,
      } : null,
      preview_power: model.kind === "power_distribution" && model.previewMetering !== false
        ? { power_budget: 1875 } : null,
      fake_device: true,
    };
  }

  const { devices, entitiesByDevice, allEntitiesByDevice, childrenByParent, configEntries } = registry;
  const unifiEntryIds = extractUnifiEntryIds(configEntries);

  const device = devices.find((d) => d.id === deviceId);
  if (!device) return null;

  const allEntities = getDeviceEntities(deviceId, allEntitiesByDevice, childrenByParent);
  if (!isUnifiDevice(device, unifiEntryIds, allEntities)) return null;

  const identity = buildNormalizedDeviceIdentity(device);
  const capabilities = buildDeviceCapabilities(allEntities, identity);
  const type = classifyDeviceType(identity, capabilities, allEntities, device);
  if (!["switch", "gateway", "access_point", "ups", "power_distribution"].includes(type)) return null;

  let entities = allEntities.filter((entity) => !entity.disabled_by && !entity.hidden_by);
  const needsUID = entities.filter(
    (e) =>
      !e.unique_id &&
      e.translation_key &&
      PORT_TRANSLATION_KEYS.has(e.translation_key) &&
      (!hasIndexedPortId(e.entity_id) || /(?:^|[_-])q?sfp[_+]?\d+(?:[_-]|$)/i.test(lower(e.entity_id))) &&
      !/\bport\s+\d+\b/i.test(e.original_name || "")
  );

  if (needsUID.length > 0) {
    const details = await Promise.all(
      needsUID.map((e) =>
        safeCallWS(
          hass,
          { type: "config/entity_registry/get", entity_id: e.entity_id },
          null
        )
      )
    );

    const uidMap = new Map(
      details
        .filter(Boolean)
        .filter((d) => d.unique_id)
        .map((d) => [d.entity_id, d.unique_id])
    );

    if (uidMap.size > 0) {
      entities = entities.map((e) =>
        uidMap.has(e.entity_id) ? { ...e, unique_id: uidMap.get(e.entity_id) } : e
      );
    }
  }

  const interfacePorts = MODEL_REGISTRY[resolveModelKey(device)]?.interfacePorts;
  const discoveredPortsRaw = discoverPorts(entities, interfacePorts);
  let layout = getDeviceLayout(device, discoveredPortsRaw);
  const configuredPortsPerRow = Number.parseInt(cardConfig?.ports_per_row, 10);
  const hasConfiguredPortsPerRow = Number.isFinite(configuredPortsPerRow) && configuredPortsPerRow > 0;

  if (hasConfiguredPortsPerRow) {
    layout = applyPortsPerRowOverride(layout, configuredPortsPerRow);
  } else if (type === "switch" && !(layout?.rows?.length > 1)) {
    // A model that declares more than one row has described its own front panel;
    // keep that grouping. Single-row layouts are the generic fallback and still
    // get the 8-per-row default. Rows too wide for the card are repacked later
    // by _buildEffectiveRows().
    layout = applyPortsPerRowOverride(layout, 8);
  }

  // Fixed panels and API mappings must retain ports with no HA entities.
  const useDeclaredRows = layout?.preserveDeclaredRows || layout?.specialSlots?.some((slot) => slot.apiPort != null);
  if ((layout?.supportsIntegratedPorts || layout?.supportsApPortPanel) &&
      (!useDeclaredRows || hasConfiguredPortsPerRow)) {
    const portNumbers = useDeclaredRows
      ? layout.rows.flat()
      : discoveredPortsRaw.map((port) => port.port);

    const minimumPorts = layout?.supportsApPortPanel ? 2 : 1;
    if (portNumbers.length >= minimumPorts) {
      const portsPerRow = hasConfiguredPortsPerRow
        ? configuredPortsPerRow
        : portNumbers.length;
      const rows = [];
      for (let i = 0; i < portNumbers.length; i += portsPerRow) {
        rows.push(portNumbers.slice(i, i + portsPerRow));
      }

      layout = {
        ...layout,
        rows,
        portCount: useDeclaredRows ? layout.portCount : Math.max(...portNumbers),
      };
    }
  }

  const numberedPorts = filterPortsByLayout(discoveredPortsRaw, layout);
  const specialPorts = discoverSpecialPorts(entities, interfacePorts);
  const directEntities = entitiesByDevice.get(deviceId) || [];
  const telemetryEntities = (allEntitiesByDevice.get(deviceId) || []).filter((entity) => !entity.disabled_by);
  const telemetry = getDeviceTelemetry(telemetryEntities, hass);
  const deviceStats = getDeviceStatEntities(directEntities);
  const apUplink = type === "access_point"
    ? resolveAccessPointUplink(hass, directEntities, devices)
    : null;

  return {
    device,
    identity,
    capabilities,
    entities,
    all_entities: allEntities,
    telemetry_entities: telemetryEntities,
    type,
    layout,
    specialPorts,
    name: normalize(device.name_by_user) || normalize(device.name) || normalize(device.model),
    model: normalize(device.model),
    manufacturer: normalize(device.manufacturer),
    firmware: extractFirmware(device),
    online_entity: getDeviceOnlineEntity(directEntities),
    ...deviceStats,
    ap_uplink: apUplink,
    network_metrics: discoverNetworkMetrics(type, directEntities),
    reboot_entity: getDeviceRebootEntity(directEntities),
    ...telemetry,
    outlet_entities: getDeviceOutletEntities(allEntities, identity),
    numberedPorts,
  };
}

export async function getDeviceContext(hass, deviceId, cardConfig = null) {
  return (await loadDeviceContext(hass, deviceId, cardConfig)).context;
}

export async function loadDeviceContext(hass, deviceId, cardConfig = null) {
  if (!hass || !deviceId) return { context: null, retryAt: 0 };

  const cacheKey = getDeviceContextCacheKey(deviceId, cardConfig);
  const cacheStore = getContextCacheStore(_deviceContextCache, hass);
  const cached = cacheStore.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) return cached.result;

  const inflightStore = getContextCacheStore(_deviceContextInflight, hass);
  if (inflightStore.has(cacheKey)) return inflightStore.get(cacheKey);

  const promise = (async () => {
    const fake = cardConfig?.fake_device === true || String(deviceId).startsWith("fake:");
    const snapshot = fake ? null : await getRegistrySnapshot(hass);
    const context = await buildDeviceContext(hass, deviceId, cardConfig, snapshot?.data);
    const retryAt = snapshot?.retryAt ?? 0;
    const result = { context, retryAt };
    // Never let a partially resolved context hide a registry retry.
    if (context && !retryAt) {
      cacheStore.set(cacheKey, {
        expiresAt: snapshot?.expiresAt ?? Date.now() + DEVICE_CONTEXT_CACHE_TTL,
        result,
      });
    }
    return result;
  })();
  inflightStore.set(cacheKey, promise);

  try {
    return await promise;
  } finally {
    inflightStore.delete(cacheKey);
  }
}

// ─────────────────────────────────────────────────
// State helpers
// ─────────────────────────────────────────────────

export function stateObj(hass, entityId) {
  if (!entityId || !hass?.states) return null;
  return hass.states[entityId] ?? null;
}

export function stateValue(hass, entityId) {
  return stateObj(hass, entityId)?.state ?? null;
}

export function parseLinkSpeedMbit(hass, entityId) {
  const obj = stateObj(hass, entityId);
  const raw = obj?.state;
  if (raw == null || raw === "unavailable" || raw === "unknown") return null;

  const n = parseFloat(String(raw).replace(",", "."));
  if (!Number.isFinite(n)) return null;

  const unit = String(obj?.attributes?.unit_of_measurement || "").toLowerCase();
  if (unit.includes("gb")) return n * 1000;
  if (unit.includes("kb")) return n / 1000;
  return n;
}

export function isOn(hass, entityId) {
  const s = stateValue(hass, entityId);
  return s === "on" || s === "true" || s === "connected" || s === "up" || s === "active";
}

export function formatState(hass, entityId) {
  const obj = stateObj(hass, entityId);
  if (!obj) return "—";

  const val = obj.state;
  const unit = obj.attributes?.unit_of_measurement;
  if (!val || val === "unavailable" || val === "unknown") return "—";

  const num = parseFloat(String(val).replace(",", "."));
  if (!Number.isNaN(num)) return unit ? `${num.toFixed(2)} ${unit}` : String(num.toFixed(2));

  return val;
}

export function humanizeDurationSeconds(totalSeconds) {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours || days) parts.push(`${hours}h`);
  parts.push(`${minutes}m`);
  return parts.join(" ");
}

function looksLikeTimestamp(value) {
  return /^\d{4}-\d{2}-\d{2}(?:[T\s]|$)/.test(String(value || "").trim());
}

export function isUptimeTimestampState(obj) {
  if (!obj) return false;

  const deviceClass = String(obj.attributes?.device_class || "").toLowerCase().trim();
  const originalDeviceClass = String(obj.attributes?.original_device_class || "").toLowerCase().trim();
  const isUptimeTimestamp =
    deviceClass === "uptime" ||
    deviceClass === "timestamp" ||
    originalDeviceClass === "uptime" ||
    originalDeviceClass === "timestamp";
  if (!isUptimeTimestamp) return false;

  const rawState = String(obj.state ?? "").trim();
  return looksLikeTimestamp(rawState) && Number.isFinite(Date.parse(rawState));
}

export function formatUptimeState(hass, entityId, now = Date.now()) {
  const obj = stateObj(hass, entityId);
  if (!obj) return "—";

  const rawState = String(obj.state ?? "").trim();
  if (!rawState || rawState === "unavailable" || rawState === "unknown") return "—";

  if (isUptimeTimestampState(obj)) {
    const parsedMs = Date.parse(rawState);
    const nowMs = Number(now);
    if (Number.isFinite(parsedMs) && Number.isFinite(nowMs)) {
      return humanizeDurationSeconds((nowMs - parsedMs) / 1000);
    }
  }

  const raw = Number.parseFloat(rawState.replace(",", "."));
  if (!Number.isFinite(raw)) return formatState(hass, entityId);

  const unit = String(obj.attributes?.unit_of_measurement || "").toLowerCase().trim();
  if (["s", "sec", "second", "seconds"].includes(unit)) {
    return humanizeDurationSeconds(raw);
  }
  if (["min", "mins", "minute", "minutes"].includes(unit)) {
    return humanizeDurationSeconds(raw * 60);
  }
  if (["h", "hr", "hour", "hours"].includes(unit)) {
    return humanizeDurationSeconds(raw * 3600);
  }
  if (["d", "day", "days"].includes(unit)) {
    return humanizeDurationSeconds(raw * 86400);
  }

  return formatState(hass, entityId);
}

export function getPoeStatus(hass, port) {
  const sw = stateValue(hass, port.poe_switch_entity);
  const pwr = stateValue(hass, port.poe_power_entity);

  const powerNum = pwr != null ? parseFloat(String(pwr).replace(",", ".")) : NaN;
  const hasPowerDraw = !Number.isNaN(powerNum) && powerNum > 0;

  return {
    active: sw === "on" || sw === "true" || hasPowerDraw,
    power: pwr ?? null,
  };
}

export function trafficValue(hass, entityId) {
  const raw = stateValue(hass, entityId);
  if (raw == null || raw === "unavailable" || raw === "unknown") return 0;

  const num = parseFloat(String(raw).replace(",", "."));
  return Number.isFinite(num) ? num : 0;
}

export function hasTraffic(hass, port) {
  return trafficValue(hass, port?.rx_entity) > 0 || trafficValue(hass, port?.tx_entity) > 0;
}

function portObservedClientCount(hass, port) {
  const candidates = [
    port?.link_entity,
    port?.speed_entity,
    port?.port_switch_entity,
    port?.rx_entity,
    port?.tx_entity,
  ].filter(Boolean);

  const numericKeys = [
    "connected_clients",
    "client_count",
    "clients",
    "num_clients",
    "active_clients",
    "station_count",
  ];

  const listKeys = ["clients", "connected_clients", "client_list", "stations", "hosts"];
  let bestCount = 0;

  for (const entityId of candidates) {
    const attrs = stateObj(hass, entityId)?.attributes;
    if (!attrs || typeof attrs !== "object") continue;

    for (const key of numericKeys) {
      const num = Number.parseInt(attrs[key], 10);
      if (Number.isInteger(num) && num > bestCount) bestCount = num;
    }

    for (const key of listKeys) {
      const value = attrs[key];
      if (Array.isArray(value) && value.length > bestCount) bestCount = value.length;
    }
  }

  return bestCount;
}

export function getExplicitPortMedia(port) {
  const media = lower(port?.media || port?.media_type || "");
  if (["rj45", "sfp", "sfp_plus", "sfp28", "qsfp28"].includes(media)) return media;
  return null;
}

function isSfpSpecialPort(port) {
  if (port?.kind !== "special") return false;

  const media = getExplicitPortMedia(port);
  if (media === "rj45") return false;
  if (media) return media !== "rj45";

  const key = lower(port?.physical_key || port?.key || "");
  return key.startsWith("sfp_") || key.startsWith("sfp28_") || key.startsWith("qsfp28_");
}

/**
 * Returns true if the port is SFP-like, either by slot kind or by entity naming.
 * Catches cases like the UDMPRO where SFP ports are numbered but named "sfp_1" /
 * "sfp_2" in their entity IDs rather than being declared as special slots.
 */
export function isSfpLikePort(port) {
  const media = getExplicitPortMedia(port);
  if (media === "rj45") return false;
  if (media) return media !== "rj45";
  if (isSfpSpecialPort(port)) return true;
  const text = [
    port?.key,
    port?.physical_key,
    port?.label,
    port?.speed_entity,
    port?.rx_entity,
    port?.tx_entity,
    port?.link_entity,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return text.includes("sfp") || text.includes("10g");
}

export function isPortConnected(hass, port, { trustLowSpeedLink = false } = {}) {
  if (port.link_entity) {
    const s = lower(stateValue(hass, port.link_entity));
    if (["on", "true", "connected", "up", "active"].includes(s)) return true;
    if (["off", "false", "disconnected", "down", "inactive"].includes(s)) return false;
  }

  // --- BEGIN previous behavior (kept for easy rollback) ---
  // For WAN/SFP special slots, prefer live traffic over negotiated speed.
  // Some gateways report ghost speed on idle SFP ports even when no cable is active.
  // if (port?.kind === "special" && (port?.rx_entity || port?.tx_entity)) {
  //   return hasTraffic(hass, port);
  // }
  // --- END previous behavior ---

  // --- BEGIN new behavior for Issue #91 ---
  // Keep the ghost-speed protection for SFP/SFP28 special ports only.
  // However, if the integration exposes an explicit link or speed state,
  // trust those first so idle-but-linked SFP(+) ports still show correctly.
  if (
    isSfpSpecialPort(port) &&
    (port?.rx_entity || port?.tx_entity) &&
    !port?.link_entity &&
    !port?.speed_entity
  ) {
    return hasTraffic(hass, port);
  }
  // --- END new behavior for Issue #91 ---

  const speedMbit = parseLinkSpeedMbit(hass, port.speed_entity);
  if (speedMbit != null) {
    if (speedMbit > 0) {
      // RJ45 ghost-link guard:
      // Some setups report persistent 10 Mbit on idle/disconnected copper ports.
      // If no explicit link sensor exists and we have neither traffic, clients, nor PoE activity,
      // treat 10 Mbit as not connected to avoid false "up" LEDs.
      if (!trustLowSpeedLink && !isSfpLikePort(port) && !port?.link_entity && speedMbit <= 10) {
        const hasActiveTraffic = hasTraffic(hass, port);
        const clientCount = portObservedClientCount(hass, port);
        const poeActive = getPoeStatus(hass, port).active;
        if (!hasActiveTraffic && clientCount === 0 && !poeActive) return false;
      }
      // SFP ghost-link guard (extended): some gateways report rated speed on SFP
      // ports when the module is seated but no cable is connected. Use traffic
      // presence as the definitive test when an explicit link sensor is absent.
      if (isSfpLikePort(port) && !port?.link_entity && (port?.rx_entity || port?.tx_entity)) {
        if (!hasTraffic(hass, port)) return false;
      }
      return true;
    }
    if (speedMbit <= 0) return false;
  }

  const rx = stateValue(hass, port.rx_entity);
  const tx = stateValue(hass, port.tx_entity);

  const rxNum = rx != null ? parseFloat(String(rx).replace(",", ".")) : NaN;
  const txNum = tx != null ? parseFloat(String(tx).replace(",", ".")) : NaN;

  if ((!Number.isNaN(rxNum) && rxNum > 0) || (!Number.isNaN(txNum) && txNum > 0)) {
    return true;
  }

  return false;
}

export function getDefaultPort(ports, uplinkPorts, preference, isConnected) {
  if (!Array.isArray(ports) || !ports.length) return null;
  if (!preference) return ports[0];

  const uplinks = Array.isArray(uplinkPorts) ? uplinkPorts : [];
  if (preference === "auto") {
    return uplinks.find((port) => isConnected(port)) || uplinks[0] || ports[0];
  }

  return uplinks.find((port) => port?.key === preference) || ports[0];
}

export function getDefaultPortCandidates(deviceType, layout, uplinkPorts, numberedPorts) {
  if (
    deviceType === "access_point" &&
    (layout?.supportsIntegratedPorts === true || layout?.supportsApPortPanel === true)
  ) {
    const specials = Array.isArray(uplinkPorts) ? uplinkPorts : [];
    const numbered = Array.isArray(numberedPorts) ? numberedPorts : [];
    const candidates = [...specials, ...numbered];
    const uplinkPort = Number(layout?.apUplinkPort);
    if (!Number.isInteger(uplinkPort) || uplinkPort < 1) return candidates;
    return candidates.sort((a, b) => (b?.port === uplinkPort) - (a?.port === uplinkPort));
  }

  return Array.isArray(uplinkPorts) ? uplinkPorts : [];
}

export function isApPortPanelAvailable(layout, discoveredPorts) {
  if (layout?.supportsIntegratedPorts === true) return true;
  if (layout?.supportsApPortPanel !== true || !Array.isArray(discoveredPorts)) return false;
  return new Set(
    discoveredPorts.map((port) => port?.port).filter((port) => Number.isInteger(port) && port > 0)
  ).size > 1;
}

export function supportsDeviceLayoutModes(layout, discoveredPorts) {
  return layout?.supportsHybridLayouts === true
    || isApPortPanelAvailable(layout, discoveredPorts);
}

export function shouldShowHybridVisualPanel(layout, config) {
  return layout?.supportsHybridLayouts !== true || config?.show_panel !== false;
}

export function resolveDisplayPort(port, displayPorts) {
  if (!port || !Array.isArray(displayPorts)) return null;
  return displayPorts.find((candidate) => candidate?.key === port.key)
    || displayPorts.find((candidate) => candidate?.port === port.port)
    || null;
}

export function getPortLinkText(hass, port) {
  return isPortConnected(hass, port) ? "connected" : "no_link";
}

export function getLinkLedClass(speedMbit, connected = true) {
  if (!connected) return "off";
  if (speedMbit == null || !Number.isFinite(Number(speedMbit))) return "speed-1000";

  const speed = Number(speedMbit);
  if (speed >= 5000) return "speed-10g";
  if (speed >= 2500) return "speed-2-5g";
  if (speed >= 1000) return "speed-1000";
  return "speed-10-100";
}

const CSS_NAMED_COLORS = new Set([
  "aliceblue", "antiquewhite", "aqua", "aquamarine", "azure", "beige", "bisque", "black",
  "blanchedalmond", "blue", "blueviolet", "brown", "burlywood", "cadetblue", "chartreuse",
  "chocolate", "coral", "cornflowerblue", "cornsilk", "crimson", "cyan", "darkblue", "darkcyan",
  "darkgoldenrod", "darkgray", "darkgreen", "darkgrey", "darkkhaki", "darkmagenta",
  "darkolivegreen", "darkorange", "darkorchid", "darkred", "darksalmon", "darkseagreen",
  "darkslateblue", "darkslategray", "darkslategrey", "darkturquoise", "darkviolet", "deeppink",
  "deepskyblue", "dimgray", "dimgrey", "dodgerblue", "firebrick", "floralwhite", "forestgreen",
  "fuchsia", "gainsboro", "ghostwhite", "gold", "goldenrod", "gray", "green", "greenyellow",
  "grey", "honeydew", "hotpink", "indianred", "indigo", "ivory", "khaki", "lavender",
  "lavenderblush", "lawngreen", "lemonchiffon", "lightblue", "lightcoral", "lightcyan",
  "lightgoldenrodyellow", "lightgray", "lightgreen", "lightgrey", "lightpink", "lightsalmon",
  "lightseagreen", "lightskyblue", "lightslategray", "lightslategrey", "lightsteelblue",
  "lightyellow", "lime", "limegreen", "linen", "magenta", "maroon", "mediumaquamarine",
  "mediumblue", "mediumorchid", "mediumpurple", "mediumseagreen", "mediumslateblue",
  "mediumspringgreen", "mediumturquoise", "mediumvioletred", "midnightblue", "mintcream",
  "mistyrose", "moccasin", "navajowhite", "navy", "oldlace", "olive", "olivedrab", "orange",
  "orangered", "orchid", "palegoldenrod", "palegreen", "paleturquoise", "palevioletred",
  "papayawhip", "peachpuff", "peru", "pink", "plum", "powderblue", "purple",
  "rebeccapurple", "red", "rosybrown", "royalblue", "saddlebrown", "salmon", "sandybrown",
  "seagreen", "seashell", "sienna", "silver", "skyblue", "slateblue", "slategray",
  "slategrey", "snow", "springgreen", "steelblue", "tan", "teal", "thistle", "tomato",
  "transparent", "turquoise", "violet", "wheat", "white", "whitesmoke", "yellow", "yellowgreen",
]);

export function normalizeLinkLedColor(value) {
  const color = String(value || "").trim();
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)) return color;
  if (CSS_NAMED_COLORS.has(color.toLowerCase())) return color;
  return null;
}

export function getPortSpeedText(hass, port) {
  const s = stateValue(hass, port.speed_entity);
  if (!s || s === "unavailable" || s === "unknown") return null;
  return s;
}

function clampInteger(value, min, max, fallback) {
  const num = Number.parseInt(value, 10);
  return Number.isFinite(num) ? Math.min(max, Math.max(min, num)) : fallback;
}

export function clampOpacity(value) {
  return clampInteger(value, 0, 100, 100);
}

export function clampPortSize(value) {
  return clampInteger(value, 24, 52, 36);
}

export function clampApScale(value) {
  return clampInteger(value, 25, 140, 100);
}

export function normalizePortLedBlinkSpeed(value) {
  const speed = Number(value);
  if (!Number.isFinite(speed)) return 1;
  return Math.min(1, Math.max(0.1, speed));
}

export function normalizeFontScale(value) {
  if (typeof value !== "number" && typeof value !== "string") return 100;
  const scale = Number(value);
  if (!String(value).trim() || !Number.isFinite(scale)) return 100;
  return Math.max(80, Math.min(200, Math.round(scale / 5) * 5));
}
