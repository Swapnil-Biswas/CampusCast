import Link from "next/link";
import { requireVerified } from "../../../lib/dash/ctx";
import { filterInternships, WORK_MODES } from "../../../lib/internships/rules";
import OpportunityReader from "../../../components/dashboard/OpportunityReader";
import OpportunityFilter from "../../../components/dashboard/OpportunityFilter";
import { OpportunityCard } from "../../../components/dashboard/OpportunityView";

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
        <div><h1>Internships</h1><p>Internships posted by verified organisers and the college, and ones found online that an admin has checked. Check the stipend, duration and how to apply before you go ahead.</p></div>
        {canPost === true && <Link className="btn" href="/dashboard/internships/manage">My internship posts</Link>}
      </div>
      {canPost === true && <OpportunityReader />}
      {error && <p className="form-msg err">{error.message}</p>}
      <OpportunityFilter q={q} state={state} selects={[
        { name: "mode", label: "Work mode", value: mode, any: "Any", options: WORK_MODES },
        { name: "pay", label: "Pay", value: pay, any: "Any", options: PAY },
      ]} />
      {!list.length ? (
        <div className="empty"><h2>No internships here</h2><p>{state === "open" ? "New internships will appear here as they are posted." : "Try another filter."}</p></div>
      ) : (
        <div className="feed">{list.map((p) => <OpportunityCard kind="internship" key={p.id} p={p} now={now} href={`/dashboard/internships/${p.id}`} />)}</div>
      )}
    </>
  );
}
