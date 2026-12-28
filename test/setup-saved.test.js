// The panel once a repository's setup is saved: it leaves the setup view for its list at once, shows how the first
// fetch went, stays on the review when the save fails, and leaves another repository's setup alone.
import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { test } from "node:test";
import { settingsPath } from "issues-cli";
import Issues from "../mod/main.js";
import { byId, texts } from "./support/gpui.js";
import { defaults, stubHerdr } from "./support/herdr.js";
import { createRepository, temporaryFolder } from "./support/repository.js";

const REVIEWED = { approval: "ask", onApproval: "merge", waitForChecks: "no", pushAfterMerge: "no" };
const NOT_JSON = { code: 0, stdout: "not JSON", stderr: "" };

const context = () => {
  const cx = {
    focus_handle: () => ({ focus() {}, is_focused: () => false }),
    notify() {},
    spawn: (task) => void task(cx),
    timer: { every() {} },
  };
  return cx;
};

async function until(condition) {
  const deadline = Date.now() + 10_000;
  while (!condition()) {
    assert.ok(Date.now() < deadline, `timed out waiting for ${condition}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

// The panel showing the first of two unconfigured repositories, whose requests to GitHub wait for answerGitHub.
async function openPanel(t) {
  const parent = temporaryFolder(t);
  const repositories = ["a", "b"].map((name) => createRepository(parent, { name }));
  let cwd = repositories[0];
  let answerGitHub;
  const answer = new Promise((resolve) => (answerGitHub = resolve));
  stubHerdr(t, {
    focused: () => ({ cwd }),
    exec: (command, ...rest) => (command === "gh" ? answer : defaults.exec(command, ...rest)),
  });
  mkdirSync(dirname(settingsPath()), { recursive: true });
  t.after(() => rmSync(settingsPath(), { recursive: true, force: true }));

  const cx = context();
  const panel = new Issues();
  panel.init(undefined, cx);
  await until(() => panel.setup && !panel.refreshing);
  const showOther = async () => {
    cwd = repositories[1];
    panel.refresh(cx, { reuse: true });
    await until(() => panel.setup?.main === cwd && !panel.refreshing);
  };
  return { panel, cx, answerGitHub, showOther };
}

// Saves the setup the panel shows from its review step, resolving once the save has succeeded or failed.
async function saveReviewed(setup, cx) {
  Object.assign(setup, { settingUp: true, step: "review", answers: { ...REVIEWED } });
  setup.tracker.choice = "github";
  setup.save(cx);
  await until(() => !setup.saving);
}

test("a saved setup gives way to the list, which loads and then shows a fetch's error", async (t) => {
  const { panel, cx, answerGitHub } = await openPanel(t);
  await saveReviewed(panel.setup, cx);

  const loading = panel.list({});
  assert.equal(byId(loading, "issues-setup"), undefined);
  assert.ok(texts(loading).includes("Loading…"));

  answerGitHub(NOT_JSON);
  await until(() => !panel.refreshing);
  const failed = panel.list({});
  assert.ok(byId(failed, "issues-list"));
  assert.match(panel.error, /not valid JSON/);
  assert.ok(texts(failed).includes(panel.error));
});

test("a saved setup whose tracker can't load shows the problem and its fix", async (t) => {
  const { panel, cx, answerGitHub } = await openPanel(t);
  await saveReviewed(panel.setup, cx);
  answerGitHub({ code: 1, stdout: "", stderr: "no access" });
  await until(() => !panel.refreshing);

  assert.equal(panel.setup.failure.message, "no access");
  assert.ok(panel.setup.failure.fix);
  assert.ok(byId(panel.list({}), "setup-failure-fix"));
});

test("a save that fails stays on the review with its answers and the problem", async (t) => {
  const { panel, cx } = await openPanel(t);
  const { setup } = panel;
  writeFileSync(settingsPath(), "{ damaged");
  await saveReviewed(setup, cx);

  assert.equal(panel.setup, setup);
  assert.equal(setup.step, "review");
  assert.deepEqual(setup.answers, REVIEWED);
  assert.ok(setup.saveProblem);
});

test("a save that finishes while another repository's setup is shown leaves that setup up", async (t) => {
  const { panel, cx, showOther } = await openPanel(t);
  const saved = panel.setup;
  await showOther();
  const shown = panel.setup;
  await saveReviewed(saved, cx);

  assert.equal(panel.setup, shown);
  assert.equal(panel.loaded, true);
  await until(() => !panel.refreshing);
  assert.equal(panel.setup, shown);
});
