import { normalizeMac } from "./identity.js";

// unique_id parsers:
// - port-scoped UniFi entities (port-<mac>_<n>, power_cycle-<mac>_<n>, ...)
// - device-scoped UniFi entities (device_restart-<mac>, device_uplink_mac-<mac>, ...)
// - object-scoped UniFi entities (wlan-*, firewall_policy-*, ...)

const PORT_FEATURE_PREFIXES = {
  port: "port_control",
  power_cycle: "power_cycle",
  poe: "poe_control",
  poe_power: "poe_power",
  port_rx: "port_rx",
  port_tx: "port_tx",
  port_bandwidth_rx: "port_rx",
  port_bandwidth_tx: "port_tx",
  port_link_speed: "link_speed",
};

const DEVICE_FEATURE_PREFIXES = {
  device_restart: "restart",
  device_uptime: "uptime",
  device_clients: "clients",
  device_state: "status",
  cpu_utilization: "cpu_utilization",
  memory_utilization: "memory_utilization",
  temperature: "temperature",
  "temperature-cpu": "sub_temperature",
  device_cpu_utilization: "cpu_utilization",
  device_memory_utilization: "memory_utilization",
  device_temperature: "temperature",
  device_sub_temperature: "sub_temperature",
  device_uplink_mac: "uplink_mac",
  ups_battery_level: "ups_battery_level",
  ups_battery_runtime: "ups_battery_runtime",
  ups_output_power: "ups_output_power",
  ups_output_current: "ups_output_current",
  ups_output_voltage: "ups_output_voltage",
  ups_input_voltage: "ups_input_voltage",
  ups_bypass_voltage: "ups_bypass_voltage",
  ups_output_power_factor: "ups_output_power_factor",
  ac_power_budget: "ac_power_budget",
  // Home Assistant's current unique ID intentionally contains this spelling.
  ac_power_conumption: "ac_power_consumption",
  ac_power_consumption: "ac_power_consumption",
  rx: "client_rx",
  tx: "client_tx",
  wired_speed: "client_link_speed",
};

export function parseUnifiPortUniqueId(uniqueId) {
  const raw = String(uniqueId ?? "").trim().toLowerCase();
  if (!raw) return null;

  const match = raw.match(/^([a-z0-9_]+)-([0-9a-f:]{17}|[0-9a-f]{12})_(\d+|[a-z][a-z0-9.-]*)$/i);
  if (!match) return null;

  const [, prefix, macRaw, portKey] = match;
  const feature = PORT_FEATURE_PREFIXES[prefix] || null;
  const mac = normalizeMac(macRaw);
  if (!feature || !mac) return null;

  // aiounifi uses the interface name when a port has no numeric port_idx.
  if (/^[a-z]/i.test(portKey)) return { feature, mac, port: null, interfaceName: portKey };
  const port = Number.parseInt(portKey, 10);
  return Number.isInteger(port) ? { feature, mac, port } : null;
}

export function parseUnifiDeviceUniqueId(uniqueId) {
  const raw = String(uniqueId ?? "").trim().toLowerCase();
  if (!raw) return null;

  const match = raw.match(/^([a-z0-9_-]+)-([0-9a-f:]{17}|[0-9a-f]{12})$/i);
  if (!match) return null;

  const [, prefix, macRaw] = match;
  const feature = DEVICE_FEATURE_PREFIXES[prefix] || null;
  const mac = normalizeMac(macRaw);
  if (!feature || !mac) return null;

  return { feature, mac };
}

export function parseUnifiOutletUniqueId(uniqueId) {
  const raw = String(uniqueId ?? "").trim().toLowerCase();
  if (!raw) return null;

  const match = raw.match(/^(outlet|outlet_power)-([0-9a-f:]{17}|[0-9a-f]{12})_(\d+)$/i);
  if (!match) return null;

  const [, prefix, macRaw, outletRaw] = match;
  const mac = normalizeMac(macRaw);
  const outlet = Number.parseInt(outletRaw, 10);
  if (!mac || !Number.isInteger(outlet) || outlet < 1) return null;
  return { feature: prefix === "outlet_power" ? "outlet_power" : "outlet_control", mac, outlet };
}

export function parseUnifiObjectUniqueId(uniqueId) {
  const raw = String(uniqueId ?? "").trim().toLowerCase();
  if (!raw) return null;

  const match = raw.match(/^(wlan|qr_code|regenerate_password|firewall_policy)-(.+)$/i);
  if (!match) return null;

  const [, prefix, objectId] = match;
  const featureMap = {
    wlan: "wlan_control",
    qr_code: "wlan_qr_code",
    regenerate_password: "wlan_regenerate_password",
    firewall_policy: "firewall_policy",
  };
  return {
    feature: featureMap[prefix] || null,
    object_id: objectId || null,
  };
}
