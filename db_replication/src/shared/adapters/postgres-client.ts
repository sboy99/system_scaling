import { SQL } from "bun";
import type { SqlClient, SqlValue } from "@/core/ports/sql-client";

export class PostgresClient implements SqlClient {
  private readonly sql: SQL;

  constructor(url: string) {
    this.sql = new SQL(url);
  }

  async query<T>(sql: string, params: readonly SqlValue[] = []): Promise<T[]> {
    const rows = await this.sql.unsafe(this.toPositional(sql), [...params]);
    return Array.from(rows) as T[];
  }

  async execute(sql: string, params: readonly SqlValue[] = []): Promise<void> {
    await this.sql.unsafe(this.toPositional(sql), [...params]);
  }

  async ping(): Promise<void> {
    await this.sql.unsafe("SELECT 1");
  }

  async close(): Promise<void> {
    await this.sql.close();
  }

  /** Converts `?` placeholders to Postgres `$1, $2, ...`. */
  private toPositional(sql: string): string {
    let index = 0;
    return sql.replace(/\?/g, () => `$${++index}`);
  }
}
