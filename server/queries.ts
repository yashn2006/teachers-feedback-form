import type {
  ActiveBmsOptions,
  BmsArea,
  BmsRole,
  EvaluationForm,
  FormStatus,
  ClassLevel,
  StudentBmsChoice,
  StudentRecord,
  SubjectTeacherPair,
} from '../src/types';
import { db, TODAY_IN_INDIA_SQL } from './db';

/** Anything with a query method: the pool wrapper or a transaction client. */
export interface Queryable {
  query: (text: string, params?: any[]) => Promise<{ rows: any[] }>;
}

export const round1 = (n: number) => Math.round(n * 10) / 10;
export const round2 = (n: number) => Math.round(n * 100) / 100;

export const toIso = (v: unknown) => new Date(v as string).toISOString();

// ---------------------------------------------------------------- forms

const FORM_SELECT = `
  select f.id,
         f.title,
         f.class_id,
         c.name   as class_name,
         c.course as course,
         c.level  as level,
         f.semester,
         f.academic_year,
         f.min_attendance,
         f.open_date::text  as open_date,
         f.close_date::text as close_date,
         f.status,
         case
           when f.status <> 'open' then f.status
           when ${TODAY_IN_INDIA_SQL} < f.open_date then 'scheduled'
           when ${TODAY_IN_INDIA_SQL} > f.close_date then 'expired'
           else f.status
         end as availability,
         f.questions_published,
         (
           (select count(*) from students s
             where s.class_id = f.class_id
               and s.semester = f.semester
               and coalesce(s.academic_year, f.academic_year) = f.academic_year
               and s.attendance_percent >= f.min_attendance
               and not exists (
                 select 1 from student_enrollments e
                  where e.student_id = s.id
                    and e.academic_year = f.academic_year
                    and e.class_id = f.class_id
                    and e.semester = f.semester
                    and e.status = 'promoted'
               ))
           +
           (select count(*) from student_enrollments e
             where e.academic_year = f.academic_year
               and e.class_id = f.class_id
               and e.semester = f.semester
               and e.status = 'promoted'
               and e.attendance_percent >= f.min_attendance)
         )::int as eligible_count,
         (select count(*) from submissions sub where sub.form_id = f.id)::int as submitted_count,
         exists (select 1 from responses r where r.form_id = f.id) as has_responses
    from forms f
    join classes c on c.id = f.class_id`;

/** Loads forms with their questions. `where` is raw SQL using $1.. placeholders for `params`. */
export async function loadForms(
  where: string,
  params: unknown[] = [],
  q: Queryable = db
): Promise<EvaluationForm[]> {
  const { rows } = await q.query(
    `${FORM_SELECT} ${where ? `where ${where}` : ''} order by f.academic_year desc, f.created_at desc`,
    params as any[]
  );
  if (rows.length === 0) return [];

  const ids = rows.map((r) => r.id);
  const qs = await q.query(
    `select id, form_id, category, text, sort_order
       from form_questions
      where form_id = any($1::uuid[])
      order by form_id, sort_order`,
    [ids]
  );

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    classId: r.class_id,
    className: r.class_name,
    course: r.course,
    level: r.level as ClassLevel,
    semester: r.semester,
    academicYear: r.academic_year,
    minAttendance: r.min_attendance,
    openDate: r.open_date,
    closeDate: r.close_date,
    status: r.status as FormStatus,
    availability: r.availability,
    questionsLocked: r.questions_published || r.status !== 'draft' || r.submitted_count > 0 || r.has_responses,
    questions: qs.rows
      .filter((x) => x.form_id === r.id)
      .map((x) => ({ id: x.id, category: x.category, text: x.text, order: x.sort_order })),
    eligibleCount: r.eligible_count,
    submittedCount: r.submitted_count,
  }));
}

// ------------------------------------------------------------- students

