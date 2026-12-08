import test from "node:test";
import assert from "node:assert/strict";
import { foundImage } from "../../lib/hackathons/images.js";

const h = (image) => ({ details: { finder: { image } } });

test("a found hackathon's picture is shown unless its site forbids it", () => {
  assert.equal(foundImage(h("https://assets.devfolio.co/x/cover.png")), "https://assets.devfolio.co/x/cover.png");
  assert.equal(foundImage(h("https://hack4hack.com/api/media/hackathons/x/banner.jpg")), null, "Hack4Hack sends Cross-Origin-Resource-Policy: same-origin");
  assert.equal(foundImage(h("https://www.hack4hack.com/a.jpg")), null);
  assert.equal(foundImage(h("http://insecure.example/a.jpg")), null);
  assert.equal(foundImage(h("not a url")), null);
  assert.equal(foundImage({}), null);
});
