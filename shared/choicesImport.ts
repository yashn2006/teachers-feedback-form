export type ChoicesUploadFormat = 'group' | 'bms';

export const OE_ELECTIVE_EXPECTED_COLUMNS = ['rollNumber', 'groupName', 'subjectName'] as const;
export const BMS_EXPECTED_COLUMNS = ['rollNumber', 'major', 'minor'] as const;

export const CHOICES_EXPECTED_FORMATS_MESSAGE =
  'Column headings did not match either supported format. Expected OE/Elective: rollNumber, groupName, subjectName — or BMS: rollNumber, major, minor.';

export const CHOICES_AMBIGUOUS_FORMAT_MESSAGE =
  'This file contains headings for both formats. Upload separate files — OE/Elective: rollNumber, groupName, subjectName — or BMS: rollNumber, major, minor.';

const ROLL_HEADER_ALIASES = ['rollnumber', 'rollno', 'roll'] as const;
const GROUP_HEADER_ALIASES = ['groupname', 'electivegroup', 'choicegroup', 'group'] as const;
const SUBJECT_HEADER_ALIASES = ['subjectname', 'subject', 'subjectcode'] as const;
const MAJOR_HEADER_ALIASES = ['major', 'majorarea', 'bmsmajor'] as const;
const MINOR_HEADER_ALIASES = ['minor', 'minorarea', 'bmsminor'] as const;

/** Lowercases a heading and removes extra spaces and non-alphanumeric separators. */
export function normalizeChoiceHeaderKey(key: string): string {
  return String(key ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Detects whether spreadsheet headings belong to OE/Elective or BMS format. */
export function detectChoicesUploadFormat(
  rawHeaders: string[]
): { format: ChoicesUploadFormat; error: null } | { format: null; error: string } {
  const normalized = rawHeaders.map(normalizeChoiceHeaderKey).filter(Boolean);
  const hasRoll = normalized.some((h) => (ROLL_HEADER_ALIASES as readonly string[]).includes(h));
  const hasGroup = normalized.some((h) => (GROUP_HEADER_ALIASES as readonly string[]).includes(h));
  const hasSubject = normalized.some((h) => (SUBJECT_HEADER_ALIASES as readonly string[]).includes(h));
  const hasMajor = normalized.some((h) => (MAJOR_HEADER_ALIASES as readonly string[]).includes(h));
  const hasMinor = normalized.some((h) => (MINOR_HEADER_ALIASES as readonly string[]).includes(h));

  const matchesGroup = hasRoll && hasGroup && hasSubject;
  const matchesBms = hasRoll && hasMajor && hasMinor;

  if (matchesGroup && matchesBms) {
    return { format: null, error: CHOICES_AMBIGUOUS_FORMAT_MESSAGE };
  }
  if (matchesBms) {
    return { format: 'bms', error: null };
  }
  if (matchesGroup) {
    return { format: 'group', error: null };
  }
  return { format: null, error: CHOICES_EXPECTED_FORMATS_MESSAGE };
}

export function pickChoiceCell(
  row: Record<string, unknown>,
  aliases: readonly string[]
): string {
  for (const [rawKey, value] of Object.entries(row)) {
    if (aliases.includes(normalizeChoiceHeaderKey(rawKey))) {
      return String(value ?? '').replace(/\s+/g, ' ').trim();
    }
  }
  return '';
}

export function extractGroupChoiceRow(row: Record<string, unknown>, rowNumber: number) {
  return {
    rowNumber,
    rollNumber: pickChoiceCell(row, ROLL_HEADER_ALIASES),
    groupName: pickChoiceCell(row, GROUP_HEADER_ALIASES),
    subjectName: pickChoiceCell(row, SUBJECT_HEADER_ALIASES),
  };
}

export function extractBmsChoiceRow(row: Record<string, unknown>, rowNumber: number) {
  return {
    rowNumber,
    rollNumber: pickChoiceCell(row, ROLL_HEADER_ALIASES),
    major: pickChoiceCell(row, MAJOR_HEADER_ALIASES),
    minor: pickChoiceCell(row, MINOR_HEADER_ALIASES),
  };
}
