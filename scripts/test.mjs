import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

import {
  normalizeConfig,
  detectSource,
  getThermalStyle,
  computeStats,
  getEntityDisplay,
  isZoneEnabled,
} from "../src/utils.js";
import {
  resolveRegistryHouse,
  resolveLegacyHouse,
  discoverAreaSensor,
  getHassFloors,
  getRegistrySignature,
} from "../src/registry.js";
import { solveHouseLayout, solveFloorsLayout } from "../src/layout.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// --- Legacy unit tests (source modules) ---
const cfg = normalizeConfig({
  title: "My House",
  outside_entity: "sensor.outside",
  thresholds: { cold: 18, comfort: 22.5, warm: 25 },
  structure: { left_wing: true, right_wing: false, upper_floor: true, basement: true },
  rooms: {
    ground: [{ name: "Living", entity: "sensor.living_temp" }],
  },
});
assert.equal(cfg.source, "legacy");
assert.equal(cfg.title, "My House");
assert.equal(cfg.structure.right_wing, false);
assert.equal(cfg.structure.left_wing, true);
assert.equal(cfg.rooms.ground[0].entity, "sensor.living_temp");
assert.ok(Array.isArray(cfg.rooms.attic));
assert.ok(Array.isArray(cfg.rooms.upper));

assert.equal(isZoneEnabled("attic", cfg.structure), true);
assert.equal(isZoneEnabled("right", cfg.structure), false);
assert.equal(isZoneEnabled("left", cfg.structure), true);

