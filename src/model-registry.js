// model-registry.js

function range(start, end) {
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

function normalizeModelKey(value) {
  return String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function normalizeModelIdentifier(value) {
  const identifier = String(value ?? "").trim().toUpperCase();
  // The unhyphenated U7IW and U7LR are controller codes for older AC models.
  const u7Product = identifier.match(/\bU7(?:[-\u2010\u2011]|\s+)(IW|LR)$/);
  if (u7Product) return u7Product[1] === "IW" ? "UAPA6A5" : "G7LR";
  return normalizeModelKey(identifier.replace(/\bU6\+$/, "U6PLUS"));
}

function opticalSlots(media, ports, keyPrefix = media === "sfp_plus" ? "sfp" : media) {
  const label = { sfp: "SFP", sfp_plus: "SFP+", sfp28: "SFP28", qsfp28: "QSFP28" }[media];
  return ports.map((port, index) => ({ key: `${keyPrefix}_${index + 1}`, label: `${label} ${port}`, port, media }));
}

function apModel(displayModel, options = {}) {
  return {
    kind: "access_point",
    frontStyle: "ap-disc",
    rows: [],
    portCount: 0,
    displayModel,
    theme: "white",
    specialSlots: [],
    ...options,
  };
}

function inWallModel(displayModel, portCount) {
  return apModel(displayModel, {
    frontStyle: "ap-in-wall",
    rows: [range(1, portCount - 1)],
    portCount,
    preserveDeclaredRows: true,
    poePortRange: [1, 1],
    specialSlots: [{ key: "uplink", label: "Uplink / PoE-In", port: portCount, media: "rj45" }],
    apUplinkPort: portCount,
    supportsIntegratedPorts: true,
  });
}

export const AP_MODEL_PREFIXES = ["UAP", "UAC", "U6", "U7", "G7", "UAL", "UAPMESH", "E7", "UWB", "UDB", "UBB", "UMBB", "UK", "UAIRWIRE", "BZ2", "U5O"];
export const SWITCH_MODEL_PREFIXES = ["UDBS", "USW", "USL", "USPM", "USXG", "USX", "USF", "US8", "USC8", "US16", "US24", "US48", "USMINI", "FLEXMINI", "USM", "ECS"];
export const GATEWAY_MODEL_PREFIXES = ["UDM", "UCG", "UXG", "UGW", "USG", "UDR", "UDR7", "UDRULT", "UDMPRO", "UDMPROSE", "UX", "UX7", "UDW", "EFG", "UTR", "UCI"];

const EXPRESS_7_MODEL_IDS = new Set(["UX7", "UDMA69", "UDMA69B"]);

export const AP_FRONT_STYLES = new Set([
  "ap-disc", "ap-in-wall", "ap-u7-outdoor", "ap-5g-backup",
  "ap-mesh-column", "ap-mesh-antenna", "ap-ac-mesh", "ap-mesh-pro", "ap-outdoor-panel",
  "ap-extender", "ap-u7-mesh-wall", "ap-sector", "ap-bridge", "ap-device-bridge", "ap-device-bridge-iot", "ap-device-bridge-pro", "ap-device-bridge-sector", "ap-building-bridge", "ap-e7", "ap-e7-audience", "ap-basestation",
  "ap-dream-machine", "ap-dream-router",
]);

function modelStartsWith(device, prefixes) {
  const candidates = [device?.model_id, device?.model, device?.hw_version]
    .filter(Boolean)
    .map(normalizeModelKey);

  return prefixes.some((pfx) => candidates.some((candidate) => candidate.startsWith(pfx)));
}

function isAccessPointLikeModel(device) {
  const candidates = [device?.model_id, device?.model, device?.hw_version]
    .filter(Boolean)
    .map(normalizeModelKey);

  return AP_MODEL_PREFIXES.some((pfx) =>
    candidates.some((candidate) => candidate.startsWith(pfx))
  );
}

function defaultSwitchLayout(portCount) {
  if (portCount <= 8) {
    return { kind: "switch", frontStyle: "single-row", rows: [range(1, portCount)], portCount, specialSlots: [] };
  }
  if (portCount === 16) {
    return { kind: "switch", frontStyle: "dual-row", rows: [range(1, 8), range(9, 16)], portCount, specialSlots: [] };
  }
  if (portCount === 24) {
    return { kind: "switch", frontStyle: "eight-grid", rows: [range(1, 8), range(9, 16), range(17, 24)], portCount, specialSlots: [] };
  }
  if (portCount === 48) {
    return { kind: "switch", frontStyle: "quad-row", rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)], portCount, specialSlots: [] };
  }
  return { kind: "switch", frontStyle: "single-row", rows: [range(1, portCount)], portCount, specialSlots: [] };
}

function applyRj45LayoutHints(layout) {
  const numberedRj45Count = (layout?.rows || []).flat().filter((port) => Number.isInteger(port)).length;
  const excludedOddEvenModels = new Set(["USPM16", "USPM16P"]);
  const isExcluded = excludedOddEvenModels.has(layout?.modelKey);
  const isSwitchOrGateway = layout?.kind === "switch" || layout?.kind === "gateway";

  return {
    ...layout,
    // A model may state the odd/even panel explicitly. Devices with eight or
    // fewer ports fall below the automatic threshold but can still be built
    // that way, the UDM Pro being the obvious one.
    rj45_odd_even:
      typeof layout?.rj45_odd_even === "boolean"
        ? layout.rj45_odd_even
        : isSwitchOrGateway && !isExcluded && numberedRj45Count > 8,
  };
}

export function applyPortsPerRowOverride(layout, portsPerRow) {
  if (!portsPerRow || portsPerRow < 1 || layout.kind !== "switch") return layout;

  const portCount = layout.portCount;
  const newRows = [];
  for (let i = 0; i < portCount; i += portsPerRow) {
    newRows.push(range(i + 1, Math.min(i + portsPerRow, portCount)));
  }

  const frontStyleMap = {
    4: "grid-4",
    6: "six-grid",
    7: "ultra-row",
    8: "eight-grid",
    12: "quad-row",
  };

  return {
    ...layout,
    rows: newRows,
    frontStyle: frontStyleMap[portsPerRow] || `grid-${portsPerRow}`,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// MODEL REGISTRY
//
// specialSlots: ports that are NOT regular numbered LAN ports.
// By default every special slot is rendered separately from the numbered grid.
//
// slot key conventions:
//   "wan"      → WAN / internet uplink (always a special port)
//   "sfp_N"    → SFP / SFP+ fibre uplink (always a special port)
//   "sfp28_N"  → 25G SFP28 uplink
//   "qsfp28_N" → 100G QSFP28 uplink
//   "uplink"   → generic uplink without dedicated WAN function (switches)
//
// rows: only contains *LAN* RJ45 port numbers.
// portCount: total physical ports including special slots.
// ─────────────────────────────────────────────────────────────────────────────
const ECS_24S_LAYOUT = {
  kind: "switch", frontStyle: "eight-grid", theme: "silver",
  rows: [range(1, 8), range(9, 16), range(17, 24)],
  portCount: 30,
  specialSlots: [...opticalSlots("sfp28", range(25, 28), "sfp"), ...opticalSlots("qsfp28", [29, 30])],
};
const ECS_48S_LAYOUT = {
  kind: "switch", frontStyle: "quad-row", theme: "silver",
  rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
  portCount: 54,
  specialSlots: [...opticalSlots("sfp28", range(49, 52), "sfp"), ...opticalSlots("qsfp28", [53, 54])],
};
const US24_GEN1_POE_LAYOUT = {
  kind: "switch", frontStyle: "quad-row", theme: "silver",
  rows: [range(1, 12), range(13, 24)], portCount: 26, poePortRange: [1, 24],
  specialSlots: [
    { key: "sfp_1", label: "SFP 1", port: 25, row: 0 },
    { key: "sfp_2", label: "SFP 2", port: 26, row: 1 },
  ],
};
const US48_GEN1_LAYOUT = {
  kind: "switch", frontStyle: "quad-row", theme: "silver",
  rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)], portCount: 52,
  specialSlots: [
    { key: "sfp_1", label: "SFP+ 1", port: 49, media: "sfp_plus" },
    { key: "sfp_2", label: "SFP+ 2", port: 50, media: "sfp_plus" },
    { key: "sfp_3", label: "SFP 3", port: 51, media: "sfp" },
    { key: "sfp_4", label: "SFP 4", port: 52, media: "sfp" },
  ],
};
const UPS_2U_PRO_LAYOUT = {
  kind: "ups", frontStyle: "ups-rack", rows: [[1]], portCount: 1,
  theme: "silver", specialSlots: [], upsFrontDisplay: true,
};

