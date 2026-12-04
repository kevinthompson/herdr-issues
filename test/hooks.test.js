import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createRepository, temporaryFolder } from "./support/repository.js";
import { fileKey } from "../core/file-key.js";

const hook = (name) => fileURLToPath(new URL(`../claude-plugin/hooks/${name}`, import.meta.url));

// The repository's own `issues` comes first on the PATH, as the plugin's bin/ does in a session.
const issuesFolder = fileURLToPath(new URL("../bin", import.meta.url));
const withIssues = [issuesFolder, process.env.PATH].join(delimiter);
// Only node, which runs the hooks, and git; no `issues`.
const withoutIssues = [dirname(process.execPath), "/usr/bin", "/bin"].join(delimiter);

const runHook = (name, input, env = {}) =>
  spawnSync(hook(name), {
    input: JSON.stringify(input),
    encoding: "utf8",
    env: { ...process.env, PATH: withIssues, ...env },
  });

const contextFolder = join(homedir(), ".config/issues");
const changedStamp = join(contextFolder, "changed");

// Starts each test with no published context in the temporary home test/support provides.
const emptyContext = (t) => {
  rmSync(contextFolder, { recursive: true, force: true });
  t.after(() => rmSync(contextFolder, { recursive: true, force: true }));
};

const runChangedHook = (input, env) => runHook("issues-changed.mjs", input, env);

test("the changed hook leaves the stamp alone after a gh command that changes no issue", (t) => {
  emptyContext(t);

  for (const command of [
    "gh issue list",
    "gh pr view 3",
    "bd -C /repo show notes-a1b --json",
    "gh api repos/o/r/issues/12 --jq .id",
    "gh api repos/o/r/issues/12/dependencies/blocked_by",
  ])
    runChangedHook({ tool_name: "Bash", tool_input: { command } });

  assert.equal(existsSync(changedStamp), false);
});

for (const command of [
  "gh issue create --title x",
  "gh issue close 12 --reason completed",
  "gh issue edit 12 --body-file b.md",
  "gh pr merge 3",
  "gh api -X POST repos/o/r/issues/12/dependencies/blocked_by -F issue_id=345",
  "gh api -X DELETE repos/o/r/issues/12/dependencies/blocked_by/345",
  'bd -C "/Users/me/My Notes" update notes-a1b --status in_progress',
  "bd create --title x --json",
  "bd -C /repo close notes-a1b",
  "bd -C /repo dep add notes-b2c notes-a1b",
]) {
  test(`the changed hook touches the stamp after \`${command}\``, (t) => {
    emptyContext(t);

    runChangedHook({ tool_name: "Bash", tool_input: { command } });

    assert.equal(existsSync(changedStamp), true);
  });
}

for (const [change, tool_input] of [
  ["creates", { title: "x" }],
  ["updates", { id: "ABC-1", state: "Done" }],
]) {
  test(`the changed hook touches the stamp after save_issue ${change} a Linear issue`, (t) => {
    emptyContext(t);

    runChangedHook({ tool_name: "mcp__linear__save_issue", tool_input });

    assert.equal(existsSync(changedStamp), true);
  });
}

const publishScope = (published) => {
  mkdirSync(join(contextFolder, "scope"), { recursive: true });
  writeFileSync(join(contextFolder, `scope/${fileKey(published.repo)}.json`), JSON.stringify(published));
};

const publishOpenIssue = (open) => writeFileSync(join(contextFolder, "open.json"), JSON.stringify(open));

const scopeSession = (t) => {
  emptyContext(t);
  const folder = temporaryFolder(t);
  const repository = createRepository(folder);
  const env = { HC_TERMINAL_ID: "", TMPDIR: join(folder, "tmp") };
  const prompt = (extraEnv = {}) =>
    runHook("issues-scope.mjs", { session_id: "session-1", cwd: repository }, { ...env, ...extraEnv }).stdout;
  return { repository, prompt };
};

