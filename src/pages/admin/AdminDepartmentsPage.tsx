import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useOutletContext } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import type { DepartmentSummary } from '../../types';
import type { StaffLayoutContext } from '../../components/AdminLayout';
import { EmptyState, ErrorState, LoadingState } from '../../components/StateBlocks';
import {
  Button,
  ConfirmSheet,
  EASE_SETTLE,
  FloatingField,
  getDepartmentMonogram,
  getParticipationTone,
  getStreamStyle,
  InitialsAvatar,
  LargePageHeader,
  Panel,
  SegmentedControl,
  Sheet,
  StatusPill,
} from '../../components/ui';

type StreamFilter = 'ALL' | 'Commerce' | 'Arts' | 'Science';

export function AdminDepartmentsPage() {
  const { adminUser } = useOutletContext<StaffLayoutContext>();
  const [departments, setDepartments] = useState<DepartmentSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [streamFilter, setStreamFilter] = useState<StreamFilter>('ALL');
  const [search, setSearch] = useState('');
  const [initializing, setInitializing] = useState(false);

  // Assign HOD sheet state
  const [assignTarget, setAssignTarget] = useState<DepartmentSummary | null>(null);
  const [hodName, setHodName] = useState('');
  const [hodEmail, setHodEmail] = useState('');
  const [hodDesignation, setHodDesignation] = useState('Head of Department');
  const [assignSaving, setAssignSaving] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  // Generated one-time credentials sheet
  const [credentials, setCredentials] = useState<{
    departmentName: string;
    email: string;
    tempPassword: string;
    kind: 'created' | 'reset';
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const passwordInputRef = useRef<HTMLInputElement>(null);

  // Toggle status / remove confirmation
  const [busyHodId, setBusyHodId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<DepartmentSummary | null>(null);
  const [removing, setRemoving] = useState(false);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getDepartments();
      setDepartments(res.departments);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load departments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (adminUser.role === 'admin') void loadDepartments();
  }, [adminUser.role, loadDepartments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return departments.filter((d) => {
      if (streamFilter !== 'ALL' && d.stream !== streamFilter) return false;
      if (q) {
        return (
          d.name.toLowerCase().includes(q) ||
          d.shortName.toLowerCase().includes(q) ||
          d.stream.toLowerCase().includes(q) ||
          (d.hod?.name ?? '').toLowerCase().includes(q) ||
          (d.hod?.email ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [departments, streamFilter, search]);

  const summary = useMemo(() => {
    const withHod = departments.filter((d) => d.hod !== null).length;
    const readyClasses = departments.filter((d) => d.readiness.hasClasses).length;
    const totalEligible = departments.reduce((n, d) => n + d.eligibleStudents, 0);
    const totalSubmitted = departments.reduce((n, d) => n + d.submittedStudents, 0);
    const avgParticipation =
      totalEligible > 0 ? Math.round((totalSubmitted / totalEligible) * 1000) / 10 : 0;
    return { withHod, readyClasses, avgParticipation, totalEligible, totalSubmitted };
  }, [departments]);

  if (adminUser.role !== 'admin') {
    return <Navigate to="/admin" replace />;
  }

  async function handleInitializeAll() {
    setInitializing(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.initializeDepartments();
      setDepartments(res.departments);
      setNotice(
        res.createdCount > 0
          ? `Initialized ${res.createdCount} new official class${res.createdCount === 1 ? '' : 'es'} across all 14 departments (${res.existingCount} already existed).`
          : `All ${res.totalOfficialClasses} official classes across the 14 departments are already initialized.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initialize departments.');
    } finally {
      setInitializing(false);
    }
  }

  function openAssignSheet(dept: DepartmentSummary) {
    setAssignTarget(dept);
    setHodName('');
    setHodEmail('');
    setHodDesignation('Head of Department');
    setAssignError(null);
  }

  async function handleAssignSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!assignTarget) return;
    setAssignError(null);
    if (!hodName.trim() || !hodEmail.trim()) {
      setAssignError('Enter the HOD name and institutional email.');
      return;
    }
    setAssignSaving(true);
    try {
      const res = await api.createDepartmentHod(assignTarget.id, {
        name: hodName.trim(),
        email: hodEmail.trim(),
        designation: hodDesignation.trim() || 'Head of Department',
      });
      const deptName = assignTarget.name;
      setAssignTarget(null);
      setCopied(false);
      setCopyStatus('');
      setCredentials({
        departmentName: deptName,
        email: res.hod.email,
        tempPassword: res.tempPassword,
        kind: 'created',
      });
      await loadDepartments();
    } catch (err) {
      setAssignError(err instanceof Error ? err.message : 'Unable to assign HOD.');
    } finally {
      setAssignSaving(false);
    }
  }

  async function handleResetPassword(dept: DepartmentSummary) {
    if (!dept.hod) return;
    setBusyHodId(dept.id);
    setError(null);
    try {
      const res = await api.resetDepartmentHodPassword(dept.id);
      setCopied(false);
      setCopyStatus('');
      setCredentials({
        departmentName: dept.name,
        email: res.email,
        tempPassword: res.tempPassword,
        kind: 'reset',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset HOD password.');
    } finally {
      setBusyHodId(null);
    }
  }

  async function handleToggleHodStatus(dept: DepartmentSummary) {
    if (!dept.hod) return;
    setBusyHodId(dept.id);
    setError(null);
    try {
      await api.setDepartmentHodStatus(dept.id, !dept.hod.active);
      setNotice(
        `${dept.hod.name} (${dept.shortName}) login ${dept.hod.active ? 'deactivated' : 'reactivated'}.`
      );
      await loadDepartments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update HOD login status.');
    } finally {
      setBusyHodId(null);
    }
  }

  async function handleConfirmRemoveHod() {
    if (!removeTarget) return;
    setRemoving(true);
    setError(null);
    try {
      await api.deleteDepartmentHod(removeTarget.id);
      setNotice(`Removed HOD login from ${removeTarget.name}. You can now assign a new HOD.`);
      setRemoveTarget(null);
      await loadDepartments();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove HOD login.');
      setRemoveTarget(null);
    } finally {
      setRemoving(false);
    }
  }

  async function copyPassword() {
    if (!credentials) return;
    try {
      await navigator.clipboard.writeText(credentials.tempPassword);
      setCopied(true);
      setCopyStatus('Password copied.');
    } catch {
      passwordInputRef.current?.select();
      setCopyStatus('Copy the selected password manually.');
    }
  }

  return (
    <div className="space-y-6">
      <LargePageHeader
        title="Departments & HODs"
        subtitle="Manage all 14 SIES departments, assign one dedicated HOD login per department, and monitor live participation."
        actions={
          <Button
            variant="primary"
            onClick={() => void handleInitializeAll()}
            loading={initializing}
            loadingLabel="Initializing…"
            className="whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Initialize all 14 departments</span>
          </Button>
        }
      />

      {notice && (
        <div
          role="status"
          className="rounded-[16px] bg-[#ECFDF5] px-4 py-3.5 text-[#047857] text-[14px] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss notice"
            onClick={() => setNotice(null)}
            className="text-[#047857]/70 hover:text-[#047857] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {!loading && !error && departments.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Panel className="p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <span
                className={`w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0 ring-1 ring-inset ${
                  summary.withHod < departments.length
                    ? 'bg-[#FFFBEB] text-[#B45309] ring-[#FDE68A]/90'
                    : 'bg-[#ECFDF5] text-[#047857] ring-[#A7F3D0]/80'
                }`}
              >
                <UserCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#0C1322]">HODs assigned</p>
                <p className="text-[12px] text-[#0C1322]/55 mt-0.5">1 login per department</p>
              </div>
            </div>
            <p
              className={`font-heading text-[30px] font-bold leading-none tabular-nums shrink-0 ${
                summary.withHod < departments.length ? 'text-[#B45309]' : 'text-[#047857]'
              }`}
            >
              {summary.withHod}/{departments.length}
            </p>
          </Panel>

          <Panel className="p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-[14px] bg-[#E6F4F5] text-[#0B6E75] ring-1 ring-inset ring-[#99DCE0]/75 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#0C1322]">Initialized</p>
                <p className="text-[12px] text-[#0C1322]/55 mt-0.5">Official class structure</p>
              </div>
            </div>
            <p className="font-heading text-[30px] font-bold text-[#0B6E75] leading-none tabular-nums shrink-0">
              {summary.readyClasses}/{departments.length}
            </p>
          </Panel>

          <Panel className="p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-[14px] bg-[#EEF2FF] text-[#4338CA] ring-1 ring-inset ring-[#C7D2FE]/80 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#0C1322]">Participation</p>
                <p className="text-[12px] text-[#0C1322]/55 mt-0.5 tabular-nums">
                  {summary.totalSubmitted}/{summary.totalEligible} eligible submitted
                </p>
              </div>
            </div>
            <p
              className={`font-heading text-[30px] font-bold leading-none tabular-nums shrink-0 ${
                getParticipationTone(summary.avgParticipation).text
              }`}
            >
              {summary.avgParticipation}%
            </p>
          </Panel>
        </div>
      )}

      {/* Stream filter + search */}
      <Panel className="p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="overflow-x-auto max-w-full -mx-0.5 px-0.5 shrink-0">
          <SegmentedControl<StreamFilter>
            ariaLabel="Filter departments by stream"
            value={streamFilter}
            onChange={setStreamFilter}
            options={[
              { value: 'ALL', label: 'All' },
              { value: 'Commerce', label: 'Commerce' },
              { value: 'Arts', label: 'Arts' },
              { value: 'Science', label: 'Science' },
            ]}
          />
        </div>
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-[#0C1322]/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search departments or HODs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search department name or HOD email…"
            className="w-full min-h-[46px] pl-10 pr-3.5 rounded-[12px] bg-[#F7F8F5] border border-[#0C1322]/[0.1] text-[14px] text-[#0C1322] placeholder:text-[#0C1322]/45 focus:bg-white focus:border-[#0B6E75] focus:ring-3 focus:ring-[#0B6E75]/14 outline-none transition-all"
          />
        </div>
      </Panel>

      {loading && <LoadingState label="Loading all 14 departments…" rows={6} />}
      {!loading && error && <ErrorState message={error} onRetry={loadDepartments} />}

      {!loading && !error && filtered.length === 0 && (
        <EmptyState
          title="No matching departments"
          description="Try clearing your search or stream filter."
          actionLabel="Clear filters"
          onAction={() => {
            setSearch('');
            setStreamFilter('ALL');
          }}
        />
      )}

      {!loading && !error && filtered.length > 0 && (
        <Panel className="overflow-hidden">
          {/* Desktop table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-[14px]">
              <thead className="bg-[#F7F8F5] text-[12px] font-semibold text-[#0C1322]/60">
                <tr>
                  <th className="py-3 px-5">Department</th>
                  <th className="py-3 px-4">Readiness</th>
                  <th className="py-3 px-4">Participation</th>
                  <th className="py-3 px-4">HOD Login (max 1)</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0C1322]/[0.06]">
                {filtered.map((dept) => {
                  const busy = busyHodId === dept.id;
                  const style = getStreamStyle(dept.stream);
                  const pTone = getParticipationTone(dept.responseRate);
                  const monogram = getDepartmentMonogram(dept.shortName, dept.name);
                  return (
                    <tr key={dept.id} className="hover:bg-[#F7F8F5] transition-colors">
                      <td className="py-4 px-5">
                        <div className="flex items-start gap-3">
                          <span
                            aria-hidden="true"
                            className={`w-10 h-10 rounded-[12px] font-heading text-[13px] font-bold flex items-center justify-center shrink-0 mt-0.5 ring-1 ring-inset ${style.tileBg} ${style.tileText} ${style.ring}`}
                          >
                            {monogram}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0C1322]">{dept.name}</p>
                            <p className="text-[12px] text-[#0C1322]/55 mt-0.5">
                              <span className={`font-semibold ${style.labelText}`}>{dept.stream}</span>
                              <span> · {dept.levels.join(' · ')}</span>
                              {dept.tracks.length > 0 ? ` · ${dept.tracks.join(' / ')}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        <p className="text-[13px] font-medium text-[#0C1322] tabular-nums">
                          {dept.classesCount} classes · {dept.teachersCount} teachers
                        </p>
                        <p className="text-[12px] text-[#0C1322]/55 tabular-nums mt-0.5">
                          {dept.subjectsCount} subjects · {dept.studentsCount} students
                        </p>
                      </td>

                      <td className="py-4 px-4 w-52">
                        <div className="flex justify-between text-[12px] font-medium tabular-nums mb-1.5">
                          <span className="text-[#0C1322]/58">
                            {dept.submittedStudents}/{dept.eligibleStudents}
                          </span>
                          <span className={`font-bold ${pTone.text}`}>{dept.responseRate}%</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-[#EAECE6] overflow-hidden">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${Math.min(100, Math.max(0, dept.responseRate))}%` }}
                            transition={{ duration: 0.45, ease: EASE_SETTLE }}
                            className={`h-full rounded-full ${pTone.bar}`}
                          />
                        </div>
                      </td>

                      <td className="py-4 px-4">
                        {dept.hod ? (
                          <div className="flex items-center gap-2.5 min-w-0">
                            <InitialsAvatar name={dept.hod.name} size="sm" tone={dept.hod.active ? 'teal' : 'navy'} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-[13px] font-semibold text-[#0C1322] truncate">
                                  {dept.hod.name}
                                </p>
                                <StatusPill tone={dept.hod.active ? 'emerald' : 'neutral'}>
                                  {dept.hod.active ? 'Active' : 'Paused'}
                                </StatusPill>
                              </div>
                              <p className="text-[12px] text-[#0C1322]/55 truncate">{dept.hod.email}</p>
                            </div>
                          </div>
                        ) : (
                          <span className="text-[13px] font-medium text-[#B45309]">Pending assignment</span>
                        )}
                      </td>

                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        {dept.hod ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busy}
                              onClick={() => void handleResetPassword(dept)}
                              title="Reset HOD password"
                            >
                              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Reset</span>
                            </Button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleToggleHodStatus(dept)}
                              aria-label={dept.hod.active ? `Deactivate HOD for ${dept.name}` : `Reactivate HOD for ${dept.name}`}
                              title={dept.hod.active ? 'Deactivate login' : 'Reactivate login'}
                              className="min-w-[38px] min-h-[38px] rounded-[10px] bg-[#F7F8F5] hover:bg-[#EFEFE9] text-[#0C1322]/70 hover:text-[#0C1322] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {dept.hod.active ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setRemoveTarget(dept)}
                              aria-label={`Remove HOD from ${dept.name}`}
                              title="Remove HOD"
                              className="min-w-[38px] min-h-[38px] rounded-[10px] bg-[#F7F8F5] hover:bg-[#FFF1F2] text-[#0C1322]/55 hover:text-[#BE123C] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <Button
                            variant="amber"
                            size="sm"
                            onClick={() => openAssignSheet(dept)}
                          >
                            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Assign HOD</span>
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile / Tablet stacked list */}
          <div className="lg:hidden divide-y divide-[#0C1322]/[0.06]">
            {filtered.map((dept) => {
              const busy = busyHodId === dept.id;
              return (
                <div key={dept.id} className="p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-heading text-[16px] font-bold text-[#0C1322]">{dept.name}</h3>
                      <p className="text-[12px] text-[#0C1322]/55 mt-0.5">
                        {dept.stream} · {dept.levels.join(' · ')}
                        {dept.tracks.length > 0 ? ` · ${dept.tracks.join(' / ')}` : ''}
                      </p>
                    </div>
                    <span className="text-[13px] font-bold text-[#0B6E75] tabular-nums shrink-0">
                      {dept.responseRate}%
                    </span>
                  </div>

                  <p className="text-[12px] text-[#0C1322]/65 tabular-nums">
                    {dept.classesCount} classes · {dept.teachersCount} teachers · {dept.subjectsCount} subjects · {dept.studentsCount} students
                  </p>

                  <div className="h-1.5 w-full rounded-full bg-[#EAECE6] overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, Math.max(0, dept.responseRate))}%` }}
                      className="h-full rounded-full bg-[#0B6E75]"
                    />
                  </div>

                  {dept.hod ? (
                    <div className="rounded-[12px] bg-[#F7F8F5] p-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-[13px] font-semibold text-[#0C1322] truncate">{dept.hod.name}</p>
                          <StatusPill tone={dept.hod.active ? 'green' : 'neutral'}>
                            {dept.hod.active ? 'Active' : 'Paused'}
                          </StatusPill>
                        </div>
                        <p className="text-[12px] text-[#0C1322]/55 truncate">{dept.hod.email}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleResetPassword(dept)}
                        >
                          Reset
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleToggleHodStatus(dept)}
                        >
                          {dept.hod.active ? 'Pause' : 'Enable'}
                        </Button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setRemoveTarget(dept)}
                          aria-label={`Remove HOD from ${dept.name}`}
                          className="min-w-[38px] min-h-[38px] rounded-[10px] bg-white hover:bg-[#FFF1F2] text-[#BE123C] inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <Button variant="primary" size="sm" fullWidth onClick={() => openAssignSheet(dept)}>
                      <UserPlus className="w-4 h-4" aria-hidden="true" />
                      <span>Assign HOD login</span>
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>
      )}

      {/* Assign HOD Sheet */}
      <Sheet
        open={assignTarget !== null}
        onClose={() => (assignSaving ? undefined : setAssignTarget(null))}
        title="Assign department HOD"
        description={assignTarget ? `${assignTarget.name} · Only one HOD login is allowed.` : undefined}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button variant="secondary" disabled={assignSaving} onClick={() => setAssignTarget(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="assign-hod-form"
              variant="primary"
              loading={assignSaving}
              loadingLabel="Creating…"
            >
              Create HOD login
            </Button>
          </>
        }
      >
        <form id="assign-hod-form" onSubmit={handleAssignSubmit} className="space-y-4">
          {assignError && (
            <p role="alert" className="rounded-[12px] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] text-[#BE123C]">
              {assignError}
            </p>
          )}
          <FloatingField
            id="hod-name"
            label="Full name"
            hint="Example: Dr. Meera Kulkarni"
            value={hodName}
            onChange={(e) => setHodName(e.target.value)}
            required
          />
          <FloatingField
            id="hod-email"
            type="email"
            label="Institutional email"
            hint="Used to sign into the department panel"
            value={hodEmail}
            onChange={(e) => setHodEmail(e.target.value)}
            required
          />
          <FloatingField
            id="hod-desig"
            label="Designation"
            value={hodDesignation}
            onChange={(e) => setHodDesignation(e.target.value)}
          />
        </form>
      </Sheet>

      {/* One-time generated credentials sheet */}
      <Sheet
        open={credentials !== null}
        onClose={() => setCredentials(null)}
        title={credentials?.kind === 'created' ? 'HOD login created' : 'HOD password reset'}
        description={credentials?.departmentName}
        maxWidthClass="max-w-md"
        footer={
          <Button variant="primary" onClick={() => setCredentials(null)}>
            Done
          </Button>
        }
      >
        {credentials && (
          <div className="space-y-4">
            <div className="rounded-[14px] bg-[#F7F8F5] p-3.5 text-[14px]">
              <p className="text-[12px] text-[#0C1322]/55">Sign-in email</p>
              <p className="font-semibold text-[#0C1322] break-words mt-0.5">{credentials.email}</p>
            </div>
            <p className="text-[13px] text-[#0C1322]/75 leading-relaxed">
              Share this temporary password securely with the HOD. It is shown only once.
            </p>
            <div className="flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <label
                  htmlFor="hod-temp-password"
                  className="block text-[12px] font-medium text-[#0C1322]/65 mb-1.5"
                >
                  Temporary password
                </label>
                <input
                  id="hod-temp-password"
                  ref={passwordInputRef}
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
        )}
      </Sheet>

      <ConfirmSheet
        open={removeTarget !== null}
        onClose={() => (removing ? undefined : setRemoveTarget(null))}
        onConfirm={() => void handleConfirmRemoveHod()}
        loading={removing}
        title={`Remove HOD from ${removeTarget?.shortName ?? 'department'}?`}
        description="The current HOD will immediately lose access to their department portal. You can assign a replacement HOD right after."
        confirmLabel="Remove HOD"
        tone="danger"
      />
    </div>
  );
}
