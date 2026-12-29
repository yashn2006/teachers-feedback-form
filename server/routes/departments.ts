import { randomInt } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import {
  buildOfficialClassBlueprints,
  DEPARTMENTS,
  getDepartmentById,
  isSameDepartment,
} from '../../shared/departments';
import { hashPassword, isHod, requireAdmin, requireDepartmentStaff } from '../auth';
import { db } from '../db';
import { asyncHandler, HttpError } from '../errors';
import { round1 } from '../queries';

export const departmentsRouter = Router();

const TEMP_PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
function generateTempPassword(length = 10) {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += TEMP_PASSWORD_ALPHABET[randomInt(TEMP_PASSWORD_ALPHABET.length)];
  }
  return out;
}

export interface DepartmentSummaryRow {
  id: string;
  name: string;
  shortName: string;
  stream: 'Commerce' | 'Arts' | 'Science';
  levels: string[];
  tracks: string[];
  classesCount: number;
  subjectsCount: number;
  teachersCount: number;
  assignmentsCount: number;
  studentsCount: number;
  openFormsCount: number;
  totalFormsCount: number;
  eligibleStudents: number;
  submittedStudents: number;
  responseRate: number;
  readiness: {
    hasClasses: boolean;
    hasTeachers: boolean;
    hasSubjects: boolean;
    hasStudents: boolean;
    hasOpenForm: boolean;
    completedSteps: number;
  };
  hod: {
    id: string;
    name: string;
    email: string;
    designation: string;
    active: boolean;
  } | null;
}

export async function loadDepartmentSummaries(filterCourse?: string | null): Promise<DepartmentSummaryRow[]> {
  const [classesRes, subjectsRes, teachersRes, assignmentsRes, studentsRes, formsRes, hodsRes] =
    await Promise.all([
      db.query<{ id: string; course: string; level: string }>(`select id, course, level from classes where active`),
      db.query<{ id: string; course: string }>(
        `select s.id, c.course from subjects s join classes c on c.id = s.class_id`
      ),
      db.query<{ id: string; department: string }>(`select id, department from teachers where active`),
      db.query<{ id: string; course: string; teacher_id: string }>(
        `select a.id, c.course, a.teacher_id
           from assignments a
           join subjects s on s.id = a.subject_id
           join classes c on c.id = s.class_id`
      ),
      db.query<{ id: string; course: string }>(
        `select st.id, c.course from students st join classes c on c.id = st.class_id`
      ),
      db.query<{
        id: string;
        course: string;
        status: string;
        eligible: number;
        submitted: number;
      }>(
        `select f.id, c.course, f.status,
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
                )::int as eligible,
                (select count(*) from submissions sub where sub.form_id = f.id)::int as submitted
           from forms f
           join classes c on c.id = f.class_id`
      ),
      db.query<{
        id: string;
        name: string;
        email: string;
        course: string;
        designation: string;
        active: boolean;
      }>(
        `select id, name, email, course, designation, active
           from admins
          where role = 'hod' and course is not null`
      ),
    ]);

  const targetDepts = filterCourse
    ? DEPARTMENTS.filter((d) => isSameDepartment(d.name, filterCourse))
    : [...DEPARTMENTS];

  return targetDepts.map((dept) => {
    const classesCount = classesRes.rows.filter((c) => isSameDepartment(c.course, dept.name)).length;
    const subjectsCount = subjectsRes.rows.filter((s) => isSameDepartment(s.course, dept.name)).length;
    const deptHomeTeacherIds = new Set(
      teachersRes.rows.filter((t) => isSameDepartment(t.department, dept.name)).map((t) => String(t.id))
    );
    const deptAssignments = assignmentsRes.rows.filter((a) => isSameDepartment(a.course, dept.name));
    const assignedTeacherIds = new Set(deptAssignments.map((a) => String(a.teacher_id)));
    const allTeacherIds = new Set([...deptHomeTeacherIds, ...assignedTeacherIds]);
    const studentsCount = studentsRes.rows.filter((s) => isSameDepartment(s.course, dept.name)).length;
    const deptForms = formsRes.rows.filter((f) => isSameDepartment(f.course, dept.name));
    const openFormsCount = deptForms.filter((f) => f.status === 'open').length;
    const eligibleStudents = deptForms
      .filter((f) => f.status !== 'draft')
      .reduce((n, f) => n + Number(f.eligible || 0), 0);
    const submittedStudents = deptForms
      .filter((f) => f.status !== 'draft')
      .reduce((n, f) => n + Number(f.submitted || 0), 0);
    const hodRow = hodsRes.rows.find((h) => isSameDepartment(h.course, dept.name)) ?? null;

    const hasClasses = classesCount > 0;
    const hasTeachers = allTeacherIds.size > 0;
    const hasSubjects = subjectsCount > 0;
    const hasStudents = studentsCount > 0;
    const hasOpenForm = openFormsCount > 0;
    const completedSteps = [hasClasses, hasTeachers, hasSubjects, hasStudents].filter(Boolean).length;

    return {
      id: dept.id,
      name: dept.name,
      shortName: dept.shortName,
      stream: dept.stream,
      levels: [...dept.levels],
      tracks: [...(dept.tracks ?? [])],
      classesCount,
      subjectsCount,
      teachersCount: allTeacherIds.size,
      assignmentsCount: deptAssignments.length,
      studentsCount,
      openFormsCount,
      totalFormsCount: deptForms.length,
      eligibleStudents,
      submittedStudents,
      responseRate: eligibleStudents > 0 ? round1((submittedStudents / eligibleStudents) * 100) : 0,
      readiness: {
        hasClasses,
        hasTeachers,
        hasSubjects,
        hasStudents,
        hasOpenForm,
        completedSteps,
      },
      hod: hodRow
        ? {
            id: hodRow.id,
            name: hodRow.name,
            email: hodRow.email,
            designation: hodRow.designation || 'Head of Department',
            active: Boolean(hodRow.active),
          }
        : null,
    };
  });
}

