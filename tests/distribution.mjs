import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseHTML } from "linkedom";

test("the release file alone renders existing cards and preserves settings in the editor", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "unifi-card-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  cpSync(new URL("../src", import.meta.url), join(cwd, "src"), { recursive: true });
  const build = fileURLToPath(new URL("../build.js", import.meta.url));
  const bundle = join(cwd, "dist", "unifi-device-card.js");
  execFileSync(process.execPath, [build], {
    cwd,
    env: { ...process.env, VERSION: "", GITHUB_EVENT_NAME: "release", GITHUB_REF_NAME: "v1.0.12" },
  });
  assert.deepEqual(readdirSync(join(cwd, "dist")), ["unifi-device-card.js"]);
  assert.ok(readFileSync(bundle, "utf8").startsWith("/* UniFi Device Card 1.0.12 */"));
  rmSync(join(cwd, "src"), { recursive: true });

  const { window } = parseHTML("<html><body></body></html>");
  globalThis.window = window;
  for (const key of ["document", "HTMLElement", "customElements", "CustomEvent"]) {
    globalThis[key] = window[key];
  }
  globalThis.requestAnimationFrame = () => {};
  await import(pathToFileURL(bundle));
  const Card = window.customElements.get("unifi-device-card");
  assert.ok(window.customCards.some(({ type }) => type === "unifi-device-card"));

  for (const [model, selector, options] of [
    ["UDMPRO", ".port", { show_speedtest: true, port_1: "sensor.link_speed" }],
    ["USWPRO8POE", ".port", { port_name: { 1: "NAS" }, lag_groups: [{ name: "NAS", ports: [1, 2] }] }],
    ["U7PRO", ".ap-device", { show_uplink_metrics: true }],
    ["USPDA2B", ".ups-outlet-port", { dynamic_port_details: true }],
    ["USPPDUP", ".power-outlet-port", { default_outlet: 2 }],
  ]) {
    const config = {
      type: "custom:unifi-device-card", fake_device: true, device_id: `fake:${model}`,
      font_scale: 120, ...options,
    };
    const expected = structuredClone(config);
    const card = new Card();
    const editor = Card.getConfigElement();
    const hass = { language: "en", states: {} };
    card.setConfig(config);
    card.hass = hass;
    editor.setConfig(config);
    editor.hass = hass;
    await new Promise(setImmediate);
    assert.ok(card.shadowRoot.querySelector(selector), model);
    assert.ok(card.shadowRoot.querySelector("style"), model);
    let saved;
    editor.addEventListener("config-changed", (event) => { saved = event.detail.config; });
    const checkbox = editor.shadowRoot.getElementById("show_name");
    checkbox.checked = false;
    checkbox.dispatchEvent(new window.Event("change", { bubbles: true }));
    assert.deepEqual(saved, { ...expected, show_name: false }, model);
  }
});
