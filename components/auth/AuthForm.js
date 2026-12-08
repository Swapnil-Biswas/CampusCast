"use client";
import { useActionState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { resendConfirmation, signIn } from "../../app/auth/actions";
import SignUpForm from "./SignUpForm";

// "Send a new confirmation link" for one address.
function Resend({ email }) {
  const [state, action, pending] = useActionState(resendConfirmation, null);
  return (
    <form action={action} className="auth-resend">
      <input type="hidden" name="email" value={email} />
      {state?.ok && <p className="form-ok" role="status">{state.ok}</p>}
      {state?.error && <p className="form-msg" role="alert">{state.error}</p>}
      <button type="submit" className="link-btn" disabled={pending}>{pending ? "Sending…" : "Send a new confirmation link"}</button>
    </form>
  );
}

export default function AuthForm({ mode, defaultEmail = "", notice = null }) {
  if (mode === "signup") return <SignUpForm defaultEmail={defaultEmail} />;
  return <SignInForm defaultEmail={defaultEmail} notice={notice} />;
}

function SignInForm({ defaultEmail, notice }) {
  const isSignUp = false;
  const [state, action, pending] = useActionState(signIn, null);

  if (state?.ok) {
    return (
      <div className="auth-done" role="status">
        <p className="thanks">Check your inbox</p>
        <p>{state.ok}</p>
        <Resend email={state.email} />
        <p className="auth-alt">Already confirmed, or signed up before? <Link href="/signin">Sign in</Link> or <Link href="/forgot-password">reset your password</Link>.</p>
      </div>
    );
  }

  const message = state?.error || (notice && !notice.ok ? notice.text : "");

  return (
    <>
    <form className="auth-form" action={action}>
      {notice?.ok && !state?.error && <p className="form-ok" role="status">{notice.text}</p>}
      {isSignUp && (
        <label className="field">
          <span>Full name</span>
          <input name="name" autoComplete="name" required defaultValue={state?.name ?? ""} placeholder="Aditi Sharma" />
        </label>
      )}
      <label className="field">
        <span>College email</span>
        <input name="email" type="email" autoComplete="email" required
          defaultValue={state?.email ?? defaultEmail} placeholder="college@bmsit.in" />
        {isSignUp && <small className="field-hint">Use your college email. Personal emails like Gmail aren&apos;t accepted.</small>}
      </label>
      <label className="field">
        <span>Password</span>
        <input name="password" type="password" required minLength={isSignUp ? 8 : undefined}
          autoComplete={isSignUp ? "new-password" : "current-password"}
          placeholder={isSignUp ? "At least 8 characters" : "Your password"} />
        {!isSignUp && <Link href="/forgot-password" className="forgot-link">Forgot password?</Link>}
      </label>

      {message && <p className="form-msg" role="alert">{message}</p>}

      <button className="btn btn-primary" type="submit" disabled={pending}>
        {pending ? "One moment…" : isSignUp ? "Create account" : "Sign in"}
        {!pending && <ArrowRight size={17} />}
      </button>

      <p className="auth-alt">
        {isSignUp ? "Already have an account? " : "New to CampusCast? "}
        <Link href={isSignUp ? "/signin" : "/signup"}>{isSignUp ? "Sign in" : "Create an account"}</Link>
      </p>
    </form>
    {state?.unconfirmed && <Resend key={state.email} email={state.email} />}
    </>
  );
}
