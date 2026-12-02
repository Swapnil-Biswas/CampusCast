import { features } from "../../lib/data";

// Two slow strips of the nine sections, moving in opposite directions. Pure CSS.
function Row({ items, reverse }) {
  return (
    <div className={"lp-ticker" + (reverse ? " rev" : "")} data-speed={reverse ? "1.06" : "0.94"} aria-hidden="true">
      <div className="lp-ticker-track">
        {[0, 1].map((k) => (
          <ul key={k}>{items.map((t) => <li key={t + k}>{t}</li>)}</ul>
        ))}
      </div>
    </div>
  );
}

export default function Ticker() {
  const items = features.map((f) => f.t);
  return (
    <div className="lp-tickers">
      <Row items={items} />
      <Row items={[...items].reverse()} reverse />
    </div>
  );
}
