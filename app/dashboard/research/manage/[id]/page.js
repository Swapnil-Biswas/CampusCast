import Link from "next/link";
import { notFound } from "next/navigation";
import { requireVerified } from "../../../../../lib/dash/ctx";
import { KINDS } from "../../../../../lib/opportunities/kinds";
import { isUuid } from "../../../../../lib/opportunities/manage";
import OpportunityEditor from "../../../../../components/dashboard/OpportunityEditor";
import { saveResearch, setResearchStatus, removeResearch } from "../../actions";

export const metadata = { title: "Edit research post" };

export default async function EditResearch({ params }) {
  const { id } = await params;
  const { supabase } = await requireVerified();
  if (!isUuid(id)) notFound();
  // Row-level security returns the post only to its author and admins.
  const { data: post } = await supabase.from("research_posts").select("*").eq("id", id).maybeSingle();
  if (!post) notFound();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{post.title || "Untitled research post"}</h1>
          <p>{post.status === "published" ? "Live: verified students can see this post." : "Draft: only you can see it until you publish it."}</p>
        </div>
        <Link className="btn-s ghost" href="/dashboard/research">See how students see the list</Link>
      </div>
      <OpportunityEditor
        spec={KINDS.research.spec}
        post={post}
        noun="research post"
        backHref="/dashboard/research/manage"
        saveAction={saveResearch}
        statusAction={setResearchStatus}
        removeAction={removeResearch}
      />
    </>
  );
}
