import React from 'react';

export function LargePageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  leading,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
  leading?: React.ReactNode;
}) {
  return (
    <header className="mb-5 sm:mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
      <div className="min-w-0">
        {leading && <div className="mb-2">{leading}</div>}
        {eyebrow && (
          <p className="text-[12px] font-semibold text-[#0B6E75] mb-1">
            {eyebrow}
          </p>
        )}
        <h1 className="font-heading text-[28px] sm:text-[34px] font-bold text-[#0F172A] leading-[1.08] tracking-[-0.026em]">
          {title}
        </h1>
        {subtitle && (
          <p className="text-[14px] text-[#475569] mt-1.5 max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>
      )}
    </header>
  );
}
