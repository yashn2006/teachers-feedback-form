import type { ClassLevel } from '../src/types';

export type AcademicStream = 'Commerce' | 'Arts' | 'Science';

export interface DepartmentDefinition {
  /** Stable slug id used in URLs and template identifiers. */
  id: string;
  /** Official canonical name stored in classes.course, teachers.department, and admins.course. */
  name: string;
  /** Concise label for tables and compact class names. */
  shortName: string;
  stream: AcademicStream;
  /** Allowed degree years (B.Sc. Artificial Intelligence currently runs FY & SY only). */
  levels: readonly ClassLevel[];
  /** Special final-year tracks/specializations (e.g., B.A.M.M.C. Advertising & Journalism). */
  tracks?: readonly string[];
  /** Extra label aliases accepted during Excel import or matching legacy records. */
  aliases: readonly string[];
}

export const ACADEMIC_STREAMS: readonly AcademicStream[] = ['Commerce', 'Arts', 'Science'];

export const DEPARTMENTS: readonly DepartmentDefinition[] = [
  // Commerce (7)
  {
    id: 'bcom',
    name: 'B.Com.',
    shortName: 'B.Com.',
    stream: 'Commerce',
    levels: ['FY', 'SY', 'TY'],
    aliases: ['bcom', 'b.com', 'b com', 'bachelor of commerce', 'b.com.'],
  },
  {
    id: 'bcom-entrepreneurship',
    name: 'B.Com. (Entrepreneurship)',
    shortName: 'B.Com. Ent.',
    stream: 'Commerce',
    levels: ['FY', 'SY', 'TY'],
    aliases: [
      'bcom entrepreneurship',
      'b.com entrepreneurship',
      'b.com. entrepreneurship',
      'bcom (entrepreneurship)',
      'b.com (entrepreneurship)',
      'entrepreneurship',
    ],
  },
  {
    id: 'bcom-maf',
    name: 'B.Com. (Management Accounting with Finance)',
    shortName: 'B.Com. MAF',
    stream: 'Commerce',
    levels: ['FY', 'SY', 'TY'],
    aliases: [
      'bcom maf',
      'b.com maf',
      'b.com. maf',
      'bcom (maf)',
      'b.com (maf)',
      'b.com. (maf)',
      'maf',
      'management accounting with finance',
      'bcom management accounting with finance',
      'b.com management accounting with finance',
      'b.com (management accounting with finance)',
    ],
  },
  {
    id: 'bcom-af',
    name: 'B.Com. (Accounting & Finance)',
    shortName: 'B.Com. A&F',
    stream: 'Commerce',
    levels: ['FY', 'SY', 'TY'],
    aliases: [
      'baf',
      'b.a.f',
      'b.a.f.',
      'bcom af',
      'b.com af',
      'bcom a&f',
      'b.com a&f',
      'bcom (af)',
      'b.com (af)',
      'bcom (a&f)',
      'b.com (a&f)',
      'b.com. (a&f)',
      'bcom accounting and finance',
      'b.com accounting and finance',
      'bcom (accounting and finance)',
      'b.com (accounting and finance)',
      'accounting & finance',
      'accounting and finance',
    ],
  },
  {
    id: 'bcom-bi',
    name: 'B.Com. (Banking & Insurance)',
    shortName: 'B.Com. B&I',
    stream: 'Commerce',
    levels: ['FY', 'SY', 'TY'],
    aliases: [
      'bbi',
      'b.b.i',
      'b.b.i.',
      'bcom bi',
      'b.com bi',
      'bcom b&i',
      'b.com b&i',
      'bcom (bi)',
      'b.com (bi)',
      'bcom (b&i)',
      'b.com (b&i)',
      'b.com. (b&i)',
      'bcom banking and insurance',
      'b.com banking and insurance',
      'bcom (banking and insurance)',
      'b.com (banking and insurance)',
      'banking & insurance',
      'banking and insurance',
    ],
  },
  {
    id: 'bcom-fm',
    name: 'B.Com. (Financial Markets)',
    shortName: 'B.Com. FM',
    stream: 'Commerce',
    levels: ['FY', 'SY', 'TY'],
    aliases: [
      'bfm',
      'b.f.m',
      'b.f.m.',
      'bcom fm',
      'b.com fm',
      'bcom (fm)',
      'b.com (fm)',
      'b.com. (fm)',
      'bcom financial markets',
      'b.com financial markets',
      'b.com (financial markets)',
      'financial markets',
    ],
  },
  {
    id: 'bms',
    name: 'B.M.S.',
    shortName: 'B.M.S.',
    stream: 'Commerce',
    levels: ['FY', 'SY', 'TY'],
    aliases: ['bms', 'b.m.s', 'b.m.s.', 'b m s', 'bachelor of management studies'],
  },

  // Arts (1)
  {
    id: 'bammc',
    name: 'B.A.M.M.C.',
    shortName: 'B.A.M.M.C.',
    stream: 'Arts',
    levels: ['FY', 'SY', 'TY'],
    tracks: ['Advertising', 'Journalism'],
    aliases: [
      'bammc',
      'b.a.m.m.c',
      'b.a.m.m.c.',
      'bmm',
      'b.m.m',
      'b.m.m.',
      'bammc advertising',
      'bammc journalism',
      'b.a.m.m.c. advertising',
      'b.a.m.m.c. journalism',
      'b.a.m.m.c. (advertising)',
      'b.a.m.m.c. (journalism)',
    ],
  },

  // Science (6)
  {
    id: 'bsc-cs',
    name: 'B.Sc. (Computer Science)',
    shortName: 'B.Sc. CS',
    stream: 'Science',
    levels: ['FY', 'SY', 'TY'],
    aliases: [
      'bsc cs',
      'b.sc cs',
      'b.sc. cs',
      'bsc (cs)',
      'b.sc (cs)',
      'b.sc. (cs)',
      'bsc computer science',
      'b.sc computer science',
      'b.sc. computer science',
      'b.sc (computer science)',
      'computer science',
      'cs',
    ],
  },
  {
    id: 'bsc-it',
    name: 'B.Sc. (Information Technology)',
    shortName: 'B.Sc. IT',
    stream: 'Science',
    levels: ['FY', 'SY', 'TY'],
    aliases: [
      'bsc it',
      'b.sc it',
      'b.sc. it',
      'bsc (it)',
      'b.sc (it)',
      'b.sc. (it)',
      'bsc information technology',
      'b.sc information technology',
      'b.sc. information technology',
      'b.sc (information technology)',
      'information technology',
      'it',
    ],
  },
  {
    id: 'bsc-evs',
    name: 'B.Sc. (Environmental Science)',
    shortName: 'B.Sc. EVS',
    stream: 'Science',
    levels: ['FY', 'SY', 'TY'],
    aliases: [
      'bsc evs',
      'b.sc evs',
      'b.sc. evs',
      'bsc (evs)',
      'b.sc (evs)',
      'b.sc. (evs)',
      'bsc environmental science',
      'b.sc environmental science',
      'b.sc. environmental science',
      'b.sc (environmental science)',
      'environmental science',
      'evs',
    ],
  },
  {
    id: 'bsc-packaging',
    name: 'B.Sc. (Packaging Technology)',
    shortName: 'B.Sc. PT',
    stream: 'Science',
    levels: ['FY', 'SY', 'TY'],
    aliases: [
      'bsc packaging',
      'b.sc packaging',
      'b.sc. packaging',
      'bsc pt',
      'b.sc pt',
      'b.sc. pt',
      'bsc packaging technology',
      'b.sc packaging technology',
      'b.sc. packaging technology',
      'b.sc (packaging technology)',
      'packaging technology',
      'packaging',
    ],
  },
  {
    id: 'bsc-ds',
    name: 'B.Sc. (Data Science)',
    shortName: 'B.Sc. DS',
    stream: 'Science',
    levels: ['FY', 'SY', 'TY'],
    aliases: [
      'bsc ds',
      'b.sc ds',
      'b.sc. ds',
      'bsc (ds)',
      'b.sc (ds)',
      'b.sc. (ds)',
      'bsc data science',
      'b.sc data science',
      'b.sc. data science',
      'b.sc (data science)',
      'data science',
      'ds',
    ],
  },
  {
    id: 'bsc-ai',
    name: 'B.Sc. (Artificial Intelligence)',
    shortName: 'B.Sc. AI',
    stream: 'Science',
    levels: ['FY', 'SY'],
    aliases: [
      'bsc ai',
      'b.sc ai',
      'b.sc. ai',
      'bsc (ai)',
      'b.sc (ai)',
      'b.sc. (ai)',
      'bsc artificial intelligence',
      'b.sc artificial intelligence',
      'b.sc. artificial intelligence',
      'b.sc (artificial intelligence)',
      'artificial intelligence',
      'ai',
    ],
  },
];