const cold = getThermalStyle(10, cfg.thresholds);
const comfort = getThermalStyle(20, cfg.thresholds);
const warm = getThermalStyle(24, cfg.thresholds);
const hot = getThermalStyle(28, cfg.thresholds);
const unknown = getThermalStyle(null, cfg.thresholds);
assert.equal(cold.label, "Cold");
assert.equal(comfort.label, "Comfort");
assert.equal(warm.label, "Warm");
assert.equal(hot.label, "Hot");
assert.equal(unknown.label, "Unknown");
assert.match(cold.gradient, /linear-gradient/);
assert.match(hot.border, /^#/);

const stats = computeStats([
  { name: "A", value: 10 },
  { name: "B", value: 20 },
  { name: "C", value: 25 },
]);
assert.equal(stats.avg, 55 / 3);
assert.equal(stats.minRoom.name, "A");
assert.equal(stats.maxRoom.name, "C");

const statsEmpty = computeStats([{ name: "X", value: null }]);
assert.equal(statsEmpty.avg, null);
assert.equal(statsEmpty.count, 0);

// --- Legacy layout solver tests ---
const sevenRoomUpperCfg = normalizeConfig({
  structure: { left_wing: false, right_wing: true, upper_floor: true, basement: true },
  rooms: {
    upper: [
      { name: "Master Bed", entity: "" },
      { name: "Bathroom", entity: "" },
      { name: "Kids Room", entity: "" },
      { name: "Puda", entity: "" },
      { name: "Hala", entity: "" },
      { name: "Loznice", entity: "" },
      { name: "New 2nd Floor", entity: "" },
    ],
    ground: [
      { name: "Chodba", entity: "" },
      { name: "Sednicka", entity: "" },
      { name: "Spizirna", entity: "" },
      { name: "Skladek", entity: "" },
    ],
    right: [{ name: "Side Garage", entity: "" }],
  },
});
const layoutModel = solveHouseLayout(sevenRoomUpperCfg, {
  atticReading: { name: "Attic", display: "18.0 °C", entity: "" },
});
const upperTiles = layoutModel.rooms.filter((r) => r.zone === "upper");
assert.equal(upperTiles.length, 7);
assert.ok(upperTiles.every((r) => r.y === upperTiles[0].y));
for (let i = 1; i < upperTiles.length; i++) {
  assert.ok(upperTiles[i].x > upperTiles[i - 1].x);
}
const upperShell = layoutModel.shells.find((s) => s.id === "upper");
const groundShell = layoutModel.shells.find((s) => s.id === "ground");
assert.equal(upperShell.y + upperShell.h, groundShell.y);
assert.ok(layoutModel.meta.chimney);
assert.ok(layoutModel.meta.datum);
assert.ok(layoutModel.meta.roofLabel);

const oneStoryModel = solveHouseLayout(
  normalizeConfig({
    structure: { left_wing: true, right_wing: true, upper_floor: false, basement: false },
    rooms: {},
  })
);
assert.ok(oneStoryModel.shells.find((s) => s.id === "left"));
assert.ok(oneStoryModel.shells.find((s) => s.id === "right"));
assert.equal(oneStoryModel.shells.find((s) => s.id === "upper"), undefined);

// --- Native HA Floors & Areas fixtures ---
const hass = {
  floors: {
    ground_floor: { floor_id: "ground_floor", name: "Ground Floor", level: 0 },
    upper_floor: { floor_id: "upper_floor", name: "Upper Floor", level: 1 },
    basement: { floor_id: "basement", name: "Basement", level: -1 },
  },
  areas: {
    kitchen: { area_id: "kitchen", name: "Kitchen", floor_id: "ground_floor", temperature_entity_id: null, humidity_entity_id: "sensor.kitchen_humidity" },
    living: { area_id: "living", name: "Living Room", floor_id: "ground_floor", temperature_entity_id: "sensor.living_area_temp", humidity_entity_id: null },
    bedroom: { area_id: "bedroom", name: "Bedroom", floor_id: "upper_floor", temperature_entity_id: null, humidity_entity_id: null },
    cellar: { area_id: "cellar", name: "Cellar", floor_id: "basement", temperature_entity_id: "sensor.cellar_temp", humidity_entity_id: null },
    shed: { area_id: "shed", name: "Shed", floor_id: null, temperature_entity_id: "sensor.shed_temp", humidity_entity_id: null },
  },
  entities: {
    "sensor.bedroom_climate_temperature": { entity_id: "sensor.bedroom_climate_temperature", device_id: "dev_bed", area_id: null },
    "sensor.kitchen_temp_discovery": { entity_id: "sensor.kitchen_temp_discovery", device_id: "dev_kitchen", area_id: "kitchen" },
    "sensor.kitchen_hidden_temp": { entity_id: "sensor.kitchen_hidden_temp", device_id: null, area_id: "kitchen", hidden: true },
  },
  devices: {
    dev_bed: { id: "dev_bed", area_id: "bedroom" },
    dev_kitchen: { id: "dev_kitchen", area_id: "kitchen" },
  },
  states: {
    "sensor.living_area_temp": { state: "21.4", attributes: { device_class: "temperature", unit_of_measurement: "°C" } },
    "sensor.cellar_temp": { state: "15.2", attributes: { device_class: "temperature", unit_of_measurement: "°C" } },
    "sensor.kitchen_humidity": { state: "48", attributes: { device_class: "humidity", unit_of_measurement: "%" } },
    "sensor.bedroom_climate_temperature": { state: "19.8", attributes: { device_class: "temperature", unit_of_measurement: "°C" } },
    "sensor.kitchen_temp_discovery": { state: "22.1", attributes: { device_class: "temperature", unit_of_measurement: "°C" } },
    "sensor.kitchen_hidden_temp": { state: "99", attributes: { device_class: "temperature", unit_of_measurement: "°C" } },
    "sensor.shed_temp": { state: "12", attributes: { device_class: "temperature", unit_of_measurement: "°C" } },
    "sensor.outside": { state: "4.5", attributes: { unit_of_measurement: "°C" } },
  },
};

const nativeCfg = normalizeConfig({ title: "Native House", outside_entity: "sensor.outside" });
assert.equal(nativeCfg.source, "hass");
assert.equal("rooms" in nativeCfg, false);
assert.equal("structure" in nativeCfg, false);
assert.equal(detectSource({ source: "hass", rooms: { ground: [] } }), "hass");
assert.equal(detectSource({ source: "legacy" }), "legacy");
assert.equal(detectSource({ floors: { hidden: [] } }), "hass");

assert.deepEqual(getHassFloors(hass).map((f) => f.floor_id), ["upper_floor", "ground_floor", "basement"]);

const house = resolveRegistryHouse(hass, nativeCfg);
assert.deepEqual(house.floors.map((f) => f.id), ["upper_floor", "ground_floor", "basement"]);
assert.equal(house.rooms.length, 4);
const byArea = Object.fromEntries(house.rooms.map((r) => [r.areaId, r]));
assert.equal(byArea.kitchen.entity, "sensor.kitchen_temp_discovery"); // entity.area_id, hidden skipped
assert.equal(byArea.kitchen.humidity_entity, "sensor.kitchen_humidity"); // area.humidity_entity_id
assert.equal(byArea.living.entity, "sensor.living_area_temp"); // area.temperature_entity_id
assert.equal(byArea.bedroom.entity, "sensor.bedroom_climate_temperature"); // device.area_id fallback
assert.equal(byArea.cellar.entity, "sensor.cellar_temp");
assert.equal(byArea.shed, undefined); // unassigned excluded by default

// Overrides take priority over registry discovery
const overridden = resolveRegistryHouse(hass, normalizeConfig({
  floors: { overrides: { ground_floor: { areas: { kitchen: { name: "Main Kitchen", entity: "sensor.custom_temp", size: 3 } } } } },
}));
assert.equal(overridden.rooms.find((r) => r.areaId === "kitchen").name, "Main Kitchen");
assert.equal(overridden.rooms.find((r) => r.areaId === "kitchen").entity, "sensor.custom_temp");
assert.equal(overridden.rooms.find((r) => r.areaId === "kitchen").size, 3);
assert.equal(discoverAreaSensor(hass, hass.areas.kitchen, "temperature", "sensor.override"), "sensor.override");

// Hidden floors/areas and unassigned areas
const filtered = resolveRegistryHouse(hass, normalizeConfig({
  floors: { hidden: ["basement"], hidden_areas: ["living"], include_unassigned: true },
}));
assert.deepEqual(filtered.floors.map((f) => f.id), ["upper_floor", "ground_floor", "__unassigned__"]);
assert.equal(filtered.rooms.some((r) => r.areaId === "living"), false);
assert.equal(filtered.rooms.find((r) => r.areaId === "shed").entity, "sensor.shed_temp");

// Explicit floor order
const reordered = resolveRegistryHouse(hass, normalizeConfig({ floors: { order: ["basement", "ground_floor", "upper_floor"] } }));
assert.deepEqual(reordered.floors.map((f) => f.id), ["basement", "ground_floor", "upper_floor"]);

// Native layout solver
const nativeModel = solveFloorsLayout(house, nativeCfg);
assert.equal(nativeModel.meta.mode, "hass");
assert.equal(nativeModel.shells.filter((s) => s.kind !== "attic").length, 3);
assert.equal(nativeModel.meta.roofLabel, null);
assert.ok(nativeModel.meta.chimney);
assert.ok(nativeModel.meta.datum);
assert.deepEqual(nativeModel.meta.levelTags.map((t) => t.label), ["Upper Floor", "Ground Floor", "Basement"]);
const groundBand = nativeModel.shells.find((s) => s.id === "ground");
assert.equal(nativeModel.meta.datum.y, groundBand.y + groundBand.h);
for (const f of house.floors) {
  const tiles = nativeModel.rooms.filter((r) => r.floorId === f.id);
  assert.ok(tiles.length > 0);
  assert.ok(tiles.every((r) => r.y === tiles[0].y), `single row for ${f.id}`);
  for (let i = 1; i < tiles.length; i++) {
    assert.ok(tiles[i].x > tiles[i - 1].x);
    assert.ok(tiles[i - 1].x + tiles[i - 1].w <= tiles[i].x + 0.01);
  }
  const shell = nativeModel.shells.find((s) => s.zone === f.id);
  assert.ok(tiles.every((r) => r.x >= shell.x && r.x + r.w <= shell.x + shell.w + 0.01));
}
assert.equal(solveFloorsLayout(resolveRegistryHouse({}, nativeCfg), nativeCfg).meta.empty, true);

// Registry signature reactivity
const sig1 = getRegistrySignature(hass);
assert.equal(getRegistrySignature(hass), sig1);
const hassChanged = { ...hass, areas: { ...hass.areas, kitchen: { ...hass.areas.kitchen, temperature_entity_id: "sensor.other" } } };
assert.notEqual(getRegistrySignature(hassChanged), sig1);

// Legacy spec conversion
const legacySpecs = resolveLegacyHouse(cfg).rooms;
assert.ok(legacySpecs.some((r) => r.zone === "ground" && r.entity === "sensor.living_temp"));

// --- Bundle/integration test ---
function makeEl(tag = "div") {
  const el = {
    tagName: String(tag).toUpperCase(),
    style: {},
    dataset: {},
    children: [],
    innerHTML: "",
    textContent: "",
    className: "",
    _attrs: {},
    _listeners: {},
    classList: {
      _set: new Set(),
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); },
      toggle(c, force) {
        if (force === undefined) {
          if (this._set.has(c)) this._set.delete(c); else this._set.add(c);
          return;
        }
        if (force) this._set.add(c); else this._set.delete(c);
      },
      contains(c) { return this._set.has(c); },
    },
    setAttribute(k, v) { this._attrs[k] = String(v); },
    getAttribute(k) { return this._attrs[k] ?? null; },
    appendChild(ch) { this.children.push(ch); return ch; },
    addEventListener(ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); },
    dispatchEvent(ev) { (this._listeners[ev.type] || []).forEach((fn) => fn(ev)); return true; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getElementById() { return null; },
    closest() { return null; },
    attachShadow() {
      this.shadowRoot = makeEl("shadow-root");
      this.shadowRoot.activeElement = null;
      return this.shadowRoot;
    },
  };
  return el;
}

