import assert from "node:assert/strict";
import { test } from "node:test";

import { classifyDeviceType } from "../src/classify.js";
import {
  getDefaultPort,
  getDeviceContext,
  mergePortsWithLayout,
  mergeSpecialsWithLayout,
} from "../src/helpers.js";
import {
  getDeviceLayout,
  getFakeDevices,
  inferPortCountFromModel,
  MODEL_ALIASES,
  MODEL_REGISTRY,
  resolveExactModelKey,
  resolveModelKey,
  validateModelRegistry,
} from "../src/model-registry.js";

test("all registered models have valid layouts and resolve to their own key", () => {
  assert.deepEqual(validateModelRegistry().filter(({ issues }) => issues.length), []);
  for (const key of Object.keys(MODEL_REGISTRY)) {
    assert.equal(resolveExactModelKey({ model_id: key }), key);
    assert.equal(resolveModelKey({ model_id: key }), key);
  }
});

test("every alias resolves directly to a registered model in either HA model field", () => {
  for (const [alias, target] of Object.entries(MODEL_ALIASES)) {
    assert.ok(!Object.hasOwn(MODEL_REGISTRY, alias), `${alias} shadows a registered model`);
    assert.ok(Object.hasOwn(MODEL_REGISTRY, target), `${alias} points to ${target}`);
    for (const field of ["model_id", "model"]) {
      const device = { [field]: ` ${alias.toLowerCase()} `, name_by_user: "UDM Pro" };
      const label = `${field}=${alias}`;
      assert.equal(resolveExactModelKey(device), target, label);
      assert.equal(resolveModelKey(device), target, label);
      assert.equal(classifyDeviceType(device, { ports: true }), MODEL_REGISTRY[target].kind, label);
    }
  }
});

test("U7 product names stay distinct from legacy AC controller codes", () => {
  const cases = [
    ["U7LR", "U7LR"], ["U7IW", "U7IW"], ["U7PIW", "U7PROWALL"], ["G7IW", "UAPA6A5"],
    ["UniFi U7-LR", "G7LR"], ["UniFi U7 LR", "G7LR"], ["U7‑LR", "G7LR"],
    ["UniFi U7-IW", "UAPA6A5"], ["UniFi U7 IW", "UAPA6A5"], ["U7‑IW", "UAPA6A5"],
  ];
  for (const [model, key] of cases) {
    assert.equal(resolveModelKey({ model }), key, model);
    assert.equal(resolveExactModelKey({ model }), key, model);
  }
  assert.equal(resolveModelKey({ model_id: "U7IW", model: "U7-IW" }), "U7IW");
  assert.equal(resolveModelKey({ model_id: "G7IW", model: "U7IW" }), "UAPA6A5");
});

