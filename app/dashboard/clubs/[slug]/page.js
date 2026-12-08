import { notFound } from "next/navigation";
import { getPublisher } from "../../../../lib/dash/ctx";
import ClubView from "../../../../components/dashboard/ClubView";

export const metadata = { title: "Club" };


export default async function ClubPage({ params }) {
  const { slug } = await params;
  const { supabase, user, isAdmin, ledClubs } = await getPublisher();
  const { data: club } = await supabase.from("clubs").select("*").eq("slug", decodeURIComponent(slug)).maybeSingle();
  if (!club) notFound();
  const canEdit = isAdmin || (ledClubs || []).some((c) => c.id === club.id);
  const nowIso = new Date().toISOString();

  const [{ data: stats }, { data: follow }, { data: leads }, { data: posts }, { data: events }, { data: workshops }, { data: hackathons }, { data: notices }, { data: forms }] = await Promise.all([
    supabase.rpc("club_stats"),
    supabase.from("club_follows").select("club_id").eq("user_id", user.id).eq("club_id", club.id).maybeSingle(),
    supabase.rpc("club_leads", { p_club: club.id }),
    supabase.from("club_posts").select("id, body, embed_url, link_url, pinned, created_at").eq("club_id", club.id)
      .order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(20),
    supabase.from("events").select("id, title, starts_at, venue").eq("club_id", club.id).eq("status", "published").gte("starts_at", nowIso).order("starts_at").limit(6),
    supabase.from("workshops").select("id, title, starts_at, venue").eq("club_id", club.id).eq("status", "published").gte("starts_at", nowIso).order("starts_at").limit(6),
    supabase.from("hackathons").select("id, title, deadline, starts_at").eq("club_id", club.id).eq("status", "published").or(`deadline.gte.${nowIso},starts_at.gte.${nowIso}`).order("deadline").limit(6),
    supabase.from("announcements").select("id, title, body, publish_at").eq("audience_club", club.id).eq("status", "live").order("publish_at", { ascending: false }).limit(5),
    supabase.from("club_forms").select("id, kind, title, status, closes_at, event_id, created_at").eq("club_id", club.id).order("created_at", { ascending: false }).limit(30),
  ]);
  return <ClubView club={club} canEdit={canEdit} stats={stats} follow={follow} leads={leads} posts={posts} events={events} workshops={workshops} hackathons={hackathons} notices={notices} forms={forms} />;
}