export const DEPARTMENT_NAMES: readonly string[] = DEPARTMENTS.map((d) => d.name);

export const DEPARTMENT_LEVEL_SEMESTERS: Record<ClassLevel, string[]> = {
  FY: ['Semester I', 'Semester II'],
  SY: ['Semester III', 'Semester IV'],
  TY: ['Semester V', 'Semester VI'],
  'PG-I': ['Semester I', 'Semester II'],
  'PG-II': ['Semester III', 'Semester IV'],
};

function normalizeLookup(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\band\b/g, '&')
    .replace(/[._,:/-]+/g, ' ')
    .replace(/[()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const DEPARTMENT_BY_ID = new Map<string, DepartmentDefinition>();
const DEPARTMENT_BY_KEY = new Map<string, DepartmentDefinition>();

for (const dept of DEPARTMENTS) {
  DEPARTMENT_BY_ID.set(dept.id, dept);
  DEPARTMENT_BY_KEY.set(normalizeLookup(dept.name), dept);
  DEPARTMENT_BY_KEY.set(normalizeLookup(dept.shortName), dept);
  for (const alias of dept.aliases) {
    DEPARTMENT_BY_KEY.set(normalizeLookup(alias), dept);
  }
}

export function getDepartmentById(id: string | null | undefined): DepartmentDefinition | null {
  if (!id) return null;
  return DEPARTMENT_BY_ID.get(id.trim().toLowerCase()) ?? null;
}

/**
 * Resolves a free-text department/course string (including common abbreviations like
 * "BSc IT", "BAF", "BMS", "B.A.M.M.C. Advertising") to its canonical DepartmentDefinition.
 */
export function resolveDepartment(raw: string | null | undefined): DepartmentDefinition | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Direct exact canonical check first
  const exact = DEPARTMENTS.find((d) => d.name.toLowerCase() === trimmed.toLowerCase());
  if (exact) return exact;

  // Normalized lookup (strips punctuation, collapses whitespace, unifies "and" / "&")
  const norm = normalizeLookup(trimmed);
  const byNorm = DEPARTMENT_BY_KEY.get(norm);
  if (byNorm) return byNorm;

  // Handle "B.A.M.M.C. - Advertising" / "B.A.M.M.C. (Journalism)" / trailing track markers
  const withoutTrack = norm.replace(/\s+(advertising|journalism|adv|jour)$/i, '').trim();
  if (withoutTrack !== norm) {
    const byBase = DEPARTMENT_BY_KEY.get(withoutTrack);
    if (byBase) return byBase;
  }

  return null;
}

/** Returns the canonical department name when recognized, or trimmed input otherwise. */
export function canonicalDepartmentName(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/\s+/g, ' ');
  return resolveDepartment(trimmed)?.name ?? trimmed;
}

