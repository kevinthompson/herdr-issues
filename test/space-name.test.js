import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { defaults, stubHerdr } from "./support/herdr.js";
import { createRepository, git, temporaryFolder } from "./support/repository.js";
import { writePanelSettings, writeSettings } from "./support/settings.js";
import { forgetLookups } from "issues-cli";
import {
  issueIdInSpaceName,
  issueIdOfSpace,
  issueSpaceName,
  newIssueSpaceName,
  panelIssueSpaceName,
} from "../mod/space-name.js";

beforeEach(() => forgetLookups());

// A repository tracked in GitHub Issues as owner/name, whose issue spaces are named by the template, if any.
function repository(t, spaceName) {
  const root = createRepository(temporaryFolder(t));
  writeSettings({ repos: { [root]: { tracker: "github", repo: "owner/name" } } });
  writePanelSettings({ repos: { [root]: spaceName ? { spaceName } : {} } });
  return { root, on: null };
}

// A linked worktree of a repository tracked in Beads, whose database, in the main checkout, gives its issues the prefix.
function beadsWorktree(t, { prefix, spaceName }) {
  const folder = temporaryFolder(t);
  const root = createRepository(folder);
  const worktree = `${folder}/worktree`;
  git(root, "worktree", "add", "-q", "-b", "issue", worktree);
  writeSettings({ repos: { [root]: { tracker: "beads" } } });
  writePanelSettings({ repos: { [root]: spaceName ? { spaceName } : {} } });
  stubHerdr(t, {
    exec: async (command, args, options) => {
      if (command !== "bd") return defaults.exec(command, args, options);
      if (options.cwd !== root || !prefix) return { code: 1, stdout: "", stderr: "no beads database found" };
      return { code: 0, stdout: JSON.stringify({ key: "issue_prefix", value: prefix }), stderr: "" };
    },
  });
  return { root: worktree, on: null };
}

test("a space named with a bare Linear or GitHub ID names that issue", () => {
  assert.equal(issueIdInSpaceName("ABC-12"), "ABC-12");
  assert.equal(issueIdInSpaceName("A1-7"), "A1-7");
  assert.equal(issueIdInSpaceName("#12"), "#12");
});

test("a space whose name isn't an issue ID names no issue", () => {
  for (const name of ["herdr-issues", "abc-12", "ABC-12 notes", "#12a", "12", "ABC-", "", "abc#123", "#123 later"]) {
    assert.equal(issueIdInSpaceName(name), undefined, name);
  }
});

test("a space whose name ends with an issue ID after whitespace names that issue", () => {
  assert.equal(issueIdInSpaceName("󰄱 #123"), "#123");
  assert.equal(issueIdInSpaceName("anything #123"), "#123");
  assert.equal(issueIdInSpaceName("󰄱 ABC-12"), "ABC-12");
});

test("a space named by the template names the issue in it", () => {
  const named = { template: "<repo> <issueId>", repo: "name" };
  assert.equal(issueIdInSpaceName("name #12", named), "#12");
  assert.equal(issueIdInSpaceName("name ABC-3", named), "ABC-3");
  assert.equal(issueIdInSpaceName("#12", named), "#12");
  assert.equal(issueIdInSpaceName("other#12", named), undefined);
  assert.equal(issueIdInSpaceName("name #12 extra", named), undefined);
});

test("a space whose name ends with the template's name after whitespace names the issue in it", () => {
  const named = { template: "<repo> <issueId>", repo: "herdr-issues" };
  assert.equal(issueIdInSpaceName("󰄱 herdr-issues #76", named), "#76");
  assert.equal(issueIdInSpaceName("󰄱 herdr-issues ABC-3", named), "ABC-3");
});

test("the template's other text is matched literally", () => {
  assert.equal(issueIdInSpaceName("[a.b]#4", { template: "[<repo>]<issueId>", repo: "a.b" }), "#4");
  assert.equal(issueIdInSpaceName("[axb]#4", { template: "[<repo>]<issueId>", repo: "a.b" }), undefined);
});

test("a template naming the issue twice needs the same ID both times", () => {
  const named = { template: "<issueId>/<issueId>" };
  assert.equal(issueIdInSpaceName("#4/#4", named), "#4");
  assert.equal(issueIdInSpaceName("#4/#5", named), undefined);
});

test("issueIdOfSpace reads back the name issueSpaceName gives, with the repository's template", async (t) => {
  const project = repository(t, "<repo> <issueId>");
  const name = await issueSpaceName(project, "#76");
  assert.equal(name, "name #76");
  assert.equal(await issueIdOfSpace(project, name), "#76");
  assert.equal(await issueIdOfSpace(project, "elsewhere"), undefined);
});

test("issueIdOfSpace reads a bare ID in a repository without a template", async (t) => {
  const project = repository(t);
  assert.equal(await issueIdOfSpace(project, "#76"), "#76");
  assert.equal(await issueIdOfSpace(project, "name #76"), "#76");
  assert.equal(await issueIdOfSpace(project, "name#76"), undefined);
});

test("issueIdOfSpace reads a Beads ID with the repository's prefix", async (t) => {
  const project = beadsWorktree(t, { prefix: "my-app" });
  assert.equal(await issueIdOfSpace(project, "my-app-h8i"), "my-app-h8i");
  assert.equal(await issueIdOfSpace(project, "my-app-h8i.2"), "my-app-h8i.2");
});

test("issueIdOfSpace reads no Beads ID from a name without the repository's prefix", async (t) => {
  const project = beadsWorktree(t, { prefix: "my-app" });
  for (const name of ["my-app", "other-h8i", "not-my-app-h8i", "my-app-h8i notes"])
    assert.equal(await issueIdOfSpace(project, name), undefined, name);
});

test("issueIdOfSpace reads a Beads ID in the repository's template", async (t) => {
  const project = beadsWorktree(t, { prefix: "my-app", spaceName: "<repo>:<issueId>" });
  assert.equal(await issueIdOfSpace(project, "repo:my-app-h8i"), "my-app-h8i");
});

test("issueIdOfSpace reads no Beads ID when bd can't give the prefix", async (t) => {
  assert.equal(await issueIdOfSpace(beadsWorktree(t, { prefix: null }), "my-app-h8i"), undefined);
});

const WORKING = "\u{F0131}";

test("the panel opens an issue's space with its space name marked working", async (t) => {
  assert.equal(await panelIssueSpaceName(repository(t, "<repo> <issueId>"), "#12"), `${WORKING}   name #12`);
  assert.equal(await panelIssueSpaceName(repository(t), "#12"), `${WORKING}   #12`);
});

test("the panel opens an issue's space marked working when it has no project", async () => {
  assert.equal(await panelIssueSpaceName(null, "#12"), `${WORKING}   #12`);
});

test("a new issue space's name already carrying a mark is marked working once", () => {
  assert.equal(newIssueSpaceName(`${WORKING}   #12`), `${WORKING}   #12`);
  assert.equal(newIssueSpaceName("\u{F0132} #12"), `${WORKING}   #12`);
});
