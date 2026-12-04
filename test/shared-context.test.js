import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { publishOpenIssue, publishScope } from "../core/shared-context.js";
import { createRepository, temporaryFolder } from "./support/repository.js";

const contextFolder = join(homedir(), ".config/issues");
const scopeHook = fileURLToPath(new URL("../claude-plugin/hooks/issues-scope.mjs", import.meta.url));
const issuesFolder = fileURLToPath(new URL("../bin", import.meta.url));

const emptyContext = (t) => {
  rmSync(contextFolder, { recursive: true, force: true });
  t.after(() => rmSync(contextFolder, { recursive: true, force: true }));
};

test("a Claude session in the repository is told the scope and open issue the panel publishes", async (t) => {
  emptyContext(t);
  const folder = temporaryFolder(t);
  const repository = createRepository(folder);
  const tracker = { kind: "github", scopes: [{ id: "all", label: "All issues" }] };

  await publishScope(repository, /** @type {any} */ (tracker), "all", "the Herdr issues panel");
  await publishOpenIssue(
    repository,
    /** @type {any} */ ({ id: "#7", title: "Fix it", url: "https://g/7" }),
    "the Herdr issues panel",
  );
  const { stdout } = spawnSync(scopeHook, {
    input: JSON.stringify({ session_id: "session-1", cwd: repository }),
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: [issuesFolder, process.env.PATH].join(delimiter),
      HC_TERMINAL_ID: "",
      TMPDIR: join(folder, "tmp"),
    },
  });

  assert.match(stdout, /^The Herdr issues panel for this repository lists every open issue in Github\. /);
  assert.match(stdout, /\nThe Herdr issues panel has #7 open: "Fix it" \(https:\/\/g\/7\)\. /);
});
