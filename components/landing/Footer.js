import { ArrowRight, Mail } from "lucide-react";

// Opens the visitor's own mail app with one message addressed to both of us.
const CONTACT = "mailto:swapnilbiswas770@gmail.com,lalit71718@gmail.com?subject=CampusCast%3A%20question";

// A tree is a trunk with a few overlapping rounds of leaves.
const Tree = ({ x, s = 1 }) => (
  <g className="lp-g-leaf" transform={`translate(${x} 180) scale(${s})`}>
    <path d="M-4 0l2-46h4l2 46zM-1-30l-12-14 2-2 11 12 11-14 2 2-13 17z" />
    <circle cy="-66" r="21" /><circle cx="-18" cy="-52" r="15" /><circle cx="18" cy="-52" r="16" />
    <circle cx="-11" cy="-69" r="13" /><circle cx="12" cy="-71" r="12" /><circle cx="-27" cy="-45" r="8" /><circle cx="28" cy="-46" r="8" />
  </g>
);
const Palm = ({ x, s = 1 }) => (
  <g transform={`translate(${x} 180) scale(${s})`}>
    <path d="M-3 0q4-36 1-74h5q4 40-1 74z" />
    <path d="M0-74q-18-14-34 2 18-6 33 2zM0-74q18-15 35 1-19-5-34 3zM0-74q-8-22-28-20 17 6 26 22zM0-74q9-23 30-19-18 5-28 21zM0-74q-1-20 5-28 5 14-3 29z" />
  </g>
);
const Lamp = ({ x }) => (
  <g transform={`translate(${x} 180)`}>
    <path d="M-1.5 0v-44h3V0zM-6-44h12l-2-9h-8zM-3-53l3-4 3 4zM-4 0v-5h8v5z" />
    <rect className="lp-sky-lit" x="-3" y="-51" width="6" height="6" />
  </g>
);
// A student walking with a backpack.
const Student = ({ x, flip }) => (
  <g transform={`translate(${x} 180)${flip ? " scale(-1 1)" : ""}`}>
    <circle cy="-23" r="3.6" />
    <path d="M-3.5-18.5h7l1.5 10h-3l3 8.5h-3L-.5-7-3 0h-3l2.500-9zM-3.500-17.500h-3.500v8h3.500z" />
  </g>
);
const Bushes = ({ from, to }) => Array.from({ length: Math.ceil((to - from) / 18) }, (_, i) => (
  <circle key={i} cx={from + i * 18} cy={180 - ((i * 7) % 9)} r={10 + ((i * 5) % 8)} />
));
// Framed windows; every fifth one or so has its light on.
const windows = (x, y, cols, rows, gap = 17) => Array.from({ length: cols * rows }, (_, i) => {
  const wx = x + (i % cols) * gap, wy = y + Math.floor(i / cols) * 18;
  return (
    <g key={`${wx}-${wy}`}>
      <rect className={(i * 7 + x) % 5 === 0 ? "lp-sky-lit" : undefined} x={wx} y={wy} width="9" height="11" rx="1" />
      <path d={`M${wx + 4.5} ${wy}v11M${wx} ${wy + 5}h9M${wx - 1.5} ${wy + 12.5}h12`} />
    </g>
  );
});
const every = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

