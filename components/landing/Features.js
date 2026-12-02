import Words from "./Words";
import { BookOpen, Building2, Code2, Drama, FileText, HeartHandshake, Presentation, Repeat2, Users } from "lucide-react";
import { features } from "../../lib/data";

const ICONS = { BookOpen, Building2, Code2, Drama, FileText, HeartHandshake, Presentation, Repeat2, Users };

export default function Features() {
  return (
    <section className="lp-sec lp-cream" id="modules">
      <div className="lp-wrap">
        <header className="lp-head" data-rv>
          <p className="eyebrow">Nine sections, one platform</p>
          <Words className="lp-h2" parts={["Everything campus life runs on,", { em: "in one place." }]} />
          <p className="lp-lede">Official circulars, events and community tools share one feed, one login and one notification system.</p>
        </header>
        <div className="lp-grid">
          {features.map((f, i) => {
            const Icon = ICONS[f.icon];
            return (
              <article className="lp-card" data-rv data-tilt key={f.n} data-c={i % 4}>
                <div className="lp-card-top">
                  <span className="lp-icon"><Icon size={22} aria-hidden="true" /></span>
                  <span className="lp-meta">{f.g}</span>
                </div>
                <h3>{f.t}</h3>
                <p>{f.h}</p>
                <ul>{f.b.map((b) => <li key={b}>{b}</li>)}</ul>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