export const MODEL_REGISTRY = {

  // SmartPower devices use an outlet overview rather than a chassis rendering.
  UP6: {
    kind: "power_distribution", frontStyle: "outlets", rows: [], portCount: 0,
    outletCount: 7, displayModel: "SmartPower Strip", specialSlots: [],
    previewUsbOutlets: [7], previewUsbGroup: true, previewMetering: false,
  },
  USPPDUP: {
    kind: "power_distribution", frontStyle: "outlets", rows: [], portCount: 0,
    outletCount: 20, displayModel: "SmartPower PDU Pro", specialSlots: [],
    previewUsbOutlets: [1, 2, 3, 4],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // UNINTERRUPTIBLE POWER SUPPLIES
  // ══════════════════════════════════════════════════════════════════════════
  USPDA2B: {
    ...UPS_2U_PRO_LAYOUT, outletCount: 8, displayModel: "UPS 2U Pro",
  },
  USPDA2C: {
    ...UPS_2U_PRO_LAYOUT, outletCount: 9, displayModel: "UPS 2U Pro (EU)",
  },
  USWDA25: {
    kind: "ups", frontStyle: "ups-rack", rows: [[1]], portCount: 1, outletCount: 8,
    displayModel: "UPS 2U", theme: "silver", specialSlots: [],
  },
  USWDA24: {
    kind: "ups", frontStyle: "ups-tower", rows: [[1]], portCount: 1, outletCount: 10,
    displayModel: "UPS Tower", theme: "white", specialSlots: [],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // ACCESS POINTS
  // ══════════════════════════════════════════════════════════════════════════
  UAP: { ...apModel("UAP"), apLedDefaultColor: "#33d35d" },
  UAPLR: { ...apModel("UAP-LR"), apLedDefaultColor: "#33d35d" },
  UAPOUTDOOR5: { ...apModel("UAP-Outdoor5", { frontStyle: "ap-mesh-antenna" }), apLedDefaultColor: "#33d35d" },
  UAPPRO: apModel("UAP-Pro"),
  UAPAC: apModel("UAP AC"),
  UAPACLITE: apModel("UAP AC Lite"),
  UAPACLR: apModel("UAP AC LR"),
  UAPACPRO: apModel("UAP AC Pro", { supportsApPortPanel: true, apUplinkPort: 1 }),
  UAPIW: apModel("UniFi AP In-Wall", { frontStyle: "ap-in-wall", supportsIntegratedPorts: true }),
  UAPACIW: inWallModel("UAP AC In-Wall", 3),
  UAPACIWPRO: inWallModel("UAP AC In-Wall Pro", 3),
  UAPIWHD: inWallModel("UAP In-Wall HD", 5),
  UAPACM: apModel("UAP AC Mesh", { frontStyle: "ap-ac-mesh" }),
  UAPACMPRO: apModel("UAP AC Mesh Pro", { frontStyle: "ap-outdoor-panel" }),
  UAPNANOHD: apModel("UAP nanoHD"),
  UAPHD: apModel("UAP HD", { supportsApPortPanel: true, apUplinkPort: 1 }),
  UAPXG: apModel("UAP XG", { supportsApPortPanel: true, apUplinkPort: 1 }),
  UAPSHD: apModel("UAP SHD", { supportsApPortPanel: true, apUplinkPort: 1 }),
  UAPFLEXHD: apModel("UAP FlexHD", { frontStyle: "ap-mesh-column" }),
  UAPBEACONHD: apModel("UAP BeaconHD", { frontStyle: "ap-extender" }),
  U6LITE: apModel("U6 Lite"),
  U6LR: apModel("U6 LR"),
  U6PRO: apModel("U6 Pro"),
  U6PLUS: apModel("U6+"),
  U6MESH: apModel("U6 Mesh", { frontStyle: "ap-mesh-column" }),
  U6IW: inWallModel("U6 In-Wall", 5),
  U6ENTERPRISE: apModel("U6 Enterprise"),
  U6ENTERPRISEIW: inWallModel("U6 Enterprise In-Wall", 5),
  U6EXTENDER: apModel("U6 Extender", { frontStyle: "ap-extender" }),
  U7PRO: apModel("U7 Pro"),
  U7PROMAX: apModel("U7 Pro Max"),
  U7PROWALL: apModel("U7 Pro Wall", { frontStyle: "ap-in-wall" }),
  G7LR: apModel("U7 LR"),
  UAPA6A5: inWallModel("U7 In-Wall", 3),
  U7MESH: apModel("U7 Mesh", { frontStyle: "ap-mesh-column" }),
  U7MESHWALL: apModel("U7 Mesh Wall", { frontStyle: "ap-u7-mesh-wall" }),
  U7INDUSTRIAL: apModel("U7 Industrial", { frontStyle: "ap-outdoor-panel" }),
  U7LITE: apModel("U7 Lite"),
  U7OUTDOOR: apModel("U7 Outdoor", { frontStyle: "ap-u7-outdoor" }),
  U7PROXG: apModel("U7 Pro XG"),
  U7PROXGS: apModel("U7 Pro XGS", { supportsApPortPanel: true, apUplinkPort: 1 }),
  U7PROXGWALL: apModel("U7 Pro XG Wall", { frontStyle: "ap-in-wall" }),
  U7PROOUTDOOR: apModel("U7 Pro Outdoor", { frontStyle: "ap-u7-outdoor" }),
  U6MESHPRO: apModel("U6 Mesh Pro", { frontStyle: "ap-mesh-pro" }),
  E7: apModel("E7", { frontStyle: "ap-e7", apEdgeGlow: true, supportsApPortPanel: true, apUplinkPort: 1 }),
  E7CAMPUS: apModel("E7 Campus", { frontStyle: "ap-e7", apEdgeGlow: true, supportsApPortPanel: true, apUplinkPort: 1 }),
  E7CAMPUSINDOOR: apModel("E7 Campus Indoor", { frontStyle: "ap-e7", apEdgeGlow: true, supportsApPortPanel: true, apUplinkPort: 1 }),
  E7AUDIENCE: apModel("E7 Audience", { frontStyle: "ap-e7-audience", apEdgeGlow: true }),
  E7AUDIENCEINDOOR: apModel("E7 Audience Indoor", { frontStyle: "ap-e7-audience", apEdgeGlow: true, supportsApPortPanel: true, apUplinkPort: 1 }),
  UKULTRA: apModel("UK Ultra", { frontStyle: "ap-outdoor-panel" }),
  UBB: apModel("UBB", { frontStyle: "ap-building-bridge", apEdgeGlow: true }),
  UBBXG: apModel("UBB XG", { frontStyle: "ap-building-bridge", apEdgeGlow: true }),
  UMBBE631: apModel("U5G Max Outdoor", { frontStyle: "ap-outdoor-panel" }),
  UMBBE634: apModel("UniFi 5G Backup", { frontStyle: "ap-5g-backup" }),
  UAIRWIRE: apModel("U-AirWire", { frontStyle: "ap-bridge" }),
  UDB: apModel("Device Bridge", { frontStyle: "ap-device-bridge", supportsIntegratedPorts: true }),
  UDBIOT: apModel("Device Bridge IoT", { frontStyle: "ap-device-bridge-iot" }),
  UDBPRO: apModel("Device Bridge Pro", { frontStyle: "ap-device-bridge-pro", apEdgeGlow: true }),
  UDBPROSECTOR: apModel("Device Bridge Pro Sector", { frontStyle: "ap-device-bridge-sector" }),
  UWBXG: apModel("UWB-XG", { frontStyle: "ap-basestation", apEdgeGlow: true }),

  // ══════════════════════════════════════════════════════════════════════════
  // SWITCHES — Generation 1 (US-*)
  // ══════════════════════════════════════════════════════════════════════════

  // US 8 12W  — 8× 1G RJ45, PoE-Passthrough 12W (Port 8)
  US8: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 8)],
    portCount: 8, displayModel: "US 8", theme: "silver",
    specialSlots: [],
  },
  
  // US 8 60W  — 8× 1G RJ45, PoE on ports 5-8
  US8P60: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 8)],
    portCount: 8, displayModel: "US 8 60W", theme: "silver",
    poePortRange: [5, 8],
    specialSlots: [],
  },

  // US 8 150W  — 8× 1G RJ45 PoE (all), 2× 1G SFP
  US8P150: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 8)],
    portCount: 10, displayModel: "US 8 150W", theme: "silver",
    poePortRange: [1, 8],
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 9  },
      { key: "sfp_2", label: "SFP 2", port: 10 },
    ],
  },

  // US 16 PoE 150W  — 16× 1G RJ45 PoE (all), 2× 1G SFP
  US16P150: {
    kind: "switch", frontStyle: "dual-row", rows: [range(1, 8), range(9, 16)],
    portCount: 18, displayModel: "US 16 PoE 150W", theme: "silver",
    poePortRange: [1, 16],
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 17 },
      { key: "sfp_2", label: "SFP 2", port: 18 },
    ],
  },

  US24P250: { ...US24_GEN1_POE_LAYOUT, displayModel: "US-24-250W" },
  US24P500: { ...US24_GEN1_POE_LAYOUT, displayModel: "US-24-500W" },
  US48: { ...US48_GEN1_LAYOUT, displayModel: "US-48" },
  US48P500: { ...US48_GEN1_LAYOUT, displayModel: "US-48-500W", poePortRange: [1, 48] },
  US48P750: { ...US48_GEN1_LAYOUT, displayModel: "US-48-750W", poePortRange: [1, 48] },

  // ══════════════════════════════════════════════════════════════════════════
  // SWITCHES — Generation 2 Standard (USW-*)
  // ══════════════════════════════════════════════════════════════════════════

  UDBS: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 8)],
    portCount: 8, displayModel: "Device Bridge Switch", theme: "white",
    poePortRange: [1, 8],
    specialSlots: [],
  },

  // USW Flex Mini  — Port 1 Uplink/PoE-in, ports 2-5 LAN
  USMINI: {
    kind: "switch", frontStyle: "single-row", rows: [range(2, 5)],
    portCount: 5, displayModel: "USW Flex Mini", theme: "white",
    specialSlots: [{ key: "uplink", label: "Uplink", port: 1 }],
  },

  // USW Flex  — Port 1 Uplink/PoE-in, ports 2-5 LAN PoE-out
  USF5P: {
    kind: "switch", frontStyle: "single-row", rows: [range(2, 5)],
    portCount: 5, displayModel: "USW Flex", theme: "white",
    poePortRange: [2, 5],
    specialSlots: [{ key: "uplink", label: "Uplink", port: 1 }],
  },

  // USW Flex Mini 2.5G 5  — Port 5 Uplink/PoE-in, ports 1-4 LAN
  USWFLEX25G5: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 4)],
    portCount: 5, displayModel: "USW Flex Mini 2.5G", theme: "white",
    specialSlots: [{ key: "uplink", label: "Uplink", port: 5 }],
  },

  // USW Flex 2.5G 8 PoE  — Ports 1-8 2.5G RJ45 PoE-out, port 9 10G RJ45, port 10 SFP+
  USWFLEX25G8POE: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 8)],
    portCount: 10, displayModel: "USW Flex 2.5G 8 PoE", theme: "white",
    poePortRange: [1, 8],
    specialSlots: [
      { key: "uplink", label: "10G RJ45", port: 9, media: "rj45" },
      { key: "sfp_1", label: "SFP+ 1", port: 10, media: "sfp_plus" },
    ],
  },
  // USW Flex 2.5G 8  — Ports 1-8 2.5G RJ45, port 9 10G RJ45 PoE-in, port 10 10G SFP+
  USWFLEX25G8: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 8)],
    portCount: 10, displayModel: "USW Flex 2.5G 8", theme: "white",
    specialSlots: [
      { key: "uplink", label: "10G RJ45 PoE-In", port: 9, media: "rj45" },
      { key: "sfp_1", label: "SFP+ 10G", port: 10, media: "sfp_plus" },
    ],
  },

  // USW Lite 8 PoE  — 8× 1G RJ45, Ports 1-4 PoE+
  USL8LP: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 8)],
    portCount: 8, displayModel: "USW Lite 8 PoE", theme: "white",
    poePortRange: [1, 4],
    specialSlots: [],
  },

  // USW Lite 16 PoE  — 16× 1G RJ45, Ports 1-8 PoE+
  USL16LP: {
    kind: "switch", frontStyle: "dual-row", rows: [range(1, 8), range(9, 16)],
    portCount: 16, displayModel: "USW Lite 16 PoE", theme: "white",
    poePortRange: [1, 8],
    specialSlots: [],
  },

  // USW 16 PoE Gen2  — 16× 1G RJ45, Ports 1-8 PoE+, 2× SFP
  USL16P: {
    kind: "switch", frontStyle: "dual-row", rows: [range(1, 8), range(9, 16)],
    portCount: 18, displayModel: "USW 16 PoE", theme: "silver",
    poePortRange: [1, 8],
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 17 },
      { key: "sfp_2", label: "SFP 2", port: 18 },
    ],
  },

  // USW 24 Gen2  — 24× 1G RJ45, 2× SFP
  USL24: {
    kind: "switch", frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26, displayModel: "USW 24", theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 25 },
      { key: "sfp_2", label: "SFP 2", port: 26 },
    ],
  },

  // USW 24 PoE Gen2  — 24× 1G RJ45, Ports 1-16 PoE+, 2× SFP
  USL24P: {
    kind: "switch", frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26, displayModel: "USW 24 PoE", theme: "silver",
    poePortRange: [1, 16],
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 25 },
      { key: "sfp_2", label: "SFP 2", port: 26 },
    ],
  },

  // USW 48 Gen2  — 48× 1G RJ45, 4× SFP
  USL48: {
    kind: "switch", frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52, displayModel: "USW 48", theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 49 },
      { key: "sfp_2", label: "SFP 2", port: 50 },
      { key: "sfp_3", label: "SFP 3", port: 51 },
      { key: "sfp_4", label: "SFP 4", port: 52 },
    ],
  },

  // USW 48 PoE Gen2  — 48× 1G RJ45, Ports 1-32 PoE+, 4× SFP
  USL48P: {
    kind: "switch", frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52, displayModel: "USW 48 PoE", theme: "silver",
    poePortRange: [1, 32],
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 49 },
      { key: "sfp_2", label: "SFP 2", port: 50 },
      { key: "sfp_3", label: "SFP 3", port: 51 },
      { key: "sfp_4", label: "SFP 4", port: 52 },
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // SWITCHES — Professional
  // ══════════════════════════════════════════════════════════════════════════

  US24PRO: {
    kind: "switch", frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26, displayModel: "USW Pro 24 PoE", theme: "silver",
    poePortRange: [1, 16],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25 },
      { key: "sfp_2", label: "SFP+ 2", port: 26 },
    ],
  },

  US24PRO2: {
    kind: "switch", frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26, displayModel: "USW Pro 24", theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25 },
      { key: "sfp_2", label: "SFP+ 2", port: 26 },
    ],
  },

  US48PRO: {
    kind: "switch", frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52, displayModel: "USW Pro 48 PoE", theme: "silver",
    poePortRange: [1, 40],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 49 },
      { key: "sfp_2", label: "SFP+ 2", port: 50 },
      { key: "sfp_3", label: "SFP+ 3", port: 51 },
      { key: "sfp_4", label: "SFP+ 4", port: 52 },
    ],
  },

  US48PRO2: {
    kind: "switch", frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52, displayModel: "USW Pro 48", theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 49 },
      { key: "sfp_2", label: "SFP+ 2", port: 50 },
      { key: "sfp_3", label: "SFP+ 3", port: 51 },
      { key: "sfp_4", label: "SFP+ 4", port: 52 },
    ],
  },

  // USW Pro Max 16  — 16× RJ45, 2× SFP+
  USPM16: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 16)],
    portCount: 18, displayModel: "USW Pro Max 16", theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 17 },
      { key: "sfp_2", label: "SFP+ 2", port: 18 },
    ],
  },

  // USW Pro Max 16 PoE  — 16× RJ45, 2× SFP+
  USPM16P: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 16)],
    portCount: 18, displayModel: "USW Pro Max 16 PoE", theme: "silver",
    poePortRange: [1, 16],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 17 },
      { key: "sfp_2", label: "SFP+ 2", port: 18 },
    ],
  },

  // USW Pro Max 24 (PoE / non-PoE)  — 24× RJ45, 2× SFP+
  USPM24: {
    kind: "switch", frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26, displayModel: "USW Pro Max 24", theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25 },
      { key: "sfp_2", label: "SFP+ 2", port: 26 },
    ],
  },
  USPM24P: {
    kind: "switch", frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26, displayModel: "USW Pro Max 24 PoE", theme: "silver",
    poePortRange: [1, 24],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25 },
      { key: "sfp_2", label: "SFP+ 2", port: 26 },
    ],
  },

  // USW Pro Max 48 (PoE / non-PoE)  — 48× RJ45, 4× SFP+
  USPM48: {
    kind: "switch", frontStyle: "quad-row",
    rows: [range(1, 16), range(17, 32), range(33, 48)],
    portCount: 52, displayModel: "USW Pro Max 48", theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 49 },
      { key: "sfp_2", label: "SFP+ 2", port: 50 },
      { key: "sfp_3", label: "SFP+ 3", port: 51 },
      { key: "sfp_4", label: "SFP+ 4", port: 52 },
    ],
  },
  USPM48P: {
    kind: "switch", frontStyle: "quad-row",
    rows: [range(1, 16), range(17, 32), range(33, 48)],
    portCount: 52, displayModel: "USW Pro Max 48 PoE", theme: "silver",
    poePortRange: [1, 48],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 49 },
      { key: "sfp_2", label: "SFP+ 2", port: 50 },
      { key: "sfp_3", label: "SFP+ 3", port: 51 },
      { key: "sfp_4", label: "SFP+ 4", port: 52 },
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // SWITCHES — Enterprise
  // ══════════════════════════════════════════════════════════════════════════

  US68P: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 8)],
    portCount: 10, displayModel: "USW Enterprise 8 PoE", theme: "silver",
    poePortRange: [1, 8],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 9  },
      { key: "sfp_2", label: "SFP+ 2", port: 10 },
    ],
  },

  US624P: {
    kind: "switch", frontStyle: "six-grid",
    rows: [range(1, 6), range(7, 12), range(13, 18), range(19, 24)],
    portCount: 26, displayModel: "USW Enterprise 24 PoE", theme: "silver",
    poePortRange: [1, 24],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25 },
      { key: "sfp_2", label: "SFP+ 2", port: 26 },
    ],
  },

  US648P: {
    kind: "switch", frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52, displayModel: "USW Enterprise 48 PoE", theme: "silver",
    poePortRange: [1, 48],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 49 },
      { key: "sfp_2", label: "SFP+ 2", port: 50 },
      { key: "sfp_3", label: "SFP+ 3", port: 51 },
      { key: "sfp_4", label: "SFP+ 4", port: 52 },
    ],
  },

  // USW Enterprise XG 24  — 24× RJ45, 2× SFP+
  USXG24: {
    kind: "switch", frontStyle: "six-grid",
    rows: [range(1, 6), range(7, 12), range(13, 18), range(19, 24)],
    portCount: 26, displayModel: "USW Enterprise XG 24", theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25 },
      { key: "sfp_2", label: "SFP+ 2", port: 26 },
    ],
  },

  // US 16 XG  — 12× SFP+, 4× 10G RJ45
  USXG: {
    kind: "switch", frontStyle: "six-grid", rows: [range(1, 12)],
    portCount: 16, displayModel: "US-16-XG", theme: "silver",
    specialSlots: [
      { key: "rj45_13", label: "13", port: 13, media: "rj45", row: 0 },
      { key: "rj45_14", label: "14", port: 14, media: "rj45", row: 0 },
      { key: "rj45_15", label: "15", port: 15, media: "rj45", row: 1 },
      { key: "rj45_16", label: "16", port: 16, media: "rj45", row: 1 },
    ],
  },

  // USW Flex XG  — 4× 10G RJ45, 1× 1G RJ45 PoE-in/uplink
  USWFLEXXG: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 4)],
    portCount: 5, displayModel: "USW Flex XG", theme: "white",
    specialSlots: [{ key: "uplink", label: "1G PoE-In", port: 5, media: "rj45" }],
  },

  // US XG 6 PoE  — 4× RJ45 PoE, 2× SFP+
  USXG6POE: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 4)],
    portCount: 6, displayModel: "US XG 6 PoE", theme: "silver",
    poePortRange: [1, 4],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 5 },
      { key: "sfp_2", label: "SFP+ 2", port: 6 },
    ],
  },

  // USW WAN  — WAN/LAN utility switch; keep WAN ports explicit.
  USWWAN: {
    kind: "switch", frontStyle: "single-row", rows: [],
    portCount: 4, displayModel: "USW WAN", theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 1, media: "sfp_plus" },
      { key: "sfp_2", label: "SFP+ 2", port: 2, media: "sfp_plus" },
      { key: "wan", label: "SFP+ 3", port: 3, media: "sfp_plus" },
      { key: "wan2", label: "RJ45 4", port: 4, media: "rj45" },
    ],
  },
  USWWANRJ45: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 4)],
    portCount: 4, displayModel: "USW WAN RJ45", theme: "silver",
    specialSlots: [],
  },

  // USW Mission Critical  — 9× RJ45; ports 1-8 provide PoE, port 9 is uplink.
  USWMISSIONCRITICAL: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 9)],
    portCount: 9, displayModel: "USW Mission Critical", theme: "silver",
    poePortRange: [1, 8],
    specialSlots: [],
  },

  // USW Industrial — 10× 1G RJ45, ports 1–8 provide PoE++.
  USWINDUSTRIAL: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 10)],
    portCount: 10, displayModel: "USW Industrial", theme: "silver",
    poePortRange: [1, 8],
    specialSlots: [],
  },
  USWINDUSTRIALED: {
    previewLabel: "USW Industrial (USWED05)",
    kind: "switch", frontStyle: "single-row", rows: [range(1, 10)],
    portCount: 10, displayModel: "USW Industrial", theme: "silver",
    poePortRange: [1, 10],
    specialSlots: [],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // SWITCHES — Aggregation
  // ══════════════════════════════════════════════════════════════════════════

  USL8A: {
    kind: "switch", frontStyle: "single-row", rows: [],
    portCount: 8, displayModel: "USW Aggregation", theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 1 },
      { key: "sfp_2", label: "SFP+ 2", port: 2 },
      { key: "sfp_3", label: "SFP+ 3", port: 3 },
      { key: "sfp_4", label: "SFP+ 4", port: 4 },
      { key: "sfp_5", label: "SFP+ 5", port: 5 },
      { key: "sfp_6", label: "SFP+ 6", port: 6 },
      { key: "sfp_7", label: "SFP+ 7", port: 7 },
      { key: "sfp_8", label: "SFP+ 8", port: 8 },
    ],
  },

  USAGGPRO: {
    kind: "switch", frontStyle: "single-row", rows: [],
    portCount: 32, displayModel: "USW Pro Aggregation", theme: "silver",
    specialSlots: [
      ...range(1, 28).map((p) => ({ key: `sfp_${p}`, label: `SFP+ ${p}`, port: p })),
      { key: "sfp28_1", label: "25G 1", port: 29 },
      { key: "sfp28_2", label: "25G 2", port: 30 },
      { key: "sfp28_3", label: "25G 3", port: 31 },
      { key: "sfp28_4", label: "25G 4", port: 32 },
    ],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // SWITCHES — Ultra family
  // ══════════════════════════════════════════════════════════════════════════

  // 8 total RJ45; one is PoE++ input / uplink, seven are LAN PoE out
  USWULTRA: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 7)],
    portCount: 8, displayModel: "USW Ultra", theme: "white",
    poePortRange: [1, 7],
    specialSlots: [{ key: "uplink", label: "Uplink", port: 8 }],
  },
  USWULTRA60W: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 7)],
    portCount: 8, displayModel: "USW Ultra 60W", theme: "white",
    poePortRange: [1, 7],
    specialSlots: [{ key: "uplink", label: "Uplink", port: 8, media: "rj45", row: 0 }],
  },
  USWULTRA210W: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 7)],
    portCount: 8, displayModel: "USW Ultra 210W", theme: "white",
    poePortRange: [1, 7],
    specialSlots: [{ key: "uplink", label: "Uplink", port: 8 }],
  },

  // ══════════════════════════════════════════════════════════════════════════
  // SWITCHES — Current high-density / campus families
  // ══════════════════════════════════════════════════════════════════════════

  USWLRSWITCH8POE: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 8)],
    portCount: 10, displayModel: "Long-Range Switch 8 PoE", theme: "silver",
    poePortRange: [1, 8],
    specialSlots: [
      { key: "uplink", label: "GbE RJ45 9", port: 9, media: "rj45" },
      ...opticalSlots("sfp", [10]),
    ],
  },
  USWPRO8POE: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 8)],
    portCount: 10, displayModel: "USW Pro 8 PoE", theme: "silver",
    poePortRange: [1, 8],
    specialSlots: opticalSlots("sfp_plus", [9, 10]),
  },
  USWPROXGAGGREGATION: {
    kind: "switch", frontStyle: "single-row", rows: [],
    portCount: 32, displayModel: "USW Pro XG Aggregation", theme: "silver",
    specialSlots: opticalSlots("sfp28", range(1, 32)),
  },
  EAVXG24POE: {
    kind: "switch", frontStyle: "eight-grid", rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 28, displayModel: "Enterprise Audio/Video XG 24 PoE", theme: "silver",
    poePortRange: [1, 24],
    specialSlots: opticalSlots("qsfp28", range(25, 28)),
  },
  EAVFIBER: {
    kind: "switch", frontStyle: "single-row", rows: [],
    portCount: 22, displayModel: "Enterprise Audio/Video Fiber", theme: "silver",
    specialSlots: [...opticalSlots("sfp_plus", range(1, 20)), ...opticalSlots("qsfp28", [21, 22])],
  },
  USWPROXG8POE: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 8)],
    portCount: 10, displayModel: "USW Pro XG 8 PoE", theme: "silver",
    poePortRange: [1, 8],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 9, media: "sfp_plus" },
      { key: "sfp_2", label: "SFP+ 2", port: 10, media: "sfp_plus" },
    ],
  },
  USWPROXG10POE: {
    kind: "switch", frontStyle: "single-row", rows: [range(1, 10)],
    portCount: 12, displayModel: "USW Pro XG 10 PoE", theme: "silver",
    poePortRange: [1, 10],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 11, media: "sfp_plus" },
      { key: "sfp_2", label: "SFP+ 2", port: 12, media: "sfp_plus" },
    ],
  },
  USWPROXG24: {
    kind: "switch", frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26, displayModel: "USW Pro XG 24", theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP28 1", port: 25, media: "sfp28" },
      { key: "sfp_2", label: "SFP28 2", port: 26, media: "sfp28" },
    ],
  },
  USWPROXG24POE: {
    kind: "switch", frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26, displayModel: "USW Pro XG 24 PoE", theme: "silver",
    poePortRange: [1, 24],
    specialSlots: [
      { key: "sfp_1", label: "SFP28 1", port: 25, media: "sfp28" },
      { key: "sfp_2", label: "SFP28 2", port: 26, media: "sfp28" },
    ],
  },
  USWPROXG48: {
    kind: "switch", frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52, displayModel: "USW Pro XG 48", theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP28 1", port: 49, media: "sfp28" },
      { key: "sfp_2", label: "SFP28 2", port: 50, media: "sfp28" },
      { key: "sfp_3", label: "SFP28 3", port: 51, media: "sfp28" },
      { key: "sfp_4", label: "SFP28 4", port: 52, media: "sfp28" },
    ],
  },
  USWPROXG48POE: {
    kind: "switch", frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52, displayModel: "USW Pro XG 48 PoE", theme: "silver",
    poePortRange: [1, 48],
    specialSlots: [
      { key: "sfp_1", label: "SFP28 1", port: 49, media: "sfp28" },
      { key: "sfp_2", label: "SFP28 2", port: 50, media: "sfp28" },
      { key: "sfp_3", label: "SFP28 3", port: 51, media: "sfp28" },
      { key: "sfp_4", label: "SFP28 4", port: 52, media: "sfp28" },
    ],
  },
  USWPROHD24: {
    kind: "switch", frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 28, displayModel: "USW Pro HD 24", theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25, media: "sfp_plus" },
      { key: "sfp_2", label: "SFP+ 2", port: 26, media: "sfp_plus" },
      { key: "sfp_3", label: "SFP+ 3", port: 27, media: "sfp_plus" },
      { key: "sfp_4", label: "SFP+ 4", port: 28, media: "sfp_plus" },
    ],
  },
  USWPROHD24POE: {
    kind: "switch", frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 28, displayModel: "USW Pro HD 24 PoE", theme: "silver",
    poePortRange: [1, 24],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25, media: "sfp_plus" },
      { key: "sfp_2", label: "SFP+ 2", port: 26, media: "sfp_plus" },
      { key: "sfp_3", label: "SFP+ 3", port: 27, media: "sfp_plus" },
      { key: "sfp_4", label: "SFP+ 4", port: 28, media: "sfp_plus" },
    ],
  },
  ECS24POE: {
    kind: "switch", frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26, displayModel: "ECS 24 PoE", theme: "silver",
    poePortRange: [1, 24],
    specialSlots: opticalSlots("sfp28", [25, 26], "sfp"),
  },
  ECS24S: {
    ...ECS_24S_LAYOUT,
    displayModel: "ECS 24S",
  },
  ECS24SPOE: {
    ...ECS_24S_LAYOUT,
    displayModel: "ECS 24S PoE",
    poePortRange: [1, 24],
  },
  ECS48POE: {
    kind: "switch", frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52, displayModel: "ECS 48 PoE", theme: "silver",
    poePortRange: [1, 48],
    specialSlots: opticalSlots("sfp28", range(49, 52), "sfp"),
  },
  ECS48S: {
    ...ECS_48S_LAYOUT,
    displayModel: "ECS 48S",
  },
  ECS48SPOE: {
    ...ECS_48S_LAYOUT,
    displayModel: "ECS 48S PoE",
    poePortRange: [1, 48],
  },
  ECSAGGREGATION: {
    kind: "switch", frontStyle: "single-row", rows: [],
    portCount: 54, displayModel: "ECS Aggregation", theme: "silver",
    specialSlots: [
      // Keep saved default-port keys bound to their original physical ports.
      ...opticalSlots("sfp28", range(1, 28), "sfp"),
      ...opticalSlots("sfp28", range(29, 48)),
      ...opticalSlots("qsfp28", range(49, 54)),
    ],
  },
  ECSCORE: {
    kind: "switch", frontStyle: "single-row", rows: [],
    portCount: 32, displayModel: "Enterprise Campus Switch Core", theme: "silver",
    specialSlots: opticalSlots("qsfp28", range(1, 32)),
  },

  // ══════════════════════════════════════════════════════════════════════════
  // GATEWAYS
  // ══════════════════════════════════════════════════════════════════════════

  UCI: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[1]],
    portCount: 1, displayModel: "UniFi Cable Internet", theme: "silver",
    specialSlots: [],
  },

  EFG: {
    kind: "gateway", frontStyle: "gateway-rack", rows: [[1]],
    portCount: 6, displayModel: "Enterprise Fortress Gateway", theme: "silver",
    specialSlots: [
      { key: "wan", label: "2.5G WAN", port: 2, media: "rj45" },
      { key: "sfp_1", label: "SFP+ 1", port: 3 },
      { key: "sfp_2", label: "SFP+ 2", port: 4 },
      { key: "wan2", label: "25G WAN", port: 5, media: "sfp28" },
      { key: "sfp28_2", label: "25G 2", port: 6, media: "sfp28" },
    ],
  },
  EFCORE: {
    kind: "gateway", frontStyle: "gateway-rack", rows: [[...range(1, 8), 10]],
    portCount: 18, displayModel: "Enterprise Firewall Core", theme: "silver",
    specialSlots: [
      { key: "wan", label: "10G RJ45 WAN", port: 9, media: "rj45" },
      ...opticalSlots("sfp28", range(11, 14)).map((slot) =>
        slot.port === 13 ? { ...slot, key: "wan2", label: "25G SFP28 WAN" } : slot
      ),
      // The controller reserves four API indices per QSFP28 cage for breakout.
      ...opticalSlots("qsfp28", range(15, 18)).map((slot, index) => {
        const apiPort = 15 + index * 4;
        return slot.port === 17
          ? { ...slot, key: "wan3", label: "100G QSFP28 WAN", apiPort }
          : { ...slot, apiPort };
      }),
    ],
  },
  UDMPROMAX: {
    kind: "gateway", frontStyle: "gateway-rack", rows: [range(1, 8)],
    portCount: 11, displayModel: "UDM Pro Max", theme: "silver",
    specialSlots: [
      { key: "wan", label: "WAN", port: 9 },
      { key: "sfp_1", label: "SFP+ 1", port: 10 },
      { key: "sfp_2", label: "SFP+ 2", port: 11 },
    ],
  },
  UDMBEAST: {
    kind: "gateway", frontStyle: "gateway-rack", rows: [[...range(1, 8), 10]],
    portCount: 14, displayModel: "UDM Beast", theme: "silver",
    specialSlots: [
      { key: "wan", label: "10G WAN", port: 9, media: "rj45" },
      ...opticalSlots("sfp_plus", [11, 12]),
      ...opticalSlots("sfp28", [13, 14]),
    ],
  },
  UCGULTRA: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[1, 2, 3, 4]],
    portCount: 5, displayModel: "Cloud Gateway Ultra", theme: "white",
    specialSlots: [{ key: "wan", label: "WAN", port: 5 }],
  },
  UDR7: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[1, 2, 3]],
    portCount: 5, displayModel: "Dream Router 7", theme: "white",
    supportsIntegratedWifi: true,
    supportsIntegratedPorts: true,
    supportsHybridLayouts: true,
    preserveDeclaredRows: true,
    apFrontStyle: "ap-dream-router",
    specialSlots: [
      { key: "wan", label: "WAN", port: 4 },
      { key: "sfp_1", label: "SFP+ WAN", port: 5 },
    ],
  },
  UCGMAX: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[1, 2, 3, 4]],
    portCount: 5, displayModel: "Cloud Gateway Max", theme: "white",
    specialSlots: [{ key: "wan", label: "WAN", port: 5 }],
  },
  UCGINDUSTRIAL: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[2, 3, 4]],
    portCount: 6, displayModel: "Cloud Gateway Industrial", theme: "white",
    specialSlots: [
      { key: "wan", label: "2.5G RJ45 WAN", port: 1, media: "rj45" },
      { key: "wan2", label: "10G RJ45 WAN", port: 5, media: "rj45" },
      { key: "sfp_1", label: "SFP+ WAN", port: 6, media: "sfp_plus" },
    ],
  },
  UCGFIBER: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[1, 2, 3, 4]],
    portCount: 7, displayModel: "Cloud Gateway Fiber", theme: "white",
    poePortRange: [4, 4],
    specialSlots: [
      { key: "wan",   label: "WAN",      port: 5 },
      { key: "sfp_1", label: "SFP+ LAN", port: 6 },
      { key: "sfp_2", label: "SFP+ WAN", port: 7 },
    ],
  },
  UDM: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[1, 2, 3, 4]],
    portCount: 5, displayModel: "Dream Machine", theme: "white",
    supportsIntegratedWifi: true,
    supportsIntegratedPorts: true,
    supportsHybridLayouts: true,
    preserveDeclaredRows: true,
    apFrontStyle: "ap-dream-machine",
    specialSlots: [{ key: "wan", label: "WAN", port: 5 }],
  },
  UDR: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[1, 2, 3, 4]],
    portCount: 5, displayModel: "Dream Router", theme: "white",
    supportsIntegratedWifi: true,
    supportsIntegratedPorts: true,
    supportsHybridLayouts: true,
    preserveDeclaredRows: true,
    apFrontStyle: "ap-dream-router",
    specialSlots: [{ key: "wan", label: "WAN", port: 5 }],
  },
  UDMPRO: {
    kind: "gateway", frontStyle: "gateway-rack", rows: [range(1, 8)],
    portCount: 11, displayModel: "UDM Pro", theme: "silver",
    rj45_odd_even: true,
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 10, row: 0 },
      { key: "wan",   label: "WAN",    port: 9,  media: "rj45", row: 1 },
      { key: "sfp_2", label: "SFP+ 2", port: 11, row: 1 },
    ],
  },
  UDMPROSE: {
    kind: "gateway", frontStyle: "gateway-rack", rows: [range(1, 8)],
    portCount: 11, displayModel: "UDM SE", theme: "silver",
    specialSlots: [
      { key: "wan",   label: "WAN",    port: 9  },
      { key: "sfp_1", label: "SFP+ 1", port: 10 },
      { key: "sfp_2", label: "SFP+ 2", port: 11 },
    ],
  },
  UX: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[1]],
    portCount: 2, displayModel: "UniFi Express", theme: "white",
    specialSlots: [{ key: "wan", label: "WAN", port: 2 }],
  },
  UX7: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[1]],
    portCount: 2, displayModel: "UniFi Express 7", theme: "white",
    specialSlots: [{ key: "wan", label: "10G RJ45 WAN", port: 2, media: "rj45" }],
  },
  UDR5GMAX: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[1, 2, 3]],
    portCount: 5, displayModel: "UDR 5G Max", theme: "white",
    interfacePorts: { eth0: 1, eth1: 2, eth2: 3, eth3: 4, eth4: 5 },
    specialSlots: [
      { key: "wan", label: "2.5G RJ45 WAN", port: 4, media: "rj45" },
      { key: "sfp_1", label: "SFP+ WAN", port: 5, media: "sfp_plus" },
    ],
  },
  UDW: {
    kind: "gateway", frontStyle: "gateway-rack", rows: [range(1, 12)],
    portCount: 15, displayModel: "Dream Wall", theme: "white",
    supportsIntegratedWifi: true,
    supportsIntegratedPorts: true,
    supportsHybridLayouts: true,
    preserveDeclaredRows: true,
    apFrontStyle: "ap-in-wall",
    poePortRange: [1, 12],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ LAN", port: 13, apiPort: 17, media: "sfp_plus" },
      { key: "wan", label: "2.5G WAN", port: 14, apiPort: 19, media: "rj45" },
      { key: "sfp_2", label: "SFP+ WAN", port: 15, apiPort: 20, media: "sfp_plus" },
    ],
  },
  UXGMAX: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[1, 2, 3, 4]],
    portCount: 5, displayModel: "UXG Max", theme: "white",
    specialSlots: [{ key: "wan", label: "WAN", port: 5 }],
  },
  UXGFIBER: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [range(1, 4)],
    portCount: 7, displayModel: "Gateway Fiber", theme: "white",
    poePortRange: [4, 4],
    specialSlots: [
      { key: "wan", label: "10G RJ45 WAN", port: 5, media: "rj45" },
      { key: "sfp_1", label: "SFP+ LAN", port: 6, media: "sfp_plus" },
      { key: "sfp_2", label: "SFP+ WAN", port: 7, media: "sfp_plus" },
    ],
  },
  UXGENTERPRISE: {
    kind: "gateway", frontStyle: "gateway-rack", rows: [[2]],
    portCount: 6, displayModel: "Gateway Enterprise", theme: "silver",
    specialSlots: [
      { key: "wan", label: "2.5G WAN", port: 1, media: "rj45" },
      ...opticalSlots("sfp_plus", [3, 4]),
      { key: "wan2", label: "25G WAN", port: 5, media: "sfp28" },
      { key: "sfp28_2", label: "SFP28 6", port: 6, media: "sfp28" },
    ],
  },
  UTR: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[2]],
    portCount: 2, displayModel: "UniFi Travel Router", theme: "white",
    specialSlots: [{ key: "wan", label: "WAN", port: 1 }],
  },
  UXGPRO: {
    kind: "gateway", frontStyle: "gateway-rack", rows: [[1]],
    portCount: 4, displayModel: "UXG-Pro", theme: "silver",
    specialSlots: [
      { key: "wan",   label: "WAN",      port: 2 },
      { key: "sfp_1", label: "SFP+ LAN", port: 3 },
      { key: "sfp_2", label: "SFP+ WAN", port: 4 },
    ],
  },
  UXGL: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[1]],
    portCount: 2, displayModel: "UXG-Lite", theme: "white",
    specialSlots: [{ key: "wan", label: "WAN", port: 2 }],
  },
  UGW3: {
    kind: "gateway", frontStyle: "gateway-single-row", rows: [[2]],
    portCount: 3, displayModel: "UniFi Security Gateway", theme: "white",
    interfacePorts: { eth0: 1, eth1: 2, eth2: 3 },
    specialSlots: [
      { key: "wan",  label: "WAN",   port: 1 },
      { key: "wan2", label: "WAN2/LAN2", port: 3 },
    ],
  },
  UGW4: {
    kind: "gateway", frontStyle: "gateway-rack", rows: [[3, 4]],
    portCount: 6, displayModel: "USG Pro 4", theme: "silver",
    interfacePorts: { eth0: 3, eth1: 4, eth2: 1, eth3: 2 },
    specialSlots: [
      { key: "wan",   label: "WAN 1", port: 1 },
      { key: "wan2",  label: "WAN 2", port: 2 },
      { key: "sfp_1", label: "SFP 1", port: 5 },
      { key: "sfp_2", label: "SFP 2", port: 6 },
    ],
  },
  UGWXG: {
    kind: "gateway", frontStyle: "gateway-rack", rows: [range(2, 8)],
    portCount: 9, displayModel: "USG XG 8", theme: "silver",
    specialSlots: [
      { key: "wan2", label: "WAN 2", port: 1 },
      { key: "wan", label: "WAN", port: 9 },
    ],
  },
};

