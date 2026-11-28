// Who may post circulars, for building the screens. The database enforces the same rule (can_post_circular_depts).
// super_admin: every active department, and the whole college. Anyone else: the departments a super-admin ticked for
// them (profiles.circular_depts). `ready` is false while dashboard-14-circulars.sql has not been run.
export async function circularPoster(supabase, userId, isSuper) {
  const [{ data: all }, { data: me, error }] = await Promise.all([
    supabase.from("departments").select("name, code").eq("active", true).order("sort"),
    supabase.from("profiles").select("circular_depts").eq("id", userId).maybeSingle(),
  ]);
  const list = all || [];
  const mine = new Set(me?.circular_depts || []);
  const departments = isSuper ? list : list.filter((d) => mine.has(d.name));
  return { departments, canPost: !error && (isSuper || departments.length > 0), ready: !error };
}
