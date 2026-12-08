import Link from "next/link";
import { Settings } from "lucide-react";
import { requireVerified } from "../../../lib/dash/ctx";
import NotificationsInbox, { NOTIF_PAGE } from "../../../components/dashboard/NotificationsInbox";

export const metadata = { title: "Notifications" };

// The bell opens this page: every notification, full screen, like an app's activity tab.
// How alerts reach you (email, push, quiet hours) is on /dashboard/notifications/settings.
export default async function Notifications() {
  const { supabase, user } = await requireVerified();
  const { data: items, error } = await supabase.from("notifications")
    .select("id, kind, title, body, url, urgency, created_at, read_at")
    .eq("user_id", user.id).order("created_at", { ascending: false }).limit(NOTIF_PAGE);

  return (
    <>
      <div className="page-head inbox-head">
        <div><h1>Notifications</h1><p>Everything CampusCast has told you, newest first.</p></div>
        <Link className="btn-s" href="/dashboard/notifications/settings"><Settings size={16} /> Alert settings</Link>
      </div>
      {error && <p className="form-msg err">{error.message}</p>}
      <NotificationsInbox userId={user.id} initial={items || []} />
    </>
  );
}
