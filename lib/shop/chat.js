// The first line of a chat about an item. It is only typed into the box: the student still presses Send.
export function listingDraft(l) {
  return `Hi, is "${l.title}" (${price(l.price)}) still available?`;
}
export function foundDraft(item) {
  return item.kind === "lost" ? `Hi, I think I found your "${item.name}".` : `Hi, I think the "${item.name}" you found is mine.`;
}
export function price(n) {
  return Number(n) === 0 ? "Free" : `₹${Number(n).toLocaleString("en-IN")}`;
}
