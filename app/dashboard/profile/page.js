import { requireVerified } from "../../../lib/dash/ctx";
import { ROLE_LABEL, shortBranch } from "../../../lib/dash/meta";
import { ProfileForm, Unblock } from "../../../components/dashboard/AccountUI";
import { DetailsForm, PasswordForm, PhotoPicker } from "../../../components/dashboard/ProfileSections";
import "./profile.css";

export const metadata = { title: "My profile" };

export default async function Profile() {
  const { supabase, user, profile } = await requireVerified();
  const [{ data: me }, { data: blocks }, { data: follows }, { data: details, error: detailsErr }] = await Promise.all([
    supabase.from("profiles").select("bio,section,skills,interests").eq("id", user.id).maybeSingle(),
    supabase.from("blocks").select("blocked").eq("blocker", user.id),
    supabase.from("club_follows").select("clubs(name)").eq("user_id", user.id),
    supabase.from("student_details").select("*").eq("user_id", user.id).maybeSingle(),
  ]);
  const { data: photo } = details?.photo_path ? await supabase.storage.from("avatars").createSignedUrl(details.photo_path, 3600) : { data: null };
  const ids = (blocks || []).map((b) => b.blocked);
  const { data: names } = ids.length ? await supabase.rpc("author_names", { p_ids: ids }) : { data: [] };
  const nameOf = new Map((names || []).map((n) => [n.id, n.full_name]));

  return (
    <div className="profile">
      <div className="page-head"><div><h1>My profile</h1><p>Your college details come from your verified ID and can only be changed by an admin. The rest is yours to edit.</p></div></div>

      {!detailsErr && <section><PhotoPicker userId={user.id} name={profile.full_name} url={photo?.signedUrl} /></section>}

      <section>
        <h2>College details</h2>
        <dl className="college">
          <dt>Name</dt><dd>{profile.full_name}</dd>
          <dt>College email</dt><dd>{profile.email || user.email}</dd>
          <dt>USN</dt><dd>{profile.usn || "Not on record. Ask an admin to add it."}</dd>
          <dt>Branch</dt><dd>{shortBranch(profile.branch)}</dd>
          <dt>Year</dt><dd>{profile.year}</dd>
          <dt>Role</dt><dd>{ROLE_LABEL[profile.role] || "Student"}</dd>
          <dt>Clubs followed</dt><dd>{(follows || []).map((f) => f.clubs?.name).filter(Boolean).join(", ") || "None yet. Follow clubs on the Cultural events page."}</dd>
        </dl>
      </section>

      <section>
        <h2>About you</h2>
        <ProfileForm p={me || {}} />
      </section>

      <section>
        <h2>Your details</h2>
        {detailsErr
          ? <p className="audience">Photo and personal details are being set up. Please check back soon.</p>
          : <><p className="audience">All optional. Only you can see these details.</p><DetailsForm details={details} /></>}
      </section>

      <section>
        <h2>Password</h2>
        <PasswordForm />
      </section>

      <section>
        <h2>People you blocked</h2>
        {!ids.length ? <p className="audience">Nobody. You can block someone from the Report menu on any post.</p> : (
          <ul className="files">{ids.map((id) => <li key={id}><span className="file">{nameOf.get(id) || "A student"} <Unblock id={id} /></span></li>)}</ul>
        )}
      </section>
    </div>
  );
}
