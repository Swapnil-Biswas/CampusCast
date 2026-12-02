import Words from "./Words";

const faqs = [
  { q: "Who can post notices?", a: "Faculty, department admins and club leads. Only admins can mark a notice Now or Today, so when your phone buzzes for one, you can trust it." },
  { q: "Will I get spammed?", a: "No. Alerts follow urgency: Now and Today push instantly, while Soon and FYI wait in your feed and digests. Posts are rate-limited and every one has a report button." },
  { q: "Who sees my contact details?", a: "Nobody, until both of you accept a Connect or mentor request. You can report and block any profile." },
  { q: "Do I need a special email?", a: "You sign up with your college email, and it is verified before you get in. That keeps CampusCast campus-only." },
  { q: "Can I delete my data?", a: "Yes, any time, from your profile." },
];

export default function Faq() {
  return (
    <section className="lp-sec lp-cream" id="faq">
      <div className="lp-wrap lp-faq">
        <header className="lp-head" data-rv>
          <p className="eyebrow">Questions</p>
          <Words className="lp-h2" parts={["Things students", { em: "ask first." }]} />
        </header>
        <div className="lp-faq-list">
          {faqs.map((f) => (
            <details key={f.q} data-rv>
              <summary>{f.q}<span aria-hidden="true" /></summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
