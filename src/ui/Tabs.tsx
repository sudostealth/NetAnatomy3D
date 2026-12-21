import { useEffect, useRef, type ReactNode } from 'react';
import { animate, ANIME_EASES, useMotionReduced } from '../anim';

export interface TabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
}

export interface TabsProps<T extends string = string> {
  items: ReadonlyArray<TabItem<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  layoutId?: string;
  className?: string;
  compact?: boolean;
}

export function Tabs<T extends string = string>({
  items,
  value,
  onChange,
  ariaLabel,
  className = '',
  compact = false,
}: TabsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const mountedRef = useRef(false);
  const reduced = useMotionReduced();

  useEffect(() => {
    const list = listRef.current;
    const indicator = indicatorRef.current;
    if (!list || !indicator) return;

    const activeBtn = list.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    if (!activeBtn) {
      indicator.style.opacity = '0';
      return;
    }

    const x = activeBtn.offsetLeft + 4;
    const w = Math.max(8, activeBtn.offsetWidth - 8);

    const scaleX = Math.max(0.01, w / 100);
    if (reduced || !mountedRef.current) {
      mountedRef.current = true;
      indicator.style.opacity = '1';
      indicator.style.transform = `translateX(${x}px) scaleX(${scaleX})`;
      return;
    }

    const anim = animate(indicator, {
      translateX: x,
      scaleX,
      opacity: 1,
      duration: 320,
      ease: ANIME_EASES.springSnap,
    });

    return () => {
      anim.pause();
    };
  }, [value, items.length, reduced]);

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`relative flex items-center gap-1 overflow-x-auto border-b border-white/[0.06] ${className}`}
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        style={{ opacity: 0, width: '100px', transformOrigin: 'left center' }}
        className="pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-[#22D3EE] will-change-transform"
      />
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`relative inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-[220ms] ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5EEAD4] ${
              compact ? 'px-3 py-2 text-[14px]' : 'px-4 py-2.5 text-[15px]'
            } ${
              active
                ? 'font-semibold text-[#5EEAD4]'
                : 'font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span
                data-readout
                className="font-mono text-[13px] text-[var(--text-muted)] tabular-nums"
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
