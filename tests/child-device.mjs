import assert from "node:assert/strict";
import { test } from "node:test";

import { classifyDeviceType } from "../src/classify.js";
import {
  getDeviceContext,
  getRelevantEntityWarningsForDevice,
  getUnifiDevices,
  mergePortsWithLayout,
  mergeSpecialsWithLayout,
} from "../src/helpers.js";
import {
  buildNormalizedDeviceIdentity,
  findDeviceByMac,
} from "../src/identity.js";
import { MODEL_REGISTRY } from "../src/model-registry.js";
import { getUpsEntityDiagnostics } from "../src/ups.js";

const parentId = "unifi-switch-parent";
const child = {
  id: "child-client-or-logical-part",
  parent_device_id: parentId,
  config_entry_id: "unifi-config-entry",
  name: "Child device",
  identifiers: [["unifi", "aa:bb:cc:dd:ee:ff"]],
};

const identity = buildNormalizedDeviceIdentity(child);
assert.equal(identity.parent_device_id, parentId);
assert.equal(identity.is_child_device, true);
assert.equal(
  classifyDeviceType(
    identity,
    { ports: true, port_control: true, poe_power: true },
    [
      {
        entity_id: "switch.child_port_1",
        translation_key: "port_control",
      },
    ],
    child
  ),
  "unknown",
  "Home Assistant child devices must never be classified as standalone UniFi infrastructure"
);

const physicalDevice = {
  id: "physical-unifi-device",
  connections: [["mac", "aa:bb:cc:dd:ee:ff"]],
};

assert.equal(
  findDeviceByMac([child, physicalDevice], "aa:bb:cc:dd:ee:ff")?.id,
  physicalDevice.id,
  "MAC lookup must prefer/return a physical device and skip child devices"
);

for (const [model_id, capabilities] of [
  ["U7PRO", {}],
  ["UDB", { ports: true }],
]) {
  assert.equal(
    classifyDeviceType(
      buildNormalizedDeviceIdentity({
        model_id,
        model: "UniFi Access Point",
        name: "Office Ceiling",
      }),
      capabilities
    ),
    "access_point",
    `${model_id} must be classified from its stable model identifier`
  );
}

const registeredDevice = {
  id: parentId,
  name: "Office switch",
  config_entry_id: child.config_entry_id,
  config_subentry_id: null,
  connections: [["mac", "aa:bb:cc:dd:ee:ff"]],
};
// Future registry responses omit these fields. Getters also catch accidental
// reads while testing identity normalization and both discovery entry points.
for (const field of ["config_entries", "config_entries_subentries", "primary_config_entry"]) {
  Object.defineProperty(registeredDevice, field, {
    get() {
      throw new Error(`Deprecated device-registry field read: ${field}`);
    },
  });
}

const modernIdentity = buildNormalizedDeviceIdentity(registeredDevice);
assert.equal(modernIdentity.config_entry_id, child.config_entry_id);
assert.equal(modernIdentity.config_subentry_id, null);

const otherDevice = {
  id: "other-integration-device",
  name: "Other device",
  config_entry_id: "other-config-entry",
};
const legacyDevice = {
  id: "legacy-only-device",
  name: "Legacy switch",
  config_entries: [child.config_entry_id],
};
const registryEntities = [registeredDevice, child, otherDevice, legacyDevice].map((device) => ({
  device_id: device.id,
  entity_id: `switch.${device.id.replaceAll("-", "_")}_port_1`,
  translation_key: "port_control",
}));
const hass = {
  states: {},
  async callWS(message) {
    if (message.type === "config/device_registry/list") {
      return [registeredDevice, child, otherDevice, legacyDevice];
    }
    if (message.type === "config/entity_registry/list") return registryEntities;
    if (message.type === "config_entries/get") {
      return [
        { entry_id: child.config_entry_id, domain: "unifi" },
        { entry_id: otherDevice.config_entry_id, domain: "other" },
      ];
    }
    throw new Error(`Unexpected WS call: ${message.type}`);
  },
};

