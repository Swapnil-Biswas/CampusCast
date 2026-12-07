import Words from "./Words";
import { ArrowRight } from "lucide-react";

export default function Join() {
  return (
    <>
      <section className="lp-sec lp-join" id="join">
        <div className="lp-wrap">
         <div className="lp-closing" data-rv>
          <p className="eyebrow light">Early access</p>
          <Words className="lp-h2" parts={["Issue no. 1 starts when your campus", { em: "joins." }]} />
          <p className="lp-lede">Join the pilot with your college email. Bring your department, your club and your group chats, and let the notices come to you.</p>
          {/* Plain GET form: carries the college email over to the sign-up page. */}
          <form className="lp-form" action="/signup">
            <input type="email" name="email" required placeholder="college@bmsit.in" aria-label="College email" />
            <button className="lp-btn lp-btn-clay" type="submit">Join the pilot <ArrowRight size={18} aria-hidden="true" /></button>
          </form>
          <small>College emails only. No likes. No feed noise.</small>
         </div>
        </div>
      </section>
      <footer className="lp-foot">
        <div className="lp-wrap lp-foot-in">
          <b className="logo"><img src="/logo.png" alt="" width="36" height="36" className="brand-mark" />Campus<i>Cast</i></b>
          <p>Smart campus announcements. Filtered by department, year, club and urgency.</p>
          <nav aria-label="Footer"><a href="#modules">Features</a><a href="#how">How it works</a><a href="#urgency">Urgency</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a></nav>
        </div>
        <p className="lp-foot-fine">© CampusCast · Made for students, by students.</p>
      </footer>
    </>
  );
}
