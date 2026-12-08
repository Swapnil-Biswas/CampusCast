import Link from "next/link";
import { getPublisher } from "../../../lib/dash/ctx";
import { mediaUrl } from "../../../lib/clubs/meta";
import { supabaseUrl } from "../../../lib/supabase/config";
import { ClubDirectory, ClubPost } from "../../../components/dashboard/ClubsUI";

export const metadata = { title: "Clubs" };

export default async function Clubs() {
  const { supabase, user, ledClubs } = await getPublisher();
  const [{ data: clubs, error }, { data: stats }, { data: follows }, { data: forms }] = await Promise.all([
    supabase.from("clubs").select("id, name, slug, description, color, category, logo_path").order("name"),
    supabase.rpc("club_stats"),
    supabase.from("club_follows").select("club_id").eq("user_id", user.id),
    supabase.from("club_forms").select("id, club_id, closes_at").eq("kind", "recruitment").eq("status", "open").order("created_at", { ascending: false }),
  ]);
  const followed = new Set((follows || []).map((f) => f.club_id));
  const count = new Map((stats || []).map((s) => [s.club_id, s.followers]));
  const now = Date.now();
  const recruiting = new Map();
  for (const f of forms || []) if (!(f.closes_at && new Date(f.closes_at).getTime() <= now) && !recruiting.has(f.club_id)) recruiting.set(f.club_id, f.id);

  const { data: posts } = followed.size
    ? await supabase.from("club_posts").select("id, body, embed_url, link_url, pinned, created_at, club:clubs(name, slug, color)")
      .in("club_id", [...followed]).order("created_at", { ascending: false }).limit(4)
    : { data: [] };

  return (
    <>
      <div className="page-head">
        <div><h1>Clubs</h1><p>Find a club, see what it does, and follow it to hear about its events, updates and recruitment.</p></div>
        {(ledClubs || []).length > 0 && (
          <div className="notice-actions" style={{ marginTop: 0 }}>
            {ledClubs.map((c) => <Link key={c.id} className="btn-s" href={`/dashboard/clubs/${(clubs || []).find((x) => x.id === c.id)?.slug || ""}`}>Your club: {c.name}</Link>)}
          </div>
        )}
      </div>
      {error && <p className="form-msg err">The club pages are not ready yet. An admin needs to run dashboard-33-clubs.sql. ({error.message})</p>}

      {(posts || []).length > 0 && (
        <section className="club-latest" aria-label="From your clubs">
          <h2>From your clubs</h2>
          <div className="club-latest-list">{posts.map((p) => <ClubPost key={p.id} post={p} showClub compact />)}</div>
        </section>
      )}

      <ClubDirectory clubs={(clubs || []).map((c) => ({
        id: c.id, name: c.name, slug: c.slug, description: c.description, color: c.color, category: c.category || "other",
        logo: mediaUrl(supabaseUrl, c.logo_path), followers: count.get(c.id) || 0, following: followed.has(c.id), recruiting: recruiting.get(c.id) || null,
      }))} />
    </>
  );
}
