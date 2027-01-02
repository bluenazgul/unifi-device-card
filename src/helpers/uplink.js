import { extractFirstMac, findDeviceByMac } from "../identity.js";
import { getDeviceType } from "./devices.js";
import { lower, normalize } from "./entity-text.js";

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

export function discoverNetworkMetrics(type, entities) {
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

export function resolveAccessPointUplink(hass, entities, allDevices) {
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
