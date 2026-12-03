import Link from "next/link";
import OpportunityReader from "../../../../components/dashboard/OpportunityReader";
import { requireVerified } from "../../../../lib/dash/ctx";
import { KINDS } from "../../../../lib/opportunities/kinds";
import { fmtDay } from "../../../../lib/opportunities/core";
import { createResearchDraft } from "../actions";

export const metadata = { title: "My research posts" };
const one = (v) => (Array.isArray(v) ? v[0] : v) || "";

export default async function ManageResearch({ searchParams }) {
  const sp = await searchParams;
  const { supabase, user } = await requireVerified();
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
  const { data: mine, error } = await supabase.from("research_posts")
    .select("id, title, status, deadline, updated_at").eq("author_id", user.id).order("updated_at", { ascending: false });

  return (
    <>
      <div className="page-head">
        <div><h1>Post research</h1><p>You write every field yourself. Nothing is filled in for you, and students see a post only after you publish it.</p></div>
        <form action={createResearchDraft}><button className="btn" type="submit">New research post</button></form>
      </div>
      <p><Link className="link-btn" href="/dashboard/research">← Back to research</Link></p>
      {one(sp.err) && <p className="form-msg err" role="alert">{one(sp.err)}</p>}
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
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
