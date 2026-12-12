#!/usr/bin/env bun
import { createDatabaseManager } from "@/managers/create-database-manager";
import { DbMigrator } from "@/shared/db/migrator";
import { FileMigrationReader } from "@/shared/db/file-migration-reader";
import { SqlMigrationStore } from "@/shared/db/sql-migration-store";
import { ConfigService } from "@/shared/helpers/config-service";
import { ConsoleLogger } from "@/shared/helpers/console-logger";

const USAGE =
  "Usage: bun run migrate up | bun run migrate down <version> --yes";
const FAILURE_EXIT_CODE = 1;

type Command =
  | { readonly kind: "up" }
  | { readonly kind: "down"; readonly target: number }
  | { readonly kind: "invalid"; readonly reason: string };

function parseCommand(args: readonly string[]): Command {
  const [name, rawTarget, ...flags] = args;
  if (name === "up") return { kind: "up" };
  if (name !== "down") return { kind: "invalid", reason: USAGE };

  const target = Number(rawTarget);
  if (rawTarget === undefined || !Number.isInteger(target) || target < 0) {
    return {
      kind: "invalid",
      reason: `<version> must be a non-negative integer. ${USAGE}`,
    };
  }
  if (!flags.includes("--yes")) {
    return {
      kind: "invalid",
      reason: `Rolling back is destructive; pass --yes to confirm. ${USAGE}`,
    };
  }
  return { kind: "down", target };
}

async function run(
  command: Exclude<Command, { kind: "invalid" }>,
): Promise<void> {
  const logger = new ConsoleLogger();
  const databaseManager = createDatabaseManager(new ConfigService(Bun.env), logger);
  const migrator = new DbMigrator(
    databaseManager,
    new FileMigrationReader(),
    new SqlMigrationStore(),
  );

  try {
    if (command.kind === "up") {
      await migrator.migrate();
      logger.info("Migrations applied");
    } else {
      await migrator.rollbackTo(command.target);
      logger.info("Rolled back", { version: command.target });
    }
  } finally {
    await databaseManager.close();
  }
}

const command = parseCommand(process.argv.slice(2));
if (command.kind === "invalid") {
  new ConsoleLogger().error(command.reason);
  process.exit(FAILURE_EXIT_CODE);
}

run(command).catch((error) => {
  new ConsoleLogger().error("Migration failed", { error: String(error) });
  process.exit(FAILURE_EXIT_CODE);
});