// Keep saved preview IDs and direct registry lookups without duplicating picker entries.
const LEGACY_MODEL_KEYS = Object.freeze({
  U7IW: "UAPACIW",
  U7LR: "UAPACLR",
  U7MSH: "UAPACM",
  UKPW: "U7OUTDOOR",
  USC8: "US8",
  USL8LPB: "USL8LP",
  USL16LPB: "USL16LP",
  USW24P: "USL24P",
  USW48P: "USL48P",
  UDRULT: "UCGULTRA",
  U7ENTERPRISE: "U7PROMAX",
  UDBSWITCH: "UDBS",
});

for (const [key, target] of Object.entries(LEGACY_MODEL_KEYS)) {
  Object.defineProperty(MODEL_REGISTRY, key, { value: MODEL_REGISTRY[target], enumerable: false });
}

export function previewSelectionId(deviceId) {
  if (!deviceId?.startsWith("fake:")) return deviceId;
  const key = deviceId.slice(5);
  return Object.hasOwn(LEGACY_MODEL_KEYS, key) ? `fake:${LEGACY_MODEL_KEYS[key]}` : deviceId;
}

export function getFakeDevices() {
  return Object.entries(MODEL_REGISTRY).map(([modelKey, model]) => ({
    id: `fake:${modelKey}`,
    label: model.previewLabel ?? model.displayModel,
    model: model.displayModel,
    type: model.kind,
  }));
}

