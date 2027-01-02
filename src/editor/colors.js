export const COLOR_SLOTS = [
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

export const COLOR_SLOT_BY_KEY = Object.fromEntries(COLOR_SLOTS.map((slot) => [slot.key, slot]));

export function colorSlotLabel(tFn, key) {
  const slot = COLOR_SLOT_BY_KEY[key];
  if (!slot) return key;
  return tFn(`editor_color_slot_${slot.token}`);
}

export function parseColorWithAlpha(raw) {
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

export function normalizeHexColor(value) {
  const hex = String(value || "").trim().toLowerCase();
  if (!/^#([\da-f]{3}|[\da-f]{6})$/i.test(hex)) return null;
  if (hex.length === 7) return hex;
  const [r, g, b] = hex.slice(1).split("");
  return `#${r}${r}${g}${g}${b}${b}`;
}
