"use client";
import { useTransition, useState } from "react";
import { setMySection } from "../../app/dashboard/calendar/actions";
import { SECTIONS } from "../../lib/routine/routine";

// Lets a student choose or change their section, so the calendar shows their classes.
export default function SectionPicker({ current }) {
  const [value, setValue] = useState(current || "");
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  return (
    <form className="notice-actions" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await setMySection(value); setMsg(r.error || "Saved. Your classes are updated."); }); }}>
      <label className="field" style={{ margin: 0 }}>
        <span className="lab">{current ? "Your section" : "Choose your section to see your classes"}</span>
        <select value={value} onChange={(e) => setValue(e.target.value)} aria-label="Section">
          <option value="" disabled>Choose…</option>
          {SECTIONS.map((x) => <option key={x} value={x}>Section {x}</option>)}
        </select>
      </label>
      <button className="btn-s clay" disabled={pending || !value}>{current ? "Change" : "Save"}</button>
      {msg && <span className="inline-msg" role="status">{msg}</span>}
    </form>
  );
}
