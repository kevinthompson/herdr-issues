// The host the mod's bundle of the issues-cli package's core runs on, built on the app: its commands and files
// reach a checkout on another machine when given its `on`. scripts/build-mod-core.js bundles it into core.js.
import { exec, home, readTextFile, writeTextFile } from "herdr";
import { readdir } from "fs/promises";

/** @type {import("./core.js").Host} */
export const herdrHost = { exec, readTextFile, writeTextFile, folderNames: (path) => readdir(path), home };
