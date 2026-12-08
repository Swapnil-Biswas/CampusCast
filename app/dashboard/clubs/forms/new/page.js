import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getPublisher } from "../../../../../lib/dash/ctx";
import { isUuid } from "../../../../../lib/hackathons/validate";
import { FormEditor } from "../../../../../components/dashboard/ClubForms";

export const metadata = { title: "New sign-up form" };

// ?club=<id> for recruitment, ?club=<id>&kind=event to pick one of the club's events, or ?event=<id> from an event page.
export default async function NewForm({ searchParams }) {
  const sp = await searchParams;
  const { supabase, isAdmin, ledClubs } = await getPublisher();
  let club = null, events = [], kind = sp.kind === "event" || sp.event ? "event" : "recruitment";
  if (sp.event) {
    if (!isUuid(sp.event)) notFound();
    const { data: e } = await supabase.from("events").select("id, title, club_id").eq("id", sp.event).maybeSingle();
    if (!e) notFound();
    const { data: has } = await supabase.from("club_forms").select("id").eq("event_id", e.id).maybeSingle();
    if (has) redirect(`/dashboard/clubs/forms/${has.id}`);
    events = [e];
    if (e.club_id) ({ data: club } = await supabase.from("clubs").select("id, name, slug").eq("id", e.club_id).maybeSingle());
    if (!isAdmin && !(ledClubs || []).some((c) => c.id === e.club_id)) redirect(`/dashboard/events/${e.id}`);
  } else {
    if (!isUuid(sp.club)) notFound();
    ({ data: club } = await supabase.from("clubs").select("id, name, slug").eq("id", sp.club).maybeSingle());
    if (!club) notFound();
    if (!isAdmin && !(ledClubs || []).some((c) => c.id === club.id)) redirect(`/dashboard/clubs/${club.slug}`);
    if (kind === "event") {
      const [{ data: list }, { data: taken }] = await Promise.all([
        supabase.from("events").select("id, title").eq("club_id", club.id).in("status", ["published", "draft"]).or(`starts_at.gte.${new Date().toISOString()},starts_at.is.null`).order("starts_at"),
        supabase.from("club_forms").select("event_id").eq("club_id", club.id).eq("kind", "event"),
      ]);
      const used = new Set((taken || []).map((t) => t.event_id));
      events = (list || []).filter((e) => !used.has(e.id));
    }
  }
  const back = sp.event ? `/dashboard/events/${sp.event}` : `/dashboard/clubs/${club.slug}`;
  return (
    <>
      <Link href={back} className="back-link"><ArrowLeft size={16} /> Back</Link>
      <div className="page-head"><div>
        <h1>{kind === "event" ? "Registration form" : "Recruitment form"}</h1>
        <p>{club ? `For ${club.name}. ` : ""}Students sign up on CampusCast. Only {club ? "the club's leads and " : ""}admins see who signed up.</p>
      </div></div>
      {kind === "event" && !events.length
        ? <div className="empty"><h2>No event to add it to</h2><p>Every upcoming event of this club already has a form, or there is none yet. Post the event first.</p></div>
        : <FormEditor kind={kind} clubId={club?.id} events={events} backHref={back} />}
    </>
  );
}
