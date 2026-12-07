"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { changePassword, saveDetails, setPhoto } from "../../app/dashboard/account-actions";
import { browserClient } from "../../lib/supabase/client";
import { BLOOD_GROUPS, FIELDS, GENDERS, RESIDENCES } from "../../lib/profile-details/details";
import { useAct } from "./Common";

// A square 400px JPEG from the middle of whatever was picked, so uploads stay small.
async function squareJpeg(file) {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(img.width, img.height);
  const canvas = Object.assign(document.createElement("canvas"), { width: 400, height: 400 });
  canvas.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 400, 400);
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("no picture"))), "image/jpeg", 0.85));
}

export function PhotoPicker({ userId, name, url }) {
  const input = useRef(null);
  const router = useRouter();
  const { msg, setMsg, pending, act } = useAct();
  const [busy, setBusy] = useState(false);

  const pick = async (file) => {
    if (!file) return;
    setBusy(true); setMsg("");
    try {
      const blob = await squareJpeg(file);
      const { error } = await browserClient().storage.from("avatars").upload(`${userId}/avatar.jpg`, blob, { upsert: true, contentType: "image/jpeg" });
      if (error) setMsg(error.message);
      else act(() => setPhoto(true), () => router.refresh());
    } catch {
      setMsg("That file couldn't be opened as a picture. Try a JPG or PNG.");
    }
    setBusy(false);
    input.current.value = "";
  };

  return (
    <div className="photo-row">
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img className="photo" src={url} alt="Your profile photo" width="96" height="96" />
        : <span className="photo" aria-hidden="true">{(name || "?").slice(0, 1).toUpperCase()}</span>}
      <div>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
        <div className="notice-actions" style={{ margin: 0 }}>
          <button type="button" className="btn-s" disabled={busy || pending} onClick={() => input.current.click()}>{busy ? "Uploading…" : url ? "Change photo" : "Add a photo"}</button>
          {url && <button type="button" className="btn-s ghost" disabled={busy || pending} onClick={() => act(() => setPhoto(false), () => router.refresh())}>Remove</button>}
        </div>
        <p className="audience">Other verified students can see it, for example in Connect.</p>
        {msg && <p className="form-msg err" role="alert">{msg}</p>}
      </div>
    </div>
  );
}

export function DetailsForm({ details }) {
  const { msg, setMsg, pending, act } = useAct();
  const [v, setV] = useState(() => Object.fromEntries(FIELDS.map((f) => [f, details?.[f] ?? ""])));
  const [saved, setSaved] = useState(false);
  const bind = (k) => ({ id: `d-${k}`, value: v[k], onChange: (e) => { setV((o) => ({ ...o, [k]: e.target.value })); setSaved(false); setMsg(""); } });
  const input = (k, label, props = {}) => <div className="field"><label htmlFor={`d-${k}`}>{label}</label><input type="text" {...props} {...bind(k)} /></div>;
  const select = (k, label, options) => <div className="field"><label htmlFor={`d-${k}`}>{label}</label><select {...bind(k)}><option value="">Not set</option>{options.map((o) => <option key={o}>{o}</option>)}</select></div>;

  return (
    <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); setSaved(false); act(() => saveDetails(v), () => setSaved(true)); }}>
      <h3 className="part">Personal</h3>
      <div className="grid">
        {select("gender", "Gender", GENDERS)}
        {input("date_of_birth", "Date of birth", { type: "date" })}
        {select("blood_group", "Blood group", BLOOD_GROUPS)}
        {input("admission_year", "Year you joined", { inputMode: "numeric", maxLength: 4, placeholder: "2025" })}
      </div>
      <h3 className="part">Contact</h3>
      <div className="grid">
        {input("phone", "Phone number", { type: "tel", maxLength: 20, autoComplete: "tel" })}
        {input("personal_email", "Personal email", { type: "email", maxLength: 120 })}
        {select("residence", "Where you stay", RESIDENCES)}
        {input("city", "City", { maxLength: 60 })}
        {input("state", "State", { maxLength: 60 })}
        {input("pincode", "PIN code", { inputMode: "numeric", maxLength: 6 })}
      </div>
      {input("address", "Address", { maxLength: 300, autoComplete: "street-address" })}
      <h3 className="part">Parent or guardian</h3>
      <div className="grid">
        {input("parent_name", "Name", { maxLength: 80 })}
        {input("parent_phone", "Phone number", { type: "tel", maxLength: 20 })}
      </div>
      {msg && <p className="form-msg err" role="alert">{msg}</p>}
      {saved && !msg && <p className="form-msg ok" role="status">Saved.</p>}
      <div className="notice-actions"><button className="btn" disabled={pending}>Save details</button></div>
    </form>
  );
}

export function PasswordForm() {
  const empty = { current: "", next: "", confirm: "" };
  const { msg, setMsg, pending, act } = useAct();
  const [v, setV] = useState(empty);
  const [saved, setSaved] = useState(false);
  const field = (k, label, autoComplete) => (
    <div className="field"><label htmlFor={`pw-${k}`}>{label}</label><input id={`pw-${k}`} type="password" autoComplete={autoComplete} value={v[k]} onChange={(e) => { setV((o) => ({ ...o, [k]: e.target.value })); setSaved(false); setMsg(""); }} /></div>
  );
  return (
    <form className="form" style={{ maxWidth: 360 }} onSubmit={(e) => { e.preventDefault(); setSaved(false); act(() => changePassword(v), () => { setSaved(true); setV(empty); }); }}>
      {field("current", "Current password", "current-password")}
      {field("next", "New password", "new-password")}
      {field("confirm", "New password again", "new-password")}
      {msg && <p className="form-msg err" role="alert">{msg}</p>}
      {saved && !msg && <p className="form-msg ok" role="status">Password changed.</p>}
      <div className="notice-actions"><button className="btn" disabled={pending}>Change password</button></div>
      <p className="audience">Forgotten your current one? Sign out and use “Forgot password?”.</p>
    </form>
  );
}
