import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireVerified } from "../../../../../../lib/dash/ctx";
import { isUuid } from "../../../../../../lib/hackathons/validate";
import { FormEditor } from "../../../../../../components/dashboard/ClubForms";

export const metadata = { title: "Edit sign-up form" };

export default async function EditForm({ params }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase } = await requireVerified();
  const { data: form } = await supabase.from("club_forms").select("*").eq("id", id).maybeSingle();
  if (!form) notFound();
  const { data: can } = await supabase.rpc("can_manage_form", { p_club: form.club_id });
  if (!can) redirect(`/dashboard/clubs/forms/${id}`);
  return (
    <>
      <Link href={`/dashboard/clubs/forms/${id}`} className="back-link"><ArrowLeft size={16} /> Back to the form</Link>
      <div className="page-head"><div><h1>Edit the form</h1></div></div>
      <FormEditor form={form} kind={form.kind} clubId={form.club_id} backHref={`/dashboard/clubs/forms/${id}`} />
    </>
  );
}
