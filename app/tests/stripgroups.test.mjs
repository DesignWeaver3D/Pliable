import test from "node:test";
import assert from "node:assert/strict";
import { groupingFor, pickTools, SECOND_ROW, TOP_ROW } from "../src/stripgroups.ts";

const sel = (kind) => ({ kind, id: 1 });

test("the grouping follows the kinds in the selection", () => {
  assert.equal(groupingFor([]), "none");
  assert.equal(groupingFor([sel("body"), sel("body")]), "none");
  assert.equal(groupingFor([sel("face"), sel("face")]), "face");
  assert.equal(groupingFor([sel("edge")]), "edge");
  assert.equal(groupingFor([sel("face"), sel("edge")]), "mixed");
  assert.equal(groupingFor([sel("vertex")]), "mixed");
});

test("the first row has no repeats and the rows hold tool ids only once each", () => {
  assert.equal(new Set(TOP_ROW).size, TOP_ROW.length);
  for (const ids of Object.values(SECOND_ROW)) assert.equal(new Set(ids).size, ids.length);
  for (const ids of Object.values(SECOND_ROW)) for (const id of ids) assert.ok(!TOP_ROW.includes(id), id);
});

test("pickTools keeps the order of the ids and skips tools that are not there", () => {
  const tools = [{ id: "b" }, { id: "a" }];
  assert.deepEqual(pickTools(["a", "x", "b"], tools).map((t) => t.id), ["a", "b"]);
});
