"use client";
import { useEffect, useRef, useState } from "react";

// The student's own sidebar: how wide it is and the order of the menu items. Kept in this browser.
const WIDTH = 252, MIN = 190, MAX = 400, MINI = 76;
const SNAP = 170;   // dragged narrower than this, only the icons are shown

const fit = (w) => (w < SNAP ? MINI : Math.min(MAX, Math.max(MIN, Math.round(w))));
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => { try { value == null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(value)); } catch { /* private browsing */ } };

export default function useSidebar() {
  const [width, setWidth] = useState(WIDTH);
  const [order, setOrder] = useState({});          // group name -> item links, in the student's order
  const [resizing, setResizing] = useState(false);
  const [held, setHeld] = useState(null);          // the menu item being dragged
  const latest = useRef(WIDTH);

  useEffect(() => {
    const w = read("cc-side-width"), o = read("cc-side-order");
    if (typeof w === "number") { latest.current = fit(w); setWidth(latest.current); }
    if (o && typeof o === "object") setOrder(o);
  }, []);

  const resize = (w) => { latest.current = fit(w); setWidth(latest.current); };
  const keep = () => write("cc-side-width", latest.current);

  const handle = {
    role: "separator",
    "aria-orientation": "vertical",
    "aria-label": "Resize sidebar",
    "aria-valuenow": width,
    "aria-valuemin": MINI,
    "aria-valuemax": MAX,
    tabIndex: 0,
    title: "Drag to resize. Double-click to reset.",
    onPointerDown(e) {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      setResizing(true);
    },
    onPointerMove(e) { if (e.currentTarget.hasPointerCapture(e.pointerId)) resize(e.clientX); },
    onLostPointerCapture() { setResizing(false); keep(); },
    onDoubleClick() { resize(WIDTH); keep(); },
    onKeyDown(e) {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const now = latest.current;
      resize(e.key === "ArrowRight" ? (now === MINI ? MIN : now + 20) : (now <= MIN ? MINI : now - 20));
      keep();
    },
  };

  // items of one group in the student's order; anything new in the menu goes after the saved ones
  const sorted = (group, items) => {
    const saved = Array.isArray(order[group]) ? order[group] : [];
    const at = (i) => { const n = saved.indexOf(i.href); return n < 0 ? saved.length + items.indexOf(i) : n; };
    return [...items].sort((a, b) => at(a) - at(b));
  };

  const move = (group, items, from, to) => {
    const list = items.map((i) => i.href);
    const a = list.indexOf(from), b = list.indexOf(to);
    if (a < 0 || b < 0 || a === b) return;
    list.splice(b, 0, list.splice(a, 1)[0]);
    const next = { ...order, [group]: list };
    setOrder(next);
    write("cc-side-order", next);
  };

  // `items` is the group as it is on screen
  const item = (group, items, href) => ({
    draggable: true,
    "data-held": held?.href === href || undefined,
    onDragStart(e) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", href);
      setHeld({ group, href });
    },
    onDragOver(e) {
      if (held?.group !== group) return;   // items stay under their own heading
      e.preventDefault();
      // only swap once past the middle, so rows don't flicker back and forth
      const box = e.currentTarget.getBoundingClientRect();
      const down = items.findIndex((i) => i.href === held.href) < items.findIndex((i) => i.href === href);
      if (down === e.clientY > box.top + box.height / 2) move(group, items, held.href, href);
    },
    onDrop: (e) => e.preventDefault(),
    onDragEnd: () => setHeld(null),
    onKeyDown(e) {
      if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      const n = items.findIndex((i) => i.href === href) + (e.key === "ArrowUp" ? -1 : 1);
      if (items[n]) move(group, items, href, items[n].href);
    },
  });

  const reset = () => { setOrder({}); write("cc-side-order", null); };

  return { width, mini: width === MINI, resizing, handle, sorted, item, reset, custom: Object.keys(order).length > 0 };
}
