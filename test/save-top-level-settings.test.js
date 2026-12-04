import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import {
  readPanelSettings,
  readSettings,
  removeSettingsFiles,
  writePanelSettings,
  writeSettings,
} from "./support/settings.js";
import { forgetLookups } from "../core/lookups.js";
import { saveTopLevelSettings, settingsPath, topLevelSettings } from "../core/trackers/setting.js";
import {
  panelSettingsPath,
  panelTopLevelSettings,
  parseUpdateCheckHours,
  savePanelTopLevelSettings,
} from "../mod/panel-settings.js";

beforeEach(() => {
  forgetLookups();
  removeSettingsFiles();
});

const repos = {
  "~/Code/web": { tracker: "linear", team: "WEB", workPrompt: "Web rules" },
  "/elsewhere": { tracker: "beads" },
};
const panelRepos = { "~/Code/web": { close: "manual" } };

test("saving changes only the given top-level keys and keeps repos and every other key", async () => {
  writeSettings({ futureSetting: { kept: true }, approval: "ask", repos });

  await saveTopLevelSettings({ approval: "auto", onApproval: "pull-request", waitForChecks: true });

  assert.deepEqual(readSettings(), {
    futureSetting: { kept: true },
    approval: "auto",
    onApproval: "pull-request",
    waitForChecks: true,
    repos,
  });
  assert.deepEqual(Object.keys(readSettings()).at(-1), "repos");
  assert.equal((await topLevelSettings()).approval, "auto");
});

test("saving the panel's top level changes only the given keys and keeps repos and every other key", async () => {
  writePanelSettings({ pollSeconds: 30, futureSetting: { kept: true }, close: "ask", repos: panelRepos });

  await savePanelTopLevelSettings({ close: "auto", worktreeCommand: "  agent <issueId>\n" });

  assert.deepEqual(readPanelSettings(), {
    pollSeconds: 30,
    futureSetting: { kept: true },
    close: "auto",
    worktreeCommand: "agent <issueId>",
    repos: panelRepos,
  });
  assert.deepEqual(Object.keys(readPanelSettings()).at(-1), "repos");
  assert.equal((await panelTopLevelSettings()).close, "auto");
});

test("a null or blank value removes the key", async () => {
  writePanelSettings({
    worktreeCommand: "agent",
    spaceName: "<repo><issueId>",
    updateCheckHours: 12,
    repos: panelRepos,
  });

  await savePanelTopLevelSettings({ worktreeCommand: null, spaceName: "  ", updateCheckHours: undefined });

  assert.deepEqual(readPanelSettings(), { repos: panelRepos });
});

test("saving without a file creates one with only the given keys", async () => {
  await savePanelTopLevelSettings({ spaceName: "<issueId>", pollSeconds: 120 });
  await saveTopLevelSettings({ approval: "auto" });

  assert.deepEqual(readPanelSettings(), { spaceName: "<issueId>", pollSeconds: 120 });
  assert.deepEqual(readSettings(), { approval: "auto" });
});

test("a value or pair the top level couldn't hold, or a repository-only key, writes nothing", async () => {
  writeSettings({ merge: "pull-request", complete: "pull-request-open", repos });
  const before = readFileSync(settingsPath(), "utf8");
  const refusals = [
    [{ approval: "sometimes" }, /issues\.json needs an approval of ask, auto/],
    [{ waitForChecks: "yes" }, /issues\.json needs a waitForChecks of true or false/],
    [{ pushAfterMerge: "yes" }, /issues\.json needs a pushAfterMerge of true or false/],
    [{ merge: "auto" }, /merge isn't a setting for every repository/],
    [{ tracker: "beads" }, /tracker isn't a setting for every repository/],
    [{ close: "auto" }, /close isn't a setting for every repository/],
  ];
  for (const [changes, message] of refusals) {
    await assert.rejects(saveTopLevelSettings(changes), message);
    assert.equal(readFileSync(settingsPath(), "utf8"), before);
  }
  assert.ok(existsSync(settingsPath()));
});

test("a value the panel's top level couldn't hold, or a key it doesn't take, writes nothing", async () => {
  writePanelSettings({ repos: panelRepos });
  const before = readFileSync(panelSettingsPath(), "utf8");
  const refusals = [
    [{ close: "always" }, /close must be one of ask, auto/],
    [{ close: "manual" }, /close must be one of ask, auto/],
    [{ pollSeconds: 5 }, /pollSeconds that's a whole number of seconds, 10 or more/],
    [{ updateCheckHours: 0.5 }, /updateCheckHours that's a whole number of hours/],
    [{ name: "App" }, /name isn't a panel setting for every repository/],
    [{ approval: "auto" }, /approval isn't a panel setting for every repository/],
  ];
  for (const [changes, message] of refusals) {
    await assert.rejects(savePanelTopLevelSettings(changes), message);
    assert.equal(readFileSync(panelSettingsPath(), "utf8"), before);
  }
});

test("saving a approval setting removes the retired merge and complete, and other saves keep them", async () => {
  writeSettings({ merge: "pull-request", complete: "pull-request-passing", repos });

  await saveTopLevelSettings({ pushAfterMerge: true });
  assert.deepEqual(readSettings(), {
    merge: "pull-request",
    complete: "pull-request-passing",
    pushAfterMerge: true,
    repos,
  });
  await saveTopLevelSettings({ pushAfterMerge: null });

  await saveTopLevelSettings({ approval: "ask", onApproval: "pull-request", waitForChecks: false });
  assert.deepEqual(readSettings(), {
    approval: "ask",
    onApproval: "pull-request",
    waitForChecks: false,
    repos,
  });
});

test("a typed update check interval is a whole number of hours, 1 or more, or blank", () => {
  assert.equal(parseUpdateCheckHours(" 12 "), 12);
  assert.equal(parseUpdateCheckHours("1"), 1);
  assert.equal(parseUpdateCheckHours("  "), null);
  for (const text of ["0", "1.5", "-2", "six"]) {
    assert.throws(() => parseUpdateCheckHours(text), /whole number of hours, 1 or more/);
  }
});
