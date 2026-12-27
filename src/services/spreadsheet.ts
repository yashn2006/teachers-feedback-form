import { sanitizeSpreadsheetCell } from '../../shared/teacherImport';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const DEFAULT_MAX_ROWS = 2500;
const MAX_COLUMNS = 64;

export interface ReadSpreadsheetOptions {
  /** Required worksheet name; defaults to the first worksheet. */
  sheetName?: string;
  maxRows?: number;
  maxBytes?: number;
}

export interface ReadSpreadsheetResult {
  sheetName: string;
  headers: string[];
  rows: Array<Record<string, unknown>>;
}

export interface ExportSheetTable {
  name: string;
  headers: string[];
  rows: Array<Array<string | number>>;
}

/** Escapes a single cell value for safe RFC-4180 CSV export and prevents formula injection. */
export function escapeCsvCell(value: unknown): string {
  const safe = sanitizeSpreadsheetCell(value);
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

function normalizeCellValue(raw: unknown): string | number | boolean {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number' || typeof raw === 'boolean' || typeof raw === 'string') return raw;
  if (raw instanceof Date) return raw.toISOString().slice(0, 10);
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if ('result' in obj && obj.result !== undefined) return normalizeCellValue(obj.result);
    if ('text' in obj && typeof obj.text === 'string') return obj.text;
    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText.map((part) => (part && typeof part === 'object' ? String((part as { text?: unknown }).text ?? '') : '')).join('');
    }
  }
  return String(raw);
}

/**
 * Safely reads an uploaded `.xlsx` file in memory using ExcelJS with:
 * - file extension, size limit, and ZIP magic-byte verification
 * - bounded row and column counts
 * - prototype-pollution key filtering (`__proto__`, `constructor`, `prototype`)
 */
export async function readSpreadsheetRows(
  file: File,
  options: ReadSpreadsheetOptions = {}
): Promise<ReadSpreadsheetResult> {
  const maxBytes = options.maxBytes ?? MAX_UPLOAD_BYTES;
  const maxRows = options.maxRows ?? DEFAULT_MAX_ROWS;

  if (!/\.xlsx$/i.test(file.name)) {
    throw new Error('Please upload an Excel (.xlsx) workbook.');
  }
  if (file.size === 0) {
    throw new Error('The uploaded file is empty.');
  }
  if (file.size > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(`The uploaded file is too large (maximum ${mb} MB).`);
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('This file is not a valid Excel (.xlsx) workbook.');
  }

  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = options.sheetName
    ? workbook.getWorksheet(options.sheetName)
    : workbook.worksheets[0];
  if (!worksheet) {
    throw new Error(
      options.sheetName
        ? `The uploaded workbook must contain a "${options.sheetName}" sheet.`
        : 'The uploaded workbook has no worksheets.'
    );
  }

  const headerRow = worksheet.getRow(1);
  const colCount = Math.min(MAX_COLUMNS, Math.max(headerRow.cellCount, worksheet.columnCount));
  const headers: string[] = [];
  for (let col = 1; col <= colCount; col++) {
    const text = String(normalizeCellValue(headerRow.getCell(col).value)).trim();
    headers.push(text);
  }
  while (headers.length > 0 && headers[headers.length - 1] === '') {
    headers.pop();
  }

  const rows: Array<Record<string, unknown>> = [];
  const lastRow = worksheet.rowCount;
  for (let r = 2; r <= lastRow; r++) {
    const row = worksheet.getRow(r);
    let hasValue = false;
    const record: Record<string, unknown> = Object.create(null);
    for (let col = 1; col <= headers.length; col++) {
      const key = headers[col - 1];
      if (!key || DANGEROUS_KEYS.has(key)) continue;
      const val = normalizeCellValue(row.getCell(col).value);
      if (val !== '') hasValue = true;
      record[key] = val;
    }
    if (!hasValue) continue;
    rows.push(record);
    if (rows.length > maxRows) {
      throw new Error(`Upload at most ${maxRows} rows at a time.`);
    }
  }

  return {
    sheetName: worksheet.name,
    headers: headers.filter((h) => h.length > 0 && !DANGEROUS_KEYS.has(h)),
    rows,
  };
}

function safeSheetTitle(name: string, used: Set<string>): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet';
  if (!used.has(cleaned)) {
    used.add(cleaned);
    return cleaned;
  }
  for (let i = 2; i < 99; i++) {
    const suffix = ` ${i}`;
    const candidate = `${cleaned.slice(0, 31 - suffix.length)}${suffix}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  return cleaned;
}

/**
 * Generates and downloads an `.xlsx` workbook in memory using ExcelJS.
 * Every text cell is sanitized to prevent spreadsheet formula injection.
 */
export async function writeSpreadsheetFile(filename: string, sheets: ExportSheetTable[]): Promise<void> {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'SIES Teacher Evaluation System';
  workbook.created = new Date();
  const usedNames = new Set<string>();

  for (const table of sheets) {
    const ws = workbook.addWorksheet(safeSheetTitle(table.name, usedNames));
    const safeHeaders = table.headers.map((h) => sanitizeSpreadsheetCell(h));
    const headerRow = ws.addRow(safeHeaders);
    headerRow.font = { bold: true };
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE4F1F2' },
      };
    });

    for (const row of table.rows) {
      ws.addRow(
        row.map((val) => (typeof val === 'number' && Number.isFinite(val) ? val : sanitizeSpreadsheetCell(val)))
      );
    }

    ws.columns = table.headers.map((header, idx) => {
      const maxLen = table.rows.reduce(
        (width, row) => Math.max(width, String(row[idx] ?? '').length + 2),
        header.length + 3
      );
      return { width: Math.min(54, Math.max(12, maxLen)) };
    });
  }

  const outBuffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([outBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const finalName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = finalName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
