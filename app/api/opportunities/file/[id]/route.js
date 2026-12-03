import { createClient, getUser } from "../../../../../lib/supabase/server";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The poster (or PDF) a research or internship post was read from. Row-level security decides who can see the post,
// and the storage rules decide who can read the file, so a draft's poster is never shown to students.
export async function GET(_req, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const user = await getUser();
  if (!supabase || !user || !UUID.test(id)) return new Response("Not found", { status: 404 });

  const { data: research } = await supabase.from("research_posts").select("source_path, source_mime").eq("id", id).maybeSingle();
  const { data: internship } = research ? { data: null } : await supabase.from("internships").select("source_path, source_mime").eq("id", id).maybeSingle();
  const post = research || internship;
  if (!post?.source_path) return new Response("Not found", { status: 404 });

  const { data: file, error } = await supabase.storage.from("opportunity-files").download(post.source_path);
  if (error || !file) return new Response("Not found", { status: 404 });
  return new Response(file, {
    headers: {
      "content-type": post.source_mime || "application/octet-stream",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-disposition": "inline",
    },
  });
}
