# NetAnatomy 3D — Calm Design System (`Phase UX-0`)

This document defines the visual language, design tokens, and UI primitives used across NetAnatomy 3D. Every surface is tuned for calm engineering clarity: one primary focus per view, progressive disclosure on demand, minimal borders, and smooth accessible motion.

---

## 1. Core Principles

1. **One primary focus per screen, one primary action per section.** Secondary actions sit cleanly in `ghost` or `quiet` variants.
2. **Progressive disclosure.** Show essential context first. Secondary details, dense spec tables, CLI diagnostics, and fault checklists live inside `Accordion`, `Drawer`, or single-row `Tabs`.
3. **Fewer boxes.** Separate sections with generous spacing (`96px` desktop / `56px` mobile) and translucent surfaces rather than stacked heavy borders.
4. **Soft, purposeful motion.** Transitions stay within `250–450ms` (`cubic-bezier(0.22, 1, 0.36, 1)`) and `8–16px` translation. No fast loops or distracting motion behind reading copy, with full `prefers-reduced-motion` support.
5. **Calm readable typography.** Minimum `16px` body text, `1.6` line-height, max `~65ch` prose width, and WCAG AA+ contrast.

---

## 2. Design Tokens (`/src/ui/tokens.css` & `/src/index.css`)

| Token | Value | Purpose |
| :--- | :--- | :--- |
| `--bg-canvas` | `#0B0F17` | Deep navy-charcoal application backdrop |
| `--surface-glass` | `rgba(17, 24, 39, 0.6)` + `blur(12px)` | Standard card & container surface |
| `--surface-raised` | `#172033` | Elevated surface or active control container |
| `--accent-primary` | `#22D3EE` | Primary CTAs, active tabs, focus rings |
| `--accent-secondary` | `#A78BFA` | Subtle optical/highlight accent only |
| `--status-green` | `#34D399` | Link UP / Optical Pass status only |
| `--status-amber` | `#FBBF24` | Low margin / Warning / Unverified status only |
| `--status-red` | `#F87171` | LOS / Fault / Overload status only |
| `--radius-card` | `16px` | Cards, panels, drawers |
| `--radius-control` | `12px` | Buttons, inputs, interactive tiles |
| `--radius-pill` | `999px` | Filter pills & status badges |
| `--border-subtle` | `rgba(255, 255, 255, 0.06)` | Hairline structural separator only where needed |
| `--shadow-calm` | `0 1px 2px rgba(2,6,23,0.45), 0 18px 42px -18px rgba(2,6,23,0.78)` | Single soft layered elevation shadow |

> **WebGL Compositor Rule:** Overlay HUDs positioned directly above active WebGL `<Canvas>` viewports omit `backdrop-blur` and use solid `#111827` / `#172033` backgrounds to avoid GPU/compositor artifacts.

---

## 3. Typography & Spacing

- **UI Font:** `Inter` (`400`, `500`, `600`, `700`) for headings, navigation, labels, and body copy.
- **Monospace Font:** `JetBrains Mono` (`tabular-nums`) **exclusively** for CLI commands, interface identifiers (e.g., `sfp-sfpplus1`), keyboard shortcuts, and measured numeric values (`dBm`, `dB`, `mm`, `Gbps`).
- **Type Scale:** `12 / 14 / 16 / 20 / 28 / 40 / 56` (`px`).
- **Eyebrow Discipline:** At most one uppercase mono eyebrow per page (top hero only). Section headers use clean UI typography.
- **Spacing Scale:** `4 / 8 / 12 / 16 / 24 / 32 / 48 / 80` (`px`). Major sections use `py-14 md:py-24`.

---

## 4. Component Primitives (`/src/ui/`)

All components are exported from `/src/ui/primitives.tsx` and showcased live at **`/styleguide`**:

- **`Button`**: `variant="primary" | "ghost" | "quiet"`, `size="sm" | "md" | "lg"`, supports React Router `to` and external `href`.
- **`Card`**: `variant="glass" | "raised" | "subtle"`, `bordered`, `interactive`.
- **`Pill`**: Interactive `999px` filter chip or quiet counter tag.
- **`SectionHeader`**: Balanced title (`text-wrap: balance`), max `65ch` prose description, optional right-hand action.
- **`Tabs`**: Single horizontal row with Framer Motion `layoutId` cyan underline and full ARIA `tablist`/`tab` roles.
- **`Accordion`**: Smooth `280ms` progressive disclosure panel.
- **`Drawer`**: Right/left slide-over overlay with `Escape` and backdrop close.
- **`Tooltip`**, **`Badge`**, **`Skeleton`**, **`EmptyState`**, **`PageTransition`**.
