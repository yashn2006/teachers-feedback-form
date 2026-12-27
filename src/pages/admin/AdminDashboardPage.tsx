import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  UserPlus,
} from 'lucide-react';
import { api } from '../../services/api';
import type { DepartmentSummary, EvaluationForm, TeacherWithLogin } from '../../types';
import { isSameDepartment, shortDepartmentLabel } from '../../../shared/departments';
import type { StaffLayoutContext } from '../../components/AdminLayout';
import { ErrorState, FeedbackStateBadge, LoadingState } from '../../components/StateBlocks';
import {
  AnimatedNumber,
  EASE_SETTLE,
  getDepartmentMonogram,
  getParticipationTone,
  getStreamStyle,
  InitialsAvatar,
  LargePageHeader,
  Panel,
  sortClassLevels,
  YearBadge,
} from '../../components/ui';

type StreamTab = 'ALL' | 'Commerce' | 'Arts' | 'Science';
type FacultyTab = 'all' | 'visiting_in' | 'teaching_out' | 'core';

function HeroProgressRing({ percent }: { percent: number }) {
  const clamped = Math.max(0, Math.min(100, percent));
  const tone = getParticipationTone(clamped);
  const size = 148;
  const stroke = 11;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  return (
    <div className="relative inline-flex items-center justify-center shrink-0">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`Overall response rate ${percent} percent`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone.stroke}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: dashOffset }}
          transition={{ duration: 0.78, ease: EASE_SETTLE }}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-heading text-[36px] font-bold text-white leading-none tabular-nums tracking-[-0.03em]">
          <AnimatedNumber value={percent} suffix="%" />
        </span>
        <span className="text-[11px] font-medium text-white/60 mt-1">Completed</span>
      </div>
    </div>
  );
}

function ReadinessSegments({ completed }: { completed: number }) {
  const pct = Math.min(100, Math.round((completed / 5) * 100));
  return (
    <div
      className="flex items-center gap-2 mt-1"
      aria-label={`${completed} of 5 setup steps ready`}
    >
      <div className="h-1 w-20 rounded-full bg-[#E2E8F0] overflow-hidden">
        <div
          style={{ width: `${pct}%` }}
          className={`h-full rounded-full ${completed === 5 ? 'bg-[#059669]' : 'bg-[#0B6E75]'}`}
        />
      </div>
      <span className="text-[11px] font-medium text-[#64748B] tabular-nums">
        {completed}/5
      </span>
    </div>
  );
}

