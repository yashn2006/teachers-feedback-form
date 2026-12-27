import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import {
  buildBmsChoicesDropdownTemplateBuffer,
  buildChoicesDropdownTemplateBuffer,
  buildStudentDropdownTemplateBuffer,
  buildTeacherDropdownTemplateBuffer,
} from './excelTemplates';

function inspectSheet1Xml(buf: Buffer): string {
  const tmp = path.join(os.tmpdir(), `sies_tpl_${process.pid}_${Math.random()}.xlsx`);
  fs.writeFileSync(tmp, buf);
  try {
    return execSync(`unzip -p "${tmp}" xl/worksheets/sheet1.xml`).toString('utf8');
  } finally {
    fs.unlinkSync(tmp);
  }
}

test('teacher template emits clean single-range Excel dropdowns with no row-1 AutoFilter', async () => {
  const buf = await buildTeacherDropdownTemplateBuffer({
    departmentName: 'B.Sc. (Information Technology)',
    classNames: ['SY B.Sc. Information Technology'],
    subjectNames: ['Data Structures', 'Python Programming'],
    electiveGroups: ['IT Elective A'],
  });

  const xml = inspectSheet1Xml(buf);
  assert.equal(xml.includes('<autoFilter'), false, 'row 1 must not have AutoFilter arrows');
  assert.match(xml, /sqref="B2:B500"/);
  assert.match(xml, /sqref="C2:C500"/);
  assert.match(xml, /sqref="D2:D500"/);
  assert.equal(xml.includes('sqref="E2:E500"'), false, 'subjectName must stay free-text with no dropdown');
  assert.match(xml, /sqref="J2:J500"/);
  assert.equal(xml.includes('B10:B500'), false, 'must not contain overlapping ExcelJS sqref');
  assert.match(xml, /<formula1>Lists!\$A\$2:\$A\$2<\/formula1>/);
  assert.match(xml, /<dataValidation[^>]*errorStyle="stop"[^>]*sqref="B2:B500"|<dataValidation[^>]*sqref="B2:B500"[^>]*errorStyle="stop"/);
  assert.match(xml, /errorTitle="Invalid department"/);
  assert.match(xml, /showErrorMessage="1"/);
  assert.match(xml, /This template only allows &quot;B\.Sc\. \(Information Technology\)&quot;\./);
  assert.equal(xml.includes('&apos;'), false, 'formula1 must use clean unquoted Lists! reference');

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
  const lists = wb.getWorksheet('Lists')!;
  assert.equal(lists.state, 'visible');
  assert.equal(lists.getCell(2, 1).value, 'B.Sc. (Information Technology)');
  assert.equal(lists.getCell(3, 1).value, null, 'IT template must contain no other departments in Lists');

  const classes: string[] = [];
  for (let r = 2; r <= 100; r++) {
    const val = lists.getCell(r, 2).value;
    if (!val) break;
    classes.push(String(val));
  }
  assert.equal(classes.length, 41, 'IT template must keep all 41 canonical classes in className dropdown');
  assert.ok(classes.includes('FY B.Sc. IT'));
  assert.ok(classes.includes('SY B.Sc. IT'));
  assert.ok(classes.includes('TY B.Sc. IT'));
  assert.ok(classes.includes('FY B.Sc. CS'));

  const importWs = wb.getWorksheet('TeachersImport')!;
  assert.equal(importWs.getCell(1, 1).value, 'teacherName');
  assert.equal(importWs.getCell(1, 2).value, 'teacherDepartment');
  assert.equal(importWs.getCell(1, 5).value, 'subjectName');
});

test('all-departments teacher template lists strictly 41 unique canonical classes', async () => {
  const buf = await buildTeacherDropdownTemplateBuffer({
    classNames: ['FY BSC IT', 'FY B.Sc. Information Technology', 'TY BMS', 'FY B.Sc. (CS)'],
  });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
  const lists = wb.getWorksheet('Lists')!;
  const classes: string[] = [];
  for (let r = 2; r <= 100; r++) {
    const val = lists.getCell(r, 2).value;
    if (!val) break;
    classes.push(String(val));
  }
  assert.equal(classes.length, 41);
  assert.equal(classes.filter((c) => c.includes('B.Sc. IT')).length, 3);
  assert.ok(classes.includes('FY B.Sc. IT'));
  assert.ok(classes.includes('SY B.Sc. IT'));
  assert.ok(classes.includes('TY B.Sc. IT'));
  assert.equal(classes.includes('FY BSC IT'), false);
  assert.equal(classes.includes('FY B.Sc. Information Technology'), false);
  assert.equal(classes.filter((c) => c.includes('B.Sc. AI')).length, 2);
});

test('student template emits clean single-range dropdowns and attendance range with no AutoFilter', async () => {
  const buf = await buildStudentDropdownTemplateBuffer({
    departmentName: 'B.Sc. (Information Technology)',
    classNames: ['FY B.Sc. (IT)', 'FY BSC IT', 'SY B.Sc. Information Technology'],
    oeSubjects: ['Environmental Studies'],
    electiveSubjects: ['Cloud Computing'],
  });
  const xml = inspectSheet1Xml(buf);
  assert.equal(xml.includes('<autoFilter'), false);
  assert.match(xml, /sqref="C2:C500"/);
  assert.match(xml, /sqref="D2:D500"/);
  assert.match(xml, /sqref="E2:E500"/);
  assert.match(xml, /sqref="F2:F500"/);
  assert.match(xml, /sqref="G2:G500"/);
  assert.match(xml, /sqref="H2:H500"/);
  assert.equal(xml.includes('C10:C500'), false);
  assert.match(xml, /<formula1>Lists!\$A\$2:/);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ExcelJS.Buffer);
  const lists = wb.getWorksheet('Lists')!;
  assert.equal(lists.getCell(2, 1).value, 'FY B.Sc. IT');
  assert.equal(lists.getCell(3, 1).value, 'SY B.Sc. IT');
  assert.equal(lists.getCell(4, 1).value, 'TY B.Sc. IT');
  assert.equal(lists.getCell(5, 1).value, null);
});

test('OE/Elective and BMS choice templates emit clean single-range dropdowns with no AutoFilter', async () => {
  const oeBuf = await buildChoicesDropdownTemplateBuffer({
    rollNumbers: ['26IT001'],
    groupNames: ['OE-1'],
    subjectNames: ['Environmental Studies'],
  });
  const oeXml = inspectSheet1Xml(oeBuf);
  assert.equal(oeXml.includes('<autoFilter'), false);
  assert.match(oeXml, /sqref="A2:A500"/);
  assert.match(oeXml, /sqref="B2:B500"/);
  assert.match(oeXml, /sqref="C2:C500"/);
  assert.match(oeXml, /<formula1>Lists!\$C\$2:/);

  const bmsBuf = await buildBmsChoicesDropdownTemplateBuffer({ rollNumbers: ['26BMS001'] });
  const bmsXml = inspectSheet1Xml(bmsBuf);
  assert.equal(bmsXml.includes('<autoFilter'), false);
  assert.match(bmsXml, /sqref="B2:B500"/);
  assert.match(bmsXml, /sqref="C2:C500"/);
});
