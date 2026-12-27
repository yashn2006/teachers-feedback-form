import React, { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  BarChart3,
  BookOpen,
  Building2,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Link2,
  LogOut,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Users,
} from 'lucide-react';
import { api, setAdminSession } from '../services/api';
import type { StaffSession } from '../types';
import { CommandPalette } from './CommandPalette';
import { ErrorState, LoadingState } from './StateBlocks';
import { Button, InitialsAvatar, Sheet, SPRING_GLIDE, SPRING_SNAPPY } from './ui';

type StaffSessionAction = 'sign-out' | 'change-password' | null;

export interface StaffLayoutContext {
  adminUser: StaffSession;
  setAdminUser: (session: StaffSession) => void;
  sessionAction: StaffSessionAction;
  setSessionAction: (action: StaffSessionAction) => void;
}

interface NavItem {
  label: string;
  shortLabel?: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
  hodAllowed?: boolean;
  group: 'Overview' | 'Setup' | 'Evaluation' | 'Portal';
  accent: 'teal' | 'indigo' | 'amber' | 'emerald';
}

const ACCENT_ICON_IDLE: Record<NavItem['accent'], string> = {
  teal: 'text-white/50 group-hover:text-white/90',
  indigo: 'text-white/50 group-hover:text-white/90',
  amber: 'text-white/50 group-hover:text-white/90',
  emerald: 'text-white/50 group-hover:text-white/90',
};

const ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/admin', icon: LayoutDashboard, end: true, hodAllowed: true, group: 'Overview', accent: 'teal' },
  { label: 'Departments & HODs', shortLabel: 'Depts', to: '/admin/departments', icon: Building2, hodAllowed: false, group: 'Overview', accent: 'teal' },
  { label: 'Classes and subjects', shortLabel: 'Classes', to: '/admin/classes', icon: BookOpen, hodAllowed: true, group: 'Setup', accent: 'indigo' },
  { label: 'Teachers', to: '/admin/teachers', icon: Users, hodAllowed: true, group: 'Setup', accent: 'indigo' },
  { label: 'Assignments', to: '/admin/assignments', icon: Link2, hodAllowed: true, group: 'Setup', accent: 'amber' },
  { label: 'Students and attendance', shortLabel: 'Students', to: '/admin/students', icon: FileSpreadsheet, hodAllowed: true, group: 'Setup', accent: 'amber' },
  { label: 'Forms', to: '/admin/forms', icon: ClipboardList, hodAllowed: true, group: 'Evaluation', accent: 'emerald' },
  { label: 'Analysis', to: '/admin/analysis', icon: BarChart3, hodAllowed: true, group: 'Evaluation', accent: 'emerald' },
];

const TEACHER_NAV: NavItem[] = [
  { label: 'My report', shortLabel: 'Report', to: '/teacher', icon: BarChart3, end: true, group: 'Portal', accent: 'indigo' },
  { label: 'Change password', shortLabel: 'Password', to: '/teacher/change-password', icon: KeyRound, group: 'Portal', accent: 'teal' },
];

const COLLAPSE_STORAGE_KEY = 'sies_sidebar_collapsed';

