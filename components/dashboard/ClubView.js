import Link from "next/link";
import { ArrowLeft, CalendarDays, Clock, ExternalLink, Globe, Mail, MapPin, MessageCircle, Pencil, Phone, Plus, Users } from "lucide-react";
import { categoryLabel, formIsOpen, mediaUrl } from "../../lib/clubs/meta";
import { supabaseUrl } from "../../lib/supabase/config";
import { fmtDate } from "../../lib/dash/meta";
import { ClubPost, FollowButton, PostComposer } from "./ClubsUI";
import { ClubBanner, ClubHeroLogo } from "./ClubImages";

const Insta = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" /></svg>;
const LinkedIn = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM9 9h3.8v1.7h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5.6c0-1.3 0-3-1.9-3s-2.1 1.4-2.1 2.9V21H9z" /></svg>;

// A club's page. The data comes from app/dashboard/clubs/[slug]/page.js.
export default function ClubView({ club, canEdit, stats, follow, leads, posts, events, workshops, hackathons, notices, forms }) {
  const followers = (stats || []).find((s) => s.club_id === club.id)?.followers || 0;
  const logo = mediaUrl(supabaseUrl, club.logo_path), banner = mediaUrl(supabaseUrl, club.banner_path);
  const recruitment = (forms || []).find((f) => f.kind === "recruitment" && formIsOpen(f));
  const team = Array.isArray(club.team) ? club.team : [];
  const links = [
    club.instagram_url && { href: club.instagram_url, label: "Instagram", icon: <Insta /> },
    club.linkedin_url && { href: club.linkedin_url, label: "LinkedIn", icon: <LinkedIn /> },
    club.whatsapp_url && { href: club.whatsapp_url, label: "WhatsApp group", icon: <MessageCircle size={16} /> },
    club.website_url && { href: club.website_url, label: "Website", icon: <Globe size={16} /> },
  ].filter(Boolean);
  const coming = [
    ...(events || []).map((e) => ({ key: "e" + e.id, href: `/dashboard/events/${e.id}`, kind: "Event", title: e.title, when: fmtDate(e.starts_at), where: e.venue, at: e.starts_at })),
    ...(workshops || []).map((w) => ({ key: "w" + w.id, href: `/dashboard/workshops/${w.id}`, kind: "Workshop", title: w.title, when: fmtDate(w.starts_at), where: w.venue, at: w.starts_at })),
    ...(hackathons || []).map((h) => ({ key: "h" + h.id, href: `/dashboard/hackathons/${h.id}`, kind: "Hackathon", title: h.title, when: h.deadline ? `Register by ${fmtDate(h.deadline)}` : fmtDate(h.starts_at), at: h.deadline || h.starts_at })),
  ].sort((a, b) => new Date(a.at) - new Date(b.at));

  return (
    <div className="hk-page">
      <Link href="/dashboard/clubs" className="back-link"><ArrowLeft size={16} /> All clubs</Link>

      <section className="club-hero">
        <ClubBanner clubId={club.id} url={banner} pos={club.banner_pos} fit={club.banner_fit} color={club.color} canEdit={canEdit} />
        <div className="club-hero-main">
          <ClubHeroLogo clubId={club.id} name={club.name} url={logo} color={club.color} canEdit={canEdit} />
          <div className="club-hero-text">
            <div className="notice-top">
              <span className="pill soft" style={{ "--c": club.color }}>{categoryLabel(club.category)}</span>
              <span className="inline-msg"><Users size={14} style={{ verticalAlign: "-2px" }} /> {followers} follower{followers === 1 ? "" : "s"}</span>
              {club.founded && <span className="inline-msg">Since {club.founded}</span>}
            </div>
            <h1>{club.name}</h1>
            {club.description && <p className="hk-tagline">{club.description}</p>}
            <div className="notice-actions">
              <FollowButton clubId={club.id} following={Boolean(follow)} big />
              {recruitment && <Link className="btn-s clay" href={`/dashboard/clubs/forms/${recruitment.id}`}>Apply to join</Link>}
              {links.map((l) => <a key={l.label} className="btn-s" href={l.href} target="_blank" rel="noopener noreferrer">{l.icon} {l.label}</a>)}
              {canEdit && <Link className="btn-s" href={`/dashboard/clubs/${club.slug}/edit`}><Pencil size={14} /> Edit page</Link>}
            </div>
          </div>
        </div>
      </section>

      {recruitment && (
        <section className="club-recruit" aria-label="Recruitment">
          <div><b>{club.name} is recruiting.</b> {recruitment.title}{recruitment.closes_at && <> · Closes {fmtDate(recruitment.closes_at)}</>}</div>
          <Link className="btn-s clay" href={`/dashboard/clubs/forms/${recruitment.id}`}>Apply on CampusCast</Link>
        </section>
      )}

      <section className="hk-grid" aria-label="Key details">
        <div className="hk-fact"><span><MapPin size={12} /> Where we meet</span><b>{club.meeting_place || "Not shared yet"}</b></div>
        <div className="hk-fact"><span><Clock size={12} /> When we meet</span><b>{club.meeting_time || "Not shared yet"}</b></div>
        <div className="hk-fact"><span>Faculty coordinator</span><b>{club.faculty_coordinator || "Not shared yet"}</b>{club.faculty_email && <a href={`mailto:${club.faculty_email}`}><Mail size={14} /> {club.faculty_email}</a>}</div>
        {(club.contact_email || club.contact_phone) && (
          <div className="hk-fact"><span>Contact</span>
            {club.contact_email && <a href={`mailto:${club.contact_email}`}><Mail size={14} /> {club.contact_email}</a>}
            {club.contact_phone && <a href={`tel:${club.contact_phone.replace(/[^0-9+]/g, "")}`}><Phone size={14} /> {club.contact_phone}</a>}
          </div>
        )}
      </section>

      <div className="club-cols">
        <div className="club-col-main">
          {(club.about || !canEdit) && (
            <section className="hk-sec">
              <h2>About</h2>
              <p style={{ whiteSpace: "pre-wrap" }}>{club.about || club.description || "This club has not written about itself yet."}</p>
            </section>
          )}

          <section className="hk-sec">
            <h2>How to join</h2>
            {club.join_info ? <p style={{ whiteSpace: "pre-wrap" }}>{club.join_info}</p> : <p className="inline-msg">The club has not shared how to join yet. Follow it to hear when it recruits.</p>}
            {recruitment
              ? <p><Link className="btn-s clay" href={`/dashboard/clubs/forms/${recruitment.id}`}>Apply to join</Link></p>
              : <p className="inline-msg">Applications are not open right now.</p>}
          </section>

          <section className="hk-sec">
            <h2>Updates <small>{(posts || []).length ? "" : "none yet"}</small></h2>
            {canEdit && <PostComposer clubId={club.id} />}
            <div className="club-posts">{(posts || []).map((p) => <ClubPost key={p.id} post={p} canEdit={canEdit} />)}</div>
          </section>
        </div>

        <aside className="club-col-side">
          <section className="hk-sec">
            <h2>Coming up</h2>
            {!coming.length ? <p className="inline-msg">Nothing planned yet.</p> : (
              <ul className="club-coming">
                {coming.map((x) => (
                  <li key={x.key}><Link href={x.href}><small>{x.kind}</small><b>{x.title}</b><span><CalendarDays size={13} /> {x.when}{x.where ? ` · ${x.where}` : ""}</span></Link></li>
                ))}
              </ul>
            )}
          </section>

          <section className="hk-sec">
            <h2>Notices</h2>
            {(notices || []).length ? (
              <ul className="club-coming">
                {notices.map((n) => <li key={n.id}><Link href={`/dashboard?q=${encodeURIComponent(n.title)}`}><b>{n.title}</b><span>{fmtDate(n.publish_at, false)}</span></Link></li>)}
              </ul>
            ) : <p className="inline-msg">{follow ? "No notices yet." : "Follow the club to get its notices."}</p>}
          </section>

          {(team.length > 0 || (leads || []).length > 0) && (
            <section className="hk-sec">
              <h2>People</h2>
              <ul className="club-team">
                {team.map((m, i) => <li key={i}><b>{m.name}</b>{m.role && <small>{m.role}</small>}</li>)}
                {!team.length && (leads || []).map((l) => <li key={l.user_id}><b>{l.full_name}</b><small>Club lead on CampusCast</small></li>)}
              </ul>
            </section>
          )}

          {canEdit && (
            <section className="hk-sec">
              <h2>Sign-up forms</h2>
              <p className="inline-msg">Only you, the other leads and admins see who signed up.</p>
              <ul className="club-coming">
                {(forms || []).map((f) => (
                  <li key={f.id}><Link href={`/dashboard/clubs/forms/${f.id}/entries`}>
                    <small>{f.kind === "event" ? "Event registration" : "Recruitment"} · {f.status === "draft" ? "Draft" : formIsOpen(f) ? "Open" : "Closed"}</small>
                    <b>{f.title}</b><span>See who signed up</span>
                  </Link></li>
                ))}
              </ul>
              <div className="notice-actions" style={{ marginTop: 0 }}>
                <Link className="btn-s" href={`/dashboard/clubs/forms/new?club=${club.id}`}><Plus size={16} /> Recruitment form</Link>
                {(events || []).length > 0 && <Link className="btn-s" href={`/dashboard/clubs/forms/new?club=${club.id}&kind=event`}><Plus size={16} /> Event registration</Link>}
              </div>
              <p className="inline-msg"><ExternalLink size={12} /> Students sign up inside CampusCast. You can download the list as a spreadsheet.</p>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
