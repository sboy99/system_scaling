import { DatabaseService } from "@/lib/db";
import { Task } from "./entity";

export class TaskRepository {
  private reads = 0;

  constructor(
    private readonly dbService: DatabaseService,
    private readonly latencyMs = 0,
  ) {}

  public get readCount(): number {
    return this.reads;
  }

  public resetReadCount(): void {
    this.reads = 0;
  }

  private toTask(row: any): Task {
    return new Task({
      id: row.id,
      name: row.name,
      status: row.status,
      createdAt:
        row.createdAt instanceof Date ? row.createdAt : new Date(row.createdAt),
      updatedAt:
        row.updatedAt instanceof Date ? row.updatedAt : new Date(row.updatedAt),
    });
  }

  async findById(id: string): Promise<Task | undefined> {
    this.reads += 1;
    if (this.latencyMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.latencyMs));
    }
    const stmt = this.dbService
      .getDatabase()
      .prepare(
        "SELECT id, name, status, created_at as createdAt, updated_at as updatedAt FROM tasks WHERE id = ?",
      );
    const row = stmt.get(id);
    if (!row) return undefined;
    return this.toTask(row);
  }

  async findAll(): Promise<Task[]> {
    const stmt = this.dbService
      .getDatabase()
      .prepare(
        "SELECT id, name, status, created_at as createdAt, updated_at as updatedAt FROM tasks",
      );
    const rows = stmt.all();
    return rows.map((row: any) => this.toTask(row));
  }

  async save(task: Task): Promise<void> {
    const stmt = this.dbService.getDatabase().prepare(`
      INSERT INTO tasks (id, name, status, created_at, updated_at)
      VALUES (@id, @name, @status, @createdAt, @updatedAt)
      ON CONFLICT(id) DO UPDATE SET
        name = @name,
        status = @status,
        updated_at = @updatedAt
    `);
    stmt.run({
      id: task.id,
      name: task.name,
      status: task.status,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
    });
  }

  async delete(id: string): Promise<void> {
    const stmt = this.dbService
      .getDatabase()
      .prepare("DELETE FROM tasks WHERE id = ?");
    stmt.run(id);
  }
}
