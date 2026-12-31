/**
 * House Temp Card (bundled for HACS / Lovelace)
 * Source files live in ./src/ — run `npm run build` after editing.
 */
/* --- src/constants.js --- */
const CARD_VERSION = "3.3.1";
const CARD_BUILD_DATE = "2026-12-31";

const CARD_TAG = "house-temp-card";
const EDITOR_TAG = "house-temp-card-editor";

const DEFAULT_FLOORS_CONFIG = {
  include_unassigned: false,
  hidden: [],
  hidden_areas: [],
  area_order: [],
  order: [],
  attic_area: "",
  overrides: {},
};

const UNASSIGNED_FLOOR_ID = "__unassigned__";

const DEFAULT_THRESHOLDS = {
  cold: 18,
  comfort: 22.5,
  warm: 25,
};

/* --- src/utils.js --- */
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function toNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeThresholds(input) {
  const t = input && typeof input === "object" ? input : {};
  const cold = toNumber(t.cold, DEFAULT_THRESHOLDS.cold);
  const comfort = toNumber(t.comfort, DEFAULT_THRESHOLDS.comfort);
  const warm = toNumber(t.warm, DEFAULT_THRESHOLDS.warm);
  if (cold < comfort && comfort < warm) {
    return { cold, comfort, warm };
  }
  return { ...DEFAULT_THRESHOLDS };
}

function stringArray(value) {
  return Array.isArray(value)
    ? value.filter((v) => typeof v === "string" && v.trim()).map((v) => v.trim())
    : [];
}

function normalizeAreaOverride(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  const out = {};
  if (typeof o.name === "string" && o.name.trim()) out.name = o.name.trim();
  if (typeof o.entity === "string") out.entity = o.entity.trim();
  if (typeof o.humidity_entity === "string") out.humidity_entity = o.humidity_entity.trim();
  if (typeof o.hidden === "boolean") out.hidden = o.hidden;
  return out;
}

function normalizeFloorOverride(raw) {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const out = {};
  if (typeof o.name === "string" && o.name.trim()) out.name = o.name.trim();
  if (typeof o.hidden === "boolean") out.hidden = o.hidden;
  if (Array.isArray(o.area_order)) out.area_order = stringArray(o.area_order);
  const areasSrc = o.areas && typeof o.areas === "object" && !Array.isArray(o.areas) ? o.areas : {};
  const areas = {};
  for (const [id, val] of Object.entries(areasSrc)) {
    const normalized = normalizeAreaOverride(val);
    if (Object.keys(normalized).length) areas[id] = normalized;
  }
  if (Object.keys(areas).length) out.areas = areas;
  return out;
}

function normalizeFloorsConfig(input, config) {
  const c = config && typeof config === "object" ? config : {};
  const src = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const overridesSrc = src.overrides && typeof src.overrides === "object" && !Array.isArray(src.overrides) ? src.overrides : {};
  const overrides = {};
  for (const [id, val] of Object.entries(overridesSrc)) {
    const normalized = normalizeFloorOverride(val);
    if (Object.keys(normalized).length) overrides[id] = normalized;
  }
  return {
    include_unassigned: typeof src.include_unassigned === "boolean"
      ? src.include_unassigned
      : (typeof c.include_unassigned_areas === "boolean" ? c.include_unassigned_areas : DEFAULT_FLOORS_CONFIG.include_unassigned),
    hidden: stringArray(src.hidden ?? c.hidden_floors),
    hidden_areas: stringArray(src.hidden_areas ?? c.hidden_areas),
    area_order: stringArray(src.area_order),
    order: stringArray(src.order ?? c.floor_order),
    attic_area: typeof src.attic_area === "string"
      ? src.attic_area.trim()
      : (typeof c.attic_area === "string" ? c.attic_area.trim() : ""),
    overrides,
  };
}

function normalizeConfig(config) {
  const c = config && typeof config === "object" ? config : {};
  return {
    type: c.type || "custom:house-temp-card",
    title: typeof c.title === "string" && c.title.trim() ? c.title : "House Thermal Profile",
    subtitle: typeof c.subtitle === "string" ? c.subtitle : "",
    outside_entity: typeof c.outside_entity === "string" ? c.outside_entity.trim() : "",
    temperature_unit: typeof c.temperature_unit === "string" ? c.temperature_unit : "",
    thresholds: normalizeThresholds(c.thresholds),
    floors: normalizeFloorsConfig(c.floors, c),
  };
}

function formatTemp(value, unit) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const u = unit || "°C";
  return `${Number(value).toFixed(1)} ${u}`.replace(/\s+°/, " °");
}

/**
 * Thermal style with subtle top-to-bottom gradient and crisp matching border.
 * Thresholds: cold < comfort < warm
 *  < cold              => blue (cold)
 *  cold..comfort       => green (comfort)
 *  comfort..warm       => amber/orange (warm)
 *  > warm              => red (hot)
 */
function getThermalStyle(temp, thresholds) {
  const t = thresholds || DEFAULT_THRESHOLDS;
  if (temp === null || temp === undefined || Number.isNaN(temp)) {
    return {
      bg: "rgba(148, 163, 184, 0.10)",
      border: "#64748b",
      gradient: "linear-gradient(180deg, rgba(100,116,139,0.22) 0%, rgba(30,41,59,0.10) 100%)",
      text: "#e2e8f0",
      label: "Unknown",
    };
  }
  if (temp < t.cold) {
    return {
      bg: "rgba(59, 130, 246, 0.22)",
      border: "#3b82f6",
      gradient: "linear-gradient(180deg, rgba(59,130,246,0.30) 0%, rgba(30,64,120,0.12) 100%)",
      text: "#dbeafe",
      label: "Cold",
    };
  }
  if (temp <= t.comfort) {
    return {
      bg: "rgba(34, 197, 94, 0.20)",
      border: "#22c55e",
      gradient: "linear-gradient(180deg, rgba(34,197,94,0.28) 0%, rgba(20,83,45,0.10) 100%)",
      text: "#dcfce7",
      label: "Comfort",
    };
  }
  if (temp <= t.warm) {
    return {
      bg: "rgba(245, 158, 11, 0.22)",
      border: "#f59e0b",
      gradient: "linear-gradient(180deg, rgba(245,158,11,0.30) 0%, rgba(120,53,15,0.10) 100%)",
      text: "#fef3c7",
      label: "Warm",
    };
  }
  return {
    bg: "rgba(239, 68, 68, 0.24)",
    border: "#ef4444",
    gradient: "linear-gradient(180deg, rgba(239,68,68,0.30) 0%, rgba(127,29,29,0.10) 100%)",
    text: "#fee2e2",
    label: "Hot",
  };
}

function getEntityDisplay(hass, entityId, unitFallback) {
  if (!entityId) {
    return { value: null, display: "—", unit: unitFallback || "°C", missing: false };
  }
  const stateObj = hass?.states?.[entityId];
  if (!stateObj) {
    return { value: null, display: "—", unit: unitFallback || "°C", missing: true };
  }
  if (stateObj.state === "unavailable" || stateObj.state === "unknown") {
    return { value: null, display: stateObj.state, unit: unitFallback || "°C", missing: false };
  }
  const raw = stateObj.state;
  const num = parseFloat(raw);
  const unit = stateObj.attributes?.unit_of_measurement || unitFallback || "°C";
  if (Number.isNaN(num)) {
    return { value: null, display: String(raw), unit, missing: false };
  }
  return { value: num, display: formatTemp(num, unit), unit, missing: false };
}

function computeStats(roomReadings) {
  const vals = roomReadings.filter((r) => typeof r.value === "number" && !Number.isNaN(r.value));
  if (vals.length === 0) {
    return { avg: null, min: null, max: null, minRoom: null, maxRoom: null, count: 0 };
  }
  let sum = 0;
  let minRoom = vals[0];
  let maxRoom = vals[0];
  for (const r of vals) {
    sum += r.value;
    if (r.value < minRoom.value) minRoom = r;
    if (r.value > maxRoom.value) maxRoom = r;
  }
  return {
    avg: sum / vals.length,
    min: minRoom.value,
    max: maxRoom.value,
    minRoom,
    maxRoom,
    count: vals.length,
  };
}

/* --- src/registry.js --- */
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

function getHassFloors(hass) {
  const floors = Object.values(hass?.floors || {}).filter((f) => f && typeof f.floor_id === "string");
  return sortFloors(floors, []);
}

function getHassAreas(hass) {
  return Object.values(hass?.areas || {}).filter((a) => a && typeof a.area_id === "string");
}

/**
 * Find sensor entities belonging to an area through the entity/device registries.
 * Mirrors Home Assistant's entity context resolution: entity.area_id → device.area_id.
 */
