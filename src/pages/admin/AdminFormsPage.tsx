import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  Edit2,
  Globe,
  GripVertical,
  Layers,
  Lock,
  Play,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import type { StaffLayoutContext } from '../../components/AdminLayout';
import { DEFAULT_QUESTIONS } from '../../data/mockDb';
import { BulkCreateFormsSheet } from '../../components/BulkCreateFormsSheet';
import { CollegeWideFormSheet } from '../../components/CollegeWideFormSheet';
import { EditCampaignSheet } from '../../components/EditCampaignSheet';
import { DEPARTMENT_NAMES, resolveDepartment } from '../../../shared/departments';
import {
  AI_QUESTION_LIMITS,
  QUESTION_CATEGORIES,
  type AcademicClass,
  type BulkFormCommitPayload,
  type ClassLevel,
  type EvaluationForm,
  type EvaluationQuestion,
  type FormStatus,
} from '../../types';
import {
  EmptyState,
  ErrorState,
  FeedbackStateBadge,
  LoadingState,
} from '../../components/StateBlocks';
import {
  Button,
  ConfirmSheet,
  EASE_SETTLE,
  getDepartmentMonogram,
  getParticipationTone,
  getStreamStyle,
  LargePageHeader,
  Panel,
  SegmentedControl,
  SelectField,
  SEMESTER_OPTIONS,
  sortClassLevels,
  SPRING_SNAPPY,
  StatusPill,
  YEAR_LEVEL_ORDER,
  YearBadge,
} from '../../components/ui';

const SEMESTERS = [...SEMESTER_OPTIONS];

interface CampaignGroup {
  key: string;
  baseTitle: string;
  academicYear: string;
  totalFormsCount: number;
  forms: EvaluationForm[];
  allCampaignForms: EvaluationForm[];
  departments: DepartmentBucket[];
  openCount: number;
  draftCount: number;
  closedCount: number;
  eligibleCount: number;
  submittedCount: number;
  openDate: string;
  closeDate: string;
  minAttendance: number;
  questionCount: number;
}

interface DepartmentBucket {
  course: string;
  shortName: string;
  stream: string;
  levels: ClassLevel[];
  forms: EvaluationForm[];
  openCount: number;
  draftCount: number;
  closedCount: number;
  eligibleCount: number;
  submittedCount: number;
}

function getCampaignBaseTitle(form: EvaluationForm): string {
  const sepIdx = form.title.indexOf(' · ');
  if (sepIdx > 0) {
    const suffix = form.title.slice(sepIdx + 3);
    if (suffix.includes(form.className) || suffix.endsWith(`(${form.semester})`)) {
      return form.title.slice(0, sepIdx).trim();
    }
  }
  return form.title.trim();
}

function getCampaignKey(form: EvaluationForm): string {
  return `${getCampaignBaseTitle(form).toLowerCase()}__${form.academicYear}`;
}

function compareFormOrder(a: EvaluationForm, b: EvaluationForm): number {
  const rank = new Map(YEAR_LEVEL_ORDER.map((lvl, idx) => [lvl, idx]));
  const diffLevel = (rank.get(a.level) ?? 99) - (rank.get(b.level) ?? 99);
  if (diffLevel !== 0) return diffLevel;
  const diffSem = a.semester.localeCompare(b.semester);
  if (diffSem !== 0) return diffSem;
  return a.className.localeCompare(b.className);
}

const AI_PRESETS: Array<{ label: string; instructions: string; count?: number }> = [
  {
    label: 'Practical/lab focus',
    instructions:
      'Include two statements about practical or lab guidance, worded to apply to any teacher.',
  },
  { label: 'Simple language', instructions: 'Use short sentences and everyday words.' },
  {
    label: 'Shorter form (6 questions)',
    instructions: 'Generate six concise statements covering a range of teaching practices.',
    count: 6,
  },
  {
    label: 'Include punctuality',
    instructions: 'Include a statement about punctuality, such as starting class on time.',
  },
];

const REGENERATION_WARNING = 'Regenerating replaces the unsaved questions below.';

type BuilderStep = 'details' | 'questions' | 'review';

