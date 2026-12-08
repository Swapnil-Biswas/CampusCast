"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Trash2 } from "lucide-react";
import { deleteNotice } from "../../app/dashboard/admin/exams/actions";

// Deletes an exam notice for good, after asking. On the notice's own page it then goes back to the list.
export function confirmText(title, status) {
  const live = status === "published";
  return `Delete "${title}" permanently?\n\n${live ? "Students will stop seeing its exams straight away. " : ""}Its exams, file and history are removed too. This cannot be undone.`;
}

export default function ExamDeleteButton({ noticeId, title, status, goTo = null, compact = false, onError }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const run = async () => {
    if (!confirm(confirmText(title, status))) return;
    setBusy(true); setErr("");
    const res = await deleteNotice(noticeId);
    setBusy(false);
    if (res.error) { onError ? onError(res.error) : setErr(res.error); return; }
    if (goTo) router.push(goTo);
    router.refresh();
  };

  const icon = busy ? <LoaderCircle size={16} className="spin" /> : <Trash2 size={16} />;
  if (compact) return <button type="button" className="icon-btn" disabled={busy} onClick={run} aria-label={`Delete ${title}`} title="Delete permanently">{icon}</button>;
  return (
    <span className="exam-delete">
      <button type="button" className="btn-s" disabled={busy} onClick={run} style={{ color: "#b3381c" }}>{icon} Delete notice</button>
      {err && <small role="alert" className="form-msg err">{err}</small>}
    </span>
  );
}
