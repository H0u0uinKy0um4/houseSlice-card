/**
 * House Temp Card (bundled for HACS / Lovelace)
 * Source files live in ./src/ — run `npm run build` after editing.
 */
/* --- src/constants.js --- */
const CARD_VERSION = "1.1.3";
const CARD_BUILD_DATE = "2026-12-25";

const CARD_TAG = "house-temp-card";
const EDITOR_TAG = "house-temp-card-editor";

const ZONE_ORDER = ["attic", "upper", "left", "ground", "right", "basement_left", "basement", "basement_right"];

const ZONE_LABELS = {
  attic: "Roof / Attic",
  upper: "2nd Floor",
  ground: "1st Floor",
  basement: "Basement (Middle)",
  basement_left: "Basement (Left Wing)",
  basement_right: "Basement (Right Wing)",
  left: "Left Wing",
  right: "Right Wing",
};

const ZONE_DESCRIPTIONS = {
  attic: "Top space under the roof",
  upper: "Upper/main sleeping floor",
  ground: "Main ground floor",
  basement: "Basement section under the middle/main core",
  basement_left: "Basement section under the left wing",
  basement_right: "Basement section under the right wing",
  left: "Left side extension",
  right: "Right side wing / garage",
};

const DEFAULT_THRESHOLDS = {
  cold: 18,
  comfort: 22.5,
  warm: 25,
};

const DEFAULT_STRUCTURE = {
  left_wing: true,
  right_wing: true,
  upper_floor: true,
  basement: true,
  basement_align: "middle",
};

const DEFAULT_ROOMS = {
  attic: [{ name: "Attic", entity: "" }],
  upper: [
    { name: "Master Bed", entity: "" },
    { name: "Bathroom", entity: "" },
    { name: "Kids Room", entity: "" },
  ],
  ground: [
    { name: "Kitchen", entity: "" },
    { name: "Living Room", entity: "" },
  ],
  basement: [
    { name: "Cellar", entity: "" },
    { name: "Boiler Room", entity: "" },
  ],
  basement_left: [],
  basement_right: [],
  left: [{ name: "Side Expansion", entity: "" }],
  right: [{ name: "Side Garage", entity: "" }],
};

const LAYOUT_PRESETS = {
  extension: {
    label: "2222 / 111111111 / 000",
    subtitle: "Main House + Side Expansion & Garage",
    structure: { left_wing: true, right_wing: true, upper_floor: true, basement: true },
    rooms: {
      attic: [{ name: "Attic", entity: "" }],
      upper: [
        { name: "Master Bed", entity: "" },
        { name: "Bathroom", entity: "" },
        { name: "Kids Room", entity: "" },
      ],
      ground: [
        { name: "Kitchen", entity: "" },
        { name: "Living Room", entity: "" },
      ],
      basement: [
        { name: "Cellar", entity: "" },
        { name: "Boiler Room", entity: "" },
      ],
      basement_left: [],
      basement_right: [],
      left: [{ name: "Side Expansion", entity: "" }],
      right: [{ name: "Side Garage", entity: "" }],
    },
  },
  split: {
    label: "Split-Level",
    subtitle: "Split-Level Wing + Loft Dormer",
    structure: { left_wing: false, right_wing: true, upper_floor: true, basement: true },
    rooms: {
      attic: [{ name: "Loft Studio", entity: "" }],
      upper: [
        { name: "Master Bed", entity: "" },
        { name: "Bathroom", entity: "" },
      ],
      ground: [
        { name: "Kitchen", entity: "" },
        { name: "Entry Hall", entity: "" },
        { name: "Living Room", entity: "" },
      ],
      basement: [
        { name: "Wine Cellar", entity: "" },
        { name: "Utility Room", entity: "" },
      ],
      basement_left: [],
      basement_right: [],
      left: [],
      right: [
        { name: "Guest Wing", entity: "" },
        { name: "Home Office", entity: "" },
      ],
    },
  },
  classic: {
    label: "Classic Box",
    subtitle: "Symmetrical 3-Story + Attic",
    structure: { left_wing: false, right_wing: false, upper_floor: true, basement: true },
    rooms: {
      attic: [{ name: "Attic", entity: "" }],
      upper: [
        { name: "Master Bed", entity: "" },
        { name: "Bathroom", entity: "" },
        { name: "Kids Room", entity: "" },
      ],
      ground: [
        { name: "Kitchen", entity: "" },
        { name: "Hallway", entity: "" },
        { name: "Living Room", entity: "" },
        { name: "Office", entity: "" },
      ],
      basement: [
        { name: "Cellar", entity: "" },
        { name: "Boiler Room", entity: "" },
        { name: "Garage", entity: "" },
      ],
      basement_left: [],
      basement_right: [],
      left: [],
      right: [],
    },
  },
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
  // Ensure sane ordering; fall back to defaults if broken.
  if (cold < comfort && comfort < warm) {
    return { cold, comfort, warm };
  }
  return { ...DEFAULT_THRESHOLDS };
}

const VALID_BASEMENT_ALIGNS = new Set(["left", "middle", "right", "full"]);

