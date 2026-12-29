import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ArrowRight } from 'lucide-react';
import { api } from '../../services/api';
import { LoginShowcasePanel } from '../../components/LoginShowcasePanel';
import { Button, FloatingField } from '../../components/ui';
import type { AdminRole } from '../../types';

const staffHome: Record<AdminRole, string> = {
  admin: '/admin',
  hod: '/admin/analysis',
  teacher: '/teacher',
};

const STAFF_GUIDELINES = [
  'Administrators manage classes, attendance imports, and evaluation forms.',
  'Heads of Department review department-scoped faculty analysis.',
  'Teachers access only their own aggregated feedback report.',
  'Contact the IQAC office for account access or a password reset.',
];

export function AdminLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const expiredState = Boolean((location.state as { sessionExpired?: boolean } | null)?.sessionExpired);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    expiredState ? 'Your session ended. Please sign in again.' : null
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your institutional email and password.');
      return;
    }

    setLoading(true);
    try {
      const user = await api.adminLogin(email, password);
      navigate(staffHome[user.role], { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0C1322] lg:bg-[#F7F8F5] grid lg:grid-cols-2">
      <LoginShowcasePanel
        portalLabel="Staff portal"
        headline="Clarity for teaching, built on trust."
        accentPhrase="built on trust."
        accentTone="amber"
        summary="Run semester evaluation cycles, monitor real response rates, and review anonymous feedback insights across departments."
        points={STAFF_GUIDELINES}
      />

      <main
        id="main-content"
        className="flex flex-col justify-center bg-[#F7F8F5] max-lg:-mt-5 max-lg:rounded-t-[28px] max-lg:shadow-sheet px-6 py-8 sm:px-10 lg:px-16 lg:py-12 pb-safe"
      >
        <div className="w-full max-w-[420px] mx-auto lg:rounded-[24px] lg:bg-white lg:border lg:border-[#0C1322]/[0.07] lg:shadow-panel lg:p-9">
          <nav
            aria-label="Portal switcher"
            className="mb-7 grid grid-cols-2 rounded-[14px] bg-[#E7E9E2] p-1"
          >
            <Link
              to="/login"
              className="min-h-[40px] rounded-[10px] text-[13px] font-semibold text-[#0C1322]/65 hover:text-[#0C1322] flex items-center justify-center transition-colors"
            >
              Student
            </Link>
            <span
              aria-current="page"
              className="min-h-[40px] rounded-[10px] bg-white text-[13px] font-semibold text-[#0C1322] shadow-[0_2px_6px_-2px_rgba(12,19,34,0.12)] ring-1 ring-[#0C1322]/[0.05] flex items-center justify-center"
            >
              Staff
            </span>
          </nav>

          <div className="mb-7">
            <h2
              id="admin-login-heading"
              className="font-heading text-[28px] sm:text-[32px] font-bold text-[#0C1322] leading-tight"
            >
              Staff sign in
            </h2>
            <p className="text-[14px] text-[#0C1322]/62 mt-2 leading-relaxed">
              For administrators, Heads of Department, and teachers.
            </p>
          </div>

          <AnimatePresence initial={false}>
            {error && (
              <motion.div
                role="alert"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mb-5 rounded-[14px] bg-[#FFF1F2] px-4 py-3 text-[#BE123C] text-[14px] flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#BE123C]" aria-hidden="true" />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <FloatingField
              id="admin-email"
              type="email"
              label="Institutional email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
            />

            <FloatingField
              id="admin-password"
              type="password"
              label="Password"
              autoComplete="current-password"
              allowPasswordToggle
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
            />

            <div className="pt-2">
              <Button
                type="submit"
                variant="navy"
                size="lg"
                fullWidth
                loading={loading}
                loadingLabel="Signing in…"
              >
                <span>Sign in</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Button>
            </div>
          </form>

          <p className="mt-8 pt-5 border-t border-[#0C1322]/[0.08] text-[13px] text-[#0C1322]/55 leading-relaxed">
            Need help accessing your staff account? Contact the IQAC office for a temporary password reset.
          </p>
        </div>
      </main>
    </div>
  );
}
