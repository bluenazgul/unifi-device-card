import { isDynamicOutletDetailsEnabled, normalizeUpsLayout } from "../helpers/configuration.js";
import { hasUpsFrontDisplay, isUpsTower } from "../helpers/devices.js";
import { formatState } from "../helpers/states.js";
import { formatUpsNumber, formatUpsRuntime, getDefaultUpsOutlet, getUpsBatteryLevel, getUpsRuntimeSeconds } from "../ups.js";
import { renderPowerHeader, renderUpsSummary } from "./power-common.js";

// Battery level and runtime are already displayed in the summary.
function upsMetrics(card, ctx, load) {
  if (!card._hass) return [];
  if (ctx.fake_device) {
    if (!load) return [];
    return [
      { label: card._t("ups_output_power"), value: `${formatUpsNumber(card._hass, load.consumption)} W` },
      { label: card._t("ups_power_budget"), value: `${formatUpsNumber(card._hass, load.budget)} W` },
    ];
  }
  const metrics = [];
  for (const key of [
    "ups_output_power", "ups_output_current", "ups_output_voltage", "ups_input_voltage",
    "ups_bypass_voltage", "ups_output_power_factor", "ups_power_budget", "ups_power_consumption",
  ]) {
    const entity = ctx[`${key}_entity`];
    if (!entity) continue;
    const value = formatState(card._hass, entity);
    if (value !== "—") metrics.push({ label: card._t(key), value });
  }
  return metrics;
}

function renderUpsOutletPort(card, outlet, light = false, selectedKey = null) {
  const rawState = card._upsOutletState(outlet);
  const power = card._upsOutletPower(outlet);
  const enabled = rawState === "on";
  const state = rawState ? card._t(enabled ? "state_on" : "state_off") : "—";
  const key = `outlet:${outlet.index}`;
  return `<button class="ups-outlet-port${light ? " light" : ""}${enabled ? " enabled" : ""}${selectedKey === key ? " selected" : ""}" data-outlet-key="${card._escapeAttr(key)}" aria-pressed="${selectedKey === key}" title="${card._escapeAttr([outlet.label, state, power].filter(Boolean).join(" · "))}">
      <span class="ups-outlet-socket"><span class="ups-outlet-recess"><i></i><i></i><i></i></span></span>
      <span class="ups-outlet-led"></span>
      <span class="ups-outlet-label">${card._escapeHtml(outlet.label)}</span>
      ${card._config?.outlet_power_badges === true && power != null ? `<span class="ups-outlet-power">${card._escapeHtml(power)}</span>` : ""}
    </button>`;
}