test("UniFi Network catalogue codes and product names resolve to the approved layouts", () => {
  // Controller codes from the UniFi Network 11.0.104.0 hardware and product catalogues.
  const models = [
    ["UDMEA4B", "EF-Core", "Enterprise Firewall Core", "gateway", 18],
    ["UDMEA4C", "UDM-Beast", "UDM Beast", "gateway", 14],
    ["UXGENT", "UXG-Enterprise", "Gateway Enterprise", "gateway", 6],
    ["UXGA6AA", "UXG-Fiber", "Gateway Fiber", "gateway", 7],
    ["USWF07D", "ECS-Core", "Enterprise Campus Switch Core", "switch", 32],
    ["USWF003", "USW-Pro-XG-Aggregation", "USW Pro XG Aggregation", "switch", 32],
    ["USWF005", "ECS-24S", "ECS 24S", "switch", 30],
    ["USWF007", "ECS-48S", "ECS 48S", "switch", 54],
    ["USWF004", "ECS-24S-PoE", "ECS 24S PoE", "switch", 30],
    ["USWF006", "ECS-48S-PoE", "ECS 48S PoE", "switch", 54],
    ["USWF067", "ECS-24-PoE", "ECS 24 PoE", "switch", 26],
    ["USWF069", "ECS-48-PoE", "ECS 48 PoE", "switch", 52],
    ["USWF066", "ECS-Aggregation", "ECS Aggregation", "switch", 54],
    ["USWF001", "EAV-XG-24-PoE", "Enterprise Audio/Video XG 24 PoE", "switch", 28],
    ["USWF002", "EAV-Fiber", "Enterprise Audio/Video Fiber", "switch", 22],
    ["USWED99", "USW-LR-Switch-8-PoE", "Long-Range Switch 8 PoE", "switch", 10],
    ["USLP8P", "USW-Pro-8-PoE", "USW Pro 8 PoE", "switch", 10],
    ["UAPA6BE", "U7-Industrial", "U7 Industrial", "access_point", 0],
    ["UAPA6BF", "U7-Mesh-Wall", "U7 Mesh Wall", "access_point", 0],
    ["UAPA6BC", "E7-Campus-Indoor", "E7 Campus Indoor", "access_point", 0],
    ["UAPA6AF", "E7-Audience-Indoor", "E7 Audience Indoor", "access_point", 0],
    ["UAPA6B3", "U7-LR", "U7 LR", "access_point", 0],
    ["UAPA6A5", "U7-IW", "U7 In-Wall", "access_point", 3],
    ["UAPL6", "U6+", "U6+", "access_point", 0],
    ["U7LR", "UAP-AC-LR", "UAP AC LR", "access_point", 0],
    ["U7IW", "UAP-AC-IW", "UAP AC In-Wall", "access_point", 3],
  ];

  for (const [code, product, displayModel, kind, portCount] of models) {
    for (const device of [{ model: code }, { model_id: code, model: product }, { model: product }]) {
      const layout = getDeviceLayout(device);
      assert.deepEqual([layout.displayModel, layout.kind, layout.portCount], [displayModel, kind, portCount], JSON.stringify(device));
      assert.equal(classifyDeviceType(device, {}, [], device), kind, JSON.stringify(device));
    }
  }
});

test("updated optical layouts preserve media, PoE capability and saved aggregation keys", () => {
  const eav = getDeviceLayout({ model: "USWF001" });
  assert.deepEqual(eav.specialSlots.map(({ port, media }) => [port, media]),
    [[25, "qsfp28"], [26, "qsfp28"], [27, "qsfp28"], [28, "qsfp28"]]);
  assert.deepEqual(eav.poePortRange, [1, 24]);

  const campus = getDeviceLayout({ model: "USWF005" });
  assert.equal(campus.poePortRange, undefined);
  assert.deepEqual(campus.specialSlots.map(({ media }) => media),
    ["sfp28", "sfp28", "sfp28", "sfp28", "qsfp28", "qsfp28"]);

  const aggregation = getDeviceLayout({ model: "USWF066" });
  assert.equal(aggregation.specialSlots.find(({ key }) => key === "sfp_28")?.port, 28);
  assert.equal(aggregation.specialSlots.find(({ key }) => key === "sfp28_1")?.port, 29);
  assert.equal(aggregation.specialSlots.find(({ key }) => key === "qsfp28_6")?.port, 54);
});

for (const identifier of ["UX7", "UDMA69", "UDMA69B", "UniFi Express 7"]) {
  for (const field of ["model", "model_id"]) {
    const express7 = {
      model: "UniFi Gateway", model_id: null, hw_version: "24", name: "Gateway 24",
      [field]: identifier,
    };
    assert.equal(resolveModelKey(express7), "UX7", `${field}=${identifier} must select Express 7`);
    assert.equal(classifyDeviceType(express7, { ports: true, ap_stats: true }), "gateway");
    assert.equal(inferPortCountFromModel(express7), 2, "hardware aliases must take precedence over digits in names");
    const layout = getDeviceLayout(express7, [{ port: 1 }, { port: 2 }, { port: 242 }]);
    assert.equal(layout.modelKey, "UX7");
    assert.equal(layout.displayModel, "UniFi Express 7");
    assert.equal(layout.frontStyle, "gateway-single-row");
    assert.equal(layout.portCount, 2);
    assert.deepEqual(layout.rows, [[1]]);
    assert.deepEqual(layout.specialSlots, [{ key: "wan", label: "10G RJ45 WAN", port: 2, media: "rj45" }]);
  }
}

assert.equal(resolveModelKey({ model_id: "UDMA690" }), null, "unverified model families must not match the aliases");
assert.equal(resolveModelKey({ model_id: "UX", model: "UniFi Express" }), "UX");
assert.equal(getDeviceLayout({ model_id: "UX" }).displayModel, "UniFi Express");

