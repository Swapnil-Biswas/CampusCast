import { classesOn, DAY_NAMES, parseRoutineCsv, SECTIONS } from "../../../lib/routine/routine";
import SectionPicker from "../../../components/dashboard/SectionPicker";
import Link from "next/link";
import { Download } from "lucide-react";
import { requireVerified } from "../../../lib/dash/ctx";
import { KIND, loadAgenda } from "../../../lib/dash/calendar";
import { countdown } from "../../../lib/dash/meta";
import { RemoveReminder } from "../../../components/dashboard/AccountUI";

export const metadata = { title: "Calendar" };

const dayKey = (d) => new Date(d).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
const time = (d) => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const dayNum = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", timeZone: "Asia/Kolkata" });
const monthShort = (d) => new Date(d).toLocaleDateString("en-IN", { month: "short", timeZone: "Asia/Kolkata" });
// Tea and lunch breaks, shown between the classes they fall between.
const BREAKS = [["10:20", "10:40", "Tea break"], ["12:30", "13:25", "Lunch break"]];
function withBreaks(classes) {
  const out = [];
  const shown = new Set();
  for (const c of classes) {
    for (const [from, to, label] of BREAKS) {
      if (!shown.has(label) && c.start_time >= to) { out.push({ key: label, break: true, label, time: `${from}–${to}` }); shown.add(label); }
    }
    out.push({ ...c, key: c.start_time + c.subject_name });
  }
  return out;
}
const TYPES = [["", "All types"], ["exam", "Exams"], ["workshop", "Workshops"], ["hackathon", "Hackathons"], ["event", "Events"], ["mentor", "Mentoring"], ["notice", "Notices"]];

