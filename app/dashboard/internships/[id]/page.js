import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { requireVerified } from "../../../../lib/dash/ctx";
import { isUuid } from "../../../../lib/opportunities/manage";
import { OpportunityDetail } from "../../../../components/dashboard/OpportunityView";
import OpportunityDeleteButton from "../../../../components/dashboard/OpportunityDeleteButton";
import { removeInternship } from "../actions";

export const metadata = { title: "Internship" };

export default async function Detail({ params }) {
  const { id } = await params;
  const { supabase, user, isAdmin } = await requireVerified();
  if (!isUuid(id)) notFound();
  // Row-level security: students see published posts; the author and admins also see drafts.
  const { data: post } = await supabase.from("internships").select("*").eq("id", id).maybeSingle();
  if (!post) notFound();
  // Its author and admins can edit or delete it from here (row-level security allows the same people).
  const canManage = isAdmin || post.author_id === user.id;
  return (
    <>
      {canManage && (
        <div className="notice-actions" style={{ justifyContent: "flex-end", margin: "0 0 12px" }}>
          <Link className="btn-s ghost" href={`/dashboard/internships/manage/${post.id}`}><Pencil size={15} /> Edit</Link>
          <OpportunityDeleteButton id={post.id} title={post.title} published={post.status === "published"} noun="internship" removeAction={removeInternship} goTo="/dashboard/internships" />
        </div>
      )}
      <OpportunityDetail kind="internships" p={post} now={new Date()} />
    </>
  );
}