export function validateModelLayoutEntry(key, entry) {
  const issues = [];
  const rows = Array.isArray(entry?.rows) ? entry.rows : [];
  const numberedPorts = rows.flat().filter((p) => Number.isInteger(p));
  const specialPorts = (entry?.specialSlots || []).map((s) => s?.port).filter((p) => Number.isInteger(p));
  const allPorts = [...numberedPorts, ...specialPorts];

  if (entry?.kind === "access_point" && !AP_FRONT_STYLES.has(entry?.frontStyle)) {
    issues.push(`unknown access point frontStyle: ${entry?.frontStyle}`);
  }

  const duplicates = allPorts.filter((p, i) => allPorts.indexOf(p) !== i);
  if (duplicates.length) {
    issues.push(`duplicate port numbers: ${[...new Set(duplicates)].join(", ")}`);
  }

  if (entry?.portCount != null && allPorts.length !== entry.portCount) {
    issues.push(`portCount=${entry.portCount} but rows+specialSlots=${allPorts.length}`);
  }

  if (numberedPorts.some((p) => specialPorts.includes(p))) {
    issues.push("numbered rows overlap with special slots");
  }

  if (numberedPorts.some((p) => p < 1) || specialPorts.some((p) => p < 1)) {
    issues.push("ports must start at 1");
  }

  const maxPort = allPorts.length ? Math.max(...allPorts) : 0;
  if (entry?.portCount != null && maxPort > entry.portCount) {
    issues.push(`highest port ${maxPort} exceeds portCount ${entry.portCount}`);
  }

  if (entry?.poePortRange) {
    const [start, end] = entry.poePortRange;
    if (!Number.isInteger(start) || !Number.isInteger(end) || start > end) {
      issues.push("invalid poePortRange");
    } else {
      for (let p = start; p <= end; p += 1) {
        if (!numberedPorts.includes(p)) {
          issues.push(`poePortRange includes non-numbered/special port ${p}`);
          break;
        }
      }
    }
  }

  return issues;
}

