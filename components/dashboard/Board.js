"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, Plus, RotateCcw, X } from "lucide-react";
import { browserClient } from "../../lib/supabase/client";
import { COLS, DEFAULT_LAYOUT, WIDGETS, addWidget, inOrder, place, readLayout, removeWidget, swap } from "../../lib/board/layout";

const ROW = 40, GAP = 12;   // keep in step with .board in board.css

// The student's notice board: drag a widget by its title, resize it from the corner, add or remove widgets.
// `content` holds each widget's body, already rendered on the server. `saved` is the board from the database.
export default function Board({ userId, saved, content }) {
  const [layout, setLayout] = useState(() => readLayout(saved) ?? DEFAULT_LAYOUT);
  const [active, setActive] = useState(null);
  const [adding, setAdding] = useState(false);
  const board = useRef(null);
  const drag = useRef(null);
  const latest = useRef(layout);
  const timer = useRef(null);
  const key = `cc-home-board-${userId}`;

  const show = (next) => { latest.current = next; setLayout(next); };

  // This browser's copy is used when the database has none (or is not set up for boards yet).
  useEffect(() => {
    if (saved) return;
    try { const local = readLayout(JSON.parse(localStorage.getItem(key))); if (local) show(local); } catch { /* nothing kept */ }
  }, [key, saved]);

  const keep = (next) => {
    show(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private browsing */ }
    clearTimeout(timer.current);
    // Before dashboard-30 is run this fails quietly, and the board stays on this device.
    timer.current = setTimeout(() => { browserClient().from("home_layouts").upsert({ user_id: userId, layout: next, updated_at: new Date().toISOString() }).then(() => {}); }, 500);
  };

  const start = (mode, item) => (e) => {
    if (e.button !== 0 || e.target.closest("button")) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { mode, item, from: latest.current, x: e.clientX, y: e.clientY + window.scrollY };
    setActive(item.id);
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    // scroll the page when the widget is taken to the top or bottom edge
    if (e.clientY > window.innerHeight - 60) window.scrollBy(0, 16);
    else if (e.clientY < 80) window.scrollBy(0, -16);
    const step = (board.current.clientWidth + GAP) / COLS;
    const dx = Math.round((e.clientX - d.x) / step), dy = Math.round((e.clientY + window.scrollY - d.y) / (ROW + GAP));
    // always worked out from where the drag began, so widgets pushed aside come back if you move away again
    show(place(d.from, d.item.id, d.mode === "move" ? { x: d.item.x + dx, y: d.item.y + dy } : { w: d.item.w + dx, h: d.item.h + dy }));
  };
  const end = () => {
    if (!drag.current) return;
    drag.current = null;
    setActive(null);
    keep(latest.current);
  };
  const keys = (item) => (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d || e.target !== e.currentTarget) return;
    e.preventDefault();
    keep(place(latest.current, item.id, e.shiftKey ? { w: item.w + d[0], h: item.h + d[1] } : { x: item.x + d[0], y: item.y + d[1] }));
  };
  const handlers = { onPointerMove: move, onPointerUp: end, onPointerCancel: end };

  const hidden = Object.keys(WIDGETS).filter((id) => !layout.some((i) => i.id === id));

  return (
    <>
      <div className="board-tools">
        <p><span className="wide-only">Drag a title to move a widget. Drag its corner to resize.</span></p>
        <button type="button" className="btn-s" onClick={() => setAdding((a) => !a)} aria-expanded={adding}><Plus size={16} /> Add widget</button>
        <button type="button" className="btn-s ghost" onClick={() => keep(DEFAULT_LAYOUT)}><RotateCcw size={15} /> Reset</button>
      </div>
      {adding && (
        <div className="filters board-add">
          {hidden.length ? hidden.map((id) => <button key={id} type="button" className="chip" onClick={() => keep(addWidget(latest.current, id))}><Plus size={14} /> {WIDGETS[id]}</button>)
            : <p className="audience">Every widget is already on your board.</p>}
        </div>
      )}
      {!layout.length && <div className="empty"><h2>Your board is empty</h2><p>Press Add widget and choose what you want to see.</p></div>}
      <div className={"board" + (active ? " busy" : "")} ref={board}>
        {inOrder(layout).map((i, n) => (
          <section key={i.id} className={"widget" + (active === i.id ? " active" : "")} style={{ "--x": i.x + 1, "--y": i.y + 1, "--w": i.w, "--h": i.h }} aria-label={WIDGETS[i.id]}>
            <header onPointerDown={start("move", i)} {...handlers} onKeyDown={keys(i)} tabIndex={0} title="Drag to move. Arrow keys move, Shift + arrow keys resize.">
              <GripVertical size={16} className="wide-only" aria-hidden="true" />
              <h2>{WIDGETS[i.id]}</h2>
              <button type="button" className="icon-btn narrow-only" disabled={n === 0} onClick={() => keep(swap(latest.current, i.id, -1))} aria-label={`Move ${WIDGETS[i.id]} up`}><ArrowUp size={16} /></button>
              <button type="button" className="icon-btn narrow-only" disabled={n === layout.length - 1} onClick={() => keep(swap(latest.current, i.id, 1))} aria-label={`Move ${WIDGETS[i.id]} down`}><ArrowDown size={16} /></button>
              <button type="button" className="icon-btn" onClick={() => keep(removeWidget(latest.current, i.id))} aria-label={`Remove ${WIDGETS[i.id]}`} title="Remove from board"><X size={16} /></button>
            </header>
            <div className="widget-body">{content[i.id]}</div>
            <span className="widget-size" aria-hidden="true" onPointerDown={start("size", i)} {...handlers} />
          </section>
        ))}
      </div>
    </>
  );
}
