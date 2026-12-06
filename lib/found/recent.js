import { PHOTO_BUCKET } from "./validate";

// Short-lived links for photos. The storage rules decide who gets one: only people who may see the post.
export async function signedPhotos(supabase, paths) {
  const urls = new Map();
  const list = [...new Set(paths.filter(Boolean))];
  if (!list.length) return urls;
  const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(list, 300);
  for (const d of data || []) if (d.signedUrl) urls.set(d.path, d.signedUrl);
  return urls;
}

// The newest open posts, for the home page.
export async function recentFound(supabase, limit = 4) {
  const { data } = await supabase.from("found_items")
    .select("id, kind, name, details, photo_path, status, created_at")
    .eq("status", "open").order("created_at", { ascending: false }).limit(limit);
  const items = data || [];
  const urls = await signedPhotos(supabase, items.map((i) => i.photo_path));
  return items.map((i) => ({ ...i, url: urls.get(i.photo_path) || null }));
}
