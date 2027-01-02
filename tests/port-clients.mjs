import assert from "node:assert/strict";
import { test } from "node:test";

import { buildPortClientIndex, getPortClients, hasPortClientChanges } from "../src/port-clients.js";

const mac = "aa:bb:cc:dd:ee:ff";
const ctx = { identity: { primary_mac: mac }, name: "Office", model: "USW48P" };
const slot = { port: 2, speed_entity: "sensor.office_speed" };
const tracker = (name) => ({
  state: "home",
  attributes: { sw_mac: mac, switch_port: 2, friendly_name: name },
});

test("port tooltips merge sensor and tracker names without summing overlapping counts", () => {
  const hass = { states: {
    "sensor.office_speed": {
      state: "1 Gbps",
      attributes: { client_count: 12, clients: ["Laptop", { hostname: "Desk" }] },
    },
    "device_tracker.laptop": tracker("Laptop"),
    "device_tracker.phone": tracker("Phone"),
    "sensor.office_port_2_clients": { state: "4", attributes: { parent_mac: mac } },
  } };
  const { byPort } = buildPortClientIndex(hass, ctx);
  assert.equal(byPort.get(2).count, 4);
  assert.deepEqual(getPortClients(hass, slot, byPort), { count: 12, names: ["Laptop", "Desk", "Phone"] });
});

test("large lists keep the total when only eight names fit", () => {
  const clients = Array.from({ length: 10 }, (_, i) => ({ display_name: `Host ${i}` }));
  const hass = { states: { "sensor.office_speed": { attributes: { clients } } } };
  const info = getPortClients(hass, slot);
  assert.equal(info.count, 10);
  assert.deepEqual(info.names, clients.slice(0, 8).map((client) => client.display_name));
});

test("tracker labels prefer HA formatting and fall back to friendly names and entity IDs", () => {
  const states = {
    "device_tracker.a": tracker("Laptop"),
    "device_tracker.b": tracker("Printer"),
    "device_tracker.desk_phone": tracker(""),
  };
  const hass = { states, formatEntityName(obj) {
    if (obj === states["device_tracker.b"]) throw new Error("Missing registry entry");
    return obj === states["device_tracker.a"] ? "Office laptop" : "";
  } };
  const { byPort } = buildPortClientIndex(hass, ctx);
  assert.deepEqual([...byPort.get(2).names], ["Office laptop", "Printer", "desk phone"]);
});

test("a missing device MAC disables external tracking and preserves local sensor data", () => {
  const hass = { states: {
    "device_tracker.mobile": tracker("Mobile"),
    "sensor.office_speed": { attributes: { hosts: ["Desk"] } },
  } };
  const { byPort, clientStates } = buildPortClientIndex(hass, {});
  assert.equal(byPort.size, 0);
  assert.equal(hasPortClientChanges(clientStates, hass.states, {}), false);
  assert.deepEqual(getPortClients(hass, slot, byPort), { count: 1, names: ["Desk"] });
});
