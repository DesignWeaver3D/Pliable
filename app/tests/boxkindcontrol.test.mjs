import test from "node:test";
import assert from "node:assert/strict";
import { settings, updateSettings, SETTING_ENTRIES } from "../src/settings.ts";
import { BOX_KIND_OPTIONS, boxKindLabel, installBoxKindControl } from "../src/boxkindcontrol.ts";

test("the box kind button names the four kinds and stays in step with the setting", () => {
  const el = () => ({ children: [], classList: { toggle() {}, add() {}, remove() {} }, style: {}, setAttribute() {}, append(...c) { this.children.push(...c); }, appendChild(c) { this.children.push(c); return c; }, setAttributeNS() {} });
  globalThis.document = { body: el(), documentElement: el(), createElement: el, createElementNS: el };
  const button = { ...el(), addEventListener() {} };
  const name = el();
  globalThis.document.createElement = (t) => (t === "span" ? name : el());
  installBoxKindControl(button);
  assert.deepEqual(BOX_KIND_OPTIONS.map((o) => o.value), ["auto", "face", "edge", "vertex"]);
  assert.equal(name.textContent, "All");
  updateSettings({ boxKind: "edge" });
  assert.equal(name.textContent, "Edges");
  assert.equal(boxKindLabel("vertex"), "Vertices");
  assert.equal(boxKindLabel("face"), "Faces");
  assert.ok(button.title.includes("Kept on this computer"));
  updateSettings({ boxKind: "auto" });
  assert.equal(settings.boxKind, "auto");
  assert.ok(!SETTING_ENTRIES.some((e) => e.id === "boxKind"));
});
