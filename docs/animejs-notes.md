# Anime.js Notes & Audit (Phase FIX — Item 4)

## Installed Version & API Compatibility
- Installed package: **`animejs@5.1.0`** (`npm ls animejs`).
- Source: https://animejs.com/documentation (v4 modular API surface — `animejs@5.1.0` preserves the exact modular subpath exports used by `/src/anim/`).
- No v3 global syntax (`anime({`, `anime.timeline`, `anime.stagger`, `anime.set`, `anime.remove`) is allowed anywhere in `src/`.
- Automated gate: run **`npm run anime:check`** (scans all `.ts/.tsx/.js/.jsx` files under `src/` and exits non-zero if any v3 syntax appears).

## Verified Import Paths & Signatures (`/src/anim/index.ts`)
| Symbol | Import Path | Role |
|---|---|---|
| `animate` | `animejs` | Tweens numeric/CSS/SVG/object properties (`transform`, `opacity`, `draw`, camera proxies) |
| `createTimeline` | `animejs` | Choreographs sequenced timelines with relative offsets |
| `stagger` | `animejs` | Grid/list stagger delays (`{ from: 'first' | 'center' | 'random' }`) |
| `onScroll` | `animejs` | Scroll-synced progress/enter triggers with `.revert()` cleanup |
| `createScope` | `animejs` | StrictMode-safe scoped animations (`useAnimeScope`) reverted on unmount |
| `createDrawable` | `animejs` | SVG stroke draw animation (`draw: ['0 0', '0 1']`) |
| `spring` | `animejs` | Physics-based spring easing presets |
| `engine` | `animejs` | Global pause/resume sync (`engine.pause()` / `engine.resume()`) |

> Note: Keep `animejs` pinned to the verified `5.1.0` v4-compatible API surface so subpath imports and `createScope`/`onScroll` signatures remain identical with zero runtime regressions. Zero `framer-motion`, `GSAP`, or `Lenis` imports remain in `src/`.

## Component Audit — Before vs After

| Surface / File | Before | After |
|---|---|---|
| **Header** (`src/ui/Navbar.tsx`) | Active nav underline animated `width` (layout reflow) without pausing prior tween on unmount | Converted to GPU-composited `translateX` + `scaleX` on a fixed `100px` `origin-left` pill; cleans up tween on unmount |
| **Shared Tabs** (`src/ui/Tabs.tsx`) | Tab underline animated `width` | Converted to GPU-composited `translateX` + `scaleX` (`will-change-transform`) |
| **Catalog** (`src/features/catalog/CatalogPage.tsx`) | Segmented control pill animated `width` without cleanup | Converted to GPU-composited `translateX` + `scaleX` with `anim.pause()` cleanup |
| **Learn Academy** (`src/features/learn/LearnPage.tsx`) | Progress bar fill AND section pill animated `width` | Both converted to GPU-composited `scaleX` / `translateX` with cleanup |
| **Parts Lab** (`src/features/lab/LabPage.tsx`) | Variant segmented pill animated `width` without cleanup | Converted to GPU-composited `translateX` + `scaleX` with cleanup |
| **Home** (`src/features/home/anim/*`) | `FiberLinkStory` optical gauge bar animated `width` | Converted to GPU-composited `scaleX`; scroll progress line & section ticks remain GPU-composited |
| **Footer** (`src/ui/Footer.tsx`) | Draw fiber line on scroll enter (`scaleX`) + subtle pulse loop; `DotGridCanvas` proximity grid | Verified `onScroll` `.revert()` cleanup, reduced-motion guard, and `Pause animations` toggle via `engine` |
| **Preloader** (`src/ui/AppPreloader.tsx`, `index.html`) | No inline critical preloader or Anime.js SVG logo mark | Added inline critical shell + `createDrawable` logo mark + fiber progress bar + EN/BN status lines |
| **Devices 3D** (`src/three/Viewer.tsx`) | Camera auto-fit effect fought user orbit/zoom; no 3D loading silhouette | Fixed camera pose stability, added `ViewerLoader3D` (`useProgress` + wireframe silhouette) & `ShaderWarmup` |
| **Labs Verification** (`/anim-lab`) | Manual inspection only | Added automated Playwright check verifying `transform`/`opacity` change & zero v3 syntax (`npm run anime:check`) |

## Bangla & Accessibility Safety
- Text-scramble / character-split effects remain disabled in `bn` locale so Bengali conjuncts (যুক্তাক্ষর) never split mid-grapheme.
- `prefers-reduced-motion: reduce` disables continuous/decorative motion and snaps indicators instantly.
- Footer `Pause animations` button calls `syncGlobalEnginePause()` to pause all Anime.js loops.
