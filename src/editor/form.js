import { EDITOR_STYLES } from "../editor-styles.js";
import {
  isDynamicOutletDetailsEnabled,
  isOutletDeviceType,
  normalizeUpsLayout,
} from "../helpers/configuration.js";
import { normalizeDefaultOutlet } from "../ups.js";
import { escapeHtml, escapeAttr } from "./html.js";
import { renderAppearanceFields } from "./appearance-fields.js";
import { renderPortFields } from "./port-fields.js";

export function renderEditorForm(editor, { deviceValue, selectedType, metricOption, isUpsDevice }) {
  const isApDevice = selectedType === "access_point";
  const isPowerDevice = selectedType === "power_distribution";
  const isOutletDevice = isOutletDeviceType(selectedType);
  const nameValue = editor._config?.name || "";
  const showName = editor._config?.show_name !== false;
  const showTelemetry = editor._config?.show_telemetry !== false;
  const upsLayout = normalizeUpsLayout(editor._config?.ups_layout);
  const showBackPanel = editor._config?.show_back_panel !== false;
  const dynamicOutletDetails = isDynamicOutletDetailsEnabled(editor._config);
  const colorStepOpen = editor._editorStep === "colors";

  return `
      ${EDITOR_STYLES}
      <div class="wrap">
        <div class="main-step ${colorStepOpen ? "hidden" : ""}">
        <div class="section-title">${escapeHtml(editor._t("editor_device_title"))}</div>

        <div class="field">
          <label>${escapeHtml(editor._t("editor_device_label"))}</label>
          <select id="device_id">
            <option value="">${escapeHtml(editor._t("editor_device_select"))}</option>
            ${editor._devices
              .map(
                (device) =>
                  `<option value="${escapeAttr(device.id)}" ${device.id === deviceValue ? "selected" : ""}>${escapeHtml(device.label)}</option>`
              )
              .join("")}
          </select>
          <div class="hint">${
            editor._loading
              ? escapeHtml(editor._t("editor_device_loading"))
              : editor._devices.length
              ? escapeHtml(editor._t("editor_hint"))
              : escapeHtml(editor._error || editor._t("editor_no_devices"))
          }</div>
        </div>

        <div class="field">
          <label>${escapeHtml(editor._t("editor_name_toggle_label"))}</label>
          <label class="checkbox-row">
            <input id="show_name" type="checkbox" ${showName ? "checked" : ""}>
            <span>${escapeHtml(editor._t("editor_name_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(editor._t("editor_name_toggle_hint"))}</div>
        </div>

        <div class="field">
          <label>${escapeHtml(editor._t("editor_name_label"))}</label>
          <input id="name" type="text" value="${escapeAttr(nameValue)}" ${showName ? "" : "disabled"}>
          <div class="hint">${escapeHtml(editor._t("editor_name_hint"))}</div>
        </div>

        <div class="field">
          <label>${escapeHtml(editor._t("editor_header_label"))}</label>
          <label class="checkbox-row">
            <input id="show_header" type="checkbox" ${editor._config?.show_header !== false ? "checked" : ""}>
            <span>${escapeHtml(editor._t("editor_show_header_text"))}</span>
          </label>
          <label class="checkbox-row">
            <input id="show_header_button" type="checkbox" ${editor._config?.show_header_button !== false ? "checked" : ""}>
            <span>${escapeHtml(editor._t("editor_show_header_button_text"))}</span>
          </label>
          <label class="checkbox-row">
            <input id="show_telemetry" type="checkbox" ${showTelemetry ? "checked" : ""}>
            <span>${escapeHtml(editor._t(isPowerDevice ? "editor_power_telemetry_text" : isUpsDevice ? "editor_ups_telemetry_text" : "editor_telemetry_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(editor._t(isPowerDevice ? "editor_power_telemetry_hint" : isUpsDevice ? "editor_ups_telemetry_hint" : "editor_telemetry_toggle_hint"))}</div>
        </div>

        ${metricOption ? `
        <div class="field">
          <label class="checkbox-row">
            <input id="${metricOption}" type="checkbox" ${editor._config?.[metricOption] === true ? "checked" : ""}>
            <span>${escapeHtml(editor._t(`editor_${metricOption}_text`))}</span>
          </label>
        </div>` : ""}

        <div class="field">
          <label class="checkbox-row">
            <input id="confirm_restart_actions" type="checkbox" ${editor._config?.confirm_restart_actions !== false ? "checked" : ""}>
            <span>${escapeHtml(editor._t("editor_confirm_restart_actions_text"))}</span>
          </label>
        </div>

        ${isUpsDevice ? `<div class="field">
          <label>${escapeHtml(editor._t("editor_ups_layout_label"))}</label>
          <select id="ups_layout">
            <option value="combined" ${upsLayout === "combined" ? "selected" : ""}>${escapeHtml(editor._t("editor_ups_layout_combined"))}</option>
            <option value="front" ${upsLayout === "front" ? "selected" : ""}>${escapeHtml(editor._t("front_panel"))}</option>
            <option value="back" ${upsLayout === "back" ? "selected" : ""}>${escapeHtml(editor._t("back_panel"))}</option>
          </select>
          <div class="hint">${escapeHtml(editor._t("editor_ups_layout_hint"))}</div>
        </div>` : ""}
        ${isOutletDevice ? `<div class="field">
          <label>${escapeHtml(editor._t("editor_back_panel_toggle_label"))}</label>
          <label class="checkbox-row">
            <input id="show_back_panel" type="checkbox" ${showBackPanel ? "checked" : ""}>
            <span>${escapeHtml(editor._t(isPowerDevice ? "editor_power_panel_text" : "editor_back_panel_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(editor._t("editor_back_panel_toggle_hint"))}</div>
        </div>
        <div class="field">
          <label>${escapeHtml(editor._t("editor_dynamic_outlet_details_label"))}</label>
          <label class="checkbox-row">
            <input id="dynamic_outlet_details" type="checkbox" ${dynamicOutletDetails ? "checked" : ""}>
            <span>${escapeHtml(editor._t("editor_dynamic_outlet_details_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(editor._t("editor_dynamic_outlet_details_hint"))}</div>
        </div>
        <div class="field">
          <label>${escapeHtml(editor._t("editor_default_outlet_label"))}</label>
          <select id="default_outlet" ${dynamicOutletDetails ? "disabled" : ""}>
            <option value="">${escapeHtml(editor._t("editor_default_outlet_first"))}</option>
            ${(editor._deviceCtx?.outlet_entities || []).map((outlet) => `<option value="${outlet.index}" ${normalizeDefaultOutlet(editor._config?.default_outlet) === outlet.index ? "selected" : ""}>${escapeHtml(outlet.label)}</option>`).join("")}
          </select>
          <div class="hint">${escapeHtml(editor._t("editor_default_outlet_hint"))}</div>
        </div>
        <div class="field">
          <label class="checkbox-row">
            <input id="outlet_power_badges" type="checkbox" ${editor._config?.outlet_power_badges === true ? "checked" : ""}>
            <span>${escapeHtml(editor._t("editor_outlet_power_badges_text"))}</span>
          </label>
        </div>
        <div class="field">
          <label class="checkbox-row">
            <input id="confirm_outlet_off" type="checkbox" ${editor._config?.confirm_outlet_off === true ? "checked" : ""}>
            <span>${escapeHtml(editor._t("editor_confirm_outlet_off_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(editor._t("editor_confirm_outlet_off_hint"))}</div>
        </div>` : ""}

        ${renderPortFields(editor, selectedType)}

        <div class="field">
          <button type="button" class="nav-btn" id="open_color_editor">${escapeHtml(editor._t("editor_colors_open"))}</button>
          <div class="hint">${escapeHtml(editor._t("editor_colors_open_hint"))}</div>
        </div>

        <div id="warning_slot">${editor._warningHTML()}${editor._unavailableTelemetryHTML()}${editor._upsDiagnosticsHTML()}</div>
        </div>

        ${renderAppearanceFields(editor, isApDevice, colorStepOpen)}
      </div>
    `;
}
