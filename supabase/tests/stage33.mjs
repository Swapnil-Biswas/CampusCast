import { run } from "../../scripts/rls-harness.mjs";

await run("Stage 33: club pages, updates, and sign-ups seen only by the club's leads", async (t) => {
  const adm = await t.user("admin", { role: "admin" });
  const lead = await t.user("lead", {});
  const other = await t.user("otherlead", {});
  const stu = await t.user("student", {});
  const stu2 = await t.user("student2", {});
  const quiet = await t.user("quiet", {});
  const pending = await t.user("pending", { status: "pending" });

  const club = (await t.admin("insert into public.clubs (name, slug) values ('Zeta Club', 'zeta') returning id")).rows[0].id;
  const club2 = (await t.admin("insert into public.clubs (name, slug) values ('Omega Club', 'omega') returning id")).rows[0].id;
  await t.admin("insert into public.club_admins (club_id, user_id) values ($1, $2), ($3, $4)", [club, lead, club2, other]);
  await t.admin("insert into public.club_follows (user_id, club_id) values ($1, $3), ($2, $3)", [stu, quiet, club]);
  await t.admin("insert into public.notification_prefs (user_id, clubs) values ($1, false)", [quiet]);

  // ---------- the club page ----------
  const edit = (who, id, set, params = []) => t.as(who, `update public.clubs set ${set} where id = '${id}' returning *`, params);
  const r1 = await edit(lead, club, "about = 'We build things.', instagram_url = 'https://www.instagram.com/zeta.club/', category = 'technical', team = $1::jsonb", [JSON.stringify([{ role: "President", name: "A" }])]);
  t.check("a lead can edit their own club's page", r1.rows?.length === 1 && r1.rows[0].about === "We build things.");
  t.check("a lead cannot edit another club", (await edit(lead, club2, "about = 'x'")).rows?.length === 0);
  t.check("a student cannot edit a club", (await edit(stu, club, "about = 'x'")).rows?.length === 0);
  await edit(lead, club, "name = 'Renamed', slug = 'renamed'");
  const now = (await t.admin("select name, slug from public.clubs where id = $1", [club])).rows[0];
  t.check("a lead cannot rename their club", now.name === "Zeta Club" && now.slug === "zeta");
  t.check("an admin can rename a club", (await edit(adm, club2, "name = 'Omega Society'")).rows?.[0]?.name === "Omega Society");
  t.check("a wrong Instagram link is refused", !!(await edit(lead, club, "instagram_url = 'https://evil.example/x'")).error);
  t.check("a wrong WhatsApp link is refused", !!(await edit(lead, club, "whatsapp_url = 'http://chat.whatsapp.com/x'")).error);
  t.check("a WhatsApp group link is kept", (await edit(lead, club, "whatsapp_url = 'https://chat.whatsapp.com/AbC123'")).rows?.length === 1);
  t.check("a lead can set which part of the banner shows, and show the whole photo", (await edit(lead, club, "banner_pos = 15, banner_fit = 'contain'")).rows?.[0]?.banner_fit === "contain");
  t.check("a banner position past 100 is refused", !!(await edit(lead, club, "banner_pos = 140")).error);
  t.check("an unknown banner fit is refused", !!(await edit(lead, club, "banner_fit = 'stretch'")).error);
  t.check("a new club's banner starts a little above the middle", (await t.admin("select banner_pos, banner_fit from public.clubs where id = $1", [club2])).rows[0].banner_pos === 40);
  t.check("an unknown category is refused", !!(await edit(lead, club, "category = 'party'")).error);

  const stats = (await t.as(stu, "select followers from public.club_stats() where club_id = $1", [club])).rows;
  t.check("students see follower counts", stats?.[0]?.followers === 2);
  t.check("a student not yet verified sees no counts", (await t.as(pending, "select * from public.club_stats()")).rows?.length === 0);
  const leads = (await t.as(stu, "select * from public.club_leads($1)", [club])).rows;
  t.check("students see the leads' names, not their emails", leads?.length === 1 && leads[0].full_name === "Test lead" && !("email" in leads[0]));

  // ---------- logos and banners ----------
  const up = (who, name) => t.as(who, "insert into storage.objects (bucket_id, name, owner) values ('club-media', $1, $2) returning id", [name, who]);
  t.check("a lead can upload their club's logo", (await up(lead, `${club}/logo-1.jpg`)).rows?.length === 1);
  t.check("a lead cannot upload into another club's folder", !!(await up(lead, `${club2}/logo-1.jpg`)).error);
  t.check("a student cannot upload club pictures", !!(await up(stu, `${club}/logo-2.jpg`)).error);
  t.check("an odd file name is refused", !!(await up(lead, `${club}/../x.jpg`)).error);

  // ---------- updates ----------
  const post = (who, c, body, embed = null) => t.as(who, "insert into public.club_posts (club_id, body, embed_url) values ($1, $2, $3) returning id", [c, body, embed]);
  const p1 = await post(lead, club, "Orientation on Friday!", "https://www.instagram.com/p/C9abc_12/");
  t.check("a lead can post an update with an Instagram post", p1.rows?.length === 1);
  t.check("a LinkedIn post link is accepted", (await post(lead, club, "", "https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/")).rows?.length === 1);
  t.check("any other embed link is refused", !!(await post(lead, club, "hi", "https://www.youtube.com/watch?v=1")).error);
  t.check("an empty update is refused", !!(await post(lead, club, "  ")).error);
  t.check("a student cannot post for a club", !!(await post(stu, club, "hello")).error);
  t.check("a lead cannot post for another club", !!(await post(lead, club2, "hello")).error);
  const bell = async (uid) => (await t.admin("select title, url from public.notifications where user_id = $1 and kind = 'club' order by created_at", [uid])).rows;
  const sb = await bell(stu);
  t.check("followers get a notice for a new update", sb.length === 2 && sb[0].title === "Zeta Club posted an update" && sb[0].url === "/dashboard/clubs/zeta");
  t.check("a follower who turned club notices off gets none", (await bell(quiet)).length === 0);
  t.check("non-followers get none", (await bell(stu2)).length === 0);
  t.check("students can read updates", (await t.as(stu2, "select count(*)::int n from public.club_posts where club_id = $1", [club])).rows[0].n === 2);
  const moved = await t.as(lead, "update public.club_posts set club_id = $2, body = 'Changed' where id = $1 returning club_id, body", [p1.rows[0].id, club2]);
  t.check("editing an update keeps it in its club", moved.rows?.[0]?.club_id === club && moved.rows[0].body === "Changed");
  t.check("a lead of another club cannot delete it", (await t.as(other, "delete from public.club_posts where id = $1 returning id", [p1.rows[0].id])).rows?.length === 0);

  // ---------- recruitment ----------
  const questions = JSON.stringify([
    { id: "why", label: "Why do you want to join?", type: "long", required: true },
    { id: "team", label: "Team", type: "choice", options: ["Tech", "Design"], required: true },
    { id: "laptop", label: "Do you have a laptop?", type: "yesno" },
  ]);
  const form = await t.as(lead, "insert into public.club_forms (club_id, kind, title, questions) values ($1, 'recruitment', 'Core team 2027', $2::jsonb) returning id", [club, questions]);
  const fid = form.rows?.[0]?.id;
  t.check("a lead can open a recruitment form", !!fid);
  t.check("a student cannot make a form for a club", !!(await t.as(stu, "insert into public.club_forms (club_id, kind, title) values ($1, 'recruitment', 'Fake form') returning id", [club])).error);
  t.check("followers hear the club is recruiting", (await bell(stu)).some((n) => n.title === "Zeta Club is recruiting"));

  const submit = (who, f, a) => t.as(who, "select public.submit_club_form($1, $2::jsonb) s", [f, JSON.stringify(a)]);
  t.check("a required answer must be given", /Please answer/.test((await submit(stu, fid, { team: "Tech" })).error || ""));
  t.check("a choice must be one of the options", /Pick one/.test((await submit(stu, fid, { why: "x", team: "Sales" })).error || ""));
  t.check("a student can apply", (await submit(stu, fid, { why: "I love robots", team: "Tech", laptop: "Yes", extra: "dropped" })).rows?.[0]?.s === "applied");
  t.check("answering again changes the answers, not the status", (await submit(stu, fid, { why: "Robots!", team: "Design" })).rows?.[0]?.s === "applied");
  t.check("a student not yet verified cannot apply", !!(await submit(pending, fid, { why: "x", team: "Tech" })).error);
  await submit(stu2, fid, { why: "Me too", team: "Tech" });

  const mine = (await t.as(stu, "select answers, status from public.club_form_responses")).rows;
  t.check("a student sees only their own application", mine?.length === 1 && mine[0].answers.why === "Robots!" && !("extra" in mine[0].answers));
  t.check("a student cannot change their own status", (await t.as(stu, "update public.club_form_responses set status = 'selected' returning id")).rows?.length === 0);
  t.check("a student cannot add a response directly", !!(await t.as(stu2, "insert into public.club_form_responses (form_id, user_id, status) values ($1, $2, 'selected')", [fid, stu2])).error);

  const entries = await t.as(lead, "select * from public.club_form_entries($1)", [fid]);
  t.check("the club's lead sees every applicant with name, USN, branch, year and email", entries.rows?.length === 2 && entries.rows[0].usn && entries.rows[0].email && entries.rows[0].branch && entries.rows[0].year === 2);
  t.check("an admin sees them too", (await t.as(adm, "select * from public.club_form_entries($1)", [fid])).rows?.length === 2);
  t.check("a lead of another club cannot see them", !!(await t.as(other, "select * from public.club_form_entries($1)", [fid])).error);
  t.check("a student cannot see them", !!(await t.as(stu2, "select * from public.club_form_entries($1)", [fid])).error);
  t.check("a lead of another club cannot read the raw responses", (await t.as(other, "select count(*)::int n from public.club_form_responses")).rows[0].n === 0);

  const rid = entries.rows.find((e) => e.user_id === stu).id;
  t.check("a lead of another club cannot change a status", !!(await t.as(other, "select public.set_club_form_status($1, 'selected')", [rid])).error);
  t.check("an event status does not fit a recruitment form", !!(await t.as(lead, "select public.set_club_form_status($1, 'waitlist')", [rid])).error);
  await t.as(lead, "select public.set_club_form_status($1, 'selected')", [rid]);
  t.check("the student is told they were selected", (await t.admin("select body from public.notifications where user_id = $1 and title = 'Zeta Club: Core team 2027'", [stu])).rows[0]?.body?.includes("selected"));

  await t.as(lead, "update public.club_forms set status = 'closed' where id = $1", [fid]);
  t.check("a closed form takes no more applications", /closed/.test((await submit(quiet, fid, { why: "x", team: "Tech" })).error || ""));
  const draft = (await t.as(lead, "insert into public.club_forms (club_id, kind, title, status) values ($1, 'recruitment', 'Not ready yet', 'draft') returning id", [club])).rows[0].id;
  t.check("students cannot see a draft form", (await t.as(stu, "select count(*)::int n from public.club_forms where id = $1", [draft])).rows[0].n === 0);

  // ---------- event registration ----------
  const ev = (await t.admin("insert into public.events (title, starts_at, club_id, status) values ('Zeta Fest', now() + interval '5 days', $1, 'published') returning id", [club])).rows[0].id;
  t.check("a lead of another club cannot add a form to this event", !!(await t.as(other, "insert into public.club_forms (kind, event_id, club_id, title) values ('event', $1, $2, 'Sneaky') returning id", [ev, club2])).error);
  const ef = await t.as(lead, "insert into public.club_forms (kind, event_id, title, capacity) values ('event', $1, 'Register for Zeta Fest', 1) returning id, club_id", [ev]);
  const efid = ef.rows?.[0]?.id;
  t.check("a lead can open registration for their club's event, and it belongs to the club", !!efid && ef.rows[0].club_id === club);
  t.check("an event has only one registration form", !!(await t.as(lead, "insert into public.club_forms (kind, event_id, title) values ('event', $1, 'Again please') returning id", [ev])).error);
  t.check("the first student gets a place", (await submit(stu, efid, {})).rows?.[0]?.s === "registered");
  t.check("the next one waits when it is full", (await submit(stu2, efid, {})).rows?.[0]?.s === "waitlist");
  const counts = (await t.as(stu2, "select * from public.club_form_counts($1)", [efid])).rows[0];
  t.check("the counts show one place taken and one waiting", counts.taken === 1 && counts.waiting === 1);
  await t.as(stu, "select public.withdraw_club_form($1)", [efid]);
  const after = (await t.admin("select status from public.club_form_responses where form_id = $1 and user_id = $2", [efid, stu2])).rows[0];
  t.check("when someone leaves, the first waiting gets the place", after?.status === "registered");
  t.check("and is told", (await t.admin("select count(*)::int n from public.notifications where user_id = $1 and title = 'You have a place: Register for Zeta Fest'", [stu2])).rows[0].n === 1);

  const adminEv = (await t.admin("insert into public.events (title, starts_at, status) values ('College Day', now() + interval '9 days', 'published') returning id")).rows[0].id;
  t.check("a lead cannot add a form to an event no club runs", !!(await t.as(lead, "insert into public.club_forms (kind, event_id, title) values ('event', $1, 'College Day sign-up') returning id", [adminEv])).error);
  t.check("an admin can", (await t.as(adm, "insert into public.club_forms (kind, event_id, title) values ('event', $1, 'College Day sign-up') returning id", [adminEv])).rows?.length === 1);
});
