import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireVerified } from "../../../../lib/dash/ctx";
import { NotifSettings } from "../../../../components/dashboard/AccountUI";

export const metadata = { title: "Alert settings" };

// How CampusCast reaches you: email, browser push, the daily digest and quiet hours.
export default async function AlertSettings() {
  const { supabase, user } = await requireVerified();
  const [{ data: prefs }, { count: devices }, { data: sums }] = await Promise.all([
    supabase.from("notification_prefs").select("*").eq("user_id", user.id).maybeSingle(),
    supabase.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.rpc("my_outbox_summary"),
  ]);
  const p = { email: true, push: false, digest: true, urgent_overrides_quiet: true, messages: true, clubs: true, quiet_start: null, quiet_end: null, ...(prefs || {}) };
  const sent = (ch) => (sums || []).filter((s) => s.channel === ch && s.status === "sent").reduce((a, s) => a + s.n, 0);

  return (
    <>
      <Link href="/dashboard/notifications" className="back-link"><ArrowLeft size={16} /> Notifications</Link>
      <div className="page-head"><div><h1>Alert settings</h1><p>How CampusCast reaches you. In the last 30 days: {sent("email")} email{sent("email") === 1 ? "" : "s"} and {sent("push")} push alert{sent("push") === 1 ? "" : "s"} sent.</p></div></div>
      <NotifSettings prefs={p} vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || ""} emailReady={Boolean(process.env.SMTP_HOST)} devices={devices || 0} />
    </>
  );
}
