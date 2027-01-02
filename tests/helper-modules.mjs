import assert from "node:assert/strict";
import { test } from "node:test";

import * as helpers from "../src/helpers.js";
import { loadDeviceContext } from "../src/helpers/device-context.js";
import { loadUnifiDevices } from "../src/helpers/devices.js";
import { getAllData } from "../src/helpers/registry.js";

test("the helper entry point preserves the original loaders and warning alias", () => {
  assert.equal(helpers.getAllData, getAllData);
  assert.equal(helpers.loadDeviceContext, loadDeviceContext);
  assert.equal(helpers.loadUnifiDevices, loadUnifiDevices);
  assert.equal(helpers.getDeviceWarningInfo, helpers.getRelevantEntityWarningsForDevice);
});

test("card, editor and legacy imports share one registry request per list and connection", async () => {
  const calls = [];
  const hass = {
    connection: {},
    states: {},
    async callWS({ type }) {
      calls.push(type);
      return [];
    },
  };
  const [snapshot, editor, card] = await Promise.all([
    helpers.getAllData(hass),
    loadUnifiDevices({ ...hass }),
    loadDeviceContext({ ...hass }, "missing"),
  ]);
  assert.deepEqual(editor.devices, []);
  assert.equal(card.context, null);
  assert.equal(await getAllData({ ...hass }), snapshot);
  const batch = ["config/device_registry/list", "config/entity_registry/list", "config_entries/get"];
  assert.deepEqual(calls.sort(), batch.sort());
  assert.notEqual(await helpers.getAllData({ ...hass, connection: {} }), snapshot);
  assert.deepEqual(calls.sort(), [...batch, ...batch].sort());
});
