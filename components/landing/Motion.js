"use client";
import { useEffect } from "react";

// Scroll motion for the landing page, driven by data attributes in the markup:
//   data-rv        fade and rise once when it nears the viewport (siblings are staggered)
//   data-stagger   same, for each direct child in turn
//   data-split     headline: words slide up out of a mask (markup comes from <Words/>)
//   data-seq       light the children one at a time, in a loop, while on screen
//   data-magnetic  button leans toward the pointer (mouse only)
// Nothing is hidden until this runs, and reduced-motion users get the final state.
export default function Motion() {
  useEffect(() => {
    const root = document.querySelector(".lp");
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;

    const cleanups = [];
    const seen = new Map();
    root.querySelectorAll("[data-rv]").forEach((el) => {
      const n = seen.get(el.parentElement) ?? 0;
      seen.set(el.parentElement, n + 1);
      el.style.setProperty("--rv-d", `${Math.min(n, 6) * 80}ms`);
    });
    root.querySelectorAll("[data-stagger] > *").forEach((el, i) => el.style.setProperty("--rv-d", `${(i % 8) * 90}ms`));

    root.classList.add("lp-js");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    root.querySelectorAll("[data-rv], [data-stagger], [data-split]").forEach((el) => io.observe(el));
    cleanups.push(() => io.disconnect());

    // data-countup: numbers count up once, when they scroll into view.
    root.querySelectorAll("[data-countup]").forEach((el) => {
      const end = Number(el.dataset.countup);
      if (!Number.isFinite(end)) return;
      el.textContent = "0";
      const co = new IntersectionObserver(([e]) => {
        if (!e.isIntersecting) return;
        co.disconnect();
        const t0 = performance.now();
        const tick = (t) => {
          const k = Math.min(1, (t - t0) / 1400);
          el.textContent = String(Math.round(end * (1 - Math.pow(1 - k, 3))));
          if (k < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }, { threshold: 0.6 });
      co.observe(el);
      cleanups.push(() => { co.disconnect(); el.textContent = String(end); });
    });

    // data-seq: cycle a highlight through the children while the list is on screen.
    root.querySelectorAll("[data-seq]").forEach((list) => {
      const kids = [...list.children];
      let i = -1, timer = 0;
      const light = (k) => kids.forEach((el, j) => el.classList.toggle("is-lit", j === k));
      const start = () => { if (timer) return; i = (i + 1) % kids.length; light(i); timer = window.setInterval(() => { i = (i + 1) % kids.length; light(i); }, 2200); };
      const stop = () => { window.clearInterval(timer); timer = 0; light(-1); };
      const so = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()), { threshold: 0.4 });
      so.observe(list);
      cleanups.push(() => { so.disconnect(); window.clearInterval(timer); });
    });

    // data-magnetic: only where there is a real pointer to follow.
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      root.querySelectorAll("[data-magnetic]").forEach((el) => {
        const move = (ev) => {
          const r = el.getBoundingClientRect();
          el.style.setProperty("--mx", `${(ev.clientX - (r.left + r.width / 2)) * 0.2}px`);
          el.style.setProperty("--my", `${(ev.clientY - (r.top + r.height / 2)) * 0.3}px`);
        };
        const leave = () => { el.style.setProperty("--mx", "0px"); el.style.setProperty("--my", "0px"); };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerleave", leave);
        cleanups.push(() => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); });
      });
    }

    // data-tilt: cards tilt toward the pointer and carry a soft spotlight (mouse only).
    // Hero shapes drift against the pointer for depth.
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      root.querySelectorAll("[data-tilt]").forEach((el) => {
        const move = (ev) => {
          const r = el.getBoundingClientRect();
          const x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
          el.style.setProperty("--px", `${x * 100}%`);
          el.style.setProperty("--py", `${y * 100}%`);
          el.style.setProperty("--ry", `${(x - 0.5) * 7}deg`);
          el.style.setProperty("--rx", `${(0.5 - y) * 7}deg`);
        };
        const leave = () => { el.style.setProperty("--rx", "0deg"); el.style.setProperty("--ry", "0deg"); };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerleave", leave);
        cleanups.push(() => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); });
      });
      const hero = root.querySelector(".lp-hero");
      if (hero) {
        let raf = 0;
        const move = (ev) => {
          cancelAnimationFrame(raf);
          raf = requestAnimationFrame(() => {
            hero.style.setProperty("--hx", ((ev.clientX / window.innerWidth) * 2 - 1).toFixed(3));
            hero.style.setProperty("--hy", ((ev.clientY / window.innerHeight) * 2 - 1).toFixed(3));
          });
        };
        window.addEventListener("pointermove", move, { passive: true });
        cleanups.push(() => { window.removeEventListener("pointermove", move); cancelAnimationFrame(raf); });
      }
    }

    return () => { cleanups.forEach((fn) => fn()); root.classList.remove("lp-js"); };
  }, []);
  return null;
}
