import { describe, expect, test } from "bun:test";
import { PostgresClientCreator } from "@/shared/adapters/postgres-client-creator";
import { SqlClientFactory } from "@/shared/adapters/sql-client-factory";
import { SqliteClientCreator } from "@/shared/adapters/sqlite-client-creator";
import { SqliteClient } from "@/shared/adapters/sqlite-client";

describe("SqlClientCreator subclasses", () => {
  test("sqlite creator supports only sqlite:// URLs", () => {
    const creator = new SqliteClientCreator();
    expect(creator.supports("sqlite://:memory:")).toBe(true);
    expect(creator.supports("postgres://u:p@h/db")).toBe(false);
  });

  test("postgres creator supports postgres:// and postgresql:// URLs", () => {
    const creator = new PostgresClientCreator();
    expect(creator.supports("postgres://u:p@h/db")).toBe(true);
    expect(creator.supports("postgresql://u:p@h/db")).toBe(true);
    expect(creator.supports("sqlite://:memory:")).toBe(false);
  });
});

describe("SqlClientFactory", () => {
  const factory = new SqlClientFactory([new SqliteClientCreator(), new PostgresClientCreator()]);

  test("builds the client of the creator that supports the URL", () => {
    expect(factory.create("sqlite://:memory:")).toBeInstanceOf(SqliteClient);
  });

  test("rejects an unsupported scheme without leaking credentials", () => {
    expect(() => factory.create("mysql://user:secret@host/db")).toThrow("Unsupported database URL scheme: mysql");
    expect(() => factory.create("mysql://user:secret@host/db")).not.toThrow("secret");
  });
});
