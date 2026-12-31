import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

import {
  normalizeConfig,
  normalizeFloorsConfig,
  getThermalStyle,
  computeStats,
  getEntityDisplay,
} from "../src/utils.js";
import {
  resolveRegistryHouse,
  discoverAreaSensor,
  getHassFloors,
  getRegistrySignature,
} from "../src/registry.js";
import { solveFloorsLayout } from "../src/layout.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// --- Config normalization (native only) ---
const cfg = normalizeConfig({
  title: "My House",
  outside_entity: "sensor.outside",
  thresholds: { cold: 18, comfort: 22.5, warm: 25 },
});
assert.equal(cfg.title, "My House");
assert.equal(cfg.outside_entity, "sensor.outside");
assert.equal("max_width" in cfg, false);
assert.deepEqual(cfg.thresholds, { cold: 18, comfort: 22.5, warm: 25 });
assert.deepEqual(cfg.floors, {
  include_unassigned: false,
  hidden: [],
  hidden_areas: [],
  area_order: [],
  order: [],
  attic_area: "",
  overrides: {},
});
assert.equal("rooms" in cfg, false);
assert.equal("structure" in cfg, false);
assert.equal("source" in cfg, false);
assert.equal("layout" in cfg, false);

// Legacy keys are ignored (no crash), native floors still normalize
const legacyish = normalizeConfig({ rooms: { ground: [] }, structure: { upper_floor: false }, layout: "split" });
assert.equal("rooms" in legacyish, false);
assert.equal("structure" in legacyish, false);

const floorsCfg = normalizeFloorsConfig({
  include_unassigned: true,
  hidden: ["basement"],
  order: ["upper_floor", "ground_floor"],
  attic_area: "bedroom",
  overrides: {
    ground_floor: {
      name: "Main",
      area_order: ["kitchen", "living"],
      areas: { kitchen: { name: "Kitchen", entity: "sensor.k", humidity_entity: "sensor.kh", hidden: false } },
    },
  },
});
assert.equal(floorsCfg.include_unassigned, true);
assert.deepEqual(floorsCfg.hidden, ["basement"]);
assert.deepEqual(floorsCfg.order, ["upper_floor", "ground_floor"]);
assert.equal(floorsCfg.overrides.ground_floor.areas.kitchen.name, "Kitchen");
assert.equal(floorsCfg.attic_area, "bedroom");
assert.equal("size" in (floorsCfg.overrides.ground_floor.areas.kitchen || {}), false);

// Top-level shorthand accepted
assert.equal(normalizeConfig({ attic_area: "bedroom" }).floors.attic_area, "bedroom");

// --- Thermal / stats / entity display ---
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

const displayMissing = getEntityDisplay({ states: {} }, "sensor.nope", "°C");
assert.equal(displayMissing.missing, true);
assert.equal(displayMissing.display, "—");

const displayValue = getEntityDisplay({ states: { "sensor.t": { state: "21.5", attributes: { unit_of_measurement: "°C" } } } }, "sensor.t", "°C");
assert.equal(displayValue.value, 21.5);
assert.equal(displayValue.display, "21.5 °C");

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

assert.deepEqual(getHassFloors(hass).map((f) => f.floor_id), ["upper_floor", "ground_floor", "basement"]);

const house = resolveRegistryHouse(hass, cfg);
assert.deepEqual(house.floors.map((f) => f.id), ["upper_floor", "ground_floor", "basement"]);
assert.equal(house.rooms.length, 4);
const byArea = Object.fromEntries(house.rooms.map((r) => [r.areaId, r]));
assert.equal(byArea.kitchen.entity, "sensor.kitchen_temp_discovery"); // entity.area_id, hidden skipped
assert.equal(byArea.kitchen.humidity_entity, "sensor.kitchen_humidity"); // area.humidity_entity_id
assert.equal(byArea.living.entity, "sensor.living_area_temp"); // area.temperature_entity_id
assert.equal(byArea.bedroom.entity, "sensor.bedroom_climate_temperature"); // device.area_id fallback
assert.equal(byArea.cellar.entity, "sensor.cellar_temp");
assert.equal(byArea.shed, undefined); // unassigned excluded by default
assert.equal("size" in byArea.kitchen, false);

