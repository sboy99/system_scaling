import type { SqlClient } from "@/core/ports/sql-client";
import type { SqlClientCreator } from "./sql-client-creator";

/** Picks the first creator that supports a URL's scheme. Adding a database means adding a creator. */
export class SqlClientFactory {
  constructor(private readonly creators: readonly SqlClientCreator[]) {}

  create(url: string): SqlClient {
    const creator = this.creators.find((candidate) => candidate.supports(url));
    if (!creator) {
      // Only the scheme is reported so credentials never reach logs.
      throw new Error(`Unsupported database URL scheme: ${url.split("://")[0]}`);
    }
    return creator.create(url);
  }
}
