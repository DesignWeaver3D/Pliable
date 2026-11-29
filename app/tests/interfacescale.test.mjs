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

test("the interface scale is 100 when nothing is saved", async () => {
  const { settings } = await load(null, "scale-default");
  assert.equal(settings.interfaceScale, 100);
});

test("a saved scale is kept, rounded to steps of 5 and clamped to 50..300", async () => {
  assert.equal((await load(JSON.stringify({ interfaceScale: 150 }), "scale-150")).settings.interfaceScale, 150);
  assert.equal((await load(JSON.stringify({ interfaceScale: 20 }), "scale-low")).settings.interfaceScale, 50);
  assert.equal((await load(JSON.stringify({ interfaceScale: 9999 }), "scale-high")).settings.interfaceScale, 300);
  assert.equal((await load(JSON.stringify({ interfaceScale: 133 }), "scale-round")).settings.interfaceScale, 135);
  assert.equal((await load(JSON.stringify({ interfaceScale: "big" }), "scale-text")).settings.interfaceScale, 100);
});

test("changing the scale is clamped and saved, and does not fail without the desktop shell", async () => {
  const mod = await load(null, "scale-change");
  globalThis.localStorage = { getItem: () => null, setItem: (_k, v) => (globalThis.__stored = v) };
  try {
    mod.updateSettings({ interfaceScale: 900 });
    assert.equal(mod.settings.interfaceScale, 300);
    mod.updateSettings({ interfaceScale: 125 });
  } finally {
    delete globalThis.localStorage;
  }
  assert.equal(JSON.parse(globalThis.__stored).interfaceScale, 125);
});

test("in the desktop shell the scale calls the webview zoom with a factor", async () => {
  const calls = [];
  globalThis.__TAURI_INTERNALS__ = { invoke: async (cmd, args) => void calls.push([cmd, args]) };
  try {
    const mod = await load(JSON.stringify({ interfaceScale: 150 }), "scale-shell");
    assert.deepEqual(calls[0], ["plugin:webview|set_webview_zoom", { value: 1.5 }]);
    globalThis.localStorage = { getItem: () => null, setItem: () => {} };
    mod.updateSettings({ interfaceScale: 100 });
    delete globalThis.localStorage;
    assert.deepEqual(calls[1], ["plugin:webview|set_webview_zoom", { value: 1 }]);
  } finally {
    delete globalThis.__TAURI_INTERNALS__;
  }
});
