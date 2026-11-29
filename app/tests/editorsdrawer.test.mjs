import test from "node:test";
import assert from "node:assert/strict";
import { TOOL_GROUPS, withoutHelpers } from "../src/layout.ts";
import { searchItems, toolKeywords } from "../src/search.ts";

const OLD = { resize_hole: "Resize hole / boss", move_hole: "Move hole / boss", fill_hole: "Fill hole / remove boss" };
const everyTool = [...Object.keys(OLD), "edit_boss", "remove_feature", "hole_editor", "boss_editor", "add_slot", "add_boss", "edit_void", "center_between", "push_pull"].map((id) => ({ id, label: OLD[id] ?? id }));

test("the drawer and the strip list the editors, not the tools they took over", () => {
  const listed = withoutHelpers(everyTool).map((t) => t.id);
  for (const id of [...Object.keys(OLD), "edit_boss", "remove_feature"]) assert.ok(!listed.includes(id), id);
  for (const id of ["hole_editor", "boss_editor", "add_slot", "add_boss", "edit_void", "push_pull"]) assert.ok(listed.includes(id), id);
  const grouped = TOOL_GROUPS.flatMap((g) => g.tools);
  for (const id of Object.keys(OLD)) assert.ok(!grouped.includes(id), id);
});

test("searching an old name finds an editor", () => {
  const entries = withoutHelpers(everyTool).map((t) => ({ label: t.id === "hole_editor" ? "Hole Editor" : t.id === "boss_editor" ? "Boss Editor" : t.label, scope: "tool", keywords: toolKeywords(t.id) }));
  for (const word of ["resize", "move hole", "move boss", "fill", "fill hole", "remove boss", "remove", "hole", "boss"]) {
    const found = searchItems(entries, word).map((e) => e.label);
    assert.ok(found.includes("Hole Editor") || found.includes("Boss Editor"), word);
  }
  assert.ok(searchItems(entries, "resize boss").some((e) => e.label === "Boss Editor"));
  assert.ok(searchItems(entries, "fill hole").some((e) => e.label === "Hole Editor"));
});
