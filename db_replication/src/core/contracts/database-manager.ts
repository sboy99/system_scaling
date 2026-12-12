import type { HealthCheckable } from "../ports/health-checkable";
import type { SqlClient } from "../ports/sql-client";

/** "strong" reads the primary; "eventual" may read a replica and be stale. */
export type Consistency = "strong" | "eventual";

export type NodeRole = "primary" | "replica";

/** One database in a shard. The `role` is the only source of truth for what it does; the name carries no meaning. */
export interface Node {
  readonly name: string;
  readonly role: NodeRole;
  readonly client: SqlClient;
}

export interface Shard {
  readonly name: string;
  readonly nodes: readonly Node[];
}

/** Picks the right database for a request. Repositories never see connection details. */
export interface DatabaseManager extends HealthCheckable {
  forWrite(key: string): SqlClient;
  forRead(key: string, consistency?: Consistency): SqlClient;
  allForWrite(): readonly SqlClient[];
  allForRead(consistency?: Consistency): readonly SqlClient[];
  close(): Promise<void>;
}
