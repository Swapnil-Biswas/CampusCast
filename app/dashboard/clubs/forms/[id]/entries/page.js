import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireVerified } from "../../../../../../lib/dash/ctx";
import { isUuid } from "../../../../../../lib/hackathons/validate";
import { EntriesTable } from "../../../../../../components/dashboard/ClubForms";

export const metadata = { title: "Sign-ups" };

// Only the club's leads and admins get here: club_form_entries refuses everyone else.
export default async function Entries({ params }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase } = await requireVerified();
  const { data: form } = await supabase.from("club_forms").select("id, kind, title, questions, club:clubs(name, slug)").eq("id", id).maybeSingle();
  if (!form) notFound();
  const { data: entries, error } = await supabase.rpc("club_form_entries", { p_form: id });
  if (error) redirect(`/dashboard/clubs/forms/${id}`);
  return (
    <>
      <Link href={`/dashboard/clubs/forms/${id}`} className="back-link"><ArrowLeft size={16} /> Back to the form</Link>
      <div className="page-head"><div>
        <h1>{form.title}</h1>
        <p>{entries.length} {form.kind === "event" ? "registered" : "applied"}{form.club ? ` · ${form.club.name}` : ""}. Only this club&apos;s leads and admins can see this list.</p>
      </div></div>
      <EntriesTable form={form} entries={entries || []} />
    </>
  );
}
