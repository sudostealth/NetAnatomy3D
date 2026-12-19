# Adding a Device to NetAnatomy 3D

Every device in NetAnatomy 3D is built from official hardware research plus a 6-face procedural specification (`front`, `rear`, `top`, `bottom`, `left`, `right`) defined in JSON under `/src/data/devices/*.json`. `<ChassisBuilder />` compiles that JSON into physically accurate beveled enclosures, silkscreen textures, recessed sockets, LEDs, fans, PSU bays, and interactive inspection targets.

## 1. Research First (Mandatory)
Before editing any JSON file:
1. Check official manufacturer product pages, hardware installation guides, and datasheets.
2. Create `/docs/research/<device-id>.md` with source URLs and a face-by-face inventory of every port, button, LED, vent, fan, PSU bay, mounting bracket, and sticker.
3. Never invent or guess unverified specs silently — if exact weight, internal depth, or mm coordinates are estimated from product drawings, mark `"unverified": true` on the device/element and list it in `/docs/unverified.md`.
4. **Zero vendor logos:** Silkscreen `label` and `stickerArea` elements draw only technical markings, port names, and standard safety icons (laser warning, ESD ground).

## 2. Face Coordinate Convention
Each of the 6 faces has its own 2D coordinate system in **millimeters** measured from that face's **top-left corner** when looking straight at that face:
- `+x`: rightwards (`0` to `face.widthMM`)
- `+y`: downwards (`0` to `face.heightMM`)
- Face dimensions (`widthMM × heightMM`):
  - `front` / `rear`: `dimensionsMM.width × dimensionsMM.height`
  - `top` / `bottom`: `dimensionsMM.width × dimensionsMM.depth`
  - `left` / `right`: `dimensionsMM.depth × dimensionsMM.height`

## 3. Worked 6-Face Example (1U Compact OLT)
```json
{
  "shape": { "type": "box", "cornerRadiusMM": 1.5 },
  "faces": {
    "front": {
      "widthMM": 442,
      "heightMM": 44.45,
      "material": { "finish": "blackAnodized" },
      "elements": [
        { "id": "ear-l", "kind": "rackEar", "x": -10, "y": 22.22, "w": 20, "h": 42.45 },
        { "id": "ear-r", "kind": "rackEar", "x": 452, "y": 22.22, "w": 20, "h": 42.45 },
        {
          "id": "led-pwr",
          "kind": "led",
          "portId": "led-pwr",
          "x": 20,
          "y": 14,
          "w": 14,
          "h": 4,
          "props": { "portCount": 3, "pitchMM": 5, "ledColor": "green", "ledRole": "pwr", "labelText": "PWR SYS ALM" }
        },
        {
          "id": "btn-rst",
          "kind": "button",
          "x": 20,
          "y": 31,
          "w": 4,
          "h": 4,
          "props": { "buttonStyle": "recessed-pinhole", "labelText": "RST" }
        },
        {
          "id": "console",
          "kind": "port",
          "portId": "console",
          "x": 48,
          "y": 23,
          "w": 13,
          "h": 13,
          "props": { "subtype": "console-rj45", "labelText": "CONSOLE" }
        },
        {
          "id": "pon1-4",
          "kind": "port",
          "portId": "pon1-4",
          "x": 148,
          "y": 23,
          "w": 60,
          "h": 11,
          "props": {
            "subtype": "pon-sc",
            "portCount": 4,
            "cols": 4,
            "rows": 1,
            "pitchMM": 15.2,
            "withOptic": true,
            "labelText": "EPON PON1–4"
          }
        }
      ]
    },
    "rear": {
      "widthMM": 442,
      "heightMM": 44.45,
      "material": { "finish": "slatePowderCoat" },
      "elements": [
        { "id": "gnd", "kind": "groundStud", "x": 36, "y": 22.2, "w": 8, "h": 8, "props": { "labelText": "GND" } },
        { "id": "ac-psu", "kind": "psu-bay", "x": 98, "y": 22.2, "w": 72, "h": 32, "props": { "psuType": "ac-iec", "labelText": "AC 100-240V" } },
        { "id": "fan-1", "kind": "fan", "x": 312, "y": 22.2, "w": 36, "h": 36, "props": { "diameterMM": 34, "bladeCount": 7 } }
      ]
    },
    "top": {
      "widthMM": 442,
      "heightMM": 200,
      "material": { "finish": "slatePowderCoat" },
      "elements": [
        { "id": "scr-tl", "kind": "screw", "x": 14, "y": 14 },
        { "id": "model-lbl", "kind": "label", "x": 221, "y": 100, "props": { "labelText": "OLT-4P", "fontSizeMM": 5 } }
      ]
    },
    "bottom": {
      "widthMM": 442,
      "heightMM": 200,
      "material": { "finish": "slatePowderCoat" },
      "elements": [
        { "id": "foot-1", "kind": "foot", "x": 26, "y": 24, "w": 12, "h": 12 },
        { "id": "stk", "kind": "stickerArea", "x": 221, "y": 100, "w": 70, "h": 34, "props": { "labelText": "OLT-4P" } }
      ]
    },
    "left": {
      "widthMM": 200,
      "heightMM": 44.45,
      "material": { "finish": "slatePowderCoat" },
      "elements": [
        { "id": "vent-l", "kind": "vent", "x": 100, "y": 22.2, "w": 120, "h": 24, "props": { "ventPattern": "slots", "cols": 12, "rows": 3 } }
      ]
    },
    "right": {
      "widthMM": 200,
      "heightMM": 44.45,
      "material": { "finish": "slatePowderCoat" },
      "elements": [
        { "id": "vent-r", "kind": "vent", "x": 100, "y": 22.2, "w": 120, "h": 24, "props": { "ventPattern": "slots", "cols": 12, "rows": 3 } }
      ]
    }
  }
}
```

> **Note:** On round/smooth disc access points (such as Ubiquiti U6-Pro), side faces (`front`, `rear`, `left`, `right`) have no discrete features and must explicitly set `"intentionallyEmpty": true, "elements": []`.

## 4. Verification Gates
Always run all verification commands before committing new or modified hardware:
```bash
npm run check:devices    # Validates 6 faces, dimensions, bounds, and port/slot mappings
npm run validate:data    # Validates all Zod schemas and cross-file IDs
npm test                 # Runs compatibility, power budget, and data unit tests
npm run lint             # TypeScript type-check
```
And visually inspect your device at `/device/<id>` (keys `1`..`6`) plus `/devices-gallery`!
