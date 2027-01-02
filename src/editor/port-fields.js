import { clampApScale, clampPortSize, normalizePositivePortNumbers } from "../helpers/configuration.js";
import {
  getDefaultPortCandidates,
  isApPortPanelAvailable,
  mergePortsWithLayout,
} from "../helpers/port-layout.js";
import { escapeHtml, escapeAttr } from "./html.js";
import {
  slotDropdownLabel,
  buildGatewayRoleOptions,
  roleSelectionsConflict,
  portLedBlinkRate,
  collectLayoutPorts,
  resolveSelectedSpecialPorts,
} from "./ports.js";

function gatewayControlsHTML(editor) {
  const deviceId = editor._config?.device_id || "";
  const selectedDevice = editor._devices.find((d) => d.id === deviceId) || null;
  const isGateway = editor._deviceCtx?.type === "gateway" || selectedDevice?.type === "gateway";

  if (!isGateway) return "";

  const layout = editor._deviceCtx?.layout;
  if (!layout) {
    return `
        <div class="field">
          <label>${escapeHtml(editor._t("editor_wan_port_label"))}</label>
          <select id="wan_port" disabled>
            <option value="auto">${escapeHtml(editor._t("editor_device_loading"))}</option>
          </select>
          <div class="hint">${escapeHtml(editor._t("editor_wan_port_hint"))}</div>
        </div>

        <div class="field">
          <label>${escapeHtml(editor._t("editor_wan2_port_label"))}</label>
          <select id="wan2_port" disabled>
            <option value="auto">${escapeHtml(editor._t("editor_device_loading"))}</option>
          </select>
          <div class="hint">${escapeHtml(editor._t("editor_wan2_port_hint"))}</div>
        </div>
      `;
  }

  const wanOptions = buildGatewayRoleOptions(layout, (k) => editor._t(k));
  const wan2Options = buildGatewayRoleOptions(layout, (k) => editor._t(k), { includeNone: true });

  const selectedWan = editor._config?.wan_port || "auto";
  let selectedWan2 = editor._config?.wan2_port || "auto";

  if (roleSelectionsConflict(selectedWan, "wan", selectedWan2, "wan2", layout)) {
    selectedWan2 = "none";
  }

  return `
      <div class="field">
        <label>${escapeHtml(editor._t("editor_wan_port_label"))}</label>
        <select id="wan_port">
          ${wanOptions
            .map(
              (opt) =>
                `<option value="${escapeAttr(opt.value)}" ${opt.value === selectedWan ? "selected" : ""}>${escapeHtml(opt.label)}</option>`
            )
            .join("")}
        </select>
        <div class="hint">${escapeHtml(editor._t("editor_wan_port_hint"))}</div>
      </div>

      <div class="field">
        <label>${escapeHtml(editor._t("editor_wan2_port_label"))}</label>
        <select id="wan2_port">
          ${wan2Options
            .map((opt) => {
              const disabled =
                roleSelectionsConflict(selectedWan, "wan", opt.value, "wan2", layout);

              return `<option value="${escapeAttr(opt.value)}" ${opt.value === selectedWan2 ? "selected" : ""} ${
                disabled ? "disabled" : ""
              }>${escapeHtml(opt.label)}</option>`;
            })
            .join("")}
        </select>
        <div class="hint">${escapeHtml(editor._t("editor_wan2_port_hint"))}</div>
      </div>
    `;
}