function makeShadow() {
  const root = makeEl("shadow-root");
  root.activeElement = null;
  root.innerHTML = "";
  root.querySelectorAll = (sel) => root._bound?.[sel] || [];
  root.getElementById = (id) => root._byId?.[id] || null;
  return root;
}

const registry = new Map();
class FakeHTMLElement {
  constructor() {
    const base = makeEl("host");
    Object.assign(this, base);
    this.shadowRoot = makeShadow();
  }
  attachShadow() { return this.shadowRoot; }
}

const sandbox = {
  console,
  Math,
  Number,
  String,
  Array,
  Object,
  Set,
  Map,
  JSON,
  Error,
  CustomEvent: class CustomEvent {
    constructor(type, init) {
      this.type = type;
      this.detail = init?.detail;
      this.bubbles = !!init?.bubbles;
      this.composed = !!init?.composed;
    }
  },
  HTMLElement: FakeHTMLElement,
  customElements: {
    define(name, cls) { registry.set(name, cls); },
    get(name) { return registry.get(name); },
  },
  window: { customCards: [], addEventListener() {}, removeEventListener() {} },
  document: {
    createElement(tag) {
      const Cls = registry.get(tag);
      if (Cls) {
        const inst = new Cls();
        if (!inst.shadowRoot) inst.shadowRoot = makeShadow();
        return inst;
      }
      return makeEl(tag);
    },
    activeElement: null,
  },
};

