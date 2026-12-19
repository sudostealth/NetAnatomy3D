# NetAnatomy 3D

Interactive 3D network hardware anatomy, port compatibility, and FTTH optical power budget learning platform for ISP, NOC, and FTTH engineers.

## Architecture

- `/src/data/` — Zod-validated JSON schemas (`schemas.ts`), `brands/`, `devices/`, `modules/`, `cables/`, `connectors/`, `rules/`, and `loader.ts`
- `/src/three/` — React Three Fiber `<Viewer>`, procedural `RoomEnvironment` studio lighting (`Lights.tsx`), `Stage.tsx`, Draco/Meshopt `ModelLoader.tsx` with dimension-accurate `FallbackBox` and `GenericNetworkChassis`, `Hotspots.tsx`, procedural `builders/` (including parametric `parts/` for RJ45, UTP, Fiber Cross-Section, Optical Connectors, Patch Cord/Pigtail, SFP/QSFP, PLC Splitter, and ONU Stick/PCB), and shared `materials/pbrLibrary.ts`
- `/src/engine/` — Pure TypeScript `canConnect(portA, portB, cable)` compatibility engine and optical `calculatePowerBudget` helper
- `/src/features/` — Route modules (`catalog`, `device`, `lab`, `learn`, `connect`, `compare`)
- `/src/store/` — Zustand UI & 3D inspection state (`useAppStore.ts`)
- `/src/ui/` — Shared navigation bar and landing view
- `/src/i18n/` — `react-i18next` setup with English (`en.json`) and Bangla (`bn.json`)

## Data Schema Highlights

- **Brand**: `id`, `name`, `country`, `focus`, `bangladeshRelevance`
- **Device**: `id`, `brand`, `model`, `category`, `formFactor`, `dimensionsMM`, `weightKg`, `powerInput`, `powerW`, `ports[]`, `slots[]`, `leds[]`, `useCases[]`, `typicalIspRole`, `datasheetNote`, `unverified`, `modelPath` / `builder`
- **Module**: `type`, `standard`, `speed`, `medium`, `wavelengthTx`/`wavelengthRx`, `reachKm`, `connector`, `polish`, `ddm`, `temperatureRange`, `txPowerDbm`, `rxSensitivityDbm`, `overloadDbm`, `bidi`, `ponClass`
- **Cable & Connector**: `fiberStandard`, `medium`, `connectorA/B`, `polishA/B`, `jacketColor`, `ferruleDiameterMm`, `returnLossDb`

## Real-World Coordinate Scale

Scene geometry uses `1 Three.js unit = 100 mm` (`MM_TO_SCENE = 0.01`). All JSON dimensions and port/slot/LED coordinates are authored in millimeters (`mm`):
- `1U` rack height: `44.45 mm`
- `19"` rack width: `482.6 mm`
- `RJ45` jack width: `11.68 mm`
- `LC` duplex ferrule pitch: `6.25 mm`
- `SC` ferrule diameter: `2.50 mm` / `LC` ferrule diameter: `1.25 mm`

## Adding a New Device

1. Add or append a device JSON entry under `/src/data/devices/` matching `DeviceSchema` in `/src/data/schemas.ts`.
2. Specify either `"modelPath": "/models/your-device.glb"` (placed in `/public/models/`) or `"builder": "your-builder-id"` (omit both to use the automatic dimension-accurate `GenericNetworkChassis` with your ports/slots/LEDs).
3. Import and register the JSON file in `/src/data/loader.ts`. If any specification is uncertain, set `"unverified": true` and document it in `/docs/unverified.md`.
4. Run `npm run validate:data` to verify schema and reference integrity.

## Commands

```bash
npm install
npm run dev
npm run validate:data
npm run lint
npm run build
```
