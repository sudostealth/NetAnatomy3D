# NetAnatomy 3D Animation System (Anime.js v5)

All motion across NetAnatomy 3D runs on a **single engine**: modular, tree-shaken imports from `animejs@5.1.0` re-exported through `/src/anim/index.ts`. **Zero `framer-motion`, `GSAP`, or `Lenis` imports remain in `src/`.**

## Live Sandbox
Visit **`/anim-lab`** to inspect and replay every ease, stagger preset, Latin/Bangla text animation, SVG draw/morph/motion path, draggable spring, and interactive `DotGridCanvas`.

## Eases & Springs (`ANIME_EASES`)
- `outExpo` — Crisp geometric entrances and text reveals.
- `inOutCubic` (`'inOut(3)'`) — Smooth mechanical explodes, timeline scrubbing, and SVG morphs.
- `inOutQuad` — Ambient curves and scramble settle passes.
- `outQuad` — Fast fades, error shakes, and exit releases.
- `springSnap` (`bounce: 0.16, duration: 360`) — Active nav underlines, segmented control pills, and draggable snaps.
- `springGentle` (`bounce: 0.08, duration: 520`) — Subtle surface settles.
- `springMagnetic` (`stiffness: 260, damping: 20, mass: 0.7`) — Magnetic button cursor pull.
- `springButton` (`stiffness: 420, damping: 24, mass: 0.6`) — Button press rebound.

## Durations (`ANIME_DURATIONS`)
- `fast`: `250ms` (popovers, drawers, tab switches, feedback)
- `base`: `500ms` (card reveals, progress bars, SVG morphs)
- `slow`: `900ms` (counters, hero draw lines, story beats)

## Stagger Presets (`ANIME_STAGGERS`)
- `list()` — `45ms` from first
- `listTight()` — `30ms` from first
- `fromFirst(ms)` — custom linear cascade
- `fromRandom(ms)` — organic telemetry sparkles
- `gridFromCenter([cols, rows], ms)` — radial matrix ripples (used by `DotGridCanvas` and `/anim-lab`)
- `gridFromIndex([cols, rows], idx, ms)` — click ripple origins
- `gridFromFirst([cols, rows], ms)` — reading-order grids

## React Hooks (`/src/anim/index.ts`)
- `useMotionReduced()` — returns `true` if `prefers-reduced-motion: reduce` OR the footer `"Pause animations"` toggle is enabled.
- `useAmbientMotionEnabled()` — also returns `false` when `qualityMode === 'low'`.
- `syncGlobalEnginePause(paused)` — calls `engine.pause()` / `engine.resume()` globally (`engine.pauseOnDocumentHidden = true` is configured once at boot).
- `useAnimeScope(rootRef, setup, deps)` — StrictMode-safe `createScope` wrapper with automatic `.revert()` cleanup.
- `useScrollSync(targetRef, tlFactory, options, deps)` — binds a timeline to `onScroll({ sync })` and reverts both observer and scope on unmount.
- `useInViewOnce(targetRef, options)` — one-shot enter trigger via `onScroll({ repeat: false })`; immediately resolves to visible under reduced motion.

## Bangla (বাংলা) Safety (`/src/anim/text.ts`)
Bangla uses complex conjunct glyphs (যুক্তাক্ষর) that break if characters are scrambled or split individually:
- `containsBangla(text)` tests `/[\u0980-\u09FF]/`.
- `animateScrambleOrFade(el, text, opts)` runs `scrambleText` (cursor `'░▒▓█'`) **only on Latin/ASCII**. For Bangla it performs a clean whole-phrase fade-up.
- `animateHeadlineWords(el, opts)` uses `splitText({ words: { wrap: 'clip' } })` on Latin and safe whitespace-wrapped word spans on Bangla.
- `animateLinesReveal(el, opts)` uses `splitText({ lines: { wrap: 'clip' } })` on Latin and whole-paragraph fade-up on Bangla.

## Cleanup & Performance Rules
- Every `animate()`, `createTimeline()`, `createDrawable()`, `createDraggable()`, `onScroll()`, and `splitText()` call stores its instance and calls `.revert()` in the `useEffect` cleanup.
- Zero `backdrop-blur` panels are layered over live WebGL canvases.
- `DotGridCanvas` respects DPR scaling, reduced motion, pause toggle, and low-quality mode.
