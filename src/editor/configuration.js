import {
  clampApScale,
  clampOpacity,
  clampPortSize,
  normalizeFontScale,
  normalizePortLedBlinkSpeed,
  normalizePositivePortNumbers,
  normalizeUpsLayout,
} from "../helpers/configuration.js";
import { normalizeDefaultOutlet } from "../ups.js";
import { COLOR_SLOTS } from "./colors.js";
import {
  normalizePortsPerRow,
  collectDefaultSpecialPorts,
  hasExplicitSpecialPorts,
} from "./ports.js";

export function mergeEditorConfig(config, partial, layout) {
  const next = { ...config, ...partial };
  // Manual link-speed sensors can also select PoE controls on the previous device.
  if (config?.device_id && next.device_id !== config.device_id) {
    for (const key of Object.keys(next)) {
      if (/^port_\d+$/i.test(key)) delete next[key];
    }
  }
  const hadExplicitSpecialPorts = hasExplicitSpecialPorts(config);
  const hasIncomingSpecialPorts = hasExplicitSpecialPorts(partial);
  const keepExplicitSpecialPorts = hasIncomingSpecialPorts || hadExplicitSpecialPorts;

  if (!next.name) delete next.name;
  if (!next.background_color) delete next.background_color;
  if (next.button_theme_style !== false) delete next.button_theme_style;
  const customButtons = next.button_theme_style === false && next.button_default_color === false;
  if (!customButtons) delete next.button_default_color;
  for (const { key } of COLOR_SLOTS) {
    if (!next[key] || (!customButtons && key.startsWith("button_"))) delete next[key];
  }
  next.background_opacity = clampOpacity(next.background_opacity);
  if (next.background_opacity === 100) delete next.background_opacity;
  if (!next.wan_port || next.wan_port === "auto") delete next.wan_port;
  if (!next.wan2_port || next.wan2_port === "auto") delete next.wan2_port;
  const hasManualWanSelection = !!next.wan_port || !!next.wan2_port;
  if (hasManualWanSelection) next.edit_special_ports = true;
  next.custom_special_ports = normalizePositivePortNumbers(next.custom_special_ports);
  if (!next.custom_special_ports.length) delete next.custom_special_ports;
  next.trust_link_speed_ports = normalizePositivePortNumbers(next.trust_link_speed_ports);
  if (!next.trust_link_speed_ports.length) delete next.trust_link_speed_ports;
  next.special_ports = normalizePositivePortNumbers(next.special_ports);
  if (
    !next.special_ports.length &&
    next.edit_special_ports === true &&
    !keepExplicitSpecialPorts
  ) {
    next.special_ports = collectDefaultSpecialPorts(layout);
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
  return next;
}
