"use client";
import { useState, useTransition } from "react";
import { BRANCHES } from "../../lib/college";
import { CSV_HEADER } from "../../lib/routine/routine";
import { importRoutine } from "../../app/dashboard/admin/routine/actions";

export default function RoutineUpload() {
  const [department, setDepartment] = useState(BRANCHES[0]);
  const [semester, setSemester] = useState("1");
  const [csv, setCsv] = useState("");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const pick = async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); };
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await importRoutine({ department, semester, csv }); setMsg(r.error || `Saved ${r.count} classes. Students see their own section.`); }); }}>
      <div className="field"><span className="lab">Department</span>
        <select value={department} onChange={(e) => setDepartment(e.target.value)}>{BRANCHES.map((b) => <option key={b} value={b}>{b}</option>)}</select></div>
      <div className="field"><span className="lab">Semester</span>
        <select value={semester} onChange={(e) => setSemester(e.target.value)}>{[1, 2, 3, 4, 5, 6, 7, 8].map((s) => <option key={s} value={s}>Semester {s}</option>)}</select></div>
      <div className="field"><label htmlFor="rt-file">CSV file <small>(optional, or paste below)</small></label>
        <input id="rt-file" type="file" accept=".csv,text/csv" onChange={pick} /></div>
      <div className="field"><label htmlFor="rt-csv">Routine CSV</label>
        <textarea id="rt-csv" value={csv} onChange={(e) => setCsv(e.target.value)} style={{ minHeight: 220, fontFamily: "var(--font-m)", fontSize: 13 }} placeholder={`${CSV_HEADER.join(",")}\nAI & ML,3,A,Mon,09:00,10:00,AI301,Data Structures,B-201,Dr. Rao`} /></div>
      <small>Columns: {CSV_HEADER.join(", ")}. Day is Mon to Sat. Times are 24-hour. Each upload replaces this department and semester&apos;s routine.</small>
      {msg && <p className={"form-msg" + (msg.startsWith("Saved") ? "" : " err")} role="status">{msg}</p>}
      <div className="notice-actions"><button className="btn" disabled={pending}>{pending ? "Saving…" : "Save routine"}</button></div>
    </form>
  );
}
