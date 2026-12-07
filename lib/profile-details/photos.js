// Links to the profile photos of these people, for the ones the viewer may see. An empty map if anything
// goes wrong (or before dashboard-29 has been run), so pages fall back to initials.
export async function photoUrls(supabase, ids) {
  const wanted = [...new Set((ids || []).filter(Boolean))];
  if (!wanted.length) return new Map();
  const { data: rows } = await supabase.rpc("visible_photos", { p_ids: wanted });
  if (!rows?.length) return new Map();
  const { data: signed } = await supabase.storage.from("avatars").createSignedUrls(rows.map((r) => r.photo_path), 3600);
  const byPath = new Map((signed || []).filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));
  return new Map(rows.filter((r) => byPath.has(r.photo_path)).map((r) => [r.user_id, byPath.get(r.photo_path)]));
}
