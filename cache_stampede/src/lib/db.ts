import { Database } from "bun:sqlite";
import { Config, ConfigService } from "./config";

/**
 * SQLite database service for task persistence.
 */
export class DatabaseService {
  private db: Database;

  constructor(private configService: ConfigService) {
    const dbPath = this.configService.get("DATABASE_PATH") ?? ":memory:";
    this.db = new Database(dbPath);
    this.initializeDatabase();
  }

  private initializeDatabase(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
    `);
  }

  getDatabase(): Database {
    return this.db;
  }

  close(): void {
    this.db.close();
  }
}
