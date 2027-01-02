import assert from "node:assert/strict";
import { test } from "node:test";

import { parseHTML } from "linkedom";
import { getFakeDevices } from "../src/model-registry.js";
import { getAllData } from "../src/helpers.js";

// Use a DOM implementation so identity, text updates and retained event
// listeners are checked, rather than only comparing generated HTML strings.
const { window } = parseHTML("<html><body></body></html>");
const elements = window.customElements;
globalThis.__VERSION__ = "test";
globalThis.window = window;
globalThis.document = window.document;
globalThis.Event = window.Event;
globalThis.customElements = elements;
window.customCards = [];
window.__UNIFI_DEVICE_CARD_VERSION_LOGGED__ = true;
window.confirm = () => true;
globalThis.requestAnimationFrame = () => {};
globalThis.HTMLElement = class extends window.HTMLElement {
  attachShadow(options) {
    const root = super.attachShadow(options);
    let prototype = root;
    let innerHTML;
    while (!innerHTML) {
      prototype = Object.getPrototypeOf(prototype);
      innerHTML = Object.getOwnPropertyDescriptor(prototype, "innerHTML");
    }
    root.writes = [];
    Object.defineProperty(root, "innerHTML", {
      get() { return innerHTML.get.call(root); },
      set(html) { root.writes.push(html); innerHTML.set.call(root, html); },
    });
    return root;
  }
};
await import("../src/unifi-device-card.js");
const Card = elements.get("unifi-device-card");
const Editor = elements.get("unifi-device-card-editor");
const flush = () => new Promise(setImmediate);
const mac = "aa:bb:cc:dd:ee:ff";
const state = (value, attributes = {}) => ({ state: String(value), attributes });

async function fixture(model = "UDMPRO", config = {}, childPorts = false, extraEntities = [], portNumbers = [1, 2]) {
  const device = {
    id: "device", name: "Office", model_id: model, model,
    config_entry_id: "unifi", connections: [["mac", mac]],
    ...(typeof model === "object" ? model : {}),
  };
  const devices = [device];
  if (childPorts) {
    for (const port of [1, 2]) {
      devices.push({
        id: `child-${port}`, parent_device_id: device.id, config_entry_id: device.config_entry_id,
        identifiers: [["unifi", `port-${mac}_${port}`]], name: `Port ${port}`,
      });
    }
  }
  const entities = [
    ...portNumbers.flatMap((port) => [
      { entity_id: `sensor.port_${port}_link_speed`, unique_id: `port_link_speed-${mac}_${port}`, translation_key: "port_link_speed" },
      { entity_id: `sensor.port_${port}_rx`, unique_id: `port_rx-${mac}_${port}`, translation_key: "port_bandwidth_rx" },
      { entity_id: `sensor.port_${port}_poe_power`, unique_id: `poe_power-${mac}_${port}`, translation_key: "poe_power" },
      { entity_id: `switch.port_${port}`, unique_id: `port-${mac}_${port}`, translation_key: "port_control" },
    ]),
    { entity_id: "switch.port_1_poe", unique_id: `poe-${mac}_1` },
    { entity_id: "button.port_1_power_cycle", unique_id: `power_cycle-${mac}_1`, translation_key: "power_cycle" },
    { entity_id: "sensor.cpu", unique_id: `cpu_utilization-${mac}`, translation_key: "cpu_utilization" },
    { entity_id: "sensor.cpu_fallback", unique_id: `cpu_usage-${mac}`, translation_key: "cpu_usage" },
    ...["memory_utilization", "cpu_temperature", "temperature"].map((key) => ({
      entity_id: `sensor.${key}`, unique_id: `${key}-${mac}`, translation_key: key,
    })),
    { entity_id: "sensor.diagnostic", unique_id: `diagnostic-${mac}`, translation_key: "diagnostic" },
    { entity_id: "light.led", unique_id: `led-${mac}`, translation_key: "led" },
    { entity_id: "button.reboot", unique_id: `restart-${mac}`, translation_key: "restart" },
  ].map((entity) => {
    const port = childPorts && entity.unique_id.match(/_(\d+)$/)?.[1];
    return { ...entity, platform: "unifi", device_id: port ? `child-${port}` : device.id };
  });
  entities.push(...extraEntities.map((entity) => ({ platform: "unifi", device_id: device.id, ...entity })));
  const states = {
    "sensor.cpu": state(10, { unit_of_measurement: "%" }),
    "sensor.cpu_fallback": state(20, { unit_of_measurement: "%" }),
    "sensor.memory_utilization": state(30, { unit_of_measurement: "%" }),
    "sensor.cpu_temperature": state(45, { unit_of_measurement: "°C" }),
    "sensor.temperature": state(35, { unit_of_measurement: "°C" }),
    "sensor.diagnostic": state(1),
    "sensor.room_temperature": state(20),
    "light.led": state("on"),
    "button.reboot": state("unknown", { friendly_name: "Office Gateway" }),
    "button.port_1_power_cycle": state("unknown"),
    "switch.port_1_poe": state("off"),
    ...Object.fromEntries(portNumbers.flatMap((port) => [
      [`sensor.port_${port}_link_speed`, state("1 Gbps", { unit_of_measurement: "Gbps" })],
      [`sensor.port_${port}_rx`, state(0, { unit_of_measurement: "Mbit/s" })],
      [`sensor.port_${port}_poe_power`, state(0, { unit_of_measurement: "W" })],
      [`switch.port_${port}`, state("on")],
    ])),
  };
  const calls = [];
  const hass = {
    language: "en", states, devices, entities,
    callService: async (...args) => calls.push(args),
    callWS: async ({ type }) => {
      if (type === "config/device_registry/list") return devices;
      if (type === "config/entity_registry/list") return entities;
      if (type === "config_entries/get") return [{ entry_id: "unifi", domain: "unifi" }];
      throw new Error(`Unexpected registry request: ${type}`);
    },
  };
  const card = new Card();
  card.setConfig({ device_id: device.id, ...config });
  card.hass = hass;
  assert.match(card.shadowRoot.innerHTML, /class="loading-state"/, "initial load still has a loading indicator");
  await flush();
  assert.ok(card._ctx);
  assert.equal(card._loading, false);
  return { card, calls, device, entities };
}

function update(card, patch) {
  card.hass = { ...card._hass, states: { ...card._hass.states, ...patch } };
}

function expectRetained(card, action) {
  const before = card.shadowRoot.writes.length;
  const content = card.shadowRoot.querySelector("ha-card");
  action();
  assert.equal(card.shadowRoot.writes.length, before, "unchanged presentation must not replace the DOM");
  assert.equal(card.shadowRoot.querySelector("ha-card"), content, "existing card must survive");
}

function portLinkStatus(card) {
  return Array.from(card.shadowRoot.querySelectorAll(".detail-item"))
    .find((item) => item.querySelector(".detail-label")?.textContent === "Link Status")
    ?.querySelector(".detail-value");
}

test("UPS editor independently controls the management LAN and outlet details", async () => {
  const hass = { language: "en", states: {} };
  for (const { id } of getFakeDevices().filter(({ type }) => type === "ups")) {
    const config = { device_id: id, fake_device: true, dynamic_outlet_details: true };
    const card = new Card();
    card._hass = hass;
    card.setConfig(config);
    await flush();

    const editor = new Editor();
    editor._hass = hass;
    editor._deviceCtx = card._ctx;
    editor._dispatchConfig = (next) => {
      editor._config = next;
      card.setConfig(next);
      editor._render();
    };
    const useConfig = (next) => editor._dispatchConfig(next);
    const toggleLan = (checked) => {
      const input = editor.shadowRoot.getElementById("dynamic_port_details");
      assert.ok(input, `${id} must offer the LAN setting in the editor`);
      input.checked = checked;
      input.dispatchEvent(new window.Event("change"));
    };
    const lanDetails = () => [...card.shadowRoot.querySelectorAll(".detail-title")]
      .some((title) => title.textContent === "Port 1");
    const selectedOutlet = () => card.shadowRoot.querySelector("[data-outlet-key].selected");

    useConfig(config);
    assert.equal(lanDetails(), true);
    toggleLan(true);
    assert.equal(editor._config.dynamic_port_details, true);
    assert.equal(editor._config.dynamic_outlet_details, true);
    assert.equal(lanDetails(), false);
    assert.equal(selectedOutlet(), null);

    const selectLan = () => card.shadowRoot.querySelector(".ups-network-ports .port").click();
    selectLan();
    assert.equal(lanDetails(), true);
    selectLan();
    assert.equal(lanDetails(), false);

    useConfig({ device_id: id, fake_device: true });
    toggleLan(true);
    assert.equal(editor._config.dynamic_outlet_details, false, "changing LAN must preserve static outlets");
    assert.equal(editor.shadowRoot.getElementById("default_outlet").hasAttribute("disabled"), false);

    useConfig({ device_id: id, fake_device: true, dynamic_port_details: true });
    toggleLan(false);
    assert.equal(editor._config.dynamic_outlet_details, true, "changing a legacy setting must preserve dynamic outlets");
    assert.equal(lanDetails(), true);
  }
});

for (const [model, portCount] of [["UDMPRO", 11], ["US8P60", 8]]) {
  test(`#330: ${model} renders and updates links from HA 2026.12 port devices`, async () => {
    const { card, device } = await fixture(model, {}, true);
    const speed = "sensor.port_1_link_speed";
    const portCountChip = () => card.shadowRoot.querySelector(".chip > .dot")?.parentElement.textContent.trim();
    assert.equal(portCountChip(), `2/${portCount}`);
    card._selectKey("port-1");
    assert.equal(portLinkStatus(card)?.textContent.trim(), "Connected");
    update(card, { [speed]: state(0, { unit_of_measurement: "Mbit/s" }) });
    assert.equal(portCountChip(), `1/${portCount}`);
    assert.ok(portLinkStatus(card)?.classList.contains("offline"));

    update(card, { [speed]: state(1000, { friendly_name: "UniFi Office Port 1 link speed" }) });
    const suggestion = window.customCards.find((entry) => entry.type === "unifi-device-card");
    assert.equal(suggestion.getEntitySuggestion(card._hass, speed)?.config.device_id, device.id);
  });
}

