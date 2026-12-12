import type { SqlClient } from "@/core/ports/sql-client";
import { SqlClientCreator } from "./sql-client-creator";
import { SqliteClient } from "./sqlite-client";

const SQLITE_PREFIX = "sqlite://";

export class SqliteClientCreator extends SqlClientCreator {
  supports(url: string): boolean {
    return url.startsWith(SQLITE_PREFIX);
  }

  create(url: string): SqlClient {
    return new SqliteClient(url.slice(SQLITE_PREFIX.length));
  }
}
