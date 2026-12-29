import test from "node:test";
import assert from "node:assert/strict";
import { imageAxes, imageCorners, imageUvs, planeCoords, onPicture, pickedDistance, imageOpacity, textureSize } from "../src/imagemath.ts";

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
const entry = (over = {}) => ({
  id: 1, name: "Image 1", plane: { origin: [10, 0, 5], normal: [0, 0, 1], xdir: [1, 0, 0] },
  width: 100, height: 50, flip_u: false, flip_v: false, locked: false, blob: "h", ext: "png", px: [2, 1], ...over,
});

test("the axes of a picture on the XY plane are X, Y and Z", () => {
  const { u, v, n } = imageAxes(entry().plane);
  assert.deepEqual(u.map(Math.abs), [1, 0, 0]);
  assert.deepEqual(v.map((c) => Math.round(c)), [0, 1, 0]);
  assert.deepEqual(n, [0, 0, 1]);
});

test("corners go bottom left, bottom right, top right, top left about the center", () => {
  const c = imageCorners(entry());
  assert.deepEqual(c[0], [-40, -25, 5]);
  assert.deepEqual(c[2], [60, 25, 5]);
  assert.deepEqual(c[1], [60, -25, 5]);
  assert.deepEqual(c[3], [-40, 25, 5]);
});

test("a picture standing on the XZ plane has its height along Z", () => {
  const c = imageCorners(entry({ plane: { origin: [0, 0, 0], normal: [0, -1, 0], xdir: [1, 0, 0] } }));
  near(c[2][0], 50);
  near(c[2][2], 25);
  near(c[2][1], 0);
});

test("flips mirror the texture coordinates", () => {
  assert.deepEqual(imageUvs(entry()), [0, 0, 1, 0, 1, 1, 0, 1]);
  assert.deepEqual(imageUvs(entry({ flip_u: true })), [1, 0, 0, 0, 0, 1, 1, 1]);
  assert.deepEqual(imageUvs(entry({ flip_v: true })), [0, 1, 1, 1, 1, 0, 0, 0]);
});

test("a model point becomes plane coordinates from the center, and the picture's extent is checked", () => {
  const e = entry();
  const [a, b] = planeCoords(e, [30, 10, 5]);
  near(a, 20);
  near(b, 10);
  assert.ok(onPicture(e, [50, 25]));
  assert.ok(!onPicture(e, [50.5, 0]));
  near(pickedDistance([0, 0], [3, 4]), 5);
});

test("a picture's opacity is kept between 5 and 100 percent and a huge photo is reduced to a 4096 side", () => {
  assert.equal(imageOpacity({}), 1);
  assert.equal(imageOpacity({ opacity: 0.4 }), 0.4);
  assert.equal(imageOpacity({ opacity: 0 }), 0.05);
  assert.equal(imageOpacity({ opacity: NaN }), 1);
  assert.deepEqual(textureSize([8000, 4000]), [4096, 2048]);
  assert.deepEqual(textureSize([800, 600]), [800, 600]);
});
