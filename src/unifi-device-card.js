import { cardStyles } from "./card-styles.js";
import {
  allowsPoeOutput,
  applyLagGroups,
  applyPortNames,
  clampApScale,
  clampOpacity,
  clampPortSize,
  applyGatewayPortOverrides,
  discoverSpecialPorts,
  formatState,
  formatUptimeState,
  loadDeviceContext,
  getDeviceTelemetry,
  getDefaultPort,
  getDefaultPortCandidates,
  getExplicitPortMedia,
  getLinkLedClass,
  isApPortPanelAvailable,
  isDynamicOutletDetailsEnabled,
  isOutletDeviceType,
  isUnifiPortOrOutletDevice,
  resolveDisplayPort,
  getPoeStatus,
  getPortSpeedText,
  hasTraffic,
  hasUpsFrontDisplay,
  isUptimeTimestampState,
  isSfpLikePort,
  isUpsTower,
  isOn,
  isPortConnected,
  mergePortsWithLayout,
  mergeSpecialsWithLayout,
  normalizeLinkLedColor,
  normalizePositivePortNumbers,
  normalizeUpsLayout,
  normalizeLagGroups,
  normalizePortNames,
  parseLinkSpeedMbit,
  stateObj,
  shouldShowHybridVisualPanel,
  supportsDeviceLayoutModes,
} from "./helpers.js";
import { isUnifiWlan } from "./classify.js";
import { normalizeMac } from "./identity.js";
import { t } from "./translations.js";
import {
  formatUpsNumber, formatUpsRuntime, getDefaultUpsOutlet, getUpsBatteryLevel,
  getUpsLoad, getUpsRuntimeSeconds, normalizeDefaultOutlet,
} from "./ups.js";
import "./unifi-device-card-editor.js";

const VERSION = __VERSION__;
const DEV_LOG_FLAG = "__UNIFI_DEVICE_CARD_VERSION_LOGGED__";
const LOG_LEVELS = { error: 0, warn: 1, info: 2, debug: 3, trace: 4 };
const CONTEXT_REFRESH_INTERVAL = 31000;
const OUTLET_STATE_CONFIRMATION_TIMEOUT = 10000;
const PARENT_MAC_KEYS = [
  "sw_mac", "switch_mac", "uplink_mac", "uplink_device_mac", "wired_uplink_mac",
  "switch_uplink_mac", "connected_to_mac", "parent_mac", "parent_device_mac", "network_device_mac",
];
const PARENT_TEXT_KEYS = [
  "connected_to", "uplink", "uplink_source", "source", "network_device",
  "network_path", "connection_path", "switch", "parent",
];
const PARENT_ATTRIBUTES = new Set([...PARENT_MAC_KEYS, ...PARENT_TEXT_KEYS]);
const LOG_STYLES = {
  badge: "background:#00AEEF;color:#fff;padding:2px 6px;border-radius:2px;font-weight:700;",
  version: "background:#2a2a2a;color:#fff;padding:2px 6px;border-radius:2px;font-weight:700;",
  error: "color:#ff5f56;font-weight:700;",
  warn: "color:#ffbd2e;font-weight:700;",
  info: "color:#9effa1;font-weight:700;",
  debug: "color:#8ab4f8;font-weight:700;",
  trace: "color:#caa7ff;font-weight:700;",
};

// Most HA entities have no parent information. Check their few attributes
// before normalizing MACs or assembling the textual fallback.
function hasParentAttributes(attrs) {
  for (const key in attrs) {
    if (PARENT_ATTRIBUTES.has(key)) return true;
  }
  return false;
}

class UnifiDeviceCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("unifi-device-card-editor");
  }

  static getStubConfig() {
    return {};
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._ctx = null;
    this._selectedKey = null;
    this._fakeOutletStates = new Map();
    this._pendingOutletActions = new Map();
    this._outletErrors = new Map();
    this._loading = false;
    this._loadToken = 0;
    this._loadedDeviceId = null;
    this._contextLoadedAt = 0;
    this._contextRetryAt = 0;
    this._contextRetryTimer = null;
    this._relevantStates = null;
    this._portClientStates = null;
    this._resizeObserver = null;
    this._uptimeRefreshTimer = null;
    this._lastMeasuredWidth = 0;
    this._lastMeasuredPanelWidth = 0;
    this._cardSize = 8;
    this._instanceId = Math.random().toString(36).slice(2, 7);
    // Keys of SFP-like ports that have been observed with live traffic.
    // Used by _isPortConnected() to avoid false "offline" flickers on
    // polling-interval gaps where rx/tx momentarily reads 0.
    this._sfpConnectedSeen = new Set();
  }

  _configuredLogLevel() {
    const raw = String(this._config?.log_level || "").toLowerCase().trim();
    if (raw && Object.prototype.hasOwnProperty.call(LOG_LEVELS, raw)) return raw;
    if (this._config?.debug === true) return "debug";
    return "warn";
  }

  _shouldLog(level) {
    const target = LOG_LEVELS[this._configuredLogLevel()];
    const current = LOG_LEVELS[level];
    if (current == null || target == null) return false;
    return current <= target;
  }

  _log(level, message, ...args) {
    if (!this._shouldLog(level)) return;
    const fn = level === "error" ? "error" : level === "warn" ? "warn" : "log";
    const levelLabel = level.toUpperCase();
    const device = this._config?.device_id ? ` ${this._config.device_id}` : "";
    const header = `%cUNIFI-DEVICE-CARD%c ${levelLabel}%c${device} #${this._instanceId}`;
    console[fn](
      header,
      LOG_STYLES.badge,
      LOG_STYLES[level] || LOG_STYLES.info,
      LOG_STYLES.version,
      message,
      ...args
    );
  }

  _numericState(entityId) {
    if (!entityId || !this._hass?.states) return null;
    const raw = this._hass.states[entityId]?.state;
    if (raw == null || raw === "unknown" || raw === "unavailable") return null;
    const n = Number.parseFloat(String(raw).replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }

  _logDeviceContext(ctx, slotData) {
    const portSnapshot = this._buildPortDebugSnapshot(ctx, slotData);
    this._log("info", "context loaded", {
      type: ctx?.type || null,
      model: ctx?.model || null,
      identity_mac: ctx?.identity?.primary_mac || null,
      ...(portSnapshot.summary || {}),
      top_traffic: portSnapshot.top_traffic || [],
    });
    if (this._shouldLog("debug") && portSnapshot.ports?.length) {
      this._log("debug", "port snapshot", portSnapshot.ports);
    }
  }

  _buildPortDebugSnapshot(ctx, slotData) {
    if (!ctx || (ctx.type !== "switch" && ctx.type !== "gateway")) {
      return {
        summary: null,
        ports: [],
      };
    }

    const ports = [...(slotData?.specials || []), ...(slotData?.numbered || [])]
      .filter((slot) => Number.isInteger(slot?.port))
      .sort((a, b) => a.port - b.port);

    let connected = 0;
    let poePorts = 0;
    let trafficPorts = 0;
    let poeTotalW = 0;

    const details = ports.map((slot) => {
      const linkUp = this._isPortConnected(slot);
      if (linkUp) connected += 1;

      const poeStatus = getPoeStatus(this._hass, slot);
      if (poeStatus.active) poePorts += 1;
      const poeNum = this._numericState(slot?.poe_power_entity);
      if (poeNum != null && poeNum > 0) poeTotalW += poeNum;

      const rx = this._numericState(slot?.rx_entity) || 0;
      const tx = this._numericState(slot?.tx_entity) || 0;
      const traffic = rx + tx;
      if (traffic > 0) trafficPorts += 1;

      return {
        port: slot.port,
        link: linkUp ? "up" : "down",
        speed: getPortSpeedText(this._hass, slot) || null,
        poe: poeStatus.active ? (poeStatus.power || "on") : "off",
        rx,
        tx,
      };
    });

    const topTraffic = [...details]
      .sort((a, b) => (b.rx + b.tx) - (a.rx + a.tx))
      .filter((row) => (row.rx + row.tx) > 0)
      .slice(0, 5)
      .map((row) => ({
        port: row.port,
        rx: row.rx,
        tx: row.tx,
      }));

    return {
      summary: {
        ports_total: ports.length,
        ports_connected: connected,
        ports_with_poe: poePorts,
        poe_total_w: Number(poeTotalW.toFixed(2)),
        ports_with_traffic: trafficPorts,
      },
      ports: details,
      top_traffic: topTraffic,
    };
  }

  connectedCallback() {
    if (this._resizeObserver) return;
    this._resizeObserver = new ResizeObserver(() => {
      const nextWidth = this._measuredCardWidth();
      if (Math.abs(nextWidth - this._lastMeasuredWidth) < 1) return;
      this._lastMeasuredWidth = nextWidth;
      this._render();
    });
    this._resizeObserver.observe(this);
    if (this._contextRetryAt) this._ensureLoaded();
    this._syncUptimeRefreshTimer();
  }

  disconnectedCallback() {
    this._clearContextRetryTimer();
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
    this._panelObserver?.disconnect();
    this._panelObserver = null;
    this._observedFrontPanel = null;
    this._clearUptimeRefreshTimer();
    this._clearUpsOutletActions();
  }

  setConfig(config) {
    const oldDeviceId = this._config?.device_id || null;
    const oldPortsPerRow = this._config?.ports_per_row;
    const oldFakeMode = this._config?.fake_device === true;
    const oldDefaultUplinkPort = this._config?.default_uplink_port || "";
    const oldDefaultOutlet = this._config?.default_outlet;
    const newConfig = { ...(config || {}) };
    const defaultOutlet = normalizeDefaultOutlet(newConfig.default_outlet);
    if (defaultOutlet) newConfig.default_outlet = defaultOutlet;
    else delete newConfig.default_outlet;
    const upsLayout = normalizeUpsLayout(newConfig.ups_layout);
    if (upsLayout === "combined") delete newConfig.ups_layout;
    else newConfig.ups_layout = upsLayout;
    const trustLinkSpeedPorts = normalizePositivePortNumbers(newConfig.trust_link_speed_ports);
    if (trustLinkSpeedPorts.length) {
      newConfig.trust_link_speed_ports = trustLinkSpeedPorts;
    } else {
      delete newConfig.trust_link_speed_ports;
    }
    const portNames = normalizePortNames(newConfig.port_name);
    if (Object.keys(portNames).length) {
      newConfig.port_name = portNames;
    } else {
      delete newConfig.port_name;
    }
    const lagGroups = normalizeLagGroups(newConfig.lag_groups);
    if (lagGroups.length) {
      newConfig.lag_groups = lagGroups;
    } else {
      delete newConfig.lag_groups;
    }
    const newDeviceId = newConfig?.device_id || null;
    const newFakeMode = newConfig?.fake_device === true;
    const dynamicPortDetailsEnabled = newConfig.dynamic_port_details === true;
    const dynamicPortDetailsWasEnabled = this._config?.dynamic_port_details === true;
    const dynamicOutletDetailsEnabled = isDynamicOutletDetailsEnabled(newConfig);
    const dynamicOutletDetailsWasEnabled = isDynamicOutletDetailsEnabled(this._config);
    this._config = newConfig;
    const selectedIsOutlet = this._selectedKey?.startsWith("outlet:");
    if ((dynamicPortDetailsEnabled && !dynamicPortDetailsWasEnabled && !selectedIsOutlet) ||
        (dynamicOutletDetailsEnabled && !dynamicOutletDetailsWasEnabled && selectedIsOutlet)) {
      this._selectedKey = null;
    }
    if (oldDeviceId === newDeviceId && isOutletDeviceType(this._ctx?.type) &&
        oldDefaultOutlet !== newConfig.default_outlet && !dynamicOutletDetailsEnabled) {
      const outlet = getDefaultUpsOutlet(this._ctx.outlet_entities, newConfig.default_outlet);
      this._selectedKey = outlet ? `outlet:${outlet.index}` : null;
    }
    if (
      oldDeviceId === newDeviceId &&
      oldDefaultUplinkPort !== (newConfig.default_uplink_port || "") &&
      !dynamicPortDetailsEnabled &&
      this._ctx
    ) {
      const slotData = this._buildSlotData(this._ctx);
      const displaySlots = this._applySpecialPortSelection(slotData.specials, slotData.numbered);
      const defaultPort = getDefaultPort(
        [...slotData.specials, ...slotData.numbered],
        getDefaultPortCandidates(
          this._ctx?.type,
          this._ctx?.layout,
          slotData.specials,
          slotData.numbered
        ),
        newConfig.default_uplink_port,
        (slot) => this._isPortConnected(slot)
      );
      this._selectedKey = resolveDisplayPort(
        defaultPort,
        [...displaySlots.specials, ...displaySlots.numbered]
      )?.key || null;
    }
    this._log("info", "setConfig", {
      device_id: newDeviceId || null,
      log_level: this._configuredLogLevel(),
    });

    if (oldDeviceId !== newDeviceId || oldFakeMode !== newFakeMode ||
        oldPortsPerRow !== newConfig.ports_per_row) {
      this._resetDeviceContext();
      if (this._hass && newDeviceId) {
        this._ensureLoaded();
        return;
      }
    }

    this._render();
  }

  set hass(hass) {
    const previousHass = this._hass;
    this._hass = hass;
    if (previousHass && previousHass.connection !== hass?.connection) {
      this._resetDeviceContext();
    }
    this._ensureLoaded();
    const outletActionsChanged = this._finishConfirmedUpsOutletActions();
    this._log("trace", "hass update");
    const telemetrySelectionChanged = this._refreshTelemetrySelection(previousHass);
    const relevantStateChanges = this._hasRelevantStateChanges(previousHass, hass);
    if (!previousHass || !this._ctx || telemetrySelectionChanged || outletActionsChanged || relevantStateChanges) {
      this._render();
    }
  }

  _refreshTelemetrySelection(previousHass = null) {
    const candidates = this._ctx?.telemetry_entities;
    if (!Array.isArray(candidates) || !candidates.length) return false;
    if (
      previousHass &&
      !candidates.some((entity) => (this._relevantStates
        ? this._relevantStates.get(entity.entity_id)
        : previousHass.states?.[entity.entity_id]) !== this._hass?.states?.[entity.entity_id])
    ) {
      return false;
    }

    const telemetry = getDeviceTelemetry(candidates, this._hass);
    let changed = false;
    for (const [key, entityId] of Object.entries(telemetry)) {
      if (this._ctx[key] === entityId) continue;
      this._ctx[key] = entityId;
      changed = true;
    }
    return changed;
  }

  getCardSize() {
    return this._cardSize || this._estimateCardSize();
  }

  // Sections view sizing. Derived from the device type only, never from a
  // measurement: getGridOptions() decides the width that a measurement would
  // read back, so feeding one in would oscillate. Whatever width the card
  // actually receives is handled by the row repacking in _buildEffectiveRows().
  getGridOptions() {
    const layoutMode = this._deviceLayoutMode(this._ctx);
    const rendersNetworkPanel = layoutMode !== "ap" && (
      this._ctx?.type === "switch" || this._ctx?.type === "gateway"
    );
    if (!rendersNetworkPanel) {
      return { columns: 12, rows: "auto" };
    }

    // Ask for the width the front panel actually needs, counted in slots on
    // its widest line. Odd/even panels draw one pair of declared rows as two
    // lines, so a pair of twelve is twelve wide, not twenty-four.
    const layout = this._ctx?.layout;
    const rows = layout?.rows || [];
    let widest = 0;
    if (layout?.rj45_odd_even === true) {
      for (let i = 0; i < rows.length; i += 2) {
        const pair = (rows[i]?.length || 0) + (rows[i + 1]?.length || 0);
        widest = Math.max(widest, Math.ceil(pair / 2));
      }
    } else {
      widest = rows.reduce((max, row) => Math.max(max, row.length), 0);
    }

    // Slots parked beside a row add to that line. Slots without a row form
    // their own leading line, but that line wraps (.special-row is flex-wrap),
    // so it adapts to the width the port rows need and does not add to the
    // request. All-special panels (aggregation switches) fall back to the
    // 12 column minimum below.
    const perRow = new Map();
    for (const slot of layout?.specialSlots || []) {
      if (Number.isInteger(slot?.row)) perRow.set(slot.row, (perRow.get(slot.row) || 0) + 1);
    }
    const slots = widest + Math.max(0, ...perRow.values());

    // A slot occupies port_size + 4px of pitch (40 at the default 36, the same
    // pitch _maxFittableColumns measures with) and the panel adds 28px of
    // padding. A grid column is a twelfth of a view column, which Home
    // Assistant keeps between 320 and 500px, so ~36px per column sits in that
    // range. Narrower viewports fall short of the request; the row repacking
    // absorbs that.
    const needed = slots * (this._portSize() + 4) + 28;
    const columns = Math.min(48, Math.max(12, Math.ceil(needed / 36)));
    return { columns, rows: "auto" };
  }

  _estimateCardSize() {
    if (!this._config?.device_id) return 4;
    if (!this._ctx) return 5;
    if (this._ctx?.type === "access_point" || this._ctx?.layout?.supportsHybridLayouts) {
      if (this._apCompactViewEnabled()) return this._ctx?.ap_uplink ? 7 : 6;
      return this._ctx?.ap_uplink ? 9 : 8;
    }

    const { specials, numbered } = this._buildSlotData(this._ctx);
    const specialPortsInUse = new Set(
      specials.map((slot) => slot?.port).filter((port) => Number.isInteger(port))
    );
    const visibleNumbered = numbered.filter((slot) => !specialPortsInUse.has(slot.port));
    const panelRows = this._buildEffectiveRows(this._ctx, visibleNumbered).length + (specials.length ? 1 : 0);
    const selected = [...specials, ...visibleNumbered].find((slot) => slot.key === this._selectedKey)
      || (this._config?.dynamic_port_details === true ? null : specials[0] || visibleNumbered[0])
      || null;
    const hasPoe = !!(selected?.poe_switch_entity || selected?.poe_power_entity || selected?.power_cycle_entity);
    const hasTraffic = !!(selected?.rx_entity || selected?.tx_entity);

    return Math.max(6, Math.min(20, 5 + panelRows + (hasPoe ? 1 : 0) + (hasTraffic ? 1 : 0)));
  }

  _updateCardSize() {
    const cardEl = this.shadowRoot?.querySelector("ha-card");
    if (!cardEl) return;
    const measured = Math.max(1, Math.ceil(cardEl.getBoundingClientRect().height / 50));
    const nextSize = Number.isFinite(measured) ? measured : this._estimateCardSize();
    if (nextSize === this._cardSize) return;
    this._cardSize = nextSize;
  }

  // Watch the panel itself, not only the host. The host can keep its size
  // while the panel gains room, and a sections view resizes the card after the
  // first paint, so a host-only observer misses the change that decides how
  // many ports fit in a row.
  _observeFrontPanel() {
    const panel = this.shadowRoot?.querySelector(".frontpanel");
    if (!panel || panel === this._observedFrontPanel) return;

    if (!this._panelObserver) {
      this._panelObserver = new ResizeObserver(() => {
        if (this._maxFittableColumns() === this._renderedFittableColumns) return;
        this._render();
      });
    }
    if (this._observedFrontPanel) this._panelObserver.unobserve(this._observedFrontPanel);
    this._observedFrontPanel = panel;
    this._panelObserver.observe(panel);
  }

  _finalizeRender() {
    requestAnimationFrame(() => {
      this._updateCardSize();

      const panelWidth = this._measuredFrontPanelContentWidth();
      if (panelWidth <= 0) return;

      // The panel width alone is not enough. The card can be widened after its
      // first paint - a sections view applies the column span in its own render
      // pass - and the width then matches on the next measurement while the
      // ports are still packed for the old one. Compare the column count the
      // DOM was actually built with as well.
      this._observeFrontPanel();

      const widthChanged = Math.abs(panelWidth - this._lastMeasuredPanelWidth) >= 1;
      const columnsChanged = this._maxFittableColumns() !== this._renderedFittableColumns;
      if (!widthChanged && !columnsChanged) return;

      this._lastMeasuredPanelWidth = panelWidth;
      this._render();
    });
  }

  _t(key) {
    return t(this._hass, key);
  }

  _translateState(raw) {
    if (!raw || raw === "—") return raw;
    const key = `state_${String(raw).toLowerCase().replace(/\s+/g, "_")}`;
    const translated = this._t(key);
    return translated === key ? raw : translated;
  }

  _clearUptimeRefreshTimer() {
    if (!this._uptimeRefreshTimer) return;
    clearTimeout(this._uptimeRefreshTimer);
    this._uptimeRefreshTimer = null;
  }

  _isTimestampUptimeEntity(entityId) {
    if (!entityId || !this._hass) return false;
    return isUptimeTimestampState(stateObj(this._hass, entityId));
  }

  _syncUptimeRefreshTimer() {
    const needsRefresh =
      this.isConnected &&
      (this._ctx?.type === "access_point" || this._ctx?.layout?.supportsHybridLayouts) &&
      this._isTimestampUptimeEntity(this._ctx?.uptime_entity);
    if (!needsRefresh) {
      this._clearUptimeRefreshTimer();
      return;
    }

    if (this._uptimeRefreshTimer) return;

    const now = Date.now();
    const nextMinuteDelay = 60000 - (now % 60000);
    this._uptimeRefreshTimer = setTimeout(() => {
      this._uptimeRefreshTimer = null;
      if (!this.isConnected) return;
      this._render();
    }, nextMinuteDelay || 60000);
  }

  _cardBgStyle() {
    const color = this._config?.background_color || "var(--card-background-color)";
    const opacity = clampOpacity(this._config?.background_opacity);
    if (opacity >= 100) return color;
    return `color-mix(in srgb, ${color} ${opacity}%, transparent)`;
  }

  _cardBackgroundVars() {
    const color = this._cardBgStyle();
    return `--udc-card-bg: ${color}; --udc-chrome-bg: ${color}`;
  }

  _customColorVars() {
    const vars = [];
    const buttonThemeStyle = this._config?.button_theme_style !== false;
    const buttonDefaultColor = this._config?.button_default_color !== false;
    if (buttonThemeStyle) {
      vars.push("--udc-button-bg: var(--primary-color, #0090d9)");
      vars.push("--udc-button-text-color: var(--text-primary-color, #ffffff)");
      vars.push("--udc-button-secondary-bg: var(--card-background-color, var(--udc-surf2))");
      vars.push("--udc-button-secondary-text-color: var(--primary-text-color, var(--udc-text))");
      vars.push("--udc-button-border-color: var(--divider-color, var(--udc-border))");
    } else if (!buttonDefaultColor) {
      vars.push(`--udc-button-bg: ${this._config?.button_color || "#0090d9"}`);
      vars.push(`--udc-button-text-color: ${this._config?.button_text_color || "#ffffff"}`);
      vars.push(`--udc-button-secondary-bg: ${this._config?.button_secondary_color || this._config?.button_color || "var(--udc-surf2)"}`);
      vars.push(`--udc-button-secondary-text-color: ${this._config?.button_secondary_text_color || this._config?.button_text_color || "var(--primary-text-color, var(--udc-text))"}`);
      vars.push(`--udc-button-border-color: ${this._config?.button_border_color || "var(--udc-border)"}`);
    }
    const pairs = [
      ["title_color", "--udc-title-color"],
      ["telemetry_color", "--udc-telemetry-color"],
      ["label_color", "--udc-label-color"],
      ["value_color", "--udc-value-color"],
      ["meta_color", "--udc-meta-color"],
      ["port_label_color", "--udc-port-label-color"],
      ["special_port_label_color", "--udc-special-port-label-color"],
      ["ap_color", "--udc-ap-color"],
      ["ap_ring_color", "--udc-ap-ring-color"],
      ["ap_inner_color", "--udc-ap-inner-color"],
    ];
    for (const [configKey, cssVar] of pairs) {
      const value = this._config?.[configKey];
      if (value) vars.push(`${cssVar}: ${value}`);
    }
    const linkLedColors = [
      ["link_color_10-100", "--udc-link-color-10-100"],
      ["link_color_1000", "--udc-link-color-1000"],
      ["link_color_2.5g", "--udc-link-color-2-5g"],
      ["link_color_10g", "--udc-link-color-10g"],
    ];
    for (const [configKey, cssVar] of linkLedColors) {
      const value = normalizeLinkLedColor(this._config?.[configKey]);
      if (value) vars.push(`${cssVar}: ${value}`);
    }
    return vars.length ? `; ${vars.join("; ")}` : "";
  }

  _portSize() {
    return clampPortSize(this._config?.port_size);
  }

  _apScale() {
    return clampApScale(this._config?.ap_scale);
  }

  _apCompactViewEnabled() {
    return (
      this._ctx?.type === "access_point" || this._ctx?.layout?.supportsHybridLayouts
    ) && this._config?.ap_compact_view === true;
  }

  _telemetryEnabled() {
    return this._config?.show_telemetry !== false;
  }

  _apCompactHeaderTelemetryEnabled() {
    return (
      (this._ctx?.type === "access_point" || this._ctx?.layout?.supportsHybridLayouts) &&
      this._telemetryEnabled() &&
      this._config?.ap_compact_show_header_telemetry === true
    );
  }

  _maxPortColumns() {
    const rows = this._ctx?.layout?.rows || [];
    const maxRowCols = rows.reduce((max, row) => Math.max(max, row.length || 0), 0);
    const specialCols = (this._ctx?.layout?.specialSlots || []).length;
    return Math.max(1, maxRowCols, specialCols);
  }

  _effectivePortSize() {
    const configured = this._portSize();
    return configured;
  }

  _measuredCardWidth() {
    const hostWidth = this.getBoundingClientRect?.().width || this.offsetWidth || 0;
    if (hostWidth > 0) return hostWidth;
    const cardWidth = this.shadowRoot?.querySelector("ha-card")?.getBoundingClientRect?.().width || 0;
    if (cardWidth > 0) return cardWidth;
    return this.parentElement?.getBoundingClientRect?.().width || 0;
  }

  _measuredFrontPanelContentWidth() {
    const frontPanel = this.shadowRoot?.querySelector(".frontpanel");
    if (!frontPanel) return 0;

    const panelWidth = frontPanel.getBoundingClientRect?.().width || frontPanel.clientWidth || 0;
    if (panelWidth <= 0) return 0;

    const computed = getComputedStyle(frontPanel);
    const paddingLeft = Number.parseFloat(computed.paddingLeft) || 0;
    const paddingRight = Number.parseFloat(computed.paddingRight) || 0;
    return Math.max(0, panelWidth - paddingLeft - paddingRight);
  }

  _maxFittableColumns() {
    // When the user has explicitly set ports_per_row, honour it unconditionally.
    // The measured panel width must not override an intentional layout choice.
    const configuredPPR = Number.parseInt(this._config?.ports_per_row, 10);
    if (Number.isFinite(configuredPPR) && configuredPPR > 0) return Infinity;

    const portSize = this._portSize();
    const panelContentWidth = this._measuredFrontPanelContentWidth();
    const hostWidth = this._measuredCardWidth();
    if (!panelContentWidth && !hostWidth) return Infinity;

    // Use a tighter slot estimate so measured width does not under-count columns.
    const horizontalPadding = 24;
    const gap = 6;
    const slotWidth = Math.max(1, portSize - 2);
    const available = panelContentWidth > 0
      ? panelContentWidth
      : Math.max(180, hostWidth - horizontalPadding);
    return Math.max(1, Math.floor((available + gap) / (slotWidth + gap)));
  }

  _wholeNumberState(entityId) {
    if (!entityId || !this._hass) return "—";
    const obj = stateObj(this._hass, entityId);
    if (!obj) return "—";

    const raw = Number.parseFloat(String(obj.state ?? "").replace(",", "."));
    if (!Number.isFinite(raw)) return formatState(this._hass, entityId);

    const unit = obj.attributes?.unit_of_measurement;
    const intValue = Math.round(raw);
    return unit ? `${intValue} ${unit}` : String(intValue);
  }

  _apStatusRaw(entityId) {
    if (!entityId || !this._hass) return "—";
    const obj = stateObj(this._hass, entityId);
    if (!obj?.state) return "—";
    return String(obj.state);
  }

  _apStatusState(entityId) {
    const raw = this._apStatusRaw(entityId);
    return raw === "—" ? raw : this._translateState(raw);
  }

  _apUptimeState(entityId) {
    if (!entityId || !this._hass) return "—";
    return formatUptimeState(this._hass, entityId);
  }

  _apLedColorValue() {
    const colorEntity = this._ctx?.led_color_entity;
    const colorStateObj = colorEntity ? stateObj(this._hass, colorEntity) : null;
    const raw = String(colorStateObj?.state || "").trim();
    if (raw && raw !== "unknown" && raw !== "unavailable") {
      if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) return raw;
      if (/^rgb\(/i.test(raw)) return raw;
    }

    const ledObj = this._ctx?.led_switch_entity ? stateObj(this._hass, this._ctx.led_switch_entity) : null;
    const rgbAttr = ledObj?.attributes?.rgb_color || colorStateObj?.attributes?.rgb_color;
    if (Array.isArray(rgbAttr) && rgbAttr.length === 3) {
      const [r, g, b] = rgbAttr.map((n) => Math.max(0, Math.min(255, Number(n) || 0)));
      return `rgb(${r}, ${g}, ${b})`;
    }

    const named = raw.toLowerCase();
    const map = {
      blue: "#0000ff",
      white: "#ffffff",
      red: "#ff3b30",
      green: "#33d35d",
      orange: "#efb21a",
      amber: "#efb21a",
      yellow: "#efb21a",
      warm_white: "#f5deb3",
      cool_white: "#dbeafe",
      purple: "#8b5cf6",
      pink: "#ec4899",
    };
    return map[named] || null;
  }

  _apLedState() {
    const ledEntity = this._ctx?.led_switch_entity;
    const ledEnabled = ledEntity ? isOn(this._hass, ledEntity) : this._isDeviceOnline();
    const defaultColor = this._config?.ap_led_color || this._ctx?.layout?.apLedDefaultColor || "#0000ff";
    const ringColor = ledEnabled ? (this._apLedColorValue() || defaultColor) : "#868b93";
    return { ledEntity, ledEnabled, ringColor };
  }

  _enabledNetworkMetrics() {
    if (this._ctx?.type === "access_point" && this._config?.show_uplink_metrics === true) return this._ctx.network_metrics;
    if (this._ctx?.type === "gateway" && this._config?.show_speedtest === true) return this._ctx.network_metrics;
    return null;
  }

  _renderNetworkMetrics() {
    const metrics = this._enabledNetworkMetrics();
    if (!metrics || !Object.keys(metrics).length) return "";
    const labels = {
      device_uplink_rx_rate: "RX",
      device_uplink_tx_rate: "TX",
      device_uplink_mlo_links: "MLO",
      speedtest_download: "Download",
      speedtest_upload: "Upload",
      speedtest_ping: "Ping",
    };
    const items = [];
    for (const [key, id] of Object.entries(metrics)) {
      const obj = this._hass?.states?.[id];
      const raw = String(obj?.state ?? "").trim();
      const number = Number(raw);
      if (!raw || !Number.isFinite(number) || number < 0) continue;
      const unit = obj.attributes?.unit_of_measurement;
      const value = this._hass.formatEntityState?.(obj) || (unit ? `${number} ${unit}` : String(number));
      items.push(`<div class="detail-item">
        <div class="detail-label">${labels[key]}</div>
        <div class="detail-value">${this._escapeHtml(value)}</div>
      </div>`);
    }
    if (!items.length) return "";
    const title = this._ctx.type === "gateway" ? "Speedtest" : this._t("uplink");
    return `<div class="section network-metrics">
      <div class="detail-title">${this._escapeHtml(title)}</div>
      <div class="network-values">${items.join("")}</div>
    </div>`;
  }

  _apUplinkText(uplink) {
    if (!uplink) return null;
    const deviceLabel = String(uplink.via_device_name || uplink.via_mac || "").trim();
    return deviceLabel || null;
  }

  _escapeAttr(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/'/g, "&#39;");
  }

  _escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  _safeClassToken(value, fallback = "") {
    const token = String(value ?? "").trim();
    if (!token) return fallback;
    return /^[a-z0-9_-]+$/i.test(token) ? token : fallback;
  }

  _formatEntityName(entityId, fallback = "") {
    const fallbackName = String(fallback ?? "").trim();
    const obj = entityId ? this._hass?.states?.[entityId] : null;
    const formatter = this._hass?.formatEntityName;

    if (obj && typeof formatter === "function") {
      try {
        const formatted = String(formatter(obj) ?? "").trim();
        if (formatted) return formatted;
      } catch {
        // Keep older Home Assistant versions and unexpected formatter failures silent.
      }
    }

    return fallbackName;
  }

  _fiveGPercent(entityId) {
    const raw = this._numericState(entityId);
    if (raw == null) return null;
    return Math.max(0, Math.min(100, raw));
  }

  _fiveGBackupDisplayData(uptime) {
    const cpuPercent = this._fiveGPercent(this._ctx?.cpu_utilization_entity);
    const memoryPercent = this._fiveGPercent(this._ctx?.memory_utilization_entity);

    return {
      uptime: String(uptime || "—"),
      cpuPercent,
      memoryPercent,
      cpuBar: cpuPercent ?? 0,
      memoryBar: memoryPercent ?? 0,
    };
  }

  _apUplinkTooltip(uplink) {
    if (!uplink) return "";
    const lines = [];
    const kind = String(uplink.kind || "").toLowerCase();

    if (kind === "mesh") lines.push("Mesh Uplink");
    else if (kind === "wired") lines.push("Wired Uplink");
    else lines.push("Uplink");

    if (uplink.via_device_name) lines.push(`Device: ${uplink.via_device_name}`);
    if (uplink.remote_port) lines.push(`Port: ${uplink.remote_port}`);
    if (uplink.via_mac) lines.push(`MAC: ${uplink.via_mac}`);

    return lines.join(" · ");
  }

  _toClientNames(value) {
    if (!Array.isArray(value)) return [];
    const out = [];
    for (const entry of value) {
      if (typeof entry === "string" && entry.trim()) {
        out.push(entry.trim());
        continue;
      }
      if (entry && typeof entry === "object") {
        const name =
          entry.name ||
          entry.hostname ||
          entry.client_name ||
          entry.display_name ||
          entry.mac ||
          "";
        if (String(name).trim()) out.push(String(name).trim());
      }
    }
    return out;
  }

  _getPortClientInfo(slot) {
    const candidates = new Set([
      slot?.link_entity,
      slot?.speed_entity,
      slot?.port_switch_entity,
      slot?.poe_power_entity,
      slot?.rx_entity,
      slot?.tx_entity,
      ...(Array.isArray(slot?.raw_entities) ? slot.raw_entities : []),
    ].filter(Boolean));

    const numericKeys = [
      "connected_clients",
      "client_count",
      "clients",
      "num_clients",
      "active_clients",
      "station_count",
    ];
    const listKeys = ["clients", "connected_clients", "client_list", "stations", "hosts"];

    let bestCount = null;
    let bestNames = [];

    for (const entityId of candidates) {
      const obj = stateObj(this._hass, entityId);
      const attrs = obj?.attributes;
      if (!attrs || typeof attrs !== "object") continue;

      const stateNum = Number.parseInt(String(obj?.state ?? ""), 10);
      if (
        Number.isInteger(stateNum) &&
        stateNum >= 0 &&
        (entityId.includes("clients") || String(attrs?.friendly_name || "").toLowerCase().includes("clients"))
      ) {
        if (bestCount == null || stateNum > bestCount) bestCount = stateNum;
      }

      for (const key of numericKeys) {
        const raw = attrs[key];
        const num = Number.parseInt(raw, 10);
        if (Number.isInteger(num) && num >= 0 && (bestCount == null || num > bestCount)) {
          bestCount = num;
        }
      }

      for (const key of listKeys) {
        const names = this._toClientNames(attrs[key]);
        if (names.length > bestNames.length) bestNames = names;
      }
    }

    if ((bestCount == null || bestCount === 0) && bestNames.length === 0) return null;
    const count = bestCount != null ? bestCount : bestNames.length;
    return { count, names: bestNames.slice(0, 8) };
  }

  _extractClientNameFromStateObj(obj, entityId) {
    const attrs = obj?.attributes || {};
    const fallback =
      String(attrs.friendly_name || "").trim() ||
      String(entityId || "")
        .replace(/^device_tracker\./i, "")
        .replace(/_/g, " ")
        .trim();

    return this._formatEntityName(entityId, fallback);
  }

  _extractPortFromAttributes(attrs, entityId = "") {
    const keys = [
      "port",
      "switch_port",
      "sw_port",
      "uplink_port",
      "uplink_remote_port",
      "remote_port",
      "network_port",
      "port_number",
      "wired_port",
    ];
    for (const key of keys) {
      const match = String(attrs?.[key] ?? "").match(/\d+/);
      if (match) return Number.parseInt(match[0], 10);
    }
    const textKeys = ["connected_to", "uplink", "uplink_source", "source", "network_path", "connection_path"];
    for (const key of textKeys) {
      const match = String(attrs?.[key] ?? "").match(/port\D*(\d+)/i);
      if (match) return Number.parseInt(match[1], 10);
    }
    const idMatch = String(entityId || "").match(/(?:^|[_-])port[_-]?(\d+)(?:[_-]|$)/i);
    if (idMatch) return Number.parseInt(idMatch[1], 10);
    return null;
  }

  _matchesParentDevice(attrs, deviceMac) {
    for (const macKey of PARENT_MAC_KEYS) {
      if (!attrs[macKey]) continue;
      const mac = normalizeMac(attrs[macKey]);
      if (mac) return mac === deviceMac;
    }
    const text = PARENT_TEXT_KEYS
      .map((field) => String(attrs[field] ?? "").trim())
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return [this._ctx?.name, this._ctx?.model].some((value) => {
      const name = String(value || "").trim().toLowerCase();
      return name && text.includes(name);
    });
  }

  _clientPort(entityId, obj, deviceMac) {
    if (!obj?.attributes || (entityId.startsWith("device_tracker.") && obj.state === "not_home")) return null;
    if (!hasParentAttributes(obj.attributes) || !this._matchesParentDevice(obj.attributes, deviceMac)) return null;
    const port = this._extractPortFromAttributes(obj.attributes, entityId);
    return Number.isInteger(port) && port > 0 ? port : null;
  }

  _buildPortClientIndex() {
    const deviceMac = normalizeMac(this._ctx?.identity?.primary_mac);
    const states = this._hass?.states;
    const byPort = new Map();
    if (!deviceMac || !states) return byPort;

    // Keep references only for clients contributing to this panel's tooltips.
    this._portClientStates = new Map();
    for (const entityId of Object.keys(states)) {
      const obj = states[entityId];
      const port = this._clientPort(entityId, obj, deviceMac);
      if (port == null) continue;
      this._portClientStates.set(entityId, obj);
      const attrs = obj.attributes;

      if (!byPort.has(port)) {
        byPort.set(port, { count: 0, names: new Set() });
      }
      const entry = byPort.get(port);

      if (entityId.startsWith("device_tracker.")) {
        const name = this._extractClientNameFromStateObj(obj, entityId);
        if (name) entry.names.add(name);
      }

      const stateNum = Number.parseInt(String(obj?.state ?? ""), 10);
      const friendly = String(attrs?.friendly_name || "").toLowerCase();
      const looksLikeClientCounter =
        entityId.includes("clients") ||
        friendly.includes("clients") ||
        friendly.includes("geräte");
      if (looksLikeClientCounter && Number.isInteger(stateNum) && stateNum >= 0) {
        entry.count = Math.max(entry.count, stateNum);
      }

      const attrNames = this._toClientNames(attrs?.clients || attrs?.connected_clients || attrs?.client_list);
      for (const name of attrNames) {
        entry.names.add(name);
      }

      entry.count = Math.max(entry.count, entry.names.size);
    }

    return byPort;
  }

  _buildSlotData(ctx) {
    const discovered = Array.isArray(ctx?.numberedPorts) ? ctx.numberedPorts : [];
    const numberedRaw = mergePortsWithLayout(ctx?.layout, discovered);

    const specialsRaw = mergeSpecialsWithLayout(
      ctx?.layout,
      ctx?.type === "gateway" ? discoverSpecialPorts(ctx.entities, ctx.layout?.interfacePorts) : [],
      discovered
    );

    this._applyManualPortSensorOverrides(numberedRaw, specialsRaw, ctx?.layout);

    if (ctx?.type === "gateway") {
      return applyLagGroups(applyPortNames(applyGatewayPortOverrides(
        this._config,
        specialsRaw,
        numberedRaw,
        ctx?.layout
      ), this._config?.port_name), this._config?.lag_groups);
    }

    return applyLagGroups(
      applyPortNames({ specials: specialsRaw, numbered: numberedRaw }, this._config?.port_name),
      this._config?.lag_groups
    );
  }

  _relevantStateEntityIds() {
    const ids = new Set();
    for (const entity of this._ctx?.entities || []) {
      if (entity?.entity_id) ids.add(entity.entity_id);
    }
    for (const entity of this._ctx?.telemetry_entities || []) {
      if (entity?.entity_id) ids.add(entity.entity_id);
    }

    const directEntityKeys = [
      "cpu_utilization_entity",
      "cpu_temperature_entity",
      "memory_utilization_entity",
      "temperature_entity",
      "online_entity",
      "uptime_entity",
      "clients_entity",
      "status_entity",
      "ap_status_entity",
      "led_switch_entity",
      "led_color_entity",
      "reboot_entity",
    ];
    for (const id of Object.values(this._enabledNetworkMetrics() || {})) ids.add(id);
    for (const key of directEntityKeys) {
      const entityId = this._ctx?.[key];
      if (entityId) ids.add(entityId);
    }

    for (const outlet of this._ctx?.outlet_entities || []) {
      if (outlet.entity_id) ids.add(outlet.entity_id);
      if (outlet.power_entity) ids.add(outlet.power_entity);
    }

    const { specials, numbered } = this._buildSlotData(this._ctx);
    const portEntityKeys = [
      "link_entity",
      "speed_entity",
      "poe_switch_entity",
      "poe_power_entity",
      "port_switch_entity",
      "power_cycle_entity",
      "rx_entity",
      "tx_entity",
    ];
    for (const slot of [...specials, ...numbered]) {
      for (const key of portEntityKeys) {
        if (slot?.[key]) ids.add(slot[key]);
      }
    }

    return ids;
  }

  _hasRelevantStateChanges(previousHass, nextHass) {
    const entityIds = this._relevantStateEntityIds();
    const nextStates = nextHass?.states || {};
    const previousRelevantStates = this._relevantStates;
    // Keep our own entity references: wrappers can reuse hass or its states
    // map and replace entries before calling the setter again.
    this._relevantStates = new Map(Array.from(entityIds, (id) => [id, nextStates[id]]));

    if (previousHass?.language !== nextHass?.language ||
        previousHass?.locale !== nextHass?.locale ||
        previousHass?.formatEntityName !== nextHass?.formatEntityName) return true;

    if (!previousRelevantStates || !entityIds.size) return true;

    for (const id of entityIds) {
      if (previousRelevantStates.get(id) !== this._relevantStates.get(id)) return true;
    }

    return this._hasPortClientChanges(nextStates);
  }

  _hasPortClientChanges(nextStates) {
    if (!this._portClientStates) return false;
    // The old states map may already contain the new entry or have lost it.
    for (const [id, client] of this._portClientStates) {
      if (nextStates[id] !== client) return true;
    }

    // New clients may be outside the device registry, including sensor-based counters.
    const deviceMac = normalizeMac(this._ctx?.identity?.primary_mac);
    for (const id of Object.keys(nextStates)) {
      if (this._portClientStates.has(id)) continue;
      if (this._clientPort(id, nextStates[id], deviceMac) != null) return true;
    }
    return false;
  }

  _manualPortSpeedOverrides() {
    const out = new Map();
    const entries = Object.entries(this._config || {});

    for (const [key, value] of entries) {
      const match = String(key || "").match(/^port_(\d+)$/i);
      if (!match) continue;

      const port = Number.parseInt(match[1], 10);
      const entityId = String(value || "").trim();
      if (!Number.isInteger(port) || port < 1 || !entityId) continue;

      out.set(port, entityId);
    }

    return out;
  }

  _applyManualPortSensorOverrides(numbered, specials, layout) {
    const overrides = this._manualPortSpeedOverrides();
    if (!overrides.size) return;

    const overrideEntities = new Set(overrides.values());
    // Merged slots may share objects and entity lists with the device context.
    // Keep overrides local to this render, including sensors moved from another port.
    for (const slots of [numbered, specials]) {
      for (const [index, slot] of slots.entries()) {
        if (overrides.has(slot.port)) {
          slots[index] = { ...slot, raw_entities: [...(slot.raw_entities || [])] };
        } else if (overrideEntities.has(slot.speed_entity)) {
          slots[index] = { ...slot, speed_entity: null };
        }
      }
    }

    const allSlots = [...numbered, ...specials];
    for (const [port, entityId] of overrides.entries()) {
      const slot = allSlots.find((entry) => entry.port === port);
      if (!slot) continue;

      slot.speed_entity = entityId;
      if (!slot.raw_entities.includes(entityId)) slot.raw_entities.push(entityId);

      const derivedRx = this._deriveTelemetrySibling(entityId, "rx");
      if (derivedRx) {
        slot.rx_entity = derivedRx;
        if (!slot.raw_entities.includes(derivedRx)) slot.raw_entities.push(derivedRx);
      }

      const derivedTx = this._deriveTelemetrySibling(entityId, "tx");
      if (derivedTx) {
        slot.tx_entity = derivedTx;
        if (!slot.raw_entities.includes(derivedTx)) slot.raw_entities.push(derivedTx);
      }

      // A manual speed mapping must not restore PoE on input-only or data ports.
      if (!allowsPoeOutput(layout, port)) continue;
      const derivedPoePower = this._deriveTelemetrySibling(entityId, "poe_power");
      if (derivedPoePower) {
        slot.poe_power_entity = derivedPoePower;
        if (!slot.raw_entities.includes(derivedPoePower)) slot.raw_entities.push(derivedPoePower);
      }

      const derivedPoeSwitch = this._deriveTelemetrySibling(entityId, "poe_switch");
      if (derivedPoeSwitch) {
        slot.poe_switch_entity = derivedPoeSwitch;
        if (!slot.raw_entities.includes(derivedPoeSwitch)) slot.raw_entities.push(derivedPoeSwitch);
      }
    }
  }

  _deriveTelemetrySibling(speedEntityId, metric) {
    const source = String(speedEntityId || "").trim();
    if (!source.startsWith("sensor.") || !source.endsWith("_link_speed")) return null;

    const base = source.replace(/^sensor\./i, "").replace(/_link_speed$/i, "");
    if (!base) return null;

    const candidates = metric === "rx"
      ? [`sensor.${base}_rx`]
      : metric === "tx"
        ? [`sensor.${base}_tx`]
        : metric === "poe_power"
          ? [
              `sensor.${base}_poe_power`,
              `sensor.${base}_poe_consumption`,
              `sensor.${base}_power_draw`,
            ]
          : metric === "poe_switch"
            ? [
                `switch.${base}_poe`,
                `switch.${base}_poe_enabled`,
                `switch.${base}_poe_port_control`,
                `switch.${base}_port_poe`,
              ]
            : [];

    if (!candidates.length) return null;
    return candidates.find((candidate) => !!this._hass?.states?.[candidate]) || null;
  }

  _normalizePortList(value) {
    if (!Array.isArray(value)) return [];
    const numeric = value
      .map((entry) => Number.parseInt(entry, 10))
      .filter((num) => Number.isInteger(num) && num > 0);
    return Array.from(new Set(numeric)).sort((a, b) => a - b);
  }

  _applySpecialPortSelection(specials, numbered) {
    const specialPortDefaults = specials
      .map((slot) => slot?.port)
      .filter((port) => Number.isInteger(port));
    const hasEditMode = this._config?.edit_special_ports === true;
    const hasExplicitSpecialPorts =
      hasEditMode && Object.prototype.hasOwnProperty.call(this._config || {}, "special_ports");

    const selectedPorts = hasEditMode
      ? (hasExplicitSpecialPorts
          ? this._normalizePortList(this._config?.special_ports)
          : this._normalizePortList(specialPortDefaults))
      : this._normalizePortList([
          ...specialPortDefaults,
          ...this._normalizePortList(this._config?.custom_special_ports),
        ]);

    const allByPort = new Map();
    for (const slot of [...specials, ...numbered]) {
      if (!Number.isInteger(slot?.port) || allByPort.has(slot.port)) continue;
      allByPort.set(slot.port, slot);
    }

    const selectedSet = new Set(selectedPorts);
    const nextSpecials = selectedPorts
      .map((port) => allByPort.get(port))
      .filter(Boolean)
      .map((slot) => ({ ...slot, kind: "special", label: slot.label || String(slot.port) }));

    const numberedByPort = new Map(
      numbered
        .filter((slot) => Number.isInteger(slot?.port))
        .map((slot) => [slot.port, slot])
    );

    const nextNumbered = numbered
      .filter((slot) => !selectedSet.has(slot.port))
      .map((slot) => ({ ...slot, kind: "numbered", label: slot.label || String(slot.port) }));

    for (const slot of specials) {
      if (!Number.isInteger(slot?.port) || selectedSet.has(slot.port)) continue;
      if (numberedByPort.has(slot.port)) continue;
      nextNumbered.push({
        ...slot,
        key: `port-${slot.port}`,
        kind: "numbered",
        label: String(slot.port),
      });
    }

    nextNumbered.sort((a, b) => (a.port || 0) - (b.port || 0));
    return { specials: nextSpecials, numbered: nextNumbered };
  }

  _buildEffectiveRows(ctx, numbered) {
    const baseRows = (ctx?.layout?.rows || []).map((row) => [...row]);
    const knownPorts = new Set(baseRows.flat());
    const orderedPorts = numbered
      .map((slot) => slot?.port)
      .filter((port) => Number.isInteger(port))
      .sort((a, b) => a - b);

    const extraPorts = numbered
      .map((slot) => slot?.port)
      .filter((port) => Number.isInteger(port) && !knownPorts.has(port))
      .sort((a, b) => a - b);

    const fitCols = this._maxFittableColumns();
    // Remember the column count this layout was built with, so _finalizeRender
    // can tell a stale panel from a settled one. Record it before the empty
    // early return: a panel with no ports must settle too, or _finalizeRender
    // re-renders it on every frame.
    this._renderedFittableColumns = fitCols;

    if (!extraPorts.length && !baseRows.length && !orderedPorts.length) return [];

    if (!baseRows.length) {
      if (!Number.isFinite(fitCols) || extraPorts.length <= fitCols) return [extraPorts];
      const packed = [];
      for (let i = 0; i < extraPorts.length; i += fitCols) {
        packed.push(extraPorts.slice(i, i + fitCols));
      }
      return packed;
    }

    const rows = baseRows.map((row) => [...row]);
    if (extraPorts.length) rows[rows.length - 1].push(...extraPorts);
    const widestRow = rows.reduce((max, row) => Math.max(max, row.length), 0);
    if (!Number.isFinite(fitCols) || widestRow <= fitCols) return rows;

    const packedRows = [];
    for (let i = 0; i < orderedPorts.length; i += fitCols) {
      packedRows.push(orderedPorts.slice(i, i + fitCols));
    }
    return packedRows;
  }

  _shouldUseOddEvenRows(ctx, numbered) {
    if (!ctx || (ctx.type !== "switch" && ctx.type !== "gateway")) return false;
    if (this._config?.force_sequential_ports === true) return false;
    // Explicit per-layout overrides always win.
    if (ctx?.layout?.rj45_odd_even === true) return true;
    if (ctx?.layout?.rj45_odd_even === false) return false;
    // Devices with an explicit multi-row frontStyle (six-grid, eight-grid, dual-row,
    // quad-row) already define their own row groupings.  Applying odd/even reordering
    // on top would break those groupings (e.g. a USW Pro 24 ending up with 6 columns
    // instead of the declared 6-per-row layout).
    const frontStyle = String(ctx?.layout?.frontStyle || "");
    if (["dual-row", "six-grid", "eight-grid", "quad-row"].includes(frontStyle)) {
      return false;
    }
    const portCount = (numbered || []).filter((slot) => Number.isInteger(slot?.port)).length;
    return portCount > 8;
  }

  _applyOddEvenRows(rows) {
    const out = [];
    for (let i = 0; i < rows.length; i += 2) {
      const first = rows[i] || [];
      const second = rows[i + 1] || [];
      const pair = [...first, ...second];
      if (pair.length <= 1) {
        if (first.length) out.push(first);
        if (second.length) out.push(second);
        continue;
      }

      const odds = pair.filter((port) => Number.isInteger(port) && port % 2 === 1);
      const evens = pair.filter((port) => Number.isInteger(port) && port % 2 === 0);
      if (odds.length && evens.length) {
        out.push(odds, evens);
      } else {
        if (first.length) out.push(first);
        if (second.length) out.push(second);
      }
    }
    return out;
  }

  _rotate180Enabled(ctx) {
    const type = ctx?.type;
    const rawRotate = this._config?.rotate180;
    const rotate180 =
      rawRotate === true ||
      rawRotate === "true" ||
      rawRotate === 1 ||
      rawRotate === "1";

    return (type === "switch" || type === "gateway") && rotate180;
  }

  _resetDeviceContext() {
    this._clearContextRetryTimer();
    this._contextRetryAt = 0;
    ++this._loadToken;
    this._clearUptimeRefreshTimer();
    this._ctx = null;
    this._selectedKey = null;
    this._fakeOutletStates.clear();
    this._clearUpsOutletActions();
    this._loadedDeviceId = null;
    this._contextLoadedAt = 0;
    this._relevantStates = null;
    this._portClientStates = null;
    this._loading = false;
  }

  _clearContextRetryTimer() {
    clearTimeout(this._contextRetryTimer);
    this._contextRetryTimer = null;
  }

  _scheduleContextRetry() {
    if (!this.isConnected || this._contextRetryTimer !== null) return;
    this._contextRetryTimer = setTimeout(() => {
      this._contextRetryTimer = null;
      this._ensureLoaded();
    }, Math.max(0, this._contextRetryAt - Date.now()));
  }

  async _ensureLoaded() {
    if (!this._hass || !this._config?.device_id) return;

    const currentId = this._config.device_id;
    const refreshing = this._loadedDeviceId === currentId && !!this._ctx;
    if (refreshing && !this._contextRetryAt && Date.now() - this._contextLoadedAt < CONTEXT_REFRESH_INTERVAL) return;
    if (this._loading) return;

    // Keep the deadline across navigation, but only run retries while mounted.
    if (this._contextRetryAt && !this.isConnected) return;
    if (Date.now() < this._contextRetryAt) {
      this._scheduleContextRetry();
      return;
    }
    this._clearContextRetryTimer();
    this._contextRetryAt = 0;
    this._loading = true;
    this._log("debug", refreshing ? "refreshing device context" : "loading device context");
    if (!refreshing) this._render();
    const token = ++this._loadToken;

    try {
      const { context: ctx, retryAt } = await loadDeviceContext(this._hass, currentId, this._config);
      if (token !== this._loadToken) return;

      this._contextRetryAt = retryAt;
      // Failed lists already use cached values. Honor removals in successful lists.
      this._ctx = ctx;
      // hass may have advanced while registry requests were pending.
      this._refreshTelemetrySelection();
      this._loadedDeviceId = currentId;
      this._contextLoadedAt = Date.now();
      const slotData = this._buildSlotData(ctx);
      if (this._shouldLog("info")) this._logDeviceContext(ctx, slotData);
      const displaySlots = this._applySpecialPortSelection(slotData.specials, slotData.numbered);
      const outlets = isOutletDeviceType(ctx?.type) ? ctx.outlet_entities || [] : [];
      const available = [
        ...outlets.map((outlet) => ({ key: `outlet:${outlet.index}` })),
        ...displaySlots.specials, ...displaySlots.numbered,
      ];
      const selectedStillExists = available.some((slot) => slot.key === this._selectedKey);
      if (!selectedStillExists) {
        if (outlets.length) {
          this._selectedKey = isDynamicOutletDetailsEnabled(this._config)
            ? null
            : `outlet:${getDefaultUpsOutlet(outlets, this._config?.default_outlet).index}`;
        } else {
          const defaultPort = getDefaultPort(
            [...slotData.specials, ...slotData.numbered],
            getDefaultPortCandidates(
              ctx?.type,
              ctx?.layout,
              slotData.specials,
              slotData.numbered
            ),
            this._config?.default_uplink_port,
            (slot) => this._isPortConnected(slot)
          );
          this._selectedKey = this._config?.dynamic_port_details === true
            ? null
            : resolveDisplayPort(defaultPort, available)?.key || null;
        }
      }
    } catch (err) {
      this._log("error", "Failed to load device context", err);
      if (token !== this._loadToken) return;
      if (!refreshing) {
        this._ctx = null;
        this._loadedDeviceId = null;
        this._contextLoadedAt = 0;
      } else {
        this._contextLoadedAt = Date.now();
      }
    }

    this._loading = false;
    if (!this._contextRetryAt && !this._ctx && this._config.fake_device !== true) {
      this._contextRetryAt = Date.now() + CONTEXT_REFRESH_INTERVAL;
    }
    if (this._contextRetryAt) this._scheduleContextRetry();
    this._render();
  }

  _selectKey(key) {
    const dynamic = key?.startsWith("outlet:")
      ? isDynamicOutletDetailsEnabled(this._config)
      : this._config?.dynamic_port_details === true;
    this._selectedKey = dynamic && this._selectedKey === key
      ? null
      : key;
    this._render();
  }

  async _toggleEntity(entityId) {
    if (!entityId || !this._hass) return;
    const [domain] = entityId.split(".");
    this._log("debug", "toggle entity", entityId);
    await this._hass.callService(domain, "toggle", { entity_id: entityId });
  }

  async _pressButton(entityId, action) {
    if (!entityId || !this._hass) return;
    if (this._config?.confirm_restart_actions !== false) {
      const target = this._hass.states?.[entityId]?.attributes?.friendly_name || entityId;
      const message = this._t("confirm_restart_action")
        .replace("{action}", () => this._t(action))
        .replace("{target}", () => target);
      if (!window.confirm(message)) return;
    }
    this._log("debug", "press button", entityId);
    await this._hass.callService("button", "press", { entity_id: entityId });
  }

  _title() {
    if (this._config?.show_name === false) return "";
    if (this._config?.name) return this._config.name;
    if (this._ctx?.name) return this._ctx.name;
    return "UniFi Device Card";
  }

  _subtitle() {
    if (!this._config?.device_id || !this._ctx) return `Version ${VERSION}`;
    const fw = this._ctx?.firmware;
    const model = this._ctx?.layout?.displayModel || this._ctx?.model || "";
    return fw ? `${model} · FW ${fw}` : model;
  }

  _openDevicePage() {
    const deviceId = this._config?.device_id;
    if (!deviceId || this._ctx?.fake_device === true) return;

    const path = `/config/devices/device/${encodeURIComponent(deviceId)}`;
    window.history.pushState(null, "", path);
    window.dispatchEvent(new Event("location-changed"));
  }

  _attachDeviceLinkHandler() {
    const link = this.shadowRoot?.querySelector("[data-action='open-device']");
    if (!link) return;

    link.addEventListener("click", () => this._openDevicePage());
    link.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      this._openDevicePage();
    });
  }

  _headerMetrics() {
    if (!this._telemetryEnabled() || !this._ctx || !this._hass) return [];

    const metrics = [
      { key: "cpu_utilization", entity: this._ctx.cpu_utilization_entity },
      { key: "cpu_temperature", entity: this._ctx.cpu_temperature_entity },
      { key: "memory_utilization", entity: this._ctx.memory_utilization_entity },
      { key: "temperature", entity: this._ctx.temperature_entity },
      ...(this._ctx?.layout?.supportsIntegratedWifi
        ? [{ key: "clients", entity: this._ctx.clients_entity, wholeNumber: true }]
        : []),
    ];

    const seenEntities = new Set();
    return metrics
      .filter((item) => {
        if (!item.entity) return false;
        if (seenEntities.has(item.entity)) return false;
        seenEntities.add(item.entity);
        return (item.wholeNumber ? this._wholeNumberState(item.entity) : formatState(this._hass, item.entity)) !== "—";
      })
      .map((item) => ({
        key: item.key,
        label: this._t(item.key),
        value: item.wholeNumber ? this._wholeNumberState(item.entity) : formatState(this._hass, item.entity),
      }));
  }

  _headerMetricsHTML(metrics) {
    return `<div class="meta-list"${metrics.length ? "" : " hidden"}>${metrics.map((item) => `
      <div class="meta-row" data-metric="${this._escapeAttr(item.key)}">
        <div class="meta-label">${this._escapeHtml(item.label)}:</div>
        <div class="meta-value">${this._escapeHtml(item.value)}</div>
      </div>`).join("")}</div>`;
  }

  _updateHeaderMetrics(metrics) {
    const list = this.shadowRoot.querySelector(".header-info > .meta-list");
    if (!list) return false;

    const remaining = new Map(Array.from(list.children, (row) => [row.dataset.metric, row]));
    for (const [index, item] of metrics.entries()) {
      let row = remaining.get(item.key);
      remaining.delete(item.key);
      if (!row) {
        row = document.createElement("div");
        row.className = "meta-row";
        row.dataset.metric = item.key;
        for (const className of ["meta-label", "meta-value"]) {
          const cell = document.createElement("div");
          cell.className = className;
          row.appendChild(cell);
        }
      }
      const label = row.querySelector(".meta-label");
      const value = row.querySelector(".meta-value");
      if (label.textContent !== `${item.label}:`) label.textContent = `${item.label}:`;
      if (value.textContent !== item.value) value.textContent = item.value;
      if (list.children[index] !== row) list.insertBefore(row, list.children[index] || null);
    }
    for (const row of remaining.values()) row.remove();
    if (list.hidden !== !metrics.length) list.hidden = !metrics.length;
    return true;
  }

  _upsMetrics() {
    if (!this._telemetryEnabled() || !this._ctx || !this._hass) return [];
    const battery = getUpsBatteryLevel(this._hass, this._ctx);
    const runtime = formatUpsRuntime(this._hass, getUpsRuntimeSeconds(this._hass, this._ctx));
    if (this._ctx.fake_device) {
      const load = this._upsLoad();
      return [
        { key: "ups_battery_level", value: battery == null ? "—" : formatUpsNumber(this._hass, battery / 100, { style: "percent", maximumFractionDigits: 0 }) },
        { key: "ups_battery_runtime", value: runtime },
        ...(load ? [
          { key: "ups_output_power", value: `${formatUpsNumber(this._hass, load.consumption)} W` },
          { key: "ups_power_budget", value: `${formatUpsNumber(this._hass, load.budget)} W` },
        ] : []),
      ].filter((item) => item.value !== "—").map((item) => ({ ...item, label: this._t(item.key) }));
    }
    return [
      "ups_battery_level",
      "ups_battery_runtime",
      "ups_output_power",
      "ups_output_current",
      "ups_output_voltage",
      "ups_input_voltage",
      "ups_bypass_voltage",
      "ups_output_power_factor",
      "ups_power_budget",
      "ups_power_consumption",
    ].map((key) => ({ key, entity: this._ctx[`${key}_entity`] }))
      .filter((item) => item.entity && formatState(this._hass, item.entity) !== "—")
      .map((item) => ({ key: item.key, label: this._t(item.key), value: item.key === "ups_battery_runtime" ? runtime
        : item.key === "ups_battery_level" && battery != null
          ? formatUpsNumber(this._hass, battery / 100, { style: "percent", maximumFractionDigits: 0 })
          : formatState(this._hass, item.entity) }));
  }

  _upsLoad() {
    if (!this._ctx?.fake_device) return getUpsLoad(this._hass, this._ctx);
    const consumption = (this._ctx.outlet_entities || []).reduce((total, outlet) =>
      total + (this._upsOutletState(outlet) === "on" ? outlet.preview_power || 0 : 0), 0);
    const previewKey = this._ctx.type === "power_distribution" ? "preview_power" : "preview_ups";
    return getUpsLoad(this._hass, { ...this._ctx, [previewKey]: {
      ...this._ctx[previewKey], power_consumption: consumption,
    } });
  }

  _renderUpsSummary(battery, runtime, load, loadLabel = this._t("ups_load")) {
    if (battery == null && runtime === "—" && !load) return "";
    const percentText = (value) => formatUpsNumber(this._hass, value / 100, { style: "percent", maximumFractionDigits: 0 });
    return `<div class="ups-summary">
      ${battery != null ? `<div class="ups-summary-item">
        <div class="detail-label">${this._escapeHtml(this._t("ups_battery_level"))}</div>
        <div class="detail-value">${this._escapeHtml(percentText(battery))}</div>
        <div class="ups-meter" role="progressbar" aria-label="${this._escapeAttr(this._t("ups_battery_level"))}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${battery}"><i style="width:${battery}%"></i></div>
      </div>` : ""}
      ${runtime !== "—" ? `<div class="ups-summary-item">
        <div class="detail-label">${this._escapeHtml(this._t("ups_battery_runtime"))}</div>
        <div class="detail-value">${this._escapeHtml(runtime)}</div>
      </div>` : ""}
      ${load ? `<div class="ups-summary-item">
        <div class="detail-label">${this._escapeHtml(loadLabel)}</div>
        <div class="detail-value">${this._escapeHtml(`${formatUpsNumber(this._hass, load.consumption)} W · ${percentText(load.percent)}`)}</div>
        <div class="ups-meter load" title="${this._escapeAttr(`${this._t("ups_power_budget")}: ${formatUpsNumber(this._hass, load.budget)} W`)}"><i style="width:${Math.min(100, load.percent)}%"></i></div>
      </div>` : ""}
    </div>`;
  }

  _upsOutletState(outlet) {
    if (this._ctx?.fake_device === true) {
      return this._fakeOutletStates.get(outlet.index) || outlet.preview_state || "off";
    }
    const state = this._hass?.states?.[outlet?.entity_id]?.state;
    return state === "on" || state === "off" ? state : null;
  }

  _upsOutletPower(outlet) {
    if (this._ctx?.fake_device === true) {
      if (!Number.isFinite(outlet.preview_power)) return null;
      return `${this._upsOutletState(outlet) === "on" ? outlet.preview_power || 0 : 0} W`;
    }
    return outlet.power_entity ? formatState(this._hass, outlet.power_entity) : null;
  }

  async _toggleUpsOutlet(index) {
    const outlet = this._ctx?.outlet_entities?.find((item) => item.index === index);
    if (!outlet || this._pendingOutletActions.has(index)) return;
    const state = this._upsOutletState(outlet);
    if (!state) return;
    if (state === "on" && this._config?.confirm_outlet_off === true &&
        !window.confirm(this._t("ups_confirm_outlet_off").replace("{outlet}", () => outlet.label))) return;
    this._outletErrors.delete(index);
    if (this._ctx?.fake_device === true) {
      this._fakeOutletStates.set(index, state === "on" ? "off" : "on");
      this._render();
    } else if (outlet.entity_id) {
      const action = { entityId: outlet.entity_id, target: state === "on" ? "off" : "on", serviceComplete: false, timer: null };
      this._pendingOutletActions.set(index, action);
      this._render();
      try {
        await this._hass.callService("switch", action.target === "on" ? "turn_on" : "turn_off", { entity_id: action.entityId });
        if (this._pendingOutletActions.get(index) !== action) return;
        action.serviceComplete = true;
        this._finishConfirmedUpsOutletActions();
        if (this._pendingOutletActions.get(index) === action) {
          action.timer = setTimeout(() => {
            if (this._pendingOutletActions.get(index) !== action) return;
            this._pendingOutletActions.delete(index);
            this._outletErrors.set(index, "ups_outlet_no_confirmation");
            this._render();
          }, OUTLET_STATE_CONFIRMATION_TIMEOUT);
        }
      } catch (err) {
        if (this._pendingOutletActions.get(index) !== action) return;
        this._pendingOutletActions.delete(index);
        this._outletErrors.set(index, "ups_outlet_action_failed");
        this._log("error", "UPS outlet action failed", err);
      }
      this._render();
    }
  }

  _finishConfirmedUpsOutletActions() {
    let changed = false;
    for (const [index, action] of this._pendingOutletActions) {
      if (!action.serviceComplete || this._hass?.states?.[action.entityId]?.state !== action.target) continue;
      clearTimeout(action.timer);
      this._pendingOutletActions.delete(index);
      changed = true;
    }
    return changed;
  }

  _clearUpsOutletActions() {
    for (const action of this._pendingOutletActions.values()) clearTimeout(action.timer);
    this._pendingOutletActions.clear();
    this._outletErrors.clear();
  }

  _renderUpsOutletPort(outlet, light = false, selectedKey = null) {
    const rawState = this._upsOutletState(outlet);
    const enabled = rawState === "on";
    const state = rawState ? this._t(enabled ? "state_on" : "state_off") : "—";
    const key = `outlet:${outlet.index}`;
    return `<button class="ups-outlet-port${light ? " light" : ""}${enabled ? " enabled" : ""}${selectedKey === key ? " selected" : ""}" data-outlet-key="${this._escapeAttr(key)}" aria-pressed="${selectedKey === key}" title="${this._escapeAttr([outlet.label, state, this._upsOutletPower(outlet)].filter(Boolean).join(" · "))}">
      <span class="ups-outlet-socket"><span class="ups-outlet-recess"><i></i><i></i><i></i></span></span>
      <span class="ups-outlet-led"></span>
      <span class="ups-outlet-label">${this._escapeHtml(outlet.label)}</span>
      ${this._config?.outlet_power_badges === true && this._upsOutletPower(outlet) != null ? `<span class="ups-outlet-power">${this._escapeHtml(this._upsOutletPower(outlet))}</span>` : ""}
    </button>`;
  }

  _renderUpsOutletDetail(outlet) {
    const rawState = this._upsOutletState(outlet);
    const enabled = rawState === "on";
    const state = rawState ? this._t(enabled ? "state_on" : "state_off") : "—";
    const power = this._upsOutletPower(outlet);
    const pending = this._pendingOutletActions.has(outlet.index);
    const error = this._outletErrors.get(outlet.index);
    return `<div class="detail-title">${this._escapeHtml(outlet?.label || this._t("ups_outlets"))}</div>
      <div class="detail-grid">
        <div class="detail-item">
          <div class="detail-label">${this._escapeHtml(this._t("ups_outlet_status"))}</div>
          <div class="detail-value ${rawState ? (enabled ? "online" : "offline") : ""}">${this._escapeHtml(state)}</div>
        </div>
        ${power != null ? `<div class="detail-item">
          <div class="detail-label">${this._escapeHtml(this._t("ups_outlet_power"))}</div>
          <div class="detail-value">${this._escapeHtml(power)}</div>
        </div>` : ""}
      </div>
      ${outlet?.entity_id || this._ctx?.fake_device === true ? `<div class="actions">
        <button class="action-btn ${enabled ? "secondary" : "primary"}" data-action="toggle-outlet" data-outlet-index="${outlet.index}" ${rawState && !pending ? "" : "disabled"} aria-busy="${pending}">
          ${this._escapeHtml(this._t(pending ? "ups_outlet_switching" : enabled ? "ups_outlet_turn_off" : "ups_outlet_turn_on"))}
        </button>
      </div>` : ""}
      ${error ? `<div class="ups-action-error" role="alert">${this._escapeHtml(this._t(error))}</div>` : ""}
      ${this._ctx?.fake_device === true ? `<div class="muted">${this._escapeHtml(this._t("ups_outlet_preview"))}</div>` : ""}`;
  }

  _renderOutletCount(outlets) {
    if (!outlets.length) return "";
    const on = outlets.filter((outlet) => this._upsOutletState(outlet) === "on").length;
    const unknown = outlets.filter((outlet) => !this._upsOutletState(outlet)).length;
    const text = this._t("ups_outlet_count").replace("{on}", String(on)).replace("{total}", String(outlets.length));
    const title = unknown ? this._t("ups_outlet_unknown_count").replace("{count}", String(unknown)) : text;
    return `<span class="chip compact" title="${this._escapeAttr(title)}">${this._escapeHtml(text)}${unknown ? " · —" : ""}</span>`;
  }

  _renderPowerOutlet(outlet, selectedKey) {
    const rawState = this._upsOutletState(outlet);
    const state = rawState ? this._t(rawState === "on" ? "state_on" : "state_off") : "—";
    const key = `outlet:${outlet.index}`;
    const selected = selectedKey === key;
    const power = this._config?.outlet_power_badges === true ? this._upsOutletPower(outlet) : null;
    return `<button class="ups-outlet-port power-outlet-port${selected ? " selected" : ""}" data-outlet-key="${key}" aria-pressed="${selected}" title="${this._escapeAttr([outlet.label, state, this._upsOutletPower(outlet)].filter(Boolean).join(" · "))}">
      <span class="power-outlet-symbol${rawState === "on" ? " enabled" : ""}" aria-hidden="true">⏻</span>
      <span class="power-outlet-label">${this._escapeHtml(outlet.label)}</span>
      <span class="power-outlet-status">${this._escapeHtml(state)}</span>
      ${power != null ? `<span class="ups-outlet-power">${this._escapeHtml(power)}</span>` : ""}
    </button>`;
  }

  _renderPowerCard(ctx) {
    const outlets = ctx.outlet_entities || [];
    const selectedOutlet = outlets.find((outlet) => `outlet:${outlet.index}` === this._selectedKey)
      || (isDynamicOutletDetailsEnabled(this._config) ? null : getDefaultUpsOutlet(outlets, this._config?.default_outlet));
    const load = this._telemetryEnabled() ? this._upsLoad() : null;
    const summary = this._renderUpsSummary(null, "—", load, this._t("power_load"));
    const metrics = this._telemetryEnabled() ? ["ups_power_budget", "ups_power_consumption"]
      .filter((key) => !load || key === "ups_power_budget")
      .map((key) => ({ label: this._t(key), value: ctx.fake_device && load
        ? `${formatUpsNumber(this._hass, load.budget)} W` : formatState(this._hass, ctx[`${key}_entity`]) }))
      .filter((item) => item.value !== "—") : [];
    const headerTitle = this._title();
    if (!this._setCardContent(`${cardStyles(this._config)}
      <ha-card style="${this._cardBackgroundVars()}${this._customColorVars()}">
        ${this._renderHeader(`
            ${headerTitle ? `<div class="title">${this._escapeHtml(headerTitle)}</div>` : ""}
            ${this._config?.show_header !== false ? `<div class="subtitle device-link" data-action="open-device" role="link" tabindex="0">${this._escapeHtml(this._subtitle())}</div>` : ""}`, `
            ${this._renderOutletCount(outlets)}
            ${ctx.reboot_entity ? `<button class="chip compact" data-action="reboot-device">↻ ${this._escapeHtml(this._t("reboot"))}</button>` : ""}`, "header-actions ups-header-actions")}
        ${summary ? `<div class="section ups-summary-section">${summary}</div>` : ""}
        <div class="power-outlet-panel${this._config?.show_back_panel === false ? " no-panel-bg" : ""}">
          <div class="panel-label">${this._escapeHtml(this._t("ups_outlets"))}</div>
          ${outlets.length ? `<div class="power-outlets">${outlets.map((outlet) => this._renderPowerOutlet(outlet, selectedOutlet ? `outlet:${selectedOutlet.index}` : null)).join("")}</div>` : `<div class="muted">${this._escapeHtml(this._t("no_ports"))}</div>`}
          ${ctx.fake_device ? `<div class="muted">${this._escapeHtml(this._t("power_preview"))}</div>` : ""}
        </div>
        ${selectedOutlet ? `<div class="section">${this._renderUpsOutletDetail(selectedOutlet)}</div>` : ""}
        ${metrics.length ? `<div class="section">
          <div class="detail-title">${this._escapeHtml(this._t("power_telemetry"))}</div>
          <div class="detail-grid">${metrics.map((item) => `<div class="detail-item"><div class="detail-label">${this._escapeHtml(item.label)}</div><div class="detail-value">${this._escapeHtml(item.value)}</div></div>`).join("")}</div>
        </div>` : ""}
      </ha-card>`)) return;
    this._attachDeviceLinkHandler();
    this._attachPortActionHandlers();
    this._attachOutletHandlers();
  }

  _renderUpsCard(ctx) {
    const metrics = this._upsMetrics().filter((item) => !["ups_battery_level", "ups_battery_runtime"].includes(item.key));
    const telemetryEnabled = this._telemetryEnabled();
    const battery = telemetryEnabled ? getUpsBatteryLevel(this._hass, ctx) : null;
    const runtime = telemetryEnabled ? formatUpsRuntime(this._hass, getUpsRuntimeSeconds(this._hass, ctx)) : "—";
    const load = telemetryEnabled ? this._upsLoad() : null;
    const summary = this._renderUpsSummary(battery, runtime, load);
    const batteryText = battery == null ? "—" : formatUpsNumber(this._hass, battery / 100, { style: "percent", maximumFractionDigits: 0 });
    const headerTitle = this._title();
    const hasDisplay = hasUpsFrontDisplay(ctx?.device || ctx?.identity);
    const tower = isUpsTower(ctx?.device || ctx?.identity);
    const upsLayout = normalizeUpsLayout(this._config?.ups_layout);
    const showFront = upsLayout !== "back";
    const showBack = upsLayout !== "front";
    const showBackPanel = this._config?.show_back_panel !== false;
    const outlets = ctx?.outlet_entities || [];
    const { specials, numbered } = this._buildSlotData(ctx);
    const networkPorts = [...specials, ...numbered];
    const selectedOutlet = outlets.find((outlet) => `outlet:${outlet.index}` === this._selectedKey)
      || (isDynamicOutletDetailsEnabled(this._config) || this._selectedKey ? null : getDefaultUpsOutlet(outlets, this._config?.default_outlet))
      || null;
    const selectedPort = networkPorts.find((port) => port.key === this._selectedKey)
      || (this._config?.dynamic_port_details === true || selectedOutlet || this._selectedKey ? null : networkPorts[0])
      || null;
    const portClientIndex = showBack && networkPorts.length ? this._buildPortClientIndex() : null;
    const ventSlots = "<span></span>".repeat(5);
    if (!this._setCardContent(`${cardStyles(this._config)}
      <ha-card style="${this._cardBackgroundVars()}${this._customColorVars()}">
        ${this._renderHeader(`
            ${headerTitle ? `<div class="title">${this._escapeHtml(headerTitle)}</div>` : ""}
            ${this._config?.show_header !== false ? `<div class="subtitle device-link" data-action="open-device" role="link" tabindex="0">${this._escapeHtml(this._subtitle())}</div>` : ""}`, `
            ${this._renderOutletCount(outlets)}
            ${ctx?.reboot_entity ? `<button class="chip compact" data-action="reboot-device">↻ ${this._escapeHtml(this._t("reboot"))}</button>` : ""}`, "header-actions ups-header-actions")}
        ${summary ? `<div class="section ups-summary-section">${summary}${ctx?.fake_device ? `<div class="muted">${this._escapeHtml(this._t("ups_preview"))}</div>` : ""}</div>` : ""}
        ${showFront ? `<div class="ups-visual${tower ? " tower" : ""}" role="img" aria-label="${this._escapeAttr([ctx?.model || "UniFi UPS", ...(battery != null ? [`${this._t("ups_battery_level")}: ${batteryText}`] : []), ...(runtime !== "—" ? [runtime] : [])].join(" · "))}">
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
              <div class="ups-display-reading"><strong>${this._escapeHtml(batteryText)}</strong><small>${this._escapeHtml(runtime)}</small></div>
            </div>` : `<div class="ups-logo">U</div>`}
            <div class="ups-vents bottom">${ventSlots}</div>
          </div>
          `}
        </div>` : ""}
        ${showBack && (outlets.length || networkPorts.length) ? `<div class="ups-connection-panel${tower ? " tower" : " rack"}${showBackPanel ? "" : " no-panel-bg"}">
          <div class="panel-label">${this._escapeHtml(this._t("back_panel"))}</div>
          ${outlets.length ? `<div class="ups-physical-outlets">${outlets.map((outlet) => this._renderUpsOutletPort(outlet, tower, selectedOutlet ? `outlet:${selectedOutlet.index}` : null)).join("")}</div>` : ""}
          ${networkPorts.length ? `<div class="ups-network-ports">${networkPorts.map((port) => this._renderPortButton(port, selectedPort?.key, portClientIndex)).join("")}</div>` : ""}
        </div>` : ""}
        ${showBack && selectedOutlet ? `<div class="section">${this._renderUpsOutletDetail(selectedOutlet)}</div>` : ""}
        ${showBack && selectedPort ? `<div class="section">${this._renderPortDetail(selectedPort)}</div>` : ""}
        ${telemetryEnabled && (metrics.length || !summary) ? `<div class="section">
          <div class="detail-title">${this._escapeHtml(this._t("ups_telemetry"))}</div>
          ${metrics.length ? `<div class="detail-grid">${metrics.map((item) => `
            <div class="detail-item">
              <div class="detail-label">${this._escapeHtml(item.label)}</div>
              <div class="detail-value">${this._escapeHtml(item.value)}</div>
            </div>`).join("")}</div>` : battery == null && runtime === "—" && !load ? `<div class="muted">${this._escapeHtml(this._t("telemetry_unavailable_title"))}</div>` : ""}
          ${ctx?.fake_device ? `<div class="muted">${this._escapeHtml(this._t("ups_preview"))}</div>` : ""}
        </div>` : ""}
      </ha-card>`)) return;
    this._attachDeviceLinkHandler();
    this._attachPortActionHandlers();
    this._attachOutletHandlers();
  }

  _attachOutletHandlers() {
    this.shadowRoot.querySelectorAll("[data-outlet-key]")
      .forEach((button) => button.addEventListener("click", () => this._selectKey(button.dataset.outletKey)));
    this.shadowRoot.querySelectorAll("[data-action='toggle-outlet'][data-outlet-index]")
      .forEach((button) => button.addEventListener("click", () => this._toggleUpsOutlet(Number(button.dataset.outletIndex))));
  }

  /**
   * Wrapper around the module-level isPortConnected() that adds sticky-state
   * tracking for SFP-like ports.  When a port has been observed with live
   * traffic, short polling-interval gaps where rx/tx momentarily reads 0 will
   * no longer flip the LED off.  The sticky state is cleared only when the
   * link speed itself drops to 0 (cable genuinely removed).
   */
  _isPortConnected(port) {
    const trustLowSpeedLink = this._config?.trust_link_speed_ports?.includes(port?.port) === true;
    if (isSfpLikePort(port)) {
      const key = port?.key || port?.physical_key;
      if (key) {
        if (hasTraffic(this._hass, port)) this._sfpConnectedSeen.add(key);
        const result = isPortConnected(this._hass, port, { trustLowSpeedLink });
        if (!result && this._sfpConnectedSeen.has(key)) {
          // Port was live before — only keep sticky when speed entity confirms
          // the link is still up (> 0). A null means no speed entity exists so
          // we cannot distinguish a poll-dip from a real disconnect; let it fall
          // through. A value of 0 means the cable was removed.
          const speedMbit = parseLinkSpeedMbit(this._hass, port?.speed_entity);
          if (speedMbit != null && speedMbit > 0) return true;
          // Speed is 0 or unavailable: clear sticky state.
          this._sfpConnectedSeen.delete(key);
        }
        return result;
      }
    }
    return isPortConnected(this._hass, port, { trustLowSpeedLink });
  }

  _connectedCount(allSlots) {
    return allSlots.filter((s) => this._isPortConnected(s)).length;
  }

  _isDeviceOnline() {
    const onlineEntity = this._ctx?.online_entity;
    if (!onlineEntity) return false;
    const raw = String(formatState(this._hass, onlineEntity) || "").toLowerCase().trim();
    if (!raw || raw === "—") return false;

    const onlineTokens = ["online", "connected", "verbunden", "available", "bereit", "up", "on", "true", "1"];
    const offlineTokens = ["offline", "disconnected", "getrennt", "not connected", "unavailable", "down", "off", "false", "0"];

    if (offlineTokens.some((token) => raw === token || raw.includes(token))) return false;
    return onlineTokens.some((token) => raw === token || raw.includes(token));
  }

  _portLedBlinkEnabled(mediaType) {
    if (this._config?.port_led_blink !== true) return false;
    return mediaType === "sfp"
      ? this._config?.port_led_blink_sfp !== false
      : this._config?.port_led_blink_rj45 !== false;
  }

  _portMediaType(slot) {
    const explicitMedia = getExplicitPortMedia(slot);
    if (explicitMedia) return explicitMedia;

    const label = String(slot?.label || "").toLowerCase();
    const key = String(slot?.key || "").toLowerCase();
    const physicalKey = String(slot?.physical_key || "").toLowerCase();
    const rawEntities = Array.isArray(slot?.raw_entities)
      ? slot.raw_entities.map((entityId) => String(entityId || "").toLowerCase())
      : [];
    const layoutSlot = Number.isInteger(slot?.port)
      ? (this._ctx?.layout?.specialSlots || []).find((s) => s.port === slot.port)
      : null;
    const layoutMedia = getExplicitPortMedia(layoutSlot);
    if (layoutMedia) return layoutMedia;

    const layoutKey = String(layoutSlot?.key || "").toLowerCase();
    const layoutLabel = String(layoutSlot?.label || "").toLowerCase();
    const allHints = [label, key, physicalKey, layoutKey, layoutLabel, ...rawEntities].join(" ");

    if (allHints.includes("qsfp")) return "qsfp28";
    if (allHints.includes("sfp28") || allHints.includes("25g")) return "sfp28";
    if (
      allHints.includes("sfp+") ||
      allHints.includes("sfpplus") ||
      allHints.includes("sfp_plus")
    ) {
      return "sfp_plus";
    }
    if (allHints.includes("sfp")) return "sfp";
    return "rj45";
  }

  _isSfpLike(slot) {
    return this._portMediaType(slot) !== "rj45";
  }

  _isWanLike(slot) {
    const key = String(slot?.key || "").toLowerCase();
    return key === "wan" || key === "wan2" || key === "wan3";
  }

  _renderContacts() {
    return `
      <div class="rj45-contacts">
        <span></span><span></span><span></span><span></span>
        <span></span><span></span><span></span><span></span>
      </div>
    `;
  }

  _renderPortButton(slot, selectedKey, portClientIndex = null, oddEvenTopRow = false) {
    const isSpecial = slot.kind === "special";
    const mediaType = this._portMediaType(slot);
    const isSfp = mediaType !== "rj45";
    const isWan = this._isWanLike(slot);
    const linkUp = this._isPortConnected(slot);
    const poeStatus = getPoeStatus(this._hass, slot);
    const poeOn = poeStatus.active;

    const clientInfo = this._getPortClientInfo(slot);
    const indexedPortInfo = Number.isInteger(slot?.port) ? portClientIndex?.get(slot.port) : null;
    const indexedNames = indexedPortInfo?.names ? Array.from(indexedPortInfo.names) : [];
    const indexedCount = indexedPortInfo?.count || indexedNames.length;
    const mergedNames = Array.from(new Set([...(clientInfo?.names || []), ...indexedNames])).slice(0, 8);
    const mergedCount = Math.max(clientInfo?.count || 0, indexedCount);
    const tooltip = [
      slot.port_label || (isSpecial ? slot.label : `${this._t("port_label")} ${slot.label}`),
      slot.lag_group ? `LAG: ${slot.lag_group.name}` : null,
      this._t(linkUp ? "connected" : "no_link"),
      linkUp ? getPortSpeedText(this._hass, slot) : null,
      poeOn ? (poeStatus.power ? `${this._t("poe")} ${poeStatus.power}` : this._t("poe_on")) : null,
      mergedCount > 0 ? `${this._t("clients")}: ${mergedCount}` : null,
      mergedNames.length ? mergedNames.join(", ") : null,
    ].filter((v) => v && v !== "—").join(" · ");

    const classes = [
      "port",
      isSpecial ? "special" : "",
      isSfp ? "is-sfp" : "is-rj45",
      `media-${this._safeClassToken(mediaType, "rj45")}`,
      this._rotate180Enabled(this._ctx) ? "rotated180" : "",
      isWan ? "is-wan" : "",
      oddEvenTopRow && !isSpecial && !isSfp ? "odd-even-top" : "",
      linkUp ? "up" : "down",
      selectedKey === slot.key ? "selected" : "",
      this._portLedBlinkEnabled(isSfp ? "sfp" : "rj45") ? "blink-link-led" : "",
    ].filter(Boolean).join(" ");

    const poeLed = poeOn ? "orange" : "off";
    const linkLed = getLinkLedClass(parseLinkSpeedMbit(this._hass, slot.speed_entity), linkUp);

    const housing = isSfp
      ? `
        <div class="port-sfp-wrap">
          <div class="sfp-top-led ${linkLed}"></div>
          <div class="port-sfp">
            <div class="sfp-frame"></div>
            <div class="sfp-rail top"></div>
            <div class="sfp-rail bottom"></div>
            <div class="sfp-slot"></div>
            <div class="sfp-inner"></div>
            <div class="sfp-latch"></div>
          </div>
        </div>
      `
      : `
        <div class="port-rj45">
          <div class="rj45-shell-top"></div>
          ${this._renderContacts()}
          <div class="rj45-cavity"></div>
          <div class="rj45-led left ${poeLed}"></div>
          <div class="rj45-led right ${linkLed}"></div>
          <div class="rj45-notch"></div>
          <div class="rj45-floor"></div>
        </div>
      `;

    return `<button class="${this._escapeAttr(classes)}" data-key="${this._escapeAttr(slot.key)}" title="${this._escapeAttr(tooltip)}">
      <div class="port-housing">
        ${housing}
        ${slot.lag_group ? `<span class="lag-badge" aria-label="${this._escapeAttr(`LAG: ${slot.lag_group.name}`)}">LAG${slot.lag_group.index}</span>` : ""}
      </div>
      <div class="port-num">${this._escapeHtml(slot.label)}</div>
    </button>`;
  }

  _integratedPortsEnabled(ctx) {
    return isApPortPanelAvailable(ctx?.layout, ctx?.numberedPorts)
      && this._deviceLayoutMode(ctx) === "combined";
  }

  _deviceLayoutMode(ctx = this._ctx) {
    const supportsLayouts = supportsDeviceLayoutModes(ctx?.layout, ctx?.numberedPorts);
    if (!supportsLayouts) return ctx?.type === "access_point" ? "ap" : "network";

    const configured = String(this._config?.device_layout || "").toLowerCase();
    if (["combined", "network", "ap"].includes(configured)) return configured;
    if (this._config?.integrated_ports === false) return "ap";
    return "combined";
  }

  _renderPortDetail(selected) {
    if (!selected) return `<div class="muted">${this._escapeHtml(this._t("no_ports"))}</div>`;

    const linkUp = this._isPortConnected(selected);
    const speedText = getPortSpeedText(this._hass, selected);
    const poeStatus = getPoeStatus(this._hass, selected);
    const hasPoe = !!(selected.poe_switch_entity || selected.poe_power_entity || selected.power_cycle_entity);
    const poeOn = poeStatus.active;
    const poePower = selected.poe_power_entity ? formatState(this._hass, selected.poe_power_entity) : "—";
    const rxVal = selected.rx_entity ? formatState(this._hass, selected.rx_entity) : null;
    const txVal = selected.tx_entity ? formatState(this._hass, selected.tx_entity) : null;

    const portTitle = selected.port_label
      || (selected.kind === "special" ? selected.label : `${this._t("port_label")} ${selected.label}`);

    return `
      <div class="detail-title">${this._escapeHtml(portTitle)}${selected.lag_group ? ` <span class="detail-lag-badge">LAG · ${this._escapeHtml(selected.lag_group.name)}</span>` : ""}</div>
      <div class="detail-grid">
        <div class="detail-item">
          <div class="detail-label">${this._escapeHtml(this._t("link_status"))}</div>
          <div class="detail-value ${linkUp ? "online" : "offline"}">
            ${this._escapeHtml(this._t(linkUp ? "connected" : "no_link"))}
          </div>
        </div>
        <div class="detail-item">
          <div class="detail-label">${this._escapeHtml(this._t("speed"))}</div>
          <div class="detail-value">${this._escapeHtml(speedText || "—")}</div>
        </div>
        ${hasPoe ? `
        <div class="detail-item">
          <div class="detail-label">${this._escapeHtml(this._t("poe"))}</div>
          <div class="detail-value ${poeOn ? "online" : "offline"}">
            ${this._escapeHtml(poeOn ? this._t("state_on") : this._t("state_off"))}
          </div>
        </div>
        <div class="detail-item">
          <div class="detail-label">${this._escapeHtml(this._t("poe_power"))}</div>
          <div class="detail-value">${this._escapeHtml(poePower || "—")}</div>
        </div>` : ""}
        ${rxVal != null ? `
        <div class="detail-item">
          <div class="detail-label">RX</div>
          <div class="detail-value">${this._escapeHtml(rxVal)}</div>
        </div>` : ""}
        ${txVal != null ? `
        <div class="detail-item">
          <div class="detail-label">TX</div>
          <div class="detail-value">${this._escapeHtml(txVal)}</div>
        </div>` : ""}
      </div>
      <div class="actions">
        ${selected.port_switch_entity ? (() => {
          const enabled = isOn(this._hass, selected.port_switch_entity);
          const confirmDisableAttr = enabled ? ` data-confirm-disable="true" data-port-name="${this._escapeAttr(portTitle)}"` : "";
          return `<button class="action-btn secondary" data-action="toggle-port" data-entity="${this._escapeAttr(selected.port_switch_entity)}"${confirmDisableAttr}>
            ${this._escapeHtml(enabled ? this._t("port_disable") : this._t("port_enable"))}
          </button>`;
        })() : ""}
        ${selected.poe_switch_entity ? `<button class="action-btn primary${poeOn ? "" : " dimmed"}" data-action="toggle-poe" data-entity="${this._escapeAttr(selected.poe_switch_entity)}">
          ⚡ ${this._escapeHtml(this._t("poe"))}
        </button>` : ""}
        ${selected.power_cycle_entity ? `<button class="action-btn secondary" data-action="power-cycle" data-entity="${this._escapeAttr(selected.power_cycle_entity)}">
          ↺ ${this._escapeHtml(this._t("power_cycle"))}
        </button>` : ""}
      </div>`;
  }

  _renderPortRows(rows, numbered, selectedKey, portClientIndex, { oddEvenRows, sideSpecials } = {}) {
    const byPort = new Map(numbered.map((slot) => [slot.port, slot]));
    return rows.map((ports, index) => {
      const topRow = oddEvenRows && index % 2 === 0;
      const render = (slot) => this._renderPortButton(slot, selectedKey, portClientIndex, topRow);
      const items = ports.map((port) => byPort.get(port)).filter(Boolean).map(render).join("");
      const sideItems = (sideSpecials?.get(index) || []).map(render).join("");
      if (!items && !sideItems) return "";
      const side = sideItems ? `<div class="port-row-side">${sideItems}</div>` : "";
      return `<div class="port-row" style="--udc-cols: ${Math.max(1, ports.length)};">${items}${side}</div>`;
    }).join("");
  }

  _renderIntegratedPortSection(ctx) {
    if (!this._integratedPortsEnabled(ctx) || !ctx?.numberedPorts?.length) return "";

    const { specials, numbered } = this._buildSlotData(ctx);
    const specialPortNumbers = new Set(
      specials.map((slot) => slot?.port).filter((port) => Number.isInteger(port))
    );
    const visibleNumbered = numbered.filter((slot) => !specialPortNumbers.has(slot.port));
    const allSlots = [...specials, ...visibleNumbered];
    if (!allSlots.length) return "";

    const selected = allSlots.find((p) => p.key === this._selectedKey)
      || (this._config?.dynamic_port_details === true ? null : allSlots[0])
      || null;
    const portClientIndex = this._buildPortClientIndex();
    const specialRow = specials.length
      ? `<div class="special-row">${specials.map((slot) => this._renderPortButton(slot, selected?.key, portClientIndex)).join("")}</div>`
      : "";
    const rows = this._buildEffectiveRows(ctx, visibleNumbered);
    const layoutRows = this._renderPortRows(rows, visibleNumbered, selected?.key, portClientIndex);

    return `
      <div class="integrated-port-section">
        <div class="frontpanel integrated-ports theme-${this._safeClassToken(ctx?.layout?.theme || "white", "white")}">
          ${this._config?.show_panel_label !== false ? `<div class="panel-label">${this._escapeHtml(this._t("front_panel"))}</div>` : ""}
          ${specialRow}${layoutRows || (!specialRow ? `<div class="muted" style="padding:8px 0">${this._escapeHtml(this._t("no_ports"))}</div>` : "")}
        </div>
        ${selected ? `<div class="section integrated-port-detail">${this._renderPortDetail(selected)}</div>` : ""}
      </div>`;
  }

  _attachPortActionHandlers() {
    this.shadowRoot.querySelectorAll(".port")
      .forEach((btn) => btn.addEventListener("click", () => this._selectKey(btn.dataset.key)));
    this.shadowRoot.querySelector("[data-action='toggle-port']")
      ?.addEventListener("click", (e) => {
        const target = e.currentTarget;
        if (target.dataset.confirmDisable === "true") {
          const portName = target.dataset.portName || this._t("port_label");
          const message = `${this._t("confirm_disable_port_title")}\n\n${this._t("confirm_disable_port_message").replace("{port}", () => portName)}`;
          if (!window.confirm(message)) return;
        }
        this._toggleEntity(target.dataset.entity);
      });
    this.shadowRoot.querySelector("[data-action='toggle-poe']")
      ?.addEventListener("click", (e) => this._toggleEntity(e.currentTarget.dataset.entity));
    this.shadowRoot.querySelector("[data-action='power-cycle']")
      ?.addEventListener("click", (e) => this._pressButton(e.currentTarget.dataset.entity, "power_cycle"));
    this.shadowRoot.querySelector("[data-action='reboot-device']")
      ?.addEventListener("click", () => this._pressButton(this._ctx?.reboot_entity, "reboot"));
  }

  _renderPanelAndDetail() {
    if (this._ctx?.type === "power_distribution") {
      this._renderPowerCard(this._ctx);
      return;
    }
    if (this._ctx?.type === "ups") {
      this._renderUpsCard(this._ctx);
      return;
    }
    const layoutMode = this._deviceLayoutMode(this._ctx);
    const renderApLayout = layoutMode !== "network" && (
      this._ctx?.type === "access_point" || this._ctx?.layout?.supportsHybridLayouts
    );
    if (renderApLayout) {
      // The AP disc renders a .frontpanel too, so _finalizeRender measures it
      // and compares _maxFittableColumns() against _renderedFittableColumns.
      // Record the value here as well, or an AP card re-renders every frame.
      // In-Wall APs with an integrated port grid overwrite it in
      // _buildEffectiveRows.
      this._renderedFittableColumns = this._maxFittableColumns();
      this._syncUptimeRefreshTimer();
      const online = this._isDeviceOnline();
      const compactApView = this._apCompactViewEnabled();
      const showVisualPanel = shouldShowHybridVisualPanel(this._ctx?.layout, this._config);
      const apStatusRaw = this._apStatusRaw(this._ctx?.ap_status_entity);
      const apStatus = this._apStatusState(this._ctx?.ap_status_entity);
      const apStatusClass = apStatusRaw === "connected" ? "online" : (apStatusRaw === "disconnected" ? "offline" : "pending");
      const uptime = this._apUptimeState(this._ctx?.uptime_entity);
      const clients = this._wholeNumberState(this._ctx?.clients_entity);
      const apUplink = this._apUplinkText(this._ctx?.ap_uplink);
      const apUplinkTooltip = this._apUplinkTooltip(this._ctx?.ap_uplink);
      const { ledEntity, ledEnabled, ringColor } = this._apLedState();
      const isFiveGBackup = this._ctx?.layout?.frontStyle === "ap-5g-backup";
      const apFrontStyle = this._ctx?.layout?.apFrontStyle || this._ctx?.layout?.frontStyle;
      const isInWallAp = apFrontStyle === "ap-in-wall";
      const isU7Outdoor = apFrontStyle === "ap-u7-outdoor";
      const isDreamMachine = apFrontStyle === "ap-dream-machine";
      const isDreamRouter = apFrontStyle === "ap-dream-router";
      const shapedApStyles = new Set([
        "ap-mesh-column", "ap-mesh-antenna", "ap-ac-mesh", "ap-mesh-pro", "ap-outdoor-panel",
        "ap-extender", "ap-u7-mesh-wall", "ap-sector", "ap-bridge", "ap-device-bridge", "ap-device-bridge-iot", "ap-device-bridge-pro", "ap-device-bridge-sector", "ap-building-bridge", "ap-e7", "ap-e7-audience", "ap-basestation",
        "ap-dream-machine", "ap-dream-router",
      ]);
      const renderedApStyle = isFiveGBackup || isInWallAp || isU7Outdoor || shapedApStyles.has(apFrontStyle)
        ? apFrontStyle
        : "ap-disc";
      const usesApEdgeGlow = !!this._ctx?.layout?.apEdgeGlow;
      const fiveGDisplay = isFiveGBackup ? this._fiveGBackupDisplayData(uptime) : null;

      const headerTitle = this._title();
      const headerMetrics = compactApView && !this._apCompactHeaderTelemetryEnabled()
        ? []
        : this._headerMetrics();

      const escapedHeaderTitle = this._escapeHtml(headerTitle);
      const escapedSubtitle = this._escapeHtml(this._subtitle());
      if (!this._setCardContent(`${cardStyles(this._config)}
        <ha-card class="ap-card ${compactApView ? "compact" : ""}" style="${this._cardBackgroundVars()}; --ap-ring-color: ${ringColor}; --udc-port-size: ${this._effectivePortSize()}px; --udc-ap-scale: ${this._apScale() / 100}${this._customColorVars()}">
          ${this._renderHeader(`
              ${headerTitle ? `<div class="title">${escapedHeaderTitle}</div>` : ""}
              ${this._config?.show_header !== false ? `<div class="subtitle device-link" data-action="open-device" role="link" tabindex="0">${escapedSubtitle}</div>` : ""}
              ${this._headerMetricsHTML(headerMetrics)}`, `
              ${this._ctx?.reboot_entity ? `<button class="chip compact" data-action="reboot-device">↻ ${this._escapeHtml(this._t("reboot"))}</button>` : ""}
              ${ledEntity ? `<button class="chip compact" data-action="toggle-led" style="--led-indicator: ${ledEnabled ? ringColor : "#868b93"}"><span class="led-indicator"></span>LED</button>` : ""}`, "header-actions")}

          <div class="ap-layout ${compactApView ? "compact" : ""}${showVisualPanel ? "" : " panel-hidden"}${showVisualPanel && this._integratedPortsEnabled(this._ctx) && this._ctx?.numberedPorts?.length ? " has-integrated-ports" : ""}">
            ${showVisualPanel ? `
            <div class="frontpanel ${renderedApStyle}">
              ${isFiveGBackup ? `
              <div class="ap-device ap-5g-device">
                <div class="ap-5g-face"></div>
                <div class="ap-5g-display">
                  <div class="ap-5g-display-top">5G</div>
                  <div class="ap-5g-bars">${[1, 2, 3, 4, 5].map((bar) => `<span class="${bar <= 4 ? "" : "inactive"}"></span>`).join("")}</div>
                  <div class="ap-5g-uptime">
                    <span>${this._escapeHtml(`${this._t("uptime")}:`)}</span>
                    <span class="ap-5g-uptime-value">${this._escapeHtml(fiveGDisplay.uptime)}</span>
                  </div>
                  <div class="ap-5g-metrics">
                    <div class="ap-5g-metric"><span>CPU</span><div class="ap-5g-meter"><span style="--ap-5g-meter-value: ${this._escapeAttr(`${fiveGDisplay.cpuBar}%`)}"></span></div></div>
                    <div class="ap-5g-metric"><span>RAM</span><div class="ap-5g-meter memory"><span style="--ap-5g-meter-value: ${this._escapeAttr(`${fiveGDisplay.memoryBar}%`)}"></span></div></div>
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
              </div>` : shapedApStyles.has(apFrontStyle) ? `
              <div class="ap-device ap-shaped-device ${apFrontStyle}-device${usesApEdgeGlow ? " edge-glow" : ""}${ledEnabled ? "" : " off"}">
                <div class="ap-shaped-logo">U</div>
                <div class="ap-shaped-led ${ledEnabled ? "" : "off"}"></div>
              </div>` : `
              <div class="ap-device">
                <div class="ap-ring ${ledEnabled ? "online" : "off"}">
                  <div class="ap-logo">u</div>
                </div>
              </div>`}
            </div>` : ""}

            <div class="section">
              <div class="detail-grid">
                <div class="detail-item">
                  <div class="detail-label">${this._escapeHtml(this._t("ap_status"))}</div>
                  <div class="detail-value ${apStatusClass}">${this._escapeHtml(apStatus || (online ? this._t("state_connected") : this._t("state_disconnected")))}</div>
                </div>
                ${compactApView ? `
                <div class="detail-item">
                  <div class="detail-label">${this._escapeHtml(this._t("clients"))}</div>
                  <div class="detail-value">${this._escapeHtml(clients)}</div>
                </div>
                <div class="detail-item">
                  <div class="detail-label">${this._escapeHtml(this._t("uptime"))}</div>
                  <div class="detail-value">${this._escapeHtml(uptime)}</div>
                </div>` : `
                <div class="detail-item">
                  <div class="detail-label">${this._escapeHtml(this._t("uptime"))}</div>
                  <div class="detail-value">${this._escapeHtml(uptime)}</div>
                </div>
                <div class="detail-item">
                  <div class="detail-label">${this._escapeHtml(this._t("clients"))}</div>
                  <div class="detail-value">${this._escapeHtml(clients)}</div>
                </div>`}
                ${apUplink ? `
                <div class="detail-item">
                  <div class="detail-label">${this._escapeHtml(this._t("uplink"))}</div>
                  <div class="detail-value" title="${this._escapeAttr(apUplinkTooltip)}">${this._escapeHtml(apUplink)}</div>
                </div>` : ""}
              </div>
            </div>
          </div>

          ${this._renderNetworkMetrics()}
          ${showVisualPanel ? this._renderIntegratedPortSection(this._ctx) : ""}
        </ha-card>`, headerMetrics)) return;

      this._attachPortActionHandlers();
      this._attachDeviceLinkHandler();
      this.shadowRoot.querySelector("[data-action='toggle-led']")
        ?.addEventListener("click", () => this._toggleEntity(this._ctx?.led_switch_entity));

      return;
    }

    this._renderNetworkCard(this._ctx);
  }

  _renderNetworkCard(ctx) {
    const slotData = this._buildSlotData(ctx);
    const { specials: allSpecials, numbered: normalizedNumbered } = this._applySpecialPortSelection(
      slotData.specials,
      slotData.numbered
    );

    const allSlots = [...allSpecials, ...normalizedNumbered];
    const selected = allSlots.find((p) => p.key === this._selectedKey)
      || (this._config?.dynamic_port_details === true ? null : allSlots[0])
      || null;
    const connected = this._connectedCount(allSlots);
    const layoutTheme = ctx?.layout?.theme;
    const theme = this._safeClassToken(layoutTheme || "dark", "dark");
    const frontStyle = this._safeClassToken(ctx?.layout?.frontStyle || "single-row", "single-row");
    const showPanel = this._config?.show_panel !== false && !!layoutTheme;

    const specialPortsInUse = new Set(
      allSpecials
        .map((slot) => slot?.port)
        .filter((port) => Number.isInteger(port))
    );

    const visibleNumbered = normalizedNumbered.filter((slot) => !specialPortsInUse.has(slot.port));
    const reverseFrontpanel = this._rotate180Enabled(ctx);
    const portClientIndex = allSlots.length ? this._buildPortClientIndex() : null;
    const oddEvenRows = this._shouldUseOddEvenRows(ctx, visibleNumbered);
    const baseRowsRaw = this._buildEffectiveRows(ctx, visibleNumbered);
    const baseRows = oddEvenRows ? this._applyOddEvenRows(baseRowsRaw) : baseRowsRaw;
    const effectiveRows = reverseFrontpanel
      ? baseRows.map((row) => [...row].reverse()).reverse()
      : baseRows;
    const renderedSpecials = reverseFrontpanel ? [...allSpecials].reverse() : allSpecials;

    // A slot may name the port row it belongs beside, which is how the real
    // front panels put their SFP cages and WAN port next to the RJ45 block
    // instead of above it. Slots without a row keep the leading row.
    const sideSpecials = new Map();
    const topSpecials = [];
    for (const slot of renderedSpecials) {
      const row = slot?.row;
      if (!Number.isInteger(row)) {
        topSpecials.push(slot);
        continue;
      }
      const index = reverseFrontpanel ? effectiveRows.length - 1 - row : row;
      // Repacking (force_sequential_ports, narrow cards) can leave fewer rows
      // than the model declares. A slot that names a missing row joins the
      // leading row instead of disappearing with it.
      if (index < 0 || index >= effectiveRows.length) {
        topSpecials.push(slot);
        continue;
      }
      if (!sideSpecials.has(index)) sideSpecials.set(index, []);
      sideSpecials.get(index).push(slot);
    }

    const specialRow = topSpecials.length
      ? `<div class="special-row">${topSpecials.map((s) => this._renderPortButton(s, selected?.key, portClientIndex)).join("")}</div>`
      : "";

    const panelRowsHtml = this._renderPortRows(effectiveRows, visibleNumbered, selected?.key, portClientIndex, {
      oddEvenRows, sideSpecials,
    });
    const panelPortsHtml = reverseFrontpanel
      ? `${panelRowsHtml}${specialRow}`
      : `${specialRow}${panelRowsHtml}`;
    const panelContentHtml = panelPortsHtml || `<div class="muted" style="padding:8px 0">${this._escapeHtml(this._t("no_ports"))}</div>`;

    const headerTitle = this._title();
    const headerMetrics = this._headerMetrics();

    const escapedHeaderTitle = this._escapeHtml(headerTitle);
    const escapedSubtitle = this._escapeHtml(this._subtitle());
    if (!this._setCardContent(`${cardStyles(this._config)}
      <ha-card style="${this._cardBackgroundVars()}; --udc-port-size: ${this._effectivePortSize()}px; --udc-ap-scale: ${this._apScale() / 100}${this._customColorVars()}">
        ${this._renderHeader(`
            ${headerTitle ? `<div class="title">${escapedHeaderTitle}</div>` : ""}
            ${this._config?.show_header !== false ? `<div class="subtitle device-link" data-action="open-device" role="link" tabindex="0">${escapedSubtitle}</div>` : ""}
            ${this._headerMetricsHTML(headerMetrics)}`, `
            ${ctx?.reboot_entity ? `<button class="chip compact" data-action="reboot-device">↻ ${this._escapeHtml(this._t("reboot"))}</button>` : ""}
            <div class="chip"><div class="dot"></div>${this._escapeHtml(`${connected}/${allSlots.length}`)}</div>`, "header-actions")}

        <div class="frontpanel ${frontStyle} theme-${theme}${showPanel ? "" : " no-panel-bg"}${reverseFrontpanel ? " rotate180-enabled" : ""}">
          ${this._config?.show_panel_label !== false ? `<div class="panel-label">${this._escapeHtml(this._t("front_panel"))}</div>` : ""}
          ${panelContentHtml}
        </div>

        ${this._renderNetworkMetrics()}
        ${selected || this._config?.dynamic_port_details !== true ? `<div class="section">${this._renderPortDetail(selected)}</div>` : ""}
      </ha-card>`, headerMetrics)) return;

    this._attachPortActionHandlers();
    this._attachDeviceLinkHandler();
  }

  _renderHeader(info, actions, actionsClass = "header-actions") {
    info = info.trim();
    actions = this._config?.show_header_button !== false ? actions.trim() : "";
    if (!info.replace('<div class="meta-list" hidden></div>', "").trim() && !actions) return "";
    return `<div class="header">${info ? `<div class="header-info">${info}</div>` : ""}${actions ? `<div class="${actionsClass}">${actions}</div>` : ""}</div>`;
  }

  _setCardContent(html, headerMetrics = null) {
    // Compare generated strings: reading innerHTML would serialize custom
    // elements and normalized attributes, which need not match our template.
    if (html === this._renderedHTML) return false;
    // Only patch telemetry when everything outside its header container is
    // identical. Port, layout and simultaneous content changes still render.
    const layoutHTML = headerMetrics === null
      ? null
      : html.replace(this._headerMetricsHTML(headerMetrics), "");
    if (layoutHTML !== null && layoutHTML === this._renderedLayoutHTML &&
        this._updateHeaderMetrics(headerMetrics)) {
      this._renderedHTML = html;
      return false; // Existing controls already have their event listeners.
    }
    this.shadowRoot.innerHTML = html;
    this._renderedLayoutHTML = layoutHTML;
    this._renderedHTML = html;
    return true;
  }

  _render() {
    this._portClientStates = null;
    if (this._config?.device_id && this._ctx) {
      this._renderPanelAndDetail();
    } else {
      const title = this._title();
      const loading = this._config?.device_id && this._loading;
      const message = this._config?.device_id ? "no_data" : "select_device";
      if (!this._setCardContent(`${cardStyles(this._config)}
        <ha-card style="--udc-card-bg: ${this._cardBgStyle()}; --udc-port-size: ${this._effectivePortSize()}px; --udc-ap-scale: ${this._apScale() / 100}${this._customColorVars()}">
          <div class="header">
            <div class="header-info">
              ${title ? `<div class="title">${this._escapeHtml(title)}</div>` : ""}
              <div class="subtitle">${this._escapeHtml(this._subtitle())}</div>
            </div>
          </div>
          ${loading
            ? `<div class="loading-state"><div class="spinner"></div>${this._escapeHtml(this._t("loading"))}</div>`
            : `<div class="empty-state">${this._escapeHtml(this._t(message))}</div>`}
        </ha-card>`)) return;
    }
    this._finalizeRender();
  }
}