export function AdminFormsPage() {
  const { adminUser } = useOutletContext<StaffLayoutContext>();
  const isAdmin = adminUser.role === 'admin';

  const [forms, setForms] = useState<EvaluationForm[]>([]);
  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [canManageForms, setCanManageForms] = useState<boolean>(isAdmin);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [collegeWideConfirm, setCollegeWideConfirm] = useState<'open' | 'closed' | null>(null);
  const [collegeWideBusy, setCollegeWideBusy] = useState(false);
  const [collegeWideSheetOpen, setCollegeWideSheetOpen] = useState(false);

  // Filtering, selection & bulk actions (Admin only)
  const [statusFilter, setStatusFilter] = useState<'all' | FormStatus>('all');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('ALL');
  const [semesterFilter, setSemesterFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkActionConfirm, setBulkActionConfirm] = useState<'delete' | 'draft' | null>(null);
  const [bulkActionBusy, setBulkActionBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<EvaluationForm | null>(null);
  const [deletingSingle, setDeletingSingle] = useState(false);
  const [expandedDepts, setExpandedDepts] = useState<Record<string, boolean>>({});
  const [editingCampaign, setEditingCampaign] = useState<CampaignGroup | null>(null);
  const [campaignConfirm, setCampaignConfirm] = useState<{
    group: CampaignGroup;
    action: 'publish' | 'draft' | 'close' | 'delete';
  } | null>(null);
  const [campaignBusy, setCampaignBusy] = useState(false);

  const [showBuilder, setShowBuilder] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);
  const [builderStep, setBuilderStep] = useState<BuilderStep>('details');
  const [editingFormId, setEditingFormId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [classId, setClassId] = useState('');
  const [semester, setSemester] = useState('Semester III');
  const [academicYear, setAcademicYear] = useState('2026-27');
  const [minAttendance, setMinAttendance] = useState(75);
  const [openDate, setOpenDate] = useState('');
  const [closeDate, setCloseDate] = useState('');
  const [status, setStatus] = useState<FormStatus>('draft');
  const [questions, setQuestions] = useState<EvaluationQuestion[]>(DEFAULT_QUESTIONS);

  // Expanded accordion state per category
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  // AI generation & drag state
  const [aiInstructions, setAiInstructions] = useState('');
  const [aiCount, setAiCount] = useState('');
  const [generatingAI, setGeneratingAI] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState(false);
  const aiRequestId = useRef(0);

  const [builderError, setBuilderError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [srAnnouncement, setSrAnnouncement] = useState('');

  const editingForm = forms.find((form) => form.id === editingFormId);
  const questionsLocked =
    editingForm?.questionsLocked ??
    (!!editingForm && (editingForm.status !== 'draft' || editingForm.submittedCount > 0));
  const builderQuestions = questionsLocked && editingForm ? editingForm.questions : questions;
  const questionEditsDisabled = questionsLocked || generatingAI || saving;

  const loadForms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getForms();
      setForms(res.forms);
      setClasses(res.classes);
      setCanManageForms(res.canManageForms ?? isAdmin);
      setClassId((prev) => prev || res.classes[0]?.id || '');
      const validIds = new Set(res.forms.map((f) => f.id));
      setSelectedIds((prev) => prev.filter((id) => validIds.has(id)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load evaluation forms.');
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadForms();
  }, [loadForms]);

  function resetAI() {
    aiRequestId.current += 1;
    setAiInstructions('');
    setAiCount('');
    setGeneratingAI(false);
    setAiMessage(null);
    setAiError(null);
    setConfirmRegenerateOpen(false);
  }

  function closeBuilder() {
    resetAI();
    setShowBuilder(false);
  }

  function initExpandedCategories(qs: EvaluationQuestion[]) {
    const next: Record<string, boolean> = {};
    for (const cat of QUESTION_CATEGORIES) next[cat] = true;
    for (const q of qs) next[q.category] = true;
    setExpandedCategories(next);
  }

  function openNewBuilder() {
    const initialQuestions = DEFAULT_QUESTIONS.map((q) => ({ ...q }));
    setEditingFormId(null);
    setTitle('');
    setClassId(classes[0]?.id ?? '');
    setSemester('Semester III');
    setAcademicYear('2026-27');
    setMinAttendance(75);
    setOpenDate('');
    setCloseDate('');
    setStatus('draft');
    setQuestions(initialQuestions);
    initExpandedCategories(initialQuestions);
    setBuilderStep('details');
    resetAI();
    setBuilderError(null);
    setShowBuilder(true);
  }

  function openEditBuilder(form: EvaluationForm) {
    const initialQuestions = form.questions.map((q) => ({ ...q }));
    setEditingFormId(form.id);
    setTitle(form.title);
    setClassId(form.classId);
    setSemester(form.semester);
    setAcademicYear(form.academicYear);
    setMinAttendance(form.minAttendance);
    setOpenDate(form.openDate);
    setCloseDate(form.closeDate);
    setStatus(form.status);
    setQuestions(initialQuestions);
    initExpandedCategories(initialQuestions);
    setBuilderStep('details');
    resetAI();
    setBuilderError(null);
    setShowBuilder(true);
  }

  async function runAiGeneration() {
    const selectedClass = classes.find((c) => c.id === classId);
    const requestId = ++aiRequestId.current;
    setGeneratingAI(true);
    setAiError(null);
    setAiMessage(null);
    try {
      const result = await api.generateQuestionsWithAI({
        className: selectedClass?.name ?? 'College Class',
        course: selectedClass?.course ?? 'Undergraduate Course',
        semester,
        academicYear,
        instructions: aiInstructions.trim() || undefined,
        count: aiCount === '' ? undefined : Number(aiCount),
        previousQuestions: questions
          .map(({ text }) => text.trim())
          .filter(
            (text) => text.length > 0 && text.length <= AI_QUESTION_LIMITS.maxPreviousQuestionLength
          )
          .slice(0, AI_QUESTION_LIMITS.maxPreviousQuestions),
      });
      if (requestId !== aiRequestId.current) return;
      setQuestions(result.questions);
      initExpandedCategories(result.questions);
      setAiMessage(
        result.source !== 'mock'
          ? `Generated ${result.questions.length} tailored questions with AI.`
          : `AI didn't return a new set. Loaded ${result.questions.length} questions from the built-in question bank. Custom instructions were not applied.`
      );
    } catch (err) {
      if (requestId === aiRequestId.current) {
        setAiError(err instanceof Error ? err.message : 'AI question generation failed.');
      }
    } finally {
      if (requestId === aiRequestId.current) setGeneratingAI(false);
    }
  }

  function handleGenerateSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (questionEditsDisabled) return;

    const original = editingForm?.questions ?? DEFAULT_QUESTIONS;
    const hasUnsavedQuestions =
      questions.length !== original.length ||
      questions.some((question, index) => {
        const saved = original[index];
        return (
          question.id !== saved.id ||
          question.text !== saved.text ||
          question.category !== saved.category
        );
      });
    if (questions.length > 0 && hasUnsavedQuestions) {
      setConfirmRegenerateOpen(true);
      return;
    }
    void runAiGeneration();
  }

  function updateQuestion(id: string, patch: Partial<EvaluationQuestion>) {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }

  function addManualQuestion(category: string) {
    const newQ: EvaluationQuestion = {
      id: `q-custom-${Date.now()}`,
      category,
      text: 'New evaluation criterion…',
      order: questions.length + 1,
    };
    setQuestions((prev) => [...prev, newQ]);
    setExpandedCategories((prev) => ({ ...prev, [category]: true }));
  }

  function removeQuestion(id: string) {
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  }

  function reorderByIds(sourceId: string, targetId: string) {
    if (sourceId === targetId) return;
    setQuestions((prev) => {
      const srcIdx = prev.findIndex((q) => q.id === sourceId);
      const tgtIdx = prev.findIndex((q) => q.id === targetId);
      if (srcIdx === -1 || tgtIdx === -1) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(srcIdx, 1);
      const targetCategory = prev[tgtIdx].category;
      copy.splice(tgtIdx, 0, { ...moved, category: targetCategory });
      return copy.map((q, idx) => ({ ...q, order: idx + 1 }));
    });
    setSrAnnouncement('Question order updated.');
  }

  function moveQuestionStep(id: string, direction: -1 | 1) {
    setQuestions((prev) => {
      const idx = prev.findIndex((q) => q.id === id);
      const nextIdx = idx + direction;
      if (idx === -1 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy.map((q, i) => ({ ...q, order: i + 1 }));
    });
    setSrAnnouncement(`Moved question ${direction === -1 ? 'up' : 'down'}.`);
  }

  async function handleSaveForm() {
    if (generatingAI || saving) return;
    setBuilderError(null);
    if (!classId) {
      setBuilderError('Select a class.');
      setBuilderStep('details');
      return;
    }
    if (!openDate || !closeDate) {
      setBuilderError('Open date and close date are required.');
      setBuilderStep('details');
      return;
    }
    if (openDate > closeDate) {
      setBuilderError('Close date must be on or after the open date.');
      setBuilderStep('details');
      return;
    }
    if (builderQuestions.length === 0) {
      setBuilderError('Add at least one evaluation question.');
      setBuilderStep('questions');
      return;
    }

    setSaving(true);
    try {
      await api.createOrUpdateForm({
        id: editingFormId ?? undefined,
        title,
        classId,
        semester,
        academicYear,
        minAttendance: Number(minAttendance),
        openDate,
        closeDate,
        status,
        questions: builderQuestions,
      });
      closeBuilder();
      await loadForms();
    } catch (err) {
      setBuilderError(err instanceof Error ? err.message : 'Unable to save form.');
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(formId: string, nextStatus: FormStatus) {
    try {
      await api.updateFormStatus(formId, nextStatus);
      await loadForms();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update form status.');
    }
  }

  async function handleCollegeWideStatus(targetStatus: 'open' | 'closed') {
    setCollegeWideBusy(true);
    setError(null);
    try {
      const result = await api.setCollegeWideFormStatus(targetStatus);
      setCollegeWideConfirm(null);
      const verb = targetStatus === 'open' ? 'Opened' : 'Closed';
      setBulkNotice(
        `${verb} ${result.updatedCount} evaluation form${result.updatedCount === 1 ? '' : 's'} college-wide` +
          (result.skippedCount > 0
            ? ` (skipped ${result.skippedCount} class form${result.skippedCount === 1 ? '' : 's'} missing questions or assigned faculty).`
            : '.')
      );
      await loadForms();
    } catch (err) {
      setCollegeWideConfirm(null);
      setError(err instanceof Error ? err.message : 'Unable to update college-wide form status.');
    } finally {
      setCollegeWideBusy(false);
    }
  }

  async function handleDeleteSingleForm(form: EvaluationForm) {
    setDeletingSingle(true);
    setError(null);
    try {
      await api.deleteForm(form.id, { force: form.submittedCount > 0 });
      setDeleteTarget(null);
      setBulkNotice(`Deleted "${form.title}".`);
      await loadForms();
    } catch (err) {
      setDeleteTarget(null);
      setError(err instanceof Error ? err.message : 'Unable to delete form.');
    } finally {
      setDeletingSingle(false);
    }
  }

  async function handleBulkAction(action: 'publish' | 'draft' | 'close' | 'delete') {
    if (selectedIds.length === 0) return;
    setBulkActionBusy(true);
    setError(null);
    try {
      const result = await api.bulkFormAction(selectedIds, action, {
        force: action === 'delete',
      });
      setBulkActionConfirm(null);
      const count = action === 'delete' ? result.deletedCount : result.updatedCount;
      const label =
        action === 'delete'
          ? 'Deleted'
          : action === 'publish'
          ? 'Published'
          : action === 'draft'
          ? 'Moved to draft'
          : 'Closed';
      const skipDetails =
        result.skippedCount > 0
          ? ` Skipped ${result.skippedCount} form${result.skippedCount === 1 ? '' : 's'} (${result.skipped[0]?.reason ?? 'not eligible'}).`
          : '';
      setBulkNotice(`${label} ${count} form${count === 1 ? '' : 's'}.${skipDetails}`);
      if (action === 'delete') {
        setSelectedIds([]);
      }
      await loadForms();
    } catch (err) {
      setBulkActionConfirm(null);
      setError(err instanceof Error ? err.message : 'Bulk action failed.');
    } finally {
      setBulkActionBusy(false);
    }
  }

  const formStats = useMemo(() => {
    let draft = 0;
    let open = 0;
    let closed = 0;
    for (const f of forms) {
      if (f.status === 'open') open += 1;
      else if (f.status === 'closed') closed += 1;
      else draft += 1;
    }
    return { draft, open, closed };
  }, [forms]);

  const departmentOptions = useMemo(() => {
    const names = new Set<string>([
      ...DEPARTMENT_NAMES,
      ...forms.map((f) => f.course),
      ...classes.map((c) => c.course),
    ]);
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [forms, classes]);

  const yearOptions = useMemo(() => {
    const levels = new Set<ClassLevel>([
      ...forms.map((f) => f.level),
      ...classes.map((c) => c.level),
    ]);
    const sorted = sortClassLevels(levels);
    return sorted.length > 0 ? sorted : (['FY', 'SY', 'TY'] as ClassLevel[]);
  }, [forms, classes]);

  const semesterOptions = useMemo(() => {
    const sems = new Set<string>([
      ...SEMESTER_OPTIONS,
      ...forms.map((f) => f.semester),
    ]);
    return Array.from(sems).sort();
  }, [forms]);

  const hasActiveFilters =
    statusFilter !== 'all' ||
    deptFilter !== 'ALL' ||
    yearFilter !== 'ALL' ||
    semesterFilter !== 'ALL' ||
    searchQuery.trim() !== '';

  function clearAllFilters() {
    setStatusFilter('all');
    setDeptFilter('ALL');
    setYearFilter('ALL');
    setSemesterFilter('ALL');
    setSearchQuery('');
  }

  // Track which campaign keys naturally have >= 2 forms so filtering to 1 dept still renders the campaign card consistently
  const allCampaignFormsByKey = useMemo(() => {
    const map = new Map<string, EvaluationForm[]>();
    for (const f of forms) {
      const key = getCampaignKey(f);
      const list = map.get(key);
      if (list) list.push(f);
      else map.set(key, [f]);
    }
    return map;
  }, [forms]);

  const filteredForms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return forms.filter((f) => {
      if (statusFilter !== 'all' && f.status !== statusFilter) return false;
      if (deptFilter !== 'ALL' && f.course !== deptFilter) return false;
      if (yearFilter !== 'ALL' && f.level !== yearFilter) return false;
      if (semesterFilter !== 'ALL' && f.semester !== semesterFilter) return false;
      if (!q) return true;
      return (
        f.title.toLowerCase().includes(q) ||
        f.className.toLowerCase().includes(q) ||
        f.course.toLowerCase().includes(q) ||
        f.semester.toLowerCase().includes(q)
      );
    });
  }, [forms, statusFilter, deptFilter, yearFilter, semesterFilter, searchQuery]);

  const { campaigns, standaloneForms } = useMemo(() => {
    const groupedFiltered = new Map<string, EvaluationForm[]>();
    for (const f of filteredForms) {
      const key = getCampaignKey(f);
      const list = groupedFiltered.get(key);
      if (list) list.push(f);
      else groupedFiltered.set(key, [f]);
    }

    const campaignList: CampaignGroup[] = [];
    const singles: EvaluationForm[] = [];

    for (const [key, groupForms] of groupedFiltered.entries()) {
      const allInCampaign = allCampaignFormsByKey.get(key) ?? groupForms;
      if (allInCampaign.length < 2) {
        singles.push(...groupForms);
        continue;
      }

      const deptMap = new Map<string, EvaluationForm[]>();
      for (const f of groupForms) {
        const list = deptMap.get(f.course);
        if (list) list.push(f);
        else deptMap.set(f.course, [f]);
      }

      const departments: DepartmentBucket[] = Array.from(deptMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([course, deptForms]) => {
          const def = resolveDepartment(course);
          const sorted = [...deptForms].sort(compareFormOrder);
          let openCount = 0;
          let draftCount = 0;
          let closedCount = 0;
          let eligibleCount = 0;
          let submittedCount = 0;
          for (const df of sorted) {
            if (df.status === 'open') openCount += 1;
            else if (df.status === 'closed') closedCount += 1;
            else draftCount += 1;
            eligibleCount += df.eligibleCount;
            submittedCount += df.submittedCount;
          }
          return {
            course,
            shortName: def?.shortName ?? course,
            stream: def?.stream ?? 'Science',
            levels: sortClassLevels(sorted.map((df) => df.level)),
            forms: sorted,
            openCount,
            draftCount,
            closedCount,
            eligibleCount,
            submittedCount,
          };
        });

      let openCount = 0;
      let draftCount = 0;
      let closedCount = 0;
      let eligibleCount = 0;
      let submittedCount = 0;
      for (const gf of groupForms) {
        if (gf.status === 'open') openCount += 1;
        else if (gf.status === 'closed') closedCount += 1;
        else draftCount += 1;
        eligibleCount += gf.eligibleCount;
        submittedCount += gf.submittedCount;
      }

      const sample = allInCampaign[0];
      campaignList.push({
        key,
        baseTitle: getCampaignBaseTitle(sample),
        academicYear: sample.academicYear,
        totalFormsCount: allInCampaign.length,
        forms: groupForms,
        allCampaignForms: allInCampaign,
        departments,
        openCount,
        draftCount,
        closedCount,
        eligibleCount,
        submittedCount,
        openDate: sample.openDate,
        closeDate: sample.closeDate,
        minAttendance: sample.minAttendance,
        questionCount: sample.questions.length,
      });
    }

    campaignList.sort((a, b) => b.academicYear.localeCompare(a.academicYear) || a.baseTitle.localeCompare(b.baseTitle));
    singles.sort(compareFormOrder);
    return { campaigns: campaignList, standaloneForms: singles };
  }, [filteredForms, allCampaignFormsByKey]);

  // Auto-expand when narrowing down to a few departments (e.g., filtering B.Com or BAMMC)
  const shouldAutoExpandAll =
    deptFilter !== 'ALL' || yearFilter !== 'ALL' || semesterFilter !== 'ALL' || searchQuery.trim() !== '';

  function isDeptExpanded(campaignKey: string, course: string, totalDepts: number): boolean {
    const id = `${campaignKey}::${course}`;
    if (id in expandedDepts) return expandedDepts[id];
    return totalDepts === 1 || (shouldAutoExpandAll && totalDepts <= 4);
  }

  function toggleDeptExpanded(campaignKey: string, course: string, current: boolean) {
    const id = `${campaignKey}::${course}`;
    setExpandedDepts((prev) => ({ ...prev, [id]: !current }));
  }

  function setAllDeptsExpanded(campaign: CampaignGroup, expanded: boolean) {
    setExpandedDepts((prev) => {
      const next = { ...prev };
      for (const d of campaign.departments) {
        next[`${campaign.key}::${d.course}`] = expanded;
      }
      return next;
    });
  }

  async function handleCampaignScopedAction(
    group: CampaignGroup,
    action: 'publish' | 'draft' | 'close' | 'delete'
  ) {
    const ids = group.forms.map((f) => f.id);
    if (ids.length === 0) return;
    setCampaignBusy(true);
    setError(null);
    try {
      const result = await api.bulkFormAction(ids, action, {
        force: action === 'delete',
      });
      setCampaignConfirm(null);
      const count = action === 'delete' ? result.deletedCount : result.updatedCount;
      const label =
        action === 'delete'
          ? 'Deleted'
          : action === 'publish'
          ? 'Published'
          : action === 'draft'
          ? 'Moved to draft'
          : 'Closed';
      const skipDetails =
        result.skippedCount > 0
          ? ` Skipped ${result.skippedCount} (${result.skipped[0]?.reason ?? 'not eligible'}).`
          : '';
      setBulkNotice(`${label} ${count} class form${count === 1 ? '' : 's'} in "${group.baseTitle}".${skipDetails}`);
      if (action === 'delete') {
        const deletedSet = new Set(ids);
        setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
      }
      await loadForms();
    } catch (err) {
      setCampaignConfirm(null);
      setError(err instanceof Error ? err.message : 'Unable to run campaign action.');
    } finally {
      setCampaignBusy(false);
    }
  }

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allFilteredSelected =
    filteredForms.length > 0 && filteredForms.every((f) => selectedSet.has(f.id));
  const someFilteredSelected = filteredForms.some((f) => selectedSet.has(f.id));
  const selectedForms = useMemo(
    () => forms.filter((f) => selectedSet.has(f.id)),
    [forms, selectedSet]
  );
  const selectedProtectedCount = selectedForms.filter((f) => f.submittedCount > 0).length;

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleSelectMany(targetForms: EvaluationForm[]) {
    const allSelected = targetForms.length > 0 && targetForms.every((f) => selectedSet.has(f.id));
    if (allSelected) {
      const drop = new Set(targetForms.map((f) => f.id));
      setSelectedIds((prev) => prev.filter((id) => !drop.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...targetForms.map((f) => f.id)]);
      setSelectedIds([...merged]);
    }
  }

  function toggleSelectAllFiltered() {
    toggleSelectMany(filteredForms);
  }

  const categoriesInUse = Array.from(
    new Set([...QUESTION_CATEGORIES, ...builderQuestions.map((q) => q.category)])
  );
  const selectedClassName = classes.find((c) => c.id === classId)?.name ?? 'No class selected';

  return (
    <div className="space-y-6">
      <div className="sr-only" aria-live="polite">
        {srAnnouncement}
      </div>

      <LargePageHeader
        title="Forms"
        subtitle={
          canManageForms
            ? 'Run one college-wide evaluation campaign across all 14 departments. Students only see their own department teachers.'
            : `Read-only evaluation status for ${adminUser.role === 'hod' ? adminUser.course : 'your department'}. Only college Administration opens or closes the form.`
        }
        actions={
          canManageForms ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                onClick={() => setBulkOpen(true)}
                disabled={saving || classes.length === 0}
              >
                <Layers className="w-4 h-4" aria-hidden="true" />
                <span>Create for all classes</span>
              </Button>
              <Button variant="primary" onClick={openNewBuilder} disabled={saving}>
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Create evaluation form</span>
              </Button>
            </div>
          ) : undefined
        }
      />

      {!canManageForms && (
        <Panel className="p-4 sm:p-5 bg-[#F9FAF8] flex items-start gap-3">
          <Lock className="w-5 h-5 text-[#0B6E75] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-[14px] text-[#0C1322]/75 leading-relaxed">
            One unified feedback form is circulated across the whole college. Your department&apos;s
            live participation appears below; only college Administration can create, open, or close
            forms.
          </p>
        </Panel>
      )}

      {canManageForms && !loading && !error && (
        <Panel tone="navy" className="rounded-[24px] p-6 sm:p-7 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-1.5 min-w-0">
              <p className="text-[12px] font-semibold text-[#5EEAD4]">
                Unified college-wide form control
              </p>
              <h2 className="font-heading text-[22px] sm:text-[26px] font-bold text-white leading-tight">
                {forms.length === 0
                  ? 'Launch your single college-wide form'
                  : formStats.open > 0
                  ? `Live across ${formStats.open} of ${forms.length} class forms`
                  : 'Feedback cycle is currently paused'}
              </h2>
              <p className="text-[13px] text-white/70 max-w-2xl">
                {forms.length === 0
                  ? 'Create one shared question set and circulate it everywhere. Students only see their own department and teachers.'
                  : 'Students sign in with their roll number and evaluate only their own department teachers.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                variant="secondary"
                disabled={collegeWideBusy || classes.length === 0}
                onClick={() => setCollegeWideSheetOpen(true)}
                className="whitespace-nowrap shrink-0"
              >
                <Globe className="w-4 h-4 text-[#0B6E75]" aria-hidden="true" />
                <span>Circulate one form</span>
              </Button>
              {forms.length > 0 && (
                <>
                  <Button
                    variant="primary"
                    disabled={collegeWideBusy || formStats.draft + formStats.closed === 0}
                    onClick={() => setCollegeWideConfirm('open')}
                    className="whitespace-nowrap shrink-0"
                  >
                    <Play className="w-4 h-4" aria-hidden="true" />
                    <span>Publish all</span>
                  </Button>
                  <Button
                    variant="amber"
                    disabled={collegeWideBusy || formStats.open === 0}
                    onClick={() => setCollegeWideConfirm('closed')}
                    className="whitespace-nowrap shrink-0"
                  >
                    <Square className="w-4 h-4" aria-hidden="true" />
                    <span>Close all</span>
                  </Button>
                </>
              )}
            </div>
          </div>

          {forms.length > 0 && (
            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/[0.09]">
              <div className="rounded-[14px] bg-white/[0.06] border border-white/[0.06] px-4 py-2.5">
                <p className="text-[11px] font-medium text-white/55">Open</p>
                <p className="font-heading text-[22px] font-bold text-[#6EE7B7] tabular-nums leading-tight">
                  {formStats.open}
                </p>
              </div>
              <div className="rounded-[14px] bg-white/[0.06] border border-white/[0.06] px-4 py-2.5">
                <p className="text-[11px] font-medium text-white/55">Draft</p>
                <p className="font-heading text-[22px] font-bold text-[#A5B4FC] tabular-nums leading-tight">
                  {formStats.draft}
                </p>
              </div>
              <div className="rounded-[14px] bg-white/[0.06] border border-white/[0.06] px-4 py-2.5">
                <p className="text-[11px] font-medium text-white/55">Closed</p>
                <p className="font-heading text-[22px] font-bold text-[#FCD34D] tabular-nums leading-tight">
                  {formStats.closed}
                </p>
              </div>
            </div>
          )}
        </Panel>
      )}

      {bulkNotice && (
        <div
          role="status"
          className="rounded-[16px] bg-[#ECFDF5] px-4 py-3.5 text-[#047857] text-[14px] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{bulkNotice}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss bulk form notice"
            onClick={() => setBulkNotice(null)}
            className="text-[#047857]/70 hover:text-[#047857] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Stepped Form Builder */}
      <AnimatePresence initial={false}>
        {showBuilder && (
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={SPRING_SNAPPY}
            aria-labelledby="form-builder-heading"
          >
            <Panel className="p-5 sm:p-7 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#0C1322]/[0.07]">
                <div>
                  <h2
                    id="form-builder-heading"
                    className="font-heading text-[22px] font-bold text-[#0C1322]"
                  >
                    {editingFormId ? 'Edit evaluation form' : 'New evaluation form'}
                  </h2>
                  <p className="text-[13px] text-[#0C1322]/55 mt-0.5">
                    {questionsLocked
                      ? 'Questions are locked because this form has been opened or already has feedback.'
                      : 'Configure schedule, customize criteria, then review before saving.'}
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={closeBuilder} disabled={saving}>
                  Close
                </Button>
              </div>

              <div className="flex justify-start">
                <SegmentedControl<BuilderStep>
                  ariaLabel="Form builder steps"
                  value={builderStep}
                  onChange={setBuilderStep}
                  options={[
                    { value: 'details', label: 'Details' },
                    { value: 'questions', label: `Questions (${builderQuestions.length})` },
                    { value: 'review', label: 'Review' },
                  ]}
                />
              </div>

              {builderError && (
                <div
                  role="alert"
                  className="rounded-[14px] bg-[#FFF1F2] px-4 py-3 text-[#BE123C] text-[14px] flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{builderError}</span>
                </div>
              )}

              <AnimatePresence mode="wait" initial={false}>
                {builderStep === 'details' && (
                  <motion.div
                    key="step-details"
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={SPRING_SNAPPY}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
                  >
                    <div className="sm:col-span-2 lg:col-span-3">
                      <label
                        htmlFor="form-title"
                        className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5"
                      >
                        Form title (leave blank to auto-generate)
                      </label>
                      <input
                        id="form-title"
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="End-semester faculty feedback · SY B.Sc. CS (Sem III)"
                        className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] text-[#0C1322] focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none"
                      />
                    </div>

                    <SelectField
                      id="form-class"
                      label="Class"
                      value={classId}
                      onChange={setClassId}
                      options={classes.map((c) => ({ value: c.id, label: c.name }))}
                    />

                    <SelectField
                      id="form-sem"
                      label="Semester"
                      value={semester}
                      onChange={setSemester}
                      options={SEMESTERS.map((s) => ({ value: s, label: s }))}
                    />

                    <div>
                      <label
                        htmlFor="form-min-att"
                        className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5"
                      >
                        Minimum attendance (%)
                      </label>
                      <input
                        id="form-min-att"
                        type="number"
                        min={0}
                        max={100}
                        value={minAttendance}
                        onChange={(e) => setMinAttendance(Number(e.target.value))}
                        className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] tabular-nums text-[#0C1322] focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="form-open-date"
                        className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5"
                      >
                        Open date
                      </label>
                      <input
                        id="form-open-date"
                        type="date"
                        required
                        value={openDate}
                        onChange={(e) => setOpenDate(e.target.value)}
                        className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] tabular-nums text-[#0C1322] focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="form-close-date"
                        className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5"
                      >
                        Close date
                      </label>
                      <input
                        id="form-close-date"
                        type="date"
                        required
                        value={closeDate}
                        onChange={(e) => setCloseDate(e.target.value)}
                        className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] tabular-nums text-[#0C1322] focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none"
                      />
                    </div>

                    <SelectField
                      id="form-status"
                      label="Status"
                      value={status}
                      onChange={(val) => setStatus(val as FormStatus)}
                      options={[
                        { value: 'draft', label: 'Draft' },
                        { value: 'open', label: 'Open' },
                        { value: 'closed', label: 'Closed' },
                      ]}
                    />
                  </motion.div>
                )}

                {builderStep === 'questions' && (
                  <motion.div
                    key="step-questions"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={SPRING_SNAPPY}
                    className="space-y-5"
                  >
                    {questionsLocked && (
                      <div className="rounded-[14px] bg-[#F7F8F5] px-4 py-3 text-[13px] text-[#0C1322]/75 flex items-center gap-2.5">
                        <Lock className="w-4 h-4 text-[#0B6E75] shrink-0" aria-hidden="true" />
                        <span>
                          Questions are locked once the form has been opened or has feedback.
                        </span>
                      </div>
                    )}

                    {/* AI Question Generator */}
                    {!questionsLocked && (
                      <form
                        onSubmit={handleGenerateSubmit}
                        className="rounded-[20px] bg-[#F7F8F5] p-5 space-y-4"
                      >
                        <fieldset disabled={generatingAI || saving} className="min-w-0 space-y-3.5">
                          <legend className="sr-only">AI question settings</legend>
                          <div className="flex items-center gap-2">
                            <Sparkles className="w-4 h-4 text-[#0B6E75]" aria-hidden="true" />
                            <h3 className="font-heading text-[16px] font-bold text-[#0C1322]">
                              Generate questions with AI
                            </h3>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
                            <div>
                              <label
                                htmlFor="ai-instructions"
                                className="block text-[12px] font-medium text-[#0C1322]/65 mb-1"
                              >
                                Instructions (optional)
                              </label>
                              <textarea
                                id="ai-instructions"
                                rows={2}
                                maxLength={AI_QUESTION_LIMITS.maxInstructionsLength}
                                value={aiInstructions}
                                onChange={(e) => setAiInstructions(e.target.value)}
                                aria-describedby="ai-instructions-counter"
                                placeholder="Example: 10 questions, simple language, include 2 about lab guidance…"
                                className="w-full px-3.5 py-2.5 rounded-[12px] bg-white border border-[#0C1322]/[0.1] text-[14px] text-[#0C1322] resize-y outline-none focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14"
                              />
                              <p
                                id="ai-instructions-counter"
                                className="text-right text-[11px] tabular-nums text-[#0C1322]/50 mt-1"
                              >
                                {aiInstructions.length} / {AI_QUESTION_LIMITS.maxInstructionsLength}
                              </p>
                            </div>
                            <div>
                              <label
                                htmlFor="ai-count"
                                className="block text-[12px] font-medium text-[#0C1322]/65 mb-1"
                              >
                                Question count
                              </label>
                              <input
                                id="ai-count"
                                type="number"
                                min={AI_QUESTION_LIMITS.minCount}
                                max={AI_QUESTION_LIMITS.maxCount}
                                step={1}
                                placeholder={String(AI_QUESTION_LIMITS.defaultCount)}
                                value={aiCount}
                                onChange={(e) => setAiCount(e.target.value)}
                                className="w-full min-h-[44px] px-3 rounded-[12px] bg-white border border-[#0C1322]/[0.1] text-[14px] tabular-nums text-[#0C1322] outline-none focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14"
                              />
                              <p className="mt-1 text-[11px] text-[#0C1322]/50">
                                {AI_QUESTION_LIMITS.minCount}–{AI_QUESTION_LIMITS.maxCount} (default{' '}
                                {AI_QUESTION_LIMITS.defaultCount})
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {AI_PRESETS.map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setAiInstructions(preset.instructions);
                                  if (preset.count !== undefined) setAiCount(String(preset.count));
                                }}
                                className="min-h-[36px] px-3 rounded-full bg-white hover:bg-[#E6F4F5] hover:text-[#08565C] text-[12px] font-medium text-[#0C1322] transition-colors cursor-pointer"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <p className="text-[12px] text-[#0C1322]/55">{REGENERATION_WARNING}</p>
                            <Button
                              type="submit"
                              variant="navy"
                              loading={generatingAI}
                              loadingLabel="Generating…"
                            >
                              <Sparkles className="w-4 h-4 text-[#CCE4E7]" aria-hidden="true" />
                              <span>Generate with AI</span>
                            </Button>
                          </div>
                        </fieldset>

                        {aiError && (
                          <div
                            role="alert"
                            className="rounded-[12px] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] text-[#BE123C]"
                          >
                            {aiError}
                          </div>
                        )}
                        {aiMessage && (
                          <div
                            role="status"
                            className="rounded-[12px] bg-[#E6F4F5] px-3.5 py-2.5 text-[13px] text-[#08565C] font-medium"
                          >
                            {aiMessage}
                          </div>
                        )}
                      </form>
                    )}

                    {/* Collapsible Category Accordions */}
                    <fieldset disabled={questionEditsDisabled} className="min-w-0 space-y-3">
                      <legend className="sr-only">Evaluation question list</legend>
                      {categoriesInUse.map((cat) => {
                        const catQuestions = builderQuestions.filter((q) => q.category === cat);
                        const isExpanded = expandedCategories[cat] ?? true;
                        return (
                          <div
                            key={cat}
                            className={`rounded-[18px] border transition-colors overflow-hidden ${
                              isExpanded
                                ? 'border-[#0B6E75]/25 bg-white'
                                : 'border-[#0C1322]/[0.08] bg-[#F9FAF8]'
                            }`}
                          >
                            <div
                              className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                                isExpanded ? 'bg-[#E6F4F5]/55' : 'hover:bg-[#E6F4F5]/35'
                              }`}
                            >
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() =>
                                  setExpandedCategories((prev) => ({
                                    ...prev,
                                    [cat]: !isExpanded,
                                  }))
                                }
                                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <span
                                  className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-colors shrink-0 ${
                                    isExpanded
                                      ? 'bg-[#0B6E75] text-white'
                                      : 'bg-white text-[#0C1322]/60'
                                  }`}
                                >
                                  <ChevronDown
                                    className={`w-4 h-4 transition-transform duration-200 ${
                                      isExpanded ? 'rotate-180' : ''
                                    }`}
                                    aria-hidden="true"
                                  />
                                </span>
                                <h4 className="font-heading text-[15px] font-bold text-[#0C1322] truncate">
                                  {cat}
                                </h4>
                                <StatusPill tone={isExpanded ? 'teal' : 'neutral'}>
                                  <span className="tabular-nums">{catQuestions.length}</span>
                                </StatusPill>
                              </button>

                              {!questionsLocked && (
                                <button
                                  type="button"
                                  onClick={() => addManualQuestion(cat)}
                                  className="min-h-[36px] px-3 rounded-full bg-white hover:bg-[#E6F4F5] text-[12px] font-semibold text-[#0B6E75] inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                                >
                                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Add</span>
                                </button>
                              )}
                            </div>

                            <AnimatePresence initial={false}>
                              {isExpanded && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={SPRING_SNAPPY}
                                  className="overflow-hidden"
                                >
                                  {catQuestions.length === 0 ? (
                                    <p className="px-5 py-4 text-[13px] text-[#0C1322]/50">
                                      No questions in this category yet. Drag a question here or
                                      click Add.
                                    </p>
                                  ) : (
                                    <ul className="divide-y divide-[#0C1322]/[0.06]">
                                      {catQuestions.map((q) => {
                                        const globalIdx = builderQuestions.findIndex(
                                          (item) => item.id === q.id
                                        );
                                        const isDragTarget =
                                          dragOverId === q.id && draggedId !== q.id;
                                        return (
                                          <li
                                            key={q.id}
                                            draggable={!questionEditsDisabled}
                                            onDragStart={() => setDraggedId(q.id)}
                                            onDragOver={(e) => {
                                              if (questionEditsDisabled || !draggedId) return;
                                              e.preventDefault();
                                              setDragOverId(q.id);
                                            }}
                                            onDragLeave={() => setDragOverId(null)}
                                            onDrop={(e) => {
                                              if (questionEditsDisabled) return;
                                              e.preventDefault();
                                              if (draggedId) reorderByIds(draggedId, q.id);
                                              setDraggedId(null);
                                              setDragOverId(null);
                                            }}
                                            onDragEnd={() => {
                                              setDraggedId(null);
                                              setDragOverId(null);
                                            }}
                                            className={`p-3.5 flex flex-col lg:flex-row lg:items-center gap-2.5 transition-colors ${
                                              isDragTarget ? 'bg-[#E6F4F5]' : 'bg-white'
                                            }`}
                                          >
                                            <div className="flex items-center gap-2 flex-1 min-w-0">
                                              <span
                                                aria-hidden="true"
                                                title="Drag to reorder"
                                                className="w-8 h-10 flex items-center justify-center text-[#0C1322]/35 cursor-grab active:cursor-grabbing shrink-0"
                                              >
                                                <GripVertical className="w-4 h-4" />
                                              </span>
                                              <input
                                                type="text"
                                                aria-label={`Question ${globalIdx + 1} text`}
                                                value={q.text}
                                                onChange={(e) =>
                                                  updateQuestion(q.id, { text: e.target.value })
                                                }
                                                className="flex-1 min-h-[42px] px-3 rounded-[10px] bg-[#F7F8F5] border border-[#0C1322]/[0.08] text-[14px] text-[#0C1322] focus:bg-white focus:border-[#0B6E75] outline-none"
                                              />
                                            </div>

                                            <div className="flex items-center gap-1.5 shrink-0 justify-end">
                                              <div className="w-44 sm:w-48">
                                                <SelectField
                                                  size="sm"
                                                  align="right"
                                                  ariaLabel={`Category for question ${globalIdx + 1}`}
                                                  value={q.category}
                                                  disabled={questionEditsDisabled}
                                                  onChange={(val) =>
                                                    updateQuestion(q.id, { category: val })
                                                  }
                                                  options={QUESTION_CATEGORIES.map((cOpt) => ({
                                                    value: cOpt,
                                                    label: cOpt,
                                                  }))}
                                                />
                                              </div>
                                              <button
                                                type="button"
                                                disabled={globalIdx === 0 || questionEditsDisabled}
                                                onClick={() => moveQuestionStep(q.id, -1)}
                                                aria-label="Move question up"
                                                className="w-9 h-9 rounded-[10px] bg-[#F7F8F5] hover:bg-[#EAECE6] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                                              >
                                                <ArrowUp className="w-4 h-4" />
                                              </button>
                                              <button
                                                type="button"
                                                disabled={
                                                  globalIdx === builderQuestions.length - 1 ||
                                                  questionEditsDisabled
                                                }
                                                onClick={() => moveQuestionStep(q.id, 1)}
                                                aria-label="Move question down"
                                                className="w-9 h-9 rounded-[10px] bg-[#F7F8F5] hover:bg-[#EAECE6] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                                              >
                                                <ArrowDown className="w-4 h-4" />
                                              </button>
                                              <button
                                                type="button"
                                                disabled={questionEditsDisabled}
                                                onClick={() => removeQuestion(q.id)}
                                                aria-label="Delete question"
                                                className="w-9 h-9 rounded-[10px] bg-[#F7F8F5] text-[#0C1322]/55 hover:text-[#BE123C] hover:bg-[#FFF1F2] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                                              >
                                                <Trash2 className="w-4 h-4" />
                                              </button>
                                            </div>
                                          </li>
                                        );
                                      })}
                                    </ul>
                                  )}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </fieldset>
                  </motion.div>
                )}

                {builderStep === 'review' && (
                  <motion.div
                    key="step-review"
                    initial={{ opacity: 0, x: 10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 10 }}
                    transition={SPRING_SNAPPY}
                    className="space-y-4"
                  >
                    <div className="rounded-[18px] bg-[#F7F8F5] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-[14px]">
                      <div>
                        <span className="text-[12px] text-[#0C1322]/55 block">Title</span>
                        <span className="font-semibold text-[#0C1322]">
                          {title.trim() || 'Auto-generated on save'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[12px] text-[#0C1322]/55 block">Class &amp; semester</span>
                        <span className="font-semibold text-[#0C1322]">
                          {selectedClassName} · {semester}
                        </span>
                      </div>
                      <div>
                        <span className="text-[12px] text-[#0C1322]/55 block">Status</span>
                        <StatusPill tone={status === 'open' ? 'green' : status === 'draft' ? 'purple' : 'neutral'}>
                          {status.charAt(0).toUpperCase() + status.slice(1)}
                        </StatusPill>
                      </div>
                      <div>
                        <span className="text-[12px] text-[#0C1322]/55 block">Window</span>
                        <span className="font-semibold text-[#0C1322] tabular-nums">
                          {openDate || 'Not set'} to {closeDate || 'Not set'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[12px] text-[#0C1322]/55 block">Minimum attendance</span>
                        <span className="font-semibold text-[#0C1322] tabular-nums">
                          {minAttendance}%
                        </span>
                      </div>
                      <div>
                        <span className="text-[12px] text-[#0C1322]/55 block">Questions</span>
                        <span className="font-semibold text-[#0C1322] tabular-nums">
                          {builderQuestions.length} criteria
                        </span>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="pt-4 border-t border-[#0C1322]/[0.07] flex flex-wrap items-center justify-between gap-3">
                <Button variant="secondary" onClick={closeBuilder} disabled={saving}>
                  Cancel
                </Button>
                <div className="flex flex-wrap items-center gap-2.5">
                  {builderStep === 'details' && (
                    <Button variant="navy" onClick={() => setBuilderStep('questions')}>
                      Next: Questions
                    </Button>
                  )}
                  {builderStep === 'questions' && (
                    <>
                      <Button variant="secondary" onClick={() => setBuilderStep('details')}>
                        Back
                      </Button>
                      <Button variant="navy" onClick={() => setBuilderStep('review')}>
                        Next: Review
                      </Button>
                    </>
                  )}
                  {builderStep === 'review' && (
                    <>
                      <Button variant="secondary" onClick={() => setBuilderStep('questions')}>
                        Back
                      </Button>
                      <Button
                        variant="primary"
                        disabled={saving || generatingAI}
                        loading={saving}
                        loadingLabel="Saving form…"
                        onClick={() => void handleSaveForm()}
                      >
                        {editingFormId ? 'Update form' : 'Save evaluation form'}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </Panel>
          </motion.section>
        )}
      </AnimatePresence>

      {loading && <LoadingState label="Loading evaluation forms…" rows={4} />}
      {!loading && error && <ErrorState message={error} onRetry={loadForms} />}

      {!loading && !error && forms.length === 0 && (
        <EmptyState
          title="No evaluation forms"
          description={
            canManageForms
              ? 'Create an evaluation form for a class and semester to start collecting student feedback.'
              : 'No evaluation form has been published by college Administration for your department yet.'
          }
          actionLabel={canManageForms ? 'Create evaluation form' : undefined}
          onAction={canManageForms ? openNewBuilder : undefined}
        />
      )}

      {!loading && !error && forms.length > 0 && (
        <div className="space-y-5">
          {/* Unified Filter Toolbar: Department, Year (FY/SY/TY), Semester, Status & Search */}
          <Panel className="p-4 sm:p-5 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <SelectField
                ariaLabel="Filter forms by department"
                label="Department"
                value={deptFilter}
                onChange={setDeptFilter}
                options={[
                  { value: 'ALL', label: 'All departments' },
                  ...departmentOptions.map((d) => ({ value: d, label: d })),
                ]}
              />
              <SelectField
                ariaLabel="Filter forms by year"
                label="Year level"
                value={yearFilter}
                onChange={setYearFilter}
                options={[
                  { value: 'ALL', label: 'All years (FY, SY, TY)' },
                  ...yearOptions.map((lvl) => ({ value: lvl, label: lvl })),
                ]}
              />
              <SelectField
                ariaLabel="Filter forms by semester"
                label="Semester"
                value={semesterFilter}
                onChange={setSemesterFilter}
                options={[
                  { value: 'ALL', label: 'All semesters' },
                  ...semesterOptions.map((s) => ({ value: s, label: s })),
                ]}
              />
              <div>
                <label
                  htmlFor="forms-search-input"
                  className="block text-[12px] font-medium text-[#0C1322]/65 mb-1"
                >
                  Search
                </label>
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[#0C1322]/40 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="forms-search-input"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Class, title, or semester…"
                    className="w-full min-h-[44px] pl-9 pr-3 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[13px] text-[#0C1322] placeholder:text-[#0C1322]/45 focus:bg-white focus:border-[#0B6E75] outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pt-2 border-t border-[#0C1322]/[0.06]">
              <div className="flex flex-wrap items-center gap-3">
                {canManageForms && (
                  <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#0C1322] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = !allFilteredSelected && someFilteredSelected;
                      }}
                      onChange={toggleSelectAllFiltered}
                      className="w-4 h-4 accent-[#0B6E75] cursor-pointer"
                    />
                    <span className="tabular-nums">
                      Select visible ({filteredForms.length})
                    </span>
                  </label>
                )}
                <SegmentedControl<'all' | FormStatus>
                  ariaLabel="Filter forms by status"
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    { value: 'all', label: `All (${forms.length})` },
                    { value: 'open', label: `Open (${formStats.open})` },
                    { value: 'draft', label: `Draft (${formStats.draft})` },
                    { value: 'closed', label: `Closed (${formStats.closed})` },
                  ]}
                />
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-[12px] font-semibold text-[#0B6E75] hover:text-[#08565C] inline-flex items-center gap-1 cursor-pointer self-start md:self-auto"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear filters</span>
                </button>
              )}
            </div>

            {canManageForms && selectedIds.length > 0 && (
              <div className="pt-3 border-t border-[#0C1322]/[0.07] flex flex-wrap items-center justify-between gap-3">
                <span className="text-[13px] font-semibold text-[#0B6E75] tabular-nums">
                  {selectedIds.length} form{selectedIds.length === 1 ? '' : 's'} selected
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={bulkActionBusy}
                    onClick={() => void handleBulkAction('publish')}
                  >
                    Publish
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={bulkActionBusy}
                    onClick={() => setBulkActionConfirm('draft')}
                  >
                    Move to draft
                  </Button>
                  <Button
                    variant="navy"
                    size="sm"
                    disabled={bulkActionBusy}
                    onClick={() => void handleBulkAction('close')}
                  >
                    Close
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={bulkActionBusy}
                    onClick={() => setBulkActionConfirm('delete')}
                    className="!text-[#BE123C] hover:!bg-[#FFF1F2]"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </Button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-[12px] font-medium text-[#0C1322]/60 hover:text-[#0C1322] px-2 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </Panel>

          {filteredForms.length === 0 ? (
            <EmptyState
              title="No matching forms"
              description="No evaluation forms match your selected department, year, semester, or status filter."
              actionLabel="Clear filters"
              onAction={clearAllFilters}
            />
          ) : (
            <>
              {/* Grouped Campaign Cards (One card per circulated campaign, expandable by department) */}
              {campaigns.map((campaign) => {
                const overallPct =
                  campaign.eligibleCount > 0
                    ? Math.min(100, Math.round((campaign.submittedCount / campaign.eligibleCount) * 1000) / 10)
                    : 0;
                const overallTone = getParticipationTone(overallPct);
                const allExpanded =
                  campaign.departments.length > 0 &&
                  campaign.departments.every((d) =>
                    isDeptExpanded(campaign.key, d.course, campaign.departments.length)
                  );
                return (
                  <Panel key={campaign.key} className="overflow-hidden border border-[#0C1322]/[0.08]">
                    {/* Campaign Header */}
                    <div className="p-5 sm:p-6 bg-white space-y-4">
                      <div className="flex flex-col xl:flex-row xl:items-start xl:justify-between gap-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="w-7 h-7 rounded-[9px] bg-[#E6F4F5] text-[#0B6E75] inline-flex items-center justify-center shrink-0">
                              <Globe className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <h2 className="font-heading text-[20px] sm:text-[22px] font-bold text-[#0C1322] leading-tight">
                              {campaign.baseTitle}
                            </h2>
                            <span className="px-2 py-0.5 rounded-[7px] bg-[#F1F3EE] text-[11px] font-bold text-[#0C1322]/70 tabular-nums">
                              {campaign.academicYear}
                            </span>
                          </div>
                          <p className="text-[13px] text-[#0C1322]/60 tabular-nums">
                            {hasActiveFilters
                              ? `Showing ${campaign.forms.length} of ${campaign.totalFormsCount} class forms across ${campaign.departments.length} department${campaign.departments.length === 1 ? '' : 's'}`
                              : `Unified campaign across ${campaign.departments.length} department${campaign.departments.length === 1 ? '' : 's'} · ${campaign.totalFormsCount} class forms`}
                            {' · '}Min <strong className="text-[#0C1322]">{campaign.minAttendance}%</strong>
                            {' · '}{campaign.openDate} to {campaign.closeDate}
                            {' · '}{campaign.questionCount} questions
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <StatusPill tone="green">
                              <span className="tabular-nums">{campaign.openCount} Open</span>
                            </StatusPill>
                            <StatusPill tone="purple">
                              <span className="tabular-nums">{campaign.draftCount} Draft</span>
                            </StatusPill>
                            <StatusPill tone="neutral">
                              <span className="tabular-nums">{campaign.closedCount} Closed</span>
                            </StatusPill>
                            <span className="text-[12px] text-[#0C1322]/55 ml-1">
                              Students only see their own department &amp; teachers
                            </span>
                          </div>
                        </div>

                        {canManageForms && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={campaignBusy}
                              onClick={() => setEditingCampaign(campaign)}
                            >
                              <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Edit campaign</span>
                            </Button>
                            {campaign.draftCount + campaign.closedCount > 0 && (
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={campaignBusy}
                                onClick={() => setCampaignConfirm({ group: campaign, action: 'publish' })}
                              >
                                Publish{hasActiveFilters ? ' shown' : ' all'}
                              </Button>
                            )}
                            {campaign.openCount > 0 && (
                              <Button
                                variant="navy"
                                size="sm"
                                disabled={campaignBusy}
                                onClick={() => setCampaignConfirm({ group: campaign, action: 'close' })}
                              >
                                Close{hasActiveFilters ? ' shown' : ' all'}
                              </Button>
                            )}
                            <button
                              type="button"
                              aria-label={`Delete ${campaign.baseTitle}`}
                              title={hasActiveFilters ? 'Delete matching class forms' : 'Delete entire campaign'}
                              disabled={campaignBusy}
                              onClick={() => setCampaignConfirm({ group: campaign, action: 'delete' })}
                              className="w-9 h-9 rounded-[10px] bg-[#F7F8F5] text-[#0C1322]/60 hover:text-[#BE123C] hover:bg-[#FFF1F2] flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Campaign Overall Response Bar */}
                      <div className="pt-1">
                        <div className="flex justify-between text-[12px] font-medium text-[#0C1322]/65 tabular-nums mb-1.5">
                          <span>Overall response rate</span>
                          <span className="font-semibold text-[#0C1322]">
                            {campaign.submittedCount} of {campaign.eligibleCount} eligible students ({overallPct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#EAECE6] overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${overallPct}%` }}
                            transition={{ duration: 0.45, ease: EASE_SETTLE }}
                            className={`h-full rounded-full ${overallTone.bar}`}
                          />
                        </div>
                      </div>

                      {/* Expand / Collapse all bar */}
                      {campaign.departments.length > 1 && (
                        <div className="flex items-center justify-between pt-2 border-t border-[#0C1322]/[0.06]">
                          <span className="text-[12px] font-semibold text-[#0C1322]/60">
                            Click any department to view its FY, SY, and TY classes
                          </span>
                          <button
                            type="button"
                            onClick={() => setAllDeptsExpanded(campaign, !allExpanded)}
                            className="text-[12px] font-semibold text-[#0B6E75] hover:text-[#08565C] cursor-pointer"
                          >
                            {allExpanded ? 'Collapse all' : 'Expand all'}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Expandable Department Rows */}
                    <div className="divide-y divide-[#0C1322]/[0.07] border-t border-[#0C1322]/[0.08] bg-[#F9FAF8]">
                      {campaign.departments.map((dept) => {
                        const expanded = isDeptExpanded(
                          campaign.key,
                          dept.course,
                          campaign.departments.length
                        );
                        const streamStyle = getStreamStyle(dept.stream);
                        const monogram = getDepartmentMonogram(dept.shortName, dept.course);
                        const deptPct =
                          dept.eligibleCount > 0
                            ? Math.min(100, Math.round((dept.submittedCount / dept.eligibleCount) * 1000) / 10)
                            : 0;
                        const deptTone = getParticipationTone(deptPct);
                        const allDeptSelected =
                          dept.forms.length > 0 && dept.forms.every((f) => selectedSet.has(f.id));
                        const someDeptSelected = dept.forms.some((f) => selectedSet.has(f.id));

                        return (
                          <div key={dept.course} className="bg-white">
                            <div
                              className={`px-4 sm:px-6 py-3.5 flex flex-col lg:flex-row lg:items-center gap-3 transition-colors ${
                                expanded ? 'bg-[#F4FBFB]/70' : 'hover:bg-[#F9FAF8]'
                              }`}
                            >
                              <div className="flex items-center gap-3 flex-1 min-w-0">
                                {canManageForms && (
                                  <input
                                    type="checkbox"
                                    aria-label={`Select all ${dept.course} forms`}
                                    checked={allDeptSelected}
                                    ref={(el) => {
                                      if (el) el.indeterminate = !allDeptSelected && someDeptSelected;
                                    }}
                                    onChange={() => toggleSelectMany(dept.forms)}
                                    className="w-4 h-4 accent-[#0B6E75] cursor-pointer shrink-0"
                                  />
                                )}
                                <button
                                  type="button"
                                  aria-expanded={expanded}
                                  onClick={() => toggleDeptExpanded(campaign.key, dept.course, expanded)}
                                  className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                                >
                                  <span
                                    className={`w-9 h-9 rounded-[11px] ring-1 ring-inset flex items-center justify-center font-heading text-[12px] font-extrabold shrink-0 ${streamStyle.tileBg} ${streamStyle.tileText} ${streamStyle.ring}`}
                                  >
                                    {monogram}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-heading text-[15px] font-bold text-[#0C1322] truncate">
                                        {dept.course}
                                      </span>
                                      <div className="inline-flex items-center gap-1">
                                        {dept.levels.map((lvl) => (
                                          <YearBadge key={lvl} level={lvl} size="xs" />
                                        ))}
                                      </div>
                                    </div>
                                    <p className="text-[12px] text-[#0C1322]/55 tabular-nums mt-0.5">
                                      {dept.forms.length} class form{dept.forms.length === 1 ? '' : 's'}
                                      {dept.openCount > 0 ? ` · ${dept.openCount} open` : ''}
                                      {dept.draftCount > 0 ? ` · ${dept.draftCount} draft` : ''}
                                      {dept.closedCount > 0 ? ` · ${dept.closedCount} closed` : ''}
                                    </p>
                                  </div>
                                </button>
                              </div>

                              <button
                                type="button"
                                aria-expanded={expanded}
                                onClick={() => toggleDeptExpanded(campaign.key, dept.course, expanded)}
                                className="flex items-center justify-between lg:justify-end gap-4 pl-7 lg:pl-0 shrink-0 cursor-pointer"
                              >
                                <div className="flex items-center gap-2.5 w-36">
                                  <div className="h-1.5 flex-1 rounded-full bg-[#EAECE6] overflow-hidden">
                                    <div
                                      className={`h-full rounded-full ${deptTone.bar}`}
                                      style={{ width: `${deptPct}%` }}
                                    />
                                  </div>
                                  <span className={`text-[12px] font-bold tabular-nums w-10 text-right ${deptTone.text}`}>
                                    {deptPct}%
                                  </span>
                                </div>
                                <span
                                  className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-colors shrink-0 ${
                                    expanded
                                      ? 'bg-[#0B6E75] text-white'
                                      : 'bg-[#EAECE6] text-[#0C1322]/60'
                                  }`}
                                >
                                  <ChevronDown
                                    className={`w-4 h-4 transition-transform duration-200 ${
                                      expanded ? 'rotate-180' : ''
                                    }`}
                                    aria-hidden="true"
                                  />
                                </span>
                              </button>
                            </div>

                            {/* Expanded Class Rows inside Department */}
                            <AnimatePresence initial={false}>
                              {expanded && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={SPRING_SNAPPY}
                                  className="overflow-hidden border-t border-[#0C1322]/[0.06] bg-[#F9FAF8]"
                                >
                                  <div className="divide-y divide-[#0C1322]/[0.06]">
                                    {dept.forms.map((form) => {
                                      const pct =
                                        form.eligibleCount > 0
                                          ? Math.min(100, Math.round((form.submittedCount / form.eligibleCount) * 1000) / 10)
                                          : 0;
                                      const isSelected = selectedSet.has(form.id);
                                      const hasFeedback = form.submittedCount > 0;
                                      return (
                                        <div
                                          key={form.id}
                                          className={`px-4 sm:px-6 lg:pl-14 py-3.5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 transition-colors ${
                                            isSelected ? 'bg-[#E6F4F5]/65' : 'hover:bg-white'
                                          }`}
                                        >
                                          <div className="flex items-start sm:items-center gap-3 min-w-0">
                                            {canManageForms && (
                                              <input
                                                type="checkbox"
                                                aria-label={`Select ${form.className} ${form.semester}`}
                                                checked={isSelected}
                                                onChange={() => toggleSelectOne(form.id)}
                                                className="mt-1 sm:mt-0 w-4 h-4 accent-[#0B6E75] cursor-pointer shrink-0"
                                              />
                                            )}
                                            <YearBadge level={form.level} size="md" variant="solid" />
                                            <div className="min-w-0">
                                              <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-heading text-[15px] font-bold text-[#0C1322]">
                                                  {form.className}
                                                </span>
                                                <span className="text-[13px] font-medium text-[#0C1322]/65">
                                                  {form.semester}
                                                </span>
                                                <FeedbackStateBadge state={form.availability} />
                                              </div>
                                              <p className="text-[12px] text-[#0C1322]/55 tabular-nums mt-0.5">
                                                Min {form.minAttendance}% · {form.submittedCount}/{form.eligibleCount} responded ({pct}%) · {form.questions.length} Qs
                                              </p>
                                            </div>
                                          </div>

                                          {canManageForms && (
                                            <div className="flex flex-wrap items-center gap-1.5 pl-7 xl:pl-0 shrink-0">
                                              <Button
                                                variant="secondary"
                                                size="sm"
                                                onClick={() => openEditBuilder(form)}
                                                disabled={saving}
                                              >
                                                Edit
                                              </Button>
                                              {form.status !== 'open' && (
                                                <Button
                                                  variant="primary"
                                                  size="sm"
                                                  onClick={() => handleStatusChange(form.id, 'open')}
                                                >
                                                  Publish
                                                </Button>
                                              )}
                                              {form.status !== 'draft' && !hasFeedback && (
                                                <Button
                                                  variant="secondary"
                                                  size="sm"
                                                  onClick={() => handleStatusChange(form.id, 'draft')}
                                                >
                                                  Draft
                                                </Button>
                                              )}
                                              {form.status === 'open' && (
                                                <Button
                                                  variant="navy"
                                                  size="sm"
                                                  onClick={() => handleStatusChange(form.id, 'closed')}
                                                >
                                                  Close
                                                </Button>
                                              )}
                                              <button
                                                type="button"
                                                title={
                                                  hasFeedback
                                                    ? `Permanently delete ${form.title} (${form.submittedCount} submissions)`
                                                    : `Delete ${form.title}`
                                                }
                                                aria-label={`Delete ${form.title}`}
                                                onClick={() => setDeleteTarget(form)}
                                                className="w-8 h-8 rounded-[9px] bg-white border border-[#0C1322]/[0.08] text-[#0C1322]/55 hover:text-[#BE123C] hover:bg-[#FFF1F2] flex items-center justify-center cursor-pointer transition-colors"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  </Panel>
                );
              })}

              {/* Standalone Individual Forms (only shown when single-class custom forms exist) */}
              {standaloneForms.length > 0 && (
                <div className="space-y-3 pt-2">
                  <h3 className="font-heading text-[15px] font-bold text-[#0C1322]/70 px-1">
                    Individual class forms ({standaloneForms.length})
                  </h3>
                  {standaloneForms.map((form) => {
                    const pct =
                      form.eligibleCount > 0
                        ? Math.min(100, Math.round((form.submittedCount / form.eligibleCount) * 1000) / 10)
                        : 0;
                    const isSelected = selectedSet.has(form.id);
                    const hasFeedback = form.submittedCount > 0;
                    return (
                      <Panel
                        key={form.id}
                        className={`p-5 sm:p-6 space-y-4 transition-colors ${
                          isSelected ? 'ring-2 ring-[#0B6E75]/40 bg-[#F4FBFB]' : ''
                        }`}
                      >
                        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                          <div className="flex items-start gap-3 min-w-0">
                            {canManageForms && (
                              <input
                                type="checkbox"
                                aria-label={`Select ${form.title}`}
                                checked={isSelected}
                                onChange={() => toggleSelectOne(form.id)}
                                className="mt-1.5 w-4 h-4 accent-[#0B6E75] cursor-pointer shrink-0"
                              />
                            )}
                            <YearBadge level={form.level} size="md" variant="solid" className="mt-0.5" />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h2 className="font-heading text-[17px] font-bold text-[#0C1322]">
                                  {form.title}
                                </h2>
                                <FeedbackStateBadge state={form.availability} />
                              </div>
                              <p className="text-[13px] text-[#0C1322]/60 mt-1">
                                {form.course} · {form.className} · {form.semester} · Min{' '}
                                <strong className="tabular-nums text-[#0C1322]">
                                  {form.minAttendance}%
                                </strong>{' '}
                                · <span className="tabular-nums">{form.openDate} to {form.closeDate}</span> ·{' '}
                                <span className="tabular-nums">{form.questions.length} questions</span>
                              </p>
                            </div>
                          </div>

                          {canManageForms && (
                            <div className="flex flex-wrap items-center gap-2 shrink-0 pl-7 lg:pl-0">
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => openEditBuilder(form)}
                                disabled={saving}
                              >
                                Edit
                              </Button>
                              {form.status !== 'open' && (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  onClick={() => handleStatusChange(form.id, 'open')}
                                >
                                  Publish
                                </Button>
                              )}
                              {form.status !== 'draft' && !hasFeedback && (
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => handleStatusChange(form.id, 'draft')}
                                >
                                  Move to draft
                                </Button>
                              )}
                              {form.status === 'open' && (
                                <Button
                                  variant="navy"
                                  size="sm"
                                  onClick={() => handleStatusChange(form.id, 'closed')}
                                >
                                  Close
                                </Button>
                              )}
                              <button
                                type="button"
                                aria-label={`Delete ${form.title}`}
                                onClick={() => setDeleteTarget(form)}
                                className="w-9 h-9 rounded-[10px] bg-[#F7F8F5] text-[#0C1322]/60 hover:text-[#BE123C] hover:bg-[#FFF1F2] flex items-center justify-center cursor-pointer transition-colors"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="pt-1">
                          <div className="flex justify-between text-[12px] font-medium text-[#0C1322]/70 tabular-nums mb-1.5">
                            <span>Live response rate</span>
                            <span className="font-semibold text-[#0C1322]">
                              {form.submittedCount} of {form.eligibleCount} eligible students ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#EAECE6] overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${pct}%` }}
                              transition={{ duration: 0.5, ease: EASE_SETTLE }}
                              className="h-full rounded-full bg-[#0B6E75]"
                            />
                          </div>
                        </div>
                      </Panel>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <BulkCreateFormsSheet
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onCreated={(result: BulkFormCommitPayload) => {
          setBulkOpen(false);
          setBulkNotice(
            `Created ${result.createdCount} evaluation form${result.createdCount === 1 ? '' : 's'}` +
              (result.skippedCount > 0
                ? ` and skipped ${result.skippedCount} existing or ineligible class semester${result.skippedCount === 1 ? '' : 's'}.`
                : '.')
          );
          void loadForms();
        }}
      />

      <ConfirmSheet
        open={confirmRegenerateOpen}
        onClose={() => setConfirmRegenerateOpen(false)}
        onConfirm={() => {
          setConfirmRegenerateOpen(false);
          void runAiGeneration();
        }}
        title="Replace unsaved questions?"
        description={REGENERATION_WARNING}
        confirmLabel="Regenerate questions"
        tone="primary"
      />

      <ConfirmSheet
        open={collegeWideConfirm !== null}
        onClose={() => (collegeWideBusy ? undefined : setCollegeWideConfirm(null))}
        onConfirm={() => {
          if (collegeWideConfirm) void handleCollegeWideStatus(collegeWideConfirm);
        }}
        loading={collegeWideBusy}
        title={
          collegeWideConfirm === 'open'
            ? 'Publish college-wide feedback?'
            : 'Close all open feedback forms?'
        }
        description={
          collegeWideConfirm === 'open'
            ? 'This opens every ready class form across all 14 departments. Forms without questions or assigned faculty are skipped automatically.'
            : 'This closes every currently open evaluation form across the college. Students will no longer be able to submit responses.'
        }
        confirmLabel={collegeWideConfirm === 'open' ? 'Publish all' : 'Close all forms'}
        tone={collegeWideConfirm === 'open' ? 'primary' : 'danger'}
      />

      <ConfirmSheet
        open={deleteTarget !== null}
        onClose={() => (deletingSingle ? undefined : setDeleteTarget(null))}
        onConfirm={() => {
          if (deleteTarget) void handleDeleteSingleForm(deleteTarget);
        }}
        loading={deletingSingle}
        title={
          deleteTarget && deleteTarget.submittedCount > 0
            ? 'Permanently delete form and feedback?'
            : 'Delete evaluation form?'
        }
        description={
          deleteTarget
            ? deleteTarget.submittedCount > 0
              ? `"${deleteTarget.title}" already has ${deleteTarget.submittedCount} submitted response${deleteTarget.submittedCount === 1 ? '' : 's'}. Deleting it will permanently remove the form, its questions, and all submitted ratings.`
              : `Permanently delete "${deleteTarget.title}"? This removes the form and its questions.`
            : ''
        }
        confirmLabel={
          deleteTarget && deleteTarget.submittedCount > 0
            ? 'Permanently delete'
            : 'Delete form'
        }
        tone="danger"
      />

      <ConfirmSheet
        open={bulkActionConfirm !== null}
        onClose={() => (bulkActionBusy ? undefined : setBulkActionConfirm(null))}
        onConfirm={() => {
          if (bulkActionConfirm) void handleBulkAction(bulkActionConfirm);
        }}
        loading={bulkActionBusy}
        title={
          bulkActionConfirm === 'delete'
            ? `Delete ${selectedIds.length} selected form${selectedIds.length === 1 ? '' : 's'}?`
            : `Move ${selectedIds.length} selected form${selectedIds.length === 1 ? '' : 's'} to draft?`
        }
        description={
          bulkActionConfirm === 'delete'
            ? selectedProtectedCount > 0
              ? `${selectedProtectedCount} selected form${selectedProtectedCount === 1 ? '' : 's'} already ${selectedProtectedCount === 1 ? 'has' : 'have'} submitted feedback. Permanently deleting will remove the selected forms, their questions, and all submitted responses.`
              : 'All selected forms will be permanently deleted.'
            : selectedProtectedCount > 0
            ? `${selectedProtectedCount} selected form${selectedProtectedCount === 1 ? '' : 's'} already ${selectedProtectedCount === 1 ? 'has' : 'have'} submitted feedback and will stay protected. Others will move back to Draft.`
            : 'Selected forms will be unpublished and moved back to Draft so students cannot see them.'
        }
        confirmLabel={bulkActionConfirm === 'delete' ? 'Permanently delete' : 'Move to draft'}
        tone={bulkActionConfirm === 'delete' ? 'danger' : 'primary'}
      />

      <CollegeWideFormSheet
        open={collegeWideSheetOpen}
        onClose={() => setCollegeWideSheetOpen(false)}
        onLaunched={(summary) => {
          setCollegeWideSheetOpen(false);
          const parts: string[] = [];
          if (summary.createdCount > 0) parts.push(`created ${summary.createdCount}`);
          if (summary.updatedCount > 0) parts.push(`updated ${summary.updatedCount}`);
          if (summary.openedCount > 0) parts.push(`published ${summary.openedCount}`);
          const extras: string[] = [];
          if (summary.keptDraftNoTeachers > 0) {
            extras.push(`${summary.keptDraftNoTeachers} kept as Draft (no teachers assigned yet)`);
          }
          if (summary.skippedWithFeedback > 0) {
            extras.push(`${summary.skippedWithFeedback} skipped (already has feedback)`);
          }
          setBulkNotice(
            `College-wide form synced: ${parts.join(', ') || 'all matching classes up to date'}` +
              (extras.length > 0 ? `. ${extras.join('; ')}.` : '.')
          );
          void loadForms();
        }}
      />

      <EditCampaignSheet
        open={editingCampaign !== null}
        campaignTitle={editingCampaign?.baseTitle ?? ''}
        academicYear={editingCampaign?.academicYear ?? ''}
        forms={editingCampaign?.allCampaignForms ?? []}
        onClose={() => setEditingCampaign(null)}
        onSaved={(summary) => {
          setEditingCampaign(null);
          const parts: string[] = [];
          parts.push(`updated ${summary.updatedCount} class form${summary.updatedCount === 1 ? '' : 's'}`);
          if (summary.questionsUpdatedCount > 0) {
            parts.push(`synced questions on ${summary.questionsUpdatedCount} draft${summary.questionsUpdatedCount === 1 ? '' : 's'}`);
          }
          if (summary.skippedWithFeedbackCount > 0) {
            parts.push(`kept ${summary.skippedWithFeedbackCount} unchanged (already has feedback)`);
          } else if (summary.questionsLockedCount > 0) {
            parts.push(`${summary.questionsLockedCount} published form${summary.questionsLockedCount === 1 ? '' : 's'} kept locked questions`);
          }
          setBulkNotice(`Campaign saved: ${parts.join(', ')}.`);
          void loadForms();
        }}
      />

      <ConfirmSheet
        open={campaignConfirm !== null}
        onClose={() => (campaignBusy ? undefined : setCampaignConfirm(null))}
        onConfirm={() => {
          if (campaignConfirm) {
            void handleCampaignScopedAction(campaignConfirm.group, campaignConfirm.action);
          }
        }}
        loading={campaignBusy}
        title={
          campaignConfirm
            ? campaignConfirm.action === 'delete'
              ? `Delete ${campaignConfirm.group.forms.length} form${campaignConfirm.group.forms.length === 1 ? '' : 's'} from "${campaignConfirm.group.baseTitle}"?`
              : campaignConfirm.action === 'publish'
              ? `Publish ${campaignConfirm.group.forms.length} form${campaignConfirm.group.forms.length === 1 ? '' : 's'}?`
              : campaignConfirm.action === 'close'
              ? `Close ${campaignConfirm.group.forms.length} form${campaignConfirm.group.forms.length === 1 ? '' : 's'}?`
              : `Move ${campaignConfirm.group.forms.length} form${campaignConfirm.group.forms.length === 1 ? '' : 's'} to draft?`
            : ''
        }
        description={
          campaignConfirm?.action === 'delete'
            ? 'This permanently removes the matching class forms in this campaign along with any feedback linked to them.'
            : campaignConfirm?.action === 'publish'
            ? 'Forms with questions and assigned teachers will open immediately for students. Others stay skipped safely.'
            : campaignConfirm?.action === 'close'
            ? 'Students will no longer be able to submit feedback on these forms.'
            : 'Unsubmitted forms will return to Draft so you can edit their questions.'
        }
        confirmLabel={
          campaignConfirm?.action === 'delete'
            ? 'Permanently delete'
            : campaignConfirm?.action === 'publish'
            ? 'Publish forms'
            : campaignConfirm?.action === 'close'
            ? 'Close forms'
            : 'Move to draft'
        }
        tone={campaignConfirm?.action === 'delete' ? 'danger' : 'primary'}
      />
    </div>
  );
}
