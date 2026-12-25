# Dr. Unslopovich — `unslop-anything` Review Visit (Premium Lab Craft Audit)

- **Command:** `review` (no source edits applied)
- **Date:** 2026-12-24
- **Previous Visit:** `/.unslop-anything/visits/2026-12-24-1940-core-ui-anim.md` (`13 / 24`, **HEAVY**)
- **Product:** NetAnatomy 3D (Web App — React 19, Vite 8, Tailwind CSS 4, Three.js / R3F, Anime.js 5, i18next EN + বাংলা)
- **Scope:** Design system & tokens (`tokens.css`, `index.css`, `fonts.css`, `Card.tsx`), Header (`Navbar.tsx`, `ScrollFiberProgress.tsx`, `GitHubStarButton.tsx`), Footer (`Footer.tsx`, `GitHubProfileCard.tsx`, `FooterNetworkCanvas.tsx`), Hero & 3D stage (`LandingPage.tsx`, `HeroTopology3D.tsx`), Backdrops & animations (`NetworkBackdrop.tsx`, `src/anim/text.ts`, `WordSplitReveal.tsx`, `LinkUpCard.tsx`, `TiltTeaserCard.tsx`, `MagneticButton.tsx`, `RackUnitNav.tsx`, `FiberLinkStory.tsx`, `NocTerminalSection.tsx`, `BrandScrollSection.tsx`, `SignalStat.tsx`).
- **Verdict:** **LIGHT-TO-MEDIUM** (previous `treat` cleared functional bugs & idle rAF leaks; what remains is the **aesthetic signature gap** between "polished dark AI SaaS" and "museum-grade Network 3D Hardware Lab").

## Score: 17 / 24 (+4 from previous visit)

| Dimension | Before | Now | Notes |
| :--- | :---: | :---: | :--- |
| **Task speed & honesty** | 2 / 4 | 3 / 4 | Fixed double preloader, `countPhysicalPorts`, fake canvas PING readouts, and `300vh` pin. Remaining: `GitHubProfileCard` shows a fake static `"Online"` status badge, and `TiltTeaserCard` flips `SYNC` → `LOS` merely on hover. |
| **Accessibility & semantics** | 2 / 4 | 3 / 4 | Focus traps, keyboard menu nav, 13px floor, resize/lang underline sync, and localized ARIA strings landed. Remaining: `el.innerHTML` Bangla word splitting in `src/anim/text.ts`, dark-only theme, and `opacity: 0` scroll-gated sections. |
| **Motion & animation craft** | 1 / 4 | 2 / 4 | Idle `RingCursor`/`ScrollFiberProgress` rAFs and `TiltTeaserCard` `setState` fixed. Remaining: `HeroTopology3D` still calls `setTooltipPos` on every `pointermove` and keeps `frameloop="always"` offscreen; `GitHubProfileCard`, `MagneticActionButton`, and `Footer` back-to-top still run `setState` on mousemove; `MagneticButton` spawns a new Anime.js tween per pixel; `ScrollFiberProgress` animates `style.left` instead of `translateX`. |
| **Visual identity & restraint** | 2 / 4 | 3 / 4 | Cleaner `Card` and `BrandScrollSection`, but codebase still carries `180` `rounded-full` pills, `998` hardcoded `bg-[#...]` hexes, `19` `backdrop-blur`s, `27` `shadow-[0_0_...]` glows, decorative cyan+violet lighting/blobs, and `--font-display: Inter` identical to body. |
| **Responsive & mobile fit** | 3 / 4 | 3 / 4 | Stable header height and scrollable Labs menu landed; Catalog still opens with heavy centered SaaS chrome, and `mobile-home.webp` hero framing remains unverified live behind sign-in proxy. |
| **Domain authenticity & polish** | 3 / 4 | 3 / 4 | Procedural 6-face chassis, `RackUnitNav` (`1U–5U`), and `NocTerminalSection` feel genuinely technical; undermined by `LinkUpCard` LED spam, wobbling Learn cards, rotating conic-gradient avatar ring in the footer, and 4 stacked background layers competing behind opaque boxes. |

## Key Problems Found in Live Code

