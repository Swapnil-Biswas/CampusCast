"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Trash2 } from "lucide-react";

// Deletes a research or internship post for good, after asking. Shown to its author and to admins; the database
// (row-level security) checks the same. On the post's own page it then goes back to the list.
export default function OpportunityDeleteButton({ id, title, published, noun, removeAction, goTo = null, compact = false }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");

  const run = () => {
    const name = title || `this ${noun}`;
    const ask = published
      ? `Delete "${name}" permanently?\n\nStudents will stop seeing it straight away. This cannot be undone.`
      : `Delete the draft "${name}"? This cannot be undone.`;
    if (!window.confirm(ask)) return;
    setErr("");
    start(async () => {
      const r = await removeAction(id);
      if (r?.error) { setErr(r.error); return; }
      if (goTo) router.push(goTo);
      router.refresh();
    });
  };

  const icon = pending ? <LoaderCircle size={15} className="spin" /> : <Trash2 size={15} />;
  return (
    <span className="opp-delete" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      {compact
        ? <button type="button" className="icon-btn" disabled={pending} onClick={run} aria-label={`Delete ${title || noun}`} title="Delete permanently">{icon}</button>
        : <button type="button" className="btn-s ghost" disabled={pending} onClick={run} style={{ color: "#b3381c" }}>{icon} Delete</button>}
      {err && <small role="alert" className="form-msg err">{err}</small>}
    </span>
  );
}
