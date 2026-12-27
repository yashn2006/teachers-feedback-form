import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Download, Upload, X } from 'lucide-react';
import { api, API_ENDPOINTS, downloadAuthenticatedXlsx } from '../services/api';
import { readSpreadsheetRows } from '../services/spreadsheet';
import {
  BMS_EXPECTED_COLUMNS,
  detectChoicesUploadFormat,
  extractBmsChoiceRow,
  extractGroupChoiceRow,
  OE_ELECTIVE_EXPECTED_COLUMNS,
  type ChoicesUploadFormat,
} from '../../shared/choicesImport';
import type {
  StudentBmsChoiceImportCommitPayload,
  StudentBmsChoiceImportPreviewPayload,
  StudentBmsChoiceImportRowInput,
  StudentChoiceImportCommitPayload,
  StudentChoiceImportPreviewPayload,
  StudentChoiceImportRowInput,
} from '../types';
import { Button, Sheet, StatusPill } from './ui';

interface ChoicesUploadSheetProps {
  open: boolean;
  onClose: () => void;
  onImported: (result: StudentChoiceImportCommitPayload | StudentBmsChoiceImportCommitPayload) => void;
}

export function ChoicesUploadSheet({ open, onClose, onImported }: ChoicesUploadSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [detectedFormat, setDetectedFormat] = useState<ChoicesUploadFormat | null>(null);
  const [dragging, setDragging] = useState(false);
  const [filename, setFilename] = useState('');
  const [parsedRows, setParsedRows] = useState<StudentChoiceImportRowInput[] | null>(null);
  const [parsedBmsRows, setParsedBmsRows] = useState<StudentBmsChoiceImportRowInput[] | null>(null);
  const [preview, setPreview] = useState<StudentChoiceImportPreviewPayload | null>(null);
  const [bmsPreview, setBmsPreview] = useState<StudentBmsChoiceImportPreviewPayload | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDetectedFormat(null);
    setFilename('');
    setParsedRows(null);
    setParsedBmsRows(null);
    setPreview(null);
    setBmsPreview(null);
    setError(null);
    setLoadingPreview(false);
    setCommitting(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, [open]);

  function resetFile() {
    setDetectedFormat(null);
    setFilename('');
    setParsedRows(null);
    setParsedBmsRows(null);
    setPreview(null);
    setBmsPreview(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleDownloadTemplate(format: ChoicesUploadFormat) {
    setError(null);
    const url = format === 'bms' ? API_ENDPOINTS.bmsChoicesTemplate : API_ENDPOINTS.choicesTemplate;
    const filename =
      format === 'bms' ? 'SIES_BMS_Choices_Template.xlsx' : 'SIES_Student_Choices_Template.xlsx';
    try {
      await downloadAuthenticatedXlsx(url, filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download template.');
    }
  }

  async function processFile(file: File) {
    setError(null);
    setDetectedFormat(null);
    setPreview(null);
    setBmsPreview(null);
    setParsedRows(null);
    setParsedBmsRows(null);
    setFilename(file.name);

    try {
      const { headers, rows: rawJson } = await readSpreadsheetRows(file);
      if (rawJson.length === 0) {
        if (headers.length > 0) {
          const check = detectChoicesUploadFormat(headers);
          if (!check.format) {
            setError(check.error);
            return;
          }
        }
        setError('The uploaded file contains no data rows.');
        return;
      }

      const detection = detectChoicesUploadFormat(headers);
      if (!detection.format) {
        setError(detection.error);
        return;
      }

      setDetectedFormat(detection.format);

      if (detection.format === 'bms') {
        const rows: StudentBmsChoiceImportRowInput[] = rawJson.map((raw, idx) =>
          extractBmsChoiceRow(raw, idx + 2)
        );
        setParsedBmsRows(rows);
        setLoadingPreview(true);
        const serverPreview = await api.previewBmsChoicesImport(rows);
        setBmsPreview(serverPreview);
      } else {
        const rows: StudentChoiceImportRowInput[] = rawJson.map((raw, idx) =>
          extractGroupChoiceRow(raw, idx + 2)
        );
        setParsedRows(rows);
        setLoadingPreview(true);
        const serverPreview = await api.previewChoicesImport(rows);
        setPreview(serverPreview);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read or preview choices file.');
    } finally {
      setLoadingPreview(false);
    }
  }

  const activeSummary = detectedFormat === 'bms' ? bmsPreview?.summary : preview?.summary;
  const readyCount = activeSummary?.readyRows ?? 0;

  async function handleCommit() {
    if (readyCount === 0 || !detectedFormat) return;
    setError(null);
    setCommitting(true);
    try {
      if (detectedFormat === 'bms') {
        if (!parsedBmsRows) return;
        const result = await api.commitBmsChoicesImport(parsedBmsRows);
        onImported(result);
      } else {
        if (!parsedRows) return;
        const result = await api.commitChoicesImport(parsedRows);
        onImported(result);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save uploaded choices.');
    } finally {
      setCommitting(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Upload student choices"
      description="The format is detected automatically from column headings (capital letters and extra spaces are ignored). Submitted students and attendance are never changed."
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loadingPreview || committing}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void handleCommit()}
            disabled={readyCount === 0 || committing || loadingPreview}
            loading={committing}
            loadingLabel="Saving choices…"
          >
            Confirm upload ({readyCount} ready)
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-[14px] bg-[#F7F8F5] p-4 space-y-3 text-[13px] text-[#0C1322]/75">
          <div className="space-y-1">
            <p>
              <strong className="text-[#0C1322]">OE / Elective:</strong>{' '}
              {OE_ELECTIVE_EXPECTED_COLUMNS.join(', ')}
            </p>
            <p>
              <strong className="text-[#0C1322]">BMS:</strong>{' '}
              {BMS_EXPECTED_COLUMNS.join(', ')} (valid areas: Finance, Marketing, HR, Operations; Major and Minor must differ)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleDownloadTemplate('group')}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>OE / Elective template (.xlsx)</span>
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleDownloadTemplate('bms')}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>BMS template (.xlsx)</span>
            </Button>
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void processFile(file);
          }}
          className={`rounded-[16px] border-2 border-dashed p-5 flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors ${
            dragging
              ? 'border-[#0B6E75] bg-[#E6F4F5]'
              : 'border-[#0C1322]/[0.14] bg-[#F7F8F5]'
          }`}
        >
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-[#0C1322] truncate">
              {filename || 'Drop a choices spreadsheet here, or browse'}
            </p>
            <p className="text-[12px] text-[#0C1322]/55 mt-0.5">
              {detectedFormat === 'bms'
                ? 'Detected format: BMS (rollNumber, major, minor)'
                : detectedFormat === 'group'
                  ? 'Detected format: OE / Elective (rollNumber, groupName, subjectName)'
                  : 'Supports .xlsx, .xls, and .csv files'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {filename && (
              <Button variant="secondary" size="sm" onClick={resetFile} aria-label="Clear file">
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Clear</span>
              </Button>
            )}
            <label className="min-h-[42px] px-4 rounded-[12px] bg-[#0B6E75] hover:bg-[#08565C] text-white text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors">
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>Choose file</span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void processFile(file);
                }}
              />
            </label>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[12px] bg-[#FFF1F2] px-3.5 py-2.5 text-[13px] text-[#BE123C] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {loadingPreview && (
          <p className="text-[13px] text-[#0C1322]/65">Validating rows against student records…</p>
        )}

        {activeSummary && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-[12px] tabular-nums">
              <StatusPill tone="teal">
                {detectedFormat === 'bms' ? 'BMS format' : 'OE / Elective format'}
              </StatusPill>
              <StatusPill tone="green">{activeSummary.readyRows} ready</StatusPill>
              <StatusPill tone="neutral">{activeSummary.unchangedRows} unchanged</StatusPill>
              {activeSummary.lockedRows > 0 && (
                <StatusPill tone="purple">{activeSummary.lockedRows} locked</StatusPill>
              )}
              {activeSummary.errorRows > 0 && (
                <StatusPill tone="red">{activeSummary.errorRows} errors</StatusPill>
              )}
            </div>

            {detectedFormat === 'bms' && bmsPreview && (
              <div className="rounded-[14px] border border-[#0C1322]/[0.08] overflow-x-auto max-h-[360px]">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead className="sticky top-0 bg-[#F7F8F5] text-[12px] font-semibold text-[#0C1322]/60 z-10">
                    <tr>
                      <th className="py-2.5 px-3">Row</th>
                      <th className="py-2.5 px-3">Roll no</th>
                      <th className="py-2.5 px-3">Student</th>
                      <th className="py-2.5 px-3">Major</th>
                      <th className="py-2.5 px-3">Minor</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0C1322]/[0.06]">
                    {bmsPreview.rows.map((row) => (
                      <tr
                        key={`${row.rowNumber}-${row.rollNumber}`}
                        className={
                          row.status === 'error'
                            ? 'bg-[#FFF1F2]/60'
                            : row.status === 'locked'
                              ? 'bg-[#EEF2FF]/50'
                              : 'bg-white'
                        }
                      >
                        <td className="py-2 px-3 tabular-nums text-[#0C1322]/55">{row.rowNumber}</td>
                        <td className="py-2 px-3 font-semibold tabular-nums text-[#0C1322]">
                          {row.rollNumber || '—'}
                        </td>
                        <td className="py-2 px-3 text-[#0C1322]/80">
                          {row.studentName ? (
                            <div>
                              <p className="font-medium text-[#0C1322]">{row.studentName}</p>
                              <p className="text-[11px] text-[#0C1322]/50">
                                {row.className} · {row.semester}
                              </p>
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 px-3 text-[#0C1322]/80">
                          {row.resolvedMajor ?? (row.major || '—')}
                        </td>
                        <td className="py-2 px-3 text-[#0C1322]/80">
                          {row.resolvedMinor ?? (row.minor || '—')}
                        </td>
                        <td className="py-2 px-3">
                          <div className="space-y-1">
                            <StatusPill
                              tone={
                                row.status === 'ready'
                                  ? 'green'
                                  : row.status === 'locked'
                                    ? 'purple'
                                    : row.status === 'error'
                                      ? 'red'
                                      : 'neutral'
                              }
                            >
                              {row.status === 'ready'
                                ? 'Ready'
                                : row.status === 'locked'
                                  ? 'Locked'
                                  : row.status === 'error'
                                    ? 'Error'
                                    : 'Unchanged'}
                            </StatusPill>
                            {row.errors.length > 0 && (
                              <p className="text-[11px] text-[#BE123C] leading-snug">
                                {row.errors.join(' · ')}
                              </p>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {detectedFormat === 'group' && preview && (
              <div className="rounded-[14px] border border-[#0C1322]/[0.08] overflow-x-auto max-h-[360px]">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead className="sticky top-0 bg-[#F7F8F5] text-[12px] font-semibold text-[#0C1322]/60 z-10">
                    <tr>
                      <th className="py-2.5 px-3">Row</th>
                      <th className="py-2.5 px-3">Roll no</th>
                      <th className="py-2.5 px-3">Student</th>
                      <th className="py-2.5 px-3">Group</th>
                      <th className="py-2.5 px-3">Subject</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#0C1322]/[0.06]">
                    {preview.rows.map((row) => (
                      <tr
                        key={`${row.rowNumber}-${row.rollNumber}-${row.groupName}`}
                        className={
                          row.status === 'error'
                            ? 'bg-[#FFF1F2]/60'
                            : row.status === 'locked'
                              ? 'bg-[#EEF2FF]/50'
                              : 'bg-white'
                        }
                      >
                        <td className="py-2 px-3 tabular-nums text-[#0C1322]/55">{row.rowNumber}</td>
                        <td className="py-2 px-3 font-semibold tabular-nums text-[#0C1322]">
                          {row.rollNumber || '—'}
                        </td>
                        <td className="py-2 px-3 text-[#0C1322]/80">
                          {row.studentName ? (
                            <div>
                              <p className="font-medium text-[#0C1322]">{row.studentName}</p>
                              <p className="text-[11px] text-[#0C1322]/50">
                                {row.className} · {row.semester}
                              </p>
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2 px-3 text-[#0C1322]/80">{row.groupName || '—'}</td>
                        <td className="py-2 px-3 text-[#0C1322]/80">
                          {row.resolvedSubjectName
                            ? `${row.resolvedSubjectCode} · ${row.resolvedSubjectName}`
                            : row.subjectName || '—'}
                        </td>
                        <td className="py-2 px-3">
                          <div className="space-y-1">
                            <StatusPill
                              tone={
                                row.status === 'ready'
                                  ? 'green'
                                  : row.status === 'locked'
                                    ? 'purple'
                                    : row.status === 'error'
                                      ? 'red'
                                      : 'neutral'
                              }
                            >
                              {row.status === 'ready'
                                ? 'Ready'
                                : row.status === 'locked'
                                  ? 'Locked'
                                  : row.status === 'error'
                                    ? 'Error'
                                    : 'Unchanged'}
                            </StatusPill>
                            {row.errors.length > 0 && (
                              <p className="text-[11px] text-[#BE123C] leading-snug">
                                {row.errors.join(' · ')}
                              </p>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
