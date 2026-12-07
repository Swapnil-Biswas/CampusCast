// The "Today" strip on the home feed: everything happening on campus today, and the next deadline.
// Dates are India time. Row-level security applies to every query.
import { rowsForStudent, time12, todayIST } from "../exams/student";

const timeOf = (iso) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
const KIND = {
  exam: { kind: "Exam", color: "#e8603c" },
  examNotice: { kind: "Exam notice", color: "#e8603c" },
  event: { kind: "Cultural event", color: "#c58ad1" },
  workshop: { kind: "Workshop", color: "#7fb48a" },
  hackathon: { kind: "Hackathon", color: "#8ec5d6" },
  research: { kind: "Research", color: "#8ec5d6" },
  internship: { kind: "Internship", color: "#f3b63f" },
  notice: { kind: "Notice", color: "#9CA3AF" },
};

export async function loadToday(supabase, profile) {
  const today = todayIST();
  const dayStart = `${today}T00:00:00+05:30`;
  const dayEnd = new Date(new Date(dayStart).getTime() + 864e5).toISOString();
  const nowIso = new Date().toISOString();
  const inDay = (col) => (q) => q.gte(col, dayStart).lt(col, dayEnd);

  const [events, workshops, hackStart, hackDeadline, examNotices, entries, sem, notices, research, internship, researchToday, internshipToday] = await Promise.all([
    inDay("starts_at")(supabase.from("events").select("id, title, starts_at, venue").eq("status", "published")).order("starts_at").limit(20),
    inDay("starts_at")(supabase.from("workshops").select("id, title, starts_at, venue").eq("status", "published")).order("starts_at").limit(20),
    inDay("starts_at")(supabase.from("hackathons").select("id, title, starts_at").eq("status", "published")).order("starts_at").limit(20),
    inDay("deadline")(supabase.from("hackathons").select("id, title, deadline").eq("status", "published")).order("deadline").limit(20),
    inDay("published_at")(supabase.from("exam_notices").select("id, title, category, published_at").eq("status", "published")).order("published_at").limit(20),
    supabase.from("exam_timetable_entries").select("id, notice_id, department, semester, subject_name, subject_code, exam_date, start_time").eq("exam_date", today).limit(50),
    supabase.rpc("exam_semester"),
    inDay("publish_at")(supabase.from("announcements").select("id, title, category, publish_at").eq("status", "live")).order("publish_at").limit(20),
    supabase.from("research_posts").select("id, title, deadline").eq("status", "published").gte("deadline", today).order("deadline").limit(1),
    supabase.from("internships").select("id, title, deadline").eq("status", "published").gte("deadline", today).order("deadline").limit(1),
    supabase.from("research_posts").select("id, title, deadline").eq("status", "published").eq("deadline", today).limit(20),
    supabase.from("internships").select("id, title, deadline").eq("status", "published").eq("deadline", today).limit(20),
  ]);

  const semester = typeof sem.data === "number" ? sem.data : null;
  const examRows = rowsForStudent(entries.data || [], { branch: profile.branch, semester });
  const items = [
    ...(events.data || []).map((e) => ({ key: `e-${e.id}`, at: e.starts_at, ...KIND.event, title: e.title, meta: [timeOf(e.starts_at), e.venue].filter(Boolean).join(" · "), href: `/dashboard/events/${e.id}` })),
    ...(workshops.data || []).map((w) => ({ key: `w-${w.id}`, at: w.starts_at, ...KIND.workshop, title: w.title, meta: [timeOf(w.starts_at), w.venue].filter(Boolean).join(" · "), href: `/dashboard/workshops/${w.id}` })),
    ...(hackStart.data || []).map((h) => ({ key: `hs-${h.id}`, at: h.starts_at, ...KIND.hackathon, title: `${h.title} starts`, meta: timeOf(h.starts_at), href: `/dashboard/hackathons/${h.id}` })),
    ...(hackDeadline.data || []).map((h) => ({ key: `hd-${h.id}`, at: h.deadline, ...KIND.hackathon, title: `${h.title} registration closes`, meta: timeOf(h.deadline), href: `/dashboard/hackathons/${h.id}` })),
    ...(researchToday.data || []).map((r) => ({ key: `rd-${r.id}`, at: null, ...KIND.research, title: `${r.title} applications close`, meta: "Today", href: `/dashboard/research/${r.id}` })),
    ...(internshipToday.data || []).map((i) => ({ key: `id-${i.id}`, at: null, ...KIND.internship, title: `${i.title} applications close`, meta: "Today", href: `/dashboard/internships/${i.id}` })),
    ...examRows.map((x) => ({ key: `x-${x.id}`, at: x.start_time ? `${today}T${x.start_time}+05:30` : null, ...KIND.exam, title: x.subject_name || x.subject_code || "Exam", meta: x.start_time ? time12(x.start_time) : "Time to be announced", href: "/dashboard/exams" })),
    ...(examNotices.data || []).map((n) => ({ key: `en-${n.id}`, at: null, ...KIND.examNotice, title: n.title, meta: "Published today", href: `/dashboard/exams?tab=${n.category}` })),
    ...(notices.data || []).map((a) => ({ key: `a-${a.id}`, at: a.publish_at, ...KIND.notice, title: a.title, meta: timeOf(a.publish_at), href: `/dashboard?open=${a.id}` })),
  ];
  // Timed items first in time order, then the rest.
  items.sort((a, b) => (a.at ? 0 : 1) - (b.at ? 0 : 1) || (a.at ? new Date(a.at) - new Date(b.at) : 0));

  const deadlines = [
    ...(research.data || []).map((r) => ({ title: r.title, label: "Research applications close", at: r.deadline, href: `/dashboard/research/${r.id}` })),
    ...(internship.data || []).map((i) => ({ title: i.title, label: "Internship applications close", at: i.deadline, href: `/dashboard/internships/${i.id}` })),
  ].sort((a, b) => new Date(a.at) - new Date(b.at));

  return { today, items, next: deadlines[0] || null };
}
