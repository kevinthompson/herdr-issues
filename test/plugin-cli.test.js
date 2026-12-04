import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { temporaryFolder } from "./support/repository.js";

const pluginFolder = fileURLToPath(new URL("../claude-plugin", import.meta.url));

test("the plugin's bundled CLI runs from a copy of the plugin folder alone", (t) => {
  const copiedPlugin = join(temporaryFolder(t), "plugin");
  cpSync(pluginFolder, copiedPlugin, { recursive: true });

  const result = spawnSync(join(copiedPlugin, "bin/issues"), ["--help"], { encoding: "utf8" });

  assert.equal(result.stderr, "");
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^Usage: issues <command>/);
});
