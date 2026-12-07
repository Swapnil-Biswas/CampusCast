import Link from "next/link";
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

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{item.name}</h1>
          <p>{FOUND_KINDS[item.kind]} · posted {timeAgo(item.created_at)}{item.status === "returned" ? " · returned" : ""}</p>
        </div>
        <Link className="btn-s" href="/dashboard/found">Back to lost &amp; found</Link>
      </div>
      <article className="notice" style={{ "--u": item.kind === "lost" ? "#e8603c" : "#8ec5d6" }}>
        {urls.get(item.photo_path) && <img src={urls.get(item.photo_path)} alt={item.name} style={{ width: "100%", maxHeight: 420, objectFit: "contain", borderRadius: 10 }} />}
        <h2 style={{ fontFamily: "var(--font-d)", marginTop: 12 }}>Where and when</h2>
        <p style={{ whiteSpace: "pre-line" }}>{item.details}</p>
        <small>{fmtDate(item.created_at)}</small>
        {mine ? <OwnControls item={item} /> : (
          <div className="notice-actions">
            <Link className="btn" href={`/dashboard/messages?with=${item.author_id}`}>Message the {item.kind === "lost" ? "owner" : "finder"}</Link>
            <ReportBlock kind="found_item" refId={item.id} ownerId={item.author_id} />
            <p className="audience" style={{ width: "100%", margin: 0 }}>Messages are text only and visible to the two of you. Your name shows to them.</p>
          </div>
        )}
      </article>
    </>
  );
}