test("Campus Switch Core renders every QSFP28 cage on the physical panel", async () => {
  const { card } = await fixture("USWF07D", {}, true);
  const ports = card.shadowRoot.querySelectorAll(".port.media-qsfp28");
  assert.equal(ports.length, 32);
  assert.equal(ports[31].dataset.key, "qsfp28_32");
  assert.equal(card._buildSlotData(card._ctx).specials[0].speed_entity, "sensor.port_1_link_speed");
});

for (const [model, style] of [["UAPA6BC", "ap-e7"], ["UAPA6AF", "ap-e7-audience"]]) {
  test(`${model} renders both E7 Indoor uplinks from their child devices`, async () => {
    const { card } = await fixture(model, {}, true);
    assert.ok(card.shadowRoot.querySelector(`.frontpanel.${style}`));
    const panel = card.shadowRoot.querySelector(".integrated-ports");
    assert.deepEqual(Array.from(panel.querySelectorAll(".port"), (port) => port.dataset.key), ["port-1", "port-2"]);
  });
}

test("U7 Mesh Wall uses the wall-plug face without a wired port panel", async () => {
  const { card } = await fixture("UAPA6BF", {}, true);
  assert.ok(card.shadowRoot.querySelector(".ap-u7-mesh-wall-device"));
  assert.equal(card.shadowRoot.querySelector(".integrated-ports"), null);
});

for (const identifier of ["UDMA69", "UDMA69B"]) {
  for (const field of ["model", "model_id"]) {
    test(`#323: Express 7 with ${field}=${identifier} renders only LAN and WAN`, async () => {
      const { card } = await fixture({
        model: "UniFi Gateway", model_id: null, hw_version: "24", sw_version: "5.2.10.34061",
        [field]: identifier,
      });
      assert.equal(card._ctx.type, "gateway");
      assert.equal(card._ctx.layout.modelKey, "UX7");
      assert.match(card.shadowRoot.querySelector(".subtitle").textContent, /UniFi Express 7/);
      assert.deepEqual(Array.from(card.shadowRoot.querySelectorAll(".port"), (port) => port.dataset.key),
        ["wan", "port-1"]);
      const { numbered, specials } = card._buildSlotData(card._ctx);
      assert.equal(numbered[0].speed_entity, "sensor.port_1_link_speed");
      assert.equal(specials[0].speed_entity, "sensor.port_2_link_speed");
      card.shadowRoot.querySelector('[data-key="wan"]').click();
      assert.equal(card._selectedKey, "wan");
      assert.match(card.shadowRoot.querySelector(".detail-title").textContent, /10G RJ45 WAN/);
    });
  }
}

test("#334: Cloud Gateway Fiber renders its product name and seven ports", async () => {
  const { card } = await fixture({
    model: "UDMA6A8", model_id: "UCGF", hw_version: "19", sw_version: "6.0.19.36569",
  }, {}, true);

  assert.equal(card._ctx.type, "gateway");
  assert.match(card.shadowRoot.querySelector(".subtitle").textContent, /Cloud Gateway Fiber/);
  const portKeys = Array.from(card.shadowRoot.querySelectorAll(".frontpanel .port"), (port) => port.dataset.key);
  assert.deepEqual(portKeys.sort(), ["port-1", "port-2", "port-3", "port-4", "sfp_1", "sfp_2", "wan"]);
});

test("Dream Router 5G Max renders RJ45 WAN, SFP+ WAN, and three LAN ports", async () => {
  const { card } = await fixture({ model: "UDMA6B9", model_id: null }, {}, true);
  assert.equal(card._ctx.type, "gateway");
  const portKeys = Array.from(card.shadowRoot.querySelectorAll(".frontpanel .port"), (port) => port.dataset.key);
  assert.deepEqual(portKeys.sort(), ["port-1", "port-2", "port-3", "sfp_1", "wan"]);
  const opticalPort = card.shadowRoot.querySelector('.frontpanel [data-key="sfp_1"].is-sfp');
  assert.match(opticalPort?.getAttribute("title") ?? "", /SFP\+ WAN/);
});

test("BeaconHD and Device Bridge Switch render their physical device types", async () => {
  const { card: beacon } = await fixture({ model: "UDMB", model_id: null });
  assert.equal(beacon._ctx.type, "access_point");
  assert.ok(beacon.shadowRoot.querySelector(".frontpanel.ap-extender"));

  const { card: bridge } = await fixture({ model: "UDBA69F", model_id: null }, {}, true);
  assert.equal(bridge._ctx.type, "switch");
  assert.equal(bridge.shadowRoot.querySelectorAll(".frontpanel .port").length, 8);
});

for (const model of ["USL8LPB", "USL16LPB", "USW48P", "UDMPRO", "U6IW"]) {
  test(`${model}: selected and non-selected links recover after unavailable speed states`, async () => {
    const { card } = await fixture(model);
    card._selectKey("port-1");
    const status = () => portLinkStatus(card);
    assert.equal(status()?.textContent.trim(), "Connected");

    update(card, { "sensor.port_1_poe_power": state(6.15, { unit_of_measurement: "W" }) });
    update(card, { "sensor.port_1_link_speed": state("unavailable") });
    assert.ok(status().classList.contains("offline"));
    update(card, { "sensor.port_1_link_speed": state(1000, { unit_of_measurement: "Mbit/s" }) });
    assert.ok(status().classList.contains("online"));
    assert.equal(status().textContent.trim(), "Connected");
    assert.equal(card._selectedKey, "port-1");

    const selected = status();
    update(card, { "sensor.port_2_link_speed": state("unavailable") });
    assert.ok(card.shadowRoot.querySelector('[data-key="port-2"] .rj45-led.right.off'));
    update(card, { "sensor.port_2_link_speed": state(1000, { unit_of_measurement: "Mbit/s" }) });
    assert.ok(card.shadowRoot.querySelector('[data-key="port-2"] .rj45-led.right.speed-1000'));
    assert.equal(status().textContent.trim(), selected.textContent.trim());
    assert.equal(card._selectedKey, "port-1");
  });

  for (const reuseHass of [false, true]) {
    test(`#324: ${model} link/PoE updates with reused ${reuseHass ? "hass" : "states"}`, async () => {
      const { card } = await fixture(model);
      card._selectKey("port-1");
      update(card, { "sensor.port_1_link_speed": state("unavailable") });
      const hass = card._hass;
      const led = (port) => card.shadowRoot.querySelector(`[data-key="port-${port}"] .rj45-led.right`);
      const reuse = (patch) => {
        Object.assign(hass.states, patch);
        card.hass = reuseHass ? hass : { ...hass };
      };
      assert.ok(led(1).classList.contains("off"));
      reuse({
        "sensor.port_1_link_speed": state(1000, { unit_of_measurement: "Mbit/s" }),
        "sensor.cpu": state(11, { unit_of_measurement: "%" }),
      });
      assert.ok(led(1).classList.contains("speed-1000"));
      assert.equal(portLinkStatus(card).textContent.trim(), "Connected");
      reuse({ "sensor.port_2_link_speed": state("unavailable") });
      assert.ok(led(2).classList.contains("off"));
      reuse({ "sensor.port_2_link_speed": state(1000, { unit_of_measurement: "Mbit/s" }) });
      assert.ok(led(2).classList.contains("speed-1000"));
      reuse({ "switch.port_1_poe": state("on") });
      assert.ok(card.shadowRoot.querySelector('[data-key="port-1"] .rj45-led.left.orange'));
      reuse({ "switch.port_1_poe": state("off") });
      assert.ok(card.shadowRoot.querySelector('[data-key="port-1"] .rj45-led.left.off'));
      assert.equal(card._selectedKey, "port-1");
      expectRetained(card, () => reuse({ "sensor.diagnostic": state(2) }));
    });
  }
}

test("SFP links recover with reused states and keep idle-link and disconnect behavior", async () => {
  const { card } = await fixture("USL8A");
  const slot = card._buildSlotData(card._ctx).specials.find((port) => port.port === 1);
  card._selectKey(slot.key);
  update(card, {
    "sensor.port_1_link_speed": state(0),
    "sensor.port_1_rx": state(0),
  });
  assert.ok(portLinkStatus(card).classList.contains("offline"));
  const hass = card._hass;
  const reuse = (patch) => { Object.assign(hass.states, patch); card.hass = hass; };
  reuse({ "sensor.port_1_link_speed": state(10000), "sensor.port_1_rx": state(10) });
  assert.ok(portLinkStatus(card).classList.contains("online"));
  reuse({ "sensor.port_1_rx": state(0) });
  assert.ok(portLinkStatus(card).classList.contains("online"), "an observed SFP link stays online while idle");
  reuse({ "sensor.port_1_link_speed": state(0) });
  assert.ok(portLinkStatus(card).classList.contains("offline"), "zero speed clears the sticky SFP link");
  assert.equal(card._selectedKey, slot.key);
});

