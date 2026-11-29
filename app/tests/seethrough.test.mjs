import test from "node:test";
import assert from "node:assert/strict";
import { settings, updateSettings } from "../src/settings.ts";

test("see-through opacity defaults to 12 percent and updates live", () => {
  assert.equal(settings.seeThroughOpacity, 12);
  let calls = 0;
  updateSettings({ seeThroughOpacity: 30 });
  assert.equal(settings.seeThroughOpacity, 30);
  assert.equal(calls, 0);
});

test("settings search has no See-through toggle row but keeps the opacity row", async () => {
  const { SETTING_ENTRIES } = await import("../src/settings.ts");
  const ids = SETTING_ENTRIES.map((e) => e.id);
  assert.ok(!ids.includes("seeThrough"));
  assert.ok(ids.includes("seeThroughOpacity"));
});
