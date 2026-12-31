import {
  DEFAULT_FLOORS_CONFIG,
  DEFAULT_ROOMS,
  DEFAULT_STRUCTURE,
  DEFAULT_THRESHOLDS,
  SOURCE_MODES,
  ZONE_ORDER,
} from "./constants.js";

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

export function toNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function normalizeThresholds(input) {
  const t = input && typeof input === "object" ? input : {};
  const cold = toNumber(t.cold, DEFAULT_THRESHOLDS.cold);
  const comfort = toNumber(t.comfort, DEFAULT_THRESHOLDS.comfort);
  const warm = toNumber(t.warm, DEFAULT_THRESHOLDS.warm);
  // Ensure sane ordering; fall back to defaults if broken.
  if (cold < comfort && comfort < warm) {
    return { cold, comfort, warm };
  }
  return { ...DEFAULT_THRESHOLDS };
}

const VALID_BASEMENT_ALIGNS = new Set(["left", "middle", "right", "full"]);

export function normalizeStructure(input) {
  const s = input && typeof input === "object" ? input : {};
  const alignRaw = typeof s.basement_align === "string" ? s.basement_align.toLowerCase() : "middle";
  return {
    left_wing: typeof s.left_wing === "boolean" ? s.left_wing : DEFAULT_STRUCTURE.left_wing,
    right_wing: typeof s.right_wing === "boolean" ? s.right_wing : DEFAULT_STRUCTURE.right_wing,
    upper_floor: typeof s.upper_floor === "boolean" ? s.upper_floor : DEFAULT_STRUCTURE.upper_floor,
    basement: typeof s.basement === "boolean" ? s.basement : DEFAULT_STRUCTURE.basement,
    basement_align: VALID_BASEMENT_ALIGNS.has(alignRaw) ? alignRaw : "middle",
  };
}

function normalizeRoom(room, index) {
  const r = room && typeof room === "object" ? room : {};
  const name = typeof r.name === "string" && r.name.trim() ? r.name.trim() : `Room ${index + 1}`;
  const entity = typeof r.entity === "string" ? r.entity.trim() : "";
  const humidity_entity = typeof r.humidity_entity === "string" ? r.humidity_entity.trim() : "";
  const rawSize = Number(r.size);
  const size = Number.isFinite(rawSize) ? Math.min(6, Math.max(1, Math.round(rawSize))) : 1;
  return humidity_entity ? { name, entity, humidity_entity, size } : { name, entity, size };
}

export function normalizeRooms(input) {
  const src = input && typeof input === "object" ? input : {};
  const out = {};
  // Accept basement_middle as alias for basement (middle).
  const aliasMap = { basement_middle: "basement" };

  for (const zone of ZONE_ORDER) {
    const raw = src[zone] ?? (zone === "basement" ? src.basement_middle : undefined);
    const fallback = DEFAULT_ROOMS[zone];
    const list = Array.isArray(raw) ? raw : fallback;
    out[zone] = (Array.isArray(list) ? list : []).map((r, i) => normalizeRoom(r, i));
  }
  // Preserve unknown zones? No.
  return out;
}

const SOURCE_MODE_SET = new Set(SOURCE_MODES);

export function detectSource(config) {
  const c = config && typeof config === "object" ? config : {};
  if (SOURCE_MODE_SET.has(c.source) && c.source !== "auto") return c.source;
  const hasLegacy = ["rooms", "structure", "layout"].some((k) => c[k] !== undefined && c[k] !== null);
  const hasNative = ["floors", "floor_order", "hidden_floors", "hidden_areas", "include_unassigned_areas"].some(
    (k) => c[k] !== undefined && c[k] !== null
  );
  // Existing manual configs keep working untouched; everything else uses HA Floors & Areas.
  return hasLegacy && !hasNative ? "legacy" : "hass";
}

function stringArray(value) {
  return Array.isArray(value)
    ? value.filter((v) => typeof v === "string" && v.trim()).map((v) => v.trim())
    : [];
}