export function renderPortFields(editor, selectedType) {
  const isApDevice = selectedType === "access_point";
  const isSwitchDevice = selectedType === "switch";
  const isUpsDevice = selectedType === "ups";
  const isSwitchOrGateway = isSwitchDevice || selectedType === "gateway";
  const supportsIntegratedPorts = isApDevice && isApPortPanelAvailable(
    editor._deviceCtx?.layout,
    editor._deviceCtx?.numberedPorts
  );
  const supportsHybridLayouts = editor._deviceCtx?.layout?.supportsHybridLayouts === true;
  const supportsLayoutSelection = supportsIntegratedPorts || supportsHybridLayouts;
  const supportsApLayout = isApDevice || supportsHybridLayouts;
  const deviceLayout = ["combined", "network", "ap"].includes(editor._config?.device_layout)
    ? editor._config.device_layout
    : (editor._config?.integrated_ports === false ? "ap" : "combined");
  const showTelemetry = editor._config?.show_telemetry !== false;
  const showPanel = editor._config?.show_panel !== false;
  const dynamicPortDetails = editor._config?.dynamic_port_details === true;
  const savedPort = editor._config?.default_uplink_port || "";
  const defaultUplinkPort = isApDevice && editor._deviceCtx?.layout?.specialSlots?.some(
    (slot) => slot.key === "uplink" && savedPort === `port-${slot.port}`
  ) ? "uplink" : savedPort;
  const portLedBlink = editor._config?.port_led_blink === true;
  const portLedBlinkRj45 = editor._config?.port_led_blink_rj45 !== false;
  const portLedBlinkSfp = editor._config?.port_led_blink_sfp !== false;
  const portLedBlinkRateRj45 = portLedBlinkRate(editor._config?.port_led_blink_speed_rj45 ?? editor._config?.port_led_blink_speed);
  const portLedBlinkRateSfp = portLedBlinkRate(editor._config?.port_led_blink_speed_sfp ?? editor._config?.port_led_blink_speed);
  const forceSequentialPorts = editor._config?.force_sequential_ports === true;
  const portsPerRow = editor._config?.ports_per_row || "";
  const portSize = clampPortSize(editor._config?.port_size);
  const apScale = clampApScale(editor._config?.ap_scale);
  const apCompactView = editor._config?.ap_compact_view === true;
  const apCompactShowHeaderTelemetry = showTelemetry && editor._config?.ap_compact_show_header_telemetry === true;
  const editSpecialPorts =
    editor._config?.edit_special_ports === true ||
    !!editor._config?.wan_port ||
    !!editor._config?.wan2_port;
  const availablePortSlots = mergePortsWithLayout(editor._deviceCtx?.layout, editor._deviceCtx?.numberedPorts || []);
  const discoveredPorts = availablePortSlots
    .map((slot) => slot?.port)
    .filter((port) => Number.isInteger(port) && port > 0);
  const selectableSpecialPorts = Array.from(
    new Set([...collectLayoutPorts(editor._deviceCtx?.layout), ...discoveredPorts])
  ).sort((a, b) => a - b);
  const selectedTrustedLinkSpeedPorts = normalizePositivePortNumbers(editor._config?.trust_link_speed_ports);
  const selectedSpecialPorts = editSpecialPorts
    ? resolveSelectedSpecialPorts(editor._config, editor._deviceCtx?.layout)
    : [];
  const uplinkPortOptions = getDefaultPortCandidates(
    selectedType,
    editor._deviceCtx?.layout,
    editor._deviceCtx?.layout?.specialSlots,
    availablePortSlots
  );
  const defaultPortLabelKey = supportsIntegratedPorts
    ? "editor_default_port_label"
    : "editor_default_uplink_port_label";
  const defaultPortAutoKey = supportsIntegratedPorts
    ? "editor_default_port_auto"
    : "editor_default_uplink_port_auto";
  const defaultPortHintKey = supportsIntegratedPorts
    ? "editor_default_port_hint"
    : "editor_default_uplink_port_hint";

  return `${isSwitchOrGateway ? `
        <div class="field">
          <label>${escapeHtml(editor._t("editor_panel_toggle_label"))}</label>
          <label class="checkbox-row">
            <input id="show_panel_label" type="checkbox" ${editor._config?.show_panel_label !== false ? "checked" : ""}>
            <span>${escapeHtml(editor._t("editor_show_panel_label_text"))}</span>
          </label>
          <label class="checkbox-row">
            <input id="show_panel" type="checkbox" ${showPanel ? "checked" : ""}>
            <span>${escapeHtml(editor._t("editor_panel_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(editor._t("editor_panel_toggle_hint"))}</div>
        </div>` : ""}

        ${(isSwitchOrGateway || supportsIntegratedPorts) && uplinkPortOptions.length ? `
        <div class="field">
          <details id="default_uplink_port_details" class="port-toggle-details" ${editor._defaultUplinkPortExpanded ? "open" : ""}>
            <summary>${escapeHtml(editor._t(defaultPortLabelKey))}</summary>
            <select id="default_uplink_port">
              <option value="" ${defaultUplinkPort ? "" : "selected"}>${escapeHtml(editor._t("editor_default_uplink_port_legacy"))}</option>
              <option value="auto" ${defaultUplinkPort === "auto" ? "selected" : ""}>${escapeHtml(editor._t(defaultPortAutoKey))}</option>
              ${uplinkPortOptions.map((slot) => `
                <option value="${escapeAttr(slot.key)}" ${defaultUplinkPort === slot.key ? "selected" : ""}>${escapeHtml(slotDropdownLabel(slot, (key) => editor._t(key)))}</option>
              `).join("")}
            </select>
            <div class="hint">${escapeHtml(editor._t(defaultPortHintKey))}</div>
          </details>
        </div>` : ""}

        ${(isUpsDevice || isSwitchOrGateway || supportsIntegratedPorts) ? `
        <div class="field">
          <label>${escapeHtml(editor._t("editor_dynamic_port_details_label"))}${isUpsDevice ? " (LAN)" : ""}</label>
          <label class="checkbox-row">
            <input id="dynamic_port_details" type="checkbox" ${dynamicPortDetails ? "checked" : ""}>
            <span>${escapeHtml(editor._t("editor_dynamic_port_details_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(editor._t("editor_dynamic_port_details_hint"))}</div>
        </div>` : ""}

        ${(isSwitchOrGateway || supportsIntegratedPorts) ? `
        <div class="field">
          <details id="port_led_blink_details" class="port-toggle-details" ${editor._portLedBlinkExpanded ? "open" : ""}>
            <summary>${escapeHtml(editor._t("editor_port_led_blink_label"))}</summary>
            <label class="checkbox-row">
              <input id="port_led_blink" type="checkbox" ${portLedBlink ? "checked" : ""}>
              <span>${escapeHtml(editor._t("editor_port_led_blink_text"))}</span>
            </label>
            ${portLedBlink ? `
              ${[["rj45", portLedBlinkRj45, portLedBlinkRateRj45], ["sfp", portLedBlinkSfp, portLedBlinkRateSfp]].map(([media, enabled, rate]) => `
                <div class="nested-field">
                  <label class="checkbox-row">
                    <input id="port_led_blink_${media}" type="checkbox" ${enabled ? "checked" : ""}>
                    <span>${escapeHtml(editor._t(`editor_port_led_blink_${media}_text`))}</span>
                  </label>
                  ${enabled ? `
                    <label for="port_led_blink_speed_${media}">${escapeHtml(editor._t("editor_port_led_blink_speed_label"))}: <span id="port_led_blink_rate_${media}">${escapeHtml(rate)}×/s</span></label>
                    <input id="port_led_blink_speed_${media}" type="range" min="1" max="10" step="1" value="${escapeAttr(rate)}">
                  ` : ""}
                </div>
              `).join("")}
            ` : ""}
            <div class="hint">${escapeHtml(editor._t("editor_port_led_blink_hint"))}</div>
          </details>
        </div>` : ""}

        ${(isSwitchDevice || supportsIntegratedPorts) ? `
        <div class="field">
          <label>${escapeHtml(editor._t("editor_ports_per_row_label"))}</label>
          <input id="ports_per_row" type="text" inputmode="numeric" value="${escapeAttr(portsPerRow)}">
          <div class="hint">${escapeHtml(editor._t("editor_ports_per_row_hint"))}</div>
        </div>` : ""}

        ${(isSwitchOrGateway || supportsIntegratedPorts) ? `
        <div class="field">
          <label>${escapeHtml(editor._t("editor_port_size_label"))}: ${escapeHtml(portSize)}px</label>
          <input id="port_size" type="range" min="24" max="52" step="1" value="${escapeAttr(portSize)}">
          <div class="hint">${escapeHtml(editor._t("editor_port_size_hint"))}</div>
        </div>` : ""}

        ${(isSwitchOrGateway || supportsIntegratedPorts) ? `
        <div class="field">
          <details id="trust_link_speed_ports_details" class="port-toggle-details" ${editor._trustLinkSpeedPortsExpanded ? "open" : ""}>
            <summary>${escapeHtml(editor._t("editor_trust_link_speed_ports_label"))}</summary>
            <div id="trust_link_speed_ports_list" class="port-toggle-list">
              ${selectableSpecialPorts
                .map((port) => `<button type="button" class="port-toggle ${selectedTrustedLinkSpeedPorts.includes(port) ? "selected" : ""}" data-port="${escapeAttr(port)}">${escapeHtml(editor._t("port_label"))} ${escapeHtml(port)}</button>`)
                .join("")}
            </div>
            <div class="hint">${escapeHtml(editor._t("editor_trust_link_speed_ports_hint"))}</div>
          </details>
        </div>` : ""}

        ${supportsLayoutSelection ? `
        <div class="field">
          <label>${escapeHtml(editor._t("editor_device_layout_label"))}</label>
          <select id="device_layout">
            <option value="combined" ${deviceLayout === "combined" ? "selected" : ""}>${escapeHtml(editor._t("editor_device_layout_combined"))}</option>
            <option value="network" ${deviceLayout === "network" ? "selected" : ""}>${escapeHtml(editor._t("editor_device_layout_network"))}</option>
            <option value="ap" ${deviceLayout === "ap" ? "selected" : ""}>${escapeHtml(editor._t("editor_device_layout_ap"))}</option>
          </select>
          <div class="hint">${escapeHtml(editor._t("editor_device_layout_hint"))}</div>
        </div>` : ""}

        ${supportsApLayout ? `
        <div class="field">
          <label>${escapeHtml(editor._t("editor_ap_compact_toggle_label"))}</label>
          <label class="checkbox-row">
            <input id="ap_compact_view" type="checkbox" ${apCompactView ? "checked" : ""}>
            <span>${escapeHtml(editor._t("editor_ap_compact_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(editor._t("editor_ap_compact_toggle_hint"))}</div>
        </div>

        ${apCompactView ? `
        <div class="field">
          <label>${escapeHtml(editor._t("editor_ap_compact_header_telemetry_label"))}</label>
          <label class="checkbox-row">
            <input id="ap_compact_show_header_telemetry" type="checkbox" ${apCompactShowHeaderTelemetry ? "checked" : ""} ${showTelemetry ? "" : "disabled"}>
            <span>${escapeHtml(editor._t("editor_ap_compact_header_telemetry_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(editor._t("editor_ap_compact_header_telemetry_hint"))}</div>
        </div>` : ""}

        ${!apCompactView ? `
        <div class="field">
          <label>${escapeHtml(editor._t("editor_ap_scale_label"))}: ${escapeHtml(apScale)}%</label>
          <input id="ap_scale" type="range" min="25" max="140" step="1" value="${escapeAttr(apScale)}">
          <div class="hint">${escapeHtml(editor._t("editor_ap_scale_hint"))}</div>
        </div>` : ""}` : ""}

        ${isSwitchOrGateway ? `
        <div class="field">
          <label class="checkbox-row">
            <input id="edit_special_ports" type="checkbox" ${editSpecialPorts ? "checked" : ""}>
            <span>${escapeHtml(editor._t("editor_edit_special_ports_toggle"))}</span>
          </label>
          <div class="hint">${escapeHtml(editor._t("editor_edit_special_ports_toggle_hint"))}</div>
        </div>

        ${editSpecialPorts ? `
        ${gatewayControlsHTML(editor)}

        <div class="field">
          <label>${escapeHtml(editor._t("editor_custom_special_ports_label"))}</label>
          <div id="special_ports_list" class="port-toggle-list">
            ${selectableSpecialPorts
              .map((port) => `<button type="button" class="port-toggle ${selectedSpecialPorts.includes(port) ? "selected" : ""}" data-port="${escapeAttr(port)}">${escapeHtml(editor._t("port_label"))} ${escapeHtml(port)}</button>`)
              .join("")}
          </div>
          <div class="hint">${escapeHtml(editor._t("editor_custom_special_ports_hint"))}</div>
        </div>` : ""}

        <div class="field">
          <label class="checkbox-row">
            <input id="force_sequential_ports" type="checkbox" ${forceSequentialPorts ? "checked" : ""}>
            <span>${escapeHtml(editor._t("editor_force_sequential_ports_label"))}</span>
          </label>
          <div class="hint">${escapeHtml(editor._t("editor_force_sequential_ports_hint"))}</div>
        </div>
        ` : ""}`;
}
