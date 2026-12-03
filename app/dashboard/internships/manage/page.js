import Link from "next/link";
import OpportunityReader from "../../../../components/dashboard/OpportunityReader";
import { requireVerified } from "../../../../lib/dash/ctx";
import { KINDS } from "../../../../lib/opportunities/kinds";
import { fmtDay } from "../../../../lib/opportunities/core";
import { createInternshipDraft } from "../actions";

export const metadata = { title: "My internship posts" };
const one = (v) => (Array.isArray(v) ? v[0] : v) || "";

export default async function ManageInternships({ searchParams }) {
  const sp = await searchParams;
  const { supabase, user } = await requireVerified();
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
  const { data: mine, error } = await supabase.from("internships")
    .select("id, title, organiser, status, deadline, updated_at").eq("author_id", user.id).order("updated_at", { ascending: false });

  return (
    <>
      <div className="page-head">
        <div><h1>Post an internship</h1><p>You write every field yourself. Nothing is filled in for you, and students see a post only after you publish it.</p></div>
        <form action={createInternshipDraft}><button className="btn" type="submit">New internship</button></form>
      </div>
      <p><Link className="link-btn" href="/dashboard/internships">← Back to internships</Link></p>
      {one(sp.err) && <p className="form-msg err" role="alert">{one(sp.err)}</p>}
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
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
