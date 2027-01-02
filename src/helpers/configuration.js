import { lower } from "./entity-text.js";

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
