import {
  AcademicClass,
  ActiveBmsOptions,
  ActiveElectiveGroup,
  AdminUser,
  AnalysisFilters,
  AnalysisReportPayload,
  BmsArea,
  BmsRole,
  BulkFormCommitPayload,
  BulkFormPreviewPayload,
  ClassLevel,
  DepartmentSummary,
  EvaluationForm,
  EvaluationQuestion,
  FeedbackDraft,
  FormStatus,
  GenerateQuestionsRequest,
  StaffSession,
  StaffTeacherAiReport,
  StudentBmsChoice,
  StudentBmsChoiceImportCommitPayload,
  StudentBmsChoiceImportPreviewPayload,
  StudentBmsChoiceImportRowInput,
  StudentChoiceImportCommitPayload,
  StudentChoiceImportPreviewPayload,
  StudentChoiceImportRowInput,
  StudentDashboardPayload,
  StudentImportRow,
  StudentPromotionCommitPayload,
  StudentPromotionPreviewPayload,
  StudentRecord,
  Subject,
  SubjectType,
  SubmittedFeedbackEntry,
  Teacher,
  TeacherAiReport,
  TeacherAiReportContent,
  TeacherAnalysisFilters,
  TeacherAnalysisListItem,
  TeacherImportCommitPayload,
  TeacherImportPreviewPayload,
  TeacherImportRowInput,
  TeacherReportPayload,
  TeacherWithLogin,
  TeachingMode,
  TeachingAssignment,
} from '../types';
import {
  isValidRollNumber,
  normalizeRollNumber,
  ROLL_NUMBER_ERROR_MESSAGE,
} from '../../shared/rollNumber';

export const API_ENDPOINTS = {
  studentLogin: '/api/auth/student/login',
  studentLogout: '/api/auth/student/logout',
  studentChangePassword: '/api/auth/student/change-password',
  studentDashboard: '/api/student/dashboard',
  studentSubmitFeedback: (formId: string) => `/api/student/feedback/${formId}/submit`,
  adminLogin: '/api/auth/admin/login',
  adminLogout: '/api/auth/admin/logout',
  staffSession: '/api/auth/admin/session',
  staffChangePassword: '/api/auth/admin/change-password',
  adminOverview: '/api/admin/overview',
  classes: '/api/admin/classes',
  classById: (id: string) => `/api/admin/classes/${id}`,
  subjects: '/api/admin/subjects',
  subjectById: (id: string) => `/api/admin/subjects/${id}`,
  teachers: '/api/admin/teachers',
  teachersBulkDelete: '/api/admin/teachers/bulk/delete',
  teachersImportPreview: '/api/admin/teachers/import/preview',
  teachersImport: '/api/admin/teachers/import',
  teacherById: (id: string) => `/api/admin/teachers/${id}`,
  teacherCreateLogin: (id: string) => `/api/admin/teachers/${id}/create-login`,
  teacherResetLoginPassword: (id: string) => `/api/admin/teachers/${id}/reset-login-password`,
  teacherLoginStatus: (id: string) => `/api/admin/teachers/${id}/login-status`,
  assignments: '/api/admin/assignments',
  assignmentById: (id: string) => `/api/admin/assignments/${id}`,
  students: '/api/admin/students',
  studentById: (id: string) => `/api/admin/students/${id}`,
  studentsImport: '/api/admin/students/import',
  studentsChoicesImportPreview: '/api/admin/students/choices/import/preview',
  studentsChoicesImport: '/api/admin/students/choices/import',
  studentsBmsChoicesImportPreview: '/api/admin/students/bms-choices/import/preview',
  studentsBmsChoicesImport: '/api/admin/students/bms-choices/import',
  studentsPromotePreview: '/api/admin/students/promote/preview',
  studentsPromote: '/api/admin/students/promote',
  studentChoices: (id: string) => `/api/admin/students/${id}/choices`,
  studentBmsChoice: (id: string) => `/api/admin/students/${id}/bms-choice`,
  studentResetPassword: (id: string) => `/api/admin/students/${id}/reset-password`,
  forms: '/api/admin/forms',
  formsBulkPreview: '/api/admin/forms/bulk/preview',
  formsBulk: '/api/admin/forms/bulk',
  formsBulkAction: '/api/admin/forms/bulk/action',
  formById: (id: string) => `/api/admin/forms/${encodeURIComponent(id)}`,
  formStatus: (id: string) => `/api/admin/forms/${id}/status`,
  aiGenerateQuestions: '/api/ai/generate-questions',
  analysis: '/api/admin/analysis',
  analysisFilters: '/api/admin/analysis/filters',
  analysisTeachers: '/api/admin/analysis/teachers',
  analysisTeacher: (id: string) => `/api/admin/analysis/teachers/${encodeURIComponent(id)}`,
  analysisTeacherAiReport: (id: string) => `/api/admin/analysis/teachers/${encodeURIComponent(id)}/ai-report`,
  releasedTeacherAiReport: '/api/teacher/ai-report',
  departments: '/api/admin/departments',
  departmentsInitialize: '/api/admin/departments/initialize',
  departmentHod: (departmentId: string) => `/api/admin/departments/${encodeURIComponent(departmentId)}/hod`,
  departmentHodResetPassword: (departmentId: string) => `/api/admin/departments/${encodeURIComponent(departmentId)}/hod/reset-password`,
  departmentHodStatus: (departmentId: string) => `/api/admin/departments/${encodeURIComponent(departmentId)}/hod/status`,
  teacherTemplate: '/api/admin/teachers/import/template',
  studentTemplate: '/api/admin/students/import/template',
  choicesTemplate: '/api/admin/students/choices/import/template',
  bmsChoicesTemplate: '/api/admin/students/bms-choices/import/template',
  formsCollegeWideStatus: '/api/admin/forms/college-wide/status',
  formsCollegeWideLaunch: '/api/admin/forms/college-wide/launch',
  formsCampaignUpdate: '/api/admin/forms/campaign/update',
  commentById: (id: string) => `/api/admin/comments/${encodeURIComponent(id)}`,
} as const;

