import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, test } from "node:test";
import { FinishedSpaces } from "../mod/finished-spaces.js";
import { forgetLookups } from "../core/lookups.js";
import { defaults, stubHerdr } from "./support/herdr.js";
import { writePanelSettings, writeSettings } from "./support/settings.js";
import { commitFile, createRepository, git, temporaryFolder } from "./support/repository.js";

const PULL_REQUEST = { state: "OPEN", url: "https://github.com/owner/name/pull/9" };

beforeEach(() => forgetLookups());

// A space showing a linked worktree on `feature`, whose one commit is merged into main unless `unmerged`, in a
// repository whose entries hold `settings`, its close in issues-panel.json and the rest in issues.json. `pullRequest` is what gh pr view prints for the branch and
// `checks` what gh pr checks prints.
function finishedSpace(t, settings, { unmerged = false, pullRequest = null, checks = [] } = {}) {
  const folder = temporaryFolder(t);
  const repository = createRepository(folder);
  const worktree = join(folder, "feature");
  git(repository, "worktree", "add", "-q", "-b", "feature", worktree);
  commitFile(worktree, "work.txt", "work\n");
  if (!unmerged) git(repository, "merge", "-q", "--ff-only", "feature");
  const { close, ...trackerSettings } = settings;
  writeSettings({ repos: { [repository]: { tracker: "github", repo: "owner/name", ...trackerSettings } } });
  writePanelSettings({ repos: { [repository]: close ? { close } : {} } });
  const space = { id: "s1", name: "#12", named: true, machine: null, folder: worktree, tabs: [{ id: "tab" }] };
  stubHerdr(t, {
    spaces: () => [space],
    panes: () => [{ pane: "pane", terminal: "terminal", tab: "tab", cwd: worktree }],
    exec: async (command, args, options) => {
      if (command === "gh" && args[1] === "view")
        return pullRequest
          ? { code: 0, stdout: JSON.stringify(pullRequest), stderr: "" }
          : { code: 1, stdout: "", stderr: "no pull requests found" };
      if (command === "gh" && args[1] === "checks") return { code: 0, stdout: JSON.stringify(checks), stderr: "" };
      return defaults.exec(command, args, options);
    },
  });
  return { space, worktree, repository };
}

// Looks at the space once with its agent `agentStatus` and its issue `issueStatus`: { offered, closed }.
async function look(space, { issueStatus, agentStatus = "done" }) {
  const finishedSpaces = new FinishedSpaces();
  const closed = [];
  const looks = finishedSpaces.refresh(
    [space],
    [{ space: space.id, status: agentStatus }],
    () => ({ issueId: "#12", status: issueStatus }),
    { intervalMs: 60_000, closeSpace: (id) => closed.push(id) },
  );
  await Promise.all(looks);
  return { offered: finishedSpaces.offersClose(space.id), closed };
}

describe("FinishedSpaces", () => {
  test("with close auto, closes an idle space whose issue is done and whose removal checks pass", async (t) => {
    const { space } = finishedSpace(t, { onApproval: "merge", close: "auto" });
    assert.deepEqual(await look(space, { issueStatus: "done" }), { offered: true, closed: ["s1"] });
  });

  test("with close ask, offers Close for the same space without closing it", async (t) => {
    const { space } = finishedSpace(t, { onApproval: "merge", close: "ask" });
    assert.deepEqual(await look(space, { issueStatus: "done" }), { offered: true, closed: [] });
  });

  test("with close off, neither closes nor offers", async (t) => {
    const { space } = finishedSpace(t, { onApproval: "merge", close: "off" });
    assert.deepEqual(await look(space, { issueStatus: "done" }), { offered: false, closed: [] });
  });

  for (const agentStatus of ["working", "blocked"]) {
    test(`leaves a space alone while its agent is ${agentStatus}`, async (t) => {
      const { space } = finishedSpace(t, { onApproval: "merge", close: "auto" });
      assert.deepEqual(await look(space, { issueStatus: "done", agentStatus }), { offered: false, closed: [] });
    });
  }

  test("offers Close for a canceled issue's space without closing it", async (t) => {
    const { space } = finishedSpace(t, { onApproval: "merge", close: "auto" }, { unmerged: true });
    assert.deepEqual(await look(space, { issueStatus: "canceled" }), { offered: true, closed: [] });
  });

  test("offers Close instead of closing when a removal check fails", async (t) => {
    const { space, worktree } = finishedSpace(t, { onApproval: "merge", close: "auto" });
    writeFileSync(join(worktree, "uncommitted.txt"), "draft\n");
    assert.deepEqual(await look(space, { issueStatus: "done" }), { offered: true, closed: [] });
  });

  test("leaves a space whose issue is still open in a repository that merges locally", async (t) => {
    const { space } = finishedSpace(t, { onApproval: "merge", close: "auto" });
    assert.deepEqual(await look(space, { issueStatus: "in-progress" }), { offered: false, closed: [] });
  });

  describe("in a repository whose approved work opens pull requests", () => {
    // The branch's commit is on origin's feature branch, so it counts as pushed.
    function pushedSpace(t, settings, options) {
      const finished = finishedSpace(t, { onApproval: "pull-request", ...settings }, { unmerged: true, ...options });
      const origin = join(finished.repository, "..", "origin.git");
      git(finished.repository, "init", "-q", "--bare", origin);
      git(finished.repository, "remote", "add", "origin", origin);
      git(finished.worktree, "push", "-q", "origin", "main", "feature");
      return finished;
    }

    test("with close auto, closes an idle space whose branch is pushed with an open pull request", async (t) => {
      const { space } = pushedSpace(t, { close: "auto" }, { pullRequest: PULL_REQUEST });
      assert.deepEqual(await look(space, { issueStatus: "in-progress" }), { offered: true, closed: ["s1"] });
    });

    test("leaves the space while its pull request's checks fail and waitForChecks is true", async (t) => {
      const { space } = pushedSpace(
        t,
        { close: "auto", waitForChecks: true },
        { pullRequest: PULL_REQUEST, checks: [{ name: "test", bucket: "fail" }] },
      );
      assert.deepEqual(await look(space, { issueStatus: "in-progress" }), { offered: false, closed: [] });
    });

    test("leaves the space when the branch has no open pull request", async (t) => {
      const { space } = pushedSpace(t, { close: "auto" });
      assert.deepEqual(await look(space, { issueStatus: "in-progress" }), { offered: false, closed: [] });
    });
  });
});
