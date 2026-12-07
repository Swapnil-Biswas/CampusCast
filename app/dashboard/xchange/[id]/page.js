import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, MessageCircle, ShieldCheck } from "lucide-react";
import { requireVerified } from "../../../../lib/dash/ctx";
import { XCHANGE_CATEGORIES as CATEGORIES, XCHANGE_CONDITIONS as CONDITIONS, timeAgo } from "../../../../lib/dash/meta";
import { price } from "../../../../lib/shop/chat";
import { photoUrls } from "../../../../lib/profile-details/photos";
import { OwnListingControls } from "../../../../components/dashboard/XchangeUI";
import { ReportBlock } from "../../../../components/dashboard/Common";
import PersonAvatar from "../../../../components/dashboard/PersonAvatar";
import ShopGallery from "../../../../components/dashboard/ShopGallery";
import ShopCard from "../../../../components/dashboard/ShopCard";

export const metadata = { title: "CampusXchange item" };

export default async function Listing({ params }) {
  const { id } = await params;
  const { supabase, user } = await requireVerified();
  // The database decides who may see a listing; anything hidden from this person is simply not found.
  const { data: l } = await supabase.from("listings").select("*").eq("id", id).maybeSingle();
  if (!l) notFound();
  const mine = l.seller_id === user.id;
  const open = l.status === "active" && new Date(l.expires_at) > new Date();

  const { data: similar } = await supabase.from("listings").select("*").eq("category", l.category).eq("status", "active")
    .gt("expires_at", new Date().toISOString()).neq("id", l.id).neq("seller_id", user.id).order("created_at", { ascending: false }).limit(4);

  const paths = [...(l.images || []).map((i) => i.path), ...(similar || []).map((x) => x.images?.[0]?.path)].filter(Boolean);
  const { data: signed } = paths.length ? await supabase.storage.from("listing-images").createSignedUrls(paths, 3600) : { data: [] };
  const url = new Map((signed || []).filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]));

  const { data: names } = await supabase.rpc("author_names", { p_ids: [l.seller_id] });
  const name = names?.[0]?.full_name || "A student";
  const avatar = (await photoUrls(supabase, [l.seller_id])).get(l.seller_id);

  return (
    <div className="shop-page">
      <nav className="shop-crumbs" aria-label="Breadcrumb">
        <Link href="/dashboard/xchange"><ChevronLeft size={16} /> CampusXchange</Link>
        <span>/ {CATEGORIES[l.category]}</span>
      </nav>
      <div className="shop-item">
        <ShopGallery images={(l.images || []).map((i) => url.get(i.path)).filter(Boolean)} alt={l.title} />
        <div className="shop-panel">
          <div className="shop-box">
            <div className="shop-tags">
              <span className="pill soft" style={{ "--c": "#7fb48a" }}>{CATEGORIES[l.category]}</span>
              <span className="pill soft" style={{ "--c": "#d9c8a8" }}>{CONDITIONS[l.condition]}</span>
              {!open && <span className="pill soft" style={{ "--c": "#bbb" }}>{l.status === "active" ? "expired" : l.status}</span>}
            </div>
            <h1>{l.title}</h1>
            <b className="shop-price">{price(l.price)}</b>
            <p className="shop-when">Listed {timeAgo(l.created_at)}</p>
            <hr className="shop-rule" />
            <div className="shop-seller">
              <PersonAvatar name={name} url={avatar} />
              <div><b>{mine ? "You" : name}</b><small>Seller</small></div>
            </div>
            {mine ? <div className="notice-actions"><OwnListingControls id={l.id} status={l.status} /></div> : (
              <>
                {open ? <Link className="btn wide" href={`/dashboard/messages?with=${l.seller_id}&listing=${l.id}`}><MessageCircle size={18} /> Chat with seller</Link>
                  : <p className="shop-tip">This item is no longer available.</p>}
                <p className="shop-tip"><ShieldCheck size={18} aria-hidden="true" /> Meet in a public place on campus, check the item, and pay in person.</p>
                <div className="shop-foot"><ReportBlock kind="listing" refId={l.id} ownerId={l.seller_id} /></div>
              </>
            )}
          </div>
          {l.description && <div className="shop-box"><h2>Description</h2><p className="shop-text">{l.description}</p></div>}
        </div>
      </div>
      {similar?.length > 0 && (
        <>
          <h2 className="shop-more">Similar items</h2>
          <div className="shop-grid">{similar.map((x) => <ShopCard key={x.id} href={`/dashboard/xchange/${x.id}`} image={url.get(x.images?.[0]?.path)} alt={x.title} badge={CONDITIONS[x.condition]} tone="#f3d58a" lead={price(x.price)} title={x.title} meta={timeAgo(x.created_at)} />)}</div>
        </>
      )}
    </div>
  );
}
