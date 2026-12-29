import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findBmsMajorMinorConflict,
  isBmsClass,
  validateBmsSubjectTag,
} from './bmsElectives';

test('isBmsClass recognizes BMS, B.M.S., and B.M.S ignoring capitals, dots, and spaces for FY, SY, and TY', () => {
  const bmsSpellings = [
    'BMS',
    'B.M.S.',
    'B.M.S',
    'bms',
    'b.m.s.',
    'b.m.s',
    'B M S',
    'B. M. S.',
    'FY BMS',
    'SY BMS',
    'TY BMS',
    'FY B.M.S.',
    'SY B.M.S.',
    'TY B.M.S.',
    'FY B.M.S',
    'SY B.M.S',
    'TY B.M.S',
    'fy b.m.s.',
    'sy  b. m. s.',
    'ty bms (A)',
    'TY B.M.S. - Div A',
    'TY B.M.S.(Div B)',
    'FYBMS',
    'SYB.M.S.',
    'TYB.M.S',
  ];

  for (const label of bmsSpellings) {
    assert.equal(isBmsClass({ name: label }), true, `expected name "${label}" to be recognized as BMS`);
    assert.equal(isBmsClass({ course: label }), true, `expected course "${label}" to be recognized as BMS`);
  }

  const nonBmsSpellings = [
    '',
    'DBMS',
    'FY DBMS',
    'BMSIT',
    'B.Sc. (Information Technology)',
    'FY B.Sc. IT',
    'SY B.Sc. CS',
    'TY B.Com.',
    'TY B.A.M.M.C.',
    'FY B.Com. A&F',
  ];

  for (const label of nonBmsSpellings) {
    assert.equal(isBmsClass({ name: label }), false, `expected name "${label}" NOT to be recognized as BMS`);
    assert.equal(isBmsClass({ course: label }), false, `expected course "${label}" NOT to be recognized as BMS`);
  }
});

test('validateBmsSubjectTag accepts Major/Minor tags for TY B.M.S. and related spellings', () => {
  for (const cls of [
    { name: 'TY B.M.S.', course: 'B.M.S.' },
    { name: 'SY B.M.S', course: 'b.m.s' },
    { name: 'FY b. m. s.', course: 'B M S' },
    { name: 'TY BMS', course: 'BMS' },
  ]) {
    assert.equal(validateBmsSubjectTag(cls, 'Major', 'Finance'), null);
    assert.equal(validateBmsSubjectTag(cls, 'Minor', 'Marketing'), null);
  }

  assert.equal(
    validateBmsSubjectTag({ name: 'TY B.Sc. IT', course: 'B.Sc. (Information Technology)' }, 'Major', 'Finance'),
    'BMS Major/Minor tags can only be set on BMS classes.'
  );
});

test('findBmsMajorMinorConflict detects conflicts for dotted BMS class names', () => {
  const conflict = findBmsMajorMinorConflict(
    { name: 'TY B.M.S.', course: 'B.M.S.' },
    [
      { subjectName: 'Corporate Finance', bmsRole: 'Major', bmsArea: 'Finance' },
      { subjectName: 'Financial Planning', bmsRole: 'Minor', bmsArea: 'Finance' },
    ]
  );
  assert.ok(conflict);
  assert.equal(conflict.area, 'Finance');
});
