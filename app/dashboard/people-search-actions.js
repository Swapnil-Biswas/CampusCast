"use server";
import { requireVerified } from "../../lib/dash/ctx";
import { findPeople } from "../../lib/dash/people-find";

// Live suggestions under the top search box, as the user types a name.
export async function suggestPeople(q) {
  const { supabase, user, isAdmin, isSuper } = await requireVerified();
  const { people } = await findPeople(supabase, q, { isAdmin, isSuper, limit: 6, me: user.id });
  return people.map(({ id, name, facts, headline, photo, href, message, role, status, profile }) => ({ id, name, facts, headline, photo, href, message, role, status, profile }));
}
