//unifi-device-card-editor.js
import {
  loadDeviceContext,
  getDefaultPortCandidates,
  getUnavailableHeaderTelemetryKeys,
  getRelevantEntityWarningsForDevice,
  isApPortPanelAvailable,
  isDynamicOutletDetailsEnabled,
  isOutletDeviceType,
  mergePortsWithLayout,
  loadUnifiDevices,
  normalizeFontScale,
  normalizeUpsLayout,
} from "./helpers.js";
import { t } from "./translations.js";
import { getUpsEntityDiagnostics, normalizeDefaultOutlet } from "./ups.js";

function slotPortType(slot) {
  const key = String(slot.key || "").toLowerCase();
  if (key === "wan" || key === "wan2") return "wan";
  if (key.includes("sfp_wan") || key.includes("wan_sfp")) return "sfp_wan";
  if (key.includes("sfp")) return "sfp";
  return "lan";
}

function slotDropdownLabel(slot, tFn) {
  const type = slotPortType(slot);
  const portNum = slot.port != null ? ` (${tFn("port_label")} ${slot.port})` : "";

  switch (type) {
    case "wan":
      return `${slot.label}${portNum}`;
    case "sfp_wan":
      return `${slot.label}${portNum} — ${tFn("editor_wan_port_sfpwan")}`;
    case "sfp":
      return `${slot.label}${portNum} — ${tFn("editor_wan_port_sfp")}`;
    default:
      return `${slot.label}${portNum} — ${tFn("editor_wan_port_lan")}`;
  }
}

