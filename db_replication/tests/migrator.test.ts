import { describe, expect, test } from "bun:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseManager } from "@/core/contracts/database-manager";
import type { SqlClient, SqlValue } from "@/core/ports/sql-client";
import type { Migration, MigrationReader } from "@/shared/db/contracts";
import { FileMigrationReader } from "@/shared/db/file-migration-reader";
import { DbMigrator } from "@/shared/db/migrator";
import { SqlMigrationStore } from "@/shared/db/sql-migration-store";

/** Fake that records executed SQL and honours transaction rollback of its tracking state. */
class TrackingSqlClient implements SqlClient {
  executed: string[] = [];
  applied = new Set<number>();
  failOn: string | null = null;
  /** Simulates another instance recording the version while our transaction runs. */
  racingVersion: number | null = null;

  async query<T>(sql: string): Promise<T[]> {
    if (sql.includes("SELECT version FROM schema_migrations")) {
      return Array.from(this.applied).map((version) => ({ version })) as T[];
    }
    return [];
  }

  async execute(sql: string, params?: readonly SqlValue[]): Promise<void> {
    if (this.failOn && sql.includes(this.failOn)) throw new Error("boom");
    this.executed.push(sql.trim());
    if (sql.includes("INSERT INTO schema_migrations")) {
      if (this.racingVersion !== null && this.racingVersion === params?.[0]) {
        throw new Error("duplicate key");
      }
      this.applied.add(Number(params?.[0]));
    }
    if (sql.includes("DELETE FROM schema_migrations")) {
      this.applied.delete(Number(params?.[0]));
    }
  }

  async transaction<T>(work: (tx: SqlClient) => Promise<T>): Promise<T> {
    const snapshot = { applied: new Set(this.applied), executed: [...this.executed] };
    try {
      return await work(this);
    } catch (error) {
      this.applied = snapshot.applied;
      this.executed = snapshot.executed;
      // The other instance's committed record survives our rollback.
      if (this.racingVersion !== null) this.applied.add(this.racingVersion);
      throw error;
    }
  }

  async ping(): Promise<void> {}
  async close(): Promise<void> {}
}

class FakeDatabaseManager implements DatabaseManager {
  constructor(private readonly primaries: readonly SqlClient[]) {}
  forWrite(): SqlClient {
    return this.primaries[0]!;
  }
  forRead(): SqlClient {
    return this.primaries[0]!;
  }
  allPrimaries(): readonly SqlClient[] {
    return this.primaries;
  }
  allForRead(): readonly SqlClient[] {
    return this.primaries;
  }
  async ping(): Promise<void> {}
  async close(): Promise<void> {}
}

class StaticReader implements MigrationReader {
  constructor(private readonly migrations: readonly Migration[]) {}
  async list(): Promise<readonly Migration[]> {
    return this.migrations;
  }
}

const createUsers: Migration = {
  version: 1,
  name: "create_users",
  upSql: "CREATE TABLE users (id TEXT)",
  downSql: "DROP TABLE users",
};
const createPosts: Migration = {
  version: 2,
  name: "create_posts",
  upSql: "CREATE TABLE posts (id TEXT)",
  downSql: "DROP TABLE posts",
};

const store = new SqlMigrationStore();
const build = (clients: TrackingSqlClient[], migrations: Migration[]) =>
  new DbMigrator(new FakeDatabaseManager(clients), new StaticReader(migrations), store);

