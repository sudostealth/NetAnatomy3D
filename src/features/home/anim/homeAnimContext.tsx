import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import Lenis from 'lenis';
import { useReducedMotion } from 'framer-motion';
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

export function HomeAnimProvider({ children }: { children: ReactNode }) {
  const prefersReduced = Boolean(useReducedMotion());
  const qualityMode = useAppStore((s) => s.qualityMode);
  const lowQuality = qualityMode === 'low';
  const disableRichMotion = prefersReduced || lowQuality;

  const [isFinePointer, setIsFinePointer] = useState<boolean>(() => isFinePointerDevice());
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [lowFpsMobile, setLowFpsMobile] = useState(false);
  const lenisRef = useRef<Lenis | null>(null);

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

  // Track scroll velocity for ambient backdrop pulse acceleration
  useEffect(() => {
    if (disableRichMotion) return;
    const onScroll = () => recordScrollSample(window.scrollY);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [disableRichMotion]);

  // Brief FPS sample on mobile (<768px) to degrade pinned scroll story if FPS < 40
  useEffect(() => {
    if (!isMobileViewport || disableRichMotion) {
      setLowFpsMobile(false);
      return;
    }
    let frames = 0;
    let rafId = 0;
    const start = performance.now();
    const sampleDurationMs = 900;

    const step = (now: number) => {
      frames += 1;
      const elapsed = now - start;
      if (elapsed >= sampleDurationMs) {
        const fps = (frames / elapsed) * 1000;
        if (fps < 40) {
          setLowFpsMobile(true);
        }
        return;
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isMobileViewport, disableRichMotion]);

  // Lenis smooth scroll (lerp: 0.1) on Home desktop when motion is allowed
  useEffect(() => {
    const isTouch = !isFinePointer;
    if (disableRichMotion || isTouch) {
      if (lenisRef.current) {
        lenisRef.current.destroy();
        lenisRef.current = null;
      }
      return;
    }

    const lenis = new Lenis({
      lerp: 0.1,
      smoothWheel: true,
      syncTouch: false,
      touchMultiplier: 1,
    });
    lenisRef.current = lenis;

    let rafId = 0;
    let active = true;

    const raf = (time: number) => {
      if (!active) return;
      if (!document.hidden) {
        lenis.raf(time);
      }
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [disableRichMotion, isFinePointer]);

  const setCursorMode = useCallback((mode: CursorMode) => {
    setGlobalCursorMode(mode);
  }, []);

  const scrollToSection = useCallback(
    (sectionId: string) => {
      const target = document.getElementById(sectionId);
      if (!target) return;
      const offset = -72;
      if (lenisRef.current && !disableRichMotion) {
        lenisRef.current.scrollTo(target, { offset, duration: 0.85 });
      } else {
        const top = target.getBoundingClientRect().top + window.scrollY + offset;
        window.scrollTo({
          top: Math.max(0, top),
          behavior: disableRichMotion ? 'auto' : 'smooth',
        });
      }
    },
    [disableRichMotion],
  );

  // Reset global cursor mode when leaving Home
  useEffect(() => {
    return () => {
      setGlobalCursorMode('default');
    };
  }, []);

  const value = useMemo<HomeAnimContextValue>(
    () => ({
      reducedMotion: prefersReduced,
      lowQuality,
      disableRichMotion,
      isTouchDevice: !isFinePointer,
      isMobileViewport,
      lowFpsMobile,
      setCursorMode,
      scrollToSection,
    }),
    [
      prefersReduced,
      lowQuality,
      disableRichMotion,
      isFinePointer,
      isMobileViewport,
      lowFpsMobile,
      setCursorMode,
      scrollToSection,
    ],
  );

  return (
    <HomeAnimContext.Provider value={value}>
      {children}
    </HomeAnimContext.Provider>
  );
}
