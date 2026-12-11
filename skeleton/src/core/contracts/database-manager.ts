import type { HealthCheckable } from "../ports/health-checkable";
import type { SqlClient } from "../ports/sql-client";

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
  allPrimaries(): readonly SqlClient[];
  allForRead(consistency?: Consistency): readonly SqlClient[];
  close(): Promise<void>;
}
