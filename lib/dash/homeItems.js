// Items for the home feed's module choices. Each module keeps its own table; these queries follow the same
// "published and current" rules as that module's own page. Row-level security still applies to every query.
export async function loadModuleItems(supabase, key) {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  let res;
  switch (key) {
    case "workshops":
      res = await supabase.from("workshops").select("id, title, starts_at, venue").eq("status", "published").gte("starts_at", nowIso).order("starts_at").limit(60);
      return { error: res.error, items: (res.data || []).map((w) => ({ id: w.id, href: `/dashboard/workshops/${w.id}`, label: "Workshop", title: w.title, meta: w.venue || "", when: w.starts_at })) };
    case "hackathons":
      res = await supabase.from("hackathons").select("id, title, theme, starts_at, deadline").eq("status", "published").or(`deadline.gte.${nowIso},starts_at.gte.${nowIso}`).order("starts_at").limit(60);
      return { error: res.error, items: (res.data || []).map((h) => ({ id: h.id, href: `/dashboard/hackathons/${h.id}`, label: "Hackathon", title: h.title, meta: h.theme || "", when: h.deadline || h.starts_at })) };
    case "events":
      res = await supabase.from("events").select("id, title, starts_at, venue").eq("status", "published").gte("starts_at", nowIso).order("starts_at").limit(60);
      return { error: res.error, items: (res.data || []).map((e) => ({ id: e.id, href: `/dashboard/events/${e.id}`, label: "Cultural event", title: e.title, meta: e.venue || "", when: e.starts_at })) };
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
