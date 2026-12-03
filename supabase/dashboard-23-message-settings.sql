-- A switch for chat notices, per person. Safe to re-run.
-- Run after dashboard-22-message-alerts.sql. If dashboard-22 is ever run again, run this file again after it.
--
--   * messages = true (the default): you get a notice when someone messages you, and one when you send a message.
--   * messages = false: you get neither. The messages still arrive, and the Messages page still works.

alter table public.notification_prefs add column if not exists messages boolean not null default true;

create or replace function public.notify_direct_message() returns trigger
language plpgsql security definer set search_path = public as $$
declare t public.direct_threads; other uuid; sender_name text; other_name text; nid uuid;
        other_on boolean; sender_on boolean;
begin
  select * into t from public.direct_threads where id = new.thread_id;
  other := case when t.low_id = new.sender_id then t.high_id else t.low_id end;
  select coalesce(full_name, 'A student') into sender_name from public.profiles where id = new.sender_id;
  select coalesce(full_name, 'A student') into other_name from public.profiles where id = other;
  select coalesce((select messages from public.notification_prefs where user_id = other), true) into other_on;
  select coalesce((select messages from public.notification_prefs where user_id = new.sender_id), true) into sender_on;

  -- The receiver: one unread notice per conversation, updated if it already exists.
  if other_on then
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
  end if;

  -- The sender: one "sent" notice per conversation, already read, so it does not count in the bell.
  if sender_on then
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
  end if;
  return new;
end $$;
