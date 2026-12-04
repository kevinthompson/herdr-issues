// The host the mod's copy of core/ runs on (core/host.js), built on the app: its commands and files reach a
// checkout on another machine when given its `on`. scripts/build-mod-core.js bundles it into core.js.
import { appHome, exec, home, readTextFile, writeTextFile } from "herdr";
import { readdir } from "fs/promises";

/** @type {import("./core.js").Host} */
export const herdrHost = { exec, readTextFile, writeTextFile, folderNames: (path) => readdir(path), home, appHome };
