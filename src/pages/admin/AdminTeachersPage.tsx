import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useOutletContext } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  Edit2,
  KeyRound,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { api, type TeacherLoginCredentials } from '../../services/api';
import type { Teacher, TeacherWithLogin } from '../../types';
import {
  DEPARTMENT_NAMES,
  isSameDepartment,
  shortDepartmentLabel,
} from '../../../shared/departments';
import type { StaffLayoutContext } from '../../components/AdminLayout';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import { TeacherImportPanel } from '../../components/TeacherImportPanel';
import {
  Button,
  ConfirmSheet,
  FloatingField,
  InitialsAvatar,
  LargePageHeader,
  Panel,
  SegmentedControl,
  SelectField,
  SEMESTER_OPTIONS,
  Sheet,
  sortClassLevels,
  SPRING_SNAPPY,
  StatusPill,
  YearBadge,
} from '../../components/ui';

type LoginAction = 'create' | 'reset' | 'toggle';

function TeacherActionsMenu({
  teacher,
  onEdit,
  onLoginAction,
  onDelete,
}: {
  teacher: TeacherWithLogin;
  onEdit: () => void;
  onLoginAction: (action: LoginAction) => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState<{
    left: number;
    top?: number;
    bottom?: number;
    openUpward: boolean;
  } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const menuItems = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      tone?: 'default' | 'danger';
      action: () => void;
    }> = [
      { id: 'edit', label: 'Edit profile', icon: Edit2, action: onEdit },
    ];
    if (teacher.login) {
      items.push({
        id: 'reset',
        label: 'Reset password',
        icon: KeyRound,
        action: () => onLoginAction('reset'),
      });
      items.push({
        id: 'toggle',
        label: teacher.login.active ? 'Deactivate login' : 'Reactivate login',
        icon: teacher.login.active ? UserX : UserCheck,
        tone: teacher.login.active ? 'danger' : 'default',
        action: () => onLoginAction('toggle'),
      });
    } else {
      items.push({
        id: 'create',
        label: 'Create login',
        icon: UserPlus,
        action: () => onLoginAction('create'),
      });
    }
    items.push({
      id: 'delete',
      label: 'Delete teacher',
      icon: Trash2,
      tone: 'danger',
      action: onDelete,
    });
    return items;
  }, [teacher.login, onEdit, onLoginAction, onDelete]);

  const updateCoords = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const menuWidth = 204;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = rect.right - menuWidth;
    if (left < 12) left = 12;
    if (left + menuWidth > vw - 12) left = vw - 12 - menuWidth;

    const spaceBelow = vh - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 170 && spaceAbove > spaceBelow;

    if (openUpward) {
      setCoords({ left, bottom: vh - rect.top + 6, openUpward: true });
    } else {
      setCoords({ left, top: rect.bottom + 6, openUpward: false });
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updateCoords();
  }, [open, updateCoords]);

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = () => updateCoords();
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open, updateCoords]);

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => itemRefs.current[activeIndex]?.focus());
  }, [open, activeIndex]);

  function handleMenuKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % menuItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + menuItems.length) % menuItems.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIndex(menuItems.length - 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      requestAnimationFrame(() => triggerRef.current?.focus());
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Actions for ${teacher.name}`}
        onClick={() => {
          setActiveIndex(0);
          setOpen((prev) => !prev);
        }}
        className={`min-w-[40px] min-h-[40px] rounded-full inline-flex items-center justify-center transition-colors cursor-pointer ${
          open
            ? 'bg-[#E6F4F5] text-[#08565C]'
            : 'text-[#0C1322]/60 hover:bg-[#EAECE6] hover:text-[#0C1322]'
        }`}
      >
        <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                ref={menuRef}
                role="menu"
                aria-label={`Actions for ${teacher.name}`}
                onKeyDown={handleMenuKeyDown}
                initial={{ opacity: 0, y: coords.openUpward ? 6 : -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.openUpward ? 4 : -4, scale: 0.96 }}
                transition={SPRING_SNAPPY}
                style={{
                  position: 'fixed',
                  left: coords.left,
                  width: 204,
                  ...(coords.openUpward
                    ? { bottom: coords.bottom, transformOrigin: 'bottom right' }
                    : { top: coords.top, transformOrigin: 'top right' }),
                  zIndex: 70,
                }}
                className="glass-sheet shadow-sheet rounded-[16px] border border-[#0C1322]/[0.08] p-1.5"
              >
                {menuItems.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        itemRefs.current[idx] = el;
                      }}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpen(false);
                        item.action();
                      }}
                      className={`w-full min-h-[40px] px-3 rounded-[10px] flex items-center gap-2.5 text-[14px] font-medium text-left transition-colors cursor-pointer ${
                        item.tone === 'danger'
                          ? 'text-[#BE123C] hover:bg-[#FFF1F2]'
                          : 'text-[#0C1322] hover:bg-[#EAECE6]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

function TeacherLoginSheet({
  teacher,
  action,
  onClose,
  onLoginChanged,
}: {
  teacher: TeacherWithLogin;
  action: LoginAction;
  onClose: () => void;
  onLoginChanged: (login: NonNullable<TeacherWithLogin['login']>) => void;
}) {
  const passwordInput = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState(teacher.email);
  const [credentials, setCredentials] = useState<TeacherLoginCredentials | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const nextActive = !teacher.login?.active;
  const actionLabel =
    action === 'create'
      ? 'Create login'
      : action === 'reset'
      ? 'Reset password'
      : nextActive
      ? 'Reactivate login'
      : 'Deactivate login';

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (action === 'toggle' && teacher.login) {
        const { active } = await api.setTeacherLoginActive(teacher.id, nextActive);
        onLoginChanged({ ...teacher.login, active });
        onClose();
      } else if (action === 'create') {
        const login = await api.createTeacherLogin(teacher.id, email);
        onLoginChanged({ email: login.email, active: true });
        setCredentials(login);
      } else {
        setCredentials(await api.resetTeacherLoginPassword(teacher.id));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update this login.');
    } finally {
      setSaving(false);
    }
  }

  async function copyPassword() {
    if (!credentials) return;
    try {
      await navigator.clipboard.writeText(credentials.tempPassword);
      setCopied(true);
      setCopyStatus('Password copied.');
    } catch {
      passwordInput.current?.select();
      setCopyStatus('Copy the selected password manually.');
    }
  }

  return (
    <Sheet
      open
      onClose={saving ? () => undefined : onClose}
      title={credentials ? 'Temporary password' : actionLabel}
      description={teacher.name}
      maxWidthClass="max-w-md"
      footer={
        credentials ? (
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="secondary" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="teacher-login-form"
              variant={action === 'toggle' && !nextActive ? 'danger' : 'primary'}
              loading={saving}
              loadingLabel="Saving…"
            >
              {actionLabel}
            </Button>
          </>
        )
      }
    >
      {credentials ? (
        <div className="space-y-4">
          <div className="rounded-[14px] bg-[#F7F8F5] p-3.5 text-[14px]">
            <p className="text-[12px] text-[#0C1322]/55">Staff sign-in email</p>
            <p className="font-semibold text-[#0C1322] break-words mt-0.5">{credentials.email}</p>
          </div>
          <p className="text-[13px] text-[#0C1322]/75 leading-relaxed">
            This password is shown only once. The teacher must change it on first sign-in.
          </p>
          <div className="flex items-end gap-2">
            <div className="flex-1 min-w-0">
              <label
                htmlFor="temp-password-value"
                className="block text-[12px] font-medium text-[#0C1322]/65 mb-1.5"
              >
                Temporary password
              </label>
              <input
                id="temp-password-value"
                ref={passwordInput}
                readOnly
                value={credentials.tempPassword}
                className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[15px] font-semibold text-[#0C1322] tabular-nums"
              />
            </div>
            <Button variant="secondary" onClick={copyPassword}>
              {copied ? (
                <Check className="w-4 h-4 text-[#047857]" aria-hidden="true" />
              ) : (
                <Copy className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </Button>
          </div>
          {copyStatus && (
            <p role="status" className="text-[13px] font-medium text-[#0B6E75]">
              {copyStatus}
            </p>
          )}
        </div>
      ) : (
        <form id="teacher-login-form" onSubmit={handleSubmit} className="space-y-4">
          {action === 'create' ? (
            <FloatingField
              id="login-email-field"
              type="email"
              label="Staff sign-in email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              maxLength={200}
              disabled={saving}
            />
          ) : (
            <p className="text-[14px] text-[#0C1322]/75 leading-relaxed">
              {action === 'reset'
                ? 'This replaces the current password and signs the teacher out.'
                : nextActive
                ? 'The teacher will be able to sign in again.'
                : 'The teacher will be signed out and unable to sign in.'}
            </p>
          )}
          {error && (
            <p role="alert" className="rounded-[12px] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] text-[#BE123C]">
              {error}
            </p>
          )}
        </form>
      )}
    </Sheet>
  );
}

export function AdminTeachersPage() {
  const { adminUser } = useOutletContext<StaffLayoutContext>();
  const isHod = adminUser.role === 'hod';
  const hodCourse = isHod ? adminUser.course : null;

  const [teachers, setTeachers] = useState<TeacherWithLogin[]>([]);
  const [directoryScope, setDirectoryScope] = useState<'own' | 'college'>('own');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [semesterFilter, setSemesterFilter] = useState('ALL');
  const [loginDialog, setLoginDialog] = useState<{
    teacher: TeacherWithLogin;
    action: LoginAction;
  } | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<TeacherWithLogin | null>(null);
  const [deletingSingle, setDeletingSingle] = useState(false);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [deletingBulk, setDeletingBulk] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [employeeCode, setEmployeeCode] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState(hodCourse ?? DEPARTMENT_NAMES[0]);
  const [designation, setDesignation] = useState('Assistant Professor');
  const [email, setEmail] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadTeachers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.getTeachers(
        isHod && directoryScope === 'college' ? { includeDirectory: true } : undefined
      );
      setTeachers(list);
      const validIds = new Set(list.map((t) => t.id));
      setSelectedIds((prev) => prev.filter((id) => validIds.has(id)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load faculty list.');
    } finally {
      setLoading(false);
    }
  }, [isHod, directoryScope]);

  useEffect(() => {
    loadTeachers();
  }, [loadTeachers]);

  const departments = useMemo(
    () => Array.from(new Set([...DEPARTMENT_NAMES, ...teachers.map((t) => t.department)])).sort(),
    [teachers]
  );

  const yearOptions = useMemo(() => {
    const levels = new Set(teachers.flatMap((t) => t.assignedLevels ?? []));
    const sorted = sortClassLevels(levels);
    return sorted.length > 0 ? sorted : (['FY', 'SY', 'TY'] as const);
  }, [teachers]);

  const semesterOptions = useMemo(() => {
    const sems = new Set<string>([
      ...SEMESTER_OPTIONS,
      ...teachers.flatMap((t) => t.assignedSemesters ?? []),
    ]);
    return Array.from(sems).sort();
  }, [teachers]);

  const hasActiveFilters =
    search.trim() !== '' ||
    deptFilter !== 'ALL' ||
    yearFilter !== 'ALL' ||
    semesterFilter !== 'ALL';

  function clearFilters() {
    setSearch('');
    setDeptFilter('ALL');
    setYearFilter('ALL');
    setSemesterFilter('ALL');
  }

  const activeDeptContext = useMemo(() => {
    if (deptFilter !== 'ALL') return deptFilter;
    if (isHod && hodCourse && directoryScope === 'own') return hodCourse;
    return null;
  }, [deptFilter, isHod, hodCourse, directoryScope]);

  const getVisitingInfo = useCallback(
    (t: TeacherWithLogin) => {
      const mappings = t.taughtMappings ?? [];
      if (activeDeptContext) {
        if (isSameDepartment(t.department, activeDeptContext)) {
          // Own-department teacher: also note if they teach OE/subjects in other departments.
          const outgoing = mappings.filter((m) => !isSameDepartment(m.course, activeDeptContext));
          if (outgoing.length === 0) return null;
          const outCourses = Array.from(
            new Set(outgoing.map((m) => shortDepartmentLabel(m.course)))
          );
          const hasOe = outgoing.some((m) => m.subjectType === 'OE');
          return {
            isIncoming: false,
            shortHomeDept: shortDepartmentLabel(t.department),
            badgeLabel: hasOe
              ? `Also OE · ${outCourses.join(', ')}`
              : `Also teaches · ${outCourses.join(', ')}`,
            detailText: outgoing.map((m) => `${m.subjectName} (${shortDepartmentLabel(m.course)})`).join(', '),
          };
        }
        const incoming = mappings.filter((m) => isSameDepartment(m.course, activeDeptContext));
        if (incoming.length === 0) return null;
        const types = Array.from(new Set(incoming.map((m) => m.subjectType)));
        const hasOe = types.includes('OE');
        const hasElective = types.includes('Elective');
        const typeLabel = hasOe
          ? 'OE'
          : hasElective
          ? 'Elective'
          : types[0] ?? 'Visiting';
        const shortHome = shortDepartmentLabel(t.department);
        const shortTarget = shortDepartmentLabel(activeDeptContext);
        return {
          isIncoming: true,
          shortHomeDept: shortHome,
          badgeLabel: `${typeLabel} · ${shortHome} teacher in ${shortTarget}`,
          detailText: incoming.map((m) => `${m.subjectName} (${m.subjectType})`).join(', '),
        };
      }

      // Admin "All departments" view: highlight any teacher who teaches in another department.
      const crossDept = mappings.filter((m) => !isSameDepartment(m.course, t.department));
      if (crossDept.length === 0) return null;
      const otherCourses = Array.from(
        new Set(crossDept.map((m) => shortDepartmentLabel(m.course)))
      );
      const hasOe = crossDept.some((m) => m.subjectType === 'OE');
      const hasElective = crossDept.some((m) => m.subjectType === 'Elective');
      const tag = hasOe ? 'OE' : hasElective ? 'Elective' : 'Visiting';
      return {
        isIncoming: false,
        shortHomeDept: shortDepartmentLabel(t.department),
        badgeLabel: `${tag} in ${otherCourses.join(', ')}`,
        detailText: crossDept
          .map((m) => `${m.subjectName} (${shortDepartmentLabel(m.course)})`)
          .join(', '),
      };
    },
    [activeDeptContext]
  );

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter((t) => {
      if (deptFilter !== 'ALL') {
        const homeMatch = isSameDepartment(t.department, deptFilter);
        const teachesInDept = (t.taughtCourses ?? []).some((c) => isSameDepartment(c, deptFilter));
        if (!homeMatch && !teachesInDept) return false;
      }
      if (yearFilter === 'UNASSIGNED' && (t.assignedLevels?.length ?? 0) > 0) return false;
      if (
        yearFilter !== 'ALL' &&
        yearFilter !== 'UNASSIGNED' &&
        !(t.assignedLevels ?? []).includes(yearFilter as (typeof yearOptions)[number])
      ) {
        return false;
      }
      if (semesterFilter !== 'ALL' && !(t.assignedSemesters ?? []).includes(semesterFilter)) {
        return false;
      }
      if (q) {
        const shortHome = shortDepartmentLabel(t.department).toLowerCase();
        const subjectMatch = (t.taughtMappings ?? []).some(
          (m) =>
            m.subjectName.toLowerCase().includes(q) ||
            m.subjectType.toLowerCase().includes(q)
        );
        return (
          t.name.toLowerCase().includes(q) ||
          t.employeeCode.toLowerCase().includes(q) ||
          t.department.toLowerCase().includes(q) ||
          shortHome.includes(q) ||
          (t.email ?? '').toLowerCase().includes(q) ||
          subjectMatch
        );
      }
      return true;
    });
  }, [teachers, search, deptFilter, yearFilter, semesterFilter]);

  const visitingCountInView = useMemo(
    () =>
      filteredTeachers.filter((t) => Boolean(getVisitingInfo(t)?.isIncoming)).length,
    [filteredTeachers, getVisitingInfo]
  );

  const selectableFiltered = useMemo(
    () => filteredTeachers.filter((t) => !(isHod && t.isOwnDepartment === false)),
    [filteredTeachers, isHod]
  );
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allSelectableSelected =
    selectableFiltered.length > 0 && selectableFiltered.every((t) => selectedSet.has(t.id));
  const someSelectableSelected = selectableFiltered.some((t) => selectedSet.has(t.id));

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleSelectAll() {
    if (allSelectableSelected) {
      const visible = new Set(selectableFiltered.map((t) => t.id));
      setSelectedIds((prev) => prev.filter((id) => !visible.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...selectableFiltered.map((t) => t.id)]);
      setSelectedIds([...merged]);
    }
  }

  async function handleDeleteSingle(teacher: TeacherWithLogin) {
    setDeletingSingle(true);
    setError(null);
    setNotice(null);
    try {
      await api.deleteTeacher(teacher.id, { force: !isHod });
      setDeleteTarget(null);
      setNotice(`Deleted "${teacher.name}".`);
      await loadTeachers();
    } catch (err) {
      setDeleteTarget(null);
      setError(err instanceof Error ? err.message : 'Unable to delete teacher.');
    } finally {
      setDeletingSingle(false);
    }
  }

  async function handleBulkDelete() {
    if (selectedIds.length === 0) return;
    setDeletingBulk(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.bulkDeleteTeachers(selectedIds, { force: !isHod });
      setBulkDeleteConfirm(false);
      const skipMsg =
        result.skippedCount > 0
          ? ` Skipped ${result.skippedCount} teacher${result.skippedCount === 1 ? '' : 's'} (${result.skipped[0]?.reason ?? 'protected'}).`
          : '';
      setNotice(
        `Deleted ${result.deletedCount} teacher${result.deletedCount === 1 ? '' : 's'}.${skipMsg}`
      );
      setSelectedIds([]);
      await loadTeachers();
    } catch (err) {
      setBulkDeleteConfirm(false);
      setError(err instanceof Error ? err.message : 'Unable to delete selected teachers.');
    } finally {
      setDeletingBulk(false);
    }
  }

  function openNewForm() {
    setEditingId(null);
    setEmployeeCode('');
    setName('');
    setDepartment(hodCourse ?? DEPARTMENT_NAMES[0]);
    setDesignation('Assistant Professor');
    setEmail('');
    setActive(true);
    setFormError(null);
    setShowForm(true);
  }

  function openEditForm(t: Teacher) {
    setEditingId(t.id);
    setEmployeeCode(t.employeeCode);
    setName(t.name);
    setDepartment(t.department);
    setDesignation(t.designation);
    setEmail(t.email);
    setActive(t.active);
    setFormError(null);
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!employeeCode.trim() || !name.trim()) {
      setFormError('Employee code and full name are required.');
      return;
    }
    setSaving(true);
    try {
      await api.upsertTeacher({
        id: editingId ?? undefined,
        employeeCode: employeeCode.trim().toUpperCase(),
        name: name.trim(),
        department: department.trim(),
        designation: designation.trim(),
        email: email.trim(),
        active,
      });
      setShowForm(false);
      await loadTeachers();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save teacher.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <LargePageHeader
        title="Teachers"
        subtitle={
          hodCourse
            ? `Manage ${hodCourse} faculty profiles, bulk Excel imports, and browse shared college faculty.`
            : 'Manage teaching staff profiles and portal logins across all 14 departments.'
        }
        actions={
          <Button variant="primary" onClick={openNewForm}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add teacher</span>
          </Button>
        }
      />

      {!loading && !error && teachers.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Panel className="p-4 sm:p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-10 h-10 rounded-[12px] bg-[#EEF2FF] text-[#4338CA] ring-1 ring-inset ring-[#C7D2FE]/80 flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#0C1322]">Total faculty</p>
                <p className="text-[12px] text-[#0C1322]/55">Shown in current scope</p>
              </div>
            </div>
            <p className="font-heading text-[28px] font-bold text-[#0C1322] leading-none tabular-nums">
              {teachers.length}
            </p>
          </Panel>
          <Panel className="p-4 sm:p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-10 h-10 rounded-[12px] bg-[#ECFDF5] text-[#047857] ring-1 ring-inset ring-[#A7F3D0]/80 flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#0C1322]">Active logins</p>
                <p className="text-[12px] text-[#0C1322]/55">Portal access enabled</p>
              </div>
            </div>
            <p className="font-heading text-[28px] font-bold text-[#047857] leading-none tabular-nums">
              {teachers.filter((t) => t.login?.active).length}
            </p>
          </Panel>
          <Panel className="p-4 sm:p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-10 h-10 rounded-[12px] bg-[#FFFBEB] text-[#B45309] ring-1 ring-inset ring-[#FDE68A]/90 flex items-center justify-center shrink-0">
                <UserPlus className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#0C1322]">Pending login</p>
                <p className="text-[12px] text-[#0C1322]/55">No sign-in issued yet</p>
              </div>
            </div>
            <p className="font-heading text-[28px] font-bold text-[#B45309] leading-none tabular-nums">
              {teachers.filter((t) => !t.login && !(isHod && t.isOwnDepartment === false)).length}
            </p>
          </Panel>
        </div>
      )}

      <TeacherImportPanel onImported={loadTeachers} lockedDepartment={hodCourse} />

      {/* Search & Filter Toolbar */}
      <Panel className="p-4 sm:p-5 space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(!isHod || directoryScope === 'college') && (
            <SelectField
              ariaLabel="Filter teachers by department"
              label="Department"
              value={deptFilter}
              onChange={setDeptFilter}
              options={[
                { value: 'ALL', label: 'All departments' },
                ...departments.map((d) => ({ value: d, label: d })),
              ]}
            />
          )}
          <SelectField
            ariaLabel="Filter teachers by teaching year"
            label="Year taught"
            value={yearFilter}
            onChange={setYearFilter}
            options={[
              { value: 'ALL', label: 'All years (FY, SY, TY)' },
              ...yearOptions.map((lvl) => ({ value: lvl, label: lvl })),
              { value: 'UNASSIGNED', label: 'Not assigned yet' },
            ]}
          />
          <SelectField
            ariaLabel="Filter teachers by semester"
            label="Semester"
            value={semesterFilter}
            onChange={setSemesterFilter}
            options={[
              { value: 'ALL', label: 'All semesters' },
              ...semesterOptions.map((s) => ({ value: s, label: s })),
            ]}
          />
          <div className={isHod && directoryScope === 'own' ? 'sm:col-span-2 lg:col-span-2' : ''}>
            <label
              htmlFor="teachers-search-input"
              className="block text-[12px] font-medium text-[#0C1322]/65 mb-1"
            >
              Search
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#0C1322]/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="teachers-search-input"
                type="search"
                aria-label="Search teachers by name, code, or email"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, code, or email…"
                className="w-full min-h-[44px] pl-10 pr-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[13px] text-[#0C1322] placeholder:text-[#0C1322]/45 focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none transition-all"
              />
            </div>
          </div>
        </div>

        {(isHod || hasActiveFilters) && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#0C1322]/[0.06]">
            {isHod ? (
              <div className="flex flex-wrap items-center gap-3">
                <SegmentedControl<'own' | 'college'>
                  ariaLabel="Faculty scope"
                  value={directoryScope}
                  onChange={(next) => {
                    setDirectoryScope(next);
                    setDeptFilter('ALL');
                  }}
                  options={[
                    { value: 'own', label: 'My department' },
                    { value: 'college', label: 'College directory' },
                  ]}
                />
                {visitingCountInView > 0 && (
                  <span className="text-[12px] font-semibold text-[#B45309] tabular-nums">
                    {visitingCountInView} visiting (OE/shared)
                  </span>
                )}
              </div>
            ) : (
              <span className="text-[12px] font-medium text-[#0C1322]/55 tabular-nums">
                Showing {filteredTeachers.length} of {teachers.length} teachers
                {visitingCountInView > 0 && (
                  <span className="text-[#B45309] font-semibold">
                    {' '}
                    · {visitingCountInView} visiting from other depts
                  </span>
                )}
              </span>
            )}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-[12px] font-semibold text-[#0B6E75] hover:text-[#08565C] inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear filters</span>
              </button>
            )}
          </div>
        )}
      </Panel>

      {loading && <LoadingState label="Loading faculty records…" rows={5} />}
      {!loading && error && <ErrorState message={error} onRetry={loadTeachers} />}

      {!loading && !error && filteredTeachers.length === 0 && (
        <EmptyState
          title="No matching faculty"
          description="No teachers match your search, department, year, or semester filter."
          actionLabel="Clear filters"
          onAction={clearFilters}
        />
      )}

      {notice && (
        <div
          role="status"
          className="rounded-[14px] bg-[#ECFDF5] px-4 py-3 text-[14px] text-[#047857] flex items-center justify-between gap-3"
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[12px] font-semibold text-[#047857]/75 hover:text-[#047857] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {selectedIds.length > 0 && (
        <Panel className="p-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 bg-[#F4FBFB] border border-[#0B6E75]/25">
          <span className="text-[13px] font-semibold text-[#0B6E75] tabular-nums">
            {selectedIds.length} teacher{selectedIds.length === 1 ? '' : 's'} selected
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="danger"
              size="sm"
              disabled={deletingBulk}
              onClick={() => setBulkDeleteConfirm(true)}
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Delete selected</span>
            </Button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-[12px] font-medium text-[#0C1322]/60 hover:text-[#0C1322] px-2 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </Panel>
      )}

      {!loading && !error && filteredTeachers.length > 0 && (
        <Panel className="overflow-hidden">
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-[14px]">
              <thead className="bg-[#F7F8F5] text-[12px] font-semibold text-[#0C1322]/60">
                <tr>
                  <th className="py-3 pl-5 pr-2 w-10">
                    <input
                      type="checkbox"
                      aria-label="Select all teachers"
                      checked={allSelectableSelected}
                      ref={(el) => {
                        if (el) {
                          el.indeterminate = !allSelectableSelected && someSelectableSelected;
                        }
                      }}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 accent-[#0B6E75] cursor-pointer"
                    />
                  </th>
                  <th className="py-3 px-4">Faculty</th>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Years &amp; subjects</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Staff sign-in</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0C1322]/[0.06]">
                {filteredTeachers.map((t) => {
                  const isSharedReadOnly = isHod && t.isOwnDepartment === false;
                  const isSelected = selectedSet.has(t.id);
                  const visiting = getVisitingInfo(t);
                  const isIncomingVisiting = Boolean(visiting?.isIncoming);
                  return (
                    <tr
                      key={t.id}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-[#F4FBFB]'
                          : isIncomingVisiting
                          ? 'bg-[#FFFBEB]/45 hover:bg-[#FFFBEB]/75'
                          : 'hover:bg-[#F9FAF8]'
                      }`}
                    >
                      <td className="py-3.5 pl-5 pr-2">
                        {!isSharedReadOnly && (
                          <input
                            type="checkbox"
                            aria-label={`Select ${t.name}`}
                            checked={isSelected}
                            onChange={() => toggleSelectOne(t.id)}
                            className="w-4 h-4 accent-[#0B6E75] cursor-pointer"
                          />
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <InitialsAvatar
                            name={t.name}
                            size="sm"
                            tone={isIncomingVisiting ? 'amber' : 'teal'}
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-[13.5px] text-[#0F172A] truncate">
                              {t.name}
                              {isIncomingVisiting && visiting && (
                                <span className="ml-1.5 text-[12px] font-bold text-[#B45309]">
                                  ({visiting.shortHomeDept})
                                </span>
                              )}
                            </p>
                            <p className="text-[12px] text-[#64748B] truncate">
                              {t.email || 'No email on file'}
                              {visiting?.isIncoming
                                ? ` · Visiting from ${visiting.shortHomeDept}`
                                : visiting && !visiting.isIncoming
                                ? ` · ${visiting.badgeLabel}`
                                : isSharedReadOnly
                                ? ' · Shared faculty'
                                : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-[13px] font-medium text-[#475569] tabular-nums whitespace-nowrap">
                        {t.employeeCode}
                      </td>
                      <td className="py-3.5 px-4 text-[#334155]">
                        <p className={isIncomingVisiting ? 'font-semibold text-[#92400E]' : 'font-medium text-[#0F172A]'}>
                          {t.department}
                        </p>
                        <p className="text-[12px] text-[#64748B]">{t.designation}</p>
                      </td>
                      <td className="py-3.5 px-4 max-w-[340px]">
                        {(() => {
                          const mappings = t.taughtMappings ?? [];
                          const inDept = activeDeptContext
                            ? mappings.filter((m) => isSameDepartment(m.course, activeDeptContext))
                            : mappings.filter((m) => isSameDepartment(m.course, t.department));
                          const outDept = activeDeptContext
                            ? mappings.filter((m) => !isSameDepartment(m.course, activeDeptContext))
                            : mappings.filter((m) => !isSameDepartment(m.course, t.department));
                          if (inDept.length === 0 && outDept.length === 0) {
                            return <span className="text-[12px] text-[#94A3B8]">Unassigned</span>;
                          }
                          return (
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {t.assignedLevels && t.assignedLevels.length > 0 && (
                                  <div className="flex items-center gap-1">
                                    {sortClassLevels(t.assignedLevels).map((lvl) => (
                                      <YearBadge key={lvl} level={lvl} size="xs" variant="solid" />
                                    ))}
                                  </div>
                                )}
                                {inDept.length > 0 && (
                                  <p className="text-[12px] leading-snug text-[#334155]">
                                    {inDept.slice(0, 3).map((m, i) => (
                                      <span key={`${m.level}-${m.subjectName}-${i}`}>
                                        {i > 0 && <span className="text-[#CBD5E1] mx-1">·</span>}
                                        <span className={isIncomingVisiting ? 'text-[#92400E] font-medium' : 'font-medium text-[#0F172A]'}>
                                          {m.subjectName}
                                        </span>
                                        {m.subjectType !== 'Core' && (
                                          <span className="ml-1 text-[11px] font-semibold text-[#0B6E75]">
                                            {m.subjectType}
                                          </span>
                                        )}
                                      </span>
                                    ))}
                                    {inDept.length > 3 && (
                                      <span className="ml-1 text-[11.5px] text-[#94A3B8] tabular-nums">
                                        +{inDept.length - 3}
                                      </span>
                                    )}
                                  </p>
                                )}
                              </div>
                              {outDept.length > 0 && (
                                <p className="text-[11.5px] text-[#4338CA] leading-snug">
                                  <span className="font-semibold">Also in: </span>
                                  {outDept.slice(0, 2).map((m, i) => (
                                    <span key={`out-${m.course}-${m.level}-${m.subjectName}-${i}`}>
                                      {i > 0 && <span className="text-[#A5B4FC] mx-1">·</span>}
                                      <span className="font-medium">
                                        {m.className ?? `${m.level} ${shortDepartmentLabel(m.course)}`}
                                      </span>
                                      <span className="text-[#4338CA]/80"> ({m.subjectName})</span>
                                    </span>
                                  ))}
                                  {outDept.length > 2 && (
                                    <span className="ml-1 text-[#6366F1] tabular-nums">
                                      +{outDept.length - 2} more
                                    </span>
                                  )}
                                </p>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`text-[12.5px] font-semibold ${
                            t.active ? 'text-[#047857]' : 'text-[#64748B]'
                          }`}
                        >
                          {t.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {isSharedReadOnly ? (
                          <span className="text-[12px] text-[#94A3B8]">Home dept</span>
                        ) : t.login ? (
                          <div>
                            <span
                              className={`text-[12px] font-semibold ${
                                t.login.active ? 'text-[#0B6E75]' : 'text-[#64748B]'
                              }`}
                            >
                              {t.login.active ? 'Has login' : 'Deactivated'}
                            </span>
                            <p className="text-[12px] text-[#64748B] mt-0.5 truncate max-w-[180px]">
                              {t.login.email}
                            </p>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setLoginDialog({ teacher: t, action: 'create' })}
                            className="text-[12.5px] font-semibold text-[#0B6E75] hover:text-[#08565C] cursor-pointer whitespace-nowrap"
                          >
                            Create login
                          </button>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        {isSharedReadOnly ? (
                          <span className="text-[12px] text-[#0C1322]/40">View only</span>
                        ) : (
                          <TeacherActionsMenu
                            teacher={t}
                            onEdit={() => openEditForm(t)}
                            onLoginAction={(action) => setLoginDialog({ teacher: t, action })}
                            onDelete={() => setDeleteTarget(t)}
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile stacked rows */}
          <div className="md:hidden divide-y divide-[#0C1322]/[0.06]">
            {filteredTeachers.map((t) => {
              const isSharedReadOnly = isHod && t.isOwnDepartment === false;
              const isSelected = selectedSet.has(t.id);
              const visiting = getVisitingInfo(t);
              const isIncomingVisiting = Boolean(visiting?.isIncoming);
              return (
                <div
                  key={t.id}
                  className={`p-4 flex items-start justify-between gap-3 ${
                    isSelected
                      ? 'bg-[#F4FBFB]'
                      : isIncomingVisiting
                      ? 'bg-[#FFFBEB]/50'
                      : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {!isSharedReadOnly && (
                      <input
                        type="checkbox"
                        aria-label={`Select ${t.name}`}
                        checked={isSelected}
                        onChange={() => toggleSelectOne(t.id)}
                        className="mt-2.5 w-4 h-4 accent-[#0B6E75] cursor-pointer shrink-0"
                      />
                    )}
                    <InitialsAvatar
                      name={t.name}
                      size="md"
                      tone={isIncomingVisiting ? 'navy' : 'auto'}
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-[15px] font-semibold text-[#0C1322] truncate">{t.name}</p>
                        {isIncomingVisiting && visiting && (
                          <span className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-bold bg-[#FEF3C7] text-[#92400E] ring-1 ring-inset ring-[#F59E0B]/40">
                            ({visiting.shortHomeDept})
                          </span>
                        )}
                      </div>
                      <p className="text-[12px] text-[#0C1322]/55 truncate">
                        {t.email || 'No email on file'}
                        {visiting?.isIncoming && visiting.detailText
                          ? ` · ${visiting.detailText}`
                          : isSharedReadOnly
                          ? ' · Shared'
                          : ''}
                      </p>
                      <p className="text-[12px] text-[#0C1322]/65 tabular-nums">
                        {t.employeeCode} · {t.department}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {visiting && (
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              visiting.isIncoming
                                ? 'bg-[#FFFBEB] text-[#B45309] ring-1 ring-inset ring-[#FDE68A]'
                                : 'bg-[#E6F4F5] text-[#08565C] ring-1 ring-inset ring-[#99DCE0]/70'
                            }`}
                          >
                            {visiting.badgeLabel}
                          </span>
                        )}
                        {t.assignedLevels &&
                          sortClassLevels(t.assignedLevels).map((lvl) => (
                            <YearBadge key={lvl} level={lvl} size="xs" variant="solid" />
                          ))}
                        <StatusPill tone={t.active ? 'green' : 'neutral'}>
                          {t.active ? 'Active' : 'Inactive'}
                        </StatusPill>
                        {!isSharedReadOnly && t.login && (
                          <StatusPill tone={t.login.active ? 'teal' : 'neutral'}>
                            {t.login.active ? 'Has login' : 'Deactivated'}
                          </StatusPill>
                        )}
                      </div>
                    </div>
                  </div>
                  {!isSharedReadOnly && (
                    <TeacherActionsMenu
                      teacher={t}
                      onEdit={() => openEditForm(t)}
                      onLoginAction={(action) => setLoginDialog({ teacher: t, action })}
                      onDelete={() => setDeleteTarget(t)}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </Panel>
      )}

      {/* Add / Edit Teacher Sheet */}
      <Sheet
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editingId ? 'Edit faculty profile' : 'Add faculty member'}
        description="Leave institutional email blank if not yet assigned."
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowForm(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="teacher-profile-form"
              variant="primary"
              loading={saving}
              loadingLabel="Saving…"
            >
              {editingId ? 'Update faculty' : 'Save faculty'}
            </Button>
          </>
        }
      >
        <form id="teacher-profile-form" onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-[12px] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] text-[#BE123C]">
              {formError}
            </div>
          )}
          <FloatingField
            id="t-code"
            label="Employee code"
            hint="Example: SIES-F155"
            uppercaseValue
            value={employeeCode}
            onChange={(e) => setEmployeeCode(e.target.value)}
            required
          />
          <FloatingField
            id="t-name"
            label="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <FloatingField
            id="t-email"
            type="email"
            label="Institutional email (optional)"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField
              id="t-dept"
              label="Department"
              value={hodCourse ?? department}
              disabled={Boolean(hodCourse)}
              onChange={setDepartment}
              options={departments.map((d) => ({ value: d, label: d }))}
            />
            <FloatingField
              id="t-desig"
              label="Designation"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
            />
          </div>
          <label className="min-h-[44px] flex items-center gap-2.5 text-[14px] font-medium text-[#0C1322] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="w-4 h-4 accent-[#0B6E75] rounded"
            />
            <span>Active for current academic year</span>
          </label>
        </form>
      </Sheet>

      {loginDialog && (
        <TeacherLoginSheet
          {...loginDialog}
          onClose={() => setLoginDialog(null)}
          onLoginChanged={(login) =>
            setTeachers((current) =>
              current.map((teacher) =>
                teacher.id === loginDialog.teacher.id ? { ...teacher, login } : teacher
              )
            )
          }
        />
      )}

      <ConfirmSheet
        open={deleteTarget !== null}
        onClose={() => (deletingSingle ? undefined : setDeleteTarget(null))}
        onConfirm={() => {
          if (deleteTarget) void handleDeleteSingle(deleteTarget);
        }}
        loading={deletingSingle}
        title="Delete teacher?"
        description={
          deleteTarget
            ? !isHod
              ? `Permanently delete "${deleteTarget.name}" (${deleteTarget.employeeCode})? This also removes their subject assignments, login account, and any feedback responses linked to them.`
              : `Delete "${deleteTarget.name}" (${deleteTarget.employeeCode})? Their subject assignments and login account will be removed. Teachers with existing feedback responses can only be deleted by Admin.`
            : ''
        }
        confirmLabel="Delete teacher"
        tone="danger"
      />

      <ConfirmSheet
        open={bulkDeleteConfirm}
        onClose={() => (deletingBulk ? undefined : setBulkDeleteConfirm(false))}
        onConfirm={() => void handleBulkDelete()}
        loading={deletingBulk}
        title={`Delete ${selectedIds.length} selected teacher${selectedIds.length === 1 ? '' : 's'}?`}
        description={
          !isHod
            ? 'Permanently removes the selected faculty profiles along with their subject assignments, login accounts, and any linked student feedback responses.'
            : 'Removes selected faculty profiles from your department along with their assignments and logins. Any teacher who already has submitted feedback will be skipped automatically.'
        }
        confirmLabel="Delete selected"
        tone="danger"
      />
    </div>
  );
}
