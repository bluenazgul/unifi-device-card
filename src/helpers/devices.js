import { buildDeviceCapabilities } from "../capabilities.js";
import { classifyDeviceType } from "../classify.js";
import { buildNormalizedDeviceIdentity, normalizeMac } from "../identity.js";
import {
  AP_MODEL_PREFIXES,
  GATEWAY_MODEL_PREFIXES,
  MODEL_REGISTRY,
  SWITCH_MODEL_PREFIXES,
  getFakeDevices,
  resolveModelKey,
} from "../model-registry.js";
import { parseUnifiDeviceUniqueId, parseUnifiOutletUniqueId, parseUnifiPortUniqueId } from "../unique-id.js";
import { lower, normalize } from "./entity-text.js";
import { hasIndexedPortId } from "./port-discovery.js";
import { getDeviceEntities, getRegistrySnapshot } from "./registry.js";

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

export function extractUnifiEntryIds(configEntries) {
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

export function isUnifiDevice(device, unifiEntryIds, entities) {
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

export function extractFirmware(device) {
  if (normalize(device?.sw_version)) return normalize(device.sw_version);
  return "";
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
