// @ts-check
// Locations inside the portal directory that scripts and test configuration agree on.
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Absolute path of the portal directory. */
export const PORTAL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Where `scripts/website-checkout.mjs` clones the public website when no other checkout is found. */
export const WEBSITE_CLONE = path.join(PORTAL_ROOT, ".run", "website");

/**
 * Whether a directory is a checkout of the public website.
 * @param {string} directory
 */
export function holdsWebsite(directory) {
  return existsSync(path.join(directory, "data", "replications.tsv"));
}

/**
 * The checkout of the public website, which is a repository of its own: the one that
 * EEGML_WEBSITE_ROOT names, one named `eegmanylabs-org` beside this repository, or the clone of
 * `scripts/website-checkout.mjs`, whether it has been made yet or not.
 */
export function websiteRoot() {
  const named = process.env.EEGML_WEBSITE_ROOT;
  if (named !== undefined && named !== "") return path.resolve(named);
  const beside = path.resolve(PORTAL_ROOT, "..", "..", "eegmanylabs-org");
  return holdsWebsite(beside) ? beside : WEBSITE_CLONE;
}

/** Project identifier used with the Local Emulator Suite. Mirrors DEMO_PROJECT_ID in @eegml/shared. */
export const DEMO_PROJECT_ID = "demo-eegml";

/**
 * Path prefix the preview server and the end-to-end tests serve the portal under, the way a
 * project site is served under https://<owner>.github.io/<repository>/. Emulator builds are
 * made for this prefix.
 */
export const PREVIEW_MOUNT = "/portal/";

/**
 * Directory for everything one run generates: emulator logs, test output. Keyed by the port
 * base, so two runs never write to the same place.
 * @param {number} base
 */
export function runDirectory(base) {
  return path.join(PORTAL_ROOT, ".run", String(base));
}

/**
 * Temporary directory handed to the Firebase tools for one run. It sits under the system
 * temporary directory because the functions emulator creates Unix sockets in it, and socket
 * paths have a short length limit.
 * @param {number} base
 */
export function runTemporaryDirectory(base) {
  return path.join(os.tmpdir(), `eegml-portal-${base}`);
}

/**
 * The Firebase configuration generated for one run. It has to sit in the portal directory
 * because the Firebase tools refuse rules and functions paths outside the configuration's folder.
 * @param {number} base
 */
export function firebaseConfigPath(base) {
  return path.join(PORTAL_ROOT, `firebase.run-${base}.json`);
}

/**
 * Output directory of a web build. Emulator builds have their ports compiled in, so their
 * directory is keyed by the port base.
 * @param {string} mode
 * @param {number} base
 */
export function webOutputDirectory(mode, base) {
  return path.join(PORTAL_ROOT, "web", "out", mode === "emulator" ? `emulator-${base}` : mode);
}
