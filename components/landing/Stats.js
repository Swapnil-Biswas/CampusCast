import Words from "./Words";

// Numbers that describe the product itself (no usage claims). They count up when scrolled into view.
const stats = [
  { n: 9, l: "sections in one app" },
  { n: 4, l: "urgency levels, from Now to FYI" },
  { n: 2, l: "reminders: 24 h and 1 h before" },
  { n: 1, l: "personal feed for everything" },
];

export default function Stats() {
  return (
    <section className="lp-strip">
      <div className="lp-wrap">
        <Words className="lp-h2 lp-strip-h" parts={["Built around how campus", { em: "actually works." }]} />
        <ul className="lp-stats" data-stagger data-speed="0.95">
          {stats.map((s) => (
            <li key={s.l}>
              <b data-countup={s.n}>{s.n}</b>
              <span>{s.l}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
