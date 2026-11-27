// Pins of today's gizmo behavior: for every kind of gizmo, the geometry, colors, labels, hit tests and drag results of the real
// Manipulator, PullGizmo and MirrorArrow code, compared with golden numbers in fixtures/gizmopins.json. A refactor of the gizmo code must leave every
// number as it is; if one differs the refactor changed behavior (fix the refactor, never the pin).
// Regenerate the fixture only on purpose, from unrefactored code:  PIN_WRITE=1 node --test tests/gizmopins.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { makeView, snapManipulator, snapObj, snapEl, hitGrid, candidates, nums, sha } from "./gizmoharness.mjs";

const warn = console.warn;
console.warn = () => {}; // three.js warns when a line is given more points than it had; the real code does this too
const view = makeView(); // sets up the fake DOM before the gizmo modules load
const { Manipulator } = await import("../src/manipulator.ts");
const { PullGizmo } = await import("../src/pullgizmo.ts");
const { MirrorArrow } = await import("../src/pushpullarrows.ts");
const { PullDirection } = await import("../src/pulldir.ts");
const { PushPullState } = await import("../src/pushpullstate.ts");

const FIXTURE = new URL("./fixtures/gizmopins.json", import.meta.url);
const handle = (over) => ({ param: "p", label: "Size", anchor: [0, 0, 0], direction: [1, 0, 0], scale: 1, min: null, max: null, toggle: false, unit: "mm", value: 10, ...over });

const SCENES = {
  moveArrow: [handle({ param: "mx", label: "X", kind: "move", anchor: [0, 0, 0], direction: [1, 0, 0], value: 0 }), handle({ param: "my", label: "Y", kind: "move", direction: [0, 1, 0], value: 0, along: true })],
  plainArrow: [handle({ param: "d", label: "Offset", anchor: [5, 5, 0], direction: [0, 0, 1], value: 4 })],
  resizeCube: [handle({ param: "r", label: "Radius", kind: "resize", anchor: [10, -5, 3], direction: [0, 1, 0], value: 20, symbol: "R", factor: 0.5, min: 1 })],
  pushPull: [handle({ param: "distance", label: "Push/pull", anchor: [0, 10, 0], direction: [0, 0, 1], value: 0, frame: [[1, 0, 0], [0, 1, 0]] })],
  toggle: [handle({ param: "t", label: "Swap", toggle: true, kind: "toggle", anchor: [3, 3, 3], value: 0 })],
  ring: [handle({ param: "rot", label: "Rotate Z", unit: "°", ring: [0, 0, 0, 20], axis: [0, 0, 1], anchor: [20, 0, 0], direction: [0, 1, 0], scale: 3, value: 0, snaps: [0, 90] })],
  arc: [
    handle({ param: "ang", label: "Turn", unit: "°", ring: [0, 0, 0, 20], axis: [0, 0, 1], anchor: [14, 14, 0], direction: [-0.7071, 0.7071, 0], scale: 3, value: 0, arc: true, snaps: [0, 90, 180], snapNames: ["face", "global", "global"] }),
    handle({ param: "a1", label: "A1", kind: "move", anchor: [0, 0, 0], direction: [1, 0, 0], value: 0, along: true, turnedBy: "ang" }),
    handle({ param: "a2", label: "A2", kind: "move", anchor: [0, 0, 0], direction: [0, 1, 0], value: 0, along: true, turnedBy: "ang" }),
  ],
  arcSnapped: [handle({ param: "ang", label: "Turn", unit: "°", ring: [0, 0, 0, 20], axis: [0, 0, 1], anchor: [14, 14, 0], direction: [-0.7071, 0.7071, 0], scale: 3, value: 90.2, arc: true, snaps: [0, 90, 180], snapNames: ["face", "global", "global"] })],
  pie: [handle({ param: "pie", label: "Angle", unit: "°", ring: [0, 0, 0, 15], axis: [0, 0, 1], anchor: [0, 15, 0], direction: [-1, 0, 0], scale: 3, value: 90, pie: true })],
  badge: [handle({ param: "count", label: "Count", badge: true, anchor: [4, 4, 4], value: 5, min: 1, scale: 1, unit: "" })],
  arrowhead: [handle({ param: "pitch", label: "Pitch", kind: "arrow", arrowhead: true, axisFrom: [0, 0, -8], extension: [1, 0, 0], anchor: [0, 0, 6], direction: [0, 0, 1], value: 14 })],
  holeAxis: [handle({ param: "depth", label: "Depth", kind: "resize", anchor: [0, 0, -10], direction: [0, 0, -1], axisFrom: [0, 0, 0], value: 10 })],
  grid: [handle({ param: "cols", label: "Grid", kind: "resize", anchor: [20, 20, 0], direction: [1, 1, 0], value: 4, min: 1, plane: [[10, 0, 0], [0, 10, 0]], links: [{ param: "rows", scale: 1, value: 3 }] })],
  band: [handle({ param: "len", label: "Length", kind: "resize", anchor: [0, 0, 5], direction: [0, 0, 1], value: 0, rest: 6, min: 0 })],
  mixed: [
    handle({ param: "mx", label: "X", kind: "move", anchor: [0, 0, 0], direction: [1, 0, 0], value: 0 }),
    handle({ param: "r", label: "Radius", kind: "resize", anchor: [0, 0, 0], direction: [0, 0, 1], value: 5 }),
    handle({ param: "d", label: "Offset", anchor: [0, 0, 0], direction: [0, 1, 0], value: 4 }),
    handle({ param: "distance", label: "Push/pull", anchor: [10, 10, 0], direction: [0, 0, 1], value: 0, frame: [[1, 0, 0], [0, 1, 0]] }),
    handle({ param: "t", label: "Swap", toggle: true, kind: "toggle", anchor: [-5, 3, 0], value: 0 }),
  ],
};

