import test from "node:test";
import assert from "node:assert/strict";
import { MODE_GROUPS, MODE_MEMBERS, modeGroupOf, modeGroupTools } from "../src/modetools.ts";

const info = (id) => ({ id, label: id, accepts: { faces: [0, 0], edges: [1, null] }, params: [] });

test("the fillet and chamfer modes are one drawer entry with every edge tool as a member", () => {
  const entries = modeGroupTools([info("fillet_chamfer"), info("variable_fillet"), info("fillet_per_edge")]);
  for (const id of ["fillet_chamfer", "chamfer_two_distances", "chamfer_distance_angle", "round_face"]) assert.ok(MODE_MEMBERS.has(id));
  assert.deepEqual(entries.map((e) => e.id), ["fillet_modes"]);
  assert.deepEqual(entries[0].accepts.edges, [0, null]);
  assert.deepEqual(entries[0].accepts.faces, [0, null]); // edges or faces: faces alone round their edges
  assert.ok(MODE_MEMBERS.has("variable_fillet") && MODE_MEMBERS.has("fillet_per_edge"));
});

test("a member and its group find the same group; others find none", () => {
  assert.equal(modeGroupOf("fillet_per_edge"), MODE_GROUPS[0]);
  assert.equal(modeGroupOf("fillet_modes"), MODE_GROUPS[0]);
  assert.equal(modeGroupOf("push_pull"), null);
});

test("a group whose first mode the core did not list gets no entry", () => {
  assert.deepEqual(modeGroupTools([info("fillet_per_edge"), info("variable_fillet")]), []);
});

test("the four arrays are one drawer entry that accepts nothing selected", () => {
  const entries = modeGroupTools([info("linear_array"), info("circular_array")]);
  for (const id of ["linear_array", "circular_array", "concentric_array", "path_array"]) assert.ok(MODE_MEMBERS.has(id));
  assert.deepEqual(entries.map((e) => e.id), ["array_modes"]);
  assert.equal(entries[0].accepts.anyOf, undefined);
  assert.equal(modeGroupOf("path_array").id, "array_modes");
});

test("the six primitives are one Add entry", () => {
  const entries = modeGroupTools([info("add_box"), info("add_cone")]);
  for (const id of ["add_box", "add_cylinder", "add_sphere", "add_cone", "add_torus", "add_prism"]) assert.ok(MODE_MEMBERS.has(id));
  assert.ok(entries.some((e) => e.id === "add_modes"));
});