export function validateModelRegistry() {
  return Object.entries(MODEL_REGISTRY).map(([key, entry]) => ({
    key,
    issues: validateModelLayoutEntry(key, entry),
  }));
}

// Model codes are from the UniFi Network hardware catalogue and Ubiquiti product catalogue.
export const MODEL_ALIASES = Object.freeze({
  // UniFi Network hardware codes and short names can differ from the SKU.
  U7ENT: "U7PROMAX",
  G7LT: "U7LITE",
  UKPRO: "U7OUTDOOR",
  U7PO: "U7PROOUTDOOR",
  U7POEU: "U7PROOUTDOOR",
  U7PROIW: "U7PROWALL",
  U7PROW: "U7PROWALL",
  U7PROXGW: "U7PROXGWALL",
  E7C: "E7CAMPUS",
  E7CEU: "E7CAMPUS",
  E7CI: "E7CAMPUSINDOOR",
  E7A: "E7AUDIENCE",
  E7AEU: "E7AUDIENCE",
  E7AI: "E7AUDIENCEINDOOR",
  UNIFIACHD: "UAPHD",
  UNIFIACINWALL: "UAPACIW",
  UNIFIACINWALLAPPRO: "UAPACIWPRO",
  UNIFIACPRO: "UAPACPRO",
  UAPV2: "UAP",
  U7SHDV2: "UAPSHD",
  "5GLINKOUTDOOR": "UMBBE631",
  U5GLINKOUTDOOR: "UMBBE631",
  U5GMAXOUTDOOR: "UMBBE631",
  UACCMPOEAF: "UDB",
  UACCEA03: "UDBIOT",
  UDBSW: "UDBS",
  UDBSECTOR: "UDBPROSECTOR",
  UDMP: "UDMPRO",
  UNIFIDREAMMACHINEPRO: "UDMPRO",
  UNIFISECURITYGATEWAY: "UGW3",
  UDR5G: "UDR5GMAX",
  UCGA6AD: "UCGINDUSTRIAL",
  UXMAX: "UX7",
  UNIFISWITCHAT24250W: "US24P250",
  UNIFISWITCH48AT500W: "US48P500",
  UNIFISWITCH48AT750W: "US48P750",
  UNIFISWITCH48: "US48",
  UNIFISWITCHPOE24: "USL24P",
  UNIFISWITCHPOE48: "USL48P",
  UNIFIENTERPRISESWITCH48POE: "US648P",
  UNIFIENTERPRISESWITCHXG24: "USXG24",
  US16XG: "USXG",
  US24XG: "USXG24",
  USWMINI: "USMINI",
  USWFLEXMINI: "USMINI",
  USM25G5: "USWFLEX25G5",
  USWFLEXMINI25G: "USWFLEX25G5",
  SWITCHFLEXMINI25G: "USWFLEX25G5",
  USM25G8: "USWFLEX25G8",
  USM25G8P: "USWFLEX25G8POE",
  USI8P: "USWINDUSTRIALED",
  USPH24: "USWPROHD24",
  USPH24P: "USWPROHD24POE",
  USPXG8P: "USWPROXG8POE",
  USPXG10P: "USWPROXG10POE",
  USWPXG24: "USWPROXG24",
  USWPXG24P: "USWPROXG24POE",
  USWPXG48: "USWPROXG48",
  USWPXG48P: "USWPROXG48POE",
  EAS24P: "ECS24POE",
  EAS24SP: "ECS24SPOE",
  EAS48P: "ECS48POE",
  EAS48SP: "ECS48SPOE",
  ECSAGG: "ECSAGGREGATION",
  WRS3F: "USWWAN",
  WRS3: "USWWANRJ45",
  UPS23: "USWDA24",
  UPS24: "USWDA24",
  UPS25: "USWDA25",
  UPS26: "USWDA25",
  UPS2U: "USWDA25",
  UPS2UPRO: "USPDA2B",
  UPSTOWER: "USWDA24",
  S224250: "US24P250",
  S224500: "US24P500",
  S248500: "US48P500",
  S248750: "US48P750",
  US24250W: "US24P250",
  US24500W: "US24P500",
  US48G1: "US48",
  US48500W: "US48P500",
  US48750W: "US48P750",
  USC8P450: "USWINDUSTRIAL",
  UPS2UPROEU: "USPDA2C",
  USWDA23: "USWDA24",
  USWDA26: "USWDA25",
  UPSTOWERUS: "USWDA24",
  UPSTOWEREU: "USWDA24",
  UPS2UUS: "USWDA25",
  UPS2UEU: "USWDA25",
  U2IW: "UAPIW",
  U2L48: "UAPLR",
  U2LV2: "UAPLR",
  U2S48: "UAP",
  U2SV2: "UAP",
  U6MP: "U6MESHPRO",
  ACCESSPOINTU6MESHPRO: "U6MESHPRO",
  U7E: "UAPAC",
  U7EV2: "UAPAC",
  U7IWP: "UAPACIWPRO",
  U7P: "UAPPRO",
  U7SHD: "UAPSHD",
  UAPACHD: "UAPHD",
  UAPACSHD: "UAPSHD",
  UAE6: "U6EXTENDER",
  UAIW6: "U6IW",
  U6ENTIW: "U6ENTERPRISEIW",
  UHDIW: "UAPIWHD",
  G7IW: "UAPA6A5",
  U7PIW: "U7PROWALL",
  UNIFIAPACINWALL: "UAPACIW",
  UNIFIAPACINWALLPRO: "UAPACIWPRO",
  UNIFIAPINWALLHD: "UAPIWHD",
  UAPACINWALL: "UAPACIW",
  UAPACINWALLPRO: "UAPACIWPRO",
  UAPINWALLHD: "UAPIWHD",
  U6INWALL: "U6IW",
  U6ENTERPRISEINWALL: "U6ENTERPRISEIW",
  U7INWALL: "UAPA6A5",
  UAPA693: "U7LITE",
  UAPA697: "E7",
  UAPA698: "E7CAMPUS",
  UAPA699: "E7AUDIENCE",
  UAPA69E: "U7MESH",
  UAPA6A6: "U7PROOUTDOOR",
  UAPA6AB: "E7AUDIENCE",
  UAPA6AC: "U7PROXGS",
  UAPA6AE: "U7PROXG",
  UAPA6BA: "U7PROXGWALL",
  UDBA69F: "UDBS",
  UDBE802: "UDBPROSECTOR",
  UDMA6AD: "UCGINDUSTRIAL",
  UDMA6B9: "UDR5GMAX",
  UDMB: "UAPBEACONHD",
  DREAMMACHINEPRO: "UDMPRO",
  DREAMMACHINESPECIALEDITION: "UDMPROSE",
  UFLHD: "UAPFLEXHD",
  UTREA06: "UTR",
  UXSDM: "UWBXG",
  UXBSDM: "UWBXG",
  UDMEA4B: "EFCORE",
  ENTERPRISEFIREWALLCORE: "EFCORE",
  UDMEA4C: "UDMBEAST",
  UDMA6A8: "UCGFIBER",
  UCGF: "UCGFIBER",
  UXGA6AA: "UXGFIBER",
  GATEWAYFIBER: "UXGFIBER",
  UXGENT: "UXGENTERPRISE",
  GATEWAYENTERPRISE: "UXGENTERPRISE",
  USWED99: "USWLRSWITCH8POE",
  LONGRANGESWITCH8POE: "USWLRSWITCH8POE",
  USLP8P: "USWPRO8POE",
  PRO8POE: "USWPRO8POE",
  SWITCHPRO8POE: "USWPRO8POE",
  USWF001: "EAVXG24POE",
  EAV24POE: "EAVXG24POE",
  ENTERPRISEAUDIOVIDEOXG24POE: "EAVXG24POE",
  SWITCHENTERPRISEAVXG24POE: "EAVXG24POE",
  USWF002: "EAVFIBER",
  EAVAGGREGATION: "EAVFIBER",
  ENTERPRISEAUDIOVIDEOFIBER: "EAVFIBER",
  SWITCHENTERPRISEAVFIBER: "EAVFIBER",
  USWF003: "USWPROXGAGGREGATION",
  PROXGAGGREGATION: "USWPROXGAGGREGATION",
  SWITCHPROXGAGGREGATION: "USWPROXGAGGREGATION",
  USWF005: "ECS24S",
  ENTERPRISECAMPUS24S: "ECS24S",
  SWITCHENTERPRISECAMPUS24S: "ECS24S",
  USWF007: "ECS48S",
  ENTERPRISECAMPUS48S: "ECS48S",
  SWITCHENTERPRISECAMPUS48S: "ECS48S",
  USWF07D: "ECSCORE",
  ENTERPRISECAMPUSSWITCHCORE: "ECSCORE",
  SWITCHENTERPRISECAMPUSCORE: "ECSCORE",
  UAPA6AF: "E7AUDIENCEINDOOR",
  UAPA6BC: "E7CAMPUSINDOOR",
  UAPA6BE: "U7INDUSTRIAL",
  UAPA6BF: "U7MESHWALL",
  UAPA6B3: "G7LR",
  U7LONGRANGE: "G7LR",
  ACCESSPOINTU7LONGRANGE: "G7LR",
  UAPL6: "U6PLUS",
});

