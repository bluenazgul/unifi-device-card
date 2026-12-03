import assert from "node:assert/strict";
import { test } from "node:test";

import { classifyDeviceType } from "../src/classify.js";
import { getDeviceContext, getRelevantEntityWarningsForDevice, getUnifiDevices } from "../src/helpers.js";
import {
  buildNormalizedDeviceIdentity,
  findDeviceByMac,
} from "../src/identity.js";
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
    if (message.type === "config/config_entries") {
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
        if (type === "config/config_entries") return [{ entry_id: config_entry_id, domain: "unifi" }];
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

console.log("Child-device registry compatibility checks passed.");
