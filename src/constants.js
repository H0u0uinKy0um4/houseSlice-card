export const CARD_VERSION = "2.0.1";
export const CARD_BUILD_DATE = "2026-12-31";

export const CARD_TAG = "house-temp-card";
export const EDITOR_TAG = "house-temp-card-editor";

export const SOURCE_MODES = ["auto", "hass", "legacy"];

export const DEFAULT_FLOORS_CONFIG = {
  include_unassigned: false,
  hidden: [],
  hidden_areas: [],
  area_order: [],
  order: [],
  overrides: {},
};

export const UNASSIGNED_FLOOR_ID = "__unassigned__";

export const ZONE_ORDER = ["attic", "upper", "left", "ground", "right", "basement_left", "basement", "basement_right"];

export const ZONE_LABELS = {
  attic: "Roof / Attic",
  upper: "2nd Floor",
  ground: "1st Floor",
  basement: "Basement (Middle)",
  basement_left: "Basement (Left Wing)",
  basement_right: "Basement (Right Wing)",
  left: "Left Wing",
  right: "Right Wing",
};

export const ZONE_DESCRIPTIONS = {
  attic: "Top space under the roof",
  upper: "Upper/main sleeping floor",
  ground: "Main ground floor",
  basement: "Basement section under the middle/main core",
  basement_left: "Basement section under the left wing",
  basement_right: "Basement section under the right wing",
  left: "Left side extension",
  right: "Right side wing / garage",
};

export const DEFAULT_THRESHOLDS = {
  cold: 18,
  comfort: 22.5,
  warm: 25,
};

export const DEFAULT_STRUCTURE = {
  left_wing: true,
  right_wing: true,
  upper_floor: true,
  basement: true,
  basement_align: "middle",
};

export const DEFAULT_ROOMS = {
  attic: [{ name: "Attic", entity: "" }],
  upper: [
    { name: "Master Bed", entity: "" },
    { name: "Bathroom", entity: "" },
    { name: "Kids Room", entity: "" },
  ],
  ground: [
    { name: "Kitchen", entity: "" },
    { name: "Living Room", entity: "" },
  ],
  basement: [
    { name: "Cellar", entity: "" },
    { name: "Boiler Room", entity: "" },
  ],
  basement_left: [],
  basement_right: [],
  left: [{ name: "Side Expansion", entity: "" }],
  right: [{ name: "Side Garage", entity: "" }],
};

export const LAYOUT_PRESETS = {
  extension: {
    label: "2222 / 111111111 / 000",
    subtitle: "Main House + Side Expansion & Garage",
    structure: { left_wing: true, right_wing: true, upper_floor: true, basement: true },
    rooms: {
      attic: [{ name: "Attic", entity: "" }],
      upper: [
        { name: "Master Bed", entity: "" },
        { name: "Bathroom", entity: "" },
        { name: "Kids Room", entity: "" },
      ],
      ground: [
        { name: "Kitchen", entity: "" },
        { name: "Living Room", entity: "" },
      ],
      basement: [
        { name: "Cellar", entity: "" },
        { name: "Boiler Room", entity: "" },
      ],
      basement_left: [],
      basement_right: [],
      left: [{ name: "Side Expansion", entity: "" }],
      right: [{ name: "Side Garage", entity: "" }],
    },
  },
  split: {
    label: "Split-Level",
    subtitle: "Split-Level Wing + Loft Dormer",
    structure: { left_wing: false, right_wing: true, upper_floor: true, basement: true },
    rooms: {
      attic: [{ name: "Loft Studio", entity: "" }],
      upper: [
        { name: "Master Bed", entity: "" },
        { name: "Bathroom", entity: "" },
      ],
      ground: [
        { name: "Kitchen", entity: "" },
        { name: "Entry Hall", entity: "" },
        { name: "Living Room", entity: "" },
      ],
      basement: [
        { name: "Wine Cellar", entity: "" },
        { name: "Utility Room", entity: "" },
      ],
      basement_left: [],
      basement_right: [],
      left: [],
      right: [
        { name: "Guest Wing", entity: "" },
        { name: "Home Office", entity: "" },
      ],
    },
  },
  classic: {
    label: "Classic Box",
    subtitle: "Symmetrical 3-Story + Attic",
    structure: { left_wing: false, right_wing: false, upper_floor: true, basement: true },
    rooms: {
      attic: [{ name: "Attic", entity: "" }],
      upper: [
        { name: "Master Bed", entity: "" },
        { name: "Bathroom", entity: "" },
        { name: "Kids Room", entity: "" },
      ],
      ground: [
        { name: "Kitchen", entity: "" },
        { name: "Hallway", entity: "" },
        { name: "Living Room", entity: "" },
        { name: "Office", entity: "" },
      ],
      basement: [
        { name: "Cellar", entity: "" },
        { name: "Boiler Room", entity: "" },
        { name: "Garage", entity: "" },
      ],
      basement_left: [],
      basement_right: [],
      left: [],
      right: [],
    },
  },
};
