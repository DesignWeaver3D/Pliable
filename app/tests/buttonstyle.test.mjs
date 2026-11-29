import test from "node:test";
import assert from "node:assert/strict";

/** Load a fresh copy of the settings module with this saved text in storage. */
async function load(saved, tag) {
  globalThis.localStorage = { getItem: () => saved, setItem: (_k, v) => (globalThis.__stored = v) };
  try {
    return await import(`../src/settings.ts?${tag}`);
  } finally {
    delete globalThis.localStorage;
  }
}

test("the button style is in-line when nothing is saved", async () => {
  const { settings } = await load(null, "default");
  assert.equal(settings.buttonStyle, "inline");
});

test("a saved stacked button style is kept and an unknown one falls back to in-line", async () => {
  assert.equal((await load(JSON.stringify({ buttonStyle: "stacked" }), "stacked")).settings.buttonStyle, "stacked");
  assert.equal((await load(JSON.stringify({ buttonStyle: "wide" }), "bad")).settings.buttonStyle, "inline");
});

test("changing the button style is saved", async () => {
  const mod = await load(null, "change");
  globalThis.localStorage = { getItem: () => null, setItem: (_k, v) => (globalThis.__stored = v) };
  try {
    mod.updateSettings({ buttonStyle: "stacked" });
  } finally {
    delete globalThis.localStorage;
  }
  assert.equal(JSON.parse(globalThis.__stored).buttonStyle, "stacked");
});
