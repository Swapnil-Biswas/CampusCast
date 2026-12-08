import Link from "next/link";
import { requireVerified } from "../../../lib/dash/ctx";
import { filterResearch, researchFields } from "../../../lib/research/rules";

import OpportunityReader from "../../../components/dashboard/OpportunityReader";
import OpportunityFilter from "../../../components/dashboard/OpportunityFilter";
import { OpportunityCard } from "../../../components/dashboard/OpportunityView";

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
        <div><h1>Research</h1><p>Research projects from faculty, and research programmes at IITs, IISc and company labs that an admin has checked. Read the details, then apply the way the page asks.</p></div>
        {canPost === true && <Link className="btn" href="/dashboard/research/manage">My research posts</Link>}
      </div>
      {canPost === true && <OpportunityReader />}
      {error && <p className="form-msg err">{error.message}</p>}
      <OpportunityFilter q={q} state={state} selects={[{ name: "field", label: "Field", value: field, any: "All fields", options: researchFields(all).map((f) => [f, f]) }]} />
      {!list.length ? (
        <div className="empty"><h2>No research openings here</h2><p>{state === "open" ? "New openings from faculty will appear here." : "Try another filter."}</p></div>
      ) : (
        <div className="feed">{list.map((p) => <OpportunityCard kind="research" key={p.id} p={p} now={now} href={`/dashboard/research/${p.id}`} />)}</div>
      )}
    </>
  );
}
