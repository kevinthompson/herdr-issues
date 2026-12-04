# Configuration

## Choosing a tracker

A repository with no entry in `issues.json` shows a setup view in the panel: choose **GitHub Issues**, **Linear** (then a team) or **Beads**, and the panel checks what that tracker needs, asks about approval (see [`approval`, `onApproval` and `waitForChecks`](#approval-onapproval-and-waitforchecks)), one question per page, then shows the choices to review and save. When a configured tracker can't load, the same view says what's wrong and how to fix it, with **Check again** and a way to choose a different tracker.

Once a repository has a tracker, the gear in the panel's header opens its settings. The **Settings** row under its header chooses the scope, as the **Label** row chooses the list's label: **Repository** edits the repository's settings, and **Global** edits the settings that apply to every repository without its own: `approval`, `onApproval`, `waitForChecks` and `pushAfterMerge` at the top level of `issues.json`, and [the panel's own settings](#the-panels-settings) `close`, `worktreeCommand`, `spaceName`, `pollSeconds` and `updateCheckHours`. Each form keeps its unsaved changes while the other is shown, and Save writes only the shown one.

The panel saves the tracker and approval settings in `~/.config/issues/issues.json`, the settings file of the [issues CLI](https://github.com/kevinthompson/issues-cli), which the panel bundles and shares with the CLI and the Claude plugin. For saved Linear views, a GitHub repository other than origin's, and the other `issues.json` settings the panel doesn't offer, use the CLI's [`issues config`](https://github.com/kevinthompson/issues-cli#the-issues-config-command) command, or `/issues:config` from the [Claude plugin](https://github.com/kevinthompson/claude-marketplace).

## Credentials

Each tracker needs:

- **Linear**: a personal API key, created in Linear under Settings → Account → Security & access ([linear.app/settings/account/security](https://linear.app/settings/account/security)). Choosing Linear in the panel's setup view without a key shows a field for it, with a link to that page: paste the key and choose **Save key**. The panel checks the key with Linear, saves it as `"apiKey"` in `~/.config/issues/linear.json`, readable only by you and keeping the file's other fields, and moves on to choosing the team. A repository whose key goes missing or stops working shows the same field. The panel never shows the key again once it's saved.

  To save the key yourself instead, add it to that file, `{ "apiKey": "lin_api_…" }`, or set `LINEAR_API_KEY` in your shell profile; the panel reads the variable from your login shell when Herdr was started from the Dock, and a key in the file takes precedence over it. If a dotfiles repository tracks `~/.config/issues/`, add `linear.json` to its `.gitignore` so it never commits the key.

- **GitHub**: a signed-in GitHub CLI (`gh auth login`).
- **Beads**: no credentials, but the `bd` CLI (`brew install beads`) and a database made with `bd init` in the repository's main checkout.

## The issues CLI's settings

`~/.config/issues/issues.json` holds one entry per repository, keyed by its main checkout, and belongs to the issues CLI, whose [Configuration](https://github.com/kevinthompson/issues-cli#configuration) section describes every setting. The panel watches the file, so it shows a change without a restart. This section says what the panel does with each.

### `tracker`

The panel lists the issues of the tracker the entry names: a Linear team, GitHub Issues or a local Beads database. Choosing Beads in the setup view checks that `bd` is installed and offers to make the database when the main checkout has none, keeping it out of git and starting its issue IDs with the initials of the checkout's folder name, such as `ae-` for `astro-escape`.

### `views`

A Linear entry's saved views appear in the panel's list dropdown under the team's name, beside the team's triage queue and other issues, labeled with each view's name in `views`. Add one with `issues config view add <name> <url>`, with `/issues:config view <url>` in Claude, or by hand.

### `approval`, `onApproval` and `waitForChecks`

These settings say how an issue's branch is approved and reaches main, and with them whether an issue's work is finished. The panel's setup view asks for them when it sets up a repository's tracker, proposing the current values or the defaults, and its settings view asks about `waitForChecks` only for a pull request and `pushAfterMerge` only for a merge. A branch pushed with an open pull request counts as safe to remove whenever `onApproval` is `pull-request`.

### `worktreeSetup` and `worktreeFolder`

Start and Continue open an issue's worktree with the copy of `issues worktree` the panel bundles, so a new worktree goes under `worktreeFolder` and runs `worktreeSetup` before the panel opens its space. When `worktreeSetup` fails, the worktree stays for you to finish setting up by hand, and the panel opens no space and shows the error.

## The panel's settings

The settings only the panel uses live in its own file, `~/.config/herdr-app/issues-panel.json`, which the `issues` command and the Claude skills never read. Set them in the panel's settings view, or by hand. Like `issues.json`, the file keys each repository's entry by the path of its main checkout, with `~` for your home folder, and its top level applies to every repository without its own value; an entry needs no tracker:

```json
{
  "close": "auto",
  "repos": {
    "~/Code/herdr-issues": { "name": "Issues", "spaceName": "<repo><issueId>" }
  }
}
```

An earlier version kept these settings in `issues.json`. The first time the panel reads its settings and finds any there, it moves them into `issues-panel.json`, keeping any value already set there, and removes them from `issues.json`. Until then the `issues` command ignores them.

The panel watches `issues-panel.json`, so it shows a change without a restart.

### `close`

What the issues panel does about an issue's worktree space once its work is finished: no agent in the space is working or waiting on you, and the issue is done or, when approved work opens pull requests, its branch is pushed with an open pull request whose checks pass when `waitForChecks` is true.

- `ask` (the default): the issue's view offers **Close**.
- `auto`: the panel closes the space and removes its worktree when every removal check passes, and otherwise offers **Close**. A canceled issue's view always offers **Close**.
- `off`: the panel neither closes the space nor offers to.

The retired `manual` value still loads and works as `ask`. A `close` at the top level applies to every repository without its own.

```json
"~/Code/herdr-issues": { "close": "auto" }
```

### `name`

The name of the space the panel's Start and Continue and the worktree dialog open on the repository's main checkout, which Herdr's sidebar nests the issue spaces under. Without it, or when it's blank, the space is named after the repository without its owner. It goes in a repository's entry only.

```json
"~/Code/web": { "name": "Web app" }
```

### `spaceName`

An issue's worktree space is named after the issue's ID, such as `#41` or `CAL-2449`. A `spaceName` template names a repository's issue spaces differently. It takes two placeholders: `<issueId>`, the issue's ID, and `<repo>`, the repository's name without its owner (the GitHub repository's name for GitHub Issues, else the main checkout's folder name). For example, this names issue #41's space `herdr-issues#41`, which tells it apart from other GitHub repositories' `#41`:

```json
"~/Code/herdr-issues": { "spaceName": "<repo><issueId>" }
```

A `spaceName` at the top level names the issue spaces of every repository without its own.

### `worktreeCommand`

`worktreeCommand` is an interactive command that each new issue space runs in its tab, such as an agent given the issue. The panel's Start and Continue run it in the space they open; `issues worktree` only creates or finds the worktree and opens no space. `<issueId>` stands for the issue's ID; quote it, as in `"<issueId>"`, since an ID such as `#41` would otherwise start a shell comment. The command runs through your login shell, so it finds the tools on your profile's `PATH`, and the tab carries on as a shell once it exits. Without it, the space opens a shell. Set it at the top level for every repository, or in an entry for one repository, which overrides the top level's. For example, a Claude session working each issue:

```json
{ "worktreeCommand": "claude \"/issues:work <issueId>\"" }
```

The command chooses the agent's own options, such as a Claude session's model, effort and appended system prompt, which replace the retired `workModel`, `workEffort` and `workPrompt` settings:

```json
{
  "worktreeCommand": "claude --model sonnet --effort high --append-system-prompt \"Run npm test before each commit.\" \"/issues:work <issueId>\""
}
```

The settings view's **Issue space command**, under Worktrees, sets it too.

### `pollSeconds`

How often the panel asks the tracker for its list of issues, in whole seconds, 10 or more; without it, every 60 seconds. Set it at the top level for every repository, or in an entry for one repository, which overrides the top level's:

```json
{
  "pollSeconds": 120,
  "repos": {
    "~/Code/herdr-issues": { "pollSeconds": 30 }
  }
}
```

### `updateCheckHours`

How often the panel checks the checkout it runs from for an update, in whole hours, 1 or more; without it, every 6 hours. When `origin/main` has commits the checkout lacks and the checkout's `./install` would succeed, the panel's footer offers an **Update** button that runs it. It goes at the top level only:

```json
{ "updateCheckHours": 24 }
```
