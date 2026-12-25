# Dr. Unslopovich — `unslop-anything` Review Visit (Theme, Color, Fonts, Copy, Header & Footer)

- **Command:** `review` (no source edits applied)
- **Date:** 2026-12-24
- **Previous Visit:** `/.unslop-anything/visits/2026-12-24-1955-premium-lab-audit.md` (`17 / 24`, **LIGHT-TO-MEDIUM**)
- **Product:** NetAnatomy 3D (Web App — React 19, Vite 8, Tailwind CSS 4, Three.js / R3F, Anime.js 5, i18next EN + বাংলা)
- **Scope:** Dark/black theme depth & contrast (`tokens.css`, `index.css`, `NetworkBackdrop.tsx`, `Card.tsx`), color palette restraint (whole `src/` scan), typography & font loading (`fonts.css`, `fonts-bn.css`, `main.tsx`, `package.json`), EN/BN writing & copy honesty (`src/i18n/locales/en/*.json`, `bn/home.json`), Header (`Navbar.tsx`, `GitHubStarButton.tsx`, `ScrollFiberProgress.tsx`), and Footer (`Footer.tsx`, `GitHubProfileCard.tsx`).
- **Verdict:** **LIGHT** (core layout, 3D hardware studio lighting, and chrome structure are healthy; the remaining gap is **black-surface tonal flatness, leftover violet accents, Sora/mono hygiene, and a handful of AI-style phrasing habits & one inaccurate device count**).

## Score: 19 / 24 (+2 from previous visit)

| Dimension | Prev | Now | Notes |
| :--- | :---: | :---: | :--- |
| **Task speed & honesty** | 3 / 4 | 3 / 4 | Fake `"Online"` dot and hover-flipped `LOS` badge are gone. Remaining: `common.json:11` says `"90 routers, OLTs, and ONUs"` when only 27 of 90 items are those three types (63 are switches, splitters, test gear, racks, services, etc.). |
| **Accessibility & semantics** | 3 / 4 | 3 / 4 | Good focus rings, 13px floor, EN/BN line-height handling. Remaining: `slate-500` (`#64748B`) in `FiberLinkStory.tsx:692,701` (`4.03:1` / `3.73:1`) and `RackUnitNav.tsx:91` fails WCAG AA `4.5:1`; dark-only theme (`color-scheme: dark`). |
| **Motion & animation craft** | 2 / 4 | 3 / 4 | Zero-rAF backdrop, studio-lit `HeroTopology3D`, ref-positioned tooltip, GPU `ScrollFiberProgress`, and static `TiltTeaserCard` landed. Remaining: dead `@keyframes` (`ambient-blob-*`, `footer-fiber-pulse`, `avatar-ring-spin`) still sit in `src/index.css:258-360`; `NocTerminalSection` still scrambles CLI text. |
| **Visual identity & restraint** | 3 / 4 | 3 / 4 | Much cleaner optical-bench feel, but **78 violet references** remain (`RouteProgressBar.tsx:42`, `Navbar.tsx:295,323,388`, `FiberLinkStory.tsx:240,261,301,307`, `LandingPage.tsx:47`), plus `1,048` hardcoded `bg-[#...]`, `158` `rounded-full`, `27` `rounded-[16px]`, `13` `backdrop-blur`, `17` `shadow-[0_0_...]`. |
| **Responsive & mobile fit** | 3 / 4 | 3 / 4 | Consistent `h-9 rounded-[8px]` desktop header controls; mobile drawer still mixes `rounded-[12px]`. Runtime viewport captures remain blocked by sign-in redirect. |
| **Domain authenticity & polish** | 3 / 4 | 4 / 4 | Optical-bench grid, TIA/ITU tokens, `1U–5U` rack rail, and honest maintainer colophon read authentically like a network engineering lab—not a generic template. |

## Detailed Findings by Question

