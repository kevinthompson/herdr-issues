---
name: config
description: Choose where a repository's issues are tracked (a Linear team, GitHub Issues or a local Beads database) and how its work is approved and reaches main (its approval, onApproval and waitForChecks settings, and whether main is pushed after a merge, its pushAfterMerge setting), with the `issues config` commands, which save the repository's settings for the issues panel and the other issues skills, and check the credentials that tracker needs, or set the command run in each new worktree or the folder new worktrees go under, or add, list and remove the saved Linear views the issues panel offers as lists. Use when asked to configure, set up or change a repository's issue tracker or how its work is merged, or given a Linear view's URL to add, for example "/issues:config", "track this repo's issues in Linear", "set up issues for this repo", "merge this repo's work without pull requests", "don't ask before merging", "show this repo's approval setting", "add this Linear view <url>" or "add this Linear view to the issues panel: <url>".
argument-hint: [linear <team key> | github [owner/name] | beads | view [<name>] <url> | view clear <name> | views | approval <ask|auto> [--all] | onApproval <merge|pull-request> [--all] | waitForChecks <true|false> [--all] | pushAfterMerge <true|false> [--all] | clear <approval|onApproval|waitForChecks|pushAfterMerge|worktreeSetup|worktreeFolder> [--all] | worktreeSetup [<command> | clear] | worktreeFolder [<folder> | clear] [--all] | show]
---

Set where the current repository's issues live and how its work is approved and reaches main, from `$ARGUMENTS` or by asking, and make sure this machine can reach that tracker.

**Change settings only with `issues config`.** Run every command in the repository's checkout. Never read or write `~/.config/issues/issues.json` yourself: the commands validate each value as the panel does, keep every other repository's settings, and refuse, changing nothing, what the file doesn't take. When one refuses, show what it printed and change nothing else. `issues config --help` lists the commands:

- `issues config show [--json]`: every setting, with where it comes from: the repository's own entry, the top level (every repository's) or the default;
- `issues config tracker linear <team>`, `issues config tracker github [<owner/name>]`, `issues config tracker beads`: the tracker, keeping the repository's other settings;
- `issues config set <key> <value> [--all]` and `issues config clear <key> [--all]`: one setting, in the repository's entry or, with `--all`, at the top level for every repository without its own;
- `issues config views [--json]`, `issues config view add <name> <url>` and `issues config view remove <name>`: a Linear repository's saved views.

Every worktree shares its repository's settings, and nothing is written to the repository. Linear's API key lives apart from them, in `~/.config/issues/linear.json` or the `LINEAR_API_KEY` environment variable.

The settings, which `set` and `clear` take by these names:

- `views`: saved Linear views the panel offers as lists beside the team's, each a name, the label the panel's list dropdown shows, and the view's URL (`https://linear.app/<workspace>/view/<slug>-<id>`). Only a Linear repository has them.
- The tracker's `repo`: without one, GitHub issues come from origin's repository.
- `worktreeSetup`: a shell command that `issues worktree` runs once in each new worktree it creates, through the person's login shell, before the panel opens its space, such as `npm install`. When it fails, the worktree is kept and the panel opens no space. A repository whose own git hook sets up new worktrees leaves it unset. `issues worktree` copies nothing else into a new worktree; the command can copy git-ignored files such as `.claude/settings.local.json` from the main checkout, the first path `git worktree list` prints, or run `direnv allow`. It's set per repository only.
- `worktreeFolder`: the folder `issues worktree` puts new worktrees under, each at `<worktreeFolder>/<repository>/<branch>`. Without it, `~/.local/share/issues/worktrees`. A branch's existing worktree is reused wherever it is, so changing it moves nothing.
- `approval`, `onApproval`, `waitForChecks` and `pushAfterMerge` say how an issue's branch is approved and reaches main. Explain them in these words when you ask about them or show them:
  - `approval`: whether the session asks the person to approve the work.
    - `ask` (the default): the session summarizes its commits and changed files and waits for the person's approval before it merges or opens a pull request.
    - `auto`: the session merges or opens a pull request as soon as its work is verified.
  - `onApproval`: how the branch reaches main once approved.
    - `merge`: the branch merges into main on this computer.
    - `pull-request`: the session pushes the branch and opens a pull request. A branch pushed with an open pull request counts as safe to remove.
    - Without it, `pull-request` when origin is on GitHub, else `merge`.
  - `waitForChecks`: `true` or `false` (the default). With `onApproval` `pull-request`, whether the session stays until the pull request's checks pass before it hands off. It has no effect with `merge`.
  - `pushAfterMerge`: `true` or `false` (the default). With `onApproval` `merge`, whether merging the branch then pushes main to the remote it tracks. When the push fails, the merge and the issue's done status stay. It has no effect with `pull-request`, which already pushes the branch.

A repository's own value wins, then the top level's, then the default. The retired `merge` and `complete` settings still apply where the approval settings aren't set; `show` prints what they mean, and `set` and `clear` replace them with the settings they mean.

