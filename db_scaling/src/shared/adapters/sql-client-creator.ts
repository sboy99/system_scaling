import type { SqlClient } from "@/core/ports/sql-client";

/** Factory Method: each subclass owns one URL scheme and builds the one client type for it. */
export abstract class SqlClientCreator {
  /** True when this creator handles the scheme of `url`. */
  abstract supports(url: string): boolean;

  /** Builds the client for a URL this creator `supports`. */
  abstract create(url: string): SqlClient;
}
