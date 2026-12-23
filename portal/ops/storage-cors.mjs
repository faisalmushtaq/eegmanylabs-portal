#!/usr/bin/env node
// @ts-check
// Lets the portal's site read the files of pages from the Storage bucket (docs/DEPLOYMENT.md,
// step 8). WRITTEN, NEVER RUN: nothing in this repository has executed this command.
//
//   node ops/storage-cors.mjs --environment staging --project <id>
//   (add --execute to run the printed command after typing the project identifier again)
//
// The rule stands in ops/storage-cors.staging.json and ops/storage-cors.production.json, one file
// for each environment, so that it is reviewed as it will be applied. It allows GET from the one
// origin of the site and nothing else. It is no access rule: storage.rules decides who reads a
// file, and this only lets a browser hand the answer to the portal. A test holds each file
// against `siteOrigin` of ops/environments.mjs.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ENVIRONMENTS, projectRefusal } from "./environments.mjs";
import { ProcedureRefusal, requireProject, requireSupplied, runProcedure } from "./procedure.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Seconds for which a browser keeps the answer to its question whether it may read. */
export const CORS_MAX_AGE_SECONDS = 3600;

/** @param {"staging" | "production"} name */
export function corsFile(name) {
  return path.join(HERE, `storage-cors.${name}.json`);
}

/**
 * The rule that the file of an environment holds.
 * @param {string} siteOrigin
 */
export function corsRule(siteOrigin) {
  return [
    { origin: [siteOrigin], method: ["GET"], responseHeader: ["Content-Type"], maxAgeSeconds: CORS_MAX_AGE_SECONDS },
  ];
}

/**
 * @param {import("./environments.mjs").PortalEnvironment} environment
 * @param {string} projectId
 * @returns {import("./procedure.mjs").PlannedCommand[]}
 */
export function storageCorsCommands(environment, projectId) {
  const refusal = projectRefusal(environment.name, projectId);
  if (refusal !== null) throw new ProcedureRefusal(`Refusing: ${refusal}`);
  if (projectId !== environment.projectId) {
    throw new ProcedureRefusal(
      `Refusing: "${projectId}" is not the ${environment.name} project of ops/environments.mjs.`,
    );
  }
  const bucket = `gs://${requireSupplied("the Storage bucket", environment.storageBucket)}`;
  const origin = requireSupplied("the site origin", environment.siteOrigin);
  return [
    {
      program: "gcloud",
      purpose: `Let ${origin}, and no other site, read files from the bucket in a browser`,
      args: [
        "storage",
        "buckets",
        "update",
        bucket,
        `--project=${projectId}`,
        `--cors-file=${corsFile(environment.name)}`,
      ],
    },
  ];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await runProcedure(({ options }) => {
    const name = options.get("environment");
    if (name !== "staging" && name !== "production")
      throw new ProcedureRefusal("Refusing: --environment is staging or production.");
    const projectId = requireProject(options);
    return { environment: name, projectId, commands: storageCorsCommands(ENVIRONMENTS[name], projectId) };
  });
}
