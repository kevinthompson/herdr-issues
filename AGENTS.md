# Working in this repository

This repository holds the Herdr app's issues panel mod. It is a client of the `issues` CLI, which lives in [kevinthompson/issues-cli](https://github.com/kevinthompson/issues-cli) and which the mod bundles from a pinned release; the Claude Code plugin whose `issues:*` skills and hooks work the same issues from Claude sessions lives in [kevinthompson/claude-marketplace](https://github.com/kevinthompson/claude-marketplace). Changes to the trackers, issue rules, settings or the CLI's commands go to issues-cli, and changes to the skills and hooks to the marketplace.

## Layout

Each file opens with a comment saying what it does; read that before changing it. A change that adds a file describes it in that file's opening comment, not here, unless it adds a top-level folder.

- `mod/`: the Herdr mod, loaded as `issues`. `mod.json` declares it, `main.js` is the panel, and `keys.json` holds the key bindings `setup` merges into Herdr's. `jsconfig.json` is the committed type-check configuration; Herdr generates the git-ignored `gpui-kit.d.ts` here, and `npm run typecheck` runs the check. The mod reaches the issues-cli package's core only through `core.js`, a committed bundle of the package with the mod's Herdr host (`host.js`), typed by `core.d.ts`, and runs the CLI itself, for `issues worktree`, from `issues-cli.mjs`, a committed bundle of the package's command that it runs with `node`.
- `test/`: `npm test`'s tests; `test/support/` isolates them from the person's home folder and git configuration.
- `bootstrap`, `install`, `setup`, `uninstall` and `scripts/`: installing, updating and removing the mod, and building the mod's bundles.

## Installing for development

Run `./setup` from the main checkout; run from a linked worktree, it refuses and changes nothing, since it would point the mod at a folder that goes away when the worktree closes. It installs the mod, its key bindings and its layout, and removes an `issues` link or `herdr-issues` plugin marketplace an earlier setup made from this checkout. It needs `git`, `herdr-app` and `node` 22.15 or later, which runs the bundled CLI, and `gh` for repositories tracked in GitHub Issues; it stops before changing anything when a required command is missing or `node` is older, after offering, on a terminal, to install `node` with `devbox global add nodejs` or `brew install node`. Its opening comment lists what it installs.

Running it again is safe. A person who only uses the panel installs and updates with the README's `curl … | bash` command instead, whose checkout lives in `~/.local/share/herdr-issues`.

## How changes reach the running app

The mod runs from the main checkout's `mod/` folder through the link, so edits there take effect in the running app. Herdr watches its mods folder, but macOS reports a save under the folder a link points to, so `.claude/hooks/reload-mod.sh` touches the link after each Claude edit. Edits in a worktree don't reach the running app until they're merged into main. Changes git makes in the main checkout, such as a merge, pull or checkout, don't reload the mod, since the hook runs only after Claude's own edits: after one that changes `mod/`, run `touch -h ~/.config/herdr-app/mods/issues`.

## Updating issues-cli

`package.json` pins issues-cli to a release tag, `github:kevinthompson/issues-cli#v<version>`. To take a new release, change the tag there, run `npm install`, then `npm run build:mod-core` and `npm run build:mod-cli`, and commit the lockfile with both bundles.

## Checks before committing

- A commit runs `scripts/pre-commit`, which `npm install` and `./setup` install as the git hook through simple-git-hooks. It runs lint-staged (`lint-staged.config.js`) on the staged files: ESLint and Prettier on JavaScript, Prettier on JSON and Markdown, the type check once when any `mod/` JavaScript is staged, the mod's bundle checks when `mod/host.js`, either bundle or the lockfile is staged, and `scripts/check-shell` (`bash -n`, plus `shellcheck` when installed) on the shell scripts. A failing check refuses the commit. Herdr worktrees start without `node_modules/`, so the hook runs `npm ci` first.
- `npm run check` runs the format check, lint, type check, both bundle checks, tests and shell checks over the whole repository.
- `mod/core.js` and `mod/core.d.ts` are the mod's bundle of the issues-cli package's core, and `mod/issues-cli.mjs` its bundle of the package's command. Run `npm run build:mod-core` with any change to `mod/host.js`, and both builds after updating issues-cli or esbuild, and commit their output; the bundle checks refuse a commit whose bundles differ from a fresh build. Tests import the package's own modules in place of `mod/core.js`, so they don't need a rebuild to pass.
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

- Commits follow Conventional Commits. Mod changes have used the `issues` scope; recent commits name the narrower area instead, such as `worktree`, `setup` or `list`.
- Each commit is one vertical slice: it does one thing end to end, and the subjects read in order explain the change.
- Any choice the panel makes on the person's behalf, such as the command an issue space runs, is a setting with a default, in the panel's `issues-panel.json` or, when the CLI and the skills share it, in issues-cli's `issues.json`; nothing hard-codes one.
- Changes from contributors arrive as pull requests against `main`. How a finished branch is approved and merged is the person's own setting: run `issues setting approval` and `issues setting onApproval` in the repository before merging one or opening its pull request, and follow what they print each time rather than assuming it. `approval` `ask` asks the person to approve the work and `auto` goes straight on; `onApproval` `merge` then merges the branch into main locally, and `pull-request` opens a pull request.
- Call `approval`, `onApproval` and `waitForChecks` the approval settings. Never use "land", "lands" or "landing" in the mod or the docs: say a branch is approved, merged into main or has its pull request opened.
