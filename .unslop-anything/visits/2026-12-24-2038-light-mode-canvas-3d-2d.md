# Unslop-Anything Review — Light Mode Dark Leftovers, 3D Canvas, Model Design & 2D Graphics

**Command:** `review` (read-only audit; no app source edits)
**Date:** 2026-12-24 20:38
**Scope:** Light mode (`html[data-theme="light"]`) across shell/cards, 3D WebGL `<Canvas>` stages, 3D model/material readability, 2D SVG/Canvas/thumbnail assets, and CSS override architecture.
**Chart:** Not present (`.unslop-anything/chart.md` missing).

## Score
**Light-Mode Visual Readiness:** 10 / 24 (**HEAVY** — structurally split between dark and light)
- Task legibility & contrast: **1 / 4** (dark-on-dark inversions in inputs, tabs, `<pre>`, floating 3D HUDs, subtle cards, and quiz buttons)
- Surface & token consistency: **1 / 4** (exact-token CSS override list missed 113 dark/alpha `bg-[#...]` utilities, 10 `hover:bg`, 8 borders, 14 gradients, `divide-`, `ring-`)
- 3D Canvas & Stage compatibility: **1 / 4** (9 of 10 WebGL `<Canvas>` scenes are locked to dark backgrounds/fog/grids)
- 3D Model & Material readability: **2 / 4** (white ONU housings/antennas disappear against light cyclorama; violet splitter accents remain; dark chassis materials uncalibrated)
- 2D SVGs, Canvas2D & Thumbnails: **2 / 4** (180 `/public/thumbs/*.svg` files burned with `#0f1520`→`#090d14` dark rectangles; 2D schematic/scope/PiP/dashboard SVGs hardcoded dark; 2D canvases not theme-aware)
- Performance / Profiling: **3 / 4** (not profiled; estimated only)

## Verdict
Dr. Unslopovich's verdict: *You put a fresh coat of alabaster paint on the lobby and forgot to turn the lights on inside the server room — then painted the text black on the black racks.*

The Light Mode theme works on the outer page canvas, header, footer, and standard `Card` containers, **but breaks down catastrophically** across interactive controls, 3D viewports, 2D diagrams, and catalog thumbnails because Light Mode was layered via an **exact-match CSS allowlist** (`[class~="..."]`) instead of semantic CSS variables, while 3D stages, 2D SVGs, and pre-rendered thumbnails remain hardcoded dark.

---

## Verified Findings (Ranked by Severity)

### P0 — Unreadable Dark-on-Dark Text Inversions (Task-Blocking)
Because `src/index.css` rewrites `text-slate-100/200/300/400/500` and `text-[#...]` to **dark `#0F172A` / `#334155` / `#475569`**, **any** container whose dark background utility was missed by the exact-token `[class~="..."]` list renders **near-black text on a near-black background** (~1.05:1–1.8:1 contrast):

1. **Catalog search input & tab bar** — `src/features/catalog/CatalogPage.tsx:87,532,573`
   - `bg-[#0B0F17]/90` and `bg-[#111827]/85` are NOT in `src/index.css`, while `text-slate-100` IS flipped to `#0F172A`. User typing in the search box becomes invisible.
2. **`Card` `variant="subtle"` & `RackUnitNav` tooltip/ticks** — `src/ui/Card.tsx:22`, `src/features/home/anim/RackUnitNav.tsx:81,100`
   - `bg-[#111419]/84`, `bg-[#111419]/95`, and `bg-white/[0.2]` are NOT handled. Every subtle card and floating rack-nav label stays dark with dark ink; inactive rack tick marks turn invisible white on `#F5F6F8`.
3. **Landing page fault-teaser quiz buttons** — `src/ui/LandingPage.tsx:374,386`
   - `bg-[#1A1F27]/85` is NOT handled, while `text-[var(--text-primary)]` flips to `#0F172A` (dark text on dark button).
4. **Layers Lab code block & thumbnail frame** — `src/features/layers/LayersLabPage.tsx:441,576`
   - `<pre className="... bg-[#070B12] ... text-slate-100">` renders dark `#0F172A` code ink on `#070B12` near-black background.
