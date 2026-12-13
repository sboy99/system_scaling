import { Metrics } from "@/core/kernel/metrics";
import type { SqlClient, SqlValue } from "@/core/ports/sql-client";
import { Instrumenter } from "@/shared/helpers/instrumenter";

/** Which database this client talks to, used as low-cardinality metric labels. */
export interface DbLabels {
  readonly shard: string;
  readonly role: "primary" | "replica";
}

export class InstrumentedSqlClient implements SqlClient {
  constructor(
    private readonly inner: SqlClient,
    private readonly labels: DbLabels,
    private readonly instrumenter: Instrumenter,
  ) {}

  query<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]> {
    return this.run("query", sql, () => this.inner.query<T>(sql, params));
  }

  execute(sql: string, params?: readonly SqlValue[]): Promise<void> {
    return this.run("execute", sql, () => this.inner.execute(sql, params));
  }

  ping(): Promise<void> {
    return this.inner.ping();
  }

  close(): Promise<void> {
    return this.inner.close();
  }

  /** `sql` uses `?` placeholders, so the span never carries parameter values. */
  private run<T>(operation: string, sql: string, work: () => Promise<T>): Promise<T> {
    return this.instrumenter.measure(
      `db.${operation}`,
      Metrics.dbOperationDuration,
      { operation, ...this.labels },
      work,
      { "db.query.text": sql },
    );
  }
}
