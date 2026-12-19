import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Cable } from 'lucide-react';
import { subscribeCursorMode, type CursorMode } from './homeAnimBus';
import { useHomeAnim } from './homeAnimContext';

/**
 * Calm custom cursor ring for desktop fine-pointer devices only.
 * - Default: subtle thin cyan ring
 * - Over button: snaps into an RJ45-style "port" square
 * - Over 3D device: shows plug icon
 * - Over link: shows diagonal arrow icon
 * - Never obscures text inputs (auto-hides on input/textarea/select).
 */
export function CustomCursor() {
  const { disableRichMotion, isTouchDevice } = useHomeAnim();
  const ringRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<CursorMode>('default');
  const [onInput, setOnInput] = useState(false);

  const disabled = disableRichMotion || isTouchDevice;

  useEffect(() => {
    if (disabled) return;

    const unsubMode = subscribeCursorMode((next) => setMode(next));

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let rafId = 0;
    let externalMode: CursorMode | null = null;

    const unsubExternal = subscribeCursorMode((next) => {
      externalMode = next === 'device' ? 'device' : null;
      if (externalMode) {
        setMode('device');
      }
    });

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      targetX = e.clientX;
      targetY = e.clientY;
      setVisible(true);

      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      if (!el) return;

      const isTextControl = Boolean(
        el.closest('input, textarea, select, [contenteditable="true"]'),
      );
      setOnInput(isTextControl);
      if (isTextControl) return;

      if (externalMode === 'device') {
        setMode('device');
        return;
      }

      if (el.closest('button, [role="button"], [data-cursor="button"]')) {
        setMode('button');
      } else if (el.closest('a[href], [data-cursor="link"]')) {
        setMode('link');
      } else {
        setMode('default');
      }
    };

    const onLeave = () => setVisible(false);

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);

    const tick = () => {
      currentX += (targetX - currentX) * 0.22;
      currentY += (targetY - currentY) * 0.22;
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${currentX}px, ${currentY}px, 0) translate(-50%, -50%)`;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      unsubMode();
      unsubExternal();
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, [disabled]);

  if (disabled) return null;

  const isVisible = visible && !onInput;

  const shapeClass =
    mode === 'button'
      ? 'h-9 w-9 rounded-[8px] border-[#22D3EE] bg-[#22D3EE]/10'
      : mode === 'device'
        ? 'h-10 w-10 rounded-full border-[#22D3EE] bg-[#0B0F17]/80'
        : mode === 'link'
          ? 'h-9 w-9 rounded-full border-[#A78BFA]/85 bg-[#A78BFA]/12'
          : 'h-6 w-6 rounded-full border-[#22D3EE]/55 bg-transparent';

  return (
    <div
      ref={ringRef}
      aria-hidden="true"
      data-testid="custom-cursor"
      data-mode={mode}
      className={`pointer-events-none fixed top-0 left-0 z-[70] flex items-center justify-center border transition-[width,height,border-radius,background-color,border-color,opacity] duration-150 ease-out ${shapeClass} ${
        isVisible ? 'opacity-100' : 'opacity-0'
      }`}
      style={{ willChange: isVisible ? 'transform' : 'auto' }}
    >
      {mode === 'button' && (
        <span className="block h-2.5 w-4 rounded-[2px] border border-[#22D3EE]/80" />
      )}
      {mode === 'device' && <Cable className="h-4 w-4 text-[#22D3EE]" />}
      {mode === 'link' && <ArrowUpRight className="h-4 w-4 text-[#A78BFA]" />}
    </div>
  );
}
