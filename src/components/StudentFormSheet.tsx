import React, { useEffect, useMemo, useState } from 'react';
import { History, Lock } from 'lucide-react';
import { api } from '../services/api';
import type {
  AcademicClass,
  ActiveBmsOptions,
  ActiveElectiveGroup,
  BmsArea,
  StudentRecord,
} from '../types';
import { Button, SelectField, Sheet, StatusPill } from './ui';
import { sortSemesters } from '../../shared/studentPromotion';
import { currentAcademicYear } from '../../shared/teacherImport';
import { BMS_AREAS, findBmsMajorMinorConflict, isBmsClass } from '../../shared/bmsElectives';

interface StudentFormSheetProps {
  open: boolean;
  student: Omit<StudentRecord, 'password'> | null;
  classes: AcademicClass[];
  electiveGroups: ActiveElectiveGroup[];
  bmsOptions?: ActiveBmsOptions[];
  onClose: () => void;
  onSaved: (result: {
    student: Omit<StudentRecord, 'password'>;
    tempPassword?: string;
  }) => void;
}

export function StudentFormSheet({
  open,
  student,
  classes,
  electiveGroups,
  bmsOptions = [],
  onClose,
  onSaved,
}: StudentFormSheetProps) {
  const isEdit = student !== null;

  const [rollNumber, setRollNumber] = useState('');
  const [name, setName] = useState('');
  const [classId, setClassId] = useState('');
  const [semester, setSemester] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [batch, setBatch] = useState('');
  const [attendancePercent, setAttendancePercent] = useState('0');
  const [draftChoices, setDraftChoices] = useState<Record<string, string>>({});
  const [bmsMajorArea, setBmsMajorArea] = useState<string>('');
  const [bmsMinorArea, setBmsMinorArea] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (student) {
      setRollNumber(student.rollNumber);
      setName(student.name);
      setClassId(student.classId);
      setSemester(student.semester);
      setAcademicYear(student.academicYear ?? currentAcademicYear());
      setBatch(student.batch ?? '');
      setAttendancePercent(String(student.attendancePercent));
      const initial: Record<string, string> = {};
      for (const ch of student.electiveChoices ?? []) {
        initial[ch.electiveGroup.toUpperCase()] = ch.subjectId;
      }
      setDraftChoices(initial);
      setBmsMajorArea(student.bmsChoice?.majorArea ?? '');
      setBmsMinorArea(student.bmsChoice?.minorArea ?? '');
    } else {
      const firstClass = classes[0];
      const firstSem = firstClass ? sortSemesters(firstClass.semesters)[0] ?? '' : '';
      setRollNumber('');
      setName('');
      setClassId(firstClass?.id ?? '');
      setSemester(firstSem);
      setAcademicYear(currentAcademicYear());
      setBatch('');
      setAttendancePercent('0');
      setDraftChoices({});
      setBmsMajorArea('');
      setBmsMinorArea('');
    }
  }, [open, student, classes]);

  const selectedClass = useMemo(
    () => classes.find((c) => c.id === classId) ?? null,
    [classes, classId]
  );

  const semesterOptions = useMemo(
    () => (selectedClass ? sortSemesters(selectedClass.semesters) : []),
    [selectedClass]
  );

  const matchingGroups = useMemo(() => {
    if (!classId || !semester) return [];
    return electiveGroups.filter((g) => g.classId === classId && g.semester === semester);
  }, [electiveGroups, classId, semester]);

  const currentClassInfo = useMemo(
    () => selectedClass ?? (student ? { name: student.className, course: student.course } : null),
    [selectedClass, student]
  );

  const showBmsFields = Boolean(currentClassInfo && isBmsClass(currentClassInfo));

  const classBmsOption = useMemo(
    () => bmsOptions.find((o) => o.classId === classId && o.semester === semester) ?? null,
    [bmsOptions, classId, semester]
  );

  const majorAreaOptions = useMemo<BmsArea[]>(() => {
    if (classBmsOption && classBmsOption.majorAreas.length > 0) {
      return classBmsOption.majorAreas;
    }
    return [...BMS_AREAS];
  }, [classBmsOption]);

  const minorAreaOptions = useMemo<BmsArea[]>(() => {
    if (classBmsOption && classBmsOption.minorAreas.length > 0) {
      return classBmsOption.minorAreas;
    }
    return [...BMS_AREAS];
  }, [classBmsOption]);

  function handleClassChange(nextClassId: string) {
    setClassId(nextClassId);
    const nextClass = classes.find((c) => c.id === nextClassId);
    setSemester(nextClass ? sortSemesters(nextClass.semesters)[0] ?? '' : '');
    setDraftChoices({});
    setBmsMajorArea('');
    setBmsMinorArea('');
  }

  function handleSemesterChange(nextSemester: string) {
    setSemester(nextSemester);
    setDraftChoices({});
    setBmsMajorArea('');
    setBmsMinorArea('');
  }

  const bmsSameAreaError =
    showBmsFields && bmsMajorArea && bmsMinorArea && bmsMajorArea === bmsMinorArea
      ? `BMS Major and Minor cannot both be ${bmsMajorArea}. Choose different areas.`
      : null;

  const bmsConflict = useMemo(() => {
    if (!currentClassInfo) return null;
    const candidates: Array<{ electiveGroup: string; subjectName: string }> = [];
    for (const g of matchingGroups) {
      const selectedId = draftChoices[g.electiveGroup.toUpperCase()];
      if (!selectedId) continue;
      const sub = g.subjects.find((s) => s.id === selectedId);
      if (sub) candidates.push({ electiveGroup: g.electiveGroup, subjectName: sub.name });
    }
    return findBmsMajorMinorConflict(currentClassInfo, candidates);
  }, [currentClassInfo, matchingGroups, draftChoices]);

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Enter the student’s full name (at least 2 characters).');
      return;
    }

    if (!student?.choicesLocked && bmsConflict) {
      setError(bmsConflict.message);
      return;
    }

    if (!student?.choicesLocked && showBmsFields) {
      if ((bmsMajorArea && !bmsMinorArea) || (!bmsMajorArea && bmsMinorArea)) {
        setError('Select both a BMS Major area and a Minor area, or leave both blank.');
        return;
      }
      if (bmsSameAreaError) {
        setError(bmsSameAreaError);
        return;
      }
    }

    const choices = matchingGroups.map((g) => ({
      electiveGroup: g.electiveGroup,
      subjectId: draftChoices[g.electiveGroup.toUpperCase()] || null,
    }));

    const bmsChoicePayload =
      showBmsFields && !student?.choicesLocked
        ? bmsMajorArea && bmsMinorArea
          ? { majorArea: bmsMajorArea as BmsArea, minorArea: bmsMinorArea as BmsArea }
          : null
        : undefined;

    setSaving(true);
    try {
      if (isEdit && student) {
        const updated = await api.updateStudent(student.id, {
          name: trimmedName,
          batch: batch.trim().toUpperCase() || null,
          choices: student.choicesLocked ? [] : choices,
          ...(bmsChoicePayload !== undefined ? { bmsChoice: bmsChoicePayload } : {}),
        });
        onSaved({ student: updated });
      } else {
        const pct = Number(attendancePercent);
        if (Number.isNaN(pct) || pct < 0 || pct > 100) {
          setError('Attendance % must be between 0 and 100.');
          setSaving(false);
          return;
        }
        const res = await api.createStudent({
          rollNumber: rollNumber.trim().toUpperCase(),
          name: trimmedName,
          classId,
          semester,
          academicYear: academicYear.trim() || undefined,
          batch: batch.trim().toUpperCase() || null,
          attendancePercent: pct,
          choices,
          ...(bmsChoicePayload !== undefined ? { bmsChoice: bmsChoicePayload } : {}),
        });
        onSaved({ student: res.student, tempPassword: res.tempPassword });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save student.');
    } finally {
      setSaving(false);
    }
  }

  const pastEnrollments = student?.pastEnrollments ?? [];

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit student' : 'Add student'}
      description={
        isEdit && student
          ? `${student.rollNumber} · ${student.className} · ${student.semester}`
          : 'Create a student record and set their OE or Elective choices.'
      }
      maxWidthClass="max-w-lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void handleSubmit()}
            loading={saving}
            loadingLabel={isEdit ? 'Saving…' : 'Creating…'}
          >
            {isEdit ? 'Save changes' : 'Add student'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="rounded-[12px] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] text-[#BE123C]"
          >
            {error}
          </div>
        )}

        {!isEdit ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="stu-form-roll"
                  className="block text-[12px] font-medium text-[#0C1322]/65 mb-1.5"
                >
                  Roll number
                </label>
                <input
                  id="stu-form-roll"
                  type="text"
                  required
                  value={rollNumber}
                  onChange={(e) => setRollNumber(e.target.value)}
                  placeholder="e.g. 26CS001"
                  className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] text-[#0C1322] tabular-nums focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none transition-all"
                />
              </div>
              <div>
                <label
                  htmlFor="stu-form-year"
                  className="block text-[12px] font-medium text-[#0C1322]/65 mb-1.5"
                >
                  Academic year
                </label>
                <input
                  id="stu-form-year"
                  type="text"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder="e.g. 2026-27"
                  className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] text-[#0C1322] tabular-nums focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none transition-all"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="stu-form-name"
                className="block text-[12px] font-medium text-[#0C1322]/65 mb-1.5"
              >
                Full name
              </label>
              <input
                id="stu-form-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Student name"
                className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] text-[#0C1322] focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none transition-all"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <SelectField
                id="stu-form-class"
                label="Class"
                value={classId}
                onChange={handleClassChange}
                options={classes.map((c) => ({ value: c.id, label: c.name }))}
              />
              <SelectField
                id="stu-form-semester"
                label="Semester"
                value={semester}
                onChange={handleSemesterChange}
                options={semesterOptions.map((s) => ({ value: s, label: s }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="stu-form-batch"
                  className="block text-[12px] font-medium text-[#0C1322]/65 mb-1.5"
                >
                  Batch (optional)
                </label>
                <input
                  id="stu-form-batch"
                  type="text"
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  placeholder="e.g. B1"
                  className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] text-[#0C1322] focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none transition-all"
                />
              </div>
              <div>
                <label
                  htmlFor="stu-form-att"
                  className="block text-[12px] font-medium text-[#0C1322]/65 mb-1.5"
                >
                  Starting attendance %
                </label>
                <input
                  id="stu-form-att"
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={attendancePercent}
                  onChange={(e) => setAttendancePercent(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] text-[#0C1322] tabular-nums focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none transition-all"
                />
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="rounded-[12px] bg-[#F7F8F5] px-3.5 py-3 text-[13px] text-[#0C1322]/75 flex flex-wrap items-center justify-between gap-2">
              <span>
                {student?.className} · {student?.semester}
                {student?.academicYear ? ` · ${student.academicYear}` : ''}
              </span>
              <span className="tabular-nums font-semibold text-[#0C1322]">
                {student?.attendancePercent}% attendance
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="stu-edit-name"
                  className="block text-[12px] font-medium text-[#0C1322]/65 mb-1.5"
                >
                  Full name
                </label>
                <input
                  id="stu-edit-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] text-[#0C1322] focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none transition-all"
                />
              </div>
              <div>
                <label
                  htmlFor="stu-edit-batch"
                  className="block text-[12px] font-medium text-[#0C1322]/65 mb-1.5"
                >
                  Batch (optional)
                </label>
                <input
                  id="stu-edit-batch"
                  type="text"
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  placeholder="e.g. B1"
                  className="w-full min-h-[46px] px-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] text-[#0C1322] focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none transition-all"
                />
              </div>
            </div>
          </>
        )}

        {/* Dynamic OE / Elective choice dropdowns scoped to selected class & semester */}
        <div className="border-t border-[#0C1322]/[0.07] pt-4 space-y-3">
          <p className="text-[13px] font-semibold text-[#0C1322]">
            {showBmsFields && matchingGroups.length === 0 ? 'Elective choices' : 'OE and Elective choices'} (
            {selectedClass?.name ?? '—'} · {semester || '—'})
          </p>

          {student?.choicesLocked && (
            <div
              role="status"
              className="rounded-[12px] bg-[#F7F8F5] px-3.5 py-2.5 text-[13px] text-[#0C1322]/75 flex items-start gap-2"
            >
              <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                This student has already submitted feedback for this form, so their choices are
                locked and cannot be changed.
              </span>
            </div>
          )}

          {!student?.choicesLocked && (bmsConflict || bmsSameAreaError) && (
            <div
              role="alert"
              className="rounded-[12px] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] text-[#BE123C]"
            >
              {bmsSameAreaError ?? bmsConflict?.message}
            </div>
          )}

          {showBmsFields && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <SelectField
                id="stu-form-bms-major"
                label="BMS Major area"
                placeholder="Not recorded"
                disabled={Boolean(student?.choicesLocked) || saving}
                value={bmsMajorArea}
                onChange={setBmsMajorArea}
                options={[
                  { value: '', label: 'Not recorded' },
                  ...majorAreaOptions.map((area) => ({
                    value: area,
                    label: area,
                    disabled: bmsMinorArea === area,
                  })),
                ]}
              />
              <SelectField
                id="stu-form-bms-minor"
                label="BMS Minor area"
                placeholder="Not recorded"
                disabled={Boolean(student?.choicesLocked) || saving}
                value={bmsMinorArea}
                onChange={setBmsMinorArea}
                options={[
                  { value: '', label: 'Not recorded' },
                  ...minorAreaOptions.map((area) => ({
                    value: area,
                    label: area,
                    disabled: bmsMajorArea === area,
                  })),
                ]}
              />
            </div>
          )}

          {matchingGroups.length === 0 && !showBmsFields ? (
            <p className="text-[13px] text-[#0C1322]/55">
              No grouped OE or Elective subjects are configured for this class and semester.
            </p>
          ) : (
            matchingGroups.map((group) => (
              <SelectField
                key={`${group.classId}-${group.semester}-${group.electiveGroup}`}
                id={`stu-form-choice-${group.electiveGroup}`}
                label={`${group.electiveGroup} (${group.subjectType})`}
                placeholder="No choice recorded"
                disabled={Boolean(student?.choicesLocked) || saving}
                value={draftChoices[group.electiveGroup.toUpperCase()] ?? ''}
                onChange={(val) =>
                  setDraftChoices((prev) => ({
                    ...prev,
                    [group.electiveGroup.toUpperCase()]: val,
                  }))
                }
                options={[
                  { value: '', label: 'Not recorded' },
                  ...group.subjects.map((sub) => ({
                    value: sub.id,
                    label: `${sub.code} · ${sub.name}`,
                  })),
                ]}
              />
            ))
          )}
        </div>

        {/* Read-only archived enrollment history */}
        {isEdit && pastEnrollments.length > 0 && (
          <div className="border-t border-[#0C1322]/[0.07] pt-4 space-y-2.5">
            <p className="text-[13px] font-semibold text-[#0C1322] flex items-center gap-1.5">
              <History className="w-4 h-4 text-[#0B6E75]" aria-hidden="true" />
              <span>Past enrollment history</span>
            </p>
            <div className="space-y-2">
              {pastEnrollments.map((h) => (
                <div
                  key={`${h.academicYear}-${h.classId}-${h.semester}`}
                  className="rounded-[12px] bg-[#F7F8F5] px-3.5 py-2.5 text-[12px] text-[#0C1322]/75 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-semibold text-[#0C1322]">
                      {h.className} · {h.semester} ({h.academicYear})
                    </p>
                    {h.promotedToClassName && (
                      <p className="text-[#0C1322]/55 mt-0.5">
                        Promoted to {h.promotedToClassName} · {h.promotedToSemester}
                        {h.promotedToAcademicYear ? ` (${h.promotedToAcademicYear})` : ''}
                      </p>
                    )}
                  </div>
                  <StatusPill tone="teal">{h.attendancePercent}%</StatusPill>
                </div>
              ))}
            </div>
          </div>
        )}
      </form>
    </Sheet>
  );
}