/** Students as the frontend sees them. The password hash is never selected. */
export async function loadStudents(
  where: string,
  params: unknown[] = [],
  q: Queryable = db
): Promise<Array<Omit<StudentRecord, 'password'>>> {
  const { rows } = await q.query(
    `select s.id,
            s.roll_number,
            s.name,
            s.class_id,
            c.name   as class_name,
            c.course as course,
            c.level  as level,
            s.semester,
            s.academic_year,
            s.batch,
            s.attendance_percent,
            s.attended_classes,
            s.total_classes,
            s.must_change_password,
            exists (
              select 1
                from submissions sub2
                join forms f2 on f2.id = sub2.form_id
               where sub2.student_id = s.id
                 and f2.class_id = s.class_id
                 and f2.semester = s.semester
            ) as choices_locked,
            coalesce(
              json_agg(json_build_object(
                'formId', sub.form_id,
                'referenceId', sub.reference_id,
                'submittedAt', sub.submitted_at
              )) filter (where sub.id is not null),
              '[]'::json
            ) as subs
       from students s
       join classes c on c.id = s.class_id
       left join submissions sub on sub.student_id = s.id
      ${where ? `where ${where}` : ''}
      group by s.id, c.id
      order by s.roll_number`,
    params as any[]
  );

  if (rows.length === 0) return [];

  const studentIds = rows.map((r) => r.id as string);
  const classIds = [...new Set(rows.map((r) => r.class_id as string))];
  const semesters = [...new Set(rows.map((r) => r.semester as string))];

  const [choicesRes, groupAssignRes, historyRes, bmsChoicesRes, bmsAssignRes] = await Promise.all([
    q.query(
      `select ssc.student_id,
              ssc.class_id,
              ssc.semester,
              ssc.elective_group,
              ssc.subject_id,
              sub.code as subject_code,
              sub.name as subject_name,
              sub.subject_type,
              sub.bms_role,
              sub.bms_area
         from student_subject_choices ssc
         join subjects sub on sub.id = ssc.subject_id
        where ssc.student_id = any($1::uuid[])
        order by ssc.elective_group, sub.code`,
      [studentIds]
    ),
    q.query(
      `with newest_form as (
         select distinct on (class_id, semester) class_id, semester, academic_year
           from forms
          where class_id = any($1::uuid[])
            and semester = any($2::text[])
            and status <> 'draft'
          order by class_id, semester, academic_year desc, created_at desc
       )
       select s.class_id,
              s.semester,
              s.id as subject_id,
              s.elective_group,
              a.batch
         from subjects s
         join assignments a on a.subject_id = s.id
         join teachers t on t.id = a.teacher_id and t.active
         left join newest_form nf on nf.class_id = s.class_id and nf.semester = s.semester
        where s.class_id = any($1::uuid[])
          and s.semester = any($2::text[])
          and s.elective_group is not null
          and s.bms_role is null
          and (nf.academic_year is null or a.academic_year = nf.academic_year)
        order by s.elective_group, s.code`,
      [classIds, semesters]
    ),
    q.query(
      `select e.student_id,
              e.academic_year,
              e.class_id,
              c.name as class_name,
              e.semester,
              e.batch,
              e.attendance_percent,
              e.attended_classes,
              e.total_classes,
              e.status,
              e.promoted_at,
              tc.name as promoted_to_class_name,
              e.promoted_to_semester,
              e.promoted_to_academic_year
         from student_enrollments e
         join classes c on c.id = e.class_id
         left join classes tc on tc.id = e.promoted_to_class_id
        where e.student_id = any($1::uuid[])
          and e.status = 'promoted'
        order by coalesce(e.promoted_at, e.updated_at) desc, e.academic_year desc`,
      [studentIds]
    ),
    q.query(
      `select student_id, class_id, semester, major_area, minor_area
         from student_bms_choices
        where student_id = any($1::uuid[])`,
      [studentIds]
    ),
    q.query(
      `with newest_form as (
         select distinct on (class_id, semester) class_id, semester, academic_year
           from forms
          where class_id = any($1::uuid[])
            and semester = any($2::text[])
            and status <> 'draft'
          order by class_id, semester, academic_year desc, created_at desc
       )
       select s.class_id,
              s.semester,
              s.bms_role,
              s.bms_area,
              a.batch
         from subjects s
         join assignments a on a.subject_id = s.id
         join teachers t on t.id = a.teacher_id and t.active
         left join newest_form nf on nf.class_id = s.class_id and nf.semester = s.semester
        where s.class_id = any($1::uuid[])
          and s.semester = any($2::text[])
          and s.bms_role is not null
          and s.bms_area is not null
          and (nf.academic_year is null or a.academic_year = nf.academic_year)`,
      [classIds, semesters]
    ),
  ]);

  const bmsChoiceByKey = new Map<string, StudentBmsChoice>();
  for (const row of bmsChoicesRes.rows) {
    bmsChoiceByKey.set(`${row.student_id}\0${row.class_id}\0${row.semester}`, {
      majorArea: row.major_area as BmsArea,
      minorArea: row.minor_area as BmsArea,
    });
  }

  const historyByStudent = new Map<string, Array<{
    academicYear: string;
    classId: string;
    className: string;
    semester: string;
    batch: string | null;
    attendancePercent: number;
    attendedClasses: number;
    totalClasses: number;
    status: 'active' | 'promoted';
    promotedAt: string | null;
    promotedToClassName: string | null;
    promotedToSemester: string | null;
    promotedToAcademicYear: string | null;
  }>>();
  for (const h of historyRes.rows) {
    const list = historyByStudent.get(h.student_id) ?? [];
    list.push({
      academicYear: h.academic_year,
      classId: h.class_id,
      className: h.class_name,
      semester: h.semester,
      batch: h.batch,
      attendancePercent: Number(h.attendance_percent),
      attendedClasses: Number(h.attended_classes),
      totalClasses: Number(h.total_classes),
      status: h.status,
      promotedAt: h.promoted_at ? toIso(h.promoted_at) : null,
      promotedToClassName: h.promoted_to_class_name ?? null,
      promotedToSemester: h.promoted_to_semester ?? null,
      promotedToAcademicYear: h.promoted_to_academic_year ?? null,
    });
    historyByStudent.set(h.student_id, list);
  }

  const choicesByStudent = new Map<string, Array<{
    classId: string;
    semester: string;
    electiveGroup: string;
    subjectId: string;
    subjectCode: string;
    subjectName: string;
    subjectType: 'Core' | 'OE' | 'Elective';
    bmsRole: BmsRole | null;
    bmsArea: BmsArea | null;
  }>>();
  for (const c of choicesRes.rows) {
    const list = choicesByStudent.get(c.student_id) ?? [];
    list.push({
      classId: c.class_id,
      semester: c.semester,
      electiveGroup: c.elective_group,
      subjectId: c.subject_id,
      subjectCode: c.subject_code,
      subjectName: c.subject_name,
      subjectType: c.subject_type,
      bmsRole: (c.bms_role as BmsRole | null) ?? null,
      bmsArea: (c.bms_area as BmsArea | null) ?? null,
    });
    choicesByStudent.set(c.student_id, list);
  }

  return rows.map((r) => {
    const subs = r.subs as Array<{ formId: string; referenceId: string; submittedAt: string }>;
    const submissionRecords: Record<string, { submittedAt: string; referenceId: string }> = {};
    for (const s of subs) {
      submissionRecords[s.formId] = { submittedAt: toIso(s.submittedAt), referenceId: s.referenceId };
    }

    const currentChoices = (choicesByStudent.get(r.id) ?? []).filter(
      (c) => c.classId === r.class_id && c.semester === r.semester
    );
    const chosenSubjectByGroup = new Map<string, string>();
    for (const c of currentChoices) {
      chosenSubjectByGroup.set(c.electiveGroup.toUpperCase(), c.subjectId);
    }

    // Active choice groups for this student's class, semester, and batch.
    const activeGroups = new Map<string, { label: string; subjectIds: Set<string> }>();
    for (const g of groupAssignRes.rows) {
      if (g.class_id !== r.class_id || g.semester !== r.semester) continue;
      if (g.batch !== null && g.batch !== r.batch) continue;
      const key = String(g.elective_group).toUpperCase();
      const entry = activeGroups.get(key) ?? { label: String(g.elective_group), subjectIds: new Set() };
      entry.subjectIds.add(String(g.subject_id));
      activeGroups.set(key, entry);
    }

    const missingElectiveGroups: string[] = [];
    for (const [key, entry] of activeGroups) {
      const chosenId = chosenSubjectByGroup.get(key);
      if (!chosenId || !entry.subjectIds.has(chosenId)) {
        missingElectiveGroups.push(entry.label);
      }
    }

    // Active BMS Major/Minor tags for this student's class, semester, and batch.
    const activeBmsMajors = new Set<BmsArea>();
    const activeBmsMinors = new Set<BmsArea>();
    for (const b of bmsAssignRes.rows) {
      if (b.class_id !== r.class_id || b.semester !== r.semester) continue;
      if (b.batch !== null && b.batch !== r.batch) continue;
      if (b.bms_role === 'Major') activeBmsMajors.add(b.bms_area as BmsArea);
      if (b.bms_role === 'Minor') activeBmsMinors.add(b.bms_area as BmsArea);
    }
    const bmsChoice = bmsChoiceByKey.get(`${r.id}\0${r.class_id}\0${r.semester}`) ?? null;
    const requiresBmsChoice = activeBmsMajors.size > 0 || activeBmsMinors.size > 0;
    let missingBmsChoice = false;
    if (requiresBmsChoice) {
      if (!bmsChoice) {
        missingBmsChoice = true;
        missingElectiveGroups.push('BMS Major / Minor');
      } else {
        if (activeBmsMajors.size > 0 && !activeBmsMajors.has(bmsChoice.majorArea)) {
          missingBmsChoice = true;
          missingElectiveGroups.push(`BMS Major (${bmsChoice.majorArea})`);
        }
        if (activeBmsMinors.size > 0 && !activeBmsMinors.has(bmsChoice.minorArea)) {
          missingBmsChoice = true;
          missingElectiveGroups.push(`BMS Minor (${bmsChoice.minorArea})`);
        }
      }
    }

    missingElectiveGroups.sort((a, b) => a.localeCompare(b));

    return {
      id: r.id,
      rollNumber: r.roll_number,
      name: r.name,
      classId: r.class_id,
      className: r.class_name,
      course: r.course,
      level: r.level as ClassLevel,
      semester: r.semester,
      academicYear: r.academic_year ?? null,
      batch: r.batch,
      attendancePercent: r.attendance_percent,
      attendedClasses: r.attended_classes,
      totalClasses: r.total_classes,
      mustChangePassword: r.must_change_password,
      submittedFormIds: subs.map((s) => s.formId),
      submissionRecords,
      electiveChoices: currentChoices.map(({ electiveGroup, subjectId, subjectCode, subjectName, subjectType, bmsRole, bmsArea }) => ({
        electiveGroup,
        subjectId,
        subjectCode,
        subjectName,
        subjectType,
        bmsRole,
        bmsArea,
      })),
      bmsChoice,
      missingBmsChoice,
      missingElectiveGroups,
      choicesLocked: Boolean(r.choices_locked),
      pastEnrollments: historyByStudent.get(r.id) ?? [],
    };
  });
}

