import { z } from 'zod';
import {
  currentAcademicYear,
  DEFAULT_SUBJECT_CREDITS,
  DEFAULT_SUBJECT_TYPE,
  DEFAULT_TEACHER_DESIGNATION,
  generateSubjectCode,
  generateTeacherEmail,
  LEVEL_SEMESTERS,
  normalizeBatch,
  normalizeElectiveGroup,
  normalizeEmail,
  normalizeKey,
  normalizeSemester,
  normalizeSubjectType,
  normalizeTeachingMode,
  normalizeWhitespace,
  parseClassName,
  splitClassDivision,
  TEACHER_IMPORT_MAX_ROWS,
} from '../shared/teacherImport';
import {
  normalizeBmsArea,
  normalizeBmsRole,
  validateBmsSubjectTag,
} from '../shared/bmsElectives';
import {
  canonicalDepartmentName,
  defaultClassNameForDepartment,
  isLevelAllowedForDepartment,
  isSameDepartment,
  resolveDepartment,
} from '../shared/departments';
import type {
  BmsArea,
  BmsRole,
  ClassLevel,
  SubjectType,
  TeacherImportCommitPayload,
  TeacherImportEntityStatus,
  TeacherImportPreviewPayload,
  TeacherImportRowResult,
  TeachingMode,
} from '../src/types';
import { db } from './db';
import type { Queryable } from './queries';

const YEAR_RE = /^\d{4}-\d{2}$/;

export const teacherImportRequestSchema = z.object({
  rows: z
    .array(z.record(z.string(), z.unknown()))
    .min(1, 'The file has no rows.')
    .max(TEACHER_IMPORT_MAX_ROWS, `Import at most ${TEACHER_IMPORT_MAX_ROWS} rows at a time.`),
});

interface DbTeacher {
  id: string;
  employee_code: string;
  name: string;
  department: string;
  designation: string;
  email: string;
  active: boolean;
}

interface DbClass {
  id: string;
  name: string;
  level: ClassLevel;
  course: string;
  division: string;
  semesters: string[];
}

interface DbSubject {
  id: string;
  code: string;
  name: string;
  class_id: string;
  semester: string;
  credits: number;
  subject_type: SubjectType;
  elective_group: string | null;
  bms_role: BmsRole | null;
  bms_area: BmsArea | null;
}

interface DbAssignment {
  id: string;
  subject_id: string;
  teacher_id: string;
  academic_year: string;
  batch: string | null;
  teaching_mode: TeachingMode;
}

interface DbForm {
  id: string;
  class_id: string;
  semester: string;
  academic_year: string;
  status: 'draft' | 'open' | 'closed';
  has_feedback: boolean;
}

interface PlannedTeacher {
  key: string;
  existingId: string | null;
  name: string;
  department: string;
  email: string;
}

interface PlannedClass {
  key: string;
  existingId: string | null;
  name: string;
  level: ClassLevel;
  course: string;
  division: string;
  semesters: string[];
}

interface PlannedSubject {
  key: string;
  existingId: string | null;
  classKey: string;
  code: string;
  name: string;
  semester: string;
  credits: number;
  subjectType: SubjectType;
  electiveGroup: string | null;
  bmsRole: BmsRole | null;
  bmsArea: BmsArea | null;
}

interface PlannedAssignment {
  key: string;
  subjectKey: string;
  teacherKey: string;
  academicYear: string;
  batch: string | null;
  teachingMode: TeachingMode;
}

interface RawParsedRow {
  rowNumber: number;
  teacherName: string;
  teacherDepartment: string;
  email: string;
  className: string;
  semester: string;
  subjectName: string;
  subjectType: SubjectType | null;
  rawSubjectType: string;
  electiveGroup: string | null;
  rawBmsRole: string;
  rawBmsArea: string;
  bmsRole: BmsRole | null;
  bmsArea: BmsArea | null;
  teachingMode: TeachingMode | null;
  rawTeachingMode: string;
  batch: string | null;
  academicYear: string;
  errors: string[];
  warnings: string[];
  teacherStatus: TeacherImportEntityStatus;
  classStatus: TeacherImportEntityStatus;
  subjectStatus: TeacherImportEntityStatus;
  assignmentStatus: TeacherImportEntityStatus;
  teacherKey: string | null;
  classKey: string | null;
  classCourse: string | null;
  subjectKey: string | null;
}

interface ImportPlan {
  payload: TeacherImportPreviewPayload;
  newTeachers: PlannedTeacher[];
  newClasses: PlannedClass[];
  newSubjects: PlannedSubject[];
  newAssignments: PlannedAssignment[];
}

function fieldString(raw: Record<string, unknown>, key: string): string {
  const val = raw[key];
  return val === undefined || val === null ? '' : String(val);
}

function nameDeptKey(name: string, department: string): string {
  return `${normalizeKey(name)}\0${normalizeKey(department)}`;
}

const HONORIFIC_PREFIX_RE = /^(?:dr|prof|professor|mr|mrs|ms|miss|shri|smt|mx)(?:\.|\b)\s*/i;

function normalizeTeacherNameForSimilarity(raw: string): string {
  let cleaned = normalizeWhitespace(raw);
  while (HONORIFIC_PREFIX_RE.test(cleaned)) {
    const next = normalizeWhitespace(cleaned.replace(HONORIFIC_PREFIX_RE, ''));
    if (!next) break;
    cleaned = next;
  }
  return cleaned
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
}