test("the scope hook announces the listed scope and the open issue once, and when the issue closes, without a Herdr terminal", (t) => {
  const { repository, prompt } = scopeSession(t);
  const source = "the Herdr issues panel";
  publishScope({
    source,
    repo: repository,
    tracker: "linear",
    team: "CAL",
    scope: { id: "project:p1", kind: "project", project: { name: "Launch", url: "https://l/p" } },
  });
  publishOpenIssue({ source, root: repository, id: "CAL-7", title: "Fix it", link: "https://l/CAL-7" });

  assert.equal(
    prompt(),
    'The Herdr issues panel for this repository lists the project "Launch" (https://l/p) in Linear, team CAL. ' +
      "Open means not completed, canceled, a duplicate or in a state named Merged. " +
      "`issues list project:p1` prints its open issues, exactly as the panel lists them. " +
      "When I refer to the issues, the project or the milestone without naming one, or ask to start the next issues, I mean this scope.\n" +
      'The Herdr issues panel has CAL-7 open: "Fix it" (https://l/CAL-7). When I say "this issue" without naming one, I mean CAL-7.\n',
  );
  assert.equal(prompt(), "");

  publishOpenIssue({ source, root: null });
  assert.equal(
    prompt(),
    'The Herdr issues panel no longer has an issue open, so "this issue" no longer refers to one from it.\n',
  );
});

test("the scope hook names no app when the context names no source", (t) => {
  const { repository, prompt } = scopeSession(t);
  publishScope({ repo: repository, tracker: "github", team: null, scope: { id: "all", kind: "all" } });
  publishOpenIssue({ root: repository, id: "#7", title: "Fix it", link: null });

  const stdout = prompt();

  assert.match(stdout, /^The issues panel for this repository lists every open issue in Github\. /);
  assert.match(stdout, /\nThe issues panel has #7 open: "Fix it"\. /);
  assert.doesNotMatch(stdout, /Herdr/);
});

test("the scope hook names `issues scopes` for a scope published without its ID", (t) => {
  const { repository, prompt } = scopeSession(t);
  publishScope({ repo: repository, tracker: "linear", team: "CAL", scope: { kind: "team" } });

  assert.match(
    prompt(),
    /`issues scopes` names the panel's lists and `issues list <scope>` prints one's open issues, exactly as the panel lists them\./,
  );
});

test("the scope hook names a Beads epic's scope", (t) => {
  const { repository, prompt } = scopeSession(t);
  publishScope({
    repo: repository,
    tracker: "beads",
    team: null,
    scope: { id: "epic:bd-1", kind: "epic", label: "Launch" },
  });

  const stdout = prompt();

  assert.match(stdout, /lists the open child issues of the epic "Launch" in Beads\. /);
  assert.match(stdout, /`issues list epic:bd-1` prints its open issues/);
});

test("the scope hook stays quiet in a checkout the context doesn't name", (t) => {
  const { prompt } = scopeSession(t);
  publishScope({ repo: "/elsewhere", tracker: "github", team: null, scope: { id: "all", kind: "all" } });
  publishOpenIssue({ root: "/elsewhere", id: "#7", title: "Fix it", link: null });

  assert.equal(prompt(), "");
});

test("the changed hook does nothing without `issues` on the PATH", (t) => {
  emptyContext(t);

  const { status } = runChangedHook(
    { tool_name: "Bash", tool_input: { command: "gh issue close 12" } },
    { PATH: withoutIssues },
  );

  assert.equal(status, 0);
  assert.equal(existsSync(changedStamp), false);
});

test("the scope hook stays quiet without `issues` on the PATH", (t) => {
  const { repository, prompt } = scopeSession(t);
  publishScope({ repo: repository, tracker: "github", team: null, scope: { id: "all", kind: "all" } });
  publishOpenIssue({ root: repository, id: "#7", title: "Fix it", link: null });

  assert.equal(prompt({ PATH: withoutIssues }), "");
});
