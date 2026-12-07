// The "Today" strip on the home feed: what is on today (exams, events, workshops) and the next deadline.
// Dates are India time. Row-level security applies to every query.
import { rowsForStudent, time12, todayIST } from "../exams/student";

const timeOf = (iso) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export async function loadToday(supabase, profile) {
  const today = todayIST();
  const dayStart = `${today}T00:00:00+05:30`;
  const dayEnd = new Date(new Date(dayStart).getTime() + 864e5).toISOString();
  const nowIso = new Date().toISOString();

  const [events, workshops, entries, sem, hackathon, research, internship] = await Promise.all([
    supabase.from("events").select("id, title, starts_at, venue").eq("status", "published").gte("starts_at", dayStart).lt("starts_at", dayEnd).order("starts_at").limit(10),
    supabase.from("workshops").select("id, title, starts_at, venue").eq("status", "published").gte("starts_at", dayStart).lt("starts_at", dayEnd).order("starts_at").limit(10),
    supabase.from("exam_timetable_entries").select("id, notice_id, department, semester, subject_name, subject_code, exam_date, start_time").eq("exam_date", today).limit(50),
    supabase.rpc("exam_semester"),
    supabase.from("hackathons").select("id, title, deadline").eq("status", "published").gte("deadline", nowIso).order("deadline").limit(1),
    supabase.from("research_posts").select("id, title, deadline").eq("status", "published").gte("deadline", today).order("deadline").limit(1),
    supabase.from("internships").select("id, title, deadline").eq("status", "published").gte("deadline", today).order("deadline").limit(1),
  ]);

  const semester = typeof sem.data === "number" ? sem.data : null;
  const items = [
    ...(events.data || []).map((e) => ({ key: `e-${e.id}`, kind: "Cultural event", color: "#c58ad1", title: e.title, meta: [timeOf(e.starts_at), e.venue].filter(Boolean).join(" · "), href: `/dashboard/events/${e.id}` })),
    ...(workshops.data || []).map((w) => ({ key: `w-${w.id}`, kind: "Workshop", color: "#7fb48a", title: w.title, meta: [timeOf(w.starts_at), w.venue].filter(Boolean).join(" · "), href: `/dashboard/workshops/${w.id}` })),
    ...rowsForStudent(entries.data || [], { branch: profile.branch, semester }).map((x) => ({ key: `x-${x.id}`, kind: "Exam", color: "#e8603c", title: x.subject_name || x.subject_code || "Exam", meta: x.start_time ? time12(x.start_time) : "Time to be announced", href: "/dashboard/exams" })),
  ];

  const deadlines = [
    ...(hackathon.data || []).map((h) => ({ title: h.title, label: "Hackathon registration closes", at: h.deadline, href: `/dashboard/hackathons/${h.id}` })),
    ...(research.data || []).map((r) => ({ title: r.title, label: "Research applications close", at: r.deadline, href: `/dashboard/research/${r.id}` })),
    ...(internship.data || []).map((i) => ({ title: i.title, label: "Internship applications close", at: i.deadline, href: `/dashboard/internships/${i.id}` })),
  ].sort((a, b) => new Date(a.at) - new Date(b.at));

  return { today, items: items.slice(0, 6), next: deadlines[0] || null };
}