### 1. Black Theme — Does it look premium?
**Verdict: Clean Tailwind dark-mode slate, not yet true anodized-black hardware luxury.**
- **Flat surface steps:** `--bg-canvas` (`#0B0F17`) vs `--surface-solid` (`#111827`) is only **1.08:1**, and `#111827` vs `--surface-raised` (`#172033`) is only **1.09:1**. Elevation depends on white hairline borders rather than tangible tonal separation, and dark shadows (`rgba(2,6,23,0.78)`) nearly disappear against `#0B0F17`.
- **Blue-navy cast:** `#0B0F17` / `#111827` reads unmistakably like default Tailwind `slate-950` / `gray-900`. Real optical racks and test gear sit on neutral matte graphite/anodized charcoal (`#0A0B0E` / `#13161B` / `#1C2128`), which makes yellow SMF, green SC/APC, and cyan highlights look sharper and less "AI dashboard."
- **Contrast failures:** `text-slate-500` (`#64748B`) in `FiberLinkStory.tsx:692,701` (`4.03:1` on `#0B0F17`, `3.73:1` on `#111827`) and `RackUnitNav.tsx:91` (`/80` opacity) falls under WCAG AA `4.5:1`. `--conn-upc` (`#2563EB`) is `3.71:1` on `#0B0F17` (unsafe as text).
- **Dark-only:** No light/"Field Tech" daylight mode exists (`tokens.css:4`).

### 2. Color Combination
**Verdict: Direction is right, execution is ~80% done — 78 violet leaks break discipline.**
- **Good:** Neutral studio lighting + `1490nm`/`1310nm` amber/cyan legend in `HeroTopology3D.tsx:798-838`, TIA/ITU semantic tokens in `tokens.css:33-36`, and clean static backdrop in `NetworkBackdrop.tsx`.
- **Problems:**
  - **Contradictory wavelength coding on the same page:** `HeroTopology3D.tsx:835` encodes `1310nm ↑` as amber `#FBBF24`, while `FiberLinkStory.tsx:240,261` still encodes `1310 nm` upstream as violet `#A78BFA` (and uses `#A78BFA` for the `PLC 1:4` splitter at lines `301,307`).
  - **Residual cyan→emerald→violet rainbow:** `RouteProgressBar.tsx:42` and `Navbar.tsx:388` (logo dot `#A78BFA`).
  - **Rainbow icon-in-box menu:** `Navbar.tsx:288-337` colors the 8 Labs dropdown icons across 7 hues (`#22D3EE`, `#A78BFA`, `#34D399`, `#FBBF24`, `#38BDF8`, `#C084FC`, `#FB7185`, `#34D399`).
  - **Legacy violet tokens & dead CSS:** `index.css:17` (`--color-accent-violet`), `Card.tsx` (`tone/glow/accent="violet"`), `LandingPage.tsx:47`, and unused `@keyframes` (`ambient-blob-a/b`, `footer-fiber-pulse`, `avatar-ring-spin`) in `index.css:258-360`.

### 3. Fonts & Typography
**Verdict: Technically strong scale and Bangla support; 3 small hygiene flaws.**
- **Good:** Self-hosted `Inter`, `JetBrains Mono`, and `Noto Sans Bengali` in `public/fonts/`; metric-matched fallbacks; `13px` minimum floor; `tabular-nums`; Bangla `line-height: 1.75` and `letter-spacing: 0`.
- **Problems:**
  - **Sora has no metric-matched fallback** (`src/main.tsx:2-4` imports `@fontsource/sora/500,600,700` without a `'Sora Fallback'` `@font-face` in `fonts.css`).
  - **Unused font packages in `package.json`:** `@fontsource/hind-siliguri` and `@fontsource/plus-jakarta-sans` (plus duplicate `@fontsource/inter`, `@fontsource/jetbrains-mono`, `@fontsource/noto-sans-bengali` alongside `/public/fonts`).
  - **Logo font mismatch:** `Navbar.tsx:392` renders `"NetAnatomy 3D"` in `Inter`; `Footer.tsx:120` renders it in `Sora` (`font-display`).
  - **Monospace creep:** `439` `font-mono` usages (`42` in home/chrome alone), including plain navigation column headers `Explore`, `Learn`, and `Project` (`Footer.tsx:137,160,180`).