1. **AI-Template Signature: Cyan + Violet + Emerald Glow Everywhere**
   - `HeroTopology3D.tsx:800-801` lights hardware with cyan (`#22D3EE`) + violet (`#A78BFA`) point lights instead of neutral studio/bench lighting.
   - `NetworkBackdrop.tsx:414-420` still layers drifting blurred cyan/violet blobs (`blur(90px/100px)`) behind every page.
   - `Footer.tsx:249-252`, `ScrollFiberProgress.tsx:81`, and `GitHubProfileCard.tsx:287` repeat the exact same `#22D3EE → #A78BFA → #34D399` rainbow gradient.
   - **Fix:** Retire decorative violet blobs; move to crisp anodized graphite/slate surfaces with **authentic TIA/ITU optical colors** (SMF yellow `#EAB308`, OM3 aqua `#06B6D4`, SC/APC green `#16A34A`, SC/UPC blue `#2563EB`) and reserve green/amber/red strictly for real link/alarm states.

2. **Four Competing Canvas/Animation Layers in the Same Viewport**
   - Footer stacks `NetworkBackdrop` + `DotGridCanvas(19x7)` + `FooterNetworkCanvas` + `footer-fiber-pulse` + `avatar-ring-spin`, then hides them behind 3 opaque `bg-[#0B0F17]/84` cards that slice sharp seams across the canvas.
   - Hero stacks `NetworkBackdrop` + `DotGridCanvas(21x11)` + SVG packet `<circle>` + `HeroTopology3D` (`frameloop="always"`, no offscreen pause).
   - **Fix:** One quiet background system only (a crisp, static precision engineering dot/mm grid — zero drifting blobs); put motion inside the **3D hardware and interactive diagrams**, not the wallpaper.

3. **Remaining `pointermove` `setState` & Layout-Property Animation Bugs**
   - `HeroTopology3D.tsx:722-734`: `setTooltipPos({ x, y })` triggers React re-render of the 3D wrapper on every mouse pixel, even when `hoveredNodeId === null`.
   - `GitHubProfileCard.tsx:221-228` & `36-39`: `setPointer` and `setOffset` re-render the entire card + 3 stat chips on every mouse move.
   - `Footer.tsx:179-182`: `setMagnet` triggers React state re-render of the whole footer on mouse move over the Back-to-Top button.
   - `MagneticButton.tsx:41-46`: Calls `animate()` from scratch on every `pointermove` pixel instead of reusing `createAnimatable()`.
   - `ScrollFiberProgress.tsx:25`: Updates `headRef.current.style.left` every frame instead of GPU-composited `transform: translateX(...)`.
   - **Fix:** Move all pointer tracking, magnetic offsets, and hover tooltips to refs + `createAnimatable` / CSS custom properties; pause `HeroTopology3D` via `IntersectionObserver` when scrolled offscreen.

4. **Typography Sameness & Overused Text Animations**
   - `tokens.css:45-46`: `--font-display` is `'Inter'`, identical to body text, even though `@fontsource/sora` and `@fontsource/plus-jakarta-sans` are already installed in `package.json`.
   - `WordSplitReveal` runs the exact same `translateY: 105% -> 0%` split-word rise on *every* heading (H1 + 6 H2s).
   - Hero eyebrow runs `░▒▓█` matrix scramble text (`LandingPage.tsx:88-90`) — classic generic tech-template cue.
   - `src/anim/text.ts:30-50`: `el.innerHTML` mutates React-managed Bangla headings directly.
   - **Fix:** Load **one** installed geometric display font (`Plus Jakarta Sans` for sharp technical warmth, or `Sora` for precision hardware) for headings, `Inter` for UI/body, `JetBrains Mono` strictly for CLI/dBm/SKUs. Reserve word-reveal strictly for the **hero H1**; use crisp, restrained `120–240ms` opacity/rule-draw entrances elsewhere, and swap matrix scramble for a clean optical-spec caption.

