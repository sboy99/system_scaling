import type { DatabaseManager } from "@/core/contracts/database-manager";
import type { SqlClient } from "@/core/ports/sql-client";
import type { Migration, MigrationReader, MigrationStore } from "./contracts";

export class DbMigrator {
  constructor(
    private readonly databaseManager: DatabaseManager,
    private readonly reader: MigrationReader,
    private readonly store: MigrationStore,
  ) {}

  /** Applies, per primary, every migration that primary has not recorded yet. */
  async migrate(): Promise<void> {
    const migrations = await this.reader.list();
    await this.onEveryPrimary("migrate", async (client) => {
      const applied = await this.loadApplied(client);
      const pending = migrations.filter((m) => !applied.has(m.version));
      for (const migration of pending) {
        await this.applyOnce(client, migration);
      }
    });
  }

  /** Reverts, per primary, every applied migration newer than `targetVersion`. */
  async rollbackTo(targetVersion: number): Promise<void> {
    const migrations = await this.reader.list();
    const candidates = migrations
      .filter((m) => m.version > targetVersion)
      .sort((a, b) => b.version - a.version);

    const irreversible = candidates.find((m) => !m.downSql.trim());
    if (irreversible) {
      throw new Error(
        `No down migration for version ${irreversible.version} (${irreversible.name})`,
      );
    }

    await this.onEveryPrimary("rollback", async (client) => {
      const applied = await this.loadApplied(client);
      for (const migration of candidates.filter((m) => applied.has(m.version))) {
        await this.revert(client, migration);
      }
    });
  }

  private async loadApplied(client: SqlClient): Promise<ReadonlySet<number>> {
    await this.store.ensureTrackingTable(client);
    return this.store.appliedVersions(client);
  }

  private async applyOnce(client: SqlClient, migration: Migration): Promise<void> {
    try {
      await client.transaction(async (tx) => {
        await tx.execute(migration.upSql);
        await this.store.record(tx, migration);
      });
    } catch (error) {
      // A concurrent instance may have won the race (primary-key conflict on record).
      const applied = await this.store.appliedVersions(client);
      if (!applied.has(migration.version)) throw error;
    }
  }

  private async revert(client: SqlClient, migration: Migration): Promise<void> {
    await client.transaction(async (tx) => {
      await tx.execute(migration.downSql);
      await this.store.remove(tx, migration);
    });
  }

  /** Runs `work` on every primary; one shard failing never hides the others' outcome. */
  private async onEveryPrimary(
    action: string,
    work: (client: SqlClient) => Promise<void>,
  ): Promise<void> {
    const results = await Promise.allSettled(
      this.databaseManager.allForWrite().map(work),
    );
    const failures = results.flatMap((result, shard) =>
      result.status === "rejected" ? [{ shard, reason: result.reason }] : [],
    );
    if (failures.length === 0) return;

    const detail = failures
      .map(({ shard, reason }) => `shard ${shard}: ${String(reason?.message ?? reason)}`)
      .join("; ");
    throw new AggregateError(
      failures.map((failure) => failure.reason),
      `Failed to ${action} on ${failures.length} primary(ies): ${detail}`,
    );
  }
}
