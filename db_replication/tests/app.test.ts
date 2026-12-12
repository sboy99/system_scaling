import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Main } from "@/main";

const BASE = "http://localhost";
const VALID_UUID = "00000000-0000-4000-8000-000000000000";

describe("app (in-memory SQLite shard, in-memory cache)", () => {
  const main = new Main({ GIT_COMMIT: "abc1234" });

  beforeAll(async () => {
    await main.initialize();
  });
  afterAll(async () => {
    await main.shutdown();
  });

  const send = (path: string, init?: RequestInit) => main.app.handle(new Request(`${BASE}${path}`, init));
  const post = (path: string, body: unknown) =>
    send(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  test("GET / returns project name, description, version and commit", async () => {
    const body = await (await send("/")).json();
    expect(body).toEqual({
      name: "db_replication",
      description: expect.any(String),
      version: expect.any(String),
      commit: "abc1234",
    });
  });

  test("GET /health reports every connection as up", async () => {
    const response = await send("/health");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "ok",
      message: "Okay, this service is healthy.",
      checks: { database: "up", cache: "up" },
    });
  });

  test("creates a user then fetches it by id", async () => {
    const created = await post("/users", { email: "Ada@Example.com", name: "Ada" });
    expect(created.status).toBe(201);
    const user = (await created.json()) as { id: string; email: string };
    expect(user.email).toBe("ada@example.com");

    const fetched = await send(`/users/${user.id}`);
    expect(fetched.status).toBe(200);
    expect(await fetched.json()).toEqual(user as never);
  });

  test("lists created users", async () => {
    await post("/users", { email: "list@example.com", name: "Lister" });
    const users = (await (await send("/users")).json()) as { email: string }[];
    expect(users.map((u) => u.email)).toContain("list@example.com");
  });

  test("returns 409 for a duplicate email", async () => {
    await post("/users", { email: "dup@example.com", name: "One" });
    const response = await post("/users", { email: "dup@example.com", name: "Two" });
    expect(response.status).toBe(409);
  });

  test("returns 400 for an invalid payload and an invalid id", async () => {
    expect((await post("/users", { email: "nope", name: "" })).status).toBe(400);
    expect((await send("/users/not-a-uuid")).status).toBe(400);
  });

  test("returns 404 for an unknown user and an unknown route", async () => {
    expect((await send(`/users/${VALID_UUID}`)).status).toBe(404);
    expect((await send("/nothing")).status).toBe(404);
  });
});

describe("app with named shards and nodes", () => {
  const SHARDS = JSON.stringify([
    {
      name: "shard-0",
      nodes: [
        { name: "db-a", url: "sqlite://:memory:", role: "primary" },
        { name: "replica-1", url: "sqlite://:memory:", role: "replica" },
      ],
    },
  ]);

  test("boots and passes the health check", async () => {
    const main = new Main({ SHARDS });
    await main.initialize();
    const response = await main.app.handle(new Request("http://localhost/health"));
    expect(response.status).toBe(200);
    await main.shutdown();
  });
});

describe("config", () => {
  test("rejects malformed SHARDS", () => {
    expect(() => new Main({ SHARDS: "not json" })).toThrow("Configuration validation failed");
  });
});