export default async function Calendar({ searchParams }) {
  const sp = await searchParams;
  const mineOnly = sp.view === "mine";
  const type = TYPES.some(([v]) => v === sp.type) ? sp.type : "";
  const { supabase, user, isAdmin, profile: me } = await requireVerified();   // the profile already has branch and section
  const [{ items, reminders }, { data: sem }, { data: routine }] = await Promise.all([
    loadAgenda(supabase, user),
    supabase.rpc("exam_semester"),
    // Only this department's classes, and only the columns the card shows.
    supabase.from("class_routine").select("department, semester, section, day, start_time, end_time, subject_name, subject_code, room, teacher").eq("department", me?.branch || ""),
  ]);
  // Today in India: 1 = Monday ... 6 = Saturday (Sunday has no classes).
  const weekday = new Date(Date.now() + 5.5 * 36e5).getUTCDay();
  // Students see their own section. Admins see every section of their department that has a routine: their own first, then in order.
  const deptRows = (routine || []).filter((r) => typeof sem === "number" && r.semester === sem && r.department === me?.branch);
  const withRoutine = SECTIONS.filter((s) => deptRows.some((r) => r.section === s));
  const sectionOrder = isAdmin ? [...new Set([me?.section, ...withRoutine].filter(Boolean))] : [me?.section].filter(Boolean);
  const sectionGroups = sectionOrder.map((s) => {
    const seen = new Set();
    const classes = classesOn(deptRows.filter((r) => r.section === s), weekday).filter((c) => { const k = `${c.start_time}|${c.subject_name}`; if (seen.has(k)) return false; seen.add(k); return true; });
    return { section: s, classes };
  });
  const now = Date.now();
  const today = dayKey(now);
  const upcoming = items.filter((i) => new Date(i.at).getTime() >= now - 36e5 && (!mineOnly || i.mine) && (!type || i.kind === type));
  const groups = [];
  for (const i of upcoming) {
    const k = dayKey(i.at);
    (groups.at(-1)?.k === k ? groups.at(-1).list : groups[groups.push({ k, list: [] }) - 1].list).push(i);
  }
  const pendingRem = reminders.filter((r) => !r.sent_at && new Date(r.remind_at).getTime() > now);
  // Links that keep the other choice (view or type).
  const href = (changes) => {
    const next = { view: mineOnly ? "mine" : "", type, ...changes };
    const params = new URLSearchParams(Object.entries(next).filter(([, v]) => v).map(([k, v]) => [k, String(v)]));
    return `/dashboard/calendar${params.size ? `?${params}` : ""}`;
  };

  return (
    <>
      <div className="page-head">
        <div><h1>Calendar</h1><p>Exams, workshops, hackathon deadlines, events and mentor sessions in one place, for the next 90 days.</p></div>
        <a className="btn-s" href="/dashboard/calendar/ics"><Download size={16} /> Add to my phone calendar (.ics)</a>
      </div>
      <section className="today" aria-label="Classes today" style={{ marginBottom: 18 }}>
        <div className="today-head"><h2>{isAdmin ? "Classes today, all sections" : "Your classes today"}</h2><span>{DAY_NAMES[weekday] || "Sunday"}</span></div>
        {!me?.section && !isAdmin ? (
          <SectionPicker current="" />
        ) : weekday === 0 ? (
          <p className="audience">No classes on Sunday.</p>
        ) : sectionGroups.every((g) => g.classes.length === 0) ? (
          <p className="audience">No classes today.</p>
        ) : (
          <div className="sec-grid">{sectionGroups.map((g) => (
            <div key={g.section} className="sec-box">
              <h3 style={{ fontSize: 15, margin: "8px 0 4px" }}>Section {g.section}{g.section === me?.section ? " (yours)" : ""}</h3>
              {g.classes.length === 0 ? <p className="audience">No classes for this section today.</p> : (
                <ul className="today-list">{withBreaks(g.classes).map((c) => c.break ? (<li key={c.key} className="audience" style={{ padding: "4px 10px" }}>{c.label} · {c.time}</li>) : (
                  <li key={c.start_time + c.subject_name}><div className="today-row"><b>{c.subject_name}</b><small>{c.start_time.slice(0, 5)}–{c.end_time.slice(0, 5)}</small></div></li>
                ))}</ul>
              )}
            </div>
          ))}</div>
        )}
        {me?.section && !isAdmin && <details style={{ marginTop: 8 }}><summary className="audience">Change section</summary><SectionPicker current={me.section} /></details>}
      </section>

      <div className="filters">
        <Link className={"chip" + (!mineOnly ? " on" : "")} href={href({ view: "" })}>Everything</Link>
        <Link className={"chip" + (mineOnly ? " on" : "")} href={href({ view: "mine" })}>Only what I signed up for</Link>
      </div>
      <div className="filters" aria-label="Type of item">
        {TYPES.map(([v, label]) => (
          <Link key={v || "all"} className={"chip" + (type === v ? " on" : "")} href={href({ type: v })} aria-current={type === v ? "true" : undefined}>{label}</Link>
        ))}
      </div>

      {groups.length === 0 ? (
        <div className="empty"><h2>Nothing coming up</h2><p>{type || mineOnly ? "Nothing matches these choices. Try All types or Everything." : "Dated items from your department and clubs will appear here."}</p></div>
      ) : groups.map((g) => (
        <section key={g.k} aria-label={g.k} style={{ marginBottom: 18 }}>
          <h2 className="cal-day">{g.k}{g.k === today && <span className="pill soft" style={{ "--c": "#4F46E5", marginLeft: 8 }}>Today</span>}</h2>
          <div className="feed">{g.list.map((i) => {
            const k = KIND[i.kind];
            return (
              <article key={i.key} className="notice cal-row" style={{ "--u": k.color }}>
                <div className="cal-tile" style={{ "--c": k.color }} aria-hidden="true"><b>{dayNum(i.at)}</b><span>{monthShort(i.at)}</span></div>
                <div>
                  <div className="notice-top">
                    <span className="pill soft" style={{ "--c": k.color }}>{k.label}</span>
                    {i.tag && <span className="pill soft" style={{ "--c": "#7fb48a" }}>{i.tag}</span>}
                    <span className="when">{time(i.at)} · {countdown(i.at)}</span>
                  </div>
                  <h3 className="notice-title"><Link href={i.href || k.href}>{i.title}</Link></h3>
                  {i.place && <p className="audience">{i.place}</p>}
                </div>
              </article>
            );
          })}</div>
        </section>
      ))}

      <section aria-label="My reminders" style={{ marginTop: 28 }}>
        <h2 style={{ fontSize: 16 }}>My reminders</h2>
        {pendingRem.length === 0 ? <p className="audience">No reminders set. Use “Remind me” on any notice, exam, workshop or hackathon.</p> : (
          <ul className="files">{pendingRem.map((r) => (
            <li key={r.id}><span className="file">{r.title} · {new Date(r.remind_at).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })} <RemoveReminder id={r.id} /></span></li>
          ))}</ul>
        )}
      </section>
    </>
  );
}
