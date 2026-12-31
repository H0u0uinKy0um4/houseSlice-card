import { getBasementSlots, getThermalStyle, sumRoomSizes } from "./utils.js";

function clampNum(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function zoneRooms(config, zone) {
  const list = config?.rooms?.[zone];
  return Array.isArray(list) ? list : [];
}

function totalUnits(rooms) {
  return Math.max(1, sumRoomSizes(rooms));
}

/** Single horizontal row of room tiles inside a shell; tiles scale by `size` weight. */
function layoutSingleRow(rooms, shell, gap = 4, pad = 5, zone = "") {
  if (!shell || !Array.isArray(rooms) || rooms.length === 0) return [];
  const innerX = shell.x + pad;
  const innerY = shell.y + pad;
  const innerW = Math.max(20, shell.w - pad * 2);
  const innerH = Math.max(20, shell.h - pad * 2);
  const totalGap = gap * Math.max(0, rooms.length - 1);
  const availW = Math.max(12 * rooms.length, innerW - totalGap);
  const unitsTotal = totalUnits(rooms);
  const cells = [];
  let cursorX = innerX;

  rooms.forEach((room, idx) => {
    const size = Math.max(1, Number(room?.size) || 1);
    const isLast = idx === rooms.length - 1;
    const tileW = isLast
      ? Math.max(12, innerX + innerW - cursorX)
      : Math.max(12, availW * (size / unitsTotal));
    cells.push({ ...room, ...(zone ? { zone } : {}), index: idx, size, x: cursorX, y: innerY, w: tileW, h: innerH });
    cursorX += tileW + gap;
  });
  return cells;
}

export function buildChimney(anchor, midTrack) {
  if (!anchor || !midTrack) return null;
  const chimneyW = 14;
  const chimneyX = midTrack.x + midTrack.w * 0.72;
  const slopeT = (chimneyX + chimneyW / 2 - (midTrack.x + midTrack.w / 2)) / (midTrack.w / 2 + 6);
  const slopeY = anchor.y + 2 + slopeT * anchor.h;
  const chimneyY = Math.max(4, slopeY - 24);
  const chimneyH = Math.max(16, slopeY - chimneyY + 8);
  return { x: chimneyX, y: chimneyY, w: chimneyW, h: chimneyH };
}

export function makeRoofShapes(anchor, roofStyle) {
  const { x, y, w, h } = anchor;
  const poly = (pts) => pts.map((p) => p.map((n) => Number(n.toFixed(2))).join(",")).join(" ");
  return [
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
    {
      id: "main-roof-cap",
      type: "polyline",
      points: poly([
        [x - 6, y + h + 2],
        [x + w / 2, y + 2],
        [x + w + 6, y + h + 2],
      ]),
      stroke: "rgba(255,255,255,0.42)",
      strokeWidth: 2.5,
    },
  ];
}

function truncateLabel(label, max = 14) {
  const str = String(label || "").trim();
  return str.length > max ? `${str.slice(0, max - 1)}…` : str;
}

/** Legacy manual-config layout (attic / upper / ground / wings / basement slots). */
export function solveHouseLayout(config, opts = {}) {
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
  const bLeft = basementSlots.left || [];
  const bMid = (basementSlots.middle && basementSlots.middle.length) ? basementSlots.middle : [];
  const bRight = basementSlots.right || [];

  const U = 84;
  const MIN_TRACK = 240;
  const MAX_TRACK = 960;
  const SIDE_MIN = 120;
  const SIDE_MAX = 320;
  const OUTER_PAD = 24;
  const ROOF_H = 86;
  const WING_ROOF_H = 26;

  const UPPER_H = showUpper ? 76 : 0;
  const GROUND_H = 78;
  const WING_H = 78;
  const BASEMENT_H = showBasement ? 68 : 0;

  const leftUnits = showLeft ? Math.max(showLeftWing ? totalUnits(leftRooms) : 0, hasBasementLeft ? totalUnits(bLeft) : 0, 1) : 0;
  const rightUnits = showRight ? Math.max(showRightWing ? totalUnits(rightRooms) : 0, hasBasementRight ? totalUnits(bRight) : 0, 1) : 0;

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

  const atticShell = { id: "attic", zone: "attic", kind: "attic", x: midX, y: atticY, w: midW, h: atticH };
  shells.push(atticShell);

  const roofStyle = opts.roofStyle || getThermalStyle(null, config?.thresholds);
  roofs.push(...makeRoofShapes(atticShell, roofStyle));

  if (showUpper) {
    shells.push({ id: "upper", zone: "upper", kind: "core", x: midX, y: upperY, w: midW, h: upperH });
  }

  const wingInnerHighY = groundY - WING_ROOF_H;
  if (showLeftWing) {
    shells.push({ id: "left", zone: "left", kind: "wing-left", x: leftX, y: groundY, w: leftW, h: WING_H });
    roofs.push({
      id: "left-lean",
      type: "polygon",
      points: [
        [leftX, groundY],
        [midX, wingInnerHighY],
        [midX, groundY],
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

  shells.push({ id: "ground", zone: "ground", kind: "core", x: midX, y: groundY, w: midW, h: groundH });

  if (showRightWing) {
    shells.push({ id: "right", zone: "right", kind: "wing-right", x: rightX, y: groundY, w: rightW, h: WING_H });
    roofs.push({
      id: "right-lean",
      type: "polygon",
      points: [
        [midX + midW, wingInnerHighY],
        [rightX + rightW, groundY],
        [midX + midW, groundY],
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

  const shellById = Object.fromEntries(shells.map((s) => [s.id, s]));
  const push = (zone, list, shell) => rooms.push(...layoutSingleRow(list, shell, 4, 5, zone));
  if (showUpper) push("upper", upperRooms, shellById.upper);
  push("ground", groundRooms, shellById.ground);
  if (showLeftWing) push("left", leftRooms, shellById.left);
  if (showRightWing) push("right", rightRooms, shellById.right);
  if (showBasement) {
    if (basementFull) push("basement", bMid, shellById["basement-full"]);
    else {
      if (shellById["basement-left"]) push("basement_left", bLeft, shellById["basement-left"]);
      if (shellById["basement-mid"]) push("basement", bMid, shellById["basement-mid"]);
      if (shellById["basement-right"]) push("basement_right", bRight, shellById["basement-right"]);
    }
  }

  const groundShell = shellById.ground;
  const leftWingShell = shellById.left;
  const rightWingShell = shellById.right;
  const upperShell = shellById.upper;
  const basementLeftmost = shells.filter((s) => s.kind === "basement").sort((a, b) => a.x - b.x)[0];

  const gY = groundShell.y + groundShell.h;
  const gLeft = (leftWingShell ? leftWingShell.x : groundShell.x) - 14;
  const gRight = (rightWingShell ? rightWingShell.x + rightWingShell.w : groundShell.x + groundShell.w) + 14;
  const groundLeftX = leftWingShell ? leftWingShell.x : groundShell.x;
  const levelTags = [];
  if (upperShell) levelTags.push({ label: "2F", x: upperShell.x - 6, y: upperShell.y + upperShell.h / 2 + 3 });
  levelTags.push({ label: "1F", x: groundLeftX - 6, y: groundShell.y + groundShell.h / 2 + 3 });
  if (basementLeftmost) levelTags.push({ label: "B1", x: basementLeftmost.x - 6, y: basementLeftmost.y + basementLeftmost.h / 2 + 3 });

  const atticReading = opts.atticReading;
  const roofLabel = atticReading
    ? {
        x: atticShell.x,
        y: atticShell.y + atticShell.h * 0.34,
        w: atticShell.w,
        h: atticShell.h * 0.58,
        name: atticReading.name || "Attic",
        display: atticReading.display || "—",
        entity: atticReading.entity || "",
      }
    : null;

  return {
    viewBox: { w: totalW, h: totalH },
    tracks: { left: { x: leftX, w: leftW }, mid: { x: midX, w: midW }, right: { x: rightX, w: rightW } },
    shells,
    roofs,
    rooms,
    meta: {
      mode: "legacy",
      datum: { y: gY, left: gLeft, right: gRight },
      levelTags,
      chimney: buildChimney(atticShell, { x: midX, w: midW }),
      roofStyle,
      roofLabel,
      showLeft, showRight, showUpper, showBasement, showLeftWing, showRightWing,
      basementFull, wingRoofH, groundY, midX, midW, totalW, totalH,
    },
  };
}

/** Native HA Floors & Areas layout: one band per floor, sorted top-to-bottom by level. */
export function solveFloorsLayout(house, config, opts = {}) {
  const floors = house?.floors || [];
  const allRooms = house?.rooms || [];
  const U = 92;
  const MIN_TRACK = 260;
  const MAX_TRACK = 960;
  const GUTTER = 82;
  const ROOF_H = 72;
  const FLOOR_H = 72;
  const BASEMENT_H = 66;
  const UNASSIGNED_H = 64;

  if (floors.length === 0) {
    return {
      viewBox: { w: 320, h: 40 },
      tracks: { mid: { x: GUTTER, w: 160 } },
      shells: [],
      roofs: [],
      rooms: [],
      meta: { mode: "hass", empty: true, datum: null, levelTags: [], chimney: null, roofStyle: null, roofLabel: null, totalW: 320, totalH: 40 },
    };
  }

  const roomsForFloor = (floor) => allRooms.filter((r) => r.floorId === floor.id);
  const bandWidth = (floor) => clampNum(totalUnits(roomsForFloor(floor)) * U, MIN_TRACK, MAX_TRACK);
  const midW = clampNum(Math.max(...floors.map(bandWidth), MIN_TRACK), MIN_TRACK, MAX_TRACK);
  const totalW = GUTTER * 2 + midW;

  let groundIdx = -1;
  floors.forEach((f, i) => { if (!f.isUnassigned && f.level >= 0) groundIdx = i; });
  if (groundIdx < 0) floors.forEach((f, i) => { if (!f.isUnassigned) groundIdx = i; });

  let y = 10;
  const roofAnchor = { id: "attic", zone: "attic", kind: "attic", x: GUTTER, y, w: midW, h: ROOF_H };
  const roofs = makeRoofShapes(roofAnchor, opts.roofStyle || getThermalStyle(null, config?.thresholds));
  y += ROOF_H;

  const shells = [];
  const rooms = [];
  floors.forEach((floor, idx) => {
    const list = roomsForFloor(floor);
    const w = bandWidth(floor);
    const x = GUTTER + (midW - w) / 2;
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

  const totalH = y + 10;
  const groundShell = shells.find((s) => s.id === "ground");
  const datum = groundShell
    ? { y: groundShell.y + groundShell.h, left: GUTTER - 12, right: GUTTER + midW + 12 }
    : null;
  const levelTags = shells.map((s) => ({
    label: truncateLabel(s.floorName || (s.level < 0 ? `B${Math.abs(s.level)}` : `L${s.level}`)),
    x: s.x - 8,
    y: s.y + s.h / 2 + 3,
  }));

  return {
    viewBox: { w: totalW, h: totalH },
    tracks: { mid: { x: GUTTER, w: midW } },
    shells,
    roofs,
    rooms,
    meta: {
      mode: "hass",
      datum,
      levelTags,
      chimney: buildChimney(roofAnchor, { x: GUTTER, w: midW }),
      roofStyle: opts.roofStyle || getThermalStyle(null, config?.thresholds),
      roofLabel: null,
      totalW, totalH,
    },
  };
}