function exactModelKey(candidate) {
  return MODEL_REGISTRY[candidate] ? candidate : MODEL_ALIASES[candidate] ?? null;
}

function exactModelId(modelId, product) {
  // UDB names the original bridge as a SKU and the Pro as a controller code.
  // HA's UniFi integration supplies the raw controller code in model alone.
  if ((!modelId || modelId === "UDB") && normalizeModelIdentifier(product) === "UDB") return "UDBPRO";
  if (modelId === "UDB" && ["UDBPRO", "DEVICEBRIDGEPRO"].includes(normalizeModelIdentifier(product))) {
    return "UDBPRO";
  }
  return exactModelKey(modelId);
}

export function resolveExactModelKey(device) {
  return exactModelId(normalizeModelIdentifier(device?.model_id), device?.model)
    ?? exactModelKey(normalizeModelIdentifier(device?.model));
}

export function resolveModelKey(device) {
  const modelId = normalizeModelIdentifier(device?.model_id);
  const candidates = [device?.model_id, device?.model, device?.hw_version, device?.name, device?.name_by_user]
    .filter(Boolean)
    .map(normalizeModelIdentifier);

  const exactId = exactModelId(modelId, device?.model);
  if (exactId) return exactId;
  if (modelId.includes("UDM67A")) return "UDMPRO";

  const productCandidates = [device?.model, device?.hw_version]
    .filter(Boolean)
    .map(normalizeModelKey);
  const hasAmbiguousDreamMachineId = !modelId || modelId.includes("UDMA67A");
  if (hasAmbiguousDreamMachineId && productCandidates.some((candidate) =>
    candidate.includes("UDR7") || candidate.includes("DREAMROUTER7")
  )) {
    return "UDR7";
  }

  for (const candidate of candidates) {
    if (!candidate) continue;

    const exactKey = exactModelKey(candidate);
    if (exactKey) return exactKey;

    if (candidate === "USPSTRIP" || candidate === "SMARTPOWERSTRIP") return "UP6";
    if (["USPPDUPRO", "SMARTPOWERPDUPRO", "POWERDISTRIBUTIONPRO"].includes(candidate)) return "USPPDUP";

    if (candidate.includes("UDMPROSE"))           return "UDMPROSE";
    if (candidate.includes("UDMPROMAX"))          return "UDMPROMAX";
    if (candidate.includes("DREAMMACHINEPROMAX")) return "UDMPROMAX";
    if (candidate.includes("UDMBEAST"))           return "UDMBEAST";
    if (candidate.includes("DREAMMACHINEBEAST"))  return "UDMBEAST";
    if (candidate === "EFG" || candidate.includes("UDMENT") || candidate.includes("ENTERPRISEFORTRESSGATEWAY")) return "EFG";
    if (candidate.includes("UDMSE"))              return "UDMPROSE";
    if (candidate.includes("DREAMMACHINESE"))     return "UDMPROSE";
    if (candidate.includes("DREAMMACHINEPROSE"))  return "UDMPROSE";
    if (candidate.includes("UDMPRO"))             return "UDMPRO";
    if (candidate === "UAP")                      return "UAP";
    if (candidate.includes("BZ2LR"))              return "UAPLR";
    if (candidate.includes("BZ2LZ"))              return "UAPLR";
    if (candidate.includes("BZ2"))                return "UAP";
    if (candidate === "U5O")                      return "UAPOUTDOOR5";
    if (candidate.includes("UAPLR"))              return "UAPLR";
    if (candidate.includes("UAPPRO"))             return "UAPPRO";
    if (candidate.includes("UAPACMESHPRO") || candidate.includes("UAPACMPRO")) return "UAPACMPRO";
    if (candidate.includes("UAPACMESH"))          return "UAPACM";
    if (candidate.includes("UAPACM"))             return "UAPACM";
    if (candidate.includes("UAPACLR"))            return "UAPACLR";
    if (candidate.includes("UAPACLITE"))          return "UAPACLITE";
    if (candidate.includes("U7PG2"))              return "UAPACPRO";
    if (candidate === "U7LT")                     return "UAPACLITE";
    if (candidate === "U7HD")                     return "UAPHD";
    if (candidate.includes("UMBBE634"))           return "UMBBE634";
    if (candidate.includes("UNIFI5GBACKUP"))      return "UMBBE634";
    if (candidate.includes("UACCMPOEAF"))         return "UDB";
    if (candidate.includes("UAPACPRO"))           return "UAPACPRO";
    if (candidate.includes("UAPACIWPRO") || candidate.includes("UAPACINWALLPRO")) return "UAPACIWPRO";
    if (candidate.includes("UAPACIW") || candidate.includes("UAPACINWALL")) return "UAPACIW";
    if (candidate === "UHDIW" || candidate.includes("UAPIWHD") || candidate.includes("UAPINWALLHD") || candidate.includes("UNIFIAPINWALLHD")) return "UAPIWHD";
    if (candidate === "UAPIW" || candidate.includes("UNIFIAPINWALL")) return "UAPIW";
    if (candidate.includes("UAPAC"))              return "UAPAC";
    if (candidate.includes("UAPNANOHD"))          return "UAPNANOHD";
    if (candidate.includes("UAPFLEXHD"))          return "UAPFLEXHD";
    if (candidate.includes("UAPBEACONHD"))        return "UAPBEACONHD";
    if (candidate.includes("UAPSHD"))             return "UAPSHD";
    if (candidate.includes("UXSDM"))              return "UWBXG";
    if (candidate.includes("UCXG"))               return "UAPXG";
    if (candidate.includes("UAPXG"))              return "UAPXG";
    if (candidate.includes("U7NHD"))              return "UAPNANOHD";
    if (candidate.includes("UAPHD"))              return "UAPHD";
    if (candidate.includes("U6ENTERPRISEIW") || candidate.includes("U6ENTERPRISEINWALL")) return "U6ENTERPRISEIW";
    if (candidate.includes("U6ENTIW"))            return "U6ENTERPRISEIW";
    if (candidate.includes("U6ENTERPRISE"))       return "U6ENTERPRISE";
    if (candidate.includes("U6ENT"))              return "U6ENTERPRISE";
    if (candidate === "U6M")                      return "U6MESH";
    if (candidate.includes("U6MESH"))             return "U6MESH";
    if (candidate.includes("U6PLUS"))             return "U6PLUS";
    if (candidate.includes("U6PRO"))              return "U6PRO";
    if (candidate.includes("U6LR"))               return "U6LR";
    if (candidate.includes("U6LITE"))             return "U6LITE";
    if (candidate.includes("U6IW") || candidate.includes("U6INWALL")) return "U6IW";
    if (candidate.includes("U6EXTENDER"))         return "U6EXTENDER";
    if (candidate.includes("U6EXT"))              return "U6EXTENDER";
    if (candidate.includes("UAP6MP"))             return "U6PRO";
    if (candidate.includes("UAP6"))               return "U6LR";
    if (candidate.includes("UALR6"))              return "U6LR";
    if (candidate.includes("UAL6"))               return "U6LITE";
    if (candidate.includes("UAM6"))               return "U6MESH";
    if (candidate.includes("U6MESHPRO"))          return "U6MESHPRO";
    if (candidate.includes("U7MP"))               return "UAPACMPRO";
    if (candidate.includes("U7IWP"))              return "UAPACIWPRO";
    if (candidate.includes("U7IW"))               return "U7IW";
    if (candidate.includes("U7INWALL"))           return "UAPA6A5";
    if (candidate.includes("UAPA6A5"))            return "UAPA6A5";
    if (candidate.includes("G7LR"))               return "G7LR";
    if (candidate.includes("U7LR"))               return "U7LR";
    if (candidate.includes("U7MSH"))              return "U7MSH";
    if (candidate.includes("U7MESHWALL"))         return "U7MESHWALL";
    if (candidate.includes("U7MESH"))             return "U7MESH";
    if (candidate.includes("U7INDUSTRIAL"))       return "U7INDUSTRIAL";
    if (candidate.includes("U7LITE"))             return "U7LITE";
    if (candidate.includes("U7ULTRA"))            return "U7LITE";
    if (candidate.includes("U7UKU"))              return "UKULTRA";
    if (candidate.includes("U7ENT"))              return "U7PROMAX";
    if (candidate.includes("U7PROXGWALL"))        return "U7PROXGWALL";
    if (candidate.includes("U7PIW"))              return "U7PROWALL";
    if (candidate.includes("U7PROWALL"))          return "U7PROWALL";
    if (candidate.includes("UAPA6A4"))            return "U7PROXGS";
    if (candidate.includes("UAPA6A9"))            return "U7PROXG";
    if (candidate.includes("U7PROXGS"))           return "U7PROXGS";
    if (candidate.includes("U7PROXG"))            return "U7PROXG";
    if (candidate.includes("U7PROMAX"))           return "U7PROMAX";
    if (candidate.includes("UAPA6B0"))            return "U7PROOUTDOOR";
    if (candidate.includes("U7PROOUTDOOR"))       return "U7PROOUTDOOR";
    if (candidate.includes("U7PRO"))              return "U7PRO";
    if (candidate.includes("U7OUTDOOR"))          return "U7OUTDOOR";
    if (candidate.includes("UKPW"))               return "UKPW";
    if (candidate.includes("UWBXG"))              return "UWBXG";
    if (candidate.includes("UAPA6B1"))            return "E7CAMPUS";
    if (candidate.includes("E7CAMPUSINDOOR"))     return "E7CAMPUSINDOOR";
    if (candidate.includes("E7CAMPUS"))           return "E7CAMPUS";
    if (candidate.includes("E7AUDIENCEINDOOR"))   return "E7AUDIENCEINDOOR";
    if (candidate.includes("E7AUDIENCE"))         return "E7AUDIENCE";
    if (candidate === "E7" || candidate.startsWith("E7")) return "E7";
    if (candidate.includes("UKULTRA"))            return "UKULTRA";
    if (candidate.includes("UBBXG") || candidate.includes("BUILDINGBRIDGEXG")) return "UBBXG";
    if (candidate === "UBB" || candidate.includes("BUILDINGBRIDGE")) return "UBB";
    if (candidate.includes("UAIRWIRE") || candidate.includes("AIRWIRE")) return "UAIRWIRE";
    if (candidate.includes("UDBPROSECTOR") || candidate.includes("DEVICEBRIDGEPROSECTOR")) return "UDBPROSECTOR";
    if (candidate.includes("UDBPRO") || candidate.includes("DEVICEBRIDGEPRO")) return "UDBPRO";
    if (candidate === "UDBS" || candidate.includes("UDBSWITCH") || candidate.includes("DEVICEBRIDGESWITCH")) return "UDBS";
    if (candidate.includes("UDBIOT") || candidate.includes("DEVICEBRIDGEIOT")) return "UDBIOT";
    if (candidate === "UDB" || candidate.includes("DEVICEBRIDGE")) return "UDB";
    if (candidate === "UCI" || candidate === "UNIFICABLEINTERNET") return "UCI";
    if (candidate.includes("UCGFIBER"))           return "UCGFIBER";
    if (candidate.includes("CLOUDGATEWAYFIBER"))  return "UCGFIBER";
    if (candidate === "UDM")                      return "UDM";
    if (candidate.includes("DREAMMACHINE"))       return "UDM";
    if (candidate.includes("UDM67A"))             return "UDMPRO";
    if (candidate.includes("UDMA67A"))            return "UDM";
    if (candidate.includes("UDR7"))               return "UDR7";
    if (candidate.includes("DREAMROUTER7"))       return "UDR7";
    if (candidate.includes("UDR5GMAX"))           return "UDR5GMAX";
    if (candidate.includes("DREAMROUTER5GMAX"))   return "UDR5GMAX";
    if (candidate === "UDR")                      return "UDR";
    if (candidate.includes("DREAMROUTER"))        return "UDR";
    if (candidate.includes("UDRULT"))             return "UDRULT";
    if (candidate.includes("UCGULTRA"))           return "UCGULTRA";
    if (candidate.includes("CLOUDGATEWAYULTRA"))  return "UCGULTRA";
    if (candidate.includes("UCGMAX"))             return "UCGMAX";
    if (candidate.includes("CLOUDGATEWAYMAX"))    return "UCGMAX";
    if (candidate.includes("UCGINDUSTRIAL"))      return "UCGINDUSTRIAL";
    if (candidate.includes("CLOUDGATEWAYINDUSTRIAL")) return "UCGINDUSTRIAL";
    if (EXPRESS_7_MODEL_IDS.has(candidate) || candidate.includes("UNIFIEXPRESS7")) return "UX7";
    if (candidate === "UX" || candidate === "UEX" || candidate.includes("UNIFIEXPRESS")) return "UX";
    if (candidate === "UTR" || candidate.includes("UNIFITRAVELROUTER")) return "UTR";
    if (candidate.includes("UXGMAX") || candidate.includes("UXGB")) return "UXGMAX";
    if (candidate === "UXG" || candidate.includes("UXGLITE")) return "UXGL";
    if (candidate.includes("UXGFIBER"))          return "UXGFIBER";
    if (candidate === "UDW" || candidate.includes("DREAMWALL")) return "UDW";
    if (candidate === "UXGPRO")                   return "UXGPRO";
    if (candidate.includes("UXGPRO"))             return "UXGPRO";
    if (candidate === "UXGL")                     return "UXGL";
    if (candidate.includes("UXGLITE"))            return "UXGL";
    if (candidate.includes("UXGL"))               return "UXGL";
    if (candidate === "UGW3")                     return "UGW3";
    if (candidate.includes("USG3P"))              return "UGW3";
    if (candidate.includes("USG3"))               return "UGW3";
    if (candidate === "UGW4")                     return "UGW4";
    if (candidate === "USGPRO")                   return "UGW4";
    if (candidate.includes("USGPRO4"))            return "UGW4";
    if (candidate.includes("USG4"))               return "UGW4";
    if (candidate === "UGWXG")                    return "UGWXG";
    if (candidate.includes("USGXG8"))             return "UGWXG";

    if (candidate === "USAGGPRO")                 return "USAGGPRO";
    if (candidate.includes("PROAGGREGATION"))     return "USAGGPRO";
    if (candidate.includes("AGGREGATIONPRO"))     return "USAGGPRO";
    if (candidate === "USWF066")                  return "ECSAGGREGATION";
    if (candidate === "USWF067")                  return "ECS24POE";
    if (candidate === "USWF069")                  return "ECS48POE";
    if (candidate === "USWF004")                  return "ECS24SPOE";
    if (candidate === "USWF006")                  return "ECS48SPOE";
    if (candidate === "USL8A")                    return "USL8A";
    if (candidate.includes("USWAGGREGATION"))     return "USL8A";
    if (candidate.includes("SWITCHAGGREGATION"))  return "USL8A";

    if (candidate === "US648P")                   return "US648P";
    if (candidate.includes("ENTERPRISE48"))       return "US648P";
    if (candidate === "US624P")                   return "US624P";
    if (candidate.includes("ENTERPRISE24"))       return "US624P";
    if (candidate === "USXG24")                   return "USXG24";
    if (candidate.includes("USWENTERPRISEXG24"))  return "USXG24";
    if (candidate.includes("ENTERPRISEXG24"))     return "USXG24";
    if (candidate === "US68P")                    return "US68P";
    if (candidate.includes("ENTERPRISE8"))        return "US68P";
    if (candidate === "USWED42")                  return "USWPROXG48POE";
    if (candidate === "USWED43")                  return "USWPROXG48";
    if (candidate === "USWED44")                  return "USWPROXG24POE";
    if (candidate === "USWED45")                  return "USWPROXG24";
    if (candidate === "USWED72")                  return "USWPROHD24POE";
    if (candidate === "USWED73")                  return "USWPROHD24";
    if (candidate === "USWED74")                  return "USWWAN";
    if (candidate === "USWED75")                  return "USWWANRJ45";
    if (candidate === "USWED76")                  return "USWPROXG8POE";
    if (candidate === "USWED77")                  return "USWPROXG10POE";
    if (candidate === "USLP24P")                  return "US24PRO";
    if (candidate === "USLP48P")                  return "US48PRO";
    if (candidate.includes("USWPROXG48POE"))      return "USWPROXG48POE";
    if (candidate.includes("USWPROXG48"))         return "USWPROXG48";
    if (candidate.includes("USWPROXG24POE"))      return "USWPROXG24POE";
    if (candidate.includes("USWPROXG24"))         return "USWPROXG24";
    if (candidate.includes("USWPROXG10POE"))      return "USWPROXG10POE";
    if (candidate.includes("USWPROXG8POE"))       return "USWPROXG8POE";
    if (candidate.includes("USWPROHD24POE"))      return "USWPROHD24POE";
    if (candidate.includes("USWPROHD24"))         return "USWPROHD24";
    if (candidate.includes("USWWANRJ45"))         return "USWWANRJ45";
    if (candidate.includes("USWWAN"))             return "USWWAN";
    if (candidate.includes("USWFLEXXG"))          return "USWFLEXXG";
    if (candidate.includes("FLEXXG"))             return "USWFLEXXG";
    if (candidate.includes("US6XG150"))           return "USXG6POE";
    if (candidate.includes("USXG6POE"))           return "USXG6POE";
    if (candidate.includes("USX6POE"))            return "USXG6POE";
    if (candidate.includes("MISSIONCRITICAL"))    return "USWMISSIONCRITICAL";
    if (candidate === "USL8MP")                   return "USWMISSIONCRITICAL";
    if (candidate.includes("ECSAGGREGATION"))     return "ECSAGGREGATION";
    if (candidate.includes("ECS48SPOE"))          return "ECS48SPOE";
    if (candidate.includes("ECS48POE"))           return "ECS48POE";
    if (candidate.includes("ECS24SPOE"))          return "ECS24SPOE";
    if (candidate.includes("ECS24POE"))           return "ECS24POE";
    if (candidate === "USWINDUSTRIAL")            return "USWINDUSTRIAL";
    if (candidate.includes("USWINDUSTRIAL"))      return "USWINDUSTRIAL";
    if (candidate === "USWED05")                  return "USWINDUSTRIALED";

    if (candidate === "US48PRO")                  return "US48PRO";
    if (candidate.includes("US48PRO2"))           return "US48PRO2";
    if (candidate.includes("US48PRO"))            return "US48PRO";
    if (candidate.includes("USWPRO48POE"))        return "US48PRO";
    if (candidate.includes("PRO48POE"))           return "US48PRO";
    if (candidate.includes("USWPRO48"))           return "US48PRO2";
    if (candidate.includes("SWITCHPRO48"))        return "US48PRO2";
    if (candidate.includes("PRO48"))              return "US48PRO2";

    if (candidate === "US24PRO2")                 return "US24PRO2";
    if (candidate.includes("US24PRO2"))           return "US24PRO2";
    if (candidate === "US24PRO")                  return "US24PRO";
    if (candidate.includes("USWPRO24POE"))        return "US24PRO";
    if (candidate.includes("PRO24POE"))           return "US24PRO";
    if (candidate.includes("US24PRO"))            return "US24PRO";
    if (candidate.includes("USWPRO24"))           return "US24PRO2";
    if (candidate.includes("SWITCHPRO24"))        return "US24PRO2";

    if (candidate === "USPM16P")                  return "USPM16P";
    if (candidate.includes("USWPROMAX16POE"))     return "USPM16P";
    if (candidate.includes("PROMAX16POE"))        return "USPM16P";
    if (candidate === "USPM16")                   return "USPM16";
    if (candidate.includes("USWPROMAX16"))        return "USPM16";
    if (candidate.includes("PROMAX16"))           return "USPM16";

    if (candidate === "USPM24P")                  return "USPM24P";
    if (candidate.includes("USWPROMAX24POE"))     return "USPM24P";
    if (candidate.includes("PROMAX24POE"))        return "USPM24P";
    if (candidate === "USPM24")                   return "USPM24";
    if (candidate.includes("USWPROMAX24"))        return "USPM24";
    if (candidate.includes("PROMAX24"))           return "USPM24";

    if (candidate === "USPM48P")                  return "USPM48P";
    if (candidate.includes("USWPROMAX48POE"))     return "USPM48P";
    if (candidate.includes("PROMAX48POE"))        return "USPM48P";
    if (candidate === "USPM48")                   return "USPM48";
    if (candidate.includes("USWPROMAX48"))        return "USPM48";
    if (candidate.includes("PROMAX48"))           return "USPM48";

    if (candidate.includes("USL16LPB"))           return "USL16LPB";
    if (candidate.includes("USL16LP"))            return "USL16LP";
    if (candidate === "USWED06")                  return "USL16LP";
    if (candidate.includes("USWLITE16"))          return "USL16LPB";
    if (candidate.includes("LITE16"))             return "USL16LPB";
    if (candidate.includes("LITE") && candidate.includes("16")) return "USL16LPB";

    if (candidate.includes("USL8LPB"))            return "USL8LPB";
    if (candidate.includes("USL8LP"))             return "USL8LP";
    if (candidate.includes("USWLITE8"))           return "USL8LPB";
    if (candidate.includes("LITE8"))              return "USL8LPB";
    if (candidate.includes("LITE") && candidate.includes("8")) return "USL8LPB";

    if (candidate === "US8")                      return "US8";
    if (candidate === "USC8P60")                  return "US8P60";
    if (candidate === "USC8P150")                 return "US8P150";
    if (candidate.includes("USC8"))               return "USC8";
    if (candidate.includes("US8P60"))             return "US8P60";
    if (candidate.includes("US860W"))             return "US8P60";
    if (candidate.includes("US8P150"))            return "US8P150";
    if (candidate.includes("US8150W"))            return "US8P150";
    if (candidate.includes("S28150"))             return "US8P150";
    if (candidate.includes("US16P150"))           return "US16P150";
    if (candidate.includes("US16POE150"))         return "US16P150";
    if (candidate.includes("US16150W"))           return "US16P150";
    if (candidate.includes("S216150"))            return "US16P150";
    if (candidate.includes("S224250"))            return "US24P250";
    if (candidate.includes("S224500"))            return "US24P500";
    if (candidate.includes("S248500"))            return "US48P500";
    if (candidate.includes("S248750"))            return "US48P750";

    if (candidate.includes("USMINI"))             return "USMINI";
    if (candidate === "USMINI2")                  return "USMINI";
    if (candidate.includes("FLEXMINI25G"))        return "USWFLEX25G5";
    if (candidate.includes("FLEXMINI"))           return "USMINI";
    if (candidate === "USWFLEX25G5")              return "USWFLEX25G5";
    if (candidate.includes("USWFLEX25G5"))        return "USWFLEX25G5";
    if (candidate.includes("USWED37"))            return "USWFLEX25G8POE";
    if (candidate.includes("USWED36"))            return "USWFLEX25G8";
    if (candidate.includes("USWED35"))            return "USWFLEX25G5";
    if (candidate.includes("FLEX25G5"))           return "USWFLEX25G5";
    if (candidate === "USWFLEX25G8POE")           return "USWFLEX25G8POE";
    if (candidate.includes("FLEX25G8POE"))        return "USWFLEX25G8POE";
    if (candidate === "USWFLEX25G8")              return "USWFLEX25G8";
    if (candidate.includes("FLEX25G8"))           return "USWFLEX25G8";
    if (candidate.includes("USWFLEX25G8"))        return "USWFLEX25G8";
    if (candidate === "USF5P")                    return "USF5P";
    if (candidate === "USFXG")                    return "USWFLEXXG";
    if (candidate.includes("USWFLEX"))            return "USF5P";

    if (candidate === "USWULTRA210W")             return "USWULTRA210W";
    if (candidate.includes("SWITCHULTRA210"))     return "USWULTRA210W";
    if (candidate.includes("USWULTRA210"))        return "USWULTRA210W";
    if (candidate === "USM8P210")                 return "USWULTRA210W";
    if (candidate === "USWULTRA60W")              return "USWULTRA60W";
    if (candidate.includes("SWITCHULTRA60"))      return "USWULTRA60W";
    if (candidate.includes("USWULTRA60"))         return "USWULTRA60W";
    if (candidate === "USM8P60")                  return "USWULTRA60W";
    if (candidate === "USWULTRA")                 return "USWULTRA";
    if (candidate.includes("USWULTRA"))           return "USWULTRA";
    if (candidate.includes("SWITCHULTRA"))        return "USWULTRA";
    if (candidate === "USM8P")                    return "USWULTRA";

    if (candidate === "USL16P")                   return "USL16P";
    if (candidate === "USL16PB")                  return "USL16P";
    if (candidate.includes("USW16POE"))           return "USL16P";
    if (candidate.includes("USW16P"))             return "USL16P";

    if (candidate === "USL24P")                   return "USL24P";
    if (candidate === "USL24PB")                  return "USL24P";
    if (candidate === "USL24")                    return "USL24";
    if (candidate === "USL24B")                   return "USL24";
    if (candidate === "USWED08")                  return "USL24P";
    if (candidate.includes("USW24G2"))            return "USL24";
    if (candidate.includes("USW24POE"))           return "USL24P";
    if (candidate.includes("USW24P"))             return "USL24P";

    if (candidate === "USL48P")                   return "USL48P";
    if (candidate === "USL48PB")                  return "USL48P";
    if (candidate === "USL48")                    return "USL48";
    if (candidate === "USL48B")                   return "USL48";
    if (candidate.includes("USW48G2"))            return "USL48";
    if (candidate.includes("USW48POE"))           return "USL48P";
    if (candidate.includes("USW48P"))             return "USL48P";

    if (candidate.includes("USW24NONPOE"))        return "USL24";
    if (candidate.includes("USW48NONPOE"))        return "USL48";
    // Note: aiounifi/controller naming can expose marketed USW-24/USW-48
    // while the internal model keys are USL24/USL48 (non-PoE Gen2).
    if (candidate.includes("USW24"))              return "USL24";
    if (candidate.includes("USW48"))              return "USL48";
    if (candidate.startsWith("US24P"))            return "USL24P";
    if (candidate.startsWith("US48P"))            return "USL48P";
    if (candidate.startsWith("US24"))             return "USL24";
    if (candidate.startsWith("US48"))             return "USL48";
  }

  return null;
}

