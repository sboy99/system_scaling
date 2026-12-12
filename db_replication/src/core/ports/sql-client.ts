import type { HealthCheckable } from "./health-checkable";

export type SqlValue = string | number | null;

/** Placeholders are always `?`; adapters translate for their dialect. */
export interface SqlClient extends HealthCheckable {
  query<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  execute(sql: string, params?: readonly SqlValue[]): Promise<void>;
  /** Runs `work` atomically: commits when it resolves, rolls back when it throws. */
  transaction<T>(work: (tx: SqlClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
