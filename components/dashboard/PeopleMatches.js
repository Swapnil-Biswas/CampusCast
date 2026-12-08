import Link from "next/link";
import { ChevronRight, MessageCircle, ShieldCheck, Users } from "lucide-react";
import PersonAvatar from "./PersonAvatar";
import { ROLE_LABEL } from "../../lib/dash/meta";
import { findPeople } from "../../lib/dash/people-find";

// People whose name matches the top search box, shown above the notices when Enter is pressed (see findPeople for who
// can be found). Admins also see people without a shared profile, opening in People & roles.
export default async function PeopleMatches({ supabase, q, isAdmin, isSuper, me }) {
  const { term, people } = await findPeople(supabase, q, { isAdmin, isSuper, limit: 8, me });
  if (!term) return null;

  return (
    <section className="people-hits" aria-label="People">
      <h2><Users size={18} /> People named “{term}”</h2>
      {!people.length ? (
        <p className="muted">Nobody by that name has shared a profile yet. People show up here once they turn on their profile in Connect.</p>
      ) : (
        <ul>
          {people.map((p) => {
            const { href, facts } = p;
            const body = (
              <>
                <PersonAvatar name={p.name} url={p.photo} />
                <span className="ph-text">
                  <b>{p.name || p.email || "No name yet"}</b>
                  <small>{facts || "Details not added yet"}{p.headline ? ` · ${p.headline}` : ""}</small>
                  {isAdmin && (
                    <em>
                      {p.role && p.role !== "student" && <span className="ph-tag"><ShieldCheck size={12} /> {ROLE_LABEL[p.role] || p.role}</span>}
                      {p.status && p.status !== "verified" && <span className="ph-tag warn">{p.status === "pending" ? "Waiting for ID check" : p.status}</span>}
                      {!p.profile && <span className="ph-tag soft">No shared profile</span>}
                    </em>
                  )}
                </span>
                {href && <ChevronRight size={18} className="ph-go" />}
              </>
            );
            return (
              <li key={p.id} className="ph-item">
                {href ? <Link href={href} className="ph-row">{body}</Link> : <div className="ph-row">{body}</div>}
                {p.message && <Link className="btn-s ph-msg" href={p.message} aria-label={`Message ${p.name || "them"}`}><MessageCircle size={16} /><span className="ph-msg-label"> Message</span></Link>}
              </li>
            );
          })}
        </ul>
      )}
      <p className="ph-more"><Link className="link-btn" href={`/dashboard/connect/people?q=${encodeURIComponent(term)}`}>Search everyone in Connect</Link></p>
    </section>
  );
}
