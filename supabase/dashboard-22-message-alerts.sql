-- A notification when someone messages you. Safe to re-run.
-- Run after dashboard-18-chat.sql.
--
--   * The bell shows it at once (live), with a short alert, like the other urgent notices.
--     Chat is not sent by email or push on every message, so no email is sent for it.
--   * Several messages from the same person show as one unread notice, which moves to the top
--     with the newest message, so a busy chat does not fill the bell.
--   * Opening the conversation marks its notice as read (see app/dashboard/messages).

create or replace function public.notify_direct_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.direct_threads; other uuid; sender_name text; nid uuid;
begin
  select * into t from public.direct_threads where id = new.thread_id;
  other := case when t.low_id = new.sender_id then t.high_id else t.low_id end;
  select coalesce(full_name, 'A student') into sender_name from public.profiles where id = new.sender_id;

  -- One unread notice per conversation: update it if it exists, otherwise add it.
  update public.notifications
     set title = 'New message from ' || sender_name, body = left(new.body, 140), created_at = now()
   where id = (select id from public.notifications
               where user_id = other and kind = 'message' and ref_id = t.id and read_at is null
               order by created_at desc limit 1)
  returning id into nid;

  if nid is null then
    insert into public.notifications (user_id, kind, title, body, url, urgency, ref_id)
    values (other, 'message', 'New message from ' || sender_name, left(new.body, 140), '/dashboard/messages?t=' || t.id, 2, t.id);
  end if;
  return new;
end $$;

drop trigger if exists direct_message_notice on public.direct_messages;
create trigger direct_message_notice after insert on public.direct_messages
  for each row execute function public.notify_direct_message();