export function AdminDashboardPage() {
  const { adminUser } = useOutletContext<StaffLayoutContext>();
  const isHod = adminUser.role === 'hod';

  const [overview, setOverview] = useState<{
    totalClasses: number;
    totalTeachers: number;
    totalStudents: number;
    openFormsCount: number;
    overallResponseRate: number;
    recentForms: EvaluationForm[];
    departments?: DepartmentSummary[];
    scopedCourse?: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [streamTab, setStreamTab] = useState<StreamTab>('ALL');
  const [deptTeachers, setDeptTeachers] = useState<TeacherWithLogin[]>([]);
  const [facultyTab, setFacultyTab] = useState<FacultyTab>('all');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [res, teachersRes] = await Promise.all([
        api.getAdminOverview(),
        isHod ? api.getTeachers().catch(() => [] as TeacherWithLogin[]) : Promise.resolve([] as TeacherWithLogin[]),
      ]);
      setOverview(res);
      setDeptTeachers(teachersRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard overview.');
    } finally {
      setLoading(false);
    }
  }, [isHod]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const hodCourse = isHod ? adminUser.course ?? '' : '';
  const hodShortCourse = hodCourse ? shortDepartmentLabel(hodCourse) : '';

  const hodFacultyBreakdown = useMemo(() => {
    if (!isHod || !hodCourse) {
      return { all: [], visitingIn: [], teachingOut: [], core: [] };
    }
    const visitingIn = deptTeachers.filter(
      (t) => !isSameDepartment(t.department, hodCourse)
    );
    const core = deptTeachers.filter((t) =>
      isSameDepartment(t.department, hodCourse)
    );
    const teachingOut = core.filter((t) =>
      (t.taughtMappings ?? []).some((m) => !isSameDepartment(m.course, hodCourse))
    );
    return { all: deptTeachers, visitingIn, teachingOut, core };
  }, [isHod, hodCourse, deptTeachers]);

  const visibleHodTeachers = useMemo(() => {
    if (facultyTab === 'visiting_in') return hodFacultyBreakdown.visitingIn;
    if (facultyTab === 'teaching_out') return hodFacultyBreakdown.teachingOut;
    if (facultyTab === 'core') return hodFacultyBreakdown.core;
    return hodFacultyBreakdown.all;
  }, [facultyTab, hodFacultyBreakdown]);

  const departments = overview?.departments ?? [];
  const filteredDepartments = useMemo(
    () => (streamTab === 'ALL' ? departments : departments.filter((d) => d.stream === streamTab)),
    [departments, streamTab]
  );
  const hodDept = isHod ? departments[0] ?? null : null;

  const streamCounts = useMemo(() => {
    const counts = { Commerce: 0, Arts: 0, Science: 0 };
    for (const d of departments) {
      if (d.stream === 'Commerce' || d.stream === 'Arts' || d.stream === 'Science') {
        counts[d.stream] += 1;
      }
    }
    return counts;
  }, [departments]);

  const adminMetrics = useMemo(() => {
    const hodAssigned = departments.filter((d) => Boolean(d.hod)).length;
    const readyDepts = departments.filter((d) => d.readiness.completedSteps >= 4).length;
    const pendingHod = Math.max(0, departments.length - hodAssigned);
    return { hodAssigned, readyDepts, pendingHod };
  }, [departments]);

  const heroSubtitle = isHod
    ? 'Your department workspace: manage faculty, classes, and student rosters. Administration controls the college-wide form.'
    : 'Monitor college-wide evaluation progress, participation across all 14 departments, and HOD readiness.';

  return (
    <div className="space-y-6">
      <LargePageHeader
        eyebrow={isHod ? 'Department Workspace' : 'College Overview'}
        title={isHod ? `${adminUser.course}` : 'Dashboard'}
        subtitle={heroSubtitle}
        actions={
          isHod ? (
            <Link
              to="/admin/teachers"
              className="min-h-[40px] px-4 rounded-[10px] bg-[#0B6E75] hover:bg-[#08565C] active:scale-[0.98] text-white text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <span>Manage teachers</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          ) : (
            <Link
              to="/admin/forms"
              className="min-h-[40px] px-4 rounded-[10px] bg-[#0B6E75] hover:bg-[#08565C] active:scale-[0.98] text-white text-[13.5px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <span>College-wide forms</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          )
        }
      />

      {loading && <LoadingState label="Loading evaluation overview…" rows={4} />}

      {!loading && error && (
        <ErrorState title="Dashboard unavailable" message={error} onRetry={loadOverview} />
      )}

      {!loading && !error && overview && (
        <>
          {/* Focal Obsidian Hero (8 col) + Unified Hairline Summary Card (4 col) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease: EASE_SETTLE }}
              className="lg:col-span-8"
            >
              <Panel
                tone="navy"
                className="h-full rounded-[16px] p-6 sm:p-7 flex flex-col justify-between gap-7"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                  <div className="space-y-2 max-w-md">
                    <p className="text-[12px] font-semibold text-[#5EEAD4]">
                      {isHod ? 'Department participation' : 'Overall response rate'}
                    </p>
                    <h2 className="font-heading text-[24px] sm:text-[28px] font-bold text-white leading-[1.12] tracking-[-0.024em]">
                      {overview.overallResponseRate >= 70
                        ? 'Strong student turnout'
                        : overview.overallResponseRate >= 35
                        ? 'Steady evaluation momentum'
                        : 'Ready for next feedback window'}
                    </h2>
                    <p className="text-[13.5px] text-white/65 leading-relaxed">
                      Eligible students who submitted their active evaluation form across{' '}
                      <span className="text-white font-medium tabular-nums">
                        {overview.totalClasses} classes
                      </span>
                      .
                    </p>
                  </div>

                  <HeroProgressRing percent={overview.overallResponseRate} />
                </div>

                {/* Integrated 4-metric inline breakdown strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-y-4 sm:gap-y-0 sm:divide-x sm:divide-white/[0.1] pt-5 border-t border-white/[0.1]">
                  <div className="sm:pr-4">
                    <p className="text-[11.5px] font-medium text-white/55">Open forms</p>
                    <p
                      className={`font-heading text-[22px] font-bold leading-tight tabular-nums mt-0.5 ${
                        overview.openFormsCount > 0 ? 'text-[#6EE7B7]' : 'text-[#FCD34D]'
                      }`}
                    >
                      <AnimatedNumber value={overview.openFormsCount} />
                    </p>
                  </div>

                  {isHod && hodDept ? (
                    <>
                      <div className="sm:px-4">
                        <p className="text-[11.5px] font-medium text-white/55">Readiness</p>
                        <p className="font-heading text-[22px] font-bold text-[#5EEAD4] leading-tight tabular-nums mt-0.5">
                          {hodDept.readiness.completedSteps}/5
                        </p>
                      </div>
                      <div className="sm:px-4">
                        <p className="text-[11.5px] font-medium text-white/55">Subjects</p>
                        <p className="font-heading text-[22px] font-bold text-white leading-tight tabular-nums mt-0.5">
                          {hodDept.subjectsCount}
                        </p>
                      </div>
                      <div className="sm:pl-4">
                        <p className="text-[11.5px] font-medium text-white/55">Eligible</p>
                        <p className="font-heading text-[22px] font-bold text-white leading-tight tabular-nums mt-0.5">
                          {hodDept.eligibleStudents}
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="sm:px-4">
                        <p className="text-[11.5px] font-medium text-white/55">HODs assigned</p>
                        <p className="font-heading text-[22px] font-bold text-[#5EEAD4] leading-tight tabular-nums mt-0.5">
                          {adminMetrics.hodAssigned}/{departments.length}
                        </p>
                      </div>
                      <div className="sm:px-4">
                        <p className="text-[11.5px] font-medium text-white/55">Pending HOD</p>
                        <p
                          className={`font-heading text-[22px] font-bold leading-tight tabular-nums mt-0.5 ${
                            adminMetrics.pendingHod > 0 ? 'text-[#FCD34D]' : 'text-[#6EE7B7]'
                          }`}
                        >
                          {adminMetrics.pendingHod}
                        </p>
                      </div>
                      <div className="sm:pl-4">
                        <p className="text-[11.5px] font-medium text-white/55">Setup ready</p>
                        <p className="font-heading text-[22px] font-bold text-white leading-tight tabular-nums mt-0.5">
                          {adminMetrics.readyDepts}/{departments.length}
                        </p>
                      </div>
                    </>
                  )}
                </div>
              </Panel>
            </motion.section>

            {/* Right-side unified hairline summary panel */}
            <Panel className="lg:col-span-4 flex flex-col divide-y divide-[#0F172A]/[0.07] overflow-hidden">
              <Link
                to="/admin/forms"
                className="group flex-1 p-5 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#0F172A]">Open forms</p>
                  <p className="text-[12px] text-[#64748B] mt-0.5">
                    {overview.openFormsCount > 0
                      ? 'Accepting responses'
                      : isHod
                      ? 'Awaiting college-wide launch'
                      : 'Launch a campaign'}
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span
                    className={`font-heading text-[28px] font-bold leading-none tabular-nums ${
                      overview.openFormsCount > 0 ? 'text-[#059669]' : 'text-[#B45309]'
                    }`}
                  >
                    <AnimatedNumber value={overview.openFormsCount} />
                  </span>
                  <ArrowRight
                    className="w-4 h-4 text-[#94A3B8] group-hover:text-[#0B6E75] group-hover:translate-x-0.5 transition-all"
                    aria-hidden="true"
                  />
                </div>
              </Link>

              <Link
                to="/admin/teachers"
                className="group flex-1 p-5 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#0F172A]">Active faculty</p>
                  <p className="text-[12px] text-[#64748B] mt-0.5 tabular-nums">
                    Across {overview.totalClasses} classes
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-heading text-[28px] font-bold text-[#0F172A] leading-none tabular-nums">
                    <AnimatedNumber value={overview.totalTeachers} />
                  </span>
                  <ArrowRight
                    className="w-4 h-4 text-[#94A3B8] group-hover:text-[#0B6E75] group-hover:translate-x-0.5 transition-all"
                    aria-hidden="true"
                  />
                </div>
              </Link>

              <Link
                to="/admin/students"
                className="group flex-1 p-5 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#0F172A]">Enrolled students</p>
                  <p className="text-[12px] text-[#64748B] mt-0.5">Imported class roster</p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-heading text-[28px] font-bold text-[#0B6E75] leading-none tabular-nums">
                    <AnimatedNumber value={overview.totalStudents} />
                  </span>
                  <ArrowRight
                    className="w-4 h-4 text-[#94A3B8] group-hover:text-[#0B6E75] group-hover:translate-x-0.5 transition-all"
                    aria-hidden="true"
                  />
                </div>
              </Link>
            </Panel>
          </div>

          {/* HOD: Faculty & Teaching Coverage — clean typographic hairline table */}
          {isHod && deptTeachers.length > 0 && (
            <section aria-labelledby="hod-faculty-heading" className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
                <div>
                  <h2
                    id="hod-faculty-heading"
                    className="font-heading text-[18px] font-bold text-[#0F172A]"
                  >
                    Faculty &amp; subject coverage
                  </h2>
                  <p className="text-[13px] text-[#64748B] mt-0.5">
                    {hodShortCourse} faculty, visiting teachers highlighted with their home department, and cross-department assignments.
                  </p>
                </div>
                <Link
                  to="/admin/assignments"
                  className="text-[13px] font-semibold text-[#0B6E75] hover:text-[#08565C] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  <span>Open assignments</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div
                role="tablist"
                aria-label="Filter department faculty coverage"
                className="flex flex-wrap items-center gap-1 border-b border-[#0F172A]/[0.08]"
              >
                {(
                  [
                    { value: 'all', label: 'All faculty', count: hodFacultyBreakdown.all.length },
                    { value: 'visiting_in', label: `Visiting in ${hodShortCourse}`, count: hodFacultyBreakdown.visitingIn.length },
                    { value: 'teaching_out', label: 'Also in other depts', count: hodFacultyBreakdown.teachingOut.length },
                    { value: 'core', label: `${hodShortCourse} core`, count: hodFacultyBreakdown.core.length },
                  ] as const
                ).map((tab) => {
                  const selected = facultyTab === tab.value;
                  return (
                    <button
                      key={tab.value}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setFacultyTab(tab.value)}
                      className={`relative px-3.5 py-2.5 text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'text-[#0F172A] font-semibold'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="tabular-nums text-[12px] text-[#94A3B8]">{tab.count}</span>
                      {selected && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 -bottom-px h-[2px] bg-[#0B6E75] rounded-full"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <Panel className="overflow-hidden">
                {visibleHodTeachers.length === 0 ? (
                  <p className="p-8 text-center text-[13.5px] text-[#64748B]">
                    No teachers in this view.
                  </p>
                ) : (
                  <div className="divide-y divide-[#0F172A]/[0.06]">
                    {visibleHodTeachers.map((teacher) => {
                      const isVisiting = !isSameDepartment(teacher.department, hodCourse);
                      const shortHome = shortDepartmentLabel(teacher.department);
                      const mappings = teacher.taughtMappings ?? [];
                      const inDeptMappings = mappings.filter((m) =>
                        isSameDepartment(m.course, hodCourse)
                      );
                      const outDeptMappings = mappings.filter(
                        (m) => !isSameDepartment(m.course, hodCourse)
                      );
                      const levelOrder = sortClassLevels(
                        new Set(inDeptMappings.map((m) => m.level))
                      );

                      return (
                        <div
                          key={teacher.id}
                          className={`px-4 py-3.5 sm:px-5 flex flex-col lg:flex-row lg:items-start gap-3 lg:gap-6 hover:bg-[#F8FAFC] transition-colors ${
                            isVisiting ? 'bg-[#FFFBEB]/35' : ''
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 lg:w-64 shrink-0">
                            <InitialsAvatar
                              name={teacher.name}
                              size="sm"
                              tone={isVisiting ? 'amber' : 'teal'}
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-[13.5px] text-[#0F172A] truncate">
                                {teacher.name}
                                {isVisiting && (
                                  <span className="ml-1.5 text-[12px] font-bold text-[#B45309]">
                                    ({shortHome})
                                  </span>
                                )}
                              </p>
                              <p
                                className={`text-[12px] truncate ${
                                  isVisiting ? 'text-[#92400E] font-medium' : 'text-[#64748B]'
                                }`}
                              >
                                {isVisiting
                                  ? `Visiting · ${teacher.department}`
                                  : teacher.department}
                              </p>
                            </div>
                          </div>

                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {levelOrder.map((lvl) => (
                                <YearBadge key={lvl} level={lvl} size="xs" variant="solid" />
                              ))}
                              {inDeptMappings.length > 0 ? (
                                <p className="text-[12.5px] text-[#334155] leading-relaxed">
                                  {inDeptMappings.slice(0, 5).map((m, idx) => (
                                    <span key={`${m.level}-${m.subjectName}-${idx}`}>
                                      {idx > 0 && <span className="text-[#CBD5E1] mx-1.5">·</span>}
                                      <span className={isVisiting ? 'text-[#92400E] font-medium' : 'text-[#0F172A] font-medium'}>
                                        {m.subjectName}
                                      </span>
                                      <span className="text-[#64748B] ml-1 text-[11.5px]">
                                        {m.level}
                                        {m.subjectType !== 'Core' ? ` · ${m.subjectType}` : ''}
                                      </span>
                                    </span>
                                  ))}
                                  {inDeptMappings.length > 5 && (
                                    <span className="text-[#94A3B8] text-[12px] ml-1.5 tabular-nums">
                                      +{inDeptMappings.length - 5} more
                                    </span>
                                  )}
                                </p>
                              ) : (
                                <span className="text-[12px] text-[#94A3B8]">
                                  No subjects mapped in {hodShortCourse}
                                </span>
                              )}
                            </div>

                            {outDeptMappings.length > 0 && (
                              <p className="text-[12px] text-[#4338CA] leading-relaxed">
                                <span className="font-semibold">Also teaches: </span>
                                {outDeptMappings.map((m, idx) => (
                                  <span key={`${m.course}-${m.level}-${m.subjectName}-${idx}`}>
                                    {idx > 0 && <span className="text-[#A5B4FC] mx-1.5">·</span>}
                                    <span className="font-medium">
                                      {m.className ?? `${m.level} ${shortDepartmentLabel(m.course)}`}
                                    </span>
                                    <span className="text-[#4338CA]/80"> ({m.subjectName})</span>
                                  </span>
                                ))}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Panel>
            </section>
          )}

          {/* HOD Setup Checklist */}
          {isHod && hodDept && (
            <section aria-labelledby="dept-readiness-heading">
              <div className="px-1 pb-3 flex items-center justify-between gap-3">
                <h2
                  id="dept-readiness-heading"
                  className="font-heading text-[19px] font-bold text-[#0C1322]"
                >
                  Department readiness
                </h2>
                <span className="text-[13px] font-semibold text-[#047857] tabular-nums">
                  {hodDept.readiness.completedSteps} of 5 ready
                </span>
              </div>
              <Panel className="divide-y divide-[#0C1322]/[0.06] overflow-hidden">
                {[
                  {
                    label: 'Classes configured',
                    detail: `${hodDept.classesCount} class${hodDept.classesCount === 1 ? '' : 'es'} · ${hodDept.levels.join(' · ')}`,
                    done: hodDept.readiness.hasClasses,
                    to: '/admin/classes',
                  },
                  {
                    label: 'Faculty roster uploaded',
                    detail: `${hodDept.teachersCount} teacher${hodDept.teachersCount === 1 ? '' : 's'} in department`,
                    done: hodDept.readiness.hasTeachers,
                    to: '/admin/teachers',
                  },
                  {
                    label: 'Subjects catalogued',
                    detail: `${hodDept.subjectsCount} subject${hodDept.subjectsCount === 1 ? '' : 's'} mapped`,
                    done: hodDept.readiness.hasSubjects,
                    to: '/admin/classes',
                  },
                  {
                    label: 'Students imported',
                    detail: `${hodDept.studentsCount} student${hodDept.studentsCount === 1 ? '' : 's'} enrolled`,
                    done: hodDept.readiness.hasStudents,
                    to: '/admin/students',
                  },
                  {
                    label: 'College-wide form status',
                    detail: hodDept.readiness.hasOpenForm
                      ? `${hodDept.openFormsCount} open form${hodDept.openFormsCount === 1 ? '' : 's'} accepting responses`
                      : 'Waiting for Administration to open the college-wide form',
                    done: hodDept.readiness.hasOpenForm,
                    to: '/admin/forms',
                  },
                ].map((step) => (
                  <Link
                    key={step.label}
                    to={step.to}
                    className="p-4 sm:px-5 flex items-center justify-between gap-4 hover:bg-[#F7F8F5] transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {step.done ? (
                        <CheckCircle2 className="w-5 h-5 text-[#059669] shrink-0" aria-hidden="true" />
                      ) : (
                        <Circle className="w-5 h-5 text-[#D97706]/65 shrink-0" aria-hidden="true" />
                      )}
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-[#0C1322]">{step.label}</p>
                        <p className="text-[12px] text-[#0C1322]/58 tabular-nums">{step.detail}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#0C1322]/30 shrink-0" aria-hidden="true" />
                  </Link>
                ))}
              </Panel>
            </section>
          )}

          {/* Admin: 14-Department Readiness & Participation Matrix */}
          {!isHod && departments.length > 0 && (
            <section aria-labelledby="department-pulse-heading" className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
                <div>
                  <h2
                    id="department-pulse-heading"
                    className="font-heading text-[18px] font-bold text-[#0F172A]"
                  >
                    Department readiness &amp; participation
                  </h2>
                  <p className="text-[13px] text-[#64748B] mt-0.5">
                    Progress across Commerce, Arts, and Science departments.
                  </p>
                </div>
                <Link
                  to="/admin/departments"
                  className="text-[13px] font-semibold text-[#0B6E75] hover:text-[#08565C] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                >
                  <span>Manage departments &amp; HODs</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>

              {/* Clean underline stream filter tabs */}
              <div
                role="tablist"
                aria-label="Filter department pulse by stream"
                className="flex flex-wrap items-center gap-1 border-b border-[#0F172A]/[0.08]"
              >
                {(
                  [
                    { value: 'ALL', label: 'All', count: departments.length },
                    { value: 'Commerce', label: 'Commerce', count: streamCounts.Commerce },
                    { value: 'Arts', label: 'Arts', count: streamCounts.Arts },
                    { value: 'Science', label: 'Science', count: streamCounts.Science },
                  ] as const
                ).map((tab) => {
                  const selected = streamTab === tab.value;
                  return (
                    <button
                      key={tab.value}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setStreamTab(tab.value)}
                      className={`relative px-3.5 py-2.5 text-[13px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        selected
                          ? 'text-[#0F172A] font-semibold'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="tabular-nums text-[12px] text-[#94A3B8]">{tab.count}</span>
                      {selected && (
                        <span
                          aria-hidden="true"
                          className="absolute inset-x-0 -bottom-px h-[2px] bg-[#0B6E75] rounded-full"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <Panel className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13.5px]">
                    <thead className="bg-[#F8FAFC] text-[12px] font-semibold text-[#64748B] border-b border-[#0F172A]/[0.07]">
                      <tr>
                        <th className="py-2.5 px-5">Department</th>
                        <th className="py-2.5 px-4">Setup &amp; roster</th>
                        <th className="py-2.5 px-4">HOD</th>
                        <th className="py-2.5 px-5 text-right w-52">Participation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#0F172A]/[0.06]">
                      {filteredDepartments.map((dept) => {
                        const style = getStreamStyle(dept.stream);
                        const pTone = getParticipationTone(dept.responseRate);
                        const monogram = getDepartmentMonogram(dept.shortName, dept.name);

                        return (
                          <tr
                            key={dept.id}
                            className="hover:bg-[#F8FAFC] transition-colors"
                          >
                            <td className="py-3 px-5">
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  aria-hidden="true"
                                  className={`w-9 h-9 rounded-[9px] font-heading text-[12px] font-bold flex items-center justify-center shrink-0 ${style.tileBg} ${style.tileText}`}
                                >
                                  {monogram}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#0F172A] truncate">{dept.name}</p>
                                  <p className="text-[12px] text-[#64748B] mt-0.5">
                                    <span className={`font-medium ${style.labelText}`}>
                                      {dept.stream}
                                    </span>
                                    <span aria-hidden="true"> · </span>
                                    <span>{dept.levels.join(' · ')}</span>
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="py-3 px-4 whitespace-nowrap">
                              <p className="text-[12.5px] text-[#334155] tabular-nums">
                                {dept.classesCount} cls · {dept.teachersCount} tchr · {dept.studentsCount} stu
                              </p>
                              <ReadinessSegments completed={dept.readiness.completedSteps} />
                            </td>

                            <td className="py-3 px-4 text-[13px] whitespace-nowrap">
                              {dept.hod ? (
                                <span className="inline-flex items-center gap-1.5 text-[#0F172A] font-medium">
                                  <CheckCircle2
                                    className="w-3.5 h-3.5 text-[#059669] shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{dept.hod.name}</span>
                                </span>
                              ) : (
                                <Link
                                  to="/admin/departments"
                                  className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0B6E75] hover:text-[#08565C] transition-colors"
                                >
                                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Assign HOD</span>
                                </Link>
                              )}
                            </td>

                            <td className="py-3 px-5">
                              <div className="flex items-center gap-3 justify-end">
                                <div className="h-1.5 w-24 rounded-full bg-[#E2E8F0] overflow-hidden">
                                  <div
                                    style={{ width: `${Math.min(100, Math.max(0, dept.responseRate))}%` }}
                                    className={`h-full rounded-full ${pTone.bar}`}
                                  />
                                </div>
                                <span
                                  className={`text-[13px] font-semibold tabular-nums w-10 text-right ${pTone.text}`}
                                >
                                  {dept.responseRate}%
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Panel>
            </section>
          )}

          {/* Forms Timeline List */}
          <section aria-labelledby="recent-forms-heading">
            <div className="px-1 pb-3 flex items-center justify-between gap-3">
              <h2
                id="recent-forms-heading"
                className="font-heading text-[20px] font-bold text-[#0C1322]"
              >
                Evaluation forms
              </h2>
              <Link
                to="/admin/forms"
                className="text-[13px] font-semibold text-[#0B6E75] hover:text-[#08565C] inline-flex items-center gap-1 transition-colors whitespace-nowrap"
              >
                <span>View all</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            <Panel className="divide-y divide-[#0C1322]/[0.06] overflow-hidden">
              {overview.recentForms.length === 0 ? (
                <p className="p-8 text-center text-[14px] text-[#0C1322]/55">
                  No evaluation forms created yet.
                </p>
              ) : (
                overview.recentForms.map((form) => {
                  const pct =
                    form.eligibleCount > 0
                      ? Math.min(100, Math.round((form.submittedCount / form.eligibleCount) * 1000) / 10)
                      : 0;
                  const pTone = getParticipationTone(pct);
                  return (
                    <div
                      key={form.id}
                      className="p-5 sm:px-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:bg-[#F7F8F5] transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-heading text-[16px] font-bold text-[#0C1322]">
                            {form.title}
                          </h3>
                          <FeedbackStateBadge state={form.availability} />
                        </div>
                        <p className="text-[13px] text-[#0C1322]/60">
                          {form.className} · {form.semester} · Min{' '}
                          <span className="tabular-nums font-medium">{form.minAttendance}%</span> ·{' '}
                          <span className="tabular-nums">{form.openDate}</span> to{' '}
                          <span className="tabular-nums">{form.closeDate}</span>
                        </p>
                      </div>

                      <div className="w-full lg:w-72 shrink-0">
                        <div className="flex justify-between text-[12px] font-medium text-[#0C1322]/70 tabular-nums mb-1.5">
                          <span>Response rate</span>
                          <span className={`font-bold ${pTone.text}`}>
                            {form.submittedCount}/{form.eligibleCount} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#EAECE6] overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.5, ease: EASE_SETTLE }}
                            className={`h-full rounded-full ${pTone.bar}`}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </Panel>
          </section>

          {/* Quick Workflows — unified hairline strip */}
          <Panel className="overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#0F172A]/[0.07]">
              <Link
                to={isHod ? '/admin/teachers' : '/admin/departments'}
                className="group p-5 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="min-w-0">
                  <h3 className="font-heading text-[15px] font-bold text-[#0F172A]">
                    {isHod ? 'Department faculty' : 'Departments & HODs'}
                  </h3>
                  <p className="text-[12.5px] text-[#64748B] mt-1 leading-snug">
                    {isHod
                      ? 'Upload faculty via Excel or review shared college staff.'
                      : 'Manage all 14 departments and assign HOD access.'}
                  </p>
                </div>
                <ArrowRight
                  className="w-4 h-4 text-[#94A3B8] group-hover:text-[#0B6E75] group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                />
              </Link>

              <Link
                to="/admin/students"
                className="group p-5 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="min-w-0">
                  <h3 className="font-heading text-[15px] font-bold text-[#0F172A]">
                    Import students
                  </h3>
                  <p className="text-[12.5px] text-[#64748B] mt-1 leading-snug">
                    Upload rosters and attendance with instant row preview.
                  </p>
                </div>
                <ArrowRight
                  className="w-4 h-4 text-[#94A3B8] group-hover:text-[#0B6E75] group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                />
              </Link>

              <Link
                to="/admin/analysis"
                className="group p-5 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] transition-colors"
              >
                <div className="min-w-0">
                  <h3 className="font-heading text-[15px] font-bold text-[#0F172A]">
                    Evaluation analysis
                  </h3>
                  <p className="text-[12.5px] text-[#64748B] mt-1 leading-snug">
                    Rankings, score distributions, and Excel/PDF reports.
                  </p>
                </div>
                <ArrowRight
                  className="w-4 h-4 text-[#94A3B8] group-hover:text-[#0B6E75] group-hover:translate-x-0.5 transition-all shrink-0"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
