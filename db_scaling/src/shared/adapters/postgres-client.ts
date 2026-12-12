import { SQL } from "bun";
import type { SqlClient, SqlValue } from "@/core/ports/sql-client";

export class PostgresClient implements SqlClient {
  private readonly sql: SQL;

  constructor(url: string, sql: SQL = new SQL(url)) {
    this.sql = sql;
  }

  async query<T>(sql: string, params: readonly SqlValue[] = []): Promise<T[]> {
    const rows = await this.sql.unsafe(this.toPositional(sql), [...params]);
    return Array.from(rows) as T[];
  }

  async execute(sql: string, params: readonly SqlValue[] = []): Promise<void> {
    await this.sql.unsafe(this.toPositional(sql), [...params]);
  }

  async transaction<T>(work: (tx: SqlClient) => Promise<T>): Promise<T> {
    return (await this.sql.begin((scoped) =>
      work(new PostgresClient("", scoped as unknown as SQL)),
    )) as T;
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
