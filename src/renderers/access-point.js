import { shouldShowHybridVisualPanel } from "../helpers/port-layout.js";

const SHAPED_AP_STYLES = new Set([
  "ap-mesh-column", "ap-mesh-antenna", "ap-ac-mesh", "ap-mesh-pro", "ap-outdoor-panel",
  "ap-extender", "ap-u7-mesh-wall", "ap-sector", "ap-bridge", "ap-device-bridge", "ap-device-bridge-iot", "ap-device-bridge-pro", "ap-device-bridge-sector", "ap-building-bridge", "ap-e7", "ap-e7-audience", "ap-basestation",
  "ap-dream-machine", "ap-dream-router",
]);

function renderApFace(card, ctx, ledEnabled, uptime) {
  const isFiveGBackup = ctx?.layout?.frontStyle === "ap-5g-backup";
  const apFrontStyle = ctx?.layout?.apFrontStyle || ctx?.layout?.frontStyle;
  const isInWallAp = apFrontStyle === "ap-in-wall";
  const isU7Outdoor = apFrontStyle === "ap-u7-outdoor";
  const isDreamMachine = apFrontStyle === "ap-dream-machine";
  const isDreamRouter = apFrontStyle === "ap-dream-router";
  const renderedApStyle = isFiveGBackup || isInWallAp || isU7Outdoor || SHAPED_AP_STYLES.has(apFrontStyle)
    ? apFrontStyle
    : "ap-disc";
  const usesApEdgeGlow = !!ctx?.layout?.apEdgeGlow;
  const fiveGDisplay = isFiveGBackup ? card._fiveGBackupDisplayData(uptime) : null;

  return `
            <div class="frontpanel ${renderedApStyle}">
              ${isFiveGBackup ? `
              <div class="ap-device ap-5g-device">
                <div class="ap-5g-face"></div>
                <div class="ap-5g-display">
                  <div class="ap-5g-display-top">5G</div>
                  <div class="ap-5g-bars">${[1, 2, 3, 4, 5].map((bar) => `<span class="${bar <= 4 ? "" : "inactive"}"></span>`).join("")}</div>
                  <div class="ap-5g-uptime">
                    <span>${card._escapeHtml(`${card._t("uptime")}:`)}</span>
                    <span class="ap-5g-uptime-value">${card._escapeHtml(fiveGDisplay.uptime)}</span>
                  </div>
                  <div class="ap-5g-metrics">
                    <div class="ap-5g-metric"><span>CPU</span><div class="ap-5g-meter"><span style="--ap-5g-meter-value: ${card._escapeAttr(`${fiveGDisplay.cpuBar}%`)}"></span></div></div>
                    <div class="ap-5g-metric"><span>RAM</span><div class="ap-5g-meter memory"><span style="--ap-5g-meter-value: ${card._escapeAttr(`${fiveGDisplay.memoryBar}%`)}"></span></div></div>
                  </div>
                </div>
                <div class="ap-5g-label">UniFi 5G</div>
              </div>` : isInWallAp ? `
              <div class="ap-device ap-in-wall-device">
                <div class="ap-in-wall-led ${ledEnabled ? "" : "off"}"></div>
                <div class="ap-in-wall-logo">U</div>
              </div>` : isU7Outdoor ? `
              <div class="ap-device ap-u7-outdoor-device">
                <div class="ap-u7-outdoor-logo">U</div>
                <div class="ap-u7-outdoor-led ${ledEnabled ? "" : "off"}"></div>
              </div>` : isDreamMachine || isDreamRouter ? `
              <div class="ap-device ap-shaped-device ${apFrontStyle}-device${ledEnabled ? "" : " off"}">
                ${isDreamRouter ? `<div class="ap-dream-router-display"></div>` : ""}
              </div>` : SHAPED_AP_STYLES.has(apFrontStyle) ? `
              <div class="ap-device ap-shaped-device ${apFrontStyle}-device${usesApEdgeGlow ? " edge-glow" : ""}${ledEnabled ? "" : " off"}">
                <div class="ap-shaped-logo">U</div>
                <div class="ap-shaped-led ${ledEnabled ? "" : "off"}"></div>
              </div>` : `
              <div class="ap-device">
                <div class="ap-ring ${ledEnabled ? "online" : "off"}">
                  <div class="ap-logo">u</div>
                </div>
              </div>`}
            </div>`;
}

