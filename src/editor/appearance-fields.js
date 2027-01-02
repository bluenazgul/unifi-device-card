import { escapeHtml, escapeAttr } from "./html.js";
import { COLOR_SLOTS, COLOR_SLOT_BY_KEY, colorSlotLabel } from "./colors.js";

export function renderAppearanceFields(editor, isApDevice, colorStepOpen) {
  const backgroundOpacity = editor._draftOpacity ?? 100;
  const activeColorSlot = COLOR_SLOT_BY_KEY[editor._activeColorSlot] || null;
  const activeRawColorValue = activeColorSlot
    ? (editor._draftColors[activeColorSlot.key] || activeColorSlot.fallback || "")
    : "";
  const activePickerHex = editor._resolveSlotPickerHex(activeColorSlot);
  const fontScale = editor._draftFontScale ?? 100;
  const apLedColorDisabled = isApDevice && editor._apHasRgbLedControl();
  const buttonThemeStyle = editor._draftButtonThemeStyle !== false;
  const buttonDefaultColor = editor._draftButtonDefaultColor !== false;
  const buttonCustomActive = !buttonThemeStyle && !buttonDefaultColor;
  const visibleColorSlots = COLOR_SLOTS.filter((slot) => {
    if (slot.key === "background_color") return true;
    if (isApDevice) {
      return !["port_label_color", "special_port_label_color"].includes(slot.key);
    }
    return slot.key !== "ap_led_color";
  });

  return `<div class="color-step ${colorStepOpen ? "" : "hidden"}">
          <div class="step-header">
            <button type="button" class="nav-btn secondary" id="back_from_color_editor">← ${escapeHtml(editor._t("editor_colors_back"))}</button>
            <button type="button" class="nav-btn danger" id="reset_all_colors">${escapeHtml(editor._t("editor_colors_reset_all"))}</button>
          </div>
          <div class="field">
            <label for="font_scale">${escapeHtml(editor._t("editor_font_scale"))} · <output for="font_scale">${fontScale}%</output></label>
            <input id="font_scale" type="range" min="80" max="200" step="5" value="${fontScale}">
            <button type="button" class="nav-btn secondary" id="reset_font_scale">${escapeHtml(editor._t("editor_reset_font_scale"))} (100%)</button>
            <label class="checkbox-row">
              <input id="use_theme_font" type="checkbox" ${editor._draftThemeFont ? "checked" : ""}>
              <span>${escapeHtml(editor._t("editor_use_theme_font"))}</span>
            </label>
          </div>
          <div class="hint">${escapeHtml(editor._t("editor_colors_step_hint"))}</div>
          <div class="field opacity-field">
            <label>${escapeHtml(editor._t("editor_bg_opacity_label"))}: ${escapeHtml(backgroundOpacity)}%</label>
            <input
              id="background_opacity"
              type="range"
              min="0"
              max="100"
              step="1"
              value="${escapeAttr(backgroundOpacity)}"
            >
            <div class="hint">${escapeHtml(editor._t("editor_bg_opacity_hint"))}</div>
          </div>
          <div class="field">
            <label>${escapeHtml(editor._t("editor_color_slot_background"))}</label>
            <button type="button" class="color-slot-btn" data-slot="background_color">
              <span class="swatch" style="background:${escapeAttr(editor._draftColors.background_color || "var(--card-background-color)")}"></span>
              <span>${escapeHtml(editor._draftColors.background_color || editor._t("editor_colors_default_value"))}</span>
            </button>
          </div>
          <div class="field">
            <label class="checkbox-row">
              <input id="button_theme_style" type="checkbox" ${buttonThemeStyle ? "checked" : ""}>
              <span>${escapeHtml(editor._t("editor_button_theme_style_label"))}</span>
            </label>
            <div class="hint">${escapeHtml(editor._t("editor_button_theme_style_hint"))}</div>
          </div>
          <div class="field ${buttonThemeStyle ? "disabled-field" : ""}">
            <label class="checkbox-row">
              <input id="button_default_color" type="checkbox" ${buttonDefaultColor ? "checked" : ""} ${buttonThemeStyle ? "disabled" : ""}>
              <span>${escapeHtml(editor._t("editor_button_default_color_label"))}</span>
            </label>
            <div class="hint">${escapeHtml(editor._t("editor_button_default_color_hint"))}</div>
          </div>
          <div class="color-grid">
            ${visibleColorSlots.filter((slot) => slot.key !== "background_color").map((slot) => {
              const disabled = (slot.key === "ap_led_color" && apLedColorDisabled) || (slot.key.startsWith("button_") && !buttonCustomActive);
              return `
              <button type="button" class="color-slot-btn ${disabled ? "disabled" : ""}" data-slot="${escapeAttr(slot.key)}" ${disabled ? "disabled" : ""}>
                <span>${escapeHtml(colorSlotLabel((k) => editor._t(k), slot.key))}</span>
                <span class="swatch" style="background:${escapeAttr(editor._draftColors[slot.key] || slot.fallback)}"></span>
              </button>
              ${disabled ? `<span class="hint">${escapeHtml(editor._t("editor_ap_led_color_disabled_hint"))}</span>` : ""}
            `;
            }).join("")}
          </div>
          <div class="step-footer">
            <button type="button" class="nav-btn" id="apply_color_editor">${escapeHtml(editor._t("editor_colors_apply"))}</button>
          </div>
          ${activeColorSlot ? `
            <div class="color-modal-backdrop" id="close_color_dialog"></div>
            <div class="color-modal">
              <div class="section-title">${escapeHtml(colorSlotLabel((k) => editor._t(k), activeColorSlot.key))}</div>
              <input id="color_picker_hex" type="color" value="${escapeAttr(activePickerHex)}">
              <input id="color_picker_raw" type="text" value="${escapeAttr(activeRawColorValue)}">
              <div class="step-header">
                <button type="button" class="nav-btn secondary" id="reset_color_slot">${escapeHtml(editor._t("editor_colors_reset_slot"))}</button>
                <button type="button" class="nav-btn" id="close_color_picker">${escapeHtml(editor._t("editor_colors_done"))}</button>
              </div>
            </div>
          ` : ""}
        </div>`;
}