// --------------------------------------------------- elective choice groups

/** Lists all configured non-BMS choice groups (OE/Elective subjects with elective_group set). */
export async function loadActiveElectiveGroups(q: Queryable = db) {
  const { rows } = await q.query(
    `select class_id, semester, id, code, name, subject_type, elective_group, bms_role, bms_area
       from subjects
      where elective_group is not null
        and bms_role is null
      order by class_id, semester, elective_group, code`
  );
  type GroupEntry = {
    classId: string;
    semester: string;
    electiveGroup: string;
    subjectType: 'Core' | 'OE' | 'Elective';
    subjects: Array<{
      id: string;
      code: string;
      name: string;
      subjectType: 'Core' | 'OE' | 'Elective';
      bmsRole: BmsRole | null;
      bmsArea: BmsArea | null;
    }>;
  };
  const byKey = new Map<string, GroupEntry>();
  for (const r of rows) {
    const key = `${r.class_id}\0${r.semester}\0${String(r.elective_group).toUpperCase()}`;
    const existing: GroupEntry = byKey.get(key) ?? {
      classId: r.class_id,
      semester: r.semester,
      electiveGroup: r.elective_group,
      subjectType: r.subject_type,
      subjects: [],
    };
    existing.subjects.push({
      id: r.id,
      code: r.code,
      name: r.name,
      subjectType: r.subject_type,
      bmsRole: (r.bms_role as BmsRole | null) ?? null,
      bmsArea: (r.bms_area as BmsArea | null) ?? null,
    });
    byKey.set(key, existing);
  }
  return [...byKey.values()];
}

