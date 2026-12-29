import React from 'react';
import { motion, type HTMLMotionProps } from 'motion/react';
import { Loader2 } from 'lucide-react';
import { PRESS_TAP, SPRING_SNAPPY } from './motion';

export type ButtonVariant = 'primary' | 'navy' | 'amber' | 'secondary' | 'ghost' | 'danger' | 'danger-subtle';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-[#0B6E75] text-white hover:bg-[#08565C] border border-[#08565C]/30 shadow-[0_1px_2px_rgba(12,19,34,0.12)]',
  navy: 'bg-[#0F172A] text-white hover:bg-[#1E293B] border border-[#0F172A] shadow-[0_1px_2px_rgba(12,19,34,0.14)]',
  amber: 'bg-[#D97706] text-white hover:bg-[#B45309] border border-[#B45309]/40 shadow-[0_1px_2px_rgba(12,19,34,0.12)]',
  secondary: 'bg-white text-[#0C1322] hover:bg-[#F3F4F0] border border-[#0C1322]/[0.13] shadow-[0_1px_2px_rgba(12,19,34,0.03)]',
  ghost: 'bg-transparent text-[#0C1322]/80 hover:text-[#0C1322] hover:bg-[#0C1322]/[0.055]',
  danger: 'bg-[#BE123C] text-white hover:bg-[#9F1239] border border-[#9F1239]/40 shadow-[0_1px_2px_rgba(12,19,34,0.12)]',
  'danger-subtle': 'bg-[#FFF1F2] text-[#9F1239] hover:bg-[#FFE4E6] border border-[#FECDD3]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[38px] px-3.5 py-1.5 text-[13px] rounded-[9px] gap-1.5',
  md: 'min-h-[42px] px-4 py-2 text-[13.5px] rounded-[10px] gap-2',
  lg: 'min-h-[46px] px-5 py-2.5 text-[14.5px] rounded-[11px] gap-2',
};

export interface ButtonProps extends Omit<HTMLMotionProps<'button'>, 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  loadingLabel?: string;
  fullWidth?: boolean;
  children?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    loadingLabel,
    fullWidth = false,
    disabled,
    className = '',
    children,
    type = 'button',
    ...rest
  },
  ref
) {
  const isDisabled = disabled || loading;
  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={isDisabled}
      whileTap={isDisabled ? undefined : PRESS_TAP}
      transition={SPRING_SNAPPY}
      className={`inline-flex items-center justify-center font-semibold whitespace-nowrap select-none transition-all cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {loading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
          <span>{loadingLabel ?? children}</span>
        </>
      ) : (
        children
      )}
    </motion.button>
  );
});