export function inferPortCountFromModel(device) {
  const registeredCount = MODEL_REGISTRY[resolveExactModelKey(device)]?.portCount;
  if (registeredCount > 0) return registeredCount;

  const text = normalizeModelKey(
    [device?.model, device?.name, device?.name_by_user].filter(Boolean).join(" ")
  );

  if ([device?.model_id, device?.model, device?.hw_version]
    .map(normalizeModelKey)
    .some((value) => EXPRESS_7_MODEL_IDS.has(value) || value.includes("UNIFIEXPRESS7"))) return 2;

  if (text.includes("UDMPROSE") || text.includes("UDMSE"))                           return 11;
  if (text.includes("UDMPROMAX") || text.includes("DREAMMACHINEPROMAX"))              return 11;
  if (text.includes("UDMBEAST") || text.includes("DREAMMACHINEBEAST"))                return 14;
  if (text.includes("EFG") || text.includes("UDMENT") || text.includes("ENTERPRISEFORTRESSGATEWAY")) return 6;
  if (text.includes("DREAMMACHINESE") || text.includes("DREAMMACHINEPROSE"))         return 11;
  if (text.includes("UDMPRO"))                                                        return 11;
  if (text === "UDM" || text.includes("DREAMMACHINE"))                               return 5;
  if (text === "UDR" || text.includes("DREAMROUTER"))                                return 5;
  if (text.includes("UCGFIBER") || text.includes("CLOUDGATEWAYFIBER"))               return 7;
  if (text.includes("UDMA67A") || text.includes("UDR7") || text.includes("DREAMROUTER7")) return 5;
  if (text.includes("UCGULTRA") || text.includes("CLOUDGATEWAYULTRA") || text.includes("UDRULT")) return 5;
  if (text.includes("UCGMAX")   || text.includes("CLOUDGATEWAYMAX"))                 return 5;
  if (text.includes("UCGINDUSTRIAL") || text.includes("CLOUDGATEWAYINDUSTRIAL"))      return 6;
  if (text.includes("UDR5GMAX"))                                                       return 5;
  if (text === "UX7" || text.includes("UNIFIEXPRESS7"))                               return 2;
  if (text === "UX" || text.includes("UNIFIEXPRESS"))                                 return 2;
  if (text === "UTR" || text.includes("UNIFITRAVELROUTER"))                             return 2;
  if (text.includes("UXGMAX") || text.includes("UXGB"))                                    return 5;
  if (text === "UXG")                                                                  return 2;
  if (text.includes("UXGFIBER"))                                                       return 7;
  if (text === "UDW" || text.includes("DREAMWALL"))                                   return 15;
  if (text.includes("UXGPRO"))                                                        return 4;
  if (text.includes("UXGL"))                                                          return 2;
  if (text.includes("UGWXG") || text.includes("USGXG8"))                             return 9;
  if (text.includes("UGW4"))                                                          return 6;
  if (text.includes("UGWHD4"))                                                        return 4;
  if (text.includes("UGW3"))                                                          return 3;

  if (text.includes("USAGGPRO") || text.includes("PROAGGREGATION"))                  return 32;
  if (text.includes("USL8A")    || text.includes("USWAGGREGATION"))                  return 8;

  if (text.includes("USL16LPB") || text.includes("USL16LP") || text.includes("USWLITE16POE") || text.includes("LITE16")) return 16;
  if (text.includes("USL8LPB")  || text.includes("USL8LP")  || text.includes("USWLITE8POE")  || text.includes("LITE8"))  return 8;
  if (text.includes("US8P60")   || text.includes("US860W")  || text.includes("USC8")) return 8;
  if (text === "US8")                                                                 return 8;
  if (text.includes("US8P150"))                                                       return 10;
  if (text.includes("S28150"))                                                        return 10;
  if (text.includes("USMINI")   || text.includes("FLEXMINI"))                        return 5;
  if (text.includes("USWED37") || text.includes("USWED36"))                           return 10;
  if (text.includes("USWFLEX25G5") || text.includes("USWED35") || text.includes("FLEX25G5") || text.includes("SWITCHFLEXMINI25G")) return 5;
  if (text.includes("USWFLEX25G8POE") || text.includes("FLEX25G8POE") || text.includes("USWFLEX25G8")) return 10;
  if (text.includes("USF5P")    || text.includes("USWFLEX"))                         return 5;

  if (text.includes("US16P150") || text.includes("US16P"))                           return 18;
  if (text.includes("S216150"))                                                       return 18;
  if (text.includes("USL16P"))                                                        return 18;

  if (text.includes("US24PRO2") || text.includes("US24PRO") || text.includes("USWPRO24") || text.includes("SWITCHPRO24")) return 26;
  if (text.includes("US48PRO2") || text.includes("US48PRO") || text.includes("USWPRO48") || text.includes("SWITCHPRO48")) return 52;
  if (text.includes("USPM16P")  || text.includes("USPM16") || text.includes("PROMAX16")) return 18;
  if (text.includes("USPM24P")  || text.includes("USPM24")  || text.includes("PROMAX24")) return 26;
  if (text.includes("USPM48P")  || text.includes("USPM48")  || text.includes("PROMAX48")) return 52;

  if (text.includes("US648P")   || text.includes("ENTERPRISE48POE"))                 return 52;
  if (text.includes("US624P")   || text.includes("ENTERPRISE24POE"))                 return 26;
  if (text.includes("USXG24")   || text.includes("ENTERPRISEXG24"))                  return 26;
  if (text.includes("US68P")    || text.includes("ENTERPRISE8POE"))                  return 10;
  if (text.includes("USWPROXG48"))                                                   return 52;
  if (text.includes("USWPROHD24"))                                                    return 28;
  if (text.includes("USWPROXG24"))                                                    return 26;
  if (text.includes("USWPROXG10POE"))                                                 return 12;
  if (text.includes("USWPROXG8POE"))                                                  return 10;
  if (text.includes("USWWANRJ45"))                                                     return 4;
  if (text.includes("USWFLEXXG"))                                                       return 5;
  if (text.includes("USWWAN"))                                                        return 4;
  if (text.includes("US6XG150") || text.includes("USXG6POE") || text.includes("USX6POE")) return 6;
  if (text.includes("MISSIONCRITICAL"))                                               return 9;
  if (text.includes("ECSAGGREGATION"))                                                return 32;
  if (text.includes("ECS48"))                                                         return 52;
  if (text.includes("ECS24"))                                                         return 28;
  if (text.includes("USWINDUSTRIAL"))                                                 return 10;

  if (text.includes("USL48P")   || text.includes("USL48"))                           return 52;
  if (text.includes("USL24P")   || text.includes("USL24"))                           return 26;
  if (text.includes("S224250") || text.includes("S224500"))                          return 26;
  if (text.includes("S248500") || text.includes("S248750"))                          return 52;

  if (text.includes("USWULTRA"))                                                      return 8;

  if (text.includes("48"))  return 48;
  if (text.includes("24"))  return 24;
  if (text.includes("16"))  return 16;

  return null;
}

