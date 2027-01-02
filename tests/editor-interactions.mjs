import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";

const { window } = parseHTML("<html><body></body></html>");
for (const key of ["document", "HTMLElement", "customElements", "CustomEvent"]) {
  globalThis[key] = window[key];
}
globalThis.window = window;
await import("../src/unifi-device-card-editor.js");

const flush = () => new Promise(setImmediate);

// Feed each real config-changed event back through setConfig as Lovelace does.
async function fixture(model, options = {}) {
  const editor = document.createElement("unifi-device-card-editor");
  let config = { fake_device: true, device_id: `fake:${model}`, ...options };
  editor.setConfig(config);
  editor.hass = { language: "en", states: {} };
  await flush();
  const root = editor.shadowRoot;
  let changes = 0;
  editor.addEventListener("config-changed", (event) => {
    changes++;
    config = event.detail.config;
    editor.setConfig(config);
  });

  function change(id, value, type = "change") {
    const field = root.getElementById(id);
    assert.ok(field, id);
    const before = changes;
    if (field.tagName === "SELECT") {
      const option = [...field.options].find((item) => item.value === value);
      assert.ok(option, `${id}: ${value}`);
      option.selected = true;
    } else if (field.type === "checkbox") {
      field.checked = value;
    } else {
      field.value = value;
    }
    field.dispatchEvent(new window.Event(type, { bubbles: true }));
    assert.equal(changes, before + 1, id);
    return config;
  }
  return { root, change, config: () => config };
}

test("editor resets device-specific ports on device changes and keeps custom titles", async () => {
  const { change, root } = await fixture("UDMPRO", {
    name: "Rack", wan_port: "port_3", edit_special_ports: true, special_ports: [3],
    default_uplink_port: "wan", trust_link_speed_ports: [3], port_1: "sensor.old_link_speed",
    font_scale: 120, port_size: 40,
  });
  assert.equal(change("show_name", false).port_1, "sensor.old_link_speed");
  const result = change("device_id", "fake:U6IW");
  assert.equal(result.device_id, "fake:U6IW");
  for (const key of ["wan_port", "special_ports", "default_uplink_port", "trust_link_speed_ports", "port_1"]) {
    assert.equal(result[key], undefined, key);
  }
  assert.equal(result.name, "Rack");
  assert.equal(result.font_scale, 120);
  assert.equal(result.port_size, 40);
  await flush();
  assert.ok(root.getElementById("show_uplink_metrics"));
  assert.equal(root.getElementById("show_speedtest"), null);
});

test("gateway editor prevents WAN and WAN2 from sharing a physical jack", async () => {
  const { change, root } = await fixture("UGW4");
  assert.deepEqual(change("edit_special_ports", true).special_ports, [1, 2, 5, 6]);
  assert.ok(root.querySelector('#wan2_port option[value="wan"]').hasAttribute("disabled"));
  assert.equal(change("wan2_port", "port_3").wan2_port, "port_3");
  assert.equal(change("wan_port", "port_3").wan2_port, "none");
  assert.equal(change("wan_port", "auto").wan_port, undefined);
  assert.equal(change("wan2_port", "auto").wan2_port, undefined);
  assert.equal(change("wan_port", "wan2").wan2_port, "none");
  assert.ok(root.querySelector('#wan2_port option[value="auto"]').hasAttribute("disabled"));
});

test("switch editor respects row limits and restores defaults when inputs are cleared", async () => {
  const { change } = await fixture("USW48P");
  assert.equal(change("name", "Rack 2", "input").name, "Rack 2");
  assert.equal(change("ports_per_row", "30", "input").ports_per_row, 24);
  assert.equal(change("force_sequential_ports", true).force_sequential_ports, true);
  assert.equal(change("ports_per_row", "8", "input").ports_per_row, 8);
  assert.equal(change("ports_per_row", "", "input").ports_per_row, undefined);
  assert.equal(change("force_sequential_ports", false).force_sequential_ports, undefined);
  assert.equal(change("name", "", "input").name, undefined);
});

test("switch editor saves explicit empty special rows and sorts trusted ports", async () => {
  const { change, root, config } = await fixture("USW48P");
  const ports = change("edit_special_ports", true).special_ports;
  assert.deepEqual(ports, [49, 50, 51, 52]);
  for (const port of ports) root.querySelector(`#special_ports_list [data-port="${port}"]`).click();
  assert.deepEqual(config().special_ports, []);
  for (const port of [7, 2, 7, 4]) root.querySelector(`#trust_link_speed_ports_list [data-port="${port}"]`).click();
  assert.deepEqual(config().trust_link_speed_ports, [2, 4]);
  assert.deepEqual(config().special_ports, []);
  assert.equal(change("edit_special_ports", false).special_ports, undefined);
});

