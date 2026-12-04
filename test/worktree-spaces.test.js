import assert from "node:assert/strict";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { createRepository, temporaryFolder } from "./support/repository.js";
import { defaults, stubHerdr } from "./support/herdr.js";
import { writePanelSettings, writeSettings } from "./support/settings.js";
import { forgetLookups } from "../core/lookups.js";
import { worktreeCommandArgv } from "../mod/worktree-command.js";
import { bundledIssuesCli, openIssueSpace } from "../mod/issue-space.js";

beforeEach(() => forgetLookups());

// A repository whose issues.json entry is `entry` and whose issues-panel.json entry is `panelEntry`.
function repository(t, entry, panelEntry = {}) {
  const root = createRepository(temporaryFolder(t), { name: "checkout" });
  writeSettings({ repos: { [root]: entry } });
  writePanelSettings({ repos: { [root]: panelEntry } });
  return root;
}

// A running app whose spaces are `spaces`, where `issues worktree` answers with `issuesResult` and every other
// program runs; returns the space commands the panel runs.
function stubApp(t, { spaces = [], issuesResult }) {
  const commands = [];
  const issuesRuns = [];
  stubHerdr(t, {
    spaces: () => spaces,
    panes: () => [],
    updates: () => ({ app: { version: "0.2.0" } }),
    run: (name, args) => commands.push([name, args]),
    exec: async (command, args, options) => {
      if (command !== "node" || args[0] !== bundledIssuesCli()) return defaults.exec(command, args, options);
      issuesRuns.push(args.slice(1));
      return issuesResult(args.slice(1));
    },
  });
  return { commands, issuesRuns };
}

const worktreeAt =
  (path, created = true) =>
  () => ({ code: 0, stdout: `${JSON.stringify({ path, created })}\n`, stderr: "" });
const issue = (number) => ({ id: `#${number}`, branch: `${number}-work` });

test("Start opens a space on the main checkout named with the name setting, then the issue's space behind it", async (t) => {
  const root = repository(t, { tracker: "github", repo: "owner/name" }, { name: "Set Name" });
  const path = join(temporaryFolder(t), "7-work");
  const { commands, issuesRuns } = stubApp(t, { issuesResult: worktreeAt(path) });

  const opened = await openIssueSpace(issue(7), { root }, { spaceName: "#7", isNew: true });

  assert.deepEqual(opened, { path, created: true });
  assert.deepEqual(issuesRuns, [["worktree", "--branch", "7-work", "--new", "--json"]]);
  assert.deepEqual(commands, [
    ["space.new", { folder: root, name: "Set Name", focus: false }],
    ["space.new", { folder: path, name: "#7", focus: false }],
  ]);
});

test("the issue's space runs the repository's worktreeCommand, under the space already on the main checkout", async (t) => {
  const root = repository(t, { tracker: "github", repo: "owner/name" }, { worktreeCommand: "agent <issueId>" });
  const path = join(temporaryFolder(t), "7-work");
  const { commands } = stubApp(t, {
    spaces: [{ id: "s1", name: "name", folder: root, tabs: [] }],
    issuesResult: worktreeAt(path),
  });

  await openIssueSpace(issue(7), { root }, { spaceName: "#7", isNew: false });

  assert.deepEqual(commands, [
    ["space.new", { folder: path, name: "#7", argv: worktreeCommandArgv("agent <issueId>", "#7"), focus: false }],
  ]);
});

test("Continue selects the space already showing the worktree", async (t) => {
  const root = repository(t, { tracker: "github", repo: "owner/name" });
  const path = join(temporaryFolder(t), "7-work");
  const { commands } = stubApp(t, {
    spaces: [
      { id: "s1", name: "name", folder: root, tabs: [] },
      { id: "s2", name: "#7", folder: path, tabs: [] },
    ],
    issuesResult: worktreeAt(path, false),
  });

  await openIssueSpace(issue(7), { root }, { spaceName: "#7", isNew: false });

  assert.deepEqual(commands, [["space.select", { id: "s2" }]]);
});

test("concurrent opens in one repository open one space on the main checkout", async (t) => {
  const root = repository(t, { tracker: "github", repo: "owner/name" });
  const folder = temporaryFolder(t);
  const { commands } = stubApp(t, {
    issuesResult: (args) => worktreeAt(join(folder, args[2]))(),
  });

  await Promise.all([
    openIssueSpace(issue(7), { root }, { spaceName: "#7", isNew: true }),
    openIssueSpace(issue(8), { root }, { spaceName: "#8", isNew: true }),
  ]);

  assert.deepEqual(
    commands.map(([, { folder: opened }]) => opened),
    [root, join(folder, "7-work"), join(folder, "8-work")],
  );
});

test("without node installed, nothing opens and the panel falls back to the worktree dialog", async (t) => {
  const root = repository(t, { tracker: "github", repo: "owner/name" });
  const { commands } = stubApp(t, {
    issuesResult: () => {
      throw Object.assign(new Error("spawn node ENOENT"), { code: "ENOENT" });
    },
  });

  assert.equal(await openIssueSpace(issue(7), { root }, { spaceName: "#7", isNew: true }), null);
  assert.deepEqual(commands, []);
});

test("a failed issues worktree opens no space and reports its last line", async (t) => {
  const root = repository(t, { tracker: "github", repo: "owner/name" });
  const { commands } = stubApp(t, {
    issuesResult: () => ({ code: 1, stdout: "", stderr: "running worktreeSetup\nissues: worktreeSetup failed\n" }),
  });

  await assert.rejects(openIssueSpace(issue(7), { root }, { spaceName: "#7", isNew: true }), /worktreeSetup failed/);
  assert.deepEqual(commands, []);
});