export interface ImportedStudentCredential {
  rollNumber: string;
  name: string;
  className: string;
  semester: string;
  batch: string | null;
  attendancePercent: number;
  tempPassword: string;
  minAttendance: number | null;
}

export interface TeacherLoginCredentials {
  email: string;
  tempPassword: string;
}

// The login itself is an HttpOnly cookie that the server sets. These two keys only remember the
// signed-in person's profile so pages can show the name instantly. They hold no password or token.
const STUDENT_SESSION_KEY = 'sies_student_session_v1';
const ADMIN_SESSION_KEY = 'sies_admin_session_v1';
// Fallback session tokens stored only in sessionStorage (and memory) so sign-in keeps working
// inside embedded iframes where browsers block or strip third-party cookies.
const STUDENT_TOKEN_KEY = 'sies_student_token_v1';
const ADMIN_TOKEN_KEY = 'sies_admin_token_v1';

const memoryTokens: { student: string | null; admin: string | null } = {
  student: null,
  admin: null,
};

type SessionExpiredHandler = (loginPath: '/login' | '/admin/login') => void;
let sessionExpiredHandler: SessionExpiredHandler | null = null;

export function registerSessionExpiredHandler(handler: SessionExpiredHandler | null) {
  sessionExpiredHandler = handler;
}

function isStaffApiUrl(url: string): boolean {
  return (
    url.startsWith('/api/admin') ||
    url.startsWith('/api/ai') ||
    url.startsWith('/api/auth/admin/') ||
    url.startsWith('/api/teacher/')
  );
}

function getStoredToken(kind: 'student' | 'admin'): string | null {
  const key = kind === 'admin' ? ADMIN_TOKEN_KEY : STUDENT_TOKEN_KEY;
  try {
    return sessionStorage.getItem(key) ?? memoryTokens[kind];
  } catch {
    return memoryTokens[kind];
  }
}

function setStoredToken(kind: 'student' | 'admin', token: string | null) {
  memoryTokens[kind] = token;
  const key = kind === 'admin' ? ADMIN_TOKEN_KEY : STUDENT_TOKEN_KEY;
  try {
    if (!token) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, token);
  } catch {
    // Ignore storage access errors in restricted iframes; memory fallback stays active.
  }
}

