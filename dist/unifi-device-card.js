/* UniFi Device Card 0.0.0-dev.48740b6 */

// src/model-registry.js
function range(start, end) {
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}
function normalizeModelKey(value) {
  return String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
function normalizeModelIdentifier(value) {
  const identifier = String(value ?? "").trim().toUpperCase();
  if (/\bU7[- ]IW$/.test(identifier)) return "UAPA6A5";
  if (identifier === "U7-LR" || identifier === "U7 LR") return "G7LR";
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
    ...options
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
    supportsIntegratedPorts: true
  });
}
var AP_MODEL_PREFIXES = ["UAP", "UAC", "U6", "U7", "G7", "UAL", "UAPMESH", "E7", "UWB", "UDB", "UBB", "UMBB", "UK", "UAIRWIRE", "BZ2", "U5O"];
var SWITCH_MODEL_PREFIXES = ["UDBS", "USW", "USL", "USPM", "USXG", "USX", "USF", "US8", "USC8", "US16", "US24", "US48", "USMINI", "FLEXMINI", "USM", "ECS"];
var GATEWAY_MODEL_PREFIXES = ["UDM", "UCG", "UXG", "UGW", "USG", "UDR", "UDR7", "UDRULT", "UDMPRO", "UDMPROSE", "UX", "UX7", "UDW", "EFG", "UTR", "UCI"];
var EXPRESS_7_MODEL_IDS = /* @__PURE__ */ new Set(["UX7", "UDMA69", "UDMA69B"]);
function modelStartsWith(device, prefixes) {
  const candidates = [device?.model_id, device?.model, device?.hw_version].filter(Boolean).map(normalizeModelKey);
  return prefixes.some((pfx) => candidates.some((candidate) => candidate.startsWith(pfx)));
}
function isAccessPointLikeModel(device) {
  const candidates = [device?.model_id, device?.model, device?.hw_version].filter(Boolean).map(normalizeModelKey);
  return AP_MODEL_PREFIXES.some(
    (pfx) => candidates.some((candidate) => candidate.startsWith(pfx))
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
  const excludedOddEvenModels = /* @__PURE__ */ new Set(["USPM16", "USPM16P"]);
  const isExcluded = excludedOddEvenModels.has(layout?.modelKey);
  const isSwitchOrGateway = layout?.kind === "switch" || layout?.kind === "gateway";
  return {
    ...layout,
    // A model may state the odd/even panel explicitly. Devices with eight or
    // fewer ports fall below the automatic threshold but can still be built
    // that way, the UDM Pro being the obvious one.
    rj45_odd_even: typeof layout?.rj45_odd_even === "boolean" ? layout.rj45_odd_even : isSwitchOrGateway && !isExcluded && numberedRj45Count > 8
  };
}
function applyPortsPerRowOverride(layout, portsPerRow) {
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
    12: "quad-row"
  };
  return {
    ...layout,
    rows: newRows,
    frontStyle: frontStyleMap[portsPerRow] || `grid-${portsPerRow}`
  };
}
var ECS_24S_LAYOUT = {
  kind: "switch",
  frontStyle: "eight-grid",
  theme: "silver",
  rows: [range(1, 8), range(9, 16), range(17, 24)],
  portCount: 30,
  specialSlots: [...opticalSlots("sfp28", range(25, 28), "sfp"), ...opticalSlots("qsfp28", [29, 30])]
};
var ECS_48S_LAYOUT = {
  kind: "switch",
  frontStyle: "quad-row",
  theme: "silver",
  rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
  portCount: 54,
  specialSlots: [...opticalSlots("sfp28", range(49, 52), "sfp"), ...opticalSlots("qsfp28", [53, 54])]
};
var US24_GEN1_POE_LAYOUT = {
  kind: "switch",
  frontStyle: "quad-row",
  theme: "silver",
  rows: [range(1, 12), range(13, 24)],
  portCount: 26,
  poePortRange: [1, 24],
  specialSlots: [
    { key: "sfp_1", label: "SFP 1", port: 25, row: 0 },
    { key: "sfp_2", label: "SFP 2", port: 26, row: 1 }
  ]
};
var US48_GEN1_LAYOUT = {
  kind: "switch",
  frontStyle: "quad-row",
  theme: "silver",
  rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
  portCount: 52,
  specialSlots: [
    { key: "sfp_1", label: "SFP+ 1", port: 49, media: "sfp_plus" },
    { key: "sfp_2", label: "SFP+ 2", port: 50, media: "sfp_plus" },
    { key: "sfp_3", label: "SFP 3", port: 51, media: "sfp" },
    { key: "sfp_4", label: "SFP 4", port: 52, media: "sfp" }
  ]
};
var UPS_2U_PRO_LAYOUT = {
  kind: "ups",
  frontStyle: "ups-rack",
  rows: [[1]],
  portCount: 1,
  theme: "silver",
  specialSlots: [],
  upsFrontDisplay: true
};
var MODEL_REGISTRY = {
  // SmartPower devices use an outlet overview rather than a chassis rendering.
  UP6: {
    kind: "power_distribution",
    frontStyle: "outlets",
    rows: [],
    portCount: 0,
    outletCount: 7,
    displayModel: "SmartPower Strip",
    specialSlots: [],
    previewUsbOutlets: [7],
    previewUsbGroup: true,
    previewMetering: false
  },
  USPPDUP: {
    kind: "power_distribution",
    frontStyle: "outlets",
    rows: [],
    portCount: 0,
    outletCount: 20,
    displayModel: "SmartPower PDU Pro",
    specialSlots: [],
    previewUsbOutlets: [1, 2, 3, 4]
  },
  // ══════════════════════════════════════════════════════════════════════════
  // UNINTERRUPTIBLE POWER SUPPLIES
  // ══════════════════════════════════════════════════════════════════════════
  USPDA2B: {
    ...UPS_2U_PRO_LAYOUT,
    outletCount: 8,
    displayModel: "UPS 2U Pro"
  },
  USPDA2C: {
    ...UPS_2U_PRO_LAYOUT,
    outletCount: 9,
    displayModel: "UPS 2U Pro (EU)"
  },
  USWDA25: {
    kind: "ups",
    frontStyle: "ups-rack",
    rows: [[1]],
    portCount: 1,
    outletCount: 8,
    displayModel: "UPS 2U",
    theme: "silver",
    specialSlots: []
  },
  USWDA24: {
    kind: "ups",
    frontStyle: "ups-tower",
    rows: [[1]],
    portCount: 1,
    outletCount: 10,
    displayModel: "UPS Tower",
    theme: "white",
    specialSlots: []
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
  U7IW: inWallModel("UAP AC In-Wall", 3),
  U7LR: apModel("UAP AC LR"),
  U7MSH: apModel("UAP AC Mesh", { frontStyle: "ap-ac-mesh" }),
  G7LR: apModel("U7 LR"),
  UAPA6A5: inWallModel("U7 In-Wall", 3),
  U7MESH: apModel("U7 Mesh", { frontStyle: "ap-mesh-column" }),
  U7MESHWALL: apModel("U7 Mesh Wall", { frontStyle: "ap-u7-mesh-wall" }),
  U7INDUSTRIAL: apModel("U7 Industrial", { frontStyle: "ap-outdoor-panel" }),
  U7LITE: apModel("U7 Lite"),
  U7OUTDOOR: apModel("U7 Outdoor", { frontStyle: "ap-u7-outdoor" }),
  UKPW: apModel("U7 Outdoor", { frontStyle: "ap-u7-outdoor" }),
  U7PROXG: apModel("U7 Pro XG"),
  U7PROXGS: apModel("U7 Pro XGS", { supportsApPortPanel: true, apUplinkPort: 1 }),
  U7PROXGWALL: apModel("U7 Pro XG Wall", { frontStyle: "ap-in-wall" }),
  U7PROOUTDOOR: apModel("U7 Pro Outdoor", { frontStyle: "ap-u7-outdoor" }),
  U6MESHPRO: apModel("U6 Mesh Pro", { frontStyle: "ap-mesh-pro" }),
  E7: apModel("E7", { frontStyle: "ap-e7", apEdgeGlow: true, supportsApPortPanel: true, apUplinkPort: 1 }),
  U7ENTERPRISE: apModel("U7 Enterprise", { frontStyle: "ap-e7", apEdgeGlow: true, supportsApPortPanel: true, apUplinkPort: 1 }),
  E7CAMPUS: apModel("E7 Campus", { frontStyle: "ap-e7", apEdgeGlow: true, supportsApPortPanel: true, apUplinkPort: 1 }),
  E7CAMPUSINDOOR: apModel("E7 Campus Indoor", { frontStyle: "ap-e7", apEdgeGlow: true, supportsApPortPanel: true, apUplinkPort: 1 }),
  E7AUDIENCE: apModel("E7 Audience", { frontStyle: "ap-e7-audience", apEdgeGlow: true }),
  E7AUDIENCEINDOOR: apModel("E7 Audience Indoor", { frontStyle: "ap-e7-audience", apEdgeGlow: true, supportsApPortPanel: true, apUplinkPort: 1 }),
  UKULTRA: apModel("UK Ultra", { frontStyle: "ap-outdoor-panel" }),
  UBB: apModel("UBB", { frontStyle: "ap-building-bridge", apEdgeGlow: true }),
  UBBXG: apModel("UBB XG", { frontStyle: "ap-building-bridge", apEdgeGlow: true }),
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
  USC8: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 8)],
    portCount: 8,
    displayModel: "USC 8",
    theme: "silver",
    specialSlots: []
  },
  US8: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 8)],
    portCount: 8,
    displayModel: "US 8",
    theme: "silver",
    specialSlots: []
  },
  // US 8 60W  — 8× 1G RJ45, PoE on ports 5-8
  US8P60: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 8)],
    portCount: 8,
    displayModel: "US 8",
    theme: "silver",
    poePortRange: [5, 8],
    specialSlots: []
  },
  // US 8 150W  — 8× 1G RJ45 PoE (all), 2× 1G SFP
  US8P150: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 8)],
    portCount: 10,
    displayModel: "US 8 150W",
    theme: "silver",
    poePortRange: [1, 8],
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 9 },
      { key: "sfp_2", label: "SFP 2", port: 10 }
    ]
  },
  // US 16 PoE 150W  — 16× 1G RJ45 PoE (all), 2× 1G SFP
  US16P150: {
    kind: "switch",
    frontStyle: "dual-row",
    rows: [range(1, 8), range(9, 16)],
    portCount: 18,
    displayModel: "US 16 PoE 150W",
    theme: "silver",
    poePortRange: [1, 16],
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 17 },
      { key: "sfp_2", label: "SFP 2", port: 18 }
    ]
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
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 8)],
    portCount: 8,
    displayModel: "Device Bridge Switch",
    theme: "white",
    poePortRange: [1, 8],
    specialSlots: []
  },
  // USW Flex Mini  — Port 1 Uplink/PoE-in, ports 2-5 LAN
  USMINI: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(2, 5)],
    portCount: 5,
    displayModel: "USW Flex Mini",
    theme: "white",
    specialSlots: [{ key: "uplink", label: "Uplink", port: 1 }]
  },
  // USW Flex  — Port 1 Uplink/PoE-in, ports 2-5 LAN PoE-out
  USF5P: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(2, 5)],
    portCount: 5,
    displayModel: "USW Flex",
    theme: "white",
    poePortRange: [2, 5],
    specialSlots: [{ key: "uplink", label: "Uplink", port: 1 }]
  },
  // USW Flex Mini 2.5G 5  — Port 5 Uplink/PoE-in, ports 1-4 LAN
  USWFLEX25G5: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 4)],
    portCount: 5,
    displayModel: "USW Flex Mini 2.5G",
    theme: "white",
    specialSlots: [{ key: "uplink", label: "Uplink", port: 5 }]
  },
  // USW Flex 2.5G 8 PoE  — Ports 1-8 2.5G RJ45 PoE-out, port 9 10G RJ45, port 10 SFP+
  USWFLEX25G8POE: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 8)],
    portCount: 10,
    displayModel: "USW Flex 2.5G 8 PoE",
    theme: "white",
    poePortRange: [1, 8],
    specialSlots: [
      { key: "uplink", label: "10G RJ45", port: 9, media: "rj45" },
      { key: "sfp_1", label: "SFP+ 1", port: 10, media: "sfp_plus" }
    ]
  },
  // USW Flex 2.5G 8  — Ports 1-8 2.5G RJ45, port 9 10G RJ45 PoE-in, port 10 10G SFP+
  USWFLEX25G8: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 8)],
    portCount: 10,
    displayModel: "USW Flex 2.5G 8",
    theme: "white",
    specialSlots: [
      { key: "uplink", label: "10G RJ45 PoE-In", port: 9, media: "rj45" },
      { key: "sfp_1", label: "SFP+ 10G", port: 10, media: "sfp_plus" }
    ]
  },
  // USW Lite 8 PoE  — 8× 1G RJ45, Ports 1-4 PoE+
  USL8LP: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 8)],
    portCount: 8,
    displayModel: "USW Lite 8 PoE",
    theme: "white",
    poePortRange: [1, 4],
    specialSlots: []
  },
  USL8LPB: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 8)],
    portCount: 8,
    displayModel: "USW Lite 8 PoE",
    theme: "white",
    poePortRange: [1, 4],
    specialSlots: []
  },
  // USW Lite 16 PoE  — 16× 1G RJ45, Ports 1-8 PoE+
  USL16LP: {
    kind: "switch",
    frontStyle: "dual-row",
    rows: [range(1, 8), range(9, 16)],
    portCount: 16,
    displayModel: "USW Lite 16 PoE",
    theme: "white",
    poePortRange: [1, 8],
    specialSlots: []
  },
  USL16LPB: {
    kind: "switch",
    frontStyle: "dual-row",
    rows: [range(1, 8), range(9, 16)],
    portCount: 16,
    displayModel: "USW Lite 16 PoE",
    theme: "white",
    poePortRange: [1, 8],
    specialSlots: []
  },
  // USW 16 PoE Gen2  — 16× 1G RJ45, Ports 1-8 PoE+, 2× SFP
  USL16P: {
    kind: "switch",
    frontStyle: "dual-row",
    rows: [range(1, 8), range(9, 16)],
    portCount: 18,
    displayModel: "USW 16 PoE",
    theme: "silver",
    poePortRange: [1, 8],
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 17 },
      { key: "sfp_2", label: "SFP 2", port: 18 }
    ]
  },
  // USW 24 Gen2  — 24× 1G RJ45, 2× SFP
  USL24: {
    kind: "switch",
    frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26,
    displayModel: "USW 24",
    theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 25 },
      { key: "sfp_2", label: "SFP 2", port: 26 }
    ]
  },
  // USW 24 PoE Gen2  — 24× 1G RJ45, Ports 1-16 PoE+, 2× SFP
  USL24P: {
    kind: "switch",
    frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26,
    displayModel: "USW 24 PoE",
    theme: "silver",
    poePortRange: [1, 16],
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 25 },
      { key: "sfp_2", label: "SFP 2", port: 26 }
    ]
  },
  USW24P: {
    kind: "switch",
    frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26,
    displayModel: "USW 24 PoE",
    theme: "silver",
    poePortRange: [1, 16],
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 25 },
      { key: "sfp_2", label: "SFP 2", port: 26 }
    ]
  },
  // USW 48 Gen2  — 48× 1G RJ45, 4× SFP
  USL48: {
    kind: "switch",
    frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52,
    displayModel: "USW 48",
    theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 49 },
      { key: "sfp_2", label: "SFP 2", port: 50 },
      { key: "sfp_3", label: "SFP 3", port: 51 },
      { key: "sfp_4", label: "SFP 4", port: 52 }
    ]
  },
  // USW 48 PoE Gen2  — 48× 1G RJ45, Ports 1-32 PoE+, 4× SFP
  USL48P: {
    kind: "switch",
    frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52,
    displayModel: "USW 48 PoE",
    theme: "silver",
    poePortRange: [1, 32],
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 49 },
      { key: "sfp_2", label: "SFP 2", port: 50 },
      { key: "sfp_3", label: "SFP 3", port: 51 },
      { key: "sfp_4", label: "SFP 4", port: 52 }
    ]
  },
  USW48P: {
    kind: "switch",
    frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52,
    displayModel: "USW 48 PoE",
    theme: "silver",
    poePortRange: [1, 32],
    specialSlots: [
      { key: "sfp_1", label: "SFP 1", port: 49 },
      { key: "sfp_2", label: "SFP 2", port: 50 },
      { key: "sfp_3", label: "SFP 3", port: 51 },
      { key: "sfp_4", label: "SFP 4", port: 52 }
    ]
  },
  // ══════════════════════════════════════════════════════════════════════════
  // SWITCHES — Professional
  // ══════════════════════════════════════════════════════════════════════════
  US24PRO: {
    kind: "switch",
    frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26,
    displayModel: "USW Pro 24 PoE",
    theme: "silver",
    poePortRange: [1, 16],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25 },
      { key: "sfp_2", label: "SFP+ 2", port: 26 }
    ]
  },
  US24PRO2: {
    kind: "switch",
    frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26,
    displayModel: "USW Pro 24",
    theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25 },
      { key: "sfp_2", label: "SFP+ 2", port: 26 }
    ]
  },
  US48PRO: {
    kind: "switch",
    frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52,
    displayModel: "USW Pro 48 PoE",
    theme: "silver",
    poePortRange: [1, 40],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 49 },
      { key: "sfp_2", label: "SFP+ 2", port: 50 },
      { key: "sfp_3", label: "SFP+ 3", port: 51 },
      { key: "sfp_4", label: "SFP+ 4", port: 52 }
    ]
  },
  US48PRO2: {
    kind: "switch",
    frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52,
    displayModel: "USW Pro 48",
    theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 49 },
      { key: "sfp_2", label: "SFP+ 2", port: 50 },
      { key: "sfp_3", label: "SFP+ 3", port: 51 },
      { key: "sfp_4", label: "SFP+ 4", port: 52 }
    ]
  },
  // USW Pro Max 16  — 16× RJ45, 2× SFP+
  USPM16: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 16)],
    portCount: 18,
    displayModel: "USW Pro Max 16",
    theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 17 },
      { key: "sfp_2", label: "SFP+ 2", port: 18 }
    ]
  },
  // USW Pro Max 16 PoE  — 16× RJ45, 2× SFP+
  USPM16P: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 16)],
    portCount: 18,
    displayModel: "USW Pro Max 16 PoE",
    theme: "silver",
    poePortRange: [1, 16],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 17 },
      { key: "sfp_2", label: "SFP+ 2", port: 18 }
    ]
  },
  // USW Pro Max 24 (PoE / non-PoE)  — 24× RJ45, 2× SFP+
  USPM24: {
    kind: "switch",
    frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26,
    displayModel: "USW Pro Max 24",
    theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25 },
      { key: "sfp_2", label: "SFP+ 2", port: 26 }
    ]
  },
  USPM24P: {
    kind: "switch",
    frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26,
    displayModel: "USW Pro Max 24 PoE",
    theme: "silver",
    poePortRange: [1, 24],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25 },
      { key: "sfp_2", label: "SFP+ 2", port: 26 }
    ]
  },
  // USW Pro Max 48 (PoE / non-PoE)  — 48× RJ45, 4× SFP+
  USPM48: {
    kind: "switch",
    frontStyle: "quad-row",
    rows: [range(1, 16), range(17, 32), range(33, 48)],
    portCount: 52,
    displayModel: "USW Pro Max 48",
    theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 49 },
      { key: "sfp_2", label: "SFP+ 2", port: 50 },
      { key: "sfp_3", label: "SFP+ 3", port: 51 },
      { key: "sfp_4", label: "SFP+ 4", port: 52 }
    ]
  },
  USPM48P: {
    kind: "switch",
    frontStyle: "quad-row",
    rows: [range(1, 16), range(17, 32), range(33, 48)],
    portCount: 52,
    displayModel: "USW Pro Max 48 PoE",
    theme: "silver",
    poePortRange: [1, 48],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 49 },
      { key: "sfp_2", label: "SFP+ 2", port: 50 },
      { key: "sfp_3", label: "SFP+ 3", port: 51 },
      { key: "sfp_4", label: "SFP+ 4", port: 52 }
    ]
  },
  // ══════════════════════════════════════════════════════════════════════════
  // SWITCHES — Enterprise
  // ══════════════════════════════════════════════════════════════════════════
  US68P: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 8)],
    portCount: 10,
    displayModel: "USW Enterprise 8 PoE",
    theme: "silver",
    poePortRange: [1, 8],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 9 },
      { key: "sfp_2", label: "SFP+ 2", port: 10 }
    ]
  },
  US624P: {
    kind: "switch",
    frontStyle: "six-grid",
    rows: [range(1, 6), range(7, 12), range(13, 18), range(19, 24)],
    portCount: 26,
    displayModel: "USW Enterprise 24 PoE",
    theme: "silver",
    poePortRange: [1, 24],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25 },
      { key: "sfp_2", label: "SFP+ 2", port: 26 }
    ]
  },
  US648P: {
    kind: "switch",
    frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52,
    displayModel: "USW Enterprise 48 PoE",
    theme: "silver",
    poePortRange: [1, 48],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 49 },
      { key: "sfp_2", label: "SFP+ 2", port: 50 },
      { key: "sfp_3", label: "SFP+ 3", port: 51 },
      { key: "sfp_4", label: "SFP+ 4", port: 52 }
    ]
  },
  // USW Enterprise XG 24  — 24× RJ45, 2× SFP+
  USXG24: {
    kind: "switch",
    frontStyle: "six-grid",
    rows: [range(1, 6), range(7, 12), range(13, 18), range(19, 24)],
    portCount: 26,
    displayModel: "USW Enterprise XG 24",
    theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25 },
      { key: "sfp_2", label: "SFP+ 2", port: 26 }
    ]
  },
  // US 16 XG  — 12× SFP+, 4× 10G RJ45
  USXG: {
    kind: "switch",
    frontStyle: "six-grid",
    rows: [range(1, 12)],
    portCount: 16,
    displayModel: "US-16-XG",
    theme: "silver",
    specialSlots: [
      { key: "rj45_13", label: "13", port: 13, media: "rj45", row: 0 },
      { key: "rj45_14", label: "14", port: 14, media: "rj45", row: 0 },
      { key: "rj45_15", label: "15", port: 15, media: "rj45", row: 1 },
      { key: "rj45_16", label: "16", port: 16, media: "rj45", row: 1 }
    ]
  },
  // USW Flex XG  — 4× 10G RJ45, 1× 1G RJ45 PoE-in/uplink
  USWFLEXXG: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 4)],
    portCount: 5,
    displayModel: "USW Flex XG",
    theme: "white",
    specialSlots: [{ key: "uplink", label: "1G PoE-In", port: 5, media: "rj45" }]
  },
  // US XG 6 PoE  — 4× RJ45 PoE, 2× SFP+
  USXG6POE: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 4)],
    portCount: 6,
    displayModel: "US XG 6 PoE",
    theme: "silver",
    poePortRange: [1, 4],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 5 },
      { key: "sfp_2", label: "SFP+ 2", port: 6 }
    ]
  },
  // USW WAN  — WAN/LAN utility switch; keep WAN ports explicit.
  USWWAN: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [],
    portCount: 4,
    displayModel: "USW WAN",
    theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 1, media: "sfp_plus" },
      { key: "sfp_2", label: "SFP+ 2", port: 2, media: "sfp_plus" },
      { key: "wan", label: "SFP+ 3", port: 3, media: "sfp_plus" },
      { key: "wan2", label: "RJ45 4", port: 4, media: "rj45" }
    ]
  },
  USWWANRJ45: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 4)],
    portCount: 4,
    displayModel: "USW WAN RJ45",
    theme: "silver",
    specialSlots: []
  },
  // USW Mission Critical  — 9× RJ45; ports 1-8 provide PoE, port 9 is uplink.
  USWMISSIONCRITICAL: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 9)],
    portCount: 9,
    displayModel: "USW Mission Critical",
    theme: "silver",
    poePortRange: [1, 8],
    specialSlots: []
  },
  // USW Industrial — 10× 1G RJ45, ports 1–8 provide PoE++.
  USWINDUSTRIAL: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 10)],
    portCount: 10,
    displayModel: "USW Industrial",
    theme: "silver",
    poePortRange: [1, 8],
    specialSlots: []
  },
  USWINDUSTRIALED: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 10)],
    portCount: 10,
    displayModel: "USW Industrial",
    theme: "silver",
    poePortRange: [1, 10],
    specialSlots: []
  },
  // ══════════════════════════════════════════════════════════════════════════
  // SWITCHES — Aggregation
  // ══════════════════════════════════════════════════════════════════════════
  USL8A: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [],
    portCount: 8,
    displayModel: "USW Aggregation",
    theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 1 },
      { key: "sfp_2", label: "SFP+ 2", port: 2 },
      { key: "sfp_3", label: "SFP+ 3", port: 3 },
      { key: "sfp_4", label: "SFP+ 4", port: 4 },
      { key: "sfp_5", label: "SFP+ 5", port: 5 },
      { key: "sfp_6", label: "SFP+ 6", port: 6 },
      { key: "sfp_7", label: "SFP+ 7", port: 7 },
      { key: "sfp_8", label: "SFP+ 8", port: 8 }
    ]
  },
  USAGGPRO: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [],
    portCount: 32,
    displayModel: "USW Pro Aggregation",
    theme: "silver",
    specialSlots: [
      ...range(1, 28).map((p) => ({ key: `sfp_${p}`, label: `SFP+ ${p}`, port: p })),
      { key: "sfp28_1", label: "25G 1", port: 29 },
      { key: "sfp28_2", label: "25G 2", port: 30 },
      { key: "sfp28_3", label: "25G 3", port: 31 },
      { key: "sfp28_4", label: "25G 4", port: 32 }
    ]
  },
  // ══════════════════════════════════════════════════════════════════════════
  // SWITCHES — Ultra family
  // ══════════════════════════════════════════════════════════════════════════
  // 8 total RJ45; one is PoE++ input / uplink, seven are LAN PoE out
  USWULTRA: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 7)],
    portCount: 8,
    displayModel: "USW Ultra",
    theme: "white",
    poePortRange: [1, 7],
    specialSlots: [{ key: "uplink", label: "Uplink", port: 8 }]
  },
  USWULTRA60W: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 7)],
    portCount: 8,
    displayModel: "USW Ultra 60W",
    theme: "white",
    poePortRange: [1, 7],
    specialSlots: [{ key: "uplink", label: "Uplink", port: 8, media: "rj45", row: 0 }]
  },
  USWULTRA210W: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 7)],
    portCount: 8,
    displayModel: "USW Ultra 210W",
    theme: "white",
    poePortRange: [1, 7],
    specialSlots: [{ key: "uplink", label: "Uplink", port: 8 }]
  },
  // ══════════════════════════════════════════════════════════════════════════
  // SWITCHES — Current high-density / campus families
  // ══════════════════════════════════════════════════════════════════════════
  USWLRSWITCH8POE: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 8)],
    portCount: 10,
    displayModel: "Long-Range Switch 8 PoE",
    theme: "silver",
    poePortRange: [1, 8],
    specialSlots: [
      { key: "uplink", label: "GbE RJ45 9", port: 9, media: "rj45" },
      ...opticalSlots("sfp", [10])
    ]
  },
  USWPRO8POE: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 8)],
    portCount: 10,
    displayModel: "USW Pro 8 PoE",
    theme: "silver",
    poePortRange: [1, 8],
    specialSlots: opticalSlots("sfp_plus", [9, 10])
  },
  USWPROXGAGGREGATION: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [],
    portCount: 32,
    displayModel: "USW Pro XG Aggregation",
    theme: "silver",
    specialSlots: opticalSlots("sfp28", range(1, 32))
  },
  EAVXG24POE: {
    kind: "switch",
    frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 28,
    displayModel: "Enterprise Audio/Video XG 24 PoE",
    theme: "silver",
    poePortRange: [1, 24],
    specialSlots: opticalSlots("qsfp28", range(25, 28))
  },
  EAVFIBER: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [],
    portCount: 22,
    displayModel: "Enterprise Audio/Video Fiber",
    theme: "silver",
    specialSlots: [...opticalSlots("sfp_plus", range(1, 20)), ...opticalSlots("qsfp28", [21, 22])]
  },
  USWPROXG8POE: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 8)],
    portCount: 10,
    displayModel: "USW Pro XG 8 PoE",
    theme: "silver",
    poePortRange: [1, 8],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 9, media: "sfp_plus" },
      { key: "sfp_2", label: "SFP+ 2", port: 10, media: "sfp_plus" }
    ]
  },
  USWPROXG10POE: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [range(1, 10)],
    portCount: 12,
    displayModel: "USW Pro XG 10 PoE",
    theme: "silver",
    poePortRange: [1, 10],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 11, media: "sfp_plus" },
      { key: "sfp_2", label: "SFP+ 2", port: 12, media: "sfp_plus" }
    ]
  },
  USWPROXG24: {
    kind: "switch",
    frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26,
    displayModel: "USW Pro XG 24",
    theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP28 1", port: 25, media: "sfp28" },
      { key: "sfp_2", label: "SFP28 2", port: 26, media: "sfp28" }
    ]
  },
  USWPROXG24POE: {
    kind: "switch",
    frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26,
    displayModel: "USW Pro XG 24 PoE",
    theme: "silver",
    poePortRange: [1, 24],
    specialSlots: [
      { key: "sfp_1", label: "SFP28 1", port: 25, media: "sfp28" },
      { key: "sfp_2", label: "SFP28 2", port: 26, media: "sfp28" }
    ]
  },
  USWPROXG48: {
    kind: "switch",
    frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52,
    displayModel: "USW Pro XG 48",
    theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP28 1", port: 49, media: "sfp28" },
      { key: "sfp_2", label: "SFP28 2", port: 50, media: "sfp28" },
      { key: "sfp_3", label: "SFP28 3", port: 51, media: "sfp28" },
      { key: "sfp_4", label: "SFP28 4", port: 52, media: "sfp28" }
    ]
  },
  USWPROXG48POE: {
    kind: "switch",
    frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52,
    displayModel: "USW Pro XG 48 PoE",
    theme: "silver",
    poePortRange: [1, 48],
    specialSlots: [
      { key: "sfp_1", label: "SFP28 1", port: 49, media: "sfp28" },
      { key: "sfp_2", label: "SFP28 2", port: 50, media: "sfp28" },
      { key: "sfp_3", label: "SFP28 3", port: 51, media: "sfp28" },
      { key: "sfp_4", label: "SFP28 4", port: 52, media: "sfp28" }
    ]
  },
  USWPROHD24: {
    kind: "switch",
    frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 28,
    displayModel: "USW Pro HD 24",
    theme: "silver",
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25, media: "sfp_plus" },
      { key: "sfp_2", label: "SFP+ 2", port: 26, media: "sfp_plus" },
      { key: "sfp_3", label: "SFP+ 3", port: 27, media: "sfp_plus" },
      { key: "sfp_4", label: "SFP+ 4", port: 28, media: "sfp_plus" }
    ]
  },
  USWPROHD24POE: {
    kind: "switch",
    frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 28,
    displayModel: "USW Pro HD 24 PoE",
    theme: "silver",
    poePortRange: [1, 24],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 25, media: "sfp_plus" },
      { key: "sfp_2", label: "SFP+ 2", port: 26, media: "sfp_plus" },
      { key: "sfp_3", label: "SFP+ 3", port: 27, media: "sfp_plus" },
      { key: "sfp_4", label: "SFP+ 4", port: 28, media: "sfp_plus" }
    ]
  },
  ECS24POE: {
    kind: "switch",
    frontStyle: "eight-grid",
    rows: [range(1, 8), range(9, 16), range(17, 24)],
    portCount: 26,
    displayModel: "ECS 24 PoE",
    theme: "silver",
    poePortRange: [1, 24],
    specialSlots: opticalSlots("sfp28", [25, 26], "sfp")
  },
  ECS24S: {
    ...ECS_24S_LAYOUT,
    displayModel: "ECS 24S"
  },
  ECS24SPOE: {
    ...ECS_24S_LAYOUT,
    displayModel: "ECS 24S PoE",
    poePortRange: [1, 24]
  },
  ECS48POE: {
    kind: "switch",
    frontStyle: "quad-row",
    rows: [range(1, 12), range(13, 24), range(25, 36), range(37, 48)],
    portCount: 52,
    displayModel: "ECS 48 PoE",
    theme: "silver",
    poePortRange: [1, 48],
    specialSlots: opticalSlots("sfp28", range(49, 52), "sfp")
  },
  ECS48S: {
    ...ECS_48S_LAYOUT,
    displayModel: "ECS 48S"
  },
  ECS48SPOE: {
    ...ECS_48S_LAYOUT,
    displayModel: "ECS 48S PoE",
    poePortRange: [1, 48]
  },
  ECSAGGREGATION: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [],
    portCount: 54,
    displayModel: "ECS Aggregation",
    theme: "silver",
    specialSlots: [
      // Keep saved default-port keys bound to their original physical ports.
      ...opticalSlots("sfp28", range(1, 28), "sfp"),
      ...opticalSlots("sfp28", range(29, 48)),
      ...opticalSlots("qsfp28", range(49, 54))
    ]
  },
  ECSCORE: {
    kind: "switch",
    frontStyle: "single-row",
    rows: [],
    portCount: 32,
    displayModel: "Enterprise Campus Switch Core",
    theme: "silver",
    specialSlots: opticalSlots("qsfp28", range(1, 32))
  },
  // ══════════════════════════════════════════════════════════════════════════
  // GATEWAYS
  // ══════════════════════════════════════════════════════════════════════════
  UCI: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[1]],
    portCount: 1,
    displayModel: "UniFi Cable Internet",
    theme: "silver",
    specialSlots: []
  },
  EFG: {
    kind: "gateway",
    frontStyle: "gateway-rack",
    rows: [[1]],
    portCount: 6,
    displayModel: "Enterprise Fortress Gateway",
    theme: "silver",
    specialSlots: [
      { key: "wan", label: "2.5G WAN", port: 2, media: "rj45" },
      { key: "sfp_1", label: "SFP+ 1", port: 3 },
      { key: "sfp_2", label: "SFP+ 2", port: 4 },
      { key: "wan2", label: "25G WAN", port: 5, media: "sfp28" },
      { key: "sfp28_2", label: "25G 2", port: 6, media: "sfp28" }
    ]
  },
  EFCORE: {
    kind: "gateway",
    frontStyle: "gateway-rack",
    rows: [[...range(1, 8), 10]],
    portCount: 18,
    displayModel: "Enterprise Firewall Core",
    theme: "silver",
    specialSlots: [
      { key: "wan", label: "10G RJ45 WAN", port: 9, media: "rj45" },
      ...opticalSlots("sfp28", range(11, 14)).map(
        (slot) => slot.port === 13 ? { ...slot, key: "wan2", label: "25G SFP28 WAN" } : slot
      ),
      // The controller reserves four API indices per QSFP28 cage for breakout.
      ...opticalSlots("qsfp28", range(15, 18)).map((slot, index) => {
        const apiPort = 15 + index * 4;
        return slot.port === 17 ? { ...slot, key: "wan3", label: "100G QSFP28 WAN", apiPort } : { ...slot, apiPort };
      })
    ]
  },
  UDMPROMAX: {
    kind: "gateway",
    frontStyle: "gateway-rack",
    rows: [range(1, 8)],
    portCount: 11,
    displayModel: "UDM Pro Max",
    theme: "silver",
    specialSlots: [
      { key: "wan", label: "WAN", port: 9 },
      { key: "sfp_1", label: "SFP+ 1", port: 10 },
      { key: "sfp_2", label: "SFP+ 2", port: 11 }
    ]
  },
  UDMBEAST: {
    kind: "gateway",
    frontStyle: "gateway-rack",
    rows: [[...range(1, 8), 10]],
    portCount: 14,
    displayModel: "UDM Beast",
    theme: "silver",
    specialSlots: [
      { key: "wan", label: "10G WAN", port: 9, media: "rj45" },
      ...opticalSlots("sfp_plus", [11, 12]),
      ...opticalSlots("sfp28", [13, 14])
    ]
  },
  UCGULTRA: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[1, 2, 3, 4]],
    portCount: 5,
    displayModel: "Cloud Gateway Ultra",
    theme: "white",
    specialSlots: [{ key: "wan", label: "WAN", port: 5 }]
  },
  UDRULT: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[1, 2, 3, 4]],
    portCount: 5,
    displayModel: "Cloud Gateway Ultra",
    theme: "white",
    specialSlots: [{ key: "wan", label: "WAN", port: 5 }]
  },
  UDR7: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[1, 2, 3]],
    portCount: 5,
    displayModel: "Dream Router 7",
    theme: "white",
    supportsIntegratedWifi: true,
    supportsIntegratedPorts: true,
    supportsHybridLayouts: true,
    preserveDeclaredRows: true,
    apFrontStyle: "ap-dream-router",
    specialSlots: [
      { key: "wan", label: "WAN", port: 4 },
      { key: "sfp_1", label: "SFP+ WAN", port: 5 }
    ]
  },
  UCGMAX: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[1, 2, 3, 4]],
    portCount: 5,
    displayModel: "Cloud Gateway Max",
    theme: "white",
    specialSlots: [{ key: "wan", label: "WAN", port: 5 }]
  },
  UCGINDUSTRIAL: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[2, 3, 4]],
    portCount: 6,
    displayModel: "Cloud Gateway Industrial",
    theme: "white",
    specialSlots: [
      { key: "wan", label: "2.5G RJ45 WAN", port: 1, media: "rj45" },
      { key: "wan2", label: "10G RJ45 WAN", port: 5, media: "rj45" },
      { key: "sfp_1", label: "SFP+ WAN", port: 6, media: "sfp_plus" }
    ]
  },
  UCGFIBER: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[1, 2, 3, 4]],
    portCount: 7,
    displayModel: "Cloud Gateway Fiber",
    theme: "white",
    poePortRange: [4, 4],
    specialSlots: [
      { key: "wan", label: "WAN", port: 5 },
      { key: "sfp_1", label: "SFP+ LAN", port: 6 },
      { key: "sfp_2", label: "SFP+ WAN", port: 7 }
    ]
  },
  UDM: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[1, 2, 3, 4]],
    portCount: 5,
    displayModel: "Dream Machine",
    theme: "white",
    supportsIntegratedWifi: true,
    supportsIntegratedPorts: true,
    supportsHybridLayouts: true,
    preserveDeclaredRows: true,
    apFrontStyle: "ap-dream-machine",
    specialSlots: [{ key: "wan", label: "WAN", port: 5 }]
  },
  UDR: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[1, 2, 3, 4]],
    portCount: 5,
    displayModel: "Dream Router",
    theme: "white",
    supportsIntegratedWifi: true,
    supportsIntegratedPorts: true,
    supportsHybridLayouts: true,
    preserveDeclaredRows: true,
    apFrontStyle: "ap-dream-router",
    specialSlots: [{ key: "wan", label: "WAN", port: 5 }]
  },
  UDMPRO: {
    kind: "gateway",
    frontStyle: "gateway-rack",
    rows: [range(1, 8)],
    portCount: 11,
    displayModel: "UDM Pro",
    theme: "silver",
    rj45_odd_even: true,
    specialSlots: [
      { key: "sfp_1", label: "SFP+ 1", port: 10, row: 0 },
      { key: "wan", label: "WAN", port: 9, media: "rj45", row: 1 },
      { key: "sfp_2", label: "SFP+ 2", port: 11, row: 1 }
    ]
  },
  UDMPROSE: {
    kind: "gateway",
    frontStyle: "gateway-rack",
    rows: [range(1, 8)],
    portCount: 11,
    displayModel: "UDM SE",
    theme: "silver",
    specialSlots: [
      { key: "wan", label: "WAN", port: 9 },
      { key: "sfp_1", label: "SFP+ 1", port: 10 },
      { key: "sfp_2", label: "SFP+ 2", port: 11 }
    ]
  },
  UX: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[1]],
    portCount: 2,
    displayModel: "UniFi Express",
    theme: "white",
    specialSlots: [{ key: "wan", label: "WAN", port: 2 }]
  },
  UX7: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[1]],
    portCount: 2,
    displayModel: "UniFi Express 7",
    theme: "white",
    specialSlots: [{ key: "wan", label: "10G RJ45 WAN", port: 2, media: "rj45" }]
  },
  UDR5GMAX: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[1, 2, 3]],
    portCount: 5,
    displayModel: "UDR 5G Max",
    theme: "white",
    interfacePorts: { eth0: 1, eth1: 2, eth2: 3, eth3: 4, eth4: 5 },
    specialSlots: [
      { key: "wan", label: "2.5G RJ45 WAN", port: 4, media: "rj45" },
      { key: "sfp_1", label: "SFP+ WAN", port: 5, media: "sfp_plus" }
    ]
  },
  UDW: {
    kind: "gateway",
    frontStyle: "gateway-rack",
    rows: [range(1, 12)],
    portCount: 15,
    displayModel: "Dream Wall",
    theme: "white",
    supportsIntegratedWifi: true,
    supportsIntegratedPorts: true,
    supportsHybridLayouts: true,
    preserveDeclaredRows: true,
    apFrontStyle: "ap-in-wall",
    poePortRange: [1, 12],
    specialSlots: [
      { key: "sfp_1", label: "SFP+ LAN", port: 13, apiPort: 17, media: "sfp_plus" },
      { key: "wan", label: "2.5G WAN", port: 14, apiPort: 19, media: "rj45" },
      { key: "sfp_2", label: "SFP+ WAN", port: 15, apiPort: 20, media: "sfp_plus" }
    ]
  },
  UXGMAX: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[1, 2, 3, 4]],
    portCount: 5,
    displayModel: "UXG Max",
    theme: "white",
    specialSlots: [{ key: "wan", label: "WAN", port: 5 }]
  },
  UXGFIBER: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [range(1, 4)],
    portCount: 7,
    displayModel: "Gateway Fiber",
    theme: "white",
    poePortRange: [4, 4],
    specialSlots: [
      { key: "wan", label: "10G RJ45 WAN", port: 5, media: "rj45" },
      { key: "sfp_1", label: "SFP+ LAN", port: 6, media: "sfp_plus" },
      { key: "sfp_2", label: "SFP+ WAN", port: 7, media: "sfp_plus" }
    ]
  },
  UXGENTERPRISE: {
    kind: "gateway",
    frontStyle: "gateway-rack",
    rows: [[2]],
    portCount: 6,
    displayModel: "Gateway Enterprise",
    theme: "silver",
    specialSlots: [
      { key: "wan", label: "2.5G WAN", port: 1, media: "rj45" },
      ...opticalSlots("sfp_plus", [3, 4]),
      { key: "wan2", label: "25G WAN", port: 5, media: "sfp28" },
      { key: "sfp28_2", label: "SFP28 6", port: 6, media: "sfp28" }
    ]
  },
  UTR: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[2]],
    portCount: 2,
    displayModel: "UniFi Travel Router",
    theme: "white",
    specialSlots: [{ key: "wan", label: "WAN", port: 1 }]
  },
  UXGPRO: {
    kind: "gateway",
    frontStyle: "gateway-rack",
    rows: [[1]],
    portCount: 4,
    displayModel: "UXG-Pro",
    theme: "silver",
    specialSlots: [
      { key: "wan", label: "WAN", port: 2 },
      { key: "sfp_1", label: "SFP+ LAN", port: 3 },
      { key: "sfp_2", label: "SFP+ WAN", port: 4 }
    ]
  },
  UXGL: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[1]],
    portCount: 2,
    displayModel: "UXG-Lite",
    theme: "white",
    specialSlots: [{ key: "wan", label: "WAN", port: 2 }]
  },
  UGW3: {
    kind: "gateway",
    frontStyle: "gateway-single-row",
    rows: [[2]],
    portCount: 3,
    displayModel: "UniFi Security Gateway",
    theme: "white",
    interfacePorts: { eth0: 1, eth1: 2, eth2: 3 },
    specialSlots: [
      { key: "wan", label: "WAN", port: 1 },
      { key: "wan2", label: "WAN2/LAN2", port: 3 }
    ]
  },
  UGW4: {
    kind: "gateway",
    frontStyle: "gateway-rack",
    rows: [[3, 4]],
    portCount: 6,
    displayModel: "USG Pro 4",
    theme: "silver",
    interfacePorts: { eth0: 3, eth1: 4, eth2: 1, eth3: 2 },
    specialSlots: [
      { key: "wan", label: "WAN 1", port: 1 },
      { key: "wan2", label: "WAN 2", port: 2 },
      { key: "sfp_1", label: "SFP 1", port: 5 },
      { key: "sfp_2", label: "SFP 2", port: 6 }
    ]
  },
  UGWXG: {
    kind: "gateway",
    frontStyle: "gateway-rack",
    rows: [range(2, 8)],
    portCount: 9,
    displayModel: "USG XG 8",
    theme: "silver",
    specialSlots: [
      { key: "wan2", label: "WAN 2", port: 1 },
      { key: "wan", label: "WAN", port: 9 }
    ]
  }
};
Object.defineProperty(MODEL_REGISTRY, "UDBSWITCH", {
  value: MODEL_REGISTRY.UDBS,
  enumerable: false
});
function getFakeDevices() {
  return Object.entries(MODEL_REGISTRY).map(([modelKey, model]) => ({
    id: `fake:${modelKey}`,
    label: model.displayModel,
    model: model.displayModel,
    type: model.kind
  }));
}
var MODEL_ALIASES = {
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
  UAPL6: "U6PLUS"
};
function exactModelKey(candidate) {
  return MODEL_REGISTRY[candidate] ? candidate : MODEL_ALIASES[candidate] ?? null;
}
function resolveExactModelKey(device) {
  return exactModelKey(normalizeModelIdentifier(device?.model_id)) ?? exactModelKey(normalizeModelIdentifier(device?.model));
}
function resolveModelKey(device) {
  const modelId = normalizeModelIdentifier(device?.model_id);
  const candidates = [device?.model_id, device?.model, device?.hw_version, device?.name, device?.name_by_user].filter(Boolean).map(normalizeModelIdentifier);
  const model = normalizeModelIdentifier(device?.model);
  if (modelId === "UDB" && ["UDBPRO", "DEVICEBRIDGEPRO"].includes(model)) return "UDBPRO";
  const exactId = exactModelKey(modelId);
  if (exactId) return exactId;
  if (modelId.includes("UDM67A")) return "UDMPRO";
  const productCandidates = [device?.model, device?.hw_version].filter(Boolean).map(normalizeModelKey);
  const hasAmbiguousDreamMachineId = !modelId || modelId.includes("UDMA67A");
  if (hasAmbiguousDreamMachineId && productCandidates.some(
    (candidate) => candidate.includes("UDR7") || candidate.includes("DREAMROUTER7")
  )) {
    return "UDR7";
  }
  for (const candidate of candidates) {
    if (!candidate) continue;
    const exactKey = exactModelKey(candidate);
    if (exactKey) return exactKey;
    if (candidate === "USPSTRIP" || candidate === "SMARTPOWERSTRIP") return "UP6";
    if (["USPPDUPRO", "SMARTPOWERPDUPRO", "POWERDISTRIBUTIONPRO"].includes(candidate)) return "USPPDUP";
    if (candidate.includes("UDMPROSE")) return "UDMPROSE";
    if (candidate.includes("UDMPROMAX")) return "UDMPROMAX";
    if (candidate.includes("DREAMMACHINEPROMAX")) return "UDMPROMAX";
    if (candidate.includes("UDMBEAST")) return "UDMBEAST";
    if (candidate.includes("DREAMMACHINEBEAST")) return "UDMBEAST";
    if (candidate === "EFG" || candidate.includes("UDMENT") || candidate.includes("ENTERPRISEFORTRESSGATEWAY")) return "EFG";
    if (candidate.includes("UDMSE")) return "UDMPROSE";
    if (candidate.includes("DREAMMACHINESE")) return "UDMPROSE";
    if (candidate.includes("DREAMMACHINEPROSE")) return "UDMPROSE";
    if (candidate.includes("UDMPRO")) return "UDMPRO";
    if (candidate === "UAP") return "UAP";
    if (candidate.includes("BZ2LR")) return "UAPLR";
    if (candidate.includes("BZ2LZ")) return "UAPLR";
    if (candidate.includes("BZ2")) return "UAP";
    if (candidate === "U5O") return "UAPOUTDOOR5";
    if (candidate.includes("UAPLR")) return "UAPLR";
    if (candidate.includes("UAPPRO")) return "UAPPRO";
    if (candidate.includes("UAPACMESHPRO") || candidate.includes("UAPACMPRO")) return "UAPACMPRO";
    if (candidate.includes("UAPACMESH")) return "UAPACM";
    if (candidate.includes("UAPACM")) return "UAPACM";
    if (candidate.includes("UAPACLR")) return "UAPACLR";
    if (candidate.includes("UAPACLITE")) return "UAPACLITE";
    if (candidate.includes("U7PG2")) return "UAPACPRO";
    if (candidate === "U7LT") return "UAPACLITE";
    if (candidate === "U7HD") return "UAPHD";
    if (candidate.includes("UMBBE634")) return "UMBBE634";
    if (candidate.includes("UNIFI5GBACKUP")) return "UMBBE634";
    if (candidate.includes("UACCMPOEAF")) return "UDB";
    if (candidate.includes("UAPACPRO")) return "UAPACPRO";
    if (candidate.includes("UAPACIWPRO") || candidate.includes("UAPACINWALLPRO")) return "UAPACIWPRO";
    if (candidate.includes("UAPACIW") || candidate.includes("UAPACINWALL")) return "UAPACIW";
    if (candidate === "UHDIW" || candidate.includes("UAPIWHD") || candidate.includes("UAPINWALLHD") || candidate.includes("UNIFIAPINWALLHD")) return "UAPIWHD";
    if (candidate === "UAPIW" || candidate.includes("UNIFIAPINWALL")) return "UAPIW";
    if (candidate.includes("UAPAC")) return "UAPAC";
    if (candidate.includes("UAPNANOHD")) return "UAPNANOHD";
    if (candidate.includes("UAPFLEXHD")) return "UAPFLEXHD";
    if (candidate.includes("UAPBEACONHD")) return "UAPBEACONHD";
    if (candidate.includes("UAPSHD")) return "UAPSHD";
    if (candidate.includes("UXSDM")) return "UWBXG";
    if (candidate.includes("UCXG")) return "UAPXG";
    if (candidate.includes("UAPXG")) return "UAPXG";
    if (candidate.includes("U7NHD")) return "UAPNANOHD";
    if (candidate.includes("UAPHD")) return "UAPHD";
    if (candidate.includes("U6ENTERPRISEIW") || candidate.includes("U6ENTERPRISEINWALL")) return "U6ENTERPRISEIW";
    if (candidate.includes("U6ENTIW")) return "U6ENTERPRISEIW";
    if (candidate.includes("U6ENTERPRISE")) return "U6ENTERPRISE";
    if (candidate.includes("U6ENT")) return "U6ENTERPRISE";
    if (candidate === "U6M") return "U6MESH";
    if (candidate.includes("U6MESH")) return "U6MESH";
    if (candidate.includes("U6PLUS")) return "U6PLUS";
    if (candidate.includes("U6PRO")) return "U6PRO";
    if (candidate.includes("U6LR")) return "U6LR";
    if (candidate.includes("U6LITE")) return "U6LITE";
    if (candidate.includes("U6IW") || candidate.includes("U6INWALL")) return "U6IW";
    if (candidate.includes("U6EXTENDER")) return "U6EXTENDER";
    if (candidate.includes("U6EXT")) return "U6EXTENDER";
    if (candidate.includes("UAP6MP")) return "U6PRO";
    if (candidate.includes("UAP6")) return "U6LR";
    if (candidate.includes("UALR6")) return "U6LR";
    if (candidate.includes("UAL6")) return "U6LITE";
    if (candidate.includes("UAM6")) return "U6MESH";
    if (candidate.includes("U6MESHPRO")) return "U6MESHPRO";
    if (candidate.includes("U7MP")) return "UAPACMPRO";
    if (candidate.includes("U7IWP")) return "UAPACIWPRO";
    if (candidate.includes("U7IW")) return "U7IW";
    if (candidate.includes("U7INWALL")) return "UAPA6A5";
    if (candidate.includes("UAPA6A5")) return "UAPA6A5";
    if (candidate.includes("G7LR")) return "G7LR";
    if (candidate.includes("U7LR")) return "U7LR";
    if (candidate.includes("U7MSH")) return "U7MSH";
    if (candidate.includes("U7MESHWALL")) return "U7MESHWALL";
    if (candidate.includes("U7MESH")) return "U7MESH";
    if (candidate.includes("U7INDUSTRIAL")) return "U7INDUSTRIAL";
    if (candidate.includes("U7LITE")) return "U7LITE";
    if (candidate.includes("U7ULTRA")) return "U7LITE";
    if (candidate.includes("U7UKU")) return "UKULTRA";
    if (candidate.includes("U7ENT")) return "U7ENTERPRISE";
    if (candidate.includes("U7PROXGWALL")) return "U7PROXGWALL";
    if (candidate.includes("U7PIW")) return "U7PROWALL";
    if (candidate.includes("U7PROWALL")) return "U7PROWALL";
    if (candidate.includes("UAPA6A4")) return "U7PROXGS";
    if (candidate.includes("UAPA6A9")) return "U7PROXG";
    if (candidate.includes("U7PROXGS")) return "U7PROXGS";
    if (candidate.includes("U7PROXG")) return "U7PROXG";
    if (candidate.includes("U7PROMAX")) return "U7PROMAX";
    if (candidate.includes("UAPA6B0")) return "U7PROOUTDOOR";
    if (candidate.includes("U7PROOUTDOOR")) return "U7PROOUTDOOR";
    if (candidate.includes("U7PRO")) return "U7PRO";
    if (candidate.includes("U7OUTDOOR")) return "U7OUTDOOR";
    if (candidate.includes("UKPW")) return "UKPW";
    if (candidate.includes("UWBXG")) return "UWBXG";
    if (candidate.includes("UAPA6B1")) return "E7CAMPUS";
    if (candidate.includes("E7CAMPUSINDOOR")) return "E7CAMPUSINDOOR";
    if (candidate.includes("E7CAMPUS")) return "E7CAMPUS";
    if (candidate.includes("E7AUDIENCEINDOOR")) return "E7AUDIENCEINDOOR";
    if (candidate.includes("E7AUDIENCE")) return "E7AUDIENCE";
    if (candidate === "E7" || candidate.startsWith("E7")) return "E7";
    if (candidate.includes("UKULTRA")) return "UKULTRA";
    if (candidate.includes("UBBXG") || candidate.includes("BUILDINGBRIDGEXG")) return "UBBXG";
    if (candidate === "UBB" || candidate.includes("BUILDINGBRIDGE")) return "UBB";
    if (candidate.includes("UAIRWIRE") || candidate.includes("AIRWIRE")) return "UAIRWIRE";
    if (candidate.includes("UDBPROSECTOR") || candidate.includes("DEVICEBRIDGEPROSECTOR")) return "UDBPROSECTOR";
    if (candidate.includes("UDBPRO") || candidate.includes("DEVICEBRIDGEPRO")) return "UDBPRO";
    if (candidate === "UDBS" || candidate.includes("UDBSWITCH") || candidate.includes("DEVICEBRIDGESWITCH")) return "UDBS";
    if (candidate.includes("UDBIOT") || candidate.includes("DEVICEBRIDGEIOT")) return "UDBIOT";
    if (candidate === "UDB" || candidate.includes("DEVICEBRIDGE")) return "UDB";
    if (candidate === "UCI" || candidate === "UNIFICABLEINTERNET") return "UCI";
    if (candidate.includes("UCGFIBER")) return "UCGFIBER";
    if (candidate.includes("CLOUDGATEWAYFIBER")) return "UCGFIBER";
    if (candidate === "UDM") return "UDM";
    if (candidate.includes("DREAMMACHINE")) return "UDM";
    if (candidate.includes("UDM67A")) return "UDMPRO";
    if (candidate.includes("UDMA67A")) return "UDM";
    if (candidate.includes("UDR7")) return "UDR7";
    if (candidate.includes("DREAMROUTER7")) return "UDR7";
    if (candidate.includes("UDR5GMAX")) return "UDR5GMAX";
    if (candidate.includes("DREAMROUTER5GMAX")) return "UDR5GMAX";
    if (candidate === "UDR") return "UDR";
    if (candidate.includes("DREAMROUTER")) return "UDR";
    if (candidate.includes("UDRULT")) return "UDRULT";
    if (candidate.includes("UCGULTRA")) return "UCGULTRA";
    if (candidate.includes("CLOUDGATEWAYULTRA")) return "UCGULTRA";
    if (candidate.includes("UCGMAX")) return "UCGMAX";
    if (candidate.includes("CLOUDGATEWAYMAX")) return "UCGMAX";
    if (candidate.includes("UCGINDUSTRIAL")) return "UCGINDUSTRIAL";
    if (candidate.includes("CLOUDGATEWAYINDUSTRIAL")) return "UCGINDUSTRIAL";
    if (EXPRESS_7_MODEL_IDS.has(candidate) || candidate.includes("UNIFIEXPRESS7")) return "UX7";
    if (candidate === "UX" || candidate === "UEX" || candidate.includes("UNIFIEXPRESS")) return "UX";
    if (candidate === "UTR" || candidate.includes("UNIFITRAVELROUTER")) return "UTR";
    if (candidate.includes("UXGMAX") || candidate.includes("UXGB")) return "UXGMAX";
    if (candidate === "UXG" || candidate.includes("UXGLITE")) return "UXGL";
    if (candidate.includes("UXGFIBER")) return "UXGFIBER";
    if (candidate === "UDW" || candidate.includes("DREAMWALL")) return "UDW";
    if (candidate === "UXGPRO") return "UXGPRO";
    if (candidate.includes("UXGPRO")) return "UXGPRO";
    if (candidate === "UXGL") return "UXGL";
    if (candidate.includes("UXGLITE")) return "UXGL";
    if (candidate.includes("UXGL")) return "UXGL";
    if (candidate === "UGW3") return "UGW3";
    if (candidate.includes("USG3P")) return "UGW3";
    if (candidate.includes("USG3")) return "UGW3";
    if (candidate === "UGW4") return "UGW4";
    if (candidate === "USGPRO") return "UGW4";
    if (candidate.includes("USGPRO4")) return "UGW4";
    if (candidate.includes("USG4")) return "UGW4";
    if (candidate === "UGWXG") return "UGWXG";
    if (candidate.includes("USGXG8")) return "UGWXG";
    if (candidate === "USAGGPRO") return "USAGGPRO";
    if (candidate.includes("PROAGGREGATION")) return "USAGGPRO";
    if (candidate.includes("AGGREGATIONPRO")) return "USAGGPRO";
    if (candidate === "USWF066") return "ECSAGGREGATION";
    if (candidate === "USWF067") return "ECS24POE";
    if (candidate === "USWF069") return "ECS48POE";
    if (candidate === "USWF004") return "ECS24SPOE";
    if (candidate === "USWF006") return "ECS48SPOE";
    if (candidate === "USL8A") return "USL8A";
    if (candidate.includes("USWAGGREGATION")) return "USL8A";
    if (candidate.includes("SWITCHAGGREGATION")) return "USL8A";
    if (candidate === "US648P") return "US648P";
    if (candidate.includes("ENTERPRISE48")) return "US648P";
    if (candidate === "US624P") return "US624P";
    if (candidate.includes("ENTERPRISE24")) return "US624P";
    if (candidate === "USXG24") return "USXG24";
    if (candidate.includes("USWENTERPRISEXG24")) return "USXG24";
    if (candidate.includes("ENTERPRISEXG24")) return "USXG24";
    if (candidate === "US68P") return "US68P";
    if (candidate.includes("ENTERPRISE8")) return "US68P";
    if (candidate === "USWED42") return "USWPROXG48POE";
    if (candidate === "USWED43") return "USWPROXG48";
    if (candidate === "USWED44") return "USWPROXG24POE";
    if (candidate === "USWED45") return "USWPROXG24";
    if (candidate === "USWED72") return "USWPROHD24POE";
    if (candidate === "USWED73") return "USWPROHD24";
    if (candidate === "USWED74") return "USWWAN";
    if (candidate === "USWED75") return "USWWANRJ45";
    if (candidate === "USWED76") return "USWPROXG8POE";
    if (candidate === "USWED77") return "USWPROXG10POE";
    if (candidate === "USLP24P") return "US24PRO";
    if (candidate === "USLP48P") return "US48PRO";
    if (candidate.includes("USWPROXG48POE")) return "USWPROXG48POE";
    if (candidate.includes("USWPROXG48")) return "USWPROXG48";
    if (candidate.includes("USWPROXG24POE")) return "USWPROXG24POE";
    if (candidate.includes("USWPROXG24")) return "USWPROXG24";
    if (candidate.includes("USWPROXG10POE")) return "USWPROXG10POE";
    if (candidate.includes("USWPROXG8POE")) return "USWPROXG8POE";
    if (candidate.includes("USWPROHD24POE")) return "USWPROHD24POE";
    if (candidate.includes("USWPROHD24")) return "USWPROHD24";
    if (candidate.includes("USWWANRJ45")) return "USWWANRJ45";
    if (candidate.includes("USWWAN")) return "USWWAN";
    if (candidate.includes("USWFLEXXG")) return "USWFLEXXG";
    if (candidate.includes("FLEXXG")) return "USWFLEXXG";
    if (candidate.includes("US6XG150")) return "USXG6POE";
    if (candidate.includes("USXG6POE")) return "USXG6POE";
    if (candidate.includes("USX6POE")) return "USXG6POE";
    if (candidate.includes("MISSIONCRITICAL")) return "USWMISSIONCRITICAL";
    if (candidate === "USL8MP") return "USWMISSIONCRITICAL";
    if (candidate.includes("ECSAGGREGATION")) return "ECSAGGREGATION";
    if (candidate.includes("ECS48SPOE")) return "ECS48SPOE";
    if (candidate.includes("ECS48POE")) return "ECS48POE";
    if (candidate.includes("ECS24SPOE")) return "ECS24SPOE";
    if (candidate.includes("ECS24POE")) return "ECS24POE";
    if (candidate === "USWINDUSTRIAL") return "USWINDUSTRIAL";
    if (candidate.includes("USWINDUSTRIAL")) return "USWINDUSTRIAL";
    if (candidate === "USWED05") return "USWINDUSTRIALED";
    if (candidate === "US48PRO") return "US48PRO";
    if (candidate.includes("US48PRO2")) return "US48PRO2";
    if (candidate.includes("US48PRO")) return "US48PRO";
    if (candidate.includes("USWPRO48POE")) return "US48PRO";
    if (candidate.includes("PRO48POE")) return "US48PRO";
    if (candidate.includes("USWPRO48")) return "US48PRO2";
    if (candidate.includes("SWITCHPRO48")) return "US48PRO2";
    if (candidate.includes("PRO48")) return "US48PRO2";
    if (candidate === "US24PRO2") return "US24PRO2";
    if (candidate.includes("US24PRO2")) return "US24PRO2";
    if (candidate === "US24PRO") return "US24PRO";
    if (candidate.includes("USWPRO24POE")) return "US24PRO";
    if (candidate.includes("PRO24POE")) return "US24PRO";
    if (candidate.includes("US24PRO")) return "US24PRO";
    if (candidate.includes("USWPRO24")) return "US24PRO2";
    if (candidate.includes("SWITCHPRO24")) return "US24PRO2";
    if (candidate === "USPM16P") return "USPM16P";
    if (candidate.includes("USWPROMAX16POE")) return "USPM16P";
    if (candidate.includes("PROMAX16POE")) return "USPM16P";
    if (candidate === "USPM16") return "USPM16";
    if (candidate.includes("USWPROMAX16")) return "USPM16";
    if (candidate.includes("PROMAX16")) return "USPM16";
    if (candidate === "USPM24P") return "USPM24P";
    if (candidate.includes("USWPROMAX24POE")) return "USPM24P";
    if (candidate.includes("PROMAX24POE")) return "USPM24P";
    if (candidate === "USPM24") return "USPM24";
    if (candidate.includes("USWPROMAX24")) return "USPM24";
    if (candidate.includes("PROMAX24")) return "USPM24";
    if (candidate === "USPM48P") return "USPM48P";
    if (candidate.includes("USWPROMAX48POE")) return "USPM48P";
    if (candidate.includes("PROMAX48POE")) return "USPM48P";
    if (candidate === "USPM48") return "USPM48";
    if (candidate.includes("USWPROMAX48")) return "USPM48";
    if (candidate.includes("PROMAX48")) return "USPM48";
    if (candidate.includes("USL16LPB")) return "USL16LPB";
    if (candidate.includes("USL16LP")) return "USL16LP";
    if (candidate === "USWED06") return "USL16LP";
    if (candidate.includes("USWLITE16")) return "USL16LPB";
    if (candidate.includes("LITE16")) return "USL16LPB";
    if (candidate.includes("LITE") && candidate.includes("16")) return "USL16LPB";
    if (candidate.includes("USL8LPB")) return "USL8LPB";
    if (candidate.includes("USL8LP")) return "USL8LP";
    if (candidate.includes("USWLITE8")) return "USL8LPB";
    if (candidate.includes("LITE8")) return "USL8LPB";
    if (candidate.includes("LITE") && candidate.includes("8")) return "USL8LPB";
    if (candidate === "US8") return "US8";
    if (candidate === "USC8P60") return "US8P60";
    if (candidate === "USC8P150") return "US8P150";
    if (candidate.includes("USC8")) return "USC8";
    if (candidate.includes("US8P60")) return "US8P60";
    if (candidate.includes("US860W")) return "US8P60";
    if (candidate.includes("US8P150")) return "US8P150";
    if (candidate.includes("US8150W")) return "US8P150";
    if (candidate.includes("S28150")) return "US8P150";
    if (candidate.includes("US16P150")) return "US16P150";
    if (candidate.includes("US16POE150")) return "US16P150";
    if (candidate.includes("US16150W")) return "US16P150";
    if (candidate.includes("S216150")) return "US16P150";
    if (candidate.includes("S224250")) return "US24P250";
    if (candidate.includes("S224500")) return "US24P500";
    if (candidate.includes("S248500")) return "US48P500";
    if (candidate.includes("S248750")) return "US48P750";
    if (candidate.includes("USMINI")) return "USMINI";
    if (candidate === "USMINI2") return "USMINI";
    if (candidate.includes("FLEXMINI")) return "USMINI";
    if (candidate.includes("USWFLEXMINI")) return "USMINI";
    if (candidate === "USWFLEX25G5") return "USWFLEX25G5";
    if (candidate.includes("USWFLEX25G5")) return "USWFLEX25G5";
    if (candidate.includes("USWED37")) return "USWFLEX25G8POE";
    if (candidate.includes("USWED36")) return "USWFLEX25G8";
    if (candidate.includes("USWED35")) return "USWFLEX25G5";
    if (candidate.includes("FLEX25G5")) return "USWFLEX25G5";
    if (candidate.includes("SWITCHFLEXMINI25G")) return "USWFLEX25G5";
    if (candidate === "USWFLEX25G8POE") return "USWFLEX25G8POE";
    if (candidate.includes("FLEX25G8POE")) return "USWFLEX25G8POE";
    if (candidate === "USWFLEX25G8") return "USWFLEX25G8";
    if (candidate.includes("FLEX25G8")) return "USWFLEX25G8";
    if (candidate.includes("USWFLEX25G8")) return "USWFLEX25G8";
    if (candidate === "USF5P") return "USF5P";
    if (candidate === "USFXG") return "USWFLEXXG";
    if (candidate.includes("USWFLEX")) return "USF5P";
    if (candidate === "USWULTRA210W") return "USWULTRA210W";
    if (candidate.includes("SWITCHULTRA210")) return "USWULTRA210W";
    if (candidate.includes("USWULTRA210")) return "USWULTRA210W";
    if (candidate === "USM8P210") return "USWULTRA210W";
    if (candidate === "USWULTRA60W") return "USWULTRA60W";
    if (candidate.includes("SWITCHULTRA60")) return "USWULTRA60W";
    if (candidate.includes("USWULTRA60")) return "USWULTRA60W";
    if (candidate === "USM8P60") return "USWULTRA60W";
    if (candidate === "USWULTRA") return "USWULTRA";
    if (candidate.includes("USWULTRA")) return "USWULTRA";
    if (candidate.includes("SWITCHULTRA")) return "USWULTRA";
    if (candidate === "USM8P") return "USWULTRA";
    if (candidate === "USL16P") return "USL16P";
    if (candidate === "USL16PB") return "USL16P";
    if (candidate.includes("USW16POE")) return "USL16P";
    if (candidate.includes("USW16P")) return "USL16P";
    if (candidate === "USL24P") return "USL24P";
    if (candidate === "USL24PB") return "USL24P";
    if (candidate === "USL24") return "USL24";
    if (candidate === "USL24B") return "USL24";
    if (candidate === "USWED08") return "USL24P";
    if (candidate.includes("USW24G2")) return "USL24";
    if (candidate.includes("USW24POE")) return "USL24P";
    if (candidate.includes("USW24P")) return "USL24P";
    if (candidate === "USL48P") return "USL48P";
    if (candidate === "USL48PB") return "USL48P";
    if (candidate === "USL48") return "USL48";
    if (candidate === "USL48B") return "USL48";
    if (candidate.includes("USW48G2")) return "USL48";
    if (candidate.includes("USW48POE")) return "USL48P";
    if (candidate.includes("USW48P")) return "USL48P";
    if (candidate.includes("USW24NONPOE")) return "USL24";
    if (candidate.includes("USW48NONPOE")) return "USL48";
    if (candidate.includes("USW24")) return "USL24";
    if (candidate.includes("USW48")) return "USL48";
    if (candidate.startsWith("US24P")) return "USL24P";
    if (candidate.startsWith("US48P")) return "USL48P";
    if (candidate.startsWith("US24")) return "USL24";
    if (candidate.startsWith("US48")) return "USL48";
  }
  return null;
}
function inferPortCountFromModel(device) {
  const text = normalizeModelKey(
    [device?.model, device?.name, device?.name_by_user].filter(Boolean).join(" ")
  );
  if ([device?.model_id, device?.model, device?.hw_version].map(normalizeModelKey).some((value) => EXPRESS_7_MODEL_IDS.has(value) || value.includes("UNIFIEXPRESS7"))) return 2;
  if (text.includes("UDMPROSE") || text.includes("UDMSE")) return 11;
  if (text.includes("UDMPROMAX") || text.includes("DREAMMACHINEPROMAX")) return 11;
  if (text.includes("UDMBEAST") || text.includes("DREAMMACHINEBEAST")) return 14;
  if (text.includes("EFG") || text.includes("UDMENT") || text.includes("ENTERPRISEFORTRESSGATEWAY")) return 6;
  if (text.includes("DREAMMACHINESE") || text.includes("DREAMMACHINEPROSE")) return 11;
  if (text.includes("UDMPRO")) return 11;
  if (text === "UDM" || text.includes("DREAMMACHINE")) return 5;
  if (text === "UDR" || text.includes("DREAMROUTER")) return 5;
  if (text.includes("UCGFIBER") || text.includes("CLOUDGATEWAYFIBER")) return 7;
  if (text.includes("UDMA67A") || text.includes("UDR7") || text.includes("DREAMROUTER7")) return 5;
  if (text.includes("UCGULTRA") || text.includes("CLOUDGATEWAYULTRA") || text.includes("UDRULT")) return 5;
  if (text.includes("UCGMAX") || text.includes("CLOUDGATEWAYMAX")) return 5;
  if (text.includes("UCGINDUSTRIAL") || text.includes("CLOUDGATEWAYINDUSTRIAL")) return 6;
  if (text.includes("UDR5GMAX")) return 5;
  if (text === "UX7" || text.includes("UNIFIEXPRESS7")) return 2;
  if (text === "UX" || text.includes("UNIFIEXPRESS")) return 2;
  if (text === "UTR" || text.includes("UNIFITRAVELROUTER")) return 2;
  if (text.includes("UXGMAX") || text.includes("UXGB")) return 5;
  if (text === "UXG") return 2;
  if (text.includes("UXGFIBER")) return 7;
  if (text === "UDW" || text.includes("DREAMWALL")) return 15;
  if (text.includes("UXGPRO")) return 4;
  if (text.includes("UXGL")) return 2;
  if (text.includes("UGWXG") || text.includes("USGXG8")) return 9;
  if (text.includes("UGW4")) return 6;
  if (text.includes("UGWHD4")) return 4;
  if (text.includes("UGW3")) return 3;
  if (text.includes("USAGGPRO") || text.includes("PROAGGREGATION")) return 32;
  if (text.includes("USL8A") || text.includes("USWAGGREGATION")) return 8;
  if (text.includes("USL16LPB") || text.includes("USL16LP") || text.includes("USWLITE16POE") || text.includes("LITE16")) return 16;
  if (text.includes("USL8LPB") || text.includes("USL8LP") || text.includes("USWLITE8POE") || text.includes("LITE8")) return 8;
  if (text.includes("US8P60") || text.includes("US860W") || text.includes("USC8")) return 8;
  if (text === "US8") return 8;
  if (text.includes("US8P150")) return 10;
  if (text.includes("S28150")) return 10;
  if (text.includes("USMINI") || text.includes("FLEXMINI")) return 5;
  if (text.includes("USWED37") || text.includes("USWED36")) return 10;
  if (text.includes("USWFLEX25G5") || text.includes("USWED35") || text.includes("FLEX25G5") || text.includes("SWITCHFLEXMINI25G")) return 5;
  if (text.includes("USWFLEX25G8POE") || text.includes("FLEX25G8POE") || text.includes("USWFLEX25G8")) return 10;
  if (text.includes("USF5P") || text.includes("USWFLEX")) return 5;
  if (text.includes("US16P150") || text.includes("US16P")) return 18;
  if (text.includes("S216150")) return 18;
  if (text.includes("USL16P")) return 18;
  if (text.includes("US24PRO2") || text.includes("US24PRO") || text.includes("USWPRO24") || text.includes("SWITCHPRO24")) return 26;
  if (text.includes("US48PRO2") || text.includes("US48PRO") || text.includes("USWPRO48") || text.includes("SWITCHPRO48")) return 52;
  if (text.includes("USPM16P") || text.includes("USPM16") || text.includes("PROMAX16")) return 18;
  if (text.includes("USPM24P") || text.includes("USPM24") || text.includes("PROMAX24")) return 26;
  if (text.includes("USPM48P") || text.includes("USPM48") || text.includes("PROMAX48")) return 52;
  if (text.includes("US648P") || text.includes("ENTERPRISE48POE")) return 52;
  if (text.includes("US624P") || text.includes("ENTERPRISE24POE")) return 26;
  if (text.includes("USXG24") || text.includes("ENTERPRISEXG24")) return 26;
  if (text.includes("US68P") || text.includes("ENTERPRISE8POE")) return 10;
  if (text.includes("USWPROXG48")) return 52;
  if (text.includes("USWPROHD24")) return 28;
  if (text.includes("USWPROXG24")) return 26;
  if (text.includes("USWPROXG10POE")) return 12;
  if (text.includes("USWPROXG8POE")) return 10;
  if (text.includes("USWWANRJ45")) return 4;
  if (text.includes("USWFLEXXG")) return 5;
  if (text.includes("USWWAN")) return 4;
  if (text.includes("US6XG150") || text.includes("USXG6POE") || text.includes("USX6POE")) return 6;
  if (text.includes("MISSIONCRITICAL")) return 9;
  if (text.includes("ECSAGGREGATION")) return 32;
  if (text.includes("ECS48")) return 52;
  if (text.includes("ECS24")) return 28;
  if (text.includes("USWINDUSTRIAL")) return 10;
  if (text.includes("USL48P") || text.includes("USL48")) return 52;
  if (text.includes("USL24P") || text.includes("USL24")) return 26;
  if (text.includes("S224250") || text.includes("S224500")) return 26;
  if (text.includes("S248500") || text.includes("S248750")) return 52;
  if (text.includes("USWULTRA")) return 8;
  if (text.includes("48")) return 48;
  if (text.includes("24")) return 24;
  if (text.includes("16")) return 16;
  return null;
}
function resolveInWallPorts(layout, ports) {
  if (!ports?.length) return layout;
  const valid = ports.filter(({ port }) => Number.isInteger(port) && port >= 1 && port <= layout.portCount);
  const inputs = valid.filter((p) => /^PoE In \+ Data$/i.test(p.port_label));
  const outputs = valid.filter((p) => /^PoE Out \+ Data$/i.test(p.port_label) && (p.poe_switch_entity || p.poe_power_entity || p.power_cycle_entity));
  if (inputs.length !== 1 || outputs.length !== 1) return layout;
  const uplink = inputs[0].port;
  const output = outputs[0].port;
  if (uplink === output) return layout;
  return {
    ...layout,
    rows: [range(1, layout.portCount).filter((port) => port !== uplink)],
    apUplinkPort: uplink,
    specialSlots: [{ ...layout.specialSlots[0], port: uplink }],
    poePortRange: [output, output]
  };
}
function getDeviceLayout(device, discoveredPorts = []) {
  const modelKey = resolveModelKey(device);
  const inferredPortCount = inferPortCountFromModel(device) || (discoveredPorts.length > 0 ? Math.max(...discoveredPorts.map((p) => p.port)) : 0);
  const looksSwitchLike = modelStartsWith(device, SWITCH_MODEL_PREFIXES);
  const looksGatewayLike = modelStartsWith(device, GATEWAY_MODEL_PREFIXES);
  if (modelKey && MODEL_REGISTRY[modelKey]) {
    const layout = { modelKey, ...MODEL_REGISTRY[modelKey] };
    return applyRj45LayoutHints(layout.frontStyle === "ap-in-wall" && layout.preserveDeclaredRows ? resolveInWallPorts(layout, discoveredPorts) : layout);
  }
  if (looksGatewayLike && inferredPortCount > 0) {
    const lanPortCount = Math.max(1, inferredPortCount - 1);
    return applyRj45LayoutHints({
      modelKey: null,
      kind: "gateway",
      frontStyle: inferredPortCount > 8 ? "gateway-rack" : "gateway-single-row",
      rows: [range(1, lanPortCount)],
      portCount: inferredPortCount,
      displayModel: device?.model || `UniFi Gateway (${inferredPortCount}p)`,
      specialSlots: [{ key: "wan", label: "WAN", port: inferredPortCount }]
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
      specialSlots: []
    };
  }
  if (inferredPortCount > 0) {
    return applyRj45LayoutHints({
      modelKey: null,
      ...defaultSwitchLayout(inferredPortCount),
      displayModel: device?.model || `UniFi Device (${inferredPortCount}p)`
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
      specialSlots: []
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
      specialSlots: []
    };
  }
  return applyRj45LayoutHints({
    modelKey: null,
    kind: "gateway",
    frontStyle: "gateway-generic",
    rows: [],
    portCount: 0,
    displayModel: device?.model || "UniFi Gateway",
    specialSlots: []
  });
}

// src/identity.js
function normalizeText(value) {
  return String(value ?? "").trim();
}
function normalizeMac(value) {
  const raw = String(value ?? "").toLowerCase().replace(/[^0-9a-f]/g, "");
  if (raw.length !== 12) return null;
  return raw.match(/.{1,2}/g)?.join(":") || null;
}
function extractFirstMac(value) {
  const text = String(value ?? "");
  const match = text.match(/(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}|[0-9a-f]{12}/i);
  if (!match) return null;
  return normalizeMac(match[0]);
}
function sameMac(a, b) {
  const left = normalizeMac(a);
  const right = normalizeMac(b);
  return !!left && !!right && left === right;
}
function extractPrimaryMacFromConnections(connections) {
  if (!Array.isArray(connections)) return null;
  for (const entry of connections) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const [type, value] = entry;
    const key = String(type ?? "").toLowerCase();
    if (key !== "mac") continue;
    const mac = extractFirstMac(value);
    if (mac) return mac;
  }
  for (const entry of connections) {
    if (!Array.isArray(entry) || entry.length < 2) continue;
    const mac = extractFirstMac(entry[1]);
    if (mac) return mac;
  }
  return null;
}
function buildNormalizedDeviceIdentity(device) {
  const parentDeviceId = device?.parent_device_id || null;
  return {
    device_id: device?.id || null,
    parent_device_id: parentDeviceId,
    is_child_device: !!parentDeviceId,
    model_id: normalizeText(device?.model_id),
    model: normalizeText(device?.model),
    manufacturer: normalizeText(device?.manufacturer),
    name: normalizeText(device?.name_by_user || device?.name),
    hw_version: normalizeText(device?.hw_version),
    sw_version: normalizeText(device?.sw_version),
    primary_mac: extractPrimaryMacFromConnections(device?.connections),
    config_entry_id: device?.config_entry_id || null,
    config_subentry_id: device?.config_subentry_id || null
  };
}
function extractDeviceMacs(device) {
  const macs = /* @__PURE__ */ new Set();
  const candidates = [device?.connections, device?.identifiers];
  for (const block of candidates) {
    if (!Array.isArray(block)) continue;
    for (const entry of block) {
      if (!Array.isArray(entry) || entry.length < 2) continue;
      const [, value] = entry;
      const mac = extractFirstMac(value);
      if (mac) macs.add(mac);
    }
  }
  const primaryMac = extractPrimaryMacFromConnections(device?.connections);
  if (primaryMac) macs.add(primaryMac);
  return macs;
}
function findDeviceByMac(devices, mac) {
  const normalized = normalizeMac(mac);
  if (!normalized) return null;
  for (const device of devices || []) {
    if (device?.parent_device_id) continue;
    const macs = extractDeviceMacs(device);
    if (macs.has(normalized)) return device;
  }
  return null;
}

// src/unique-id.js
var PORT_FEATURE_PREFIXES = {
  port: "port_control",
  power_cycle: "power_cycle",
  poe: "poe_control",
  poe_power: "poe_power",
  port_rx: "port_rx",
  port_tx: "port_tx",
  port_bandwidth_rx: "port_rx",
  port_bandwidth_tx: "port_tx",
  port_link_speed: "link_speed"
};
var DEVICE_FEATURE_PREFIXES = {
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
  wired_speed: "client_link_speed"
};
function parseUnifiPortUniqueId(uniqueId) {
  const raw = String(uniqueId ?? "").trim().toLowerCase();
  if (!raw) return null;
  const match = raw.match(/^([a-z0-9_]+)-([0-9a-f:]{17}|[0-9a-f]{12})_(\d+|[a-z][a-z0-9.-]*)$/i);
  if (!match) return null;
  const [, prefix, macRaw, portKey] = match;
  const feature = PORT_FEATURE_PREFIXES[prefix] || null;
  const mac = normalizeMac(macRaw);
  if (!feature || !mac) return null;
  if (/^[a-z]/i.test(portKey)) return { feature, mac, port: null, interfaceName: portKey };
  const port = Number.parseInt(portKey, 10);
  return Number.isInteger(port) ? { feature, mac, port } : null;
}
function parseUnifiDeviceUniqueId(uniqueId) {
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
function parseUnifiOutletUniqueId(uniqueId) {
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
function parseUnifiObjectUniqueId(uniqueId) {
  const raw = String(uniqueId ?? "").trim().toLowerCase();
  if (!raw) return null;
  const match = raw.match(/^(wlan|qr_code|regenerate_password|firewall_policy)-(.+)$/i);
  if (!match) return null;
  const [, prefix, objectId] = match;
  const featureMap = {
    wlan: "wlan_control",
    qr_code: "wlan_qr_code",
    regenerate_password: "wlan_regenerate_password",
    firewall_policy: "firewall_policy"
  };
  return {
    feature: featureMap[prefix] || null,
    object_id: objectId || null
  };
}

// src/capabilities.js
function emptyBucket() {
  return { active: 0, disabled: 0, hidden: 0 };
}
function statusKey(entity) {
  if (entity?.disabled_by) return "disabled";
  if (entity?.hidden_by) return "hidden";
  return "active";
}
function inferCapability(entity, identity) {
  const domain = String(entity?.entity_id || "").split(".")[0] || "";
  const tk = String(entity?.translation_key || "").toLowerCase();
  const uniqueId = entity?.unique_id || "";
  const outletInfo = parseUnifiOutletUniqueId(uniqueId);
  if (outletInfo && (!identity?.primary_mac || sameMac(outletInfo.mac, identity.primary_mac))) {
    if (outletInfo.feature === "outlet_control" && domain === "switch") return "outlet_control";
    if (outletInfo.feature === "outlet_power" && domain === "sensor") return "outlet_power";
  }
  const portInfo = parseUnifiPortUniqueId(uniqueId);
  if (portInfo && sameMac(portInfo.mac, identity?.primary_mac)) {
    if (portInfo.feature === "port_control") return "port_control";
    if (portInfo.feature === "power_cycle") return "power_cycle";
    if (portInfo.feature === "poe_power") return "poe_power";
    if (portInfo.feature === "port_rx") return "port_rx";
    if (portInfo.feature === "port_tx") return "port_tx";
    if (portInfo.feature === "link_speed") return "link_speed";
  }
  const deviceInfo = parseUnifiDeviceUniqueId(uniqueId);
  if (deviceInfo && sameMac(deviceInfo.mac, identity?.primary_mac)) {
    if (deviceInfo.feature === "uplink_mac") return "uplink_mac";
    if (deviceInfo.feature === "restart") return "restart";
    if (deviceInfo.feature === "client_rx") return "client_rx";
    if (deviceInfo.feature === "client_tx") return "client_tx";
    if (deviceInfo.feature === "client_link_speed") return "link_speed";
  }
  const objectInfo = parseUnifiObjectUniqueId(uniqueId);
  if (objectInfo?.feature === "wlan_control" || tk === "wlan_control") return "wlan_control";
  if (objectInfo?.feature === "firewall_policy" || tk === "firewall_policy_control") {
    return "firewall_policy";
  }
  if (domain === "button" && (tk === "restart" || tk === "reboot" || tk === "power_cycle")) {
    return tk === "power_cycle" ? "power_cycle" : "restart";
  }
  if (domain === "sensor" && tk === "port_bandwidth_rx") return "port_rx";
  if (domain === "sensor" && tk === "port_bandwidth_tx") return "port_tx";
  if (domain === "sensor" && tk === "client_bandwidth_rx") return "client_rx";
  if (domain === "sensor" && tk === "client_bandwidth_tx") return "client_tx";
  if (domain === "sensor" && (tk === "port_link_speed" || tk === "link_speed")) return "link_speed";
  if (domain === "sensor" && (tk === "poe_power" || tk === "port_poe_power" || tk === "poe_power_consumption")) {
    return "poe_power";
  }
  if (domain === "switch" && tk === "poe_port_control") return "port_control";
  if (domain === "sensor" && tk === "device_uplink_mac") return "uplink_mac";
  return null;
}
function buildDeviceCapabilities(entities, identity) {
  const counts = {
    restart: emptyBucket(),
    ports: emptyBucket(),
    port_control: emptyBucket(),
    power_cycle: emptyBucket(),
    poe_power: emptyBucket(),
    port_rx: emptyBucket(),
    port_tx: emptyBucket(),
    client_rx: emptyBucket(),
    client_tx: emptyBucket(),
    link_speed: emptyBucket(),
    uplink_mac: emptyBucket(),
    ap_stats: emptyBucket(),
    led_control: emptyBucket(),
    wlan_control: emptyBucket(),
    firewall_policy: emptyBucket(),
    outlet_control: emptyBucket(),
    outlet_power: emptyBucket()
  };
  for (const entity of entities || []) {
    const status = statusKey(entity);
    const cap = inferCapability(entity, identity);
    if (cap && counts[cap]) counts[cap][status] += 1;
    const portInfo = parseUnifiPortUniqueId(entity?.unique_id || "");
    if (portInfo && (!identity?.primary_mac || sameMac(portInfo.mac, identity?.primary_mac))) {
      counts.ports[status] += 1;
    }
    const id = String(entity?.entity_id || "").toLowerCase();
    if (id.startsWith("light.") && (id.includes("led") || String(entity?.translation_key || "").includes("led"))) {
      counts.led_control[status] += 1;
    }
    if (id.startsWith("sensor.") && (id.includes("_clients") || id.includes("_uptime"))) {
      counts.ap_stats[status] += 1;
    }
  }
  const out = { counts };
  for (const [key, bucket] of Object.entries(counts)) {
    out[key] = bucket.active + bucket.disabled + bucket.hidden > 0;
  }
  return out;
}

// src/classify.js
function normalizeModel(value) {
  return String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
function startsWithAny(value, prefixes) {
  return prefixes.some((prefix) => value.startsWith(prefix));
}
function fromModel(model) {
  if (startsWithAny(model, GATEWAY_MODEL_PREFIXES)) return "gateway";
  if (startsWithAny(model, SWITCH_MODEL_PREFIXES)) return "switch";
  if (startsWithAny(model, AP_MODEL_PREFIXES)) return "access_point";
  return null;
}
function isUnifiWlan(device) {
  return normalizeModel(device?.model) === "UNIFIWLAN";
}
function classifyDeviceType(identity, capabilities, entities = [], device = null) {
  if (isUnifiWlan(device ?? identity)) return "unknown";
  if (identity?.is_child_device || identity?.parent_device_id || device?.parent_device_id) {
    return "unknown";
  }
  const model = normalizeModel(identity?.model_id || identity?.model || identity?.hw_version || "");
  const manufacturer = String(identity?.manufacturer || "").toLowerCase();
  const name = String(identity?.name || "").toLowerCase();
  const translationKeys = new Set((entities || []).map((entity) => String(entity?.translation_key || "").toLowerCase()));
  const upsSignals = ["USPDA2B", "USWDA24", "USWDA25"].includes(model) || translationKeys.has("ups_battery_level") || translationKeys.has("ups_battery_runtime") || name.includes("ups 2u") || name.includes("uninterruptible power supply");
  if (upsSignals) return "ups";
  const modelIdentity = device ?? identity;
  const exactKind = MODEL_REGISTRY[resolveExactModelKey(modelIdentity)]?.kind;
  if (exactKind) return exactKind;
  const modelKey = resolveModelKey(modelIdentity);
  if (MODEL_REGISTRY[modelKey]?.kind === "power_distribution") return "power_distribution";
  const registryType = fromModel(model);
  if (registryType) return registryType;
  const gatewaySignals = model.startsWith("UXG") || model.startsWith("UDM") || model.startsWith("UCG") || model.startsWith("UGW") || model.startsWith("UX") || model.startsWith("UDW") || model.startsWith("EFG") || model.startsWith("UTR") || name.includes("gateway") || name.includes("router");
  if (gatewaySignals) return "gateway";
  const gatewayModelKeys = ["UDM", "UDR", "UDMPRO", "UDMPROSE", "UDMPROMAX", "UDMBEAST", "UXGPRO", "UXGL", "UXGMAX", "UX", "UX7", "UGW3", "UGW4", "UGWXG", "UCGULTRA", "UCGMAX", "UCGFIBER", "UCGINDUSTRIAL", "UDR7", "UDRULT", "UDR5GMAX", "UDW", "EFG", "UTR"];
  const hasPortSignals = !!(capabilities?.ports || capabilities?.port_control || capabilities?.poe_power);
  if (modelKey) {
    const resolvedModelType = MODEL_REGISTRY[modelKey]?.kind;
    if (["gateway", "switch", "access_point"].includes(resolvedModelType)) {
      return resolvedModelType;
    }
    if (gatewayModelKeys.includes(modelKey)) {
      return "gateway";
    }
    if (["USMINI", "USWULTRA", "US8P60", "US8P150", "USL8LP", "USL16LP", "US24PRO", "US48PRO"].includes(modelKey) || modelKey.startsWith("US") || modelKey.startsWith("ECS")) {
      return "switch";
    }
  }
  if (capabilities?.outlet_control || capabilities?.outlet_power) return "power_distribution";
  if (capabilities?.ap_stats || capabilities?.uplink_mac) return "access_point";
  if (hasPortSignals) return "switch";
  if (manufacturer.includes("ubiquiti") || manufacturer.includes("unifi")) {
    if (name.includes("switch")) return "switch";
    if (name.includes("access point") || name.includes(" ap")) return "access_point";
  }
  if (translationKeys.has("port_control") || translationKeys.has("poe_port_control")) return "switch";
  if (translationKeys.has("device_uplink_mac")) return "access_point";
  const entityIds = (entities || []).map((e) => String(e?.entity_id || "").toLowerCase());
  if (entityIds.some((id) => id.includes("_port_") || id.includes("_sfp_"))) return "switch";
  return "unknown";
}

// src/helpers.js
function normalize(value) {
  return String(value ?? "").trim();
}
function lower(value) {
  return normalize(value).toLowerCase();
}
function normalizePositivePortNumbers(value) {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.map((entry) => Number(entry)).filter((port) => Number.isInteger(port) && port > 0))).sort((a, b) => a - b);
}
function normalizeUpsLayout(value) {
  const layout = lower(value);
  return ["combined", "front", "back"].includes(layout) ? layout : "combined";
}
function isDynamicOutletDetailsEnabled(config) {
  return typeof config?.dynamic_outlet_details === "boolean" ? config.dynamic_outlet_details : config?.dynamic_port_details === true;
}
function isOutletDeviceType(type) {
  return type === "ups" || type === "power_distribution";
}
function normalizePortNames(value) {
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
function normalizeLagGroups(value) {
  if (!Array.isArray(value)) return [];
  const assignedPorts = /* @__PURE__ */ new Set();
  const groups = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const ports = normalizePositivePortNumbers(entry.ports).filter((port) => !assignedPorts.has(port));
    if (ports.length < 2) continue;
    const name = typeof entry.name === "string" ? entry.name.trim() : "";
    const normalized = { name: name || `LAG ${groups.length + 1}`, ports };
    groups.push(normalized);
    ports.forEach((port) => assignedPorts.add(port));
  }
  return groups;
}
function applyLagGroups(slotData, lagGroups) {
  const groupsByPort = /* @__PURE__ */ new Map();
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
    numbered: apply(slotData?.numbered)
  };
}
function applyPortNames(slotData, portNames) {
  const normalized = normalizePortNames(portNames);
  const apply = (slots) => (slots || []).map((slot) => {
    const name = normalized[slot?.port];
    return name ? { ...slot, port_label: name } : slot;
  });
  return {
    specials: apply(slotData?.specials),
    numbered: apply(slotData?.numbered)
  };
}
function entityText(entity) {
  const translationValues = entity?.translation_placeholders && typeof entity.translation_placeholders === "object" ? Object.values(entity.translation_placeholders) : [];
  return lower(
    [
      entity?.entity_id,
      entity?.unique_id,
      entity?.original_name,
      entity?.name,
      entity?.platform,
      entity?.device_class,
      entity?.translation_key,
      entity?.original_device_class,
      ...translationValues
    ].filter(Boolean).join(" ")
  );
}
function isUnifiConfigEntry(entry) {
  const domain = lower(entry?.domain);
  const title = lower(entry?.title);
  return domain === "unifi" || domain === "unifi_network" || domain.includes("unifi") || title.includes("unifi");
}
function extractUnifiEntryIds(configEntries) {
  return new Set(
    (configEntries || []).filter(isUnifiConfigEntry).map((e) => e.entry_id)
  );
}
function hasUbiquitiManufacturer(device) {
  const m = lower(device?.manufacturer);
  return m.includes("ubiquiti") || m.includes("unifi");
}
function normalizeModelStr(value) {
  return String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
var INDEXED_PORT_ID_RE = /(?:^|[_-])(?:port|lan|eth|ethernet)[_-]?(\d+)(?:[_-]|$)|(?:^|[_-])q?sfp(?:28)?[_-]?(\d+)(?:[_-]|$)/i;
function findIndexedPortIdMatch(value) {
  const match = String(value || "").match(INDEXED_PORT_ID_RE);
  if (!match) return null;
  return [match[0], match[1] || match[2]];
}
function hasIndexedPortId(entityId) {
  return !!findIndexedPortIdMatch(entityId);
}
function modelStartsWith2(device, prefixes) {
  const candidates = [device?.model_id, device?.model, device?.hw_version].filter(Boolean).map(normalizeModelStr);
  return prefixes.some((pfx) => candidates.some((c) => c.startsWith(pfx)));
}
function isVirtualControllerDevice(device) {
  const model = lower(device?.model);
  const name = lower(device?.name_by_user || device?.name);
  const combined = `${model} ${name}`;
  return combined.includes("network application") || combined.includes("unifi os") || combined.includes("controller");
}
function hasInfrastructureEntitySignals(entities = []) {
  if (entities.some(
    (entity) => hasIndexedPortId(entity.entity_id) || parseUnifiPortUniqueId(entity.unique_id) || parseUnifiOutletUniqueId(entity.unique_id)
  )) return true;
  const hasRebootControl = entities.some((e) => {
    const id = lower(e?.entity_id);
    if (!id.startsWith("button.")) return false;
    return id.includes("reboot") || id.includes("restart") || id.includes("power_cycle");
  });
  if (hasRebootControl) return true;
  const hasUpsTelemetry = entities.some(
    (e) => String(e?.translation_key || "").toLowerCase().startsWith("ups_")
  );
  if (hasUpsTelemetry) return true;
  return entities.some((e) => {
    const id = lower(e?.entity_id);
    if (!id.startsWith("sensor.") && !id.startsWith("binary_sensor.")) return false;
    const parsed = parseUnifiDeviceUniqueId(e?.unique_id);
    return id.includes("cpu") || id.includes("memory") || id.includes("temperature") || id.endsWith("_uptime") || id.includes("_uptime_") || id.endsWith("_clients") || id.includes("_clients_") || ["uptime", "clients", "status"].includes(parsed?.feature);
  });
}
function getDeviceType(device, entities = []) {
  const identity = buildNormalizedDeviceIdentity(device);
  const capabilities = buildDeviceCapabilities(entities, identity);
  return classifyDeviceType(identity, capabilities, entities, device);
}
function hasUpsFrontDisplay(device) {
  return MODEL_REGISTRY[resolveModelKey(device)]?.upsFrontDisplay === true;
}
function isUpsTower(device) {
  return MODEL_REGISTRY[resolveModelKey(device)]?.frontStyle === "ups-tower";
}
function getDeviceOutletEntities(entities, identity = null) {
  const outlets = /* @__PURE__ */ new Map();
  const deviceMac = normalizeMac(identity?.primary_mac);
  for (const entity of entities || []) {
    if (entity?.disabled_by) continue;
    const parsed = parseUnifiOutletUniqueId(entity?.unique_id);
    if (!parsed || deviceMac && parsed.mac !== deviceMac) continue;
    const control = parsed.feature === "outlet_control" && lower(entity?.entity_id).startsWith("switch.");
    const power = parsed.feature === "outlet_power" && lower(entity?.entity_id).startsWith("sensor.");
    if (!control && !power) continue;
    const outlet = outlets.get(parsed.outlet) || {
      index: parsed.outlet,
      entity_id: null,
      label: `Outlet ${parsed.outlet}`
    };
    if (control) {
      outlet.entity_id = entity.entity_id;
      outlet.label = normalize(entity.child_device_name || entity.original_name || entity.name) || outlet.label;
    } else {
      outlet.power_entity = entity.entity_id;
      if (!outlet.entity_id) {
        outlet.label = normalize(entity.child_device_name || entity.translation_placeholders?.outlet_name) || outlet.label;
      }
    }
    outlets.set(parsed.outlet, outlet);
  }
  return Array.from(outlets.values()).sort((left, right) => left.index - right.index);
}
function getWSErrorCode(err) {
  if (err?.code != null) return err.code;
  if (err?.error?.code != null) return err.error.code;
  return null;
}
function getWSErrorMessage(err) {
  return String(err?.message ?? err?.error?.message ?? "").toLowerCase();
}
function isIgnorableWSError(err) {
  const code = getWSErrorCode(err);
  const msg = getWSErrorMessage(err);
  return code === 3 || code === "3" || code === "unknown_command" || msg.includes("unknown command") || msg.includes("not connected") || msg.includes("disconnected") || msg.includes("socket closed") || msg.includes("connection lost");
}
async function safeCallWS(hass, msg, fallback = []) {
  try {
    return await hass.callWS(msg);
  } catch (err) {
    if (!isIgnorableWSError(err)) {
      console.warn("[unifi-device-card] WS failed", msg?.type, err);
    }
    return fallback;
  }
}
var REGISTRY_CACHE_TTL = 3e4;
var REGISTRY_RETRY_INTERVALS = [5e3, 1e4, 2e4, 3e4];
var _registryCache = /* @__PURE__ */ new WeakMap();
var _registryInflight = /* @__PURE__ */ new WeakMap();
var DEVICE_CONTEXT_CACHE_TTL = 3e4;
var _deviceContextCache = /* @__PURE__ */ new WeakMap();
var _deviceContextInflight = /* @__PURE__ */ new WeakMap();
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
  if (!map.has(hass)) map.set(hass, /* @__PURE__ */ new Map());
  return map.get(hass);
}
function groupEntitiesByDevice(entities) {
  const grouped = /* @__PURE__ */ new Map();
  for (const entity of entities) {
    if (!entity.device_id) continue;
    if (!grouped.has(entity.device_id)) grouped.set(entity.device_id, []);
    grouped.get(entity.device_id).push(entity);
  }
  return grouped;
}
function isUnifiPortOrOutletDevice(device) {
  return !!device?.parent_device_id && (device.identifiers || []).some(
    ([domain, identifier]) => domain === "unifi" && (parseUnifiPortUniqueId(identifier)?.feature === "port_control" || parseUnifiOutletUniqueId(identifier)?.feature === "outlet_control")
  );
}
function groupUnifiChildrenByParent(devices) {
  const grouped = /* @__PURE__ */ new Map();
  for (const device of devices) {
    if (!isUnifiPortOrOutletDevice(device)) continue;
    if (!grouped.has(device.parent_device_id)) grouped.set(device.parent_device_id, []);
    grouped.get(device.parent_device_id).push(device);
  }
  return grouped;
}
function getDeviceEntities(deviceId, entitiesByDevice, childrenByParent) {
  const direct = entitiesByDevice.get(deviceId) || [];
  const children = childrenByParent.get(deviceId);
  if (!children) return direct;
  return [
    ...direct,
    ...children.flatMap((child) => (entitiesByDevice.get(child.id) || []).filter((entity) => entity.platform === "unifi").map((entity) => ({ ...entity, child_device_name: child.name })))
  ];
}
function registryScope(hass) {
  return hass.connection ?? hass;
}
async function loadRegistryList(hass, type, previous) {
  if (previous && Date.now() < previous.expiresAt) return previous;
  const result = await safeCallWS(hass, { type }, null);
  if (Array.isArray(result)) {
    return { items: result, expiresAt: Date.now() + REGISTRY_CACHE_TTL, failures: 0 };
  }
  const failures = Math.min((previous?.failures ?? 0) + 1, REGISTRY_RETRY_INTERVALS.length);
  return {
    items: previous?.items ?? [],
    expiresAt: Date.now() + REGISTRY_RETRY_INTERVALS[failures - 1],
    failures
  };
}
async function getAllData(hass) {
  return (await getRegistrySnapshot(hass)).data;
}
async function getRegistrySnapshot(hass) {
  const scope = registryScope(hass);
  const now = Date.now();
  const cached = _registryCache.get(scope);
  if (cached && now < cached.expiresAt) {
    return cached;
  }
  const inflight = _registryInflight.get(scope);
  if (inflight) return inflight;
  const promise = (async () => {
    const [deviceList, entityList, entryList] = await Promise.all([
      loadRegistryList(hass, "config/device_registry/list", cached?.deviceList),
      loadRegistryList(hass, "config/entity_registry/list", cached?.entityList),
      loadRegistryList(hass, "config_entries/get", cached?.entryList)
    ]);
    const devices = deviceList.items;
    const allEntities = entityList.items;
    const entities = allEntities.filter((e) => !e.disabled_by && !e.hidden_by);
    const data = {
      devices,
      entitiesByDevice: groupEntitiesByDevice(entities),
      allEntitiesByDevice: groupEntitiesByDevice(allEntities),
      childrenByParent: groupUnifiChildrenByParent(devices),
      configEntries: entryList.items
    };
    const lists = [deviceList, entityList, entryList];
    const failures = lists.filter((list) => list.failures > 0);
    const snapshot = {
      data,
      deviceList,
      entityList,
      entryList,
      expiresAt: Math.min(...lists.map((list) => list.expiresAt)),
      retryAt: failures.length ? Math.min(...failures.map((list) => list.expiresAt)) : 0
    };
    _registryCache.set(scope, snapshot);
    return snapshot;
  })();
  _registryInflight.set(scope, promise);
  try {
    return await promise;
  } finally {
    _registryInflight.delete(scope);
  }
}
function isUnifiDevice(device, unifiEntryIds, entities) {
  if (device.parent_device_id) return false;
  if (isVirtualControllerDevice(device)) return false;
  const hasInfraSignals = hasInfrastructureEntitySignals(entities);
  const configEntryId = normalize(device?.config_entry_id);
  const belongsToUnifiEntry = unifiEntryIds.has(configEntryId);
  if (belongsToUnifiEntry) {
    if (hasInfraSignals || !!resolveModelKey(device)) return true;
    if (modelStartsWith2(device, [
      ...SWITCH_MODEL_PREFIXES,
      ...GATEWAY_MODEL_PREFIXES,
      ...AP_MODEL_PREFIXES
    ])) {
      return true;
    }
    if (hasUbiquitiManufacturer(device) && getDeviceType(device, entities) !== "unknown") {
      return true;
    }
    return false;
  }
  if (resolveModelKey(device)) return true;
  if (modelStartsWith2(device, [
    ...SWITCH_MODEL_PREFIXES,
    ...GATEWAY_MODEL_PREFIXES,
    ...AP_MODEL_PREFIXES
  ])) {
    return true;
  }
  if (entities.some((e) => hasIndexedPortId(e.entity_id)) && hasUbiquitiManufacturer(device)) {
    return true;
  }
  if (hasUbiquitiManufacturer(device) && getDeviceType(device, entities) === "access_point" && hasInfraSignals) {
    return true;
  }
  return false;
}
function buildDeviceLabel(device, type) {
  const name = normalize(device.name_by_user) || normalize(device.name) || normalize(device.model) || "Unknown device";
  const model = normalize(device.model);
  const typeLabel = type === "gateway" ? "Gateway" : type === "access_point" ? "Access Point" : type === "ups" ? "UPS" : type === "power_distribution" ? "SmartPower" : "Switch";
  if (model && lower(model) !== lower(name)) return `${name} \xB7 ${model} (${typeLabel})`;
  return `${name} (${typeLabel})`;
}
function extractFirmware(device) {
  if (normalize(device?.sw_version)) return normalize(device.sw_version);
  return "";
}
function isSensorEntity(entity) {
  return lower(entity?.entity_id).startsWith("sensor.");
}
function findDeviceEntityByPatterns(entities, patterns = [], candidateIsValid = null) {
  for (const entity of entities || []) {
    if (!isSensorEntity(entity)) continue;
    if (isPortLevelTelemetrySensor(entity)) continue;
    const text = entityText(entity);
    if (patterns.some((pattern) => text.includes(pattern))) {
      if (candidateIsValid && !candidateIsValid(entity, text)) continue;
      return entity.entity_id;
    }
  }
  return null;
}
function findDeviceEntityByCanonicalSuffix(entities, key) {
  const canonicalKey = canonicalStatText(key);
  for (const entity of entities || []) {
    if (!isSensorEntity(entity)) continue;
    if (isPortLevelTelemetrySensor(entity)) continue;
    const candidates = [entity?.entity_id?.split(".").slice(1).join("."), entity?.original_name, entity?.name];
    if (candidates.some((value) => {
      const canonicalValue = canonicalStatText(value);
      return canonicalValue === canonicalKey || canonicalValue.endsWith(`_${canonicalKey}`);
    })) {
      return entity.entity_id;
    }
  }
  return null;
}
function isPortLevelTelemetrySensor(entity) {
  const text = typeof entity === "string" ? lower(entity) : entityText(entity);
  return hasIndexedPortId(text) || text.includes("_wan_") || text.includes("link_speed") || text.includes("port_link_speed") || text.includes("port_bandwidth") || text.includes("poe_power") || text.includes("_rx") || text.includes("_tx") || text.includes("throughput");
}
function findDeviceUniqueIdTelemetryEntity(entities, features = []) {
  const allowed = new Set(features);
  for (const entity of entities || []) {
    if (!isSensorEntity(entity)) continue;
    const parsed = parseUnifiDeviceUniqueId(entity?.unique_id);
    if (parsed?.feature && allowed.has(parsed.feature)) return entity.entity_id;
  }
  return null;
}
function findCoreDeviceTelemetryEntity(entities, matchFn) {
  for (const entity of entities || []) {
    if (!isSensorEntity(entity)) continue;
    const text = entityText(entity);
    if (isPortLevelTelemetrySensor(entity) && !matchFn(entity, text)) continue;
    if (matchFn(entity, text)) return entity.entity_id;
  }
  return null;
}
function findSystemStatEntity(entities, includePatterns = [], excludePatterns = [], candidateIsValid = null) {
  for (const entity of entities || []) {
    if (!isSensorEntity(entity)) continue;
    if (isPortLevelTelemetrySensor(entity)) continue;
    const text = entityText(entity);
    if (!includePatterns.some((pattern) => text.includes(pattern))) continue;
    if (excludePatterns.some((pattern) => text.includes(pattern))) continue;
    if (candidateIsValid && !candidateIsValid(entity, text)) continue;
    return entity.entity_id;
  }
  return null;
}
var NON_TEMPERATURE_TELEMETRY_PATTERNS = [
  "uptime",
  "last_seen",
  "last seen",
  "lastseen",
  "timestamp",
  "date_time",
  "datetime",
  "date",
  "time",
  "duration",
  "connected_at",
  "updated_at"
];
var TEMPERATURE_TELEMETRY_TEXT_PATTERNS = [
  "device_temperature",
  "system_temperature",
  "board_temperature",
  "chassis_temperature",
  "internal_temperature",
  "ambient_temperature",
  "sensor.temperature"
];
var ABBREVIATED_TEMPERATURE_TEXT_RE = /(?:^|[._\-\s])(?:device|system|board|chassis|internal|ambient)?[._\-\s]?temp(?:$|[._\-\s])/;
function hasTemperatureDeviceClass(entity) {
  return lower(entity?.device_class) === "temperature" || lower(entity?.original_device_class) === "temperature";
}
function hasNonTemperatureTelemetrySignal(entity, text = entityText(entity)) {
  const deviceClass = lower(entity?.device_class);
  const originalDeviceClass = lower(entity?.original_device_class);
  if (["timestamp", "date", "datetime", "duration"].includes(deviceClass)) return true;
  if (["timestamp", "date", "datetime", "duration"].includes(originalDeviceClass)) return true;
  return NON_TEMPERATURE_TELEMETRY_PATTERNS.some((pattern) => text.includes(pattern));
}
function hasTemperatureTextSignal(text) {
  return TEMPERATURE_TELEMETRY_TEXT_PATTERNS.some((pattern) => text.includes(pattern)) || ABBREVIATED_TEMPERATURE_TEXT_RE.test(text);
}
function isValidTemperatureTelemetryEntity(entity, { allowSubTemperature = true } = {}) {
  if (!isSensorEntity(entity)) return false;
  if (isPortLevelTelemetrySensor(entity)) return false;
  const text = entityText(entity);
  if (hasNonTemperatureTelemetrySignal(entity, text)) return false;
  if (hasTemperatureDeviceClass(entity)) return true;
  const parsed = parseUnifiDeviceUniqueId(entity?.unique_id);
  if (parsed?.feature === "temperature") return true;
  if (allowSubTemperature && parsed?.feature === "sub_temperature") return true;
  const translationKey = lower(entity?.translation_key);
  if (translationKey === "device_temperature") return true;
  if (allowSubTemperature && translationKey === "device_sub_temperature") return true;
  const uid = lower(entity?.unique_id);
  if (uid.startsWith("device_temperature-")) return true;
  if (allowSubTemperature && uid.startsWith("temperature-cpu-")) return true;
  return hasTemperatureTextSignal(text);
}
var HEADER_TELEMETRY_MATCHERS = {
  cpu_utilization: {
    features: /* @__PURE__ */ new Set(["cpu_utilization"]),
    translationKeys: /* @__PURE__ */ new Set(["device_cpu_utilization"]),
    uniqueIdPrefixes: ["cpu_utilization-"]
  },
  cpu_temperature: {
    features: /* @__PURE__ */ new Set(["sub_temperature"]),
    translationKeys: /* @__PURE__ */ new Set(["device_sub_temperature"]),
    uniqueIdPrefixes: ["temperature-cpu-"],
    textPatterns: ["cpu", "processor", "temperature-cpu"]
  },
  memory_utilization: {
    features: /* @__PURE__ */ new Set(["memory_utilization"]),
    translationKeys: /* @__PURE__ */ new Set(["device_memory_utilization"]),
    uniqueIdPrefixes: ["memory_utilization-"]
  },
  temperature: {
    features: /* @__PURE__ */ new Set(["temperature"]),
    translationKeys: /* @__PURE__ */ new Set(["device_temperature"]),
    uniqueIdPrefixes: ["device_temperature-"]
  },
  sub_temperature: {
    features: /* @__PURE__ */ new Set(["sub_temperature"]),
    translationKeys: /* @__PURE__ */ new Set(["device_sub_temperature"])
  }
};
function matchesHeaderTelemetryTarget(entity, target) {
  if (!isSensorEntity(entity)) return false;
  if ((target === "temperature" || target === "sub_temperature") && !isValidTemperatureTelemetryEntity(entity)) {
    return false;
  }
  const matcher = HEADER_TELEMETRY_MATCHERS[target];
  if (!matcher) return false;
  const parsed = parseUnifiDeviceUniqueId(entity?.unique_id);
  if (parsed?.feature && matcher.features?.has(parsed.feature)) {
    if (!matcher.textPatterns?.length) return true;
    const text = entityText(entity);
    return matcher.textPatterns.some((pattern) => text.includes(pattern));
  }
  const uid = lower(entity?.unique_id);
  if (uid && matcher.uniqueIdPrefixes?.some((prefix) => uid.startsWith(prefix))) {
    if (!matcher.textPatterns?.length) return true;
    const text = entityText(entity);
    return matcher.textPatterns.some((pattern) => text.includes(pattern));
  }
  const tk = lower(entity?.translation_key);
  if (matcher.translationKeys?.has(tk)) {
    if (!matcher.textPatterns?.length) return true;
    const text = entityText(entity);
    return matcher.textPatterns.some((pattern) => text.includes(pattern));
  }
  return false;
}
function findHeaderTelemetryEntity(entities, target) {
  for (const entity of entities || []) {
    if (matchesHeaderTelemetryTarget(entity, target)) return entity.entity_id;
  }
  return null;
}
function findFallbackSubTemperatureEntity(entities) {
  for (const entity of entities || []) {
    if (!matchesHeaderTelemetryTarget(entity, "sub_temperature")) continue;
    const text = entityText(entity);
    if (text.includes("cpu") || text.includes("processor")) continue;
    return entity.entity_id;
  }
  return null;
}
function classifyHeaderTelemetryWarningType(entity) {
  if (matchesHeaderTelemetryTarget(entity, "cpu_utilization")) return "header_cpu";
  if (matchesHeaderTelemetryTarget(entity, "memory_utilization")) return "header_memory";
  if (matchesHeaderTelemetryTarget(entity, "cpu_temperature")) return "header_cpu_temperature";
  if (matchesHeaderTelemetryTarget(entity, "temperature")) return "header_temperature";
  if (matchesHeaderTelemetryTarget(entity, "sub_temperature")) return "header_temperature";
  return null;
}
function prioritizeAvailableTelemetryEntities(entities, hass) {
  if (!hass?.states) return entities || [];
  return (entities || []).map((entity, index) => {
    const state = hass.states[entity?.entity_id];
    const hasUsableState = !!state && state.state !== "unknown" && state.state !== "unavailable";
    return { entity, index, hasUsableState };
  }).sort(
    (left, right) => Number(right.hasUsableState) - Number(left.hasUsableState) || left.index - right.index
  ).map(({ entity }) => entity);
}
function preferUsableTelemetryMatch(entityIds, hass) {
  const matches = entityIds.filter(Boolean);
  if (!hass?.states) return matches[0] || null;
  return matches.find((entityId) => {
    const state = hass.states[entityId];
    return state && state.state !== "unknown" && state.state !== "unavailable";
  }) || matches[0] || null;
}
function getDeviceTelemetry(entities, hass = null) {
  const candidates = prioritizeAvailableTelemetryEntities(entities, hass);
  const coreCpuUtilization = findHeaderTelemetryEntity(candidates, "cpu_utilization");
  const coreCpuTemperature = findHeaderTelemetryEntity(candidates, "cpu_temperature");
  const coreMemoryUtilization = findHeaderTelemetryEntity(candidates, "memory_utilization");
  return {
    cpu_utilization_entity: preferUsableTelemetryMatch([
      coreCpuUtilization,
      findDeviceEntityByPatterns(candidates, ["cpu_utilization", "cpu_usage", "processor_utilization"]),
      findSystemStatEntity(candidates, ["cpu"], ["temperature", "temp", "clock", "frequency", "fan"])
    ], hass),
    cpu_temperature_entity: preferUsableTelemetryMatch([
      coreCpuTemperature,
      findDeviceEntityByPatterns(candidates, ["cpu_temperature", "processor_temperature", "temperature_cpu", "temperature-cpu"]),
      findSystemStatEntity(candidates, ["cpu_temp", "cpu_temperature", "processor_temperature", "temperature_cpu", "cpu"], ["utilization", "usage", "clock", "frequency"])
    ], hass),
    memory_utilization_entity: preferUsableTelemetryMatch([
      coreMemoryUtilization,
      findDeviceEntityByPatterns(candidates, ["memory_utilization", "memory_usage", "ram_utilization"]),
      findSystemStatEntity(candidates, ["memory", "ram"], ["temperature", "temp", "slot"])
    ], hass),
    temperature_entity: preferUsableTelemetryMatch([
      findHeaderTelemetryEntity(candidates, "temperature"),
      findFallbackSubTemperatureEntity(candidates),
      findDeviceEntityByPatterns(
        candidates,
        ["device_temperature", "system_temperature", "board_temperature", "chassis_temperature"],
        (entity) => isValidTemperatureTelemetryEntity(entity, { allowSubTemperature: false })
      ),
      findSystemStatEntity(
        candidates,
        ["temperature", "temp"],
        ["cpu", "processor", "memory", "ram", "wan", "sfp", "uplink", "link_speed", "link", "rx", "tx", "throughput", "poe", "fan"],
        (entity) => isValidTemperatureTelemetryEntity(entity, { allowSubTemperature: false })
      )
    ], hass),
    ...Object.fromEntries([
      "ups_battery_level",
      "ups_battery_runtime",
      "ups_output_power",
      "ups_output_current",
      "ups_output_voltage",
      "ups_input_voltage",
      "ups_bypass_voltage",
      "ups_output_power_factor"
    ].map((key) => [
      `${key}_entity`,
      preferUsableTelemetryMatch([
        findDeviceUniqueIdTelemetryEntity(candidates, [key]),
        findCoreDeviceTelemetryEntity(candidates, (entity) => lower(entity?.translation_key) === key),
        findDeviceEntityByCanonicalSuffix(candidates, key)
      ], hass)
    ])),
    ...Object.fromEntries([
      ["ups_power_budget", "ac_power_budget", "smartpower_ac_power_budget"],
      ["ups_power_consumption", "ac_power_consumption", "smartpower_ac_power_consumption"]
    ].map(([key, feature, translationKey]) => [
      `${key}_entity`,
      preferUsableTelemetryMatch([
        findDeviceUniqueIdTelemetryEntity(candidates, [feature]),
        findCoreDeviceTelemetryEntity(candidates, (entity) => lower(entity?.translation_key) === translationKey)
      ], hass)
    ]))
  };
}
function getUnavailableHeaderTelemetryKeys(deviceContext) {
  if (!deviceContext) return [];
  if (deviceContext.type === "power_distribution") return [];
  if (deviceContext.type === "ups") {
    const expected = [
      "ups_battery_level",
      "ups_battery_runtime",
      "ups_output_power",
      "ups_output_current",
      "ups_output_voltage",
      "ups_output_power_factor"
    ];
    const model = deviceContext.layout?.modelKey ?? resolveModelKey(deviceContext.device ?? deviceContext.identity ?? deviceContext);
    if (MODEL_REGISTRY[model]?.upsFrontDisplay) expected.push("ups_input_voltage");
    if (model === "USWDA25") expected.push("ups_bypass_voltage");
    return expected.filter((key) => !deviceContext[`${key}_entity`]);
  }
  const unavailable = [];
  if (!deviceContext.cpu_utilization_entity) unavailable.push("cpu_utilization");
  if (!deviceContext.memory_utilization_entity) unavailable.push("memory_utilization");
  if (!deviceContext.cpu_temperature_entity && !deviceContext.temperature_entity) {
    unavailable.push("temperature");
  }
  return unavailable;
}
function getDeviceOnlineEntity(entities) {
  for (const entity of entities || []) {
    const id = lower(entity.entity_id);
    if (!id.startsWith("binary_sensor.")) continue;
    if (id.endsWith("_is_online") || id.endsWith("_status") || id.includes("_connected") || id.includes("is_online")) {
      return entity.entity_id;
    }
  }
  for (const entity of entities || []) {
    const id = lower(entity.entity_id);
    if (!id.startsWith("sensor.")) continue;
    if (id.endsWith("_state") || id.endsWith("_status") || id.includes("_connected") || id.includes("is_online")) {
      return entity.entity_id;
    }
  }
  return null;
}
var DEVICE_STAT_MATCHERS = {
  uptime: {
    features: /* @__PURE__ */ new Set(["uptime"]),
    translationKeys: /* @__PURE__ */ new Set(["uptime", "device_uptime"]),
    textPatterns: ["uptime", "device_uptime"],
    fallbackId: (id) => id.endsWith("_uptime") || id.includes(" uptime") || id.includes("_uptime_") || id.includes("uptime")
  },
  clients: {
    features: /* @__PURE__ */ new Set(["clients"]),
    translationKeys: /* @__PURE__ */ new Set(["clients", "device_clients", "connected_clients", "client_count", "num_clients", "active_clients", "station_count"]),
    textPatterns: ["clients", "device_clients", "connected_clients", "client_count", "num_clients", "active_clients", "station_count"],
    fallbackId: (id) => id.endsWith("_clients") || id.includes("_clients_") || id.includes(" clients")
  },
  status: {
    features: /* @__PURE__ */ new Set(["status"]),
    translationKeys: /* @__PURE__ */ new Set(["state", "status", "device_state", "device_status"]),
    textPatterns: ["state", "status", "device_state", "device_status"],
    fallbackId: (id) => id.endsWith("_state") || id.includes("_state_") || id.endsWith("_status") || id.includes("_status_")
  }
};
function canonicalStatText(value) {
  return lower(value).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
}
function hasPortLevelStatSignal(entity) {
  if (parseUnifiPortUniqueId(entity?.unique_id)) return true;
  if (hasIndexedPortId(entity?.entity_id)) return true;
  const displayText = [entity?.original_name, entity?.name].filter(Boolean).join(" ");
  return /\b(?:port|lan|eth|ethernet|sfp(?:28)?)\s*\d+\b/i.test(displayText);
}
function getDeviceStatDisplayText(entity) {
  return canonicalStatText([entity?.original_name, entity?.name].filter(Boolean).join(" "));
}
function getDeviceStatFallbackText(entity) {
  return canonicalStatText([entity?.entity_id, entity?.original_name, entity?.name].filter(Boolean).join(" "));
}
function statTextIncludes(text, patterns) {
  return patterns.some((pattern) => {
    const canonicalPattern = canonicalStatText(pattern);
    return text === canonicalPattern || text.includes(canonicalPattern);
  });
}
function isUnambiguousDeviceStatTranslationKey(entity, stat, matcher) {
  const tk = lower(entity?.translation_key);
  if (!matcher.translationKeys.has(tk)) return false;
  if (tk.startsWith("device_")) return true;
  return stat !== "status";
}
function findDeviceStatEntity(entities, stat) {
  const matcher = DEVICE_STAT_MATCHERS[stat];
  if (!matcher) return null;
  const sensors = (entities || []).filter((entity) => lower(entity?.entity_id).startsWith("sensor."));
  for (const entity of sensors) {
    const parsed = parseUnifiDeviceUniqueId(entity?.unique_id);
    if (parsed?.feature && matcher.features?.has(parsed.feature)) return entity.entity_id;
  }
  for (const entity of sensors) {
    if (isUnambiguousDeviceStatTranslationKey(entity, stat, matcher)) return entity.entity_id;
  }
  const deviceSensors = sensors.filter((entity) => !hasPortLevelStatSignal(entity));
  for (const entity of deviceSensors) {
    if (matcher.translationKeys.has(lower(entity?.translation_key))) return entity.entity_id;
  }
  for (const entity of deviceSensors) {
    const tk = canonicalStatText(entity?.translation_key);
    if (tk && statTextIncludes(tk, matcher.textPatterns)) return entity.entity_id;
  }
  for (const entity of deviceSensors) {
    if (statTextIncludes(getDeviceStatDisplayText(entity), matcher.textPatterns)) return entity.entity_id;
  }
  for (const entity of deviceSensors) {
    if (matcher.fallbackId(lower(entity?.entity_id)) || statTextIncludes(getDeviceStatFallbackText(entity), matcher.textPatterns)) {
      return entity.entity_id;
    }
  }
  return null;
}
function getDeviceStatEntities(entities) {
  let ledSwitchEntity = null;
  let ledColorEntity = null;
  for (const entity of entities || []) {
    const id = lower(entity.entity_id);
    const tk = lower(entity.translation_key || "");
    if (!ledSwitchEntity && id.startsWith("light.") && (id.includes("led") || id.includes("indicator") || tk.includes("led") || tk.includes("indicator"))) {
      ledSwitchEntity = entity.entity_id;
    }
    if (!id.startsWith("sensor.")) continue;
    if (!ledColorEntity && (id.includes("led_color") || id.includes("led_colour") || id.includes("indicator_color") || id.includes("indicator_colour"))) {
      ledColorEntity = entity.entity_id;
    }
  }
  const statusEntity = findDeviceStatEntity(entities, "status");
  return {
    uptime_entity: findDeviceStatEntity(entities, "uptime"),
    clients_entity: findDeviceStatEntity(entities, "clients"),
    status_entity: statusEntity,
    ap_status_entity: statusEntity,
    led_switch_entity: ledSwitchEntity,
    led_color_entity: ledColorEntity
  };
}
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
    if (attrs[key] !== void 0 && attrs[key] !== null && String(attrs[key]).trim() !== "") {
      return attrs[key];
    }
  }
  return null;
}
var NETWORK_METRICS = {
  access_point: ["device_uplink_rx_rate", "device_uplink_tx_rate", "device_uplink_mlo_links"],
  gateway: ["speedtest_download", "speedtest_upload", "speedtest_ping"]
};
function discoverNetworkMetrics(type, entities) {
  const metrics = {};
  for (const key of NETWORK_METRICS[type] || []) {
    const sensor = entities.find(
      (entity) => entity.entity_id.startsWith("sensor.") && entity.platform === "unifi" && (entity.translation_key === key || entity.unique_id?.startsWith(`${key}-`))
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
    uplink_type_entity: null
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
    const hasUplinkSignal = translationKey.includes("uplink") || displayText.includes("uplink") || displayText.includes("mesh peer");
    if (!hasUplinkSignal) continue;
    if (!result.mesh_peer_mac_entity && (translationKey.includes("mesh_peer_mac") || displayText.includes("mesh peer") && displayText.includes("mac") || fallbackText.includes("meshv3") && fallbackText.includes("peer") && fallbackText.includes("mac"))) {
      result.mesh_peer_mac_entity = entity.entity_id;
      continue;
    }
    if (!result.uplink_mac_entity && (translationKey.includes("uplink") && translationKey.includes("mac") || displayText.includes("uplink") && displayText.includes("mac") || fallbackText.includes("_uplink_mac"))) {
      result.uplink_mac_entity = entity.entity_id;
      continue;
    }
    if (!result.remote_port_entity && (translationKey.includes("uplink") && translationKey.includes("port") || displayText.includes("uplink") && displayText.includes("port") || fallbackText.includes("_uplink_remote_port"))) {
      result.remote_port_entity = entity.entity_id;
      continue;
    }
    if (!result.uplink_type_entity && (translationKey.includes("uplink") && (translationKey.includes("type") || translationKey.includes("source")) || displayText.includes("uplink") && (displayText.includes("type") || displayText.includes("source")))) {
      result.uplink_type_entity = entity.entity_id;
    }
  }
  return result;
}
function resolveAccessPointUplink(hass, entities, allDevices) {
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
    "uplink_port_id"
  ]);
  const uplinkTypeRaw = lower(
    safeEntityState(hass, discovered.uplink_type_entity) || pickAttribute(uplinkAttrs, [
      "uplink_type",
      "type",
      "uplink_source",
      "connection_type",
      "media"
    ])
  );
  const uplinkMac = extractFirstMac(uplinkMacRaw);
  const meshPeerMac = extractFirstMac(meshPeerMacRaw);
  const viaMac = meshPeerMac || uplinkMac;
  const remotePortNormalized = normalize(remotePortRaw);
  const remotePortMatch = remotePortNormalized.match(/\d+/);
  const remotePort = remotePortMatch ? remotePortMatch[0] : remotePortNormalized;
  const viaDevice = findDeviceByMac(allDevices, viaMac);
  const viaDeviceName = viaDevice ? normalize(viaDevice.name_by_user) || normalize(viaDevice.name) || normalize(viaDevice.model) : null;
  const meshByType = uplinkTypeRaw.includes("mesh") || uplinkTypeRaw.includes("wireless") || uplinkTypeRaw.includes("wifi") || uplinkTypeRaw.includes("wlan") || uplinkAttrs.is_uplink_wireless === true;
  const wiredByType = uplinkTypeRaw.includes("wired") || uplinkTypeRaw.includes("ethernet") || uplinkTypeRaw.includes("lan") || uplinkAttrs.is_uplink_wireless === false;
  const resolvedDeviceType = viaDevice ? getDeviceType(viaDevice, []) : null;
  const meshSignals = meshPeerMac || meshByType || uplinkTypeRaw.includes("wireless_uplink");
  const wiredSignals = remotePort || wiredByType || resolvedDeviceType === "switch" || resolvedDeviceType === "gateway";
  const kind = wiredSignals ? "wired" : meshSignals ? "mesh" : "unknown";
  if (!viaMac && !remotePort && !uplinkTypeRaw) return null;
  return {
    kind,
    via_device_id: viaDevice?.id || null,
    via_device_name: viaDeviceName || null,
    via_mac: viaMac || null,
    remote_port: remotePort || null
  };
}
function getDeviceRebootEntity(entities) {
  for (const entity of entities || []) {
    const id = lower(entity.entity_id);
    const tk = lower(entity.translation_key || "");
    if (!id.startsWith("button.")) continue;
    const deviceInfo = parseUnifiDeviceUniqueId(entity.unique_id);
    if (deviceInfo?.feature === "restart") return entity.entity_id;
    if (id.includes("reboot") || id.includes("restart") || tk.includes("reboot") || tk.includes("restart")) {
      return entity.entity_id;
    }
  }
  return null;
}
async function loadUnifiDevices(hass, cardConfig = null) {
  if (cardConfig?.fake_device === true) return { devices: getFakeDevices(), retryAt: 0 };
  const { data, retryAt } = await getRegistrySnapshot(hass);
  const { devices, allEntitiesByDevice, childrenByParent, configEntries } = data;
  const unifiEntryIds = extractUnifiEntryIds(configEntries);
  const results = [];
  for (const device of devices || []) {
    const entities = getDeviceEntities(device.id, allEntitiesByDevice, childrenByParent);
    if (!isUnifiDevice(device, unifiEntryIds, entities)) continue;
    const identity = buildNormalizedDeviceIdentity(device);
    const capabilities = buildDeviceCapabilities(entities, identity);
    const type = classifyDeviceType(identity, capabilities, entities, device);
    if (!["switch", "gateway", "access_point", "ups", "power_distribution"].includes(type)) continue;
    results.push({
      id: device.id,
      name: normalize(device.name_by_user) || normalize(device.name) || normalize(device.model),
      label: buildDeviceLabel(device, type),
      model: normalize(device.model),
      type
    });
  }
  results.sort(
    (a, b) => a.name.localeCompare(b.name, void 0, { sensitivity: "base" })
  );
  return { devices: results, retryAt };
}
var PORT_WARNING_TYPES = {
  port_control: "port_switch",
  poe_control: "poe_switch",
  poe_power: "poe_power",
  link_speed: "link_speed",
  port_rx: "rx_tx",
  port_tx: "rx_tx",
  power_cycle: "power_cycle"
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
  if (eid.startsWith("sensor.") && (id.includes("_poe_power") || id.includes("_poe") && id.includes("power") || id.includes("power_draw") || id.includes("power_consumption") || id.includes("consumption") || tk === "poe_power" || tk === "port_poe_power" || tk === "poe_power_consumption" || dc === "power" || odc === "power")) {
    return "poe_power";
  }
  if (eid.startsWith("sensor.") && (id.endsWith("_rx") || id.endsWith("_tx") || id.includes("_rx_") || id.includes("_tx_") || id.includes("throughput") || id.includes("bandwidth") || id.includes("download") || id.includes("upload") || tk === "port_bandwidth_rx" || tk === "port_bandwidth_tx" || tk === "rx" || tk === "tx")) {
    return "rx_tx";
  }
  if (eid.startsWith("sensor.") && (id.includes("link_speed") || id.includes("ethernet_speed") || id.includes("negotiated_speed") || id.endsWith("_speed") || tk === "port_link_speed" || tk === "link_speed")) {
    return "link_speed";
  }
  if (eid.startsWith("binary_sensor.") && (id.includes("_port_") || id.includes("_link") || tk === "port_link")) {
    return "link";
  }
  return null;
}
async function getRelevantEntityWarningsForDevice(hass, deviceId) {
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
    header_temperature: []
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
    header_temperature: []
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
  if (eid.startsWith("button.") && (id.includes("power_cycle") || tk === "power_cycle" || id.includes("_restart") || id.includes("_reboot"))) {
    return "power_cycle_entity";
  }
  if (eid.startsWith("sensor.")) {
    if (tk === "port_bandwidth_rx" || tk === "rx") return "rx_entity";
    if (tk === "port_bandwidth_tx" || tk === "tx") return "tx_entity";
    if (tk === "port_link_speed" || tk === "link_speed") return "speed_entity";
    if (tk === "poe_power" || tk === "port_poe_power" || tk === "poe_power_consumption") {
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
    if (isSpecial && (id.includes("_wan") || id.includes("_sfp") || id.includes("_uplink") || id.includes("_connected") || id.includes("_link") || tk === "port_link")) {
      return "link_entity";
    }
  }
  if (eid.startsWith("sensor.")) {
    if (hasPortLikeId) {
      if (id.endsWith("_rx") || id.includes("_rx_") || id.includes("download") || tk === "port_bandwidth_rx" || tk === "rx") {
        return "rx_entity";
      }
      if (id.endsWith("_tx") || id.includes("_tx_") || id.includes("upload") || tk === "port_bandwidth_tx" || tk === "tx") {
        return "tx_entity";
      }
      if (id.includes("link_speed") || id.includes("ethernet_speed") || id.includes("negotiated_speed") || id.endsWith("_speed") || tk === "port_link_speed" || tk === "link_speed") {
        return "speed_entity";
      }
      if (id.includes("_poe_power") || id.includes("_poe") && id.includes("power") || id.includes("power_draw") || id.includes("power_consumption") || id.includes("consumption") || tk === "poe_power" || tk === "port_poe_power" || tk === "poe_power_consumption" || dc === "power" || odc === "power") {
        return "poe_power_entity";
      }
    }
    if (isSpecial && (id.includes("_wan") || id.includes("_sfp") || id.includes("_uplink"))) {
      if (id.includes("download") || id.includes("_rx") || tk === "port_bandwidth_rx" || tk === "rx") {
        return "rx_entity";
      }
      if (id.includes("upload") || id.includes("_tx") || tk === "port_bandwidth_tx" || tk === "tx") {
        return "tx_entity";
      }
      if (id.includes("link_speed") || id.includes("ethernet_speed") || id.includes("negotiated_speed") || id.endsWith("_speed") || tk === "port_link_speed" || tk === "link_speed") {
        return "speed_entity";
      }
      if (id.includes("_poe_power") || id.includes("_poe") && id.includes("power") || id.includes("power_draw") || id.includes("power_consumption") || id.includes("consumption") || tk === "poe_power" || tk === "port_poe_power" || tk === "poe_power_consumption" || dc === "power" || odc === "power") {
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
      raw_entities: []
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
  const looksSfpPlus = text.includes("sfp+") || text.includes("sfp plus") || text.includes("sfpplus") || tk.includes("sfp_plus") || id.includes("sfpplus");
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
      port_label: null
    });
  }
  return map.get(key);
}
function extractPortLabel(entity) {
  const childName = normalize(entity.child_device_name);
  if (childName) return /^port \d+$/i.test(childName) ? null : childName;
  const isLabelSource = entity.entity_id?.startsWith("button.") && lower(entity.entity_id).includes("power_cycle") || entity.entity_id?.startsWith("sensor.") && lower(entity.entity_id).includes("_link_speed") || entity.entity_id?.startsWith("sensor.") && lower(entity.entity_id).includes("_poe_power");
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
    / napájení poe$/i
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
function discoverPorts(entities, interfacePorts) {
  const ports = /* @__PURE__ */ new Map();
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
function discoverSpecialPorts(entities, interfacePorts) {
  const specials = /* @__PURE__ */ new Map();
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
function portHasPoe(portNumber, layout) {
  const r = layout?.poePortRange;
  if (!r) return false;
  return portNumber >= r[0] && portNumber <= r[1];
}
function allowsPoeOutput(layout, portNumber) {
  return !hasKnownPoeRange(layout) || portHasPoe(portNumber, layout);
}
function stripPoeEntities(port) {
  return {
    ...port,
    poe_switch_entity: null,
    poe_power_entity: null,
    power_cycle_entity: null
  };
}
function hasKnownPoeRange(layout) {
  return Array.isArray(layout?.poePortRange) && layout.poePortRange.length === 2 && Number.isInteger(layout.poePortRange[0]) && Number.isInteger(layout.poePortRange[1]);
}
function mergePortsWithLayout(layout, discoveredPorts) {
  const byPort = new Map(discoveredPorts.map((p) => [p.port, p]));
  const layoutPorts = (layout?.rows || []).flat();
  const specialPortNumbers = new Set(
    (layout?.specialSlots || []).map((s) => s.port).filter((p) => p != null)
  );
  const specialApiPortNumbers = new Set(
    (layout?.specialSlots || []).map((s) => s.apiPort ?? s.port)
  );
  const merged = [];
  for (const portNumber of layoutPorts) {
    if (specialPortNumbers.has(portNumber)) continue;
    const discovered = byPort.get(portNumber);
    const port = discovered || {
      key: `port-${portNumber}`,
      port: portNumber,
      label: String(portNumber),
      kind: "numbered",
      link_entity: null,
      speed_entity: null,
      poe_switch_entity: null,
      poe_power_entity: null,
      port_switch_entity: null,
      power_cycle_entity: null,
      rx_entity: null,
      tx_entity: null,
      raw_entities: [],
      port_label: null
    };
    merged.push(allowsPoeOutput(layout, portNumber) ? port : stripPoeEntities(port));
  }
  for (const port of discoveredPorts) {
    if (!layout?.preserveDeclaredRows && !layoutPorts.includes(port.port) && !specialPortNumbers.has(port.port) && !specialApiPortNumbers.has(port.port)) {
      merged.push(port);
    }
  }
  return merged.sort((a, b) => (a.port ?? 999) - (b.port ?? 999));
}
function mergeSpecialsWithLayout(layout, discoveredSpecials, discoveredPorts = []) {
  const byKey = new Map(discoveredSpecials.map((s) => [s.key, s]));
  const byPort = new Map(discoveredPorts.map((p) => [p.port, p]));
  const layoutSpecials = layout?.specialSlots || [];
  const applyPoeCapabilities = (slot, port) => allowsPoeOutput(layout, slot.port ?? port.port) ? port : stripPoeEntities(port);
  const merged = layoutSpecials.map((slot) => {
    const discoveryPort = slot.apiPort ?? slot.port;
    if (discoveryPort != null) {
      const portData = byPort.get(discoveryPort);
      if (portData) {
        return applyPoeCapabilities(slot, {
          ...portData,
          key: slot.key,
          physical_key: slot.key,
          label: slot.label,
          media: slot.media ?? portData.media,
          row: slot.row,
          kind: "special",
          port: slot.port ?? portData.port
        });
      }
    }
    const keyData = byKey.get(slot.key);
    if (keyData) {
      return applyPoeCapabilities(slot, {
        ...keyData,
        key: slot.key,
        physical_key: slot.key,
        label: slot.label,
        media: slot.media ?? keyData.media,
        row: slot.row,
        kind: "special",
        port: slot.port ?? keyData.port ?? null
      });
    }
    return {
      key: slot.key,
      physical_key: slot.key,
      port: slot.port ?? null,
      label: slot.label,
      media: slot.media,
      row: slot.row,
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
      port_label: null
    };
  });
  return merged;
}
function cloneSlot(slot) {
  return {
    ...slot,
    raw_entities: Array.isArray(slot?.raw_entities) ? [...slot.raw_entities] : []
  };
}
function emptyNumberedPort(portNumber) {
  return {
    key: `port-${portNumber}`,
    port: portNumber,
    label: String(portNumber),
    kind: "numbered",
    link_entity: null,
    speed_entity: null,
    poe_switch_entity: null,
    poe_power_entity: null,
    port_switch_entity: null,
    power_cycle_entity: null,
    rx_entity: null,
    tx_entity: null,
    raw_entities: [],
    port_label: null
  };
}
function emptySpecialPort(key, label, port = null) {
  return {
    key,
    physical_key: key,
    port,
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
    port_label: null
  };
}
function resolveGatewaySelection(selection, roleKey, layout, specialsByKey) {
  const normalized = String(selection || "auto");
  if (normalized === "none") return null;
  if (!selection || normalized === "auto") {
    const def = (layout?.specialSlots || []).find((s) => s.key === roleKey);
    if (!def) return null;
    if (def.port != null) {
      return {
        type: "port",
        port: def.port,
        key: def.key,
        label: def.label
      };
    }
    return {
      type: "special",
      key: def.key,
      label: def.label
    };
  }
  if (normalized.startsWith("port_")) {
    const port = parseInt(normalized.replace(/^port_/, ""), 10);
    if (!Number.isInteger(port)) return null;
    return {
      type: "port",
      port,
      key: roleKey,
      label: roleKey === "wan2" ? "WAN 2" : "WAN"
    };
  }
  const specialLayout = (layout?.specialSlots || []).find((s) => s.key === normalized);
  if (specialLayout?.port != null) {
    return {
      type: "port",
      port: specialLayout.port,
      key: specialLayout.key,
      label: specialLayout.label
    };
  }
  const specialData = specialsByKey.get(normalized);
  if (specialData) {
    if (specialData.port != null) {
      return {
        type: "port",
        port: specialData.port,
        key: normalized,
        label: specialData.label
      };
    }
    return {
      type: "special",
      key: normalized,
      label: specialData.label
    };
  }
  return null;
}
function makeSpecialFromPhysical(roleKey, physical) {
  return {
    ...cloneSlot(physical),
    key: roleKey,
    physical_key: physical?.physical_key || physical?.key || roleKey,
    label: roleKey === "wan2" ? "WAN 2" : "WAN",
    kind: "special"
  };
}
function makeNumberedFromPhysical(portNumber, physical, layout) {
  const hasPoe = portHasPoe(portNumber, layout);
  const base = physical ? cloneSlot(physical) : emptyNumberedPort(portNumber);
  const numbered = {
    ...base,
    key: `port-${portNumber}`,
    port: portNumber,
    label: String(portNumber),
    kind: "numbered"
  };
  return hasPoe ? numbered : stripPoeEntities(numbered);
}
function applyGatewayPortOverrides(config, specials, numbered, layout) {
  const wanPort = config?.wan_port;
  const wan2Port = config?.wan2_port;
  const normalizedWan = String(wanPort || "auto");
  const normalizedWan2 = String(wan2Port || "auto");
  if ((!wanPort || normalizedWan === "auto") && (!wan2Port || normalizedWan2 === "auto")) {
    return { specials, numbered };
  }
  const originalSpecials = (specials || []).map(cloneSlot);
  const originalNumbered = (numbered || []).map(cloneSlot);
  const specialsByKey = new Map(originalSpecials.map((s) => [s.key, s]));
  const physicalByPort = /* @__PURE__ */ new Map();
  for (const slot of [...originalSpecials, ...originalNumbered]) {
    if (Number.isInteger(slot?.port) && !physicalByPort.has(slot.port)) {
      physicalByPort.set(slot.port, cloneSlot(slot));
    }
  }
  const wanSel = resolveGatewaySelection(wanPort, "wan", layout, specialsByKey);
  const wan2Sel = resolveGatewaySelection(wan2Port, "wan2", layout, specialsByKey);
  const roleAssignments = /* @__PURE__ */ new Map();
  if (wanSel) roleAssignments.set("wan", wanSel);
  if (wan2Sel) {
    const samePort = wanSel?.type === "port" && wan2Sel?.type === "port" && wanSel.port === wan2Sel.port;
    const sameSpecial = wanSel?.type === "special" && wan2Sel?.type === "special" && wanSel.key === wan2Sel.key;
    if (!samePort && !sameSpecial) {
      roleAssignments.set("wan2", wan2Sel);
    }
  }
  const assignedPorts = new Set(
    Array.from(roleAssignments.values()).filter((s) => s?.type === "port").map((s) => s.port)
  );
  const assignedSpecialKeys = new Set(
    Array.from(roleAssignments.values()).filter((s) => s?.type === "special").map((s) => s.key)
  );
  const newSpecials = [];
  for (const roleKey of ["wan", "wan2"]) {
    const sel = roleAssignments.get(roleKey);
    if (!sel) continue;
    if (sel.type === "port") {
      const physicalByPortSlot = physicalByPort.get(sel.port);
      const physicalByKeySlot = sel.key ? specialsByKey.get(sel.key) : null;
      const physical = physicalByPortSlot || physicalByKeySlot || emptyNumberedPort(sel.port);
      newSpecials.push(makeSpecialFromPhysical(roleKey, physical));
    } else {
      const specialData = specialsByKey.get(sel.key) || emptySpecialPort(roleKey, roleKey === "wan2" ? "WAN 2" : "WAN");
      newSpecials.push({
        ...cloneSlot(specialData),
        key: roleKey,
        physical_key: specialData?.physical_key || specialData?.key || roleKey,
        label: roleKey === "wan2" ? "WAN 2" : "WAN",
        kind: "special"
      });
    }
  }
  for (const slot of originalSpecials) {
    if (slot.key === "wan" || slot.key === "wan2") continue;
    if (Number.isInteger(slot.port) && assignedPorts.has(slot.port)) continue;
    if (!Number.isInteger(slot.port) && assignedSpecialKeys.has(slot.key)) continue;
    newSpecials.push(cloneSlot(slot));
  }
  const newNumbered = [];
  for (const slot of originalNumbered) {
    if (assignedPorts.has(slot.port)) continue;
    newNumbered.push(makeNumberedFromPhysical(slot.port, slot, layout));
  }
  for (const slot of originalSpecials) {
    if (!Number.isInteger(slot.port)) continue;
    if (assignedPorts.has(slot.port)) continue;
    if (slot.key === "wan" || slot.key === "wan2") {
      newNumbered.push(makeNumberedFromPhysical(slot.port, slot, layout));
    }
  }
  const seen = /* @__PURE__ */ new Set();
  const deduped = [];
  for (const port of newNumbered.sort((a, b) => (a.port ?? 999) - (b.port ?? 999))) {
    if (!Number.isInteger(port.port)) continue;
    if (seen.has(port.port)) continue;
    seen.add(port.port);
    deduped.push(port);
  }
  return { specials: newSpecials, numbered: deduped };
}
var PORT_TRANSLATION_KEYS = /* @__PURE__ */ new Set([
  "port_bandwidth_rx",
  "port_bandwidth_tx",
  "port_link_speed",
  "poe",
  "poe_power",
  "poe_port_control"
]);
function filterPortsByLayout(discoveredPorts, layout) {
  const layoutRows = (layout?.rows || []).flat();
  const specialPorts = (layout?.specialSlots || []).map((slot) => slot?.apiPort ?? slot?.port).filter((port) => Number.isInteger(port));
  const allowed = /* @__PURE__ */ new Set([...layoutRows, ...specialPorts]);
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
    let layout2 = getDeviceLayout({ model: modelKey });
    const configuredPortsPerRow2 = Number.parseInt(cardConfig?.ports_per_row, 10);
    if (Number.isFinite(configuredPortsPerRow2) && configuredPortsPerRow2 > 0) {
      layout2 = applyPortsPerRowOverride(layout2, configuredPortsPerRow2);
    }
    const device2 = {
      id: deviceId,
      name: model.displayModel,
      model_id: modelKey,
      model: model.displayModel,
      manufacturer: "Ubiquiti"
    };
    return {
      device: device2,
      identity: buildNormalizedDeviceIdentity(device2),
      capabilities: {},
      entities: [],
      type: model.kind,
      layout: layout2,
      specialPorts: mergeSpecialsWithLayout(layout2, [], []),
      numberedPorts: mergePortsWithLayout(layout2, []),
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
        const metered = !powerDevice || model.previewMetering !== false && !usb;
        const powerIndex = powerDevice ? index - (model.previewUsbOutlets?.length || 0) : index;
        return {
          index: index + 1,
          entity_id: null,
          label: usb ? model.previewUsbGroup ? "USB Outlets" : `USB Outlet ${index + 1}` : `Outlet ${index + 1}`,
          preview_state: powerDevice && model.previewMetering !== false ? (usb ? index % 2 === 0 : powerIndex < 4) ? "on" : "off" : index < 4 ? "on" : "off",
          preview_power: metered ? [120, 85, 45, 30][powerIndex] || 0 : null
        };
      }),
      preview_ups: model.kind === "ups" ? {
        battery_level: 76,
        battery_runtime: 1080,
        power_budget: 1e3,
        power_consumption: 280
      } : null,
      preview_power: model.kind === "power_distribution" && model.previewMetering !== false ? { power_budget: 1875 } : null,
      fake_device: true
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
    (e) => !e.unique_id && e.translation_key && PORT_TRANSLATION_KEYS.has(e.translation_key) && (!hasIndexedPortId(e.entity_id) || /(?:^|[_-])q?sfp[_+]?\d+(?:[_-]|$)/i.test(lower(e.entity_id))) && !/\bport\s+\d+\b/i.test(e.original_name || "")
  );
  if (needsUID.length > 0) {
    const details = await Promise.all(
      needsUID.map(
        (e) => safeCallWS(
          hass,
          { type: "config/entity_registry/get", entity_id: e.entity_id },
          null
        )
      )
    );
    const uidMap = new Map(
      details.filter(Boolean).filter((d) => d.unique_id).map((d) => [d.entity_id, d.unique_id])
    );
    if (uidMap.size > 0) {
      entities = entities.map(
        (e) => uidMap.has(e.entity_id) ? { ...e, unique_id: uidMap.get(e.entity_id) } : e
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
    layout = applyPortsPerRowOverride(layout, 8);
  }
  const useDeclaredRows = layout?.preserveDeclaredRows || layout?.specialSlots?.some((slot) => slot.apiPort != null);
  if ((layout?.supportsIntegratedPorts || layout?.supportsApPortPanel) && (!useDeclaredRows || hasConfiguredPortsPerRow)) {
    const portNumbers = useDeclaredRows ? layout.rows.flat() : discoveredPortsRaw.map((port) => port.port);
    const minimumPorts = layout?.supportsApPortPanel ? 2 : 1;
    if (portNumbers.length >= minimumPorts) {
      const portsPerRow = hasConfiguredPortsPerRow ? configuredPortsPerRow : portNumbers.length;
      const rows = [];
      for (let i = 0; i < portNumbers.length; i += portsPerRow) {
        rows.push(portNumbers.slice(i, i + portsPerRow));
      }
      layout = {
        ...layout,
        rows,
        portCount: useDeclaredRows ? layout.portCount : Math.max(...portNumbers)
      };
    }
  }
  const numberedPorts = filterPortsByLayout(discoveredPortsRaw, layout);
  const specialPorts = discoverSpecialPorts(entities, interfacePorts);
  const directEntities = entitiesByDevice.get(deviceId) || [];
  const telemetryEntities = (allEntitiesByDevice.get(deviceId) || []).filter((entity) => !entity.disabled_by);
  const telemetry = getDeviceTelemetry(telemetryEntities, hass);
  const deviceStats = getDeviceStatEntities(directEntities);
  const apUplink = type === "access_point" ? resolveAccessPointUplink(hass, directEntities, devices) : null;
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
    numberedPorts
  };
}
async function loadDeviceContext(hass, deviceId, cardConfig = null) {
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
    if (context && !retryAt) {
      cacheStore.set(cacheKey, {
        expiresAt: snapshot?.expiresAt ?? Date.now() + DEVICE_CONTEXT_CACHE_TTL,
        result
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
function stateObj(hass, entityId) {
  if (!entityId || !hass?.states) return null;
  return hass.states[entityId] ?? null;
}
function stateValue(hass, entityId) {
  return stateObj(hass, entityId)?.state ?? null;
}
function parseLinkSpeedMbit(hass, entityId) {
  const obj = stateObj(hass, entityId);
  const raw = obj?.state;
  if (raw == null || raw === "unavailable" || raw === "unknown") return null;
  const n = parseFloat(String(raw).replace(",", "."));
  if (!Number.isFinite(n)) return null;
  const unit = String(obj?.attributes?.unit_of_measurement || "").toLowerCase();
  if (unit.includes("gb")) return n * 1e3;
  if (unit.includes("kb")) return n / 1e3;
  return n;
}
function isOn(hass, entityId) {
  const s = stateValue(hass, entityId);
  return s === "on" || s === "true" || s === "connected" || s === "up" || s === "active";
}
function formatState(hass, entityId) {
  const obj = stateObj(hass, entityId);
  if (!obj) return "\u2014";
  const val = obj.state;
  const unit = obj.attributes?.unit_of_measurement;
  if (!val || val === "unavailable" || val === "unknown") return "\u2014";
  const num = parseFloat(String(val).replace(",", "."));
  if (!Number.isNaN(num)) return unit ? `${num.toFixed(2)} ${unit}` : String(num.toFixed(2));
  return val;
}
function humanizeDurationSeconds(totalSeconds) {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds % 86400 / 3600);
  const minutes = Math.floor(seconds % 3600 / 60);
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours || days) parts.push(`${hours}h`);
  parts.push(`${minutes}m`);
  return parts.join(" ");
}
function looksLikeTimestamp(value) {
  return /^\d{4}-\d{2}-\d{2}(?:[T\s]|$)/.test(String(value || "").trim());
}
function isUptimeTimestampState(obj) {
  if (!obj) return false;
  const deviceClass = String(obj.attributes?.device_class || "").toLowerCase().trim();
  const originalDeviceClass = String(obj.attributes?.original_device_class || "").toLowerCase().trim();
  const isUptimeTimestamp = deviceClass === "uptime" || deviceClass === "timestamp" || originalDeviceClass === "uptime" || originalDeviceClass === "timestamp";
  if (!isUptimeTimestamp) return false;
  const rawState = String(obj.state ?? "").trim();
  return looksLikeTimestamp(rawState) && Number.isFinite(Date.parse(rawState));
}
function formatUptimeState(hass, entityId, now = Date.now()) {
  const obj = stateObj(hass, entityId);
  if (!obj) return "\u2014";
  const rawState = String(obj.state ?? "").trim();
  if (!rawState || rawState === "unavailable" || rawState === "unknown") return "\u2014";
  if (isUptimeTimestampState(obj)) {
    const parsedMs = Date.parse(rawState);
    const nowMs = Number(now);
    if (Number.isFinite(parsedMs) && Number.isFinite(nowMs)) {
      return humanizeDurationSeconds((nowMs - parsedMs) / 1e3);
    }
  }
  const raw = Number.parseFloat(rawState.replace(",", "."));
  if (!Number.isFinite(raw)) return formatState(hass, entityId);
  const unit = String(obj.attributes?.unit_of_measurement || "").toLowerCase().trim();
  if (["s", "sec", "second", "seconds"].includes(unit)) {
    return humanizeDurationSeconds(raw);
  }
  if (["min", "mins", "minute", "minutes"].includes(unit)) {
    return humanizeDurationSeconds(raw * 60);
  }
  if (["h", "hr", "hour", "hours"].includes(unit)) {
    return humanizeDurationSeconds(raw * 3600);
  }
  if (["d", "day", "days"].includes(unit)) {
    return humanizeDurationSeconds(raw * 86400);
  }
  return formatState(hass, entityId);
}
function getPoeStatus(hass, port) {
  const sw = stateValue(hass, port.poe_switch_entity);
  const pwr = stateValue(hass, port.poe_power_entity);
  const powerNum = pwr != null ? parseFloat(String(pwr).replace(",", ".")) : NaN;
  const hasPowerDraw = !Number.isNaN(powerNum) && powerNum > 0;
  return {
    active: sw === "on" || sw === "true" || hasPowerDraw,
    power: pwr ?? null
  };
}
function trafficValue(hass, entityId) {
  const raw = stateValue(hass, entityId);
  if (raw == null || raw === "unavailable" || raw === "unknown") return 0;
  const num = parseFloat(String(raw).replace(",", "."));
  return Number.isFinite(num) ? num : 0;
}
function hasTraffic(hass, port) {
  return trafficValue(hass, port?.rx_entity) > 0 || trafficValue(hass, port?.tx_entity) > 0;
}
function portObservedClientCount(hass, port) {
  const candidates = [
    port?.link_entity,
    port?.speed_entity,
    port?.port_switch_entity,
    port?.rx_entity,
    port?.tx_entity
  ].filter(Boolean);
  const numericKeys = [
    "connected_clients",
    "client_count",
    "clients",
    "num_clients",
    "active_clients",
    "station_count"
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
function getExplicitPortMedia(port) {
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
function isSfpLikePort(port) {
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
    port?.link_entity
  ].filter(Boolean).join(" ").toLowerCase();
  return text.includes("sfp") || text.includes("10g");
}
function isPortConnected(hass, port, { trustLowSpeedLink = false } = {}) {
  if (port.link_entity) {
    const s = lower(stateValue(hass, port.link_entity));
    if (["on", "true", "connected", "up", "active"].includes(s)) return true;
    if (["off", "false", "disconnected", "down", "inactive"].includes(s)) return false;
  }
  if (isSfpSpecialPort(port) && (port?.rx_entity || port?.tx_entity) && !port?.link_entity && !port?.speed_entity) {
    return hasTraffic(hass, port);
  }
  const speedMbit = parseLinkSpeedMbit(hass, port.speed_entity);
  if (speedMbit != null) {
    if (speedMbit > 0) {
      if (!trustLowSpeedLink && !isSfpLikePort(port) && !port?.link_entity && speedMbit <= 10) {
        const hasActiveTraffic = hasTraffic(hass, port);
        const clientCount = portObservedClientCount(hass, port);
        const poeActive = getPoeStatus(hass, port).active;
        if (!hasActiveTraffic && clientCount === 0 && !poeActive) return false;
      }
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
  if (!Number.isNaN(rxNum) && rxNum > 0 || !Number.isNaN(txNum) && txNum > 0) {
    return true;
  }
  return false;
}
function getDefaultPort(ports, uplinkPorts, preference, isConnected) {
  if (!Array.isArray(ports) || !ports.length) return null;
  if (!preference) return ports[0];
  const uplinks = Array.isArray(uplinkPorts) ? uplinkPorts : [];
  if (preference === "auto") {
    return uplinks.find((port) => isConnected(port)) || uplinks[0] || ports[0];
  }
  return uplinks.find((port) => port?.key === preference) || ports[0];
}
function getDefaultPortCandidates(deviceType, layout, uplinkPorts, numberedPorts) {
  if (deviceType === "access_point" && (layout?.supportsIntegratedPorts === true || layout?.supportsApPortPanel === true)) {
    const specials = Array.isArray(uplinkPorts) ? uplinkPorts : [];
    const numbered = Array.isArray(numberedPorts) ? numberedPorts : [];
    const candidates = [...specials, ...numbered];
    const uplinkPort = Number(layout?.apUplinkPort);
    if (!Number.isInteger(uplinkPort) || uplinkPort < 1) return candidates;
    return candidates.sort((a, b) => (b?.port === uplinkPort) - (a?.port === uplinkPort));
  }
  return Array.isArray(uplinkPorts) ? uplinkPorts : [];
}
function isApPortPanelAvailable(layout, discoveredPorts) {
  if (layout?.supportsIntegratedPorts === true) return true;
  if (layout?.supportsApPortPanel !== true || !Array.isArray(discoveredPorts)) return false;
  return new Set(
    discoveredPorts.map((port) => port?.port).filter((port) => Number.isInteger(port) && port > 0)
  ).size > 1;
}
function supportsDeviceLayoutModes(layout, discoveredPorts) {
  return layout?.supportsHybridLayouts === true || isApPortPanelAvailable(layout, discoveredPorts);
}
function shouldShowHybridVisualPanel(layout, config) {
  return layout?.supportsHybridLayouts !== true || config?.show_panel !== false;
}
function resolveDisplayPort(port, displayPorts) {
  if (!port || !Array.isArray(displayPorts)) return null;
  return displayPorts.find((candidate) => candidate?.key === port.key) || displayPorts.find((candidate) => candidate?.port === port.port) || null;
}
function getLinkLedClass(speedMbit, connected = true) {
  if (!connected) return "off";
  if (speedMbit == null || !Number.isFinite(Number(speedMbit))) return "speed-1000";
  const speed = Number(speedMbit);
  if (speed >= 5e3) return "speed-10g";
  if (speed >= 2500) return "speed-2-5g";
  if (speed >= 1e3) return "speed-1000";
  return "speed-10-100";
}
var CSS_NAMED_COLORS = /* @__PURE__ */ new Set([
  "aliceblue",
  "antiquewhite",
  "aqua",
  "aquamarine",
  "azure",
  "beige",
  "bisque",
  "black",
  "blanchedalmond",
  "blue",
  "blueviolet",
  "brown",
  "burlywood",
  "cadetblue",
  "chartreuse",
  "chocolate",
  "coral",
  "cornflowerblue",
  "cornsilk",
  "crimson",
  "cyan",
  "darkblue",
  "darkcyan",
  "darkgoldenrod",
  "darkgray",
  "darkgreen",
  "darkgrey",
  "darkkhaki",
  "darkmagenta",
  "darkolivegreen",
  "darkorange",
  "darkorchid",
  "darkred",
  "darksalmon",
  "darkseagreen",
  "darkslateblue",
  "darkslategray",
  "darkslategrey",
  "darkturquoise",
  "darkviolet",
  "deeppink",
  "deepskyblue",
  "dimgray",
  "dimgrey",
  "dodgerblue",
  "firebrick",
  "floralwhite",
  "forestgreen",
  "fuchsia",
  "gainsboro",
  "ghostwhite",
  "gold",
  "goldenrod",
  "gray",
  "green",
  "greenyellow",
  "grey",
  "honeydew",
  "hotpink",
  "indianred",
  "indigo",
  "ivory",
  "khaki",
  "lavender",
  "lavenderblush",
  "lawngreen",
  "lemonchiffon",
  "lightblue",
  "lightcoral",
  "lightcyan",
  "lightgoldenrodyellow",
  "lightgray",
  "lightgreen",
  "lightgrey",
  "lightpink",
  "lightsalmon",
  "lightseagreen",
  "lightskyblue",
  "lightslategray",
  "lightslategrey",
  "lightsteelblue",
  "lightyellow",
  "lime",
  "limegreen",
  "linen",
  "magenta",
  "maroon",
  "mediumaquamarine",
  "mediumblue",
  "mediumorchid",
  "mediumpurple",
  "mediumseagreen",
  "mediumslateblue",
  "mediumspringgreen",
  "mediumturquoise",
  "mediumvioletred",
  "midnightblue",
  "mintcream",
  "mistyrose",
  "moccasin",
  "navajowhite",
  "navy",
  "oldlace",
  "olive",
  "olivedrab",
  "orange",
  "orangered",
  "orchid",
  "palegoldenrod",
  "palegreen",
  "paleturquoise",
  "palevioletred",
  "papayawhip",
  "peachpuff",
  "peru",
  "pink",
  "plum",
  "powderblue",
  "purple",
  "rebeccapurple",
  "red",
  "rosybrown",
  "royalblue",
  "saddlebrown",
  "salmon",
  "sandybrown",
  "seagreen",
  "seashell",
  "sienna",
  "silver",
  "skyblue",
  "slateblue",
  "slategray",
  "slategrey",
  "snow",
  "springgreen",
  "steelblue",
  "tan",
  "teal",
  "thistle",
  "tomato",
  "transparent",
  "turquoise",
  "violet",
  "wheat",
  "white",
  "whitesmoke",
  "yellow",
  "yellowgreen"
]);
function normalizeLinkLedColor(value) {
  const color = String(value || "").trim();
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)) return color;
  if (CSS_NAMED_COLORS.has(color.toLowerCase())) return color;
  return null;
}
function getPortSpeedText(hass, port) {
  const s = stateValue(hass, port.speed_entity);
  if (!s || s === "unavailable" || s === "unknown") return null;
  return s;
}
function normalizeFontScale(value) {
  if (typeof value !== "number" && typeof value !== "string") return 100;
  const scale = Number(value);
  if (!String(value).trim() || !Number.isFinite(scale)) return 100;
  return Math.max(80, Math.min(200, Math.round(scale / 5) * 5));
}

// src/translations.js
var TRANSLATIONS = {
  en: {
    // Card states
    select_device: "Please select a UniFi device in the card editor.",
    loading: "Loading device data\u2026",
    no_data: "No device data available.",
    no_ports: "No ports detected.",
    // Front panel
    front_panel: "Front Panel",
    cpu_utilization: "CPU utilization",
    cpu_temperature: "CPU temperature",
    memory_utilization: "Memory utilization",
    temperature: "Temperature",
    ups_telemetry: "UPS telemetry",
    power_telemetry: "SmartPower telemetry",
    power_load: "AC load",
    power_diagnostics: "SmartPower and outlet diagnostics",
    power_preview: "Preview: SmartPower readings and controls are simulated.",
    editor_power_telemetry_text: "Show device power readings",
    editor_power_telemetry_hint: "Show available AC consumption, budget, and load. Outlet readings remain visible.",
    editor_power_panel_text: "Show outlet panel background",
    ups_outlets: "Outlets",
    back_panel: "Back Panel",
    ups_outlet_status: "Outlet status",
    ups_outlet_turn_on: "Turn on outlet",
    ups_outlet_turn_off: "Turn off outlet",
    ups_outlet_power: "Outlet power",
    ups_outlet_preview: "Preview: outlet controls and readings are simulated.",
    ups_load: "UPS load",
    ups_power_budget: "AC power budget",
    ups_power_consumption: "AC power consumption",
    ups_outlet_count: "{on} of {total} outlets on",
    ups_outlet_unknown_count: "{count} outlets without an available switch state",
    ups_outlet_switching: "Switching\u2026",
    ups_outlet_action_failed: "The outlet could not be switched. Please try again.",
    ups_outlet_no_confirmation: "No updated outlet state was received. Check the device before retrying.",
    ups_confirm_outlet_off: "Turn off outlet \u201C{outlet}\u201D?",
    ups_preview: "Preview: UPS readings and controls are simulated.",
    ups_diagnostics: "UPS and outlet diagnostics",
    ups_diagnostics_disabled: "Disabled entities",
    ups_diagnostics_unavailable: "Currently unavailable",
    ups_diagnostics_not_exposed: "Not exposed by the integration",
    ups_diagnostics_not_exposed_hint: "Missing entities do not establish whether the hardware supports a feature. Check the device's entities in Home Assistant.",
    ups_outlet_control: "Outlet control",
    editor_default_outlet_label: "Initial outlet",
    editor_default_outlet_first: "First available outlet",
    editor_default_outlet_hint: "Used when dynamic outlet details are disabled. Names come from the UniFi Console through the integration.",
    editor_outlet_power_badges_text: "Show power readings on outlets",
    confirm_restart_action: "{action}: {target}?",
    editor_confirm_restart_actions_text: "Confirm before rebooting or power-cycling",
    editor_confirm_outlet_off_text: "Confirm before turning off an outlet",
    editor_confirm_outlet_off_hint: "Optional. Requests confirmation only when turning an outlet off.",
    editor_ups_telemetry_text: "Show UPS telemetry",
    editor_ups_telemetry_hint: "Controls the battery summary, battery indicators and UPS readings. Outlet readings remain visible.",
    editor_back_panel_toggle_label: "Back panel",
    editor_back_panel_toggle_text: "Show back panel background",
    editor_back_panel_toggle_hint: "Enabled by default. Disable the background while keeping outlets and network ports visible.",
    editor_dynamic_outlet_details_label: "Dynamic outlet details",
    editor_dynamic_outlet_details_text: "Show outlet details on selection",
    editor_dynamic_outlet_details_hint: "Starts with no selected outlet. Click an outlet to show status, power and controls; click it again to hide them.",
    editor_ups_layout_label: "UPS view",
    editor_ups_layout_combined: "Front and back panels",
    editor_ups_layout_hint: "Choose the combined view, the front with telemetry only, or the back panel with ports and controls.",
    ups_battery_level: "Battery level",
    ups_battery_runtime: "Battery runtime",
    ups_output_power: "Output power",
    ups_output_current: "Output current",
    ups_output_voltage: "Output voltage",
    ups_input_voltage: "Input voltage",
    ups_bypass_voltage: "Bypass voltage",
    ups_output_power_factor: "Output power factor",
    // Port detail
    link_status: "Link Status",
    ap_status: "AP Status",
    link_lan: "Link LAN",
    link_mesh: "Link Mesh",
    uplink: "Uplink",
    uptime: "Uptime",
    clients: "Clients",
    speed: "Speed",
    poe: "PoE",
    poe_power: "PoE Power",
    connected: "Connected",
    no_link: "No link",
    online: "Online",
    offline: "Offline",
    // Actions
    port_disable: "Disable port",
    port_enable: "Enable port",
    confirm_disable_port_title: "Disable port?",
    confirm_disable_port_message: "Do you really want to disable {port}?",
    confirm_yes: "Yes",
    confirm_no: "No",
    poe_off: "PoE off",
    poe_on: "PoE on",
    power_cycle: "Power Cycle",
    reboot: "Reboot",
    led_on: "LED On",
    led_off: "LED Off",
    // Hints
    speed_disabled: "Speed entity disabled \u2014 enable it in HA to show link speed.",
    telemetry_unavailable_title: "Telemetry not available",
    telemetry_unavailable_body: "The selected device does not provide the following telemetry data, so these values are not shown in the header.",
    // Editor
    editor_device_title: "Device",
    editor_device_label: "UniFi Device",
    editor_device_loading: "Loading devices from Home Assistant\u2026",
    editor_device_select: "Select device\u2026",
    editor_name_toggle_label: "Display name",
    editor_name_toggle_text: "Show display name in the card header",
    editor_name_toggle_hint: "Enabled by default. When disabled, only the model/firmware line is shown.",
    editor_name_label: "Display name text",
    editor_name_hint: "Optional \u2014 updates automatically when switching devices unless you changed it manually",
    editor_header_label: "Header",
    editor_font_scale: "Font size",
    editor_reset_font_scale: "Reset font size",
    editor_use_theme_font: "Use theme font",
    editor_show_header_text: "Show model and firmware",
    editor_show_header_button_text: "Show header buttons and port badge",
    editor_show_panel_label_text: "Show front panel label",
    editor_show_uplink_metrics_text: "Show uplink rates and MLO links",
    editor_show_speedtest_text: "Show speedtest results",
    editor_telemetry_toggle_label: "Header telemetry",
    editor_telemetry_toggle_text: "Show telemetry data in the card header",
    editor_telemetry_toggle_hint: "Enabled by default. Disable to hide CPU, memory, and temperature rows in the header.",
    editor_panel_toggle_label: "Front panel",
    editor_panel_toggle_text: "Show front panel hardware view",
    editor_panel_toggle_hint: "Enabled by default. Disable to hide the visual front panel.",
    editor_dynamic_port_details_label: "Dynamic port details",
    editor_dynamic_port_details_text: "Show port details on selection",
    editor_dynamic_port_details_hint: "Starts with no selected port. Click a port to show its details; click it again to hide them.",
    editor_default_uplink_port_label: "Initial uplink port",
    editor_default_uplink_port_legacy: "Existing behavior (first port)",
    editor_default_uplink_port_auto: "Automatic (active uplink)",
    editor_default_uplink_port_hint: "Optional. Automatic and manual choices only consider the device's designated uplink ports.",
    editor_default_port_label: "Initial port",
    editor_default_port_auto: "Automatic (active port)",
    editor_default_port_hint: "Optional. Automatic and manual choices consider the integrated switch ports.",
    editor_ports_per_row_label: "Ports per row (optional)",
    editor_ports_per_row_hint: "Only for switches. Leave empty for automatic layout, or set a number (for example 4, 6, 8, 12).",
    editor_force_sequential_ports_label: "Force sequential ports",
    editor_force_sequential_ports_hint: "Disable odd/even port layout and keep ports in natural numeric order.",
    editor_edit_special_ports_toggle: "Edit special ports",
    editor_edit_special_ports_toggle_hint: "Enable to show WAN/WAN2 selectors and customize which ports appear in the top special row.",
    editor_custom_special_ports_label: "Special ports (top row)",
    editor_custom_special_ports_hint: "Click to toggle ports in the upper special row. Unselected ports move to the normal grid.",
    editor_trust_link_speed_ports_label: "Trust 10 Mbit/s link speed on ports",
    editor_trust_link_speed_ports_hint: "Only select ports with a real 10 Mbit/s connection. This disables the false-link protection for the selected port.",
    editor_port_led_blink_label: "Port link LED animation",
    editor_port_led_blink_text: "Blink connected port link LEDs",
    editor_port_led_blink_rj45_text: "Blink RJ45 link LEDs",
    editor_port_led_blink_sfp_text: "Blink SFP link LEDs",
    editor_port_led_blink_speed_label: "Blink rate (1\u201310 per second)",
    editor_port_led_blink_hint: "Optional visual effect only. It does not change port state, traffic detection, or controls.",
    editor_port_size_label: "Port size",
    editor_port_size_hint: "Adjusts front-panel port size for switches and gateways.",
    editor_ap_scale_label: "AP size",
    editor_ap_scale_hint: "Scales the AP device size in AP card mode.",
    editor_device_layout_label: "Device layout",
    editor_device_layout_combined: "Switch/Gateway and AP layout",
    editor_device_layout_network: "Switch/Gateway only",
    editor_device_layout_ap: "AP only",
    editor_device_layout_hint: "For integrated In-Wall devices. The combined layout is the default.",
    editor_integrated_ports_toggle_label: "Integrated ports",
    editor_integrated_ports_toggle_text: "Show integrated switch ports",
    editor_integrated_ports_toggle_hint: "For compatible In-Wall access points. Disable for the classic AP-only view.",
    editor_ap_compact_toggle_label: "AP layout",
    editor_ap_compact_toggle_text: "Use compact AP layout",
    editor_ap_compact_toggle_hint: "Only for access points. Places AP image and status details side by side.",
    editor_ap_compact_header_telemetry_label: "AP compact header",
    editor_ap_compact_header_telemetry_text: "Show telemetry in compact header",
    editor_ap_compact_header_telemetry_hint: "Only visible in compact AP layout. Adds utilization and temperature to the header.",
    editor_no_devices: "No supported UniFi Network devices found in Home Assistant.",
    editor_hint: "Only devices from the UniFi Network Integration are shown.",
    editor_error: "Failed to load UniFi devices.",
    // WAN / WAN2 selector (editor — gateway only)
    editor_wan_port_label: "WAN Port",
    editor_wan_port_auto: "Default (automatic)",
    editor_wan_port_hint: "Select which port is used as WAN. Only shown for gateway devices.",
    editor_wan_port_lan: "LAN",
    editor_wan_port_sfp: "SFP",
    editor_wan_port_sfpwan: "SFP (WAN-capable)",
    editor_wan2_port_label: "WAN 2 Port",
    editor_wan2_port_hint: "Optional second WAN/uplink port. Set to \u201CDisabled\u201D if not needed.",
    editor_wan2_port_none: "Disabled",
    // Raw HA state values that may appear in the link status / PoE fields
    state_on: "On",
    state_off: "Off",
    state_up: "Up",
    state_down: "Down",
    state_connected: "Connected",
    state_disconnected: "Disconnected",
    state_true: "Connected",
    state_false: "No link",
    state_active: "Active",
    state_pending: "Pending",
    state_firmware_mismatch: "Firmware mismatch",
    state_upgrading: "Upgrading",
    state_provisioning: "Provisioning",
    state_heartbeat_missed: "Heartbeat missed",
    state_adopting: "Adopting",
    state_deleting: "Deleting",
    state_inform_error: "Inform error",
    state_adoption_failed: "Adoption failed",
    state_isolated: "Isolated",
    // Port label prefix (used in detail panel title)
    port_label: "Port",
    // Background color field (editor)
    editor_bg_label: "Background color (optional)",
    editor_bg_hint: "Default: var(--card-background-color)",
    editor_bg_opacity_label: "Card transparency",
    editor_bg_opacity_hint: "0% = fully transparent, 100% = fully opaque",
    editor_colors_open: "Customize appearance",
    editor_colors_open_hint: "Preview fonts, colors and background opacity.",
    editor_colors_back: "Back to editor",
    editor_colors_apply: "Apply changes",
    editor_colors_step_hint: "Tip: Click any area to open the color picker dialog.",
    editor_colors_reset_slot: "Reset this color",
    editor_colors_reset_all: "Reset all colors",
    editor_colors_done: "Done",
    editor_colors_alpha_label: "Alpha",
    editor_colors_default_value: "Default",
    editor_color_slot_background: "Background",
    editor_color_slot_title: "Title",
    editor_color_slot_telemetry: "Telemetry",
    editor_color_slot_label: "Labels",
    editor_color_slot_value: "Values",
    editor_color_slot_meta: "Model/Firmware",
    editor_color_slot_port_label: "Port labels",
    editor_color_slot_special_port_label: "Special port label",
    editor_color_slot_ap_ring: "AP outer ring",
    editor_color_slot_ap_inner: "AP inner circle",
    editor_color_slot_ap_color: "AP color",
    editor_color_slot_ap_led: "AP LED fallback",
    editor_ap_led_color_disabled_hint: "Disabled because RGB LED control is available.",
    editor_color_slot_button: "Button background",
    editor_color_slot_button_text: "Button text/icon",
    editor_color_slot_button_secondary: "Secondary button background",
    editor_color_slot_button_secondary_text: "Secondary button text/icon",
    editor_color_slot_button_border: "Button border",
    editor_button_theme_style_label: "Use theme button colors",
    editor_button_theme_style_hint: "Use Home Assistant theme variables for button background and text/icon colors.",
    editor_button_default_color_label: "Use default button colors",
    editor_button_default_color_hint: "When theme colors are off, keep the card's built-in button colors unless custom colors are enabled.",
    // Entity warning — loading hint
    warning_checking: "Checking selected device for disabled or hidden UniFi entities\u2026",
    // Entity warning — content
    warning_title: "Disabled or hidden UniFi entities detected",
    warning_body: "The selected device has relevant UniFi entities that are currently disabled or hidden. This can lead to missing controls, incomplete telemetry, or incorrect port status in the card.",
    warning_status: "Status summary: {disabled} disabled, {hidden} hidden.",
    warning_check_in: "Check in Home Assistant under:",
    warning_ha_path: "Settings \u2192 Devices &amp; Services \u2192 UniFi \u2192 Devices / Entities",
    // Entity warning — entity type labels (used with a leading count number)
    warning_entity_port_switch: "port switch entities",
    warning_entity_poe_switch: "PoE switch entities",
    warning_entity_poe_power: "PoE power sensors",
    warning_entity_link_speed: "link speed sensors",
    warning_entity_rx_tx: "RX/TX sensors",
    warning_entity_power_cycle: "power cycle buttons",
    warning_entity_link: "link entities",
    warning_entity_header_cpu: "header CPU sensors",
    warning_entity_header_memory: "header memory sensors",
    warning_entity_header_cpu_temperature: "header CPU temperature sensors",
    warning_entity_header_temperature: "header temperature sensors",
    // Device type labels (used in device selector)
    type_switch: "Switch",
    type_gateway: "Gateway",
    type_access_point: "Access Point",
    type_ups: "UPS"
  },
  de: {
    // Card states
    select_device: "Bitte im Karteneditor ein UniFi-Ger\xE4t ausw\xE4hlen.",
    loading: "Lade Ger\xE4tedaten\u2026",
    no_data: "Keine Ger\xE4tedaten verf\xFCgbar.",
    no_ports: "Keine Ports erkannt.",
    // Front panel
    front_panel: "Front Panel",
    cpu_utilization: "CPU-Auslastung",
    cpu_temperature: "CPU-Temperatur",
    memory_utilization: "Speicherauslastung",
    temperature: "Temperatur",
    ups_telemetry: "USV-Telemetrie",
    power_telemetry: "SmartPower-Telemetrie",
    power_load: "AC-Auslastung",
    power_diagnostics: "SmartPower- und Outlet-Diagnose",
    power_preview: "Vorschau: SmartPower-Messwerte und Steuerung sind simuliert.",
    editor_power_telemetry_text: "Leistungswerte des Ger\xE4ts anzeigen",
    editor_power_telemetry_hint: "Zeigt verf\xFCgbaren AC-Verbrauch, Leistungsbudget und Auslastung. Outlet-Messwerte bleiben sichtbar.",
    editor_power_panel_text: "Hintergrund des Outlet-Panels anzeigen",
    ups_outlets: "Ausg\xE4nge",
    back_panel: "R\xFCckseite",
    ups_outlet_status: "Ausgangsstatus",
    ups_outlet_turn_on: "Ausgang einschalten",
    ups_outlet_turn_off: "Ausgang ausschalten",
    ups_outlet_power: "Ausgangsleistung",
    ups_outlet_preview: "Vorschau: Schaltzust\xE4nde und Messwerte der Ausg\xE4nge sind simuliert.",
    ups_load: "USV-Auslastung",
    ups_power_budget: "AC-Leistungsbudget",
    ups_power_consumption: "AC-Gesamtverbrauch",
    ups_outlet_count: "{on} von {total} Ausg\xE4ngen ein",
    ups_outlet_unknown_count: "{count} Ausg\xE4nge ohne verf\xFCgbaren Schaltzustand",
    ups_outlet_switching: "Wird geschaltet\u2026",
    ups_outlet_action_failed: "Der Ausgang konnte nicht geschaltet werden. Bitte erneut versuchen.",
    ups_outlet_no_confirmation: "Keine Zustands\xE4nderung empfangen. Pr\xFCfe das Ger\xE4t vor einem erneuten Versuch.",
    ups_confirm_outlet_off: "Ausgang \u201E{outlet}\u201C ausschalten?",
    ups_preview: "Vorschau: USV-Messwerte und Steuerung sind simuliert.",
    ups_diagnostics: "USV- und Outlet-Diagnose",
    ups_diagnostics_disabled: "Deaktivierte Entit\xE4ten",
    ups_diagnostics_unavailable: "Aktuell nicht verf\xFCgbar",
    ups_diagnostics_not_exposed: "Von der Integration nicht bereitgestellt",
    ups_diagnostics_not_exposed_hint: "Fehlende Entit\xE4ten sagen nicht aus, ob die Hardware eine Funktion unterst\xFCtzt. Pr\xFCfe die Ger\xE4teentit\xE4ten in Home Assistant.",
    ups_outlet_control: "Ausgangssteuerung",
    editor_default_outlet_label: "Anfangs ausgew\xE4hlter Ausgang",
    editor_default_outlet_first: "Erster verf\xFCgbarer Ausgang",
    editor_default_outlet_hint: "Wird verwendet, wenn dynamische Outlet-Details deaktiviert sind. Die Namen stammen \xFCber die Integration aus der UniFi-Console.",
    editor_outlet_power_badges_text: "Leistungswerte direkt an den Ausg\xE4ngen anzeigen",
    confirm_restart_action: "{action}: {target}?",
    editor_confirm_restart_actions_text: "Neustart oder Power Cycle best\xE4tigen",
    editor_confirm_outlet_off_text: "Ausschalten eines Ausgangs best\xE4tigen",
    editor_confirm_outlet_off_hint: "Optional. Fragt nur beim Ausschalten eines Ausgangs nach einer Best\xE4tigung.",
    editor_ups_telemetry_text: "USV-Telemetrie anzeigen",
    editor_ups_telemetry_hint: "Steuert die Batterie\xFCbersicht, Batterieanzeigen und USV-Messwerte. Messwerte der Ausg\xE4nge bleiben sichtbar.",
    editor_back_panel_toggle_label: "Backpanel",
    editor_back_panel_toggle_text: "Backpanel-Hintergrund anzeigen",
    editor_back_panel_toggle_hint: "Standardm\xE4\xDFig aktiviert. Deaktivieren blendet den Hintergrund aus; Ausg\xE4nge und Netzwerkports bleiben sichtbar.",
    editor_dynamic_outlet_details_label: "Dynamische Outlet-Details",
    editor_dynamic_outlet_details_text: "Outlet-Details bei Auswahl anzeigen",
    editor_dynamic_outlet_details_hint: "Startet ohne ausgew\xE4hlten Ausgang. Klicke einen Ausgang an, um Status, Leistung und Steuerung anzuzeigen, und erneut, um sie auszublenden.",
    editor_ups_layout_label: "USV-Ansicht",
    editor_ups_layout_combined: "Vorder- und R\xFCckseite",
    editor_ups_layout_hint: "W\xE4hle die kombinierte Ansicht, nur die Vorderseite mit Telemetrie oder die R\xFCckseite mit Anschl\xFCssen und Bedienelementen.",
    ups_battery_level: "Batteriestand",
    ups_battery_runtime: "Batterielaufzeit",
    ups_output_power: "Ausgangsleistung",
    ups_output_current: "Ausgangsstrom",
    ups_output_voltage: "Ausgangsspannung",
    ups_input_voltage: "Eingangsspannung",
    ups_bypass_voltage: "Bypass-Spannung",
    ups_output_power_factor: "Ausgangsleistungsfaktor",
    // Port detail
    link_status: "Link Status",
    ap_status: "AP Status",
    link_lan: "Link LAN",
    link_mesh: "Link Mesh",
    uplink: "Uplink",
    uptime: "Uptime",
    clients: "Clients",
    speed: "Geschwindigkeit",
    poe: "PoE",
    poe_power: "PoE Leistung",
    connected: "Verbunden",
    no_link: "Kein Link",
    online: "Online",
    offline: "Offline",
    // Actions
    port_disable: "Port deaktivieren",
    port_enable: "Port aktivieren",
    confirm_disable_port_title: "Port deaktivieren?",
    confirm_disable_port_message: "M\xF6chtest du {port} wirklich deaktivieren?",
    confirm_yes: "Ja",
    confirm_no: "Nein",
    poe_off: "PoE Aus",
    poe_on: "PoE Ein",
    power_cycle: "Power Cycle",
    reboot: "Neustart",
    led_on: "LED Ein",
    led_off: "LED Aus",
    // Hints
    speed_disabled: "Speed-Entity deaktiviert \u2014 in HA aktivieren f\xFCr Geschwindigkeitsanzeige.",
    telemetry_unavailable_title: "Telemetrie nicht verf\xFCgbar",
    telemetry_unavailable_body: "Das ausgew\xE4hlte Ger\xE4t stellt die folgenden Telemetriedaten nicht bereit. Diese Werte werden daher nicht im Header angezeigt.",
    // Editor
    editor_device_title: "Ger\xE4t",
    editor_device_label: "UniFi Ger\xE4t",
    editor_device_loading: "Lade Ger\xE4te aus Home Assistant\u2026",
    editor_device_select: "Ger\xE4t ausw\xE4hlen\u2026",
    editor_name_toggle_label: "Anzeigename",
    editor_name_toggle_text: "Anzeigenamen im Kartenkopf anzeigen",
    editor_name_toggle_hint: "Standardm\xE4\xDFig aktiviert. Wenn deaktiviert, wird nur die Modell-/Firmware-Zeile angezeigt.",
    editor_name_label: "Text f\xFCr den Anzeigenamen",
    editor_name_hint: "Optional \u2014 wird beim Ger\xE4tewechsel automatisch aktualisiert, solange du ihn nicht manuell ge\xE4ndert hast",
    editor_header_label: "Header",
    editor_font_scale: "Schriftgr\xF6\xDFe",
    editor_reset_font_scale: "Schriftgr\xF6\xDFe zur\xFCcksetzen",
    editor_use_theme_font: "Schriftart des Themes verwenden",
    editor_show_header_text: "Modell und Firmware anzeigen",
    editor_show_header_button_text: "Header-Schaltfl\xE4chen und Port-Badge anzeigen",
    editor_show_panel_label_text: "Frontpanel-Beschriftung anzeigen",
    editor_show_uplink_metrics_text: "Uplink-Raten und MLO-Links anzeigen",
    editor_show_speedtest_text: "Speedtest-Ergebnisse anzeigen",
    editor_telemetry_toggle_label: "Header-Telemetrie",
    editor_telemetry_toggle_text: "Telemetriedaten im Karten-Header anzeigen",
    editor_telemetry_toggle_hint: "Standardm\xE4\xDFig aktiviert. Deaktivieren blendet CPU-, Speicher- und Temperaturzeilen im Header aus.",
    editor_panel_toggle_label: "Frontpanel",
    editor_panel_toggle_text: "Hardware-Frontpanel anzeigen",
    editor_panel_toggle_hint: "Standardm\xE4\xDFig aktiviert. Deaktivieren blendet die visuelle Port-Ansicht aus.",
    editor_dynamic_port_details_label: "Dynamische Portdetails",
    editor_dynamic_port_details_text: "Portdetails bei Auswahl anzeigen",
    editor_dynamic_port_details_hint: "Startet ohne ausgew\xE4hlten Port. Klicke einen Port an, um Details anzuzeigen, und erneut, um sie auszublenden.",
    editor_default_uplink_port_label: "Initialer Uplink-Port",
    editor_default_uplink_port_legacy: "Bisheriges Verhalten (erster Port)",
    editor_default_uplink_port_auto: "Automatisch (aktiver Uplink)",
    editor_default_uplink_port_hint: "Optional. Die automatische und manuelle Auswahl ber\xFCcksichtigt nur die ausgewiesenen Uplink-Ports des Ger\xE4ts.",
    editor_default_port_label: "Initialer Port",
    editor_default_port_auto: "Automatisch (aktiver Port)",
    editor_default_port_hint: "Optional. Die automatische und manuelle Auswahl ber\xFCcksichtigt die Ports des integrierten Switches.",
    editor_ports_per_row_label: "Ports pro Zeile (optional)",
    editor_ports_per_row_hint: "Nur f\xFCr Switches. Leer lassen f\xFCr automatisches Layout oder Zahl setzen (z. B. 4, 6, 8, 12).",
    editor_force_sequential_ports_label: "Ports fortlaufend erzwingen",
    editor_force_sequential_ports_hint: "Deaktiviert odd/even-Portlayout und zeigt Ports in nat\xFCrlicher Reihenfolge.",
    editor_edit_special_ports_toggle: "Spezial-Ports bearbeiten",
    editor_edit_special_ports_toggle_hint: "Aktivieren, um WAN/WAN2-Auswahl anzuzeigen und festzulegen, welche Ports in der oberen Spezial-Reihe erscheinen.",
    editor_custom_special_ports_label: "Spezial-Ports (obere Reihe)",
    editor_custom_special_ports_hint: "Per Klick Ports in der oberen Spezial-Reihe umschalten. Nicht gew\xE4hlte Ports erscheinen im normalen Grid.",
    editor_trust_link_speed_ports_label: "10-Mbit/s-Link-Speed an Ports vertrauen",
    editor_trust_link_speed_ports_hint: "Nur f\xFCr Ports mit einer echten 10-Mbit/s-Verbindung ausw\xE4hlen. Dadurch wird der Schutz vor f\xE4lschlich gemeldeten Links f\xFCr den ausgew\xE4hlten Port deaktiviert.",
    editor_port_led_blink_label: "Port-Link-LED-Animation",
    editor_port_led_blink_text: "Link-LEDs verbundener Ports blinken lassen",
    editor_port_led_blink_rj45_text: "RJ45-Link-LEDs blinken lassen",
    editor_port_led_blink_sfp_text: "SFP-Link-LEDs blinken lassen",
    editor_port_led_blink_speed_label: "Blinkgeschwindigkeit (1\u201310 pro Sekunde)",
    editor_port_led_blink_hint: "Nur ein optionaler optischer Effekt. Portstatus, Verkehrserkennung und Steuerung bleiben unver\xE4ndert.",
    editor_port_size_label: "Portgr\xF6\xDFe",
    editor_port_size_hint: "Skaliert die Frontpanel-Portgr\xF6\xDFe f\xFCr Switches und Gateways.",
    editor_ap_scale_label: "AP-Gr\xF6\xDFe",
    editor_ap_scale_hint: "Skaliert die AP-Ger\xE4tegr\xF6\xDFe im AP-Kartenmodus.",
    editor_device_layout_label: "Ger\xE4telayout",
    editor_device_layout_combined: "Switch/Gateway- und AP-Layout",
    editor_device_layout_network: "Nur Switch/Gateway",
    editor_device_layout_ap: "Nur AP",
    editor_device_layout_hint: "F\xFCr integrierte In-Wall-Ger\xE4te. Das kombinierte Layout ist Standard.",
    editor_integrated_ports_toggle_label: "Integrierte Ports",
    editor_integrated_ports_toggle_text: "Integrierte Switch-Ports anzeigen",
    editor_integrated_ports_toggle_hint: "F\xFCr kompatible In-Wall Access Points. Deaktivieren f\xFCr die klassische reine AP-Ansicht.",
    editor_ap_compact_toggle_label: "AP-Layout",
    editor_ap_compact_toggle_text: "Kompakte AP-Ansicht verwenden",
    editor_ap_compact_toggle_hint: "Nur f\xFCr Access Points. Zeigt AP-Bild und Statusdetails nebeneinander an.",
    editor_ap_compact_header_telemetry_label: "Kompakter AP-Header",
    editor_ap_compact_header_telemetry_text: "Telemetrie im kompakten Header anzeigen",
    editor_ap_compact_header_telemetry_hint: "Nur in der kompakten AP-Ansicht sichtbar. F\xFCgt Auslastung und Temperatur im Header hinzu.",
    editor_no_devices: "Keine unterst\xFCtzten UniFi-Network-Ger\xE4te in Home Assistant gefunden.",
    editor_hint: "Nur Ger\xE4te aus der UniFi Network Integration werden angezeigt.",
    editor_error: "UniFi-Ger\xE4te konnten nicht geladen werden.",
    // WAN / WAN2 selector
    editor_wan_port_label: "WAN-Port",
    editor_wan_port_auto: "Standard (automatisch)",
    editor_wan_port_hint: "W\xE4hle, welcher Port als WAN verwendet wird. Nur f\xFCr Gateway-Ger\xE4te.",
    editor_wan_port_lan: "LAN",
    editor_wan_port_sfp: "SFP",
    editor_wan_port_sfpwan: "SFP (WAN-f\xE4hig)",
    editor_wan2_port_label: "WAN2-Port",
    editor_wan2_port_hint: "Optionaler zweiter WAN-/Uplink-Port. Bei Bedarf auf \u201EDeaktiviert\u201C setzen.",
    editor_wan2_port_none: "Deaktiviert",
    // Raw HA state values
    state_on: "Ein",
    state_off: "Aus",
    state_up: "Verbunden",
    state_down: "Kein Link",
    state_connected: "Verbunden",
    state_disconnected: "Getrennt",
    state_true: "Verbunden",
    state_false: "Kein Link",
    state_active: "Aktiv",
    state_pending: "Ausstehend",
    state_firmware_mismatch: "Firmware-Konflikt",
    state_upgrading: "Aktualisierung",
    state_provisioning: "Provisionierung",
    state_heartbeat_missed: "Heartbeat verloren",
    state_adopting: "Wird adoptiert",
    state_deleting: "Wird gel\xF6scht",
    state_inform_error: "Inform-Fehler",
    state_adoption_failed: "Adoption fehlgeschlagen",
    state_isolated: "Isoliert",
    // Port label prefix
    port_label: "Port",
    // Background color field (editor)
    editor_bg_label: "Hintergrundfarbe (optional)",
    editor_bg_hint: "Standard: var(--card-background-color)",
    editor_bg_opacity_label: "Karten-Transparenz",
    editor_bg_opacity_hint: "0% = vollst\xE4ndig transparent, 100% = vollst\xE4ndig deckend",
    editor_colors_open: "Darstellung anpassen",
    editor_colors_open_hint: "Schrift, Farben und Hintergrunddeckkraft mit Vorschau anpassen.",
    editor_colors_back: "Zur\xFCck zum Editor",
    editor_colors_apply: "\xC4nderungen \xFCbernehmen",
    editor_colors_step_hint: "Tipp: Klicke auf einen Bereich, um den Color-Picker zu \xF6ffnen.",
    editor_colors_reset_slot: "Diese Farbe zur\xFCcksetzen",
    editor_colors_reset_all: "Alle Farben zur\xFCcksetzen",
    editor_colors_done: "Fertig",
    editor_colors_alpha_label: "Alpha",
    editor_colors_default_value: "Standard",
    editor_color_slot_background: "Hintergrund",
    editor_color_slot_title: "Titel",
    editor_color_slot_telemetry: "Telemetrie",
    editor_color_slot_label: "Labels",
    editor_color_slot_value: "Werte",
    editor_color_slot_meta: "Modell/Firmware",
    editor_color_slot_port_label: "Port-Beschriftung",
    editor_color_slot_special_port_label: "Spezial-Port-Beschriftung",
    editor_color_slot_ap_ring: "AP Au\xDFenring",
    editor_color_slot_ap_inner: "AP Innenkreis",
    editor_color_slot_ap_color: "AP Farbe",
    editor_color_slot_ap_led: "AP LED-Fallback",
    editor_ap_led_color_disabled_hint: "Durch RGB-LED-Steuerung deaktiviert.",
    editor_color_slot_button: "Button-Hintergrund",
    editor_color_slot_button_text: "Button-Text/Icon",
    editor_color_slot_button_secondary: "Sekund\xE4rer Button-Hintergrund",
    editor_color_slot_button_secondary_text: "Sekund\xE4rer Button-Text/Icon",
    editor_color_slot_button_border: "Button-Rahmen",
    editor_button_theme_style_label: "Buttons im Theme-Stil",
    editor_button_theme_style_hint: "Verwendet Home-Assistant-Theme-Variablen f\xFCr Button-Hintergrund und Text/Icon-Farbe.",
    editor_button_default_color_label: "Default Button-Farben verwenden",
    editor_button_default_color_hint: "Wenn Theme-Farben aus sind, bleiben die eingebauten Button-Farben aktiv, solange Custom-Farben nicht aktiviert sind.",
    // Entity warning — loading hint
    warning_checking: "Ausgew\xE4hltes Ger\xE4t auf deaktivierte oder versteckte UniFi-Entities pr\xFCfen\u2026",
    // Entity warning — content
    warning_title: "Deaktivierte oder versteckte UniFi-Entities erkannt",
    warning_body: "Das ausgew\xE4hlte Ger\xE4t hat relevante UniFi-Entities, die derzeit deaktiviert oder versteckt sind. Das kann zu fehlenden Bedienelementen, unvollst\xE4ndiger Telemetrie oder falschem Portstatus in der Karte f\xFChren.",
    warning_status: "Zusammenfassung: {disabled} deaktiviert, {hidden} versteckt.",
    warning_check_in: "In Home Assistant pr\xFCfen unter:",
    warning_ha_path: "Einstellungen \u2192 Ger\xE4te &amp; Dienste \u2192 UniFi \u2192 Ger\xE4te / Entities",
    // Entity warning — entity type labels
    warning_entity_port_switch: "Port-Switch-Entities",
    warning_entity_poe_switch: "PoE-Switch-Entities",
    warning_entity_poe_power: "PoE-Leistungssensoren",
    warning_entity_link_speed: "Linkgeschwindigkeitssensoren",
    warning_entity_rx_tx: "RX/TX-Sensoren",
    warning_entity_power_cycle: "Power-Cycle-Buttons",
    warning_entity_link: "Link-Entities",
    warning_entity_header_cpu: "Header-CPU-Sensoren",
    warning_entity_header_memory: "Header-Speichersensoren",
    warning_entity_header_cpu_temperature: "Header-CPU-Temperatursensoren",
    warning_entity_header_temperature: "Header-Temperatursensoren",
    // Device type labels
    type_switch: "Switch",
    type_gateway: "Gateway",
    type_access_point: "Access Point",
    type_ups: "USV"
  },
  nl: {
    // Card states
    select_device: "Selecteer een UniFi-apparaat in de kaarteditor.",
    loading: "Apparaatgegevens laden\u2026",
    no_data: "Geen apparaatgegevens beschikbaar.",
    no_ports: "Geen poorten gedetecteerd.",
    // Front panel
    front_panel: "Frontpaneel",
    cpu_utilization: "CPU-gebruik",
    cpu_temperature: "CPU-temperatuur",
    memory_utilization: "Geheugengebruik",
    temperature: "Temperatuur",
    ups_telemetry: "UPS-telemetrie",
    power_telemetry: "SmartPower-telemetrie",
    power_load: "AC-belasting",
    power_diagnostics: "SmartPower- en stopcontactdiagnose",
    power_preview: "Voorbeeld: SmartPower-metingen en bediening zijn gesimuleerd.",
    editor_power_telemetry_text: "Vermogensmetingen van het apparaat tonen",
    editor_power_telemetry_hint: "Toont beschikbaar AC-verbruik, vermogensbudget en belasting. Stopcontactmetingen blijven zichtbaar.",
    editor_power_panel_text: "Achtergrond van het stopcontactpaneel tonen",
    ups_outlets: "Stopcontacten",
    back_panel: "Achterpaneel",
    ups_outlet_status: "Stopcontactstatus",
    ups_outlet_turn_on: "Stopcontact inschakelen",
    ups_outlet_turn_off: "Stopcontact uitschakelen",
    ups_outlet_power: "Vermogen stopcontact",
    ups_outlet_preview: "Voorbeeld: bediening en meetwaarden van stopcontacten zijn gesimuleerd.",
    ups_load: "UPS-belasting",
    ups_power_budget: "AC-vermogensbudget",
    ups_power_consumption: "Totaal AC-verbruik",
    ups_outlet_count: "{on} van {total} stopcontacten aan",
    ups_outlet_unknown_count: "{count} stopcontacten zonder beschikbare schakelstatus",
    ups_outlet_switching: "Schakelen\u2026",
    ups_outlet_action_failed: "Het stopcontact kon niet worden geschakeld. Probeer opnieuw.",
    ups_outlet_no_confirmation: "Geen bijgewerkte status ontvangen. Controleer het apparaat voordat u opnieuw probeert.",
    ups_confirm_outlet_off: "Stopcontact \u2018{outlet}\u2019 uitschakelen?",
    ups_preview: "Voorbeeld: UPS-metingen en bediening zijn gesimuleerd.",
    ups_diagnostics: "UPS- en stopcontactdiagnose",
    ups_diagnostics_disabled: "Uitgeschakelde entiteiten",
    ups_diagnostics_unavailable: "Momenteel niet beschikbaar",
    ups_diagnostics_not_exposed: "Niet aangeboden door de integratie",
    ups_diagnostics_not_exposed_hint: "Ontbrekende entiteiten tonen niet of de hardware een functie ondersteunt. Controleer de apparaatentiteiten in Home Assistant.",
    ups_outlet_control: "Stopcontactbediening",
    editor_default_outlet_label: "Eerste geselecteerde stopcontact",
    editor_default_outlet_first: "Eerste beschikbare stopcontact",
    editor_default_outlet_hint: "Gebruikt als dynamische details uitstaan. Namen komen via de integratie uit de UniFi Console.",
    editor_outlet_power_badges_text: "Vermogen op stopcontacten tonen",
    confirm_restart_action: "{action}: {target}?",
    editor_confirm_restart_actions_text: "Bevestigen v\xF3\xF3r herstarten of uit- en inschakelen",
    editor_confirm_outlet_off_text: "Bevestigen voor uitschakelen van een stopcontact",
    editor_confirm_outlet_off_hint: "Optioneel. Vraagt alleen om bevestiging bij uitschakelen.",
    editor_ups_telemetry_text: "UPS-telemetrie tonen",
    editor_ups_telemetry_hint: "Regelt het batterijoverzicht, batterij-indicatoren en UPS-metingen. Stopcontactmetingen blijven zichtbaar.",
    editor_back_panel_toggle_label: "Achterpaneel",
    editor_back_panel_toggle_text: "Achtergrond achterpaneel tonen",
    editor_back_panel_toggle_hint: "Standaard ingeschakeld. Verberg de achtergrond terwijl stopcontacten en netwerkpoorten zichtbaar blijven.",
    editor_dynamic_outlet_details_label: "Dynamische stopcontactdetails",
    editor_dynamic_outlet_details_text: "Stopcontactdetails tonen na selectie",
    editor_dynamic_outlet_details_hint: "Start zonder geselecteerd stopcontact. Klik voor status, vermogen en bediening; klik opnieuw om ze te verbergen.",
    editor_ups_layout_label: "UPS-weergave",
    editor_ups_layout_combined: "Voor- en achterpaneel",
    editor_ups_layout_hint: "Kies de gecombineerde weergave, alleen de voorkant met telemetrie of het achterpaneel met poorten en bediening.",
    ups_battery_level: "Batterijniveau",
    ups_battery_runtime: "Batterijduur",
    ups_output_power: "Uitgangsvermogen",
    ups_output_current: "Uitgangsstroom",
    ups_output_voltage: "Uitgangsspanning",
    ups_input_voltage: "Ingangsspanning",
    ups_bypass_voltage: "Bypass-spanning",
    ups_output_power_factor: "Uitgangsvermogensfactor",
    // Port detail
    link_status: "Linkstatus",
    ap_status: "AP-status",
    link_lan: "Link LAN",
    link_mesh: "Link Mesh",
    uplink: "Uplink",
    uptime: "Uptime",
    clients: "Clients",
    speed: "Snelheid",
    poe: "PoE",
    poe_power: "PoE-vermogen",
    connected: "Verbonden",
    no_link: "Geen link",
    online: "Online",
    offline: "Offline",
    // Actions
    port_disable: "Poort uitschakelen",
    port_enable: "Poort inschakelen",
    confirm_disable_port_title: "Poort uitschakelen?",
    confirm_disable_port_message: "Weet je zeker dat je {port} wilt uitschakelen?",
    confirm_yes: "Ja",
    confirm_no: "Nee",
    poe_off: "PoE uit",
    poe_on: "PoE aan",
    power_cycle: "Power Cycle",
    reboot: "Herstarten",
    led_on: "LED aan",
    led_off: "LED uit",
    // Hints
    speed_disabled: "Snelheidsentiteit uitgeschakeld \u2014 schakel in HA in om linksnelheid te tonen.",
    telemetry_unavailable_title: "Telemetrie niet beschikbaar",
    telemetry_unavailable_body: "Het geselecteerde apparaat levert de volgende telemetriegegevens niet, daarom worden deze waarden niet in de kop getoond.",
    // Editor
    editor_device_title: "Apparaat",
    editor_device_label: "UniFi-apparaat",
    editor_device_loading: "Apparaten laden uit Home Assistant\u2026",
    editor_device_select: "Apparaat selecteren\u2026",
    editor_name_toggle_label: "Weergavenaam",
    editor_name_toggle_text: "Weergavenaam tonen in de kaartkop",
    editor_name_toggle_hint: "Standaard ingeschakeld. Indien uitgeschakeld, wordt alleen de model-/firmwareregel getoond.",
    editor_name_label: "Tekst voor de weergavenaam",
    editor_name_hint: "Optioneel \u2014 wordt automatisch bijgewerkt bij het wisselen van apparaat zolang je hem niet handmatig hebt aangepast",
    editor_header_label: "Kop",
    editor_font_scale: "Lettergrootte",
    editor_reset_font_scale: "Lettergrootte herstellen",
    editor_use_theme_font: "Lettertype van het thema gebruiken",
    editor_show_header_text: "Model en firmware tonen",
    editor_show_header_button_text: "Kopknoppen en poortbadge tonen",
    editor_show_panel_label_text: "Frontpaneellabel tonen",
    editor_show_uplink_metrics_text: "Uplinksnelheden en MLO-links tonen",
    editor_show_speedtest_text: "Speedtestresultaten tonen",
    editor_telemetry_toggle_label: "Headertelemetrie",
    editor_telemetry_toggle_text: "Telemetriegegevens in de kaartkop tonen",
    editor_telemetry_toggle_hint: "Standaard ingeschakeld. Uitschakelen verbergt CPU-, geheugen- en temperatuurregels in de kop.",
    editor_panel_toggle_label: "Frontpaneel",
    editor_panel_toggle_text: "Hardware-frontpaneel tonen",
    editor_panel_toggle_hint: "Standaard ingeschakeld. Uitschakelen verbergt de visuele poortweergave.",
    editor_dynamic_port_details_label: "Dynamische poortdetails",
    editor_dynamic_port_details_text: "Poortdetails tonen na selectie",
    editor_dynamic_port_details_hint: "Start zonder geselecteerde poort. Klik op een poort voor details en klik opnieuw om ze te verbergen.",
    editor_default_uplink_port_label: "Initi\xEBle uplinkpoort",
    editor_default_uplink_port_legacy: "Bestaand gedrag (eerste poort)",
    editor_default_uplink_port_auto: "Automatisch (actieve uplink)",
    editor_default_uplink_port_hint: "Optioneel. Automatische en handmatige keuzes gebruiken alleen de aangewezen uplinkpoorten van het apparaat.",
    editor_default_port_label: "Initi\xEBle poort",
    editor_default_port_auto: "Automatisch (actieve poort)",
    editor_default_port_hint: "Optioneel. Automatische en handmatige keuzes gebruiken de poorten van de ge\xEFntegreerde switch.",
    editor_ports_per_row_label: "Poorten per rij (optioneel)",
    editor_ports_per_row_hint: "Alleen voor switches. Leeg laten voor automatische layout of een getal instellen (bijv. 4, 6, 8, 12).",
    editor_force_sequential_ports_label: "Opeenvolgende poorten forceren",
    editor_force_sequential_ports_hint: "Schakelt odd/even-poortindeling uit en houdt poorten in natuurlijke volgorde.",
    editor_edit_special_ports_toggle: "Speciale poorten bewerken",
    editor_edit_special_ports_toggle_hint: "Inschakelen om WAN/WAN2-selectie te tonen en te bepalen welke poorten in de bovenste speciale rij staan.",
    editor_custom_special_ports_label: "Speciale poorten (bovenste rij)",
    editor_custom_special_ports_hint: "Klik om poorten in de bovenste speciale rij te wisselen. Niet-geselecteerde poorten gaan naar het normale raster.",
    editor_trust_link_speed_ports_label: "Vertrouw 10 Mbit/s-linksnelheid op poorten",
    editor_trust_link_speed_ports_hint: "Selecteer alleen poorten met een echte 10 Mbit/s-verbinding. Dit schakelt de beveiliging tegen foutief gemelde links voor de geselecteerde poort uit.",
    editor_port_led_blink_label: "Animatie van poortlink-leds",
    editor_port_led_blink_text: "Link-leds van verbonden poorten laten knipperen",
    editor_port_led_blink_rj45_text: "RJ45-link-leds laten knipperen",
    editor_port_led_blink_sfp_text: "SFP-link-leds laten knipperen",
    editor_port_led_blink_speed_label: "Knippersnelheid (1\u201310 per seconde)",
    editor_port_led_blink_hint: "Alleen een optioneel visueel effect. Poortstatus, verkeersdetectie en bediening blijven ongewijzigd.",
    editor_port_size_label: "Poortgrootte",
    editor_port_size_hint: "Schaalt de poortgrootte op het frontpaneel voor switches en gateways.",
    editor_ap_scale_label: "AP-grootte",
    editor_ap_scale_hint: "Schaalt de AP-apparaatgrootte in AP-kaartmodus.",
    editor_device_layout_label: "Apparaatindeling",
    editor_device_layout_combined: "Switch/Gateway- en AP-indeling",
    editor_device_layout_network: "Alleen Switch/Gateway",
    editor_device_layout_ap: "Alleen AP",
    editor_device_layout_hint: "Voor ge\xEFntegreerde In-Wall-apparaten. De gecombineerde indeling is standaard.",
    editor_integrated_ports_toggle_label: "Ge\xEFntegreerde poorten",
    editor_integrated_ports_toggle_text: "Ge\xEFntegreerde switchpoorten weergeven",
    editor_integrated_ports_toggle_hint: "Voor compatibele In-Wall-accesspoints. Schakel dit uit voor de klassieke AP-weergave.",
    editor_ap_compact_toggle_label: "AP-indeling",
    editor_ap_compact_toggle_text: "Compacte AP-weergave gebruiken",
    editor_ap_compact_toggle_hint: "Alleen voor access points. Toont AP-afbeelding en statusdetails naast elkaar.",
    editor_ap_compact_header_telemetry_label: "Compacte AP-header",
    editor_ap_compact_header_telemetry_text: "Telemetrie in compacte header tonen",
    editor_ap_compact_header_telemetry_hint: "Alleen zichtbaar in compacte AP-weergave. Voegt gebruik en temperatuur toe aan de header.",
    editor_no_devices: "Geen ondersteunde UniFi Network-apparaten gevonden in Home Assistant.",
    editor_hint: "Alleen apparaten uit de UniFi Network-integratie worden weergegeven.",
    editor_error: "UniFi-apparaten konden niet worden geladen.",
    // WAN / WAN2 selector
    editor_wan_port_label: "WAN-poort",
    editor_wan_port_auto: "Standaard (automatisch)",
    editor_wan_port_hint: "Selecteer welke poort als WAN wordt gebruikt. Alleen voor gateway-apparaten.",
    editor_wan_port_lan: "LAN",
    editor_wan_port_sfp: "SFP",
    editor_wan_port_sfpwan: "SFP (WAN-geschikt)",
    editor_wan2_port_label: "WAN 2-poort",
    editor_wan2_port_hint: "Optionele tweede WAN-/uplinkpoort. Zet op \u201CUitgeschakeld\u201D als die niet nodig is.",
    editor_wan2_port_none: "Uitgeschakeld",
    // Raw HA state values
    state_on: "Aan",
    state_off: "Uit",
    state_up: "Verbonden",
    state_down: "Geen link",
    state_connected: "Verbonden",
    state_disconnected: "Verbroken",
    state_true: "Verbonden",
    state_false: "Geen link",
    state_active: "Actief",
    state_pending: "In behandeling",
    state_firmware_mismatch: "Firmware komt niet overeen",
    state_upgrading: "Bijwerken",
    state_provisioning: "Provisioning",
    state_heartbeat_missed: "Heartbeat gemist",
    state_adopting: "Adopteren",
    state_deleting: "Verwijderen",
    state_inform_error: "Inform-fout",
    state_adoption_failed: "Adoptie mislukt",
    state_isolated: "Ge\xEFsoleerd",
    // Port label prefix
    port_label: "Poort",
    // Background color field (editor)
    editor_bg_label: "Achtergrondkleur (optioneel)",
    editor_bg_hint: "Standaard: var(--card-background-color)",
    editor_bg_opacity_label: "Kaarttransparantie",
    editor_bg_opacity_hint: "0% = volledig transparant, 100% = volledig ondoorzichtig",
    editor_colors_open: "Weergave aanpassen",
    editor_colors_open_hint: "Bekijk een voorbeeld van lettertypen, kleuren en achtergronddekking.",
    editor_colors_back: "Terug naar editor",
    editor_colors_apply: "Wijzigingen toepassen",
    editor_colors_step_hint: "Tip: Klik op een onderdeel om de kleurkiezer te openen.",
    editor_colors_reset_slot: "Deze kleur resetten",
    editor_colors_reset_all: "Alle kleuren resetten",
    editor_colors_done: "Klaar",
    editor_colors_alpha_label: "Alpha",
    editor_colors_default_value: "Standaard",
    editor_color_slot_background: "Achtergrond",
    editor_color_slot_title: "Titel",
    editor_color_slot_telemetry: "Telemetrie",
    editor_color_slot_label: "Labels",
    editor_color_slot_value: "Waarden",
    editor_color_slot_meta: "Model/Firmware",
    editor_color_slot_port_label: "Poortlabels",
    editor_color_slot_special_port_label: "Speciale poortlabels",
    editor_color_slot_ap_ring: "AP buitenring",
    editor_color_slot_ap_inner: "AP binnencirkel",
    editor_color_slot_ap_color: "AP kleur",
    editor_color_slot_ap_led: "AP LED fallback",
    editor_ap_led_color_disabled_hint: "Uitgeschakeld omdat RGB-ledbediening beschikbaar is.",
    editor_color_slot_button: "Knopachtergrond",
    editor_color_slot_button_text: "Knoptekst/-icoon",
    editor_color_slot_button_secondary: "Achtergrond secundaire knop",
    editor_color_slot_button_secondary_text: "Tekst/icoon secundaire knop",
    editor_color_slot_button_border: "Knoprand",
    editor_button_theme_style_label: "Themakleuren voor knoppen gebruiken",
    editor_button_theme_style_hint: "Gebruik Home Assistant-themavariabelen voor knopachtergrond en tekst-/icoonkleuren.",
    editor_button_default_color_label: "Standaard knopkleuren gebruiken",
    editor_button_default_color_hint: "Als themakleuren uit staan, behoudt de kaart de ingebouwde knopkleuren tenzij aangepaste kleuren zijn ingeschakeld.",
    // Entity warning
    warning_checking: "Geselecteerd apparaat controleren op uitgeschakelde of verborgen UniFi-entiteiten\u2026",
    warning_title: "Uitgeschakelde of verborgen UniFi-entiteiten gedetecteerd",
    warning_body: "Het geselecteerde apparaat heeft relevante UniFi-entiteiten die momenteel uitgeschakeld of verborgen zijn. Dit kan leiden tot ontbrekende bediening, onvolledige telemetrie of een onjuiste poortstatus in de kaart.",
    warning_status: "Samenvatting: {disabled} uitgeschakeld, {hidden} verborgen.",
    warning_check_in: "Controleer in Home Assistant onder:",
    warning_ha_path: "Instellingen \u2192 Apparaten &amp; Diensten \u2192 UniFi \u2192 Apparaten / Entiteiten",
    warning_entity_port_switch: "poortschakelaar-entiteiten",
    warning_entity_poe_switch: "PoE-schakelaar-entiteiten",
    warning_entity_poe_power: "PoE-vermogenssensoren",
    warning_entity_link_speed: "linksnelheidssensoren",
    warning_entity_rx_tx: "RX/TX-sensoren",
    warning_entity_power_cycle: "power cycle-knoppen",
    warning_entity_link: "link-entiteiten",
    warning_entity_header_cpu: "CPU-sensoren in de header",
    warning_entity_header_memory: "geheugensensoren in de header",
    warning_entity_header_cpu_temperature: "CPU-temperatuursensoren in de header",
    warning_entity_header_temperature: "temperatuursensoren in de header",
    type_switch: "Switch",
    type_gateway: "Gateway",
    type_access_point: "Access Point",
    type_ups: "UPS"
  },
  fr: {
    // Card states
    select_device: "Veuillez s\xE9lectionner un appareil UniFi dans l'\xE9diteur de carte.",
    loading: "Chargement des donn\xE9es\u2026",
    no_data: "Aucune donn\xE9e disponible.",
    no_ports: "Aucun port d\xE9tect\xE9.",
    // Front panel
    front_panel: "Panneau avant",
    cpu_utilization: "Utilisation CPU",
    cpu_temperature: "Temp\xE9rature CPU",
    memory_utilization: "Utilisation m\xE9moire",
    temperature: "Temp\xE9rature",
    ups_telemetry: "T\xE9l\xE9m\xE9trie de l\u2019onduleur",
    power_telemetry: "T\xE9l\xE9m\xE9trie SmartPower",
    power_load: "Charge AC",
    power_diagnostics: "Diagnostic SmartPower et prises",
    power_preview: "Aper\xE7u : mesures et commandes SmartPower simul\xE9es.",
    editor_power_telemetry_text: "Afficher les mesures de puissance de l\u2019appareil",
    editor_power_telemetry_hint: "Affiche la consommation AC, la puissance disponible et la charge disponibles. Les mesures des prises restent visibles.",
    editor_power_panel_text: "Afficher le fond du panneau des prises",
    ups_outlets: "Prises",
    back_panel: "Panneau arri\xE8re",
    ups_outlet_status: "\xC9tat de la prise",
    ups_outlet_turn_on: "Activer la prise",
    ups_outlet_turn_off: "D\xE9sactiver la prise",
    ups_outlet_power: "Puissance de la prise",
    ups_outlet_preview: "Aper\xE7u : commandes et mesures des prises simul\xE9es.",
    ups_load: "Charge de l\u2019onduleur",
    ups_power_budget: "Puissance CA disponible",
    ups_power_consumption: "Consommation CA totale",
    ups_outlet_count: "{on} prises sur {total} actives",
    ups_outlet_unknown_count: "{count} prises sans \xE9tat de commutation disponible",
    ups_outlet_switching: "Commutation\u2026",
    ups_outlet_action_failed: "La prise n\u2019a pas pu \xEAtre commut\xE9e. R\xE9essayez.",
    ups_outlet_no_confirmation: "Aucun nouvel \xE9tat re\xE7u. V\xE9rifiez l\u2019appareil avant de r\xE9essayer.",
    ups_confirm_outlet_off: "D\xE9sactiver la prise \xAB {outlet} \xBB ?",
    ups_preview: "Aper\xE7u : mesures et commandes de l\u2019onduleur simul\xE9es.",
    ups_diagnostics: "Diagnostic de l\u2019onduleur et des prises",
    ups_diagnostics_disabled: "Entit\xE9s d\xE9sactiv\xE9es",
    ups_diagnostics_unavailable: "Actuellement indisponibles",
    ups_diagnostics_not_exposed: "Non expos\xE9es par l\u2019int\xE9gration",
    ups_diagnostics_not_exposed_hint: "L\u2019absence d\u2019entit\xE9 ne permet pas de savoir si le mat\xE9riel prend en charge une fonction. V\xE9rifiez les entit\xE9s de l\u2019appareil dans Home Assistant.",
    ups_outlet_control: "Commande de la prise",
    editor_default_outlet_label: "Prise s\xE9lectionn\xE9e au d\xE9part",
    editor_default_outlet_first: "Premi\xE8re prise disponible",
    editor_default_outlet_hint: "Utilis\xE9e lorsque les d\xE9tails dynamiques sont d\xE9sactiv\xE9s. Les noms proviennent de la console UniFi via l\u2019int\xE9gration.",
    editor_outlet_power_badges_text: "Afficher la puissance sur les prises",
    confirm_restart_action: "{action} \xAB {target} \xBB ?",
    editor_confirm_restart_actions_text: "Confirmer avant un red\xE9marrage ou un red\xE9marrage PoE",
    editor_confirm_outlet_off_text: "Confirmer avant de d\xE9sactiver une prise",
    editor_confirm_outlet_off_hint: "Facultatif. Demande confirmation uniquement lors de la d\xE9sactivation.",
    editor_ups_telemetry_text: "Afficher la t\xE9l\xE9m\xE9trie de l\u2019onduleur",
    editor_ups_telemetry_hint: "Contr\xF4le le r\xE9sum\xE9 de batterie, ses indicateurs et les mesures de l\u2019onduleur. Les mesures des prises restent visibles.",
    editor_back_panel_toggle_label: "Panneau arri\xE8re",
    editor_back_panel_toggle_text: "Afficher le fond du panneau arri\xE8re",
    editor_back_panel_toggle_hint: "Activ\xE9 par d\xE9faut. Masquez le fond tout en gardant les prises et ports r\xE9seau visibles.",
    editor_dynamic_outlet_details_label: "D\xE9tails dynamiques des prises",
    editor_dynamic_outlet_details_text: "Afficher les d\xE9tails de la prise s\xE9lectionn\xE9e",
    editor_dynamic_outlet_details_hint: "Aucune prise s\xE9lectionn\xE9e au d\xE9part. Cliquez pour afficher \xE9tat, puissance et commandes ; cliquez \xE0 nouveau pour les masquer.",
    editor_ups_layout_label: "Vue de l\u2019onduleur",
    editor_ups_layout_combined: "Panneaux avant et arri\xE8re",
    editor_ups_layout_hint: "Choisissez la vue combin\xE9e, uniquement la face avant avec la t\xE9l\xE9m\xE9trie, ou le panneau arri\xE8re avec les ports et commandes.",
    ups_battery_level: "Niveau de batterie",
    ups_battery_runtime: "Autonomie de la batterie",
    ups_output_power: "Puissance de sortie",
    ups_output_current: "Courant de sortie",
    ups_output_voltage: "Tension de sortie",
    ups_input_voltage: "Tension d\u2019entr\xE9e",
    ups_bypass_voltage: "Tension de d\xE9rivation",
    ups_output_power_factor: "Facteur de puissance de sortie",
    // Port detail
    link_status: "\xC9tat du lien",
    ap_status: "Statut AP",
    link_lan: "Lien LAN",
    link_mesh: "Lien Mesh",
    uplink: "Uplink",
    uptime: "Disponibilit\xE9",
    clients: "Clients",
    speed: "Vitesse",
    poe: "PoE",
    poe_power: "Puissance PoE",
    connected: "Connect\xE9",
    no_link: "Pas de lien",
    online: "En ligne",
    offline: "Hors ligne",
    // Actions
    port_disable: "D\xE9sactiver le port",
    port_enable: "Activer le port",
    confirm_disable_port_title: "D\xE9sactiver le port ?",
    confirm_disable_port_message: "Voulez-vous vraiment d\xE9sactiver {port} ?",
    confirm_yes: "Oui",
    confirm_no: "Non",
    poe_off: "PoE d\xE9sactiv\xE9",
    poe_on: "PoE activ\xE9",
    power_cycle: "Red\xE9marrage PoE",
    reboot: "Red\xE9marrer",
    led_on: "LED activ\xE9e",
    led_off: "LED d\xE9sactiv\xE9e",
    // Hints
    speed_disabled: "Entit\xE9 de vitesse d\xE9sactiv\xE9e \u2014 activez-la dans HA pour afficher la vitesse.",
    telemetry_unavailable_title: "T\xE9l\xE9m\xE9trie non disponible",
    telemetry_unavailable_body: "L'appareil s\xE9lectionn\xE9 ne fournit pas les donn\xE9es de t\xE9l\xE9m\xE9trie suivantes ; ces valeurs ne sont donc pas affich\xE9es dans l'en-t\xEAte.",
    // Editor
    editor_device_title: "Appareil",
    editor_device_label: "Appareil UniFi",
    editor_device_loading: "Chargement des appareils\u2026",
    editor_device_select: "S\xE9lectionner un appareil\u2026",
    editor_name_toggle_label: "Nom affich\xE9",
    editor_name_toggle_text: "Afficher le nom dans l\u2019en-t\xEAte de la carte",
    editor_name_toggle_hint: "Activ\xE9 par d\xE9faut. Si d\xE9sactiv\xE9, seule la ligne mod\xE8le/firmware est affich\xE9e.",
    editor_name_label: "Nom d'affichage",
    editor_name_hint: "Optionnel \u2014 par d\xE9faut le nom de l'appareil",
    editor_header_label: "En-t\xEAte",
    editor_font_scale: "Taille du texte",
    editor_reset_font_scale: "R\xE9initialiser la taille du texte",
    editor_use_theme_font: "Utiliser la police du th\xE8me",
    editor_show_header_text: "Afficher le mod\xE8le et le firmware",
    editor_show_header_button_text: "Afficher les boutons et le compteur de ports",
    editor_show_panel_label_text: "Afficher le libell\xE9 du panneau avant",
    editor_show_uplink_metrics_text: "Afficher les d\xE9bits de liaison montante et les liens MLO",
    editor_show_speedtest_text: "Afficher les r\xE9sultats du test de d\xE9bit",
    editor_telemetry_toggle_label: "T\xE9l\xE9m\xE9trie d\u2019en-t\xEAte",
    editor_telemetry_toggle_text: "Afficher les donn\xE9es de t\xE9l\xE9m\xE9trie dans l\u2019en-t\xEAte",
    editor_telemetry_toggle_hint: "Activ\xE9 par d\xE9faut. D\xE9sactivez pour masquer les lignes CPU, m\xE9moire et temp\xE9rature dans l\u2019en-t\xEAte.",
    editor_panel_toggle_label: "Panneau avant",
    editor_panel_toggle_text: "Afficher la vue mat\xE9rielle du panneau avant",
    editor_panel_toggle_hint: "Activ\xE9 par d\xE9faut. D\xE9sactivez pour masquer la vue visuelle des ports.",
    editor_dynamic_port_details_label: "D\xE9tails de port dynamiques",
    editor_dynamic_port_details_text: "Afficher les d\xE9tails \xE0 la s\xE9lection",
    editor_dynamic_port_details_hint: "D\xE9marre sans port s\xE9lectionn\xE9. Cliquez sur un port pour afficher ses d\xE9tails, puis \xE0 nouveau pour les masquer.",
    editor_default_uplink_port_label: "Port uplink initial",
    editor_default_uplink_port_legacy: "Comportement existant (premier port)",
    editor_default_uplink_port_auto: "Automatique (uplink actif)",
    editor_default_uplink_port_hint: "Facultatif. Les choix automatiques et manuels utilisent uniquement les ports uplink d\xE9sign\xE9s de l\u2019appareil.",
    editor_default_port_label: "Port initial",
    editor_default_port_auto: "Automatique (port actif)",
    editor_default_port_hint: "Facultatif. Les choix automatiques et manuels utilisent les ports du switch int\xE9gr\xE9.",
    editor_ports_per_row_label: "Ports par ligne (optionnel)",
    editor_ports_per_row_hint: "Uniquement pour les switches. Laissez vide pour la mise en page automatique ou d\xE9finissez un nombre (ex. 4, 6, 8, 12).",
    editor_force_sequential_ports_label: "Forcer l\u2019ordre s\xE9quentiel des ports",
    editor_force_sequential_ports_hint: "D\xE9sactive l\u2019affichage impair/pair et conserve l\u2019ordre num\xE9rique naturel des ports.",
    editor_edit_special_ports_toggle: "Modifier les ports sp\xE9ciaux",
    editor_edit_special_ports_toggle_hint: "Activez pour afficher les s\xE9lecteurs WAN/WAN2 et choisir quels ports apparaissent dans la ligne sp\xE9ciale sup\xE9rieure.",
    editor_custom_special_ports_label: "Ports sp\xE9ciaux (ligne du haut)",
    editor_custom_special_ports_hint: "Cliquez pour basculer les ports de la ligne sp\xE9ciale sup\xE9rieure. Les ports non s\xE9lectionn\xE9s passent dans la grille normale.",
    editor_trust_link_speed_ports_label: "Faire confiance au d\xE9bit de liaison 10 Mbit/s",
    editor_trust_link_speed_ports_hint: "S\xE9lectionnez uniquement les ports avec une v\xE9ritable connexion \xE0 10 Mbit/s. Cela d\xE9sactive la protection contre les liaisons signal\xE9es \xE0 tort pour le port s\xE9lectionn\xE9.",
    editor_port_led_blink_label: "Animation des voyants de liaison des ports",
    editor_port_led_blink_text: "Faire clignoter les voyants des ports connect\xE9s",
    editor_port_led_blink_rj45_text: "Faire clignoter les voyants de liaison RJ45",
    editor_port_led_blink_sfp_text: "Faire clignoter les voyants de liaison SFP",
    editor_port_led_blink_speed_label: "Fr\xE9quence de clignotement (1\u201310 par seconde)",
    editor_port_led_blink_hint: "Effet visuel facultatif uniquement. L\u2019\xE9tat des ports, la d\xE9tection du trafic et les commandes restent inchang\xE9s.",
    editor_port_size_label: "Taille des ports",
    editor_port_size_hint: "Ajuste la taille des ports du panneau avant pour switches/passerelles.",
    editor_ap_scale_label: "Taille AP",
    editor_ap_scale_hint: "Ajuste la taille de l\u2019appareil AP en mode carte AP.",
    editor_device_layout_label: "Disposition de l\u2019appareil",
    editor_device_layout_combined: "Disposition Switch/Gateway et AP",
    editor_device_layout_network: "Switch/Gateway uniquement",
    editor_device_layout_ap: "AP uniquement",
    editor_device_layout_hint: "Pour les appareils In-Wall int\xE9gr\xE9s. La disposition combin\xE9e est utilis\xE9e par d\xE9faut.",
    editor_integrated_ports_toggle_label: "Ports int\xE9gr\xE9s",
    editor_integrated_ports_toggle_text: "Afficher les ports du commutateur int\xE9gr\xE9",
    editor_integrated_ports_toggle_hint: "Pour les points d\u2019acc\xE8s In-Wall compatibles. D\xE9sactivez cette option pour l\u2019affichage AP classique.",
    editor_ap_compact_toggle_label: "Disposition AP",
    editor_ap_compact_toggle_text: "Utiliser la vue AP compacte",
    editor_ap_compact_toggle_hint: "Uniquement pour les points d\u2019acc\xE8s. Affiche l\u2019image AP et les d\xE9tails d\u2019\xE9tat c\xF4te \xE0 c\xF4te.",
    editor_ap_compact_header_telemetry_label: "En-t\xEAte AP compact",
    editor_ap_compact_header_telemetry_text: "Afficher la t\xE9l\xE9m\xE9trie dans l\u2019en-t\xEAte compact",
    editor_ap_compact_header_telemetry_hint: "Visible uniquement en vue AP compacte. Ajoute l\u2019utilisation et la temp\xE9rature dans l\u2019en-t\xEAte.",
    editor_no_devices: "Aucun appareil UniFi Network pris en charge trouv\xE9 dans Home Assistant.",
    editor_hint: "Seuls les appareils de l'int\xE9gration UniFi Network sont affich\xE9s.",
    editor_error: "Impossible de charger les appareils UniFi.",
    // WAN / WAN2 selector
    editor_wan_port_label: "Port WAN",
    editor_wan_port_auto: "Par d\xE9faut (automatique)",
    editor_wan_port_hint: "S\xE9lectionnez le port utilis\xE9 comme WAN. Uniquement pour les passerelles.",
    editor_wan_port_lan: "LAN",
    editor_wan_port_sfp: "SFP",
    editor_wan_port_sfpwan: "SFP (compatible WAN)",
    editor_wan2_port_label: "Port WAN 2",
    editor_wan2_port_hint: "Second port WAN/uplink optionnel. R\xE9glez sur \xAB D\xE9sactiv\xE9 \xBB si inutile.",
    editor_wan2_port_none: "D\xE9sactiv\xE9",
    // Raw HA state values
    state_on: "Activ\xE9",
    state_off: "D\xE9sactiv\xE9",
    state_up: "Connect\xE9",
    state_down: "Pas de lien",
    state_connected: "Connect\xE9",
    state_disconnected: "D\xE9connect\xE9",
    state_true: "Connect\xE9",
    state_false: "Pas de lien",
    state_active: "Actif",
    state_pending: "En attente",
    state_firmware_mismatch: "Incompatibilit\xE9 firmware",
    state_upgrading: "Mise \xE0 niveau",
    state_provisioning: "Provisionnement",
    state_heartbeat_missed: "Heartbeat manqu\xE9",
    state_adopting: "Adoption en cours",
    state_deleting: "Suppression en cours",
    state_inform_error: "Erreur inform",
    state_adoption_failed: "\xC9chec de l\u2019adoption",
    state_isolated: "Isol\xE9",
    // Port label prefix
    port_label: "Port",
    // Background color field (editor)
    editor_bg_label: "Couleur de fond (optionnel)",
    editor_bg_hint: "D\xE9faut : var(--card-background-color)",
    editor_bg_opacity_label: "Transparence de la carte",
    editor_bg_opacity_hint: "0 % = enti\xE8rement transparent, 100 % = enti\xE8rement opaque",
    editor_colors_open: "Personnaliser l\u2019apparence",
    editor_colors_open_hint: "Pr\xE9visualisez la police, les couleurs et l\u2019opacit\xE9 du fond.",
    editor_colors_back: "Retour \xE0 l\u2019\xE9diteur",
    editor_colors_apply: "Appliquer les modifications",
    editor_colors_step_hint: "Astuce : cliquez sur une zone pour ouvrir le s\xE9lecteur.",
    editor_colors_reset_slot: "R\xE9initialiser cette couleur",
    editor_colors_reset_all: "R\xE9initialiser toutes les couleurs",
    editor_colors_done: "Termin\xE9",
    editor_colors_alpha_label: "Alpha",
    editor_colors_default_value: "Par d\xE9faut",
    editor_color_slot_background: "Arri\xE8re-plan",
    editor_color_slot_title: "Titre",
    editor_color_slot_telemetry: "T\xE9l\xE9m\xE9trie",
    editor_color_slot_label: "Libell\xE9s",
    editor_color_slot_value: "Valeurs",
    editor_color_slot_meta: "Mod\xE8le/Firmware",
    editor_color_slot_port_label: "\xC9tiquettes de port",
    editor_color_slot_special_port_label: "\xC9tiquette port sp\xE9cial",
    editor_color_slot_ap_ring: "Anneau externe AP",
    editor_color_slot_ap_inner: "Cercle interne AP",
    editor_color_slot_ap_color: "Couleur AP",
    editor_color_slot_ap_led: "LED AP (secours)",
    editor_ap_led_color_disabled_hint: "D\xE9sactiv\xE9 car le contr\xF4le LED RGB est disponible.",
    editor_color_slot_button: "Arri\xE8re-plan du bouton",
    editor_color_slot_button_text: "Texte/ic\xF4ne du bouton",
    editor_color_slot_button_secondary: "Arri\xE8re-plan du bouton secondaire",
    editor_color_slot_button_secondary_text: "Texte/ic\xF4ne du bouton secondaire",
    editor_color_slot_button_border: "Bordure du bouton",
    editor_button_theme_style_label: "Utiliser les couleurs de bouton du th\xE8me",
    editor_button_theme_style_hint: "Utilise les variables du th\xE8me Home Assistant pour l\u2019arri\xE8re-plan et les couleurs du texte/de l\u2019ic\xF4ne des boutons.",
    editor_button_default_color_label: "Utiliser les couleurs de bouton par d\xE9faut",
    editor_button_default_color_hint: "Lorsque les couleurs du th\xE8me sont d\xE9sactiv\xE9es, conserve les couleurs int\xE9gr\xE9es des boutons sauf si les couleurs personnalis\xE9es sont activ\xE9es.",
    // Entity warning
    warning_checking: "V\xE9rification des entit\xE9s UniFi d\xE9sactiv\xE9es ou masqu\xE9es pour l'appareil s\xE9lectionn\xE9\u2026",
    warning_title: "Entit\xE9s UniFi d\xE9sactiv\xE9es ou masqu\xE9es d\xE9tect\xE9es",
    warning_body: "L'appareil s\xE9lectionn\xE9 poss\xE8de des entit\xE9s UniFi pertinentes actuellement d\xE9sactiv\xE9es ou masqu\xE9es. Cela peut entra\xEEner des commandes manquantes, une t\xE9l\xE9m\xE9trie incompl\xE8te ou un \xE9tat de port incorrect dans la carte.",
    warning_status: "R\xE9sum\xE9 : {disabled} d\xE9sactiv\xE9e(s), {hidden} masqu\xE9e(s).",
    warning_check_in: "V\xE9rifier dans Home Assistant sous :",
    warning_ha_path: "Param\xE8tres \u2192 Appareils &amp; Services \u2192 UniFi \u2192 Appareils / Entit\xE9s",
    warning_entity_port_switch: "entit\xE9s de commutateur de port",
    warning_entity_poe_switch: "entit\xE9s de commutateur PoE",
    warning_entity_poe_power: "capteurs de puissance PoE",
    warning_entity_link_speed: "capteurs de vitesse de lien",
    warning_entity_rx_tx: "capteurs RX/TX",
    warning_entity_power_cycle: "boutons de red\xE9marrage PoE",
    warning_entity_link: "entit\xE9s de lien",
    warning_entity_header_cpu: "capteurs CPU d\u2019en-t\xEAte",
    warning_entity_header_memory: "capteurs m\xE9moire d\u2019en-t\xEAte",
    warning_entity_header_cpu_temperature: "capteurs de temp\xE9rature CPU d\u2019en-t\xEAte",
    warning_entity_header_temperature: "capteurs de temp\xE9rature d\u2019en-t\xEAte",
    type_switch: "Switch",
    type_gateway: "Passerelle",
    type_access_point: "Point d\u2019acc\xE8s",
    type_ups: "Onduleur"
  },
  es: {
    // Card states
    select_device: "Selecciona un dispositivo UniFi en el editor de tarjetas.",
    loading: "Cargando datos del dispositivo\u2026",
    no_data: "No hay datos del dispositivo.",
    no_ports: "No se detectaron puertos.",
    // Front panel
    front_panel: "Panel frontal",
    cpu_utilization: "Uso de CPU",
    cpu_temperature: "Temperatura de CPU",
    memory_utilization: "Uso de memoria",
    temperature: "Temperatura",
    ups_telemetry: "Telemetr\xEDa del UPS",
    power_telemetry: "Telemetr\xEDa SmartPower",
    power_load: "Carga de CA",
    power_diagnostics: "Diagn\xF3stico de SmartPower y tomas",
    power_preview: "Vista previa: las mediciones y los controles SmartPower son simulados.",
    editor_power_telemetry_text: "Mostrar mediciones de potencia del dispositivo",
    editor_power_telemetry_hint: "Muestra el consumo de CA, la potencia disponible y la carga cuando est\xE1n disponibles. Las mediciones de las tomas siguen visibles.",
    editor_power_panel_text: "Mostrar fondo del panel de tomas",
    ups_outlets: "Tomas",
    back_panel: "Panel trasero",
    ups_outlet_status: "Estado de la toma",
    ups_outlet_turn_on: "Encender la toma",
    ups_outlet_turn_off: "Apagar la toma",
    ups_outlet_power: "Potencia de la toma",
    ups_outlet_preview: "Vista previa: controles y lecturas de las tomas simulados.",
    ups_load: "Carga del SAI",
    ups_power_budget: "Potencia CA disponible",
    ups_power_consumption: "Consumo CA total",
    ups_outlet_count: "{on} de {total} tomas encendidas",
    ups_outlet_unknown_count: "{count} tomas sin estado de conmutaci\xF3n disponible",
    ups_outlet_switching: "Conmutando\u2026",
    ups_outlet_action_failed: "No se pudo conmutar la toma. Int\xE9ntelo de nuevo.",
    ups_outlet_no_confirmation: "No se recibi\xF3 un estado actualizado. Compruebe el dispositivo antes de reintentar.",
    ups_confirm_outlet_off: "\xBFApagar la toma \xAB{outlet}\xBB?",
    ups_preview: "Vista previa: lecturas y controles del SAI simulados.",
    ups_diagnostics: "Diagn\xF3stico del SAI y las tomas",
    ups_diagnostics_disabled: "Entidades desactivadas",
    ups_diagnostics_unavailable: "Actualmente no disponibles",
    ups_diagnostics_not_exposed: "No expuestas por la integraci\xF3n",
    ups_diagnostics_not_exposed_hint: "La ausencia de entidades no indica si el hardware admite una funci\xF3n. Compruebe las entidades del dispositivo en Home Assistant.",
    ups_outlet_control: "Control de la toma",
    editor_default_outlet_label: "Toma seleccionada inicialmente",
    editor_default_outlet_first: "Primera toma disponible",
    editor_default_outlet_hint: "Se usa con los detalles din\xE1micos desactivados. Los nombres proceden de la consola UniFi a trav\xE9s de la integraci\xF3n.",
    editor_outlet_power_badges_text: "Mostrar potencia en las tomas",
    confirm_restart_action: "\xBF{action}: {target}?",
    editor_confirm_restart_actions_text: "Confirmar antes de reiniciar o apagar y volver a encender",
    editor_confirm_outlet_off_text: "Confirmar antes de apagar una toma",
    editor_confirm_outlet_off_hint: "Opcional. Solo solicita confirmaci\xF3n al apagar.",
    editor_ups_telemetry_text: "Mostrar telemetr\xEDa del SAI",
    editor_ups_telemetry_hint: "Controla el resumen de bater\xEDa, sus indicadores y las lecturas del SAI. Las lecturas de las tomas siguen visibles.",
    editor_back_panel_toggle_label: "Panel trasero",
    editor_back_panel_toggle_text: "Mostrar fondo del panel trasero",
    editor_back_panel_toggle_hint: "Activado por defecto. Oculte el fondo y mantenga visibles las tomas y los puertos de red.",
    editor_dynamic_outlet_details_label: "Detalles din\xE1micos de las tomas",
    editor_dynamic_outlet_details_text: "Mostrar detalles al seleccionar una toma",
    editor_dynamic_outlet_details_hint: "Comienza sin toma seleccionada. Pulse para ver estado, potencia y controles; pulse de nuevo para ocultarlos.",
    editor_ups_layout_label: "Vista del UPS",
    editor_ups_layout_combined: "Paneles frontal y trasero",
    editor_ups_layout_hint: "Elige la vista combinada, solo el frontal con telemetr\xEDa o el panel trasero con puertos y controles.",
    ups_battery_level: "Nivel de bater\xEDa",
    ups_battery_runtime: "Autonom\xEDa de la bater\xEDa",
    ups_output_power: "Potencia de salida",
    ups_output_current: "Corriente de salida",
    ups_output_voltage: "Tensi\xF3n de salida",
    ups_input_voltage: "Tensi\xF3n de entrada",
    ups_bypass_voltage: "Tensi\xF3n de bypass",
    ups_output_power_factor: "Factor de potencia de salida",
    // Port detail
    link_status: "Estado del enlace",
    ap_status: "Estado del AP",
    link_lan: "Enlace LAN",
    link_mesh: "Enlace Mesh",
    uplink: "Uplink",
    uptime: "Tiempo activo",
    clients: "Clientes",
    speed: "Velocidad",
    poe: "PoE",
    poe_power: "Potencia PoE",
    connected: "Conectado",
    no_link: "Sin enlace",
    online: "En l\xEDnea",
    offline: "Sin conexi\xF3n",
    // Actions
    port_disable: "Desactivar puerto",
    port_enable: "Activar puerto",
    confirm_disable_port_title: "\xBFDesactivar puerto?",
    confirm_disable_port_message: "\xBFSeguro que quieres desactivar {port}?",
    confirm_yes: "S\xED",
    confirm_no: "No",
    poe_off: "PoE apagado",
    poe_on: "PoE encendido",
    power_cycle: "Reinicio PoE",
    reboot: "Reiniciar",
    led_on: "LED encendido",
    led_off: "LED apagado",
    // Hints
    speed_disabled: "Entidad de velocidad deshabilitada \u2014 act\xEDvala en HA para mostrar la velocidad de enlace.",
    telemetry_unavailable_title: "Telemetr\xEDa no disponible",
    telemetry_unavailable_body: "El dispositivo seleccionado no proporciona los siguientes datos de telemetr\xEDa, por lo que estos valores no se muestran en el encabezado.",
    // Editor
    editor_device_title: "Dispositivo",
    editor_device_label: "Dispositivo UniFi",
    editor_device_loading: "Cargando dispositivos desde Home Assistant\u2026",
    editor_device_select: "Seleccionar dispositivo\u2026",
    editor_name_toggle_label: "Nombre mostrado",
    editor_name_toggle_text: "Mostrar nombre en el encabezado de la tarjeta",
    editor_name_toggle_hint: "Activado por defecto. Si se desactiva, solo se muestra la l\xEDnea de modelo/firmware.",
    editor_name_label: "Nombre para mostrar",
    editor_name_hint: "Opcional \u2014 por defecto, el nombre del dispositivo",
    editor_header_label: "Encabezado",
    editor_font_scale: "Tama\xF1o de letra",
    editor_reset_font_scale: "Restablecer tama\xF1o de letra",
    editor_use_theme_font: "Usar la fuente del tema",
    editor_show_header_text: "Mostrar modelo y firmware",
    editor_show_header_button_text: "Mostrar botones y contador de puertos",
    editor_show_panel_label_text: "Mostrar etiqueta del panel frontal",
    editor_show_uplink_metrics_text: "Mostrar velocidades de enlace ascendente y enlaces MLO",
    editor_show_speedtest_text: "Mostrar resultados de la prueba de velocidad",
    editor_telemetry_toggle_label: "Telemetr\xEDa del encabezado",
    editor_telemetry_toggle_text: "Mostrar datos de telemetr\xEDa en el encabezado",
    editor_telemetry_toggle_hint: "Activado por defecto. Desact\xEDvalo para ocultar CPU, memoria y temperatura en el encabezado.",
    editor_panel_toggle_label: "Panel frontal",
    editor_panel_toggle_text: "Mostrar vista de hardware del panel frontal",
    editor_panel_toggle_hint: "Activado por defecto. Desact\xEDvalo para ocultar la vista visual del panel.",
    editor_dynamic_port_details_label: "Detalles de puerto din\xE1micos",
    editor_dynamic_port_details_text: "Mostrar detalles al seleccionar",
    editor_dynamic_port_details_hint: "Comienza sin ning\xFAn puerto seleccionado. Haz clic en un puerto para ver sus detalles y otra vez para ocultarlos.",
    editor_default_uplink_port_label: "Puerto uplink inicial",
    editor_default_uplink_port_legacy: "Comportamiento anterior (primer puerto)",
    editor_default_uplink_port_auto: "Autom\xE1tico (uplink activo)",
    editor_default_uplink_port_hint: "Opcional. Las opciones autom\xE1ticas y manuales solo utilizan los puertos uplink designados del dispositivo.",
    editor_default_port_label: "Puerto inicial",
    editor_default_port_auto: "Autom\xE1tico (puerto activo)",
    editor_default_port_hint: "Opcional. Las opciones autom\xE1ticas y manuales utilizan los puertos del switch integrado.",
    editor_ports_per_row_label: "Puertos por fila (opcional)",
    editor_ports_per_row_hint: "Solo para switches. D\xE9jalo vac\xEDo para dise\xF1o autom\xE1tico o define un n\xFAmero (p. ej. 4, 6, 8, 12).",
    editor_force_sequential_ports_label: "Forzar puertos secuenciales",
    editor_force_sequential_ports_hint: "Desactiva la distribuci\xF3n impar/par y mantiene el orden num\xE9rico natural de puertos.",
    editor_edit_special_ports_toggle: "Editar puertos especiales",
    editor_edit_special_ports_toggle_hint: "Activa para mostrar selectores WAN/WAN2 y elegir qu\xE9 puertos aparecen en la fila especial superior.",
    editor_custom_special_ports_label: "Puertos especiales (fila superior)",
    editor_custom_special_ports_hint: "Haz clic para alternar puertos en la fila especial superior. Los no seleccionados pasan a la cuadr\xEDcula normal.",
    editor_trust_link_speed_ports_label: "Confiar en enlaces de 10 Mbit/s por puerto",
    editor_trust_link_speed_ports_hint: "Selecciona solo puertos con una conexi\xF3n real de 10 Mbit/s. Esto desactiva la protecci\xF3n contra enlaces notificados err\xF3neamente para el puerto seleccionado.",
    editor_port_led_blink_label: "Animaci\xF3n LED de enlace de puertos",
    editor_port_led_blink_text: "Hacer parpadear los LED de los puertos conectados",
    editor_port_led_blink_rj45_text: "Hacer parpadear los LED de enlace RJ45",
    editor_port_led_blink_sfp_text: "Hacer parpadear los LED de enlace SFP",
    editor_port_led_blink_speed_label: "Velocidad de parpadeo (1\u201310 por segundo)",
    editor_port_led_blink_hint: "Solo es un efecto visual opcional. El estado de los puertos, la detecci\xF3n de tr\xE1fico y los controles no cambian.",
    editor_port_size_label: "Tama\xF1o de puerto",
    editor_port_size_hint: "Ajusta el tama\xF1o de puertos del panel frontal para switches y gateways.",
    editor_ap_scale_label: "Tama\xF1o AP",
    editor_ap_scale_hint: "Escala el tama\xF1o del dispositivo AP en modo tarjeta AP.",
    editor_device_layout_label: "Dise\xF1o del dispositivo",
    editor_device_layout_combined: "Dise\xF1o Switch/Gateway y AP",
    editor_device_layout_network: "Solo Switch/Gateway",
    editor_device_layout_ap: "Solo AP",
    editor_device_layout_hint: "Para dispositivos In-Wall integrados. El dise\xF1o combinado es el predeterminado.",
    editor_integrated_ports_toggle_label: "Puertos integrados",
    editor_integrated_ports_toggle_text: "Mostrar los puertos del switch integrado",
    editor_integrated_ports_toggle_hint: "Para puntos de acceso In-Wall compatibles. Desact\xEDvalo para usar la vista cl\xE1sica solo de AP.",
    editor_ap_compact_toggle_label: "Dise\xF1o AP",
    editor_ap_compact_toggle_text: "Usar vista AP compacta",
    editor_ap_compact_toggle_hint: "Solo para puntos de acceso. Muestra la imagen del AP y los detalles de estado lado a lado.",
    editor_ap_compact_header_telemetry_label: "Encabezado AP compacto",
    editor_ap_compact_header_telemetry_text: "Mostrar telemetr\xEDa en el encabezado compacto",
    editor_ap_compact_header_telemetry_hint: "Solo visible en vista AP compacta. A\xF1ade uso y temperatura en el encabezado.",
    editor_no_devices: "No se encontraron dispositivos UniFi Network compatibles en Home Assistant.",
    editor_hint: "Solo se muestran dispositivos de la integraci\xF3n UniFi Network.",
    editor_error: "No se pudieron cargar los dispositivos UniFi.",
    // WAN / WAN2 selector
    editor_wan_port_label: "Puerto WAN",
    editor_wan_port_auto: "Predeterminado (autom\xE1tico)",
    editor_wan_port_hint: "Selecciona qu\xE9 puerto se usa como WAN. Solo para gateways.",
    editor_wan_port_lan: "LAN",
    editor_wan_port_sfp: "SFP",
    editor_wan_port_sfpwan: "SFP (compatible con WAN)",
    editor_wan2_port_label: "Puerto WAN 2",
    editor_wan2_port_hint: "Segundo puerto WAN/uplink opcional. Ponlo en \xABDeshabilitado\xBB si no se usa.",
    editor_wan2_port_none: "Deshabilitado",
    // Raw HA state values
    state_on: "Encendido",
    state_off: "Apagado",
    state_up: "Conectado",
    state_down: "Sin enlace",
    state_connected: "Conectado",
    state_disconnected: "Desconectado",
    state_true: "Conectado",
    state_false: "Sin enlace",
    state_active: "Activo",
    state_pending: "Pendiente",
    state_firmware_mismatch: "Firmware incompatible",
    state_upgrading: "Actualizando",
    state_provisioning: "Provisionando",
    state_heartbeat_missed: "Heartbeat perdido",
    state_adopting: "Adoptando",
    state_deleting: "Eliminando",
    state_inform_error: "Error de inform",
    state_adoption_failed: "Adopci\xF3n fallida",
    state_isolated: "Aislado",
    // Port label prefix
    port_label: "Puerto",
    // Background color field (editor)
    editor_bg_label: "Color de fondo (opcional)",
    editor_bg_hint: "Predeterminado: var(--card-background-color)",
    editor_bg_opacity_label: "Transparencia de la tarjeta",
    editor_bg_opacity_hint: "0% = totalmente transparente, 100% = totalmente opaco",
    editor_colors_open: "Personalizar apariencia",
    editor_colors_open_hint: "Previsualiza la fuente, los colores y la opacidad del fondo.",
    editor_colors_back: "Volver al editor",
    editor_colors_apply: "Aplicar cambios",
    editor_colors_step_hint: "Consejo: haz clic en una zona para abrir el selector de color.",
    editor_colors_reset_slot: "Restablecer este color",
    editor_colors_reset_all: "Restablecer todos los colores",
    editor_colors_done: "Listo",
    editor_colors_alpha_label: "Alfa",
    editor_colors_default_value: "Predeterminado",
    editor_color_slot_background: "Fondo",
    editor_color_slot_title: "T\xEDtulo",
    editor_color_slot_telemetry: "Telemetr\xEDa",
    editor_color_slot_label: "Etiquetas",
    editor_color_slot_value: "Valores",
    editor_color_slot_meta: "Modelo/Firmware",
    editor_color_slot_port_label: "Etiquetas de puerto",
    editor_color_slot_special_port_label: "Etiqueta de puerto especial",
    editor_color_slot_ap_ring: "Anillo exterior AP",
    editor_color_slot_ap_inner: "C\xEDrculo interior AP",
    editor_color_slot_ap_color: "Color AP",
    editor_color_slot_ap_led: "LED AP (respaldo)",
    editor_ap_led_color_disabled_hint: "Desactivado porque hay control RGB LED disponible.",
    editor_color_slot_button: "Fondo del bot\xF3n",
    editor_color_slot_button_text: "Texto/icono del bot\xF3n",
    editor_color_slot_button_secondary: "Fondo del bot\xF3n secundario",
    editor_color_slot_button_secondary_text: "Texto/icono del bot\xF3n secundario",
    editor_color_slot_button_border: "Borde del bot\xF3n",
    editor_button_theme_style_label: "Usar colores de bot\xF3n del tema",
    editor_button_theme_style_hint: "Usa variables del tema de Home Assistant para el fondo y los colores de texto/icono de los botones.",
    editor_button_default_color_label: "Usar colores de bot\xF3n predeterminados",
    editor_button_default_color_hint: "Cuando los colores del tema est\xE1n desactivados, mantiene los colores integrados de los botones salvo que est\xE9n activados los colores personalizados.",
    // Entity warning
    warning_checking: "Comprobando entidades UniFi deshabilitadas u ocultas en el dispositivo seleccionado\u2026",
    warning_title: "Se detectaron entidades UniFi deshabilitadas u ocultas",
    warning_body: "El dispositivo seleccionado tiene entidades UniFi relevantes que est\xE1n deshabilitadas u ocultas. Esto puede causar controles faltantes, telemetr\xEDa incompleta o estado de puertos incorrecto en la tarjeta.",
    warning_status: "Resumen: {disabled} deshabilitadas, {hidden} ocultas.",
    warning_check_in: "Comprobar en Home Assistant en:",
    warning_ha_path: "Ajustes \u2192 Dispositivos y servicios \u2192 UniFi \u2192 Dispositivos / Entidades",
    warning_entity_port_switch: "entidades de conmutaci\xF3n de puerto",
    warning_entity_poe_switch: "entidades de conmutaci\xF3n PoE",
    warning_entity_poe_power: "sensores de potencia PoE",
    warning_entity_link_speed: "sensores de velocidad de enlace",
    warning_entity_rx_tx: "sensores RX/TX",
    warning_entity_power_cycle: "botones de reinicio PoE",
    warning_entity_link: "entidades de enlace",
    warning_entity_header_cpu: "sensores de CPU del encabezado",
    warning_entity_header_memory: "sensores de memoria del encabezado",
    warning_entity_header_cpu_temperature: "sensores de temperatura de CPU del encabezado",
    warning_entity_header_temperature: "sensores de temperatura del encabezado",
    type_switch: "Switch",
    type_gateway: "Gateway",
    type_access_point: "Punto de acceso",
    type_ups: "UPS"
  },
  it: {
    // Card states
    select_device: "Seleziona un dispositivo UniFi nell\u2019editor della card.",
    loading: "Caricamento dati dispositivo\u2026",
    no_data: "Nessun dato dispositivo disponibile.",
    no_ports: "Nessuna porta rilevata.",
    // Front panel
    front_panel: "Pannello frontale",
    cpu_utilization: "Utilizzo CPU",
    cpu_temperature: "Temperatura CPU",
    memory_utilization: "Utilizzo memoria",
    temperature: "Temperatura",
    ups_telemetry: "Telemetria UPS",
    power_telemetry: "Telemetria SmartPower",
    power_load: "Carico AC",
    power_diagnostics: "Diagnostica SmartPower e prese",
    power_preview: "Anteprima: misurazioni e controlli SmartPower sono simulati.",
    editor_power_telemetry_text: "Mostra le misurazioni di potenza del dispositivo",
    editor_power_telemetry_hint: "Mostra consumo AC, potenza disponibile e carico se disponibili. Le misurazioni delle prese restano visibili.",
    editor_power_panel_text: "Mostra lo sfondo del pannello delle prese",
    ups_outlets: "Prese",
    back_panel: "Pannello posteriore",
    ups_outlet_status: "Stato della presa",
    ups_outlet_turn_on: "Attiva la presa",
    ups_outlet_turn_off: "Disattiva la presa",
    ups_outlet_power: "Potenza della presa",
    ups_outlet_preview: "Anteprima: comandi e misure delle prese sono simulati.",
    ups_load: "Carico UPS",
    ups_power_budget: "Potenza CA disponibile",
    ups_power_consumption: "Consumo CA totale",
    ups_outlet_count: "{on} prese su {total} attive",
    ups_outlet_unknown_count: "{count} prese senza stato di commutazione disponibile",
    ups_outlet_switching: "Commutazione\u2026",
    ups_outlet_action_failed: "Impossibile commutare la presa. Riprova.",
    ups_outlet_no_confirmation: "Nessun nuovo stato ricevuto. Controlla il dispositivo prima di riprovare.",
    ups_confirm_outlet_off: "Disattivare la presa \xAB{outlet}\xBB?",
    ups_preview: "Anteprima: misure e comandi UPS sono simulati.",
    ups_diagnostics: "Diagnostica UPS e prese",
    ups_diagnostics_disabled: "Entit\xE0 disabilitate",
    ups_diagnostics_unavailable: "Attualmente non disponibili",
    ups_diagnostics_not_exposed: "Non esposte dall\u2019integrazione",
    ups_diagnostics_not_exposed_hint: "Le entit\xE0 mancanti non indicano se l\u2019hardware supporta una funzione. Controlla le entit\xE0 del dispositivo in Home Assistant.",
    ups_outlet_control: "Controllo della presa",
    editor_default_outlet_label: "Presa selezionata inizialmente",
    editor_default_outlet_first: "Prima presa disponibile",
    editor_default_outlet_hint: "Usata con i dettagli dinamici disattivati. I nomi provengono dalla console UniFi tramite l\u2019integrazione.",
    editor_outlet_power_badges_text: "Mostra la potenza sulle prese",
    confirm_restart_action: "{action}: {target}?",
    editor_confirm_restart_actions_text: "Conferma prima di riavviare o spegnere e riaccendere",
    editor_confirm_outlet_off_text: "Conferma prima di disattivare una presa",
    editor_confirm_outlet_off_hint: "Facoltativo. Richiede conferma solo quando si disattiva una presa.",
    editor_ups_telemetry_text: "Mostra telemetria UPS",
    editor_ups_telemetry_hint: "Controlla il riepilogo batteria, i suoi indicatori e le misure UPS. Le misure delle prese restano visibili.",
    editor_back_panel_toggle_label: "Pannello posteriore",
    editor_back_panel_toggle_text: "Mostra lo sfondo del pannello posteriore",
    editor_back_panel_toggle_hint: "Attivo per impostazione predefinita. Nascondi lo sfondo mantenendo visibili prese e porte di rete.",
    editor_dynamic_outlet_details_label: "Dettagli dinamici delle prese",
    editor_dynamic_outlet_details_text: "Mostra i dettagli alla selezione della presa",
    editor_dynamic_outlet_details_hint: "Inizia senza presa selezionata. Fai clic per mostrare stato, potenza e comandi; fai nuovamente clic per nasconderli.",
    editor_ups_layout_label: "Vista UPS",
    editor_ups_layout_combined: "Pannelli anteriore e posteriore",
    editor_ups_layout_hint: "Scegli la vista combinata, solo il frontale con telemetria o il pannello posteriore con porte e controlli.",
    ups_battery_level: "Livello batteria",
    ups_battery_runtime: "Autonomia batteria",
    ups_output_power: "Potenza in uscita",
    ups_output_current: "Corrente in uscita",
    ups_output_voltage: "Tensione in uscita",
    ups_input_voltage: "Tensione in ingresso",
    ups_bypass_voltage: "Tensione di bypass",
    ups_output_power_factor: "Fattore di potenza in uscita",
    // Port detail
    link_status: "Stato collegamento",
    ap_status: "Stato AP",
    link_lan: "Link LAN",
    link_mesh: "Link Mesh",
    uplink: "Uplink",
    uptime: "Uptime",
    clients: "Client",
    speed: "Velocit\xE0",
    poe: "PoE",
    poe_power: "Potenza PoE",
    connected: "Connesso",
    no_link: "Nessun link",
    online: "Online",
    offline: "Offline",
    // Actions
    port_disable: "Disattiva porta",
    port_enable: "Attiva porta",
    confirm_disable_port_title: "Disattivare la porta?",
    confirm_disable_port_message: "Vuoi davvero disattivare {port}?",
    confirm_yes: "S\xEC",
    confirm_no: "No",
    poe_off: "PoE spento",
    poe_on: "PoE acceso",
    power_cycle: "Riavvio PoE",
    reboot: "Riavvia",
    led_on: "LED acceso",
    led_off: "LED spento",
    // Hints
    speed_disabled: "Entit\xE0 velocit\xE0 disabilitata \u2014 abilitala in HA per mostrare la velocit\xE0 del link.",
    telemetry_unavailable_title: "Telemetria non disponibile",
    telemetry_unavailable_body: "Il dispositivo selezionato non fornisce i seguenti dati di telemetria, quindi questi valori non vengono mostrati nell\u2019header.",
    // Editor
    editor_device_title: "Dispositivo",
    editor_device_label: "Dispositivo UniFi",
    editor_device_loading: "Caricamento dispositivi da Home Assistant\u2026",
    editor_device_select: "Seleziona dispositivo\u2026",
    editor_name_toggle_label: "Nome visualizzato",
    editor_name_toggle_text: "Mostra il nome nell\u2019intestazione della card",
    editor_name_toggle_hint: "Abilitato per default. Se disabilitato, viene mostrata solo la riga modello/firmware.",
    editor_name_label: "Nome visualizzato",
    editor_name_hint: "Opzionale \u2014 per impostazione predefinita il nome del dispositivo",
    editor_header_label: "Intestazione",
    editor_font_scale: "Dimensione del testo",
    editor_reset_font_scale: "Ripristina dimensione del testo",
    editor_use_theme_font: "Usa il carattere del tema",
    editor_show_header_text: "Mostra modello e firmware",
    editor_show_header_button_text: "Mostra pulsanti e contatore delle porte",
    editor_show_panel_label_text: "Mostra etichetta del pannello frontale",
    editor_show_uplink_metrics_text: "Mostra velocit\xE0 di uplink e collegamenti MLO",
    editor_show_speedtest_text: "Mostra risultati dello speed test",
    editor_telemetry_toggle_label: "Telemetria header",
    editor_telemetry_toggle_text: "Mostra i dati di telemetria nell\u2019header",
    editor_telemetry_toggle_hint: "Abilitato per default. Disattiva per nascondere CPU, memoria e temperatura nell\u2019header.",
    editor_panel_toggle_label: "Pannello frontale",
    editor_panel_toggle_text: "Mostra la vista hardware del pannello frontale",
    editor_panel_toggle_hint: "Abilitato per default. Disattivalo per nascondere la vista visiva dei porti.",
    editor_dynamic_port_details_label: "Dettagli porta dinamici",
    editor_dynamic_port_details_text: "Mostra dettagli alla selezione",
    editor_dynamic_port_details_hint: "Inizia senza una porta selezionata. Fai clic su una porta per i dettagli e di nuovo per nasconderli.",
    editor_default_uplink_port_label: "Porta uplink iniziale",
    editor_default_uplink_port_legacy: "Comportamento esistente (prima porta)",
    editor_default_uplink_port_auto: "Automatico (uplink attivo)",
    editor_default_uplink_port_hint: "Opzionale. Le scelte automatiche e manuali usano solo le porte uplink designate del dispositivo.",
    editor_default_port_label: "Porta iniziale",
    editor_default_port_auto: "Automatico (porta attiva)",
    editor_default_port_hint: "Opzionale. Le scelte automatiche e manuali usano le porte dello switch integrato.",
    editor_ports_per_row_label: "Porte per riga (opzionale)",
    editor_ports_per_row_hint: "Solo per switch. Lascia vuoto per layout automatico o imposta un numero (es. 4, 6, 8, 12).",
    editor_force_sequential_ports_label: "Forza porte sequenziali",
    editor_force_sequential_ports_hint: "Disattiva il layout dispari/pari e mantiene le porte nell\u2019ordine numerico naturale.",
    editor_edit_special_ports_toggle: "Modifica porte speciali",
    editor_edit_special_ports_toggle_hint: "Abilita per mostrare i selettori WAN/WAN2 e scegliere quali porte appaiono nella riga speciale superiore.",
    editor_custom_special_ports_label: "Porte speciali (riga superiore)",
    editor_custom_special_ports_hint: "Clicca per attivare/disattivare le porte nella riga speciale superiore. Le porte non selezionate passano alla griglia normale.",
    editor_trust_link_speed_ports_label: "Considera attendibile il link a 10 Mbit/s",
    editor_trust_link_speed_ports_hint: "Seleziona solo porte con una connessione reale a 10 Mbit/s. Questa opzione disattiva la protezione dai link segnalati erroneamente per la porta selezionata.",
    editor_port_led_blink_label: "Animazione LED di collegamento delle porte",
    editor_port_led_blink_text: "Fai lampeggiare i LED delle porte connesse",
    editor_port_led_blink_rj45_text: "Fai lampeggiare i LED di collegamento RJ45",
    editor_port_led_blink_sfp_text: "Fai lampeggiare i LED di collegamento SFP",
    editor_port_led_blink_speed_label: "Velocit\xE0 di lampeggio (1\u201310 al secondo)",
    editor_port_led_blink_hint: "Solo un effetto visivo opzionale. Stato delle porte, rilevamento del traffico e controlli restano invariati.",
    editor_port_size_label: "Dimensione porta",
    editor_port_size_hint: "Regola la dimensione delle porte del pannello frontale per switch e gateway.",
    editor_ap_scale_label: "Dimensione AP",
    editor_ap_scale_hint: "Scala la dimensione del dispositivo AP in modalit\xE0 card AP.",
    editor_device_layout_label: "Layout dispositivo",
    editor_device_layout_combined: "Layout Switch/Gateway e AP",
    editor_device_layout_network: "Solo Switch/Gateway",
    editor_device_layout_ap: "Solo AP",
    editor_device_layout_hint: "Per dispositivi In-Wall integrati. Il layout combinato \xE8 quello predefinito.",
    editor_integrated_ports_toggle_label: "Porte integrate",
    editor_integrated_ports_toggle_text: "Mostra le porte dello switch integrato",
    editor_integrated_ports_toggle_hint: "Per access point In-Wall compatibili. Disattiva questa opzione per la visualizzazione AP classica.",
    editor_ap_compact_toggle_label: "Layout AP",
    editor_ap_compact_toggle_text: "Usa vista AP compatta",
    editor_ap_compact_toggle_hint: "Solo per access point. Mostra immagine AP e dettagli di stato affiancati.",
    editor_ap_compact_header_telemetry_label: "Header AP compatto",
    editor_ap_compact_header_telemetry_text: "Mostra telemetria nell\u2019header compatto",
    editor_ap_compact_header_telemetry_hint: "Visibile solo nella vista AP compatta. Aggiunge utilizzo e temperatura nell\u2019header.",
    editor_no_devices: "Nessun dispositivo UniFi Network supportato trovato in Home Assistant.",
    editor_hint: "Vengono mostrati solo i dispositivi dell\u2019integrazione UniFi Network.",
    editor_error: "Impossibile caricare i dispositivi UniFi.",
    // WAN / WAN2 selector
    editor_wan_port_label: "Porta WAN",
    editor_wan_port_auto: "Predefinita (automatica)",
    editor_wan_port_hint: "Seleziona quale porta usare come WAN. Solo per dispositivi gateway.",
    editor_wan_port_lan: "LAN",
    editor_wan_port_sfp: "SFP",
    editor_wan_port_sfpwan: "SFP (compatibile WAN)",
    editor_wan2_port_label: "Porta WAN 2",
    editor_wan2_port_hint: "Seconda porta WAN/uplink opzionale. Imposta su \xABDisabilitata\xBB se non necessaria.",
    editor_wan2_port_none: "Disabilitata",
    // Raw HA state values
    state_on: "Acceso",
    state_off: "Spento",
    state_up: "Connesso",
    state_down: "Nessun link",
    state_connected: "Connesso",
    state_disconnected: "Disconnesso",
    state_true: "Connesso",
    state_false: "Nessun link",
    state_active: "Attivo",
    state_pending: "In attesa",
    state_firmware_mismatch: "Firmware non compatibile",
    state_upgrading: "Aggiornamento",
    state_provisioning: "Provisioning",
    state_heartbeat_missed: "Heartbeat perso",
    state_adopting: "Adozione in corso",
    state_deleting: "Eliminazione in corso",
    state_inform_error: "Errore inform",
    state_adoption_failed: "Adozione fallita",
    state_isolated: "Isolato",
    // Port label prefix
    port_label: "Porta",
    // Background color field (editor)
    editor_bg_label: "Colore sfondo (opzionale)",
    editor_bg_hint: "Predefinito: var(--card-background-color)",
    editor_bg_opacity_label: "Trasparenza scheda",
    editor_bg_opacity_hint: "0% = completamente trasparente, 100% = completamente opaco",
    editor_colors_open: "Personalizza aspetto",
    editor_colors_open_hint: "Visualizza in anteprima caratteri, colori e opacit\xE0 dello sfondo.",
    editor_colors_back: "Torna all\u2019editor",
    editor_colors_apply: "Applica modifiche",
    editor_colors_step_hint: "Suggerimento: clicca un\u2019area per aprire il color picker.",
    editor_colors_reset_slot: "Reimposta questo colore",
    editor_colors_reset_all: "Reimposta tutti i colori",
    editor_colors_done: "Fatto",
    editor_colors_alpha_label: "Alpha",
    editor_colors_default_value: "Predefinito",
    editor_color_slot_background: "Sfondo",
    editor_color_slot_title: "Titolo",
    editor_color_slot_telemetry: "Telemetria",
    editor_color_slot_label: "Etichette",
    editor_color_slot_value: "Valori",
    editor_color_slot_meta: "Modello/Firmware",
    editor_color_slot_port_label: "Etichette porte",
    editor_color_slot_special_port_label: "Etichetta porta speciale",
    editor_color_slot_ap_ring: "Anello esterno AP",
    editor_color_slot_ap_inner: "Cerchio interno AP",
    editor_color_slot_ap_color: "Colore AP",
    editor_color_slot_ap_led: "LED AP (fallback)",
    editor_ap_led_color_disabled_hint: "Disattivato perch\xE9 \xE8 disponibile il controllo LED RGB.",
    editor_color_slot_button: "Sfondo pulsante",
    editor_color_slot_button_text: "Testo/icona pulsante",
    editor_color_slot_button_secondary: "Sfondo pulsante secondario",
    editor_color_slot_button_secondary_text: "Testo/icona pulsante secondario",
    editor_color_slot_button_border: "Bordo pulsante",
    editor_button_theme_style_label: "Usa colori pulsante del tema",
    editor_button_theme_style_hint: "Usa le variabili del tema Home Assistant per lo sfondo e i colori di testo/icona dei pulsanti.",
    editor_button_default_color_label: "Usa colori pulsante predefiniti",
    editor_button_default_color_hint: "Quando i colori del tema sono disattivati, mantiene i colori pulsante integrati della card salvo che i colori personalizzati siano attivi.",
    // Entity warning
    warning_checking: "Controllo entit\xE0 UniFi disabilitate o nascoste per il dispositivo selezionato\u2026",
    warning_title: "Rilevate entit\xE0 UniFi disabilitate o nascoste",
    warning_body: "Il dispositivo selezionato ha entit\xE0 UniFi rilevanti attualmente disabilitate o nascoste. Questo pu\xF2 causare controlli mancanti, telemetria incompleta o stato porte non corretto nella card.",
    warning_status: "Riepilogo: {disabled} disabilitate, {hidden} nascoste.",
    warning_check_in: "Controlla in Home Assistant in:",
    warning_ha_path: "Impostazioni \u2192 Dispositivi e servizi \u2192 UniFi \u2192 Dispositivi / Entit\xE0",
    warning_entity_port_switch: "entit\xE0 switch porta",
    warning_entity_poe_switch: "entit\xE0 switch PoE",
    warning_entity_poe_power: "sensori potenza PoE",
    warning_entity_link_speed: "sensori velocit\xE0 link",
    warning_entity_rx_tx: "sensori RX/TX",
    warning_entity_power_cycle: "pulsanti riavvio PoE",
    warning_entity_link: "entit\xE0 link",
    warning_entity_header_cpu: "sensori CPU dell\u2019header",
    warning_entity_header_memory: "sensori memoria dell\u2019header",
    warning_entity_header_cpu_temperature: "sensori temperatura CPU dell\u2019header",
    warning_entity_header_temperature: "sensori temperatura dell\u2019header",
    type_switch: "Switch",
    type_gateway: "Gateway",
    type_access_point: "Access Point",
    type_ups: "UPS"
  }
};
TRANSLATIONS.sv = {
  ...TRANSLATIONS.en,
  reboot: "Starta om",
  power_cycle: "Bryt och \xE5terst\xE4ll PoE-str\xF6mmen",
  ups_telemetry: "UPS-telemetri",
  power_telemetry: "SmartPower-telemetri",
  power_load: "AC-belastning",
  power_diagnostics: "SmartPower- och uttagsdiagnostik",
  power_preview: "F\xF6rhandsvisning: SmartPower-m\xE4tv\xE4rden och styrning \xE4r simulerade.",
  editor_power_telemetry_text: "Visa enhetens effektv\xE4rden",
  editor_power_telemetry_hint: "Visa tillg\xE4nglig AC-f\xF6rbrukning, effektbudget och belastning. Uttagens m\xE4tv\xE4rden f\xF6rblir synliga.",
  editor_power_panel_text: "Visa bakgrunden f\xF6r uttagspanelen",
  ups_outlets: "Uttag",
  back_panel: "Bakpanel",
  ups_outlet_status: "Uttagsstatus",
  ups_outlet_turn_on: "Sl\xE5 p\xE5 uttag",
  ups_outlet_turn_off: "St\xE4ng av uttag",
  ups_outlet_power: "Uttagseffekt",
  ups_outlet_preview: "F\xF6rhandsvisning: uttagens styrning och m\xE4tv\xE4rden \xE4r simulerade.",
  ups_load: "UPS-belastning",
  ups_power_budget: "Tillg\xE4nglig AC-effekt",
  ups_power_consumption: "Total AC-f\xF6rbrukning",
  ups_outlet_count: "{on} av {total} uttag p\xE5",
  ups_outlet_unknown_count: "{count} uttag utan tillg\xE4ngligt kopplingstillst\xE5nd",
  ups_outlet_switching: "V\xE4xlar\u2026",
  ups_outlet_action_failed: "Uttaget kunde inte v\xE4xlas. F\xF6rs\xF6k igen.",
  ups_outlet_no_confirmation: "Inget uppdaterat tillst\xE5nd mottaget. Kontrollera enheten innan du f\xF6rs\xF6ker igen.",
  ups_confirm_outlet_off: "St\xE4ng av uttaget \u201D{outlet}\u201D?",
  ups_preview: "F\xF6rhandsvisning: UPS-m\xE4tv\xE4rden och styrning \xE4r simulerade.",
  ups_diagnostics: "UPS- och uttagsdiagnostik",
  ups_diagnostics_disabled: "Inaktiverade entiteter",
  ups_diagnostics_unavailable: "F\xF6r n\xE4rvarande otillg\xE4ngliga",
  ups_diagnostics_not_exposed: "Exponeras inte av integrationen",
  ups_diagnostics_not_exposed_hint: "Saknade entiteter visar inte om h\xE5rdvaran st\xF6der en funktion. Kontrollera enhetens entiteter i Home Assistant.",
  ups_outlet_control: "Uttagsstyrning",
  editor_default_outlet_label: "F\xF6rst valt uttag",
  editor_default_outlet_first: "F\xF6rsta tillg\xE4ngliga uttaget",
  editor_default_outlet_hint: "Anv\xE4nds n\xE4r dynamiska detaljer \xE4r avst\xE4ngda. Namnen kommer fr\xE5n UniFi Console via integrationen.",
  editor_outlet_power_badges_text: "Visa effekt p\xE5 uttagen",
  confirm_restart_action: "{action}: {target}?",
  editor_confirm_restart_actions_text: "Bekr\xE4fta f\xF6re omstart eller str\xF6mcykel",
  editor_confirm_outlet_off_text: "Bekr\xE4fta innan ett uttag st\xE4ngs av",
  editor_confirm_outlet_off_hint: "Valfritt. Beg\xE4r endast bekr\xE4ftelse n\xE4r ett uttag st\xE4ngs av.",
  editor_ups_telemetry_text: "Visa UPS-telemetri",
  editor_ups_telemetry_hint: "Styr batteri\xF6versikten, batteriindikatorerna och UPS-m\xE4tv\xE4rdena. Uttagens m\xE4tv\xE4rden f\xF6rblir synliga.",
  editor_back_panel_toggle_label: "Bakpanel",
  editor_back_panel_toggle_text: "Visa bakpanelens bakgrund",
  editor_back_panel_toggle_hint: "Aktiverat som standard. D\xF6lj bakgrunden medan uttag och n\xE4tverksportar f\xF6rblir synliga.",
  editor_dynamic_outlet_details_label: "Dynamiska uttagsdetaljer",
  editor_dynamic_outlet_details_text: "Visa uttagsdetaljer vid val",
  editor_dynamic_outlet_details_hint: "B\xF6rjar utan valt uttag. Klicka f\xF6r status, effekt och styrning; klicka igen f\xF6r att d\xF6lja dem.",
  editor_ups_layout_label: "UPS-vy",
  editor_ups_layout_combined: "Fram- och bakpanel",
  editor_ups_layout_hint: "V\xE4lj kombinerad vy, endast framsidan med telemetri eller bakpanelen med portar och kontroller.",
  ups_battery_level: "Batteriniv\xE5",
  ups_battery_runtime: "Batteritid",
  ups_output_power: "Uteffekt",
  ups_output_current: "Utstr\xF6m",
  ups_output_voltage: "Utsp\xE4nning",
  ups_input_voltage: "Insp\xE4nning",
  ups_bypass_voltage: "Bypass-sp\xE4nning",
  ups_output_power_factor: "Utg\xE5ende effektfaktor",
  type_ups: "UPS",
  editor_default_uplink_port_label: "Ursprunglig uplink-port",
  editor_default_uplink_port_legacy: "Tidigare beteende (f\xF6rsta porten)",
  editor_default_uplink_port_auto: "Automatiskt (aktiv uplink)",
  editor_default_uplink_port_hint: "Valfritt. Automatiska och manuella val anv\xE4nder endast enhetens angivna uplink-portar.",
  editor_default_port_label: "Ursprunglig port",
  editor_default_port_auto: "Automatiskt (aktiv port)",
  editor_default_port_hint: "Valfritt. Automatiska och manuella val anv\xE4nder portarna p\xE5 den integrerade switchen.",
  editor_port_led_blink_label: "Animering av portarnas l\xE4nklysdioder",
  editor_port_led_blink_text: "L\xE5t l\xE4nklysdioderna f\xF6r anslutna portar blinka",
  editor_port_led_blink_rj45_text: "L\xE5t RJ45-l\xE4nklysdioder blinka",
  editor_port_led_blink_sfp_text: "L\xE5t SFP-l\xE4nklysdioder blinka",
  editor_port_led_blink_speed_label: "Blinkhastighet (1\u201310 per sekund)",
  editor_port_led_blink_hint: "Endast en valfri visuell effekt. Portstatus, trafikidentifiering och kontroller p\xE5verkas inte.",
  editor_trust_link_speed_ports_label: "Lita p\xE5 10 Mbit/s l\xE4nkhastighet f\xF6r portar",
  editor_trust_link_speed_ports_hint: "V\xE4lj endast portar med en verklig 10 Mbit/s-anslutning. Detta inaktiverar skyddet mot felaktigt rapporterade l\xE4nkar f\xF6r den valda porten.",
  editor_header_label: "Sidhuvud",
  editor_font_scale: "Textstorlek",
  editor_reset_font_scale: "\xC5terst\xE4ll textstorlek",
  editor_use_theme_font: "Anv\xE4nd temats teckensnitt",
  editor_show_header_text: "Visa modell och firmware",
  editor_show_header_button_text: "Visa knappar i sidhuvudet och portr\xE4knare",
  editor_show_panel_label_text: "Visa frontpanelens etikett",
  editor_show_uplink_metrics_text: "Visa uppl\xE4nkshastigheter och MLO-l\xE4nkar",
  editor_show_speedtest_text: "Visa resultat fr\xE5n hastighetstest",
  editor_telemetry_toggle_label: "Headertelemetri",
  editor_telemetry_toggle_text: "Visa telemetridata i kortets header",
  editor_telemetry_toggle_hint: "Aktiverat som standard. Inaktivera f\xF6r att d\xF6lja CPU-, minnes- och temperaturrader i headern.",
  telemetry_unavailable_title: "Telemetri inte tillg\xE4nglig",
  telemetry_unavailable_body: "Den valda enheten tillhandah\xE5ller inte f\xF6ljande telemetridata, d\xE4rf\xF6r visas dessa v\xE4rden inte i headern.",
  editor_colors_open: "Anpassa utseende",
  editor_colors_open_hint: "F\xF6rhandsgranska teckensnitt, f\xE4rger och bakgrundens opacitet.",
  editor_colors_back: "Tillbaka till editorn",
  editor_colors_apply: "Till\xE4mpa \xE4ndringar",
  editor_colors_reset_all: "\xC5terst\xE4ll alla f\xE4rger",
  editor_bg_opacity_label: "Kortets transparens",
  warning_entity_header_cpu: "CPU-sensorer i headern",
  warning_entity_header_memory: "minnessensorer i headern",
  warning_entity_header_cpu_temperature: "CPU-temperatursensorer i headern",
  warning_entity_header_temperature: "temperatursensorer i headern"
};
TRANSLATIONS.da = {
  ...TRANSLATIONS.en,
  reboot: "Genstart",
  power_cycle: "Sluk og t\xE6nd for PoE",
  ups_telemetry: "UPS-telemetri",
  power_telemetry: "SmartPower-telemetri",
  power_load: "AC-belastning",
  power_diagnostics: "SmartPower- og udtagsdiagnostik",
  power_preview: "Forh\xE5ndsvisning: SmartPower-m\xE5linger og styring er simulerede.",
  editor_power_telemetry_text: "Vis enhedens effektm\xE5linger",
  editor_power_telemetry_hint: "Vis tilg\xE6ngeligt AC-forbrug, effektbudget og belastning. Udtagenes m\xE5linger forbliver synlige.",
  editor_power_panel_text: "Vis baggrunden for udtagspanelet",
  ups_outlets: "Udtag",
  back_panel: "Bagpanel",
  ups_outlet_status: "Udgangsstatus",
  ups_outlet_turn_on: "T\xE6nd udgang",
  ups_outlet_turn_off: "Sluk udgang",
  ups_outlet_power: "Udgangseffekt",
  ups_outlet_preview: "Forh\xE5ndsvisning: styring og m\xE5lev\xE6rdier for udgange er simuleret.",
  ups_load: "UPS-belastning",
  ups_power_budget: "Tilg\xE6ngelig AC-effekt",
  ups_power_consumption: "Samlet AC-forbrug",
  ups_outlet_count: "{on} af {total} udgange t\xE6ndt",
  ups_outlet_unknown_count: "{count} udgange uden tilg\xE6ngelig skiftetilstand",
  ups_outlet_switching: "Skifter\u2026",
  ups_outlet_action_failed: "Udgangen kunne ikke skiftes. Pr\xF8v igen.",
  ups_outlet_no_confirmation: "Ingen opdateret tilstand modtaget. Kontroller enheden f\xF8r et nyt fors\xF8g.",
  ups_confirm_outlet_off: "Sluk udgangen \u201D{outlet}\u201D?",
  ups_preview: "Forh\xE5ndsvisning: UPS-m\xE5linger og styring er simuleret.",
  ups_diagnostics: "UPS- og udgangsdiagnose",
  ups_diagnostics_disabled: "Deaktiverede entiteter",
  ups_diagnostics_unavailable: "Aktuelt utilg\xE6ngelige",
  ups_diagnostics_not_exposed: "Ikke eksponeret af integrationen",
  ups_diagnostics_not_exposed_hint: "Manglende entiteter viser ikke, om hardwaren underst\xF8tter en funktion. Kontroller enhedens entiteter i Home Assistant.",
  ups_outlet_control: "Udgangsstyring",
  editor_default_outlet_label: "F\xF8rst valgt udgang",
  editor_default_outlet_first: "F\xF8rste tilg\xE6ngelige udgang",
  editor_default_outlet_hint: "Bruges, n\xE5r dynamiske detaljer er sl\xE5et fra. Navne kommer fra UniFi Console via integrationen.",
  editor_outlet_power_badges_text: "Vis effekt p\xE5 udgangene",
  confirm_restart_action: "{action}: {target}?",
  editor_confirm_restart_actions_text: "Bekr\xE6ft f\xF8r genstart eller afbrydelse og genindkobling af str\xF8mmen",
  editor_confirm_outlet_off_text: "Bekr\xE6ft f\xF8r en udgang slukkes",
  editor_confirm_outlet_off_hint: "Valgfrit. Beder kun om bekr\xE6ftelse, n\xE5r en udgang slukkes.",
  editor_ups_telemetry_text: "Vis UPS-telemetri",
  editor_ups_telemetry_hint: "Styrer batterioversigten, batteriindikatorerne og UPS-m\xE5lingerne. Udgangenes m\xE5linger forbliver synlige.",
  editor_back_panel_toggle_label: "Bagpanel",
  editor_back_panel_toggle_text: "Vis bagpanelets baggrund",
  editor_back_panel_toggle_hint: "Aktiveret som standard. Skjul baggrunden, mens udgange og netv\xE6rksporte forbliver synlige.",
  editor_dynamic_outlet_details_label: "Dynamiske udgangsdetaljer",
  editor_dynamic_outlet_details_text: "Vis udgangsdetaljer ved valg",
  editor_dynamic_outlet_details_hint: "Starter uden valgt udgang. Klik for status, effekt og styring; klik igen for at skjule dem.",
  editor_ups_layout_label: "UPS-visning",
  editor_ups_layout_combined: "Front- og bagpanel",
  editor_ups_layout_hint: "V\xE6lg kombineret visning, kun fronten med telemetri eller bagpanelet med porte og betjening.",
  ups_battery_level: "Batteriniveau",
  ups_battery_runtime: "Batteritid",
  ups_output_power: "Udgangseffekt",
  ups_output_current: "Udgangsstr\xF8m",
  ups_output_voltage: "Udgangssp\xE6nding",
  ups_input_voltage: "Indgangssp\xE6nding",
  ups_bypass_voltage: "Bypass-sp\xE6nding",
  ups_output_power_factor: "Udgangseffektfaktor",
  type_ups: "UPS",
  editor_default_uplink_port_label: "Oprindelig uplink-port",
  editor_default_uplink_port_legacy: "Hidtidig adf\xE6rd (f\xF8rste port)",
  editor_default_uplink_port_auto: "Automatisk (aktiv uplink)",
  editor_default_uplink_port_hint: "Valgfrit. Automatiske og manuelle valg bruger kun enhedens angivne uplink-porte.",
  editor_default_port_label: "Oprindelig port",
  editor_default_port_auto: "Automatisk (aktiv port)",
  editor_default_port_hint: "Valgfrit. Automatiske og manuelle valg bruger portene p\xE5 den integrerede switch.",
  editor_port_led_blink_label: "Animation af portenes link-LED'er",
  editor_port_led_blink_text: "Lad link-LED'er for tilsluttede porte blinke",
  editor_port_led_blink_rj45_text: "Lad RJ45-link-LED'er blinke",
  editor_port_led_blink_sfp_text: "Lad SFP-link-LED'er blinke",
  editor_port_led_blink_speed_label: "Blinkhastighed (1\u201310 pr. sekund)",
  editor_port_led_blink_hint: "Kun en valgfri visuel effekt. Portstatus, trafikregistrering og betjening forbliver u\xE6ndret.",
  editor_trust_link_speed_ports_label: "Stol p\xE5 10 Mbit/s-linkhastighed for porte",
  editor_trust_link_speed_ports_hint: "V\xE6lg kun porte med en \xE6gte 10 Mbit/s-forbindelse. Dette deaktiverer beskyttelsen mod fejlagtigt rapporterede links for den valgte port.",
  editor_header_label: "Sidehoved",
  editor_font_scale: "Skriftst\xF8rrelse",
  editor_reset_font_scale: "Nulstil skriftst\xF8rrelse",
  editor_use_theme_font: "Brug temaets skrifttype",
  editor_show_header_text: "Vis model og firmware",
  editor_show_header_button_text: "Vis knapper i sidehovedet og portt\xE6ller",
  editor_show_panel_label_text: "Vis frontpanelets etiket",
  editor_show_uplink_metrics_text: "Vis uplinkhastigheder og MLO-links",
  editor_show_speedtest_text: "Vis resultater fra hastighedstest",
  editor_telemetry_toggle_label: "Headertelemetri",
  editor_telemetry_toggle_text: "Vis telemetridata i kortets header",
  editor_telemetry_toggle_hint: "Aktiveret som standard. Sl\xE5 fra for at skjule CPU-, hukommelses- og temperaturlinjer i headeren.",
  telemetry_unavailable_title: "Telemetri ikke tilg\xE6ngelig",
  telemetry_unavailable_body: "Den valgte enhed leverer ikke f\xF8lgende telemetridata, s\xE5 disse v\xE6rdier vises ikke i headeren.",
  editor_colors_open: "Tilpas udseende",
  editor_colors_open_hint: "Se en forh\xE5ndsvisning af skrifttype, farver og baggrundens opacitet.",
  editor_colors_back: "Tilbage til editor",
  editor_colors_apply: "Anvend \xE6ndringer",
  editor_colors_reset_all: "Nulstil alle farver",
  editor_bg_opacity_label: "Korttransparens",
  warning_entity_header_cpu: "CPU-sensorer i headeren",
  warning_entity_header_memory: "hukommelsessensorer i headeren",
  warning_entity_header_cpu_temperature: "CPU-temperatursensorer i headeren",
  warning_entity_header_temperature: "temperatursensorer i headeren"
};
TRANSLATIONS.no = {
  ...TRANSLATIONS.en,
  reboot: "Start p\xE5 nytt",
  power_cycle: "Sl\xE5 PoE av og p\xE5",
  ups_telemetry: "UPS-telemetri",
  power_telemetry: "SmartPower-telemetri",
  power_load: "AC-belastning",
  power_diagnostics: "SmartPower- og uttaksdiagnostikk",
  power_preview: "Forh\xE5ndsvisning: SmartPower-m\xE5linger og styring er simulert.",
  editor_power_telemetry_text: "Vis enhetens effektm\xE5linger",
  editor_power_telemetry_hint: "Vis tilgjengelig AC-forbruk, effektbudsjett og belastning. Uttakenes m\xE5linger forblir synlige.",
  editor_power_panel_text: "Vis bakgrunnen for uttakspanelet",
  ups_outlets: "Uttak",
  back_panel: "Bakpanel",
  ups_outlet_status: "Uttaksstatus",
  ups_outlet_turn_on: "Sl\xE5 p\xE5 uttak",
  ups_outlet_turn_off: "Sl\xE5 av uttak",
  ups_outlet_power: "Uttakseffekt",
  ups_outlet_preview: "Forh\xE5ndsvisning: styring og m\xE5leverdier for uttak er simulert.",
  ups_load: "UPS-belastning",
  ups_power_budget: "Tilgjengelig AC-effekt",
  ups_power_consumption: "Samlet AC-forbruk",
  ups_outlet_count: "{on} av {total} uttak p\xE5",
  ups_outlet_unknown_count: "{count} uttak uten tilgjengelig koblingstilstand",
  ups_outlet_switching: "Bytter\u2026",
  ups_outlet_action_failed: "Uttaket kunne ikke byttes. Pr\xF8v igjen.",
  ups_outlet_no_confirmation: "Ingen oppdatert tilstand mottatt. Kontroller enheten f\xF8r et nytt fors\xF8k.",
  ups_confirm_outlet_off: "Sl\xE5 av uttaket \xAB{outlet}\xBB?",
  ups_preview: "Forh\xE5ndsvisning: UPS-m\xE5linger og styring er simulert.",
  ups_diagnostics: "UPS- og uttaksdiagnostikk",
  ups_diagnostics_disabled: "Deaktiverte entiteter",
  ups_diagnostics_unavailable: "For tiden utilgjengelige",
  ups_diagnostics_not_exposed: "Eksponeres ikke av integrasjonen",
  ups_diagnostics_not_exposed_hint: "Manglende entiteter viser ikke om maskinvaren st\xF8tter en funksjon. Kontroller enhetens entiteter i Home Assistant.",
  ups_outlet_control: "Uttaksstyring",
  editor_default_outlet_label: "F\xF8rst valgt uttak",
  editor_default_outlet_first: "F\xF8rste tilgjengelige uttak",
  editor_default_outlet_hint: "Brukes n\xE5r dynamiske detaljer er av. Navnene kommer fra UniFi Console via integrasjonen.",
  editor_outlet_power_badges_text: "Vis effekt p\xE5 uttakene",
  confirm_restart_action: "{action}: {target}?",
  editor_confirm_restart_actions_text: "Bekreft f\xF8r omstart eller av- og p\xE5slag",
  editor_confirm_outlet_off_text: "Bekreft f\xF8r et uttak sl\xE5s av",
  editor_confirm_outlet_off_hint: "Valgfritt. Ber bare om bekreftelse n\xE5r et uttak sl\xE5s av.",
  editor_ups_telemetry_text: "Vis UPS-telemetri",
  editor_ups_telemetry_hint: "Styrer batterioversikten, batteriindikatorene og UPS-m\xE5lingene. Uttakenes m\xE5linger forblir synlige.",
  editor_back_panel_toggle_label: "Bakpanel",
  editor_back_panel_toggle_text: "Vis bakpanelets bakgrunn",
  editor_back_panel_toggle_hint: "Aktivert som standard. Skjul bakgrunnen mens uttak og nettverksporter forblir synlige.",
  editor_dynamic_outlet_details_label: "Dynamiske uttaksdetaljer",
  editor_dynamic_outlet_details_text: "Vis uttaksdetaljer ved valg",
  editor_dynamic_outlet_details_hint: "Starter uten valgt uttak. Klikk for status, effekt og styring; klikk igjen for \xE5 skjule dem.",
  editor_ups_layout_label: "UPS-visning",
  editor_ups_layout_combined: "Front- og bakpanel",
  editor_ups_layout_hint: "Velg kombinert visning, bare fronten med telemetri eller bakpanelet med porter og kontroller.",
  ups_battery_level: "Batteriniv\xE5",
  ups_battery_runtime: "Batteritid",
  ups_output_power: "Utgangseffekt",
  ups_output_current: "Utgangsstr\xF8m",
  ups_output_voltage: "Utgangsspenning",
  ups_input_voltage: "Inngangsspenning",
  ups_bypass_voltage: "Bypass-spenning",
  ups_output_power_factor: "Utgangseffektfaktor",
  type_ups: "UPS",
  editor_default_uplink_port_label: "Opprinnelig uplink-port",
  editor_default_uplink_port_legacy: "Tidligere virkem\xE5te (f\xF8rste port)",
  editor_default_uplink_port_auto: "Automatisk (aktiv uplink)",
  editor_default_uplink_port_hint: "Valgfritt. Automatiske og manuelle valg bruker bare enhetens angitte uplink-porter.",
  editor_default_port_label: "Opprinnelig port",
  editor_default_port_auto: "Automatisk (aktiv port)",
  editor_default_port_hint: "Valgfritt. Automatiske og manuelle valg bruker portene p\xE5 den integrerte switchen.",
  editor_port_led_blink_label: "Animasjon av portenes link-LED-er",
  editor_port_led_blink_text: "La link-LED-er for tilkoblede porter blinke",
  editor_port_led_blink_rj45_text: "La RJ45-link-LED-er blinke",
  editor_port_led_blink_sfp_text: "La SFP-link-LED-er blinke",
  editor_port_led_blink_speed_label: "Blinkhastighet (1\u201310 per sekund)",
  editor_port_led_blink_hint: "Kun en valgfri visuell effekt. Portstatus, trafikkregistrering og kontroller forblir uendret.",
  editor_trust_link_speed_ports_label: "Stol p\xE5 10 Mbit/s-linkhastighet for porter",
  editor_trust_link_speed_ports_hint: "Velg bare porter med en reell 10 Mbit/s-forbindelse. Dette deaktiverer beskyttelsen mot feilrapporterte linker for den valgte porten.",
  editor_header_label: "Overskrift",
  editor_font_scale: "Skriftst\xF8rrelse",
  editor_reset_font_scale: "Tilbakestill skriftst\xF8rrelse",
  editor_use_theme_font: "Bruk temaets skrifttype",
  editor_show_header_text: "Vis modell og fastvare",
  editor_show_header_button_text: "Vis knapper i overskriften og portteller",
  editor_show_panel_label_text: "Vis etikett p\xE5 frontpanelet",
  editor_show_uplink_metrics_text: "Vis uplink-hastigheter og MLO-lenker",
  editor_show_speedtest_text: "Vis resultater fra hastighetstest",
  editor_telemetry_toggle_label: "Headertelemetri",
  editor_telemetry_toggle_text: "Vis telemetridata i kortoverskriften",
  editor_telemetry_toggle_hint: "Aktivert som standard. Sl\xE5 av for \xE5 skjule CPU-, minne- og temperaturrader i overskriften.",
  telemetry_unavailable_title: "Telemetri ikke tilgjengelig",
  telemetry_unavailable_body: "Den valgte enheten leverer ikke f\xF8lgende telemetridata, derfor vises ikke disse verdiene i overskriften.",
  editor_colors_open: "Tilpass utseende",
  editor_colors_open_hint: "Forh\xE5ndsvis skrifttype, farger og bakgrunnens gjennomsiktighet.",
  editor_colors_back: "Tilbake til editor",
  editor_colors_apply: "Bruk endringer",
  editor_colors_reset_all: "Tilbakestill alle farger",
  editor_bg_opacity_label: "Kortgjennomsiktighet",
  warning_entity_header_cpu: "CPU-sensorer i overskriften",
  warning_entity_header_memory: "minnesensorer i overskriften",
  warning_entity_header_cpu_temperature: "CPU-temperatursensorer i overskriften",
  warning_entity_header_temperature: "temperatursensorer i overskriften"
};
TRANSLATIONS.fi = {
  ...TRANSLATIONS.en,
  reboot: "K\xE4ynnist\xE4 uudelleen",
  power_cycle: "Katkaise ja palauta PoE-virta",
  ups_telemetry: "UPS-telemetria",
  power_telemetry: "SmartPower-telemetria",
  power_load: "AC-kuormitus",
  power_diagnostics: "SmartPower- ja pistorasiadiagnostiikka",
  power_preview: "Esikatselu: SmartPower-mittaukset ja ohjaus ovat simuloituja.",
  editor_power_telemetry_text: "N\xE4yt\xE4 laitteen tehomittaukset",
  editor_power_telemetry_hint: "N\xE4yt\xE4 saatavilla oleva AC-kulutus, tehoraja ja kuormitus. Pistorasioiden mittaukset pysyv\xE4t n\xE4kyviss\xE4.",
  editor_power_panel_text: "N\xE4yt\xE4 pistorasiapaneelin tausta",
  ups_outlets: "Pistorasiat",
  back_panel: "Takapaneeli",
  ups_outlet_status: "Pistorasian tila",
  ups_outlet_turn_on: "Kytke pistorasia p\xE4\xE4lle",
  ups_outlet_turn_off: "Kytke pistorasia pois",
  ups_outlet_power: "Pistorasian teho",
  ups_outlet_preview: "Esikatselu: pistorasioiden ohjaus ja mittausarvot ovat simuloituja.",
  ups_load: "UPS-kuormitus",
  ups_power_budget: "K\xE4ytett\xE4viss\xE4 oleva AC-teho",
  ups_power_consumption: "AC-kokonaiskulutus",
  ups_outlet_count: "{on}/{total} pistorasiaa p\xE4\xE4ll\xE4",
  ups_outlet_unknown_count: "{count} pistorasiaa ilman saatavilla olevaa kytkent\xE4tilaa",
  ups_outlet_switching: "Kytket\xE4\xE4n\u2026",
  ups_outlet_action_failed: "Pistorasian kytkent\xE4 ep\xE4onnistui. Yrit\xE4 uudelleen.",
  ups_outlet_no_confirmation: "P\xE4ivitetty\xE4 tilaa ei saatu. Tarkista laite ennen uutta yrityst\xE4.",
  ups_confirm_outlet_off: "Kytket\xE4\xE4nk\xF6 pistorasia \u201D{outlet}\u201D pois?",
  ups_preview: "Esikatselu: UPS-mittaukset ja ohjaus ovat simuloituja.",
  ups_diagnostics: "UPS- ja pistorasiadiagnostiikka",
  ups_diagnostics_disabled: "Poistetut entiteetit",
  ups_diagnostics_unavailable: "Ei t\xE4ll\xE4 hetkell\xE4 saatavilla",
  ups_diagnostics_not_exposed: "Integraatio ei tarjoa",
  ups_diagnostics_not_exposed_hint: "Puuttuvat entiteetit eiv\xE4t osoita, tukeeko laitteisto ominaisuutta. Tarkista laitteen entiteetit Home Assistantissa.",
  ups_outlet_control: "Pistorasian ohjaus",
  editor_default_outlet_label: "Aluksi valittu pistorasia",
  editor_default_outlet_first: "Ensimm\xE4inen saatavilla oleva pistorasia",
  editor_default_outlet_hint: "K\xE4ytet\xE4\xE4n, kun dynaamiset tiedot ovat pois k\xE4yt\xF6st\xE4. Nimet tulevat UniFi Consolesta integraation kautta.",
  editor_outlet_power_badges_text: "N\xE4yt\xE4 teho pistorasioissa",
  confirm_restart_action: "{action}: {target}?",
  editor_confirm_restart_actions_text: "Vahvista ennen uudelleenk\xE4ynnistyst\xE4 tai virran katkaisua ja palautusta",
  editor_confirm_outlet_off_text: "Vahvista ennen pistorasian sammuttamista",
  editor_confirm_outlet_off_hint: "Valinnainen. Pyyt\xE4\xE4 vahvistusta vain sammutettaessa.",
  editor_ups_telemetry_text: "N\xE4yt\xE4 UPS-telemetria",
  editor_ups_telemetry_hint: "Ohjaa akun yhteenvetoa, akun ilmaisimia ja UPS-mittauksia. Pistorasioiden mittaukset pysyv\xE4t n\xE4kyviss\xE4.",
  editor_back_panel_toggle_label: "Takapaneeli",
  editor_back_panel_toggle_text: "N\xE4yt\xE4 takapaneelin tausta",
  editor_back_panel_toggle_hint: "Oletuksena k\xE4yt\xF6ss\xE4. Piilota tausta ja s\xE4ilyt\xE4 pistorasiat ja verkkoportit n\xE4kyviss\xE4.",
  editor_dynamic_outlet_details_label: "Dynaamiset pistorasian tiedot",
  editor_dynamic_outlet_details_text: "N\xE4yt\xE4 pistorasian tiedot valittaessa",
  editor_dynamic_outlet_details_hint: "Alussa ei valittua pistorasiaa. N\xE4yt\xE4 tila, teho ja ohjaus napsauttamalla; piilota ne napsauttamalla uudelleen.",
  editor_ups_layout_label: "UPS-n\xE4kym\xE4",
  editor_ups_layout_combined: "Etu- ja takapaneeli",
  editor_ups_layout_hint: "Valitse yhdistetty n\xE4kym\xE4, vain etupaneeli telemetrialla tai takapaneeli portteineen ja ohjaimineen.",
  ups_battery_level: "Akun varaustaso",
  ups_battery_runtime: "Akun k\xE4ytt\xF6aika",
  ups_output_power: "L\xE4ht\xF6teho",
  ups_output_current: "L\xE4ht\xF6virta",
  ups_output_voltage: "L\xE4ht\xF6j\xE4nnite",
  ups_input_voltage: "Tuloj\xE4nnite",
  ups_bypass_voltage: "Ohitusj\xE4nnite",
  ups_output_power_factor: "L\xE4hd\xF6n tehokerroin",
  type_ups: "UPS",
  editor_default_uplink_port_label: "Alkuper\xE4inen uplink-portti",
  editor_default_uplink_port_legacy: "Aiempi toiminta (ensimm\xE4inen portti)",
  editor_default_uplink_port_auto: "Automaattinen (aktiivinen uplink)",
  editor_default_uplink_port_hint: "Valinnainen. Automaattiset ja manuaaliset valinnat k\xE4ytt\xE4v\xE4t vain laitteen m\xE4\xE4ritettyj\xE4 uplink-portteja.",
  editor_default_port_label: "Alkuper\xE4inen portti",
  editor_default_port_auto: "Automaattinen (aktiivinen portti)",
  editor_default_port_hint: "Valinnainen. Automaattiset ja manuaaliset valinnat k\xE4ytt\xE4v\xE4t integroidun kytkimen portteja.",
  editor_port_led_blink_label: "Porttien linkki-LEDien animaatio",
  editor_port_led_blink_text: "Vilkuta yhdistettyjen porttien linkki-LEDej\xE4",
  editor_port_led_blink_rj45_text: "Vilkuta RJ45-linkki-LEDej\xE4",
  editor_port_led_blink_sfp_text: "Vilkuta SFP-linkki-LEDej\xE4",
  editor_port_led_blink_speed_label: "Vilkkumisnopeus (1\u201310 sekunnissa)",
  editor_port_led_blink_hint: "Vain valinnainen visuaalinen tehoste. Porttien tila, liikenteen tunnistus ja ohjaimet eiv\xE4t muutu.",
  editor_trust_link_speed_ports_label: "Luota porttien 10 Mbit/s linkkinopeuteen",
  editor_trust_link_speed_ports_hint: "Valitse vain portit, joissa on todellinen 10 Mbit/s yhteys. T\xE4m\xE4 poistaa virheellisesti ilmoitettujen linkkien suojauksen k\xE4yt\xF6st\xE4 valitussa portissa.",
  editor_header_label: "Otsake",
  editor_font_scale: "Fonttikoko",
  editor_reset_font_scale: "Palauta fonttikoko",
  editor_use_theme_font: "K\xE4yt\xE4 teeman fonttia",
  editor_show_header_text: "N\xE4yt\xE4 malli ja laiteohjelmisto",
  editor_show_header_button_text: "N\xE4yt\xE4 otsakkeen painikkeet ja porttilaskuri",
  editor_show_panel_label_text: "N\xE4yt\xE4 etupaneelin teksti",
  editor_show_uplink_metrics_text: "N\xE4yt\xE4 uplink-nopeudet ja MLO-linkit",
  editor_show_speedtest_text: "N\xE4yt\xE4 nopeustestin tulokset",
  editor_telemetry_toggle_label: "Otsakkeen telemetria",
  editor_telemetry_toggle_text: "N\xE4yt\xE4 telemetriatiedot kortin otsakkeessa",
  editor_telemetry_toggle_hint: "K\xE4yt\xF6ss\xE4 oletuksena. Poista k\xE4yt\xF6st\xE4 piilottaaksesi CPU-, muisti- ja l\xE4mp\xF6tilarivit otsakkeesta.",
  telemetry_unavailable_title: "Telemetria ei ole saatavilla",
  telemetry_unavailable_body: "Valittu laite ei tarjoa seuraavia telemetriatietoja, joten n\xE4it\xE4 arvoja ei n\xE4ytet\xE4 otsakkeessa.",
  editor_colors_open: "Mukauta ulkoasua",
  editor_colors_open_hint: "Esikatsele fonttia, v\xE4rej\xE4 ja taustan peitt\xE4vyytt\xE4.",
  editor_colors_back: "Takaisin editoriin",
  editor_colors_apply: "Ota muutokset k\xE4ytt\xF6\xF6n",
  editor_colors_reset_all: "Nollaa kaikki v\xE4rit",
  editor_bg_opacity_label: "Kortin l\xE4pin\xE4kyvyys",
  warning_entity_header_cpu: "otsakkeen CPU-anturit",
  warning_entity_header_memory: "otsakkeen muistianturit",
  warning_entity_header_cpu_temperature: "otsakkeen CPU-l\xE4mp\xF6tila-anturit",
  warning_entity_header_temperature: "otsakkeen l\xE4mp\xF6tila-anturit"
};
TRANSLATIONS.pl = {
  ...TRANSLATIONS.en,
  reboot: "Uruchom ponownie",
  power_cycle: "Wy\u0142\u0105cz i w\u0142\u0105cz zasilanie PoE",
  ups_telemetry: "Telemetria UPS",
  power_telemetry: "Telemetria SmartPower",
  power_load: "Obci\u0105\u017Cenie AC",
  power_diagnostics: "Diagnostyka SmartPower i gniazd",
  power_preview: "Podgl\u0105d: pomiary i sterowanie SmartPower s\u0105 symulowane.",
  editor_power_telemetry_text: "Poka\u017C pomiary mocy urz\u0105dzenia",
  editor_power_telemetry_hint: "Poka\u017C dost\u0119pne zu\u017Cycie AC, limit mocy i obci\u0105\u017Cenie. Pomiary gniazd pozostaj\u0105 widoczne.",
  editor_power_panel_text: "Poka\u017C t\u0142o panelu gniazd",
  ups_outlets: "Gniazda",
  back_panel: "Panel tylny",
  ups_outlet_status: "Stan gniazda",
  ups_outlet_turn_on: "W\u0142\u0105cz gniazdo",
  ups_outlet_turn_off: "Wy\u0142\u0105cz gniazdo",
  ups_outlet_power: "Moc gniazda",
  ups_outlet_preview: "Podgl\u0105d: sterowanie i odczyty gniazd s\u0105 symulowane.",
  ups_load: "Obci\u0105\u017Cenie UPS",
  ups_power_budget: "Dost\u0119pna moc AC",
  ups_power_consumption: "\u0141\u0105czne zu\u017Cycie AC",
  ups_outlet_count: "{on} z {total} gniazd w\u0142\u0105czonych",
  ups_outlet_unknown_count: "{count} gniazd bez dost\u0119pnego stanu prze\u0142\u0105cznika",
  ups_outlet_switching: "Prze\u0142\u0105czanie\u2026",
  ups_outlet_action_failed: "Nie uda\u0142o si\u0119 prze\u0142\u0105czy\u0107 gniazda. Spr\xF3buj ponownie.",
  ups_outlet_no_confirmation: "Nie otrzymano nowego stanu. Sprawd\u017A urz\u0105dzenie przed ponown\u0105 pr\xF3b\u0105.",
  ups_confirm_outlet_off: "Wy\u0142\u0105czy\u0107 gniazdo \u201E{outlet}\u201D?",
  ups_preview: "Podgl\u0105d: pomiary i sterowanie UPS s\u0105 symulowane.",
  ups_diagnostics: "Diagnostyka UPS i gniazd",
  ups_diagnostics_disabled: "Wy\u0142\u0105czone encje",
  ups_diagnostics_unavailable: "Obecnie niedost\u0119pne",
  ups_diagnostics_not_exposed: "Nieudost\u0119pniane przez integracj\u0119",
  ups_diagnostics_not_exposed_hint: "Brak encji nie wskazuje, czy sprz\u0119t obs\u0142uguje funkcj\u0119. Sprawd\u017A encje urz\u0105dzenia w Home Assistant.",
  ups_outlet_control: "Sterowanie gniazdem",
  editor_default_outlet_label: "Pocz\u0105tkowo wybrane gniazdo",
  editor_default_outlet_first: "Pierwsze dost\u0119pne gniazdo",
  editor_default_outlet_hint: "U\u017Cywane przy wy\u0142\u0105czonych dynamicznych szczeg\xF3\u0142ach. Nazwy pochodz\u0105 z konsoli UniFi przez integracj\u0119.",
  editor_outlet_power_badges_text: "Poka\u017C moc na gniazdach",
  confirm_restart_action: "{action}: {target}?",
  editor_confirm_restart_actions_text: "Potwierd\u017A przed ponownym uruchomieniem albo wy\u0142\u0105czeniem i w\u0142\u0105czeniem zasilania",
  editor_confirm_outlet_off_text: "Potwierd\u017A przed wy\u0142\u0105czeniem gniazda",
  editor_confirm_outlet_off_hint: "Opcjonalne. Prosi o potwierdzenie tylko przy wy\u0142\u0105czaniu.",
  editor_ups_telemetry_text: "Poka\u017C telemetri\u0119 UPS",
  editor_ups_telemetry_hint: "Steruje podsumowaniem baterii, jej wska\u017Anikami i pomiarami UPS. Pomiary gniazd pozostaj\u0105 widoczne.",
  editor_back_panel_toggle_label: "Panel tylny",
  editor_back_panel_toggle_text: "Poka\u017C t\u0142o panelu tylnego",
  editor_back_panel_toggle_hint: "Domy\u015Blnie w\u0142\u0105czone. Ukryj t\u0142o, zachowuj\u0105c widoczne gniazda i porty sieciowe.",
  editor_dynamic_outlet_details_label: "Dynamiczne szczeg\xF3\u0142y gniazd",
  editor_dynamic_outlet_details_text: "Poka\u017C szczeg\xF3\u0142y po wybraniu gniazda",
  editor_dynamic_outlet_details_hint: "Pocz\u0105tkowo \u017Cadne gniazdo nie jest wybrane. Kliknij, aby pokaza\u0107 stan, moc i sterowanie; kliknij ponownie, aby je ukry\u0107.",
  editor_ups_layout_label: "Widok UPS",
  editor_ups_layout_combined: "Panel przedni i tylny",
  editor_ups_layout_hint: "Wybierz widok \u0142\u0105czony, tylko prz\xF3d z telemetri\u0105 albo panel tylny z portami i sterowaniem.",
  ups_battery_level: "Poziom baterii",
  ups_battery_runtime: "Czas pracy baterii",
  ups_output_power: "Moc wyj\u015Bciowa",
  ups_output_current: "Pr\u0105d wyj\u015Bciowy",
  ups_output_voltage: "Napi\u0119cie wyj\u015Bciowe",
  ups_input_voltage: "Napi\u0119cie wej\u015Bciowe",
  ups_bypass_voltage: "Napi\u0119cie obej\u015Bciowe",
  ups_output_power_factor: "Wyj\u015Bciowy wsp\xF3\u0142czynnik mocy",
  type_ups: "UPS",
  editor_default_uplink_port_label: "Pocz\u0105tkowy port uplink",
  editor_default_uplink_port_legacy: "Dotychczasowe dzia\u0142anie (pierwszy port)",
  editor_default_uplink_port_auto: "Automatycznie (aktywny uplink)",
  editor_default_uplink_port_hint: "Opcjonalne. Wyb\xF3r automatyczny i r\u0119czny uwzgl\u0119dnia tylko wyznaczone porty uplink urz\u0105dzenia.",
  editor_default_port_label: "Port pocz\u0105tkowy",
  editor_default_port_auto: "Automatycznie (aktywny port)",
  editor_default_port_hint: "Opcjonalne. Wyb\xF3r automatyczny i r\u0119czny uwzgl\u0119dnia porty zintegrowanego prze\u0142\u0105cznika.",
  editor_port_led_blink_label: "Animacja diod po\u0142\u0105czenia port\xF3w",
  editor_port_led_blink_text: "Miganie diod po\u0142\u0105czenia aktywnych port\xF3w",
  editor_port_led_blink_rj45_text: "Miganie diod po\u0142\u0105czenia RJ45",
  editor_port_led_blink_sfp_text: "Miganie diod po\u0142\u0105czenia SFP",
  editor_port_led_blink_speed_label: "Szybko\u015B\u0107 migania (1\u201310 na sekund\u0119)",
  editor_port_led_blink_hint: "Tylko opcjonalny efekt wizualny. Stan port\xF3w, wykrywanie ruchu i sterowanie pozostaj\u0105 bez zmian.",
  editor_trust_link_speed_ports_label: "Ufaj pr\u0119dko\u015Bci \u0142\u0105cza 10 Mbit/s na portach",
  editor_trust_link_speed_ports_hint: "Wybieraj tylko porty z rzeczywistym po\u0142\u0105czeniem 10 Mbit/s. Wy\u0142\u0105cza to ochron\u0119 przed b\u0142\u0119dnie zg\u0142aszanymi \u0142\u0105czami dla wybranego portu.",
  editor_header_label: "Nag\u0142\xF3wek",
  editor_font_scale: "Rozmiar czcionki",
  editor_reset_font_scale: "Przywr\xF3\u0107 rozmiar czcionki",
  editor_use_theme_font: "U\u017Cyj czcionki motywu",
  editor_show_header_text: "Poka\u017C model i oprogramowanie sprz\u0119towe",
  editor_show_header_button_text: "Poka\u017C przyciski w nag\u0142\xF3wku i licznik port\xF3w",
  editor_show_panel_label_text: "Poka\u017C etykiet\u0119 panelu przedniego",
  editor_show_uplink_metrics_text: "Poka\u017C pr\u0119dko\u015Bci \u0142\u0105cza nadrz\u0119dnego i \u0142\u0105cza MLO",
  editor_show_speedtest_text: "Poka\u017C wyniki testu pr\u0119dko\u015Bci",
  editor_telemetry_toggle_label: "Telemetria nag\u0142\xF3wka",
  editor_telemetry_toggle_text: "Poka\u017C dane telemetryczne w nag\u0142\xF3wku karty",
  editor_telemetry_toggle_hint: "Domy\u015Blnie w\u0142\u0105czone. Wy\u0142\u0105cz, aby ukry\u0107 w nag\u0142\xF3wku wiersze CPU, pami\u0119ci i temperatury.",
  telemetry_unavailable_title: "Telemetria niedost\u0119pna",
  telemetry_unavailable_body: "Wybrane urz\u0105dzenie nie udost\u0119pnia nast\u0119puj\u0105cych danych telemetrycznych, dlatego te warto\u015Bci nie s\u0105 pokazywane w nag\u0142\xF3wku.",
  editor_colors_open: "Dostosuj wygl\u0105d",
  editor_colors_open_hint: "Zobacz podgl\u0105d czcionki, kolor\xF3w i krycia t\u0142a.",
  editor_colors_back: "Wr\xF3\u0107 do edytora",
  editor_colors_apply: "Zastosuj zmiany",
  editor_colors_reset_all: "Resetuj wszystkie kolory",
  editor_bg_opacity_label: "Przezroczysto\u015B\u0107 karty",
  warning_entity_header_cpu: "czujniki CPU w nag\u0142\xF3wku",
  warning_entity_header_memory: "czujniki pami\u0119ci w nag\u0142\xF3wku",
  warning_entity_header_cpu_temperature: "czujniki temperatury CPU w nag\u0142\xF3wku",
  warning_entity_header_temperature: "czujniki temperatury w nag\u0142\xF3wku"
};
TRANSLATIONS.cs = {
  ...TRANSLATIONS.en,
  reboot: "Restartovat",
  power_cycle: "Vypnout a zapnout nap\xE1jen\xED PoE",
  ups_telemetry: "Telemetrie UPS",
  power_telemetry: "Telemetrie SmartPower",
  power_load: "Zat\xED\u017Een\xED AC",
  power_diagnostics: "Diagnostika SmartPower a z\xE1suvek",
  power_preview: "N\xE1hled: m\u011B\u0159en\xED a ovl\xE1d\xE1n\xED SmartPower jsou simulovan\xE9.",
  editor_power_telemetry_text: "Zobrazit m\u011B\u0159en\xED v\xFDkonu za\u0159\xEDzen\xED",
  editor_power_telemetry_hint: "Zobrazit dostupnou spot\u0159ebu AC, limit v\xFDkonu a zat\xED\u017Een\xED. M\u011B\u0159en\xED z\xE1suvek z\u016Fst\xE1vaj\xED viditeln\xE1.",
  editor_power_panel_text: "Zobrazit pozad\xED panelu z\xE1suvek",
  ups_outlets: "Z\xE1suvky",
  back_panel: "Zadn\xED panel",
  ups_outlet_status: "Stav z\xE1suvky",
  ups_outlet_turn_on: "Zapnout z\xE1suvku",
  ups_outlet_turn_off: "Vypnout z\xE1suvku",
  ups_outlet_power: "V\xFDkon z\xE1suvky",
  ups_outlet_preview: "N\xE1hled: ovl\xE1d\xE1n\xED a m\u011B\u0159en\xE9 hodnoty z\xE1suvek jsou simulovan\xE9.",
  ups_load: "Zat\xED\u017Een\xED UPS",
  ups_power_budget: "Dostupn\xFD v\xFDkon AC",
  ups_power_consumption: "Celkov\xE1 spot\u0159eba AC",
  ups_outlet_count: "{on} z {total} z\xE1suvek zapnuto",
  ups_outlet_unknown_count: "{count} z\xE1suvek bez dostupn\xE9ho stavu sp\xEDna\u010De",
  ups_outlet_switching: "P\u0159ep\xEDn\xE1n\xED\u2026",
  ups_outlet_action_failed: "Z\xE1suvku se nepoda\u0159ilo p\u0159epnout. Zkuste to znovu.",
  ups_outlet_no_confirmation: "Nebyl p\u0159ijat aktualizovan\xFD stav. P\u0159ed dal\u0161\xEDm pokusem zkontrolujte za\u0159\xEDzen\xED.",
  ups_confirm_outlet_off: "Vypnout z\xE1suvku \u201E{outlet}\u201C?",
  ups_preview: "N\xE1hled: m\u011B\u0159en\xED a ovl\xE1d\xE1n\xED UPS jsou simulovan\xE9.",
  ups_diagnostics: "Diagnostika UPS a z\xE1suvek",
  ups_diagnostics_disabled: "Zak\xE1zan\xE9 entity",
  ups_diagnostics_unavailable: "Aktu\xE1ln\u011B nedostupn\xE9",
  ups_diagnostics_not_exposed: "Integrace neposkytuje",
  ups_diagnostics_not_exposed_hint: "Chyb\u011Bj\xEDc\xED entity neukazuj\xED, zda hardware funkci podporuje. Zkontrolujte entity za\u0159\xEDzen\xED v Home Assistant.",
  ups_outlet_control: "Ovl\xE1d\xE1n\xED z\xE1suvky",
  editor_default_outlet_label: "Po\u010D\xE1te\u010Dn\xED z\xE1suvka",
  editor_default_outlet_first: "Prvn\xED dostupn\xE1 z\xE1suvka",
  editor_default_outlet_hint: "Pou\u017E\xEDv\xE1 se p\u0159i vypnut\xFDch dynamick\xFDch podrobnostech. N\xE1zvy poch\xE1zej\xED z UniFi Console p\u0159es integraci.",
  editor_outlet_power_badges_text: "Zobrazit v\xFDkon na z\xE1suvk\xE1ch",
  confirm_restart_action: "{action}: {target}?",
  editor_confirm_restart_actions_text: "Potvrdit p\u0159ed restartem nebo vypnut\xEDm a zapnut\xEDm nap\xE1jen\xED",
  editor_confirm_outlet_off_text: "Potvrdit p\u0159ed vypnut\xEDm z\xE1suvky",
  editor_confirm_outlet_off_hint: "Voliteln\xE9. Po\u017Eaduje potvrzen\xED pouze p\u0159i vypnut\xED.",
  editor_ups_telemetry_text: "Zobrazit telemetrii UPS",
  editor_ups_telemetry_hint: "\u0158\xEDd\xED p\u0159ehled baterie, jej\xED indik\xE1tory a m\u011B\u0159en\xED UPS. M\u011B\u0159en\xED z\xE1suvek z\u016Fst\xE1vaj\xED viditeln\xE9.",
  editor_back_panel_toggle_label: "Zadn\xED panel",
  editor_back_panel_toggle_text: "Zobrazit pozad\xED zadn\xEDho panelu",
  editor_back_panel_toggle_hint: "Ve v\xFDchoz\xEDm stavu zapnuto. Skryjte pozad\xED a ponechte z\xE1suvky a s\xED\u0165ov\xE9 porty viditeln\xE9.",
  editor_dynamic_outlet_details_label: "Dynamick\xE9 podrobnosti z\xE1suvek",
  editor_dynamic_outlet_details_text: "Zobrazit podrobnosti p\u0159i v\xFDb\u011Bru z\xE1suvky",
  editor_dynamic_outlet_details_hint: "Za\u010D\xEDn\xE1 bez vybran\xE9 z\xE1suvky. Kliknut\xEDm zobraz\xEDte stav, v\xFDkon a ovl\xE1d\xE1n\xED; dal\u0161\xEDm kliknut\xEDm je skryjete.",
  editor_ups_layout_label: "Zobrazen\xED UPS",
  editor_ups_layout_combined: "P\u0159edn\xED a zadn\xED panel",
  editor_ups_layout_hint: "Vyberte kombinovan\xE9 zobrazen\xED, pouze p\u0159edn\xED stranu s telemetri\xED nebo zadn\xED panel s porty a ovl\xE1d\xE1n\xEDm.",
  ups_battery_level: "\xDArove\u0148 baterie",
  ups_battery_runtime: "Doba provozu na baterii",
  ups_output_power: "V\xFDstupn\xED v\xFDkon",
  ups_output_current: "V\xFDstupn\xED proud",
  ups_output_voltage: "V\xFDstupn\xED nap\u011Bt\xED",
  ups_input_voltage: "Vstupn\xED nap\u011Bt\xED",
  ups_bypass_voltage: "Nap\u011Bt\xED bypassu",
  ups_output_power_factor: "V\xFDstupn\xED \xFA\u010Din\xEDk",
  type_ups: "UPS",
  editor_default_uplink_port_label: "Po\u010D\xE1te\u010Dn\xED uplink port",
  editor_default_uplink_port_legacy: "Dosavadn\xED chov\xE1n\xED (prvn\xED port)",
  editor_default_uplink_port_auto: "Automaticky (aktivn\xED uplink)",
  editor_default_uplink_port_hint: "Voliteln\xE9. Automatick\xFD a ru\u010Dn\xED v\xFDb\u011Br pou\u017E\xEDv\xE1 pouze ur\u010Den\xE9 uplink porty za\u0159\xEDzen\xED.",
  editor_default_port_label: "Po\u010D\xE1te\u010Dn\xED port",
  editor_default_port_auto: "Automaticky (aktivn\xED port)",
  editor_default_port_hint: "Voliteln\xE9. Automatick\xFD a ru\u010Dn\xED v\xFDb\u011Br pou\u017E\xEDv\xE1 porty integrovan\xE9ho p\u0159ep\xEDna\u010De.",
  editor_port_led_blink_label: "Animace kontrolek p\u0159ipojen\xED port\u016F",
  editor_port_led_blink_text: "Blik\xE1n\xED kontrolek p\u0159ipojen\xFDch port\u016F",
  editor_port_led_blink_rj45_text: "Blik\xE1n\xED kontrolek p\u0159ipojen\xED RJ45",
  editor_port_led_blink_sfp_text: "Blik\xE1n\xED kontrolek p\u0159ipojen\xED SFP",
  editor_port_led_blink_speed_label: "Rychlost blik\xE1n\xED (1\u201310 za sekundu)",
  editor_port_led_blink_hint: "Pouze voliteln\xFD vizu\xE1ln\xED efekt. Stav port\u016F, detekce provozu a ovl\xE1d\xE1n\xED z\u016Fst\xE1vaj\xED beze zm\u011Bny.",
  editor_trust_link_speed_ports_label: "D\u016Fv\u011B\u0159ovat rychlosti linky 10 Mbit/s na portech",
  editor_trust_link_speed_ports_hint: "Vyberte pouze porty se skute\u010Dn\xFDm p\u0159ipojen\xEDm 10 Mbit/s. T\xEDm se pro vybran\xFD port vypne ochrana proti chybn\u011B hl\xE1\u0161en\xFDm link\xE1m.",
  editor_header_label: "Z\xE1hlav\xED",
  editor_font_scale: "Velikost p\xEDsma",
  editor_reset_font_scale: "Obnovit velikost p\xEDsma",
  editor_use_theme_font: "Pou\u017E\xEDt p\xEDsmo motivu",
  editor_show_header_text: "Zobrazit model a firmware",
  editor_show_header_button_text: "Zobrazit tla\u010D\xEDtka v z\xE1hlav\xED a po\u010D\xEDtadlo port\u016F",
  editor_show_panel_label_text: "Zobrazit popisek p\u0159edn\xEDho panelu",
  editor_show_uplink_metrics_text: "Zobrazit rychlosti uplinku a spojen\xED MLO",
  editor_show_speedtest_text: "Zobrazit v\xFDsledky testu rychlosti",
  editor_telemetry_toggle_label: "Telemetrie z\xE1hlav\xED",
  editor_telemetry_toggle_text: "Zobrazit telemetrii v z\xE1hlav\xED karty",
  editor_telemetry_toggle_hint: "Ve v\xFDchoz\xEDm stavu zapnuto. Vypnut\xEDm skryjete \u0159\xE1dky CPU, pam\u011Bti a teploty v z\xE1hlav\xED.",
  telemetry_unavailable_title: "Telemetrie nen\xED dostupn\xE1",
  telemetry_unavailable_body: "Vybran\xE9 za\u0159\xEDzen\xED neposkytuje n\xE1sleduj\xEDc\xED telemetrick\xE1 data, proto se tyto hodnoty v z\xE1hlav\xED nezobrazuj\xED.",
  editor_colors_open: "P\u0159izp\u016Fsobit vzhled",
  editor_colors_open_hint: "Zobrazte n\xE1hled p\xEDsma, barev a kryt\xED pozad\xED.",
  editor_colors_back: "Zp\u011Bt do editoru",
  editor_colors_apply: "Pou\u017E\xEDt zm\u011Bny",
  editor_colors_reset_all: "Resetovat v\u0161echny barvy",
  editor_bg_opacity_label: "Pr\u016Fhlednost karty",
  warning_entity_header_cpu: "senzory CPU v z\xE1hlav\xED",
  warning_entity_header_memory: "senzory pam\u011Bti v z\xE1hlav\xED",
  warning_entity_header_cpu_temperature: "senzory teploty CPU v z\xE1hlav\xED",
  warning_entity_header_temperature: "senzory teploty v z\xE1hlav\xED"
};
function getTranslations(lang) {
  if (!lang) return TRANSLATIONS.en;
  const short = String(lang).trim().split(/[-_]/)[0].toLowerCase();
  return TRANSLATIONS[short] || TRANSLATIONS.en;
}
function t(hass, key) {
  const lang = hass?.language || hass?.locale?.language || "en";
  const strings = getTranslations(lang);
  return strings[key] ?? TRANSLATIONS.en[key] ?? key;
}

// src/ups.js
var UPS_TELEMETRY_KEYS = [
  "ups_battery_level",
  "ups_battery_runtime",
  "ups_output_power",
  "ups_output_current",
  "ups_output_voltage",
  "ups_input_voltage",
  "ups_bypass_voltage",
  "ups_output_power_factor"
];
function numberState(hass, entityId) {
  const raw = hass?.states?.[entityId]?.state;
  if (raw == null || String(raw).trim() === "") return null;
  const number = Number(String(raw).replace(",", "."));
  return Number.isFinite(number) && number >= 0 ? number : null;
}
function getUpsBatteryLevel(hass, context) {
  const level = context?.fake_device ? context.preview_ups?.battery_level : numberState(hass, context?.ups_battery_level_entity);
  return Number.isFinite(level) && level >= 0 && level <= 100 ? level : null;
}
function getUpsRuntimeSeconds(hass, context) {
  if (context?.fake_device) return context.preview_ups?.battery_runtime ?? null;
  const entityId = context?.ups_battery_runtime_entity;
  const value = numberState(hass, entityId);
  if (value == null) return null;
  const unit = String(hass?.states?.[entityId]?.attributes?.unit_of_measurement || "s").toLowerCase();
  const factor = {
    s: 1,
    sec: 1,
    second: 1,
    seconds: 1,
    min: 60,
    minute: 60,
    minutes: 60,
    h: 3600,
    hr: 3600,
    hour: 3600,
    hours: 3600,
    d: 86400,
    day: 86400,
    days: 86400
  }[unit];
  return factor ? value * factor : null;
}
function formatUpsNumber(hass, value, options = {}) {
  try {
    return new Intl.NumberFormat(hass?.language || hass?.locale?.language || "en", options).format(value);
  } catch {
    return new Intl.NumberFormat("en", options).format(value);
  }
}
function formatUpsRuntime(hass, seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "\u2014";
  const rounded = Math.floor(seconds);
  const unit = (value, name) => formatUpsNumber(hass, value, { style: "unit", unit: name, unitDisplay: "short" });
  if (rounded < 60) return unit(rounded, "second");
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor(rounded % 3600 / 60);
  return hours ? [unit(hours, "hour"), ...minutes ? [unit(minutes, "minute")] : []].join(" ") : unit(minutes, "minute");
}
function powerWatts(hass, entityId) {
  const value = numberState(hass, entityId);
  const unit = String(hass?.states?.[entityId]?.attributes?.unit_of_measurement || "").toLowerCase();
  if (value == null || !["w", "kw"].includes(unit)) return null;
  return value * (unit === "kw" ? 1e3 : 1);
}
function getUpsLoad(hass, context) {
  const preview = context?.preview_power || context?.preview_ups;
  const budget = context?.fake_device ? preview?.power_budget : powerWatts(hass, context?.ups_power_budget_entity);
  const consumption = context?.fake_device ? preview?.power_consumption : powerWatts(hass, context?.ups_power_consumption_entity);
  if (!Number.isFinite(budget) || budget <= 0 || !Number.isFinite(consumption) || consumption < 0) return null;
  const percent = consumption / budget * 100;
  return Number.isFinite(percent) ? { budget, consumption, percent } : null;
}
function normalizeDefaultOutlet(value) {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const index = Number(value);
  return Number.isInteger(index) && index > 0 ? index : null;
}
function getDefaultUpsOutlet(outlets, value) {
  return (outlets || []).find((outlet) => outlet.index === normalizeDefaultOutlet(value)) || outlets?.[0] || null;
}
function getUpsEntityDiagnostics(context, hass, showTelemetry = true) {
  if (!["ups", "power_distribution"].includes(context?.type) || context?.fake_device) return [];
  const entities = context.all_entities || context.telemetry_entities || context.entities || [];
  const rows = [];
  const check = (key, candidates, label = "") => {
    const enabled = candidates.filter((entity) => !entity.disabled_by);
    if (enabled.some((entity) => {
      const state = hass?.states?.[entity.entity_id]?.state;
      return state != null && !["", "unknown", "unavailable"].includes(String(state));
    })) return;
    rows.push({ key, label, status: enabled.length ? "unavailable" : candidates.length ? "disabled" : "not_exposed" });
  };
  const sensorCandidates = (feature, translationKey = feature, entityId = null) => entities.filter(
    (entity) => String(entity.entity_id || "").startsWith("sensor.") && (entity.entity_id === entityId || parseUnifiDeviceUniqueId(entity.unique_id)?.feature === feature || entity.translation_key === translationKey)
  );
  if (showTelemetry) {
    const keys = context.type === "ups" ? UPS_TELEMETRY_KEYS.filter((key) => !["ups_input_voltage", "ups_bypass_voltage"].includes(key)) : [];
    const model = context.layout?.modelKey ?? resolveModelKey(context.device ?? context.identity ?? context);
    if (MODEL_REGISTRY[model]?.upsFrontDisplay) keys.push("ups_input_voltage");
    if (model === "USWDA25") keys.push("ups_bypass_voltage");
    for (const key of keys) check(key, sensorCandidates(key, key, context[`${key}_entity`]));
    const acChecks = [
      ["ups_power_budget", "ac_power_budget", "smartpower_ac_power_budget"],
      ["ups_power_consumption", "ac_power_consumption", "smartpower_ac_power_consumption"]
    ].map(([key, feature, tk]) => ({ key, candidates: sensorCandidates(feature, tk, context[`${key}_entity`]) }));
    if (acChecks.some((item) => item.candidates.length)) {
      for (const item of acChecks) check(item.key, item.candidates);
    }
  }
  const outlets = /* @__PURE__ */ new Map();
  const mac = normalizeMac(context.identity?.primary_mac);
  for (const entity of entities) {
    const parsed = parseUnifiOutletUniqueId(entity.unique_id);
    if (!parsed || mac && parsed.mac !== mac) continue;
    const domain = String(entity.entity_id || "").split(".")[0];
    if (parsed.feature === "outlet_control" && domain !== "switch" || parsed.feature === "outlet_power" && domain !== "sensor") continue;
    const group = outlets.get(parsed.outlet) || { control: [], power: [] };
    group[parsed.feature === "outlet_control" ? "control" : "power"].push(entity);
    outlets.set(parsed.outlet, group);
  }
  if (!outlets.size) check("ups_outlets", []);
  for (const [index, group] of Array.from(outlets).sort(([a], [b]) => a - b)) {
    const control = group.control[0];
    const power = group.power[0];
    const label = control?.child_device_name || power?.child_device_name || control?.original_name || power?.translation_placeholders?.outlet_name || control?.name || `Outlet ${index}`;
    check("ups_outlet_control", group.control, label);
    if (context.type === "ups" || group.power.length) check("ups_outlet_power", group.power, label);
  }
  return rows;
}

// src/unifi-device-card-editor.js
function slotPortType(slot) {
  const key = String(slot.key || "").toLowerCase();
  if (key === "wan" || key === "wan2") return "wan";
  if (key.includes("sfp_wan") || key.includes("wan_sfp")) return "sfp_wan";
  if (key.includes("sfp")) return "sfp";
  return "lan";
}
function slotDropdownLabel(slot, tFn) {
  const type = slotPortType(slot);
  const portNum = slot.port != null ? ` (${tFn("port_label")} ${slot.port})` : "";
  switch (type) {
    case "wan":
      return `${slot.label}${portNum}`;
    case "sfp_wan":
      return `${slot.label}${portNum} \u2014 ${tFn("editor_wan_port_sfpwan")}`;
    case "sfp":
      return `${slot.label}${portNum} \u2014 ${tFn("editor_wan_port_sfp")}`;
    default:
      return `${slot.label}${portNum} \u2014 ${tFn("editor_wan_port_lan")}`;
  }
}
function buildGatewayRoleOptions(layout, tFn, { includeNone = false } = {}) {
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
      port: slot.port ?? null
    });
  }
  const allPortNums = (layout.rows || []).flat();
  for (const portNum of allPortNums) {
    options.push({
      value: `port_${portNum}`,
      label: `${tFn("port_label")} ${portNum} \u2014 ${tFn("editor_wan_port_lan")}`,
      type: "lan",
      port: portNum
    });
  }
  const seen = /* @__PURE__ */ new Set();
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
  if (normalized !== "auto") return normalized;
  const defaultSlot = (layout?.specialSlots || []).find((slot) => slot.key === roleKey);
  if (!defaultSlot) return roleKey === "wan2" ? "none" : "auto";
  return defaultSlot.port != null ? `port_${defaultSlot.port}` : defaultSlot.key;
}
function roleSelectionsConflict(a, aRole, b, bRole, layout) {
  const resolvedA = resolveSelectionForConflict(a, aRole, layout);
  const resolvedB = resolveSelectionForConflict(b, bRole, layout);
  if (resolvedA === "none" || resolvedB === "none") return false;
  return resolvedA === resolvedB;
}
function clampOpacity(value) {
  const num = Number.parseInt(value, 10);
  if (!Number.isFinite(num)) return 100;
  return Math.min(100, Math.max(0, num));
}
function normalizePortsPerRow(value) {
  const num = Number.parseInt(value, 10);
  if (!Number.isFinite(num) || num < 1) return void 0;
  return Math.min(24, num);
}
function clampPortSize(value) {
  const num = Number.parseInt(value, 10);
  if (!Number.isFinite(num)) return 36;
  return Math.min(52, Math.max(24, num));
}
function clampApScale(value) {
  const num = Number.parseInt(value, 10);
  if (!Number.isFinite(num)) return 100;
  return Math.min(140, Math.max(25, num));
}
function normalizePortLedBlinkSpeed(value) {
  const speed = Number(value);
  if (!Number.isFinite(speed)) return 1;
  return Math.min(1, Math.max(0.1, speed));
}
function portLedBlinkRate(value) {
  return Math.min(10, Math.max(1, Math.round(1 / normalizePortLedBlinkSpeed(value))));
}
function portLedBlinkSpeedFromRate(value) {
  const rate = Math.min(10, Math.max(1, Number.parseInt(value, 10) || 1));
  return Number((1 / rate).toFixed(3));
}
function escapeHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeAttr(value) {
  return escapeHtml(value).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
var COLOR_SLOTS = [
  { key: "background_color", token: "background", cssVar: "--udc-card-bg", fallback: "var(--card-background-color)" },
  { key: "title_color", token: "title", cssVar: "--udc-title-color", fallback: "var(--primary-text-color, #e2e8f0)" },
  { key: "telemetry_color", token: "telemetry", cssVar: "--udc-telemetry-color", fallback: "var(--primary-text-color, #e2e8f0)" },
  { key: "label_color", token: "label", cssVar: "--udc-label-color", fallback: "var(--secondary-text-color, #6f7d90)" },
  { key: "value_color", token: "value", cssVar: "--udc-value-color", fallback: "var(--primary-text-color, #e2e8f0)" },
  { key: "meta_color", token: "meta", cssVar: "--udc-meta-color", fallback: "var(--udc-muted, #6f7d90)" },
  { key: "port_label_color", token: "port_label", cssVar: "--udc-port-label-color", fallback: "#646a76" },
  { key: "special_port_label_color", token: "special_port_label", cssVar: "--udc-special-port-label-color", fallback: "#646a76" },
  { key: "ap_led_color", token: "ap_led", cssVar: "--udc-ap-led-color", fallback: "#0000ff" },
  { key: "button_color", token: "button", cssVar: "--udc-button-bg", fallback: "#0090d9" },
  { key: "button_text_color", token: "button_text", cssVar: "--udc-button-text-color", fallback: "#ffffff" },
  { key: "button_secondary_color", token: "button_secondary", cssVar: "--udc-button-secondary-bg", fallback: "#262b34" },
  { key: "button_secondary_text_color", token: "button_secondary_text", cssVar: "--udc-button-secondary-text-color", fallback: "#e2e8f0" },
  { key: "button_border_color", token: "button_border", cssVar: "--udc-button-border-color", fallback: "#3b4350" }
];
var COLOR_SLOT_BY_KEY = Object.fromEntries(COLOR_SLOTS.map((slot) => [slot.key, slot]));
function colorSlotLabel(tFn, key) {
  const slot = COLOR_SLOT_BY_KEY[key];
  if (!slot) return key;
  return tFn(`editor_color_slot_${slot.token}`);
}
function parseColorWithAlpha(raw) {
  const value = String(raw || "").trim();
  if (!value) return null;
  const hex8 = value.match(/^#([\da-f]{8})$/i);
  if (hex8) {
    const part = hex8[1];
    return {
      hex: `#${part.slice(0, 6).toLowerCase()}`,
      alpha: Math.round(Number.parseInt(part.slice(6, 8), 16) / 255 * 100)
    };
  }
  const hex6 = value.match(/^#([\da-f]{6})$/i);
  if (hex6) return { hex: `#${hex6[1].toLowerCase()}`, alpha: 100 };
  const rgba = value.match(/^rgba?\((.+)\)$/i);
  if (rgba) {
    const parts = rgba[1].split(",").map((part) => part.trim());
    if (parts.length >= 3) {
      const r = Math.min(255, Math.max(0, Number.parseFloat(parts[0]) || 0));
      const g = Math.min(255, Math.max(0, Number.parseFloat(parts[1]) || 0));
      const b = Math.min(255, Math.max(0, Number.parseFloat(parts[2]) || 0));
      const aRaw = parts[3] != null ? Number.parseFloat(parts[3]) : 1;
      const a = Number.isFinite(aRaw) ? Math.min(1, Math.max(0, aRaw)) : 1;
      const toHex = (num) => num.toString(16).padStart(2, "0");
      return {
        hex: `#${toHex(Math.round(r))}${toHex(Math.round(g))}${toHex(Math.round(b))}`,
        alpha: Math.round(a * 100)
      };
    }
  }
  return null;
}
function normalizeHexColor(value) {
  const hex = String(value || "").trim().toLowerCase();
  if (!/^#([\da-f]{3}|[\da-f]{6})$/i.test(hex)) return null;
  if (hex.length === 7) return hex;
  const [r, g, b] = hex.slice(1).split("");
  return `#${r}${r}${g}${g}${b}${b}`;
}
function normalizeSpecialPortNumbers(value) {
  if (!Array.isArray(value)) return [];
  const normalized = value.map((entry) => Number(entry)).filter((num) => Number.isInteger(num) && num > 0);
  return Array.from(new Set(normalized)).sort((a, b) => a - b);
}
function collectLayoutPorts(layout) {
  if (!layout) return [];
  const numbered = (layout.rows || []).flat().filter((port) => Number.isInteger(port) && port > 0);
  const specials = (layout.specialSlots || []).map((slot) => slot?.port).filter((port) => Number.isInteger(port) && port > 0);
  const declared = Array.from(/* @__PURE__ */ new Set([...numbered, ...specials])).sort((a, b) => a - b);
  if (declared.length) return declared;
  const portCount = Number(layout.portCount);
  if (!Number.isInteger(portCount) || portCount < 1) return [];
  return Array.from({ length: portCount }, (_, index) => index + 1);
}
function collectDefaultSpecialPorts(layout) {
  if (!layout) return [];
  return Array.from(
    new Set(
      (layout.specialSlots || []).map((slot) => slot?.port).filter((port) => Number.isInteger(port) && port > 0)
    )
  ).sort((a, b) => a - b);
}
function hasExplicitSpecialPorts(config) {
  return Object.prototype.hasOwnProperty.call(config || {}, "special_ports");
}
function resolveSelectedSpecialPorts(config, layout) {
  const configured = normalizeSpecialPortNumbers(config?.special_ports);
  if (hasExplicitSpecialPorts(config)) return configured;
  return collectDefaultSpecialPorts(layout);
}
var UnifiDeviceCardEditor = class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._devices = [];
    this._loading = false;
    this._loaded = false;
    this._error = "";
    this._hass = null;
    this._loadToken = 0;
    this._retryAt = 0;
    this._retryTimer = null;
    this._entityHint = null;
    this._entityHintLoading = false;
    this._entityHintToken = 0;
    this._rendered = false;
    this._deviceCtx = null;
    this._deviceCtxLoading = false;
    this._deviceCtxToken = 0;
    this._lastHintDeviceId = null;
    this._lastCtxDeviceId = null;
    this._editorStep = "main";
    this._draftColors = {};
    this._draftButtonThemeStyle = true;
    this._draftButtonDefaultColor = true;
    this._activeColorSlot = "";
    this._colorStepBaseConfig = null;
    this._trustLinkSpeedPortsExpanded = false;
    this._portLedBlinkExpanded = false;
    this._defaultUplinkPortExpanded = false;
  }
  connectedCallback() {
    this._scheduleRetry();
  }
  disconnectedCallback() {
    clearTimeout(this._retryTimer);
    this._retryTimer = null;
  }
  _resetRegistry() {
    clearTimeout(this._retryTimer);
    this._retryTimer = null;
    this._retryAt = 0;
    ++this._loadToken;
    ++this._entityHintToken;
    ++this._deviceCtxToken;
    this._devices = [];
    this._loaded = false;
    this._loading = false;
    this._entityHint = null;
    this._entityHintLoading = false;
    this._deviceCtx = null;
    this._deviceCtxLoading = false;
    this._lastHintDeviceId = null;
    this._lastCtxDeviceId = null;
  }
  _scheduleRetry() {
    if (!this.isConnected || !this._retryAt || this._retryTimer !== null) return;
    this._retryTimer = setTimeout(() => {
      this._retryTimer = null;
      this._retryAt = 0;
      this._loadDevices();
      const deviceId = this._config.device_id;
      if (deviceId && !deviceId.startsWith("fake:")) {
        this._loadEntityHint(deviceId);
        this._loadDeviceCtx(deviceId);
      }
    }, Math.max(0, this._retryAt - Date.now()));
  }
  setConfig(config) {
    const prevDeviceId = this._config?.device_id || "";
    const prevFakeMode = this._config?.fake_device === true;
    this._config = config || {};
    const nextFakeMode = this._config?.fake_device === true;
    this._syncDraftColors();
    const nextDeviceId = this._config?.device_id || "";
    if (prevFakeMode !== nextFakeMode) {
      this._resetRegistry();
      if (this._hass) this._loadDevices();
    }
    const selectionMatchesMode = nextFakeMode ? nextDeviceId.startsWith("fake:") : !nextDeviceId.startsWith("fake:");
    if (this._hass && nextDeviceId && selectionMatchesMode) {
      if (nextDeviceId !== prevDeviceId) {
        ++this._entityHintToken;
        ++this._deviceCtxToken;
        this._entityHint = null;
        this._deviceCtx = null;
        this._lastHintDeviceId = null;
        this._lastCtxDeviceId = null;
        if (!nextFakeMode) this._loadEntityHint(nextDeviceId);
      }
      if (nextDeviceId !== prevDeviceId || !this._deviceCtx) {
        this._loadDeviceCtx(nextDeviceId);
      }
    } else {
      ++this._entityHintToken;
      ++this._deviceCtxToken;
      this._entityHintLoading = false;
      this._deviceCtxLoading = false;
      this._entityHint = null;
      this._deviceCtx = null;
      this._lastHintDeviceId = null;
      this._lastCtxDeviceId = null;
    }
    if (this._rendered) {
      this._patchFields();
      this._patchWarning();
    } else {
      this._render();
    }
  }
  set hass(hass) {
    if (this._hass && this._hass.connection !== hass?.connection) this._resetRegistry();
    this._hass = hass;
    if (!this._loaded && !this._loading && !this._retryAt) {
      this._loadDevices();
    }
    const deviceId = this._config?.device_id || "";
    if (deviceId) {
      if (this._config?.fake_device !== true && deviceId !== this._lastHintDeviceId) {
        this._loadEntityHint(deviceId);
      }
      if (deviceId !== this._lastCtxDeviceId || !this._deviceCtx && !this._deviceCtxLoading && !this._retryAt) {
        this._loadDeviceCtx(deviceId);
      }
    }
    if (isOutletDeviceType(this._deviceCtx?.type)) this._patchWarning();
  }
  _t(key) {
    return t(this._hass, key);
  }
  _syncDraftColors() {
    const nextDraft = {};
    for (const slot of COLOR_SLOTS) {
      if (this._config?.[slot.key]) nextDraft[slot.key] = this._config[slot.key];
    }
    this._draftColors = nextDraft;
    this._draftFontScale = normalizeFontScale(this._config?.font_scale);
    this._draftThemeFont = this._config?.use_theme_font === true;
    this._draftOpacity = clampOpacity(this._config?.background_opacity);
    this._draftButtonThemeStyle = this._config?.button_theme_style !== false;
    this._draftButtonDefaultColor = this._config?.button_default_color !== false;
  }
  _apHasRgbLedControl() {
    if (!this._hass?.states) return false;
    const ledSwitchEntity = this._deviceCtx?.led_switch_entity;
    const ledColorEntity = this._deviceCtx?.led_color_entity;
    if (!ledSwitchEntity && !ledColorEntity) return false;
    const candidates = [ledSwitchEntity, ledColorEntity].filter(Boolean);
    const hasRgbAttr = candidates.some(
      (entityId) => Array.isArray(this._hass?.states?.[entityId]?.attributes?.rgb_color)
    );
    if (hasRgbAttr) return true;
    if (!ledColorEntity) return false;
    const raw = String(this._hass.states?.[ledColorEntity]?.state || "").trim().toLowerCase();
    return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw) || /^rgb\(/i.test(raw);
  }
  _resolveSlotPickerHex(slot) {
    if (!slot) return "#1f2937";
    const draft = parseColorWithAlpha(this._draftColors[slot.key] || "")?.hex;
    if (draft) return draft;
    const fallback = parseColorWithAlpha(slot.fallback || "")?.hex;
    if (fallback) return fallback;
    const fallbackHexMatch = String(slot.fallback || "").match(/#([\da-f]{6}|[\da-f]{3})/i);
    const fallbackHex = normalizeHexColor(fallbackHexMatch ? `#${fallbackHexMatch[1]}` : "");
    if (fallbackHex) return fallbackHex;
    if (slot.key === "background_color" && typeof getComputedStyle === "function") {
      const fromHost = getComputedStyle(this).getPropertyValue("--card-background-color");
      const fromRoot = getComputedStyle(document.documentElement).getPropertyValue("--card-background-color");
      const resolved = parseColorWithAlpha(String(fromHost || fromRoot || "").trim())?.hex;
      if (resolved) return resolved;
    }
    return "#1f2937";
  }
  async _loadDevices() {
    if (!this._hass) return;
    this._loading = true;
    this._error = "";
    this._render();
    const token = ++this._loadToken;
    try {
      const { devices, retryAt } = await loadUnifiDevices(this._hass, this._config);
      if (token !== this._loadToken) return;
      this._devices = devices;
      this._loaded = !retryAt;
      this._retryAt = retryAt;
      if (retryAt) {
        this._error = this._t("editor_error");
        this._scheduleRetry();
      }
    } catch (err) {
      console.error("[unifi-device-card] failed to load devices", err);
      if (token !== this._loadToken) return;
      this._devices = this._devices || [];
      this._error = this._t("editor_error");
    }
    this._loading = false;
    this._render();
  }
  async _loadEntityHint(deviceId) {
    if (!this._hass || !deviceId) return;
    this._entityHintLoading = true;
    this._lastHintDeviceId = deviceId;
    this._patchWarning();
    const token = ++this._entityHintToken;
    try {
      const result = await getRelevantEntityWarningsForDevice(this._hass, deviceId);
      if (token !== this._entityHintToken) return;
      this._entityHint = result;
    } catch (err) {
      console.error("[unifi-device-card] failed to load entity warning", err);
      if (token !== this._entityHintToken) return;
    }
    this._entityHintLoading = false;
    this._patchWarning();
  }
  async _loadDeviceCtx(deviceId) {
    if (!this._hass || !deviceId) return;
    this._deviceCtxLoading = true;
    this._lastCtxDeviceId = deviceId;
    this._patchFields();
    const token = ++this._deviceCtxToken;
    try {
      const { context, retryAt } = await loadDeviceContext(this._hass, deviceId, this._config);
      if (token !== this._deviceCtxToken) return;
      this._deviceCtx = context;
      if (retryAt && !this._retryAt) {
        this._retryAt = retryAt;
        this._scheduleRetry();
      }
    } catch (err) {
      console.error("[unifi-device-card] failed to load device context for editor", err);
      if (token !== this._deviceCtxToken) return;
    }
    this._deviceCtxLoading = false;
    this._patchFields();
  }
  _dispatchConfig(config) {
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config },
      bubbles: true,
      composed: true
    }));
  }
  _emitConfig(partial) {
    const next = { ...this._config, ...partial };
    const hadExplicitSpecialPorts = hasExplicitSpecialPorts(this._config);
    const hasIncomingSpecialPorts = hasExplicitSpecialPorts(partial);
    const keepExplicitSpecialPorts = hasIncomingSpecialPorts || hadExplicitSpecialPorts;
    if (!next.name) delete next.name;
    if (!next.background_color) delete next.background_color;
    const buttonThemeStyle = next.button_theme_style !== false;
    if (buttonThemeStyle) {
      delete next.button_theme_style;
      delete next.button_default_color;
      for (const key of ["button_color", "button_text_color", "button_secondary_color", "button_secondary_text_color", "button_border_color"]) {
        delete next[key];
      }
    } else if (next.button_default_color !== false) {
      next.button_theme_style = false;
      delete next.button_default_color;
      for (const key of ["button_color", "button_text_color", "button_secondary_color", "button_secondary_text_color", "button_border_color"]) {
        delete next[key];
      }
    } else {
      next.button_theme_style = false;
      next.button_default_color = false;
    }
    for (const slot of COLOR_SLOTS) {
      if (!next[slot.key]) delete next[slot.key];
    }
    next.background_opacity = clampOpacity(next.background_opacity);
    if (next.background_opacity === 100) delete next.background_opacity;
    if (!next.wan_port || next.wan_port === "auto") delete next.wan_port;
    if (!next.wan2_port || next.wan2_port === "auto") delete next.wan2_port;
    if (next.wan2_port === "none") next.wan2_port = "none";
    const hasManualWanSelection = !!next.wan_port || !!next.wan2_port;
    if (hasManualWanSelection) next.edit_special_ports = true;
    next.custom_special_ports = normalizeSpecialPortNumbers(next.custom_special_ports);
    if (!next.custom_special_ports.length) delete next.custom_special_ports;
    next.trust_link_speed_ports = normalizeSpecialPortNumbers(next.trust_link_speed_ports);
    if (!next.trust_link_speed_ports.length) delete next.trust_link_speed_ports;
    next.special_ports = normalizeSpecialPortNumbers(next.special_ports);
    if (!next.special_ports.length && next.edit_special_ports === true && !keepExplicitSpecialPorts) {
      next.special_ports = collectDefaultSpecialPorts(this._deviceCtx?.layout);
    }
    if (!next.special_ports.length) {
      if (next.edit_special_ports === true && keepExplicitSpecialPorts) {
        next.special_ports = [];
      } else {
        delete next.special_ports;
      }
    }
    if (next.edit_special_ports !== true) delete next.edit_special_ports;
    if (next.show_name !== false) delete next.show_name;
    if (next.show_telemetry !== false) delete next.show_telemetry;
    if (next.show_panel !== false) delete next.show_panel;
    if (next.show_header !== false) delete next.show_header;
    if (next.show_header_button !== false) delete next.show_header_button;
    if (next.show_uplink_metrics !== true) delete next.show_uplink_metrics;
    if (next.show_speedtest !== true) delete next.show_speedtest;
    if (next.show_panel_label !== false) delete next.show_panel_label;
    if (next.show_back_panel !== false) delete next.show_back_panel;
    if (next.outlet_power_badges !== true) delete next.outlet_power_badges;
    if (next.confirm_outlet_off !== true) delete next.confirm_outlet_off;
    if (next.confirm_restart_actions !== false) delete next.confirm_restart_actions;
    const defaultOutlet = normalizeDefaultOutlet(next.default_outlet);
    if (defaultOutlet) next.default_outlet = defaultOutlet;
    else delete next.default_outlet;
    if (next.dynamic_port_details !== true) delete next.dynamic_port_details;
    if (next.dynamic_outlet_details !== true && !(next.dynamic_outlet_details === false && next.dynamic_port_details === true)) {
      delete next.dynamic_outlet_details;
    }
    if (!next.default_uplink_port) delete next.default_uplink_port;
    if (next.port_led_blink !== true) {
      delete next.port_led_blink;
      delete next.port_led_blink_speed;
      delete next.port_led_blink_rj45;
      delete next.port_led_blink_sfp;
      delete next.port_led_blink_speed_rj45;
      delete next.port_led_blink_speed_sfp;
    } else {
      if (next.port_led_blink_speed != null) {
        next.port_led_blink_speed = normalizePortLedBlinkSpeed(next.port_led_blink_speed);
        if (next.port_led_blink_speed === 1) delete next.port_led_blink_speed;
      }
      for (const media of ["rj45", "sfp"]) {
        const enabledKey = `port_led_blink_${media}`;
        const speedKey = `port_led_blink_speed_${media}`;
        if (next[enabledKey] !== false) delete next[enabledKey];
        if (next[speedKey] != null) {
          next[speedKey] = normalizePortLedBlinkSpeed(next[speedKey]);
          if (next[speedKey] === 1 && next.port_led_blink_speed == null) delete next[speedKey];
        }
      }
    }
    if (next.force_sequential_ports !== true) delete next.force_sequential_ports;
    next.ports_per_row = normalizePortsPerRow(next.ports_per_row);
    if (!next.ports_per_row) delete next.ports_per_row;
    next.port_size = clampPortSize(next.port_size);
    if (next.port_size === 36) delete next.port_size;
    next.font_scale = normalizeFontScale(next.font_scale);
    if (next.font_scale === 100) delete next.font_scale;
    if (next.use_theme_font !== true) delete next.use_theme_font;
    next.ap_scale = clampApScale(next.ap_scale);
    if (next.ap_scale === 100) delete next.ap_scale;
    if (next.ap_compact_view !== true) delete next.ap_compact_view;
    if (next.integrated_ports !== false) delete next.integrated_ports;
    if (!["combined", "network", "ap"].includes(next.device_layout)) delete next.device_layout;
    next.ups_layout = normalizeUpsLayout(next.ups_layout);
    if (next.ups_layout === "combined") delete next.ups_layout;
    if (next.ap_compact_show_header_telemetry !== true) delete next.ap_compact_show_header_telemetry;
    this._dispatchConfig(next);
  }
  _emitDraftPreviewConfig() {
    const base = { ...this._colorStepBaseConfig || this._config || {} };
    this._dispatchConfig({ ...base, ...this._appearanceDraft() });
  }
  _onDeviceChange(ev) {
    const deviceId = ev.target.value || "";
    const nextDevice = this._devices.find((d) => d.id === deviceId) || null;
    const prevDevice = this._devices.find((d) => d.id === this._config?.device_id) || null;
    const currentName = this._config?.name || "";
    const currentMatchesPrevious = !currentName || currentName === (prevDevice?.name || "");
    const nextConfig = {
      device_id: deviceId || void 0,
      wan_port: void 0,
      wan2_port: void 0,
      custom_special_ports: void 0,
      special_ports: void 0,
      edit_special_ports: void 0,
      trust_link_speed_ports: void 0,
      default_uplink_port: void 0,
      ports_per_row: nextDevice?.type === "gateway" ? void 0 : this._config?.ports_per_row,
      device_layout: void 0,
      ups_layout: void 0,
      integrated_ports: void 0
    };
    if (!deviceId) {
      nextConfig.name = void 0;
    } else if (currentMatchesPrevious) {
      nextConfig.name = nextDevice?.name || void 0;
    }
    this._emitConfig(nextConfig);
  }
  _onNameInput(ev) {
    this._emitConfig({ name: ev.target.value || void 0 });
  }
  _onShowNameChange(ev) {
    const checked = !!ev.target.checked;
    this._emitConfig({ show_name: checked ? void 0 : false });
  }
  _onShowTelemetryChange(ev) {
    const checked = !!ev.target.checked;
    this._emitConfig({ show_telemetry: checked ? void 0 : false });
  }
  _onBackgroundInput(ev) {
    this._emitConfig({ background_color: ev.target.value || void 0 });
  }
  _onBackgroundOpacityInput(ev) {
    this._draftOpacity = clampOpacity(ev.target.value);
    this._emitDraftPreviewConfig();
    this._render();
  }
  _onOpenColorStep() {
    this._colorStepBaseConfig = { ...this._config || {} };
    this._syncDraftColors();
    this._activeColorSlot = "";
    this._editorStep = "colors";
    this._render();
  }
  _onBackFromColorStep() {
    this._activeColorSlot = "";
    this._editorStep = "main";
    if (this._colorStepBaseConfig) {
      this._dispatchConfig({ ...this._colorStepBaseConfig });
    }
    this._colorStepBaseConfig = null;
    this._syncDraftColors();
    this._render();
  }
  _onOpenColorDialog(ev) {
    const slotKey = ev.currentTarget?.dataset?.slot || "";
    if (!COLOR_SLOT_BY_KEY[slotKey]) return;
    if (slotKey.startsWith("button_") && (this._draftButtonThemeStyle || this._draftButtonDefaultColor)) return;
    this._activeColorSlot = slotKey;
    this._render();
  }
  _onCloseColorDialog() {
    this._activeColorSlot = "";
    this._render();
  }
  _setDraftColor(slotKey, value) {
    if (!COLOR_SLOT_BY_KEY[slotKey]) return;
    const normalizedHex = normalizeHexColor(value);
    const nextValue = normalizedHex || String(value || "").trim();
    if (!nextValue) {
      delete this._draftColors[slotKey];
    } else {
      this._draftColors[slotKey] = nextValue;
    }
    this._emitDraftPreviewConfig();
  }
  _onDraftColorHexInput(ev) {
    const slotKey = this._activeColorSlot;
    if (!COLOR_SLOT_BY_KEY[slotKey]) return;
    const hex = String(ev.target.value || "").trim().toLowerCase();
    this._setDraftColor(slotKey, hex);
  }
  _onDraftColorRawInput(ev) {
    const slotKey = this._activeColorSlot;
    if (!COLOR_SLOT_BY_KEY[slotKey]) return;
    this._setDraftColor(slotKey, String(ev.target.value || "").trim());
  }
  _onResetSlotColor() {
    const slotKey = this._activeColorSlot;
    if (!COLOR_SLOT_BY_KEY[slotKey]) return;
    this._setDraftColor(slotKey, "");
    this._render();
  }
  _onResetAllColors() {
    for (const slot of COLOR_SLOTS) delete this._draftColors[slot.key];
    this._draftButtonThemeStyle = true;
    this._draftButtonDefaultColor = true;
    this._emitDraftPreviewConfig();
    this._render();
  }
  _onButtonThemeStyleChange(ev) {
    this._draftButtonThemeStyle = !!ev.target.checked;
    if (!this._draftButtonThemeStyle) this._draftButtonDefaultColor = true;
    this._activeColorSlot = "";
    this._emitDraftPreviewConfig();
    this._render();
  }
  _onButtonDefaultColorChange(ev) {
    this._draftButtonDefaultColor = !!ev.target.checked;
    this._activeColorSlot = "";
    this._emitDraftPreviewConfig();
    this._render();
  }
  _appearanceDraft() {
    const payload = {
      font_scale: this._draftFontScale === 100 ? void 0 : this._draftFontScale,
      use_theme_font: this._draftThemeFont || void 0,
      background_opacity: this._draftOpacity === 100 ? void 0 : this._draftOpacity,
      button_theme_style: this._draftButtonThemeStyle ? void 0 : false,
      button_default_color: this._draftButtonThemeStyle || this._draftButtonDefaultColor ? void 0 : false
    };
    for (const slot of COLOR_SLOTS) {
      const isButtonSlot = slot.key.startsWith("button_");
      payload[slot.key] = !isButtonSlot || !this._draftButtonThemeStyle && !this._draftButtonDefaultColor ? this._draftColors[slot.key] || void 0 : void 0;
    }
    return payload;
  }
  _onApplyDraftColors() {
    this._emitConfig(this._appearanceDraft());
    this._activeColorSlot = "";
    this._editorStep = "main";
    this._colorStepBaseConfig = null;
    this._render();
  }
  _onShowPanelChange(ev) {
    const checked = !!ev.target.checked;
    this._emitConfig({ show_panel: checked ? void 0 : false });
  }
  _onDynamicPortDetailsChange(ev, isUpsDevice) {
    const config = { dynamic_port_details: ev.target.checked ? true : void 0 };
    if (isUpsDevice) {
      config.dynamic_outlet_details = isDynamicOutletDetailsEnabled(this._config);
    }
    this._emitConfig(config);
  }
  _onShowBackPanelChange(ev) {
    this._emitConfig({ show_back_panel: ev.target.checked ? void 0 : false });
  }
  _onDynamicOutletDetailsChange(ev) {
    this._emitConfig({ dynamic_outlet_details: ev.target.checked });
  }
  _onPortLedBlinkChange(ev) {
    const enabled = ev.target.checked;
    const hasSharedSpeed = this._config?.port_led_blink_speed != null;
    this._emitConfig({
      port_led_blink: enabled ? true : void 0,
      port_led_blink_speed: enabled ? this._config?.port_led_blink_speed : void 0,
      port_led_blink_speed_rj45: enabled ? this._config?.port_led_blink_speed_rj45 ?? (hasSharedSpeed ? void 0 : 0.2) : void 0,
      port_led_blink_speed_sfp: enabled ? this._config?.port_led_blink_speed_sfp ?? (hasSharedSpeed ? void 0 : 0.2) : void 0
    });
  }
  _onPortLedBlinkMediaChange(media, checked) {
    const otherMedia = media === "rj45" ? "sfp" : "rj45";
    const otherEnabled = this._config?.[`port_led_blink_${otherMedia}`] !== false;
    this._emitConfig({
      port_led_blink: checked || otherEnabled ? true : void 0,
      [`port_led_blink_${media}`]: checked ? void 0 : false
    });
  }
  _onPortsPerRowChange(ev) {
    this._emitConfig({ ports_per_row: normalizePortsPerRow(ev.target.value) });
  }
  _onForceSequentialPortsChange(ev) {
    const checked = !!ev.target.checked;
    this._emitConfig({ force_sequential_ports: checked ? true : void 0 });
  }
  _onPortSizeInput(ev) {
    this._emitConfig({ port_size: clampPortSize(ev.target.value) });
  }
  _onApScaleInput(ev) {
    this._emitConfig({ ap_scale: clampApScale(ev.target.value) });
  }
  _onApCompactViewChange(ev) {
    const checked = !!ev.target.checked;
    this._emitConfig({
      ap_compact_view: checked ? true : void 0,
      ap_compact_show_header_telemetry: checked ? this._config?.ap_compact_show_header_telemetry : void 0
    });
  }
  _onApCompactHeaderTelemetryChange(ev) {
    const checked = !!ev.target.checked;
    this._emitConfig({ ap_compact_show_header_telemetry: checked ? true : void 0 });
  }
  _onWanPortChange(ev) {
    const nextValue = ev.target.value || "auto";
    const currentWan2 = this._config?.wan2_port || "auto";
    const layout = this._deviceCtx?.layout;
    let nextWan2 = currentWan2;
    if (roleSelectionsConflict(nextValue, "wan", currentWan2, "wan2", layout)) {
      nextWan2 = "none";
    }
    this._emitConfig({
      wan_port: nextValue === "auto" ? void 0 : nextValue,
      wan2_port: nextWan2 === "auto" ? void 0 : nextWan2,
      edit_special_ports: true
    });
  }
  _onWan2PortChange(ev) {
    const nextValue = ev.target.value || "auto";
    const currentWan = this._config?.wan_port || "auto";
    const layout = this._deviceCtx?.layout;
    let safeValue = nextValue;
    if (roleSelectionsConflict(currentWan, "wan", nextValue, "wan2", layout)) {
      safeValue = "none";
    }
    this._emitConfig({
      wan2_port: safeValue === "auto" ? void 0 : safeValue,
      edit_special_ports: true
    });
  }
  _onEditSpecialPortsChange(ev) {
    const enabled = !!ev.target.checked;
    const defaults = collectDefaultSpecialPorts(this._deviceCtx?.layout);
    const hasConfiguredSpecialPorts = hasExplicitSpecialPorts(this._config);
    const current = normalizeSpecialPortNumbers(this._config?.special_ports);
    this._emitConfig({
      edit_special_ports: enabled ? true : void 0,
      special_ports: enabled ? hasConfiguredSpecialPorts ? current : defaults : void 0,
      custom_special_ports: void 0
    });
  }
  _onSpecialPortToggle(ev) {
    const button = ev.target?.closest?.("[data-port]");
    if (!button) return;
    const port = Number.parseInt(button.dataset.port, 10);
    if (!Number.isInteger(port) || port < 1) return;
    const current = resolveSelectedSpecialPorts(this._config, this._deviceCtx?.layout);
    const next = current.includes(port) ? current.filter((p) => p !== port) : [...current, port];
    this._emitConfig({
      special_ports: normalizeSpecialPortNumbers(next)
    });
  }
  _onTrustLinkSpeedPortToggle(ev) {
    const button = ev.target?.closest?.("[data-port]");
    if (!button) return;
    const port = Number(button.dataset.port);
    if (!Number.isInteger(port) || port < 1) return;
    const current = normalizeSpecialPortNumbers(this._config?.trust_link_speed_ports);
    const next = current.includes(port) ? current.filter((entry) => entry !== port) : [...current, port];
    this._emitConfig({ trust_link_speed_ports: next });
  }
  _warningItems() {
    const hint = this._entityHint;
    if (!hint) return [];
    const order = [
      "port_switch",
      "poe_switch",
      "poe_power",
      "link_speed",
      "rx_tx",
      "power_cycle",
      "link",
      "header_cpu",
      "header_memory",
      "header_cpu_temperature",
      "header_temperature"
    ];
    return order.map((key) => ({
      key,
      count: (hint.disabled?.[key]?.length || 0) + (hint.hidden?.[key]?.length || 0)
    })).filter((item) => item.count > 0);
  }
  _unavailableTelemetryItems() {
    if (this._config?.show_telemetry === false || !this._deviceCtx || this._deviceCtxLoading || isOutletDeviceType(this._deviceCtx.type)) return [];
    return getUnavailableHeaderTelemetryKeys(this._deviceCtx).map((labelKey) => this._t(labelKey));
  }
  _unavailableTelemetryHTML() {
    const items = this._unavailableTelemetryItems();
    if (!items.length) return "";
    const list = `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
    return `
      <div class="warn telemetry-missing">
        <div class="warn-title">${escapeHtml(this._t("telemetry_unavailable_title"))}</div>
        <div class="warn-body">${escapeHtml(this._t("telemetry_unavailable_body"))}</div>
        ${list}
      </div>
    `;
  }
  _warningHTML() {
    if (isOutletDeviceType(this._deviceCtx?.type)) return "";
    if (this._entityHintLoading && !this._entityHint) {
      return `<div class="warn loading">${escapeHtml(this._t("warning_checking"))}</div>`;
    }
    if (!this._entityHint) return "";
    const disabled = this._entityHint?.disabledCount || 0;
    const hidden = this._entityHint?.hiddenCount || 0;
    const items = this._warningItems();
    const summary = this._t("warning_status").replace("{disabled}", String(disabled)).replace("{hidden}", String(hidden));
    const list = items.length ? `<ul>${items.map(
      (item) => `<li><strong>${escapeHtml(item.count)}</strong> ${escapeHtml(this._t(`warning_entity_${item.key}`))}</li>`
    ).join("")}</ul>` : "";
    return `
      <div class="warn">
        <div class="warn-title">${escapeHtml(this._t("warning_title"))}</div>
        <div class="warn-body">${escapeHtml(this._t("warning_body"))}</div>
        <div class="warn-status">${escapeHtml(summary)}</div>
        ${list}
        <div class="warn-path">
          <strong>${escapeHtml(this._t("warning_check_in"))}</strong><br>
          ${escapeHtml(this._t("warning_ha_path"))}
        </div>
      </div>
    `;
  }
  _upsDiagnosticsHTML() {
    if (this._deviceCtxLoading) return "";
    const rows = getUpsEntityDiagnostics(this._deviceCtx, this._hass, this._config?.show_telemetry !== false);
    if (!rows.length) return "";
    return `<div class="warn ups-diagnostics">
      <div class="warn-title">${escapeHtml(this._t(this._deviceCtx.type === "power_distribution" ? "power_diagnostics" : "ups_diagnostics"))}</div>
      ${["disabled", "unavailable", "not_exposed"].map((status) => {
      const items = rows.filter((row) => row.status === status);
      if (!items.length) return "";
      return `<div class="warn-status">${escapeHtml(this._t(`ups_diagnostics_${status}`))}</div>
          <ul>${items.map((row) => `<li>${escapeHtml(this._t(row.key))}${row.label ? ` \xB7 ${escapeHtml(row.label)}` : ""}</li>`).join("")}</ul>
          ${status === "not_exposed" ? `<div class="hint">${escapeHtml(this._t("ups_diagnostics_not_exposed_hint"))}</div>` : ""}`;
    }).join("")}
      <div class="warn-path">${escapeHtml(this._t("warning_ha_path"))}</div>
    </div>`;
  }
  _gatewayControlsHTML(showControls = true) {
    const deviceId = this._config?.device_id || "";
    const selectedDevice = this._devices.find((d) => d.id === deviceId) || null;
    const isGateway = this._deviceCtx?.type === "gateway" || selectedDevice?.type === "gateway";
    if (!isGateway) return "";
    if (!showControls) return "";
    const layout = this._deviceCtx?.layout;
    if (!layout) {
      return `
        <div class="field">
          <label>${escapeHtml(this._t("editor_wan_port_label"))}</label>
          <select id="wan_port" disabled>
            <option value="auto">${escapeHtml(this._t("editor_device_loading"))}</option>
          </select>
          <div class="hint">${escapeHtml(this._t("editor_wan_port_hint"))}</div>
        </div>

        <div class="field">
          <label>${escapeHtml(this._t("editor_wan2_port_label"))}</label>
          <select id="wan2_port" disabled>
            <option value="auto">${escapeHtml(this._t("editor_device_loading"))}</option>
          </select>
          <div class="hint">${escapeHtml(this._t("editor_wan2_port_hint"))}</div>
        </div>
      `;
    }
    const wanOptions = buildGatewayRoleOptions(layout, (k) => this._t(k));
    const wan2Options = buildGatewayRoleOptions(layout, (k) => this._t(k), { includeNone: true });
    const selectedWan = this._config?.wan_port || "auto";
    let selectedWan2 = this._config?.wan2_port || "auto";
    if (roleSelectionsConflict(selectedWan, "wan", selectedWan2, "wan2", layout)) {
      selectedWan2 = "none";
    }
    return `
      <div class="field">
        <label>${escapeHtml(this._t("editor_wan_port_label"))}</label>
        <select id="wan_port">
          ${wanOptions.map(
      (opt) => `<option value="${escapeAttr(opt.value)}" ${opt.value === selectedWan ? "selected" : ""}>${escapeHtml(opt.label)}</option>`
    ).join("")}
        </select>
        <div class="hint">${escapeHtml(this._t("editor_wan_port_hint"))}</div>
      </div>

      <div class="field">
        <label>${escapeHtml(this._t("editor_wan2_port_label"))}</label>
        <select id="wan2_port">
          ${wan2Options.map((opt) => {
      const disabled = opt.value !== "auto" && opt.value !== "none" && roleSelectionsConflict(selectedWan, "wan", opt.value, "wan2", layout);
      return `<option value="${escapeAttr(opt.value)}" ${opt.value === selectedWan2 ? "selected" : ""} ${disabled ? "disabled" : ""}>${escapeHtml(opt.label)}</option>`;
    }).join("")}
        </select>
        <div class="hint">${escapeHtml(this._t("editor_wan2_port_hint"))}</div>
      </div>
    `;
  }
  _styles() {
    return `<style>
      :host {
        display: block;
      }

      .wrap {
        display: grid;
        gap: 14px;
      }

      .main-step,
      .color-step {
        display: grid;
        gap: 14px;
      }

      .hidden {
        display: none;
      }

      .section-title {
        font-size: 0.95rem;
        font-weight: 700;
        margin: 2px 0 0;
      }

      .field {
        display: grid;
        gap: 6px;
      }

      .disabled-field {
        opacity: .55;
      }

      .step-header {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }

      .step-footer {
        display: flex;
        justify-content: flex-end;
      }

      .opacity-field {
        margin-bottom: 8px;
      }

      label {
        font-weight: 600;
      }

      select,
      input[type="text"] {
        box-sizing: border-box;
        width: 100%;
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid var(--divider-color);
        background: var(--card-background-color);
        color: var(--primary-text-color);
        font: inherit;
      }

      input[type="color"] {
        width: 100%;
        min-height: 44px;
        border-radius: 10px;
        border: 1px solid var(--divider-color);
        background: var(--card-background-color);
      }

      .checkbox-row {
        display: flex;
        align-items: center;
        gap: 10px;
        font-weight: 500;
      }

      .checkbox-row input[type="checkbox"] {
        width: 18px;
        height: 18px;
        margin: 0;
      }

      .hint {
        color: var(--secondary-text-color);
        font-size: 0.82rem;
      }

      .nav-btn {
        border: 1px solid var(--divider-color);
        border-radius: 10px;
        padding: 8px 12px;
        background: var(--primary-color);
        color: #fff;
        cursor: pointer;
        font: inherit;
        font-weight: 600;
      }

      .nav-btn.secondary {
        background: var(--card-background-color);
        color: var(--primary-text-color);
      }

      .nav-btn.danger {
        background: var(--error-color);
      }

      .color-grid {
        display: grid;
        gap: 8px;
      }

      .color-slot-btn {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        border: 1px solid var(--divider-color);
        border-radius: 10px;
        padding: 8px 10px;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        font: inherit;
        cursor: pointer;
      }

      .color-slot-btn.disabled {
        opacity: .55;
        cursor: not-allowed;
      }

      .swatch {
        width: 28px;
        height: 18px;
        border-radius: 6px;
        border: 1px solid rgba(0,0,0,.25);
      }

      .color-modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0,0,0,.35);
        z-index: 999;
      }

      .color-modal {
        position: fixed;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        width: min(420px, calc(100vw - 30px));
        z-index: 1000;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        border: 1px solid var(--divider-color);
        border-radius: 12px;
        padding: 14px;
        display: grid;
        gap: 10px;
      }

      .port-toggle-list {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }

      .port-toggle-details summary {
        cursor: pointer;
        font-weight: 600;
      }

      .port-toggle-details[open] summary {
        margin-bottom: 10px;
      }

      .nested-field {
        display: grid;
        gap: 6px;
        margin-top: 10px;
        padding-left: 12px;
        border-left: 2px solid var(--divider-color);
      }

      .port-toggle {
        border: 1px solid var(--divider-color);
        border-radius: 999px;
        padding: 6px 10px;
        font: inherit;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        cursor: pointer;
      }

      .port-toggle.selected {
        border-color: var(--primary-color);
        background: color-mix(in srgb, var(--primary-color) 18%, var(--card-background-color));
      }

      .warn {
        border-radius: 12px;
        padding: 12px 14px;
        background: rgba(245, 158, 11, 0.12);
        border: 1px solid rgba(245, 158, 11, 0.35);
        color: var(--primary-text-color);
      }

      .warn.loading {
        background: rgba(59, 130, 246, 0.12);
        border-color: rgba(59, 130, 246, 0.35);
      }

      .warn-title {
        font-weight: 700;
        margin-bottom: 6px;
      }

      .warn-body,
      .warn-status,
      .warn-path {
        font-size: 0.9rem;
        line-height: 1.45;
      }

      .warn ul {
        margin: 10px 0 10px 18px;
        padding: 0;
      }

      .warn li {
        margin: 4px 0;
      }

      .empty,
      .error {
        font-size: 0.92rem;
      }

      .error {
        color: var(--error-color);
      }
    </style>`;
  }
  _captureFocusState() {
    if (!this.shadowRoot) return null;
    const active = this.shadowRoot.activeElement;
    if (!active || !active.id) return null;
    const supportsSelection = typeof active.selectionStart === "number" && typeof active.selectionEnd === "number";
    return {
      id: active.id,
      selectionStart: supportsSelection ? active.selectionStart : null,
      selectionEnd: supportsSelection ? active.selectionEnd : null,
      selectionDirection: supportsSelection ? active.selectionDirection : null
    };
  }
  _restoreFocusState(focusState) {
    if (!focusState || !this.shadowRoot) return;
    const nextEl = this.shadowRoot.getElementById(focusState.id);
    if (!nextEl || typeof nextEl.focus !== "function") return;
    nextEl.focus({ preventScroll: true });
    if (typeof nextEl.setSelectionRange === "function" && focusState.selectionStart != null && focusState.selectionEnd != null) {
      nextEl.setSelectionRange(
        focusState.selectionStart,
        focusState.selectionEnd,
        focusState.selectionDirection || "none"
      );
    }
  }
  _render() {
    this._rendered = true;
    const focusState = this._captureFocusState();
    const deviceValue = this._config?.device_id || "";
    const selectedDevice = this._devices.find((d) => d.id === deviceValue) || null;
    const selectedType = this._deviceCtx?.type || selectedDevice?.type || null;
    const isApDevice = selectedType === "access_point";
    const metricOption = isApDevice ? "show_uplink_metrics" : selectedType === "gateway" ? "show_speedtest" : null;
    const isSwitchDevice = selectedType === "switch";
    const isUpsDevice = selectedType === "ups";
    const isPowerDevice = selectedType === "power_distribution";
    const isOutletDevice = isOutletDeviceType(selectedType);
    const isSwitchOrGateway = isSwitchDevice || selectedType === "gateway";
    const supportsIntegratedPorts = isApDevice && isApPortPanelAvailable(
      this._deviceCtx?.layout,
      this._deviceCtx?.numberedPorts
    );
    const supportsHybridLayouts = this._deviceCtx?.layout?.supportsHybridLayouts === true;
    const supportsLayoutSelection = supportsIntegratedPorts || supportsHybridLayouts;
    const supportsApLayout = isApDevice || supportsHybridLayouts;
    const deviceLayout = ["combined", "network", "ap"].includes(this._config?.device_layout) ? this._config.device_layout : this._config?.integrated_ports === false ? "ap" : "combined";
    const nameValue = this._config?.name || "";
    const showName = this._config?.show_name !== false;
    const showTelemetry = this._config?.show_telemetry !== false;
    const upsLayout = normalizeUpsLayout(this._config?.ups_layout);
    const showPanel = this._config?.show_panel !== false;
    const showBackPanel = this._config?.show_back_panel !== false;
    const dynamicPortDetails = this._config?.dynamic_port_details === true;
    const dynamicOutletDetails = isDynamicOutletDetailsEnabled(this._config);
    const savedPort = this._config?.default_uplink_port || "";
    const defaultUplinkPort = isApDevice && this._deviceCtx?.layout?.specialSlots?.some(
      (slot) => slot.key === "uplink" && savedPort === `port-${slot.port}`
    ) ? "uplink" : savedPort;
    const portLedBlink = this._config?.port_led_blink === true;
    const portLedBlinkRj45 = this._config?.port_led_blink_rj45 !== false;
    const portLedBlinkSfp = this._config?.port_led_blink_sfp !== false;
    const portLedBlinkRateRj45 = portLedBlinkRate(this._config?.port_led_blink_speed_rj45 ?? this._config?.port_led_blink_speed);
    const portLedBlinkRateSfp = portLedBlinkRate(this._config?.port_led_blink_speed_sfp ?? this._config?.port_led_blink_speed);
    const forceSequentialPorts = this._config?.force_sequential_ports === true;
    const backgroundOpacity = this._draftOpacity ?? 100;
    const colorStepOpen = this._editorStep === "colors";
    const activeColorSlot = COLOR_SLOT_BY_KEY[this._activeColorSlot] || null;
    const activeParsedColor = parseColorWithAlpha(this._draftColors[this._activeColorSlot] || "") || null;
    const activeRawColorValue = activeColorSlot ? this._draftColors[activeColorSlot.key] || activeColorSlot.fallback || "" : "";
    const activePickerHex = this._resolveSlotPickerHex(activeColorSlot);
    const portsPerRow = this._config?.ports_per_row || "";
    const portSize = clampPortSize(this._config?.port_size);
    const fontScale = this._draftFontScale ?? 100;
    const apScale = clampApScale(this._config?.ap_scale);
    const apCompactView = this._config?.ap_compact_view === true;
    const apCompactShowHeaderTelemetry = showTelemetry && this._config?.ap_compact_show_header_telemetry === true;
    const editSpecialPorts = this._config?.edit_special_ports === true || !!this._config?.wan_port || !!this._config?.wan2_port;
    const availablePortSlots = mergePortsWithLayout(this._deviceCtx?.layout, this._deviceCtx?.numberedPorts || []);
    const discoveredPorts = availablePortSlots.map((slot) => slot?.port).filter((port) => Number.isInteger(port) && port > 0);
    const selectableSpecialPorts = Array.from(
      /* @__PURE__ */ new Set([...collectLayoutPorts(this._deviceCtx?.layout), ...discoveredPorts])
    ).sort((a, b) => a - b);
    const customSpecialPortOptions = selectableSpecialPorts;
    const selectedTrustedLinkSpeedPorts = normalizeSpecialPortNumbers(this._config?.trust_link_speed_ports);
    const selectedSpecialPorts = editSpecialPorts ? resolveSelectedSpecialPorts(this._config, this._deviceCtx?.layout) : [];
    const uplinkPortOptions = getDefaultPortCandidates(
      selectedType,
      this._deviceCtx?.layout,
      this._deviceCtx?.layout?.specialSlots,
      availablePortSlots
    );
    const defaultPortLabelKey = supportsIntegratedPorts ? "editor_default_port_label" : "editor_default_uplink_port_label";
    const defaultPortAutoKey = supportsIntegratedPorts ? "editor_default_port_auto" : "editor_default_uplink_port_auto";
    const defaultPortHintKey = supportsIntegratedPorts ? "editor_default_port_hint" : "editor_default_uplink_port_hint";
    const apLedColorDisabled = isApDevice && this._apHasRgbLedControl();
    const buttonThemeStyle = this._draftButtonThemeStyle !== false;
    const buttonDefaultColor = this._draftButtonDefaultColor !== false;
    const buttonCustomActive = !buttonThemeStyle && !buttonDefaultColor;
    const visibleColorSlots = COLOR_SLOTS.filter((slot) => {
      if (slot.key === "background_color") return true;
      if (isApDevice) {
        return !["port_label_color", "special_port_label_color"].includes(slot.key);
      }
      return slot.key !== "ap_led_color";
    });
    this.shadowRoot.innerHTML = `
      ${this._styles()}
      <div class="wrap">
        <div class="main-step ${colorStepOpen ? "hidden" : ""}">
        <div class="section-title">${escapeHtml(this._t("editor_device_title"))}</div>

        <div class="field">
          <label>${escapeHtml(this._t("editor_device_label"))}</label>
          <select id="device_id">
            <option value="">${escapeHtml(this._t("editor_device_select"))}</option>
            ${this._devices.map(
      (device) => `<option value="${escapeAttr(device.id)}" ${device.id === deviceValue ? "selected" : ""}>${escapeHtml(device.label)}</option>`
    ).join("")}
          </select>
          <div class="hint">${this._loading ? escapeHtml(this._t("editor_device_loading")) : this._devices.length ? escapeHtml(this._t("editor_hint")) : escapeHtml(this._error || this._t("editor_no_devices"))}</div>
        </div>

        <div class="field">
          <label>${escapeHtml(this._t("editor_name_toggle_label"))}</label>
          <label class="checkbox-row">
            <input id="show_name" type="checkbox" ${showName ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_name_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_name_toggle_hint"))}</div>
        </div>

        <div class="field">
          <label>${escapeHtml(this._t("editor_name_label"))}</label>
          <input id="name" type="text" value="${escapeAttr(nameValue)}" ${showName ? "" : "disabled"}>
          <div class="hint">${escapeHtml(this._t("editor_name_hint"))}</div>
        </div>

        <div class="field">
          <label>${escapeHtml(this._t("editor_header_label"))}</label>
          <label class="checkbox-row">
            <input id="show_header" type="checkbox" ${this._config?.show_header !== false ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_show_header_text"))}</span>
          </label>
          <label class="checkbox-row">
            <input id="show_header_button" type="checkbox" ${this._config?.show_header_button !== false ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_show_header_button_text"))}</span>
          </label>
          <label class="checkbox-row">
            <input id="show_telemetry" type="checkbox" ${showTelemetry ? "checked" : ""}>
            <span>${escapeHtml(this._t(isPowerDevice ? "editor_power_telemetry_text" : isUpsDevice ? "editor_ups_telemetry_text" : "editor_telemetry_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t(isPowerDevice ? "editor_power_telemetry_hint" : isUpsDevice ? "editor_ups_telemetry_hint" : "editor_telemetry_toggle_hint"))}</div>
        </div>

        ${metricOption ? `
        <div class="field">
          <label class="checkbox-row">
            <input id="${metricOption}" type="checkbox" ${this._config?.[metricOption] === true ? "checked" : ""}>
            <span>${escapeHtml(this._t(`editor_${metricOption}_text`))}</span>
          </label>
        </div>` : ""}

        <div class="field">
          <label class="checkbox-row">
            <input id="confirm_restart_actions" type="checkbox" ${this._config?.confirm_restart_actions !== false ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_confirm_restart_actions_text"))}</span>
          </label>
        </div>

        ${isUpsDevice ? `<div class="field">
          <label>${escapeHtml(this._t("editor_ups_layout_label"))}</label>
          <select id="ups_layout">
            <option value="combined" ${upsLayout === "combined" ? "selected" : ""}>${escapeHtml(this._t("editor_ups_layout_combined"))}</option>
            <option value="front" ${upsLayout === "front" ? "selected" : ""}>${escapeHtml(this._t("front_panel"))}</option>
            <option value="back" ${upsLayout === "back" ? "selected" : ""}>${escapeHtml(this._t("back_panel"))}</option>
          </select>
          <div class="hint">${escapeHtml(this._t("editor_ups_layout_hint"))}</div>
        </div>` : ""}
        ${isOutletDevice ? `<div class="field">
          <label>${escapeHtml(this._t("editor_back_panel_toggle_label"))}</label>
          <label class="checkbox-row">
            <input id="show_back_panel" type="checkbox" ${showBackPanel ? "checked" : ""}>
            <span>${escapeHtml(this._t(isPowerDevice ? "editor_power_panel_text" : "editor_back_panel_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_back_panel_toggle_hint"))}</div>
        </div>
        <div class="field">
          <label>${escapeHtml(this._t("editor_dynamic_outlet_details_label"))}</label>
          <label class="checkbox-row">
            <input id="dynamic_outlet_details" type="checkbox" ${dynamicOutletDetails ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_dynamic_outlet_details_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_dynamic_outlet_details_hint"))}</div>
        </div>
        <div class="field">
          <label>${escapeHtml(this._t("editor_default_outlet_label"))}</label>
          <select id="default_outlet" ${dynamicOutletDetails ? "disabled" : ""}>
            <option value="">${escapeHtml(this._t("editor_default_outlet_first"))}</option>
            ${(this._deviceCtx?.outlet_entities || []).map((outlet) => `<option value="${outlet.index}" ${normalizeDefaultOutlet(this._config?.default_outlet) === outlet.index ? "selected" : ""}>${escapeHtml(outlet.label)}</option>`).join("")}
          </select>
          <div class="hint">${escapeHtml(this._t("editor_default_outlet_hint"))}</div>
        </div>
        <div class="field">
          <label class="checkbox-row">
            <input id="outlet_power_badges" type="checkbox" ${this._config?.outlet_power_badges === true ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_outlet_power_badges_text"))}</span>
          </label>
        </div>
        <div class="field">
          <label class="checkbox-row">
            <input id="confirm_outlet_off" type="checkbox" ${this._config?.confirm_outlet_off === true ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_confirm_outlet_off_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_confirm_outlet_off_hint"))}</div>
        </div>` : ""}

        ${isSwitchOrGateway ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_panel_toggle_label"))}</label>
          <label class="checkbox-row">
            <input id="show_panel_label" type="checkbox" ${this._config?.show_panel_label !== false ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_show_panel_label_text"))}</span>
          </label>
          <label class="checkbox-row">
            <input id="show_panel" type="checkbox" ${showPanel ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_panel_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_panel_toggle_hint"))}</div>
        </div>` : ""}

        ${(isSwitchOrGateway || supportsIntegratedPorts) && uplinkPortOptions.length ? `
        <div class="field">
          <details id="default_uplink_port_details" class="port-toggle-details" ${this._defaultUplinkPortExpanded ? "open" : ""}>
            <summary>${escapeHtml(this._t(defaultPortLabelKey))}</summary>
            <select id="default_uplink_port">
              <option value="" ${defaultUplinkPort ? "" : "selected"}>${escapeHtml(this._t("editor_default_uplink_port_legacy"))}</option>
              <option value="auto" ${defaultUplinkPort === "auto" ? "selected" : ""}>${escapeHtml(this._t(defaultPortAutoKey))}</option>
              ${uplinkPortOptions.map((slot) => `
                <option value="${escapeAttr(slot.key)}" ${defaultUplinkPort === slot.key ? "selected" : ""}>${escapeHtml(slotDropdownLabel(slot, (key) => this._t(key)))}</option>
              `).join("")}
            </select>
            <div class="hint">${escapeHtml(this._t(defaultPortHintKey))}</div>
          </details>
        </div>` : ""}

        ${isUpsDevice || isSwitchOrGateway || supportsIntegratedPorts ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_dynamic_port_details_label"))}${isUpsDevice ? " (LAN)" : ""}</label>
          <label class="checkbox-row">
            <input id="dynamic_port_details" type="checkbox" ${dynamicPortDetails ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_dynamic_port_details_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_dynamic_port_details_hint"))}</div>
        </div>` : ""}

        ${isSwitchOrGateway || supportsIntegratedPorts ? `
        <div class="field">
          <details id="port_led_blink_details" class="port-toggle-details" ${this._portLedBlinkExpanded ? "open" : ""}>
            <summary>${escapeHtml(this._t("editor_port_led_blink_label"))}</summary>
            <label class="checkbox-row">
              <input id="port_led_blink" type="checkbox" ${portLedBlink ? "checked" : ""}>
              <span>${escapeHtml(this._t("editor_port_led_blink_text"))}</span>
            </label>
            ${portLedBlink ? `
              ${[["rj45", portLedBlinkRj45, portLedBlinkRateRj45], ["sfp", portLedBlinkSfp, portLedBlinkRateSfp]].map(([media, enabled, rate]) => `
                <div class="nested-field">
                  <label class="checkbox-row">
                    <input id="port_led_blink_${media}" type="checkbox" ${enabled ? "checked" : ""}>
                    <span>${escapeHtml(this._t(`editor_port_led_blink_${media}_text`))}</span>
                  </label>
                  ${enabled ? `
                    <label for="port_led_blink_speed_${media}">${escapeHtml(this._t("editor_port_led_blink_speed_label"))}: <span id="port_led_blink_rate_${media}">${escapeHtml(rate)}\xD7/s</span></label>
                    <input id="port_led_blink_speed_${media}" type="range" min="1" max="10" step="1" value="${escapeAttr(rate)}">
                  ` : ""}
                </div>
              `).join("")}
            ` : ""}
            <div class="hint">${escapeHtml(this._t("editor_port_led_blink_hint"))}</div>
          </details>
        </div>` : ""}

        ${isSwitchDevice || supportsIntegratedPorts ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_ports_per_row_label"))}</label>
          <input id="ports_per_row" type="text" inputmode="numeric" value="${escapeAttr(portsPerRow)}">
          <div class="hint">${escapeHtml(this._t("editor_ports_per_row_hint"))}</div>
        </div>` : ""}

        ${isSwitchOrGateway || supportsIntegratedPorts ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_port_size_label"))}: ${escapeHtml(portSize)}px</label>
          <input id="port_size" type="range" min="24" max="52" step="1" value="${escapeAttr(portSize)}">
          <div class="hint">${escapeHtml(this._t("editor_port_size_hint"))}</div>
        </div>` : ""}

        ${isSwitchOrGateway || supportsIntegratedPorts ? `
        <div class="field">
          <details id="trust_link_speed_ports_details" class="port-toggle-details" ${this._trustLinkSpeedPortsExpanded ? "open" : ""}>
            <summary>${escapeHtml(this._t("editor_trust_link_speed_ports_label"))}</summary>
            <div id="trust_link_speed_ports_list" class="port-toggle-list">
              ${selectableSpecialPorts.map((port) => `<button type="button" class="port-toggle ${selectedTrustedLinkSpeedPorts.includes(port) ? "selected" : ""}" data-port="${escapeAttr(port)}">${escapeHtml(this._t("port_label"))} ${escapeHtml(port)}</button>`).join("")}
            </div>
            <div class="hint">${escapeHtml(this._t("editor_trust_link_speed_ports_hint"))}</div>
          </details>
        </div>` : ""}

        ${supportsLayoutSelection ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_device_layout_label"))}</label>
          <select id="device_layout">
            <option value="combined" ${deviceLayout === "combined" ? "selected" : ""}>${escapeHtml(this._t("editor_device_layout_combined"))}</option>
            <option value="network" ${deviceLayout === "network" ? "selected" : ""}>${escapeHtml(this._t("editor_device_layout_network"))}</option>
            <option value="ap" ${deviceLayout === "ap" ? "selected" : ""}>${escapeHtml(this._t("editor_device_layout_ap"))}</option>
          </select>
          <div class="hint">${escapeHtml(this._t("editor_device_layout_hint"))}</div>
        </div>` : ""}

        ${supportsApLayout ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_ap_compact_toggle_label"))}</label>
          <label class="checkbox-row">
            <input id="ap_compact_view" type="checkbox" ${apCompactView ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_ap_compact_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_ap_compact_toggle_hint"))}</div>
        </div>

        ${apCompactView ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_ap_compact_header_telemetry_label"))}</label>
          <label class="checkbox-row">
            <input id="ap_compact_show_header_telemetry" type="checkbox" ${apCompactShowHeaderTelemetry ? "checked" : ""} ${showTelemetry ? "" : "disabled"}>
            <span>${escapeHtml(this._t("editor_ap_compact_header_telemetry_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_ap_compact_header_telemetry_hint"))}</div>
        </div>` : ""}

        ${!apCompactView ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_ap_scale_label"))}: ${escapeHtml(apScale)}%</label>
          <input id="ap_scale" type="range" min="25" max="140" step="1" value="${escapeAttr(apScale)}">
          <div class="hint">${escapeHtml(this._t("editor_ap_scale_hint"))}</div>
        </div>` : ""}` : ""}

        ${isSwitchOrGateway ? `
        <div class="field">
          <label class="checkbox-row">
            <input id="edit_special_ports" type="checkbox" ${editSpecialPorts ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_edit_special_ports_toggle"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_edit_special_ports_toggle_hint"))}</div>
        </div>

        ${editSpecialPorts ? `
        ${this._gatewayControlsHTML(true)}

        <div class="field">
          <label>${escapeHtml(this._t("editor_custom_special_ports_label"))}</label>
          <div id="special_ports_list" class="port-toggle-list">
            ${selectableSpecialPorts.map((port) => `<button type="button" class="port-toggle ${selectedSpecialPorts.includes(port) ? "selected" : ""}" data-port="${escapeAttr(port)}">${escapeHtml(this._t("port_label"))} ${escapeHtml(port)}</button>`).join("")}
          </div>
          <div class="hint">${escapeHtml(this._t("editor_custom_special_ports_hint"))}</div>
        </div>` : ""}

        <div class="field">
          <label class="checkbox-row">
            <input id="force_sequential_ports" type="checkbox" ${forceSequentialPorts ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_force_sequential_ports_label"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_force_sequential_ports_hint"))}</div>
        </div>
        ` : ""}

        <div class="field">
          <button type="button" class="nav-btn" id="open_color_editor">${escapeHtml(this._t("editor_colors_open"))}</button>
          <div class="hint">${escapeHtml(this._t("editor_colors_open_hint"))}</div>
        </div>

        <div id="warning_slot">${this._warningHTML()}${this._unavailableTelemetryHTML()}${this._upsDiagnosticsHTML()}</div>
        </div>

        <div class="color-step ${colorStepOpen ? "" : "hidden"}">
          <div class="step-header">
            <button type="button" class="nav-btn secondary" id="back_from_color_editor">\u2190 ${escapeHtml(this._t("editor_colors_back"))}</button>
            <button type="button" class="nav-btn danger" id="reset_all_colors">${escapeHtml(this._t("editor_colors_reset_all"))}</button>
          </div>
          <div class="field">
            <label for="font_scale">${escapeHtml(this._t("editor_font_scale"))} \xB7 <output for="font_scale">${fontScale}%</output></label>
            <input id="font_scale" type="range" min="80" max="200" step="5" value="${fontScale}">
            <button type="button" class="nav-btn secondary" id="reset_font_scale">${escapeHtml(this._t("editor_reset_font_scale"))} (100%)</button>
            <label class="checkbox-row">
              <input id="use_theme_font" type="checkbox" ${this._draftThemeFont ? "checked" : ""}>
              <span>${escapeHtml(this._t("editor_use_theme_font"))}</span>
            </label>
          </div>
          <div class="hint">${escapeHtml(this._t("editor_colors_step_hint"))}</div>
          <div class="field opacity-field">
            <label>${escapeHtml(this._t("editor_bg_opacity_label"))}: ${escapeHtml(backgroundOpacity)}%</label>
            <input
              id="background_opacity"
              type="range"
              min="0"
              max="100"
              step="1"
              value="${escapeAttr(backgroundOpacity)}"
            >
            <div class="hint">${escapeHtml(this._t("editor_bg_opacity_hint"))}</div>
          </div>
          <div class="field">
            <label>${escapeHtml(this._t("editor_color_slot_background"))}</label>
            <button type="button" class="color-slot-btn" data-slot="background_color">
              <span class="swatch" style="background:${escapeAttr(this._draftColors.background_color || "var(--card-background-color)")}"></span>
              <span>${escapeHtml(this._draftColors.background_color || this._t("editor_colors_default_value"))}</span>
            </button>
          </div>
          <div class="field">
            <label class="checkbox-row">
              <input id="button_theme_style" type="checkbox" ${buttonThemeStyle ? "checked" : ""}>
              <span>${escapeHtml(this._t("editor_button_theme_style_label"))}</span>
            </label>
            <div class="hint">${escapeHtml(this._t("editor_button_theme_style_hint"))}</div>
          </div>
          <div class="field ${buttonThemeStyle ? "disabled-field" : ""}">
            <label class="checkbox-row">
              <input id="button_default_color" type="checkbox" ${buttonDefaultColor ? "checked" : ""} ${buttonThemeStyle ? "disabled" : ""}>
              <span>${escapeHtml(this._t("editor_button_default_color_label"))}</span>
            </label>
            <div class="hint">${escapeHtml(this._t("editor_button_default_color_hint"))}</div>
          </div>
          <div class="color-grid">
            ${visibleColorSlots.filter((slot) => slot.key !== "background_color").map((slot) => {
      const disabled = slot.key === "ap_led_color" && apLedColorDisabled || slot.key.startsWith("button_") && !buttonCustomActive;
      return `
              <button type="button" class="color-slot-btn ${disabled ? "disabled" : ""}" data-slot="${escapeAttr(slot.key)}" ${disabled ? "disabled" : ""}>
                <span>${escapeHtml(colorSlotLabel((k) => this._t(k), slot.key))}</span>
                <span class="swatch" style="background:${escapeAttr(this._draftColors[slot.key] || slot.fallback)}"></span>
              </button>
              ${disabled ? `<span class="hint">${escapeHtml(this._t("editor_ap_led_color_disabled_hint"))}</span>` : ""}
            `;
    }).join("")}
          </div>
          <div class="step-footer">
            <button type="button" class="nav-btn" id="apply_color_editor">${escapeHtml(this._t("editor_colors_apply"))}</button>
          </div>
          ${activeColorSlot ? `
            <div class="color-modal-backdrop" id="close_color_dialog"></div>
            <div class="color-modal">
              <div class="section-title">${escapeHtml(colorSlotLabel((k) => this._t(k), activeColorSlot.key))}</div>
              <input id="color_picker_hex" type="color" value="${escapeAttr(activePickerHex)}">
              <input id="color_picker_raw" type="text" value="${escapeAttr(activeRawColorValue)}">
              <div class="step-header">
                <button type="button" class="nav-btn secondary" id="reset_color_slot">${escapeHtml(this._t("editor_colors_reset_slot"))}</button>
                <button type="button" class="nav-btn" id="close_color_picker">${escapeHtml(this._t("editor_colors_done"))}</button>
              </div>
            </div>
          ` : ""}
        </div>
      </div>
    `;
    this.shadowRoot.getElementById("device_id")?.addEventListener("change", (ev) => this._onDeviceChange(ev));
    this.shadowRoot.getElementById("show_name")?.addEventListener("change", (ev) => this._onShowNameChange(ev));
    for (const key of ["show_header", "show_header_button", "show_panel_label", "confirm_restart_actions"]) {
      this.shadowRoot.getElementById(key)?.addEventListener("change", (ev) => this._emitConfig({ [key]: ev.target.checked ? void 0 : false }));
    }
    if (metricOption) {
      this.shadowRoot.getElementById(metricOption)?.addEventListener("change", (ev) => this._emitConfig({ [metricOption]: ev.target.checked }));
    }
    this.shadowRoot.getElementById("show_telemetry")?.addEventListener("change", (ev) => this._onShowTelemetryChange(ev));
    this.shadowRoot.getElementById("show_panel")?.addEventListener("change", (ev) => this._onShowPanelChange(ev));
    this.shadowRoot.getElementById("show_back_panel")?.addEventListener("change", (ev) => this._onShowBackPanelChange(ev));
    this.shadowRoot.getElementById("dynamic_port_details")?.addEventListener("change", (ev) => this._onDynamicPortDetailsChange(ev, isUpsDevice));
    this.shadowRoot.getElementById("dynamic_outlet_details")?.addEventListener("change", (ev) => this._onDynamicOutletDetailsChange(ev));
    this.shadowRoot.getElementById("default_outlet")?.addEventListener("change", (ev) => this._emitConfig({ default_outlet: ev.target.value || void 0 }));
    this.shadowRoot.getElementById("outlet_power_badges")?.addEventListener("change", (ev) => this._emitConfig({ outlet_power_badges: ev.target.checked ? true : void 0 }));
    this.shadowRoot.getElementById("confirm_outlet_off")?.addEventListener("change", (ev) => this._emitConfig({ confirm_outlet_off: ev.target.checked ? true : void 0 }));
    this.shadowRoot.getElementById("default_uplink_port")?.addEventListener("change", (ev) => this._emitConfig({
      default_uplink_port: ev.target.value || void 0
    }));
    this.shadowRoot.getElementById("default_uplink_port_details")?.addEventListener("toggle", (ev) => {
      this._defaultUplinkPortExpanded = ev.target.open;
    });
    this.shadowRoot.getElementById("port_led_blink")?.addEventListener("change", (ev) => this._onPortLedBlinkChange(ev));
    for (const media of ["rj45", "sfp"]) {
      this.shadowRoot.getElementById(`port_led_blink_${media}`)?.addEventListener("change", (ev) => this._onPortLedBlinkMediaChange(media, ev.target.checked));
      const speedSlider = this.shadowRoot.getElementById(`port_led_blink_speed_${media}`);
      speedSlider?.addEventListener("input", (ev) => {
        const value = this.shadowRoot.getElementById(`port_led_blink_rate_${media}`);
        if (value) value.textContent = `${ev.target.value}\xD7/s`;
      });
      speedSlider?.addEventListener("change", (ev) => this._emitConfig({
        [`port_led_blink_speed_${media}`]: portLedBlinkSpeedFromRate(ev.target.value)
      }));
    }
    this.shadowRoot.getElementById("port_led_blink_details")?.addEventListener("toggle", (ev) => {
      this._portLedBlinkExpanded = ev.target.open;
    });
    this.shadowRoot.getElementById("name")?.addEventListener("input", (ev) => this._onNameInput(ev));
    this.shadowRoot.getElementById("ports_per_row")?.addEventListener("input", (ev) => this._onPortsPerRowChange(ev));
    this.shadowRoot.getElementById("force_sequential_ports")?.addEventListener("change", (ev) => this._onForceSequentialPortsChange(ev));
    this.shadowRoot.getElementById("port_size")?.addEventListener("change", (ev) => this._onPortSizeInput(ev));
    const fontSlider = this.shadowRoot.getElementById("font_scale");
    fontSlider?.addEventListener("input", () => {
      this.shadowRoot.querySelector('output[for="font_scale"]').textContent = `${fontSlider.value}%`;
    });
    fontSlider?.addEventListener("change", () => {
      this._draftFontScale = normalizeFontScale(fontSlider.value);
      this._emitDraftPreviewConfig();
    });
    this.shadowRoot.getElementById("reset_font_scale")?.addEventListener("click", () => {
      this._draftFontScale = 100;
      this._emitDraftPreviewConfig();
      this._render();
    });
    this.shadowRoot.getElementById("use_theme_font")?.addEventListener("change", (ev) => {
      this._draftThemeFont = ev.target.checked;
      this._emitDraftPreviewConfig();
    });
    this.shadowRoot.getElementById("ap_scale")?.addEventListener("change", (ev) => this._onApScaleInput(ev));
    this.shadowRoot.getElementById("device_layout")?.addEventListener("change", (ev) => this._emitConfig({
      device_layout: ev.target.value === "combined" ? void 0 : ev.target.value,
      integrated_ports: void 0
    }));
    this.shadowRoot.getElementById("ups_layout")?.addEventListener("change", (ev) => this._emitConfig({
      ups_layout: ev.target.value === "combined" ? void 0 : ev.target.value
    }));
    this.shadowRoot.getElementById("ap_compact_view")?.addEventListener("change", (ev) => this._onApCompactViewChange(ev));
    this.shadowRoot.getElementById("ap_compact_show_header_telemetry")?.addEventListener("change", (ev) => this._onApCompactHeaderTelemetryChange(ev));
    this.shadowRoot.getElementById("background_opacity")?.addEventListener("change", (ev) => this._onBackgroundOpacityInput(ev));
    this.shadowRoot.getElementById("button_theme_style")?.addEventListener("change", (ev) => this._onButtonThemeStyleChange(ev));
    this.shadowRoot.getElementById("button_default_color")?.addEventListener("change", (ev) => this._onButtonDefaultColorChange(ev));
    this.shadowRoot.getElementById("wan_port")?.addEventListener("change", (ev) => this._onWanPortChange(ev));
    this.shadowRoot.getElementById("wan2_port")?.addEventListener("change", (ev) => this._onWan2PortChange(ev));
    this.shadowRoot.getElementById("edit_special_ports")?.addEventListener("change", (ev) => this._onEditSpecialPortsChange(ev));
    this.shadowRoot.getElementById("special_ports_list")?.addEventListener("click", (ev) => this._onSpecialPortToggle(ev));
    this.shadowRoot.getElementById("trust_link_speed_ports_list")?.addEventListener("click", (ev) => this._onTrustLinkSpeedPortToggle(ev));
    this.shadowRoot.getElementById("trust_link_speed_ports_details")?.addEventListener("toggle", (ev) => {
      this._trustLinkSpeedPortsExpanded = ev.target.open;
    });
    this.shadowRoot.getElementById("open_color_editor")?.addEventListener("click", () => this._onOpenColorStep());
    this.shadowRoot.getElementById("back_from_color_editor")?.addEventListener("click", () => this._onBackFromColorStep());
    this.shadowRoot.getElementById("reset_all_colors")?.addEventListener("click", () => this._onResetAllColors());
    this.shadowRoot.getElementById("apply_color_editor")?.addEventListener("click", () => this._onApplyDraftColors());
    this.shadowRoot.querySelectorAll(".color-slot-btn").forEach((btn) => btn.addEventListener("click", (ev) => this._onOpenColorDialog(ev)));
    this.shadowRoot.getElementById("close_color_dialog")?.addEventListener("click", () => this._onCloseColorDialog());
    this.shadowRoot.getElementById("close_color_picker")?.addEventListener("click", () => this._onCloseColorDialog());
    this.shadowRoot.getElementById("color_picker_hex")?.addEventListener("change", (ev) => this._onDraftColorHexInput(ev));
    this.shadowRoot.getElementById("color_picker_raw")?.addEventListener("change", (ev) => this._onDraftColorRawInput(ev));
    this.shadowRoot.getElementById("reset_color_slot")?.addEventListener("click", () => this._onResetSlotColor());
    this._restoreFocusState(focusState);
  }
  _patchWarning() {
    if (!this._rendered || !this.shadowRoot) return;
    const slot = this.shadowRoot.getElementById("warning_slot");
    if (!slot) return;
    slot.innerHTML = `${this._warningHTML()}${this._unavailableTelemetryHTML()}${this._upsDiagnosticsHTML()}`;
  }
  _patchFields() {
    if (!this._rendered || !this.shadowRoot) return;
    this._render();
  }
};
if (!customElements.get("unifi-device-card-editor")) {
  customElements.define("unifi-device-card-editor", UnifiDeviceCardEditor);
}

// src/unifi-device-card.js
var VERSION = "0.0.0-dev.48740b6";
var DEV_LOG_FLAG = "__UNIFI_DEVICE_CARD_VERSION_LOGGED__";
var LOG_LEVELS = { error: 0, warn: 1, info: 2, debug: 3, trace: 4 };
var CONTEXT_REFRESH_INTERVAL = 31e3;
var OUTLET_STATE_CONFIRMATION_TIMEOUT = 1e4;
var LOG_STYLES = {
  badge: "background:#00AEEF;color:#fff;padding:2px 6px;border-radius:2px;font-weight:700;",
  version: "background:#2a2a2a;color:#fff;padding:2px 6px;border-radius:2px;font-weight:700;",
  error: "color:#ff5f56;font-weight:700;",
  warn: "color:#ffbd2e;font-weight:700;",
  info: "color:#9effa1;font-weight:700;",
  debug: "color:#8ab4f8;font-weight:700;",
  trace: "color:#caa7ff;font-weight:700;"
};
var UnifiDeviceCard = class extends HTMLElement {
  static getConfigElement() {
    return document.createElement("unifi-device-card-editor");
  }
  static getStubConfig() {
    return {};
  }
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._ctx = null;
    this._selectedKey = null;
    this._fakeOutletStates = /* @__PURE__ */ new Map();
    this._pendingOutletActions = /* @__PURE__ */ new Map();
    this._outletErrors = /* @__PURE__ */ new Map();
    this._loading = false;
    this._loadToken = 0;
    this._loadedDeviceId = null;
    this._contextLoadedAt = 0;
    this._contextRetryAt = 0;
    this._contextRetryTimer = null;
    this._relevantStates = null;
    this._lastStates = null;
    this._resizeObserver = null;
    this._uptimeRefreshTimer = null;
    this._lastMeasuredWidth = 0;
    this._lastMeasuredPanelWidth = 0;
    this._cardSize = 8;
    this._instanceId = Math.random().toString(36).slice(2, 7);
    this._sfpConnectedSeen = /* @__PURE__ */ new Set();
  }
  _configuredLogLevel() {
    const raw = String(this._config?.log_level || "").toLowerCase().trim();
    if (raw && Object.prototype.hasOwnProperty.call(LOG_LEVELS, raw)) return raw;
    if (this._config?.debug === true) return "debug";
    return "warn";
  }
  _shouldLog(level) {
    const target = LOG_LEVELS[this._configuredLogLevel()];
    const current = LOG_LEVELS[level];
    if (current == null || target == null) return false;
    return current <= target;
  }
  _log(level, message, ...args) {
    if (!this._shouldLog(level)) return;
    const fn = level === "error" ? "error" : level === "warn" ? "warn" : "log";
    const levelLabel = level.toUpperCase();
    const device = this._config?.device_id ? ` ${this._config.device_id}` : "";
    const header = `%cUNIFI-DEVICE-CARD%c ${levelLabel}%c${device} #${this._instanceId}`;
    console[fn](
      header,
      LOG_STYLES.badge,
      LOG_STYLES[level] || LOG_STYLES.info,
      LOG_STYLES.version,
      message,
      ...args
    );
  }
  _numericState(entityId) {
    if (!entityId || !this._hass?.states) return null;
    const raw = this._hass.states[entityId]?.state;
    if (raw == null || raw === "unknown" || raw === "unavailable") return null;
    const n = Number.parseFloat(String(raw).replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  _buildPortDebugSnapshot(ctx) {
    if (!ctx || ctx.type !== "switch" && ctx.type !== "gateway") {
      return {
        summary: null,
        ports: []
      };
    }
    const slotData = this._buildSlotData(ctx);
    const ports = [...slotData?.specials || [], ...slotData?.numbered || []].filter((slot) => Number.isInteger(slot?.port)).sort((a, b) => a.port - b.port);
    let connected = 0;
    let poePorts = 0;
    let trafficPorts = 0;
    let poeTotalW = 0;
    const details = ports.map((slot) => {
      const linkUp = this._isPortConnected(slot);
      if (linkUp) connected += 1;
      const poeStatus = getPoeStatus(this._hass, slot);
      if (poeStatus.active) poePorts += 1;
      const poeNum = this._numericState(slot?.poe_power_entity);
      if (poeNum != null && poeNum > 0) poeTotalW += poeNum;
      const rx = this._numericState(slot?.rx_entity) || 0;
      const tx = this._numericState(slot?.tx_entity) || 0;
      const traffic = rx + tx;
      if (traffic > 0) trafficPorts += 1;
      return {
        port: slot.port,
        link: linkUp ? "up" : "down",
        speed: getPortSpeedText(this._hass, slot) || null,
        poe: poeStatus.active ? poeStatus.power || "on" : "off",
        rx,
        tx
      };
    });
    const topTraffic = [...details].sort((a, b) => b.rx + b.tx - (a.rx + a.tx)).filter((row) => row.rx + row.tx > 0).slice(0, 5).map((row) => ({
      port: row.port,
      rx: row.rx,
      tx: row.tx
    }));
    return {
      summary: {
        ports_total: ports.length,
        ports_connected: connected,
        ports_with_poe: poePorts,
        poe_total_w: Number(poeTotalW.toFixed(2)),
        ports_with_traffic: trafficPorts
      },
      ports: details,
      top_traffic: topTraffic
    };
  }
  connectedCallback() {
    if (this._resizeObserver) return;
    this._resizeObserver = new ResizeObserver(() => {
      const nextWidth = this._measuredCardWidth();
      if (Math.abs(nextWidth - this._lastMeasuredWidth) < 1) return;
      this._lastMeasuredWidth = nextWidth;
      this._render();
    });
    this._resizeObserver.observe(this);
    if (this._contextRetryAt) this._ensureLoaded();
    this._syncUptimeRefreshTimer();
  }
  disconnectedCallback() {
    this._clearContextRetryTimer();
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
    this._panelObserver?.disconnect();
    this._panelObserver = null;
    this._observedFrontPanel = null;
    this._clearUptimeRefreshTimer();
    this._clearUpsOutletActions();
  }
  setConfig(config) {
    const oldDeviceId = this._config?.device_id || null;
    const oldPortsPerRow = this._config?.ports_per_row;
    const oldFakeMode = this._config?.fake_device === true;
    const oldDefaultUplinkPort = this._config?.default_uplink_port || "";
    const oldDefaultOutlet = this._config?.default_outlet;
    const newConfig = { ...config || {} };
    const defaultOutlet = normalizeDefaultOutlet(newConfig.default_outlet);
    if (defaultOutlet) newConfig.default_outlet = defaultOutlet;
    else delete newConfig.default_outlet;
    const upsLayout = normalizeUpsLayout(newConfig.ups_layout);
    if (upsLayout === "combined") delete newConfig.ups_layout;
    else newConfig.ups_layout = upsLayout;
    const trustLinkSpeedPorts = normalizePositivePortNumbers(newConfig.trust_link_speed_ports);
    if (trustLinkSpeedPorts.length) {
      newConfig.trust_link_speed_ports = trustLinkSpeedPorts;
    } else {
      delete newConfig.trust_link_speed_ports;
    }
    const portNames = normalizePortNames(newConfig.port_name);
    if (Object.keys(portNames).length) {
      newConfig.port_name = portNames;
    } else {
      delete newConfig.port_name;
    }
    const lagGroups = normalizeLagGroups(newConfig.lag_groups);
    if (lagGroups.length) {
      newConfig.lag_groups = lagGroups;
    } else {
      delete newConfig.lag_groups;
    }
    const newDeviceId = newConfig?.device_id || null;
    const newFakeMode = newConfig?.fake_device === true;
    const dynamicPortDetailsEnabled = newConfig.dynamic_port_details === true;
    const dynamicPortDetailsWasEnabled = this._config?.dynamic_port_details === true;
    const dynamicOutletDetailsEnabled = isDynamicOutletDetailsEnabled(newConfig);
    const dynamicOutletDetailsWasEnabled = isDynamicOutletDetailsEnabled(this._config);
    this._config = newConfig;
    const selectedIsOutlet = this._selectedKey?.startsWith("outlet:");
    if (dynamicPortDetailsEnabled && !dynamicPortDetailsWasEnabled && !selectedIsOutlet || dynamicOutletDetailsEnabled && !dynamicOutletDetailsWasEnabled && selectedIsOutlet) {
      this._selectedKey = null;
    }
    if (oldDeviceId === newDeviceId && isOutletDeviceType(this._ctx?.type) && oldDefaultOutlet !== newConfig.default_outlet && !dynamicOutletDetailsEnabled) {
      const outlet = getDefaultUpsOutlet(this._ctx.outlet_entities, newConfig.default_outlet);
      this._selectedKey = outlet ? `outlet:${outlet.index}` : null;
    }
    if (oldDeviceId === newDeviceId && oldDefaultUplinkPort !== (newConfig.default_uplink_port || "") && !dynamicPortDetailsEnabled && this._ctx) {
      const slotData = this._buildSlotData(this._ctx);
      const displaySlots = this._applySpecialPortSelection(slotData.specials, slotData.numbered);
      const defaultPort = getDefaultPort(
        [...slotData.specials, ...slotData.numbered],
        getDefaultPortCandidates(
          this._ctx?.type,
          this._ctx?.layout,
          slotData.specials,
          slotData.numbered
        ),
        newConfig.default_uplink_port,
        (slot) => this._isPortConnected(slot)
      );
      this._selectedKey = resolveDisplayPort(
        defaultPort,
        [...displaySlots.specials, ...displaySlots.numbered]
      )?.key || null;
    }
    this._log("info", "setConfig", {
      device_id: newDeviceId || null,
      log_level: this._configuredLogLevel()
    });
    if (oldDeviceId !== newDeviceId || oldFakeMode !== newFakeMode || oldPortsPerRow !== newConfig.ports_per_row) {
      this._resetDeviceContext();
      if (this._hass && newDeviceId) {
        this._ensureLoaded();
        return;
      }
    }
    this._render();
  }
  set hass(hass) {
    const previousHass = this._hass;
    this._hass = hass;
    if (previousHass && previousHass.connection !== hass?.connection) {
      this._resetDeviceContext();
    }
    this._ensureLoaded();
    const outletActionsChanged = this._finishConfirmedUpsOutletActions();
    this._log("trace", "hass update");
    const telemetrySelectionChanged = this._refreshTelemetrySelection(previousHass);
    const relevantStateChanges = this._hasRelevantStateChanges(previousHass, hass);
    if (!previousHass || !this._ctx || telemetrySelectionChanged || outletActionsChanged || relevantStateChanges) {
      this._render();
    }
  }
  _refreshTelemetrySelection(previousHass = null) {
    const candidates = this._ctx?.telemetry_entities;
    if (!Array.isArray(candidates) || !candidates.length) return false;
    if (previousHass && !candidates.some((entity) => (this._relevantStates ? this._relevantStates.get(entity.entity_id) : previousHass.states?.[entity.entity_id]) !== this._hass?.states?.[entity.entity_id])) {
      return false;
    }
    const telemetry = getDeviceTelemetry(candidates, this._hass);
    let changed = false;
    for (const [key, entityId] of Object.entries(telemetry)) {
      if (this._ctx[key] === entityId) continue;
      this._ctx[key] = entityId;
      changed = true;
    }
    return changed;
  }
  getCardSize() {
    return this._cardSize || this._estimateCardSize();
  }
  // Sections view sizing. Derived from the device type only, never from a
  // measurement: getGridOptions() decides the width that a measurement would
  // read back, so feeding one in would oscillate. Whatever width the card
  // actually receives is handled by the row repacking in _buildEffectiveRows().
  getGridOptions() {
    const layoutMode = this._deviceLayoutMode(this._ctx);
    const rendersNetworkPanel = layoutMode !== "ap" && (this._ctx?.type === "switch" || this._ctx?.type === "gateway");
    if (!rendersNetworkPanel) {
      return { columns: 12, rows: "auto" };
    }
    const layout = this._ctx?.layout;
    const rows = layout?.rows || [];
    let widest = 0;
    if (layout?.rj45_odd_even === true) {
      for (let i = 0; i < rows.length; i += 2) {
        const pair = (rows[i]?.length || 0) + (rows[i + 1]?.length || 0);
        widest = Math.max(widest, Math.ceil(pair / 2));
      }
    } else {
      widest = rows.reduce((max, row) => Math.max(max, row.length), 0);
    }
    const perRow = /* @__PURE__ */ new Map();
    for (const slot of layout?.specialSlots || []) {
      if (Number.isInteger(slot?.row)) perRow.set(slot.row, (perRow.get(slot.row) || 0) + 1);
    }
    const slots = widest + Math.max(0, ...perRow.values());
    const needed = slots * (this._portSize() + 4) + 28;
    const columns = Math.min(48, Math.max(12, Math.ceil(needed / 36)));
    return { columns, rows: "auto" };
  }
  _estimateCardSize() {
    if (!this._config?.device_id) return 4;
    if (!this._ctx) return 5;
    if (this._ctx?.type === "access_point" || this._ctx?.layout?.supportsHybridLayouts) {
      if (this._apCompactViewEnabled()) return this._ctx?.ap_uplink ? 7 : 6;
      return this._ctx?.ap_uplink ? 9 : 8;
    }
    const { specials, numbered } = this._buildSlotData(this._ctx);
    const specialPortsInUse = new Set(
      specials.map((slot) => slot?.port).filter((port) => Number.isInteger(port))
    );
    const visibleNumbered = numbered.filter((slot) => !specialPortsInUse.has(slot.port));
    const panelRows = this._buildEffectiveRows(this._ctx, visibleNumbered).length + (specials.length ? 1 : 0);
    const selected = [...specials, ...visibleNumbered].find((slot) => slot.key === this._selectedKey) || (this._config?.dynamic_port_details === true ? null : specials[0] || visibleNumbered[0]) || null;
    const hasPoe = !!(selected?.poe_switch_entity || selected?.poe_power_entity || selected?.power_cycle_entity);
    const hasTraffic2 = !!(selected?.rx_entity || selected?.tx_entity);
    return Math.max(6, Math.min(20, 5 + panelRows + (hasPoe ? 1 : 0) + (hasTraffic2 ? 1 : 0)));
  }
  _updateCardSize() {
    const cardEl = this.shadowRoot?.querySelector("ha-card");
    if (!cardEl) return;
    const measured = Math.max(1, Math.ceil(cardEl.getBoundingClientRect().height / 50));
    const nextSize = Number.isFinite(measured) ? measured : this._estimateCardSize();
    if (nextSize === this._cardSize) return;
    this._cardSize = nextSize;
  }
  // Watch the panel itself, not only the host. The host can keep its size
  // while the panel gains room, and a sections view resizes the card after the
  // first paint, so a host-only observer misses the change that decides how
  // many ports fit in a row.
  _observeFrontPanel() {
    const panel = this.shadowRoot?.querySelector(".frontpanel");
    if (!panel || panel === this._observedFrontPanel) return;
    if (!this._panelObserver) {
      this._panelObserver = new ResizeObserver(() => {
        if (this._maxFittableColumns() === this._renderedFittableColumns) return;
        this._render();
      });
    }
    if (this._observedFrontPanel) this._panelObserver.unobserve(this._observedFrontPanel);
    this._observedFrontPanel = panel;
    this._panelObserver.observe(panel);
  }
  _finalizeRender() {
    requestAnimationFrame(() => {
      this._updateCardSize();
      const panelWidth = this._measuredFrontPanelContentWidth();
      if (panelWidth <= 0) return;
      this._observeFrontPanel();
      const widthChanged = Math.abs(panelWidth - this._lastMeasuredPanelWidth) >= 1;
      const columnsChanged = this._maxFittableColumns() !== this._renderedFittableColumns;
      if (!widthChanged && !columnsChanged) return;
      this._lastMeasuredPanelWidth = panelWidth;
      this._render();
    });
  }
  _t(key) {
    return t(this._hass, key);
  }
  _translateState(raw) {
    if (!raw || raw === "\u2014") return raw;
    const key = `state_${String(raw).toLowerCase().replace(/\s+/g, "_")}`;
    const translated = this._t(key);
    return translated === key ? raw : translated;
  }
  _clearUptimeRefreshTimer() {
    if (!this._uptimeRefreshTimer) return;
    clearTimeout(this._uptimeRefreshTimer);
    this._uptimeRefreshTimer = null;
  }
  _isTimestampUptimeEntity(entityId) {
    if (!entityId || !this._hass) return false;
    return isUptimeTimestampState(stateObj(this._hass, entityId));
  }
  _syncUptimeRefreshTimer() {
    const needsRefresh = this.isConnected && (this._ctx?.type === "access_point" || this._ctx?.layout?.supportsHybridLayouts) && this._isTimestampUptimeEntity(this._ctx?.uptime_entity);
    if (!needsRefresh) {
      this._clearUptimeRefreshTimer();
      return;
    }
    if (this._uptimeRefreshTimer) return;
    const now = Date.now();
    const nextMinuteDelay = 6e4 - now % 6e4;
    this._uptimeRefreshTimer = setTimeout(() => {
      this._uptimeRefreshTimer = null;
      if (!this.isConnected) return;
      this._render();
    }, nextMinuteDelay || 6e4);
  }
  _cardBgStyle() {
    const color = this._config?.background_color || "var(--card-background-color)";
    const opacityRaw = Number.parseInt(this._config?.background_opacity, 10);
    const opacity = Number.isFinite(opacityRaw) ? Math.min(100, Math.max(0, opacityRaw)) : 100;
    if (opacity >= 100) return color;
    return `color-mix(in srgb, ${color} ${opacity}%, transparent)`;
  }
  _cardChromeBgStyle() {
    if (this._ctx?.type === "switch" || this._ctx?.type === "gateway") {
      return this._cardBgStyle();
    }
    return this._cardBgStyle();
  }
  _customColorVars() {
    const vars = [];
    const buttonThemeStyle = this._config?.button_theme_style !== false;
    const buttonDefaultColor = this._config?.button_default_color !== false;
    if (buttonThemeStyle) {
      vars.push("--udc-button-bg: var(--primary-color, #0090d9)");
      vars.push("--udc-button-text-color: var(--text-primary-color, #ffffff)");
      vars.push("--udc-button-secondary-bg: var(--card-background-color, var(--udc-surf2))");
      vars.push("--udc-button-secondary-text-color: var(--primary-text-color, var(--udc-text))");
      vars.push("--udc-button-border-color: var(--divider-color, var(--udc-border))");
    } else if (!buttonDefaultColor) {
      vars.push(`--udc-button-bg: ${this._config?.button_color || "#0090d9"}`);
      vars.push(`--udc-button-text-color: ${this._config?.button_text_color || "#ffffff"}`);
      vars.push(`--udc-button-secondary-bg: ${this._config?.button_secondary_color || this._config?.button_color || "var(--udc-surf2)"}`);
      vars.push(`--udc-button-secondary-text-color: ${this._config?.button_secondary_text_color || this._config?.button_text_color || "var(--primary-text-color, var(--udc-text))"}`);
      vars.push(`--udc-button-border-color: ${this._config?.button_border_color || "var(--udc-border)"}`);
    }
    const pairs = [
      ["title_color", "--udc-title-color"],
      ["telemetry_color", "--udc-telemetry-color"],
      ["label_color", "--udc-label-color"],
      ["value_color", "--udc-value-color"],
      ["meta_color", "--udc-meta-color"],
      ["port_label_color", "--udc-port-label-color"],
      ["special_port_label_color", "--udc-special-port-label-color"],
      ["ap_color", "--udc-ap-color"],
      ["ap_ring_color", "--udc-ap-ring-color"],
      ["ap_inner_color", "--udc-ap-inner-color"]
    ];
    for (const [configKey, cssVar] of pairs) {
      const value = this._config?.[configKey];
      if (value) vars.push(`${cssVar}: ${value}`);
    }
    const linkLedColors = [
      ["link_color_10-100", "--udc-link-color-10-100"],
      ["link_color_1000", "--udc-link-color-1000"],
      ["link_color_2.5g", "--udc-link-color-2-5g"],
      ["link_color_10g", "--udc-link-color-10g"]
    ];
    for (const [configKey, cssVar] of linkLedColors) {
      const value = normalizeLinkLedColor(this._config?.[configKey]);
      if (value) vars.push(`${cssVar}: ${value}`);
    }
    return vars.length ? `; ${vars.join("; ")}` : "";
  }
  _portSize() {
    const raw = Number.parseInt(this._config?.port_size, 10);
    if (!Number.isFinite(raw)) return 36;
    return Math.min(52, Math.max(24, raw));
  }
  _apScale() {
    const raw = Number.parseInt(this._config?.ap_scale, 10);
    if (!Number.isFinite(raw)) return 100;
    return Math.min(140, Math.max(25, raw));
  }
  _apCompactViewEnabled() {
    return (this._ctx?.type === "access_point" || this._ctx?.layout?.supportsHybridLayouts) && this._config?.ap_compact_view === true;
  }
  _telemetryEnabled() {
    return this._config?.show_telemetry !== false;
  }
  _apCompactHeaderTelemetryEnabled() {
    return (this._ctx?.type === "access_point" || this._ctx?.layout?.supportsHybridLayouts) && this._telemetryEnabled() && this._config?.ap_compact_show_header_telemetry === true;
  }
  _maxPortColumns() {
    const rows = this._ctx?.layout?.rows || [];
    const maxRowCols = rows.reduce((max, row) => Math.max(max, row.length || 0), 0);
    const specialCols = (this._ctx?.layout?.specialSlots || []).length;
    return Math.max(1, maxRowCols, specialCols);
  }
  _effectivePortSize() {
    const configured = this._portSize();
    return configured;
  }
  _measuredCardWidth() {
    const hostWidth = this.getBoundingClientRect?.().width || this.offsetWidth || 0;
    if (hostWidth > 0) return hostWidth;
    const cardWidth = this.shadowRoot?.querySelector("ha-card")?.getBoundingClientRect?.().width || 0;
    if (cardWidth > 0) return cardWidth;
    return this.parentElement?.getBoundingClientRect?.().width || 0;
  }
  _measuredFrontPanelContentWidth() {
    const frontPanel = this.shadowRoot?.querySelector(".frontpanel");
    if (!frontPanel) return 0;
    const panelWidth = frontPanel.getBoundingClientRect?.().width || frontPanel.clientWidth || 0;
    if (panelWidth <= 0) return 0;
    const computed = getComputedStyle(frontPanel);
    const paddingLeft = Number.parseFloat(computed.paddingLeft) || 0;
    const paddingRight = Number.parseFloat(computed.paddingRight) || 0;
    return Math.max(0, panelWidth - paddingLeft - paddingRight);
  }
  _maxFittableColumns() {
    const configuredPPR = Number.parseInt(this._config?.ports_per_row, 10);
    if (Number.isFinite(configuredPPR) && configuredPPR > 0) return Infinity;
    const portSize = this._portSize();
    const panelContentWidth = this._measuredFrontPanelContentWidth();
    const hostWidth = this._measuredCardWidth();
    if (!panelContentWidth && !hostWidth) return Infinity;
    const horizontalPadding = 24;
    const gap = 6;
    const slotWidth = Math.max(1, portSize - 2);
    const available = panelContentWidth > 0 ? panelContentWidth : Math.max(180, hostWidth - horizontalPadding);
    return Math.max(1, Math.floor((available + gap) / (slotWidth + gap)));
  }
  _wholeNumberState(entityId) {
    if (!entityId || !this._hass) return "\u2014";
    const obj = stateObj(this._hass, entityId);
    if (!obj) return "\u2014";
    const raw = Number.parseFloat(String(obj.state ?? "").replace(",", "."));
    if (!Number.isFinite(raw)) return formatState(this._hass, entityId);
    const unit = obj.attributes?.unit_of_measurement;
    const intValue = Math.round(raw);
    return unit ? `${intValue} ${unit}` : String(intValue);
  }
  _apStatusRaw(entityId) {
    if (!entityId || !this._hass) return "\u2014";
    const obj = stateObj(this._hass, entityId);
    if (!obj?.state) return "\u2014";
    return String(obj.state);
  }
  _apStatusState(entityId) {
    const raw = this._apStatusRaw(entityId);
    return raw === "\u2014" ? raw : this._translateState(raw);
  }
  _apUptimeState(entityId) {
    if (!entityId || !this._hass) return "\u2014";
    return formatUptimeState(this._hass, entityId);
  }
  _apLedColorValue() {
    const colorEntity = this._ctx?.led_color_entity;
    const colorStateObj = colorEntity ? stateObj(this._hass, colorEntity) : null;
    const raw = String(colorStateObj?.state || "").trim();
    if (raw && raw !== "unknown" && raw !== "unavailable") {
      if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) return raw;
      if (/^rgb\(/i.test(raw)) return raw;
    }
    const ledObj = this._ctx?.led_switch_entity ? stateObj(this._hass, this._ctx.led_switch_entity) : null;
    const rgbAttr = ledObj?.attributes?.rgb_color || colorStateObj?.attributes?.rgb_color;
    if (Array.isArray(rgbAttr) && rgbAttr.length === 3) {
      const [r, g, b] = rgbAttr.map((n) => Math.max(0, Math.min(255, Number(n) || 0)));
      return `rgb(${r}, ${g}, ${b})`;
    }
    const named = raw.toLowerCase();
    const map = {
      blue: "#0000ff",
      white: "#ffffff",
      red: "#ff3b30",
      green: "#33d35d",
      orange: "#efb21a",
      amber: "#efb21a",
      yellow: "#efb21a",
      warm_white: "#f5deb3",
      cool_white: "#dbeafe",
      purple: "#8b5cf6",
      pink: "#ec4899"
    };
    return map[named] || null;
  }
  _apLedState() {
    const ledEntity = this._ctx?.led_switch_entity;
    const ledEnabled = ledEntity ? isOn(this._hass, ledEntity) : this._isDeviceOnline();
    const defaultColor = this._config?.ap_led_color || this._ctx?.layout?.apLedDefaultColor || "#0000ff";
    const ringColor = ledEnabled ? this._apLedColorValue() || defaultColor : "#868b93";
    return { ledEntity, ledEnabled, ringColor };
  }
  _enabledNetworkMetrics() {
    if (this._ctx?.type === "access_point" && this._config?.show_uplink_metrics === true) return this._ctx.network_metrics;
    if (this._ctx?.type === "gateway" && this._config?.show_speedtest === true) return this._ctx.network_metrics;
    return null;
  }
  _renderNetworkMetrics() {
    const metrics = this._enabledNetworkMetrics();
    if (!metrics || !Object.keys(metrics).length) return "";
    const labels = {
      device_uplink_rx_rate: "RX",
      device_uplink_tx_rate: "TX",
      device_uplink_mlo_links: "MLO",
      speedtest_download: "Download",
      speedtest_upload: "Upload",
      speedtest_ping: "Ping"
    };
    const items = [];
    for (const [key, id] of Object.entries(metrics)) {
      const obj = this._hass?.states?.[id];
      const raw = String(obj?.state ?? "").trim();
      const number = Number(raw);
      if (!raw || !Number.isFinite(number) || number < 0) continue;
      const unit = obj.attributes?.unit_of_measurement;
      const value = this._hass.formatEntityState?.(obj) || (unit ? `${number} ${unit}` : String(number));
      items.push(`<div class="detail-item">
        <div class="detail-label">${labels[key]}</div>
        <div class="detail-value">${this._escapeHtml(value)}</div>
      </div>`);
    }
    if (!items.length) return "";
    const title = this._ctx.type === "gateway" ? "Speedtest" : this._t("uplink");
    return `<div class="section network-metrics">
      <div class="detail-title">${this._escapeHtml(title)}</div>
      <div class="network-values">${items.join("")}</div>
    </div>`;
  }
  _apUplinkText(uplink) {
    if (!uplink) return null;
    const deviceLabel = String(uplink.via_device_name || uplink.via_mac || "").trim();
    return deviceLabel || null;
  }
  _escapeAttr(value) {
    return String(value ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&#39;");
  }
  _escapeHtml(value) {
    return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  _safeClassToken(value, fallback = "") {
    const token = String(value ?? "").trim();
    if (!token) return fallback;
    return /^[a-z0-9_-]+$/i.test(token) ? token : fallback;
  }
  _formatEntityName(entityId, fallback = "") {
    const fallbackName = String(fallback ?? "").trim();
    const obj = entityId ? this._hass?.states?.[entityId] : null;
    const formatter = this._hass?.formatEntityName;
    if (obj && typeof formatter === "function") {
      try {
        const formatted = String(formatter(obj) ?? "").trim();
        if (formatted) return formatted;
      } catch (err) {
      }
    }
    return fallbackName;
  }
  _fiveGPercent(entityId) {
    const raw = this._numericState(entityId);
    if (raw == null) return null;
    return Math.max(0, Math.min(100, raw));
  }
  _fiveGBackupDisplayData(uptime) {
    const cpuPercent = this._fiveGPercent(this._ctx?.cpu_utilization_entity);
    const memoryPercent = this._fiveGPercent(this._ctx?.memory_utilization_entity);
    return {
      uptime: String(uptime || "\u2014"),
      cpuPercent,
      memoryPercent,
      cpuBar: cpuPercent ?? 0,
      memoryBar: memoryPercent ?? 0
    };
  }
  _apUplinkTooltip(uplink) {
    if (!uplink) return "";
    const lines = [];
    const kind = String(uplink.kind || "").toLowerCase();
    if (kind === "mesh") lines.push("Mesh Uplink");
    else if (kind === "wired") lines.push("Wired Uplink");
    else lines.push("Uplink");
    if (uplink.via_device_name) lines.push(`Device: ${uplink.via_device_name}`);
    if (uplink.remote_port) lines.push(`Port: ${uplink.remote_port}`);
    if (uplink.via_mac) lines.push(`MAC: ${uplink.via_mac}`);
    return lines.join(" \xB7 ");
  }
  _toClientNames(value) {
    if (!Array.isArray(value)) return [];
    const out = [];
    for (const entry of value) {
      if (typeof entry === "string" && entry.trim()) {
        out.push(entry.trim());
        continue;
      }
      if (entry && typeof entry === "object") {
        const name = entry.name || entry.hostname || entry.client_name || entry.display_name || entry.mac || "";
        if (String(name).trim()) out.push(String(name).trim());
      }
    }
    return out;
  }
  _getPortClientInfo(slot) {
    const candidates = new Set([
      slot?.link_entity,
      slot?.speed_entity,
      slot?.port_switch_entity,
      slot?.poe_power_entity,
      slot?.rx_entity,
      slot?.tx_entity,
      ...Array.isArray(slot?.raw_entities) ? slot.raw_entities : []
    ].filter(Boolean));
    const numericKeys = [
      "connected_clients",
      "client_count",
      "clients",
      "num_clients",
      "active_clients",
      "station_count"
    ];
    const listKeys = ["clients", "connected_clients", "client_list", "stations", "hosts"];
    let bestCount = null;
    let bestNames = [];
    for (const entityId of candidates) {
      const obj = stateObj(this._hass, entityId);
      const attrs = obj?.attributes;
      if (!attrs || typeof attrs !== "object") continue;
      const stateNum = Number.parseInt(String(obj?.state ?? ""), 10);
      if (Number.isInteger(stateNum) && stateNum >= 0 && (entityId.includes("clients") || String(attrs?.friendly_name || "").toLowerCase().includes("clients"))) {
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
        const names = this._toClientNames(attrs[key]);
        if (names.length > bestNames.length) bestNames = names;
      }
    }
    if ((bestCount == null || bestCount === 0) && bestNames.length === 0) return null;
    const count = bestCount != null ? bestCount : bestNames.length;
    return { count, names: bestNames.slice(0, 8) };
  }
  _extractClientNameFromStateObj(obj, entityId) {
    const attrs = obj?.attributes || {};
    const fallback = String(attrs.friendly_name || "").trim() || String(entityId || "").replace(/^device_tracker\./i, "").replace(/_/g, " ").trim();
    return this._formatEntityName(entityId, fallback);
  }
  _extractPortFromAttributes(attrs, entityId = "") {
    const keys = [
      "port",
      "switch_port",
      "sw_port",
      "uplink_port",
      "uplink_remote_port",
      "remote_port",
      "network_port",
      "port_number",
      "wired_port"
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
  _extractParentMacFromAttributes(attrs) {
    const keys = [
      "sw_mac",
      "switch_mac",
      "uplink_mac",
      "uplink_device_mac",
      "wired_uplink_mac",
      "switch_uplink_mac",
      "connected_to_mac",
      "parent_mac",
      "parent_device_mac",
      "network_device_mac"
    ];
    for (const key of keys) {
      const mac = normalizeMac(attrs?.[key]);
      if (mac) return mac;
    }
    return null;
  }
  _extractParentText(attrs) {
    const textKeys = [
      "connected_to",
      "uplink",
      "uplink_source",
      "source",
      "network_device",
      "network_path",
      "connection_path",
      "switch",
      "parent"
    ];
    return textKeys.map((key) => String(attrs?.[key] ?? "").trim()).filter(Boolean).join(" ").toLowerCase();
  }
  _matchesParentDevice(attrs, deviceMac) {
    const parentMac = this._extractParentMacFromAttributes(attrs);
    if (parentMac) return parentMac === deviceMac;
    const parentText = this._extractParentText(attrs);
    if (!parentText) return false;
    const deviceName = String(this._ctx?.name || "").toLowerCase().trim();
    const deviceModel = String(this._ctx?.model || "").toLowerCase().trim();
    if (deviceName && parentText.includes(deviceName)) return true;
    if (deviceModel && parentText.includes(deviceModel)) return true;
    return false;
  }
  _buildPortClientIndex() {
    const deviceMac = normalizeMac(this._ctx?.identity?.primary_mac);
    if (!deviceMac || !this._hass?.states) return /* @__PURE__ */ new Map();
    const byPort = /* @__PURE__ */ new Map();
    for (const [entityId, obj] of Object.entries(this._hass.states)) {
      const isTracker = entityId.startsWith("device_tracker.");
      if (isTracker && obj?.state === "not_home") continue;
      const attrs = obj?.attributes || {};
      if (!this._matchesParentDevice(attrs, deviceMac)) continue;
      const port = this._extractPortFromAttributes(attrs, entityId);
      if (!Number.isInteger(port) || port < 1) continue;
      if (!byPort.has(port)) {
        byPort.set(port, { count: 0, names: /* @__PURE__ */ new Set() });
      }
      const entry = byPort.get(port);
      if (isTracker) {
        const name = this._extractClientNameFromStateObj(obj, entityId);
        if (name) entry.names.add(name);
      }
      const stateNum = Number.parseInt(String(obj?.state ?? ""), 10);
      const friendly = String(attrs?.friendly_name || "").toLowerCase();
      const looksLikeClientCounter = entityId.includes("clients") || friendly.includes("clients") || friendly.includes("ger\xE4te");
      if (looksLikeClientCounter && Number.isInteger(stateNum) && stateNum >= 0) {
        entry.count = Math.max(entry.count, stateNum);
      }
      const attrNames = this._toClientNames(attrs?.clients || attrs?.connected_clients || attrs?.client_list);
      for (const name of attrNames) {
        entry.names.add(name);
      }
      entry.count = Math.max(entry.count, entry.names.size);
    }
    return byPort;
  }
  _buildSlotData(ctx) {
    const discovered = Array.isArray(ctx?.numberedPorts) ? ctx.numberedPorts : [];
    const numberedRaw = mergePortsWithLayout(ctx?.layout, discovered);
    const specialsRaw = mergeSpecialsWithLayout(
      ctx?.layout,
      ctx?.type === "gateway" ? discoverSpecialPorts(ctx.entities, ctx.layout?.interfacePorts) : [],
      discovered
    );
    this._applyManualPortSensorOverrides(numberedRaw, specialsRaw, ctx?.layout);
    if (ctx?.type === "gateway") {
      return applyLagGroups(applyPortNames(applyGatewayPortOverrides(
        this._config,
        specialsRaw,
        numberedRaw,
        ctx?.layout
      ), this._config?.port_name), this._config?.lag_groups);
    }
    return applyLagGroups(
      applyPortNames({ specials: specialsRaw, numbered: numberedRaw }, this._config?.port_name),
      this._config?.lag_groups
    );
  }
  _relevantStateEntityIds() {
    const ids = /* @__PURE__ */ new Set();
    for (const entity of this._ctx?.entities || []) {
      if (entity?.entity_id) ids.add(entity.entity_id);
    }
    for (const entity of this._ctx?.telemetry_entities || []) {
      if (entity?.entity_id) ids.add(entity.entity_id);
    }
    const directEntityKeys = [
      "cpu_utilization_entity",
      "cpu_temperature_entity",
      "memory_utilization_entity",
      "temperature_entity",
      "online_entity",
      "uptime_entity",
      "clients_entity",
      "status_entity",
      "ap_status_entity",
      "led_switch_entity",
      "led_color_entity",
      "reboot_entity"
    ];
    for (const id of Object.values(this._enabledNetworkMetrics() || {})) ids.add(id);
    for (const key of directEntityKeys) {
      const entityId = this._ctx?.[key];
      if (entityId) ids.add(entityId);
    }
    for (const outlet of this._ctx?.outlet_entities || []) {
      if (outlet.entity_id) ids.add(outlet.entity_id);
      if (outlet.power_entity) ids.add(outlet.power_entity);
    }
    const { specials, numbered } = this._buildSlotData(this._ctx);
    const portEntityKeys = [
      "link_entity",
      "speed_entity",
      "poe_switch_entity",
      "poe_power_entity",
      "port_switch_entity",
      "power_cycle_entity",
      "rx_entity",
      "tx_entity"
    ];
    for (const slot of [...specials, ...numbered]) {
      for (const key of portEntityKeys) {
        if (slot?.[key]) ids.add(slot[key]);
      }
    }
    return ids;
  }
  _hasRelevantStateChanges(previousHass, nextHass) {
    const entityIds = this._relevantStateEntityIds();
    const previousStates = this._lastStates || {};
    const nextStates = nextHass?.states || {};
    this._lastStates = nextStates;
    const previousRelevantStates = this._relevantStates;
    this._relevantStates = new Map(Array.from(entityIds, (id) => [id, nextStates[id]]));
    if (previousHass?.language !== nextHass?.language || previousHass?.locale !== nextHass?.locale || previousHass?.formatEntityName !== nextHass?.formatEntityName) return true;
    if (!previousRelevantStates || !entityIds.size) return true;
    for (const id of entityIds) {
      if (previousRelevantStates.get(id) !== this._relevantStates.get(id)) return true;
    }
    const deviceMac = normalizeMac(this._ctx?.identity?.primary_mac);
    if (deviceMac) {
      for (const id of /* @__PURE__ */ new Set([...Object.keys(previousStates), ...Object.keys(nextStates)])) {
        const previous = previousStates[id];
        const next = nextStates[id];
        if (previous === next) continue;
        if (this._matchesParentDevice(previous?.attributes || {}, deviceMac) || this._matchesParentDevice(next?.attributes || {}, deviceMac)) return true;
      }
    }
    return false;
  }
  _manualPortSpeedOverrides() {
    const out = /* @__PURE__ */ new Map();
    const entries = Object.entries(this._config || {});
    for (const [key, value] of entries) {
      const match = String(key || "").match(/^port_(\d+)$/i);
      if (!match) continue;
      const port = Number.parseInt(match[1], 10);
      const entityId = String(value || "").trim();
      if (!Number.isInteger(port) || port < 1 || !entityId) continue;
      out.set(port, entityId);
    }
    return out;
  }
  _applyManualPortSensorOverrides(numbered, specials, layout) {
    const overrides = this._manualPortSpeedOverrides();
    if (!overrides.size) return;
    const overrideEntities = new Set(overrides.values());
    for (const slots of [numbered, specials]) {
      for (const [index, slot] of slots.entries()) {
        if (overrides.has(slot.port)) {
          slots[index] = { ...slot, raw_entities: [...slot.raw_entities || []] };
        } else if (overrideEntities.has(slot.speed_entity)) {
          slots[index] = { ...slot, speed_entity: null };
        }
      }
    }
    const allSlots = [...numbered, ...specials];
    for (const [port, entityId] of overrides.entries()) {
      const slot = allSlots.find((entry) => entry.port === port);
      if (!slot) continue;
      slot.speed_entity = entityId;
      if (!slot.raw_entities.includes(entityId)) slot.raw_entities.push(entityId);
      const derivedRx = this._deriveTelemetrySibling(entityId, "rx");
      if (derivedRx) {
        slot.rx_entity = derivedRx;
        if (!slot.raw_entities.includes(derivedRx)) slot.raw_entities.push(derivedRx);
      }
      const derivedTx = this._deriveTelemetrySibling(entityId, "tx");
      if (derivedTx) {
        slot.tx_entity = derivedTx;
        if (!slot.raw_entities.includes(derivedTx)) slot.raw_entities.push(derivedTx);
      }
      if (!allowsPoeOutput(layout, port)) continue;
      const derivedPoePower = this._deriveTelemetrySibling(entityId, "poe_power");
      if (derivedPoePower) {
        slot.poe_power_entity = derivedPoePower;
        if (!slot.raw_entities.includes(derivedPoePower)) slot.raw_entities.push(derivedPoePower);
      }
      const derivedPoeSwitch = this._deriveTelemetrySibling(entityId, "poe_switch");
      if (derivedPoeSwitch) {
        slot.poe_switch_entity = derivedPoeSwitch;
        if (!slot.raw_entities.includes(derivedPoeSwitch)) slot.raw_entities.push(derivedPoeSwitch);
      }
    }
  }
  _deriveTelemetrySibling(speedEntityId, metric) {
    const source = String(speedEntityId || "").trim();
    if (!source.startsWith("sensor.") || !source.endsWith("_link_speed")) return null;
    const base = source.replace(/^sensor\./i, "").replace(/_link_speed$/i, "");
    if (!base) return null;
    const candidates = metric === "rx" ? [`sensor.${base}_rx`] : metric === "tx" ? [`sensor.${base}_tx`] : metric === "poe_power" ? [
      `sensor.${base}_poe_power`,
      `sensor.${base}_poe_consumption`,
      `sensor.${base}_power_draw`
    ] : metric === "poe_switch" ? [
      `switch.${base}_poe`,
      `switch.${base}_poe_enabled`,
      `switch.${base}_poe_port_control`,
      `switch.${base}_port_poe`
    ] : [];
    if (!candidates.length) return null;
    return candidates.find((candidate) => !!this._hass?.states?.[candidate]) || null;
  }
  _normalizePortList(value) {
    if (!Array.isArray(value)) return [];
    const numeric = value.map((entry) => Number.parseInt(entry, 10)).filter((num) => Number.isInteger(num) && num > 0);
    return Array.from(new Set(numeric)).sort((a, b) => a - b);
  }
  _applySpecialPortSelection(specials, numbered) {
    const specialPortDefaults = specials.map((slot) => slot?.port).filter((port) => Number.isInteger(port));
    const hasEditMode = this._config?.edit_special_ports === true;
    const hasExplicitSpecialPorts2 = hasEditMode && Object.prototype.hasOwnProperty.call(this._config || {}, "special_ports");
    const selectedPorts = hasEditMode ? hasExplicitSpecialPorts2 ? this._normalizePortList(this._config?.special_ports) : this._normalizePortList(specialPortDefaults) : this._normalizePortList([
      ...specialPortDefaults,
      ...this._normalizePortList(this._config?.custom_special_ports)
    ]);
    const allByPort = /* @__PURE__ */ new Map();
    for (const slot of [...specials, ...numbered]) {
      if (!Number.isInteger(slot?.port) || allByPort.has(slot.port)) continue;
      allByPort.set(slot.port, slot);
    }
    const selectedSet = new Set(selectedPorts);
    const nextSpecials = selectedPorts.map((port) => allByPort.get(port)).filter(Boolean).map((slot) => ({ ...slot, kind: "special", label: slot.label || String(slot.port) }));
    const numberedByPort = new Map(
      numbered.filter((slot) => Number.isInteger(slot?.port)).map((slot) => [slot.port, slot])
    );
    const nextNumbered = numbered.filter((slot) => !selectedSet.has(slot.port)).map((slot) => ({ ...slot, kind: "numbered", label: slot.label || String(slot.port) }));
    for (const slot of specials) {
      if (!Number.isInteger(slot?.port) || selectedSet.has(slot.port)) continue;
      if (numberedByPort.has(slot.port)) continue;
      nextNumbered.push({
        ...slot,
        key: `port-${slot.port}`,
        kind: "numbered",
        label: String(slot.port)
      });
    }
    nextNumbered.sort((a, b) => (a.port || 0) - (b.port || 0));
    return { specials: nextSpecials, numbered: nextNumbered };
  }
  _buildEffectiveRows(ctx, numbered) {
    const baseRows = (ctx?.layout?.rows || []).map((row) => [...row]);
    const knownPorts = new Set(baseRows.flat());
    const orderedPorts = numbered.map((slot) => slot?.port).filter((port) => Number.isInteger(port)).sort((a, b) => a - b);
    const extraPorts = numbered.map((slot) => slot?.port).filter((port) => Number.isInteger(port) && !knownPorts.has(port)).sort((a, b) => a - b);
    const fitCols = this._maxFittableColumns();
    this._renderedFittableColumns = fitCols;
    if (!extraPorts.length && !baseRows.length && !orderedPorts.length) return [];
    if (!baseRows.length) {
      if (!Number.isFinite(fitCols) || extraPorts.length <= fitCols) return [extraPorts];
      const packed = [];
      for (let i = 0; i < extraPorts.length; i += fitCols) {
        packed.push(extraPorts.slice(i, i + fitCols));
      }
      return packed;
    }
    const rows = baseRows.map((row) => [...row]);
    if (extraPorts.length) rows[rows.length - 1].push(...extraPorts);
    const widestRow = rows.reduce((max, row) => Math.max(max, row.length), 0);
    if (!Number.isFinite(fitCols) || widestRow <= fitCols) return rows;
    const packedRows = [];
    for (let i = 0; i < orderedPorts.length; i += fitCols) {
      packedRows.push(orderedPorts.slice(i, i + fitCols));
    }
    return packedRows;
  }
  _shouldUseOddEvenRows(ctx, numbered) {
    if (!ctx || ctx.type !== "switch" && ctx.type !== "gateway") return false;
    if (this._config?.force_sequential_ports === true) return false;
    if (ctx?.layout?.rj45_odd_even === true) return true;
    if (ctx?.layout?.rj45_odd_even === false) return false;
    const frontStyle = String(ctx?.layout?.frontStyle || "");
    if (["dual-row", "six-grid", "eight-grid", "quad-row"].includes(frontStyle)) {
      return false;
    }
    const portCount = (numbered || []).filter((slot) => Number.isInteger(slot?.port)).length;
    return portCount > 8;
  }
  _applyOddEvenRows(rows) {
    const out = [];
    for (let i = 0; i < rows.length; i += 2) {
      const first = rows[i] || [];
      const second = rows[i + 1] || [];
      const pair = [...first, ...second];
      if (pair.length <= 1) {
        if (first.length) out.push(first);
        if (second.length) out.push(second);
        continue;
      }
      const odds = pair.filter((port) => Number.isInteger(port) && port % 2 === 1);
      const evens = pair.filter((port) => Number.isInteger(port) && port % 2 === 0);
      if (odds.length && evens.length) {
        out.push(odds, evens);
      } else {
        if (first.length) out.push(first);
        if (second.length) out.push(second);
      }
    }
    return out;
  }
  _rotate180Enabled(ctx) {
    const type = ctx?.type;
    const rawRotate = this._config?.rotate180;
    const rotate180 = rawRotate === true || rawRotate === "true" || rawRotate === 1 || rawRotate === "1";
    return (type === "switch" || type === "gateway") && rotate180;
  }
  _resetDeviceContext() {
    this._clearContextRetryTimer();
    this._contextRetryAt = 0;
    ++this._loadToken;
    this._clearUptimeRefreshTimer();
    this._ctx = null;
    this._selectedKey = null;
    this._fakeOutletStates.clear();
    this._clearUpsOutletActions();
    this._loadedDeviceId = null;
    this._contextLoadedAt = 0;
    this._relevantStates = null;
    this._lastStates = null;
    this._loading = false;
  }
  _clearContextRetryTimer() {
    clearTimeout(this._contextRetryTimer);
    this._contextRetryTimer = null;
  }
  _scheduleContextRetry() {
    if (!this.isConnected || this._contextRetryTimer !== null) return;
    this._contextRetryTimer = setTimeout(() => {
      this._contextRetryTimer = null;
      this._ensureLoaded();
    }, Math.max(0, this._contextRetryAt - Date.now()));
  }
  async _ensureLoaded() {
    if (!this._hass || !this._config?.device_id) return;
    const currentId = this._config.device_id;
    const refreshing = this._loadedDeviceId === currentId && !!this._ctx;
    if (refreshing && !this._contextRetryAt && Date.now() - this._contextLoadedAt < CONTEXT_REFRESH_INTERVAL) return;
    if (this._loading) return;
    if (this._contextRetryAt && !this.isConnected) return;
    if (Date.now() < this._contextRetryAt) {
      this._scheduleContextRetry();
      return;
    }
    this._clearContextRetryTimer();
    this._contextRetryAt = 0;
    this._loading = true;
    this._log("debug", refreshing ? "refreshing device context" : "loading device context");
    if (!refreshing) this._render();
    const token = ++this._loadToken;
    try {
      const { context: ctx, retryAt } = await loadDeviceContext(this._hass, currentId, this._config);
      if (token !== this._loadToken) return;
      this._contextRetryAt = retryAt;
      this._ctx = ctx;
      this._refreshTelemetrySelection();
      this._loadedDeviceId = currentId;
      this._contextLoadedAt = Date.now();
      const portSnapshot = this._buildPortDebugSnapshot(ctx);
      this._log("info", "context loaded", {
        type: ctx?.type || null,
        model: ctx?.model || null,
        identity_mac: ctx?.identity?.primary_mac || null,
        ...portSnapshot.summary || {},
        top_traffic: portSnapshot.top_traffic || []
      });
      if (this._shouldLog("debug") && portSnapshot.ports?.length) {
        this._log("debug", "port snapshot", portSnapshot.ports);
      }
      const slotData = this._buildSlotData(ctx);
      const displaySlots = this._applySpecialPortSelection(slotData.specials, slotData.numbered);
      const outlets = isOutletDeviceType(ctx?.type) ? ctx.outlet_entities || [] : [];
      const available = [
        ...outlets.map((outlet) => ({ key: `outlet:${outlet.index}` })),
        ...displaySlots.specials,
        ...displaySlots.numbered
      ];
      const selectedStillExists = available.some((slot) => slot.key === this._selectedKey);
      if (!selectedStillExists) {
        if (outlets.length) {
          this._selectedKey = isDynamicOutletDetailsEnabled(this._config) ? null : `outlet:${getDefaultUpsOutlet(outlets, this._config?.default_outlet).index}`;
        } else {
          const defaultPort = getDefaultPort(
            [...slotData.specials, ...slotData.numbered],
            getDefaultPortCandidates(
              ctx?.type,
              ctx?.layout,
              slotData.specials,
              slotData.numbered
            ),
            this._config?.default_uplink_port,
            (slot) => this._isPortConnected(slot)
          );
          this._selectedKey = this._config?.dynamic_port_details === true ? null : resolveDisplayPort(defaultPort, available)?.key || null;
        }
      }
    } catch (err) {
      this._log("error", "Failed to load device context", err);
      if (token !== this._loadToken) return;
      if (!refreshing) {
        this._ctx = null;
        this._loadedDeviceId = null;
        this._contextLoadedAt = 0;
      } else {
        this._contextLoadedAt = Date.now();
      }
    }
    this._loading = false;
    if (!this._contextRetryAt && !this._ctx && this._config.fake_device !== true) {
      this._contextRetryAt = Date.now() + CONTEXT_REFRESH_INTERVAL;
    }
    if (this._contextRetryAt) this._scheduleContextRetry();
    this._render();
  }
  _selectKey(key) {
    const dynamic = key?.startsWith("outlet:") ? isDynamicOutletDetailsEnabled(this._config) : this._config?.dynamic_port_details === true;
    this._selectedKey = dynamic && this._selectedKey === key ? null : key;
    this._render();
  }
  async _toggleEntity(entityId) {
    if (!entityId || !this._hass) return;
    const [domain] = entityId.split(".");
    this._log("debug", "toggle entity", entityId);
    await this._hass.callService(domain, "toggle", { entity_id: entityId });
  }
  async _pressButton(entityId, action) {
    if (!entityId || !this._hass) return;
    if (this._config?.confirm_restart_actions !== false) {
      const target = this._hass.states?.[entityId]?.attributes?.friendly_name || entityId;
      const message = this._t("confirm_restart_action").replace("{action}", () => this._t(action)).replace("{target}", () => target);
      if (!window.confirm(message)) return;
    }
    this._log("debug", "press button", entityId);
    await this._hass.callService("button", "press", { entity_id: entityId });
  }
  _title() {
    if (this._config?.show_name === false) return "";
    if (this._config?.name) return this._config.name;
    if (this._ctx?.name) return this._ctx.name;
    return "UniFi Device Card";
  }
  _subtitle() {
    if (!this._config?.device_id || !this._ctx) return `Version ${VERSION}`;
    const fw = this._ctx?.firmware;
    const model = this._ctx?.layout?.displayModel || this._ctx?.model || "";
    return fw ? `${model} \xB7 FW ${fw}` : model;
  }
  _openDevicePage() {
    const deviceId = this._config?.device_id;
    if (!deviceId || this._ctx?.fake_device === true) return;
    const path = `/config/devices/device/${encodeURIComponent(deviceId)}`;
    window.history.pushState(null, "", path);
    window.dispatchEvent(new Event("location-changed"));
  }
  _attachDeviceLinkHandler() {
    const link = this.shadowRoot?.querySelector("[data-action='open-device']");
    if (!link) return;
    link.addEventListener("click", () => this._openDevicePage());
    link.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      this._openDevicePage();
    });
  }
  _headerMetrics() {
    if (!this._telemetryEnabled() || !this._ctx || !this._hass) return [];
    const metrics = [
      { key: "cpu_utilization", entity: this._ctx.cpu_utilization_entity },
      { key: "cpu_temperature", entity: this._ctx.cpu_temperature_entity },
      { key: "memory_utilization", entity: this._ctx.memory_utilization_entity },
      { key: "temperature", entity: this._ctx.temperature_entity },
      ...this._ctx?.layout?.supportsIntegratedWifi ? [{ key: "clients", entity: this._ctx.clients_entity, wholeNumber: true }] : []
    ];
    const seenEntities = /* @__PURE__ */ new Set();
    return metrics.filter((item) => {
      if (!item.entity) return false;
      if (seenEntities.has(item.entity)) return false;
      seenEntities.add(item.entity);
      return (item.wholeNumber ? this._wholeNumberState(item.entity) : formatState(this._hass, item.entity)) !== "\u2014";
    }).map((item) => ({
      key: item.key,
      label: this._t(item.key),
      value: item.wholeNumber ? this._wholeNumberState(item.entity) : formatState(this._hass, item.entity)
    }));
  }
  _headerMetricsHTML(metrics) {
    return `<div class="meta-list"${metrics.length ? "" : " hidden"}>${metrics.map((item) => `
      <div class="meta-row" data-metric="${this._escapeAttr(item.key)}">
        <div class="meta-label">${this._escapeHtml(item.label)}:</div>
        <div class="meta-value">${this._escapeHtml(item.value)}</div>
      </div>`).join("")}</div>`;
  }
  _updateHeaderMetrics(metrics) {
    const list = this.shadowRoot.querySelector(".header-info > .meta-list");
    if (!list) return false;
    const remaining = new Map(Array.from(list.children, (row) => [row.dataset.metric, row]));
    for (const [index, item] of metrics.entries()) {
      let row = remaining.get(item.key);
      remaining.delete(item.key);
      if (!row) {
        row = document.createElement("div");
        row.className = "meta-row";
        row.dataset.metric = item.key;
        for (const className of ["meta-label", "meta-value"]) {
          const cell = document.createElement("div");
          cell.className = className;
          row.appendChild(cell);
        }
      }
      const label = row.querySelector(".meta-label");
      const value = row.querySelector(".meta-value");
      if (label.textContent !== `${item.label}:`) label.textContent = `${item.label}:`;
      if (value.textContent !== item.value) value.textContent = item.value;
      if (list.children[index] !== row) list.insertBefore(row, list.children[index] || null);
    }
    for (const row of remaining.values()) row.remove();
    if (list.hidden !== !metrics.length) list.hidden = !metrics.length;
    return true;
  }
  _upsMetrics() {
    if (!this._telemetryEnabled() || !this._ctx || !this._hass) return [];
    const battery = getUpsBatteryLevel(this._hass, this._ctx);
    const runtime = formatUpsRuntime(this._hass, getUpsRuntimeSeconds(this._hass, this._ctx));
    if (this._ctx.fake_device) {
      const load = this._upsLoad();
      return [
        { key: "ups_battery_level", value: battery == null ? "\u2014" : formatUpsNumber(this._hass, battery / 100, { style: "percent", maximumFractionDigits: 0 }) },
        { key: "ups_battery_runtime", value: runtime },
        ...load ? [
          { key: "ups_output_power", value: `${formatUpsNumber(this._hass, load.consumption)} W` },
          { key: "ups_power_budget", value: `${formatUpsNumber(this._hass, load.budget)} W` }
        ] : []
      ].filter((item) => item.value !== "\u2014").map((item) => ({ ...item, label: this._t(item.key) }));
    }
    return [
      "ups_battery_level",
      "ups_battery_runtime",
      "ups_output_power",
      "ups_output_current",
      "ups_output_voltage",
      "ups_input_voltage",
      "ups_bypass_voltage",
      "ups_output_power_factor",
      "ups_power_budget",
      "ups_power_consumption"
    ].map((key) => ({ key, entity: this._ctx[`${key}_entity`] })).filter((item) => item.entity && formatState(this._hass, item.entity) !== "\u2014").map((item) => ({ key: item.key, label: this._t(item.key), value: item.key === "ups_battery_runtime" ? runtime : item.key === "ups_battery_level" && battery != null ? formatUpsNumber(this._hass, battery / 100, { style: "percent", maximumFractionDigits: 0 }) : formatState(this._hass, item.entity) }));
  }
  _upsLoad() {
    if (!this._ctx?.fake_device) return getUpsLoad(this._hass, this._ctx);
    const consumption = (this._ctx.outlet_entities || []).reduce((total, outlet) => total + (this._upsOutletState(outlet) === "on" ? outlet.preview_power || 0 : 0), 0);
    const previewKey = this._ctx.type === "power_distribution" ? "preview_power" : "preview_ups";
    return getUpsLoad(this._hass, { ...this._ctx, [previewKey]: {
      ...this._ctx[previewKey],
      power_consumption: consumption
    } });
  }
  _renderUpsSummary(battery, runtime, load, loadLabel = this._t("ups_load")) {
    if (battery == null && runtime === "\u2014" && !load) return "";
    const percentText = (value) => formatUpsNumber(this._hass, value / 100, { style: "percent", maximumFractionDigits: 0 });
    return `<div class="ups-summary">
      ${battery != null ? `<div class="ups-summary-item">
        <div class="detail-label">${this._escapeHtml(this._t("ups_battery_level"))}</div>
        <div class="detail-value">${this._escapeHtml(percentText(battery))}</div>
        <div class="ups-meter" role="progressbar" aria-label="${this._escapeAttr(this._t("ups_battery_level"))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${battery}"><i style="width:${battery}%"></i></div>
      </div>` : ""}
      ${runtime !== "\u2014" ? `<div class="ups-summary-item">
        <div class="detail-label">${this._escapeHtml(this._t("ups_battery_runtime"))}</div>
        <div class="detail-value">${this._escapeHtml(runtime)}</div>
      </div>` : ""}
      ${load ? `<div class="ups-summary-item">
        <div class="detail-label">${this._escapeHtml(loadLabel)}</div>
        <div class="detail-value">${this._escapeHtml(`${formatUpsNumber(this._hass, load.consumption)} W \xB7 ${percentText(load.percent)}`)}</div>
        <div class="ups-meter load" title="${this._escapeAttr(`${this._t("ups_power_budget")}: ${formatUpsNumber(this._hass, load.budget)} W`)}"><i style="width:${Math.min(100, load.percent)}%"></i></div>
      </div>` : ""}
    </div>`;
  }
  _upsOutletState(outlet) {
    if (this._ctx?.fake_device === true) {
      return this._fakeOutletStates.get(outlet.index) || outlet.preview_state || "off";
    }
    const state = this._hass?.states?.[outlet?.entity_id]?.state;
    return state === "on" || state === "off" ? state : null;
  }
  _upsOutletPower(outlet) {
    if (this._ctx?.fake_device === true) {
      if (!Number.isFinite(outlet.preview_power)) return null;
      return `${this._upsOutletState(outlet) === "on" ? outlet.preview_power || 0 : 0} W`;
    }
    return outlet.power_entity ? formatState(this._hass, outlet.power_entity) : null;
  }
  async _toggleUpsOutlet(index) {
    const outlet = this._ctx?.outlet_entities?.find((item) => item.index === index);
    if (!outlet || this._pendingOutletActions.has(index)) return;
    const state = this._upsOutletState(outlet);
    if (!state) return;
    if (state === "on" && this._config?.confirm_outlet_off === true && !window.confirm(this._t("ups_confirm_outlet_off").replace("{outlet}", outlet.label))) return;
    this._outletErrors.delete(index);
    if (this._ctx?.fake_device === true) {
      this._fakeOutletStates.set(index, state === "on" ? "off" : "on");
      this._render();
    } else if (outlet.entity_id) {
      const action = { entityId: outlet.entity_id, target: state === "on" ? "off" : "on", serviceComplete: false, timer: null };
      this._pendingOutletActions.set(index, action);
      this._render();
      try {
        await this._hass.callService("switch", action.target === "on" ? "turn_on" : "turn_off", { entity_id: action.entityId });
        if (this._pendingOutletActions.get(index) !== action) return;
        action.serviceComplete = true;
        this._finishConfirmedUpsOutletActions();
        if (this._pendingOutletActions.get(index) === action) {
          action.timer = setTimeout(() => {
            if (this._pendingOutletActions.get(index) !== action) return;
            this._pendingOutletActions.delete(index);
            this._outletErrors.set(index, "ups_outlet_no_confirmation");
            this._render();
          }, OUTLET_STATE_CONFIRMATION_TIMEOUT);
        }
      } catch (err) {
        if (this._pendingOutletActions.get(index) !== action) return;
        this._pendingOutletActions.delete(index);
        this._outletErrors.set(index, "ups_outlet_action_failed");
        this._log("error", "UPS outlet action failed", err);
      }
      this._render();
    }
  }
  _finishConfirmedUpsOutletActions() {
    let changed = false;
    for (const [index, action] of this._pendingOutletActions) {
      if (!action.serviceComplete || this._hass?.states?.[action.entityId]?.state !== action.target) continue;
      clearTimeout(action.timer);
      this._pendingOutletActions.delete(index);
      changed = true;
    }
    return changed;
  }
  _clearUpsOutletActions() {
    for (const action of this._pendingOutletActions.values()) clearTimeout(action.timer);
    this._pendingOutletActions.clear();
    this._outletErrors.clear();
  }
  _renderUpsOutletPort(outlet, light = false, selectedKey = null) {
    const rawState = this._upsOutletState(outlet);
    const enabled = rawState === "on";
    const state = rawState ? this._t(enabled ? "state_on" : "state_off") : "\u2014";
    const key = `outlet:${outlet.index}`;
    return `<button class="ups-outlet-port${light ? " light" : ""}${enabled ? " enabled" : ""}${selectedKey === key ? " selected" : ""}" data-outlet-key="${this._escapeAttr(key)}" aria-pressed="${selectedKey === key}" title="${this._escapeAttr([outlet.label, state, this._upsOutletPower(outlet)].filter(Boolean).join(" \xB7 "))}">
      <span class="ups-outlet-socket"><span class="ups-outlet-recess"><i></i><i></i><i></i></span></span>
      <span class="ups-outlet-led"></span>
      <span class="ups-outlet-label">${this._escapeHtml(outlet.label)}</span>
      ${this._config?.outlet_power_badges === true && this._upsOutletPower(outlet) != null ? `<span class="ups-outlet-power">${this._escapeHtml(this._upsOutletPower(outlet))}</span>` : ""}
    </button>`;
  }
  _renderUpsOutletDetail(outlet) {
    const rawState = this._upsOutletState(outlet);
    const enabled = rawState === "on";
    const state = rawState ? this._t(enabled ? "state_on" : "state_off") : "\u2014";
    const power = this._upsOutletPower(outlet);
    const pending = this._pendingOutletActions.has(outlet.index);
    const error = this._outletErrors.get(outlet.index);
    return `<div class="detail-title">${this._escapeHtml(outlet?.label || this._t("ups_outlets"))}</div>
      <div class="detail-grid">
        <div class="detail-item">
          <div class="detail-label">${this._escapeHtml(this._t("ups_outlet_status"))}</div>
          <div class="detail-value ${rawState ? enabled ? "online" : "offline" : ""}">${this._escapeHtml(state)}</div>
        </div>
        ${power != null ? `<div class="detail-item">
          <div class="detail-label">${this._escapeHtml(this._t("ups_outlet_power"))}</div>
          <div class="detail-value">${this._escapeHtml(power)}</div>
        </div>` : ""}
      </div>
      ${outlet?.entity_id || this._ctx?.fake_device === true ? `<div class="actions">
        <button class="action-btn ${enabled ? "secondary" : "primary"}" data-action="toggle-outlet" data-outlet-index="${outlet.index}" ${rawState && !pending ? "" : "disabled"} aria-busy="${pending}">
          ${this._escapeHtml(this._t(pending ? "ups_outlet_switching" : enabled ? "ups_outlet_turn_off" : "ups_outlet_turn_on"))}
        </button>
      </div>` : ""}
      ${error ? `<div class="ups-action-error" role="alert">${this._escapeHtml(this._t(error))}</div>` : ""}
      ${this._ctx?.fake_device === true ? `<div class="muted">${this._escapeHtml(this._t("ups_outlet_preview"))}</div>` : ""}`;
  }
  _renderOutletCount(outlets) {
    if (!outlets.length) return "";
    const on = outlets.filter((outlet) => this._upsOutletState(outlet) === "on").length;
    const unknown = outlets.filter((outlet) => !this._upsOutletState(outlet)).length;
    const text = this._t("ups_outlet_count").replace("{on}", String(on)).replace("{total}", String(outlets.length));
    const title = unknown ? this._t("ups_outlet_unknown_count").replace("{count}", String(unknown)) : text;
    return `<span class="chip compact" title="${this._escapeAttr(title)}">${this._escapeHtml(text)}${unknown ? " \xB7 \u2014" : ""}</span>`;
  }
  _renderPowerOutlet(outlet, selectedKey) {
    const rawState = this._upsOutletState(outlet);
    const state = rawState ? this._t(rawState === "on" ? "state_on" : "state_off") : "\u2014";
    const key = `outlet:${outlet.index}`;
    const selected = selectedKey === key;
    const power = this._config?.outlet_power_badges === true ? this._upsOutletPower(outlet) : null;
    return `<button class="ups-outlet-port power-outlet-port${selected ? " selected" : ""}" data-outlet-key="${key}" aria-pressed="${selected}" title="${this._escapeAttr([outlet.label, state, this._upsOutletPower(outlet)].filter(Boolean).join(" \xB7 "))}">
      <span class="power-outlet-symbol${rawState === "on" ? " enabled" : ""}" aria-hidden="true">\u23FB</span>
      <span class="power-outlet-label">${this._escapeHtml(outlet.label)}</span>
      <span class="power-outlet-status">${this._escapeHtml(state)}</span>
      ${power != null ? `<span class="ups-outlet-power">${this._escapeHtml(power)}</span>` : ""}
    </button>`;
  }
  _renderPowerCard(ctx) {
    const outlets = ctx.outlet_entities || [];
    const selectedOutlet = outlets.find((outlet) => `outlet:${outlet.index}` === this._selectedKey) || (isDynamicOutletDetailsEnabled(this._config) ? null : getDefaultUpsOutlet(outlets, this._config?.default_outlet));
    const load = this._telemetryEnabled() ? this._upsLoad() : null;
    const summary = this._renderUpsSummary(null, "\u2014", load, this._t("power_load"));
    const metrics = this._telemetryEnabled() ? ["ups_power_budget", "ups_power_consumption"].filter((key) => !load || key === "ups_power_budget").map((key) => ({ label: this._t(key), value: ctx.fake_device && load ? `${formatUpsNumber(this._hass, load.budget)} W` : formatState(this._hass, ctx[`${key}_entity`]) })).filter((item) => item.value !== "\u2014") : [];
    const headerTitle = this._title();
    if (!this._setCardContent(`${this._styles()}
      <ha-card style="--udc-card-bg: ${this._cardBgStyle()}; --udc-chrome-bg: ${this._cardChromeBgStyle()}${this._customColorVars()}">
        ${this._renderHeader(`
            ${headerTitle ? `<div class="title">${this._escapeHtml(headerTitle)}</div>` : ""}
            ${this._config?.show_header !== false ? `<div class="subtitle device-link" data-action="open-device" role="link" tabindex="0">${this._escapeHtml(this._subtitle())}</div>` : ""}`, `
            ${this._renderOutletCount(outlets)}
            ${ctx.reboot_entity ? `<button class="chip compact" data-action="reboot-device">\u21BB ${this._escapeHtml(this._t("reboot"))}</button>` : ""}`, "header-actions ups-header-actions")}
        ${summary ? `<div class="section ups-summary-section">${summary}</div>` : ""}
        <div class="power-outlet-panel${this._config?.show_back_panel === false ? " no-panel-bg" : ""}">
          <div class="panel-label">${this._escapeHtml(this._t("ups_outlets"))}</div>
          ${outlets.length ? `<div class="power-outlets">${outlets.map((outlet) => this._renderPowerOutlet(outlet, selectedOutlet ? `outlet:${selectedOutlet.index}` : null)).join("")}</div>` : `<div class="muted">${this._escapeHtml(this._t("no_ports"))}</div>`}
          ${ctx.fake_device ? `<div class="muted">${this._escapeHtml(this._t("power_preview"))}</div>` : ""}
        </div>
        ${selectedOutlet ? `<div class="section">${this._renderUpsOutletDetail(selectedOutlet)}</div>` : ""}
        ${metrics.length ? `<div class="section">
          <div class="detail-title">${this._escapeHtml(this._t("power_telemetry"))}</div>
          <div class="detail-grid">${metrics.map((item) => `<div class="detail-item"><div class="detail-label">${this._escapeHtml(item.label)}</div><div class="detail-value">${this._escapeHtml(item.value)}</div></div>`).join("")}</div>
        </div>` : ""}
      </ha-card>`)) return;
    this._attachDeviceLinkHandler();
    this._attachPortActionHandlers();
    this._attachOutletHandlers();
  }
  _renderUpsCard(ctx) {
    const metrics = this._upsMetrics().filter((item) => !["ups_battery_level", "ups_battery_runtime"].includes(item.key));
    const telemetryEnabled = this._telemetryEnabled();
    const battery = telemetryEnabled ? getUpsBatteryLevel(this._hass, ctx) : null;
    const runtime = telemetryEnabled ? formatUpsRuntime(this._hass, getUpsRuntimeSeconds(this._hass, ctx)) : "\u2014";
    const load = telemetryEnabled ? this._upsLoad() : null;
    const summary = this._renderUpsSummary(battery, runtime, load);
    const batteryText = battery == null ? "\u2014" : formatUpsNumber(this._hass, battery / 100, { style: "percent", maximumFractionDigits: 0 });
    const headerTitle = this._title();
    const hasDisplay = hasUpsFrontDisplay(ctx?.device || ctx?.identity);
    const tower = isUpsTower(ctx?.device || ctx?.identity);
    const upsLayout = normalizeUpsLayout(this._config?.ups_layout);
    const showFront = upsLayout !== "back";
    const showBack = upsLayout !== "front";
    const showBackPanel = this._config?.show_back_panel !== false;
    const outlets = ctx?.outlet_entities || [];
    const { specials, numbered } = this._buildSlotData(ctx);
    const networkPorts = [...specials, ...numbered];
    const selectedOutlet = outlets.find((outlet) => `outlet:${outlet.index}` === this._selectedKey) || (isDynamicOutletDetailsEnabled(this._config) || this._selectedKey ? null : getDefaultUpsOutlet(outlets, this._config?.default_outlet)) || null;
    const selectedPort = networkPorts.find((port) => port.key === this._selectedKey) || (this._config?.dynamic_port_details === true || selectedOutlet || this._selectedKey ? null : networkPorts[0]) || null;
    const portClientIndex = this._buildPortClientIndex();
    const ventSlots = "<span></span>".repeat(5);
    if (!this._setCardContent(`${this._styles()}
      <ha-card style="--udc-card-bg: ${this._cardBgStyle()}; --udc-chrome-bg: ${this._cardChromeBgStyle()}${this._customColorVars()}">
        ${this._renderHeader(`
            ${headerTitle ? `<div class="title">${this._escapeHtml(headerTitle)}</div>` : ""}
            ${this._config?.show_header !== false ? `<div class="subtitle device-link" data-action="open-device" role="link" tabindex="0">${this._escapeHtml(this._subtitle())}</div>` : ""}`, `
            ${this._renderOutletCount(outlets)}
            ${ctx?.reboot_entity ? `<button class="chip compact" data-action="reboot-device">\u21BB ${this._escapeHtml(this._t("reboot"))}</button>` : ""}`, "header-actions ups-header-actions")}
        ${summary ? `<div class="section ups-summary-section">${summary}${ctx?.fake_device ? `<div class="muted">${this._escapeHtml(this._t("ups_preview"))}</div>` : ""}</div>` : ""}
        ${showFront ? `<div class="ups-visual${tower ? " tower" : ""}" role="img" aria-label="${this._escapeAttr([ctx?.model || "UniFi UPS", ...battery != null ? [`${this._t("ups_battery_level")}: ${batteryText}`] : [], ...runtime !== "\u2014" ? [runtime] : []].join(" \xB7 "))}">
          ${tower ? `<div class="ups-tower">
            <div class="ups-tower-vents left"></div>
            <div class="ups-tower-vents right"></div>
            <div class="ups-tower-power"><span></span></div>
            <div class="ups-tower-battery">${Array.from({ length: 5 }, (_, index) => `<i class="${battery != null && battery > index * 20 ? "active" : ""}"></i>`).join("")}</div>
            <div class="ups-tower-seam"></div>
            <div class="ups-tower-logo">U</div>
            <div class="ups-tower-mark"><i></i> UPS</div>
          </div>` : `
          <div class="ups-chassis${hasDisplay ? " pro" : ""}">
            <div class="ups-vents top">${ventSlots}</div>
            <div class="ups-power"><span></span></div>
            <div class="ups-wordmark"><i></i><strong>UPS</strong>${hasDisplay ? " Pro" : ""}</div>
            ${hasDisplay ? `<div class="ups-display">
              <div class="ups-display-reading"><strong>${this._escapeHtml(batteryText)}</strong><small>${this._escapeHtml(runtime)}</small></div>
            </div>` : `<div class="ups-logo">U</div>`}
            <div class="ups-vents bottom">${ventSlots}</div>
          </div>
          `}
        </div>` : ""}
        ${showBack && (outlets.length || networkPorts.length) ? `<div class="ups-connection-panel${tower ? " tower" : " rack"}${showBackPanel ? "" : " no-panel-bg"}">
          <div class="panel-label">${this._escapeHtml(this._t("back_panel"))}</div>
          ${outlets.length ? `<div class="ups-physical-outlets">${outlets.map((outlet) => this._renderUpsOutletPort(outlet, tower, selectedOutlet ? `outlet:${selectedOutlet.index}` : null)).join("")}</div>` : ""}
          ${networkPorts.length ? `<div class="ups-network-ports">${networkPorts.map((port) => this._renderPortButton(port, selectedPort?.key, portClientIndex)).join("")}</div>` : ""}
        </div>` : ""}
        ${showBack && selectedOutlet ? `<div class="section">${this._renderUpsOutletDetail(selectedOutlet)}</div>` : ""}
        ${showBack && selectedPort ? `<div class="section">${this._renderPortDetail(selectedPort)}</div>` : ""}
        ${telemetryEnabled && (metrics.length || !summary) ? `<div class="section">
          <div class="detail-title">${this._escapeHtml(this._t("ups_telemetry"))}</div>
          ${metrics.length ? `<div class="detail-grid">${metrics.map((item) => `
            <div class="detail-item">
              <div class="detail-label">${this._escapeHtml(item.label)}</div>
              <div class="detail-value">${this._escapeHtml(item.value)}</div>
            </div>`).join("")}</div>` : battery == null && runtime === "\u2014" && !load ? `<div class="muted">${this._escapeHtml(this._t("telemetry_unavailable_title"))}</div>` : ""}
          ${ctx?.fake_device ? `<div class="muted">${this._escapeHtml(this._t("ups_preview"))}</div>` : ""}
        </div>` : ""}
      </ha-card>`)) return;
    this._attachDeviceLinkHandler();
    this._attachPortActionHandlers();
    this._attachOutletHandlers();
  }
  _attachOutletHandlers() {
    this.shadowRoot.querySelectorAll("[data-outlet-key]").forEach((button) => button.addEventListener("click", () => this._selectKey(button.dataset.outletKey)));
    this.shadowRoot.querySelectorAll("[data-action='toggle-outlet'][data-outlet-index]").forEach((button) => button.addEventListener("click", () => this._toggleUpsOutlet(Number(button.dataset.outletIndex))));
  }
  /**
   * Wrapper around the module-level isPortConnected() that adds sticky-state
   * tracking for SFP-like ports.  When a port has been observed with live
   * traffic, short polling-interval gaps where rx/tx momentarily reads 0 will
   * no longer flip the LED off.  The sticky state is cleared only when the
   * link speed itself drops to 0 (cable genuinely removed).
   */
  _isPortConnected(port) {
    const trustLowSpeedLink = this._config?.trust_link_speed_ports?.includes(port?.port) === true;
    if (isSfpLikePort(port)) {
      const key = port?.key || port?.physical_key;
      if (key) {
        if (hasTraffic(this._hass, port)) this._sfpConnectedSeen.add(key);
        const result = isPortConnected(this._hass, port, { trustLowSpeedLink });
        if (!result && this._sfpConnectedSeen.has(key)) {
          const speedMbit = parseLinkSpeedMbit(this._hass, port?.speed_entity);
          if (speedMbit != null && speedMbit > 0) return true;
          this._sfpConnectedSeen.delete(key);
        }
        return result;
      }
    }
    return isPortConnected(this._hass, port, { trustLowSpeedLink });
  }
  _connectedCount(allSlots) {
    return allSlots.filter((s) => this._isPortConnected(s)).length;
  }
  _isDeviceOnline() {
    const onlineEntity = this._ctx?.online_entity;
    if (!onlineEntity) return false;
    const raw = String(formatState(this._hass, onlineEntity) || "").toLowerCase().trim();
    if (!raw || raw === "\u2014") return false;
    const onlineTokens = ["online", "connected", "verbunden", "available", "bereit", "up", "on", "true", "1"];
    const offlineTokens = ["offline", "disconnected", "getrennt", "not connected", "unavailable", "down", "off", "false", "0"];
    if (offlineTokens.some((token) => raw === token || raw.includes(token))) return false;
    return onlineTokens.some((token) => raw === token || raw.includes(token));
  }
  _speedValueMbit(port) {
    return parseLinkSpeedMbit(this._hass, port?.speed_entity);
  }
  _linkLedClass(port) {
    const connected = this._isPortConnected(port);
    const speed = this._speedValueMbit(port);
    return getLinkLedClass(speed, connected);
  }
  _portLedBlinkSpeed(mediaType) {
    const mediaSpeed = mediaType === "sfp" ? this._config?.port_led_blink_speed_sfp : this._config?.port_led_blink_speed_rj45;
    const speed = Number(mediaSpeed ?? this._config?.port_led_blink_speed);
    if (!Number.isFinite(speed)) return 1;
    return Math.min(1, Math.max(0.1, speed));
  }
  _portLedBlinkEnabled(mediaType) {
    if (this._config?.port_led_blink !== true) return false;
    return mediaType === "sfp" ? this._config?.port_led_blink_sfp !== false : this._config?.port_led_blink_rj45 !== false;
  }
  _poeLedClass(port) {
    const poe = getPoeStatus(this._hass, port);
    return poe.active ? "orange" : "off";
  }
  _portMediaType(slot) {
    const explicitMedia = getExplicitPortMedia(slot);
    if (explicitMedia) return explicitMedia;
    const label = String(slot?.label || "").toLowerCase();
    const key = String(slot?.key || "").toLowerCase();
    const physicalKey = String(slot?.physical_key || "").toLowerCase();
    const rawEntities = Array.isArray(slot?.raw_entities) ? slot.raw_entities.map((entityId) => String(entityId || "").toLowerCase()) : [];
    const layoutSlot = Number.isInteger(slot?.port) ? (this._ctx?.layout?.specialSlots || []).find((s) => s.port === slot.port) : null;
    const layoutMedia = getExplicitPortMedia(layoutSlot);
    if (layoutMedia) return layoutMedia;
    const layoutKey = String(layoutSlot?.key || "").toLowerCase();
    const layoutLabel = String(layoutSlot?.label || "").toLowerCase();
    const allHints = [label, key, physicalKey, layoutKey, layoutLabel, ...rawEntities].join(" ");
    if (allHints.includes("qsfp")) return "qsfp28";
    if (allHints.includes("sfp28") || allHints.includes("25g")) return "sfp28";
    if (allHints.includes("sfp+") || allHints.includes("sfpplus") || allHints.includes("sfp_plus")) {
      return "sfp_plus";
    }
    if (allHints.includes("sfp")) return "sfp";
    return "rj45";
  }
  _isSfpLike(slot) {
    return this._portMediaType(slot) !== "rj45";
  }
  _isWanLike(slot) {
    const key = String(slot?.key || "").toLowerCase();
    return key === "wan" || key === "wan2" || key === "wan3";
  }
  _renderContacts() {
    return `
      <div class="rj45-contacts">
        <span></span><span></span><span></span><span></span>
        <span></span><span></span><span></span><span></span>
      </div>
    `;
  }
  _renderPortButton(slot, selectedKey, portClientIndex = null, oddEvenTopRow = false) {
    const isSpecial = slot.kind === "special";
    const mediaType = this._portMediaType(slot);
    const isSfp = mediaType !== "rj45";
    const isWan = this._isWanLike(slot);
    const linkUp = this._isPortConnected(slot);
    const poeStatus = getPoeStatus(this._hass, slot);
    const poeOn = poeStatus.active;
    const clientInfo = this._getPortClientInfo(slot);
    const indexedPortInfo = Number.isInteger(slot?.port) ? portClientIndex?.get(slot.port) : null;
    const indexedNames = indexedPortInfo?.names ? Array.from(indexedPortInfo.names) : [];
    const indexedCount = indexedPortInfo?.count || indexedNames.length;
    const mergedNames = Array.from(/* @__PURE__ */ new Set([...clientInfo?.names || [], ...indexedNames])).slice(0, 8);
    const mergedCount = Math.max(clientInfo?.count || 0, indexedCount);
    const tooltip = [
      slot.port_label || (isSpecial ? slot.label : `${this._t("port_label")} ${slot.label}`),
      slot.lag_group ? `LAG: ${slot.lag_group.name}` : null,
      this._translateState(linkUp ? "connected" : "no_link"),
      linkUp ? getPortSpeedText(this._hass, slot) : null,
      poeOn ? `${this._t("poe")}${poeStatus.power ? ` ${poeStatus.power}` : " ON"}` : null,
      mergedCount > 0 ? `${this._t("clients")}: ${mergedCount}` : null,
      mergedNames.length ? mergedNames.join(", ") : null
    ].filter((v) => v && v !== "\u2014").join(" \xB7 ");
    const classes = [
      "port",
      isSpecial ? "special" : "",
      isSfp ? "is-sfp" : "is-rj45",
      `media-${this._safeClassToken(mediaType, "rj45")}`,
      this._rotate180Enabled(this._ctx) ? "rotated180" : "",
      isWan ? "is-wan" : "",
      oddEvenTopRow && !isSpecial && !isSfp ? "odd-even-top" : "",
      linkUp ? "up" : "down",
      selectedKey === slot.key ? "selected" : "",
      this._portLedBlinkEnabled(isSfp ? "sfp" : "rj45") ? "blink-link-led" : ""
    ].filter(Boolean).join(" ");
    const poeLed = this._poeLedClass(slot);
    const linkLed = this._linkLedClass(slot);
    const housing = isSfp ? `
        <div class="port-sfp-wrap">
          <div class="sfp-top-led ${linkLed}"></div>
          <div class="port-sfp">
            <div class="sfp-frame"></div>
            <div class="sfp-rail top"></div>
            <div class="sfp-rail bottom"></div>
            <div class="sfp-slot"></div>
            <div class="sfp-inner"></div>
            <div class="sfp-latch"></div>
          </div>
        </div>
      ` : `
        <div class="port-rj45">
          <div class="rj45-shell-top"></div>
          ${this._renderContacts()}
          <div class="rj45-cavity"></div>
          <div class="rj45-led left ${poeLed}"></div>
          <div class="rj45-led right ${linkLed}"></div>
          <div class="rj45-notch"></div>
          <div class="rj45-floor"></div>
        </div>
      `;
    return `<button class="${this._escapeAttr(classes)}" data-key="${this._escapeAttr(slot.key)}" title="${this._escapeAttr(tooltip)}">
      <div class="port-housing">
        ${housing}
        ${slot.lag_group ? `<span class="lag-badge" aria-label="${this._escapeAttr(`LAG: ${slot.lag_group.name}`)}">LAG${slot.lag_group.index}</span>` : ""}
      </div>
      <div class="port-num">${this._escapeHtml(slot.label)}</div>
    </button>`;
  }
  _styles() {
    const fontScale = normalizeFontScale(this._config?.font_scale) / 100;
    const themeFont = this._config?.use_theme_font === true;
    return `<style>
      :host {
        /* Fill the grid cell a sections view assigns. The section stretches
           its items to the row height, but the stretch ends at an inline
           host. In a masonry view the wrapper has no fixed height, so 100%
           resolves to auto and nothing changes. */
        display: block;
        height: 100%;
        --udc-bg: #141820;
        --udc-surface: #1e2433;
        --udc-surf2: #252d3d;
        --udc-border: rgba(255,255,255,0.07);
        --udc-accent: #0090d9;
        --udc-green: #31d35f;
        --udc-orange: #f0b312;
        --udc-text: #e2e8f0;
        --udc-muted: #6f7d90;
        --udc-dim: #9aa7b9;
        --udc-r: 14px;
        --udc-rsm: 8px;
        --udc-port-size: 36px;
        --udc-ap-scale: 1;
        --udc-font-scale: ${fontScale};
      }

      ha-card {
        background: var(--udc-card-bg, var(--ha-card-background, var(--card-background-color)));
        border-radius: var(--ha-card-border-radius, 12px);
        overflow: hidden;
        position: relative;
        isolation: isolate;
        height: 100%;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
      }

      .header {
        padding: 16px 18px 13px;
        background: var(--udc-chrome-bg, linear-gradient(160deg, var(--udc-surface) 0%, var(--udc-bg) 100%));
        border-bottom: 1px solid var(--udc-border);
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 10px;
      }

      .header-info {
        display: grid;
        gap: 2px;
        min-width: 0;
        flex: 1 1 auto;
      }

      .header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-shrink: 0;
      }

      .title {
        font-size: calc(1.05rem * var(--udc-font-scale));
        font-weight: 700;
        letter-spacing: -.02em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        color: var(--udc-title-color, var(--primary-text-color, var(--udc-text)));
      }

      .subtitle {
        font-size: calc(0.73rem * var(--udc-font-scale));
        color: var(--udc-meta-color, var(--udc-muted));
      }

      .subtitle.device-link {
        cursor: pointer;
        width: fit-content;
      }

      .subtitle.device-link:hover,
      .subtitle.device-link:focus-visible {
        color: var(--primary-color, var(--udc-meta-color, var(--udc-muted)));
        text-decoration: underline;
      }

      .subtitle.device-link:focus-visible {
        outline: 2px solid var(--primary-color, currentColor);
        outline-offset: 2px;
        border-radius: 2px;
      }

      .meta-list {
        display: grid;
        gap: 2px;
        margin-top: 4px;
      }

      .meta-list[hidden] { display: none; }

      .meta-row {
        display: flex;
        gap: 6px;
        align-items: baseline;
        font-size: calc(0.73rem * var(--udc-font-scale));
        min-width: 0;
        color: var(--udc-telemetry-color, var(--primary-text-color, var(--udc-text)));
      }

      .meta-label {
        color: inherit;
        white-space: nowrap;
        font-weight: 500;
      }

      .meta-value {
        color: inherit;
        font-weight: 600;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .chip {
        display: flex;
        align-items: center;
        gap: 4px;
        background: var(--udc-button-secondary-bg, var(--udc-surf2));
        border: 1px solid var(--udc-button-border-color, var(--udc-border));
        border-radius: 20px;
        padding: 2px 8px;
        font-size: calc(0.68rem * var(--udc-font-scale));
        font-weight: 600;
        white-space: nowrap;
        color: var(--udc-button-secondary-text-color, var(--udc-dim));
        flex-shrink: 0;
      }

      button.chip {
        cursor: pointer;
        font: inherit;
      }

      button.chip:hover {
        filter: brightness(1.08);
      }

      .chip.compact {
        padding: 1px 7px;
        font-size: calc(0.64rem * var(--udc-font-scale));
      }

      .chip .dot {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: var(--udc-green);
        box-shadow: 0 0 5px var(--udc-green);
        animation: blink 2.5s ease-in-out infinite;
      }

      .chip .led-indicator {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--led-indicator, #868b93);
        box-shadow: 0 0 6px color-mix(in srgb, var(--led-indicator, #868b93) 70%, transparent);
      }

      @keyframes blink {
        0%, 100% { opacity: 1; }
        50% { opacity: .4; }
      }

      .ups-header-actions { flex-wrap: wrap; justify-content: flex-end; max-width: 55%; }
      .ups-header-actions .chip { white-space: normal; }

      .ups-summary {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
        gap: 12px;
        margin-bottom: 14px;
      }

      .ups-summary-item { min-width: 0; }
      .ups-meter { height: 6px; border-radius: 4px; background: var(--divider-color, #405269); overflow: hidden; margin-top: 7px; }
      .ups-meter i { display: block; height: 100%; border-radius: inherit; background: var(--primary-color, #0090d9); }
      .ups-action-error { margin-top: 8px; color: var(--error-color, #e86b6b); font-size: calc(.8rem * var(--udc-font-scale)); }
      .action-btn[aria-busy]:disabled { opacity: .55; cursor: default; }
      .ups-outlet-power { font-size: 8px; white-space: nowrap; }

      .power-outlet-panel {
        padding: 16px 14px;
        background: color-mix(in srgb, var(--udc-chrome-bg, var(--card-background-color)) 90%, var(--secondary-text-color) 10%);
      }
      .power-outlet-panel.no-panel-bg { background: var(--udc-chrome-bg, transparent); }
      .power-outlets { display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 10px; }
      .power-outlet-panel .muted { margin-top: 12px; }
      .power-outlet-panel .power-outlet-port {
        padding: 12px 8px;
        border-color: var(--divider-color, #405269);
        background: var(--udc-card-bg, var(--card-background-color));
        color: var(--primary-text-color);
      }
      .power-outlet-panel .power-outlet-port.selected,
      .power-outlet-panel .power-outlet-port:focus-visible,
      .power-outlet-panel .power-outlet-port:hover {
        border-color: var(--primary-color, #0090d9);
        background: color-mix(in srgb, var(--udc-card-bg, var(--card-background-color)) 90%, var(--primary-color, #0090d9) 10%);
      }
      .power-outlet-symbol { font-size: 24px; line-height: 1; color: var(--secondary-text-color); }
      .power-outlet-symbol.enabled { color: var(--primary-color, #0090d9); }
      .power-outlet-label { width: 100%; font-size: 11px; line-height: 1.3; overflow-wrap: anywhere; }
      .power-outlet-status, .power-outlet-port .ups-outlet-power { font-size: 10px; }

      .ups-visual {
        padding: 18px 20px;
        background: color-mix(in srgb, var(--udc-card-bg, var(--card-background-color)) 94%, #7f8790);
      }

      .ups-visual.tower {
        display: flex;
        justify-content: center;
        padding: 20px;
      }

      .ups-tower {
        position: relative;
        width: 132px;
        height: 286px;
        overflow: hidden;
        border: 1px solid #d7d9dc;
        border-radius: 31px 31px 20px 20px;
        background: linear-gradient(100deg, #e3e5e7 0%, #fbfbfc 16%, #f5f6f7 82%, #d9dcde 100%);
        box-shadow: inset 0 1px 3px #fff, inset 0 -5px 8px rgba(100,106,112,.12), 0 9px 13px -9px rgba(0,0,0,.65);
      }

      .ups-tower-vents {
        position: absolute;
        top: 22px;
        bottom: 24px;
        width: 5px;
        border-radius: 4px;
        background: repeating-linear-gradient(to bottom, #777d82 0 2px, #d9dcde 2px 4px);
        box-shadow: inset 0 0 2px rgba(0,0,0,.7);
      }

      .ups-tower-vents.left { left: 4px; }
      .ups-tower-vents.right { right: 4px; }

      .ups-tower-power {
        position: absolute;
        top: 42px;
        left: 50%;
        width: 31px;
        height: 31px;
        transform: translateX(-50%);
        border: 3px solid #70a9ff;
        border-radius: 50%;
        box-shadow: 0 0 5px rgba(72,143,255,.55), inset 0 0 5px rgba(104,164,255,.25);
      }

      .ups-tower-power span {
        position: absolute;
        top: 7px;
        left: 13px;
        width: 3px;
        height: 11px;
        border-radius: 2px;
        background: #aab0b6;
      }

      .ups-tower-battery {
        position: absolute;
        top: 91px;
        left: 50%;
        display: flex;
        gap: 5px;
        transform: translateX(-50%);
      }

      .ups-tower-battery i {
        width: 3px;
        height: 3px;
        border-radius: 50%;
        background: #aeb6c0;
      }

      .ups-tower-battery i.active {
        background: #69a2ff;
        box-shadow: 0 0 3px rgba(58,132,255,.7);
      }

      .ups-tower-seam {
        position: absolute;
        top: 114px;
        right: 7px;
        left: 7px;
        height: 2px;
        background: linear-gradient(#c5c8cb, #fff);
        box-shadow: 0 1px 2px rgba(90,95,100,.2);
      }

      .ups-tower-logo {
        position: absolute;
        top: 190px;
        left: 50%;
        transform: translateX(-50%);
        color: #e1e3e5;
        font-size: 28px;
        font-weight: 800;
        text-shadow: 0 1px 1px #fff;
      }

      .ups-tower-mark {
        position: absolute;
        bottom: 16px;
        left: 50%;
        transform: translateX(-50%);
        color: #aaaeb2;
        font-size: 6px;
        white-space: nowrap;
      }

      .ups-tower-mark i {
        display: inline-block;
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: #b9bdc0;
        vertical-align: -1px;
      }

      .ups-connection-panel {
        padding: 14px;
        background: linear-gradient(145deg, #d5d7d8, #b8bbbd);
        border-top: 1px solid rgba(255,255,255,.7);
        border-bottom: 1px solid rgba(55,60,64,.25);
      }

      .ups-connection-panel.tower {
        background: linear-gradient(145deg, #fafbfc, #e6e8ea);
        border-top-color: #fff;
        border-bottom-color: #c9cdd0;
      }

      .ups-connection-panel.no-panel-bg {
        background: var(--udc-chrome-bg, transparent);
        border-top-color: transparent;
        border-bottom-color: transparent;
      }

      .ups-connection-panel.no-panel-bg .panel-label {
        color: var(--secondary-text-color);
      }

      .ups-connection-panel.no-panel-bg .ups-outlet-port {
        color: var(--primary-text-color);
      }

      .ups-connection-panel .panel-label {
        color: #555c62;
        margin-bottom: 10px;
      }

      .ups-physical-outlets {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(58px, 1fr));
        gap: 9px;
      }

      .ups-outlet-port {
        position: relative;
        display: grid;
        justify-items: center;
        gap: 4px;
        min-width: 58px;
        padding: 5px 4px 3px;
        border: 1px solid transparent;
        border-radius: 5px;
        background: transparent;
        color: #3f464c;
        cursor: pointer;
      }

      .ups-outlet-port:hover:not(:disabled),
      .ups-outlet-port:focus-visible,
      .ups-outlet-port.selected {
        border-color: rgba(0,112,190,.65);
        background: rgba(255,255,255,.2);
      }

      .ups-outlet-port.selected {
        box-shadow: 0 0 0 1px rgba(0,112,190,.22);
      }

      .ups-outlet-port:disabled { cursor: default; }

      .ups-outlet-socket {
        position: relative;
        display: block;
        width: 46px;
        height: 32px;
        box-sizing: border-box;
        padding: 4px;
        border: 2px solid #111416;
        border-radius: 7px 7px 5px 5px;
        background: linear-gradient(#272b2e, #090b0d);
        box-shadow: inset 0 0 0 1px #42474a, 0 1px 2px rgba(0,0,0,.5);
        clip-path: polygon(8% 0, 92% 0, 100% 18%, 100% 88%, 92% 100%, 8% 100%, 0 88%, 0 18%);
      }

      .ups-outlet-recess {
        position: relative;
        display: block;
        width: 100%;
        height: 100%;
        box-sizing: border-box;
        border: 1px solid #4b5053;
        border-radius: 4px 4px 3px 3px;
        background: #171a1c;
        box-shadow: inset 0 1px 4px #000;
        clip-path: polygon(8% 0, 92% 0, 100% 18%, 100% 88%, 92% 100%, 8% 100%, 0 88%, 0 18%);
      }

      .ups-outlet-recess i {
        position: absolute;
        width: 5px;
        height: 9px;
        border-radius: 1px;
        background: #020303;
        box-shadow: inset 0 1px 2px #000, 0 0 0 1px #34383b;
      }

      .ups-outlet-recess i:nth-child(1) { top: 11px; left: 6px; }
      .ups-outlet-recess i:nth-child(2) { top: 11px; right: 6px; }
      .ups-outlet-recess i:nth-child(3) {
        top: 3px;
        left: 50%;
        width: 5px;
        height: 8px;
        transform: translateX(-50%);
      }

      .ups-outlet-port.light { color: #626970; }

      .ups-outlet-port.light .ups-outlet-socket {
        border-color: #f7f8f9;
        background: linear-gradient(#fff, #e2e5e7);
        box-shadow: inset 0 0 0 2px #cfd3d6, 0 1px 3px rgba(70,76,82,.35);
      }

      .ups-outlet-port.light .ups-outlet-recess {
        border-color: #c8cdd0;
        background: #edf0f1;
        box-shadow: inset 0 1px 3px rgba(80,86,91,.28);
      }

      .ups-outlet-port.light .ups-outlet-recess i {
        background: #555c61;
        box-shadow: inset 0 1px 2px #33383c, 0 0 0 1px #bbc0c3;
      }

      .ups-outlet-led {
        width: 4px;
        height: 4px;
        border-radius: 50%;
        background: #667078;
        box-shadow: inset 0 0 1px rgba(0,0,0,.8);
      }

      .ups-outlet-port.enabled .ups-outlet-led {
        background: #4792ff;
        box-shadow: 0 0 4px rgba(46,126,255,.9);
      }

      .ups-outlet-label {
        max-width: 62px;
        overflow: hidden;
        font-size: 8px;
        font-weight: 700;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .ups-network-ports {
        display: flex;
        align-items: flex-end;
        justify-content: center;
        gap: 8px;
        margin-top: 13px;
        padding-top: 11px;
        border-top: 1px solid rgba(70,75,80,.22);
      }

      .ups-chassis {
        position: relative;
        box-sizing: border-box;
        width: min(100%, 640px);
        aspect-ratio: 4.9 / 1;
        min-height: 92px;
        margin: 0 auto;
        overflow: hidden;
        border: 1px solid #aeb2b5;
        border-radius: 5px 5px 3px 3px;
        background: linear-gradient(110deg, #dadcdc 0%, #c7c9ca 48%, #e3e4e4 100%);
        box-shadow:
          inset 0 1px 1px rgba(255,255,255,.95),
          inset 0 -6px 8px rgba(83,88,91,.16),
          0 7px 8px -6px rgba(0,0,0,.7);
      }

      .ups-chassis::after {
        content: "";
        position: absolute;
        right: 1.5%;
        bottom: -3px;
        left: 1.5%;
        height: 5px;
        border-radius: 50%;
        background: rgba(66,71,74,.3);
        filter: blur(2px);
      }

      .ups-vents {
        position: absolute;
        right: 3.2%;
        left: 3.2%;
        z-index: 1;
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: 1.2%;
      }

      .ups-vents.top { top: 6%; }
      .ups-vents.bottom { bottom: 7%; }

      .ups-vents span {
        height: 6px;
        border-radius: 0 0 8px 8px;
        background: linear-gradient(#787d80, #f7f8f8 45%, #9b9fa1 55%, #696e71);
        box-shadow: inset 0 1px 1px rgba(33,37,39,.75);
      }

      .ups-vents.bottom span {
        transform: rotate(180deg);
      }

      .ups-power {
        position: absolute;
        top: 38%;
        left: 4.1%;
        width: 16px;
        height: 16px;
        box-sizing: border-box;
        border: 2px solid #0799e4;
        border-radius: 50%;
        box-shadow: 0 0 5px rgba(0,153,228,.45), inset 0 0 4px rgba(255,255,255,.8);
      }

      .ups-power span {
        position: absolute;
        top: 2px;
        left: 5px;
        width: 2px;
        height: 6px;
        border-radius: 1px;
        background: #0799e4;
      }

      .ups-wordmark {
        position: absolute;
        top: 43%;
        left: 7.2%;
        color: #62686d;
        font-size: clamp(5px, 1.3vw, 9px);
        line-height: 1;
        letter-spacing: -.02em;
      }

      .ups-wordmark i {
        display: inline-block;
        width: 4px;
        height: 4px;
        margin-right: 2px;
        border-radius: 50%;
        background: #168ed0;
        vertical-align: 1px;
      }

      .ups-wordmark strong { font-weight: 700; }

      .ups-logo {
        position: absolute;
        top: 38%;
        left: 50%;
        transform: translateX(-50%);
        color: #9ba1a5;
        font-size: clamp(16px, 4vw, 25px);
        font-weight: 800;
        opacity: .8;
      }

      .ups-display {
        position: absolute;
        top: 31%;
        left: 50%;
        display: flex;
        align-items: center;
        gap: 5px;
        width: 21%;
        min-width: 82px;
        height: 31%;
        min-height: 27px;
        padding: 4px 6px;
        box-sizing: border-box;
        transform: translateX(-50%);
        border: 1px solid #070b22;
        border-radius: 3px;
        background: linear-gradient(110deg, #030618, #07103e 62%, #030515);
        box-shadow: inset 0 0 4px rgba(21,71,181,.7), 0 1px 2px rgba(0,0,0,.35);
      }

      .ups-display-reading {
        color: #69b6ff;
        display: grid;
        gap: 1px;
        width: 100%;
        text-align: center;
        line-height: 1;
        overflow: hidden;
      }

      .ups-display-reading strong { font-size: clamp(9px, 1.8vw, 13px); }
      .ups-display-reading small { font-size: clamp(6px, 1.2vw, 8px); white-space: nowrap; }

      .ups-display-grid {
        display: grid;
        flex: 1;
        grid-template-columns: repeat(6, 1fr);
        gap: 2px;
      }

      .ups-display-grid i {
        aspect-ratio: 1.45 / 1;
        border: 1px solid rgba(84,154,255,.52);
        border-radius: 1px;
        background: linear-gradient(135deg, #073a9b, #0879e4);
        box-shadow: inset 0 0 2px rgba(116,189,255,.65);
      }

      .ups-display > span {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: #7ca6ff;
        box-shadow: 0 0 3px #367bff;
      }

      @media (max-width: 420px) {
        .ups-visual { padding: 14px 12px; }
        .ups-chassis { min-height: 70px; }
        .ups-vents span { height: 5px; }
        .ups-physical-outlets { grid-template-columns: repeat(auto-fit, minmax(52px, 1fr)); }
      }

      .frontpanel {
        padding: 12px 14px 10px;
        display: grid;
        gap: 3px;
        border-bottom: 1px solid var(--udc-border);
        position: relative;
        z-index: 0;
        overflow: hidden;
        /* In a stretched card the slack collects here, between the header
           and the panel. Panels, details and buttons of one sections view
           row then line up even when a device shows fewer telemetry lines.
           As a nested block in the AP layout this resolves to 0. */
        margin-top: auto;
      }

      .frontpanel.theme-white { background: #d6d6d9; }
      .frontpanel.theme-silver { background: #c4c5c8; }
      .frontpanel.theme-dark { background: #c4c5c8; }
      .frontpanel.no-panel-bg { background: var(--udc-chrome-bg, transparent); }

      .panel-label {
        font-size: calc(0.63rem * var(--udc-font-scale));
        font-weight: 700;
        letter-spacing: .1em;
        text-transform: uppercase;
        margin-bottom: 2px;
        color: var(--udc-label-color, #7c818b);
      }

      .special-row {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        margin-bottom: 3px;
      }

      .port-row {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 6px;
        width: 100%;
        align-items: flex-start;
      }

      .port-row-side {
        display: flex;
        gap: 6px;
        margin-left: 12px;
      }

      .frontpanel.rotate180-enabled .panel-label {
        text-align: right;
      }

      .frontpanel.rotate180-enabled .special-row {
        justify-content: flex-end;
      }

      .frontpanel.rotate180-enabled .port-row {
        justify-content: end;
      }

      .frontpanel.single-row .port-row,
      .frontpanel.gateway-single-row .port-row {
        --udc-cols: 8;
      }

      .frontpanel.dual-row .port-row {
        --udc-cols: 8;
      }

      .frontpanel.gateway-rack .port-row {
        --udc-cols: 8;
      }

      .frontpanel.gateway-compact .port-row {
        --udc-cols: 5;
      }

      .frontpanel.six-grid .port-row {
        --udc-cols: 6;
      }

      .frontpanel.eight-grid .port-row {
        --udc-cols: 8;
      }

      .frontpanel.quad-row .port-row {
        --udc-cols: 12;
      }

      .frontpanel.ultra-row .port-row {
        --udc-cols: 7;
      }

      .frontpanel.grid-4 .port-row {
        --udc-cols: 4;
      }

      .frontpanel.grid-5 .port-row {
        --udc-cols: 5;
      }

      .frontpanel.grid-9 .port-row {
        --udc-cols: 9;
      }

      .frontpanel.grid-10 .port-row {
        --udc-cols: 10;
      }

      .frontpanel.ap-disc,
      .frontpanel.ap-in-wall,
      .frontpanel.ap-u7-outdoor,
      .frontpanel.ap-mesh-column,
      .frontpanel.ap-mesh-antenna,
      .frontpanel.ap-ac-mesh,
      .frontpanel.ap-mesh-pro,
      .frontpanel.ap-outdoor-panel,
      .frontpanel.ap-extender,
      .frontpanel.ap-u7-mesh-wall,
      .frontpanel.ap-sector,
      .frontpanel.ap-bridge,
      .frontpanel.ap-device-bridge,
      .frontpanel.ap-device-bridge-iot,
      .frontpanel.ap-device-bridge-pro,
      .frontpanel.ap-device-bridge-sector,
      .frontpanel.ap-building-bridge,
      .frontpanel.ap-e7,
      .frontpanel.ap-e7-audience,
      .frontpanel.ap-basestation,
      .frontpanel.ap-dream-machine,
      .frontpanel.ap-dream-router,
      .frontpanel.ap-5g-backup {
        background: var(--udc-chrome-bg, linear-gradient(160deg, var(--udc-surface) 0%, var(--udc-bg) 100%));
        display: grid;
        place-items: center;
        min-height: calc((225px * var(--udc-ap-scale)) + 34px);
        border-bottom: 1px solid var(--udc-border);
        position: relative;
        overflow: hidden;
        padding: 4px 14px;
      }

      .ap-layout > .frontpanel {
        margin-top: 0;
      }

      .frontpanel.ap-ac-mesh {
        min-height: calc((330px * var(--udc-ap-scale)) + 34px);
      }

      .frontpanel.ap-mesh-antenna {
        min-height: calc((300px * var(--udc-ap-scale)) + 34px);
      }

      .frontpanel.ap-mesh-pro {
        min-height: calc((280px * var(--udc-ap-scale)) + 34px);
      }

      .frontpanel.ap-device-bridge {
        min-height: calc((280px * var(--udc-ap-scale)) + 34px);
      }

      .frontpanel.ap-device-bridge-iot {
        min-height: calc((250px * var(--udc-ap-scale)) + 34px);
      }

      .frontpanel.ap-device-bridge-sector {
        min-height: calc((310px * var(--udc-ap-scale)) + 34px);
      }

      .ap-layout.compact {
        display: grid;
        grid-template-columns: 1fr 1fr;
        align-items: stretch;
      }

      .ap-layout.panel-hidden {
        display: block;
      }

      .ap-layout.compact .frontpanel.ap-disc,
      .ap-layout.compact .frontpanel.ap-in-wall,
      .ap-layout.compact .frontpanel.ap-u7-outdoor,
      .ap-layout.compact .frontpanel.ap-mesh-column,
      .ap-layout.compact .frontpanel.ap-mesh-antenna,
      .ap-layout.compact .frontpanel.ap-ac-mesh,
      .ap-layout.compact .frontpanel.ap-mesh-pro,
      .ap-layout.compact .frontpanel.ap-outdoor-panel,
      .ap-layout.compact .frontpanel.ap-extender,
      .ap-layout.compact .frontpanel.ap-u7-mesh-wall,
      .ap-layout.compact .frontpanel.ap-sector,
      .ap-layout.compact .frontpanel.ap-bridge,
      .ap-layout.compact .frontpanel.ap-device-bridge,
      .ap-layout.compact .frontpanel.ap-device-bridge-iot,
      .ap-layout.compact .frontpanel.ap-device-bridge-pro,
      .ap-layout.compact .frontpanel.ap-device-bridge-sector,
      .ap-layout.compact .frontpanel.ap-building-bridge,
      .ap-layout.compact .frontpanel.ap-e7,
      .ap-layout.compact .frontpanel.ap-e7-audience,
      .ap-layout.compact .frontpanel.ap-basestation,
      .ap-layout.compact .frontpanel.ap-dream-machine,
      .ap-layout.compact .frontpanel.ap-dream-router,
      .ap-layout.compact .frontpanel.ap-5g-backup {
        min-height: 0;
        border-bottom: none;
        border-right: 1px solid var(--udc-border);
      }

      .ap-layout.compact > .frontpanel:not(.ap-disc):not(.ap-in-wall):not(.ap-u7-outdoor):not(.ap-5g-backup) {
        min-height: calc((225px * var(--udc-ap-scale)) + 34px);
      }

      .ap-layout.compact > .frontpanel.ap-mesh-antenna {
        min-height: calc((280px * var(--udc-ap-scale)) + 34px);
      }

      .ap-layout.compact > .frontpanel.ap-ac-mesh {
        min-height: calc((250px * var(--udc-ap-scale)) + 34px);
      }

      .ap-layout.compact .ap-device {
        width: min(100%, calc(180px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-5g-device {
        width: min(100%, calc(118px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-in-wall-device {
        width: min(100%, calc(112px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-u7-outdoor-device {
        width: min(100%, calc(150px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-shaped-device {
        width: min(100%, calc(105px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-ac-mesh-device {
        width: min(100%, calc(48px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-device-bridge-device {
        width: min(100%, calc(90px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-device-bridge-iot-device {
        width: min(100%, calc(85px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .ap-device.ap-device-bridge-sector-device {
        width: min(100%, calc(85px * var(--udc-ap-scale)));
      }

      .ap-layout.compact .section {
        display: grid;
        align-content: center;
      }

      .ap-layout.compact .detail-grid {
        grid-template-columns: 1fr;
        gap: 10px;
        margin-bottom: 0;
      }


      .integrated-port-section {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(220px, .9fr);
        gap: 0;
        border-top: 1px solid var(--udc-border);
      }

      .frontpanel.integrated-ports {
        border-bottom: none;
        border-right: 1px solid var(--udc-border);
      }

      .integrated-port-detail {
        display: grid;
        align-content: center;
      }

      .ap-layout.has-integrated-ports {
        border-bottom: none;
      }

      .ap-device {
        width: calc(225px * var(--udc-ap-scale));
        height: auto;
        aspect-ratio: 1 / 1;
        max-width: 100%;
        border-radius: 50%;
        background: var(--udc-ap-inner-color, var(--udc-ap-color, radial-gradient(circle at 30% 28%, #e9edf4 0%, #cfd5df 52%, #b6becb 100%)));
        box-shadow:
          inset -8px -10px 16px rgba(0,0,0,.08),
          inset 9px 12px 17px rgba(255,255,255,.7),
          0 12px 22px rgba(0,0,0,.18);
        display: grid;
        place-items: center;
      }

      .ap-5g-device {
        width: calc(132px * var(--udc-ap-scale));
        height: auto;
        aspect-ratio: 132 / 320;
        border-radius: 24.24% / 10%;
        background: linear-gradient(90deg, #383b3e 0 13%, #f7f8f8 13% 87%, #383b3e 87% 100%);
        box-shadow:
          inset 11px 0 14px rgba(255,255,255,.5),
          inset -11px 0 14px rgba(0,0,0,.08),
          0 16px 28px rgba(0,0,0,.24);
        position: relative;
        overflow: hidden;
        container-type: inline-size;
      }

      .ap-5g-face {
        position: absolute;
        inset: 0 15%;
        border-radius: 18.18cqw;
        background: linear-gradient(90deg, #f2f4f4 0%, #ffffff 44%, #eff2f2 100%);
        box-shadow:
          inset 8px 0 14px rgba(255,255,255,.68),
          inset -8px 0 12px rgba(0,0,0,.04);
      }

      .ap-5g-display {
        position: absolute;
        left: 50%;
        top: 61%;
        width: 44%;
        aspect-ratio: .74 / 1;
        transform: translate(-50%, -50%);
        border-radius: 5.3cqw;
        background: linear-gradient(180deg, #071128 0%, #0d1733 64%, #07101f 100%);
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.22),
          0 2px 5px rgba(0,0,0,.28);
        color: #eaf3ff;
        display: grid;
        grid-template-rows: auto auto 1fr auto;
        gap: 3.03cqw;
        padding: 4.55cqw;
        font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
        font-weight: 700;
        line-height: 1;
        box-sizing: border-box;
      }

      .ap-5g-display-top {
        font-size: 9.85cqw;
      }

      .ap-5g-bars {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        align-items: end;
        gap: .76cqw;
        height: 13.64cqw;
      }

      .ap-5g-bars span {
        display: block;
        border-radius: 1px;
        background: #1fc56c;
        box-shadow: 0 0 3px rgba(31,197,108,.35);
      }

      .ap-5g-bars span:nth-child(1) { height: 45%; }
      .ap-5g-bars span:nth-child(2) { height: 58%; }
      .ap-5g-bars span:nth-child(3) { height: 72%; }
      .ap-5g-bars span:nth-child(4) { height: 86%; }
      .ap-5g-bars span:nth-child(5) { height: 100%; }

      .ap-5g-bars span.inactive {
        background: rgba(198,216,237,.24);
        box-shadow: none;
      }

      .ap-5g-uptime {
        color: #c6d8ed;
        display: grid;
        gap: .76cqw;
        font-size: 3.79cqw;
        line-height: 1;
        text-align: center;
      }

      .ap-5g-uptime-value {
        color: #eaf3ff;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .ap-5g-metrics {
        align-self: end;
        display: grid;
        gap: 2.27cqw;
      }

      .ap-5g-metric {
        display: grid;
        grid-template-columns: 9.85cqw 1fr;
        align-items: center;
        gap: 2.27cqw;
        color: #c6d8ed;
        font-size: 3.79cqw;
      }

      .ap-5g-meter {
        height: 3.03cqw;
        border-radius: 999px;
        background: rgba(255,255,255,.18);
        overflow: hidden;
      }

      .ap-5g-meter span {
        display: block;
        width: var(--ap-5g-meter-value, 0%);
        height: 100%;
        border-radius: inherit;
        background: #2aa7ff;
      }

      .ap-5g-meter.memory span {
        background: #34d979;
      }

      .ap-5g-label {
        position: absolute;
        left: 50%;
        top: 78%;
        transform: translateX(-50%);
        color: rgba(210,215,218,.58);
        font-size: 7.58cqw;
        white-space: nowrap;
      }

      .ap-in-wall-device {
        width: calc(132px * var(--udc-ap-scale));
        aspect-ratio: .64 / 1;
        border-radius: calc(25px * var(--udc-ap-scale));
        background: linear-gradient(145deg, #ffffff 0%, #f7f8f9 58%, #e9ecef 100%);
        border: 1px solid rgba(150, 158, 166, .22);
        box-shadow:
          inset 8px 10px 15px rgba(255,255,255,.8),
          inset -8px -10px 16px rgba(120,128,136,.08),
          0 14px 24px rgba(0,0,0,.18);
        display: grid;
        place-items: center;
        position: relative;
      }

      .ap-in-wall-led {
        position: absolute;
        top: 18%;
        left: 50%;
        width: calc(14px * var(--udc-ap-scale));
        height: calc(3px * var(--udc-ap-scale));
        transform: translateX(-50%);
        border-radius: 999px;
        background: var(--ap-ring-color, #62c8fa);
        box-shadow: 0 0 6px color-mix(in srgb, var(--ap-ring-color, #62c8fa) 55%, transparent);
      }

      .ap-in-wall-led.off {
        background: #aeb4ba;
        box-shadow: none;
      }

      .ap-in-wall-logo {
        color: rgba(180, 188, 195, .48);
        font: 700 calc(34px * var(--udc-ap-scale))/1 ui-sans-serif, system-ui, -apple-system, sans-serif;
        transform: translateY(calc(5px * var(--udc-ap-scale)));
        user-select: none;
      }

      .ap-u7-outdoor-device {
        width: calc(184px * var(--udc-ap-scale));
        aspect-ratio: .82 / 1;
        border-radius: calc(35px * var(--udc-ap-scale));
        background: linear-gradient(145deg, #ffffff 0%, #f5f6f7 58%, #e5e8ea 100%);
        border: 1px solid rgba(150, 158, 166, .18);
        box-shadow:
          inset 9px 11px 17px rgba(255,255,255,.85),
          inset -9px -11px 18px rgba(120,128,136,.09),
          0 14px 24px rgba(0,0,0,.18);
        display: grid;
        place-items: center;
        position: relative;
      }

      .ap-u7-outdoor-logo {
        color: rgba(180, 188, 195, .42);
        font: 700 calc(37px * var(--udc-ap-scale))/1 ui-sans-serif, system-ui, -apple-system, sans-serif;
        transform: translateY(calc(-10px * var(--udc-ap-scale)));
        user-select: none;
      }

      .ap-u7-outdoor-led {
        position: absolute;
        left: 50%;
        bottom: 17%;
        width: calc(4px * var(--udc-ap-scale));
        height: calc(4px * var(--udc-ap-scale));
        transform: translateX(-50%);
        border-radius: 50%;
        background: var(--ap-ring-color, #62c8fa);
        box-shadow: 0 0 6px color-mix(in srgb, var(--ap-ring-color, #62c8fa) 65%, transparent);
      }

      .ap-u7-outdoor-led.off {
        background: #aeb4ba;
        box-shadow: none;
      }

      .ap-shaped-device {
        width: calc(122px * var(--udc-ap-scale));
        aspect-ratio: .48 / 1;
        border-radius: calc(54px * var(--udc-ap-scale));
        background: linear-gradient(145deg, #fff 0%, #f3f5f6 62%, #dfe3e6 100%);
        border: 1px solid rgba(150, 158, 166, .2);
        box-shadow: inset 8px 10px 15px rgba(255,255,255,.8), inset -8px -10px 16px rgba(120,128,136,.08), 0 14px 24px rgba(0,0,0,.18);
        position: relative;
      }

      .ap-shaped-logo {
        position: absolute;
        left: 50%; top: 45%;
        transform: translate(-50%, -50%);
        color: rgba(170, 180, 187, .44);
        font: 700 calc(30px * var(--udc-ap-scale))/1 ui-sans-serif, system-ui, sans-serif;
      }

      .ap-shaped-led {
        position: absolute;
        left: 50%; bottom: 10%;
        width: calc(5px * var(--udc-ap-scale)); height: calc(5px * var(--udc-ap-scale));
        transform: translateX(-50%); border-radius: 50%;
        background: var(--ap-ring-color, #62c8fa);
        box-shadow: 0 0 7px color-mix(in srgb, var(--ap-ring-color, #62c8fa) 65%, transparent);
      }

      .ap-shaped-led.off { background: #aeb4ba; box-shadow: none; }

      .ap-mesh-column-device {
        border-radius: 48% 48% 30% 30% / 12% 12% 7% 7%;
        background: linear-gradient(90deg, #e5e8ea 0%, #fff 36%, #f8f9f9 61%, #d8dcdf 100%);
      }

      .ap-mesh-column-device::before {
        content: "";
        position: absolute;
        z-index: 1;
        box-sizing: border-box;
        left: -1px;
        top: -1px;
        width: calc(100% + 2px);
        height: 17%;
        border: max(2px, calc(3px * var(--udc-ap-scale))) solid var(--ap-ring-color, #62c8fa);
        border-radius: 50%;
        background: radial-gradient(ellipse at 50% 40%, #fff 0%, #f4f6f7 58%, #dce1e4 100%);
        box-shadow: 0 0 calc(9px * var(--udc-ap-scale)) color-mix(in srgb, var(--ap-ring-color, #62c8fa) 58%, transparent);
      }

      .ap-mesh-column-device.off::before {
        border-color: #aeb4ba;
        box-shadow: none;
      }

      .ap-mesh-column-device .ap-shaped-logo {
        z-index: 2;
        top: 7.5%;
        font-size: calc(17px * var(--udc-ap-scale));
      }

      .ap-mesh-column-device .ap-shaped-led { display: none; }

      .ap-dream-machine-device,
      .ap-dream-router-device {
        width: calc(142px * var(--udc-ap-scale));
        aspect-ratio: .61 / 1;
        border-radius: 48% 48% 34% 34% / 15% 15% 12% 12%;
        background: linear-gradient(90deg, #dfe2e4 0%, #fff 30%, #fafafa 64%, #d9dddf 100%);
      }

      .ap-dream-machine-device::before,
      .ap-dream-router-device::before {
        content: "";
        position: absolute;
        z-index: 1;
        box-sizing: border-box;
        left: -1px;
        top: -1px;
        width: calc(100% + 2px);
        height: 18%;
        border: max(2px, calc(3px * var(--udc-ap-scale))) solid var(--ap-ring-color, #62c8fa);
        border-radius: 50%;
        background: radial-gradient(ellipse at 50% 42%, #fff 0%, #f5f6f7 58%, #dce0e3 100%);
        box-shadow: 0 0 calc(10px * var(--udc-ap-scale)) color-mix(in srgb, var(--ap-ring-color, #62c8fa) 58%, transparent);
      }

      .ap-dream-machine-device.off::before,
      .ap-dream-router-device.off::before {
        border-color: #aeb4ba;
        box-shadow: none;
      }

      .ap-dream-machine-device .ap-shaped-logo,
      .ap-dream-machine-device .ap-shaped-led,
      .ap-dream-router-device .ap-shaped-logo,
      .ap-dream-router-device .ap-shaped-led { display: none; }

      .ap-dream-router-display {
        position: absolute;
        z-index: 2;
        left: 50%;
        top: 48%;
        width: calc(16px * var(--udc-ap-scale));
        height: calc(31px * var(--udc-ap-scale));
        transform: translate(-50%, -50%);
        border-radius: calc(8px * var(--udc-ap-scale));
        background: linear-gradient(180deg, #142989 0%, #0647ac 56%, #0878c8 100%);
        border: 1px solid rgba(0, 23, 87, .7);
        box-shadow: inset 0 0 calc(3px * var(--udc-ap-scale)) rgba(81, 202, 255, .45), 0 1px 2px rgba(0, 0, 0, .2);
      }

      .ap-dream-router-display::before {
        content: "";
        position: absolute;
        left: 28%;
        right: 28%;
        top: 28%;
        height: 2px;
        border-radius: 999px;
        background: rgba(255, 255, 255, .9);
        box-shadow: 0 calc(5px * var(--udc-ap-scale)) rgba(113, 231, 255, .9), 0 calc(10px * var(--udc-ap-scale)) rgba(255, 255, 255, .72);
      }

      .ap-mesh-antenna-device { width: calc(105px * var(--udc-ap-scale)); aspect-ratio: .55 / 1; border-radius: calc(22px * var(--udc-ap-scale)); transform: translateY(calc(15px * var(--udc-ap-scale))); }
      .ap-mesh-antenna-device::before,
      .ap-mesh-antenna-device::after {
        content: ""; position: absolute; bottom: 94%; width: 17%; height: 35%;
        border-radius: 999px; background: linear-gradient(90deg, #dfe3e6, #fff 48%, #d9dde0);
        box-shadow: 0 4px 5px rgba(0,0,0,.12);
      }
      .ap-mesh-antenna-device::before { left: 15%; transform: rotate(-5deg); }
      .ap-mesh-antenna-device::after { right: 15%; transform: rotate(5deg); }

      .ap-ac-mesh-device {
        width: calc(72px * var(--udc-ap-scale));
        aspect-ratio: .35 / 1;
        border-radius: 24% 24% 50% 50% / 8% 8% 13% 13%;
        background: linear-gradient(90deg, #e1e5e7 0%, #fff 38%, #f7f8f8 64%, #d6dbde 100%);
        transform: translateY(calc(24px * var(--udc-ap-scale)));
      }

      .ap-ac-mesh-device::before,
      .ap-ac-mesh-device::after {
        content: "";
        position: absolute;
        bottom: 94%;
        width: 16%;
        height: 58%;
        border-radius: 999px;
        background: linear-gradient(90deg, #d9dde0, #fff 48%, #d5dadd);
        box-shadow: 0 3px 5px rgba(0,0,0,.13);
        transform-origin: 50% 100%;
      }

      .ap-ac-mesh-device::before { left: 12%; transform: rotate(-43deg); }
      .ap-ac-mesh-device::after { right: 12%; transform: rotate(43deg); }

      .ap-ac-mesh-device .ap-shaped-logo {
        top: 49%;
        font-size: calc(22px * var(--udc-ap-scale));
      }

      .ap-mesh-pro-device {
        width: calc(145px * var(--udc-ap-scale));
        aspect-ratio: .55 / 1;
        border-radius: 3% / 2%;
        background: linear-gradient(90deg, #e1e5e7 0%, #f8f9f9 13%, #f5f7f7 87%, #d8dddf 100%);
      }

      .ap-mesh-pro-device .ap-shaped-logo {
        top: 49%;
        font-size: calc(28px * var(--udc-ap-scale));
      }

      .ap-mesh-pro-device .ap-shaped-led {
        bottom: 25%;
        width: calc(18px * var(--udc-ap-scale));
        height: calc(3px * var(--udc-ap-scale));
        border-radius: 999px;
      }

      .ap-outdoor-panel-device { width: calc(164px * var(--udc-ap-scale)); aspect-ratio: .68 / 1; border-radius: calc(25px * var(--udc-ap-scale)); }
      .ap-extender-device { width: calc(130px * var(--udc-ap-scale)); aspect-ratio: .62 / 1; border-radius: calc(28px * var(--udc-ap-scale)); }
      .ap-extender-device::after { content: ""; position: absolute; left: 50%; bottom: 5%; width: 27%; height: 7%; transform: translateX(-50%); border-radius: 2px; background: #d8dcdf; }
      .ap-u7-mesh-wall-device {
        width: calc(132px * var(--udc-ap-scale));
        aspect-ratio: 112 / 170;
        border-radius: 21% / 14%;
      }
      .ap-sector-device { width: calc(180px * var(--udc-ap-scale)); aspect-ratio: .78 / 1; border-radius: 50% 50% 14% 14% / 18% 18% 8% 8%; }
      .ap-sector-device::before { content: ""; position: absolute; inset: 7% 8% 12%; border: 1px solid rgba(165,174,181,.24); border-radius: inherit; }
      .ap-bridge-device { width: calc(176px * var(--udc-ap-scale)); aspect-ratio: 1 / 1; border-radius: 50%; }
      .ap-bridge-device::before { content: ""; position: absolute; inset: 9%; border: 2px solid rgba(177,185,191,.25); border-radius: 50%; }

      .ap-device-bridge-device {
        width: calc(115px * var(--udc-ap-scale));
        aspect-ratio: .45 / 1;
        border-radius: 14% / 7%;
        background: linear-gradient(90deg, #dfe3e5 0%, #fff 34%, #f7f8f8 68%, #d7dcde 100%);
      }

      .ap-device-bridge-device::before {
        content: "";
        position: absolute;
        left: 50%;
        top: 14%;
        width: calc(3px * var(--udc-ap-scale));
        height: calc(3px * var(--udc-ap-scale));
        transform: translateX(-50%);
        border-radius: 50%;
        background: var(--ap-ring-color, #62c8fa);
        box-shadow:
          0 calc(7px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa),
          0 calc(14px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa),
          0 calc(21px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa),
          0 calc(28px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa);
      }

      .ap-device-bridge-device.off::before {
        background: #aeb4ba;
        box-shadow:
          0 calc(7px * var(--udc-ap-scale)) 0 #aeb4ba,
          0 calc(14px * var(--udc-ap-scale)) 0 #aeb4ba,
          0 calc(21px * var(--udc-ap-scale)) 0 #aeb4ba,
          0 calc(28px * var(--udc-ap-scale)) 0 #aeb4ba;
      }

      .ap-device-bridge-device::after {
        content: "";
        position: absolute;
        left: 47%;
        bottom: 99%;
        width: 6%;
        height: 4%;
        border-radius: 2px 2px 0 0;
        background: #62686c;
      }

      .ap-device-bridge-device .ap-shaped-led { display: none; }

      .ap-device-bridge-iot-device {
        width: calc(125px * var(--udc-ap-scale));
        aspect-ratio: .75 / 1;
        border-radius: 8% / 6%;
        background: linear-gradient(90deg, #dfe3e5 0%, #fff 34%, #f7f8f8 68%, #d7dcde 100%);
      }

      .ap-device-bridge-iot-device::before {
        content: "";
        position: absolute;
        left: 50%;
        top: 27%;
        width: calc(3px * var(--udc-ap-scale));
        height: calc(3px * var(--udc-ap-scale));
        transform: translateX(-50%);
        border-radius: 50%;
        background: var(--ap-ring-color, #62c8fa);
        box-shadow:
          0 calc(7px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa),
          0 calc(14px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa),
          0 calc(21px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa),
          0 calc(28px * var(--udc-ap-scale)) 0 var(--ap-ring-color, #62c8fa);
      }

      .ap-device-bridge-iot-device.off::before {
        background: #aeb4ba;
        box-shadow:
          0 calc(7px * var(--udc-ap-scale)) 0 #aeb4ba,
          0 calc(14px * var(--udc-ap-scale)) 0 #aeb4ba,
          0 calc(21px * var(--udc-ap-scale)) 0 #aeb4ba,
          0 calc(28px * var(--udc-ap-scale)) 0 #aeb4ba;
      }

      .ap-device-bridge-iot-device::after {
        content: "";
        position: absolute;
        left: 39%;
        bottom: 98%;
        width: 22%;
        height: 48%;
        border-radius: 45% 45% 10% 10% / 8% 8% 4% 4%;
        background: linear-gradient(90deg, #d9dddf, #fff 48%, #d4d9dc);
        border-bottom: 1px solid rgba(150,158,166,.3);
        box-shadow: 0 3px 5px rgba(0,0,0,.12);
      }

      .ap-device-bridge-iot-device .ap-shaped-logo {
        top: 73%;
        font-size: calc(25px * var(--udc-ap-scale));
      }

      .ap-device-bridge-iot-device .ap-shaped-led { display: none; }

      .ap-device-bridge-sector-device {
        width: calc(120px * var(--udc-ap-scale));
        aspect-ratio: .42 / 1;
        border-radius: 18% 18% 24% 24% / 6% 6% 5% 5%;
        background: linear-gradient(90deg, #dce1e3 0%, #fff 31%, #f7f8f8 67%, #d5dadd 100%);
      }

      .ap-device-bridge-sector-device .ap-shaped-logo {
        top: 56%;
        font-size: calc(24px * var(--udc-ap-scale));
      }

      .ap-device-bridge-sector-device .ap-shaped-led { display: none; }

      .ap-building-bridge-device,
      .ap-device-bridge-pro-device {
        width: calc(210px * var(--udc-ap-scale));
        aspect-ratio: 1 / 1;
        border-radius: 50%;
        background: radial-gradient(circle at 40% 30%, #fff 0%, #f5f7f8 52%, #dfe4e7 100%);
      }

      .ap-basestation-device {
        width: calc(235px * var(--udc-ap-scale));
        aspect-ratio: 1.9 / 1;
        border-radius: 12% / 22%;
      }

      .ap-basestation-device::before {
        content: "";
        position: absolute;
        left: 28%;
        top: 98%;
        width: 44%;
        height: 18%;
        background: linear-gradient(90deg, transparent 0 8%, #eef0f1 8% 25%, transparent 25% 75%, #eef0f1 75% 92%, transparent 92%);
        filter: drop-shadow(0 2px 2px rgba(0,0,0,.15));
      }

      .ap-basestation-device::after {
        content: "";
        position: absolute;
        left: 45%;
        top: 99%;
        width: 10%;
        height: 7%;
        border-radius: 0 0 4px 4px;
        background: #30363a;
        box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 2px 3px rgba(0,0,0,.2);
      }

      .ap-e7-audience-device {
        width: calc(235px * var(--udc-ap-scale));
        aspect-ratio: 2 / 1;
        border-radius: 11% / 22%;
      }

      .ap-e7-audience-device::after {
        content: "";
        position: absolute;
        left: 43%;
        top: 98%;
        width: 14%;
        height: 8%;
        border-radius: 0 0 5px 5px;
        background: #30363a;
        box-shadow: inset 0 1px 0 rgba(255,255,255,.35), 0 2px 3px rgba(0,0,0,.2);
      }

      .ap-shaped-device.edge-glow {
        box-shadow:
          inset 8px 10px 15px rgba(255,255,255,.82),
          inset -8px -10px 16px rgba(120,128,136,.08),
          0 0 0 max(1px, calc(2px * var(--udc-ap-scale))) var(--ap-ring-color, #62c8fa),
          0 0 calc(16px * var(--udc-ap-scale)) color-mix(in srgb, var(--ap-ring-color, #62c8fa) 58%, transparent),
          0 14px 24px rgba(0,0,0,.18);
      }

      .ap-shaped-device.edge-glow.off {
        box-shadow:
          inset 8px 10px 15px rgba(255,255,255,.82),
          inset -8px -10px 16px rgba(120,128,136,.08),
          0 14px 24px rgba(0,0,0,.18);
      }

      .ap-shaped-device.edge-glow .ap-shaped-led { display: none; }

      .ap-e7-device {
        width: calc(210px * var(--udc-ap-scale));
        aspect-ratio: 1 / 1;
        border-radius: 23%;
      }

      .ap-ring {
        width: 41%;
        height: 41%;
        border-radius: 50%;
        border: max(2px, calc(4px * var(--udc-ap-scale))) solid var(--ap-ring-color, var(--udc-ap-ring-color, var(--udc-ap-color, #a5adb8)));
        box-shadow: 0 0 11px rgba(165,173,184,.35);
        display: grid;
        place-items: center;
        transition: border-color .18s ease, box-shadow .18s ease;
      }

      .ap-ring.online {
        border-color: var(--ap-ring-color, var(--udc-ap-ring-color, var(--udc-ap-color, rgb(0, 0, 255))));
        box-shadow:
          0 0 12px color-mix(in srgb, var(--ap-ring-color, var(--udc-ap-ring-color, var(--udc-ap-color, rgb(0, 0, 255)))) 55%, transparent),
          0 0 24px color-mix(in srgb, var(--ap-ring-color, var(--udc-ap-ring-color, var(--udc-ap-color, rgb(0, 0, 255)))) 32%, transparent);
      }

      .ap-ring.off {
        border-color: #868b93;
        box-shadow: inset 0 -1px 0 rgba(0,0,0,.2);
      }

      .ap-logo {
        color: rgba(82, 89, 102, .55);
        font-size: calc(42px * var(--udc-ap-scale));
        font-weight: 700;
        font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
        line-height: 1;
        transform: translateY(-1px);
        user-select: none;
      }

      .port {
        cursor: pointer;
        font: inherit;
        display: flex;
        flex-direction: column;
        align-items: center;
        width: calc(var(--udc-port-size) - 2px);
        flex: 0 0 calc(var(--udc-port-size) - 2px);
        padding: 0 0 1px;
        border-radius: 2px;
        position: relative;
        min-width: 0;
        border: none;
        background: transparent;
        transition: outline .1s ease, opacity .15s ease, filter .15s ease;
      }

      .port:focus {
        outline: none;
      }

      .port.selected {
        outline: 2px solid var(--udc-accent);
        outline-offset: 1px;
      }

      .port:hover {
        outline: 1px solid rgba(0,144,217,.5);
        outline-offset: 1px;
      }

      .port-housing {
        position: relative;
        width: 100%;
        display: flex;
        justify-content: center;
        align-items: flex-start;
        transition: opacity .15s ease, filter .15s ease;
      }

      .lag-badge {
        position: absolute;
        top: -3px;
        right: -2px;
        z-index: 8;
        padding: 1px 2px;
        border-radius: 2px;
        background: var(--udc-accent);
        color: #fff;
        font-size: 5px;
        font-weight: 800;
        line-height: 1.2;
        letter-spacing: .15px;
        box-shadow: 0 0 0 1px rgba(0,0,0,.35);
        pointer-events: none;
      }

      .port.rotated180 .port-housing {
        transform: rotate(180deg);
      }

      .port.rotated180 .lag-badge {
        transform: rotate(180deg);
      }

      .port.down .port-housing {
        opacity: .42;
        filter: saturate(.45) brightness(.78);
      }

      .port.up .port-housing {
        opacity: 1;
        filter: saturate(1.05) brightness(1.02);
      }

      .port:hover .port-housing,
      .port.selected .port-housing {
        opacity: 1;
        filter: none;
      }

      .port-rj45 {
        position: relative;
        width: calc(var(--udc-port-size) - 2px);
        height: calc(var(--udc-port-size) - 2px);
        background: linear-gradient(180deg, #2e3137 0%, #0b0c0e 100%);
        border: 1px solid #666a72;
        border-radius: 1px 1px 2px 2px;
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.05),
          inset 0 -1px 0 rgba(0,0,0,.45);
        overflow: hidden;
        z-index: 0;
      }

      .port.odd-even-top .port-rj45 {
        transform: rotate(180deg);
        transform-origin: 50% 50%;
      }

      .port.odd-even-top .rj45-led.left {
        left: 50%;
        right: 0;
        margin-left: 3px;
        margin-right: 0;
      }

      .port.odd-even-top .rj45-led.right {
        right: 50%;
        left: 0;
        margin-right: 3px;
        margin-left: 0;
      }

      .rj45-shell-top {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 2px;
        background: linear-gradient(180deg, rgba(255,255,255,.06) 0%, rgba(255,255,255,0) 100%);
        pointer-events: none;
      }

      .rj45-contacts {
        position: absolute;
        top: 4px;
        left: 4px;
        right: 4px;
        height: 3px;
        display: grid;
        grid-template-columns: repeat(8, 1fr);
        gap: 1px;
        z-index: 2;
      }

      .rj45-contacts span {
        display: block;
        background: #caa252;
        min-width: 0;
      }

      .rj45-cavity {
        position: absolute;
        top: 8px;
        left: 3px;
        right: 3px;
        bottom: 2px;
        background: linear-gradient(180deg, #14181d 0%, #060708 100%);
        z-index: 1;
      }

      .rj45-led {
        position: absolute;
        bottom: 1px;
        height: 4px;
        border-radius: 0;
        background: linear-gradient(180deg, #9ea3ab 0%, #767c85 100%);
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.16),
          inset 0 -1px 0 rgba(0,0,0,.28);
        z-index: 1;
      }

      .rj45-led.left {
        left: 0;
        right: 50%;
        margin-right: 3px;
      }

      .rj45-led.right {
        right: 0;
        left: 50%;
        margin-left: 3px;
      }

      .rj45-led.orange {
        background: linear-gradient(180deg, #efc14d 0%, #efb21a 58%, #b8820d 100%);
        box-shadow:
          0 0 2px rgba(239,178,26,.42),
          inset 0 1px 0 rgba(255,255,255,.22),
          inset 0 -1px 0 rgba(0,0,0,.35);
      }

      .rj45-led.speed-10-100,
      .rj45-led.speed-2-5g {
        background: var(--udc-link-color-10-100, linear-gradient(180deg, #efc14d 0%, #efb21a 58%, #b8820d 100%));
        box-shadow:
          0 0 2px rgba(239,178,26,.42),
          inset 0 1px 0 rgba(255,255,255,.22),
          inset 0 -1px 0 rgba(0,0,0,.35);
      }

      .rj45-led.speed-2-5g {
        background: var(--udc-link-color-2-5g, linear-gradient(180deg, #efc14d 0%, #efb21a 58%, #b8820d 100%));
      }

      .rj45-led.speed-1000 {
        background: var(--udc-link-color-1000, linear-gradient(180deg, #63ea86 0%, #33d35d 58%, #1c8e3a 100%));
        box-shadow:
          0 0 2px rgba(51,211,93,.42),
          inset 0 1px 0 rgba(255,255,255,.22),
          inset 0 -1px 0 rgba(0,0,0,.35);
      }

      .rj45-led.speed-10g {
        background: var(--udc-link-color-10g, linear-gradient(180deg, #ffffff 0%, #eef3f7 58%, #b8c1c8 100%));
        box-shadow:
          0 0 3px rgba(255,255,255,.72),
          inset 0 1px 0 rgba(255,255,255,.75),
          inset 0 -1px 0 rgba(0,0,0,.22);
      }

      .rj45-led.off {
        background: #868b93;
        box-shadow: inset 0 -1px 0 rgba(0,0,0,.2);
      }

      .port.is-rj45.blink-link-led .rj45-led.right:not(.off) {
        animation: udc-port-link-blink ${this._portLedBlinkSpeed("rj45")}s step-end infinite;
      }

      .port.is-sfp.blink-link-led .sfp-top-led:not(.off) {
        animation: udc-port-link-blink ${this._portLedBlinkSpeed("sfp")}s step-end infinite;
      }

      @keyframes udc-port-link-blink {
        50% { opacity: .22; }
      }

      @media (prefers-reduced-motion: reduce) {
        .port.blink-link-led .rj45-led.right:not(.off),
        .port.blink-link-led .sfp-top-led:not(.off) {
          animation: none;
        }
      }

      .rj45-notch {
        position: absolute;
        left: 35%;
        right: 35%;
        bottom: 0;
        height: 6px;
        background: #d0d1d4;
        border-radius: 1px 1px 0 0;
        z-index: 6;
      }

      .rj45-floor {
        position: absolute;
        left: 3px;
        right: 3px;
        bottom: 0;
        height: 2px;
        background: #0e1014;
        z-index: 2;
      }

      .port-sfp-wrap {
        width: 100%;
        display: grid;
        justify-items: center;
        gap: 1px;
      }

      .sfp-top-led {
        width: 16px;
        height: 4px;
        border-radius: 0;
        background: linear-gradient(180deg, #9ea3ab 0%, #767c85 100%);
        box-shadow:
          inset 0 1px 0 rgba(255,255,255,.16),
          inset 0 -1px 0 rgba(0,0,0,.28);
      }

      .sfp-top-led.speed-10-100,
      .sfp-top-led.speed-2-5g {
        background: var(--udc-link-color-10-100, linear-gradient(180deg, #efc14d 0%, #efb21a 58%, #b8820d 100%));
        box-shadow:
          0 0 2px rgba(239,178,26,.42),
          inset 0 1px 0 rgba(255,255,255,.22),
          inset 0 -1px 0 rgba(0,0,0,.35);
      }

      .sfp-top-led.speed-2-5g {
        background: var(--udc-link-color-2-5g, linear-gradient(180deg, #efc14d 0%, #efb21a 58%, #b8820d 100%));
      }

      .sfp-top-led.speed-1000 {
        background: var(--udc-link-color-1000, linear-gradient(180deg, #63ea86 0%, #33d35d 58%, #1c8e3a 100%));
        box-shadow:
          0 0 2px rgba(51,211,93,.42),
          inset 0 1px 0 rgba(255,255,255,.22),
          inset 0 -1px 0 rgba(0,0,0,.35);
      }

      .sfp-top-led.speed-10g {
        background: var(--udc-link-color-10g, linear-gradient(180deg, #ffffff 0%, #eef3f7 58%, #b8c1c8 100%));
        box-shadow:
          0 0 3px rgba(255,255,255,.72),
          inset 0 1px 0 rgba(255,255,255,.75),
          inset 0 -1px 0 rgba(0,0,0,.22);
      }

      .sfp-top-led.off {
        background: #868b93;
        box-shadow: inset 0 -1px 0 rgba(0,0,0,.2);
      }

      .port-sfp {
        position: relative;
        width: calc(var(--udc-port-size) - 2px);
        height: var(--udc-port-size);
        z-index: 0;
      }

      .media-qsfp28 .port-sfp { width: var(--udc-port-size); }
      .media-qsfp28 .sfp-top-led { width: 20px; }

      .sfp-frame {
        position: absolute;
        inset: 0;
        background: linear-gradient(180deg, #7d828a 0%, #62676f 100%);
        border: 1px solid #6d7279;
        border-radius: 1px;
      }

      .sfp-rail {
        position: absolute;
        left: 3px;
        right: 3px;
        height: 1px;
        background: rgba(230,235,240,.28);
        z-index: 3;
      }

      .sfp-rail.top {
        top: 5px;
      }

      .sfp-rail.bottom {
        bottom: 5px;
      }

      .sfp-slot {
        position: absolute;
        left: 3px;
        right: 3px;
        top: 5px;
        bottom: 5px;
        background: linear-gradient(180deg, #171b22 0%, #060709 100%);
        border: 1px solid rgba(220,225,230,.10);
        z-index: 1;
      }

      .sfp-inner {
        position: absolute;
        left: 6px;
        right: 6px;
        top: 9px;
        bottom: 9px;
        background: rgba(130,140,155,.16);
        z-index: 2;
      }

      .sfp-latch {
        position: absolute;
        left: 10px;
        right: 10px;
        bottom: 2px;
        height: 4px;
        background: rgba(210,214,220,.48);
        z-index: 4;
      }

      .port.special {
        min-width: calc(var(--udc-port-size) - 2px);
        max-width: calc(var(--udc-port-size) - 2px);
      }

      .port.special .port-num {
        color: var(--udc-special-port-label-color, var(--udc-port-label-color, #646a76));
      }

      .port-num {
        font-size: 7px;
        font-weight: 800;
        line-height: 1;
        margin-top: 1px;
        letter-spacing: 0;
        user-select: none;
        color: var(--udc-port-label-color, #646a76);
        transition: color .15s ease, opacity .15s ease;
      }

      .port.down .port-num {
        color: var(--udc-port-label-color, #4c5260);
        opacity: .6;
      }

      .port.special.down .port-num {
        color: var(--udc-special-port-label-color, var(--udc-port-label-color, #4c5260));
      }

      .port.up .port-num {
        color: var(--udc-port-label-color, #414957);
        opacity: 1;
      }

      .port.special.up .port-num {
        color: var(--udc-special-port-label-color, var(--udc-port-label-color, #414957));
      }

      .port:hover .port-num,
      .port.selected .port-num {
        opacity: 1;
      }

      .port.is-sfp .port-num {
        font-size: 6px;
      }

      .section {
        padding: 12px 14px 14px;
        background: var(--udc-chrome-bg, transparent);
        position: relative;
        z-index: 1;
      }

      .detail-title {
        font-size: calc(0.8rem * var(--udc-font-scale));
        font-weight: 700;
        margin-bottom: 8px;
        color: var(--udc-special-port-label-color, var(--primary-text-color, var(--udc-text)));
      }

      .detail-lag-badge {
        display: inline-block;
        margin-left: 5px;
        padding: 2px 5px;
        border-radius: 3px;
        background: var(--udc-accent);
        color: #fff;
        font-size: calc(.62rem * var(--udc-font-scale));
        line-height: 1.2;
        vertical-align: 1px;
      }

      .network-values {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 16px;
      }

      .network-values .detail-item {
        flex: 1 0 auto;
      }

      .detail-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 6px 10px;
        margin-bottom: 10px;
      }

      .detail-item {
        display: grid;
        gap: 2px;
      }

      .detail-label {
        font-size: calc(0.67rem * var(--udc-font-scale));
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: .06em;
        color: var(--udc-label-color, var(--secondary-text-color, var(--udc-muted)));
      }

      .detail-value {
        font-size: calc(0.85rem * var(--udc-font-scale));
        font-weight: 600;
        color: var(--udc-value-color, var(--primary-text-color, var(--udc-text)));
      }

      .detail-value.online { color: var(--udc-green); }
      .detail-value.offline { color: var(--udc-muted); }
      .detail-value.pending { color: #efb21a; }

      .actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: 8px;
      }

      .action-btn {
        font: inherit;
        font-size: calc(0.8rem * var(--udc-font-scale));
        font-weight: 600;
        padding: 6px 14px;
        border-radius: var(--udc-rsm);
        border: none;
        cursor: pointer;
        transition: opacity .15s, filter .15s;
      }

      .action-btn:hover { opacity: .85; }
      .action-btn:active { filter: brightness(.9); }

      .action-btn.primary {
        background: var(--udc-button-bg, #0090d9);
        color: var(--udc-button-text-color, #fff);
      }

      .action-btn.primary.dimmed {
        opacity: .52;
        filter: saturate(.6) brightness(.9);
      }

      .action-btn.secondary {
        background: var(--udc-button-secondary-bg, var(--udc-surf2));
        border: 1px solid var(--udc-button-border-color, var(--udc-border));
        color: var(--udc-button-secondary-text-color, var(--primary-text-color, var(--udc-text)));
      }

      .muted {
        color: var(--secondary-text-color, var(--udc-muted));
        font-size: calc(0.82rem * var(--udc-font-scale));
      }

      .empty-state,
      .loading-state {
        padding: 24px 18px;
        color: var(--secondary-text-color, var(--udc-muted));
        font-size: calc(0.85rem * var(--udc-font-scale));
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .spinner {
        width: 16px;
        height: 16px;
        border: 2px solid var(--udc-border);
        border-top-color: #0090d9;
        border-radius: 50%;
        animation: spin .7s linear infinite;
        flex-shrink: 0;
      }

      ${themeFont ? `
      ha-card, .chip, .action-btn {
        font-family: var(--ha-font-family-body, var(--primary-font-family, inherit));
      }
      .title, .detail-title {
        font-family: var(--ha-font-family-heading, inherit);
      }` : ""}

      ${fontScale > 1 || themeFont ? `
      .header, .header-actions, .meta-row { flex-wrap: wrap; }
      .header-info { flex-basis: 12em; }
      .header-actions, .chip, .action-btn { max-width: 100%; box-sizing: border-box; }
      .title, .subtitle, .chip, .meta-label, .action-btn {
        white-space: normal;
        overflow-wrap: anywhere;
      }
      .meta-list, .meta-row, .detail-item, .section { min-width: 0; overflow-wrap: anywhere; }
      .detail-grid { grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(7rem * var(--udc-font-scale))), 1fr)); }
      .network-values .detail-item { flex-shrink: 1; }` : ""}

      @keyframes spin {
        to { transform: rotate(360deg); }
      }

      @media (max-width: 420px) {
        .integrated-port-section {
          grid-template-columns: 1fr;
        }

        .frontpanel.integrated-ports {
          border-right: none;
          border-bottom: 1px solid var(--udc-border);
        }

        .ap-layout.has-integrated-ports:not(.compact) {
          grid-template-columns: 1fr;
        }

      }

    </style>`;
  }
  _integratedPortsEnabled(ctx) {
    return isApPortPanelAvailable(ctx?.layout, ctx?.numberedPorts) && this._deviceLayoutMode(ctx) === "combined";
  }
  _deviceLayoutMode(ctx = this._ctx) {
    const supportsLayouts = supportsDeviceLayoutModes(ctx?.layout, ctx?.numberedPorts);
    if (!supportsLayouts) return ctx?.type === "access_point" ? "ap" : "network";
    const configured = String(this._config?.device_layout || "").toLowerCase();
    if (["combined", "network", "ap"].includes(configured)) return configured;
    if (this._config?.integrated_ports === false) return "ap";
    return "combined";
  }
  _renderPortDetail(selected) {
    if (!selected) return `<div class="muted">${this._escapeHtml(this._t("no_ports"))}</div>`;
    const linkUp = this._isPortConnected(selected);
    const linkText = linkUp ? "connected" : "no_link";
    const speedText = getPortSpeedText(this._hass, selected);
    const poeStatus = getPoeStatus(this._hass, selected);
    const hasPoe = !!(selected.poe_switch_entity || selected.poe_power_entity || selected.power_cycle_entity);
    const poeOn = poeStatus.active;
    const poePower = selected.poe_power_entity ? formatState(this._hass, selected.poe_power_entity) : "\u2014";
    const rxVal = selected.rx_entity ? formatState(this._hass, selected.rx_entity) : null;
    const txVal = selected.tx_entity ? formatState(this._hass, selected.tx_entity) : null;
    const portTitle = selected.port_label || (selected.kind === "special" ? selected.label : `${this._t("port_label")} ${selected.label}`);
    return `
      <div class="detail-title">${this._escapeHtml(portTitle)}${selected.lag_group ? ` <span class="detail-lag-badge">LAG \xB7 ${this._escapeHtml(selected.lag_group.name)}</span>` : ""}</div>
      <div class="detail-grid">
        <div class="detail-item">
          <div class="detail-label">${this._escapeHtml(this._t("link_status"))}</div>
          <div class="detail-value ${linkUp ? "online" : "offline"}">
            ${this._escapeHtml(this._translateState(linkText) || (linkUp ? this._t("connected") : this._t("no_link")))}
          </div>
        </div>
        <div class="detail-item">
          <div class="detail-label">${this._escapeHtml(this._t("speed"))}</div>
          <div class="detail-value">${this._escapeHtml(speedText || "\u2014")}</div>
        </div>
        ${hasPoe ? `
        <div class="detail-item">
          <div class="detail-label">${this._escapeHtml(this._t("poe"))}</div>
          <div class="detail-value ${poeOn ? "online" : "offline"}">
            ${this._escapeHtml(poeOn ? this._t("state_on") : this._t("state_off"))}
          </div>
        </div>
        <div class="detail-item">
          <div class="detail-label">${this._escapeHtml(this._t("poe_power"))}</div>
          <div class="detail-value">${this._escapeHtml(poePower || "\u2014")}</div>
        </div>` : ""}
        ${rxVal != null ? `
        <div class="detail-item">
          <div class="detail-label">RX</div>
          <div class="detail-value">${this._escapeHtml(rxVal)}</div>
        </div>` : ""}
        ${txVal != null ? `
        <div class="detail-item">
          <div class="detail-label">TX</div>
          <div class="detail-value">${this._escapeHtml(txVal)}</div>
        </div>` : ""}
      </div>
      <div class="actions">
        ${selected.port_switch_entity ? (() => {
      const enabled = isOn(this._hass, selected.port_switch_entity);
      const confirmDisableAttr = enabled ? ` data-confirm-disable="true" data-port-name="${this._escapeAttr(portTitle)}"` : "";
      return `<button class="action-btn secondary" data-action="toggle-port" data-entity="${this._escapeAttr(selected.port_switch_entity)}"${confirmDisableAttr}>
            ${this._escapeHtml(enabled ? this._t("port_disable") : this._t("port_enable"))}
          </button>`;
    })() : ""}
        ${selected.poe_switch_entity ? `<button class="action-btn primary${poeOn ? "" : " dimmed"}" data-action="toggle-poe" data-entity="${this._escapeAttr(selected.poe_switch_entity)}">
          \u26A1 ${this._escapeHtml(this._t("poe"))}
        </button>` : ""}
        ${selected.power_cycle_entity ? `<button class="action-btn secondary" data-action="power-cycle" data-entity="${this._escapeAttr(selected.power_cycle_entity)}">
          \u21BA ${this._escapeHtml(this._t("power_cycle"))}
        </button>` : ""}
      </div>`;
  }
  _renderIntegratedPortSection(ctx) {
    if (!this._integratedPortsEnabled(ctx) || !ctx?.numberedPorts?.length) return "";
    const { specials, numbered } = this._buildSlotData(ctx);
    const specialPortNumbers = new Set(
      specials.map((slot) => slot?.port).filter((port) => Number.isInteger(port))
    );
    const visibleNumbered = numbered.filter((slot) => !specialPortNumbers.has(slot.port));
    const allSlots = [...specials, ...visibleNumbered];
    if (!allSlots.length) return "";
    const selected = allSlots.find((p) => p.key === this._selectedKey) || (this._config?.dynamic_port_details === true ? null : allSlots[0]) || null;
    const portClientIndex = this._buildPortClientIndex();
    const specialRow = specials.length ? `<div class="special-row">${specials.map((slot) => this._renderPortButton(slot, selected?.key, portClientIndex)).join("")}</div>` : "";
    const rows = this._buildEffectiveRows(ctx, visibleNumbered);
    const layoutRows = rows.map((rowPorts) => {
      const items = rowPorts.map((portNumber) => numbered.find((p) => p.port === portNumber)).filter(Boolean).map((slot) => this._renderPortButton(slot, selected?.key, portClientIndex)).join("");
      return items ? `<div class="port-row" style="--udc-cols: ${Math.max(1, rowPorts.length)};">${items}</div>` : "";
    }).filter(Boolean).join("");
    return `
      <div class="integrated-port-section">
        <div class="frontpanel integrated-ports theme-${this._safeClassToken(ctx?.layout?.theme || "white", "white")}">
          ${this._config?.show_panel_label !== false ? `<div class="panel-label">${this._escapeHtml(this._t("front_panel"))}</div>` : ""}
          ${specialRow}${layoutRows || (!specialRow ? `<div class="muted" style="padding:8px 0">${this._escapeHtml(this._t("no_ports"))}</div>` : "")}
        </div>
        ${selected ? `<div class="section integrated-port-detail">${this._renderPortDetail(selected)}</div>` : ""}
      </div>`;
  }
  _attachPortActionHandlers() {
    this.shadowRoot.querySelectorAll(".port").forEach((btn) => btn.addEventListener("click", () => this._selectKey(btn.dataset.key)));
    this.shadowRoot.querySelector("[data-action='toggle-port']")?.addEventListener("click", (e) => {
      const target = e.currentTarget;
      if (target.dataset.confirmDisable === "true") {
        const portName = target.dataset.portName || this._t("port_label");
        const message = `${this._t("confirm_disable_port_title")}

${this._t("confirm_disable_port_message").replace("{port}", portName)}`;
        if (!window.confirm(message)) return;
      }
      this._toggleEntity(target.dataset.entity);
    });
    this.shadowRoot.querySelector("[data-action='toggle-poe']")?.addEventListener("click", (e) => this._toggleEntity(e.currentTarget.dataset.entity));
    this.shadowRoot.querySelector("[data-action='power-cycle']")?.addEventListener("click", (e) => this._pressButton(e.currentTarget.dataset.entity, "power_cycle"));
    this.shadowRoot.querySelector("[data-action='reboot-device']")?.addEventListener("click", () => this._pressButton(this._ctx?.reboot_entity, "reboot"));
  }
  _renderPanelAndDetail() {
    if (this._ctx?.type === "power_distribution") {
      this._renderPowerCard(this._ctx);
      return;
    }
    if (this._ctx?.type === "ups") {
      this._renderUpsCard(this._ctx);
      return;
    }
    const layoutMode = this._deviceLayoutMode(this._ctx);
    const renderApLayout = layoutMode !== "network" && (this._ctx?.type === "access_point" || this._ctx?.layout?.supportsHybridLayouts);
    if (renderApLayout) {
      this._renderedFittableColumns = this._maxFittableColumns();
      this._syncUptimeRefreshTimer();
      const online = this._isDeviceOnline();
      const compactApView = this._apCompactViewEnabled();
      const showVisualPanel = shouldShowHybridVisualPanel(this._ctx?.layout, this._config);
      const apStatusRaw = this._apStatusRaw(this._ctx?.ap_status_entity);
      const apStatus = this._apStatusState(this._ctx?.ap_status_entity);
      const apStatusClass = apStatusRaw === "connected" ? "online" : apStatusRaw === "disconnected" ? "offline" : "pending";
      const uptime = this._apUptimeState(this._ctx?.uptime_entity);
      const clients = this._wholeNumberState(this._ctx?.clients_entity);
      const apUplink = this._apUplinkText(this._ctx?.ap_uplink);
      const apUplinkTooltip = this._apUplinkTooltip(this._ctx?.ap_uplink);
      const { ledEntity, ledEnabled, ringColor } = this._apLedState();
      const isFiveGBackup = this._ctx?.layout?.frontStyle === "ap-5g-backup";
      const apFrontStyle = this._ctx?.layout?.apFrontStyle || this._ctx?.layout?.frontStyle;
      const isInWallAp = apFrontStyle === "ap-in-wall";
      const isU7Outdoor = apFrontStyle === "ap-u7-outdoor";
      const isDreamMachine = apFrontStyle === "ap-dream-machine";
      const isDreamRouter = apFrontStyle === "ap-dream-router";
      const shapedApStyles = /* @__PURE__ */ new Set([
        "ap-mesh-column",
        "ap-mesh-antenna",
        "ap-ac-mesh",
        "ap-mesh-pro",
        "ap-outdoor-panel",
        "ap-extender",
        "ap-u7-mesh-wall",
        "ap-sector",
        "ap-bridge",
        "ap-device-bridge",
        "ap-device-bridge-iot",
        "ap-device-bridge-pro",
        "ap-device-bridge-sector",
        "ap-building-bridge",
        "ap-e7",
        "ap-e7-audience",
        "ap-basestation",
        "ap-dream-machine",
        "ap-dream-router"
      ]);
      const renderedApStyle = isFiveGBackup || isInWallAp || isU7Outdoor || shapedApStyles.has(apFrontStyle) ? apFrontStyle : "ap-disc";
      const usesApEdgeGlow = !!this._ctx?.layout?.apEdgeGlow;
      const fiveGDisplay = isFiveGBackup ? this._fiveGBackupDisplayData(uptime) : null;
      const headerTitle2 = this._title();
      const headerMetrics2 = compactApView && !this._apCompactHeaderTelemetryEnabled() ? [] : this._headerMetrics();
      const escapedHeaderTitle2 = this._escapeHtml(headerTitle2);
      const escapedSubtitle2 = this._escapeHtml(this._subtitle());
      if (!this._setCardContent(`${this._styles()}
        <ha-card class="ap-card ${compactApView ? "compact" : ""}" style="--udc-card-bg: ${this._cardBgStyle()}; --udc-chrome-bg: ${this._cardChromeBgStyle()}; --ap-ring-color: ${ringColor}; --udc-port-size: ${this._effectivePortSize()}px; --udc-ap-scale: ${this._apScale() / 100}${this._customColorVars()}">
          ${this._renderHeader(`
              ${headerTitle2 ? `<div class="title">${escapedHeaderTitle2}</div>` : ""}
              ${this._config?.show_header !== false ? `<div class="subtitle device-link" data-action="open-device" role="link" tabindex="0">${escapedSubtitle2}</div>` : ""}
              ${this._headerMetricsHTML(headerMetrics2)}`, `
              ${this._ctx?.reboot_entity ? `<button class="chip compact" data-action="reboot-device">\u21BB ${this._escapeHtml(this._t("reboot"))}</button>` : ""}
              ${ledEntity ? `<button class="chip compact" data-action="toggle-led" style="--led-indicator: ${ledEnabled ? ringColor : "#868b93"}"><span class="led-indicator"></span>LED</button>` : ""}`, "header-actions")}

          <div class="ap-layout ${compactApView ? "compact" : ""}${showVisualPanel ? "" : " panel-hidden"}${showVisualPanel && this._integratedPortsEnabled(this._ctx) && this._ctx?.numberedPorts?.length ? " has-integrated-ports" : ""}">
            ${showVisualPanel ? `
            <div class="frontpanel ${renderedApStyle}">
              ${isFiveGBackup ? `
              <div class="ap-device ap-5g-device">
                <div class="ap-5g-face"></div>
                <div class="ap-5g-display">
                  <div class="ap-5g-display-top">5G</div>
                  <div class="ap-5g-bars">${[1, 2, 3, 4, 5].map((bar) => `<span class="${bar <= 4 ? "" : "inactive"}"></span>`).join("")}</div>
                  <div class="ap-5g-uptime">
                    <span>${this._escapeHtml(`${this._t("uptime")}:`)}</span>
                    <span class="ap-5g-uptime-value">${this._escapeHtml(fiveGDisplay.uptime)}</span>
                  </div>
                  <div class="ap-5g-metrics">
                    <div class="ap-5g-metric"><span>CPU</span><div class="ap-5g-meter"><span style="--ap-5g-meter-value: ${this._escapeAttr(`${fiveGDisplay.cpuBar}%`)}"></span></div></div>
                    <div class="ap-5g-metric"><span>RAM</span><div class="ap-5g-meter memory"><span style="--ap-5g-meter-value: ${this._escapeAttr(`${fiveGDisplay.memoryBar}%`)}"></span></div></div>
                  </div>
                </div>
                <div class="ap-5g-label">UniFi 5G</div>
              </div>` : isInWallAp ? `
              <div class="ap-device ap-in-wall-device">
                <div class="ap-in-wall-led ${ledEnabled ? "" : "off"}"></div>
                <div class="ap-in-wall-logo">U</div>
              </div>` : isU7Outdoor ? `
              <div class="ap-device ap-u7-outdoor-device">
                <div class="ap-u7-outdoor-logo">U</div>
                <div class="ap-u7-outdoor-led ${ledEnabled ? "" : "off"}"></div>
              </div>` : isDreamMachine || isDreamRouter ? `
              <div class="ap-device ap-shaped-device ${apFrontStyle}-device${ledEnabled ? "" : " off"}">
                ${isDreamRouter ? `<div class="ap-dream-router-display"></div>` : ""}
              </div>` : shapedApStyles.has(apFrontStyle) ? `
              <div class="ap-device ap-shaped-device ${apFrontStyle}-device${usesApEdgeGlow ? " edge-glow" : ""}${ledEnabled ? "" : " off"}">
                <div class="ap-shaped-logo">U</div>
                <div class="ap-shaped-led ${ledEnabled ? "" : "off"}"></div>
              </div>` : `
              <div class="ap-device">
                <div class="ap-ring ${ledEnabled ? "online" : "off"}">
                  <div class="ap-logo">u</div>
                </div>
              </div>`}
            </div>` : ""}

            <div class="section">
              <div class="detail-grid">
                <div class="detail-item">
                  <div class="detail-label">${this._escapeHtml(this._t("ap_status"))}</div>
                  <div class="detail-value ${apStatusClass}">${this._escapeHtml(apStatus || (online ? this._t("state_connected") : this._t("state_disconnected")))}</div>
                </div>
                ${compactApView ? `
                <div class="detail-item">
                  <div class="detail-label">${this._escapeHtml(this._t("clients"))}</div>
                  <div class="detail-value">${this._escapeHtml(clients)}</div>
                </div>
                <div class="detail-item">
                  <div class="detail-label">${this._escapeHtml(this._t("uptime"))}</div>
                  <div class="detail-value">${this._escapeHtml(uptime)}</div>
                </div>` : `
                <div class="detail-item">
                  <div class="detail-label">${this._escapeHtml(this._t("uptime"))}</div>
                  <div class="detail-value">${this._escapeHtml(uptime)}</div>
                </div>
                <div class="detail-item">
                  <div class="detail-label">${this._escapeHtml(this._t("clients"))}</div>
                  <div class="detail-value">${this._escapeHtml(clients)}</div>
                </div>`}
                ${apUplink ? `
                <div class="detail-item">
                  <div class="detail-label">${this._escapeHtml(this._t("uplink"))}</div>
                  <div class="detail-value" title="${this._escapeAttr(apUplinkTooltip)}">${this._escapeHtml(apUplink)}</div>
                </div>` : ""}
              </div>
            </div>
          </div>

          ${this._renderNetworkMetrics()}
          ${showVisualPanel ? this._renderIntegratedPortSection(this._ctx) : ""}
        </ha-card>`, headerMetrics2)) return;
      this._attachPortActionHandlers();
      this._attachDeviceLinkHandler();
      this.shadowRoot.querySelector("[data-action='toggle-led']")?.addEventListener("click", () => this._toggleEntity(this._ctx?.led_switch_entity));
      return;
    }
    const ctx = this._ctx;
    const slotData = this._buildSlotData(ctx);
    const { specials: allSpecials, numbered: normalizedNumbered } = this._applySpecialPortSelection(
      slotData.specials,
      slotData.numbered
    );
    const allSlots = [...allSpecials, ...normalizedNumbered];
    const selected = allSlots.find((p) => p.key === this._selectedKey) || (this._config?.dynamic_port_details === true ? null : allSlots[0]) || null;
    const connected = this._connectedCount(allSlots);
    const layoutTheme = ctx?.layout?.theme;
    const theme = this._safeClassToken(layoutTheme || "dark", "dark");
    const frontStyle = this._safeClassToken(ctx?.layout?.frontStyle || "single-row", "single-row");
    const showPanel = this._config?.show_panel !== false && !!layoutTheme;
    const specialPortsInUse = new Set(
      allSpecials.map((slot) => slot?.port).filter((port) => Number.isInteger(port))
    );
    const visibleNumbered = normalizedNumbered.filter((slot) => !specialPortsInUse.has(slot.port));
    const reverseFrontpanel = this._rotate180Enabled(ctx);
    const portClientIndex = this._buildPortClientIndex();
    const oddEvenRows = this._shouldUseOddEvenRows(ctx, visibleNumbered);
    const baseRowsRaw = this._buildEffectiveRows(ctx, visibleNumbered);
    const baseRows = oddEvenRows ? this._applyOddEvenRows(baseRowsRaw) : baseRowsRaw;
    const effectiveRows = reverseFrontpanel ? baseRows.map((row) => [...row].reverse()).reverse() : baseRows;
    const renderedSpecials = reverseFrontpanel ? [...allSpecials].reverse() : allSpecials;
    const sideSpecials = /* @__PURE__ */ new Map();
    const topSpecials = [];
    for (const slot of renderedSpecials) {
      const row = slot?.row;
      if (!Number.isInteger(row)) {
        topSpecials.push(slot);
        continue;
      }
      const index = reverseFrontpanel ? effectiveRows.length - 1 - row : row;
      if (index < 0 || index >= effectiveRows.length) {
        topSpecials.push(slot);
        continue;
      }
      if (!sideSpecials.has(index)) sideSpecials.set(index, []);
      sideSpecials.get(index).push(slot);
    }
    const specialRow = topSpecials.length ? `<div class="special-row">${topSpecials.map((s) => this._renderPortButton(s, selected?.key, portClientIndex)).join("")}</div>` : "";
    const layoutRows = effectiveRows.map((rowPorts, rowIndex) => {
      const oddEvenTopRow = oddEvenRows && rowIndex % 2 === 0;
      const items = rowPorts.map((portNumber) => visibleNumbered.find((p) => p.port === portNumber)).filter(Boolean).map((slot) => this._renderPortButton(slot, selected?.key, portClientIndex, oddEvenTopRow)).join("");
      const sideItems = (sideSpecials.get(rowIndex) || []).map((slot) => this._renderPortButton(slot, selected?.key, portClientIndex, oddEvenTopRow)).join("");
      const side = sideItems ? `<div class="port-row-side">${sideItems}</div>` : "";
      const cols = Math.max(1, rowPorts.length);
      return items || side ? `<div class="port-row" style="--udc-cols: ${cols};">${items}${side}</div>` : "";
    }).filter(Boolean);
    const panelRowsHtml = layoutRows.join("");
    const panelPortsHtml = reverseFrontpanel ? `${panelRowsHtml}${specialRow}` : `${specialRow}${panelRowsHtml}`;
    const panelContentHtml = panelPortsHtml || `<div class="muted" style="padding:8px 0">${this._escapeHtml(this._t("no_ports"))}</div>`;
    let detail = `<div class="muted">${this._escapeHtml(this._t("no_ports"))}</div>`;
    if (selected) {
      const linkUp = this._isPortConnected(selected);
      const linkText = linkUp ? "connected" : "no_link";
      const speedText = getPortSpeedText(this._hass, selected);
      const poeStatus = getPoeStatus(this._hass, selected);
      const hasPoe = !!(selected.poe_switch_entity || selected.poe_power_entity || selected.power_cycle_entity);
      const poeOn = poeStatus.active;
      const poePower = selected.poe_power_entity ? formatState(this._hass, selected.poe_power_entity) : "\u2014";
      const rxVal = selected.rx_entity ? formatState(this._hass, selected.rx_entity) : null;
      const txVal = selected.tx_entity ? formatState(this._hass, selected.tx_entity) : null;
      const portTitle = selected.port_label || (selected.kind === "special" ? selected.label : `${this._t("port_label")} ${selected.label}`);
      detail = `
        <div class="detail-title">${this._escapeHtml(portTitle)}${selected.lag_group ? ` <span class="detail-lag-badge">LAG \xB7 ${this._escapeHtml(selected.lag_group.name)}</span>` : ""}</div>
        <div class="detail-grid">
          <div class="detail-item">
            <div class="detail-label">${this._escapeHtml(this._t("link_status"))}</div>
            <div class="detail-value ${linkUp ? "online" : "offline"}">
              ${this._escapeHtml(this._translateState(linkText) || (linkUp ? this._t("connected") : this._t("no_link")))}
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">${this._escapeHtml(this._t("speed"))}</div>
            <div class="detail-value">${this._escapeHtml(speedText || "\u2014")}</div>
          </div>
          ${hasPoe ? `
          <div class="detail-item">
            <div class="detail-label">${this._escapeHtml(this._t("poe"))}</div>
            <div class="detail-value ${poeOn ? "online" : "offline"}">
              ${this._escapeHtml(poeOn ? this._t("state_on") : this._t("state_off"))}
            </div>
          </div>
          <div class="detail-item">
            <div class="detail-label">${this._escapeHtml(this._t("poe_power"))}</div>
            <div class="detail-value">${this._escapeHtml(poePower || "\u2014")}</div>
          </div>` : ""}
          ${rxVal != null ? `
          <div class="detail-item">
            <div class="detail-label">RX</div>
            <div class="detail-value">${this._escapeHtml(rxVal)}</div>
          </div>` : ""}
          ${txVal != null ? `
          <div class="detail-item">
            <div class="detail-label">TX</div>
            <div class="detail-value">${this._escapeHtml(txVal)}</div>
          </div>` : ""}
        </div>
        <div class="actions">
          ${selected.port_switch_entity ? (() => {
        const enabled = isOn(this._hass, selected.port_switch_entity);
        const confirmDisableAttr = enabled ? ` data-confirm-disable="true" data-port-name="${this._escapeAttr(portTitle)}"` : "";
        return `<button class="action-btn secondary" data-action="toggle-port" data-entity="${this._escapeAttr(selected.port_switch_entity)}"${confirmDisableAttr}>
              ${this._escapeHtml(enabled ? this._t("port_disable") : this._t("port_enable"))}
            </button>`;
      })() : ""}
          ${selected.poe_switch_entity ? `<button class="action-btn primary${poeOn ? "" : " dimmed"}" data-action="toggle-poe" data-entity="${this._escapeAttr(selected.poe_switch_entity)}">
            \u26A1 ${this._escapeHtml(this._t("poe"))}
          </button>` : ""}
          ${selected.power_cycle_entity ? `<button class="action-btn secondary" data-action="power-cycle" data-entity="${this._escapeAttr(selected.power_cycle_entity)}">
            \u21BA ${this._escapeHtml(this._t("power_cycle"))}
          </button>` : ""}
        </div>`;
    }
    const headerTitle = this._title();
    const headerMetrics = this._headerMetrics();
    const escapedHeaderTitle = this._escapeHtml(headerTitle);
    const escapedSubtitle = this._escapeHtml(this._subtitle());
    if (!this._setCardContent(`${this._styles()}
      <ha-card style="--udc-card-bg: ${this._cardBgStyle()}; --udc-chrome-bg: ${this._cardChromeBgStyle()}; --udc-port-size: ${this._effectivePortSize()}px; --udc-ap-scale: ${this._apScale() / 100}${this._customColorVars()}">
        ${this._renderHeader(`
            ${headerTitle ? `<div class="title">${escapedHeaderTitle}</div>` : ""}
            ${this._config?.show_header !== false ? `<div class="subtitle device-link" data-action="open-device" role="link" tabindex="0">${escapedSubtitle}</div>` : ""}
            ${this._headerMetricsHTML(headerMetrics)}`, `
            ${ctx?.reboot_entity ? `<button class="chip compact" data-action="reboot-device">\u21BB ${this._escapeHtml(this._t("reboot"))}</button>` : ""}
            <div class="chip"><div class="dot"></div>${this._escapeHtml(`${connected}/${allSlots.length}`)}</div>`, "header-actions")}

        <div class="frontpanel ${frontStyle} theme-${theme}${showPanel ? "" : " no-panel-bg"}${reverseFrontpanel ? " rotate180-enabled" : ""}">
          ${this._config?.show_panel_label !== false ? `<div class="panel-label">${this._escapeHtml(this._t("front_panel"))}</div>` : ""}
          ${panelContentHtml}
        </div>

        ${this._renderNetworkMetrics()}
        ${selected || this._config?.dynamic_port_details !== true ? `<div class="section">${detail}</div>` : ""}
      </ha-card>`, headerMetrics)) return;
    this.shadowRoot.querySelectorAll(".port").forEach((btn) => btn.addEventListener("click", () => this._selectKey(btn.dataset.key)));
    this._attachDeviceLinkHandler();
    this.shadowRoot.querySelector("[data-action='toggle-port']")?.addEventListener("click", (e) => {
      const target = e.currentTarget;
      if (target.dataset.confirmDisable === "true") {
        const portName = target.dataset.portName || this._t("port_label");
        const message = `${this._t("confirm_disable_port_title")}

${this._t("confirm_disable_port_message").replace("{port}", portName)}`;
        if (!window.confirm(message)) return;
      }
      this._toggleEntity(target.dataset.entity);
    });
    this.shadowRoot.querySelector("[data-action='toggle-poe']")?.addEventListener("click", (e) => this._toggleEntity(e.currentTarget.dataset.entity));
    this.shadowRoot.querySelector("[data-action='power-cycle']")?.addEventListener("click", (e) => this._pressButton(e.currentTarget.dataset.entity, "power_cycle"));
    this.shadowRoot.querySelector("[data-action='reboot-device']")?.addEventListener("click", () => this._pressButton(this._ctx?.reboot_entity, "reboot"));
  }
  _renderHeader(info, actions, actionsClass = "header-actions") {
    info = info.trim();
    actions = this._config?.show_header_button !== false ? actions.trim() : "";
    if (!info.replace('<div class="meta-list" hidden></div>', "").trim() && !actions) return "";
    return `<div class="header">${info ? `<div class="header-info">${info}</div>` : ""}${actions ? `<div class="${actionsClass}">${actions}</div>` : ""}</div>`;
  }
  _setCardContent(html, headerMetrics = null) {
    if (html === this._renderedHTML) return false;
    const layoutHTML = headerMetrics === null ? null : html.replace(this._headerMetricsHTML(headerMetrics), "");
    if (layoutHTML !== null && layoutHTML === this._renderedLayoutHTML && this._updateHeaderMetrics(headerMetrics)) {
      this._renderedHTML = html;
      return false;
    }
    this.shadowRoot.innerHTML = html;
    this._renderedLayoutHTML = layoutHTML;
    this._renderedHTML = html;
    return true;
  }
  _render() {
    const title = this._title();
    const escapedTitle = this._escapeHtml(title);
    const escapedSubtitle = this._escapeHtml(this._subtitle());
    if (!this._config?.device_id) {
      if (!this._setCardContent(`${this._styles()}
        <ha-card style="--udc-card-bg: ${this._cardBgStyle()}; --udc-port-size: ${this._effectivePortSize()}px; --udc-ap-scale: ${this._apScale() / 100}${this._customColorVars()}">
          <div class="header">
            <div class="header-info">
              ${title ? `<div class="title">${escapedTitle}</div>` : ""}
              <div class="subtitle">${escapedSubtitle}</div>
            </div>
          </div>
          <div class="empty-state">${this._escapeHtml(this._t("select_device"))}</div>
        </ha-card>`)) return;
      this._finalizeRender();
      return;
    }
    if (this._loading && !this._ctx) {
      if (!this._setCardContent(`${this._styles()}
        <ha-card style="--udc-card-bg: ${this._cardBgStyle()}; --udc-port-size: ${this._effectivePortSize()}px; --udc-ap-scale: ${this._apScale() / 100}${this._customColorVars()}">
          <div class="header">
            <div class="header-info">
              ${title ? `<div class="title">${escapedTitle}</div>` : ""}
              <div class="subtitle">${escapedSubtitle}</div>
            </div>
          </div>
          <div class="loading-state"><div class="spinner"></div>${this._escapeHtml(this._t("loading"))}</div>
        </ha-card>`)) return;
      this._finalizeRender();
      return;
    }
    if (!this._ctx) {
      if (!this._setCardContent(`${this._styles()}
        <ha-card style="--udc-card-bg: ${this._cardBgStyle()}; --udc-port-size: ${this._effectivePortSize()}px; --udc-ap-scale: ${this._apScale() / 100}${this._customColorVars()}">
          <div class="header">
            <div class="header-info">
              ${title ? `<div class="title">${escapedTitle}</div>` : ""}
              <div class="subtitle">${escapedSubtitle}</div>
            </div>
          </div>
          <div class="empty-state">${this._escapeHtml(this._t("no_data"))}</div>
        </ha-card>`)) return;
      this._finalizeRender();
      return;
    }
    this._renderPanelAndDetail();
    this._finalizeRender();
  }
};
if (!customElements.get("unifi-device-card")) {
  customElements.define("unifi-device-card", UnifiDeviceCard);
}
function getFrontendRegistryItem(collection, key) {
  if (!collection || !key) return null;
  if (typeof collection.get === "function") return collection.get(key) || null;
  if (Array.isArray(collection)) {
    return collection.find((item) => item?.entity_id === key || item?.id === key) || null;
  }
  return collection[key] || null;
}
function getEntitySuggestionDeviceId(hass, entityId) {
  const registryEntity = getFrontendRegistryItem(hass?.entities, entityId) || getFrontendRegistryItem(hass?.entityRegistry, entityId) || getFrontendRegistryItem(hass?.entity_registry, entityId);
  const deviceId = registryEntity?.device_id || null;
  if (!deviceId) return null;
  const devices = hass?.devices || hass?.deviceRegistry || hass?.device_registry;
  if (!devices) return deviceId;
  const registryDevice = getFrontendRegistryItem(devices, deviceId);
  if (isUnifiWlan(registryDevice)) return null;
  if (isUnifiPortOrOutletDevice(registryDevice)) return registryDevice.parent_device_id;
  return registryDevice ? deviceId : null;
}
function getUnifiDeviceCardEntitySuggestion(hass, entityId) {
  const id = String(entityId || "").trim().toLowerCase();
  if (!id || !id.includes(".")) return null;
  const obj = hass?.states?.[entityId];
  const attrs = obj?.attributes || {};
  const friendly = String(attrs.friendly_name || "").toLowerCase();
  const attribution = String(attrs.attribution || "").toLowerCase();
  const hasUnifiHint = id.includes("unifi") || id.includes("ubiquiti") || friendly.includes("unifi") || friendly.includes("ubiquiti") || attribution.includes("unifi") || attribution.includes("ubiquiti");
  const hasUniFiPrefix = /^(sensor|switch|button|binary_sensor|number|select|update|device_tracker)\.unifi_/i.test(id);
  const hasUnifiPortPattern = /(?:^|[_-])(port(?:[_-]\d+)?|link[_-]speed|poe[_-]power|power[_-]cycle)(?:[_-]|$)/i.test(id);
  if (!hasUniFiPrefix && !(hasUnifiHint && hasUnifiPortPattern)) return null;
  const deviceId = getEntitySuggestionDeviceId(hass, entityId);
  if (!deviceId) return null;
  return {
    type: "custom:unifi-device-card",
    config: { type: "custom:unifi-device-card", device_id: deviceId }
  };
}
window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card?.type === "unifi-device-card")) {
  window.customCards.push({
    type: "unifi-device-card",
    name: "UniFi Device Card",
    description: `Lovelace card for UniFi devices (v${VERSION}).`,
    preview: true,
    documentationURL: "https://github.com/bluenazgul/unifi-device-card",
    getEntitySuggestion: getUnifiDeviceCardEntitySuggestion
  });
}
if (!window[DEV_LOG_FLAG]) {
  window[DEV_LOG_FLAG] = true;
  console.log(
    `%cUNIFI-DEVICE-CARD%c v${VERSION}`,
    LOG_STYLES.badge,
    LOG_STYLES.version
  );
}
