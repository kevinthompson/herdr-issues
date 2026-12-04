import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { createRepository, temporaryFolder } from "./support/repository.js";
import { readPanelSettings, removeSettingsFiles, writePanelSettings } from "./support/settings.js";
import { forgetLookups } from "../core/lookups.js";
import { closeSettings, closeSources, panelSettingsPath, saveCloseSetting } from "../mod/panel-settings.js";

beforeEach(() => {
  forgetLookups();
  removeSettingsFiles();
});

const closeOf = async (repository) => {
  forgetLookups();
  return (await closeSettings({ root: repository, on: null })).close;
};

test("a repository without close asks", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  assert.equal(await closeOf(repository), "ask");
});

for (const close of ["ask", "auto", "off"]) {
  test(`a repository's close of ${close} applies`, async (t) => {
    const repository = createRepository(temporaryFolder(t));
    writePanelSettings({ repos: { [repository]: { close } } });
    assert.equal(await closeOf(repository), close);
  });
}

test("the entry's close wins over the top level's, which applies without it", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  writePanelSettings({ close: "auto", repos: { [repository]: { close: "off" } } });
  assert.equal(await closeOf(repository), "off");
  writePanelSettings({ close: "auto", repos: {} });
  assert.equal(await closeOf(repository), "auto");
});

test("a retired close of manual is read as ask, in the entry and at the top level", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  writePanelSettings({ close: "manual", repos: { [repository]: { close: "manual" } } });
  assert.equal(await closeOf(repository), "ask");
  assert.deepEqual(await closeSources({ root: repository, on: null }), { entry: "ask", topLevel: "ask" });
});

test("a close that isn't one of the choices is refused, naming the entry or the file", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  writePanelSettings({ repos: { [repository]: { close: "always" } } });
  await assert.rejects(closeOf(repository), new RegExp(`issues-panel.json's ${repository} needs a close of ask, auto`));
  writePanelSettings({ close: "always" });
  await assert.rejects(closeOf(repository), /issues-panel\.json needs a close of ask, auto/);
});

test("saving close keeps the entry's other keys and every other repository's entry", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  const entry = { name: "App", close: "manual" };
  const other = { close: "manual" };
  writePanelSettings({ pollSeconds: 30, repos: { "/elsewhere": other, [repository]: entry } });

  await saveCloseSetting(repository, "auto");

  assert.deepEqual(readPanelSettings(), {
    pollSeconds: 30,
    repos: { "/elsewhere": other, [repository]: { ...entry, close: "auto" } },
  });
  assert.equal(await closeOf(repository), "auto");
});

test("an invalid or retired close is not written", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  writePanelSettings({ repos: {} });
  const before = readFileSync(panelSettingsPath(), "utf8");

  for (const close of ["always", "manual"])
    await assert.rejects(saveCloseSetting(repository, close), /close must be one of ask, auto/);
  assert.equal(readFileSync(panelSettingsPath(), "utf8"), before);
});

test("saving close for a repository without an entry, or without the file, adds one", async (t) => {
  const repository = createRepository(temporaryFolder(t));

  await saveCloseSetting(repository, "auto");

  assert.deepEqual(readPanelSettings(), { repos: { [repository]: { close: "auto" } } });
});

test("a null close removes it, and the entry once it's empty, so the global value applies", async (t) => {
  const repository = createRepository(temporaryFolder(t));
  writePanelSettings({ close: "off", repos: { [repository]: { close: "auto" } } });

  await saveCloseSetting(repository, null);

  assert.deepEqual(readPanelSettings(), { close: "off", repos: {} });
  assert.equal(await closeOf(repository), "off");
});
