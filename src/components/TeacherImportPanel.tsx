import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { api, API_ENDPOINTS, getAuthHeadersForUrl } from '../services/api';
import { readSpreadsheetRows, writeSpreadsheetFile } from '../services/spreadsheet';
import type {
  TeacherImportCommitPayload,
  TeacherImportEntityStatus,
  TeacherImportPreviewPayload,
  TeacherImportRowInput,
  TeacherImportRowResult,
} from '../types';
import {
  extractTeacherImportRow,
  sanitizeSpreadsheetCell,
  TEACHER_IMPORT_MAX_ROWS,
  TEACHER_IMPORT_SHEET_NAME,
  TEACHER_IMPORT_TEMPLATE_URL,
} from '../../shared/teacherImport';
import { formatBmsSubjectTag } from '../../shared/bmsElectives';
import { Button, Panel, StatusPill, type StatusTone } from './ui';

function statusBadge(status: TeacherImportEntityStatus) {
  const map: Record<TeacherImportEntityStatus, { tone: StatusTone; label: string }> = {
    create: { tone: 'green', label: 'New' },
    existing: { tone: 'neutral', label: 'Existing' },
    duplicate_in_file: { tone: 'purple', label: 'Duplicate' },
    error: { tone: 'red', label: 'Error' },
  };
  const cfg = map[status] ?? map.error;
  return <StatusPill tone={cfg.tone}>{cfg.label}</StatusPill>;
}

function downloadRejectedExcel(rows: TeacherImportRowResult[], filename: string) {
  const headers = [
    'Row',
    'teacherName',
    'teacherDepartment',
    'className',
    'semester',
    'subjectName',
    'subjectType',
    'electiveGroup',
    'bmsRole',
    'bmsArea',
    'teachingMode',
    'batch',
    'academicYear',
    'errors',
  ];
  const dataRows = rows.map((r) => [
    r.rowNumber,
    sanitizeSpreadsheetCell(r.teacherName),
    sanitizeSpreadsheetCell(r.teacherDepartment),
    sanitizeSpreadsheetCell(r.className),
    sanitizeSpreadsheetCell(r.semester),
    sanitizeSpreadsheetCell(r.subjectName),
    sanitizeSpreadsheetCell(r.subjectType),
    sanitizeSpreadsheetCell(r.electiveGroup ?? ''),
    sanitizeSpreadsheetCell(r.bmsRole ?? ''),
    sanitizeSpreadsheetCell(r.bmsArea ?? ''),
    sanitizeSpreadsheetCell(r.teachingMode),
    sanitizeSpreadsheetCell(r.batch ?? ''),
    sanitizeSpreadsheetCell(r.academicYear),
    sanitizeSpreadsheetCell(r.errors.join('; ')),
  ]);
  void writeSpreadsheetFile(filename, [{ name: 'Rejected Rows', headers, rows: dataRows }]);
}

