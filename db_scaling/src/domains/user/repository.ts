import type { Consistency, DatabaseManager } from "@/core/contracts/database-manager";
import { ConflictError } from "@/core/kernel/errors";
import type { UserRepository } from "./contracts";
import type { User } from "./entity";
import type { UserMapper, UserRow } from "./mapper";

const LIST_LIMIT_PER_SHARD = 100;
const COLUMNS = "id, email, name, created_at, updated_at";
const UNIQUE_VIOLATION_PATTERN = /unique|duplicate key/i;

export class SqlUserRepository implements UserRepository {
  constructor(
    private readonly databaseManager: DatabaseManager,
    private readonly mapper: UserMapper,
  ) {}

  async initialize(): Promise<void> {
    await Promise.all(
      this.databaseManager.allForWrite().map(async (db) => {
        try {
          await db.query<{ one: number }>(`SELECT 1 AS one FROM users LIMIT 1`);
        } catch (cause) {
          throw new Error(
            "Cannot read table 'users'. Run database migrations and check the database is reachable.",
            { cause },
          );
        }
      }),
    );
  }

  async create(user: User): Promise<void> {
    try {
      await this.databaseManager
        .forWrite(user.id)
        .execute(`INSERT INTO users (${COLUMNS}) VALUES (?, ?, ?, ?, ?)`, [
          user.id,
          user.email,
          user.name,
          user.createdAt.toISOString(),
          user.updatedAt.toISOString(),
        ]);
    } catch (error) {
      if (UNIQUE_VIOLATION_PATTERN.test(String(error))) {
        throw new ConflictError("A user with this email already exists");
      }
      throw error;
    }
  }

  async findById(id: string, consistency: Consistency = "strong"): Promise<User | null> {
    const rows = await this.databaseManager
      .forRead(id, consistency)
      .query<UserRow>(`SELECT ${COLUMNS} FROM users WHERE id = ?`, [id]);
    const row = rows[0];
    return row ? this.mapper.fromRow(row) : null;
  }

  /** Email is not the shard key, so this fans out to every shard (see README). */
  async findByEmail(email: string): Promise<User | null> {
    const perShard = await Promise.all(
      this.databaseManager
        .allForRead("strong")
        .map((db) => db.query<UserRow>(`SELECT ${COLUMNS} FROM users WHERE email = ?`, [email])),
    );
    const row = perShard.flat()[0];
    return row ? this.mapper.fromRow(row) : null;
  }

  async findAll(consistency: Consistency = "strong"): Promise<User[]> {
    const perShard = await Promise.all(
      this.databaseManager
        .allForRead(consistency)
        .map((db) =>
          db.query<UserRow>(
            `SELECT ${COLUMNS} FROM users ORDER BY created_at ASC LIMIT ${LIST_LIMIT_PER_SHARD}`,
          ),
        ),
    );
    return perShard
      .flat()
      .map((row) => this.mapper.fromRow(row))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }
}
