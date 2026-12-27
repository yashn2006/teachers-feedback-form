import React, { useId } from 'react';
import { motion } from 'motion/react';
import { SPRING_GLIDE } from './motion';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  badge?: string | number;
  icon?: React.ReactNode;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
  size = 'md',
  tone = 'mist',
  className = '',
}: {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
  size?: 'sm' | 'md';
  tone?: 'mist' | 'white' | 'navy';
  className?: string;
}) {
  const groupId = useId();

  const trackClass =
    tone === 'navy'
      ? 'bg-white/10 text-white/75'
      : tone === 'white'
      ? 'bg-white text-[#0C1322]/65 shadow-[0_1px_2px_rgba(12,19,34,0.06)] ring-1 ring-[#0C1322]/[0.06]'
      : 'bg-[#E7E9E2] text-[#0C1322]/65';

  const thumbClass =
    tone === 'navy'
      ? 'bg-white text-[#0C1322] shadow-sm'
      : tone === 'white'
      ? 'bg-[#0B6E75] text-white shadow-sm'
      : 'bg-white text-[#0C1322] shadow-[0_2px_8px_-2px_rgba(12,19,34,0.14)] ring-1 ring-[#0C1322]/[0.05]';

  const activeTextClass = tone === 'white' ? 'text-white' : 'text-[#0C1322]';
  const inactiveTextClass =
    tone === 'navy'
      ? 'text-white/75 hover:text-white'
      : 'text-[#0C1322]/65 hover:text-[#0C1322]';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex items-center rounded-full p-1 gap-0.5 ${trackClass} ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
    >
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(opt.value)}
            className={`relative rounded-full font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center justify-center gap-1.5 ${
              fullWidth ? 'flex-1' : ''
            } ${
              size === 'sm'
                ? 'min-h-[38px] px-3.5 text-[13px]'
                : 'min-h-[42px] px-4 text-[14px]'
            } ${selected ? activeTextClass : inactiveTextClass}`}
          >
            {selected && (
              <motion.span
                layoutId={`seg-thumb-${groupId}`}
                transition={SPRING_GLIDE}
                className={`absolute inset-0 rounded-full ${thumbClass}`}
                aria-hidden="true"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {opt.icon}
              <span>{opt.label}</span>
              {opt.badge !== undefined && (
                <span
                  className={`tabular-nums text-[12px] ${
                    selected ? 'text-[#0B6E75] font-semibold' : 'opacity-65'
                  }`}
                >
                  {opt.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
