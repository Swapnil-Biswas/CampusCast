import Link from "next/link";
import { CalendarClock, Clock, ExternalLink, MapPin, UserRound, Wallet, Building2, FlaskConical, GraduationCap } from "lucide-react";
import Countdown from "./Countdown";
import { daysLeft, fmtDay, isOpen } from "../../lib/opportunities/core";
import { modeLabel, stipendLabel } from "../../lib/internships/rules";
import { branchesFor } from "../../lib/internships/finder";

// Shared by the research and internship pages: the list card, and the full details page.
const deadlineMs = (d) => Date.parse(`${d}T23:59:59+05:30`);
const isImage = (p) => String(p.source_mime || "").startsWith("image/");
const isPdf = (p) => p.source_mime === "application/pdf";
// An internship the finder found and an admin published (dashboard-34).
// Research the finder found (dashboard-35) also shows its trust score.
const FOUND_ON = { unstop: "Found on Unstop", greenhouse: "From the company's job board", lever: "From the company's job board", ashby: "From the company's job board", page: "From the official programme page" };
const isResearch = (p) => "mentor_name" in p;   // only research posts have this column
const foundPill = (p) => FOUND_ON[p.source] && <span className="pill soft" style={{ "--c": "#7fb48a" }}>{FOUND_ON[p.source]} · checked by an admin{isResearch(p) && p.trust_score ? ` · trust ${p.trust_score}/100` : ""}</span>;

function status(p, now) {
  if (!p.deadline) return { text: "No fixed deadline", color: "#d9c8a8" };
  if (!isOpen(p.deadline, now)) return { text: "Deadline passed", color: "#d9c8a8" };
  const left = daysLeft(p.deadline, now);
  return { text: left === 0 ? "Last day today" : `${left} day${left === 1 ? "" : "s"} left`, color: "#7fb48a" };
}

// The facts shown on a card and on the details page. Only what is filled in is shown.
export function factsFor(kind, p, now = new Date()) {
  const list = [];
  if (p.organiser) list.push([Building2, "Organiser", p.organiser]);
  if (kind === "research") {
    if (p.mentor_name) list.push([UserRound, "Mentor or lead", p.mentor_name]);
    if (p.field) list.push([FlaskConical, "Field", p.field]);
    if (p.funding_note) list.push([Wallet, "Funding", p.funding_note]);
  } else {
    if (p.duration) list.push([Clock, "Duration", p.duration]);
    if (p.work_mode) list.push([MapPin, "Work mode", p.work_mode === "remote" ? "Remote" : [modeLabel(p.work_mode), p.location].filter(Boolean).join(" · ")]);
    list.push([Wallet, "Stipend", stipendLabel(p)]);
    // Internships the finder found: which engineering branches the role suits (worked out from its title).
    if (p.source) list.push([GraduationCap, "Suits", branchesFor(p.title, p.description).join(", ")]);
  }
  list.push([CalendarClock, "Apply by", p.deadline ? `${fmtDay(p.deadline)} · ${daysLeft(p.deadline, now) < 0 ? "passed" : "fixed deadline"}` : "No fixed deadline"]);
  return list;
}

export function OpportunityCard({ kind, p, now, href }) {
  const s = status(p, now);
  const open = !p.deadline || isOpen(p.deadline, now);
  const label = kind === "research" ? "Research" : "Internship";
  return (
    <article className={`notice opp-card hk-card${open ? "" : " over"}`} style={{ "--u": open ? "#7fb48a" : "#d9c8a8" }}>
      {isImage(p) && (
        <Link className="hk-thumb" href={href} tabIndex={-1} aria-hidden="true"><img src={`/api/opportunities/file/${p.id}`} alt="" loading="lazy" /></Link>
      )}
      <div className="hk-body">
        <div className="notice-top">
          <span className="pill soft" style={{ "--c": "#8ec5d6" }}>{label}</span>
          {p.organiser && <span className="pill soft" style={{ "--c": "#f3b63f" }}>{p.organiser}</span>}
          <span className="pill soft" style={{ "--c": s.color }}>{s.text}</span>
          {p.read_by_ai && <span className="pill soft" style={{ "--c": "#c58ad1" }}>Read by AI · check details</span>}
          {foundPill(p)}
        </div>
        <h3 className="notice-title"><Link href={href}>{p.title}</Link></h3>
        {p.deadline && open && <Countdown target={deadlineMs(p.deadline)} label="Applications close in" tone="open" />}
        <ul className="hk-facts">
          {factsFor(kind, p, now).slice(0, 4).map(([Icon, , text]) => <li key={text}><Icon size={16} /> <span>{text}</span></li>)}
        </ul>
        <div className="notice-actions">
          <Link className="btn-s" href={href}>Full details</Link>
          {p.link && <a className="btn-s clay" href={p.link} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> Official page</a>}
        </div>
      </div>
    </article>
  );
}

export function OpportunityDetail({ kind, p, now }) {
  const s = status(p, now);
  const open = !p.deadline || isOpen(p.deadline, now);
  return (
    <article className="opp-detail">
      <div className="notice-top">
        <span className="pill soft" style={{ "--c": "#8ec5d6" }}>{kind === "research" ? "Research" : "Internship"}</span>
        <span className="pill soft" style={{ "--c": s.color }}>{s.text}</span>
        {p.status !== "published" && <span className="pill soft" style={{ "--c": "#f3b63f" }}>Draft: only you see this</span>}
        {p.status === "published" && foundPill(p)}
      </div>
      <h2 className="opp-title">{p.title}</h2>
      {p.deadline && open && <Countdown target={deadlineMs(p.deadline)} label="Applications close in" tone="open" />}
      {isImage(p) && <img className="opp-poster" src={`/api/opportunities/file/${p.id}`} alt={`Poster for ${p.title}`} />}
      {isPdf(p) && <p><a className="link-btn" href={`/api/opportunities/file/${p.id}`} target="_blank" rel="noopener noreferrer">Open the PDF it was read from</a></p>}
      <ul className="opp-facts">
        {factsFor(kind, p, now).map(([Icon, label, text]) => (
          <li key={label}><Icon size={16} /><b>{label}</b><span>{text}</span></li>
        ))}
      </ul>
      {p.description && <Section title="About">{p.description}</Section>}
      {p.eligibility && <Section title="Who can apply">{p.eligibility}</Section>}
      {p.how_to_apply && <Section title="How to apply">{p.how_to_apply}</Section>}
      {p.link && (
        <p className="notice-actions">
          <a className="btn clay" href={p.link} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> Open the official page</a>
        </p>
      )}
      {p.source_url && p.source_url !== p.link && (
        <p className="inline-msg">Read from: <a className="link-btn" href={p.source_url} target="_blank" rel="noopener noreferrer">{p.source_url}</a></p>
      )}
      <p><Link className="link-btn" href={kind === "research" ? "/dashboard/research" : "/dashboard/internships"}>← All {kind === "research" ? "research" : "internships"}</Link></p>
    </article>
  );
}

function Section({ title, children }) {
  return (
    <section className="opp-section">
      <h3>{title}</h3>
      <p className="opp-text">{children}</p>
    </section>
  );
}
