# Herdr Issues

https://github.com/user-attachments/assets/f4b5b476-f7ec-4f8a-888d-986df11839e8

An Issues panel for the Herdr desktop app. The panel lists the issues of the repository in the focused pane, from Linear, GitHub Issues or a local Beads database, and opens each in its own worktree. It is a client of the [issues CLI](https://github.com/kevinthompson/issues-cli), which it bundles, and works the same issues as the CLI and the Claude Code plugin in the [kevinthompson/claude-marketplace](https://github.com/kevinthompson/claude-marketplace) marketplace, whose `issues:*` skills write, refine and work them.

## How it works with Claude

1. **Write the issues.** The plugin's `/issues:plan` turns an idea, a brief or a full spec into a series of issues by interviewing you, and `/issues:create` writes issues for work that is already settled. `/issues:triage` rewrites existing issues until each is a self-contained hand-off.
2. **See them in the panel.** The panel lists the new issues, grouped by status, where you can read them, edit them and change their status and priority.
3. **Start one.** **Start** opens the issue's branch in a new worktree, shown as a Herdr space nested under the repository's space, running the [`worktreeCommand`](docs/configuration.md#worktreecommand) you set, such as an agent given the issue, or a shell without one.
4. **Claude works it.** `/issues:work` catches up on any work already on the branch, marks the issue in progress, does the work and verifies it.
5. **Merge it or open its pull request.** As the repository's [approval settings](docs/configuration.md#approval-onapproval-and-waitforchecks) say, the session asks you to approve the work or goes straight on, then merges the branch into main or opens its pull request.

Claude sessions in Herdr know which issues the panel lists and which one is open, so "the issues" and "this issue" mean what you see.

## Install

You need `git`, Node.js 22.15 or later and [Herdr](https://herdr.dev/), opened at least once. [Installation](docs/installation.md#requirements) lists what each tracker needs.

```sh
curl -fsSL https://raw.githubusercontent.com/kevinthompson/herdr-issues/main/bootstrap | bash
```

Run the same command again to update. In Herdr, **Cmd-Shift-I** collapses or expands the Issues panel, and **Cmd-R** refreshes its list while it's focused.

The install adds only the panel. To work issues from Claude Code, install the plugin, which bundles the `issues` command:

```sh
claude plugin marketplace add kevinthompson/claude-marketplace
claude plugin install issues@kevinthompson
```

To run `issues` yourself, install it from [kevinthompson/issues-cli](https://github.com/kevinthompson/issues-cli).

## Configure

A repository with no tracker shows a setup view in the panel: choose **GitHub Issues**, **Linear** or **Beads**, and how work gets into main. The panel checks what that tracker needs and says how to fix anything missing. Once it's set up, the gear in the panel's header opens its settings, for the focused repository or for all of them. The CLI's `issues config` and the plugin's `/issues:config` cover the options the panel doesn't offer.

The panel finds a Linear API key in `~/.config/issues/linear.json`, where its setup view saves it, or else in the `LINEAR_API_KEY` environment variable. If your dotfiles repository tracks `~/.config/issues/`, add `linear.json` to its `.gitignore` so you never commit the key.

## Remove

```sh
~/.local/share/herdr-issues/uninstall
```

It asks before removing the panel from your layouts and deleting the panel's own settings. It leaves the issues CLI's settings and Linear API key in `~/.config/issues/`.

## Further reading

- [Installation](docs/installation.md): requirements, what the install command changes, updating, checking the mod loads and removing it.
- [Configuration](docs/configuration.md): choosing a tracker, credentials, what the panel does with the CLI's settings, and the panel's own settings.
- [Using the panel](docs/using-the-panel.md): scopes and labels, an issue's detail view, starting work and removing a worktree.
- [Contributing](CONTRIBUTING.md): setting up for development, and checking and committing a change.

## License

[MIT](LICENSE)