assert.deepEqual(
  (await getUnifiDevices(hass)).map((device) => device.id),
  [parentId],
  "editor discovery must use config_entry_id without including children, unrelated devices, or legacy-only matches"
);
const context = await getDeviceContext(hass, parentId);
assert.equal(context?.type, "switch");
assert.equal(context?.identity.config_entry_id, child.config_entry_id);
assert.equal(await getDeviceContext(hass, child.id), null);
assert.equal(await getDeviceContext(hass, legacyDevice.id), null);

test("#330: parent, child, and mixed registry entries retain their hardware associations", async () => {
  const mac = registeredDevice.connections[0][1];
  const config_entry_id = registeredDevice.config_entry_id;
  const hardware = { ...registeredDevice, model_id: "US8P60" };
  const pduMac = "aa:bb:cc:dd:ee:01";
  const pdu = { id: "pdu", config_entry_id, model_id: "USPPDUP", connections: [["mac", pduMac]] };
  const port = {
    id: "port-device", parent_device_id: hardware.id, config_entry_id,
    identifiers: [["unifi", `port-${mac}_5`]], name: "Office uplink",
  };
  const outlet = {
    id: "outlet-device", parent_device_id: pdu.id, config_entry_id,
    identifiers: [["unifi", `outlet-${pduMac}_2`]], name: "NAS",
  };
  const unrelated = {
    id: "unrelated-child", parent_device_id: hardware.id, config_entry_id,
    identifiers: [["unifi", "firewall_policy-office"]], name: "Firewall policy",
  };

  for (const layout of ["parent", "child", "mixed"]) {
    const portDeviceId = layout === "parent" ? hardware.id : port.id;
    const outletDeviceId = layout === "parent" ? pdu.id : outlet.id;
    const devices = layout === "parent" ? [hardware, pdu] : [hardware, pdu, port, outlet, unrelated];
    const entities = [
      { entity_id: "sensor.verbindungsgeschwindigkeit", unique_id: `port_link_speed-${mac}_5`, device_id: portDeviceId },
      { entity_id: "switch.poe_relay", unique_id: `poe-${mac}_5`, device_id: portDeviceId },
      { entity_id: "button.aus_und_wieder_einschalten", unique_id: `power_cycle-${mac}_5`, device_id: portDeviceId },
      { entity_id: "switch.ethernet", unique_id: `port-${mac}_5`, disabled_by: "user", device_id: portDeviceId },
      { entity_id: "sensor.portwatt", unique_id: `poe_power-${mac}_5`, hidden_by: "user", device_id: portDeviceId },
      { entity_id: "sensor.other_link", unique_id: `port_link_speed-${mac}_1`,
        device_id: layout === "child" ? unrelated.id : hardware.id },
      { entity_id: "button.device_restart", unique_id: `device_restart-${mac}`, device_id: hardware.id },
      { entity_id: "switch.nas", unique_id: `outlet-${pduMac}_2`, device_id: outletDeviceId,
        original_name: layout === "parent" ? "NAS" : null },
      { entity_id: "sensor.nas_ac", unique_id: `outlet_power-${pduMac}_2`, hidden_by: "user", device_id: outletDeviceId },
    ].map((entity) => ({ platform: "unifi", config_entry_id, ...entity }));
    const registry = {
      states: { "switch.nas": { state: "on" } },
      async callWS({ type }) {
        if (type === "config/device_registry/list") return devices;
        if (type === "config/entity_registry/list") return entities;
        if (type === "config_entries/get") return [{ entry_id: config_entry_id, domain: "unifi" }];
        throw new Error(`Unexpected WS call: ${type}`);
      },
    };
    const found = await getUnifiDevices(registry);
    assert.deepEqual(found.map((device) => device.id), [pdu.id, hardware.id], layout);
    const switchContext = await getDeviceContext(registry, hardware.id);
    assert.deepEqual(switchContext.numberedPorts.map((row) => row.port), layout === "child" ? [5] : [1, 5]);
    assert.equal(switchContext.reboot_entity, "button.device_restart");
    const mainPort = switchContext.numberedPorts.find((row) => row.port === 5);
    assert.equal(mainPort.speed_entity, "sensor.verbindungsgeschwindigkeit");
    assert.equal(mainPort.poe_switch_entity, "switch.poe_relay");
    assert.equal(mainPort.power_cycle_entity, "button.aus_und_wieder_einschalten");
    assert.equal(mainPort.port_switch_entity, null);
    assert.equal(mainPort.poe_power_entity, null);
    assert.equal(mainPort.port_label, layout === "parent" ? null : "Office uplink");
    const warnings = await getRelevantEntityWarningsForDevice(registry, hardware.id);
    assert.deepEqual(warnings.disabled.port_switch, ["switch.ethernet"]);
    assert.deepEqual(warnings.hidden.poe_power, ["sensor.portwatt"]);
    assert.equal(await getDeviceContext(registry, port.id), null);

    const pduContext = await getDeviceContext(registry, pdu.id);
    assert.deepEqual(pduContext.outlet_entities, [
      { index: 2, entity_id: "switch.nas", power_entity: "sensor.nas_ac", label: "NAS" },
    ]);
    assert.deepEqual(getUpsEntityDiagnostics(pduContext, registry, false), [
      { key: "ups_outlet_power", label: "NAS", status: "unavailable" },
    ]);
  }
});

