// The space Start and Continue open an issue's worktree in. openIssueSpace runs `issues worktree --json` with node,
// from the copy of the issues CLI the mod bundles (issues-cli.mjs, scripts/build-mod-cli.js), which creates or
// finds the worktree on the issue's branch, then selects the space already showing it, or opens one on it
// behind what's shown, named with the issue's space name and running the repository's worktreeCommand
// (worktree-command.js). The Herdr sidebar nests worktree spaces under a space on the main checkout, so one named with
// the repository's name setting (issues-cli's core/trackers/setting.js) opens first when none shows it.
/** @import { Issue, Project } from "./core.js" */
import { appHome, exec, run, updates } from "herdr";
import { mainCheckout } from "./core.js";
import { spaceShowing } from "./worktree.js";
import { openBehindArgs } from "./open-behind.js";
import { nameSettings } from "./panel-settings.js";
import { worktreeCommandTab } from "./worktree-command.js";

// issues worktree sets up new checkouts, which can take minutes in a box app.
export const ISSUES_WORKTREE_TIMEOUT_MS = 10 * 60 * 1000;
// A space opened with run() isn't in spaces() at once, so one opened this recently counts as shown.
const JUST_OPENED_MS = 10 * 1000;

/** @type {Map<string, number>} */
const openedAt = new Map();
/** @type {Map<string, Promise<unknown>>} */
const turns = new Map();

/** @param {string} text */
const lastLine = (text) => text.trim().split("\n").pop() ?? "";

// Concurrent opens in one repository would each find no space on the main checkout and open one, so they take turns.
/**
 * @template T
 * @param {string} key
 * @param {() => Promise<T>} work
 * @returns {Promise<T>}
 */
function takeTurn(key, work) {
  const previous = turns.get(key) ?? Promise.resolve();
  const turn = previous.catch(/** @returns {null} */ () => null).then(work);
  turns.set(key, turn);
  return turn;
}

/** @param {string} folder */
const justOpened = (folder) => Date.now() - (openedAt.get(folder) ?? 0) < JUST_OPENED_MS;

/**
 * @param {string} folder
 * @param {Record<string, unknown>} args
 */
function openSpace(folder, args) {
  run("space.new", { folder, ...args, ...openBehindArgs(updates().app.version) });
  openedAt.set(folder, Date.now());
}

/**
 * @param {Issue} issue
 * @param {{ isNew: boolean }} options
 */
export const issuesWorktreeArgs = (issue, { isNew }) => [
  "worktree",
  "--branch",
  /** @type {string} */ (issue.branch),
  ...(isNew ? ["--new"] : []),
  "--json",
];

// Herdr loads the mod from its mods folder, where setup links it as `issues`.
export const bundledIssuesCli = () => `${appHome()}/mods/issues/issues-cli.mjs`;

// The worktree's { path, created }, or null when node can't be run.
/**
 * @param {Issue} issue
 * @param {Project} project
 * @param {boolean} isNew
 * @returns {Promise<{ path: string, created: boolean } | null>}
 */
async function issuesWorktree(issue, project, isNew) {
  const result = await exec("node", [bundledIssuesCli(), ...issuesWorktreeArgs(issue, { isNew })], {
    cwd: project.root,
    timeout: ISSUES_WORKTREE_TIMEOUT_MS,
  }).catch(/** @returns {null} */ () => null);
  if (!result) return null;
  if (result.code !== 0)
    throw new Error(lastLine(result.stderr || result.stdout) || `issues worktree exited with ${result.code}`);
  return JSON.parse(lastLine(result.stdout));
}

// Opens the issue's worktree in a space and returns the worktree, or null without node installed. The issue has a
// branch and the project is on this computer.
/**
 * @param {Issue} issue
 * @param {Project} project
 * @param {{ spaceName: string, isNew: boolean }} options
 */
export async function openIssueSpace(issue, project, { spaceName, isNew }) {
  const worktree = await issuesWorktree(issue, project, isNew);
  if (!worktree) return null;
  const main = await mainCheckout(project.root, null);
  await takeTurn(main, async () => {
    const space = spaceShowing(worktree.path, null);
    if (space) run("space.select", { id: space.id });
    if (space || justOpened(worktree.path)) return;
    if (!spaceShowing(main, null) && !justOpened(main))
      openSpace(main, { name: (await nameSettings({ root: main, on: null })).name });
    openSpace(worktree.path, { name: spaceName, ...(await worktreeCommandTab(project, issue.id)) });
  });
  return worktree;
}
