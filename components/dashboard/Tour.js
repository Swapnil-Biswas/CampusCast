"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "../../lib/supabase/client";
import "./tour.css";

// A short walk round the dashboard. Each step lights up the first of its targets that is on screen
// (phones have no sidebar), or sits in the middle when there is none.
const STEPS = [
  { title: "Welcome to CampusCast", text: "Want a quick look around? It takes less than a minute." },
  { at: [".board-tools"], title: "Your home feed is yours", text: "Press Edit layout to drag widgets anywhere, resize them, remove them or add new ones. Press Done to lock it again." },
  { at: ['[aria-label="Filter notices"]'], title: "Find a notice fast", text: "Filter by urgency, category, department, year or club. Urgent notices that need your acknowledgement stay on top." },
  { at: [".dash-side nav", ".dash-burger"], title: "Everything else is in the menu", text: "Exams, workshops, hackathons, internships, notes and more. On a computer you can drag items into your own order and drag the edge to resize the menu." },
  { at: ['.dash-side a[href="/dashboard/xchange"]', '.tabbar a[href="/dashboard/connect"]', ".dash-burger"], title: "Students helping students", text: "Find teammates in Connect, buy and sell in CampusXchange, post lost or found items, and chat from any of them." },
  { at: [".dash-top .bell", ".dash-search"], title: "Never miss a deadline", text: "The bell shows what is new for you, and the search box finds any notice." },
  { at: [".side-user", ".dash-top .avatar"], title: "Finish your profile", text: "Add your photo and details so classmates recognise you. You can replay this tour from the ? button at the top." },
];
export const TOUR_EVENT = "campuscast:tour";

const onScreen = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right > 0 && r.left < window.innerWidth; };
const find = (list) => { for (const s of list || []) { const el = document.querySelector(s); if (el && onScreen(el)) return el; } return null; };

export default function Tour({ userId }) {
  const [step, setStep] = useState(-1);   // -1: not running
  const [spot, setSpot] = useState(null);
  const [card, setCard] = useState(null);
  const box = useRef(null);
  const router = useRouter();
  const key = `cc-toured-${userId}`;

  // Offered once: remembered on the account (so not again on another device) and in this browser.
  useEffect(() => {
    let off = false;
    const replay = () => setStep(0);
    window.addEventListener(TOUR_EVENT, replay);
    (async () => {
      try { if (localStorage.getItem(key)) return; } catch { /* private browsing */ }
      const { data } = await browserClient().auth.getUser();
      if (!off && data?.user && !data.user.user_metadata?.toured) setStep(0);
    })();
    return () => { off = true; window.removeEventListener(TOUR_EVENT, replay); };
  }, [key, router]);

  const finish = () => {
    setStep(-1);
    try { localStorage.setItem(key, "1"); } catch { /* private browsing */ }
    browserClient().auth.updateUser({ data: { toured: true } }).catch(() => {});
  };
  const next = () => {
    // the tour is about the home board, so go there first if it is not on screen
    if (step === 0 && !document.querySelector(".board-tools")) router.push("/dashboard");
    if (step === STEPS.length - 1) finish(); else setStep(step + 1);
  };

  // Follow the target: it may still be loading, and the window can scroll or change size.
  useEffect(() => {
    if (step < 0) return;
    let scrolled = false;
    const measure = () => {
      const el = find(STEPS[step].at);
      if (el && !scrolled) { scrolled = true; el.scrollIntoView({ block: "nearest" }); }
      const r = el?.getBoundingClientRect();
      const vw = window.innerWidth, vh = window.innerHeight;
      const w = Math.min(340, vw - 24), h = box.current?.offsetHeight || 200;
      const hole = r ? { left: r.left - 6, top: r.top - 6, width: r.width + 12, height: Math.min(r.height + 12, vh - r.top) } : null;
      let left = (vw - w) / 2, top = (vh - h) / 2;
      if (hole) {
        const clampX = (x) => Math.min(vw - w - 12, Math.max(12, x));
        if (hole.top + hole.height + h + 12 < vh) { left = clampX(hole.left); top = hole.top + hole.height + 12; }
        else if (hole.top - h - 12 > 0) { left = clampX(hole.left); top = hole.top - h - 12; }
        else if (hole.left + hole.width + w + 24 < vw) { left = hole.left + hole.width + 12; top = Math.min(vh - h - 12, Math.max(12, hole.top)); }
        else { top = vh - h - 12; }
      }
      const set = (setter, v) => setter((old) => (JSON.stringify(old) === JSON.stringify(v) ? old : v));
      set(setSpot, hole);
      set(setCard, { left, top, width: w });
    };
    measure();
    const timer = setInterval(measure, 250);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => { clearInterval(timer); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); };
  }, [step]);

  useEffect(() => { if (step >= 0) box.current?.querySelector(".tour-next")?.focus({ preventScroll: true }); }, [step, !!card]);

  if (step < 0) return null;
  const s = STEPS[step];
  return (
    <div className="tour" onKeyDown={(e) => e.key === "Escape" && finish()}>
      <div className={"tour-shade" + (spot ? "" : " full")} />
      {spot && <div className="tour-spot" style={spot} />}
      <div className="tour-card" ref={box} style={card || { visibility: "hidden" }} role="dialog" aria-modal="true" aria-label={s.title}>
        {step > 0 && <small>{step} of {STEPS.length - 1}</small>}
        <h2>{s.title}</h2>
        <p>{s.text}</p>
        <div className="tour-actions">
          {step < STEPS.length - 1 && <button type="button" className="link-btn" onClick={finish}>{step === 0 ? "Skip" : "Skip tour"}</button>}
          <span />
          {step > 1 && <button type="button" className="btn-s" onClick={() => setStep(step - 1)}>Back</button>}
          <button type="button" className="btn-s clay tour-next" onClick={next}>{step === 0 ? "Take the tour" : step === STEPS.length - 1 ? "Done" : "Next"}</button>
        </div>
      </div>
    </div>
  );
}
