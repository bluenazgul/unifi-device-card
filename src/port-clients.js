import { normalizeMac } from "./identity.js";
import { stateObj } from "./helpers/states.js";

const PARENT_MAC_KEYS = [
  "sw_mac", "switch_mac", "uplink_mac", "uplink_device_mac", "wired_uplink_mac",
  "switch_uplink_mac", "connected_to_mac", "parent_mac", "parent_device_mac", "network_device_mac",
];
const PARENT_TEXT_KEYS = [
  "connected_to", "uplink", "uplink_source", "source", "network_device",
  "network_path", "connection_path", "switch", "parent",
];
const PARENT_ATTRIBUTES = new Set([...PARENT_MAC_KEYS, ...PARENT_TEXT_KEYS]);

// Most HA entities have no parent information. Check their few attributes
// before normalizing MACs or assembling the textual fallback.
function hasParentAttributes(attrs) {
  for (const key in attrs) {
    if (PARENT_ATTRIBUTES.has(key)) return true;
  }
  return false;
}

function toClientNames(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const entry of value) {
    if (typeof entry === "string" && entry.trim()) {
      out.push(entry.trim());
      continue;
    }
    if (entry && typeof entry === "object") {
      const name =
        entry.name ||
        entry.hostname ||
        entry.client_name ||
        entry.display_name ||
        entry.mac ||
        "";
      if (String(name).trim()) out.push(String(name).trim());
    }
  }
  return out;
}

function slotClientInfo(hass, slot) {
  const candidates = new Set([
    slot?.link_entity,
    slot?.speed_entity,
    slot?.port_switch_entity,
    slot?.poe_power_entity,
    slot?.rx_entity,
    slot?.tx_entity,
    ...(Array.isArray(slot?.raw_entities) ? slot.raw_entities : []),
  ].filter(Boolean));

  const numericKeys = [
    "connected_clients",
    "client_count",
    "clients",
    "num_clients",
    "active_clients",
    "station_count",
  ];
  const listKeys = ["clients", "connected_clients", "client_list", "stations", "hosts"];

  let bestCount = null;
  let bestNames = [];

  for (const entityId of candidates) {
    const obj = stateObj(hass, entityId);
    const attrs = obj?.attributes;
    if (!attrs || typeof attrs !== "object") continue;

    const stateNum = Number.parseInt(String(obj?.state ?? ""), 10);
    if (
      Number.isInteger(stateNum) &&
      stateNum >= 0 &&
      (entityId.includes("clients") || String(attrs?.friendly_name || "").toLowerCase().includes("clients"))
    ) {
      if (bestCount == null || stateNum > bestCount) bestCount = stateNum;
    }

    for (const key of numericKeys) {
      const raw = attrs[key];
      const num = Number.parseInt(raw, 10);
      if (Number.isInteger(num) && num >= 0 && (bestCount == null || num > bestCount)) {
        bestCount = num;
      }
    }

    for (const key of listKeys) {
      const names = toClientNames(attrs[key]);
      if (names.length > bestNames.length) bestNames = names;
    }
  }

  if ((bestCount == null || bestCount === 0) && bestNames.length === 0) return null;
  const count = bestCount != null ? bestCount : bestNames.length;
  return { count, names: bestNames.slice(0, 8) };
}

function trackerName(obj, entityId, formatter) {
  if (typeof formatter === "function") {
    try {
      const formatted = String(formatter(obj) ?? "").trim();
      if (formatted) return formatted;
    } catch {
      // Older HA formatters may reject a tracker without a registry entry.
    }
  }
  return String(obj.attributes?.friendly_name || "").trim()
    || entityId.replace(/^device_tracker\./i, "").replace(/_/g, " ").trim();
}

