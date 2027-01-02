import { parseUnifiOutletUniqueId, parseUnifiPortUniqueId } from "../unique-id.js";

// ─────────────────────────────────────────────────
// WS helpers
// ─────────────────────────────────────────────────

function getWSErrorCode(err) {
  if (err?.code != null) return err.code;
  if (err?.error?.code != null) return err.error.code;
  return null;
}

function getWSErrorMessage(err) {
  return String(err?.message ?? err?.error?.message ?? "").toLowerCase();
}

function isIgnorableWSError(err) {
  const code = getWSErrorCode(err);
  const msg = getWSErrorMessage(err);

  return (
    code === 3 ||
    code === "3" ||
    code === "unknown_command" ||
    msg.includes("unknown command") ||
    msg.includes("not connected") ||
    msg.includes("disconnected") ||
    msg.includes("socket closed") ||
    msg.includes("connection lost")
  );
}

export async function safeCallWS(hass, msg, fallback = []) {
  try {
    return await hass.callWS(msg);
  } catch (err) {
    if (!isIgnorableWSError(err)) {
      console.warn("[unifi-device-card] WS failed", msg?.type, err);
    }
    return fallback;
  }
}

const REGISTRY_CACHE_TTL = 30000;
const REGISTRY_RETRY_INTERVALS = [5000, 10000, 20000, 30000];
const _registryCache = new WeakMap();
const _registryInflight = new WeakMap();

function groupEntitiesByDevice(entities) {
  const grouped = new Map();
  for (const entity of entities) {
    if (!entity.device_id) continue;
    if (!grouped.has(entity.device_id)) grouped.set(entity.device_id, []);
    grouped.get(entity.device_id).push(entity);
  }
  return grouped;
}

export function isUnifiPortOrOutletDevice(device) {
  return !!device?.parent_device_id && (device.identifiers || []).some(([domain, identifier]) =>
    domain === "unifi" && (
      parseUnifiPortUniqueId(identifier)?.feature === "port_control" ||
      parseUnifiOutletUniqueId(identifier)?.feature === "outlet_control"
    )
  );
}

function groupUnifiChildrenByParent(devices) {
  const grouped = new Map();
  for (const device of devices) {
    if (!isUnifiPortOrOutletDevice(device)) continue;
    if (!grouped.has(device.parent_device_id)) grouped.set(device.parent_device_id, []);
    grouped.get(device.parent_device_id).push(device);
  }
  return grouped;
}

export function getDeviceEntities(deviceId, entitiesByDevice, childrenByParent) {
  const direct = entitiesByDevice.get(deviceId) || [];
  const children = childrenByParent.get(deviceId);
  // HA 2026.11 and earlier attach UniFi port and outlet entities directly
  // to the hardware. HA 2026.12+ attaches them to child devices.
  if (!children) return direct;
  return [
    ...direct,
    ...children.flatMap((child) => (entitiesByDevice.get(child.id) || [])
      .filter((entity) => entity.platform === "unifi")
      .map((entity) => ({ ...entity, child_device_name: child.name }))),
  ];
}

// A connection can span many Home Assistant state updates.
// Share registry snapshots and pending requests, not state-dependent contexts.
function registryScope(hass) {
  return hass.connection ?? hass;
}

async function loadRegistryList(hass, type, previous) {
  if (previous && Date.now() < previous.expiresAt) return previous;

  // [] is authoritative. Only a failed request may reuse the last good list.
  const result = await safeCallWS(hass, { type }, null);
  if (Array.isArray(result)) {
    return { items: result, expiresAt: Date.now() + REGISTRY_CACHE_TTL, failures: 0 };
  }

  const failures = Math.min((previous?.failures ?? 0) + 1, REGISTRY_RETRY_INTERVALS.length);
  return {
    items: previous?.items ?? [],
    expiresAt: Date.now() + REGISTRY_RETRY_INTERVALS[failures - 1],
    failures,
  };
}

export async function getAllData(hass) {
  return (await getRegistrySnapshot(hass)).data;
}

export async function getRegistrySnapshot(hass) {
  const scope = registryScope(hass);
  const now = Date.now();
  const cached = _registryCache.get(scope);

  if (cached && now < cached.expiresAt) {
    return cached;
  }

  const inflight = _registryInflight.get(scope);
  if (inflight) return inflight;

  const promise = (async () => {
    const [deviceList, entityList, entryList] = await Promise.all([
      loadRegistryList(hass, "config/device_registry/list", cached?.deviceList),
      loadRegistryList(hass, "config/entity_registry/list", cached?.entityList),
      loadRegistryList(hass, "config_entries/get", cached?.entryList),
    ]);

    const devices = deviceList.items;
    const allEntities = entityList.items;
    const entities = allEntities.filter((e) => !e.disabled_by && !e.hidden_by);

    const data = {
      devices,
      entitiesByDevice: groupEntitiesByDevice(entities),
      allEntitiesByDevice: groupEntitiesByDevice(allEntities),
      childrenByParent: groupUnifiChildrenByParent(devices),
      configEntries: entryList.items,
    };

    const lists = [deviceList, entityList, entryList];
    const failures = lists.filter((list) => list.failures > 0);
    const snapshot = {
      data, deviceList, entityList, entryList,
      expiresAt: Math.min(...lists.map((list) => list.expiresAt)),
      retryAt: failures.length ? Math.min(...failures.map((list) => list.expiresAt)) : 0,
    };
    _registryCache.set(scope, snapshot);
    return snapshot;
  })();

  _registryInflight.set(scope, promise);

  try {
    return await promise;
  } finally {
    _registryInflight.delete(scope);
  }
}