test("Cloud Gateway Fiber identifiers resolve to the Cloud Gateway Fiber layout", () => {
  for (const identifier of ["UDMA6A8", "UCGF"]) {
    for (const field of ["model", "model_id"]) {
      assert.equal(resolveModelKey({ [field]: identifier }), "UCGFIBER");
    }
  }
});

test("controller codes select the right device type with either model field", () => {
  const cases = [
    ["gateway", {
      UDMA6AD: "UCGINDUSTRIAL", UDMA6B9: "UDR5GMAX", UTREA06: "UTR",
      "Dream Machine Pro": "UDMPRO", "Dream Machine Special Edition": "UDMPROSE",
    }],
    ["access_point", {
      "UniFi AP-AC-In Wall": "UAPACIW", "UniFi AP AC In-Wall Pro": "UAPACIWPRO",
      "UAP AC In-Wall": "UAPACIW", "UAP AC In-Wall Pro": "UAPACIWPRO", "UAP-IW-HD": "UAPIWHD",
      "UniFi AP In-Wall HD": "UAPIWHD", UHDIW: "UAPIWHD", U6ENTIW: "U6ENTERPRISEIW",
      "U6 Enterprise In-Wall": "U6ENTERPRISEIW", "U6-IW": "U6IW", "U7-IW": "UAPA6A5",
      "UniFi U7-IW": "UAPA6A5", U7IW: "U7IW", G7IW: "UAPA6A5", U7PIW: "U7PROWALL",
      U2IW: "UAPIW", U2L48: "UAPLR", U2Lv2: "UAPLR", U2S48: "UAP", U2Sv2: "UAP",
      U6MP: "U6MESHPRO", "Access Point U6 Mesh Pro": "U6MESHPRO",
      U7E: "UAPAC", U7Ev2: "UAPAC", U7IWP: "UAPACIWPRO", U7P: "UAPPRO", U7SHD: "UAPSHD",
      "UAP-AC-HD": "UAPHD", "UAP-AC-SHD": "UAPSHD", UAE6: "U6EXTENDER", UAIW6: "U6IW",
      UAPA693: "U7LITE", UAPA697: "E7", UAPA698: "E7CAMPUS", UAPA699: "E7AUDIENCE",
      UAPA69E: "U7MESH", UAPA6A6: "U7PROOUTDOOR", UAPA6AB: "E7AUDIENCE", UAPA6AC: "U7PROXGS",
      UAPA6AE: "U7PROXG", UAPA6BA: "U7PROXGWALL", UDBE802: "UDBPROSECTOR", UDMB: "UAPBEACONHD",
      UFLHD: "UAPFLEXHD", UXSDM: "UWBXG", UXBSDM: "UWBXG",
    }],
    ["switch", {
      UDBA69F: "UDBS", USC8P450: "USWINDUSTRIAL", S224250: "US24P250", "US-24-250W": "US24P250",
      S224500: "US24P500", "US-24-500W": "US24P500", "US-48-G1": "US48",
      S248500: "US48P500", "US-48-500W": "US48P500", S248750: "US48P750", "US-48-750W": "US48P750",
    }],
    ["ups", {
      USWDA23: "USWDA24", USWDA26: "USWDA25", USPDA2C: "USPDA2C", "UPS-2U-Pro-EU": "USPDA2C",
      "UPS-Tower-US": "USWDA24", "UPS-Tower-EU": "USWDA24", "UPS-2U-US": "USWDA25", "UPS-2U-EU": "USWDA25",
    }],
  ];
  for (const [kind, models] of cases) {
    for (const [identifier, key] of Object.entries(models)) {
      for (const field of ["model", "model_id"]) {
        const identity = { [field]: identifier, name_by_user: "Rack Lab", hw_version: "19" };
        assert.equal(getDeviceLayout(identity).modelKey, key, `${field}=${identifier}`);
        assert.equal(classifyDeviceType(identity, { ports: true }), kind, `${field}=${identifier}`);
      }
    }
  }
});

