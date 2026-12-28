// The name of an issue's worktree space: the issue's ID, or the repository's `spaceName` template from
// issues-panel.json (panel-settings.js) with its placeholders filled in. The panel names spaces here, and reads the
// issue ID back out of a space's name here to open that space's issue. A space's name matches an issue's space name when it ends with it, after
// the start of the name or whitespace, so a mark before the name, such as `󰄱   #123`, still matches. The marks for
// whether a space's session is working, waiting on the person or done are here too, for the panel (space-marks.js), and a new issue
// space, which the panel opens, is named marked working from the start.
/** @import { Project } from "./core.js" */
import { exec } from "herdr";
import { mainCheckout, repositoryName, trackerSetting } from "./core.js";
import { spaceNameTemplate } from "./panel-settings.js";

// A Linear ID such as ABC-12, or a GitHub ID such as #12.
const ISSUE_ID = String.raw`[A-Z][A-Z0-9]*-\d+|#\d+`;
/** @param {string} text */
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A Beads ID is the repository's own prefix and a hash, such as notes-a1b, then a child's numbers, as in notes-a1b.2.
/** @param {string} prefix */
const beadsIdPattern = (prefix) => String.raw`${escapeRegExp(prefix)}-[a-z0-9]+(?:\.\d+)*`;
/** @param {string} pattern */
const atEndOfName = (pattern) => new RegExp(String.raw`(?:^|\s)${pattern}$`);

/**
 * @param {string} name
 * @param {string} issueSpace
 */
export const spaceNameEndsWith = (name, issueSpace) => atEndOfName(escapeRegExp(issueSpace)).test(name);

// Nerd Font Material Design glyphs, which Herdr's interface font renders: md-checkbox_blank_outline, md-timer_sand and
// md-checkbox_marked.
export const WORKING_MARK = "\u{F0131}";
export const WAITING_MARK = "\u{F051F}";
export const DONE_MARK = "\u{F0132}";
export const SPACE_MARKS = { working: WORKING_MARK, waiting: WAITING_MARK, done: DONE_MARK };

// The interface font draws a mark wider than its advance, covering a single space after it.
const MARK_GAP = "   ";
const LEADING_MARK = new RegExp(`^(?:${Object.values(SPACE_MARKS).join("|")}) +`, "u");

/** @param {string} name */
export const unmarkedSpaceName = (name) => name.replace(LEADING_MARK, "");

/**
 * @param {string} name
 * @param {keyof typeof SPACE_MARKS} state
 */
export const markedSpaceName = (name, state) => `${SPACE_MARKS[state]}${MARK_GAP}${unmarkedSpaceName(name)}`;

// The repository's `spaceName` template, its entry's or else the top level's, and the repository name its `<repo>`
// stands for.
/**
 * @param {Project} project
 * @returns {Promise<{ template: string | null, repo: string }>}
 */
async function spaceTemplate(project) {
  const template = await spaceNameTemplate(project);
  if (!template) return { template: null, repo: "" };
  const repo = template.includes("<repo>")
    ? await repositoryName(await mainCheckout(project.root, project.on), await trackerSetting(project))
    : "";
  return { template, repo };
}

// The prefix of the repository's Beads IDs, or null when it isn't tracked in Beads or `bd` can't give it.
/**
 * @param {Project} project
 * @returns {Promise<string | null>}
 */
async function beadsPrefixOf(project) {
  if (project.on || (await trackerSetting(project))?.tracker !== "beads") return null;
  const root = await mainCheckout(project.root, project.on);
  const { code, stdout } = await exec("bd", ["config", "get", "issue_prefix", "--json"], { cwd: root });
  return code === 0 ? JSON.parse(stdout).value || null : null;
}

/**
 * @param {Project} project
 * @param {string} issueId
 */
export async function issueSpaceName(project, issueId) {
  const { template, repo } = await spaceTemplate(project);
  if (!template) return issueId;
  return template.replaceAll("<repo>", repo).replaceAll("<issueId>", issueId);
}

/** @param {string} name */
export const newIssueSpaceName = (name) => markedSpaceName(name, "working");

// The name the panel opens an issue's space with: its space name, or its ID when that can't be worked out, marked working.
/**
 * @param {Project | null | undefined} project
 * @param {string} issueId
 */
export async function panelIssueSpaceName(project, issueId) {
  const name = project ? await issueSpaceName(project, issueId).catch(() => issueId) : issueId;
  return newIssueSpaceName(name);
}

// The issue ID in a space's name: an ID, or the ID in a name the template gives, ending the name.
// Undefined when the name doesn't end with one an issue's space would have.
/**
 * @param {string} name
 * @param {{ template?: string | null, repo?: string, beadsPrefix?: string | null }} [named]
 * @returns {string | undefined}
 */
export function issueIdInSpaceName(name, { template = null, repo = "", beadsPrefix = null } = {}) {
  const issueIdPattern = beadsPrefix ? `${ISSUE_ID}|${beadsIdPattern(beadsPrefix)}` : ISSUE_ID;
  const patterns = [`(${issueIdPattern})`];
  if (template?.includes("<issueId>")) {
    const [before, ...after] = template.split("<issueId>").map((part) => escapeRegExp(part.replaceAll("<repo>", repo)));
    patterns.push(`${before}(${issueIdPattern})${after.join("\\1")}`);
  }
  for (const pattern of patterns) {
    const match = atEndOfName(pattern).exec(name);
    if (match) return match[1];
  }
}

// The issue ID in the name of a space showing the project, read with the repository's template.
/**
 * @param {Project} project
 * @param {string} name
 */
export async function issueIdOfSpace(project, name) {
  const [named, beadsPrefix] = await Promise.all([
    spaceTemplate(project).catch(() => ({})),
    beadsPrefixOf(project).catch(/** @returns {null} */ () => null),
  ]);
  return issueIdInSpaceName(name, { ...named, beadsPrefix });
}