export function renderAccessPoint(card, ctx) {
  const online = card._isDeviceOnline();
  const compactApView = card._apCompactViewEnabled();
  const showVisualPanel = shouldShowHybridVisualPanel(ctx?.layout, card._config);
  const apStatusRaw = card._apStatusRaw(ctx?.ap_status_entity);
  const apStatus = card._apStatusState(ctx?.ap_status_entity);
  const apStatusClass = apStatusRaw === "connected" ? "online" : (apStatusRaw === "disconnected" ? "offline" : "pending");
  const uptime = card._apUptimeState(ctx?.uptime_entity);
  const clients = card._wholeNumberState(ctx?.clients_entity);
  const apUplink = card._apUplinkText(ctx?.ap_uplink);
  const apUplinkTooltip = card._apUplinkTooltip(ctx?.ap_uplink);
  const { ledEntity, ledEnabled, ringColor } = card._apLedState();
  const headerTitle = card._title();
  const headerMetrics = compactApView && !card._apCompactHeaderTelemetryEnabled()
    ? []
    : card._headerMetrics();

  const escapedHeaderTitle = card._escapeHtml(headerTitle);
  const escapedSubtitle = card._escapeHtml(card._subtitle());
  const html = `${card._styles()}
        <ha-card class="ap-card ${compactApView ? "compact" : ""}" style="${card._cardBackgroundVars()}; --ap-ring-color: ${ringColor}; --udc-port-size: ${card._effectivePortSize()}px; --udc-ap-scale: ${card._apScale() / 100}${card._customColorVars()}">
          ${card._renderHeader(`
              ${headerTitle ? `<div class="title">${escapedHeaderTitle}</div>` : ""}
              ${card._config?.show_header !== false ? `<div class="subtitle device-link" data-action="open-device" role="link" tabindex="0">${escapedSubtitle}</div>` : ""}
              ${card._headerMetricsHTML(headerMetrics)}`, `
              ${ctx?.reboot_entity ? `<button class="chip compact" data-action="reboot-device">↻ ${card._escapeHtml(card._t("reboot"))}</button>` : ""}
              ${ledEntity ? `<button class="chip compact" data-action="toggle-led" style="--led-indicator: ${ledEnabled ? ringColor : "#868b93"}"><span class="led-indicator"></span>LED</button>` : ""}`, "header-actions")}

          <div class="ap-layout ${compactApView ? "compact" : ""}${showVisualPanel ? "" : " panel-hidden"}${showVisualPanel && card._integratedPortsEnabled(ctx) && ctx?.numberedPorts?.length ? " has-integrated-ports" : ""}">
            ${showVisualPanel ? renderApFace(card, ctx, ledEnabled, uptime) : ""}

            <div class="section">
              <div class="detail-grid">
                <div class="detail-item">
                  <div class="detail-label">${card._escapeHtml(card._t(ctx.layout?.modelKey === "UMBBE631" ? "link_status" : "ap_status"))}</div>
                  <div class="detail-value ${apStatusClass}">${card._escapeHtml(apStatus || (online ? card._t("state_connected") : card._t("state_disconnected")))}</div>
                </div>
                ${compactApView ? `
                <div class="detail-item">
                  <div class="detail-label">${card._escapeHtml(card._t("clients"))}</div>
                  <div class="detail-value">${card._escapeHtml(clients)}</div>
                </div>
                <div class="detail-item">
                  <div class="detail-label">${card._escapeHtml(card._t("uptime"))}</div>
                  <div class="detail-value">${card._escapeHtml(uptime)}</div>
                </div>` : `
                <div class="detail-item">
                  <div class="detail-label">${card._escapeHtml(card._t("uptime"))}</div>
                  <div class="detail-value">${card._escapeHtml(uptime)}</div>
                </div>
                <div class="detail-item">
                  <div class="detail-label">${card._escapeHtml(card._t("clients"))}</div>
                  <div class="detail-value">${card._escapeHtml(clients)}</div>
                </div>`}
                ${apUplink ? `
                <div class="detail-item">
                  <div class="detail-label">${card._escapeHtml(card._t("uplink"))}</div>
                  <div class="detail-value" title="${card._escapeAttr(apUplinkTooltip)}">${card._escapeHtml(apUplink)}</div>
                </div>` : ""}
              </div>
            </div>
          </div>

          ${card._renderNetworkMetrics()}
          ${showVisualPanel ? card._renderIntegratedPortSection(ctx) : ""}
        </ha-card>`;
  return { html, headerMetrics };
}
