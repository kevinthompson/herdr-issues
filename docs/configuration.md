# Configuration

## Choosing a tracker

A repository with no entry in `issues.json` shows a setup view in the panel: choose **GitHub Issues**, **Linear** (then a team) or **Beads**, and the panel checks what that tracker needs, asks about approval (see [`approval`, `onApproval` and `waitForChecks`](#approval-onapproval-and-waitforchecks)), one question per page, then shows the choices to review and save. When a configured tracker can't load, the same view says what's wrong and how to fix it, with **Check again** and a way to choose a different tracker.

Once a repository has a tracker, the gear in the panel's header opens its settings. The **Settings** row under its header chooses the scope, as the **Label** row chooses the list's label: **Repository** edits the repository's settings, and **Global** edits the settings that apply to every repository without its own: `approval`, `onApproval`, `waitForChecks` and `pushAfterMerge` at the top level of `issues.json`, and [the panel's own settings](#the-panels-settings) `close`, `worktreeCommand`, `spaceName`, `pollSeconds` and `updateCheckHours`. Each form keeps its unsaved changes while the other is shown, and Save writes only the shown one.

For saved Linear views, a GitHub repository other than origin's, and the other `issues.json` options the panel doesn't offer, run this in a Claude Code session in the repository:

```
/issues:config
```

It asks which tracker to use, checks the credentials it needs, and saves the choice in `~/.config/issues/issues.json`, where the panel saves its choice too, keyed by the repository's main checkout so its worktrees share it. You can also name the tracker directly: `/issues:config linear <team key>` or `/issues:config github [owner/name]`.

## The `issues config` command

The skill saves every setting through `issues config`, which you can run yourself in any of the repository's checkouts. It validates each value as the panel does, keeps every other repository's settings, and refuses, changing nothing, a value `issues.json` doesn't take. `issues config --help` describes each command.

```sh
issues config show [--json]                 # each setting, and whether it's the repository's own, the top level's or the default
issues config tracker linear <team>         # or: github [<owner/name>], or: beads
issues config set <key> <value> [--all]     # approval, onApproval, waitForChecks, pushAfterMerge, worktreeSetup or worktreeFolder
issues config clear <key> [--all]
issues config views [--json]                # a Linear repository's saved views
issues config view add <name> <url>
issues config view remove <name>
```

`set` and `clear` change the repository's entry, which needs a tracker first; `--all` changes the top level instead, for every repository without its own value. `worktreeSetup` is set per repository only.

## Credentials

Each tracker needs:

- **Linear**: a personal API key, created in Linear under Settings → Account → Security & access ([linear.app/settings/account/security](https://linear.app/settings/account/security)). Choosing Linear in the panel's setup view without a key shows a field for it, with a link to that page: paste the key and choose **Save key**. The panel checks the key with Linear, saves it as `"apiKey"` in `~/.config/issues/linear.json`, readable only by you and keeping the file's other fields, and moves on to choosing the team. A repository whose key goes missing or stops working shows the same field. The panel never shows the key again once it's saved. An earlier version kept `linear.json` in `~/.config/herdr-app`; the first time the panel or the `issues` command reads the key and finds the file only there, it moves it to `~/.config/issues`, still readable only by you. A key an earlier version saved in the macOS Keychain moves to `linear.json` the same way, and the Keychain item goes away.

  To save the key yourself instead, add it to that file, `{ "apiKey": "lin_api_…" }`, or set `LINEAR_API_KEY` in your shell profile; the panel reads the variable from your login shell when Herdr was started from the Dock, and a key in the file takes precedence over it. If a dotfiles repository tracks `~/.config/issues/`, add `linear.json` to its `.gitignore` so it never commits the key.

  The Claude skills reach Linear through its MCP server instead, so add that to Claude Code as well, for every project:

  ```sh
  claude mcp add --transport http --scope user linear https://mcp.linear.app/mcp
  ```

  Then run `/mcp` in a Claude Code session, choose `linear` and sign in. A Linear connection on your Claude account at claude.ai works too.

- **GitHub**: a signed-in GitHub CLI (`gh auth login`).
- **Beads**: no credentials, but the `bd` CLI (`brew install beads`) and a database made with `bd init` in the repository's main checkout.

## The `issues.json` entry

`~/.config/issues/issues.json` holds one entry per repository under `repos`, keyed by the path of the repository's main checkout, with `~` for your home folder. The file holds no secrets; Linear's API key stays in `linear.json` beside it. An earlier version kept `issues.json` in `~/.config/herdr-app`; the first time the panel or the `issues` command reads the settings and finds the file only there, it moves it to `~/.config/issues`.

```json
{
  "repos": {
    "~/Code/web": { "tracker": "linear", "team": "WEB" },
    "~/Code/herdr-issues": { "tracker": "github" }
  }
}
```

The examples below show one entry each.

### `tracker`

`linear`, `github` or `beads`. A `linear` entry also needs `team`, the Linear team's key, and can list saved views as extra lists in [`views`](#views). A `github` entry can name a repository other than origin's in `repo`, as `owner/name`.

`beads` lists the issues in the repository's own [Beads](https://github.com/steveyegge/beads) database, which `bd init` makes in the main checkout's `.beads/` folder; every worktree shares it. Choose it in the panel's setup view or with `/issues:config`, which check that `bd` is installed and offer to make the database when the main checkout has none, keeping it out of git and starting its issue IDs with the initials of the checkout's folder name, such as `ae-` for `astro-escape`. Its entry names no team or repository:

```json
"~/Code/notes": { "tracker": "beads" }
```

Beads keeps its database out of git, so changing an issue's status, priority or body, or starting it, never makes a commit. Its statuses show as todo (`open` and `blocked`), in progress, backlog (`deferred`) and done (`closed`), plus in review (`in_review`) when the database adds that custom status with `bd config set status.custom "in_review:frozen"`, and its priorities P0 to P4 as Urgent, High, Medium, Low and None.

### `views`

A Linear repository's entry can list saved Linear views, which the panel offers in its list dropdown under the team's name, beside the team's triage queue and other issues. `views` maps each view's name, the label the dropdown shows, to the view's URL:

```json
"~/Code/web": {
  "tracker": "linear",
  "team": "WEB",
  "views": {
    "Checkout bugs": "https://linear.app/acme/view/checkout-bugs-a8875271fcf5"
  }
}
```

To find a view's URL, open the view in Linear, from **Views** in the sidebar or the team's views, and copy its link from the browser's address bar. The name doesn't have to match the view's name in Linear.

There are three ways to add one:

- **With the command**: run `issues config view add <name> <url>` in the repository. `issues config view remove <name>` removes a view, and `issues config views` lists them.
- **With Claude**: in a Claude Code session in the repository, run `/issues:config view <name> <url>`, or `/issues:config view <url>` to have Claude read the view's name from Linear, or ask in plain words, such as "add this Linear view to the issues panel: <url>". `/issues:config view clear <name>` removes a view, and `/issues:config views` lists them.
- **By hand**: add the name and URL to the entry's `views` in `~/.config/issues/issues.json`.

The panel watches `issues.json`, so it shows the change without a restart. Only Linear entries have views.

### `approval`, `onApproval` and `waitForChecks`

These settings say how an issue's branch is approved and reaches main. An issue is done once its branch is in main, whichever you choose.

- `approval`: `ask` (the default) has the session summarize its commits and changed files and wait for your approval before it merges or opens a pull request; `auto` goes straight on once the work is verified.
- `onApproval`: how the branch reaches main once approved. `merge` merges it into main on this computer; `pull-request` pushes it and opens a pull request. Without the setting, it's `pull-request` when the repository's origin is on GitHub, else `merge`.
- `waitForChecks`: with `onApproval: "pull-request"`, `true` keeps the session until the pull request's checks pass, fixing failures its branch caused; `false` (the default) hands off as soon as the pull request is open.
- `pushAfterMerge`: with `onApproval: "merge"`, `true` pushes main to the remote it tracks after each merge; `false` (the default) leaves main on this computer for you to push. When the push fails, the merge and the issue's done status stay, and the error says why main couldn't be pushed.

A branch pushed with an open pull request counts as safe to remove whenever `onApproval` is `pull-request`.

```json
"~/Code/herdr-issues": { "tracker": "github", "approval": "ask", "onApproval": "pull-request", "waitForChecks": true }
```

Each can also go at the top level of `issues.json`, for every repository; a repository's own value wins, and the default applies without either.

The retired `merge` and `complete` settings still work where these aren't set: `merge: "auto"` means `approval: "auto"` and `onApproval: "merge"`; `"review"` means `"ask"` and `"merge"`; `"pull-request"` means `onApproval: "pull-request"`, with `approval` at its default. `complete: "pull-request-passing"` means `waitForChecks: true`, and its other values `false`. Saving any of the new settings from the panel or `/issues:config` removes `merge` and `complete` there.

The panel's setup view asks for these when it sets up a repository's tracker, proposing the current values or the defaults, and its settings view asks about `waitForChecks` only for a pull request and `pushAfterMerge` only for a merge. To show, change or clear them later, run `/issues:config` in Claude, or [`issues config`](#the-issues-config-command) yourself. `issues setting approval`, `issues setting onApproval`, `issues setting waitForChecks` and `issues setting pushAfterMerge` print a repository's settings, with their defaults applied.

### `worktreeSetup`

`worktreeSetup` is a command to run in each new worktree, such as one that installs the branch's dependencies. `issues worktree` runs it once, in a worktree it has just created, before the panel opens the worktree's space; it doesn't run again when it reuses a worktree. The command runs through your login shell (`$SHELL -lc`), so it finds the tools on your profile's `PATH` even when the Herdr app starts it, and its output is printed to stderr. When it fails, `issues worktree` says which command failed, keeps the worktree so you can finish setting it up by hand, and exits with an error, so the panel opens no space. For example, a Node app:

```json
"~/Code/web": { "tracker": "linear", "team": "WEB", "worktreeSetup": "npm install" }
```

A repository whose own git hook already sets up new worktrees leaves `worktreeSetup` unset.

`issues worktree` copies nothing else into a new worktree. The command runs in the new worktree, and the main checkout is the first path `git worktree list` prints, so a script it runs can copy files git ignores from there, such as `.claude/settings.local.json`, or run `direnv allow`.

### `worktreeFolder`

`worktreeFolder` is the folder `issues worktree` puts new worktrees under, each at `<worktreeFolder>/<repository>/<branch>`, written with `~` for your home folder. Empty uses `~/.local/share/issues/worktrees`. Set it at the top level of `issues.json` for every repository, or in an entry for one repository, which overrides the top level's:

```json
{ "worktreeFolder": "~/worktrees" }
```

A branch that already has a worktree keeps using it wherever it is, so changing `worktreeFolder` moves no existing worktree. `issues setting worktreeFolder` prints the folder that applies.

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