/** Lists BMS Major and Minor specialization areas configured per (classId, semester). */
export async function loadActiveBmsOptions(q: Queryable = db): Promise<ActiveBmsOptions[]> {
  const { rows } = await q.query(
    `select distinct class_id, semester, bms_role, bms_area
       from subjects
      where bms_role is not null
        and bms_area is not null
      order by class_id, semester, bms_role, bms_area`
  );
  const byKey = new Map<string, { classId: string; semester: string; majors: Set<BmsArea>; minors: Set<BmsArea> }>();
  for (const r of rows) {
    const key = `${r.class_id}\0${r.semester}`;
    const entry = byKey.get(key) ?? {
      classId: r.class_id,
      semester: r.semester,
      majors: new Set<BmsArea>(),
      minors: new Set<BmsArea>(),
    };
    if (r.bms_role === 'Major') entry.majors.add(r.bms_area as BmsArea);
    if (r.bms_role === 'Minor') entry.minors.add(r.bms_area as BmsArea);
    byKey.set(key, entry);
  }
  return [...byKey.values()].map((e) => ({
    classId: e.classId,
    semester: e.semester,
    majorAreas: [...e.majors].sort(),
    minorAreas: [...e.minors].sort(),
  }));
}

// ---------------------------------------------------------- assignments