function normalizeStructure(input) {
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

function normalizeRooms(input) {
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

function normalizeConfig(config) {
  const c = config && typeof config === "object" ? config : {};
  return {
    type: c.type || "custom:house-temp-card",
    title: typeof c.title === "string" && c.title.trim() ? c.title : "House Thermal Profile",
    subtitle: typeof c.subtitle === "string" ? c.subtitle : "",
    outside_entity: typeof c.outside_entity === "string" ? c.outside_entity.trim() : "",
    temperature_unit: typeof c.temperature_unit === "string" ? c.temperature_unit : "",
    layout: typeof c.layout === "string" ? c.layout : "extension",
    max_width: Number.isFinite(Number(c.max_width)) && Number(c.max_width) > 0 ? Math.round(Number(c.max_width)) : 0,
    structure: normalizeStructure(c.structure),
    thresholds: normalizeThresholds(c.thresholds),
    rooms: normalizeRooms(c.rooms),
  };
}

function isZoneEnabled(zone, structure) {
  if (zone === "attic" || zone === "ground") return true;
  if (zone === "upper") return !!structure.upper_floor;
  if (zone === "basement" || zone === "basement_left" || zone === "basement_right" || zone === "basement_middle") {
    return !!structure.basement;
  }
  if (zone === "left") return !!structure.left_wing;
  if (zone === "right") return !!structure.right_wing;
  return true;
}

function getActiveRooms(config) {
  const rooms = [];
  for (const zone of ZONE_ORDER) {
    if (!isZoneEnabled(zone, config.structure)) continue;
    for (let i = 0; i < (config.rooms[zone] || []).length; i++) {
      rooms.push({ zone, index: i, ...config.rooms[zone][i] });
    }
  }
  return rooms;
}

function sumRoomSizes(rooms) {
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
function getBasementSlots(config) {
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

/* --- src/layout.js --- */
function clampNum(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function zoneRooms(config, zone) {
  const list = config?.rooms?.[zone];
  return Array.isArray(list) ? list : [];
}

function totalUnits(rooms) {
  const sum = sumRoomSizes(rooms);
  return Math.max(1, sum);
}

function splitRows(rooms, maxUnitsPerRow) {
  if (!Array.isArray(rooms) || rooms.length === 0) return [[]];
  const rows = [];
  let current = [];
  let used = 0;
  for (const room of rooms) {
    const size = Math.max(1, Number(room?.size) || 1);
    if (current.length > 0 && used + size > maxUnitsPerRow) {
      rows.push(current);
      current = [];
      used = 0;
    }
    current.push(room);
    used += size;
  }
  if (current.length > 0) rows.push(current);
  return rows.length ? rows : [[]];
}

function layoutZoneRows(rooms, x, y, w, h, maxUnitsPerRow, gap = 3, pad = 5) {
  const innerX = x + pad;
  const innerY = y + pad;
  const innerW = Math.max(20, w - pad * 2);
  const innerH = Math.max(20, h - pad * 2);
  const rows = splitRows(rooms, maxUnitsPerRow);
  const rowCount = rows.length;
  const rowH = (innerH - gap * (rowCount - 1)) / rowCount;
  const cells = [];

  rows.forEach((rowRooms, rowIndex) => {
    const unitsTotal = totalUnits(rowRooms);
    const rowY = innerY + rowIndex * (rowH + gap);
    let cursorX = innerX;
    rowRooms.forEach((room, idxInRow) => {
      const size = Math.max(1, Number(room?.size) || 1);
      const isLast = idxInRow === rowRooms.length - 1;
      const cellW = isLast ? (innerX + innerW - cursorX) : (innerW * (size / unitsTotal));
      cells.push({
        room,
        zoneIndexOffset: 0, // filled later
        x: cursorX,
        y: rowY,
        w: Math.max(20, cellW - gap),
        h: rowH,
      });
      cursorX += cellW;
    });
  });

  // Fix horizontal gaps by giving last in each row the remaining width (already done) and
  // keeping small gaps between cells via w- gap above.
  return cells;
}

function solveHouseLayout(config) {
  const structure = config?.structure || {};
  const showUpper = !!structure.upper_floor;
  const showBasement = !!structure.basement;
  const showLeftWing = !!structure.left_wing;
  const showRightWing = !!structure.right_wing;

  const basementSlots = getBasementSlots(config);
  const hasBasementLeft = showBasement && (basementSlots.left || []).length > 0;
  const hasBasementRight = showBasement && (basementSlots.right || []).length > 0;
  const hasBasementMiddle = showBasement && ((basementSlots.middle || []).length > 0 || !!basementSlots.full);
  const basementFull = showBasement && !!basementSlots.full;

  const showLeft = showLeftWing || hasBasementLeft;
  const showRight = showRightWing || hasBasementRight;

  const leftRooms = zoneRooms(config, "left");
  const rightRooms = zoneRooms(config, "right");
  const upperRooms = zoneRooms(config, "upper");
  const groundRooms = zoneRooms(config, "ground");
  const atticRooms = zoneRooms(config, "attic");
  const bLeft = basementSlots.left || [];
  const bMid = (basementSlots.middle && basementSlots.middle.length) ? basementSlots.middle : [];
  const bRight = basementSlots.right || [];

  // Unit sizing (compact). This controls how much width a "size 1" room gets.
  // Every floor/wing/basement zone renders as a single horizontal row (never wraps into 2 rows).
  const U = 68; // px per room-size unit
  const MIN_TRACK = 200;
  const MAX_TRACK = 960;
  const SIDE_MIN = 120;
  const SIDE_MAX = 320;
  const OUTER_PAD = 24;
  const ROOF_H = 96;
  const WING_ROOF_H = 26;

  const UPPER_H = showUpper ? 88 : 0;
  const GROUND_H = 90;
  const WING_H = 90;
  const BASEMENT_H = showBasement ? 76 : 0;

  const leftUnits = showLeft ? Math.max(showLeftWing ? totalUnits(leftRooms) : 0, hasBasementLeft ? totalUnits(bLeft) : 0, 1) : 0;
  const rightUnits = showRight ? Math.max(showRightWing ? totalUnits(rightRooms) : 0, hasBasementRight ? totalUnits(bRight) : 0, 1) : 0;

  // Fit mid track to the widest core floor (upper, ground, or middle basement) so no floor wraps.
  const upperFit = showUpper ? clampNum(totalUnits(upperRooms) * U, MIN_TRACK, MAX_TRACK) : MIN_TRACK;
  const groundFit = clampNum(totalUnits(groundRooms) * U, MIN_TRACK, MAX_TRACK);
  const basementFit = hasBasementMiddle ? clampNum(totalUnits(bMid.length ? bMid : [{ size: 1 }]) * U, MIN_TRACK, MAX_TRACK) : MIN_TRACK;
  const midW = clampNum(Math.max(upperFit, groundFit, basementFit, MIN_TRACK), MIN_TRACK, MAX_TRACK);

  const leftW = showLeft ? clampNum(leftUnits * U, SIDE_MIN, SIDE_MAX) : 0;
  const rightW = showRight ? clampNum(rightUnits * U, SIDE_MIN, SIDE_MAX) : 0;

  const totalW = OUTER_PAD * 2 + leftW + midW + rightW;
  const leftX = OUTER_PAD;
  const midX = leftX + leftW;
  const rightX = midX + midW;

  let y = 10;
  const atticY = y;
  const atticH = ROOF_H;
  y += ROOF_H;

  const upperY = y;
  const upperH = UPPER_H;
  y += upperH;

  const wingRoofH = (showLeftWing || showRightWing) ? WING_ROOF_H : 0;
  // Ground floor sits directly beneath upper floor (no vertical gap for wing roofs).
  const groundY = y;
  const groundH = GROUND_H;
  const wingH = (showLeftWing || showRightWing) ? WING_H : 0;
  const mainBandH = Math.max(groundH, wingH);
  y += mainBandH;

  const basementY = y;
  const basementH = BASEMENT_H;
  y += basementH;

  const totalH = y + 10;

  const shells = [];
  const rooms = [];
  const roofs = [];

  // Attic/roof shell rect (for label placement) uses mid track.
  shells.push({ id: "attic", zone: "attic", kind: "attic", x: midX, y: atticY, w: midW, h: atticH });

  // Roof geometry
  roofs.push({
    id: "main-roof",
    type: "polygon",
    points: [
      [midX + midW / 2, atticY + 4],
      [midX + midW - 4, atticY + atticH - 2],
      [midX + 4, atticY + atticH - 2],
    ],
  });
  roofs.push({
    id: "main-roof-cap",
    type: "polyline",
    points: [
      [midX - 6, atticY + atticH + 2],
      [midX + midW / 2, atticY + 2],
      [midX + midW + 6, atticY + atticH + 2],
    ],
  });

  // Upper floor
  if (showUpper) {
    shells.push({ id: "upper", zone: "upper", kind: "core", x: midX, y: upperY, w: midW, h: upperH });
  }

  // Wings / ground
  const wingInnerHighY = groundY - WING_ROOF_H;
  if (showLeftWing) {
    shells.push({ id: "left", zone: "left", kind: "wing-left", x: leftX, y: groundY, w: leftW, h: WING_H });
    roofs.push({
      id: "left-lean",
      type: "polygon",
      points: [
        [leftX, groundY],         // outer top (flush with wing outer wall)
        [midX, wingInnerHighY],   // inner high point at core wall
        [midX, groundY],          // inner bottom
      ],
    });
    roofs.push({
      id: "left-lean-cap",
      type: "polyline",
      points: [
        [leftX, groundY],
        [midX, wingInnerHighY],
      ],
    });
  }
  if (showLeft && !showLeftWing && hasBasementLeft) {
    // basement-only left column placeholder (no wing room)
  }

  shells.push({ id: "ground", zone: "ground", kind: "core", x: midX, y: groundY, w: midW, h: groundH });

  if (showRightWing) {
    shells.push({ id: "right", zone: "right", kind: "wing-right", x: rightX, y: groundY, w: rightW, h: WING_H });
    roofs.push({
      id: "right-lean",
      type: "polygon",
      points: [
        [midX + midW, wingInnerHighY],  // inner high point at core wall
        [rightX + rightW, groundY],     // outer top (flush)
        [midX + midW, groundY],         // inner bottom
      ],
    });
    roofs.push({
      id: "right-lean-cap",
      type: "polyline",
      points: [
        [midX + midW, wingInnerHighY],
        [rightX + rightW, groundY],
      ],
    });
  }

  // Basements
  if (showBasement) {
    if (basementFull) {
      const x = showLeft ? leftX : midX;
      const w = (showLeft ? leftW : 0) + midW + (showRight ? rightW : 0);
      shells.push({ id: "basement-full", zone: "basement", kind: "basement", x, y: basementY, w, h: basementH });
    } else {
      if (showLeft && bLeft.length > 0) {
        shells.push({ id: "basement-left", zone: "basement_left", kind: "basement", x: leftX, y: basementY, w: leftW, h: basementH });
      }
      if (hasBasementMiddle) {
        shells.push({ id: "basement-mid", zone: "basement", kind: "basement", x: midX, y: basementY, w: midW, h: basementH });
      }
      if (showRight && bRight.length > 0) {
        shells.push({ id: "basement-right", zone: "basement_right", kind: "basement", x: rightX, y: basementY, w: rightW, h: basementH });
      }
    }
  }

  // Room cells
  function pushZoneRooms(zone, zoneRoomsList, shell) {
    if (!shell) return;
    const maxUnits = (zone === "left" || zone === "right") ? 3 : 6;
    const cells = layoutZoneRows(zoneRoomsList, shell.x, shell.y, shell.w, shell.h, maxUnits);
    cells.forEach((cell, i) => {
      rooms.push({
        zone,
        index: zoneRoomsList.indexOf(cell.room) !== -1 ? zoneRoomsList.indexOf(cell.room) : i,
        name: cell.room?.name || "",
        entity: cell.room?.entity || "",
        size: Math.max(1, Number(cell.room?.size) || 1),
        x: cell.x, y: cell.y, w: cell.w, h: cell.h,
      });
    });
  }

  // Always lay out each zone in a single horizontal row (never 2 rows per floor).
  function pushZoneRoomsByIndex(zone, zoneRoomsList, shell) {
    if (!shell || !Array.isArray(zoneRoomsList) || zoneRoomsList.length === 0) return;
    const innerX = shell.x + 5;
    const innerY = shell.y + 5;
    const innerW = Math.max(20, shell.w - 10);
    const innerH = Math.max(20, shell.h - 10);
    const gap = 4;
    const totalGap = gap * Math.max(0, zoneRoomsList.length - 1);
    const availW = Math.max(12 * zoneRoomsList.length, innerW - totalGap);
    const unitsTotal = totalUnits(zoneRoomsList);
    let cursorX = innerX;

    zoneRoomsList.forEach((room, idx) => {
      const size = Math.max(1, Number(room?.size) || 1);
      const isLast = idx === zoneRoomsList.length - 1;
      const tileW = isLast
        ? Math.max(12, innerX + innerW - cursorX)
        : Math.max(12, availW * (size / unitsTotal));
      rooms.push({
        zone,
        index: idx,
        name: room?.name || "",
        entity: room?.entity || "",
        size,
        x: cursorX,
        y: innerY,
        w: tileW,
        h: innerH,
      });
      cursorX += tileW + gap;
    });
  }

  // Attic is a single room rendered in roof; no tile cell.

  const shellById = Object.fromEntries(shells.map((s) => [s.id, s]));
  if (showUpper) pushZoneRoomsByIndex("upper", upperRooms, shellById.upper);
  pushZoneRoomsByIndex("ground", groundRooms, shellById.ground);
  if (showLeftWing) pushZoneRoomsByIndex("left", leftRooms, shellById.left);
  if (showRightWing) pushZoneRoomsByIndex("right", rightRooms, shellById.right);
  if (showBasement) {
    if (basementFull) pushZoneRoomsByIndex("basement", bMid, shellById["basement-full"]);
    else {
      if (shellById["basement-left"]) pushZoneRoomsByIndex("basement_left", bLeft, shellById["basement-left"]);
      if (shellById["basement-mid"]) pushZoneRoomsByIndex("basement", bMid, shellById["basement-mid"]);
      if (shellById["basement-right"]) pushZoneRoomsByIndex("basement_right", bRight, shellById["basement-right"]);
    }
  }

  return {
    viewBox: { w: totalW, h: totalH },
    tracks: { left: { x: leftX, w: leftW }, mid: { x: midX, w: midW }, right: { x: rightX, w: rightW } },
    shells,
    roofs,
    rooms,
    meta: { showLeft, showRight, showUpper, showBasement, showLeftWing, showRightWing, basementFull, wingRoofH, groundY, midX, midW, totalW, totalH },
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
    const preset = LAYOUT_PRESETS.extension;
    return {
      title: "House Thermal Profile",
      outside_entity: "",
      layout: "extension",
      structure: { ...preset.structure },
      thresholds: { cold: 18, comfort: 22.5, warm: 25 },
      rooms: JSON.parse(JSON.stringify(preset.rooms)),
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
    let rows = 1; // roof
    if (this._config.structure.upper_floor) rows += 1;
    rows += 1; // ground
    if (this._config.structure.basement) rows += 1;
    return Math.max(3, rows + 1);
  }

  getGridOptions() {
    return { rows: 6, columns: 12, min_rows: 4, min_columns: 6 };
  }

  _snapshot() {
    if (!this._config || !this._hass) return "";
    const ids = [];
    if (this._config.outside_entity) ids.push(this._config.outside_entity);
    for (const zone of Object.keys(this._config.rooms)) {
      for (const room of this._config.rooms[zone] || []) {
        if (room.entity) ids.push(room.entity);
        if (room.humidity_entity) ids.push(room.humidity_entity);
      }
    }
    return ids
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

  _getRoomReading(zone, index) {
    const room = (this._config.rooms[zone] || [])[index];
    if (!room) return null;
    const info = getEntityDisplay(this._hass, room.entity, this._config.temperature_unit || "°C");
    return {
      zone,
      index,
      name: room.name || "Room",
      entity: room.entity || "",
      size: Math.max(1, Number(room.size) || 1),
      value: info.value,
      display: info.display,
      unit: info.unit,
      missing: info.missing,
    };
  }

  _getZoneReadings(zone) {
    const list = this._config.rooms[zone] || [];
    return list.map((_, i) => this._getRoomReading(zone, i)).filter(Boolean);
  }

  _renderRoomCell(reading, minH) {
    const t = reading ? reading.value : null;
    const style = getThermalStyle(t, this._config.thresholds);
    const name = reading ? reading.name : "Room";
    const display = reading ? reading.display : "—";
    const entity = reading ? reading.entity : "";
    const clickable = entity ? " clickable" : "";
    const title = entity ? ` title="${escapeHtml(entity)}"` : "";
    const dataEntity = entity ? ` data-entity="${escapeHtml(entity)}"` : "";
    const missing = reading && reading.missing;
    const valueText = missing ? "missing" : escapeHtml(display);
    const size = Math.max(1, Number(reading?.size) || 1);
    // Downscaled: S is compact; L matches the old S footprint.
    const minW = 24 + size * 20;
    const maxW = 40 + size * 40;
    return `
      <div class="room-cell${clickable}"${title}${dataEntity}
           style="background:${style.gradient}; border-color:${style.border}; min-height:${minH}px; flex:${size} 1 ${minW}px; min-width:${minW}px; max-width:${maxW}px;">
        <div class="room-name" title="${escapeHtml(name)}">${escapeHtml(name)}</div>
        <div class="room-temp ${missing ? "is-missing" : ""}">${valueText}</div>
      </div>
    `;
  }

  _renderZoneGroup(zone, minH, emptyLabel) {
    const readings = this._getZoneReadings(zone);
    if (readings.length === 0) {
      return `
        <div class="zone-empty" style="min-height:${minH}px;">
          <span>${escapeHtml(emptyLabel)}</span>
        </div>
      `;
    }
    return `
      <div class="zone-grid">
        ${readings.map((r) => this._renderRoomCell(r, minH)).join("")}
      </div>
    `;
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

  _renderFooter(stats) {
    const cold = stats.minRoom
      ? `${stats.minRoom.name} (${formatTemp(stats.minRoom.value, stats.minRoom.unit || this._config.temperature_unit || "°C")})`
      : "—";
    const warm = stats.maxRoom
      ? `${stats.maxRoom.name} (${formatTemp(stats.maxRoom.value, stats.maxRoom.unit || this._config.temperature_unit || "°C")})`
      : "—";
    return `
      <div class="footer">
        <span>Coldest: <strong class="coldest">${escapeHtml(cold)}</strong></span>
        <span>Warmest: <strong class="warmest">${escapeHtml(warm)}</strong></span>
      </div>
    `;
  }

  _renderSplitCanvas(atticReading) {
    const atticStyle = getThermalStyle(atticReading ? atticReading.value : null, this._config.thresholds);
    const atticName = atticReading ? atticReading.name : "Attic";
    const atticTemp = atticReading ? atticReading.display : "—";
    const atticEntityAttr = atticReading && atticReading.entity ? ` data-entity="${escapeHtml(atticReading.entity)}"` : "";
    const atticClickable = atticReading && atticReading.entity ? " clickable" : "";
    const atticTitle = atticReading && atticReading.entity ? ` title="${escapeHtml(atticReading.entity)}"` : "";

    const showUpper = this._config.structure.upper_floor;
    const showBasement = this._config.structure.basement;
    const showRight = this._config.structure.right_wing;

    const basementSlots = getBasementSlots(this._config);
    const basementMiddleUnits = showBasement ? sumRoomSizes(basementSlots.middle) : 0;
    const basementRightUnits = showBasement && showRight ? sumRoomSizes(basementSlots.right) : 0;
    // In split layout, basement_left maps to main column.
    const basementLeftUnits = showBasement ? sumRoomSizes(basementSlots.left) : 0;
    const basementMainUnits = Math.max(basementMiddleUnits, basementLeftUnits);
    const upperUnits = showUpper ? sumRoomSizes(this._config.rooms.upper) : 0;
    const groundUnits = sumRoomSizes(this._config.rooms.ground);
    const mainUnits = Math.max(upperUnits, groundUnits, basementMainUnits, 1);
    const rightUnits = showRight ? Math.max(sumRoomSizes(this._config.rooms.right), basementRightUnits, 1) : 1;

    const cols = [`minmax(min-content, ${mainUnits}fr)`];
    if (showRight) cols.push(`minmax(min-content, ${rightUnits}fr)`);
    else cols.push(`minmax(0, 0fr)`);
    const gridStyle = `grid-template-columns:${cols.join(" ")};`;

    return `
      <div class="house-canvas">
        <div class="house-grid align-end" style="${gridStyle}">
          <div style="grid-column:1;">
            <div class="attic-wrap${atticClickable}"${atticEntityAttr}${atticTitle}>
              <svg viewBox="0 0 280 82" class="roof-svg" preserveAspectRatio="none" aria-hidden="true">
                <polygon points="140,6 276,80 4,80" fill="${atticStyle.bg}" stroke="${atticStyle.border}" stroke-width="2" stroke-linejoin="round"></polygon>
                <polyline points="-6,84 140,4 286,84" fill="none" stroke="rgba(255,255,255,0.38)" stroke-width="3.5" stroke-linecap="round"></polyline>
              </svg>
              <div class="attic-label">
                <span class="attic-name">${escapeHtml(atticName)}</span>
                <span class="attic-temp">${escapeHtml(atticTemp)}</span>
              </div>
            </div>
          </div>
          <div style="grid-column:2;"></div>

          ${showUpper ? `
            <div class="house-shell border-top" style="grid-column:1;">
              ${this._renderZoneGroup("upper", 68, "No 2nd floor rooms")}
            </div>
          ` : `<div style="grid-column:1;"></div>`}
          <div class="split-right-roof" style="grid-column:2;">
            ${showRight ? `
              <svg viewBox="0 0 200 44" class="wing-roof-svg" preserveAspectRatio="none" aria-hidden="true">
                <line x1="0" y1="6" x2="206" y2="43" stroke="rgba(255,255,255,0.38)" stroke-width="3.5" stroke-linecap="round"></line>
              </svg>
            ` : ""}
          </div>

          <div class="house-shell ground-line border-top" style="grid-column:1;">
            ${this._renderZoneGroup("ground", 72, "No 1st floor rooms")}
          </div>
          ${showRight ? `
            <div class="wing-shell border-top border-right border-bottom" style="grid-column:2;">
              ${this._renderZoneGroup("right", 72, "No right wing rooms")}
            </div>
          ` : `<div style="grid-column:2;"></div>`}

          ${showBasement ? (() => {
            if (basementSlots.full) {
              const endCol = showRight ? 3 : 2;
              return `
                <div class="basement-wrap" style="grid-column:1 / ${endCol};">
                  <div class="basement-shell">
                    ${this._renderZoneGroup("basement", 60, "No basement rooms")}
                  </div>
                </div>
              `;
            }
            const mainRooms = (basementSlots.middle && basementSlots.middle.length > 0) ? basementSlots.middle : (basementSlots.left || []);
            const mainZone = (basementSlots.middle && basementSlots.middle.length > 0) ? "basement" : "basement_left";
            const mainSlot = (mainRooms && mainRooms.length > 0)
              ? `<div class="basement-wrap" style="grid-column:1;">
                  <div class="basement-shell">
                    ${this._renderZoneGroup(mainZone, 60, "No basement rooms")}
                  </div>
                </div>`
              : `<div class="basement-empty" style="grid-column:1;"></div>`;
            const rightSlot = (showRight && basementSlots.right && basementSlots.right.length > 0)
              ? `<div class="basement-wrap" style="grid-column:2;">
                  <div class="basement-shell">
                    ${this._renderZoneGroup("basement_right", 60, "No basement rooms")}
                  </div>
                </div>`
              : `<div class="basement-empty" style="grid-column:2;"></div>`;
            return mainSlot + rightSlot;
          })() : ""}
        </div>
      </div>
    `;
  }

  _renderExtensionCanvas(atticReading) {
    const atticStyle = getThermalStyle(atticReading ? atticReading.value : null, this._config.thresholds);
    const atticName = atticReading ? atticReading.name : "Attic";
    const atticTemp = atticReading ? atticReading.display : "—";
    const atticEntityAttr = atticReading && atticReading.entity ? ` data-entity="${escapeHtml(atticReading.entity)}"` : "";
    const atticClickable = atticReading && atticReading.entity ? " clickable" : "";
    const atticTitle = atticReading && atticReading.entity ? ` title="${escapeHtml(atticReading.entity)}"` : "";

    const showUpper = this._config.structure.upper_floor;
    const showBasement = this._config.structure.basement;
    const showLeftWing = this._config.structure.left_wing;
    const showRightWing = this._config.structure.right_wing;

    const basementSlots = getBasementSlots(this._config);
    const hasBasementLeft = showBasement && basementSlots.left.length > 0;
    const hasBasementRight = showBasement && basementSlots.right.length > 0;
    const hasBasementMiddle = showBasement && (basementSlots.middle.length > 0 || !!basementSlots.full);
    const basementFull = showBasement && !!basementSlots.full;

    const showLeft = showLeftWing || hasBasementLeft;
    const showRight = showRightWing || hasBasementRight;

    const basementLeftUnits = hasBasementLeft ? sumRoomSizes(basementSlots.left) : 0;
    const basementMiddleUnits = hasBasementMiddle ? sumRoomSizes(basementSlots.middle.length ? basementSlots.middle : [{size:1}]) : 0;
    const basementRightUnits = hasBasementRight ? sumRoomSizes(basementSlots.right) : 0;

    const leftUnits = showLeft ? Math.max(showLeftWing ? sumRoomSizes(this._config.rooms.left) : 0, basementLeftUnits, 1) : 0;
    const rightUnits = showRight ? Math.max(showRightWing ? sumRoomSizes(this._config.rooms.right) : 0, basementRightUnits, 1) : 0;
    const upperUnits = showUpper ? sumRoomSizes(this._config.rooms.upper) : 0;
    const groundUnits = sumRoomSizes(this._config.rooms.ground);
    // Ground/basement define the core track; upper floor is decoupled so it doesn't inflate the core.
    const centerUnits = Math.max(groundUnits, basementMiddleUnits, 1);

    const cols = [];
    if (showLeft) cols.push(`minmax(min-content, ${leftUnits}fr)`);
    cols.push(`minmax(min-content, ${centerUnits}fr)`);
    if (showRight) cols.push(`minmax(min-content, ${rightUnits}fr)`);
    const gridStyle = `grid-template-columns:${cols.join(" ")};`;

    let col = 1;
    const leftCol = showLeft ? col++ : 0;
    const centerCol = col++;
    const rightCol = showRight ? col++ : 0;

    const upperBlock = `
      <div class="upper-block">
        <div class="upper-block-inner" style="width:max-content; min-width:min-content; max-width:100%;">
          <div class="attic-wrap${atticClickable}"${atticEntityAttr}${atticTitle}>
            <svg viewBox="0 0 280 84" class="roof-svg" preserveAspectRatio="none" aria-hidden="true">
              <polygon points="140,6 276,82 4,82" fill="${atticStyle.bg}" stroke="${atticStyle.border}" stroke-width="2" stroke-linejoin="round"></polygon>
              <polyline points="-6,86 140,4 286,86" fill="none" stroke="rgba(255,255,255,0.38)" stroke-width="3.5" stroke-linecap="round"></polyline>
              <rect x="202" y="16" width="18" height="30" rx="2" fill="#1c1c1c" stroke="rgba(255,255,255,0.32)" stroke-width="2"></rect>
            </svg>
            <div class="attic-label">
              <span class="attic-name">${escapeHtml(atticName)}</span>
              <span class="attic-temp">${escapeHtml(atticTemp)}</span>
            </div>
          </div>
          ${showUpper ? `
            <div class="house-shell border-top">
              ${this._renderZoneGroup("upper", 70, "No 2nd floor rooms")}
            </div>
          ` : ""}
        </div>
      </div>
    `;

    return `
      <div class="house-canvas">
        ${upperBlock}
        <div class="house-grid align-end" style="${gridStyle}">
          <!-- 1st floor -->
          ${showLeft ? (showLeftWing ? `
            <div class="wing-col-left" style="grid-column:${leftCol};">
              <svg viewBox="0 0 100 24" class="wing-roof-svg" preserveAspectRatio="none" aria-hidden="true">
                <polygon points="0,24 100,4 100,24" fill="rgba(255,255,255,0.04)" stroke="none"></polygon>
                <line x1="0" y1="24" x2="100" y2="4" stroke="rgba(255,255,255,0.38)" stroke-width="3" stroke-linecap="square"></line>
              </svg>
              <div class="wing-shell border-left border-top border-bottom-thick">
                ${this._renderZoneGroup("left", 72, "No left wing rooms")}
              </div>
            </div>
          ` : `<div style="grid-column:${leftCol};"></div>`) : ""}

          <div class="house-shell ground-line border-top" style="grid-column:${centerCol};">
            ${this._renderZoneGroup("ground", 72, "No 1st floor rooms")}
          </div>

          ${showRight ? (showRightWing ? `
            <div class="wing-col-right" style="grid-column:${rightCol};">
              <svg viewBox="0 0 120 26" class="wing-roof-svg" preserveAspectRatio="none" aria-hidden="true">
                <polygon points="0,4 120,26 0,26" fill="rgba(255,255,255,0.04)" stroke="none"></polygon>
                <line x1="0" y1="4" x2="120" y2="26" stroke="rgba(255,255,255,0.38)" stroke-width="3" stroke-linecap="square"></line>
              </svg>
              <div class="wing-shell border-right border-top border-bottom-thick">
                ${this._renderZoneGroup("right", 72, "No right wing rooms")}
              </div>
            </div>
          ` : `<div style="grid-column:${rightCol};"></div>`) : ""}

          <!-- Basement row (aligned to same column tracks) -->
          ${showBasement ? (() => {
            if (basementFull) {
              const startCol = showLeft ? leftCol : centerCol;
              const endCol = showRight ? rightCol : centerCol;
              return `
                <div class="basement-wrap" style="grid-column:${startCol} / ${endCol + 1};">
                  <div class="basement-shell">
                    ${this._renderZoneGroup("basement", 60, "No basement rooms")}
                  </div>
                </div>
              `;
            }
            const slot = (zoneKey, rooms, colNum, show) => {
              if (!show) return "";
              if (!rooms || rooms.length === 0) {
                return `<div class="basement-empty" style="grid-column:${colNum};"></div>`;
              }
              return `
                <div class="basement-wrap" style="grid-column:${colNum};">
                  <div class="basement-shell">
                    ${this._renderZoneGroup(zoneKey, 60, "No basement rooms")}
                  </div>
                </div>
              `;
            };
            return `
              ${slot("basement_left", basementSlots.left, leftCol, showLeft)}
              ${slot("basement", basementSlots.middle, centerCol, true)}
              ${slot("basement_right", basementSlots.right, rightCol, showRight)}
            `;
          })() : ""}
        </div>
      </div>
    `;
  }

  _roomReading(zone, index) {
    const rooms = this._config.rooms?.[zone] || [];
    const room = rooms[index];
    if (!room) return { name: "Room", entity: "", humidityDisplay: "", value: null, unit: this._config.temperature_unit || "°C", display: "—", missing: true, size: 1 };
    const t = getEntityDisplay(this._hass, room.entity, this._config.temperature_unit || "°C");
    let humidityDisplay = "";
    if (room.humidity_entity && this._hass?.states?.[room.humidity_entity]) {
      const hState = this._hass.states[room.humidity_entity];
      const hVal = parseFloat(hState.state);
      if (Number.isFinite(hVal)) {
        const hUnit = hState.attributes?.unit_of_measurement || "%";
        humidityDisplay = `${Math.round(hVal)}${hUnit}`;
      }
    }
    return {
      name: room.name || "Room",
      entity: room.entity || "",
      humidityDisplay,
      value: t.value,
      unit: t.unit,
      display: t.display,
      missing: !!(room.entity && (t.value === null || t.value === undefined)),
      size: Math.max(1, Number(room.size) || 1),
    };
  }

  _renderHouseFromModel() {
    const model = solveHouseLayout(this._config);
    const { w, h } = model.viewBox;
    const thresholds = this._config.thresholds;

    // Helper for pct positioning
    const pct = (v, total) => (v / total) * 100;
    const rectStyle = (r) => `left:${pct(r.x,w)}%;top:${pct(r.y,h)}%;width:${pct(r.w,w)}%;height:${pct(r.h,h)}%;`;

    // Structural SVG
    const roofFill = (zone) => {
      // attic uses attic reading
      const r = this._roomReading("attic", 0);
      const st = getThermalStyle(r.value, thresholds);
      return st;
    };
    const atticReading = this._roomReading("attic", 0);
    const atticStyle = getThermalStyle(atticReading.value, thresholds);

    const poly = (pts) => pts.map(p => p.map(n => Number(n.toFixed(2))).join(",")).join(" ");

    const roofSvg = model.roofs.map((r) => {
      if (r.type === "polygon") {
        const isMain = r.id === "main-roof";
        const fill = isMain ? atticStyle.bg : "rgba(255,255,255,0.04)";
        const stroke = isMain ? atticStyle.border : "none";
        return `<polygon points="${poly(r.points)}" fill="${fill}" stroke="${stroke}" stroke-width="${isMain ? 1.5 : 0}" stroke-linejoin="round"></polygon>`;
      }
      if (r.type === "polyline") {
        return `<polyline points="${poly(r.points)}" fill="none" stroke="rgba(255,255,255,0.42)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"></polyline>`;
      }
      return "";
    }).join("");

    // Shell outlines
    const shellSvg = model.shells.filter(s => s.kind !== "attic").map((s) => {
      const isBasement = s.kind === "basement";
      const stroke = isBasement ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.28)";
      const fill = isBasement ? "rgba(0,0,0,0.44)" : "rgba(255,255,255,0.02)";
      const sw = isBasement ? 1.2 : 1.8;
      const topLine = (s.kind === "core" || s.kind.startsWith("wing"))
        ? `<line x1="${s.x}" y1="${s.y}" x2="${s.x + s.w}" y2="${s.y}" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"></line>`
        : "";
      return `
        <rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"></rect>
        ${topLine}
      `;
    }).join("");

    // Extended ground-level datum line + subtle earth hatch ticks
    const groundShell = model.shells.find(s => s.id === "ground");
    const leftWingShell = model.shells.find(s => s.id === "left");
    const rightWingShell = model.shells.find(s => s.id === "right");
    let groundDatumSvg = "";
    if (groundShell) {
      const gY = groundShell.y + groundShell.h;
      const gLeft = (leftWingShell ? leftWingShell.x : groundShell.x) - 14;
      const gRight = (rightWingShell ? rightWingShell.x + rightWingShell.w : groundShell.x + groundShell.w) + 14;
      const ticks = [];
      for (let tx = gLeft + 4; tx <= gRight - 4; tx += 12) {
        ticks.push(`<line x1="${tx}" y1="${gY + 1}" x2="${tx - 4}" y2="${gY + 5}" stroke="rgba(134, 239, 172, 0.25)" stroke-width="1.2"></line>`);
      }
      groundDatumSvg = `
        <line x1="${gLeft}" y1="${gY}" x2="${gRight}" y2="${gY}" stroke="rgba(134, 239, 172, 0.42)" stroke-width="2" stroke-linecap="round"></line>
        ${ticks.join("")}
      `;
    }

    // Subtle blueprint elevation markers (2F, 1F, B1) on outer left edge
    const upperShell = model.shells.find(s => s.id === "upper");
    const basementLeftmost = model.shells
      .filter(s => s.kind === "basement")
      .sort((a, b) => a.x - b.x)[0];
    const groundLeftX = leftWingShell ? leftWingShell.x : (groundShell ? groundShell.x : model.tracks.mid.x);
    const levelTags = [];
    if (upperShell) levelTags.push({ label: "2F", x: upperShell.x - 6, y: upperShell.y + upperShell.h / 2 + 3 });
    if (groundShell) levelTags.push({ label: "1F", x: groundLeftX - 6, y: groundShell.y + groundShell.h / 2 + 3 });
    if (basementLeftmost) levelTags.push({ label: "B1", x: basementLeftmost.x - 6, y: basementLeftmost.y + basementLeftmost.h / 2 + 3 });
    const levelSvg = levelTags.map(t =>
      `<text x="${t.x}" y="${t.y}" text-anchor="end" fill="rgba(255,255,255,0.28)" font-size="9" font-weight="600" font-family="Inter, system-ui, sans-serif">${t.label}</text>`
    ).join("");

    // Chimney on main roof (anchored to the right roof slope with architectural cap, drawn behind roofSvg)
    const atticShell = model.shells.find(s => s.id === "attic");
    const midTrack = model.tracks.mid;
    const atticY = atticShell ? atticShell.y : 10;
    const atticH = atticShell ? atticShell.h : 96;
    const chimneyW = 14;
    const chimneyX = midTrack.x + midTrack.w * 0.72;
    const slopeT = (chimneyX + chimneyW / 2 - (midTrack.x + midTrack.w / 2)) / (midTrack.w / 2 + 6);
    const slopeY = atticY + 2 + slopeT * atticH;
    const chimneyY = Math.max(4, slopeY - 24);
    const chimneyH = Math.max(16, slopeY - chimneyY + 8);
    const chimney = `
      <rect x="${chimneyX.toFixed(1)}" y="${chimneyY.toFixed(1)}" width="${chimneyW}" height="${chimneyH.toFixed(1)}" rx="1.5" fill="#1c1c1c" stroke="rgba(255,255,255,0.32)" stroke-width="1.5"></rect>
      <rect x="${(chimneyX - 2).toFixed(1)}" y="${(chimneyY - 2).toFixed(1)}" width="${chimneyW + 4}" height="4" rx="1" fill="#26282d" stroke="rgba(255,255,255,0.40)" stroke-width="1.2"></rect>
    `;

    // Room tiles (HTML overlay)
    const roomTiles = model.rooms.map((rm) => {
      const reading = this._roomReading(rm.zone, rm.index);
      const style = getThermalStyle(reading.value, thresholds);
      const missing = reading.missing;
      const entity = reading.entity || "";
      const clickable = entity ? " clickable" : "";
      const title = entity ? ` title="${escapeHtml(entity)}"` : "";
      const dataEntity = entity ? ` data-entity="${escapeHtml(entity)}"` : "";
      const valueText = missing ? "missing" : escapeHtml(reading.display);
      const humBadge = reading.humidityDisplay
        ? `<span class="room-humidity">${escapeHtml(reading.humidityDisplay)}</span>`
        : "";
      return `
        <div class="room-tile${clickable}"${title}${dataEntity}
             style="${rectStyle(rm)}background:${style.gradient};border-color:${style.border};border-left-color:${style.border};">
          <div class="room-tile-top">
            <div class="room-name" title="${escapeHtml(reading.name)}">${escapeHtml(reading.name)}</div>
            ${humBadge}
          </div>
          <div class="room-temp ${missing ? "is-missing" : ""}">${valueText}</div>
        </div>
      `;
    }).join("");

    // Attic label (HTML overlay, stacked cleanly in attic triangle)
    const atticLabel = atticShell ? `
      <div class="attic-label-overlay${atticReading.entity ? " clickable" : ""}"
           ${atticReading.entity ? `data-entity="${escapeHtml(atticReading.entity)}" title="${escapeHtml(atticReading.entity)}"` : ""}
           style="left:${pct(atticShell.x, w)}%;top:${pct(atticShell.y + atticShell.h * 0.34, h)}%;width:${pct(atticShell.w, w)}%;height:${pct(atticShell.h * 0.58, h)}%;">
        <span class="attic-name">${escapeHtml(atticReading.name || "Attic")}</span>
        <span class="attic-temp">${escapeHtml(atticReading.display)}</span>
      </div>
    ` : "";

    const maxWStyle = this._config.max_width > 0 ? ` max-width:${this._config.max_width}px;` : "";
    return `
      <div class="house-stage" style="aspect-ratio:${w} / ${h};${maxWStyle}">
        <svg class="house-geo" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMin meet" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          ${shellSvg}
          ${chimney}
          ${roofSvg}
          ${groundDatumSvg}
          ${levelSvg}
        </svg>
        <div class="house-overlay">
          ${roomTiles}
          ${atticLabel}
        </div>
      </div>
    `;
  }

  _render() {
    if (!this._config || !this.shadowRoot) return;

    const outside = getEntityDisplay(this._hass, this._config.outside_entity, this._config.temperature_unit || "°C");

    // Collect readings for stats (only enabled zones, excluding nothing; attic counts too).
    const allReadings = [];
    for (const zone of ["attic", "upper", "left", "ground", "right", "basement"]) {
      if (!isZoneEnabled(zone, this._config.structure)) continue;
      for (const r of this._getZoneReadings(zone)) allReadings.push(r);
    }
    const stats = computeStats(allReadings);
    const atticReading = this._getRoomReading("attic", 0);

    const canvas = this._renderHouseFromModel();

    this.shadowRoot.innerHTML = `
      <style>${this._styles()}</style>
      <ha-card>
        <div class="card-inner">
          ${this._renderHeader(outside)}
          <div class="house-viewport">
            ${canvas}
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

  _scheduleScaleHouse() {
    // Scale the house to fit the available width (no horizontal scrollbars).
    if (typeof requestAnimationFrame !== "function") return;
    requestAnimationFrame(() => {
      this._scaleHouse();
      // Second pass after layout settles (fonts/HA panel sizing).
      setTimeout(() => this._scaleHouse(), 60);
    });
  }

  _scaleHouse() {
    const viewport = this.shadowRoot?.getElementById("house-scale-viewport");
    const inner = this.shadowRoot?.getElementById("house-scale-inner");
    const canvas = inner?.querySelector(".house-canvas");
    if (!viewport || !inner || !canvas) return;

    // Reset to natural size for measurement.
    inner.style.transform = "none";
    inner.style.width = "max-content";
    inner.style.height = "auto";
    viewport.style.height = "auto";

    const available = Math.floor(viewport.clientWidth || viewport.getBoundingClientRect().width || 0);
    // Measure the real content width. inner is max-content so scrollWidth is stable.
    const naturalW = Math.ceil(Math.max(inner.scrollWidth, canvas.scrollWidth, canvas.offsetWidth, 0));
    const naturalH = Math.ceil(Math.max(inner.scrollHeight, canvas.scrollHeight, canvas.offsetHeight, 0));
    if (!available || !naturalW || !naturalH) return;

    const scale = Math.min(1, available / naturalW);
    const targetH = Math.ceil(naturalH * scale);

    // Guard against feedback loops (viewport height changes trigger observer).
    const prev = this._houseScaleState;
    if (prev && prev.available === available && prev.naturalW === naturalW && prev.naturalH === naturalH && prev.scale === scale) {
      if (scale >= 1) {
        inner.style.transform = "none";
        inner.style.width = "max-content";
        inner.style.height = "auto";
        viewport.style.height = "auto";
      } else {
        inner.style.width = `${naturalW}px`;
        inner.style.height = `${naturalH}px`;
        inner.style.transform = `scale(${scale})`;
        viewport.style.height = `${targetH}px`;
      }
      return;
    }
    this._houseScaleState = { available, naturalW, naturalH, scale };

    if (scale >= 1) {
      // Fits naturally: no scaling, no forced empty space.
      inner.style.transform = "none";
      inner.style.width = "max-content";
      inner.style.height = "auto";
      viewport.style.height = "auto";
      this._ensureHouseResizeObserver();
      return;
    }

    inner.style.width = `${naturalW}px`;
    inner.style.height = `${naturalH}px`;
    inner.style.transform = `scale(${scale})`;
    viewport.style.height = `${targetH}px`;

    this._ensureHouseResizeObserver();
  }

  _ensureHouseResizeObserver() {
    const viewport = this.shadowRoot?.getElementById("house-scale-viewport");
    if (!viewport || typeof ResizeObserver === "undefined") return;
    if (this._houseResizeObserver && this._houseResizeObservedEl === viewport) return;

    if (this._houseResizeObserver) {
      try { this._houseResizeObserver.disconnect(); } catch (_) {}
    }
    this._houseResizeObservedEl = viewport;
    this._houseResizeObserver = new ResizeObserver((entries) => {
      const entry = entries && entries[0];
      const width = Math.floor(entry?.contentRect?.width || viewport.clientWidth || 0);
      if (!width) return;
      if (this._houseScaleLastWidth === width) return; // ignore height-only changes
      this._houseScaleLastWidth = width;
      if (this._houseScaleRaf) cancelAnimationFrame(this._houseScaleRaf);
      this._houseScaleRaf = requestAnimationFrame(() => this._scaleHouse());
    });
    this._houseResizeObserver.observe(viewport);
  }

  disconnectedCallback() {
    if (this._houseResizeObserver) {
      try { this._houseResizeObserver.disconnect(); } catch (_) {}
      this._houseResizeObserver = null;
      this._houseResizeObservedEl = null;
    }
    if (this._houseScaleRaf) {
      cancelAnimationFrame(this._houseScaleRaf);
      this._houseScaleRaf = null;
    }
  }

  _styles() {
    return `
      :host {
        display: block;
        --htc-bg: var(--ha-card-background, #16171a);
        --htc-surface: #16171a;
        --htc-surface-2: rgba(255,255,255,0.04);
        --htc-border: rgba(255,255,255,0.08);
        --htc-border-strong: rgba(255,255,255,0.28);
        --htc-text: #f1f5f9;
        --htc-muted: rgba(255,255,255,0.62);
        --htc-muted-2: rgba(255,255,255,0.42);
        --htc-accent: #38bdf8;
        color: var(--htc-text);
        font-family: var(--ha-card-header-font-family, var(--primary-font-family, 'Inter', system-ui, -apple-system, sans-serif));
      }
      ha-card {
        background: var(--htc-bg);
        border: 1px solid var(--htc-border);
        border-radius: 16px;
        box-shadow: none;
        overflow: hidden;
        color: var(--htc-text);
      }
      .card-inner {
        padding: 18px 20px 16px;
        box-sizing: border-box;
        overflow-x: clip;
        overflow-y: visible;
      }

      /* New SVG + HTML overlay layout */
      .house-viewport { width: 100%; overflow: hidden; }
      .house-stage {
        position: relative;
        width: 100%;
        max-width: 100%;
        margin: 0 auto;
        container-type: inline-size;
      }
      .house-geo { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
      .house-overlay { position: absolute; inset: 0; }
      .room-tile {
        position: absolute;
        box-sizing: border-box;
        border: 1px solid rgba(255,255,255,0.16);
        border-left-width: 3px;
        border-radius: 6px;
        padding: clamp(4px, 0.75cqw, 8px) clamp(5px, 0.95cqw, 10px);
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        align-items: flex-start;
        gap: 2px;
        overflow: hidden;
        min-width: 0;
        transition: filter 120ms ease, box-shadow 120ms ease;
      }
      .room-tile-top {
        width: 100%;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 4px;
        min-width: 0;
      }
      .room-humidity {
        font-size: clamp(8px, 1.1cqw, 11px);
        font-weight: 600;
        color: rgba(148, 163, 184, 0.85);
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .room-tile .room-name {
        width: 100%;
        font-size: clamp(9px, 1.35cqw, 12px);
        font-weight: 500;
        line-height: 1.2;
        white-space: normal;
        overflow: hidden;
        text-overflow: ellipsis;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        word-break: break-word;
      }
      .room-tile .room-temp {
        width: 100%;
        font-size: clamp(13px, 2.35cqw, 20px);
        font-weight: 700;
        line-height: 1.1;
      }
      .room-tile .room-temp.is-missing {
        font-size: clamp(9px, 1.4cqw, 11px);
      }
      .room-tile.clickable { cursor: pointer; }
      .room-tile.clickable:hover {
        filter: brightness(1.08);
        box-shadow: inset 0 0 0 1px rgba(255,255,255,0.2);
        z-index: 2;
      }
      .attic-label-overlay {
        position: absolute;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        pointer-events: none;
        color: #fff;
        text-shadow: 0 1px 6px rgba(0,0,0,0.75);
        font-size: clamp(10px, 1.5cqw, 13px);
        padding: 0 8px;
        box-sizing: border-box;
      }
      .attic-label-overlay .attic-name {
        font-weight: 500;
        color: rgba(255,255,255,0.82);
        font-size: clamp(9px, 1.3cqw, 12px);
      }
      .attic-label-overlay .attic-temp {
        font-weight: 700;
        font-size: clamp(13px, 2.2cqw, 18px);
        line-height: 1.1;
      }
      .attic-label-overlay.clickable { pointer-events: auto; cursor: pointer; }
      .attic-label-overlay .attic-name { font-weight: 600; color: rgba(255,255,255,0.95); }
      .attic-label-overlay .attic-temp { font-weight: 700; }

      /* Top row */
      .top-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 14px;
        flex-wrap: wrap;
      }
      .chip {
        display: inline-flex;
        align-items: center;
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(56, 189, 248, 0.12);
        border: 1px solid rgba(56, 189, 248, 0.28);
        color: #7dd3fc;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        white-space: nowrap;
      }
      .legend {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        font-size: 10px;
        color: var(--htc-muted);
      }
      .legend-item {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        white-space: nowrap;
      }
      .dot {
        width: 8px;
        height: 8px;
        border-radius: 999px;
        display: inline-block;
        flex-shrink: 0;
      }
      .dot-cold { background: #3b82f6; }
      .dot-comfort { background: #22c55e; }
      .dot-warm { background: #f59e0b; }
      .dot-hot { background: #ef4444; }

      /* Header */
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
      .card-subtitle {
        margin-top: 4px;
        font-size: 12px;
        color: var(--htc-muted);
        line-height: 1.3;
      }
      .badges {
        display: flex;
        align-items: stretch;
        gap: 8px;
        flex-shrink: 0;
      }
      .badge {
        padding: 7px 10px;
        border-radius: 10px;
        background: var(--htc-surface-2);
        border: 1px solid rgba(255,255,255,0.10);
        min-width: 72px;
        box-sizing: border-box;
      }
      .badge-label {
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--htc-muted-2);
        margin-bottom: 4px;
        white-space: nowrap;
      }
      .badge-value {
        font-size: 13px;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        line-height: 1.2;
        white-space: nowrap;
      }
      .badge-value-outside { color: #7dd3fc; }
      .badge-value-avg { color: #86efac; }

      /* Canvas / structure */
      .house-canvas {
        padding: 8px 6px 10px;
        user-select: none;
        overflow: visible;
        width: max-content;
        max-width: none;
        display: flex;
        flex-direction: column;
        align-items: center;
      }
      .house-scale-viewport {
        width: 100%;
        overflow-x: clip;
        overflow-y: hidden;
        position: relative;
      }
      .house-scale-inner {
        display: block;
        width: max-content;
        transform-origin: top left;
        will-change: transform;
      }
      .upper-block {
        display: flex;
        justify-content: center;
        width: 100%;
        min-width: min-content;
      }
      .upper-block-inner {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        width: max-content;
        min-width: min-content;
        max-width: 100%;
      }
      .upper-block-inner .house-shell {
        width: auto;
        min-width: min-content;
      }
      .house-grid {
        display: grid;
        gap: 0;
        width: max-content;
        min-width: min-content;
        max-width: none;
        align-items: end;
      }
      .align-end { align-items: end; }

      .house-shell {
        position: relative;
        border-left: 3px solid rgba(255,255,255,0.25);
        border-right: 3px solid rgba(255,255,255,0.25);
        border-bottom: 4px solid rgba(255,255,255,0.35);
        background: linear-gradient(180deg, rgba(255,255,255,0.02) 0%, rgba(0,0,0,0.20) 100%);
        padding: 6px;
        box-sizing: border-box;
        min-width: min-content;
      }
      .house-shell.border-top {
        border-top: 2px solid rgba(255,255,255,0.25);
      }
      .ground-line {
        position: relative;
      }
      .ground-line::before,
      .ground-line::after {
        content: "";
        position: absolute;
        bottom: -2px;
        width: 22px;
        height: 3px;
        background: repeating-linear-gradient(
          -45deg,
          rgba(163, 163, 163, 0.45),
          rgba(163, 163, 163, 0.45) 3px,
          transparent 3px,
          transparent 6px
        );
        pointer-events: none;
      }
      .ground-line::before { left: -25px; }
      .ground-line::after { right: -25px; }

      .wing-shell {
        background: rgba(255,255,255,0.02);
        padding: 6px;
        box-sizing: border-box;
        min-width: min-content;
      }
      .border-top { border-top: 2px solid rgba(255,255,255,0.25); }
      .border-right { border-right: 2px solid rgba(255,255,255,0.25); }
      .border-left { border-left: 2px solid rgba(255,255,255,0.30); }
      .border-bottom { border-bottom: 2px solid rgba(255,255,255,0.25); }
      .border-bottom-thick { border-bottom: 4px solid rgba(255,255,255,0.30); }

      .basement-shell {
        border-left: 2px solid rgba(255,255,255,0.20);
        border-right: 2px solid rgba(255,255,255,0.20);
        border-bottom: 2px solid rgba(255,255,255,0.20);
        border-radius: 0 0 12px 12px;
        background: rgba(0,0,0,0.30);
        padding: 6px;
        box-sizing: border-box;
        min-width: min-content;
      }
      .basement-wrap {
        padding: 0;
        min-width: 0;
        box-sizing: border-box;
      }
      .basement-empty {
        min-height: 0;
        background: transparent;
        border: none;
      }

      .wing-col-left, .wing-col-right {
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        min-width: 0;
      }
      .wing-roof-svg {
        width: 100%;
        height: 26px;
        display: block;
        overflow: visible;
      }
      .split-right-roof {
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        min-width: 0;
      }

      /* Roof / attic */
      .attic-wrap {
        position: relative;
        width: 100%;
      }
      .roof-svg {
        width: 100%;
        height: auto;
        display: block;
        overflow: visible;
      }
      .attic-label {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 8px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        pointer-events: none;
        text-align: center;
        padding: 0 10px;
      }
      .attic-name {
        font-size: 10px;
        font-weight: 500;
        color: #d4d4d8;
        line-height: 1.2;
        text-shadow: 0 1px 2px rgba(0,0,0,0.6);
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .attic-temp {
        font-size: 14px;
        font-weight: 700;
        color: #ffffff;
        line-height: 1.1;
        font-variant-numeric: tabular-nums;
        text-shadow: 0 1px 2px rgba(0,0,0,0.6);
      }

      /* Zone / rooms */
      .zone-grid {
        display: flex;
        gap: 6px;
        width: 100%;
        min-width: min-content;
        align-items: stretch;
      }
      .zone-empty {
        border: 1px dashed rgba(255,255,255,0.15);
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #6b7280;
        font-size: 11px;
        padding: 8px;
        box-sizing: border-box;
        background: rgba(255,255,255,0.01);
        min-width: 84px;
      }
      .room-cell {
        border: 1px solid rgba(255,255,255,0.2);
        border-radius: 10px;
        padding: 10px 10px 9px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 8px;
        min-width: 0;
        box-sizing: border-box;
        overflow: hidden;
        transition: filter 0.15s ease, transform 0.1s ease;
      }
      .room-cell:hover {
        filter: brightness(1.12);
      }
      .room-name {
        font-size: 11px;
        font-weight: 500;
        color: #e5e7eb;
        line-height: 1.3;
        overflow: hidden;
        text-overflow: ellipsis;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        white-space: normal;
        min-width: 0;
        word-break: break-word;
      }
      .room-temp {
        font-size: 18px;
        font-weight: 700;
        color: #ffffff;
        line-height: 1.15;
        font-variant-numeric: tabular-nums;
        letter-spacing: -0.01em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .room-temp.is-missing {
        font-size: 12px;
        font-weight: 600;
        color: #94a3b8;
        text-transform: capitalize;
      }

      .clickable {
        cursor: pointer;
      }
      .clickable:focus-visible {
        outline: 2px solid var(--htc-accent);
        outline-offset: 2px;
      }

      /* Footer */
      .footer {
        margin-top: 12px;
        padding-top: 12px;
        border-top: 1px solid var(--htc-border);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        font-size: 12px;
        color: var(--htc-muted);
      }
      .footer strong {
        font-weight: 600;
      }
      .coldest { color: #93c5fd; }
      .warmest { color: #fcd34d; }

      @media (max-width: 640px) {
        .card-inner { padding: 14px; }
        .card-header {
          flex-direction: column;
          align-items: flex-start;
        }
        .badges { width: 100%; }
        .badge { flex: 1; }
        .room-temp { font-size: 16px; }
        .house-canvas { padding: 6px 0 8px; }
        .ground-line::before, .ground-line::after { display: none; }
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
    this._collapsedZones = new Set();
    this._lastRoomsSig = "";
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
  }

  _emitConfig() {
    // Keep config normalized and stable.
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

  _updateStructure(key, value) {
    this._config = cloneConfig({
      ...this._config,
      structure: { ...this._config.structure, [key]: value },
    });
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

  _setRoom(zone, index, patch) {
    const rooms = deepClone(this._config.rooms);
    if (!rooms[zone]) rooms[zone] = [];
    if (!rooms[zone][index]) return;
    rooms[zone][index] = { ...rooms[zone][index], ...patch };
    this._config = cloneConfig({ ...this._config, rooms });
    // Avoid full re-render on every keystroke to preserve focus; emit only.
    this._emitConfig();
    this._refreshYamlPreview();
  }

  _addRoom(zone) {
    const rooms = deepClone(this._config.rooms);
    if (!rooms[zone]) rooms[zone] = [];
    rooms[zone].push({ name: `New ${ZONE_LABELS[zone] || "Room"}`, entity: "", size: 1 });
    this._collapsedZones.delete(zone);
    this._config = cloneConfig({ ...this._config, rooms });
    // Ensure structure is on when adding to a wing/floor that was disabled.
    const structure = { ...this._config.structure };
    if (zone === "upper") structure.upper_floor = true;
    if (zone === "basement" || zone === "basement_left" || zone === "basement_right" || zone === "basement_middle") structure.basement = true;
    if (zone === "left" || zone === "basement_left") structure.left_wing = true;
    if (zone === "right" || zone === "basement_right") structure.right_wing = true;
    this._config.structure = structure;
    this._config = cloneConfig(this._config);
    this._sync();
    this._emitConfig();
  }

  _removeRoom(zone, index) {
    const rooms = deepClone(this._config.rooms);
    if (!rooms[zone]) return;
    rooms[zone].splice(index, 1);
    this._config = cloneConfig({ ...this._config, rooms });
    this._sync();
    this._emitConfig();
  }

  _moveRoom(zone, index, delta) {
    const rooms = deepClone(this._config.rooms);
    const list = rooms[zone];
    if (!Array.isArray(list)) return;
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const [item] = list.splice(index, 1);
    list.splice(target, 0, item);
    this._config = cloneConfig({ ...this._config, rooms });
    this._sync();
    this._emitConfig();
  }

  _applyPreset(presetKey) {
    const preset = LAYOUT_PRESETS[presetKey];
    if (!preset) return;
    const next = cloneConfig({
      ...this._config,
      layout: presetKey,
      structure: { ...preset.structure },
      rooms: deepClone(preset.rooms),
      subtitle: "",
    });
    this._config = next;
    this._sync();
    this._emitConfig();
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

        <div class="section">
          <div class="section-header">
            <h3 class="section-title">Structure</h3>
          </div>
          <p class="section-hint">Choose which floors and side wings are visible. Rooms inside hidden sections are kept in config but not shown.</p>
          <div class="preset-row">
            <div class="field">
              <label for="layout-preset">Layout Preset</label>
              <select id="layout-preset">
                <option value="extension">2222 / 111111111 / 000 (Extension)</option>
                <option value="split">Split-Level</option>
                <option value="classic">Classic Box</option>
              </select>
            </div>
            <button type="button" class="btn btn-primary" id="apply-preset-btn">Apply Preset</button>
          </div>
          <div class="toggle-grid" id="structure-toggles">
            <label class="toggle-pill"><input type="checkbox" id="toggle-upper_floor" />2nd Floor</label>
            <label class="toggle-pill"><input type="checkbox" id="toggle-basement" />Basement</label>
            <label class="toggle-pill"><input type="checkbox" id="toggle-left_wing" />Left Wing</label>
            <label class="toggle-pill"><input type="checkbox" id="toggle-right_wing" />Right Wing / Garage</label>
          </div>
          <div class="row" style="margin-top:4px;">
            <div class="field" style="max-width:320px;">
              <label for="basement-align">Basement Position (simple mode)</label>
              <select id="basement-align">
                <option value="middle">Under Middle (Main Core)</option>
                <option value="left">Under Left Wing</option>
                <option value="right">Under Right Wing</option>
                <option value="full">Full Width</option>
              </select>
            </div>
            <div class="section-hint" style="margin:0; max-width:420px;">Position applies when you only use the middle basement room list. For mixed placement, add rooms to the specific Basement (Left/Middle/Right) sections below.</div>
          </div>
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
          <div class="section-header">
            <h3 class="section-title">Rooms &amp; Sensors</h3>
          </div>
          <p class="section-hint">Assign one temperature sensor entity per room. Click a room on the card to open more-info.</p>
          <div id="rooms-editor" class="section" style="gap:10px;"></div>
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

    // Threshold form
    const thresholdForm = this.shadowRoot.getElementById("threshold-form");
    thresholdForm.schema = THRESHOLD_SCHEMA;
    thresholdForm.computeLabel = (s) => THRESHOLD_LABELS[s.name] || s.name;
    thresholdForm.hass = this._hass;
    thresholdForm.addEventListener("value-changed", (e) => {
      e.stopPropagation();
      const v = e.detail.value || {};
      this._updateThresholds(v);
    });

    // Preset
    this.shadowRoot.getElementById("apply-preset-btn").addEventListener("click", () => {
      const sel = this.shadowRoot.getElementById("layout-preset");
      this._applyPreset(sel.value);
    });

    // Structure toggles
    [
      ["toggle-upper_floor", "upper_floor"],
      ["toggle-basement", "basement"],
      ["toggle-left_wing", "left_wing"],
      ["toggle-right_wing", "right_wing"],
    ].forEach(([id, key]) => {
      this.shadowRoot.getElementById(id).addEventListener("change", (e) => {
        this._updateStructure(key, !!e.target.checked);
      });
    });

    this.shadowRoot.getElementById("basement-align").addEventListener("change", (e) => {
      this._updateStructure("basement_align", e.target.value);
    });

    // YAML/JSON fallback
    this.shadowRoot.getElementById("refresh-yaml-btn").addEventListener("click", () => {
      this._refreshYamlPreview(true);
    });
    this.shadowRoot.getElementById("apply-yaml-btn").addEventListener("click", () => {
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

    // Layout preset
    const presetSel = this.shadowRoot.getElementById("layout-preset");
    if (presetSel) presetSel.value = LAYOUT_PRESETS[this._config.layout] ? this._config.layout : "extension";

    // Structure toggles
    this._setToggle("toggle-upper_floor", this._config.structure.upper_floor);
    this._setToggle("toggle-basement", this._config.structure.basement);
    this._setToggle("toggle-left_wing", this._config.structure.left_wing);
    this._setToggle("toggle-right_wing", this._config.structure.right_wing);

    const alignSel = this.shadowRoot.getElementById("basement-align");
    if (alignSel) alignSel.value = this._config.structure.basement_align || "middle";

    const roomsSig = this._getRoomsStructureSig();
    const roomsEditor = this.shadowRoot.getElementById("rooms-editor");
    const canPatchInPlace =
      roomsEditor &&
      roomsSig === this._lastRoomsSig &&
      typeof roomsEditor.querySelector === "function" &&
      roomsEditor.querySelector(".room-card");

    if (canPatchInPlace) {
      this._syncRoomsInPlace(roomsEditor);
    } else {
      this._renderRoomsEditor();
    }
    this._refreshYamlPreview();
  }

  _getRoomsStructureSig() {
    const s = this._config?.structure || {};
    const zones = ZONE_ORDER.map((z) => `${z}:${(this._config?.rooms?.[z] || []).length}`).join("|");
    return `${!!s.upper_floor},${!!s.basement},${!!s.left_wing},${!!s.right_wing}::${zones}`;
  }

  _syncRoomsInPlace(container) {
    container.querySelectorAll(".room-name-input").forEach((input) => {
      if (this.shadowRoot.activeElement === input) return;
      const zone = input.getAttribute("data-room-zone");
      const index = Number(input.getAttribute("data-room-index"));
      const nextVal = this._config?.rooms?.[zone]?.[index]?.name ?? "";
      if (input.value !== nextVal) input.value = nextVal;
    });
    container.querySelectorAll("[data-size-set]").forEach((btn) => {
      const zone = btn.getAttribute("data-size-set");
      const index = Number(btn.getAttribute("data-size-index"));
      const val = Number(btn.getAttribute("data-size-value"));
      const current = Math.max(1, Math.min(6, Number(this._config?.rooms?.[zone]?.[index]?.size) || 1));
      btn.classList.toggle("active", val === current);
    });
  }

  _setToggle(id, value) {
    const el = this.shadowRoot.getElementById(id);
    if (!el) return;
    el.checked = !!value;
    const pill = el.closest(".toggle-pill");
    if (pill) pill.classList.toggle("is-off", !value);
  }

  _isZoneEnabled(zone) {
    if (zone === "attic" || zone === "ground") return true;
    if (zone === "upper") return !!this._config.structure.upper_floor;
    if (zone === "basement") return !!this._config.structure.basement;
    if (zone === "left") return !!this._config.structure.left_wing;
    if (zone === "right") return !!this._config.structure.right_wing;
    return true;
  }

  _renderRoomsEditor() {
    const container = this.shadowRoot.getElementById("rooms-editor");
    if (!container) return;

    this._lastRoomsSig = this._getRoomsStructureSig();
    container.innerHTML = ZONE_ORDER.map((zone) => this._renderZoneBlock(zone)).join("");

    // Wire events
    container.querySelectorAll("[data-add-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._addRoom(btn.getAttribute("data-add-zone"));
      });
    });

    container.querySelectorAll("[data-toggle-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const zone = btn.getAttribute("data-toggle-zone");
        if (this._collapsedZones.has(zone)) this._collapsedZones.delete(zone);
        else this._collapsedZones.add(zone);
        this._renderRoomsEditor();
      });
    });

    container.querySelectorAll("[data-remove-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const zone = btn.getAttribute("data-remove-zone");
        const index = Number(btn.getAttribute("data-remove-index"));
        this._removeRoom(zone, index);
      });
    });

    container.querySelectorAll("[data-move-zone]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const zone = btn.getAttribute("data-move-zone");
        const index = Number(btn.getAttribute("data-move-index"));
        const delta = Number(btn.getAttribute("data-move-delta"));
        this._moveRoom(zone, index, delta);
      });
    });

    container.querySelectorAll("[data-room-zone]").forEach((input) => {
      const handler = (e) => {
        const zone = input.getAttribute("data-room-zone");
        const index = Number(input.getAttribute("data-room-index"));
        const field = input.getAttribute("data-room-field");
        let value = e.target.value;
        if (field === "size") value = Math.max(1, Math.min(6, Number(value) || 1));
        this._setRoom(zone, index, { [field]: value });
      };
      input.addEventListener("input", handler);
      input.addEventListener("change", handler);
    });

    // Size segmented buttons
    container.querySelectorAll("[data-size-set]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const zone = btn.getAttribute("data-size-set");
        const index = Number(btn.getAttribute("data-size-index"));
        const next = Math.max(1, Math.min(6, Number(btn.getAttribute("data-size-value")) || 1));
        const current = Math.max(1, Math.min(6, Number(this._config.rooms?.[zone]?.[index]?.size) || 1));
        if (next === current) return;
        this._setRoom(zone, index, { size: next });
        this._renderRoomsEditor();
      });
    });

    // Hydrate native HA entity selectors (only when structural render created hosts)
    container.querySelectorAll(".entity-picker-host").forEach((host) => {
      const zone = host.getAttribute("data-entity-zone");
      const index = Number(host.getAttribute("data-entity-index"));
      const value = host.getAttribute("data-entity-value") || "";

      const selectorEl = document.createElement("ha-selector");
      selectorEl.hass = this._hass;
      selectorEl.selector = { entity: { domain: "sensor", device_class: "temperature" } };
      selectorEl.value = value || undefined;
      selectorEl.label = "Temperature sensor";
      selectorEl.required = false;
      selectorEl.addEventListener("value-changed", (e) => {
        e.stopPropagation();
        const newValue = e.detail?.value ?? "";
        // Avoid no-op loops
        const current = (this._config.rooms?.[zone]?.[index]?.entity) || "";
        if (newValue === current) return;
        this._setRoom(zone, index, { entity: newValue });
      });

      host.innerHTML = "";
      host.appendChild(selectorEl);
    });
  }

  _renderZoneBlock(zone) {
    const rooms = this._config.rooms[zone] || [];
    const enabled = this._isZoneEnabled(zone);
    const label = ZONE_LABELS[zone] || zone;
    const desc = ZONE_DESCRIPTIONS[zone] || "";
    const collapsed = this._collapsedZones.has(zone);
    const disabledNote = !enabled
      ? `<div class="zone-disabled-note">This section is currently hidden by Structure toggles (rooms are kept).</div>`
      : "";

    const rows = rooms.length
      ? `<div class="room-list">
          ${rooms.map((room, index) => this._renderRoomRow(zone, room, index, rooms.length)).join("")}
        </div>`
      : `<div class="empty-rooms">No rooms configured for this section.</div>`;

    const chevron = collapsed
      ? `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z"/></svg>`
      : `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M7.41,15.41L12,10.83L16.59,15.41L18,14L12,8L6,14L7.41,15.41Z"/></svg>`;

    return `
      <div class="zone-block" data-zone-block="${zone}">
        <div class="zone-block-header">
          <button type="button" class="zone-collapse-btn" data-toggle-zone="${zone}" aria-label="Toggle ${label}" aria-expanded="${collapsed ? "false" : "true"}">
            <span class="zone-chevron">${chevron}</span>
            <span class="zone-name">${label}</span>
            <span class="zone-count">${rooms.length} room${rooms.length === 1 ? "" : "s"}</span>
          </button>
          <button type="button" class="btn btn-small btn-primary" data-add-zone="${zone}">+ Add Room</button>
        </div>
        ${!collapsed ? `
          ${disabledNote}
          <div class="zone-body">
            <div class="section-hint" style="margin:0;">${desc}</div>
            ${rows}
          </div>
        ` : ""}
      </div>
    `;
  }

  _renderRoomRow(zone, room, index, total = 1) {
    const name = (room?.name ?? "").replace(/"/g, "&quot;");
    const entity = (room?.entity ?? "");
    const size = Math.max(1, Math.min(6, Number(room?.size) || 1));
    const isFirst = index === 0;
    const isLast = index >= total - 1;
    const sizeOptions = [1, 2, 3, 4, 5, 6].map((n) => {
      const labels = { 1: "S", 2: "M", 3: "L", 4: "XL", 5: "XL+", 6: "XXL" };
      const active = n === size ? " active" : "";
      return `<button type="button" class="size-seg${active}" data-size-set="${zone}" data-size-index="${index}" data-size-value="${n}" title="Width ${n}">${labels[n]}</button>`;
    }).join("");

    return `
      <div class="room-card">
        <div class="room-card-top">
          <span class="room-index">${index + 1}</span>
          <input
            id="room-name-${zone}-${index}"
            class="native-input room-name-input"
            type="text"
            value="${name}"
            placeholder="Room name"
            aria-label="Room name"
            data-room-zone="${zone}"
            data-room-index="${index}"
            data-room-field="name"
          />
          <div class="room-card-actions">
            <button
              type="button"
              class="icon-btn"
              title="Move left"
              aria-label="Move room left"
              data-move-zone="${zone}"
              data-move-index="${index}"
              data-move-delta="-1"
              ${isFirst ? "disabled" : ""}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.41,16.58L10.83,12L15.41,7.41L14,6L8,12L14,18L15.41,16.58Z"/></svg>
            </button>
            <button
              type="button"
              class="icon-btn"
              title="Move right"
              aria-label="Move room right"
              data-move-zone="${zone}"
              data-move-index="${index}"
              data-move-delta="1"
              ${isLast ? "disabled" : ""}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.59,16.58L13.17,12L8.59,7.41L10,6L16,12L10,18L8.59,16.58Z"/></svg>
            </button>
            <button
              type="button"
              class="icon-btn danger"
              title="Remove room"
              aria-label="Remove room"
              data-remove-zone="${zone}"
              data-remove-index="${index}"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z"/></svg>
            </button>
          </div>
        </div>
        <div class="room-fields">
          <div class="field entity-field">
            <div class="entity-picker-host"
              data-entity-zone="${zone}"
              data-entity-index="${index}"
              data-entity-value="${entity.replace(/"/g, "&quot;")}"
            ></div>
          </div>
          <div class="size-row">
            <span class="field-label size-row-label">Width</span>
            <div class="size-segments" role="group" aria-label="Room width">${sizeOptions}</div>
          </div>
        </div>
      </div>
    `;
  }

  _refreshYamlPreview(force = false) {
    const ta = this.shadowRoot.getElementById("yaml-textarea");
    if (!ta) return;
    // Don't overwrite while user is actively typing in the textarea unless forced.
    const active = this.shadowRoot.activeElement === ta;
    if (active && !force) return;
    this._yamlDraft = JSON.stringify(this._config, null, 2);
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
    const raw = ta.value;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Config must be a JSON object.");
      }
      this._config = cloneConfig(parsed);
      this._yamlDraft = JSON.stringify(this._config, null, 2);
      ta.value = this._yamlDraft;
      this._setYamlError("");
      this._sync();
      this._emitConfig();
    } catch (err) {
      this._setYamlError(`Could not apply JSON: ${err.message || err}`);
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
