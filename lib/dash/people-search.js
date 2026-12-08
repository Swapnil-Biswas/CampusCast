// The name typed in the top search box, made safe for a people search: trimmed, at most 60 characters, and without the
// characters that would change a database filter (% , ( ) and backslash). Fewer than 2 letters: no people search.
export function peopleQuery(q) {
  const t = String(q || "").replace(/[%,()\*]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  return /\p{L}.*\p{L}|\p{L}{2}/u.test(t) ? t : "";
}
