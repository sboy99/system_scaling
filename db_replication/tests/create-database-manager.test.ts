import { describe, expect, test } from "bun:test";
import { createDatabaseManager } from "@/managers/create-database-manager";
import { ConfigService } from "@/shared/helpers/config-service";
import type { Logger } from "@/core/ports/logger";

class RecordingLogger implements Logger {
  readonly infos: string[] = [];
  info(message: string): void {
    this.infos.push(message);
  }
  error(): void {}
}

const shardsWith = (roleA: string, roleB: string) =>
  JSON.stringify([
    {
      name: "s",
      nodes: [
        { name: "db-a", url: "sqlite://:memory:", role: roleA },
        { name: "db-b", url: "sqlite://:memory:", role: roleB },
      ],
    },
  ]);

const writeTarget = (shards: string): string => {
  const logger = new RecordingLogger();
  createDatabaseManager(new ConfigService({ SHARDS: shards }), logger).forWrite("k");
  return logger.infos.join("\n");
};

describe("createDatabaseManager", () => {
  test("changing a node's role in SHARDS changes which node receives writes, with no renames", () => {
    expect(writeTarget(shardsWith("primary", "replica"))).toContain("s/db-a");
    expect(writeTarget(shardsWith("replica", "primary"))).toContain("s/db-b");
  });
});
