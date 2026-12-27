import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHOICES_AMBIGUOUS_FORMAT_MESSAGE,
  CHOICES_EXPECTED_FORMATS_MESSAGE,
  detectChoicesUploadFormat,
  extractBmsChoiceRow,
  extractGroupChoiceRow,
} from './choicesImport';

test('detects OE/Elective format ignoring case and extra spaces', () => {
  assert.deepEqual(
    detectChoicesUploadFormat(['  Roll  Number ', 'GROUP NAME', '  subjectname ']),
    { format: 'group', error: null }
  );
  const row = extractGroupChoiceRow(
    { '  Roll  Number ': '26CS001', 'GROUP NAME': ' OE-1 ', '  subjectname ': 'Data Ethics' },
    2
  );
  assert.deepEqual(row, {
    rowNumber: 2,
    rollNumber: '26CS001',
    groupName: 'OE-1',
    subjectName: 'Data Ethics',
  });
});

test('detects BMS format ignoring case and extra spaces', () => {
  assert.deepEqual(
    detectChoicesUploadFormat(['ROLLNUMBER', '  Major ', '  MiNoR  ']),
    { format: 'bms', error: null }
  );
  const row = extractBmsChoiceRow(
    { ROLLNUMBER: '26BMS001', '  Major ': ' Finance ', '  MiNoR  ': ' Marketing ' },
    2
  );
  assert.deepEqual(row, {
    rowNumber: 2,
    rollNumber: '26BMS001',
    major: 'Finance',
    minor: 'Marketing',
  });
});

test('returns expected columns message when headings match neither format', () => {
  assert.deepEqual(detectChoicesUploadFormat(['studentId', 'course', 'marks']), {
    format: null,
    error: CHOICES_EXPECTED_FORMATS_MESSAGE,
  });
  // Missing rollNumber must also reject with expected columns
  assert.deepEqual(detectChoicesUploadFormat(['major', 'minor']), {
    format: null,
    error: CHOICES_EXPECTED_FORMATS_MESSAGE,
  });
  assert.deepEqual(detectChoicesUploadFormat(['rollNumber', 'major']), {
    format: null,
    error: CHOICES_EXPECTED_FORMATS_MESSAGE,
  });
});

test('rejects ambiguous files that mix OE/Elective and BMS headings', () => {
  assert.deepEqual(
    detectChoicesUploadFormat(['rollNumber', 'groupName', 'subjectName', 'major', 'minor']),
    {
      format: null,
      error: CHOICES_AMBIGUOUS_FORMAT_MESSAGE,
    }
  );
});
