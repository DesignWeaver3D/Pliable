import test from "node:test";
import assert from "node:assert/strict";
import { APPLY_TO_TEXT, APPLY_TO_PARAM, applyToVisible } from "../src/applyto.ts";
import { UI_ICONS } from "../src/icons.ts";

test("every word of the Apply to control is in one table, with the owner's tooltips and an icon each", () => {
  assert.equal(APPLY_TO_TEXT.label, "Apply to");
  assert.equal(APPLY_TO_TEXT.choices.original.text, "Original");
  assert.equal(APPLY_TO_TEXT.choices.copy.text, "Copy");
  assert.equal(APPLY_TO_TEXT.choices.original.title, "Original: move, rotate or scale this body.");
  assert.equal(APPLY_TO_TEXT.choices.copy.title, "Copy: leave this body alone and make a new body with the change.");
  for (const c of Object.values(APPLY_TO_TEXT.choices)) assert.ok(UI_ICONS[c.icon], c.icon);
  assert.equal(APPLY_TO_PARAM, "copy");
});

test("the choice shows only for whole-body selections", () => {
  assert.equal(applyToVisible([{ kind: "body" }], false), true);
  assert.equal(applyToVisible([{ kind: "face" }, { kind: "body" }], false), true); // faces that only name a body
  assert.equal(applyToVisible([{ kind: "edge" }], false), false);
  assert.equal(applyToVisible([{ kind: "face" }, { kind: "edge" }], false), false);
  assert.equal(applyToVisible([], false), false);
  assert.equal(applyToVisible([{ kind: "body" }], true), false); // a kept sketch being moved
});

test("Move/Rotate/Scale has no merge choice; other tools keep theirs", async () => {
  const { NO_INTERACTION_CHOICE } = await import("../src/interactionlogic.ts");
  assert.ok(NO_INTERACTION_CHOICE.has("move_body"));
  for (const id of ["push_pull", "add_box", "mirror", "hole_editor"]) assert.ok(!NO_INTERACTION_CHOICE.has(id), id);
});
