import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Edit3, Link2, Lock, Plus, RefreshCw, Search, X } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import {
  SUBJECT_TYPES,
  TEACHING_MODES,
  type AcademicClass,
  type BmsArea,
  type BmsRole,
  type ClassLevel,
  type Subject,
  type SubjectType,
  type Teacher,
  type TeachingAssignment,
  type TeachingMode,
} from '../../types';
import { BMS_AREAS, BMS_ROLES, formatBmsSubjectTag, isBmsClass } from '../../../shared/bmsElectives';
import {
  DEPARTMENT_NAMES,
  isSameDepartment,
  shortDepartmentLabel,
} from '../../../shared/departments';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import {
  Button,
  FloatingField,
  LargePageHeader,
  Panel,
  SelectField,
  SEMESTER_OPTIONS,
  Sheet,
  sortClassLevels,
  SPRING_SNAPPY,
  StatusPill,
  YEAR_LEVEL_ORDER,
  YearBadge,
} from '../../components/ui';

const ACADEMIC_YEAR = '2026-27';

type QuickFilter = 'all' | 'unassigned' | 'oe_elective' | 'visiting';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const tokens = query
    .trim()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  if (tokens.length === 0 || !text) return <>{text}</>;
  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  const parts = text.split(pattern);
  return (
    <>
      {parts.map((part, idx) =>
        tokens.some((tok) => tok.toLowerCase() === part.toLowerCase()) ? (
          <mark
            key={idx}
            className="rounded-[3px] bg-[#FEF08A] text-[#0C1322] px-0.5 font-semibold"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </>
  );
}

function matchesAssignmentQuery(
  cls: AcademicClass | undefined,
  sub: Subject,
  subAssignments: TeachingAssignment[],
  teacherById: Map<string, Teacher>,
  rawQuery: string
): boolean {
  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;

  const hasVisiting = subAssignments.some((a) => {
    const t = teacherById.get(a.teacherId);
    return Boolean(cls && t && !isSameDepartment(t.department, cls.course));
  });
  const isUnassigned = subAssignments.length === 0;

  const parts: string[] = [
    sub.code,
    sub.name,
    sub.semester,
    sub.subjectType,
    sub.electiveGroup ?? '',
    sub.bmsRole ?? '',
    sub.bmsArea ?? '',
    cls?.name ?? '',
    cls?.course ?? '',
    cls ? shortDepartmentLabel(cls.course) : '',
    cls?.level ?? '',
    cls?.division ?? '',
    isUnassigned ? 'unassigned' : 'mapped assigned',
    hasVisiting || cls?.readOnly ? 'visiting shared cross cross-dept cross-department' : '',
  ];

  for (const a of subAssignments) {
    const t = teacherById.get(a.teacherId);
    parts.push(a.batch ?? '', a.teachingMode);
    if (t) {
      parts.push(
        t.name,
        t.employeeCode,
        t.department,
        shortDepartmentLabel(t.department)
      );
    }
  }

  const haystack = parts.join(' ').toLowerCase();
  return tokens.every((tok) => haystack.includes(tok));
}

export function AdminAssignmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [assignments, setAssignments] = useState<TeachingAssignment[]>([]);
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchDraft, setSearchDraft] = useState(initialQuery);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [yearFilter, setYearFilter] = useState<string>('ALL');
  const [semesterFilter, setSemesterFilter] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [savedId, setSavedId] = useState<string | null>(null);
  const [savingSubjectId, setSavingSubjectId] = useState<string | null>(null);
  const [addingSubjectId, setAddingSubjectId] = useState<string | null>(null);
  const [replacingSubjectId, setReplacingSubjectId] = useState<string | null>(null);

  const [addTeacherIds, setAddTeacherIds] = useState<Record<string, string>>({});
  const [addTeachingModes, setAddTeachingModes] = useState<Record<string, TeachingMode>>({});
  const [addBatches, setAddBatches] = useState<Record<string, string>>({});
  const [replaceTeacherIds, setReplaceTeacherIds] = useState<Record<string, string>>({});
  const [replaceTeachingModes, setReplaceTeachingModes] = useState<Record<string, TeachingMode>>({});
  const [replaceBatches, setReplaceBatches] = useState<Record<string, string>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [editSubType, setEditSubType] = useState<SubjectType>('Core');
  const [editSubGroup, setEditSubGroup] = useState('');
  const [editSubBmsRole, setEditSubBmsRole] = useState<string>('');
  const [editSubBmsArea, setEditSubBmsArea] = useState<string>('');
  const [savingSubjectType, setSavingSubjectType] = useState(false);
  const [editSubjectError, setEditSubjectError] = useState<string | null>(null);

  const loadData = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError(null);
    try {
      const res = await api.getAssignments();
      setAssignments(res.assignments);
      setClasses(res.classes);
      setSubjects(res.subjects);
      setTeachers(res.teachers);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load teaching assignments.');
      return false;
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const paramQ = searchParams.get('q') ?? '';
    setSearchDraft(paramQ);
    setSearchQuery(paramQ);
  }, [searchParams]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function applySearch(value: string) {
    const trimmed = value.trim();
    setSearchQuery(trimmed);
    const next = new URLSearchParams(searchParams);
    if (trimmed) next.set('q', trimmed);
    else next.delete('q');
    setSearchParams(next, { replace: true });
  }

  const classById = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const teacherById = useMemo(() => new Map(teachers.map((t) => [t.id, t])), [teachers]);

  const assignmentsBySubjectKey = useMemo(() => {
    const map = new Map<string, TeachingAssignment[]>();
    for (const a of assignments) {
      if (a.academicYear !== ACADEMIC_YEAR) continue;
      const key = `${a.subjectId}::${a.classId}`;
      const list = map.get(key) ?? [];
      list.push(a);
      map.set(key, list);
    }
    return map;
  }, [assignments]);

  const departmentOptions = useMemo(() => {
    const names = new Set<string>([
      ...DEPARTMENT_NAMES,
      ...classes.map((c) => c.course),
    ]);
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [classes]);

  const yearOptions = useMemo(() => {
    const levels = new Set<ClassLevel>(classes.map((c) => c.level));
    const sorted = sortClassLevels(levels);
    return sorted.length > 0 ? sorted : (['FY', 'SY', 'TY'] as ClassLevel[]);
  }, [classes]);

  const semesterOptions = useMemo(() => {
    const sems = new Set<string>([
      ...SEMESTER_OPTIONS,
      ...subjects.map((s) => s.semester),
    ]);
    return Array.from(sems).sort();
  }, [subjects]);

  const availableClasses = useMemo(() => {
    return classes.filter((c) => {
      if (deptFilter !== 'ALL' && !isSameDepartment(c.course, deptFilter)) return false;
      if (yearFilter !== 'ALL' && c.level !== yearFilter) return false;
      return true;
    });
  }, [classes, deptFilter, yearFilter]);

  const assignedSubjectKeys = useMemo(() => {
    const set = new Set<string>();
    for (const [key, list] of assignmentsBySubjectKey.entries()) {
      if (list.length > 0) set.add(key);
    }
    return set;
  }, [assignmentsBySubjectKey]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    deptFilter !== 'ALL' ||
    yearFilter !== 'ALL' ||
    semesterFilter !== 'ALL' ||
    classFilter !== 'ALL' ||
    quickFilter !== 'all';

  function clearFilters() {
    setSearchDraft('');
    setSearchQuery('');
    setDeptFilter('ALL');
    setYearFilter('ALL');
    setSemesterFilter('ALL');
    setClassFilter('ALL');
    setQuickFilter('all');
    const next = new URLSearchParams(searchParams);
    next.delete('q');
    setSearchParams(next, { replace: true });
  }

  const baseFilteredSubjects = useMemo(() => {
    return subjects.filter((s) => {
      const cls = classById.get(s.classId);
      const subAssignments = assignmentsBySubjectKey.get(`${s.id}::${s.classId}`) ?? [];
      if (deptFilter !== 'ALL') {
        const classMatch = Boolean(cls && isSameDepartment(cls.course, deptFilter));
        const teacherDeptMatch = subAssignments.some((a) => {
          const t = teacherById.get(a.teacherId);
          return Boolean(t && isSameDepartment(t.department, deptFilter));
        });
        if (!classMatch && !teacherDeptMatch) return false;
      }
      if (yearFilter !== 'ALL' && cls?.level !== yearFilter) return false;
      if (semesterFilter !== 'ALL' && s.semester !== semesterFilter) return false;
      if (classFilter !== 'ALL' && s.classId !== classFilter) return false;
      if (!matchesAssignmentQuery(cls, s, subAssignments, teacherById, searchQuery)) return false;
      return true;
    });
  }, [
    subjects,
    classById,
    teacherById,
    assignmentsBySubjectKey,
    deptFilter,
    yearFilter,
    semesterFilter,
    classFilter,
    searchQuery,
  ]);

  const quickCounts = useMemo(() => {
    let unassigned = 0;
    let oeElective = 0;
    let visiting = 0;
    for (const s of baseFilteredSubjects) {
      const cls = classById.get(s.classId);
      const subAssignments = assignmentsBySubjectKey.get(`${s.id}::${s.classId}`) ?? [];
      if (subAssignments.length === 0) unassigned += 1;
      if (s.subjectType !== 'Core') oeElective += 1;
      const hasVisiting =
        Boolean(cls?.readOnly) ||
        subAssignments.some((a) => {
          const t = teacherById.get(a.teacherId);
          return Boolean(cls && t && !isSameDepartment(t.department, cls.course));
        });
      if (hasVisiting) visiting += 1;
    }
    return {
      all: baseFilteredSubjects.length,
      unassigned,
      oe_elective: oeElective,
      visiting,
    };
  }, [baseFilteredSubjects, classById, teacherById, assignmentsBySubjectKey]);

  const groupedByClass = useMemo(() => {
    const levelRank = new Map(YEAR_LEVEL_ORDER.map((lvl, idx) => [lvl, idx]));
    const filtered = baseFilteredSubjects.filter((s) => {
      const cls = classById.get(s.classId);
      const subAssignments = assignmentsBySubjectKey.get(`${s.id}::${s.classId}`) ?? [];
      if (quickFilter === 'unassigned') return subAssignments.length === 0;
      if (quickFilter === 'oe_elective') return s.subjectType !== 'Core';
      if (quickFilter === 'visiting') {
        return (
          Boolean(cls?.readOnly) ||
          subAssignments.some((a) => {
            const t = teacherById.get(a.teacherId);
            return Boolean(cls && t && !isSameDepartment(t.department, cls.course));
          })
        );
      }
      return true;
    });
    const map = new Map<string, Subject[]>();
    for (const sub of filtered) {
      const list = map.get(sub.classId) ?? [];
      list.push(sub);
      map.set(sub.classId, list);
    }
    return Array.from(map.entries())
      .map(([classId, classSubjects]) => ({
        cls: classById.get(classId) ?? null,
        classId,
        subjects: classSubjects,
      }))
      .sort((a, b) => {
        const readOnlyDiff = Number(Boolean(a.cls?.readOnly)) - Number(Boolean(b.cls?.readOnly));
        if (readOnlyDiff !== 0) return readOnlyDiff;
        const courseDiff = (a.cls?.course ?? '').localeCompare(b.cls?.course ?? '');
        if (courseDiff !== 0) return courseDiff;
        const lvlDiff =
          (levelRank.get(a.cls?.level ?? 'FY') ?? 99) -
          (levelRank.get(b.cls?.level ?? 'FY') ?? 99);
        if (lvlDiff !== 0) return lvlDiff;
        return (a.cls?.name ?? '').localeCompare(b.cls?.name ?? '');
      });
  }, [baseFilteredSubjects, classById, teacherById, assignmentsBySubjectKey, quickFilter]);

  const totalShownSubjects = useMemo(
    () => groupedByClass.reduce((n, g) => n + g.subjects.length, 0),
    [groupedByClass]
  );
  const totalShownMappings = useMemo(
    () =>
      groupedByClass.reduce(
        (n, g) =>
          n +
          g.subjects.reduce(
            (m, s) => m + (assignmentsBySubjectKey.get(`${s.id}::${s.classId}`)?.length ?? 0),
            0
          ),
        0
      ),
    [groupedByClass, assignmentsBySubjectKey]
  );

  function clearRowError(subjectId: string) {
    setRowErrors((current) => {
      const next = { ...current };
      delete next[subjectId];
      return next;
    });
  }

  function showSaved(subjectId: string) {
    setSavedId(subjectId);
    window.setTimeout(() => setSavedId((current) => (current === subjectId ? null : current)), 2000);
  }

  async function handleAssign(
    subject: Subject,
    teacherId: string,
    teachingMode: TeachingMode,
    batch: string,
    addAnother: boolean
  ) {
    if (!teacherId) return;
    setSavingSubjectId(subject.id);
    clearRowError(subject.id);
    try {
      await api.saveAssignment({
        classId: subject.classId,
        semester: subject.semester,
        subjectId: subject.id,
        teacherId,
        academicYear: ACADEMIC_YEAR,
        batch: batch.trim().toUpperCase() || null,
        teachingMode,
        addAnother,
      });
      const reloaded = await loadData(false);
      if (reloaded) {
        setAddTeacherIds((current) => ({ ...current, [subject.id]: '' }));
        setAddTeachingModes((current) => ({ ...current, [subject.id]: 'Lecture + Practical' }));
        setAddBatches((current) => ({ ...current, [subject.id]: '' }));
        setReplaceTeacherIds((current) => ({ ...current, [subject.id]: '' }));
        setReplaceTeachingModes((current) => ({ ...current, [subject.id]: 'Lecture + Practical' }));
        setReplaceBatches((current) => ({ ...current, [subject.id]: '' }));
        setAddingSubjectId(null);
        setReplacingSubjectId(null);
        showSaved(subject.id);
      }
    } catch (err) {
      setRowErrors((current) => ({
        ...current,
        [subject.id]: err instanceof Error ? err.message : 'Failed to update assignment.',
      }));
    } finally {
      setSavingSubjectId(null);
    }
  }

  async function handleClearAssignment(subject: Subject, assignmentId: string) {
    setSavingSubjectId(subject.id);
    clearRowError(subject.id);
    try {
      await api.deleteAssignment(assignmentId);
      const reloaded = await loadData(false);
      if (reloaded) showSaved(subject.id);
    } catch (err) {
      const message =
        err instanceof ApiError && err.status === 409 && err.code === 'IN_USE'
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Failed to remove assignment.';
      setRowErrors((current) => ({ ...current, [subject.id]: message }));
    } finally {
      setSavingSubjectId(null);
    }
  }

  const editingSubjectClass = editingSubject
    ? classes.find((c) => c.id === editingSubject.classId) ?? null
    : null;
  const editingSubjectClassIsBms = Boolean(editingSubjectClass && isBmsClass(editingSubjectClass));

  function openEditSubject(sub: Subject) {
    setEditSubjectError(null);
    setEditingSubject(sub);
    setEditSubType(sub.subjectType);
    setEditSubGroup(sub.electiveGroup ?? '');
    setEditSubBmsRole(sub.bmsRole ?? '');
    setEditSubBmsArea(sub.bmsArea ?? '');
  }

  async function handleSaveSubjectType(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSubject) return;
    setEditSubjectError(null);
    const cleanGroup = editSubType === 'Core' ? null : editSubGroup.trim() || null;
    if (editSubType === 'Elective' && !cleanGroup) {
      setEditSubjectError('Elective subjects must have a choice group.');
      return;
    }
    if (
      editingSubjectClassIsBms &&
      ((editSubBmsRole && !editSubBmsArea) || (!editSubBmsRole && editSubBmsArea))
    ) {
      setEditSubjectError('Select both a BMS role and a BMS area, or leave both empty.');
      return;
    }
    setSavingSubjectType(true);
    try {
      await api.updateSubject(editingSubject.id, {
        subjectType: editSubType,
        electiveGroup: cleanGroup,
        bmsRole: editingSubjectClassIsBms && editSubBmsRole ? (editSubBmsRole as BmsRole) : null,
        bmsArea: editingSubjectClassIsBms && editSubBmsArea ? (editSubBmsArea as BmsArea) : null,
      });
      const updatedId = editingSubject.id;
      setEditingSubject(null);
      await loadData(false);
      showSaved(updatedId);
    } catch (err) {
      setEditSubjectError(err instanceof Error ? err.message : 'Failed to update subject type.');
    } finally {
      setSavingSubjectType(false);
    }
  }

  return (
    <div className="space-y-6">
      <LargePageHeader
        title="Assignments"
        subtitle="Map class subjects to assigned faculty members for academic year 2026–27."
      />

      {!loading && !error && (
        <Panel className="p-4 sm:p-5 space-y-3.5">
          {/* Universal Search Bar + Search Button */}
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              applySearch(searchDraft);
              searchInputRef.current?.focus();
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-[#0C1322]/45 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                id="assignments-universal-search"
                type="search"
                value={searchDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchDraft(val);
                  setSearchQuery(val);
                  if (val === '') {
                    const next = new URLSearchParams(searchParams);
                    next.delete('q');
                    setSearchParams(next, { replace: true });
                  }
                }}
                placeholder="Search any teacher, subject, code, class, OE, or visiting faculty…"
                aria-label="Search assignments by teacher, subject, code, class, or department"
                className="w-full h-[42px] pl-10 pr-20 rounded-[10px] bg-[#F7F8F5] border border-[#0C1322]/[0.11] text-[13.5px] text-[#0C1322] placeholder:text-[#0C1322]/45 focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/12 outline-none transition-colors"
              />
              {searchDraft ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchDraft('');
                    applySearch('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="w-7 h-7 rounded-[7px] absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center text-[#0C1322]/45 hover:text-[#0C1322] hover:bg-[#0C1322]/[0.06] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-[5px] bg-white border border-[#0C1322]/[0.1] text-[10.5px] font-medium text-[#0C1322]/45 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                  /
                </kbd>
              )}
            </div>
            <Button type="submit" variant="navy" className="h-[42px] shrink-0 whitespace-nowrap">
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>Search</span>
            </Button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <SelectField
              id="assign-dept-filter"
              ariaLabel="Filter assignments by department"
              label="Department"
              value={deptFilter}
              onChange={(val) => {
                setDeptFilter(val);
                setClassFilter('ALL');
              }}
              options={[
                { value: 'ALL', label: 'All departments' },
                ...departmentOptions.map((d) => ({ value: d, label: d })),
              ]}
            />
            <SelectField
              id="assign-year-filter"
              ariaLabel="Filter assignments by year"
              label="Year level"
              value={yearFilter}
              onChange={(val) => {
                setYearFilter(val);
                setClassFilter('ALL');
              }}
              options={[
                { value: 'ALL', label: 'All years (FY, SY, TY)' },
                ...yearOptions.map((lvl) => ({ value: lvl, label: lvl })),
              ]}
            />
            <SelectField
              id="assign-sem-filter"
              ariaLabel="Filter assignments by semester"
              label="Semester"
              value={semesterFilter}
              onChange={setSemesterFilter}
              options={[
                { value: 'ALL', label: 'All semesters' },
                ...semesterOptions.map((s) => ({ value: s, label: s })),
              ]}
            />
            <SelectField
              id="assign-class-filter"
              ariaLabel="Filter assignments by class"
              label="Class"
              value={classFilter}
              onChange={setClassFilter}
              options={[
                { value: 'ALL', label: `All classes (${availableClasses.length})` },
                ...availableClasses.map((c) => ({ value: c.id, label: c.name })),
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#0C1322]/[0.06]">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick assignment filters">
              {(
                [
                  { id: 'all', label: 'All', count: quickCounts.all },
                  { id: 'unassigned', label: 'Unassigned', count: quickCounts.unassigned },
                  { id: 'oe_elective', label: 'OE & Elective', count: quickCounts.oe_elective },
                  { id: 'visiting', label: 'Visiting / Cross-dept', count: quickCounts.visiting },
                ] as const
              ).map((tab) => {
                const active = quickFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setQuickFilter(tab.id)}
                    className={`min-h-[32px] px-2.5 rounded-[8px] text-[12.5px] font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-white text-[#0C1322]/75 border-[#0C1322]/[0.1] hover:bg-[#F1F5F9] hover:text-[#0C1322]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`tabular-nums text-[11.5px] ${
                        active ? 'text-white/70' : 'text-[#0C1322]/45'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-[12px] font-medium text-[#0C1322]/55 tabular-nums">
                {totalShownSubjects} subject{totalShownSubjects === 1 ? '' : 's'} · {totalShownMappings} mapping
                {totalShownMappings === 1 ? '' : 's'}
                {searchQuery.trim() ? ` matching “${searchQuery.trim()}”` : ''}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-[12px] font-semibold text-[#0B6E75] hover:text-[#08565C] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        </Panel>
      )}

      {loading && <LoadingState label="Loading subject-teacher mappings…" rows={5} />}
      {!loading && error && <ErrorState message={error} onRetry={() => void loadData()} />}

      {!loading && !error && groupedByClass.length === 0 && (
        <EmptyState
          title={hasActiveFilters ? 'No matching subjects' : 'No subjects found'}
          description={
            hasActiveFilters
              ? 'No subjects match your selected department, year, semester, or unassigned filter.'
              : 'Add subjects under Classes and subjects before mapping teachers.'
          }
          actionLabel={hasActiveFilters ? 'Clear filters' : undefined}
          onAction={hasActiveFilters ? clearFilters : undefined}
        />
      )}

      {!loading && !error && groupedByClass.length > 0 && (
        <div className="space-y-6">
          {groupedByClass.map(({ cls, classId, subjects: classSubjects }) => {
            const mappedCount = classSubjects.filter((s) =>
              assignedSubjectKeys.has(`${s.id}::${s.classId}`)
            ).length;
            return (
            <section key={classId} aria-label={cls?.name ?? 'Class subjects'}>
              <div className="px-1 pb-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {cls && <YearBadge level={cls.level} size="md" variant="solid" />}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-heading text-[18px] sm:text-[19px] font-bold text-[#0C1322] leading-tight">
                        <HighlightText text={cls?.name ?? 'Unknown class'} query={searchQuery} />
                      </h2>
                      {cls?.readOnly && (
                        <StatusPill
                          tone="amber"
                          icon={<Lock className="w-3 h-3" aria-hidden="true" />}
                        >
                          Shared · {shortDepartmentLabel(cls.course)}
                        </StatusPill>
                      )}
                    </div>
                    {cls && (
                      <p className="text-[12px] text-[#0C1322]/55 mt-0.5">
                        <HighlightText text={cls.course} query={searchQuery} /> · Division {cls.division}
                        {cls.readOnly ? ' · Your department faculty teaching here (view only)' : ''}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-[12.5px] font-semibold tabular-nums">
                  <span
                    className={
                      mappedCount === classSubjects.length
                        ? 'text-[#047857]'
                        : mappedCount > 0
                        ? 'text-[#0B6E75]'
                        : 'text-[#64748B]'
                    }
                  >
                    {mappedCount} / {classSubjects.length} mapped
                  </span>
                </div>
              </div>

              <Panel className="divide-y divide-[#0C1322]/[0.06] overflow-hidden">
                {classSubjects.map((sub) => {
                  const currentAssignments = assignments.filter(
                    (a) =>
                      a.subjectId === sub.id &&
                      a.classId === sub.classId &&
                      a.academicYear === ACADEMIC_YEAR
                  );
                  const isSaving = savingSubjectId === sub.id;
                  const isAdding = addingSubjectId === sub.id;
                  const isReplacing = replacingSubjectId === sub.id;

                  const addTeacherId = addTeacherIds[sub.id] ?? '';
                  const addTeachingMode = addTeachingModes[sub.id] ?? 'Lecture + Practical';
                  const addBatch = addBatches[sub.id] ?? '';
                  const replaceTeacherId = replaceTeacherIds[sub.id] ?? '';
                  const replaceTeachingMode =
                    replaceTeachingModes[sub.id] ?? 'Lecture + Practical';
                  const replaceBatch = replaceBatches[sub.id] ?? '';

                  const assignmentsForBatch = (batch: string) => {
                    const normalized = batch.trim().toUpperCase() || null;
                    return currentAssignments.filter(
                      (assignment) => assignment.batch === normalized
                    );
                  };
                  const addAssignedIds = new Set(
                    assignmentsForBatch(addBatch).map((item) => item.teacherId)
                  );
                  const replaceAssignedIds = new Set(
                    assignmentsForBatch(replaceBatch).map((item) => item.teacherId)
                  );
                  const availableAddTeachers = teachers.filter(
                    (teacher) => teacher.active && !addAssignedIds.has(teacher.id)
                  );
                  const availableReplaceTeachers = teachers.filter(
                    (teacher) => teacher.active && !replaceAssignedIds.has(teacher.id)
                  );

                  const groupedAssignments = [
                    ...currentAssignments.reduce((groups, assignment) => {
                      const key = assignment.batch ?? '';
                      const group = groups.get(key) ?? [];
                      group.push(assignment);
                      groups.set(key, group);
                      return groups;
                    }, new Map<string, TeachingAssignment[]>()),
                  ].sort(([a], [b]) => {
                    if (!a) return -1;
                    if (!b) return 1;
                    return a.localeCompare(b);
                  });

                  const isReadOnly = Boolean(cls?.readOnly || sub.readOnly);

                  return (
                    <div key={sub.id} className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[12px] font-semibold text-[#0B6E75] tabular-nums">
                              <HighlightText text={sub.code} query={searchQuery} />
                            </span>
                            <h3 className="font-heading text-[15.5px] font-bold text-[#0C1322]">
                              <HighlightText text={sub.name} query={searchQuery} />
                            </h3>
                            <StatusPill tone="neutral">{sub.semester}</StatusPill>
                            {sub.bmsRole && sub.bmsArea ? (
                              <StatusPill tone={sub.bmsRole === 'Major' ? 'teal' : 'purple'}>
                                {formatBmsSubjectTag(sub.bmsRole, sub.bmsArea)}
                              </StatusPill>
                            ) : sub.subjectType !== 'Core' && (
                              <StatusPill tone={sub.subjectType === 'OE' ? 'teal' : 'purple'}>
                                {sub.electiveGroup
                                  ? `${sub.subjectType} · ${sub.electiveGroup}`
                                  : sub.subjectType}
                              </StatusPill>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {savedId === sub.id ? (
                            <StatusPill
                              tone="green"
                              icon={<Check className="w-3.5 h-3.5" aria-hidden="true" />}
                            >
                              Saved
                            </StatusPill>
                          ) : currentAssignments.length > 0 ? (
                            <StatusPill
                              tone="teal"
                              icon={<Link2 className="w-3.5 h-3.5" aria-hidden="true" />}
                            >
                              <span className="tabular-nums">
                                {currentAssignments.length} mapped
                              </span>
                            </StatusPill>
                          ) : (
                            <StatusPill tone="purple">Unassigned</StatusPill>
                          )}

                          {isReadOnly ? (
                            <span className="text-[12px] font-medium text-[#0C1322]/45 px-2">
                              View only
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditSubject(sub)}
                                className="min-h-[34px] px-2.5 rounded-[8px] border border-[#0C1322]/[0.1] text-[12.5px] font-medium inline-flex items-center gap-1.5 bg-white hover:bg-[#F1F5F9] text-[#0C1322] transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Type</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  clearRowError(sub.id);
                                  setReplacingSubjectId(null);
                                  setAddingSubjectId(isAdding ? null : sub.id);
                                }}
                                aria-expanded={isAdding}
                                className={`min-h-[34px] px-2.5 rounded-[8px] border text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                  isAdding
                                    ? 'bg-[#E6F4F5] border-[#0B6E75]/30 text-[#08565C]'
                                    : 'bg-white border-[#0C1322]/[0.1] hover:bg-[#F1F5F9] text-[#0C1322]'
                                }`}
                              >
                                <Plus
                                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                    isAdding ? 'rotate-45 text-[#0B6E75]' : ''
                                  }`}
                                  aria-hidden="true"
                                />
                                <span>Add teacher</span>
                              </button>

                              {currentAssignments.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    clearRowError(sub.id);
                                    setAddingSubjectId(null);
                                    setReplacingSubjectId(isReplacing ? null : sub.id);
                                  }}
                                  aria-expanded={isReplacing}
                                  className={`min-h-[34px] px-2.5 rounded-[8px] border text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                    isReplacing
                                      ? 'bg-[#E6F4F5] border-[#0B6E75]/30 text-[#08565C]'
                                      : 'bg-white border-[#0C1322]/[0.1] hover:bg-[#F1F5F9] text-[#0C1322]'
                                  }`}
                                >
                                  <RefreshCw
                                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                      isReplacing ? 'rotate-180 text-[#0B6E75]' : ''
                                    }`}
                                    aria-hidden="true"
                                  />
                                  <span>Replace</span>
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      {/* Assigned teacher chips grouped by batch */}
                      {currentAssignments.length > 0 ? (
                        <div
                          className="space-y-2.5"
                          aria-label={`Teachers assigned to ${sub.code}`}
                        >
                          {groupedAssignments.map(([batch, group]) => (
                            <div key={batch || 'whole-class'} className="space-y-1.5">
                              <p className="text-[11.5px] font-medium text-[#0C1322]/50">
                                {batch ? `Batch ${batch}` : 'Whole class'}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {group.map((assignment) => {
                                  const teacher = teacherById.get(assignment.teacherId);
                                  const teacherName = teacher?.name ?? 'Unknown teacher';
                                  const isCrossDept = Boolean(
                                    cls && teacher && !isSameDepartment(teacher.department, cls.course)
                                  );
                                  const shortHome = teacher ? shortDepartmentLabel(teacher.department) : '';
                                  const chipReadOnly = isReadOnly || Boolean(assignment.readOnly);
                                  return (
                                    <span
                                      key={assignment.id}
                                      className={`inline-flex items-center gap-2 rounded-[8px] pl-2.5 py-1 text-[13px] font-medium border ${
                                        chipReadOnly ? 'pr-2.5' : 'pr-1'
                                      } ${
                                        isCrossDept
                                          ? 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]'
                                          : 'bg-[#F0F9F9] text-[#08565C] border-[#BFE6E8]'
                                      }`}
                                      title={
                                        isCrossDept && teacher
                                          ? `${teacherName} is from ${teacher.department}${
                                              sub.subjectType !== 'Core'
                                                ? ` (teaching ${sub.subjectType})`
                                                : ''
                                            }`
                                          : undefined
                                      }
                                    >
                                      <span className="truncate max-w-[340px]">
                                        <span className="font-semibold text-[#0C1322]">
                                          <HighlightText text={teacherName} query={searchQuery} />
                                        </span>
                                        {isCrossDept && shortHome && (
                                          <span className="ml-1 font-bold text-[#B45309]">
                                            (<HighlightText text={shortHome} query={searchQuery} />)
                                          </span>
                                        )}
                                        <span
                                          className={
                                            isCrossDept ? 'text-[#92400E]/85' : 'text-[#08565C]/80'
                                          }
                                        >
                                          {' · '}
                                          {isCrossDept && sub.subjectType !== 'Core'
                                            ? `${sub.subjectType} · ${assignment.teachingMode}`
                                            : isCrossDept
                                            ? `Visiting · ${assignment.teachingMode}`
                                            : assignment.teachingMode}
                                        </span>
                                      </span>
                                      {!chipReadOnly && (
                                        <button
                                          type="button"
                                          onClick={() => handleClearAssignment(sub, assignment.id)}
                                          disabled={isSaving}
                                          aria-label={`Remove ${teacherName} from ${sub.code}`}
                                          className={`w-6 h-6 rounded-[6px] flex items-center justify-center hover:bg-[#FFF1F2] hover:text-[#BE123C] disabled:opacity-40 transition-colors cursor-pointer ${
                                            isCrossDept ? 'text-[#92400E]/70' : 'text-[#08565C]/70'
                                          }`}
                                        >
                                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                      )}
                                    </span>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                          {currentAssignments.length >= 2 && (
                            <p className="text-[12px] text-[#0C1322]/55">
                              Students evaluate each assigned teacher separately.
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-[13px] text-[#0C1322]/50">
                          No teacher assigned yet.
                        </p>
                      )}

                      {/* Expandable Add Teacher form */}
                      <AnimatePresence initial={false}>
                        {isAdding && (
                          <motion.form
                            key="add-form"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={SPRING_SNAPPY}
                            className="overflow-hidden"
                            onSubmit={(event) => {
                              event.preventDefault();
                              void handleAssign(sub, addTeacherId, addTeachingMode, addBatch, true);
                            }}
                          >
                            <div className="pt-2 rounded-[16px] bg-[#F7F8F5] p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                              <div className="sm:col-span-5">
                                <SelectField
                                  id={`add-teacher-${sub.id}`}
                                  label="Teacher"
                                  placeholder={
                                    availableAddTeachers.length > 0
                                      ? 'Select teacher'
                                      : 'No other active teachers'
                                  }
                                  value={addTeacherId}
                                  onChange={(val) => {
                                    clearRowError(sub.id);
                                    setAddTeacherIds((current) => ({ ...current, [sub.id]: val }));
                                  }}
                                  disabled={isSaving || availableAddTeachers.length === 0}
                                  options={availableAddTeachers.map((teacher) => {
                                    const cross = Boolean(cls && !isSameDepartment(teacher.department, cls.course));
                                    return {
                                      value: teacher.id,
                                      label: cross
                                        ? `${teacher.name} (${shortDepartmentLabel(teacher.department)})`
                                        : teacher.name,
                                      description: cross
                                        ? `${teacher.department} · Visiting faculty`
                                        : teacher.department,
                                    };
                                  })}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label
                                  htmlFor={`add-batch-${sub.id}`}
                                  className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5"
                                >
                                  Batch
                                </label>
                                <input
                                  id={`add-batch-${sub.id}`}
                                  value={addBatch}
                                  maxLength={10}
                                  onChange={(event) =>
                                    setAddBatches((current) => ({
                                      ...current,
                                      [sub.id]: event.target.value.toUpperCase(),
                                    }))
                                  }
                                  placeholder="Optional"
                                  disabled={isSaving}
                                  className="w-full min-h-[46px] px-3 rounded-[12px] bg-white border border-[#0C1322]/[0.1] text-[14px] uppercase text-[#0C1322] focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <SelectField
                                  id={`add-mode-${sub.id}`}
                                  label="Teaching mode"
                                  value={addTeachingMode}
                                  onChange={(val) =>
                                    setAddTeachingModes((current) => ({
                                      ...current,
                                      [sub.id]: val as TeachingMode,
                                    }))
                                  }
                                  disabled={isSaving || availableAddTeachers.length === 0}
                                  options={TEACHING_MODES.map((mode) => ({
                                    value: mode,
                                    label: mode,
                                  }))}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <Button
                                  type="submit"
                                  variant="primary"
                                  fullWidth
                                  disabled={isSaving || !addTeacherId}
                                  loading={isSaving}
                                  loadingLabel="Saving…"
                                >
                                  Add
                                </Button>
                              </div>
                            </div>
                          </motion.form>
                        )}
                      </AnimatePresence>

                      {/* Expandable Replace Teacher form */}
                      <AnimatePresence initial={false}>
                        {currentAssignments.length > 0 && isReplacing && (
                          <motion.div
                            key="replace-form"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={SPRING_SNAPPY}
                            className="overflow-hidden"
                          >
                            <div className="rounded-[16px] bg-[#F7F8F5] p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                              <div className="sm:col-span-5">
                                <SelectField
                                  id={`replace-teacher-${sub.id}`}
                                  label="Replace with"
                                  placeholder="Select active teacher"
                                  value={replaceTeacherId}
                                  onChange={(val) => {
                                    clearRowError(sub.id);
                                    setReplaceTeacherIds((current) => ({
                                      ...current,
                                      [sub.id]: val,
                                    }));
                                  }}
                                  disabled={isSaving}
                                  options={availableReplaceTeachers.map((teacher) => {
                                    const cross = Boolean(cls && !isSameDepartment(teacher.department, cls.course));
                                    return {
                                      value: teacher.id,
                                      label: cross
                                        ? `${teacher.name} (${shortDepartmentLabel(teacher.department)})`
                                        : teacher.name,
                                      description: cross
                                        ? `${teacher.department} · Visiting faculty`
                                        : teacher.department,
                                    };
                                  })}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label
                                  htmlFor={`replace-batch-${sub.id}`}
                                  className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5"
                                >
                                  Batch
                                </label>
                                <input
                                  id={`replace-batch-${sub.id}`}
                                  value={replaceBatch}
                                  maxLength={10}
                                  onChange={(event) => {
                                    clearRowError(sub.id);
                                    setReplaceBatches((current) => ({
                                      ...current,
                                      [sub.id]: event.target.value.toUpperCase(),
                                    }));
                                    setReplaceTeacherIds((current) => ({
                                      ...current,
                                      [sub.id]: '',
                                    }));
                                  }}
                                  placeholder="Optional"
                                  disabled={isSaving}
                                  className="w-full min-h-[46px] px-3 rounded-[12px] bg-white border border-[#0C1322]/[0.1] text-[14px] uppercase text-[#0C1322] focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <SelectField
                                  id={`replace-mode-${sub.id}`}
                                  label="Teaching mode"
                                  value={replaceTeachingMode}
                                  onChange={(val) =>
                                    setReplaceTeachingModes((current) => ({
                                      ...current,
                                      [sub.id]: val as TeachingMode,
                                    }))
                                  }
                                  disabled={isSaving}
                                  options={TEACHING_MODES.map((mode) => ({
                                    value: mode,
                                    label: mode,
                                  }))}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <Button
                                  type="button"
                                  variant="navy"
                                  fullWidth
                                  onClick={() =>
                                    void handleAssign(
                                      sub,
                                      replaceTeacherId,
                                      replaceTeachingMode,
                                      replaceBatch,
                                      false
                                    )
                                  }
                                  disabled={isSaving || !replaceTeacherId}
                                  loading={isSaving}
                                  loadingLabel="Saving…"
                                >
                                  Replace
                                </Button>
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {rowErrors[sub.id] && (
                        <p
                          role="alert"
                          className="rounded-[12px] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] font-medium text-[#BE123C]"
                        >
                          {rowErrors[sub.id]}
                        </p>
                      )}
                    </div>
                  );
                })}
              </Panel>
            </section>
            );
          })}
        </div>
      )}

      <Sheet
        open={editingSubject !== null}
        onClose={() => setEditingSubject(null)}
        title="Set subject type"
        description={editingSubject ? `${editingSubject.code} · ${editingSubject.name}` : undefined}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setEditingSubject(null)}
              disabled={savingSubjectType}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="assign-edit-subject-type"
              variant="primary"
              loading={savingSubjectType}
              loadingLabel="Saving…"
            >
              Save changes
            </Button>
          </>
        }
      >
        <form id="assign-edit-subject-type" onSubmit={handleSaveSubjectType} className="space-y-4">
          {editSubjectError && (
            <div role="alert" className="rounded-[12px] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] text-[#BE123C]">
              {editSubjectError}
            </div>
          )}
          <SelectField
            id="assign-sub-type"
            label="Subject type"
            value={editSubType}
            onChange={(val) => {
              const next = val as SubjectType;
              setEditSubType(next);
              if (next === 'Core') setEditSubGroup('');
            }}
            options={SUBJECT_TYPES.map((t) => ({
              value: t,
              label: t,
              description:
                t === 'Core'
                  ? 'Compulsory for every student'
                  : t === 'OE'
                  ? 'Open elective (group optional)'
                  : 'Requires a choice group',
            }))}
          />
          {editSubType !== 'Core' && (
            <FloatingField
              id="assign-sub-group"
              label={editSubType === 'Elective' ? 'Choice group' : 'Choice group (optional)'}
              hint={
                editSubType === 'Elective'
                  ? 'Required. Example: Elective-1'
                  : 'Leave blank if compulsory OE, or enter e.g. OE-1'
              }
              value={editSubGroup}
              onChange={(e) => setEditSubGroup(e.target.value)}
              maxLength={50}
              required={editSubType === 'Elective'}
            />
          )}
          {editingSubjectClassIsBms && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SelectField
                id="assign-sub-bms-role"
                label="BMS role (optional)"
                value={editSubBmsRole}
                onChange={(val) => {
                  setEditSubBmsRole(val);
                  if (!val) setEditSubBmsArea('');
                }}
                options={[
                  { value: '', label: 'None' },
                  ...BMS_ROLES.map((r) => ({ value: r, label: r })),
                ]}
              />
              <SelectField
                id="assign-sub-bms-area"
                label="BMS area (optional)"
                value={editSubBmsArea}
                onChange={setEditSubBmsArea}
                options={[
                  { value: '', label: 'None' },
                  ...BMS_AREAS.map((a) => ({ value: a, label: a })),
                ]}
              />
            </div>
          )}
        </form>
      </Sheet>
    </div>
  );
}
