import { previewSelectionId } from "./model-registry.js";
import {
  clampApScale,
  clampOpacity,
  clampPortSize,
  isDynamicOutletDetailsEnabled,
  isOutletDeviceType,
  normalizeFontScale,
  normalizePositivePortNumbers,
} from "./helpers/configuration.js";
import { loadDeviceContext } from "./helpers/device-context.js";
import { loadUnifiDevices } from "./helpers/devices.js";
import { getRelevantEntityWarningsForDevice } from "./helpers/entity-warnings.js";
import { t } from "./translations.js";
import {
  COLOR_SLOTS,
  COLOR_SLOT_BY_KEY,
  parseColorWithAlpha,
  normalizeHexColor,
} from "./editor/colors.js";
import {
  roleSelectionsConflict,
  normalizePortsPerRow,
  collectDefaultSpecialPorts,
  hasExplicitSpecialPorts,
  resolveSelectedSpecialPorts,
} from "./editor/ports.js";
import { mergeEditorConfig } from "./editor/configuration.js";
import { unavailableTelemetryHTML, warningHTML, upsDiagnosticsHTML } from "./editor/diagnostics.js";
import { renderEditorForm } from "./editor/form.js";
import { bindEditorEvents } from "./editor/events.js";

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
    this._dispatchConfig(mergeEditorConfig(this._config, partial, this._deviceCtx?.layout));
  }

  _emitDraftPreviewConfig() {
    const base = { ...(this._colorStepBaseConfig || this._config || {}) };
    this._dispatchConfig({ ...base, ...this._appearanceDraft() });
  }

  _onDeviceChange(ev) {
    const deviceId = ev.target.value || "";
    const nextDevice = this._devices.find((d) => d.id === deviceId) || null;
    const prevDevice = this._devices.find((d) => d.id === previewSelectionId(this._config?.device_id)) || null;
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
    const current = normalizePositivePortNumbers(this._config?.special_ports);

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
      special_ports: normalizePositivePortNumbers(next),
    });
  }

  _onTrustLinkSpeedPortToggle(ev) {
    const button = ev.target?.closest?.("[data-port]");
    if (!button) return;

    const port = Number(button.dataset.port);
    if (!Number.isInteger(port) || port < 1) return;

    const current = normalizePositivePortNumbers(this._config?.trust_link_speed_ports);
    const next = current.includes(port)
      ? current.filter((entry) => entry !== port)
      : [...current, port];
    this._emitConfig({ trust_link_speed_ports: next });
  }
  _warningHTML() {
    return warningHTML(this);
  }

  _unavailableTelemetryHTML() {
    return unavailableTelemetryHTML(this);
  }

  _upsDiagnosticsHTML() {
    return upsDiagnosticsHTML(this);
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

    const deviceValue = previewSelectionId(this._config?.device_id) || "";
    const selectedDevice = this._devices.find((d) => d.id === deviceValue) || null;
    const selectedType = this._deviceCtx?.type || selectedDevice?.type || null;
    const isApDevice = selectedType === "access_point";
    const metricOption = isApDevice ? "show_uplink_metrics" : selectedType === "gateway" ? "show_speedtest" : null;
    const isUpsDevice = selectedType === "ups";
    const context = { deviceValue, selectedType, metricOption, isUpsDevice };
    this.shadowRoot.innerHTML = renderEditorForm(this, context);
    bindEditorEvents(this, context);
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
