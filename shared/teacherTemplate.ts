import ExcelJS from 'exceljs';
import {
  DEPARTMENTS,
  defaultClassNameForDepartment,
  DEPARTMENT_LEVEL_SEMESTERS,
  resolveDepartment,
  type DepartmentDefinition,
} from './departments';
import {
  currentAcademicYear,
  TEACHER_IMPORT_COLUMNS,
  TEACHER_IMPORT_SHEET_NAME,
} from './teacherImport';

function sampleRowsForDepartment(dept: DepartmentDefinition, year: string) {
  const firstClass = defaultClassNameForDepartment(dept, dept.levels[0]);
  const firstSem = DEPARTMENT_LEVEL_SEMESTERS[dept.levels[0]][0];
  const rows: Array<Record<string, string>> = [
    {
      teacherName: 'Dr. Example Faculty',
      teacherDepartment: dept.name,
      className: firstClass,
      semester: firstSem,
      subjectName: 'Sample Core Subject',
      subjectType: 'Core',
      electiveGroup: '',
      bmsRole: '',
      bmsArea: '',
      teachingMode: 'Lecture + Practical',
      batch: '',
      academicYear: year,
    },
  ];

  if (dept.id === 'bms' && dept.levels.includes('TY')) {
    rows.push({
      teacherName: 'Prof. Sample Finance',
      teacherDepartment: dept.name,
      className: defaultClassNameForDepartment(dept, 'TY'),
      semester: 'Semester V',
      subjectName: 'Investment Analysis & Portfolio Management',
      subjectType: 'Elective',
      electiveGroup: 'BMS Major',
      bmsRole: 'Major',
      bmsArea: 'Finance',
      teachingMode: 'Lecture',
      batch: '',
      academicYear: year,
    });
  } else if (dept.id === 'bammc' && dept.levels.includes('TY')) {
    rows.push(
      {
        teacherName: 'Prof. Sample Advertising',
        teacherDepartment: dept.name,
        className: defaultClassNameForDepartment(dept, 'TY'),
        semester: 'Semester V',
        subjectName: 'Copywriting',
        subjectType: 'Elective',
        electiveGroup: 'BAMMC Track',
        bmsRole: '',
        bmsArea: '',
        teachingMode: 'Lecture + Practical',
        batch: '',
        academicYear: year,
      },
      {
        teacherName: 'Prof. Sample Journalism',
        teacherDepartment: dept.name,
        className: defaultClassNameForDepartment(dept, 'TY'),
        semester: 'Semester V',
        subjectName: 'Reporting & Editing',
        subjectType: 'Elective',
        electiveGroup: 'BAMMC Track',
        bmsRole: '',
        bmsArea: '',
        teachingMode: 'Lecture + Practical',
        batch: '',
        academicYear: year,
      }
    );
  }

  return rows;
}

/**
 * Generates the official SIES Teacher Import Excel workbook using ExcelJS.
 * When `departmentName` is provided, the template is pre-scoped to that single department
 * (with only its allowed years and example rows).
 */
