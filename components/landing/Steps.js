import Words from "./Words";
import { flow } from "../../lib/data";

export default function Steps() {
  return (
    <section className="lp-sec" id="how">
      <div className="lp-wrap">
        <header className="lp-head" data-rv>
          <p className="eyebrow">How it works</p>
          <Words className="lp-h2" parts={["Publish once. Reach the", { em: "right" }, "students."]} />
          <p className="lp-lede">Three steps from a notice on a desk to a buzz in the right pocket.</p>
        </header>
        <ol className="lp-steps" data-seq>
          {flow.map((f, i) => (
            <li key={f.n} data-c={i} data-rv data-tilt>
              <span>{f.n}</span>
              <h3>{f.t}</h3>
              <p>{f.d}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