function getAreaSensorCandidates(hass, areaId, deviceClass) {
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
function discoverAreaSensor(hass, area, deviceClass, override = "") {
  if (typeof override === "string" && override.trim()) return override.trim();
  const registryField = deviceClass === "humidity" ? "humidity_entity_id" : "temperature_entity_id";
  const areaEntity = area?.[registryField];
  if (typeof areaEntity === "string" && areaEntity.trim()) return areaEntity.trim();
  const [first] = getAreaSensorCandidates(hass, area?.area_id, deviceClass);
  return first || "";
}

function makeAreaSpec(hass, floorId, area, override) {
  const o = override && typeof override === "object" ? override : {};
  return {
    key: `${floorId}::${area.area_id}`,
    floorId,
    areaId: area.area_id,
    name: (typeof o.name === "string" && o.name.trim()) ? o.name.trim() : (area.name || area.area_id),
    entity: discoverAreaSensor(hass, area, "temperature", o.entity),
    humidity_entity: discoverAreaSensor(hass, area, "humidity", o.humidity_entity),
  };
}

function sortAreaSpecs(specs, areaOrder) {
  if (!areaOrder || !areaOrder.length) return specs;
  return specs.slice().sort(orderCompare(areaOrder, (r) => r.areaId));
}

/** Build the unified room specs used by both the layout solver and the card renderer. */
function resolveRegistryHouse(hass, config) {
  const fc = config?.floors || {};
  const hiddenFloors = new Set(fc.hidden || []);
  const hiddenAreas = new Set(fc.hidden_areas || []);
  const overrides = fc.overrides || {};
  const floorsConfigOrder = fc.order || [];
  const globalAreaOrder = fc.area_order || [];
  const atticAreaId = typeof fc.attic_area === "string" ? fc.attic_area.trim() : "";
  const allAreas = getHassAreas(hass);
  const atticArea = atticAreaId ? allAreas.find((a) => a.area_id === atticAreaId) || null : null;

  const allFloors = sortFloors(getHassFloors(hass), floorsConfigOrder);
  const floors = [];
  const rooms = [];

  for (const floor of allFloors) {
    if (hiddenFloors.has(floor.floor_id)) continue;
    const fOverride = overrides[floor.floor_id] || {};
    if (fOverride.hidden) continue;

    const floorAreas = allAreas.filter(
      (a) => a.floor_id === floor.floor_id
        && a.area_id !== atticAreaId
        && !hiddenAreas.has(a.area_id)
        && !fOverride.areas?.[a.area_id]?.hidden
    );
    const areaSpecs = floorAreas.map((area) => makeAreaSpec(hass, floor.floor_id, area, fOverride.areas?.[area.area_id]));
    const ordered = sortAreaSpecs(areaSpecs, fOverride.area_order || globalAreaOrder);
    if (ordered.length === 0) continue; // skip empty floors (all rooms hidden or moved to attic)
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
    const unassignedAreas = allAreas.filter(
      (a) => (!a.floor_id || !allFloors.some((f) => f.floor_id === a.floor_id))
        && a.area_id !== atticAreaId
        && !hiddenAreas.has(a.area_id)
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

  let attic = null;
  if (atticArea) {
    const floorId = atticArea.floor_id || UNASSIGNED_FLOOR_ID;
    const areaOverride = overrides[floorId]?.areas?.[atticArea.area_id]
      || overrides[UNASSIGNED_FLOOR_ID]?.areas?.[atticArea.area_id]
      || overrides[atticArea.area_id];
    attic = makeAreaSpec(hass, floorId, atticArea, areaOverride);
    attic.isAttic = true;
  }

  return { floors, rooms, attic };
}

let registryCache = {
  floors: null,
  areas: null,
  entities: null,
  devices: null,
  signature: "",
};

/** Compact signature so registry edits (floor/area rename, sensor reassignment) trigger re-renders. */
function getRegistrySignature(hass) {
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

/* --- src/layout.js --- */
function clampNum(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

/** Single horizontal row of room tiles inside a shell; tiles are distributed evenly. */
function layoutSingleRow(rooms, shell, gap = 4, pad = 5) {
  if (!shell || !Array.isArray(rooms) || rooms.length === 0) return [];
  const innerX = shell.x + pad;
  const innerY = shell.y + pad;
  const innerW = Math.max(20, shell.w - pad * 2);
  const innerH = Math.max(20, shell.h - pad * 2);
  const totalGap = gap * Math.max(0, rooms.length - 1);
  const availW = Math.max(12 * rooms.length, innerW - totalGap);
  const tileW = availW / rooms.length;
  const cells = [];
  let cursorX = innerX;

  rooms.forEach((room, idx) => {
    const isLast = idx === rooms.length - 1;
    const w = isLast ? Math.max(12, innerX + innerW - cursorX) : Math.max(12, tileW);
    cells.push({ ...room, index: idx, x: cursorX, y: innerY, w, h: innerH });
    cursorX += w + gap;
  });
  return cells;
}

function buildChimney(anchor, midTrack, positionRatio = 0.72) {
  if (!anchor || !midTrack) return null;
  const chimneyW = 14;
  const chimneyX = midTrack.x + midTrack.w * positionRatio;
  const slopeT = (chimneyX + chimneyW / 2 - (midTrack.x + midTrack.w / 2)) / (midTrack.w / 2 + 6);
  const slopeY = anchor.y + 2 + slopeT * anchor.h;
  const chimneyY = Math.max(4, slopeY - 24);
  const chimneyH = Math.max(16, slopeY - chimneyY + 8);
  return { x: chimneyX, y: chimneyY, w: chimneyW, h: chimneyH };
}

function makeRoofShapes(anchor, roofStyle, withInner = false) {
  const { x, y, w, h } = anchor;
  const poly = (pts) => pts.map((p) => p.map((n) => Number(n.toFixed(2))).join(",")).join(" ");
  const shapes = [
    {
      id: "main-roof",
      type: "polygon",
      points: poly([
        [x + w / 2, y + 4],
        [x + w - 4, y + h - 2],
        [x + 4, y + h - 2],
      ]),
      fill: roofStyle?.bg || "rgba(148, 163, 184, 0.10)",
      stroke: roofStyle?.border || "#64748b",
      strokeWidth: 1.5,
    },
  ];
  if (withInner) {
    // Subtle inset gable border so the attic room reads as part of the roof envelope.
    shapes.push({
      id: "main-roof-inner",
      type: "polygon",
      points: poly([
        [x + w / 2, y + 12],
        [x + w - 16, y + h - 8],
        [x + 16, y + h - 8],
      ]),
      fill: "none",
      stroke: "rgba(255,255,255,0.22)",
      strokeWidth: 1,
    });
  }
  shapes.push({
    id: "main-roof-cap",
    type: "polyline",
    points: poly([
      [x - 6, y + h + 2],
      [x + w / 2, y + 2],
      [x + w + 6, y + h + 2],
    ]),
    stroke: "rgba(255,255,255,0.42)",
    strokeWidth: 2.5,
  });
  return shapes;
}

function truncateLabel(label, max = 14) {
  const str = String(label || "").trim();
  return str.length > max ? `${str.slice(0, max - 1)}…` : str;
}

/** Native HA Floors & Areas layout: one band per floor, sorted top-to-bottom by level. */
function solveFloorsLayout(house, config, opts = {}) {
  const floors = house?.floors || [];
  const allRooms = house?.rooms || [];
  const attic = house?.attic || null;
  const U = 92;
  const MIN_TRACK = 260;
  const MAX_TRACK = 960;
  const RIGHT_PAD = 14;
  const ROOF_H = attic ? 92 : 72;
  const FLOOR_H = 72;
  const BASEMENT_H = 66;
  const UNASSIGNED_H = 64;

  if (floors.length === 0) {
    return {
      viewBox: { w: 320, h: 40 },
      tracks: { mid: { x: 0, w: 160 } },
      shells: [],
      roofs: [],
      rooms: [],
      meta: { empty: true, datum: null, levelTags: [], chimney: null, roofStyle: null, roofLabel: null, totalW: 320, totalH: 40 },
    };
  }

  const roomsForFloor = (floor) => allRooms.filter((r) => r.floorId === floor.id);
  const visibleFloors = floors.filter((f) => roomsForFloor(f).length > 0);
  if (visibleFloors.length === 0) {
    return {
      viewBox: { w: 320, h: 40 },
      tracks: { mid: { x: 0, w: 160 } },
      shells: [],
      roofs: [],
      rooms: [],
      meta: { empty: true, datum: null, levelTags: [], chimney: null, roofStyle: null, roofLabel: null, hasAttic: false, totalW: 320, totalH: 40 },
    };
  }
  // Compact auto-sized label column on the left; house uses all remaining width (tiny right pad for datum ticks).
  const labelSamples = [];
  if (attic) labelSamples.push(attic.name || "Attic");
  for (const floor of visibleFloors) {
    labelSamples.push(floor.name || (floor.level < 0 ? `B${Math.abs(floor.level)}` : `L${floor.level}`));
  }
  const maxLabelLen = Math.max(4, ...labelSamples.map((l) => truncateLabel(l).length));
  const GUTTER = clampNum(Math.round(maxLabelLen * 5.4 + 10), 36, 86);

  const bandWidth = (floor) => clampNum(Math.max(1, roomsForFloor(floor).length) * U, MIN_TRACK, MAX_TRACK);
  const midW = clampNum(Math.max(...visibleFloors.map(bandWidth), MIN_TRACK), MIN_TRACK, MAX_TRACK);
  const totalW = GUTTER + midW + RIGHT_PAD;

  let groundIdx = -1;
  visibleFloors.forEach((f, i) => { if (!f.isUnassigned && f.level >= 0) groundIdx = i; });
  if (groundIdx < 0) visibleFloors.forEach((f, i) => { if (!f.isUnassigned) groundIdx = i; });

  let y = 10;
  const roofAnchor = { id: "attic", zone: "attic", kind: "attic", x: GUTTER, y, w: midW, h: ROOF_H };
  const roofs = makeRoofShapes(roofAnchor, opts.roofStyle || getThermalStyle(null, config?.thresholds), !!attic);
  y += ROOF_H;

  const shells = [];
  const rooms = [];
  visibleFloors.forEach((floor, idx) => {
    const list = roomsForFloor(floor);
    const w = midW;
    const x = GUTTER;
    const h = floor.isUnassigned ? UNASSIGNED_H : (floor.level < 0 ? BASEMENT_H : FLOOR_H);
    const isGround = idx === groundIdx;
    const shell = {
      id: isGround ? "ground" : `floor-${floor.id}`,
      zone: floor.id,
      kind: floor.isUnassigned ? "unassigned" : (floor.level < 0 ? "basement" : "core"),
      x, y, w, h,
      floorName: floor.name,
      level: floor.level,
    };
    shells.push(shell);
    rooms.push(...layoutSingleRow(list, shell));
    y += h;
  });

  if (attic) {
    // Attic label/value box: unboxed text centered inside the gable triangle, clear of the chimney (~80% width).
    const tileW = Math.min(roofAnchor.w * 0.42, 360);
    const tileH = 48;
    rooms.push({
      ...attic,
      index: 0,
      x: roofAnchor.x + (roofAnchor.w - tileW) / 2,
      y: roofAnchor.y + Math.max(8, roofAnchor.h - tileH - 6),
      w: tileW,
      h: tileH,
    });
  }

  const totalH = y + 10;
  const groundShell = shells.find((s) => s.id === "ground");
  const datum = groundShell
    ? { y: groundShell.y + groundShell.h, left: GUTTER - 12, right: GUTTER + midW + 12 }
    : null;
  const levelTags = [];
  if (attic) {
    levelTags.push({
      label: truncateLabel(attic.name || "Attic"),
      x: roofAnchor.x - 8,
      y: roofAnchor.y + roofAnchor.h / 2 + 3,
    });
  }
  for (const s of shells) {
    levelTags.push({
      label: truncateLabel(s.floorName || (s.level < 0 ? `B${Math.abs(s.level)}` : `L${s.level}`)),
      x: s.x - 8,
      y: s.y + s.h / 2 + 3,
    });
  }

  return {
    viewBox: { w: totalW, h: totalH },
    tracks: { mid: { x: GUTTER, w: midW } },
    shells,
    roofs,
    rooms,
    meta: {
      datum,
      levelTags,
      chimney: buildChimney(roofAnchor, { x: GUTTER, w: midW }, attic ? 0.80 : 0.72),
      roofStyle: opts.roofStyle || getThermalStyle(null, config?.thresholds),
      roofLabel: null,
      hasAttic: !!attic,
      totalW, totalH,
    },
  };
}

/* --- src/editor-styles.js --- */
const EDITOR_STYLES = `
  :host {
    display: block;
    color: var(--primary-text-color);
  }
  .editor-root {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 4px 0 8px;
  }
  .section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .section-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  }
  .section-title {
    margin: 0;
    font-size: 16px;
    font-weight: 500;
    color: var(--primary-text-color);
    letter-spacing: 0;
  }
  .section-hint {
    font-size: 12px;
    color: var(--secondary-text-color);
    margin: -4px 0 0;
    line-height: 1.45;
  }
  .divider {
    height: 1px;
    background: var(--divider-color);
    margin: 0;
  }

  /* Buttons */
  .btn {
    appearance: none;
    border: 1px solid var(--divider-color);
    background: transparent;
    color: var(--primary-text-color);
    border-radius: 8px;
    padding: 8px 12px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    white-space: nowrap;
    font-family: inherit;
  }
  .btn:hover { background: rgba(var(--rgb-primary-text-color, 255,255,255), 0.04); }
  .btn-primary {
    color: var(--primary-color);
    border-color: color-mix(in srgb, var(--primary-color) 35%, var(--divider-color));
    background: color-mix(in srgb, var(--primary-color) 8%, transparent);
  }
  .btn-small {
    padding: 6px 10px;
    font-size: 12px;
  }

  /* Structure toggles */
  .toggle-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 16px;
  }
  .toggle-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--primary-text-color);
    font-size: 14px;
    cursor: pointer;
    user-select: none;
  }
  .toggle-pill input {
    width: 18px;
    height: 18px;
    margin: 0;
    accent-color: var(--primary-color);
    cursor: pointer;
  }
  .toggle-pill.is-off {
    color: var(--secondary-text-color);
  }

  .row {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    flex-wrap: wrap;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    flex: 1;
  }
  .field label {
    font-size: 12px;
    color: var(--secondary-text-color);
    font-weight: 400;
  }
  select,
  textarea {
    width: 100%;
    box-sizing: border-box;
    background: var(--mdc-text-field-fill-color, var(--input-fill-color, rgba(255,255,255,0.05)));
    color: var(--primary-text-color);
    border: 1px solid var(--divider-color);
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 14px;
    font-family: inherit;
    outline: none;
    min-height: 48px;
  }
  select:focus, textarea:focus {
    border-color: var(--primary-color);
  }
  textarea {
    min-height: 180px;
    resize: vertical;
    font-family: var(--code-font-family, monospace);
    font-size: 12px;
    line-height: 1.45;
  }

  /* Zone blocks */
  .zone-block {
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    background: var(--ha-card-background, var(--card-background-color));
    overflow: hidden;
  }
  .zone-block-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 12px 16px;
    background: transparent;
  }
  .zone-collapse-btn {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 1;
    border: none;
    background: transparent;
    color: inherit;
    padding: 4px 0;
    margin: 0;
    cursor: pointer;
    text-align: left;
    font: inherit;
  }
  .zone-chevron {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--secondary-text-color);
    flex-shrink: 0;
  }
  .zone-block-title {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .zone-name {
    font-size: 15px;
    font-weight: 500;
    color: var(--primary-text-color);
  }
  .zone-count {
    font-size: 12px;
    color: var(--secondary-text-color);
  }
  .zone-header-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }
  .zone-block.is-hidden,
  .room-card.is-hidden {
    opacity: 0.55;
  }
  .auto-hint {
    color: var(--secondary-text-color);
    font-weight: 400;
    font-size: 11px;
  }
  .zone-disabled-note {
    font-size: 12px;
    color: var(--secondary-text-color);
    padding: 0 16px 12px;
    margin-top: -6px;
  }
  .zone-body {
    padding: 0 16px 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .empty-rooms {
    font-size: 13px;
    color: var(--secondary-text-color);
    padding: 4px 0;
  }

  /* Room cards */
  .room-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .room-card {
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    background: var(--secondary-background-color, rgba(255,255,255,0.03));
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .room-card-top {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .room-index {
    width: 24px;
    height: 24px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--primary-color) 18%, transparent);
    color: var(--primary-color);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 11px;
    font-weight: 600;
    flex-shrink: 0;
  }
  .room-card-title {
    flex: 1;
    min-width: 0;
    font-size: 13px;
    font-weight: 500;
    color: var(--primary-text-color);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .room-card-actions {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-left: auto;
  }
  .icon-btn {
    width: 32px;
    height: 32px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--secondary-text-color);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
  }
  .icon-btn:hover:not(:disabled) {
    background: rgba(var(--rgb-primary-text-color, 255,255,255), 0.06);
    color: var(--primary-text-color);
  }
  .icon-btn:disabled {
    opacity: 0.28;
    cursor: default;
  }
  .icon-btn.danger:hover {
    background: rgba(244, 67, 54, 0.12);
    color: var(--error-color, #f44336);
  }
  .icon-btn svg {
    width: 20px;
    height: 20px;
    fill: currentColor;
    display: block;
  }

  .room-fields {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .field-label {
    font-size: 12px;
    color: var(--secondary-text-color);
    margin-bottom: 4px;
    display: block;
  }
  ha-selector, ha-textfield {
    display: block;
    width: 100%;
  }
  .native-input {
    width: 100%;
    box-sizing: border-box;
    background: var(--mdc-text-field-fill-color, var(--input-fill-color, rgba(255,255,255,0.05)));
    color: var(--primary-text-color);
    border: 1px solid var(--outline-color, var(--divider-color));
    border-radius: 10px;
    padding: 10px 12px;
    font-size: 14px;
    font-family: inherit;
    outline: none;
    min-height: 48px;
  }
  .native-input:focus {
    border-color: var(--primary-color);
  }
  .room-name-input {
    flex: 1;
    min-width: 0;
    min-height: 42px;
    padding: 8px 12px;
  }
  .size-row {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .size-row-label {
    margin: 0;
    min-width: 34px;
  }
  .size-segments {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
  }
  .size-seg {
    min-width: 36px;
    height: 32px;
    padding: 0 8px;
    border-radius: 8px;
    border: 1px solid var(--outline-color, var(--divider-color));
    background: transparent;
    color: var(--secondary-text-color);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    font-family: inherit;
  }
  .size-seg:hover {
    background: rgba(var(--rgb-primary-text-color,255,255,255),0.06);
    color: var(--primary-text-color);
  }
  .size-seg.active {
    background: color-mix(in srgb, var(--primary-color) 16%, transparent);
    border-color: color-mix(in srgb, var(--primary-color) 45%, var(--divider-color));
    color: var(--primary-color);
  }

  .yaml-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .yaml-actions {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .yaml-error {
    font-size: 12px;
    color: var(--error-color, #f44336);
    line-height: 1.4;
    min-height: 1.2em;
  }
  .yaml-hint {
    font-size: 12px;
    color: var(--secondary-text-color);
    line-height: 1.4;
    margin-top: 4px;
  }

  @media (max-width: 700px) {
    .room-fields {
      grid-template-columns: 1fr;
      gap: 8px;
    }
  }
`;

/* --- src/house-temp-card.js --- */
class HouseTempCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = null;
    this._hass = null;
    this._lastSnapshot = "";
  }

  static getConfigElement() {
    return document.createElement("house-temp-card-editor");
  }

  static getStubConfig() {
    return {
      title: "House Thermal Profile",
      outside_entity: "",
      thresholds: { ...DEFAULT_THRESHOLDS },
    };
  }

  setConfig(config) {
    this._config = normalizeConfig(config);
    this._lastSnapshot = "";
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._config) return;
    const snap = this._snapshot();
    if (snap !== this._lastSnapshot) {
      this._lastSnapshot = snap;
      this._render();
    }
  }

  getCardSize() {
    if (!this._config) return 4;
    const house = resolveRegistryHouse(this._hass, this._config);
    return Math.max(3, house.floors.length + 2);
  }

  getGridOptions() {
    return { rows: 6, columns: 12, min_rows: 4, min_columns: 6 };
  }

  _snapshot() {
    if (!this._config || !this._hass) return "";
    const ids = new Set();
    if (this._config.outside_entity) ids.add(this._config.outside_entity);
    const house = resolveRegistryHouse(this._hass, this._config);
    for (const room of house.rooms) {
      if (room.entity) ids.add(room.entity);
      if (room.humidity_entity) ids.add(room.humidity_entity);
    }
    if (house.attic) {
      if (house.attic.entity) ids.add(house.attic.entity);
      if (house.attic.humidity_entity) ids.add(house.attic.humidity_entity);
    }
    const prefix = `hass|${getRegistrySignature(this._hass)}|`;
    return prefix + [...ids]
      .map((id) => {
        const s = this._hass.states[id];
        if (!s) return `${id}:missing`;
        const u = s.attributes?.unit_of_measurement || "";
        return `${id}:${s.state}:${u}`;
      })
      .join("|");
  }

  _fireMoreInfo(entityId) {
    if (!entityId) return;
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        bubbles: true,
        composed: true,
        detail: { entityId },
      })
    );
  }

  _hydrateSpec(spec) {
    const info = getEntityDisplay(this._hass, spec.entity, this._config.temperature_unit || "°C");
    let humidityDisplay = "";
    if (spec.humidity_entity && this._hass?.states?.[spec.humidity_entity]) {
      const hState = this._hass.states[spec.humidity_entity];
      const hVal = parseFloat(hState.state);
      if (Number.isFinite(hVal)) {
        const hUnit = hState.attributes?.unit_of_measurement || "%";
        humidityDisplay = `${Math.round(hVal)}${hUnit}`;
      }
    }
    return {
      ...spec,
      value: info.value,
      display: info.display,
      unit: info.unit,
      missing: !!(spec.entity && (info.value === null || info.value === undefined)),
      humidityDisplay,
    };
  }

  _renderLegend() {
    const t = this._config.thresholds;
    return `
      <div class="legend" aria-label="Temperature legend">
        <span class="legend-item"><i class="dot dot-cold"></i>&lt; ${t.cold}°</span>
        <span class="legend-item"><i class="dot dot-comfort"></i>${t.cold}–${t.comfort}°</span>
        <span class="legend-item"><i class="dot dot-warm"></i>${t.comfort}–${t.warm}°</span>
        <span class="legend-item"><i class="dot dot-hot"></i>&gt; ${t.warm}°</span>
      </div>
    `;
  }

  _renderHeader(outside) {
    const title = this._config.title || "House Thermal Profile";

    const outsideBadge = this._config.outside_entity
      ? `
        <div class="badge clickable" id="outside-badge" data-entity="${escapeHtml(this._config.outside_entity)}" title="${escapeHtml(this._config.outside_entity)}">
          <div class="badge-label">Outside</div>
          <div class="badge-value badge-value-outside">${escapeHtml(outside.display)}</div>
        </div>
      `
      : "";

    return `
      <div class="card-header">
        <div class="title-block">
          <div class="card-title">${escapeHtml(title)}</div>
        </div>
        <div class="header-right">
          ${this._renderLegend()}
          ${outsideBadge}
        </div>
      </div>
    `;
  }

  _renderHouseFromModel(model) {
    const { w, h } = model.viewBox;
    const pct = (v, total) => (v / total) * 100;
    const rectStyle = (r) => `left:${pct(r.x,w)}%;top:${pct(r.y,h)}%;width:${pct(r.w,w)}%;height:${pct(r.h,h)}%;`;
    const poly = (pts) => pts.map((p) => p.map((n) => Number(n.toFixed(2))).join(",")).join(" ");

    const roofSvg = (model.roofs || []).map((r) => {
      const points = typeof r.points === "string"
        ? r.points
        : (Array.isArray(r.points) ? poly(r.points) : "");
      if (r.type === "polygon") {
        return `<polygon points="${points}" fill="${r.fill || "rgba(255,255,255,0.04)"}" stroke="${r.stroke || "none"}" stroke-width="${r.strokeWidth ?? 0}" stroke-linejoin="round"></polygon>`;
      }
      if (r.type === "polyline") {
        return `<polyline points="${points}" fill="none" stroke="${r.stroke || "rgba(255,255,255,0.42)"}" stroke-width="${r.strokeWidth ?? 2.5}" stroke-linecap="round" stroke-linejoin="round"></polyline>`;
      }
      return "";
    }).join("");

    const shellSvg = (model.shells || []).filter((s) => s.kind !== "attic").map((s) => {
      const isBelow = s.kind === "basement" || s.kind === "unassigned";
      const stroke = isBelow ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.28)";
      const fill = isBelow ? "rgba(0,0,0,0.44)" : "rgba(255,255,255,0.02)";
      const sw = isBelow ? 1.2 : 1.8;
      const topLine = (s.kind === "core")
        ? `<line x1="${s.x}" y1="${s.y}" x2="${s.x + s.w}" y2="${s.y}" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"></line>`
        : "";
      return `
        <rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"></rect>
        ${topLine}
      `;
    }).join("");

    let groundDatumSvg = "";
    const datum = model.meta?.datum;
    if (datum) {
      const ticks = [];
      for (let tx = datum.left + 4; tx <= datum.right - 4; tx += 12) {
        ticks.push(`<line x1="${tx}" y1="${datum.y + 1}" x2="${tx - 4}" y2="${datum.y + 5}" stroke="rgba(134, 239, 172, 0.25)" stroke-width="1.2"></line>`);
      }
      groundDatumSvg = `
        <line x1="${datum.left}" y1="${datum.y}" x2="${datum.right}" y2="${datum.y}" stroke="rgba(134, 239, 172, 0.42)" stroke-width="2" stroke-linecap="round"></line>
        ${ticks.join("")}
      `;
    }

    const levelSvg = (model.meta?.levelTags || []).map((t) =>
      `<text x="${t.x}" y="${t.y}" text-anchor="end" fill="rgba(255,255,255,0.35)" font-size="9" font-weight="600" font-family="Inter, system-ui, sans-serif">${escapeHtml(t.label)}</text>`
    ).join("");

    const ch = model.meta?.chimney;
    const chimney = ch ? `
      <rect x="${ch.x.toFixed(1)}" y="${ch.y.toFixed(1)}" width="${ch.w}" height="${ch.h.toFixed(1)}" rx="1.5" fill="#1c1c1c" stroke="rgba(255,255,255,0.32)" stroke-width="1.5"></rect>
      <rect x="${(ch.x - 2).toFixed(1)}" y="${(ch.y - 2).toFixed(1)}" width="${ch.w + 4}" height="4" rx="1" fill="#26282d" stroke="rgba(255,255,255,0.40)" stroke-width="1.2"></rect>
    ` : "";

    const roomTiles = (model.rooms || []).map((rm) => {
      const style = getThermalStyle(rm.value, this._config.thresholds);
      const entity = rm.entity || "";
      const clickable = entity ? " clickable" : "";
      const title = entity ? ` title="${escapeHtml(entity)}"` : "";
      const dataEntity = entity ? ` data-entity="${escapeHtml(entity)}"` : "";
      const valueText = rm.missing ? "missing" : escapeHtml(rm.display);
      const humBadge = rm.humidityDisplay
        ? `<span class="room-humidity">${escapeHtml(rm.humidityDisplay)}</span>`
        : "";
      if (rm.isAttic) {
        return `
          <div class="attic-tile${clickable}"${title}${dataEntity}
               style="${rectStyle(rm)}">
            <div class="attic-tile-name" title="${escapeHtml(rm.name)}">${escapeHtml(rm.name)}</div>
            <div class="attic-tile-temp ${rm.missing ? "is-missing" : ""}">${valueText}${humBadge ? ` ${humBadge}` : ""}</div>
          </div>
        `;
      }
      return `
        <div class="room-tile${clickable}"${title}${dataEntity}
             style="${rectStyle(rm)}background:${style.gradient};border-color:${style.border};border-left-color:${style.border};">
          <div class="room-tile-top">
            <div class="room-name" title="${escapeHtml(rm.name)}">${escapeHtml(rm.name)}</div>
            ${humBadge}
          </div>
          <div class="room-temp ${rm.missing ? "is-missing" : ""}">${valueText}</div>
        </div>
      `;
    }).join("");

    const ar = (w / h).toFixed(4);
    return `
      <div class="house-stage" style="aspect-ratio:${w} / ${h}; --htc-ar:${ar};">
        <svg class="house-geo" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          ${shellSvg}
          ${chimney}
          ${roofSvg}
          ${groundDatumSvg}
          ${levelSvg}
        </svg>
        <div class="house-overlay">
          ${roomTiles}
        </div>
      </div>
    `;
  }

  _render() {
    if (!this._config || !this.shadowRoot) return;

    const outside = getEntityDisplay(this._hass, this._config.outside_entity, this._config.temperature_unit || "°C");
    const house = resolveRegistryHouse(this._hass, this._config);
    house.rooms = house.rooms.map((r) => this._hydrateSpec(r));
    if (house.attic) house.attic = this._hydrateSpec(house.attic);

    const thresholds = this._config.thresholds;
    let roofStyle;
    if (house.attic) {
      roofStyle = getThermalStyle(house.attic.value, thresholds);
    } else {
      const topFloorId = house.floors[0]?.id;
      const vals = house.rooms
        .filter((r) => r.floorId === topFloorId && typeof r.value === "number")
        .map((r) => r.value);
      const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      roofStyle = getThermalStyle(avg, thresholds);
    }

    const model = solveFloorsLayout(house, this._config, { roofStyle });

    const hassHasFloors = Object.keys(this._hass?.floors || {}).length > 0;
    const emptyNotice = model.meta?.empty
      ? `<div class="empty-state">${hassHasFloors
          ? "No visible rooms found. Enable rooms or check hidden floors/areas under <strong>Settings → Areas &amp; Zones</strong>."
          : "No floors found in Home Assistant. Set up Floors and Rooms under <strong>Settings → Areas &amp; Zones</strong>."}</div>`
      : "";

    this.shadowRoot.innerHTML = `
      <style>${this._styles()}</style>
      <ha-card>
        <div class="card-inner">
          ${this._renderHeader(outside)}
          ${emptyNotice}
          <div class="house-viewport">
            ${this._renderHouseFromModel(model)}
          </div>
        </div>
      </ha-card>
    `;

    this._bindInteractions();
  }

  _bindInteractions() {
    this.shadowRoot.querySelectorAll("[data-entity]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const entityId = el.getAttribute("data-entity");
        if (entityId) this._fireMoreInfo(entityId);
      });
    });
  }

  _styles() {
    return `
      :host {
        display: block;
        --htc-bg: var(--ha-card-background, #16171a);
        --htc-surface-2: rgba(255,255,255,0.04);
        --htc-border: rgba(255,255,255,0.08);
        --htc-text: #f1f5f9;
        --htc-muted: rgba(255,255,255,0.62);
        --htc-muted-2: rgba(255,255,255,0.42);
        --htc-accent: #38bdf8;
        color: var(--htc-text);
        font-family: var(--ha-card-header-font-family, var(--primary-font-family, "Inter", system-ui, -apple-system, sans-serif));
      }
      ha-card {
        background: var(--htc-bg);
        border: 1px solid var(--htc-border);
        border-radius: 16px;
        box-shadow: none;
        overflow: hidden;
        color: inherit;
      }
      .card-inner {
        padding: 18px 20px 16px;
        box-sizing: border-box;
        overflow-x: clip;
      }
      .house-viewport { width: 100%; overflow: hidden; }
      .empty-state {
        padding: 18px;
        margin-bottom: 12px;
        border: 1px dashed rgba(255,255,255,0.18);
        border-radius: 10px;
        color: var(--htc-muted);
        font-size: 12px;
        line-height: 1.5;
        text-align: center;
      }
      .empty-state strong { color: var(--htc-text); }
      .house-stage {
        position: relative;
        width: 100%;
        max-width: 100%;
        /* Full width, but height stays capped so wide cards never push Sklep off-screen. */
        max-height: clamp(240px, 56vh, 540px);
        margin: 0;
        container-type: inline-size;
      }
      .house-geo {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
        pointer-events: none;
      }
      .house-overlay {
        position: absolute;
        inset: 0;
        pointer-events: none;
      }
      .room-tile {
        position: absolute;
        box-sizing: border-box;
        border: 1px solid rgba(255,255,255,0.2);
        border-left-width: 4px;
        border-radius: 3px;
        padding: 6px 8px 5px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 4px;
        overflow: hidden;
        pointer-events: auto;
        transition: filter 0.15s ease;
        min-width: 0;
      }
      .room-tile-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 6px;
        min-width: 0;
      }
      .room-tile .room-name {
        width: 100%;
        font-size: clamp(9px, 1.35cqw, 12px);
        font-weight: 500;
        color: #e5e7eb;
        line-height: 1.2;
        white-space: normal;
        overflow: hidden;
        text-overflow: ellipsis;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        min-width: 0;
      }
      .room-tile .room-temp {
        width: 100%;
        font-size: clamp(13px, 2.35cqw, 20px);
        font-weight: 700;
        color: #ffffff;
        line-height: 1.1;
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.01em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .room-tile .room-temp.is-missing {
        font-size: clamp(9px, 1.4cqw, 11px);
        font-weight: 600;
        color: #94a3b8;
        text-transform: capitalize;
      }
      .attic-tile {
        position: absolute;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        padding: 0 6px;
        box-sizing: border-box;
        text-align: center;
        overflow: hidden;
        min-width: 0;
        pointer-events: auto;
        color: #fff;
        text-shadow: 0 1px 5px rgba(0,0,0,0.75);
        transition: filter 0.15s ease;
      }
      .attic-tile .attic-tile-name {
        max-width: 100%;
        font-size: clamp(10px, 1.4cqw, 13px);
        font-weight: 600;
        color: rgba(255,255,255,0.95);
        line-height: 1.2;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .attic-tile .attic-tile-temp {
        font-size: clamp(14px, 2.2cqw, 19px);
        font-weight: 700;
        line-height: 1.1;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .attic-tile .attic-tile-temp.is-missing {
        font-size: clamp(10px, 1.4cqw, 12px);
        font-weight: 600;
        color: #cbd5e1;
        text-transform: capitalize;
      }
      .clickable { cursor: pointer; }
      .clickable:focus-visible { outline: 2px solid var(--htc-accent); outline-offset: 2px; }
      .clickable:hover { filter: brightness(1.08); }
      .card-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
        flex-wrap: wrap;
      }
      .header-right {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .title-block { min-width: 0; }
      .card-title {
        font-size: 18px;
        font-weight: 600;
        line-height: 1.2;
        color: #f8fafc;
        letter-spacing: -0.01em;
        margin: 0;
      }
      .legend {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        color: var(--htc-muted);
        font-size: 11px;
      }
      .legend-item {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
      }
      .dot {
        width: 10px;
        height: 10px;
        border-radius: 999px;
        display: inline-block;
        flex-shrink: 0;
      }
      .dot-cold { background: #3b82f6; }
      .dot-comfort { background: #22c55e; }
      .dot-warm { background: #f59e0b; }
      .dot-hot { background: #ef4444; }
      .badge {
        padding: 7px 10px;
        border-radius: 10px;
        background: var(--htc-surface-2);
        border: 1px solid rgba(255,255,255,0.10);
        min-width: 92px;
        box-sizing: border-box;
      }
      .badge-label {
        font-size: 9px;
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--htc-muted-2);
        margin-bottom: 3px;
        line-height: 1.2;
      }
      .badge-value {
        font-size: 14px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        line-height: 1.2;
        white-space: nowrap;
      }
      .badge-value-outside { color: #7dd3fc; }
      .room-humidity {
        font-size: clamp(8px, 1.1cqw, 10px);
        font-weight: 500;
        color: rgba(147, 197, 253, 0.9);
        white-space: nowrap;
        flex-shrink: 0;
        line-height: 1.2;
      }

      @media (max-width: 640px) {
        .card-inner { padding: 14px; }
        .card-header { flex-direction: column; align-items: flex-start; }
        .legend { gap: 8px; }
      }
    `;
  }
}

