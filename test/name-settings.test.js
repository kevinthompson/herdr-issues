import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { defaults, stubHerdr } from "./support/herdr.js";
import { createRepository, temporaryFolder } from "./support/repository.js";
import { readPanelSettings, removeSettingsFiles, writePanelSettings, writeSettings } from "./support/settings.js";
import { forgetLookups } from "../core/lookups.js";
import { nameSettings, saveNameSetting } from "../mod/panel-settings.js";

const githubEntry = (extra = {}) => ({ tracker: "github", repo: "owner/name", ...extra });

beforeEach(() => {
  forgetLookups();
  removeSettingsFiles();
});

const repositoryNamed = (t, name) => createRepository(temporaryFolder(t), { name });

const nameOf = async (repository) => {
  forgetLookups();
  return (await nameSettings({ root: repository, on: null })).name;
};

test("a repository's name applies when set", async (t) => {
  const repository = repositoryNamed(t, "checkout");
  writeSettings({ repos: { [repository]: githubEntry() } });
  writePanelSettings({ repos: { [repository]: { name: "My App" } } });
  assert.deepEqual(await nameSettings({ root: repository, on: null }), {
    name: "My App",
    entry: "My App",
    defaultName: "name",
  });
});

test("a GitHub repository without a name uses its repo's name, without the owner", async (t) => {
  const repository = repositoryNamed(t, "checkout");
  writeSettings({ repos: { [repository]: githubEntry() } });
  assert.equal(await nameOf(repository), "name");
});

test("a blank name counts as unset", async (t) => {
  const repository = repositoryNamed(t, "checkout");
  writeSettings({ repos: { [repository]: githubEntry() } });
  writePanelSettings({ repos: { [repository]: { name: "  " } } });
  assert.deepEqual(await nameSettings({ root: repository, on: null }), {
    name: "name",
    entry: null,
    defaultName: "name",
  });
});

test("a GitHub repository without repo uses origin's repository's name", async (t) => {
  const repository = repositoryNamed(t, "checkout");
  writeSettings({ repos: { [repository]: { tracker: "github" } } });
  stubHerdr(t, {
    exec: async (command, args, options) =>
      command === "gh"
        ? { code: 0, stdout: "someone/from-origin\n", stderr: "" }
        : defaults.exec(command, args, options),
  });
  assert.equal(await nameOf(repository), "from-origin");
});

test("a repository not tracked in GitHub uses its main checkout's folder's name", async (t) => {
  const repository = repositoryNamed(t, "notes");
  writeSettings({ repos: { [repository]: { tracker: "beads" } } });
  assert.equal(await nameOf(repository), "notes");
});

test("a repository without an entry in either file uses its main checkout's folder's name", async (t) => {
  const repository = repositoryNamed(t, "plain");
  assert.equal(await nameOf(repository), "plain");
});

test("saving a name keeps the entry's other keys and every other repository's entry", async (t) => {
  const repository = repositoryNamed(t, "checkout");
  const entry = { close: "auto" },
    other = { name: "Other" };
  writePanelSettings({ pollSeconds: 30, repos: { "/elsewhere": other, [repository]: entry } });

  await saveNameSetting(repository, "  Saved  ");

  assert.deepEqual(readPanelSettings(), {
    pollSeconds: 30,
    repos: { "/elsewhere": other, [repository]: { ...entry, name: "Saved" } },
  });
  assert.equal(await nameOf(repository), "Saved");
});

test("saving an empty name removes the key", async (t) => {
  const repository = repositoryNamed(t, "checkout");
  writePanelSettings({ repos: { [repository]: { name: "Old", close: "off" } } });

  await saveNameSetting(repository, " ");

  assert.deepEqual(readPanelSettings().repos[repository], { close: "off" });
});

test("a name that isn't text is refused", async (t) => {
  const repository = repositoryNamed(t, "checkout");
  writePanelSettings({ repos: { [repository]: { name: 7 } } });
  await assert.rejects(nameSettings({ root: repository, on: null }), /has a name that isn't text/);
});
