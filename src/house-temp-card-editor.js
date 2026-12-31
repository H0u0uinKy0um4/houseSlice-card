import { EDITOR_STYLES } from "./editor-styles.js";
import { UNASSIGNED_FLOOR_ID } from "./constants.js";
import { deepClone, escapeHtml, normalizeConfig } from "./utils.js";
import { getHassAreas, getHassFloors, getRegistrySignature, resolveRegistryHouse } from "./registry.js";

const GENERAL_SCHEMA = [
  { name: "title", selector: { text: {} } },
  { name: "outside_entity", selector: { entity: { domain: "sensor" } } },
  { name: "temperature_unit", selector: { text: {} } },
  { name: "max_width", selector: { number: { min: 0, max: 4000, step: 10, mode: "box", unit_of_measurement: "px" } } },
];

const GENERAL_LABELS = {
  title: "Card Title",
  outside_entity: "Outside Temperature Sensor (optional)",
  temperature_unit: "Temperature Unit Override (optional, e.g. °C)",
  max_width: "Maximum width in px (0 = full width)",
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

export class HouseTempCardEditor extends HTMLElement {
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
        max_width: this._config.max_width || 0,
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
