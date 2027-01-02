import { parseUnifiOutletUniqueId, parseUnifiPortUniqueId } from "../unique-id.js";
import { lower, normalize } from "./entity-text.js";

const INDEXED_PORT_ID_RE = /(?:^|[_-])(?:port|lan|eth|ethernet)[_-]?(\d+)(?:[_-]|$)|(?:^|[_-])q?sfp(?:28)?[_-]?(\d+)(?:[_-]|$)/i;

function findIndexedPortIdMatch(value) {
  const match = String(value || "").match(INDEXED_PORT_ID_RE);
  if (!match) return null;
  return [match[0], match[1] || match[2]];
}

export function hasIndexedPortId(entityId) {
  return !!findIndexedPortIdMatch(entityId);
}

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
