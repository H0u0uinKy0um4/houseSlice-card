import { UNASSIGNED_FLOOR_ID, ZONE_ORDER } from "./constants.js";
import { clamp, isZoneEnabled, normalizeConfig, toNumber } from "./utils.js";

function orderCompare(order, getKey = (v) => v) {
  const index = new Map(order.map((id, i) => [id, i]));
  return (a, b) => {
    const ka = getKey(a);
    const kb = getKey(b);
    const ai = index.has(ka) ? index.get(ka) : order.length;
    const bi = index.has(kb) ? index.get(kb) : order.length;
    return ai - bi;
  };
}

function sortFloors(floors, order) {
  const list = floors.slice();
  if (order && order.length) {
    list.sort(orderCompare(order, (f) => f.floor_id));
  } else {
    list.sort((a, b) => {
      const la = typeof a.level === "number" ? a.level : 0;
      const lb = typeof b.level === "number" ? b.level : 0;
      if (la !== lb) return lb - la; // highest level (top floor) first
      const na = String(a.name || a.floor_id || "");
      const nb = String(b.name || b.floor_id || "");
      return na.localeCompare(nb) || String(a.floor_id).localeCompare(String(b.floor_id));
    });
  }
  return list;
}

export function getHassFloors(hass) {
  const floors = Object.values(hass?.floors || {}).filter((f) => f && typeof f.floor_id === "string");
  return sortFloors(floors, []);
}

export function getHassAreas(hass) {
  return Object.values(hass?.areas || {}).filter((a) => a && typeof a.area_id === "string");
}

/**
 * Find sensor entities belonging to an area through the entity/device registries.
 * Mirrors Home Assistant's entity context resolution: entity.area_id → device.area_id.
 */
export function getAreaSensorCandidates(hass, areaId, deviceClass) {
  const states = hass?.states || {};
  const entities = hass?.entities || {};
  const devices = hass?.devices || {};
  const candidates = [];

  for (const [entityId, entry] of Object.entries(entities)) {
    if (!entityId.startsWith("sensor.") || entry?.hidden) continue;
    const state = states[entityId];
    if (!state || (state.attributes?.device_class || "") !== deviceClass) continue;
    const resolvedAreaId = entry.area_id || devices[entry.device_id]?.area_id || null;
    if (resolvedAreaId !== areaId) continue;
    const category = entry.entity_category && entry.entity_category !== "none" ? 1 : 0;
    candidates.push({ entityId, category });
  }
  candidates.sort((a, b) => a.category - b.category || a.entityId.localeCompare(b.entityId));
  return candidates.map((c) => c.entityId);
}

/**
 * Sensor resolution priority:
 *  1. explicit config override
 *  2. Home Assistant area registry temperature_entity_id / humidity_entity_id
 *  3. sensor entity with matching device_class assigned to the area
 */
export function discoverAreaSensor(hass, area, deviceClass, override = "") {
  if (typeof override === "string" && override.trim()) return override.trim();
  const registryField = deviceClass === "humidity" ? "humidity_entity_id" : "temperature_entity_id";
  const areaEntity = area?.[registryField];
  if (typeof areaEntity === "string" && areaEntity.trim()) return areaEntity.trim();
  const [first] = getAreaSensorCandidates(hass, area?.area_id, deviceClass);
  return first || "";
}

function makeAreaSpec(hass, floorId, area, override) {
  const o = override && typeof override === "object" ? override : {};
  const size = clamp(Math.round(toNumber(o.size, 1)), 1, 6);
  return {
    key: `${floorId}::${area.area_id}`,
    floorId,
    areaId: area.area_id,
    name: (typeof o.name === "string" && o.name.trim()) ? o.name.trim() : (area.name || area.area_id),
    entity: discoverAreaSensor(hass, area, "temperature", o.entity),
    humidity_entity: discoverAreaSensor(hass, area, "humidity", o.humidity_entity),
    size,
  };
}

function sortAreaSpecs(specs, areaOrder) {
  if (!areaOrder || !areaOrder.length) return specs;
  return specs.slice().sort(orderCompare(areaOrder, (r) => r.areaId));
}

