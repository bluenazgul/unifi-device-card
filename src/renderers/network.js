function positionSpecials(allSpecials, rowCount, reverseFrontpanel) {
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
    const index = reverseFrontpanel ? rowCount - 1 - row : row;
    // Repacking (force_sequential_ports, narrow cards) can leave fewer rows
    // than the model declares. A slot that names a missing row joins the
    // leading row instead of disappearing with it.
    if (index < 0 || index >= rowCount) {
      topSpecials.push(slot);
      continue;
    }
    if (!sideSpecials.has(index)) sideSpecials.set(index, []);
    sideSpecials.get(index).push(slot);
  }
  return { topSpecials, sideSpecials };
}

// Switches, gateways and hybrid devices in network mode share the same port panel.
export function renderNetwork(card, ctx) {
  const slotData = card._buildSlotData(ctx);
  const { specials: allSpecials, numbered: normalizedNumbered } = card._applySpecialPortSelection(
    slotData.specials,
    slotData.numbered
  );

  const allSlots = [...allSpecials, ...normalizedNumbered];
  const selected = allSlots.find((p) => p.key === card._selectedKey)
    || (card._config?.dynamic_port_details === true ? null : allSlots[0])
    || null;
  const connected = card._connectedCount(allSlots);
  const layoutTheme = ctx?.layout?.theme;
  const theme = card._safeClassToken(layoutTheme || "dark", "dark");
  const frontStyle = card._safeClassToken(ctx?.layout?.frontStyle || "single-row", "single-row");
  const showPanel = card._config?.show_panel !== false && !!layoutTheme;

  const specialPortsInUse = new Set(
    allSpecials
      .map((slot) => slot?.port)
      .filter((port) => Number.isInteger(port))
  );

  const visibleNumbered = normalizedNumbered.filter((slot) => !specialPortsInUse.has(slot.port));
  const reverseFrontpanel = card._rotate180Enabled(ctx);
  const portClientIndex = allSlots.length ? card._buildPortClientIndex() : null;
  const oddEvenRows = card._shouldUseOddEvenRows(ctx, visibleNumbered);
  const baseRowsRaw = card._buildEffectiveRows(ctx, visibleNumbered);
  const baseRows = oddEvenRows ? card._applyOddEvenRows(baseRowsRaw) : baseRowsRaw;
  const effectiveRows = reverseFrontpanel
    ? baseRows.map((row) => [...row].reverse()).reverse()
    : baseRows;
  const { topSpecials, sideSpecials } = positionSpecials(allSpecials, effectiveRows.length, reverseFrontpanel);

  const specialRow = topSpecials.length
    ? `<div class="special-row">${topSpecials.map((s) => card._renderPortButton(s, selected?.key, portClientIndex)).join("")}</div>`
    : "";

  const panelRowsHtml = card._renderPortRows(effectiveRows, visibleNumbered, selected?.key, portClientIndex, {
    oddEvenRows, sideSpecials,
  });
  const panelPortsHtml = reverseFrontpanel
    ? `${panelRowsHtml}${specialRow}`
    : `${specialRow}${panelRowsHtml}`;
  const panelContentHtml = panelPortsHtml || `<div class="muted" style="padding:8px 0">${card._escapeHtml(card._t("no_ports"))}</div>`;

  const headerTitle = card._title();
  const headerMetrics = card._headerMetrics();

  const escapedHeaderTitle = card._escapeHtml(headerTitle);
  const escapedSubtitle = card._escapeHtml(card._subtitle());
  const html = `${card._styles()}
      <ha-card style="${card._cardBackgroundVars()}; --udc-port-size: ${card._effectivePortSize()}px; --udc-ap-scale: ${card._apScale() / 100}${card._customColorVars()}">
        ${card._renderHeader(`
            ${headerTitle ? `<div class="title">${escapedHeaderTitle}</div>` : ""}
            ${card._config?.show_header !== false ? `<div class="subtitle device-link" data-action="open-device" role="link" tabindex="0">${escapedSubtitle}</div>` : ""}
            ${card._headerMetricsHTML(headerMetrics)}`, `
            ${ctx?.reboot_entity ? `<button class="chip compact" data-action="reboot-device">↻ ${card._escapeHtml(card._t("reboot"))}</button>` : ""}
            <div class="chip"><div class="dot"></div>${card._escapeHtml(`${connected}/${allSlots.length}`)}</div>`, "header-actions")}

        <div class="frontpanel ${frontStyle} theme-${theme}${showPanel ? "" : " no-panel-bg"}${reverseFrontpanel ? " rotate180-enabled" : ""}">
          ${card._config?.show_panel_label !== false ? `<div class="panel-label">${card._escapeHtml(card._t("front_panel"))}</div>` : ""}
          ${panelContentHtml}
        </div>

        ${card._renderNetworkMetrics()}
        ${selected || card._config?.dynamic_port_details !== true ? `<div class="section">${card._renderPortDetail(selected)}</div>` : ""}
      </ha-card>`;
  return { html, headerMetrics };
}