describe("DbMigrator.migrate", () => {
  test("applies pending migrations in version order and records them", async () => {
    const client = new TrackingSqlClient();

    await build([client], [createUsers, createPosts]).migrate();

    const ddl = client.executed.filter((sql) => sql.startsWith("CREATE TABLE ") && !sql.includes("schema_migrations"));
    expect(ddl).toEqual([createUsers.upSql, createPosts.upSql]);
    expect([...client.applied]).toEqual([1, 2]);
  });

  test("skips migrations a primary has already applied", async () => {
    const client = new TrackingSqlClient();
    client.applied.add(1);

    await build([client], [createUsers, createPosts]).migrate();

    expect(client.executed).not.toContain(createUsers.upSql);
    expect(client.executed).toContain(createPosts.upSql);
  });

  test("retries only the shard that failed on the previous run", async () => {
    const healthy = new TrackingSqlClient();
    const flaky = new TrackingSqlClient();
    flaky.failOn = createUsers.upSql;
    const migrator = build([healthy, flaky], [createUsers]);

    await expect(migrator.migrate()).rejects.toThrow(/shard 1: boom/);
    flaky.failOn = null;
    healthy.executed = [];
    await migrator.migrate();

    expect(healthy.executed).not.toContain(createUsers.upSql);
    expect(flaky.applied.has(1)).toBe(true);
  });

  test("leaves no partial state when recording a migration fails", async () => {
    const client = new TrackingSqlClient();
    client.failOn = "INSERT INTO schema_migrations";

    await expect(build([client], [createUsers]).migrate()).rejects.toThrow();

    expect(client.executed).not.toContain(createUsers.upSql);
    expect(client.applied.size).toBe(0);
  });

  test("treats a lost race with another instance as success", async () => {
    const client = new TrackingSqlClient();
    client.racingVersion = 1;

    await expect(build([client], [createUsers]).migrate()).resolves.toBeUndefined();

    expect(client.applied.has(1)).toBe(true);
  });
});

describe("DbMigrator.rollbackTo", () => {
  test("reverts newest first and removes the records", async () => {
    const client = new TrackingSqlClient();
    client.applied = new Set([1, 2]);

    await build([client], [createUsers, createPosts]).rollbackTo(0);

    const drops = client.executed.filter((sql) => sql.startsWith("DROP TABLE"));
    expect(drops).toEqual([createPosts.downSql, createUsers.downSql]);
    expect(client.applied.size).toBe(0);
  });

  test("keeps migrations at or below the target", async () => {
    const client = new TrackingSqlClient();
    client.applied = new Set([1, 2]);

    await build([client], [createUsers, createPosts]).rollbackTo(1);

    expect([...client.applied]).toEqual([1]);
  });

  test("does not run down SQL on primaries that never applied the migration", async () => {
    const applied = new TrackingSqlClient();
    applied.applied = new Set([1]);
    const untouched = new TrackingSqlClient();

    await build([applied, untouched], [createUsers]).rollbackTo(0);

    expect(untouched.executed).not.toContain(createUsers.downSql);
    expect(applied.executed).toContain(createUsers.downSql);
  });

  test("throws before touching any database when a down migration is missing", async () => {
    const client = new TrackingSqlClient();
    client.applied = new Set([1, 2]);
    const irreversible: Migration = { ...createPosts, downSql: "" };

    await expect(
      build([client], [createUsers, irreversible]).rollbackTo(0),
    ).rejects.toThrow(/No down migration for version 2/);

    expect(client.executed).toEqual([]);
  });
});

describe("FileMigrationReader", () => {
  const writeMigrations = async (files: Record<string, string>) => {
    const dir = await mkdtemp(join(tmpdir(), "migrations-"));
    await Promise.all(
      Object.entries(files).map(([name, sql]) => writeFile(join(dir, name), sql)),
    );
    return new FileMigrationReader(dir);
  };

  test("reads the shipped migrations with their down scripts", async () => {
    const migrations = await new FileMigrationReader().list();

    expect(migrations[0]).toMatchObject({ version: 1, name: "create_users" });
    expect(migrations[0]!.downSql).toContain("DROP TABLE");
  });

  test("sorts by version and leaves downSql empty when no down file exists", async () => {
    const reader = await writeMigrations({
      "0002_b.up.sql": "SELECT 2",
      "0001_a.up.sql": "SELECT 1",
      "0001_a.down.sql": "SELECT -1",
    });

    const migrations = await reader.list();

    expect(migrations.map((m) => [m.version, m.downSql])).toEqual([
      [1, "SELECT -1"],
      [2, ""],
    ]);
  });

  test("throws when two files share a version", async () => {
    const reader = await writeMigrations({
      "0001_a.up.sql": "SELECT 1",
      "0001_b.up.sql": "SELECT 1",
    });

    await expect(reader.list()).rejects.toThrow(/Duplicate migration version 1/);
  });
});