test("ambiguous controller codes use explicit product hints and preserve the legacy defaults", () => {
  assert.equal(resolveModelKey({ model: "UDMA67A" }), "UDM");
  assert.equal(resolveModelKey({ model_id: "UDMA67A", model: "UDMA67A (UDR7)" }), "UDR7");
  assert.equal(resolveModelKey({ model_id: "UDB", name_by_user: "Device Bridge Pro" }), "UDB");
  for (const resolve of [resolveExactModelKey, resolveModelKey]) {
    assert.equal(resolve({ model_id: "UDB", model: "UDB" }), "UDBPRO");
    assert.equal(resolve({ model_id: "UDB", model: "Device Bridge Pro" }), "UDBPRO");
    assert.equal(resolve({ model_id: "UDB", model: "UDB-Pro" }), "UDBPRO");
    assert.equal(resolve({ model_id: "UDB", model: "Device Bridge" }), "UDB");
  }
  assert.equal(resolveModelKey({ model_id: "UDB-Pro", model: "UDB" }), "UDBPRO");
  assert.equal(classifyDeviceType({ model: "UAPUNKNOWN", name: "Device Bridge Switch" }), "access_point");
});

test("Gen1 switches keep their PoE controls and saved optical port keys", () => {
  for (const [identifier, lastPort] of [["S224250", 24], ["S224500", 24], ["S248500", 48], ["S248750", 48]]) {
    const layout = getDeviceLayout({ model: identifier });
    assert.deepEqual(layout.poePortRange, [1, lastPort], identifier);
    const poe = { port: lastPort, poe_switch_entity: "switch.last_port_poe" };
    assert.equal(mergePortsWithLayout(layout, [poe]).at(-1)?.poe_switch_entity, poe.poe_switch_entity);
  }

  const layout = getDeviceLayout({ model: "S248500" });
  assert.deepEqual(layout.specialSlots.map(({ key, port, media }) => [key, port, media]), [
    ["sfp_1", 49, "sfp_plus"], ["sfp_2", 50, "sfp_plus"],
    ["sfp_3", 51, "sfp"], ["sfp_4", 52, "sfp"],
  ]);
  assert.equal(getDefaultPort(layout.specialSlots, layout.specialSlots, "sfp_3", () => false)?.port, 51);
  assert.equal(getDeviceLayout({ model: "US48" }).poePortRange, undefined);

  const industrial = getDeviceLayout({ model: "USC8P450" });
  assert.deepEqual(industrial.rows.flat(), Array.from({ length: 10 }, (_, index) => index + 1));
  assert.deepEqual(industrial.poePortRange, [1, 8]);
  assert.deepEqual(industrial.specialSlots, []);
  const changedKeys = new Set(["UDR5GMAX", "US24P250", "US24P500", "US48", "US48P500", "US48P750", "USWINDUSTRIAL"]);
  assert.ok(validateModelRegistry().filter(({ key }) => changedKeys.has(key)).every(({ issues }) => issues.length === 0));
});

const inWallHd = {
  model_id: "UHDIW",
  model: "UniFi Access Point",
  name: "IW HD",
};

assert.equal(
  resolveModelKey(inWallHd),
  "UAPIWHD",
  "Home Assistant's UHDIW identifier must resolve to the UAP In-Wall HD registry entry"
);

assert.equal(
  classifyDeviceType(inWallHd, { ports: true }),
  "access_point",
  "UHDIW must remain an access point when integrated ports are its only detected capability"
);

assert.deepEqual(
  getDeviceLayout(inWallHd),
  {
    kind: "access_point",
    frontStyle: "ap-in-wall",
    rows: [[1, 2, 3, 4]],
    portCount: 5,
    preserveDeclaredRows: true,
    displayModel: "UAP In-Wall HD",
    theme: "white",
    specialSlots: [{ key: "uplink", label: "Uplink / PoE-In", port: 5, media: "rj45" }],
    poePortRange: [1, 1],
    apUplinkPort: 5,
    supportsIntegratedPorts: true,
    modelKey: "UAPIWHD",
    rj45_odd_even: false,
  },
  "UHDIW must retain the UAP In-Wall HD layout and integrated-port support"
);

const layout = getDeviceLayout(inWallHd);
const discoveredPorts = [1, 2, 3, 4, 5].map((port) => ({
  key: `port-${port}`,
  port,
  label: String(port),
  poe_switch_entity: `switch.iw_hd_data_${port}_poe`,
  poe_power_entity: `sensor.iw_hd_data_${port}_poe_power`,
  power_cycle_entity: `button.iw_hd_data_${port}_power_cycle`,
}));
const mergedPorts = mergePortsWithLayout(layout, discoveredPorts);
const mergedSpecials = mergeSpecialsWithLayout(layout, [], discoveredPorts);

