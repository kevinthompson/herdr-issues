import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { defaults, stubHerdr } from "./support/herdr.js";
import { createRepository, temporaryFolder } from "./support/repository.js";
import { removeSettingsFiles, writePanelSettings, writeSettings } from "./support/settings.js";
import { forgetLookups } from "../core/lookups.js";
import { closeSettings, worktreeCommandTemplate } from "../mod/panel-settings.js";
import { issueSpaceName } from "../mod/space-name.js";
import { main } from "../cli/main.js";

const githubEntry = (extra = {}) => ({ tracker: "github", repo: "owner/name", ...extra });

const startingFolder = process.cwd();

beforeEach(() => {
  forgetLookups();
  removeSettingsFiles();
});
afterEach(() => process.chdir(startingFolder));

// Runs `issues setting <key>` in `repository`, returning its exit code and what it printed.
async function setting(t, repository, key) {
  process.chdir(repository);
  forgetLookups();
  const out = [],
    err = [];
  t.mock.method(console, "log", (line) => out.push(line));
  t.mock.method(console, "error", (line) => err.push(line));
  const code = await main(["setting", key]);
  t.mock.restoreAll();
  return { code, out: out.join("\n"), err: err.join("\n") };
}

// A repository whose entry holds `entry`'s keys, under a top level holding `topLevel`'s, and whose entry in the
// panel's file holds `panelEntry`'s, under a top level holding `panelTopLevel`'s.
function repositoryWith(t, { entry = {}, topLevel = {}, panelEntry = {}, panelTopLevel = {} }) {
  const repository = createRepository(temporaryFolder(t));
  writeSettings({ ...topLevel, repos: { [repository]: githubEntry(entry) } });
  writePanelSettings({ ...panelTopLevel, repos: { [repository]: panelEntry } });
  return repository;
}

describe("the panel's own settings", () => {
  const panelKeys = ["close", "name", "pollSeconds", "updateCheckHours", "worktreeCommand", "spaceName"];

  test("are no longer settings the CLI prints", async (t) => {
    const repository = repositoryWith(t, {});
    for (const key of panelKeys) {
      const result = await setting(t, repository, key);
      assert.equal(result.code, 2);
      assert.match(result.err, new RegExp(`has no key ${key}`));
    }
  });

  test("are ignored in issues.json, even with values the panel would refuse", async (t) => {
    const refused = { close: "always", pollSeconds: 5, spaceName: 41, worktreeCommand: [], name: 7 };
    const repository = repositoryWith(t, {
      entry: { ...refused, approval: "auto" },
      topLevel: { ...refused, updateCheckHours: 0 },
    });
    assert.deepEqual(await setting(t, repository, "approval"), { code: 0, out: "auto", err: "" });
  });
});