test("reused state maps preserve telemetry fallback during simultaneous port changes", async () => {
  const { card } = await fixture();
  const hass = card._hass;
  Object.assign(hass.states, {
    "sensor.cpu": state("unavailable"),
    "sensor.port_1_link_speed": state("unavailable"),
  });
  card.hass = hass;
  assert.equal(card._ctx.cpu_utilization_entity, "sensor.cpu_fallback");
  assert.equal(card.shadowRoot.querySelector('[data-metric="cpu_utilization"] .meta-value').textContent, "20.00 %");
  Object.assign(hass.states, {
    "sensor.cpu": state(15, { unit_of_measurement: "%" }),
    "sensor.port_1_link_speed": state(1000, { unit_of_measurement: "Mbit/s" }),
  });
  card.hass = hass;
  assert.equal(card._ctx.cpu_utilization_entity, "sensor.cpu");
  assert.equal(card.shadowRoot.querySelector('[data-metric="cpu_utilization"] .meta-value').textContent, "15.00 %");
});

for (const model of ["UDMSE", "USW48P"]) {
  test(`${model}: PoE LEDs light up and turn off with switch and power updates`, async () => {
    const { card } = await fixture(model, { link_color_1000: "blue" });
    const led = (port) => card.shadowRoot.querySelector(`[data-key="port-${port}"] .rj45-led.left`);
    // Inspect the background declarations that match the rendered LED. These
    // top-level LED rules are ordered from the base style to the state styles.
    const background = (element) => Array.from(card.shadowRoot.querySelector("style").sheet.cssRules)
      .filter((rule) => rule.selectorText?.includes(".rj45-led") && element.matches(rule.selectorText))
      .map((rule) => rule.style.background)
      .filter(Boolean).at(-1);

    assert.ok(led(1).classList.contains("off"));
    update(card, { "switch.port_1_poe": state("on") });
    assert.ok(led(1).classList.contains("orange"), "the PoE switch alone activates the LED");
    assert.match(background(led(1)), /#efb21a/, "active PoE must have its amber background, not the grey base style");
    assert.doesNotMatch(background(led(1)), /var\(/, "link color overrides must not change the PoE color");
    const activeLed = led(1);
    expectRetained(card, () => update(card, { "sensor.cpu": state(11, { unit_of_measurement: "%" }) }));
    assert.equal(led(1), activeLed, "header telemetry retains the active PoE LED");

    update(card, {
      "switch.port_1_poe": state("off"),
      "sensor.cpu": state(12, { unit_of_measurement: "%" }),
    });
    assert.ok(led(1).classList.contains("off"), "PoE updates must not be skipped alongside a header update");
    assert.equal(background(led(1)), "#868b93");

    assert.equal(card._buildSlotData(card._ctx).numbered.find((port) => port.port === 2).poe_switch_entity, null);
    update(card, { "sensor.port_2_poe_power": state("4,5", { unit_of_measurement: "W" }) });
    assert.ok(led(2).classList.contains("orange"), "positive power draw activates PoE without a switch entity");
    assert.match(background(led(2)), /#efb21a/);
    for (const value of [0, "unavailable"]) {
      update(card, { "sensor.port_2_poe_power": state(value, { unit_of_measurement: "W" }) });
      assert.ok(led(2).classList.contains("off"));
      assert.equal(background(led(2)), "#868b93");
    }
  });
}

for (const model of ["UDMPRO", "USW48P"]) {
  test(`${model}: unrelated, hidden and unchanged values preserve the DOM`, async () => {
    const { card } = await fixture(model, { show_telemetry: false });
    expectRetained(card, () => update(card, { "sensor.room_temperature": state(21) }));
    expectRetained(card, () => update(card, { "sensor.diagnostic": state(2) }));
    expectRetained(card, () => update(card, { "sensor.cpu": state(11, { unit_of_measurement: "%" }) }));
    expectRetained(card, () => update(card, {
      "sensor.port_1_link_speed": {
        ...state("1 Gbps", { unit_of_measurement: "Gbps" }), last_updated: "2026-10-11T17:00:00Z",
      },
    }));
    expectRetained(card, () => card.setConfig({ ...card._config }));
    const before = card.shadowRoot.writes.length;
    update(card, { "sensor.port_1_link_speed": state("100 Mbps") });
    assert.equal(card.shadowRoot.writes.length, before + 1);
    assert.match(card.shadowRoot.innerHTML, /100 Mbps/);
    update(card, { "sensor.port_1_link_speed": state("100 Mbps", { clients: ["Desk PC"] }) });
    assert.match(card.shadowRoot.innerHTML, /Desk PC/, "attribute-only updates must refresh client tooltips");
  });
}

test("manual port sensors, selection, configuration and language remain live", async () => {
  const { card } = await fixture("USW48P", { port_1: "sensor.custom_link_speed" });
  update(card, { "sensor.custom_link_speed": state("2.5 Gbps", { unit_of_measurement: "Gbps" }) });
  assert.match(card.shadowRoot.innerHTML, /2\.5 Gbps/);
  const port = card._buildSlotData(card._ctx).numbered.find((slot) => slot.port === 1);
  card._selectKey(port.key);
  assert.equal(card._selectedKey, port.key);
  update(card, { "sensor.custom_link_speed": state("100 Mbps") });
  assert.equal(card._selectedKey, port.key);
  assert.match(card.shadowRoot.innerHTML, /100 Mbps/);
  card.setConfig({ ...card._config, name: "Renamed card", port_name: { 1: "Server" } });
  assert.match(card.shadowRoot.innerHTML, /Renamed card/);
  assert.match(card.shadowRoot.innerHTML, /Server/);
  card.hass = { ...card._hass, language: "de" };
  assert.match(card.shadowRoot.innerHTML, /Geschwindigkeit/);
  const germanHtml = card.shadowRoot.innerHTML;
  card.hass = { ...card._hass, language: undefined, locale: { language: "en" } };
  assert.notEqual(card.shadowRoot.innerHTML, germanHtml);
  card.hass = { ...card._hass, locale: { language: "de" } };
  assert.equal(card.shadowRoot.innerHTML, germanHtml);
});

test("external clients join, rename, move and leave without device sensor changes", async () => {
  const { card } = await fixture();
  update(card, { "device_tracker.desk": state("home", { sw_mac: mac, switch_port: 1, friendly_name: "Desk PC" }) });
  assert.match(card.shadowRoot.innerHTML, /Desk PC/);
  update(card, { "device_tracker.desk": state("home", { sw_mac: mac, switch_port: 2, friendly_name: "Office PC" }) });
  assert.doesNotMatch(card.shadowRoot.innerHTML, /Desk PC/);
  assert.match(card.shadowRoot.innerHTML, /Port 2[^"\n]*Office PC/);
  update(card, { "device_tracker.desk": state("home", { sw_mac: "11:22:33:44:55:66", switch_port: 2, friendly_name: "Office PC" }) });
  assert.doesNotMatch(card.shadowRoot.innerHTML, /Office PC/);
  update(card, { "device_tracker.desk": state("home", { sw_mac: mac, switch_port: 1, friendly_name: "Desk PC" }) });
  const states = { ...card._hass.states };
  delete states["device_tracker.desk"];
  card.hass = { ...card._hass, states };
  assert.doesNotMatch(card.shadowRoot.innerHTML, /Desk PC/);
});

test("telemetry fallback and restoration update the displayed metric", async () => {
  const { card } = await fixture();
  assert.equal(card._ctx.cpu_utilization_entity, "sensor.cpu");
  assert.match(card.shadowRoot.innerHTML, /10\.00 %/);
  update(card, { "sensor.cpu": state("unavailable") });
  assert.equal(card._ctx.cpu_utilization_entity, "sensor.cpu_fallback");
  assert.match(card.shadowRoot.innerHTML, /20\.00 %/);
  update(card, { "sensor.cpu": state(15, { unit_of_measurement: "%" }) });
  assert.equal(card._ctx.cpu_utilization_entity, "sensor.cpu");
  assert.match(card.shadowRoot.innerHTML, /15\.00 %/);
});

test("background refresh preserves content, selection and current sensor values", async () => {
  const { card } = await fixture();
  const port = card._buildSlotData(card._ctx).numbered.find((slot) => slot.port === 2);
  card._selectKey(port.key);
  let finishRegistry;
  const gate = new Promise((resolve) => { finishRegistry = resolve; });
  const callWS = card._hass.callWS;
  card._hass = { ...card._hass, callWS: async (message) => { await gate; return callWS(message); } };
  card._contextLoadedAt = 0;
  const before = card.shadowRoot.writes.length;
  const refresh = card._ensureLoaded();
  assert.equal(card._loading, true);
  assert.equal(card.shadowRoot.writes.length, before);
  expectRetained(card, () => update(card, { "sensor.cpu": state(11, { unit_of_measurement: "%" }) }));
  assert.equal(card.shadowRoot.querySelector('[data-metric="cpu_utilization"] .meta-value').textContent, "11.00 %");
  update(card, {
    "sensor.port_2_link_speed": state("100 Mbps"),
    "sensor.cpu": state("unavailable"),
  });
  assert.match(card.shadowRoot.innerHTML, /100 Mbps/);
  assert.match(card.shadowRoot.innerHTML, /20\.00 %/);
  assert.equal(card._selectedKey, port.key);
  const afterUpdate = card.shadowRoot.writes.length;
  finishRegistry();
  await refresh;
  assert.equal(card._ctx.cpu_utilization_entity, "sensor.cpu_fallback", "in-flight registry work must not restore an old telemetry selection");
  assert.equal(card.shadowRoot.writes.length, afterUpdate, "unchanged refresh result must retain the DOM");
  assert.equal(card._selectedKey, port.key);
  assert.ok(card.shadowRoot.writes.slice(before).every((html) => !html.includes('class="loading-state"')));

  card._hass = { ...card._hass };
  card._contextLoadedAt = 0;
  await card._ensureLoaded();
  assert.equal(card.shadowRoot.writes.length, afterUpdate, "idle refresh must retain the DOM too");
});

for (const [action, label, entityId, target] of [
  ["reboot-device", "Reboot", "button.reboot", "Office Gateway"],
  ["power-cycle", "Power Cycle", "button.port_1_power_cycle", "button.port_1_power_cycle"],
]) {
  test(`${label} confirms by default and supports an explicit opt-out`, async (t) => {
    const { card, calls } = await fixture("USW48P");
    const selector = `[data-action="${action}"]`;
    if (action === "power-cycle") card.shadowRoot.querySelector('[data-key="port-1"]').click();
    const prompts = [];
    let accepted = false;
    t.mock.method(window, "confirm", (message) => {
      prompts.push(message);
      return accepted;
    });

    card.shadowRoot.querySelector(selector).click();
    assert.deepEqual(prompts, [`${label}: ${target}?`]);
    assert.deepEqual(calls, [], "cancellation must prevent the service call");

    accepted = true;
    card.shadowRoot.querySelector(selector).click();
    const expectedCall = ["button", "press", { entity_id: entityId }];
    assert.deepEqual(calls, [expectedCall], "one acceptance must make one call to the intended entity");

    card.setConfig({ ...card._config, confirm_restart_actions: false });
    accepted = false;
    card.shadowRoot.querySelector(selector).click();
    assert.equal(prompts.length, 2, "the opt-out skips confirmation");
    assert.deepEqual(calls, [expectedCall, expectedCall]);
  });
}

test("the editor persists only an explicit restart confirmation opt-out", () => {
  const editor = new Editor();
  editor._config = { device_id: "device" };
  editor._dispatchConfig = (config) => {
    editor._config = config;
    editor._render();
  };
  editor._render();
  const checkbox = () => editor.shadowRoot.getElementById("confirm_restart_actions");
  assert.equal(checkbox().hasAttribute("checked"), true);

  checkbox().checked = false;
  checkbox().dispatchEvent(new window.Event("change"));
  assert.equal(editor._config.confirm_restart_actions, false);
  assert.equal(checkbox().hasAttribute("checked"), false);

  checkbox().checked = true;
  checkbox().dispatchEvent(new window.Event("change"));
  assert.equal(Object.hasOwn(editor._config, "confirm_restart_actions"), false);
  assert.equal(checkbox().hasAttribute("checked"), true);
});

test("preserved controls bind once and use the latest context and hass", async () => {
  for (const model of ["UDMPRO", "U7PRO", "USPDA2B", "UP6"]) {
    const { card, calls } = await fixture(model);
    const button = card.shadowRoot.querySelector("[data-action='reboot-device']");
    assert.ok(button, model);
    const before = card.shadowRoot.writes.length;
    card._ctx = { ...card._ctx, reboot_entity: "button.renamed_reboot" };
    card._render();
    card._render();
    assert.equal(card.shadowRoot.writes.length, before, model);
    assert.equal(card.shadowRoot.querySelector("[data-action='reboot-device']"), button);
    const latestCalls = [];
    card.hass = { ...card._hass, callService: async (...args) => latestCalls.push(args) };
    button.dispatchEvent(new Event("click"));
    assert.deepEqual(latestCalls, [["button", "press", { entity_id: "button.renamed_reboot" }]], model);
    assert.deepEqual(calls, [], "retained handlers use the latest hass service connection");
    if (model === "U7PRO") {
      const led = card.shadowRoot.querySelector("[data-action='toggle-led']");
      assert.ok(led);
      card._ctx = { ...card._ctx, led_switch_entity: "light.new_led" };
      update(card, { "light.new_led": state("on") });
      assert.equal(card.shadowRoot.querySelector("[data-action='toggle-led']"), led);
      led.dispatchEvent(new Event("click"));
      assert.deepEqual(latestCalls.at(-1), ["light", "toggle", { entity_id: "light.new_led" }]);
      assert.equal(latestCalls.length, 2);
    }
  }
});

test("empty and initial loading states are stable; changing devices still loads", async () => {
  const empty = new Card();
  empty.setConfig({});
  expectRetained(empty, () => { empty.hass = { states: {} }; empty.hass = { states: {} }; });
  const { card } = await fixture();
  card.setConfig({ device_id: "missing" });
  assert.match(card.shadowRoot.innerHTML, /class="loading-state"/);
  expectRetained(card, () => update(card, { "sensor.room_temperature": state(25) }));
  await flush();
  assert.equal(card._ctx, null);
  assert.match(card.shadowRoot.innerHTML, /class="empty-state"/);
  expectRetained(card, () => card._render());
});

for (const model of ["UDMPRO", "USW48P", "U7PRO"]) {
  test(`${model}: changing header telemetry preserves panel, metric nodes and controls`, async () => {
    const { card, calls } = await fixture(model);
    const root = card.shadowRoot;
    const panel = root.querySelector(".frontpanel");
    const reboot = root.querySelector("[data-action='reboot-device']");
    const values = new Map(Array.from(root.querySelectorAll("[data-metric]"), (row) =>
      [row.dataset.metric, row.querySelector(".meta-value")]));
    assert.equal(values.size, 4);
    const selected = card._selectedKey;
    const mutations = [];
    const observer = new window.MutationObserver((records) => mutations.push(...records));
    observer.observe(panel, { subtree: true, childList: true, attributes: true, characterData: true });

    for (let index = 1; index <= 60; index++) {
      expectRetained(card, () => update(card, {
        "sensor.cpu": state(index, { unit_of_measurement: "%" }),
        "sensor.memory_utilization": state(index + 10, { unit_of_measurement: "%" }),
        "sensor.cpu_temperature": state(index + 20, { unit_of_measurement: "°C" }),
        "sensor.temperature": state(index + 30, { unit_of_measurement: "°C" }),
      }));
      assert.equal(values.get("cpu_utilization").textContent, `${index.toFixed(2)} %`);
      assert.equal(values.get("memory_utilization").textContent, `${(index + 10).toFixed(2)} %`);
      assert.equal(values.get("cpu_temperature").textContent, `${(index + 20).toFixed(2)} °C`);
      assert.equal(values.get("temperature").textContent, `${(index + 30).toFixed(2)} °C`);
    }
    await flush();
    observer.disconnect();
    assert.deepEqual(mutations, [], "telemetry must not mutate the port/AP panel");
    assert.equal(root.querySelector(".frontpanel"), panel);
    assert.equal(root.querySelector("[data-action='reboot-device']"), reboot);
    assert.equal(card._selectedKey, selected);
    for (const [key, value] of values) {
      assert.equal(root.querySelector(`[data-metric="${key}"] .meta-value`), value);
    }
    reboot.dispatchEvent(new Event("click"));
    assert.deepEqual(calls, [["button", "press", { entity_id: "button.reboot" }]], "telemetry must not duplicate handlers");

    // The rendered-HTML cache must track patched values too.
    expectRetained(card, () => update(card, { "sensor.diagnostic": state(2) }));
    expectRetained(card, () => update(card, { "sensor.cpu": state(60, { unit_of_measurement: "%" }) }));
  });
}

test("missing and returning metrics, fallbacks and visibility only update the header", async () => {
  const { card } = await fixture();
  const list = card.shadowRoot.querySelector(".meta-list");
  const cpu = list.querySelector('[data-metric="cpu_utilization"] .meta-value');
  expectRetained(card, () => update(card, { "sensor.cpu": state("unavailable") }));
  assert.equal(cpu.textContent, "20.00 %", "fallback values update the same metric node");
  const memory = list.querySelector('[data-metric="memory_utilization"]');
  expectRetained(card, () => update(card, {
    "sensor.cpu_fallback": state("unknown"),
    "sensor.cpu_temperature": state("unavailable"),
  }));
  assert.equal(list.querySelector('[data-metric="cpu_utilization"]'), null);
  assert.equal(list.querySelector('[data-metric="cpu_temperature"]'), null);
  assert.equal(list.querySelector('[data-metric="memory_utilization"]'), memory);
  expectRetained(card, () => update(card, {
    "sensor.memory_utilization": state("unavailable"),
    "sensor.temperature": state("unavailable"),
  }));
  assert.equal(list.children.length, 0);
  assert.equal(list.hidden, true);
  expectRetained(card, () => update(card, {
    "sensor.cpu": state(12, { unit_of_measurement: "%" }),
    "sensor.memory_utilization": state(40, { unit_of_measurement: "%" }),
    "sensor.cpu_temperature": state(50, { unit_of_measurement: "°C" }),
  }));
  assert.equal(list.hidden, false);
  assert.deepEqual(Array.from(list.children, (row) => row.dataset.metric),
    ["cpu_utilization", "cpu_temperature", "memory_utilization"]);
  assert.equal(list.querySelector('[data-metric="cpu_utilization"] .meta-value').textContent, "12.00 %");
  expectRetained(card, () => card.setConfig({ ...card._config, show_telemetry: false }));
  assert.equal(list.hidden, true);
  expectRetained(card, () => update(card, { "sensor.cpu": state(13, { unit_of_measurement: "%" }) }));
  expectRetained(card, () => card.setConfig({ ...card._config, show_telemetry: true }));
  assert.equal(list.querySelector('[data-metric="cpu_utilization"] .meta-value').textContent, "13.00 %");
  expectRetained(card, () => update(card, { "sensor.cpu": state(14, { unit_of_measurement: '<img src="x">' }) }));
  assert.equal(list.querySelector('[data-metric="cpu_utilization"] .meta-value').textContent, '14.00 <img src="x">');
  assert.equal(list.querySelector("img"), null, "patched text must remain text, not HTML");
});

test("simultaneous port changes, configuration and language still update all content", async () => {
  const { card } = await fixture();
  const panel = card.shadowRoot.querySelector(".frontpanel");
  update(card, {
    "sensor.cpu": state(17, { unit_of_measurement: "%" }),
    "sensor.port_1_link_speed": state("100 Mbps"),
  });
  assert.notEqual(card.shadowRoot.querySelector(".frontpanel"), panel);
  assert.match(card.shadowRoot.innerHTML, /100 Mbps/);
  assert.equal(card.shadowRoot.querySelector('[data-metric="cpu_utilization"] .meta-value').textContent, "17.00 %");
  expectRetained(card, () => update(card, { "sensor.cpu": state(18, { unit_of_measurement: "%" }) }));
  card.setConfig({ ...card._config, name: "Updated card" });
  assert.equal(card.shadowRoot.querySelector(".title").textContent, "Updated card");
  card.hass = { ...card._hass, language: "de" };
  assert.equal(card.shadowRoot.querySelector('[data-metric="cpu_utilization"] .meta-label').textContent, "CPU-Auslastung:");
  assert.match(card.shadowRoot.innerHTML, /Geschwindigkeit/);
});

test("compact AP telemetry updates in place and respects its visibility option", async () => {
  const { card } = await fixture("U7PRO", { ap_compact_view: true, ap_compact_show_header_telemetry: true });
  const panel = card.shadowRoot.querySelector(".frontpanel");
  expectRetained(card, () => update(card, { "sensor.cpu": state(25, { unit_of_measurement: "%" }) }));
  assert.equal(card.shadowRoot.querySelector('[data-metric="cpu_utilization"] .meta-value').textContent, "25.00 %");
  expectRetained(card, () => card.setConfig({ ...card._config, ap_compact_show_header_telemetry: false }));
  assert.equal(card.shadowRoot.querySelector(".meta-list").hidden, true);
  expectRetained(card, () => update(card, { "sensor.cpu": state(26, { unit_of_measurement: "%" }) }));
  expectRetained(card, () => card.setConfig({ ...card._config, ap_compact_show_header_telemetry: true }));
  assert.equal(card.shadowRoot.querySelector('[data-metric="cpu_utilization"] .meta-value').textContent, "26.00 %");
  assert.equal(card.shadowRoot.querySelector(".frontpanel"), panel);
});

for (const model of ["UDMPRO", "U7PRO"]) {
  test(`${model}: header visibility controls stay independent and remove an empty header`, async () => {
    const { card } = await fixture(model, { show_header: false });
    assert.equal(card.shadowRoot.querySelector(".subtitle"), null);
    assert.ok(card.shadowRoot.querySelector(".title"));
    assert.ok(card.shadowRoot.querySelector(".meta-row"));
    assert.ok(card.shadowRoot.querySelector("[data-action='reboot-device']"));
    card.setConfig({ device_id: "device", show_header_button: false, show_panel_label: false });
    await flush();
    assert.ok(card.shadowRoot.querySelector(".subtitle"));
    assert.equal(card.shadowRoot.querySelector(".header-actions"), null);
    assert.equal(card.shadowRoot.querySelector(".panel-label"), null);
    card.setConfig({ device_id: "device", show_header: false, show_header_button: false,
      show_panel_label: false, show_name: false, show_telemetry: false });
    await flush();
    assert.equal(card.shadowRoot.querySelector(".header"), null);
    assert.ok(card.shadowRoot.querySelector(".frontpanel"));
    card.setConfig({ device_id: "device" });
    await flush();
    assert.ok(card.shadowRoot.querySelector(".header"));
    assert.ok(card.shadowRoot.querySelector(".subtitle"));
    assert.ok(card.shadowRoot.querySelector("[data-action='reboot-device']"));
  });
}

function enableRetryClock(t) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 100000 });
  const original = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  t.after(() => { globalThis.ResizeObserver = original; });
}

test("#341: missing devices share registry requests and recover without another hass update", async (t) => {
  enableRetryClock(t);
  const { card: seed } = await fixture();
  let ready = false;
  const requests = [];
  const hass = {
    ...seed._hass,
    connection: {},
    async callWS(message) {
      requests.push(message.type);
      if (!ready) return [];
      return seed._hass.callWS(message);
    },
  };
  const cards = [new Card(), new Card()];
  for (const card of cards) {
    document.body.appendChild(card);
    t.after(() => card.remove());
    card.setConfig({ device_id: "device" });
    card.hass = { ...hass };
  }
  await flush();
  const batch = ["config/device_registry/list", "config/entity_registry/list", "config_entries/get"];
  assert.deepEqual(requests, batch);
  ready = true;
  for (let i = 0; i < 30; i++) {
    t.mock.timers.tick(1000);
    for (const card of cards) card.hass = { ...hass };
    await flush();
  }
  assert.deepEqual(requests, batch);
  assert.ok(cards.every((card) => !card._ctx && !card._loading));
  t.mock.timers.tick(1000);
  await flush();
  assert.deepEqual(requests, [...batch, ...batch]);
  for (const card of cards) {
    assert.equal(card._ctx.type, "gateway");
    assert.equal(card._contextRetryTimer, null);
  }
});

test("#341: retries pause on disconnect and configuration changes bypass a previous miss", async (t) => {
  enableRetryClock(t);
  const { card: seed } = await fixture();
  let calls = 0;
  const hass = { ...seed._hass, connection: {}, callWS(message) {
    calls++;
    return seed._hass.callWS(message);
  } };
  const card = new Card();
  document.body.appendChild(card);
  t.after(() => card.remove());
  card.setConfig({ device_id: "missing" });
  card.hass = hass;
  await flush();
  card.remove();
  assert.equal(card._contextRetryTimer, null);
  t.mock.timers.tick(32000);
  assert.equal(calls, 3);
  document.body.appendChild(card);
  await flush();
  assert.equal(calls, 6);
  assert.ok(card._contextRetryTimer);
  card.setConfig({ device_id: "device" });
  await flush();
  assert.equal(card._ctx.type, "gateway");
  assert.equal(card._contextRetryTimer, null);
  card.hass = { ...hass, connection: {}, callWS: async () => [] };
  await flush();
  assert.equal(card._ctx, null, "another connection must not inherit the previous registry");
  card.hass = hass;
  await flush();
  assert.equal(card._ctx.type, "gateway");
});

test("#341: remounts reuse empty registry results and stale requests cannot reset a new device", async (t) => {
  enableRetryClock(t);
  const { card: seed } = await fixture();
  let calls = 0;
  const empty = { states: {}, connection: {}, callWS: async () => { calls++; return []; } };
  for (const id of ["missing", "other", "missing"]) {
    const card = new Card();
    card.setConfig({ device_id: id });
    card.hass = { ...empty };
    await flush();
    assert.equal(card._ctx, null);
  }
  assert.equal(calls, 3);

  const card = new Card();
  document.body.appendChild(card);
  t.after(() => card.remove());
  const pending = Promise.withResolvers();
  card.setConfig({ device_id: "missing" });
  card.hass = { ...empty, connection: {}, callWS: () => pending.promise };
  card.setConfig({ device_id: "device" });
  card.hass = { ...seed._hass, connection: {} };
  await flush();
  assert.equal(card._ctx.type, "gateway");
  pending.resolve([]);
  await flush();
  assert.equal(card._ctx.type, "gateway");
  assert.equal(card._contextRetryTimer, null);
});

for (const failedType of ["config/device_registry/list", "config/entity_registry/list", "config_entries/get"]) {
  test(`#341: retry only ${failedType} after five seconds, even with a partial context`, async (t) => {
    enableRetryClock(t);
    const { card: seed } = await fixture();
    const requests = [];
    let fail = true;
    const hass = {
      ...seed._hass,
      connection: {},
      async callWS(message) {
        requests.push(message.type);
        if (fail && message.type === failedType) throw new Error("Disconnected");
        return seed._hass.callWS(message);
      },
    };
    const cards = [new Card(), new Card()];
    for (const card of cards) {
      document.body.appendChild(card);
      t.after(() => card.remove());
      card.setConfig({ device_id: "device" });
      card.hass = { ...hass };
    }
    await flush();
    assert.equal(requests.length, 3);
    assert.equal(Boolean(cards[0]._ctx), failedType !== "config/device_registry/list");
    t.mock.timers.tick(4999);
    for (const card of cards) card.hass = { ...hass };
    await flush();
    assert.equal(requests.length, 3);
    t.mock.timers.tick(1);
    await flush();
    assert.deepEqual(requests.slice(3), [failedType]);
    fail = false;
    t.mock.timers.tick(9999);
    await flush();
    assert.deepEqual(requests.slice(3), [failedType]);
    t.mock.timers.tick(1);
    await flush();
    assert.deepEqual(requests.slice(3), [failedType, failedType]);
    for (const card of cards) {
      assert.equal(card._ctx.cpu_utilization_entity, "sensor.cpu");
      assert.equal(card._contextRetryTimer, null);
    }
  });
}

test("#341: preserve good lists and the rendered context through an outage, accept empty results on recovery", async (t) => {
  enableRetryClock(t);
  const { card: seed } = await fixture();
  let mode = "ready";
  let calls = 0;
  const hass = {
    ...seed._hass,
    connection: {},
    async callWS(message) {
      calls++;
      if (mode === "offline") throw new Error("Disconnected");
      if (mode === "empty") return [];
      return seed._hass.callWS(message);
    },
  };
  const card = new Card();
  document.body.appendChild(card);
  t.after(() => card.remove());
  card.setConfig({ device_id: "device" });
  card.hass = hass;
  await flush();
  const original = card._ctx;
  const registry = await getAllData(hass);
  mode = "offline";
  t.mock.timers.tick(31000);
  card.hass = { ...hass };
  await flush();
  assert.deepEqual(card._ctx, original);
  assert.match(card.shadowRoot.innerHTML, /Office/);
  assert.deepEqual(await getAllData(hass), registry);
  assert.equal(calls, 6);
  mode = "empty";
  t.mock.timers.tick(5000);
  await flush();
  assert.equal(calls, 9);
  assert.equal(card._ctx, null);
  const empty = await getAllData(hass);
  assert.deepEqual(empty.devices, []);
  assert.deepEqual(empty.configEntries, []);
  assert.equal(empty.allEntitiesByDevice.size, 0);
  t.mock.timers.tick(29999);
  await getAllData({ ...hass });
  assert.equal(calls, 9);
});

test("entity suggestions skip UniFi WLAN services but keep AP client sensors", () => {
  const suggestion = window.customCards.find((entry) => entry.type === "unifi-device-card");
  const id = "sensor.unifi_guest_clients";
  const hass = {
    entities: { [id]: { device_id: "guest" } },
    devices: { guest: { id: "guest", model: "UniFi WLAN", entry_type: "service" } },
  };
  assert.equal(suggestion.getEntitySuggestion(hass, id), null);
  hass.devices.guest = { id: "guest", model: "U7 Pro", name: "UniFi WLAN" };
  assert.equal(suggestion.getEntitySuggestion(hass, id)?.config.device_id, "guest");
});

test("#341: a config entry outage must not keep removed controls or devices visible", async (t) => {
  enableRetryClock(t);
  const { card: seed } = await fixture();
  let removed = "";
  const hass = {
    ...seed._hass,
    connection: {},
    async callWS(message) {
      if (!removed) return seed._hass.callWS(message);
      if (message.type === "config_entries/get") throw new Error("Disconnected");
      if (message.type === "config/device_registry/list" && removed === "device") return [];
      if (message.type === "config/entity_registry/list") {
        return seed._hass.entities.filter((e) => e.entity_id !== "button.reboot");
      }
      return seed._hass.callWS(message);
    },
  };
  const card = new Card();
  document.body.appendChild(card);
  t.after(() => card.remove());
  card.setConfig({ device_id: "device" });
  card.hass = hass;
  await flush();
  const reboot = () => card.shadowRoot.querySelector('[data-action="reboot-device"]');
  assert.ok(reboot());
  removed = "button";
  t.mock.timers.tick(31000);
  card.hass = { ...hass };
  await flush();
  assert.equal(card._ctx.type, "gateway");
  assert.equal(reboot(), null);
  removed = "device";
  for (const delay of [5000, 10000, 20000]) {
    t.mock.timers.tick(delay);
    await flush();
  }
  assert.equal(card._ctx, null);
  assert.ok(card.shadowRoot.querySelector(".empty-state"));
});

test("#341: card and editor share capped retries, recover the selection and reset the delay", async (t) => {
  enableRetryClock(t);
  const { card: seed } = await fixture();
  let offline = true;
  const attempts = [];
  const hass = {
    ...seed._hass,
    connection: {},
    async callWS(message) {
      if (message.type === "config/device_registry/list") {
        attempts.push(Date.now());
        if (offline) throw new Error("Disconnected");
      }
      return seed._hass.callWS(message);
    },
  };
  const editor = new Editor();
  const card = new Card();
  const config = { device_id: "device", name: "Keep me" };
  for (const element of [editor, card]) {
    document.body.appendChild(element);
    t.after(() => element.remove());
    element.setConfig({ ...config });
    element.hass = { ...hass };
  }
  await flush();
  for (const delay of [5000, 10000, 20000, 30000, 30000]) {
    assert.equal(editor._loaded, false);
    assert.equal(editor._retryAt, Date.now() + delay);
    assert.equal(card._contextRetryAt, editor._retryAt);
    const count = attempts.length;
    t.mock.timers.tick(delay - 1);
    editor.hass = { ...hass };
    card.hass = { ...hass };
    await flush();
    assert.equal(attempts.length, count);
    if (count === 5) offline = false;
    t.mock.timers.tick(1);
    await flush();
    assert.equal(attempts.length, count + 1);
  }
  assert.equal(editor._loaded, true);
  assert.equal(editor._devices[0].id, "device");
  assert.equal(editor._deviceCtx.type, "gateway");
  assert.deepEqual(editor._config, config);
  assert.ok(editor.shadowRoot.querySelector('#device_id option[value="device"][selected]'));
  assert.equal(editor._retryTimer, null);
  assert.equal(card._contextRetryTimer, null);
  offline = true;
  t.mock.timers.tick(31000);
  card.hass = { ...hass };
  await flush();
  assert.equal(card._contextRetryAt, Date.now() + 5000);
});

test("#341: editor pauses retries when closed and accepts a successful empty list", async (t) => {
  enableRetryClock(t);
  let calls = 0;
  let offline = true;
  const editor = new Editor();
  document.body.appendChild(editor);
  t.after(() => editor.remove());
  editor.setConfig({});
  editor.hass = { states: {}, connection: {}, async callWS() {
    calls++;
    if (offline) throw new Error("Disconnected");
    return [];
  } };
  await flush();
  assert.ok(editor._retryTimer);
  editor.remove();
  assert.equal(editor._retryTimer, null);
  t.mock.timers.tick(6000);
  assert.equal(calls, 3);
  offline = false;
  document.body.appendChild(editor);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(calls, 6);
  assert.equal(editor._loaded, true);
  assert.deepEqual(editor._devices, []);
  assert.equal(editor._retryTimer, null);
});

test("#341: editor ignores late responses and cancels retries when changing connections or modes", async (t) => {
  enableRetryClock(t);
  const { card: seed } = await fixture();
  const editor = new Editor();
  document.body.appendChild(editor);
  t.after(() => editor.remove());
  editor.setConfig({ device_id: "device" });
  const pending = Promise.withResolvers();
  editor.hass = { states: {}, connection: {}, callWS: () => pending.promise };
  editor.hass = { ...seed._hass, connection: {} };
  await flush();
  pending.resolve([]);
  await flush();
  assert.equal(editor._deviceCtx.type, "gateway");
  assert.equal(editor._devices[0].id, "device");
  editor.hass = { states: {}, connection: {}, async callWS() { throw new Error("Disconnected"); } };
  await flush();
  assert.ok(editor._retryTimer);
  editor.setConfig({ fake_device: true });
  await flush();
  assert.equal(editor._retryTimer, null);
  assert.equal(editor._loaded, true);
  assert.ok(editor._devices.every((device) => device.id.startsWith("fake:")));
});

test("port tooltips drop absent trackers with retained attributes and restore them on return", async () => {
  const { card } = await fixture();
  const attrs = { sw_mac: mac, switch_port: 1, friendly_name: "Desk PC" };
  for (const presence of ["home", "not_home", "home"]) {
    update(card, { "device_tracker.desk": state(presence, attrs) });
    assert.equal(card.shadowRoot.innerHTML.includes("Desk PC"), presence === "home");
    assert.equal(card._buildPortClientIndex().get(1)?.count ?? 0, presence === "home" ? 1 : 0);
  }
});

test("port tooltips follow external trackers when hass wrappers share a live states getter", async () => {
  const { card } = await fixture();
  let states = card._hass.states;
  const refresh = () => {
    card.hass = { ...card._hass, get states() { return states; } };
  };
  refresh();
  states = { ...states, "device_tracker.desk": state("home", { sw_mac: mac, switch_port: 1, friendly_name: "Desk PC" }) };
  refresh();
  assert.ok(card.shadowRoot.innerHTML.includes("Desk PC"));
  states = { ...states };
  delete states["device_tracker.desk"];
  refresh();
  assert.ok(!card.shadowRoot.innerHTML.includes("Desk PC"));
});

test("AP uplink readings appear independently and disappear when unavailable", async () => {
  for (const compact of [false, true]) {
    const { card } = await fixture("U7PRO", { ap_compact_view: compact, show_uplink_metrics: true }, false, [
      { entity_id: "sensor.down", translation_key: "device_uplink_rx_rate" },
      { entity_id: "sensor.up", unique_id: `device_uplink_tx_rate-${mac}` },
      { entity_id: "sensor.links", translation_key: "device_uplink_mlo_links" },
      { entity_id: "sensor.ping", translation_key: "speedtest_ping" },
    ]);
    const metrics = () => card.shadowRoot.querySelector(".network-metrics");
    assert.equal(metrics(), null);
    update(card, {
      "sensor.down": state(866, { unit_of_measurement: "Mbit/s" }),
      "sensor.up": state("unknown"),
      "sensor.links": state(0),
      "sensor.ping": state(10),
    });
    assert.match(metrics().textContent, /RX\s+866 Mbit\/s/);
    assert.match(metrics().textContent, /MLO\s+0/);
    assert.doesNotMatch(metrics().textContent, /TX|Ping/);
    update(card, { "sensor.up": state(1200, { unit_of_measurement: "kbit/s" }), "sensor.links": state(2) });
    assert.match(metrics().textContent, /TX\s+1200 kbit\/s/);
    assert.match(metrics().textContent, /MLO\s+2/);
    update(card, { "sensor.up": undefined, "sensor.down": state("unavailable"), "sensor.links": state("") });
    assert.equal(metrics(), null);
  }
});

test("gateway speedtest only shows enabled results for this device", async () => {
  const { card, calls } = await fixture("UDMPRO", { dynamic_port_details: true, show_speedtest: true }, false, [
    { entity_id: "sensor.down", translation_key: "speedtest_download" },
    { entity_id: "sensor.up", translation_key: "speedtest_upload", disabled_by: "user" },
    { entity_id: "sensor.ping", translation_key: "speedtest_ping" },
    { entity_id: "sensor.other", translation_key: "speedtest_upload", device_id: "other" },
  ]);
  update(card, {
    "sensor.down": state(123.4, { unit_of_measurement: "Mbit/s" }),
    "sensor.up": state(45),
    "sensor.other": state(50),
    "sensor.ping": state(12, { unit_of_measurement: "ms" }),
  });
  const metrics = card.shadowRoot.querySelector(".network-metrics").textContent;
  assert.match(metrics, /Download\s+123.4 Mbit\/s/);
  assert.match(metrics, /Ping\s+12 ms/);
  assert.doesNotMatch(metrics, /Upload/);
  assert.deepEqual(calls, []);
});

test("network metric visibility follows the device-specific editor checkbox", async () => {
  for (const [model, option, key] of [
    ["U7PRO", "show_uplink_metrics", "device_uplink_rx_rate"],
    ["UDMPRO", "show_speedtest", "speedtest_download"],
    ["USW48P", null, null],
  ]) {
    const { card } = await fixture(model, {}, false, [{ entity_id: "sensor.rate", translation_key: key }]);
    update(card, { "sensor.rate": state(120) });
    const editor = new Editor();
    editor._hass = { language: "de", states: {} };
    editor._deviceCtx = card._ctx;
    editor._config = { device_id: "device", name: "Office" };
    editor._render();
    const controls = editor.shadowRoot.querySelectorAll("#show_uplink_metrics, #show_speedtest");
    assert.equal(controls.length, option ? 1 : 0);
    if (!option) continue;
    assert.equal(controls[0].id, option);
    const order = Array.from(editor.shadowRoot.querySelectorAll("input"), (input) => input.id);
    assert.ok(order.indexOf("show_telemetry") < order.indexOf(option));
    assert.ok(order.indexOf(option) < order.indexOf("confirm_restart_actions"));
    assert.equal(controls[0].hasAttribute("checked"), false);
    assert.equal(card.shadowRoot.querySelector(".network-metrics"), null);
    editor._dispatchConfig = (config) => {
      editor._config = config;
      card.setConfig(config);
    };
    for (const checked of [true, false]) {
      const input = editor.shadowRoot.getElementById(option);
      input.checked = checked;
      input.dispatchEvent(new window.Event("change"));
      assert.equal(editor._config[option], checked ? true : undefined);
      assert.equal(editor._config.name, "Office");
      assert.equal(!!card.shadowRoot.querySelector(".network-metrics"), checked);
      editor._render();
      assert.equal(editor.shadowRoot.getElementById(option).hasAttribute("checked"), checked);
    }
  }
});

test("font controls preserve network settings and remove default values on reset", async () => {
  const { card } = await fixture();
  const editor = new Editor();
  editor._hass = { language: "de", states: {} };
  editor._deviceCtx = card._ctx;
  editor._config = { device_id: "device", show_speedtest: true };
  editor._dispatchConfig = (config) => {
    editor._config = config;
    card.setConfig(config);
    editor._render();
  };
  editor._render();
  const field = (id) => editor.shadowRoot.getElementById(id);
  field("open_color_editor").click();
  assert.ok(field("font_scale").closest(".color-step:not(.hidden)"));
  assert.equal(field("font_scale").value, "100");
  assert.ok(!field("use_theme_font").hasAttribute("checked"));
  for (const scale of [150, 100]) {
    const slider = field("font_scale");
    slider.value = String(scale);
    slider.dispatchEvent(new window.Event("input"));
    assert.equal(editor.shadowRoot.querySelector('output[for="font_scale"]').textContent, `${scale}%`);
    slider.dispatchEvent(new window.Event("change"));
    const toggle = field("use_theme_font");
    toggle.checked = scale !== 100;
    toggle.dispatchEvent(new window.Event("change"));
    field("apply_color_editor").click();
    assert.equal(editor._config.font_scale, scale === 100 ? undefined : scale);
    assert.equal(editor._config.use_theme_font, scale === 100 ? undefined : true);
    assert.equal(editor._config.show_speedtest, true);
    const css = card.shadowRoot.querySelector("style").textContent;
    assert.ok(css.includes(`--udc-font-scale: ${scale / 100};`));
    assert.equal(css.includes("--ha-font-family-body"), scale !== 100);
    field("open_color_editor").click();
  }
});

test("font scale is bounded and rounded for manual YAML settings", async () => {
  const { card } = await fixture();
  for (const [value, expected] of [[20, 0.8], ["153", 1.55], [999, 2], ["bad", 1], [null, 1]]) {
    card.setConfig({ device_id: "device", font_scale: value });
    assert.ok(card.shadowRoot.querySelector("style").textContent.includes(`--udc-font-scale: ${expected};`));
  }
});

test("appearance preview combines fonts, opacity and colors and Back restores the original", () => {
  const editor = new Editor();
  const original = { device_id: "office", font_scale: 120, background_opacity: 80 };
  editor._hass = { language: "de", states: {} };
  editor._config = original;
  editor._dispatchConfig = (config) => { editor._config = config; };
  editor._render();
  const field = (id) => editor.shadowRoot.getElementById(id);
  assert.equal(field("open_color_editor").textContent, "Darstellung anpassen");
  for (const apply of [false, true]) {
    field("open_color_editor").click();
    for (const [id, value] of [["font_scale", "160"], ["background_opacity", "45"]]) {
      field(id).value = value;
      field(id).dispatchEvent(new window.Event("change"));
    }
    editor._setDraftColor("background_color", "#123456");
    const draft = { ...original, font_scale: 160, background_opacity: 45, background_color: "#123456" };
    for (const [key, value] of Object.entries(draft)) assert.equal(editor._config[key], value);
    field(apply ? "apply_color_editor" : "back_from_color_editor").click();
    assert.ok(field("font_scale").closest(".color-step.hidden"));
    if (!apply) assert.deepEqual(editor._config, original);
    else for (const [key, value] of Object.entries(draft)) assert.equal(editor._config[key], value);
  }
});

test("font reset previews 100%, supports Back and preserves other appearance settings", () => {
  const editor = new Editor();
  const original = {
    device_id: "office", font_scale: 155, use_theme_font: true,
    background_opacity: 65, background_color: "#123456",
  };
  editor._config = original;
  editor._hass = { language: "de", states: {} };
  editor._dispatchConfig = (config) => { editor._config = config; };
  editor._render();
  const field = (id) => editor.shadowRoot.getElementById(id);
  for (const apply of [false, true]) {
    field("open_color_editor").click();
    assert.equal(field("font_scale").value, "155");
    field("reset_font_scale").click();
    assert.equal(field("font_scale").value, "100");
    assert.equal(editor.shadowRoot.querySelector('output[for="font_scale"]').textContent, "100%");
    assert.equal(editor._config.font_scale, undefined);
    field(apply ? "apply_color_editor" : "back_from_color_editor").click();
    assert.equal(editor._config.font_scale, apply ? undefined : 155);
    for (const key of ["use_theme_font", "background_opacity", "background_color"]) {
      assert.equal(editor._config[key], original[key]);
    }
  }
});

for (const [model, uplink] of [
  ["UHDIW", 5], ["UAIW6", 5], ["U6IW", 5], ["U6ENTIW", 5],
  ["U7IW", 3], ["UAP-AC-IW", 3], ["U7IWP", 3], ["UAPA6A5", 3], ["G7IW", 3], ["U7-IW", 3],
]) {
  test(`#353 ${model} keeps all LAN ports with only LAN 1 and uplink data`, async () => {
    const { card } = await fixture(model, { ap_compact_view: true, dynamic_port_details: true }, false, [], [1, uplink]);
    update(card, { "sensor.port_1_link_speed": state(100, { unit_of_measurement: "Mbit/s" }), [`sensor.port_${uplink}_link_speed`]: state(1000, { unit_of_measurement: "Mbit/s" }) });
    const buttons = [...card.shadowRoot.querySelectorAll(".integrated-port-section .port")];
    const keys = ["uplink", ...Array.from({ length: uplink - 1 }, (_, i) => `port-${i + 1}`)];
    const { numbered, specials } = card._buildSlotData(card._ctx);
    assert.equal(specials[0].port, uplink);
    assert.equal(specials[0].poe_power_entity, null);
    assert.equal(numbered[0].poe_switch_entity, "switch.port_1_poe");
    assert.deepEqual(card._ctx.layout.poePortRange, [1, 1]);
    assert.deepEqual(buttons.map((button) => button.dataset.key), keys);
    assert.ok(buttons[0].querySelector(".speed-1000"));
    const editor = new Editor();
    editor._hass = card._hass;
    editor._config = { ...card._config, default_uplink_port: `port-${uplink}` };
    editor._deviceCtx = card._ctx;
    editor._render();
    const options = [...editor.shadowRoot.querySelectorAll("#default_uplink_port option")].slice(2);
    assert.deepEqual(options.map((option) => option.value), keys);
    assert.ok(options[0].textContent.includes(`Port ${uplink}`));
    assert.ok(options[0].hasAttribute("selected"));
  });
}

test("#353 manual speed sensors cannot add PoE output to UHDIW LAN 2–4 or the uplink", async () => {
  const ports = [1, 2, 3, 4, 5];
  const config = Object.fromEntries(ports.map((n) => [`port_${n}`, `sensor.port_${n}_link_speed`]));
  const { card } = await fixture("UHDIW", config, false, [], ports);
  update(card, Object.fromEntries(ports.map((n) => [`switch.port_${n}_poe`, state("on")])));
  const { numbered, specials } = card._buildSlotData(card._ctx);
  for (const slot of [...numbered, ...specials]) {
    assert.equal(slot.speed_entity, `sensor.port_${slot.port}_link_speed`);
    assert.equal(slot.poe_switch_entity, slot.port === 1 ? "switch.port_1_poe" : null);
    assert.equal(slot.poe_power_entity, slot.port === 1 ? "sensor.port_1_poe_power" : null);
    assert.equal(slot.power_cycle_entity, slot.port === 1 ? "button.port_1_power_cycle" : null);
  }
});

for (const model of ["UAIW6", "USW48P", "UDMPRO"]) {
  test(`${model}: changing and clearing a manual link restores the original PoE target`, async () => {
    const { card, calls } = await fixture(model);
    const original = structuredClone(card._ctx.numberedPorts);
    const config = { ...card._config };
    const port = () => card._buildSlotData(card._ctx).numbered.find((slot) => slot.port === 1);
    const initial = structuredClone(port());
    card._selectKey(initial.key);
    update(card, {
      "sensor.other_link_speed": state(100),
      "sensor.other_rx": state(15),
      "sensor.other_tx": state(20),
      "sensor.other_poe_power": state(3),
      "switch.other_poe": state("on"),
      "sensor.speed_only": state(1000),
    });
    const checkToggle = (target) => {
      card.shadowRoot.querySelector('[data-action="toggle-poe"]').click();
      assert.deepEqual(calls.pop(), ["switch", "toggle", { entity_id: target }]);
      assert.equal(calls.length, 0);
    };
    card.setConfig({ ...config, port_1: "sensor.other_link_speed" });
    checkToggle("switch.other_poe");
    card.setConfig({ ...config, port_1: "sensor.speed_only" });
    checkToggle("switch.port_1_poe");
    assert.equal(port().rx_entity, initial.rx_entity);
    assert.equal(port().tx_entity, initial.tx_entity);
    assert.equal(port().poe_power_entity, initial.poe_power_entity);

    card.setConfig({ ...config, port_1: "sensor.other_link_speed" });
    card.setConfig(config);
    checkToggle("switch.port_1_poe");
    assert.deepEqual(port(), initial);
    assert.deepEqual(card._ctx.numberedPorts, original);
  });
}

test("removing a manual mapping restores the speed sensor on its original port", async () => {
  const { card } = await fixture("USW48P");
  const config = { ...card._config };
  const speeds = () => card._buildSlotData(card._ctx).numbered.slice(0, 2).map((slot) => slot.speed_entity);
  card.setConfig({ ...config, port_1: "sensor.port_2_link_speed" });
  assert.deepEqual(speeds(), ["sensor.port_2_link_speed", null]);
  card.setConfig(config);
  assert.deepEqual(speeds(), ["sensor.port_1_link_speed", "sensor.port_2_link_speed"]);
});

test("clearing a manual link removes a PoE button that only the override supplied", async () => {
  const { card } = await fixture("USW48P");
  const config = { ...card._config };
  card._selectKey("port-2");
  const toggle = () => card.shadowRoot.querySelector('[data-action="toggle-poe"]');
  assert.equal(toggle(), null);
  update(card, { "sensor.other_link_speed": state(1000), "switch.other_poe": state("off") });
  card.setConfig({ ...config, port_2: "sensor.other_link_speed" });
  assert.equal(toggle().dataset.entity, "switch.other_poe");
  card.setConfig(config);
  assert.equal(toggle(), null);
});

test("external port clients stay live when HA replaces entries in the same states object", async () => {
  const { card } = await fixture("USW48P");
  const hass = card._hass;
  card.hass = hass;
  const id = "device_tracker.laptop";
  const attrs = { sw_mac: mac, switch_port: 1, friendly_name: "Desk laptop" };
  const refresh = () => { card.hass = hass; };
  hass.states[id] = state("home", attrs);
  refresh();
  assert.match(card.shadowRoot.innerHTML, /Port 1[^"\n]*Desk laptop/);
  hass.states[id] = state("home", { ...attrs, switch_port: 2 });
  refresh();
  assert.match(card.shadowRoot.innerHTML, /Port 2[^"\n]*Desk laptop/);
  hass.states[id] = state("not_home", attrs);
  refresh();
  assert.doesNotMatch(card.shadowRoot.innerHTML, /Desk laptop/);
  hass.states[id] = state("home", attrs);
  refresh();
  assert.match(card.shadowRoot.innerHTML, /Desk laptop/);
  delete hass.states[id];
  refresh();
  assert.doesNotMatch(card.shadowRoot.innerHTML, /Desk laptop/);
});

test("APs without a port panel skip external client scans", async () => {
  const { card } = await fixture("U7PRO");
  update(card, {});
  const states = new Proxy({
    ...card._hass.states,
    "device_tracker.mobile": state("home", { parent_mac: mac, friendly_name: "Mobile" }),
  }, {
    ownKeys() { assert.fail("An AP without ports must not enumerate all HA states"); },
  });
  expectRetained(card, () => { card.hass = { ...card._hass, states }; });
});

test("port clients use parent text only when no valid parent MAC is available", async () => {
  const { card } = await fixture("USW48P");
  update(card, {});
  const id = "sensor.office_port_1_clients";
  const attrs = { connected_to: "Office port 1", clients: ["Workstation"] };
  update(card, { [id]: state(1, attrs) });
  assert.match(card.shadowRoot.innerHTML, /Port 1[^"\n]*Workstation/);
  update(card, { [id]: state(1, { ...attrs, parent_mac: "11:22:33:44:55:66" }) });
  assert.doesNotMatch(card.shadowRoot.innerHTML, /Workstation/);
  update(card, { [id]: state(1, { ...attrs, connected_to: "", network_device_mac: mac }) });
  assert.match(card.shadowRoot.innerHTML, /Port 1[^"\n]*Workstation/);
});

for (const model of ["USW48P", "UDMPRO"]) {
  test(`${model}: port confirmation preserves the exact label and toggles only once`, async (t) => {
    const name = 'Rack <A> "$&"';
    const { card, calls } = await fixture(model, { port_name: { 1: name } });
    card.shadowRoot.querySelector('[data-key="port-1"]').click();
    const toggle = () => card.shadowRoot.querySelector('[data-action="toggle-port"]').click();
    const confirm = t.mock.method(window, "confirm", () => false);
    toggle();
    assert.deepEqual(calls, []);
    assert.equal(confirm.mock.calls[0].arguments[0], `Disable port?\n\nDo you really want to disable ${name}?`);
    confirm.mock.mockImplementation(() => true);
    toggle();
    assert.deepEqual(calls, [["switch", "toggle", { entity_id: "switch.port_1" }]]);
  });
}

test("offline port details and tooltips use the localized link label", async () => {
  const { card } = await fixture("USW48P");
  card._selectKey("port-1");
  update(card, { "sensor.port_1_link_speed": state(0, { unit_of_measurement: "Mbit/s" }) });
  for (const [language, label] of [["en", "No link"], ["de-DE", "Kein Link"], ["pl", "Brak połączenia"]]) {
    card.hass = { ...card._hass, language };
    const detail = card.shadowRoot.querySelector(".detail-grid .detail-value.offline");
    assert.equal(detail.textContent.trim(), label);
    const tooltip = card.shadowRoot.querySelector('[data-key="port-1"]').getAttribute("title");
    assert.ok(tooltip.includes(label), tooltip);
  }
});

test("port diagnostics run only when requested and report current traffic", async (t) => {
  const { card } = await fixture("USW48P");
  const snapshot = t.mock.method(card, "_buildPortDebugSnapshot");
  const log = t.mock.method(card, "_log", () => {});
  card._contextLoadedAt = 0;
  await card._ensureLoaded();
  assert.equal(snapshot.mock.callCount(), 0);

  card.setConfig({ ...card._config, log_level: "debug" });
  update(card, { "sensor.port_2_rx": state(12, { unit_of_measurement: "Mbit/s" }) });
  card._contextLoadedAt = 0;
  await card._ensureLoaded();
  assert.equal(snapshot.mock.callCount(), 1);
  const summary = log.mock.calls.find((call) => call.arguments[1] === "context loaded").arguments[2];
  assert.equal(summary.ports_with_traffic, 1);
  assert.deepEqual(summary.top_traffic, [{ port: 2, rx: 12, tx: 0 }]);
  assert.ok(log.mock.calls.some((call) => call.arguments[1] === "port snapshot"));
});

test("changing card styles restores legacy LED timing and default fonts independently", async () => {
  const { card } = await fixture("USW48P");
  const styles = () => card.shadowRoot.querySelector("style").textContent;
  const initial = styles();
  card.setConfig({ device_id: "device", use_theme_font: true, port_led_blink_speed: 0.6, port_led_blink_speed_sfp: 0.2 });
  assert.match(styles(), /--ha-font-family-body/);
  assert.match(styles(), /udc-port-link-blink 0\.6s/);
  assert.match(styles(), /udc-port-link-blink 0\.2s/);
  card.setConfig({ device_id: "device", port_led_blink_speed: 0.6 });
  assert.doesNotMatch(styles(), /--ha-font-family-body/);
  assert.equal(styles().match(/udc-port-link-blink 0\.6s/g).length, 2);
  card.setConfig({ device_id: "device" });
  assert.equal(styles(), initial);
});

for (const model of ["U6IW", "UDR7"]) {
  test(`${model}: switching renderers keeps the port selection and binds each action once`, async () => {
    const { card, calls } = await fixture(model);
    for (const [step, mode] of ["combined", "network", "ap", "combined"].entries()) {
      card.setConfig({ ...card._config, device_layout: mode });
      const root = card.shadowRoot;
      assert.equal(!!root.querySelector(".ap-card"), mode !== "network", mode);
      assert.equal(!!root.querySelector(".integrated-port-section"), mode === "combined", mode);
      if (mode === "ap") {
        assert.equal(root.querySelector(".port"), null);
      } else {
        const port = root.querySelector('[data-key="port-2"]');
        assert.ok(port, mode);
        if (step === 0) port.click();
        assert.equal(card._selectedKey, "port-2");
        assert.ok(root.querySelector('[data-key="port-2"].selected'));
      }
      card._render();
      calls.length = 0;
      root.querySelector('[data-action="reboot-device"]').click();
      assert.deepEqual(calls, [["button", "press", { entity_id: "button.reboot" }]]);
    }
  });
}