/** Concise department label for bracketed faculty tags (e.g. "B.M.S.", "B.Sc. CS"). */
export function shortDepartmentLabel(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  return resolveDepartment(trimmed)?.shortName ?? trimmed;
}

/** True when two course/department strings refer to the same department (alias-aware). */
export function isSameDepartment(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const da = resolveDepartment(a);
  const db = resolveDepartment(b);
  if (da && db) return da.id === db.id;
  return normalizeLookup(a) === normalizeLookup(b);
}

/** Returns allowed degree levels for a canonical or aliased department. */
export function allowedLevelsForDepartment(deptOrName: DepartmentDefinition | string): readonly ClassLevel[] {
  const dept = typeof deptOrName === 'string' ? resolveDepartment(deptOrName) : deptOrName;
  return dept ? dept.levels : ['FY', 'SY', 'TY', 'PG-I', 'PG-II'];
}

export function isLevelAllowedForDepartment(
  deptOrName: DepartmentDefinition | string,
  level: ClassLevel
): boolean {
  return allowedLevelsForDepartment(deptOrName).includes(level);
}

/** Standard display class name for a department and year, e.g. "FY B.Sc. IT". */
export function defaultClassNameForDepartment(dept: DepartmentDefinition, level: ClassLevel): string {
  return `${level} ${dept.shortName}`;
}

/** Standard class blueprints used by one-click initialization of all 14 departments. */
export function buildOfficialClassBlueprints(filterDepartment?: string | null): Array<{
  department: DepartmentDefinition;
  name: string;
  level: ClassLevel;
  course: string;
  division: string;
  semesters: string[];
}> {
  const targets = filterDepartment
    ? DEPARTMENTS.filter((d) => isSameDepartment(d.name, filterDepartment))
    : [...DEPARTMENTS];

  const blueprints: Array<{
    department: DepartmentDefinition;
    name: string;
    level: ClassLevel;
    course: string;
    division: string;
    semesters: string[];
  }> = [];

  for (const dept of targets) {
    for (const level of dept.levels) {
      blueprints.push({
        department: dept,
        name: defaultClassNameForDepartment(dept, level),
        level,
        course: dept.name,
        division: 'A',
        semesters: [...DEPARTMENT_LEVEL_SEMESTERS[level]],
      });
    }
  }
  return blueprints;
}

/** SQL-safe helper: returns all alias variants to match legacy rows alongside canonical course name. */
export function getDepartmentByStream(stream: AcademicStream): readonly DepartmentDefinition[] {
  return DEPARTMENTS.filter((d) => d.stream === stream);
}

/** Extracts an explicit B.A.M.M.C. track ("Advertising" or "Journalism") if mentioned in a class/subject label. */
export function detectBammcTrack(raw: string | null | undefined): 'Advertising' | 'Journalism' | null {
  if (!raw) return null;
  const low = raw.toLowerCase();
  if (/\badvertising\b|\badv\b/.test(low)) return 'Advertising';
  if (/\bjournalism\b|\bjour\b/.test(low)) return 'Journalism';
  return null;
}

export function isBammcDepartment(raw: string | null | undefined): boolean {
  return resolveDepartment(raw)?.id === 'bammc';
}
