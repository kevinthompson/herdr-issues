import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { removeSettingsFiles, writePanelSettings } from "./support/settings.js";
import { forgetLookups } from "../core/lookups.js";
import { updateSettings } from "../mod/panel-settings.js";

beforeEach(() => {
  forgetLookups();
  removeSettingsFiles();
});

test("the panel checks for its update every 6 hours without an updateCheckHours", async () => {
  assert.deepEqual(await updateSettings(), { updateCheckHours: 6 });
});

test("a top-level updateCheckHours sets the interval", async () => {
  writePanelSettings({ updateCheckHours: 24 });
  assert.deepEqual(await updateSettings(), { updateCheckHours: 24 });
});

test("a repository's updateCheckHours doesn't change the interval", async () => {
  writePanelSettings({ repos: { "/elsewhere": { updateCheckHours: 2 } } });
  assert.deepEqual(await updateSettings(), { updateCheckHours: 6 });
});

for (const hours of [0, 1.5, "6"]) {
  test(`an updateCheckHours of ${JSON.stringify(hours)} is refused, naming issues-panel.json and the allowed range`, async () => {
    writePanelSettings({ updateCheckHours: hours, repos: {} });
    await assert.rejects(
      updateSettings(),
      /issues-panel\.json needs an updateCheckHours that's a whole number of hours, 1 or more/,
    );
  });
}