// GET /api/admin/departments — Admin sees all 14; HOD sees only their own department.
departmentsRouter.get(
  '/',
  requireDepartmentStaff,
  asyncHandler(async (req, res) => {
    const filterCourse = isHod(req.admin!) ? req.admin!.course : null;
    const departments = await loadDepartmentSummaries(filterCourse);
    res.json({ departments });
  })
);

// POST /api/admin/departments/initialize — Admin only. Idempotently creates official FY/SY/TY classes (FY/SY only for B.Sc. AI).
departmentsRouter.post(
  '/initialize',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const blueprints = buildOfficialClassBlueprints();
    const result = await db.tx(async (client) => {
      const existing = await client.query<{ id: string; name: string; course: string; level: string }>(
        `select id, name, course, level from classes`
      );
      const existingNames = new Set(existing.rows.map((r) => r.name.toLowerCase()));
      const existingCourseLevels = new Set(
        existing.rows.map((r) => `${r.course.toLowerCase()}\0${r.level}`)
      );

      let createdCount = 0;
      let existingCount = 0;
      for (const bp of blueprints) {
        const courseKey = `${bp.course.toLowerCase()}\0${bp.level}`;
        if (
          existingNames.has(bp.name.toLowerCase()) ||
          existingCourseLevels.has(courseKey) ||
          existing.rows.some((r) => isSameDepartment(r.course, bp.course) && r.level === bp.level)
        ) {
          existingCount += 1;
          continue;
        }
        await client.query(
          `insert into classes (name, level, course, division, semesters)
           values ($1, $2, $3, $4, $5)
           on conflict (name) do nothing`,
          [bp.name, bp.level, bp.course, bp.division, bp.semesters]
        );
        existingNames.add(bp.name.toLowerCase());
        existingCourseLevels.add(courseKey);
        createdCount += 1;
      }
      return { createdCount, existingCount, totalOfficialClasses: blueprints.length };
    });

    const departments = await loadDepartmentSummaries();
    res.status(201).json({ ...result, departments });
  })
);

const createHodSchema = z.object({
  name: z.string().trim().min(2, 'Enter the HOD name.').max(100),
  email: z.string().trim().email('Enter a valid email address.').max(200),
  designation: z.string().trim().min(2).max(100).default('Head of Department'),
});

