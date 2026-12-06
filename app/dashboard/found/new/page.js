import Link from "next/link";
import { redirect } from "next/navigation";
import { requireVerified } from "../../../../lib/dash/ctx";
import { FOUND_KINDS } from "../../../../lib/found/validate";
import { FoundForm } from "../../../../components/dashboard/FoundUI";

export const metadata = { title: "Post an item" };

// The kind comes from the link the student pressed: /dashboard/found/new?kind=lost or ?kind=found.
export default async function NewFoundItem({ searchParams }) {
  const sp = await searchParams;
  const kind = Array.isArray(sp.kind) ? sp.kind[0] : sp.kind;
  if (!Object.hasOwn(FOUND_KINDS, kind)) redirect("/dashboard/found");
  const { user } = await requireVerified();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{kind === "lost" ? "I lost something" : "I found something"}</h1>
          <p>Add a clear photo and say where and when. You can mark it returned later.</p>
        </div>
        <Link className="btn-s" href="/dashboard/found">Back to lost &amp; found</Link>
      </div>
      <FoundForm userId={user.id} kind={kind} />
    </>
  );
}
