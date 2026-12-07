-- Two fixes for student chat. Safe to re-run.
-- Run after dashboard-5-alerts.sql, dashboard-18-chat.sql and dashboard-24-found-and-lost.sql.
-- If dashboard-4, -5, -15 or -24 is ever run again, run this file again after it.
--
--   * Reports on chat messages: admins now see the text and the sender, and "remove" deletes the message.
--     Reports use kind 'message' for both Xchange and chat messages. A chat message is only shown or removed
--     when the person who reported it is in that conversation, so a report cannot be used to read other chats.
--   * Daily digest: chat notices are left out. Chat sends no email.

-- ============================================================
-- 1. The report queue
-- ============================================================
create or replace function public.report_queue() returns table (id uuid, kind text, ref_id uuid, reason text, created_at timestamptz, reporter_name text, preview text, owner_name text)
language sql stable security definer set search_path = public as $$
  select r.id, r.kind, r.ref_id, r.reason, r.created_at, rp.full_name,
         case r.kind
           when 'connect_post' then (select title || ' - ' || left(body, 120) from public.connect_posts where id = r.ref_id)
           when 'listing' then (select title || ' - Rs ' || price from public.listings where id = r.ref_id)
           when 'note' then (select title || ' (' || subject || ')' from public.notes where id = r.ref_id)
           when 'message' then coalesce(
             (select left(body, 200) from public.messages where id = r.ref_id),
             (select left(m.body, 200) from public.direct_messages m join public.direct_threads t on t.id = m.thread_id
              where m.id = r.ref_id and r.reporter in (t.low_id, t.high_id)))
           when 'found_item' then (select name || ' - ' || left(details, 120) from public.found_items where id = r.ref_id)
           else null end,
         (select op.full_name from public.profiles op where op.id = case r.kind
            when 'connect_post' then (select author_id from public.connect_posts where id = r.ref_id)
            when 'listing' then (select seller_id from public.listings where id = r.ref_id)
            when 'note' then (select uploader_id from public.notes where id = r.ref_id)
            when 'message' then coalesce(
              (select sender_id from public.messages where id = r.ref_id),
              (select m.sender_id from public.direct_messages m join public.direct_threads t on t.id = m.thread_id
               where m.id = r.ref_id and r.reporter in (t.low_id, t.high_id)))
            when 'found_item' then (select author_id from public.found_items where id = r.ref_id)
            else r.ref_id end)
  from public.reports r join public.profiles rp on rp.id = r.reporter
  where public.is_admin() and r.status = 'open' order by r.created_at
$$;
grant execute on function public.report_queue() to authenticated;

-- ============================================================
-- 2. Acting on a report (as in dashboard-24, plus chat messages)
-- ============================================================
create or replace function public.resolve_report(p_id uuid, p_remove boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r public.reports; gone record;
begin
  if not public.is_admin() then raise exception 'Not allowed.' using errcode = '42501'; end if;
  select * into r from public.reports where id = p_id and status = 'open';
  if r.id is null then raise exception 'That report is already resolved.'; end if;
  if p_remove then
    if r.kind = 'connect_post' then update public.connect_posts set status = 'removed' where id = r.ref_id;
    elsif r.kind = 'listing' then update public.listings set status = 'removed' where id = r.ref_id;
    elsif r.kind = 'note' then update public.notes set status = 'rejected', review_note = 'Removed after a report' where id = r.ref_id;
    elsif r.kind = 'message' then
      delete from public.messages where id = r.ref_id;
      if not found then
        delete from public.direct_messages m using public.direct_threads t
        where m.id = r.ref_id and t.id = m.thread_id and r.reporter in (t.low_id, t.high_id)
        returning m.thread_id, m.body into gone;
        if found then
          -- The chat notices quote the message, so the quote goes too.
          update public.notifications set body = 'Message removed by an admin'
          where ref_id = gone.thread_id and kind in ('message', 'message_sent') and body = left(gone.body, 140);
        end if;
      end if;
    elsif r.kind = 'found_item' then update public.found_items set status = 'removed' where id = r.ref_id;
    elsif r.kind = 'user' then
      if not exists (select 1 from public.mentor_profiles where user_id = r.ref_id) then
        raise exception 'This person is not a mentor. Mark the report reviewed instead.';
      end if;
      perform public.suspend_mentor(r.ref_id, true, coalesce(nullif(trim(coalesce(p_note, '')), ''), r.reason));
    end if;
  end if;
  update public.reports set status = case when p_remove then 'actioned' else 'dismissed' end, resolution = nullif(trim(coalesce(p_note, '')), ''),
    resolved_by = auth.uid(), resolved_at = now() where id = p_id;
  perform public.log_audit(case when p_remove then 'report.actioned' else 'report.dismissed' end, r.kind, r.ref_id::text, jsonb_build_object('reason', r.reason, 'note', p_note));
end $$;
grant execute on function public.resolve_report(uuid, boolean, text) to authenticated;

-- ============================================================
-- 3. Daily digest (as in dashboard-5, without chat notices)
-- ============================================================
create or replace function public.build_digests() returns integer
language plpgsql security definer set search_path = public as $$
declare u record; items text; c integer; n integer := 0; day text := to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD');
begin
  for u in
    select p.id from public.profiles p
    left join public.notification_prefs np on np.user_id = p.id
    where p.status = 'verified' and coalesce(np.digest, true) and coalesce(np.email, true)
  loop
    select count(*), string_agg('- ' || t.title, E'\n' order by t.created_at desc)
      into c, items
      from (select title, created_at from public.notifications
            where user_id = u.id and urgency >= 2 and kind not in ('reminder', 'message', 'message_sent') and created_at >= now() - interval '24 hours'
            order by created_at desc limit 12) t;
    if c > 0 then
      insert into public.outbox (user_id, channel, kind, subject, body, url, urgency, dedupe)
      values (u.id, 'email', 'digest', 'Your CampusCast digest: ' || c || ' update' || case when c = 1 then '' else 's' end, items, '/dashboard', 3, 'digest:' || u.id || ':' || day)
      on conflict (dedupe) do nothing;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.build_digests() from public, anon, authenticated;

notify pgrst, 'reload schema';
