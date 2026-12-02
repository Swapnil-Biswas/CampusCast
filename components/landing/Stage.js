import { ArrowRight } from "lucide-react";
import Words from "./Words";
import StageVideo from "./StageVideo";

// Opening stage. Page one is only the tagline; scrolling brings the video up and expands it to
// fill the screen (see StageVideo for the scroll driver and sections.css for the motion).
export default function Stage() {
  return (
    <section className="lp-stage" id="top">
      <div className="lp-pin lp-hero">
        <div className="lp-dots" aria-hidden="true" />
        <div className="lp-shapes" aria-hidden="true">
          <span className="lp-shape s1" style={{ "--d": 34 }}><i /></span>
          <span className="lp-shape s2" style={{ "--d": -26 }}><i /></span>
          <span className="lp-shape s3" style={{ "--d": 20 }}><i /></span>
          <span className="lp-shape s4" style={{ "--d": -40 }}><i /></span>
          <span className="lp-shape s5" style={{ "--d": 28 }}><i /></span>
        </div>
        <div className="lp-hero-in">
          <Words as="h1" className="lp-h1" parts={["Never miss", { em: "what matters." }]} serifLast />
          <p className="lp-tagline">Every notice. The right student. The right moment.</p>
          <p className="lp-hero-body">
            CampusCast turns WhatsApp forwards, notice boards and email threads into one personal feed, ranked by <strong>urgency</strong> and aimed at your <strong>department</strong>, <strong>year</strong> and <strong>clubs</strong>.
          </p>
          <div className="lp-ctas">
            <a href="#join" className="lp-btn lp-btn-dark" data-magnetic>Join with your college email <ArrowRight size={18} aria-hidden="true" /></a>
            <a href="#how" className="lp-btn lp-btn-line">See how it works</a>
          </div>
        </div>
        <StageVideo
          src="/campus-video.mp4"
          poster="/campus-video-poster.jpg"
          label="Campus video"
          caption="Campus in motion. Real corridors, real notice boards, one feed for all of it."
        />
      </div>
    </section>
  );
}
