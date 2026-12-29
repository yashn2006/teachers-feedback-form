import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ChevronDown, ChevronLeft, GraduationCap, KeyRound, LogOut } from 'lucide-react';
import { api } from '../services/api';
import type { StudentRecord } from '../types';
import { Button, DrawnCheckmark, FloatingField, InitialsAvatar, Sheet, SPRING_SNAPPY } from './ui';

export function StudentHeader({
  student,
  onLogout,
  backToDashboard = false,
}: {
  student?: Omit<StudentRecord, 'password'> | null;
  onLogout?: () => void;
  backToDashboard?: boolean;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaved, setPwSaved] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  function openPasswordSheet() {
    setMenuOpen(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPwError(null);
    setPwSaved(false);
    setPwOpen(true);
  }

  async function handlePasswordSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!student || pwSaving || pwSaved) return;
    setPwError(null);
    if (!currentPassword) {
      setPwError('Enter your current password.');
      return;
    }
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    setPwSaving(true);
    try {
      await api.changeStudentPassword(student.rollNumber, currentPassword, newPassword);
      setPwSaved(true);
      window.setTimeout(() => setPwOpen(false), 900);
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setPwSaving(false);
    }
  }

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 glass-bar border-b border-[#0C1322]/[0.07]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[12px] focus:bg-[#0B6E75] focus:text-white focus:px-4 focus:py-2 focus:min-h-[44px] focus:flex focus:items-center"
      >
        Skip to main content
      </a>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          {backToDashboard ? (
            <Link
              to="/dashboard"
              className="min-h-[40px] -ml-2 px-2.5 rounded-[10px] inline-flex items-center gap-1 text-[14px] font-medium text-[#0B6E75] hover:bg-[#0B6E75]/[0.08] transition-colors whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Dashboard</span>
            </Link>
          ) : (
            <Link
              to={student ? '/dashboard' : '/login'}
              className="inline-flex items-center gap-2.5 min-w-0 group"
            >
              <span
                className="w-8 h-8 rounded-[8px] bg-[#0F172A] text-white flex items-center justify-center shrink-0 transition-opacity group-hover:opacity-90"
                aria-hidden="true"
              >
                <GraduationCap className="w-[17px] h-[17px]" />
              </span>
              <span className="font-heading text-[15.5px] font-bold text-[#0C1322] truncate whitespace-nowrap tracking-[-0.02em]">
                SIES Evaluation
              </span>
            </Link>
          )}
        </div>

        {(student || onLogout) && (
          <div className="relative shrink-0" ref={menuRef}>
            {student ? (
              <>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_SNAPPY}
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  aria-label="Open student profile menu"
                  className={`min-h-[40px] pl-1.5 pr-2.5 rounded-[10px] inline-flex items-center gap-2.5 transition-colors cursor-pointer ${
                    menuOpen
                      ? 'bg-[#E6F4F5] text-[#08565C]'
                      : 'hover:bg-[#0C1322]/[0.05] text-[#0C1322]'
                  }`}
                >
                  <InitialsAvatar name={student.name} size="sm" tone="teal" />
                  <span className="hidden sm:flex flex-col items-start text-left leading-tight">
                    <span className="text-[13px] font-semibold max-w-[160px] truncate">
                      {student.name}
                    </span>
                    <span
                      className={`text-[11px] font-medium tabular-nums ${
                        menuOpen ? 'text-[#08565C]/80' : 'text-[#0C1322]/55'
                      }`}
                    >
                      {student.rollNumber}
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      menuOpen ? 'rotate-180 text-[#0B6E75]' : 'text-[#0C1322]/50'
                    }`}
                    aria-hidden="true"
                  />
                </motion.button>

                <AnimatePresence>
                  {menuOpen && (
                    <motion.div
                      role="menu"
                      aria-label="Student account"
                      initial={{ opacity: 0, y: -6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.96 }}
                      transition={SPRING_SNAPPY}
                      style={{ transformOrigin: 'top right' }}
                      className="absolute right-0 mt-2 w-64 rounded-[12px] bg-white shadow-[0_14px_34px_-12px_rgba(12,19,34,0.2)] border border-[#0C1322]/[0.09] overflow-hidden z-40"
                    >
                      <div className="px-4 py-3 border-b border-[#0C1322]/[0.07] flex items-center gap-3">
                        <InitialsAvatar name={student.name} size="md" tone="navy" />
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold text-[#0C1322] truncate">
                            {student.name}
                          </p>
                          <p className="text-[12px] text-[#0C1322]/58 tabular-nums mt-0.5">
                            {student.rollNumber}
                          </p>
                        </div>
                      </div>
                      <div className="p-1.5 space-y-0.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={openPasswordSheet}
                          className="w-full min-h-[40px] px-3 rounded-[8px] flex items-center gap-2.5 text-[13.5px] font-medium text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
                        >
                          <KeyRound className="w-4 h-4 text-[#0B6E75] shrink-0" aria-hidden="true" />
                          <span>Change password</span>
                        </button>
                        {onLogout && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false);
                              onLogout();
                            }}
                            className="w-full min-h-[40px] px-3 rounded-[8px] flex items-center gap-2.5 text-[13.5px] font-medium text-[#BE123C] hover:bg-[#FFF1F2] transition-colors cursor-pointer"
                          >
                            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>Sign out</span>
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            ) : onLogout ? (
              <button
                type="button"
                onClick={onLogout}
                className="min-h-[40px] px-3 rounded-[10px] text-[13.5px] font-medium text-[#0C1322]/75 hover:text-[#0C1322] hover:bg-[#0C1322]/[0.06] transition-colors inline-flex items-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            ) : null}
          </div>
        )}
      </div>

      {student && (
        <Sheet
          open={pwOpen}
          onClose={() => setPwOpen(false)}
          title="Change password"
        >
          {pwSaved ? (
            <div className="py-8 flex flex-col items-center text-center gap-3">
              <DrawnCheckmark size={60} />
              <p className="font-heading text-[20px] font-bold text-[#0C1322]">
                Password updated
              </p>
              <p className="text-[14px] text-[#0C1322]/65">
                Use your new password next time you sign in.
              </p>
            </div>
          ) : (
            <form onSubmit={handlePasswordSubmit} className="space-y-4" noValidate>
              <div className="rounded-[14px] bg-[#F7F8F5] px-4 py-3 flex items-center gap-3">
                <InitialsAvatar name={student.name} size="sm" tone="navy" />
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[#0C1322] truncate">{student.name}</p>
                  <p className="text-[12px] text-[#0C1322]/60 tabular-nums">{student.rollNumber}</p>
                </div>
              </div>

              {pwError && (
                <div
                  role="alert"
                  className="rounded-[14px] bg-[#FFF1F2] px-4 py-3 text-[#BE123C] text-[14px] flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{pwError}</span>
                </div>
              )}

              <FloatingField
                id="student-current-pw"
                type="password"
                label="Current password"
                autoComplete="current-password"
                allowPasswordToggle
                required
                disabled={pwSaving}
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  if (pwError) setPwError(null);
                }}
              />
              <FloatingField
                id="student-new-pw"
                type="password"
                label="New password"
                hint="Minimum 8 characters"
                autoComplete="new-password"
                allowPasswordToggle
                required
                disabled={pwSaving}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  if (pwError) setPwError(null);
                }}
              />
              <FloatingField
                id="student-confirm-pw"
                type="password"
                label="Confirm new password"
                autoComplete="new-password"
                allowPasswordToggle
                required
                disabled={pwSaving}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (pwError) setPwError(null);
                }}
              />
              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={pwSaving}
                loadingLabel="Saving password…"
              >
                Save password
              </Button>
            </form>
          )}
        </Sheet>
      )}
    </header>
  );
}
