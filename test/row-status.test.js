import assert from "node:assert/strict";
import { test } from "node:test";
import { stubHerdr } from "./support/herdr.js";
import { byId, callArg, walk } from "./support/gpui.js";
import Issues from "../mod/main.js";
import { Openings } from "../mod/openings.js";

const theme = new Proxy({}, { get: () => "#000000" });
const backlogIssue = { id: "#7", title: "A", status: "backlog", priority: 0, order: null, labels: [], blockedBy: [] };
const statuses = ["backlog", "todo", "done"];

function drawRow(t, { writable = true, ...fields } = {}) {
  const overlays = [];
  stubHerdr(t, { openOverlay: (overlay) => overlays.push(overlay) });
  const issue = { ...backlogIssue, ...fields };
  const panel = Object.assign(Object.create(Issues.prototype), {
    issues: [issue],
    tracker: { writable, statuses },
    project: { root: "/repository", on: null },
    openings: new Openings(),
    links: { hasIssue: () => true, onOpen: () => {} },
    openId: null,
  });
  const row = panel.row(issue, theme);
  return { panel, row, status: byId(row, "row-status-#7"), overlays };
}

// Sends a left click to the element and then, unless a handler stops it, to the row around it.
function click(element, row) {
  for (const event of ["on_mouse_down", "on_mouse_up", "on_click"]) {
    let stopped = false;
    const cx = { stop_propagation: () => (stopped = true), notify: () => {} };
    for (const node of [element, row]) {
      for (const [name, ...args] of node.calls) if (name === event && !stopped) args.at(-1)({}, cx);
    }
  }
}

const iconPath = (status) =>
  callArg(
    [...walk(status)].find((node) => node.tag === "svg"),
    "path",
  );

test("clicking a row's status icon opens the status menu without opening the issue", (t) => {
  const { panel, row, status, overlays } = drawRow(t);
  click(status, row);
  assert.equal(panel.openId, null);
  assert.equal(overlays.length, 1);
  assert.deepEqual(overlays[0].props, {
    menu: "status",
    root: "/repository",
    on: null,
    id: "#7",
    current: "backlog",
    statuses,
  });
});

test("a row's status icon can't be clicked when the tracker isn't writable, so the click opens the issue", (t) => {
  const { panel, row, status, overlays } = drawRow(t, { writable: false });
  assert.equal(iconPath(status), "mods/issues/icons/backlog.svg");
  assert.equal(callArg(status, "on_click"), undefined);
  click(status, row);
  assert.equal(overlays.length, 0);
  assert.equal(panel.openId, "#7");
});

test("a blocked issue's row shows the issue's own status", (t) => {
  const { status } = drawRow(t, { status: "todo", blockedBy: ["#1"] });
  assert.equal(iconPath(status), "mods/issues/icons/todo.svg");
});

test("an issue whose status the panel doesn't know shows a stand-in icon and can still be changed", (t) => {
  const { row, status, overlays } = drawRow(t, { status: "paused" });
  assert.equal(iconPath(status), "mods/issues/icons/circle-dashed.svg");
  click(status, row);
  assert.equal(overlays[0].props.current, "paused");
});
