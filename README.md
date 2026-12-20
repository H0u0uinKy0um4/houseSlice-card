# House Temp Card

A custom Home Assistant Lovelace card that displays a 2D side-elevation cross-section of a house with live room temperatures. Built for dark-mode dashboards and quick at-a-glance monitoring.

## Features

- **2D house cross-section**: side-view silhouette with roof, floors, optional side wings, and optional basement.
- **Dynamic structure**: toggle 2nd floor, basement, left wing, and right wing / garage.
- **Per-room sensors**: map each room to a Home Assistant temperature sensor entity.
- **Thermal color coding**: subtle top-to-bottom gradient + crisp border per room based on configurable thresholds.
  - Cold: `< cold`
  - Comfort: `cold` to `comfort`
  - Warm: `comfort` to `warm`
  - Hot: `> warm`
- **More info on click**: tap any room (or the outside badge) to open the native HA more-info dialog.
- **Visual editor**: configure structure, rooms, entities, and thresholds in the UI (with JSON fallback).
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

## Configuration

```yaml
type: custom:house-temp-card
title: House Thermal Profile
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
    - name: Bathroom
      entity: sensor.bathroom_temperature
    - name: Kids Room
      entity: sensor.kids_room_temperature
  ground:
    - name: Kitchen
      entity: sensor.kitchen_temperature
    - name: Living Room
      entity: sensor.living_room_temperature
      size: 2
  basement:
    - name: Cellar
      entity: sensor.cellar_temperature
    - name: Boiler Room
      entity: sensor.boiler_room_temperature
  left:
    - name: Side Expansion
      entity: sensor.side_expansion_temperature
  right:
    - name: Side Garage
      entity: sensor.garage_temperature
```

### Options

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `title` | string | `House Thermal Profile` | Card title |
| `outside_entity` | string | `""` | Optional outdoor temperature sensor entity |
| `temperature_unit` | string | `""` | Optional unit override (normally taken from entity) |
| `layout` | string | `extension` | Silhouette preset: `extension`, `split`, or `classic` |
| `structure.upper_floor` | boolean | `true` | Show 2nd floor |
| `structure.basement` | boolean | `true` | Show basement |
| `structure.left_wing` | boolean | `true` | Show left wing |
| `structure.right_wing` | boolean | `true` | Show right wing / garage |
| `structure.basement_align` | string | `middle` | Simple basement placement when only `rooms.basement` is used: `left`, `middle`, `right`, or `full` |
| `thresholds.cold` | number | `18` | Below this is cold (blue) |
| `thresholds.comfort` | number | `22.5` | Up to this is comfort (green) |
| `thresholds.warm` | number | `25` | Up to this is warm (amber); above is hot (red) |
| `rooms` | object | preset rooms | Room lists per zone (`attic`, `upper`, `ground`, `left`, `right`, `basement_left`, `basement`, `basement_right`) |

### Room object

| Key | Type | Default | Description |
| --- | --- | --- | --- |
| `name` | string | `"Room N"` | Display name shown in the room cell |
| `entity` | string | `""` | Temperature sensor entity ID (e.g. `sensor.bedroom_temperature`) |
| `size` | number | `1` | Relative width weight (`1` = S, `2` = M, `3` = L, etc.). Larger rooms take proportionally more width. |

## Development

Source files are in `src/`. The committed `house-temp-card.js` is the bundled output.

```bash
npm run build
npm test
```

## Basement placement

- **Simple:** set `structure.basement_align` to `left`, `middle`, `right`, or `full` (uses `rooms.basement`).
- **Flexible:** add rooms to `rooms.basement_left`, `rooms.basement`, and/or `rooms.basement_right` to place basement sections under the matching columns (they align to the same column tracks as the floor above).

## Notes

- The `hs.html` file in this repo is the original design prototype/mockup used as the visual reference for the card.
- This card is monitoring-only and does not call any climate/HVAC services.