### 4. Writing — Does it look AI-made?
**Verdict: Mostly grounded ISP engineering writing — zero classic AI fluff (`seamless`, `revolutionize`, `supercharge`, `delve`, `Oops`), with a few minor template habits.**
- **Strong:** Authentic domain terms (`OLT GPON SFP (Class B+)`, `SC/APC`, `IIG / NTTN`, `V-SOL`, `BDCOM`, `-18.8 dBm`), especially natural Bangla copy (`src/i18n/locales/bn/home.json`).
- **Minor AI/template tells:**
  - Poetic H1: `"Understand network hardware by touching it."` (`home.json:3`, `common.json:87`).
  - `"like a NOC"` formula repeated (`home.json:115,126`) + `"in seconds"` (`home.json:116`).
  - `"unlock your diagnosis"` (`faults.json:22`).
  - `"Built for X"` repeated (`home.json:137`, `footer.json:3`).
  - Heavy em-dash (`—`) & middle-dot (`·`) cadence: `home.json` (`5` em-dashes, `15` middots), `labs.json` (`13` em-dashes), `layers.json` (`6` em-dashes).
  - Repeated `"real"` / `"millimeter"` claims (`common.json:11`, `catalog.json:3`, `home.json:4,31,116,127`).
  - **Factual precision fix:** `common.json:11` says `"90 routers, OLTs, and ONUs"` — actual `src/data/devices/` breakdown is **9 routers + 10 OLTs + 8 ONUs = 27**, with **63 other devices** (switches, splitters, test instruments, racks, PDUs, UPS, service appliances, passives).
  - Stiff fallback: `errors.json:3` (`"An unexpected rendering error occurred."`), duplicate keys in `common.json:85-97`, unused `footer.json:26` (`"online"`).

### 5. Header & Footer
- **Header (`Navbar.tsx`):** Clean `64px` single-row layout, consistent `h-9 rounded-[8px]` desktop controls, keyboard-accessible menus. **Fix next:** drop `backdrop-blur-[14px]` (`Navbar.tsx:344`), remove `#A78BFA` logo dot (`Navbar.tsx:388`), add `font-display` on the navbar wordmark, dial back the 7-color Labs dropdown icon grid (`Navbar.tsx:288-337`) to monochrome/semantic tones, and unify mobile drawer corners from `rounded-[12px]` to `rounded-[8px]`.
- **Footer (`Footer.tsx` + `GitHubProfileCard.tsx`):** Looks like an honest open-source colophon (no rainbow avatar spinner, no fake `"Online"` badge). **Fix next:** switch column titles `Explore`/`Learn`/`Project` (`Footer.tsx:137,160,180`) from `font-mono` to `font-sans`, give the footer a slightly distinct charcoal surface step from `#0B0F17`, and consider slimming the duplicate `Star on GitHub` cyan CTA in `GitHubProfileCard.tsx:139-149` since `GitHubStarButton` already sits in the header.

## Ask First (Before Treating)
1. Switch the dark canvas from Tailwind blue-slate (`#0B0F17` / `#111827`) to neutral anodized graphite (`#0A0B0E` / `#13161B` / `#1C2128`), or keep `#0B0F17` and widen surface elevation only?
2. Remove the remaining 78 violet references (`#A78BFA` → amber `#FBBF24` for `1310 nm` and neutral slate/cyan elsewhere) and unify the 8-item Labs dropdown icons?
3. Rewrite the flagged copy lines (`home.json:3,115,116,126`, `common.json:11`, `faults.json:22`, `errors.json:3`) in both EN and বাংলা?

## Not Checked / Limitations
- **Live runtime profiling & screenshots:** Port `3000` in this sandbox redirects headless browsers behind sign-in, so live FPS, CLS, font-swap timing, and 375/768/1280/1920 screenshots remain **not profiled / not visually re-captured**.
- **Detector CLI:** Only `SKILL.md` was attached without sibling `scripts/` or `reference/`; quantitative counts and WCAG contrast math were computed directly via read-only Node scripts against `src/`.