function portRegistry(device, portKeys, onChildDevices) {
  const mac = device.connections[0][1];
  const children = portKeys.map((key) => ({
    id: `child-${key}`,
    parent_device_id: device.id,
    config_entry_id: device.config_entry_id,
    identifiers: [["unifi", `port-${mac}_${key}`]],
    name: `Port ${key}`,
  }));
  const entities = portKeys.map((key, index) => ({
    device_id: onChildDevices ? children[index].id : device.id,
    config_entry_id: device.config_entry_id,
    platform: "unifi",
    entity_id: `sensor.link_${index}`,
    unique_id: `port_link_speed-${mac}_${key}`,
    translation_key: "port_link_speed",
  }));
  return {
    states: {},
    async callWS({ type }) {
      if (type === "config/device_registry/list") return onChildDevices ? [device, ...children] : [device];
      if (type === "config/entity_registry/list") return entities;
      if (type === "config_entries/get") return [{ entry_id: device.config_entry_id, domain: "unifi" }];
      throw new Error(`Unexpected WS call: ${type}`);
    },
  };
}

for (const kind of ["gateway", "switch", "access_point"]) {
  test(`#330: ${kind} models retain indexed ports in both HA registry layouts`, async () => {
    const models = Object.entries(MODEL_REGISTRY).filter(([, model]) => model.kind === kind);
    for (const [model_id, model] of models) {
      const device = { ...registeredDevice, model_id };
      const ports = new Set([...model.rows.flat(), ...model.specialSlots.map((slot) => slot.apiPort ?? slot.port)]);
      ports.delete(null);
      ports.delete(undefined);
      const portKeys = ports.size ? [...ports] : model.supportsApPortPanel ? [1, 2] : [1];
      const expectedEntities = portKeys.map((_, index) => `sensor.link_${index}`).sort();
      for (const onChildDevices of [false, true]) {
        const registry = portRegistry(device, portKeys, onChildDevices);
        const context = await getDeviceContext(registry, device.id);
        assert.equal(context?.type, kind, model_id);
        assert.deepEqual(context.numberedPorts.map((port) => port.speed_entity).sort(), expectedEntities,
          `${model_id} should retain all discovered link sensors`);
        const slots = mergeSpecialsWithLayout(context.layout, context.specialPorts, context.numberedPorts);
        for (const slot of model.specialSlots) {
          const index = portKeys.indexOf(slot.apiPort ?? slot.port);
          if (index < 0) continue;
          assert.equal(slots.find(({ key }) => key === slot.key)?.speed_entity, `sensor.link_${index}`,
            `${model_id} should bind ${slot.key} to the correct link sensor`);
        }
        if (model_id === "UDW") {
          const numbered = mergePortsWithLayout(context.layout, context.numberedPorts);
          assert.deepEqual(numbered.map((port) => port.port), model.rows.flat());
          assert.equal(numbered.length + slots.length, model.portCount);
          const configured = await getDeviceContext(registry, device.id, { ports_per_row: 4 });
          assert.deepEqual(configured.layout.rows, [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]);
        }
      }
    }
  });
}