5. **3D ViewCube HUD, Hotspots & Parts leader callouts** — `src/three/ViewCubeHud.tsx:75,108,145,237,262`, `src/three/Hotspots.tsx:187`, `src/three/parts/PartsLeaderOverlay.tsx:173,210`, `src/three/Viewer.tsx:1108`
   - `bg-[#0c121b]/95`, `bg-slate-800/95`, `bg-slate-900/95`, `bg-[#0B0F17]/88` stay dark while `text-slate-200`, `text-slate-300`, `text-cyan-200`, `text-amber-200` flip dark.
6. **Device Inspector, Lab, Learn & Connect floating controls**
   - `src/features/lab/LabPage.tsx:557,954` (`bg-[#111827]/92`)
   - `src/features/learn/LearnPage.tsx:558,734` (`bg-[#111827]/85` + `text-[#CFFAFE]` → dark teal `#0F766E` on dark card)
   - `src/features/device/DeviceInspectorPage.tsx:1458` (`bg-[#0B0F17]/70` + `text-slate-300`)
   - `src/features/device/PortsAndLedSection.tsx:183`, `src/features/learn/FaultLabView.tsx:252`, `src/features/connect/ConnectPage.tsx:1197` (`bg-[#0B0F17]/70`)
   - `src/features/device/FaultsPlaybookPanel.tsx:64`, `ConnectPowerPanel.tsx:418,443`, `ConfigCliPanel.tsx:83` (`bg-[#121822]` + `text-slate-300/400`)
   - `src/ui/CommandPalette.tsx:193`, `src/ui/Drawer.tsx:69` (`bg-[#05080E]/75` backdrop unmapped)
   - `src/features/device/Faceplate2DSvg.tsx:109,145` (`bg-[#0B0F17]/90`, `bg-[#111827]/50`)
   - `src/features/rack/RackLabPage.tsx:424,454,529` (`bg-[#0B0F17]/94`)

### P0 — 9 of 10 WebGL 3D `<Canvas>` Viewports Are Locked to Dark Mode
Only `src/three/HeroTopology3D.tsx` reads `theme` from `useAppStore`. Every other 3D stage renders a black pit inside a light page:

| File | Locked Dark Background / Fog | Locked Dark Floor / Grid |
|---|---|---|
| `src/three/Viewer.tsx:957,977,986,1027-1028` | `#0a0e14` (blueprint `#071326`) | via `Stage.tsx` |
| `src/three/Stage.tsx:35,42-48,60` | floor disc `#0a0e14` (blueprint `#061224`) | grid `#273548` / `#17202c`, shadow `#020408` |
| `src/features/rack/RackStage3D.tsx:1220,1281-1282,1307` | `#0c1118` | grid `#243040` / `#16202c` |
| `src/features/lab/LabViewport3D.tsx:491,524,555-556` | `#0a0e14` | — |
| `src/features/learn/LearnViewport3D.tsx:277,292,320-321` | `#0a0e14` (plus `bg-[#111827]/95` overlays) | — |
| `src/features/connect/ConnectCanvas3D.tsx:968-969,977,1230` | `#090d14` | grid `#1f2d40` / `#131b26` |
| `src/features/connect/PonLinkSandbox3D.tsx:323-324,332,506` | `#090d14` | grid `#1f2d40` / `#131b26` |
| `src/features/lab/CompareModeViewport.tsx:93,134` | `#090d14` | — |
| `src/features/dev/FidelityReviewPage.tsx` | `#080c14` | `<Environment>` dark lighting |

### P1 — 3D Model & Material Design Incompatibility in Light Mode
- **White ONU housings & antennas vanish on Light Mode studio backdrop** — `src/three/HeroTopology3D.tsx:526,543,547`
  - ONU chassis `#f1f5f9` and Wi-Fi antennas `#e2e8f0` sit against the new Light Mode background `#ECEFF4` (`1.07:1` luminance contrast!) with boosted `ambientLight` (`0.92`), `hemisphereLight` (`1.1`), and `directionalLight` (`1.75`). Hardware silhouettes wash out.
