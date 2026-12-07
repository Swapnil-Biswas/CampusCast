import Link from "next/link";
import { MessageCircle } from "lucide-react";
import ShopGallery from "../../../../components/dashboard/ShopGallery";
import PersonAvatar from "../../../../components/dashboard/PersonAvatar";
import { photoUrls } from "../../../../lib/profile-details/photos";
import { notFound } from "next/navigation";
import { requireVerified } from "../../../../lib/dash/ctx";
import { FOUND_KINDS } from "../../../../lib/found/validate";
import { signedPhotos } from "../../../../lib/found/recent";
import { OwnControls } from "../../../../components/dashboard/FoundUI";
import { ReportBlock } from "../../../../components/dashboard/Common";
import { fmtDate, timeAgo } from "../../../../lib/dash/meta";

export const metadata = { title: "Lost & found item" };

export default async function FoundItem({ params }) {
  const { id } = await params;
  const { supabase, user, isAdmin } = await requireVerified();
  // A post that is not visible to this person (removed, blocked, or not theirs) is simply not found.
  const { data: item } = await supabase.from("found_items").select("*").eq("id", id).maybeSingle();
  if (!item || (item.status === "removed" && !isAdmin)) notFound();
  const urls = await signedPhotos(supabase, [item.photo_path]);
  const mine = item.author_id === user.id;

  const { data: names } = await supabase.rpc("author_names", { p_ids: [item.author_id] });
  const name = names?.[0]?.full_name || "A student";
  const avatar = (await photoUrls(supabase, [item.author_id])).get(item.author_id);
  const image = urls.get(item.photo_path);

  return (
    <>
      <Link className="btn-s" href="/dashboard/found">Back to lost &amp; found</Link>
      <div className="shop-item">
        <ShopGallery images={image ? [image] : []} alt={item.name} />
        <div className="shop-panel">
          <div className="shop-box">
            <span className="pill soft" style={{ "--c": item.kind === "lost" ? "#e8603c" : "#8ec5d6" }}>{FOUND_KINDS[item.kind]}</span>
            {item.status === "returned" && <span className="pill soft" style={{ "--c": "#d9c8a8" }}>Returned</span>}
            <h1>{item.name}</h1>
            <small>Posted {timeAgo(item.created_at)} · {fmtDate(item.created_at)}</small>
          </div>
          <div className="shop-box"><h2>Where and when</h2><p>{item.details}</p></div>
          <div className="shop-box">
            <div className="shop-seller">
              <PersonAvatar name={name} url={avatar} />
              <div><b>{mine ? "You" : name}</b><small>{item.kind === "lost" ? "Lost this item" : "Found this item"}</small></div>
            </div>
            {mine ? <OwnControls item={item} /> : (
              <>
                {item.status === "open" && <Link className="btn wide" href={`/dashboard/messages?with=${item.author_id}&item=${item.id}`}><MessageCircle size={18} /> Chat with the {item.kind === "lost" ? "owner" : "finder"}</Link>}
                <p className="shop-note">Meet in a public place on campus. Ask for a detail only the real owner would know.</p>
                <ReportBlock kind="found_item" refId={item.id} ownerId={item.author_id} />
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
