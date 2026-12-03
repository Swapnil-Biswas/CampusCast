// Server-side behaviour behind the research and internship actions. Each feature's actions.js calls makeActions(key).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireVerified } from "../dash/ctx";
import { KINDS } from "./kinds";
import { canPost, createDraft, removePost, saveDraft, setStatus } from "./manage";

export function makeActions(key) {
  const kind = KINDS[key];
  const refresh = (id) => {
    revalidatePath(kind.path);
    revalidatePath(`${kind.path}/manage`);
    if (id) revalidatePath(`${kind.path}/manage/${id}`);
  };
  // Verified people only, and only those the database lets post. Everything else is refused with a clear reason.
  async function writer() {
    const ctx = await requireVerified();
    if (!(await canPost(ctx.supabase, kind))) return { error: kind.denied };
    return { ctx };
  }
  return {
    // Used as a form action: a new draft, then straight to its editor.
    async createDraft() {
      const w = await writer();
      if (w.error) redirect(`${kind.path}/manage?err=${encodeURIComponent(w.error)}`);
      const r = await createDraft(w.ctx.supabase, kind, w.ctx.user.id);
      if (r.error) redirect(`${kind.path}/manage?err=${encodeURIComponent(r.error)}`);
      refresh();
      redirect(`${kind.path}/manage/${r.id}`);
    },
    async save({ id, data }) {
      const w = await writer();
      if (w.error) return { error: w.error };
      const r = await saveDraft(w.ctx.supabase, kind, id, data);
      if (r.ok) refresh(id);
      return r;
    },
    async setStatus({ id, status, confirmed }) {
      const w = await writer();
      if (w.error) return { error: w.error };
      const r = await setStatus(w.ctx.supabase, kind, id, status, { confirmed });
      if (r.ok) refresh(id);
      return r;
    },
    async remove(id) {
      const w = await writer();
      if (w.error) return { error: w.error };
      const r = await removePost(w.ctx.supabase, kind, id);
      if (r.ok) refresh();
      return r;
    },
  };
}