// POST /api/admin/departments/:departmentId/hod — Admin only. Enforces strictly ONE HOD login per department.
departmentsRouter.post(
  '/:departmentId/hod',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const dept = getDepartmentById(req.params.departmentId);
    if (!dept) throw new HttpError(404, 'Department not found.');
    const body = createHodSchema.parse(req.body);

    const existingForDept = await db.query<{ id: string; course: string }>(
      `select id, course from admins where role = 'hod' and course is not null`
    );
    if (existingForDept.rows.some((row) => isSameDepartment(row.course, dept.name))) {
      throw new HttpError(
        409,
        `${dept.name} already has an HOD login. Reset its password or remove it before assigning a new HOD.`,
        'HOD_ALREADY_EXISTS'
      );
    }

    const tempPassword = generateTempPassword();
    const passwordHash = await hashPassword(tempPassword);
    try {
      const { rows } = await db.query<{
        id: string;
        email: string;
        name: string;
        designation: string;
        active: boolean;
      }>(
        `insert into admins (email, name, role, course, designation, password_hash, must_change_password, active)
         values (lower($1), $2, 'hod', $3, $4, $5, true, true)
         returning id, email, name, designation, active`,
        [body.email, body.name, dept.name, body.designation, passwordHash]
      );
      res.setHeader('Cache-Control', 'no-store');
      res.status(201).json({ hod: rows[0], tempPassword });
    } catch (err: any) {
      if (err?.code === '23505') {
        throw new HttpError(
          409,
          'That email is already in use, or this department already has an HOD login.',
          'DUPLICATE'
        );
      }
      throw err;
    }
  })
);

// POST /api/admin/departments/:departmentId/hod/reset-password — Admin only.
departmentsRouter.post(
  '/:departmentId/hod/reset-password',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const dept = getDepartmentById(req.params.departmentId);
    if (!dept) throw new HttpError(404, 'Department not found.');

    const existing = await db.query<{ id: string; course: string; email: string }>(
      `select id, course, email from admins where role = 'hod' and course is not null`
    );
    const match = existing.rows.find((row) => isSameDepartment(row.course, dept.name));
    if (!match) throw new HttpError(404, `No HOD login found for ${dept.name}.`);

    const tempPassword = generateTempPassword();
    await db.query(
      `update admins
          set password_hash = $2, must_change_password = true, session_version = session_version + 1
        where id = $1`,
      [match.id, await hashPassword(tempPassword)]
    );
    res.setHeader('Cache-Control', 'no-store');
    res.json({ email: match.email, tempPassword });
  })
);

const hodStatusSchema = z.object({ active: z.boolean() });

// PATCH /api/admin/departments/:departmentId/hod/status — Admin only.
departmentsRouter.patch(
  '/:departmentId/hod/status',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const dept = getDepartmentById(req.params.departmentId);
    if (!dept) throw new HttpError(404, 'Department not found.');
    const { active } = hodStatusSchema.parse(req.body);

    const existing = await db.query<{ id: string; course: string }>(
      `select id, course from admins where role = 'hod' and course is not null`
    );
    const match = existing.rows.find((row) => isSameDepartment(row.course, dept.name));
    if (!match) throw new HttpError(404, `No HOD login found for ${dept.name}.`);

    const { rows } = await db.query<{ active: boolean }>(
      `update admins
          set active = $2,
              session_version = session_version + case when active and not $2 then 1 else 0 end
        where id = $1
        returning active`,
      [match.id, active]
    );
    res.json(rows[0]);
  })
);

// DELETE /api/admin/departments/:departmentId/hod — Admin only (allows replacing the single HOD login).
departmentsRouter.delete(
  '/:departmentId/hod',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const dept = getDepartmentById(req.params.departmentId);
    if (!dept) throw new HttpError(404, 'Department not found.');

    const existing = await db.query<{ id: string; course: string }>(
      `select id, course from admins where role = 'hod' and course is not null`
    );
    const match = existing.rows.find((row) => isSameDepartment(row.course, dept.name));
    if (!match) throw new HttpError(404, `No HOD login found for ${dept.name}.`);

    await db.query(`delete from admins where id = $1 and role = 'hod'`, [match.id]);
    res.json({ ok: true });
  })
);
