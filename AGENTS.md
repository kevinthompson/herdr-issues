# Working in this repository

This repository holds two things that ship together: the Herdr app's issues panel mod, and the Claude Code plugin whose `issues:*` skills and hooks work the same issues from Claude sessions.

## Layout

Each file opens with a comment saying what it does; read that before changing it. A change that adds a file or a command describes it in that file's opening comment (or `USAGE` in `cli/main.js`), not here, unless it adds a top-level folder.

- `mod/`: the Herdr mod, loaded as `issues`. `mod.json` declares it, `main.js` is the panel, and `keys.json` holds the key bindings `setup` merges into Herdr's. `jsconfig.json` is the committed type-check configuration; Herdr generates the git-ignored `gpui-kit.d.ts` here, and `npm run typecheck` runs the check. The mod reaches `core/` only through `core.js`, a committed bundle of `core/` with the mod's Herdr host (`host.js`), typed by `core.d.ts`; `npm run build:mod-core` rebuilds both.
- `core/`: the issues tools' Herdr-free modules, which the CLI runs and the mod bundles: the trackers, issue rules, merging, worktrees and the context the tools share. They never import `herdr` or anything under `mod/`; what they need from their environment, running commands (on another machine with `on`), text files and the home folder, comes from the host `host.js` defines, which each runner provides with `setHost`. `index.js` exports everything the mod's bundle offers, and `jsconfig.json` is its own type-check configuration.
- `core/trackers/`: the backends for Linear, GitHub Issues and Beads, all returning the shapes `index.js` documents; `setting.js` reads each repository's entry in `~/.config/issues/issues.json`.
- `bin/issues` and `cli/`: the `issues` CLI, which runs `core/` in Node on the host `cli/node-host.js` provides. `issues --help` lists its commands.
- `test/`: `npm test`'s tests; `test/support/` isolates them from the person's home folder, git configuration and Keychain.
- `claude-plugin/`: the `issues` Claude Code plugin, with its skills and hooks. It's published through the `kevinthompson` marketplace in the separate [kevinthompson/claude-marketplace](https://github.com/kevinthompson/claude-marketplace) repository, whose entry points at this folder on `main`.
- `bootstrap`, `install`, `setup`, `uninstall` and `scripts/`: installing, updating and removing the mod and plugin, and building the demo projects.

## Installing for development

Run `./setup` from the main checkout; run from a linked worktree, it refuses and changes nothing, since it would point the mod, the CLI and the plugin at a folder that goes away when the worktree closes. It always installs the `issues` CLI and, with `claude`, the plugin; Herdr is optional, and without `herdr-app` it skips the mod, its key bindings and its layout with a warning. It needs `git` and `node` 22.15 or later, the oldest `bin/issues` runs on, `claude` for the plugin, which it skips with a warning without it, and `gh` for repositories tracked in GitHub Issues; it stops before changing anything when a required command is missing or `node` is older, after offering, on a terminal, to install `node` with `devbox global add nodejs` or `brew install node`. Its opening comment lists what it installs.

Running it again is safe, and is how plugin changes are installed. A person who only uses the panel installs and updates with the README's `curl … | bash` command instead, whose checkout lives in `~/.local/share/herdr-issues`.

## How changes reach the running app and Claude Code

- **The mod** runs from the main checkout's `mod/` folder through the link, so edits there take effect in the running app. Herdr watches its mods folder, but macOS reports a save under the folder a link points to, so `.claude/hooks/reload-mod.sh` touches the link after each Claude edit. Edits in a worktree don't reach the running app until they're merged into main. Changes git makes in the main checkout, such as a merge, pull or checkout, don't reload the mod, since the hook runs only after Claude's own edits: after one that changes `mod/`, run `touch -h ~/.config/herdr-app/mods/issues`.
- **The plugin** is installed into Claude Code's plugin cache from `main` on GitHub, so edits to `claude-plugin/` reach sessions only after they're pushed to `main` and the plugin is updated. Bump `version` in `claude-plugin/.claude-plugin/plugin.json` with any change to the skills or hooks that installed sessions should get (minor for new behavior, patch for fixes), then, once it is pushed, run `./setup` and start a new Claude Code session.

## Checks before committing

