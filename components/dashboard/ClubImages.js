"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImageUp, Move, Trash2 } from "lucide-react";
import { removeClubImage, setBannerLayout, uploadClubImage } from "../../app/dashboard/clubs/actions";
import "../../app/dashboard/clubs.css";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX = 8 * 1024 * 1024;
export const IMAGE_HELP = {
  logo: "A square picture works best. It is cropped to a square.",
  banner: "Any photo works. You choose which part shows, or show the whole photo.",
};
// A photo fills the banner only when its shape is close to the banner's (2.2 to 1), so nobody's face is cut off.
// Any other photo (a group photo, a poster, a very wide strip) starts as the whole photo; the lead can still choose Fill.
const fitsBanner = (w, h) => w / h >= 2 && w / h <= 2.6;
const clampPos = (n) => Math.min(100, Math.max(0, Math.round(n)));
const checkFile = (file) => (!TYPES.includes(file.type) ? "Use a JPG, PNG or WebP picture." : file.size > MAX ? "That picture is over 8 MB. Pick a smaller one." : null);
const Msg = ({ msg }) => (msg ? <span className={"club-img-msg" + (msg.err ? " err" : "")} role={msg.err ? "alert" : "status"}>{msg.text}</span> : null);

// A banner picture: fills the frame at the chosen height, or shows the whole photo on a blurred copy of itself.
export function BannerPicture({ src, pos = 40, fit = "cover" }) {
  if (!src) return null;
  if (fit === "contain") {
    return (
      <>
        <img className="club-banner-blur" src={src} alt="" aria-hidden="true" />
        <img className="club-banner-img whole" src={src} alt="" />
      </>
    );
  }
  return <img className="club-banner-img" src={src} alt="" style={{ objectPosition: `50% ${pos}%` }} />;
}

// Shows a banner in its real shape before saving. Drag the picture or use the slider to pick the part that shows.
function BannerDialog({ draft, setDraft, onCancel, onSave, pending, msg }) {
  const ref = useRef(null);
  const frame = useRef(null);
  const drag = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (draft && !d.open) d.showModal();
    if (!draft && d.open) d.close();
  }, [draft]);
  const down = (e) => {
    if (draft?.fit !== "cover") return;
    drag.current = { y: e.clientY, pos: draft.pos, h: frame.current.getBoundingClientRect().height };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    const g = drag.current;
    if (!g) return;
    setDraft((d) => ({ ...d, pos: clampPos(g.pos - ((e.clientY - g.y) / g.h) * 100) }));
  };
  const up = () => { drag.current = null; };

  return (
    <dialog ref={ref} className="club-dialog banner-dialog" aria-labelledby="banner-dialog-title" onCancel={(e) => { e.preventDefault(); onCancel(); }}>
      <header>
        <h2 id="banner-dialog-title">{draft?.file ? "Your new banner" : "Adjust the banner"}</h2>
        <p>This is how it will look on the club page.{draft?.fit === "cover" ? " Drag the picture up or down, or use the slider." : ""}</p>
      </header>
      {draft && (
        <div className="banner-dialog-body">
          <div className="banner-previews">
            <figure>
              <div ref={frame} className={"club-banner preview" + (draft.fit === "cover" ? " draggable" : "")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                <BannerPicture src={draft.src} pos={draft.pos} fit={draft.fit} />
                {draft.fit === "cover" && <span className="banner-drag-hint"><Move size={14} /> Drag</span>}
              </div>
              <figcaption>On a computer</figcaption>
            </figure>
            <figure className="phone-fig">
              <div className="club-banner preview phone"><BannerPicture src={draft.src} pos={draft.pos} fit={draft.fit} /></div>
              <figcaption>On a phone</figcaption>
            </figure>
          </div>
          <fieldset className="banner-fit">
            <legend>How the photo fits</legend>
            <label><input type="radio" name="banner-fit" checked={draft.fit === "cover"} onChange={() => setDraft({ ...draft, fit: "cover" })} /> Fill the banner <small>(you choose the part that shows)</small></label>
            <label><input type="radio" name="banner-fit" checked={draft.fit === "contain"} onChange={() => setDraft({ ...draft, fit: "contain" })} /> Show the whole photo <small>(the sides are filled with a blurred copy)</small></label>
          </fieldset>
          {draft.fit === "cover" && (
            <div className="field">
              <label htmlFor="banner-pos">Which part shows</label>
              <div className="banner-pos-row"><small>Top</small>
                <input id="banner-pos" type="range" min="0" max="100" step="1" value={draft.pos} onChange={(e) => setDraft({ ...draft, pos: Number(e.target.value) })} />
                <small>Bottom</small></div>
            </div>
          )}
        </div>
      )}
      <footer>
        <Msg msg={msg} />
        <button type="button" className="btn-s ghost" disabled={pending} onClick={onCancel}>Cancel</button>
        <button type="button" className="btn small" disabled={pending} onClick={onSave}>{pending ? "Saving..." : draft?.file ? "Save the banner" : "Save"}</button>
      </footer>
    </dialog>
  );
}