function build(handles) {
  const m = new Manipulator(view.scene, () => view.camera, view.dom, view.pixelSizeAt);
  const calls = [];
  m.onDrag = (param, value, phase, x, y, linked) => calls.push([param, Math.round(value * 1e9) / 1e9, phase, Math.round(x * 1e3) / 1e3, Math.round(y * 1e3) / 1e3, Object.fromEntries(Object.entries(linked).map(([k, v]) => [k, Math.round(v * 1e9) / 1e9]))]);
  m.setHandles(JSON.parse(JSON.stringify(handles)));
  m.update();
  return { m, calls };
}

const ptr = (x, y) => ({ clientX: x, clientY: y });
const press = (x, y) => ({ clientX: x, clientY: y, button: 0 });

function labels(m) {
  return m.items.map((i) => i.label.textContent);
}

function dragScript(handles, index) {
  const { m, calls } = build(handles);
  const item = m.items[index];
  const out = { index };
  const start = candidates(m, item).find(([x, y]) => m.hit(ptr(x, y)) === item);
  out.start = start ? nums(start) : null;
  if (!start) return out;
  const [sx, sy] = start;
  const down = () => m.down(press(sx, sy));
  const settle = () => m.update();
  // 1. a drag with several moves, released
  out.down = down();
  out.moves = [];
  for (const [dx, dy] of [[30, 0], [0, -40], [80, 60], [-50, 20], [-200, -120], [3, 1]]) {
    m.move(press(sx + dx, sy + dy));
    settle();
    out.moves.push({ calls: calls.length, last: calls[calls.length - 1] ?? null, labels: labels(m), travel: Math.round(item.travel * 1e9) / 1e9 });
  }
  out.dragSnap = snapManipulator(m);
  m.up(press(sx - 10, sy + 5));
  settle();
  out.afterUp = { calls: calls.slice(), active: m.active === null, snap: snapManipulator(m) };
  calls.length = 0;
  // 2. typed entry after a move, Enter
  out.typed = [];
  down();
  m.move(press(sx + 20, sy - 15));
  for (const key of ["-", "1", "2", ".", "5", "Backspace", "*", "2", "q"]) {
    const used = m.key({ key });
    settle();
    out.typed.push([key, used, labels(m)[index], m.typing]);
  }
  m.key({ key: "Enter" });
  out.typedEnd = { calls: calls.slice(), active: m.active === null };
  calls.length = 0;
  // 3. Escape twice: first back to dragging, then cancel
  down();
  m.move(press(sx + 25, sy + 10));
  const k5 = m.key({ key: "5" });
  const e1 = m.key({ key: "Escape" });
  const stillActive = m.active !== null;
  const e2 = m.key({ key: "Escape" });
  out.escape = { k5, e1, stillActive, e2, calls: calls.slice(), active: m.active === null };
  calls.length = 0;
  // 4. typed with the button released, then Enter; and a grid-style Tab
  down();
  m.move(press(sx + 10, sy + 10));
  m.key({ key: "3" });
  m.key({ key: "Tab" });
  m.key({ key: "2" });
  settle();
  const labelTab = labels(m)[index];
  m.up(press(sx, sy));
  const labelReleased = labels(m)[index];
  m.key({ key: "Enter" });
  out.released = { labelTab, labelReleased, calls: calls.slice(), active: m.active === null };
  calls.length = 0;
  // 5. finish() and cancel() entry points
  down();
  m.move(press(sx + 12, sy - 9));
  m.finish();
  out.finish = { calls: calls.slice(), active: m.active === null };
  calls.length = 0;
  down();
  m.move(press(sx + 12, sy - 9));
  m.cancel();
  out.cancel = { calls: calls.slice(), active: m.active === null };
  return out;
}

