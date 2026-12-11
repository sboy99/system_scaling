import type { HealthCheckable } from "./health-checkable";

export type SqlValue = string | number | null;

/** Placeholders are always `?`; adapters translate for their dialect. */
export interface SqlClient extends HealthCheckable {
  query<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  execute(sql: string, params?: readonly SqlValue[]): Promise<void>;
  close(): Promise<void>;
}