// Picks, checks, previews and uploads a club's logo or banner. The server makes a small WebP:
// the logo cropped to a square, the banner kept whole (the page shows the part that was chosen).
function useClubImage(clubId, kind, url, layout = {}) {
  const router = useRouter();
  const input = useRef(null);
  const [preview, setPreview] = useState(null);
  const [shownLayout, setShownLayout] = useState({ pos: layout.pos ?? 40, fit: layout.fit || "cover" });
  const [draft, setDraft] = useState(null);
  const [msg, setMsg] = useState(null);
  const [pending, start] = useTransition();
  useEffect(() => { setPreview(null); }, [url]);
  useEffect(() => { setShownLayout({ pos: layout.pos ?? 40, fit: layout.fit || "cover" }); }, [layout.pos, layout.fit]);

  const upload = (file, extra = {}) => {
    const fd = new FormData(); fd.set("file", file);
    for (const [k, v] of Object.entries(extra)) fd.set(k, String(v));
    return uploadClubImage(clubId, kind, fd);
  };
  const pick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const bad = checkFile(file);
    if (bad) return setMsg({ err: true, text: bad });
    setMsg(null);
    if (kind === "banner") {
            const src = URL.createObjectURL(file);
      const probe = new Image();
      probe.onload = () => setDraft({ file, src, pos: 40, fit: fitsBanner(probe.naturalWidth, probe.naturalHeight) ? "cover" : "contain" });
      probe.onerror = () => setDraft({ file, src, pos: 40, fit: "cover" });
      probe.src = src;
      return;
    }
    setPreview(URL.createObjectURL(file));
    setMsg({ text: "Uploading..." });
    start(async () => {
      const r = await upload(file);
      if (r?.error) { setPreview(null); return setMsg({ err: true, text: r.error }); }
      setMsg({ text: "Logo saved." });
      router.refresh();
    });
  };
  const adjust = () => { setMsg(null); setDraft({ file: null, src: url, pos: shownLayout.pos, fit: shownLayout.fit }); };
  const cancel = () => { if (draft?.file) URL.revokeObjectURL(draft.src); setDraft(null); setMsg(null); };
  const save = () => start(async () => {
    const r = draft.file ? await upload(draft.file, { pos: draft.pos, fit: draft.fit }) : await setBannerLayout(clubId, draft.pos, draft.fit);
    if (r?.error) return setMsg({ err: true, text: r.error });
    if (draft.file) setPreview(draft.src);
    setShownLayout({ pos: draft.pos, fit: draft.fit });
    setDraft(null);
    setMsg({ text: "Banner saved." });
    router.refresh();
  });
  const remove = () => {
    if (!confirm(kind === "logo" ? "Remove the logo?" : "Remove the banner?")) return;
    start(async () => {
      const r = await removeClubImage(clubId, kind);
      if (r?.error) return setMsg({ err: true, text: r.error });
      setPreview(null); setMsg({ text: "Removed." }); router.refresh();
    });
  };
  const choose = () => input.current?.click();
  const fileInput = <input ref={input} type="file" accept={TYPES.join(",")} onChange={pick} hidden aria-hidden="true" tabIndex={-1} />;
  const dialog = kind === "banner"
    ? <BannerDialog draft={draft} setDraft={setDraft} onCancel={cancel} onSave={save} pending={pending} msg={draft ? msg : null} />
    : null;
  return { shown: preview || url, preview, layout: shownLayout, msg: draft ? null : msg, pending, choose, adjust, remove, fileInput, dialog };
}