- A commit runs `scripts/pre-commit`, which `npm install` and `./setup` install as the git hook through simple-git-hooks. It runs lint-staged (`lint-staged.config.js`) on the staged files: ESLint and Prettier on JavaScript, Prettier on JSON and Markdown, the type check once when any `core/` or `mod/` JavaScript is staged, the plugin's CLI bundle check when `bin/issues`, `cli/`, `core/` or that bundle is staged, the mod's bundle check when `core/`, `mod/host.js` or that bundle is staged, and `scripts/check-shell` (`bash -n`, plus `shellcheck` when installed) on the shell scripts. A failing check refuses the commit. Herdr worktrees start without `node_modules/`, so the hook runs `npm ci` first.
- `npm run check` runs the format check, lint, type check, both bundle checks, tests and shell checks over the whole repository.
- `claude-plugin/bin/issues` is the CLI bundled into one file, which the plugin puts on the PATH of Claude sessions that don't have setup's `issues`. Run `npm run build:plugin-cli` and commit its output with any change to `bin/issues`, `cli/` or `core/`, and after updating esbuild; the bundle check refuses a commit whose bundle differs from a fresh build.
- `mod/core.js` and `mod/core.d.ts` are the mod's bundle of `core/`. Run `npm run build:mod-core` and commit them with any change to `core/` or `mod/host.js`, and after updating esbuild; the mod's bundle check refuses a commit whose bundle differs from a fresh build. Tests import `core/`'s own modules in place of the bundle, so they don't need a rebuild to pass.
- `herdr-app check ~/.config/herdr-app/mods/issues` loads the installed mod once and reports what is wrong. In a worktree, check the worktree's mod folder: `herdr-app check "$PWD/mod"`.

## Verifying a UI change

`herdr-app check` proves the mod loads, not that it looks right. Don't verify a change with screenshots unless the person asks for them, even when an issue lists `herdr-app shot`: the running window is the one they work in. When they do, save a frame with `herdr-app shot <file>.png` (the path must end in `.png`) with the change loaded in the running window. `herdr-app status` reports the layout and any mod errors, and `herdr-app --skill` explains driving the window: inspecting spaces and running its commands.

## UI design guidance

Forms in the panel, such as the settings view, follow these conventions; `mod/settings-form.js` implements them.

- **Page.** The header bar already names the view, so the row beneath it holds only Back on the left and any scope control on the right, without repeating a title.
- **Sections.** Group related fields into sections. A section's heading is small (11px), bold, muted and in capitals, set above its group rather than inside it, and the space between sections is larger than the space inside one. Each section's fields sit in one card with a 1px border and rounded corners and a 1px divider between fields.
- **Background.** The panel is the theme's `canvas`, the color it names for behind cards, and a card is its `surface` (`cardFill` in `mod/colors.js`). A chip on a card sits a few percent from the card's color toward its text color, mixed with `mixColors` so it works in light and dark themes. Use the theme's colors and mixes of them, never fixed hex values.
- **Rows.** Each field is a row of two columns: its label and description on the left, taking the remaining width, and its control on the right, in a column no wider than 280px, aligned to the top of the row. Every row in a card uses the same padding, so labels and controls line up down the card.
- **Labels.** A label is a short noun phrase in sentence case, semibold at 14px, such as "Approve work" or "Setup command"; it names the setting and doesn't ask a question. The section supplies shared context, so a label doesn't repeat it: "Poll interval" under Panel, not "Panel poll interval". Guided flows such as setup may still ask questions.
- **Descriptions.** Beneath the label, a muted 12px description of one or two short sentences says what the setting does, then what leaving it empty or on its default does, in the form "Empty uses …". It doesn't restate the label, the choices or the control's placeholder.
- **Controls.** Selects and single-line text fields fill the control column at the same height; a field's placeholder shows what applies when it's empty. A multi-line field spans the whole row beneath its label instead. A validation problem shows in red beneath its control.
- **Dependent fields.** A field that applies only after another's choice follows it in the same card, aligned with the other rows rather than indented, with the condition in small muted text above its label, such as "After merging", on the panel's own color so it reads as set into the card. It's hidden while the condition doesn't hold.
- **Placeholders a field understands,** such as `<issueId>`, are listed beneath its description as small monospace chips, each with what it stands for, rather than explained in a sentence.

## Issues

This repository's own issues are tracked in GitHub Issues at `kevinthompson/herdr-issues`, so its entry in `~/.config/issues/issues.json` sets `"tracker": "github"`. Work them with the `issues:*` skills, for example `/issues:work #2`; an issue's branch is `<number>-<title as a slug>`.

## Conventions

- Commits follow Conventional Commits. Mod and skill changes have used the `issues` scope; recent commits name the narrower area instead, such as `skills`, `worktree`, `github` or `list`.
- Each commit is one vertical slice: it does one thing end to end, and the subjects read in order explain the change.
- Any model or effort the mod or its skills choose is an `issues.json` setting with a default, checked in `mod/trackers/setting.js` and read with `issues setting <key>`; nothing hard-codes one.
- Changes from contributors arrive as pull requests against `main`. How a finished branch is approved and merged is the person's own setting: run `issues setting approval` and `issues setting onApproval` in the repository before merging one or opening its pull request, and follow what they print each time rather than assuming it. `approval` `ask` asks the person to approve the work and `auto` goes straight on; `onApproval` `merge` then merges the branch into main locally, and `pull-request` opens a pull request.
- Call `approval`, `onApproval` and `waitForChecks` the approval settings. Never use "land", "lands" or "landing" in the mod, the CLI, the skills or the docs: say a branch is approved, merged into main or has its pull request opened.
