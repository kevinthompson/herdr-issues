// The settings only the panel uses, in ~/.config/herdr-app/issues-panel.json, which the issues CLI and the Claude
// plugin never read. Like issues.json (trackers/setting.js), repositories are keyed by their main checkout's path,
// ~ for the home folder:
// { "pollSeconds": 120,                       how often every panel polls its tracker
//   "updateCheckHours": 6,                    how often the panel checks for its own update
//   "close": "auto", "spaceName": "<issueId>", "worktreeCommand": "claude \"/issues:work <issueId>\"",
//   "repos": {
//     "~/Code/app": { "name": "App", "close": "off", "spaceName": "<repo><issueId>", "pollSeconds": 30 } } }
// pollSeconds, at the top level and in any entry, is how often the panel asks the tracker for its list, a whole number
// of seconds of at least 10; pollSettings resolves it, 60 without either. updateCheckHours, at the top level only, is
// how often the panel fetches its own checkout's origin to offer an update (update.js), a whole number of hours of at
// least 1; updateSettings resolves it, 6 without it. spaceName names issue spaces (space-name.js), where <issueId> is
// the issue's ID and <repo> the repository's name without its owner; without it, an issue's space is named after its
// ID. worktreeCommand is an interactive shell command that a new issue space opens running in its tab
// (worktree-command.js), where <issueId> is the issue's ID; without it, the space opens a plain shell. close is what
// the panel does about a finished issue space (finished-spaces.js): auto closes it, ask offers Close in its issue
// view, and off does neither; ask without it. The retired manual still loads and reads as ask, but isn't saved.
// spaceName, worktreeCommand, close and pollSeconds are optional at the top level and in any entry, an entry's
// winning. name, optional in any entry, names the space the panel (issue-space.js) and the worktree dialog open on
// the main checkout, which the sidebar nests worktree spaces under; without it or when it's blank, the space is named
// after the repository without its owner. The settings view (settings.js) saves an entry's close with
// saveCloseSetting, its name with saveNameSetting, its pollSeconds, spaceName and worktreeCommand with
// savePanelRepositorySettings, and the top level with savePanelTopLevelSettings. An entry needs no tracker.
// Earlier versions kept these keys in issues.json: the first read that finds any there copies them here, keeping
// any value this file already has, then removes them from issues.json.
import { appHome, exec, readTextFile, writeTextFile } from "herdr";
import { mainCheckout } from "./location.js";
import { cachedLookup, forgetLookups } from "./lookups.js";
import {
  abbreviateHome,
  expandHome,
  heldSettings,
  removeSettings,
  repositoryName,
  trackerSetting,
} from "./trackers/setting.js";
import { badSetting, settingsUnreadable } from "./trackers/problems.js";

/**
 * @typedef {object} PanelEntry
 * @property {string} [name]
 * @property {string} [close]
 * @property {string} [spaceName]
 * @property {string} [worktreeCommand]
 * @property {number} [pollSeconds]
 */

/**
 * @typedef {object} PanelSettings
 * @property {string} [close]
 * @property {string} [spaceName]
 * @property {string} [worktreeCommand]
 * @property {number} [pollSeconds]
 * @property {number} [updateCheckHours]
 * @property {Record<string, PanelEntry>} [repos]
 */

/** @typedef {{ pollSeconds?: number | string | null, spaceName?: string | null, worktreeCommand?: string | null }} PanelRepositoryChanges */
/** @import { Project } from "./trackers/index.js" */

const FILE_NAME = "issues-panel.json";
export const panelSettingsPath = () => `${appHome()}/${FILE_NAME}`;

export const CLOSES = ["ask", "auto", "off"];
export const DEFAULT_CLOSE = "ask";
const RETIRED_CLOSE = "manual";
/**
 * @param {string | null | undefined} close
 * @returns {string | null}
 */
export const closeChoice = (close) => (close === RETIRED_CLOSE ? "ask" : (close ?? null));
export const DEFAULT_POLL_SECONDS = 60;
const MIN_POLL_SECONDS = 10;
export const DEFAULT_UPDATE_CHECK_HOURS = 6;
const MIN_UPDATE_CHECK_HOURS = 1;

export const PANEL_REPOSITORY_KEYS = ["pollSeconds", "spaceName", "worktreeCommand"];
const ENTRY_KEYS = ["name", "close", ...PANEL_REPOSITORY_KEYS];
export const PANEL_TOP_LEVEL_KEYS = ["close", "spaceName", "worktreeCommand", "pollSeconds", "updateCheckHours"];

/**
 * @param {string} text
 * @returns {PanelSettings}
 */
function parsePanelSettings(text) {
  try {
    return JSON.parse(text);
  } catch (/** @type {any} */ e) {
    throw settingsUnreadable(`${FILE_NAME} isn't valid JSON: ${e.message ?? e}`);
  }
}

