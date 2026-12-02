import Words from "./Words";
import Feed from "./Feed";
// The problem, then the answer.
export function Problem() {
  return (
    <section className="lp-sec lp-cream">
      <div className="lp-wrap lp-two">
        <article data-rv>
          <p className="eyebrow">Every campus runs on notices</p>
          <Words className="lp-h2" parts={["Thirty students. One teacher.", { em: "One thing" }, "to say."]} />
          <p className="lp-lede">An exam shifts. A hackathon closes tonight. A workshop has ten seats left. Each one has to reach exactly the right people, in time.</p>
        </article>
        <article data-rv>
          <p className="eyebrow">The problem</p>
          <Words className="lp-h2" parts={["40 groups. 300 messages.", { em: "One" }, "exam change."]} />
          <p className="lp-lede">Today notices live in WhatsApp groups, notice boards and email threads. The one that matters gets buried, and half the class finds out too late.</p>
        </article>
      </div>
    </section>
  );
}

export function Meet() {
  return (
    <section className="lp-sec lp-board">
      <div className="lp-wrap lp-two">
        <article data-rv>
          <p className="eyebrow light">Meet CampusCast</p>
          <Words className="lp-h2" parts={["Every notice.", { em: "One feed." }]} />
          <p className="lp-lede">Faculty and club leads publish once. CampusCast ranks it by urgency and delivers it only to the people it is meant for.</p>
        </article>
        <article data-rv>
          <p className="eyebrow light">The right notice, the right student</p>
          <Words className="lp-h2" parts={["Everyone gets", { em: "what's theirs." }]} />
          <p className="lp-lede">Phones light up for CSE Year 2. First-years never see the final-year placement drive. Nobody scrolls through noise to find what counts.</p>
        </article>
      </div>
      <div className="lp-wrap lp-meet-feed" data-speed="1.08"><Feed /></div>
    </section>
  );
}
