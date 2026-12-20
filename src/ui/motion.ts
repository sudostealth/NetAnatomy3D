/**
 * Legacy compatibility motion tokens backed by Anime.js constants.
 * Zero dependency on framer-motion. Prefer importing directly from `/src/anim`.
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

export const pageTransition = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: DURATION.page, ease: CALM_EASE },
} as const;

export const fadeUp = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  whileInView: { opacity: 1, y: 0 },
  viewport: VIEWPORT_ONCE,
  transition: { duration: DURATION.base, ease: CALM_EASE },
} as const;

export const fadeUpVariants = {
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

export const stagger = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: STAGGER_STEP,
    },
  },
} as const;

export const staggerItem = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: DURATION.base,
      ease: CALM_EASE,
    },
  },
} as const;

export const scaleIn = {
  initial: { opacity: 0, scale: 0.98 },
  animate: { opacity: 1, scale: 1 },
  transition: { duration: DURATION.fast, ease: CALM_EASE },
} as const;

export const scaleInVariants = {
  hidden: { opacity: 0, scale: 0.98 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: {
      duration: DURATION.fast,
      ease: CALM_EASE,
    },
  },
} as const;

export const hoverLift = {
  y: -2,
  boxShadow: HOVER_LIFT_SHADOW,
  transition: { duration: 0.22, ease: CALM_EASE },
} as const;

export const buttonTap = {
  scale: 0.98,
  transition: { duration: 0.12, ease: CALM_EASE },
} as const;

export const calmTransition = {
  duration: DURATION.fast,
  ease: CALM_EASE,
} as const;
