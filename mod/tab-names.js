// The name of a tab holding a session working an issue, which `issues tab rename` gives it: a name for the issue,
// prefixed with the issue's ID unless the tab's space is named after the issue (space-name.js). A tab the person
// named keeps its name.
import { spaceNameEndsWith } from "./space-name.js";

// Herdr names a new tab after its program or its position, so either means nobody chose the name.
/** @param {string} name */
export const isUnnamed = (name) => name === "Claude" || /^\d+$/.test(name);

// The issue's ID goes in the name only when the space's name doesn't already show which issue it is.
/** @param {{ tab: { space: string }, issueId: string, issueSpace: string, name: string }} named */
export const issueTabName = ({ tab, issueId, issueSpace, name }) =>
  spaceNameEndsWith(tab.space, issueSpace) ? name : `${issueId} ${name}`;
