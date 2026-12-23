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
  const U = 54; // px per room-size unit
  const MIN_TRACK = 170;
  const MAX_TRACK = 620;
  const SIDE_MIN = 120;
  const SIDE_MAX = 280;
  const OUTER_PAD = 10;
  const ROOF_H = 86;
  const WING_ROOF_H = 22;

  const maxUnitsPerRowMid = 6;
  const maxUnitsPerRowSide = 3;
  const maxUnitsPerRowBasement = 6;

  function rowCount(rooms, maxUnitsPerRow) {
    return splitRows(rooms, maxUnitsPerRow).length;
  }
  const upperRows = showUpper ? rowCount(upperRooms, maxUnitsPerRowMid) : 0;
  const groundRows = rowCount(groundRooms, maxUnitsPerRowMid);
  const leftRows = showLeftWing ? rowCount(leftRooms, maxUnitsPerRowSide) : 0;
  const rightRows = showRightWing ? rowCount(rightRooms, maxUnitsPerRowSide) : 0;
  const bMidRooms = bMid.length ? bMid : (basementFull ? [] : []);
  const bLeftRows = hasBasementLeft ? rowCount(bLeft, 3) : 0;
  const bMidRows = (hasBasementMiddle && bMidRooms.length) ? rowCount(bMidRooms, maxUnitsPerRowBasement) : (basementFull ? 1 : 0);
  const bRightRows = hasBasementRight ? rowCount(bRight, 3) : 0;

  const UPPER_H = showUpper ? Math.max(72, upperRows * 42 + 10) : 0;
  const GROUND_H = Math.max(72, groundRows * 42 + 10);
  const WING_H = Math.max(72, Math.max(leftRows, rightRows, 1) * 42 + 10);
  const BASEMENT_H = showBasement ? Math.max(62, Math.max(bLeftRows, bMidRows, bRightRows, 1) * 38 + 10) : 0;

  const leftUnits = showLeft ? Math.max(showLeftWing ? totalUnits(leftRooms) : 0, hasBasementLeft ? totalUnits(bLeft) : 0, 1) : 0;
  const rightUnits = showRight ? Math.max(showRightWing ? totalUnits(rightRooms) : 0, hasBasementRight ? totalUnits(bRight) : 0, 1) : 0;

  // Fit each mid row independently (prevents dead space), but use same track width for aligned core.
  const upperFit = showUpper ? clampNum(totalUnits(upperRooms) * U, MIN_TRACK, MAX_TRACK) : MIN_TRACK;
  const groundFit = clampNum(totalUnits(groundRooms) * U, MIN_TRACK, MAX_TRACK);
  const basementFit = hasBasementMiddle ? clampNum(totalUnits(bMid.length ? bMid : [{size:1}]) * U, MIN_TRACK, MAX_TRACK) : MIN_TRACK;
  // Core track based on ground/basement to avoid dead voids; upper wraps if needed.
  const midW = clampNum(Math.max(groundFit, basementFit, MIN_TRACK), MIN_TRACK, MAX_TRACK);

  const leftW = showLeft ? clamp(leftUnits * U, SIDE_MIN, SIDE_MAX) : 0;
  const rightW = showRight ? clamp(rightUnits * U, SIDE_MIN, SIDE_MAX) : 0;

  const totalW = OUTER_PAD * 2 + leftW + midW + rightW;
  const leftX = OUTER_PAD;
  const midX = leftX + leftW;
  const rightX = midX + midW;

  let y = 10;
  const atticY = y;
  const atticH = ROOF_H;
  y += ROOF_H;

  const upperY = y;
  const upperH = showUpper ? UPPER_H : 0;
  y += upperH;

  const wingRoofY = y;
  const wingRoofH = (showLeftWing || showRightWing) ? WING_ROOF_H : 0;
  y += wingRoofH;

  const groundY = y;
  const groundH = GROUND_H;
  const wingH = (showLeftWing || showRightWing) ? WING_H : 0;
  const mainBandH = Math.max(groundH, wingH);
  y += mainBandH;

  const basementY = y;
  const basementH = showBasement ? BASEMENT_H : 0;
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
  if (showLeftWing) {
    shells.push({ id: "left", zone: "left", kind: "wing-left", x: leftX, y: groundY, w: leftW, h: WING_H });
    const innerHighY = showUpper ? (upperY + upperH) : (groundY - Math.max(10, wingRoofH - 2));
    roofs.push({
      id: "left-lean",
      type: "polygon",
      points: [
        [leftX, groundY],      // outer top (flush with wing outer wall)
        [midX, innerHighY],    // inner high point at core wall
        [midX, groundY],       // inner bottom
      ],
    });
    roofs.push({
      id: "left-lean-cap",
      type: "polyline",
      points: [
        [leftX, groundY],
        [midX, innerHighY],
      ],
    });
  }
  if (showLeft && !showLeftWing && hasBasementLeft) {
    // basement-only left column placeholder (no wing room)
  }

  shells.push({ id: "ground", zone: "ground", kind: "core", x: midX, y: groundY, w: midW, h: groundH });

  if (showRightWing) {
    shells.push({ id: "right", zone: "right", kind: "wing-right", x: rightX, y: groundY, w: rightW, h: WING_H });
    const innerHighY = showUpper ? (upperY + upperH) : (groundY - Math.max(10, wingRoofH - 2));
    roofs.push({
      id: "right-lean",
      type: "polygon",
      points: [
        [midX + midW, innerHighY],          // inner high point at core wall
        [rightX + rightW, groundY],         // outer top (flush)
        [midX + midW, groundY],             // inner bottom
      ],
    });
    roofs.push({
      id: "right-lean-cap",
      type: "polyline",
      points: [
        [midX + midW, innerHighY],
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

  // We need stable mapping by original index; easier to use index-based layout.
  function pushZoneRoomsByIndex(zone, zoneRoomsList, shell, maxUnits) {
    if (!shell) return;
    const rows = splitRows(zoneRoomsList, maxUnits);
    const innerX = shell.x + 5;
    const innerY = shell.y + 5;
    const innerW = Math.max(20, shell.w - 10);
    const innerH = Math.max(20, shell.h - 10);
    const gap = 3;
    const rowH = (innerH - gap * (rows.length - 1)) / rows.length;
    let globalIndex = 0;
    rows.forEach((rowRooms, rowIndex) => {
      const unitsTotal = totalUnits(rowRooms);
      let cursorX = innerX;
      rowRooms.forEach((room, idxInRow) => {
        const size = Math.max(1, Number(room?.size) || 1);
        const isLast = idxInRow === rowRooms.length - 1;
        const cellW = isLast ? (innerX + innerW - cursorX) : (innerW * (size / unitsTotal));
        // find original index
        let originalIndex = globalIndex;
        // globalIndex maps in order
        rooms.push({
          zone,
          index: originalIndex,
          name: room?.name || "",
          entity: room?.entity || "",
          size,
          x: cursorX,
          y: innerY + rowIndex * (rowH + gap),
          w: Math.max(20, cellW - gap),
          h: rowH,
        });
        cursorX += cellW;
        globalIndex++;
      });
    });
  }

  // Attic is a single room rendered in roof; no tile cell.

  const shellById = Object.fromEntries(shells.map((s) => [s.id, s]));
  if (showUpper) pushZoneRoomsByIndex("upper", upperRooms, shellById.upper, 6);
  pushZoneRoomsByIndex("ground", groundRooms, shellById.ground, 6);
  if (showLeftWing) pushZoneRoomsByIndex("left", leftRooms, shellById.left, 3);
  if (showRightWing) pushZoneRoomsByIndex("right", rightRooms, shellById.right, 3);
  if (showBasement) {
    if (basementFull) pushZoneRoomsByIndex("basement", bMid, shellById["basement-full"], 8);
    else {
      if (shellById["basement-left"]) pushZoneRoomsByIndex("basement_left", bLeft, shellById["basement-left"], 3);
      if (shellById["basement-mid"]) pushZoneRoomsByIndex("basement", bMid, shellById["basement-mid"], 6);
      if (shellById["basement-right"]) pushZoneRoomsByIndex("basement_right", bRight, shellById["basement-right"], 3);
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
