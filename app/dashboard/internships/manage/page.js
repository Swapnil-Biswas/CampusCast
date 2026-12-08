import Link from "next/link";
import OpportunityDeleteButton from "../../../../components/dashboard/OpportunityDeleteButton";
import OpportunityReader from "../../../../components/dashboard/OpportunityReader";
import { requireVerified } from "../../../../lib/dash/ctx";
import { KINDS } from "../../../../lib/opportunities/kinds";
import { fmtDay } from "../../../../lib/opportunities/core";
import { createInternshipDraft, removeInternship } from "../actions";
import FoundInternships from "../../../../components/dashboard/FoundInternships";
import { trustScore } from "../../../../lib/internships/trust";
import { knownCompanies } from "../../../../lib/internships/known";
import { branchesFor, inBengaluru, inIndia } from "../../../../lib/internships/finder";

export const metadata = { title: "My internship posts" };
const one = (v) => (Array.isArray(v) ? v[0] : v) || "";

export default async function ManageInternships({ searchParams }) {
  const sp = await searchParams;
  const { supabase, user, isAdmin } = await requireVerified();
  const { data: allowed } = await supabase.rpc("can_post_internships");
  if (allowed !== true) {
    return (
      <>
        <div className="page-head"><div><h1>Post an internship</h1></div></div>
        <div className="empty"><h2>Internship posting is for organisers</h2><p>{KINDS.internships.denied}</p></div>
        <OpportunityReader />
      <p><Link className="link-btn" href="/dashboard/internships">← Back to internships</Link></p>
      </>
    );
  }
  const [{ data: mine, error }, finder] = await Promise.all([
    supabase.from("internships").select("id, title, organiser, status, deadline, updated_at").eq("author_id", user.id).order("updated_at", { ascending: false }),
    isAdmin ? loadFinder(supabase) : null,
  ]);

  return (
    <>
      <div className="page-head">
        <div><h1>Post an internship</h1><p>You write every field yourself. Nothing is filled in for you, and students see a post only after you publish it.</p></div>
        <form action={createInternshipDraft}><button className="btn" type="submit">New internship</button></form>
      </div>
      <p><Link className="link-btn" href="/dashboard/internships">← Back to internships</Link></p>
      {one(sp.err) && <p className="form-msg err" role="alert">{one(sp.err)}</p>}
      {finder?.missing && <p className="form-msg err">The internship finder needs supabase/dashboard-34-internship-finder.sql to be run in Supabase.</p>}
      {finder && !finder.missing && <FoundInternships found={finder.found} runs={finder.runs} companies={finder.companies} />}
      {error && <p className="form-msg err">{error.message}</p>}
      {!(mine || []).length ? (
        <div className="empty"><h2>No internship posts yet</h2><p>Press “New internship” to start a draft.</p></div>
      ) : (
        <ul className="opp-list">
          {mine.map((p) => (
            <li key={p.id}>
              <Link href={`/dashboard/internships/manage/${p.id}`}>{p.title || "Untitled draft"}</Link>{" "}
              {p.organiser && <span className="audience">{p.organiser}</span>}{" "}
              <span className="pill soft" style={{ "--c": p.status === "published" ? "#7fb48a" : "#d9c8a8" }}>{p.status === "published" ? "Published" : "Draft"}</span>{" "}
              <span className="audience">{p.deadline ? `Apply by ${fmtDay(p.deadline)}` : "No deadline yet"}</span>
              <OpportunityDeleteButton compact id={p.id} title={p.title} published={p.status === "published"} noun="internship" removeAction={removeInternship} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// The finder's drafts, its last searches and its company list (admins only). Before dashboard-34 is run, the columns and
// tables do not exist: the page says so instead of failing.
async function loadFinder(supabase) {
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const [{ data: found, error }, { data: runs }, { data: companies }, known] = await Promise.all([
    supabase.from("internships").select("*").eq("status", "draft").not("source", "is", null)
      .or(`deadline.is.null,deadline.gte.${today}`).order("found_at", { ascending: false }).limit(600),
    supabase.from("internship_finder_runs").select("ran_at, trigger, found, added, report, seconds").order("ran_at", { ascending: false }).limit(5),
    supabase.from("internship_finder_companies").select("id, ats, slug, name, kind").order("name"),
    knownCompanies(supabase),
  ]);
  if (error) return { missing: true };
  const now = Date.now();
  const kindOf = Object.fromEntries((companies || []).map((c) => [`${c.ats}:${c.slug}`, c.kind]));
  const rank = { bengaluru: 0, india: 1, remote: 2 };
  const rows = (found || []).map((p) => {
    const t = trustScore(p, { known, nowMs: now });       // worked out again now: "how recent" and "known company" change over time
    return { id: p.id, title: p.title, organiser: p.organiser, work_mode: p.work_mode, location: p.location, duration: p.duration,
      stipend: p.stipend_amount === null ? null : Number(p.stipend_amount), deadline: p.deadline, source: p.source, source_url: p.source_url,
      score: t.score, level: t.level, checks: t.checks, flags: t.flags,
      // big tech / YC / startup / mid-sized, from the company list; Unstop listings are "unstop"
      kind: p.source === "unstop" ? "unstop" : kindOf[`${p.source}:${String(p.source_id).split(":")[0]}`] || "other",
      place: inBengaluru(p.location) ? "bengaluru" : inIndia(p.location) || p.source === "unstop" ? "india" : "remote",
      branches: branchesFor(p.title, p.description) };
  // Best score first; on the same score, Bengaluru, then the rest of India, then remote.
  }).sort((a, b) => b.score - a.score || rank[a.place] - rank[b.place] || String(a.deadline || "9").localeCompare(String(b.deadline || "9")));
  return { found: rows, runs: runs || [], companies: companies || [] };
}
