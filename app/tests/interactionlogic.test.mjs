import test from "node:test";
import assert from "node:assert/strict";
import { InteractionState } from "../src/interactionlogic.ts";

test("nothing is sent until the user chooses, and the core's value shows meanwhile", () => {
  const s = new InteractionState();
  assert.equal(s.sent(), null);
  assert.equal(s.effective("this"), "this");
  s.setReport({ value: "others", options: ["this", "others"] });
  assert.equal(s.effective("this"), "others");
  assert.equal(s.sent(), null);
  s.choose("this");
  assert.equal(s.effective("this"), "this");
  assert.equal(s.sent(), "this");
});

test("reset forgets the choice and announces it once", () => {
  const s = new InteractionState();
  let n = 0;
  s.subscribe(() => n++);
  s.reset();
  assert.equal(n, 0);
  s.choose("others");
  s.reset();
  assert.equal(n, 2);
  assert.equal(s.sent(), null);
});

test("the control hides without a tool default and when the core offers one option", () => {
  const s = new InteractionState();
  assert.equal(s.visible(null), false);
  assert.equal(s.visible(undefined), false);
  assert.equal(s.visible("this"), true);
  s.setReport({ value: "others", options: ["others"] });
  assert.equal(s.visible("this"), false);
  s.setReport({ value: "this", options: ["this", "others"] });
  assert.equal(s.visible("this"), true);
  s.setReport(undefined);
  assert.equal(s.report, null);
});

test("unsubscribe stops the callback", () => {
  const s = new InteractionState();
  let n = 0;
  const stop = s.subscribe(() => n++);
  stop();
  s.choose("this");
  assert.equal(n, 0);
});

test("the control shows only for tools with an interaction default (Move/Rotate/Scale and Mirror have none)", async () => {
  const { InteractionState } = await import("../src/interactionlogic.ts");
  const s = new InteractionState();
  const tools = { push_pull: "this", revolve_face: "this", move_body: undefined, mirror: null };
  const shown = Object.entries(tools).filter(([, d]) => s.visible(d)).map(([id]) => id);
  assert.deepEqual(shown, ["push_pull", "revolve_face"]);
});

test("every text of the control is in one table and the values stay this/others", async () => {
  const { INTERACT_HEADING, INTERACT_LABELS, INTERACT_TITLE } = await import("../src/interactionlogic.ts");
  assert.equal(INTERACT_HEADING, "Overlapping bodies");
  assert.deepEqual(INTERACT_LABELS, { this: "Ignore", others: "Include" });
  assert.match(INTERACT_TITLE, /^Include: the result is added to or subtracted from the visible, unlocked bodies it overlaps. Ignore: it only affects its own body/);
});
