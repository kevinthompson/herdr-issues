import assert from "node:assert/strict";
import { existsSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { createRepository, temporaryFolder } from "./support/repository.js";
import {
  readPanelSettings,
  readSettings,
  removeSettingsFiles,
  writePanelSettings,
  writeSettings,
} from "./support/settings.js";
import { forgetLookups } from "../core/lookups.js";
import { closeSettings, panelSettingsPath, pollSettings, saveCloseSetting } from "../mod/panel-settings.js";

beforeEach(() => {
  forgetLookups();
  removeSettingsFiles();
});

test("the panel's first read moves its settings out of issues.json into its own file", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  writeSettings({
    approval: "auto",
    close: "auto",
    pollSeconds: 120,
    updateCheckHours: 12,
    spaceName: "<issueId>",
    worktreeCommand: "agent <issueId>",
    repos: {
      [repository]: { tracker: "beads", worktreeSetup: "make", name: "App", close: "off", pollSeconds: 30 },
      "/elsewhere": { tracker: "github", spaceName: "<repo><issueId>", worktreeCommand: "other" },
      "/untouched": { tracker: "beads" },
    },
  });

  assert.equal((await pollSettings({ root: repository, on: null })).pollSeconds, 30);

  assert.deepEqual(readPanelSettings(), {
    close: "auto",
    pollSeconds: 120,
    updateCheckHours: 12,
    spaceName: "<issueId>",
    worktreeCommand: "agent <issueId>",
    repos: {
      [repository]: { name: "App", close: "off", pollSeconds: 30 },
      "/elsewhere": { spaceName: "<repo><issueId>", worktreeCommand: "other" },
    },
  });
  assert.deepEqual(readSettings(), {
    approval: "auto",
    repos: {
      [repository]: { tracker: "beads", worktreeSetup: "make" },
      "/elsewhere": { tracker: "github" },
      "/untouched": { tracker: "beads" },
    },
  });
});

test("moving keeps every value the panel's file already has, matching entries under either spelling of a path", async () => {
  const repository = createRepository(mkdtempSync(join(process.env.HOME, "code-")));
  const abbreviated = `~${repository.slice(process.env.HOME.length)}`;
  writeSettings({
    close: "auto",
    pollSeconds: 120,
    repos: { [repository]: { tracker: "beads", close: "auto", name: "Old" } },
  });
  writePanelSettings({ close: "off", repos: { [abbreviated]: { close: "ask" } } });

  assert.equal((await closeSettings({ root: repository, on: null })).close, "ask");

  assert.deepEqual(readPanelSettings(), {
    close: "off",
    pollSeconds: 120,
    repos: { [abbreviated]: { name: "Old", close: "ask" } },
  });
  assert.deepEqual(readSettings(), { repos: { [repository]: { tracker: "beads" } } });
});

test("an issues.json without the panel's settings is left as it is, and no panel file is made", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  const settings = { approval: "auto", repos: { [repository]: { tracker: "beads" } } };
  writeSettings(settings);

  assert.equal((await pollSettings({ root: repository, on: null })).pollSeconds, 60);

  assert.deepEqual(readSettings(), settings);
  assert.equal(existsSync(panelSettingsPath()), false);
});

test("saving a panel setting moves the others out of issues.json first", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  writeSettings({ spaceName: "<issueId>", repos: { [repository]: { tracker: "beads", pollSeconds: 30 } } });

  await saveCloseSetting(repository, "auto");

  assert.deepEqual(readPanelSettings(), {
    spaceName: "<issueId>",
    repos: { [repository]: { pollSeconds: 30, close: "auto" } },
  });
  assert.deepEqual(readSettings(), { repos: { [repository]: { tracker: "beads" } } });
});
