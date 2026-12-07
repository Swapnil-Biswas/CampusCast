import Link from "next/link";

// The top-of-feed strip: what is on today, and the next deadline.
export default function TodayStrip({ today, items, next }) {
  const dateLabel = new Date(`${today}T12:00:00+05:30`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
  return (
    <section className="today" aria-label="Today">
      <div className="today-head"><h2>Today on campus</h2><span>{dateLabel}{items.length ? ` · ${items.length} ${items.length === 1 ? "thing" : "things"}` : ""}</span></div>
      <div className="today-grid">
        <div className="today-col">
          {items.length ? (
            <ul className="today-list today-scroll">
              {items.map((i) => (
                <li key={i.key}>
                  <Link href={i.href}>
                    <span className="pill soft" style={{ "--c": i.color }}>{i.kind}</span>
                    <b>{i.title}</b>
                    <small>{i.meta}</small>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="audience">Nothing scheduled today.</p>
          )}
        </div>
        {next && (
          <Link className="today-next" href={next.href}>
            <small>Next deadline</small>
            <b>{next.title}</b>
            <span>{next.label} · {new Date(next.at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</span>
          </Link>
        )}
      </div>
    </section>
  );
}
