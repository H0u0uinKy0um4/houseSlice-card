import { getThermalStyle } from "./utils.js";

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

export function buildChimney(anchor, midTrack, positionRatio = 0.72) {
  if (!anchor || !midTrack) return null;
  const chimneyW = 14;
  const chimneyX = midTrack.x + midTrack.w * positionRatio;
  const slopeT = (chimneyX + chimneyW / 2 - (midTrack.x + midTrack.w / 2)) / (midTrack.w / 2 + 6);
  const slopeY = anchor.y + 2 + slopeT * anchor.h;
  const chimneyY = Math.max(4, slopeY - 24);
  const chimneyH = Math.max(16, slopeY - chimneyY + 8);
  return { x: chimneyX, y: chimneyY, w: chimneyW, h: chimneyH };
}

export function makeRoofShapes(anchor, roofStyle, withInner = false) {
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
export function solveFloorsLayout(house, config, opts = {}) {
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
