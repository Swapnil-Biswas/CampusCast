import { requireSuper } from "../../../../lib/dash/ctx";
import RoleRow from "../../../../components/dashboard/RoleRow";
import ExamAccessRow from "../../../../components/dashboard/ExamAccessRow";
import CircularAccessRow from "../../../../components/dashboard/CircularAccessRow";

export const metadata = { title: "People & roles" };

export default async function People({ searchParams }) {
  const sp = await searchParams;
  const q = String(sp.q || "").trim().replace(/[%,()]/g, "");
  const { supabase, user } = await requireSuper();
  let query = supabase.from("profiles").select("id,email,full_name,branch,year,status,role").order("role", { ascending: false }).order("full_name").limit(100);
  if (q) query = query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%,usn.ilike.%${q}%`);
  const { data, error } = await query;

  // Exam notice access for everyone who is an admin (kept separate from the search above).
  const { data: depts } = await supabase.from("departments").select("name, code").eq("active", true).order("sort");
  const { data: staff, error: staffErr } = await supabase.from("profiles").select("id, email, full_name, admin_depts, approver_depts").eq("role", "admin").eq("status", "verified").order("full_name").limit(200);
  // Who may post department circulars: everyone who already can, plus the verified people matching the search above.
  const { data: posting, error: postErr } = await supabase.from("profiles").select("id, email, full_name, circular_depts").neq("circular_depts", "{}").order("full_name").limit(200);
  const found = q && !postErr ? (await supabase.from("profiles").select("id, email, full_name, circular_depts").eq("status", "verified").in("id", ids.slice(0, 20)).order("full_name")).data || [] : [];
  const posters = [...(posting || []), ...found.filter((p) => !(posting || []).some((x) => x.id === p.id))];
  return (
    <>
      <div className="page-head"><div><h1>People &amp; roles</h1><p>Only ID-verified students can be made admins. Every change is written to the audit log.</p></div></div>
      <form className="filters" role="search"><label className="sel"><span>Find</span><input name="q" defaultValue={q} placeholder="Name, email or USN" /></label><button className="chip">Search</button></form>
      {error && <p className="form-msg err">{error.message}</p>}
      <div className="table-wrap">
        <table className="tbl">
          <thead><tr><th>Student</th><th>Branch</th><th>Status</th><th>Role</th></tr></thead>
          <tbody>{(data || []).map((p) => <RoleRow key={p.id} p={p} self={p.id === user.id} />)}</tbody>
        </table>
      </div>

      <h2 className="sub-h">Department circulars: who can post</h2>
      <p className="inline-msg">Find a teacher with the search box above, then tick the departments they post for. They publish circulars directly for those departments only, and they do <b>not</b> need to be made an Admin.</p>
      {postErr ? <p className="form-msg err">{postErr.message} (run supabase/dashboard-14-circulars.sql in Supabase)</p>
        : !posters.length ? <div className="empty"><p>{q ? "No ID-verified person matches that search." : "Nobody can post circulars yet. Search for a teacher above."}</p></div> : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Person</th><th>Departments</th><th /></tr></thead>
            <tbody>{posters.map((s) => <CircularAccessRow key={s.id} person={s} departments={depts || []} />)}</tbody>
          </table>
        </div>
      )}

      <h2 className="sub-h">Exam notice access</h2>
      <p className="inline-msg">Information staff upload and submit exam notices for the departments you tick under <b>Uploads for</b>. The head of a department (or a cluster head over several) approves and publishes for the departments under <b>Approves for</b>. A person who submitted a notice cannot approve it. Make someone an Admin above first.</p>
      {staffErr && <p className="form-msg err">{staffErr.message} (run supabase/dashboard-6-exams.sql in Supabase)</p>}
      {!staffErr && !(staff || []).length ? <div className="empty"><p>No admins yet. Change a verified student's role to Admin above, then come back here.</p></div> : (
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Staff</th><th>Departments</th><th /></tr></thead>
            <tbody>{(staff || []).map((s) => <ExamAccessRow key={s.id} person={s} departments={depts || []} />)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
