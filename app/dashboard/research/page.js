import Link from "next/link";
import { CalendarClock, UserRound } from "lucide-react";
import { requireVerified } from "../../../lib/dash/ctx";
import { filterResearch, researchFields } from "../../../lib/research/rules";
import { daysLeft, fmtDay, isOpen } from "../../../lib/opportunities/core";
import OpportunityFilter from "../../../components/dashboard/OpportunityFilter";

export const metadata = { title: "Research" };
const one = (v) => (Array.isArray(v) ? v[0] : v) || "";

export default async function Research({ searchParams }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const field = one(sp.field);
  const state = ["open", "closed", "all"].includes(one(sp.state)) ? one(sp.state) : "open";
  const { supabase } = await requireVerified();
  const now = new Date();
  // Students only ever see published posts; the database also hides drafts from everyone but their author and admins.
  const [{ data, error }, { data: canPost }] = await Promise.all([
    supabase.from("research_posts").select("*").eq("status", "published").order("deadline", { ascending: true }),
    supabase.rpc("can_post_research"),
  ]);
  const all = data || [];
  const list = filterResearch(all, { q, field, state }, now);

  return (
    <>
      <div className="page-head">
        <div><h1>Research</h1><p>Research projects and openings from faculty. Read the details, then apply the way the mentor asks.</p></div>
        {canPost === true && <Link className="btn" href="/dashboard/research/manage">My research posts</Link>}
      </div>
      {error && <p className="form-msg err">{error.message}</p>}
      <OpportunityFilter q={q} state={state} selects={[{ name: "field", label: "Field", value: field, any: "All fields", options: researchFields(all).map((f) => [f, f]) }]} />
      {!list.length ? (
        <div className="empty"><h2>No research openings here</h2><p>{state === "open" ? "New openings from faculty will appear here." : "Try another filter."}</p></div>
      ) : (
        <div className="feed">{list.map((p) => <ResearchCard key={p.id} p={p} now={now} />)}</div>
      )}
    </>
  );
}

function ResearchCard({ p, now }) {
  const open = isOpen(p.deadline, now);
  const left = daysLeft(p.deadline, now);
  const status = !open ? "Deadline passed" : left === 0 ? "Last day today" : `${left} day${left === 1 ? "" : "s"} left`;
  return (
    <article className={`notice opp-card${open ? "" : " over"}`} style={{ "--u": open ? "#7fb48a" : "#d9c8a8" }}>
      <div className="notice-top">
        {p.field && <span className="pill soft" style={{ "--c": "#8ec5d6" }}>{p.field}</span>}
        <span className="pill soft" style={{ "--c": open ? "#7fb48a" : "#d9c8a8" }}>{status}</span>
      </div>
      <h3 className="notice-title">{p.title}</h3>
      <ul className="hk-facts">
        {p.mentor_name && <li><UserRound size={16} /> <span>Mentor or lead: {p.mentor_name}</span></li>}
        <li><CalendarClock size={16} /> <span>Apply by {fmtDay(p.deadline)}</span></li>
      </ul>
      <details className="opp-details">
        <summary>Read the details and how to apply</summary>
        <h4>About the research</h4>
        <p className="opp-text">{p.description}</p>
        <h4>How to apply</h4>
        <p className="opp-text">{p.how_to_apply}</p>
        {p.link && <p><a className="link-btn" href={p.link} target="_blank" rel="noopener noreferrer">Open the link</a></p>}
      </details>
    </article>
  );
}
