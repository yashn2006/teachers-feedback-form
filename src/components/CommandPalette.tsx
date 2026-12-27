import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  ClipboardList,
  FileSpreadsheet,
  KeyRound,
  LayoutDashboard,
  Link2,
  Search,
  Users,
  X,
} from 'lucide-react';
import { SPRING_SNAPPY } from './ui';

interface PaletteAction {
  id: string;
  label: string;
  description: string;
  group: 'Search' | 'Go to';
  icon: React.ComponentType<{ className?: string }>;
  to: string;
  keywords?: string;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  role: 'admin' | 'hod' | 'teacher';
  mustChangePassword?: boolean;
}

const ADMIN_PAGES: PaletteAction[] = [
  {
    id: 'nav-dashboard',
    label: 'Dashboard',
    description: 'Overview, participation, and readiness',
    group: 'Go to',
    icon: LayoutDashboard,
    to: '/admin',
    keywords: 'home overview pulse stats',
  },
  {
    id: 'nav-departments',
    label: 'Departments & HODs',
    description: 'Manage departments and assign HODs',
    group: 'Go to',
    icon: Building2,
    to: '/admin/departments',
    keywords: 'dept stream commerce arts science head',
  },
  {
    id: 'nav-classes',
    label: 'Classes and subjects',
    description: 'FY, SY, TY classes and subject catalogue',
    group: 'Go to',
    icon: BookOpen,
    to: '/admin/classes',
    keywords: 'course division semester core oe elective',
  },
  {
    id: 'nav-teachers',
    label: 'Teachers',
    description: 'Faculty directory and Excel import',
    group: 'Go to',
    icon: Users,
    to: '/admin/teachers',
    keywords: 'faculty staff upload visiting cross department',
  },
  {
    id: 'nav-assignments',
    label: 'Assignments',
    description: 'Subject-to-teacher mappings and batches',
    group: 'Go to',
    icon: Link2,
    to: '/admin/assignments',
    keywords: 'mapping map subject teacher batch oe elective',
  },
  {
    id: 'nav-students',
    label: 'Students and attendance',
    description: 'Rosters, attendance, and elective choices',
    group: 'Go to',
    icon: FileSpreadsheet,
    to: '/admin/students',
    keywords: 'roster roll import excel attendance',
  },
  {
    id: 'nav-forms',
    label: 'Forms',
    description: 'College-wide evaluation campaigns and dates',
    group: 'Go to',
    icon: ClipboardList,
    to: '/admin/forms',
    keywords: 'campaign feedback questions threshold',
  },
  {
    id: 'nav-analysis',
    label: 'Analysis',
    description: 'Rankings, distributions, and reports',
    group: 'Go to',
    icon: BarChart3,
    to: '/admin/analysis',
    keywords: 'report excel pdf scores ratings',
  },
];

const TEACHER_PAGES: PaletteAction[] = [
  {
    id: 'nav-teacher-report',
    label: 'My report',
    description: 'View evaluation scores and comments',
    group: 'Go to',
    icon: BarChart3,
    to: '/teacher',
    keywords: 'scores feedback ratings comments',
  },
  {
    id: 'nav-teacher-password',
    label: 'Change password',
    description: 'Update your account password',
    group: 'Go to',
    icon: KeyRound,
    to: '/teacher/change-password',
    keywords: 'security credentials account',
  },
];

