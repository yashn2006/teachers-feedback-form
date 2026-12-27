import React from 'react';
import type { ClassLevel } from '../../types';

export const YEAR_LEVEL_ORDER: ClassLevel[] = ['FY', 'SY', 'TY', 'PG-I', 'PG-II'];

export const SEMESTER_OPTIONS = [
  'Semester I',
  'Semester II',
  'Semester III',
  'Semester IV',
  'Semester V',
  'Semester VI',
] as const;

export interface YearLevelVisualStyle {
  softBg: string;
  softText: string;
  softRing: string;
  solidBg: string;
  solidText: string;
  label: string;
}

const YEAR_STYLES: Record<ClassLevel, YearLevelVisualStyle> = {
  FY: {
    softBg: 'bg-[#E6F4F5]',
    softText: 'text-[#08565C]',
    softRing: 'ring-[#7DD3D8]/80',
    solidBg: 'bg-[#0B6E75]',
    solidText: 'text-white',
    label: 'First Year',
  },
  SY: {
    softBg: 'bg-[#EEF2FF]',
    softText: 'text-[#3730A3]',
    softRing: 'ring-[#A5B4FC]/85',
    solidBg: 'bg-[#4338CA]',
    solidText: 'text-white',
    label: 'Second Year',
  },
  TY: {
    softBg: 'bg-[#FFFBEB]',
    softText: 'text-[#92400E]',
    softRing: 'ring-[#F59E0B]/55',
    solidBg: 'bg-[#D97706]',
    solidText: 'text-white',
    label: 'Third Year',
  },
  'PG-I': {
    softBg: 'bg-[#F1F5F9]',
    softText: 'text-[#334155]',
    softRing: 'ring-[#CBD5E1]',
    solidBg: 'bg-[#334155]',
    solidText: 'text-white',
    label: 'PG Part I',
  },
  'PG-II': {
    softBg: 'bg-[#F1F5F9]',
    softText: 'text-[#334155]',
    softRing: 'ring-[#CBD5E1]',
    solidBg: 'bg-[#1E293B]',
    solidText: 'text-white',
    label: 'PG Part II',
  },
};

export function getYearLevelStyle(level?: string | null): YearLevelVisualStyle {
  if (level && level in YEAR_STYLES) {
    return YEAR_STYLES[level as ClassLevel];
  }
  return YEAR_STYLES.FY;
}

export function sortClassLevels(levels: Iterable<ClassLevel>): ClassLevel[] {
  const rank = new Map(YEAR_LEVEL_ORDER.map((lvl, idx) => [lvl, idx]));
  return Array.from(new Set(levels)).sort((a, b) => (rank.get(a) ?? 99) - (rank.get(b) ?? 99));
}

export function YearBadge({
  level,
  size = 'sm',
  variant = 'soft',
  className = '',
}: {
  level: ClassLevel | string;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'soft' | 'solid';
  className?: string;
}) {
  const style = getYearLevelStyle(level);
  const sizeClass =
    size === 'xs'
      ? 'px-1.5 py-0.5 text-[10px] rounded-[6px] tracking-[0.04em]'
      : size === 'md'
      ? 'px-2.5 py-1 text-[12px] rounded-[9px] tracking-[0.04em]'
      : 'px-2 py-0.5 text-[11px] rounded-[7px] tracking-[0.04em]';

  const toneClass =
    variant === 'solid'
      ? `${style.solidBg} ${style.solidText} shadow-[0_1px_2px_rgba(12,19,34,0.16)]`
      : `${style.softBg} ${style.softText} ring-1 ring-inset ${style.softRing}`;

  return (
    <span
      title={style.label}
      className={`inline-flex items-center justify-center font-heading font-extrabold uppercase leading-none whitespace-nowrap shrink-0 tabular-nums ${sizeClass} ${toneClass} ${className}`}
    >
      {level}
    </span>
  );
}
