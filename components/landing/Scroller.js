"use client";
import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";

gsap.registerPlugin(ScrollTrigger, ScrollSmoother);

// Scroll engine for the landing page (GSAP):
//   ScrollSmoother   smooth, eased scrolling, plus data-speed / data-lag parallax in the markup
//   ScrollTrigger    pins the opening stage and scrubs the video from a small card to full screen
//   snap             the page settles on each section ("page by page")
// Writes four numbers onto .lp-stage (--a tagline out, --b card rises, --c card expands, --d caption in);
// the look comes from CSS. With reduced motion none of this runs and the page is a normal page.
const clamp = (n) => Math.min(1, Math.max(0, n));

export default function Scroller() {
  useEffect(() => {
    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const stage = document.querySelector(".lp-stage");
      const pin = document.querySelector(".lp-pin");
      const video = document.querySelector(".lp-vid video");
      if (!stage || !pin) return;
      const root = document.documentElement;
      root.classList.add("lp-smooth");
      // The pinned stage changes the page height, so a restored scroll position would land in the wrong place.
      const keepManual = () => { if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual"; };
      keepManual();
      ScrollTrigger.addEventListener("refresh", keepManual);
      if (!window.location.hash) window.scrollTo(0, 0);

      const smoother = ScrollSmoother.create({
        wrapper: "#smooth-wrapper",
        content: "#smooth-content",
        smooth: 1.1,
        effects: true,
        smoothTouch: false, // touch keeps its native momentum
      });

      const play = () => { if (!video) return; const p = video.play(); if (p && p.catch) p.catch(() => {}); };
      const phone = () => window.innerWidth <= 600;

      // Opening stage: pinned for 2.2 screens (1.8 on phones) while p goes 0 to 1.
      const stageTrigger = ScrollTrigger.create({
        trigger: stage,
        pin,
        start: "top top",
        end: () => "+=" + window.innerHeight * (phone() ? 1.8 : 2.2),
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const p = self.progress;
          const a = clamp((p - 0.14) / 0.24);
          stage.style.setProperty("--a", a.toFixed(3));
          stage.style.setProperty("--b", clamp((p - 0.18) / 0.22).toFixed(3));
          stage.style.setProperty("--c", clamp((p - 0.4) / 0.45).toFixed(3));
          stage.style.setProperty("--d", clamp((p - 0.85) / 0.12).toFixed(3));
          stage.classList.toggle("is-away", a > 0.9);
          if (video) { if (p > 0.12) play(); else video.pause(); }
        },
        onLeave: () => video && video.pause(),
        onEnterBack: () => { if (video && stageTrigger.progress > 0.12) play(); },
      });

      // Progress bar (lives on <body> because fixed elements cannot sit inside the smoothed content).
      const bar = document.createElement("div");
      bar.className = "lp-progress";
      bar.setAttribute("aria-hidden", "true");
      document.body.appendChild(bar);
      gsap.set(bar, { scaleX: 0, transformOrigin: "0 50%" });
      const barAnim = gsap.to(bar, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.3 } });

      // Page by page: settle on a page start (or on the full-screen video) when scrolling stops nearby.
      const pages = [...document.querySelectorAll(".lp > section:not(.lp-stage), .lp > footer")].map((el) =>
        ScrollTrigger.create({ trigger: el, start: "top top" })
      );
      const snap = ScrollTrigger.create({
        start: 0,
        end: "max",
        snap: {
          // Only moves in the direction you are already scrolling, and only when a page start is close.
          // It never pulls you backwards, so stopping a little way into the page does not throw you to the top.
          snapTo: (value, self) => {
            const max = ScrollTrigger.maxScroll(window);
            if (!max || !self) return value;
            const y = value * max;
            const dir = self.direction;
            // Capped at the end of the page: the footer is shorter than the screen, so its start can never reach the top, and
            // snapping there pushed the content up past the footer, leaving a blank strip.
            const points = [0, stageTrigger.end, ...pages.map((t) => t.start)].map((pt) => Math.min(pt, max));
            let best = value, bestD = window.innerHeight * 0.5;
            for (const pt of points) {
              if (dir > 0 ? pt < y - 1 : pt > y + 1) continue;
              const d = Math.abs(pt - y);
              if (d < bestD) { bestD = d; best = pt / max; }
            }
            return best;
          },
          duration: { min: 0.3, max: 0.9 },
          delay: 0.06,
          ease: "power2.inOut",
        },
      });

      // Hash links glide to their target instead of jumping.
      const onClick = (event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const link = event.target.closest && event.target.closest("a[href]");
        if (!link || link.target === "_blank") return;
        const url = new URL(link.href, window.location.href);
        if (url.origin !== window.location.origin || url.pathname !== window.location.pathname || !url.hash) return;
        const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
        if (!target) return;
        event.preventDefault();
        window.history.pushState(null, "", url.hash);
        smoother.scrollTo(url.hash === "#top" ? 0 : target, true, "top top");
      };
      document.addEventListener("click", onClick, true);

      // Arriving from another page with /#section in the URL: glide to it once layout is measured.
      if (window.location.hash) {
        const t = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
        if (t) gsap.delayedCall(0.4, () => smoother.scrollTo(t, false, "top top"));
      }

      const refresh = () => ScrollTrigger.refresh();
      window.addEventListener("load", refresh);
      window.addEventListener("load", keepManual);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);

      return () => {
        document.removeEventListener("click", onClick, true);
        window.removeEventListener("load", refresh);
        window.removeEventListener("load", keepManual);
        ScrollTrigger.removeEventListener("refresh", keepManual);
        snap.kill();
        pages.forEach((t) => t.kill());
        barAnim.scrollTrigger && barAnim.scrollTrigger.kill();
        barAnim.kill();
        bar.remove();
        stageTrigger.kill();
        smoother.kill();
        stage.classList.remove("is-away");
        ["--a", "--b", "--c", "--d"].forEach((k) => stage.style.removeProperty(k));
        root.classList.remove("lp-smooth");
      };
    });

    // Reduced motion: the framed video plays while it is on screen.
    mm.add("(prefers-reduced-motion: reduce)", () => {
      const box = document.querySelector(".lp-vid");
      const video = box && box.querySelector("video");
      if (!box || !video || !("IntersectionObserver" in window)) return;
      const io = new IntersectionObserver(([e]) => {
        if (e.isIntersecting) { const p = video.play(); if (p && p.catch) p.catch(() => {}); } else video.pause();
      }, { threshold: 0.35 });
      io.observe(box);
      return () => io.disconnect();
    });

    return () => mm.revert();
  }, []);
  return null;
}
