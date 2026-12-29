import { test } from "node:test";
import assert from "node:assert/strict";
import { afterSave, asking, openedFrom, titleName } from "../src/projectfile.ts";

test("a project opened from a file is not named in the title until the shell has written it", () => {
  const opened = openedFrom("bracket.plbl");
  assert.equal(opened.name, "bracket.plbl", "the name still suggests the file name when saving");
  assert.equal(titleName(opened), null);
  assert.equal(titleName(afterSave(opened, false, "bracket.plbl")), "bracket.plbl");
});

test("opening another file of the same name takes the name out of the title again", () => {
  const saved = afterSave(openedFrom(null), false, "bracket.plbl");
  assert.equal(titleName(saved), "bracket.plbl");
  assert.equal(titleName(openedFrom("bracket.plbl")), null);
  assert.equal(titleName(openedFrom(null)), null);
});

test("a save that asks keeps the name as a suggestion and out of the title", () => {
  const saved = afterSave(openedFrom(null), false, "a.plbl");
  assert.deepEqual(asking(saved), { name: "a.plbl", written: false });
});

test("a save with no report keeps the name, unless it asked for a new one", () => {
  const opened = openedFrom("a.plbl");
  assert.deepEqual(afterSave(opened, false, null), opened);
  assert.deepEqual(afterSave(opened, true, null), { name: null, written: false });
  assert.deepEqual(afterSave(opened, true, "b.plbl"), { name: "b.plbl", written: true });
});
