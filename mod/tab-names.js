// The name of a tab holding a Claude terminal on an issue's branch, given by the panel so no session needs to run
// `issues tab rename`: the issue's title, shortened, prefixed with the issue's ID unless the tab's space is named after
// the issue (space-name.js). A tab the person named keeps its name; one the panel named is renamed only when the
// issue's title changes. BranchIssues reads the issue of each Claude terminal's checkout and branch from the
// checkout's tracker once per poll interval, and `issues tab rename` names tabs with the same rules.
/** @import { SpaceInfo, PaneInfo } from "herdr" */
/** @import { Project, Tracker } from "./trackers/index.js" */
import { issueSpaceName, spaceNameEndsWith } from "./space-name.js";
import { repositoryRoot } from "./location.js";
import { trackerFor } from "./trackers/index.js";

const TAB_TITLE_LENGTH = 30;

// Herdr names a new tab after its program or its position, so either means nobody chose the name.
/** @param {string} name */
export const isUnnamed = (name) => name === "Claude" || /^\d+$/.test(name);

// The issue's ID goes in the name only when the space's name doesn't already show which issue it is.
/** @param {{ tab: { space: string }, issueId: string, issueSpace: string, name: string }} named */
export const issueTabName = ({ tab, issueId, issueSpace, name }) =>
  spaceNameEndsWith(tab.space, issueSpace) ? name : `${issueId} ${name}`;

// The title cut at the last word that fits, with an ellipsis when anything was cut.
/** @param {string} title */
export function shortTitle(title) {
  const text = title.trim().replace(/\s+/g, " ");
  if (text.length <= TAB_TITLE_LENGTH) return text;
  const cut = text.slice(0, TAB_TITLE_LENGTH);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).replace(/[\s.,;:-]+$/, "")}…`;
}

// The IDs a branch may be named after, in the order to try them: a GitHub issue's number or a Beads issue's ID
// starts the branch, and a Linear ID follows the start or a slash, as in Linear's `user/abc-12-title`.
/**
 * @param {Pick<Tracker, "kind">} tracker
 * @param {string} branch
 * @returns {string[]}
 */
export function issueIdsInBranch({ kind }, branch) {
  if (kind === "github") {
    const number = /^(\d+)(?:-|$)/.exec(branch)?.[1];
    return number ? [`#${number}`] : [];
  }
  if (kind === "linear") {
    const id = /(?:^|\/)([a-z][a-z0-9]*-\d+)(?:-|$)/i.exec(branch)?.[1];
    return id ? [id.toUpperCase()] : [];
  }
  const words = branch.split("-");
  return words.slice(1, 4).map((_, index) => words.slice(0, index + 2).join("-"));
}

/** @typedef {{ issueId: string, title: string, issueSpace: string }} BranchIssue */

// The renames, { id, name }, that name each tab holding a Claude terminal on an issue's branch. issueOf gives the issue
// of a pane's checkout and branch, or undefined for none; panelNames holds the name the panel last gave each tab.
/**
 * @param {SpaceInfo[]} spaceList
 * @param {Pick<PaneInfo, "tab" | "cwd" | "branch" | "program">[]} paneList
 * @param {(pane: Pick<PaneInfo, "cwd" | "branch">, space: SpaceInfo) => BranchIssue | undefined} issueOf
 * @param {Map<string, string>} panelNames
 * @returns {{ id: string, name: string }[]}
 */
export function tabNameRenames(spaceList, paneList, issueOf, panelNames) {
  return spaceList.flatMap((space) =>
    space.tabs.flatMap((tab) => {
      if (tab.named && !isUnnamed(tab.name) && panelNames.get(tab.id) !== tab.name) return [];
      const issue = paneList
        .filter((pane) => pane.tab === tab.id && pane.program.key === "claude")
        .map((pane) => issueOf(pane, space))
        .find(Boolean);
      if (!issue) return [];
      const name = issueTabName({ tab: { space: space.name }, ...issue, name: shortTitle(issue.title) });
      return name === tab.name ? [] : [{ id: tab.id, name }];
    }),
  );
}

/**
 * @param {Pick<PaneInfo, "cwd" | "branch">} pane
 * @param {SpaceInfo} space
 */
const checkoutKey = (pane, space) => `${space.machine ?? ""}\n${pane.cwd}\n${pane.branch}`;

// The issue each Claude terminal's checkout and branch is named after, as last read from the checkout's tracker.
export class BranchIssues {
  /** @type {Map<string, { issue: BranchIssue | null, checkedAt: number, checking: boolean }>} */
  known = new Map();

  /**
   * @param {Pick<PaneInfo, "cwd" | "branch">} pane
   * @param {SpaceInfo} space
   * @returns {BranchIssue | undefined}
   */
  issueOf(pane, space) {
    return this.known.get(checkoutKey(pane, space))?.issue ?? undefined;
  }

  // Reads the issue of each Claude terminal's checkout and branch that is new or last read at least intervalMs ago.
  /**
   * @param {SpaceInfo[]} spaceList
   * @param {Pick<PaneInfo, "tab" | "cwd" | "branch" | "program">[]} paneList
   * @param {number} intervalMs
   */
  refresh(spaceList, paneList, intervalMs) {
    const present = new Set();
    for (const space of spaceList) {
      const tabIds = new Set(space.tabs.map((tab) => tab.id));
      for (const pane of paneList) {
        if (!pane.cwd || !pane.branch || pane.program.key !== "claude" || !tabIds.has(pane.tab)) continue;
        const key = checkoutKey(pane, space);
        present.add(key);
        const entry = this.known.get(key);
        if (entry?.checking || (entry && Date.now() - entry.checkedAt < intervalMs)) continue;
        this.check(key, { root: pane.cwd, on: space.machine }, pane.branch, entry?.issue ?? null).catch(() => {});
      }
    }
    for (const key of this.known.keys()) if (!present.has(key)) this.known.delete(key);
  }

  /**
   * @param {string} key
   * @param {{ root: string, on: string | null }} checkout
   * @param {string} branch
   * @param {BranchIssue | null} previous
   */
  async check(key, { root: cwd, on }, branch, previous) {
    const entry = { issue: previous, checkedAt: Date.now(), checking: true };
    this.known.set(key, entry);
    try {
      const root = await repositoryRoot({ cwd, on }).catch(/** @returns {null} */ () => null);
      if (!root) return;
      const project = /** @type {Project} */ ({ root, on });
      const tracker = await trackerFor(project).catch(/** @returns {null} */ () => null);
      if (!tracker) return;
      for (const issueId of issueIdsInBranch(tracker, branch)) {
        const issue = await tracker.get(issueId).catch(/** @returns {null} */ () => null);
        if (issue?.id.toUpperCase() !== issueId.toUpperCase()) continue;
        const issueSpace = await issueSpaceName(project, issue.id).catch(() => issue.id);
        entry.issue = { issueId: issue.id, title: issue.title, issueSpace };
        return;
      }
    } finally {
      entry.checking = false;
      entry.checkedAt = Date.now();
    }
  }
}
