# Contributing

This repository holds the Herdr app's Issues panel mod. The `issues` CLI it bundles lives in [kevinthompson/issues-cli](https://github.com/kevinthompson/issues-cli), and the Claude Code plugin with the `issues:*` skills in [kevinthompson/claude-marketplace](https://github.com/kevinthompson/claude-marketplace); changes to them go to those repositories. [AGENTS.md](AGENTS.md) describes how this one is laid out and has the full detail behind each step below.

## Setting up for development

Clone the repository and run `./setup` from its main checkout. It needs `herdr-app`, `git` and `node` 22.15 or later, and `gh` for repositories tracked in GitHub Issues. It links the checkout's `mod/` folder into Herdr's mods folder, merges the mod's key bindings and offers to add the panel to a layout. Run from a linked worktree, it refuses and changes nothing.

Running `./setup` again is safe. See [Installing for development](AGENTS.md#installing-for-development).

## How changes reach the running app

The mod runs from the main checkout's `mod/` folder, so edits there take effect in the running app. Edits in a worktree reach it only once they're merged into main. See [How changes reach the running app](AGENTS.md#how-changes-reach-the-running-app).

## Checks before committing

```sh
npm run check
herdr-app check ~/.config/herdr-app/mods/issues   # in a worktree: herdr-app check "$PWD/mod"
```

See [Checks before committing](AGENTS.md#checks-before-committing).

## Commit conventions

Commits follow [Conventional Commits](https://www.conventionalcommits.org), and each commit is one vertical slice: it does one thing end to end, so the subjects read in order explain the change. See [Conventions](AGENTS.md#conventions).

## Pull requests

Open a pull request against `main` from a branch of your fork. Say what the change does and why, how you checked it, and, for a change to the panel, include before-and-after screenshots.