- **Unmatched neon-violet splitter & cyan-emissive OLT materials** — `src/three/HeroTopology3D.tsx:333-338,465-476`
  - OLT uses `#26344d` with cyan emissive `#082f49`, and the PLC 1:4 splitter still uses `#8b5cf6` / `#3b2b6b` / `#7c3aed` violet glow, looking out of place on a clean daylight studio cyclorama.
- **No dynamic floor shadow grounding / `toneMappingExposure` tuning for light scenes** — `Stage.tsx`, `HeroTopology3D.tsx`
  - Light-background product rendering needs crisp darker ambient-occlusion contact shadows (`opacity ~0.28–0.35`, neutral slate `#334155`) and slightly lower key/ambient fill so metallic silver/white plastic edges don't blow out.
- **Dark `topologyFallback` schematic** — `src/three/HeroTopology3D.tsx:667-702`
  - Fallback panel uses `bg-[#080d1a]` / `bg-[#0d1627]` with `border-violet-400/35` and `text-slate-100` (which flips dark in Light Mode!).

### P1 — 180 Pre-Rendered Device Thumbnails Are Burned Dark (`public/thumbs/*.svg`)
- **All 180 SVG thumbnails (90 devices × `360`/`720`)** generated by `src/three/thumbnailSvg.ts:352-375` embed a hardcoded dark gradient (`#0f1520` → `#090d14`) and `#1e293b` studio spotlight directly inside each SVG file.
- Used in `src/features/catalog/CatalogPage.tsx:47,55`, `src/features/layers/LayersLabPage.tsx:438`, and `src/features/dev/FidelityReviewPage.tsx:338`.
- In Light Mode, every white catalog card and table row displays a stark black rectangular box. Because they are loaded via `<img src="/thumbs/...">`, page CSS **cannot** theme them internally — they need either a **transparent background** variant, **dual light/dark thumb sets** (`-light.svg` / `-dark.svg`), or `<picture>`/runtime theme path switching!

### P1 — 2D Schematics, Scope, Diagrams & Canvas2D Are Hardcoded Dark
1. **`src/features/device/Faceplate2DSvg.tsx:109,133,145,164-501`** — Wrapper `bg-[#0B0F17]/90` + SVG canvas `bg-[#060c18]` with dark fills (`#060c18`, `#0d1726`, `#131f31`, `#070b14`) and pale cyan `#38bdf8` / `#7dd3fc` blueprint strokes. Needs explicit light blueprint theme (crisp white/ice-blue `#F8FAFC` sheet with `#0E7490` / `#0F172A` CAD lines) or `.theme-keep-dark` framing if intentionally styled as a dark instrument screen.
2. **`src/features/lab/FiberInspectionScopePanel.tsx:87,125,134-399`** — Outer panel `bg-[#090d14]`, cards `bg-[#0d131d]`, `bg-[#141c28]`, `bg-[#121925]`, cross-section SVG `bg-[#060911]`, end-face scope `bg-[#05080f]`. (The circular fiber microscope viewfinder itself can stay dark with `.theme-keep-dark`, while outer cards and labels should adapt cleanly to Light Mode!)
3. **`src/features/connect/PortInspectorPip.tsx:72-234`** — Hardcoded dark SVG connector/port close-up (`#1e293b`, `#0f172a`, `#070B11`, `#cbd5e1`).
4. **`src/features/sim-teach/LiveDashboardPanel.tsx:122,149`** — Topology SVG uses `bg-[#070B12]` with `#94A3B8` labels and `#22D3EE` links.
5. **`src/features/device/InternalsPanel.tsx:52`** — Hardcoded `bg-[#111722]` wrapper and dark SVG board fills.
6. **`src/features/network/NetworkSimLabPage.tsx`**, **`src/features/pon/PonLabPage.tsx`**, **`src/features/services/ServicesInstrumentsLabPage.tsx`** — SVG diagrams contain hardcoded `#111827` / `#F1F5F9` / `#94A3B8` / `#22D3EE` fills not driven by CSS variables.
7. **`src/anim/DotGridCanvas.tsx:236-238`** & **`src/ui/FooterNetworkCanvas.tsx:132,173,188,207`** — Canvas2D draw loops hardcode dark-theme RGB (`rgba(148,163,184,...)`, `rgba(34,211,238,...)`, `rgba(11,15,23,0)`) without reading `theme`.
8. **`src/features/device/ModuleDeepPanel.tsx:248`** — Recharts container still has `bg-[#0a0e14]` wrapper (grid/axes/tooltip were updated, container was handled only if exact match — check inner SVG `#131c2a` / `#e2e8f0` hexes).