function extractPortFromAttributes(attrs, entityId) {
  const keys = [
    "port",
    "switch_port",
    "sw_port",
    "uplink_port",
    "uplink_remote_port",
    "remote_port",
    "network_port",
    "port_number",
    "wired_port",
  ];
  for (const key of keys) {
    const match = String(attrs?.[key] ?? "").match(/\d+/);
    if (match) return Number.parseInt(match[0], 10);
  }
  const textKeys = ["connected_to", "uplink", "uplink_source", "source", "network_path", "connection_path"];
  for (const key of textKeys) {
    const match = String(attrs?.[key] ?? "").match(/port\D*(\d+)/i);
    if (match) return Number.parseInt(match[1], 10);
  }
  const idMatch = String(entityId || "").match(/(?:^|[_-])port[_-]?(\d+)(?:[_-]|$)/i);
  if (idMatch) return Number.parseInt(idMatch[1], 10);
  return null;
}

function matchesParentDevice(attrs, deviceMac, ctx) {
  for (const macKey of PARENT_MAC_KEYS) {
    if (!attrs[macKey]) continue;
    const mac = normalizeMac(attrs[macKey]);
    if (mac) return mac === deviceMac;
  }
  const text = PARENT_TEXT_KEYS
    .map((field) => String(attrs[field] ?? "").trim())
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return [ctx?.name, ctx?.model].some((value) => {
    const name = String(value || "").trim().toLowerCase();
    return name && text.includes(name);
  });
}

function clientPort(entityId, obj, deviceMac, ctx) {
  if (!obj?.attributes || (entityId.startsWith("device_tracker.") && obj.state === "not_home")) return null;
  if (!hasParentAttributes(obj.attributes) || !matchesParentDevice(obj.attributes, deviceMac, ctx)) return null;
  const port = extractPortFromAttributes(obj.attributes, entityId);
  return Number.isInteger(port) && port > 0 ? port : null;
}

export function buildPortClientIndex(hass, ctx) {
  const deviceMac = normalizeMac(ctx?.identity?.primary_mac);
  const states = hass?.states;
  const byPort = new Map();
  if (!deviceMac || !states) return { byPort, clientStates: null };

  // Keep references only for clients contributing to this panel's tooltips.
  const clientStates = new Map();
  for (const entityId of Object.keys(states)) {
    const obj = states[entityId];
    const port = clientPort(entityId, obj, deviceMac, ctx);
    if (port == null) continue;
    clientStates.set(entityId, obj);
    const attrs = obj.attributes;

    if (!byPort.has(port)) {
      byPort.set(port, { count: 0, names: new Set() });
    }
    const entry = byPort.get(port);

    if (entityId.startsWith("device_tracker.")) {
      const name = trackerName(obj, entityId, hass.formatEntityName);
      if (name) entry.names.add(name);
    }

    const stateNum = Number.parseInt(String(obj?.state ?? ""), 10);
    const friendly = String(attrs?.friendly_name || "").toLowerCase();
    const looksLikeClientCounter =
      entityId.includes("clients") ||
      friendly.includes("clients") ||
      friendly.includes("geräte");
    if (looksLikeClientCounter && Number.isInteger(stateNum) && stateNum >= 0) {
      entry.count = Math.max(entry.count, stateNum);
    }

    const attrNames = toClientNames(attrs?.clients || attrs?.connected_clients || attrs?.client_list);
    for (const name of attrNames) {
      entry.names.add(name);
    }

    entry.count = Math.max(entry.count, entry.names.size);
  }

  return { byPort, clientStates };
}

export function hasPortClientChanges(clientStates, nextStates, ctx) {
  if (!clientStates) return false;
  // The old states map may already contain the new entry or have lost it.
  for (const [id, client] of clientStates) {
    if (nextStates[id] !== client) return true;
  }

  // New clients may be outside the device registry, including sensor-based counters.
  const deviceMac = normalizeMac(ctx?.identity?.primary_mac);
  for (const id of Object.keys(nextStates)) {
    if (clientStates.has(id)) continue;
    if (clientPort(id, nextStates[id], deviceMac, ctx) != null) return true;
  }
  return false;
}

export function getPortClients(hass, slot, portClientIndex) {
  const local = slotClientInfo(hass, slot);
  const external = portClientIndex?.get(slot.port);
  const names = new Set([...(local?.names || []), ...(external?.names || [])]);
  return {
    count: Math.max(local?.count || 0, external?.count || 0),
    names: [...names].slice(0, 8),
  };
}