// Overrides take priority over registry discovery
const overridden = resolveRegistryHouse(hass, normalizeConfig({
  floors: { overrides: { ground_floor: { areas: { kitchen: { name: "Main Kitchen", entity: "sensor.custom_temp" } } } } },
}));
assert.equal(overridden.rooms.find((r) => r.areaId === "kitchen").name, "Main Kitchen");
assert.equal(overridden.rooms.find((r) => r.areaId === "kitchen").entity, "sensor.custom_temp");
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

// Per-floor area order (room position on floor)
const areaOrdered = resolveRegistryHouse(hass, normalizeConfig({
  floors: { overrides: { ground_floor: { area_order: ["living", "kitchen"] } } },
}));
assert.deepEqual(areaOrdered.floors.find((f) => f.id === "ground_floor").areaIds, ["living", "kitchen"]);
assert.deepEqual(areaOrdered.rooms.filter((r) => r.floorId === "ground_floor").map((r) => r.areaId), ["living", "kitchen"]);

// Explicit attic area: removed from its floor row, exposed as house.attic
const atticHouse = resolveRegistryHouse(hass, normalizeConfig({ floors: { attic_area: "bedroom" } }));
assert.equal(atticHouse.attic.areaId, "bedroom");
assert.equal(atticHouse.attic.name, "Bedroom");
assert.equal(atticHouse.attic.entity, "sensor.bedroom_climate_temperature");
assert.equal(atticHouse.attic.isAttic, true);
assert.equal(atticHouse.rooms.some((r) => r.areaId === "bedroom"), false);
// Floor whose only visible area is the attic is dropped (no blank band / stray label)
assert.deepEqual(atticHouse.floors.map((f) => f.id), ["ground_floor", "basement"]);

// Unknown attic area falls back to null
assert.equal(resolveRegistryHouse(hass, normalizeConfig({ floors: { attic_area: "nope" } })).attic, null);
assert.equal(resolveRegistryHouse(hass, cfg).attic, null);

// Attic tile is placed inside the roof region, above the first floor band
const atticModel = solveFloorsLayout(atticHouse, cfg, { roofStyle: getThermalStyle(19.8, cfg.thresholds) });
const atticTile = atticModel.rooms.find((r) => r.areaId === "bedroom");
assert.ok(atticTile, "attic tile exists");
const topShell = atticModel.shells.find((s) => s.kind !== "attic");
assert.ok(atticTile.y + atticTile.h <= topShell.y + 0.01, "attic tile stays above floors");
assert.ok(atticTile.x >= topShell.x && atticTile.x + atticTile.w <= topShell.x + topShell.w + 0.01, "attic tile inside house width");
assert.equal(atticModel.meta.hasAttic, true);
assert.equal(atticModel.shells.some((s) => s.kind === "attic"), false);

// No attic => no extra tile, flag false
const noAtticModel = solveFloorsLayout(house, cfg);
assert.equal(noAtticModel.meta.hasAttic, false);
assert.equal(noAtticModel.rooms.some((r) => r.areaId === "bedroom" && r.floorId === "upper_floor" && !r.isAttic), true);

