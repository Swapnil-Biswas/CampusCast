import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkPhoto, FOUND_TABS, NAME_MAX, DETAILS_MAX, photoPathFor, readTab, validPhotoPath, validateItem,
} from "../../lib/found/validate.js";

const UID = "3f2c1b9e-8a4d-4e6f-9b0a-1c2d3e4f5a6b";
const OTHER = "9a8b7c6d-1e2f-4a3b-8c9d-0e1f2a3b4c5d";
const photo = `${UID}/1700000000000-abc123-bottle.jpg`;
const good = { kind: "lost", name: "Blue water bottle", details: "Near the library gate, around 2 pm on Monday", photoPath: photo };

test("a complete lost item is accepted and trimmed", () => {
  const r = validateItem({ ...good, name: "  Blue water bottle  ", details: "  Near the library gate  " }, UID);
  assert.deepEqual(r.value, { kind: "lost", name: "Blue water bottle", details: "Near the library gate", photo_path: photo });
});

test("found is accepted, anything else is not a kind", () => {
  assert.equal(validateItem({ ...good, kind: "found" }, UID).value.kind, "found");
  assert.match(validateItem({ ...good, kind: "stolen" }, UID).error, /Lost or Found/);
  assert.match(validateItem({ ...good, kind: undefined }, UID).error, /Lost or Found/);
});

test("name and details have length limits", () => {
  assert.match(validateItem({ ...good, name: "a" }, UID).error, /2 to 60/);
  assert.match(validateItem({ ...good, name: "x".repeat(NAME_MAX + 1) }, UID).error, /2 to 60/);
  assert.match(validateItem({ ...good, details: "abcd" }, UID).error, /5 to 500/);
  assert.match(validateItem({ ...good, details: "x".repeat(DETAILS_MAX + 1) }, UID).error, /5 to 500/);
  assert.ok(validateItem({ ...good, details: "x".repeat(DETAILS_MAX) }, UID).value);
});

test("control characters are removed from the name and details", () => {
  const r = validateItem({ ...good, name: "Keys\u0000\u0007", details: "Line one\nLine two\u0001 here" }, UID);
  assert.equal(r.value.name, "Keys");
  assert.equal(r.value.details, "Line one\nLine two here");
});

test("a photo must be in the poster's own folder", () => {
  assert.equal(validPhotoPath(photo, UID), true);
  assert.equal(validPhotoPath(`${OTHER}/1700000000000-abc-bottle.jpg`, UID), false);
  assert.match(validateItem({ ...good, photoPath: `${OTHER}/1700000000000-abc-bottle.jpg` }, UID).error, /photo/);
  assert.match(validateItem({ ...good, photoPath: "" }, UID).error, /photo/);
  assert.match(validateItem(good, undefined).error, /photo/);
});

test("path tricks and odd file names are refused", () => {
  assert.equal(validPhotoPath(`${UID}/../${OTHER}/1-x.jpg`, UID), false);
  assert.equal(validPhotoPath(`${UID}/1700-x.exe`, UID), false);
  assert.equal(validPhotoPath(`${UID}/1700-x.svg`, UID), false);
  assert.equal(validPhotoPath(`${UID}/notime.jpg`, UID), false);
  assert.equal(validPhotoPath(`${UID}/1700-${"a".repeat(200)}.jpg`, UID), false);
});

test("photoPathFor builds a valid path for the poster, with the right extension", () => {
  const p = photoPathFor(UID, { name: "My Keys (front).PNG", type: "image/png" }, 1700000000000, "zz9");
  assert.equal(p, `${UID}/1700000000000-zz9-My_Keys_front_.png`);
  assert.equal(validPhotoPath(p, UID), true);
  assert.equal(validPhotoPath(photoPathFor(UID, { name: "a.webp", type: "image/webp" }), UID), true);
});

test("only jpg, png and webp up to 3 MB are photos", () => {
  assert.deepEqual(checkPhoto({ type: "image/jpeg", size: 1000 }), { ok: true });
  assert.match(checkPhoto({ type: "image/gif", size: 1000 }).error, /JPG, PNG or WebP/);
  assert.match(checkPhoto({ type: "image/png", size: 3 * 1024 * 1024 + 1 }).error, /3 MB/);
  assert.match(checkPhoto(null).error, /photo/);
});

test("the board tabs fall back to All", () => {
  assert.equal(readTab("lost"), "lost");
  assert.equal(readTab("mine"), "mine");
  assert.equal(readTab("drop table"), "all");
  assert.equal(readTab(undefined), "all");
  assert.deepEqual(FOUND_TABS.map(([k]) => k), ["all", "lost", "found", "mine"]);
});
