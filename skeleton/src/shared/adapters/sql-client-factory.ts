import type { SqlClient } from "@/core/ports/sql-client";
import { PostgresClient } from "./postgres-client";
import { SqliteClient } from "./sqlite-client";

const SQLITE_PREFIX = "sqlite://";
const POSTGRES_PATTERN = /^postgres(ql)?:\/\//;

export class SqlClientFactory {
  create(url: string): SqlClient {
    if (url.startsWith(SQLITE_PREFIX)) {
      return new SqliteClient(url.slice(SQLITE_PREFIX.length));
    }
    if (POSTGRES_PATTERN.test(url)) {
      return new PostgresClient(url);
    }
    // Only the scheme is reported so credentials never reach logs.
    throw new Error(`Unsupported database URL scheme: ${url.split("://")[0]}`);
  }
}
