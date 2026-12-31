import { DEFAULT_THRESHOLDS, ZONE_ORDER } from "./constants.js";
import {
  escapeHtml,
  getEntityDisplay,
  getThermalStyle,
  isZoneEnabled,
  normalizeConfig,
} from "./utils.js";
import { getRegistrySignature, resolveLegacyHouse, resolveRegistryHouse } from "./registry.js";
import { solveFloorsLayout, solveHouseLayout } from "./layout.js";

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
    if (this._config.source === "hass") {
      const house = resolveRegistryHouse(this._hass, this._config);
      return Math.max(3, house.floors.length + 2);
    }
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
    const ids = new Set();
    if (this._config.outside_entity) ids.add(this._config.outside_entity);
    let prefix = "legacy|";
    if (this._config.source === "hass") {
      prefix = `hass|${getRegistrySignature(this._hass)}|`;
      const house = resolveRegistryHouse(this._hass, this._config);
      for (const room of house.rooms) {
        if (room.entity) ids.add(room.entity);
        if (room.humidity_entity) ids.add(room.humidity_entity);
      }
    } else {
      for (const zone of Object.keys(this._config.rooms)) {
        for (const room of this._config.rooms[zone] || []) {
          if (room.entity) ids.add(room.entity);
          if (room.humidity_entity) ids.add(room.humidity_entity);
        }
      }
    }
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
      const topLine = (s.kind === "core" || s.kind.startsWith("wing"))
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

    const rl = model.meta?.roofLabel;
    const atticLabel = rl ? `
      <div class="attic-label-overlay${rl.entity ? " clickable" : ""}"
           ${rl.entity ? `data-entity="${escapeHtml(rl.entity)}" title="${escapeHtml(rl.entity)}"` : ""}
           style="left:${pct(rl.x, w)}%;top:${pct(rl.y, h)}%;width:${pct(rl.w, w)}%;height:${pct(rl.h, h)}%;">
        <span class="attic-name">${escapeHtml(rl.name)}</span>
        <span class="attic-temp">${escapeHtml(rl.display)}</span>
      </div>
    ` : "";

    const maxWStyle = this._config.max_width > 0 ? ` max-width:${this._config.max_width}px;` : "";
    const ar = (w / h).toFixed(4);
    return `
      <div class="house-stage" style="aspect-ratio:${w} / ${h}; --htc-ar:${ar};${maxWStyle}">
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
    const house = this._config.source === "hass"
      ? resolveRegistryHouse(this._hass, this._config)
      : resolveLegacyHouse(this._config);
    house.rooms = house.rooms.map((r) => this._hydrateSpec(r));

    const thresholds = this._config.thresholds;
    let roofStyle;
    let atticReading = null;
    if (this._config.source === "hass") {
      const topFloorId = house.floors[0]?.id;
      const vals = house.rooms
        .filter((r) => r.floorId === topFloorId && typeof r.value === "number")
        .map((r) => r.value);
      const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
      roofStyle = getThermalStyle(avg, thresholds);
    } else {
      atticReading = house.rooms.find((r) => r.zone === "attic" && r.index === 0) || null;
      roofStyle = getThermalStyle(atticReading ? atticReading.value : null, thresholds);
    }

    let model;
    if (this._config.source === "hass") {
      model = solveFloorsLayout(house, this._config, { roofStyle });
    } else {
      const hydratedRooms = {};
      for (const zone of ZONE_ORDER) hydratedRooms[zone] = [];
      for (const r of house.rooms) {
        if (hydratedRooms[r.zone]) hydratedRooms[r.zone][r.index] = r;
      }
      model = solveHouseLayout(
        { ...this._config, rooms: hydratedRooms },
        { roofStyle, atticReading }
      );
    }

    const emptyNotice = model.meta?.empty
      ? `<div class="empty-state">No floors found in Home Assistant. Set up Floors and Rooms under <strong>Settings → Areas &amp; Zones</strong>, or switch the card to Legacy manual mode.</div>`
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
        color: var(--htc-text);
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
        width: min(100%, calc(var(--htc-max-h, clamp(340px, 56vh, 540px)) * var(--htc-ar, 2)));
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
        color: #e5e7eb;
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
        padding: 0 8px;
        box-sizing: border-box;
      }
      .attic-label-overlay .attic-name {
        font-size: clamp(9px, 1.3cqw, 12px);
        font-weight: 600;
        color: rgba(255,255,255,0.95);
        line-height: 1.2;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .attic-label-overlay .attic-temp {
        font-size: clamp(13px, 2.2cqw, 18px);
        font-weight: 700;
        line-height: 1.1;
        font-variant-numeric: tabular-nums;
      }
      .attic-label-overlay.clickable { pointer-events: auto; }
      .clickable { cursor: pointer; }
      .clickable:focus-visible { outline: 2px solid var(--htc-accent); outline-offset: 2px; }
      .clickable:hover { filter: brightness(1.08); }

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

      @media (max-width: 640px) {
        .card-inner { padding: 14px; }
        .card-header { flex-direction: column; align-items: flex-start; }
        .legend { gap: 8px; }
      }
    `;
  }
}
