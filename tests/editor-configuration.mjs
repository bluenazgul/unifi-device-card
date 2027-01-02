import assert from "node:assert/strict";
import { test } from "node:test";

import { mergeEditorConfig } from "../src/editor/configuration.js";

test("editing a title keeps legacy YAML settings without mutating the input", () => {
  const config = Object.freeze({
    type: "custom:unifi-device-card",
    device_id: "office",
    port_1: "sensor.office_link_speed",
    port_led_blink: true,
    port_led_blink_speed: 0.5,
    edit_special_ports: true,
    special_ports: Object.freeze([]),
    dynamic_port_details: true,
    dynamic_outlet_details: false,
    card_mod: { style: "ha-card { padding: 0; }" },
  });
  const patch = Object.freeze({ name: "Office" });
  const layout = { specialSlots: [{ key: "wan", port: 4 }] };
  assert.deepEqual(mergeEditorConfig(config, patch, layout), { ...config, ...patch });
});

test("clearing appearance defaults leaves manually assigned ports and metrics intact", () => {
  const settings = { device_id: "gateway", port_2: "sensor.link_speed", show_speedtest: true };
  const config = { ...settings, font_scale: 120, background_opacity: 80 };
  assert.deepEqual(mergeEditorConfig(config, { font_scale: 100, background_opacity: 100 }), settings);
});
