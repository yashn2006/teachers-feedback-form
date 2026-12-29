import { MIN_RESPONSES_TO_SHOW, publishCount } from '../shared/analysisPrivacy';
import { QUESTION_CATEGORIES, RATING_SCALE } from '../src/types';
import type { AnalysisComment, BmsArea, BmsRole, ClassLevel, RatingDistributionItem, SubjectType, TeacherAnalysisFilters, TeachingMode } from '../src/types';
import type { AdminSessionRow } from './auth';
import { db } from './db';
import { round1, round2 } from './queries';

export { MIN_RESPONSES_TO_SHOW, publishCount } from '../shared/analysisPrivacy';

type RatingCounts = [number, number, number, number, number];

interface QuestionStats {
  category: string;
  text: string;
  normalized_text: string;
  response_count: number;
  distribution: RatingCounts;
}

export interface AnalysisRow {
  assignment_id: string;
  form_id: string;
  teacher_id: string;
  teacher_name: string;
  department: string;
  class_id: string;
  class_name: string;
  level: ClassLevel;
  course: string;
  subject_code: string;
  subject_name: string;
  subject_type: SubjectType;
  elective_group: string | null;
  bms_role: BmsRole | null;
  bms_area: BmsArea | null;
  academic_year: string;
  semester: string;
  in_selected_period: boolean;
  batch: string | null;
  teaching_mode: TeachingMode;
  response_count: number;
  eligible_count: number | null;
  questions: QuestionStats[];
}

export interface ScoredRow extends AnalysisRow {
  average: number | null;
  distribution: RatingCounts;
  categories: Map<string, RatingCounts>;
  /** Unrounded mean of each eligible question's rating average within each category. */
  categoryMeans: Map<string, number>;
}

interface QuestionGroup {
  teacherId: string;
  category: string;
  text: string;
  responseCount: number;
  distribution: RatingCounts;
  classes: Map<string, string>;
}

/** Scope rows using only the authenticated staff record, regardless of report filters. */
export function rowFilter(user: AdminSessionRow) {
  const isTeacher = user.role === 'teacher';
  return {
    sql: isTeacher ? '($1::boolean or a.teacher_id = $2::uuid)' : '($1::boolean or c.course = $2::text)',
    params: [user.role === 'admin', isTeacher ? user.teacher_id : user.course],
  };
}

export const periodFilterSql = `($3 = 'ALL' or f.academic_year = $3) and ($4 = 'ALL' or f.semester = $4)`;

