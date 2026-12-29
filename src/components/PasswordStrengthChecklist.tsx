import { Check, Circle } from 'lucide-react';

export function PasswordStrengthChecklist({
  password,
  confirmPassword,
}: {
  password: string;
  confirmPassword: string;
}) {
  const checks = [
    { label: 'At least 8 characters', met: password.length >= 8 },
    { label: 'Contains letters & numbers', met: /[A-Za-z]/.test(password) && /\d/.test(password) },
    { label: 'Passwords match', met: confirmPassword.length > 0 && password === confirmPassword },
  ];
  const score =
    (password.length >= 8 ? 1 : 0) +
    (/[A-Za-z]/.test(password) && /\d/.test(password) ? 1 : 0) +
    (password.length >= 12 || /[^A-Za-z0-9]/.test(password) ? 1 : 0);

  const barColor =
    score >= 3 ? 'bg-[#047857]' : score === 2 ? 'bg-[#0B6E75]' : 'bg-[#D97706]';

  return (
    <div className="rounded-[14px] bg-[#F7F8F5] border border-[#0C1322]/[0.06] p-3.5 space-y-2.5">
      <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
        {[1, 2, 3].map((step) => (
          <span
            key={step}
            className={`h-1.5 rounded-full transition-colors ${
              password.length > 0 && step <= score ? barColor : 'bg-[#0C1322]/10'
            }`}
          />
        ))}
      </div>
      <ul className="space-y-1.5">
        {checks.map((check) => (
          <li
            key={check.label}
            className={`flex items-center gap-2 text-[12px] font-medium transition-colors ${
              check.met ? 'text-[#047857]' : 'text-[#0C1322]/55'
            }`}
          >
            {check.met ? (
              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Circle className="w-3 h-3 shrink-0 text-[#0C1322]/30" aria-hidden="true" />
            )}
            <span>{check.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
