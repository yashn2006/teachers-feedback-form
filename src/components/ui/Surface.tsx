import React from 'react';

export function Panel({
  children,
  className = '',
  tone = 'white',
}: {
  children: React.ReactNode;
  className?: string;
  tone?: 'white' | 'navy' | 'mist' | 'teal';
}) {
  const toneClass =
    tone === 'navy'
      ? 'obsidian-hero text-white'
      : tone === 'teal'
      ? 'bg-[#0B6E75] text-white border border-white/15'
      : tone === 'mist'
      ? 'bg-[#F1F5F9]/80 text-[#0F172A] border border-[#0F172A]/[0.07]'
      : 'bg-white text-[#0F172A] border border-[#0F172A]/[0.08]';

  return <div className={`rounded-[14px] ${toneClass} ${className}`}>{children}</div>;
}

export function GroupedList({
  title,
  action,
  children,
  className = '',
}: {
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      {(title || action) && (
        <div className="px-0.5 pb-2.5 flex items-center justify-between gap-3">
          {title && (
            <h2 className="font-heading text-[15px] font-semibold text-[#0F172A]">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      <div className="rounded-[14px] bg-white border border-[#0F172A]/[0.08] divide-y divide-[#0F172A]/[0.06] overflow-hidden">
        {children}
      </div>
    </section>
  );
}

export function GroupedRow({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`px-5 py-3.5 min-h-[56px] flex items-center gap-3.5 ${className}`}>{children}</div>;
}

const AVATAR_TONES = [
  'bg-[#0C1322] text-white',
  'bg-[#0B6E75] text-white',
  'bg-[#EEF2FF] text-[#4338CA] ring-1 ring-inset ring-[#C7D2FE]/80',
  'bg-[#FFFBEB] text-[#B45309] ring-1 ring-inset ring-[#FDE68A]/90',
  'bg-[#E6F4F5] text-[#08565C] ring-1 ring-inset ring-[#99DCE0]/75',
  'bg-[#ECFDF5] text-[#047857] ring-1 ring-inset ring-[#A7F3D0]/75',
];

function getInitials(name: string): string {
  const cleaned = name
    .replace(/^(?:dr|prof|professor|mr|mrs|ms|miss|shri|smt)\.?\s+/i, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function InitialsAvatar({
  name,
  size = 'md',
  tone,
  className = '',
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  tone?: 'navy' | 'teal' | 'amber' | 'indigo' | 'auto';
  className?: string;
}) {
  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-[11px]'
      : size === 'lg'
      ? 'w-12 h-12 text-[15px]'
      : size === 'xl'
      ? 'w-16 h-16 text-[20px]'
      : 'w-10 h-10 text-[13px]';

  const colorClass =
    tone === 'navy'
      ? 'bg-[#0C1322] text-white'
      : tone === 'teal'
      ? 'bg-[#0B6E75] text-white'
      : tone === 'amber'
      ? 'bg-[#D97706] text-white'
      : tone === 'indigo'
      ? 'bg-[#4338CA] text-white'
      : AVATAR_TONES[hashString(name) % AVATAR_TONES.length];

  return (
    <span
      aria-hidden="true"
      className={`rounded-full font-heading font-bold inline-flex items-center justify-center shrink-0 select-none ${sizeClass} ${colorClass} ${className}`}
    >
      {getInitials(name)}
    </span>
  );
}
