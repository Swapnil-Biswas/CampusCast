import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_LAYOUT, addWidget, inOrder, place, readLayout, removeWidget, swap } from "../../lib/board/layout.js";

const overlap = (l) => l.some((a, i) => l.slice(i + 1).some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h));
const get = (l, id) => l.find((i) => i.id === id);

test("the starting board has no overlaps", () => assert.equal(overlap(DEFAULT_LAYOUT), false));
test("a saved board is cleaned", () => {
  assert.equal(readLayout(null), null);
  assert.deepEqual(readLayout([]), []);
  const l = readLayout([{ id: "today", x: 99, y: -3, w: 1, h: 999 }, { id: "today" }, { id: "nope" }, { id: "found", x: 9, y: 0, w: 3, h: 5 }]);
  assert.deepEqual(l[0], { id: "today", x: 9, y: 0, w: 3, h: 30 });
  assert.equal(l.length, 2);
  assert.equal(overlap(l), false);
});
test("dropping a widget onto another pushes the other one down", () => {
  const l = place(DEFAULT_LAYOUT, "today", { x: 0, y: 0 });
  assert.deepEqual([get(l, "today").x, get(l, "today").y], [0, 0]);
  assert.ok(get(l, "notices").y >= 7);
  assert.equal(overlap(l), false);
});
test("resizing never overlaps, and gaps are kept", () => {
  assert.equal(overlap(place(DEFAULT_LAYOUT, "notices", { w: 12, h: 20 })), false);
  assert.equal(get(place(DEFAULT_LAYOUT, "internships", { y: 40 }), "internships").y, 40);
});
test("widgets can be added once and removed", () => {
  const l = addWidget(DEFAULT_LAYOUT, "found");
  assert.equal(overlap(l), false);
  assert.equal(addWidget(l, "found").length, l.length);
  assert.equal(removeWidget(l, "found").length, DEFAULT_LAYOUT.length);
});
test("on a phone a widget moves earlier or later", () => {
  const ids = (l) => inOrder(l).map((i) => i.id);
  const start = ids(DEFAULT_LAYOUT);
  for (const [id, step] of [["today", -1], ["notices", 1], ["calendar", 1]]) {
    const l = swap(DEFAULT_LAYOUT, id, step);
    const n = start.indexOf(id);
    assert.equal(ids(l).indexOf(id), n + step, `${id} ${step}`);
    assert.equal(overlap(l), false);
  }
});