export function CommandPalette({
  open,
  onClose,
  role,
  mustChangePassword = false,
}: CommandPaletteProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const isStaff = role === 'admin' || role === 'hod';

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const actions = useMemo<PaletteAction[]>(() => {
    const trimmed = query.trim();
    const basePages: PaletteAction[] = mustChangePassword
      ? [
          {
            id: 'nav-change-password',
            label: 'Change password',
            description: 'Required to continue',
            group: 'Go to',
            icon: KeyRound,
            to: role === 'teacher' ? '/teacher/change-password' : '/admin/change-password',
          },
        ]
      : role === 'teacher'
      ? TEACHER_PAGES
      : ADMIN_PAGES.filter((page) => role !== 'hod' || page.id !== 'nav-departments');

    const dynamicSearchActions: PaletteAction[] = [];
    if (trimmed && isStaff && !mustChangePassword) {
      dynamicSearchActions.push({
        id: 'search-assignments',
        label: `Search assignments for “${trimmed}”`,
        description: 'Match teacher, subject name, code, class, OE, or visiting faculty',
        group: 'Search',
        icon: Search,
        to: `/admin/assignments?q=${encodeURIComponent(trimmed)}`,
      });
      dynamicSearchActions.push({
        id: 'search-teachers',
        label: `Browse teachers directory`,
        description: 'Open Teachers to inspect faculty and visiting assignments',
        group: 'Search',
        icon: Users,
        to: '/admin/teachers',
      });
    }

    const q = trimmed.toLowerCase();
    const matchedPages = !q
      ? basePages
      : basePages.filter((page) =>
          `${page.label} ${page.description} ${page.keywords ?? ''}`.toLowerCase().includes(q)
        );

    return [...dynamicSearchActions, ...matchedPages];
  }, [query, role, isStaff, mustChangePassword]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  function executeAction(action: PaletteAction | undefined) {
    if (!action) return;
    onClose();
    navigate(action.to);
  }

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (actions.length === 0 ? 0 : (prev + 1) % actions.length));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          actions.length === 0 ? 0 : (prev - 1 + actions.length) % actions.length
        );
        return;
      }
      if (e.key === 'Enter') {
        if (actions.length > 0) {
          e.preventDefault();
          executeAction(actions[activeIndex] ?? actions[0]);
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const searchActions = actions.filter((a) => a.group === 'Search');
  const goToActions = actions.filter((a) => a.group === 'Go to');

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4"
          role="dialog"
          aria-modal="true"
          aria-label="Quick search and navigation"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 bg-[#0F172A]/40 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={SPRING_SNAPPY}
            className="relative w-full max-w-[560px] rounded-[16px] bg-white border border-[#0C1322]/[0.1] shadow-[0_24px_64px_-16px_rgba(12,19,34,0.28)] overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 h-13 border-b border-[#0C1322]/[0.075]">
              <Search className="w-4 h-4 text-[#0C1322]/45 shrink-0" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isStaff
                    ? 'Search teacher, subject, code, or jump to a page…'
                    : 'Jump to a page…'
                }
                aria-label="Quick search query"
                className="flex-1 min-w-0 bg-transparent text-[14.5px] text-[#0C1322] placeholder:text-[#0C1322]/40 outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search query"
                  className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[#0C1322]/45 hover:text-[#0C1322] hover:bg-[#0C1322]/[0.05] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-2 py-1 rounded-[6px] border border-[#0C1322]/[0.1] text-[11px] font-medium text-[#0C1322]/55 hover:text-[#0C1322] hover:bg-[#F7F8F5] cursor-pointer shrink-0"
              >
                Esc
              </button>
            </div>

            <div className="max-h-[360px] overflow-y-auto p-2 space-y-2">
              {actions.length === 0 ? (
                <p className="px-3 py-8 text-center text-[13.5px] text-[#0C1322]/50">
                  No matching pages found.
                </p>
              ) : (
                <>
                  {searchActions.length > 0 && (
                    <div className="space-y-0.5">
                      <p className="px-2.5 pt-1 pb-1 text-[11px] font-medium text-[#0C1322]/45">
                        Search
                      </p>
                      {searchActions.map((action) => {
                        const idx = actions.indexOf(action);
                        const selected = idx === activeIndex;
                        const Icon = action.icon;
                        return (
                          <button
                            key={action.id}
                            type="button"
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => executeAction(action)}
                            className={`w-full px-2.5 py-2.5 rounded-[10px] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                              selected ? 'bg-[#0F172A] text-white' : 'text-[#0C1322] hover:bg-[#F3F5F0]'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 ${
                                  selected ? 'bg-white/12 text-[#5EEAD4]' : 'bg-[#E6F4F5] text-[#0B6E75]'
                                }`}
                              >
                                <Icon className="w-4 h-4" aria-hidden="true" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[13.5px] font-semibold truncate">{action.label}</p>
                                <p
                                  className={`text-[12px] truncate ${
                                    selected ? 'text-white/65' : 'text-[#0C1322]/50'
                                  }`}
                                >
                                  {action.description}
                                </p>
                              </div>
                            </div>
                            <ArrowRight
                              className={`w-4 h-4 shrink-0 ${
                                selected ? 'text-white/75' : 'text-[#0C1322]/25'
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {goToActions.length > 0 && (
                    <div className="space-y-0.5">
                      <p className="px-2.5 pt-1 pb-1 text-[11px] font-medium text-[#0C1322]/45">
                        Go to
                      </p>
                      {goToActions.map((action) => {
                        const idx = actions.indexOf(action);
                        const selected = idx === activeIndex;
                        const Icon = action.icon;
                        return (
                          <button
                            key={action.id}
                            type="button"
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => executeAction(action)}
                            className={`w-full px-2.5 py-2 rounded-[10px] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                              selected ? 'bg-[#0F172A] text-white' : 'text-[#0C1322] hover:bg-[#F3F5F0]'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 ${
                                  selected ? 'bg-white/12 text-white' : 'bg-[#F3F5F0] text-[#0C1322]/65'
                                }`}
                              >
                                <Icon className="w-4 h-4" aria-hidden="true" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[13.5px] font-medium truncate">{action.label}</p>
                                <p
                                  className={`text-[12px] truncate ${
                                    selected ? 'text-white/65' : 'text-[#0C1322]/50'
                                  }`}
                                >
                                  {action.description}
                                </p>
                              </div>
                            </div>
                            <ArrowRight
                              className={`w-3.5 h-3.5 shrink-0 ${
                                selected ? 'text-white/75' : 'text-[#0C1322]/25'
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="px-4 py-2.5 border-t border-[#0C1322]/[0.06] bg-[#FAFBF9] flex items-center justify-between text-[11.5px] text-[#0C1322]/50">
              <span>Use ↑ ↓ to navigate, Enter to open</span>
              <span className="tabular-nums">⌘K / Ctrl+K</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
