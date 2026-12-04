-- Notices for a chat message, on both sides. Safe to re-run.
-- Run after dashboard-18-chat.sql.
--
--   * The person who gets the message: an unread notice that names the sender, shown in the bell at once.
--   * The person who sent it: a notice "Message sent to ..." that is already read, so it does not add to the bell.
--   * Several messages in one conversation update one notice per side rather than adding more.
--   * Opening the conversation marks the receiver's notice as read (see app/dashboard/messages).
--   * No email or push is sent for chat messages.

create or replace function public.notify_direct_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.direct_threads; other uuid; sender_name text; other_name text; nid uuid;
begin
  select * into t from public.direct_threads where id = new.thread_id;
  other := case when t.low_id = new.sender_id then t.high_id else t.low_id end;
  select coalesce(full_name, 'A student') into sender_name from public.profiles where id = new.sender_id;
  select coalesce(full_name, 'A student') into other_name from public.profiles where id = other;

  -- The receiver: one unread notice per conversation, updated if it already exists.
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

  -- The sender: one "sent" notice per conversation, already read, so it does not count in the bell.
  update public.notifications
     set title = 'Message sent to ' || other_name, body = left(new.body, 140), created_at = now()
   where id = (select id from public.notifications
               where user_id = new.sender_id and kind = 'message_sent' and ref_id = t.id
               order by created_at desc limit 1)
  returning id into nid;
  if nid is null then
    insert into public.notifications (user_id, kind, title, body, url, urgency, ref_id, read_at)
    values (new.sender_id, 'message_sent', 'Message sent to ' || other_name, left(new.body, 140), '/dashboard/messages?t=' || t.id, 3, t.id, now());
  end if;
  return new;
end $$;

drop trigger if exists direct_message_notice on public.direct_messages;
create trigger direct_message_notice after insert on public.direct_messages
  for each row execute function public.notify_direct_message();