// The banner at the top of a club page. People who can edit the club get Add / Change / Adjust / Remove on it.
export function ClubBanner({ clubId, url, pos, fit, color, canEdit }) {
  const img = useClubImage(clubId, "banner", url, { pos, fit });
  return (
    <div className={"club-banner" + (img.pending ? " busy" : "")} style={{ background: img.shown ? undefined : `linear-gradient(120deg, ${color}, color-mix(in srgb, ${color} 40%, #fffdf7))` }}>
      <BannerPicture src={img.shown} pos={img.layout.pos} fit={img.layout.fit} />
      {canEdit && (
        <div className="club-banner-tools">
          {img.fileInput}
          <Msg msg={img.msg} />
          {url && <button type="button" className="btn-s" disabled={img.pending} onClick={img.adjust}><Move size={16} /> Adjust</button>}
          <button type="button" className="btn-s" disabled={img.pending} onClick={img.choose}><ImageUp size={16} /> {img.shown ? "Change banner" : "Add a banner"}</button>
          {url && <button type="button" className="btn-s" disabled={img.pending} onClick={img.remove} aria-label="Remove the banner"><Trash2 size={16} /></button>}
        </div>
      )}
      {img.dialog}
    </div>
  );
}

// The logo on a club page. People who can edit the club get a camera button on it.
export function ClubHeroLogo({ clubId, name, url, color, canEdit, size = 96 }) {
  const img = useClubImage(clubId, "logo", url);
  const face = img.shown
    ? <img className="club-logo" src={img.shown} alt="" width={size} height={size} style={{ width: size, height: size }} />
    : <span className="club-logo blank" style={{ width: size, height: size, background: color, fontSize: size * 0.42 }} aria-hidden="true">{name.slice(0, 1)}</span>;
  if (!canEdit) return face;
  return (
    <div className={"club-logo-edit" + (img.pending ? " busy" : "")}>
      {img.fileInput}
      <button type="button" className="club-logo-btn" onClick={img.choose} disabled={img.pending} aria-label={img.shown ? "Change the logo" : "Add a logo"} title={img.shown ? "Change the logo" : "Add a logo"}>
        {face}
        <span className="club-logo-cam"><Camera size={16} /></span>
        {!img.shown && <span className="club-logo-add">Add a logo</span>}
      </button>
      {url && !img.preview && <button type="button" className="link-btn club-logo-remove" disabled={img.pending} onClick={img.remove}>Remove</button>}
      <Msg msg={img.msg} />
    </div>
  );
}

// The same controls as a box, for the Edit page.
export function ClubPicture({ clubId, kind, url, label, pos, fit }) {
  const img = useClubImage(clubId, kind, url, { pos, fit });
  return (
    <div className={"club-pic is-" + kind}>
      <span className="lab">{label}</span>
      {img.fileInput}
      <button type="button" className={"club-pic-box" + (kind === "banner" ? " club-banner" : "")} onClick={img.choose} disabled={img.pending} aria-label={img.shown ? `Change the ${kind}` : `Add a ${kind}`}>
        {img.shown
          ? (kind === "banner" ? <BannerPicture src={img.shown} pos={img.layout.pos} fit={img.layout.fit} /> : <img src={img.shown} alt="" />)
          : <span className="inline-msg"><ImageUp size={18} /><br />{kind === "logo" ? "Add a logo" : "Add a banner"}</span>}
      </button>
      <div className="notice-actions" style={{ marginTop: 0 }}>
        <button type="button" className="btn-s" disabled={img.pending} onClick={img.choose}><ImageUp size={16} /> {img.pending ? "Saving..." : img.shown ? "Change" : "Upload"}</button>
        {kind === "banner" && url && <button type="button" className="btn-s" disabled={img.pending} onClick={img.adjust}><Move size={16} /> Adjust</button>}
        {url && !img.preview && <button type="button" className="btn-s ghost" disabled={img.pending} onClick={img.remove}><Trash2 size={14} /> Remove</button>}
        <Msg msg={img.msg} />
      </div>
      <small>{IMAGE_HELP[kind]} JPG, PNG or WebP, up to 8 MB.</small>
      {img.dialog}
    </div>
  );
}
