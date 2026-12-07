import Link from "next/link";
import { requireVerified } from "../../../lib/dash/ctx";
import { XCHANGE_CATEGORIES as CATEGORIES, XCHANGE_CONDITIONS as CONDITIONS, timeAgo } from "../../../lib/dash/meta";
import { Chat, ListingForm, Respond } from "../../../components/dashboard/XchangeUI";
import ShopCard from "../../../components/dashboard/ShopCard";
import { price } from "../../../lib/shop/chat";
import { Tabs } from "../../../components/dashboard/Bits";

export const metadata = { title: "CampusXchange" };
const TABS = [["browse", "Browse"], ["mine", "My listings"], ["chats", "Requests & chats"]];

export default async function Xchange({ searchParams }) {
  const sp = await searchParams;
  const one = (v) => (Array.isArray(v) ? v[0] : v) || "";
  const tab = TABS.some(([v]) => v === sp.tab) ? sp.tab : "browse";
  const f = { q: one(sp.q).trim(), category: one(sp.category), max: one(sp.max), sort: one(sp.sort) };
  const link = (category) => { const p = new URLSearchParams(Object.entries({ ...f, category }).filter(([, v]) => v)).toString(); return p ? `/dashboard/xchange?${p}` : "/dashboard/xchange"; };
  const { supabase, user } = await requireVerified();
  const nowIso = new Date().toISOString();

  let q = supabase.from("listings").select("*").limit(60);
  q = tab === "mine" ? q.eq("seller_id", user.id) : q.eq("status", "active").gt("expires_at", nowIso).neq("seller_id", user.id);
  if (f.category) q = q.eq("category", f.category);
  if (f.max) q = q.lte("price", Number(f.max));
  if (f.q) q = q.ilike("title", `%${f.q.replace(/[%,]/g, "")}%`);
  if (f.sort === "low" || f.sort === "high") q = q.order("price", { ascending: f.sort === "low" });
  q = q.order("created_at", { ascending: false });
  const [{ data: listings, error }, { data: sent }, { data: received }] = await Promise.all([
    tab === "chats" ? Promise.resolve({ data: [] }) : q,
    supabase.from("listing_requests").select("*").eq("buyer_id", user.id).order("created_at", { ascending: false }),
    supabase.from("listing_requests").select("*, listings!inner(title,seller_id)").eq("listings.seller_id", user.id).order("created_at", { ascending: false }),
  ]);

  const reqIds = [...(sent || []), ...(received || [])].filter((r) => r.status === "accepted").map((r) => r.id);
  const lIds = [...new Set((sent || []).map((r) => r.listing_id))];
  const [{ data: msgs }, { data: sentListings }] = await Promise.all([
    reqIds.length ? supabase.from("messages").select("*").in("request_id", reqIds).order("created_at") : Promise.resolve({ data: [] }),
    lIds.length ? supabase.from("listings").select("id,title,seller_id").in("id", lIds) : Promise.resolve({ data: [] }),
  ]);
  const people = [...new Set([...(received || []).map((r) => r.buyer_id), ...(sentListings || []).map((l) => l.seller_id), ...(listings || []).map((l) => l.seller_id)])];
  const { data: names } = people.length ? await supabase.rpc("author_names", { p_ids: people }) : { data: [] };
  const who = new Map((names || []).map((p) => [p.id, p]));
  const lById = new Map((sentListings || []).map((l) => [l.id, l]));
  const chatOf = (id) => (msgs || []).filter((m) => m.request_id === id);

  // Photos sit in a private bucket: sign the first image of each listing.
  const photo = new Map();
  await Promise.all((listings || []).filter((l) => l.images?.[0]?.path).map(async (l) => {
    const { data: s } = await supabase.storage.from("listing-images").createSignedUrl(l.images[0].path, 3600);
    if (s) photo.set(l.id, s.signedUrl);
  }));
  const pendingIn = (received || []).filter((r) => r.status === "pending").length;
  // Buyers now chat straight from an item. The old request tab stays only for people who already have requests.
  const tabs = TABS.filter(([v]) => v !== "chats" || sent?.length || received?.length);

  return (
    <>
      <div className="page-head">
        <div><h1>CampusXchange</h1><p>Buy and sell with students on campus. Open an item to chat with the seller.</p></div>
        <ListingForm userId={user.id} />
      </div>
      <Tabs tabs={tabs.map(([v, l]) => [v, v === "chats" && pendingIn ? `${l} (${pendingIn} new)` : l])} current={tab} base="/dashboard/xchange" />

      {tab === "browse" && (
        <div className="shop-toolbar">
          <form className="shop-search" method="get" role="search">
            <input type="search" name="q" defaultValue={f.q} placeholder="Search for books, cycles, lamps…" aria-label="Search listings" />
            <input type="number" name="max" min={0} defaultValue={f.max} placeholder="Max ₹" aria-label="Highest price" />
            <select name="sort" defaultValue={f.sort} aria-label="Sort by"><option value="">Newest first</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
            {f.category && <input type="hidden" name="category" value={f.category} />}
            <button className="btn">Search</button>
          </form>
          <div className="filters">
            {[["", "All"], ...Object.entries(CATEGORIES)].map(([k, l]) => <Link key={k} className={"chip" + (f.category === k ? " on" : "")} href={link(k)}>{l}</Link>)}
            {(f.q || f.category || f.max || f.sort) && <Link className="link-btn" href="/dashboard/xchange">Clear</Link>}
          </div>
        </div>
      )}
      {error && <p className="form-msg err">{error.message}</p>}

      {tab === "chats" ? (
        <div className="feed">
          {!(sent?.length || received?.length) && <div className="empty"><h2>No requests yet</h2><p>Requests you send and receive, and the chats they open, appear here.</p></div>}
          {(received || []).map((r) => (
            <article key={r.id} className="notice" style={{ "--u": r.status === "accepted" ? "#7fb48a" : "#f3b63f" }}>
              <div className="notice-top"><span className="pill soft" style={{ "--c": "#f3b63f" }}>{r.status}</span><span className="when">Buyer request</span></div>
              <h3 className="notice-title">{r.listings.title}</h3>
              <p className="audience">From {who.get(r.buyer_id)?.full_name || "a student"}</p><p>“{r.message}”</p>
              {r.status === "pending" && <div className="notice-actions"><Respond id={r.id} /></div>}
              {r.status === "accepted" && <Chat requestId={r.id} me={user.id} initial={chatOf(r.id)} />}
            </article>
          ))}
          {(sent || []).map((r) => (
            <article key={r.id} className="notice" style={{ "--u": r.status === "accepted" ? "#7fb48a" : "#8ec5d6" }}>
              <div className="notice-top"><span className="pill soft" style={{ "--c": "#8ec5d6" }}>{r.status}</span><span className="when">Your request</span></div>
              <h3 className="notice-title">{lById.get(r.listing_id)?.title || "A listing"}</h3>
              <p className="audience">Seller: {who.get(lById.get(r.listing_id)?.seller_id)?.full_name || "a student"}</p>
              {r.status === "pending" && <p className="inline-msg">Waiting for the seller to accept.</p>}
              {r.status === "declined" && <p className="inline-msg">The seller declined this request.</p>}
              {r.status === "accepted" && <Chat requestId={r.id} me={user.id} initial={chatOf(r.id)} />}
            </article>
          ))}
        </div>
      ) : !listings?.length ? (
        <div className="empty"><h2>{tab === "mine" ? "You have nothing listed" : "No listings match"}</h2><p>{tab === "mine" ? "List a book, cycle or hostel item in under a minute." : "Try a different search, or be the first to list."}</p></div>
      ) : (
        <div className="shop-grid">{listings.map((l) => (
          <ShopCard key={l.id} href={`/dashboard/xchange/${l.id}`} image={photo.get(l.id)} alt={l.title} dim={l.status !== "active"}
            badge={l.status !== "active" ? l.status : CONDITIONS[l.condition]} tone={l.status !== "active" ? "#bbb" : "#f3d58a"}
            lead={price(l.price)} title={l.title}
            meta={`${l.seller_id === user.id ? "You" : who.get(l.seller_id)?.full_name || "A student"} · ${timeAgo(l.created_at)}`} />
        ))}</div>
      )}
    </>
  );
}
