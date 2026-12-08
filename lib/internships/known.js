import { companyKey } from "./trust.js";

/** The companies CampusCast already knows: the ones on the finder's list and the ones with a published internship here. */
export async function knownCompanies(supabase) {
  const [{ data: boards }, { data: posted }] = await Promise.all([
    supabase.from("internship_finder_companies").select("name"),
    supabase.from("internships").select("organiser").eq("status", "published").limit(2000),
  ]);
  return new Set([...(boards || []).map((b) => b.name), ...(posted || []).map((p) => p.organiser)].filter(Boolean).map(companyKey));
}