function isRouteActive(pathname: string, item: NavItem): boolean {
  if (item.end) return pathname === item.to;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

export function AdminLayout({ teacherPortal = false }: { teacherPortal?: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [adminUser, setAdminUser] = useState<StaffSession | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionAction, setSessionAction] = useState<StaffSessionAction>(null);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    let active = true;
    api.getStaffSession()
      .then((session) => {
        if (!active) return;
        setAdminSession(session);
        setAdminUser(session);
      })
      .catch((err: Error) => {
        if (active) setSessionError(err.message);
      });
    return () => {
      active = false;
    };
  }, [retry]);

  useEffect(() => {
    setMoreOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  async function handleLogout() {
    setSignOutError(null);
    setMoreOpen(false);
    setSessionAction('sign-out');
    try {
      await api.staffLogout();
      navigate('/admin/login', { replace: true });
    } catch (err) {
      setSignOutError(err instanceof Error ? err.message : 'Unable to sign out.');
    } finally {
      setSessionAction(null);
    }
  }

  if (!adminUser) {
    return (
      <main className="min-h-screen bg-[#F6F7F9] flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md">
          {sessionError ? (
            <ErrorState
              title="Unable to load your staff session"
              message={sessionError}
              onRetry={() => {
                setSessionError(null);
                setRetry((n) => n + 1);
              }}
            />
          ) : (
            <LoadingState label="Checking your staff session…" rows={2} />
          )}
        </div>
      </main>
    );
  }

  const isTeacher = adminUser.role === 'teacher';
  const isHod = adminUser.role === 'hod';
  if (isTeacher !== teacherPortal) return <Navigate to={isTeacher ? '/teacher' : '/admin'} replace />;
  if (isHod && /^\/admin\/departments(?:\/|$)/i.test(location.pathname)) {
    return <Navigate to="/admin" replace />;
  }
  const changePasswordPath = isTeacher ? '/teacher/change-password' : '/admin/change-password';
  const mustChangePassword = Boolean(adminUser.mustChangePassword);
  if (mustChangePassword && location.pathname !== changePasswordPath) {
    return <Navigate to={changePasswordPath} replace />;
  }

  const homePath = isTeacher ? '/teacher' : '/admin';
  const contentId = isTeacher ? 'teacher-main-content' : 'admin-main-content';
  const signOutLabel = sessionAction === 'sign-out' ? 'Signing out…' : 'Sign out';
  const visibleNav: NavItem[] = mustChangePassword
    ? [{ label: 'Change password', shortLabel: 'Password', to: changePasswordPath, icon: KeyRound, group: 'Portal', accent: 'teal' }]
    : isTeacher
    ? TEACHER_NAV
    : ADMIN_NAV.filter((item) => !isHod || item.hodAllowed);

  const navGroups: Array<{ label: string; items: NavItem[] }> = mustChangePassword || isTeacher
    ? [{ label: 'Portal', items: visibleNav }]
    : (['Overview', 'Setup', 'Evaluation'] as const)
        .map((group) => ({
          label: group,
          items: visibleNav.filter((i) => i.group === group),
        }))
        .filter((g) => g.items.length > 0);

  const mobilePrimaryTabs: NavItem[] = isTeacher
    ? visibleNav.slice(0, 2)
    : isHod
    ? [
        ADMIN_NAV[0],
        ADMIN_NAV[3],
        ADMIN_NAV[7],
      ]
    : [
        ADMIN_NAV[0],
        ADMIN_NAV[1],
        ADMIN_NAV[6],
        ADMIN_NAV[7],
      ];

  const mobileOverflowItems = visibleNav.filter(
    (item) => !mobilePrimaryTabs.some((t) => t.to === item.to)
  );
  const moreActive = mobileOverflowItems.some((item) => isRouteActive(location.pathname, item));

  const roleSubtitle = isTeacher
    ? 'Teacher portal'
    : isHod
    ? `HOD · ${adminUser.course}`
    : 'Administration';

  const roleBadgeClass = isTeacher
    ? 'text-[#A5B4FC]'
    : isHod
    ? 'text-[#FCD34D]'
    : 'text-[#5EEAD4]';

  const activeNavItem = visibleNav.find((item) => isRouteActive(location.pathname, item));
  const breadcrumbSection = activeNavItem?.label ?? (location.pathname.includes('change-password') ? 'Change password' : 'Workspace');
  const breadcrumbScope = isTeacher
    ? 'Teacher portal'
    : isHod
    ? adminUser.course ?? 'Department'
    : 'Administration';

  const avatarTone = isTeacher ? 'indigo' : isHod ? 'amber' : 'teal';

  return (
    <div
      className="min-h-screen flex flex-col lg:flex-row bg-[#F6F7F9]"
      style={{ '--sidebar-offset': collapsed ? '100px' : '276px' } as React.CSSProperties}
    >
      <a
        href={`#${contentId}`}
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[12px] focus:bg-[#0B6E75] focus:text-white focus:px-4 focus:py-2 focus:min-h-[44px] focus:flex focus:items-center"
      >
        Skip to main content
      </a>

      {/* Mobile Slim Frosted Top Bar */}
      <header className="lg:hidden sticky top-0 z-30 glass-bar border-b border-[#0C1322]/[0.07] h-14 px-4 flex items-center justify-between gap-3 pt-safe">
        <Link
          to={mustChangePassword ? changePasswordPath : homePath}
          className="inline-flex items-center gap-2.5 min-w-0"
        >
          <span
            className="w-8 h-8 rounded-[10px] bg-[#0C1322] text-white flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <GraduationCap className="w-[18px] h-[18px]" />
          </span>
          <span className="font-heading text-[15px] font-bold text-[#0C1322] truncate">
            SIES Evaluation
          </span>
        </Link>
        <div className="flex items-center gap-1 shrink-0">
          {!mustChangePassword && (
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open quick search"
              className="w-10 h-10 rounded-[10px] flex items-center justify-center text-[#0C1322]/65 hover:text-[#0C1322] hover:bg-[#0C1322]/[0.05] cursor-pointer"
            >
              <Search className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="Open account and menu"
            className="min-w-[44px] min-h-[44px] -mr-1.5 rounded-[10px] flex items-center justify-center hover:bg-[#0C1322]/[0.05] cursor-pointer"
          >
            <InitialsAvatar name={adminUser.name} size="sm" tone={avatarTone} />
          </button>
        </div>
      </header>

      {/* Desktop Floating Obsidian Architectural Dock */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 80 : 256 }}
        transition={SPRING_GLIDE}
        className="hidden lg:block shrink-0 p-3 pr-0 sticky top-0 h-screen z-30"
      >
        <div className="relative h-full rounded-[16px] obsidian-dock text-white flex flex-col overflow-hidden">
          {/* Brand Header */}
          <div
            className={`px-3.5 pt-4 pb-3.5 border-b border-white/[0.07] flex items-center ${
              collapsed ? 'justify-center' : 'justify-between gap-2'
            }`}
          >
            <Link
              to={mustChangePassword ? changePasswordPath : homePath}
              className="inline-flex items-center gap-2.5 min-w-0 group"
              title="SIES Evaluation"
            >
              <span
                className="w-9 h-9 rounded-[10px] bg-[#0B6E75] flex items-center justify-center shrink-0 transition-opacity group-hover:opacity-90"
                aria-hidden="true"
              >
                <GraduationCap className="w-[18px] h-[18px] text-white" />
              </span>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="font-heading text-[14.5px] font-bold text-white leading-tight truncate tracking-[-0.015em]">
                    SIES Evaluation
                  </p>
                  <p className={`text-[11.5px] font-medium truncate mt-0.5 ${roleBadgeClass}`}>
                    {roleSubtitle}
                  </p>
                </div>
              )}
            </Link>
            {!collapsed && (
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
                className="w-7 h-7 rounded-[7px] flex items-center justify-center text-white/40 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
          </div>

          {collapsed && (
            <div className="px-2 pt-2.5 pb-1 flex flex-col items-center gap-1.5">
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="w-10 h-8 rounded-[8px] flex items-center justify-center text-white/50 hover:text-white hover:bg-white/[0.09] transition-colors cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
              {!mustChangePassword && (
                <button
                  type="button"
                  onClick={() => setPaletteOpen(true)}
                  aria-label="Open quick search"
                  title="Search (⌘K)"
                  className="w-10 h-8 rounded-[8px] flex items-center justify-center text-white/55 hover:text-white hover:bg-white/[0.09] transition-colors cursor-pointer"
                >
                  <Search className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {!collapsed && !mustChangePassword && (
            <div className="px-3 pt-3">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                aria-label="Open quick search"
                className="w-full h-9 px-2.5 rounded-[9px] bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-[12.5px] text-white/55 hover:text-white/90 flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Quick search…</span>
                </span>
                <kbd className="px-1.5 py-0.5 rounded-[4px] bg-white/[0.08] text-[10.5px] font-medium text-white/60 shrink-0">
                  ⌘K
                </kbd>
              </button>
            </div>
          )}

          {/* Clean architectural grouped navigation */}
          <nav
            aria-label={isTeacher ? 'Teacher navigation' : 'Admin navigation'}
            className="flex-1 px-2.5 py-3 overflow-y-auto space-y-4"
          >
            {navGroups.map((group, groupIdx) => (
              <div
                key={group.label}
                className={groupIdx > 0 ? 'pt-3 border-t border-white/[0.07] space-y-0.5' : 'space-y-0.5'}
              >
                {!collapsed && (
                  <p className="px-2.5 pb-1 text-[11px] font-medium text-white/40 select-none">
                    {group.label}
                  </p>
                )}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isRouteActive(location.pathname, item);
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      title={collapsed ? item.label : undefined}
                      className={`group relative min-h-[38px] rounded-[9px] flex items-center text-[13.5px] transition-colors whitespace-nowrap ${
                        collapsed ? 'justify-center px-0' : 'justify-between gap-2 px-2.5'
                      } ${
                        active
                          ? 'text-white font-semibold'
                          : 'text-white/68 font-medium hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="admin-sidebar-active"
                          transition={SPRING_GLIDE}
                          className="absolute inset-0 rounded-[9px] bg-[#0B6E75]"
                          aria-hidden="true"
                        />
                      )}

                      <div className={`relative z-10 flex items-center min-w-0 ${collapsed ? '' : 'gap-2.5'}`}>
                        <Icon
                          className={`w-[16px] h-[16px] shrink-0 transition-colors ${
                            active ? 'text-white' : ACCENT_ICON_IDLE[item.accent]
                          }`}
                          aria-hidden="true"
                        />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </div>

                      {!collapsed && active && (
                        <ChevronRight
                          className="relative z-10 w-3.5 h-3.5 text-white/75 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </NavLink>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Profile & Sign Out */}
          <div className="p-2.5 border-t border-white/[0.07] space-y-1.5">
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              aria-label="Open profile settings"
              title={collapsed ? `${adminUser.name} · Profile settings` : 'Profile settings'}
              className={`group w-full rounded-[10px] bg-white/[0.05] hover:bg-white/[0.09] border border-white/[0.07] transition-colors cursor-pointer flex items-center text-left ${
                collapsed ? 'justify-center p-1.5' : 'justify-between gap-2 px-2.5 py-2'
              }`}
            >
              <div className={`flex items-center min-w-0 ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
                <InitialsAvatar name={adminUser.name} size="sm" tone={avatarTone} />
                {!collapsed && (
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-white truncate leading-tight">
                      {adminUser.name}
                    </p>
                    <p className="text-[11px] text-white/50 truncate mt-0.5">
                      {adminUser.designation}
                    </p>
                  </div>
                )}
              </div>
              {!collapsed && (
                <Settings
                  className="w-3.5 h-3.5 text-white/40 group-hover:text-white/85 transition-colors shrink-0"
                  aria-hidden="true"
                />
              )}
            </button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              transition={SPRING_SNAPPY}
              onClick={handleLogout}
              disabled={sessionAction !== null}
              title={collapsed ? signOutLabel : undefined}
              aria-label={signOutLabel}
              className={`w-full min-h-[36px] rounded-[9px] bg-transparent hover:bg-[#F43F5E]/15 border border-white/[0.08] hover:border-[#F43F5E]/35 text-[12.5px] font-medium text-white/65 hover:text-[#FDA4AF] flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-55 ${
                collapsed ? 'px-0' : 'px-3'
              }`}
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {!collapsed && <span>{signOutLabel}</span>}
            </motion.button>
          </div>
        </div>
      </motion.aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Slim desktop contextual breadcrumb bar */}
        <div className="hidden lg:flex sticky top-0 z-20 h-13 px-8 xl:px-10 items-center justify-between gap-4 glass-bar border-b border-[#0F172A]/[0.06]">
          <div className="flex items-center gap-2 text-[13px] min-w-0">
            <span className="text-[#64748B] truncate max-w-[260px]">{breadcrumbScope}</span>
            <span className="text-[#CBD5E1]" aria-hidden="true">/</span>
            <span className="font-semibold text-[#0F172A] truncate">{breadcrumbSection}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!mustChangePassword && (
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="h-8 px-2.5 rounded-[8px] bg-white border border-[#0F172A]/[0.09] hover:border-[#0F172A]/[0.18] text-[12.5px] text-[#64748B] hover:text-[#0F172A] inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Search</span>
                <kbd className="text-[10.5px] text-[#94A3B8] font-medium">⌘K</kbd>
              </button>
            )}
          </div>
        </div>

        <main
          id={contentId}
          className="flex-1 px-4 pt-5 pb-24 sm:px-6 sm:pt-6 lg:px-8 xl:px-10 lg:pt-7 lg:pb-12 max-w-[1320px] w-full mx-auto"
        >
          <AnimatePresence>
            {signOutError && (
              <motion.p
                role="alert"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mb-4 rounded-[12px] bg-[#FFF1F2] border border-[#FECDD3] px-4 py-3 text-[14px] font-medium text-[#BE123C]"
              >
                {signOutError}
              </motion.p>
            )}
          </AnimatePresence>
          <Outlet
            context={
              { adminUser, setAdminUser, sessionAction, setSessionAction } satisfies StaffLayoutContext
            }
          />
        </main>
      </div>

      {/* Mobile Frosted Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 glass-tab-bar border-t border-[#0C1322]/[0.08] px-2 pt-1.5 pb-safe"
      >
        <div
          className="grid gap-1 items-center"
          style={{
            gridTemplateColumns: `repeat(${mobilePrimaryTabs.length + 1}, minmax(0, 1fr))`,
          }}
        >
          {mobilePrimaryTabs.map((item) => {
            const Icon = item.icon;
            const active = isRouteActive(location.pathname, item);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={`relative min-h-[48px] rounded-[14px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active ? 'text-[#0B6E75]' : 'text-[#0C1322]/58'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobile-tab-active"
                    transition={SPRING_GLIDE}
                    className="absolute inset-x-2 inset-y-0.5 rounded-[12px] bg-[#E6F4F5]"
                    aria-hidden="true"
                  />
                )}
                <Icon className="relative z-10 w-[20px] h-[20px]" aria-hidden="true" />
                <span className="relative z-10 leading-none truncate max-w-full px-1">
                  {item.shortLabel ?? item.label}
                </span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-expanded={moreOpen}
            className={`relative min-h-[48px] rounded-[14px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
              moreOpen || moreActive ? 'text-[#0B6E75]' : 'text-[#0C1322]/58'
            }`}
          >
            {(moreOpen || moreActive) && (
              <motion.span
                layoutId="mobile-tab-active"
                transition={SPRING_GLIDE}
                className="absolute inset-x-2 inset-y-0.5 rounded-[12px] bg-[#E6F4F5]"
                aria-hidden="true"
              />
            )}
            <MoreHorizontal className="relative z-10 w-[20px] h-[20px]" aria-hidden="true" />
            <span className="relative z-10 leading-none">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile "More" Frosted Bottom Sheet */}
      <Sheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="Menu"
      >
        <div className="space-y-5">
          <div className="rounded-[16px] bg-[#F7F8F5] border border-[#0C1322]/[0.06] p-3.5 flex items-center gap-3">
            <InitialsAvatar name={adminUser.name} size="lg" tone={avatarTone} />
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-[#0C1322] truncate">{adminUser.name}</p>
              <p className="text-[13px] text-[#0C1322]/60 truncate">
                {adminUser.designation} · {roleSubtitle}
              </p>
            </div>
          </div>

          {mobileOverflowItems.length > 0 && (
            <div className="rounded-[16px] bg-[#F7F8F5] border border-[#0C1322]/[0.06] divide-y divide-[#0C1322]/[0.06] overflow-hidden">
              {mobileOverflowItems.map((item) => {
                const Icon = item.icon;
                const active = isRouteActive(location.pathname, item);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMoreOpen(false)}
                    className={`min-h-[52px] px-4 flex items-center gap-3 text-[15px] font-medium transition-colors ${
                      active
                        ? 'bg-[#E6F4F5] text-[#08565C]'
                        : 'text-[#0C1322] hover:bg-[#0C1322]/[0.04]'
                    }`}
                  >
                    <Icon className="w-[19px] h-[19px] shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          )}

          <NavLink
            to={changePasswordPath}
            onClick={() => setMoreOpen(false)}
            className="w-full min-h-[48px] px-4 rounded-[14px] bg-[#F7F8F5] hover:bg-[#E6F4F5] text-[14px] font-medium text-[#0C1322] flex items-center gap-3 transition-colors"
          >
            <KeyRound className="w-4 h-4 text-[#0B6E75] shrink-0" aria-hidden="true" />
            <span>Change password</span>
          </NavLink>

          <Button
            variant="danger-subtle"
            size="lg"
            fullWidth
            onClick={handleLogout}
            loading={sessionAction === 'sign-out'}
            loadingLabel="Signing out…"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign out</span>
          </Button>
        </div>
      </Sheet>

      {/* Desktop Profile Settings Sheet */}
      <Sheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title="Profile settings"
      >
        <div className="space-y-5">
          <div className="rounded-[16px] bg-[#F7F8F5] border border-[#0C1322]/[0.06] p-4 flex items-center gap-3.5">
            <InitialsAvatar name={adminUser.name} size="lg" tone={avatarTone} />
            <div className="min-w-0">
              <p className="text-[16px] font-semibold text-[#0C1322] truncate">{adminUser.name}</p>
              <p className="text-[13px] text-[#0C1322]/65 truncate">{adminUser.email}</p>
              <p className="text-[12px] text-[#0B6E75] font-semibold mt-0.5 truncate">
                {adminUser.designation} · {roleSubtitle}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <Button
              variant="secondary"
              size="lg"
              fullWidth
              onClick={() => {
                setProfileOpen(false);
                navigate(changePasswordPath);
              }}
            >
              <KeyRound className="w-4 h-4 text-[#0B6E75]" aria-hidden="true" />
              <span>Change password</span>
            </Button>

            <Button
              variant="danger-subtle"
              size="lg"
              fullWidth
              onClick={() => {
                setProfileOpen(false);
                void handleLogout();
              }}
              loading={sessionAction === 'sign-out'}
              loadingLabel="Signing out…"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Sign out</span>
            </Button>
          </div>
        </div>
      </Sheet>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        role={adminUser.role}
        mustChangePassword={mustChangePassword}
      />
    </div>
  );
}