const bundleCode = fs.readFileSync(path.join(rootDir, "house-temp-card.js"), "utf8");
vm.runInNewContext(bundleCode, sandbox);

const Card = registry.get("house-temp-card");
const Editor = registry.get("house-temp-card-editor");
assert.ok(Card, "house-temp-card should be registered");
assert.ok(Editor, "house-temp-card-editor should be registered");
assert.equal(sandbox.window.customCards.length, 1);
assert.equal(sandbox.window.customCards[0].type, "house-temp-card");

const stub = Card.getStubConfig();
assert.equal(stub.title, "House Thermal Profile");
assert.equal(stub.thresholds.cold, 18);
assert.equal(stub.rooms, undefined);

// Native card renders directly from hass.floors / hass.areas with zero manual room config
const nativeCard = new Card();
nativeCard.shadowRoot.querySelectorAll = () => [];
nativeCard.shadowRoot.getElementById = () => null;
nativeCard.setConfig({ title: "Auto House", outside_entity: "sensor.outside" });
assert.ok(nativeCard.shadowRoot.innerHTML.includes("No floors found"));
nativeCard.hass = hass;
const html = nativeCard.shadowRoot.innerHTML;
assert.equal(html.includes("No floors found"), false);
for (const expected of ["Kitchen", "22.1 °C", "48%", "Living Room", "21.4 °C", "Bedroom", "19.8 °C", "Cellar", "15.2 °C", "4.5 °C", "Upper Floor", "Ground Floor", "Basement"]) {
  assert.ok(html.includes(expected), `expected native card to render ${expected}`);
}
assert.ok(html.includes('data-entity="sensor.kitchen_temp_discovery"'));
assert.ok(nativeCard.getCardSize() >= 5);
const snapBefore = nativeCard._snapshot();
nativeCard.hass = {
  ...hass,
  states: { ...hass.states, "sensor.kitchen_temp_discovery": { state: "25.5", attributes: { device_class: "temperature", unit_of_measurement: "°C" } } },
};
assert.notEqual(nativeCard._snapshot(), snapBefore);
assert.ok(nativeCard.shadowRoot.innerHTML.includes("25.5 °C"));

// more-info click test
const clickable = makeEl("div");
clickable.setAttribute("data-entity", "sensor.kitchen_temp_discovery");
nativeCard.shadowRoot.querySelectorAll = (sel) => (sel === "[data-entity]" ? [clickable] : []);
nativeCard._bindInteractions();
let fired = null;
nativeCard.addEventListener("hass-more-info", (e) => { fired = e.detail; });
clickable.dispatchEvent({ type: "click", stopPropagation() {} });
assert.equal(fired?.entityId, "sensor.kitchen_temp_discovery");

