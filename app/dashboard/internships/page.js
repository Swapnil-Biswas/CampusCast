import Link from "next/link";
import { CalendarClock, Clock, MapPin, Wallet } from "lucide-react";
import { requireVerified } from "../../../lib/dash/ctx";
import { filterInternships, modeLabel, stipendLabel, WORK_MODES } from "../../../lib/internships/rules";
import { daysLeft, fmtDay, isOpen } from "../../../lib/opportunities/core";
import OpportunityFilter from "../../../components/dashboard/OpportunityFilter";

export const metadata = { title: "Internships" };
const one = (v) => (Array.isArray(v) ? v[0] : v) || "";
const PAY = [["paid", "Paid"], ["unpaid", "Unpaid"], ["unstated", "Stipend not stated"]];

export default async function Internships({ searchParams }) {
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 80);
  const mode = WORK_MODES.some(([v]) => v === one(sp.mode)) ? one(sp.mode) : "";
  const pay = PAY.some(([v]) => v === one(sp.pay)) ? one(sp.pay) : "";
  const state = ["open", "closed", "all"].includes(one(sp.state)) ? one(sp.state) : "open";
  const { supabase } = await requireVerified();
  const now = new Date();
  // Students only ever see published posts; the database also hides drafts from everyone but their author and admins.
  const [{ data, error }, { data: canPost }] = await Promise.all([
    supabase.from("internships").select("*").eq("status", "published").order("deadline", { ascending: true }),
    supabase.rpc("can_post_internships"),
  ]);
  const list = filterInternships(data || [], { q, mode, pay, state }, now);

  return (
    <>
      <div className="page-head">
        <div><h1>Internships</h1><p>Internships posted by verified organisers and the college. Check the stipend, duration and how to apply before you go ahead.</p></div>
        {canPost === true && <Link className="btn" href="/dashboard/internships/manage">My internship posts</Link>}
      </div>
      {error && <p className="form-msg err">{error.message}</p>}
      <OpportunityFilter q={q} state={state} selects={[
        { name: "mode", label: "Work mode", value: mode, any: "Any", options: WORK_MODES },
        { name: "pay", label: "Pay", value: pay, any: "Any", options: PAY },
      ]} />
      {!list.length ? (
        <div className="empty"><h2>No internships here</h2><p>{state === "open" ? "New internships will appear here as they are posted." : "Try another filter."}</p></div>
      ) : (
        <div className="feed">{list.map((p) => <InternshipCard key={p.id} p={p} now={now} />)}</div>
      )}
    </>
  );
}

function InternshipCard({ p, now }) {
  const open = isOpen(p.deadline, now);
  const left = daysLeft(p.deadline, now);
  const status = !open ? "Deadline passed" : left === 0 ? "Last day today" : `${left} day${left === 1 ? "" : "s"} left`;
  return (
    <article className={`notice opp-card${open ? "" : " over"}`} style={{ "--u": open ? "#8ec5d6" : "#d9c8a8" }}>
      <div className="notice-top">
        {p.organiser && <span className="pill soft" style={{ "--c": "#8ec5d6" }}>{p.organiser}</span>}
        <span className="pill soft" style={{ "--c": open ? "#7fb48a" : "#d9c8a8" }}>{status}</span>
      </div>
      <h3 className="notice-title">{p.title}</h3>
      <ul className="hk-facts">
        <li><Clock size={16} /> <span>{p.duration}</span></li>
        <li><MapPin size={16} /> <span>{p.work_mode === "remote" ? "Remote" : [modeLabel(p.work_mode), p.location].filter(Boolean).join(" · ")}</span></li>
        <li><Wallet size={16} /> <span>{stipendLabel(p)}</span></li>
        <li><CalendarClock size={16} /> <span>Apply by {fmtDay(p.deadline)}</span></li>
      </ul>
      <details className="opp-details">
        <summary>Read the details and how to apply</summary>
        <h4>What the intern will do</h4>
        <p className="opp-text">{p.description}</p>
        {p.eligibility && <><h4>Who can apply</h4><p className="opp-text">{p.eligibility}</p></>}
        <h4>How to apply</h4>
        <p className="opp-text">{p.how_to_apply}</p>
        {p.link && <p><a className="link-btn" href={p.link} target="_blank" rel="noopener noreferrer">Open the link</a></p>}
      </details>
    </article>
  );
}
