import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACADEMIC_STREAMS,
  buildOfficialClassBlueprints,
  canonicalDepartmentName,
  DEPARTMENTS,
  isLevelAllowedForDepartment,
  isSameDepartment,
  resolveDepartment,
} from './departments';
import { buildTeacherImportWorkbook } from './teacherTemplate';
import { TEACHER_IMPORT_SHEET_NAME } from './teacherImport';

test('defines exactly 3 streams and 14 official SIES departments', () => {
  assert.deepEqual([...ACADEMIC_STREAMS], ['Commerce', 'Arts', 'Science']);
  assert.equal(DEPARTMENTS.length, 14);
  assert.equal(DEPARTMENTS.filter((d) => d.stream === 'Commerce').length, 7);
  assert.equal(DEPARTMENTS.filter((d) => d.stream === 'Arts').length, 1);
  assert.equal(DEPARTMENTS.filter((d) => d.stream === 'Science').length, 6);
});

test('enforces FY and SY only for B.Sc. (Artificial Intelligence)', () => {
  assert.equal(isLevelAllowedForDepartment('B.Sc. (Artificial Intelligence)', 'FY'), true);
  assert.equal(isLevelAllowedForDepartment('B.Sc. (Artificial Intelligence)', 'SY'), true);
  assert.equal(isLevelAllowedForDepartment('B.Sc. (Artificial Intelligence)', 'TY'), false);
  assert.equal(isLevelAllowedForDepartment('B.Sc. (Information Technology)', 'TY'), true);
});

test('includes Advertising & Journalism tracks for B.A.M.M.C.', () => {
  const bammc = resolveDepartment('BAMMC');
  assert.ok(bammc);
  assert.equal(bammc.name, 'B.A.M.M.C.');
  assert.deepEqual([...(bammc.tracks ?? [])], ['Advertising', 'Journalism']);
});

test('resolves department aliases consistently without splitting departments', () => {
  assert.equal(canonicalDepartmentName('BSc IT'), 'B.Sc. (Information Technology)');
  assert.equal(canonicalDepartmentName('information technology'), 'B.Sc. (Information Technology)');
  assert.equal(canonicalDepartmentName('BAF'), 'B.Com. (Accounting & Finance)');
  assert.equal(canonicalDepartmentName('b.com (accounting and finance)'), 'B.Com. (Accounting & Finance)');
  assert.equal(canonicalDepartmentName('BBI'), 'B.Com. (Banking & Insurance)');
  assert.equal(canonicalDepartmentName('BFM'), 'B.Com. (Financial Markets)');
  assert.equal(canonicalDepartmentName('BMS'), 'B.M.S.');
  assert.equal(canonicalDepartmentName('B.A.M.M.C. Advertising'), 'B.A.M.M.C.');
  assert.equal(isSameDepartment('BSc CS', 'B.Sc. (Computer Science)'), true);
  assert.equal(isSameDepartment('BSc IT', 'B.Sc. (Computer Science)'), false);
});

test('generates 41 official class blueprints (13*3 + 1*2 for B.Sc. AI)', () => {
  const all = buildOfficialClassBlueprints();
  assert.equal(all.length, 41);
  const aiOnly = buildOfficialClassBlueprints('B.Sc. (Artificial Intelligence)');
  assert.equal(aiOnly.length, 2);
  assert.deepEqual(
    aiOnly.map((b) => b.level),
    ['FY', 'SY']
  );
});

test('builds a valid Excel workbook with all 14 departments or single locked department', () => {
  const fullWb = buildTeacherImportWorkbook();
  assert.ok(fullWb.getWorksheet(TEACHER_IMPORT_SHEET_NAME));
  const fullDeptWs = fullWb.getWorksheet('Departments')!;
  assert.ok(fullDeptWs);
  assert.ok(fullWb.getWorksheet('Instructions'));
  assert.equal(fullDeptWs.rowCount - 1, 14);

  const itWb = buildTeacherImportWorkbook('B.Sc. (Information Technology)');
  const itDeptWs = itWb.getWorksheet('Departments')!;
  assert.equal(itDeptWs.rowCount - 1, 1);
  assert.equal(itDeptWs.getCell(2, 2).value, 'B.Sc. (Information Technology)');
});