/** One row per assignment on a published form. Gather ratings only from rows with enough responses. */
export async function loadAnalysisRows(
  user: AdminSessionRow,
  filters: TeacherAnalysisFilters & { level?: string; course?: string },
  historyTeacherId: string | null = null
) {
  const scope = rowFilter(user);
  const { rows } = await db.query<AnalysisRow>(
    `select a.id as assignment_id, f.id as form_id, t.id as teacher_id, t.name as teacher_name, t.department,
            c.id as class_id, c.name as class_name, c.level, c.course,
            s.code as subject_code, s.name as subject_name, s.subject_type, s.elective_group,
            s.bms_role, s.bms_area,
            f.academic_year, f.semester, (${periodFilterSql}) as in_selected_period,
            a.batch, a.teaching_mode, participation.response_count,
            case when t.id = $7::uuid and participation.response_count >= $8 and (${periodFilterSql}) then (
              select count(*)::int from (
                select st.id as student_id
                  from students st
                 where st.class_id = c.id
                   and st.semester = f.semester
                   and coalesce(st.academic_year, f.academic_year) = f.academic_year
                   and st.attendance_percent >= f.min_attendance
                   and (a.batch is null or st.batch = a.batch)
                   and not exists (
                     select 1 from student_enrollments e
                      where e.student_id = st.id
                        and e.academic_year = f.academic_year
                        and e.class_id = c.id
                        and e.semester = f.semester
                        and e.status = 'promoted'
                   )
                union
                select e.student_id
                  from student_enrollments e
                 where e.academic_year = f.academic_year
                   and e.class_id = c.id
                   and e.semester = f.semester
                   and e.status = 'promoted'
                   and e.attendance_percent >= f.min_attendance
                   and (a.batch is null or e.batch = a.batch)
              ) elig
               where (
                 case
                   when s.bms_role = 'Major' then exists (
                     select 1 from student_bms_choices sbc
                      where sbc.student_id = elig.student_id
                        and sbc.class_id = c.id
                        and sbc.semester = f.semester
                        and sbc.major_area = s.bms_area
                   )
                   when s.bms_role = 'Minor' then exists (
                     select 1 from student_bms_choices sbc
                      where sbc.student_id = elig.student_id
                        and sbc.class_id = c.id
                        and sbc.semester = f.semester
                        and sbc.minor_area = s.bms_area
                   )
                   when s.elective_group is not null then exists (
                     select 1 from student_subject_choices ssc
                      where ssc.student_id = elig.student_id
                        and ssc.class_id = c.id
                        and ssc.semester = f.semester
                        and ssc.subject_id = s.id
                   )
                   else true
                 end
               )
            ) end as eligible_count,
            coalesce(ratings.questions, '[]'::json) as questions
       from forms f
       join classes c on c.id = f.class_id
       join subjects s on s.class_id = c.id and s.semester = f.semester
       join assignments a on a.subject_id = s.id and a.academic_year = f.academic_year
       join teachers t on t.id = a.teacher_id
       cross join lateral (
         select count(*)::int as response_count from responses r
          where r.form_id = f.id and r.assignment_id = a.id
       ) participation
       cross join lateral (
         select json_agg(question) as questions from (
           select q.category, lower(trimmed.text) as normalized_text, min(trimmed.text) as text,
                  count(distinct r.id)::int as response_count,
                  array[count(*) filter (where rr.score = 1), count(*) filter (where rr.score = 2),
                        count(*) filter (where rr.score = 3), count(*) filter (where rr.score = 4),
                        count(*) filter (where rr.score = 5)] as distribution
             from responses r
             join response_ratings rr on rr.response_id = r.id
             join form_questions q on q.id = rr.question_id and q.form_id = f.id
             cross join lateral (select regexp_replace(q.text, '^[[:space:]]+|[[:space:]]+$', '', 'g') as text) trimmed
            where r.form_id = f.id and r.assignment_id = a.id and participation.response_count >= $8
            group by q.category, lower(trimmed.text)
         ) question
       ) ratings
      where f.status <> 'draft' and ${scope.sql}
        and ((${periodFilterSql}) or a.teacher_id = $7::uuid)
        and ($5 = 'ALL' or c.level = $5) and ($6 = 'ALL' or c.course = $6)
      order by f.academic_year desc, f.semester, c.name, s.code, a.batch nulls first, t.name, a.id`,
    [...scope.params, filters.academicYear, filters.semester, filters.level ?? 'ALL',
      filters.course ?? 'ALL', historyTeacherId, MIN_RESPONSES_TO_SHOW]
  );
  return rows;
}

export const emptyRatings = (): RatingCounts => [0, 0, 0, 0, 0];

export function addRatings(total: RatingCounts, added: RatingCounts) {
  added.forEach((n, i) => { total[i] += n; });
}

export function averageRating(counts: RatingCounts) {
  const total = counts.reduce((sum, n) => sum + n, 0);
  const score = counts.reduce((sum, n, i) => sum + n * (i + 1), 0);
  return total > 0 ? score / total : null;
}

export function responseRate(responses: number | null, eligible: number | null) {
  return responses === null || eligible === null ? null : round1((responses / eligible) * 100);
}

