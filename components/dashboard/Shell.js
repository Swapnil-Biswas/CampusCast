"use client";
import useSidebar from "./useSidebar";
import Tour, { TOUR_EVENT } from "./Tour";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CircleHelp, Globe, LogOut, Menu, MessageCircle, RotateCcw, Search, X } from "lucide-react";
import { NAV, ROLE_LABEL, shortBranch } from "../../lib/dash/meta";
import { NAV_ICONS } from "./icons";
import NotificationBell from "./Bell";
import { signOut } from "../../app/auth/actions";
import { suggestPeople } from "../../app/dashboard/people-search-actions";
import PersonAvatar from "./PersonAvatar";

export default function Shell({ user, unread, unreadMessages = 0, children }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  // Phones: a short placeholder, so "Search" isn't cut to "Searc".
  const [narrow, setNarrow] = useState(false);
  // People suggestions under the search box as a name is typed, like searching for an account in an app.
  const [people, setPeople] = useState([]);
  const [suggest, setSuggest] = useState(false);
  const searchBox = useRef(null);
  useEffect(() => { setOpen(false); setSuggest(false); }, [path]);
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setPeople([]); return; }
    let alive = true;
    const timer = setTimeout(async () => {
      try { const r = await suggestPeople(t); if (alive) setPeople(r || []); } catch { if (alive) setPeople([]); }
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [q]);
  useEffect(() => {
    const close = (e) => { if (searchBox.current && !searchBox.current.contains(e.target)) setSuggest(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 480px)");
    const on = () => setNarrow(m.matches);
    on(); m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  const isAdmin = user.role === "admin" || user.role === "super_admin";
  const groups = NAV.map((g) => ({ ...g, items: g.items.filter((i) => (!i.super || user.role === "super_admin") && (!i.approver || user.role === "super_admin" || user.approver) && (!i.admin || isAdmin || (i.href.endsWith("/compose") && user.leadsClub))) }))
    .filter((g) => g.items.length);
  const active = (i) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/"));
  // The phone's bottom bar. Notes & papers is still in the menu (☰).
  const tabs = ["/dashboard", "/dashboard/calendar", "/dashboard/connect", "/dashboard/messages", "/dashboard/saved"];

  const side = useSidebar();
  const search = (e) => { e.preventDefault(); setSuggest(false); router.push(`/dashboard?q=${encodeURIComponent(q.trim())}`); };

  return (
    <div className="dash">
      <aside className={"dash-side" + (open ? " open" : "") + (side.mini ? " mini" : "") + (side.resizing ? " resizing" : "")} style={{ "--side": `${side.width}px` }} aria-label="Dashboard navigation">
        <Link href="/" className="dash-brand"><img src="/logo.png" alt="" width="36" height="36" className="brand-mark" /><span>Campus<i>Cast</i></span></Link>
        <nav>
          {groups.map((g) => {
            const items = side.sorted(g.group, g.items);
            return (
              <div className="nav-group" key={g.group}>
                <p>{g.group}</p>
                {items.map((i) => {
                  const Icon = NAV_ICONS[i.icon];
                  return <Link key={i.href} href={i.href} className={active(i) ? "on" : ""} aria-current={active(i) ? "page" : undefined} title={side.mini ? i.label : undefined} {...side.item(g.group, items, i.href)}><Icon size={18} /> <span>{i.label}</span></Link>;
                })}
              </div>
            );
          })}
          {side.custom && <button type="button" className="nav-reset" onClick={side.reset} title="Reset menu order"><RotateCcw size={14} /> <span>Reset menu order</span></button>}
        </nav>
        <div className="side-user">
          <Link href="/dashboard/profile" className="avatar" aria-label="Your profile">{user.photo ? <img src={user.photo} alt="" style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }} /> : (user.name || "?").slice(0, 1).toUpperCase()}</Link>
          <Link href="/dashboard/profile" className="who"><b>{user.name}</b><small>{shortBranch(user.branch)} · Year {user.year}{user.role !== "student" ? ` · ${ROLE_LABEL[user.role]}` : ""}</small></Link>
          <form action={signOut}><button className="icon-btn" aria-label="Sign out" title="Sign out"><LogOut size={18} /></button></form>
        </div>
        <div className="side-resize" {...side.handle} />
      </aside>
      {open && <div className="dash-scrim" onClick={() => setOpen(false)} />}

      <div className="dash-body">
        <header className="dash-top">
          <button className="icon-btn dash-burger" aria-label="Open menu" onClick={() => setOpen(true)}><Menu size={22} /></button>
          <form className="dash-search" onSubmit={search} role="search" ref={searchBox}>
            <Search size={18} />
            <input value={q} onChange={(e) => { setQ(e.target.value); setSuggest(true); }} onFocus={() => setSuggest(true)}
              onKeyDown={(e) => { if (e.key === "Escape") setSuggest(false); }}
              placeholder={narrow ? "Search" : "Search people, notices, exams…"} aria-label="Search people and notices"
              aria-expanded={suggest && q.trim().length >= 2} aria-controls="search-suggest" autoComplete="off" />
            {suggest && q.trim().length >= 2 && (
              <div className="search-suggest" id="search-suggest" role="listbox" aria-label="People">
                <p className="ss-head">People</p>
                {!people.length && <p className="ss-none">No one named “{q.trim()}” has shared a profile yet.</p>}
                {people.map((p) => {
                  const inner = (<><PersonAvatar name={p.name} url={p.photo} /><span><b>{p.name || "No name yet"}</b><small>{[p.facts, p.headline].filter(Boolean).join(" · ") || "Details not added yet"}{p.href ? "" : " · no shared profile"}</small></span></>);
                  return (
                    <div key={p.id} className="ss-item">
                      {p.href
                        ? <Link href={p.href} className="ss-row" role="option" aria-selected="false" onClick={() => setSuggest(false)}>{inner}</Link>
                        : <div className="ss-row off" role="option" aria-selected="false" aria-disabled="true">{inner}</div>}
                      {p.message && <Link href={p.message} className="ss-msg" aria-label={`Message ${p.name || "them"}`} title="Message" onClick={() => setSuggest(false)}><MessageCircle size={18} /></Link>}
                    </div>
                  );
                })}
                <button type="submit" className="ss-all"><Search size={15} /> See all results for “{q.trim()}”</button>
              </div>
            )}
          </form>
          <a href="/" className="icon-btn dash-web" aria-label="Visit the website" title="Visit the website"><Globe size={20} /></a>
          <button type="button" className="icon-btn" onClick={() => window.dispatchEvent(new Event(TOUR_EVENT))} aria-label="Take the tour" title="Take the tour"><CircleHelp size={20} /></button>
          <NotificationBell userId={user.id} initialUnread={unread} />
          <Link href="/dashboard/profile" className="avatar sm" aria-label="Your profile">{user.photo ? <img src={user.photo} alt="" style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }} /> : (user.name || "?").slice(0, 1).toUpperCase()}</Link>
        </header>
        <main className="dash-main" id="main">{children}</main>
      </div>

      <Tour userId={user.id} />

      <nav className="tabbar" aria-label="Quick navigation">
        {tabs.map((href) => {
          const item = NAV.flatMap((g) => g.items).find((i) => i.href === href);
          const Icon = NAV_ICONS[item.icon];
          const badge = href === "/dashboard/messages" && unreadMessages > 0 && !active(item) ? unreadMessages : 0;
          return (
            <Link key={href} href={href} className={active(item) ? "on" : ""} aria-label={badge ? `${item.label}, ${badge} unread` : undefined}>
              <span className="tab-icon"><Icon size={20} />{badge > 0 && <i className="tab-badge">{badge > 9 ? "9+" : badge}</i>}</span>
              <span>{item.label.split(" ")[0]}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