assert.deepEqual(
  mergedPorts.map((port) => port.port),
  [1, 2, 3, 4],
  "Ports 1 through 4 must remain numbered LAN ports"
);
assert.equal(mergedPorts[0].poe_switch_entity, "switch.iw_hd_data_1_poe");
assert.equal(mergedPorts[0].poe_power_entity, "sensor.iw_hd_data_1_poe_power");
for (const port of mergedPorts.slice(1)) {
  assert.equal(port.poe_switch_entity, null, `Port ${port.port} must not expose PoE output controls`);
  assert.equal(port.poe_power_entity, null, `Port ${port.port} must not expose PoE output power`);
}
assert.equal(mergedSpecials.length, 1);
assert.equal(mergedSpecials[0].key, "uplink");
assert.equal(mergedSpecials[0].port, 5);
assert.equal(mergedSpecials[0].label, "Uplink / PoE-In");
assert.equal(mergedSpecials[0].media, "rj45");
assert.equal(mergedSpecials[0].poe_switch_entity, null);
assert.equal(mergedSpecials[0].poe_power_entity, null);
assert.equal(mergedSpecials[0].power_cycle_entity, null);

for (const identifier of ["UGW4", "USG-PRO", "USG-PRO-4", "USG Pro 4"]) {
  const usgPro = {
    model_id: identifier,
    model: "UniFi Security Gateway",
    name: "Gateway",
  };

  assert.equal(
    resolveModelKey(usgPro),
    "UGW4",
    `${identifier} must resolve to the canonical aiounifi UGW4 registry entry`
  );
  assert.equal(classifyDeviceType(usgPro), "gateway");
  assert.equal(
    getDeviceLayout(usgPro).displayModel,
    "USG Pro 4",
    `${identifier} must use the existing six-port USG Pro 4 layout`
  );
}

assert.equal(
  resolveModelKey({ model_id: "S40Lite" }),
  null,
  "The unrelated S40Lite identifier must not resolve to a UniFi Dream Machine"
);

const u7ProXg = { model_id: "UAPA6A9" };

assert.equal(
  resolveModelKey(u7ProXg),
  "U7PROXG",
  "Home Assistant's UAPA6A9 identifier must resolve to the U7 Pro XG registry entry"
);
assert.equal(
  getDeviceLayout(u7ProXg).displayModel,
  "U7 Pro XG",
  "UAPA6A9 must display the U7 Pro XG product name"
);

for (const dreamRouter7 of [
  { model_id: "UDR7" },
  { model_id: "UDMA67A", model: "UDMA67A (UDR7)" },
  { model_id: "UDMA67A", model: "Dream Router 7" },
]) {
  assert.equal(classifyDeviceType(dreamRouter7), "gateway");
  assert.equal(resolveModelKey(dreamRouter7), "UDR7");

  const dreamRouterLayout = getDeviceLayout(dreamRouter7);
  assert.equal(dreamRouterLayout.modelKey, "UDR7");
  assert.equal(dreamRouterLayout.supportsIntegratedWifi, true);
  assert.equal(dreamRouterLayout.supportsIntegratedPorts, true);
  assert.equal(dreamRouterLayout.supportsHybridLayouts, true);
  assert.equal(dreamRouterLayout.apFrontStyle, "ap-dream-router");
  assert.deepEqual(dreamRouterLayout.rows, [[1, 2, 3]]);
}

const dreamMachine = { model_id: "UDMA67A", model: "Dream Machine" };
assert.equal(resolveModelKey(dreamMachine), "UDM");
assert.notEqual(resolveModelKey(dreamMachine), "UDR7");
assert.equal(getDeviceLayout(dreamMachine).displayModel, "Dream Machine");
assert.deepEqual(getDeviceLayout(dreamMachine).rows, [[1, 2, 3, 4]]);
assert.equal(getDeviceLayout(dreamMachine).supportsHybridLayouts, true);
assert.equal(getDeviceLayout(dreamMachine).apFrontStyle, "ap-dream-machine");
assert.notEqual(
  resolveModelKey({ model_id: "UDM67A" }),
  "UDR7",
  "An identifier without an explicit UDR7 product hint must not select the Dream Router 7"
);