// Regression: an attic area on an otherwise empty top floor ("Puda") leaves no blank band or label,
// and the attic tile stays inside the roof triangle, clear of the chimney.
const atticHass = {
  ...hass,
  floors: {
    ...hass.floors,
    puda: { floor_id: "puda", name: "Puda", level: 2 },
  },
  areas: {
    ...hass.areas,
    puda: { area_id: "puda", name: "Puda", floor_id: "puda", temperature_entity_id: "sensor.puda_temp", humidity_entity_id: null },
  },
  entities: {
    ...hass.entities,
    "sensor.puda_temp": { entity_id: "sensor.puda_temp", device_id: null, area_id: "puda" },
  },
  states: {
    ...hass.states,
    "sensor.puda_temp": { state: "17.3", attributes: { device_class: "temperature", unit_of_measurement: "°C" } },
  },
};
const pudaHouse = resolveRegistryHouse(atticHass, normalizeConfig({ floors: { attic_area: "puda" } }));
assert.equal(pudaHouse.attic.areaId, "puda");
assert.equal(pudaHouse.attic.entity, "sensor.puda_temp");
assert.equal(pudaHouse.floors.some((f) => f.id === "puda"), false);
const pudaModel = solveFloorsLayout(pudaHouse, cfg, { roofStyle: getThermalStyle(17.3, cfg.thresholds) });
assert.equal(pudaModel.shells.some((s) => s.id === "floor-puda"), false);
assert.ok(pudaModel.roofs.some((r) => r.id === "main-roof-inner"), "roof has inset gable border for attic");
assert.equal(noAtticModel.roofs.some((r) => r.id === "main-roof-inner"), false);
const pudaTile = pudaModel.rooms.find((r) => r.areaId === "puda");
assert.ok(pudaTile, "attic tile rendered");
assert.equal(pudaTile.isAttic, true);
assert.ok(pudaTile.x + pudaTile.w < pudaModel.meta.chimney.x, "attic tile clear of chimney");
const firstFloorShell = pudaModel.shells[0];
const pudaTag = pudaModel.meta.levelTags.find((t) => t.label === "Puda");
assert.ok(pudaTag, "attic left label present");
assert.ok(pudaTag.y < firstFloorShell.y, "attic left label aligned with roof row, not a floor band");
assert.ok(pudaTag.y > pudaTile.y && pudaTag.y < pudaTile.y + pudaTile.h, "attic label aligned with attic tile");
assert.ok(pudaTile.y + pudaTile.h <= firstFloorShell.y, "attic tile above first floor band");
assert.ok(pudaTile.x >= firstFloorShell.x && pudaTile.x + pudaTile.w <= firstFloorShell.x + firstFloorShell.w, "attic tile within house width");
// Basement ("Sklep") still renders below ground
assert.ok(pudaModel.shells.some((s) => s.kind === "basement"), "basement shell present");

// Empty floors passed directly to the layout are skipped too
const emptyFloorModel = solveFloorsLayout(
  {
    floors: [
      { id: "empty", name: "Empty", level: 3 },
      ...pudaHouse.floors,
    ],
    rooms: pudaHouse.rooms,
    attic: pudaHouse.attic,
  },
  cfg
);
assert.equal(emptyFloorModel.shells.some((s) => s.id === "floor-empty"), false);

// Native layout solver
const nativeModel = solveFloorsLayout(house, cfg);
assert.equal(nativeModel.shells.filter((s) => s.kind !== "attic").length, 3);
assert.equal(nativeModel.meta.roofLabel, null);
assert.ok(nativeModel.meta.chimney);
assert.ok(nativeModel.meta.datum);
assert.deepEqual(nativeModel.meta.levelTags.map((t) => t.label), ["Upper Floor", "Ground Floor", "Basement"]);
const groundBand = nativeModel.shells.find((s) => s.id === "ground");
assert.equal(nativeModel.meta.datum.y, groundBand.y + groundBand.h);

// All floor shells share the same horizontal width/position (single coordinate space)
const floorShells = nativeModel.shells.filter((s) => s.kind !== "attic");
for (const s of floorShells) {
  assert.equal(s.x, floorShells[0].x, `x aligned for ${s.id}`);
  assert.equal(s.w, floorShells[0].w, `width aligned for ${s.id}`);
}
// House stretches across the viewBox: compact left label column, tiny right pad only
const firstShell = floorShells[0];
assert.ok(firstShell.x > 0 && firstShell.x <= 86, "compact left label gutter");
assert.equal(nativeModel.viewBox.w - (firstShell.x + firstShell.w), 14, "minimal right pad");
assert.equal(nativeModel.meta.datum.right, nativeModel.viewBox.w - 2, "ground line spans to right edge");

