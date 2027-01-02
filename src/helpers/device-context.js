import { buildDeviceCapabilities } from "../capabilities.js";
import { classifyDeviceType } from "../classify.js";
import { buildNormalizedDeviceIdentity } from "../identity.js";
import {
  MODEL_REGISTRY,
  applyPortsPerRowOverride,
  getDeviceLayout,
  resolveModelKey,
} from "../model-registry.js";
import { getDeviceRebootEntity, getDeviceStatEntities } from "./device-stats.js";
import { extractFirmware, extractUnifiEntryIds, getDeviceOutletEntities, isUnifiDevice } from "./devices.js";
import { lower, normalize } from "./entity-text.js";
import { discoverPorts, discoverSpecialPorts, hasIndexedPortId } from "./port-discovery.js";
import { mergePortsWithLayout, mergeSpecialsWithLayout } from "./port-layout.js";
import { getDeviceEntities, getRegistrySnapshot, safeCallWS } from "./registry.js";
import { getDeviceOnlineEntity, getDeviceTelemetry } from "./telemetry.js";
import { discoverNetworkMetrics, resolveAccessPointUplink } from "./uplink.js";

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

    let layout = getDeviceLayout({ model_id: modelKey, model: model.displayModel });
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