/** Every teacher assigned in this class/semester/year matching the student's batch. One entry per teacher. */
export async function expectedAssignments(
  classId: string,
  semester: string,
  academicYear: string,
  batch: string | null,
  q: Queryable = db
): Promise<Array<SubjectTeacherPair & { assignmentId: string }>> {
  const { rows } = await q.query(
    `select a.id   as assignment_id,
            s.id   as subject_id,
            s.code as subject_code,
            s.name as subject_name,
            s.subject_type,
            s.elective_group,
            s.bms_role,
            s.bms_area,
            t.id   as teacher_id,
            t.name as teacher_name,
            t.designation,
            t.department,
            a.teaching_mode,
            a.batch
       from assignments a
       join subjects s on s.id = a.subject_id
       join teachers t on t.id = a.teacher_id
      where s.class_id = $1
        and s.semester = $2
        and a.academic_year = $3
        and (a.batch is null or a.batch = $4)
        and t.active
      order by s.code, a.batch nulls first, t.name`,
    [classId, semester, academicYear, batch]
  );
  return rows.map((r) => ({
    assignmentId: r.assignment_id,
    subjectId: r.subject_id,
    subjectCode: r.subject_code,
    subjectName: r.subject_name,
    subjectType: r.subject_type,
    electiveGroup: r.elective_group,
    bmsRole: (r.bms_role as BmsRole | null) ?? null,
    bmsArea: (r.bms_area as BmsArea | null) ?? null,
    teacherId: r.teacher_id,
    teacherName: r.teacher_name,
    teacherDesignation: r.designation,
    teacherDepartment: r.department,
    batch: r.batch,
    teachingMode: r.teaching_mode,
  }));
}

/**
 * Resolves the exact teacher assignments visible to a specific student for a form:
 * - Compulsory subjects (bmsRole === null && electiveGroup === null) are always included.
 * - BMS Major/Minor tagged subjects are filtered strictly by student_bms_choices:
 *   all subjects of the chosen Major area + the single subject of the chosen Minor area.
 * - Non-BMS grouped OE/Elective subjects are included ONLY if the student has that subject recorded.
 * - Missing choices return NO subjects from the missing pool and list the missing label in missingElectiveGroups.
 */
