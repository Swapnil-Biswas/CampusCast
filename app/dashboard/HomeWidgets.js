import Link from "next/link";
import Board from "../../components/dashboard/Board";
import NoticeCard from "../../components/dashboard/NoticeCard";
import TodayStrip from "../../components/dashboard/TodayStrip";
import ShopCard from "../../components/dashboard/ShopCard";
import { KIND, loadAgenda } from "../../lib/dash/calendar";
import { loadModuleItems } from "../../lib/dash/homeItems";
import { fmtDate, timeAgo } from "../../lib/dash/meta";
import { recentFound } from "../../lib/found/recent";
import { loadToday } from "../../lib/dash/today";
import { price } from "../../lib/shop/chat";

const MODULES = ["workshops", "hackathons", "events", "research", "internships"];

// A short list inside a widget, with a link to the section's own page.
function List({ rows, empty, href, more }) {
  return (
    <>
      {rows.length ? (
        <ul className="widget-list">{rows.map((r) => <li key={r.key}><Link href={r.href}><b>{r.title}</b><small>{r.meta}</small></Link></li>)}</ul>
      ) : <p className="audience">{empty}</p>}
      <Link className="widget-more" href={href}>{more}</Link>
    </>
  );
}

// Loads every widget's contents (row-level security applies to each query), so adding one shows it at once.
export default async function HomeWidgets({ supabase, user, profile, notices, openId }) {
  const [saved, agenda, modules, dept, exams, listings, found, threads, todayInfo] = await Promise.all([
    supabase.from("home_layouts").select("layout").eq("user_id", user.id).maybeSingle(),
    loadAgenda(supabase, user, { days: 30 }),
    Promise.all(MODULES.map((m) => loadModuleItems(supabase, m))),
    supabase.from("announcements").select("id, title, published_at").eq("status", "live").eq("category", "department").order("published_at", { ascending: false }).limit(8),
    supabase.from("exam_notices").select("id, title, category, published_at").eq("status", "published").order("published_at", { ascending: false }).limit(8),
    supabase.from("listings").select("id, title, price, images").eq("status", "active").gt("expires_at", new Date().toISOString()).neq("seller_id", user.id).order("created_at", { ascending: false }).limit(6),
    recentFound(supabase, 6),
    supabase.rpc("my_direct_threads"),
    loadToday(supabase, profile),
  ]);

  const paths = (listings.data || []).map((l) => l.images?.[0]?.path).filter(Boolean);
  const { data: signed } = paths.length ? await supabase.storage.from("listing-images").createSignedUrls(paths, 3600) : { data: [] };
  const picture = new Map((signed || []).filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));

  const mustAck = notices.filter((n) => n.urgency === 0 && !n.acked_at);
  const rest = notices.filter((n) => !mustAck.includes(n)).slice(0, 20);
  const coming = agenda.items.filter((i) => new Date(i.at) >= new Date(Date.now() - 36e5)).slice(0, 10);

  const content = {
    notices: (
      <>
        {mustAck.length > 0 && <section className="banner" aria-label="Needs your acknowledgement"><h2>Needs your acknowledgement</h2><div className="feed">{mustAck.map((n) => <NoticeCard key={n.id} n={n} openId={openId} />)}</div></section>}
        {rest.length ? <div className="feed">{rest.map((n) => <NoticeCard key={n.id} n={n} openId={openId} />)}</div>
          : !mustAck.length && <p className="audience">All quiet for now. New notices show up here the moment they are published.</p>}
      </>
    ),
    today: <TodayStrip today={todayInfo.today} items={todayInfo.items} next={todayInfo.next} />,
    calendar: <List href="/dashboard/calendar" more="Open calendar" empty="Nothing dated in the next 30 days."
      rows={coming.map((i) => ({ key: i.key, href: i.href || KIND[i.kind].href, title: i.title, meta: `${KIND[i.kind].label} · ${fmtDate(i.at)}` }))} />,
    department: <List href="/dashboard/department" more="All department notices" empty="No department notices right now."
      rows={(dept.data || []).map((a) => ({ key: a.id, href: `/dashboard?open=${a.id}`, title: a.title, meta: timeAgo(a.published_at) }))} />,
    exam: <List href="/dashboard/exams" more="All examinations" empty="No examination notices right now."
      rows={(exams.data || []).map((n) => ({ key: n.id, href: `/dashboard/exams?tab=${n.category}`, title: n.title, meta: timeAgo(n.published_at) }))} />,
    market: listings.data?.length ? (
      <div className="shop-grid">{listings.data.map((l) => <ShopCard key={l.id} href={`/dashboard/xchange/${l.id}`} image={picture.get(l.images?.[0]?.path)} alt={l.title} lead={price(l.price)} title={l.title} />)}</div>
    ) : <List rows={[]} href="/dashboard/xchange" more="Open CampusXchange" empty="Nothing for sale right now." />,
    found: <List href="/dashboard/found" more="Open lost and found" empty="No open posts right now."
      rows={found.map((i) => ({ key: i.id, href: `/dashboard/found/${i.id}`, title: i.name, meta: `${i.kind === "lost" ? "Lost" : "Found"} · ${timeAgo(i.created_at)}` }))} />,
    messages: <List href="/dashboard/messages" more="Open messages" empty="No conversations yet."
      rows={(threads.data || []).slice(0, 8).map((t) => ({ key: t.thread_id, href: `/dashboard/messages?t=${t.thread_id}`, title: t.other_name, meta: t.last_body || "No messages yet" }))} />,
  };
  MODULES.forEach((m, n) => {
    const items = modules[n].items.filter((i) => !i.ended).slice(0, 8);
    content[m] = <List href={`/dashboard/${m}`} more={`All ${m === "events" ? "cultural events" : m}`} empty="Nothing open right now."
      rows={items.map((i) => ({ key: i.id, href: i.href, title: i.title, meta: [i.meta, fmtDate(i.when, false)].filter(Boolean).join(" · ") }))} />;
  });

  return <Board userId={user.id} saved={saved.data?.layout ?? null} content={content} />;
}
