import { GraduationCap, ShieldCheck } from 'lucide-react';

const EVALUATION_DIMENSIONS = [
  { label: 'Clarity & communication', filled: 5, activeColor: 'bg-[#14B8A6]', dotColor: 'text-[#5EEAD4]' },
  { label: 'Subject mastery', filled: 5, activeColor: 'bg-[#10B981]', dotColor: 'text-[#6EE7B7]' },
  { label: 'Classroom engagement', filled: 4, activeColor: 'bg-[#6366F1]', dotColor: 'text-[#A5B4FC]' },
  { label: 'Assessment & availability', filled: 4, activeColor: 'bg-[#F59E0B]', dotColor: 'text-[#FCD34D]' },
];

export function LoginShowcasePanel({
  headline,
  accentPhrase,
  summary,
  points,
  portalLabel,
  accentTone = 'teal',
}: {
  headline: string;
  accentPhrase?: string;
  summary: string;
  points: string[];
  portalLabel: string;
  accentTone?: 'teal' | 'amber';
}) {
  const headlineParts =
    accentPhrase && headline.includes(accentPhrase)
      ? headline.split(accentPhrase)
      : null;

  const accentTextClass =
    accentTone === 'amber' ? 'text-[#FCD34D]' : 'text-[#5EEAD4]';
  const bulletColorClass =
    accentTone === 'amber' ? 'bg-[#F59E0B]' : 'bg-[#14B8A6]';

  return (
    <section
      aria-label="SIES Teacher Evaluation overview"
      className="relative bg-[#0C1322] text-white px-6 pt-8 pb-12 lg:px-14 lg:py-14 flex flex-col justify-between overflow-hidden"
    >
      {/* Dual architectural ambient wash — teal + warm amber */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -right-32 w-[460px] h-[460px] rounded-full bg-[radial-gradient(circle,rgba(20,184,166,0.24),transparent_66%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-36 -left-24 w-[420px] h-[420px] rounded-full bg-[radial-gradient(circle,rgba(245,158,11,0.16),transparent_66%)]"
      />

      {/* Brand identity */}
      <div className="relative z-10 flex items-center gap-3">
        <span
          className={`w-10 h-10 rounded-[12px] text-white flex items-center justify-center shrink-0 ${
            accentTone === 'amber'
              ? 'bg-[#D97706] shadow-[0_10px_24px_-8px_rgba(217,119,6,0.8)]'
              : 'bg-[#0B6E75] shadow-[0_10px_24px_-8px_rgba(20,184,166,0.7)]'
          }`}
          aria-hidden="true"
        >
          <GraduationCap className="w-5 h-5" />
        </span>
        <div>
          <p className="font-heading text-[16px] font-bold text-white leading-tight tracking-[-0.015em]">
            SIES Evaluation
          </p>
          <p className={`text-[12px] font-medium leading-tight mt-0.5 ${accentTextClass}`}>
            {portalLabel}
          </p>
        </div>
      </div>

      {/* Editorial headline + semantic rubric preview */}
      <div className="relative z-10 mt-10 lg:mt-0 max-w-[460px] space-y-7">
        <div>
          <h1 className="font-heading text-[30px] sm:text-[36px] lg:text-[44px] font-bold text-white leading-[1.06] tracking-[-0.03em]">
            {headlineParts ? (
              <>
                {headlineParts[0]}
                <span className={accentTextClass}>{accentPhrase}</span>
                {headlineParts[1]}
              </>
            ) : (
              headline
            )}
          </h1>
          <p className="text-[15px] text-white/70 mt-4 leading-relaxed">{summary}</p>
        </div>

        {/* Clean hairline evaluation rubric preview with semantic color dots */}
        <div
          aria-hidden="true"
          className="hidden lg:block rounded-[20px] bg-white/[0.045] border border-white/[0.09] p-5 space-y-3.5 backdrop-blur-sm"
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-white/55 pb-2.5 border-b border-white/[0.08]">
            <span>Standard rubric dimensions</span>
            <span className="tabular-nums text-[#5EEAD4]">1–5 rating scale</span>
          </div>
          {EVALUATION_DIMENSIONS.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-4">
              <span className="text-[13px] font-medium text-white/88 truncate">{row.label}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                {[1, 2, 3, 4, 5].map((dot) => (
                  <span
                    key={dot}
                    className={`w-2.5 h-2.5 rounded-full ${
                      dot <= row.filled ? row.activeColor : 'bg-white/14'
                    }`}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>

        <ul className="hidden lg:block space-y-2.5 text-[13px] text-white/70">
          {points.map((point) => (
            <li key={point} className="flex items-start gap-2.5 leading-snug">
              <span
                className={`w-1.5 h-1.5 rounded-full ${bulletColorClass} mt-[6px] shrink-0`}
                aria-hidden="true"
              />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Institutional confidentiality footer */}
      <div className="relative z-10 hidden lg:flex items-center gap-2 text-[12px] text-white/55 mt-8">
        <ShieldCheck className={`w-4 h-4 shrink-0 ${accentTextClass}`} aria-hidden="true" />
        <span>SIES College · Confidential semester evaluation portal</span>
      </div>
    </section>
  );
}
