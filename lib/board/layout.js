// The home board: which widgets are on it, and where. Pure functions, so they are unit tested.
// A widget sits on a 12-column grid at column x, row y, w columns wide and h rows tall.
export const COLS = 12;
export const MIN_W = 3, MIN_H = 4, MAX_H = 30;

export const WIDGETS = {
  notices: "Notices for you",
  today: "Today on campus",
  calendar: "Coming up",
  exam: "Examinations",
  department: "Department",
  workshops: "Workshops",
  hackathons: "Hackathons",
  events: "Cultural events",
  research: "Research",
  internships: "Internships",
  market: "CampusXchange",
  found: "Lost and found",
  messages: "Messages",
};

export const DEFAULT_LAYOUT = [
  { id: "notices", x: 0, y: 0, w: 8, h: 14 },
  { id: "today", x: 8, y: 0, w: 4, h: 7 },
  { id: "calendar", x: 8, y: 7, w: 4, h: 7 },
  { id: "workshops", x: 0, y: 14, w: 4, h: 7 },
  { id: "hackathons", x: 4, y: 14, w: 4, h: 7 },
  { id: "internships", x: 8, y: 14, w: 4, h: 7 },
];

const int = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v)) || 0));
const fit = (i) => {
  const w = int(i.w, MIN_W, COLS);
  return { id: i.id, x: int(i.x, 0, COLS - w), y: int(i.y, 0, 500), w, h: int(i.h, MIN_H, MAX_H) };
};
const hits = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const inOrder = (layout) => [...layout].sort((a, b) => a.y - b.y || a.x - b.x);

// Keeps `fixed` where it is and moves anything underneath it further down, so widgets never overlap.
// Gaps are left alone: the student may put a widget anywhere.
function settle(layout, fixedId) {
  const done = layout.filter((i) => i.id === fixedId);
  for (const item of inOrder(layout.filter((i) => i.id !== fixedId))) {
    let it = item, other;
    while ((other = done.find((d) => hits(d, it)))) it = { ...it, y: other.y + other.h };
    done.push(it);
  }
  return layout.map((i) => done.find((d) => d.id === i.id));
}

// A saved board, cleaned: unknown or repeated widgets are dropped and sizes kept in range.
// Anything that is not a list means nothing was saved. An empty list is a board the student emptied.
export function readLayout(saved) {
  if (!Array.isArray(saved)) return null;
  const seen = new Set();
  const items = saved.filter((i) => i && Object.hasOwn(WIDGETS, i.id) && !seen.has(i.id) && seen.add(i.id)).map(fit);
  return items.reduce((out, i) => settle([...out, i], out[0]?.id), []);
}

// Move or resize one widget.
export function place(layout, id, patch) {
  return settle(layout.map((i) => (i.id === id ? fit({ ...i, ...patch }) : i)), id);
}

export function addWidget(layout, id) {
  if (!Object.hasOwn(WIDGETS, id) || layout.some((i) => i.id === id)) return layout;
  const y = Math.max(0, ...layout.map((i) => i.y + i.h));
  return [...layout, { id, x: 0, y, w: 4, h: 7 }];
}

export const removeWidget = (layout, id) => layout.filter((i) => i.id !== id);

// Phones show one column, so there a widget only moves earlier (-1) or later (+1). The two trade spots on the
// board, and anything that no longer fits is moved down without changing the reading order.
export function swap(layout, id, step) {
  const slots = inOrder(layout);
  const n = slots.findIndex((i) => i.id === id);
  if (n < 0 || !slots[n + step]) return layout;
  const order = [...slots];
  [order[n], order[n + step]] = [order[n + step], order[n]];
  const done = [];
  for (let k = 0; k < order.length; k++) {
    const prev = done[k - 1];
    let it = fit({ ...order[k], x: slots[k].x, y: Math.max(slots[k].y, prev?.y ?? 0) });
    if (prev && it.y === prev.y && it.x <= prev.x) it.y += 1;
    let other;
    while ((other = done.find((d) => hits(d, it)))) it = { ...it, y: other.y + other.h };
    done.push(it);
  }
  return layout.map((i) => done.find((d) => d.id === i.id));
}
