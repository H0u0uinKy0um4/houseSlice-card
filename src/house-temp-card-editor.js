import { EDITOR_STYLES } from "./editor-styles.js";
import { UNASSIGNED_FLOOR_ID, LAYOUT_PRESETS, ZONE_DESCRIPTIONS, ZONE_LABELS, ZONE_ORDER } from "./constants.js";
import { deepClone, escapeHtml, normalizeConfig } from "./utils.js";
import { getHassAreas, getHassFloors, getRegistrySignature, resolveRegistryHouse } from "./registry.js";

const GENERAL_SCHEMA = [
  {
    name: "source",
    selector: {
      select: {
        mode: "dropdown",
        options: [
          { value: "auto", label: "Auto (HA Floors & Rooms, legacy fallback)" },
          { value: "hass", label: "Home Assistant Floors & Rooms" },
          { value: "legacy", label: "Legacy manual rooms" },
        ],
      },
    },
  },
  { name: "title", selector: { text: {} } },
  { name: "outside_entity", selector: { entity: { domain: "sensor" } } },
  { name: "temperature_unit", selector: { text: {} } },
  { name: "max_width", selector: { number: { min: 0, max: 4000, step: 10, mode: "box", unit_of_measurement: "px" } } },
];

const GENERAL_LABELS = {
  source: "Data source",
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
    this._collapsedZones = new Set();
    this._collapsedHassFloors = new Set();
    this._lastRoomsSig = "";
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
    if (this._config?.source !== "legacy") {
      const sig = this._getFloorsSig();
      if (sig !== this._lastFloorsSig) {
        this._lastFloorsSig = sig;
        this._sync();
      }
    }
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
      if (v === "" || v === undefined || v === null || (k === "size" && Number(v) === 1)) delete next[k];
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

        <div class="section" id="floors-section">
          <div class="section-header">
            <h3 class="section-title">Home Assistant Floors &amp; Rooms</h3>
          </div>
          <p class="section-hint">Floors and rooms are read automatically from Home Assistant (Settings → Areas &amp; Zones). Temperature and humidity sensors are auto-detected from each area's sensor setting and its assigned entities.</p>
          <label class="toggle-pill">
            <input type="checkbox" id="toggle-include-unassigned" />
            Include areas without a floor
          </label>
          <div id="floors-editor" class="section" style="gap:10px;"></div>
        </div>

        <div class="divider"></div>

        <div class="section" id="legacy-structure-section">
          <div class="section-header">
            <h3 class="section-title">Structure (Legacy Manual)</h3>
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

        <div class="section" id="legacy-rooms-section">
          <div class="section-header">
            <h3 class="section-title">Rooms &amp; Sensors (Legacy Manual)</h3>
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
      const prevSource = this._config?.source;
      const v = e.detail.value || {};
      this._config = cloneConfig({ ...this._config, ...v });
      if (this._config.source !== prevSource) this._sync();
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

    this.shadowRoot.getElementById("toggle-include-unassigned").addEventListener("change", (e) => {
      this._updateFloors({ include_unassigned: !!e.target.checked });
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

    const isLegacy = this._config.source === "legacy";
    const floorsSection = this.shadowRoot.getElementById("floors-section");
    const legacyStructure = this.shadowRoot.getElementById("legacy-structure-section");
    const legacyRooms = this.shadowRoot.getElementById("legacy-rooms-section");
    if (floorsSection) floorsSection.style.display = isLegacy ? "none" : "";
    if (legacyStructure) legacyStructure.style.display = isLegacy ? "" : "none";
    if (legacyRooms) legacyRooms.style.display = isLegacy ? "" : "none";

    const generalForm = this.shadowRoot.getElementById("general-form");
    if (generalForm) {
      generalForm.hass = this._hass;
      generalForm.data = {
        source: this._config.source || "auto",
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

    if (!isLegacy) {
      const includeToggle = this.shadowRoot.getElementById("toggle-include-unassigned");
      if (includeToggle) includeToggle.checked = !!this._config.floors?.include_unassigned;
      const sig = this._getFloorsSig();
      if (sig !== this._lastFloorsSig) {
        this._lastFloorsSig = sig;
        this._renderFloorsEditor();
      }
    }

    if (isLegacy) {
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
    }

    if (isLegacy) {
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
    }
    this._refreshYamlPreview();
  }

  _getFloorsSig() {
    const fc = this._config?.floors || {};
    const shape = {};
    for (const [fid, fo] of Object.entries(fc.overrides || {})) {
      const areas = {};
      for (const [aid, ao] of Object.entries(fo.areas || {})) {
        if (ao.hidden !== undefined || ao.size !== undefined) {
          areas[aid] = { hidden: !!ao.hidden, size: ao.size || 1 };
        }
      }
      shape[fid] = { hidden: !!fo.hidden, areas };
    }
    return `${this._config?.source || "auto"}|${getRegistrySignature(this._hass)}|${JSON.stringify({
      include_unassigned: !!fc.include_unassigned,
      hidden: fc.hidden || [],
      hidden_areas: fc.hidden_areas || [],
      order: fc.order || [],
      area_order: fc.area_order || [],
      shape,
    })}`;
  }

  _renderHassAreaRow(floorId, area, areaOverride, resolved, hidden) {
    const key = `${floorId}|${area.area_id}`;
    const name = (areaOverride?.name || "").replace(/"/g, "&quot;");
    const entity = (areaOverride?.entity || "").replace(/"/g, "&quot;");
    const humidityEntity = (areaOverride?.humidity_entity || "").replace(/"/g, "&quot;");
    const size = Math.max(1, Math.min(6, Number(areaOverride?.size) || 1));
    const sizeOptions = [1, 2, 3, 4, 5, 6].map((n) => {
      const labels = { 1: "S", 2: "M", 3: "L", 4: "XL", 5: "XL+", 6: "XXL" };
      return `<button type="button" class="size-seg${n === size ? " active" : ""}" data-hass-size="${escapeHtml(key)}" data-hass-size-value="${n}" title="Width ${n}">${labels[n]}</button>`;
    }).join("");
    return `
      <div class="room-card${hidden ? " is-hidden" : ""}">
        <div class="room-card-top">
          <input class="native-input room-name-input" type="text" value="${name}"
            placeholder="${escapeHtml(area.name || area.area_id)} (from Home Assistant)"
            aria-label="Room name override" data-hass-area-name="${escapeHtml(key)}" />
          <label class="toggle-pill">
            <input type="checkbox" data-hass-area-visible="${escapeHtml(key)}" ${hidden ? "" : "checked"} />
            Show
          </label>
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
          <div class="size-row">
            <span class="field-label size-row-label">Width</span>
            <div class="size-segments" role="group" aria-label="Room width">${sizeOptions}</div>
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
      ? areas.map((area) => this._renderHassAreaRow(id, area, floorOverride?.areas?.[area.area_id], resolvedByKey.get(`${id}::${area.area_id}`), hiddenAreas.has(area.area_id) || !!floorOverride?.areas?.[area.area_id]?.hidden)).join("")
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
    const fc = this._config.floors || {};
    const overrides = fc.overrides || {};
    const hiddenFloors = new Set(fc.hidden || []);
    const hiddenAreas = new Set(fc.hidden_areas || []);
    const explicitOrder = (fc.order || []).filter((id) => floors.some((f) => f.floor_id === id));
    const orderedIds = [...explicitOrder, ...floors.map((f) => f.floor_id).filter((id) => !explicitOrder.includes(id))];
    const displayFloors = orderedIds.map((id) => floors.find((f) => f.floor_id === id));

    let html = "";
    if (!displayFloors.length) {
      html += `<div class="empty-rooms">No Home Assistant floors found. Create floors under Settings → Areas &amp; Zones.</div>`;
    }
    displayFloors.forEach((floor, idx) => {
      html += this._renderHassFloorBlock({
        id: floor.floor_id,
        name: floor.name,
        level: floor.level,
        areas: areas.filter((a) => a.floor_id === floor.floor_id),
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
      html += this._renderHassFloorBlock({
        id: UNASSIGNED_FLOOR_ID,
        name: "Areas without a floor",
        level: null,
        areas: unassigned,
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
        const floors = deepClone(this._config.floors);
        if (floors.overrides?.[id]?.hidden !== undefined) {
          delete floors.overrides[id].hidden;
          if (!Object.keys(floors.overrides[id]).length) delete floors.overrides[id];
        }
        this._updateFloors({ hidden: [...current], overrides: floors.overrides || {} });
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
        const floors = deepClone(this._config.floors);
        const areaOverride = floors.overrides?.[floorId]?.areas?.[areaId];
        if (areaOverride?.hidden !== undefined) {
          delete areaOverride.hidden;
          if (!Object.keys(areaOverride).length) delete floors.overrides[floorId].areas[areaId];
          if (!Object.keys(floors.overrides[floorId].areas).length) delete floors.overrides[floorId].areas;
          if (!Object.keys(floors.overrides[floorId]).length) delete floors.overrides[floorId];
        }
        this._updateFloors({ hidden_areas: [...current], overrides: floors.overrides || {} });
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
    container.querySelectorAll("[data-hass-size]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [floorId, areaId] = btn.getAttribute("data-hass-size").split("|");
        const size = Math.max(1, Math.min(6, Number(btn.getAttribute("data-hass-size-value")) || 1));
        this._setAreaOverride(floorId, areaId, { size }, true);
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
      selectorEl.required = false;
      selectorEl.addEventListener("value-changed", (e) => {
        e.stopPropagation();
        const newValue = e.detail?.value ?? "";
        const current = this._config.floors?.overrides?.[floorId]?.areas?.[areaId]?.[kind] || "";
        if (newValue === current) return;
        this._setAreaOverride(floorId, areaId, { [kind]: newValue }, false);
      });
      host.innerHTML = "";
      host.appendChild(selectorEl);
    });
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
