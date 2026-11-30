import test from "node:test";
import assert from "node:assert/strict";
import { installShellMenu } from "../src/shellmenu.ts";

test("the shell's menu runs the file commands and nothing else", () => {
  const ran = [];
  const w = {};
  installShellMenu(w, { "file.new": () => ran.push("new"), "file.open": () => ran.push("open"), "file.save": () => ran.push("save"), "file.saveAs": () => ran.push("saveAs") });
  w.__pliableMenu("file.save");
  w.__pliableMenu("file.saveAs");
  w.__pliableMenu("history.undo");
  w.__pliableMenu("constructor");
  assert.deepEqual(ran, ["save", "saveAs"]);
});
