import { notices, URGENCY_LABELS } from "../../lib/data";

// A small example of what a student's personal feed looks like.
export default function Feed() {
  return (
    <figure className="lp-feed" data-rv data-tilt aria-label="Example of a personal feed">
      <figcaption>Example feed</figcaption>
      <ul className="lp-tags">
        {["Department · CSE", "Year · 2", "Clubs · Coding", "Urgent first"].map((t) => <li key={t}>{t}</li>)}
      </ul>
      <ul className="lp-notices" data-stagger>
        {notices.slice(0, 3).map((n) => (
          <li key={n.id}>
            <span className="lp-pill" data-u={n.u}>{URGENCY_LABELS[n.u]}</span>
            <div><b>{n.t}</b><small>{n.cat} · {n.ago}</small></div>
          </li>
        ))}
      </ul>
    </figure>
  );
}
