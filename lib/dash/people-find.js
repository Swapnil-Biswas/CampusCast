import { photoUrls } from "../profile-details/photos";
import { shortBranch } from "./meta";
import { peopleQuery } from "./people-search";

// People whose name (or for admins, email or USN) matches a search, for the top search box and the results page.
// Everyone: verified people who chose to share a Connect profile (people_directory keeps blocks and privacy).
// Admins: also everyone else who signed up, like People & roles.
// Each person also gets `message`: a link that opens (or starts) a chat with them, for verified people other than you.
export async function findPeople(supabase, q, { isAdmin = false, isSuper = false, limit = 8, me = null } = {}) {
  const term = peopleQuery(q);
  if (!term) return { term, people: [] };
  const [{ data: shared }, admin] = await Promise.all([
    supabase.rpc("people_directory", { p_type: null, p_q: term, p_dept: null, p_skill: null, p_limit: limit, p_offset: 0 }),
    isAdmin
      ? supabase.from("profiles").select("id, full_name, email, branch, year, role, status, person_type")
          .or(`full_name.ilike.%${term}%,email.ilike.%${term}%,usn.ilike.%${term}%`).order("full_name").limit(limit)
      : Promise.resolve({ data: [] }),
  ]);
  const byId = new Map();
  for (const p of shared || []) byId.set(p.id, { id: p.id, name: p.full_name, branch: p.branch, year: p.year, faculty: p.person_type === "faculty", headline: p.headline || p.designation || null, profile: true, status: "verified", isMe: p.is_me });
  for (const p of admin?.data || []) {
    const had = byId.get(p.id) || { id: p.id, name: p.full_name, branch: p.branch, year: p.year, faculty: p.person_type === "faculty", headline: null, profile: false };
    byId.set(p.id, { ...had, email: p.email, role: p.role, status: p.status });
  }
  const list = [...byId.values()].slice(0, limit);
  const photos = await photoUrls(supabase, list.map((p) => p.id));
  const people = list.map((p) => ({
    ...p,
    photo: photos.get(p.id) || null,
    facts: [p.faculty ? "Faculty" : p.year ? `Year ${p.year}` : null, p.branch ? shortBranch(p.branch) : null].filter(Boolean).join(" · "),
    href: p.profile ? `/dashboard/connect/people/${p.id}` : isSuper ? `/dashboard/admin/people?q=${encodeURIComponent(p.email || p.name || "")}` : null,
    // Only verified people can be messaged (open_direct_thread checks this, and blocks, again).
    message: p.status === "verified" && !p.isMe && p.id !== me ? `/dashboard/messages?with=${p.id}` : null,
  }));
  return { term, people };
}