if (!customElements.get("unifi-device-card")) {
  customElements.define("unifi-device-card", UnifiDeviceCard);
}

function getFrontendRegistryItem(collection, key) {
  if (!collection || !key) return null;
  if (typeof collection.get === "function") return collection.get(key) || null;
  if (Array.isArray(collection)) {
    return collection.find((item) => item?.entity_id === key || item?.id === key) || null;
  }
  return collection[key] || null;
}

function getEntitySuggestionDeviceId(hass, entityId) {
  const registryEntity =
    getFrontendRegistryItem(hass?.entities, entityId) ||
    getFrontendRegistryItem(hass?.entityRegistry, entityId) ||
    getFrontendRegistryItem(hass?.entity_registry, entityId);
  const deviceId = registryEntity?.device_id || null;
  if (!deviceId) return null;

  const devices = hass?.devices || hass?.deviceRegistry || hass?.device_registry;
  if (!devices) return deviceId;

  const registryDevice = getFrontendRegistryItem(devices, deviceId);
  if (isUnifiWlan(registryDevice)) return null;
  if (isUnifiPortOrOutletDevice(registryDevice)) return registryDevice.parent_device_id;
  return registryDevice ? deviceId : null;
}

function getUnifiDeviceCardEntitySuggestion(hass, entityId) {
  const id = String(entityId || "").trim().toLowerCase();
  if (!id || !id.includes(".")) return null;

  const obj = hass?.states?.[entityId];
  const attrs = obj?.attributes || {};
  const friendly = String(attrs.friendly_name || "").toLowerCase();
  const attribution = String(attrs.attribution || "").toLowerCase();
  const hasUnifiHint =
    id.includes("unifi") ||
    id.includes("ubiquiti") ||
    friendly.includes("unifi") ||
    friendly.includes("ubiquiti") ||
    attribution.includes("unifi") ||
    attribution.includes("ubiquiti");

  const hasUniFiPrefix = /^(sensor|switch|button|binary_sensor|number|select|update|device_tracker)\.unifi_/i.test(id);
  const hasUnifiPortPattern = /(?:^|[_-])(port(?:[_-]\d+)?|link[_-]speed|poe[_-]power|power[_-]cycle)(?:[_-]|$)/i.test(id);

  if (!hasUniFiPrefix && !(hasUnifiHint && hasUnifiPortPattern)) return null;

  const deviceId = getEntitySuggestionDeviceId(hass, entityId);
  if (!deviceId) return null;

  return {
    type: "custom:unifi-device-card",
    config: { type: "custom:unifi-device-card", device_id: deviceId },
  };
}

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card?.type === "unifi-device-card")) {
  window.customCards.push({
    type: "unifi-device-card",
    name: "UniFi Device Card",
    description: `Lovelace card for UniFi devices (v${VERSION}).`,
    preview: true,
    documentationURL: "https://github.com/bluenazgul/unifi-device-card",
    getEntitySuggestion: getUnifiDeviceCardEntitySuggestion,
  });
}

if (!window[DEV_LOG_FLAG]) {
  window[DEV_LOG_FLAG] = true;
  console.log(
    `%cUNIFI-DEVICE-CARD%c v${VERSION}`,
    LOG_STYLES.badge,
    LOG_STYLES.version
  );
}
