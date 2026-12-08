"use client";
import { useEffect, useRef, useState } from "react";

// An image that disappears, with the box around it, if it fails to load. `box` is the nearest wrapper to hide
// (for example the link around a thumbnail), so a card never shows an empty frame.
export default function SafeImg({ box = null, ...props }) {
  const ref = useRef(null);
  const [broken, setBroken] = useState(false);
  // An image can fail before the page becomes interactive, when onError has not been attached yet.
  useEffect(() => { const i = ref.current; if (i && i.complete && i.naturalWidth === 0) setBroken(true); }, []);
  useEffect(() => {
    if (!broken || !ref.current) return;
    const wrap = box ? ref.current.closest(box) : null;
    (wrap || ref.current).style.display = "none";
  }, [broken, box]);
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img ref={ref} {...props} onError={() => setBroken(true)} />;
}
