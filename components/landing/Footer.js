import { ArrowRight, Mail } from "lucide-react";

// Opens the visitor's own mail app with one message addressed to both of us.
const CONTACT = "mailto:swapnilbiswas770@gmail.com,lalit71718@gmail.com?subject=CampusCast%3A%20question";

// A tree is a trunk with a few overlapping rounds of leaves.
const Tree = ({ x, s = 1 }) => (
  <g transform={`translate(${x} 160) scale(${s})`}>
    <rect x="-3" y="-44" width="6" height="30" />
    <circle cy="-62" r="22" /><circle cx="-17" cy="-48" r="15" /><circle cx="17" cy="-48" r="16" />
  </g>
);
const Bushes = ({ from, to }) => Array.from({ length: Math.ceil((to - from) / 26) }, (_, i) => (
  <circle key={i} cx={from + i * 26} cy={146 - ((i * 7) % 11)} r={17 + ((i * 5) % 9)} />
));
const windows = (x, y, cols, rows) => Array.from({ length: cols * rows }, (_, i) => (
  <rect key={`${x}-${i}`} x={x + (i % cols) * 17} y={y + Math.floor(i / cols) * 17} width="8" height="9" rx="1" />
));

// The campus skyline that the footer grows out of: library, main block with its clock tower, labs and a notice board.
function Skyline() {
  return (
    <svg className="lp-skyline" viewBox="0 0 1200 160" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <g className="lp-sky-fill">
        <Bushes from={0} to={250} />
        <path d="M262 160V92l56-28 56 28v68z" />
        <rect x="448" y="82" width="116" height="78" /><rect x="636" y="82" width="116" height="78" />
        <rect x="560" y="52" width="80" height="108" /><path d="M552 54l48-30 48 30z" />
        <path d="M598 26V2h2l20 6-20 6v12z" />
        <path d="M826 160V86h38V72h58v14h34v74z" />
        <rect x="1000" y="112" width="52" height="34" rx="3" /><rect x="1006" y="140" width="5" height="20" /><rect x="1041" y="140" width="5" height="20" />
        <Tree x={222} s={1.15} /><Tree x={412} /><Tree x={790} s={0.9} /><Tree x={978} s={1.1} />
        <Bushes from={1070} to={1220} /><Bushes from={380} to={450} /><Bushes from={760} to={830} />
        <rect y="146" width="1200" height="14" />
      </g>
      <g className="lp-sky-line">
        {windows(284, 106, 4, 2)}{windows(462, 96, 6, 3)}{windows(654, 96, 6, 3)}{windows(842, 102, 6, 2)}
        <circle cx="600" cy="70" r="11" /><path d="M600 63v7h6" />
        <path d="M590 146v-22a10 10 0 0 1 20 0v22" />
        <path d="M1008 120h16v10h-16zM1030 119h15v18h-15z" />
      </g>
    </svg>
  );
}

export default function Footer() {
  return (
    <footer className="lp-foot">
      <Skyline />
      <div className="lp-foot-body">
        <div className="lp-wrap lp-foot-in">
          <nav aria-label="Footer">
            <a href="#modules">Features</a><a href="#how">How it works</a><a href="#urgency">Urgency</a><a href="#platform">Under the hood</a><a href="#join">Join the pilot</a>
          </nav>
          <div className="lp-foot-mid">
            <h2>Never miss a notice</h2>
            <p>Exams, workshops, hackathons and lost ID cards, filtered for your department and year.</p>
            {/* Plain GET form: carries the college email over to the sign-up page. */}
            <form action="/signup">
              <input type="email" name="email" required placeholder="College email" aria-label="College email" />
              <button type="submit">Sign up</button>
            </form>
          </div>
          <div className="lp-foot-end">
            <a className="lp-foot-signin" href="/signin">Sign in to your feed <ArrowRight size={16} aria-hidden="true" /></a>
            <p>BMS Institute of Technology<br />and Management<br />Yelahanka, Bengaluru</p>
            <img src="/logo.png" alt="CampusCast" width="72" height="72" className="lp-foot-logo" />
          </div>
        </div>
      </div>
      <div className="lp-foot-bar">
        <div className="lp-wrap">
          <p>© CampusCast · Made for students, by students.</p>
          <nav aria-label="Legal"><a className="lp-foot-contact" href={CONTACT}><Mail size={16} aria-hidden="true" />Contact us</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav>
        </div>
        {/* The name, large and faded, sized to the page width. Decoration only. */}
        <div className="lp-wrap">
          <svg className="lp-wordmark" viewBox="0 0 1000 178" aria-hidden="true" focusable="false">
            <defs>
              <linearGradient id="lp-word-fade" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0.1" stopColor="#f6efe0" stopOpacity="0.2" />
                <stop offset="1" stopColor="#f6efe0" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <text x="0" y="145" textLength="1000" lengthAdjust="spacingAndGlyphs" fill="url(#lp-word-fade)">CampusCast</text>
          </svg>
        </div>
      </div>
    </footer>
  );
}
