import test from "node:test";
import assert from "node:assert/strict";
import { foundDraft, listingDraft, price } from "../../lib/shop/chat.js";

test("prices read as rupees, or Free", () => {
  assert.equal(price(0), "Free");
  assert.equal(price(125000), "₹1,25,000");
});
test("the chat opens with a line about the item", () => {
  assert.equal(listingDraft({ title: "Drafter", price: 150 }), 'Hi, is "Drafter" (₹150) still available?');
  assert.match(foundDraft({ kind: "lost", name: "Keys" }), /I found your "Keys"/);
  assert.match(foundDraft({ kind: "found", name: "Keys" }), /"Keys" you found is mine/);
});
