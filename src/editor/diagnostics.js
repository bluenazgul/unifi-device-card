import { isOutletDeviceType } from "../helpers/configuration.js";
import { getUnavailableHeaderTelemetryKeys } from "../helpers/telemetry.js";
import { getUpsEntityDiagnostics } from "../ups.js";
import { escapeHtml } from "./html.js";

function warningItems(editor) {
  const hint = editor._entityHint;
  if (!hint) return [];

  const order = [
    "port_switch",
    "poe_switch",
    "poe_power",
    "link_speed",
    "rx_tx",
    "power_cycle",
    "link",
    "header_cpu",
    "header_memory",
    "header_cpu_temperature",
    "header_temperature",
  ];

  return order
    .map((key) => ({
      key,
      count: (hint.disabled?.[key]?.length || 0) + (hint.hidden?.[key]?.length || 0),
    }))
    .filter((item) => item.count > 0);
}


function unavailableTelemetryItems(editor) {
  if (editor._config?.show_telemetry === false || !editor._deviceCtx || editor._deviceCtxLoading || isOutletDeviceType(editor._deviceCtx.type)) return [];

  return getUnavailableHeaderTelemetryKeys(editor._deviceCtx).map((labelKey) => editor._t(labelKey));
}

export function unavailableTelemetryHTML(editor) {
  const items = unavailableTelemetryItems(editor);
  if (!items.length) return "";

  const list = `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
  return `
      <div class="warn telemetry-missing">
        <div class="warn-title">${escapeHtml(editor._t("telemetry_unavailable_title"))}</div>
        <div class="warn-body">${escapeHtml(editor._t("telemetry_unavailable_body"))}</div>
        ${list}
      </div>
    `;
}

export function warningHTML(editor) {
  if (isOutletDeviceType(editor._deviceCtx?.type)) return "";
  if (editor._entityHintLoading && !editor._entityHint) {
    return `<div class="warn loading">${escapeHtml(editor._t("warning_checking"))}</div>`;
  }

  if (!editor._entityHint) return "";

  const disabled = editor._entityHint?.disabledCount || 0;
  const hidden = editor._entityHint?.hiddenCount || 0;
  const items = warningItems(editor);

  const summary = editor._t("warning_status")
    .replace("{disabled}", String(disabled))
    .replace("{hidden}", String(hidden));

  const list = items.length
    ? `<ul>${items
        .map(
          (item) =>
            `<li><strong>${escapeHtml(item.count)}</strong> ${escapeHtml(editor._t(`warning_entity_${item.key}`))}</li>`
        )
        .join("")}</ul>`
    : "";

  return `
      <div class="warn">
        <div class="warn-title">${escapeHtml(editor._t("warning_title"))}</div>
        <div class="warn-body">${escapeHtml(editor._t("warning_body"))}</div>
        <div class="warn-status">${escapeHtml(summary)}</div>
        ${list}
        <div class="warn-path">
          <strong>${escapeHtml(editor._t("warning_check_in"))}</strong><br>
          ${escapeHtml(editor._t("warning_ha_path"))}
        </div>
      </div>
    `;
}

export function upsDiagnosticsHTML(editor) {
  if (editor._deviceCtxLoading) return "";
  const rows = getUpsEntityDiagnostics(editor._deviceCtx, editor._hass, editor._config?.show_telemetry !== false);
  if (!rows.length) return "";
  return `<div class="warn ups-diagnostics">
      <div class="warn-title">${escapeHtml(editor._t(editor._deviceCtx.type === "power_distribution" ? "power_diagnostics" : "ups_diagnostics"))}</div>
      ${["disabled", "unavailable", "not_exposed"].map((status) => {
        const items = rows.filter((row) => row.status === status);
        if (!items.length) return "";
        return `<div class="warn-status">${escapeHtml(editor._t(`ups_diagnostics_${status}`))}</div>
          <ul>${items.map((row) => `<li>${escapeHtml(editor._t(row.key))}${row.label ? ` · ${escapeHtml(row.label)}` : ""}</li>`).join("")}</ul>
          ${status === "not_exposed" ? `<div class="hint">${escapeHtml(editor._t("ups_diagnostics_not_exposed_hint"))}</div>` : ""}`;
      }).join("")}
      <div class="warn-path">${escapeHtml(editor._t("warning_ha_path"))}</div>
    </div>`;
}
