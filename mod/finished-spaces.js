// Finished issue spaces, which the panel closes, or offers to close, without any label a session sets. A space is
// finished once no agent in it works or waits on the person, and its issue is done or, in a repository whose approved
// work opens pull requests, its branch is pushed with an open pull request whose checks pass when waitForChecks is
// true. With the close setting auto, a finished space whose removal checks (removal.js) all pass closes through
// closeWorktreeSpace (worktree-removal.js), once; otherwise, with ask, or when its issue was canceled, the issue view
// offers Close. With off, nothing closes or is offered. Each idle issue space is looked at again when its issue's
// status changes, and at most once per poll interval otherwise, since the checks fetch from origin and ask gh.
/** @import { SpaceInfo, AgentInfo, Status } from "herdr" */
/** @import { SpaceIssue } from "./space-marks.js" */
import { spaceProject } from "./space-marks.js";
import { closeSettings } from "./panel-settings.js";
import { approvalSettings } from "./trackers/setting.js";
import { place, repoOf, WorktreeRemoval } from "./worktree-removal.js";
import { pullRequestChecks } from "./pull-request-checks.js";

/** @typedef {"close" | "offer" | null} FinishedSpaceAction */

const BUSY_STATUSES = new Set(["working", "blocked"]);

/** @param {Status[]} agentStatuses */
export const sessionIdle = (agentStatuses) => !agentStatuses.some((status) => BUSY_STATUSES.has(status));

// What the panel does about an idle issue space: "close" it, "offer" Close in its issue view, or nothing.
// pullRequestReady: its branch is pushed with an open pull request whose checks pass when waitForChecks is true.
// removable: every removal check passed and no space nests under it.
/**
 * @param {{ close: string, issueStatus: string | null, onApproval: string, pullRequestReady: boolean, removable: boolean }} state
 * @returns {FinishedSpaceAction}
 */
export function finishedSpaceAction({ close, issueStatus, onApproval, pullRequestReady, removable }) {
  if (close === "off") return null;
  if (issueStatus === "canceled") return "offer";
  const finished = issueStatus === "done" || (onApproval === "pull-request" && pullRequestReady);
  if (!finished) return null;
  return close === "auto" && removable ? "close" : "offer";
}

// Whether a space's issue may be finished under some onApproval, before anything slower is asked.
/** @param {string} onApproval @param {string | null} issueStatus */
const mayBeFinished = (onApproval, issueStatus) =>
  issueStatus === "done" || issueStatus === "canceled" || onApproval === "pull-request";

/**
 * @param {SpaceInfo} space
 * @param {SpaceIssue} issue
 * @returns {Promise<FinishedSpaceAction>}
 */
async function actionFor(space, issue) {
  const project = await spaceProject(space);
  if (!project) return null;
  const { close } = await closeSettings(project);
  const { onApproval, waitForChecks } = await approvalSettings(project);
  if (close === "off" || !mayBeFinished(onApproval, issue.status)) return null;
  const repo = await repoOf(place(space), space.machine);
  if (!repo?.linked) return null;
  const removal = new WorktreeRemoval(space, repo);
  await removal.finished;
  const branch = removal.checks.branch;
  const pushedWithPullRequest =
    Boolean(branch) && !("error" in branch) && Boolean(branch.pullRequest) && branch.unpushed === 0;
  const pullRequestReady =
    pushedWithPullRequest && (!waitForChecks || (await checksPass(branch.branch, repo.top, space.machine)));
  return finishedSpaceAction({
    close,
    issueStatus: issue.status,
    onApproval,
    pullRequestReady,
    removable: removal.removesWithoutAsking(),
  });
}

/** @param {string} branch @param {string} cwd @param {string | null} on */
async function checksPass(branch, cwd, on) {
  const checks = await pullRequestChecks(branch, { cwd, on });
  return !checks.error && checks.failing.length === 0 && checks.pending.length === 0;
}

/** @typedef {{ key: string, action: FinishedSpaceAction, checkedAt: number, checking: boolean }} Entry */

export class FinishedSpaces {
  /** @type {Map<string, Entry>} */
  known = new Map();
  // Spaces this panel has closed automatically once: a space still open after that is only offered, so a removal the
  // person backed out of in the dialog doesn't open again.
  /** @type {Set<string>} */
  autoClosed = new Set();

  // Whether the issue view offers Close for the space.
  /** @param {string} spaceId */
  offersClose(spaceId) {
    return this.known.get(spaceId)?.action != null;
  }

  // Looks again at each idle issue space whose issue changed or that was last looked at intervalMs ago or more, and
  // hands each space to close automatically to closeSpace. Returns a promise for each look, resolving to whether the
  // offers changed.
  /**
   * @param {SpaceInfo[]} spaceList
   * @param {Pick<AgentInfo, "space" | "status">[]} agentList
   * @param {(space: SpaceInfo) => SpaceIssue | undefined} issueOf
   * @param {{ intervalMs: number, closeSpace: (spaceId: string) => void }} options
   * @returns {Promise<boolean>[]}
   */
  refresh(spaceList, agentList, issueOf, { intervalMs, closeSpace }) {
    const present = new Set(spaceList.map((space) => space.id));
    for (const id of this.autoClosed) if (!present.has(id)) this.autoClosed.delete(id);
    /** @type {Promise<boolean>[]} */
    const looks = [];
    for (const space of spaceList) {
      const issue = space.named ? issueOf(space) : undefined;
      const agentStatuses = agentList.filter((agent) => agent.space === space.id).map((agent) => agent.status);
      const entry = this.known.get(space.id);
      if (!issue || !sessionIdle(agentStatuses)) {
        // A look still running is dropped too, so its answer can't close a space whose session started again.
        if (entry) this.known.delete(space.id);
        if (entry?.action) looks.push(Promise.resolve(true));
        continue;
      }
      const key = `${issue.issueId}\n${issue.status}`;
      if (entry?.checking || (entry?.key === key && Date.now() - entry.checkedAt < intervalMs)) continue;
      looks.push(this.look(space, issue, key, entry?.key === key ? entry.action : null, closeSpace));
    }
    for (const id of this.known.keys()) if (!present.has(id)) this.known.delete(id);
    return looks;
  }

  /**
   * @param {SpaceInfo} space
   * @param {SpaceIssue} issue
   * @param {string} key
   * @param {FinishedSpaceAction} previous
   * @param {(spaceId: string) => void} closeSpace
   */
  async look(space, issue, key, previous, closeSpace) {
    /** @type {Entry} */
    const entry = { key, action: previous, checkedAt: Date.now(), checking: true };
    this.known.set(space.id, entry);
    try {
      entry.action = await actionFor(space, issue).catch(() => previous);
    } finally {
      entry.checking = false;
      entry.checkedAt = Date.now();
    }
    if (entry.action === "close" && this.known.get(space.id) === entry) {
      if (this.autoClosed.has(space.id)) entry.action = "offer";
      else {
        this.autoClosed.add(space.id);
        closeSpace(space.id);
      }
    }
    return Boolean(entry.action) !== Boolean(previous);
  }
}