const dreamRouter = { model_id: "UDR", model: "Dream Router" };
assert.equal(resolveModelKey(dreamRouter), "UDR");
assert.equal(getDeviceLayout(dreamRouter).displayModel, "Dream Router");
assert.deepEqual(getDeviceLayout(dreamRouter).rows, [[1, 2, 3, 4]]);
assert.equal(getDeviceLayout(dreamRouter).supportsHybridLayouts, true);
assert.equal(getDeviceLayout(dreamRouter).apFrontStyle, "ap-dream-router");

const dreamMachinePro = { model_id: "UDM-Pro", model: "Dream Machine Pro" };
assert.equal(resolveModelKey(dreamMachinePro), "UDMPRO");
assert.equal(getDeviceLayout(dreamMachinePro).displayModel, "UDM Pro");
assert.equal(getDeviceLayout(dreamMachinePro).portCount, 11);
assert.equal(
  resolveModelKey({ model_id: "UDM67A", model: "Dream Machine Pro" }),
  "UDMPRO",
  "The legacy UDM67A identifier must retain the Dream Machine Pro layout"
);
assert.equal(
  resolveModelKey({ model_id: "UDMPRO", name_by_user: "UDR7 lab" }),
  "UDMPRO",
  "A custom name must not override an exact model ID"
);

for (const cableInternet of [
  { model: "UCI" },
  { model_id: "UCI" },
  { model: "UniFi Cable Internet" },
]) {
  const identifier = cableInternet.model_id || cableInternet.model;

  assert.equal(resolveModelKey(cableInternet), "UCI");
  assert.equal(
    classifyDeviceType(cableInternet, { ap_stats: true }),
    "gateway",
    `${identifier} must be classified as a network appliance rather than an access point`
  );
  assert.deepEqual(getDeviceLayout(cableInternet).rows, [[1]]);
  assert.equal(getDeviceLayout(cableInternet).portCount, 1);
  assert.equal(getDeviceLayout(cableInternet).theme, "silver");
  assert.deepEqual(
    getDeviceLayout(cableInternet).specialSlots,
    [],
    `${identifier} must only expose the LAN port reported by the UniFi integration`
  );
}

for (const identifier of ["UDB-S", "UDBS", "Device Bridge Switch"]) {
  const deviceBridgeSwitch = { model_id: identifier };

  assert.equal(
    resolveModelKey(deviceBridgeSwitch),
    "UDBS",
    `${identifier} must resolve to the aiounifi UDB-S model identifier`
  );
  assert.equal(
    classifyDeviceType(deviceBridgeSwitch),
    "switch",
    `${identifier} must be classified as a switch rather than an access point`
  );
  assert.deepEqual(
    getDeviceLayout(deviceBridgeSwitch).rows,
    [[1, 2, 3, 4, 5, 6, 7, 8]],
    `${identifier} must expose the Device Bridge Switch's eight switch ports`
  );
  assert.deepEqual(
    getDeviceLayout(deviceBridgeSwitch).poePortRange,
    [1, 8],
    `${identifier} must expose PoE+ on all eight switch ports`
  );
  assert.deepEqual(
    getDeviceLayout(deviceBridgeSwitch).specialSlots,
    [],
    `${identifier} must not reserve a wired port for its wireless uplink`
  );
}

assert.equal(
  MODEL_REGISTRY.UDBSWITCH,
  MODEL_REGISTRY.UDBS,
  "The legacy fake:UDBSWITCH preview ID must use the corrected UDBS switch model"
);
assert.equal(MODEL_REGISTRY.UDBSWITCH.kind, "switch");
assert.equal(MODEL_REGISTRY.UDBSWITCH.portCount, 8);
const legacyFakeDevice = await getDeviceContext(
  {},
  "fake:UDBSWITCH",
  { fake_device: true }
);
assert.equal(legacyFakeDevice?.type, "switch");
assert.equal(legacyFakeDevice?.layout.portCount, 8);
assert.deepEqual(legacyFakeDevice?.layout.poePortRange, [1, 8]);
assert.equal(
  getFakeDevices().filter((device) => device.id === "fake:UDBS").length,
  1,
  "The legacy alias must not add a duplicate fake-device picker entry"
);