/** @param {string} path @returns {Promise<string | null>} */
const readTextOrNull = (path) => readTextFile(path).catch(/** @returns {string} */ () => null);

/**
 * @param {string} text
 * @param {string | null} previous
 */
async function writePanelSettingsText(text, previous) {
  const result = await exec("mkdir", ["-p", appHome()]);
  if (result.code !== 0) throw new Error(`mkdir -p ${appHome()} failed: ${result.stderr.trim()}`);
  await writeTextFile(panelSettingsPath(), text, previous);
}

/** @param {Record<string, unknown>} settings */
const settingsText = (settings) => `${JSON.stringify(settings, null, 2)}\n`;

// Copies the panel's keys that issues.json still holds into this file, where each value this file already has wins,
// then removes them from issues.json.
async function moveFromIssuesJson() {
  const held = await heldSettings(PANEL_TOP_LEVEL_KEYS, ENTRY_KEYS);
  if (!held) return;
  const previous = await readTextOrNull(panelSettingsPath());
  const { repos = {}, ...topLevel } = previous === null ? {} : parsePanelSettings(previous);
  const entries = Object.entries(repos);
  for (const [path, values] of Object.entries(held.repos)) {
    const existing = entries.findIndex(([key]) => expandHome(key) === expandHome(path));
    if (existing === -1) entries.push([path, values]);
    else entries[existing] = [entries[existing][0], { ...values, ...entries[existing][1] }];
  }
  const moved = { ...held.topLevel, ...topLevel, repos: Object.fromEntries(entries) };
  await writePanelSettingsText(settingsText(moved), previous);
  await removeSettings(PANEL_TOP_LEVEL_KEYS, ENTRY_KEYS);
}

/** @type {Promise<void> | null} */
let moving = null;
const moveOnce = () => (moving ??= moveFromIssuesJson().finally(() => (moving = null)));

const cachedSettings = cachedLookup();

/** @returns {Promise<PanelSettings | null>} */
const readPanelSettings = () =>
  cachedSettings(FILE_NAME, async () => {
    await moveOnce();
    const text = await readTextOrNull(panelSettingsPath());
    return text === null ? null : parsePanelSettings(text);
  });

/**
 * @param {unknown} value
 * @param {string} where
 */
function checkPollSeconds(value, where) {
  if (value == null || (typeof value === "number" && Number.isInteger(value) && value >= MIN_POLL_SECONDS)) return;
  throw badSetting(`${where} needs a pollSeconds that's a whole number of seconds, ${MIN_POLL_SECONDS} or more`);
}

/**
 * @param {unknown} value
 */
function checkUpdateCheckHours(value) {
  if (value == null || (typeof value === "number" && Number.isInteger(value) && value >= MIN_UPDATE_CHECK_HOURS))
    return;
  throw badSetting(
    `${FILE_NAME} needs an updateCheckHours that's a whole number of hours, ${MIN_UPDATE_CHECK_HOURS} or more`,
  );
}

// The settings both the top level and an entry take, checked the same way in either.
/**
 * @param {PanelEntry | PanelSettings | null | undefined} settings
 * @param {string} where
 */
function checkSharedSettings(settings, where) {
  checkPollSeconds(settings?.pollSeconds, where);
  for (const key of /** @type {const} */ (["spaceName", "worktreeCommand"]))
    if (settings?.[key] != null && typeof settings[key] !== "string")
      throw badSetting(`${where} has a ${key} that isn't text`);
  const close = closeChoice(settings?.close);
  if (close != null && !CLOSES.includes(close)) throw badSetting(`${where} needs a close of ${CLOSES.join(", ")}`);
}

/**
 * @param {PanelSettings | null} settings
 */
function checkTopLevel(settings) {
  checkSharedSettings(settings, FILE_NAME);
  checkUpdateCheckHours(settings?.updateCheckHours);
}

/** @returns {Promise<PanelSettings>} */
async function readCheckedSettings() {
  const settings = await readPanelSettings();
  checkTopLevel(settings);
  return settings ?? {};
}

// The top level, which applies to every repository without its own value, or {} without the file.
export const panelTopLevelSettings = readCheckedSettings;

// The repository's entry, or null when it has none.
/**
 * @param {Project} project
 * @returns {Promise<PanelEntry | null>}
 */
async function panelEntry({ root, on }) {
  if (on != null) return null;
  const settings = await readCheckedSettings();
  const main = await mainCheckout(root, on);
  const [key, entry] = Object.entries(settings.repos ?? {}).find(([path]) => expandHome(path) === main) ?? [];
  if (!entry) return null;
  checkSharedSettings(entry, `${FILE_NAME}'s ${key}`);
  if (entry.name != null && typeof entry.name !== "string")
    throw badSetting(`${FILE_NAME}'s ${key} has a name that isn't text`);
  return entry;
}