// The campus skyline that the footer grows out of: library, main block with its clock tower, labs, a notice board and students.
function Skyline() {
  return (
    <svg className="lp-skyline" viewBox="0 0 1200 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      {/* Far away: hills, hostel blocks, clouds and birds. */}
      <g className="lp-sky-far">
        <path d="M0 150q90-52 190-18t190-6q80-44 190-6t210-8q100-40 200 2t220-22v108H0z" />
        <path d="M70 180v-72h44v72zM122 180V94h30v86zM395 180V92h38v88zM760 180V100h26v80zM1085 180V98h40v82zM1132 180v-62h30v62z" />
        <path d="M137 94V80M414 92V78M1105 98V82" stroke="currentColor" strokeWidth="2" />
      </g>
      <g className="lp-sky-cloud">
        <path d="M150 40a12 12 0 0 1 22-7 16 16 0 0 1 29 3 10 10 0 0 1 4 20h-52a8 8 0 0 1-3-16zM930 30a10 10 0 0 1 19-5 14 14 0 0 1 25 3 8 8 0 0 1 3 16h-45a7 7 0 0 1-2-14z" />
      </g>
      <path className="lp-sky-bird" d="M330 46q6-7 11 0 5-7 11 0M362 32q4-5 8 0 4-5 8 0M868 52q5-6 9 0 4-6 9 0" />

      <g className="lp-sky-fill">
        {/* Library: gable roof, ledge and columns. */}
        <path className="lp-g-mid" d="M262 180v-72h-6v-6l62-32 62 32v6h-6v72z" />
        {/* Main block, wings and clock tower. */}
        <path className="lp-g-mid" d="M444 180V98h-4v-8h128v90zM632 180V90h128v8h-4v82z" />
        {every(446, 551, 15).map((x) => <rect key={x} className="lp-g-mid" x={x} y="85" width="7" height="6" />)}
        {every(642, 747, 15).map((x) => <rect key={x} className="lp-g-mid" x={x} y="85" width="7" height="6" />)}
        <path className="lp-g-main" d="M560 180V62h-8v-6l48-28 48 28v6h-8v118z" />
        <path d="M590 36V24h20v12zM586 25l14-11 14 11zM599 15V0h2v15z" />
        <path d="M256 102l62-32 62 32zM552 56l48-28 48 28zM586 25l14-11 14 11z" />
        {/* Labs with a water tank, antenna and solar panels. */}
        <path className="lp-g-soft" d="M826 180V96h38V82h58v14h34v84z" />
        <path d="M932 96V84h-3V74h20v10h-3v12zM878 82V56h2v26zM871 62h16v2h-16zM874 70h10v2h-10z" />
        <path d="M833 96l5-9h20l-5 9z" />
        {/* Notice board. */}
        <path d="M998 134l31-10 31 10v36h-62zM1006 168h5v12h-5zM1047 168h5v12h-5z" />
        {/* Bench and bicycle. */}
        <path d="M182 172h30v3h-30zM182 164h30v3h-30zM185 164h2v16h-2zM207 164h2v16h-2z" />
        <g fill="none" stroke="var(--board-deep)" strokeWidth="2">
          <circle cx="722" cy="173" r="7" /><circle cx="744" cy="173" r="7" />
          <path d="M722 173l8-12h11l-8 12zM730 161l3 12M741 161l3 12M727 158h6M739 157h5" />
        </g>
        <Palm x={38} s={0.95} /><Palm x={432} s={0.8} /><Palm x={768} s={0.85} /><Palm x={1168} />
        <Tree x={228} s={1.1} /><Tree x={405} s={0.75} /><Tree x={798} s={0.8} /><Tree x={976} s={1.05} /><Tree x={1112} s={0.9} />
        <Lamp x={163} /><Lamp x={526} /><Lamp x={674} /><Lamp x={1078} />
        <Student x={106} /><Student x={120} flip /><Student x={502} /><Student x={652} flip /><Student x={700} /><Student x={811} flip /><Student x={1136} />
        <Bushes from={0} to={92} /><Bushes from={140} to={150} /><Bushes from={240} to={262} /><Bushes from={384} to={444} /><Bushes from={760} to={826} /><Bushes from={956} to={992} /><Bushes from={1150} to={1210} />
        <rect y="178" width="1200" height="22" />
      </g>

      <g className="lp-sky-line">
        {/* Library */}
        <path d="M262 108h112M268 103l50-26 50 26" /><circle cx="318" cy="93" r="6" />
        {every(272, 362, 18).map((x) => <path key={x} d={`M${x} 178v-62h6v62M${x - 2} 116h10`} />)}
        {every(282, 354, 18).map((x) => <path key={x} className={x === 318 ? "lp-sky-lit" : undefined} d={`M${x} 160v-30a4 4 0 0 1 8 0v30z`} />)}
        {/* Main block */}
        {windows(459, 104, 6, 3)}{windows(647, 104, 6, 3)}
        <path d="M444 98h116M640 98h116M444 160h116M640 160h116M552 62h96M560 100h80" />
        <circle cx="600" cy="79" r="13" /><path d="M600 71v8l6 3M600 68v2M600 88v2M589 79h2M609 79h2" />
        <path className="lp-sky-lit" d="M572 128v-14a6 6 0 0 1 12 0v14zM594 128v-14a6 6 0 0 1 12 0v14zM616 128v-14a6 6 0 0 1 12 0v14z" />
        <path d="M584 178v-24a16 16 0 0 1 32 0v24M600 139v39M570 178v-40M630 178v-40M565 138h70M578 178h44M581 174h38" />
        {/* Labs */}
        {windows(843, 106, 6, 3)}{windows(878, 87, 2, 1)}
        <path d="M826 102h130M826 162h130M844 96l3-6M850 96l3-6" />
        {/* Notice board with pinned papers */}
        <path d="M1002 138h54v28h-54z" />
        <path d="M1006 142h13v17h-13zM1023 144h15v11h-15zM1042 141h10v20h-10z" />
        <path d="M1009 147h7M1009 151h7M1009 155h4M1026 148h9M1026 151h6" />
        <circle className="lp-sky-lit" cx="1012.500" cy="142" r="1.500" /><circle className="lp-sky-lit" cx="1030" cy="144" r="1.500" /><circle className="lp-sky-lit" cx="1047" cy="141" r="1.500" />
        {/* Path edge */}
        <path d="M0 186h1200" strokeDasharray="14 10" opacity="0.5" />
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