describe("approval, onApproval and waitForChecks", () => {
  // Every approval setting `issues setting` prints for the repository, as { approval, onApproval, waitForChecks }.
  async function approvalSettings(t, repository) {
    const printed = {};
    for (const key of ["approval", "onApproval", "waitForChecks"])
      printed[key] = (await setting(t, repository, key)).out;
    return printed;
  }

  test("the defaults apply without either, merging for a repository without a GitHub origin", async (t) => {
    const repository = repositoryWith(t, {});
    assert.deepEqual(await approvalSettings(t, repository), {
      approval: "ask",
      onApproval: "merge",
      waitForChecks: "false",
    });
  });

  test("the default onApproval is a pull request for a repository with a GitHub origin", async (t) => {
    stubHerdr(t, {
      exec: (command, args, options) =>
        command === "gh"
          ? Promise.resolve({ code: 0, stdout: "owner/name\n", stderr: "" })
          : defaults.exec(command, args, options),
    });
    const repository = repositoryWith(t, {});
    assert.deepEqual(await approvalSettings(t, repository), {
      approval: "ask",
      onApproval: "pull-request",
      waitForChecks: "false",
    });
  });

  test("the entry's win over the top level's", async (t) => {
    const repository = repositoryWith(t, {
      entry: { approval: "auto", onApproval: "merge", waitForChecks: false },
      topLevel: { approval: "ask", onApproval: "pull-request", waitForChecks: true },
    });
    assert.deepEqual(await approvalSettings(t, repository), {
      approval: "auto",
      onApproval: "merge",
      waitForChecks: "false",
    });
  });

  test("the top level's apply without the entry's", async (t) => {
    const repository = repositoryWith(t, {
      topLevel: { approval: "auto", onApproval: "pull-request", waitForChecks: true },
    });
    assert.deepEqual(await approvalSettings(t, repository), {
      approval: "auto",
      onApproval: "pull-request",
      waitForChecks: "true",
    });
  });

  const retiredMeanings = [
    [{ merge: "auto" }, { approval: "auto", onApproval: "merge", waitForChecks: "false" }],
    [{ merge: "review" }, { approval: "ask", onApproval: "merge", waitForChecks: "false" }],
    [{ merge: "pull-request" }, { approval: "ask", onApproval: "pull-request", waitForChecks: "false" }],
    [
      { merge: "pull-request", complete: "pull-request-passing" },
      { approval: "ask", onApproval: "pull-request", waitForChecks: "true" },
    ],
    [
      { merge: "pull-request", complete: "pull-request-open" },
      { approval: "ask", onApproval: "pull-request", waitForChecks: "false" },
    ],
    [
      { merge: "pull-request", complete: "merged" },
      { approval: "ask", onApproval: "pull-request", waitForChecks: "false" },
    ],
  ];
  for (const [retired, meaning] of retiredMeanings) {
    test(`an entry's retired ${JSON.stringify(retired)} means ${JSON.stringify(meaning)}`, async (t) => {
      assert.deepEqual(await approvalSettings(t, repositoryWith(t, { entry: retired })), meaning);
    });

    test(`a top level's retired ${JSON.stringify(retired)} means the same`, async (t) => {
      assert.deepEqual(await approvalSettings(t, repositoryWith(t, { topLevel: retired })), meaning);
    });
  }

  test("a place's new keys win over its own retired ones", async (t) => {
    const repository = repositoryWith(t, {
      entry: {
        merge: "auto",
        complete: "pull-request-passing",
        approval: "ask",
        onApproval: "pull-request",
        waitForChecks: false,
      },
    });
    assert.deepEqual(await approvalSettings(t, repository), {
      approval: "ask",
      onApproval: "pull-request",
      waitForChecks: "false",
    });
  });

  test("an entry's retired keys win over the top level's new ones", async (t) => {
    const repository = repositoryWith(t, {
      entry: { merge: "review" },
      topLevel: { approval: "auto", onApproval: "pull-request", waitForChecks: true },
    });
    assert.deepEqual(await approvalSettings(t, repository), {
      approval: "ask",
      onApproval: "merge",
      waitForChecks: "true",
    });
  });

  test("an entry's retired pull-request merge leaves approval to the top level", async (t) => {
    const repository = repositoryWith(t, { entry: { merge: "pull-request" }, topLevel: { approval: "auto" } });
    assert.deepEqual(await approvalSettings(t, repository), {
      approval: "auto",
      onApproval: "pull-request",
      waitForChecks: "false",
    });
  });

  test("merge and complete are no longer settings the CLI prints", async (t) => {
    const repository = repositoryWith(t, { entry: { merge: "auto" } });
    for (const key of ["merge", "complete"]) {
      const result = await setting(t, repository, key);
      assert.equal(result.code, 2);
      assert.match(result.err, new RegExp(`has no key ${key}`));
    }
  });
});

describe("pushAfterMerge", () => {
  test("false applies without either", async (t) => {
    const repository = repositoryWith(t, {});
    assert.equal((await setting(t, repository, "pushAfterMerge")).out, "false");
  });

  test("the entry's wins over the top level's", async (t) => {
    const repository = repositoryWith(t, { entry: { pushAfterMerge: false }, topLevel: { pushAfterMerge: true } });
    assert.equal((await setting(t, repository, "pushAfterMerge")).out, "false");
  });

  test("the top level's applies without the entry's", async (t) => {
    const repository = repositoryWith(t, { topLevel: { pushAfterMerge: true } });
    assert.equal((await setting(t, repository, "pushAfterMerge")).out, "true");
  });

  test("an entry's that isn't true or false is refused", async (t) => {
    const repository = repositoryWith(t, { entry: { pushAfterMerge: "yes" } });
    const result = await setting(t, repository, "pushAfterMerge");
    assert.equal(result.code, 1);
    assert.match(result.err, /needs a pushAfterMerge of true or false/);
  });
});

describe("spaceName", () => {
  const spaceName = (repository) => issueSpaceName({ root: repository, on: null }, "#41");

  test("the entry's wins over the top level's", async (t) => {
    const repository = repositoryWith(t, {
      panelEntry: { spaceName: "<repo><issueId>" },
      panelTopLevel: { spaceName: "<issueId> issue" },
    });
    assert.equal(await spaceName(repository), "name#41");
  });

  test("the top level's applies without the entry's", async (t) => {
    const repository = repositoryWith(t, { panelTopLevel: { spaceName: "<repo> <issueId>" } });
    assert.equal(await spaceName(repository), "name #41");
  });

  test("the issue's ID applies without either", async (t) => {
    const repository = repositoryWith(t, {});
    assert.equal(await spaceName(repository), "#41");
  });
});

