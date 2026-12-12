import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import type { Migration, MigrationReader } from "./contracts";

const DEFAULT_MIGRATIONS_DIR = fileURLToPath(
  new URL("../../../migrations/", import.meta.url),
);
const MIGRATION_PATTERN = /^(\d+)_(.+)\.up\.sql$/;

export class FileMigrationReader implements MigrationReader {
  constructor(private readonly directory: string = DEFAULT_MIGRATIONS_DIR) {}

  async list(): Promise<readonly Migration[]> {
    const entries = await readdir(this.directory);
    const upFiles = entries.flatMap((entry) => {
      const match = MIGRATION_PATTERN.exec(entry);
      return match
        ? [{ entry, version: Number(match[1]), name: match[2] as string }]
        : [];
    });

    const migrations = await Promise.all(
      upFiles.map(({ entry, version, name }) =>
        this.readMigration(entry, version, name),
      ),
    );

    const sorted = [...migrations].sort((a, b) => a.version - b.version);
    this.assertUniqueVersions(sorted);
    return sorted;
  }

  private async readMigration(
    upFile: string,
    version: number,
    name: string,
  ): Promise<Migration> {
    const upSql = await readFile(join(this.directory, upFile), "utf-8");
    const downSql = await this.readOptional(
      join(this.directory, upFile.replace(/\.up\.sql$/, ".down.sql")),
    );
    return { version, name, upSql, downSql };
  }

  /** Only a missing file means "no down migration"; other errors must surface. */
  private async readOptional(path: string): Promise<string> {
    try {
      return await readFile(path, "utf-8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
      throw error;
    }
  }

  private assertUniqueVersions(sorted: readonly Migration[]): void {
    sorted.forEach((migration, index) => {
      if (index > 0 && sorted[index - 1]!.version === migration.version) {
        throw new Error(
          `Duplicate migration version ${migration.version}: ` +
            `${sorted[index - 1]!.name} and ${migration.name}`,
        );
      }
    });
  }
}
