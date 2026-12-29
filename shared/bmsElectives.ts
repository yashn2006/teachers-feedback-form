export const BMS_AREAS = ['Finance', 'Marketing', 'HR', 'Operations'] as const;
export type BmsArea = (typeof BMS_AREAS)[number];

export const BMS_ROLES = ['Major', 'Minor'] as const;
export type BmsRole = (typeof BMS_ROLES)[number];

export interface StudentBmsChoice {
  majorArea: BmsArea;
  minorArea: BmsArea;
}

export interface BmsChoiceCandidate {
  electiveGroup?: string | null;
  subjectName: string;
  bmsRole?: BmsRole | null;
  bmsArea?: BmsArea | null;
}

export interface BmsMajorMinorConflict {
  area: BmsArea;
  majorLabel: string;
  minorLabel: string;
  message: string;
}

const BMS_CLASS_PATTERN =
  /(?:^|[^A-Za-z0-9])(?:(?:fy|sy|ty)[\s.]*)?b[\s.]*m[\s.]*s(?=$|[^A-Za-z0-9])/i;

const BMS_AREA_LOOKUP = new Map<string, BmsArea>([
  ['finance', 'Finance'],
  ['financial', 'Finance'],
  ['fin', 'Finance'],
  ['marketing', 'Marketing'],
  ['mkt', 'Marketing'],
  ['mktg', 'Marketing'],
  ['hr', 'HR'],
  ['human resource', 'HR'],
  ['human resources', 'HR'],
  ['operations', 'Operations'],
  ['operation', 'Operations'],
  ['ops', 'Operations'],
]);

const BMS_ROLE_LOOKUP = new Map<string, BmsRole>([
  ['major', 'Major'],
  ['minor', 'Minor'],
]);

const BMS_AREA_PATTERNS: Array<{ area: BmsArea; pattern: RegExp }> = [
  { area: 'Finance', pattern: /\bfinance\b|\bfinancial\b/i },
  { area: 'Marketing', pattern: /\bmarketing\b/i },
  { area: 'HR', pattern: /\bhr\b|\bhuman\s+resources?\b/i },
  { area: 'Operations', pattern: /\boperations?\b/i },
];

export function isBmsClass(cls: { course?: string | null; name?: string | null }): boolean {
  return BMS_CLASS_PATTERN.test(cls.course ?? '') || BMS_CLASS_PATTERN.test(cls.name ?? '');
}

export function normalizeBmsRole(value: string | null | undefined): BmsRole | null {
  const cleaned = String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!cleaned) return null;
  return BMS_ROLE_LOOKUP.get(cleaned) ?? null;
}

export function normalizeBmsArea(value: string | null | undefined): BmsArea | null {
  const cleaned = String(value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!cleaned) return null;
  return BMS_AREA_LOOKUP.get(cleaned) ?? null;
}

export function validateBmsSubjectTag(
  cls: { course?: string | null; name?: string | null },
  bmsRole: BmsRole | null,
  bmsArea: BmsArea | null
): string | null {
  if (bmsRole === null && bmsArea === null) return null;
  if (bmsRole === null || bmsArea === null) {
    return 'Select both Major/Minor and a specialization area (Finance, Marketing, HR, or Operations).';
  }
  if (!isBmsClass(cls)) {
    return 'BMS Major/Minor tags can only be set on BMS classes.';
  }
  return null;
}

export function detectBmsRole(electiveGroup: string | null | undefined): BmsRole | null {
  if (!electiveGroup) return null;
  const hasMajor = /\bmajor\b/i.test(electiveGroup);
  const hasMinor = /\bminor\b/i.test(electiveGroup);
  if (hasMajor && !hasMinor) return 'Major';
  if (hasMinor && !hasMajor) return 'Minor';
  return null;
}

export function detectBmsArea(subjectName: string | null | undefined): BmsArea | null {
  if (!subjectName) return null;
  for (const entry of BMS_AREA_PATTERNS) {
    if (entry.pattern.test(subjectName)) return entry.area;
  }
  return null;
}

/**
 * Checks whether a BMS student has the same specialization area as both Major and Minor.
 * Prefers explicit (bmsRole, bmsArea) tags when present, falling back to legacy group/name detection.
 */
export function findBmsMajorMinorConflict(
  cls: { course?: string | null; name?: string | null },
  choices: BmsChoiceCandidate[]
): BmsMajorMinorConflict | null {
  if (!isBmsClass(cls)) return null;

  const majors: Array<{ area: BmsArea; label: string }> = [];
  const minors: Array<{ area: BmsArea; label: string }> = [];

  for (const choice of choices) {
    const role = choice.bmsRole ?? detectBmsRole(choice.electiveGroup);
    if (!role) continue;
    const area = choice.bmsArea ?? detectBmsArea(choice.subjectName);
    if (!area) continue;
    if (role === 'Major') majors.push({ area, label: choice.subjectName });
    else minors.push({ area, label: choice.subjectName });
  }

  for (const major of majors) {
    const matchingMinor = minors.find((m) => m.area === major.area);
    if (matchingMinor) {
      return {
        area: major.area,
        majorLabel: major.label,
        minorLabel: matchingMinor.label,
        message: `BMS students cannot choose ${major.area} as both Major (${major.label}) and Minor (${matchingMinor.label}).`,
      };
    }
  }

  return null;
}

export function formatBmsSubjectRoleLabel(bmsRole: BmsRole | null | undefined): string | null {
  if (!bmsRole) return null;
  return `Elective · ${bmsRole}`;
}

export function formatBmsSubjectTag(bmsRole: BmsRole | null | undefined, bmsArea: BmsArea | null | undefined): string | null {
  if (!bmsRole || !bmsArea) return null;
  return `Elective · ${bmsRole}: ${bmsArea}`;
}
