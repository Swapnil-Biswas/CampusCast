import Link from "next/link";
import { notFound } from "next/navigation";
import { requireVerified } from "../../../../../lib/dash/ctx";
import { KINDS } from "../../../../../lib/opportunities/kinds";
import { isUuid } from "../../../../../lib/opportunities/manage";
import OpportunityEditor from "../../../../../components/dashboard/OpportunityEditor";
import { saveInternship, setInternshipStatus, removeInternship } from "../../actions";

export const metadata = { title: "Edit internship" };

export default async function EditInternship({ params }) {
  const { id } = await params;
  const { supabase } = await requireVerified();
  if (!isUuid(id)) notFound();
  // Row-level security returns the post only to its author and admins.
  const { data: post } = await supabase.from("internships").select("*").eq("id", id).maybeSingle();
  if (!post) notFound();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{post.title || "Untitled internship"}</h1>
          <p>{post.status === "published" ? "Live: verified students can see this internship." : post.source ? "Found online by the internship finder. Students do not see it until an admin publishes it. Check every field against the listing." : "Draft: only you can see it until you publish it."}</p>
          {post.source && post.trust_score !== null && <p className="audience">Trust score when it was found: {post.trust_score}/100. The full reasons are on the “Post an internship” page.</p>}
        </div>
        <Link className="btn-s ghost" href="/dashboard/internships">See how students see the list</Link>
      </div>
      <OpportunityEditor
        spec={KINDS.internships.spec}
        post={post}
        noun="internship"
        backHref="/dashboard/internships/manage"
        saveAction={saveInternship}
        statusAction={setInternshipStatus}
        removeAction={removeInternship}
      />
    </>
  );
}