function sceneResult(handles) {
  const { m } = build(handles);
  const out = { built: snapManipulator(m), grid: hitGrid(m), hover: [] };
  // hover over each item: colors, growth and cursor
  m.items.forEach((item, i) => {
    const start = candidates(m, item).find(([x, y]) => m.hit(ptr(x, y)) === item);
    if (!start) {
      out.hover.push(null);
      return;
    }
    m.hover(ptr(start[0], start[1]));
    m.update();
    out.hover.push({ at: nums(start), snap: snapManipulator(m) });
    m.hover(ptr(0, 0));
    m.update();
  });
  // hidden gizmos and a zoomed view
  m.hidden = true;
  m.update();
  out.hidden = { root: m.root.visible, layer: m.layer.style.display };
  m.hidden = false;
  out.drags = m.items.map((_, i) => dragScript(handles, i));
  return out;
}

function pushPullResult(flip) {
  const state = new PushPullState();
  state.flip = flip;
  const m = new Manipulator(view.scene, () => view.camera, view.dom, view.pixelSizeAt);
  const calls = [];
  m.onDrag = (...a) => calls.push(a.slice(0, 3).concat(nums([a[3], a[4]])));
  m.setHandles(JSON.parse(JSON.stringify(SCENES.pushPull)));
  const mirror = new MirrorArrow(view.scene, view.pixelSizeAt, m, state);
  mirror.update();
  m.update();
  const out = { rest: m.pushPullRest, mirror: snapObj(mirror.group), manip: snapManipulator(m), grid: hitGrid(m, 6) };
  // the red arrow is grabbed through the same handle
  const pull = m.pushPullHandle();
  const a = new THREE.Vector3(...pull.anchor);
  const probe = [];
  for (const k of [0.3, 1, 2, 2.4]) {
    const p = view.parent && m.screen(a.clone().addScaledVector(new THREE.Vector3(...pull.direction), -k * view.pixelSizeAt(a) * 34));
    probe.push(m.hit(ptr(p.x, p.y)) === m.items[0]);
  }
  out.mirrorProbe = probe;
  state.flip = !flip;
  mirror.update();
  m.update();
  out.flipped = { rest: m.pushPullRest, mirror: snapObj(mirror.group), arrow: snapObj(m.items[0].group) };
  mirror.hidden = true;
  mirror.update();
  out.hiddenVisible = mirror.group.visible;
  return out;
}

