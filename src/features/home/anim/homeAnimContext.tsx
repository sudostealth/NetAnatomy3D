import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { animate, useMotionReduced } from '../../../anim';
import { useAppStore } from '../../../store/useAppStore';
import {
  isFinePointerDevice,
  recordScrollSample,
  setGlobalCursorMode,
  type CursorMode,
} from './homeAnimBus';

interface HomeAnimContextValue {
  reducedMotion: boolean;
  lowQuality: boolean;
  disableRichMotion: boolean;
  isTouchDevice: boolean;
  isMobileViewport: boolean;
  lowFpsMobile: boolean;
  setCursorMode: (mode: CursorMode) => void;
  scrollToSection: (sectionId: string) => void;
}

const HomeAnimContext = createContext<HomeAnimContextValue>({
  reducedMotion: false,
  lowQuality: false,
  disableRichMotion: false,
  isTouchDevice: false,
  isMobileViewport: false,
  lowFpsMobile: false,
  setCursorMode: () => {},
  scrollToSection: () => {},
});

export function useHomeAnim() {
  return useContext(HomeAnimContext);
}

/**
 * Anime.js v4/v5 motion context for the Home page (replaces Lenis + framer-motion).
 * Uses native scroll + Anime.js onScroll/animate for smooth, conflict-free scrolling.
 */
export function HomeAnimProvider({ children }: { children: ReactNode }) {
  const reducedMotion = useMotionReduced();
  const qualityMode = useAppStore((s) => s.qualityMode);
  const lowQuality = qualityMode === 'low';
  const disableRichMotion = reducedMotion || lowQuality;

  const [isFinePointer, setIsFinePointer] = useState<boolean>(() => isFinePointerDevice());
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [lowFpsMobile, setLowFpsMobile] = useState(false);

  useEffect(() => {
    const updateEnv = () => {
      setIsFinePointer(isFinePointerDevice());
      setIsMobileViewport(window.innerWidth < 768);
    };
    updateEnv();
    window.addEventListener('resize', updateEnv, { passive: true });
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)');
    mq.addEventListener('change', updateEnv);
    return () => {
      window.removeEventListener('resize', updateEnv);
      mq.removeEventListener('change', updateEnv);
    };
  }, []);

  useEffect(() => {
    if (disableRichMotion) return;
    const onScroll = () => recordScrollSample(window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [disableRichMotion]);

  useEffect(() => {
    if (!isMobileViewport || disableRichMotion) {
      setLowFpsMobile(false);
      return;
    }
    let frames = 0;
    let rafId = 0;
    const start = performance.now();
    const step = (now: number) => {
      frames += 1;
      const elapsed = now - start;
      if (elapsed >= 900) {
        if ((frames / elapsed) * 1000 < 40) setLowFpsMobile(true);
        return;
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isMobileViewport, disableRichMotion]);

  const setCursorMode = useCallback((mode: CursorMode) => {
    setGlobalCursorMode(mode);
  }, []);

  const scrollToSection = useCallback(
    (sectionId: string) => {
      const target = document.getElementById(sectionId);
      if (!target) return;
      const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 72);
      if (disableRichMotion) {
        window.scrollTo({ top, behavior: 'auto' });
        return;
      }
      const proxy = { y: window.scrollY };
      animate(proxy, {
        y: top,
        duration: 720,
        ease: 'inOut(3)',
        onUpdate: () => {
          window.scrollTo({ top: proxy.y, behavior: 'instant' as ScrollBehavior });
        },
      });
    },
    [disableRichMotion],
  );

  useEffect(() => {
    return () => setGlobalCursorMode('default');
  }, []);

  const value = useMemo<HomeAnimContextValue>(
    () => ({
      reducedMotion,
      lowQuality,
      disableRichMotion,
      isTouchDevice: !isFinePointer,
      isMobileViewport,
      lowFpsMobile,
      setCursorMode,
      scrollToSection,
    }),
    [
      reducedMotion,
      lowQuality,
      disableRichMotion,
      isFinePointer,
      isMobileViewport,
      lowFpsMobile,
      setCursorMode,
      scrollToSection,
    ],
  );

  return <HomeAnimContext.Provider value={value}>{children}</HomeAnimContext.Provider>;
}
