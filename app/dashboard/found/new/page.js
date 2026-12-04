import Link from "next/link";
import { requireVerified } from "../../../../lib/dash/ctx";
import { FoundForm } from "../../../../components/dashboard/FoundUI";

export const metadata = { title: "Post an item" };

export default async function NewFoundItem() {
  const { user } = await requireVerified();
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Post an item</h1>
          <p>Add a clear photo and say where and when. You can mark it returned later.</p>
        </div>
        <Link className="btn-s" href="/dashboard/found">Back to lost &amp; found</Link>
      </div>
      <FoundForm userId={user.id} />
    </>
  );
}
