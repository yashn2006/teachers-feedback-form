import React from 'react';
import { AlertCircle, CheckCircle2, Clock, Inbox, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import type { FeedbackState, FormAvailability } from '../types';
import { Button, Panel, StatusPill } from './ui';

export function LoadingState({
  label = 'Loading data...',
  rows = 4,
}: {
  label?: string;
  rows?: number;
}) {
  return (
    <Panel className="p-6 sm:p-7 space-y-5" aria-busy="true">
      <div role="status" aria-live="polite" className="flex items-center gap-3">
        <span className="h-4 w-4 rounded-full border-2 border-[#0B6E75]/25 border-t-[#0B6E75] animate-spin shrink-0" aria-hidden="true" />
        <p className="text-[14px] font-medium text-[#0C1322]/75">{label}</p>
      </div>
      {rows > 0 && (
        <div className="space-y-3" aria-hidden="true">
          {Array.from({ length: rows }).map((_, idx) => (
            <div
              key={idx}
              className="h-12 rounded-[14px] skeleton-shimmer"
              style={{ opacity: 1 - idx * 0.12 }}
            />
          ))}
        </div>
      )}
    </Panel>
  );
}

export function ErrorState({
  title = 'Unable to load records',
  message,
  onRetry,
  headingLevel = 3,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <div
      role="alert"
      className="rounded-[20px] bg-[#FFF1F2] border border-[#FECDD3]/80 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
    >
      <div className="flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-[12px] bg-white text-[#BE123C] ring-1 ring-[#FECDD3] flex items-center justify-center shrink-0">
          <AlertCircle className="w-5 h-5" aria-hidden="true" />
        </div>
        <div>
          <Heading className="font-heading text-[18px] font-bold text-[#9F1239]">{title}</Heading>
          <p className="text-[14px] text-[#BE123C]/88 mt-1 leading-relaxed">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="navy" onClick={onRetry} className="shrink-0">
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          <span>Retry</span>
        </Button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
  headingLevel = 3,
  icon,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  headingLevel?: 2 | 3;
  icon?: React.ReactNode;
}) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <Panel className="p-9 sm:p-12 text-center flex flex-col items-center justify-center">
      <div className="h-14 w-14 rounded-[16px] bg-[#E6F4F5] ring-1 ring-inset ring-[#99DCE0]/65 flex items-center justify-center mb-4 text-[#0B6E75]">
        {icon ?? <Inbox className="w-6 h-6" aria-hidden="true" />}
      </div>
      <Heading className="font-heading text-[20px] font-bold text-[#0C1322]">{title}</Heading>
      <p className="text-[14px] text-[#0C1322]/62 mt-1.5 max-w-md leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <Button variant="primary" onClick={onAction} className="mt-6">
          {actionLabel}
        </Button>
      )}
    </Panel>
  );
}

export function FeedbackStateBadge({
  state,
}: {
  state: FeedbackState | FormAvailability;
}) {
  switch (state) {
    case 'open':
      return (
        <StatusPill tone="emerald" icon={<CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}>
          Open
        </StatusPill>
      );
    case 'not_eligible':
      return (
        <StatusPill tone="rose" icon={<ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />}>
          Not eligible
        </StatusPill>
      );
    case 'submitted':
      return (
        <StatusPill tone="teal" icon={<CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}>
          Submitted
        </StatusPill>
      );
    case 'closed':
    case 'expired':
      return (
        <StatusPill tone="neutral" icon={<Lock className="w-3.5 h-3.5" aria-hidden="true" />}>
          {state === 'expired' ? 'Expired' : 'Closed'}
        </StatusPill>
      );
    case 'draft':
      return (
        <StatusPill tone="indigo" icon={<Clock className="w-3.5 h-3.5" aria-hidden="true" />}>
          Draft
        </StatusPill>
      );
    default:
      return (
        <StatusPill tone="amber" icon={<Clock className="w-3.5 h-3.5" aria-hidden="true" />}>
          Scheduled
        </StatusPill>
      );
  }
}