// Only override the catalogue when both UniFi jack labels agree with a
// reported PoE output. A missing port or a custom name alone is inconclusive.
function resolveInWallPorts(layout, ports) {
  if (!ports?.length) return layout;
  const valid = ports.filter(({ port }) => Number.isInteger(port) && port >= 1 && port <= layout.portCount);
  const inputs = valid.filter((p) => /^PoE In \+ Data$/i.test(p.port_label));
  const outputs = valid.filter((p) => /^PoE Out \+ Data$/i.test(p.port_label) &&
    (p.poe_switch_entity || p.poe_power_entity || p.power_cycle_entity));
  if (inputs.length !== 1 || outputs.length !== 1) return layout;

  const uplink = inputs[0].port;
  const output = outputs[0].port;
  if (uplink === output) return layout;
  return {
    ...layout,
    rows: [range(1, layout.portCount).filter((port) => port !== uplink)],
    apUplinkPort: uplink,
    specialSlots: [{ ...layout.specialSlots[0], port: uplink }],
    poePortRange: [output, output],
  };
}

export function getDeviceLayout(device, discoveredPorts = []) {
  const modelKey = resolveModelKey(device);
  const looksSwitchLike = modelStartsWith(device, SWITCH_MODEL_PREFIXES);
  const looksGatewayLike = modelStartsWith(device, GATEWAY_MODEL_PREFIXES);

  if (modelKey && MODEL_REGISTRY[modelKey]) {
    const layout = { modelKey, ...MODEL_REGISTRY[modelKey] };
    return applyRj45LayoutHints(layout.frontStyle === "ap-in-wall" && layout.preserveDeclaredRows
      ? resolveInWallPorts(layout, discoveredPorts)
      : layout);
  }

  const inferredPortCount =
    inferPortCountFromModel(device) ||
    (discoveredPorts.length > 0 ? Math.max(...discoveredPorts.map((p) => p.port)) : 0);
  if (looksGatewayLike && inferredPortCount > 0) {
    const lanPortCount = Math.max(1, inferredPortCount - 1);
    return applyRj45LayoutHints({
      modelKey: null,
      kind: "gateway",
      frontStyle: inferredPortCount > 8 ? "gateway-rack" : "gateway-single-row",
      rows: [range(1, lanPortCount)],
      portCount: inferredPortCount,
      displayModel: device?.model || `UniFi Gateway (${inferredPortCount}p)`,
      specialSlots: [{ key: "wan", label: "WAN", port: inferredPortCount }],
    });
  }

  if (isAccessPointLikeModel(device) && !looksSwitchLike && !looksGatewayLike) {
    return {
      modelKey: null,
      kind: "access_point",
      frontStyle: "ap-disc",
      rows: [],
      portCount: 0,
      displayModel: device?.model || "UniFi Access Point",
      theme: "white",
      specialSlots: [],
    };
  }

  if (inferredPortCount > 0) {
    return applyRj45LayoutHints({
      modelKey: null,
      ...defaultSwitchLayout(inferredPortCount),
      displayModel: device?.model || `UniFi Device (${inferredPortCount}p)`,
    });
  }

  if (looksSwitchLike) {
    return applyRj45LayoutHints({
      modelKey: null,
      kind: "switch",
      frontStyle: "single-row",
      rows: [],
      portCount: 0,
      displayModel: device?.model || "UniFi Switch",
      specialSlots: [],
    });
  }

  if (isAccessPointLikeModel(device)) {
    return {
      modelKey: null,
      kind: "access_point",
      frontStyle: "ap-disc",
      rows: [],
      portCount: 0,
      displayModel: device?.model || "UniFi Access Point",
      theme: "white",
      specialSlots: [],
    };
  }

  return applyRj45LayoutHints({
    modelKey: null,
    kind: "gateway",
    frontStyle: "gateway-generic",
    rows: [],
    portCount: 0,
    displayModel: device?.model || "UniFi Gateway",
    specialSlots: [],
  });
}
