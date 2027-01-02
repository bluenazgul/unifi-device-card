// ─────────────────────────────────────────────────
// State helpers
// ─────────────────────────────────────────────────

export function stateObj(hass, entityId) {
  if (!entityId || !hass?.states) return null;
  return hass.states[entityId] ?? null;
}

export function stateValue(hass, entityId) {
  return stateObj(hass, entityId)?.state ?? null;
}

export function parseLinkSpeedMbit(hass, entityId) {
  const obj = stateObj(hass, entityId);
  const raw = obj?.state;
  if (raw == null || raw === "unavailable" || raw === "unknown") return null;

  const n = parseFloat(String(raw).replace(",", "."));
  if (!Number.isFinite(n)) return null;

  const unit = String(obj?.attributes?.unit_of_measurement || "").toLowerCase();
  if (unit.includes("gb")) return n * 1000;
  if (unit.includes("kb")) return n / 1000;
  return n;
}

export function isOn(hass, entityId) {
  const s = stateValue(hass, entityId);
  return s === "on" || s === "true" || s === "connected" || s === "up" || s === "active";
}

export function formatState(hass, entityId) {
  const obj = stateObj(hass, entityId);
  if (!obj) return "—";

  const val = obj.state;
  const unit = obj.attributes?.unit_of_measurement;
  if (!val || val === "unavailable" || val === "unknown") return "—";

  const num = parseFloat(String(val).replace(",", "."));
  if (!Number.isNaN(num)) return unit ? `${num.toFixed(2)} ${unit}` : String(num.toFixed(2));

  return val;
}

export function humanizeDurationSeconds(totalSeconds) {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours || days) parts.push(`${hours}h`);
  parts.push(`${minutes}m`);
  return parts.join(" ");
}

function looksLikeTimestamp(value) {
  return /^\d{4}-\d{2}-\d{2}(?:[T\s]|$)/.test(String(value || "").trim());
}

export function isUptimeTimestampState(obj) {
  if (!obj) return false;

  const deviceClass = String(obj.attributes?.device_class || "").toLowerCase().trim();
  const originalDeviceClass = String(obj.attributes?.original_device_class || "").toLowerCase().trim();
  const isUptimeTimestamp =
    deviceClass === "uptime" ||
    deviceClass === "timestamp" ||
    originalDeviceClass === "uptime" ||
    originalDeviceClass === "timestamp";
  if (!isUptimeTimestamp) return false;

  const rawState = String(obj.state ?? "").trim();
  return looksLikeTimestamp(rawState) && Number.isFinite(Date.parse(rawState));
}

export function formatUptimeState(hass, entityId, now = Date.now()) {
  const obj = stateObj(hass, entityId);
  if (!obj) return "—";

  const rawState = String(obj.state ?? "").trim();
  if (!rawState || rawState === "unavailable" || rawState === "unknown") return "—";

  if (isUptimeTimestampState(obj)) {
    const parsedMs = Date.parse(rawState);
    const nowMs = Number(now);
    if (Number.isFinite(parsedMs) && Number.isFinite(nowMs)) {
      return humanizeDurationSeconds((nowMs - parsedMs) / 1000);
    }
  }

  const raw = Number.parseFloat(rawState.replace(",", "."));
  if (!Number.isFinite(raw)) return formatState(hass, entityId);

  const unit = String(obj.attributes?.unit_of_measurement || "").toLowerCase().trim();
  if (["s", "sec", "second", "seconds"].includes(unit)) {
    return humanizeDurationSeconds(raw);
  }
  if (["min", "mins", "minute", "minutes"].includes(unit)) {
    return humanizeDurationSeconds(raw * 60);
  }
  if (["h", "hr", "hour", "hours"].includes(unit)) {
    return humanizeDurationSeconds(raw * 3600);
  }
  if (["d", "day", "days"].includes(unit)) {
    return humanizeDurationSeconds(raw * 86400);
  }

  return formatState(hass, entityId);
}