export function getAuthHeadersForUrl(url: string): Record<string, string> {
  const token = getStoredToken(isStaffApiUrl(url) ? 'admin' : 'student');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function downloadAuthenticatedXlsx(url: string, fallbackFilename: string) {
  const res = await fetch(url, {
    cache: 'no-store',
    credentials: 'same-origin',
    headers: getAuthHeadersForUrl(url),
  });
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!res.ok || contentType.includes('text/html')) {
    const errBody = await res.json().catch(() => null);
    throw new Error(
      errBody?.error ?? 'Template file could not be downloaded from the server. Please try again.'
    );
  }
  const blob = await res.blob();
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] !== 0x50 || head[1] !== 0x4b) {
    throw new Error('Downloaded template is not a valid Excel (.xlsx) workbook.');
  }
  const disposition = res.headers.get('content-disposition') ?? '';
  const filenameMatch = disposition.match(/filename="([^"]+)"/i);
  const downloadName = filenameMatch?.[1] || fallbackFilename;
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = downloadName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string
  ) {
    super(message);
  }
}

function sendLogout(url: string) {
  // Best effort: asks the server to clear the login cookie.
  fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: getAuthHeadersForUrl(url),
  }).catch(() => undefined);
}

/** The server says the login has expired: forget the profile and go back to the right login page. */
function handleExpiredSession(url: string) {
  const staff = isStaffApiUrl(url);
  const loginPath: '/login' | '/admin/login' = staff ? '/admin/login' : '/login';
  if (staff) clearAdminSessionLocal();
  else clearStudentSessionLocal();
  if (typeof window !== 'undefined' && window.location.pathname !== loginPath) {
    if (sessionExpiredHandler) sessionExpiredHandler(loginPath);
    else window.location.assign(loginPath);
  }
}

function handlePasswordChangeRequired(url: string) {
  if (typeof window === 'undefined') return;
  if (isStaffApiUrl(url)) {
    const current = getAdminSession();
    const target = current?.role === 'teacher' ? '/teacher/change-password' : '/admin/change-password';
    if (current && !current.mustChangePassword) {
      setAdminSession({ ...current, mustChangePassword: true });
    }
    if (window.location.pathname !== target) {
      window.location.assign(target);
    }
  } else if (window.location.pathname !== '/login') {
    window.location.assign('/login');
  }
}

interface RequestOptions {
  silentAuth?: boolean;
}

async function request<T>(
  method: string,
  url: string,
  body?: unknown,
  options?: RequestOptions
): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const authToken = getStoredToken(isStaffApiUrl(url) ? 'admin' : 'student');
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0);
  }

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    // A wrong password on the login screens is also a 401, so only react to it elsewhere.
    const protectedRequest = !url.startsWith('/api/auth/')
      || url === API_ENDPOINTS.staffSession || url === API_ENDPOINTS.staffChangePassword;
    if (res.status === 401 && protectedRequest && !options?.silentAuth) {
      handleExpiredSession(url);
    }
    if (res.status === 403 && data?.code === 'PASSWORD_CHANGE_REQUIRED' && !options?.silentAuth) {
      handlePasswordChangeRequired(url);
    }
    throw new ApiError(data?.error ?? 'Something went wrong. Please try again.', res.status, data?.code);
  }
  return data as T;
}

// ---------------------------------------------------------------- session helpers

