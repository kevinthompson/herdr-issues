import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { WORKING_MARK } from "../mod/space-name.js";
import { issueIdsInBranch, shortTitle, tabNameRenames } from "../mod/tab-names.js";

const ISSUE = { issueId: "#12", title: "Fix the list", issueSpace: "#12" };

const renameFor = ({
  spaceName = "herdr-issues",
  tab = { name: "1", named: false },
  program = "claude",
  issue = ISSUE,
  panelNames = new Map(),
} = {}) => {
  const space = { id: "s1", name: spaceName, tabs: [{ id: "t1", ...tab }] };
  const pane = { tab: "t1", cwd: "/repo", branch: "12-fix-the-list", program: { key: program } };
  return tabNameRenames([space], [pane], () => issue, panelNames)[0]?.name;
};

describe("tabNameRenames", () => {
  test("names an unnamed tab after the issue, with its ID when the space isn't named after it", () => {
    assert.equal(renameFor(), "#12 Fix the list");
  });

  test("leaves the ID out when the space is named after the issue", () => {
    assert.equal(renameFor({ spaceName: `${WORKING_MARK}   #12` }), "Fix the list");
  });

  test("renames a tab still called Claude", () => {
    assert.equal(renameFor({ tab: { name: "Claude", named: true } }), "#12 Fix the list");
  });

  test("keeps a name the person gave the tab", () => {
    assert.equal(renameFor({ tab: { name: "Review", named: true } }), undefined);
  });

  test("doesn't rename a tab the panel already named while the title is unchanged", () => {
    const panelNames = new Map([["t1", "#12 Fix the list"]]);
    assert.equal(renameFor({ tab: { name: "#12 Fix the list", named: true }, panelNames }), undefined);
  });

  test("renames a tab the panel named once the issue's title changes", () => {
    const panelNames = new Map([["t1", "#12 Fix the list"]]);
    const issue = { ...ISSUE, title: "Fix the board" };
    assert.equal(renameFor({ tab: { name: "#12 Fix the list", named: true }, panelNames, issue }), "#12 Fix the board");
  });

  test("leaves tabs without a Claude terminal on an issue's branch alone", () => {
    assert.equal(renameFor({ program: "shell" }), undefined);
    assert.equal(renameFor({ issue: null }), undefined);
  });
});

describe("shortTitle", () => {
  test("cuts a long title at a word and marks the cut", () => {
    assert.equal(shortTitle("Name an issue session's tab in the panel"), "Name an issue session's tab…");
  });
});

describe("issueIdsInBranch", () => {
  test("reads each tracker's IDs from its branch names", () => {
    assert.deepEqual(issueIdsInBranch({ kind: "github" }, "266-name-a-tab"), ["#266"]);
    assert.deepEqual(issueIdsInBranch({ kind: "linear" }, "kevin/cal-123-name-a-tab"), ["CAL-123"]);
    assert.deepEqual(issueIdsInBranch({ kind: "beads" }, "notes-a1b-name"), ["notes-a1b", "notes-a1b-name"]);
    assert.deepEqual(issueIdsInBranch({ kind: "github" }, "worktree-scratch"), []);
  });
});
