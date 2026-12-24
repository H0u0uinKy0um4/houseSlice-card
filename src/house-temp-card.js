import { DEFAULT_LAYOUT, LAYOUT_PRESETS, ZONE_LABELS } from "./constants.js";
import {
  computeStats,
  escapeHtml,
  formatTemp,
  getEntityDisplay,
  getThermalStyle,
  getBasementSlots,
  isZoneEnabled,
  normalizeConfig,
  sumRoomSizes,
} from "./utils.js";

export class HouseTempCard extends HTMLElement {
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