export function ratingDistribution(counts: RatingCounts): RatingDistributionItem[] {
  const total = counts.reduce((sum, n) => sum + n, 0);
  return RATING_SCALE.map(({ value, label }) => {
    const count = publishCount(counts[value - 1]);
    return { rating: value, label, count, percent: count === null ? null : round1((count / total) * 100) };
  });
}

/** Unique class group key: class + semester + academic year. */
export function classGroupKey(row: Pick<AnalysisRow, 'class_id' | 'semester' | 'academic_year'>) {
  return JSON.stringify([row.class_id, row.semester, row.academic_year]);
}

/**
 * Computes each category average across visible rows using class-group averaging:
 * 1. Within each (class_id, semester, academic_year) group, average visible subjects' unrounded category means.
 * 2. Average those class-group scores (full precision — round only for display).
 */
export function categoryAveragesByClassGroup(rows: ScoredRow[]): Map<string, number> {
  const byCategoryAndGroup = new Map<string, Map<string, { sum: number; count: number }>>();
  for (const row of rows) {
    const groupKey = classGroupKey(row);
    for (const [category, mean] of row.categoryMeans) {
      if (!Number.isFinite(mean)) continue;
      const groups = byCategoryAndGroup.get(category) ?? new Map<string, { sum: number; count: number }>();
      const entry = groups.get(groupKey) ?? { sum: 0, count: 0 };
      entry.sum += mean;
      entry.count += 1;
      groups.set(groupKey, entry);
      byCategoryAndGroup.set(category, groups);
    }
  }
  const result = new Map<string, number>();
  for (const [category, groups] of byCategoryAndGroup) {
    let groupSum = 0;
    let groupCount = 0;
    for (const entry of groups.values()) {
      if (entry.count === 0) continue;
      groupSum += entry.sum / entry.count;
      groupCount += 1;
    }
    if (groupCount > 0) result.set(category, groupSum / groupCount);
  }
  return result;
}

/**
 * Computes the overall average across visible rows using class-group averaging:
 * 1. Within each (class_id, semester, academic_year) group, average visible subjects' unrounded scores.
 * 2. Average those class-group scores (full precision — round only for display).
 */
export function meanByClassGroup(rows: ScoredRow[]): number | null {
  const byGroup = new Map<string, { sum: number; count: number }>();
  for (const row of rows) {
    if (row.average === null || !Number.isFinite(row.average)) continue;
    const key = classGroupKey(row);
    const entry = byGroup.get(key) ?? { sum: 0, count: 0 };
    entry.sum += row.average;
    entry.count += 1;
    byGroup.set(key, entry);
  }
  let groupSum = 0;
  let groupCount = 0;
  for (const entry of byGroup.values()) {
    if (entry.count === 0) continue;
    groupSum += entry.sum / entry.count;
    groupCount += 1;
  }
  return groupCount > 0 ? groupSum / groupCount : null;
}

const STANDARD_CATEGORY_SET = new Set<string>(QUESTION_CATEGORIES);

/**
 * Sums the 4 standard unrounded category averages (/20) and rounds ONLY for display.
 * Never silently omits non-standard categories: if any category outside the 4 standard
 * categories is present, returns null and reports those category names.
 */
export function computeTotalMarks(unroundedCategories: Map<string, number>): {
  totalMarksOutOf20: number | null;
  nonStandardCategories: string[];
} {
  const nonStandardCategories = [...unroundedCategories.keys()]
    .filter((category) => !STANDARD_CATEGORY_SET.has(category))
    .sort((a, b) => a.localeCompare(b));
  if (nonStandardCategories.length > 0) {
    return { totalMarksOutOf20: null, nonStandardCategories };
  }
  let total = 0;
  for (const category of QUESTION_CATEGORIES) {
    const score = unroundedCategories.get(category);
    if (typeof score !== 'number' || !Number.isFinite(score)) {
      return { totalMarksOutOf20: null, nonStandardCategories: [] };
    }
    total += score;
  }
  return { totalMarksOutOf20: round2(total), nonStandardCategories: [] };
}

