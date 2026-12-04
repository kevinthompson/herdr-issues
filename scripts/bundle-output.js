// Writes a generated bundle, or with --check on the command line compares it with the committed copy and exits
// with an error when they differ, naming the npm script that rebuilds it.
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";

const checkOnly = process.argv.includes("--check");
const repositoryRoot = new URL("..", import.meta.url);

/** @param {string} path @param {string} contents @param {{ rebuild: string, sources: string, executable?: boolean }} options */
export async function writeOrCheckBundle(path, contents, { rebuild, sources, executable = false }) {
  const url = new URL(path, repositoryRoot);
  if (checkOnly) {
    const committed = await readFile(url, "utf8").catch(() => null);
    if (committed !== contents) {
      console.error(`${path} is out of date with ${sources}: run \`npm run ${rebuild}\`.`);
      process.exitCode = 1;
    }
    return;
  }
  await mkdir(new URL(".", url), { recursive: true });
  await writeFile(url, contents);
  if (executable) await chmod(url, 0o755);
}