test("editor keeps LED rates independent and cleans up disabled blink settings", async () => {
  const { root, change, config } = await fixture("USW48P");
  assert.equal(change("port_led_blink", true).port_led_blink_speed_sfp, 0.2);
  const slider = root.getElementById("port_led_blink_speed_rj45");
  slider.value = "4";
  slider.dispatchEvent(new window.Event("input"));
  assert.equal(root.getElementById("port_led_blink_rate_rj45").textContent, "4×/s");
  assert.equal(change(slider.id, "4").port_led_blink_speed_rj45, 0.25);
  assert.equal(config().port_led_blink_speed_sfp, 0.2);
  assert.equal(change("port_led_blink_rj45", false).port_led_blink, true);
  change("port_led_blink_sfp", false);
  assert.ok(!Object.keys(config()).some((key) => key.startsWith("port_led_blink")));
});

test("AP editor switches layouts and removes compact-only settings on exit", async () => {
  const { change, root } = await fixture("U6IW", { show_uplink_metrics: true });
  assert.equal(change("ap_scale", "130").ap_scale, 130);
  assert.equal(change("ap_compact_view", true).ap_compact_view, true);
  assert.equal(change("ap_compact_show_header_telemetry", true).ap_compact_show_header_telemetry, true);
  assert.equal(change("ap_compact_view", false).ap_compact_show_header_telemetry, undefined);
  assert.equal(root.getElementById("ap_compact_show_header_telemetry"), null);
  assert.equal(root.getElementById("ap_scale").value, "130");
  assert.equal(change("device_layout", "network").device_layout, "network");
  assert.equal(change("device_layout", "combined").device_layout, undefined);
  assert.equal(change("default_uplink_port", "port-2").default_uplink_port, "port-2");
  assert.equal(change("dynamic_port_details", true).show_uplink_metrics, true);
});

test("editor applies custom button colors and resets just the chosen slot", async () => {
  const { change, root, config } = await fixture("UDMPRO", { font_scale: 135 });
  const click = (id) => root.getElementById(id).click();
  click("open_color_editor");
  change("button_theme_style", false);
  change("button_default_color", false);
  root.querySelector('[data-slot="button_color"]').click();
  change("color_picker_hex", "#abcdef");
  click("close_color_picker");
  root.querySelector('[data-slot="background_color"]').click();
  change("color_picker_raw", "#123");
  assert.equal(config().background_color, "#112233");
  click("reset_color_slot");
  click("close_color_picker");
  click("apply_color_editor");
  assert.equal(config().background_color, undefined);
  assert.equal(config().button_color, "#abcdef");
  click("open_color_editor");
  click("reset_all_colors");
  click("apply_color_editor");
  assert.equal(config().button_color, undefined);
  assert.equal(config().font_scale, 135);
});

test("appearance settings respect bounds and discard inactive custom button colors", async () => {
  const { change } = await fixture("U6IW", {
    ap_scale: "250", port_size: "10", background_opacity: -5,
    port_led_blink: true, port_led_blink_speed_rj45: 0.02,
    button_theme_style: false, button_default_color: true,
    button_secondary_color: "#ff0000", title_color: "#123456",
  });
  const result = change("show_name", false);
  assert.equal(result.ap_scale, 140);
  assert.equal(result.port_size, 24);
  assert.equal(result.background_opacity, 0);
  assert.equal(result.port_led_blink_speed_rj45, 0.1);
  assert.equal(result.button_theme_style, false);
  assert.equal(result.button_default_color, undefined);
  assert.equal(result.button_secondary_color, undefined);
  assert.equal(result.title_color, "#123456");
});

test("invalid size, opacity and LED speed inputs revert to defaults", async () => {
  const { change } = await fixture("USW48P", {
    ap_scale: "invalid", port_size: "invalid", background_opacity: "invalid",
    port_led_blink: true, port_led_blink_speed_sfp: "invalid",
  });
  const result = change("show_name", false);
  for (const key of ["ap_scale", "port_size", "background_opacity", "port_led_blink_speed_sfp"]) {
    assert.equal(result[key], undefined, key);
  }
});

test("consolidated previews select one option without rewriting saved IDs on unrelated edits", async () => {
  for (const [oldKey, key] of [["USW48P", "USL48P"], ["U7IW", "UAPACIW"], ["UDRULT", "UCGULTRA"], ["UDBSWITCH", "UDBS"]]) {
    const { root, change } = await fixture(oldKey);
    const selected = () => root.querySelector("#device_id option[selected]")?.value;
    assert.equal(selected(), `fake:${key}`);
    assert.equal(change("show_name", false).device_id, `fake:${oldKey}`);
    assert.equal(selected(), `fake:${key}`);
  }
});