describe("worktreeCommand", () => {
  const command = (repository) => worktreeCommandTemplate({ root: repository, on: null });

  test("the entry's wins over the top level's", async (t) => {
    const repository = repositoryWith(t, {
      panelEntry: { worktreeCommand: "agent <issueId>" },
      panelTopLevel: { worktreeCommand: "other" },
    });
    assert.equal(await command(repository), "agent <issueId>");
  });

  test("the top level's applies without the entry's, and none without either", async (t) => {
    const repository = repositoryWith(t, { panelTopLevel: { worktreeCommand: "other" } });
    assert.equal(await command(repository), "other");
    writePanelSettings({ repos: {} });
    forgetLookups();
    assert.equal(await command(repository), null);
  });
});

describe("worktreeFolder", () => {
  test("issues setting prints the entry's over the top level's, with ~ expanded", async (t) => {
    const repository = repositoryWith(t, {
      entry: { worktreeFolder: "~/entry" },
      topLevel: { worktreeFolder: "/top" },
    });
    assert.equal((await setting(t, repository, "worktreeFolder")).out, join(process.env.HOME, "entry"));
  });

  test("issues setting prints the top level's without the entry's", async (t) => {
    const repository = repositoryWith(t, { topLevel: { worktreeFolder: "/top" } });
    assert.equal((await setting(t, repository, "worktreeFolder")).out, "/top");
  });

  test("issues setting prints ~/.local/share/issues/worktrees without either", async (t) => {
    const repository = repositoryWith(t, {});
    assert.equal(
      (await setting(t, repository, "worktreeFolder")).out,
      join(process.env.HOME, ".local/share/issues/worktrees"),
    );
  });

  test("an entry's that isn't text is refused", async (t) => {
    const repository = repositoryWith(t, { entry: { worktreeFolder: 7 } });
    const result = await setting(t, repository, "worktreeFolder");
    assert.equal(result.code, 1);
    assert.match(result.err, /has a worktreeFolder that isn't text/);
  });
});

describe("a top level that an entry couldn't hold is refused", () => {
  const cases = [
    { key: "approval", topLevel: { approval: "sometimes" }, message: /issues\.json needs an approval of ask, auto/ },
    {
      key: "onApproval",
      topLevel: { onApproval: "rebase" },
      message: /issues\.json needs an onApproval of merge, pull-request/,
    },
    {
      key: "waitForChecks",
      topLevel: { waitForChecks: "yes" },
      message: /issues\.json needs a waitForChecks of true or false/,
    },
    {
      key: "pushAfterMerge",
      topLevel: { pushAfterMerge: "yes" },
      message: /issues\.json needs a pushAfterMerge of true or false/,
    },
    {
      key: "onApproval",
      topLevel: { merge: "rebase" },
      message: /issues\.json needs a merge of auto, review, pull-request/,
    },
    {
      key: "waitForChecks",
      topLevel: { complete: "soon" },
      message: /issues\.json needs a complete of merged, pull-request-open, pull-request-passing/,
    },
    {
      key: "worktreeFolder",
      topLevel: { worktreeFolder: {} },
      message: /issues\.json has a worktreeFolder that isn't text/,
    },
  ];
  for (const { key, topLevel, message } of cases) {
    test(`${JSON.stringify(topLevel)}`, async (t) => {
      const repository = repositoryWith(t, { topLevel });
      const result = await setting(t, repository, key);
      assert.equal(result.code, 1);
      assert.match(result.err, message);
    });
  }
});

describe("a panel top level that an entry couldn't hold is refused", () => {
  const cases = [
    [{ close: "always" }, /issues-panel\.json needs a close of ask, auto/],
    [{ spaceName: 41 }, /issues-panel\.json has a spaceName that isn't text/],
    [{ worktreeCommand: [] }, /issues-panel\.json has a worktreeCommand that isn't text/],
  ];
  for (const [panelTopLevel, message] of cases) {
    test(`${JSON.stringify(panelTopLevel)}`, async (t) => {
      const repository = repositoryWith(t, { panelTopLevel });
      await assert.rejects(closeSettings({ root: repository, on: null }), message);
    });
  }
});
