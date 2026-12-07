// Class routine: the section list, the CSV format the department uploads, and "today's classes".
// Departments have different numbers of sections (AI & ML has A to F, CSE has A to O).
export const SECTIONS = "ABCDEFGHIJKLMNO".split("");
export const DAY_NAMES = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DAY_BY_NAME = { mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2, wed: 3, wednesday: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, fri: 5, friday: 5, sat: 6, saturday: 6 };
export const CSV_HEADER = ["department", "semester", "section", "day", "start_time", "end_time", "subject_code", "subject_name", "room", "teacher"];
// Department and semester can be left out of the file if the upload form supplies them.
const REQUIRED = ["section", "day", "start_time", "end_time", "subject_name"];
const MAX_ROWS = 2000;

const timeOk = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const minutes = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

// Splits one CSV line, honouring quoted fields ("Lab, Block 2").
function splitLine(line) {
  const out = []; let cur = ""; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === "\"" && line[i + 1] === "\"") { cur += "\""; i++; } else if (c === "\"") q = false; else cur += c; }
    else if (c === "\"") q = true;
    else if (c === ",") { out.push(cur.trim()); cur = ""; }
    else cur += c;
  }
  out.push(cur.trim());
  return out;
}

// Reads the routine CSV. Returns { rows, errors }. Nothing is saved unless there are no errors.
export function parseRoutineCsv(text, { department, semester } = {}) {
  const lines = String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const errors = [];
  if (!lines.length) return { rows: [], errors: ["The file is empty."] };
  const head = splitLine(lines[0]).map((h) => h.toLowerCase());
  const missing = REQUIRED.filter((h) => !head.includes(h));
  if (missing.length) return { rows: [], errors: [`The first line must include: ${REQUIRED.join(", ")}. Missing: ${missing.join(", ")}.`] };
  if (lines.length - 1 > MAX_ROWS) return { rows: [], errors: [`Up to ${MAX_ROWS} classes can be uploaded at once.`] };

  const rows = [];
  lines.slice(1).forEach((line, idx) => {
    const n = idx + 2;
    const cells = splitLine(line);
    const get = (name) => (head.includes(name) ? cells[head.indexOf(name)] ?? "" : "");
    const dep = (get("department") || department || "").trim();
    const sem = Number(get("semester") || semester);
    const section = get("section").toUpperCase();
    const dayRaw = get("day").toLowerCase();
    const day = /^[1-6]$/.test(dayRaw) ? Number(dayRaw) : DAY_BY_NAME[dayRaw];
    const start = get("start_time"), end = get("end_time");
    const subject = get("subject_name");
    if (!dep) return errors.push(`Line ${n}: department is missing.`);
    if (!(Number.isInteger(sem) && sem >= 1 && sem <= 8)) return errors.push(`Line ${n}: semester must be 1 to 8.`);
    if (!SECTIONS.includes(section)) return errors.push(`Line ${n}: section must be one of ${SECTIONS.join(", ")}.`);
    if (!day) return errors.push(`Line ${n}: day must be Mon to Sat (or 1 to 6).`);
    if (!timeOk(start) || !timeOk(end)) return errors.push(`Line ${n}: times must look like 09:00 and 17:30 (24-hour).`);
    if (minutes(end) <= minutes(start)) return errors.push(`Line ${n}: the end time must be after the start time.`);
    if (!subject) return errors.push(`Line ${n}: subject_name is missing.`);
    rows.push({ department: dep, semester: sem, section, day, start_time: start, end_time: end, subject_code: get("subject_code") || null, subject_name: subject, room: get("room") || null, teacher: get("teacher") || null });
  });
  return { rows, errors: errors.slice(0, 20) };
}

// The classes for one weekday, in time order. `day` is 1 (Monday) to 6 (Saturday); Sundays have none.
export function classesOn(rows, day) {
  return (rows || []).filter((r) => r.day === day).sort((a, b) => a.start_time.localeCompare(b.start_time));
}
