import { getBasementSlots, sumRoomSizes } from "./utils.js";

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

export function solveHouseLayout(config) {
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
