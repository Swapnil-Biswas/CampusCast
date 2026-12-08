import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, ListChecks, Pencil } from "lucide-react";
import { requireVerified } from "../../../../../lib/dash/ctx";
import { isUuid } from "../../../../../lib/hackathons/validate";
import { formIsOpen } from "../../../../../lib/clubs/meta";
import { fmtDate } from "../../../../../lib/dash/meta";
import { FormFill } from "../../../../../components/dashboard/ClubForms";

export const metadata = { title: "Sign up" };

export default async function FormPage({ params }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { supabase, user } = await requireVerified();
  const { data: form } = await supabase.from("club_forms").select("*, club:clubs(name, slug, color), event:events(id, title, starts_at, venue)").eq("id", id).maybeSingle();
  if (!form) notFound();
  const [{ data: mine }, { data: counts }, { data: can }] = await Promise.all([
    supabase.from("club_form_responses").select("answers, status, created_at").eq("form_id", id).eq("user_id", user.id).maybeSingle(),
    supabase.rpc("club_form_counts", { p_form: id }),
    supabase.rpc("can_manage_form", { p_club: form.club_id }),
  ]);
  const c = counts?.[0] || { taken: 0, waiting: 0 };
  const open = formIsOpen(form);
  const back = form.event ? `/dashboard/events/${form.event.id}` : form.club ? `/dashboard/clubs/${form.club.slug}` : "/dashboard/clubs";
  return (
    <div className="hk-page club-form-page">
      <Link href={back} className="back-link"><ArrowLeft size={16} /> {form.event ? form.event.title : form.club?.name || "Clubs"}</Link>
      <section className="hk-sec">
        <div className="notice-top">
          {form.club && <Link className="pill soft" style={{ "--c": form.club.color }} href={`/dashboard/clubs/${form.club.slug}`}>{form.club.name}</Link>}
          <span className="pill soft" style={{ "--c": open ? "#7fb48a" : "#d9c8a8" }}>{form.status === "draft" ? "Draft" : open ? "Open" : "Closed"}</span>
          <span className="inline-msg">{form.kind === "event" ? "Event registration" : "Recruitment"}</span>
        </div>
        <h1 className="club-form-title">{form.title}</h1>
        {form.event && <p><CalendarDays size={14} style={{ verticalAlign: "-2px" }} /> <Link href={`/dashboard/events/${form.event.id}`}>{form.event.title}</Link>{form.event.starts_at && ` · ${fmtDate(form.event.starts_at)}`}{form.event.venue && ` · ${form.event.venue}`}</p>}
        {form.intro && <p style={{ whiteSpace: "pre-wrap" }}>{form.intro}</p>}
        <p className="inline-msg">
          {form.closes_at && <>{open ? "Closes" : "Closed"} {fmtDate(form.closes_at)}. </>}
          {form.kind === "event" && form.capacity ? `${Math.max(0, form.capacity - c.taken)} of ${form.capacity} places left${c.waiting ? `, ${c.waiting} waiting` : ""}.` : `${c.taken} signed up so far.`}
        </p>
        {can && (
          <div className="notice-actions" style={{ marginTop: 0 }}>
            <Link className="btn-s clay" href={`/dashboard/clubs/forms/${id}/entries`}><ListChecks size={16} /> See who signed up</Link>
            <Link className="btn-s" href={`/dashboard/clubs/forms/${id}/edit`}><Pencil size={14} /> Edit the form</Link>
          </div>
        )}
      </section>
      <FormFill form={form} mine={mine} open={open} />
    </div>
  );
}
