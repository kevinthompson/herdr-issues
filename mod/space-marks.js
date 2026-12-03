// Each issue space's mark (space-name.js), derived by the panel so no session needs to run `issues mark`: done once
// the space's issue is done or canceled, working while an agent in the space works, and waiting while one waits on the
// person or has finished its turn. A space not named after an issue, or one with no agent in it and its issue still
// open, keeps its name. The panel applies the marks on its close-request timer, so they follow agents at once and
// win over any `issues mark`, and SpaceIssues reads each issue space's issue from its tracker once per poll interval.
/** @import { SpaceInfo, AgentInfo, Status } from "herdr" */
/** @import { Project } from "./trackers/index.js" */
import { issueIdInSpaceName, issueIdOfSpace, markedSpaceName, unmarkedSpaceName } from "./space-name.js";
import { repositoryRoot } from "./location.js";
import { trackerFor } from "./trackers/index.js";

const CLOSED_STATUSES = new Set(["done", "canceled"]);

/**
 * @param {{ agentStatuses: Status[], issueStatus: string | null }} state
 * @returns {"working" | "waiting" | "done" | null}
 */
export function spaceMark({ agentStatuses, issueStatus }) {
  if (issueStatus && CLOSED_STATUSES.has(issueStatus)) return "done";
  if (agentStatuses.length === 0) return null;
  if (agentStatuses.includes("blocked")) return "waiting";
  return agentStatuses.includes("working") ? "working" : "waiting";
}

/** @typedef {{ issueId: string, status: string | null }} SpaceIssue */

// The renames, { id, name }, that bring each issue space's mark up to date. issueOf gives the issue a space is named
// after, or undefined for a space named after none.
/**
 * @param {SpaceInfo[]} spaceList
 * @param {Pick<AgentInfo, "space" | "status">[]} agentList
 * @param {(space: SpaceInfo) => SpaceIssue | undefined} issueOf
 * @returns {{ id: string, name: string }[]}
 */
export function spaceMarkRenames(spaceList, agentList, issueOf) {
  return spaceList.flatMap((space) => {
    const issue = space.named ? issueOf(space) : undefined;
    if (!issue) return [];
    const agentStatuses = agentList.filter((agent) => agent.space === space.id).map((agent) => agent.status);
    const mark = spaceMark({ agentStatuses, issueStatus: issue.status });
    if (!mark) return [];
    const name = markedSpaceName(space.name, mark);
    return name === space.name ? [] : [{ id: space.id, name }];
  });
}

/** @param {SpaceInfo} space */
export async function spaceProject(space) {
  const on = space.machine;
  const root = await repositoryRoot({ cwd: space.folder, on }).catch(/** @returns {null} */ () => null);
  return root ? /** @type {Project} */ ({ root, on }) : null;
}

// The issue each space is named after, with its status as last read from the space's tracker.
export class SpaceIssues {
  /** @type {Map<string, { name: string, issue: SpaceIssue | null, checkedAt: number, checking: boolean }>} */
  known = new Map();

  /**
   * @param {SpaceInfo} space
   * @returns {SpaceIssue | undefined}
   */
  issueOf(space) {
    const entry = this.known.get(space.id);
    return entry?.name === unmarkedSpaceName(space.name) ? (entry.issue ?? undefined) : undefined;
  }

  // Reads the issue of each named space that is new, renamed, or last read at least intervalMs ago.
  /**
   * @param {SpaceInfo[]} spaceList
   * @param {number} intervalMs
   */
  refresh(spaceList, intervalMs) {
    const present = new Set(spaceList.map((space) => space.id));
    for (const id of this.known.keys()) if (!present.has(id)) this.known.delete(id);
    for (const space of spaceList) {
      if (!space.named) continue;
      const name = unmarkedSpaceName(space.name);
      const entry = this.known.get(space.id);
      if (entry?.checking) continue;
      if (entry?.name === name && Date.now() - entry.checkedAt < intervalMs) continue;
      this.check(space, name, entry?.name === name ? entry.issue : null).catch(() => {});
    }
  }

  /**
   * @param {SpaceInfo} space
   * @param {string} name
   * @param {SpaceIssue | null} previous
   */
  async check(space, name, previous) {
    const entry = { name, issue: previous, checkedAt: Date.now(), checking: true };
    this.known.set(space.id, entry);
    try {
      const project = await spaceProject(space);
      const issueId = project ? await issueIdOfSpace(project, name) : issueIdInSpaceName(name);
      if (!issueId) {
        entry.issue = null;
        return;
      }
      const tracker = project ? await trackerFor(project).catch(/** @returns {null} */ () => null) : null;
      const issue = tracker ? await tracker.get(issueId).catch(/** @returns {null} */ () => null) : null;
      entry.issue = { issueId, status: issue?.status ?? (previous?.issueId === issueId ? previous.status : null) };
    } finally {
      entry.checking = false;
      entry.checkedAt = Date.now();
    }
  }
}
