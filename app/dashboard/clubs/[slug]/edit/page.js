import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getPublisher } from "../../../../../lib/dash/ctx";
import { mediaUrl, teamText } from "../../../../../lib/clubs/meta";
import { supabaseUrl } from "../../../../../lib/supabase/config";
import ClubPageEditor from "../../../../../components/dashboard/ClubPageEditor";

export const metadata = { title: "Edit club page" };

export default async function EditClub({ params }) {
  const { slug } = await params;
  const { supabase, isAdmin, ledClubs } = await getPublisher();
  const { data: club } = await supabase.from("clubs").select("*").eq("slug", decodeURIComponent(slug)).maybeSingle();
  if (!club) notFound();
  if (!isAdmin && !(ledClubs || []).some((c) => c.id === club.id)) redirect(`/dashboard/clubs/${club.slug}`);
  return (
    <>
      <Link href={`/dashboard/clubs/${club.slug}`} className="back-link"><ArrowLeft size={16} /> Back to the club page</Link>
      <div className="page-head"><div><h1>Edit {club.name}</h1><p>Everything here shows on the club page. Leave out anything you do not want to share.</p></div></div>
      <ClubPageEditor isAdmin={isAdmin} club={{
        id: club.id, slug: club.slug, name: club.name, color: club.color, category: club.category || "other",
        description: club.description || "", about: club.about || "", join_info: club.join_info || "", meeting_place: club.meeting_place || "", meeting_time: club.meeting_time || "",
        faculty_coordinator: club.faculty_coordinator || "", faculty_email: club.faculty_email || "", contact_email: club.contact_email || "", contact_phone: club.contact_phone || "",
        instagram_url: club.instagram_url || "", linkedin_url: club.linkedin_url || "", whatsapp_url: club.whatsapp_url || "", website_url: club.website_url || "",
        founded: club.founded ?? "", team: teamText(club.team),
        logo: mediaUrl(supabaseUrl, club.logo_path), banner: mediaUrl(supabaseUrl, club.banner_path), banner_pos: club.banner_pos ?? 40, banner_fit: club.banner_fit || "cover",
      }} />
    </>
  );
}