export function TeacherImportPanel({
  onImported,
  lockedDepartment,
}: {
  onImported: () => Promise<void> | void;
  lockedDepartment?: string | null;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadFilename, setUploadFilename] = useState('');
  const [rawRows, setRawRows] = useState<TeacherImportRowInput[] | null>(null);
  const [preview, setPreview] = useState<TeacherImportPreviewPayload | null>(null);
  const [commitResult, setCommitResult] = useState<TeacherImportCommitPayload | null>(null);
  const [busy, setBusy] = useState<'preview' | 'commit' | 'template' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  async function handleDownloadTemplate() {
    setError(null);
    setBusy('template');
    try {
      let res = await fetch(API_ENDPOINTS.teacherTemplate, {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: getAuthHeadersForUrl(API_ENDPOINTS.teacherTemplate),
      }).catch(() => null);
      if (!res || !res.ok || (res.headers.get('content-type') || '').toLowerCase().includes('text/html')) {
        res = await fetch(TEACHER_IMPORT_TEMPLATE_URL, { cache: 'no-store' });
      }
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || contentType.includes('text/html')) {
        throw new Error(
          'Template file could not be downloaded from the server. Please try again.'
        );
      }

      const blob = await res.blob();
      const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
      if (head[0] !== 0x50 || head[1] !== 0x4b) {
        throw new Error('Downloaded template is not a valid Excel (.xlsx) workbook.');
      }

      const disposition = res.headers.get('content-disposition') ?? '';
      const filenameMatch = disposition.match(/filename="([^"]+)"/i);
      const safeDeptSlug = lockedDepartment
        ? lockedDepartment.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '')
        : '';
      const downloadName =
        filenameMatch?.[1] ||
        (safeDeptSlug
          ? `SIES_Teacher_Import_${safeDeptSlug}.xlsx`
          : 'SIES_Teacher_Import_Template.xlsx');

      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url;
        link.download = downloadName;
        document.body.appendChild(link);
        link.click();
        link.remove();
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download the template file.');
    } finally {
      setBusy(null);
    }
  }

  async function processFile(file: File) {
    setError(null);
    setCommitResult(null);
    setPreview(null);
    setRawRows(null);
    setUploadFilename(file.name);
    setBusy('preview');

    try {
      const { rows: parsedJson } = await readSpreadsheetRows(file, {
        sheetName: TEACHER_IMPORT_SHEET_NAME,
        maxRows: TEACHER_IMPORT_MAX_ROWS,
      });
      if (parsedJson.length === 0) throw new Error(`The "${TEACHER_IMPORT_SHEET_NAME}" sheet is empty.`);

      const extracted = parsedJson.map((row, idx) => extractTeacherImportRow(row, idx + 2));
      const previewPayload = await api.previewTeacherImport(extracted);
      setRawRows(extracted);
      setPreview(previewPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse or preview the uploaded file.');
    } finally {
      setBusy(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (busy !== null) return;
    const file = e.dataTransfer.files?.[0];
    if (file) void processFile(file);
  }

  async function handleConfirmImport() {
    if (!rawRows || !preview || preview.summary.validRows === 0) return;
    setError(null);
    setBusy('commit');
    try {
      const result = await api.commitTeacherImport(rawRows);
      setCommitResult(result);
      setPreview(null);
      setRawRows(null);
      setUploadFilename('');
      await onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to commit bulk teacher import.');
    } finally {
      setBusy(null);
    }
  }

  function handleDiscard() {
    setPreview(null);
    setRawRows(null);
    setUploadFilename('');
    setError(null);
  }

  const invalidRows = preview?.rows.filter((r) => !r.valid) ?? [];
  const warningRows = preview?.rows.filter((r) => r.warnings.length > 0) ?? [];
  const fileWarnings = preview?.fileWarnings ?? [];

  return (
    <Panel className="p-5 sm:p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
        <div className="min-w-0">
          <h2
            id="bulk-teacher-import-heading"
            className="font-heading text-[18px] font-bold text-[#0C1322] flex items-center gap-2"
          >
            <FileSpreadsheet className="w-5 h-5 text-[#0B6E75] shrink-0" aria-hidden="true" />
            <span>Bulk teacher import</span>
          </h2>
          <p className="text-[13px] text-[#0C1322]/65 mt-1 leading-relaxed">
            {lockedDepartment ? (
              <>
                Default department: <strong className="text-[#0C1322]">{lockedDepartment}</strong>{' '}
                (used when <code className="text-[12px] font-medium">teacherDepartment</code> is left
                blank). One row per teacher, subject, and class. Teachers and classes from other
                departments (such as CS, DS, or others) are accepted, reused if already on file, and
                mapped automatically.
              </>
            ) : (
              <>
                One row per teacher, subject, and class across all 14 SIES departments (including
                FY/SY-only B.Sc. AI and B.A.M.M.C. Advertising/Journalism tracks). Required:
                teacherName, teacherDepartment, className, semester, subjectName. Optional:
                subjectType, electiveGroup, bmsRole, bmsArea, teachingMode, batch, academicYear.
              </>
            )}
          </p>
        </div>

        <Button
          variant="secondary"
          disabled={busy !== null}
          loading={busy === 'template'}
          loadingLabel="Downloading…"
          onClick={handleDownloadTemplate}
          className="shrink-0"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>Template .xlsx</span>
        </Button>
      </div>

      {/* Drag-and-drop upload zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (busy === null) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`rounded-[16px] border-2 border-dashed p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors ${
          dragging
            ? 'border-[#0B6E75] bg-[#E6F4F5]'
            : 'border-[#0C1322]/[0.14] bg-[#F7F8F5]'
        }`}
      >
        <div className="flex items-center gap-3.5 text-center sm:text-left flex-col sm:flex-row">
          <span className="w-11 h-11 rounded-[12px] bg-white text-[#0B6E75] shadow-panel flex items-center justify-center shrink-0">
            <Upload className="w-5 h-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[14px] font-semibold text-[#0C1322]">
              Drop your workbook here, or choose a file
            </p>
            <p className="text-[12px] text-[#0C1322]/55 mt-0.5">
              Reads the &ldquo;{TEACHER_IMPORT_SHEET_NAME}&rdquo; sheet (.xlsx, .xls, or .csv)
            </p>
          </div>
        </div>

        <label
          className={`min-h-[44px] px-4 rounded-[12px] bg-[#0B6E75] hover:bg-[#08565C] text-white text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors shrink-0 ${
            busy !== null ? 'opacity-60 pointer-events-none' : ''
          }`}
        >
          <Upload className="w-4 h-4" aria-hidden="true" />
          <span>{busy === 'preview' ? 'Checking file…' : 'Upload Excel / CSV'}</span>
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            disabled={busy !== null}
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[14px] bg-[#FFF1F2] px-4 py-3.5 text-[#BE123C] text-[14px]"
        >
          {error}
        </div>
      )}

      {commitResult && (
        <div
          role="status"
          className="rounded-[16px] bg-[#ECFDF5] p-4 text-[#047857] text-[14px] space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">Import saved in a single transaction.</p>
              <p className="tabular-nums text-[13px] text-[#047857]/90">
                Created: <strong>{commitResult.created.teachers}</strong> teacher(s),{' '}
                <strong>{commitResult.created.classes}</strong> class(es),{' '}
                <strong>{commitResult.created.subjects}</strong> subject(s),{' '}
                <strong>{commitResult.created.assignments}</strong> assignment(s). Skipped
                existing/duplicate assignments: <strong>{commitResult.skippedAssignments}</strong>.
                {commitResult.rejected.length > 0 && (
                  <>
                    {' '}
                    Rejected rows:{' '}
                    <strong className="text-[#BE123C]">{commitResult.rejected.length}</strong>.
                  </>
                )}
              </p>
            </div>
          </div>
          {commitResult.rejected.length > 0 && (
            <Button
              variant="danger-subtle"
              size="sm"
              onClick={() =>
                downloadRejectedExcel(commitResult.rejected, 'SIES_Teacher_Import_Rejected_Rows.xlsx')
              }
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download rejected rows (.xlsx)</span>
            </Button>
          )}
        </div>
      )}

      {preview && (
        <div className="border-t border-[#0C1322]/[0.07] pt-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-heading text-[17px] font-bold text-[#0C1322]">
                Import preview (nothing saved yet)
              </h3>
              <p className="text-[13px] text-[#0C1322]/60 mt-0.5 tabular-nums">
                {uploadFilename} · {preview.summary.totalRows} rows scanned ·{' '}
                <strong className="text-[#047857]">{preview.summary.validRows} valid</strong> ·{' '}
                <strong className="text-[#BE123C]">{preview.summary.errorRows} errors</strong> ·{' '}
                <strong className="text-[#4338CA]">{preview.summary.warningCount} warning(s)</strong>
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleDiscard}
              disabled={busy === 'commit'}
              aria-label="Discard upload preview"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Discard</span>
            </Button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-[13px] tabular-nums">
            <div className="rounded-[14px] bg-[#F7F8F5] p-3.5">
              <p className="text-[12px] font-medium text-[#0C1322]/55">Teachers</p>
              <p className="mt-1 font-semibold text-[#0C1322]">
                {preview.summary.teachers.create} new · {preview.summary.teachers.existing} existing
              </p>
            </div>
            <div className="rounded-[14px] bg-[#F7F8F5] p-3.5">
              <p className="text-[12px] font-medium text-[#0C1322]/55">Classes</p>
              <p className="mt-1 font-semibold text-[#0C1322]">
                {preview.summary.classes.create} new · {preview.summary.classes.existing} existing
              </p>
            </div>
            <div className="rounded-[14px] bg-[#F7F8F5] p-3.5">
              <p className="text-[12px] font-medium text-[#0C1322]/55">Subjects</p>
              <p className="mt-1 font-semibold text-[#0C1322]">
                {preview.summary.subjects.create} new · {preview.summary.subjects.existing} existing
              </p>
            </div>
            <div className="rounded-[14px] bg-[#F7F8F5] p-3.5">
              <p className="text-[12px] font-medium text-[#0C1322]/55">Assignments</p>
              <p className="mt-1 font-semibold text-[#0C1322]">
                {preview.summary.assignments.create} new · {preview.summary.assignments.existing} existing
                {preview.summary.assignments.skippedDuplicates > 0 &&
                  ` · ${preview.summary.assignments.skippedDuplicates} dup`}
              </p>
            </div>
          </div>

          {(warningRows.length > 0 || fileWarnings.length > 0) && (
            <div
              role="region"
              aria-label="Spreadsheet validation warnings"
              className="rounded-[14px] bg-[#EEF2FF] p-4 space-y-2 text-[#4338CA]"
            >
              <p className="flex items-center gap-2 font-semibold text-[14px]">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Warnings ({preview.summary.warningCount})</span>
              </p>
              <ul className="space-y-1 text-[12px] tabular-nums">
                {fileWarnings.map((warning, idx) => (
                  <li key={`file-warn-${idx}`} className="font-medium">
                    {warning}
                  </li>
                ))}
                {warningRows.map((row) => (
                  <li key={`warn-${row.rowNumber}`}>
                    Row {row.rowNumber} ({row.teacherName || '—'} · {row.className || '—'}):{' '}
                    {row.warnings.join(' · ')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {invalidRows.length > 0 && (
            <div
              role="region"
              aria-label="Spreadsheet rejected rows"
              className="rounded-[14px] bg-[#FFF1F2] p-4 space-y-3 text-[#BE123C]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 font-semibold text-[14px]">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Rejected rows ({invalidRows.length} excluded from import)</span>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    downloadRejectedExcel(invalidRows, 'SIES_Teacher_Import_Rejected_Rows.xlsx')
                  }
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download rejected rows (.xlsx)</span>
                </Button>
              </div>
              <ul className="space-y-1 text-[12px] tabular-nums">
                {invalidRows.map((row) => (
                  <li key={`err-${row.rowNumber}`}>
                    Row {row.rowNumber} ({row.teacherName || '—'}): {row.errors.join(' · ')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-[16px] border border-[#0C1322]/[0.08] overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[#F7F8F5] text-[12px] font-semibold text-[#0C1322]/60">
                <tr>
                  <th className="py-3 px-3.5">Row</th>
                  <th className="py-3 px-3.5">Teacher</th>
                  <th className="py-3 px-3.5">Class &amp; semester</th>
                  <th className="py-3 px-3.5">Subject</th>
                  <th className="py-3 px-3.5">Mode / batch / year</th>
                  <th className="py-3 px-3.5">Status</th>
                  <th className="py-3 px-3.5">Messages</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0C1322]/[0.06]">
                {preview.rows.map((row) => (
                  <tr
                    key={row.rowNumber}
                    className={row.valid ? 'bg-white' : 'bg-[#FFF1F2]/60'}
                  >
                    <td className="py-3 px-3.5 tabular-nums text-[#0C1322]/60">
                      {row.rowNumber}
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-semibold text-[#0C1322]">
                          {row.teacherName || '—'}
                        </span>
                        {statusBadge(row.teacherStatus)}
                      </div>
                      <p className="text-[12px] text-[#0C1322]/55 mt-0.5">
                        {row.teacherDepartment || '—'}
                        {row.teacherStatus === 'create' && row.email && (
                          <>
                            {' · '}
                            <span className="text-[#0B6E75] font-medium">{row.email}</span>
                            <span> (generated)</span>
                          </>
                        )}
                        {row.teacherStatus === 'existing' && (
                          <>
                            {' · '}
                            {row.email ? <span>{row.email}</span> : <span>No email on file</span>}
                          </>
                        )}
                      </p>
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-[#0C1322]">{row.className || '—'}</span>
                        {statusBadge(row.classStatus)}
                      </div>
                      <p className="text-[12px] text-[#0C1322]/55 mt-0.5">{row.semester || '—'}</p>
                    </td>
                    <td className="py-3 px-3.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-[#0C1322]">{row.subjectName || '—'}</span>
                        {statusBadge(row.subjectStatus)}
                        {row.bmsRole && row.bmsArea ? (
                          <StatusPill tone={row.bmsRole === 'Major' ? 'teal' : 'purple'}>
                            {formatBmsSubjectTag(row.bmsRole, row.bmsArea)}
                          </StatusPill>
                        ) : row.subjectType && row.subjectType !== 'Core' && (
                          <StatusPill tone={row.subjectType === 'OE' ? 'teal' : 'purple'}>
                            {row.electiveGroup ? `${row.subjectType} · ${row.electiveGroup}` : row.subjectType}
                          </StatusPill>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3.5 text-[12px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-[#0C1322]">{row.teachingMode || '—'}</span>
                        {statusBadge(row.assignmentStatus)}
                      </div>
                      <p className="text-[#0C1322]/55 mt-0.5 tabular-nums">
                        {row.batch ? `Batch ${row.batch}` : 'Whole class'} · {row.academicYear}
                      </p>
                    </td>
                    <td className="py-3 px-3.5">
                      <StatusPill tone={row.valid ? 'green' : 'red'}>
                        {row.valid ? 'Valid' : 'Rejected'}
                      </StatusPill>
                    </td>
                    <td className="py-3 px-3.5 text-[12px] max-w-[260px]">
                      {row.errors.length > 0 && (
                        <p className="text-[#BE123C] font-medium">{row.errors.join('; ')}</p>
                      )}
                      {row.warnings.length > 0 && (
                        <p className="text-[#4338CA] mt-0.5">{row.warnings.join('; ')}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end">
            <Button
              variant="navy"
              size="lg"
              disabled={preview.summary.validRows === 0 || busy !== null}
              loading={busy === 'commit'}
              loadingLabel="Saving valid rows…"
              onClick={handleConfirmImport}
            >
              Confirm import ({preview.summary.validRows} valid row
              {preview.summary.validRows === 1 ? '' : 's'})
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}
