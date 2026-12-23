// seed:lookups                                             the emulators
// seed:lookups --production --project <identifier>          a real project: says what is missing, writes nothing
// seed:lookups --production --project <identifier> --apply  a real project: writes what is missing
//
// A real project is reached only as an importer reaches one (`requireImportTarget`): with the
// flag, the project in full and short-lived credentials, outside the emulator environment. The
// lookup data is configuration of the programme and holds nothing about a person.
import { isDeepStrictEqual } from "node:util";
import { COLLECTIONS, lookupSeedDocuments, systemActor, systemWriteContext } from "@eegml/shared";
import { type Firestore, Timestamp } from "firebase-admin/firestore";
import { connectToEmulators, connectToProject } from "../admin";
import type { Command } from "../command";
import { requireImportTarget, requireRunningEmulators, ToolRefusal } from "../environment";

export interface LookupSeedSummary {
  readonly projectId: string;
  /** Documents that did not exist and were written, or would be where the command only looks. */
  readonly created: number;
  /** Documents that exist with the seeded values. */
  readonly unchanged: number;
  /** Paths of documents that exist with other values, which the command leaves as they are. */
  readonly different: readonly string[];
}

/** The actor recorded on everything this command writes. */
export const SEED_LOOKUPS_ACTOR = systemActor("seedLookups");

/**
 * Writes the lookup data the application depends on: the programme, the statuses, the count
 * categories, the onboarding checklist and the contributor roles.
 *
 * A document that already exists is never written again. Administrators may reconfigure lookup
 * data, so a document whose values differ from the seed is reported and left alone. A second
 * run therefore performs no write at all, and neither does a run with `write` false.
 */
export async function seedLookups(
  db: Firestore,
  projectId: string,
  now: Date = new Date(),
  write = true,
): Promise<LookupSeedSummary> {
  const timestamp = Timestamp.fromDate(now);
  const seeds = lookupSeedDocuments().map((seed) => ({
    seed,
    reference: db.doc(COLLECTIONS[seed.collection].docPath(seed.id)),
  }));
  const snapshots = await db.getAll(...seeds.map(({ reference }) => reference));

  const batch = db.batch();
  let created = 0;
  let unchanged = 0;
  const different: string[] = [];
  seeds.forEach(({ seed, reference }, index) => {
    const stored = snapshots[index]?.data();
    if (stored === undefined) {
      const entry = COLLECTIONS[seed.collection];
      // `create` fails if another run wrote the document in the meantime, so nothing is overwritten.
      batch.create(
        reference,
        entry.schema.parse({
          schemaVersion: entry.schemaVersion,
          createdAt: timestamp,
          updatedAt: timestamp,
          createdBy: SEED_LOOKUPS_ACTOR,
          updatedBy: SEED_LOOKUPS_ACTOR,
          archivedAt: null,
          writeContext: systemWriteContext(),
          ...seed.data,
        }),
      );
      created += 1;
    } else if (Object.entries(seed.data).every(([field, value]) => isDeepStrictEqual(stored[field], value))) {
      unchanged += 1;
    } else {
      different.push(reference.path);
    }
  });
  if (write && created > 0) await batch.commit();
  return { projectId, created, unchanged, different };
}

const USAGE = "Usage: seed:lookups [--production --project <identifier> [--apply]]";

export const seedLookupsCommand: Command = {
  name: "seed:lookups",
  summary: "Write the lookup data (statuses, count categories, checklist, contributor roles) if it is missing.",
  async run(args) {
    let production = false;
    let apply = false;
    let projectId: string | undefined;
    for (let index = 0; index < args.length; index += 1) {
      const value = args[index + 1];
      if (args[index] === "--production") production = true;
      else if (args[index] === "--apply") apply = true;
      else if (args[index] === "--project" && value !== undefined) {
        projectId = value;
        index += 1;
      } else throw new ToolRefusal(USAGE);
    }
    // Refuses here, before the Admin SDK is touched, unless the target is beyond doubt.
    const target = requireImportTarget({ production, ...(projectId === undefined ? {} : { projectId }) });
    if (target.kind === "emulator") await requireRunningEmulators(target, process.env, 1_000, ["firestore"]);
    const { db } = target.kind === "emulator" ? connectToEmulators(target) : connectToProject(target.projectId);
    // The emulators are written at once. A real project is looked at first, and written only on request.
    const write = target.kind === "emulator" || apply;
    const summary = await seedLookups(db, target.projectId, new Date(), write);
    console.log(
      `seed:lookups ${write ? "wrote to" : "looked at"} ${summary.projectId} (${target.kind === "emulator" ? "emulator" : "real project"}): ` +
        `${summary.created} ${write ? "created" : "missing"}, ` +
        `${summary.unchanged} unchanged, ${summary.different.length} different.`,
    );
    for (const path of summary.different) {
      console.log(`Left as it is, because its values differ from the seed: ${path}`);
    }
    if (!write) console.log("Nothing was written. Add --apply to write what is missing.");
    return undefined;
  },
};
