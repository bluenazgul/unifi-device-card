import { normalizeFontScale } from "../helpers/configuration.js";
import { portLedBlinkSpeedFromRate } from "./ports.js";

export function bindEditorEvents(editor, { metricOption, isUpsDevice }) {
  const root = editor.shadowRoot;
  root.getElementById("device_id")
    ?.addEventListener("change", (ev) => editor._onDeviceChange(ev));

  root.getElementById("show_name")
    ?.addEventListener("change", (ev) => editor._onShowNameChange(ev));
  for (const key of ["show_header", "show_header_button", "show_panel_label", "confirm_restart_actions"]) {
    root.getElementById(key)
      ?.addEventListener("change", (ev) => editor._emitConfig({ [key]: ev.target.checked ? undefined : false }));
  }
  if (metricOption) {
    root.getElementById(metricOption)
      ?.addEventListener("change", (ev) => editor._emitConfig({ [metricOption]: ev.target.checked }));
  }
  root.getElementById("show_telemetry")
    ?.addEventListener("change", (ev) => editor._onShowTelemetryChange(ev));
  root.getElementById("show_panel")
    ?.addEventListener("change", (ev) => editor._onShowPanelChange(ev));
  root.getElementById("show_back_panel")
    ?.addEventListener("change", (ev) => editor._onShowBackPanelChange(ev));
  root.getElementById("dynamic_port_details")
    ?.addEventListener("change", (ev) => editor._onDynamicPortDetailsChange(ev, isUpsDevice));
  root.getElementById("dynamic_outlet_details")
    ?.addEventListener("change", (ev) => editor._onDynamicOutletDetailsChange(ev));
  root.getElementById("default_outlet")
    ?.addEventListener("change", (ev) => editor._emitConfig({ default_outlet: ev.target.value || undefined }));
  root.getElementById("outlet_power_badges")
    ?.addEventListener("change", (ev) => editor._emitConfig({ outlet_power_badges: ev.target.checked ? true : undefined }));
  root.getElementById("confirm_outlet_off")
    ?.addEventListener("change", (ev) => editor._emitConfig({ confirm_outlet_off: ev.target.checked ? true : undefined }));
  root.getElementById("default_uplink_port")
    ?.addEventListener("change", (ev) => editor._emitConfig({
      default_uplink_port: ev.target.value || undefined,
    }));
  root.getElementById("default_uplink_port_details")
    ?.addEventListener("toggle", (ev) => {
      editor._defaultUplinkPortExpanded = ev.target.open;
    });
  root.getElementById("port_led_blink")
    ?.addEventListener("change", (ev) => editor._onPortLedBlinkChange(ev));
  for (const media of ["rj45", "sfp"]) {
    root.getElementById(`port_led_blink_${media}`)
      ?.addEventListener("change", (ev) => editor._onPortLedBlinkMediaChange(media, ev.target.checked));
    const speedSlider = root.getElementById(`port_led_blink_speed_${media}`);
    speedSlider?.addEventListener("input", (ev) => {
      const value = root.getElementById(`port_led_blink_rate_${media}`);
      if (value) value.textContent = `${ev.target.value}×/s`;
    });
    speedSlider?.addEventListener("change", (ev) => editor._emitConfig({
      [`port_led_blink_speed_${media}`]: portLedBlinkSpeedFromRate(ev.target.value),
    }));
  }
  root.getElementById("port_led_blink_details")
    ?.addEventListener("toggle", (ev) => {
      editor._portLedBlinkExpanded = ev.target.open;
    });

  root.getElementById("name")
    ?.addEventListener("input", (ev) => editor._onNameInput(ev));
  root.getElementById("ports_per_row")
    ?.addEventListener("input", (ev) => editor._onPortsPerRowChange(ev));
  root.getElementById("force_sequential_ports")
    ?.addEventListener("change", (ev) => editor._onForceSequentialPortsChange(ev));
  root.getElementById("port_size")
    ?.addEventListener("change", (ev) => editor._onPortSizeInput(ev));
  const fontSlider = root.getElementById("font_scale");
  fontSlider?.addEventListener("input", () => {
    root.querySelector('output[for="font_scale"]').textContent = `${fontSlider.value}%`;
  });
  fontSlider?.addEventListener("change", () => {
    editor._draftFontScale = normalizeFontScale(fontSlider.value);
    editor._emitDraftPreviewConfig();
  });
  root.getElementById("reset_font_scale")?.addEventListener("click", () => {
    editor._draftFontScale = 100;
    editor._emitDraftPreviewConfig();
    editor._render();
  });
  root.getElementById("use_theme_font")
    ?.addEventListener("change", (ev) => {
      editor._draftThemeFont = ev.target.checked;
      editor._emitDraftPreviewConfig();
    });
  root.getElementById("ap_scale")
    ?.addEventListener("change", (ev) => editor._onApScaleInput(ev));
  root.getElementById("device_layout")
    ?.addEventListener("change", (ev) => editor._emitConfig({
      device_layout: ev.target.value === "combined" ? undefined : ev.target.value,
      integrated_ports: undefined,
    }));
  root.getElementById("ups_layout")
    ?.addEventListener("change", (ev) => editor._emitConfig({
      ups_layout: ev.target.value === "combined" ? undefined : ev.target.value,
    }));
  root.getElementById("ap_compact_view")
    ?.addEventListener("change", (ev) => editor._onApCompactViewChange(ev));
  root.getElementById("ap_compact_show_header_telemetry")
    ?.addEventListener("change", (ev) => editor._onApCompactHeaderTelemetryChange(ev));

  root.getElementById("background_opacity")
    ?.addEventListener("change", (ev) => editor._onBackgroundOpacityInput(ev));
  root.getElementById("button_theme_style")
    ?.addEventListener("change", (ev) => editor._onButtonThemeStyleChange(ev));
  root.getElementById("button_default_color")
    ?.addEventListener("change", (ev) => editor._onButtonDefaultColorChange(ev));

  root.getElementById("wan_port")
    ?.addEventListener("change", (ev) => editor._onWanPortChange(ev));

  root.getElementById("wan2_port")
    ?.addEventListener("change", (ev) => editor._onWan2PortChange(ev));
  root.getElementById("edit_special_ports")
    ?.addEventListener("change", (ev) => editor._onEditSpecialPortsChange(ev));
  root.getElementById("special_ports_list")
    ?.addEventListener("click", (ev) => editor._onSpecialPortToggle(ev));
  root.getElementById("trust_link_speed_ports_list")
    ?.addEventListener("click", (ev) => editor._onTrustLinkSpeedPortToggle(ev));
  root.getElementById("trust_link_speed_ports_details")
    ?.addEventListener("toggle", (ev) => {
      editor._trustLinkSpeedPortsExpanded = ev.target.open;
    });

  root.getElementById("open_color_editor")
    ?.addEventListener("click", () => editor._onOpenColorStep());
  root.getElementById("back_from_color_editor")
    ?.addEventListener("click", () => editor._onBackFromColorStep());
  root.getElementById("reset_all_colors")
    ?.addEventListener("click", () => editor._onResetAllColors());
  root.getElementById("apply_color_editor")
    ?.addEventListener("click", () => editor._onApplyDraftColors());
  root.querySelectorAll(".color-slot-btn")
    .forEach((btn) => btn.addEventListener("click", (ev) => editor._onOpenColorDialog(ev)));
  root.getElementById("close_color_dialog")
    ?.addEventListener("click", () => editor._onCloseColorDialog());
  root.getElementById("close_color_picker")
    ?.addEventListener("click", () => editor._onCloseColorDialog());
  root.getElementById("color_picker_hex")
    ?.addEventListener("change", (ev) => editor._onDraftColorHexInput(ev));
  root.getElementById("color_picker_raw")
    ?.addEventListener("change", (ev) => editor._onDraftColorRawInput(ev));
  root.getElementById("reset_color_slot")
    ?.addEventListener("click", () => editor._onResetSlotColor());
}
