import type { SqlClient } from "@/core/ports/sql-client";
import type { Migration, MigrationStore } from "./contracts";

const TRACKING_TABLE = `CREATE TABLE IF NOT EXISTS schema_migrations (
  version BIGINT PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
)`;

export class SqlMigrationStore implements MigrationStore {
  async ensureTrackingTable(client: SqlClient): Promise<void> {
    await client.execute(TRACKING_TABLE);
  }

  async appliedVersions(client: SqlClient): Promise<ReadonlySet<number>> {
    const rows = await client.query<{ version: number | string | bigint }>(
      `SELECT version FROM schema_migrations ORDER BY version`,
    );
    // Postgres returns BIGINT as a string; normalise so Set lookups match.
    return new Set(rows.map((row) => Number(row.version)));
  }

  async record(client: SqlClient, migration: Migration): Promise<void> {
    await client.execute(
      `INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [migration.version, migration.name, new Date().toISOString()],
    );
  }

  async remove(client: SqlClient, migration: Migration): Promise<void> {
    await client.execute(`DELETE FROM schema_migrations WHERE version = ?`, [
      migration.version,
    ]);
  }
}