// Rooms are in a single row per floor and fill the shared width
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
  // Fluid/even tracks: all room tiles share the same width
  assert.ok(tiles.every((r) => Math.abs(r.w - tiles[0].w) < 0.01), `even tiles for ${f.id}`);
}
// 6 rooms in a row stretch evenly across the shared house width
const sixRoomHouse = {
  floors: [{ id: "ground_floor", name: "Ground Floor", level: 0 }],
  rooms: Array.from({ length: 6 }, (_, i) => ({
    key: `ground_floor::r${i}`,
    floorId: "ground_floor",
    areaId: `r${i}`,
    name: `Room ${i}`,
    entity: "",
    humidity_entity: "",
  })),
};
const sixRoomModel = solveFloorsLayout(sixRoomHouse, cfg);
const sixShell = sixRoomModel.shells[0];
const sixTiles = sixRoomModel.rooms;
assert.equal(sixTiles.length, 6);
assert.ok(sixTiles.every((r) => Math.abs(r.w - sixTiles[0].w) < 0.01), "6 tiles share equal width");
assert.ok(sixTiles.every((r) => r.x >= sixShell.x && r.x + r.w <= sixShell.x + sixShell.w + 0.01));
assert.ok(sixShell.w > 500, "6-room house band uses full track width");
assert.equal(solveFloorsLayout({ floors: [], rooms: [] }, cfg).meta.empty, true);

// Registry signature reactivity
const sig1 = getRegistrySignature(hass);
assert.equal(getRegistrySignature(hass), sig1);
const hassChanged = { ...hass, areas: { ...hass.areas, kitchen: { ...hass.areas.kitchen, temperature_entity_id: "sensor.other" } } };
assert.notEqual(getRegistrySignature(hassChanged), sig1);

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

const card = new Card();
card.setConfig({ title: "Native Test", floors: { include_unassigned: true } });
card.hass = hass;
assert.match(card.shadowRoot.innerHTML, /House Thermal Profile|Native Test/);
assert.match(card.shadowRoot.innerHTML, /house-stage/);
assert.match(card.shadowRoot.innerHTML, /--htc-ar:/);
// Stage stays full width but height is capped independently so the card never overflows the viewport
assert.match(card.shadowRoot.innerHTML, /max-height:\s*clamp\(240px,\s*56vh,\s*540px\)/);
assert.match(card.shadowRoot.innerHTML, /preserveAspectRatio="none"/);
assert.match(card.shadowRoot.innerHTML, /Kitchen/);
assert.match(card.shadowRoot.innerHTML, /Shed/); // include_unassigned true

const atticCard = new Card();
atticCard.setConfig({ title: "Attic Test", floors: { attic_area: "bedroom" } });
atticCard.hass = hass;
assert.match(atticCard.shadowRoot.innerHTML, /data-entity="sensor\.bedroom_climate_temperature"/);
assert.match(atticCard.shadowRoot.innerHTML, /attic-tile/);
assert.match(atticCard.shadowRoot.innerHTML, /Bedroom/);
assert.equal((atticCard.shadowRoot.innerHTML.match(/data-entity="sensor\.bedroom_climate_temperature"/g) || []).length, 1);

const editor = new Editor();
editor.setConfig({ title: "Editor Test" });
editor.hass = hass;
assert.match(editor.shadowRoot.innerHTML, /Home Assistant Floors/);
assert.match(editor.shadowRoot.innerHTML, /attic-area-select/);
assert.match(editor.shadowRoot.innerHTML, /Attic \/ roof room/);
assert.doesNotMatch(editor.shadowRoot.innerHTML, /Structure \(Legacy Manual\)/);
assert.doesNotMatch(editor.shadowRoot.innerHTML, /Layout Preset/);
assert.doesNotMatch(editor.shadowRoot.innerHTML, /Room width/);

console.log("All tests passed.");
