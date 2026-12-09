import "./dashboard.css";
import "./shop.css";
import Shell from "../../components/dashboard/Shell";
import { requireVerified } from "../../lib/dash/ctx";
import SectionBanner from "../../components/dashboard/SectionBanner";

export const metadata = { title: { default: "Dashboard · CampusCast", template: "%s · CampusCast" }, robots: { index: false } };

// Everything under /dashboard needs a signed-in, ID-verified student.
export default async function DashboardLayout({ children }) {
  const { supabase, user, profile } = await requireVerified();
  const isAdmin = ["admin", "super_admin"].includes(profile.role);
  // All asked at once, so the sidebar waits for one round trip instead of several.
  const [{ count }, { count: unreadMessages }, { data: led }, { data: ap }, { data: mine }] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    // Unread chat messages, for the count on the Messages tab of the phone's bottom bar.
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("kind", "message").is("read_at", null),
    supabase.from("club_admins").select("club_id").eq("user_id", user.id).limit(1),
    // Heads of department / cluster heads get the "Exam approvals" menu item. (No error if the column is not there yet.)
    isAdmin ? supabase.from("profiles").select("approver_depts").eq("id", user.id).maybeSingle() : Promise.resolve({ data: null }),
    // The profile photo, if they added one. No error (and no photo) before dashboard-28 has been run.
    supabase.from("student_details").select("photo_path").eq("user_id", user.id).maybeSingle(),
  ]);
  const { data: photo } = mine?.photo_path ? await supabase.storage.from("avatars").createSignedUrl(mine.photo_path, 3600) : { data: null };
  return (
    <Shell
      unread={count || 0}
      unreadMessages={unreadMessages || 0}
      user={{ id: user.id, name: profile.full_name || user.email, branch: profile.branch, year: profile.year, role: profile.role, leadsClub: (led || []).length > 0, approver: (ap?.approver_depts || []).length > 0, photo: photo?.signedUrl || null }}
    >
      {!profile.section && <SectionBanner />}
      {children}
    </Shell>
  );
}
