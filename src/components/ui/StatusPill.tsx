import React from 'react';

export type StatusTone =
  | 'green'
  | 'emerald'
  | 'red'
  | 'rose'
  | 'amber'
  | 'indigo'
  | 'purple'
  | 'teal'
  | 'navy'
  | 'neutral';

const TONE_CLASSES: Record<StatusTone, string> = {
  green: 'bg-[#ECFDF5] text-[#047857]',
  emerald: 'bg-[#ECFDF5] text-[#047857]',
  red: 'bg-[#FFF1F2] text-[#BE123C]',
  rose: 'bg-[#FFF1F2] text-[#BE123C]',
  amber: 'bg-[#FFFBEB] text-[#B45309]',
  indigo: 'bg-[#EEF2FF] text-[#4338CA]',
  purple: 'bg-[#EEF2FF] text-[#4338CA]',
  teal: 'bg-[#E6F4F5] text-[#08565C]',
  navy: 'bg-[#0F172A] text-white',
  neutral: 'bg-[#F1F5F9] text-[#475569]',
};

export function StatusPill({
  tone = 'neutral',
  icon,
  children,
  className = '',
}: {
  tone?: StatusTone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[5px] px-1.5 py-[2px] text-[11px] font-semibold leading-tight whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {icon}
      <span>{children}</span>
    </span>
  );
}
