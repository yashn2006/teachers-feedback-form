import React, { useEffect, useState } from 'react';
import { AlertCircle, Lock, Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import {
  QUESTION_CATEGORIES,
  type EvaluationForm,
  type EvaluationQuestion,
} from '../types';
import { Button, Sheet } from './ui';

interface EditCampaignSheetProps {
  open: boolean;
  campaignTitle: string;
  academicYear: string;
  forms: EvaluationForm[];
  onClose: () => void;
  onSaved: (summary: {
    updatedCount: number;
    questionsUpdatedCount: number;
    questionsLockedCount: number;
    skippedWithFeedbackCount: number;
  }) => void;
}

export function EditCampaignSheet({
  open,
  campaignTitle,
  academicYear,
  forms,
  onClose,
  onSaved,
}: EditCampaignSheetProps) {
  const [titlePrefix, setTitlePrefix] = useState(campaignTitle);
  const [minAttendance, setMinAttendance] = useState(75);
  const [openDate, setOpenDate] = useState('');
  const [closeDate, setCloseDate] = useState('');
  const [updateQuestions, setUpdateQuestions] = useState(false);
  const [questions, setQuestions] = useState<EvaluationQuestion[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const editableFormsCount = forms.filter((f) => f.submittedCount === 0).length;
  const feedbackLockedCount = forms.length - editableFormsCount;
  const draftQuestionsEditableCount = forms.filter(
    (f) => f.submittedCount === 0 && f.status === 'draft' && !f.questionsLocked
  ).length;

  useEffect(() => {
    if (!open || forms.length === 0) return;
    const sample =
      forms.find((f) => f.submittedCount === 0 && f.status === 'draft' && !f.questionsLocked) ??
      forms.find((f) => f.submittedCount === 0) ??
      forms[0];
    setTitlePrefix(campaignTitle);
    setMinAttendance(sample.minAttendance);
    setOpenDate(sample.openDate);
    setCloseDate(sample.closeDate);
    setQuestions(sample.questions.map((q) => ({ ...q })));
    setUpdateQuestions(false);
    setError(null);
  }, [open, campaignTitle, forms]);

  function updateQuestion(id: string, patch: Partial<EvaluationQuestion>) {
    setQuestions((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }

  function addQuestion() {
    setQuestions((prev) => [
      ...prev,
      {
        id: `cmp-q-${Date.now()}-${prev.length}`,
        category: QUESTION_CATEGORIES[0],
        text: '',
        order: prev.length + 1,
      },
    ]);
  }

  function removeQuestion(id: string) {
    setQuestions((prev) =>
      prev.filter((q) => q.id !== id).map((q, idx) => ({ ...q, order: idx + 1 }))
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (titlePrefix.trim().length < 2) {
      setError('Enter a campaign title.');
      return;
    }
    if (!openDate || !closeDate) {
      setError('Both open date and close date are required.');
      return;
    }
    if (closeDate < openDate) {
      setError('Close date must be on or after the open date.');
      return;
    }
    if (updateQuestions) {
      if (questions.length === 0) {
        setError('Add at least one evaluation question.');
        return;
      }
      if (questions.some((q) => q.text.trim().length < 5)) {
        setError('Every question needs at least 5 characters.');
        return;
      }
    }

    setSaving(true);
    try {
      const summary = await api.updateCampaignForms({
        formIds: forms.map((f) => f.id),
        titlePrefix: titlePrefix.trim(),
        minAttendance: Number(minAttendance),
        openDate,
        closeDate,
        ...(updateQuestions
          ? {
              questions: questions.map((q, idx) => ({
                ...q,
                text: q.text.trim(),
                order: idx + 1,
              })),
            }
          : {}),
      });
      onSaved(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update this campaign.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={saving ? () => undefined : onClose}
      title="Edit campaign once"
      description={`${academicYear} · Updates all ${editableFormsCount} unsubmitted class form${editableFormsCount === 1 ? '' : 's'} together.`}
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="edit-campaign-form"
            variant="primary"
            disabled={editableFormsCount === 0}
            loading={saving}
            loadingLabel="Updating campaign…"
          >
            Save campaign changes
          </Button>
        </>
      }
    >
      <form id="edit-campaign-form" onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-[14px] bg-[#FFF1F2] px-4 py-3 text-[13px] text-[#BE123C] flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {feedbackLockedCount > 0 && (
          <div className="rounded-[14px] bg-[#FFFBEB] border border-[#FDE68A] px-4 py-3 text-[13px] text-[#92400E] flex items-start gap-2.5">
            <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {feedbackLockedCount} class form{feedbackLockedCount === 1 ? '' : 's'} already have
              submitted responses and will stay safely unchanged.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="sm:col-span-2 lg:col-span-4">
            <label
              htmlFor="campaign-title-prefix"
              className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5"
            >
              Campaign name
            </label>
            <input
              id="campaign-title-prefix"
              type="text"
              required
              value={titlePrefix}
              onChange={(e) => setTitlePrefix(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] text-[#0C1322] focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none"
            />
          </div>

          <div className="sm:col-span-1 lg:col-span-2">
            <label
              htmlFor="campaign-open-date"
              className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5"
            >
              Open date
            </label>
            <input
              id="campaign-open-date"
              type="date"
              required
              value={openDate}
              onChange={(e) => setOpenDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] tabular-nums text-[#0C1322] focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none"
            />
          </div>

          <div className="sm:col-span-1 lg:col-span-1">
            <label
              htmlFor="campaign-close-date"
              className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5"
            >
              Close date
            </label>
            <input
              id="campaign-close-date"
              type="date"
              required
              value={closeDate}
              onChange={(e) => setCloseDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] tabular-nums text-[#0C1322] focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-1">
            <label
              htmlFor="campaign-min-att"
              className="block text-[13px] font-medium text-[#0C1322]/75 mb-1.5"
            >
              Min attendance (%)
            </label>
            <input
              id="campaign-min-att"
              type="number"
              min={0}
              max={100}
              value={minAttendance}
              onChange={(e) => setMinAttendance(Number(e.target.value))}
              className="w-full min-h-[44px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] tabular-nums text-[#0C1322] focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none"
            />
          </div>
        </div>

        <div className="rounded-[16px] border border-[#0C1322]/[0.08] bg-[#F9FAF8] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2.5 text-[14px] font-semibold text-[#0C1322] cursor-pointer">
              <input
                type="checkbox"
                checked={updateQuestions}
                disabled={draftQuestionsEditableCount === 0}
                onChange={(e) => setUpdateQuestions(e.target.checked)}
                className="w-4 h-4 accent-[#0B6E75] cursor-pointer disabled:opacity-40"
              />
              <span>Update shared questions for draft classes</span>
            </label>
            <span className="text-[12px] text-[#0C1322]/55 tabular-nums">
              {draftQuestionsEditableCount} editable draft{draftQuestionsEditableCount === 1 ? '' : 's'}
            </span>
          </div>

          {draftQuestionsEditableCount === 0 && (
            <p className="text-[12px] text-[#0C1322]/55">
              Questions are locked because forms in this campaign are already published or have
              responses. Dates, title, and attendance threshold can still be updated for classes
              without feedback.
            </p>
          )}

          {updateQuestions && draftQuestionsEditableCount > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-[#0C1322]/[0.07]">
              {questions.map((q, idx) => (
                <div
                  key={q.id}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 bg-white rounded-[12px] border border-[#0C1322]/[0.07] p-2.5"
                >
                  <span className="text-[12px] font-bold text-[#0C1322]/45 tabular-nums w-5 text-center shrink-0">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    aria-label={`Question ${idx + 1}`}
                    value={q.text}
                    onChange={(e) => updateQuestion(q.id, { text: e.target.value })}
                    placeholder="Enter evaluation statement…"
                    className="flex-1 min-h-[38px] px-3 rounded-[9px] bg-[#F7F8F5] text-[13px] text-[#0C1322] focus:bg-white focus:ring-2 focus:ring-[#0B6E75]/20 outline-none"
                  />
                  <select
                    aria-label={`Category for question ${idx + 1}`}
                    value={q.category}
                    onChange={(e) => updateQuestion(q.id, { category: e.target.value })}
                    className="min-h-[38px] px-2.5 rounded-[9px] bg-[#F7F8F5] text-[12px] font-medium text-[#0C1322]/80 outline-none"
                  >
                    {QUESTION_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label={`Remove question ${idx + 1}`}
                    onClick={() => removeQuestion(q.id)}
                    className="w-8 h-8 rounded-[8px] text-[#0C1322]/50 hover:text-[#BE123C] hover:bg-[#FFF1F2] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
              <Button type="button" variant="secondary" size="sm" onClick={addQuestion}>
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add question</span>
              </Button>
            </div>
          )}
        </div>
      </form>
    </Sheet>
  );
}