/* --- src/house-temp-card-editor.js --- */
const GENERAL_SCHEMA = [
  { name: "title", selector: { text: {} } },
  { name: "outside_entity", selector: { entity: { domain: "sensor" } } },
  { name: "temperature_unit", selector: { text: {} } },
];

const GENERAL_LABELS = {
  title: "Card Title",
  outside_entity: "Outside Temperature Sensor (optional)",
  temperature_unit: "Temperature Unit Override (optional, e.g. °C)",
};

const THRESHOLD_SCHEMA = [
  {
    type: "grid",
    name: "",
    schema: [
      { name: "cold", selector: { number: { min: -50, max: 60, step: 0.5, mode: "box", unit_of_measurement: "°" } } },
      { name: "comfort", selector: { number: { min: -50, max: 60, step: 0.5, mode: "box", unit_of_measurement: "°" } } },
      { name: "warm", selector: { number: { min: -50, max: 60, step: 0.5, mode: "box", unit_of_measurement: "°" } } },
    ],
  },
];

const THRESHOLD_LABELS = {
  cold: "Cold below",
  comfort: "Comfort up to",
  warm: "Warm up to (above = hot)",
};

function cloneConfig(config) {
  return normalizeConfig(deepClone(config || {}));
}

function orderByIds(items, ids, getId) {
  if (!Array.isArray(ids) || ids.length === 0) return items.slice();
  const index = new Map(ids.map((id, i) => [id, i]));
  return items.slice().sort((a, b) => {
    const ai = index.has(getId(a)) ? index.get(getId(a)) : ids.length;
    const bi = index.has(getId(b)) ? index.get(getId(b)) : ids.length;
    return ai - bi;
  });
}

