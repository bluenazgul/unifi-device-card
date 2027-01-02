import { lower } from "./entity-text.js";
import { parseLinkSpeedMbit, stateObj, stateValue } from "./states.js";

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

export function getPortSpeedText(hass, port) {
  const s = stateValue(hass, port.speed_entity);
  if (!s || s === "unavailable" || s === "unknown") return null;
  return s;
}
