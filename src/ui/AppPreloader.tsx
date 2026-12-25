import { useEffect } from 'react';

const SESSION_KEY = 'netanatomy:boot-done-v1';

/**
 * Dismisses the initial HTML #boot-preloader immediately once React mounts
 * so users reach the interactive app without a second blocking splash screen.
 */
export function AppPreloader() {
  useEffect(() => {
    try {
      window.sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    const bootEl = document.getElementById('boot-preloader');
    if (bootEl) {
      bootEl.classList.add('is-done');
      const timer = window.setTimeout(() => {
        bootEl.remove();
      }, 220);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, []);

  return null;
}
