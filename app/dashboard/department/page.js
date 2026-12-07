import { Suspense } from "react";
import Link from "next/link";
import { Upload } from "lucide-react";
import { circularPoster } from "../../../lib/circulars/access";
import { requireVerified } from "../../../lib/dash/ctx";
import { loadFeed, readFilters } from "../../../lib/dash/feed";
import FeedFilters from "../../../components/dashboard/FeedFilters";
import NoticeCard from "../../../components/dashboard/NoticeCard";

export const metadata = { title: "Department notifications" };

export default async function Department({ searchParams }) {
  const f = readFilters(await searchParams);
  const { supabase, user, isSuper, isAdmin } = await requireVerified();
  const [{ list, count, error }, { canPost }] = await Promise.all([
    loadFeed(supabase, user, f, { category: "department" }),
    circularPoster(supabase, user.id, isSuper),
  ]);
  return (
    <>
      <div className="page-head">
        <div><h1>Department notifications</h1><p>Circulars from your department and year. Open one to read the original and see its dates. {count ?? list.length} for you.</p></div>
        <div className="filters">
          {canPost && <Link className="btn" href="/dashboard/department/manage"><Upload size={16} /> Post a circular</Link>}
          {isAdmin && <Link className="btn-s" href="/dashboard/admin/routine"><Upload size={16} /> Upload class routine</Link>}
        </div>
      </div>
      <Suspense fallback={null}><FeedFilters show={["urgency", "year", "unread", "saved"]} /></Suspense>
      {error && <p className="form-msg err" role="alert">{error.message}</p>}
      {list.length === 0 ? (
        <div className="empty"><h2>No circulars right now</h2><p>When your department posts something, it will show up here.</p></div>
      ) : <div className="feed">{list.map((n) => <NoticeCard key={n.id} n={n} openId={f.open} />)}</div>}
    </>
  );
}
