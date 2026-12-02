import Words from "./Words";
import { urgency } from "../../lib/data";

export default function Urgency() {
  return (
    <section className="lp-sec lp-board" id="urgency">
      <div className="lp-wrap">
        <header className="lp-head" data-rv>
          <p className="eyebrow light">The urgency system</p>
          <Words className="lp-h2" parts={["Urgency decides how", { em: "loudly" }, "we notify."]} />
          <p className="lp-lede">Only admins can mark a notice Now or Today, so when your phone buzzes for one, you can trust it.</p>
        </header>
        <ul className="lp-urg">
          {urgency.map((u, i) => (
            <li key={u.p} data-rv>
              <span className="lp-pill" data-u={i}>{u.p}</span>
              <div><b>{u.name}</b><small>{u.ex}</small><span className="lp-bar" aria-hidden="true"><i style={{ width: `${u.w}%`, background: u.c }} /></span></div>
              <p>{u.how}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
