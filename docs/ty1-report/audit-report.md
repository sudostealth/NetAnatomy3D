# Phase TY-1 — Typography Overhaul Audit Report

## Summary
NetAnatomy 3D now uses a single fluid, dark-mode-verified typography system powered by self-hosted subsetted woff2 fonts (`Inter`, `JetBrains Mono` strictly for technical tokens/CLI/readouts, and lazy-loaded `Noto Sans Bengali` loaded only when `language === 'bn'`).

## Before vs. After Metrics

| Metric | Before (Baseline) | After (TY-1) |
| --- | --- | --- |
| Smallest font size (Home) | `10px` (27 nodes `< 12px`) | `12px` (`Ctrl K` kbd only; `13px` caption floor, **0 nodes `< 12px`**) |
| Smallest font size (Catalog) | `11px` (65 nodes `< 12px`) | `12px` (`Ctrl K` kbd only; **0 nodes `< 12px`**) |
| Smallest font size (Device, Lab, Connect, Learn, Compare, Styleguide) | `< 12px` micro labels | `12px` (`13px` caption & 3D overlay floor, **0 nodes `< 12px`**) |
| Uppercase labels outside `.ty-eyebrow` | 20+ occurrences across routes | **0** on every audited route (`EN` and `BN`) |
| Lowest WCAG contrast ratio (normal text) | Low-contrast `slate-500/600/700` & translucent overlays | **5.76:1** (`#8794A6` muted on `#111827` surface) / **6.23:1** on `#0B0F17` canvas |
| Body font size / line-height (`EN`) | Mixed (`14–16px`) | `16px / 25.6px` (`1.6`) |
| Body font size / line-height (`BN`) | Mixed | `16px / 28px` (`1.75`, `letter-spacing: 0`, no italic/uppercase) |
| Bangla font loading | Eagerly imported via `@fontsource` | Lazy-loaded ONLY when `language === 'bn'` (`bnLoaded: false` on EN, `true` on BN) |
| Horizontal overflow (`360px` & `768px`) | `466px` / `443px` (`360px`), `919px` (`768px`) | **0px overflow** across `/`, `/styleguide`, `/catalog` at `360px`, `768px`, and `1440px` |
| Static checks | — | `ty:check` **0 violations** (161 files), `i18n:check` **100.0%**, `anime:check` **0 v3 patterns**, `tsc --noEmit` **0 errors**, build **OK**, **0 page errors** |

## Fixes Applied During Verification
1. **768px tablet header overflow** — Moved primary desktop nav, `Explore Hardware` CTA, and `GitHubStarButton` desktop visibility from `md:` to `lg:` (`Navbar.tsx`, `GitHubStarButton.tsx`), giving `768px` tablets a clean drawer without clipping.
2. **360px mobile overflow** — Changed `GlossaryTerm` from `inline-block` to `inline` so expanded acronyms wrap naturally across lines, added `min-w-0` to `StyleguidePage` 2-column grid wrappers, and added `overflow-x-clip` to `AppShell` (`App.tsx`).
3. **Parts Lab active `Mated` pill mount** — Added `variantPillMountedRef` in `LabPage.tsx` so the sliding `#22D3EE` backing pill snaps to `opacity: 1` immediately on initial mount (ensuring `#0B0F17` on `#22D3EE` `10.74:1` contrast from frame 1).
4. **Bangla hero headline re-split** — Added `key={text}` in `WordSplitReveal.tsx` so Anime.js `splitText` re-renders cleanly to `হাতে-কলমে নেটওয়ার্ক হার্ডওয়্যার বুঝুন।` when switching from English to Bangla.
5. **`ty:check` accuracy** — Tightened deprecated font regex with word boundaries (avoiding `ariaLabel` false positives), exempted the Bangla uppercase-reset CSS selector, and added explicit `tabular-nums` to remaining `data-readout` spans in `PonLinkSandbox3D.tsx` and `StyleguidePage.tsx`.

## Artifacts Captured (`/docs/ty1-report/`)
- Baseline: `before-home.png`, `before-footer.png`, `before-catalog.png`
- Verified TY-1: `after-home.png`, `after-home-bn.png`, `after-home-360.png`, `after-footer.png`, `after-catalog.png`, `after-device.png`, `after-lab.png`, `after-learn.png`, `after-compare.png`, `after-connect.png`, `after-connect-budget.png`, `after-styleguide.png`, `after-styleguide-768.png`
- Raw computed metrics: `audit-data.json`
