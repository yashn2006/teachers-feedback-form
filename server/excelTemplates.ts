import ExcelJS from 'exceljs';
import { BMS_AREAS, BMS_ROLES } from '../shared/bmsElectives';
import {
  DEPARTMENTS,
  defaultClassNameForDepartment,
  resolveDepartment,
  type DepartmentDefinition,
} from '../shared/departments';
import {
  parseClassName,
  currentAcademicYear,
  TEACHER_IMPORT_COLUMNS,
  TEACHER_IMPORT_SHEET_NAME,
} from '../shared/teacherImport';
import { SUBJECT_TYPES, TEACHING_MODES } from '../src/types';

const MAX_VALIDATION_ROW = 500;
const SEMESTERS = [
  'Semester I',
  'Semester II',
  'Semester III',
  'Semester IV',
  'Semester V',
  'Semester VI',
];
const DEFAULT_BATCHES = ['B1', 'B2', 'B3', 'B4', 'A', 'B'];
const DEFAULT_ELECTIVE_GROUPS = ['OE-1', 'Elective-1', 'BAMMC Track', 'BMS Major', 'BMS Minor'];

function academicYearOptions(): string[] {
  const current = currentAcademicYear();
  const start = Number(current.slice(0, 4)) || new Date().getFullYear();
  return [start - 1, start, start + 1, start + 2].map(
    (y) => `${y}-${String((y + 1) % 100).padStart(2, '0')}`
  );
}

function uniqueNonEmpty(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const val = String(raw ?? '').trim().replace(/\s+/g, ' ');
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(val);
  }
  return out;
}

/**
 * Produces a strictly deduplicated class dropdown list: one canonical name per
 * (department, level) — e.g. FY B.Sc. IT, SY B.Sc. IT, TY B.Sc. IT (FY & SY only for AI).
 * Legacy aliases like "FY BSC IT" or "FY B.Sc. Information Technology" collapse into the
 * single canonical name instead of repeating in Excel.
 */
function buildCanonicalClassDropdownList(
  targetDepts: DepartmentDefinition[],
  extraClassNames: string[] = [],
  lockedDept: DepartmentDefinition | null = null
): string[] {
  const officialClasses = targetDepts.flatMap((d) =>
    d.levels.map((lvl) => defaultClassNameForDepartment(d, lvl))
  );
  const customExtras: string[] = [];
  for (const raw of extraClassNames) {
    const trimmed = String(raw ?? '').trim().replace(/\s+/g, ' ');
    if (!trimmed) continue;
    const parsed = parseClassName(trimmed);
    if (parsed) {
      const resolved = resolveDepartment(parsed.course);
      if (resolved) {
        if (!lockedDept || resolved.id === lockedDept.id) {
          // Known department class: already covered by its canonical FY/SY/TY entry.
          continue;
        }
        continue;
      }
    }
    if (!lockedDept) {
      customExtras.push(trimmed);
    }
  }
  return uniqueNonEmpty([...officialClasses, ...customExtras]);
}

function excelColumnLetter(indexOneBased: number): string {
  let n = indexOneBased;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

interface DropdownColumnSpec {
  listName: string;
  values: string[];
}

/**
 * Adds a clean visible `Lists` worksheet and returns exact Excel range formulas
 * (e.g. `Lists!$A$2:$A$15` with no quotes or spaces) so Excel Desktop, Excel Web,
 * Google Sheets, and LibreOffice all render native in-cell dropdown arrows cleanly.
 */
function buildListsSheet(
  wb: ExcelJS.Workbook,
  specs: DropdownColumnSpec[]
): Map<string, string> {
  const listSheet = wb.addWorksheet('Lists');
  listSheet.views = [{ state: 'frozen', ySplit: 1 }];
  const formulas = new Map<string, string>();

  specs.forEach((spec, idx) => {
    const colIdx = idx + 1;
    const colLetter = excelColumnLetter(colIdx);
    const cleaned = uniqueNonEmpty(spec.values);
    if (cleaned.length === 0) return;

    const headerCell = listSheet.getCell(1, colIdx);
    headerCell.value = spec.listName;
    headerCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    headerCell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF101A2E' },
    };
    headerCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    cleaned.forEach((item, rIdx) => {
      const cell = listSheet.getCell(rIdx + 2, colIdx);
      cell.value = item;
      cell.font = { name: 'Calibri', size: 11, color: { argb: 'FF101A2E' } };
    });

    listSheet.getColumn(colIdx).width = Math.min(
      46,
      Math.max(18, spec.listName.length + 4, ...cleaned.slice(0, 50).map((s) => s.length + 3))
    );

    formulas.set(spec.listName, `Lists!$${colLetter}$2:$${colLetter}$${cleaned.length + 1}`);
  });

  return formulas;
}

