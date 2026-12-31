# House Temp Card

A custom Home Assistant Lovelace card that draws an adaptive 2D side-elevation cross-section of your house with live room temperatures, driven directly by Home Assistant's **Floors** and **Areas**.

## Features

- **Native HA Floors & Rooms**: automatically builds one horizontal band per floor from `hass.floors` / `hass.areas`, ordered top-to-bottom by floor level, with a pitched roof above the top floor and a ground datum at the ground floor.
- **Consistent layout**: all floor bands share the same house width/coordinate space (no per-floor width drift), so roof, floors, and ground line stay aligned. The diagram stretches to the full card inner width with a compact auto-sized left label column and fluid room tiles.
- **Automatic sensor discovery**: for each area, resolves the temperature (and optional humidity) sensor from:
  1. an explicit config override,
  2. the area's `temperature_entity_id` / `humidity_entity_id` (set in HA's Area registry),
  3. a `sensor` entity with `device_class: temperature` / `humidity` assigned to the area via the entity or device registry (hidden entities skipped).
- **Attic / roof room**: optionally pick any HA area to render inside the roof. Its temperature drives the roof color and clicking it opens more-info; when unset, the roof uses the top floor average.
- **Visual editor**: shows your real HA floors and areas with show/hide toggles, floor reordering, room position reordering per floor, an attic/roof room picker, name overrides, sensor pickers, and an "include areas without a floor" option. Includes a raw JSON fallback.
- **Thermal color coding**: subtle top-to-bottom gradient + crisp border per room based on configurable thresholds.
  - Cold: `< cold`
  - Comfort: `cold` to `comfort`
  - Warm: `comfort` to `warm`
  - Hot: `> warm`
- **More info on click**: tap any room (or the outside badge) to open the native HA more-info dialog.
- **No control logic**: monitoring only (no thermostat/HVAC/automation actions).

## Installation

### HACS (custom repository)

1. In HACS, open the menu and choose **Custom repositories**.
2. Add this repository URL as type **Dashboard**.
3. Install **House Temp Card**.
4. Make sure the resource is added in Home Assistant:
   - **Settings → Dashboards → Resources → Add Resource**
   - URL: `/hacsfiles/house-temp-card/house-temp-card.js` (or the resource path shown by HACS)
   - Type: **JavaScript Module**

### Manual

1. Copy `house-temp-card.js` to `<config>/www/house-temp-card.js`.
2. Add `/local/house-temp-card.js` as a **JavaScript Module** resource:
   - **Settings → Dashboards → Resources → Add Resource**
3. Refresh your browser.

## Quick start

1. Under **Settings → Areas & Zones**, create Floors (e.g. `Ground Floor` level `0`, `Upper Floor` level `1`, `Basement` level `-1`) and assign your Areas to them.
2. For best results, set each Area's **Temperature** (and optionally **Humidity**) entity in the Area editor. If unset, the card auto-discovers a `temperature`/`humidity` sensor assigned to that area.
3. Add the card to a dashboard — no per-room configuration is required:

```yaml
type: custom:house-temp-card
title: House Thermal Profile
outside_entity: sensor.outside_temperature
thresholds:
  cold: 18
  comfort: 22.5
  warm: 25
```

## Configuration options

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `title` | string | `House Thermal Profile` | Card title |
| `outside_entity` | string | `""` | Optional outdoor temperature sensor entity |
| `temperature_unit` | string | `""` | Optional unit override (normally taken from entity) |
| `thresholds.cold` | number | `18` | Below this is cold (blue) |
| `thresholds.comfort` | number | `22.5` | Up to this is comfort (green) |
| `thresholds.warm` | number | `25` | Up to this is warm (amber); above is hot (red) |
| `floors` | object | `{}` | HA Floors & Rooms options (see below) |

### `floors` options

```yaml
type: custom:house-temp-card
title: House Thermal Profile
floors:
  include_unassigned: false
  hidden: []            # floor_ids to hide
  hidden_areas: []      # area_ids to hide
  order: []             # floor_ids in display order (top to bottom)
  area_order: []        # area_ids in display order within each floor
  attic_area: attic     # area_id rendered in the roof (optional)
  overrides:
    ground_floor:
      name: Main Floor
      hidden: false
      area_order: [living, kitchen]
      areas:
        kitchen:
          name: Kitchen
          entity: sensor.kitchen_temperature
          humidity_entity: sensor.kitchen_humidity
        hall:
          hidden: true
```

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `floors.include_unassigned` | boolean | `false` | Show a bottom band for areas not assigned to any HA floor |
| `floors.hidden` | list | `[]` | HA `floor_id`s to hide |
| `floors.hidden_areas` | list | `[]` | HA `area_id`s to hide |
| `floors.order` | list | `[]` | HA `floor_id`s in top-to-bottom order (otherwise sorted by HA floor level) |
| `floors.area_order` | list | `[]` | HA `area_id`s in left-to-right order within a floor |
| `floors.attic_area` | string | `""` | HA `area_id` rendered inside the roof instead of its floor row. Its temperature colors the roof; empty = top floor average. |
| `floors.overrides.<floor_id>.name` | string | HA floor name | Floor label override |
| `floors.overrides.<floor_id>.hidden` | boolean | `false` | Hide this floor |
| `floors.overrides.<floor_id>.area_order` | list | `[]` | Per-floor room/area order (left to right) |
| `floors.overrides.<floor_id>.areas.<area_id>.name` | string | HA area name | Room name override |
| `floors.overrides.<floor_id>.areas.<area_id>.entity` | string | auto-discovered | Temperature sensor entity override |
| `floors.overrides.<floor_id>.areas.<area_id>.humidity_entity` | string | auto-discovered | Humidity sensor entity override |
| `floors.overrides.<floor_id>.areas.<area_id>.hidden` | boolean | `false` | Hide this area |

Top-level shorthands `floor_order`, `hidden_floors`, `hidden_areas`, `include_unassigned_areas`, and `attic_area` are also accepted for `floors.order`, `floors.hidden`, `floors.hidden_areas`, `floors.include_unassigned`, and `floors.attic_area`.

The attic area is excluded from its floor's room row while shown in the roof, and its temperature/humidity sensor overrides are configured via `floors.overrides.<its_floor_id>.areas.<area_id>` as usual (the editor shows its sensor pickers in the floor list).

## Development

Source files live in `src/` and are bundled into the root `house-temp-card.js` (the HACS entry point).

```bash
npm run build
npm test
```

## Notes

- The `hs.html` file in this repo is the original design prototype/mockup used as the visual reference for the card.