/**
 * @param {Project} project
 */
const entryAndTopLevel = async (project) => ({
  entry: await panelEntry(project),
  topLevel: await readCheckedSettings(),
});

// How often the panel asks the repository's tracker for its list: its entry's pollSeconds, else the top level's,
// else 60.
/**
 * @param {Project} project
 */
export async function pollSettings(project) {
  const { entry, topLevel } = await entryAndTopLevel(project);
  return { pollSeconds: entry?.pollSeconds ?? topLevel.pollSeconds ?? DEFAULT_POLL_SECONDS };
}

// How often the panel checks for its own update: the top level's updateCheckHours, else 6.
export async function updateSettings() {
  const settings = await readCheckedSettings();
  return { updateCheckHours: settings.updateCheckHours ?? DEFAULT_UPDATE_CHECK_HOURS };
}

// What the panel does about a finished issue space: the entry's close, else the top level's, else ask.
/**
 * @param {Project} project
 */
export async function closeSettings(project) {
  const { entry, topLevel } = await closeSources(project);
  return { close: entry ?? topLevel ?? DEFAULT_CLOSE };
}

// The entry's and the top level's own close, each null where unset.
/**
 * @param {Project} project
 */
export async function closeSources(project) {
  const { entry, topLevel } = await entryAndTopLevel(project);
  return { entry: closeChoice(entry?.close), topLevel: closeChoice(topLevel.close) };
}

// The template that names the repository's issue spaces (space-name.js): the entry's spaceName, else the top
// level's, null without either or when it's blank.
/**
 * @param {Project} project
 */
export async function spaceNameTemplate(project) {
  const { entry, topLevel } = await entryAndTopLevel(project);
  return entry?.spaceName?.trim() || topLevel.spaceName?.trim() || null;
}

// The command a new issue space runs (worktree-command.js): the entry's worktreeCommand, else the top level's, null
// without either or when it's blank.
/**
 * @param {Project} project
 */
export async function worktreeCommandTemplate(project) {
  const { entry, topLevel } = await entryAndTopLevel(project);
  return entry?.worktreeCommand?.trim() || topLevel.worktreeCommand?.trim() || null;
}

// What the space on the repository's main checkout is named: { name, entry, defaultName }, where entry is the
// entry's own name, null when unset or blank, and defaultName the repository's name, which applies without it. A
// GitHub repository whose name can't be read, such as one without origin, falls back on the main checkout's folder's.
/**
 * @param {Project} project
 */
export async function nameSettings(project) {
  const main = await mainCheckout(project.root, project.on);
  const entry = (await panelEntry(project))?.name?.trim() || null;
  const tracker = await trackerSetting(project);
  const defaultName = await repositoryName(main, tracker).catch(() => repositoryName(main, null));
  return { name: entry ?? defaultName, entry, defaultName };
}

// The entry's own pollSeconds, spaceName and worktreeCommand, null where unset or blank, and topLevelPollSeconds,
// topLevelSpaceName and topLevelWorktreeCommand, the top level's, which apply without the entry's.
/**
 * @param {Project} project
 */
export async function panelRepositorySettings(project) {
  const { entry, topLevel } = await entryAndTopLevel(project);
  return {
    pollSeconds: entry?.pollSeconds ?? null,
    spaceName: entry?.spaceName?.trim() || null,
    worktreeCommand: entry?.worktreeCommand?.trim() || null,
    topLevelPollSeconds: topLevel.pollSeconds ?? null,
    topLevelSpaceName: topLevel.spaceName?.trim() || null,
    topLevelWorktreeCommand: topLevel.worktreeCommand?.trim() || null,
  };
}

// A whole number typed as `text`, of at least `minimum`: null when it's blank, else the number. It throws
// `problem` for anything else.
/**
 * @param {string} text
 * @param {number} minimum
 * @param {string} problem
 * @returns {number | null}
 */
function parseWholeNumber(text, minimum, problem) {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const number = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
  if (!(number >= minimum)) throw badSetting(problem);
  return number;
}

// The pollSeconds typed as `text`: null when it's blank, else the number. It throws for anything the file would
// refuse.
/**
 * @param {string} text
 */
export function parsePollSeconds(text) {
  return parseWholeNumber(
    text,
    MIN_POLL_SECONDS,
    `The poll interval must be a whole number of seconds, ${MIN_POLL_SECONDS} or more`,
  );
}

// The updateCheckHours typed as `text`: null when it's blank, else the number. It throws for anything the top
// level would refuse.
/**
 * @param {string} text
 */