test("#330: Security Gateways bind interface names to their physical ports", async () => {
  for (const [model_id, portKeys, lanIndex, wanIndex] of [
    ["UGW3", ["eth0", "eth1", "eth2"], 1, 0],
    ["UGW4", ["eth0", "eth1", "eth2", "eth3"], 0, 2],
  ]) {
    const device = { ...registeredDevice, model_id };
    for (const onChildDevices of [false, true]) {
      const context = await getDeviceContext(portRegistry(device, portKeys, onChildDevices), device.id);
      const numbered = mergePortsWithLayout(context.layout, context.numberedPorts);
      const specials = mergeSpecialsWithLayout(context.layout, context.specialPorts, context.numberedPorts);
      assert.equal(numbered[0].speed_entity, `sensor.link_${lanIndex}`, model_id);
      assert.equal(specials.find(({ key }) => key === "wan").speed_entity, `sensor.link_${wanIndex}`, model_id);
    }
  }
});

test("Dream Router 5G Max binds both WAN interfaces in old and new HA registries", async () => {
  const device = { ...registeredDevice, model: "UDMA6B9" };
  const interfaces = ["eth0", "eth1", "eth2", "eth3", "eth4"];
  for (const onChildDevices of [false, true]) {
    const registry = portRegistry(device, interfaces, onChildDevices);
    const context = await getDeviceContext(registry, device.id);
    assert.equal(context.layout.modelKey, "UDR5GMAX");
    assert.deepEqual(context.layout.rows, [[1, 2, 3]]);
    const slots = mergeSpecialsWithLayout(context.layout, context.specialPorts, context.numberedPorts);
    assert.deepEqual(slots.map(({ key, port, media, speed_entity }) => [key, port, media, speed_entity]), [
      ["wan", 4, "rj45", "sensor.link_3"],
      ["sfp_1", 5, "sfp_plus", "sensor.link_4"],
    ]);
  }
});

test("EF-Core binds each optical cage to its controller index without duplicating ports", async () => {
  const device = { ...registeredDevice, model: "UDMEA4B" };
  const portKeys = [...Array.from({ length: 15 }, (_, index) => index + 1), 19, 23, 27, 31];
  for (const onChildDevices of [false, true]) {
    const registry = portRegistry(device, portKeys, onChildDevices);
    const context = await getDeviceContext(registry, device.id);
    const numbered = mergePortsWithLayout(context.layout, context.numberedPorts);
    const specials = mergeSpecialsWithLayout(context.layout, context.specialPorts, context.numberedPorts);
    assert.deepEqual(numbered.map(({ port }) => port), [1, 2, 3, 4, 5, 6, 7, 8, 10]);
    assert.deepEqual(specials.filter(({ media }) => media === "qsfp28").map(({ key, port, speed_entity }) =>
      [key, port, speed_entity]), [
      ["qsfp28_1", 15, "sensor.link_14"],
      ["qsfp28_2", 16, "sensor.link_15"],
      ["wan3", 17, "sensor.link_16"],
      ["qsfp28_4", 18, "sensor.link_17"],
    ]);
    assert.equal(numbered.length + specials.length, 18);
  }
});

console.log("Child-device registry compatibility checks passed.");

test("UniFi WLAN services with client counts are not physical access points", async () => {
  const wlan = {
    id: "guest", name: "Guest", name_by_user: "Office AP", model: "UniFi WLAN",
    manufacturer: "Ubiquiti Networks", entry_type: "service", config_entry_id: "network",
  };
  const ap = {
    id: "ap", name: "Guest WLAN", model_id: "U7PRO", config_entry_id: "network",
  };
  const lists = {
    "config/device_registry/list": [wlan, ap],
    "config/entity_registry/list": [
      { device_id: wlan.id, entity_id: "sensor.guest_clients", translation_key: "wlan_clients" },
      { device_id: ap.id, entity_id: "sensor.ap_clients", translation_key: "device_clients" },
    ],
    "config_entries/get": [{ entry_id: "network", domain: "unifi" }],
  };
  const hass = { states: {}, callWS: async ({ type }) => lists[type] };
  assert.deepEqual((await getUnifiDevices(hass)).map((device) => device.id), [ap.id]);
  assert.equal(await getDeviceContext(hass, wlan.id), null);
  assert.equal((await getDeviceContext(hass, ap.id)).type, "access_point");
  assert.equal(classifyDeviceType(buildNormalizedDeviceIdentity(wlan), { ap_stats: true }), "unknown");
});
