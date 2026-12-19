import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { calmTransition } from './motion';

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
  layoutId = 'calm-tabs-underline',
  className = '',
  compact = false,
}: TabsProps<T>) {

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex items-center gap-1 overflow-x-auto border-b border-white/[0.06] ${className}`}
    >
      {items.map((item) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`relative inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-[250ms] ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE] ${
              compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'
            } font-medium ${
              active ? 'text-[#22D3EE]' : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {item.badge}
              </span>
            )}
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={calmTransition}
                className="absolute inset-x-1 bottom-0 h-[2px] rounded-full bg-[#22D3EE]"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