const uswEdgeAliases = {
  USC8P60: "US8P60",
  USC8P150: "US8P150",
  USC8P450: "USWINDUSTRIAL",
  USMINI2: "USMINI",
  USFXG: "USWFLEXXG",
  USWED05: "USWINDUSTRIALED",
  USWED06: "USL16LP",
  USWED08: "USL24P",
  USWED42: "USWPROXG48POE",
  USWED43: "USWPROXG48",
  USWED44: "USWPROXG24POE",
  USWED45: "USWPROXG24",
  USWED72: "USWPROHD24POE",
  USWED73: "USWPROHD24",
  USWED74: "USWWAN",
  USWED75: "USWWANRJ45",
  USWED76: "USWPROXG8POE",
  USWED77: "USWPROXG10POE",
  USL16PB: "USL16P",
  USL8MP: "USWMISSIONCRITICAL",
  USL24B: "USL24",
  USL48B: "USL48",
  USLP24P: "US24PRO",
  USLP48P: "US48PRO",
  USWF004: "ECS24SPOE",
  USWF006: "ECS48SPOE",
  USWF066: "ECSAGGREGATION",
  USWF067: "ECS24POE",
  USWF069: "ECS48POE",
};

for (const [identifier, modelKey] of Object.entries(uswEdgeAliases)) {
  assert.equal(
    resolveModelKey({ model_id: identifier }),
    modelKey,
    `${identifier} must resolve to its marketed UniFi switch registry entry`
  );
  assert.equal(classifyDeviceType({ model_id: identifier }), "switch");
}

const proHd24Poe = getDeviceLayout({ model_id: "USWED72" });
assert.equal(proHd24Poe.displayModel, "USW Pro HD 24 PoE");
assert.deepEqual(proHd24Poe.rows.flat(), Array.from({ length: 24 }, (_, i) => i + 1));
assert.deepEqual(
  proHd24Poe.specialSlots.map((slot) => slot.port),
  [25, 26, 27, 28],
  "USWED72 must expose all four SFP+ ports from the Pro HD 24 PoE layout"
);
assert.deepEqual(proHd24Poe.poePortRange, [1, 24]);

const proHd24 = getDeviceLayout({ model_id: "USWED73" });
assert.equal(proHd24.displayModel, "USW Pro HD 24");
assert.deepEqual(proHd24.specialSlots.map((slot) => slot.port), [25, 26, 27, 28]);
assert.equal(proHd24.poePortRange, undefined);

for (const identifier of ["USWED42", "USWED43", "USWED44", "USWED45"]) {
  const proXg = getDeviceLayout({ model_id: identifier });
  assert.ok(
    proXg.specialSlots.every((slot) => slot.media === "sfp28"),
    `${identifier} uplinks must be identified as SFP28 ports`
  );
}

for (const identifier of ["USWED72", "USWED73", "USWED76", "USWED77"]) {
  const layout = getDeviceLayout({ model_id: identifier });
  assert.ok(
    layout.specialSlots.every((slot) => slot.media === "sfp_plus"),
    `${identifier} uplinks must be identified as SFP+ ports`
  );
}

const uswWan = getDeviceLayout({ model_id: "USWED74" });
assert.deepEqual(uswWan.rows, []);
assert.deepEqual(
  uswWan.specialSlots.map(({ key, port, media }) => ({ key, port, media })),
  [
    { key: "sfp_1", port: 1, media: "sfp_plus" },
    { key: "sfp_2", port: 2, media: "sfp_plus" },
    { key: "wan", port: 3, media: "sfp_plus" },
    { key: "wan2", port: 4, media: "rj45" },
  ],
  "USWED74 must retain its legacy WAN keys while exposing the correct port media"
);
assert.equal(getDefaultPort(uswWan.specialSlots, uswWan.specialSlots, "wan", () => false)?.port, 3);
assert.equal(getDefaultPort(uswWan.specialSlots, uswWan.specialSlots, "wan2", () => false)?.port, 4);

const proXg48 = getDeviceLayout({ model_id: "USWED42" });
assert.equal(getDefaultPort(proXg48.specialSlots, proXg48.specialSlots, "sfp_3", () => false)?.port, 51);

const industrialEdge = getDeviceLayout({ model_id: "USWED05" });
assert.deepEqual(industrialEdge.rows, [Array.from({ length: 10 }, (_, i) => i + 1)]);
assert.deepEqual(industrialEdge.poePortRange, [1, 10]);
assert.deepEqual(industrialEdge.specialSlots, []);

