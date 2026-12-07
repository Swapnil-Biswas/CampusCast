"use client";
import { useEffect, useState } from "react";

// Fixed nav that gains a shadow once the page is scrolled.
// `children` fills the right-hand slot (sign-in area on login-aware pages); by default it's the early-access link.
export default function Nav({ children }) {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 20);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={"nav" + (solid ? " solid" : "")} id="nav">
      <a href="/#top" className="logo"><img src="/logo.png" alt="" width="30" height="30" className="brand-mark" />Campus<i>Cast</i></a>
      <nav className="nav-links" aria-label="Primary">
        <a href="/#modules">Features</a>
        <a href="/#how">How it works</a>
        <a href="/#urgency">Urgency</a>
      </nav>
      {children ?? <a href="/#join" className="nav-cta">Get early access</a>}
    </header>
  );
}
