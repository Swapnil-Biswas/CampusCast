"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CircleCheck, CloudUpload, FileText, Image as ImageIcon, LoaderCircle, Plus, RotateCw, TriangleAlert, X } from "lucide-react";
import { browserClient } from "../../lib/supabase/client";
import { checkCircularDuplicate, createBlankCircular, registerCircularUpload, retryCircularExtraction } from "../../app/dashboard/department/manage/actions";
import { MAX_PDF_BYTES, STALE_PROCESSING_MS } from "../../lib/exams/constants";
import { fileKind, fmtSize, sha256Hex, uploadToStorage } from "./uploadHelpers";
import { DepartmentPicker } from "./CircularAudience";

const STEPS = [["uploading", "Upload"], ["saving", "Check file"], ["reading", "Read with AI"], ["done", "Ready to review"]];
const ORDER = { idle: -1, checking: 0, uploading: 0, saving: 1, reading: 2, done: 3, failed: 2 };
const NO_DEPT = "Choose the department this circular is for.";

// Upload a circular (PDF or photo): it is read by the AI into a DRAFT that the teacher reviews and publishes.
export default function CircularUploader({ userId, departments, isSuper, aiReady }) {
  const router = useRouter();
  const alive = useRef(true);
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [kind, setKind] = useState("pdf");
  const [preview, setPreview] = useState(null);
  const [aud, setAud] = useState({ depts: departments.length === 1 ? [departments[0].name] : [], allDepts: false });
  const [over, setOver] = useState(false);
  const [phase, setPhaseRaw] = useState("idle");
  const lastPhase = useRef("idle");
  const to = (p) => { if (p !== "failed") lastPhase.current = p; setPhaseRaw(p); };
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState("queued");
  const [error, setError] = useState("");
  const [retryable, setRetryable] = useState(true);
  const [dups, setDups] = useState([]);
  const [ids, setIds] = useState({ circularId: null, extractionId: null });
  const busy = ["checking", "uploading", "saving", "reading"].includes(phase);
  const chosen = aud.allDepts || aud.depts.length > 0;

  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const reset = () => {
    setFile(null); setPreview(null); to("idle"); setProgress(0); setError(""); setDups([]); setIds({ circularId: null, extractionId: null });
    if (inputRef.current) inputRef.current.value = "";
  };

  const pick = async (f) => {
    if (!f || busy) return;
    setError(""); setDups([]); to("idle");
    if (/\.hei[cf]$/i.test(f.name) || /hei[cf]/i.test(f.type)) return setError("HEIC photos are not supported. Save or share the photo as JPG or PNG and choose that.");
    if (f.size === 0) return setError("That file is empty.");
    if (f.size > MAX_PDF_BYTES) return setError(`That file is ${fmtSize(f.size)}. The limit is ${fmtSize(MAX_PDF_BYTES)}.`);
    const k = await fileKind(f);
    if (!k) return setError("Please choose a PDF, or a JPG, PNG or WebP photo of the circular. That file is none of those, even if its name says otherwise.");
    setKind(k); setFile(f); setPreview(URL.createObjectURL(f));
  };

  const watch = useCallback(async (id) => {
    to("reading"); setStage("queued");
    const stopAt = Date.now() + STALE_PROCESSING_MS + 30_000;
    while (alive.current && Date.now() < stopAt) {
      const { data } = await browserClient().from("circular_extractions").select("status, error, field_meta").eq("id", id).maybeSingle();
      if (!alive.current) return;
      if (data) {
        setStage(data.status);
        if (data.status === "completed") { to("done"); router.refresh(); return; }
        if (data.status === "failed") { setError(data.error || "The document could not be read."); setRetryable(data.field_meta?._failure?.retryable !== false); to("failed"); router.refresh(); return; }
      }
      await new Promise((r) => setTimeout(r, 2500));
    }
    if (alive.current) { setError("This is taking longer than expected."); setRetryable(true); to("failed"); }
  }, [router]);

  const startExtraction = async (id, circularId) => {
    setIds({ circularId, extractionId: id });
    const res = await fetch("/api/circulars/extract", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ extractionId: id }) });
    if (!res.ok && res.status !== 503) { const j = await res.json().catch(() => ({})); throw new Error(j.error || "Could not start reading the document."); }
    await watch(id);
  };

  const go = async (allowDuplicate = false) => {
    if (!file || busy) return;
    if (!chosen) return setError(NO_DEPT);
    setError(""); setProgress(0);
    try {
      to("checking");
      const sha = await sha256Hex(file);
      if (!allowDuplicate) {
        const { duplicates } = await checkCircularDuplicate(sha);
        if (duplicates?.length) { setDups(duplicates); to("idle"); return; }
      }
      to("uploading");
      const { data: { session } } = await browserClient().auth.getSession();
      if (!session) throw new Error("Your session has expired. Please sign in again.");
      const path = `${userId}/${crypto.randomUUID()}.${kind}`;
      await uploadToStorage(file, path, session.access_token, setProgress, "circular-files");
      to("saving");
      const reg = await registerCircularUpload({ path, filename: file.name, ...aud, allowDuplicate });
      if (reg.error) throw new Error(reg.error);
      router.refresh();
      await startExtraction(reg.extractionId, reg.circularId);
    } catch (e) {
      if (!alive.current) return;
      setError(e.message || "Something went wrong."); setRetryable(false); to("failed");
    }
  };

  const retry = async () => {
    if (!ids.extractionId) return reset();
    setError("");
    const r = await retryCircularExtraction(ids.extractionId);
    if (r.error) { setError(r.error); return; }
    try { await startExtraction(r.extractionId, ids.circularId); } catch (e) { setError(e.message); to("failed"); }
  };

  const blank = async () => {
    if (!chosen) return setError(NO_DEPT);
    setError("");
    const r = await createBlankCircular(aud);
    if (r.error) return setError(r.error);
    router.push(`/dashboard/department/manage/${r.circularId}`);
  };

  const step = ORDER[phase === "failed" ? lastPhase.current : phase];
  const picker = <DepartmentPicker departments={departments} isSuper={isSuper} depts={aud.depts} allDepts={aud.allDepts} onChange={(a) => { setAud(a); setError(""); }} />;

  return (
    <section className="exam-up" aria-label="Upload a circular">
      {!aiReady && (
        <p className="form-msg err" role="status">AI reading is not switched on for this server yet (<code>GEMINI_API_KEY</code> or <code>GROQ_API_KEY</code> is missing). You can still upload a circular and fill the details in by hand.</p>
      )}

      {!file && (
        <>
          <label
            className={`drop${over ? " over" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]); }}
          >
            <CloudUpload size={34} aria-hidden="true" />
            <b>Drop a circular here</b>
            <span>or <u>browse files</u> · PDF, or a JPG / PNG / WebP photo of it · up to {fmtSize(MAX_PDF_BYTES)}</span>
            <input ref={inputRef} type="file" accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          {picker}
          <div className="dz-actions">
            <button type="button" className="btn-s" onClick={blank}><Plus size={14} /> Or start with an empty form</button>
          </div>
        </>
      )}

      {file && (
        <div className="dz-card">
          <div className="dz-file">
            {kind === "pdf" ? <FileText size={28} aria-hidden="true" /> : <ImageIcon size={28} aria-hidden="true" />}
            <div><b>{file.name}</b><small>{fmtSize(file.size)} · {kind === "pdf" ? "PDF" : "Photo"}</small></div>
            {!busy && phase !== "done" && <button type="button" className="icon-btn" onClick={reset} aria-label="Remove this file"><X size={18} /></button>}
          </div>

          {phase === "idle" && (
            <>
              <details className="dz-preview" open>
                <summary>{kind === "pdf" ? "Preview the PDF" : "Preview the photo"}</summary>
                {preview && (kind === "pdf"
                  ? <object data={preview} type="application/pdf" aria-label="PDF preview"><a href={preview} target="_blank" rel="noopener noreferrer">Open the PDF in a new tab</a></object>
                  : <img src={preview} alt="The circular you chose" />)}
              </details>
              {picker}
              <p className="form-msg" role="note">The file is sent to an AI service to be read, and once you publish, everyone it is for can open the whole file. If it lists students&apos; names, USNs or marks, upload a copy without that list.</p>
              {dups.length > 0 && (
                <div className="form-msg err" role="alert">
                  <b>This exact file is already uploaded:</b>
                  <ul>{dups.map((d) => <li key={d.id}><Link href={`/dashboard/department/manage/${d.id}`}>{d.title}</Link> <small>({d.status})</small></li>)}</ul>
                  <button type="button" className="btn-s" onClick={() => { setDups([]); go(true); }}>Upload it again anyway</button>
                </div>
              )}
              <div className="dz-actions">
                <button type="button" className="btn" onClick={() => go(false)}>Upload and read the circular</button>
                <button type="button" className="btn-s ghost" onClick={reset}>Replace file</button>
              </div>
            </>
          )}

          {phase !== "idle" && (
            <>
              <ol className="steps" aria-label="Progress">
                {STEPS.map(([key, label], i) => (
                  <li key={key} className={i < step ? "done" : i === step ? (phase === "failed" ? "bad" : phase === "done" ? "done" : "now") : ""}>
                    <span>{i < step || phase === "done" ? <CircleCheck size={16} /> : i === step && phase === "failed" ? <TriangleAlert size={16} /> : i === step ? <LoaderCircle size={16} className="spin" /> : i + 1}</span>
                    {label}
                  </li>
                ))}
              </ol>
              {phase === "uploading" && <div className="progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${progress}%` }} /><small>{progress}%</small></div>}
              {phase === "checking" && <p className="inline-msg">Checking whether this file was uploaded before…</p>}
              {phase === "saving" && <p className="inline-msg">Checking the file and saving the draft…</p>}
              {phase === "reading" && <p className="inline-msg" role="status">{stage === "queued" ? "Waiting to start…" : "Reading the circular and picking out the subject, dates and instructions…"}</p>}

              {phase === "failed" && (
                <div className="form-msg err" role="alert">
                  <p><b>It did not work.</b> {error}</p>
                  <div className="dz-actions">
                    {ids.extractionId && retryable && <button type="button" className="btn-s clay" onClick={retry}><RotateCw size={16} /> Try again</button>}
                    {ids.circularId && <Link className="btn-s" href={`/dashboard/department/manage/${ids.circularId}`}>Fill the details in by hand</Link>}
                    <button type="button" className="btn-s" onClick={reset}>Choose another file</button>
                  </div>
                </div>
              )}

              {phase === "done" && (
                <div className="form-msg" role="status">
                  <p><b>Done. The circular was read and saved as a draft.</b> Students cannot see it yet: check the details, then publish. Anything the AI was unsure about is marked <b>Check</b>.</p>
                  <div className="dz-actions">
                    <Link className="btn" href={`/dashboard/department/manage/${ids.circularId}`}>Review and publish</Link>
                    <button type="button" className="btn-s" onClick={reset}>Upload another</button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {error && phase === "idle" && <p className="form-msg err" role="alert">{error}</p>}
    </section>
  );
}
