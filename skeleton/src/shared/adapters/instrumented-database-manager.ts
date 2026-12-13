import { Metrics } from "@/core/kernel/metrics";
import type { Consistency, DatabaseManager } from "@/core/contracts/database-manager";
import type { SqlClient, SqlValue } from "@/core/ports/sql-client";
import type { Telemetry } from "@/core/ports/telemetry";

/**
 * Decorates a DatabaseManager with a span and a size metric per fan-out. Per-shard timing comes
 * from the InstrumentedSqlClient wrapped around each client before the manager is built.
 */
export class InstrumentedDatabaseManager implements DatabaseManager {
  constructor(
    private readonly inner: DatabaseManager,
    private readonly telemetry: Telemetry,
  ) {}

  get shardCount(): number {
    return this.inner.shardCount;
  }

  forWrite(key: string): SqlClient {
    return this.inner.forWrite(key);
  }

  forRead(key: string, consistency?: Consistency): SqlClient {
    return this.inner.forRead(key, consistency);
  }

  queryAll<T>(sql: string, params?: readonly SqlValue[], consistency?: Consistency): Promise<T[]> {
    return this.fanout("db.queryAll", () => this.inner.queryAll<T>(sql, params, consistency));
  }

  executeAll(sql: string, params?: readonly SqlValue[]): Promise<void> {
    return this.fanout("db.executeAll", () => this.inner.executeAll(sql, params));
  }

  ping(): Promise<void> {
    return this.inner.ping();
  }

  close(): Promise<void> {
    return this.inner.close();
  }

  private fanout<T>(spanName: string, work: () => Promise<T>): Promise<T> {
    this.telemetry.observe(Metrics.dbFanoutSize, this.shardCount);
    return this.telemetry.trace(spanName, { shards: this.shardCount }, work);
  }
}
