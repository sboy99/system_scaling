import { Database } from "bun:sqlite";
import type { SqlClient, SqlValue } from "@/core/ports/sql-client";

export class SqliteClient implements SqlClient {
  private readonly db: Database;

  constructor(path: string) {
    this.db = new Database(path);
  }

  async query<T>(sql: string, params: readonly SqlValue[] = []): Promise<T[]> {
    return this.db.query(sql).all(...params) as T[];
  }

  async execute(sql: string, params: readonly SqlValue[] = []): Promise<void> {
    this.db.query(sql).run(...params);
  }

  async transaction<T>(work: (tx: SqlClient) => Promise<T>): Promise<T> {
    this.db.run("BEGIN");
    try {
      const result = await work(this);
      this.db.run("COMMIT");
      return result;
    } catch (error) {
      this.db.run("ROLLBACK");
      throw error;
    }
  }

  async ping(): Promise<void> {
    this.db.query("SELECT 1").get();
  }

  async close(): Promise<void> {
    this.db.close();
  }
}