/** Apply question privacy before calculating any averages or distributions. */
export function scoreAnalysisRows(rows: AnalysisRow[]) {
  const visible = rows.filter((row) => row.response_count >= MIN_RESPONSES_TO_SHOW);
  const groups = new Map<string, QuestionGroup>();
  const questionKey = (row: AnalysisRow, q: QuestionStats) => JSON.stringify([row.teacher_id, q.category, q.normalized_text]);
  for (const row of visible) {
    for (const q of row.questions) {
      // Do not allow a sparse question (< 5 ratings inside one class) to enter via cross-class pooling.
      if (q.response_count < MIN_RESPONSES_TO_SHOW) continue;
      const key = questionKey(row, q);
      const group = groups.get(key) ?? {
        teacherId: row.teacher_id, category: q.category, text: q.text, responseCount: 0,
        distribution: emptyRatings(), classes: new Map<string, string>(),
      };
      group.responseCount += q.response_count;
      group.classes.set(row.class_id, row.class_name);
      addRatings(group.distribution, q.distribution);
      groups.set(key, group);
    }
  }

  const scoredRows: ScoredRow[] = visible.map((row) => {
    const distribution = emptyRatings();
    const categories = new Map<string, RatingCounts>();
    const categoryQuestionSums = new Map<string, { sum: number; count: number }>();
    let allQuestionSum = 0;
    let allQuestionCount = 0;
    for (const q of row.questions) {
      if (q.response_count < MIN_RESPONSES_TO_SHOW) continue;
      const group = groups.get(questionKey(row, q));
      if (!group || group.responseCount < MIN_RESPONSES_TO_SHOW) continue;
      const qAvg = averageRating(q.distribution);
      if (qAvg === null) continue;
      const category = categories.get(q.category) ?? emptyRatings();
      addRatings(category, q.distribution);
      categories.set(q.category, category);
      const catAcc = categoryQuestionSums.get(q.category) ?? { sum: 0, count: 0 };
      catAcc.sum += qAvg;
      catAcc.count += 1;
      categoryQuestionSums.set(q.category, catAcc);
      allQuestionSum += qAvg;
      allQuestionCount += 1;
      addRatings(distribution, q.distribution);
    }
    const categoryMeans = new Map<string, number>();
    for (const [category, acc] of categoryQuestionSums) {
      if (acc.count > 0) categoryMeans.set(category, acc.sum / acc.count);
    }
    return {
      ...row,
      distribution,
      categories,
      categoryMeans,
      average: allQuestionCount > 0 ? allQuestionSum / allQuestionCount : null,
    };
  });
  return {
    rows: scoredRows,
    questions: [...groups.values()].filter((group) => group.responseCount >= MIN_RESPONSES_TO_SHOW),
  };
}

/** Shuffle across all selected assignments. The result carries no assignment or form metadata. */
export async function loadAnalysisComments(rows: ScoredRow[], user: AdminSessionRow, limit: number | null = null) {
  const byTeacher: Record<string, AnalysisComment[]> = {};
  if (rows.length === 0) return byTeacher;

  const { rows: comments } = await db.query<{ teacher_id: string; text: string; id: string | null }>(
    `select selected.teacher_id, r.comment as text, case when $4::boolean then r.id end as id
       from unnest($1::uuid[], $2::uuid[], $3::uuid[]) as selected(assignment_id, form_id, teacher_id)
       join responses r on r.assignment_id = selected.assignment_id and r.form_id = selected.form_id
      where not r.comment_hidden and nullif(btrim(r.comment), '') is not null
      order by random()
      limit $5`,
    [rows.map((r) => r.assignment_id), rows.map((r) => r.form_id), rows.map((r) => r.teacher_id),
      user.role === 'admin', limit]
  );
  for (const { teacher_id, text, id } of comments) {
    (byTeacher[teacher_id] ??= []).push(id === null ? { text } : { id, text });
  }
  return byTeacher;
}