/** Build the unified room specs used by both the layout solver and the card renderer. */
export function resolveRegistryHouse(hass, config) {
  const fc = config?.floors || {};
  const hiddenFloors = new Set(fc.hidden || []);
  const hiddenAreas = new Set(fc.hidden_areas || []);
  const overrides = fc.overrides || {};
  const floorsConfigOrder = fc.order || [];
  const globalAreaOrder = fc.area_order || [];

  const allFloors = sortFloors(getHassFloors(hass), floorsConfigOrder);
  const floors = [];
  const rooms = [];

  for (const floor of allFloors) {
    if (hiddenFloors.has(floor.floor_id)) continue;
    const fOverride = overrides[floor.floor_id] || {};
    if (fOverride.hidden) continue;

    const floorAreas = getHassAreas(hass).filter(
      (a) => a.floor_id === floor.floor_id && !hiddenAreas.has(a.area_id) && !fOverride.areas?.[a.area_id]?.hidden
    );
    const areaSpecs = floorAreas.map((area) => makeAreaSpec(hass, floor.floor_id, area, fOverride.areas?.[area.area_id]));
    const ordered = sortAreaSpecs(areaSpecs, fOverride.area_order || globalAreaOrder);
    rooms.push(...ordered);

    floors.push({
      id: floor.floor_id,
      name: (typeof fOverride.name === "string" && fOverride.name.trim()) ? fOverride.name.trim() : (floor.name || floor.floor_id),
      level: typeof floor.level === "number" ? floor.level : 0,
      rawLevel: floor.level,
      areaIds: ordered.map((r) => r.areaId),
    });
  }

  if (fc.include_unassigned) {
    const unassignedAreas = getHassAreas(hass).filter(
      (a) => (!a.floor_id || !allFloors.some((f) => f.floor_id === a.floor_id)) && !hiddenAreas.has(a.area_id)
    );
    const areaSpecs = [];
    for (const area of unassignedAreas) {
      const o = overrides[UNASSIGNED_FLOOR_ID]?.areas?.[area.area_id] || overrides[area.area_id];
      if (o?.hidden) continue;
      areaSpecs.push(makeAreaSpec(hass, UNASSIGNED_FLOOR_ID, area, o));
    }
    const ordered = sortAreaSpecs(areaSpecs, globalAreaOrder);
    if (ordered.length) {
      rooms.push(...ordered);
      floors.push({
        id: UNASSIGNED_FLOOR_ID,
        name: overrides[UNASSIGNED_FLOOR_ID]?.name || "Unassigned",
        level: -99,
        rawLevel: null,
        isUnassigned: true,
        areaIds: ordered.map((r) => r.areaId),
      });
    }
  }

  return { mode: "hass", floors, rooms };
}

/** Legacy manual config → same unified room spec shape (preserves old zone semantics). */
export function resolveLegacyHouse(config) {
  const normalized = config?.source === "legacy" ? config : normalizeConfig({ ...config, source: "legacy" });
  const rooms = [];
  for (const zone of ZONE_ORDER) {
    if (!isZoneEnabled(zone, normalized.structure)) continue;
    const list = normalized.rooms[zone] || [];
    list.forEach((room, index) => {
      rooms.push({
        key: `${zone}::${index}`,
        zone,
        index,
        name: room.name || "Room",
        entity: room.entity || "",
        humidity_entity: room.humidity_entity || "",
        size: Math.max(1, Number(room.size) || 1),
      });
    });
  }
  return { mode: "legacy", floors: [], rooms };
}

let registryCache = {
  floors: null,
  areas: null,
  entities: null,
  devices: null,
  signature: "",
};

/** Compact signature so registry edits (floor/area rename, sensor reassignment) trigger re-renders. */
export function getRegistrySignature(hass) {
  const floors = hass?.floors || {};
  const areas = hass?.areas || {};
  const entities = hass?.entities || {};
  const devices = hass?.devices || {};
  if (
    registryCache.floors === floors &&
    registryCache.areas === areas &&
    registryCache.entities === entities &&
    registryCache.devices === devices
  ) {
    return registryCache.signature;
  }
  const floorSig = Object.values(floors)
    .map((f) => `${f.floor_id}:${f.name}:${f.level}`)
    .join("|");
  const areaSig = Object.values(areas)
    .map((a) => `${a.area_id}:${a.name}:${a.floor_id}:${a.temperature_entity_id || ""}:${a.humidity_entity_id || ""}`)
    .join("|");
  const entSig = Object.entries(entities)
    .filter(([id, e]) => !e.hidden && (hass?.states?.[id]?.attributes?.device_class === "temperature" || hass?.states?.[id]?.attributes?.device_class === "humidity"))
    .map(([id, e]) => `${id}:${e.area_id || ""}:${e.device_id || ""}`)
    .join("|");
  const devSig = Object.values(devices).map((d) => `${d.id}:${d.area_id || ""}`).join("|");
  const signature = `${floorSig}#${areaSig}#${entSig}#${devSig}`;
  registryCache = { floors, areas, entities, devices, signature };
  return signature;
}
