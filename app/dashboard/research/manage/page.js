import Link from "next/link";
import OpportunityDeleteButton from "../../../../components/dashboard/OpportunityDeleteButton";
import OpportunityReader from "../../../../components/dashboard/OpportunityReader";
import { requireVerified } from "../../../../lib/dash/ctx";
import { KINDS } from "../../../../lib/opportunities/kinds";
import { fmtDay } from "../../../../lib/opportunities/core";
import { createResearchDraft, removeResearch } from "../actions";
import FoundResearch from "../../../../components/dashboard/FoundResearch";
import { researchTrust, SHOW_AT } from "../../../../lib/research/trust";
import { knownOrganisers } from "../../../../lib/research/known";

export const metadata = { title: "My research posts" };
const one = (v) => (Array.isArray(v) ? v[0] : v) || "";

export default async function ManageResearch({ searchParams }) {
  const sp = await searchParams;
  const { supabase, user, isAdmin } = await requireVerified();
  const { data: allowed } = await supabase.rpc("can_post_research");
  if (allowed !== true) {
    return (
      <>
        <div className="page-head"><div><h1>Post research</h1></div></div>
        <div className="empty"><h2>Research posting is for faculty</h2><p>{KINDS.research.denied}</p></div>
        <OpportunityReader />
      <p><Link className="link-btn" href="/dashboard/research">← Back to research</Link></p>
      </>
    );
  }
  const [{ data: mine, error }, finder] = await Promise.all([
    supabase.from("research_posts").select("id, title, status, deadline, updated_at").eq("author_id", user.id).order("updated_at", { ascending: false }),
    isAdmin ? loadFinder(supabase) : null,
  ]);

  return (
    <>
      <div className="page-head">
        <div><h1>Post research</h1><p>You write every field yourself. Nothing is filled in for you, and students see a post only after you publish it.</p></div>
        <form action={createResearchDraft}><button className="btn" type="submit">New research post</button></form>
      </div>
      <p><Link className="link-btn" href="/dashboard/research">← Back to research</Link></p>
      {one(sp.err) && <p className="form-msg err" role="alert">{one(sp.err)}</p>}
      {finder?.missing && <p className="form-msg err">The research finder needs supabase/dashboard-35-research-finder.sql to be run in Supabase.</p>}
      {finder && !finder.missing && <FoundResearch found={finder.found} hidden={finder.hidden} runs={finder.runs} pages={finder.pages} />}
      {error && <p className="form-msg err">{error.message}</p>}
      {!(mine || []).length ? (
        <div className="empty"><h2>No research posts yet</h2><p>Press “New research post” to start a draft.</p></div>
      ) : (
        <ul className="opp-list">
          {mine.map((p) => (
            <li key={p.id}>
              <Link href={`/dashboard/research/manage/${p.id}`}>{p.title || "Untitled draft"}</Link>{" "}
              <span className="pill soft" style={{ "--c": p.status === "published" ? "#7fb48a" : "#d9c8a8" }}>{p.status === "published" ? "Published" : "Draft"}</span>{" "}
              <span className="audience">{p.deadline ? `Apply by ${fmtDay(p.deadline)}` : "No deadline yet"}</span>
              <OpportunityDeleteButton compact id={p.id} title={p.title} published={p.status === "published"} noun="research post" removeAction={removeResearch} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

// The finder's drafts scoring 60 or above, its last searches and its page list (admins only). Before dashboard-35 is run,
// the columns and tables do not exist: the page says so instead of failing.
async function loadFinder(supabase) {
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const [{ data: found, error }, { data: runs }, { data: pages }, known] = await Promise.all([
    supabase.from("research_posts").select("*").eq("status", "draft").not("source", "is", null)
      .or(`deadline.is.null,deadline.gte.${today}`).order("found_at", { ascending: false }).limit(400),
    supabase.from("research_finder_runs").select("ran_at, trigger, found, added, report, seconds").order("ran_at", { ascending: false }).limit(5),
    supabase.from("research_finder_pages").select("id, name, organiser, url, also_url, keyword, kind").order("id"),
    knownOrganisers(supabase),
  ]);
  if (error) return { missing: true };
  const now = Date.now();
  const rows = (found || [])
    // No apply-by date: it is deleted 5 days after it was found (the daily search clears it), so it is not shown after that.
    .filter((p) => p.deadline || Date.parse(p.found_at) > now - 5 * 864e5)
    .map((p) => {
      const t = researchTrust(p, { known, nowMs: now });    // worked out again now: "how recent" and "known" change over time
      return { id: p.id, title: p.title, organiser: p.organiser, field: p.field, funding_note: p.funding_note, deadline: p.deadline,
        source: p.source, source_url: p.source_url, score: t.score, checks: t.checks, flags: t.flags,
        expires: new Date(Date.parse(p.found_at) + 5 * 864e5 + 5.5 * 3600e3).toISOString().slice(0, 10) };
    });
  // Only 60 and above are shown to admins; best score first, then the nearest apply-by date.
  const shown = rows.filter((r) => r.score >= SHOW_AT).sort((a, b) => b.score - a.score || String(a.deadline || "9").localeCompare(String(b.deadline || "9")));
  return { found: shown, hidden: rows.length - shown.length, runs: runs || [], pages: pages || [] };
}
