import { parseUnifiOutletUniqueId, parseUnifiPortUniqueId } from "../unique-id.js";
import { lower } from "./entity-text.js";
import { hasIndexedPortId } from "./port-discovery.js";
import { getAllData, getDeviceEntities } from "./registry.js";
import { classifyHeaderTelemetryWarningType } from "./telemetry.js";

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

// Compatibility alias for older editors.
export const getDeviceWarningInfo = getRelevantEntityWarningsForDevice;
