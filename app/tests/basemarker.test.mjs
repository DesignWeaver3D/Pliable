// The base marker of a destination pick is shown only while that pick is armed.
import test from "node:test";
import assert from "node:assert/strict";
import { BaseMarkerState } from "../src/basemarker.ts";

test("a pick with a from point shows the marker while armed and removes it when the pick ends", () => {
  const m = new BaseMarkerState();
  m.arm();
  assert.equal(m.visible, true);
  m.end(); // a point was picked, or the pick was cancelled
  assert.equal(m.visible, false);
});

test("a marker a caller put up stays after a plain pick ends (the other tools keep their behavior)", () => {
  const m = new BaseMarkerState();
  m.show(true);
  m.end();
  assert.equal(m.visible, true);
  m.show(false);
  assert.equal(m.visible, false);
});

test("removing the marker by hand during an armed pick leaves it removed", () => {
  const m = new BaseMarkerState();
  m.arm();
  m.show(false);
  m.end();
  assert.equal(m.visible, false);
});
