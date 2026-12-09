import { Suspense } from "react";
import Link from "next/link";
import { requireVerified } from "../../lib/dash/ctx";
import { loadFeed, readFilters } from "../../lib/dash/feed";
import { timeAgo } from "../../lib/dash/meta";
import { TAB_LABELS, isOver, rowsForStudent, todayIST } from "../../lib/exams/student";
import { HOME_CATEGORIES, MODULE_KEYS } from "../../lib/dash/homeCategories";
import { loadModuleItems } from "../../lib/dash/homeItems";
import FeedFilters from "../../components/dashboard/FeedFilters";
import NoticeCard from "../../components/dashboard/NoticeCard";
import HomeModuleList from "../../components/dashboard/HomeModuleList";
import TodayStrip from "../../components/dashboard/TodayStrip";
import { loadToday } from "../../lib/dash/today";
import HomeWidgets from "./HomeWidgets";
import "./board.css";
import PeopleMatches from "../../components/dashboard/PeopleMatches";

export const metadata = { title: "Home feed" };

const HEADINGS = Object.fromEntries(HOME_CATEGORIES.map(([v, l]) => [v, l]));

// Loads the Today strip on its own, so the rest of the page does not wait for it.
async function TodayLoader({ supabase, profile }) {
  const t = await loadToday(supabase, profile);
  return <TodayStrip today={t.today} items={t.items} next={t.next} />;
}

