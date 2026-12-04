import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { setShared } from "../cli/herdr.js";
import { publishOpenIssue, publishScope } from "../mod/shared-context.js";
import { createRepository, temporaryFolder } from "./support/repository.js";

const contextFolder = join(homedir(), ".config/issues");
const scopeHook = fileURLToPath(new URL("../claude-plugin/hooks/issues-scope.mjs", import.meta.url));

const emptyContext = (t) => {
  rmSync(contextFolder, { recursive: true, force: true });
  t.after(() => rmSync(contextFolder, { recursive: true, force: true }));
};

test("a Claude session in the repository is told the scope and open issue the panel publishes", async (t) => {
  emptyContext(t);
  const folder = temporaryFolder(t);
  const repository = createRepository(folder);
  const tracker = { kind: "github", scopes: [{ id: "all", label: "All issues" }] };

  await publishScope(repository, /** @type {any} */ (tracker), "all");
  await publishOpenIssue(repository, /** @type {any} */ ({ id: "#7", title: "Fix it", url: "https://g/7" }));
  const { stdout } = spawnSync(scopeHook, {
    input: JSON.stringify({ session_id: "session-1", cwd: repository }),
    encoding: "utf8",
    env: { ...process.env, HC_TERMINAL_ID: "", TMPDIR: join(folder, "tmp") },
  });

  assert.match(stdout, /^The Herdr issues panel for this repository lists every open issue in Github\. /);
  assert.match(stdout, /\nThe Herdr issues panel has #7 open: "Fix it" \(https:\/\/g\/7\)\. /);
});

test("the CLI tells the panels an issue changed by touching the shared context's stamp", async (t) => {
  emptyContext(t);

  await setShared();

  assert.equal(existsSync(join(contextFolder, "changed")), true);
});