export async function resolveStudentAssignments(
  studentId: string,
  classId: string,
  semester: string,
  academicYear: string,
  batch: string | null,
  q: Queryable = db
): Promise<{
  subjects: Array<SubjectTeacherPair & { assignmentId: string }>;
  missingElectiveGroups: string[];
}> {
  const all = await expectedAssignments(classId, semester, academicYear, batch, q);
  const groupLabels = new Map<string, string>();
  const bmsMajors = new Set<BmsArea>();
  const bmsMinors = new Set<BmsArea>();
  for (const row of all) {
    if (row.bmsRole && row.bmsArea) {
      if (row.bmsRole === 'Major') bmsMajors.add(row.bmsArea);
      else if (row.bmsRole === 'Minor') bmsMinors.add(row.bmsArea);
    } else if (row.electiveGroup) {
      const key = row.electiveGroup.toUpperCase();
      if (!groupLabels.has(key)) groupLabels.set(key, row.electiveGroup);
    }
  }
  const hasBms = bmsMajors.size > 0 || bmsMinors.size > 0;
  if (groupLabels.size === 0 && !hasBms) {
    return { subjects: all, missingElectiveGroups: [] };
  }

  const [choicesRes, bmsChoiceRes] = await Promise.all([
    groupLabels.size > 0
      ? q.query(
          `select elective_group, subject_id
             from student_subject_choices
            where student_id = $1 and class_id = $2 and semester = $3`,
          [studentId, classId, semester]
        )
      : Promise.resolve({ rows: [] as any[] }),
    hasBms
      ? q.query(
          `select major_area, minor_area
             from student_bms_choices
            where student_id = $1 and class_id = $2 and semester = $3`,
          [studentId, classId, semester]
        )
      : Promise.resolve({ rows: [] as any[] }),
  ]);

  const chosenByGroup = new Map<string, string>();
  for (const c of choicesRes.rows) {
    chosenByGroup.set(String(c.elective_group).toUpperCase(), String(c.subject_id));
  }
  const bmsChoice: StudentBmsChoice | null = bmsChoiceRes.rows[0]
    ? {
        majorArea: bmsChoiceRes.rows[0].major_area as BmsArea,
        minorArea: bmsChoiceRes.rows[0].minor_area as BmsArea,
      }
    : null;

  const matchedGroups = new Set<string>();
  let matchedMajor = false;
  let matchedMinor = false;

  const subjects = all.filter((row) => {
    if (row.bmsRole && row.bmsArea) {
      if (!bmsChoice || bmsChoice.majorArea === bmsChoice.minorArea) return false;
      if (row.bmsRole === 'Major' && row.bmsArea === bmsChoice.majorArea) {
        matchedMajor = true;
        return true;
      }
      if (row.bmsRole === 'Minor' && row.bmsArea === bmsChoice.minorArea) {
        matchedMinor = true;
        return true;
      }
      return false;
    }
    if (!row.electiveGroup) return true;
    const key = row.electiveGroup.toUpperCase();
    if (chosenByGroup.get(key) === row.subjectId) {
      matchedGroups.add(key);
      return true;
    }
    return false;
  });

  const missingElectiveGroups = [...groupLabels.entries()]
    .filter(([key]) => !matchedGroups.has(key))
    .map(([, label]) => label);

  if (hasBms) {
    if (!bmsChoice || bmsChoice.majorArea === bmsChoice.minorArea) {
      missingElectiveGroups.push('BMS Major / Minor');
    } else {
      if (bmsMajors.size > 0 && !matchedMajor) {
        missingElectiveGroups.push(`BMS Major (${bmsChoice.majorArea})`);
      }
      if (bmsMinors.size > 0 && !matchedMinor) {
        missingElectiveGroups.push(`BMS Minor (${bmsChoice.minorArea})`);
      }
    }
  }

  missingElectiveGroups.sort((a, b) => a.localeCompare(b));

  return { subjects, missingElectiveGroups };
}
