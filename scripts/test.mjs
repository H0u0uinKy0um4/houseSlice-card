import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

import {
  normalizeConfig,
  getThermalStyle,
  computeStats,
  getEntityDisplay,
  isZoneEnabled,
} from "../src/utils.js";
import { solveHouseLayout } from "../src/layout.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// --- Unit tests (source modules) ---
const cfg = normalizeConfig({
  title: "My House",
  outside_entity: "sensor.outside",
  thresholds: { cold: 18, comfort: 22.5, warm: 25 },
  structure: { left_wing: true, right_wing: false, upper_floor: true, basement: true },
  rooms: {
    ground: [{ name: "Living", entity: "sensor.living_temp" }],
  },
});
assert.equal(cfg.title, "My House");
assert.equal(cfg.structure.right_wing, false);
assert.equal(cfg.structure.left_wing, true);
assert.equal(cfg.rooms.ground[0].entity, "sensor.living_temp");
// Defaults filled for missing zones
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

// --- Layout solver tests ---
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
const layoutModel = solveHouseLayout(sevenRoomUpperCfg);
const upperTiles = layoutModel.rooms.filter((r) => r.zone === "upper");
assert.equal(upperTiles.length, 7);
// All 7 rooms on 2nd floor must share the exact same y (1 single row, never 2 rows)
assert.ok(upperTiles.every((r) => r.y === upperTiles[0].y));
// Rooms must be strictly left-to-right without overlapping
for (let i = 1; i < upperTiles.length; i++) {
  assert.ok(upperTiles[i].x > upperTiles[i - 1].x);
}
// No dead vertical gap between 2nd floor and 1st floor
const upperShell = layoutModel.shells.find((s) => s.id === "upper");
const groundShell = layoutModel.shells.find((s) => s.id === "ground");
assert.equal(upperShell.y + upperShell.h, groundShell.y);

// Layout without upper floor and with both wings
const oneStoryModel = solveHouseLayout(
  normalizeConfig({
    structure: { left_wing: true, right_wing: true, upper_floor: false, basement: false },
  })
);
assert.ok(oneStoryModel.shells.find((s) => s.id === "left"));
assert.ok(oneStoryModel.shells.find((s) => s.id === "right"));
assert.equal(oneStoryModel.shells.find((s) => s.id === "upper"), undefined);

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

// Minimal DOM-like query helpers for shadow root content checks
function makeShadow() {
  const root = makeEl("shadow-root");
  root.activeElement = null;
  root.innerHTML = "";
  // querySelectorAll stub that returns elements with click handlers we can inspect by scanning innerHTML is not enough.
  // We'll just keep innerHTML as the rendered output for assertions.
  root.querySelectorAll = (sel) => {
    // Return fake clickable elements when selecting [data-entity] by parsing? Not needed.
    // We store bound elements in _bound for interaction tests.
    return root._bound?.[sel] || [];
  };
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
        // Ensure shadowRoot exists for editor/card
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
assert.equal(stub.layout, "extension");
assert.ok(stub.rooms.ground.length > 0);
assert.equal(stub.thresholds.cold, 18);

// Render card with stub config (no hass yet)
const card = new Card();
// make querySelectorAll return nothing by default
card.shadowRoot.querySelectorAll = () => [];
card.shadowRoot.getElementById = () => null;
card.setConfig(stub);
assert.ok(card.shadowRoot.innerHTML.includes("House Thermal Profile"));
assert.ok(card.shadowRoot.innerHTML.includes("Living Room"));
assert.equal(card.shadowRoot.innerHTML.includes("Avg inside"), false);
assert.equal(card.shadowRoot.innerHTML.includes("Coldest:"), false);
// Outside badge is optional; hidden when no outside entity is configured.
assert.equal(card.shadowRoot.innerHTML.includes("Outside"), false);

// Set hass and verify rendering of values
const configWithEntities = {
  ...stub,
  outside_entity: "sensor.outside_temp",
  rooms: {
    ...stub.rooms,
    ground: [
      { name: "Kitchen", entity: "sensor.kitchen_temp" },
      { name: "Living Room", entity: "sensor.living_temp" },
    ],
  },
};
card.setConfig(configWithEntities);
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

// more-info click test
const clickable = makeEl("div");
clickable.setAttribute("data-entity", "sensor.kitchen_temp");
card.shadowRoot.querySelectorAll = (sel) => (sel === "[data-entity]" ? [clickable] : []);
card._bindInteractions();
let fired = null;
card.addEventListener("hass-more-info", (e) => { fired = e.detail; });
clickable.dispatchEvent({ type: "click", stopPropagation() {} });
assert.equal(fired?.entityId, "sensor.kitchen_temp");

// Editor basic smoke test
const editor = new Editor();
editor.shadowRoot.querySelectorAll = () => [];
editor.shadowRoot.getElementById = (id) => {
  // return minimal elements used during build/sync
  if (!editor._els) editor._els = {};
  if (!editor._els[id]) {
    const el = makeEl(id === "yaml-textarea" ? "textarea" : "div");
    if (id === "yaml-textarea") el.value = "";
    if (id === "layout-preset") el.value = "extension";
    editor._els[id] = el;
  }
  return editor._els[id];
};
editor.setConfig(stub);
let emitted = null;
editor.addEventListener("config-changed", (e) => { emitted = e.detail.config; });
editor._config.title = "Changed";
editor._emitConfig();
assert.equal(emitted.title, "Changed");

// Room left/right reordering test
editor.setConfig({
  ...stub,
  rooms: {
    ...stub.rooms,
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
editor._moveRoom("ground", 0, -1); // out of bounds no-op
assert.deepEqual(editor._config.rooms.ground.map((r) => r.name), ["Second", "Third", "First"]);

console.log("All tests passed.");