function tiltResult() {
  const state = new PullDirection();
  const m = new Manipulator(view.scene, () => view.camera, view.dom, view.pixelSizeAt);
  m.setHandles(JSON.parse(JSON.stringify(SCENES.pushPull)));
  m.update();
  const pg = new PullGizmo(view.scene, () => view.camera, view.dom, view.pixelSizeAt, m, state);
  let frames = 0;
  pg.onFrame = () => frames++;
  const snap = () => ({
    visible: pg.group.visible,
    arcs: pg.arcs.map(snapObj),
    pick: snapEl(pg.pick),
    label: snapEl(pg.label),
    dir: state.dir && nums(state.dir),
    normal: state.normal && nums(state.normal),
    tilts: pg.tilts() && nums(pg.tilts()),
    cursor: view.dom.style.cursor ?? "",
  });
  const out = { frames: 0 };
  pg.update();
  out.rest = snap();
  // the hover test over a grid: which arc, if any
  const hits = [];
  for (let y = 0; y < 600; y += 6) for (let x = 0; x < 800; x += 6) {
    const h = pg.hit(ptr(x, y));
    if (h !== null) hits.push([x, y, h]);
  }
  out.hits = { count: hits.length, sha: sha(hits), first: hits.slice(0, 3) };
  const at = (side) => {
    const pts = pg.arcPoints(pg.layout, side).map((p) => pg.screen(p));
    return [pts[10].x, pts[10].y];
  };
  const [rx, ry] = at(0);
  out.hover = pg.hover(ptr(rx, ry));
  pg.update();
  out.hovered = snap();
  out.hoverOff = pg.hover(ptr(1, 1));
  pg.update();
  for (const side of [0, 1]) {
    const [x, y] = at(side);
    const script = { down: pg.down(press(x, y)) };
    script.moves = [];
    for (const [dx, dy] of [[20, 5], [-35, 12], [60, -40], [-300, 0]]) {
      pg.move(press(x + dx, y + dy));
      pg.update();
      script.moves.push(snap());
    }
    pg.up();
    pg.update();
    script.afterUp = snap();
    // typed degrees
    state.reset();
    pg.update();
    script.typed = [];
    script.down2 = pg.down(press(x, y));
    pg.move(press(x + 15, y - 5));
    for (const key of ["3", "0", "Backspace", "5", ".", "5", "q"]) {
      const used = pg.key({ key });
      pg.update();
      script.typed.push([key, used, pg.label.textContent, pg.typing]);
    }
    script.enter = pg.key({ key: "Enter" });
    pg.update();
    script.afterEnter = snap();
    // escape twice, and cancel
    state.reset();
    pg.update();
    pg.down(press(x, y));
    pg.move(press(x + 25, y + 10));
    pg.key({ key: "7" });
    const e1 = pg.key({ key: "Escape" });
    const mid = pg.typing;
    const e2 = pg.key({ key: "Escape" });
    pg.update();
    script.escape = { e1, mid, e2, snap: snap() };
    state.reset();
    pg.update();
    out[`side${side}`] = script;
  }
  // setTilts / tilts
  state.reset();
  pg.update();
  pg.setTilts(20, -10);
  pg.update();
  out.setTilts = snap();
  // hidden while a handle is dragged
  pg.hidden = true;
  pg.update();
  out.hiddenGizmo = snap();
  return out;
}

function compute() {
  const out = { scenes: {} };
  for (const [name, handles] of Object.entries(SCENES)) out.scenes[name] = sceneResult(handles);
  out.pushPull = [pushPullResult(false), pushPullResult(true)];
  out.tilt = tiltResult();
  return out;
}

test("every gizmo kind keeps its geometry, colors, labels, hit tests and drag results", () => {
  const now = JSON.parse(JSON.stringify(compute()));
  if (process.env.PIN_WRITE) {
    fs.mkdirSync(new URL("./fixtures/", import.meta.url), { recursive: true });
    fs.writeFileSync(FIXTURE, JSON.stringify(now));
    return;
  }
  const pinned = JSON.parse(fs.readFileSync(FIXTURE, "utf8"));
  for (const name of Object.keys(pinned.scenes)) assert.deepStrictEqual(now.scenes[name], pinned.scenes[name], `scene ${name}`);
  assert.deepStrictEqual(now.pushPull, pinned.pushPull, "push/pull arrows");
  assert.deepStrictEqual(now.tilt, pinned.tilt, "tilt arcs");
});

test("the pins are not empty: hits, drags and tilts all happened", () => {
  const pinned = JSON.parse(fs.readFileSync(FIXTURE, "utf8"));
  for (const [name, s] of Object.entries(pinned.scenes)) {
    if (name === "badge" || name === "holeAxis") continue;
    assert.ok(s.grid.count > 0 || name === "pie", `${name} has hits`);
  }
  assert.ok(pinned.tilt.hits.count > 0);
  assert.ok(pinned.tilt.side0.moves.length === 4);
});