class HouseTempCardEditor extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    // Prevent HA global shortcuts (e.g. 'd', 'e', 'c') from firing while typing in Shadow DOM inputs.
    const stopKeyLeak = (e) => {
      const path = typeof e.composedPath === "function" ? e.composedPath() : [e.target];
      const inTextInput = path.some((node) => {
        const tag = node?.tagName;
        return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "HA-TEXTFIELD" || tag === "HA-SELECTOR";
      });
      if (inTextInput) {
        e.stopPropagation();
      }
    };
    this.shadowRoot.addEventListener("keydown", stopKeyLeak);
    this.shadowRoot.addEventListener("keyup", stopKeyLeak);
    this.shadowRoot.addEventListener("keypress", stopKeyLeak);
    this._config = null;
    this._hass = null;
    this._initialized = false;
    this._yamlDraft = "";
    this._yamlError = "";
    this._collapsedHassFloors = new Set();
    this._lastFloorsSig = "";
  }

  setConfig(config) {
    this._config = cloneConfig(config);
    if (!this._initialized) {
      this._build();
      this._initialized = true;
    }
    this._sync();
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._initialized) return;
    const generalForm = this.shadowRoot.getElementById("general-form");
    if (generalForm) generalForm.hass = hass;
    const thresholdForm = this.shadowRoot.getElementById("threshold-form");
    if (thresholdForm) thresholdForm.hass = hass;
    this.shadowRoot.querySelectorAll("ha-selector").forEach((el) => {
      el.hass = hass;
    });
    const sig = this._getFloorsSig();
    if (sig !== this._lastFloorsSig) {
      this._lastFloorsSig = sig;
      this._sync();
    }
  }

  _emitConfig() {
    this._config = cloneConfig(this._config);
    this.dispatchEvent(
      new CustomEvent("config-changed", {
        bubbles: true,
        composed: true,
        detail: { config: this._config },
      })
    );
  }

  _update(patch) {
    this._config = cloneConfig({ ...this._config, ...patch });
    this._sync();
    this._emitConfig();
  }

  _updateThresholds(value) {
    this._config = cloneConfig({
      ...this._config,
      thresholds: { ...this._config.thresholds, ...value },
    });
    this._sync();
    this._emitConfig();
  }

  _updateFloors(patch) {
    this._config = cloneConfig({
      ...this._config,
      floors: { ...this._config.floors, ...patch },
    });
    this._sync();
    this._emitConfig();
  }

  _setFloorOverride(floorId, patch, rerender = true) {
    const floors = deepClone(this._config.floors);
    floors.overrides = { ...(floors.overrides || {}) };
    const next = { ...(floors.overrides[floorId] || {}), ...patch };
    for (const [k, v] of Object.entries(patch)) {
      if (v === "" || v === undefined || v === null) delete next[k];
      if (k === "area_order" && Array.isArray(v) && v.length === 0) delete next[k];
    }
    if (Object.keys(next).length) floors.overrides[floorId] = next;
    else delete floors.overrides[floorId];
    this._config = cloneConfig({ ...this._config, floors });
    if (rerender) this._renderFloorsEditor();
    this._refreshYamlPreview();
    this._emitConfig();
  }

  _setAreaOverride(floorId, areaId, patch, rerender = false) {
    const floors = deepClone(this._config.floors);
    floors.overrides = { ...(floors.overrides || {}) };
    const floorOverride = { ...(floors.overrides[floorId] || {}) };
    const areas = { ...(floorOverride.areas || {}) };
    const next = { ...(areas[areaId] || {}), ...patch };
    for (const [k, v] of Object.entries(patch)) {
      if (v === "" || v === undefined || v === null) delete next[k];
    }
    if (Object.keys(next).length) areas[areaId] = next;
    else delete areas[areaId];
    if (Object.keys(areas).length) floorOverride.areas = areas;
    else delete floorOverride.areas;
    if (Object.keys(floorOverride).length) floors.overrides[floorId] = floorOverride;
    else delete floors.overrides[floorId];
    this._config = cloneConfig({ ...this._config, floors });
    if (rerender) this._renderFloorsEditor();
    this._refreshYamlPreview();
    this._emitConfig();
  }

  _moveFloorOrder(floorId, delta) {
    const ordered = getHassFloors(this._hass).map((f) => f.floor_id);
    const current = (this._config.floors?.order || []).filter((id) => ordered.includes(id));
    const effective = current.length ? [...current, ...ordered.filter((id) => !current.includes(id))] : ordered;
    const idx = effective.indexOf(floorId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= effective.length) return;
    const [item] = effective.splice(idx, 1);
    effective.splice(target, 0, item);
    this._updateFloors({ order: effective });
  }

  _effectiveAreaOrder(floorId, areas) {
    const fc = this._config?.floors || {};
    const fOverride = fc.overrides?.[floorId] || {};
    const perFloor = Array.isArray(fOverride.area_order) ? fOverride.area_order : [];
    const global = Array.isArray(fc.area_order) ? fc.area_order : [];
    const order = perFloor.length ? perFloor : global;
    return orderByIds(areas, order, (a) => a.area_id).map((a) => a.area_id);
  }

  _moveAreaOrder(floorId, areaId, delta) {
    const allAreas = getHassAreas(this._hass);
    const areas = floorId === UNASSIGNED_FLOOR_ID
      ? allAreas.filter((a) => !a.floor_id || !getHassFloors(this._hass).some((f) => f.floor_id === a.floor_id))
      : allAreas.filter((a) => a.floor_id === floorId);
    const effective = this._effectiveAreaOrder(floorId, areas);
    const idx = effective.indexOf(areaId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= effective.length) return;
    const next = effective.slice();
    const [item] = next.splice(idx, 1);
    next.splice(target, 0, item);
    this._setFloorOverride(floorId, { area_order: next }, true);
  }
  _build() {
    this.shadowRoot.innerHTML = `
      <style>${EDITOR_STYLES}</style>
      <div class="editor-root">

        <div class="section">
          <div class="section-header">
            <h3 class="section-title">General</h3>
          </div>
          <ha-form id="general-form"></ha-form>
        </div>

        <div class="divider"></div>

        <div class="section" id="floors-section">
          <div class="section-header">
            <h3 class="section-title">Home Assistant Floors &amp; Rooms</h3>
          </div>
          <p class="section-hint">Floors and rooms are read automatically from Home Assistant (Settings → Areas &amp; Zones). Use the arrows to change room position on a floor. Temperature and humidity sensors are auto-detected from each area's sensor setting and its assigned entities.</p>
          <div class="field" style="max-width:420px;">
            <label for="attic-area-select">Attic / roof room (optional)</label>
            <select id="attic-area-select" aria-label="Attic / roof room"></select>
            <div class="section-hint" style="margin:0;">Shown inside the roof instead of its floor row. Its temperature sets the roof color; when none is selected the roof uses the top floor average.</div>
          </div>
          <label class="toggle-pill">
            <input type="checkbox" id="toggle-include-unassigned" />
            Include areas without a floor
          </label>
          <div id="floors-editor" class="section" style="gap:10px;"></div>
        </div>

        <div class="divider"></div>

        <div class="section">
          <div class="section-header">
            <h3 class="section-title">Temperature Thresholds</h3>
          </div>
          <p class="section-hint">Colors: blue below Cold, green up to Comfort, amber up to Warm, red above Warm.</p>
          <ha-form id="threshold-form"></ha-form>
        </div>

        <div class="divider"></div>

        <div class="section">
          <div class="yaml-header">
            <div>
              <h3 class="section-title">YAML/JSON Config (Advanced / Fallback)</h3>
              <div class="yaml-hint">Paste or edit the raw config JSON, then click Apply. Use this as a fallback when visual controls are not enough.</div>
            </div>
            <div class="yaml-actions">
              <button type="button" class="btn btn-small" id="refresh-yaml-btn">Refresh</button>
              <button type="button" class="btn btn-small btn-primary" id="apply-yaml-btn">Apply</button>
            </div>
          </div>
          <textarea id="yaml-textarea" spellcheck="false"></textarea>
          <div id="yaml-error" class="yaml-error"></div>
        </div>
      </div>
    `;

    // General form
    const generalForm = this.shadowRoot.getElementById("general-form");
    if (generalForm) {
      generalForm.schema = GENERAL_SCHEMA;
      generalForm.computeLabel = (s) => GENERAL_LABELS[s.name] || s.name;
      generalForm.hass = this._hass;
      generalForm.addEventListener("value-changed", (e) => {
        e.stopPropagation();
        const v = e.detail.value || {};
        this._config = cloneConfig({ ...this._config, ...v });
        this._emitConfig();
        this._refreshYamlPreview();
      });
    }

    // Threshold form
    const thresholdForm = this.shadowRoot.getElementById("threshold-form");
    if (thresholdForm) {
      thresholdForm.schema = THRESHOLD_SCHEMA;
      thresholdForm.computeLabel = (s) => THRESHOLD_LABELS[s.name] || s.name;
      thresholdForm.hass = this._hass;
      thresholdForm.addEventListener("value-changed", (e) => {
        e.stopPropagation();
        const v = e.detail.value || {};
        this._updateThresholds(v);
      });
    }

    this.shadowRoot.getElementById("toggle-include-unassigned")?.addEventListener("change", (e) => {
      this._updateFloors({ include_unassigned: !!e.target.checked });
    });

    this.shadowRoot.getElementById("attic-area-select")?.addEventListener("change", (e) => {
      this._updateFloors({ attic_area: e.target.value });
    });

    // YAML/JSON fallback
    this.shadowRoot.getElementById("refresh-yaml-btn")?.addEventListener("click", () => {
      this._refreshYamlPreview(true);
    });
    this.shadowRoot.getElementById("apply-yaml-btn")?.addEventListener("click", () => {
      this._applyYamlDraft();
    });
  }

  _sync() {
    if (!this._config || !this._initialized) return;

    const generalForm = this.shadowRoot.getElementById("general-form");
    if (generalForm) {
      generalForm.hass = this._hass;
      generalForm.data = {
        title: this._config.title || "",
        outside_entity: this._config.outside_entity || "",
        temperature_unit: this._config.temperature_unit || "",
      };
    }

    const thresholdForm = this.shadowRoot.getElementById("threshold-form");
    if (thresholdForm) {
      thresholdForm.hass = this._hass;
      thresholdForm.data = { ...this._config.thresholds };
    }

    const includeToggle = this.shadowRoot.getElementById("toggle-include-unassigned");
    if (includeToggle) includeToggle.checked = !!this._config.floors?.include_unassigned;

    this._syncAtticSelect();

    const sig = this._getFloorsSig();
    if (sig !== this._lastFloorsSig) {
      this._lastFloorsSig = sig;
      this._renderFloorsEditor();
    }

    this._refreshYamlPreview();
  }

  _syncAtticSelect() {
    const sel = this.shadowRoot.getElementById("attic-area-select");
    if (!sel) return;
    const floors = getHassFloors(this._hass);
    const floorName = (id) => floors.find((f) => f.floor_id === id)?.name || "No floor";
    const areas = getHassAreas(this._hass).slice().sort((a, b) => {
      const fa = floorName(a.floor_id);
      const fb = floorName(b.floor_id);
      return fa.localeCompare(fb) || String(a.name || a.area_id).localeCompare(String(b.name || b.area_id));
    });
    const current = this._config?.floors?.attic_area || "";
    const options = [`<option value="">None (use top floor average)</option>`];
    for (const area of areas) {
      const selected = area.area_id === current ? " selected" : "";
      options.push(`<option value="${escapeHtml(area.area_id)}"${selected}>${escapeHtml(`${floorName(area.floor_id)} / ${area.name || area.area_id}`)}</option>`);
    }
    if (current && !areas.some((a) => a.area_id === current)) {
      options.push(`<option value="${escapeHtml(current)}" selected>${escapeHtml(current)} (not found in HA)</option>`);
    }
    sel.innerHTML = options.join("");
    sel.value = current;
  }

  _getFloorsSig() {
    const fc = this._config?.floors || {};
    const shape = {};
    for (const [fid, fo] of Object.entries(fc.overrides || {})) {
      const areas = {};
      for (const [aid, ao] of Object.entries(fo.areas || {})) {
        if (ao.hidden !== undefined) {
          areas[aid] = { hidden: !!ao.hidden };
        }
      }
      shape[fid] = { hidden: !!fo.hidden, area_order: fo.area_order || [], areas };
    }
    return `${getRegistrySignature(this._hass)}|${JSON.stringify({
      include_unassigned: !!fc.include_unassigned,
      hidden: fc.hidden || [],
      hidden_areas: fc.hidden_areas || [],
      order: fc.order || [],
      area_order: fc.area_order || [],
      attic_area: fc.attic_area || "",
      shape,
    })}`;
  }

  _renderHassAreaRow(floorId, area, areaOverride, resolved, hidden, isFirst, isLast, isAttic = false) {
    const key = `${floorId}|${area.area_id}`;
    const name = (areaOverride?.name || "").replace(/"/g, "&quot;");
    const entity = (areaOverride?.entity || "").replace(/"/g, "&quot;");
    const humidityEntity = (areaOverride?.humidity_entity || "").replace(/"/g, "&quot;");
    return `
      <div class="room-card${hidden ? " is-hidden" : ""}"${isAttic ? ' data-attic-room="true"' : ""}>
        ${isAttic ? `<div class="section-hint" style="margin:0;">Shown in the roof (attic).</div>` : ""}
        <div class="room-card-top">
          <input class="native-input room-name-input" type="text" value="${name}"
            placeholder="${escapeHtml(area.name || area.area_id)} (from Home Assistant)"
            aria-label="Room name override" data-hass-area-name="${escapeHtml(key)}" />
          <div class="room-card-actions">
            <button type="button" class="icon-btn" title="Move left" aria-label="Move room left" data-hass-area-move="${escapeHtml(key)}" data-hass-area-delta="-1" ${isFirst ? "disabled" : ""}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.41,16.58L10.83,12L15.41,7.41L14,6L8,12L14,18L15.41,16.58Z"/></svg>
            </button>
            <button type="button" class="icon-btn" title="Move right" aria-label="Move room right" data-hass-area-move="${escapeHtml(key)}" data-hass-area-delta="1" ${isLast ? "disabled" : ""}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z"/></svg>
            </button>
            <label class="toggle-pill">
              <input type="checkbox" data-hass-area-visible="${escapeHtml(key)}" ${hidden ? "" : "checked"} />
              Show
            </label>
          </div>
        </div>
        <div class="room-fields">
          <div class="field">
            <label>Temperature sensor <span class="auto-hint">Auto: ${escapeHtml(resolved?.entity || "none found")}</span></label>
            <div class="entity-picker-host"
              data-hass-entity-key="${escapeHtml(key)}"
              data-hass-entity-kind="entity"
              data-hass-entity-value="${entity}"></div>
          </div>
          <div class="field">
            <label>Humidity sensor (optional) <span class="auto-hint">Auto: ${escapeHtml(resolved?.humidity_entity || "none found")}</span></label>
            <div class="entity-picker-host"
              data-hass-entity-key="${escapeHtml(key)}"
              data-hass-entity-kind="humidity_entity"
              data-hass-entity-value="${humidityEntity}"></div>
          </div>
        </div>
      </div>
    `;
  }

  _renderHassFloorBlock({ id, name, level, areas, floorOverride, hidden, canMove, isFirst, isLast, resolvedByKey, hiddenAreas, isUnassigned }) {
    const label = floorOverride?.name || name || id;
    const collapsed = this._collapsedHassFloors.has(id);
    const levelText = isUnassigned
      ? "No floor assigned"
      : (typeof level === "number" ? `Level ${level}` : "No level");
    const chevron = collapsed
      ? `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z"/></svg>`
      : `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z"/></svg>`;
    const rows = areas.length
      ? areas.map((area, idx) => this._renderHassAreaRow(
          id,
          area,
          floorOverride?.areas?.[area.area_id],
          resolvedByKey.get(`${id}::${area.area_id}`),
          hiddenAreas.has(area.area_id) || !!floorOverride?.areas?.[area.area_id]?.hidden,
          idx === 0,
          idx === areas.length - 1,
          this._config.floors?.attic_area === area.area_id,
        )).join("")
      : `<div class="empty-rooms">No rooms/areas assigned to this floor in Home Assistant.</div>`;
    return `
      <div class="zone-block${hidden ? " is-hidden" : ""}" data-hass-floor="${escapeHtml(id)}">
        <div class="zone-block-header">
          <button type="button" class="zone-collapse-btn" data-toggle-hass-floor="${escapeHtml(id)}" aria-expanded="${collapsed ? "false" : "true"}">
            <span class="zone-chevron">${chevron}</span>
            <span class="zone-name">${escapeHtml(label)}</span>
            <span class="zone-count">${levelText} · ${areas.length} room${areas.length === 1 ? "" : "s"}</span>
          </button>
          <div class="zone-header-actions">
            ${canMove ? `
              <button type="button" class="icon-btn" title="Move up" aria-label="Move floor up" data-hass-floor-move="${escapeHtml(id)}" data-hass-floor-delta="-1" ${isFirst ? "disabled" : ""}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z"/></svg>
              </button>
              <button type="button" class="icon-btn" title="Move down" aria-label="Move floor down" data-hass-floor-move="${escapeHtml(id)}" data-hass-floor-delta="1" ${isLast ? "disabled" : ""}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z"/></svg>
              </button>
            ` : ""}
            ${isUnassigned ? "" : `
              <label class="toggle-pill">
                <input type="checkbox" data-hass-floor-visible="${escapeHtml(id)}" ${hidden ? "" : "checked"} />
                Show
              </label>
            `}
          </div>
        </div>
        ${!collapsed ? `
          <div class="zone-body">
            <div class="field" style="max-width:360px;">
              <label>Floor name override (optional)</label>
              <input class="native-input" type="text" value="${escapeHtml(floorOverride?.name || "")}"
                placeholder="${escapeHtml(name || id)} (from Home Assistant)"
                data-hass-floor-name="${escapeHtml(id)}" />
            </div>
            ${isUnassigned ? `<div class="section-hint" style="margin:0;">Enable "Include areas without a floor" above to show these areas on the card.</div>` : ""}
            <div class="room-list">${rows}</div>
          </div>
        ` : ""}
      </div>
    `;
  }

  _renderFloorsEditor() {
    const container = this.shadowRoot.getElementById("floors-editor");
    if (!container) return;

    const floors = getHassFloors(this._hass);
    const areas = getHassAreas(this._hass);
    const house = resolveRegistryHouse(this._hass, this._config);
    const resolvedByKey = new Map(house.rooms.map((r) => [r.key, r]));
    if (house.attic) resolvedByKey.set(house.attic.key, house.attic);
    const fc = this._config.floors || {};
    const overrides = fc.overrides || {};
    const hiddenFloors = new Set(fc.hidden || []);
    const hiddenAreas = new Set(fc.hidden_areas || []);
    const explicitOrder = (fc.order || []).filter((id) => floors.some((f) => f.floor_id === id));
    const orderedIds = [...explicitOrder, ...floors.map((f) => f.floor_id).filter((id) => !explicitOrder.includes(id))];
    const displayFloors = orderedIds.map((id) => floors.find((f) => f.floor_id === id)).filter(Boolean);

    let html = "";
    if (!displayFloors.length) {
      html += `<div class="empty-rooms">No Home Assistant floors found. Create floors under Settings → Areas &amp; Zones.</div>`;
    }
    displayFloors.forEach((floor, idx) => {
      const floorAreas = areas.filter((a) => a.floor_id === floor.floor_id);
      const orderedAreas = orderByIds(floorAreas, this._effectiveAreaOrder(floor.floor_id, floorAreas), (a) => a.area_id);
      html += this._renderHassFloorBlock({
        id: floor.floor_id,
        name: floor.name,
        level: floor.level,
        areas: orderedAreas,
        floorOverride: overrides[floor.floor_id] || {},
        hidden: hiddenFloors.has(floor.floor_id) || !!overrides[floor.floor_id]?.hidden,
        canMove: displayFloors.length > 1,
        isFirst: idx === 0,
        isLast: idx === displayFloors.length - 1,
        resolvedByKey,
        hiddenAreas,
        isUnassigned: false,
      });
    });
    const unassigned = areas.filter((a) => !a.floor_id || !floors.some((f) => f.floor_id === a.floor_id));
    if (unassigned.length) {
      const orderedUnassigned = orderByIds(unassigned, this._effectiveAreaOrder(UNASSIGNED_FLOOR_ID, unassigned), (a) => a.area_id);
      html += this._renderHassFloorBlock({
        id: UNASSIGNED_FLOOR_ID,
        name: "Areas without a floor",
        level: null,
        areas: orderedUnassigned,
        floorOverride: overrides[UNASSIGNED_FLOOR_ID] || {},
        hidden: false,
        canMove: false,
        isFirst: true,
        isLast: true,
        resolvedByKey,
        hiddenAreas,
        isUnassigned: true,
      });
    }
    container.innerHTML = html;

    container.querySelectorAll("[data-toggle-hass-floor]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-toggle-hass-floor");
        if (this._collapsedHassFloors.has(id)) this._collapsedHassFloors.delete(id);
        else this._collapsedHassFloors.add(id);
        this._renderFloorsEditor();
      });
    });
    container.querySelectorAll("[data-hass-floor-visible]").forEach((input) => {
      input.addEventListener("change", (e) => {
        const id = input.getAttribute("data-hass-floor-visible");
        const hidden = !e.target.checked;
        const current = new Set(this._config.floors?.hidden || []);
        if (hidden) current.add(id); else current.delete(id);
        const floorsCfg = deepClone(this._config.floors);
        if (floorsCfg.overrides?.[id]?.hidden !== undefined) {
          delete floorsCfg.overrides[id].hidden;
          if (!Object.keys(floorsCfg.overrides[id]).length) delete floorsCfg.overrides[id];
        }
        this._updateFloors({ hidden: [...current], overrides: floorsCfg.overrides || {} });
      });
    });
    container.querySelectorAll("[data-hass-floor-name]").forEach((input) => {
      const handler = (e) => {
        this._setFloorOverride(input.getAttribute("data-hass-floor-name"), { name: e.target.value }, false);
      };
      input.addEventListener("input", handler);
      input.addEventListener("change", handler);
    });
    container.querySelectorAll("[data-hass-floor-move]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._moveFloorOrder(btn.getAttribute("data-hass-floor-move"), Number(btn.getAttribute("data-hass-floor-delta")));
      });
    });
    container.querySelectorAll("[data-hass-area-visible]").forEach((input) => {
      input.addEventListener("change", (e) => {
        const [floorId, areaId] = input.getAttribute("data-hass-area-visible").split("|");
        const hidden = !e.target.checked;
        const current = new Set(this._config.floors?.hidden_areas || []);
        if (hidden) current.add(areaId); else current.delete(areaId);
        const floorsCfg = deepClone(this._config.floors);
        const areaOverride = floorsCfg.overrides?.[floorId]?.areas?.[areaId];
        if (areaOverride?.hidden !== undefined) {
          delete areaOverride.hidden;
          if (!Object.keys(areaOverride).length) delete floorsCfg.overrides[floorId].areas[areaId];
          if (!Object.keys(floorsCfg.overrides[floorId].areas || {}).length) delete floorsCfg.overrides[floorId].areas;
          if (!Object.keys(floorsCfg.overrides[floorId] || {}).length) delete floorsCfg.overrides[floorId];
        }
        this._updateFloors({ hidden_areas: [...current], overrides: floorsCfg.overrides || {} });
      });
    });
    container.querySelectorAll("[data-hass-area-name]").forEach((input) => {
      const handler = (e) => {
        const [floorId, areaId] = input.getAttribute("data-hass-area-name").split("|");
        this._setAreaOverride(floorId, areaId, { name: e.target.value }, false);
      };
      input.addEventListener("input", handler);
      input.addEventListener("change", handler);
    });
    container.querySelectorAll("[data-hass-area-move]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [floorId, areaId] = btn.getAttribute("data-hass-area-move").split("|");
        this._moveAreaOrder(floorId, areaId, Number(btn.getAttribute("data-hass-area-delta")));
      });
    });

    container.querySelectorAll(".entity-picker-host").forEach((host) => {
      const [floorId, areaId] = host.getAttribute("data-hass-entity-key").split("|");
      const kind = host.getAttribute("data-hass-entity-kind");
      const value = host.getAttribute("data-hass-entity-value") || "";
      const selectorEl = document.createElement("ha-selector");
      selectorEl.hass = this._hass;
      selectorEl.selector = {
        entity: { domain: "sensor", device_class: kind === "humidity_entity" ? "humidity" : "temperature" },
      };
      selectorEl.value = value || undefined;
      selectorEl.label = kind === "humidity_entity" ? "Humidity sensor override" : "Temperature sensor override";
      selectorEl.addEventListener("value-changed", (e) => {
        e.stopPropagation();
        const next = e.detail?.value || "";
        this._setAreaOverride(floorId, areaId, { [kind]: next }, false);
        host.setAttribute("data-hass-entity-value", next);
      });
      host.innerHTML = "";
      host.appendChild(selectorEl);
    });
  }

  _refreshYamlPreview(force = false) {
    const ta = this.shadowRoot.getElementById("yaml-textarea");
    if (!ta) return;
    const active = this.shadowRoot.activeElement === ta;
    if (active && !force) return;
    this._yamlDraft = JSON.stringify(this._config || {}, null, 2);
    ta.value = this._yamlDraft;
    this._setYamlError("");
  }

  _setYamlError(msg) {
    this._yamlError = msg || "";
    const el = this.shadowRoot.getElementById("yaml-error");
    if (el) el.textContent = this._yamlError;
  }

  _applyYamlDraft() {
    const ta = this.shadowRoot.getElementById("yaml-textarea");
    if (!ta) return;
    try {
      const parsed = JSON.parse(ta.value);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Config must be a JSON object.");
      }
      this._config = cloneConfig(parsed);
      this._lastFloorsSig = "";
      this._sync();
      this._emitConfig();
      this._setYamlError("");
    } catch (err) {
      this._setYamlError(`Invalid JSON: ${err?.message || err}`);
    }
  }
}

/* --- src/index.js --- */
if (!customElements.get(CARD_TAG)) {
  customElements.define(CARD_TAG, HouseTempCard);
}
if (!customElements.get(EDITOR_TAG)) {
  customElements.define(EDITOR_TAG, HouseTempCardEditor);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === CARD_TAG)) {
  window.customCards.push({
    type: CARD_TAG,
    name: "House Temp Card",
    preview: true,
    description: "2D house cross-section card showing live room temperatures with thermal color coding.",
    documentationURL: "https://github.com/iuarchbtw/houseSlice-card",
  });
}

console.info(
  `%c HOUSE-TEMP-CARD %c v${CARD_VERSION} (${CARD_BUILD_DATE}) `,
  "color: #0b0f14; background: #7dd3fc; font-weight: 700; padding: 2px 6px; border-radius: 4px 0 0 4px;",
  "color: #e1e1e1; background: #1c1c1c; font-weight: 600; padding: 2px 6px; border-radius: 0 4px 4px 0;"
);
