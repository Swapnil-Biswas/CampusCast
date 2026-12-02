import Words from "./Words";
import { ShieldCheck } from "lucide-react";
import { engine, trust } from "../../lib/data";

export default function Engine() {
  return (
    <section className="lp-sec" id="platform">
      <div className="lp-wrap">
        <header className="lp-head" data-rv>
          <p className="eyebrow">Under the hood</p>
          <Words className="lp-h2" parts={["One smart engine", { em: "behind" }, "every section."]} />
        </header>
        <ul className="lp-engine">
          {engine.map((e, i) => (
            <li key={e.t} data-rv>
              <span>{String(i + 1).padStart(2, "0")}</span>
              <h3>{e.t}</h3>
              <p>{e.d}</p>
            </li>
          ))}
        </ul>
        <div className="lp-trust" data-rv>
          <p className="eyebrow">Trust and safety</p>
          <ul>{trust.map((t) => <li key={t}><ShieldCheck size={18} aria-hidden="true" />{t}</li>)}</ul>
        </div>
      </div>
    </section>
  );
}