The settings only the issues panel uses are set in the panel's settings view, never here: the command each new issue space runs, the names of issue spaces and of the main checkout's space, whether the panel closes finished issues' worktrees, and how often it polls and checks for updates. When the person asks to change one, tell them to open the gear in the panel's header.

1. **Read the current state.** In the repository's checkout, run `issues config show` and `git remote get-url origin`, and `issues tracker --json` for the tracker's name. Say what the repository uses today: its tracker with its team or repository (or that it has none), its approval settings, its worktree setup command, the folder new worktrees go under and, for Linear, its views, each name with its URL, saying for each setting whether it's the repository's own, the top level's or the default. For `show` and `views`, stop here.
2. **Choose what to change.**
   - `view [<name>] <url>`, `view clear <name>`, or a request to add or remove a saved Linear view, such as a Linear view URL given with no other request: go to step 7.
   - `approval <value>`, `onApproval <value>`, `waitForChecks <value>`, `pushAfterMerge <value>`, `worktreeFolder <folder>`, `worktreeFolder clear` or `clear <key>`, or a request to change one of them: go to step 5. They go in the repository's entry, or at the top level with `--all` or when the person says so. `worktreeFolder` alone shows it, as step 1 does.
   - A request to change one of the panel's own settings: change nothing, and say it's set in the panel's settings view.
   - When the person only asks about `worktreeSetup`, keep the current tracker and go to step 6.
   - Otherwise choose the tracker. Use the arguments when they name one. Otherwise ask with AskUserQuestion, offering the tracker the repository already uses first, marked Recommended:
     - **Linear**: a Linear team. Load `list_teams` with ToolSearch (prefixed `mcp__linear__` or `mcp__claude_ai_Linear__`) and offer the teams, with the current team first. Ask whether to add any saved views, and take their URLs from the person.
     - **GitHub**: the repository's GitHub Issues. Offer origin's repository (`gh repo view --json nameWithOwner,hasIssuesEnabled`) and leave the repository out of the command when it's that one; if issues are disabled there, say so.
     - **Beads**: a local [Beads](https://github.com/steveyegge/beads) database in the main checkout's `.beads/` folder, shared by every worktree and kept out of git.
3. **Check the credentials** of the chosen tracker by following `auth.md` beside this skill. Never print a secret, and never ask for one in chat. Then save the tracker with `issues config tracker …`.
4. **Choose approval.** When the repository had no tracker, or the person asked to set up its tracker, ask about approval with one AskUserQuestion call: "How is work approved?", offering `ask` as "Ask me" and `auto` as "Automatically", and "When work is approved...", offering `merge` and `pull-request`, each in plain labels with the explanations above and the current value from step 1 first, marked Recommended. When they choose `pull-request`, ask whether to wait for the pull request's checks the same way, with the current `waitForChecks` marked Recommended; when they choose `merge`, ask whether to push main after merging the same way, with the current `pushAfterMerge` marked Recommended. Save each answer with `issues config set <key> <value>`, and clear the one not asked about with `issues config clear <key>`. When the repository already had a tracker and the person only changed it, keep its approval settings without asking.
5. **Change one setting** with `issues config set <key> <value>` or `issues config clear <key>`, adding `--all` for the top level. A repository's own setting needs its tracker chosen first; when it has none, set it at the top level or set up its tracker first.
   - When the `onApproval` that applies is `merge`, say `waitForChecks` has no effect until it's `pull-request`; when it is `pull-request`, say `pushAfterMerge` has no effect until it's `merge`.
   - For `worktreeFolder`, say that existing worktrees stay where they are.
6. **Set the worktree setup command** when the person asks to set, show or clear it, with or without changing the tracker. Show the current one from step 1, or say it has none. Set it with `issues config set worktreeSetup '<command>'`, quoting the command for the shell, or clear it with `issues config clear worktreeSetup`. Explain that the command runs once in each new worktree `issues worktree` creates, and that a failure keeps the worktree and the panel opens no space for it.
7. **Add or remove a saved view** when step 2 sent you here. `issues config view` refuses a repository whose tracker isn't Linear and a URL that isn't a Linear view's; when it does, say why: saved views are Linear's, and a view's link is copied from the browser's address bar after opening the view in Linear, from **Views** in the sidebar or the team's views.
   - Without a name, name the view yourself. Load Linear's MCP tools with ToolSearch (prefixed `mcp__linear__` or `mcp__claude_ai_Linear__`) and, when one reads a saved view, read the view by the ID that ends its URL (`…/view/checkout-bugs-a8875271fcf5` is `a8875271fcf5`) and use its name. Otherwise, or when that fails, ask for the name with AskUserQuestion, offering the URL's slug as words (`Checkout bugs`) first, marked Recommended.
   - `view <name> <url>` runs `issues config view add '<name>' '<url>'`, which replaces a view with the same name and renames one with the same URL.
   - `view clear <name>` runs `issues config view remove '<name>'`, which lists the views there are when none has that name.
   - Say that the panel picks the change up without a restart, and that the view appears in its list dropdown under the team's name.
8. **Report** the settings the repository now uses, from `issues config show`, and anything the person still has to do, such as saving an API key. The issues panel picks the change up on its next refresh.
