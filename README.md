# House Temp Card

A custom Home Assistant Lovelace card that draws an adaptive 2D side-elevation cross-section of your house with live room temperatures, driven directly by Home Assistant's **Floors** and **Areas**.

## Features

- **Native HA Floors & Rooms**: automatically builds one horizontal band per floor from `hass.floors` / `hass.areas`, ordered top-to-bottom by floor level, with a pitched roof above the top floor and a ground datum at the ground floor.
- **Automatic sensor discovery**: for each area, resolves the temperature (and optional humidity) sensor from:
  1. an explicit config override,
  2. the area's `temperature_entity_id` / `humidity_entity_id` (set in HA's Area registry),
  3. a `sensor` entity with `device_class: temperature` / `humidity` assigned to the area via the entity or device registry (hidden entities skipped).
- **Visual editor**: shows your real HA floors and areas with show/hide toggles, floor reordering, name overrides, sensor pickers, room width weights, and an "include areas without a floor" option. Includes a raw JSON fallback.
- **Legacy compatibility**: existing manual `structure` / `rooms` / `layout` configs keep working unchanged.
- **Thermal color coding**: subtle top-to-bottom gradient + crisp border per room based on configurable thresholds.
  - Cold: `< cold`
  - Comfort: `cold` to `comfort`
  - Warm: `comfort` to `warm`
  - Hot: `> warm`
- **More info on click**: tap any room (or the outside badge) to open the native HA more-info dialog.
- **No control logic**: monitoring only (no thermostat/HVAC/automation actions).

## Installation

### HACS (custom repository)

1. Open **HACS** in Home Assistant.
2. Go to **Frontend** → **⋮** → **Custom repositories**.
3. Add this repository URL with category **Dashboard**.
4. Install **House Temp Card**.
5. Refresh your browser.

### Manual

1. Copy `house-temp-card.js` to `<config>/www/house-temp-card.js`.
2. Add `/local/house-temp-card.js` as a **JavaScript Module** resource:
   - **Settings → Dashboards → Resources → Add Resource**
3. Refresh your browser.

## Quick start (recommended)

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

Or add it via the visual editor, which defaults to **Auto (HA Floors & Rooms, legacy fallback)**.

## Configuration options

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `source` | string | `auto` | `auto`, `hass`, or `legacy`. `auto` uses HA Floors & Areas unless the config explicitly has `rooms`/`structure`/`layout` and no native keys. |
| `title` | string | `House Thermal Profile` | Card title |
| `outside_entity` | string | `""` | Optional outdoor temperature sensor entity |
| `temperature_unit` | string | `""` | Optional unit override (normally taken from entity) |
| `max_width` | number | `0` | Optional maximum card width in px (`0` = full width) |
| `thresholds.cold` | number | `18` | Below this is cold (blue) |
| `thresholds.comfort` | number | `22.5` | Up to this is comfort (green) |
| `thresholds.warm` | number | `25` | Up to this is warm (amber); above is hot (red) |
| `floors` | object | `{}` | Native HA Floors & Rooms options (see below) |

### Native `floors` options

```yaml
type: custom:house-temp-card
title: House Thermal Profile
floors:
  include_unassigned: false
  hidden: []            # floor_ids to hide
  hidden_areas: []      # area_ids to hide
  order: []             # floor_ids in display order (top to bottom)
  area_order: []        # area_ids in display order within each floor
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
          size: 2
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
| `floors.overrides.<floor_id>.name` | string | HA floor name | Floor label override |
| `floors.overrides.<floor_id>.hidden` | boolean | `false` | Hide this floor |
| `floors.overrides.<floor_id>.area_order` | list | `[]` | Per-floor area ordering |
| `floors.overrides.<floor_id>.areas.<area_id>.name` | string | HA area name | Room name override |
| `floors.overrides.<floor_id>.areas.<area_id>.entity` | string | auto-discovered | Temperature sensor entity override |
| `floors.overrides.<floor_id>.areas.<area_id>.humidity_entity` | string | auto-discovered | Humidity sensor entity override |
| `floors.overrides.<floor_id>.areas.<area_id>.size` | number | `1` | Relative width weight (`1`–`6`); larger rooms take proportionally more width |
| `floors.overrides.<floor_id>.areas.<area_id>.hidden` | boolean | `false` | Hide this area |

Top-level shorthands `floor_order`, `hidden_floors`, `hidden_areas`, and `include_unassigned_areas` are also accepted for `floors.order`, `floors.hidden`, `floors.hidden_areas`, and `floors.include_unassigned`.

### Legacy manual mode

Existing manual configs continue to work. If your config contains `rooms`, `structure`, or `layout` (and no native keys), `source` defaults to `legacy`; you can also set `source: legacy` explicitly.

```yaml
type: custom:house-temp-card
title: My House
source: legacy
outside_entity: sensor.outside_temperature
layout: extension   # extension | split | classic
structure:
  upper_floor: true
  basement: true
  left_wing: true
  right_wing: true
thresholds:
  cold: 18
  comfort: 22.5
  warm: 25
rooms:
  attic:
    - name: Attic
      entity: sensor.attic_temperature
  upper:
    - name: Master Bed
      entity: sensor.master_bed_temperature
  ground:
    - name: Kitchen
      entity: sensor.kitchen_temperature
    - name: Living Room
      entity: sensor.living_room_temperature
      size: 2
  basement:
    - name: Cellar
      entity: sensor.cellar_temperature
```

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `layout` | string | `extension` | Silhouette preset: `extension`, `split`, or `classic` |
| `structure.upper_floor` | boolean | `true` | Show 2nd floor |
| `structure.basement` | boolean | `true` | Show basement |
| `structure.left_wing` | boolean | `true` | Show left wing |
| `structure.right_wing` | boolean | `true` | Show right wing / garage |
| `structure.basement_align` | string | `middle` | Simple basement placement when only `rooms.basement` is used: `left`, `middle`, `right`, or `full` |
| `rooms` | object | preset rooms | Room lists per zone (`attic`, `upper`, `ground`, `left`, `right`, `basement_left`, `basement`, `basement_right`) |

Legacy room objects support `name`, `entity`, `humidity_entity`, and `size` (relative width weight).

**Basement placement (legacy):**
- **Simple:** set `structure.basement_align` to `left`, `middle`, `right`, or `full` (uses `rooms.basement`).
- **Flexible:** add rooms to `rooms.basement_left`, `rooms.basement`, and/or `rooms.basement_right` to place basement sections under the matching columns.

## Development

Source files are in `src/`. The committed `house-temp-card.js` is the bundled output.

```bash
npm run build
npm test
```

## Notes

- The `hs.html` file in this repo is the original design prototype/mockup used as the visual reference for the card.
- This card is monitoring-only and does not call any climate/HVAC services.
