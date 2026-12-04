import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { createRepository, temporaryFolder } from "./support/repository.js";
import {
  readPanelSettings,
  readSettings,
  removeSettingsFiles,
  writePanelSettings,
  writeSettings,
} from "./support/settings.js";
import { forgetLookups } from "../mod/lookups.js";
import { issueSpaceName } from "../mod/space-name.js";
import { repositorySettings, saveRepositorySettings, settingsPath } from "../mod/trackers/setting.js";
import {
  panelRepositorySettings,
  panelSettingsPath,
  parsePollSeconds,
  pollSettings,
  savePanelRepositorySettings,
} from "../mod/panel-settings.js";

beforeEach(() => {
  forgetLookups();
  removeSettingsFiles();
});

test("a repository's settings open on its entries' values and the panel's top-level ones", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  writeSettings({ repos: { [repository]: { tracker: "beads", worktreeSetup: "npm install" } } });
  writePanelSettings({
    pollSeconds: 120,
    worktreeCommand: "agent <issueId>",
    repos: { [repository]: { spaceName: "<issueId>!", worktreeCommand: "x" } },
  });
  assert.deepEqual(await repositorySettings({ root: repository, on: null }), { worktreeSetup: "npm install" });
  assert.deepEqual(await panelRepositorySettings({ root: repository, on: null }), {
    pollSeconds: null,
    spaceName: "<issueId>!",
    worktreeCommand: "x",
    topLevelPollSeconds: 120,
    topLevelSpaceName: null,
    topLevelWorktreeCommand: "agent <issueId>",
  });
});

test("saving worktreeSetup writes only that key and keeps every other repository's entry", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  const entry = { tracker: "github", repo: "owner/name", merge: "auto" },
    other = { tracker: "beads" };
  writeSettings({ approval: "auto", repos: { "/elsewhere": other, [repository]: entry } });

  await saveRepositorySettings(repository, { worktreeSetup: " npm install " });

  assert.deepEqual(readSettings(), {
    approval: "auto",
    repos: { "/elsewhere": other, [repository]: { ...entry, worktreeSetup: "npm install" } },
  });
});

test("saving the panel's repository settings writes only those keys and keeps every other repository's entry", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  writeSettings({ repos: { [repository]: { tracker: "github", repo: "owner/name" } } });
  const entry = { name: "App" },
    other = { pollSeconds: 15 };
  writePanelSettings({ pollSeconds: 30, repos: { "/elsewhere": other, [repository]: entry } });

  await savePanelRepositorySettings(repository, { pollSeconds: 20, spaceName: " <repo><issueId> " });

  assert.deepEqual(readPanelSettings(), {
    pollSeconds: 30,
    repos: { "/elsewhere": other, [repository]: { ...entry, pollSeconds: 20, spaceName: "<repo><issueId>" } },
  });
  assert.equal((await pollSettings({ root: repository, on: null })).pollSeconds, 20);
  assert.equal(await issueSpaceName({ root: repository, on: null }, "#4"), "name#4");
});

test("clearing a setting removes its key, so the top level's value or the default applies", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  writeSettings({ repos: { [repository]: { tracker: "beads", worktreeSetup: "make" } } });
  writePanelSettings({ pollSeconds: 90, repos: { [repository]: { pollSeconds: 20, spaceName: "x<issueId>" } } });

  await saveRepositorySettings(repository, { worktreeSetup: "  " });
  await savePanelRepositorySettings(repository, { pollSeconds: null, spaceName: "" });

  assert.deepEqual(readSettings().repos[repository], { tracker: "beads" });
  assert.deepEqual(readPanelSettings(), { pollSeconds: 90, repos: {} });
  assert.equal((await pollSettings({ root: repository, on: null })).pollSeconds, 90);
  assert.equal(await issueSpaceName({ root: repository, on: null }, "#4"), "#4");
});

test("a value either file would refuse is not written", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  writeSettings({ repos: { [repository]: { tracker: "beads" } } });
  writePanelSettings({ repos: {} });
  const before = readFileSync(settingsPath(), "utf8"),
    panelBefore = readFileSync(panelSettingsPath(), "utf8");

  for (const pollSeconds of [9, 12.5, "30"]) {
    await assert.rejects(
      savePanelRepositorySettings(repository, { pollSeconds }),
      /whole number of seconds, 10 or more/,
    );
  }
  await assert.rejects(savePanelRepositorySettings(repository, { spaceName: 3 }), /spaceName must be text/);
  await assert.rejects(
    savePanelRepositorySettings(repository, { worktreeSetup: "make" }),
    /isn't a poll, space name or worktree setting/,
  );
  await assert.rejects(saveRepositorySettings(repository, { worktreeSetup: 3 }), /worktreeSetup must be text/);
  await assert.rejects(saveRepositorySettings(repository, { pollSeconds: 30 }), /isn't a worktree setup setting/);
  assert.equal(readFileSync(settingsPath(), "utf8"), before);
  assert.equal(readFileSync(panelSettingsPath(), "utf8"), panelBefore);
});

test("a repository without an entry in issues.json gets none from saving worktreeSetup", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  writeSettings({ repos: {} });
  const before = readFileSync(settingsPath(), "utf8");

  await assert.rejects(saveRepositorySettings(repository, { worktreeSetup: "make" }), /no entry in issues\.json/);
  assert.equal(readFileSync(settingsPath(), "utf8"), before);
});

test("a typed poll interval is a whole number of at least 10 seconds, or blank", () => {
  assert.equal(parsePollSeconds(" 45 "), 45);
  assert.equal(parsePollSeconds("10"), 10);
  assert.equal(parsePollSeconds("  "), null);
  for (const text of ["9", "12.5", "-20", "1e3", "soon"]) {
    assert.throws(() => parsePollSeconds(text), /whole number of seconds, 10 or more/);
  }
});
