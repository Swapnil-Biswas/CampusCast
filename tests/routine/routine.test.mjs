import { test } from "node:test";
import assert from "node:assert/strict";
import { classesOn, parseRoutineCsv, SECTIONS } from "../../lib/routine/routine.js";

const HEAD = "department,semester,section,day,start_time,end_time,subject_code,subject_name,room,teacher";

test("a valid routine parses into rows", () => {
  const csv = `${HEAD}\nAI & ML,3,A,Mon,09:00,10:00,AI301,Data Structures,B-201,Dr. Rao\nAI & ML,3,A,2,11:00,12:30,AI302,"Lab, Block 2",,`;
  const r = parseRoutineCsv(csv);
  assert.deepEqual(r.errors, []);
  assert.equal(r.rows.length, 2);
  assert.equal(r.rows[0].day, 1);
  assert.equal(r.rows[1].subject_name, "Lab, Block 2");
  assert.equal(r.rows[1].room, null);
});

test("a byte-order mark and blank lines are ignored", () => {
  const r = parseRoutineCsv(`\uFEFF${HEAD}\n\nAI & ML,3,b,thu,09:00,10:00,,Maths,,\n\n`);
  assert.deepEqual(r.errors, []);
  assert.equal(r.rows[0].section, "B");
  assert.equal(r.rows[0].day, 4);
});

test("bad rows are reported with their line number", () => {
  const csv = `${HEAD}\nAI & ML,3,Z,Mon,09:00,10:00,,Maths,,\nAI & ML,3,A,Sun,09:00,10:00,,Maths,,\nAI & ML,3,A,Mon,10:00,09:00,,Maths,,\nAI & ML,3,A,Mon,9am,10:00,,Maths,,\nAI & ML,9,A,Mon,09:00,10:00,,Maths,,\nAI & ML,3,A,Mon,09:00,10:00,,,,`;
  const r = parseRoutineCsv(csv);
  assert.equal(r.rows.length, 0);
  assert.equal(r.errors.length, 6);
  assert.match(r.errors[0], /Line 2: section/);
  assert.match(r.errors[1], /Line 3: day/);
  assert.match(r.errors[2], /end time/);
  assert.match(r.errors[3], /Line 5: times/);
  assert.match(r.errors[4], /Line 6: semester/);
  assert.match(r.errors[5], /Line 7: subject_name/);
});

test("a missing column is reported once", () => {
  const r = parseRoutineCsv("department,semester,section,day,start_time,subject_name\nAI & ML,3,A,Mon,09:00,Maths");
  assert.match(r.errors[0], /Missing: end_time/);
});

test("department and semester can come from the form instead of the file", () => {
  const r = parseRoutineCsv("section,day,start_time,end_time,subject_name\nA,Tue,08:00,09:00,Physics", { department: "AI & ML", semester: 3 });
  assert.deepEqual(r.errors, []);
  assert.equal(r.rows[0].department, "AI & ML");
  assert.equal(r.rows[0].semester, 3);
});

test("the section list is A to O", () => {
  assert.deepEqual(SECTIONS, "ABCDEFGHIJKLMNO".split(""));
});

test("sections G to O are accepted, P is not", () => {
  const head = "section,day,start_time,end_time,subject_name\n";
  assert.deepEqual(parseRoutineCsv(head + "O,Mon,08:30,09:25,OS", { department: "CSE", semester: 3 }).errors, []);
  assert.equal(parseRoutineCsv(head + "P,Mon,08:30,09:25,OS", { department: "CSE", semester: 3 }).errors.length, 1);
});

test("classesOn returns only that weekday, in time order", () => {
  const rows = [
    { day: 1, start_time: "11:00", subject_name: "Late" },
    { day: 2, start_time: "09:00", subject_name: "Tuesday" },
    { day: 1, start_time: "09:00", subject_name: "Early" },
  ];
  assert.deepEqual(classesOn(rows, 1).map((r) => r.subject_name), ["Early", "Late"]);
  assert.deepEqual(classesOn(rows, 3), []);
});
