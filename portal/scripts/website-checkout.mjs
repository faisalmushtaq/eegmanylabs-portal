#!/usr/bin/env node
// @ts-check
// The checkout of the public website that the portal's tests and its staging verification read.
// The website has a repository of its own, eegmanylabs/eegmanylabs-org, which is public. Its
// data files are the baseline of a publication, and its requirements name the site's builder
// (docs/INTEGRATIONS.md, section 6). The checkout is read and never changed.
//
//   node scripts/website-checkout.mjs ensure    finds the checkout, or makes one, and prints where it is
//
// `websiteRoot` of scripts/paths.mjs says where a checkout is looked for. Where there is none,
// `ensure` clones the latest commit of the default branch into `.run/website`, which git ignores.
// Delete that directory to fetch a newer state of the website.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { holdsWebsite, WEBSITE_CLONE, websiteRoot } from "./paths.mjs";

const REPOSITORY = "https://github.com/eegmanylabs/eegmanylabs-org.git";

/** The checkout of the website, cloned first where there is none. */
export function ensureWebsite() {
  const found = websiteRoot();
  if (holdsWebsite(found)) return found;
  if (found !== WEBSITE_CLONE) {
    throw new Error(`EEGML_WEBSITE_ROOT names ${found}, which holds no data/replications.tsv.`);
  }
  // The output goes to the error stream, so that the path is all that a caller reads.
  const result = spawnSync("git", ["clone", "--quiet", "--depth", "1", REPOSITORY, WEBSITE_CLONE], {
    stdio: ["ignore", 2, 2],
  });
  if (result.status !== 0 || !holdsWebsite(WEBSITE_CLONE)) {
    throw new Error(
      `The public website could not be cloned from ${REPOSITORY}. Name a checkout in EEGML_WEBSITE_ROOT.`,
    );
  }
  return WEBSITE_CLONE;
}

if (
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)
) {
  if (process.argv[2] === "ensure") console.log(ensureWebsite());
  else {
    console.error("Usage: website-checkout.mjs ensure");
    process.exitCode = 2;
  }
}