console.log("Model alias compatibility checks passed.");

test("In-Wall port evidence is scoped to the device and requires both jack roles", () => {
  const ap = { model_id: "G7IW" };
  const input = { port: 1, port_label: "PoE In + Data" };
  const output = { port: 3, port_label: "PoE Out + Data", poe_switch_entity: "switch.poe" };
  const layout = getDeviceLayout(ap, [input, output]);
  assert.deepEqual(layout.rows, [[2, 3]]);
  assert.equal(layout.specialSlots[0].port, 1);
  assert.deepEqual(layout.poePortRange, [3, 3]);
  assert.equal(getDeviceLayout(ap, [input]).apUplinkPort, 3);
  assert.equal(getDeviceLayout(ap).apUplinkPort, 3);
  assert.deepEqual(getDeviceLayout(ap).poePortRange, [1, 1]);
});

// Controller codes from unifi.network.model and shortnames in the Ubiquiti fingerprint catalog.
// https://github.com/Ozark-Connect/unifi-ap-compare/blob/dccdb3ec8052b0c44c0f3359e591b3c72c9bcdc1/src/data/fallback.json
test("UniFi model-only registry records distinguish the bridge SKU from its controller code", async () => {
  for (const [model, key] of [
    ["UDB", "UDBPRO"], ["UACCMPOEAF", "UDB"], ["UACCEA03", "UDBIOT"],
    ["U7ENT", "U7PROMAX"], ["U7-Pro-IW", "U7PROWALL"], ["G7LT", "U7LITE"],
    ["E7CI", "E7CAMPUSINDOOR"], ["E7A", "E7AUDIENCE"], ["U5G Max Outdoor", "UMBBE631"],
    ["USW Flex Mini 2.5G", "USWFLEX25G5"], ["USW Flex Mini", "USMINI"],
    ["USM25G5", "USWFLEX25G5"], ["USM25G8P", "USWFLEX25G8POE"],
    ["USPH24P", "USWPROHD24POE"], ["USPXG8P", "USWPROXG8POE"],
  ]) {
    const device = { model, manufacturer: "Ubiquiti", hw_version: "1", name_by_user: "Rack" };
    assert.equal(resolveExactModelKey(device), key, model);
    assert.equal(getDeviceLayout(device).modelKey, key, model);
    const count = MODEL_REGISTRY[key].portCount;
    if (count) assert.equal(inferPortCountFromModel(device), count, model);
  }
  const preview = await getDeviceContext({}, "fake:UDB", { fake_device: true });
  assert.equal(preview.layout.displayModel, "Device Bridge");
});

test("preview labels are unique and legacy IDs still load their shared layouts", async () => {
  const devices = getFakeDevices();
  assert.equal(new Set(devices.map(({ label }) => label)).size, devices.length);
  for (const [oldKey, key] of Object.entries({
    U7IW: "UAPACIW", U7LR: "UAPACLR", U7MSH: "UAPACM", UKPW: "U7OUTDOOR",
    USC8: "US8", USL8LPB: "USL8LP", USL16LPB: "USL16LP", USW24P: "USL24P",
    USW48P: "USL48P", UDRULT: "UCGULTRA", U7ENTERPRISE: "U7PROMAX",
  })) {
    assert.equal(MODEL_REGISTRY[oldKey], MODEL_REGISTRY[key]);
    assert.ok(!devices.some(({ id }) => id === `fake:${oldKey}`));
    assert.ok(devices.some(({ id }) => id === `fake:${key}`));
    const ctx = await getDeviceContext({}, `fake:${oldKey}`, { fake_device: true });
    assert.equal(ctx.layout.displayModel, MODEL_REGISTRY[key].displayModel);
    assert.equal(ctx.layout.portCount, MODEL_REGISTRY[key].portCount);
  }
  assert.equal(getDeviceLayout({ model: "US8P60" }).displayModel, "US 8 60W");
  assert.deepEqual(getDeviceLayout({ model: "US8P60" }).poePortRange, [5, 8]);
  assert.deepEqual(getDeviceLayout({ model: "USI8P" }).poePortRange, [1, 10]);
  assert.deepEqual(getDeviceLayout({ model: "USC8P450" }).poePortRange, [1, 8]);
});
