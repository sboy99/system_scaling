import type { HealthCheckable } from "../ports/health-checkable";
import type { SqlClient, SqlValue } from "../ports/sql-client";

/** "strong" reads the primary; "eventual" may read a replica and be stale. */
export type Consistency = "strong" | "eventual";

export interface Shard {
  readonly primary: SqlClient;
  readonly replicas: readonly SqlClient[];
}

/** Picks the right database for a request. Repositories never see connection details. */
export interface DatabaseManager extends HealthCheckable {
  forWrite(key: string): SqlClient;
  forRead(key: string, consistency?: Consistency): SqlClient;
  readonly shardCount: number;
  /**
   * Runs a read on every shard and returns the rows merged (shard order, no global sort).
   * Rejects if any shard fails: partial results are never returned.
   */
  queryAll<T>(sql: string, params?: readonly SqlValue[], consistency?: Consistency): Promise<T[]>;
  /** Runs a statement on the primary of every shard. Rejects if any shard fails. */
  executeAll(sql: string, params?: readonly SqlValue[]): Promise<void>;
  close(): Promise<void>;
}
