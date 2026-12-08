import Words from "./Words";
import Footer from "./Footer";
import { ArrowRight } from "lucide-react";

export default function Join() {
  return (
    <>
      <section className="lp-sec lp-join" id="join">
        <div className="lp-wrap">
         <div className="lp-closing" data-rv>
          {/* The cloud: a soft body with round puffs, floating over the footer skyline. */}
          <div className="lp-puffs" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} />)}</div>
          <p className="eyebrow">Early access</p>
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
      <Footer />
    </>
  );
}
