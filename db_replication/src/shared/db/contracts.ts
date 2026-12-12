import type { SqlClient } from "@/core/ports/sql-client";

export interface Migration {
  readonly version: number;
  readonly name: string;
  readonly upSql: string;
  /** Empty when the migration is irreversible. */
  readonly downSql: string;
}

export interface MigrationReader {
  list(): Promise<readonly Migration[]>;
}

export interface MigrationStore {
  ensureTrackingTable(client: SqlClient): Promise<void>;
  appliedVersions(client: SqlClient): Promise<ReadonlySet<number>>;
  record(client: SqlClient, migration: Migration): Promise<void>;
  remove(client: SqlClient, migration: Migration): Promise<void>;
}
