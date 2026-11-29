// Shared set-up for the gizmo pin tests: a fake DOM, a fixed camera, and snapshots of everything a gizmo draws and does.
// Not a test file itself (the test runner only picks up *.test.mjs).
import * as THREE from "three";
import crypto from "node:crypto";

class FakeEl {
  constructor(tag = "div") {
    this.tag = tag;
    this.style = {};
    this.children = [];
    this.listeners = {};
    this.textContent = "";
    this.title = "";
    this.hidden = false;
    this.parentElement = null;
  }
  append(...c) {
    for (const x of c) {
      this.children.push(x);
      if (x && typeof x === "object") x.parentElement = this;
    }
  }
  prepend(...c) {
    this.append(...c);
  }
  replaceChildren() {
    this.children = [];
  }
  addEventListener(name, fn) {
    (this.listeners[name] ??= []).push(fn);
  }
  setAttribute() {}
  getBoundingClientRect() {
    return { left: 0, top: 0, width: 800, height: 600 };
  }
  set innerHTML(v) {
    this._html = v;
  }
  get firstElementChild() {
    return new FakeEl("svg");
  }
}

export function installDom() {
  globalThis.document = { createElement: (t) => new FakeEl(t), createElementNS: (_n, t) => new FakeEl(t), activeElement: null };
  globalThis.getComputedStyle = () => ({ position: "relative" });
}

/** A fixed view: camera, a size per pixel that depends on distance, and a scene. */
export function makeView() {
  installDom();
  const camera = new THREE.PerspectiveCamera(45, 800 / 600, 0.1, 2000);
  camera.up.set(0, 0, 1);
  camera.position.set(60, -80, 50);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
  const pixelSizeAt = (p) => (p.distanceTo(camera.position) * 2 * Math.tan((22.5 * Math.PI) / 180)) / 600;
  const scene = new THREE.Scene();
  const parent = new FakeEl("div");
  const dom = new FakeEl("canvas");
  parent.append(dom);
  return { camera, pixelSizeAt, scene, dom, parent };
}

const r9 = (n) => {
  const v = Math.round(n * 1e9) / 1e9;
  return Object.is(v, -0) ? 0 : v;
};

export function nums(a) {
  return Array.from(a, r9);
}

/** Everything one three.js object draws, recursively, as plain numbers and strings. */
export function snapObj(o) {
  const out = {
    type: o.type,
    pos: nums(o.position.toArray()),
    quat: nums(o.quaternion.toArray()),
    scale: nums(o.scale.toArray()),
    visible: o.visible,
    order: o.renderOrder,
  };
  if (o.geometry) {
    const g = o.geometry;
    out.geom = g.type;
    if (g.parameters) out.params = JSON.parse(JSON.stringify(g.parameters));
    const p = g.getAttribute?.("position");
    if (p) out.points = nums(p.array.slice(0, p.count * 3));
  }
  if (o.material) {
    const m = o.material;
    out.mat = { color: m.color.getHex(), opacity: r9(m.opacity), side: m.side, transparent: m.transparent, depthTest: m.depthTest };
  }
  if (o.userData?.base) out.base = nums(o.userData.base.toArray());
  out.children = o.children.map(snapObj);
  return out;
}

export function snapEl(el) {
  return { style: { ...el.style }, text: el.textContent, title: el.title, hidden: el.hidden };
}

export function sha(list) {
  return crypto.createHash("sha1").update(JSON.stringify(list)).digest("hex");
}

/** The state of a Manipulator after update(): every item's group, labels and the info the frame refit. */
export function snapManipulator(m) {
  return {
    root: { visible: m.root.visible },
    layer: m.layer.style.display ?? "",
    cursor: m.dom.style.cursor ?? "",
    items: m.items.map((item) => ({
      info: JSON.parse(JSON.stringify(item.info, (_k, v) => (typeof v === "number" ? r9(v) : v))),
      group: snapObj(item.group),
      axis: item.axis ? { pos: nums(item.axis.position.toArray()), scale: nums(item.axis.scale.toArray()), children: item.axis.children.map(snapObj) } : null,
      label: snapEl(item.label),
      travel: r9(item.travel),
      shift: nums(item.shift.toArray()),
      grid: item.grid ?? null,
    })),
  };
}

/** Which item index (or null) the manipulator hits at every point of a grid; the list is hashed, with its count. */
export function hitGrid(m, step = 8) {
  const hits = [];
  for (let y = 0; y < 600; y += step) {
    for (let x = 0; x < 800; x += step) {
      const it = m.hit({ clientX: x, clientY: y });
      if (it) hits.push([x, y, m.items.indexOf(it)]);
    }
  }
  return { count: hits.length, sha: sha(hits), first: hits.slice(0, 3) };
}

/** Pointer positions on or near an item: along its arm in screen space and on its arc, to start a drag from. */
export function candidates(m, item) {
  const out = [];
  if (item.axis && item.info.arc) {
    const circle = item.axis.children[0];
    circle.updateWorldMatrix(true, false);
    const pos = circle.geometry.getAttribute("position");
    for (const i of [12, 6, 18]) {
      const p = m.screen(circle.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i)));
      out.push([p.x, p.y]);
    }
    return out;
  }
  const tip = m.tipPoint(item);
  const dir = new THREE.Vector3(...item.info.direction);
  const a = m.screen(tip);
  for (const k of [0, 0.3, 0.6, 0.8, 1, 1.5, 2, 2.5]) {
    const p = m.screen(tip.clone().addScaledVector(dir, m.pixelSizeAt(tip) * 34 * k));
    out.push([p.x, p.y]);
  }
  out.push([a.x, a.y]);
  return out;
}
