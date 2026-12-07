import Link from "next/link";
import { requireVerified } from "../../../lib/dash/ctx";
import { FOUND_KINDS, FOUND_TABS, readTab } from "../../../lib/found/validate";
import { signedPhotos } from "../../../lib/found/recent";
import { FoundCard } from "../../../components/dashboard/FoundUI";
import { Tabs } from "../../../components/dashboard/Bits";

export const metadata = { title: "Lost & found" };

export default async function FoundBoard({ searchParams }) {
  const sp = await searchParams;
  const tab = readTab(Array.isArray(sp.tab) ? sp.tab[0] : sp.tab);
  const search = String((Array.isArray(sp.q) ? sp.q[0] : sp.q) || "").replace(/[%,()]/g, "").trim().slice(0, 60);
  const { supabase, user } = await requireVerified();

  // Open posts from everyone, or all of my own posts (any status). Removed posts never show here.
  let q = supabase.from("found_items").select("*").neq("status", "removed").order("created_at", { ascending: false }).limit(60);
  if (tab === "mine") q = q.eq("author_id", user.id);
  else {
    q = q.eq("status", "open");
    if (tab === "lost" || tab === "found") q = q.eq("kind", tab);
  }
  if (search) q = q.ilike("name", `%${search}%`);
  const { data, error } = await q;
  const items = data || [];
  const urls = await signedPhotos(supabase, items.map((i) => i.photo_path));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Lost &amp; found</h1>
          <p>Lost something on campus, or found something? Post a photo with where and when.</p>
        </div>
        <div className="shop-actions">
          <Link className="btn" href="/dashboard/found/new?kind=lost">I lost something</Link>
          <Link className="btn btn-ghost" href="/dashboard/found/new?kind=found">I found something</Link>
        </div>
      </div>
      <div className="shop-toolbar">
      <form className="shop-search" method="get" role="search">
        <input type="search" name="q" defaultValue={search} placeholder="Search for a bottle, ID card, calculator…" aria-label="Search lost and found" />
        {tab !== "all" && <input type="hidden" name="tab" value={tab} />}
        <button className="btn">Search</button>
      </form>
      <Tabs tabs={FOUND_TABS} current={tab} base="/dashboard/found" />
      </div>
      {error && <p className="form-msg err" role="alert">Could not load posts: {error.message}</p>}
      {!items.length ? (
        <div className="empty">
          <h2>{search ? "No items match" : tab === "mine" ? "You have not posted anything" : "Nothing here yet"}</h2>
          <p>{tab === "mine" ? "Lost or found something? Post it so people can help." : `No open ${tab === "all" ? "" : FOUND_KINDS[tab]?.toLowerCase() + " "}items right now.`}</p>
        </div>
      ) : (
        <div className="shop-grid">{items.map((i) => <FoundCard key={i.id} item={i} url={urls.get(i.photo_path)} />)}</div>
      )}
    </>
  );
}