// Placeholder boxes in the shape of the widget board while it loads.
function BoardLoading() {
  return (
    <div aria-busy="true" aria-label="Loading your board" style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
      {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skel" style={{ height: 180 }} />)}
    </div>
  );
}

export default async function Home({ searchParams }) {
  const f = readFilters(await searchParams);
  const { supabase, user, profile, isAdmin, isSuper } = await requireVerified();
  const cat = f.category;
  const examMode = cat === "exam";
  const moduleMode = MODULE_KEYS.includes(cat);

  // Each choice loads only its own items. "All" and "Department" use the announcements feed.
  // The Today strip and the widget board load inside <Suspense> below, so the page shows before they finish.
  const [feed, { data: clubs }, exams, mod] = await Promise.all([
    examMode || moduleMode ? Promise.resolve({ list: [] }) : loadFeed(supabase, user, f),
    supabase.from("clubs").select("id,name").order("name"),
    examMode
      ? supabase.from("exam_notices").select("id, title, category, special_kind, academic_year, published_at").eq("status", "published").order("published_at", { ascending: false }).limit(60)
      : Promise.resolve({ data: [] }),
    moduleMode ? loadModuleItems(supabase, cat) : Promise.resolve({ items: [] }),
  ]);
  const { list, count, total, error } = feed;

  // An exam notice is ended once every exam in it (for this student) has passed.
  const examOver = new Map();
  if (examMode && (exams.data || []).length) {
    const ids = exams.data.map((n) => n.id);
    const [{ data: entries }, { data: sem }] = await Promise.all([
      supabase.from("exam_timetable_entries").select("notice_id, department, semester, exam_date").in("notice_id", ids),
      supabase.rpc("exam_semester"),
    ]);
    const semester = typeof sem === "number" ? sem : null;
    const today = todayIST();
    for (const id of ids) {
      const rows = rowsForStudent((entries || []).filter((e) => e.notice_id === id), { branch: profile.branch, semester });
      examOver.set(id, rows.length > 0 && isOver(rows, today));
    }
  }

  const mustAck = list.filter((n) => n.urgency === 0 && !n.acked_at);
  const rest = list.filter((n) => !mustAck.includes(n));
  const unreadCount = list.filter((n) => !n.read_at).length;
  const first = (profile.full_name || "").split(" ")[0] || "there";
  const shown = examMode ? (exams.data || []).length : moduleMode ? mod.items.length : count ?? list.length;
  const filtered = Object.entries(f).some(([k, v]) => k !== "open" && v);
  const noun = HEADINGS[cat] || "notice";
  // With nothing chosen the home page is the student's own board. A filter, a search or a link to one notice shows the list.
  const boardMode = !filtered && !f.open;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hi {first}, here is what matters</h1>
          <p>
            {shown} {examMode || moduleMode ? `${noun.toLowerCase()} item${shown === 1 ? "" : "s"}` : `notice${shown === 1 ? "" : "s"} for you`}
            {!examMode && !moduleMode && ` · ${unreadCount} unread`}
            {!examMode && !moduleMode && total != null && total !== count ? ` · ${total} on campus in total` : ""}
          </p>
        </div>
      </div>

      <Suspense fallback={null}><FeedFilters clubs={clubs || []} categories={HOME_CATEGORIES} /></Suspense>

      {f.q && <PeopleMatches supabase={supabase} q={f.q} isAdmin={isAdmin} isSuper={isSuper} me={user.id} />}

      {!boardMode && <Suspense fallback={<div className="skel" style={{ height: 140, marginBottom: 16 }} aria-label="Loading today" />}><TodayLoader supabase={supabase} profile={profile} /></Suspense>}

      {error && <p className="form-msg err" role="alert">Could not load notices: {error.message}</p>}
      {examMode && exams.error && <p className="form-msg err" role="alert">Could not load examination notices: {exams.error.message}</p>}
      {moduleMode && mod.error && <p className="form-msg err" role="alert">Could not load {noun.toLowerCase()}: {mod.error.message}</p>}

      {boardMode ? (
        <Suspense fallback={<BoardLoading />}>
          <HomeWidgets supabase={supabase} user={user} profile={profile} notices={list} openId={f.open} />
        </Suspense>
      ) : examMode ? (
        (exams.data || []).length === 0 ? (
          <div className="empty"><h2>No examination notices right now</h2><p>Timetables and exam notices for your department appear here once they are published.</p></div>
        ) : (
          <div className="feed">
            {[...exams.data].sort((a, b) => Number(examOver.get(a.id)) - Number(examOver.get(b.id))).map((n) => (
              <Link key={n.id} className="notice" href={`/dashboard/exams?tab=${n.category}`} style={{ "--u": "#e8603c", textDecoration: "none", color: "inherit", opacity: examOver.get(n.id) ? 0.7 : 1 }}>
                <div className="notice-top">
                  <span className="pill soft" style={{ "--c": "#e8603c" }}>{TAB_LABELS[n.category] || "Examination"}</span>
                  {examOver.get(n.id) && <span className="pill soft" style={{ "--c": "#9CA3AF" }}>Ended</span>}
                  {n.special_kind && <span className="pill soft" style={{ "--c": "#f3b63f" }}>{n.special_kind}</span>}
                  <span className="when">{timeAgo(n.published_at)}</span>
                </div>
                <h3 className="notice-title">{n.title}</h3>
                {n.academic_year && <p className="audience">Academic year {n.academic_year}</p>}
              </Link>
            ))}
          </div>
        )
      ) : moduleMode ? (
        <HomeModuleList items={mod.items} empty={`No ${noun.toLowerCase()} right now`} heading={noun} />
      ) : (
        <>
          {mustAck.length > 0 && (
            <section className="banner" aria-label="Needs your acknowledgement">
              <h2>Needs your acknowledgement</h2>
              <div className="feed">{mustAck.map((n) => <NoticeCard key={n.id} n={n} openId={f.open} />)}</div>
            </section>
          )}

          {rest.length === 0 && mustAck.length === 0 ? (
            <div className="empty">
              <h2>{filtered ? "Nothing matches these filters" : "All quiet for now"}</h2>
              <p>{filtered ? "Try clearing a filter or searching for something else." : "New notices from your department and clubs will show up here the moment they are published."}</p>
            </div>
          ) : (
            <div className="feed">{rest.map((n) => <NoticeCard key={n.id} n={n} openId={f.open} />)}</div>
          )}
        </>
      )}
    </>
  );
}
