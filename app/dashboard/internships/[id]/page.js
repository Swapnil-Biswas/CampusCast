import { notFound } from "next/navigation";
import { requireVerified } from "../../../../lib/dash/ctx";
import { isUuid } from "../../../../lib/opportunities/manage";
import { OpportunityDetail } from "../../../../components/dashboard/OpportunityView";

export const metadata = { title: "Internship" };

export default async function Detail({ params }) {
  const { id } = await params;
  const { supabase } = await requireVerified();
  if (!isUuid(id)) notFound();
  // Row-level security: students see published posts; the author and admins also see drafts.
  const { data: post } = await supabase.from("internships").select("*").eq("id", id).maybeSingle();
  if (!post) notFound();
  return <OpportunityDetail kind="internships" p={post} now={new Date()} />;
}
