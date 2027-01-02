import { isDynamicOutletDetailsEnabled } from "../helpers/configuration.js";
import { formatState } from "../helpers/states.js";
import { formatUpsNumber, getDefaultUpsOutlet } from "../ups.js";
import { renderPowerHeader, renderUpsSummary } from "./power-common.js";

function renderPowerOutlet(card, outlet, selectedKey) {
  const rawState = card._upsOutletState(outlet);
  const power = card._upsOutletPower(outlet);
  const state = rawState ? card._t(rawState === "on" ? "state_on" : "state_off") : "—";
  const key = `outlet:${outlet.index}`;
  const selected = selectedKey === key;
  return `<button class="ups-outlet-port power-outlet-port${selected ? " selected" : ""}" data-outlet-key="${key}" aria-pressed="${selected}" title="${card._escapeAttr([outlet.label, state, power].filter(Boolean).join(" · "))}">
      <span class="power-outlet-symbol${rawState === "on" ? " enabled" : ""}" aria-hidden="true">⏻</span>
      <span class="power-outlet-label">${card._escapeHtml(outlet.label)}</span>
      <span class="power-outlet-status">${card._escapeHtml(state)}</span>
      ${card._config?.outlet_power_badges === true && power != null ? `<span class="ups-outlet-power">${card._escapeHtml(power)}</span>` : ""}
    </button>`;
}

export function renderSmartPower(card, ctx) {
  const outlets = ctx.outlet_entities || [];
  const selectedOutlet = outlets.find((outlet) => `outlet:${outlet.index}` === card._selectedKey)
    || (isDynamicOutletDetailsEnabled(card._config) ? null : getDefaultUpsOutlet(outlets, card._config?.default_outlet));
  const load = card._telemetryEnabled() ? card._upsLoad() : null;
  const summary = renderUpsSummary(card, null, "—", load, card._t("power_load"));
  const metrics = card._telemetryEnabled() ? ["ups_power_budget", "ups_power_consumption"]
    .filter((key) => !load || key === "ups_power_budget")
    .map((key) => ({ label: card._t(key), value: ctx.fake_device && load
      ? `${formatUpsNumber(card._hass, load.budget)} W` : formatState(card._hass, ctx[`${key}_entity`]) }))
    .filter((item) => item.value !== "—") : [];
  const html = `${card._styles()}
      <ha-card style="${card._cardBackgroundVars()}${card._customColorVars()}">
        ${renderPowerHeader(card, ctx, outlets)}
        ${summary ? `<div class="section ups-summary-section">${summary}</div>` : ""}
        <div class="power-outlet-panel${card._config?.show_back_panel === false ? " no-panel-bg" : ""}">
          <div class="panel-label">${card._escapeHtml(card._t("ups_outlets"))}</div>
          ${outlets.length ? `<div class="power-outlets">${outlets.map((outlet) => renderPowerOutlet(card, outlet, selectedOutlet ? `outlet:${selectedOutlet.index}` : null)).join("")}</div>` : `<div class="muted">${card._escapeHtml(card._t("no_ports"))}</div>`}
          ${ctx.fake_device ? `<div class="muted">${card._escapeHtml(card._t("power_preview"))}</div>` : ""}
        </div>
        ${selectedOutlet ? `<div class="section">${card._renderUpsOutletDetail(selectedOutlet)}</div>` : ""}
        ${metrics.length ? `<div class="section">
          <div class="detail-title">${card._escapeHtml(card._t("power_telemetry"))}</div>
          <div class="detail-grid">${metrics.map((item) => `<div class="detail-item"><div class="detail-label">${card._escapeHtml(item.label)}</div><div class="detail-value">${card._escapeHtml(item.value)}</div></div>`).join("")}</div>
        </div>` : ""}
      </ha-card>`;
  return { html };
}
