import test from "node:test";
import assert from "node:assert/strict";
import { settings, updateSettings, SETTING_ENTRIES } from "../src/settings.ts";
import { BOX_KIND_OPTIONS, installBoxKindControl } from "../src/boxkindcontrol.ts";

test("the box kind dropdown lists the four kinds and stays in step with the setting", () => {
  globalThis.document = { body: { classList: { toggle() {}, add() {}, remove() {} }, style: {} }, documentElement: { classList: { toggle() {}, add() {}, remove() {} }, style: {} }, createElement: () => ({ append() {}, set textContent(v) { this._t = v; } }) };
  const select = { value: "", options: [], append(o) { this.options.push(o); } };
  installBoxKindControl(select);
  assert.deepEqual(BOX_KIND_OPTIONS.map((o) => o.value), ["auto", "face", "edge", "vertex"]);
  assert.equal(select.options.length, 4);
  assert.equal(select.value, "auto");
  updateSettings({ boxKind: "edge" });
  assert.equal(select.value, "edge");
  select.value = "vertex";
  select.onchange();
  assert.equal(settings.boxKind, "vertex");
  updateSettings({ boxKind: "auto" });
  assert.ok(!SETTING_ENTRIES.some((e) => e.id === "boxKind"));
});