function findSimilarExistingTeachers(candidateName: string, existingTeachers: DbTeacher[]): DbTeacher[] {
  const normCandidate = normalizeTeacherNameForSimilarity(candidateName);
  if (normCandidate.length < 3) return [];
  const candidateTokens = normCandidate.split(' ').filter(Boolean);
  const candidateSorted = [...candidateTokens].sort().join(' ');
  const candidateCompact = normCandidate.replace(/\s+/g, '');

  const scored: Array<{ teacher: DbTeacher; score: number }> = [];
  for (const teacher of existingTeachers) {
    const normExisting = normalizeTeacherNameForSimilarity(teacher.name);
    if (normExisting.length < 3) continue;
    const existingTokens = normExisting.split(' ').filter(Boolean);
    const existingSorted = [...existingTokens].sort().join(' ');
    const existingCompact = normExisting.replace(/\s+/g, '');

    let score = 0;
    if (normCandidate === normExisting || candidateCompact === existingCompact) {
      score = 1;
    } else if (candidateTokens.length >= 2 && candidateSorted === existingSorted) {
      score = 0.98;
    } else {
      const maxLen = Math.max(normCandidate.length, normExisting.length);
      const dist = levenshteinDistance(normCandidate, normExisting);
      const ratio = 1 - dist / maxLen;
      if (ratio >= 0.82 && maxLen >= 5) {
        score = ratio;
      } else if (dist === 1 && maxLen >= 4) {
        score = ratio;
      }
    }

    if (score > 0) {
      scored.push({ teacher, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.teacher.name.localeCompare(b.teacher.name))
    .slice(0, 3)
    .map((entry) => entry.teacher);
}

function formatSimilarTeacherWarning(candidateName: string, matches: DbTeacher[]): string {
  const list = matches
    .map((t) => `"${t.name}" (${t.department}${t.active ? '' : ', inactive'})`)
    .join(', ');
  return `Possible duplicate: "${candidateName}" is very similar to existing teacher ${list}. Review carefully — it will not be merged automatically.`;
}

function pushToMap<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

function nextEmployeeCode(taken: Set<string>, startNum: { value: number }): string {
  while (true) {
    const candidate = `SIES-IMP-${String(startNum.value).padStart(4, '0')}`;
    startNum.value += 1;
    if (!taken.has(candidate.toUpperCase())) {
      taken.add(candidate.toUpperCase());
      return candidate;
    }
  }
}

function formWarningMessage(form: DbForm): string | null {
  if (form.status === 'open' && form.has_feedback) {
    return `Class has an open feedback form with submitted feedback for ${form.semester} (${form.academic_year}).`;
  }
  if (form.status === 'open') {
    return `Class has an open feedback form for ${form.semester} (${form.academic_year}).`;
  }
  if (form.has_feedback) {
    return `Class already has submitted feedback for ${form.semester} (${form.academic_year}).`;
  }
  return null;
}

export interface TeacherImportOptions {
  /** When set (e.g. HOD login), defaults blank teacherDepartment to this department. */
  lockedDepartment?: string | null;
  /** When true (default), allows HOD imports to accept and map cross-department teachers and classes. */
  allowCrossDepartment?: boolean;
}

async function planTeacherImport(
  q: Queryable,
  rawRows: Array<Record<string, unknown>>,
  options: TeacherImportOptions = {}
): Promise<ImportPlan> {
  const defaultYear = currentAcademicYear();
  const lockedDepartment = options.lockedDepartment
    ? canonicalDepartmentName(options.lockedDepartment)
    : null;
  const allowCrossDepartment = options.allowCrossDepartment ?? true;
  const lockedDeptDef = lockedDepartment ? resolveDepartment(lockedDepartment) : null;

  const [teachersRes, classesRes, subjectsRes, assignmentsRes, formsRes] = await Promise.all([
    q.query(`select id, employee_code, name, department, designation, email, active from teachers`),
    q.query(`select id, name, level, course, division, semesters from classes`),
    q.query(`select id, code, name, class_id, semester, credits, subject_type, elective_group, bms_role, bms_area from subjects`),
    q.query(`select id, subject_id, teacher_id, academic_year, batch, teaching_mode from assignments`),
    q.query(
      `select f.id, f.class_id, f.semester, f.academic_year, f.status,
              (exists (select 1 from submissions sub where sub.form_id = f.id)
               or exists (select 1 from responses r where r.form_id = f.id)) as has_feedback
         from forms f`
    ),
  ]);

  const teacherRows = teachersRes.rows as DbTeacher[];
  const classRows = classesRes.rows as DbClass[];
  const subjectRows = subjectsRes.rows as DbSubject[];
  const assignmentRows = assignmentsRes.rows as DbAssignment[];
  const formRows = formsRes.rows as DbForm[];

  // ---------- Index existing DB state
  const takenEmails = new Set<string>();
  const dbTeachersByNameDept = new Map<string, DbTeacher[]>();
  for (const t of teacherRows) {
    const email = normalizeEmail(t.email);
    if (email) takenEmails.add(email);
    pushToMap(dbTeachersByNameDept, nameDeptKey(t.name, t.department), t);
  }

  const dbClassesByName = new Map<string, DbClass>();
  const dbClassesByBase = new Map<string, DbClass[]>();
  for (const c of classRows) {
    dbClassesByName.set(normalizeKey(c.name), c);
    const { baseName } = splitClassDivision(c.name);
    pushToMap(dbClassesByBase, normalizeKey(baseName), c);
  }

  const dbSubjectsByClassSemName = new Map<string, DbSubject[]>();
  const takenCodesByClassKey = new Map<string, Set<string>>();
  const existingMinorsByClassSemArea = new Map<string, DbSubject>();
  for (const s of subjectRows) {
    const classKey = `db:${s.class_id}`;
    pushToMap(dbSubjectsByClassSemName, `${classKey}\0${normalizeKey(s.semester)}\0${normalizeKey(s.name)}`, s);
    let set = takenCodesByClassKey.get(classKey);
    if (!set) {
      set = new Set();
      takenCodesByClassKey.set(classKey, set);
    }
    set.add(s.code.toUpperCase());
    if (s.bms_role === 'Minor' && s.bms_area) {
      existingMinorsByClassSemArea.set(`${classKey}\0${normalizeKey(s.semester)}\0${s.bms_area}`, s);
    }
  }

  const dbAssignmentsByKey = new Map<string, DbAssignment>();
  for (const a of assignmentRows) {
    const key = `db:${a.subject_id}\0db:${a.teacher_id}\0${a.academic_year}\0${a.batch ?? ''}`;
    dbAssignmentsByKey.set(key, a);
  }

  const dbFormsByClassSemYear = new Map<string, DbForm>();
  for (const f of formRows) {
    dbFormsByClassSemYear.set(`${f.class_id}\0${normalizeKey(f.semester)}\0${f.academic_year}`, f);
  }

  // ---------- Pass 1: Field validation
  const rows: RawParsedRow[] = rawRows.map((raw, index) => {
    const rowNumber = typeof raw.rowNumber === 'number' && Number.isInteger(raw.rowNumber) ? raw.rowNumber : index + 2;
    const teacherName = normalizeWhitespace(fieldString(raw, 'teacherName'));
    const rawTeacherDepartment = normalizeWhitespace(fieldString(raw, 'teacherDepartment'));
    const teacherDepartment = rawTeacherDepartment
      ? canonicalDepartmentName(rawTeacherDepartment)
      : lockedDepartment ?? '';
    const className = normalizeWhitespace(fieldString(raw, 'className'));
    const rawSemester = normalizeWhitespace(fieldString(raw, 'semester'));
    const semester = rawSemester ? normalizeSemester(rawSemester) : '';
    const subjectName = normalizeWhitespace(fieldString(raw, 'subjectName'));
    const rawSubjectType = normalizeWhitespace(fieldString(raw, 'subjectType'));
    const subjectType = normalizeSubjectType(rawSubjectType);
    let electiveGroup = normalizeElectiveGroup(fieldString(raw, 'electiveGroup'));
    const rawBmsRole = normalizeWhitespace(fieldString(raw, 'bmsRole'));
    const rawBmsArea = normalizeWhitespace(fieldString(raw, 'bmsArea'));
    const bmsRole = rawBmsRole ? normalizeBmsRole(rawBmsRole) : null;
    const bmsArea = rawBmsArea ? normalizeBmsArea(rawBmsArea) : null;
    const rawTeachingMode = normalizeWhitespace(fieldString(raw, 'teachingMode'));
    const teachingMode = normalizeTeachingMode(rawTeachingMode);
    const rawBatch = normalizeWhitespace(fieldString(raw, 'batch'));
    const batch = normalizeBatch(rawBatch);
    const rawAcademicYear = normalizeWhitespace(fieldString(raw, 'academicYear'));
    const academicYear = rawAcademicYear || defaultYear;

    const errors: string[] = [];
    if (!teacherName || teacherName.length < 2) errors.push('Teacher name is required (at least 2 characters).');
    else if (teacherName.length > 100) errors.push('Teacher name can be at most 100 characters.');

    if (!teacherDepartment || teacherDepartment.length < 2) errors.push('Teacher department is required (at least 2 characters).');
    else if (teacherDepartment.length > 100) errors.push('Teacher department can be at most 100 characters.');

    if (!className || className.length < 2) errors.push('Class name is required.');
    else if (className.length > 100) errors.push('Class name can be at most 100 characters.');

    if (!semester) errors.push('Semester is required.');
    else if (!/^Semester (I|II|III|IV|V|VI)$/.test(semester)) {
      errors.push(`Invalid semester "${rawSemester}" (expected Semester I through Semester VI).`);
    }

    if (!subjectName || subjectName.length < 2) errors.push('Subject name is required (at least 2 characters).');
    else if (subjectName.length > 150) errors.push('Subject name can be at most 150 characters.');

    if (rawBmsRole && !bmsRole) {
      errors.push(`Invalid BMS role "${rawBmsRole}" (expected Major or Minor).`);
    }
    if (rawBmsArea && !bmsArea) {
      errors.push(`Invalid BMS area "${rawBmsArea}" (expected Finance, Marketing, HR, or Operations).`);
    }
    if ((rawBmsRole && !rawBmsArea) || (!rawBmsRole && rawBmsArea)) {
      errors.push('Both bmsRole (Major/Minor) and bmsArea (Finance, Marketing, HR, Operations) must be provided together.');
    }

    if (subjectType === 'Elective' && electiveGroup === null && bmsRole !== null) {
      electiveGroup = `BMS ${bmsRole}`;
    }

    if (!subjectType) {
      errors.push(`Invalid subject type "${rawSubjectType}" (expected Core, OE, or Elective).`);
    } else {
      if (electiveGroup && electiveGroup.length > 50) {
        errors.push('Elective group can be at most 50 characters.');
      }
      if (subjectType === 'Core' && electiveGroup !== null) {
        errors.push('Core subjects cannot have a choice group.');
      }
      if (subjectType === 'Elective' && electiveGroup === null) {
        errors.push('Elective subjects must have a choice group.');
      }
    }

    if (!teachingMode) {
      errors.push(`Invalid teaching mode "${rawTeachingMode}" (expected Lecture, Practical, or Lecture + Practical).`);
    }

    if (batch && batch.length > 10) errors.push('Batch can be at most 10 characters.');

    if (!YEAR_RE.test(academicYear)) {
      errors.push(`Invalid academic year "${rawAcademicYear}" (expected e.g. ${defaultYear}).`);
    }

    return {
      rowNumber,
      teacherName,
      teacherDepartment,
      email: '',
      className,
      semester,
      subjectName,
      subjectType,
      rawSubjectType,
      electiveGroup,
      rawBmsRole,
      rawBmsArea,
      bmsRole,
      bmsArea,
      teachingMode,
      rawTeachingMode,
      batch,
      academicYear,
      errors,
      warnings: [],
      teacherStatus: 'error',
      classStatus: 'error',
      subjectStatus: 'error',
      assignmentStatus: 'error',
      teacherKey: null,
      classKey: null,
      classCourse: null,
      subjectKey: null,
    };
  });

  // ---------- Pass 2: Match teachers by name + department; generate emails for new teachers only
  const plannedTeachers = new Map<string, PlannedTeacher>();
  const seenTeacherKeys = new Map<string, 'create' | 'existing'>();

  for (const row of rows) {
    if (row.errors.length > 0) continue;

    const ndKey = nameDeptKey(row.teacherName, row.teacherDepartment);
    const ndMatches = dbTeachersByNameDept.get(ndKey) ?? [];
    if (ndMatches.length > 1) {
      row.errors.push(
        `Multiple existing teachers named "${row.teacherName}" match in ${row.teacherDepartment}. Clean up duplicates before importing.`
      );
      continue;
    }
    if (ndMatches.length === 1) {
      const existing = ndMatches[0];
      if (!existing.active) {
        row.errors.push(`Teacher "${existing.name}" is marked inactive and cannot be assigned.`);
        continue;
      }
      row.teacherKey = `db:${existing.id}`;
      row.teacherStatus = 'existing';
      row.email = existing.email;
      seenTeacherKeys.set(row.teacherKey, 'existing');
      continue;
    }

    // If an HOD leaves teacherDepartment blank (or matches home dept), also check for an exact
    // single name match in the college directory to avoid creating duplicate shared faculty.
    const sameNameAcrossCollege = teacherRows.filter(
      (t) => normalizeKey(t.name) === normalizeKey(row.teacherName) && isSameDepartment(t.department, row.teacherDepartment)
    );
    if (sameNameAcrossCollege.length === 1) {
      const existing = sameNameAcrossCollege[0];
      if (!existing.active) {
        row.errors.push(`Teacher "${existing.name}" is marked inactive and cannot be assigned.`);
        continue;
      }
      row.teacherKey = `db:${existing.id}`;
      row.teacherStatus = 'existing';
      row.email = existing.email;
      seenTeacherKeys.set(row.teacherKey, 'existing');
      continue;
    }

    // When HOD imports a teacher whose home department is outside the HOD's scope, reuse an existing
    // faculty member from the college directory when uniquely matched; otherwise allow creating the
    // shared teacher under their listed department when allowCrossDepartment is enabled.
    if (lockedDepartment && !isSameDepartment(row.teacherDepartment, lockedDepartment)) {
      const crossDeptMatch = teacherRows.filter(
        (t) => normalizeKey(t.name) === normalizeKey(row.teacherName) && t.active
      );
      if (crossDeptMatch.length === 1) {
        const existing = crossDeptMatch[0];
        row.teacherKey = `db:${existing.id}`;
        row.teacherStatus = 'existing';
        row.email = existing.email;
        row.teacherDepartment = existing.department;
        seenTeacherKeys.set(row.teacherKey, 'existing');
        row.warnings.push(`Reused existing faculty member from ${existing.department}.`);
        continue;
      }
      if (!allowCrossDepartment) {
        row.errors.push(
          `As HOD of ${lockedDepartment}, new teachers must belong to ${lockedDepartment} (or match an existing college faculty member).`
        );
        continue;
      }
      row.warnings.push(`Shared faculty member mapped under ${row.teacherDepartment}.`);
    }

    const key = `new-t:nd:${ndKey}`;
    const similarMatches = findSimilarExistingTeachers(row.teacherName, teacherRows);
    const similarWarning =
      similarMatches.length > 0 ? formatSimilarTeacherWarning(row.teacherName, similarMatches) : null;

    const planned = plannedTeachers.get(key);
    if (planned) {
      row.teacherKey = planned.key;
      row.teacherStatus = 'create';
      row.email = planned.email;
      if (similarWarning) row.warnings.push(similarWarning);
      continue;
    }

    const generatedEmail = generateTeacherEmail(row.teacherName, takenEmails);
    takenEmails.add(generatedEmail);

    const created: PlannedTeacher = {
      key,
      existingId: null,
      name: row.teacherName,
      department: row.teacherDepartment,
      email: generatedEmail,
    };
    plannedTeachers.set(key, created);
    seenTeacherKeys.set(key, 'create');
    row.teacherKey = key;
    row.teacherStatus = 'create';
    row.email = generatedEmail;
    if (similarWarning) row.warnings.push(similarWarning);
  }

  // ---------- Pass 3: Resolve classes (Req #3)
  const plannedClasses = new Map<string, PlannedClass>();
  const seenClassKeys = new Map<string, 'create' | 'existing'>();

  for (const row of rows) {
    if (row.errors.length > 0) continue;

    const { baseName, division: explicitDivision } = splitClassDivision(row.className);
    const baseKey = normalizeKey(baseName);
    const exactMatch = dbClassesByName.get(normalizeKey(row.className));
    const baseMatches = dbClassesByBase.get(baseKey) ?? [];

    let matchedClass: DbClass | null = null;
    if (!explicitDivision && baseMatches.length > 1) {
      const divs = [...new Set(baseMatches.map((c) => c.division))].sort().join(', ');
      row.errors.push(
        `Class "${row.className}" matches multiple divisions (${divs}). Specify a division (e.g. Div ${baseMatches[0].division}).`
      );
      continue;
    } else if (exactMatch) {
      matchedClass = exactMatch;
    } else if (baseMatches.length > 0) {
      const filtered = explicitDivision
        ? baseMatches.filter((c) => c.division.toUpperCase() === explicitDivision.toUpperCase())
        : baseMatches;
      if (filtered.length === 1) {
        matchedClass = filtered[0];
      } else if (filtered.length > 1) {
        row.errors.push(`Class "${row.className}" matches multiple existing classes. Use the exact class name.`);
        continue;
      }
    }

    if (matchedClass) {
      if (lockedDepartment && !isSameDepartment(matchedClass.course, lockedDepartment)) {
        if (!allowCrossDepartment) {
          row.errors.push(
            `Class "${matchedClass.name}" belongs to ${matchedClass.course}. HOD imports can only update ${lockedDepartment} classes.`
          );
          continue;
        }
        row.warnings.push(
          `Shared class mapping: "${matchedClass.name}" belongs to ${matchedClass.course} — linked and visible in both ${lockedDepartment} and ${matchedClass.course}.`
        );
      }
      if (!isLevelAllowedForDepartment(matchedClass.course, matchedClass.level)) {
        row.errors.push(
          `${matchedClass.level} is not offered for ${matchedClass.course}.`
        );
        continue;
      }
      if (!LEVEL_SEMESTERS[matchedClass.level].includes(row.semester)) {
        row.errors.push(
          `${row.semester} does not belong to level ${matchedClass.level} (allowed: ${LEVEL_SEMESTERS[matchedClass.level].join(', ')}).`
        );
        continue;
      }
      if (!matchedClass.semesters.includes(row.semester)) {
        row.errors.push(`${row.semester} is not configured for class "${matchedClass.name}".`);
        continue;
      }
      row.className = matchedClass.name;
      row.classKey = `db:${matchedClass.id}`;
      row.classCourse = matchedClass.course;
      row.classStatus = 'existing';
      seenClassKeys.set(row.classKey, 'existing');
      continue;
    }

    // No existing class matched: parse to create a new class.
    const parsed = parseClassName(row.className);
    if (!parsed) {
      row.errors.push(
        `Cannot determine class level (FY, SY, TY, PG-I, PG-II) and course from "${row.className}".`
      );
      continue;
    }
    const canonicalCourse = canonicalDepartmentName(parsed.course);
    if (lockedDepartment && !isSameDepartment(canonicalCourse, lockedDepartment) && !allowCrossDepartment) {
      row.errors.push(
        `Class "${row.className}" resolves to ${canonicalCourse}. HOD imports can only include ${lockedDepartment} classes.`
      );
      continue;
    }
    const effectiveCourse =
      lockedDepartment && !allowCrossDepartment && lockedDeptDef
        ? lockedDeptDef.name
        : canonicalCourse;
    if (lockedDepartment && !isSameDepartment(effectiveCourse, lockedDepartment)) {
      row.warnings.push(
        `Shared class "${row.className}" linked to ${effectiveCourse} — visible in both ${lockedDepartment} and ${effectiveCourse}.`
      );
    }
    if (!isLevelAllowedForDepartment(effectiveCourse, parsed.level)) {
      row.errors.push(
        `${parsed.level} is not offered for ${effectiveCourse} (e.g. B.Sc. (Artificial Intelligence) currently has FY and SY only).`
      );
      continue;
    }
    if (!LEVEL_SEMESTERS[parsed.level].includes(row.semester)) {
      row.errors.push(
        `${row.semester} does not belong to level ${parsed.level} (allowed: ${LEVEL_SEMESTERS[parsed.level].join(', ')}).`
      );
      continue;
    }

    // Match an existing class by canonical (department, level) so aliases like "FY BSC IT"
    // or "FY B.Sc. Information Technology" never create duplicate class rows.
    const existingByCanonicalDeptLevel = classRows.filter(
      (c) => isSameDepartment(c.course, effectiveCourse) && c.level === parsed.level
    );
    if (existingByCanonicalDeptLevel.length === 1) {
      const existingCls = existingByCanonicalDeptLevel[0];
      if (!existingCls.semesters.includes(row.semester)) {
        row.errors.push(`${row.semester} is not configured for class "${existingCls.name}".`);
        continue;
      }
      row.className = existingCls.name;
      row.classKey = `db:${existingCls.id}`;
      row.classCourse = existingCls.course;
      row.classStatus = 'existing';
      seenClassKeys.set(row.classKey, 'existing');
      continue;
    }

    const resolvedDept = resolveDepartment(effectiveCourse);
    const canonicalName = resolvedDept
      ? defaultClassNameForDepartment(resolvedDept, parsed.level)
      : parsed.name;
    const newKey = `new-c:${normalizeKey(canonicalName)}`;
    let planned = plannedClasses.get(newKey);
    if (!planned) {
      planned = {
        key: newKey,
        existingId: null,
        name: canonicalName,
        level: parsed.level,
        course: effectiveCourse,
        division: parsed.division,
        semesters: parsed.semesters,
      };
      plannedClasses.set(newKey, planned);
      seenClassKeys.set(newKey, 'create');
    }
    row.className = planned.name;
    row.classKey = planned.key;
    row.classCourse = planned.course;
    row.classStatus = 'create';
  }

  // ---------- Pass 4: Match subjects by class + semester + normalized name; generate unique codes for new subjects
  const plannedSubjects = new Map<string, PlannedSubject>();
  const plannedSubjectsByClassSemName = new Map<string, PlannedSubject>();
  const plannedMinorsByClassSemArea = new Map<string, PlannedSubject>();
  const seenSubjectKeys = new Map<string, 'create' | 'existing'>();

  for (const row of rows) {
    if (row.errors.length > 0 || !row.classKey || !row.classCourse) continue;
    const classKey = row.classKey;
    const semKey = normalizeKey(row.semester);
    const subjNameKey = normalizeKey(row.subjectName);

    const bmsTagErr = validateBmsSubjectTag(
      { name: row.className, course: row.classCourse },
      row.bmsRole,
      row.bmsArea
    );
    if (bmsTagErr) {
      row.errors.push(bmsTagErr);
      continue;
    }

    const nameLookupKey = `${classKey}\0${semKey}\0${subjNameKey}`;
    const existingMatches = dbSubjectsByClassSemName.get(nameLookupKey) ?? [];
    if (existingMatches.length > 1) {
      row.errors.push(
        `Multiple subjects named "${row.subjectName}" already exist in "${row.className}" (${row.semester}). Clean up duplicates before importing.`
      );
      continue;
    }
    if (existingMatches.length === 1) {
      const existing = existingMatches[0];
      row.subjectKey = `db:${existing.id}`;
      row.subjectStatus = 'existing';
      seenSubjectKeys.set(row.subjectKey, 'existing');
      const fileSpecified =
        row.rawSubjectType !== '' || row.electiveGroup !== null || row.bmsRole !== null || row.bmsArea !== null;
      if (fileSpecified) {
        const typeDiff = row.subjectType !== existing.subject_type;
        const groupDiff =
          (row.electiveGroup ?? '').toUpperCase() !== (existing.elective_group ?? '').toUpperCase();
        const bmsDiff =
          (row.bmsRole ?? null) !== (existing.bms_role ?? null) ||
          (row.bmsArea ?? null) !== (existing.bms_area ?? null);
        if (typeDiff || groupDiff || bmsDiff) {
          const existingParts = [
            existing.elective_group
              ? `${existing.subject_type} (${existing.elective_group})`
              : existing.subject_type,
            existing.bms_role && existing.bms_area ? `${existing.bms_role} ${existing.bms_area}` : null,
          ].filter(Boolean);
          const fileParts = [
            row.electiveGroup ? `${row.subjectType} (${row.electiveGroup})` : row.subjectType,
            row.bmsRole && row.bmsArea ? `${row.bmsRole} ${row.bmsArea}` : null,
          ].filter(Boolean);
          row.warnings.push(
            `Existing subject kept unchanged (${existingParts.join(' · ')}; file had ${fileParts.join(' · ')}).`
          );
        }
      }
      row.subjectType = existing.subject_type;
      row.electiveGroup = existing.elective_group;
      row.bmsRole = existing.bms_role;
      row.bmsArea = existing.bms_area;
      continue;
    }

    const plannedByName = plannedSubjectsByClassSemName.get(nameLookupKey);
    if (plannedByName) {
      row.subjectKey = plannedByName.key;
      row.subjectStatus = 'create';
      if (
        plannedByName.subjectType !== (row.subjectType ?? DEFAULT_SUBJECT_TYPE) ||
        (plannedByName.electiveGroup ?? '').toUpperCase() !== (row.electiveGroup ?? '').toUpperCase() ||
        plannedByName.bmsRole !== row.bmsRole ||
        plannedByName.bmsArea !== row.bmsArea
      ) {
        const keptParts = [
          plannedByName.electiveGroup
            ? `${plannedByName.subjectType} (${plannedByName.electiveGroup})`
            : plannedByName.subjectType,
          plannedByName.bmsRole && plannedByName.bmsArea
            ? `${plannedByName.bmsRole} ${plannedByName.bmsArea}`
            : null,
        ].filter(Boolean);
        row.warnings.push(`Subject type/group/BMS tag kept from earlier row in file (${keptParts.join(' · ')}).`);
      }
      row.subjectType = plannedByName.subjectType;
      row.electiveGroup = plannedByName.electiveGroup;
      row.bmsRole = plannedByName.bmsRole;
      row.bmsArea = plannedByName.bmsArea;
      continue;
    }

    if (row.bmsRole === 'Minor' && row.bmsArea) {
      const minorKey = `${classKey}\0${semKey}\0${row.bmsArea}`;
      const existingMinor = existingMinorsByClassSemArea.get(minorKey);
      if (existingMinor) {
        row.errors.push(
          `BMS Minor for ${row.bmsArea} already exists in "${row.className}" (${row.semester}) as "${existingMinor.name}". A Minor area can have only one subject.`
        );
        continue;
      }
      const plannedMinor = plannedMinorsByClassSemArea.get(minorKey);
      if (plannedMinor) {
        row.errors.push(
          `Duplicate BMS Minor for ${row.bmsArea} in "${row.className}" (${row.semester}). Already added as "${plannedMinor.name}".`
        );
        continue;
      }
    }

    let taken = takenCodesByClassKey.get(classKey);
    if (!taken) {
      taken = new Set();
      takenCodesByClassKey.set(classKey, taken);
    }
    const generatedCode = generateSubjectCode(row.subjectName, row.classCourse, row.semester, taken);
    taken.add(generatedCode);

    const key = `new-s:${classKey}:${generatedCode}`;
    const created: PlannedSubject = {
      key,
      existingId: null,
      classKey,
      code: generatedCode,
      name: row.subjectName,
      semester: row.semester,
      credits: DEFAULT_SUBJECT_CREDITS,
      subjectType: row.subjectType ?? DEFAULT_SUBJECT_TYPE,
      electiveGroup: row.electiveGroup,
      bmsRole: row.bmsRole,
      bmsArea: row.bmsArea,
    };
    plannedSubjects.set(key, created);
    plannedSubjectsByClassSemName.set(nameLookupKey, created);
    if (created.bmsRole === 'Minor' && created.bmsArea) {
      plannedMinorsByClassSemArea.set(`${classKey}\0${semKey}\0${created.bmsArea}`, created);
    }
    seenSubjectKeys.set(key, 'create');
    row.subjectKey = key;
    row.subjectStatus = 'create';
  }

  // ---------- Pass 5: Resolve assignments & warnings (Req #4 & #5)
  const plannedAssignments = new Map<string, PlannedAssignment>();
  let existingAssignmentsCount = 0;
  let skippedDuplicatesCount = 0;

  for (const row of rows) {
    if (row.errors.length > 0 || !row.subjectKey || !row.teacherKey || !row.teachingMode || !row.classKey) continue;

    const asgKey = `${row.subjectKey}\0${row.teacherKey}\0${row.academicYear}\0${row.batch ?? ''}`;
    const existingAsg = dbAssignmentsByKey.get(asgKey);
    if (existingAsg) {
      row.assignmentStatus = 'existing';
      existingAssignmentsCount += 1;
      if (existingAsg.teaching_mode !== row.teachingMode) {
        row.warnings.push(
          `Existing assignment kept unchanged (${existingAsg.teaching_mode}; file had ${row.teachingMode}).`
        );
      }
      continue;
    }

    const plannedAsg = plannedAssignments.get(asgKey);
    if (plannedAsg) {
      row.assignmentStatus = 'duplicate_in_file';
      skippedDuplicatesCount += 1;
      if (plannedAsg.teachingMode !== row.teachingMode) {
        row.warnings.push(
          `Duplicate assignment in file skipped (kept ${plannedAsg.teachingMode}; this row had ${row.teachingMode}).`
        );
      } else {
        row.warnings.push('Duplicate assignment row in file skipped.');
      }
      continue;
    }

    plannedAssignments.set(asgKey, {
      key: asgKey,
      subjectKey: row.subjectKey,
      teacherKey: row.teacherKey,
      academicYear: row.academicYear,
      batch: row.batch,
      teachingMode: row.teachingMode,
    });
    row.assignmentStatus = 'create';

    // Requirement #5: warn when a new assignment affects a class with an open form or existing feedback.
    if (row.classKey.startsWith('db:')) {
      const classId = row.classKey.slice(3);
      const form = dbFormsByClassSemYear.get(`${classId}\0${normalizeKey(row.semester)}\0${row.academicYear}`);
      if (form) {
        const warning = formWarningMessage(form);
        if (warning) row.warnings.push(warning);
      }
    }
  }

  // ---------- Build summary & row results
  const results: TeacherImportRowResult[] = rows.map((row) => {
    const valid = row.errors.length === 0;
    return {
      rowNumber: row.rowNumber,
      teacherName: row.teacherName,
      teacherDepartment: row.teacherDepartment,
      email: row.email,
      className: row.className,
      semester: row.semester,
      subjectName: row.subjectName,
      subjectType: row.subjectType ?? row.rawSubjectType,
      electiveGroup: row.electiveGroup,
      bmsRole: row.bmsRole,
      bmsArea: row.bmsArea,
      teachingMode: row.teachingMode ?? row.rawTeachingMode,
      batch: row.batch,
      academicYear: row.academicYear,
      valid,
      errors: row.errors,
      warnings: row.warnings,
      teacherStatus: valid ? row.teacherStatus : 'error',
      classStatus: valid ? row.classStatus : 'error',
      subjectStatus: valid ? row.subjectStatus : 'error',
      assignmentStatus: valid ? row.assignmentStatus : 'error',
    };
  });

  // Count only entities referenced by at least one valid row.
  const activeTeacherKeys = new Set<string>();
  const activeClassKeys = new Set<string>();
  const activeSubjectKeys = new Set<string>();
  for (const row of rows) {
    if (row.errors.length > 0) continue;
    if (row.teacherKey) activeTeacherKeys.add(row.teacherKey);
    if (row.classKey) activeClassKeys.add(row.classKey);
    if (row.subjectKey) activeSubjectKeys.add(row.subjectKey);
  }

  const countEntity = (keys: Set<string>, map: Map<string, 'create' | 'existing'>) => {
    let create = 0;
    let existing = 0;
    for (const k of keys) {
      if (map.get(k) === 'create') create += 1;
      else existing += 1;
    }
    return { create, existing };
  };

  const fileDepartments = new Map<string, string>();
  for (const row of rows) {
    if (!row.teacherDepartment) continue;
    const deptKey = normalizeKey(row.teacherDepartment);
    if (!fileDepartments.has(deptKey)) fileDepartments.set(deptKey, row.teacherDepartment);
  }
  const fileWarnings: string[] = [];
  if (fileDepartments.size > 1) {
    fileWarnings.push(
      `This file contains teachers from multiple departments (${[...fileDepartments.values()].join(', ')}). Pasting values can bypass the template dropdown — please verify before importing.`
    );
  }

  const validRows = results.filter((r) => r.valid).length;
  const errorRows = results.length - validRows;
  const warningCount =
    results.reduce((sum, r) => sum + r.warnings.length, 0) + fileWarnings.length;

  return {
    payload: {
      summary: {
        totalRows: results.length,
        validRows,
        errorRows,
        warningCount,
        teachers: countEntity(activeTeacherKeys, seenTeacherKeys),
        classes: countEntity(activeClassKeys, seenClassKeys),
        subjects: countEntity(activeSubjectKeys, seenSubjectKeys),
        assignments: {
          create: plannedAssignments.size,
          existing: existingAssignmentsCount,
          skippedDuplicates: skippedDuplicatesCount,
        },
      },
      rows: results,
      ...(fileWarnings.length > 0 ? { fileWarnings } : {}),
    },
    newTeachers: [...plannedTeachers.values()].filter((t) => activeTeacherKeys.has(t.key)),
    newClasses: [...plannedClasses.values()].filter((c) => activeClassKeys.has(c.key)),
    newSubjects: [...plannedSubjects.values()].filter((s) => activeSubjectKeys.has(s.key)),
    newAssignments: [...plannedAssignments.values()],
  };
}

export async function previewTeacherImport(
  rawRows: Array<Record<string, unknown>>,
  options: TeacherImportOptions = {}
): Promise<TeacherImportPreviewPayload> {
  const plan = await planTeacherImport(db, rawRows, options);
  return plan.payload;
}

export async function commitTeacherImport(
  rawRows: Array<Record<string, unknown>>,
  options: TeacherImportOptions = {}
): Promise<TeacherImportCommitPayload> {
  return db.tx(async (client) => {
    const plan = await planTeacherImport(client, rawRows, options);

    const teacherIds = new Map<string, string>();
    const classIds = new Map<string, string>();
    const subjectIds = new Map<string, string>();

    let createdTeachers = 0;
    let createdClasses = 0;
    let createdSubjects = 0;
    let createdAssignments = 0;
    let skippedConflicts = 0;

    // 1. Insert new teachers (no login accounts created)
    if (plan.newTeachers.length > 0) {
      const codeRes = await client.query<{ employee_code: string }>(`select employee_code from teachers`);
      const takenCodes = new Set(codeRes.rows.map((r) => String(r.employee_code).toUpperCase()));
      let maxNum = 0;
      for (const code of takenCodes) {
        const match = code.match(/^SIES-IMP-(\d+)$/);
        if (match) maxNum = Math.max(maxNum, Number(match[1]));
      }
      const counter = { value: maxNum + 1 };

      for (const t of plan.newTeachers) {
        const employeeCode = nextEmployeeCode(takenCodes, counter);
        const inserted = await client.query<{ id: string }>(
          `insert into teachers (employee_code, name, department, designation, email, active)
           values ($1, $2, $3, $4, $5, true)
           returning id`,
          [employeeCode, t.name, t.department, DEFAULT_TEACHER_DESIGNATION, t.email]
        );
        teacherIds.set(t.key, inserted.rows[0].id);
        createdTeachers += 1;
      }
    }

    // 2. Insert new classes
    for (const c of plan.newClasses) {
      const inserted = await client.query<{ id: string }>(
        `insert into classes (name, level, course, division, semesters)
         values ($1, $2, $3, $4, $5)
         returning id`,
        [c.name, c.level, c.course, c.division, c.semesters]
      );
      classIds.set(c.key, inserted.rows[0].id);
      createdClasses += 1;
    }

    const resolveClassId = (key: string) => (key.startsWith('db:') ? key.slice(3) : classIds.get(key)!);
    const resolveTeacherId = (key: string) => (key.startsWith('db:') ? key.slice(3) : teacherIds.get(key)!);

    // 3. Insert new subjects
    for (const s of plan.newSubjects) {
      const inserted = await client.query<{ id: string }>(
        `insert into subjects (code, name, class_id, semester, credits, subject_type, elective_group, bms_role, bms_area)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         returning id`,
        [
          s.code,
          s.name,
          resolveClassId(s.classKey),
          s.semester,
          s.credits,
          s.subjectType,
          s.electiveGroup,
          s.bmsRole,
          s.bmsArea,
        ]
      );
      subjectIds.set(s.key, inserted.rows[0].id);
      createdSubjects += 1;
    }

    const resolveSubjectId = (key: string) => (key.startsWith('db:') ? key.slice(3) : subjectIds.get(key)!);

    // 4. Insert missing assignments (never replace, update, or remove existing ones)
    for (const a of plan.newAssignments) {
      const inserted = await client.query<{ id: string }>(
        `insert into assignments (subject_id, teacher_id, academic_year, batch, teaching_mode)
         values ($1, $2, $3, $4, $5)
         on conflict (subject_id, teacher_id, academic_year, coalesce(batch, '')) do nothing
         returning id`,
        [resolveSubjectId(a.subjectKey), resolveTeacherId(a.teacherKey), a.academicYear, a.batch, a.teachingMode]
      );
      if (inserted.rows.length > 0) createdAssignments += 1;
      else skippedConflicts += 1;
    }

    const rejected = plan.payload.rows.filter((r) => !r.valid);

    return {
      ...plan.payload,
      created: {
        teachers: createdTeachers,
        classes: createdClasses,
        subjects: createdSubjects,
        assignments: createdAssignments,
      },
      skippedAssignments:
        plan.payload.summary.assignments.existing +
        plan.payload.summary.assignments.skippedDuplicates +
        skippedConflicts,
      rejected,
    };
  });
}
