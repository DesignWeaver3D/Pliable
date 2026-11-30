import test from "node:test";
import assert from "node:assert/strict";
import { chooseConstraint } from "../src/sketchconstrain.ts";

const s = { points: [{ id: 1, u: 0, v: 0 }, { id: 2, u: 5, v: 1 }], entities: [{ id: 10, type: "line", a: 1, b: 2 }], constraints: [], nextId: 20 };

test("choosing Diameter through the real handler makes it the Radius slot's saved button", () => {
  const messages = [];
  let saved = 0;
  let redraws = 0;
  const mode = { s, selection: [{ kind: "entity", id: 10 }], options: { stripLast: {} }, saveOptions: () => saved++, onToolChange: () => redraws++, host: { status: (t) => messages.push(t) } };
  chooseConstraint(mode, "Diameter"); // a line does not fit: a warning, but the slot still remembers the pick
  assert.equal(mode.options.stripLast.radius, "Diameter");
  assert.equal(saved, 1);
  assert.equal(redraws, 1);
  assert.match(messages[0], /Diameter does not fit/);
  chooseConstraint(mode, "Diameter");
  assert.equal(saved, 1); // unchanged: nothing saved again
  chooseConstraint(mode, "Equal");
  assert.equal(mode.options.stripLast.equal, undefined);
});