/**
 * Adds a single non-overlapping `<dataValidation sqref="B2:B500">` range directly to
 * `ws.dataValidations` — avoiding ExcelJS's per-cell merge bug that emits overlapping
 * `B10:B500` + `B2:B500` tags which Microsoft Excel Desktop drops or mishandles.
 */
function addRangeListValidation(
  ws: ExcelJS.Worksheet,
  colIndexOneBased: number,
  formula: string | undefined,
  options: {
    allowBlank?: boolean;
    errorStyle?: 'stop' | 'warning' | 'information';
    errorTitle?: string;
    error?: string;
  } = {}
) {
  if (!formula) return;
  const col = excelColumnLetter(colIndexOneBased);
  const sqref = `${col}2:${col}${MAX_VALIDATION_ROW}`;
  (
    ws as unknown as {
      dataValidations: {
        add: (address: string, validation: ExcelJS.DataValidation) => void;
      };
    }
  ).dataValidations.add(sqref, {
    type: 'list',
    allowBlank: options.allowBlank ?? true,
    formulae: [formula],
    showInputMessage: false,
    showErrorMessage: true,
    errorStyle: options.errorStyle ?? 'information',
    errorTitle: (options.errorTitle ?? 'Choose from list').slice(0, 32),
    error: (options.error ?? 'Pick an option from the dropdown arrow inside the cell.').slice(0, 255),
  });
}

function addRangeDecimalValidation(
  ws: ExcelJS.Worksheet,
  colIndexOneBased: number,
  min: number,
  max: number
) {
  const col = excelColumnLetter(colIndexOneBased);
  const sqref = `${col}2:${col}${MAX_VALIDATION_ROW}`;
  (
    ws as unknown as {
      dataValidations: {
        add: (address: string, validation: ExcelJS.DataValidation) => void;
      };
    }
  ).dataValidations.add(sqref, {
    type: 'decimal',
    operator: 'between',
    allowBlank: true,
    formulae: [min, max],
    showInputMessage: false,
    showErrorMessage: true,
    errorStyle: 'stop',
    errorTitle: 'Invalid attendance',
    error: `Enter a number between ${min} and ${max}.`,
  });
}

/**
 * Formats a clean entry sheet with NO AutoFilter arrows on row 1, frozen header row,
 * generous column widths, and blank ready-to-fill rows starting at row 2.
 */
function styleEntrySheet(
  ws: ExcelJS.Worksheet,
  headers: readonly string[],
  widths: number[],
  activeCell = 'B2'
) {
  ws.views = [{ state: 'frozen', ySplit: 1, activeCell }];

  const headerRow = ws.getRow(1);
  headerRow.height = 26;
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF101A2E' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF1F5F9' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF0E6E78' } },
      left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    };
    ws.getColumn(i + 1).width = widths[i] ?? 20;
  });

  // Pre-format a clean blank entry grid (rows 2–50) with no pre-filled clutter.
  for (let r = 2; r <= 50; r++) {
    const row = ws.getRow(r);
    row.height = 21;
    for (let c = 1; c <= headers.length; c++) {
      const cell = row.getCell(c);
      cell.font = { name: 'Calibri', size: 11, color: { argb: 'FF101A2E' } };
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    }
  }
}

