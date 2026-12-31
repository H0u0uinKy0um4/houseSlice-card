import { DEFAULT_FLOORS_CONFIG, DEFAULT_THRESHOLDS } from "./constants.js";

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
    hidden_areas: stringArray(src.hidden_areas ?? c.hidden_areas),
    area_order: stringArray(src.area_order),
    order: stringArray(src.order ?? c.floor_order),
    attic_area: typeof src.attic_area === "string"
      ? src.attic_area.trim()
      : (typeof c.attic_area === "string" ? c.attic_area.trim() : ""),
    overrides,
  };
}

export function normalizeConfig(config) {
  const c = config && typeof config === "object" ? config : {};
  return {
    type: c.type || "custom:house-temp-card",
    title: typeof c.title === "string" && c.title.trim() ? c.title : "House Thermal Profile",
    subtitle: typeof c.subtitle === "string" ? c.subtitle : "",
    outside_entity: typeof c.outside_entity === "string" ? c.outside_entity.trim() : "",
    temperature_unit: typeof c.temperature_unit === "string" ? c.temperature_unit : "",
    max_width: Number.isFinite(Number(c.max_width)) && Number(c.max_width) > 0 ? Math.round(Number(c.max_width)) : 0,
    thresholds: normalizeThresholds(c.thresholds),
    floors: normalizeFloorsConfig(c.floors, c),
  };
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
