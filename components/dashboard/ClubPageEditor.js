"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveClubPage } from "../../app/dashboard/clubs/actions";
import { ClubPicture } from "./ClubImages";
import { CLUB_CATEGORIES } from "../../lib/clubs/meta";
import "../../app/dashboard/clubs.css";

function Field({ id, label, help, children }) {
  return <div className="field"><label htmlFor={id}>{label}</label>{children}{help && <small>{help}</small>}</div>;
}

export default function ClubPageEditor({ club, isAdmin }) {
  const router = useRouter();
  const [v, setV] = useState(club);
  const [msg, setMsg] = useState(null);
  const [pending, start] = useTransition();
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const text = (k, label, props = {}) => <Field id={`ce-${k}`} label={label} help={props.help}><input id={`ce-${k}`} type="text" value={v[k]} onChange={set(k)} placeholder={props.ph} maxLength={props.max} /></Field>;
  const area = (k, label, props = {}) => <Field id={`ce-${k}`} label={label} help={props.help}><textarea id={`ce-${k}`} value={v[k]} onChange={set(k)} placeholder={props.ph} maxLength={props.max} style={{ minHeight: props.h || 120 }} /></Field>;

  const save = (e) => {
    e.preventDefault();
    start(async () => {
      const r = await saveClubPage(club.id, v);
      if (r?.error) return setMsg({ err: true, text: r.error });
      setMsg({ text: "Saved. The club page is up to date." });
      router.refresh();
    });
  };

  return (
    <div className="club-editor">
      <section className="hk-sec">
        <h2>Pictures</h2>
        <div className="club-pics">
          <ClubPicture clubId={club.id} kind="logo" url={club.logo} label="Logo (profile picture)" />
          <ClubPicture clubId={club.id} kind="banner" url={club.banner} pos={club.banner_pos} fit={club.banner_fit} label="Banner (background picture)" />
        </div>
      </section>

      <form onSubmit={save} className="club-editor-form">
        <section className="hk-sec">
          <h2>About the club</h2>
          {isAdmin && text("name", "Name", { max: 80, help: "Only admins can rename a club." })}
          <div className="club-two">
            <Field id="ce-category" label="Category"><select id="ce-category" value={v.category} onChange={set("category")}>{CLUB_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></Field>
            <Field id="ce-founded" label="Started in (year)"><input id="ce-founded" type="text" inputMode="numeric" value={v.founded} onChange={set("founded")} placeholder="2019" maxLength={4} /></Field>
            <Field id="ce-color" label="Colour"><input id="ce-color" type="color" value={v.color} onChange={set("color")} /></Field>
          </div>
          {text("description", "One line about the club", { max: 200, ph: "Hackathons, DSA nights and open source sprints." })}
          {area("about", "About", { max: 4000, h: 160, ph: "What the club does, what members learn, past events and wins." })}
        </section>

        <section className="hk-sec">
          <h2>Joining and meetings</h2>
          {area("join_info", "How and when to join", { max: 1500, ph: "We recruit first years every August. Fill in the form, then come for a short talk.", help: "To take applications on CampusCast, open a recruitment form from the club page." })}
          <div className="club-two">
            {text("meeting_place", "Where you meet", { max: 120, ph: "Room 204, CSE block" })}
            {text("meeting_time", "When you meet", { max: 120, ph: "Fridays, 4 to 5 pm" })}
          </div>
        </section>

        <section className="hk-sec">
          <h2>People</h2>
          <div className="club-two">
            {text("faculty_coordinator", "Faculty coordinator", { max: 120, ph: "Dr. A. Kumar" })}
            {text("faculty_email", "Faculty coordinator's email", { max: 120 })}
          </div>
          {area("team", "Office bearers", { h: 130, ph: "President: Asha Rao\nVice President: Ravi K\nTechnical Head: Meera S", help: "One person per line, like Role: Name." })}
        </section>

        <section className="hk-sec">
          <h2>Links and contact</h2>
          <div className="club-two">
            {text("instagram_url", "Instagram", { ph: "https://www.instagram.com/yourclub" })}
            {text("linkedin_url", "LinkedIn", { ph: "https://www.linkedin.com/company/yourclub" })}
            {text("whatsapp_url", "WhatsApp group or channel", { ph: "https://chat.whatsapp.com/..." })}
            {text("website_url", "Website", { ph: "https://..." })}
            {text("contact_email", "Club email", { max: 120 })}
            {text("contact_phone", "Club phone", { max: 20 })}
          </div>
          <small className="inline-msg">To show an Instagram or LinkedIn post, paste its link in Post an update on the club page.</small>
        </section>

        <div className="notice-actions club-save">
          <button className="btn" disabled={pending}>{pending ? "Saving..." : "Save the page"}</button>
          <a className="btn-s ghost" href={`/dashboard/clubs/${club.slug}`}>Cancel</a>
          {msg && <p className={"form-msg" + (msg.err ? " err" : "")} role={msg.err ? "alert" : "status"} style={{ margin: 0 }}>{msg.text}</p>}
        </div>
      </form>
    </div>
  );
}
