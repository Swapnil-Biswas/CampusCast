import { researchKey } from "./trust.js";

/** The names CampusCast already knows: the programme pages' organisers, the companies on the finder lists and the organisers of published research posts. */
export async function knownOrganisers(supabase) {
  const [{ data: pages }, { data: boards }, { data: posted }] = await Promise.all([
    supabase.from("research_finder_pages").select("organiser"),
    supabase.from("internship_finder_companies").select("name"),
    supabase.from("research_posts").select("organiser").eq("status", "published").limit(2000),
  ]);
  return new Set([...(pages || []).map((p) => p.organiser), ...(boards || []).map((b) => b.name), ...(posted || []).map((p) => p.organiser)].filter(Boolean).map(researchKey));
}

/** The same, from the list the daily job reads (it has the job secret, not an admin's sign-in). */
export const knownFromSources = (src) => new Set([...(src?.pages || []).map((p) => p.organiser), ...(src?.boards || []).map((b) => b.name)].filter(Boolean).map(researchKey));
