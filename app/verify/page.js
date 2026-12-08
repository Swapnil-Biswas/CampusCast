import Link from "next/link";
import { redirect } from "next/navigation";
import { BadgeCheck, Clock } from "lucide-react";
import SiteNav from "../../components/SiteNav";
import VerifyForm from "../../components/verify/VerifyForm";
import { createClient, getUser } from "../../lib/supabase/server";
import { getProfile } from "../../lib/profile";
import { isCollegeEmail, parseStudentEmail } from "../../lib/college";
import { signOut } from "../auth/actions";

export const metadata = { title: "Verify your student ID · CampusCast" };

export default async function VerifyPage() {
  const supabase = await createClient();
  if (!supabase) redirect("/signin");
  const user = await getUser();
  if (!user) redirect("/signin");

  const [{ profile, setupMissing, unreachable }, collegeEmail] = await Promise.all([getProfile(supabase, user.id), isCollegeEmail(supabase, user.email)]);
  const status = profile?.status ?? "unverified";
  const detected = parseStudentEmail(user.email);
  // Faculty sign up without a year (dashboard-38); students always have one.
  const isFaculty = Boolean(profile && !profile.year);
  const facts = profile ? [profile.full_name, profile.usn, profile.branch, profile.year ? `Year ${profile.year}` : isFaculty ? "Faculty" : null].filter(Boolean).join(" · ") : "";

  let body;
  if (unreachable) {
    body = (
      <>
        <h1 className="display">Can&apos;t reach the <em>server</em>.</h1>
        <p className="form-msg err">CampusCast couldn&apos;t connect to its database just now. Check your internet connection and reload the page in a moment.</p>
      </>
    );
  } else if (!collegeEmail) {
    body = (
      <>
        <h1 className="display">Wrong <em>email</em>.</h1>
        <p className="auth-sub">
          {user.email} isn&apos;t a college email, so this account can&apos;t be verified.
          Sign out and create a new account with your college email.
        </p>
        <form action={signOut}><button className="btn btn-primary" type="submit">Sign out</button></form>
      </>
    );
  } else if (setupMissing) {
    body = (
      <>
        <h1 className="display">Almost <em>ready</em>.</h1>
        <p className="form-msg">Verification isn&apos;t set up in Supabase yet. Run supabase/setup.sql in the Supabase SQL Editor.</p>
      </>
    );
  } else if (status === "verified") {
    body = (
      <>
        <h1 className="display">You&apos;re <em>verified</em>.</h1>
        <p className="verify-badge"><BadgeCheck /> {facts}</p>
        <Link href="/dashboard" className="btn btn-primary">Open your dashboard</Link>
      </>
    );
  } else if (status === "pending") {
    body = (
      <>
        <h1 className="display">Under <em>review</em>.</h1>
        <p className="verify-badge"><Clock /> {facts}</p>
        <p className="auth-sub">
          {isFaculty ? "Thanks! An admin is checking your staff ID card." : "Thanks! An admin is checking your student ID card."} This usually takes a day.
          You can still look around in the meantime.
        </p>
        <Link href="/" className="btn btn-ghost">Back to home</Link>
      </>
    );
  } else {
    body = (
      <>
        <h1 className="display">Verify your <em>ID</em>.</h1>
        <p className="auth-sub">
          One last step. Tell us your branch and year and add a photo of your student ID card,
          so everyone on CampusCast is a real student.
        </p>
        {status === "rejected" && (
          <p className="form-msg">
            Your last submission wasn&apos;t approved{profile.review_note ? `: ${profile.review_note}` : "."} Please try again.
          </p>
        )}
        <VerifyForm
          detected={detected}
          defaults={{
            fullName: profile?.full_name || user.user_metadata?.full_name || "",
            branch: profile?.branch || detected?.branch || "",
            year: profile?.year || detected?.year || "",
          }}
        />
      </>
    );
  }

  return (
    <>
      <SiteNav />
      <main className="auth">
        <div className="container">
          <div className="auth-card verify-card">
            <p className="eyebrow">Step 2 of 2 · Student verification</p>
            {body}
          </div>
        </div>
      </main>
    </>
  );
}
