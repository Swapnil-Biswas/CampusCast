// A small robots.txt reader, so the research finder only reads pages a site allows (RFC 9309).
// Pure parsing and matching (tested in tests/research); `robotsFor` does the one fetch per site.

export const AGENT = "CampusCast-ResearchFinder";

/** robots.txt text -> the rules that apply to us: [{ allow: boolean, path }] (our own group if there is one, else "*"). */
export function rulesFor(txt, agent = AGENT) {
  const groups = [];
  let cur = null, lastWasAgent = false;
  for (const raw of String(txt ?? "").split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase(), val = m[2].trim();
    if (key === "user-agent") {
      if (!lastWasAgent) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur || (key !== "allow" && key !== "disallow")) continue;
    if (key === "disallow" && val === "") continue;                 // "Disallow:" with nothing = allow everything
    cur.rules.push({ allow: key === "allow", path: val });
  }
  const me = agent.toLowerCase();
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && me.startsWith(a)));
  const chosen = mine.length ? mine : groups.filter((g) => g.agents.includes("*"));
  return chosen.flatMap((g) => g.rules);
}

const toRegex = (p) => new RegExp(`^${p.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*").replace(/\\\$$/, "$")}`);

/** May we read this path (with its query)? The longest matching rule wins; on a tie, Allow wins. */
export function allowed(rules, pathAndQuery) {
  const p = pathAndQuery || "/";
  let best = null;
  for (const r of rules || []) {
    if (!r.path || !toRegex(r.path).test(p)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}

/**
 * Fetches a site's robots.txt once and returns a checker. A missing file (4xx) allows everything; a site that cannot be
 * reached or answers 5xx allows nothing (RFC 9309), so the finder then leaves it alone.
 */
export async function robotsFor(fetchImpl, origin, ua, cache = new Map()) {
  if (cache.has(origin)) return cache.get(origin);
  let check;
  try {
    const res = await fetchImpl(`${origin}/robots.txt`, { headers: { "user-agent": ua }, signal: AbortSignal.timeout(15000), redirect: "follow" });
    if (res.status >= 500) check = () => false;
    else if (!res.ok) check = () => true;
    else { const rules = rulesFor(await res.text()); check = (u) => allowed(rules, `${u.pathname}${u.search}`); }
  } catch { check = null; }
  cache.set(origin, check);
  return check;
}
