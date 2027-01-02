export function portHasPoe(portNumber, layout) {
  const r = layout?.poePortRange;
  if (!r) return false;
  return portNumber >= r[0] && portNumber <= r[1];
}

export function allowsPoeOutput(layout, portNumber) {
  return !hasKnownPoeRange(layout) || portHasPoe(portNumber, layout);
}

export function stripPoeEntities(port) {
  return {
    ...port,
    poe_switch_entity: null,
    poe_power_entity: null,
    power_cycle_entity: null,
  };
}

function hasKnownPoeRange(layout) {
  return (
    Array.isArray(layout?.poePortRange) &&
    layout.poePortRange.length === 2 &&
    Number.isInteger(layout.poePortRange[0]) &&
    Number.isInteger(layout.poePortRange[1])
  );
}

export function mergePortsWithLayout(layout, discoveredPorts) {
  const byPort = new Map(discoveredPorts.map((p) => [p.port, p]));
  const layoutPorts = (layout?.rows || []).flat();

  const specialPortNumbers = new Set(
    (layout?.specialSlots || []).map((s) => s.port).filter((p) => p != null)
  );
  const specialApiPortNumbers = new Set(
    (layout?.specialSlots || []).map((s) => s.apiPort ?? s.port)
  );

  const merged = [];

  for (const portNumber of layoutPorts) {
    if (specialPortNumbers.has(portNumber)) continue;

    const discovered = byPort.get(portNumber);

    const port = discovered || {
      key: `port-${portNumber}`,
      port: portNumber,
      label: String(portNumber),
      kind: "numbered",
      link_entity: null,
      speed_entity: null,
      poe_switch_entity: null,
      poe_power_entity: null,
      port_switch_entity: null,
      power_cycle_entity: null,
      rx_entity: null,
      tx_entity: null,
      raw_entities: [],
      port_label: null,
    };

    merged.push(allowsPoeOutput(layout, portNumber) ? port : stripPoeEntities(port));
  }

  for (const port of discoveredPorts) {
    if (
      !layout?.preserveDeclaredRows &&
      !layoutPorts.includes(port.port) &&
      !specialPortNumbers.has(port.port) &&
      !specialApiPortNumbers.has(port.port)
    ) {
      merged.push(port);
    }
  }

  return merged.sort((a, b) => (a.port ?? 999) - (b.port ?? 999));
}

export function mergeSpecialsWithLayout(layout, discoveredSpecials, discoveredPorts = []) {
  const byKey = new Map(discoveredSpecials.map((s) => [s.key, s]));
  const byPort = new Map(discoveredPorts.map((p) => [p.port, p]));
  const layoutSpecials = layout?.specialSlots || [];

  const applyPoeCapabilities = (slot, port) =>
    allowsPoeOutput(layout, slot.port ?? port.port) ? port : stripPoeEntities(port);

  const merged = layoutSpecials.map((slot) => {
    const discoveryPort = slot.apiPort ?? slot.port;
    if (discoveryPort != null) {
      const portData = byPort.get(discoveryPort);
      if (portData) {
        return applyPoeCapabilities(slot, {
          ...portData,
          key: slot.key,
          physical_key: slot.key,
          label: slot.label,
          media: slot.media ?? portData.media,
          row: slot.row,
          kind: "special",
          port: slot.port ?? portData.port,
        });
      }
    }

    const keyData = byKey.get(slot.key);
    if (keyData) {
      return applyPoeCapabilities(slot, {
        ...keyData,
        key: slot.key,
        physical_key: slot.key,
        label: slot.label,
        media: slot.media ?? keyData.media,
        row: slot.row,
        kind: "special",
        port: slot.port ?? keyData.port ?? null,
      });
    }

    return {
      key: slot.key,
      physical_key: slot.key,
      port: slot.port ?? null,
      label: slot.label,
      media: slot.media,
      row: slot.row,
      kind: "special",
      link_entity: null,
      speed_entity: null,
      poe_switch_entity: null,
      poe_power_entity: null,
      port_switch_entity: null,
      power_cycle_entity: null,
      rx_entity: null,
      tx_entity: null,
      raw_entities: [],
      port_label: null,
    };
  });

  return merged;
}

export function getDefaultPort(ports, uplinkPorts, preference, isConnected) {
  if (!Array.isArray(ports) || !ports.length) return null;
  if (!preference) return ports[0];

  const uplinks = Array.isArray(uplinkPorts) ? uplinkPorts : [];
  if (preference === "auto") {
    return uplinks.find((port) => isConnected(port)) || uplinks[0] || ports[0];
  }

  return uplinks.find((port) => port?.key === preference) || ports[0];
}

export function getDefaultPortCandidates(deviceType, layout, uplinkPorts, numberedPorts) {
  if (
    deviceType === "access_point" &&
    (layout?.supportsIntegratedPorts === true || layout?.supportsApPortPanel === true)
  ) {
    const specials = Array.isArray(uplinkPorts) ? uplinkPorts : [];
    const numbered = Array.isArray(numberedPorts) ? numberedPorts : [];
    const candidates = [...specials, ...numbered];
    const uplinkPort = Number(layout?.apUplinkPort);
    if (!Number.isInteger(uplinkPort) || uplinkPort < 1) return candidates;
    return candidates.sort((a, b) => (b?.port === uplinkPort) - (a?.port === uplinkPort));
  }

  return Array.isArray(uplinkPorts) ? uplinkPorts : [];
}

export function isApPortPanelAvailable(layout, discoveredPorts) {
  if (layout?.supportsIntegratedPorts === true) return true;
  if (layout?.supportsApPortPanel !== true || !Array.isArray(discoveredPorts)) return false;
  return new Set(
    discoveredPorts.map((port) => port?.port).filter((port) => Number.isInteger(port) && port > 0)
  ).size > 1;
}

export function supportsDeviceLayoutModes(layout, discoveredPorts) {
  return layout?.supportsHybridLayouts === true
    || isApPortPanelAvailable(layout, discoveredPorts);
}

export function shouldShowHybridVisualPanel(layout, config) {
  return layout?.supportsHybridLayouts !== true || config?.show_panel !== false;
}

export function resolveDisplayPort(port, displayPorts) {
  if (!port || !Array.isArray(displayPorts)) return null;
  return displayPorts.find((candidate) => candidate?.key === port.key)
    || displayPorts.find((candidate) => candidate?.port === port.port)
    || null;
}
