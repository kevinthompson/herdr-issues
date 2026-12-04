#!/usr/bin/env node
// PostToolUse hook: after Claude creates or changes a GitHub issue with `gh issue`, adds or removes a GitHub
// issue dependency with `gh api -X POST|DELETE …/dependencies/…`, merges a pull request that may close one, creates or changes a Beads issue with `bd`, or creates or changes a Linear issue with
// the Linear MCP's save_issue, runs `issues announce-change`, which tells any issues panel to refresh its list, so it
// shows the change, such as an issue closed once its branch merged, without waiting for its poll. Without `issues`
// on the PATH it does nothing.
// The plugin's hooks.json registers it for PostToolUse with the matcher "Bash|mcp__.*__save_issue". Without the
// plugin, the same entry goes in ~/.claude/settings.json under hooks.PostToolUse:
//   { "matcher": "Bash|mcp__.*__save_issue",
//     "hooks": [{ "type": "command", "command": "node <this script's path>", "timeout": 10 }] }

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const GITHUB_ISSUE_CHANGE = /\bgh\s+(issue\s+(create|close|reopen|edit|delete|transfer)|pr\s+merge)\b/;

const BEADS_ISSUE_CHANGE =
  /\bbd\s+(?:-C\s+(?:"[^"]*"|'[^']*'|\S+)\s+)?(create|update|close|reopen|dep\s+(add|remove|rm))\b/;

const GITHUB_DEPENDENCY_CHANGE =
  /\bgh\s+api\b(?=[^|;&]*\/issues\/\d+\/dependencies\/)(?=[^|;&]*(?:-X|--method)[\s=]*["']?(?:POST|DELETE)\b)/i;

const changedGithubIssue = ({ tool_name, tool_input }) =>
  tool_name === "Bash" &&
  [GITHUB_ISSUE_CHANGE, GITHUB_DEPENDENCY_CHANGE].some((pattern) => pattern.test(tool_input?.command ?? ""));

const changedBeadsIssue = ({ tool_name, tool_input }) =>
  tool_name === "Bash" && BEADS_ISSUE_CHANGE.test(tool_input?.command ?? "");

const changedLinearIssue = ({ tool_name }) => /^mcp__.*__save_issue$/.test(tool_name ?? "");

let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}

if (input && (changedGithubIssue(input) || changedBeadsIssue(input) || changedLinearIssue(input))) {
  try {
    execFileSync("issues", ["announce-change"], { stdio: "ignore" });
  } catch {
    // Without `issues`, no panel is told.
  }
}
