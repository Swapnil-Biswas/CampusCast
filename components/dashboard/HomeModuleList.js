import Link from "next/link";
import Countdown from "./Countdown";
import { fmtDate, timeAgo } from "../../lib/dash/meta";

// Cards for one module's items on the home feed. Deadlines show the apply-by date, lost and found show how long ago, and events show the date and time.
export default function HomeModuleList({ items, empty, heading }) {
  if (!items.length) return <div className="empty"><h2>{empty}</h2><p>Nothing is published for this choice right now.</p></div>;
  return (
    <div className="feed" aria-label={heading}>
      {items.map((i) => (
        <Link key={i.id} className="notice" href={i.href} style={{ "--u": "#4F46E5", textDecoration: "none", color: "inherit" }}>
          {i.timed && !i.ended && <Countdown target={new Date(i.countdownAt).getTime()} label={i.countdownLabel} detail={fmtDate(i.countdownAt)} compact />}
          <div className="notice-top">
            <span className="pill soft" style={{ "--c": "#8ec5d6" }}>{i.label}</span>
            {i.timed && i.ended && <span className="pill soft" style={{ "--c": "#9CA3AF" }}>Ended</span>}
            <span className="when">{i.timed ? (i.ended ? `Ended ${fmtDate(i.startsAt)}` : fmtDate(i.countdownAt)) : i.label === "Research" || i.label === "Internship" ? `Apply by ${fmtDate(i.when, false)}` : i.label === "Lost" || i.label === "Found" ? timeAgo(i.when) : fmtDate(i.when)}</span>
          </div>
          <h3 className="notice-title">{i.title}</h3>
          {i.meta && <p className="audience">{i.meta}</p>}
        </Link>
      ))}
    </div>
  );
}