export interface TeacherTemplateOptions {
  departmentName?: string | null;
  classNames?: string[];
  subjectNames?: string[];
  electiveGroups?: string[];
}

export async function buildTeacherDropdownTemplateBuffer(
  options: TeacherTemplateOptions = {}
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIES Teacher Evaluation System';
  wb.created = new Date();

  const lockedDept = options.departmentName ? resolveDepartment(options.departmentName) : null;
  const targetDepts = lockedDept ? [lockedDept] : [...DEPARTMENTS];

  const classList = buildCanonicalClassDropdownList(
    [...DEPARTMENTS],
    options.classNames ?? [],
    null
  );
  const electiveGroupList = uniqueNonEmpty([
    ...(options.electiveGroups ?? []),
    ...DEFAULT_ELECTIVE_GROUPS,
  ]);
  const yearList = academicYearOptions();

  const ws = wb.addWorksheet(TEACHER_IMPORT_SHEET_NAME);
  styleEntrySheet(
    ws,
    TEACHER_IMPORT_COLUMNS,
    [24, 34, 28, 16, 32, 14, 18, 13, 15, 22, 12, 16],
    'B2'
  );

  // Clean Lists tab (no quotes, single non-overlapping sqref per column).
  // Intentionally omits subjectName so staff type subjects manually (one teacher can teach many subjects).
  const formulas = buildListsSheet(wb, [
    { listName: 'Departments', values: targetDepts.map((d) => d.name) },
    { listName: 'Classes', values: classList },
    { listName: 'Semesters', values: SEMESTERS },
    { listName: 'SubjectTypes', values: [...SUBJECT_TYPES] },
    { listName: 'ElectiveGroups', values: electiveGroupList },
    { listName: 'BmsRoles', values: [...BMS_ROLES] },
    { listName: 'BmsAreas', values: [...BMS_AREAS] },
    { listName: 'TeachingModes', values: [...TEACHING_MODES] },
    { listName: 'Batches', values: DEFAULT_BATCHES },
    { listName: 'AcademicYears', values: yearList },
  ]);

  addRangeListValidation(ws, 2, formulas.get('Departments'), {
    errorStyle: lockedDept ? 'stop' : 'information',
    ...(lockedDept
      ? {
          errorTitle: 'Invalid department',
          error: `This template only allows "${lockedDept.name}".`,
        }
      : {}),
  });
  addRangeListValidation(ws, 3, formulas.get('Classes'), { errorStyle: 'information' });
  addRangeListValidation(ws, 4, formulas.get('Semesters'), { errorStyle: 'stop' });
  // Column E (subjectName) intentionally has NO dropdown — staff enter subject names manually.
  addRangeListValidation(ws, 6, formulas.get('SubjectTypes'), { errorStyle: 'stop' });
  addRangeListValidation(ws, 7, formulas.get('ElectiveGroups'), { errorStyle: 'information' });
  addRangeListValidation(ws, 8, formulas.get('BmsRoles'), { errorStyle: 'stop' });
  addRangeListValidation(ws, 9, formulas.get('BmsAreas'), { errorStyle: 'stop' });
  addRangeListValidation(ws, 10, formulas.get('TeachingModes'), { errorStyle: 'stop' });
  addRangeListValidation(ws, 11, formulas.get('Batches'), { errorStyle: 'information' });
  addRangeListValidation(ws, 12, formulas.get('AcademicYears'), { errorStyle: 'information' });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export interface StudentTemplateOptions {
  departmentName?: string | null;
  classNames?: string[];
  oeSubjects?: string[];
  electiveSubjects?: string[];
}

export const STUDENT_TEMPLATE_COLUMNS = [
  'rollNumber',
  'name',
  'className',
  'semester',
  'batch',
  'attendancePercent',
  'oeSubject',
  'electiveSubject',
] as const;

export async function buildStudentDropdownTemplateBuffer(
  options: StudentTemplateOptions = {}
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIES Teacher Evaluation System';
  wb.created = new Date();

  const lockedDept = options.departmentName ? resolveDepartment(options.departmentName) : null;
  const targetDepts = lockedDept ? [lockedDept] : [...DEPARTMENTS];
  const classList = buildCanonicalClassDropdownList(
    targetDepts,
    options.classNames ?? [],
    lockedDept
  );
  const oeList = uniqueNonEmpty(options.oeSubjects ?? []);
  const electiveList = uniqueNonEmpty(options.electiveSubjects ?? []);

  const ws = wb.addWorksheet('StudentsAttendance');
  styleEntrySheet(
    ws,
    STUDENT_TEMPLATE_COLUMNS,
    [18, 26, 30, 16, 12, 20, 28, 28],
    'C2'
  );

  const formulas = buildListsSheet(wb, [
    { listName: 'Classes', values: classList },
    { listName: 'Semesters', values: SEMESTERS },
    { listName: 'Batches', values: DEFAULT_BATCHES },
    { listName: 'OESubjects', values: oeList },
    { listName: 'ElectiveSubjects', values: electiveList },
  ]);

  addRangeListValidation(ws, 3, formulas.get('Classes'), { errorStyle: 'information' });
  addRangeListValidation(ws, 4, formulas.get('Semesters'), { errorStyle: 'stop' });
  addRangeListValidation(ws, 5, formulas.get('Batches'), { errorStyle: 'information' });
  addRangeDecimalValidation(ws, 6, 0, 100);
  addRangeListValidation(ws, 7, formulas.get('OESubjects'), { errorStyle: 'information' });
  addRangeListValidation(ws, 8, formulas.get('ElectiveSubjects'), { errorStyle: 'information' });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function buildChoicesDropdownTemplateBuffer(options: {
  rollNumbers?: string[];
  groupNames?: string[];
  subjectNames?: string[];
} = {}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIES Teacher Evaluation System';
  wb.created = new Date();

  const headers = ['rollNumber', 'groupName', 'subjectName'] as const;
  const groups = uniqueNonEmpty([...(options.groupNames ?? []), ...DEFAULT_ELECTIVE_GROUPS]);
  const subjects = uniqueNonEmpty(options.subjectNames ?? []);
  const rolls = uniqueNonEmpty(options.rollNumbers ?? []);

  const ws = wb.addWorksheet('Choices');
  styleEntrySheet(ws, headers, [20, 24, 34], 'A2');

  const formulas = buildListsSheet(wb, [
    { listName: 'RollNumbers', values: rolls },
    { listName: 'Groups', values: groups },
    { listName: 'Subjects', values: subjects },
  ]);

  addRangeListValidation(ws, 1, formulas.get('RollNumbers'), { errorStyle: 'information' });
  addRangeListValidation(ws, 2, formulas.get('Groups'), { errorStyle: 'information' });
  addRangeListValidation(ws, 3, formulas.get('Subjects'), { errorStyle: 'information' });

  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function buildBmsChoicesDropdownTemplateBuffer(options: {
  rollNumbers?: string[];
} = {}): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIES Teacher Evaluation System';
  wb.created = new Date();

  const headers = ['rollNumber', 'major', 'minor'] as const;
  const rolls = uniqueNonEmpty(options.rollNumbers ?? []);

  const ws = wb.addWorksheet('BMS Choices');
  styleEntrySheet(ws, headers, [20, 20, 20], 'B2');

  const formulas = buildListsSheet(wb, [
    { listName: 'RollNumbers', values: rolls },
    { listName: 'BmsAreas', values: [...BMS_AREAS] },
  ]);

  addRangeListValidation(ws, 1, formulas.get('RollNumbers'), { errorStyle: 'information' });
  addRangeListValidation(ws, 2, formulas.get('BmsAreas'), { errorStyle: 'stop' });
  addRangeListValidation(ws, 3, formulas.get('BmsAreas'), { errorStyle: 'stop' });

  return Buffer.from(await wb.xlsx.writeBuffer());
}