### P2 — Systemic CSS Override Gaps (113 Unhandled Dark/Hex BG Utilities + Alpha/Border/Divide/Ring)
Full scan of `src/` against `src/index.css`'s Light Mode block found:
- **113 unique unhandled `bg-[#...]` / `bg-[#...]/NN` utilities** (top offenders: `bg-[#0B0F17]/70`, `bg-[#0c121b]/95`, `bg-[#111827]/85`, `bg-[#0B0F17]/90`, `bg-[#0B0F17]/60`, `bg-[#0B0F17]/94`, `bg-[#090d14]`, `bg-[#121822]`, `bg-[#0B1220]/95`, `bg-[#111827]/92`, `bg-[#070B12]`, `bg-[#0B0F17]/88`, `bg-[#111827]/60`, `bg-[#05080E]/75`, `bg-[#1A1F27]/85`, `bg-[#111419]/84`, `bg-[#111419]/95`, `bg-[#111822]`, `bg-[#090D16]`, `bg-[#060910]`, `bg-[#1E293B]`, `bg-[#0F172A]`, `bg-[#131B2A]/70`, `bg-[#131B2A]/80`, `bg-[#0D1F1B]`, `bg-[#221A0B]`, `bg-[#241114]`, `bg-[#131C2B]`, `bg-[#A78BFA]/15`).
- **6 unhandled named dark/alpha BGs** (`bg-white/[0.02]`, `bg-white/[0.03]`, `bg-white/40`, `bg-white/[0.2]`, `bg-slate-900/95`, `bg-slate-800/95`).
- **10 unhandled `hover:bg-[#...]` utilities** (`hover:bg-[#111827]/70`, `hover:bg-[#172033]/55`, `hover:bg-[#5EEAD4]`, status hover tints).
- **8 unhandled borders** (`border-[#22D3EE]`, `/50`, `/60`, `/30`, `/25`, `/32`, `border-white/[0.03]`, `border-t-white/[0.08]`).
- **4 unhandled `divide-*`** (`divide-white/[0.06]`, `divide-white/10`, `divide-white/[0.05]`, `divide-white/[0.04]` — `index.css` used escaped selector that doesn't cover `divide-white/10`, `/[0.05]`, `/[0.04]`).
- **3 unhandled `ring-*`** (`ring-white/25`, `ring-white/20`, `ring-white/15`).
- **14 gradient stops** (`from-[#22D3EE]`, `via-[#FBBF24]`, `to-[#FDE68A]`, `via-white/45`, etc.) tuned for dark backgrounds that wash out on white.
- **1 unhandled light text color** (`text-cyan-100`).

### Root Architectural Diagnosis (Why It Keeps Leaking)
1. **Allowlist fragility:** Exact `[class~="bg-[#0B0F17]/80"]` matching breaks the instant any file writes `/70`, `/84`, `/85`, `/88`, `/90`, `/92`, `/94`, `/95`, or a slightly different dark hex (`#090d14`, `#070B12`, `#121822`, `#0c121b`, `#111722`). Because text colors were overridden globally while those backgrounds were missed, the failure mode is **catastrophic black-on-black text** instead of a harmless un-themed gray box.
2. **Non-DOM graphics bypass CSS:** WebGL `<Canvas>` scenes (`<color>`, `<fog>`, `<gridHelper>`, PBR materials, lights), Canvas2D draw loops, and `<img src="/thumbs/*.svg">` cannot inherit `html[data-theme="light"]` CSS rules — they must consume `useAppStore((s) => s.theme)` (and thumbnails need transparent or theme-matched variants).
3. **3D Studio Art Direction mismatch:** White plastic ONU bodies + silver/white antennas designed to pop on `#0B0D12` lose their silhouette on `#ECEFF4` light cyclorama without stronger edge contrast, studio contact shadows, and toned background/grid stepping.

## Not Checked
- **Live rendered screenshots (375/768/1280/1920, 200% zoom, Light/Dark):** Port 3000 redirects headless browsers behind Google Sign-In in this sandbox, so all findings are verified from static source inspection (`src/`, `public/thumbs/`), CSS bundle analysis, and luminance math.
- **Detector CLI (`scripts/detect.js`):** Only `SKILL_2660fd9b.md` was attached (no sibling `scripts/` folder in workspace).
- **Performance / FPS profiling:** Not profiled.
- **Runtime WebGL `CanvasTexture` silkscreens:** Confirmed 11 files generate `CanvasTexture` (e.g., `SilkscreenTexture.ts`, `Faceplate.tsx`, `pbrLibrary.ts`); these represent real hardware faces so they should remain physically accurate rather than inverted, though lighting/exposure inside light-mode viewports still needs calibration.

## Recommended Fix Order (If Proceeding to `treat`)
1. **Plug all P0 dark-on-dark inversions immediately** (replace brittle exact-match `[class~="..."]` allowlist with comprehensive coverage via wildcard prefix/token matching + fix `Card.tsx`, `RackUnitNav.tsx`, `LandingPage.tsx`, `CatalogPage.tsx`, `LayersLabPage.tsx`, `ViewCubeHud.tsx`, `Hotspots.tsx`, `PartsLeaderOverlay.tsx`, `LabPage.tsx`, `LearnPage.tsx`, `DeviceInspectorPage.tsx`, `ConnectPage.tsx`, `RackLabPage.tsx`, and panels — plus `divide-*`, `ring-*`, `border-*`, `hover:bg-*`, `bg-white/[0.02..0.25]`).
2. **Create a shared `useSceneTheme()` hook for all 3D `<Canvas>` stages** returning calibrated `bg`, `fog`, `floorColor`, `gridMajor`, `gridMinor`, `shadowColor`, `shadowOpacity`, `ambient`, `hemiSky`, `hemiGround`, `keyIntensity`, `rimIntensity` and wire all 9 remaining 3D scenes (`Viewer.tsx`, `Stage.tsx`, `RackStage3D.tsx`, `LabViewport3D.tsx`, `LearnViewport3D.tsx`, `ConnectCanvas3D.tsx`, `PonLinkSandbox3D.tsx`, `CompareModeViewport.tsx`, `FidelityReviewPage.tsx`).
3. **Recalibrate 3D model presentation in Light Mode** (`HeroTopology3D.tsx`): switch light cyclorama to slightly cooler mid-light studio tone (`#DDE3EC` or `#E2E8F0`) + deeper contact shadow so white ONU housings & antennas pop crisply, drop violet splitter emissive to neutral anodized slate + SC/APC green accent, and make `topologyFallback` theme-aware.
4. **Regenerate light-mode compatible thumbnails** in `scripts/build-thumbs.ts` / `src/three/thumbnailSvg.ts` (emit transparent-canvas studio SVGs or dual `-light.svg` / `-dark.svg` files and read `theme` in `CatalogPage.tsx` & `LayersLabPage.tsx`).
5. **Theme 2D diagrams & Canvas2D**: wire `useAppStore((s) => s.theme)` or CSS variables into `Faceplate2DSvg.tsx`, `InternalsPanel.tsx`, `PortInspectorPip.tsx`, `LiveDashboardPanel.tsx`, `NetworkSimLabPage.tsx`, `PonLabPage.tsx`, `ServicesInstrumentsLabPage.tsx`, `DotGridCanvas.tsx`, and `FooterNetworkCanvas.tsx` (and put `.theme-keep-dark` strictly on the microscope lens tube inside `FiberInspectionScopePanel.tsx`, while theming its outer cards light).
