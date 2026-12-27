import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Globe, Plus, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { DEFAULT_QUESTIONS } from '../data/mockDb';
import { currentAcademicYear } from '../../shared/teacherImport';
import {
  QUESTION_CATEGORIES,
  type EvaluationQuestion,
} from '../types';
import { Button, SegmentedControl, SelectField, Sheet } from './ui';

interface CollegeWideFormSheetProps {
  open: boolean;
  onClose: () => void;
  onLaunched: (summary: {
    createdCount: number;
    updatedCount: number;
    openedCount: number;
    keptDraftNoTeachers: number;
    skippedWithFeedback: number;
  }) => void;
}

type SemesterCycle = 'odd' | 'even' | 'all';

export function CollegeWideFormSheet({ open, onClose, onLaunched }: CollegeWideFormSheetProps) {
  const [title, setTitle] = useState('End-Semester Faculty Evaluation');
  const [academicYear, setAcademicYear] = useState(currentAcademicYear());
  const [semesterCycle, setSemesterCycle] = useState<SemesterCycle>('odd');
  const [minAttendance, setMinAttendance] = useState(75);
  const [openDate, setOpenDate] = useState('');
  const [closeDate, setCloseDate] = useState('');
  const [publishNow, setPublishNow] = useState(false);
  const [questions, setQuestions] = useState<EvaluationQuestion[]>(() =>
    DEFAULT_QUESTIONS.map((q) => ({ ...q }))
  );

  const [generatingAI, setGeneratingAI] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const today = new Date().toISOString().slice(0, 10);
    const nextWeek = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    setTitle('End-Semester Faculty Evaluation');
    setAcademicYear(currentAcademicYear());
    setSemesterCycle('odd');
    setMinAttendance(75);
    setOpenDate(today);
    setCloseDate(nextWeek);
    setPublishNow(false);
    setQuestions(DEFAULT_QUESTIONS.map((q) => ({ ...q })));
    setError(null);
    setAiNotice(null);
  }, [open]);

  function updateQuestion(id: string, patch: Partial<EvaluationQuestion>) {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }

  function addQuestion() {
    setQuestions((prev) => [
      ...prev,
      {
        id: `cw-q-${Date.now()}-${prev.length}`,
        category: QUESTION_CATEGORIES[0],
        text: '',
        order: prev.length + 1,
      },
    ]);
  }

  function removeQuestion(id: string) {
    setQuestions((prev) =>
      prev.filter((q) => q.id !== id).map((q, i) => ({ ...q, order: i + 1 }))
    );
  }

  async function handleGenerateAI() {
    setGeneratingAI(true);
    setError(null);
    setAiNotice(null);
    try {
      const result = await api.generateQuestionsWithAI({
        className: 'All College Departments',
        course: 'Undergraduate Programs',
        semester: semesterCycle === 'odd' ? 'Odd Semesters' : semesterCycle === 'even' ? 'Even Semesters' : 'All Semesters',
        academicYear,
        count: questions.length >= 4 && questions.length <= 15 ? questions.length : 8,
      });
      setQuestions(result.questions);
      setAiNotice(`Loaded ${result.questions.length} shared evaluation questions.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate questions.');
    } finally {
      setGeneratingAI(false);
    }
  }

  async function handleLaunch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 2) {
      setError('Enter a title for the college-wide form.');
      return;
    }
    if (!/^\d{4}-\d{2}$/.test(academicYear.trim())) {
      setError('Academic year must look like 2026-27.');
      return;
    }
    if (!openDate || !closeDate) {
      setError('Open date and close date are required.');
      return;
    }
    if (closeDate < openDate) {
      setError('Close date must be on or after the open date.');
      return;
    }
    if (questions.length === 0) {
      setError('Add at least one evaluation question.');
      return;
    }
    if (questions.some((q) => q.text.trim().length < 5)) {
      setError('Every question needs at least 5 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const summary = await api.launchCollegeWideForm({
        title: title.trim(),
        academicYear: academicYear.trim(),
        semesterCycle,
        minAttendance: Number(minAttendance),
        openDate,
        closeDate,
        publishNow,
        questions: questions.map((q, i) => ({
          ...q,
          text: q.text.trim(),
          order: i + 1,
        })),
      });
      onLaunched(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to circulate the college-wide form.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={submitting ? () => {} : onClose}
      title="Circulate one college-wide form"
      description="Set up one shared question set once. When students sign in with their roll number, they only see their own department, class, and teachers."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleLaunch} className="space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-[14px] bg-[#FFF1F2] px-4 py-3 text-[13px] text-[#BE123C] flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {aiNotice && (
          <div
            role="status"
            className="rounded-[14px] bg-[#E6F4F5] px-4 py-3 text-[13px] text-[#08565C] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{aiNotice}</span>
          </div>
        )}

        <div className="rounded-[16px] bg-[#F7F8F5] p-4 flex items-start gap-3">
          <Globe className="w-5 h-5 text-[#0B6E75] shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-[13px] text-[#0C1322]/75 leading-relaxed">
            This applies one unified form across all 14 departments (41 classes). Draft forms
            without feedback are updated automatically; classes that already have submitted
            feedback stay protected.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="cw-title" className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5">
              Campaign title
            </label>
            <input
              id="cw-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="End-Semester Faculty Evaluation"
              className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] text-[#0C1322] focus:bg-white focus:border-[#0B6E75] outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <span className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5">
              Which semesters?
            </span>
            <SegmentedControl<SemesterCycle>
              ariaLabel="Semester cycle"
              value={semesterCycle}
              onChange={setSemesterCycle}
              options={[
                { value: 'odd', label: 'Odd (I, III, V)' },
                { value: 'even', label: 'Even (II, IV, VI)' },
                { value: 'all', label: 'All semesters' },
              ]}
            />
          </div>

          <div>
            <label htmlFor="cw-year" className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5">
              Academic year
            </label>
            <input
              id="cw-year"
              type="text"
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              placeholder="2026-27"
              className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] tabular-nums text-[#0C1322] focus:bg-white focus:border-[#0B6E75] outline-none"
            />
          </div>

          <div>
            <label htmlFor="cw-min-att" className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5">
              Minimum attendance (%)
            </label>
            <input
              id="cw-min-att"
              type="number"
              min={0}
              max={100}
              value={minAttendance}
              onChange={(e) => setMinAttendance(Number(e.target.value))}
              className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] tabular-nums text-[#0C1322] focus:bg-white focus:border-[#0B6E75] outline-none"
            />
          </div>

          <div>
            <label htmlFor="cw-open" className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5">
              Open date
            </label>
            <input
              id="cw-open"
              type="date"
              value={openDate}
              onChange={(e) => setOpenDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] tabular-nums text-[#0C1322] focus:bg-white focus:border-[#0B6E75] outline-none"
            />
          </div>

          <div>
            <label htmlFor="cw-close" className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5">
              Close date
            </label>
            <input
              id="cw-close"
              type="date"
              value={closeDate}
              onChange={(e) => setCloseDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] tabular-nums text-[#0C1322] focus:bg-white focus:border-[#0B6E75] outline-none"
            />
          </div>
        </div>

        <label className="flex items-start gap-3 rounded-[14px] border border-[#0C1322]/[0.1] bg-white p-3.5 cursor-pointer hover:bg-[#F9FAF8] transition-colors">
          <input
            type="checkbox"
            checked={publishNow}
            onChange={(e) => setPublishNow(e.target.checked)}
            className="mt-1 w-4 h-4 accent-[#0B6E75] cursor-pointer"
          />
          <div>
            <p className="text-[14px] font-semibold text-[#0C1322]">
              Publish immediately for all ready classes
            </p>
            <p className="text-[12px] text-[#0C1322]/60 mt-0.5">
              Leave unchecked to save everything as Draft first. Classes without assigned teachers
              stay in Draft automatically.
            </p>
          </div>
        </label>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-[16px] font-bold text-[#0C1322]">
              Shared questions ({questions.length})
            </h3>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={generatingAI}
                loadingLabel="Generating…"
                onClick={() => void handleGenerateAI()}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#0B6E75]" aria-hidden="true" />
                <span>Refresh with AI</span>
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={addQuestion}>
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add</span>
              </Button>
            </div>
          </div>

          <ul className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
            {questions.map((q, idx) => (
              <li
                key={q.id}
                className="flex flex-col sm:flex-row sm:items-center gap-2 p-2.5 rounded-[12px] bg-[#F7F8F5]"
              >
                <span className="text-[12px] font-bold text-[#0C1322]/50 tabular-nums w-6 shrink-0">
                  {idx + 1}.
                </span>
                <input
                  type="text"
                  aria-label={`Shared question ${idx + 1}`}
                  value={q.text}
                  onChange={(e) => updateQuestion(q.id, { text: e.target.value })}
                  className="flex-1 min-h-[38px] px-3 rounded-[10px] bg-white border border-[#0C1322]/[0.08] text-[13px] text-[#0C1322] outline-none focus:border-[#0B6E75]"
                />
                <div className="w-40 shrink-0">
                  <SelectField
                    size="sm"
                    align="right"
                    ariaLabel={`Category for shared question ${idx + 1}`}
                    value={q.category}
                    onChange={(val) => updateQuestion(q.id, { category: val })}
                    options={QUESTION_CATEGORIES.map((c) => ({ value: c, label: c }))}
                  />
                </div>
                <button
                  type="button"
                  aria-label={`Remove question ${idx + 1}`}
                  onClick={() => removeQuestion(q.id)}
                  className="w-9 h-9 rounded-[10px] bg-white text-[#0C1322]/55 hover:text-[#BE123C] hover:bg-[#FFF1F2] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="pt-4 border-t border-[#0C1322]/[0.08] flex flex-wrap items-center justify-end gap-2.5">
          <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            loadingLabel={publishNow ? 'Publishing…' : 'Saving drafts…'}
          >
            {publishNow ? 'Publish college-wide' : 'Save college-wide draft'}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
