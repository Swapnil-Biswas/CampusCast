"use client";
import { useState } from "react";
import { LoaderCircle, Save } from "lucide-react";
import { shortBranch } from "../../lib/dash/meta";
import { setCircularAccess } from "../../app/dashboard/department/manage/actions";

// One person: which departments they may post circulars for. A central admin edits this; the database refuses anyone else.
export default function CircularAccessRow({ person, departments }) {
  const [list, setList] = useState(person.circular_depts || []);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [dirty, setDirty] = useState(false);

  const flip = (name) => { setList((l) => (l.includes(name) ? l.filter((x) => x !== name) : [...l, name])); setDirty(true); setMsg(null); };
  const save = async () => {
    setBusy(true); setMsg(null);
    const r = await setCircularAccess({ userId: person.id, depts: list });
    setBusy(false);
    if (r.error) setMsg({ err: true, text: r.error }); else { setMsg({ text: "Saved" }); setDirty(false); }
  };

  return (
    <tr>
      <td><b>{person.full_name || "(no name)"}</b><small>{person.email}</small></td>
      <td>
        <fieldset className="acc-group" disabled={busy}>
          <legend>Posts circulars for</legend>
          <div className="chips">
            {departments.map((d) => (
              <button type="button" key={d.name} className={`chip${list.includes(d.name) ? " on" : ""}`} aria-pressed={list.includes(d.name)} aria-label={`Posts circulars for: ${d.name}`} onClick={() => flip(d.name)}>{shortBranch(d.name)}</button>
            ))}
          </div>
        </fieldset>
      </td>
      <td className="row-actions">
        <button type="button" className="btn-s" disabled={busy || !dirty} onClick={save}>{busy ? <LoaderCircle size={14} className="spin" /> : <Save size={14} />} Save</button>
        {msg && <small role={msg.err ? "alert" : "status"} style={msg.err ? { color: "var(--clay)" } : undefined}>{msg.text}</small>}
      </td>
    </tr>
  );
}