export function buildTeacherImportWorkbook(departmentName?: string | null): ExcelJS.Workbook {
  const year = currentAcademicYear();
  const lockedDept = departmentName ? resolveDepartment(departmentName) : null;
  const targetDepts = lockedDept ? [lockedDept] : [...DEPARTMENTS];

  const dataRows = lockedDept
    ? sampleRowsForDepartment(lockedDept, year)
    : [
        ...sampleRowsForDepartment(DEPARTMENTS.find((d) => d.id === 'bsc-it') ?? DEPARTMENTS[0], year),
        ...sampleRowsForDepartment(DEPARTMENTS.find((d) => d.id === 'bammc') ?? DEPARTMENTS[0], year).slice(1),
        ...sampleRowsForDepartment(DEPARTMENTS.find((d) => d.id === 'bms') ?? DEPARTMENTS[0], year).slice(1),
      ];

  const wb = new ExcelJS.Workbook();
  const importSheet = wb.addWorksheet(TEACHER_IMPORT_SHEET_NAME);
  importSheet.addRow([...TEACHER_IMPORT_COLUMNS]);
  for (const row of dataRows) {
    importSheet.addRow(TEACHER_IMPORT_COLUMNS.map((col) => row[col] ?? ''));
  }
  importSheet.columns = [
    { width: 24 },
    { width: 36 },
    { width: 20 },
    { width: 14 },
    { width: 34 },
    { width: 12 },
    { width: 18 },
    { width: 12 },
    { width: 14 },
    { width: 20 },
    { width: 10 },
    { width: 14 },
  ];

  const deptSheet = wb.addWorksheet('Departments');
  deptSheet.addRow([
    'Stream',
    'Department',
    'Short Code',
    'Allowed Years',
    'Example Classes',
    'Special Tracks',
  ]);
  for (const d of targetDepts) {
    deptSheet.addRow([
      d.stream,
      d.name,
      d.shortName,
      d.levels.join(', '),
      d.levels.map((lvl) => defaultClassNameForDepartment(d, lvl)).join(' | '),
      d.tracks
        ? d.tracks.join(', ')
        : d.id === 'bms'
        ? 'Major / Minor (Finance, Marketing, HR, Operations)'
        : 'Standard',
    ]);
  }
  deptSheet.columns = [
    { width: 12 },
    { width: 42 },
    { width: 16 },
    { width: 16 },
    { width: 44 },
    { width: 44 },
  ];

  const instructionsSheet = wb.addWorksheet('Instructions');
  instructionsSheet.addRow(['Column', 'Description']);
  const instructionsRows = [
    ['teacherName*', 'Full name of the faculty member (one row per teacher + subject + class). Remove sample rows before uploading.'],
    [
      'teacherDepartment*',
      lockedDept
        ? `Locked to "${lockedDept.name}". Leave blank or enter "${lockedDept.name}" — HOD imports only manage your own department.`
        : 'Use an official name from the "Departments" sheet (abbreviations like "BSc IT", "BMS", "BAF", "BAMMC" are also recognized automatically).',
    ],
    [
      'className*',
      lockedDept
        ? `Allowed years for ${lockedDept.name}: ${lockedDept.levels.join(', ')}. Example: ${lockedDept.levels.map((lvl) => defaultClassNameForDepartment(lockedDept, lvl)).join(', ')}.`
        : 'Include year prefix FY, SY, or TY (e.g., "FY B.Sc. IT", "TY B.A.M.M.C.", "SY B.Com. A&F"). Note: B.Sc. (Artificial Intelligence) supports FY and SY only.',
    ],
    ['semester*', 'Semester I through Semester VI (must match class year: FY=I/II, SY=III/IV, TY=V/VI).'],
    ['subjectName*', 'Full subject title. Subject codes are generated automatically if new.'],
    ['subjectType', 'Optional: Core (default), OE (Open Elective), or Elective.'],
    ['electiveGroup', 'Required when subjectType is Elective (e.g. "BAMMC Track" for Advertising/Journalism, "BMS Major", or "Elective A").'],
    ['bmsRole', 'Optional (B.M.S. only): Major or Minor.'],
    ['bmsArea', 'Optional (B.M.S. only): Finance, Marketing, HR, or Operations.'],
    ['teachingMode', 'Optional: Lecture, Practical, or Lecture + Practical (default).'],
    ['batch', 'Optional: Practical batch code such as A, B, B1, B2.'],
    ['academicYear', `Optional: e.g. ${year} (defaults to current academic year).`],
  ];
  for (const row of instructionsRows) instructionsSheet.addRow(row);
  instructionsSheet.columns = [{ width: 22 }, { width: 96 }];

  return wb;
}

export async function buildTeacherImportTemplateBuffer(departmentName?: string | null): Promise<Buffer> {
  const wb = buildTeacherImportWorkbook(departmentName);
  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}
