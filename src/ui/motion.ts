import type { Transition, Variants } from 'framer-motion';

/**
 * Central Calm Motion System for NetAnatomy 3D.
 * - Soft, purposeful transitions (200–350ms, ease-out)
 * - Scroll reveals trigger once only (never repeatedly)
 * - Zero infinite animations here (ambient background & live status dots only)
 * - Respects <MotionConfig reducedMotion="user"> globally
 */

export const CALM_EASE = [0.22, 1, 0.36, 1] as const;

export const DURATION = {
  page: 0.2,
  fast: 0.25,
  base: 0.35,
} as const;

export const STAGGER_STEP = 0.06; // 60ms

export const VIEWPORT_ONCE = {
  once: true,
  amount: 0.15,
} as const;

export const HOVER_LIFT_SHADOW =
  '0 10px 28px -12px rgba(2, 6, 23, 0.85), 0 18px 44px -18px rgba(34, 211, 238, 0.14)';

/** Page route transition: calm 200ms fade */
export const pageTransition: {
  initial: { opacity: number };
  animate: { opacity: number };
  exit: { opacity: number };
  transition: Transition;
} = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: DURATION.page, ease: CALM_EASE },
};

/** fadeUp preset: y 12 -> 0, 350ms */
export const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  whileInView: { opacity: 1, y: 0 },
  viewport: VIEWPORT_ONCE,
  transition: { duration: DURATION.base, ease: CALM_EASE } satisfies Transition,
};

export const fadeUpVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: (index: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: DURATION.base,
      delay: index * STAGGER_STEP,
      ease: CALM_EASE,
    },
  }),
};

/** stagger preset: 60ms interval between children */
export const stagger: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: STAGGER_STEP,
    },
  },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: DURATION.base,
      ease: CALM_EASE,
    },
  },
};

/** scaleIn preset: 0.98 -> 1, 250ms */
export const scaleIn = {
  initial: { opacity: 0, scale: 0.98 },
  animate: { opacity: 1, scale: 1 },
  transition: { duration: DURATION.fast, ease: CALM_EASE } satisfies Transition,
};

export const scaleInVariants: Variants = {
  hidden: { opacity: 0, scale: 0.98 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: {
      duration: DURATION.fast,
      ease: CALM_EASE,
    },
  },
};

/** hoverLift preset: translateY -2px, shadow grows */
export const hoverLift = {
  y: -2,
  boxShadow: HOVER_LIFT_SHADOW,
  transition: { duration: 0.22, ease: CALM_EASE } satisfies Transition,
};

/** Button tap preset: gentle press scale 0.98 */
export const buttonTap = {
  scale: 0.98,
  transition: { duration: 0.12, ease: CALM_EASE } satisfies Transition,
};

/** Standard calm transition for UI primitives (Tabs, Accordion, Drawer) */
export const calmTransition: Transition = {
  duration: DURATION.fast,
  ease: CALM_EASE,
};
