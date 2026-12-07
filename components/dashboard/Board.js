"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, GripVertical, Pencil, Plus, RotateCcw, X } from "lucide-react";
import { browserClient } from "../../lib/supabase/client";
import { COLS, DEFAULT_LAYOUT, MAX_H, MIN_H, MIN_W, WIDGETS, addWidget, inOrder, place, readLayout, removeWidget, swap } from "../../lib/board/layout";

const ROW = 40, GAP = 12;   // keep in step with .board in board.css
const TALL = ROW + GAP;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// The student's notice board. It is locked until they press "Edit layout"; then a widget is dragged by its title,
// resized from the corner, added or removed.
// `content` holds each widget's body, already rendered on the server. `saved` is the board from the database.
export default function Board({ userId, saved, content }) {
  const [layout, setLayout] = useState(() => readLayout(saved) ?? DEFAULT_LAYOUT);
  const [editing, setEditing] = useState(false);
  const [float, setFloat] = useState(null);   // the widget in hand, in pixels, so it follows the pointer exactly
  const frame = useRef(0);
  const spots = useRef(new Map());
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

  // Runs once a screen refresh while something is in hand.
  const follow = () => {
    const d = drag.current;
    if (!d) return;
    // scroll the page when the widget is taken to the top or bottom edge, faster the closer it gets
    const over = d.py - (window.innerHeight - 90), under = 110 - d.py;
    if (d.moved && over > 0) window.scrollBy(0, Math.min(18, over / 4));
    else if (d.moved && under > 0) window.scrollBy(0, -Math.min(18, under / 4));

    const area = board.current.getBoundingClientRect();
    const dx = d.px - area.left - d.grabX, dy = d.py - area.top - d.grabY;
    if (!d.moved && Math.hypot(dx, dy) > 3) d.moved = true;
    if (d.moved) {
      const step = (area.width + GAP) / COLS;
      let box = d.box, patch;
      if (d.mode === "move") {
        box = { ...box, left: clamp(box.left + dx, 0, area.width - box.width), top: Math.max(0, box.top + dy) };
        patch = { x: Math.round(box.left / step), y: Math.round(box.top / TALL) };
      } else {
        box = { ...box, width: clamp(box.width + dx, MIN_W * step - GAP, area.width - box.left), height: clamp(box.height + dy, MIN_H * TALL - GAP, MAX_H * TALL - GAP) };
        patch = { w: Math.round((box.width + GAP) / step), h: Math.round((box.height + GAP) / TALL) };
      }
      setFloat((old) => (old && old.left === box.left && old.top === box.top && old.width === box.width && old.height === box.height ? old : { id: d.item.id, ...box }));
      // always worked out from where the drag began, so widgets pushed aside come back if you move away again
      const next = place(d.from, d.item.id, patch);
      if (JSON.stringify(next) !== JSON.stringify(latest.current)) show(next);
    }
    frame.current = requestAnimationFrame(follow);
  };

  const start = (mode, item) => (e) => {
    if (!editing || drag.current || e.button !== 0 || e.target.closest("button") || window.matchMedia("(max-width: 820px)").matches) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const el = e.currentTarget.closest(".widget"), area = board.current.getBoundingClientRect();
    drag.current = {
      mode, item, from: latest.current, px: e.clientX, py: e.clientY, grabX: e.clientX - area.left, grabY: e.clientY - area.top,
      box: { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight },
    };
    frame.current = requestAnimationFrame(follow);
  };
  const move = (e) => { if (drag.current) { drag.current.px = e.clientX; drag.current.py = e.clientY; } };
  const end = () => {
    const d = drag.current;
    if (!d) return;
    cancelAnimationFrame(frame.current);
    drag.current = null;
    setFloat(null);
    if (d.moved) keep(latest.current);
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // Widgets that change place glide there instead of jumping.
  useLayoutEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const seen = new Map();
    for (const el of board.current.querySelectorAll(".widget")) {
      const now = { x: el.offsetLeft, y: el.offsetTop };
      const was = spots.current.get(el.dataset.id);
      seen.set(el.dataset.id, now);
      if (calm || !was || el.dataset.id === float?.id || (was.x === now.x && was.y === now.y)) continue;
      el.animate([{ transform: `translate(${was.x - now.x}px, ${was.y - now.y}px)` }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,.7,.3,1)" });
    }
    spots.current = seen;
  });
  const keys = (item) => (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!editing || !d || e.target !== e.currentTarget) return;
    e.preventDefault();
    keep(place(latest.current, item.id, e.shiftKey ? { w: item.w + d[0], h: item.h + d[1] } : { x: item.x + d[0], y: item.y + d[1] }));
  };
  const handlers = { onPointerMove: move, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end };

  const order = inOrder(layout).map((i) => i.id);
  const hidden = Object.keys(WIDGETS).filter((id) => !layout.some((i) => i.id === id));

  return (
    <>
      <div className="board-tools">
        {editing ? (
          <>
            <p><span className="wide-only">Drag a title to move a widget. Drag its corner to resize.</span></p>
            <button type="button" className="btn-s" onClick={() => setAdding((a) => !a)} aria-expanded={adding}><Plus size={16} /> Add widget</button>
            <button type="button" className="btn-s ghost" onClick={() => keep(DEFAULT_LAYOUT)}><RotateCcw size={15} /> Reset</button>
            <button type="button" className="btn-s clay" onClick={() => { end(); setEditing(false); setAdding(false); }}><Check size={16} /> Done</button>
          </>
        ) : <button type="button" className="btn-s" onClick={() => setEditing(true)}><Pencil size={15} /> Edit layout</button>}
      </div>
      {editing && adding && (
        <div className="filters board-add">
          {hidden.length ? hidden.map((id) => <button key={id} type="button" className="chip" onClick={() => keep(addWidget(latest.current, id))}><Plus size={14} /> {WIDGETS[id]}</button>)
            : <p className="audience">Every widget is already on your board.</p>}
        </div>
      )}
      {!layout.length && <div className="empty"><h2>Your board is empty</h2><p>Press Edit layout, then Add widget, and choose what you want to see.</p></div>}
      <div className={"board" + (editing ? " editing" : "") + (float ? " busy" : "")} ref={board}>
        {/* where the widget in hand will land */}
        {float && layout.filter((i) => i.id === float.id).map((i) => <div key="slot" className="widget-slot" style={{ "--x": i.x + 1, "--y": i.y + 1, "--w": i.w, "--h": i.h }} />)}
        {/* The list keeps one order while dragging (moving an element drops the pointer); CSS places the widgets. */}
        {layout.map((i) => {
          const n = order.indexOf(i.id), held = float?.id === i.id;
          return (
            <section key={i.id} data-id={i.id} className={"widget" + (held ? " active" : "")} aria-label={WIDGETS[i.id]}
              style={{ "--x": i.x + 1, "--y": i.y + 1, "--w": i.w, "--h": i.h, order: n, ...(held ? { left: float.left, top: float.top, width: float.width, height: float.height } : null) }}>
              <header {...(editing ? { onPointerDown: start("move", i), ...handlers, onKeyDown: keys(i), tabIndex: 0, title: "Drag to move. Arrow keys move, Shift + arrow keys resize." } : null)}>
                {editing && <GripVertical size={16} className="wide-only" aria-hidden="true" />}
                <h2>{WIDGETS[i.id]}</h2>
                {editing && (
                  <>
                    <button type="button" className="icon-btn narrow-only" disabled={n === 0} onClick={() => keep(swap(latest.current, i.id, -1))} aria-label={`Move ${WIDGETS[i.id]} up`}><ArrowUp size={16} /></button>
                    <button type="button" className="icon-btn narrow-only" disabled={n === layout.length - 1} onClick={() => keep(swap(latest.current, i.id, 1))} aria-label={`Move ${WIDGETS[i.id]} down`}><ArrowDown size={16} /></button>
                    <button type="button" className="icon-btn" onClick={() => keep(removeWidget(latest.current, i.id))} aria-label={`Remove ${WIDGETS[i.id]}`} title="Remove from board"><X size={16} /></button>
                  </>
                )}
              </header>
              <div className="widget-body">{content[i.id]}</div>
              {editing && <span className="widget-size" aria-hidden="true" onPointerDown={start("size", i)} {...handlers} />}
            </section>
          );
        })}
      </div>
    </>
  );
}