export function renderUps(card, ctx) {
  const telemetryEnabled = card._telemetryEnabled();
  const battery = telemetryEnabled ? getUpsBatteryLevel(card._hass, ctx) : null;
  const runtime = telemetryEnabled ? formatUpsRuntime(card._hass, getUpsRuntimeSeconds(card._hass, ctx)) : "—";
  const load = telemetryEnabled ? card._upsLoad() : null;
  const metrics = telemetryEnabled ? upsMetrics(card, ctx, load) : [];
  const summary = renderUpsSummary(card, battery, runtime, load);
  const batteryText = battery == null ? "—" : formatUpsNumber(card._hass, battery / 100, { style: "percent", maximumFractionDigits: 0 });
  const hasDisplay = hasUpsFrontDisplay(ctx?.device || ctx?.identity);
  const tower = isUpsTower(ctx?.device || ctx?.identity);
  const upsLayout = normalizeUpsLayout(card._config?.ups_layout);
  const showFront = upsLayout !== "back";
  const showBack = upsLayout !== "front";
  const showBackPanel = card._config?.show_back_panel !== false;
  const outlets = ctx?.outlet_entities || [];
  const { specials, numbered } = card._buildSlotData(ctx);
  const networkPorts = [...specials, ...numbered];
  const selectedOutlet = outlets.find((outlet) => `outlet:${outlet.index}` === card._selectedKey)
    || (isDynamicOutletDetailsEnabled(card._config) || card._selectedKey ? null : getDefaultUpsOutlet(outlets, card._config?.default_outlet))
    || null;
  const selectedPort = networkPorts.find((port) => port.key === card._selectedKey)
    || (card._config?.dynamic_port_details === true || selectedOutlet || card._selectedKey ? null : networkPorts[0])
    || null;
  const portClientIndex = showBack && networkPorts.length ? card._buildPortClientIndex() : null;
  const ventSlots = "<span></span>".repeat(5);
  const html = `${card._styles()}
      <ha-card style="${card._cardBackgroundVars()}${card._customColorVars()}">
        ${renderPowerHeader(card, ctx, outlets)}
        ${summary ? `<div class="section ups-summary-section">${summary}${ctx?.fake_device ? `<div class="muted">${card._escapeHtml(card._t("ups_preview"))}</div>` : ""}</div>` : ""}
        ${showFront ? `<div class="ups-visual${tower ? " tower" : ""}" role="img" aria-label="${card._escapeAttr([ctx?.model || "UniFi UPS", ...(battery != null ? [`${card._t("ups_battery_level")}: ${batteryText}`] : []), ...(runtime !== "—" ? [runtime] : [])].join(" · "))}">
          ${tower ? `<div class="ups-tower">
            <div class="ups-tower-vents left"></div>
            <div class="ups-tower-vents right"></div>
            <div class="ups-tower-power"><span></span></div>
            <div class="ups-tower-battery">${Array.from({ length: 5 }, (_, index) => `<i class="${battery != null && battery > index * 20 ? "active" : ""}"></i>`).join("")}</div>
            <div class="ups-tower-seam"></div>
            <div class="ups-tower-logo">U</div>
            <div class="ups-tower-mark"><i></i> UPS</div>
          </div>` : `
          <div class="ups-chassis${hasDisplay ? " pro" : ""}">
            <div class="ups-vents top">${ventSlots}</div>
            <div class="ups-power"><span></span></div>
            <div class="ups-wordmark"><i></i><strong>UPS</strong>${hasDisplay ? " Pro" : ""}</div>
            ${hasDisplay ? `<div class="ups-display">
              <div class="ups-display-reading"><strong>${card._escapeHtml(batteryText)}</strong><small>${card._escapeHtml(runtime)}</small></div>
            </div>` : `<div class="ups-logo">U</div>`}
            <div class="ups-vents bottom">${ventSlots}</div>
          </div>
          `}
        </div>` : ""}
        ${showBack && (outlets.length || networkPorts.length) ? `<div class="ups-connection-panel${tower ? " tower" : " rack"}${showBackPanel ? "" : " no-panel-bg"}">
          <div class="panel-label">${card._escapeHtml(card._t("back_panel"))}</div>
          ${outlets.length ? `<div class="ups-physical-outlets">${outlets.map((outlet) => renderUpsOutletPort(card, outlet, tower, selectedOutlet ? `outlet:${selectedOutlet.index}` : null)).join("")}</div>` : ""}
          ${networkPorts.length ? `<div class="ups-network-ports">${networkPorts.map((port) => card._renderPortButton(port, selectedPort?.key, portClientIndex)).join("")}</div>` : ""}
        </div>` : ""}
        ${showBack && selectedOutlet ? `<div class="section">${card._renderUpsOutletDetail(selectedOutlet)}</div>` : ""}
        ${showBack && selectedPort ? `<div class="section">${card._renderPortDetail(selectedPort)}</div>` : ""}
        ${telemetryEnabled && (metrics.length || !summary) ? `<div class="section">
          <div class="detail-title">${card._escapeHtml(card._t("ups_telemetry"))}</div>
          ${metrics.length ? `<div class="detail-grid">${metrics.map((item) => `
            <div class="detail-item">
              <div class="detail-label">${card._escapeHtml(item.label)}</div>
              <div class="detail-value">${card._escapeHtml(item.value)}</div>
            </div>`).join("")}</div>` : battery == null && runtime === "—" && !load ? `<div class="muted">${card._escapeHtml(card._t("telemetry_unavailable_title"))}</div>` : ""}
          ${ctx?.fake_device ? `<div class="muted">${card._escapeHtml(card._t("ups_preview"))}</div>` : ""}
        </div>` : ""}
      </ha-card>`;
  return { html };
}
