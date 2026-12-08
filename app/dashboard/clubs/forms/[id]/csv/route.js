import { NextResponse } from "next/server";
import { createClient, getUser } from "../../../../../../lib/supabase/server";
import { isUuid } from "../../../../../../lib/hackathons/validate";
import { entriesCsv } from "../../../../../../lib/clubs/meta";

// The sign-ups as a spreadsheet. The database only hands them to the club's leads and admins.
export async function GET(_req, { params }) {
  const { id } = await params;
  const supabase = await createClient();
  const user = await getUser();
  if (!supabase || !user) return new NextResponse("Please sign in.", { status: 401 });
  if (!isUuid(id)) return new NextResponse("Not found.", { status: 404 });
  const { data: form } = await supabase.from("club_forms").select("id, kind, title, questions").eq("id", id).maybeSingle();
  if (!form) return new NextResponse("Not found.", { status: 404 });
  const { data: entries, error } = await supabase.rpc("club_form_entries", { p_form: id });
  if (error) return new NextResponse("Only the club's leads and admins can download this.", { status: 403 });
  const name = form.title.replace(/[^A-Za-z0-9 -]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "sign-ups";
  return new NextResponse(entriesCsv(form, entries || []), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "no-store" },
  });
}
