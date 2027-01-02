import { normalizePortLedBlinkSpeed, normalizePositivePortNumbers } from "../helpers/configuration.js";

function slotPortType(slot) {
  const key = String(slot.key || "").toLowerCase();
  if (key === "wan" || key === "wan2") return "wan";
  if (key.includes("sfp_wan") || key.includes("wan_sfp")) return "sfp_wan";
  if (key.includes("sfp")) return "sfp";
  return "lan";
}

export function slotDropdownLabel(slot, tFn) {
  const type = slotPortType(slot);
  const portNum = slot.port != null ? ` (${tFn("port_label")} ${slot.port})` : "";

  switch (type) {
    case "wan":
      return `${slot.label}${portNum}`;
    case "sfp_wan":
      return `${slot.label}${portNum} — ${tFn("editor_wan_port_sfpwan")}`;
    case "sfp":
      return `${slot.label}${portNum} — ${tFn("editor_wan_port_sfp")}`;
    default:
      return `${slot.label}${portNum} — ${tFn("editor_wan_port_lan")}`;
  }
}

export function buildGatewayRoleOptions(layout, tFn, { includeNone = false } = {}) {
  const options = [{ value: "auto", label: tFn("editor_wan_port_auto") }];

  if (includeNone) {
    options.push({ value: "none", label: tFn("editor_wan2_port_none") });
  }

  if (!layout) return options;

  for (const slot of layout.specialSlots || []) {
    options.push({
      value: slot.key,
      label: slotDropdownLabel(slot, tFn),
      type: slotPortType(slot),
      port: slot.port ?? null,
    });
  }

  const allPortNums = (layout.rows || []).flat();
  for (const portNum of allPortNums) {
    options.push({
      value: `port_${portNum}`,
      label: `${tFn("port_label")} ${portNum} — ${tFn("editor_wan_port_lan")}`,
      type: "lan",
      port: portNum,
    });
  }

  const seen = new Set();
  return options.filter((option) => {
    const key = `${option.value}|${option.label}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function resolveSelectionForConflict(value, roleKey, layout) {
  const normalized = String(value || "auto");
  if (normalized === "none") return "none";
  const key = normalized === "auto" ? roleKey : normalized;
  const slot = layout?.specialSlots?.find((item) => item.key === key);
  if (slot?.port != null) return `port_${slot.port}`;
  if (!slot && normalized === "auto" && roleKey === "wan2") return "none";
  return key;
}

export function roleSelectionsConflict(a, aRole, b, bRole, layout) {
  const resolvedA = resolveSelectionForConflict(a, aRole, layout);
  const resolvedB = resolveSelectionForConflict(b, bRole, layout);
  if (resolvedA === "none" || resolvedB === "none") return false;
  return resolvedA === resolvedB;
}

export function normalizePortsPerRow(value) {
  const num = Number.parseInt(value, 10);
  if (!Number.isFinite(num) || num < 1) return undefined;
  return Math.min(24, num);
}

export function portLedBlinkRate(value) {
  return Math.min(10, Math.max(1, Math.round(1 / normalizePortLedBlinkSpeed(value))));
}

export function portLedBlinkSpeedFromRate(value) {
  const rate = Math.min(10, Math.max(1, Number.parseInt(value, 10) || 1));
  return Number((1 / rate).toFixed(3));
}

export function collectLayoutPorts(layout) {
  if (!layout) return [];
  const numbered = (layout.rows || []).flat().filter((port) => Number.isInteger(port) && port > 0);
  const specials = (layout.specialSlots || [])
    .map((slot) => slot?.port)
    .filter((port) => Number.isInteger(port) && port > 0);
  const declared = Array.from(new Set([...numbered, ...specials])).sort((a, b) => a - b);
  if (declared.length) return declared;

  const portCount = Number(layout.portCount);
  if (!Number.isInteger(portCount) || portCount < 1) return [];
  return Array.from({ length: portCount }, (_, index) => index + 1);
}

export function collectDefaultSpecialPorts(layout) {
  if (!layout) return [];
  return Array.from(
    new Set(
      (layout.specialSlots || [])
        .map((slot) => slot?.port)
        .filter((port) => Number.isInteger(port) && port > 0)
    )
  ).sort((a, b) => a - b);
}

export function hasExplicitSpecialPorts(config) {
  return Object.prototype.hasOwnProperty.call(config || {}, "special_ports");
}

export function resolveSelectedSpecialPorts(config, layout) {
  const configured = normalizePositivePortNumbers(config?.special_ports);
  if (hasExplicitSpecialPorts(config)) return configured;
  return collectDefaultSpecialPorts(layout);
}
