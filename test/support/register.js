// Loaded with --import before every test file: points the mod's `herdr` imports at test/support/herdr.js, its
// `gpui-kit` and `gpui-base` imports at test/support/gpui.js, and its bundle of the issues-cli package's core
// (mod/core.js) at the package itself, run on the mod's host, so tests share one copy of core with the modules
// they import from `issues-cli`. It gives the process a temporary home so neither the tests nor the git they run
// read or write the person's home folder, git configuration or ~/.config/herdr-app, and unsets LINEAR_API_KEY
// with /bin/sh as the login shell, so the person's Linear key never reaches a test.
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const temporaryHome = realpathSync(mkdtempSync(join(tmpdir(), "herdr-issues-test-home-")));
process.on("exit", () => rmSync(temporaryHome, { recursive: true, force: true }));

Object.assign(process.env, {
  HOME: temporaryHome,
  SHELL: "/bin/sh",
  HERDR_APP_HOME: join(temporaryHome, ".config/herdr-app"),
  GIT_CONFIG_GLOBAL: "/dev/null",
  GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.com",
});
delete process.env.LINEAR_API_KEY;

const herdrForTests = new URL("./herdr.js", import.meta.url).href;
const gpuiForTests = new URL("./gpui.js", import.meta.url).href;
const modCoreBundle = new URL("../../mod/core.js", import.meta.url).href;
const coreSource = import.meta.resolve("issues-cli");
registerHooks({
  resolve: (specifier, context, nextResolve) => {
    if (specifier === "herdr") return { url: herdrForTests, shortCircuit: true };
    if (specifier === "gpui-kit" || specifier === "gpui-base") return { url: gpuiForTests, shortCircuit: true };
    const resolved = nextResolve(specifier, context);
    return resolved.url === modCoreBundle ? { url: coreSource, shortCircuit: true } : resolved;
  },
});

const { setHost } = await import("issues-cli/host");
const { herdrHost } = await import("../../mod/host.js");
setHost(herdrHost);