function normalizeAreaOverride(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  const sizeRaw = Number(o.size);
  const size = Number.isFinite(sizeRaw) ? clamp(Math.round(sizeRaw), 1, 6) : null;
  const out = {};
  if (typeof o.name === "string" && o.name.trim()) out.name = o.name.trim();
  if (typeof o.entity === "string") out.entity = o.entity.trim();
  if (typeof o.humidity_entity === "string") out.humidity_entity = o.humidity_entity.trim();
  if (typeof o.hidden === "boolean") out.hidden = o.hidden;
  if (size !== null) out.size = size;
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

export function normalizeFloorsConfig(input, config) {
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
    hidden_areas: stringArray(src.hidden_areas),
    area_order: stringArray(src.area_order),
    order: stringArray(src.order ?? c.floor_order),
    overrides,
  };
}

export function normalizeConfig(config) {
  const c = config && typeof config === "object" ? config : {};
  const source = detectSource(c);
  const base = {
    type: c.type || "custom:house-temp-card",
    source,
    title: typeof c.title === "string" && c.title.trim() ? c.title : "House Thermal Profile",
    subtitle: typeof c.subtitle === "string" ? c.subtitle : "",
    outside_entity: typeof c.outside_entity === "string" ? c.outside_entity.trim() : "",
    temperature_unit: typeof c.temperature_unit === "string" ? c.temperature_unit : "",
    max_width: Number.isFinite(Number(c.max_width)) && Number(c.max_width) > 0 ? Math.round(Number(c.max_width)) : 0,
    thresholds: normalizeThresholds(c.thresholds),
  };
  if (source === "hass") {
    return { ...base, floors: normalizeFloorsConfig(c.floors, c) };
  }
  return {
    ...base,
    layout: typeof c.layout === "string" ? c.layout : "extension",
    structure: normalizeStructure(c.structure),
    rooms: normalizeRooms(c.rooms),
  };
}

export function isZoneEnabled(zone, structure) {
  if (zone === "attic" || zone === "ground") return true;
  if (zone === "upper") return !!structure.upper_floor;
  if (zone === "basement" || zone === "basement_left" || zone === "basement_right" || zone === "basement_middle") {
    return !!structure.basement;
  }
  if (zone === "left") return !!structure.left_wing;
  if (zone === "right") return !!structure.right_wing;
  return true;
}

export function getActiveRooms(config) {
  const rooms = [];
  for (const zone of ZONE_ORDER) {
    if (!isZoneEnabled(zone, config.structure)) continue;
    for (let i = 0; i < (config.rooms[zone] || []).length; i++) {
      rooms.push({ zone, index: i, ...config.rooms[zone][i] });
    }
  }
  return rooms;
}

export function sumRoomSizes(rooms) {
  const list = Array.isArray(rooms) ? rooms : [];
  const total = list.reduce((sum, r) => {
    const s = Number(r?.size);
    return sum + (Number.isFinite(s) && s > 0 ? s : 1);
  }, 0);
  return Math.max(1, total);
}

/**
 * Returns effective basement room lists per slot (left/middle/right).
 * Supports flexible per-zone rooms and the simple basement_align fallback.
 */
export function getBasementSlots(config) {
  const rooms = config?.rooms || {};
  const left = Array.isArray(rooms.basement_left) ? rooms.basement_left : [];
  const middle = Array.isArray(rooms.basement) ? rooms.basement : []; // legacy/middle
  const right = Array.isArray(rooms.basement_right) ? rooms.basement_right : [];

  const hasExplicit = left.length > 0 || right.length > 0;
  const align = config?.structure?.basement_align || "middle";

  // If user placed rooms in specific slots, use them as-is.
  if (hasExplicit) {
    return { left, middle, right };
  }

  // Legacy/simple align mode: only middle rooms exist.
  if (align === "left") return { left: middle, middle: [], right: [] };
  if (align === "right") return { left: [], middle: [], right: middle };
  if (align === "full") return { left: [], middle, right: [], full: true };
  return { left: [], middle, right: [] };
}

export function formatTemp(value, unit) {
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
export function getThermalStyle(temp, thresholds) {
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

export function getEntityDisplay(hass, entityId, unitFallback) {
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

export function computeStats(roomReadings) {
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