export function getStudentSession(): Omit<StudentRecord, 'password'> | null {
  try {
    const raw = localStorage.getItem(STUDENT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && typeof parsed.rollNumber === 'string'
      ? (parsed as Omit<StudentRecord, 'password'>)
      : null;
  } catch {
    return null;
  }
}

export function clearStudentSessionLocal() {
  setStoredToken('student', null);
  try {
    localStorage.removeItem(STUDENT_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function setStudentSession(student: Omit<StudentRecord, 'password'> | null) {
  if (!student) {
    clearStudentSessionLocal();
    sendLogout(API_ENDPOINTS.studentLogout);
  } else {
    try {
      localStorage.setItem(STUDENT_SESSION_KEY, JSON.stringify(student));
    } catch {
      // ignore
    }
  }
}

export function getAdminSession(): StaffSession | null {
  try {
    const raw = localStorage.getItem(ADMIN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && typeof parsed.email === 'string' && typeof parsed.role === 'string'
      ? (parsed as StaffSession)
      : null;
  } catch {
    return null;
  }
}

export function clearAdminSessionLocal() {
  setStoredToken('admin', null);
  try {
    localStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function setAdminSession(admin: StaffSession | null) {
  if (!admin) {
    clearAdminSessionLocal();
  } else {
    try {
      localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(admin));
    } catch {
      // ignore
    }
  }
}

// ---------------------------------------------------------------- draft autosave
// Half-finished answers are kept in this browser only, so a refresh does not lose them.

function getDraftKey(rollNumber: string, formId: string) {
  return `sies_eval_draft_${rollNumber}_${formId}`;
}

export function getFeedbackDraft(rollNumber: string, formId: string): FeedbackDraft | null {
  try {
    const raw = localStorage.getItem(getDraftKey(rollNumber, formId));
    return raw ? (JSON.parse(raw) as FeedbackDraft) : null;
  } catch {
    return null;
  }
}

export function saveFeedbackDraft(draft: FeedbackDraft) {
  try {
    localStorage.setItem(getDraftKey(draft.rollNumber, draft.formId), JSON.stringify(draft));
  } catch {
    // Ignore quota issues
  }
}

export function clearFeedbackDraft(rollNumber: string, formId: string) {
  localStorage.removeItem(getDraftKey(rollNumber, formId));
}

// ---------------------------------------------------------------- API

export const api = {
  // ---------------- STUDENT ----------------
  async studentLogin(rollNumber: string, password: string): Promise<{
    student: Omit<StudentRecord, 'password'>;
    mustChangePassword: boolean;
  }> {
    const normalizedRollNumber = normalizeRollNumber(rollNumber);
    if (!isValidRollNumber(normalizedRollNumber)) {
      throw new ApiError(ROLL_NUMBER_ERROR_MESSAGE, 400, 'INVALID_ROLL_NUMBER');
    }
    const res = await request<{
      student: Omit<StudentRecord, 'password'>;
      mustChangePassword: boolean;
      sessionToken?: string;
    }>(
      'POST',
      API_ENDPOINTS.studentLogin,
      { rollNumber: normalizedRollNumber, password }
    );
    if (res.sessionToken) setStoredToken('student', res.sessionToken);
    setStudentSession(res.student);
    return { student: res.student, mustChangePassword: res.mustChangePassword };
  },

  /** The server knows who is logged in from the cookie, so rollNumber is only kept for the old call shape. */
  async changeStudentPassword(
    _rollNumber: string,
    currentPassword: string,
    newPassword: string
  ): Promise<Omit<StudentRecord, 'password'>> {
    const res = await request<{ student: Omit<StudentRecord, 'password'>; sessionToken?: string }>(
      'POST',
      API_ENDPOINTS.studentChangePassword,
      { currentPassword, newPassword }
    );
    if (res.sessionToken) setStoredToken('student', res.sessionToken);
    setStudentSession(res.student);
    return res.student;
  },

  async getStudentDashboard(
    _rollNumber: string,
    options?: RequestOptions
  ): Promise<StudentDashboardPayload> {
    const payload = await request<StudentDashboardPayload>(
      'GET',
      API_ENDPOINTS.studentDashboard,
      undefined,
      options
    );
    setStudentSession(payload.student);
    return payload;
  },

  async submitStudentFeedback(
    rollNumber: string,
    formId: string,
    entries: SubmittedFeedbackEntry[]
  ): Promise<{ referenceId: string; submittedAt: string }> {
    const result = await request<{ referenceId: string; submittedAt: string }>(
      'POST',
      API_ENDPOINTS.studentSubmitFeedback(formId),
      { entries }
    );
    clearFeedbackDraft(rollNumber, formId);
    // Refresh the saved profile so it shows this form as submitted.
    await api.getStudentDashboard(rollNumber).catch(() => undefined);
    return result;
  },

  // ---------------- STAFF ----------------
  async adminLogin(email: string, password: string): Promise<StaffSession> {
    const raw = await request<StaffSession & { sessionToken?: string }>(
      'POST',
      API_ENDPOINTS.adminLogin,
      { email, password }
    );
    const { sessionToken, ...admin } = raw;
    if (sessionToken) setStoredToken('admin', sessionToken);
    setAdminSession(admin);
    return admin;
  },

  async staffLogout() {
    await request('POST', API_ENDPOINTS.adminLogout);
    clearAdminSessionLocal();
  },

  getStaffSession(options?: RequestOptions) {
    return request<StaffSession>('GET', API_ENDPOINTS.staffSession, undefined, options);
  },

  async changeStaffPassword(currentPassword: string, newPassword: string): Promise<StaffSession> {
    const raw = await request<StaffSession & { sessionToken?: string }>(
      'POST',
      API_ENDPOINTS.staffChangePassword,
      { currentPassword, newPassword }
    );
    const { sessionToken, ...session } = raw;
    if (sessionToken) setStoredToken('admin', sessionToken);
    setAdminSession(session);
    return session;
  },

  getAdminOverview() {
    return request<{
      totalClasses: number;
      totalTeachers: number;
      totalStudents: number;
      openFormsCount: number;
      overallResponseRate: number;
      recentForms: EvaluationForm[];
      departments?: DepartmentSummary[];
      scopedCourse?: string | null;
    }>('GET', API_ENDPOINTS.adminOverview);
  },

  getClassesAndSubjects() {
    return request<{ classes: AcademicClass[]; subjects: Subject[] }>('GET', API_ENDPOINTS.classes);
  },

  createClass(payload: Omit<AcademicClass, 'id'>) {
    return request<AcademicClass>('POST', API_ENDPOINTS.classes, payload);
  },

  async deleteClass(id: string): Promise<void> {
    await request('DELETE', API_ENDPOINTS.classById(id));
  },

  createSubject(
    payload: Omit<Subject, 'id' | 'subjectType' | 'electiveGroup' | 'bmsRole' | 'bmsArea'> & {
      subjectType?: SubjectType;
      electiveGroup?: string | null;
      bmsRole?: BmsRole | null;
      bmsArea?: BmsArea | null;
    }
  ) {
    return request<Subject>('POST', API_ENDPOINTS.subjects, payload);
  },

  updateSubject(
    id: string,
    payload: {
      subjectType: SubjectType;
      electiveGroup: string | null;
      bmsRole?: BmsRole | null;
      bmsArea?: BmsArea | null;
    }
  ) {
    return request<Subject>('PATCH', API_ENDPOINTS.subjectById(id), payload);
  },

  async deleteSubject(id: string): Promise<void> {
    await request('DELETE', API_ENDPOINTS.subjectById(id));
  },

  getTeachers(options?: { includeDirectory?: boolean }) {
    const url = options?.includeDirectory
      ? `${API_ENDPOINTS.teachers}?includeDirectory=1`
      : API_ENDPOINTS.teachers;
    return request<TeacherWithLogin[]>('GET', url);
  },

  upsertTeacher(teacher: Omit<Teacher, 'id'> & { id?: string }) {
    const { id, ...body } = teacher;
    return id
      ? request<Teacher>('PUT', API_ENDPOINTS.teacherById(id), body)
      : request<Teacher>('POST', API_ENDPOINTS.teachers, body);
  },

  previewTeacherImport(rows: TeacherImportRowInput[]) {
    return request<TeacherImportPreviewPayload>('POST', API_ENDPOINTS.teachersImportPreview, { rows });
  },

  commitTeacherImport(rows: TeacherImportRowInput[]) {
    return request<TeacherImportCommitPayload>('POST', API_ENDPOINTS.teachersImport, { rows });
  },

  createTeacherLogin(id: string, email: string) {
    return request<TeacherLoginCredentials>('POST', API_ENDPOINTS.teacherCreateLogin(id), { email });
  },

  resetTeacherLoginPassword(id: string) {
    return request<TeacherLoginCredentials>('POST', API_ENDPOINTS.teacherResetLoginPassword(id));
  },

  setTeacherLoginActive(id: string, active: boolean) {
    return request<{ active: boolean }>('PATCH', API_ENDPOINTS.teacherLoginStatus(id), { active });
  },

  getAssignments() {
    return request<{
      assignments: TeachingAssignment[];
      classes: AcademicClass[];
      subjects: Subject[];
      teachers: Teacher[];
    }>('GET', API_ENDPOINTS.assignments);
  },

  /**
   * By default the chosen teacher replaces the subject's current teacher.
   * Pass addAnother: true to give a subject a second teacher instead.
   */
  saveAssignment(payload: {
    classId: string;
    semester: string;
    subjectId: string;
    teacherId: string;
    academicYear: string;
    batch?: string | null;
    teachingMode?: TeachingMode;
    addAnother?: boolean;
    subjectType?: SubjectType;
    electiveGroup?: string | null;
  }) {
    return request<TeachingAssignment>('POST', API_ENDPOINTS.assignments, payload);
  },

  async deleteAssignment(id: string): Promise<void> {
    await request('DELETE', API_ENDPOINTS.assignmentById(id));
  },

  getStudents() {
    return request<{
      students: Array<Omit<StudentRecord, 'password'>>;
      classes: AcademicClass[];
      electiveGroups: ActiveElectiveGroup[];
      bmsOptions: ActiveBmsOptions[];
    }>('GET', API_ENDPOINTS.students);
  },

  createStudent(payload: {
    rollNumber: string;
    name: string;
    classId: string;
    semester: string;
    academicYear?: string;
    batch: string | null;
    attendancePercent?: number;
    choices: Array<{ electiveGroup: string; subjectId: string | null }>;
    bmsChoice?: StudentBmsChoice | null;
  }) {
    return request<{ student: Omit<StudentRecord, 'password'>; tempPassword: string }>(
      'POST',
      API_ENDPOINTS.students,
      payload
    );
  },

  updateStudent(
    studentId: string,
    payload: {
      name: string;
      batch: string | null;
      choices: Array<{ electiveGroup: string; subjectId: string | null }>;
      bmsChoice?: StudentBmsChoice | null;
    }
  ) {
    return request<Omit<StudentRecord, 'password'>>(
      'PUT',
      API_ENDPOINTS.studentById(studentId),
      payload
    );
  },

  previewStudentPromotion(payload: {
    promotionType: 'semester' | 'year';
    sourceClassId: string;
    sourceSemester: string;
    sourceAcademicYear?: string;
    targetClassId?: string;
    targetSemester?: string;
    targetAcademicYear?: string;
  }) {
    return request<StudentPromotionPreviewPayload>(
      'POST',
      API_ENDPOINTS.studentsPromotePreview,
      payload
    );
  },

  commitStudentPromotion(payload: {
    promotionType: 'semester' | 'year';
    sourceClassId: string;
    sourceSemester: string;
    sourceAcademicYear?: string;
    targetClassId?: string;
    targetSemester?: string;
    targetAcademicYear?: string;
    studentIds: string[];
    keepBatch?: boolean;
  }) {
    return request<StudentPromotionCommitPayload>(
      'POST',
      API_ENDPOINTS.studentsPromote,
      payload
    );
  },

  saveStudentChoices(
    studentId: string,
    choices: Array<{ electiveGroup: string; subjectId: string | null }>
  ) {
    return request<Omit<StudentRecord, 'password'>>(
      'PUT',
      API_ENDPOINTS.studentChoices(studentId),
      { choices }
    );
  },

  saveStudentBmsChoice(studentId: string, bmsChoice: StudentBmsChoice | null) {
    return request<Omit<StudentRecord, 'password'>>(
      'PUT',
      API_ENDPOINTS.studentBmsChoice(studentId),
      bmsChoice ? { majorArea: bmsChoice.majorArea, minorArea: bmsChoice.minorArea } : { majorArea: null, minorArea: null }
    );
  },

  importStudentsAttendance(rows: StudentImportRow[]) {
    return request<{
      importedCount: number;
      updatedCount: number;
      skipped: Array<{ rowNumber: number; errors: string[] }>;
      warnings: Array<{ rowNumber: number; rollNumber: string; message: string }>;
      credentials: ImportedStudentCredential[];
    }>('POST', API_ENDPOINTS.studentsImport, { rows: rows.filter((r) => r.valid) });
  },

  previewChoicesImport(rows: StudentChoiceImportRowInput[]) {
    return request<StudentChoiceImportPreviewPayload>(
      'POST',
      API_ENDPOINTS.studentsChoicesImportPreview,
      { rows }
    );
  },

  commitChoicesImport(rows: StudentChoiceImportRowInput[]) {
    return request<StudentChoiceImportCommitPayload>(
      'POST',
      API_ENDPOINTS.studentsChoicesImport,
      { rows }
    );
  },

  previewBmsChoicesImport(rows: StudentBmsChoiceImportRowInput[]) {
    return request<StudentBmsChoiceImportPreviewPayload>(
      'POST',
      API_ENDPOINTS.studentsBmsChoicesImportPreview,
      { rows }
    );
  },

  commitBmsChoicesImport(rows: StudentBmsChoiceImportRowInput[]) {
    return request<StudentBmsChoiceImportCommitPayload>(
      'POST',
      API_ENDPOINTS.studentsBmsChoicesImport,
      { rows }
    );
  },

  resetStudentPassword(id: string) {
    return request<{ rollNumber: string; name: string; tempPassword: string }>(
      'POST',
      API_ENDPOINTS.studentResetPassword(id)
    );
  },

  getForms() {
    return request<{
      forms: EvaluationForm[];
      classes: AcademicClass[];
      canManageForms?: boolean;
    }>('GET', API_ENDPOINTS.forms);
  },

  createOrUpdateForm(payload: {
    id?: string;
    title: string;
    classId: string;
    semester: string;
    academicYear: string;
    minAttendance: number;
    openDate: string;
    closeDate: string;
    status: FormStatus;
    questions: EvaluationQuestion[];
  }) {
    return request<EvaluationForm>('POST', API_ENDPOINTS.forms, payload);
  },

  previewBulkForms(payload: {
    titlePrefix?: string;
    academicYear: string;
    openDate: string;
    closeDate: string;
    status: FormStatus;
    questions: EvaluationQuestion[];
  }) {
    return request<BulkFormPreviewPayload>('POST', API_ENDPOINTS.formsBulkPreview, payload);
  },

  createBulkForms(payload: {
    titlePrefix?: string;
    academicYear: string;
    openDate: string;
    closeDate: string;
    status: FormStatus;
    questions: EvaluationQuestion[];
  }) {
    return request<BulkFormCommitPayload>('POST', API_ENDPOINTS.formsBulk, payload);
  },

  updateFormStatus(formId: string, status: FormStatus) {
    return request<EvaluationForm>('PATCH', API_ENDPOINTS.formStatus(formId), { status });
  },

  deleteTeacher(teacherId: string, options?: { force?: boolean }) {
    const query = options?.force ? '?force=true' : '';
    return request<{ ok: boolean; id: string; name?: string }>(
      'DELETE',
      `${API_ENDPOINTS.teachers}/${encodeURIComponent(teacherId)}${query}`
    );
  },

  bulkDeleteTeachers(teacherIds: string[], options?: { force?: boolean }) {
    return request<{
      deletedCount: number;
      skippedCount: number;
      skipped: Array<{ teacherId: string; name: string; reason: string }>;
    }>('POST', API_ENDPOINTS.teachersBulkDelete, {
      teacherIds,
      force: Boolean(options?.force),
    });
  },

  deleteForm(formId: string, options?: { force?: boolean }) {
    const query = options?.force ? '?force=true' : '';
    return request<{ ok: boolean; id: string }>('DELETE', `${API_ENDPOINTS.formById(formId)}${query}`);
  },

  bulkFormAction(
    formIds: string[],
    action: 'publish' | 'draft' | 'close' | 'delete',
    options?: { force?: boolean }
  ) {
    return request<{
      action: 'publish' | 'draft' | 'close' | 'delete';
      updatedCount: number;
      deletedCount: number;
      skippedCount: number;
      skipped: Array<{ formId: string; title: string; reason: string }>;
    }>('POST', API_ENDPOINTS.formsBulkAction, {
      formIds,
      action,
      force: Boolean(options?.force),
    });
  },

  async generateQuestionsWithAI(
    params: GenerateQuestionsRequest
  ): Promise<{ questions: EvaluationQuestion[]; source: 'gemini' | 'deepseek' | 'mock' }> {
    const data = await request<{ questions: EvaluationQuestion[]; source: string }>(
      'POST',
      API_ENDPOINTS.aiGenerateQuestions,
      params
    );
    return {
      questions: data.questions,
      source: data.source === 'gemini' || data.source === 'deepseek' ? data.source : 'mock',
    };
  },

  /** An HOD is limited to their own course by the server, whatever filters are sent. */
  getAnalysisReport(
    filters: AnalysisFilters,
    _adminUser: Omit<AdminUser, 'password'>
  ): Promise<AnalysisReportPayload> {
    return request<AnalysisReportPayload>('POST', API_ENDPOINTS.analysis, filters);
  },

  getTeacherAnalysisList(filters: TeacherAnalysisFilters) {
    const query = new URLSearchParams(filters);
    return request<TeacherAnalysisListItem[]>('GET', `${API_ENDPOINTS.analysisTeachers}?${query}`);
  },

  getTeacherReport(teacherId: string, filters: TeacherAnalysisFilters) {
    const query = new URLSearchParams(filters);
    return request<TeacherReportPayload>('GET', `${API_ENDPOINTS.analysisTeacher(teacherId)}?${query}`);
  },

  getTeacherAiReport(teacherId: string, filters: TeacherAnalysisFilters) {
    const query = new URLSearchParams(filters);
    return request<StaffTeacherAiReport | null>('GET', `${API_ENDPOINTS.analysisTeacherAiReport(teacherId)}?${query}`);
  },

  generateTeacherAiReport(teacherId: string, filters: TeacherAnalysisFilters, includeComments: boolean, updatedAt: string | null) {
    return request<StaffTeacherAiReport>('POST', API_ENDPOINTS.analysisTeacherAiReport(teacherId), {
      ...filters, includeComments, updatedAt,
    });
  },

  editTeacherAiReport(teacherId: string, filters: TeacherAnalysisFilters, content: TeacherAiReportContent, updatedAt: string) {
    return request<StaffTeacherAiReport>('PATCH', API_ENDPOINTS.analysisTeacherAiReport(teacherId), {
      ...filters, content, updatedAt,
    });
  },

  setTeacherAiReportStatus(teacherId: string, filters: TeacherAnalysisFilters, action: 'release' | 'unrelease', updatedAt: string) {
    return request<StaffTeacherAiReport>('POST', `${API_ENDPOINTS.analysisTeacherAiReport(teacherId)}/${action}`, {
      ...filters, updatedAt,
    });
  },

  getReleasedTeacherAiReport(filters: TeacherAnalysisFilters) {
    const latest = filters.academicYear === 'ALL' && filters.semester === 'ALL';
    const query = latest ? '' : `?${new URLSearchParams(filters)}`;
    return request<TeacherAiReport | null>('GET', `${API_ENDPOINTS.releasedTeacherAiReport}${query}`);
  },

  setCommentHidden(responseId: string, hidden: boolean) {
    return request<{ id: string; hidden: boolean }>('PATCH', API_ENDPOINTS.commentById(responseId), { hidden });
  },

  getFilterOptions() {
    return request<{ academicYears: string[]; courses: string[]; semesters: string[]; levels: ClassLevel[] }>(
      'GET',
      API_ENDPOINTS.analysisFilters
    );
  },

  getDepartments() {
    return request<{ departments: DepartmentSummary[] }>('GET', API_ENDPOINTS.departments);
  },

  initializeDepartments() {
    return request<{
      createdCount: number;
      existingCount: number;
      totalOfficialClasses: number;
      departments: DepartmentSummary[];
    }>('POST', API_ENDPOINTS.departmentsInitialize);
  },

  createDepartmentHod(
    departmentId: string,
    payload: { name: string; email: string; designation?: string }
  ) {
    return request<{
      hod: { id: string; email: string; name: string; designation: string; active: boolean };
      tempPassword: string;
    }>('POST', API_ENDPOINTS.departmentHod(departmentId), payload);
  },

  resetDepartmentHodPassword(departmentId: string) {
    return request<{ email: string; tempPassword: string }>(
      'POST',
      API_ENDPOINTS.departmentHodResetPassword(departmentId)
    );
  },

  setDepartmentHodStatus(departmentId: string, active: boolean) {
    return request<{ active: boolean }>(
      'PATCH',
      API_ENDPOINTS.departmentHodStatus(departmentId),
      { active }
    );
  },

  deleteDepartmentHod(departmentId: string) {
    return request<{ ok: boolean }>('DELETE', API_ENDPOINTS.departmentHod(departmentId));
  },

  setCollegeWideFormStatus(status: 'open' | 'closed', academicYear?: string) {
    return request<{
      status: 'open' | 'closed';
      updatedCount: number;
      skippedCount: number;
      totalForms: number;
    }>('POST', API_ENDPOINTS.formsCollegeWideStatus, {
      status,
      ...(academicYear ? { academicYear } : {}),
    });
  },

  launchCollegeWideForm(payload: {
    title: string;
    academicYear: string;
    semesterCycle: 'odd' | 'even' | 'all';
    minAttendance: number;
    openDate: string;
    closeDate: string;
    publishNow: boolean;
    questions: EvaluationQuestion[];
  }) {
    return request<{
      createdCount: number;
      updatedCount: number;
      openedCount: number;
      keptDraftNoTeachers: number;
      skippedWithFeedback: number;
    }>('POST', API_ENDPOINTS.formsCollegeWideLaunch, payload);
  },

  updateCampaignForms(payload: {
    formIds: string[];
    titlePrefix: string;
    minAttendance: number;
    openDate: string;
    closeDate: string;
    questions?: EvaluationQuestion[];
  }) {
    return request<{
      updatedCount: number;
      questionsUpdatedCount: number;
      questionsLockedCount: number;
      skippedWithFeedbackCount: number;
    }>('PATCH', API_ENDPOINTS.formsCampaignUpdate, payload);
  },
};
