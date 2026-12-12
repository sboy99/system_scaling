import type { SqlClient } from "@/core/ports/sql-client";
import { PostgresClient } from "./postgres-client";
import { SqlClientCreator } from "./sql-client-creator";

const POSTGRES_PATTERN = /^postgres(ql)?:\/\//;

export class PostgresClientCreator extends SqlClientCreator {
  supports(url: string): boolean {
    return POSTGRES_PATTERN.test(url);
  }

  create(url: string): SqlClient {
    return new PostgresClient(url);
  }
}
