"use client";
import { useRef } from "react";

// Lets a mouse drag a list up and down, the way a finger already can. Spread the result onto the scrolling element.
// A press that moves less than a few pixels is still an ordinary click.
export default function useDragScroll() {
  const drag = useRef(null);     // the press in progress
  const moved = useRef(false);   // the last press turned into a drag, so its click is ignored

  const end = (e) => {
    drag.current = null;
    e.currentTarget.classList.remove("dragging");
  };
  return {
    onPointerDown(e) {
      moved.current = false;
      if (e.pointerType !== "mouse" || e.button !== 0) return;   // touch and pens scroll by themselves
      drag.current = { y: e.clientY, top: e.currentTarget.scrollTop };
    },
    onPointerMove(e) {
      const d = drag.current;
      if (!d) return;
      if (!(e.buttons & 1)) return end(e);                        // released outside the list
      const dy = e.clientY - d.y;
      if (!moved.current) {
        if (Math.abs(dy) < 5) return;
        moved.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.classList.add("dragging");
      }
      e.currentTarget.scrollTop = d.top - dy;
    },
    onPointerUp: end,
    onPointerCancel: end,
    onClickCapture(e) {
      if (!moved.current) return;
      moved.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
    onDragStart: (e) => e.preventDefault(),   // stops the browser dragging the link itself
  };
}
