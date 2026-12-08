"use client";
import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, GraduationCap, MailCheck, Pencil, Presentation } from "lucide-react";
import { finishSignup, resendSignupCode, sendSignupCode } from "../../app/auth/actions";
import { BRANCHES, YEARS, parseStudentEmail } from "../../lib/college";
import { SECTIONS } from "../../lib/routine/routine";
import { checkIdPhoto, normalizePhone } from "../../lib/auth/signup";
import { IdPhoto } from "../verify/VerifyForm";

// Everything on one page: details, an ID card photo and a password, then the code from the email, then admin review.
// Students: branch, year and USN are read from a student email (25ug1bycs001@bmsit.in).
// Faculty: name, college email, department, mobile number and their staff ID card.
export default function SignUpForm({ defaultEmail = "", defaultKind = "student" }) {
  const form = useRef(null);
  const [kind, setKind] = useState(defaultKind === "faculty" ? "faculty" : "student");
  const [email, setEmail] = useState(defaultEmail);
  const [step, setStep] = useState("details");   // details -> code
  const [sentTo, setSentTo] = useState("");
  const [msg, setMsg] = useState({ error: "", ok: "" });
  const [pending, start] = useTransition();
  const faculty = kind === "faculty";
  const detected = useMemo(() => (faculty ? null : parseStudentEmail(email)), [email, faculty]);
  const locked = step === "code";

  const fail = (error) => setMsg({ error, ok: "" });
  const choose = (k) => {
    if (locked || k === kind) return;
    setKind(k);
    setMsg({ error: "", ok: "" });
    const url = new URL(window.location.href);
    if (k === "faculty") url.searchParams.set("as", "faculty"); else url.searchParams.delete("as");
    window.history.replaceState(null, "", url);
  };

  // Checks the browser can do before anything is sent, so mistakes show at once.
  const precheck = (fd) => {
    if (!form.current.reportValidity()) return false;
    if (!normalizePhone(fd.get("phone"))) { fail("Enter a 10-digit mobile number."); return false; }
    if (faculty && parseStudentEmail(fd.get("email"))) { fail("This is a student email. Choose “Student” above to sign up as a student."); return false; }
    const photoError = checkIdPhoto(fd.get("id_front"));
    if (photoError) { fail(photoError); return false; }
    return true;
  };

  const sendCode = () => {
    const fd = new FormData(form.current);
    if (!precheck(fd)) return;
    fd.delete("id_front");                       // the photo goes up once, with the code
    setMsg({ error: "", ok: "" });
    start(async () => {
      const r = await sendSignupCode(fd);
      if (r?.error) return fail(r.error);
      if (r.signedIn) return finish();          // email confirmation is off: no code needed
      setSentTo(r.email);
      setStep("code");
      setMsg({ error: "", ok: "" });
    });
  };

  const finish = () => {
    const fd = new FormData(form.current);
    // Disabled fields are not part of a form's data, so add them back.
    for (const el of form.current.querySelectorAll("[data-keep]")) fd.set(el.name, el.value);
    if (!precheck(fd)) return;
    setMsg({ error: "", ok: "" });
    start(async () => {
      const r = await finishSignup(fd);          // goes on to /verify when it works
      if (r?.error) fail(r.error);
    });
  };

  const resend = () => start(async () => {
    const r = await resendSignupCode(sentTo);
    setMsg(r.error ? { error: r.error, ok: "" } : { error: "", ok: r.ok });
  });

  const onSubmit = (e) => { e.preventDefault(); if (locked) finish(); else sendCode(); };

  return (
    <form ref={form} className="auth-form signup-form" onSubmit={onSubmit}>
      <div className="signup-kind" role="radiogroup" aria-label="I am signing up as">
        {[["student", "Student", GraduationCap], ["faculty", "Faculty", Presentation]].map(([k, label, Icon]) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "on" : ""}
            onClick={() => choose(k)} disabled={locked || pending}>
            <Icon size={18} /> {label}
          </button>
        ))}
      </div>
      <input type="hidden" name="kind" value={kind} />

      <fieldset className="signup-fields" disabled={pending}>
        <label className="field">
          <span>College email</span>
          <input name="email" type="email" autoComplete="email" required placeholder={faculty ? "name@bmsit.in" : "25ug1bycs001@bmsit.in"}
            value={email} onChange={(e) => setEmail(e.target.value.trim())} readOnly={locked} data-keep />
          {detected
            ? <small className="field-hint">From your email: USN {detected.usn} · {detected.branch || "branch"} · Year {Math.min(4, detected.year)}</small>
            : <small className="field-hint">Your @bmsit.in email. Personal emails like Gmail can&apos;t be used.</small>}
        </label>

        <label className="field">
          <span>{faculty ? "Full name" : "Full name (as on your ID card)"}</span>
          <input name="full_name" autoComplete="name" required minLength={2} placeholder={faculty ? "Dr. Anita Rao" : "Aditi Sharma"} readOnly={locked} />
        </label>

        <div className="field-row">
          {detected?.branch ? <input type="hidden" name="branch" value={detected.branch} /> : (
            <label className="field">
              <span>Department</span>
              <select key={kind} name="branch" required defaultValue="" disabled={locked} data-keep>
                <option value="" disabled>Choose…</option>
                {BRANCHES.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </label>
          )}
          {!faculty && !detected?.year && (
            <label className="field">
              <span>Year</span>
              <select name="year" required defaultValue="" disabled={locked} data-keep>
                <option value="" disabled>Choose…</option>
                {YEARS.map((y) => <option key={y} value={y}>Year {y}</option>)}
              </select>
            </label>
          )}
          {!faculty && (
            <label className="field">
              <span>Section</span>
              <select name="section" required defaultValue="" disabled={locked} data-keep>
                <option value="" disabled>Choose…</option>
                {SECTIONS.map((x) => <option key={x} value={x}>Section {x}</option>)}
              </select>
            </label>
          )}
        </div>

        <label className="field">
          <span>Mobile number</span>
          <span className="phone-input">
            <b>+91</b>
            <input name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" required placeholder="98765 43210"
              pattern="[0-9 ]{10,12}" maxLength={12} readOnly={locked} />
          </span>
          <small className="field-hint">Only CampusCast admins can see it.</small>
        </label>

        <div className="field">
          <span>{faculty ? "Staff ID card" : "Student ID card"}</span>
          <IdPhoto key={kind} name="id_front" label="Front" required />
          <small className="field-hint">A clear photo where your name, photo and college are readable. Only admins see it.</small>
        </div>

        <label className="field">
          <span>Password</span>
          <input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="At least 8 characters" readOnly={locked} />
        </label>
      </fieldset>

      {locked && (
        <div className="signup-code" role="group" aria-label="Email code">
          <p className="signup-code-head"><MailCheck size={18} /> We emailed a 6-digit code to <b>{sentTo}</b>. Check spam too.</p>
          <label className="field">
            <span>Code from the email</span>
            <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,12}" required autoFocus
              placeholder="123456" className="code-input" disabled={pending} />
          </label>
          <p className="signup-code-links">
            <button type="button" className="link-btn" onClick={resend} disabled={pending}>Send a new code</button>
            <button type="button" className="link-btn" onClick={() => { setStep("details"); setMsg({ error: "", ok: "" }); }} disabled={pending}><Pencil size={13} /> Change my details</button>
          </p>
        </div>
      )}

      {msg.error && <p className="form-msg" role="alert">{msg.error}</p>}
      {msg.ok && <p className="form-ok" role="status">{msg.ok}</p>}

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? (locked ? "Checking…" : "Sending code…") : locked ? "Verify and create account" : "Send verification code"}
        {!pending && <ArrowRight size={17} />}
      </button>
      <p className="field-hint" style={{ textAlign: "center" }}>
        After this, an admin checks your ID card, usually within a day.
      </p>

      <p className="auth-alt">Already have an account? <Link href="/signin">Sign in</Link></p>
    </form>
  );
}
