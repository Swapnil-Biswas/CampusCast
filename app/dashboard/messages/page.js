import { redirect } from "next/navigation";
import { requireVerified } from "../../../lib/dash/ctx";
import { timeAgo } from "../../../lib/dash/meta";
import { DirectChat, ThreadList } from "../../../components/dashboard/MessagesUI";
import { HISTORY_PAGE } from "../../../lib/messages/history";

export const metadata = { title: "Messages" };

export default async function Messages({ searchParams }) {
  const sp = await searchParams;
  const one = (v) => (Array.isArray(v) ? v[0] : v) || "";
  const { supabase, user } = await requireVerified();

  // ?with=<person id> opens (or finds) the thread with that person, then shows it.
  const withId = one(sp.with);
  if (withId) {
    const { data: tid, error } = await supabase.rpc("open_direct_thread", { p_other: withId });
    if (!error && tid) redirect(`/dashboard/messages?t=${tid}`);
  }

  const { data: threads, error: threadsErr } = await supabase.rpc("my_direct_threads");
  const list = threads || [];
  const current = list.find((t) => t.thread_id === one(sp.t)) || null;
  // Opening a conversation clears its message notice (the bell count drops with it).
  if (current) {
    await supabase.from("notifications").update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id).eq("kind", "message").eq("ref_id", current.thread_id).is("read_at", null);
  }
  const { data: latest } = current
    ? await supabase.from("direct_messages").select("*").eq("thread_id", current.thread_id).order("created_at", { ascending: false }).limit(HISTORY_PAGE)
    : { data: [] };
  const msgs = (latest || []).slice().reverse();

  return (
    <>
      <div className="page-head">
        <div><h1>Messages</h1><p>Text chat with other verified students. Messages are shared only between the two of you.</p></div>
      </div>
      {threadsErr && <p className="form-msg err">Messages are not set up yet. Run <code>supabase/dashboard-18-chat.sql</code> in the Supabase SQL editor.</p>}
      {!threadsErr && !list.length && <div className="empty"><h2>No conversations yet</h2><p>Open a mentor from Free mentorship, or message someone from Connect, and the chat appears here.</p></div>}
      {!threadsErr && list.length > 0 && (
        <div className="chat-layout">
          <ThreadList threads={list.map((t) => ({ ...t, when: t.last_at ? timeAgo(t.last_at) : "" }))} currentId={current?.thread_id} />
          {current ? (
            <DirectChat key={current.thread_id} threadId={current.thread_id} me={user.id} otherName={current.other_name} initial={msgs || []} />
          ) : (
            <div className="empty"><p>Pick a conversation to read it.</p></div>
          )}
        </div>
      )}
    </>
  );
}