export function parseUpdateCheckHours(text) {
  return parseWholeNumber(
    text,
    MIN_UPDATE_CHECK_HOURS,
    `The update check interval must be a whole number of hours, ${MIN_UPDATE_CHECK_HOURS} or more`,
  );
}

// Text trimmed, with a blank text or undefined as null, which removes the key.
/**
 * @param {Record<string, unknown>} changes
 * @returns {[string, unknown][]}
 */
const cleaned = (changes) =>
  Object.entries(changes).map(([key, value]) => [
    key,
    typeof value === "string" ? value.trim() || null : (value ?? null),
  ]);

/**
 * @param {Record<string, unknown>} source
 * @param {[string, unknown][]} values
 */
function withValues(source, values) {
  const changed = { ...source };
  for (const [key, value] of values) {
    if (value == null) delete changed[key];
    else changed[key] = value;
  }
  return changed;
}

// Writes `values` into the entry of the repository whose main checkout is `main`, in the place of any entry it has
// under either spelling of its path, creating it when needed and dropping it once empty, and keeps every other key.
/**
 * @param {string} main
 * @param {[string, unknown][]} values
 */
async function changeEntry(main, values) {
  await readPanelSettings();
  const previous = await readTextOrNull(panelSettingsPath());
  const settings = previous === null ? {} : parsePanelSettings(previous);
  const entries = Object.entries(settings.repos ?? {});
  const existing = entries.findIndex(([path]) => expandHome(path) === main);
  const changed = withValues(existing === -1 ? {} : entries[existing][1], values);
  const others = entries.filter(([path]) => expandHome(path) !== main);
  if (Object.keys(changed).length > 0)
    others.splice(existing === -1 ? others.length : existing, 0, [abbreviateHome(main), changed]);
  await writePanelSettingsText(settingsText({ ...settings, repos: Object.fromEntries(others) }), previous);
  forgetLookups();
}

// Sets what the panel does about a finished issue space of the repository whose main checkout is `main`, where null
// removes it so the global value or its default applies. It writes nothing for a value the file would refuse.
/**
 * @param {string} main
 * @param {string | null} close
 */
export async function saveCloseSetting(main, close) {
  if (close != null && !CLOSES.includes(close)) throw badSetting(`close must be one of ${CLOSES.join(", ")}`);
  await changeEntry(main, [["close", close]]);
}

// Sets the name of the space on the main checkout `main`. A blank or null name removes the key, so the
// repository's name applies.
/**
 * @param {string} main
 * @param {string | null | undefined} name
 */
export async function saveNameSetting(main, name) {
  await changeEntry(main, cleaned({ name }));
}

/**
 * @param {PanelRepositoryChanges} changes
 */
function checkRepositoryChanges(changes) {
  for (const [key, value] of Object.entries(changes)) {
    if (!PANEL_REPOSITORY_KEYS.includes(key)) throw badSetting(`${key} isn't a poll, space name or worktree setting`);
    if (value == null) continue;
    if (key === "pollSeconds") checkPollSeconds(value, "This repository");
    else if (typeof value !== "string") throw badSetting(`${key} must be text`);
  }
}

// Sets the settings in `changes`, { pollSeconds, spaceName, worktreeCommand } or any of them, in the entry of the
// repository whose main checkout is `main`. A null or blank value removes the key, so the top level's value or the
// default applies. It changes no other key, and writes nothing for a value the file would refuse.
/**
 * @param {string} main
 * @param {PanelRepositoryChanges} changes
 */
export async function savePanelRepositorySettings(main, changes) {
  checkRepositoryChanges(changes);
  await changeEntry(main, cleaned(changes));
}

// Sets the settings in `changes`, any of PANEL_TOP_LEVEL_KEYS, at the top level, creating the file if needed. Text is
// trimmed, and a null or blank value removes the key, so each repository's own value or the default applies. It keeps
// repos and every other top-level key, and writes nothing for a key it doesn't take or a top level the file would
// refuse once changed.
/**
 * @param {Record<string, string | number | null | undefined>} changes
 */
export async function savePanelTopLevelSettings(changes) {
  const unknown = Object.keys(changes).find((key) => !PANEL_TOP_LEVEL_KEYS.includes(key));
  if (unknown) throw badSetting(`${unknown} isn't a panel setting for every repository`);
  if (changes.close != null && !CLOSES.includes(/** @type {string} */ (changes.close)))
    throw badSetting(`close must be one of ${CLOSES.join(", ")}`);
  await readPanelSettings();
  const previous = await readTextOrNull(panelSettingsPath());
  const { repos, ...rest } = previous === null ? {} : parsePanelSettings(previous);
  const settings = withValues(rest, cleaned(changes));
  checkTopLevel(settings);
  await writePanelSettingsText(settingsText({ ...settings, ...(repos !== undefined && { repos }) }), previous);
  forgetLookups();
}