5. **Header (`Navbar.tsx`) Mixed Control Geometry**
   - Right cluster pairs a `rounded-full` Search pill, `rounded-full` Globe button, `rounded-full` `GitHubStarButton`, and a `rounded-[12px]` primary button — 2 competing silhouettes in 200px.
   - **Fix:** Unify header controls to a crisp `rounded-[10px]` / `rounded-[8px]` instrument silhouette, give Search a recessed rack-slot look (`⌘K` / `Ctrl K` keycap), and let the active nav underline read like a clean optical bus bar.

6. **Footer (`Footer.tsx`) Looks Like a Personal Portfolio Template**
   - Huge `GitHubProfileCard` dominates the top row with a spinning rainbow conic avatar ring (`avatar-ring-spin`), a **fake static `"Online"` pill**, and 3 icon-in-box stat chips.
   - Bottom row stacks 5 `rounded-full` pills (`Language`, `Digits`, `Pause Animations`, `Low Quality`, `Back to Top`).
   - **Fix:** Turn the footer into a **calm engineering colophon & rack-patch footer**: compact horizontal maintainer credit bar (no fake `"Online"` dot, no spinning rainbow ring, real GitHub stars only), clean 3-column index with hairline dividers (no opaque boxes cutting over canvas), and grouped utility controls with consistent `rounded-[8px]` geometry.

7. **Element & Mechanism Polish (`LinkUpCard`, `TiltTeaserCard`, `RackUnitNav`, `FiberLinkStory`)**
   - `LinkUpCard.tsx` stamps a fake corner green LED + cyan-to-green bar onto every card wrapper → reserve hardware LEDs strictly for **live interactive lab states** (e.g., `NocTerminalSection` CLI status, `DeviceInspectorPage` simulation).
   - `TiltTeaserCard.tsx` tilts static text cards ±5° like trading cards and flips `SYNC` → `LOS` on hover → remove tilt from static Learn cards; make the fault card's `SYNC`/`LOS` pill respond strictly to the user's actual quiz answer / fault state.
   - `RackUnitNav.tsx` (`1U–5U`) is the app's best domain-native mechanism — make its tick marks and active `U` label subtly visible by default so it reads like a real 19" rack elevation scale.
   - `FiberLinkStory.tsx` swaps 5 separate SVGs inside `190vh` → upgrade to **one continuous scroll-scrubbed optical path** (OLT → SFP B+ → Patch → 1:8 PLC → Drop → ONU) where the `dBm` power budget meter steps/attenuates continuously with scroll progress.

8. **Token & Pill Sprawl (`180` `rounded-full`, `998` `bg-[#...]`)**
   - Move `bg-[#0B0F17]`, `bg-[#111827]`, `bg-[#172033]` to Tailwind theme utilities (`bg-canvas`, `bg-surface`, `bg-raised`, `border-subtle`, `border-strong`) already declared in `index.css`.
   - Reduce `rounded-full` usage by ~60% (reserve pills strictly for actual status dots, switches, and radio toggles — use `8px–10px` crisp engineering corners for search bars, buttons, filter chips, and tabs).

## Ask First (Before Implementing `treat`)
1. Confirm display font choice: **`Plus Jakarta Sans`** (clean precision engineering) vs **`Sora`** (slightly sharper tech hardware) — both are already installed in `package.json`.
2. Confirm retiring the **spinning rainbow avatar ring & fake `"Online"` badge** in `GitHubProfileCard` in favor of a sleek compact open-source maintainer strip.
3. Confirm replacing **cyan+violet glow blobs** with **neutral studio lighting + real TIA/ITU fiber/connector color coding** (keeping `#0B0F17` dark canvas & `#22D3EE` primary accent).
4. Should we also add an optional **High-Contrast Daylight ("Field Tech") light theme**?

## Not Checked / Limitations
- **Live runtime profiling & fresh viewport captures:** Port `3000` in this sandbox redirects headless browsers behind a sign-in proxy, so runtime FPS, CLS, and visual appearance across 375/768/1280/1920 remain **not profiled / not visually re-captured** in this pass.
- **Bundled `unslop-anything` CLI scripts (`detect.js`, `record.js`):** Only `SKILL.md` was attached without sibling `scripts/` or `reference/` folders; code metrics were measured directly with Node scripts against `src/`.
