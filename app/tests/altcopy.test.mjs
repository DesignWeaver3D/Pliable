// Alt copy on the Move/Rotate/Scale gizmo: a bare tap of Alt toggles Copy; Alt held with a mouse press is not a tap.
import test from "node:test";
import assert from "node:assert/strict";
import { AltCopyToggle, altCopyApplies, ALT_COPY_TEXT } from "../src/altcopy.ts";
import { keyNames } from "../src/platform.ts";

function make(applies = true) {
  const state = { copy: false, applies, said: [], sets: [] };
  const toggle = new AltCopyToggle({
    applies: () => state.applies,
    current: () => state.copy,
    set: (c) => ((state.copy = c), state.sets.push(c)),
    say: (t) => state.said.push(t),
  });
  const tap = () => {
    const down = toggle.keyDown("Alt");
    const up = toggle.keyUp("Alt");
    return [down, up];
  };
  return { state, toggle, tap };
}

test("Alt copy applies only to Move/Rotate/Scale where the Apply to row shows", () => {
  assert.equal(altCopyApplies("move_body", true), true);
  assert.equal(altCopyApplies("move_body", false), false); // edges, vertices, several bodies and nothing selected
  assert.equal(altCopyApplies("push_pull", true), false);
  assert.equal(altCopyApplies(null, true), false);
});

test("a tap before the drag switches Copy on, and the state at release is what applies", () => {
  const { state, tap, toggle } = make();
  tap();
  assert.equal(state.copy, true);
  toggle.spoil(); // the drag's mouse press
  assert.equal(state.copy, true); // still on at release
});

test("a tap during the drag toggles, and so does a tap while a value is typed", () => {
  const { state, tap, toggle } = make();
  toggle.spoil(); // the drag begins with a mouse press
  tap();
  assert.equal(state.copy, true);
  toggle.keyDown("5"); // value entry: digits are other keys, but the Alt tap itself is a bare press
  toggle.keyUp("5");
  tap();
  assert.equal(state.copy, false);
  tap();
  assert.equal(state.copy, true);
});

test("two taps cancel each other", () => {
  const { state, tap } = make();
  tap();
  tap();
  assert.equal(state.copy, false);
  assert.deepEqual(state.sets, [true, false]);
});

test("Alt held with a mouse press is not a tap, and Alt with another key is not a tap", () => {
  const { state, toggle } = make();
  toggle.keyDown("Alt");
  toggle.spoil(); // Alt+click (also face cycling on the model)
  toggle.keyUp("Alt");
  assert.equal(state.copy, false);
  toggle.keyDown("Alt");
  toggle.keyDown("h"); // Alt+H
  toggle.keyUp("h");
  toggle.keyUp("Alt");
  assert.equal(state.copy, false);
  assert.deepEqual(state.sets, []);
});

test("a held Alt does not repeat the toggle", () => {
  const { state, toggle } = make();
  toggle.keyDown("Alt");
  toggle.keyDown("Alt", true);
  toggle.keyDown("Alt", true);
  toggle.keyUp("Alt");
  assert.equal(state.copy, true);
  assert.deepEqual(state.sets, [true]);
});

test("the status line says Alt: copy on or off", () => {
  const { state, tap } = make();
  tap();
  tap();
  assert.deepEqual(state.said, [keyNames("Alt: copy on"), keyNames("Alt: copy off")]); // Option instead of Alt on a Mac
  assert.equal(ALT_COPY_TEXT.on, "Alt: copy on");
  assert.equal(ALT_COPY_TEXT.off, "Alt: copy off");
});

test("nothing happens, and the browser's menu is not held back, where the rule does not apply", () => {
  const off = make(false);
  assert.deepEqual(off.tap(), [false, false]);
  assert.equal(off.state.copy, false);
  assert.deepEqual(make(true).tap(), [true, true]); // the key events are ours: the caller stops the menu
});
