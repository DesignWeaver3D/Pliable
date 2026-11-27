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
  assert.equal(applyToVisible([{ kind: "body" }], false, 3), true);
  assert.equal(applyToVisible([{ kind: "face" }, { kind: "body" }], false, 3), true); // faces that only name a body
  assert.equal(applyToVisible([{ kind: "edge" }], false, 1), false);
  assert.equal(applyToVisible([{ kind: "vertex" }], false, 1), false);
  assert.equal(applyToVisible([{ kind: "face" }, { kind: "edge" }], false, 1), false);
  assert.equal(applyToVisible([{ kind: "body" }], true, 1), true); // a kept sketch being moved can be copied too
});

test("with nothing selected the choice shows for a one-body model (the whole model) and not for several bodies", () => {
  assert.equal(applyToVisible([], false, 1), true);
  assert.equal(applyToVisible([], false, 2), false); // the tool waits for a selection
  assert.equal(applyToVisible([], false, 0), false);
  assert.equal(applyToVisible([], true, 3), true); // a kept sketch chosen by its row: no selection, several bodies
});

test("the choice follows a changing selection", () => {
  const steps = [
    [[], 1, true], // opened with nothing selected on a one-body model
    [[{ kind: "body" }], 1, true], // a body selected
    [[{ kind: "edge" }], 1, false], // then an edge
    [[], 1, true], // deselected
    [[], 3, false], // several bodies and nothing selected
    [[{ kind: "face" }], 3, true],
  ];
  for (const [sels, bodies, shown] of steps) assert.equal(applyToVisible(sels, false, bodies), shown, JSON.stringify([sels, bodies]));
});

test("Move/Rotate/Scale has no merge choice; other tools keep theirs", async () => {
  const { NO_INTERACTION_CHOICE } = await import("../src/interactionlogic.ts");
  assert.ok(NO_INTERACTION_CHOICE.has("move_body"));
  for (const id of ["push_pull", "add_box", "mirror", "hole_editor"]) assert.ok(!NO_INTERACTION_CHOICE.has(id), id);
});