function buildGatewayRoleOptions(layout, tFn, { includeNone = false } = {}) {
  const options = [{ value: "auto", label: tFn("editor_wan_port_auto") }];

  if (includeNone) {
    options.push({ value: "none", label: tFn("editor_wan2_port_none") });
  }

  if (!layout) return options;

  for (const slot of layout.specialSlots || []) {
    options.push({
      value: slot.key,
      label: slotDropdownLabel(slot, tFn),
      type: slotPortType(slot),
      port: slot.port ?? null,
    });
  }

  const allPortNums = (layout.rows || []).flat();
  for (const portNum of allPortNums) {
    options.push({
      value: `port_${portNum}`,
      label: `${tFn("port_label")} ${portNum} — ${tFn("editor_wan_port_lan")}`,
      type: "lan",
      port: portNum,
    });
  }

  const seen = new Set();
  return options.filter((option) => {
    const key = `${option.value}|${option.label}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function resolveSelectionForConflict(value, roleKey, layout) {
  const normalized = String(value || "auto");
  if (normalized === "none") return "none";
  const key = normalized === "auto" ? roleKey : normalized;
  const slot = layout?.specialSlots?.find((item) => item.key === key);
  if (slot?.port != null) return `port_${slot.port}`;
  if (!slot && normalized === "auto" && roleKey === "wan2") return "none";
  return key;
}

function roleSelectionsConflict(a, aRole, b, bRole, layout) {
  const resolvedA = resolveSelectionForConflict(a, aRole, layout);
  const resolvedB = resolveSelectionForConflict(b, bRole, layout);
  if (resolvedA === "none" || resolvedB === "none") return false;
  return resolvedA === resolvedB;
}

function clampOpacity(value) {
  const num = Number.parseInt(value, 10);
  if (!Number.isFinite(num)) return 100;
  return Math.min(100, Math.max(0, num));
}

function normalizePortsPerRow(value) {
  const num = Number.parseInt(value, 10);
  if (!Number.isFinite(num) || num < 1) return undefined;
  return Math.min(24, num);
}

function clampPortSize(value) {
  const num = Number.parseInt(value, 10);
  if (!Number.isFinite(num)) return 36;
  return Math.min(52, Math.max(24, num));
}

function clampApScale(value) {
  const num = Number.parseInt(value, 10);
  if (!Number.isFinite(num)) return 100;
  return Math.min(140, Math.max(25, num));
}

function normalizePortLedBlinkSpeed(value) {
  const speed = Number(value);
  if (!Number.isFinite(speed)) return 1;
  return Math.min(1, Math.max(0.1, speed));
}

function portLedBlinkRate(value) {
  return Math.min(10, Math.max(1, Math.round(1 / normalizePortLedBlinkSpeed(value))));
}

function portLedBlinkSpeedFromRate(value) {
  const rate = Math.min(10, Math.max(1, Number.parseInt(value, 10) || 1));
  return Number((1 / rate).toFixed(3));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttr(value) {
  return escapeHtml(value)
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const COLOR_SLOTS = [
  { key: "background_color", token: "background", cssVar: "--udc-card-bg", fallback: "var(--card-background-color)" },
  { key: "title_color", token: "title", cssVar: "--udc-title-color", fallback: "var(--primary-text-color, #e2e8f0)" },
  { key: "telemetry_color", token: "telemetry", cssVar: "--udc-telemetry-color", fallback: "var(--primary-text-color, #e2e8f0)" },
  { key: "label_color", token: "label", cssVar: "--udc-label-color", fallback: "var(--secondary-text-color, #6f7d90)" },
  { key: "value_color", token: "value", cssVar: "--udc-value-color", fallback: "var(--primary-text-color, #e2e8f0)" },
  { key: "meta_color", token: "meta", cssVar: "--udc-meta-color", fallback: "var(--udc-muted, #6f7d90)" },
  { key: "port_label_color", token: "port_label", cssVar: "--udc-port-label-color", fallback: "#646a76" },
  { key: "special_port_label_color", token: "special_port_label", cssVar: "--udc-special-port-label-color", fallback: "#646a76" },
  { key: "ap_led_color", token: "ap_led", cssVar: "--udc-ap-led-color", fallback: "#0000ff" },
  { key: "button_color", token: "button", cssVar: "--udc-button-bg", fallback: "#0090d9" },
  { key: "button_text_color", token: "button_text", cssVar: "--udc-button-text-color", fallback: "#ffffff" },
  { key: "button_secondary_color", token: "button_secondary", cssVar: "--udc-button-secondary-bg", fallback: "#262b34" },
  { key: "button_secondary_text_color", token: "button_secondary_text", cssVar: "--udc-button-secondary-text-color", fallback: "#e2e8f0" },
  { key: "button_border_color", token: "button_border", cssVar: "--udc-button-border-color", fallback: "#3b4350" },
];

const COLOR_SLOT_BY_KEY = Object.fromEntries(COLOR_SLOTS.map((slot) => [slot.key, slot]));

function colorSlotLabel(tFn, key) {
  const slot = COLOR_SLOT_BY_KEY[key];
  if (!slot) return key;
  return tFn(`editor_color_slot_${slot.token}`);
}

function parseColorWithAlpha(raw) {
  const value = String(raw || "").trim();
  if (!value) return null;

  const hex8 = value.match(/^#([\da-f]{8})$/i);
  if (hex8) {
    const part = hex8[1];
    return {
      hex: `#${part.slice(0, 6).toLowerCase()}`,
      alpha: Math.round((Number.parseInt(part.slice(6, 8), 16) / 255) * 100),
    };
  }

  const hex6 = value.match(/^#([\da-f]{6})$/i);
  if (hex6) return { hex: `#${hex6[1].toLowerCase()}`, alpha: 100 };

  const rgba = value.match(/^rgba?\((.+)\)$/i);
  if (rgba) {
    const parts = rgba[1].split(",").map((part) => part.trim());
    if (parts.length >= 3) {
      const r = Math.min(255, Math.max(0, Number.parseFloat(parts[0]) || 0));
      const g = Math.min(255, Math.max(0, Number.parseFloat(parts[1]) || 0));
      const b = Math.min(255, Math.max(0, Number.parseFloat(parts[2]) || 0));
      const aRaw = parts[3] != null ? Number.parseFloat(parts[3]) : 1;
      const a = Number.isFinite(aRaw) ? Math.min(1, Math.max(0, aRaw)) : 1;
      const toHex = (num) => num.toString(16).padStart(2, "0");
      return {
        hex: `#${toHex(Math.round(r))}${toHex(Math.round(g))}${toHex(Math.round(b))}`,
        alpha: Math.round(a * 100),
      };
    }
  }

  return null;
}

function normalizeHexColor(value) {
  const hex = String(value || "").trim().toLowerCase();
  if (!/^#([\da-f]{3}|[\da-f]{6})$/i.test(hex)) return null;
  if (hex.length === 7) return hex;
  const [r, g, b] = hex.slice(1).split("");
  return `#${r}${r}${g}${g}${b}${b}`;
}

function normalizeSpecialPortNumbers(value) {
  if (!Array.isArray(value)) return [];

  const normalized = value
    .map((entry) => Number(entry))
    .filter((num) => Number.isInteger(num) && num > 0);

  return Array.from(new Set(normalized)).sort((a, b) => a - b);
}

function collectLayoutPorts(layout) {
  if (!layout) return [];
  const numbered = (layout.rows || []).flat().filter((port) => Number.isInteger(port) && port > 0);
  const specials = (layout.specialSlots || [])
    .map((slot) => slot?.port)
    .filter((port) => Number.isInteger(port) && port > 0);
  const declared = Array.from(new Set([...numbered, ...specials])).sort((a, b) => a - b);
  if (declared.length) return declared;

  const portCount = Number(layout.portCount);
  if (!Number.isInteger(portCount) || portCount < 1) return [];
  return Array.from({ length: portCount }, (_, index) => index + 1);
}

function collectDefaultSpecialPorts(layout) {
  if (!layout) return [];
  return Array.from(
    new Set(
      (layout.specialSlots || [])
        .map((slot) => slot?.port)
        .filter((port) => Number.isInteger(port) && port > 0)
    )
  ).sort((a, b) => a - b);
}

function hasExplicitSpecialPorts(config) {
  return Object.prototype.hasOwnProperty.call(config || {}, "special_ports");
}

function resolveSelectedSpecialPorts(config, layout) {
  const configured = normalizeSpecialPortNumbers(config?.special_ports);
  if (hasExplicitSpecialPorts(config)) return configured;
  return collectDefaultSpecialPorts(layout);
}

class UnifiDeviceCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._devices = [];
    this._loading = false;
    this._loaded = false;
    this._error = "";
    this._hass = null;
    this._loadToken = 0;
    this._retryAt = 0;
    this._retryTimer = null;
    this._entityHint = null;
    this._entityHintLoading = false;
    this._entityHintToken = 0;
    this._rendered = false;
    this._deviceCtx = null;
    this._deviceCtxLoading = false;
    this._deviceCtxToken = 0;
    this._lastHintDeviceId = null;
    this._lastCtxDeviceId = null;
    this._editorStep = "main";
    this._draftColors = {};
    this._draftButtonThemeStyle = true;
    this._draftButtonDefaultColor = true;
    this._activeColorSlot = "";
    this._colorStepBaseConfig = null;
    this._trustLinkSpeedPortsExpanded = false;
    this._portLedBlinkExpanded = false;
    this._defaultUplinkPortExpanded = false;
  }

  connectedCallback() {
    this._scheduleRetry();
  }

  disconnectedCallback() {
    clearTimeout(this._retryTimer);
    this._retryTimer = null;
  }

  _resetRegistry() {
    clearTimeout(this._retryTimer);
    this._retryTimer = null;
    this._retryAt = 0;
    ++this._loadToken;
    ++this._entityHintToken;
    ++this._deviceCtxToken;
    this._devices = [];
    this._loaded = false;
    this._loading = false;
    this._entityHint = null;
    this._entityHintLoading = false;
    this._deviceCtx = null;
    this._deviceCtxLoading = false;
    this._lastHintDeviceId = null;
    this._lastCtxDeviceId = null;
  }

  _scheduleRetry() {
    if (!this.isConnected || !this._retryAt || this._retryTimer !== null) return;
    this._retryTimer = setTimeout(() => {
      this._retryTimer = null;
      this._retryAt = 0;
      this._loadDevices();
      const deviceId = this._config.device_id;
      if (deviceId && !deviceId.startsWith("fake:")) {
        this._loadEntityHint(deviceId);
        this._loadDeviceCtx(deviceId);
      }
    }, Math.max(0, this._retryAt - Date.now()));
  }

  setConfig(config) {
    const prevDeviceId = this._config?.device_id || "";
    const prevFakeMode = this._config?.fake_device === true;
    this._config = config || {};
    const nextFakeMode = this._config?.fake_device === true;
    this._syncDraftColors();

    const nextDeviceId = this._config?.device_id || "";
    if (prevFakeMode !== nextFakeMode) {
      this._resetRegistry();
      if (this._hass) this._loadDevices();
    }

    const selectionMatchesMode = nextFakeMode
      ? nextDeviceId.startsWith("fake:")
      : !nextDeviceId.startsWith("fake:");
    if (this._hass && nextDeviceId && selectionMatchesMode) {
      if (nextDeviceId !== prevDeviceId) {
        ++this._entityHintToken;
        ++this._deviceCtxToken;
        this._entityHint = null;
        this._deviceCtx = null;
        this._lastHintDeviceId = null;
        this._lastCtxDeviceId = null;
        if (!nextFakeMode) this._loadEntityHint(nextDeviceId);
      }
      if (nextDeviceId !== prevDeviceId || !this._deviceCtx) {
        this._loadDeviceCtx(nextDeviceId);
      }
    } else {
      ++this._entityHintToken;
      ++this._deviceCtxToken;
      this._entityHintLoading = false;
      this._deviceCtxLoading = false;
      this._entityHint = null;
      this._deviceCtx = null;
      this._lastHintDeviceId = null;
      this._lastCtxDeviceId = null;
    }

    if (this._rendered) {
      this._patchFields();
      this._patchWarning();
    } else {
      this._render();
    }
  }

  set hass(hass) {
    if (this._hass && this._hass.connection !== hass?.connection) this._resetRegistry();
    this._hass = hass;
    if (!this._loaded && !this._loading && !this._retryAt) {
      this._loadDevices();
    }

    const deviceId = this._config?.device_id || "";
    if (deviceId) {
      if (this._config?.fake_device !== true && deviceId !== this._lastHintDeviceId) {
        this._loadEntityHint(deviceId);
      }
      if (deviceId !== this._lastCtxDeviceId || (!this._deviceCtx && !this._deviceCtxLoading && !this._retryAt)) {
        this._loadDeviceCtx(deviceId);
      }
    }
    if (isOutletDeviceType(this._deviceCtx?.type)) this._patchWarning();
  }

  _t(key) {
    return t(this._hass, key);
  }

  _syncDraftColors() {
    const nextDraft = {};
    for (const slot of COLOR_SLOTS) {
      if (this._config?.[slot.key]) nextDraft[slot.key] = this._config[slot.key];
    }
    this._draftColors = nextDraft;
    this._draftFontScale = normalizeFontScale(this._config?.font_scale);
    this._draftThemeFont = this._config?.use_theme_font === true;
    this._draftOpacity = clampOpacity(this._config?.background_opacity);
    this._draftButtonThemeStyle = this._config?.button_theme_style !== false;
    this._draftButtonDefaultColor = this._config?.button_default_color !== false;
  }

  _apHasRgbLedControl() {
    if (!this._hass?.states) return false;
    const ledSwitchEntity = this._deviceCtx?.led_switch_entity;
    const ledColorEntity = this._deviceCtx?.led_color_entity;
    if (!ledSwitchEntity && !ledColorEntity) return false;

    const candidates = [ledSwitchEntity, ledColorEntity].filter(Boolean);
    const hasRgbAttr = candidates.some((entityId) =>
      Array.isArray(this._hass?.states?.[entityId]?.attributes?.rgb_color)
    );

    if (hasRgbAttr) return true;
    if (!ledColorEntity) return false;

    const raw = String(this._hass.states?.[ledColorEntity]?.state || "").trim().toLowerCase();
    return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw) || /^rgb\(/i.test(raw);
  }

  _resolveSlotPickerHex(slot) {
    if (!slot) return "#1f2937";
    const draft = parseColorWithAlpha(this._draftColors[slot.key] || "")?.hex;
    if (draft) return draft;

    const fallback = parseColorWithAlpha(slot.fallback || "")?.hex;
    if (fallback) return fallback;
    const fallbackHexMatch = String(slot.fallback || "").match(/#([\da-f]{6}|[\da-f]{3})/i);
    const fallbackHex = normalizeHexColor(fallbackHexMatch ? `#${fallbackHexMatch[1]}` : "");
    if (fallbackHex) return fallbackHex;

    if (slot.key === "background_color" && typeof getComputedStyle === "function") {
      const fromHost = getComputedStyle(this).getPropertyValue("--card-background-color");
      const fromRoot = getComputedStyle(document.documentElement).getPropertyValue("--card-background-color");
      const resolved = parseColorWithAlpha(String(fromHost || fromRoot || "").trim())?.hex;
      if (resolved) return resolved;
    }

    return "#1f2937";
  }

  async _loadDevices() {
    if (!this._hass) return;
    this._loading = true;
    this._error = "";
    this._render();

    const token = ++this._loadToken;
    try {
      const { devices, retryAt } = await loadUnifiDevices(this._hass, this._config);
      if (token !== this._loadToken) return;
      this._devices = devices;
      this._loaded = !retryAt;
      this._retryAt = retryAt;
      if (retryAt) {
        this._error = this._t("editor_error");
        this._scheduleRetry();
      }
    } catch (err) {
      console.error("[unifi-device-card] failed to load devices", err);
      if (token !== this._loadToken) return;
      this._devices = this._devices || [];
      this._error = this._t("editor_error");
    }

    this._loading = false;
    this._render();
  }

  async _loadEntityHint(deviceId) {
    if (!this._hass || !deviceId) return;

    this._entityHintLoading = true;
    this._lastHintDeviceId = deviceId;
    this._patchWarning();

    const token = ++this._entityHintToken;
    try {
      const result = await getRelevantEntityWarningsForDevice(this._hass, deviceId);
      if (token !== this._entityHintToken) return;
      this._entityHint = result;
    } catch (err) {
      console.error("[unifi-device-card] failed to load entity warning", err);
      if (token !== this._entityHintToken) return;
    }

    this._entityHintLoading = false;
    this._patchWarning();
  }

  async _loadDeviceCtx(deviceId) {
    if (!this._hass || !deviceId) return;

    this._deviceCtxLoading = true;
    this._lastCtxDeviceId = deviceId;
    this._patchFields();

    const token = ++this._deviceCtxToken;
    try {
      const { context, retryAt } = await loadDeviceContext(this._hass, deviceId, this._config);
      if (token !== this._deviceCtxToken) return;

      this._deviceCtx = context;
      if (retryAt && !this._retryAt) {
        this._retryAt = retryAt;
        this._scheduleRetry();
      }
    } catch (err) {
      console.error("[unifi-device-card] failed to load device context for editor", err);
      if (token !== this._deviceCtxToken) return;
    }

    this._deviceCtxLoading = false;
    this._patchFields();
  }

  _dispatchConfig(config) {
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config },
      bubbles: true,
      composed: true,
    }));
  }

  _emitConfig(partial) {
    const next = { ...this._config, ...partial };
    // Manual link-speed sensors can also select PoE controls on the previous device.
    if (this._config?.device_id && next.device_id !== this._config.device_id) {
      for (const key of Object.keys(next)) {
        if (/^port_\d+$/i.test(key)) delete next[key];
      }
    }
    const hadExplicitSpecialPorts = hasExplicitSpecialPorts(this._config);
    const hasIncomingSpecialPorts = hasExplicitSpecialPorts(partial);
    const keepExplicitSpecialPorts = hasIncomingSpecialPorts || hadExplicitSpecialPorts;

    if (!next.name) delete next.name;
    if (!next.background_color) delete next.background_color;
    const buttonThemeStyle = next.button_theme_style !== false;
    if (buttonThemeStyle) {
      delete next.button_theme_style;
      delete next.button_default_color;
      for (const key of ["button_color", "button_text_color", "button_secondary_color", "button_secondary_text_color", "button_border_color"]) {
        delete next[key];
      }
    } else if (next.button_default_color !== false) {
      next.button_theme_style = false;
      delete next.button_default_color;
      for (const key of ["button_color", "button_text_color", "button_secondary_color", "button_secondary_text_color", "button_border_color"]) {
        delete next[key];
      }
    } else {
      next.button_theme_style = false;
      next.button_default_color = false;
    }
    for (const slot of COLOR_SLOTS) {
      if (!next[slot.key]) delete next[slot.key];
    }
    next.background_opacity = clampOpacity(next.background_opacity);
    if (next.background_opacity === 100) delete next.background_opacity;
    if (!next.wan_port || next.wan_port === "auto") delete next.wan_port;
    if (!next.wan2_port || next.wan2_port === "auto") delete next.wan2_port;
    if (next.wan2_port === "none") next.wan2_port = "none";
    const hasManualWanSelection = !!next.wan_port || !!next.wan2_port;
    if (hasManualWanSelection) next.edit_special_ports = true;
    next.custom_special_ports = normalizeSpecialPortNumbers(next.custom_special_ports);
    if (!next.custom_special_ports.length) delete next.custom_special_ports;
    next.trust_link_speed_ports = normalizeSpecialPortNumbers(next.trust_link_speed_ports);
    if (!next.trust_link_speed_ports.length) delete next.trust_link_speed_ports;
    next.special_ports = normalizeSpecialPortNumbers(next.special_ports);
    if (
      !next.special_ports.length &&
      next.edit_special_ports === true &&
      !keepExplicitSpecialPorts
    ) {
      next.special_ports = collectDefaultSpecialPorts(this._deviceCtx?.layout);
    }
    if (!next.special_ports.length) {
      if (next.edit_special_ports === true && keepExplicitSpecialPorts) {
        next.special_ports = [];
      } else {
        delete next.special_ports;
      }
    }
    if (next.edit_special_ports !== true) delete next.edit_special_ports;
    if (next.show_name !== false) delete next.show_name;
    if (next.show_telemetry !== false) delete next.show_telemetry;
    if (next.show_panel !== false) delete next.show_panel;
    if (next.show_header !== false) delete next.show_header;
    if (next.show_header_button !== false) delete next.show_header_button;
    if (next.show_uplink_metrics !== true) delete next.show_uplink_metrics;
    if (next.show_speedtest !== true) delete next.show_speedtest;
    if (next.show_panel_label !== false) delete next.show_panel_label;
    if (next.show_back_panel !== false) delete next.show_back_panel;
    if (next.outlet_power_badges !== true) delete next.outlet_power_badges;
    if (next.confirm_outlet_off !== true) delete next.confirm_outlet_off;
    if (next.confirm_restart_actions !== false) delete next.confirm_restart_actions;
    const defaultOutlet = normalizeDefaultOutlet(next.default_outlet);
    if (defaultOutlet) next.default_outlet = defaultOutlet;
    else delete next.default_outlet;
    if (next.dynamic_port_details !== true) delete next.dynamic_port_details;
    if (next.dynamic_outlet_details !== true &&
        !(next.dynamic_outlet_details === false && next.dynamic_port_details === true)) {
      delete next.dynamic_outlet_details;
    }
    if (!next.default_uplink_port) delete next.default_uplink_port;
    if (next.port_led_blink !== true) {
      delete next.port_led_blink;
      delete next.port_led_blink_speed;
      delete next.port_led_blink_rj45;
      delete next.port_led_blink_sfp;
      delete next.port_led_blink_speed_rj45;
      delete next.port_led_blink_speed_sfp;
    } else {
      if (next.port_led_blink_speed != null) {
        next.port_led_blink_speed = normalizePortLedBlinkSpeed(next.port_led_blink_speed);
        if (next.port_led_blink_speed === 1) delete next.port_led_blink_speed;
      }
      for (const media of ["rj45", "sfp"]) {
        const enabledKey = `port_led_blink_${media}`;
        const speedKey = `port_led_blink_speed_${media}`;
        if (next[enabledKey] !== false) delete next[enabledKey];
        if (next[speedKey] != null) {
          next[speedKey] = normalizePortLedBlinkSpeed(next[speedKey]);
          if (next[speedKey] === 1 && next.port_led_blink_speed == null) delete next[speedKey];
        }
      }
    }
    if (next.force_sequential_ports !== true) delete next.force_sequential_ports;
    next.ports_per_row = normalizePortsPerRow(next.ports_per_row);
    if (!next.ports_per_row) delete next.ports_per_row;
    next.port_size = clampPortSize(next.port_size);
    if (next.port_size === 36) delete next.port_size;
    next.font_scale = normalizeFontScale(next.font_scale);
    if (next.font_scale === 100) delete next.font_scale;
    if (next.use_theme_font !== true) delete next.use_theme_font;
    next.ap_scale = clampApScale(next.ap_scale);
    if (next.ap_scale === 100) delete next.ap_scale;
    if (next.ap_compact_view !== true) delete next.ap_compact_view;
    if (next.integrated_ports !== false) delete next.integrated_ports;
    if (!["combined", "network", "ap"].includes(next.device_layout)) delete next.device_layout;
    next.ups_layout = normalizeUpsLayout(next.ups_layout);
    if (next.ups_layout === "combined") delete next.ups_layout;
    if (next.ap_compact_show_header_telemetry !== true) delete next.ap_compact_show_header_telemetry;

    this._dispatchConfig(next);
  }

  _emitDraftPreviewConfig() {
    const base = { ...(this._colorStepBaseConfig || this._config || {}) };
    this._dispatchConfig({ ...base, ...this._appearanceDraft() });
  }

  _onDeviceChange(ev) {
    const deviceId = ev.target.value || "";
    const nextDevice = this._devices.find((d) => d.id === deviceId) || null;
    const prevDevice = this._devices.find((d) => d.id === this._config?.device_id) || null;
    const currentName = this._config?.name || "";
    const currentMatchesPrevious = !currentName || currentName === (prevDevice?.name || "");

    const nextConfig = {
      device_id: deviceId || undefined,
      wan_port: undefined,
      wan2_port: undefined,
      custom_special_ports: undefined,
      special_ports: undefined,
      edit_special_ports: undefined,
      trust_link_speed_ports: undefined,
      default_uplink_port: undefined,
      ports_per_row: nextDevice?.type === "gateway" ? undefined : this._config?.ports_per_row,
      device_layout: undefined,
      ups_layout: undefined,
      integrated_ports: undefined,
    };

    if (!deviceId) {
      nextConfig.name = undefined;
    } else if (currentMatchesPrevious) {
      nextConfig.name = nextDevice?.name || undefined;
    }

    this._emitConfig(nextConfig);
  }

  _onNameInput(ev) {
    this._emitConfig({ name: ev.target.value || undefined });
  }

  _onShowNameChange(ev) {
    const checked = !!ev.target.checked;
    this._emitConfig({ show_name: checked ? undefined : false });
  }

  _onShowTelemetryChange(ev) {
    const checked = !!ev.target.checked;
    this._emitConfig({ show_telemetry: checked ? undefined : false });
  }

  _onBackgroundInput(ev) {
    this._emitConfig({ background_color: ev.target.value || undefined });
  }

  _onBackgroundOpacityInput(ev) {
    this._draftOpacity = clampOpacity(ev.target.value);
    this._emitDraftPreviewConfig();
    this._render();
  }

  _onOpenColorStep() {
    this._colorStepBaseConfig = { ...(this._config || {}) };
    this._syncDraftColors();
    this._activeColorSlot = "";
    this._editorStep = "colors";
    this._render();
  }

  _onBackFromColorStep() {
    this._activeColorSlot = "";
    this._editorStep = "main";
    if (this._colorStepBaseConfig) {
      this._dispatchConfig({ ...this._colorStepBaseConfig });
    }
    this._colorStepBaseConfig = null;
    this._syncDraftColors();
    this._render();
  }

  _onOpenColorDialog(ev) {
    const slotKey = ev.currentTarget?.dataset?.slot || "";
    if (!COLOR_SLOT_BY_KEY[slotKey]) return;
    if (slotKey.startsWith("button_") && (this._draftButtonThemeStyle || this._draftButtonDefaultColor)) return;
    this._activeColorSlot = slotKey;
    this._render();
  }

  _onCloseColorDialog() {
    this._activeColorSlot = "";
    this._render();
  }

  _setDraftColor(slotKey, value) {
    if (!COLOR_SLOT_BY_KEY[slotKey]) return;
    const normalizedHex = normalizeHexColor(value);
    const nextValue = normalizedHex || String(value || "").trim();
    if (!nextValue) {
      delete this._draftColors[slotKey];
    } else {
      this._draftColors[slotKey] = nextValue;
    }
    this._emitDraftPreviewConfig();
  }

  _onDraftColorHexInput(ev) {
    const slotKey = this._activeColorSlot;
    if (!COLOR_SLOT_BY_KEY[slotKey]) return;
    const hex = String(ev.target.value || "").trim().toLowerCase();
    this._setDraftColor(slotKey, hex);
  }

  _onDraftColorRawInput(ev) {
    const slotKey = this._activeColorSlot;
    if (!COLOR_SLOT_BY_KEY[slotKey]) return;
    this._setDraftColor(slotKey, String(ev.target.value || "").trim());
  }


  _onResetSlotColor() {
    const slotKey = this._activeColorSlot;
    if (!COLOR_SLOT_BY_KEY[slotKey]) return;
    this._setDraftColor(slotKey, "");
    this._render();
  }

  _onResetAllColors() {
    for (const slot of COLOR_SLOTS) delete this._draftColors[slot.key];
    this._draftButtonThemeStyle = true;
    this._draftButtonDefaultColor = true;
    this._emitDraftPreviewConfig();
    this._render();
  }

  _onButtonThemeStyleChange(ev) {
    this._draftButtonThemeStyle = !!ev.target.checked;
    if (!this._draftButtonThemeStyle) this._draftButtonDefaultColor = true;
    this._activeColorSlot = "";
    this._emitDraftPreviewConfig();
    this._render();
  }

  _onButtonDefaultColorChange(ev) {
    this._draftButtonDefaultColor = !!ev.target.checked;
    this._activeColorSlot = "";
    this._emitDraftPreviewConfig();
    this._render();
  }

  _appearanceDraft() {
    const payload = {
      font_scale: this._draftFontScale === 100 ? undefined : this._draftFontScale,
      use_theme_font: this._draftThemeFont || undefined,
      background_opacity: this._draftOpacity === 100 ? undefined : this._draftOpacity,
      button_theme_style: this._draftButtonThemeStyle ? undefined : false,
      button_default_color: this._draftButtonThemeStyle || this._draftButtonDefaultColor ? undefined : false,
    };
    for (const slot of COLOR_SLOTS) {
      const isButtonSlot = slot.key.startsWith("button_");
      payload[slot.key] = !isButtonSlot || (!this._draftButtonThemeStyle && !this._draftButtonDefaultColor)
        ? this._draftColors[slot.key] || undefined
        : undefined;
    }
    return payload;
  }

  _onApplyDraftColors() {
    this._emitConfig(this._appearanceDraft());
    this._activeColorSlot = "";
    this._editorStep = "main";
    this._colorStepBaseConfig = null;
    this._render();
  }

  _onShowPanelChange(ev) {
    const checked = !!ev.target.checked;
    this._emitConfig({ show_panel: checked ? undefined : false });
  }

  _onDynamicPortDetailsChange(ev, isUpsDevice) {
    const config = { dynamic_port_details: ev.target.checked ? true : undefined };
    if (isUpsDevice) {
      // Older YAML can inherit outlet behavior from the port setting.
      config.dynamic_outlet_details = isDynamicOutletDetailsEnabled(this._config);
    }
    this._emitConfig(config);
  }

  _onShowBackPanelChange(ev) {
    this._emitConfig({ show_back_panel: ev.target.checked ? undefined : false });
  }

  _onDynamicOutletDetailsChange(ev) {
    this._emitConfig({ dynamic_outlet_details: ev.target.checked });
  }

  _onPortLedBlinkChange(ev) {
    const enabled = ev.target.checked;
    const hasSharedSpeed = this._config?.port_led_blink_speed != null;
    this._emitConfig({
      port_led_blink: enabled ? true : undefined,
      port_led_blink_speed: enabled ? this._config?.port_led_blink_speed : undefined,
      port_led_blink_speed_rj45: enabled
        ? (this._config?.port_led_blink_speed_rj45 ?? (hasSharedSpeed ? undefined : 0.2))
        : undefined,
      port_led_blink_speed_sfp: enabled
        ? (this._config?.port_led_blink_speed_sfp ?? (hasSharedSpeed ? undefined : 0.2))
        : undefined,
    });
  }

  _onPortLedBlinkMediaChange(media, checked) {
    const otherMedia = media === "rj45" ? "sfp" : "rj45";
    const otherEnabled = this._config?.[`port_led_blink_${otherMedia}`] !== false;
    this._emitConfig({
      port_led_blink: checked || otherEnabled ? true : undefined,
      [`port_led_blink_${media}`]: checked ? undefined : false,
    });
  }

  _onPortsPerRowChange(ev) {
    this._emitConfig({ ports_per_row: normalizePortsPerRow(ev.target.value) });
  }

  _onForceSequentialPortsChange(ev) {
    const checked = !!ev.target.checked;
    this._emitConfig({ force_sequential_ports: checked ? true : undefined });
  }

  _onPortSizeInput(ev) {
    this._emitConfig({ port_size: clampPortSize(ev.target.value) });
  }

  _onApScaleInput(ev) {
    this._emitConfig({ ap_scale: clampApScale(ev.target.value) });
  }

  _onApCompactViewChange(ev) {
    const checked = !!ev.target.checked;
    this._emitConfig({
      ap_compact_view: checked ? true : undefined,
      ap_compact_show_header_telemetry: checked
        ? this._config?.ap_compact_show_header_telemetry
        : undefined,
    });
  }

  _onApCompactHeaderTelemetryChange(ev) {
    const checked = !!ev.target.checked;
    this._emitConfig({ ap_compact_show_header_telemetry: checked ? true : undefined });
  }

  _onWanPortChange(ev) {
    const nextValue = ev.target.value || "auto";
    const currentWan2 = this._config?.wan2_port || "auto";
    const layout = this._deviceCtx?.layout;

    let nextWan2 = currentWan2;
    if (roleSelectionsConflict(nextValue, "wan", currentWan2, "wan2", layout)) {
      nextWan2 = "none";
    }

    this._emitConfig({
      wan_port: nextValue === "auto" ? undefined : nextValue,
      wan2_port: nextWan2 === "auto" ? undefined : nextWan2,
      edit_special_ports: true,
    });
  }

  _onWan2PortChange(ev) {
    const nextValue = ev.target.value || "auto";
    const currentWan = this._config?.wan_port || "auto";
    const layout = this._deviceCtx?.layout;

    let safeValue = nextValue;
    if (roleSelectionsConflict(currentWan, "wan", nextValue, "wan2", layout)) {
      safeValue = "none";
    }

    this._emitConfig({
      wan2_port: safeValue === "auto" ? undefined : safeValue,
      edit_special_ports: true,
    });
  }

  _onEditSpecialPortsChange(ev) {
    const enabled = !!ev.target.checked;
    const defaults = collectDefaultSpecialPorts(this._deviceCtx?.layout);
    const hasConfiguredSpecialPorts = hasExplicitSpecialPorts(this._config);
    const current = normalizeSpecialPortNumbers(this._config?.special_ports);

    this._emitConfig({
      edit_special_ports: enabled ? true : undefined,
      special_ports: enabled
        ? (hasConfiguredSpecialPorts ? current : defaults)
        : undefined,
      custom_special_ports: undefined,
    });
  }

  _onSpecialPortToggle(ev) {
    const button = ev.target?.closest?.("[data-port]");
    if (!button) return;

    const port = Number.parseInt(button.dataset.port, 10);
    if (!Number.isInteger(port) || port < 1) return;

    const current = resolveSelectedSpecialPorts(this._config, this._deviceCtx?.layout);
    const next = current.includes(port)
      ? current.filter((p) => p !== port)
      : [...current, port];

    this._emitConfig({
      special_ports: normalizeSpecialPortNumbers(next),
    });
  }

  _onTrustLinkSpeedPortToggle(ev) {
    const button = ev.target?.closest?.("[data-port]");
    if (!button) return;

    const port = Number(button.dataset.port);
    if (!Number.isInteger(port) || port < 1) return;

    const current = normalizeSpecialPortNumbers(this._config?.trust_link_speed_ports);
    const next = current.includes(port)
      ? current.filter((entry) => entry !== port)
      : [...current, port];
    this._emitConfig({ trust_link_speed_ports: next });
  }

  _warningItems() {
    const hint = this._entityHint;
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


  _unavailableTelemetryItems() {
    if (this._config?.show_telemetry === false || !this._deviceCtx || this._deviceCtxLoading || isOutletDeviceType(this._deviceCtx.type)) return [];

    return getUnavailableHeaderTelemetryKeys(this._deviceCtx).map((labelKey) => this._t(labelKey));
  }

  _unavailableTelemetryHTML() {
    const items = this._unavailableTelemetryItems();
    if (!items.length) return "";

    const list = `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;
    return `
      <div class="warn telemetry-missing">
        <div class="warn-title">${escapeHtml(this._t("telemetry_unavailable_title"))}</div>
        <div class="warn-body">${escapeHtml(this._t("telemetry_unavailable_body"))}</div>
        ${list}
      </div>
    `;
  }

  _warningHTML() {
    if (isOutletDeviceType(this._deviceCtx?.type)) return "";
    if (this._entityHintLoading && !this._entityHint) {
      return `<div class="warn loading">${escapeHtml(this._t("warning_checking"))}</div>`;
    }

    if (!this._entityHint) return "";

    const disabled = this._entityHint?.disabledCount || 0;
    const hidden = this._entityHint?.hiddenCount || 0;
    const items = this._warningItems();

    const summary = this._t("warning_status")
      .replace("{disabled}", String(disabled))
      .replace("{hidden}", String(hidden));

    const list = items.length
      ? `<ul>${items
          .map(
            (item) =>
              `<li><strong>${escapeHtml(item.count)}</strong> ${escapeHtml(this._t(`warning_entity_${item.key}`))}</li>`
          )
          .join("")}</ul>`
      : "";

    return `
      <div class="warn">
        <div class="warn-title">${escapeHtml(this._t("warning_title"))}</div>
        <div class="warn-body">${escapeHtml(this._t("warning_body"))}</div>
        <div class="warn-status">${escapeHtml(summary)}</div>
        ${list}
        <div class="warn-path">
          <strong>${escapeHtml(this._t("warning_check_in"))}</strong><br>
          ${escapeHtml(this._t("warning_ha_path"))}
        </div>
      </div>
    `;
  }

  _upsDiagnosticsHTML() {
    if (this._deviceCtxLoading) return "";
    const rows = getUpsEntityDiagnostics(this._deviceCtx, this._hass, this._config?.show_telemetry !== false);
    if (!rows.length) return "";
    return `<div class="warn ups-diagnostics">
      <div class="warn-title">${escapeHtml(this._t(this._deviceCtx.type === "power_distribution" ? "power_diagnostics" : "ups_diagnostics"))}</div>
      ${["disabled", "unavailable", "not_exposed"].map((status) => {
        const items = rows.filter((row) => row.status === status);
        if (!items.length) return "";
        return `<div class="warn-status">${escapeHtml(this._t(`ups_diagnostics_${status}`))}</div>
          <ul>${items.map((row) => `<li>${escapeHtml(this._t(row.key))}${row.label ? ` · ${escapeHtml(row.label)}` : ""}</li>`).join("")}</ul>
          ${status === "not_exposed" ? `<div class="hint">${escapeHtml(this._t("ups_diagnostics_not_exposed_hint"))}</div>` : ""}`;
      }).join("")}
      <div class="warn-path">${escapeHtml(this._t("warning_ha_path"))}</div>
    </div>`;
  }

  _gatewayControlsHTML(showControls = true) {
    const deviceId = this._config?.device_id || "";
    const selectedDevice = this._devices.find((d) => d.id === deviceId) || null;
    const isGateway = this._deviceCtx?.type === "gateway" || selectedDevice?.type === "gateway";

    if (!isGateway) return "";

    if (!showControls) return "";

    const layout = this._deviceCtx?.layout;
    if (!layout) {
      return `
        <div class="field">
          <label>${escapeHtml(this._t("editor_wan_port_label"))}</label>
          <select id="wan_port" disabled>
            <option value="auto">${escapeHtml(this._t("editor_device_loading"))}</option>
          </select>
          <div class="hint">${escapeHtml(this._t("editor_wan_port_hint"))}</div>
        </div>

        <div class="field">
          <label>${escapeHtml(this._t("editor_wan2_port_label"))}</label>
          <select id="wan2_port" disabled>
            <option value="auto">${escapeHtml(this._t("editor_device_loading"))}</option>
          </select>
          <div class="hint">${escapeHtml(this._t("editor_wan2_port_hint"))}</div>
        </div>
      `;
    }

    const wanOptions = buildGatewayRoleOptions(layout, (k) => this._t(k));
    const wan2Options = buildGatewayRoleOptions(layout, (k) => this._t(k), { includeNone: true });

    const selectedWan = this._config?.wan_port || "auto";
    let selectedWan2 = this._config?.wan2_port || "auto";

    if (roleSelectionsConflict(selectedWan, "wan", selectedWan2, "wan2", layout)) {
      selectedWan2 = "none";
    }

    return `
      <div class="field">
        <label>${escapeHtml(this._t("editor_wan_port_label"))}</label>
        <select id="wan_port">
          ${wanOptions
            .map(
              (opt) =>
                `<option value="${escapeAttr(opt.value)}" ${opt.value === selectedWan ? "selected" : ""}>${escapeHtml(opt.label)}</option>`
            )
            .join("")}
        </select>
        <div class="hint">${escapeHtml(this._t("editor_wan_port_hint"))}</div>
      </div>

      <div class="field">
        <label>${escapeHtml(this._t("editor_wan2_port_label"))}</label>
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
        <div class="hint">${escapeHtml(this._t("editor_wan2_port_hint"))}</div>
      </div>
    `;
  }

  _styles() {
    return `<style>
      :host {
        display: block;
      }

      .wrap {
        display: grid;
        gap: 14px;
      }

      .main-step,
      .color-step {
        display: grid;
        gap: 14px;
      }

      .hidden {
        display: none;
      }

      .section-title {
        font-size: 0.95rem;
        font-weight: 700;
        margin: 2px 0 0;
      }

      .field {
        display: grid;
        gap: 6px;
      }

      .disabled-field {
        opacity: .55;
      }

      .step-header {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        flex-wrap: wrap;
      }

      .step-footer {
        display: flex;
        justify-content: flex-end;
      }

      .opacity-field {
        margin-bottom: 8px;
      }

      label {
        font-weight: 600;
      }

      select,
      input[type="text"] {
        box-sizing: border-box;
        width: 100%;
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid var(--divider-color);
        background: var(--card-background-color);
        color: var(--primary-text-color);
        font: inherit;
      }

      input[type="color"] {
        width: 100%;
        min-height: 44px;
        border-radius: 10px;
        border: 1px solid var(--divider-color);
        background: var(--card-background-color);
      }

      .checkbox-row {
        display: flex;
        align-items: center;
        gap: 10px;
        font-weight: 500;
      }

      .checkbox-row input[type="checkbox"] {
        width: 18px;
        height: 18px;
        margin: 0;
      }

      .hint {
        color: var(--secondary-text-color);
        font-size: 0.82rem;
      }

      .nav-btn {
        border: 1px solid var(--divider-color);
        border-radius: 10px;
        padding: 8px 12px;
        background: var(--primary-color);
        color: #fff;
        cursor: pointer;
        font: inherit;
        font-weight: 600;
      }

      .nav-btn.secondary {
        background: var(--card-background-color);
        color: var(--primary-text-color);
      }

      .nav-btn.danger {
        background: var(--error-color);
      }

      .color-grid {
        display: grid;
        gap: 8px;
      }

      .color-slot-btn {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        border: 1px solid var(--divider-color);
        border-radius: 10px;
        padding: 8px 10px;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        font: inherit;
        cursor: pointer;
      }

      .color-slot-btn.disabled {
        opacity: .55;
        cursor: not-allowed;
      }

      .swatch {
        width: 28px;
        height: 18px;
        border-radius: 6px;
        border: 1px solid rgba(0,0,0,.25);
      }

      .color-modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0,0,0,.35);
        z-index: 999;
      }

      .color-modal {
        position: fixed;
        left: 50%;
        top: 50%;
        transform: translate(-50%, -50%);
        width: min(420px, calc(100vw - 30px));
        z-index: 1000;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        border: 1px solid var(--divider-color);
        border-radius: 12px;
        padding: 14px;
        display: grid;
        gap: 10px;
      }

      .port-toggle-list {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }

      .port-toggle-details summary {
        cursor: pointer;
        font-weight: 600;
      }

      .port-toggle-details[open] summary {
        margin-bottom: 10px;
      }

      .nested-field {
        display: grid;
        gap: 6px;
        margin-top: 10px;
        padding-left: 12px;
        border-left: 2px solid var(--divider-color);
      }

      .port-toggle {
        border: 1px solid var(--divider-color);
        border-radius: 999px;
        padding: 6px 10px;
        font: inherit;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        cursor: pointer;
      }

      .port-toggle.selected {
        border-color: var(--primary-color);
        background: color-mix(in srgb, var(--primary-color) 18%, var(--card-background-color));
      }

      .warn {
        border-radius: 12px;
        padding: 12px 14px;
        background: rgba(245, 158, 11, 0.12);
        border: 1px solid rgba(245, 158, 11, 0.35);
        color: var(--primary-text-color);
      }

      .warn.loading {
        background: rgba(59, 130, 246, 0.12);
        border-color: rgba(59, 130, 246, 0.35);
      }

      .warn-title {
        font-weight: 700;
        margin-bottom: 6px;
      }

      .warn-body,
      .warn-status,
      .warn-path {
        font-size: 0.9rem;
        line-height: 1.45;
      }

      .warn ul {
        margin: 10px 0 10px 18px;
        padding: 0;
      }

      .warn li {
        margin: 4px 0;
      }

      .empty,
      .error {
        font-size: 0.92rem;
      }

      .error {
        color: var(--error-color);
      }
    </style>`;
  }

  _captureFocusState() {
    if (!this.shadowRoot) return null;
    const active = this.shadowRoot.activeElement;
    if (!active || !active.id) return null;

    const supportsSelection =
      typeof active.selectionStart === "number" &&
      typeof active.selectionEnd === "number";

    return {
      id: active.id,
      selectionStart: supportsSelection ? active.selectionStart : null,
      selectionEnd: supportsSelection ? active.selectionEnd : null,
      selectionDirection: supportsSelection ? active.selectionDirection : null,
    };
  }

  _restoreFocusState(focusState) {
    if (!focusState || !this.shadowRoot) return;

    const nextEl = this.shadowRoot.getElementById(focusState.id);
    if (!nextEl || typeof nextEl.focus !== "function") return;

    nextEl.focus({ preventScroll: true });

    if (
      typeof nextEl.setSelectionRange === "function" &&
      focusState.selectionStart != null &&
      focusState.selectionEnd != null
    ) {
      nextEl.setSelectionRange(
        focusState.selectionStart,
        focusState.selectionEnd,
        focusState.selectionDirection || "none"
      );
    }
  }

  _render() {
    this._rendered = true;
    const focusState = this._captureFocusState();

    const deviceValue = this._config?.device_id || "";
    const selectedDevice = this._devices.find((d) => d.id === deviceValue) || null;
    const selectedType = this._deviceCtx?.type || selectedDevice?.type || null;
    const isApDevice = selectedType === "access_point";
    const metricOption = isApDevice ? "show_uplink_metrics" : selectedType === "gateway" ? "show_speedtest" : null;
    const isSwitchDevice = selectedType === "switch";
    const isUpsDevice = selectedType === "ups";
    const isPowerDevice = selectedType === "power_distribution";
    const isOutletDevice = isOutletDeviceType(selectedType);
    const isSwitchOrGateway = isSwitchDevice || selectedType === "gateway";
    const supportsIntegratedPorts = isApDevice && isApPortPanelAvailable(
      this._deviceCtx?.layout,
      this._deviceCtx?.numberedPorts
    );
    const supportsHybridLayouts = this._deviceCtx?.layout?.supportsHybridLayouts === true;
    const supportsLayoutSelection = supportsIntegratedPorts || supportsHybridLayouts;
    const supportsApLayout = isApDevice || supportsHybridLayouts;
    const deviceLayout = ["combined", "network", "ap"].includes(this._config?.device_layout)
      ? this._config.device_layout
      : (this._config?.integrated_ports === false ? "ap" : "combined");
    const nameValue = this._config?.name || "";
    const showName = this._config?.show_name !== false;
    const showTelemetry = this._config?.show_telemetry !== false;
    const upsLayout = normalizeUpsLayout(this._config?.ups_layout);
    const showPanel = this._config?.show_panel !== false;
    const showBackPanel = this._config?.show_back_panel !== false;
    const dynamicPortDetails = this._config?.dynamic_port_details === true;
    const dynamicOutletDetails = isDynamicOutletDetailsEnabled(this._config);
    const savedPort = this._config?.default_uplink_port || "";
    const defaultUplinkPort = isApDevice && this._deviceCtx?.layout?.specialSlots?.some(
      (slot) => slot.key === "uplink" && savedPort === `port-${slot.port}`
    ) ? "uplink" : savedPort;
    const portLedBlink = this._config?.port_led_blink === true;
    const portLedBlinkRj45 = this._config?.port_led_blink_rj45 !== false;
    const portLedBlinkSfp = this._config?.port_led_blink_sfp !== false;
    const portLedBlinkRateRj45 = portLedBlinkRate(this._config?.port_led_blink_speed_rj45 ?? this._config?.port_led_blink_speed);
    const portLedBlinkRateSfp = portLedBlinkRate(this._config?.port_led_blink_speed_sfp ?? this._config?.port_led_blink_speed);
    const forceSequentialPorts = this._config?.force_sequential_ports === true;
    const backgroundOpacity = this._draftOpacity ?? 100;
    const colorStepOpen = this._editorStep === "colors";
    const activeColorSlot = COLOR_SLOT_BY_KEY[this._activeColorSlot] || null;
    const activeRawColorValue = activeColorSlot
      ? (this._draftColors[activeColorSlot.key] || activeColorSlot.fallback || "")
      : "";
    const activePickerHex = this._resolveSlotPickerHex(activeColorSlot);
    const portsPerRow = this._config?.ports_per_row || "";
    const portSize = clampPortSize(this._config?.port_size);
    const fontScale = this._draftFontScale ?? 100;
    const apScale = clampApScale(this._config?.ap_scale);
    const apCompactView = this._config?.ap_compact_view === true;
    const apCompactShowHeaderTelemetry = showTelemetry && this._config?.ap_compact_show_header_telemetry === true;
    const editSpecialPorts =
      this._config?.edit_special_ports === true ||
      !!this._config?.wan_port ||
      !!this._config?.wan2_port;
    const availablePortSlots = mergePortsWithLayout(this._deviceCtx?.layout, this._deviceCtx?.numberedPorts || []);
    const discoveredPorts = availablePortSlots
      .map((slot) => slot?.port)
      .filter((port) => Number.isInteger(port) && port > 0);
    const selectableSpecialPorts = Array.from(
      new Set([...collectLayoutPorts(this._deviceCtx?.layout), ...discoveredPorts])
    ).sort((a, b) => a - b);
    const selectedTrustedLinkSpeedPorts = normalizeSpecialPortNumbers(this._config?.trust_link_speed_ports);
    const selectedSpecialPorts = editSpecialPorts
      ? resolveSelectedSpecialPorts(this._config, this._deviceCtx?.layout)
      : [];
    const uplinkPortOptions = getDefaultPortCandidates(
      selectedType,
      this._deviceCtx?.layout,
      this._deviceCtx?.layout?.specialSlots,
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
    const apLedColorDisabled = isApDevice && this._apHasRgbLedControl();
    const buttonThemeStyle = this._draftButtonThemeStyle !== false;
    const buttonDefaultColor = this._draftButtonDefaultColor !== false;
    const buttonCustomActive = !buttonThemeStyle && !buttonDefaultColor;
    const visibleColorSlots = COLOR_SLOTS.filter((slot) => {
      if (slot.key === "background_color") return true;
      if (isApDevice) {
        return !["port_label_color", "special_port_label_color"].includes(slot.key);
      }
      return slot.key !== "ap_led_color";
    });

    this.shadowRoot.innerHTML = `
      ${this._styles()}
      <div class="wrap">
        <div class="main-step ${colorStepOpen ? "hidden" : ""}">
        <div class="section-title">${escapeHtml(this._t("editor_device_title"))}</div>

        <div class="field">
          <label>${escapeHtml(this._t("editor_device_label"))}</label>
          <select id="device_id">
            <option value="">${escapeHtml(this._t("editor_device_select"))}</option>
            ${this._devices
              .map(
                (device) =>
                  `<option value="${escapeAttr(device.id)}" ${device.id === deviceValue ? "selected" : ""}>${escapeHtml(device.label)}</option>`
              )
              .join("")}
          </select>
          <div class="hint">${
            this._loading
              ? escapeHtml(this._t("editor_device_loading"))
              : this._devices.length
              ? escapeHtml(this._t("editor_hint"))
              : escapeHtml(this._error || this._t("editor_no_devices"))
          }</div>
        </div>

        <div class="field">
          <label>${escapeHtml(this._t("editor_name_toggle_label"))}</label>
          <label class="checkbox-row">
            <input id="show_name" type="checkbox" ${showName ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_name_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_name_toggle_hint"))}</div>
        </div>

        <div class="field">
          <label>${escapeHtml(this._t("editor_name_label"))}</label>
          <input id="name" type="text" value="${escapeAttr(nameValue)}" ${showName ? "" : "disabled"}>
          <div class="hint">${escapeHtml(this._t("editor_name_hint"))}</div>
        </div>

        <div class="field">
          <label>${escapeHtml(this._t("editor_header_label"))}</label>
          <label class="checkbox-row">
            <input id="show_header" type="checkbox" ${this._config?.show_header !== false ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_show_header_text"))}</span>
          </label>
          <label class="checkbox-row">
            <input id="show_header_button" type="checkbox" ${this._config?.show_header_button !== false ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_show_header_button_text"))}</span>
          </label>
          <label class="checkbox-row">
            <input id="show_telemetry" type="checkbox" ${showTelemetry ? "checked" : ""}>
            <span>${escapeHtml(this._t(isPowerDevice ? "editor_power_telemetry_text" : isUpsDevice ? "editor_ups_telemetry_text" : "editor_telemetry_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t(isPowerDevice ? "editor_power_telemetry_hint" : isUpsDevice ? "editor_ups_telemetry_hint" : "editor_telemetry_toggle_hint"))}</div>
        </div>

        ${metricOption ? `
        <div class="field">
          <label class="checkbox-row">
            <input id="${metricOption}" type="checkbox" ${this._config?.[metricOption] === true ? "checked" : ""}>
            <span>${escapeHtml(this._t(`editor_${metricOption}_text`))}</span>
          </label>
        </div>` : ""}

        <div class="field">
          <label class="checkbox-row">
            <input id="confirm_restart_actions" type="checkbox" ${this._config?.confirm_restart_actions !== false ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_confirm_restart_actions_text"))}</span>
          </label>
        </div>

        ${isUpsDevice ? `<div class="field">
          <label>${escapeHtml(this._t("editor_ups_layout_label"))}</label>
          <select id="ups_layout">
            <option value="combined" ${upsLayout === "combined" ? "selected" : ""}>${escapeHtml(this._t("editor_ups_layout_combined"))}</option>
            <option value="front" ${upsLayout === "front" ? "selected" : ""}>${escapeHtml(this._t("front_panel"))}</option>
            <option value="back" ${upsLayout === "back" ? "selected" : ""}>${escapeHtml(this._t("back_panel"))}</option>
          </select>
          <div class="hint">${escapeHtml(this._t("editor_ups_layout_hint"))}</div>
        </div>` : ""}
        ${isOutletDevice ? `<div class="field">
          <label>${escapeHtml(this._t("editor_back_panel_toggle_label"))}</label>
          <label class="checkbox-row">
            <input id="show_back_panel" type="checkbox" ${showBackPanel ? "checked" : ""}>
            <span>${escapeHtml(this._t(isPowerDevice ? "editor_power_panel_text" : "editor_back_panel_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_back_panel_toggle_hint"))}</div>
        </div>
        <div class="field">
          <label>${escapeHtml(this._t("editor_dynamic_outlet_details_label"))}</label>
          <label class="checkbox-row">
            <input id="dynamic_outlet_details" type="checkbox" ${dynamicOutletDetails ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_dynamic_outlet_details_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_dynamic_outlet_details_hint"))}</div>
        </div>
        <div class="field">
          <label>${escapeHtml(this._t("editor_default_outlet_label"))}</label>
          <select id="default_outlet" ${dynamicOutletDetails ? "disabled" : ""}>
            <option value="">${escapeHtml(this._t("editor_default_outlet_first"))}</option>
            ${(this._deviceCtx?.outlet_entities || []).map((outlet) => `<option value="${outlet.index}" ${normalizeDefaultOutlet(this._config?.default_outlet) === outlet.index ? "selected" : ""}>${escapeHtml(outlet.label)}</option>`).join("")}
          </select>
          <div class="hint">${escapeHtml(this._t("editor_default_outlet_hint"))}</div>
        </div>
        <div class="field">
          <label class="checkbox-row">
            <input id="outlet_power_badges" type="checkbox" ${this._config?.outlet_power_badges === true ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_outlet_power_badges_text"))}</span>
          </label>
        </div>
        <div class="field">
          <label class="checkbox-row">
            <input id="confirm_outlet_off" type="checkbox" ${this._config?.confirm_outlet_off === true ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_confirm_outlet_off_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_confirm_outlet_off_hint"))}</div>
        </div>` : ""}

        ${isSwitchOrGateway ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_panel_toggle_label"))}</label>
          <label class="checkbox-row">
            <input id="show_panel_label" type="checkbox" ${this._config?.show_panel_label !== false ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_show_panel_label_text"))}</span>
          </label>
          <label class="checkbox-row">
            <input id="show_panel" type="checkbox" ${showPanel ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_panel_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_panel_toggle_hint"))}</div>
        </div>` : ""}

        ${(isSwitchOrGateway || supportsIntegratedPorts) && uplinkPortOptions.length ? `
        <div class="field">
          <details id="default_uplink_port_details" class="port-toggle-details" ${this._defaultUplinkPortExpanded ? "open" : ""}>
            <summary>${escapeHtml(this._t(defaultPortLabelKey))}</summary>
            <select id="default_uplink_port">
              <option value="" ${defaultUplinkPort ? "" : "selected"}>${escapeHtml(this._t("editor_default_uplink_port_legacy"))}</option>
              <option value="auto" ${defaultUplinkPort === "auto" ? "selected" : ""}>${escapeHtml(this._t(defaultPortAutoKey))}</option>
              ${uplinkPortOptions.map((slot) => `
                <option value="${escapeAttr(slot.key)}" ${defaultUplinkPort === slot.key ? "selected" : ""}>${escapeHtml(slotDropdownLabel(slot, (key) => this._t(key)))}</option>
              `).join("")}
            </select>
            <div class="hint">${escapeHtml(this._t(defaultPortHintKey))}</div>
          </details>
        </div>` : ""}

        ${(isUpsDevice || isSwitchOrGateway || supportsIntegratedPorts) ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_dynamic_port_details_label"))}${isUpsDevice ? " (LAN)" : ""}</label>
          <label class="checkbox-row">
            <input id="dynamic_port_details" type="checkbox" ${dynamicPortDetails ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_dynamic_port_details_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_dynamic_port_details_hint"))}</div>
        </div>` : ""}

        ${(isSwitchOrGateway || supportsIntegratedPorts) ? `
        <div class="field">
          <details id="port_led_blink_details" class="port-toggle-details" ${this._portLedBlinkExpanded ? "open" : ""}>
            <summary>${escapeHtml(this._t("editor_port_led_blink_label"))}</summary>
            <label class="checkbox-row">
              <input id="port_led_blink" type="checkbox" ${portLedBlink ? "checked" : ""}>
              <span>${escapeHtml(this._t("editor_port_led_blink_text"))}</span>
            </label>
            ${portLedBlink ? `
              ${[["rj45", portLedBlinkRj45, portLedBlinkRateRj45], ["sfp", portLedBlinkSfp, portLedBlinkRateSfp]].map(([media, enabled, rate]) => `
                <div class="nested-field">
                  <label class="checkbox-row">
                    <input id="port_led_blink_${media}" type="checkbox" ${enabled ? "checked" : ""}>
                    <span>${escapeHtml(this._t(`editor_port_led_blink_${media}_text`))}</span>
                  </label>
                  ${enabled ? `
                    <label for="port_led_blink_speed_${media}">${escapeHtml(this._t("editor_port_led_blink_speed_label"))}: <span id="port_led_blink_rate_${media}">${escapeHtml(rate)}×/s</span></label>
                    <input id="port_led_blink_speed_${media}" type="range" min="1" max="10" step="1" value="${escapeAttr(rate)}">
                  ` : ""}
                </div>
              `).join("")}
            ` : ""}
            <div class="hint">${escapeHtml(this._t("editor_port_led_blink_hint"))}</div>
          </details>
        </div>` : ""}

        ${(isSwitchDevice || supportsIntegratedPorts) ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_ports_per_row_label"))}</label>
          <input id="ports_per_row" type="text" inputmode="numeric" value="${escapeAttr(portsPerRow)}">
          <div class="hint">${escapeHtml(this._t("editor_ports_per_row_hint"))}</div>
        </div>` : ""}

        ${(isSwitchOrGateway || supportsIntegratedPorts) ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_port_size_label"))}: ${escapeHtml(portSize)}px</label>
          <input id="port_size" type="range" min="24" max="52" step="1" value="${escapeAttr(portSize)}">
          <div class="hint">${escapeHtml(this._t("editor_port_size_hint"))}</div>
        </div>` : ""}

        ${(isSwitchOrGateway || supportsIntegratedPorts) ? `
        <div class="field">
          <details id="trust_link_speed_ports_details" class="port-toggle-details" ${this._trustLinkSpeedPortsExpanded ? "open" : ""}>
            <summary>${escapeHtml(this._t("editor_trust_link_speed_ports_label"))}</summary>
            <div id="trust_link_speed_ports_list" class="port-toggle-list">
              ${selectableSpecialPorts
                .map((port) => `<button type="button" class="port-toggle ${selectedTrustedLinkSpeedPorts.includes(port) ? "selected" : ""}" data-port="${escapeAttr(port)}">${escapeHtml(this._t("port_label"))} ${escapeHtml(port)}</button>`)
                .join("")}
            </div>
            <div class="hint">${escapeHtml(this._t("editor_trust_link_speed_ports_hint"))}</div>
          </details>
        </div>` : ""}

        ${supportsLayoutSelection ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_device_layout_label"))}</label>
          <select id="device_layout">
            <option value="combined" ${deviceLayout === "combined" ? "selected" : ""}>${escapeHtml(this._t("editor_device_layout_combined"))}</option>
            <option value="network" ${deviceLayout === "network" ? "selected" : ""}>${escapeHtml(this._t("editor_device_layout_network"))}</option>
            <option value="ap" ${deviceLayout === "ap" ? "selected" : ""}>${escapeHtml(this._t("editor_device_layout_ap"))}</option>
          </select>
          <div class="hint">${escapeHtml(this._t("editor_device_layout_hint"))}</div>
        </div>` : ""}

        ${supportsApLayout ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_ap_compact_toggle_label"))}</label>
          <label class="checkbox-row">
            <input id="ap_compact_view" type="checkbox" ${apCompactView ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_ap_compact_toggle_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_ap_compact_toggle_hint"))}</div>
        </div>

        ${apCompactView ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_ap_compact_header_telemetry_label"))}</label>
          <label class="checkbox-row">
            <input id="ap_compact_show_header_telemetry" type="checkbox" ${apCompactShowHeaderTelemetry ? "checked" : ""} ${showTelemetry ? "" : "disabled"}>
            <span>${escapeHtml(this._t("editor_ap_compact_header_telemetry_text"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_ap_compact_header_telemetry_hint"))}</div>
        </div>` : ""}

        ${!apCompactView ? `
        <div class="field">
          <label>${escapeHtml(this._t("editor_ap_scale_label"))}: ${escapeHtml(apScale)}%</label>
          <input id="ap_scale" type="range" min="25" max="140" step="1" value="${escapeAttr(apScale)}">
          <div class="hint">${escapeHtml(this._t("editor_ap_scale_hint"))}</div>
        </div>` : ""}` : ""}

        ${isSwitchOrGateway ? `
        <div class="field">
          <label class="checkbox-row">
            <input id="edit_special_ports" type="checkbox" ${editSpecialPorts ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_edit_special_ports_toggle"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_edit_special_ports_toggle_hint"))}</div>
        </div>

        ${editSpecialPorts ? `
        ${this._gatewayControlsHTML(true)}

        <div class="field">
          <label>${escapeHtml(this._t("editor_custom_special_ports_label"))}</label>
          <div id="special_ports_list" class="port-toggle-list">
            ${selectableSpecialPorts
              .map((port) => `<button type="button" class="port-toggle ${selectedSpecialPorts.includes(port) ? "selected" : ""}" data-port="${escapeAttr(port)}">${escapeHtml(this._t("port_label"))} ${escapeHtml(port)}</button>`)
              .join("")}
          </div>
          <div class="hint">${escapeHtml(this._t("editor_custom_special_ports_hint"))}</div>
        </div>` : ""}

        <div class="field">
          <label class="checkbox-row">
            <input id="force_sequential_ports" type="checkbox" ${forceSequentialPorts ? "checked" : ""}>
            <span>${escapeHtml(this._t("editor_force_sequential_ports_label"))}</span>
          </label>
          <div class="hint">${escapeHtml(this._t("editor_force_sequential_ports_hint"))}</div>
        </div>
        ` : ""}

        <div class="field">
          <button type="button" class="nav-btn" id="open_color_editor">${escapeHtml(this._t("editor_colors_open"))}</button>
          <div class="hint">${escapeHtml(this._t("editor_colors_open_hint"))}</div>
        </div>

        <div id="warning_slot">${this._warningHTML()}${this._unavailableTelemetryHTML()}${this._upsDiagnosticsHTML()}</div>
        </div>

        <div class="color-step ${colorStepOpen ? "" : "hidden"}">
          <div class="step-header">
            <button type="button" class="nav-btn secondary" id="back_from_color_editor">← ${escapeHtml(this._t("editor_colors_back"))}</button>
            <button type="button" class="nav-btn danger" id="reset_all_colors">${escapeHtml(this._t("editor_colors_reset_all"))}</button>
          </div>
          <div class="field">
            <label for="font_scale">${escapeHtml(this._t("editor_font_scale"))} · <output for="font_scale">${fontScale}%</output></label>
            <input id="font_scale" type="range" min="80" max="200" step="5" value="${fontScale}">
            <button type="button" class="nav-btn secondary" id="reset_font_scale">${escapeHtml(this._t("editor_reset_font_scale"))} (100%)</button>
            <label class="checkbox-row">
              <input id="use_theme_font" type="checkbox" ${this._draftThemeFont ? "checked" : ""}>
              <span>${escapeHtml(this._t("editor_use_theme_font"))}</span>
            </label>
          </div>
          <div class="hint">${escapeHtml(this._t("editor_colors_step_hint"))}</div>
          <div class="field opacity-field">
            <label>${escapeHtml(this._t("editor_bg_opacity_label"))}: ${escapeHtml(backgroundOpacity)}%</label>
            <input
              id="background_opacity"
              type="range"
              min="0"
              max="100"
              step="1"
              value="${escapeAttr(backgroundOpacity)}"
            >
            <div class="hint">${escapeHtml(this._t("editor_bg_opacity_hint"))}</div>
          </div>
          <div class="field">
            <label>${escapeHtml(this._t("editor_color_slot_background"))}</label>
            <button type="button" class="color-slot-btn" data-slot="background_color">
              <span class="swatch" style="background:${escapeAttr(this._draftColors.background_color || "var(--card-background-color)")}"></span>
              <span>${escapeHtml(this._draftColors.background_color || this._t("editor_colors_default_value"))}</span>
            </button>
          </div>
          <div class="field">
            <label class="checkbox-row">
              <input id="button_theme_style" type="checkbox" ${buttonThemeStyle ? "checked" : ""}>
              <span>${escapeHtml(this._t("editor_button_theme_style_label"))}</span>
            </label>
            <div class="hint">${escapeHtml(this._t("editor_button_theme_style_hint"))}</div>
          </div>
          <div class="field ${buttonThemeStyle ? "disabled-field" : ""}">
            <label class="checkbox-row">
              <input id="button_default_color" type="checkbox" ${buttonDefaultColor ? "checked" : ""} ${buttonThemeStyle ? "disabled" : ""}>
              <span>${escapeHtml(this._t("editor_button_default_color_label"))}</span>
            </label>
            <div class="hint">${escapeHtml(this._t("editor_button_default_color_hint"))}</div>
          </div>
          <div class="color-grid">
            ${visibleColorSlots.filter((slot) => slot.key !== "background_color").map((slot) => {
              const disabled = (slot.key === "ap_led_color" && apLedColorDisabled) || (slot.key.startsWith("button_") && !buttonCustomActive);
              return `
              <button type="button" class="color-slot-btn ${disabled ? "disabled" : ""}" data-slot="${escapeAttr(slot.key)}" ${disabled ? "disabled" : ""}>
                <span>${escapeHtml(colorSlotLabel((k) => this._t(k), slot.key))}</span>
                <span class="swatch" style="background:${escapeAttr(this._draftColors[slot.key] || slot.fallback)}"></span>
              </button>
              ${disabled ? `<span class="hint">${escapeHtml(this._t("editor_ap_led_color_disabled_hint"))}</span>` : ""}
            `;
            }).join("")}
          </div>
          <div class="step-footer">
            <button type="button" class="nav-btn" id="apply_color_editor">${escapeHtml(this._t("editor_colors_apply"))}</button>
          </div>
          ${activeColorSlot ? `
            <div class="color-modal-backdrop" id="close_color_dialog"></div>
            <div class="color-modal">
              <div class="section-title">${escapeHtml(colorSlotLabel((k) => this._t(k), activeColorSlot.key))}</div>
              <input id="color_picker_hex" type="color" value="${escapeAttr(activePickerHex)}">
              <input id="color_picker_raw" type="text" value="${escapeAttr(activeRawColorValue)}">
              <div class="step-header">
                <button type="button" class="nav-btn secondary" id="reset_color_slot">${escapeHtml(this._t("editor_colors_reset_slot"))}</button>
                <button type="button" class="nav-btn" id="close_color_picker">${escapeHtml(this._t("editor_colors_done"))}</button>
              </div>
            </div>
          ` : ""}
        </div>
      </div>
    `;

    this.shadowRoot.getElementById("device_id")
      ?.addEventListener("change", (ev) => this._onDeviceChange(ev));

    this.shadowRoot.getElementById("show_name")
      ?.addEventListener("change", (ev) => this._onShowNameChange(ev));
    for (const key of ["show_header", "show_header_button", "show_panel_label", "confirm_restart_actions"]) {
      this.shadowRoot.getElementById(key)
        ?.addEventListener("change", (ev) => this._emitConfig({ [key]: ev.target.checked ? undefined : false }));
    }
    if (metricOption) {
      this.shadowRoot.getElementById(metricOption)
        ?.addEventListener("change", (ev) => this._emitConfig({ [metricOption]: ev.target.checked }));
    }
    this.shadowRoot.getElementById("show_telemetry")
      ?.addEventListener("change", (ev) => this._onShowTelemetryChange(ev));
    this.shadowRoot.getElementById("show_panel")
      ?.addEventListener("change", (ev) => this._onShowPanelChange(ev));
    this.shadowRoot.getElementById("show_back_panel")
      ?.addEventListener("change", (ev) => this._onShowBackPanelChange(ev));
    this.shadowRoot.getElementById("dynamic_port_details")
      ?.addEventListener("change", (ev) => this._onDynamicPortDetailsChange(ev, isUpsDevice));
    this.shadowRoot.getElementById("dynamic_outlet_details")
      ?.addEventListener("change", (ev) => this._onDynamicOutletDetailsChange(ev));
    this.shadowRoot.getElementById("default_outlet")
      ?.addEventListener("change", (ev) => this._emitConfig({ default_outlet: ev.target.value || undefined }));
    this.shadowRoot.getElementById("outlet_power_badges")
      ?.addEventListener("change", (ev) => this._emitConfig({ outlet_power_badges: ev.target.checked ? true : undefined }));
    this.shadowRoot.getElementById("confirm_outlet_off")
      ?.addEventListener("change", (ev) => this._emitConfig({ confirm_outlet_off: ev.target.checked ? true : undefined }));
    this.shadowRoot.getElementById("default_uplink_port")
      ?.addEventListener("change", (ev) => this._emitConfig({
        default_uplink_port: ev.target.value || undefined,
      }));
    this.shadowRoot.getElementById("default_uplink_port_details")
      ?.addEventListener("toggle", (ev) => {
        this._defaultUplinkPortExpanded = ev.target.open;
      });
    this.shadowRoot.getElementById("port_led_blink")
      ?.addEventListener("change", (ev) => this._onPortLedBlinkChange(ev));
    for (const media of ["rj45", "sfp"]) {
      this.shadowRoot.getElementById(`port_led_blink_${media}`)
        ?.addEventListener("change", (ev) => this._onPortLedBlinkMediaChange(media, ev.target.checked));
      const speedSlider = this.shadowRoot.getElementById(`port_led_blink_speed_${media}`);
      speedSlider?.addEventListener("input", (ev) => {
        const value = this.shadowRoot.getElementById(`port_led_blink_rate_${media}`);
        if (value) value.textContent = `${ev.target.value}×/s`;
      });
      speedSlider?.addEventListener("change", (ev) => this._emitConfig({
        [`port_led_blink_speed_${media}`]: portLedBlinkSpeedFromRate(ev.target.value),
      }));
    }
    this.shadowRoot.getElementById("port_led_blink_details")
      ?.addEventListener("toggle", (ev) => {
        this._portLedBlinkExpanded = ev.target.open;
      });

    this.shadowRoot.getElementById("name")
      ?.addEventListener("input", (ev) => this._onNameInput(ev));
    this.shadowRoot.getElementById("ports_per_row")
      ?.addEventListener("input", (ev) => this._onPortsPerRowChange(ev));
    this.shadowRoot.getElementById("force_sequential_ports")
      ?.addEventListener("change", (ev) => this._onForceSequentialPortsChange(ev));
    this.shadowRoot.getElementById("port_size")
      ?.addEventListener("change", (ev) => this._onPortSizeInput(ev));
    const fontSlider = this.shadowRoot.getElementById("font_scale");
    fontSlider?.addEventListener("input", () => {
      this.shadowRoot.querySelector('output[for="font_scale"]').textContent = `${fontSlider.value}%`;
    });
    fontSlider?.addEventListener("change", () => {
      this._draftFontScale = normalizeFontScale(fontSlider.value);
      this._emitDraftPreviewConfig();
    });
    this.shadowRoot.getElementById("reset_font_scale")?.addEventListener("click", () => {
      this._draftFontScale = 100;
      this._emitDraftPreviewConfig();
      this._render();
    });
    this.shadowRoot.getElementById("use_theme_font")
      ?.addEventListener("change", (ev) => {
        this._draftThemeFont = ev.target.checked;
        this._emitDraftPreviewConfig();
      });
    this.shadowRoot.getElementById("ap_scale")
      ?.addEventListener("change", (ev) => this._onApScaleInput(ev));
    this.shadowRoot.getElementById("device_layout")
      ?.addEventListener("change", (ev) => this._emitConfig({
        device_layout: ev.target.value === "combined" ? undefined : ev.target.value,
        integrated_ports: undefined,
      }));
    this.shadowRoot.getElementById("ups_layout")
      ?.addEventListener("change", (ev) => this._emitConfig({
        ups_layout: ev.target.value === "combined" ? undefined : ev.target.value,
      }));
    this.shadowRoot.getElementById("ap_compact_view")
      ?.addEventListener("change", (ev) => this._onApCompactViewChange(ev));
    this.shadowRoot.getElementById("ap_compact_show_header_telemetry")
      ?.addEventListener("change", (ev) => this._onApCompactHeaderTelemetryChange(ev));

    this.shadowRoot.getElementById("background_opacity")
      ?.addEventListener("change", (ev) => this._onBackgroundOpacityInput(ev));
    this.shadowRoot.getElementById("button_theme_style")
      ?.addEventListener("change", (ev) => this._onButtonThemeStyleChange(ev));
    this.shadowRoot.getElementById("button_default_color")
      ?.addEventListener("change", (ev) => this._onButtonDefaultColorChange(ev));

    this.shadowRoot.getElementById("wan_port")
      ?.addEventListener("change", (ev) => this._onWanPortChange(ev));

    this.shadowRoot.getElementById("wan2_port")
      ?.addEventListener("change", (ev) => this._onWan2PortChange(ev));
    this.shadowRoot.getElementById("edit_special_ports")
      ?.addEventListener("change", (ev) => this._onEditSpecialPortsChange(ev));
    this.shadowRoot.getElementById("special_ports_list")
      ?.addEventListener("click", (ev) => this._onSpecialPortToggle(ev));
    this.shadowRoot.getElementById("trust_link_speed_ports_list")
      ?.addEventListener("click", (ev) => this._onTrustLinkSpeedPortToggle(ev));
    this.shadowRoot.getElementById("trust_link_speed_ports_details")
      ?.addEventListener("toggle", (ev) => {
        this._trustLinkSpeedPortsExpanded = ev.target.open;
      });

    this.shadowRoot.getElementById("open_color_editor")
      ?.addEventListener("click", () => this._onOpenColorStep());
    this.shadowRoot.getElementById("back_from_color_editor")
      ?.addEventListener("click", () => this._onBackFromColorStep());
    this.shadowRoot.getElementById("reset_all_colors")
      ?.addEventListener("click", () => this._onResetAllColors());
    this.shadowRoot.getElementById("apply_color_editor")
      ?.addEventListener("click", () => this._onApplyDraftColors());
    this.shadowRoot.querySelectorAll(".color-slot-btn")
      .forEach((btn) => btn.addEventListener("click", (ev) => this._onOpenColorDialog(ev)));
    this.shadowRoot.getElementById("close_color_dialog")
      ?.addEventListener("click", () => this._onCloseColorDialog());
    this.shadowRoot.getElementById("close_color_picker")
      ?.addEventListener("click", () => this._onCloseColorDialog());
    this.shadowRoot.getElementById("color_picker_hex")
      ?.addEventListener("change", (ev) => this._onDraftColorHexInput(ev));
    this.shadowRoot.getElementById("color_picker_raw")
      ?.addEventListener("change", (ev) => this._onDraftColorRawInput(ev));
    this.shadowRoot.getElementById("reset_color_slot")
      ?.addEventListener("click", () => this._onResetSlotColor());

    this._restoreFocusState(focusState);
  }

  _patchWarning() {
    if (!this._rendered || !this.shadowRoot) return;
    const slot = this.shadowRoot.getElementById("warning_slot");
    if (!slot) return;
    slot.innerHTML = `${this._warningHTML()}${this._unavailableTelemetryHTML()}${this._upsDiagnosticsHTML()}`;
  }

  _patchFields() {
    if (!this._rendered || !this.shadowRoot) return;
    this._render();
  }
}

if (!customElements.get("unifi-device-card-editor")) {
  customElements.define("unifi-device-card-editor", UnifiDeviceCardEditor);
}
