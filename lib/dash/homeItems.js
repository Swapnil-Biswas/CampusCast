// Items for the home feed's module choices. Each module keeps its own table; these queries follow the same
// "published and current" rules as that module's own page. Row-level security still applies to every query.
export async function loadModuleItems(supabase, key) {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  // Timed items (workshops and events) stay on the list for a week after they end, marked "Ended".
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  // Upcoming first (soonest first), then ended (most recent first).
  const sortTimed = (items) => items.sort((a, b) => (a.ended - b.ended) || (a.ended ? new Date(b.countdownAt) - new Date(a.countdownAt) : new Date(a.countdownAt) - new Date(b.countdownAt)));
  const state = (startsAt, endsAt) => ({ startsAt, countdownAt: startsAt, countdownLabel: "Starts in", ended: new Date(endsAt || startsAt).getTime() < Date.now() });
  // Hackathons: count down to the deadline while registration is open, then to the start. Ended once both have passed.
  const hackState = (starts, deadline) => {
    const now = Date.now(), dl = deadline ? new Date(deadline).getTime() : null, st = new Date(starts).getTime();
    if (dl && dl > now) return { startsAt: starts, countdownAt: deadline, countdownLabel: "Registration closes in", ended: false };
    if (st > now) return { startsAt: starts, countdownAt: starts, countdownLabel: "Starts in", ended: false };
    return { startsAt: starts, countdownAt: starts, countdownLabel: "Ended", ended: true };
  };
  let res;
  switch (key) {
    case "workshops":
      res = await supabase.from("workshops").select("id, title, starts_at, ends_at, venue").eq("status", "published").gte("starts_at", weekAgo).order("starts_at").limit(60);
      return { error: res.error, items: sortTimed((res.data || []).map((w) => ({ id: w.id, href: `/dashboard/workshops/${w.id}`, label: "Workshop", title: w.title, meta: w.venue || "", when: w.starts_at, timed: true, ...state(w.starts_at, w.ends_at) }))) };
    case "hackathons":
      res = await supabase.from("hackathons").select("id, title, theme, starts_at, deadline").eq("status", "published").or(`deadline.gte.${weekAgo},starts_at.gte.${weekAgo}`).order("starts_at").limit(60);
      return { error: res.error, items: sortTimed((res.data || []).map((h) => ({ id: h.id, href: `/dashboard/hackathons/${h.id}`, label: "Hackathon", title: h.title, meta: h.theme || "", when: h.deadline || h.starts_at, timed: true, ...hackState(h.starts_at, h.deadline) }))) };
    case "events":
      res = await supabase.from("events").select("id, title, starts_at, venue").eq("status", "published").gte("starts_at", weekAgo).order("starts_at").limit(60);
      return { error: res.error, items: sortTimed((res.data || []).map((e) => ({ id: e.id, href: `/dashboard/events/${e.id}`, label: "Cultural event", title: e.title, meta: e.venue || "", when: e.starts_at, timed: true, ...state(e.starts_at, null) }))) };
    case "research":
      res = await supabase.from("research_posts").select("id, title, field, deadline").eq("status", "published").gte("deadline", today).order("deadline").limit(60);
      return { error: res.error, items: (res.data || []).map((r) => ({ id: r.id, href: `/dashboard/research/${r.id}`, label: "Research", title: r.title, meta: r.field || "", when: r.deadline })) };
    case "internships":
      res = await supabase.from("internships").select("id, title, organiser, deadline").eq("status", "published").gte("deadline", today).order("deadline").limit(60);
      return { error: res.error, items: (res.data || []).map((i) => ({ id: i.id, href: `/dashboard/internships/${i.id}`, label: "Internship", title: i.title, meta: i.organiser || "", when: i.deadline })) };
    case "found":
      res = await supabase.from("found_items").select("id, kind, name, details, created_at").eq("status", "open").order("created_at", { ascending: false }).limit(60);
      return { error: res.error, items: (res.data || []).map((f) => ({ id: f.id, href: `/dashboard/found/${f.id}`, label: f.kind === "lost" ? "Lost" : "Found", title: f.name, meta: f.details.slice(0, 120), when: f.created_at })) };
    default:
      return { items: [], error: null };
  }
}