// Legacy card compatibility
const legacyConfig = {
  title: "My House",
  source: "legacy",
  outside_entity: "sensor.outside_temp",
  rooms: {
    ground: [
      { name: "Kitchen", entity: "sensor.kitchen_temp" },
      { name: "Living Room", entity: "sensor.living_temp" },
    ],
  },
};
const card = new Card();
card.shadowRoot.querySelectorAll = () => [];
card.shadowRoot.getElementById = () => null;
card.setConfig(legacyConfig);
assert.ok(card.shadowRoot.innerHTML.includes("House Thermal Profile") === false);
assert.ok(card.shadowRoot.innerHTML.includes("My House"));
assert.ok(card.shadowRoot.innerHTML.includes("Living Room"));
card.hass = {
  states: {
    "sensor.outside_temp": { state: "4.5", attributes: { unit_of_measurement: "°C" } },
    "sensor.kitchen_temp": { state: "22.6", attributes: { unit_of_measurement: "°C" } },
    "sensor.living_temp": { state: "21.0", attributes: { unit_of_measurement: "°C" } },
  },
};
assert.ok(card.shadowRoot.innerHTML.includes("4.5 °C"));
assert.ok(card.shadowRoot.innerHTML.includes("22.6 °C"));
assert.ok(card.shadowRoot.innerHTML.includes("21.0 °C"));

// Editor smoke test (native)
const editor = new Editor();
editor.shadowRoot.querySelectorAll = () => [];
editor.shadowRoot.getElementById = (id) => {
  if (!editor._els) editor._els = {};
  if (!editor._els[id]) {
    const el = makeEl(id === "yaml-textarea" ? "textarea" : "div");
    if (id === "yaml-textarea") el.value = "";
    if (id === "layout-preset") el.value = "extension";
    editor._els[id] = el;
  }
  return editor._els[id];
};
editor.hass = hass;
editor.setConfig({ title: "Auto House" });
const floorsHtml = editor.shadowRoot.getElementById("floors-editor").innerHTML;
assert.ok(floorsHtml.includes("Upper Floor"));
assert.ok(floorsHtml.includes("Ground Floor"));
assert.ok(floorsHtml.includes("Kitchen"));
assert.ok(floorsHtml.includes("Auto: sensor.kitchen_temp_discovery"));
assert.equal(editor.shadowRoot.getElementById("legacy-structure-section").style.display, "none");
assert.equal(editor.shadowRoot.getElementById("floors-section").style.display, "");
let emitted = null;
editor.addEventListener("config-changed", (e) => { emitted = e.detail.config; });
editor._setAreaOverride("ground_floor", "kitchen", { entity: "sensor.manual_kitchen" });
assert.equal(emitted.floors.overrides.ground_floor.areas.kitchen.entity, "sensor.manual_kitchen");
editor._updateFloors({ hidden: ["basement"] });
assert.deepEqual(emitted.floors.hidden, ["basement"]);
editor._setAreaOverride("ground_floor", "kitchen", { entity: "" });
assert.equal(editor._config.floors.overrides.ground_floor?.areas?.kitchen?.entity, undefined);

// Legacy editor config emission & room reordering
editor.setConfig(legacyConfig);
assert.equal(editor.shadowRoot.getElementById("legacy-structure-section").style.display, "");
assert.equal(editor.shadowRoot.getElementById("floors-section").style.display, "none");
editor._config.title = "Changed";
editor._emitConfig();
assert.equal(emitted.title, "Changed");
editor.setConfig({
  ...legacyConfig,
  rooms: {
    ...legacyConfig.rooms,
    ground: [
      { name: "First", entity: "" },
      { name: "Second", entity: "" },
      { name: "Third", entity: "" },
    ],
  },
});
editor._moveRoom("ground", 0, 1);
assert.deepEqual(editor._config.rooms.ground.map((r) => r.name), ["Second", "First", "Third"]);
editor._moveRoom("ground", 2, -1);
assert.deepEqual(editor._config.rooms.ground.map((r) => r.name), ["Second", "Third", "First"]);
editor._moveRoom("ground", 0, -1);
assert.deepEqual(editor._config.rooms.ground.map((r) => r.name), ["Second", "Third", "First"]);

console.log("All tests passed.");
