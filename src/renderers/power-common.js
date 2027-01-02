import { formatUpsNumber } from "../ups.js";

function renderOutletCount(card, outlets) {
  if (!outlets.length) return "";
  const on = outlets.filter((outlet) => card._upsOutletState(outlet) === "on").length;
  const unknown = outlets.filter((outlet) => !card._upsOutletState(outlet)).length;
  const text = card._t("ups_outlet_count").replace("{on}", String(on)).replace("{total}", String(outlets.length));
  const title = unknown ? card._t("ups_outlet_unknown_count").replace("{count}", String(unknown)) : text;
  return `<span class="chip compact" title="${card._escapeAttr(title)}">${card._escapeHtml(text)}${unknown ? " · —" : ""}</span>`;
}

export function renderUpsSummary(card, battery, runtime, load, loadLabel = card._t("ups_load")) {
  if (battery == null && runtime === "—" && !load) return "";
  const percentText = (value) => formatUpsNumber(card._hass, value / 100, { style: "percent", maximumFractionDigits: 0 });
  return `<div class="ups-summary">
      ${battery != null ? `<div class="ups-summary-item">
        <div class="detail-label">${card._escapeHtml(card._t("ups_battery_level"))}</div>
        <div class="detail-value">${card._escapeHtml(percentText(battery))}</div>
        <div class="ups-meter" role="progressbar" aria-label="${card._escapeAttr(card._t("ups_battery_level"))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${battery}"><i style="width:${battery}%"></i></div>
      </div>` : ""}
      ${runtime !== "—" ? `<div class="ups-summary-item">
        <div class="detail-label">${card._escapeHtml(card._t("ups_battery_runtime"))}</div>
        <div class="detail-value">${card._escapeHtml(runtime)}</div>
      </div>` : ""}
      ${load ? `<div class="ups-summary-item">
        <div class="detail-label">${card._escapeHtml(loadLabel)}</div>
        <div class="detail-value">${card._escapeHtml(`${formatUpsNumber(card._hass, load.consumption)} W · ${percentText(load.percent)}`)}</div>
        <div class="ups-meter load" title="${card._escapeAttr(`${card._t("ups_power_budget")}: ${formatUpsNumber(card._hass, load.budget)} W`)}"><i style="width:${Math.min(100, load.percent)}%"></i></div>
      </div>` : ""}
    </div>`;
}

export function renderPowerHeader(card, ctx, outlets) {
  const headerTitle = card._title();
  return card._renderHeader(`
            ${headerTitle ? `<div class="title">${card._escapeHtml(headerTitle)}</div>` : ""}
            ${card._config?.show_header !== false ? `<div class="subtitle device-link" data-action="open-device" role="link" tabindex="0">${card._escapeHtml(card._subtitle())}</div>` : ""}`, `
            ${renderOutletCount(card, outlets)}
            ${ctx?.reboot_entity ? `<button class="chip compact" data-action="reboot-device">↻ ${card._escapeHtml(card._t("reboot"))}</button>` : ""}`, "header-actions ups-header-actions");
}
